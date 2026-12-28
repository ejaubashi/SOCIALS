import { useEffect, useRef } from "react";

export function Cursor() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!matchMedia("(pointer: fine)").matches) return;
    const el = ref.current!;
    let x = 0,
      y = 0,
      tx = 0,
      ty = 0,
      s = 1,
      ts = 1,
      raf = 0;
    const move = (e: PointerEvent) => {
      tx = e.clientX;
      ty = e.clientY;
      el.style.opacity = "1";
      ts = (e.target as Element).closest?.(
        "button, a, input, textarea, canvas, [data-hot]",
      )
        ? 2.6
        : 1;
    };
    const tick = () => {
      x += (tx - x) * 0.2;
      y += (ty - y) * 0.2;
      s += (ts - s) * 0.15;
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s})`;
      raf = requestAnimationFrame(tick);
    };
    addEventListener("pointermove", move);
    raf = requestAnimationFrame(tick);
    return () => {
      removeEventListener("pointermove", move);
      cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed top-0 left-0 z-[9998] h-5 w-5 rounded-full bg-white opacity-0 mix-blend-difference"
    />
  );
}
