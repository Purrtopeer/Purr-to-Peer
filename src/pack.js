// (v68) The good rats of the OSF, the first enhanced ones: Peer, Ping (thin), Buffer (fat), Firewall (all muscle) and Toast (black), and the
// Gnawer with the baseball bat. Each is one sculpt over a skeleton with a coat of real hair, like Purr and the Royals (until v67 ten stiff
// pieces each: their legs looked stuck on). Gear that is part of them: straps let into the fur with a ring of Purr's light, tiny implants down
// the spine and on the skull; Peer's belt is made like Purr's. prison.js moves them.
import { Group, Mesh, Vector3, Quaternion, Euler } from 'three';
import { GB } from './geo.js';
import { sculptSteps, srgbLin as C, mixc, onSurface, vn, ss, sat, sU, sX, E, S, K } from './sdf.js';
import { Skel, skinGeo, furSkin, shellMesh, shellGeo, gearSkin, gearGeo, blank } from './rig.js';
import { bandOn, taperTube, cyberArm2, folkJob, eyeMaterial } from './creatures.js';
import { beltKit } from './purr.js';
import { T, worldMat, glowMat, hdr } from './gfx.js';
import { PAL } from './config.js';

const { sin, cos, abs, hypot, max, min, PI, atan2 } = Math, AR = 0.72, HY = 0.195, HP = [0, 0.47, 0.012], CY = PAL.cyan;
// chest (half width, depth), belly (half width, height, depth, where), pelvis, hip joints, thighs, calves, shoulders, arms, neck, muscles,
// longer legs, size, head (width, height, length), coat (back, side, belly, bare skin), hurt
const BODY = [
  { n: 'Peer', cw: 0.078, cd: 0.058, ww: 0.057, wh: 0.07, wd: 0.047, wy: 0.3, wz: 0.002, hw: 0.069, lx: 0.045, lt: 1, lc: 1, sx: 0.09, at: 1, nk: 0.038, m: 1.15, fl: 0.7, up: 0, sz: 1.12, hd: [1, 1, 1], c: [0x6d5c4c, 0x8f7a66, 0xe9dfcf, 0xe2a0a4], one: 1 },
  { n: 'Ping', cw: 0.055, cd: 0.045, ww: 0.042, wh: 0.07, wd: 0.037, wy: 0.3, wz: 0, hw: 0.054, lx: 0.037, lt: 0.74, lc: 0.8, sx: 0.067, at: 0.74, nk: 0.028, m: 0.15, up: 0.032, sz: 1.08, hd: [0.88, 1.02, 1.05], c: [0xdedcd8, 0xeceae6, 0xf8f6f2, 0xeaa9ae], hurt: 1 },
  { n: 'Buffer', cw: 0.086, cd: 0.072, ww: 0.122, wh: 0.104, wd: 0.112, wy: 0.288, wz: 0.036, hw: 0.102, lx: 0.06, lt: 1.34, lc: 1.28, sx: 0.099, at: 1.28, nk: 0.052, m: 0, up: -0.008, sz: 1, hd: [1.12, 0.99, 0.95], c: [0xb4884e, 0xcfa56c, 0xf4e8cf, 0xe7a6a2] },
  { n: 'Firewall', cw: 0.095, cd: 0.069, ww: 0.068, wh: 0.07, wd: 0.053, wy: 0.3, wz: 0.002, hw: 0.079, lx: 0.052, lt: 1.24, lc: 1.2, sx: 0.114, at: 1.38, nk: 0.05, m: 1.5, fl: 0.45, up: 0, sz: 1.06, hd: [0.97, 0.96, 0.94], c: [0x7c4a29, 0x9f683e, 0xd8b88e, 0xd99792] },
  { n: 'Toast', cw: 0.065, cd: 0.051, ww: 0.057, wh: 0.07, wd: 0.05, wy: 0.295, wz: 0.006, hw: 0.065, lx: 0.043, lt: 0.95, lc: 0.98, sx: 0.078, at: 0.95, nk: 0.034, m: 0.25, up: 0.004, sz: 1.03, hd: [1, 1, 1], c: [0x141318, 0x1e1c20, 0x4a3524, 0xb98084], hurt: 2 },
  { n: 'thug', cw: 0.1, cd: 0.082, ww: 0.09, wh: 0.086, wd: 0.077, wy: 0.29, wz: 0.014, hw: 0.087, lx: 0.057, lt: 1.28, lc: 1.22, sx: 0.12, at: 1.46, nk: 0.058, m: 0.7, up: 0.012, sz: 1.2, hd: [1.08, 0.94, 0.98], c: [0x2e2721, 0x463b31, 0x6f6152, 0x8a635c], bad: 1 },
];
const SX = sin(AR), CX = cos(AR);
// where the joints are in the pose they are sculpted in: standing, the arms out to the sides by AR
const joints = (b) => { const u = b.up, ys = 0.412 + u, hy = HY + u; return { u, ys, hy, SH: [b.sx, ys, -0.002], EL: [b.sx + 0.1 * SX, ys - 0.1 * CX, 0], WR: [b.sx + 0.18 * SX, ys - 0.18 * CX, 0.004], HI: [b.lx, hy, 0], KN: [b.lx + 0.008, hy * 0.52, 0.013], AN: [b.lx + 0.01, 0.027, -0.008] }; };
const k3 = (x, y, z, a, b, ra, rb) => K(x - a[0], y - a[1], z - a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2], ra, rb);

