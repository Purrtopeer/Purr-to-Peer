// (v52, v53: more muscle, a bigger rounder head) Purr: a ginger tomcat standing on his hind legs, sculpted whole in the bind pose (arms a little out, facing +z, his
// feet on y = 0) and bent by the skeleton in rig.js. Units are the model's; the game draws him 1.3 times that.
import { Group, Mesh, Vector3, Vector4, Color, Quaternion, Euler } from 'three';
import { GB } from './geo.js';
import { sculpt, srgbLin as C, mixc, onSurface, ss, sat, sU, sX, E, S, K, vn } from './sdf.js';
import { Skel, Tail, skinGeo, gearGeo, gearSkin, furSkin, shellMesh, eyePair, frame } from './rig.js';
import { cyberArm2, headsetGeo, cuffGeo, bandOn, taperTube } from './creatures.js';
import { gunKit, heldGun, mountKit, MOUNT, HOLD } from './guns.js';
import { glowMat, hdr, T, worldMat } from './gfx.js';
import { angDiff, clamp, damp, rand } from './util.js';
import { PAL, TUNE } from './config.js';

const { abs, sin, cos, max, min, sqrt, hypot, PI } = Math;
// joints (the right side of the picture, x > 0; mirrored)
const HC = [0, 0.654, 0.028], HK_ = 1.38, QK = HK_ / 1.16; // the middle of his head and its size
const SH = [0.117, 0.49, 0.0], EL = [0.178, 0.4, -0.005], WR = [0.227, 0.309, 0.005], HT = [0.245, 0.273, 0.018];
const HI = [0.061, 0.276, 0.0], KN = [0.075, 0.19, 0.044], HK = [0.077, 0.088, -0.036], BA = [0.077, 0.022, 0.004], TO = [0.079, 0.014, 0.046];
const TL = [0, 0.304, -0.058], TLN = 7, TLL = 0.066, TS = -0.6, TC = -0.8, TB = 0.6435; // the tail: from its root, down and back (the way it lies halfway between standing and running)
const tailAt = (s) => [0, TL[1] + TS * s, TL[2] + TC * s];
const CD = [0.64, 0.72, -0.268], CL = 0.07, capAt = (s) => [0.006 + CD[0] * s, 0.77 + CD[1] * s, -0.056 + CD[2] * s]; // (Christmas) the tip of his cap: from its root, the way it was sewn
export function catSkel() {
  const d = {
    hips: [0, 0, 0.285, -0.006, 0, 0.32, -0.004, 0.094, [0, -1, -0.35]],
    belly: ['hips', 0, 0.345, 0, 0, 0.395, 0, 0.094, [0, -1, 0]],
    chest: ['belly', 0, 0.412, 0, 0, 0.485, 0, 0.108, [0, -1, 0]],
    neck: ['chest', 0, 0.512, 0.002, 0, 0.565, 0.01, 0.064, [0, -1, 0]],
    head: ['neck', 0, 0.574, 0.014, 0, 0.68, 0.034, 0.108, [0, 0, -1]],
  };
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    d['ear' + k] = ['head', s * 0.07, 0.73, 0.01, s * 0.102, 0.834, -0.002, 0.028];
    d['aU' + k] = ['chest', s * SH[0], SH[1], SH[2], s * EL[0], EL[1], EL[2], 0.046];
    d['aF' + k] = ['aU' + k, s * EL[0], EL[1], EL[2], s * WR[0], WR[1], WR[2], 0.035];
    d['aH' + k] = ['aF' + k, s * WR[0], WR[1], WR[2], s * HT[0], HT[1], HT[2], 0.034];
    d['lT' + k] = ['hips', s * HI[0], HI[1], HI[2], s * KN[0], KN[1], KN[2], 0.058];
    d['lS' + k] = ['lT' + k, s * KN[0], KN[1], KN[2], s * HK[0], HK[1], HK[2], 0.039];
    d['lF' + k] = ['lS' + k, s * HK[0], HK[1], HK[2], s * BA[0], BA[1], BA[2], 0.028];
    d['lO' + k] = ['lF' + k, s * BA[0], BA[1], BA[2], s * TO[0], TO[1], TO[2], 0.03];
  }
  if (__XMAS__) for (let i = 0; i < 3; i++) d['c' + i] = [i ? 'c' + (i - 1) : 'head', ...capAt(i * CL), ...capAt((i + 1) * CL), 0.05];
  for (let i = 0; i < TLN; i++) d['t' + i] = [i ? 't' + (i - 1) : 'hips', ...tailAt(i * TLL), ...tailAt((i + 1) * TLL), 0.024];
  return new Skel(d);
}

// ---------------------------------------------------------------- the head (from HC): a real cat's: rounded skull, broad cheeks, a short
// muzzle with whisker pads, a small chin, big cupped ears; the eyes sit in sockets (eyes.js draws their lids)
export const EYE = { c: [0.0385, -0.004, 0.0458], r: 0.0292, ry: 0.33, rx: -0.04 };
export const eyes = (par) => eyePair(par, { iris: 0xffd45a, iris2: 0xcf8428, lid: 0xe08f42, glow: 0x9fe07a, slit: 1, sh: 0.5, shape: [0.94, 0.84, 0.78, 0.12] }, EYE.c.map((v, i) => v * HK_ + (i ? HC[i] : 0)), EYE.r * HK_ * 0.99, EYE.ry, EYE.rx);
const H = { ear: 1, in: 1, eh: 0, nose: 1, mouth: 1, sock: 1 };
const MP = [[0, -0.026, 0.1], [0, -0.045, 0.097], [0.009, -0.0525, 0.094], [0.02, -0.0545, 0.0885], [0.031, -0.051, 0.079], [0.039, -0.0435, 0.069], [0.043, -0.0345, 0.063]], MOUTH = MP.slice(1).map((b, i) => [MP[i], b]); // his smile (the +x half)
function earF(x, y, z) { // the ear on +x, in its own frame: base at the origin, leaning out, opening forward and a little out
  const X1 = x * 0.966 - y * 0.259, Y1 = x * 0.259 + y * 0.966, X2 = X1 * 0.921 - z * 0.389, Z2 = X1 * 0.389 + z * 0.921;
  const h = sat(Y1 / 0.07), w = 0.0385 * Math.pow(1 - h, 0.78) + 0.0045;
  const o = hypot(X2, (Z2 + 0.004) * 1.75) - w, i = hypot(X2, (Z2 - 0.0095 + 0.003 * h) * 1.4) - (w - 0.0058);
  H.in = i; H.eh = Y1; if (__XMAS__) H.eo = hypot(X2, (Z2 + 0.004) * 1.75, min(Y1, 0) * 3) - w; // (eo: the ear with its hollow filled, closed below)
  return sX(sX(o * 0.75, S(X2, Y1 - 0.066, Z2, 0.0075) < 0 ? -1 : Y1 - 0.071, 0.006), -max(i * 0.8, 0.001 - Y1), 0.003);
}
function headF(x, y, z) {
  const ax = abs(x);
  let d = E(x, y - 0.008, z + 0.015, 0.082, 0.071, 0.079);
  d = sU(d, E(x, y - 0.034, z - 0.021, 0.055, 0.037, 0.042), 0.03); // a round forehead
  d = sU(d, E(ax - 0.047, y + 0.0265, z - 0.004, 0.0485, 0.042, 0.045), 0.032); // full cheeks
  d = sU(d, K(x, y - 0.0, z - 0.05, 0, -0.018, 0.031, 0.021, 0.0165), 0.024); // bridge of the nose, a clear stop above it
  d = sU(d, E(ax - 0.0172, y + 0.0365, z - 0.0735, 0.023, 0.0188, 0.0205), 0.014); // whisker pads
  d = sU(d, E(x, y + 0.05, z - 0.041, 0.043, 0.0235, 0.04), 0.026); // jaw
  d = sU(d, E(x, y + 0.0575, z - 0.0705, 0.0165, 0.0118, 0.0145), 0.011); // chin
  const nose = E(x, y + 0.0195, z - 0.0945, 0.0122, 0.0084, 0.0075);
  d = sU(d, nose, 0.005);
  H.nose = nose;
  // the mouth: a groove down from the nose, parting under the pads and up into the cheeks
  H.mouth = z > 0.04 && y < -0.018 ? min(...MOUTH.map(([a, b]) => K(ax - a[0], y - a[1], z - a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2], 0.0022, 0.0022))) : 1;
  if (H.mouth < 0.02) d = sX(d, -H.mouth, 0.005);
  if (z > 0.08) d = sX(d, -E(ax - 0.006, y + 0.0202, z - 0.1025, 0.0028, 0.0022, 0.0035), 0.0025);
  // eye sockets
  const sk = S(ax - EYE.c[0], y - EYE.c[1], z - EYE.c[2], EYE.r + 0.0005);
  H.sock = sk;
  d = sX(d, -sk, 0.006);
  // ears
  if (y > 0.01) { const e = earF((ax - 0.05) / 1.14, (y - 0.043) / 1.14, (z + 0.012) / 1.14) * 1.14; H.ear = e; if (__XMAS__) H.sk = sU(d, max(e, H.eh * 1.14), 0.014); d = sU(d, e, 0.014); } else { H.ear = H.in = 1; if (__XMAS__) { H.eo = 1; H.sk = d; } }
  return d;
}

