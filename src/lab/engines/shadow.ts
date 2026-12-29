// 04 SHADOW MEMORY: the shadow on the floor is cast by a different moment, or
// by a recorded movement that keeps its own clock, and not by the body above it.
import { pack, unpack } from '../codec'
import type { EngineDef, Frame, Host, Params, Pointer, Pt } from '../core'
import type { Ctx } from '../gl'
import { NOISE } from '../glsl'
import { History, PAST } from '../history'

const FRAMES = 90
// nose, shoulders, elbows, wrists, hips, knees, ankles
const JOINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
const CLIP_FRAMES = 45

const SHOW = PAST + NOISE + `
uniform sampler2D cur;
uniform vec2 feet, pastFeet, light, memFeet, guestFeet;
uniform vec2 mem[13]; uniform vec2 guest[13];
uniform float aspect, delay, fall, horizon, evolve, height, hasMem, hasGuest, t, echo;
in vec2 uv; out vec4 o;

float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0., 1.)); }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h*h*k*.25; }

// Distance to a body rebuilt from 13 joints, in body heights.
float body(vec2 p, vec2 j[13]){
  float k = .03 + evolve * .3;
  float d = length(p - j[0]) - .075;
  d = smin(d, seg(p, (j[1] + j[2]) * .5, (j[7] + j[8]) * .5) - .1, k);
  d = smin(d, seg(p, j[1], j[2]) - .05, k);
  d = smin(d, seg(p, j[1], j[3]) - .035, k); d = smin(d, seg(p, j[3], j[5]) - .03, k);
  d = smin(d, seg(p, j[2], j[4]) - .035, k); d = smin(d, seg(p, j[4], j[6]) - .03, k);
  d = smin(d, seg(p, j[7], j[9]) - .05, k);  d = smin(d, seg(p, j[9], j[11]) - .04, k);
  d = smin(d, seg(p, j[8], j[10]) - .05, k); d = smin(d, seg(p, j[10], j[12]) - .04, k);
  return d;
}

// Where on an upright silhouette does floor point p look? Returns (dx, h, blur).
vec3 unproject(vec2 p, vec2 f){
  vec2 rel = p - f;
  float hl = max(light.y - f.y, .15);
  vec2 v = vec2(clamp((f.x - light.x) / hl, -.9, .9), fall);
  float h, shear;
  if (v.y < 0. || p.y < horizon) { h = rel.y / v.y; shear = h; }
  else { shear = max(horizon - f.y, 0.) / v.y; h = shear + (p.y - horizon); } // folds up the wall
  return vec3(rel.x - shear * v.x, h, .004 + max(h, 0.) * .035);
}

float entity(vec2 p, vec2 f, vec2 j[13]){
  vec3 s = unproject(p, f);
  vec2 q = s.xy / height;
  q += evolve * (vec2(fbm(q * 3. + t * .3), fbm(q * 3. - t * .25 + 7.)) - .5) * .5;
  float d = body(q, j) * height;
  return (1. - smoothstep(-s.z, s.z, d)) * step(0., s.y) * mix(.85, .45, clamp(s.y / (height * 1.6), 0., 1.));
}

void main(){
  vec4 live = texture(cur, uv);
  vec2 p = vec2(uv.x * aspect, uv.y);
  float sh = 0.;
  if (echo > .5) {
    vec3 s = unproject(p, feet);
    float m = 0.;
    for (int i = 0; i < 9; i++) {
      vec2 off = vec2(float(i % 3) - 1., float(i / 3) - 1.) * s.z * .7;
      vec2 q = (pastFeet + s.xy + off) / vec2(aspect, 1.);
      m += past(q, delay).a * step(0., q.x) * step(q.x, 1.) * step(q.y, 1.);
    }
    sh = m / 9. * step(0., s.y) * mix(.85, .45, clamp(s.y / (height * 1.6), 0., 1.));
    vec2 c = (p - feet) / vec2(.16, .028) / (height * 1.6);
    sh = max(sh, .55 * exp(-dot(c, c)));
  }
  if (hasMem > .5) sh = max(sh, entity(p, memFeet, mem));
  if (hasGuest > .5) sh = max(sh, entity(p, guestFeet, guest));
  sh *= 1. - live.a;
  vec3 col = live.rgb * mix(vec3(1.), vec3(.04, .05, .11), sh);
  vec2 l = (p - light) * 30.;
  col += vec3(1., .9, .6) * (.9 * exp(-dot(l, l)) + .25 * smoothstep(.12, .0, abs(length(l) - 1.6)));
  o = vec4(col, 1.);
}`

type Clip = Int8Array // CLIP_FRAMES x 13 joints x (x, y), in 1/90 of a body height from the feet

const feetOf = (pose: Pt[], aspect: number): [number, number] => [
  ((pose[27].x + pose[28].x) / 2) * aspect,
  Math.min(pose[27].y, pose[28].y, pose[29].y, pose[30].y),
]

/** Joints at a moment of the clip, interpolated between its stored frames. */
const sample = (clip: Clip, at: number) => {
  const out = new Float32Array(26)
  const n = clip.length / 26
  const a = Math.floor(at) % n
  const b = (a + 1) % n
  const f = at - Math.floor(at)
  for (let i = 0; i < 26; i++) out[i] = (clip[a * 26 + i] * (1 - f) + clip[b * 26 + i] * f) / 90
  return out
}

type State = { memory: Clip | null; guest: Clip | null; rec: number[] | null; start: number; light: [number, number]; memFeet: [number, number] }