// ------------------------------------------------------------------ the body, from the neck to the wrists and ankles
const bodyF = (b, bare) => { // (bare: without the arms, what the straps lie on)
  const { u, ys, SH, EL, WR, HI, KN, AN } = joints(b), t = b.lt, c = b.lc, a = b.at, m = b.m, sx = b.sx, sr = 0.034 * a ** 0.6, fa = 0.4 + 0.6 * a;
  return (p) => {
    const x = abs(p[0]), y = p[1], z = p[2], arm = !bare && !(b.one && p[0] < 0);
    let d = sU(E(x, y - 0.376 - u, z + 0.004, b.cw, 0.08, b.cd), E(x, y - b.wy - u, z - b.wz, b.ww, b.wh, b.wd), 0.055);
    d = sU(d, E(x, y - 0.224 - u, z + 0.009, b.hw, 0.055, b.hw * 0.42 + 0.028), 0.055);
    if (y < 0.31 + u) {
      d = sU(d, E(x - b.hw * 0.46, y - 0.207 - u, z + 0.031, 0.035 * t, 0.044, 0.034), 0.036); // his seat
      d = sU(d, K(x, y - 0.205 - u, z + 0.045, 0, -0.032, -0.062, 0.025, 0.0125), 0.032); // the root of the tail
      // the thighs grow out of the pelvis: thick at the hip, the knee under them, a calf, an ankle
      let l = sU(k3(x, y, z, HI, KN, 0.0415 * t, 0.028 * t), E(x - b.lx - 0.009, y - HI[1] + 0.036, z - 0.012, 0.034 * t, 0.05, 0.038 * t), 0.03);
      l = sU(l, k3(x, y, z, KN, AN, 0.0262 * c, 0.0158 * c), 0.024); l = sU(l, E(x - KN[0], y - KN[1] + 0.024, z + 0.005, 0.0225 * c, 0.033, 0.0245 * c), 0.02);
      d = sU(d, l, 0.05);
    }
    if (y > 0.33 + u) {
      d = sU(d, K(x, y - ys, z + 0.002, 0, 0.1, 0.016, b.nk * 1.12, b.nk * 0.92), 0.045);
      if (arm) d = sU(d, S(x - sx, y - ys, z + 0.002, sr), 0.034);
      d = sU(d, K(x - sx * 0.66, y - ys - 0.004, z + 0.012, -sx * 0.62, 0.045, 0.006, 0.0215 * a ** 0.4, 0.017), 0.032);
    }
    if (m > 0.1 && y > 0.24 + u && y < 0.46 + u) {
      const q = m ** 0.6, w = 0.0118 * q; // pecs, six of the abs, the sides of the back
      d = sU(d, E(x - b.cw * 0.5, y - 0.396 - u, z - b.cd * 0.62, b.cw * 0.52, 0.03, 0.0235 * q + 0.004), 0.018);
      d = sU(d, E(x - b.cw * 0.6, y - 0.372 - u, z + b.cd * 0.45, b.cw * 0.42, 0.055, 0.028), 0.03);
      if (m > 0.6 && z > 0) for (let i = 0; i < 3; i++) d = sU(d, E(x - b.ww * 0.27, y - 0.344 + i * 0.029 - u, z - b.wd * 0.93 + i * 0.001, b.ww * 0.27, 0.0128, w), 0.0105);
    }
    if (arm && x > sx - 0.06 && y > WR[1] - 0.05) {
      let e = sU(k3(x, y, z, SH, EL, 0.0272 * a, 0.0205 * a), E(x - (SH[0] + EL[0]) / 2, y - (SH[1] + EL[1]) / 2, z - 0.008 * a, 0.0245 * a, 0.032 * a ** 0.5, 0.0235 * a), 0.018);
      e = sU(e, k3(x, y, z, EL, WR, 0.0215 * fa, 0.0135 * fa), 0.016); e = sU(e, S(x - EL[0] - 0.2 * (WR[0] - EL[0]), y - EL[1] + 0.2 * (EL[1] - WR[1]), z - 0.003, 0.0225 * fa), 0.02);
      d = sU(d, e, 0.026);
    }
    return d;
  };
};
// ------------------------------------------------------------------ head, hands and feet: sculpted once, for all of them
const EARP = [0.064, 0.152, -0.036], EYE = [0.046, 0.094, 0.07], LID = [0.479, 0.667, 0.571];
function headF(p) {
  const x = abs(p[0]), y = p[1], z = p[2];
  let d = E(x, y - 0.084, z + 0.016, 0.077, 0.073, 0.086);
  d = sU(d, E(x - 0.04, y - 0.052, z - 0.036, 0.046, 0.044, 0.052), 0.04); // cheeks
  d = sU(d, E(x, y - 0.058, z - 0.1, 0.041, 0.036, 0.074), 0.036);
  d = sU(d, K(x, y - 0.057, z - 0.13, 0, -0.008, 0.06, 0.029, 0.016), 0.022);
  d = sU(d, E(x - 0.013, y - 0.044, z - 0.168, 0.0165, 0.0145, 0.022), 0.012); // whisker pads
  d = sU(d, E(x, y - 0.03, z - 0.128, 0.02, 0.012, 0.045), 0.012); // the lower jaw
  d = sX(d, -(hypot(y - 0.034 + 0.12 * (z - 0.16) * 0.2, max(0, 0.118 - z), max(0, x - 0.024)) - 0.0026), 0.006); // the mouth
  d = sU(d, E(x, y - 0.05, z - 0.196, 0.0125, 0.0105, 0.0105), 0.006); // the nose
  { // the ears: thin cups
    let a = x - EARP[0], b = y - EARP[1], c = z - EARP[2]; const s = sin(0.5), o = cos(0.5); [a, b] = [o * a - s * b, s * a + o * b]; const s2 = sin(-0.42), o2 = cos(-0.42); [a, c] = [o2 * a + s2 * c, -s2 * a + o2 * c];
    d = sU(d, sX(E(a, b, c, 0.044, 0.05, 0.0125), -E(a, b + 0.003, c - 0.0105, 0.0345, 0.0395, 0.0095), 0.005), 0.016);
  }
  return sX(d, -S(x - EYE[0] - 0.001, y - EYE[1], z - EYE[2] + 0.002, 0.0198), 0.009);
}
// (paint of the shared parts: masks instead of colours: back..side, belly, bare)
const aoOf = (f, p, n) => { const a = f([p[0] + n[0] * 0.012, p[1] + n[1] * 0.012, p[2] + n[2] * 0.012]) / 0.012, b = f([p[0] + n[0] * 0.034, p[1] + n[1] * 0.034, p[2] + n[2] * 0.034]) / 0.034; return 0.45 + 0.55 * sat(a * 0.5 + b * 0.5); };
function headPaint(p, n) {
  const x = abs(p[0]), y = p[1], z = p[2], w = vn(p[0] * 70, y * 70, z * 70), ear = hypot(x - EARP[0], y - EARP[1], z - EARP[2]) < 0.056 && y > 0.12;
  const nose = E(x, y - 0.05, z - 0.196, 0.0125, 0.0105, 0.0105) < 0.002, mouth = ss(0.006, 0.0015, hypot(y - 0.034, max(0, 0.118 - z), max(0, x - 0.024))), sock = S(x - EYE[0] - 0.001, y - EYE[1], z - EYE[2] + 0.002, 0.0198);
  let bare = ear ? ss(-0.05, 0.3, n[2]) : 0, belly = ear ? 0 : ss(0.078, 0.05, y + w * 0.014) * ss(0.02, 0.07, z + (0.06 - y) * 0.6); if (nose) bare = 1; bare = max(bare, mouth * 0.8);
  const len = (ear ? 0.16 * (1 - bare) : 0.42 - 0.24 * ss(0.05, 0.17, z) + 0.2 * ss(0, -0.08, z)) * ss(0, 0.012, sock) * (1 - bare) * (1 - 0.75 * ss(0.056, 0.036, y) * ss(0.08, 0.13, z));
  return [sat(0.55 * w + 0.45 * ss(0.12, 0.05, y)), belly, bare, bare, len, aoOf(headF, p, n) * (sock < 0.003 ? 0.35 : 1) * (1 - 0.5 * mouth), nose ? 0.7 : 0];
}
// a left hand hanging down from the wrist, its palm to the front and so its thumb on the outside (lay turns it: palm to the body, thumb in front); a foot, flat on
// the floor under the ankle
function handF(p) {
  const x = p[0], y = p[1], z = p[2];
  let d = sU(K(x, y, z, 0, -0.022, 0.004, 0.0132, 0.0125), E(x, y + 0.026, z - 0.004, 0.0165, 0.0165, 0.0112), 0.012);
  for (let k = 0; k < 4; k++) { const q = (k - 1.5) * 0.0087, l = k === 0 || k === 3 ? 0.9 : 1; d = sU(d, sU(K(x - q, y + 0.036, z - 0.006, q * 0.12, -0.0135 * l, 0.005, 0.0052, 0.0048), K(x - q * 1.12, y + 0.0495 * l, z - 0.011, q * 0.05, -0.0085, 0.0075, 0.0048, 0.0037), 0.003), 0.005); }
  return sU(d, K(x - 0.0125, y + 0.018, z - 0.006, 0.0062, -0.0145, 0.0125, 0.0058, 0.0044), 0.006);
}
function footF(p) {
  const x = p[0], y = p[1], z = p[2];
  let d = sU(K(x, y, z, 0, -0.013, -0.004, 0.0162, 0.0165), E(x, y + 0.0165, z - 0.024, 0.0205, 0.0108, 0.05), 0.02);
  for (let k = -1.5; k < 2; k++) d = sU(d, K(x - k * 0.0098, y + 0.0185, z - 0.06, k * 0.0022, -0.001, 0.0185, 0.0062, 0.0052), 0.008);
  return max(d, -(y + 0.0272));
}
const limbPaint = (f) => (p, n) => [0, 0, 1, 1, 0, aoOf(f, p, n) * (0.86 + 0.2 * vn(p[0] * 160, p[1] * 160, p[2] * 160)), 0];

