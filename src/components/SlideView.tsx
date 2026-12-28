import { moodCss, moodOf } from "../lib/palette";
import type { Slide } from "../types";
import { Sigil } from "./Sigil";

export function SlideView({
  slide,
  className = "",
}: {
  slide: Slide;
  className?: string;
}) {
  const len = slide.text.length;
  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden text-center [container-type:inline-size] ${className}`}
      style={{
        background: moodCss(slide.mood),
        color: slide.image ? "#fff" : moodOf(slide.mood).fg,
      }}
    >
      {slide.image && (
        <>
          <img
            src={slide.image}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            draggable={false}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/40" />
        </>
      )}
      <div className="relative flex flex-col items-center gap-[4cqw] p-[8cqw]">
        {slide.sigil && (
          <Sigil
            id={slide.sigil}
            className="h-[38cqw] w-[38cqw] drop-shadow-2xl"
          />
        )}
        {slide.text && (
          <p
            className="font-display font-extrabold tracking-tight break-words whitespace-pre-wrap"
            style={{
              fontSize: len > 70 ? "6cqw" : len > 30 ? "8cqw" : "11cqw",
              lineHeight: 1.05,
            }}
          >
            {slide.text}
          </p>
        )}
      </div>
    </div>
  );
}
