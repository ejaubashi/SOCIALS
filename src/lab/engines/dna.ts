// 02 MOTION DNA: a gesture leaves matter behind. The path of each hand becomes
// a ray-marched solid whose thickness is the speed the hand had at that point.
import { pack, unpack } from '../codec'
import type { EngineDef, Frame, Host, Params, Pointer } from '../core'
import type { Ctx } from '../gl'
import { MATTER, SDF } from '../glsl'

const MAX = 40
const MATS = ['liquid metal', 'glass', 'fibre', 'spores', 'organic']

const SHOW = SDF + MATTER + `
uniform sampler2D cur;
uniform vec4 pts[${MAX}];   // xyz in picture space (x times aspect), w = radius, negative on the first point of a strand
uniform float n, aspect, t, fine;
uniform int mat;
in vec2 uv; out vec4 o;

// Distance and position along the sculpture (0..1).
vec2 map(vec3 p){
  float d = 1e3, along = 0.;
  for (int i = 1; i < ${MAX}; i++) {
    if (float(i) >= n) break;
    if (pts[i].w < 0.) continue;
    float c = capsule(p, pts[i-1].xyz, pts[i].xyz, abs(pts[i-1].w), pts[i].w);
    if (c < d) along = float(i) / n;
    d = smin(d, c, .035);
  }
  if (mat == 3) d += .012 * sin(p.x * 90. + t) * sin(p.y * 90.) * sin(p.z * 90. - t);
  if (mat == 4) d += .008 * sin(along * 60. - t * 2.);
  return vec2(d, along);
}

void main(){
  vec3 live = texture(cur, uv).rgb;
  vec2 p = vec2(uv.x * aspect, uv.y);
  // Cheap 2D reject before marching: most pixels are nowhere near the sculpture.
  float near = 1e3;
  for (int i = 1; i < ${MAX}; i++) {
    if (float(i) >= n) break;
    if (pts[i].w < 0.) continue;
    vec2 a = pts[i-1].xy, b = pts[i].xy, pa = p - a, ba = b - a;
    near = min(near, length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0., 1.)) - max(abs(pts[i-1].w), pts[i].w));
  }
  vec3 col = live * (1. - .35 * smoothstep(.09, .0, near + .02)); // contact shadow on the picture
  if (near < .03) {
    vec3 ro = vec3(p, .8), rd = vec3(0., 0., -1.);
    float z = 0.; vec2 h = vec2(1.);
    int steps = fine > .5 ? 72 : 28;
    for (int i = 0; i < steps; i++) { h = map(ro + rd * z); if (h.x < .002 || z > 1.6) break; z += h.x * (fine > .5 ? .7 : 1.); }
    if (h.x < .004) {
      vec3 q = ro + rd * z; vec2 e = vec2(.004, 0.);
      vec3 nn = normalize(vec3(map(q + e.xyy).x - map(q - e.xyy).x, map(q + e.yxy).x - map(q - e.yxy).x, map(q + e.yyx).x - map(q - e.yyx).x));
      col = matter(mat, nn, rd, uv, h.y + t * .03, 0., cur);
    }
  }
  o = vec4(col, 1.);
}`

type P4 = [number, number, number, number]
type P5 = [number, number, number, number, number] // x, y, z, radius, strand
type State = { pts: P5[]; strand: number; rec: number; yaw: number; pitch: number; hips: [number, number] | null }

/** Rotates the sculpture about its own centre. */
const turn = (pts: P4[], yaw: number, pitch: number, dx: number, dy: number) => {
  const out = new Float32Array(MAX * 4)
  if (!pts.length) return out
  const c = [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length)
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)]
  pts.forEach((p, i) => {
    const [x, y, z] = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]
    const x1 = x * cy + z * sy
    const z1 = -x * sy + z * cy
    out.set([c[0] + dx + x1, c[1] + dy + y * cp - z1 * sp, c[2] + y * sp + z1 * cp, p[3]], i * 4)
  })
  return out
}

