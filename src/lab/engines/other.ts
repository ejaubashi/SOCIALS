// 03 OTHER SIDE: a second, separately recorded place shows through openings in
// this one. The opening behaves like a window: move your head and you see
// around its edge; step in front of it and you cover it.
import type { EngineDef, Frame, Host, Params, Pointer } from '../core'
import type { Ctx, Tex } from '../gl'
import { NOISE } from '../glsl'
import { History, PAST } from '../history'

const FRAMES = 48
const MAX = 4

const SHOW = PAST + NOISE + `
uniform sampler2D cur, far;
uniform vec4 holes[${MAX}];  // centre (picture space) and radii
uniform vec2 nose, farFit;
uniform vec3 localTone, farTone;
uniform float aspect, t, depth, hasFar, surface, front, match;
in vec2 uv; out vec4 o;

vec3 other(vec2 q){
  q = clamp(q, .002, .998);
  vec3 c;
  if (hasFar > .5) { vec2 f = (q - .5) * farFit + .5; c = texture(far, vec2(f.x, 1. - f.y)).rgb; }
  else c = past(vec2(1. - q.x, q.y), ${FRAMES - 1}.).gbr; // no second place loaded: your own room, earlier, mirrored
  // Grade the far place towards the light of this one so the join reads as one scene.
  return mix(c, c * (localTone + .15) / (farTone + .15), match * .6);
}

void main(){
  vec4 live = texture(cur, uv);
  vec2 p = vec2(uv.x * aspect, uv.y);
  vec3 col = live.rgb;
  // The far place sits behind the wall: its picture shifts against head movement.
  vec2 par = (nose - vec2(aspect * .5, .6)) * depth * vec2(-1. / aspect, -1.) * .35;
  float open = 0., rim = 0.;
  if (surface < .5) {
    for (int i = 0; i < ${MAX}; i++) {
      if (holes[i].z <= 0.) continue;
      vec2 d = (p - holes[i].xy) / holes[i].zw;
      float r = length(d) + (fbm(d * 3. + t * .4) - .5) * .12;
      open = max(open, smoothstep(1., .93, r));
      rim = max(rim, smoothstep(.14, 0., abs(r - 1.)));
    }
  } else if (surface < 1.5) {
    open = live.a; rim = smoothstep(.5, 0., abs(live.a - .5)) * .6;        // through your own body
  } else {
    float l = dot(live.rgb, vec3(.3, .6, .1));
    open = smoothstep(.22, .08, l) * (1. - live.a); rim = 0.;               // through the shadows of the room
  }
  if (surface < .5 && front < .5) open *= 1. - live.a;                      // you stand in front of the opening
  vec2 bend = (vec2(fbm(p * 6. + t * .3), fbm(p * 6. - t * .3 + 9.)) - .5) * rim * .08;
  vec3 beyond = other(uv + par * (1. + rim) + bend);
  col = mix(col, beyond, open);
  // Light from the far place spills onto the edge of this one.
  col += farTone * rim * (1. - open) * .55 * match;
  col += rim * open * .12;
  o = vec4(col, 1.);
}`

type State = { holes: number[][]; video: HTMLVideoElement | null; url: string }

