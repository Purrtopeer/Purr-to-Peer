// (v52) The royal family's bodies: Abratul the Rat King, Nrata the Rat Queen and their five children, each sculpted from its
// own measurements: Bratla the bully, Arata the vain one, Hratu with the dynamite, Greata the quiet one, Drat the kid. Two
// builds: on two legs (the King, Bratla, Hratu, Drat) and on four (the Queen, Arata, Greata), one rat's head in many shapes.
// Bind pose: facing +z, feet on y = 0; metres at the King's size.
import { GB } from './geo.js';
import { srgbLin as C, mixc, ss, sat, sU, sX, E, S, K, vn, sculptSteps } from './sdf.js';
import { skinGeo } from './rig.js';
const { abs, sin, cos, max, min, sqrt, hypot, PI } = Math;

// ---------------------------------------------------------------- the head, from the middle of the skull, muzzle along +z
// h: size, mz muzzle length, mw its width, ck cheeks, br brow, er ear size, et ear tilt, sk skull height
export const HD = { eye: [0.119, 0.052, 0.136], er: 0.0445, ry: 0.86, rx: -0.12, jaw: [0, -0.066, 0.03] };
const H = { ear: 1, in: 0, nose: 1, sock: 1, lip: 1 }; // the last point's distances, for the paint
export function ratHead(x, y, z, h) {
  const ax = abs(x), mz = h.mz, mw = h.mw;
  let d = E(x, y - 0.025, z + 0.05, 0.162, 0.142 * h.sk, 0.19);
  d = sU(d, E(x, y - 0.045, z - 0.09, 0.115, 0.088 * h.sk, 0.15), 0.06); // forehead
  d = sU(d, E(ax - 0.1, y + 0.045, z - 0.03, 0.09 * h.ck, 0.1 * h.ck, 0.13), 0.06); // chewing muscles
  d = sU(d, K(x, y + 0.012, z - 0.12, 0, -0.03, 0.3 * mz, 0.112 * mw, 0.056 * mw), 0.06); // muzzle
  d = sU(d, K(x, y - 0.03, z - 0.14, 0, -0.05, 0.27 * mz, 0.05, 0.028), 0.05); // bridge
  d = sU(d, E(ax - 0.045 * mw, y + 0.062, z - 0.12 - 0.235 * mz, 0.052 * mw, 0.043, 0.075), 0.028); // whisker pads
  const nose = E(x, y + 0.03, z - 0.128 - 0.33 * mz, 0.036, 0.027, 0.028); H.nose = nose;
  d = sU(d, nose, 0.014);
  if (y < 0.0 && z > 0.05) d = sX(d, -E(x, y + 0.155, z - 0.23 * mz, 0.07 * mw, 0.062, 0.21 * mz), 0.014); // the roof of the mouth
  if (z > 0.3) { d = sX(d, -E(ax - 0.016, y + 0.034, z - 0.153 - 0.33 * mz, 0.0085, 0.006, 0.011), 0.005); d = sX(d, -K(x, y + 0.052, z - 0.157 - 0.33 * mz, 0, -0.035, -0.012, 0.004, 0.004), 0.008); }
  const sk = S(ax - HD.eye[0], y - HD.eye[1], z - HD.eye[2], HD.er + 0.001); H.sock = sk;
  d = sX(d, -sk, 0.016);
  // ears: thin, round, cupped, set at the back
  if (y > 0.04 && z < 0.14) {
    const er = h.er, l = h.et, ex = ax - 0.118 - er * 0.35 * sin(l), ey = y - 0.125 - er * 0.62 * cos(l), ez = z + 0.055, X1 = ex * cos(l) - ey * sin(l), Y1 = ex * sin(l) + ey * cos(l), c = 0.86, s = 0.51, X2 = X1 * c - ez * s, Z2 = X1 * s + ez * c;
    let e = E(X2, Y1, Z2, er * 0.88, er, 0.022 + er * 0.05); const inn = E(X2, Y1 - er * 0.02, Z2 - 0.026 - er * 0.02, er * 0.74, er * 0.84, 0.024 + er * 0.06); H.in = inn;
    e = sX(e, -inn, 0.008);
    if (h.notch && x > 0) e = sX(e, -S(X2 - er * 0.75, Y1 - er * 0.45, Z2, er * 0.36), 0.01); // a bite out of one
    H.ear = e; d = sU(d, e, 0.03);
  } else { H.ear = 1; H.in = 1; }
  return d;
}
// the lower jaw, its own piece (it turns about its hinge)
export function ratJaw(x, y, z, h) {
  const mz = h.mz, mw = h.mw;
  let d = K(x, y + 0.1, z - 0.05, 0, -0.022, 0.265 * mz, 0.074 * mw, 0.036 * mw);
  d = sU(d, E(abs(x) - 0.06, y + 0.085, z - 0.02, 0.04, 0.05, 0.08), 0.04);
  d = sU(d, E(x, y + 0.13, z - 0.04 - 0.265 * mz, 0.032 * mw, 0.024, 0.034), 0.02); // chin
  return sX(d, y + 0.093 + 0.075 * (z - 0.05), 0.012);
}

