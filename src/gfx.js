// Look-dev kit: GPU-baked PBR texture arrays (albedo/AO + normal/roughness/height) for 20 procedural
// materials, a physically based world material with world-space mapping, foliage/leaf card textures,
// procedural sky environment maps for image-based lighting, and the cinematic post chain
// (HDR bloom, tilt-shift depth of field, ACES filmic tone curve, grade, vignette, grain).
import {
  Color, MeshStandardMaterial, MeshBasicMaterial, ShaderMaterial, AdditiveBlending, NormalBlending, DoubleSide, BackSide,
  WebGLRenderTarget, WebGLArrayRenderTarget, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping,
  SRGBColorSpace, BufferGeometry, Float32BufferAttribute, Mesh, Scene, OrthographicCamera, SphereGeometry, PMREMGenerator,
  CanvasTexture, DataTexture, RGFormat, RGBAFormat, UnsignedByteType, ClampToEdgeWrapping, Vector2, Vector3, Vector4,
  CustomBlending, OneFactor, OneMinusSrcAlphaFactor, DepthTexture, UnsignedIntType, Matrix4, ShaderChunk,
} from 'three';
import { GRATES } from './config.js';

// shared uniforms (one object per uniform so every material sees updates)
export const U = {
  time: { value: 0 },
  alb: { value: null },
  nrm: { value: null },
  gao: { value: null },
  gaoMin: { value: new Vector2(-130, -100) },
  gaoSize: { value: new Vector2(260, 200) },
  sun: { value: new Vector3(0.4, 0.8, 0.3) },
  wetN: { value: 0 }, // night dew on streets (0..1)
  rain: { value: 0 }, // rain on the surface (0..1): more puddles, rippling
  caus: { value: 1 }, // light rippling off the sewer water onto the canal walls (off on Low)
  rip: { value: null }, // ripple heights around Purr (water.js)
  ripP: { value: new Vector4(0, 0, 18, 0) }, // ripple square: min x, min z, size, normal strength (0 = off)
  cloud: { value: 0 }, // drifting cloud shadows (0..1)
  fadeCam: { value: new Vector3(0, 50, 50) },
  fadeTgt: { value: new Vector3(0, 0, 0) },
};
// Christmas edition (v35): the blizzard streets (winter.js). uSnowM: the snow map (1 m texels over the town; R the
// build-up when a plough last cleared the texel, G a snowbank's height), uSnowB: its corner and 1 / size, uSnowP: the
// build-up on the roads since the blizzard began (0..1, about 20 cm), the blizzard (0..1), the snow left on the
// sidewalks and driveways (0..1)
export const XU = __XMAS__ ? { uSnowM: { value: null }, uSnowB: { value: new Vector4(-128, -96, 1 / 256, 1 / 192) }, uSnowP: { value: new Vector4() } } : null;
// material layers
export const T = {
  plain: 0, asphalt: 1, slab: 2, lawn: 3, dirt: 4, siding: 5, shingle: 6, brick: 7, wood: 8, flag: 9, concrete: 10,
  deck: 11, bark: 12, metal: 13, panel: 14, paint: 15, gloss: 16, trim: 17, plastic: 18, rust: 19,
};
const NL = 20;
// metres per texture tile, normal strength, metalness
const SCALE = [1, 4, 3, 3, 3, 2.4, 2.0, 1.6, 1.6, 3, 4, 1.6, 1.0, 1.0, 2.4, 2.0, 1.0, 1.0, 1.0, 1.0];
const NSTR = [1, 1.35, 1, 0.8, 1, 1.5, 1.5, 1.6, 1, 1.3, 0.8, 1.3, 1.2, 0.6, 1.3, 0.6, 0.5, 0.6, 0.6, 1];
const METAL = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.85, 0, 0, 0, 0, 0, 0.55];

