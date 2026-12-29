// Lab core: turns a camera or a video file into one GPU texture per frame
// (RGB = picture, A = person mask) plus body and hand landmarks, then hands it
// to the active engine. All inference runs on the device.
import type { HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision'
import { Ctx, type Target } from './gl'

/** A tracked point in frame space: x right, y up, both 0..1; z is relative depth. */
export type Pt = { x: number; y: number; z: number; v: number }

export type Frame = {
  c: Ctx
  /** RGB = current picture, A = person mask. */
  tex: Target
  w: number
  h: number
  aspect: number
  t: number
  dt: number
  n: number
  /** 33 body landmarks (MediaPipe order) or null when nobody is found. */
  pose: Pt[] | null
  /** 21 landmarks per detected hand; empty unless the engine asks for hands. */
  hands: Pt[][]
}

export type Pointer = { x: number; y: number; dx: number; dy: number; phase: 'down' | 'move' | 'up' }

export type Control =
  | { key: string; label: string; type: 'select'; options: string[]; value: string }
  | { key: string; label: string; type: 'range'; min: number; max: number; value: number }
  | { key: string; label: string; type: 'toggle'; value: boolean }
  | { key: string; label: string; type: 'action' }

export type Params = Record<string, string | number | boolean>

export type Host = {
  handle: string
  /** Serialised state received through a share link or file, if any. */
  payload: string | null
  toast(msg: string): void
  share(name: string, data: string): void
  pick(accept: string): Promise<File | null>
}

export interface Engine {
  frame(f: Frame, p: Params): void
  pointer?(e: Pointer, p: Params): void
  action?(key: string, p: Params, host: Host): void | Promise<void>
  dispose(): void
}

export type EngineDef = {
  id: string
  no: string
  name: string
  line: string
  help: string
  hands?: boolean
  controls: Control[]
  /** `keep` outlives the engine: it is rebuilt whenever the resolution changes. */
  create(c: Ctx, w: number, h: number, host: Host, keep: Record<string, unknown>): Engine
}

export type Stats = {
  fps: number
  cpu: number
  infer: number
  gpu: number | null
  w: number
  h: number
  mem: number
  tracker: 'off' | 'loading' | 'gpu' | 'cpu' | 'failed'
}

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm'
const MODELS = 'https://storage.googleapis.com/mediapipe-models'
const SIZES = [640, 480, 320]

const INGEST = `
uniform sampler2D vid, mask; uniform float mirror, hasMask;
in vec2 uv; out vec4 o;
void main(){
  vec2 q = vec2(mirror > .5 ? 1. - uv.x : uv.x, 1. - uv.y);
  o = vec4(texture(vid, q).rgb, hasMask * smoothstep(.3, .7, texture(mask, q).r));
}`

export class Core {
  c: Ctx
  video = document.createElement('video')
  stats: Stats = { fps: 0, cpu: 0, infer: 0, gpu: null, w: 0, h: 0, mem: 0, tracker: 'off' }
  params: Params = {}
  private keep = new Map<string, Record<string, unknown>>()
  onRebuild?: () => void

  private canvas: HTMLCanvasElement
  private host: Host
  private def?: EngineDef
  private engine?: Engine
  private frameTex?: Target
  private ingest
  private vid: WebGLTexture
  private mask: WebGLTexture
  private maskSize = ''
  private hasMask = 0
  private mirror = false
  private quality: number
  private raf = 0
  private n = 0
  private t = 0
  private last = 0
  private lastVideoTime = -1
  private slow = 0
  private nextInfer = 0
  private pose?: PoseLandmarker
  private handModel?: HandLandmarker
  private files?: unknown
  private pts: Pt[] | null = null
  private hands: Pt[][] = []
  private stream?: MediaStream
  private url?: string
  private timer: { ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }; q?: WebGLQuery } | null
  private snapTo?: (b: Blob | null) => void
  private dead = false

  constructor(canvas: HTMLCanvasElement, host: Host) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('This browser has no WebGL2, which the Lab needs.')
    this.canvas = canvas
    this.host = host
    this.c = new Ctx(gl)
    this.ingest = this.c.prog(INGEST)
    this.quality = innerWidth > 700 ? 0 : 1
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    this.timer = ext ? { ext } : null
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    const plain = () => {
      const t = gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_2D, t)
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR)
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE)
      return t
    }
    this.vid = plain()
    this.mask = plain()
    Object.assign(this.video, { muted: true, playsInline: true, loop: true })
    this.video.addEventListener('loadedmetadata', () => this.rebuild())
    this.raf = requestAnimationFrame(this.tick)
  }

  async useCamera() {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
    })
    if (this.dead) return stream.getTracks().forEach((t) => t.stop())
    this.stop()
    this.stream = stream
    this.mirror = true
    this.video.srcObject = stream
    await this.video.play()
  }

  async useFile(file: Blob) {
    this.stop()
    this.mirror = false
    this.video.src = this.url = URL.createObjectURL(file)
    await this.video.play()
  }

  private stop() {
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = undefined
    this.video.srcObject = null
    if (this.url) URL.revokeObjectURL(this.url)
    this.url = undefined
  }

  setEngine(def: EngineDef, params: Params) {
    this.def = def
    this.params = params
    this.rebuild()
    this.track()
  }

  /** Forgets what an engine holds, so it reads the object in the link again. */
  receive(id: string) {
    this.keep.delete(id)
    if (this.def?.id === id) this.rebuild()
  }

  /** (Re)creates the frame target and the engine at the current quality. */
  private rebuild() {
    const { video: v, c } = this
    this.engine?.dispose()
    this.engine = undefined
    if (!v.videoWidth || !this.def) return
    const long = SIZES[this.quality]
    const aspect = v.videoWidth / v.videoHeight
    const even = (x: number) => Math.max(2, Math.round(x / 2) * 2)
    const [w, h] = aspect >= 1 ? [long, even(long / aspect)] : [even(long * aspect), long]
    c.free(this.frameTex)
    this.frameTex = c.target(w, h)
    this.canvas.width = Math.round(w * 1.5)
    this.canvas.height = Math.round(h * 1.5)
    // Fill the stage whatever the buffer size, so a quality change is not a layout change.
    this.canvas.style.aspectRatio = `${w} / ${h}`
    this.canvas.style.width = `min(100cqw, 100cqh * ${w / h})`
    let keep = this.keep.get(this.def.id)
    if (!keep) this.keep.set(this.def.id, (keep = {}))
    this.engine = this.def.create(c, w, h, this.host, keep)
    this.slow = 0
    Object.assign(this.stats, { w, h })
    this.onRebuild?.()
  }

  private async track() {
    if (this.stats.tracker === 'failed') return
    try {
      if (!this.pose) {
        if (this.stats.tracker === 'loading') return
        this.stats.tracker = 'loading'
        const mp = await import('@mediapipe/tasks-vision')
        const files = (this.files = await mp.FilesetResolver.forVisionTasks(WASM))
        const make = (delegate: 'GPU' | 'CPU') =>
          mp.PoseLandmarker.createFromOptions(files, {
            baseOptions: {
              modelAssetPath: `${MODELS}/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`,
              delegate,
            },
            runningMode: 'VIDEO',
            numPoses: 1,
            outputSegmentationMasks: true,
          })
        try {
          this.pose = await make('GPU')
          this.stats.tracker = 'gpu'
        } catch {
          this.pose = await make('CPU')
          this.stats.tracker = 'cpu'
        }
        if (this.dead) this.pose.close()
      }
      if (this.def?.hands && !this.handModel) {
        const mp = await import('@mediapipe/tasks-vision')
        this.handModel = await mp.HandLandmarker.createFromOptions(this.files as never, {
          baseOptions: { modelAssetPath: `${MODELS}/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task` },
          runningMode: 'VIDEO',
          numHands: 2,
        })
        if (this.dead) this.handModel.close()
      }
    } catch (e) {
      console.error(e)
      this.stats.tracker = 'failed'
      this.host.toast('Body tracking could not load. Effects that need it will stay idle.')
    }
  }

  private infer(now: number) {
    const { gl } = this.c
    const { video: v, mirror } = this
    const map = (l: { x: number; y: number; z: number; visibility?: number }): Pt => ({
      x: mirror ? 1 - l.x : l.x,
      y: 1 - l.y,
      z: l.z,
      v: l.visibility ?? 1,
    })
    if (this.pose) {
      const r = this.pose.detectForVideo(v, now)
      const next = r.landmarks[0]?.map(map) ?? null
      // Light smoothing: landmarks jitter by a pixel or two from frame to frame.
      const prev = this.pts
      this.pts =
        next && prev
          ? next.map((p, i) => ({
              x: prev[i].x + (p.x - prev[i].x) * 0.6,
              y: prev[i].y + (p.y - prev[i].y) * 0.6,
              z: prev[i].z + (p.z - prev[i].z) * 0.4,
              v: p.v,
            }))
          : next
      const m = r.segmentationMasks?.[0]
      if (m) {
        const src = m.getAsFloat32Array()
        const px = new Uint8Array(src.length)
        for (let i = 0; i < src.length; i++) px[i] = src[i] * 255
        gl.bindTexture(gl.TEXTURE_2D, this.mask)
        const size = `${m.width}x${m.height}`
        if (size !== this.maskSize) {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, m.width, m.height, 0, gl.RED, gl.UNSIGNED_BYTE, px)
          this.maskSize = size
        } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, m.width, m.height, gl.RED, gl.UNSIGNED_BYTE, px)
        this.hasMask = 1
      } else this.hasMask = 0
      r.segmentationMasks?.forEach((x) => x.close())
    }
    if (this.handModel && this.def?.hands) {
      this.hands = this.handModel.detectForVideo(v, now).landmarks.map((h) => h.map(map))
    } else this.hands = []
  }

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick)
    const { video: v, c, stats } = this
    const { gl } = c
    if (v.readyState < 2 || !this.engine || !this.frameTex) return
    const start = performance.now()
    const gap = this.last ? now - this.last : 16
    this.last = now
    const dt = Math.min(gap / 1000, 1 / 15)

    if (v.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = v.currentTime
      gl.bindTexture(gl.TEXTURE_2D, this.vid)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v)
      // Tracking may take at most about half of the time: a slow device tracks
      // at a lower rate than it renders instead of dropping the frame rate.
      if (now >= this.nextInfer) {
        const t0 = performance.now()
        this.infer(now)
        const took = performance.now() - t0
        stats.infer += (took - stats.infer) * 0.2
        this.nextInfer = now + (took > 20 ? took * 2 : 0)
      }
    }

    const tex = this.frameTex
    gl.disable(gl.BLEND)
    c.draw(tex, this.ingest, {
      vid: { t: this.vid, target: gl.TEXTURE_2D, w: 0, h: 0, bytes: 0 },
      mask: { t: this.mask, target: gl.TEXTURE_2D, w: 0, h: 0, bytes: 0 },
      mirror: +this.mirror,
      hasMask: this.hasMask,
    })

    const { timer } = this
    const measuring = timer && !timer.q
    if (measuring) gl.beginQuery(timer.ext.TIME_ELAPSED_EXT, (timer.q = gl.createQuery()!))
    this.t += dt
    this.engine.frame(
      { c, tex, w: tex.w, h: tex.h, aspect: tex.w / tex.h, t: this.t, dt, n: this.n++, pose: this.pts, hands: this.hands },
      this.params,
    )
    if (measuring) gl.endQuery(timer.ext.TIME_ELAPSED_EXT)
    else if (timer?.q && gl.getQueryParameter(timer.q, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(timer.ext.GPU_DISJOINT_EXT)) stats.gpu = gl.getQueryParameter(timer.q, gl.QUERY_RESULT) / 1e6
      gl.deleteQuery(timer.q)
      timer.q = undefined
    }

    if (this.snapTo) {
      this.canvas.toBlob(this.snapTo, 'image/png')
      this.snapTo = undefined
    }

    stats.cpu += (performance.now() - start - stats.cpu) * 0.1
    stats.fps += (1000 / gap - stats.fps) * 0.05
    stats.mem = c.bytes + v.videoWidth * v.videoHeight * 4
    // Step the working resolution down when the device cannot hold ~20 fps.
    this.slow = gap > 50 ? this.slow + 1 : Math.max(0, this.slow - 1)
    if (this.slow > 90 && this.quality < SIZES.length - 1) {
      this.quality++
      this.rebuild()
    }
  }

  pointer(e: Pointer) {
    this.engine?.pointer?.(e, this.params)
  }

  action(key: string) {
    return this.engine?.action?.(key, this.params, this.host)
  }

  snap() {
    return new Promise<Blob | null>((res) => (this.snapTo = res))
  }

  /** Records the output canvas; call the returned function to stop and get the clip. */
  record() {
    const type = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t))
    const rec = new MediaRecorder(this.canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 6e6 })
    const chunks: Blob[] = []
    rec.ondataavailable = (e) => chunks.push(e.data)
    rec.start()
    return () =>
      new Promise<Blob>((res) => {
        rec.onstop = () => res(new Blob(chunks, { type: rec.mimeType }))
        rec.stop()
      })
  }

  dispose() {
    this.dead = true
    cancelAnimationFrame(this.raf)
    this.engine?.dispose()
    this.stop()
    this.pose?.close()
    this.handModel?.close()
  }
}
