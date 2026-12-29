// 07 REALITY PHYSICS: the picture is treated as matter. Paint a region and it
// obeys a different law there: it falls upwards, swirls, or turns liquid.
import type { EngineDef, Frame, Host, Params, Pointer } from '../core'
import type { Ctx } from '../gl'
import { NOISE } from '../glsl'

// Law map: rg = force direction (biased by .5), b = liquid, a = strength.
const PAINT = `
uniform sampler2D law; uniform vec3 brush; uniform vec4 value; uniform float aspect, erase, swirl;
in vec2 uv; out vec4 o;
void main(){
  vec4 m = texture(law, uv);
  vec2 d = (uv - brush.xy) * vec2(aspect, 1.);
  float k = 1. - smoothstep(brush.z * .35, brush.z, length(d));
  vec4 v = value;
  if (swirl > .5) v.rg = normalize(vec2(-d.y, d.x) + 1e-5) * .5 + .5;
  o = erase > .5 ? vec4(m.rg, m.ba * (1. - k)) : vec4(mix(m.rgb, v.rgb, k), max(m.a, k * v.a));
}`

// State: rg = how far each pixel of matter has been displaced, b = wave height, a = wave velocity (all biased by .5).
const STEP = NOISE + `
uniform sampler2D sim, law, cur, prev; uniform vec2 px; uniform float dt, force, visc, t;
in vec2 uv; out vec4 o;
void main(){
  vec4 l = texture(law, uv);
  vec2 g = (l.rg - .5) * 2. * l.a * (1. - l.b);
  float moved = abs(texture(cur, uv).a - texture(prev, uv).a);
  // Matter flows along the law, carrying its displacement with it.
  vec4 s = texture(sim, uv - g * dt * .25);
  vec2 d = s.rg - .5;
  // Uneven pull makes strands rather than a rigid slide.
  float strand = .35 + 1.3 * noise(vec2(dot(uv, vec2(-g.y, g.x)) * 60., floor(t * .5)));
  d += g * dt * force * strand * .6;
  // A moving body throws the matter around it outwards.
  vec2 push = vec2(texture(cur, uv - vec2(px.x * 2., 0.)).a - texture(cur, uv + vec2(px.x * 2., 0.)).a, texture(cur, uv - vec2(0., px.y * 2.)).a - texture(cur, uv + vec2(0., px.y * 2.)).a);
  d += push * moved * .05 * l.a;
  // Viscosity: still regions set, regions with movement stay runny.
  float relax = mix(visc, visc * .15, clamp(moved * 4., 0., 1.));
  d *= exp(-relax * dt * (1. - .9 * l.a * (1. - visc * .25)));
  d = clamp(d, -.49, .49);

  float hgt = s.b - .5, vel = s.a - .5;
  float lap = texture(sim, uv + vec2(px.x, 0.)).b + texture(sim, uv - vec2(px.x, 0.)).b + texture(sim, uv + vec2(0., px.y)).b + texture(sim, uv - vec2(0., px.y)).b - 2. - 4. * hgt;
  vel = (vel + lap * .22) * .99 + moved * .12 * l.b;
  hgt = (hgt + vel) * mix(.9, 1., l.b);
  o = vec4(d + .5, clamp(hgt, -.49, .49) + .5, clamp(vel, -.49, .49) + .5);
}`

const SHOW = `
uniform sampler2D cur, sim, law; uniform vec2 px; uniform vec3 brush; uniform float aspect, show, t;
in vec2 uv; out vec4 o;
void main(){
  vec4 s = texture(sim, uv), l = texture(law, uv);
  vec2 d = s.rg - .5;
  vec2 grad = vec2(texture(sim, uv + vec2(px.x, 0.)).b - texture(sim, uv - vec2(px.x, 0.)).b, texture(sim, uv + vec2(0., px.y)).b - texture(sim, uv - vec2(0., px.y)).b);
  vec2 q = clamp(uv - d + grad * .5 * l.b, 0., 1.);
  vec3 col = texture(cur, q).rgb;
  col += min(pow(max(grad.x + grad.y, 0.) * 4., 2.), .45) * l.b;                     // light on the liquid surface
  col *= 1. - .25 * smoothstep(.0, .12, length(d));                          // stretched matter thins and darkens
  if (show > .5) {
    vec2 g = (l.rg - .5) * 2.;
    float arrows = smoothstep(.75, 1., sin(dot(uv * vec2(aspect, 1.), g) * 90. - t * 6.)) * (1. - l.b);
    col += l.a * (vec3(.75, 1., .2) * (.03 + arrows * .12) + vec3(.1, .5, 1.) * l.b * .15);
  }
  float ring = abs(length((uv - brush.xy) * vec2(aspect, 1.)) - brush.z);
  col = mix(col, vec3(1.), (1. - smoothstep(.0, .004, ring)) * .7 * step(.001, brush.z));
  o = vec4(col, 1.);
}`

