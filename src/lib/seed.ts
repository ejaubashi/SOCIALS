import type { Post, Story } from '../types'
import { memeToDataURL, type MemeState } from './meme'
import { uid } from './palette'

const MIN = 60_000

const memes: { author: string; caption: string; ago: number; state: MemeState }[] = [
  {
    author: 'glitch_moth_07',
    caption: 'every single time',
    ago: 14,
    state: {
      template: 'cry',
      filter: 'none',
      layers: [
        { id: 'a', text: 'me: one quick fix before bed', x: 0.5, y: 0.12, size: 92, color: '#ffffff' },
        { id: 'b', text: '4:37 am', x: 0.5, y: 0.9, size: 130, color: '#ffffff' },
      ],
    },
  },
  {
    author: 'velvet_orca_33',
    caption: '',
    ago: 95,
    state: {
      template: 'moai',
      filter: 'noir',
      layers: [
        { id: 'a', text: 'when the code works', x: 0.5, y: 0.1, size: 100, color: '#ffffff' },
        { id: 'b', text: "and you don't know why", x: 0.5, y: 0.9, size: 96, color: '#ffffff' },
      ],
    },
  },
  {
    author: 'turbo_koi_91',
    caption: 'certified deep fried',
    ago: 300,
    state: {
      template: 'fire',
      filter: 'fried',
      layers: [
        { id: 'a', text: 'this is fine', x: 0.5, y: 0.88, size: 150, color: '#ffffff' },
        { id: 'b', text: '👌', x: 0.82, y: 0.2, size: 200, color: '#fff', sticker: true },
      ],
    },
  },
]

const thoughts: [string, string, string, 'display' | 'serif' | 'mono', number][] = [
  ['lucid_raven_12', 'the internet was better when it was weird.', 'acid', 'display', 3],
  ['feral_lynx_58', 'Somewhere a group chat is being renamed for the ninth time today, and honestly that is culture.', 'bone', 'serif', 41],
  ['glitch_moth_07', '> ship it\n> regret it\n> ship it again', 'void', 'mono', 130],
  ['cosmic_wasp_44', 'touch grass, then post about it', 'solar', 'display', 220],
  ['velvet_orca_33', 'Nobody tells you that being an adult is mostly deciding what to eat. Forever.', 'plasma', 'serif', 480],
  ['neon_fox_21', 'ideas are free. finishing is expensive.', 'abyss', 'display', 700],
]

const rnd = () => ({ '🔥': 3 + Math.floor(Math.random() * 90), '😂': Math.floor(Math.random() * 60), '💀': Math.floor(Math.random() * 40) })

export async function buildSeed(): Promise<{ posts: Post[]; stories: Story[] }> {
  await Promise.race([document.fonts.load('100px Anton'), new Promise((r) => setTimeout(r, 2500))])
  const now = Date.now()
  const posts: Post[] = [
    ...memes.map(
      (m): Post => ({
        id: uid(),
        kind: 'meme',
        author: m.author,
        caption: m.caption,
        createdAt: now - m.ago * MIN,
        image: memeToDataURL(m.state, null),
        reactions: rnd(),
        mine: [],
      }),
    ),
    ...thoughts.map(
      ([author, text, mood, font, ago]): Post => ({
        id: uid(),
        kind: 'thought',
        author,
        text,
        mood,
        font,
        createdAt: now - ago * MIN,
        reactions: rnd(),
        mine: [],
      }),
    ),
  ].sort((a, b) => b.createdAt - a.createdAt)

  const story = (author: string, slides: [string, string, string][]): Story => ({
    id: uid(),
    author,
    createdAt: now,
    seen: false,
    pinned: true,
    slides: slides.map(([mood, emoji, text]) => ({ id: uid(), mood, emoji, text })),
  })
  const stories = [
    story('lucid_raven_12', [
      ['plasma', '🌆', 'golden hour hit different today'],
      ['abyss', '🎧', 'on repeat since monday'],
    ]),
    story('turbo_koi_91', [
      ['acid', '🛹', 'landed it. first try. (17th try)'],
      ['solar', '🍜', 'reward ramen'],
      ['void', '😴', 'gn'],
    ]),
    story('feral_lynx_58', [['bone', '📚', 'reading week, do not perceive me']]),
  ]
  return { posts, stories }
}