// ---------------------------------------------------------------- on two legs. b: measurements (1 = the King's)
export function bipedJoints(b) {
  const L = b.leg, A = b.arm, Tq = b.torso, hy = 0.9 * L, up = (y) => hy + (y - 0.9) * Tq, sw = 0.36 * b.sh;
  const HI = [0.18 * b.hip, hy, 0], KN = [0.25 * b.hip, 0.54 * L, 0.17 * L], HK = [0.235 * b.hip, 0.15, -0.09], BA = [0.245 * b.hip, 0.055, 0.12], TO = [0.255 * b.hip, 0.03, 0.29];
  const SH = [sw, up(1.55), 0.0], EL = [sw + 0.23 * A, up(1.55) - 0.3 * A, -0.03], WR = [sw + 0.4 * A, up(1.55) - 0.6 * A, 0.04], HT = [sw + 0.47 * A, up(1.55) - 0.76 * A, 0.1];
  const NK = [0, up(1.66), 0.08], HP = [0, up(1.66) + 0.13 * b.neck, 0.08 + 0.15 * b.neck], HC = [0, HP[1] + 0.08 * b.head, HP[2] + 0.09 * b.head];
  const TL = [0, up(0.95), -0.23 * b.hip], td = [0, -0.55, -0.8352], tl = b.tail / 9;
  return { hy, up, HI, KN, HK, BA, TO, SH, EL, WR, HT, NK, HP, HC, TL, td, tl };
}
export function bipedSkel(b) {
  const j = b.j || (b.j = bipedJoints(b)), u = j.up, d = {
    hips: [0, 0, u(0.95), -0.02, 0, u(1.04), 0, 0.33 * b.hip, [0, -1, -0.2]],
    belly: ['hips', 0, u(1.13), 0.01, 0, u(1.28), 0.02, 0.34 * b.belly, [0, -1, 0]],
    chest: ['belly', 0, u(1.36), 0.02, 0, u(1.58), 0.02, 0.36 * b.chest, [0, -1, 0]],
    neck: ['chest', ...j.NK, ...j.HP, 0.2, [0, -0.85, -0.5]],
    head: ['neck', ...j.HP, j.HC[0], j.HC[1], j.HC[2] + 0.12, 0.27 * b.head, [0, 0, -1]],
    jaw: ['head', j.HC[0], j.HC[1] + HD.jaw[1] * b.head, j.HC[2] + HD.jaw[2] * b.head, 0, j.HC[1] - 0.12 * b.head, j.HC[2] + 0.3 * b.head, 0.0001],
  };
  limbs(d, j, b); return d;
}
function limbs(d, j, b) {
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    const m = (q) => [s * q[0], q[1], q[2]], e = b.hd, hs = b.head;
    d['ear' + k] = ['head', s * 0.118 * hs, j.HC[1] + 0.11 * hs, j.HC[2] - 0.05 * hs, s * (0.118 + e.er * 1.3 * sin(e.et)) * hs, j.HC[1] + (0.125 + e.er * 1.5 * cos(e.et)) * hs, j.HC[2] - 0.06 * hs, 0.05 * hs];
    d['aU' + k] = ['chest', ...m(j.SH), ...m(j.EL), 0.145 * b.fat]; d['aF' + k] = ['aU' + k, ...m(j.EL), ...m(j.WR), 0.105 * b.fat]; d['aH' + k] = ['aF' + k, ...m(j.WR), ...m(j.HT), 0.09];
    d['lT' + k] = ['hips', ...m(j.HI), ...m(j.KN), 0.18 * b.fat]; d['lS' + k] = ['lT' + k, ...m(j.KN), ...m(j.HK), 0.11 * b.fat]; d['lF' + k] = ['lS' + k, ...m(j.HK), ...m(j.BA), 0.08]; d['lO' + k] = ['lF' + k, ...m(j.BA), ...m(j.TO), 0.08];
  }
  for (let i = 0; i < 9; i++) d['t' + i] = [i ? 't' + (i - 1) : 'hips', ...j.TL.map((v, c) => v + j.td[c] * j.tl * i), ...j.TL.map((v, c) => v + j.td[c] * j.tl * (i + 1)), i ? 0.07 : 0.05];
}
const cone = (d, x, y, z, a, c, ra, rb, k) => sU(d, K(x - a[0], y - a[1], z - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2], ra, rb), k);
const FING = [-1.5, -0.5, 0.5, 1.5];
// a hand hanging from the wrist W towards T: palm to the body (u), four fingers curled in a little, the thumb in front (v68: it bent to the back of the hand); f: how thick
function hand(d, x, y, z, W, T, f) {
  let vx = T[0] - W[0], vy = T[1] - W[1], vz = T[2] - W[2]; const l = hypot(vx, vy, vz); vx /= l; vy /= l; vz /= l;
  const px = x - W[0], py = y - W[1], pz = z - W[2], a = px * vx + py * vy + pz * vz; // along the hand
  // the palm's plane: across = z x along, out = along x across
  const cx = vy, cy = -vx, cl = hypot(cx, cy), ux = cx / cl, uy = cy / cl, u = px * ux + py * uy, w = px * (-uy * vz) + py * (ux * vz) + pz * (uy * vx - ux * vy);
  let q = E(u * 0.0 + w, a - 0.055 * f, u, 0.058 * f, 0.07 * f, 0.036 * f);
  for (const i of FING) q = sU(q, K(w - i * 0.027 * f, a - 0.1 * f, u, i * 0.012 * f, 0.085 * f * (1 - abs(i) * 0.08), 0.02 * f, 0.0185 * f, 0.0135 * f), 0.012);
  q = sU(q, K(w + 0.046 * f, a - 0.035 * f, u - 0.008 * f, 0.012 * f, 0.062 * f, 0.036 * f, 0.021 * f, 0.0145 * f), 0.014);
  return sU(d, q, 0.03 * f);
}
function hindFoot(d, ax, y, z, j) {
  d = cone(d, ax, y, z, j.HK, j.BA, 0.06, 0.047, 0.03);
  d = sU(d, E(ax - j.BA[0], y - 0.043, z - j.BA[2] - 0.02, 0.068, 0.038, 0.1), 0.03);
  for (let i = 0; i < 5; i++) { const t = i - 2; d = sU(d, K(ax - j.BA[0] - t * 0.0235, y - 0.032, z - j.BA[2] - 0.07, t * 0.022, -0.008, [0.11, 0.16, 0.172, 0.158, 0.1][i], 0.0195, 0.0135), 0.011); }
  return sX(d, -y + 0.002, 0.01);
}
export function bipedField(b) {
  const j = b.j || (b.j = bipedJoints(b)), u = j.up, hs = b.head, T = b.torso, f = b.fat, cw = b.chest, bw = b.belly, hw = b.hip, hd = b.hd;
  const yc = u(1.5), yb = u(1.2), yh = u(0.98), yn = j.NK[1] - 0.06;
  const F = (p) => {
    const x = p[0], y = p[1], z = p[2], ax = abs(x);
    let d = 1;
    if (y > j.HC[1] - 0.3 * hs && z > j.HC[2] - 0.42 * hs) d = ratHead(x / hs, (y - j.HC[1]) / hs, (z - j.HC[2]) / hs, hd) * hs; else H.ear = H.in = H.nose = H.sock = 1;
    if (y > yn - 0.25) d = sU(d, K(x, y - yn, z + 0.02, 0, j.HP[1] - yn + 0.03, j.HP[2] + 0.03, 0.2 * f, 0.155 * hs), 0.09); // neck
    if (y > 0.5 * j.hy) {
      let t = E(x, y - yc, z - 0.01, 0.33 * cw, 0.27 * T, 0.255 * cw); // ribs
      t = sU(t, E(x, y - yb, z - 0.05 * bw, 0.29 * bw, 0.25 * T, 0.265 * bw), 0.14); // belly
      t = sU(t, E(x, y - yh, z + 0.03, 0.285 * hw, 0.2, 0.25 * hw), 0.12); // hips
      t = sU(t, E(x, y - yc - 0.12, z + 0.11, 0.26 * cw, 0.17, 0.17), 0.1); // the hump of the shoulders
      t = sU(t, E(ax - 0.13 * cw, y - yc - 0.03, z - 0.17 * cw, 0.14 * cw, 0.11, 0.09), 0.06); // breast
      d = sU(d, t, 0.09);
      // arms
      let a = S(ax - j.SH[0], y - j.SH[1], z, 0.155 * f);
      a = cone(a, ax, y, z, j.SH, j.EL, 0.128 * f, 0.092 * f, 0.06);
      a = sU(a, E(ax - (j.SH[0] + j.EL[0]) / 2 - 0.01, y - (j.SH[1] + j.EL[1]) / 2, z - 0.045 * f, 0.085 * f, 0.13, 0.075 * f), 0.05); // biceps
      a = cone(a, ax, y, z, j.EL, j.WR, 0.098 * f, 0.056 * f, 0.05);
      if (y < j.WR[1] + 0.12) a = hand(a, ax, y, z, j.WR, j.HT, b.hand);
      d = sU(d, a, 0.07);
    }
    if (y < j.hy + 0.3) {
      const kx = (j.HI[0] + j.KN[0]) / 2, ky = (j.HI[1] + j.KN[1]) / 2, kz = (j.HI[2] + j.KN[2]) / 2, an = 0.42, sn = sin(an), cs = cos(an), Y = y - ky - 0.04, Z = z - kz + 0.01;
      let l = E(ax - kx, cs * Y - sn * Z, sn * Y + cs * Z, 0.165 * f, 0.27 * b.leg, 0.2 * f); // haunch
      l = cone(l, ax, y, z, j.KN, j.HK, 0.115 * f, 0.058, 0.07);
      l = sU(l, E(ax - (j.KN[0] * 0.6 + j.HK[0] * 0.4), y - (j.KN[1] * 0.6 + j.HK[1] * 0.4), z - (j.KN[2] * 0.6 + j.HK[2] * 0.4) + 0.05, 0.085 * f, 0.13 * b.leg, 0.085 * f), 0.05); // calf
      if (y < 0.3) l = hindFoot(l, ax, y, z, j);
      d = sU(d, l, 0.08);
    }
    return d;
  };
  return F;
}

