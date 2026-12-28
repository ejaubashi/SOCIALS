import { motion } from "motion/react";
import type { ReactNode } from "react";
import { MOODS, moodCss } from "../lib/palette";

export function PostButton({
  children,
  disabled,
  onClick,
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <motion.button
      whileHover={disabled ? undefined : { scale: 1.04 }}
      whileTap={disabled ? undefined : { scale: 0.94 }}
      disabled={disabled}
      onClick={onClick}
      className="rounded-full bg-accent px-7 py-3.5 font-display text-sm font-extrabold text-black uppercase shadow-[0_0_40px_var(--color-accent)] transition disabled:cursor-not-allowed disabled:opacity-30 disabled:shadow-none"
    >
      {children}
    </motion.button>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return (
    <p className="mb-2 font-mono text-[11px] tracking-widest text-white/50 uppercase">
      {children}
    </p>
  );
}

export function MoodPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {MOODS.map((m) => (
        <button
          key={m.id}
          aria-label={`${m.name} mood`}
          aria-pressed={value === m.id}
          onClick={() => onChange(m.id)}
          className={`h-9 w-9 rounded-full border border-white/20 transition ${value === m.id ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-zinc-950" : "hover:scale-110"}`}
          style={{ background: moodCss(m.id) }}
        />
      ))}
    </div>
  );
}

export function Chip({
  active,
  children,
  onClick,
}: {
  active?: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${active ? "border-accent bg-accent text-black" : "border-white/15 bg-white/5 hover:border-white/50"}`}
    >
      {children}
    </button>
  );
}
