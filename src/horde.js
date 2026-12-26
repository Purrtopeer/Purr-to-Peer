// (v61) The rats of the last fight, as the owner asked for them on 25 December: far more of them, many as big as the King's children or the Royals, on
// two legs or on four, nine kinds, each with a body, clothes and a weapon of its own. Drawn first for his comic book (tools/comic/horde67.js), from the
// Royals' own parts: ratfolk.js the bodies, royalty.js the armour, rig.js cloth and skeleton. They are made when the ending begins (ending.js).
import { Group, Mesh, Vector2, Vector3, Quaternion, Euler, Color, MeshPhysicalMaterial, DoubleSide } from 'three';
import { GB, off } from './geo.js';
import { srgbLin as C, mixc, ss } from './sdf.js';
import { frame } from './rig.js';
import { taperTube } from './creatures.js';
import { FOLK, HD, base } from './ratfolk.js';
import { put, at, mix, sub, ring, hoop, sleeve, SA, LI, GR, G2, TI, BK, M, L, GL, wrap, dome, limb, shell, seam, belt, tailBand, WEAR, makeRoyal, pressed } from './royalty.js';
import { T, glowMat, hdr, worldMat } from './gfx.js';

const { sin, cos, PI, abs, hypot, max, min } = Math;
const GN = 0x4dff2a, GD = 0x1d3a1c, INK = 0x101215, BR = 0xb98a3a, SIDES = [['L', 1], ['R', -1]], V3 = (a) => new Vector3(...a);

// ---------------------------------------------------------------- clothes: cloth laid on the body in folds
// a surface round a limb from a to b, lying on the body: t0..t1 along it, the half angle ang round the way d, never further out than rm
const round = (w, a, b, t0, t1, ang, d, rm = 0.3) => {
  const x = V3(sub(b, a)).normalize(), e = V3(d); e.addScaledVector(x, -x.dot(e)).normalize(); const f = new Vector3().crossVectors(x, e);
  return (u, v) => { const g = u * ang, c = mix(a, b, t0 + (t1 - t0) * v), n = [0, 1, 2].map((i) => { const k = ['x', 'y', 'z'][i]; return e[k] * cos(g) + f[k] * sin(g); }); let r = 0.03; while (r < rm && w.F([c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r]) < 0) r += 0.01; return [off([c, n], r), n]; };
};
const folds = (P, k, a = 18, b = 4, s = 0) => (u, v) => { const [p, n] = P(u, v), h = k * (0.5 + 0.3 * sin(v * a + u * b + s) + 0.22 * sin(v * a * 1.83 - u * b * 1.7 + s * 2.1 + 1.3)); return [off([p, n], h), n]; };
const lay = (g, P, nu, nv, col, o = L, th = 0.012, e = 0.02) => shell(g, P, nu, nv, th, col, o, e);
const J = (w, s) => { const m = (q) => [s * q[0], q[1], q[2]], j = w.j; return { SH: m(j.SH), EL: m(j.EL), WR: m(j.WR), HT: m(j.HT), HI: m(j.HI), KN: m(j.KN), HK: m(j.HK), BA: m(j.BA) }; };
function trousers(w, col, { k = 0.022, end = 0.86, o = L, top = 1.04 } = {}) {
  const u = w.j.up, f = w.b.fat; lay(w.soft, folds(wrap(w, -PI, PI, u(0.82), u(top)), k * 0.6, 8, 3), 44, 8, col, o);
  for (const [, s] of SIDES) { const { HI, KN, HK } = J(w, s); lay(w.soft, folds(round(w, HI, KN, 0.3, 1.08, PI, [s * 0.4, 0, 1], 0.32 * f), k, 15, 4, s), 26, 14, col, o); lay(w.soft, folds(round(w, KN, HK, -0.08, end, PI, [s * 0.4, 0, 1], 0.185 * f), k * 0.9, 24, 4, s + 2), 24, 16, col, o); }
}
function sleeves(w, col, { k = 0.018, end = 0.9, o = L, up = 1 } = {}) {
  const f = w.b.fat; for (const [q, s] of SIDES) { const { SH, EL, WR } = J(w, s);
    lay(w.on('aU' + q), folds(dome([SH[0] - s * 0.012, SH[1] - 0.012, 0], s, 0.166 * f, -0.6, 1.55, 1.6, 1.25), k * 0.7, 12, 3, s), 16, 10, col, o, 0.01, 0.04);
    if (up) lay(w.on('aU' + q), folds(round(w, SH, EL, 0.22, 1.08, PI, [s, 0, 0.3], 0.165 * f), k, 18, 4, s), 24, 14, col, o);
    if (end) { lay(w.on('aF' + q), folds(round(w, EL, WR, -0.12, end, PI, [s, 0, 0.3], 0.148 * f), k, 22, 4, s + 1), 24, 14, col, o); } }
}
// round the waist and the ribs, open in front by the angle `open`
function jacket(w, col, { k = 0.016, open = 0.02, lo = 0.94, o = L, th = 0.016, line } = {}) {
  const u = w.j.up, A = (a0, a1, t0, t1, nu, nv, s) => lay(w.soft, folds(wrap(w, a0, a1, t0, t1), k, 12, 5, s), nu, nv, col, o, th, 0.015);
  A(open, 2 * PI - open, u(lo), u(1.3), 52, 10, 0); A(open, 1.12, u(1.27), u(1.6), 14, 9, 1); A(-1.12, -open, u(1.27), u(1.6), 14, 9, 2); A(PI - 1.18, PI + 1.18, u(1.27), u(1.63), 24, 9, 3);
  if (line) for (const s of [-1, 1]) seam(w.soft, wrap(w, s > 0 ? open : -open - 0.3, s > 0 ? open + 0.3 : -open, u(lo), u(1.58)), [[-s * 0.9, 0.02], [-s * 0.9, 0.35], [-s * 0.9, 0.7], [-s * 0.9, 0.98]], th + k, line, 0.006);
}
// a stand-up collar round the back of the neck, from one side of the throat to the other
const collar = (w, col, h = 0.17, a = 2.35, o = { ...L }) => { const u = w.j.up, n = w.b.neck, P = (q, v) => { const g = PI + q * a, k = 0.5 - 0.5 * cos(g), d = [sin(g), 0.25, cos(g)], r = 1 + 0.12 * v; return [[sin(g) * 0.235 * w.b.fat * r, u(1.57) + (0.5 * h + 0.5 * h * k) * v, 0.03 + cos(g) * 0.225 * w.b.fat * r + 0.04 * v * n], d]; }; shell(w.on('chest'), P, 26, 4, 0.02, col, { ...o, back: 1 }, 0.03); return P; };
// the skirts of a long coat: simulated cloth from one side of the opening round the back to the other
function skirts(w, { y = 1.0, open = 0.3, len = 0.86, rag, wb = 1.5 }) {
  const u = w.j.up, N = 18, P = [], Q = wrap(w, open, 2 * PI - open, u(y), u(y) + 0.01); let W = 0;
  for (let i = 0; i <= N; i++) { P.push(off(Q((i / N) * 2 - 1, 0), 0.035)); if (i) W += hypot(...sub(P[i], P[i - 1])); }
  w.cloth({ nx: 17, ny: 9, w: W, wb: W * wb, len: len * w.b.leg, slit: 0.3, c: 0x222222, trim: 0, tat: 0, b: 0, rag, col: [['hips', 0.3 * w.b.hip], ['lTL', 0.2 * w.b.fat], ['lTR', 0.2 * w.b.fat], ['lSL', 0.13 * w.b.fat], ['lSR', 0.13 * w.b.fat]],
    pin: (q, sk, out) => { const f = q * N, i = min(N - 1, f | 0), m = mix(P[i], P[i + 1], f - i); sk.at(sk.id.hips, m[0], m[1], m[2], out); } });
}
// woven cloth, worn: grime towards the hem, which is torn (tat)
function rag({ c, c2 = 0x15161a, tat = 0.05, grime = 0.5, vent = [0.028, 0.12] }) {
  const m = new MeshPhysicalMaterial({ color: c, roughness: 0.92, sheen: 0.35, sheenRoughness: 0.7, sheenColor: new Color(c).lerp(new Color(0xffffff), 0.25), envMapIntensity: 0.8, side: DoubleSide }), u = { uIn: { value: new Color(c2) }, uTt: { value: new Vector2(tat, grime) }, uVn: { value: new Vector2(...vent) } };
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRu;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRu = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRu; uniform vec3 uIn; uniform vec2 uTt, uVn; float rh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float rn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rh(i), rh(i + vec2(1, 0)), f.x), mix(rh(i + vec2(0, 1)), rh(i + vec2(1, 1)), f.x), f.y); }')
      .replace('#include <color_fragment>', `float rt = rn(vec2(vRu.x * 34.0, 1.0)) * 0.6 + rn(vec2(vRu.x * 90.0, 5.0)) * 0.4; if (vRu.y > 1.0 - uTt.x * rt * rt * 1.8) discard; if (vRu.y > uVn.y && abs(vRu.x - 0.5) < uVn.x * smoothstep(0.0, 0.08, vRu.y - uVn.y)) discard;
        float rg = rn(vRu * vec2(9.0, 6.0)) * 0.6 + rn(vRu * vec2(31.0, 22.0)) * 0.4, wv = sin(vRu.x * 1500.0) * sin(vRu.y * 1100.0) * (1.0 - smoothstep(0.2, 0.7, length(fwidth(vRu * vec2(1500.0, 1100.0))) * 0.3));
        diffuseColor.rgb *= (0.78 + 0.35 * rg + 0.08 * wv) * (1.0 - uTt.y * smoothstep(0.35, 1.0, vRu.y) * (0.4 + 0.6 * rg)); if (!gl_FrontFacing) diffuseColor.rgb = uIn * (0.7 + 0.5 * rg);`); };
  m.customProgramCacheKey = () => 'rag67'; return m;
}
// ---------------------------------------------------------------- head gear
// a cap of armour over the skull between the ears, from the brow to the nape
const skull = (w, a = 0.6, f0 = 0.5, f1 = 2.45, lift = 0) => (q, v) => { const s = q * a, t = f0 + (f1 - f0) * v, d = [sin(s), cos(s) * sin(t), cos(s) * cos(t)], g = w.head(d[0] * 0.3, 0.02 + d[1] * 0.3, -0.04 + d[2] * 0.3), p = w.sf(g, 0), o = w.sf(p, 0.05); return [off([p, sub(o, p).map((x) => x * 20)], lift), sub(o, p).map((x) => x * 20)]; };
// a gas mask: a rubber snout over the muzzle, two filters, round lenses that glow
function gasMask(w, col = 0x1a1c1e, lens = GN, big = 1) {
  const h = w.on('head'), hs = w.b.head, mz = w.b.hd.mz, mw = w.b.hd.mw, A = [0, -0.07, 1];
  put(h, new GB().lathe([[0.16 * mw, 0], [0.162 * mw, 0.03], [0.142 * mw, 0.1], [0.122 * mw, 0.18 * mz], [0.112 * mw, 0.29 * mz], [0.098 * mw, 0.38 * mz], [0.07 * mw, 0.425 * mz], [0.03 * mw, 0.44 * mz], [0, 0.441 * mz]], col, { ...GL, t: 0.5 }, 30), { ...at(w.head(0, -0.036, 0.065)), d: A, s: hs });
  for (let i = 0; i < 3; i++) put(h, new GB().torus((0.142 - i * 0.012) * mw, 0.006, 0x2a2d30, { rx: PI / 2, ...SA }, 6, 30), { ...at(w.head(0, -0.042 - i * 0.005, 0.15 + i * 0.05 * mz)), d: A, s: hs });
  for (const s of [-1, 1]) {
    put(h, new GB().cyl(0.058 * big, 0.062 * big, 0.075, 0x3b4238, SA, 22).torus(0.058 * big, 0.007, TI, { y: 0.038, rx: PI / 2, ...M }, 6, 22).cyl(0.045 * big, 0.045 * big, 0.006, 0x0c0d0e, { y: 0.04, ...L }, 18).torus(0.03 * big, 0.004, 0x50565c, { y: 0.043, rx: PI / 2, ...M }, 5, 16), { ...at(w.head(s * 0.128 * mw, -0.095, 0.095 + 0.2 * mz)), d: [s * 0.85, -0.45, 0.45], s: hs });
    const e = HD.eye, d = [s * sin(HD.ry) * cos(HD.rx), -sin(HD.rx) * 0.6 + 0.1, cos(HD.ry) * cos(HD.rx)]; // the lens stands before the eye
    put(h, new GB().cyl(0.066, 0.074, 0.04, col, { y: 0.02, ...SA }, 24).torus(0.064, 0.009, TI, { y: 0.042, rx: PI / 2, ...M }, 7, 26).sphere(0.057, lens, { y: 0.03, sy: 0.42, ...LI }, 20, 10), { ...at(w.head(s * (e[0] + 0.012), e[1] - 0.004, e[2] + 0.012)), d, s: hs });
  }
  h.add(w.band(ring(w.head(0, 0.04, -0.02), [0, 0.25, 1], 0.26 * hs, 16), 0.03 * hs, 0.014, 44).geo, 0x24262a, SA);
}
// a round steel helmet that sits between the ears
function helmet(w, col, light) {
  const h = w.on('head'), g = new GB().lathe([[0.176, -0.052], [0.19, -0.05], [0.192, -0.042], [0.176, -0.026], [0.168, 0.02], [0.148, 0.068], [0.112, 0.104], [0.06, 0.124], [0, 0.13]], col, { ...SA, t: 0.9 }, 34).torus(0.183, 0.006, 0x2a2c2e, { y: -0.046, rx: PI / 2, ...M }, 5, 34);
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.6; g.sphere(0.008, TI, { x: sin(a) * 0.172, y: -0.012, z: cos(a) * 0.172, ...M }, 8, 5); }
  if (light) g.rbox(0.05, 0.028, 0.04, 0.006, GR, { x: 0.13, y: 0.055, z: 0.08, ...SA }).cyl(0.012, 0.012, 0.006, light, { x: 0.13, y: 0.055, z: 0.102, rx: PI / 2, ...LI }, 10);
  put(h, g, { ...at(w.head(0, 0.104, -0.035)), rx: -0.16, rz: 0.05, s: w.b.head });
}
const spike = (r, h, col = TI, o = M) => new GB().cone(r, h, col, { y: h / 2, ...o }, 10).cyl(r * 1.25, r * 1.35, h * 0.12, 0x2a2c30, { y: 0.004, ...M }, 10);
// a strap across the body with pouches or shells on it
function strap(w, pts, wd, col, each) { const B = w.band(pts, wd, 0.03, 44); w.soft.add(B.geo, col, SA); if (each) for (let i = 3; i < 41; i += each.n) { const p = w.sf(B.pts[i], 0.045), a = B.pts[max(0, i - 1)], c = B.pts[min(43, i + 1)], d = sub(c, a), o = sub(w.sf(B.pts[i], 0.12), p); put(w.soft, each.g(), { ...at(p), d: each.along ? d : [d[1], -d[0], 0], f: o }); } return B; }

