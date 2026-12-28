import type { NewPost } from "../store";
import type { MemePost, Post, ThoughtPost } from "../types";
import { loadImage } from "./media";
import { memeToDataURL, SIZE } from "./meme";
import { hash, moodOf } from "./palette";

const plain = (t: string) => t.replaceAll("||", "");
const canvas = () => {
  const c = document.createElement("canvas");
  c.width = c.height = SIZE;
  return [c, c.getContext("2d")!] as const;
};

function splice(a: ThoughtPost, b: ThoughtPost): NewPost {
  const wa = plain(a.text).split(/\s+/);
  const wb = plain(b.text).split(/\s+/);
  const text = [
    ...wa.slice(0, Math.ceil(wa.length / 2)),
    ...wb.slice(Math.floor(wb.length / 2)),
  ]
    .join(" ")
    .slice(0, 280);
  return { kind: "thought", text, mood: a.mood, blend: b.mood, font: b.font };
}

async function shatter(a: MemePost, b: MemePost): Promise<NewPost> {
  const [ia, ib] = await Promise.all([loadImage(a.image), loadImage(b.image)]);
  const [c, ctx] = canvas();
  ctx.drawImage(ia, 0, 0, SIZE, SIZE);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(SIZE * 0.62, 0);
  ctx.lineTo(SIZE, 0);
  ctx.lineTo(SIZE, SIZE);
  ctx.lineTo(SIZE * 0.38, SIZE);
  ctx.clip();
  ctx.drawImage(ib, 0, 0, SIZE, SIZE);
  ctx.restore();
  let h = hash(a.id + b.id);
  for (let i = 0; i < 9; i++) {
    h = (h * 1103515245 + 12345) & 0x7fffffff;
    const y = h % (SIZE - 90);
    const band = 24 + ((h >> 8) % 60);
    const dx = ((h >> 4) % 160) - 80;
    ctx.drawImage(c, 0, y, SIZE, band, dx, y, SIZE, band);
  }
  return {
    kind: "meme",
    image: c.toDataURL("image/jpeg", 0.85),
    caption: [a.caption, b.caption].filter(Boolean).join(" × "),
  };
}

async function brand(t: ThoughtPost, m: MemePost): Promise<NewPost> {
  const [c, ctx] = canvas();
  ctx.drawImage(await loadImage(m.image), 0, 0, SIZE, SIZE);
  const g = ctx.createLinearGradient(0, 0, SIZE, SIZE);
  moodOf(t.mood).colors.forEach((col, i) => g.addColorStop(i / 2, col));
  ctx.globalCompositeOperation = "color";
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIZE, SIZE);
  const text = plain(t.text).slice(0, 140);
  const size = text.length > 80 ? 64 : text.length > 40 ? 84 : 120;
  const image = memeToDataURL(
    {
      template: null,
      filter: "none",
      layers: [{ id: "t", text, x: 0.5, y: 0.5, size, color: "#ffffff" }],
    },
    c,
  );
  return { kind: "meme", image, caption: m.caption };
}

// Collides two posts into a new one: thoughts splice, memes shatter, a thought brands a meme.
export async function fuse(a: Post, b: Post): Promise<NewPost> {
  const parents = [...new Set([a.author, b.author])];
  const out =
    a.kind === "thought" && b.kind === "thought"
      ? splice(a, b)
      : a.kind === "meme" && b.kind === "meme"
        ? await shatter(a, b)
        : await brand(
            (a.kind === "thought" ? a : b) as ThoughtPost,
            (a.kind === "meme" ? a : b) as MemePost,
          );
  return { ...out, parents };
}