// ------------------------------------------------------------------ texture bake (GPU)
const BAKE_F = /* glsl */`
precision highp float;
uniform int uLayer; uniform int uPass; uniform float uS; uniform float uE;
varying vec2 vUv;
const float TAU = 6.2831853;
float h21(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
vec2 h22(vec2 p) { float n = h21(p); return vec2(n, h21(p + n + 17.17)); }
float vn(vec2 p, vec2 per) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  vec2 i0 = mod(i, per), i1 = mod(i + 1.0, per);
  return mix(mix(h21(i0), h21(vec2(i1.x, i0.y)), u.x), mix(h21(vec2(i0.x, i1.y)), h21(i1), u.x), u.y);
}
float fbm(vec2 uv, vec2 f, int oct) {
  float s = 0.0, a = 0.5, n = 0.0;
  for (int i = 0; i < 7; i++) { if (i >= oct) break; s += a * vn(uv * f, f); n += a; f *= 2.0; a *= 0.5; }
  return s / n;
}
vec3 vor(vec2 uv, float f) {
  vec2 p = uv * f, i = floor(p), fr = fract(p);
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)); vec2 c = mod(i + g, vec2(f));
    vec2 r = g + h22(c) * 0.9 + 0.05 - fr; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = h21(c + 3.1); } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d1), sqrt(d2), id);
}
vec3 sr(vec3 c) { return pow(c, vec3(2.2)); }
float sat(float x) { return clamp(x, 0.0, 1.0); }

// each layer: albedo (linear) c, height h (metres), roughness r, cavity/AO o
void surf(int L, vec2 uv, out vec3 c, out float h, out float r, out float o) {
  c = vec3(0.8); h = 0.0; r = 0.85; o = 1.0;
  if (L == 1) { // asphalt
    float n1 = fbm(uv, vec2(4.0), 5), n2 = fbm(uv, vec2(48.0), 3), sp = vn(uv * 300.0, vec2(300.0)), sp2 = vn(uv * 170.0 + 3.0, vec2(170.0));
    vec2 wq = uv + 0.06 * vec2(fbm(uv + 1.7, vec2(6.0), 3), fbm(uv + 5.3, vec2(6.0), 3));
    vec3 v = vor(wq, 5.0);
    float crack = (1.0 - smoothstep(0.0, 0.014, v.y - v.x)) * smoothstep(0.66, 0.74, fbm(uv + 0.3, vec2(4.0), 4));
    c = sr(vec3(0.30, 0.31, 0.33)) * (0.72 + 0.5 * n1) * (0.86 + 0.28 * n2);
    c = mix(c, sr(vec3(0.62, 0.61, 0.58)), smoothstep(0.84, 0.96, sp) * 0.75);
    c = mix(c, sr(vec3(0.10, 0.10, 0.11)), smoothstep(0.22, 0.06, sp2) * 0.6);
    c = mix(c, sr(vec3(0.47, 0.41, 0.35)), smoothstep(0.9, 0.97, vn(uv * 230.0 + 7.0, vec2(230.0))) * 0.55);
    c *= 1.0 - smoothstep(0.55, 0.8, fbm(uv + 9.0, vec2(3.0), 4)) * 0.25;
    c *= 1.0 - crack * 0.6;
    h = 0.003 * n2 + 0.002 * smoothstep(0.8, 0.96, sp) - 0.002 * smoothstep(0.25, 0.05, sp2) - 0.014 * crack;
    r = 0.9 - 0.12 * n1 + 0.06 * n2; o = 1.0 - crack * 0.6;
  } else if (L == 2 || L == 10) { // concrete slabs / smooth concrete
    vec2 g = fract(uv * 2.0);
    float e = min(min(g.x, 1.0 - g.x), min(g.y, 1.0 - g.y));
    float seam = L == 2 ? 1.0 - smoothstep(0.003, 0.01, e) : 0.0;
    float cid = h21(floor(uv * 2.0) + 1.7);
    float n1 = fbm(uv, vec2(5.0), 5), n2 = fbm(uv, vec2(40.0), 3);
    float pore = smoothstep(0.88, 0.97, vn(uv * 220.0, vec2(220.0)));
    c = sr(vec3(0.74, 0.73, 0.70)) * (0.8 + 0.26 * n1 + 0.08 * (cid - 0.5)) * (0.9 + 0.16 * n2);
    c *= 1.0 - 0.2 * smoothstep(0.58, 0.85, fbm(uv + 7.1, vec2(4.0), 4));
    c *= 1.0 - pore * 0.35; c *= 1.0 - seam * 0.5;
    h = -0.008 * seam + 0.0012 * n2 - 0.0008 * pore;
    r = 0.8 + 0.12 * n2; o = 1.0 - seam * 0.6;
    if (L == 2) {
      vec2 ci = floor(uv * 2.0);
      float brm = cid > 0.5 ? vn(vec2(uv.x * 8.0, uv.y * 900.0), vec2(8.0, 900.0)) : vn(vec2(uv.x * 900.0, uv.y * 8.0), vec2(900.0, 8.0));
      float ca = h21(ci + 9.1) * TAU, cl = abs(dot(g - 0.5, vec2(cos(ca), sin(ca))) + (fbm(uv + 2.2, vec2(12.0), 3) - 0.5) * 0.22 + (h21(ci + 4.0) - 0.5) * 0.4);
      float crk = (1.0 - smoothstep(0.0015, 0.005, cl)) * step(0.68, h21(ci + 5.3));
      vec3 lv = vor(uv, 34.0);
      float lich = smoothstep(0.24, 0.1, lv.x) * step(0.9, lv.z), gum = smoothstep(0.16, 0.08, lv.x) * step(lv.z, 0.035);
      c *= 0.95 + 0.1 * brm; c *= 1.0 - crk * 0.55;
      c = mix(c, sr(vec3(0.8, 0.81, 0.72)), lich * 0.5); c = mix(c, sr(vec3(0.16, 0.16, 0.17)), gum * 0.8);
      c = mix(c, sr(vec3(0.2, 0.25, 0.1)), seam * 0.6 * smoothstep(0.35, 0.65, n1));
      h += 0.0002 * brm - 0.004 * crk + 0.0006 * lich; o *= 1.0 - crk * 0.5;
    }
  } else if (L == 3) { // lawn soil under the grass blades
    float n1 = fbm(uv, vec2(5.0), 5), bl = vn(vec2(uv.x * 260.0, uv.y * 80.0), vec2(260.0, 80.0)), bl2 = vn(vec2(uv.x * 90.0, uv.y * 300.0) + 5.0, vec2(90.0, 300.0));
    c = mix(sr(vec3(0.24, 0.36, 0.12)), sr(vec3(0.36, 0.52, 0.18)), n1);
    c *= 0.7 + 0.32 * bl + 0.28 * bl2;
    c = mix(c, sr(vec3(0.33, 0.27, 0.18)), smoothstep(0.64, 0.82, fbm(uv + 3.3, vec2(6.0), 4)) * 0.55);
    h = 0.006 * (bl + bl2); r = 0.95; o = 0.75 + 0.25 * bl;
  } else if (L == 4) { // dirt with pebbles
    vec3 v = vor(uv, 26.0); float peb = smoothstep(0.34, 0.2, v.x) * step(0.35, v.z);
    float n1 = fbm(uv, vec2(6.0), 5), n2 = fbm(uv, vec2(50.0), 3);
    c = sr(vec3(0.52, 0.42, 0.31)) * (0.7 + 0.45 * n1) * (0.88 + 0.22 * n2);
    c = mix(c, sr(mix(vec3(0.66, 0.62, 0.56), vec3(0.46, 0.43, 0.39), v.z)), peb * 0.85);
    h = 0.012 * peb * (1.0 - v.x * 2.0) + 0.003 * n2; r = 0.92 - 0.12 * peb; o = 1.0 - 0.3 * (1.0 - peb) * smoothstep(0.45, 0.3, v.x) * step(0.35, v.z);
  } else if (L == 5) { // lap siding (tintable): 16 boards per tile, thick at the bottom edge
    float y = uv.y * 16.0, t = fract(y), bi = floor(y);
    float gr = vn(vec2(uv.x * 10.0, uv.y * 160.0), vec2(10.0, 160.0)) * 0.6 + vn(vec2(uv.x * 40.0, uv.y * 640.0), vec2(40.0, 640.0)) * 0.4;
    float joint = 1.0 - smoothstep(0.0015, 0.004, abs(fract(uv.x * 2.0 + h21(vec2(mod(bi, 16.0), 3.0))) - 0.5));
    c = vec3(0.93) * (0.94 + 0.06 * gr) * (0.97 + 0.03 * h21(vec2(bi, 7.0))) * (1.0 - joint * 0.3);
    float nl = 1.0 - smoothstep(0.0022, 0.0042, length(vec2((fract(uv.x * 6.0) - 0.5) * 0.4, (t - 0.82) * 0.15)));
    float mil = smoothstep(0.93, 0.99, vn(uv * 500.0, vec2(500.0))) * smoothstep(0.5, 0.8, fbm(uv + 4.0, vec2(3.0), 3));
    c *= (1.0 - 0.3 * nl) * (1.0 - 0.3 * mil) * (1.0 + 0.05 * smoothstep(0.93, 0.99, t));
    h = t * 0.016 + 0.0004 * gr - joint * 0.003 + 0.0006 * nl;
    r = 0.5 + 0.08 * gr; o = mix(0.4, 1.0, smoothstep(0.0, 0.18, t)) * (1.0 - joint * 0.45);
  } else if (L == 6) { // architectural shingles (tintable): 14 courses
    float y = uv.y * 14.0, t = fract(y), row = mod(floor(y), 14.0);
    float x = uv.x * 6.0 + h21(vec2(row, 1.0)) * 6.0;
    float tab = mod(floor(x), 6.0), tx = fract(x);
    float tid = h21(vec2(tab, row));
    float slot = (1.0 - smoothstep(0.012, 0.03, min(tx, 1.0 - tx))) * smoothstep(0.3, 0.45, t);
    float gran = vn(uv * 420.0, vec2(420.0)), gran2 = vn(uv * 160.0 + 7.0, vec2(160.0));
    c = vec3(mix(0.62, 0.95, tid)) * (0.78 + 0.3 * gran) * (0.9 + 0.12 * gran2);
    float g3 = vn(uv * 700.0 + 19.0, vec2(700.0)), g4 = vn(uv * 650.0 + 41.0, vec2(650.0));
    c = mix(c, c * vec3(1.2, 0.92, 0.72), smoothstep(0.78, 0.95, g3) * 0.6);
    c = mix(c, c * 0.5, smoothstep(0.8, 0.96, g4) * 0.7);
    c = mix(c, c * 1.35, smoothstep(0.86, 0.98, gran) * 0.5);
    c *= 1.0 - smoothstep(0.7, 0.95, fbm(uv + 2.0, vec2(4.0), 4)) * 0.18;
    h = t * 0.013 + 0.0009 * gran - slot * 0.008;
    r = 0.93; o = mix(0.34, 1.0, smoothstep(0.0, 0.24, t)) * (1.0 - slot * 0.6);
  } else if (L == 7) { // running-bond brick
    vec2 p = vec2(uv.x * 8.0, uv.y * 20.0); float row = floor(p.y); p.x += mod(row, 2.0) * 0.5;
    vec2 cl = floor(p), f = fract(p);
    float ex = min(f.x, 1.0 - f.x) / 0.05, ey = min(f.y, 1.0 - f.y) / 0.14;
    float mort = 1.0 - smoothstep(0.55, 1.0, min(ex, ey));
    float bid = h21(vec2(mod(cl.x, 8.0), mod(cl.y, 20.0)));
    float n = fbm(uv, vec2(24.0), 4), sp = vn(uv * 300.0, vec2(300.0));
    vec3 bc = sr(mix(vec3(0.56, 0.27, 0.19), vec3(0.70, 0.40, 0.29), bid)) * (0.8 + 0.35 * n) * (0.9 + 0.2 * sp);
    if (bid > 0.88) bc *= 0.62;
    float pit = smoothstep(0.9, 0.98, vn(uv * 400.0, vec2(400.0))), eff = smoothstep(0.62, 0.86, fbm(uv + 11.0, vec2(5.0), 4));
    bc *= 1.0 - 0.32 * pit;
    bc = mix(bc, sr(vec3(0.8, 0.78, 0.73)), eff * 0.3 * (1.0 - smoothstep(0.0, 1.6, min(ex, ey))) + eff * 0.08);
    float chip = vn(uv * 90.0, vec2(90.0));
    ex -= smoothstep(0.6, 0.9, chip) * 0.6; ey -= smoothstep(0.6, 0.9, chip) * 0.6;
    mort = 1.0 - smoothstep(0.55, 1.0, min(ex, ey));
    c = mix(bc, sr(vec3(0.74, 0.72, 0.68)) * (0.85 + 0.2 * n), mort);
    h = (1.0 - mort) * (0.009 + 0.002 * n) * smoothstep(0.0, 1.0, min(ex, ey) * 0.8) - mort * 0.0045 - pit * 0.001; r = mix(0.84, 0.95, mort); o = 1.0 - mort * 0.55;
  } else if (L == 8) { // stained wood grain (grain along v)
    float w = fbm(vec2(uv.x * 2.0, uv.y * 1.0), vec2(2.0, 1.0), 4);
    float rings = 0.5 + 0.5 * sin((uv.x * 26.0 + 3.0 * w) * TAU);
    float fine = vn(vec2(uv.x * 160.0, uv.y * 6.0), vec2(160.0, 6.0));
    vec3 kn = vor(uv, 5.0); float knot = smoothstep(0.08, 0.0, kn.x) * step(0.75, kn.z);
    c = mix(sr(vec3(0.50, 0.33, 0.20)), sr(vec3(0.70, 0.51, 0.33)), rings * 0.7 + fine * 0.3);
    c = mix(c, sr(vec3(0.28, 0.17, 0.10)), knot * 0.85);
    h = 0.0012 * rings + 0.0006 * fine - 0.002 * knot; r = 0.72 + 0.08 * fine; o = 1.0 - knot * 0.3;
  } else if (L == 9) { // flagstones
    vec3 v = vor(uv, 6.0); float edge = v.y - v.x; float mort = 1.0 - smoothstep(0.03, 0.08, edge);
    float n = fbm(uv, vec2(14.0), 5), wet = smoothstep(0.55, 0.8, fbm(uv + 4.0, vec2(3.0), 4));
    c = mix(sr(vec3(0.44, 0.46, 0.42)), sr(vec3(0.58, 0.58, 0.53)), v.z) * (0.75 + 0.35 * n);
    c = mix(c, sr(vec3(0.18, 0.19, 0.17)), mort);
    c = mix(c, sr(vec3(0.15, 0.22, 0.07)), mort * smoothstep(0.35, 0.65, n) * 0.75);
    c *= 1.0 - wet * 0.25;
    h = (1.0 - mort) * (0.012 + 0.004 * n); r = mix(0.82, 0.35, wet) + mort * 0.1; o = 1.0 - mort * 0.5;
  } else if (L == 11) { // deck boards: 11 boards along u, grain along v
    float x = uv.x * 11.0, b = floor(x), t = fract(x);
    float seam = 1.0 - smoothstep(0.02, 0.06, min(t, 1.0 - t));
    float w = fbm(vec2(uv.x * 11.0, uv.y * 1.0) + vec2(0.0, h21(vec2(b, 2.0))), vec2(11.0, 1.0), 4);
    float rings = 0.5 + 0.5 * sin((t * 3.0 + 2.5 * w + b) * TAU);
    float nail = (1.0 - smoothstep(0.012, 0.02, length(vec2((abs(t - 0.5) - 0.32) * 0.09, fract(uv.y * 4.0 + h21(vec2(b, 5.0))) - 0.5))));
    float bv = h21(vec2(b, 9.0));
    c = mix(sr(vec3(0.48, 0.32, 0.21)), sr(vec3(0.62, 0.44, 0.29)), rings * 0.6 + bv * 0.4);
    float wx = smoothstep(0.45, 0.75, fbm(uv + 3.0, vec2(4.0), 4));
    c = mix(c, sr(vec3(0.5, 0.48, 0.45)) * (0.8 + 0.3 * rings), wx * 0.45);
    c *= 1.0 - seam * 0.6; c = mix(c, vec3(0.05), nail * 0.8);
    h = -0.004 * seam + 0.0008 * rings; r = 0.68; o = 1.0 - seam * 0.6;
  } else if (L == 12) { // bark: vertical ridges
    float n = fbm(vec2(uv.x * 4.0, uv.y * 1.0), vec2(4.0, 1.0), 5);
    float ridge = abs(sin((uv.x * 9.0 + 2.2 * n) * TAU * 0.5));
    float cr = vn(vec2(uv.x * 30.0, uv.y * 4.0), vec2(30.0, 4.0));
    c = sr(vec3(0.33, 0.24, 0.17)) * (0.45 + 0.75 * ridge) * (0.85 + 0.3 * cr);
    vec3 lv = vor(uv, 12.0); c = mix(c, sr(vec3(0.55, 0.6, 0.45)) * (0.7 + 0.4 * ridge), smoothstep(0.32, 0.1, lv.x) * step(0.78, lv.z) * 0.65);
    h = 0.016 * ridge + 0.004 * cr; r = 0.95; o = 0.55 + 0.45 * ridge;
  } else if (L == 13) { // brushed metal
    float br = vn(vec2(uv.x * 512.0, uv.y * 6.0), vec2(512.0, 6.0)) * 0.6 + vn(vec2(uv.x * 128.0, uv.y * 3.0), vec2(128.0, 3.0)) * 0.4;
    vec3 sc = vor(uv * vec2(1.0, 0.2), 9.0); float scratch = (1.0 - smoothstep(0.0, 0.012, sc.y - sc.x)) * step(0.7, sc.z);
    c = vec3(0.82) * (0.9 + 0.1 * br) * (1.0 + scratch * 0.15);
    h = 0.0003 * br; r = 0.3 + 0.14 * br + scratch * 0.1; o = 1.0;
  } else if (L == 14) { // garage door / shutter panels (tintable): 4 rows of raised panels
    vec2 p = vec2(uv.x * 4.0, uv.y * 4.0), f = fract(p);
    float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
    float panel = smoothstep(0.08, 0.14, e), groove = 1.0 - smoothstep(0.0, 0.025, abs(f.y - 1.0 + 0.0) ) ;
    float rowseam = 1.0 - smoothstep(0.004, 0.012, min(f.y, 1.0 - f.y));
    float gr = vn(vec2(uv.x * 30.0, uv.y * 300.0), vec2(30.0, 300.0));
    c = vec3(0.95) * (0.96 + 0.04 * gr) * (1.0 - rowseam * 0.35);
    h = 0.006 * panel - 0.004 * rowseam + 0.0003 * gr + groove * 0.0; r = 0.45; o = (0.8 + 0.2 * panel) * (1.0 - rowseam * 0.5);
  } else if (L == 15) { // road paint, worn
    float n = fbm(uv, vec2(8.0), 5), n2 = vn(uv * 200.0, vec2(200.0));
    float wear = smoothstep(0.45, 0.75, n * 0.8 + n2 * 0.3);
    c = mix(vec3(0.85), vec3(0.32), wear) * (0.92 + 0.08 * n2);
    h = 0.0005 * (1.0 - wear); r = mix(0.55, 0.85, wear); o = 1.0;
  } else if (L == 16) { // gloss paint
    float op = vn(uv * 90.0, vec2(90.0)) * 0.5 + vn(uv * 25.0, vec2(25.0)) * 0.5;
    c = vec3(0.92); h = 0.00015 * op; r = 0.28 + 0.06 * op; o = 1.0;
  } else if (L == 17) { // trim paint (brush grain)
    float gr = vn(vec2(uv.x * 4.0, uv.y * 200.0), vec2(4.0, 200.0)) * 0.6 + vn(vec2(uv.x * 200.0, uv.y * 8.0), vec2(200.0, 8.0)) * 0.4;
    c = vec3(0.95) * (0.97 + 0.03 * gr); h = 0.0003 * gr; r = 0.48 + 0.06 * gr; o = 1.0;
  } else if (L == 18) { // plastic
    float n = vn(uv * 220.0, vec2(220.0)), n2 = fbm(uv, vec2(6.0), 3);
    c = vec3(0.9) * (0.96 + 0.04 * n2); h = 0.0002 * n; r = 0.42 + 0.06 * n; o = 1.0;
  } else if (L == 19) { // rusty iron
    float n = fbm(uv, vec2(5.0), 5), n2 = vn(uv * 140.0, vec2(140.0));
    float rust = smoothstep(0.42, 0.68, n + 0.15 * n2);
    c = mix(sr(vec3(0.24, 0.25, 0.27)), sr(mix(vec3(0.45, 0.22, 0.10), vec3(0.62, 0.36, 0.17), n2)), rust);
    h = 0.002 * rust + 0.0008 * n2; r = mix(0.5, 0.9, rust); o = 1.0;
  } else { // plain matte
    float n = vn(uv * 64.0, vec2(64.0)); c = vec3(0.92 + 0.04 * n); h = 0.0001 * n; r = 0.85; o = 1.0;
  }
}
void main() {
  vec2 uv = vUv; vec3 c; float h, r, o;
  surf(uLayer, uv, c, h, r, o);
  if (uPass == 0) { gl_FragColor = vec4(c, o); return; }
  float e = uE; vec3 c2; float hx, hy, r2, o2;
  surf(uLayer, uv + vec2(e, 0.0), c2, hx, r2, o2);
  surf(uLayer, uv + vec2(0.0, e), c2, hy, r2, o2);
  vec2 sl = vec2(hx - h, hy - h) / (e * uS);
  vec3 n = normalize(vec3(-sl, 1.0));
  gl_FragColor = vec4(n.xy * 0.5 + 0.5, r, sat(h * 20.0 + 0.5));
}`;
const QUAD_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