// ------------------------------------------------------------------ paint
const HURT = [0, [[0.046, 0.345, 0.05, 0.034], [-0.03, 0.27, 0.045, 0.03], [0.09, 0.36, 0.03, 0.026], [-0.05, 0.17, 0.03, 0.03], [0.03, 0.1, 0.03, 0.024]], [[-0.05, 0.36, 0.045, 0.036], [0.03, 0.26, 0.055, 0.032], [-0.12, 0.35, 0.02, 0.026], [0.05, 0.16, 0.04, 0.032], [-0.045, 0.09, 0.03, 0.026]]];
const pal = (b) => { const [k, s, w, q] = b.c.map((h) => C(h)); return { k, s, w, q }; };
function bodyPaint(b, f, gear) {
  const P = pal(b), { u, WR, AN } = joints(b);
  return (p, n) => {
    const [x, y, z] = p, ax = abs(x), w = vn(x * 55, y * 55, z * 55), w2 = vn(x * 130 + 9, y * 130, z * 130);
    const tail = ss(-0.078, -0.104, z), limb = ss(b.sx + 0.03, b.sx + 0.09, ax) * ss(0.25 + u, 0.3 + u, y), low = ss(0.12, 0.05, y);
    let c = mixc(P.k, P.s, sat(0.35 * w + 0.35 * ss(-0.3, 0.6, n[2]) + 0.3 * ss(0.02, 0.08, ax)));
    const bib = ss(0.15, 0.55, n[2] + (w - 0.5) * 0.3) * ss(b.cw * 0.86, b.cw * 0.52, ax + (w - 0.5) * 0.02) * ss(0.13, 0.19, y) * ss(0.47 + u, 0.44 + u, y - z * 0.4);
    c = mixc(c, P.w, max(bib, 0.45 * ss(0.4, 0.9, (x > 0 ? -1 : 1) * n[0]) * low));
    c = c.map((q) => q * (0.86 + 0.28 * w2));
    let len = (0.62 + 0.16 * bib - 0.2 * limb - 0.26 * low) * (b.fl || 1), bare = tail;
    len *= ss(-0.002, 0.03, hypot(ax - WR[0], y - WR[1], z - WR[2]) - 0.004) * ss(-0.002, 0.024, hypot(ax - AN[0], y - AN[1], z - AN[2]) - 0.004) * (1 - tail);
    if (b.hurt) for (const [hx, hy, hz, r] of HURT[b.hurt]) { const k = ss(r, r * 0.3, hypot(x - hx, (y - hy - u) * 0.75, z - hz) + (w - 0.5) * 0.034 + (w2 - 0.5) * 0.012); c = mixc(c, b.hurt === 1 ? C(0x5f4660) : C(0x4a2226), k * 0.72); len *= 1 - 0.5 * k; bare = max(bare, k * (b.hurt === 1 ? 0.12 : 0.2)); }
    len *= gear(x, y, z);
    c = mixc(c, P.q, bare);
    return [c[0], c[1], c[2], bare, sat(len), aoOf(f, p, n), 0];
  };
}
// a shared part put in its place on a body: scaled, turned about z, moved, mirrored for the other side, its masks turned into this one's colours
function lay(g, bone, b, { s = [1, 1, 1], ry = 0, rz = 0, at = [0, 0, 0], mir = 1, fix } = {}) {
  const P = pal(b), n = g.vc, o = { vc: n, bone, idx: g.idx.slice(), pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), col: new Float32Array(n * 3), tint: g.tint.slice(), fur: g.fur.slice() }, cr = cos(rz), sr = sin(rz), cy = cos(ry), sy = sin(ry);
  for (let i = 0; i < n; i++) {
    const j = i * 3, x0 = g.pos[j] * s[0], z0 = g.pos[j + 2] * s[2], x = (cy * x0 + sy * z0) * mir, y = g.pos[j + 1] * s[1], n0 = g.nor[j] / s[0], n2 = g.nor[j + 2] / s[2], nx = (cy * n0 + sy * n2) * mir, ny = g.nor[j + 1] / s[1], nz = cy * n2 - sy * n0, l = hypot(nx, ny, nz) || 1;
    o.pos[j] = cr * x - sr * y + at[0]; o.pos[j + 1] = sr * x + cr * y + at[1]; o.pos[j + 2] = cy * z0 - sy * x0 + at[2];
    o.nor[j] = (cr * nx - sr * ny) / l; o.nor[j + 1] = (sr * nx + cr * ny) / l; o.nor[j + 2] = nz / l;
    let c = mixc(mixc(mixc(P.k, P.s, g.col[j]), P.w, g.col[j + 1]), P.q, g.col[j + 2]); const w = 0.88 + 0.24 * vn(o.pos[j] * 130, o.pos[j + 1] * 130, o.pos[j + 2] * 130);
    c = c.map((q) => q * w); if (fix) c = fix(c, g.pos[j], g.pos[j + 1], g.pos[j + 2], o, i);
    o.col[j] = c[0]; o.col[j + 1] = c[1]; o.col[j + 2] = c[2];
  }
  if (mir < 0) for (let i = 0; i < o.idx.length; i += 3) { const q = o.idx[i]; o.idx[i] = o.idx[i + 1]; o.idx[i + 1] = q; }
  return o;
}

