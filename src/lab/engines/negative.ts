// 06 NEGATIVE SPACE: matter is generated from what is not there: the gap
// between two hands, or the empty room around a body.
import type { EngineDef, Frame, Params, Pointer } from '../core'
import type { Ctx } from '../gl'
import { NOISE } from '../glsl'

// Blurs the body mask outwards step by step: after many frames it approximates
// a distance field of the empty space around the silhouette.
const FIELD = `
uniform sampler2D cur, field; uniform vec2 px;
in vec2 uv; out vec4 o;
void main(){
  float m = texture(cur, uv).a, f = 0.;
  for (int i = 0; i < 8; i++) { float a = float(i) * .7854; f += texture(field, uv + vec2(cos(a), sin(a)) * px * 3.).r; }
  f = f / 8. * .985;
  float was = texture(field, uv).g;
  o = vec4(max(m, f), m, abs(m - was), 1.); // r = reach of the body, g = body now, b = where it just moved
}`

// Height and velocity of a membrane, driven by movement.
const WAVE = `
uniform sampler2D wave, field; uniform vec2 px; uniform float tension;
in vec2 uv; out vec4 o;
void main(){
  vec2 s = texture(wave, uv).rg - .5;
  float l = texture(wave, uv + vec2(px.x, 0.)).r + texture(wave, uv - vec2(px.x, 0.)).r + texture(wave, uv + vec2(0., px.y)).r + texture(wave, uv - vec2(0., px.y)).r - 2.;
  float v = (s.g + (l * .25 - s.r) * tension) * .985 + texture(field, uv).b * .25;
  o = vec4(clamp(s.r + v, -.5, .5) + .5, clamp(v, -.5, .5) + .5, 0., 1.);
}`

const SHOW = NOISE + `
uniform sampler2D cur, field, wave;
uniform vec2 a, b, px;
uniform float aspect, t, mode, grow, between;
in vec2 uv; out vec4 o;

vec3 film(float x){ return .5 + .5 * cos(6.283 * (x + vec3(0., .33, .67))); }

// Faceted crystal: nearest and second-nearest cell centre.
vec3 cells(vec2 q){
  vec2 i = floor(q), f = fract(q); float d1 = 9., d2 = 9.; vec2 id = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), c = g + vec2(hash(i + g), hash(i + g + 31.)) - f; float d = dot(c, c);
    if (d < d1) { d2 = d1; d1 = d; id = i + g; } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d2) - sqrt(d1), id);
}

void main(){
  vec4 live = texture(cur, uv);
  vec2 p = vec2(uv.x * aspect, uv.y);
  vec3 fld = texture(field, uv).rgb;
  vec3 col = live.rgb;
  float inside = 0.; vec2 q = p;

  if (mode < 1.5) {
    // The gap between two points: a lens-shaped region that fattens as they part.
    vec2 ab = b - a; float len = max(length(ab), 1e-3); vec2 dir = ab / len, nor = vec2(-dir.y, dir.x);
    vec2 r = p - (a + b) * .5; float x = dot(r, dir) / (len * .5), y = dot(r, nor);
    float width = len * .32 * grow * sqrt(max(1. - x * x, 0.));
    width *= .75 + .5 * fbm(vec2(x * 3., t * .2));
    inside = smoothstep(0., .012, width - abs(y)) * step(abs(x), 1.) * between;
    q = vec2(x * len, y) ;
  } else {
    // The empty room around the body: everything the silhouette has not reached.
    inside = smoothstep(.02, .3, fld.r) * (1. - smoothstep(.25, .6, fld.g)) * grow;
    inside = mix(inside, (1. - fld.g) * smoothstep(.0, .25, 1. - fld.r) , step(2.5, mode));
  }
  inside *= 1. - live.a;

  if (inside > .001) {
    if (mode < .5 || mode > 1.5 && mode < 2.5) {
      vec3 c = cells(q * 9. + (mode > 1.5 ? vec2(0., t * .15) : vec2(0.)));
      vec2 tilt = (vec2(hash(c.yz), hash(c.yz + 7.)) - .5) * .16;
      vec3 seen = texture(cur, clamp(uv + tilt, 0., 1.)).rgb;
      float edge = smoothstep(.06, .0, c.x);
      float glint = pow(hash(c.yz + floor(t * 2.)), 12.);
      vec3 crystal = seen * (.75 + .5 * hash(c.yz + 3.)) + film(hash(c.yz) + t * .05) * .22 + edge * .5 + glint;
      col = mix(col, crystal, inside);
    } else {
      // Membrane: a thin film whose colour follows its thickness, rippled by movement.
      float hgt = texture(wave, uv).r - .5;
      vec2 g = vec2(texture(wave, uv + vec2(px.x, 0.)).r - texture(wave, uv - vec2(px.x, 0.)).r, texture(wave, uv + vec2(0., px.y)).r - texture(wave, uv - vec2(0., px.y)).r);
      float thick = fbm(q * 4. + t * .15) + hgt * 3. + (mode > 1.5 ? fld.r * 2. : 0.);
      vec3 seen = texture(cur, clamp(uv + g * .6, 0., 1.)).rgb;
      col = mix(col, seen * .8 + film(thick * 1.1) * .2 + min(pow(max(g.x + g.y, 0.) * 5., 2.), .5) , inside);
    }
  }
  o = vec4(col, 1.);
}`

