import { Camera, Circle, Film, ImageDown, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { Core, type Control, type Host, type Params, type Stats } from './core'
import { ENGINES } from './engines'

const defaults = (controls: Control[]) =>
  Object.fromEntries(controls.flatMap((c) => (c.type === 'action' ? [] : [[c.key, c.value]]))) as Params

const save = (blob: Blob, name: string) => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

const pick = (accept: string) =>
  new Promise<File | null>((res) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept })
    input.onchange = () => res(input.files?.[0] ?? null)
    input.oncancel = () => res(null)
    input.click()
  })

/** `#lab/<engine>/<payload>`: a shared object arrives as the last segment. */
const route = () => {
  const [, id, payload] = location.hash.split('/')
  return { id: ENGINES.some((e) => e.id === id) ? id : ENGINES[0].id, payload: payload || null }
}

export default function Lab() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const core = useRef<Core | null>(null)
  const last = useRef<{ x: number; y: number } | null>(null)
  const [id, setId] = useState(() => route().id)
  const [all, setAll] = useState(() => Object.fromEntries(ENGINES.map((e) => [e.id, defaults(e.controls)])))
  const [source, setSource] = useState<'none' | 'camera' | 'file'>('none')
  const [stats, setStats] = useState<Stats | null>(null)
  const [toast, setToast] = useState('')
  const [error, setError] = useState('')
  const [stopRec, setStopRec] = useState<(() => Promise<Blob>) | null>(null)
  const def = ENGINES.find((e) => e.id === id)!
  const params = all[id]

  useEffect(() => {
    let timer = 0
    const say = (msg: string) => {
      setToast(msg)
      clearTimeout(timer)
      timer = window.setTimeout(() => setToast(''), 4000)
    }
    const host: Host = {
      get handle() {
        return useStore.getState().handle || 'anon'
      },
      get payload() {
        return route().payload
      },
      toast: say,
      pick,
      share(_name, data) {
        const url = `${location.origin}${location.pathname}#lab/${route().id}/${data}`
        const copied = () => say('Link copied. Whoever opens it receives this object.')
        // Without clipboard access the link is shown to be copied by hand.
        const show = () => void prompt('Copy this link. Whoever opens it receives this object.', url)
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(copied, show)
        else show()
      },
    }
    try {
      core.current = new Core(canvas.current!, host)
    } catch (e) {
      const { message } = e as Error
      queueMicrotask(() => setError(message))
      return
    }
    const poll = setInterval(() => setStats({ ...core.current!.stats }), 500)
    return () => {
      clearInterval(poll)
      clearTimeout(timer)
      core.current?.dispose()
      core.current = null
    }
  }, [])

  // A shared link opened while the Lab is already showing.
  useEffect(() => {
    const arrive = () => {
      const r = route()
      if (r.payload) core.current?.receive(r.id)
      setId(r.id)
    }
    addEventListener('hashchange', arrive)
    return () => removeEventListener('hashchange', arrive)
  }, [])

  useEffect(() => {
    core.current?.setEngine(def, { ...all[def.id] })
    const { payload } = route()
    history.replaceState(null, '', `#lab/${def.id}${payload && route().id === def.id ? `/${payload}` : ''}`)
    // Only a change of engine restarts it; parameter edits are pushed in set().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def])

  const set = (key: string, value: string | number | boolean) => {
    core.current!.params[key] = value
    setAll((a) => ({ ...a, [id]: { ...a[id], [key]: value } }))
  }

  const start = async (kind: 'camera' | 'file') => {
    try {
      if (kind === 'camera') await core.current!.useCamera()
      else {
        const file = await pick('video/*')
        if (!file) return
        await core.current!.useFile(file)
      }
      setSource(kind)
      setError('')
    } catch (e) {
      setError(
        kind === 'camera'
          ? 'The camera is not available or permission was refused. You can use a video file instead.'
          : `That video could not be played: ${(e as Error).message}`,
      )
    }
  }

  const point = (e: React.PointerEvent, phase: 'down' | 'move' | 'up') => {
    if (phase === 'down') e.currentTarget.setPointerCapture(e.pointerId)
    else if (!last.current) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width
    const y = 1 - (e.clientY - r.top) / r.height
    const prev = last.current ?? { x, y }
    core.current?.pointer({ x, y, dx: x - prev.x, dy: y - prev.y, phase })
    last.current = phase === 'up' ? null : { x, y }
  }

  const record = async () => {
    if (!stopRec) return setStopRec(() => core.current!.record())
    const blob = await stopRec()
    setStopRec(null)
    save(blob, `socials-${def.id}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`)
  }

  const chip = 'rounded-full px-3 py-1.5 font-mono text-[11px] tracking-widest uppercase transition'
  return (
    <div className="fixed inset-0 flex flex-col bg-ink text-white">
      <header className="flex items-center gap-3 px-3 pt-3 sm:px-5">
        <a href="#" className="font-display text-sm font-extrabold tracking-tight">
          SOCIALS<span className="text-accent">/LAB</span>
        </a>
        <nav className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none]" aria-label="Engines">
          {ENGINES.map((e) => (
            <button
              key={e.id}
              onClick={() => setId(e.id)}
              aria-pressed={e.id === id}
              className={`${chip} shrink-0 ${e.id === id ? 'bg-accent text-black' : 'bg-white/8 text-white/60 hover:text-white'}`}
            >
              {e.no} {e.name}
            </button>
          ))}
        </nav>
      </header>

      <main className="relative flex min-h-0 flex-1 items-center justify-center p-3 [container-type:size] sm:p-5">
        <canvas
          ref={canvas}
          onPointerDown={(e) => point(e, 'down')}
          onPointerMove={(e) => point(e, 'move')}
          onPointerUp={(e) => point(e, 'up')}
          onPointerCancel={(e) => point(e, 'up')}
          className={`touch-none rounded-2xl ${source === 'none' ? 'invisible' : ''}`}
        />
        {source === 'none' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 p-6 text-center">
            <p className="font-mono text-xs tracking-[0.3em] text-accent uppercase">
              {def.no} / {String(ENGINES.length).padStart(2, '0')}
            </p>
            <h1 className="font-display text-[clamp(2rem,8vw,5.5rem)] leading-none font-extrabold tracking-tighter">
              {def.name}
            </h1>
            <p className="max-w-md text-white/70">{def.line}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button onClick={() => start('camera')} className="flex items-center gap-2 rounded-full bg-accent px-5 py-3 font-bold text-black">
                <Camera className="h-4 w-4" /> Use camera
              </button>
              <button onClick={() => start('file')} className="glass flex items-center gap-2 rounded-full px-5 py-3 font-bold">
                <Film className="h-4 w-4" /> Use a video
              </button>
            </div>
            <p className="max-w-sm font-mono text-[11px] text-white/40">
              The picture is analysed on this device and never uploaded.
            </p>
          </div>
        )}
        {error && (
          <p role="alert" className="absolute top-4 left-1/2 w-[min(92%,28rem)] -translate-x-1/2 rounded-xl bg-red-500/90 px-4 py-2 text-sm">
            {error}
          </p>
        )}
        {toast && (
          <p role="status" className="glass absolute bottom-4 left-1/2 w-max max-w-[92%] -translate-x-1/2 rounded-full px-4 py-2 text-sm">
            {toast}
          </p>
        )}
        {source !== 'none' && stats && (
          <p className="pointer-events-none absolute top-5 left-5 rounded-lg bg-black/55 px-2 py-1 font-mono text-[10px] leading-relaxed text-white/75 sm:top-8 sm:left-8">
            {stats.fps.toFixed(0)} fps · frame {stats.cpu.toFixed(1)} ms · tracking {stats.infer.toFixed(1)} ms
            {stats.gpu != null && ` · gpu ${stats.gpu.toFixed(1)} ms`}
            <br />
            {stats.w}×{stats.h} · {(stats.mem / 1048576).toFixed(0)} MB gpu · tracker {stats.tracker}
          </p>
        )}
      </main>

      {source !== 'none' && (
        <footer className="space-y-2 px-3 pb-3 sm:px-5 sm:pb-4">
          <p className="text-xs text-white/55">{def.help}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {def.controls.map((c) => (
              <ControlView key={c.key} c={c} value={params[c.key]} set={set} act={(k) => core.current?.action(k)} />
            ))}
            <span className="ml-auto flex gap-1.5">
              <button onClick={() => start(source === 'camera' ? 'file' : 'camera')} className={`${chip} bg-white/8`}>
                {source === 'camera' ? 'use a video' : 'use camera'}
              </button>
              <button
                aria-label="Save a picture"
                onClick={async () => {
                  const b = await core.current!.snap()
                  if (b) save(b, `socials-${def.id}.png`)
                }}
                className={`${chip} bg-white/8`}
              >
                <ImageDown className="h-3.5 w-3.5" />
              </button>
              <button
                aria-label={stopRec ? 'Stop recording' : 'Record a clip'}
                onClick={record}
                className={`${chip} flex items-center gap-1.5 ${stopRec ? 'bg-red-500 text-white' : 'bg-white/8'}`}
              >
                {stopRec ? <Square className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
                {stopRec ? 'stop' : 'rec'}
              </button>
            </span>
          </div>
        </footer>
      )}
    </div>
  )
}

