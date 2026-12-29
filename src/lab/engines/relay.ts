// 05 RELAY MATTER: one object, many hands. Its shape is nothing but the list of
// gestures applied to it, so the whole journey travels with it and can be replayed.
import { packJson, unpackJson } from '../codec'
import type { EngineDef, Frame, Host, Params, Pointer } from '../core'
import type { Ctx } from '../gl'
import { MATTER, SDF } from '../glsl'

const MAX = 24
const MATS = ['liquid metal', 'glass', 'fibre', 'spores', 'organic']
const KINDS = ['grow', 'carve', 'twist', 'ripple']
const BEHAVE: Record<string, [number, number, number]> = {
  // spring, damping, gravity
  jelly: [60, 5, 0],
  heavy: [25, 9, -1.2],
  floaty: [8, 1.5, 0.25],
}

const SHOW = SDF + MATTER + `
uniform sampler2D cur;
uniform vec4 ops[${MAX}];   // xyz = where the gesture pushed, w = size (negative carves)
uniform vec3 pos; uniform vec2 squash;
uniform float n, aspect, t, twist, ripple, yaw;
uniform int mat;
in vec2 uv; out vec4 o;

vec2 map(vec3 p){
  p -= pos;
  p.xy /= squash;
  float c = cos(yaw), s = sin(yaw); p.xz = mat2(c, -s, s, c) * p.xz;
  float a = twist * p.y * 9.; c = cos(a); s = sin(a); p.xz = mat2(c, -s, s, c) * p.xz;
  float d = length(p) - .11, along = 0.;
  for (int i = 0; i < ${MAX}; i++) {
    if (float(i) >= n) break;
    float b = length(p - ops[i].xyz) - abs(ops[i].w);
    if (ops[i].w > 0.) { if (b < d) along = float(i + 1) / ${MAX}.; d = smin(d, b, .06); }
    else d = -smin(-d, b + .01, .04);
  }
  d += ripple * .012 * sin(p.x * 55.) * sin(p.y * 55. + t * 2.) * sin(p.z * 55.);
  return vec2(d * min(squash.x, squash.y), along);
}

void main(){
  vec3 live = texture(cur, uv).rgb;
  vec2 p = vec2(uv.x * aspect, uv.y);
  float r = length(p - pos.xy);
  vec3 col = live * (1. - .3 * smoothstep(.34, .1, length((p - pos.xy - vec2(.03, -.05)) * vec2(1., 1.6))));
  if (r < .42) {
    vec3 ro = vec3(p, .6), rd = vec3(0., 0., -1.);
    float z = 0.; vec2 h = vec2(1.);
    for (int i = 0; i < 40; i++) { h = map(ro + rd * z); if (h.x < .002 || z > 1.2) break; z += h.x * .8; }
    if (h.x < .004) {
      vec3 q = ro + rd * z; vec2 e = vec2(.004, 0.);
      vec3 nn = normalize(vec3(map(q + e.xyy).x - map(q - e.xyy).x, map(q + e.yxy).x - map(q - e.yxy).x, map(q + e.yyx).x - map(q - e.yyx).x));
      col = matter(mat, nn, rd, uv, h.y + t * .02, 0., cur);
    }
  }
  o = vec4(col, 1.);
}`

/** One transformation: [author index, kind, x, y, z (1/100), size (1/1000), material]. */
type Op = [number, number, number, number, number, number, number]
type Journey = { v: 1; who: string[]; ops: Op[] }
type State = {
  j: Journey
  pos: [number, number]
  vel: [number, number]
  goal: [number, number]
  shown: number // how many ops are applied; below ops.length while the journey replays
  next: number
}