// ---------------------------------------------------------------- on four legs
export function quadJoints(b) {
  const L = b.leg, hy = 0.6 * L, len = b.torso, zh = -0.44 * len, zs = 0.4 * len, sy = 0.56 * L;
  const HI = [0.16 * b.hip, hy, zh], KN = [0.215 * b.hip, 0.36 * L, zh + 0.19], HK = [0.2 * b.hip, 0.14, zh - 0.1], BA = [0.205 * b.hip, 0.045, zh + 0.08], TO = [0.215 * b.hip, 0.026, zh + 0.235];
  const SH = [0.165 * b.sh, sy, zs], EL = [0.205 * b.sh, 0.32 * L, zs - 0.09], WR = [0.185 * b.sh, 0.085, zs + 0.02], HT = [0.19 * b.sh, 0.03, zs + 0.13];
  const NK = [0, 0.7 * L, zs + 0.1], HP = [0, 0.7 * L + 0.13 * b.neck, zs + 0.1 + 0.17 * b.neck], HC = [0, HP[1] + 0.05 * b.head, HP[2] + 0.1 * b.head];
  const TL = [0, hy + 0.08, zh - 0.24 * b.hip], td = [0, -0.2, -0.98], tl = b.tail / 9;
  return { hy, zh, zs, HI, KN, HK, BA, TO, SH, EL, WR, HT, NK, HP, HC, TL, td, tl };
}
export function quadSkel(b) {
  const j = b.j || (b.j = quadJoints(b)), y = 0.68 * b.leg, d = {
    hips: [0, 0, y, j.zh + 0.02, 0, y, j.zh + 0.12, 0.24 * b.hip, [0, -0.25, -1]],
    belly: ['hips', 0, y + 0.02, j.zh * 0.45, 0, y, j.zh * 0.05, 0.25 * b.belly, [0, -0.25, -1]],
    chest: ['belly', 0, y, j.zs * 0.35, 0, y, j.zs * 0.9, 0.25 * b.chest, [0, -0.3, -1]],
    neck: ['chest', ...j.NK, ...j.HP, 0.165, [0, -0.4, -1]],
    head: ['neck', ...j.HP, j.HC[0], j.HC[1], j.HC[2] + 0.12, 0.27 * b.head, [0, 0, -1]],
    jaw: ['head', j.HC[0], j.HC[1] + HD.jaw[1] * b.head, j.HC[2] + HD.jaw[2] * b.head, 0, j.HC[1] - 0.12 * b.head, j.HC[2] + 0.3 * b.head, 0.0001],
  };
  limbs(d, j, { ...b, fat: b.fat * 0.72 }); return d;
}
export function quadField(b) {
  const j = b.j || (b.j = quadJoints(b)), hs = b.head, f = b.fat, cw = b.chest, bw = b.belly, hw = b.hip, L = b.leg, ty = 0.68 * L, hd = b.hd;
  return (p) => {
    const x = p[0], y = p[1], z = p[2], ax = abs(x);
    let d = 1;
    if (z > j.HC[2] - 0.4 * hs && y > j.HC[1] - 0.32 * hs) d = ratHead(x / hs, (y - j.HC[1]) / hs, (z - j.HC[2]) / hs, hd) * hs; else H.ear = H.in = H.nose = H.sock = 1;
    if (z > j.zs - 0.3) d = sU(d, K(x, y - j.NK[1] + 0.05, z - j.NK[2] + 0.1, 0, j.HP[1] - j.NK[1] + 0.06, j.HP[2] - j.NK[2] + 0.1, 0.17 * f, 0.145 * hs), 0.09);
    if (y > 0.2) {
      let t = E(x, y - ty, z - j.zs * 0.72, 0.205 * cw, 0.225 * cw, 0.3); // ribs
      t = sU(t, E(x, y - ty - 0.01, z - j.zh * 0.18, 0.215 * bw, 0.225 * bw, 0.32 * b.torso), 0.14); // belly
      t = sU(t, E(x, y - ty - 0.03, z - j.zh - 0.01, 0.215 * hw, 0.245 * hw, 0.29), 0.14); // rump
      t = sU(t, E(x, y - ty - 0.1 * b.arch, z - j.zh * 0.42, 0.15 * bw, 0.2 * bw, 0.34 * b.torso), 0.14); // the arch of the back
      d = sU(d, t, 0.1);
    }
    if (z > j.zs - 0.45) {
      let a = E(ax - j.SH[0] + 0.02, y - j.SH[1], z - j.SH[2] + 0.01, 0.085 * f, 0.16 * L, 0.12 * f);
      a = cone(a, ax, y, z, j.SH, j.EL, 0.082 * f, 0.062 * f, 0.05);
      a = cone(a, ax, y, z, j.EL, j.WR, 0.064 * f, 0.036, 0.035);
      if (y < 0.2) { a = sU(a, E(ax - j.WR[0], y - 0.046, z - j.WR[2] - 0.035, 0.046, 0.034, 0.058), 0.025); for (const i of FING) a = sU(a, K(ax - j.WR[0] - i * 0.024, y - 0.032, z - j.WR[2] - 0.07, i * 0.009, -0.008, 0.07 - abs(i) * 0.008, 0.0165, 0.012), 0.01); a = sX(a, -y + 0.002, 0.008); }
      d = sU(d, a, 0.055);
    }
    if (z < j.zh + 0.45 && y < j.hy + 0.35) {
      const kx = (j.HI[0] + j.KN[0]) / 2 + 0.005, ky = (j.HI[1] + j.KN[1]) / 2 + 0.03, kz = (j.HI[2] + j.KN[2]) / 2, an = 0.62, sn = sin(an), cs = cos(an), Y = y - ky, Z = z - kz + 0.02;
      let l = E(ax - kx + 0.015, cs * (Y - 0.03) - sn * Z, sn * (Y - 0.03) + cs * Z, 0.125 * f, 0.225 * L, 0.18 * f);
      l = cone(l, ax, y, z, j.KN, j.HK, 0.075 * f, 0.043, 0.05);
      if (y < 0.26) l = hindFoot4(l, ax, y, z, j);
      d = sU(d, l, 0.11);
    }
    return d;
  };
}
function hindFoot4(d, ax, y, z, j) {
  d = cone(d, ax, y, z, j.HK, j.BA, 0.045, 0.036, 0.025);
  d = sU(d, E(ax - j.BA[0], y - 0.034, z - j.BA[2] - 0.02, 0.054, 0.032, 0.08), 0.022);
  for (let i = 0; i < 5; i++) { const t = i - 2; d = sU(d, K(ax - j.BA[0] - t * 0.0185, y - 0.026, z - j.BA[2] - 0.055, t * 0.015, -0.006, [0.085, 0.125, 0.135, 0.122, 0.08][i], 0.0145, 0.01), 0.009); }
  return sX(d, -y + 0.002, 0.008);
}

