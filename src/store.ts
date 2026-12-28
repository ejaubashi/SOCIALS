import { del, get, set } from 'idb-keyval'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { uid } from './lib/palette'
import type { Post, Slide, Story } from './types'

const DAY = 86_400_000

type NewPost =
  | { kind: 'thought'; text: string; mood: string; font: 'display' | 'serif' | 'mono' }
  | { kind: 'meme'; image: string; caption: string }

type State = {
  handle: string
  vibe: string
  seeded: boolean
  posts: Post[]
  stories: Story[]
  setHandle: (h: string) => void
  setVibe: (v: string) => void
  addPost: (p: NewPost) => void
  removePost: (id: string) => void
  react: (id: string, emoji: string) => void
  addStory: (slides: Slide[]) => void
  removeStory: (id: string) => void
  markSeen: (id: string) => void
  seed: (posts: Post[], stories: Story[]) => void
}

const ADJ = ['neon', 'feral', 'lucid', 'turbo', 'velvet', 'glitch', 'cosmic']
const NOUN = ['fox', 'moth', 'koi', 'lynx', 'orca', 'wasp', 'raven']
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)]

export const useStore = create<State>()(
  persist(
    (set) => ({
      handle: `${pick(ADJ)}_${pick(NOUN)}_${Math.floor(10 + Math.random() * 90)}`,
      vibe: 'acid',
      seeded: false,
      posts: [],
      stories: [],
      setHandle: (handle) => set({ handle }),
      setVibe: (vibe) => set({ vibe }),
      addPost: (p) =>
        set((s) => ({
          posts: [
            { ...p, id: uid(), createdAt: Date.now(), author: s.handle || 'anon', reactions: {}, mine: [], own: true } as Post,
            ...s.posts,
          ],
        })),
      removePost: (id) => set((s) => ({ posts: s.posts.filter((p) => p.id !== id) })),
      react: (id, emoji) =>
        set((s) => ({
          posts: s.posts.map((p) => {
            if (p.id !== id) return p
            const on = p.mine.includes(emoji)
            const n = Math.max(0, (p.reactions[emoji] ?? 0) + (on ? -1 : 1))
            return {
              ...p,
              reactions: { ...p.reactions, [emoji]: n },
              mine: on ? p.mine.filter((e) => e !== emoji) : [...p.mine, emoji],
            }
          }),
        })),
      addStory: (slides) =>
        set((s) => ({
          stories: [{ id: uid(), createdAt: Date.now(), author: s.handle || 'anon', slides, seen: false, own: true }, ...s.stories],
        })),
      removeStory: (id) => set((s) => ({ stories: s.stories.filter((x) => x.id !== id) })),
      markSeen: (id) => set((s) => ({ stories: s.stories.map((x) => (x.id === id ? { ...x, seen: true } : x)) })),
      seed: (posts, stories) => set({ posts, stories, seeded: true }),
    }),
    {
      name: 'socials-v1',
      storage: createJSONStorage(() => ({
        getItem: async (k) => (await get<string>(k)) ?? null,
        setItem: (k, v) => set(k, v),
        removeItem: (k) => del(k),
      })),
      partialize: ({ handle, vibe, seeded, posts, stories }) => ({ handle, vibe, seeded, posts, stories }),
    },
  ),
)

export const liveStories = (stories: Story[]) =>
  stories.filter((s) => s.pinned || Date.now() - s.createdAt < DAY)
