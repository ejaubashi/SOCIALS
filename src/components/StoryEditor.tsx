import { ImagePlus, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { fileToDataURL } from "../lib/media";
import { MOODS, uid } from "../lib/palette";
import { SIGILS } from "../lib/sigils";
import { useStore } from "../store";
import type { Slide } from "../types";
import { Sigil } from "./Sigil";
import { SlideView } from "./SlideView";
import { Label, MoodPicker, PostButton } from "./ui";

const MAX_SLIDES = 8;
const blank = (n: number): Slide => ({
  id: uid(),
  mood: MOODS[n % MOODS.length].id,
  text: "",
  sigil: "",
});

export function StoryEditor({ onDone }: { onDone: () => void }) {
  const addStory = useStore((s) => s.addStory);
  const [slides, setSlides] = useState<Slide[]>(() => [blank(1)]);
  const [i, setI] = useState(0);
  const slide = slides[i];
  const patch = (p: Partial<Slide>) =>
    setSlides((s) => s.map((x, n) => (n === i ? { ...x, ...p } : x)));
  const hasContent = (s: Slide) => Boolean(s.text.trim() || s.image);
  const filled = slides.filter((s) => hasContent(s) || s.sigil);

  return (
    <div className="grid gap-6 md:grid-cols-[auto_1fr]">
      <SlideView
        slide={slide}
        className="mx-auto aspect-[9/16] h-[52dvh] max-h-[520px] rounded-[28px] border border-white/10"
      />

      <div className="flex min-w-0 flex-col gap-5">
        <div>
          <Label>
            Slides {slides.length}/{MAX_SLIDES}
          </Label>
          <div className="no-scrollbar flex gap-2 overflow-x-auto p-1">
            {slides.map((s, n) => (
              <button
                key={s.id}
                aria-label={`Slide ${n + 1}`}
                onClick={() => setI(n)}
                className={`shrink-0 rounded-xl transition ${n === i ? "ring-2 ring-accent" : "opacity-60 hover:opacity-100"}`}
              >
                <SlideView slide={s} className="h-20 w-[45px] rounded-xl" />
              </button>
            ))}
            {slides.length < MAX_SLIDES && (
              <button
                aria-label="Add slide"
                onClick={() => {
                  setSlides((s) => [...s, blank(s.length + 1)]);
                  setI(slides.length);
                }}
                className="grid h-20 w-[45px] shrink-0 place-items-center rounded-xl border border-dashed border-white/30 hover:border-accent hover:text-accent"
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <textarea
          value={slide.text}
          maxLength={140}
          rows={2}
          onChange={(e) => patch({ text: e.target.value })}
          placeholder="what's happening?"
          aria-label="Slide text"
          className="resize-none rounded-2xl border border-white/10 bg-white/5 px-4 py-3 outline-none focus:border-accent"
        />

        <div>
          <Label>Sigil</Label>
          <div className="flex flex-wrap gap-1">
            {["", ...SIGILS.map((s) => s.id)].map((e) => (
              <button
                key={e}
                aria-label={e ? `Sigil ${e}` : "No sigil"}
                onClick={() => patch({ sigil: e })}
                className={`grid h-10 w-10 place-items-center rounded-xl transition hover:scale-110 ${slide.sigil === e ? "bg-accent text-black" : "bg-white/5"}`}
              >
                {e ? (
                  <Sigil id={e} className="h-5 w-5" />
                ) : (
                  <span className="text-xs text-white/50">none</span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label>Backdrop</Label>
          <div className="flex flex-wrap items-center gap-3">
            <MoodPicker
              value={slide.mood}
              onChange={(mood) => patch({ mood })}
            />
            <label
              data-hot
              className="flex h-9 cursor-pointer items-center gap-2 rounded-full border border-dashed border-white/30 px-3 text-xs font-bold hover:border-accent hover:text-accent"
            >
              <ImagePlus className="h-4 w-4" />{" "}
              {slide.image ? "Change photo" : "Photo"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) patch({ image: await fileToDataURL(f) });
                }}
              />
            </label>
            {slide.image && (
              <button
                className="text-xs text-white/60 underline"
                onClick={() => patch({ image: undefined })}
              >
                remove photo
              </button>
            )}
          </div>
        </div>

        <span className="flex-1" />
        <div className="flex items-center justify-between gap-3">
          <button
            disabled={slides.length < 2}
            onClick={() => {
              setSlides((s) => s.filter((_, n) => n !== i));
              setI(Math.max(0, i - 1));
            }}
            className="flex items-center gap-1.5 text-xs text-white/60 hover:text-red-400 disabled:opacity-30"
          >
            <Trash2 className="h-4 w-4" /> Delete slide
          </button>
          <PostButton
            disabled={!slides.some(hasContent)}
            onClick={() => {
              addStory(filled);
              onDone();
            }}
          >
            Share story
          </PostButton>
        </div>
      </div>
    </div>
  );
}
