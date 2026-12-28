import { Download, Trash2 } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { burst, shock } from '../lib/burst'
import { useGhost } from '../lib/ghost'
import { download } from '../lib/media'
import { decayMask, decayOf, energyOf, moodCss, moodOf, timeAgo } from '../lib/palette'
import { REACTIONS, sigilOf } from '../lib/sigils'
import { chord } from '../lib/sound'
import { useStore } from '../store'
import type { Post } from '../types'
import { Avatar } from './Avatar'
import { Sigil } from './Sigil'
import { ThoughtBody } from './ThoughtBody'

const FONT = {
  display: 'font-display font-extrabold tracking-tight',
  serif: 'font-serif italic',
  mono: 'font-mono',
}
const FULL = 1400
const icon = 'rounded-full p-1.5 text-white/50 hover:bg-white/10 hover:text-white'

function Charge({ post, sigil }: { post: Post; sigil: string }) {
  const react = useStore((s) => s.react)
  const sound = useStore((s) => s.sound)
  const start = useRef(0)
  const down = useRef(false)
  const keyAt = useRef(0)
  const given = post.mine[sigil] ?? 0
  const n = post.reactions[sigil] ?? 0
  const name = sigilOf(sigil)!.name

  const fire = (el: HTMLElement, held: number) => {
    const power = given ? 0 : 1 + Math.floor((Math.min(held, FULL) / FULL) * 8)
    const r = el.getBoundingClientRect()
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2]
    if (power) {
      burst(x, y, sigil, power)
      if (power > 2) shock(x, y, power)
      if (sound) chord(post.id + sigil, power)
      el.closest('.tilt')?.animate(
        [{ translate: '0 0' }, { translate: `${power}px ${-power}px` }, { translate: `${-power}px ${power}px` }, { translate: '0 0' }],
        { duration: 220 },
      )
    }
    react(post.id, sigil, power)
  }

  return (
    <motion.button
      whileTap={{ scale: 1.25 }}
      aria-label={`${name}: ${given ? 'take back' : 'hold to charge'}`}
      aria-pressed={!!given}
      // Enter and Space charge for as long as they are held; their native click is suppressed.
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        if (e.repeat) return
        keyAt.current = performance.now()
        if (!given) e.currentTarget.classList.add('charging')
      }}
      onKeyUp={(e) => {
        if ((e.key !== 'Enter' && e.key !== ' ') || !keyAt.current) return
        e.preventDefault()
        e.currentTarget.classList.remove('charging')
        fire(e.currentTarget, performance.now() - keyAt.current)
        keyAt.current = 0
      }}
      onPointerDown={(e) => {
        // Motion synthesises pointer events for keyboard taps; the key handlers cover those.
        if (!e.isTrusted || e.button !== 0) return
        down.current = true
        start.current = performance.now()
        e.currentTarget.setPointerCapture(e.pointerId)
        if (!given) e.currentTarget.classList.add('charging')
      }}
      onPointerUp={(e) => {
        e.currentTarget.classList.remove('charging')
        if (down.current) fire(e.currentTarget, performance.now() - start.current)
        down.current = false
      }}
      onPointerCancel={(e) => {
        e.currentTarget.classList.remove('charging')
        down.current = false
      }}
      // Only assistive tech reaches this: pointer and keyboard are handled above.
      onClick={(e) => e.detail === 0 && fire(e.currentTarget, 0)}
      onContextMenu={(e) => e.preventDefault()}
      className={`charge relative flex touch-none items-center gap-1 overflow-hidden rounded-full border px-2.5 py-1.5 text-sm transition select-none ${
        given ? 'border-accent bg-accent text-black' : 'border-white/10 bg-white/5 hover:border-white/40'
      }`}
    >
      <Sigil id={sigil} className="relative h-4 w-4" />
      {n > 0 && <span className="relative font-mono text-[11px]">{n}</span>}
    </motion.button>
  )
}