const COPY = `uniform sampler2D src; in vec2 uv; out vec4 o; void main(){ o = texture(src, uv); }`

const LAWS: Record<string, [number, number, number, number]> = {
  'fall up': [0.5, 1, 0, 1],
  'fall down': [0.5, 0, 0, 1],
  'fall left': [0, 0.5, 0, 1],
  'fall right': [1, 0.5, 0, 1],
  swirl: [0.5, 0.5, 0, 1],
  liquid: [0.5, 0.5, 1, 1],
}

function create(c: Ctx, w: number, h: number, _host: Host, kept: Record<string, unknown>) {
  const { gl } = c
  const aspect = w / h
  const [sw, sh] = [Math.round(w / 2), Math.round(h / 2)]
  const fmt = c.float ? 'rgba16f' : 'rgba8'
  const sim = c.swap(sw, sh, fmt)
  c.clear(sim.read, 0.5, 0.5, 0.5, 0.5)
  c.clear(sim.write, 0.5, 0.5, 0.5, 0.5)
  const law = c.swap(sw, sh)
  c.carry(kept, 'law', law.read)
  const prev = c.target(sw, sh)
  const paint = c.prog(PAINT)
  const step = c.prog(STEP)
  const show = c.prog(SHOW)
  const copy = c.prog(COPY)
  let strokes: [number, number][] = []
  let cursor: [number, number, number] = [0, 0, 0]

  return {
    frame(f: Frame, p: Params) {
      gl.disable(gl.BLEND)
      const size = p.size as number
      if (p.hand && f.pose) for (const i of [19, 20]) if (f.pose[i].v > 0.6) strokes.push([f.pose[i].x, f.pose[i].y])
      for (const [x, y] of strokes) {
        c.draw(law.write, paint, {
          law: law.read,
          brush: [x, y, size],
          value: LAWS[p.law as string] ?? LAWS['fall up'],
          aspect,
          erase: +(p.law === 'normal'),
          swirl: +(p.law === 'swirl'),
        })
        law.flip()
      }
      strokes = []
      c.draw(sim.write, step, {
        sim: sim.read,
        law: law.read,
        cur: f.tex,
        prev,
        px: [1 / sw, 1 / sh],
        dt: f.dt,
        force: p.force as number,
        visc: p.visc as number,
        t: f.t,
      })
      sim.flip()
      c.draw(prev, copy, { src: f.tex })
      c.draw(null, show, { cur: f.tex, sim: sim.read, law: law.read, px: [1 / sw, 1 / sh], brush: cursor, aspect, show: +!!p.show, t: f.t })
    },
    pointer(e: Pointer, p: Params) {
      strokes.push([e.x, e.y])
      cursor = e.phase === 'up' ? [0, 0, 0] : [e.x, e.y, p.size as number]
    },
    action(key: string) {
      if (key !== 'clear') return
      for (const t of [law.read, law.write]) c.clear(t)
      for (const t of [sim.read, sim.write]) c.clear(t, 0.5, 0.5, 0.5, 0.5)
    },
    dispose() {
      kept.law = law.read
      c.free(sim.read, sim.write, law.write, prev)
    },
  }
}

export const physics: EngineDef = {
  id: 'physics',
  no: '07',
  name: 'REALITY PHYSICS',
  line: 'Paint a region and rewrite its laws.',
  help: 'Pick a law and paint: inside the region the picture itself falls upwards, sideways, swirls, or turns liquid and ripples when something moves. Viscosity decides how quickly matter sets again; moving bodies keep it runny.',
  controls: [
    { key: 'law', label: 'Law', type: 'select', options: [...Object.keys(LAWS), 'normal'], value: 'fall up' },
    { key: 'size', label: 'Brush', type: 'range', min: 0.03, max: 0.4, value: 0.16 },
    { key: 'force', label: 'Force', type: 'range', min: 0, max: 2, value: 1 },
    { key: 'visc', label: 'Viscosity', type: 'range', min: 0.1, max: 4, value: 1.2 },
    { key: 'hand', label: 'Paint with hands', type: 'toggle', value: false },
    { key: 'show', label: 'Show laws', type: 'toggle', value: true },
    { key: 'clear', label: 'Clear', type: 'action' },
  ],
  create,
}
