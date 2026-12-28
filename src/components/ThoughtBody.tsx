import { useState } from 'react'
import { INK } from '../lib/palette'

// Hidden ink: unreadable until the pointer has scrubbed across it.
function Ink({ text }: { text: string }) {
  const [p, setP] = useState(0)
  return (
    <span
      role="button"
      tabIndex={0}
      aria-label={p < 1 ? 'Hidden ink, scrub to reveal' : undefined}
      onPointerMove={(e) => setP((v) => Math.min(1, v + (Math.abs(e.movementX) + Math.abs(e.movementY)) / (60 + text.length * 14)))}
      onKeyDown={(e) => e.key === 'Enter' && setP(1)}
      className="relative inline cursor-crosshair touch-none rounded-[.2em] outline-offset-2"
      style={{
        backgroundImage: `repeating-linear-gradient(100deg, currentColor 0 .14em, transparent .14em .3em)`,
        backgroundSize: `${(1 - p) * 100}% 100%`,
        backgroundRepeat: 'no-repeat',
      }}
    >
      <span style={{ opacity: p, filter: `blur(${(1 - p) * 0.3}em)` }}>{text}</span>
    </span>
  )
}

const render = (text: string) => text.split(INK).map((part, i) => (i % 2 ? <Ink key={i} text={part} /> : part))

// Marks the hidden phrases of the final text inside a replay frame typed before they were hidden.
function veil(frame: string, text: string) {
  let out = frame.replaceAll('||', '')
  for (const [, w] of text.matchAll(INK)) {
    out = out.replaceAll(w, `||${w}||`)
    for (let n = w.length - 1; n > 0; n--) {
      if (out.endsWith(w.slice(0, n))) {
        out = `${out.slice(0, -n)}||${w.slice(0, n)}||`
        break
      }
    }
  }
  return out
}

export function ThoughtBody({ text, typed }: { text: string; typed: string | null }) {
  if (typed === null) return <>{render(text)}</>
  return (
    <span className="grid">
      <span className="invisible col-start-1 row-start-1" aria-hidden>
        {text}
      </span>
      <span className="col-start-1 row-start-1">
        {render(veil(typed, text))}
        <span className="caret" />
      </span>
    </span>
  )
}
