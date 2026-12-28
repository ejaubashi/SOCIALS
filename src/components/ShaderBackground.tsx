import { useEffect, useRef } from "react";

const FRAG = `
precision highp float;
uniform vec2 r; uniform float t; uniform vec2 m; uniform float hue;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){ float v = 0., a = .5; for(int i=0;i<5;i++){ v += a*noise(p); p = p*2.03 + 17.; a *= .5; } return v; }
vec3 pal(float x){ return .5 + .5*cos(6.2831*(x + hue + vec3(0., .33, .67))); }
void main(){
  vec2 uv = (gl_FragCoord.xy - .5*r) / r.y;
  vec2 d = uv - m;
  vec2 p = uv*1.5 + d * .35 / (dot(d,d)*6. + .5);
  vec2 q = vec2(fbm(p + t*.07), fbm(p + vec2(5.2,1.3) - t*.05));
  vec2 w = vec2(fbm(p + 3.*q + vec2(1.7,9.2) + t*.04), fbm(p + 3.*q + vec2(8.3,2.8)));
  float f = fbm(p + 3.5*w);
  vec3 col = pal(f*.55 + length(q)*.25) * (f*f*f*2.6 + .04);
  col += pal(.2) * .18 * exp(-dot(d,d)*7.);
  col *= 1. - .55*dot(uv,uv);
  gl_FragColor = vec4(col*.8, 1.);
}`;

export function ShaderBackground({ hue }: { hue: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const target = useRef(hue);
  useEffect(() => {
    target.current = hue;
  }, [hue]);

  useEffect(() => {
    const canvas = ref.current!;
    const gl = canvas.getContext("webgl", {
      antialias: false,
      powerPreference: "low-power",
    });
    if (!gl) return;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(
      prog,
      sh(
        gl.VERTEX_SHADER,
        "attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }",
      ),
    );
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const [ur, ut, um, uh] = [u("r"), u("t"), u("m"), u("hue")];

    const resize = () => {
      canvas.width = Math.ceil(innerWidth / 2);
      canvas.height = Math.ceil(innerHeight / 2);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    addEventListener("resize", resize);

    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    const move = (e: PointerEvent) => {
      mouse.tx = (e.clientX - innerWidth / 2) / innerHeight;
      mouse.ty = -(e.clientY - innerHeight / 2) / innerHeight;
    };
    addEventListener("pointermove", move);

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let h = target.current;
    let raf = 0;
    const frame = (now: number) => {
      mouse.x += (mouse.tx - mouse.x) * 0.05;
      mouse.y += (mouse.ty - mouse.y) * 0.05;
      h += (target.current - h) * 0.04;
      gl.uniform2f(ur, canvas.width, canvas.height);
      gl.uniform1f(ut, still ? 12 : now / 1000);
      gl.uniform2f(um, mouse.x, mouse.y);
      gl.uniform1f(uh, h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!still || Math.abs(target.current - h) > 0.001)
        raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", resize);
      removeEventListener("pointermove", move);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      className="fixed inset-0 -z-10 h-full w-full"
      aria-hidden
    />
  );
}