function create(c: Ctx, w: number, h: number, host: Host, keep: Record<string, unknown>) {
  const { gl } = c
  const hist = new History(c, w, h, FRAMES)
  const show = c.prog(SHOW)
  const aspect = w / h
  const track: [number, number][] = Array.from({ length: FRAMES }, () => [aspect / 2, 0.12])
  let feet: [number, number] = [aspect / 2, 0.12]
  let height = 0.6
  let now = 0
  // Everything the person made lives in `keep`, so a resolution change loses nothing.
  if (!keep.light) {
    const init: State = { memory: null, guest: null, rec: null, start: 0, light: [aspect * 0.12, 0.9], memFeet: feet }
    try {
      if (host.payload) init.guest = new Int8Array(unpack(host.payload).buffer)
      if (init.guest && (!init.guest.length || init.guest.length % 26)) init.guest = null
    } catch {
      host.toast('That shadow link could not be read.')
    }
    Object.assign(keep, init)
  }
  const s = keep as State

  return {
    frame(f: Frame, p: Params) {
      gl.disable(gl.BLEND)
      const { pose } = f
      now = performance.now() / 1000
      if (pose && pose[27].v > 0.3) {
        feet = feetOf(pose, aspect)
        height = Math.max(0.2, pose[0].y - feet[1]) * 1.12
      }
      hist.push(f.tex)
      track[hist.head] = feet
      const delay = Math.min((p.delay as number) * 30, hist.count - 1)
      const pastFeet = track[(hist.head - Math.round(delay) + FRAMES) % FRAMES]

      const clock = (now - s.start) * 15
      // Nobody in view: the recording waits instead of filling the gap with one pose.
      if (s.rec && !pose) s.start = now - s.rec.length / 26 / 15
      if (s.rec && pose) {
        // Sample at 15 Hz whatever the frame rate, so clips replay at true speed.
        while (s.rec.length / 26 < Math.min(clock, CLIP_FRAMES))
          for (const j of JOINTS) s.rec.push(((pose[j].x * aspect - feet[0]) / height) * 90, ((pose[j].y - feet[1]) / height) * 90)
        if (s.rec.length / 26 >= CLIP_FRAMES) {
          s.memory = Int8Array.from(s.rec, (v) => Math.max(-127, Math.min(127, Math.round(v))))
          s.rec = null
          s.memFeet = feet
          host.toast('Movement captured. It now lives in your shadow.')
        }
      }
      if (!p.detach) s.memFeet = feet
      const mem = s.memory && p.memory ? sample(s.memory, clock) : null
      const gst = s.guest ? sample(s.guest, clock + 11) : null
      c.draw(null, show, {
        ...hist.uniforms,
        cur: f.tex,
        aspect,
        feet,
        pastFeet,
        light: s.light,
        delay,
        echo: +!!p.echo,
        fall: Math.abs(p.fall as number) < 0.08 ? 0.08 : (p.fall as number),
        horizon: p.horizon as number,
        evolve: p.evolve as number,
        height,
        t: f.t,
        hasMem: +!!mem,
        hasGuest: +!!gst,
        mem: mem ?? new Float32Array(26),
        guest: gst ?? new Float32Array(26),
        memFeet: s.memFeet,
        guestFeet: [feet[0] + height * 0.7, feet[1]],
      })
    },
    pointer(e: Pointer) {
      if (e.phase !== 'up') s.light = [e.x * aspect, e.y]
    },
    async action(key: string, p: Params) {
      if (key === 'record') {
        s.rec = []
        s.start = now
        p.memory = true
        host.toast('Recording 3 seconds of movement…')
      } else if (key === 'share') {
        if (!s.memory) return host.toast('Record a movement first.')
        host.share('shadow', pack(s.memory))
      } else if (key === 'import') {
        const file = await host.pick('.txt,text/plain')
        if (!file) return
        try {
          const clip = new Int8Array(unpack(await file.text()).buffer)
          if (!clip.length || clip.length % 26) throw new Error('size')
          s.guest = clip
          host.toast('A guest shadow joined yours.')
        } catch {
          host.toast('That file is not a shadow.')
        }
      }
    },
    dispose() {
      hist.dispose()
    },
  }
}

export const shadow: EngineDef = {
  id: 'shadow',
  no: '04',
  name: 'SHADOW MEMORY',
  line: 'Your shadow is cast by another moment, or by someone else.',
  help: 'Drag on the picture to move the light. Delay makes the shadow lag behind you. Record 3 s captures a movement that then replays as a second shadow; share it and it becomes a guest shadow in someone else’s room.',
  controls: [
    { key: 'echo', label: 'Past shadow', type: 'toggle', value: true },
    { key: 'delay', label: 'Delay', type: 'range', min: 0, max: 2.9, value: 1.2 },
    { key: 'record', label: 'Record 3 s', type: 'action' },
    { key: 'memory', label: 'Memory shadow', type: 'toggle', value: true },
    { key: 'detach', label: 'Detach', type: 'toggle', value: false },
    { key: 'evolve', label: 'Evolve', type: 'range', min: 0, max: 1, value: 0 },
    { key: 'fall', label: 'Throw', type: 'range', min: -1.5, max: 1.5, value: 0.35 },
    { key: 'horizon', label: 'Wall line', type: 'range', min: 0, max: 1, value: 0.35 },
    { key: 'share', label: 'Share', type: 'action' },
    { key: 'import', label: 'Import', type: 'action' },
  ],
  create,
}