// ---------------------------------------------------------------- coats
// c: back, side, belly, guard (dark hairs down the spine), skin, skinL, ear, nose; pat(p, n, j, o): changes o (o.c colour, o.l hair
// length, o.sk bare) where this one's markings are
const LN = C(0x1a100e);
export function ratPaint(b, F) {
  const j = b.j, hs = b.head, c0 = b.coat, q4 = b.kind === 'quad', o = { c: null, l: 1, sk: 0 }, nk = j.nk, HL = b.hl, hide = b.hide && b.hide.length ? b.hide : null;
  return (p, n) => {
    const x = p[0], y = p[1], z = p[2], ax = abs(x), w = vn(x * 7, y * 7, z * 7) - 0.5, w2 = vn(x * 23 + 5, y * 23, z * 23) - 0.5;
    const hx = x / hs, hy = (y - j.HC[1]) / hs, hz = (z - j.HC[2]) / hs, hk = ss(-0.12, 0.06, ((y - j.HP[1]) * nk.y + (z - j.HP[2]) * nk.z + w * 0.08) / hs); // how much this is the head
    let c = null, l = HL, sk = 0, wet = 0;
    if (hk < 1) { // the body: light below (or down the front), dark above, dark hairs along the spine; hands and feet bare
      const up = q4 ? sat((y - 0.52 * b.leg) / (0.3 * b.leg) * 0.75 + n[1] * 0.45 + w * 0.5) : sat(0.55 - n[2] * 0.62 * ss(0.34 * b.chest, 0.14, ax + w * 0.12) + w * 0.45 + ax * 0.5);
      c = mixc(c0.belly, c0.side, ss(0.18, 0.62, up)); c = mixc(c, c0.back, ss(0.5, 1.0, up));
      c = mixc(c, c0.guard, ss(0.09, 0.0, ax + w * 0.06) * (q4 ? ss(0.4, 0.9, n[1]) : ss(-0.2, -0.7, n[2])) * 0.75);
      const arm = q4 ? 0 : ss(j.SH[0] - 0.06, j.SH[0] + 0.1, ax) * ss(j.HI[1] - 0.45, j.HI[1] - 0.2, y);
      if (arm) { l *= 1 - 0.2 * arm; const k = ss(0.26, 0.17, hypot(ax - j.HT[0], y - j.HT[1], z - j.HT[2]) + w * 0.03); sk = k; l *= 1 - k; }
      if (y < 0.5 * b.leg && !arm) { l *= 0.55 + 0.45 * ss(0.2, 0.5 * b.leg, y); const k = ss(q4 ? 0.15 : 0.2, q4 ? 0.1 : 0.12, y + w * 0.03); sk = max(sk, k); l *= 1 - k; }
      if (b.pat) { o.c = c; o.l = l; o.sk = sk; b.pat(x, y, z, n, 0, o, w, w2); c = o.c; l = o.l; sk = o.sk; }
      if (sk) c = mixc(c, mixc(c0.skin, c0.skinL, sat(0.5 + n[1] * -0.4 + w2)), sk);
    }
    if (hk > 0) {
      F(p); // (fills H)
      let ch = mixc(mixc(c0.belly, c0.side, ss(-0.1, -0.02, hy + hz * 0.1)), c0.back, ss(0.0, 0.12, hy + w * 0.06) * 0.85), lh = HL * (0.34 + 0.6 * ss(0.14, -0.16, hz)), s2 = 0;
      if (b.pat) { o.c = ch; o.l = lh; o.sk = 0; b.pat(hx, hy, hz, n, 1, o, w, w2); ch = o.c; lh = o.l; s2 = o.sk; }
      lh *= ss(0.0, 0.03, H.sock) * ss(0.0, 0.03, H.nose);
      if (H.sock < 0.012) ch = mixc(ch, LN, ss(0.012, 0.0, H.sock) * 0.8);
      if (H.ear < 0.012 && hy > 0.1) { const k = ss(0.012, 0.0, H.ear) * ss(0.1, 0.15, hy), inn = ss(0.006, -0.002, H.in), v = 0.82 + 0.3 * vn(x * 60, y * 60, z * 60); ch = mixc(ch, mixc(mixc(c0.skin, c0.ear, 0.6), c0.ear, inn), k).map((q) => q * (1 + (v - 1) * k)); s2 = max(s2, k); lh *= 1 - k * 0.94; }
      if (H.nose < 0.006) { ch = c0.nose; s2 = 1; lh = 0; wet = 0.55; }
      if (hy < -0.062 && hz > 0.05 && n[1] < -0.35 && abs(hx) < 0.075 * b.hd.mw) { ch = mixc(c0.nose, LN, 0.55); s2 = 1; lh = 0; wet = 0.5; } // the roof of the mouth
      if (c) { c = mixc(c, ch, hk); l += (lh - l) * hk; sk += (s2 - sk) * hk; } else { c = ch; l = lh; sk = s2; }
    }
    if (hide && l > 0.05) { let m = 9; for (let i = 0; i < hide.length; i += 4) { const a = x - hide[i], e = y - hide[i + 1], g = z - hide[i + 2], q = a * a + e * e + g * g - hide[i + 3]; if (q < m) m = q; } if (m < 0) l *= 0.22; else if (m < 0.0016) l *= 0.22 + 0.78 * (m / 0.0016); }
    const a = F([x + n[0] * 0.05, y + n[1] * 0.05, z + n[2] * 0.05]) / 0.05, a2 = F([x + n[0] * 0.14, y + n[1] * 0.14, z + n[2] * 0.14]) / 0.14, v = 0.9 + 0.2 * w2;
    return [c[0] * v, c[1] * v, c[2] * v, sk, l, 0.38 + 0.62 * sat(a * 0.45 + a2 * 0.55), wet];
  };
}
export function jawPaint(b) {
  const j = b.j, hs = b.head, c0 = b.coat;
  return (p, n) => {
    const hx = p[0] / hs, hy = (p[1] - j.HC[1]) / hs, hz = (p[2] - j.HC[2]) / hs, top = n[1] > 0.45 && hy > -0.13;
    if (top) return [...mixc(c0.nose, LN, 0.45), 1, 0, 0.7, 0.5];
    let c = mixc(c0.belly, c0.side, ss(-0.13, -0.08, hy) * 0.5), w = vn(p[0] * 20, p[1] * 20, p[2] * 20) - 0.5; const o = { c, l: 0.24, sk: 0 };
    if (b.pat) b.pat(hx, hy, hz, n, 2, o, w, w);
    return [o.c[0] * (1 + w * 0.2), o.c[1] * (1 + w * 0.2), o.c[2] * (1 + w * 0.2), o.sk, o.l * ss(0.34, 0.24, hz / b.hd.mz), 0.85, 0];
  };
}

