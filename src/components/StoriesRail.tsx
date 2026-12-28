import { Plus } from "lucide-react";
import { motion } from "motion/react";
import type { Story } from "../types";
import { SlideView } from "./SlideView";

export function StoriesRail({
  stories,
  onOpen,
  onCreate,
}: {
  stories: Story[];
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  return (
    <div className="no-scrollbar -mx-5 flex gap-4 overflow-x-auto px-5 py-3">
      <button
        onClick={onCreate}
        className="group flex w-24 shrink-0 flex-col items-center gap-2"
        aria-label="Create story"
      >
        <span className="grid h-36 w-24 place-items-center rounded-[28px] border-2 border-dashed border-white/30 transition group-hover:border-accent group-hover:bg-accent/10">
          <Plus className="h-8 w-8 transition group-hover:rotate-90 group-hover:text-accent" />
        </span>
        <span className="font-mono text-[11px] text-white/70">your story</span>
      </button>
      {stories.map((s, i) => (
        <motion.button
          key={s.id}
          initial={{ opacity: 0, y: 24, rotate: -6 }}
          animate={{ opacity: 1, y: 0, rotate: 0 }}
          transition={{
            delay: i * 0.06,
            type: "spring",
            stiffness: 220,
            damping: 18,
          }}
          whileHover={{ y: -8, rotate: i % 2 ? 3 : -3, scale: 1.05 }}
          whileTap={{ scale: 0.94 }}
          onClick={() => onOpen(s.id)}
          className="flex w-24 shrink-0 flex-col items-center gap-2"
          aria-label={`Open story by ${s.author}`}
        >
          <span
            className={`rounded-[30px] p-[3px] ${s.seen ? "bg-white/20" : "ring-spin"}`}
          >
            <SlideView
              slide={s.slides[0]}
              className="h-[138px] w-[90px] rounded-[27px] border-[3px] border-ink"
            />
          </span>
          <span className="w-full truncate font-mono text-[11px] text-white/70">
            @{s.author}
          </span>
        </motion.button>
      ))}
    </div>
  );
}
