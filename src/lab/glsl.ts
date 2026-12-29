// GLSL shared by several engines, so their matter looks and behaves alike.

export const NOISE = `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){ float v = 0., a = .5; for(int i=0;i<4;i++){ v += a*noise(p); p = p*2.03 + 17.; a *= .5; } return v; }
`

export const SDF = `
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h*h*k*.25; }
float capsule(vec3 p, vec3 a, vec3 b, float ra, float rb){
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0., 1.);
  return length(pa - ba*h) - mix(ra, rb, h);
}
`

// Shades a ray-marched surface with the camera picture as its environment, so
// digital matter reflects and refracts the room it sits in.
// mat: 0 liquid metal, 1 glass, 2 fibre, 3 spores, 4 organic.
export const MATTER = `
vec3 matter(int mat, vec3 n, vec3 rd, vec2 q, float along, float glow, sampler2D env){
  float fres = pow(1. - max(dot(n, -rd), 0.), 3.);
  vec3 r = reflect(rd, n);
  vec3 refl = texture(env, clamp(q + r.xy * .35, 0., 1.)).rgb;
  vec3 back = texture(env, clamp(q - n.xy * .09, 0., 1.)).rgb;
  float spec = pow(max(dot(r, normalize(vec3(.4, .7, .6))), 0.), 40.);
  vec3 hue = .5 + .5 * cos(6.283 * (along + vec3(0., .33, .67)));
  vec3 col;
  if (mat == 0) col = refl * 1.25 + fres * .5 + spec;
  else if (mat == 1) col = mix(back * 1.05, refl, fres * .8 + .08) + spec * 1.3 + hue * fres * .25;
  else if (mat == 2) { float s = .5 + .5 * sin(along * 260. + n.x * 9.); col = mix(vec3(.04), hue, s) * (.35 + .65 * max(n.z, 0.)) + spec * s; }
  else if (mat == 3) col = hue * (.4 + .6 * max(n.z, 0.)) + spec * .5 + fres * .4;
  else col = mix(vec3(.55, .08, .2), vec3(1., .75, .5), max(n.y * .5 + .5, 0.)) * (.4 + .6 * max(n.z, 0.)) + back * fres * .5 + spec * .3;
  return col + hue * glow;
}
`