// ---------------------------------------------------------------- building one, a slice at a time between frames
// (yields while it works; the last value is { geo, sgeo }: the skin and the lighter mesh that carries the hair)
export function* folkSteps(b, sk, lite) {
  const q4 = b.kind === 'quad', F = q4 ? quadField(b) : bipedField(b), j = b.j; { const y = j.HC[1] - j.HP[1] + 0.02, z = j.HC[2] - j.HP[2], l = hypot(y, z); j.nk = { y: y / l, z: z / l }; }
  const hs = b.head, P = ratPaint(b, F), JP = jawPaint(b);
  const nk = j.nk, C0 = j.HC, cut = (p) => (p[1] - j.HP[1]) * nk.y + (p[2] - j.HP[2]) * nk.z - 0.01;
  const xw = Math.max(j.HT[0] + 0.16, j.KN[0] + 0.24, 0.36 * b.belly), top = q4 ? 0.98 * b.leg + 0.12 : j.NK[1] + 0.2, bmin = q4 ? [-xw, -0.02, j.zh - 0.36] : [-xw, -0.02, -0.45], bmax = q4 ? [xw, top, j.zs + 0.42] : [xw, top + 0.06, 0.52];
  const hmin = [-0.36 * hs, C0[1] - 0.3 * hs, C0[2] - 0.36 * hs], hmax = [0.36 * hs, C0[1] + (0.17 + 2 * b.hd.er) * hs, C0[2] + (0.2 + 0.36 * b.hd.mz) * hs], ear = (0.12 + b.hd.er * 1.9) * hs; hmin[0] = Math.min(hmin[0], -ear); hmax[0] = Math.max(hmax[0], ear);
  const Fb = (p) => max(F(p), cut(p) - 0.04), Fh = (p) => max(F(p), -cut(p)), Fj = (p) => ratJaw(p[0] / hs, (p[1] - C0[1]) / hs, (p[2] - C0[2]) / hs, b.hd) * hs;
  const tail = tailTube(b, lite), make = function* (hb, hh) {
    const A = yield* sculptSteps(Fb, bmin, bmax, hb, P), B = yield* sculptSteps(Fh, hmin, hmax, hh, P), J = yield* sculptSteps(Fj, [-0.14 * hs, C0[1] - 0.2 * hs, C0[2] - 0.1 * hs], [0.14 * hs, C0[1] - 0.02 * hs, C0[2] + (0.12 + 0.3 * b.hd.mz) * hs], hh, JP);
    J.bone = 'jaw'; return [A, B, J];
  };
  const g = yield* make(lite ? 0.03 : 0.0205, lite ? 0.0165 : 0.0112), s = yield* make(lite ? 0.04 : 0.0285, lite ? 0.0235 : 0.0168), o = { flow: headFlow(b), mid: q4 ? 0.7 : 1.1, rad: 2.6 };
  return { geo: skinGeo([...g, tail], sk, o), sgeo: skinGeo(s, sk, o) };
}
// the hair's way over the face: back from the nose
const headFlow = (b) => (p, f, n, i) => { if (i >= 4 && i <= 7) { const hs = b.head, j = b.j; f.set(p.x * 0.9, (p.y - j.HC[1]) * 0.9 + 0.02, p.z - j.HC[2] - 0.5 * hs); } };
// a rat's tail: a bare tapering tube along its bones, haired at the root (its scaly rings are drawn by the shader)
function tailTube(b, lite) {
  const g = new GB(), j = b.j, L = b.tail * 1.0, N = lite ? 34 : 60, R = lite ? 8 : 12, c0 = b.coat, td = j.td, ux = [1, 0, 0], uy = [0, -td[2], td[1]]; g.fur = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, s = t * L, r = b.tr * Math.pow(1 - t * 0.93, 0.85) + 0.006 + 0.03 * b.tr / 0.075 * ss(0.12, 0, t), hair = ss(0.16, 0.04, t);
    for (let k = 0; k < R; k++) {
      const a = (k / R) * 2 * PI, ca = cos(a), sa = sin(a), n = [ux[0] * ca, uy[1] * sa, uy[2] * sa], under = ss(0.2, -0.6, n[1]);
      const w = vn(s * 14, ca * 3 + 5, sa * 3) - 0.5; let c = mixc(mixc(c0.tail || c0.skin, c0.skinL, under * 0.7 + 0.2 * w), c0.tail || c0.skin, 0.25); c = mixc(c, c0.back, hair);
      const m = 0.82 + 0.3 * vn(s * 40, ca * 4, sa * 4);
      g.pos.push(j.TL[0] + n[0] * r, j.TL[1] + td[1] * (s - 0.04) + n[1] * r, j.TL[2] + td[2] * (s - 0.04) + n[2] * r); g.nor.push(...n); g.col.push(c[0] * m, c[1] * m, c[2] * m); g.mat.push(0); g.tint.push(1 - hair); g.fur.push(0, 0.95, 0.75 * (1 - hair)); g.vc++;
    }
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < R; k++) { const a = i * R + k, d = i * R + ((k + 1) % R), e = a + R, f = d + R; g.idx.push(a, d, e, d, f, e); }
  g.tailBones = 1; return g;
}