function fsTriangle() {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  g.setAttribute('uv', new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  return g;
}

export function bakeMaterials(renderer, TEX = 512) {
  const opt = (srgb) => ({ format: RGBAFormat, type: UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, colorSpace: srgb ? SRGBColorSpace : '' });
  const alb = new WebGLArrayRenderTarget(TEX, TEX, NL, opt(true));
  const nrm = new WebGLArrayRenderTarget(TEX, TEX, NL, opt(false));
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  for (const t of [alb.texture, nrm.texture]) { t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = aniso; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; }
  alb.texture.colorSpace = SRGBColorSpace;
  const mat = new ShaderMaterial({ vertexShader: QUAD_V, fragmentShader: BAKE_F, uniforms: { uLayer: { value: 0 }, uPass: { value: 0 }, uS: { value: 1 }, uE: { value: 1 / TEX } }, depthTest: false, depthWrite: false });
  const scene = new Scene(); const cam = new OrthographicCamera();
  const quad = new Mesh(fsTriangle(), mat); quad.frustumCulled = false; scene.add(quad);
  const prev = renderer.getRenderTarget();
  // mipmaps are generated once per array, after its last layer is drawn
  for (let l = 0; l < NL; l++) {
    alb.texture.generateMipmaps = nrm.texture.generateMipmaps = l === NL - 1;
    mat.uniforms.uLayer.value = l; mat.uniforms.uS.value = SCALE[l];
    mat.uniforms.uPass.value = 0; renderer.setRenderTarget(alb, l); renderer.render(scene, cam);
    mat.uniforms.uPass.value = 1; renderer.setRenderTarget(nrm, l); renderer.render(scene, cam);
  }
  renderer.setRenderTarget(prev);
  mat.dispose();
  U.alb.value = alb.texture; U.nrm.value = nrm.texture;
}

// ------------------------------------------------------------------ ground AO + lawn mask map (RG8, 0.25 m texels)
export function makeGroundMap(minX, minZ, maxX, maxZ, draw, res = 0.25) {
  const W = Math.ceil((maxX - minX) / res), H = Math.ceil((maxZ - minZ) / res);
  const occ = new Float32Array(W * H), lawn = new Float32Array(W * H);
  const api = {
    W, H, res, minX, minZ,
    rect(x0, z0, x1, z1, v = 1, buf = occ) {
      const i0 = Math.max(0, Math.floor((x0 - minX) / res)), i1 = Math.min(W - 1, Math.ceil((x1 - minX) / res));
      const j0 = Math.max(0, Math.floor((z0 - minZ) / res)), j1 = Math.min(H - 1, Math.ceil((z1 - minZ) / res));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) buf[j * W + i] = Math.max(buf[j * W + i], v);
    },
    disc(x, z, r, v = 1, buf = occ) {
      const i0 = Math.max(0, Math.floor((x - r - minX) / res)), i1 = Math.min(W - 1, Math.ceil((x + r - minX) / res));
      const j0 = Math.max(0, Math.floor((z - r - minZ) / res)), j1 = Math.min(H - 1, Math.ceil((z + r - minZ) / res));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = minX + (i + 0.5) * res - x, dz = minZ + (j + 0.5) * res - z;
        if (dx * dx + dz * dz <= r * r) buf[j * W + i] = Math.max(buf[j * W + i], v);
      }
    },
    lawnAt(fn) { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) lawn[j * W + i] = fn(minX + (i + 0.5) * res, minZ + (j + 0.5) * res); },
    // stamp-based lawn mask (fast): fill, then clear rectangles / rings
    lawnFill(v) { lawn.fill(v); },
    lawnClear(x0, z0, x1, z1) {
      const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - minX) / res)), i1 = Math.min(W - 1, Math.ceil((Math.max(x0, x1) - minX) / res));
      const j0 = Math.max(0, Math.floor((Math.min(z0, z1) - minZ) / res)), j1 = Math.min(H - 1, Math.ceil((Math.max(z0, z1) - minZ) / res));
      for (let j = j0; j <= j1; j++) lawn.fill(0, j * W + i0, j * W + i1 + 1);
    },
    lawnRing(x, z, r0, r1) {
      const i0 = Math.max(0, Math.floor((x - r1 - minX) / res)), i1 = Math.min(W - 1, Math.ceil((x + r1 - minX) / res));
      const j0 = Math.max(0, Math.floor((z - r1 - minZ) / res)), j1 = Math.min(H - 1, Math.ceil((z + r1 - minZ) / res));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(minX + (i + 0.5) * res - x, minZ + (j + 0.5) * res - z); if (d <= r1 && d >= r0) lawn[j * W + i] = 0; }
    },
    occ, lawn,
  };
  draw(api);
  // separable box blur x3 (~gaussian) of the occupancy -> soft contact occlusion
  const blur = (src, rad) => {
    const tmp = new Float32Array(W * H);
    for (let pass = 0; pass < 3; pass++) {
      for (let j = 0; j < H; j++) { let s = 0; const row = j * W; for (let i = -rad; i <= rad; i++) s += src[row + Math.min(W - 1, Math.max(0, i))]; for (let i = 0; i < W; i++) { tmp[row + i] = s / (2 * rad + 1); s += src[row + Math.min(W - 1, i + rad + 1)] - src[row + Math.max(0, i - rad)]; } }
      for (let i = 0; i < W; i++) { let s = 0; for (let j = -rad; j <= rad; j++) s += tmp[Math.min(H - 1, Math.max(0, j)) * W + i]; for (let j = 0; j < H; j++) { src[j * W + i] = s / (2 * rad + 1); s += tmp[Math.min(H - 1, j + rad + 1) * W + i] - tmp[Math.max(0, j - rad) * W + i]; } }
    }
  };
  blur(occ, Math.max(1, Math.round(0.6 / res)));
  const data = new Uint8Array(W * H * 2);
  for (let k = 0; k < W * H; k++) { data[k * 2] = Math.round(255 * (1 - Math.min(1, occ[k] * 1.15) * 0.72)); data[k * 2 + 1] = Math.round(255 * lawn[k]); }
  const tex = new DataTexture(data, W, H, RGFormat, UnsignedByteType);
  tex.magFilter = tex.minFilter = LinearFilter; tex.wrapS = tex.wrapT = ClampToEdgeWrapping; tex.needsUpdate = true;
  return { tex, min: new Vector2(minX, minZ), size: new Vector2(W * res, H * res) };
}

// ------------------------------------------------------------------ canvas helpers (soft sprites, foliage cards)
export function radialTexture(stops = [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, s] of stops) gr.addColorStop(o, s);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}
function rnd32(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// Fir branch, drawn pointing up (+v) from the bottom centre, alpha-cut. (v74) Fine
// needles along a twig and its thirty side twigs, and clumps of snow on them: these are the only thing with red in it, so the shader knows them (foliageMat).
export function firBranchTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rnd32(11), D = [];
  const twig = (x0, y0, ang, len, wid, to, sn) => {
    const cx = Math.cos(ang) * len, cy = Math.sin(ang) * len, n = len / 1.4;
    g.strokeStyle = '#4a3826'; g.lineWidth = wid; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + cx, y0 + cy); g.stroke();
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const t = i / n, a = ang + s * (0.5 + r() * 0.5), l = 45 + r() * 80, nl = (10 + r() * 7) * (1 - t * 0.3), x = x0 + cx * t, y = y0 + cy * t;
      g.strokeStyle = `rgb(${(l * 0.55 + 6) | 0},${(l + 26) | 0},${(l * 0.6 + 14) | 0})`; g.lineWidth = 1.7;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * nl, y + Math.sin(a) * nl); g.stroke();
      if (t < to && r() < 0.4 + 0.35 * Math.sin(t * 37)) D.push([x + (r() - 0.5) * sn * 2.4, y + (r() - 0.5) * sn * 2.4, sn * (0.4 + r() * 0.6)]);
    }
  };
  g.lineCap = 'round';
  for (let i = 0; i < 30; i++) { const t = 0.03 + i / 32; twig(S / 2, S * (1 - t * 0.96), -1.57 + (i % 2 ? 1 : -1) * (0.72 + r() * 0.3 - t * 0.15), S * (0.46 - 0.36 * t) * (0.75 + r() * 0.4), 4, 0.35 + r() * 0.5, 5.5); }
  twig(S / 2, S - 4, -1.57, S * 0.96, 8, 0.86, 11);
  g.fillStyle = '#fff'; for (const [x, y, q] of D) { g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}
// Broadleaf cluster: many overlapping leaves with veins and light/shade variation.
export function leafTexture(tint = [70, 130, 45], seed = 5, maple) { // maple: leaves of seven pointed fingers
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rnd32(seed);
  for (let i = 0; i < 230; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * S * 0.4, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d;
    const sz = 20 + r() * 18, rot = r() * Math.PI * 2, k = 0.55 + r() * 0.6 + (1 - d / (S * 0.4)) * -0.15;
    g.save(); g.translate(x, y); g.rotate(rot);
    g.fillStyle = `rgb(${Math.min(255, tint[0] * k) | 0},${Math.min(255, tint[1] * k) | 0},${Math.min(255, tint[2] * k) | 0})`;
    if (!__XMAS__ && maple) { g.beginPath(); for (let j = 0; j < 14; j++) { const q = (j - 6.5) * 0.23 * 1.7, l = j % 2 ? sz * 0.34 : sz * [0.55, 0.85, 1.05, 1.2, 1.05, 0.85, 0.55][j >> 1]; g.lineTo(Math.sin(q) * l, -Math.cos(q) * l); } g.closePath(); g.fill(); g.restore(); continue; }
    g.beginPath(); g.moveTo(0, -sz); g.quadraticCurveTo(sz * 0.62, -sz * 0.2, 0, sz); g.quadraticCurveTo(-sz * 0.62, -sz * 0.2, 0, -sz); g.fill();
    g.strokeStyle = `rgba(0,0,0,${0.18 + r() * 0.1})`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, -sz * 0.9); g.lineTo(0, sz * 0.9); g.stroke();
    g.restore();
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}