function ControlView({
  c,
  value,
  set,
  act,
}: {
  c: Control
  value: Params[string] | undefined
  set: (key: string, value: string | number | boolean) => void
  act: (key: string) => void
}) {
  const label = 'font-mono text-[10px] tracking-widest text-white/45 uppercase'
  const chip = 'rounded-full px-2.5 py-1 font-mono text-[11px] uppercase transition'
  if (c.type === 'action')
    return (
      <button onClick={() => act(c.key)} className={`${chip} bg-white/12 hover:bg-accent hover:text-black`}>
        {c.label}
      </button>
    )
  if (c.type === 'toggle')
    return (
      <button
        onClick={() => set(c.key, !value)}
        aria-pressed={!!value}
        className={`${chip} ${value ? 'bg-accent text-black' : 'bg-white/8 text-white/60'}`}
      >
        {c.label}
      </button>
    )
  if (c.type === 'range')
    return (
      <label className="flex items-center gap-2">
        <span className={label}>{c.label}</span>
        <input
          type="range"
          min={c.min}
          max={c.max}
          step={(c.max - c.min) / 100}
          value={(value as number) ?? c.value}
          onChange={(e) => set(c.key, +e.target.value)}
          className="w-24 accent-(--color-accent)"
        />
      </label>
    )
  return (
    <div role="group" aria-label={c.label} className="flex items-center gap-1">
      <span className={`${label} mr-1`}>{c.label}</span>
      {c.options.map((o) => (
        <button
          key={o}
          onClick={() => set(c.key, o)}
          aria-pressed={value === o}
          className={`${chip} ${value === o ? 'bg-white text-black' : 'bg-white/8 text-white/60 hover:text-white'}`}
        >
          {o}
        </button>
      ))}
    </div>
  )
}
