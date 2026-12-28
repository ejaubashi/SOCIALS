export function burst(x: number, y: number, emoji: string) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  for (let i = 0; i < 12; i++) {
    const el = document.createElement('span')
    el.textContent = emoji
    el.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:9999;pointer-events:none;font-size:${14 + Math.random() * 22}px;translate:-50% -50%`
    document.body.appendChild(el)
    const a = Math.random() * Math.PI * 2
    const d = 50 + Math.random() * 110
    el.animate(
      [
        { transform: 'translate(0,0) scale(.4) rotate(0deg)', opacity: 1 },
        {
          transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d - 70}px) scale(1.2) rotate(${(Math.random() - 0.5) * 220}deg)`,
          opacity: 0,
        },
      ],
      { duration: 700 + Math.random() * 500, easing: 'cubic-bezier(.15,.8,.3,1)' },
    ).onfinish = () => el.remove()
  }
}