// ---------------------------------------------------------------- the family
export const base = { leg: 1, arm: 1, torso: 1, sh: 1, hip: 1, neck: 1, head: 1, fat: 1, chest: 1, belly: 1, hand: 1, tail: 2.0, tr: 0.075, hl: 0.62, arch: 1 };
const SILV = C(0x9b938a), SCAR = C(0xa8756e), BLK = C(0x17151a), WHT = C(0xe9e4dc), DUSK = C(0x3a2a24), PNK = C(0xd8558c), SOOT = C(0x2c2622);
const pink = { skin: C(0xb98682), skinL: C(0xd9aaa2), ear: C(0xc08a86), nose: C(0xb96f70), tail: C(0xb08a82) };
export const FOLK = {
  // Abratul: an old warlord, huge in the shoulders, grizzled on the muzzle and chest, a bite out of one ear, a scar through one eye
  king: { ...base, kind: 'biped', sh: 1.12, fat: 1.12, chest: 1.12, belly: 1.16, neck: 0.85, head: 1.24, hand: 1.12, tail: 2.1, tr: 0.072, len: 0.12, hl: 0.34, eye: 0xff4a1e, wh: 0x8a8076,
    hd: { mz: 1.0, mw: 1.12, ck: 1.14, br: 1, er: 0.094, et: 0.66, sk: 0.94, notch: 1 },
    coat: { back: C(0x33271f), side: C(0x54402f), belly: C(0x85735f), guard: C(0x17110f), skin: C(0x8a6660), skinL: C(0xb58a80), ear: C(0x8d625c), nose: C(0x84524e), tail: C(0x7d5f58) },
    pat(x, y, z, n, hd, o, w) {
      if (hd) { o.c = mixc(o.c, SILV, ss(0.1, 0.32, z) * ss(0.05, -0.05, y + w * 0.06) * 0.75);
        if (hd === 1) { const s = abs(x + 0.135 + (y - 0.05) * 0.35), k = ss(0.012, 0.004, s) * ss(-0.09, -0.04, y) * ss(0.19, 0.14, y) * ss(0.02, 0.08, z); o.c = mixc(o.c, SCAR, k); o.sk = max(o.sk, k * 0.8); o.l *= 1 - k; } }
      else if (n[2] > 0) o.c = mixc(o.c, SILV, ss(0.25, 0.7, n[2]) * ss(1.15, 1.5, y) * ss(0.4, 0.2, abs(x)) * 0.5 * (0.8 + w)); } },
  // Nrata: long, sleek and white, a rat of the finest line
  queen: { ...base, kind: 'quad', capeZ: [-0.9, 0.42], leg: 1.08, torso: 1.1, neck: 1.2, head: 1.06, fat: 1.1, chest: 1.02, belly: 1.04, hip: 1.14, arch: 1.15, tail: 2.2, tr: 0.056, hl: 0.5, eye: 0xff2a50, lid: 0xc79a98, rim: 0xfff2dc, sheen: 0x8e887c, ag: 0.12, wh: 0xf2eee8,
    hd: { mz: 1.08, mw: 0.92, ck: 0.92, br: 0, er: 0.098, et: 0.5, sk: 1 },
    coat: { back: C(0xd9d3cc), side: C(0xe6e1da), belly: C(0xf1ede6), guard: C(0xbdb4ae), ...pink } },
  // Bratla, the eldest: a brute, thick everywhere, rust-brown
  c1: { ...base, kind: 'biped', leg: 0.9, arm: 1.04, torso: 1.0, sh: 1.24, hip: 1.12, neck: 0.7, head: 1.14, fat: 1.3, chest: 1.24, belly: 1.3, hand: 1.3, tail: 1.7, tr: 0.078, hl: 0.55, eye: 0xff5a2a, wh: 0x9a8878,
    hd: { mz: 0.84, mw: 1.24, ck: 1.32, br: 1.2, er: 0.078, et: 0.8, sk: 0.9, notch: 1 },
    coat: { back: C(0x5a2f1c), side: C(0x7d4727), belly: C(0xb08a62), guard: C(0x35190f), skin: C(0xa06a58), skinL: C(0xc79680), ear: C(0xa3685a), nose: C(0x8d4d46), tail: C(0x93695c) } },
  // Arata, the vain one: slim and long-legged, cream with dark points like a Siamese
  c2: { ...base, kind: 'quad', leg: 1.24, torso: 1.06, neck: 1.35, head: 0.98, fat: 0.9, chest: 0.84, belly: 0.76, hip: 0.92, arch: 0.6, tail: 2.3, tr: 0.047, hl: 0.44, eye: 0xffb938, lid: 0x3a2a24, ag: 0.18, sheen: 0x8a7458, wh: 0x5a4a44,
    hd: { mz: 1.12, mw: 0.82, ck: 0.84, br: 0, er: 0.128, et: 0.42, sk: 1.04 },
    coat: { back: C(0xd8bd95), side: C(0xe6d2b2), belly: C(0xf3e8d4), guard: C(0xb5916a), skin: C(0x6e4c44), skinL: C(0x9a716a), ear: C(0x5c3d38), nose: C(0x4a302c), tail: C(0x5b413a) },
    pat(x, y, z, n, hd, o, w) { if (hd) o.c = mixc(o.c, DUSK, ss(0.02, 0.24, z + w * 0.05 - y * 0.2) * 0.95 * ss(0.16, 0.1, y)); else o.c = mixc(o.c, DUSK, max(ss(0.46, 0.2, y + w * 0.06), ss(-0.62, -0.78, z) * 0.7) * 0.92); } },
  // Hratu, who likes a bang: black hood and stripe on white, a pink crest, singed at the edges
  c3: { ...base, kind: 'biped', leg: 1.02, arm: 1.06, torso: 0.98, sh: 0.92, hip: 0.92, neck: 1.0, head: 1.18, fat: 0.88, chest: 0.88, belly: 0.88, hand: 1.08, tail: 2.1, tr: 0.056, hl: 0.5, len: 0.088, eye: 0xff5aa0, lid: 0x17151a, ag: 0.15, wh: 0xe8e2da,
    hd: { mz: 1.0, mw: 0.96, ck: 0.98, br: 0, er: 0.118, et: 0.74, sk: 1.0 },
    coat: { back: C(0xdcd7d0), side: C(0xe7e3dc), belly: C(0xefece6), guard: C(0xcfc8c0), ...pink },
    pat(x, y, z, n, hd, o, w) {
      const ax = abs(x);
      if (hd) { o.c = mixc(o.c, BLK, ss(0.36, 0.28, z + w * 0.05) * (hd === 2 ? 0 : 1)); const cr = ss(0.034, 0.02, ax + w * 0.012) * ss(0.03, 0.09, y) * ss(0.2, 0.13, z); if (hd === 1 && cr > 0) { o.c = mixc(o.c, PNK, cr); o.l = max(o.l, cr * 1.0); } }
      else { const hood = ss(0.5, 0.42, hypot(x * 0.9, y - 1.72, z - 0.05) + w * 0.2), st = n[2] < 0.1 ? ss(0.11, 0.07, ax + w * 0.09) : 0; o.c = mixc(o.c, BLK, max(hood, st)); if (n[2] < 0.0 && y > 1.5) { const cr = ss(0.05, 0.03, ax + w * 0.02); o.c = mixc(o.c, PNK, cr); o.l = max(o.l, cr); } o.c = mixc(o.c, SOOT, ss(0.25, 0.45, w) * 0.7); } } },
  // Greata, who comes quietly: lean, low and nearly black
  c4: { ...base, kind: 'quad', leg: 0.96, torso: 1.22, neck: 1.1, head: 1.0, fat: 0.94, chest: 0.9, belly: 0.8, hip: 0.98, arch: 0.7, tail: 2.5, tr: 0.048, hl: 0.4, eye: 0xff8a2a, lid: 0x14151a, ag: 0.3, sheen: 0x2a3040, wh: 0x6a6a72,
    hd: { mz: 1.16, mw: 0.88, ck: 0.9, br: 0.7, er: 0.092, et: 0.86, sk: 0.92 },
    coat: { back: C(0x1d1f26), side: C(0x2b2e37), belly: C(0x4a4c55), guard: C(0x0f1014), skin: C(0x4d4547), skinL: C(0x6f6263), ear: C(0x493e41), nose: C(0x2c2527), tail: C(0x453d40) } },
  // Drat, the youngest: still a kid, all head and ears, blue-grey fluff
  c5: { ...base, kind: 'biped', leg: 0.82, arm: 0.84, torso: 0.82, sh: 0.78, hip: 0.92, neck: 0.75, head: 1.36, fat: 0.88, chest: 0.84, belly: 0.98, hand: 1.02, tail: 1.6, tr: 0.05, hl: 0.62, len: 0.11, eye: 0x8f86ff, lid: 0x414c63, ag: 0.25, sheen: 0x5a6478, wh: 0xd8dce4,
    hd: { mz: 0.78, mw: 0.98, ck: 1.12, br: 0, er: 0.135, et: 0.66, sk: 1.12 },
    coat: { back: C(0x55627c), side: C(0x74819a), belly: C(0xd3d6dc), guard: C(0x414c63), ...pink } },
};

