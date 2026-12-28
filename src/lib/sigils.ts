export type SigilDef = {
  id: string;
  name: string;
  d: string;
  stroke?: boolean;
};

// All sigils are drawn in a 100x100 box. Filled ones use the even-odd rule.
export const SIGILS: SigilDef[] = [
  {
    id: "spark",
    name: "Spark",
    d: "M50 4Q55 45 96 50Q55 55 50 96Q45 55 4 50Q45 45 50 4Z",
  },
  {
    id: "void",
    name: "Void",
    d: "M50 8A42 42 0 1 0 50 92A42 42 0 1 0 50 8ZM50 36A14 14 0 1 1 50 64A14 14 0 1 1 50 36Z",
  },
  {
    id: "echo",
    name: "Echo",
    d: "M8 74A42 42 0 0 1 92 74M25 74A25 25 0 0 1 75 74M42 74A8 8 0 0 1 58 74",
    stroke: true,
  },
  { id: "bolt", name: "Bolt", d: "M60 4L18 56H44L36 96L82 42H55Z" },
  {
    id: "eye",
    name: "Eye",
    d: "M4 50Q50 2 96 50Q50 98 4 50ZM50 33A17 17 0 1 0 50 67A17 17 0 1 0 50 33Z",
  },
  {
    id: "bloom",
    name: "Bloom",
    d: "M50 8V92M8 50H92M20 20L80 80M80 20L20 80",
    stroke: true,
  },
  {
    id: "orbit",
    name: "Orbit",
    d: "M50 32A18 18 0 1 0 50 68A18 18 0 1 0 50 32ZM8 64Q46 6 92 36Q54 94 8 64Z",
    stroke: true,
  },
  {
    id: "glitch",
    name: "Glitch",
    d: "M8 16H68V34H8ZM30 41H92V59H30ZM14 66H58V84H14Z",
  },
  { id: "prism", name: "Prism", d: "M50 6L94 88H6ZM50 40L67 72H33Z" },
  {
    id: "tide",
    name: "Tide",
    d: "M6 32Q28 8 50 32T94 32M6 56Q28 32 50 56T94 56M6 80Q28 56 50 80T94 80",
    stroke: true,
  },
  { id: "moon", name: "Moon", d: "M62 6A44 44 0 1 0 94 62A34 34 0 1 1 62 6Z" },
  {
    id: "drip",
    name: "Drip",
    d: "M50 4Q84 52 84 66A34 34 0 0 1 16 66Q16 52 50 4Z",
  },
];

export const sigilOf = (id: string) => SIGILS.find((s) => s.id === id);
export const REACTIONS = ["spark", "void", "echo", "bolt", "eye"];

export function drawSigil(
  ctx: CanvasRenderingContext2D,
  id: string,
  cx: number,
  cy: number,
  size: number,
  color: string,
) {
  const s = sigilOf(id);
  if (!s) return;
  const p = new Path2D(s.d);
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 100, size / 100);
  if (s.stroke) {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 9;
    ctx.strokeStyle = color;
    ctx.stroke(p);
  } else {
    ctx.fillStyle = color;
    ctx.fill(p, "evenodd");
  }
  ctx.restore();
}

export const sigilSvg = (id: string, color = "currentColor") => {
  const s = sigilOf(id);
  if (!s) return "";
  const paint = s.stroke
    ? `fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"`
    : `fill="${color}" fill-rule="evenodd"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="${s.d}" ${paint}/></svg>`;
};
