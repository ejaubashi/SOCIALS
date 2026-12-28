import { Download, Trash2 } from 'lucide-react'
import { motion } from 'motion/react'
import { useRef } from 'react'
import { burst } from '../lib/burst'
import { download } from '../lib/media'
import { moodCss, moodOf, REACTIONS, timeAgo } from '../lib/palette'
import { useStore } from '../store'
import type { Post } from '../types'
import { Avatar } from './Avatar'

const FONT = { display: 'font-display font-extrabold tracking-tight', serif: 'font-serif italic', mono: 'font-mono' }

export function PostCard({ post, index }: { post: Post; index: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const handle = useStore((s) => s.handle)
  const react = useStore((s) => s.react)
  const removePost = useStore((s) => s.removePost)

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

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 60, scale: 0.9, rotate: index % 2 ? 2 : -2 }}
      whileInView={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
      exit={{ opacity: 0, scale: 0.6, filter: 'blur(12px)' }}
      viewport={{ once: true, margin: '80px' }}
      transition={{ type: 'spring', stiffness: 160, damping: 20 }}
      className="mb-5 break-inside-avoid"
      data-testid={`post-${post.kind}`}
    >
      <div
        ref={ref}
        onPointerMove={tilt}
        onPointerLeave={reset}
        className="tilt group relative overflow-hidden rounded-[30px] border border-white/10 shadow-[0_20px_60px_rgb(0_0_0/.45)]"
      >
        {post.kind === 'thought' ? (
          <div
            className="flex min-h-44 items-center p-7"
            style={{ background: moodCss(post.mood), color: moodOf(post.mood).fg }}
          >
            <p className={`break-words whitespace-pre-wrap ${FONT[post.font]}`} style={{ fontSize: `${fs}rem`, lineHeight: 1.08 }}>
              {post.text}
            </p>
          </div>
        ) : (
          <div className="bg-black">
            <img src={post.image} alt={post.caption || 'meme'} className="block w-full" loading="lazy" draggable={false} />
            {post.caption && <p className="px-5 pt-3 text-sm text-white/80">{post.caption}</p>}
          </div>
        )}
        <div className="glare pointer-events-none absolute inset-0" />

        <footer className="relative bg-black/75 px-4 py-3 backdrop-blur-xl">
          <div className="flex items-center gap-2">
            <Avatar name={post.author} size={24} />
            <span className="truncate text-sm font-bold">@{post.author}</span>
            <span className="font-mono text-[11px] text-white/50">{timeAgo(post.createdAt)}</span>
            <span className="flex-1" />
            {post.kind === 'meme' && (
              <button
                aria-label="Download meme"
                className="rounded-full p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
                onClick={() => download(post.image, `socials-meme-${post.id.slice(0, 6)}.jpg`)}
              >
                <Download className="h-4 w-4" />
              </button>
            )}
            {post.author === handle && (
              <button
                aria-label="Delete post"
                className="rounded-full p-1.5 text-white/50 hover:bg-red-500/20 hover:text-red-400"
                onClick={() => removePost(post.id)}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {REACTIONS.map((e) => {
              const on = post.mine.includes(e)
              const n = post.reactions[e] ?? 0
              return (
                <motion.button
                  key={e}
                  whileTap={{ scale: 1.5, rotate: -12 }}
                  aria-label={`React ${e}`}
                  aria-pressed={on}
                  onClick={(ev) => {
                    if (!on) burst(ev.clientX, ev.clientY, e)
                    react(post.id, e)
                  }}
                  className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-sm transition ${
                    on ? 'border-accent bg-accent text-black' : 'border-white/10 bg-white/5 hover:border-white/40'
                  }`}
                >
                  <span>{e}</span>
                  {n > 0 && <span className="font-mono text-[11px]">{n}</span>}
                </motion.button>
              )
            })}
          </div>
        </footer>
      </div>
    </motion.article>
  )
}