// ---------------------------------------------------------------- the body
function limb(d, x, y, z, a, b, ra, rb, k) { return sU(d, K(x - a[0], y - a[1], z - a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2], ra, rb), k); }
const el = (x, y, z, c, rx, ry, rz, a) => { const Y = y - c[1], Z = z - c[2], s = sin(a), q = cos(a); return E(x - c[0], q * Y - s * Z, s * Y + q * Z, rx, ry, rz); }; // an ellipsoid pitched by a
let TRUNK = 0; // (1: without the head)
function bodyF(p) {
  const x = p[0], y = p[1], z = p[2], ax = abs(x);
  const h = y > 0.53 && !TRUNK ? headF(x / HK_, (y - HC[1]) / HK_, (z - HC[2]) / HK_) * HK_ : 1;
  if (y > 0.62) return h;
  let d = 1;
  if (y > 0.17) {
    d = E(x, y - 0.454, z + 0.004, 0.115, 0.082, 0.082); // ribs
    d = sU(d, E(x, y - 0.372, z - 0.004, 0.083, 0.068, 0.069), 0.045); // belly
    d = sU(d, E(x, y - 0.297, z + 0.008, 0.086, 0.058, 0.069), 0.045); // hips
    d = sU(d, E(ax - 0.047, y - 0.474, z - 0.053, 0.054, 0.039, 0.036), 0.012); // the chest's two muscles
    if (y > 0.42) d = sU(d, neckF(x, y, z), 0.035);
    d = sU(d, E(ax - 0.071, y - 0.488, z + 0.038, 0.048, 0.047, 0.036), 0.025); // shoulder blades
    d = sU(d, E(ax - 0.086, y - 0.434, z + 0.016, 0.04, 0.058, 0.048), 0.022); // the back's wings: he tapers to the waist
    if (y > 0.46) d = sU(d, trap(ax, y, z), 0.03);
  }
  // arms: only the left one (x > 0) is his own; the other is the cyborg's, of which only the furry shoulder is sculpted
  if (y > 0.26) {
    d = sU(d, S(ax - SH[0], y - SH[1], z, x > 0 ? 0.0545 : 0.041), 0.022); // (the metal cap covers the other)
    if (x > 0.03) {
      let a = K(x - SH[0], y - SH[1], z - SH[2], EL[0] - SH[0], EL[1] - SH[1], EL[2] - SH[2], 0.0435, 0.0345);
      a = sU(a, lim(x, y, z, SH, EL, 0.56, 0.004, 0.0185, 0.036, 0.0315), 0.009); // the bulge in front of the upper arm
      a = sU(a, lim(x, y, z, SH, EL, 0.5, 0.007, -0.0165, 0.038, 0.031), 0.009); // and behind it
      a = limb(a, x, y, z, EL, WR, 0.0335, 0.0275, 0.012);
      a = sU(a, lim(x, y, z, EL, WR, 0.32, 0.004, 0.002, 0.036, 0.0405), 0.012); // the forearm's
      if (y < 0.36) a = paw(a, x - WR[0] - 0.007, y - WR[1] + 0.012, z - WR[2], 0.56, 1.3);
      d = sU(d, a, 0.02);
    }
  }
  // legs: a deep thigh, a strong shank and calf, the long hind foot up on its toes
  if (y < 0.36) {
    let l = el(ax, y, z, [0.071, 0.238, 0.014], 0.056, 0.073, 0.065, 0.42);
    l = sU(l, K(ax - KN[0], y - KN[1] - 0.004, z - KN[2] + 0.006, 0.0, HK[1] - KN[1], HK[2] - KN[2], 0.041, 0.0255), 0.022);
    l = sU(l, E(ax - 0.077, y - 0.148, z + 0.006, 0.0345, 0.044, 0.0375), 0.016); // calf
    l = limb(l, ax, y, z, HK, BA, 0.0235, 0.0245, 0.01);
    if (y < 0.07) l = foot(l, ax - BA[0], y, z - BA[2], 1.36);
    d = sU(d, l, 0.022);
  }
  if (z < -0.02 && z > -0.46) d = sU(d, K(x, y - TL[1], z - TL[2], 0, TS * (TLN * TLL - 0.02), TC * (TLN * TLL - 0.02), 0.0205, 0.0155), 0.022);
  return sU(d, h, 0.022);
}
const neckF = (x, y, z) => K(x, y - 0.49, z + 0.004, 0, 0.1, 0.018, 0.067, 0.062);
const trap = (ax, y, z) => K(ax - 0.034, y - 0.55, z + 0.012, 0.074, -0.045, -0.004, 0.038, 0.035); // from the neck down to the shoulder
// a muscle along a limb (a to b): k along it, u to its outer side, w forward, half its length, its thickness
function lim(x, y, z, a, b, k, u, w, L, r) {
  const dx = b[0] - a[0], dy = b[1] - a[1], q = hypot(dx, dy), c = -dy / q, s = dx / q, X = x - a[0] - dx * k, Y = y - a[1] - dy * k;
  return E(c * X + s * Y - u, -s * X + c * Y, z - a[2] - (b[2] - a[2]) * k - w, r, L, r);
}
function paw(d, x, y, z, a, k) { // a hand-paw at the end of the arm, tilted out by a, k times the size
  const s = sin(a), c = cos(a), X = (c * x + s * y) / k, Y = (-s * x + c * y) / k; z /= k;
  d = sU(d, E(X, Y + 0.004, z - 0.003, 0.0222, 0.0225, 0.021) * k, 0.014);
  for (let i = 0; i < 4; i++) { const t = i - 1.5; d = sU(d, E(X - t * 0.0112, Y + 0.0245 - abs(t) * 0.0025, z - 0.0085, 0.0074, 0.0108, 0.0092) * k, 0.005); }
  return d;
}
function foot(d, x, Y, z, k) {
  x /= k; z /= k; const y = Y / k;
  d = sU(d, E(x, y - 0.0165, z - 0.014, 0.0225, 0.0168, 0.029) * k, 0.014);
  for (let i = 0; i < 4; i++) { const t = i - 1.5; d = sU(d, E(x - t * 0.0118, y - 0.0125, z - 0.0385 + abs(t) * 0.0035, 0.0078, 0.0108, 0.0125) * k, 0.005); }
  return sX(d, -Y + 0.0005, 0.004);
}

