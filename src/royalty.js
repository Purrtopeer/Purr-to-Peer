// (v52) The royal family dressed: what each of them wears, and how their bodies are put together (ratfolk.js sculpts them,
// royalmove.js moves them). makeRoyal(id) gives the model at once with its gear; the skin and hair come when its sculpt is
// done in the background (creatures.js royalJobs).
import { Group, Mesh, Vector3, Vector4, Matrix4, Matrix3, Quaternion, Euler, Color } from 'three';
import { GB, off, plate } from './geo.js';
import { onSurface } from './sdf.js';
import { Skel, Tail, Cloth, clothMat, gearGeo, gearSkin, furSkin, shellMesh, shellGeo, blank, eyePair, frame } from './rig.js';
import { FOLK, HD, folkSteps, bipedSkel, quadSkel, bipedField, quadField, handTips, toeTips } from './ratfolk.js';
import { claws, keyHalfGeo, headsetGeo, taperTube, bandOn, folkJob } from './creatures.js';
import { glowMat, hdr, T, worldMat } from './gfx.js';
import { PAL } from './config.js';

const { sin, cos, PI, abs, hypot, max, min } = Math, M = { m: T.metal }, L = { m: T.plain }, GL = { m: T.gloss };
const _m = new Matrix4(), _n = new Matrix3(), _v = new Vector3(), _q = new Quaternion(), _e = new Euler(), _p = new Vector3(), _s = new Vector3(), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
// add everything in `src` to `dst`, placed by o { x, y, z, rx, ry, rz, s } (or with +y turned along o.d)
function put(dst, src, o = {}) {
  if (o.f) frame(_q, Y, Z, new Vector3(...o.d), new Vector3(...o.f)); else if (o.d) _q.setFromUnitVectors(Y, _v.set(...o.d).normalize()); else _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'));
  _m.compose(_p.set(o.x || 0, o.y || 0, o.z || 0), _q, _s.setScalar(o.s ?? 1)); _n.getNormalMatrix(_m);
  const off = dst.vc;
  for (let i = 0; i < src.vc; i++) { _v.fromArray(src.pos, i * 3).applyMatrix4(_m); dst.pos.push(_v.x, _v.y, _v.z); _v.fromArray(src.nor, i * 3).applyMatrix3(_n).normalize(); dst.nor.push(_v.x, _v.y, _v.z); dst.col.push(src.col[i * 3], src.col[i * 3 + 1], src.col[i * 3 + 2]); dst.mat.push(src.mat[i]); dst.tint.push(src.tint[i] || 0); }
  for (const i of src.idx) dst.idx.push(i + off);
  dst.vc += src.vc; return dst;
}
const at = (q) => ({ x: q[0], y: q[1], z: q[2] }), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), sub = (a, b) => a.map((v, i) => v - b[i]);
// a ring of guide points round an axis through c (for a band laid on the body)
function ring(c, ax, r, n = 14, r2 = r) { _v.set(...ax).normalize(); const e1 = new Vector3(1, 0, 0).addScaledVector(_v, -_v.x).normalize(), e2 = new Vector3().crossVectors(_v, e1), out = []; for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * PI - PI / 2; out.push([c[0] + e1.x * cos(a) * r + e2.x * sin(a) * r2, c[1] + e1.y * cos(a) * r + e2.y * sin(a) * r2, c[2] + e1.z * cos(a) * r + e2.z * sin(a) * r2]); } return out; }
// a hoop on a limb: at share t of the way from a to b, radius r
const hoop = (g, a, b, t, r, th, col, o = M) => put(g, new GB().torus(r, th, col, { rx: PI / 2, ...o }, 8, 26), { ...at(mix(a, b, t)), d: sub(b, a) });
let HIDE = null; // (the one being dressed: where its hair is pressed flat)
const sleeve = (g, a, b, t0, t1, r0, r1, col, o = L) => { for (let i = 0; i <= 6; i++) { const q = mix(a, b, t0 + (t1 - t0) * (i / 6)), r = r0 + 0.02; HIDE.push(q[0], q[1], q[2], r * r); } return put(g, new GB().lathe([[r0 * 0.6, 0.01], [r0 * 0.97, 0], [r0, 0.004], [r0 * 1.03, 0.012], [r1 * 1.03, 0.988], [r1, 0.996], [r1 * 0.97, 1], [r1 * 0.6, 0.99]].map(([r, y]) => [r, (y - 0.5) * hypot(...sub(b, a)) * (t1 - t0)]), col, o, 22), { ...at(mix(a, b, (t0 + t1) / 2)), d: sub(b, a) }); };
// ---------------------------------------------------------------- (v55) the building blocks of gear from a closed lab: satin composite, white
// polymer, titanium, rubber, smoked glass, and light (material 20)
const SA = { m: T.gloss, t: 0.75 }, LI = { m: 20 }, GR = 0x23262c, G2 = 0x3d424b, TI = 0x98a2ad, WH = 0xdde1e4, BK = 0x111317;
// surfaces to lay plates on, u -1..1 across and v 0..1 along: each gives [a point, the way out]
const skin = (w, c, d) => { let r = 0.1, q; do { r += 0.04; q = [c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r]; } while (r < 0.8 && w.F(q) < 0); const p = w.sf(q, 0), o = w.sf(p, 0.05); return [p, sub(o, p).map((x) => x * 20)]; };
// the body: a0..a1 round it from the front (or, on all fours, from the spine), t0..t1 up it (or along it); the ends k0 and k1 times as wide
const wrap = (w, a0, a1, t0, t1, k0 = 1, k1 = 1, ch = 0) => (u, v) => { const a = (a0 + a1) / 2 + ((a1 - a0) / 2) * u * (k0 + (k1 - k0) * v), t = t0 + (t1 - t0) * v + ch * abs(u); return w.quad ? skin(w, [0, 0.68 * w.b.leg, t], [sin(a), cos(a), 0]) : skin(w, [0, t, 0.02], [sin(a), 0, cos(a)]); };
// a dome over a joint: f0..f1 from the top down its outer side (s), g0..g1 the half width front to back
const dome = (c, s, R, f0, f1, g0, g1) => (u, v) => { const f = f0 + (f1 - f0) * v, t = u * (g0 + (g1 - g0) * v), d = [s * sin(f) * cos(t), cos(f) * cos(t), sin(t)]; return [off([c, d], R), d]; };
// a limb from a to b: t0..t1 along it, radius r0..r1, w0 and w1 the half angle round it, facing d
const limb = (a, b, t0, t1, r0, r1, w0, w1, d) => { const x = new Vector3(...sub(b, a)).normalize(), e = new Vector3(...d).addScaledVector(x, -x.dot(new Vector3(...d))).normalize(), f = new Vector3().crossVectors(x, e); return (u, v) => { const g = u * (w0 + (w1 - w0) * v), n = e.clone().multiplyScalar(cos(g)).addScaledVector(f, sin(g)).toArray(); return [off([mix(a, b, t0 + (t1 - t0) * v), n], r0 + (r1 - r0) * v), n]; }; };
// a plate laid on one of these (geo.js), pressing the hair under it flat; o.back: closed behind as well (one that stands clear of the body)
const shell = (g, P, nu, nv, th, col, o = SA, e) => plate(g, P, nu, nv, th, col, o, e, !o.back && HIDE);
// a strip of light along a plate: [u, v] points, at height h
const seam = (g, P, uv, h, col, r = 0.006) => { const q = []; uv.forEach(([u, v], i) => { if (i) { const [a, b] = uv[i - 1]; for (let k = 1; k < 5; k++) q.push([a + (u - a) * k / 5, b + (v - b) * k / 5]); } q.push([u, v]); }); return g.tube(q.map(([u, v]) => off(P(u, v), h + r * 0.35)), r, col, LI, q.length * 2, 5); };
// a lab number in seven-segment light, w wide
const SEG = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d];
function digits(n, k, col) { const g = new GB(); [0, n].forEach((d, q) => { for (let i = 0; i < 7; i++) if (SEG[d] >> i & 1) { const [x, y, h] = [[0, 1, 0], [0.5, 0.5, 1], [0.5, -0.5, 1], [0, -1, 0], [-0.5, -0.5, 1], [-0.5, 0.5, 1], [0, 0, 0]][i]; g.rbox((h ? 0.2 : 0.8) * k, (h ? 0.8 : 0.2) * k, 0.006, 0.001, col, { x: (x + q * 1.6 - 0.8) * k, y: y * k, ...LI }); } }); return g; }
// a power cell: a core of light in a cage, l long along y
const cell = (r, l, col, cap = TI) => new GB().cyl(r * 0.78, r * 0.78, l * 0.8, col, { ...LI }, 14).cyl(r, r * 0.9, l * 0.16, cap, { y: l * 0.44, ...M }, 16).cyl(r * 0.9, r, l * 0.16, cap, { y: -l * 0.44, ...M }, 16).torus(r * 0.86, r * 0.16, BK, { rx: PI / 2, ...SA }, 6, 18);
// a flat blade with lit edges: its outline in (x, y), th thick
const pane = (pts, th, col, li, o = SA, r = 0.004) => new GB().ext(pts, th, col, { ry: PI / 2, ...o }, 0.003, 1).tube(pts.concat([pts[0]]).map(([x, y]) => [x, y, 0]).slice(1), r, li, LI, pts.length * 5, 5);
// fins standing on a ring, H their heights over an arc: a straight plate with a cut corner, a slit of light in each
function blades(g, R, arc, H, wd, col, li, lean = 0.12) { const n = H.length; H.forEach((h, i) => { const a = (arc > 6 ? i / n : n > 1 ? i / (n - 1) - 0.5 : 0) * arc, c = a > PI || a < 0 ? -1 : 1, f = new GB().ext([[-wd, -0.02], [wd, -0.02], [wd, h - wd * 1.1], [wd * 0.1, h], [-wd, h]].map(([x, y]) => [c * x, y]), 0.016, col, { ry: PI / 2, ...SA }, 0.004, 1).rbox(0.009, h * 0.55, 0.02, 0.002, li, { x: c * wd * 0.35, y: h * 0.42, ...LI }); put(g, f, { x: sin(a) * R, y: 0, z: cos(a) * R, ry: a, rx: lean }); }); return g; }