// ---------------------------------------------------------------- the bodies (b: measurements, 1 = the King's) and what each one wears
const fur = (back, side, belly, guard, skin, skinL, ear, nose, tail) => ({ back: C(back), side: C(side), belly: C(belly), guard: C(guard), skin: C(skin), skinL: C(skinL), ear: C(ear), nose: C(nose), tail: C(tail || skin) });
const SCAR = C(0x9a6660), GRN = C(0x3fd424), WHT = C(0xd8d2c8);
Object.assign(FOLK, {
  // the giants who take Bom: a wall of black armour
  h1: { ...base, kind: 'biped', leg: 1.0, arm: 1.12, torso: 1.08, sh: 1.42, hip: 1.2, neck: 0.55, head: 1.06, fat: 1.42, chest: 1.42, belly: 1.32, hand: 1.42, tail: 1.9, tr: 0.085, hl: 0.5, eye: 0x7dff3a, wh: 0x5a5550, hd: { mz: 0.9, mw: 1.2, ck: 1.3, br: 1.2, er: 0.072, et: 0.9, sk: 0.9, notch: 1 }, coat: fur(0x1d1a1a, 0x2c2726, 0x4a423e, 0x0d0c0c, 0x6a5350, 0x937470, 0x5f4845, 0x4a3432, 0x5c4a46) },
  // the fat one with the rotary gun: an apron over a bare belly
  h2: { ...base, kind: 'biped', leg: 0.88, arm: 1.06, torso: 1.08, sh: 1.24, hip: 1.32, neck: 0.6, head: 1.04, fat: 1.34, chest: 1.26, belly: 1.74, hand: 1.3, tail: 1.7, tr: 0.082, hl: 0.4, eye: 0xffa22a, wh: 0xb8aca0, hd: { mz: 0.8, mw: 1.3, ck: 1.45, br: 1, er: 0.09, et: 0.7, sk: 0.92 }, coat: fur(0x6b4a36, 0x8f6a50, 0xcaa186, 0x432c20, 0xb07a68, 0xd3a592, 0xb07468, 0x9a5c52, 0xa06f60) },
  // the acid thrower in a sealed suit
  h3: { ...base, kind: 'biped', leg: 0.96, arm: 1.0, torso: 0.98, sh: 1.04, hip: 1.08, neck: 0.8, head: 1.1, fat: 1.08, chest: 1.08, belly: 1.22, hand: 1.14, tail: 1.9, tr: 0.06, hl: 0.4, eye: 0x7dff3a, wh: 0x202020, hd: { mz: 0.94, mw: 1.0, ck: 1.05, br: 0.5, er: 0.1, et: 0.72, sk: 1 }, coat: fur(0x4a3d33, 0x65564a, 0x8a7b6c, 0x2c231d, 0x9a7068, 0xbd948a, 0x9a6c64, 0x7a4e48, 0x94706a) },
  // the tall one in the long coat, an officer's cap between his ears
  h4: { ...base, kind: 'biped', leg: 1.16, arm: 1.12, torso: 1.08, sh: 1.0, hip: 0.94, neck: 1.1, head: 1.06, fat: 0.88, chest: 0.96, belly: 0.86, hand: 1.1, tail: 2.3, tr: 0.055, hl: 0.42, eye: 0xff4a1e, wh: 0xd0d0d0, hd: { mz: 1.16, mw: 0.88, ck: 0.88, br: 0.6, er: 0.1, et: 0.7, sk: 0.98 }, coat: fur(0x4b4d52, 0x6b6d72, 0xa3a3a0, 0x2c2d31, 0x8a7472, 0xb09a96, 0x86706c, 0x5a4442, 0x7c6a68) },
  // the punk: sandy fur, a green crest, studs and spikes
  h5: { ...base, kind: 'biped', leg: 1.0, arm: 1.06, torso: 0.98, sh: 1.18, hip: 0.98, neck: 0.8, head: 1.16, fat: 1.08, chest: 1.14, belly: 0.98, hand: 1.16, tail: 2.0, tr: 0.064, hl: 0.5, len: 0.115, eye: 0xffd12a, wh: 0xcfc2ae, hd: { mz: 0.92, mw: 1.08, ck: 1.14, br: 0.6, er: 0.112, et: 0.95, sk: 0.98, notch: 1 }, coat: fur(0x8c6238, 0xb08550, 0xd8b98c, 0x5c3c20, 0xb88074, 0xd8a698, 0xb87a70, 0x9a5c54, 0xa87a6e),
    pat(x, y, z, n, hd, o, w) { const a = abs(x); if (hd === 1) { const cr = ss(0.036, 0.02, a + w * 0.012) * ss(0.02, 0.08, y) * ss(0.21, 0.13, z); if (cr > 0) { o.c = mixc(o.c, GRN, cr); o.l = max(o.l, cr * 1.0); } const s = abs(x - 0.12 - (y - 0.05) * 0.3), k = ss(0.011, 0.004, s) * ss(-0.09, -0.03, y) * ss(0.17, 0.12, y) * ss(0.02, 0.08, z); o.c = mixc(o.c, SCAR, k); o.l *= 1 - k; } else if (!hd && n[2] < 0 && y > 1.35) { const cr = ss(0.05, 0.03, a + w * 0.02); o.c = mixc(o.c, GRN, cr); o.l = max(o.l, cr); } } },
  // the beast: high in the shoulders, low behind, scarred, a mortar on its back
  h6: { ...base, kind: 'quad', leg: 1.2, torso: 1.12, sh: 1.5, hip: 0.94, neck: 0.9, head: 1.44, fat: 1.5, chest: 1.42, belly: 1.12, arch: 1.9, tail: 1.7, tr: 0.072, hl: 0.6, len: 0.1, eye: 0xff3a1a, wh: 0x4a4440, ag: 0.4, hd: { mz: 1.0, mw: 1.26, ck: 1.4, br: 1.3, er: 0.078, et: 0.85, sk: 0.92, notch: 1 }, coat: fur(0x2b2622, 0x453c34, 0x6c5f52, 0x120f0d, 0x7a5c54, 0x9c7a70, 0x6c504a, 0x4a3430, 0x6a524c),
    pat(x, y, z, n, hd, o, w, w2) { if (hd) return; const k = ss(0.22, 0.34, w + 0.25 * sin(z * 5 + x * 7)); o.c = mixc(o.c, SCAR, k * 0.8); o.sk = max(o.sk, k * 0.8); o.l *= 1 - k * 0.9; } },
  // the quiet one: hood and torn cloak, one green lens
  h7: { ...base, kind: 'biped', leg: 1.12, arm: 1.14, torso: 1.0, sh: 0.9, hip: 0.88, neck: 1.05, head: 1.06, fat: 0.78, chest: 0.86, belly: 0.78, hand: 1.06, tail: 2.4, tr: 0.05, hl: 0.4, eye: 0x7dff3a, wh: 0x8a8a88, hd: { mz: 1.2, mw: 0.84, ck: 0.82, br: 0.8, er: 0.05, et: 0.9, sk: 0.94 }, coat: fur(0x2a2826, 0x3c3936, 0x5c5853, 0x141312, 0x6e5a56, 0x8f7872, 0x5e4a46, 0x3c2c2a, 0x5c4c48) },
  // the foot soldiers: common brown rats in helmets and vests
  h8: { ...base, kind: 'biped', leg: 0.92, arm: 0.94, torso: 0.9, sh: 1.0, hip: 1.0, neck: 0.75, head: 1.26, fat: 1.0, chest: 1.0, belly: 1.02, hand: 1.08, tail: 1.6, tr: 0.056, hl: 0.5, eye: 0xff5a2a, wh: 0xb0a698, hd: { mz: 0.88, mw: 1.05, ck: 1.12, br: 0.4, er: 0.098, et: 0.95, sk: 1.0 }, coat: fur(0x54402e, 0x76603f, 0xb3a084, 0x33261b, 0xb08078, 0xd2a69c, 0xac7a72, 0x8c5850, 0xa07a70) },
  // the runner: long, lean and white, a gun on each flank
  h9: { ...base, kind: 'quad', leg: 1.3, torso: 1.2, sh: 0.98, hip: 1.0, neck: 1.25, head: 1.08, fat: 0.92, chest: 0.94, belly: 0.74, arch: 0.6, tail: 2.4, tr: 0.05, hl: 0.42, eye: 0xff2a3a, wh: 0xf0ece6, ag: 0.15, hd: { mz: 1.14, mw: 0.9, ck: 0.92, br: 0.3, er: 0.104, et: 0.8, sk: 1 }, coat: fur(0xc9c3ba, 0xdbd6cd, 0xece7de, 0xa8a198, 0xb98682, 0xd9aaa2, 0xc08a86, 0xb96f70, 0xb08a82),
    pat(x, y, z, n, hd, o, w) { if (!hd) o.c = mixc(o.c, C(0x4a443e), ss(0.12, 0.3, w + 0.2 * sin(z * 4)) * 0.8); } },
});

