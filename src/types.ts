export type ThoughtFont = 'display' | 'serif' | 'mono'

type PostBase = {
  id: string
  createdAt: number
  author: string
  reactions: Record<string, number>
  mine: string[]
  own?: boolean
}

export type ThoughtPost = PostBase & {
  kind: 'thought'
  text: string
  mood: string
  font: ThoughtFont
}

export type MemePost = PostBase & {
  kind: 'meme'
  image: string
  caption: string
}

export type Post = ThoughtPost | MemePost

export type Slide = {
  id: string
  mood: string
  text: string
  emoji: string
  image?: string
}

export type Story = {
  id: string
  createdAt: number
  author: string
  slides: Slide[]
  seen: boolean
  pinned?: boolean
  own?: boolean
}

export type ComposerKind = 'thought' | 'meme' | 'story'
