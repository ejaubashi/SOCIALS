export type ThoughtFont = "display" | "serif" | "mono";

type PostBase = {
  id: string;
  createdAt: number;
  author: string;
  reactions: Record<string, number>;
  mine: Record<string, number>;
  parents?: string[];
  own?: boolean;
};

// One typing step: wait `dt` ms, keep the first `keep` characters, then append `add`.
export type GhostOp = [dt: number, keep: number, add: string];

export type ThoughtPost = PostBase & {
  kind: "thought";
  text: string;
  mood: string;
  font: ThoughtFont;
  blend?: string;
  ghost?: GhostOp[];
};

export type MemePost = PostBase & {
  kind: "meme";
  image: string;
  caption: string;
};

export type Post = ThoughtPost | MemePost;

export type Slide = {
  id: string;
  mood: string;
  text: string;
  sigil: string;
  image?: string;
};

export type Story = {
  id: string;
  createdAt: number;
  author: string;
  slides: Slide[];
  seen: boolean;
  pinned?: boolean;
  own?: boolean;
};

export type ComposerKind = "thought" | "meme" | "story";