function create(c: Ctx, w: number, h: number, host: Host, keep: Record<string, unknown>) {
  const { gl } = c
  const aspect = w / h
  const show = c.prog(SHOW)
  if (!keep.j) {
    const init: State = { j: { v: 1, who: [], ops: [] }, pos: [aspect / 2, 0.55], vel: [0, 0], goal: [aspect / 2, 0.55], shown: 0, next: 0 }
    try {
      if (host.payload) {
        const j = unpackJson<Journey>(host.payload)
        const op = (o: unknown) => Array.isArray(o) && o.length === 7 && o.every((v) => Number.isFinite(v)) && o[1] in KINDS && o[6] in MATS
        if (j.v !== 1 || !Array.isArray(j.ops) || !Array.isArray(j.who) || !j.ops.every(op)) throw new Error('shape')
        init.j = { v: 1, who: j.who.map(String).slice(0, 64), ops: j.ops.slice(0, MAX) }
        init.pos = [aspect + 0.4, 0.9] // it flies in: you catch it
        init.shown = init.j.ops.length
        host.toast(`Caught. ${init.j.ops.length} transformations by ${init.j.who.length} people so far.`)
      }
    } catch {
      host.toast('That object could not be read.')
    }
    Object.assign(keep, init)
  }
  const s = keep as State
  let held = false
  let path = 0
  let now = 0
  let gesture: [number, number] = [0, 0]

  const imprint = (p: Params, dx: number, dy: number, strength: number) => {
    const { ops, who } = s.j
    if (ops.length >= MAX) return host.toast('This object is full: it has been transformed 24 times.')
    let me = who.indexOf(host.handle)
    if (me < 0) me = who.push(host.handle) - 1
    const len = Math.hypot(dx, dy) || 1
    // Depth alternates deterministically so the object grows in the round.
    const z = ((ops.length * 37) % 100) / 100 - 0.5
    const reach = 0.07 + 0.05 * strength
    ops.push([
      me,
      KINDS.indexOf(p.gesture as string),
      Math.round((dx / len) * reach * 100),
      Math.round((dy / len) * reach * 100),
      Math.round(z * reach * 200),
      Math.round(35 + 45 * strength),
      MATS.indexOf(p.material as string),
    ])
    s.shown = ops.length
  }

  return {
    frame(f: Frame, p: Params) {
      gl.disable(gl.BLEND)
      now = f.t
      const { ops, who } = s.j
      const hand = p.hand && f.pose && f.pose[16].v > 0.5 ? f.pose[16] : null
      if (hand && !held) s.goal = [hand.x * aspect, hand.y]
      const [k, damp, grav] = BEHAVE[p.behaviour as string] ?? BEHAVE.jelly
      for (let i = 0; i < 2; i++) {
        s.vel[i] += ((s.goal[i] - s.pos[i]) * k + (i ? grav : 0)) * f.dt
        s.vel[i] *= Math.exp(-damp * f.dt)
        s.pos[i] += s.vel[i] * f.dt
      }
      // The floor is solid for heavy matter.
      if (s.pos[1] < 0.14) [s.pos[1], s.vel[1]] = [0.14, Math.abs(s.vel[1]) * 0.5]

      if (s.shown < ops.length && f.t > s.next) {
        const op = ops[s.shown++]
        s.next = f.t + 0.7
        host.toast(`${String(s.shown).padStart(2, '0')}/${ops.length} · ${who[op[0]] ?? 'anon'} · ${KINDS[op[1]]} · ${MATS[op[6]]}`)
      }
      const data = new Float32Array(MAX * 4)
      let twist = 0
      let ripple = 0
      let n = 0
      for (const op of ops.slice(0, s.shown)) {
        if (op[1] === 2) twist += (op[2] >= 0 ? 1 : -1) * op[5] / 400
        else if (op[1] === 3) ripple += op[5] / 60
        else data.set([op[2] / 100, op[3] / 100, op[4] / 100, (op[1] === 1 ? -1 : 1) * (op[5] / 1000)], n++ * 4)
      }
      const speed = Math.hypot(...s.vel)
      const stretch = Math.min(speed * 0.12, 0.35)
      const last = ops[s.shown - 1]
      c.draw(null, show, {
        cur: f.tex,
        ops: data,
        n,
        pos: [s.pos[0], s.pos[1], 0],
        squash: [1 + stretch * Math.abs(s.vel[0]) / (speed || 1) - stretch / 2, 1 + stretch * Math.abs(s.vel[1]) / (speed || 1) - stretch / 2],
        aspect,
        t: f.t,
        twist,
        ripple: Math.min(ripple, 3),
        yaw: f.t * 0.4,
        mat: s.shown < ops.length || !ops.length ? (last ? last[6] : MATS.indexOf(p.material as string)) : MATS.indexOf(p.material as string),
      })
    },
    pointer(e: Pointer, p: Params) {
      const at: [number, number] = [e.x * aspect, e.y]
      if (e.phase === 'down') {
        held = true
        path = 0
        gesture = [0, 0]
      }
      if (!held) return
      s.goal = at
      path += Math.hypot(e.dx * aspect, e.dy)
      gesture = [gesture[0] * 0.8 + e.dx * aspect, gesture[1] * 0.8 + e.dy]
      if (e.phase === 'up') {
        held = false
        // The gesture you made while holding it is pressed into the object.
        if (path > 0.08) imprint(p, gesture[0], gesture[1], Math.min(path / 1.5, 1))
      }
    },
    action(key: string, p: Params) {
      if (key === 'imprint') imprint(p, Math.cos(now * 3), Math.sin(now * 3), 0.5)
      else if (key === 'replay') {
        if (!s.j.ops.length) return host.toast('Nothing has happened to it yet.')
        s.shown = 0
        s.next = now + 0.4
      } else if (key === 'pass') {
        if (!s.j.ops.length) return host.toast('Shape it first: drag it around, then let go.')
        s.goal = [aspect + 0.5, 0.9] // it leaves the frame
        host.share('relay-matter', packJson(s.j))
      } else if (key === 'new') {
        s.j = { v: 1, who: [], ops: [] }
        s.shown = 0
        s.goal = [aspect / 2, 0.55]
      }
    },
    dispose() {},
  }
}

export const relay: EngineDef = {
  id: 'relay',
  no: '05',
  name: 'RELAY MATTER',
  line: 'One object, shaped by everyone it passes through.',
  help: 'Grab the object and move it: the gesture you make is pressed into its shape when you let go. Gesture picks what the move does. Pass on copies a link that carries the object and its whole history; whoever opens it catches it and continues. Replay rebuilds the journey step by step.',
  controls: [
    { key: 'gesture', label: 'Gesture', type: 'select', options: KINDS, value: 'grow' },
    { key: 'material', label: 'Matter', type: 'select', options: MATS, value: 'liquid metal' },
    { key: 'behaviour', label: 'Behaves', type: 'select', options: Object.keys(BEHAVE), value: 'jelly' },
    { key: 'hand', label: 'Follow hand', type: 'toggle', value: false },
    { key: 'imprint', label: 'Imprint', type: 'action' },
    { key: 'replay', label: 'Replay journey', type: 'action' },
    { key: 'pass', label: 'Pass on', type: 'action' },
    { key: 'new', label: 'New', type: 'action' },
  ],
  create,
}
