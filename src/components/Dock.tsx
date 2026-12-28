import { Aperture, Laugh, PenLine } from "lucide-react";
import { motion } from "motion/react";
import { VIBES } from "../lib/palette";
import { useStore } from "../store";
import type { ComposerKind } from "../types";

const ITEMS = [
  { kind: "thought", label: "Thought", key: "T", Icon: PenLine },
  { kind: "meme", label: "Meme", key: "M", Icon: Laugh },
  { kind: "story", label: "Story", key: "S", Icon: Aperture },
] as const;

export function Dock({ onCreate }: { onCreate: (k: ComposerKind) => void }) {
  const vibe = useStore((s) => s.vibe);
  const setVibe = useStore((s) => s.setVibe);
  return (
    <motion.nav
      initial={{ y: 120 }}
      animate={{ y: 0 }}
      transition={{ type: "spring", stiffness: 140, damping: 18, delay: 0.4 }}
      className="glass fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-40 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-1 rounded-full p-1.5 sm:gap-1.5 shadow-[0_20px_60px_rgb(0_0_0/.6)]"
    >
      {ITEMS.map(({ kind, label, key, Icon }) => (
        <motion.button
          key={kind}
          whileHover={{ y: -6, scale: 1.06 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => onCreate(kind)}
          className="group flex items-center gap-2 rounded-full bg-white/10 px-3 py-3 text-sm sm:px-4 font-bold transition-colors hover:bg-accent hover:text-black"
        >
          <Icon className="h-4 w-4" />
          <span className="max-[500px]:sr-only">{label}</span>
          <kbd className="hidden rounded bg-black/30 px-1.5 font-mono text-[10px] text-white/60 group-hover:text-black/60 sm:inline">
            {key}
          </kbd>
        </motion.button>
      ))}
      <span className="mx-1 h-6 w-px bg-white/15" />
      <div className="flex gap-1.5 pr-2">
        {VIBES.map((v) => (
          <button
            key={v.id}
            aria-label={`${v.id} vibe`}
            aria-pressed={vibe === v.id}
            onClick={() => setVibe(v.id)}
            className={`h-5 w-5 rounded-full transition ${vibe === v.id ? "scale-125 ring-2 ring-white" : "opacity-60 hover:opacity-100"}`}
            style={{ background: `oklch(0.85 0.2 ${v.h})` }}
          />
        ))}
      </div>
    </motion.nav>
  );
}