// ------------------------------------------------------------------ skeleton
function skel(b) {
  const { u, SH, EL, WR, HI, KN, AN } = joints(b), a = b.at, D = { hips: [null, 0, 0.222 + u, -0.006, 0, 0.29 + u, 0, 0.07 + (b.ww - 0.05) * 0.5, [0, -1, -0.25]], chest: ['hips', 0, 0.29 + u, 0, 0, 0.43 + u, 0, 0.085, [0, -1, -0.12]], head: ['chest', 0, HP[1] + u, HP[2], 0, 0.6 + u, 0.03, 0.055] };
  for (const [q, s] of [['L', 1], ['R', -1]]) {
    const m = (v) => [s * v[0], v[1], v[2]];
    D['aU' + q] = ['chest', ...m(SH), ...m(EL), 0.03 * a]; D['aF' + q] = ['aU' + q, ...m(EL), ...m(WR), 0.026 * a]; D['aH' + q] = ['aF' + q, ...m(WR), s * (WR[0] + 0.03 * SX), WR[1] - 0.03 * CX, WR[2], 0.012];
    D['lT' + q] = ['hips', ...m(HI), ...m(KN), 0.041 * b.lt]; D['lS' + q] = ['lT' + q, ...m(KN), ...m(AN), 0.028 * b.lc]; D['lF' + q] = ['lS' + q, ...m(AN), s * AN[0], 0.012, 0.05, 0.018];
  }
  for (let i = 0; i < 5; i++) D['t' + i] = [i ? 't' + (i - 1) : 'hips', 0, 0.18 + u - i * 0.026, -0.098 - i * 0.103, 0, 0.154 + u - i * 0.026, -0.201 - i * 0.103, 0.014];
  return new Skel(D);
}