// ------------------------------------------------------------------ cloud shadows
// Large soft cloud shadows drift across the suburb by day; they dim only the sun's direct light.
const CLD = /* glsl */`
uniform float uCld; uniform float uCldT;
float cldN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); const vec2 K = vec2(127.1, 311.7);
  return mix(mix(fract(sin(dot(i, K)) * 43758.5453), fract(sin(dot(i + vec2(1, 0), K)) * 43758.5453), f.x), mix(fract(sin(dot(i + vec2(0, 1), K)) * 43758.5453), fract(sin(dot(i + vec2(1, 1), K)) * 43758.5453), f.x), f.y); }
float cldF(vec2 p) { vec2 q = p + uCldT * vec2(1.4, 0.5); float c = cldN(q * 0.021) * 0.65 + cldN(q * 0.057 + 7.0) * 0.35; return 1.0 - 0.62 * smoothstep(0.5, 0.68, c) * uCld; }`;
// (v51: a pattern that allows the spaces, as the build squeezes three.js's chunks; the plain text had stopped matching)
ShaderChunk.normal_fragment_begin = ShaderChunk.normal_fragment_begin.replace(/normalize\( *vNormal *\)/, 'normalize(vNormal + 1e-6)'); // (v68: never without a direction)
const LIGHTS_CLD = ShaderChunk.lights_fragment_begin.replace(/getDirectionalLightInfo\( *directionalLight, *directLight *\);/, '$&\ndirectLight.color *= wCloud;');
// per fragment (large world triangles): needs the world position varying vWP
export function cloudFrag(sh) {
  sh.uniforms.uCld = U.cloud; sh.uniforms.uCldT = U.time;
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + CLD)
    .replace('#include <lights_fragment_begin>', 'float wCloud = cldF(vWP.xz);\n' + LIGHTS_CLD);
}
// per vertex (small triangles: grass, leaves, characters); wpos is a vec3 world position expression in the vertex shader
export function cloudVert(sh, wpos) {
  sh.uniforms.uCld = U.cloud; sh.uniforms.uCldT = U.time;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + CLD + '\nvarying float vCld;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvCld = cldF((' + wpos + ').xz);');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCld;')
    .replace('#include <lights_fragment_begin>', 'float wCloud = vCld;\n' + LIGHTS_CLD);
}

// ------------------------------------------------------------------ materials
const WORLD_V = /* glsl */`
vec4 wq = vec4(transformed, 1.0);
vec3 wn = objectNormal;
#ifdef USE_INSTANCING
wq = instanceMatrix * wq; wn = mat3(instanceMatrix) * wn;
#endif
wq = modelMatrix * wq;
vWP = wq.xyz; vWN = normalize(mat3(modelMatrix) * wn); vMat = aMat; vTint = aTint;`;

const WORLD_FP = /* glsl */`
uniform highp sampler2DArray uAlb; uniform highp sampler2DArray uNrm; uniform sampler2D uGAO; uniform vec2 uGAOmin; uniform vec2 uGAOsize;
uniform float uScale[${NL}]; uniform float uNStr[${NL}]; uniform float uMet[${NL}]; uniform vec3 uTint1; uniform vec3 uTint2; uniform vec3 uTint3; uniform float uCAO; uniform float uWetN; uniform float uRain; uniform float uTime; uniform float uCaus; uniform sampler2D uRip; uniform vec4 uRipP;${__XMAS__ ? ' uniform sampler2D uSnowM; uniform vec4 uSnowB; uniform vec4 uSnowP;' : ''}
varying float vMat; varying float vTint; varying vec3 vWP; varying vec3 vWN;${__XMAS__ ? `
const vec2 GRT[6] = vec2[6](${GRATES.slice(0, 6).map((g) => `vec2(${g.x.toFixed(1)}, ${g.z.toFixed(1)})`).join(', ')});` : ''}
float wh1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wn1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh1(i), wh1(i + vec2(1, 0)), f.x), mix(wh1(i + vec2(0, 1)), wh1(i + vec2(1, 1)), f.x), f.y); }`;

const WORLD_F = /* glsl */`
int li = int(vMat + 0.5);
vec3 an = abs(vWN);
vec2 wuv; vec3 tT, tB, tN;
if (li == 6 && an.y < 0.985) {
  vec2 d = normalize(vWN.xz); float sl = length(vWN.xz);
  wuv = vec2(dot(vWP.xz, vec2(-d.y, d.x)), dot(vWP.xz, d) / max(an.y, 0.35));
  tT = vec3(-d.y, 0.0, d.x); tB = normalize(vec3(d.x * an.y, -sl, d.y * an.y)); tN = normalize(vWN);
} else if (an.y > max(an.x, an.z)) { wuv = vWP.xz; tT = vec3(1.0, 0.0, 0.0); tB = vec3(0.0, 0.0, 1.0); tN = vec3(0.0, sign(vWN.y), 0.0); }
else if (an.x > an.z) { float s = sign(vWN.x); wuv = vec2(vWP.z * s, -vWP.y); tT = vec3(0.0, 0.0, s); tB = vec3(0.0, -1.0, 0.0); tN = vec3(s, 0.0, 0.0); }
else { float s = sign(vWN.z); wuv = vec2(-vWP.x * s, -vWP.y); tT = vec3(-s, 0.0, 0.0); tB = vec3(0.0, -1.0, 0.0); tN = vec3(0.0, 0.0, s); }
vec3 tc = vec3(wuv / uScale[li], float(li));
vec4 wA = texture(uAlb, tc);
vec4 wNr = texture(uNrm, tc);
diffuseColor.rgb *= wA.rgb;
if (vTint > 0.5) diffuseColor.rgb *= vTint > 2.5 ? uTint3 : vTint > 1.5 ? uTint2 : uTint1;
float wStain = 0.0;
if (an.y > 0.7) {
  float m1 = wn1(vWP.xz * 0.085), m2 = wn1(vWP.xz * 0.29 + 17.0), mv = m1 * 0.65 + m2 * 0.35;
  if (li == 1 || li == 2 || li == 4 || li == 9 || li == 10) diffuseColor.rgb *= mix(0.82, 1.1, mv);
  else if (li == 3) {
    diffuseColor.rgb *= mix(vec3(1.12, 1.02, 0.78), vec3(0.86, 0.97, 1.0), smoothstep(0.3, 0.7, mv));
    // mowing stripes on the lawns in town
    if (abs(vWP.x) < 100.0 && abs(vWP.z) < 72.0) diffuseColor.rgb *= 0.93 + 0.12 * smoothstep(-0.2, 0.2, sin(vWP.x * 2.4166));
  }
  if (li == 1) {
    wStain = smoothstep(0.64, 0.73, wn1(vWP.xz * 0.5 + 3.1) * 0.6 + wn1(vWP.xz * 1.9 + 9.0) * 0.4); diffuseColor.rgb *= 1.0 - 0.3 * wStain;
    vec2 pc = floor(vWP.xz / 7.0), pf = abs(fract(vWP.xz / 7.0) - 0.5) * 7.0;
    float pch = step(0.84, wh1(pc + 3.3)) * step(max(pf.x - 1.2 - wh1(pc) * 1.4, pf.y - 1.0 - wh1(pc + 1.0) * 1.8), 0.0);
    diffuseColor.rgb *= 1.0 - 0.32 * pch;
    float tq = abs(wn1(vWP.xz * 0.23) * 0.7 + wn1(vWP.xz * 0.61 + 4.0) * 0.3 - 0.5);
    float tar = (1.0 - smoothstep(0.006, 0.016, tq)) * smoothstep(0.52, 0.62, wn1(vWP.xz * 0.06 + 11.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.012, 0.014), tar * 0.85);
    wStain = max(wStain, max(pch * 0.5, tar));
  }
}
// weathering, in world space so it never repeats: crevices hold dirt; walls get splash-back grime and moss along
// their base, rain streaks below sills and eaves and a slow fade; roofs grow moss and dark algae streaks downslope
diffuseColor.rgb *= 1.0 - 0.16 * (1.0 - smoothstep(0.3, 0.48, wNr.a));
#ifndef CHAR
if (an.y < 0.6) {
  vec2 hz = vec2(dot(vWP.xz, vec2(-tN.z, tN.x)), vWP.y);
  float gn = wn1(hz * vec2(1.7, 0.9)) * 0.6 + wn1(hz * 6.0) * 0.4;
  float wD = (1.0 - smoothstep(0.06, 0.45 + 0.4 * gn, vWP.y)) * step(-0.05, vWP.y);
  float st = smoothstep(0.6, 0.84, wn1(vec2(hz.x * 5.0, hz.y * 0.32)) * 0.7 + wn1(vec2(hz.x * 17.0, hz.y * 0.9)) * 0.3) * smoothstep(0.5, 1.4, vWP.y);
  float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  diffuseColor.rgb = mix(diffuseColor.rgb, lum * mix(vec3(0.8, 0.72, 0.58), vec3(0.42, 0.55, 0.24), smoothstep(0.55, 0.8, gn) * 0.6), wD * 0.5) * (1.0 - 0.32 * wD) * (1.0 - 0.13 * st);
  diffuseColor.rgb *= 0.94 + 0.11 * wn1(hz * 0.35 + 5.0);
} else if (li == 6) {
  float mo = smoothstep(0.66, 0.84, wn1(vWP.xz * 0.9 + 3.0) * 0.55 + wn1(vWP.xz * 3.1) * 0.25 + (0.5 - wA.a) * 0.6 + 0.2);
  float al = smoothstep(0.56, 0.86, wn1(vec2(wuv.x * 3.0, wuv.y * 0.22)) * 0.75 + wn1(vec2(wuv.x * 9.0, wuv.y * 0.6)) * 0.25);
  diffuseColor.rgb *= 1.0 - 0.32 * al;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.1, 0.03) * (0.8 + 0.5 * wA.a), mo * 0.7);
}
#endif
float wOcc = wA.a;
{
  vec2 gq = (vWP.xz - uGAOmin) / uGAOsize;
  float g = texture(uGAO, gq).r;
  float low = 1.0 - smoothstep(0.0, 0.9, vWP.y);
  wOcc *= mix(1.0, g, low * uCAO);
  float vert = 1.0 - smoothstep(0.4, 0.8, an.y);
  wOcc *= mix(1.0, mix(0.55, 1.0, smoothstep(0.0, 0.7, vWP.y)), vert * uCAO * 0.6);
}`;