// ---------------------------------------------------------------- the wardrobe. w: { b, j, F, on(bone) -> GB in bind-pose space, soft (bends with
// the body), sf(point, out) a point on the skin, glow(bone, GB, material), cloth(o) , head(x, y, z) }
export const WEAR = {
  king(w) {
    const { b, j, sf, on, soft } = w, hs = b.head, u = j.up, A = 0xff0c30, t = on('chest');
    // the crown: the blades of a jammer array on a heavy ring, red light down each; it sits a little crooked
    { const g = new GB().lathe([[0.134, -0.025], [0.158, -0.025], [0.166, -0.005], [0.162, 0.04], [0.15, 0.052], [0.136, 0.048], [0.134, -0.025]], GR, SA, 44).torus(0.1655, 0.0055, A, { y: 0.018, rx: PI / 2, ...LI }, 6, 48);
      blades(g, 0.15, 2 * PI, [0.215, 0.13, 0.17, 0.11, 0.135, 0.1, 0.12, 0.1, 0.135, 0.11, 0.17, 0.13], 0.029, G2, A).torus(0.178, 0.0045, A, { y: 0.112, rx: PI / 2, ...LI }, 6, 48); put(on('head'), g, { ...at(w.head(0, 0.125, -0.045)), rx: -0.12, rz: 0.07, s: hs * 0.93 }); }
    // a high collar of armour round the back of the neck, lit along its rim
    { const P = (q, v) => { const a = PI + q * 2.25, k = 0.5 - 0.5 * cos(a), d = [sin(a), 0.25, cos(a)], r = 1 + 0.16 * v; return [[sin(a) * 0.33 * r, u(1.58) + (0.13 + 0.13 * k) * v, 0.02 + cos(a) * 0.3 * r], d]; }; shell(t, P, 24, 3, 0.03, GR, { ...SA, back: 1 }, 0.04); seam(t, P, [-0.95, -0.7, -0.45, -0.2, 0, 0.2, 0.45, 0.7, 0.95].map((q) => [q, 0.84]), 0.03, A, 0.0075); }
    // shoulders: three plates that slide over each other; on the left one the emitter that silences a street
    for (const s of [1, -1]) { const g = on(s > 0 ? 'aUL' : 'aUR'), c = [s * (j.SH[0] - 0.01), j.SH[1] - 0.01, 0]; HIDE.push(...c, 0.045);
      for (const [R, f0, f1, g0, g1] of [[0.215, 0.95, 1.7, 0.95, 0.6], [0.235, 0.42, 1.2, 1.12, 0.9], [0.256, -0.42, 0.62, 0.8, 1.15]]) { const P = dome(c, s, R, f0, f1, g0, g1); shell(g, P, 12, 6, 0.024, f0 < 0 ? GR : G2, { ...SA, back: 1 }); seam(g, P, [[-0.82, 0.86], [-0.4, 0.86], [0, 0.86], [0.4, 0.86], [0.82, 0.86]], 0.023, A); }
      if (s > 0) { const [p, n] = dome(c, s, 0.275, 0.0, 1, 1, 1)(0, 0.42), e = new GB().lathe([[0.0, 0], [0.105, 0], [0.112, 0.012], [0.106, 0.034], [0.09, 0.038], [0.082, 0.014], [0.0, 0.01]], BK, SA, 36).torus(0.099, 0.005, TI, { y: 0.038, rx: PI / 2, ...M }, 6, 36).cyl(0.034, 0.04, 0.03, G2, { y: 0.018, ...SA }, 6).cyl(0.022, 0.022, 0.008, A, { y: 0.034, ...LI }, 6); for (let q = 0; q < 12; q++) e.rbox(0.008, 0.012, 0.036, 0.002, q % 3 ? G2 : A, { x: sin(q * PI / 6) * 0.062, y: 0.018, z: cos(q * PI / 6) * 0.062, ry: q * PI / 6, ...(q % 3 ? SA : LI) }); put(g, e, { ...at(p), d: n }); } }
    // the breastplate, and on it, bezel lit, the medal he is so proud of: a bottle cap
    { const P = wrap(w, -0.95, 0.95, u(1.2), u(1.55), 0.6, 1); shell(t, P, 16, 6, 0.036, GR); for (const s of [-1, 1]) { shell(t, wrap(w, s > 0 ? 0.2 : -0.9, s > 0 ? 0.9 : -0.2, u(1.36), u(1.53), 0.8, 1), 6, 3, 0.052, G2); seam(t, P, [[s * 0.92, 0.3], [s * 0.6, 0.24], [s * 0.34, 0.3]], 0.036, A); }
      const p = off(P(0, 0.42), 0.05), R = 0.078, N = 21, cap = new GB().cyl(R * 0.9, R * 0.9, 0.016, 0xc02030, { y: 0.012, m: T.gloss }, 28).torus(R * 0.7, 0.004, 0xf0e2c0, { y: 0.021, rx: PI / 2, ...M }, 5, 26).lathe([[R * 0.86, 0.02], [R * 0.98, 0.012], [R * 1.05, -0.012], [R * 1.0, -0.014]], 0xc9ced3, M, N * 2);
      for (let i = 0; i < N; i++) { const a = (i / N) * 2 * PI; cap.rbox(0.008, 0.024, 0.01, 0.003, 0xaeb6be, { x: sin(a) * R * 1.03, y: 0, z: cos(a) * R * 1.03, ry: a, ...M }); }
      cap.ext(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.017 : 0.044, a = i * PI / 5; return [cos(a) * r, sin(a) * r]; }), 0.008, 0xf2c850, { y: 0.022, rz: PI / 2, ...M }, 0.002, 1);
      cap.torus(R * 1.3, 0.016, GR, { y: -0.012, rx: PI / 2, ...SA }, 8, 34).torus(R * 1.3, 0.005, A, { y: 0.005, rx: PI / 2, ...LI }, 6, 34); put(t, cap, { ...at(p), rx: PI / 2 - 0.16 }); }
    // ribs of rubber under it, a hard belt with modules and its power cell
    for (let i = 0; i < 2; i++) soft.add(w.band(ring([0, u(1.15 - i * 0.075), 0], [0, 1, 0], 0.4 * b.belly, 18), 0.062, 0.024, 60).geo, BK, L);
    belt(w, u(1.0), 0.1, BK, A, 0.1, 1);
    // plates on the hips, forearms and shins
    for (const s of [1, -1]) { const m = (q) => [s * q[0], q[1], q[2]], k = s > 0 ? 'L' : 'R';
      { const P = wrap(w, s > 0 ? 0.75 : -2.0, s > 0 ? 2.0 : -0.75, u(0.95), u(0.74), 1, 0.55); shell(soft, P, 8, 5, 0.034, GR); seam(soft, P, [[-0.55, 0.8], [0, 0.86], [0.55, 0.8]], 0.034, A); }
      { const g = on('aF' + k), E = m(j.EL), H = m(j.WR); sleeve(g, E, H, 0.4, 0.96, 0.11, 0.084, BK); const P = limb(E, H, 0.22, 0.98, 0.128, 0.09, 1.15, 0.95, [s, 0.2, 0.25]); shell(g, P, 8, 6, 0.022, GR); seam(g, P, [[0, 0.22], [0, 0.45], [0, 0.72]], 0.023, A, 0.008); hoop(g, E, H, 0.97, 0.09, 0.009, TI); }
      { const g = on('lS' + k), P = limb(m(j.KN), m(j.HK), 0.12, 0.92, 0.1, 0.07, 1.1, 0.9, [s * 0.35, 0.2, 1]); shell(g, P, 8, 5, 0.022, GR); seam(g, P, [[-0.4, 0.3], [0, 0.42], [0.4, 0.3]], 0.022, A); } }
    for (const i of [1, 3, 5]) tailBand(w, i, 0, G2, A);
    { const p = sf([-0.3 * b.hip, u(0.9), 0.36], 0.09); w.key(0, 'hips', p, [PI / 2, 0, PI / 2 + 0.3]); }
    // the pack across his shoulder blades that the cape hangs from, two vents glowing
    { const g = on('chest'), y = u(1.56), z = -0.33; g.rbox(0.5, 0.13, 0.13, 0.03, GR, { y, z, ...SA }, 2).rbox(0.3, 0.05, 0.15, 0.012, G2, { y: y + 0.07, z: z + 0.01, ...SA }); for (const s of [-1, 1]) put(g, new GB().lathe([[0.0, 0], [0.058, 0], [0.066, 0.02], [0.06, 0.05], [0.05, 0.054], [0.046, 0.03], [0.0, 0.028]], BK, SA, 28).torus(0.056, 0.005, TI, { y: 0.052, rx: PI / 2, ...M }, 6, 28).cyl(0.046, 0.046, 0.006, A, { y: 0.038, ...LI }, 24), { x: s * 0.17, y: y + 0.045, z: z - 0.045, d: [s * 0.18, 0.75, -0.65] }); }
    w.cloth({ nx: 9, ny: 10, w: 0.7, wb: 1.4, len: 1.5, slit: 0.6, col: [['chest', 0.37], ['belly', 0.36], ['hips', 0.34], ['lTL', 0.21], ['lTR', 0.21], ['aUL', 0.17], ['aUR', 0.17]], c: 0x1b1d23, c2: 0x3a0a12, trim: A, tat: 0.16, b: 0.03, pin: (q, sk, out) => { const x = (q - 0.5) * 0.62; sk.at(sk.id.chest, x, u(1.55) - 0.2 * x * x, -0.36 + 0.42 * x * x, out); } });
  },
  // Nrata: white polymer and honey-coloured glass, a cape and lines of light in cheese yellow (v58; violet before), and the acid she
  // spits in tanks on her back
  queen(w) {
    const { b, j, sf, on, soft } = w, hs = b.head, V = 0xffc436, AC = 0x18ff50, t = on('chest'), h = on('head'), na = sub(j.HP, j.NK), nk = (q) => mix(j.NK, j.HP, q);
    { const g = blades(new GB().torus(0.115, 0.012, WH, { rx: PI / 2, sy: 1, ...SA }, 8, 30, PI), 0.113, 2.5, [0.05, 0.08, 0.125, 0.19, 0.125, 0.08, 0.05], 0.016, 0xf7ad0c, V, -0.3); put(h, g, { ...at(w.head(0, 0.125, -0.03)), rx: -0.12, s: hs }); // the tiara, swept back, and a ring of light standing behind her ears
      put(h, new GB().torus(0.215, 0.0055, V, LI, 6, 56).torus(0.215, 0.012, WH, { rz: 2.0, ...SA }, 6, 20, 0.7).torus(0.215, 0.012, WH, { rz: 0.44, ...SA }, 6, 20, 0.7), { ...at(w.head(0, 0.16, -0.12)), rx: -0.45, s: hs }); }
    { const c = nk(-0.05); for (let i = -4; i <= 4; i++) { const a = i * 0.4, k = 1 - 0.05 * i * i, U = new Vector3(...na).normalize(), X = new Vector3(1, 0, 0), Q = new Vector3().crossVectors(X, U).multiplyScalar(-1), d = X.multiplyScalar(sin(a)).addScaledVector(Q, cos(a)).addScaledVector(U, 0.55); put(t, pane([[-0.03, 0.16], [0.03, 0.16], [0.07, 0.36 * k + 0.08], [0, 0.5 * k + 0.06], [-0.07, 0.36 * k + 0.08]], 0.01, 0xf7ad0c, V, { m: T.gloss, t: 0.1 }), { ...at(c), d: d.toArray(), f: na }); } // the hood: nine panes of smoked glass
      soft.add(w.band(ring(nk(0.1), na, 0.32, 16), 0.075, 0.03, 48).geo, WH, SA).add(w.band(ring(nk(0.42), na, 0.3, 16), 0.022, 0.026, 48).geo, V, LI); }
    { const p = sf([0, j.NK[1] - 0.14, j.NK[2] + 0.32], 0.05); put(t, cell(0.05, 0.13, AC, WH), { ...at(p), rz: PI / 2 }); w.key(1, 'chest', [p[0], p[1] - 0.15, p[2] - 0.005], [PI / 2, 0, PI / 2]); t.tube([[-0.05, p[1] - 0.03, p[2]], [-0.03, p[1] - 0.075, p[2]], [0.03, p[1] - 0.075, p[2]], [0.05, p[1] - 0.03, p[2]]], 0.007, BK, L, 14, 6).cyl(0.016, 0.016, 0.03, TI, { x: 0, y: p[1] - 0.085, z: p[2], ...M }, 10); // acid: at her throat and in two tanks, with hoses between
      for (const s of [1, -1]) { const q = off(wrap(w, s * 0.8, s * 0.81, j.zs * 0.62, j.zs * 0.63)(0, 0), 0.075); put(t, cell(0.062, 0.32, AC, WH), { ...at(q), rx: PI / 2 }); t.rbox(0.06, 0.05, 0.2, 0.012, GR, { x: q[0] * 0.8, y: q[1] - 0.05, z: q[2], ...SA }).tube([[q[0], q[1], q[2] + 0.17], [q[0] * 1.05, q[1] + 0.02, q[2] + 0.27], sf([s * 0.24, j.NK[1] + 0.02, j.NK[2] + 0.12], 0.04), [s * 0.075, p[1], p[2]]], 0.015, BK, L, 22, 7); } }
    for (let i = 0; i < 5; i++) { const z = 0.32 - i * 0.13, P = wrap(w, -0.62, 0.62, z, z - 0.135, 1, 0.8, 0.045); shell(soft, P, 6, 2, 0.03, i % 2 ? 0xc9ced6 : WH, SA, 0.1); seam(soft, P, [[0, 0.12], [0, 0.5], [0, 0.88]], 0.033, V, 0.009); }
    for (const [k, s] of [['L', 1], ['R', -1]]) { const m = (q) => [s * q[0], q[1], q[2]], f = on('aF' + k), l = on('lS' + k); sleeve(f, m(j.EL), m(j.WR), 0.42, 0.86, 0.068, 0.05, WH, SA); hoop(f, m(j.EL), m(j.WR), 0.5, 0.068, 0.0055, V, LI); sleeve(l, m(j.KN), m(j.HK), 0.5, 0.92, 0.078, 0.056, WH, SA); hoop(l, m(j.KN), m(j.HK), 0.6, 0.075, 0.0055, V, LI); }
    for (const i of [1, 3, 5]) tailBand(w, i, 0, WH, V);
    w.cloth({ nx: 9, ny: 8, w: 0.44, wb: 1.05, len: 1.0, flat: 1, slit: 0.4, lay: [0, -0.4, 1], wind: 0.6, col: [['belly', 0.29, 0, 0.09], ['hips', 0.335, 0, 0.06], ['lTL', 0.24], ['lTR', 0.24], ['t0', 0.1], ['t1', 0.08]], c: 0xffb90e, c2: 0xb87208, trim: V, tat: 0.1, b: 0.024, pin: backPin(w, 0.22, -0.34) });
  },
  // Bratla, 01: riot gear, bumpers for shoulders, a shock collar, stun bars over the knuckles
  c1(w) {
    const { b, j, sf, on, soft } = w, u = j.up, na = sub(j.HP, j.NK), A = 0xff2010, t = on('chest');
    { const B = w.band(ring(mix(j.NK, j.HP, 0.1), na, 0.42, 16), 0.1, 0.05, 56); soft.add(B.geo, BK, SA); for (let i = 0; i < 56; i += 4) { if (B.pts[i][2] > 0.12) continue; const p = sf(B.pts[i], 0.055), q = sub(sf(B.pts[i], 0.12), p); put(soft, new GB().rbox(0.05, 0.075, 0.014, 0.004, G2, SA).rbox(0.026, 0.045, 0.012, 0.002, i % 8 ? A : 0x6a1008, { z: 0.004, ...LI }), { ...at(p), d: na, f: q }); } }
    for (const s of [1, -1]) { const g = on(s > 0 ? 'aUL' : 'aUR'), c = [s * (j.SH[0] - 0.02), j.SH[1] - 0.03, 0]; HIDE.push(...c, 0.06); for (const [R, f0, f1, g0, g1, cl] of [[0.25, 0.85, 1.65, 0.9, 0.7, G2], [0.275, -0.45, 1.15, 0.95, 1.05, BK]]) shell(g, dome(c, s, R, f0, f1, g0, g1), 12, 8, 0.034, cl, { ...SA, back: 1 });
      const P = dome(c, s, 0.275, -0.45, 1.15, 0.95, 1.05); for (const v of [0.42, 0.58, 0.74]) seam(g, P, [[-0.5, v - 0.12], [0, v + 0.08], [0.5, v - 0.12]], 0.034, A, 0.009); for (const q of [-0.8, 0.8]) for (const v of [0.15, 0.85]) { const [p, n] = P(q, v); put(g, new GB().cyl(0.018, 0.02, 0.02, TI, M, 6), { ...at(off([p, n], 0.036)), d: n }); } }
    { const P = wrap(w, -1.0, 1.0, u(1.14), u(1.56), 0.72, 1); shell(t, P, 16, 8, 0.05, 0x1b1e25); const q = P(0, 0.62); put(t, new GB().rbox(0.2, 0.13, 0.03, 0.012, GR, SA).merge(digits(1, 0.038, A), 0, 0.017), { ...at(off(q, 0.052)), d: [0, 1, 0.1], f: q[1] }); for (const s of [-1, 1]) for (const v of [0.18, 0.32]) seam(t, P, [[s * 0.9, v + 0.12], [s * 0.5, v], [s * 0.14, v]], 0.05, A, 0.008);
      const R = wrap(w, PI - 0.85, PI + 0.85, u(1.18), u(1.56), 0.8, 1); shell(t, R, 14, 7, 0.046, 0x1b1e25); const r = R(0, 0.68); put(t, digits(1, 0.07, A), { ...at(off(r, 0.05)), d: [0, 1, -0.1], f: r[1] }); for (const s of [-1, 1]) seam(t, R, [[s * 0.85, 0.12], [s * 0.72, 0.5], [s * 0.85, 0.88]], 0.046, A); }
    belt(w, u(0.98), 0.1, BK, A, 0.1);
    for (const s of [1, -1]) { const m = (q) => [s * q[0], q[1], q[2]], k = s > 0 ? 'L' : 'R', g = on('aF' + k), f = on('aH' + k), E = m(j.EL), W = m(j.WR), H = m(j.HT);
      { const P = wrap(w, s > 0 ? 0.7 : -1.9, s > 0 ? 1.9 : -0.7, u(0.93), u(0.72), 1, 0.7); shell(soft, P, 8, 5, 0.04, 0x1b1e25); seam(soft, P, [[-0.5, 0.75], [0, 0.88], [0.5, 0.75]], 0.04, A); }
      sleeve(g, E, W, 0.36, 1.0, 0.124, 0.096, BK, SA); { const P = limb(E, W, 0.18, 0.98, 0.142, 0.104, 1.3, 1.1, [s, 0.2, 0.25]); shell(g, P, 9, 6, 0.028, GR); seam(g, P, [[-0.55, 0.3], [0, 0.18], [0.55, 0.3]], 0.028, A, 0.008); seam(g, P, [[-0.5, 0.52], [0, 0.4], [0.5, 0.52]], 0.028, A, 0.008); }
      sleeve(f, W, H, 0.05, 0.6, 0.09, 0.1, BK, SA); for (const q of [-1.5, -0.5, 0.5, 1.5]) { const [tip] = j.kn[q + 1.5]; put(f, new GB().rbox(0.042, 0.03, 0.05, 0.008, G2, SA).cyl(0.009, 0.009, 0.05, A, { y: 0.0, z: 0.028, rz: PI / 2, ...LI }, 8), { ...at(m(tip)), d: sub(H, W) }); }
      { const l = on('lS' + k), P = limb(m(j.KN), m(j.HK), -0.12, 0.9, 0.125, 0.08, 1.2, 0.9, [s * 0.3, 0.2, 1]); shell(l, P, 9, 6, 0.03, GR); seam(l, P, [[-0.5, 0.2], [0, 0.32], [0.5, 0.2]], 0.03, A, 0.008); } }
    for (const i of [0, 2, 4]) tailBand(w, i, 0, BK, A);
  },
  // Arata, 02: a tiara of light, rings of light round her neck, glass wings, white boots
  c2(w) {
    const { b, j, sf, on, soft } = w, hs = b.head, V = 0xffdc50, h = on('head'), na = sub(j.HP, j.NK), t = on('chest'), n = on('neck'), GX = { m: T.gloss, t: 0.05 };
    put(h, blades(new GB().torus(0.122, 0.009, WH, { rx: PI / 2, ...SA }, 8, 28, PI), 0.12, 2.3, [0.045, 0.075, 0.11, 0.17, 0.11, 0.075, 0.045], 0.015, 0xffd02a, V, -0.1).ico(0.018, 0xfff0b8, { y: 0.0, z: 0.13, sz: 0.6, ...LI }, 0), { ...at(w.head(0, 0.132, -0.03)), rx: -0.1, s: hs });
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) taperTube(h, [[0.128 + 0.006 * k, 0.088 - 0.006 * k, 0.176 - 0.016 * k], [0.158 + 0.008 * k, 0.108 - 0.004 * k, 0.196 - 0.018 * k], [0.176 + 0.01 * k, 0.134 - 0.006 * k, 0.2 - 0.022 * k]].map((q) => w.head(s * q[0], q[1], q[2])), 0.0032, 0.0008, 0x120c10, 5, 4);
    for (let k = 0; k < 3; k++) put(n, new GB().torus(0.2 + k * 0.022, k === 1 ? 0.0095 : 0.0055, k === 1 ? WH : V, { rx: PI / 2, ...(k === 1 ? SA : LI) }, 7, 48), { ...at(mix(j.NK, j.HP, 0.42 - 0.3 * k)), d: na });
    { const P = wrap(w, -0.5, 0.5, 0.34, 0.02, 0.7, 1, 0.05); shell(t, P, 8, 4, 0.04, WH); const q = P(0, 0.62); put(t, new GB().rbox(0.14, 0.09, 0.012, 0.008, BK, SA).merge(digits(2, 0.026, V), 0, 0.008), { ...at(off(q, 0.048)), d: [0, 0, 1], f: q[1] }); // the wing pack between her shoulders
      for (const s of [1, -1]) for (const [k, a] of [[1, 0.55], [0.68, 1.15]]) { const p = off(P(s * 0.7, 0.35 + (1 - k)), 0.05), out = [s * cos(a) * 0.9, sin(1.5 - a) * 0.75, -0.55 - (1 - k)], F = [s * 0.5, 0.5, 0.75]; put(t, pane([[-0.02, 0], [0.03, 0], [0.1 * k, 0.24 * k], [0.05, 0.46 * k], [-0.035, 0.3 * k]].map(([x, y]) => [s * x, y]), 0.008, 0xffd02a, V, GX), { ...at(p), d: out, f: F }); put(t, new GB().sphere(0.026, TI, M, 12, 8), at(p)); } }
    { const B = w.band(ring([0, 0.68 * b.leg, 0.02], [0, 0, 1], 0.36, 16), 0.032, 0.014, 44); soft.add(B.geo, WH, SA); const p = sf([0, j.NK[1] - 0.16, j.NK[2] + 0.36], 0.03); put(t, new GB().cyl(0.045, 0.05, 0.02, WH, SA, 6).cyl(0.026, 0.026, 0.01, V, { y: 0.012, ...LI }, 6), { ...at(p), d: [0, 0.2, 1] }); }
    for (const [k, s] of [['L', 1], ['R', -1]]) { const m = (q) => [s * q[0], q[1], q[2]], f = on('aF' + k), l = on('lS' + k); sleeve(f, m(j.EL), m(j.WR), 0.3, 0.92, 0.062, 0.04, WH, SA); sleeve(l, m(j.KN), m(j.HK), 0.4, 0.95, 0.07, 0.044, WH, SA); for (const q of [0.38, 0.78]) { hoop(f, m(j.EL), m(j.WR), q, 0.064 - 0.02 * q, 0.005, V, LI); hoop(l, m(j.KN), m(j.HK), q + 0.1, 0.074 - 0.028 * q, 0.005, V, LI); } }
    for (const i of [1, 3, 5]) tailBand(w, i, 0, WH, V);
  },
  // Hratu, 03: a blast vest with warning stripes, a visor pushed up, plasma charges across his chest, the big canister on his back
  c3(w) {
    const { b, j, sf, on, soft } = w, u = j.up, hs = b.head, h = on('head'), A = 0xff1c78, YE = 0xf0b414, t = on('chest');
    { const P = (q, v) => { const a = q * 1.05, g = w.head(sin(a) * 0.16, 0.1 + 0.075 * v, 0.012 + cos(a) * 0.15), p = sf(g, 0), o = sf(p, 0.05); return [p, sub(o, p).map((x) => x * 20)]; }; shell(h, P, 18, 4, 0.034, 0xd08a10, { m: T.gloss }, 0.05); seam(h, P, [-0.93, -0.5, 0, 0.5, 0.93].map((q) => [q, 0.08]), 0.032, A, 0.007); seam(h, P, [-0.93, -0.5, 0, 0.5, 0.93].map((q) => [q, 0.93]), 0.032, A, 0.004); const N = []; for (let i = 0; i <= 20; i++) { const a = 1.0 + (i / 20) * 4.28; N.push(w.head(sin(a) * 0.19, 0.12, -0.03 + cos(a) * 0.17)); } h.add(w.band(N, 0.03, 0.012, 30).geo, BK, L); }
    { const P = wrap(w, -1.0, 1.0, u(1.1), u(1.56), 0.7, 0.95); shell(t, P, 16, 8, 0.03, GR); for (let i = -5; i <= 5; i++) { const q = P(i * 0.165, 0.2); put(t, new GB().rbox(0.03, 0.075, 0.008, 0.002, i % 2 ? YE : BK, SA), { ...at(off(q, 0.034)), d: [0.5, 1, 0], f: q[1] }); } }
    { const bd = [[0.27, u(1.6), 0.12], [0.18, u(1.53), 0.34], [0.05, u(1.4), 0.4], [-0.09, u(1.25), 0.4], [-0.22, u(1.1), 0.32], [-0.32, u(1.0), 0.06]], B = w.band(bd, 0.1, 0.095, 40); soft.add(B.geo, BK, SA); for (let i = 0; i < 6; i++) { const p = sf(B.pts[5 + i * 5], 0.095), a = B.pts[4 + i * 5], c = B.pts[7 + i * 5], d = sub(c, a), q = [d[1], -d[0], 0], g = on(i < 3 ? 'chest' : 'belly'); put(g, cell(0.032, 0.17, i === 1 ? 0x30060f : A), { ...at(p), d: q }); if (i === 1) { const e = new GB().cyl(0.026, 0.026, 0.12, 0xffffff, {}, 12), f = new GB(); put(f, e, { ...at(p), d: q }); w.glow('chest', f, (w.spark = glowMat({ color: hdr(0xff1c78, 3) }))); } } }
    { const y = u(1.44), z = -0.36; t.cyl(0.115, 0.115, 0.34, GR, { y, z, rz: PI / 2, ...SA }, 28); for (const s of [-1, 1]) t.cyl(0.118, 0.118, 0.018, A, { x: s * 0.098, y, z, rz: PI / 2, ...LI }, 28).lathe([[0.0, 0.05], [0.06, 0.045], [0.112, 0.012], [0.121, -0.02], [0.121, -0.06], [0.115, -0.065]].reverse(), YE, { x: s * 0.18, y, z, rz: -s * PI / 2, ...SA }, 28).cyl(0.02, 0.026, 0.05, TI, { x: s * 0.09, y: y + 0.12, z, ...M }, 10).tube([[s * 0.09, y + 0.14, z], [s * 0.16, y + 0.22, z + 0.08], [s * 0.28, u(1.62), -0.1], [s * 0.36, u(1.54), 0.02]], 0.016, BK, L, 18, 7); put(t, digits(3, 0.046, A), { x: 0, y: y + 0.072, z: z - 0.088, d: [0, 0.78, 0.63], f: [0, 0.63, -0.78] }); }
    belt(w, u(1.0), 0.085, BK, A, 0.08);
    { const p = sf([0.36, u(0.94), 0.16], 0.07), g = on('hips'); for (let k = 0; k < 3; k++) g.sphere(0.044, G2, { x: p[0], y: p[1], z: p[2] - 0.07 + k * 0.085, ...SA }, 16, 10).torus(0.044, 0.007, A, { x: p[0], y: p[1], z: p[2] - 0.07 + k * 0.085, rx: PI / 2, ...LI }, 6, 20); }
    for (const s of [1, -1]) { const m = (q) => [s * q[0], q[1], q[2]], k = s > 0 ? 'L' : 'R', g = on('aF' + k), E = m(j.EL), W = m(j.WR); sleeve(g, E, W, 0.36, 1.0, 0.115, 0.08, BK, SA); const P = limb(E, W, 0.22, 0.98, 0.128, 0.09, 1.2, 1.0, [s, 0.25, 0.2]); shell(g, P, 9, 6, 0.026, GR); shell(g, limb(E, W, 0.3, 0.52, 0.146, 0.132, 0.95, 0.9, [s, 0.25, 0.2]), 8, 3, 0.02, YE); for (const v of [0.56, 0.68, 0.8]) seam(g, P, [[-0.45, v], [0.45, v]], 0.026, A, 0.008); hoop(g, E, W, 0.97, 0.094, 0.01, YE, SA); sleeve(on('aH' + k), W, m(j.HT), 0.0, 0.5, 0.078, 0.09, BK, SA);
      const l = on('lS' + k), Q = limb(m(j.KN), m(j.HK), 0.0, 0.9, 0.1, 0.066, 1.1, 0.9, [s * 0.3, 0.2, 1]); shell(l, Q, 8, 5, 0.022, GR); seam(l, Q, [[-0.45, 0.24], [0, 0.36], [0.45, 0.24]], 0.022, A); }
    for (const i of [1, 4, 6]) tailBand(w, i, 0, BK, A);
  },
  // Greata, 04: a sound-proof stealth suit, matte black, two ribbons of light behind her, the jammer flat on her back
  c4(w) {
    const { b, j, sf, on, soft } = w, hs = b.head, na = sub(j.HP, j.NK), A = 0xff5a08, h = on('head'), t = on('belly');
    { const c = w.head(0, -0.055, 0.02 + 0.2 * b.hd.mz); h.add(w.band(ring(c, [0, -0.12, 1], 0.2, 14), 0.2 * hs, 0.016, 40).geo, 0x16181d, SA).add(w.band(ring(w.head(0, -0.05, 0.075 + 0.2 * b.hd.mz), [0, -0.12, 1], 0.2, 14), 0.009, 0.02, 40).geo, A, LI); for (const s of [-1, 1]) put(h, new GB().cyl(0.03, 0.034, 0.03, G2, SA, 16).torus(0.02, 0.004, A, { y: 0.016, rx: PI / 2, ...LI }, 6, 16), { ...at(sf(w.head(s * 0.12, -0.09, 0.19), 0.02)), d: [s, -0.25, 0.3], s: hs }); }
    for (let k = 0; k < 4; k++) soft.add(w.band(ring(mix(j.NK, j.HP, 0.62 - k * 0.2), na, 0.31, 14), 0.074, 0.05 - (k % 2) * 0.012, 44).geo, k % 2 ? BK : 0x20232a, SA); soft.add(w.band(ring(mix(j.NK, j.HP, 0.12), na, 0.32, 14), 0.012, 0.064, 44).geo, A, LI);
    for (const z of [0.01, j.zh * 0.62]) { const B = w.band(ring([0, 0.68 * b.leg, z], [0, 0, 1], 0.36, 16), 0.045, 0.018, 44); soft.add(B.geo, BK, SA); }
    { const P = wrap(w, -0.62, 0.62, 0.36, -0.28, 0.6, 1, -0.06); shell(soft, P, 9, 7, 0.06, 0x1a1c22); const Q = wrap(w, -0.4, 0.4, 0.26, -0.18, 0.6, 1, -0.05); shell(soft, Q, 7, 5, 0.085, GR); for (const s of [-1, 1]) seam(soft, P, [[s * 0.92, 0.1], [s * 0.88, 0.5], [s * 0.92, 0.9]], 0.06, A);
      const q = Q(0, 0.3), c = off(q, 0.09); put(t, new GB().cyl(0.075, 0.082, 0.02, BK, SA, 30).torus(0.062, 0.004, A, { y: 0.011, rx: PI / 2, ...LI }, 6, 30).torus(0.04, 0.004, A, { y: 0.011, rx: PI / 2, ...LI }, 6, 24).sphere(0.022, G2, { y: 0.008, sy: 0.6, ...SA }, 12, 8), { ...at(c), d: q[1] }); const e = Q(0, 0.75); put(soft, digits(4, 0.026, A), { ...at(off(e, 0.088)), d: [0, 0, 1], f: e[1] });
      for (const s of [-1, 1]) { const a = off(P(s * 0.55, 0.62), 0.07); put(t, new GB().ext([[-0.03, 0], [0.03, 0], [0.012, 0.36], [-0.004, 0.38]], 0.012, G2, { ry: PI / 2, ...SA }, 0.003, 1).rbox(0.006, 0.26, 0.014, 0.001, A, { y: 0.15, ...LI }), { ...at(a), d: [s * 0.35, 0.85, -0.65], f: [s, 0.2, 0.4] }); } const g = new GB().ico(0.016, 0xffffff, at(off(Q(0, 0.02), 0.1)), 1); w.glow('belly', g, (w.led = glowMat({ color: hdr(A, 3) }))); }
    for (const s of [1, -1]) { const p = sf([s * 0.4, 0.72 * b.leg, j.zh * 0.4], 0.035); put(on('hips'), new GB().ext([[-0.2, -0.012], [-0.17, -0.035], [0.12, -0.035], [0.12, 0.035], [-0.12, 0.035]], 0.03, GR, SA, 0.005, 1).rbox(0.008, 0.007, 0.24, 0.001, A, { x: s * 0.014, y: 0.012, z: -0.02, ...LI }).rbox(0.034, 0.085, 0.018, 0.004, TI, { z: 0.13, ...M }).cyl(0.014, 0.016, 0.12, BK, { z: 0.195, rx: PI / 2, ...L }, 10), { ...at(p), rx: -0.22, ry: s * 0.1 }); }
    for (const [k, s] of [['L', 1], ['R', -1]]) { const m = (q) => [s * q[0], q[1], q[2]], f = on('aF' + k), l = on('lS' + k); sleeve(f, m(j.EL), m(j.WR), 0.26, 0.93, 0.07, 0.045, 0x16181d, SA); hoop(f, m(j.EL), m(j.WR), 0.4, 0.068, 0.005, A, LI); sleeve(l, m(j.KN), m(j.HK), 0.42, 0.95, 0.074, 0.05, 0x16181d, SA); hoop(l, m(j.KN), m(j.HK), 0.55, 0.071, 0.005, A, LI); }
    for (const i of [3, 5]) tailBand(w, i, 0, BK, A);
    for (const s of [-1, 1]) { const e = off(wrap(w, -0.62, 0.62, 0.36, -0.28, 0.6, 1, -0.06)(s * 0.75, 0.99), 0.045); w.cloth({ nx: 3, ny: 9, w: 0.09, wb: 0.11, len: 0.85, flat: 1, lay: [0, (e[2] - 0.02) / 0.8, 0, e[0]], wind: 1.8, drag: 4, col: [['belly', 0.28 + s * 0.012, 0, 0.04], ['hips', 0.34 + s * 0.015, 0, 0.05], ['lTL', 0.23 + s * 0.015], ['lTR', 0.23 + s * 0.015]], c: 0x1a1c22, c2: 0x1a1c22, trim: A, b: 0.02, pin: (q, sk, out) => sk.at(sk.id.belly, e[0] + (q - 0.5) * 0.08, e[1], e[2], out) }); }
  },
  // Drat, 05: his father's cape and collar, far too big, a wrist computer to match, and a crown that is only light
  c5(w) {
    const { b, j, sf, on, soft } = w, u = j.up, hs = b.head, A = 0x4a3cff, t = on('chest'), h = on('head');
    { const N = 16, Z1 = [], g = new GB(); for (let i = 0; i <= N; i++) { const a = (i / N) * 2 * PI, r = 0.13; Z1.push([sin(a) * r * (i % 2 ? 1 : 1.12), i % 2 ? 0.045 : 0.045 + (i % 4 ? 0.06 : 0.1), cos(a) * r * (i % 2 ? 1 : 1.12)]); } for (let i = 0; i < N; i++) g.tube([Z1[i], mix(Z1[i], Z1[i + 1], 0.5), Z1[i + 1]], 0.0038, 0x8c80ff, LI, 2, 5); g.torus(0.13, 0.0045, A, { rx: PI / 2, ...LI }, 6, 40).torus(0.13, 0.003, A, { y: 0.028, rx: PI / 2, ...LI }, 5, 40); put(h, g, { ...at(w.head(0, 0.27, -0.03)), rx: -0.1, rz: 0.16, s: hs }); }
    { const P = (q, v) => { const a = PI + q * 2.4, k = 0.5 - 0.5 * cos(a), d = [sin(a), 0.3, cos(a)], r = 1 + 0.22 * v; return [[sin(a) * 0.26 * r, u(1.52) + (0.09 + 0.16 * k) * v, 0.02 + cos(a) * 0.23 * r], d]; }; shell(t, P, 22, 3, 0.03, WH, { ...SA, back: 1 }, 0.04); seam(t, P, [-0.95, -0.6, -0.3, 0, 0.3, 0.6, 0.95].map((q) => [q, 0.82]), 0.03, A, 0.0075); }
    { const s = 1, g = on('aUL'), c = [s * (j.SH[0] - 0.01), j.SH[1] - 0.02, 0]; HIDE.push(...c, 0.03); const P = dome(c, s, 0.19, -0.35, 1.25, 0.95, 1.0); shell(g, P, 11, 7, 0.024, WH, { ...SA, back: 1 }); const q = P(0, 0.52); put(g, new GB().rbox(0.15, 0.1, 0.012, 0.01, 0x14161d, SA).merge(digits(5, 0.03, 0x7a6cff), 0, 0.008), { ...at(off(q, 0.026)), d: [-0.7, 0.7, 0], f: q[1] }); seam(g, P, [[-0.8, 0.9], [0, 0.9], [0.8, 0.9]], 0.024, A); }
    { const P = wrap(w, -0.72, 0.72, u(1.22), u(1.5), 0.6, 1); shell(t, P, 11, 5, 0.03, G2); const p = off(P(0, 0.5), 0.034); put(t, new GB().cyl(0.058, 0.064, 0.022, WH, { rx: PI / 2, ...SA }, 6).cyl(0.034, 0.034, 0.012, A, { rx: PI / 2, z: 0.012, ...LI }, 6), { ...at(p), rx: -0.1 }); for (const s of [-1, 1]) seam(t, P, [[s * 0.24, 0.55], [s * 0.6, 0.8], [s * 0.92, 0.84]], 0.03, A); }
    belt(w, u(0.98), 0.1, G2, A, 0.1, 1);
    { const E = j.EL, W = j.WR, g = on('aFL'), P = limb(E, W, 0.3, 1.02, 0.1, 0.09, 0.62, 0.62, [0.6, 0.75, 0.35]), q = P(0, 0.5); sleeve(g, E, W, 0.32, 1.0, 0.092, 0.082, BK, SA); put(g, new GB().rbox(0.15, 0.17, 0.035, 0.014, WH, SA, 2).rbox(0.115, 0.13, 0.008, 0.004, 0x140f4a, { z: 0.018, ...LI }).rbox(0.08, 0.008, 0.006, 0.001, 0xa89cff, { y: 0.035, z: 0.022, ...LI }).rbox(0.055, 0.008, 0.006, 0.001, 0xa89cff, { x: -0.012, y: 0.012, z: 0.022, ...LI }).rbox(0.07, 0.03, 0.006, 0.001, A, { y: -0.03, z: 0.022, ...LI }), { ...at(off(q, 0.012)), d: sub(E, W), f: q[1] }); hoop(on('aFR'), [-E[0], E[1], E[2]], [-W[0], W[1], W[2]], 0.75, 0.076, 0.012, WH, SA); hoop(on('aFR'), [-E[0], E[1], E[2]], [-W[0], W[1], W[2]], 0.86, 0.074, 0.006, A, LI); }
    for (const i of [1, 3]) tailBand(w, i, 0, WH, A);
    for (let i = 0; i < 10; i++) HIDE.push(...sf([(i % 5 - 2) * 0.11, u(i < 5 ? 1.58 : 1.46), -0.5], 0), 0.016);
    w.cloth({ nx: 9, ny: 11, w: 0.56, wb: 1.3, len: 1.5, slit: 0.6, col: [['chest', 0.3], ['belly', 0.31], ['hips', 0.3], ['lTL', 0.17], ['lTR', 0.17], ['aUL', 0.13], ['aUR', 0.13]], c: 0x1d2030, c2: 0x17124a, trim: A, tat: 0.12, b: 0.028, pin: (q, sk, out) => { const x = (q - 0.5) * 0.5; sk.at(sk.id.chest, x, u(1.62) - 0.25 * x * x, -0.28 + 0.5 * x * x, out); } });
  },
};
// where a cape is pinned across a four-legged one's shoulders: points on the skin, riding on the chest
function backPin(w, hw, z) { const P = []; for (let i = 0; i <= 8; i++) { const x = (i / 4 - 1) * hw; P.push(w.sf([x * 1.3, 1.7 - abs(x), z - x * x * 1.2], 0.035)); } return (q, sk, out) => { const f = q * 8, i = min(7, f | 0), m = mix(P[i], P[i + 1], f - i); sk.at(sk.id.chest, m[0], m[1], m[2], out); }; }
// a hard belt at height y, h high, with modules round it and a power cell in front
function belt(w, y, h, col, li, k, cape) {
  const { b, sf, soft, on } = w, B = w.band(ring([0, y, 0], [0, 1, 0.08], 0.4 * b.belly, 18), h * 0.75, 0.03, 60); soft.add(B.geo, G2, SA);
  for (const i of [6, 11, 16, 44, 49, 54, 21, 39].slice(0, cape ? 6 : 8)) { const p = B.pts[i]; put(soft, new GB().rbox(k * 0.85, h, 0.045, 0.01, i % 2 ? GR : col, SA).rbox(k * 0.5, 0.007, 0.01, 0.002, li, { y: h * 0.2, z: 0.021, ...LI }), { ...at(sf(p, 0.03)), ry: Math.atan2(p[0], p[2]) }); }
  put(on('hips'), new GB().cyl(k * 0.85, k * 0.92, 0.035, GR, { rx: PI / 2, ...SA }, 6).torus(k * 0.58, 0.008, TI, { z: 0.018, rz: PI / 6, ...M }, 6, 6).cyl(k * 0.34, k * 0.34, 0.012, li, { rx: PI / 2, z: 0.018, ...LI }, 6), at(sf([0, y, 0.4], 0.035)));
}
function tailBand(w, i, r, col, li) { const { sk } = w, k = 't' + i, a = sk.P[sk.id[k]].toArray(), b = sk.E[sk.id[k]].toArray(), g = w.on(k), rr = w.b.tr * Math.pow(1 - ((i + 0.5) / 9) * 0.93, 0.85) + 0.012; sleeve(g, a, b, 0.32, 0.68, rr, rr * 0.97, col, SA); if (li > 1) hoop(g, a, b, 0.5, rr * 1.03, 0.0055, li, LI); }