export function PostCard({
  post,
  index,
  armed,
  onCollide,
}: {
  post: Post
  index: number
  armed?: string | null
  onCollide?: (id: string, drop?: boolean) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const removePost = useStore((s) => s.removePost)
  const sound = useStore((s) => s.sound)
  const { typed, play } = useGhost(post.kind === 'thought' ? post.ghost : undefined)

  const tilt = (e: React.PointerEvent) => {
    const el = ref.current!
    const r = el.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width
    const py = (e.clientY - r.top) / r.height
    el.style.setProperty('--ry', `${(px - 0.5) * 12}deg`)
    el.style.setProperty('--rx', `${(0.5 - py) * 12}deg`)
    el.style.setProperty('--gx', `${px * 100}%`)
    el.style.setProperty('--gy', `${py * 100}%`)
  }
  const reset = () => {
    ref.current!.style.setProperty('--rx', '0deg')
    ref.current!.style.setProperty('--ry', '0deg')
  }

  const len = post.kind === 'thought' ? post.text.length : 0
  const scale = post.kind === 'thought' && post.font === 'serif' ? 1.25 : 1
  const fs = (len > 160 ? 1.05 : len > 80 ? 1.4 : len > 40 ? 1.9 : 2.5) * scale
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])
  const decay = decayOf(post, now)
  const mask = decayMask(decay)
  const isArmed = armed === post.id
  const target = !!armed && !isArmed

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 60, scale: 0.9, rotate: index % 2 ? 2 : -2 }}
      whileInView={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
      exit={{ opacity: 0, scale: 0.6, filter: 'blur(12px)' }}
      viewport={{ once: true, margin: '80px' }}
      onViewportEnter={play}
      transition={{ type: 'spring', stiffness: 160, damping: 20 }}
      className="mb-5 break-inside-avoid"
      data-testid={`post-${post.kind}`}
    >
      <div
        ref={ref}
        onPointerMove={tilt}
        onPointerLeave={reset}
        onPointerEnter={() => sound && chord(post.id)}
        onDragOver={(e) => target && e.preventDefault()}
        onDrop={() => target && onCollide?.(post.id, true)}
        className={`tilt group relative overflow-hidden rounded-[30px] border shadow-[0_20px_60px_rgb(0_0_0/.45)] ${
          isArmed ? 'border-accent shadow-[0_0_60px_var(--color-accent)]' : target ? 'border-dashed border-accent/70' : 'border-white/10'
        }`}
      >
        <div
          style={{
            maskImage: mask,
            WebkitMaskImage: mask,
            filter: `saturate(${1 - decay * 0.75})`,
          }}
        >
          {post.kind === 'thought' ? (
            <div
              className="flex min-h-44 items-center p-7"
              style={{
                background: moodCss(post.mood, post.blend),
                color: moodOf(post.mood).fg,
              }}
            >
              <p
                className={`w-full break-words whitespace-pre-wrap ${FONT[post.font]} ${post.blend ? 'text-white [text-shadow:0_2px_14px_rgb(0_0_0/.65)]' : ''}`}
                style={{ fontSize: `${fs}rem`, lineHeight: 1.08 }}
              >
                <ThoughtBody text={post.text} typed={typed} />
              </p>
            </div>
          ) : (
            <div className="bg-black">
              <img src={post.image} alt={post.caption || 'meme'} className="block w-full" loading="lazy" draggable={false} />
              {post.caption && <p className="px-5 py-3 text-sm text-white/80">{post.caption}</p>}
            </div>
          )}
        </div>
        <div className="glare pointer-events-none absolute inset-0" />
        {target && (
          <button
            aria-label={`Collide with post by ${post.author}`}
            onClick={() => onCollide?.(post.id)}
            className="absolute inset-0 z-10 grid place-items-center bg-black/55 font-display text-lg font-extrabold text-accent uppercase backdrop-blur-[2px]"
          >
            collide here
          </button>
        )}

        <footer className="relative bg-black/75 px-4 py-3 backdrop-blur-xl">
          <div className="flex items-center gap-1">
            <Avatar name={post.author} size={24} />
            <span className="ml-1 truncate text-sm font-bold">
              {post.parents ? post.parents.map((p) => `@${p}`).join(' × ') : `@${post.author}`}
            </span>
            <span className="ml-1 font-mono text-[11px] text-white/50">{timeAgo(post.createdAt)}</span>
            <span className="flex-1" />
            {post.kind === 'thought' && post.ghost && (
              <button aria-label="Replay typing" title="Replay how it was typed" className={icon} onClick={play}>
                <Sigil id="glitch" />
              </button>
            )}
            <button aria-label="Play post sound" title="Hear this post" className={icon} onClick={() => chord(post.id, 3)}>
              <Sigil id="tide" />
            </button>
            {onCollide && (
              <button
                aria-label={isArmed ? 'Cancel collide' : 'Collide with another post'}
                title="Collide: click, then pick another post (or drag onto one)"
                aria-pressed={isArmed}
                draggable
                onDragEnd={() => isArmed && onCollide(post.id)}
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', post.id)
                  if (!isArmed) onCollide?.(post.id)
                }}
                onClick={() => onCollide?.(post.id)}
                className={isArmed ? 'rounded-full bg-accent p-1.5 text-black' : icon}
              >
                <Sigil id="orbit" />
              </button>
            )}
            {post.kind === 'meme' && (
              <button
                aria-label="Download meme"
                className={icon}
                onClick={() => download(post.image, `socials-meme-${post.id.slice(0, 6)}.jpg`)}
              >
                <Download className="h-4 w-4" />
              </button>
            )}
            {post.own && (
              <button
                aria-label="Delete post"
                className="rounded-full p-1.5 text-white/50 hover:bg-red-500/20 hover:text-red-400"
                onClick={() => removePost(post.id)}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {REACTIONS.map((s) => (
              <Charge key={s} post={post} sigil={s} />
            ))}
            <span className="flex-1" />
            <span
              className="font-mono text-[10px] tracking-wider text-white/50 uppercase"
              title="Posts erode with age. Charging them restores signal."
            >
              signal {Math.round((1 - decay) * 100)}% · {energyOf(post)}
            </span>
          </div>
        </footer>
      </div>
    </motion.article>
  )
}