// See-through hole, for houses, their windows and lamps, trees and the sewer walls. Pixels round the line from the
// camera to Purr are dropped in a fine speckle: fully open within r0 of that line, fraying out by r1 (metres). Nothing
// below 0.3 m is cut (porch floors, steps, the sewer walkways). Modes:
//   0 trees and the sewer walls: only what stands nearer the camera than Purr (in plan), so a tree or wall behind him
//     stays whole. The hole is a tube of fixed width (RT0..RT1), so a tree right in front of the camera is cleared as
//     widely as one next to Purr;
//   1 a house whose walls or roof hide Purr: cut right through, so no part of its inside (the empty shell, the tops
//     of its wall blocks) ever shows; the hole looks straight down to Purr and the ground round him;
//   2 a house whose porch roof hides Purr (High and Top cameras): only the porch roof in front of him, and a small
//     window (as -1) in its posts;
//  -1 (v52) fences, porch and yard things: a small window (RS0..RS1) in the part that really covers him.
// Houses use a cone (R0..R1 measured at Purr's distance), so every depth along one pixel gets the same answer.
// Pixels are drawn or dropped (no blending), so depth, ambient occlusion and shadows stay right. Per house and for the
// sewers, uCutOn (0..1, eased) and uCutMode are set from the CPU (game.js updateHoles); trees are always on, mode 0.
// U.fadeTgt = U.fadeCam turns it all off (title screen, cinematics).
// (v71) A porch's railing is solid, so it is never cut, nor is the foot of its posts: cut.rail says where it runs (z).
const R0 = '1.70', R1 = '3.40', RT0 = '1.50', RT1 = '3.20', RS0 = '0.60', RS1 = '1.05';
const SEE_P = /* glsl */`
uniform vec3 uFadeCam; uniform vec3 uFadeTgt;
void seeThrough(vec3 wp, float on, float mode) {
  vec3 ab = uFadeTgt - uFadeCam; float L = length(ab);
  if (on < 0.004 || L < 1.0 || wp.y < 0.3) return;
  float hd = dot(wp.xz - uFadeTgt.xz, normalize(ab.xz));
  if (abs(mode - 1.0) > 0.5 && hd > -0.3) return;
  vec3 dir = ab / L, cf = wp - uFadeCam; float pr = dot(cf, dir);
  if (pr < 0.3) return;
  float rr = length(cf - dir * pr), r0 = ${RT0}, r1 = ${RT1};
  if (mode < -0.5 || (mode > 1.5 && wp.y < 2.4)) { r0 = ${RS0}; r1 = ${RS1}; }
  else if (mode > 0.5) { rr *= L / pr; r0 = ${R0}; r1 = ${R1}; }
  if (rr < r1 && (1.0 - smoothstep(r0, r1, rr)) * on > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
}`;
// cut: the { on, mode } uniforms of one house; none = always on, mode 0 (trees) or the one given
export function addSeeThrough(sh, wp, cut, mode = '0.0') {
  sh.uniforms.uFadeCam = U.fadeCam; sh.uniforms.uFadeTgt = U.fadeTgt;
  if (cut) { sh.uniforms.uCutOn = cut.on; sh.uniforms.uCutMode = cut.mode; sh.uniforms.uRail = cut.rail || { value: 1e4 }; }
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SEE_P + (cut ? '\nuniform float uCutOn; uniform float uCutMode; uniform float uRail;' : ''))
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${cut ? `if (abs(${wp}.z - uRail) > 0.2 || ${wp}.y > 1.05) ` : ''}seeThrough(${wp}, ${cut ? 'uCutOn, uCutMode' : '1.0, ' + mode});`);
}
// the same for a material that has no world position of its own (mode 0: as the trees, -1: the small window)
export function addHole(sh, mode = '-1.0') {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPd;').replace('#include <project_vertex>', `#include <project_vertex>
    { vec4 w = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      w = instanceMatrix * w;
    #endif
      vWPd = (modelMatrix * w).xyz; }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPd;');
  addSeeThrough(sh, 'vWPd', null, mode);
}
export const nearHole = (m) => { m.onBeforeCompile = (sh) => addHole(sh); return m; };
// a lamp glow that joins its house's hole
export function cutGlowMat(cut) {
  const m = glowMat();
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPc;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPc = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPc;');
    addSeeThrough(sh, 'vWPc', cut);
  };
  m.customProgramCacheKey = () => 'glowC';
  return m;
}

// Christmas edition (v35, in a blizzard): on the roads the fresh snow that has fallen since a plough last came by
// (winter.js), pressed grey and broken in the wheel tracks of the lanes; snow streaming across the ground with the
// wind; and snow driven onto every face turned to the wind (from the west-north-west), which stays a while after.
// Christmas edition (v27, frozen v31): snow lies on everything that faces up (lawns, roofs, fence and wall tops, steps),
// the roads are plowed and dry with patches of packed snow, sidewalks and paths half shovelled, and here and there a
// frozen puddle: pale, glossy ice, frosted in places, with a white rim. Never wet (the night dew is off in this edition,
// render.js). A glint now and then. Not in the sewers (v58: uSnowP.w; it lay on the arches of the gates).
// (v47) The warm air out of the sewer grates melts the snow round each one (road, gutter, curb and sidewalk): bare wet
// ground (darker, glossy, no ice) about 1.3 to 2.2 m round, its edge ragged like melting snow (wm 0 there, 1 beyond).
// (v48) Not on the plough's bank, which piles up over a grate and melts away (winter.js): it shows wet, glossy, greyer
// slush in patches near a grate (wt 1 within 1.6 m, 0 from 3.4 m).
// (v57) Not inside the cars either (vTint -1: GB.dry): their seats and dashboards lay under snow.
const GZ = __XMAS__ ? GRATES.slice(0, 6).map((g) => Math.abs(g.z)) : null; // (the six in the streets; v58: the one in the greenbelt by itself)
const SNOW_F = __XMAS__ ? /* glsl */`
float sn = 0.0;
#ifndef WET
if (vTint > -0.5 && uSnowP.w < 0.5) { float up = smoothstep(0.32, 0.78, normalize(vWN).y), sv = wn1(vWP.xz * 0.8) * 0.6 + wn1(vWP.xz * 3.1 + 5.0) * 0.4, lo = step(vWP.y, 0.4), wm = 1.0, g2 = 1e4;
#ifdef BANK
  if (abs(vWP.z) > ${(Math.min(...GZ) - 4).toFixed(1)} && abs(vWP.z) < ${(Math.max(...GZ) + 4).toFixed(1)})
#else
  if (vWP.y < 0.4 && abs(vWP.z) > ${(Math.min(...GZ) - 3).toFixed(1)} && abs(vWP.z) < ${(Math.max(...GZ) + 3).toFixed(1)})
#endif
  for (int i = 0; i < 6; i++) { vec2 gd = vWP.xz - GRT[i]; g2 = min(g2, dot(gd, gd)); }
  { vec2 gd = vWP.xz - vec2(${GRATES[6].x}, ${GRATES[6].z}); g2 = min(g2, dot(gd, gd) + step(0.4, vWP.y) * 99.0); }
#ifndef BANK
  wm = smoothstep(1.45, 1.85, sqrt(g2) + (sv - 0.5) * 0.7);
#endif
  float cov = li == 1 ? 0.34 : (li == 2 || li == 9 || li == 10) ? 0.58 + 0.42 * uSnowP.z * lo : 1.0;
#ifdef BANK
  cov = 1.0;
#endif
  sn = up * (cov > 0.99 ? 0.93 + 0.07 * sv : smoothstep(1.0 - cov - 0.06, 1.0 - cov + 0.06, sv));
  if (li == 1) {
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.52, 0.55), 0.14);
    float dp = max(uSnowP.x - textureLod(uSnowM, (vWP.xz - uSnowB.xy) * uSnowB.zw, 0.0).r, 0.0) * lo, az = abs(vWP.z), tr = 0.0;
    if (az > 28.0 && az < 40.0) tr = smoothstep(0.42, 0.18, abs(min(abs(az - 31.8), abs(az - 36.2)) - 0.89));
    else if (vWP.x > 76.0 && vWP.x < 88.0) tr = smoothstep(0.42, 0.18, abs(min(abs(vWP.x - 79.8), abs(vWP.x - 84.2)) - 0.89));
    float fr = smoothstep(0.02, 0.14, dp + (sv - 0.5) * 0.08) * up * wm;
    tr *= fr * (0.7 + 0.3 * wn1(vWP.xz * vec2(0.7, 2.1)));
    sn = max(sn * (1.0 - tr), fr * (1.0 - 0.85 * tr));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.135, 0.15), tr * 0.8);
  }
  if ((li == 1 || li == 2 || li == 10) && vWP.y < 0.4) {
    float ic = smoothstep(0.665, 0.7, wn1(vWP.xz * 0.27) * 0.65 + wn1(vWP.xz * 1.1) * 0.35) * (1.0 - sn) * up * wm;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.56, 0.64) + (smoothstep(0.5, 0.85, wn1(vWP.xz * 6.0) * 0.6 + wn1(vWP.xz * 17.0) * 0.4) * 0.5 + ic * (1.0 - ic) * 2.0) * 0.4, ic * 0.85);
    roughnessFactor = mix(roughnessFactor, 0.13, ic); wPud = ic * 0.9; }
  if (li == 3) diffuseColor.rgb = mix(vec3(0.62, 0.47, 0.3) * (diffuseColor.r + diffuseColor.g), diffuseColor.rgb, wm);
  sn *= wm; diffuseColor.rgb *= mix(0.62, 1.0, wm); roughnessFactor = mix(0.28, roughnessFactor, wm);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.88, 0.95) * (0.94 + 0.06 * sv) + step(0.992, wh1(floor(vWP.xz * 55.0))) * 0.8, sn);
  roughnessFactor = mix(roughnessFactor, 0.7, sn);
#ifdef BANK
  float wt = 1.0 - smoothstep(1.6, 3.4, sqrt(g2));
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.6, 0.64, 0.7) - 0.22 * smoothstep(0.42, 0.72, sv), wt); roughnessFactor = mix(roughnessFactor, 0.26, wt);
#endif
  vec2 wd = vec2(0.94, 0.34);
  float dr = smoothstep(0.5, 0.95, wn1(vec2(dot(vWP.xz, wd) * 0.45 - uTime * 3.2, dot(vWP.xz, vec2(-wd.y, wd.x)) * 2.6))) * smoothstep(0.35, 0.7, wn1(vWP.xz * 0.12 - wd * uTime * 0.9));
  float ws = (1.0 - up) * smoothstep(0.2, 0.7, dot(normalize(vWN.xz + 1e-4), -wd)) * smoothstep(0.5, 0.8, wn1(vWP.xz * 4.7 + vWP.y * 5.3) * 0.7 + wn1(vWP.xz * 13.0 - vWP.y * 11.0) * 0.3) * min(1.0, uSnowP.x * 2.0) * float(li != 16);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.97), max(dr * up * step(vWP.y, 1.2) * 0.5 * uSnowP.y, ws * 0.6) * wm); }
#endif
` : '';
export function worldMat(o = {}) {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, ...(o.mat || {}) });
  const t1 = { value: new Color(o.tint1 ?? 0xffffff) }, t2 = { value: new Color(o.tint2 ?? 0xffffff) }, t3 = { value: new Color(o.tint3 ?? 0xffffff) }, cao = { value: o.cao ?? 1 };
  m.userData.tint1 = t1.value; m.userData.tint2 = t2.value; m.userData.tint3 = t3.value;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uAlb: U.alb, uNrm: U.nrm, uGAO: U.gao, uGAOmin: U.gaoMin, uGAOsize: U.gaoSize, uScale: { value: SCALE }, uNStr: { value: NSTR }, uMet: { value: METAL }, uTint1: t1, uTint2: t2, uTint3: t3, uCAO: cao, uTime: U.time, uWetN: U.wetN, uRain: U.rain, uCaus: U.caus, uRip: U.rip, uRipP: U.ripP });
    if (__XMAS__) Object.assign(sh.uniforms, XU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aMat; attribute float aTint; varying float vMat; varying float vTint; varying vec3 vWP; varying vec3 vWN; uniform float uTime;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + WORLD_V);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + WORLD_FP)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + WORLD_F)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * wNr.b * (1.0 - 0.5 * wStain) * (0.88 + 0.24 * wn1(vWP.xz * 1.7 + vWP.y * 2.3)); float wPud = 0.0;${__XMAS__ ? SNOW_F : ''}
