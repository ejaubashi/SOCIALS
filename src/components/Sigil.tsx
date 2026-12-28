import { sigilOf } from "../lib/sigils";

export function Sigil({
  id,
  className = "h-4 w-4",
}: {
  id: string;
  className?: string;
}) {
  const s = sigilOf(id);
  if (!s) return null;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      {s.stroke ? (
        <path
          d={s.d}
          fill="none"
          stroke="currentColor"
          strokeWidth={9}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path d={s.d} fill="currentColor" fillRule="evenodd" />
      )}
    </svg>
  );
}
