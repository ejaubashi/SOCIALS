import type { Ctx, Target, Tex } from './gl'

/** Ring buffer of past frames on the GPU (a 2D texture array, one layer per frame). */
export class History {
  tex: Tex
  n: number
  head = -1
  count = 0
  private c: Ctx

  constructor(c: Ctx, w: number, h: number, n: number) {
    this.c = c
    this.n = n
    this.tex = c.tex(w, h, 'rgba8', { layers: n })
  }

  push(src: Target) {
    const { gl } = this.c
    this.head = (this.head + 1) % this.n
    this.count = Math.min(this.count + 1, this.n)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, src.fbo)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex.t)
    gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, this.head, 0, 0, src.w, src.h)
  }

  /** Uniforms for the PAST() shader helper below. */
  get uniforms() {
    return { hist: this.tex, head: this.head, count: this.count, layers: this.n }
  }

  dispose() {
    this.c.free(this.tex)
  }
}

/** GLSL: past(uv, d) samples the picture d frames ago, blending neighbouring frames. */
export const PAST = `
uniform sampler2DArray hist; uniform float head, count, layers;
vec4 past(vec2 q, float d){
  d = clamp(d, 0., max(count - 1., 0.));
  float a = floor(d), f = d - a;
  float b = min(a + 1., max(count - 1., 0.));
  return mix(texture(hist, vec3(q, mod(head - a + layers, layers))),
             texture(hist, vec3(q, mod(head - b + layers, layers))), f);
}`
