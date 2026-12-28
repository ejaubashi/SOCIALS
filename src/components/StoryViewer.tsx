import { Trash2, X } from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { timeAgo } from "../lib/palette";
import { useStore } from "../store";
import type { Story } from "../types";
import { Avatar } from "./Avatar";
import { SlideView } from "./SlideView";

const DURATION = 5000;

export function StoryViewer({
  stories,
  startId,
  onClose,
}: {
  stories: Story[];
  startId: string;
  onClose: () => void;
}) {
  const [si, setSi] = useState(() =>
    Math.max(
      0,
      stories.findIndex((s) => s.id === startId),
    ),
  );
  const [i, setI] = useState(0);
  const paused = useRef(false);
  const hold = useRef({ at: 0, long: false });
  const bar = useRef<HTMLDivElement>(null);
  const markSeen = useStore((s) => s.markSeen);
  const removeStory = useStore((s) => s.removeStory);
  const story = stories[si];

  const go = useCallback(
    (dir: 1 | -1) => {
      const n = i + dir;
      if (n >= 0 && n < story.slides.length) return setI(n);
      const ns = si + dir;
      if (ns < 0) return setI(0);
      if (ns >= stories.length) return onClose();
      setSi(ns);
      setI(0);
    },
    [i, si, story, stories.length, onClose],
  );

  const storyId = story?.id;
  useEffect(() => {
    if (storyId) markSeen(storyId);
  }, [storyId, markSeen]);

  useEffect(() => {
    let raf = 0;
    let elapsed = 0;
    let last = performance.now();
    const tick = (now: number) => {
      if (!paused.current) elapsed += now - last;
      last = now;
      if (bar.current)
        bar.current.style.transform = `scaleX(${Math.min(1, elapsed / DURATION)})`;
      if (elapsed >= DURATION) return go(1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [go]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [go, onClose]);

  if (!story) return null;
  const slide = story.slides[i];

  return (
    <motion.div
      className="fixed inset-0 z-50 grid place-items-center bg-black/80 backdrop-blur-2xl"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        key={story.id}
        initial={{ scale: 0.7, rotateY: 50, opacity: 0 }}
        animate={{ scale: 1, rotateY: 0, opacity: 1 }}
        exit={{ scale: 0.8, opacity: 0 }}
        transition={{ type: "spring", stiffness: 180, damping: 22 }}
        style={{ transformPerspective: 1200 }}
        className="relative aspect-[9/16] h-[min(92dvh,calc((100vw-1.5rem)*16/9))] overflow-hidden rounded-[36px] shadow-[0_40px_120px_rgb(0_0_0/.7)] select-none"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={() => {
          paused.current = true;
          hold.current = { at: performance.now(), long: false };
        }}
        onPointerUp={() => {
          paused.current = false;
          hold.current.long = performance.now() - hold.current.at > 250;
        }}
        onPointerLeave={() => (paused.current = false)}
      >
        <SlideView key={slide.id} slide={slide} className="h-full w-full" />
        <button
          className="absolute inset-y-0 left-0 w-1/3 cursor-w-resize"
          aria-label="Previous"
          onClick={(e) => (e.detail && hold.current.long) || go(-1)}
        />
        <button
          className="absolute inset-y-0 right-0 w-2/3 cursor-e-resize"
          aria-label="Next"
          onClick={(e) => (e.detail && hold.current.long) || go(1)}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/60 to-transparent p-4 pb-10">
          <div className="flex gap-1">
            {story.slides.map((s, n) => (
              <div
                key={`${s.id}-${Math.sign(n - i)}`}
                className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"
              >
                <div
                  ref={n === i ? bar : undefined}
                  className="h-full origin-left bg-white"
                  style={{ transform: `scaleX(${n < i ? 1 : 0})` }}
                />
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 text-white">
            <Avatar name={story.author} />
            <span className="text-sm font-bold">@{story.author}</span>
            <span className="font-mono text-xs text-white/70">
              {timeAgo(story.createdAt)}
            </span>
            <span className="flex-1" />
            {story.own && (
              <button
                className="pointer-events-auto rounded-full bg-black/40 p-2"
                aria-label="Delete story"
                onClick={() => {
                  removeStory(story.id);
                  onClose();
                }}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              className="pointer-events-auto rounded-full bg-black/40 p-2"
              aria-label="Close"
              onClick={onClose}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