// ---------------------------------------------------------------- his coat: ginger with darker tabby bars, white muzzle, chin, bib, belly, socks and tail tip
const CO = { a: C(0xee8433), b: C(0xf7a54f), dk: C(0xad4c16), wh: C(0xfffaf0), pk: C(0xf6b4b4), nose: C(0xe07a80), pad: C(0xc87874), line: C(0x4a2413), earD: C(0xe08f92) };
const bar = (v, lo, hi) => ss(lo, hi, v);
function ao(f, p, n) { const a = f([p[0] + n[0] * 0.014, p[1] + n[1] * 0.014, p[2] + n[2] * 0.014]) / 0.014, b = f([p[0] + n[0] * 0.04, p[1] + n[1] * 0.04, p[2] + n[2] * 0.04]) / 0.04; return 0.42 + 0.58 * sat(a * 0.45 + b * 0.55); }
const cup = (p) => (abs(p[0]) < 0.09 ? 1 : ss(0.046, 0.06, hypot(p[1] - HC[1] + 0.006, p[2] - 0.006))); // (no hair under the headset's cups)
function paint(p, n) {
  const x = p[0], y = p[1], z = p[2], w = vn(x * 26, y * 26, z * 26) - 0.5, w2 = vn(x * 70 + 9, y * 70, z * 70) - 0.5;
  let ax = abs(x), c = mixc(CO.a, CO.b, sat(0.45 + w * 0.9 + w2 * 0.5)), dk = 0, wh = 0, sk = 0, len = 1, wet = 0;
  const hx = x / HK_, hy = (y - HC[1]) / HK_, hz = (z - HC[2]) / HK_; ax = abs(hx);
  if (y > 0.566 && !(hy < -0.046 && hz < 0)) { // the head
    headF(hx, hy, hz);
    const ear = H.ear < 0.004 && H.eh > 0.012;
    // the M on the brow, lines from the eyes' corners over the cheeks, bars over the crown
    const f = hz > 0.0 && hy > 0.034;
    dk = f ? bar(sin(ax * 430 + 0.6 + (hy - 0.04) * 60 + w * 3), 0.35, 0.8) * ss(0.032, 0.042, hy) * ss(0.056, 0.045, ax) : 0;
    if (hy > 0.03 && hz <= 0.0) dk = max(dk, bar(sin(ax * 260 + 1.4 + w * 4), 0.35, 0.85) * 0.8);
    if (ax > 0.05 && hy < 0.03 && hy > -0.05) dk = max(dk, bar(sin(hy * 235 - hz * 60 + 1.2 + w * 3.5), 0.55, 0.9) * ss(0.05, 0.062, ax));
    // white: muzzle, chin, a blaze up the nose, round the eyes a paler ring
    wh = ss(0.012, -0.004, E(ax, hy + 0.0405, hz - 0.07, 0.039, 0.0265, 0.037));
    wh = max(wh, ss(0.0095, 0.003, ax) * ss(-0.03, -0.01, hy) * ss(0.045, 0.016, hy) * ss(0.045, 0.06, hz));
    wh = max(wh, ss(-0.04, -0.058, hy) * ss(-0.01, 0.02, hz));
    wh = max(wh, ss(0.0075, 0.002, H.sock) * 0.4);
    len = 0.42 + 0.4 * ss(0.045, 0.07, ax) * ss(0.05, 0.0, hy) + 0.12 * ss(0.03, -0.03, hz);
    len *= 0.22 + 0.78 * ss(0.012, 0.05, hypot(hx, hy + 0.027, hz - 0.095)); // short on the muzzle
    len *= ss(-0.001, 0.011, H.sock);
    if (ear) { const inn = ss(0.004, -0.001, H.in) * ss(-0.2, 0.25, n[2]); len = 0.2 * (1 - inn) + 0.0 * inn; sk = inn * 0.9; c = mixc(c, CO.pk, inn); wh *= 1 - inn; dk = inn ? 0 : ss(0.045, 0.07, H.eh) * 0.6; if (inn > 0.5) { const tuft = ss(0.036, 0.014, H.eh + w * 0.014); c = mixc(mixc(CO.earD, CO.pk, ss(0.02, 0.06, H.eh)), CO.wh, tuft); sk = 0.9 * (1 - tuft); len = 0.8 * tuft; } }
    if (H.nose < 0.0012 && n[2] > -0.1) { c = CO.nose; sk = 1; len = 0; wh = dk = 0; wet = 0.7; }
    len *= ss(0.0005, 0.0075, H.mouth);
    { const m = ss(0.0032, 0.0002, H.mouth); if (m > 0) { c = mixc(mixc(c, CO.wh, wh), CO.line, m * 0.85); wh *= 1 - m; dk *= 1 - m; sk = max(sk, m * 0.6); } }
    len *= cup(p);
    if (H.sock < 0.0022) { c = CO.line; wh = dk = 0; len = 0; sk = 0.8; }
    if (__XMAS__ && !ear) len *= ss(-0.001, -0.012, brim(hy, hz)); // (flat under the cap)
  } else {
    ax = abs(x);
    // bars round the body, legs, arm and tail, broken up by noise; a dark line down the spine
    const arm = ax > 0.147 + 0.05 * ss(0.36, 0.3, y), bib = ss(0.35, 0.7, n[2] + w * 0.35) * ss(0.078, 0.047, ax + w * 0.03 - 0.018 * ss(0.4, 0.5, y)), throat = ss(0.5, 0.535, y) * ss(0.0, 0.03, z) * ss(0.085, 0.055, ax + w * 0.03);
    const s = (y - TL[1]) * TS + (z - TL[2]) * TC;
    if (s > 0.02 && hypot(x, (y - TL[1]) * TC - (z - TL[2]) * TS) < 0.037) { dk = bar(sin(s * 88 + w * 2.4), 0.15, 0.6); wh = ss(0.39, 0.415, s); len = 1; }
    else if (y < 0.235 || arm) {
      const v = arm ? hypot(ax - SH[0], y - SH[1]) : (0.25 - y) * 1.1;
      dk = bar(sin(v * 105 + w * 3.5), 0.42, 0.85) * (n[2] < 0.75 ? 1 : 0.4);
      const low = arm ? ss(0.374, 0.35, y + (0.234 - ax) * 0.4) : ss(0.072, 0.05, y + w * 0.02);
      wh = arm ? low : max(low, bib * ss(0.17, 0.24, y + w * 0.06)); len = 0.52 - 0.32 * low;
      wh = max(wh, ss(-0.45, -0.95, (x > 0 ? 1 : -1) * n[0]) * 0.55 * ss(0.03, 0.08, y)); // the inside of the limbs is pale
    } else {
      dk = bar(sin(y * 74 + w * 4.2 + ax * 14), 0.3, 0.72) * ss(0.06, 0.0, z) * ss(0.02, 0.045, ax);
      dk = max(dk, ss(0.014, 0.006, ax + w * 0.012) * ss(0.0, -0.03, z) * 0.85);
      wh = max(bib, throat);
      len = 0.66 + 0.3 * ss(0.49, 0.55, y);
    }
    if (y > 0.31 && ax < 0.12 && z > -0.12) { len *= ss(0.011, 0.027, strapD(x, y, z)); if (y < 0.39) len *= ss(0.0215, 0.0275, beltD(x, y, z)); } // (v58: his fur ends at the belt's edge)
    if (x < -0.08 && y > 0.42) len *= 0.35;
    if (y < 0.0045 && n[1] < -0.4) { c = CO.pad; sk = 0.9; len = 0; wh = dk = 0; }
  }
  c = mixc(c, CO.dk, sat(dk) * (y > 0.566 ? 0.6 : 0.78)); c = mixc(c, CO.wh, sat(wh));
  return [c[0], c[1], c[2], sk, len, ao(bodyF, p, n), wet];
}
// ---------------------------------------------------------------- Christmas edition: a Santa cap sewn for a cat (v54, the owner's:
// the old one was pushed over his ears, which came out through the brim). Felt that follows his skull, two hemmed holes for
// his ears, a fleece brim round his head and behind the headset, and a soft tip with a bobble that swings on its own bones
const brim = (y, z) => (y + 0.006 - 0.066 * ss(-0.03, 0.055, z)) * 0.75; // how far above the brim (head space): over the forehead, down before the ears, level round the back
const CAP = { f: 1, w: 1, h: 1 }; // the felt, the fleece, the hems of the holes
function capF(p) {
  const x = p[0] / HK_, y = (p[1] - HC[1]) / HK_, z = (p[2] - HC[2]) / HK_, r = S(x, y, z, 0.1), T = CL * 3, a = p[0] - 0.006, b = p[1] - 0.77, c = p[2] + 0.056;
  if (r < 0.03) headF(x, y, z); else { H.sk = r; H.eo = 1; } // (his face matters only near the felt)
  const s = H.sk * HK_, m = brim(y, z) * HK_, e = H.eo * 0.855 * HK_;
  const f = sU(sU(max(s - 0.008, -m), E(p[0], b + 0.012, p[2] + 0.034, 0.062, 0.052, 0.062), 0.04), K(a, b, c, CD[0] * T, CD[1] * T, CD[2] * T, 0.05, 0.015), 0.04);
  CAP.f = sX(f, 0.009 - e, 0.005);
  CAP.h = hypot(s - 0.008, e - 0.009) - 0.0062;
  CAP.w = min(sX(hypot(s - 0.007, m) - 0.0145, 0.004 - e, 0.004), CAP.h, S(a - CD[0] * (T + 0.012), b - CD[1] * (T + 0.012), c - CD[2] * (T + 0.012), 0.027));
  return sU(CAP.f, CAP.w, 0.004);
}
const capPaint = (p, n) => {
  capF(p); const w = CAP.w < CAP.f, l = w ? (CAP.h <= CAP.w ? 0.3 : 0.85) * cup(p) : 0.1, v = vn(p[0] * 60, p[1] * 60, p[2] * 60), c = w ? CO.wh : mixc(C(0xb8141c), C(0x8c0b13), v);
  return [...c, 0, l, ao((q) => min(capF(q), bodyF(q)), p, n), 0];
};
function capPart(h, all) {
  const g = sculpt((p) => { const d = capF(p); return all ? d : CAP.w; }, [-0.155, 0.62, -0.165], [0.2, 0.975, 0.135], h, capPaint), I = g.idx, V = g.pos;
  const out = (k) => bodyF([V[k * 3], V[k * 3 + 1], V[k * 3 + 2]]) > -0.003; g.idx = [];
  for (let i = 0; i < I.length; i += 3) if (out(I[i]) || out(I[i + 1]) || out(I[i + 2])) g.idx.push(I[i], I[i + 1], I[i + 2]); // (what lies inside his head is left out)
  return g;
}
// the hair's way over the face: out from the nose, over the brow and the cheeks
const flow = (p, f, n, b) => { if (b === 4) f.set(p.x * 1.15, p.y - HC[1] + 0.016, p.z - HC[2] - 0.135); else if (b === 5 || b === 13) f.set(p.x * 0.4, 1, -0.2); };

