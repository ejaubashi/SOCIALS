import { Plus, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fileToDataURL, loadImage } from "../lib/media";
import {
  FILTERS,
  memeToDataURL,
  renderMeme,
  SIZE,
  TEMPLATES,
  type Box,
  type Layer,
  type MemeState,
} from "../lib/meme";
import { uid } from "../lib/palette";
import { SIGILS, sigilOf } from "../lib/sigils";
import { useStore } from "../store";
import { Sigil } from "./Sigil";
import { Chip, Label, PostButton } from "./ui";

const COLORS = ["#ffffff", "#000000", "#fde047", "#f472b6"];

export function MemeEditor({ onDone }: { onDone: () => void }) {
  const addPost = useStore((s) => s.addPost);
  const canvas = useRef<HTMLCanvasElement>(null);
  const boxes = useRef<Record<string, Box>>({});
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [caption, setCaption] = useState("");
  const [sel, setSel] = useState<string | null>("top");
  const [state, setState] = useState<MemeState>({
    template: "drip",
    filter: "none",
    layers: [
      {
        id: "top",
        text: "top text",
        x: 0.5,
        y: 0.11,
        size: 110,
        color: "#ffffff",
      },
      {
        id: "bottom",
        text: "bottom text",
        x: 0.5,
        y: 0.89,
        size: 110,
        color: "#ffffff",
      },
    ],
  });
  const [fontReady, setFontReady] = useState(false);

  useEffect(() => {
    document.fonts.load("100px Anton").then(() => setFontReady(true));
  }, []);

  useEffect(() => {
    const ctx = canvas.current!.getContext("2d")!;
    boxes.current = renderMeme(ctx, state, img);
    const b = sel && boxes.current[sel];
    if (b) {
      ctx.save();
      ctx.setLineDash([18, 14]);
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#fff";
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.restore();
    }
  }, [state, img, sel, fontReady]);

  const patch = (id: string, p: Partial<Layer>) =>
    setState((s) => ({
      ...s,
      layers: s.layers.map((l) => (l.id === id ? { ...l, ...p } : l)),
    }));
  const add = (l: Omit<Layer, "id">) => {
    const id = uid();
    setState((s) => ({ ...s, layers: [...s.layers, { ...l, id }] }));
    setSel(id);
  };

  const point = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * SIZE,
      y: ((e.clientY - r.top) / r.height) * SIZE,
    };
  };
  const down = (e: React.PointerEvent) => {
    const p = point(e);
    const hit = [...state.layers].reverse().find((l) => {
      const b = boxes.current[l.id];
      return (
        b && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h
      );
    });
    setSel(hit?.id ?? null);
    if (!hit) return;
    drag.current = {
      id: hit.id,
      dx: p.x - hit.x * SIZE,
      dy: p.y - hit.y * SIZE,
    };
    canvas.current!.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = point(e);
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    patch(d.id, {
      x: clamp((p.x - d.dx) / SIZE),
      y: clamp((p.y - d.dy) / SIZE),
    });
  };

  const upload = async (f?: File) => {
    if (!f) return;
    setImg(await loadImage(await fileToDataURL(f, SIZE)));
    setState((s) => ({ ...s, template: null }));
  };

  return (
    <div className="grid gap-6 md:grid-cols-[1.1fr_1fr]">
      <div>
        <canvas
          ref={canvas}
          width={SIZE}
          height={SIZE}
          aria-label="Meme canvas"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={() => (drag.current = null)}
          className="aspect-square w-full touch-none rounded-[24px] border border-white/10 bg-black"
        />
        <p className="mt-2 text-center font-mono text-[11px] text-white/40">
          drag text and sigils to move them
        </p>
      </div>

      <div className="flex flex-col gap-5">
        <div>
          <Label>Canvas</Label>
          <div className="flex flex-wrap gap-2">
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                aria-label={`${t.id} template`}
                aria-pressed={state.template === t.id}
                onClick={() => {
                  setImg(null);
                  setState((s) => ({ ...s, template: t.id }));
                }}
                className={`grid h-11 w-11 place-items-center rounded-2xl text-white transition hover:scale-110 ${state.template === t.id ? "ring-2 ring-accent" : ""}`}
                style={{
                  background: `radial-gradient(circle, ${t.colors[0]}, ${t.colors[1]})`,
                }}
              >
                <Sigil id={t.sigil} className="h-6 w-6" />
              </button>
            ))}
            <label
              data-hot
              className={`flex h-11 cursor-pointer items-center gap-2 rounded-2xl border border-dashed border-white/30 px-3 text-xs font-bold hover:border-accent hover:text-accent ${img ? "border-accent text-accent" : ""}`}
            >
              <Upload className="h-4 w-4" /> Your image
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => upload(e.target.files?.[0])}
              />
            </label>
          </div>
        </div>

        <div>
          <Label>Filter</Label>
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <Chip
                key={f.id}
                active={state.filter === f.id}
                onClick={() => setState((s) => ({ ...s, filter: f.id }))}
              >
                {f.name}
              </Chip>
            ))}
          </div>
        </div>

        <div>
          <Label>Layers</Label>
          <div className="flex flex-col gap-2">
            {state.layers.map((l) => (
              <div
                key={l.id}
                onFocus={() => setSel(l.id)}
                className={`rounded-2xl border p-2 transition ${sel === l.id ? "border-accent bg-white/5" : "border-white/10"}`}
              >
                <div className="flex items-center gap-2">
                  {l.sticker ? (
                    <button
                      aria-label={`Select ${sigilOf(l.text)?.name} sigil`}
                      onClick={() => setSel(l.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1 text-left font-mono text-xs uppercase"
                    >
                      <Sigil id={l.text} className="h-5 w-5" />{" "}
                      {sigilOf(l.text)?.name}
                    </button>
                  ) : (
                    <input
                      value={l.text}
                      aria-label="Layer text"
                      onChange={(e) => patch(l.id, { text: e.target.value })}
                      className="min-w-0 flex-1 bg-transparent px-2 py-1 font-meme tracking-wide uppercase outline-none"
                    />
                  )}
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      aria-label={`Color ${c}`}
                      onClick={() => patch(l.id, { color: c })}
                      className={`h-5 w-5 shrink-0 rounded-full border border-white/40 ${l.color === c ? "ring-2 ring-accent" : ""}`}
                      style={{ background: c }}
                    />
                  ))}
                  <button
                    aria-label="Remove layer"
                    onClick={() =>
                      setState((s) => ({
                        ...s,
                        layers: s.layers.filter((x) => x.id !== l.id),
                      }))
                    }
                    className="rounded-full p-1.5 text-white/50 hover:bg-red-500/20 hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                {sel === l.id && (
                  <input
                    type="range"
                    aria-label="Layer size"
                    min={40}
                    max={l.sticker ? 500 : 220}
                    value={l.size}
                    onChange={(e) => patch(l.id, { size: +e.target.value })}
                    className="mt-1 w-full accent-(--color-accent)"
                  />
                )}
              </div>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Chip
              onClick={() =>
                add({
                  text: "new text",
                  x: 0.5,
                  y: 0.5,
                  size: 100,
                  color: "#ffffff",
                })
              }
            >
              <span className="flex items-center gap-1">
                <Plus className="h-3 w-3" /> Text
              </span>
            </Chip>
            {SIGILS.map(({ id: e, name }) => (
              <button
                key={e}
                aria-label={`Add ${name} sigil`}
                onClick={() =>
                  add({
                    text: e,
                    x: 0.3 + Math.random() * 0.4,
                    y: 0.3 + Math.random() * 0.4,
                    size: 220,
                    color: "#ffffff",
                    sticker: true,
                  })
                }
                className="rounded-xl p-1.5 transition hover:scale-125 hover:bg-white/10"
              >
                <Sigil id={e} className="h-5 w-5" />
              </button>
            ))}
          </div>
        </div>

        <input
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          maxLength={120}
          placeholder="caption (optional)"
          aria-label="Caption"
          className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm outline-none focus:border-accent"
        />
        <div className="flex justify-end">
          <PostButton
            onClick={() => {
              addPost({
                kind: "meme",
                image: memeToDataURL(state, img),
                caption: caption.trim(),
              });
              onDone();
            }}
          >
            Post meme
          </PostButton>
        </div>
      </div>
    </div>
  );
}