// ------------------------------------------------------------------ gear that is part of them
const LIGHT = 20;
function gear(b, f, G) {
  const { u } = joints(b), soft = new GB(), chest = new GB(), head = new GB(), K1 = 0x23262c, M = { m: T.metal }, TI = 0xb7bdc3, cd = b.cd, sx = b.sx, lo = CY;
  const H = (x, y, z) => [x * b.hd[0], y * b.hd[1], z * b.hd[2]].map((v, i) => v + HP[i] + (i === 1 ? u : 0));
  const whisk = (g) => { for (const s of [-1, 1]) for (let k = 0; k < 4; k++) taperTube(g, [H(s * 0.017, 0.05 - k * 0.005, 0.172), H(s * 0.07, 0.056 - k * 0.011, 0.186 - k * 0.004), H(s * 0.122, 0.052 - k * 0.02, 0.166 - k * 0.008)], 0.0009, 0.0003, b.hurt === 2 || b.bad ? 0x8a8078 : 0xf3efe8, 7, 4); return g; };
  const face = (q, g, fn) => { const r = onSurface(f, q, 0), o = onSurface(f, r, 0.02), n = [o[0] - r[0], o[1] - r[1], o[2] - r[2]].map((v) => v * 50), ry = atan2(n[0], n[2]), rx = -Math.asin(sat((n[1] + 1) / 2) * 2 - 1); fn((d) => ({ x: r[0] + n[0] * d, y: r[1] + n[1] * d, z: r[2] + n[2] * d, ry, rx, order: 'YXZ' }), g); };
  const disc = (at, d) => { const o = at(d); return { ...o, rx: o.rx + PI / 2 }; };
  if (b.bad) { // the Gnawer: a leather strap, a spiked collar
    chest.add(bandOn(f, G.straps[0], 0.026, 0.0075, 60).geo, 0x2b1d14, { m: T.plain }); const c = (a, y = 0) => [sin(a) * 0.09, 0.462 + u + y + 0.012 * cos(a), 0.004 + cos(a) * 0.09];
    soft.add(bandOn(f, Array.from({ length: 13 }, (_, i) => c(i * PI / 6)), 0.024, 0.008, 60).geo, 0x1a1412, { m: T.gloss });
    for (let i = 0; i < 9; i++) face(c(i * PI / 4.5 + 0.35), chest, (at, g) => { const o = disc(at, 0.017); g.cone(0.0068, 0.024, 0xaab0b6, { ...o, ...M }, 8); });
    return [[soft, null], [chest, 'chest'], [whisk(head), 'head']];
  }
  for (const s of [-1, 1]) chest.add(bandOn(f, G.straps[(s + 1) / 2], 0.0185, 0.0062, 60).geo, K1, { m: T.plain });
  // the ring of light where the straps cross, before and behind
  for (const q of [[0, 0.362 + u, cd + 0.03], [0, 0.362 + u, -cd - 0.03]]) face(q, chest, (at, g) => {
    g.cyl(0.0245, 0.027, 0.012, 0x2b3037, { ...disc(at, 0.006), ...M }, 26).torus(0.0235, 0.0026, TI, { ...at(0.0115), ...M }, 6, 26).cyl(0.0125, 0.0125, 0.0135, 0x0c0e11, { ...disc(at, 0.007), m: T.gloss }, 20).torus(0.0165, 0.0027, lo, { ...at(0.0128), m: LIGHT }, 6, 28);
  });
  // small plates down the spine, every second one with a light
  for (let i = 0; i < 9; i++) { const y = 0.452 - i * 0.029; if (abs(y - 0.362) < 0.03 || (b.one && abs(y - 0.262) < 0.022)) continue; face([0, y + u, -0.09], soft, (at, g) => { g.rbox(0.0135, 0.0175, 0.006, 0.0025, 0x9aa2aa, { ...at(0.0036), ...M }).rbox(0.0195, 0.006, 0.0045, 0.0015, 0x3a4149, { ...at(0.0028), ...M }); if (i % 2 === 0) g.sphere(0.0026, lo, { ...at(0.0068), m: LIGHT }, 8, 6); }); }
  // on the skull: two studs between the ears, a socket behind the left temple (Peer: a visor of dark glass on his brow, held by a plate at each temple)
  const hf = (q) => { const r = onSurface(headF, q, 0), o = onSurface(headF, r, 0.01); return [r, [o[0] - r[0], o[1] - r[1], o[2] - r[2]].map((v) => v * 100)]; };
  const on = (q, fn) => { const [r, n] = hf(q), ry = atan2(n[0], n[2]), rx = -Math.asin(max(-1, min(1, n[1]))); fn((d) => { const p = H(r[0] + n[0] * d, r[1] + n[1] * d, r[2] + n[2] * d); return { x: p[0], y: p[1], z: p[2], ry, rx, order: 'YXZ' }; }); };
  {
    for (const [y, z] of [[0.16, -0.012], [0.155, -0.046], [0.13, -0.082]]) on([0, y, z], (at) => head.cyl(0.0068, 0.0082, 0.0055, 0x9aa2aa, { ...disc(at, 0.0025), ...M }, 12).sphere(0.0031, lo, { ...at(0.0055), m: LIGHT }, 8, 6));
    on([0.075, 0.106, 0.012], (at) => head.cyl(0.0125, 0.0142, 0.006, 0x2b3037, { ...disc(at, 0.003), ...M }, 18).torus(0.0088, 0.0015, lo, { ...at(0.0062), m: LIGHT }, 5, 18));
  }
  if (b.one) {
    const q = [[-0.069, 0.132, 0.038], [-0.044, 0.16, 0.072], [0, 0.168, 0.086], [0.044, 0.16, 0.072], [0.069, 0.132, 0.038]], v = { x: HP[0], y: HP[1] + u, z: HP[2] };
    head.add(bandOn(headF, q, 0.036, 0.013).geo, 0x10181f, { ...v, m: T.gloss }).add(bandOn(headF, q, 0.0036, 0.0168).geo, lo, { ...v, m: LIGHT }).add(bandOn(headF, q.map(([x, y, z]) => [x, y + 0.017, z - 0.006]), 0.0036, 0.0148).geo, 0x4a525b, { ...v, ...M }).add(bandOn(headF, q.map(([x, y, z]) => [x, y - 0.017, z + 0.006]), 0.0036, 0.0148).geo, 0x4a525b, { ...v, ...M });
    for (const s of [-1, 1]) on([s * 0.075, 0.118, 0.026], (at) => head.rbox(0.026, 0.034, 0.013, 0.005, 0x2b3037, { ...at(0.003), ...M }).cyl(0.0055, 0.0055, 0.016, TI, { ...disc(at, 0.003), ...M }, 12));
    chest.cyl(0.035, 0.039, 0.016, 0x2b3037, { x: -sx + 0.012, y: 0.412 + u, z: -0.002, rz: PI / 2 + 0.25, ...M }, 26).torus(0.0365, 0.0032, TI, { x: -sx + 0.004, y: 0.413 + u, z: -0.002, ry: PI / 2, rz: 0.25, ...M }, 6, 28); // the socket of the machine's arm
  }
  // whiskers, light in the eyes, claws; the lid of a swollen eye
  whisk(head);
  if (b.hurt) { // the line where the swollen lids meet
    const s = b.hurt === 1 ? -1 : 1, q = Array.from({ length: 9 }, (_, i) => { const a = (i - 4) * 0.29, x = sin(a), y = -0.02 + 0.16 * a * a, z = cos(a), r = 0.0219 / hypot(x, y, z); return H(s * (EYE[0] + 0.001 + (0.78 * x + 0.62 * z) * r), EYE[1] + y * r, EYE[2] - 0.002 + (0.78 * z - 0.62 * x) * r); });
    taperTube(head, q, 0.0017, 0.0009, 0x120a0c, 14, 6);
  }
  return [[soft, null], [chest, 'chest'], [head, 'head']];
}
const SH = {}; // the shared sculpts (head, hand, foot), by grid
function* build(i, m, lite) {
  const b = BODY[i], f = bodyF(b), f0 = bodyF(b, 1), { u, WR, AN } = joints(b), sx = b.sx, cd = b.cd, sk = m.sk;
  const loop = (s) => [[s * (b.cw + 0.012), 0.322 + u, -0.002], [s * b.cw * 0.6, 0.338 + u, cd + 0.02], [0, 0.362 + u, cd + 0.03], [-s * sx * 0.45, 0.42 + u, cd], [-s * sx * 0.6, 0.45 + u, -0.004], [-s * sx * 0.45, 0.42 + u, -cd], [0, 0.362 + u, -cd - 0.02], [s * b.cw * 0.6, 0.338 + u, -cd - 0.01], [s * (b.cw + 0.012), 0.322 + u, -0.002]];
  const straps = [loop(-1), loop(1)], pts = (b.bad ? [straps[0]] : straps).flatMap((q) => bandOn(f0, q, 0.0185, 0.0062, 40).pts), y0 = 0.262 + u; yield;
  const near = (x, y, z) => { let d = 1; if (y > 0.28 + u) for (const q of pts) { const e = hypot(x - q[0], y - q[1], z - q[2]); if (e < d) d = e; } let k = ss(0.0085, 0.02, d); if (b.one) k *= ss(0.0215, 0.028, abs(y - y0) + ss(b.sx, b.sx + 0.02, abs(x))); return k; };
  const w = b.sx + 0.18 * SX + 0.04, paint = bodyPaint(b, f, near), hu = b.hurt, es = hu === 1 ? -1 : 1, bl = hu === 1 ? C(0x5c3a55) : C(0x4e2428), hs = 0.35 + 0.72 * b.at ** 0.6, fs = 0.3 + 0.75 * b.lc;
  // kb, kh: how fine; all: the bare hands and feet too (the layers of hair do without)
  const make = function* (kb, kh, all) {
    const body = yield* sculptSteps(f, [-w, 0.016, -0.125], [w, 0.525 + u, max(b.wd + b.wz, b.cd) + 0.035], kb, paint); SH['h' + kh] ||= yield* sculptSteps(headF, [-0.125, -0.01, -0.115], [0.125, 0.225, 0.215], kh, headPaint);
    const h = lay(SH['h' + kh], 'head', b, { s: b.hd, at: [0, HP[1] + u, HP[2]], fix: hu && ((c, x, y, z, o, k) => { // a black eye: its socket is turned inside out into a swollen lid
      const j = k * 3, v = [x - es * (EYE[0] + 0.001), y - EYE[1], z - EYE[2] + 0.002], d = hypot(...v), q = max(ss(0.046, 0.022, d), ss(0.024, 0.01, hypot(x + es * 0.05, y - 0.045, z - 0.06)));
      if (d < 0.0212) { const a = v[0] * LID[0] * es + v[1] * LID[1] + v[2] * LID[2], w = a < 0.001 ? 2 * a - 0.002 : 0, e = v.map((r, i) => r - w * LID[i] * (i ? 1 : es)), l = hypot(...e); for (let i = 0; i < 3; i++) { o.pos[j + i] += (e[i] * (0.0215 / l) - v[i]) * b.hd[i]; o.nor[j + i] = e[i] / l; } o.fur[j] = 0.1; }
      else o.fur[j] *= 1 - 0.6 * q;
      return mixc(c, bl, q * (d < 0.0212 ? 0.82 : 0.7));
    }) });
    if (hu) { // a piece is missing from one ear
      const e = H3(b, es * -0.092, 0.198, -0.036), R = 0.019, I = h.idx, out = [], F = Array.from({ length: h.vc }, (_, k) => hypot(h.pos[k * 3] - e[0], h.pos[k * 3 + 1] - e[1]));
      for (let k = 0; k < I.length; k += 3) if (F[I[k]] > R || F[I[k + 1]] > R || F[I[k + 2]] > R) out.push(I[k], I[k + 1], I[k + 2]);
      for (let k = 0; k < h.vc; k++) if (F[k] < R && F[k] > 0) for (const c of [0, 1]) h.pos[k * 3 + c] = e[c] + ((h.pos[k * 3 + c] - e[c]) * R) / F[k];
      h.idx = out;
    }
    const L = [body, h]; yield;
    if (all) {
      SH.hand ||= yield* sculptSteps(handF, [-0.032, -0.074, -0.02], [0.036, 0.02, 0.04], lite ? 0.0046 : 0.0036, limbPaint(handF)); SH.foot ||= yield* sculptSteps(footF, [-0.034, -0.03, -0.03], [0.034, 0.022, 0.092], lite ? 0.0056 : 0.0044, limbPaint(footF));
      for (const s of b.one ? [1] : [1, -1]) L.push(lay(SH.hand, 'aH' + (s > 0 ? 'L' : 'R'), b, { s: [hs, hs, hs], ry: -1.35, rz: s * AR, at: [s * WR[0], WR[1], WR[2]], mir: s }));
      for (const s of [1, -1]) L.push(lay(SH.foot, 'lF' + (s > 0 ? 'L' : 'R'), b, { s: [fs, 1, fs], at: [s * AN[0], AN[1], AN[2]], mir: s }));
    } else for (const g of L) { const I = g.idx, out = []; for (let k = 0; k < I.length; k += 3) if (g.fur[I[k] * 3] + g.fur[I[k + 1] * 3] + g.fur[I[k + 2] * 3] > 0.06) out.push(I[k], I[k + 1], I[k + 2]); g.idx = out; }
    yield; return L;
  };
  const hi = sk.id.head, aL = sk.id.aUL, aR = sk.id.aUR, o = { mid: 0.36, rad: 0.8, w: (i, p) => (i === aL || i === aR ? ss(b.sx * 0.74, b.sx * 1.12, abs(p.x)) ** 3 : 1), // (his ribs, and the straps on them, stay where they are when he lifts an arm)
    flow: (p, v, n, k) => { if (k === hi) v.set(p.x * 0.9, p.y - HP[1] - u - 0.05, p.z - HP[2] - 0.21); } };
  const geo = skinGeo(yield* make(lite ? 0.0086 : 0.0066, lite ? 0.0062 : 0.0048, 1), sk, o); yield; const sgeo = skinGeo(yield* make(lite ? 0.0125 : 0.0098, lite ? 0.0088 : 0.007), sk, o); yield;
  const tail = new GB(), Q = pal(b).q, tc = ((Q[0] ** (1 / 2.2)) * 255 << 16) | ((Q[1] ** (1 / 2.2)) * 255 << 8) | ((Q[2] ** (1 / 2.2)) * 255);
  taperTube(tail, Array.from({ length: 7 }, (_, k) => [0, 0.187 + u - k * 0.0229, -0.075 - k * 0.0905]), 0.0132, 0.0036, tc, lite ? 22 : 34, lite ? 7 : 9);
  const parts = gear(b, f0, { straps }); parts.push([tail, null]); if (b.one) parts.push([beltKit(f, y0, CY).g, null]);
  for (const [g] of parts) for (let k = 0; k < g.vc; k++) if (g.mat[k] === LIGHT) for (let c = 0; c < 3; c++) g.col[k * 3 + c] *= 1.25;
  return [geo, sgeo, gearGeo(parts, sk, o)];
}
const H3 = (b, x, y, z) => [x * b.hd[0] + HP[0], y * b.hd[1] + HP[1] + b.up, z * b.hd[2] + HP[2]];