// where the claws go: [tip, the way it points], right side; a hand's fingers and thumb, a foot's toes (k 0: a forepaw, 1: a hind paw, 2: a biped's foot)
export function handTips(j, b) {
  const f = b.hand, W = j.WR, T = j.HT; let vx = T[0] - W[0], vy = T[1] - W[1], vz = T[2] - W[2]; const l = hypot(vx, vy, vz); vx /= l; vy /= l; vz /= l;
  const cl = hypot(vy, -vx), ux = vy / cl, uy = -vx / cl, P = (w, a, u) => [W[0] + w * -uy * vz + a * vx + u * ux, W[1] + w * ux * vz + a * vy + u * uy, W[2] + w * (uy * vx - ux * vy) + a * vz];
  const out = FING.map((i) => { const q = 0.085 * f * (1 - abs(i) * 0.08), a = P(i * 0.039 * f, 0.1 * f + q, 0.02 * f), c = P(i * 0.027 * f, 0.1 * f, 0); return [a, dir(c, a)]; });
  const a = P(-0.034 * f, 0.097 * f, 0.044 * f), c = P(-0.046 * f, 0.035 * f, 0.008 * f); out.push([a, dir(c, a)]); return out;
}
const dir = (a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d) || 1; return d.map((v) => v / l); };
export const toeTips = (j, k) => k === 0 ? FING.map((i) => [[j.WR[0] + i * 0.033, 0.026, j.WR[2] + 0.14 - abs(i) * 0.008], [i * 0.1, -0.2, 0.97]])
  : [0, 1, 2, 3, 4].map((i) => { const t = i - 2; return k === 1 ? [[j.BA[0] + t * 0.0335, 0.022, j.BA[2] + 0.055 + [0.085, 0.125, 0.135, 0.122, 0.08][i]], [t * 0.09, -0.2, 0.97]] : [[j.BA[0] + t * 0.0455, 0.026, j.BA[2] + 0.07 + [0.11, 0.16, 0.172, 0.158, 0.1][i]], [t * 0.1, -0.18, 0.97]]; });