${__XMAS__ ? '' : `      #ifndef WET
      if (uWetN > 0.0 && an.y > 0.75 && vWP.y < 0.4 && (li == 1 || li == 2 || li == 10)) {
        float pn = wn1(vWP.xz * 0.3) * 0.65 + wn1(vWP.xz * 1.1) * 0.35;
        wPud = smoothstep(0.56 - 0.12 * uRain, 0.68 - 0.12 * uRain, pn + (0.5 - wNr.a) * 0.35) * uWetN;
        roughnessFactor = mix(roughnessFactor, mix(roughnessFactor * 0.62, 0.12, wPud), uWetN);
        diffuseColor.rgb *= mix(1.0, mix(0.82, 0.5, wPud), uWetN);
      }
      #endif`}
      #ifdef WET
      { float flr = smoothstep(0.75, 0.95, an.y) * (1.0 - smoothstep(0.25, 0.6, vWP.y));
        float pn = wn1(vWP.xz * 0.32) * 0.65 + wn1(vWP.xz * 1.1) * 0.35;
        wPud = smoothstep(0.52, 0.64, pn + (0.5 - wNr.a) * 0.35) * flr;
        roughnessFactor = mix(roughnessFactor * 0.55, 0.1, wPud);
        diffuseColor.rgb *= mix(0.62, 0.38, wPud); }
      #endif`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = max(metalness, uMet[li]);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 tn = (wNr.rg * 2.0 - 1.0) * uNStr[li]; vec3 wnN = normalize(tT * tn.x + tB * tn.y + tN * sqrt(max(0.0, 1.0 - dot(tn, tn))));
        vec3 base = normalize(vWN); wnN = normalize(base + (wnN - tN)); wnN = normalize(mix(wnN, base, wPud${__XMAS__ ? ' + sn * 0.75' : ''}));
${__XMAS__ ? '' : `        #ifndef WET
        if (uRain > 0.0 && wPud > 0.05) { // raindrop rings spreading across the puddles
          vec2 rq = vWP.xz * 1.8, ri = floor(rq), rf = fract(rq), rg = vec2(0.0);
          for (int k = 0; k < 2; k++) {
            float h = wh1(ri + float(k) * 7.0), t = fract(uTime * 1.25 + h);
            vec2 d = rf - (0.25 + 0.5 * vec2(h, fract(h * 13.0)));
            float r = length(d), w = r - t * 0.5;
            rg += d / (r + 1e-3) * cos(w * 60.0) * exp(-w * w * 260.0) * (1.0 - t) * 0.6;
          }
          wnN = normalize(wnN + vec3(rg.x, 0.0, rg.y) * wPud * uRain);
        }
        #endif`}
        if (uRipP.w > 0.0 && wPud > 0.05) { // ripples from feet splashing through the puddle
          vec2 rq = (vWP.xz - uRipP.xy) / uRipP.z;
          if (rq.x > 0.01 && rq.y > 0.01 && rq.x < 0.99 && rq.y < 0.99) {
            float r0 = texture2D(uRip, rq).r, rx = texture2D(uRip, rq + vec2(1.0 / 128.0, 0.0)).r, rz = texture2D(uRip, rq + vec2(0.0, 1.0 / 128.0)).r;
            wnN = normalize(wnN + vec3(r0 - rx, 0.0, r0 - rz) * uRipP.w * wPud * smoothstep(0.01, 0.1, min(min(rq.x, rq.y), min(1.0 - rq.x, 1.0 - rq.y))));
          }
        }
        normal = normalize(mat3(viewMatrix) * wnN); }`)
      .replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(800.0));\n#include <opaque_fragment>')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #ifdef WET
      if (uCaus > 0.0 && an.y < 0.5 && vWP.y > -0.31 && vWP.y < 0.1) {
        // light thrown up by the moving water: wavering bright lines on the canal walls just above the waterline
        vec2 cp = vec2(vWP.x + vWP.z, vWP.y * 3.0) * 2.6;
        float c1 = wn1(cp + vec2(uTime * 0.9, uTime * 0.35)), c2 = wn1(cp * 1.37 - vec2(uTime * 0.6, -uTime * 0.45));
        float band = smoothstep(-0.31, -0.25, vWP.y) * (1.0 - smoothstep(-0.18, 0.1, vWP.y));
        totalEmissiveRadiance += vec3(0.09, 0.26, 0.16) * pow(1.0 - abs(c1 - c2), 6.0) * band * uCaus;
      }
      #endif`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      reflectedLight.indirectDiffuse *= wOcc; reflectedLight.indirectSpecular *= mix(1.0, wOcc, 0.8); reflectedLight.directDiffuse *= mix(1.0, wA.a, 0.55);`);
    cloudFrag(sh);
    if (o.cut) addSeeThrough(sh, 'vWP', o.cut.on ? o.cut : null, o.cut === 'near' ? '-1.0' : '0.0'); // (true: as the trees)
  };
  if (o.wet) m.defines = { WET: '' };
  if (o.char) m.defines = { CHAR: '' };
  m.customProgramCacheKey = () => (o.wet ? 'world4w' : o.char ? 'world4c' : o.cut ? 'world4' + (o.cut.on ? 'h' : o.cut) : 'world4');
  return m;
}

// Characters / props: PBR with a soft rim for readability; `anim: 'rat'` animates legs and tail in the vertex shader.
const RAT_V = /* glsl */`
{
  #ifdef USE_INSTANCING
  vec3 fw = normalize(vec3(instanceMatrix[2].x, 0.0, instanceMatrix[2].z) + 1e-5);
  float ph = dot(instanceMatrix[3].xyz, fw) * 11.0 / max(length(instanceMatrix[0].xyz), 0.2);
  #else
  float ph = uTime * 6.0;
  #endif
  float leg = step(position.y, 0.085) * step(0.035, abs(position.x)) * step(-0.2, position.z) * step(position.z, 0.2);
  float side = sign(position.x) * sign(position.z + 0.0001);
  transformed.z += leg * sin(ph + side * 1.5708) * 0.045;
  transformed.y += leg * max(0.0, cos(ph + side * 1.5708)) * 0.025;
  float tl = (1.0 - smoothstep(-0.62, -0.2, position.z)) * step(position.y, 0.2);
  transformed.x += tl * sin(uTime * 7.0 + position.z * 9.0 + ph * 0.5) * (-position.z - 0.18) * 0.35;
}`;
export function charMat(o = {}) {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? 0.62, metalness: 0, ...(o.mat || {}) });
  const rim = { value: new Color(o.rim ?? 0xbfe9ff) }, rimK = { value: o.rimK ?? 0.18 };
  m.userData.rim = rim; m.userData.rimK = rimK;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = rim; sh.uniforms.uRimK = rimK; sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;');
    if (o.anim === 'rat') sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + RAT_V);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform float uRimK;')
      .replace('#include <opaque_fragment>', 'outgoingLight += uRim * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) * uRimK;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => `charP${o.anim || ''}`;
  return m;
}

// Emissive glow: colour values above 1 feed the bloom pass.
// Christmas edition: snow on the parts of a mesh that face up (k: how much), for materials outside worldMat.
export const SNOW_UP = (k, lo = 0.45) => `{ float su = smoothstep(${lo}, 0.95, dot(normal * faceDirection, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz))) * ${k}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.88, 0.95), su); }`;
export const hdr = (hex, k = 1) => new Color(hex).multiplyScalar(k);
export const glowMat = (o = {}) => new MeshBasicMaterial({ vertexColors: true, ...o });
export const fxMat = (o = {}) => new MeshBasicMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, ...o });

// Flowing toxic water (sewer canals).
export function waterMat() {
  const m = new MeshStandardMaterial({ color: 0x061109, roughness: 0.07, metalness: 0.0, vertexColors: true });
  const uGlow = { value: 1 };
  m.uniforms = { uGlow }; // animated by the game loop
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time; sh.uniforms.uGlow = uGlow; sh.uniforms.uRip = U.rip; sh.uniforms.uRipP = U.ripP;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP2;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP2 = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP2; uniform float uTime; uniform float uGlow; uniform sampler2D uRip; uniform vec4 uRipP;
      float sh1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float sn1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sh1(i), sh1(i + vec2(1, 0)), f.x), mix(sh1(i + vec2(0, 1)), sh1(i + vec2(1, 1)), f.x), f.y); }
      float sH(vec2 p, float t){ return sn1(p * 1.2 + vec2(t * 0.32, t * 0.18)) * 0.55 + sn1(p * 2.9 - vec2(t * 0.45, -t * 0.38)) * 0.3 + sn1(p * 6.5 + vec2(-t * 0.8, t * 0.6)) * 0.15; }`)
      .replace('#include <color_fragment>', `
      // vertex colour carries flow data: r = across the canal (0..1), g = canal width / 8, b = flow direction
      float fc = floor(vColor.b * 4.0 + 0.5);
      vec2 fd = fc < 0.5 ? vec2(1.0, 0.0) : fc < 1.5 ? vec2(-1.0, 0.0) : fc < 2.5 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
      float wt = uTime;
      vec2 wp = vec2(dot(vWP2.xz, fd) - wt * 0.5, dot(vWP2.xz, vec2(-fd.y, fd.x))); // flow-aligned and carried downstream
      float scum = smoothstep(0.6, 0.82, sn1(wp * 0.5 + vec2(wt * 0.05, wt * 0.06)) * 0.68 + sn1(wp * 2.2 + vec2(wt * 0.1, -wt * 0.12)) * 0.32);
      float glowN = sn1(wp * 0.38 - vec2(wt * 0.03, wt * 0.045));
      float bank = min(vColor.r, 1.0 - vColor.r) * vColor.g * 8.0, fn = sn1(wp * vec2(1.4, 3.2)) * 0.6 + sn1(wp * 4.6 + 3.1) * 0.4;
      float foam = (1.0 - smoothstep(0.12, 0.62, bank + (fn - 0.5) * 0.35)) * smoothstep(0.32, 0.6, fn + 0.12);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.15, 0.05), scum * 0.85);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.36, 0.26), foam * 0.8);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.6, max(scum, foam));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float e = 0.05; float h0 = sH(wp, wt), hx = sH(wp + vec2(e, 0.0), wt), hz = sH(wp + vec2(0.0, e), wt);
        vec3 wN = normalize(vec3(-(hx - h0) / e * 0.2, 1.0, -(hz - h0) / e * 0.2));
        vec2 rq = (vWP2.xz - uRipP.xy) / uRipP.z;
        if (uRipP.w > 0.0 && rq.x > 0.01 && rq.y > 0.01 && rq.x < 0.99 && rq.y < 0.99) {
          float r0 = texture2D(uRip, rq).r, rx = texture2D(uRip, rq + vec2(1.0 / 128.0, 0.0)).r, rz = texture2D(uRip, rq + vec2(0.0, 1.0 / 128.0)).r;
          wN = normalize(wN + vec3(r0 - rx, 0.0, r0 - rz) * uRipP.w * smoothstep(0.01, 0.1, min(min(rq.x, rq.y), min(1.0 - rq.x, 1.0 - rq.y))));
        }
        normal = normalize(mat3(viewMatrix) * wN); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(0.01, 0.07, 0.028) * (0.3 + 1.2 * smoothstep(0.35, 0.9, glowN)) * uGlow * (1.0 - max(scum, foam) * 0.75) + vec3(0.04, 0.055, 0.04) * foam * uGlow;`);
  };
  m.customProgramCacheKey = () => 'sludge2';
  return m;
}

