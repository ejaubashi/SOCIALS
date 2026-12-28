import { sigilSvg } from "./sigils";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function burst(x: number, y: number, sigil: string, power = 1) {
  if (still()) return;
  const n = 6 + power * 3;
  for (let i = 0; i < n; i++) {
    const el = document.createElement("span");
    const size = 12 + Math.random() * (14 + power * 3);
    el.innerHTML = sigilSvg(sigil);
    el.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:9999;pointer-events:none;width:${size}px;height:${size}px;translate:-50% -50%;color:var(--color-accent)`;
    document.body.appendChild(el);
    const a = Math.random() * Math.PI * 2;
    const d = (50 + Math.random() * 110) * (0.7 + power * 0.12);
    el.animate(
      [
        { transform: "translate(0,0) scale(.4) rotate(0deg)", opacity: 1 },
        {
          transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d - 70}px) scale(1.2) rotate(${(Math.random() - 0.5) * 320}deg)`,
          opacity: 0,
        },
      ],
      {
        duration: 700 + Math.random() * 500,
        easing: "cubic-bezier(.15,.8,.3,1)",
      },
    ).onfinish = () => el.remove();
  }
}

export function shock(x: number, y: number, power = 1) {
  if (still()) return;
  const el = document.createElement("span");
  el.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:9998;pointer-events:none;width:40px;height:40px;translate:-50% -50%;border-radius:50%;border:3px solid var(--color-accent);box-shadow:0 0 40px var(--color-accent)`;
  document.body.appendChild(el);
  el.animate(
    [
      { transform: "scale(.2)", opacity: 0.9 },
      { transform: `scale(${4 + power * 2.2})`, opacity: 0 },
    ],
    {
      duration: 500 + power * 60,
      easing: "cubic-bezier(.1,.7,.2,1)",
    },
  ).onfinish = () => el.remove();
}