// the sculpt in two parts, the head finer than the body (whose neck ends inside it), and a lighter one of both to carry the hair
const CUT = 0.552;
const part = (h, up) => sculpt(up ? (p) => max(bodyF(p), CUT - p[1]) : (p) => { TRUNK = 1; const d = max(bodyF(p), p[1] - 0.602); TRUNK = 0; return d; }, up ? [-0.165, CUT - 0.012, -0.12] : [-0.188, -0.008, -0.47], up ? [0.165, 0.88, 0.19] : [0.308, 0.612, 0.14], h, paint);
// (his rump belongs to the hips, so it stays round when a thigh swings far forward)
const rump = (i, p) => (i ? 1 : 1 + 3.2 * ss(0.015, -0.04, p.z) * ss(0.18, 0.25, p.y) * ss(0.36, 0.32, p.y));
export function sculptPurr(lite) {
  const sk = catSkel(), o = { flow, mid: 0.4, rad: 0.8, w: rump }, f = (b, h, all) => { const l = [part(b, 0), part(h, 1)]; if (__XMAS__) { const i0 = sk.id.c0, g = capPart(all ? h * 1.3 : h, all); g.tl = sk.chain(i0, 3); g.w = (i) => (i === 4 || (i >= i0 && i < i0 + 3) ? 1 : 0); l.push(g); } return skinGeo(l, sk, o); };
  return { sk, geo: lite ? f(0.0094, 0.0067, 1) : f(0.0074, 0.0051, 1), sgeo: lite ? f(0.0125, 0.0093) : f(0.0102, 0.0075) };
}