// ------------------------------------------------------------------ one of them
// i: which (0 Peer, 1 Ping, 2 Buffer, 3 Firewall, 4 Toast, 5 the Gnawer). Until it is sculpted there is nothing to see (m.ready)
export function makeRat(i, lite) {
  const b = BODY[i], root = new Group(), rig = new Group(), sk = skel(b), m = { root, rig, sk, b, ready: 0, j: joints(b), lock: [b.sx + 0.088, 0.412 + b.up + (b.hurt ? 0.122 : 0.142), -0.022] }; root.add(rig); root.scale.setScalar(b.sz);
  const F = (m.fur = furSkin({ sk, len: 0.0165, f1: 170, f2: 620, root: 0.6, tip: i === 4 ? 0.34 : 0.24, rough: 0.76, rim: i === 4 ? 0x9fb4d8 : 0xffe6dc, rimK: i === 4 ? 0.05 : 0.12, spec: 0.7, physical: !lite, sheen: 0x8a7460 }));
  const add = (par, g, mat, sh = true) => { const me = new Mesh(g, mat); me.castShadow = sh; me.receiveShadow = !lite; par.add(me); return me; };
  const body = add(rig, blank(), F.base), gm = add(rig, blank(), gearSkin(sk, F.u)); body.customDepthMaterial = gm.customDepthMaterial = F.depth; m.coat = shellMesh(blank(), F, 1); m.coat.receiveShadow = !lite; rig.add(m.coat);
  const hd = sk.g('head', rig), eg = new GB(), hl = new GB();
  for (const s of [-1, 1]) { const e = H3(b, s * EYE[0], EYE[1], EYE[2]).map((v, k) => v - sk.P[sk.id.head].getComponent(k)); if (b.hurt && s === (b.hurt === 1 ? -1 : 1)) continue; eg.sphere(0.0192, b.bad ? 0x2a0602 : 0x0a0707, { x: e[0], y: e[1], z: e[2] }, 18, 14); if (b.bad) hl.sphere(0.0105, 0xffffff, { x: e[0] + s * 0.0035, y: e[1] + 0.001, z: e[2] + 0.0098 }, 12, 8); else hl.sphere(0.0036, 0xffffff, { x: e[0] - 0.006, y: e[1] + 0.008, z: e[2] + 0.0165 }, 8, 6); }
  const eyes = [add(hd, eg.build(), eyeMaterial(), false), add(hd, hl.build(), glowMat({ color: b.bad ? hdr(0xff3a12, 2.6) : hdr(0xffffff, 1.2), vertexColors: false }), false)]; m.shown = [body, gm, m.coat, ...eyes]; for (const q of m.shown) q.visible = false;
  // groups on the arms' bones in which an arm hangs straight down (the machine's arm, a gun in the hand)
  m.arms = [1, -1].map((s) => { const w = (k) => { const g = new Group(); g.rotation.z = s * AR; sk.g(k + (s > 0 ? 'L' : 'R'), rig).add(g); return g; }; return { up: w('aU'), fore: w('aF') }; });
  if (b.one) cyberArm2(m.arms[1].up, m.arms[1].fore, (par, g, mat = worldMat({ char: 1 }), sh = true) => { const q = add(par, g, mat, sh); m.shown.push(q); q.visible = false; return q; }, glowMat({ color: hdr(CY, 2.6) }), -1, 1.35);
  if (b.bad) { // the baseball bat: ash wood, a taped grip, dents
    const g = new GB().lathe([[0, -0.05], [0.016, -0.049], [0.0175, -0.044], [0.0165, -0.039], [0.0098, -0.034], [0.0092, 0.06], [0.0105, 0.13], [0.0165, 0.22], [0.0245, 0.3], [0.0272, 0.36], [0.0268, 0.395], [0.022, 0.41], [0.012, 0.4165], [0, 0.418]], 0xb98a52, { m: T.wood }, lite ? 10 : 18).cyl(0.0112, 0.0112, 0.088, 0x231a14, { y: 0.008, m: T.plain }, 12).cyl(0.0276, 0.0276, 0.012, 0x7a2018, { y: 0.352, m: T.paint }, 18);
    m.bat = add(rig, g.build(), worldMat({ char: 1 })); m.shown.push(m.bat); m.bat.visible = false;
  }
  folkJob('pe' + i, () => build(i, m, lite), ([g, h, k]) => { body.geometry = g; gm.geometry = k; m.coat.geometry = shellGeo(h); for (const q of m.shown) q.visible = true; m.ready = 1; });
  return m;
}

