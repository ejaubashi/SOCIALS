import { useState } from 'react'
import { moodCss, moodOf } from '../lib/palette'
import { useStore } from '../store'
import type { ThoughtFont } from '../types'
import { Chip, Label, MoodPicker, PostButton } from './ui'

const MAX = 280
const FONTS: { id: ThoughtFont; name: string; cls: string }[] = [
  { id: 'display', name: 'LOUD', cls: 'font-display font-extrabold tracking-tight' },
  { id: 'serif', name: 'Poetic', cls: 'font-serif italic' },
  { id: 'mono', name: 'terminal', cls: 'font-mono' },
]

export function ThoughtEditor({ onDone }: { onDone: () => void }) {
  const addPost = useStore((s) => s.addPost)
  const [text, setText] = useState('')
  const [mood, setMood] = useState('acid')
  const [font, setFont] = useState<ThoughtFont>('display')
  const len = text.length
  const fs = len > 160 ? 1.2 : len > 80 ? 1.6 : len > 40 ? 2.2 : 2.8
  const left = MAX - len

  return (
    <div className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
      <div
        className="relative min-h-72 rounded-[28px] p-7 transition-[background] duration-500"
        style={{ background: moodCss(mood), color: moodOf(mood).fg }}
      >
        <textarea
          autoFocus
          value={text}
          maxLength={MAX}
          onChange={(e) => setText(e.target.value)}
          placeholder="say the thing…"
          aria-label="Thought text"
          className={`h-full min-h-60 w-full resize-none bg-transparent outline-none placeholder:text-current placeholder:opacity-40 ${FONTS.find((f) => f.id === font)!.cls}`}
          style={{ fontSize: `${fs * (font === 'serif' ? 1.25 : 1)}rem`, lineHeight: 1.08 }}
        />
        <span className={`absolute right-5 bottom-4 font-mono text-xs ${left < 20 ? 'font-bold' : 'opacity-60'}`}>{left}</span>
      </div>
      <div className="flex flex-col gap-6">
        <div>
          <Label>Mood</Label>
          <MoodPicker value={mood} onChange={setMood} />
        </div>
        <div>
          <Label>Voice</Label>
          <div className="flex flex-wrap gap-2">
            {FONTS.map((f) => (
              <Chip key={f.id} active={font === f.id} onClick={() => setFont(f.id)}>
                <span className={f.cls}>{f.name}</span>
              </Chip>
            ))}
          </div>
        </div>
        <span className="flex-1" />
        <div className="flex justify-end">
          <PostButton
            disabled={!text.trim()}
            onClick={() => {
              addPost({ kind: 'thought', text: text.trim(), mood, font })
              onDone()
            }}
          >
            Post thought
          </PostButton>
        </div>
      </div>
    </div>
  )
}