// ---------------------------------------------------------------- Purr, dressed
// (v51) Fur Armor and Thunder Fluff: x how much longer the hair grows, y how much denser, z the armor's warm glow, w the
// lightning's flicker; set each frame
export const FURSH = { uFurSh: { value: new Vector4(0, 0, 0, 0) }, uFurGlow: { value: new Color(PAL.orange) }, uFurZap: { value: new Color(PAL.cyan) } };
let CACHE = null, STRAP = [], BPTS = [];
const at3 = (q, out) => onSurface(bodyF, q, out); // a point on his skin (lifted by `out`)
const strapD = (x, y, z) => { let m = 1; for (const q of STRAP) m = min(m, hypot(x - q[0], y - q[1], z - q[2])); return m; };
const beltD = (x, y, z) => { let m = 1; for (const q of BPTS) m = min(m, hypot(x - q[0], z - q[2]) < 0.02 ? abs(y - q[1]) : 1); return m; }; // (v58) how far above or below the belt's middle
const HARN = [1, -1].map((k) => [[k * 0.067, 0.345, 0.075], [k * 0.034, 0.4, 0.083], [0, 0.442, 0.088], [-k * 0.05, 0.486, 0.091], [-k * 0.084, 0.539, 0.044], [-k * 0.09, 0.553, -0.004], [-k * 0.08, 0.53, -0.054], [-k * 0.048, 0.48, -0.086], [-k * 0.028, 0.452, -0.092]]);
// (v58) The belt that is part of him: a titanium band let into his waist between two raised rims, a groove at each joint of its
// plates, a lamp for each of the eight weapons (lamps: which vertices are whose; game.js lights them), and at the front
// the lens that throws the Yarn Field.
// (v68: Peer has one too, pack.js: y0 its height, lc the colour of its lamps)
export function beltKit(f, y0 = 0.343, lc = 0x1a1410) {
  const TI = 0xb7bdc3, m = T.metal, g = new GB(), BELT = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * 2 * PI; return [sin(a) * 0.099, y0, -0.004 + cos(a) * 0.085]; }), lift = (d) => BELT.map((q) => [q[0], q[1] + d, q[2]]), mid = bandOn(f, BELT, 0.037, 0.0085, 60);
  g.add(mid.geo, TI, { m }); for (const s of [-1, 1]) g.add(bandOn(f, lift(s * 0.0185), 0.0055, 0.0115, 60).geo, 0x8b929a, { m });
  const at = (a, y, out) => onSurface(f, [sin(a) * 0.099, y0 + y, -0.004 + cos(a) * 0.085], out), lamps = [];
  const face = (a, fn) => { const q = at(a, 0, 0.0092), r = at(a, 0, 0.02); fn(q, Math.atan2(r[0] - q[0], r[2] - q[2])); };
  for (const a of [0.7, 1.3, 2.02, 2.82]) for (const s of [-1, 1]) face(a * s, (q, ry) => g.rbox(0.0022, 0.032, 0.003, 0.0008, 0x23272c, { x: q[0], y: q[1], z: q[2], ry, m }));
  face(0, (q, ry) => g.cyl(0.0165, 0.018, 0.008, 0x2b3037, { x: q[0], y: q[1], z: q[2], ry, rx: PI / 2, order: 'YXZ', m }, 20).cyl(0.0105, 0.0105, 0.0095, 0x0c0e11, { x: q[0], y: q[1], z: q[2], ry, rx: PI / 2, order: 'YXZ', m: T.gloss }, 16));
  for (const a of [0.42, -0.42, 0.98, -0.98, 1.62, -1.62, 2.42, -2.42]) face(a, (q, ry) => {
    g.rbox(0.0215, 0.0225, 0.0055, 0.0035, 0x2b3037, { x: q[0], y: q[1], z: q[2], ry, m }); const v = g.vc;
    g.rbox(0.0155, 0.0165, 0.006, 0.003, lc, { x: q[0] + sin(ry) * 0.0016, y: q[1], z: q[2] + cos(ry) * 0.0016, ry, m: 20 }, 2); lamps.push([v, g.vc]);
  });
  return { g, pts: mid.pts, lamps };
}
export function makePurr(lite) {
  const root = new Group(), rig = new Group(); root.add(rig);
  if (!CACHE) {
    const s3 = (p) => bodyF(p), straps = HARN.map((g) => bandOn(s3, g, 0.021, 0.0062)), belt = beltKit(s3);
    STRAP = [...straps[0].pts, ...straps[1].pts]; BPTS = belt.pts;
    CACHE = { ...sculptPurr(lite), straps, belt };
  }
  const { sk: S0, geo, sgeo, straps, belt } = CACHE, sk = CACHE.used ? catSkel() : S0; CACHE.used = true;
  const M = { root, rig, sk }, lit = worldMat({ char: 1 }), glowM = (M.glowM = glowMat({ color: hdr(PAL.cyan, 2.6) }));
  const add = (par, g, m, sh = true) => { const me = new Mesh(g, m); me.castShadow = sh; me.receiveShadow = !lite; par.add(me); return me; };
  // the cat himself, and his coat
  const F = (M.fur = furSkin({ sk, len: 0.0205, f1: 150, f2: 560, root: 0.62, tip: 0.3, rough: 0.74, rim: 0xffd2a0, rimK: 0.12, spec: 0.8, F: { ...FURSH, uArm: { value: sk.T.slice(sk.id.aUL, sk.id.aUL + 3) }, uArmI: { value: sk.id.aFL } }, physical: !lite, sheen: 0x9a6a3a }));
  const body = add(rig, geo, F.base); body.customDepthMaterial = F.depth;
  M.coat = shellMesh(sgeo, F, 1); M.coat.receiveShadow = !lite; rig.add(M.coat);
  // his gear: the harness and the belt laid on his body, the buckle, two pouches and the pack
  // (v58: webbing in graphite; the belt in titanium is part of his body: his fur ends at its rims)
  const buck = at3([0, 0.442, 0.07], 0.006);
  const strapG = new GB(); for (const s of straps) strapG.add(s.geo.clone(), 0x343a42, { m: T.plain });
  const rigid = new GB().rbox(0.036, 0.028, 0.012, 0.004, 0xc9ced3, { y: buck[1], z: buck[2] + 0.002, m: T.metal }).rbox(0.026, 0.018, 0.014, 0.003, 0x2d3239, { y: buck[1], z: buck[2] + 0.003, m: T.metal });
  const pk = -0.102;
  rigid.rbox(0.074, 0.088, 0.036, 0.011, 0x39434f, { y: 0.458, z: pk - 0.008, m: T.plain }).rbox(0.06, 0.03, 0.012, 0.005, 0x2b333d, { y: 0.436, z: pk - 0.03, m: T.plain }).rbox(0.078, 0.02, 0.04, 0.006, 0x2b333d, { y: 0.497, z: pk - 0.008, m: T.plain })
    .rbox(0.03, 0.008, 0.006, 0.002, 0xc9ced3, { y: 0.47, z: pk - 0.028, m: T.metal }).cyl(0.007, 0.007, 0.05, 0x8e97a2, { x: 0.036, y: 0.51, z: pk - 0.01, m: T.metal }, 10).cyl(0.0035, 0.0035, 0.06, 0x2d3239, { x: 0.036, y: 0.555, z: pk - 0.01, m: T.metal }, 6)
    .rbox(0.03, 0.07, 0.01, 0.004, 0x8e97a2, { y: 0.455, z: pk - 0.036, m: T.metal }); // (the plate the blaster rides on)
  const gm = gearSkin(sk, F.u), gear = add(rig, gearGeo([[belt.g, null], [strapG, null], [rigid, 'chest']], sk), gm); gear.customDepthMaterial = F.depth;
  M.belt = { col: gear.geometry.attributes.color, at: belt.lamps, n: -1 };
  M.pipMat = glowMat({ color: hdr(PAL.cyan, 3) });
  const on = (k) => sk.g(k, rig), piv = (k) => sk.P[sk.id[k]], put = (k, x, y, z) => { const g = new Group(), P = piv(k); g.position.set(x - P.x, y - P.y, z - P.z); on(k).add(g); return g; };
  add(put('chest', 0, buck[1], buck[2] + 0.0105), new GB().sphere(0.0066, 0xffffff, { sz: 0.55 }, 12, 8).build(), M.pipMat, false);
  add(put('chest', 0.036, 0.587, pk - 0.01), new GB().sphere(0.0055, 0xffffff, {}, 8, 6).build(), glowM, false);
  // the headset's two units on his skull, whiskers, eyes
  const hd = on('head'), HP = piv('head'), hs = new Group(); hs.scale.setScalar(1.14); hs.position.set(0, HC[1] - 0.006 - 0.068 * 1.14 - HP.y, 0.006 - HP.z); hd.add(hs);
  const [hsG, hsW] = headsetGeo(0.108); add(hs, hsG, lit); add(hs, hsW, glowM, false);
  const wh = new GB();
  for (const s of [-1, 1]) {
    const W = (x, y, z) => [s * x * HK_, HC[1] + y * HK_, HC[2] + z * HK_];
    for (let k = 0; k < 4; k++) { const y = -0.033 - k * 0.0045, z = 0.0835 - k * 0.0026; taperTube(wh, [W(0.0175, y, z), W(0.053, y + 0.006 - k * 0.005, z + 0.0103), W(0.104, y + 0.0017 - k * 0.011, z - 0.0034)], 0.0012, 0.0003, 0xfaf6ee, 8, 4); }
    if (!__XMAS__) for (let k = 0; k < 2; k++) taperTube(wh, [W(0.032 + k * 0.01, 0.036, 0.0635), W(0.0435 + k * 0.0138, 0.06, 0.074), W(0.06 + k * 0.019, 0.079, 0.0635)], 0.0009, 0.0003, 0xfaf6ee, 6, 4);
  }
  for (const s of [-1, 1]) { const q = (s > 0 ? MP : MP.slice(1)).map(([x, y, z]) => at3([s * x * HK_, HC[1] + y * HK_, HC[2] + z * HK_], 0.0004 + 0.06 * x)); taperTube(wh, q, 0.0019, 0.001, 0x4a2418, 16, 5); } // the line of his mouth
  const wg = new Group(); wg.position.copy(HP).negate(); hd.add(wg); add(wg, wh.build(), lit, false);
  M.eye = eyes(wg);
  // the cyborg arm: its two parts ride on the arm's bones, turned to lie along them
  const AD = new Vector3(0, -1, 0), AF = new Vector3(0, 0, 1);
  const alongBone = (k, s, w = s) => { const i = sk.id[k], g = new Group(), d = sk.E[i].clone().sub(sk.P[i]); frame(g.quaternion, AD, AF, d, AF); g.scale.set(w, s, w); on(k).add(g); return g; };
  cyberArm2(alongBone('aUR', 1.08, 1.36), alongBone('aFR', 0.98, 1.3), add, glowM, -1, 0, 1.1);
  // (v51) Shuriken Stars: a launcher cuff round each forearm (shown while he has the weapon): gunmetal with steel rims, a
  // cyan ring and a slim launcher pod along the back of the wrist, the stars leaving from its end (`starMuzzles`)
  M.bracelets = []; M.starMuzzles = [];
  for (const s of [-1, 1]) {
    const fur = s > 0, a = alongBone(fur ? 'aFL' : 'aFR', fur ? 1 : 0.98, fur ? 1.09 : 1.3), h = 0.03, t = 0.0045, y0 = fur ? -0.062 : -0.048, cz = fur ? 0 : 0.0015;
    const rad = fur ? () => 0.0315 : (q) => 1 / hypot(cos(q) / 0.0298, sin(q) / 0.0272), pz = cz + rad(PI / 2) + t + 0.0052, b = new Group(); b.visible = false; a.add(b);
    add(b, new GB().add(cuffGeo(rad, 0, cz, y0, h, t), 0xb7bdc3, { m: T.metal }).add(cuffGeo(rad, 0, cz, y0 - h / 2 + 0.002, 0.0032, t + 0.0005), 0x2d3239, { m: T.metal }).add(cuffGeo(rad, 0, cz, y0 + h / 2 - 0.002, 0.0032, t + 0.0005), 0x2d3239, { m: T.metal })
      .capsule(0.0085, 0.02, 0x2b3037, { y: y0 - 0.001, z: pz, sx: 1.15, sz: 0.78, m: T.metal }, 6, 16).sphere(0.0056, 0x0b0d10, { y: y0 - 0.0195, z: pz, sz: 0.8 }, 10, 8).build(), lit);
    add(b, new GB().add(cuffGeo(rad, 0, cz, y0 + 0.004, 0.0026, t + 0.0006), 0xffffff, {}).rbox(0.003, 0.017, 0.0016, 0.0006, 0xffffff, { y: y0, z: pz + 0.0066 }).build(), glowM, false);
    const mz = new Group(); mz.position.set(0, y0 - 0.023, pz); b.add(mz); M.bracelets.push(b); M.starMuzzles.push(mz);
  }
  // the gun (rides in his hands, or on the pack's plate)
  // (v58) one of his four guns (guns.js); with the Twin Kibble Blasters one in each hand
  const bl = (M.blaster = new Group()), kit = gunKit(); rig.add(bl);
  M.gunM = glowMat({ color: hdr(0xffffff, 2.4) }); M.guns = {};
  for (const k in kit) { const g = (M.guns[k] = new Group()), [a, b, c] = kit[k]; add(g, a, lit); add(g, b, M.gunM, false); if (c) M.spin = add(g, c, lit); g.visible = false; bl.add(g); }
  M.twin = M.guns.kibble.clone(); bl.add(M.twin);
  // (v58) the guns he owns but doesn't hold ride on two arms over his shoulders and at his left hip, turn to their targets by
  // themselves and fire from there (M.muz: where each is, from the middle of him, in the world); spare Treats on his belt
  M.side = {}; M.muz = {};
  for (const k in kit) { const g = new Group(), [a, b, c] = kit[k], m = glowMat({ color: hdr(0xffffff, 2) }); add(g, a, lit, !lite); add(g, b, m, false); g.visible = false; g.scale.setScalar(0.82); rig.add(g); M.side[k] = { g, m, sp: c && add(g, c, lit), y: 0, v: 0, k: 0, i: -1 }; }
  M.mounts = mountKit().map(([a, b], i) => { const g = put(i < 2 ? 'chest' : 'hips', 0, 0, 0); add(g, a, lit, !lite); add(g, b, glowMat({ color: hdr(0xffffff, 1.6) }), false); g.visible = false; return g; });
  M.tail = new Tail(sk, sk.id.t0, TLN, { r: 0.022, stiff: 0.2, grav: 5, drag: 3.2 });
  if (__XMAS__) M.capT = new Tail(sk, sk.id.c0, 3, { r: 0.02, stiff: 0.1, grav: 9, drag: 3 });
  M.st = { ph: 0, u: 1, yaw: 0, vx: 0, vz: 0, amp: 0, hold: 1, kick: 0, look: 0, lookP: 0, lookT: 0, blink: 2, bl: 0, wash: 0, ear: [0, 0], earT: 2, earA: 0, earK: 0, lean: 0, roll: 0, lastShot: -9, sway: 0, dil: 0, fresh: 1 };
  return M;
}

