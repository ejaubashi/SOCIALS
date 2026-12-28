import { hash } from './palette'

let ctx: AudioContext | null = null
const SCALE = [0, 3, 5, 7, 10]
const WAVES: OscillatorType[] = ['sine', 'triangle', 'sawtooth']

// Plays a short chord derived from the seed, so every post has its own sound.
export function chord(seed: string, power = 1) {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  const h = hash(seed)
  const t = ctx.currentTime
  const root = 110 * 2 ** ((h % 12) / 12)
  const out = ctx.createGain()
  out.gain.value = Math.min(0.28, 0.07 + power * 0.02)
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 900 + (h % 7) * 300
  const delay = ctx.createDelay()
  delay.delayTime.value = 0.19
  const fb = ctx.createGain()
  fb.gain.value = 0.32
  out.connect(lp).connect(ctx.destination)
  lp.connect(delay).connect(fb).connect(delay)
  delay.connect(ctx.destination)
  for (let i = 0; i < 4; i++) {
    const deg = (h >> (i * 3)) % 10
    const o = ctx.createOscillator()
    o.type = WAVES[(h >> 5) % WAVES.length]
    o.frequency.value = root * 2 ** ((SCALE[deg % 5] + 12 * Math.floor(deg / 5) + 12) / 12)
    const g = ctx.createGain()
    const at = t + i * 0.075
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(0.5, at + 0.015)
    g.gain.exponentialRampToValueAtTime(0.001, at + 1.3)
    o.connect(g).connect(out)
    o.start(at)
    o.stop(at + 1.4)
  }
  // The feedback loop never falls silent by itself, so tear the graph down once the tail has faded.
  setTimeout(() => [out, lp, delay, fb].forEach((n) => n.disconnect()), 5000)
}