Object.assign(WEAR, {
  h1(w) {
    const { b, j, on, soft } = w, u = j.up, h = on('head'), t = on('chest'), hs = b.head;
    { const P = skull(w, 0.62, 0.42, 2.5); shell(h, P, 14, 12, 0.036, INK); shell(h, skull(w, 0.24, 0.36, 2.4, 0.03), 6, 12, 0.03, GR); seam(h, skull(w, 0.24, 0.36, 2.4, 0.03), [[0, 0.03], [0, 0.35], [0, 0.7], [0, 0.97]], 0.03, GN, 0.008); for (const s of [-1, 1]) seam(h, P, [[s * 0.88, 0.05], [s * 0.88, 0.3], [s * 0.88, 0.55]], 0.036, GN, 0.006); }
    { const mz = b.hd.mz, c = (z) => w.head(0, -0.05, z); for (const [z, wd] of [[0.17, 0.05], [0.17 + 0.1 * mz, 0.04], [0.17 + 0.19 * mz, 0.035]]) h.add(w.band(ring(c(z), [0, -0.12, 1], 0.24, 14), wd * hs, 0.022, 40).geo, 0x23262a, SA); // a steel cage over his muzzle
      for (const a of [0, 0.85, -0.85, 1.7, -1.7]) { const p = (z) => w.sf(w.head(sin(a) * 0.2, -0.05 + cos(a) * 0.2, z), 0.02); h.tube([p(0.15), p(0.17 + 0.1 * mz), p(0.17 + 0.2 * mz)], 0.011 * hs, TI, M, 10, 6); } }
    { const P = (q, v) => { const a = PI + q * 2.2, k = 0.5 - 0.5 * cos(a), d = [sin(a), 0.25, cos(a)], r = 1 + 0.16 * v; return [[sin(a) * 0.4 * r, u(1.6) + (0.12 + 0.16 * k) * v, 0.02 + cos(a) * 0.36 * r], d]; }; shell(t, P, 24, 3, 0.036, GR, { ...SA, back: 1 }, 0.04); seam(t, P, [-0.95, -0.6, -0.2, 0.2, 0.6, 0.95].map((q) => [q, 0.84]), 0.036, GN, 0.008); }
    for (const [q, s] of SIDES) { const g = on('aU' + q), c = [s * (j.SH[0] - 0.03), j.SH[1] - 0.02, 0]; pressed(...c, 0.07);
      for (const [R, f0, f1, g0, g1, cl] of [[0.265, 0.9, 1.75, 0.95, 0.7, G2], [0.292, 0.36, 1.22, 1.15, 1.0, INK], [0.32, -0.5, 0.66, 0.9, 1.2, 0x16191c]]) { const P = dome(c, s, R, f0, f1, g0, g1); shell(g, P, 12, 7, 0.034, cl, { ...SA, back: 1 }); seam(g, P, [[-0.8, 0.88], [-0.4, 0.88], [0, 0.88], [0.4, 0.88], [0.8, 0.88]], 0.034, GN, 0.008); }
      for (const [f, k] of [[0.1, -0.5], [0.1, 0.5]]) { const [p, n] = dome(c, s, 0.355, f, f, 1, 1)(k, 0); put(g, spike(0.034, 0.13), { ...at(p), d: n }); } }
    { const P = wrap(w, -1.02, 1.02, u(1.14), u(1.57), 0.72, 1); shell(t, P, 18, 9, 0.06, INK); for (const s of [-1, 1]) { shell(t, wrap(w, s > 0 ? 0.22 : -0.94, s > 0 ? 0.94 : -0.22, u(1.36), u(1.54), 0.8, 1), 7, 4, 0.082, GD); seam(t, P, [[s * 0.92, 0.34], [s * 0.5, 0.2], [s * 0.16, 0.12]], 0.06, GN, 0.008); }
      const p = off(P(0, 0.52), 0.066); put(t, new GB().cyl(0.1, 0.112, 0.035, GR, SA, 8).torus(0.082, 0.009, TI, { y: 0.02, rx: PI / 2, ...M }, 6, 28).cyl(0.07, 0.07, 0.014, GN, { y: 0.018, ...LI }, 24).cyl(0.022, 0.022, 0.024, GR, { y: 0.02, ...SA }, 6).rbox(0.15, 0.012, 0.012, 0.003, GR, { y: 0.026, ...SA }).rbox(0.012, 0.012, 0.15, 0.003, GR, { y: 0.026, ...SA }), { ...at(p), rx: PI / 2 - 0.12 }); }
    { const R = wrap(w, PI - 0.95, PI + 0.95, u(1.14), u(1.58), 0.8, 1); shell(t, R, 16, 8, 0.055, INK); const y = u(1.4), z = -0.47; t.rbox(0.5, 0.36, 0.17, 0.035, GR, { y, z, ...SA }, 2); for (const s of [-1, 1]) t.cyl(0.05, 0.055, 0.34, 0x2a2d31, { x: s * 0.2, y: y + 0.24, z: z - 0.02, rz: -s * 0.14, ...M }, 16).torus(0.05, 0.01, TI, { x: s * 0.224, y: y + 0.4, z: z - 0.02, rx: PI / 2, ...M }, 6, 18).cyl(0.038, 0.038, 0.01, GN, { x: s * 0.224, y: y + 0.41, z: z - 0.02, ...LI }, 14).rbox(0.02, 0.2, 0.02, 0.004, GN, { x: s * 0.1, y, z: z - 0.09, ...LI }); }
    for (let i = 0; i < 3; i++) soft.add(w.band(ring([0, u(1.13 - i * 0.075), 0], [0, 1, 0], 0.42 * b.belly, 18), 0.064, 0.03, 60).geo, i % 2 ? 0x1c1f22 : BK, SA);
    belt(w, u(0.94), 0.11, BK, GN, 0.11);
    for (const [q, s] of SIDES) { const { EL, WR, KN, HK, HT } = J(w, s), g = on('aF' + q), l = on('lS' + q);
      { const P = wrap(w, s > 0 ? 0.6 : -2.0, s > 0 ? 2.0 : -0.6, u(0.92), u(0.66), 1, 0.65); shell(soft, P, 9, 6, 0.045, INK); seam(soft, P, [[-0.5, 0.8], [0, 0.88], [0.5, 0.8]], 0.045, GN, 0.008); }
      sleeve(g, EL, WR, 0.3, 1.0, 0.138, 0.112, BK, SA); { const P = limb(EL, WR, 0.1, 1.0, 0.162, 0.126, 1.45, 1.2, [s, 0.2, 0.25]); shell(g, P, 10, 7, 0.034, GR); seam(g, P, [[-0.5, 0.28], [0, 0.16], [0.5, 0.28]], 0.034, GN, 0.009); seam(g, P, [[0, 0.4], [0, 0.6], [0, 0.85]], 0.034, GN, 0.009); }
      for (const a of [-0.5, 0.5]) { const o = limb(EL, WR, 0.14, 0.86, 0.205, 0.165, 1, 1, [s, 0.2, 0.25]), p0 = o(a * 1.9, 0)[0], p1 = o(a * 1.9, 1)[0]; g.tube([p0, mix(p0, p1, 0.5), p1], 0.013, TI, M, 8, 7).tube([p0, mix(p0, p1, 0.45)].concat([mix(p0, p1, 0.5)]), 0.021, 0x2a2d31, SA, 6, 8); }
      sleeve(on('aH' + q), WR, HT, 0.05, 0.6, 0.1, 0.11, BK, SA);
      { const P = limb(KN, HK, -0.14, 0.92, 0.142, 0.092, 1.3, 1.0, [s * 0.3, 0.2, 1]); shell(l, P, 9, 7, 0.036, INK); seam(l, P, [[-0.5, 0.18], [0, 0.32], [0.5, 0.18]], 0.036, GN, 0.009); shell(l, limb(KN, HK, -0.12, 0.2, 0.17, 0.16, 0.8, 0.6, [s * 0.3, 0.2, 1]), 6, 4, 0.03, GD); } }
    for (const i of [0, 2, 4]) tailBand(w, i, 0, BK, GN);
  },
  h2(w) {
    const { b, j, on, soft, sf } = w, u = j.up, h = on('head'), hs = b.head, t = on('chest'), LE = 0x5a3a22, AP = 0x8d8672;
    trousers(w, 0x3a3f2c, { k: 0.026, end: 0.8, top: 0.98 });
    { // the apron: over the belly, then straight down, stiff with dirt
      const Q = wrap(w, -0.92, 0.92, u(1.5), u(0.96), 0.62, 1.1), lo = u(0.4), P = (q, v) => { if (v < 0.6) return Q(q, v / 0.6); const [p, n] = Q(q, 1), f = (v - 0.6) / 0.4; return [[p[0] * (1 + 0.1 * f), p[1] + (lo - p[1]) * f, p[2] + 0.02 * f + 0.02 * sin(q * 9) * f], [n[0], 0.1, n[2]]]; };
      lay(soft, folds(P, 0.014, 13, 5), 26, 30, AP, { m: T.plain, t: 0.2 }, 0.014, 0.02); for (const [x, y, r] of [[-0.3, 0.5, 0.1], [0.25, 0.68, 0.13], [0.05, 0.36, 0.07], [-0.1, 0.8, 0.12], [0.4, 0.42, 0.06]]) { const S = (q, v) => { const a = q * PI, k = r * (0.7 + 0.3 * sin(a * 3 + x * 9)) * v; return P(x + cos(a) * k, y + sin(a) * k * 0.8); }; shell(soft, S, 14, 3, 0.017, 0x4a3a22, L, 0.01); }
      for (const s of [-1, 1]) strap(w, [[s * 0.2, u(1.48), 0.4], [s * 0.25, u(1.66), 0.16], [s * 0.2, u(1.6), -0.2], [s * 0.1, u(1.4), -0.42], [0, u(1.16), -0.46]], 0.055, LE);
      soft.add(w.band(ring([0, u(1.06), 0], [0, 1, 0], 0.46 * b.belly, 18), 0.05, 0.03, 60).geo, LE, SA); }
    strap(w, [[0.34, u(1.6), 0.14], [0.2, u(1.5), 0.42], [0.0, u(1.34), 0.5], [-0.24, u(1.16), 0.48], [-0.42, u(1.02), 0.2]], 0.075, 0x2a2420, { n: 2, g: () => new GB().cyl(0.0145, 0.0145, 0.075, BR, M, 9).cone(0.0145, 0.035, 0x7a4a2a, { y: 0.055, ...M }, 9) }); // a belt of cartridges
    for (const s of [-1, 1]) put(h, new GB().cyl(0.06, 0.07, 0.055, 0x3a352e, { y: 0.0, ...SA }, 20).torus(0.06, 0.009, TI, { y: 0.03, rx: PI / 2, ...M }, 6, 22).cyl(0.052, 0.052, 0.006, 0x16301a, { y: 0.03, ...GL }, 18), { ...at(sf(w.head(s * 0.07, 0.19, 0.1), 0.02)), d: [s * 0.18, 0.62, 0.75], s: hs }); // welder's goggles, pushed up
    h.add(w.band(ring(w.head(0, 0.05, 0.0), [0, 0.75, 0.66], 0.27 * hs, 16), 0.026 * hs, 0.012, 44).geo, 0x2a2622, SA);
    { const g = on('aUL'), c = [j.SH[0] - 0.02, j.SH[1] - 0.02, 0]; pressed(...c, 0.05); for (const [R, f0, f1] of [[0.235, 0.8, 1.6], [0.26, -0.4, 1.05]]) shell(g, dome(c, 1, R, f0, f1, 0.95, 1.0), 11, 7, 0.026, 0x4a4640, { m: T.metal, t: 0.6, back: 1 }); for (const q of [-0.7, 0, 0.7]) { const [p, n] = dome(c, 1, 0.29, 0.1, 0.1, 1, 1)(q, 0); put(g, spike(0.026, 0.1), { ...at(p), d: n }); } }
    for (const [q, s] of SIDES) { const { EL, WR } = J(w, s), g = on('aF' + q); for (let i = 0; i < 6; i++) hoop(g, EL, WR, 0.36 + i * 0.11, 0.122 - i * 0.008, 0.017, i % 2 ? 0xa39a86 : 0x8d8570, L); }
    { const p = sf([0.46, u(1.0), 0.05], 0.05), g = on('hips'); g.rbox(0.1, 0.24, 0.05, 0.014, LE, { x: p[0], y: p[1] - 0.1, z: p[2], ...SA }).rbox(0.02, 0.18, 0.13, 0.004, 0x9aa2aa, { x: p[0] + 0.01, y: p[1] - 0.24, z: p[2], ...M }); } // a cleaver
  },
  h3(w) {
    const { b, j, on, soft, sf } = w, u = j.up, YE = 0xa88a14, t = on('chest'), S = { m: T.gloss, t: 0.9 };
    trousers(w, YE, { k: 0.024, o: S, end: 0.6, top: 1.06 }); jacket(w, YE, { k: 0.02, o: S, lo: 0.92, open: 0.01 }); sleeves(w, YE, { k: 0.02, o: S, end: 0.94 }); collar(w, YE, 0.13, 2.9, S);
    shell(t, wrap(w, -0.05, 0.05, u(1.02), u(1.56)), 2, 12, 0.032, 0x2c2a20, S); // the zip's flap
    for (const [q, s] of SIDES) { const { EL, WR, HT, KN, HK } = J(w, s); sleeve(on('aF' + q), EL, WR, 0.72, 1.04, 0.09, 0.098, INK, SA); sleeve(on('aH' + q), WR, HT, -0.05, 0.66, 0.092, 0.1, INK, SA); sleeve(on('lS' + q), KN, HK, 0.46, 1.02, 0.122, 0.09, INK, SA); hoop(on('lS' + q), KN, HK, 0.47, 0.121, 0.013, 0x2a2d30, SA);
      shell(on('lS' + q), limb(KN, HK, -0.1, 0.24, 0.13, 0.12, 0.9, 0.7, [s * 0.3, 0.2, 1]), 7, 4, 0.024, 0x2c2f33); }
    gasMask(w, 0x17191b, GN, 1.05);
    { const P = wrap(w, -0.8, 0.8, u(1.2), u(1.46), 0.8, 1); shell(t, P, 12, 5, 0.04, 0x20242a); for (const q of [-0.55, 0, 0.55]) { const [p, n] = P(q, 0.4); put(t, new GB().rbox(0.1, 0.13, 0.055, 0.014, 0x2a2f26, SA, 2).rbox(0.1, 0.03, 0.062, 0.008, 0x1a1d18, { y: 0.045, ...SA }), { ...at(off([p, n], 0.06)), d: [0, 1, 0], f: n }); } seam(t, P, [[-0.9, 0.9], [0, 0.94], [0.9, 0.9]], 0.04, GN, 0.006); }
    { const y = u(1.38), z = -0.4; t.rbox(0.42, 0.46, 0.07, 0.02, 0x20242a, { y, z: z + 0.1, ...SA }, 2); // the tanks: full of acid, windows down their sides
      for (const s of [-1, 1]) t.lathe([[0, -0.3], [0.06, -0.295], [0.1, -0.26], [0.108, -0.2], [0.108, 0.2], [0.1, 0.26], [0.05, 0.3], [0.03, 0.33], [0, 0.33]], 0x2b3036, { x: s * 0.125, y, z: z - 0.03, ...SA }, 24).cyl(0.111, 0.111, 0.26, GN, { x: s * 0.125, y: y - 0.02, z: z - 0.03, ...LI }, 24).torus(0.11, 0.014, 0x15181b, { x: s * 0.125, y: y + 0.12, z: z - 0.03, rx: PI / 2, ...SA }, 6, 24).torus(0.11, 0.014, 0x15181b, { x: s * 0.125, y: y - 0.02, z: z - 0.03, rx: PI / 2, ...SA }, 6, 24).torus(0.11, 0.014, 0x15181b, { x: s * 0.125, y: y - 0.16, z: z - 0.03, rx: PI / 2, ...SA }, 6, 24).cyl(0.02, 0.02, 0.07, TI, { x: s * 0.125, y: y + 0.35, z: z - 0.03, ...M }, 10);
      t.tube([[-0.125, y + 0.37, z - 0.03], [0, y + 0.43, z - 0.03], [0.125, y + 0.37, z - 0.03]], 0.014, INK, SA, 14, 7).torus(0.045, 0.008, 0xb02a1a, { y: y + 0.41, z: z - 0.05, ...SA }, 6, 18); }
    for (const s of [-1, 1]) strap(w, [[s * 0.17, u(1.2), 0.36], [s * 0.22, u(1.5), 0.28], [s * 0.21, u(1.66), 0.02], [s * 0.2, u(1.5), -0.3]], 0.05, 0x1d2024);
    belt(w, u(1.0), 0.075, INK, GN, 0.075); for (const i of [1, 3, 5]) tailBand(w, i, 0, INK, 0);
  },
  h4(w) {
    const { b, j, on, soft, sf } = w, u = j.up, hs = b.head, h = on('head'), t = on('chest'), CO = 0x23262b;
    trousers(w, 0x1b1d21, { k: 0.018, end: 0.9 }); jacket(w, CO, { k: 0.018, open: 0.12, lo: 0.98, th: 0.022 }); sleeves(w, CO, { k: 0.018, end: 0.92 });
    { const P = collar(w, CO, 0.2, 2.45); seam(t, P, [-0.95, -0.5, 0, 0.5, 0.95].map((q) => [q, 0.93]), 0.02, GN, 0.005); }
    { const P = wrap(w, -0.14, 0.14, u(1.0), u(1.58)); shell(t, P, 4, 12, 0.014, 0x3a4438, L); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const [p, n] = wrap(w, s * 0.26, s * 0.27, u(1.12 + i * 0.12), u(1.13 + i * 0.12))(0, 0); put(t, new GB().cyl(0.017, 0.019, 0.01, 0xa8adb2, M, 14).torus(0.012, 0.0025, 0x6a7076, { y: 0.005, rx: PI / 2, ...M }, 4, 14), { ...at(off([p, n], 0.044)), d: n }); } } // two rows of buttons
    for (const [q, s] of SIDES) { const c = [s * j.SH[0], j.SH[1], 0], P = dome(c, s, 0.17 * b.fat + 0.032, -0.2, 0.75, 0.42, 0.5); shell(on('aU' + q), P, 6, 6, 0.018, 0x14161a); seam(on('aU' + q), P, [[-0.8, 0.9], [0, 0.94], [0.8, 0.9]], 0.018, GN, 0.006); const { EL, WR } = J(w, s); sleeve(on('aF' + q), EL, WR, 0.7, 0.98, 0.098, 0.1, 0x14161a, L); sleeve(on('aH' + q), WR, J(w, s).HT, 0, 0.6, 0.08, 0.09, 0x15161a, SA); }
    { // the cap: a high front, a shiny peak, a green band, a bone badge
      const g = new GB().lathe([[0, 0.1], [0.08, 0.104], [0.17, 0.09], [0.184, 0.076], [0.176, 0.058], [0.138, 0.03], [0.135, -0.02], [0.13, -0.022], [0.12, 0.02], [0, 0.04]].reverse(), 0x1a1d22, L, 34).torus(0.138, 0.0135, 0x0e0f11, { y: 0.004, rx: PI / 2, ...SA }, 7, 34).torus(0.14, 0.004, GN, { y: 0.022, rx: PI / 2, ...LI }, 5, 34);
      shell(g, (q, v) => { const a = q * 1.0, r = 0.132 + 0.085 * v * cos(q * 1.2); return [[sin(a) * r, -0.016 - 0.045 * v * v, cos(a) * r], [0, 1, 0.3]]; }, 14, 4, 0.007, 0x08090a, { ...GL, back: 1 }, 0.03); g.sphere(0.026, 0xd8d2c4, { y: 0.05, z: 0.158, sz: 0.4, sy: 1.1, ...GL }, 12, 8).rbox(0.07, 0.01, 0.008, 0.003, 0xd8d2c4, { y: 0.028, z: 0.146, rz: 0.5, ...GL }).rbox(0.07, 0.01, 0.008, 0.003, 0xd8d2c4, { y: 0.028, z: 0.146, rz: -0.5, ...GL }); put(h, g, { ...at(w.head(0, 0.15, -0.02)), rx: -0.1, rz: 0.12, s: hs * 0.98 }); }
    belt(w, u(1.03), 0.07, 0x15161a, GN, 0.06); strap(w, [[-0.16, u(1.56), 0.26], [-0.02, u(1.34), 0.34], [0.2, u(1.12), 0.3], [0.32, u(1.03), 0.06]], 0.045, 0x3a2a1c);
    skirts(w, { y: 1.02, open: 0.3, len: 0.82, wb: 1.55, rag: { c: CO, c2: 0x1d3320, tat: 0.03, grime: 0.45 } });
  },
  h5(w) {
    const { b, j, on, soft, sf } = w, u = j.up, t = on('chest'), LE = 0x17161a, S = { m: T.gloss, t: 0.8 };
    trousers(w, 0x39485a, { k: 0.022, end: 0.76 }); for (const [x, y] of [[0.24, 0.62], [-0.27, 0.7]]) { const s = x > 0 ? 1 : -1, { HI, KN } = J(w, s); shell(soft, (q, v) => round(w, HI, KN, 0.55, 0.78, 0.5, [s * 0.3, 0, 1], 0.3)(q, v), 6, 4, 0.03, 0x2a3440, L, 0.1); }
    jacket(w, LE, { k: 0.012, open: 0.5, lo: 1.0, o: S, th: 0.026 }); collar(w, LE, 0.11, 2.1, S);
    for (const s of [-1, 1]) { const P = wrap(w, s > 0 ? 0.5 : -0.86, s > 0 ? 0.86 : -0.5, u(1.02), u(1.58)); for (let i = 0; i < 9; i++) { const [p, n] = P(-s * 0.7, 0.05 + i * 0.112); put(t, new GB().sphere(0.013, TI, { sy: 0.6, ...M }, 10, 6), { ...at(off([p, n], 0.04)), d: n }); } }
    { const R = wrap(w, PI - 0.8, PI + 0.8, u(1.16), u(1.56)); for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI, [p, n] = R(cos(a) * 0.55, 0.5 + sin(a) * 0.36); put(t, new GB().sphere(0.012, TI, { sy: 0.6, ...M }, 8, 5), { ...at(off([p, n], 0.04)), d: n }); } }
    for (const [q, s] of SIDES) { const g = on('aU' + q), c = [s * (j.SH[0] - 0.01), j.SH[1] - 0.01, 0]; pressed(...c, 0.04); const P = dome(c, s, 0.2, -0.45, 0.95, 1.05, 1.1); shell(g, P, 12, 7, 0.024, LE, { ...S, back: 1 }); for (const [a, v] of [[-0.62, 0.3], [0, 0.22], [0.62, 0.3], [-0.36, 0.68], [0.36, 0.68]]) { const [p, n] = P(a, v); put(g, spike(0.024, 0.11), { ...at(off([p, n], 0.02)), d: n }); }
      const { EL, WR } = J(w, s), f = on('aF' + q); sleeve(f, EL, WR, 0.6, 0.98, 0.1, 0.086, LE, SA); for (let i = 0; i < 6; i++) for (const v of [0.68, 0.88]) { const a = i * PI / 3 + v * 3, [p, n] = limb(EL, WR, v, v, 0.112, 0.112, PI, PI, [s, 0, 0])(a / PI - 1, 0); put(f, spike(0.012, 0.045), { ...at(p), d: n }); } }
    { const y = u(0.98), N = 26; for (let i = 0; i < N; i++) { const a = -2.2 + (i / (N - 1)) * 3.4, q = sf([sin(a) * 0.4, y - 0.03 - 0.1 * abs(sin(i / (N - 1) * PI)), cos(a) * 0.4], 0.03); put(soft, new GB().torus(0.021, 0.006, 0xaab0b6, { sx: 1.35, ...M }, 5, 10), { ...at(q), ry: a, rx: i % 2 ? PI / 2 : 0.2 }); } soft.add(w.band(ring([0, y + 0.03, 0], [0, 1, 0], 0.4, 18), 0.06, 0.03, 60).geo, 0x241a14, SA); put(on('hips'), new GB().rbox(0.11, 0.075, 0.02, 0.012, BR, M, 2).sphere(0.02, 0x1a1a1a, { z: 0.012, sz: 0.4, ...GL }, 10, 6), at(sf([0, y + 0.03, 0.42], 0.035))); }
    { const h = on('head'), P = skull(w, 0.1, 0.62, 2.75); for (let i = 0; i < 17; i++) for (const q of [-1, 1, 0]) { const v = i / 16, [p, n] = P(q * 0.8, v), l = (0.12 + 0.07 * sin(v * PI)) * (q ? 0.86 : 1.06) * (0.9 + 0.2 * sin(i * 7.3 + q)), T0 = taperTube, tilt = -0.25 - 0.5 * v, e = [n[0] * l + q * 0.012, n[1] * l, n[2] * l + tilt * l]; T0(h, [p, [p[0] + e[0] * 0.5, p[1] + e[1] * 0.55, p[2] + e[2] * 0.4], [p[0] + e[0], p[1] + e[1], p[2] + e[2]]], 0.024, 0.003, i % 3 ? 0x35b81e : 0x57e22c, 7, 7); } }
    { const p = w.head(0.2, 0.16, -0.05); for (let k = 0; k < 3; k++) on('earL').torus(0.018, 0.0045, BR, { x: p[0] + 0.012 * k, y: p[1] - 0.045 * k, z: p[2], ry: 0.4, ...M }, 5, 14); } // rings in his ear
  },
  h6(w) {
    const { b, j, on, soft, sf } = w, hs = b.head, h = on('head'), t = on('belly'), na = sub(j.HP, j.NK), LE = 0x2e231a;
    for (const z of [j.zs * 0.9, j.zs * 0.15, j.zh * 0.62]) soft.add(w.band(ring([0, 0.68 * b.leg, z], [0, 0, 1], 0.5, 18), 0.075, 0.03, 60).geo, LE, SA);
    { const B = w.band(ring(mix(j.NK, j.HP, 0.35), na, 0.42, 16), 0.085, 0.04, 52); soft.add(B.geo, LE, SA); for (let i = 0; i < 52; i += 4) { const p = sf(B.pts[i], 0.045), o = sub(sf(B.pts[i], 0.12), p); put(soft, spike(0.027, 0.12), { ...at(p), d: o }); } }
    { const c = w.head(0, -0.05, 0.05 + 0.2 * b.hd.mz); h.add(w.band(ring(c, [0, -0.12, 1], 0.26, 14), 0.045 * hs, 0.02, 40).geo, 0x3a3e44, SA); const P = skull(w, 0.5, 0.45, 1.9); shell(h, P, 10, 9, 0.034, 0x33373d, { m: T.metal, t: 0.5 }); for (const v of [0.25, 0.55, 0.85]) { const [p, n] = P(0, v); put(h, spike(0.022, 0.09), { ...at(off([p, n], 0.03)), d: n }); } }
    { // plates over the shoulders and the rump, and between them the mortar
      for (const [z0, z1, a] of [[j.zs * 1.0, j.zs * 0.42, 1.15], [j.zs * 0.5, -0.02, 1.0], [j.zh * 0.55, j.zh * 1.1, 0.95]]) { const P = wrap(w, -a, a, z0, z1, 0.85, 1, 0.05); shell(soft, P, 16, 5, 0.045, 0x24282c); seam(soft, P, [[-0.92, 0.5], [-0.5, 0.56], [0, 0.6], [0.5, 0.56], [0.92, 0.5]], 0.045, GN, 0.008); }
      const y = 0.68 * b.leg + 0.36, z = -0.1, g = t; g.rbox(0.5, 0.09, 0.5, 0.03, GR, { y, z, ...SA }, 2).cyl(0.2, 0.22, 0.09, 0x2a2e33, { y: y + 0.08, z, ...M }, 26);
      for (const s of [-1, 1]) g.rbox(0.05, 0.26, 0.2, 0.014, GR, { x: s * 0.19, y: y + 0.22, z, ...SA });
      const A = 0.62, dy = sin(A), dz = cos(A), O = [0, y + 0.3, z]; for (const s of [-1, 1]) { const e = (d) => [s * 0.085, O[1] + dy * d, O[2] + dz * d]; put(g, new GB().lathe([[0.0, -0.22], [0.075, -0.22], [0.08, -0.16], [0.075, 0.1], [0.066, 0.14], [0.066, 0.5], [0.084, 0.53], [0.084, 0.6], [0.06, 0.6], [0.055, 0.5], [0, 0.45]], 0x33383e, SA, 22).cyl(0.05, 0.05, 0.02, GN, { y: 0.56, ...LI }, 18).torus(0.07, 0.008, GN, { y: 0.2, rx: PI / 2, ...LI }, 6, 22).torus(0.07, 0.008, GN, { y: 0.32, rx: PI / 2, ...LI }, 6, 22), { ...at(e(0)), d: [0, dy, dz] }); }
      for (const s of [-1, 1]) g.cyl(0.13, 0.13, 0.34, 0x2b3036, { x: s * 0.31, y: y + 0.16, z: z - 0.18, rx: PI / 2, ...SA }, 24).cyl(0.134, 0.134, 0.2, GN, { x: s * 0.31, y: y + 0.16, z: z - 0.18, rx: PI / 2, ...LI }, 24).torus(0.133, 0.016, 0x15181b, { x: s * 0.31, y: y + 0.16, z: z - 0.08, ...SA }, 6, 24).torus(0.133, 0.016, 0x15181b, { x: s * 0.31, y: y + 0.16, z: z - 0.28, ...SA }, 6, 24).torus(0.133, 0.012, 0x15181b, { x: s * 0.31, y: y + 0.16, z: z - 0.18, ...SA }, 6, 24).tube([[s * 0.31, y + 0.16, z], [s * 0.26, y + 0.28, z + 0.1], [s * 0.1, y + 0.3, z - 0.02]], 0.02, INK, SA, 12, 7); }
    for (const [q, s] of SIDES) { const { EL, WR, KN, HK } = J(w, s), P = limb(EL, WR, 0.0, 0.8, 0.115, 0.08, 1.4, 1.1, [s * 0.3, 0, 1]); shell(on('aF' + q), P, 8, 6, 0.028, 0x24282c); seam(on('aF' + q), P, [[0, 0.15], [0, 0.5], [0, 0.85]], 0.028, GN, 0.008); sleeve(on('lS' + q), KN, HK, 0.4, 0.9, 0.1, 0.07, LE, SA); }
    for (const i of [1, 3]) tailBand(w, i, 0, 0x24282c, GN);
  },
  h7(w) {
    const { b, j, on, soft, sf } = w, u = j.up, hs = b.head, h = on('head'), t = on('chest'), CL = 0x2f352b;
    { // the hood: a deep cowl from the brow over the ears to the shoulders
const P = (q, v) => { const a = q * (2.05 + 0.25 * v), k = 0.5 + 0.5 * cos(a), r = 0.185 + 0.035 * sin(v * PI) + 0.012 * sin(v * 11 + q * 5) + 0.05 * v * (1 - k), x = sin(a) * r * 1.04, y = 0.03 + r * cos(a) * 1.02 + 0.03 * k * (1 - v) - 0.1 * v * v, z = 0.115 + 0.035 * k - 0.36 * v - 0.03 * (1 - k); return [w.head(x, y, z), [sin(a), cos(a), -0.3 * v]]; };
      shell(h, P, 30, 14, 0.016, CL, { m: T.plain, back: 1 }, 0.015); const rim = []; for (let i = 0; i <= 24; i++) rim.push(P((i / 24) * 2 - 1, 0)[0]); h.tube(rim, 0.015 * hs, 0x232820, L, 60, 7); }
    { const s = 1, e = HD.eye, d = [s * sin(HD.ry), 0.12, cos(HD.ry)]; put(h, new GB().cyl(0.06, 0.074, 0.075, 0x22262b, { y: 0.03, ...SA }, 22).torus(0.058, 0.009, TI, { y: 0.07, rx: PI / 2, ...M }, 7, 24).sphere(0.052, GN, { y: 0.062, sy: 0.45, ...LI }, 18, 9).rbox(0.03, 0.05, 0.05, 0.008, GR, { x: 0.065, y: 0.03, ...SA }), { ...at(w.head(s * (e[0] + 0.01), e[1], e[2] + 0.01)), d, s: hs }); }
    h.add(w.band(ring(w.head(0, 0.045, 0.02), [0, 0.2, 1], 0.24 * hs, 16), 0.024 * hs, 0.012, 44).geo, 0x201d1a, SA); { const mz = b.hd.mz; for (const z of [0.16, 0.2, 0.24]) h.add(w.band(ring(w.head(0, -0.05, z * mz + 0.03), [0, -0.1 - (z - 0.2) * 3, 1], 0.2, 14), 0.045 * hs, 0.012, 40).geo, 0x3a3c34, L); } // cloth wound round his muzzle
    trousers(w, 0x24261f, { k: 0.02, end: 0.7 }); jacket(w, 0x2a2c26, { k: 0.018, open: 0.02, lo: 0.95 }); sleeves(w, 0x2a2c26, { k: 0.02, end: 0.5 });
    for (const [q, s] of SIDES) { const { EL, WR, KN, HK } = J(w, s); for (let i = 0; i < 6; i++) hoop(on('aF' + q), EL, WR, 0.5 + i * 0.095, 0.08 - i * 0.004, 0.014, i % 2 ? 0x6a655a : 0x57534a, L); for (let i = 0; i < 5; i++) hoop(on('lS' + q), KN, HK, 0.62 + i * 0.09, 0.078 - i * 0.004, 0.014, i % 2 ? 0x57534a : 0x454239, L); }
    strap(w, [[0.24, u(1.6), 0.12], [0.1, u(1.44), 0.3], [-0.08, u(1.24), 0.3], [-0.26, u(1.04), 0.14]], 0.06, 0x2a1f16, { n: 5, g: () => new GB().rbox(0.07, 0.085, 0.045, 0.012, 0x3c4034, SA, 2) }); belt(w, u(1.0), 0.06, 0x1d1a16, GN, 0.05);
    w.cloth({ nx: 11, ny: 13, w: 0.62, wb: 1.5, len: 1.45, slit: 0.5, wind: 1.4, col: [['chest', 0.29], ['belly', 0.27], ['hips', 0.27], ['lTL', 0.16], ['lTR', 0.16], ['aUL', 0.12], ['aUR', 0.12]], c: CL, trim: 0, tat: 0, b: 0, rag: { c: 0x2b3127, c2: 0x181a15, tat: 0.2, grime: 0.6, vent: [0.045, 0.5] }, pin: (q, sk, out) => { const x = (q - 0.5) * 0.62; sk.at(sk.id.chest, x, u(1.63) - 0.28 * x * x, -0.27 + 0.75 * x * x, out); } });
  },
  h8(w) {
    const { b, j, on, soft, sf } = w, u = j.up, t = on('chest'), OL = 0x3b4230;
    trousers(w, 0x2b2e2a, { k: 0.022, end: 0.82, top: 1.07 }); jacket(w, 0x34382f, { k: 0.014, open: 0.01, lo: 0.92 }); sleeves(w, 0x34382f, { k: 0.018, end: 0.6 });
    { const P = wrap(w, -1.0, 1.0, u(1.08), u(1.56), 0.85, 0.9), R = wrap(w, PI - 1.0, PI + 1.0, u(1.08), u(1.58), 0.85, 0.9); shell(t, P, 16, 8, 0.05, 0x191c1b); shell(t, R, 16, 8, 0.05, 0x191c1b);
      for (const q of [-0.62, -0.2, 0.22, 0.64]) { const [p, n] = P(q, 0.22); put(t, new GB().rbox(0.085, 0.14, 0.055, 0.014, OL, SA, 2).rbox(0.086, 0.035, 0.062, 0.008, 0x2b3024, { y: 0.05, ...SA }).sphere(0.006, TI, { y: 0.04, z: 0.032, ...M }, 6, 4), { ...at(off([p, n], 0.07)), d: [0, 1, 0], f: n }); }
      { const [p, n] = P(-0.45, 0.7); put(t, new GB().rbox(0.07, 0.12, 0.04, 0.01, GR, SA).cyl(0.005, 0.005, 0.16, 0x0c0d0e, { x: 0.025, y: 0.12, ...L }, 5).cyl(0.007, 0.007, 0.006, GN, { x: -0.015, y: 0.03, z: 0.022, rx: PI / 2, ...LI }, 8), { ...at(off([p, n], 0.065)), d: [0, 1, 0], f: n }); } seam(t, P, [[0.2, 0.72], [0.45, 0.72], [0.7, 0.72]], 0.05, GN, 0.007); { const y = u(1.36), z = -0.4; t.rbox(0.36, 0.34, 0.16, 0.04, OL, { y, z, ...SA }, 2).rbox(0.38, 0.07, 0.18, 0.02, 0x2b3024, { y: y + 0.13, z, ...SA }).cyl(0.055, 0.055, 0.42, 0x4a4c40, { y: y + 0.24, z: z + 0.03, rz: PI / 2, ...L }, 16); } }
    belt(w, u(0.99), 0.08, 0x191c1b, GN, 0.07);
    for (const [q, s] of SIDES) { const { EL, WR, KN, HK } = J(w, s); shell(on('lS' + q), limb(KN, HK, -0.14, 0.22, 0.12, 0.112, 1.0, 0.8, [s * 0.3, 0.2, 1]), 7, 4, 0.026, 0x191c1b); shell(on('aF' + q), limb(EL, WR, -0.12, 0.22, 0.12, 0.11, 0.95, 0.8, [s * 0.4, 0, -1]), 7, 4, 0.024, 0x191c1b); sleeve(on('aH' + q), WR, J(w, s).HT, 0.0, 0.5, 0.078, 0.086, 0x1b1c1e, SA); }
    helmet(w, 0x3b4230, GN); { const c = w.head(0, 0.0, 0.03); on('head').add(w.band(ring(c, [0, 0.3, 1], 0.26 * b.head, 16), 0.022 * b.head, 0.012, 44).geo, 0x2a251c, SA); }
  },
  h9(w) {
    const { b, j, on, soft, sf } = w, hs = b.head, h = on('head'), t = on('chest'), na = sub(j.HP, j.NK);
    { const P = wrap(w, -1.0, 1.0, j.zs * 1.05, j.zh * 0.35, 0.8, 1, 0.04); shell(soft, P, 16, 12, 0.032, INK); for (const s of [-1, 1]) seam(soft, P, [[s * 0.9, 0.06], [s * 0.86, 0.5], [s * 0.9, 0.94]], 0.032, GN, 0.008); for (let i = 0; i < 4; i++) { const [p, n] = P(0, 0.14 + i * 0.24); put(soft, new GB().ext([[-0.05, 0], [0.05, 0], [0.02, 0.1], [-0.07, 0.13]], 0.022, GR, { ry: PI / 2, ...SA }, 0.004, 1), { ...at(off([p, n], 0.026)), d: n, f: [1, 0, 0] }); } }
    for (const z of [j.zs * 0.72, j.zh * 0.25]) soft.add(w.band(ring([0, 0.68 * b.leg, z], [0, 0, 1], 0.36, 16), 0.05, 0.02, 44).geo, 0x24272b, SA); soft.add(w.band(ring(mix(j.NK, j.HP, 0.4), na, 0.3, 16), 0.06, 0.03, 44).geo, INK, SA);
    { const P = skull(w, 0.56, 0.3, 1.9); shell(h, P, 12, 9, 0.026, INK); seam(h, P, [[0, 0.05], [0, 0.4], [0, 0.95]], 0.026, GN, 0.006); }
    for (const s of [-1, 1]) { const p = sf([s * 0.5, 0.74 * b.leg, j.zs * 0.35], 0.07); t.rbox(0.09, 0.13, 0.36, 0.02, GR, { x: p[0], y: p[1], z: p[2], ...SA }, 2).rbox(0.1, 0.05, 0.12, 0.01, 0x2a2e33, { x: p[0], y: p[1] - 0.08, z: p[2] - 0.04, ...M }); for (const [dx, dy] of [[0.022, 0.024], [-0.022, 0.024], [0, -0.02]]) t.cyl(0.0125, 0.0125, 0.46, 0x3a4047, { x: p[0] + dx, y: p[1] + dy, z: p[2] + 0.38, rx: PI / 2, ...M }, 10); t.cyl(0.044, 0.044, 0.05, GR, { x: p[0], y: p[1] + 0.008, z: p[2] + 0.52, rx: PI / 2, ...SA }, 16).cyl(0.046, 0.046, 0.014, GN, { x: p[0], y: p[1] + 0.008, z: p[2] + 0.44, rx: PI / 2, ...LI }, 16); }
    for (const [q, s] of SIDES) { const { EL, WR, KN, HK } = J(w, s); sleeve(on('aF' + q), EL, WR, 0.25, 0.9, 0.07, 0.048, INK, SA); hoop(on('aF' + q), EL, WR, 0.4, 0.069, 0.0055, GN, LI); sleeve(on('lS' + q), KN, HK, 0.4, 0.94, 0.078, 0.052, INK, SA); hoop(on('lS' + q), KN, HK, 0.55, 0.074, 0.0055, GN, LI); }
    for (const i of [2, 4]) tailBand(w, i, 0, INK, GN);
  },
});

