// 01 TIME//MATTER: every pixel carries its own clock. A painted "time map" (or
// the tracked subject) decides how far into the past each pixel looks.
import type { EngineDef, Frame, Host, Params, Pointer } from '../core'
import type { Ctx } from '../gl'
import { History, PAST } from '../history'

const FRAMES = 90

// Time map channels: R = playback rate (0..1 maps to -1..1), G = fixed delay,
// B = freeze weight, A = how much of this pixel has left the present.
const PAINT = `
uniform sampler2D map; uniform vec4 value; uniform vec3 brush; uniform float aspect, erase;
in vec2 uv; out vec4 o;
void main(){
  vec4 m = texture(map, uv);
  float k = smoothstep(brush.z, brush.z * .35, length((uv - brush.xy) * vec2(aspect, 1.)));
  o = erase > .5 ? vec4(m.rgb, m.a * (1. - k)) : vec4(mix(m.rgb, value.rgb, k), max(m.a, k));
}`

const STILL = `
uniform sampler2D still, cur; uniform vec3 brush; uniform float aspect, all;
in vec2 uv; out vec4 o;
void main(){
  float k = max(all, smoothstep(brush.z, brush.z * .35, length((uv - brush.xy) * vec2(aspect, 1.))));
  o = mix(texture(still, uv), texture(cur, uv), k);
}`

// Clean background plate: learn the scene wherever the subject is not standing.
const PLATE = `
uniform sampler2D plate, cur; uniform vec2 px; uniform float first;
in vec2 uv; out vec4 o;
void main(){
  vec4 c = texture(cur, uv);
  float m = c.a;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * .7854;
    m = max(m, texture(cur, uv + vec2(cos(a), sin(a)) * px * 6.).a);
  }
  o = vec4(mix(texture(plate, uv).rgb, c.rgb, max(first, (1. - m) * .08)), 1.);
}`

const SHOW = PAST + `
uniform sampler2D cur, map, still, plate;
uniform float scope, phase, seams, aspect; uniform vec4 value; uniform vec3 brush;
in vec2 uv; out vec4 o;
vec4 shifted(vec4 m){
  float d = m.g * (layers - 1.) + (1. - (m.r * 2. - 1.)) * phase;
  return mix(past(uv, d), texture(still, uv), m.b);
}
void main(){
  vec4 live = texture(cur, uv);
  vec3 col;
  if (scope < .5) {
    vec4 m = texture(map, uv);
    col = mix(live.rgb, shifted(m).rgb, m.a);
    // A thin spectral seam where past meets present.
    float edge = smoothstep(.07, 0., abs(m.a - .5)) * step(.0005, fwidth(m.a));
    col += seams * edge * (.5 + .5 * cos(6.283 * (uv.x + uv.y + phase * .02 + vec3(0., .33, .67)))) * .45;
  } else {
    vec4 s = shifted(value);
    vec3 bg = texture(plate, uv).rgb;
    col = scope < 1.5
      ? mix(mix(live.rgb, bg, live.a), s.rgb, s.a)   // subject lives in another time
      : mix(mix(s.rgb, bg, s.a), live.rgb, live.a);  // the world does
  }
  float ring = abs(length((uv - brush.xy) * vec2(aspect, 1.)) - brush.z);
  col = mix(col, vec3(1.), smoothstep(.004, .0, ring) * .7 * step(.001, brush.z));
  o = vec4(col, 1.);
}`

const TOOLS: Record<string, (amount: number) => [number, number, number, number]> = {
  freeze: () => [1, 0, 1, 1],
  rewind: () => [0, 0, 0, 1],
  slow: (a) => [0.5 + (1 - a) * 0.4, 0, 0, 1],
  echo: (a) => [1, 0.08 + a * 0.92, 0, 1],
}