// ---------------------------------------------------------------- how he moves
// Everything follows from where he really went this frame: the gait's clock runs on distance, a foot on the ground moves back
// under him exactly as fast as he moves on (so it never slides), and knees, hocks and elbows are solved from the feet up.
const V0 = new Vector3(), V1 = new Vector3(), V2 = new Vector3(), V3 = new Vector3(), VP = new Vector3(), QA = new Quaternion(), QB = new Quaternion(), QH = new Quaternion(), QT = new Quaternion(), EU = new Euler(), YUP = new Vector3(0, 1, 0), FWD = new Vector3(0, 0, 1), BACK = new Vector3(0, 0, -1), XAX = new Vector3(1, 0, 0);
const fr = (x) => x - Math.floor(x), sm = (x) => x * x * (3 - 2 * x), lerp = (a, b, k) => a + (b - a) * k;
// one leg through a stride: phase f, share of it on the ground d -> OUT: along (-.5 .. .5 of the reach), height 0..1, heel
// (how far the foot has rolled up onto its toes), load
const OUT = { a: 0, y: 0, h: 0, g: 0 };
export function step(f, d) {
  f = fr(f);
  if (f < d) { const s = f / d; OUT.a = 0.5 - s; OUT.y = 0; OUT.h = ss(0.5, 1, s); OUT.g = 1; }
  else { const s = (f - d) / (1 - d), e = sm(sat(s * 1.06)); OUT.a = e - 0.5; OUT.y = Math.pow(sin(PI * Math.pow(s, 0.85)), 1.2); OUT.h = s < 0.35 ? 1 : lerp(1, -0.35, sm((s - 0.35) / 0.65)); OUT.g = 0; }
  return OUT;
}
const GUN = { p: new Vector3(), q: new Quaternion() }, SL = new Quaternion().setFromEuler(new Euler(-PI / 2, 0, 0)), PV = [0, 0];
export function posePurr(G, M, dt) {
  const p = G.purr, sk = M.sk, S = M.st, t = G.time, R = G.R, U = G.up, vis = G.settings.bigCreatures ? 1.5 : 1, SC = 1.3 * vis;
  // where he really went (a jump to somewhere else doesn't count)
  let vx = 0, vz = 0;
  if (!S.fresh && dt > 1e-4) { vx = (p.x - S.x) / dt; vz = (p.z - S.z) / dt; if (vx * vx + vz * vz > 60 * 60) { vx = vz = 0; S.fresh = 1; } }
  S.x = p.x; S.z = p.z;
  S.vx = damp(S.vx, vx, 22, dt); S.vz = damp(S.vz, vz, 22, dt);
  const sp = hypot(S.vx, S.vz), moving = (p.speedNow || 0) > 0.8 && sp > 0.4;
  const air = p.pounceT > 0, flung = p.flingT > 0, held = p.heldT > 0, stuck = p.trapT > 0, firing = t - (p.lastShotT ?? -9) < 0.7, rep = !!p.repairing;
  // on his hind legs while he fires, works or waits; on all fours to run, pounce and dodge
  const quad = air || flung || p.dodgeT > 0 || p.landT > 0 || (moving && !firing && !rep && !held);
  S.u = damp(S.u, quad ? 0 : 1, quad ? 13 : 9, dt); const u = sm(sat(S.u)), q = 1 - u;
  // his body turns to where he shoots, his legs keep going where he runs (sideways or backwards if need be)
  const aim = firing ? angDiff(p.yaw, p.aimA ?? p.yaw) : 0, GA = p.gunA || (p.gunA = {}), twist = clamp(aim, -0.7, 0.7);
  if (S.fresh) S.yaw = p.yaw;
  const y0 = S.yaw; S.yaw += angDiff(S.yaw, p.yaw + (aim - twist) * u) * Math.min(1, dt * 15);
  const yawR = clamp(angDiff(y0, S.yaw) / Math.max(dt, 1e-3), -12, 12), cy = cos(S.yaw), sy = sin(S.yaw);
  let lz = S.vx * sy + S.vz * cy, lx = S.vx * cy - S.vz * sy; const sl = hypot(lx, lz) || 1; lx /= sl; lz /= sl; if (sl < 0.25) { lx = 0; lz = 1; }
  S.amp = damp(S.amp, moving && !stuck && !held && !air && !flung ? 1 : 0, moving ? 16 : 11, dt);
  const A = S.amp, turn = A < 0.4 && !stuck && !held && !air ? Math.min(1, abs(yawR) * 0.35) * (1 - A) : 0, step1 = Math.max(A, turn);
  // stride length (m) and the share of it each foot spends on the ground: short quick steps when slow, long flying ones flat out
  const strU = 0.62 + 0.16 * sp, strQ = 0.75 + 0.2 * sp, str = lerp(strQ, strU, u), reach = Math.min(lerp(0.5, 0.42, u), str * 0.62) / SC, duty = clamp((reach * SC) / str, 0.14, 0.62);
  S.ph = fr(S.ph + ((sp * A + turn * 1.3) * dt) / str);
  const F = S.ph, C2 = 2 * PI;
  // little things: breath, blinking, glances, a paw to wash, ears, recoil
  const br = sin(t * (moving ? 7 : 2.3)), idle = !moving && !air && !rep && !held && !stuck && !flung;
  if (p.aimT !== S.lastShot) { S.lastShot = p.aimT; S.kick = 1; } S.kick = Math.max(0, S.kick - dt * 7); const kick = S.kick * S.kick;
  const wash = idle && !firing && sin(t * 0.37) > 0.92 && !(G.R.cinematic && G.ui.cur && G.ui.cur.who === 'PURR'); // (v68: not while he speaks in a scene) S.wash = damp(S.wash, wash ? 1 : 0, 7, dt);
  S.blink -= dt; if (S.blink < 0) S.blink = Math.random() < 0.2 ? 0.28 : rand(1.8, 6); S.bl = S.blink < 0.16 ? sin((S.blink / 0.16) * PI) : 0;
  S.lookT -= dt; if (S.lookT < 0) { S.lookT = rand(1.1, 4); S.lk = idle ? rand(-0.9, 0.9) : 0; S.lkp = idle ? rand(-0.18, 0.2) : 0; }
  S.look = damp(S.look, firing ? aim - twist * 0.75 : S.wash > 0.1 ? 0.35 : idle ? S.lk || 0 : clamp(yawR * 0.05, -0.4, 0.4), firing ? 14 : 6, dt); S.lookP = damp(S.lookP, S.wash > 0.1 ? 0.3 : idle ? S.lkp || 0 : 0, 6, dt);
  S.hold = damp(S.hold, u > 0.4 && !rep && !held ? 1 : 0, 10, dt); const hold = sm(sat(S.hold)) * sat(u * 1.6);
  const fw = S.vx * sy + S.vz * cy, acc = clamp((fw - (S.fw ?? fw)) / Math.max(dt, 1e-3), -90, 90); S.fw = fw;
  S.lean = damp(S.lean, clamp(acc * 0.006, -0.32, 0.32), 9, dt); S.roll = damp(S.roll, clamp(-yawR * 0.05 * (0.3 + 0.7 * A), -0.3, 0.3), 9, dt);
  S.sway = damp(S.sway, idle ? (sin(t * 0.5) > 0 ? 1 : -1) : 0, 1.6, dt);

  // the body's place in the world
  const k = air ? 1 - p.pounceT / TUNE.purr.pounceTime : 0;
  M.root.position.set(p.x, p.py - 0.36 * (p.wade || 0), p.z); M.root.rotation.y = S.yaw; M.root.scale.setScalar(SC);
  const land = p.landT > 0 ? sin(sat(p.landT / 0.25) * PI) : 0; if (p.landT > 0) p.landT -= dt;
  const hurt = p.hurtT > 0 && p.hitDir ? 0.3 * (p.hurtT / 0.25) : 0;
  { const hx = hurt ? p.hitDir.x * cy - p.hitDir.z * sy : 0, hz = hurt ? p.hitDir.x * sy + p.hitDir.z * cy : 0;
    M.rig.rotation.set(-hz * hurt * -1 + (flung ? (1 - p.flingT / 0.42) * 5.2 : 0), 0, -hx * hurt + (stuck ? sin(t * 26) * 0.05 : p.fleaT > 0 ? sin(t * 19) * 0.035 : 0)); M.rig.position.y = flung ? 0.2 : 0; }

  // hips and spine. Upright: a little crouch and lean, hips rolling over the standing leg, shoulders countering. On all fours
  // at a gallop: hind feet nearly together, then the forefeet; the back arches as they gather, hollows as he stretches
  const gait = ss(2.2, 5, sp), oH = [0, lerp(0.5, 0.11, gait)], oF = [lerp(0.25, 0.46, gait), lerp(0.75, 0.57, gait)];
  const flex = air ? lerp(-1.1, 0.7, sm(sat(k * 1.5 - 0.4))) : cos(C2 * (F - 0.87)) * A * gait * q, midU = C2 * 2 * (F - duty / 2);
  const bobU = -cos(midU) * 0.012 * A, bobQ = -cos(C2 * 2 * (F - 0.12)) * 0.016 * A * gait;
  const roll = sin(C2 * (F - duty / 2) + PI / 2) * 0.075 * A * u, hy = 0.285 * u + 0.237 * q - (0.014 * A + 0.05 * land + (rep ? 0.02 : 0)) * u - 0.075 * land * q + bobU * u + bobQ * q + (idle ? br * 0.0012 : 0) + (air ? 0.02 : 0);
  sk.o[0].set(S.sway * 0.008 * u, hy - 0.285, (-0.012 * A * u - 0.115 * q) + 0.006 * u);
  const lean = (0.07 + 0.2 * A * lz + S.lean) * u, tw = twist * u, st1 = sin(C2 * F) * A * u;
  const twH = tw * 0.2 + st1 * 0.16 * lz, sq = stuck ? sin(t * 17) * 0.16 : 0, wk = rep ? 0.16 : 0;
  sk.r('hips', lean * 0.35 + q * (1.56 - 0.24 * flex) + (held ? 0.1 : 0), twH + sq * 0.4, roll + S.sway * 0.03 * u + S.roll * (q * 0.6 + 0.25 * u));
  const W = U.weapons, hg = heldGun(W), two = hg === 'kibble' && W.kibble >= 6 ? 1 : 0, own = hold * (1 - two), bd = -0.38 * own; // (v73) a gun for both hands: his left shoulder comes forward, so the paw reaches its front
  sk.r('belly', lean * 0.4 + wk * 0.6 + q * (0.05 + 0.24 * flex) - 0.03 * u, tw * 0.35 - st1 * 0.12 * lz + sq + yawR * 0.02 * q + bd * 0.4, -roll * 0.9 - S.sway * 0.035 * u + S.roll * 0.4 * u);
  sk.r('chest', lean * 0.3 + wk + q * (0.03 + 0.2 * flex) + br * 0.012 * u - kick * 0.05 * u, tw * 0.45 - st1 * 0.14 * lz + sq + yawR * 0.03 * q + bd * 0.6, -roll * 0.5);
  sk.fk();
  // his head stays level and looks where he wants; the neck shares the way there
  const hI = sk.id.head, nI = sk.id.neck, cI = sk.id.chest;
  QH.setFromEuler(EU.set(S.lookP - (rep ? 0 : 0.16 + 0.12 * q) + (air ? 0.1 : 0) + 0.05 * A * q + (rep ? 0.32 : 0) + S.wash * (0.1 + sin(t * 9) * 0.1) + kick * -0.03, clamp(S.look, -1.15, 1.15) + tw * 0.75, S.roll * 0.4 + S.wash * 0.32 + (held ? sin(t * 14) * 0.15 : 0), 'YXZ'));
  sk.o[nI].set(0, 0.006 * q, -0.016 * q); sk.o[hI].set(0, 0.034 * q, -0.004 * q); // (on all fours he carries his head well forward)
  sk.one(nI); sk.Q[nI].slerpQuaternions(sk.Q[cI], QH, 0.5); sk.T[hI].copy(sk.P[hI]).add(sk.o[hI]).sub(sk.P[nI]).applyQuaternion(sk.Q[nI]).add(sk.T[nI]); sk.Q[hI].copy(QH);
  S.earT -= dt; if (S.earT <= 0) { S.earT = rand(1.2, 4.5); S.earK = Math.random() < 0.4 ? 3 : Math.random() < 0.5 ? 1 : 2; S.earA = 0.32; } S.earA = Math.max(0, S.earA - dt);
  const flick = S.earA > 0 ? sin(((0.32 - S.earA) / 0.32) * PI) * 0.5 : 0, pin = air || flung || p.hurtT > 0 || (p.zoomT > 0 && moving) ? 0.8 : firing ? -0.1 : q * A * 0.35;
  for (let i = 0; i < 2; i++) { S.ear[i] = damp(S.ear[i], pin + (S.earK & (i + 1) ? flick : 0), 20, dt); const s = i ? -1 : 1, e = S.ear[i] * (__XMAS__ ? 0.55 : 1); sk.r(i ? 'earR' : 'earL', -e * 0.75, -s * e * 0.5, -s * e * 0.55); sk.one(sk.id[i ? 'earR' : 'earL']); }

  // the legs
  const px = lx * reach, pz = lz * reach, lift = lerp(0.075, 0.085, u) * (0.55 + 0.45 * sat(sp / 6));
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, T0 = sk.id[i ? 'lTR' : 'lTL'], o = step(F + lerp(oH[i], i * 0.5, u), duty), a = o.a * A;
    // where the ball of the foot goes: under the hip, along the stride
    const hipZ = sk.o[0].z, wide = lerp(0.062, 0.084 - 0.019 * A, u) + S.sway * 0 + turn * 0.004;
    V0.set(s * wide + px * a, 0.022 + o.y * lift * step1 + (stuck ? 0 : 0), lerp(hipZ + 0.035 - 0.02 * A, 0.004 + (i ? -0.014 : 0.014) * u * (1 - A), u) + pz * a);
    let heel = o.h * (0.75 * A + 0.25 * turn) * (0.4 + 0.6 * lz) + 0.12 * q * A;
    if (air || flung) { const e = air ? sm(sat(k * 1.25)) : 0.4; V0.set(s * 0.052, lerp(0.05, 0.1, e), hipZ + lerp(-0.23, 0.12, e)); heel = lerp(1.3, 0.1, e); }
    if (held) { V0.set(s * 0.05, 0.03 + 0.03 * sin(t * 15 + i * 2.6), 0.02 + 0.09 * sin(t * 13 + i * PI)); heel = 0.6; }
    if (rep) V0.z += (i ? -0.03 : 0.02);
    // the hock stands over the ball, tipped forward as the heel comes up
    QA.setFromEuler(EU.set(heel, s * 0.1 * u, 0, 'YXZ')); const hk = T0 + 2;
    V1.copy(sk.P[hk]).sub(sk.P[hk + 1]); V1.x = 0; V1.applyQuaternion(QA).add(V0); if (!o.g && !air && !flung) sk.unfold(T0, V1, 0.62 * step1, V1.y - V0.y + 0.032);
    VP.set(s * 0.12, 0.1, 1).normalize();
    sk.ik(T0, V1, VP, FWD);
    // (when the hip is too far for the leg to reach, the foot comes along)
    sk.Q[hk].copy(QA); sk.one1(hk + 1); sk.Q[hk + 1].setFromEuler(EU.set(o.g || air ? Math.max(0, 0) : heel * 0.35 * A, s * 0.1 * u, 0, 'YXZ'));
  }

  // the blaster: at the ready across his body, up to his eye line and on the target when he fires; on all fours it rides on
  // the pack's plate. It swings from one to the other over his shoulder
  const rdy = damp(S.rdy ?? 1, firing || moving ? 1 : 0, firing ? 16 : 5, dt); S.rdy = rdy;
  const gy = sm(rdy);
  V2.set(lerp(-0.045, -0.062, gy) * (1 - two) + bobU * 0.4, lerp(0.38, 0.41, gy), 0.127 - kick * 0.03).applyAxisAngle(YUP, -bd); sk.at(cI, V2.x, V2.y, V2.z, V2); // (v73: at his right side)
  QB.setFromEuler(EU.set(lerp(0.37, 0.015, gy) - kick * 0.1 + br * 0.01, tw + lerp(0.43, 0, gy) * u, S.roll * 0.3 + lerp(0.1, 0, gy), 'YXZ'));
  V3.set(0.004, lerp(0.24, 0.345, u), -0.16); sk.at(cI, V3.x, V3.y, V3.z, V3); QT.copy(sk.Q[cI]).multiply(SL);
  GUN.p.copy(V3).lerp(V2, hold); { const over = 4 * hold * (1 - hold); GUN.p.x -= 0.11 * over; GUN.p.y += 0.07 * over; } GUN.q.slerpQuaternions(QT, QB, hold);
  M.blaster.position.copy(GUN.p); M.blaster.quaternion.copy(GUN.q); M.blaster.scale.setScalar(lerp(0.82, 1, hold));
  // (v58) which gun it is, one in each hand once the Kibble Blasters are twins; its lights flare at a shot, the rotary's barrels spin up
  for (const k in M.guns) M.guns[k].visible = k === hg;
  M.guns.kibble.position.x = -0.07 * two; M.twin.visible = !!two; M.twin.position.x = 0.07;
  M.gunM.color.setScalar(1.5 + 0.2 * sin(t * 3) + 3 * kick);
  S.sp = damp(S.sp || 0, hg === 'hairball' && firing ? 34 : 0, firing ? 9 : 1.6, dt); M.spin.rotation.z += S.sp * dt;
  // the guns on his shoulders and his hip: each on its own target, straight ahead when it has none
  const more = ['laser', 'hairball', 'kibble', 'fishbone'].filter((k) => W[k] && k !== hg);
  M.mounts.forEach((g, i) => (g.visible = i < 3 ? i < more.length : !!W.bomb));
  for (const k in M.side) {
    const o = M.side[k], i = more.indexOf(k), sh = GA[k], s = i ? 1 : -1; o.g.visible = i >= 0;
    if (i < 0) { M.muz[k] = null; o.i = -1; continue; }
    const live = sh && t - sh[1] < 0.9 && t >= sh[1]; let a = live ? angDiff(S.yaw, sh[0]) * s : 0; // (a: outwards; inwards his head is in the way)
    if (a < -0.55) a = a < -2.0 ? 2.9 : -0.55; else if (a > 2.9) a = 2.9; a *= s;
    if (o.i !== i || S.fresh) { o.i = i; o.y = a; } o.y = damp(o.y, a, live ? 24 : 5, dt);
    if (sh && sh[1] !== o.t) { o.t = sh[1]; o.k = 1; } o.k = Math.max(0, o.k - dt * 8); const kk = o.k * o.k;
    sk.at(i < 2 ? cI : sk.id.hips, ...MOUNT[i], V2); o.g.position.set(V2.x - sin(o.y) * 0.03 * kk, V2.y + (live ? 0 : br * 0.0015), V2.z - cos(o.y) * 0.03 * kk);
    o.g.quaternion.setFromEuler(EU.set((live ? 0.13 : 0.03) - kk * 0.12, o.y, 0, 'YXZ')); o.m.color.setScalar(1.3 + 0.2 * sin(t * 3 + i) + 3.4 * kk);
    if (o.sp) { o.v = damp(o.v, live ? 34 : 0, live ? 9 : 1.6, dt); o.sp.rotation.z += o.v * dt; }
    M.muz[k] = [(V2.x * cy + V2.z * sy) * SC, M.root.position.y + V2.y * SC, (V2.z * cy - V2.x * sy) * SC];
  }
  // the belt's lamps: one for each weapon he owns, all orange
  let nw = 0; for (const k in W) if (W[k]) nw++;
  if (M.belt.n !== nw) { M.belt.n = nw; const c = M.belt.col; M.belt.at.forEach(([a, b], i) => { for (let j = a; j < b; j++) i < nw ? c.setXYZ(j, 2.6, 0.46, 0) : c.setXYZ(j, 0.035, 0.022, 0.016); }); c.needsUpdate = true; }

  // the arms: hands on the blaster; or front legs; or kneading at the node; or a wash
  const H = HOLD[two ? 'twin' : hg];
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, U0 = sk.id[i ? 'aUR' : 'aUL'], o = step(F + oF[i], duty), W = U0 + 2, a = o.a * A;
    // (the shoulder blade glides with the leg)
    sk.o[U0].set(0.006, 0, 0.036).multiplyScalar(i ? 0 : own); if (q > 0.02) sk.o[U0].set(-s * 0.03 * q, 0.026 * a * q * lz, 0.012 * q);
    sk.one(U0);
    // on the ground
    V0.set(s * lerp(0.066, 0.055, gait) + px * a, 0.032 + (i ? 0.012 : 0) + o.y * lift * A, sk.T[U0].z * 0.0 + sk.o[0].z + 0.225 + pz * a);
    let wrist = o.g ? o.h * 0.5 * A : lerp(1.1, -0.1, sat(o.a + 0.5)) * A;
    if (air || flung) { const e = air ? k : 0.5; V0.set(s * 0.06, lerp(0.26, 0.05, sm(sat(e * 1.4 - 0.4))) + (flung ? 0.1 * sin(t * 20 + i * 2) : 0), sk.o[0].z + lerp(0.4, 0.36, e)); wrist = -0.3; }
    V0.z -= 0.012;
    // at the node: kneading, one paw then the other
    if (rep) { const kn = sin(t * 7.5 + i * PI); V1.set(s * 0.06, 0.36 + 0.022 * kn, 0.182 + 0.034 * kn); sk.at(cI, V1.x, V1.y, V1.z, V1); V0.lerp(V1, u); wrist = 0.4 + 0.4 * kn; }
    else if (held) { V0.set(s * (0.135 + 0.03 * sin(t * 12 + i)), 0.5 + 0.06 * sin(t * 14 + i * 2), 0.1); }
    else if (u > 0.01) {
      if (i) V1.set(-0.027 - 0.07 * two, -0.055, -0.021); else V1.set(H[0], H[1], H[2]); // (v73) the metal hand closes round the grip, one finger on the trigger; the paw takes the gun where it is meant to be taken (HOLD)
      V1.applyQuaternion(GUN.q).add(GUN.p);
      if (!i && S.wash > 0.01) { V2.set(0.064, 0.044 + sin(t * 9) * 0.014, 0.15).applyQuaternion(QH).add(sk.T[hI]); V1.lerp(V2, S.wash); }
      if (hold < 0.98) { V2.set(s * 0.12, 0.33, 0.045); sk.at(cI, V2.x, V2.y, V2.z, V2); V1.lerp(V2, 1 - hold); }
      V0.lerp(V1, u);
    }
    VP.set(s * lerp(0.12, 1, u), lerp(0.1, -0.32, u), lerp(-1, -0.4, u)).normalize();
    const own1 = i ? hold : own * (1 - S.wash); if (own1 > 0.01) { V3.set(i ? -0.5 : 0.72, i ? -0.45 : -0.58, i ? -0.8 : 0.34).applyQuaternion(sk.Q[cI]); VP.lerp(V3, own1).normalize(); }
    sk.ik(U0, V0, VP, BACK);
    if (i && hold > 0.01) { V1.copy(sk.P[W]).sub(sk.P[W - 1]); V2.copy(sk.T[W]).sub(sk.T[W - 1]); V3.set(1, 0, 0).applyQuaternion(GUN.q); frame(QB, V1, FWD, V2, V3); sk.Q[W - 1].slerp(QB, hold); } // (its palm against the grip)
    // the paw: flat on the ground and rolling off it, or closed on the grip
    V1.copy(sk.E[W]).sub(sk.P[W]).normalize(); V2.set(s * 0.05, -0.36 - 0.9 * wrist, 0.93).normalize(); V3.set(0, 1, 0.3);
    frame(QA, V1, FWD, V2, V3);
    if (u > 0.01 && !rep) { if (S.wash > 0.3 && !i) { V2.set(-0.5, 0.75, -0.2); V3.set(s, 0.2, 0.2); } else { V2.set(H[3], H[4], H[5]).applyQuaternion(GUN.q); V3.set(-0.5, H[6], -0.3).applyQuaternion(GUN.q); } frame(QB, V1, FWD, V2.normalize(), V3); QA.slerp(QB, u); }
    else if (rep) { V2.set(0, -0.35, 0.94); frame(QA, V1, FWD, V2, V3); }
    sk.Q[W].copy(QA);
  }

  // the tail: up with a crook when he's at ease, streaming out behind him at a run, lashing when he's cross
  const tip = sin(t * 1.7) * 0.3 + sin(t * 2.9 + 1) * 0.12, cross = firing || p.hurtT > 0 ? 1 : 0;
  M.tail.step(dt, { x: p.x, y: M.root.position.y, z: p.z, yaw: S.yaw, s: SC }, (i) => {
    const w = sin(t * lerp(cross ? 6.5 : 1.6, 9, A) - i * 0.85) * lerp(cross ? 0.16 : 0.05 + 0.03 * i, 0.09, A);
    PV[0] = u * (i === 0 ? 0.1 + TB + S.lean : i < 4 ? 0.36 : i === 4 ? 0.05 : -0.34 + 0.12 * tip) + q * (i === 0 ? TB - 1.42 + 0.3 * flex : i < 3 ? 0.02 - 0.12 * flex : 0.12); PV[1] = w + (i > 3 ? tip * 0.25 * u : 0); return PV;
  }, (x, z) => (p.py > 0 ? -9 : p.layer === 'sewer' && G.sew.inCanal(x, z) ? -0.27 : 0));
  if (__XMAS__) { // the cap's tip lies over the back of his head (a ball, seen from above) and hangs down beside it
    sk.at(hI, 0, HC[1], HC[2] - 0.02, V3); const hx = p.x + (V3.x * cy + V3.z * sy) * SC, hz = p.z + (V3.z * cy - V3.x * sy) * SC, hy = M.root.position.y + V3.y * SC, r2 = (0.118 * SC) ** 2;
    M.capT.step(dt, { x: p.x, y: M.root.position.y, z: p.z, yaw: S.yaw, s: SC }, (i) => { PV[0] = i ? -0.28 : -0.05; PV[1] = 0; return PV; }, (x, z) => { const v = r2 - (x - hx) ** 2 - (z - hz) ** 2; return Math.max(hy + sqrt(Math.max(v, 0)) - (v > 0 ? 0 : 9), hy + 0.07 * SC - 9 * u); }); // (on all fours it flutters over the blaster)
  }
  sk.push();

  // eyes: a soft oval in daylight, wide open in the dark, adjusting over about a second; narrower when he aims
  S.dil = damp(S.dil, Math.max(air || p.hurtT > 0 ? 0.6 : firing ? 0.12 : 0.2, R.winBoost), 2.4, dt);
  M.eye.uLid.value.set(Math.max(S.bl, S.wash * 0.9, rep ? 0.45 : 0), firing || air ? 0.62 : 0, S.dil, 0.045 * R.winBoost);
  M.eye.uLook.value.set(-0.16, firing ? 0.02 : -S.lookP * 0.5);
  M.wind = 0; M.fur.u.uWind.value.set(0, 0, 0);
  S.fresh = 0;
}
