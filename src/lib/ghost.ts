import { useEffect, useRef, useState } from "react";
import type { GhostOp } from "../types";

export function useGhost(ghost: GhostOp[] | undefined) {
  const [typed, setTyped] = useState<string | null>(null);
  const timers = useRef<number[]>([]);
  const stop = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => stop, []);
  const play = () => {
    if (!ghost?.length) return;
    stop();
    const total = ghost.reduce((a, [dt]) => a + dt, 0);
    const k = Math.min(1, 9000 / total);
    let at = 0;
    let text = "";
    setTyped("");
    ghost.forEach(([dt, keep, add], i) => {
      at += dt * k;
      text = text.slice(0, keep) + add;
      const frame = text;
      timers.current.push(
        window.setTimeout(
          () => setTyped(i === ghost.length - 1 ? null : frame),
          at,
        ),
      );
    });
  };
  return { typed, play };
}