// ---------------------------------------------------------------- putting one together
export { put, at, mix, sub, ring, hoop, sleeve, SA, LI, GR, G2, TI, BK, M, L, GL, wrap, dome, limb, shell, seam, belt, tailBand };
export const pressed = (...q) => HIDE.push(...q);
// (v61) FIRST: the first one of a kind; a second one (the big rats of the last fight, horde.js) takes over its skin and its gear, unless it wears cloth
const FIRST = {};
export function makeRoyal(id, col, lite) {
  const b = FOLK[id], twin = FIRST[id], quad = b.kind === 'quad', sk = new Skel(quad ? quadSkel(b) : bipedSkel(b)), j = b.j, F = quad ? quadField(b) : bipedField(b), hs = b.head, HC = j.HC;
  if (!quad) j.kn = handTips(j, b).slice(0, 4).map(([p, d]) => [p.map((v, i) => v - d[i] * 0.06 * b.hand)]);
  const root = new Group(), rig = new Group(); root.add(rig);
  const R = { id, b, quad, root, rig, sk, cloths: [], legs: [], arms: quad ? [] : [1, 1] }, lit = worldMat({ char: 1 });
  const add = (par, g, m, sh = true) => { const me = new Mesh(g, m); me.castShadow = sh; me.receiveShadow = !lite; par.add(me); return me; };
  // skin and hair (empty until sculpted)
  const td = j.td, TL = j.TL, rk = 26;
  const M_ = (R.fur = furSkin({ sk, len: b.len ?? 0.078, f1: 48, f2: 150, root: 0.5, tip: 0.3, rough: 0.76, rim: b.rim ?? 0xffe0d0, rimK: 0.11, spec: 0.7, agouti: b.ag ?? 0.35, physical: !lite, sheen: b.sheen ?? 0x4a4038, tail: new Vector4(0, td[1] * rk, td[2] * rk, -(TL[1] * td[1] + TL[2] * td[2]) * rk) }));
  const body = add(rig, blank(), M_.base); body.customDepthMaterial = M_.depth; R.body = body; R.coat = shellMesh(blank(), M_, 1); R.coat.receiveShadow = !lite; rig.add(R.coat);
  // what it wears
  if (!twin) b.hide = HIDE = [];
  const parts = new Map(), soft = new GB(), P = (k) => sk.P[sk.id[k]], hd = (x, y, z) => [x * hs, HC[1] + y * hs, HC[2] + z * hs];
  const glowG = [], w = { b, j, F, sk, soft, quad, head: hd, sf: (q, out) => onSurface(F, q, out), band: (g, wd, th, n) => { const B = bandOn(F, g, wd, th, n), r = wd * 0.5 + 0.012; for (const q of B.pts) b.hide.push(q[0], q[1], q[2], r * r); return B; }, on: (k) => { let g = parts.get(k); if (!g) parts.set(k, (g = new GB())); return g; },
    glow: (k, g, m) => glowG.push([k, g, m]),
    key: (k, bone, q, r) => { const g = new Group(), pv = P(bone); g.position.set(q[0] - pv.x, q[1] - pv.y, q[2] - pv.z); g.rotation.set(...r); const [kb, kw] = keyHalfGeo(k); add(g, kb, lit); add(g, kw, glowMat({ color: hdr(k ? PAL.cheese : PAL.red, 2.5), vertexColors: false }), false); g.scale.setScalar(k ? 1.5 : 1.7); /* (the owner's: small, futuristic, his glowing gold and hers violet) */ sk.g(bone, rig).add(g); R.key = g; },
    cloth: (o) => { if (o.lay) { // on a back: each point's place on the skin, which it keeps coming back to
        o.rest = []; const mid = (o.nx - 1) >> 1;
        for (let v = 0; v < o.ny; v++) { // measured out along the skin, down both flanks from the spine, then hanging free
          const f = v / (o.ny - 1), z = o.lay[1] * 0.8 - o.len * f, d = (o.w + (o.wb - o.w) * f) / (o.nx - 1), row = [], bn = sk.id[z > j.zs * 0.35 ? 'chest' : z > j.zh * 0.5 ? 'belly' : 'hips'], off = !v || z < j.zh - 0.12;
          for (const s of [1, -1]) { let p = [o.lay[3] || 0, 1.7, z], free = 0; for (let q = 0; q <= mid && !off; q++) { const a = free ? p : onSurface(F, p, 0.05), c = free ? p : onSurface(F, p, 0), x = a[0] - c[0], y = a[1] - c[1], l = hypot(x, y) || 1; if (!free && o.lay[2]) b.hide.push(...c, 0.0144); row[mid + s * q] = [bn, ...a, 0.34 - 0.24 * f * f]; free = free || y < 0.15 * l; p = free ? [a[0], a[1] - d, a[2]] : [a[0] + (s * y * d) / l, a[1] - (s * x * d) / l, z]; } }
          for (let q = 0; q < o.nx; q++) o.rest.push(row[q] || null);
        }
      }
      if (o.slit) o.vent = [b.tr * 1.15, o.len + (quad ? TL[2] - o.lay[1] * 0.8 : TL[1] - j.up(1.66)) + b.tr * o.slit];
      const c = new Cloth(sk, { ...o, sub: lite ? 2 : 3, mat: clothMat({ ...o, W: (o.w + o.wb) / 2, L: o.len }) }); c.pin = o.pin; c.mesh.castShadow = true; c.mesh.receiveShadow = !lite; rig.add(c.mesh); R.cloths.push(c); } };
  if (!twin && WEAR[id]) WEAR[id](w);
  if (!twin) { // teeth, tongue, claws, whiskers
  const mz = b.hd.mz, mw = b.hd.mw, hg = w.on('head'), jg = w.on('jaw'), IV = 0xd9ac5c;
  for (const s of [-1, 1]) {
    const a = hd(s * 0.0125, -0.084, 0.106 + 0.312 * mz), c = hd(s * 0.011, -0.098, 0.088 + 0.295 * mz);
    put(hg, new GB().rbox(0.02, 0.05, 0.016, 0.006, IV, { y: 0.004, ...GL }, 2).rbox(0.019, 0.02, 0.014, 0.005, 0xeccf90, { y: -0.018, z: 0.001, rx: -0.2, ...GL }, 2), { ...at(a), rx: 0.16, s: hs });
    put(jg, new GB().rbox(0.018, 0.06, 0.015, 0.005, 0xe2bd74, { y: 0.0, ...GL }, 2), { ...at(c), rx: 0.42, s: hs });
  }
  put(jg, new GB().sphere(0.03, 0xb0555c, { sx: 0.95, sy: 0.32, sz: 2.6, ...GL }, 12, 8), { ...at(hd(0, -0.096, 0.14 * mz + 0.05)), rx: 0.06, s: hs });
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    for (const [p, d] of (quad ? w.j.paw || (w.j.paw = toeTips(j, 0)) : handTips(j, b))) claws(w.on('aH' + k), [[s * p[0], p[1], p[2]]], [s * d[0], d[1], d[2]], quad ? 0.034 : 0.05 * b.hand, quad ? 0.0085 : 0.0115);
    for (const [p, d] of toeTips(j, quad ? 1 : 2)) claws(w.on('lO' + k), [[s * p[0], p[1], p[2]]], [s * d[0], d[1], d[2]], quad ? 0.036 : 0.055, quad ? 0.0085 : 0.0125);
  }
  const wc = b.wh ?? 0xcfc8c0, wv = hg.vc;
  for (const s of [-1, 1]) {
    for (let k = 0; k < 7; k++) { const row = k % 4, cl = (k / 4) | 0, q = [s * (0.066 + 0.012 * cl) * mw, -0.045 - 0.014 * row, 0.13 + (0.22 - 0.03 * cl) * mz]; taperTube(hg, [q, [q[0] + s * 0.11, q[1] + 0.02 - 0.018 * row, q[2] + 0.03 - 0.04 * cl], [q[0] + s * 0.27, q[1] - 0.02 - 0.05 * row, q[2] - 0.06 - 0.05 * cl]].map((p) => hd(...p)), 0.0022 * hs, 0.0005, wc, 9, 4); }
    taperTube(hg, [[0.1, 0.1, 0.17], [0.14, 0.17, 0.2], [0.2, 0.22, 0.17]].map((p) => hd(s * p[0], p[1], p[2])), 0.0016 * hs, 0.0005, wc, 6, 4);
  }
  for (let v = wv; v < hg.vc; v++) hg.mat[v] = T.plain;
  }
  // one mesh for everything that isn't glowing
  const all = [[soft, null], ...[...parts].map(([k, g]) => [g, k])].filter(([g]) => g.vc), gear = add(rig, twin ? twin.gear.geometry : gearGeo(all, sk, { rad: 2.6, mid: quad ? 0.7 : 1.1 }), gearSkin(sk, M_.u)); gear.customDepthMaterial = M_.depth; R.gear = gear;
  for (const [k, g, m] of glowG) { const me = add(sk.g(k, rig), g.build(), m, false), p = P(k); me.position.set(-p.x, -p.y, -p.z); }
  // eyes: dark and glossy, a ring of light in them; a child's in the colour of its headset
  const ec = b.eye ?? 0xff3a22, hG = sk.g('head', rig), hp = P('head'), eg = new Group(); eg.position.copy(hp).negate(); hG.add(eg);
  R.eye = eyePair(eg, { iris: ec, iris2: new Color(ec).multiplyScalar(0.35), lid: b.lid ?? 0x2a2320, glow: ec, slit: 0, ir: 0.72, shape: [0.93, 0.84, 0.76, 0.1] }, hd(...HD.eye), (HD.er - 0.0015) * hs, HD.ry, HD.rx);
  // a child's headset: the two cyborg units, glowing in its own colour
  if (col !== undefined) { const h = new Group(), q = hd(0, 0.03, -0.04); h.position.set(q[0], q[1] - 0.068 * 1.75 * hs, q[2]); h.scale.setScalar(1.75 * hs); eg.add(h); const [hb, hw] = headsetGeo(0.098 * (0.62 + 0.38 * b.hd.ck)); add(h, hb, lit); R.hsMat = glowMat({ color: hdr(col, 2.6) }); add(h, hw, R.hsMat, false); }
  // the weapon hand (the right): a grip in the palm, along the fingers
  const hk = 'aHR', hb = sk.g(hk, rig), grip = new Group(), gi = sk.id[hk]; frame(grip.quaternion, new Vector3(0, -1, 0), new Vector3(0, 0, 1), sk.E[gi].clone().sub(sk.P[gi]), quad ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1)); grip.position.copy(sk.E[gi]).sub(sk.P[gi]).multiplyScalar(0.55); hb.add(grip); R.grip = grip;
  if (w.spark || w.led) R.flick = (t) => { if (w.spark) w.spark.color.setHex(0xffa040).multiplyScalar(3 + 5 * Math.random()); else w.led.color.setHex(0xff8a2a).multiplyScalar(t % 1.6 < 0.25 ? 4 : 0.5); }; // a lit fuse, a blinking transmitter
  R.tail = new Tail(sk, sk.id.t0, 9, { r: b.tr, stiff: 0.05, grav: 9, drag: 2.4 });
  R.st = { fresh: 1, ph: 0, vx: 0, vz: 0, amp: 0, look: 0, lookP: 0, blink: 2, ear: [0, 0], earT: 2, earA: 0, jaw: 0, q: 0, u: 0, act: '', prev: '', at: 0, hit: 0, w: {}, wd: 0, gf: [0, 0, 0, 0], pl: [], wet: [] };
  R.skin = (v) => { R.v = v; body.geometry = v.geo; R.coat.geometry = shellGeo(v.sgeo); R.ready = 1; for (const q of R.twins) q.skin(v); }; R.twins = [];
  if (!twin) { if (!R.cloths.length) FIRST[id] = R; folkJob(id, () => folkSteps(b, sk, lite), R.skin); } else if (twin.v) R.skin(twin.v); else twin.twins.push(R);
  return R;
}
