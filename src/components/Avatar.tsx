import { hash } from "../lib/palette";

export function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  const h = hash(name) % 360;
  return (
    <span
      className="inline-grid shrink-0 place-items-center rounded-full font-display font-extrabold text-black uppercase"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: `linear-gradient(135deg, oklch(0.9 0.18 ${h}), oklch(0.7 0.22 ${(h + 110) % 360}))`,
      }}
    >
      {name[0]}
    </span>
  );
}