function create(c: Ctx, w: number, h: number, _host: Host, kept: Record<string, unknown>) {
  const { gl } = c
  const hist = new History(c, w, h, FRAMES)
  const map = c.swap(w / 2, h / 2)
  const still = c.swap(w, h)
  // Subject and world freeze a whole frame; it must not overwrite the painted patches.
  const whole = c.swap(w, h)
  c.carry(kept, 'map', map.read)
  c.carry(kept, 'still', still.read)
  const plate = c.swap(w, h)
  const paint = c.prog(PAINT)
  const keep = c.prog(STILL)
  const learn = c.prog(PLATE)
  const show = c.prog(SHOW)
  let cursor: [number, number, number] = [0, 0, 0]
  let strokes: [number, number][] = []
  let down = false
  let tool = ''
  let scope = ''
  let grab = true
  let n = 0

  return {
    frame(f: Frame, p: Params) {
      gl.disable(gl.BLEND)
      const { tex, aspect } = f
      const size = p.size as number
      const value = (TOOLS[p.tool as string] ?? TOOLS.freeze)(p.amount as number)
      hist.push(tex)

      c.draw(plate.write, learn, { plate: plate.read, cur: tex, px: [1 / w, 1 / h], first: +(n < 2) })
      plate.flip()

      if (p.hand && f.pose) for (const i of [19, 20]) if (f.pose[i].v > 0.6) strokes.push([f.pose[i].x, f.pose[i].y])
      if (tool !== p.tool || scope !== p.scope) grab = true
      tool = p.tool as string
      scope = p.scope as string
      const region = p.scope === 'painted region'
      if (region) {
        for (const [x, y] of strokes) {
          const brush = [x, y, size]
          c.draw(map.write, paint, { map: map.read, value, brush, aspect, erase: +(tool === 'present') })
          map.flip()
          if (tool === 'freeze') {
            c.draw(still.write, keep, { still: still.read, cur: tex, brush, aspect, all: 0 })
            still.flip()
          }
        }
      } else if (grab || strokes.length) {
        c.draw(whole.write, keep, { still: whole.read, cur: tex, brush: [0, 0, 0], aspect, all: 1 })
        whole.flip()
      }
      grab = false
      strokes = []

      // One shared loop clock keeps every region's rewind in step.
      const loop = (FRAMES - 1) / 2
      c.draw(null, show, {
        ...hist.uniforms,
        cur: tex,
        map: map.read,
        still: region ? still.read : whole.read,
        plate: plate.read,
        scope: region ? 0 : p.scope === 'subject' ? 1 : 2,
        phase: n++ % loop,
        seams: +!!p.seams,
        aspect,
        value,
        brush: region && down ? cursor : [0, 0, 0],
      })
    },
    pointer(e: Pointer, p: Params) {
      down = e.phase !== 'up'
      cursor = [e.x, e.y, p.size as number]
      if (down) strokes.push([e.x, e.y])
    },
    action(key: string) {
      if (key === 'clear') {
        c.clear(map.read)
        c.clear(map.write)
      }
    },
    dispose() {
      hist.dispose()
      Object.assign(kept, { map: map.read, still: still.read })
      c.free(map.write, still.write, whole.read, whole.write, plate.read, plate.write)
    },
  }
}

export const time: EngineDef = {
  id: 'time',
  no: '01',
  name: 'TIME//MATTER',
  line: 'Paint regions of the picture into the past.',
  help: 'Pick a tool and drag on the picture. Freeze holds the moment you touched; rewind plays the last 1.5 s backwards; echo shows the past. Switch scope to send only the subject, or everything but the subject, into another time.',
  controls: [
    { key: 'tool', label: 'Tool', type: 'select', options: ['freeze', 'rewind', 'slow', 'echo', 'present'], value: 'freeze' },
    { key: 'scope', label: 'Scope', type: 'select', options: ['painted region', 'subject', 'world'], value: 'painted region' },
    { key: 'size', label: 'Brush', type: 'range', min: 0.03, max: 0.4, value: 0.14 },
    { key: 'amount', label: 'Amount', type: 'range', min: 0, max: 1, value: 0.5 },
    { key: 'hand', label: 'Paint with hands', type: 'toggle', value: false },
    { key: 'seams', label: 'Show seams', type: 'toggle', value: true },
    { key: 'clear', label: 'Clear', type: 'action' },
  ],
  create,
}
