// Minimal WebGL2 layer shared by every Lab engine: programs with name-based
// uniforms, textures that track their memory, render targets and ping-pong pairs.
export type GL = WebGL2RenderingContext

export type Tex = { t: WebGLTexture; target: number; w: number; h: number; bytes: number }
export type Target = Tex & { fbo: WebGLFramebuffer }
type Uniform = number | number[] | Float32Array | Int32Array | Tex

const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p*.5+.5; gl_Position = vec4(p,0.,1.); }`

const FORMATS = {
  rgba8: [0x8058, 0x1908, 0x1401, 4],
  r8: [0x8229, 0x1903, 0x1401, 1],
  rgba16f: [0x881a, 0x1908, 0x140b, 8],
} as const
export type Fmt = keyof typeof FORMATS

export class Ctx {
  gl: GL
  bytes = 0
  float: boolean
  private tri: WebGLVertexArrayObject
  private live = new Set<Tex>()

  constructor(gl: GL) {
    this.gl = gl
    this.float = !!gl.getExtension('EXT_color_buffer_float')
    this.tri = gl.createVertexArray()!
    gl.bindVertexArray(this.tri)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
  }

  prog(fs: string, vs = VS) {
    return new Prog(this, vs, '#version 300 es\nprecision highp float; precision highp sampler2DArray;\n' + fs)
  }

  tex(w: number, h: number, fmt: Fmt = 'rgba8', o: { nearest?: boolean; repeat?: boolean; layers?: number } = {}): Tex {
    const { gl } = this
    const [internal, , , bpp] = FORMATS[fmt]
    const target = o.layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D
    const t = gl.createTexture()!
    gl.bindTexture(target, t)
    if (o.layers) gl.texStorage3D(target, 1, internal, w, h, o.layers)
    else gl.texStorage2D(target, 1, internal, w, h)
    const f = o.nearest ? gl.NEAREST : gl.LINEAR
    const wrap = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, f)
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, f)
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap)
    const tex = { t, target, w, h, bytes: w * h * bpp * (o.layers ?? 1) }
    this.bytes += tex.bytes
    this.live.add(tex)
    return tex
  }

  target(w: number, h: number, fmt: Fmt = 'rgba8', o: { nearest?: boolean; repeat?: boolean } = {}): Target {
    const { gl } = this
    const tex = this.tex(w, h, fmt, o) as Target
    tex.fbo = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, tex.fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex.t, 0)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    return tex
  }

  swap(w: number, h: number, fmt: Fmt = 'rgba8', o: { nearest?: boolean; repeat?: boolean } = {}) {
    const pair = [this.target(w, h, fmt, o), this.target(w, h, fmt, o)]
    return {
      get read() {
        return pair[0]
      },
      get write() {
        return pair[1]
      },
      flip: () => void pair.reverse(),
    }
  }

  /** Run a fullscreen pass into `to` (null draws to the canvas). */
  draw(to: Target | null, prog: Prog, uniforms: Record<string, Uniform> = {}) {
    const { gl } = this
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fbo : null)
    gl.viewport(0, 0, to ? to.w : gl.drawingBufferWidth, to ? to.h : gl.drawingBufferHeight)
    prog.use(uniforms)
    gl.bindVertexArray(this.tri)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  clear(to: Target, r = 0, g = 0, b = 0, a = 0) {
    const { gl } = this
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo)
    gl.clearColor(r, g, b, a)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }

  private copy?: Prog

  /** Moves what an earlier engine instance left in `keep[key]` into `to`, at whatever size `to` now has. */
  carry(keep: Record<string, unknown>, key: string, to: Target) {
    const from = keep[key] as Target | undefined
    delete keep[key]
    if (!from || !this.live.has(from)) return
    this.copy ??= this.prog('uniform sampler2D src; in vec2 uv; out vec4 o; void main(){ o = texture(src, uv); }')
    this.draw(to, this.copy, { src: from })
    this.free(from)
  }

  free(...texes: (Tex | Target | undefined)[]) {
    for (const x of texes) {
      if (!x || !this.live.delete(x)) continue
      this.bytes -= x.bytes
      this.gl.deleteTexture(x.t)
      if ('fbo' in x) this.gl.deleteFramebuffer(x.fbo)
    }
  }
}

export class Prog {
  p: WebGLProgram
  private u = new Map<string, { loc: WebGLUniformLocation; type: number; unit: number }>()
  private c: Ctx

  constructor(c: Ctx, vs: string, fs: string) {
    const { gl } = c
    this.c = c
    const p = (this.p = gl.createProgram()!)
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`shader: ${gl.getShaderInfoLog(s)}`)
      gl.attachShader(p, s)
    }
    gl.bindAttribLocation(p, 0, 'p')
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`link: ${gl.getProgramInfoLog(p)}`)
    let unit = 0
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const info = gl.getActiveUniform(p, i)!
      const sampler = info.type === gl.SAMPLER_2D || info.type === gl.SAMPLER_2D_ARRAY
      this.u.set(info.name.replace(/\[0\]$/, ''), {
        loc: gl.getUniformLocation(p, info.name)!,
        type: info.type,
        unit: sampler ? unit++ : 0,
      })
    }
  }

  use(uniforms: Record<string, Uniform>) {
    const { gl } = this.c
    gl.useProgram(this.p)
    for (const name in uniforms) {
      const u = this.u.get(name)
      if (!u) continue
      const v = uniforms[name]
      if (typeof v === 'object' && 't' in v) {
        gl.activeTexture(gl.TEXTURE0 + u.unit)
        gl.bindTexture(v.target, v.t)
        gl.uniform1i(u.loc, u.unit)
      } else if (u.type === gl.INT || u.type === gl.BOOL) {
        if (typeof v === 'number') gl.uniform1i(u.loc, v)
        else gl.uniform1iv(u.loc, v)
      } else if (u.type === gl.FLOAT) {
        if (typeof v === 'number') gl.uniform1f(u.loc, v)
        else gl.uniform1fv(u.loc, v)
      } else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.loc, v as number[])
      else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.loc, v as number[])
      else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.loc, v as number[])
      else if (u.type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(u.loc, false, v as number[])
    }
  }
}