// ---------------------------------------------------------------- the weapons. Barrel along +z, the right hand's grip at 0; L where the left hand holds it, m the muzzle
const GUN = {
  rifle() { const g = new GB(), l = new GB();
    g.rbox(0.058, 0.115, 0.36, 0.014, 0x1b1e22, { y: 0.075, z: 0.05, ...SA }, 2).rbox(0.05, 0.075, 0.3, 0.012, 0x262a2f, { y: 0.082, z: 0.36, ...SA }, 2).cyl(0.0145, 0.0145, 0.34, 0x4a5058, { y: 0.088, z: 0.64, rx: PI / 2, ...M }, 12).lathe([[0.016, 0], [0.026, 0.006], [0.026, 0.1], [0.019, 0.11], [0.012, 0.11]], 0x2a2e33, { y: 0.088, z: 0.8, rx: PI / 2, ...SA }, 14)
      .ext([[-0.03, 0.01], [0.03, 0.02], [0.005, -0.12], [-0.05, -0.115]], 0.04, 0x15171a, { z: -0.0, ...L }, 0.008).ext([[0.1, 0.03], [0.18, 0.03], [0.215, -0.2], [0.13, -0.215]], 0.036, 0x20242a, SA, 0.006).ext([[-0.13, 0.11], [-0.13, 0.05], [-0.4, -0.02], [-0.42, 0.1], [-0.36, 0.115]], 0.04, 0x1d2025, SA, 0.01)
      .rbox(0.03, 0.02, 0.5, 0.004, 0x33383e, { y: 0.142, z: 0.14, ...M }).cyl(0.03, 0.03, 0.2, 0x15181b, { y: 0.19, z: 0.06, rx: PI / 2, ...SA }, 18).cyl(0.036, 0.032, 0.05, 0x15181b, { y: 0.19, z: 0.17, rx: PI / 2, ...SA }, 18).rbox(0.02, 0.04, 0.05, 0.004, 0x2a2e33, { y: 0.16, z: 0.06, ...M });
    for (let i = 0; i < 5; i++) g.rbox(0.054, 0.02, 0.022, 0.004, 0x0b0c0d, { y: 0.095, z: 0.27 + i * 0.045, ...L });
    l.cyl(0.028, 0.028, 0.004, GN, { y: 0.19, z: 0.197, rx: PI / 2 }, 16).box(0.0605, 0.01, 0.2, GN, { y: 0.1, z: 0.05 }).ext([[0.135, -0.03], [0.17, -0.03], [0.185, -0.13], [0.15, -0.135]], 0.039, GN, {}, 0.001, 1); return { g, l, L: [0, 0.045, 0.36], m: [0, 0.088, 0.92], stock: [0, 0.06, -0.38] }; },
  shot() { const g = new GB(), l = new GB();
    g.rbox(0.062, 0.1, 0.26, 0.014, 0x3a3e44, { y: 0.07, z: 0.04, m: T.metal, t: 0.5 }, 2); for (const s of [-1, 1]) g.cyl(0.021, 0.021, 0.66, 0x4c535b, { x: s * 0.021, y: 0.098, z: 0.48, rx: PI / 2, ...M }, 14).cyl(0.0155, 0.0155, 0.004, 0x060606, { x: s * 0.021, y: 0.098, z: 0.812, rx: PI / 2, ...L }, 12);
    g.cyl(0.018, 0.018, 0.5, 0x2a2e33, { y: 0.055, z: 0.4, rx: PI / 2, ...M }, 12).rbox(0.07, 0.066, 0.2, 0.02, 0x6a4426, { y: 0.054, z: 0.4, m: T.wood }, 2).ext([[0.02, 0.05], [-0.06, 0.09], [-0.3, 0.05], [-0.36, -0.1], [-0.28, -0.12], [-0.05, 0.0]], 0.05, 0x6a4426, { m: T.wood }, 0.014).ext([[-0.03, 0.02], [0.03, 0.02], [0.005, -0.1], [-0.045, -0.1]], 0.042, 0x6a4426, { m: T.wood }, 0.01).torus(0.032, 0.005, 0x2a2e33, { y: 0.0, z: 0.055, ry: PI / 2, ...M }, 5, 14);
    for (let i = 0; i < 4; i++) g.rbox(0.072, 0.008, 0.016, 0.002, 0x2a1a0e, { y: 0.054, z: 0.335 + i * 0.042, ...L }).cyl(0.012, 0.012, 0.055, 0x3f9a2a, { x: 0.044, y: 0.075, z: -0.04 + i * 0.045, ...L }, 10).cyl(0.0125, 0.0125, 0.014, BR, { x: 0.044, y: 0.05, z: -0.04 + i * 0.045, ...M }, 10); return { g, l, L: [0, 0.02, 0.4], m: [0, 0.098, 0.83], stock: [0, 0.0, -0.32] }; },
  mini() { const g = new GB(), l = new GB(), z0 = 0.3;
    g.cyl(0.105, 0.115, 0.32, 0x24282d, { y: 0.02, z: z0 - 0.06, rx: PI / 2, ...SA }, 26).cyl(0.085, 0.085, 0.1, 0x33383e, { y: 0.02, z: z0 - 0.27, rx: PI / 2, ...M }, 20).torus(0.112, 0.012, 0x15181b, { y: 0.02, z: z0 + 0.09, ...SA }, 7, 28);
    for (let i = 0; i < 6; i++) { const a = i * PI / 3 + 0.3; g.cyl(0.0165, 0.0165, 0.78, 0x565d66, { x: cos(a) * 0.056, y: 0.02 + sin(a) * 0.056, z: z0 + 0.48, rx: PI / 2, ...M }, 10).cyl(0.0105, 0.0105, 0.004, 0x050505, { x: cos(a) * 0.056, y: 0.02 + sin(a) * 0.056, z: z0 + 0.872, rx: PI / 2, ...L }, 8); }
    for (const z of [0.3, 0.56, 0.82]) g.cyl(0.084, 0.084, 0.03, 0x2a2e33, { y: 0.02, z: z0 + z, rx: PI / 2, ...SA }, 24); g.rbox(0.05, 0.05, 0.36, 0.012, 0x1b1e22, { y: 0.2, z: z0 + 0.0, ...SA }).rbox(0.035, 0.1, 0.035, 0.01, 0x1b1e22, { y: 0.15, z: z0 - 0.13, ...SA }).rbox(0.035, 0.1, 0.035, 0.01, 0x1b1e22, { y: 0.15, z: z0 + 0.12, ...SA }).rbox(0.044, 0.15, 0.055, 0.014, 0x15171a, { y: -0.02, z: -0.03, ...L }, 2);
    l.torus(0.107, 0.008, GN, { y: 0.02, z: z0 - 0.04 }, 6, 28).torus(0.107, 0.008, GN, { y: 0.02, z: z0 - 0.14 }, 6, 28); g.tube([[-0.1, -0.02, z0 - 0.1], [-0.2, -0.16, z0 - 0.12], [-0.24, -0.4, z0 - 0.3], [-0.16, -0.5, z0 - 0.5]], 0.034, 0x3a352a, SA, 22, 8); for (let i = 0; i < 9; i++) { const t = i / 8, x = -0.1 - 0.13 * sin(t * 2.4), y = -0.02 - 0.46 * t; g.cyl(0.011, 0.011, 0.09, BR, { x, y, z: z0 - 0.1 - 0.34 * t * t, rz: PI / 2, ...M }, 8); }
    return { g, l, L: [0, 0.2, z0], m: [0, 0.02, z0 + 0.9], stock: null, low: 1 }; },
  coil() { const g = new GB(), l = new GB(); // a long rifle with coils along its barrel
    g.rbox(0.05, 0.1, 0.42, 0.014, 0x1d2126, { y: 0.07, z: 0.02, ...SA }, 2).cyl(0.016, 0.016, 1.0, 0x59616b, { y: 0.09, z: 0.72, rx: PI / 2, ...M }, 12).ext([[-0.03, 0.01], [0.03, 0.02], [0.0, -0.12], [-0.05, -0.115]], 0.038, 0x15171a, L, 0.008).ext([[-0.18, 0.115], [-0.18, 0.06], [-0.46, -0.06], [-0.5, -0.04], [-0.5, 0.1], [-0.44, 0.115], [-0.42, 0.04], [-0.25, 0.085], [-0.24, 0.115]], 0.036, 0x24282d, SA, 0.007).rbox(0.04, 0.12, 0.09, 0.01, 0x20242a, { y: -0.01, z: 0.13, ...SA })
      .cyl(0.034, 0.034, 0.3, 0x15181b, { y: 0.19, z: 0.02, rx: PI / 2, ...SA }, 18).cyl(0.044, 0.036, 0.07, 0x15181b, { y: 0.19, z: 0.2, rx: PI / 2, ...SA }, 18).rbox(0.022, 0.05, 0.03, 0.004, 0x2a2e33, { y: 0.145, z: -0.06, ...M }).rbox(0.022, 0.05, 0.03, 0.004, 0x2a2e33, { y: 0.145, z: 0.1, ...M }).lathe([[0.018, 0], [0.036, 0.01], [0.036, 0.05], [0.026, 0.06], [0.036, 0.07], [0.036, 0.11], [0.014, 0.13]], 0x2a2e33, { y: 0.09, z: 1.2, rx: PI / 2, ...SA }, 14);
    for (let i = 0; i < 9; i++) { g.torus(0.032, 0.011, i % 3 ? 0xb06a34 : 0x2a2e33, { y: 0.09, z: 0.34 + i * 0.088, ...M }, 7, 20); if (i % 2 === 0) l.torus(0.029, 0.0055, GN, { y: 0.09, z: 0.384 + i * 0.088 }, 6, 20); } l.cyl(0.035, 0.035, 0.004, GN, { y: 0.19, z: 0.237, rx: PI / 2 }, 16).box(0.0525, 0.012, 0.18, GN, { y: 0.095, z: 0.03 }); for (const s of [-1, 1]) g.cyl(0.007, 0.007, 0.3, 0x3a4047, { x: s * 0.03, y: 0.055, z: 0.62, rx: PI / 2 + 0.05, ...M }, 7); return { g, l, L: [0, 0.055, 0.34], m: [0, 0.09, 1.34], stock: [0, 0.03, -0.46] }; },
  smg() { const g = new GB(), l = new GB();
    g.rbox(0.056, 0.1, 0.3, 0.014, 0x1d2024, { y: 0.07, z: 0.05, ...SA }, 2).cyl(0.021, 0.021, 0.16, 0x33383e, { y: 0.08, z: 0.27, rx: PI / 2, ...M }, 12).cyl(0.0135, 0.0135, 0.08, 0x59616b, { y: 0.08, z: 0.38, rx: PI / 2, ...M }, 10).ext([[-0.03, 0.02], [0.03, 0.02], [0.005, -0.11], [-0.045, -0.11]], 0.04, 0x15171a, L, 0.008).rbox(0.036, 0.22, 0.05, 0.008, 0x262a2f, { y: -0.06, z: 0.15, rx: -0.08, ...SA }).rbox(0.02, 0.014, 0.2, 0.004, 0x3a4047, { y: 0.1, z: -0.2, ...M }).rbox(0.03, 0.12, 0.022, 0.006, 0x24282d, { y: 0.06, z: -0.3, ...SA }).rbox(0.03, 0.03, 0.06, 0.006, 0x15181b, { y: 0.135, z: 0.06, ...SA });
    for (let i = 0; i < 4; i++) g.torus(0.0215, 0.004, 0x15181b, { y: 0.08, z: 0.215 + i * 0.034, ...SA }, 5, 14); l.box(0.0585, 0.008, 0.14, GN, { y: 0.092, z: 0.05 }).box(0.022, 0.022, 0.003, GN, { y: 0.137, z: 0.092 }); return { g, l, L: [0, 0.0, 0.17], m: [0, 0.08, 0.43], stock: [0, 0.07, -0.3] }; },
  acid(k = 1) { const g = new GB(), l = new GB(); // a glass drum of acid in a cage, a flared nozzle, a hose back to the tanks
    g.cyl(0.05, 0.05, 0.2, 0x24282d, { y: 0.06, z: -0.02, rx: PI / 2, ...SA }, 18).cyl(0.104, 0.104, 0.05, 0x2a2e33, { y: 0.06, z: 0.1, rx: PI / 2, ...SA }, 26).cyl(0.104, 0.104, 0.05, 0x2a2e33, { y: 0.06, z: 0.36, rx: PI / 2, ...SA }, 26).lathe([[0.04, 0], [0.05, 0.02], [0.044, 0.16], [0.04, 0.22], [0.058, 0.3], [0.082, 0.36], [0.086, 0.38], [0.07, 0.385], [0.046, 0.3], [0, 0.28]], 0x33383e, { y: 0.06, z: 0.38, rx: PI / 2, ...SA }, 24);
    for (let i = 0; i < 6; i++) { const a = i * PI / 3; g.cyl(0.0085, 0.0085, 0.25, 0x59616b, { x: cos(a) * 0.1, y: 0.06 + sin(a) * 0.1, z: 0.23, rx: PI / 2, ...M }, 8); }
    g.ext([[-0.03, 0.02], [0.03, 0.02], [0.005, -0.11], [-0.045, -0.11]], 0.042, 0x15171a, L, 0.008).rbox(0.035, 0.03, 0.2, 0.01, 0x1b1e22, { y: 0.19, z: 0.22, ...SA }).torus(0.036, 0.007, 0xb02a1a, { x: 0.075, y: 0.075, z: 0.02, ry: PI / 2, ...SA }, 6, 18).cyl(0.026, 0.026, 0.014, 0xd8d8d0, { x: -0.06, y: 0.09, z: 0.02, rz: PI / 2, ...GL }, 16).tube([[0, 0.05, -0.12], [0.03, 0.0, -0.26], [0.09, -0.06, -0.4], [0.1, 0.02, -0.56]], 0.024, 0x0e0f11, SA, 18, 8);
    l.cyl(0.086, 0.086, 0.21, GN, { y: 0.06, z: 0.23, rx: PI / 2 }, 24).torus(0.07, 0.007, GN, { y: 0.06, z: 0.755 }, 6, 22).cyl(0.05, 0.05, 0.01, 0xb8ff90, { y: 0.06, z: 0.69, rx: PI / 2 }, 16); return { g, l, L: [0, 0.165, 0.24], m: [0, 0.06, 0.8], stock: null, low: 1, over: 1 }; },
};