// Volumetric-looking fire / smoke billboards. Per instance colour: r = age 0..1, g = seed, b = brightness.
export function puffMat(mode) {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    // fire is premultiplied: it both glows and hides what is behind it, so stacked puffs read as a solid fireball
    blending: mode === 0 ? CustomBlending : NormalBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`varying vec2 vUv; varying vec3 vI; varying float vG;
      void main(){ vUv = uv; vI = vec3(1.0);
        #ifdef USE_INSTANCING_COLOR
        vI = instanceColor;
        #endif
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vG = w.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
    uniforms: __XMAS__ ? { uDay: { value: 0 } } : {},
    fragmentShader: /* glsl */`varying vec2 vUv; varying vec3 vI; varying float vG;${__XMAS__ ? ' uniform float uDay;' : ''}
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * n(p); p *= 2.03; a *= 0.5; } return s; }
      void main(){
        // (v52) thinning out towards the ground: a puff used to end in a hard straight line where its picture met the lawn
        vec2 q = vUv * 2.0 - 1.0; float r = length(q); float age = vI.x, gr = smoothstep(${mode === 4 ? '-0.32, 0.2' : mode === 3 ? '0.0, 1.0' : '-0.02, 0.4'}, vG);
        float nz = fbm(q * 2.4 + vI.y * 17.0 + vec2(0.0, -age * 1.8));
        ${mode === 0 ? `
        float rad = mix(0.46, 1.0, sqrt(age));
        float d = r + (nz - 0.5) * 0.62;
        float f = 1.0 - smoothstep(rad * 0.5, rad, d);
        float n2 = fbm(q * 5.0 - vI.y * 9.0 + vec2(0.0, age * 2.5));
        float heat = clamp((1.0 - age * 1.9) * (1.1 - d / rad) * 1.5 + (n2 - 0.5) * 0.8, 0.0, 1.0);
        vec3 fire = mix(vec3(0.5, 0.05, 0.008), vec3(1.0, 0.36, 0.045), smoothstep(0.06, 0.42, heat));
        fire = mix(fire, vec3(1.0, 0.74, 0.38), smoothstep(0.6, 0.98, heat));
        vec3 smoke = vec3(0.05, 0.045, 0.042) * (0.5 + 0.9 * n2);
        vec3 col = smoke + fire * heat * 2.5 * vI.z;
        float a = f * (1.0 - smoothstep(0.5, 1.0, age)) * gr;
        gl_FragColor = vec4(col * a, a * 0.94);` : `
        float rad = mix(0.55, 1.0, age);
        float f = 1.0 - smoothstep(rad * 0.35, rad, r + (nz - 0.5) * 0.7);
        vec3 col = mix(vec3(0.5, 0.26, 0.12), vec3(0.16, 0.155, 0.15), smoothstep(0.0, 0.3, age)) * vI.z * (0.7 + 0.5 * nz);
        float a = f * (1.0 - smoothstep(0.5, 1.0, age)) * 0.78;
        ${mode === 2 ? 'col = vec3(0.3, 0.32, 0.34) * (0.75 + 0.4 * nz); a = f * smoothstep(0.0, 0.2, age) * (1.0 - smoothstep(0.45, 1.0, age)) * 0.2 * vI.z;' : ''}
        ${mode === 4 ? 'col = vec3(0.22, 0.29, 0.25) * (0.75 + 0.4 * nz); a = f * smoothstep(0.0, 0.25, age) * (1.0 - smoothstep(0.4, 1.0, age)) * 0.11 * vI.z;' : ''}
        ${__XMAS__ && mode === 5 ? 'col = mix(vec3(0.3, 0.32, 0.34), vec3(0.8, 0.82, 0.86), uDay) * (0.75 + 0.4 * nz); a = f * smoothstep(0.0, 0.2, age) * (1.0 - smoothstep(0.45, 1.0, age)) * mix(0.22, 0.3, uDay) * vI.z;' : ''}
        ${mode === 3 ? 'float sw = fbm(q * 1.7 + vec2(vI.y * 9.0 + age * 0.6, -age * 0.4)); f = (1.0 - smoothstep(0.25, 0.95, r + (sw - 0.5) * 0.9)) * (1.0 - smoothstep(0.72, 1.0, r)); col = mix(vec3(0.05, 0.16, 0.03), vec3(0.32, 0.75, 0.12), sw) * (0.8 + 0.6 * nz); a = f * 0.42 * vI.z;' : ''}
        gl_FragColor = vec4(col, a * gr);`}
      }`,
  });
}

// Soft energy beam: two crossed quads along +z (unit length, unit width) with a gaussian falloff across
// the width, so lightning, tracers and mesh links glow instead of looking like flat boxes.
export function softBeamGeometry() {
  const g = new BufferGeometry();
  const P = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5];
  const UVs = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1];
  g.setAttribute('position', new Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new Float32BufferAttribute(UVs, 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  return g;
}
export function beamMat() {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false,
    vertexShader: /* glsl */`varying vec2 vUv; varying vec3 vI;
      void main(){ vUv = uv; vI = vec3(1.0);
        #ifdef USE_INSTANCING_COLOR
        vI = instanceColor;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`varying vec2 vUv; varying vec3 vI;
      void main(){
        float d = abs(vUv.x - 0.5) * 2.0;
        float a = exp(-d * d * 7.0) - 0.0009;
        float core = pow(max(1.0 - d, 0.0), 10.0);
        gl_FragColor = vec4(vI * (a * 0.65 + core * 1.6) + vec3(core) * dot(vI, vec3(0.3)) * 0.6, 1.0);
      }`,
  });
}
// thin soft ring (shockwaves, target rings) and a blotchy splat (scorch, acid, slime)
export function ringTexture() {
  return radialTexture([[0, 'rgba(255,255,255,0)'], [0.8, 'rgba(255,255,255,0)'], [0.92, 'rgba(255,255,255,0.14)'], [0.972, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
}
// target marker under characters: faint fill and a soft glowing rim
let _mark = null, _ring = null;
export function markTexture() {
  return _mark || (_mark = radialTexture([[0, 'rgba(255,255,255,0.05)'], [0.55, 'rgba(255,255,255,0.08)'], [0.8, 'rgba(255,255,255,0.22)'], [0.9, 'rgba(255,255,255,0.8)'], [0.955, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]));
}
export function sharedRingTexture() { return _ring || (_ring = ringTexture()); }
export function splatTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rnd32(77);
  const blob = (x, y, rad, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 6.29); g.fill(); };
  blob(128, 128, 100, 0.9);
  for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = Math.pow(r(), 0.7) * 92; blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 8 + r() * 26, 0.35 + r() * 0.4); }
  for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = 70 + r() * 50; blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2 + r() * 6, 0.6); }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