function create(c: Ctx, w: number, h: number, host: Host, keep: Record<string, unknown>) {
  const { gl } = c
  const aspect = w / h
  const show = c.prog(SHOW)
  if (!keep.pts) {
    const init: State = { pts: [], strand: 0, rec: 0, yaw: 0, pitch: 0, hips: null }
    try {
      if (host.payload) {
        const b = new Int8Array(unpack(host.payload).buffer)
        for (let i = 0; i + 3 < b.length && init.pts.length < MAX; i += 4)
          init.pts.push([((b[i] / 127 + 1) / 2) * aspect, (b[i + 1] / 127 + 1) / 2, b[i + 2] / 127, Math.abs(b[i + 3]) / 1000, b[i + 3] < 0 ? ++init.strand : init.strand])
        if (init.pts.length) host.toast('You received a movement. Drag to turn it.')
      }
    } catch {
      host.toast('That movement link could not be read.')
    }
    Object.assign(keep, init)
  }
  const s = keep as State
  const last: (P4 | null)[] = [null, null, null]
  const ids = [0, 0, 0]
  let drawing = false
  let now = 0

  // Adds a point to strand k when the source has moved far enough; radius grows with speed.
  const feed = (k: number, x: number, y: number, z: number, dt: number) => {
    const prev = last[k]
    const d = prev ? Math.hypot(x - prev[0], y - prev[1], z - prev[2]) : 1
    if (prev && d < 0.025) return
    if (s.pts.length >= MAX) return
    const speed = prev ? d / Math.max(now - prev[3], dt) : 0
    const r = Math.min(0.018 + speed * 0.03, 0.065)
    if (!prev) ids[k] = ++s.strand
    s.pts.push([x, y, z, r, ids[k]])
    last[k] = [x, y, z, now]
  }

  return {
    frame(f: Frame, p: Params) {
      gl.disable(gl.BLEND)
      now = performance.now() / 1000
      const { pose } = f
      if (s.rec > now) {
        if (pose)
        // Two strands, interleaved in time, so each needs its own run of points:
        // the left hand fills the first half of the budget, the right the second.
        for (const [k, j] of [[0, 15], [1, 16]] as const)
          if (pose[j].v > 0.05) feed(k, pose[j].x * aspect, pose[j].y, Math.max(-0.5, Math.min(0.5, pose[j].z * 0.6)), f.dt)
      } else if (s.rec) {
        s.rec = 0
        host.toast(s.pts.length > 1 ? 'Movement captured as matter. Drag to turn it.' : 'No hand movement was seen.')
      }
      if (p.spin && !drawing) s.yaw += f.dt * 0.5
      let [dx, dy] = [0, 0]
      if (p.anchor === 'body' && pose && pose[23].v > 0.3) {
        const hips: [number, number] = [((pose[23].x + pose[24].x) / 2) * aspect, (pose[23].y + pose[24].y) / 2]
        s.hips ??= hips
        ;[dx, dy] = [hips[0] - s.hips[0], hips[1] - s.hips[1]]
      } else s.hips = null
      c.draw(null, show, {
        cur: f.tex,
        pts: turn(order(s.pts), s.yaw, s.pitch, dx, dy),
        n: s.pts.length,
        aspect,
        t: f.t,
        fine: +!!p.fine,
        mat: MATS.indexOf(p.material as string),
      })
    },
    pointer(e: Pointer, p: Params) {
      if (p.mode === 'draw') {
        if (e.phase === 'down') last[2] = null
        drawing = e.phase !== 'up'
        // Depth comes from the stroke itself: it spirals towards and away from the viewer.
        if (drawing) feed(2, e.x * aspect, e.y, 0.18 * Math.sin(s.pts.length * 0.35), 1 / 60)
      } else if (e.phase === 'move') {
        s.yaw += e.dx * 5
        s.pitch = Math.max(-1.4, Math.min(1.4, s.pitch + e.dy * 4))
      }
    },
    action(key: string) {
      if (key === 'capture') {
        s.pts = []
        last.fill(null)
        s.yaw = s.pitch = 0
        s.rec = now + 4
        host.toast('Move your hands. Capturing 4 seconds…')
      } else if (key === 'clear') {
        s.pts = []
        last.fill(null)
      } else if (key === 'share') {
        if (s.pts.length < 2) return host.toast('Capture or draw a movement first.')
        const q = (v: number) => Math.max(-127, Math.min(127, Math.round(v)))
        host.share('motion', pack(Int8Array.from(order(s.pts).flatMap((p) => [q((p[0] / aspect) * 254 - 127), q(p[1] * 254 - 127), q(p[2] * 127), q(p[3] * 1000)]))))
      }
    },
    dispose() {},
  }
}

/** Strands are recorded interleaved; the shader wants each one contiguous, its first radius negative. */
function order(pts: P5[]): P4[] {
  const seen = new Set<number>()
  return pts
    .map((p, i) => [p, i] as const)
    .sort((a, b) => a[0][4] - b[0][4] || a[1] - b[1])
    .map(([p]) => {
      const first = !seen.has(p[4])
      seen.add(p[4])
      return [p[0], p[1], p[2], first ? -p[3] : p[3]]
    })
}

export const dna: EngineDef = {
  id: 'dna',
  no: '02',
  name: 'MOTION DNA',
  line: 'Movement stays behind as solid matter.',
  help: 'Capture records 4 s of both hands and turns the paths into a solid: fast movement is thick, slow is thin. Or pick Draw and trace a path yourself. In Turn mode, drag to rotate it. Share sends the movement itself, not a video.',
  controls: [
    { key: 'capture', label: 'Capture 4 s', type: 'action' },
    { key: 'mode', label: 'Drag', type: 'select', options: ['turn', 'draw'], value: 'turn' },
    { key: 'material', label: 'Matter', type: 'select', options: MATS, value: 'liquid metal' },
    { key: 'anchor', label: 'Anchor', type: 'select', options: ['room', 'body'], value: 'room' },
    { key: 'spin', label: 'Spin', type: 'toggle', value: true },
    { key: 'fine', label: 'Fine render', type: 'toggle', value: false },
    { key: 'share', label: 'Share', type: 'action' },
    { key: 'clear', label: 'Clear', type: 'action' },
  ],
  create,
}
