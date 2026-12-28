import { X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import type { ComposerKind } from "../types";
import { MemeEditor } from "./MemeEditor";
import { StoryEditor } from "./StoryEditor";
import { ThoughtEditor } from "./ThoughtEditor";

const TABS: ComposerKind[] = ["thought", "meme", "story"];

export function Composer({
  initial,
  onClose,
}: {
  initial: ComposerKind;
  onClose: () => void;
}) {
  const [kind, setKind] = useState(initial);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", key);
    document.documentElement.style.overflow = "hidden";
    return () => {
      removeEventListener("keydown", key);
      document.documentElement.style.overflow = "";
    };
  }, [onClose]);

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xl sm:items-center sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal
        aria-label="Create"
        initial={{ y: "60%", scale: 0.85, rotateX: -25, opacity: 0 }}
        animate={{ y: 0, scale: 1, rotateX: 0, opacity: 1 }}
        exit={{ y: "40%", scale: 0.9, opacity: 0 }}
        transition={{ type: "spring", stiffness: 200, damping: 24 }}
        style={{ transformPerspective: 1400 }}
        onClick={(e) => e.stopPropagation()}
        className="glass flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[36px] !bg-zinc-950/85 sm:rounded-[36px]"
      >
        <header className="flex items-center gap-2 p-4">
          <div className="relative flex rounded-full bg-white/5 p-1">
            {TABS.map((t) => (
              <button
                key={t}
                onClick={() => setKind(t)}
                className={`relative rounded-full px-4 py-2 font-display text-xs font-extrabold uppercase transition-colors ${kind === t ? "text-black" : "text-white/60 hover:text-white"}`}
              >
                {kind === t && (
                  <motion.span
                    layoutId="tab"
                    className="absolute inset-0 rounded-full bg-accent"
                  />
                )}
                <span className="relative">{t}</span>
              </button>
            ))}
          </div>
          <span className="flex-1" />
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-full bg-white/10 p-2.5 hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="overflow-y-auto p-4 pt-0 sm:p-6 sm:pt-0">
          {kind === "thought" && <ThoughtEditor onDone={onClose} />}
          {kind === "meme" && <MemeEditor onDone={onClose} />}
          {kind === "story" && <StoryEditor onDone={onClose} />}
        </div>
      </motion.div>
    </motion.div>
  );
}