// ------------------------------------------------------------------ sky environment (image-based lighting)
const SKY_F = /* glsl */`
varying vec3 vDir; uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uGnd; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uSunSize; uniform vec3 uGlow;
void main() {
  vec3 d = normalize(vDir); float y = d.y;
  vec3 c = y > 0.0 ? mix(uHor, uZen, pow(clamp(y, 0.0, 1.0), 0.55)) : mix(uHor * 0.8, uGnd, clamp(-y * 3.0, 0.0, 1.0));
  float s = max(dot(d, normalize(uSunDir)), 0.0);
  c += uSunCol * (pow(s, 900.0 / uSunSize) * 40.0 + pow(s, 12.0) * 0.6 + pow(s, 3.0) * 0.15);
  c += uGlow * pow(1.0 - abs(y), 6.0);
  gl_FragColor = vec4(c, 1.0);
}`;
export function skyEnv(renderer, p) {
  const scene = new Scene();
  const mat = new ShaderMaterial({
    side: BackSide, depthWrite: false,
    uniforms: { uZen: { value: new Color(p.zen) }, uHor: { value: new Color(p.hor) }, uGnd: { value: new Color(p.gnd) }, uSunDir: { value: new Vector3(...p.sunDir) }, uSunCol: { value: new Color(p.sunCol).multiplyScalar(p.sunK ?? 1) }, uSunSize: { value: p.sunSize ?? 1 }, uGlow: { value: new Color(p.glow ?? 0x000000) } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: SKY_F,
  });
  scene.add(new Mesh(new SphereGeometry(50, 32, 16), mat));
  const pm = new PMREMGenerator(renderer);
  const rt = pm.fromScene(scene, 0, 0.1, 100);
  pm.dispose(); mat.dispose();
  return rt.texture;
}

// ------------------------------------------------------------------ post pipeline
function passMat(fs, uniforms, o = {}) { return new ShaderMaterial({ vertexShader: QUAD_V, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, ...o }); }
const PRE_F = `uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uTh; varying vec2 vUv;
void main(){ vec3 c = vec3(0.0); vec2 o = uTexel;
  c += texture2D(tSrc, vUv + vec2(-o.x, -o.y)).rgb; c += texture2D(tSrc, vUv + vec2(o.x, -o.y)).rgb; c += texture2D(tSrc, vUv + vec2(-o.x, o.y)).rgb; c += texture2D(tSrc, vUv + vec2(o.x, o.y)).rgb; c *= 0.25; if (!(c.r + c.g + c.b < 1e9)) c = vec3(0.0);
  c = min(c, vec3(2000.0)); float br = max(c.r, max(c.g, c.b)); float soft = clamp(br - uTh + 0.5, 0.0, 1.0); soft = soft * soft * 0.5;
  float k = max(soft, br - uTh) / max(br, 1e-4); gl_FragColor = vec4(min(c * k, vec3(40.0)), 1.0); }`;
const COPY_F = `uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main(){ vec2 o = uTexel; vec3 c = min(texture2D(tSrc, vUv).rgb, vec3(2000.0)) * 4.0;
  c += texture2D(tSrc, vUv + vec2(-o.x, -o.y)).rgb; c += texture2D(tSrc, vUv + vec2(o.x, -o.y)).rgb; c += texture2D(tSrc, vUv + vec2(-o.x, o.y)).rgb; c += texture2D(tSrc, vUv + vec2(o.x, o.y)).rgb;
  if (!(c.r + c.g + c.b < 1e9)) c = vec3(0.0); gl_FragColor = vec4(c / 8.0, 1.0); }`; // (a pixel that is no number doesn't spread)
const UP_F = `uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main(){ vec2 o = uTexel; vec3 c = vec3(0.0);
  c += texture2D(tSrc, vUv + vec2(-o.x * 2.0, 0.0)).rgb; c += texture2D(tSrc, vUv + vec2(o.x * 2.0, 0.0)).rgb; c += texture2D(tSrc, vUv + vec2(0.0, -o.y * 2.0)).rgb; c += texture2D(tSrc, vUv + vec2(0.0, o.y * 2.0)).rgb;
  c += texture2D(tSrc, vUv + vec2(-o.x, -o.y)).rgb * 2.0; c += texture2D(tSrc, vUv + vec2(o.x, -o.y)).rgb * 2.0; c += texture2D(tSrc, vUv + vec2(-o.x, o.y)).rgb * 2.0; c += texture2D(tSrc, vUv + vec2(o.x, o.y)).rgb * 2.0;
  gl_FragColor = vec4(c / 12.0, 1.0); }`;
// Screen-space ambient occlusion (half resolution): view positions from the depth buffer, normals from
// neighbouring depths, a 12-tap spiral of occluders, then a depth-aware blur.
const AO_F = /* glsl */`
uniform sampler2D tDepth; uniform vec2 uTexel; uniform mat4 uInvProj; uniform mat4 uProj; uniform float uRad; uniform float uTime;
varying vec2 vUv;
vec3 vpos(vec2 uv) { float d = texture2D(tDepth, uv).r; vec4 p = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
void main() {
  float d0 = texture2D(tDepth, vUv).r;
  if (d0 >= 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec3 P = vpos(vUv);
  vec3 px = vpos(vUv + vec2(uTexel.x, 0.0)), nx = vpos(vUv - vec2(uTexel.x, 0.0)), py = vpos(vUv + vec2(0.0, uTexel.y)), ny = vpos(vUv - vec2(0.0, uTexel.y));
  vec3 dx = abs(px.z - P.z) < abs(nx.z - P.z) ? px - P : P - nx, dy = abs(py.z - P.z) < abs(ny.z - P.z) ? py - P : P - ny;
  vec3 N = normalize(cross(dx, dy));
  vec2 sr = 0.5 * uRad * vec2(uProj[0][0], uProj[1][1]) / -P.z;
  float ang = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832, occ = 0.0;
  for (int i = 0; i < 12; i++) {
    float t = (float(i) + 0.5) / 12.0, a = ang + t * 43.98;
    vec3 v = vpos(vUv + vec2(cos(a), sin(a)) * sr * t) - P;
    float vv = dot(v, v), vn = dot(v, N);
    occ += max(0.0, vn - 0.003 * -P.z) / (vv + 0.01) * smoothstep(uRad * uRad * 4.0, uRad * uRad, vv);
  }
  float ao = clamp(1.0 - occ / 12.0 * uRad * 1.4, 0.0, 1.0);
  gl_FragColor = vec4(ao, -P.z, 0.0, 1.0);
}`;
const AOBLUR_F = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main() {
  vec2 c = texture2D(tSrc, vUv).rg; float s = c.r * 2.0, w = 2.0;
  for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 o = texture2D(tSrc, vUv + uDir * float(i)).rg; float k = exp(-abs(o.g - c.g) * 4.0 / max(c.g * 0.05, 0.05)) * (1.0 - abs(float(i)) * 0.2); s += o.r * k; w += k; }
  gl_FragColor = vec4(s / w, c.g, 0.0, 1.0);
}`;
const COMP_F = /* glsl */`
uniform sampler2D tMain; uniform sampler2D tBloom; uniform sampler2D tBlur; uniform sampler2D tAO; uniform vec2 uRes;
uniform float uBloom, uExp, uSat, uVig, uGrain, uTime, uDof, uFocus, uContrast, uAO, uFxaa; uniform vec3 uTint; uniform vec3 uLift;
uniform vec4 uHz[4]; uniform float uHzOn; // explosions on screen: uv centre, radius (screen heights), age (s)
varying vec2 vUv;
// AgX (Troy Sobotka's filmic view transform, minimal fit by B. Wrensch): smooth highlight roll-off, natural hues
vec3 agxC(vec3 x) { vec3 x2 = x * x, x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; }
vec3 agx(vec3 c) {
  const mat3 S2R = mat3(vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));
  const mat3 R2S = mat3(vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));
  const mat3 IN = mat3(vec3(0.856627153315983, 0.137318972929847, 0.11189821299995), vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
  const mat3 OUT = mat3(vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
  c = IN * (S2R * c);
  c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
  c = OUT * agxC(c);
  return clamp(R2S * pow(max(c, 0.0), vec3(2.2)), 0.0, 1.0);
}
float tl(vec3 c) { float l = min(dot(c, vec3(0.299, 0.587, 0.114)), 2000.0); return l / (1.0 + l); }
// FXAA (Lottes), on the HDR image with tone-mapped luma, for when MSAA is off
vec3 fxaa(vec2 uv) {
  vec2 px = 1.0 / uRes;
  vec3 m = texture2D(tMain, uv).rgb;
  float lNW = tl(texture2D(tMain, uv + vec2(-1.0, -1.0) * px).rgb), lNE = tl(texture2D(tMain, uv + vec2(1.0, -1.0) * px).rgb);
  float lSW = tl(texture2D(tMain, uv + vec2(-1.0, 1.0) * px).rgb), lSE = tl(texture2D(tMain, uv + vec2(1.0, 1.0) * px).rgb), lM = tl(m);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  if (lMax - lMin < max(0.03, lMax * 0.12)) return m;
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float red = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0), rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
  dir = clamp(dir * rcp, vec2(-8.0), vec2(8.0)) * px;
  vec3 a = 0.5 * (texture2D(tMain, uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tMain, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture2D(tMain, uv - dir * 0.5).rgb + texture2D(tMain, uv + dir * 0.5).rgb);
  float lb = tl(b);
  return (lb < lMin || lb > lMax) ? a : b;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = vUv;
  if (uHzOn > 0.5) {
    vec2 asp = vec2(uRes.x / uRes.y, 1.0);
    for (int i = 0; i < 4; i++) {
      vec4 h = uHz[i];
      if (h.z > 0.0) {
        vec2 d = (vUv - h.xy) * asp; float r = length(d) + 1e-4;
        // the shock front: a refracting ring that races outwards for the first 0.4 s
        float fr = max(0.0, 1.0 - h.w / 0.4), rr = h.z * (0.3 + 4.0 * h.w);
        float ring = exp(-pow(abs(r - rr) / (0.012 + 0.2 * h.z), 2.0)) * fr * fr;
        uv -= d / r / asp * ring * 0.016;
        // heat shimmer over the fire for about a second
        float hs = (1.0 - smoothstep(0.6, 1.3, r / h.z)) * max(0.0, 1.0 - h.w);
        uv += vec2(sin(vUv.y * 150.0 - uTime * 17.0 + float(i) * 2.1), cos(vUv.x * 120.0 + uTime * 12.0)) * 0.0016 * hs;
      }
    }
  }
  vec3 c = min(uFxaa > 0.5 ? fxaa(uv) : texture2D(tMain, uv).rgb, vec3(2000.0));
  float ao = mix(1.0, texture2D(tAO, uv).r, uAO);
  float dy = abs(vUv.y - uFocus);
  float dof = smoothstep(0.24, 0.62, dy) * uDof;
  c = mix(c, texture2D(tBlur, uv).rgb, dof) * ao;
  c += texture2D(tBloom, uv).rgb * uBloom;
  c = agx(c * uExp * uTint);
  // grade (display space)
  c = pow(c, vec3(1.0 / 2.2));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat);
  c = clamp((c - 0.5) * uContrast + 0.5 + uLift, 0.0, 1.0);
  vec2 q = (vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  c *= 1.0 - uVig * smoothstep(0.35, 1.05, length(q));
  c += (hash(vUv * uRes + fract(uTime) * 61.0) - 0.5) * uGrain;
  gl_FragColor = vec4(c, 1.0);
}`;

export class Post {
  // caps: { half: HDR targets renderable, msaa: multisampled HDR allowed }
  constructor(r, caps = { half: true, msaa: true }) {
    this.r = r; this.caps = caps; this.type = caps.half ? HalfFloatType : UnsignedByteType;
    this.msaa = caps.msaa; this.bloomOn = true; this.dofOn = true; this.aoOn = true; this.fxaa = false;
    this.qs = new Scene(); this.qc = new OrthographicCamera();
    this.quad = new Mesh(fsTriangle()); this.quad.frustumCulled = false; this.qs.add(this.quad);
    const t = () => ({ value: new Vector2() });
    this.pre = passMat(PRE_F, { tSrc: { value: null }, uTexel: t(), uTh: { value: 1.25 } });
    this.down = passMat(COPY_F, { tSrc: { value: null }, uTexel: t() });
    this.up = passMat(UP_F, { tSrc: { value: null }, uTexel: t() }, { blending: AdditiveBlending, transparent: true });
    this.upc = passMat(UP_F, { tSrc: { value: null }, uTexel: t() });
    this.aoM = passMat(AO_F, { tDepth: { value: null }, uTexel: t(), uInvProj: { value: new Matrix4() }, uProj: { value: new Matrix4() }, uRad: { value: 0.75 }, uTime: U.time });
    this.aoB = passMat(AOBLUR_F, { tSrc: { value: null }, uDir: t() });
    this.white = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true;
    this.comp = passMat(COMP_F, {
      tMain: { value: null }, tBloom: { value: null }, tBlur: { value: null }, tAO: { value: this.white }, uRes: t(),
      uBloom: { value: 0.6 }, uExp: { value: 1.0 }, uSat: { value: 1.05 }, uVig: { value: 0.3 }, uGrain: { value: 0.022 }, uTime: { value: 0 },
      uDof: { value: 0.45 }, uFocus: { value: 0.5 }, uContrast: { value: 1.2 }, uAO: { value: 0.85 }, uFxaa: { value: 0 }, uTint: { value: new Color(1, 1, 1) }, uLift: { value: new Color(0, 0, 0) },
      uHz: { value: [new Vector4(), new Vector4(), new Vector4(), new Vector4()] }, uHzOn: { value: 0 },
    });
    this.comp.toneMapped = false;
    this.makeMain();
    this.levels = []; this.blurs = []; this.aoT = [];
    this.w = 1; this.h = 1;
  }
  makeMain() {
    if (this.main) { this.main.dispose(); this.main.depthTexture?.dispose(); }
    this.main = new WebGLRenderTarget(this.w || 1, this.h || 1, { type: this.type, samples: this.msaa ? 4 : 0, depthBuffer: true });
    const dt = new DepthTexture(this.w || 1, this.h || 1); dt.type = UnsignedIntType;
    this.main.depthTexture = dt;
  }
  setSize(w, h) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    this.w = w; this.h = h;
    this.main.setSize(w, h);
    for (const l of [...this.levels, ...this.blurs, ...this.aoT]) l.dispose();
    this.levels = [];
    const T = this.type;
    let lw = w >> 1, lh = h >> 1;
    for (let i = 0; i < 5; i++) { this.levels.push(new WebGLRenderTarget(Math.max(1, lw), Math.max(1, lh), { type: T, depthBuffer: false })); lw >>= 1; lh >>= 1; }
    this.blurs = [0, 1, 2].map((k) => new WebGLRenderTarget(Math.max(1, w >> (k + 1)), Math.max(1, h >> (k + 1)), { type: T, depthBuffer: false }));
    this.aoT = [0, 1].map(() => new WebGLRenderTarget(Math.max(1, w >> 1), Math.max(1, h >> 1), { type: T, depthBuffer: false }));
    this.comp.uniforms.uRes.value.set(w, h);
  }
  setMSAA(on) { on = on && this.caps.msaa; if (this.msaa === on) return; this.msaa = on; this.makeMain(); this.main.setSize(this.w, this.h); }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }
  render(scene, camera) {
    const r = this.r;
    r.setRenderTarget(this.main); r.render(scene, camera);
    const src = this.main.texture, L = this.levels, cu = this.comp.uniforms;
    if (this.aoOn) {
      const A = this.aoT, au = this.aoM.uniforms;
      au.tDepth.value = this.main.depthTexture; au.uTexel.value.set(2 / this.w, 2 / this.h);
      au.uProj.value.copy(camera.projectionMatrix); au.uInvProj.value.copy(camera.projectionMatrixInverse);
      this.pass(this.aoM, A[0]);
      const bu = this.aoB.uniforms;
      bu.tSrc.value = A[0].texture; bu.uDir.value.set(2 / this.w, 0); this.pass(this.aoB, A[1]);
      bu.tSrc.value = A[1].texture; bu.uDir.value.set(0, 2 / this.h); this.pass(this.aoB, A[0]);
      cu.tAO.value = A[0].texture;
    } else cu.tAO.value = this.white;
    if (this.bloomOn) {
      this.pre.uniforms.tSrc.value = src; this.pre.uniforms.uTexel.value.set(1 / this.w, 1 / this.h);
      this.pass(this.pre, L[0]);
      for (let i = 1; i < L.length; i++) { this.down.uniforms.tSrc.value = L[i - 1].texture; this.down.uniforms.uTexel.value.set(1 / L[i - 1].width, 1 / L[i - 1].height); this.pass(this.down, L[i]); }
      for (let i = L.length - 1; i > 0; i--) { this.up.uniforms.tSrc.value = L[i].texture; this.up.uniforms.uTexel.value.set(1 / L[i].width, 1 / L[i].height); this.pass(this.up, L[i - 1]); }
      cu.tBloom.value = L[0].texture;
    }
    cu.uBloom.value = this.bloomOn ? cu.uBloom.value : 0;
    if (this.dofOn) {
      const B = this.blurs;
      this.down.uniforms.tSrc.value = src; this.down.uniforms.uTexel.value.set(1 / this.w, 1 / this.h); this.pass(this.down, B[0]);
      this.down.uniforms.tSrc.value = B[0].texture; this.down.uniforms.uTexel.value.set(1 / B[0].width, 1 / B[0].height); this.pass(this.down, B[1]);
      this.down.uniforms.tSrc.value = B[1].texture; this.down.uniforms.uTexel.value.set(1 / B[1].width, 1 / B[1].height); this.pass(this.down, B[2]);
      this.upc.uniforms.tSrc.value = B[2].texture; this.upc.uniforms.uTexel.value.set(1 / B[2].width, 1 / B[2].height); this.pass(this.upc, B[1]);
      cu.tBlur.value = B[1].texture;
    } else cu.tBlur.value = src;
    cu.tMain.value = src;
    cu.uFxaa.value = this.msaa ? 0 : 1;
    if (!this.dofOn) cu.uDof.value = 0;
    this.pass(this.comp, null);
  }
}
export { DoubleSide, NormalBlending };