function create(c: Ctx, w: number, h: number) {
  const { gl } = c
  const aspect = w / h
  const [fw, fh] = [Math.round(w / 4), Math.round(h / 4)]
  const field = c.swap(fw, fh)
  const wave = c.swap(fw * 2, fh * 2)
  c.clear(wave.read, 0.5, 0.5, 0, 1)
  c.clear(wave.write, 0.5, 0.5, 0, 1)
  const spread = c.prog(FIELD)
  const ripple = c.prog(WAVE)
  const show = c.prog(SHOW)
  let a: [number, number] = [aspect * 0.35, 0.5]
  let b: [number, number] = [aspect * 0.65, 0.5]
  let grabbed = 0
  let seen = 0

  return {
    frame(f: Frame, p: Params) {
      gl.disable(gl.BLEND)
      c.draw(field.write, spread, { cur: f.tex, field: field.read, px: [1 / fw, 1 / fh] })
      field.flip()
      c.draw(wave.write, ripple, { wave: wave.read, field: field.read, px: [0.5 / fw, 0.5 / fh], tension: 0.6 })
      wave.flip()
      const { pose } = f
      // Fingertips when the tracker sees them, else the two handles you drag.
      if (p.hands && pose && pose[19].v > 0.25 && pose[20].v > 0.25) {
        a = [pose[19].x * aspect, pose[19].y]
        b = [pose[20].x * aspect, pose[20].y]
        seen = 1
      } else seen *= p.hands ? 0.9 : 1
      const mode = ['crystal', 'membrane', 'room crystal', 'room membrane'].indexOf(p.matter as string)
      c.draw(null, show, {
        cur: f.tex,
        field: field.read,
        wave: wave.read,
        a,
        b,
        px: [0.5 / fw, 0.5 / fh],
        aspect,
        t: f.t,
        mode: mode < 0 ? 0 : mode,
        grow: p.grow as number,
        between: p.hands ? seen : 1,
      })
    },
    pointer(e: Pointer) {
      const at: [number, number] = [e.x * aspect, e.y]
      if (e.phase === 'down') grabbed = Math.hypot(at[0] - a[0], at[1] - a[1]) < Math.hypot(at[0] - b[0], at[1] - b[1]) ? 0 : 1
      if (grabbed) b = at
      else a = at
    },
    dispose() {
      c.free(field.read, field.write, wave.read, wave.write)
    },
  }
}

export const negative: EngineDef = {
  id: 'negative',
  no: '06',
  name: 'NEGATIVE SPACE',
  line: 'What is not there becomes matter.',
  help: 'The gap between your two hands turns into crystal or a membrane that grows as they part; without tracked hands, drag the two ends yourself. The room modes fill the empty space around your body instead, and movement sends waves through it.',
  controls: [
    { key: 'matter', label: 'Matter', type: 'select', options: ['crystal', 'membrane', 'room crystal', 'room membrane'], value: 'crystal' },
    { key: 'hands', label: 'Between hands', type: 'toggle', value: false },
    { key: 'grow', label: 'Growth', type: 'range', min: 0.2, max: 2, value: 1 },
  ],
  create,
}