const GM = {}; let lit, glo;
function gunMesh(kind) {
  const q = (GM[kind] ||= GUN[kind]()), r = new Group(); lit ||= worldMat({ char: 1 }); glo ||= glowMat({ color: hdr(0xffffff, 2.2) });
  q.b ||= q.g.dry(0).build(); q.w ||= q.l.build(); const b = new Mesh(q.b, lit); b.castShadow = b.receiveShadow = true; r.add(b, new Mesh(q.w, glo)); r.spec = q; return r;
}

// ---------------------------------------------------------------- one of them, s its size; what it moves by is royalmove.js's
export function makeBig(kind, gun, s, lite) {
  const m = makeRoyal(kind, undefined, lite), b = { m, kind, gun: gun && gunMesh(gun), B: {}, cd: {}, phase: 1, hitT: 0, child: s * 9, u: 1, act: null, state: 'fight', layer: 'surface', x: 0, z: 0, yaw: 0, aim: [0, 0], big: true };
  m.root.scale.setScalar(s); m.root.visible = false; for (const c of m.cloths) c.mesh.material = rag(c.o.rag);
  if (gun) m.rig.add(b.gun);
  return b;
}
const V = [0, 1, 2, 3].map(() => new Vector3()), EU = new Euler(), BACK = new Vector3(0, 0, -1);
// a hand (s 1 left, -1 right) at p, pointing along `al`, its back towards `f`; pole: where the elbow goes (all in the body's own space)
function reach(R, s, p, al, f, pole) {
  const sk = R.sk, { HT, WR } = R.b.j, i = sk.id[s > 0 ? 'aUL' : 'aUR'], bd = V3([s * (HT[0] - WR[0]), HT[1] - WR[1], HT[2] - WR[2]]);
  sk.one(i); sk.ik(i, p, pole.normalize(), BACK); frame(sk.Q[i + 2], bd, V3([s, 0, 0]), al, f);
}
// both hands on the weapon: it lies at the shoulder (a heavy one at the hip) and points where the rat aims: b.aim [yaw, pitch] from its own front
export function hold(b) {
  const R = b.m, sk = R.sk, B = R.b, j = B.j, g = b.gun, S = g.spec, k = g.scale.x, q = g.quaternion, sh = V[0], on = (a) => V3(a).multiplyScalar(k).applyQuaternion(q);
  if (S.stock) sh.set(-(j.SH[0] - 0.1 * B.sh), j.up(1.5), 0.2 * B.chest); else sh.set(-(j.SH[0] - 0.02), j.up(1.12), 0.12 + 0.16 * B.belly);
  sk.at(sk.id.chest, sh.x, sh.y, sh.z, sh); q.setFromEuler(EU.set(-b.aim[1], b.aim[0], 0, 'YXZ')); g.position.copy(sh).sub(on(S.stock || [0, 0, -0.05]));
  const w = (x, y, z) => V3([x, y, z]).applyQuaternion(q);
  // (the right hand down the grip; the left one under the barrel, or from above on a handle)
  for (const s of [1, -1]) {
    const al = (s < 0 ? w(0.12, -0.62, 0.55) : S.over ? w(-0.6, -0.5, 0.5) : w(-0.55, 0.45, 0.45)).normalize();
    reach(R, s, on(s > 0 ? S.L : [0, -0.05, -0.01]).add(g.position).addScaledVector(al, -0.1 * B.hand), al, s < 0 ? w(-1, 0, 0) : S.over ? w(0, 1, 0) : w(0.4, -1, 0), V[3].set(s < 0 ? -0.9 : 0.35, -0.75, -0.25));
  }
  sk.push();
}
// the end of its barrel, in the street
export function muzzle(b, out) { const m = b.gun.spec.m; b.m.root.updateMatrixWorld(true); return out.set(...m).applyMatrix4(b.gun.matrixWorld); }
// its hands on something: L and R are points in the street (or null)
export function grab(b, pts, out = 0.8, down = -0.7) {
  const R = b.m, sk = R.sk; R.root.updateMatrixWorld(true);
  pts.forEach((p, n) => { if (!p) return; const s = n ? -1 : 1, q = R.rig.worldToLocal(V3(p)); sk.one(sk.id[s > 0 ? 'aUL' : 'aUR']); const al = q.clone().sub(sk.T[sk.id[s > 0 ? 'aUL' : 'aUR']]).normalize(); reach(R, s, q.addScaledVector(al, -0.12 * R.b.hand), al, V3([0, 0.25, -1]), V3([s * out, down, -0.35])); });
  sk.push();
}