// ------------------------------------------------------------------ how they stand and move
const _t = new Vector3(), _p = new Vector3(), _q = new Quaternion(), _e = new Euler(), FW = new Vector3(0, 0, 1), BW = new Vector3(0, 0, -1), DN = [1, -1].map((s) => new Quaternion().setFromAxisAngle(FW, -s * AR)), DU = DN.map((q) => q.clone().invert());
const eu = (x, y, z) => _q.setFromEuler(_e.set(x, y, z, 'XYZ')), sm = (k) => ((k = sat(k)), k * k * (3 - 2 * k)), mix = (a, b, k) => a + (b - a) * k;
// an arm, turned by these angles from hanging straight down: the upper arm (x: back +, z: out from the body), then the forearm; tw: the hand turned outwards
function arm(sk, i, ux, uz, fx, fz, tw = 0) { const k = i ? 'R' : 'L'; sk.q[sk.id['aH' + k]].setFromAxisAngle(_t.set(i ? -SX : SX, -CX, 0), i ? -tw : tw); sk.q[sk.id['aU' + k]].copy(eu(ux, 0, uz)).multiply(DN[i]); sk.q[sk.id['aF' + k]].copy(DU[i]).multiply(eu(fx, 0, fz)).multiply(DN[i]); }
// a hand (0 his left, 1 his right) to a place in root space, k of the way, the elbow towards (px, py, pz)
const _w = new Vector3();
function reach(sk, i, x, y, z, px, py, pz, k = 1) { const a = sk.id[i ? 'aUR' : 'aUL']; _t.set(x, y, z); if (k < 1) _t.lerp(_w.copy(sk.T[a + 2]), 1 - k); sk.ik(a, _t, _p.set(px, py, pz).normalize(), BW); sk.one(a + 2); }
// the tail laid along these ways instead, k of the way there, never through the floor
const HUNG = [[0.1, -0.9, -0.42], [0.25, -0.96, 0.08], [0.75, -0.62, 0.2], [0.98, -0.12, 0.15], [0.95, 0, 0.3]], LAID = [[0.55, -0.5, -0.6], [0.95, -0.2, -0.1], [1, -0.05, 0.12], [0.9, 0, 0.42], [0.6, 0, 0.8]];
function tail(sk, D, s, k) {
  const i0 = sk.id.t0; for (let i = 0; i < 5; i++) {
    const b = i0 + i; sk.one1(b); _t.copy(sk.E[b]).sub(sk.P[b]); const L = _t.length(), T = sk.T[b]; _p.set(D[i][0] * s, D[i][1], D[i][2]).normalize(); _q.setFromUnitVectors(_t.normalize(), _p); sk.Q[b].slerp(_q, k);
    _p.copy(_t).applyQuaternion(sk.Q[b]); const y = max(-1, min(1, (0.016 - T.y) / L)); if (_p.y < y) { const h = Math.sqrt(1 - y * y) / (hypot(_p.x, _p.z) || 1); _p.set(_p.x * h, y, _p.z * h); sk.Q[b].setFromUnitVectors(_t, _p); }
  }
}
// o: mv walking 0..1, ph its phase, talk, wave, look and lookX (where the head turns), gun, held (at the wall, his hands in the locks), hurt (which leg he spares: 1 his left, -1),
// sit (slumped on the floor, his back to the wall), bend, lean, jerk (a blow just now, from side), arm and hug ({ i, x, y, z, k }: a hand over the other's shoulders, round his back),
// help ({ x, y, z, k }: both hands down to someone), bat ({ x, y, z, d, tw, ln }: held in both hands), side: where his tail lies
export function poseRat(m, o, t) {
  const { sk, b, j } = m, id = sk.id, k = o.mv || 0, ph = o.ph || 0, h = o.held || 0, d = o.sit || 0, talk = (o.talk || 0) * (1 - h), nod = o.talk || 0, w = o.wave || 0, g = o.gun || 0, L = o.hurt || 0, al = abs(L), J = o.jerk || 0, sd = o.side || 1, B = o.bat, wide = 0.05 + max(0, b.ww - 0.055) * 4.2 + max(0, b.at - 1) * 0.34;
  const br = sin(t * (d || L ? 3.1 : 2.2) + b.sx * 90), lim = L ? 0.5 : 1, bob = (abs(cos(ph)) * 0.011 - 0.004) * k, dip = L ? max(0, L * sin(ph)) * 0.02 * k : 0, step = (o.st || 0.06) * k * (L ? 0.8 : 1), run = sat(((o.st || 0) - 0.084) / 0.034) * k, sway = sin(t * 0.8 + b.sx * 60) * (1 - k) * (1 - h);
  sk.o[id.hips].set(L * 0.012 * k * sin(ph) - 0.008 * L * (1 - d) * (1 - h) + 0.004 * sway, -0.006 - bob - dip - 0.016 * al * (1 - d) - d * (j.hy - 0.058) - h * (L ? 0.016 : 0.004), -d * 0.012 - h * 0.012);
  sk.r('hips', 0.02 + 0.05 * k + 0.12 * run - d * 0.38 + J * 0.1 + (o.bend || 0) * 0.35, 0.09 * k * sin(ph) + J * 0.25 * sd + (B ? B.tw * 0.35 : 0), L * 0.09 * k * cos(ph) + 0.05 * L * (1 - d) + (o.lean || 0) * 0.4 + 0.012 * sway);
  sk.r('chest', 0.03 + 0.01 * br + al * 0.2 * (1 - h) + d * 0.32 + (o.bend || 0) + J * 0.35 + (B ? B.ln : 0), -0.16 * k * lim * sin(ph) + J * 0.3 * sd + (B ? B.tw * 0.65 : 0), -0.05 * L + (o.lean || 0) * 0.6 - 0.02 * sway);
  sk.r('head', (o.lookX || 0) - al * 0.12 * (1 - d) * (1 - h) + d * 0.34 + h * (L ? 0.62 : 0.02) - (o.bend || 0) * 0.5 + nod * sin(t * 5.2) * 0.05 + sin(t * 1.1) * 0.03 - J * 0.6, (o.look || 0) - (B ? B.tw * 0.6 : 0), sin(t * 0.7 + b.sx * 40) * 0.03 + J * 0.3 * sd - (o.lean || 0) * 0.6 + d * 0.12 * L);
  // arms: they swing, talk along, wave now and then; the hurt ones hold their side
  arm(sk, 0, -sin(ph) * 0.4 * k * lim + talk * (-0.35 + sin(t * 2.3) * 0.12) - 0.1 * al, 0.06 + wide + talk * 0.12, -0.24 - 0.25 * k - 0.5 * run - talk * (0.85 + sin(t * 3.1) * 0.25) - 0.35 * al, -wide * 0.5, 1.5 * h);
  arm(sk, 1, sin(ph) * 0.36 * k * lim - 0.25 * w - 0.1 * al, -0.06 - wide * (1 - w) - 1.25 * w, (-0.22 - 0.2 * k - 0.5 * run - 0.35 * al) * (1 - w), wide * 0.5 * (1 - w) + w * (-1.7 + sin(t * 8) * 0.28), 1.4 * w + 1.5 * h);
  for (let i = 0; i < 5; i++) sk.r('t' + i, (i ? -0.07 : 0.24) + (i === 1 ? 0.03 : 0), sin(t * 1.3 - i * 0.75) * (0.12 + 0.05 * i) + sin(ph - i * 0.6) * 0.1 * k, 0);
  sk.fk();
  // feet: set down flat, one after the other; a hurt leg only just touches the floor
  for (const [n, s] of [['L', 1], ['R', -1]]) {
    const i = id['lT' + n], f = ph + (s > 0 ? 0 : PI), sp = L === s ? 1 - h : 0, a = j.AN, lift = max(0, sin(f)) * (sp ? 0.014 : 0.034 + 0.03 * run) * k + sp * 0.012 * (1 - d);
    _t.set(s * (a[0] + d * 0.035 + 0.012 * h), a[1] + lift, a[2] - cos(f) * step * (sp ? 0.6 : 1) + d * (0.16 + 0.012 * s) + sp * 0.022 * (1 - d) + h * 0.022);
    sk.ik(i, _t, _p.set(s * (0.12 + 0.35 * d), 0.6 * d, 1).normalize(), FW); sk.Q[i + 2].copy(eu(max(0, -cos(f)) * 0.3 * k * (sin(f) > 0 ? 1 : 0) + sp * 0.22 * (1 - d) - d * 0.55, s * (0.12 + 0.3 * d), 0));
  }
  if (h > 0.01) { for (const s of [0, 1]) reach(sk, s, (s ? -1 : 1) * m.lock[0], m.lock[1], m.lock[2], s ? -0.6 : 0.6, -1, -0.5, h); tail(sk, HUNG, sd, h); }
  if (d > 0.01) { // one hand on his side, the other on the floor
    tail(sk, LAID, sd, d); const s = L > 0 ? 0 : 1, q = s ? -1 : 1; sk.at(id.hips, q * (b.ww + 0.012), 0.3 + b.up, 0.05, _w); reach(sk, s, _w.x, _w.y, _w.z, q, -0.2, -0.5, d); reach(sk, 1 - s, -q * (b.sx + 0.06), 0.03, 0.03, -q, 0.1, -0.8, d);
  }
  const C = id.chest, at = (x, y, z) => sk.at(C, x, y, z, _w);
  if (g > 0.01) { at(-0.035, j.ys - 0.115, 0.15); reach(sk, 1, _w.x, _w.y, _w.z, -1, -0.6, -0.3, g); at(0.03, j.ys - 0.1, 0.19); reach(sk, 0, _w.x, _w.y, _w.z, 1, -0.7, -0.2, g); }
  if (o.help) for (const s of [0, 1]) reach(sk, s, o.help.x + (s ? -0.03 : 0.03), o.help.y, o.help.z, s ? -1 : 1, 0.2, -0.6, o.help.k);
  if (o.arm) reach(sk, o.arm.i, o.arm.x, o.arm.y, o.arm.z, (o.arm.i ? -1 : 1) * 0.5, 0.35, -1, o.arm.k ?? 1);
  if (o.hug) reach(sk, o.hug.i, o.hug.x, o.hug.y, o.hug.z, o.hug.i ? -1 : 1, -0.4, -0.6, o.hug.k ?? 1);
  if (B) { // the bat, and a hand at each end of its grip
    const c = at(B.x, B.y, B.z).toArray(), v = _p.set(...B.d).normalize().toArray(); m.bat.position.set(...c); m.bat.quaternion.setFromUnitVectors(_t.set(0, 1, 0), _p);
    for (const s of [0, 1]) { const q = s ? 0.028 : -0.022; reach(sk, s, c[0] + v[0] * q + (s ? -0.016 : 0.016), c[1] + v[1] * q - 0.012, c[2] + v[2] * q - 0.02, s ? -1 : 1, -0.75, -0.35); }
  }
  sk.push();
}
// The blow with the bat, by its time t (0..1.35 s): over the shoulder, across, and back; it hits at HIT
export const HIT = 0.56;
const SWING = [[0, -0.05, 0.31, 0.15, -0.35, 1, 0.1, 0, 0], [0.4, -0.1, 0.43, 0.06, -0.5, 0.7, -0.75, -0.75, 0.05], [HIT, 0.02, 0.33, 0.2, -0.05, -0.02, 1, 0.35, 0.2], [0.7, 0.07, 0.32, 0.18, 0.85, -0.08, 0.6, 0.8, 0.18], [0.92, 0.07, 0.32, 0.18, 0.8, 0.05, 0.6, 0.7, 0.12], [1.35, -0.05, 0.31, 0.15, -0.35, 1, 0.1, 0, 0]];
export function swing(t) {
  let i = 0; while (i < SWING.length - 2 && t > SWING[i + 1][0]) i++; const A = SWING[i], Z = SWING[i + 1], k = i === 1 ? sat((t - A[0]) / (Z[0] - A[0])) ** 1.6 : sm((t - A[0]) / (Z[0] - A[0])), v = A.map((a, c) => mix(a, Z[c], k));
  return { x: v[1], y: v[2], z: v[3], d: [v[4], v[5], v[6]], tw: v[7], ln: v[8] };
}