function create(c: Ctx, w: number, h: number, host: Host, keep: Record<string, unknown>) {
  const { gl } = c
  const aspect = w / h
  const hist = new History(c, w, h, FRAMES)
  const show = c.prog(SHOW)
  const far: Tex = c.tex(2, 2)
  const probe = c.target(4, 4)
  const copy = c.prog(`uniform sampler2D src; uniform float flip; in vec2 uv; out vec4 o; void main(){ o = texture(src, vec2(uv.x, mix(uv.y, 1. - uv.y, flip))); }`)
  if (!keep.holes) Object.assign(keep, { holes: [[aspect * 0.5, 0.55, 0.26, 0.36]], video: null, url: '' } satisfies State)
  const s = keep as State
  let from: [number, number] | null = null
  let head: [number, number] = [aspect / 2, 0.6]
  const tone = { local: [0.5, 0.5, 0.5], far: [0.5, 0.5, 0.5] }
  const px = new Uint8Array(64)

  // Average colour of a texture, read back from a 4x4 render: 64 bytes, every 10th frame.
  const measure = (src: Tex, into: number[]) => {
    c.draw(probe, copy, { src, flip: 0 })
    gl.readPixels(0, 0, 4, 4, gl.RGBA, gl.UNSIGNED_BYTE, px)
    for (let k = 0; k < 3; k++) {
      let sum = 0
      for (let i = k; i < 64; i += 4) sum += px[i]
      into[k] += (sum / 16 / 255 - into[k]) * 0.3
    }
  }

  return {
    frame(f: Frame, p: Params) {
      gl.disable(gl.BLEND)
      hist.push(f.tex)
      const v = s.video
      const ready = !!v && v.readyState >= 2
      if (ready) {
        gl.bindTexture(gl.TEXTURE_2D, far.t)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v)
      }
      if (f.n % 10 === 0) {
        measure(f.tex, tone.local)
        if (ready) measure(far, tone.far)
        else tone.far = [tone.local[1], tone.local[2], tone.local[0]]
      }
      if (f.pose && f.pose[0].v > 0.3) head = [head[0] + (f.pose[0].x * aspect - head[0]) * 0.3, head[1] + (f.pose[0].y - head[1]) * 0.3]
      const holes = s.holes.map((x) => [...x])
      if (p.hands && f.pose && f.pose[15].v > 0.3 && f.pose[16].v > 0.3) {
        // Pull your hands apart to open the wall between them.
        const [a, b] = [f.pose[15], f.pose[16]]
        const r = Math.hypot((a.x - b.x) * aspect, a.y - b.y) / 2
        holes[0] = [((a.x + b.x) / 2) * aspect, (a.y + b.y) / 2, r, r * 1.2]
      }
      const data = new Float32Array(MAX * 4)
      holes.slice(0, MAX).forEach((x, i) => data.set(x, i * 4))
      const va = ready ? v.videoWidth / v.videoHeight : aspect
      c.draw(null, show, {
        ...hist.uniforms,
        cur: f.tex,
        far,
        holes: data,
        nose: head,
        // Cover-fit the far picture into this frame.
        farFit: va > aspect ? [aspect / va, 1] : [1, va / aspect],
        localTone: tone.local,
        farTone: tone.far,
        aspect,
        t: f.t,
        depth: p.depth as number,
        hasFar: +ready,
        surface: ['opening', 'body', 'shadows'].indexOf(p.surface as string),
        front: +!!p.front,
        match: p.match as number,
      })
    },
    pointer(e: Pointer) {
      const at: [number, number] = [e.x * aspect, e.y]
      if (e.phase === 'down') {
        from = at
        if (s.holes.length >= MAX) s.holes.shift()
        s.holes.push([at[0], at[1], 0.001, 0.001])
      } else if (from) {
        // Drag out an opening: the drag is its diagonal.
        s.holes[s.holes.length - 1] = [(from[0] + at[0]) / 2, (from[1] + at[1]) / 2, Math.max(Math.abs(at[0] - from[0]) / 2, 0.02), Math.max(Math.abs(at[1] - from[1]) / 2, 0.02)]
        if (e.phase === 'up') from = null
      }
    },
    async action(key: string) {
      if (key === 'clear') s.holes = []
      else if (key === 'load') {
        const file = await host.pick('video/*')
        if (!file) return
        if (s.url) URL.revokeObjectURL(s.url)
        s.url = URL.createObjectURL(file)
        const v = (s.video ??= document.createElement('video'))
        Object.assign(v, { src: s.url, muted: true, loop: true, playsInline: true })
        v.play().then(
          () => host.toast('The other side is connected.'),
          () => host.toast('That video could not be played.'),
        )
      }
    },
    dispose() {
      hist.dispose()
      c.free(far, probe)
    },
  }
}

export const other: EngineDef = {
  id: 'other',
  no: '03',
  name: 'OTHER SIDE',
  line: 'Another place, recorded elsewhere, opens inside this one.',
  help: 'Drag on the picture to tear an opening. Load other side picks the second recording; until then the far side is your own room, earlier and mirrored. Move your head and the far place shifts like a view through a window. Surface puts it inside your body or in the shadows of the room instead.',
  controls: [
    { key: 'load', label: 'Load other side', type: 'action' },
    { key: 'surface', label: 'Surface', type: 'select', options: ['opening', 'body', 'shadows'], value: 'opening' },
    { key: 'hands', label: 'Open with hands', type: 'toggle', value: false },
    { key: 'front', label: 'In front of you', type: 'toggle', value: false },
    { key: 'depth', label: 'Depth', type: 'range', min: 0, max: 1, value: 0.5 },
    { key: 'match', label: 'Match light', type: 'range', min: 0, max: 1, value: 0.7 },
    { key: 'clear', label: 'Close all', type: 'action' },
  ],
  create,
}
