import { drawSigil } from "./sigils";

export const SIZE = 1080;

export type Layer = {
  id: string;
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
  sticker?: boolean;
};

export type Template = { id: string; sigil: string; colors: [string, string] };

export const TEMPLATES: Template[] = [
  { id: "drip", sigil: "drip", colors: ["#38bdf8", "#1e1b4b"] },
  { id: "prism", sigil: "prism", colors: ["#a8a29e", "#1c1917"] },
  { id: "bloom", sigil: "bloom", colors: ["#fb7185", "#fde047"] },
  { id: "void", sigil: "void", colors: ["#3f3f46", "#09090b"] },
  { id: "eye", sigil: "eye", colors: ["#bef264", "#166534"] },
  { id: "orbit", sigil: "orbit", colors: ["#f0abfc", "#581c87"] },
  { id: "moon", sigil: "moon", colors: ["#fdba74", "#7c2d12"] },
  { id: "spark", sigil: "spark", colors: ["#fde047", "#b91c1c"] },
];

export const FILTERS = [
  { id: "none", name: "Clean", css: "none" },
  {
    id: "fried",
    name: "Deep fried",
    css: "contrast(1.9) saturate(2.8) brightness(1.1)",
  },
  { id: "noir", name: "Noir", css: "grayscale(1) contrast(1.35)" },
  { id: "vapor", name: "Vapor", css: "hue-rotate(240deg) saturate(1.7)" },
];

export type MemeState = {
  template: string | null;
  filter: string;
  layers: Layer[];
};
export type Box = { x: number; y: number; w: number; h: number };

function drawTemplate(ctx: CanvasRenderingContext2D, t: Template) {
  const g = ctx.createRadialGradient(
    SIZE / 2,
    SIZE / 2,
    60,
    SIZE / 2,
    SIZE / 2,
    SIZE * 0.78,
  );
  g.addColorStop(0, t.colors[0]);
  g.addColorStop(1, t.colors[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.save();
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.fillStyle = "rgba(255,255,255,0.09)";
  for (let i = 0; i < 18; i++) {
    ctx.rotate((Math.PI * 2) / 18);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(SIZE, -70);
    ctx.lineTo(SIZE, 70);
    ctx.fill();
  }
  ctx.restore();
  drawSigil(
    ctx,
    t.sigil,
    SIZE / 2 + 14,
    SIZE / 2 + 14,
    560,
    "rgba(0,0,0,0.35)",
  );
  drawSigil(ctx, t.sigil, SIZE / 2, SIZE / 2, 560, "rgba(255,255,255,0.92)");
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > max) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  return out;
}

export function renderMeme(
  ctx: CanvasRenderingContext2D,
  state: MemeState,
  img: CanvasImageSource | null,
): Record<string, Box> {
  const boxes: Record<string, Box> = {};
  ctx.save();
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.filter = FILTERS.find((f) => f.id === state.filter)?.css ?? "none";
  if (img) {
    const iw =
      (img as HTMLImageElement).naturalWidth ||
      (img as HTMLCanvasElement).width;
    const ih =
      (img as HTMLImageElement).naturalHeight ||
      (img as HTMLCanvasElement).height;
    const k = Math.max(SIZE / iw, SIZE / ih);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.drawImage(
      img,
      (SIZE - iw * k) / 2,
      (SIZE - ih * k) / 2,
      iw * k,
      ih * k,
    );
  } else {
    drawTemplate(
      ctx,
      TEMPLATES.find((t) => t.id === state.template) ?? TEMPLATES[0],
    );
  }
  ctx.filter = "none";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  for (const l of state.layers) {
    if (!l.text.trim()) continue;
    const cx = l.x * SIZE;
    const cy = l.y * SIZE;
    if (l.sticker) {
      drawSigil(
        ctx,
        l.text,
        cx + l.size * 0.03,
        cy + l.size * 0.03,
        l.size,
        "#000",
      );
      drawSigil(ctx, l.text, cx, cy, l.size, l.color);
      boxes[l.id] = {
        x: cx - l.size * 0.6,
        y: cy - l.size * 0.6,
        w: l.size * 1.2,
        h: l.size * 1.2,
      };
      continue;
    }
    ctx.font = `${l.size}px Anton, Impact, sans-serif`;
    const lines = wrap(ctx, l.text.toUpperCase(), SIZE * 0.92);
    const lh = l.size * 1.12;
    const top = cy - ((lines.length - 1) * lh) / 2;
    let w = 0;
    ctx.strokeStyle = l.color === "#000000" ? "#fff" : "#000";
    ctx.lineWidth = l.size / 6;
    ctx.fillStyle = l.color;
    lines.forEach((line, i) => {
      w = Math.max(w, ctx.measureText(line).width);
      ctx.strokeText(line, cx, top + i * lh);
      ctx.fillText(line, cx, top + i * lh);
    });
    boxes[l.id] = {
      x: cx - w / 2 - 20,
      y: top - lh / 2,
      w: w + 40,
      h: lines.length * lh,
    };
  }
  ctx.restore();
  return boxes;
}

export function memeToDataURL(state: MemeState, img: CanvasImageSource | null) {
  const c = document.createElement("canvas");
  c.width = c.height = SIZE;
  renderMeme(c.getContext("2d")!, state, img);
  return c.toDataURL("image/jpeg", 0.85);
}
