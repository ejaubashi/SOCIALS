import { useEffect, useRef } from 'react'
import { energyOf, moodCss, moodOf, redact } from '../lib/palette'
import type { Post } from '../types'

const MAX = 190

// The feed as a slowly turning cloud of bodies. Drag to spin it, click a body to open it.
export function Orbit({ posts, onOpen }: { posts: Post[]; onOpen: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; moved: number } | null>(null)
  const rot = useRef(0)
  const vel = useRef(0.003)

  useEffect(() => {
    let raf = 0
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const frame = () => {
      const el = box.current
      if (el) {
        if (!drag.current && !still) rot.current += vel.current
        vel.current += (0.003 * Math.sign(vel.current || 1) - vel.current) * 0.02
        // Bodies sit on a turning cylinder, one height each, a golden angle apart, so neighbours never share a spot.
        const k = Math.min(1, Math.max(0.5, el.clientWidth / 900))
        const R = Math.min(460, el.clientWidth / 2 - MAX * k * 0.45)
        const H = el.clientHeight - MAX * k
        const bodies = el.children as HTMLCollectionOf<HTMLElement>
        for (let i = 0; i < bodies.length; i++) {
          const a = rot.current + i * 2.4
          const depth = (Math.cos(a) + 1) / 2
          const y = ((i + 0.5) / bodies.length - 0.5) * H
          const b = bodies[i]
          b.style.transform = `translate(-50%,-50%) translate3d(${Math.sin(a) * R}px, ${y}px, 0) scale(${k * (0.4 + depth * 0.7)})`
          b.style.zIndex = String(Math.round(depth * 100))
          b.style.opacity = String(0.15 + depth * 0.85)
          b.style.filter = `blur(${(1 - depth) * 3}px)`
          b.style.pointerEvents = depth < 0.3 ? 'none' : ''
        }
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div
      ref={box}
      aria-label="Orbit view"
      onPointerDown={(e) => (drag.current = { x: e.clientX, moved: 0 })}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d) return
        const dx = e.clientX - d.x
        d.x = e.clientX
        d.moved += Math.abs(dx)
        rot.current += dx * 0.005
        vel.current = dx * 0.005
      }}
      onPointerUp={() => setTimeout(() => (drag.current = null))}
      onPointerLeave={() => (drag.current = null)}
      className="relative h-[70dvh] min-h-[460px] cursor-grab touch-pan-y overflow-hidden select-none active:cursor-grabbing"
    >
      {posts.map((p) => {
        const size = Math.min(MAX, 96 + Math.sqrt(energyOf(p)) * 8)
        return (
          <button
            key={p.id}
            aria-label={`Open post by ${p.author}`}
            onClick={() => (drag.current?.moved ?? 0) < 6 && onOpen(p.id)}
            className="absolute top-1/2 left-1/2 grid place-items-center overflow-hidden rounded-full border border-white/20 p-3 text-center shadow-[0_10px_50px_rgb(0_0_0/.6)] will-change-transform"
            style={{
              width: size,
              height: size,
              background: p.kind === 'thought' ? moodCss(p.mood, p.blend) : `center/cover url(${p.image})`,
              color: p.kind === 'thought' ? moodOf(p.mood).fg : undefined,
            }}
          >
            {p.kind === 'thought' && (
              <span
                className={`line-clamp-4 font-display text-[11px] leading-tight font-extrabold ${p.blend ? 'text-white [text-shadow:0_1px_6px_rgb(0_0_0/.7)]' : ''}`}
              >
                {redact(p.text)}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
