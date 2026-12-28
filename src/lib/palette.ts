export type Mood = {
  id: string
  name: string
  colors: [string, string, string]
  fg: string
}

export const MOODS: Mood[] = [
  {
    id: 'acid',
    name: 'Acid',
    colors: ['#d9f99d', '#4ade80', '#22d3ee'],
    fg: '#04130a',
  },
  {
    id: 'plasma',
    name: 'Plasma',
    colors: ['#f0abfc', '#e11d48', '#7c3aed'],
    fg: '#ffffff',
  },
  {
    id: 'solar',
    name: 'Solar',
    colors: ['#fde047', '#fb923c', '#ef4444'],
    fg: '#1a0a02',
  },
  {
    id: 'abyss',
    name: 'Abyss',
    colors: ['#0f172a', '#1e3a8a', '#06b6d4'],
    fg: '#e0f2fe',
  },
  {
    id: 'bone',
    name: 'Bone',
    colors: ['#fafaf9', '#e7e5e4', '#d6d3d1'],
    fg: '#0c0a09',
  },
  {
    id: 'void',
    name: 'Void',
    colors: ['#09090b', '#18181b', '#3f3f46'],
    fg: '#f4f4f5',
  },
]

export const moodOf = (id: string) => MOODS.find((m) => m.id === id) ?? MOODS[0]

export const moodCss = (id: string, blend?: string) => {
  const [a, b, c] = moodOf(id).colors
  if (!blend) return `linear-gradient(135deg, ${a}, ${b} 55%, ${c})`
  const [, e, f] = moodOf(blend).colors
  return `linear-gradient(135deg, ${a}, ${b} 35%, ${e} 65%, ${f})`
}

type Charged = { createdAt: number; reactions: Record<string, number> }
export const energyOf = (p: Charged) => Object.values(p.reactions).reduce((a, b) => a + b, 0)

// 0 = fresh, 1 = fully eroded. Energy from reactions extends a post's life.
export const decayOf = (p: Charged, now = Date.now()) => Math.min(1, (now - p.createdAt) / 3_600_000 / (8 + energyOf(p)))

export const decayMask = (decay: number) => {
  const level = Math.round(Math.max(0, (decay - 0.25) / 0.75) * 5)
  if (!level) return undefined
  const t = 0.3 + level * 0.035
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='320'><filter id='f'><feTurbulence type='fractalNoise' baseFrequency='.03' numOctaves='3' seed='7' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 14 0 0 0 ${(-14 * t).toFixed(2)}'/></filter><rect width='100%' height='100%' filter='url(#f)'/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

export const VIBES = [
  { id: 'acid', h: 130 },
  { id: 'ice', h: 215 },
  { id: 'plasma', h: 330 },
  { id: 'solar', h: 65 },
]

export function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

export function timeAgo(ts: number) {
  const s = Math.max(1, Math.floor((Date.now() - ts) / 1000))
  if (s < 60) return 'now'
  if (s < 3600) return `${Math.floor(s / 60)}m`
  if (s < 86400) return `${Math.floor(s / 3600)}h`
  return `${Math.floor(s / 86400)}d`
}

export const uid = () => crypto.randomUUID()

// Hidden ink is written ||like this||.
export const INK = /\|\|([\s\S]+?)\|\|/g
export const redact = (text: string) => text.replace(INK, (_, w: string) => w.replace(/\S/g, '\u2588'))
