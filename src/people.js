// People (v37, v38): sculpted, rigged and dressed residents, in both editions. Signed-distance sculpts (sdf.js) meshed
// in the background after loading with the Royals' (until then no one is drawn): the body (torso in a top that hangs
// from the chest over the waist to a hem, trousers falling straight from the thigh to a hem over the shoes, or shorts
// over bare knees and calves; a man's and a woman's, built to measured human proportions), the arms on their own (so
// they hang against the body; long or short sleeves over the arm, a relaxed hand with its thumb), the head and six
// hairstyles. Every vertex keeps its place in a small rig (aRig: limb (0 torso, 1 head, 2 / 3 left / right leg,
// 4 / 5 arm), shoulder or hip weight (on hair: its style), elbow or knee weight, what it is (0 skin, 1 hair, 2 top,
// 3 trousers, 5 hat, scarf and gloves, 8 shoes, 9 the whites of the eyes, 10 the irises, 11 soles)). The vertex shader
// poses each person from their walk phase, stride and sitting (iP) and colours them from their skin, hair, top,
// trousers and hat (iA..iE); the fragment shader gives cloth, skin and hair a fine texture and keeps cloth matte.
import { BufferGeometry, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, MeshStandardMaterial, MeshDepthMaterial, ShaderMaterial, AdditiveBlending, RGBADepthPacking, DynamicDrawUsage, Color, Vector4, Group, Matrix4 } from 'three';
import { smin, smax, sph, ell, cap, rbox, rotX, rotY, rotZ, noise3, clamp } from './sdf.js';
import { Inst } from './render.js';
import { U as UT } from './gfx.js';

const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// a smooth curve through the values v, dy apart from y0 (Catmull-Rom; held at the ends)
const cr = (v, y0, dy, y) => {
  const u = clamp((y - y0) / dy, 0, v.length - 1.001), i = Math.floor(u), t = u - i, a = v[Math.max(i - 1, 0)], b = v[i], c = v[i + 1], d = v[Math.min(i + 2, v.length - 1)];
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
};
const ring = (q, y, R, r, c = 0.006) => Math.hypot(Math.hypot(q[0], q[2] + c) - R, q[1] - y) - r;
// how open the surface is there (1) or tucked in (less): the field a little way out along the normal (1 and 3 cm)
const ao = (f, p, n) => (clamp(f([p[0] + n[0] * 0.03, p[1] + n[1] * 0.03, p[2] + n[2] * 0.03]) / 0.03, 0, 1) + clamp(f([p[0] + n[0] * 0.01, p[1] + n[1] * 0.01, p[2] + n[2] * 0.01]) / 0.01, 0, 1)) / 2;
// cloth folds: ridged noise (rounded ridges, sharp creases) of depth a, its cells stretched along the fold
const fold = (a, x, y, z) => a * (Math.abs(2 * noise3(x, y, z) - 1) - 0.5);
// a winter jacket's bulk (and the arms set out to clear it)
const X = __XMAS__ ? 0.012 : 0, AX = __XMAS__ ? 0.016 : 0;
// where the arms hang (the shoulder's x); the top of a sleeve, which the top of the body fills in round
const SX = (F) => 0.186 - 0.022 * F + AX;
const cuff = (q, F) => smax(ell(q, [SX(F) + 0.01, 1.372, -0.012], [0.05 - 0.006 * F + X / 2, 0.072, 0.054 - 0.0065 * F + X / 2]), 1.385 - q[1], 0.02);
export const lin = (h) => { const c = new Color(h); return [c.r, c.g, c.b]; };
// The top's body, a man's then a woman's, every 0.08 m from 0.88 up to 1.44: half its width, how far its front is
// forward and its back behind (loose from the chest to the hem over the hips; a woman's taken in at the waist). Its
// section is a rounded square, squarer over the ribs, so the back is broad and flat and the chest full.
const TW = [[0.172, 0.165, 0.153, 0.149, 0.157, 0.168, 0.172, 0.16], [0.182, 0.172, 0.147, 0.136, 0.145, 0.153, 0.156, 0.145]];
const TF = [[0.1, 0.1, 0.099, 0.1, 0.107, 0.11, 0.102, 0.05], [0.095, 0.092, 0.089, 0.09, 0.097, 0.1, 0.095, 0.045]];
const TB = [[0.112, 0.11, 0.103, 0.102, 0.114, 0.124, 0.126, 0.105], [0.115, 0.11, 0.097, 0.096, 0.106, 0.115, 0.116, 0.097]];

// The body without the arms and head: a man (F 0) or a woman (F 1) in trousers (L 0) or shorts (L 1), 1.76 m tall
// with the head, facing +z (+x is their left). Landmarks: shoulders 1.45, chest 1.3, waist 1.08, hip joints 0.91,
// crotch 0.83, knees 0.49, ankles 0.085. The top hangs loose from the chest and shoulder blades (a woman's over the
// bust) to its hem (0.965; the winter jacket's to 0.9) with soft folds, over the hips of the trousers; a ribbed crew
// neck. The trousers sit on the hips and seat, each leg falling from the thigh past the knee to its hem on the shoe
// (folds at the crotch, behind the knee and stacked at the ankle); shorts end above bare knees and calves. Shoes
// shaped like a foot (narrow heel, wide toes, turned out a little) on a sole. In the Christmas Edition a woman's scarf
// (v41: wound twice round the neck, knotted in front, its flat ends hanging from the knot, one longer).
function body(F, L) {
  const SH = !__XMAS__ && L;
  const pelvis = (q) => smin(ell(q, [0, 0.94, -0.008], [0.156 + 0.024 * F, 0.115, 0.108 + 0.004 * F]), ell(q, [0.068, 0.875, -0.048], [0.078 + 0.008 * F, 0.09, 0.07 + 0.01 * F]), 0.05);
  const top = (p) => {
    const q = [Math.abs(p[0]), p[1], p[2]], y = q[1], hem = (__XMAS__ ? 0.84 - 0.04 * L : 0.965) + 0.3 * q[0] * q[0];
    const w = cr(TW[F], 0.88, 0.08, y) + X, f = cr(TF[F], 0.88, 0.08, y) + X, b = cr(TB[F], 0.88, 0.08, y) + X, d = (f + b) / 2, n = 2 + 0.7 * ss(1, 1.28, y);
    let t = smax((Math.pow(Math.pow(q[0] / w, n) + Math.pow(Math.abs(q[2] - (f - b) / 2) / d, n), 1 / n) - 1) * Math.min(w, d), y - 1.455 + 0.2 * q[0], 0.05);
    // the shoulders, from the base of the neck to the point of the shoulder, deep front to back; a man's chest
    t = smin(smin(t, cap([q[0], y, -0.025 + (q[2] + 0.025) * 0.62], [0.045, 1.47, -0.025], [0.19 - 0.015 * F, 1.42, -0.025], 0.03 - 0.003 * F + X * 0.62), 0.05), cuff(q, F), 0.03);
    // a woman's bust; a man's chest: broad and flat, its lower edge curving up to the armpit
    if (F) t = smin(t, ell([q[0], Math.max(y, 1.27), q[2] + Math.max(0, 1.27 - y) * 0.3], [0.07, 1.27, 0.068 + X], [0.062, 0.06, 0.056]), 0.04);
    else t -= 0.012 * ss(-0.028, 0.014, y - 1.262 - 2 * q[0] * q[0]) * ss(1.47, 1.38, y) * ss(0, 0.06, q[2]) * ss(0.19, 0.13, q[0]) * (0.5 + 0.5 * ss(0, 0.05, q[0]));
    // the shoulder blades, just showing through
    t -= 0.006 * ss(1, 0.4, Math.hypot((q[0] - 0.085) / 0.07, (y - 1.35) / 0.09)) * ss(0, -0.06, q[2]);
    t = smin(t, ell(q, [0, 1.44, -0.045], [0.075, 0.05, 0.04 + X]), 0.04);
    t = smin(t, pelvis(q) - 0.014 - X, 0.06);
    t -= fold(0.004 + 0.016 * ss(1.24, 0.98, y), p[0] * 9, y * 3, p[2] * 9) + (__XMAS__ ? Math.max(0, 0.9 - y) * 0.25 : 0);
    if (__XMAS__) {
      const rr = Math.hypot(q[0], q[2] + 0.02);
      if (L) t -= 0.004 * F * ss(0.022, 0.016, Math.abs(y - 1.08)) + 0.012 * ss(0.12, 0.1, rr) * ss(0.045, 0.06, rr) * ss(1.36, 1.4, y);
      else {
        t -= 0.004 * ss(0.016, 0.01, q[0]) * (q[2] > 0) + 0.005 * ss(0.05, 0.044, Math.abs(q[0] - 0.09)) * ss(0.05, 0.044, Math.abs(y - 0.9)) * (q[2] > 0.02) - 0.007 * ss(0.035, 0, Math.abs(y - 1)) + 0.004 * ss(0.04, 0.034, Math.abs(q[0] - 0.075)) * ss(0.035, 0.029, Math.abs(y - 1.27)) * (q[2] > 0.03);
        const a = Math.abs(rr - 0.064 + 0.006 * F) - 0.003, b = Math.abs(y - 1.46 + 0.2 * (q[2] + 0.02)) - 0.037;
        t = smin(t, Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - 0.008, 0.008);
      }
      return smax(t, hem - y, 0.006);
    }
    return smin(smax(t, hem - y, 0.006), ring(q, 1.45 - 0.25 * q[2], 0.06 - 0.006 * F, 0.008, 0.02), 0.006);
  };
  const loop = (q, y, R, r) => Math.hypot(Math.hypot(q[0], q[2] + 0.024) - R, q[1] - y + 0.3 * (q[2] + 0.024)) - r;
  const scarf = (p, T) => { const q = [Math.abs(p[0]), p[1], p[2]], e = p[0] > 0, y = p[1]; T -= L ? 0 : 0.004 * ss(0.016, 0.01, q[0]) * (q[2] > 0); return smin(Math.min(loop(q, 1.478, 0.074, 0.022), loop(q, 1.512, 0.069, 0.018)), Math.min(smax(T - 0.024, ell(p, [0.006, 1.425, 0.07], [0.042, 0.029, 0.07]), 0.02), smax(T - 0.011, smax(Math.abs(p[0] - (e ? 0.03 : -0.026) - (e ? 0.07 : -0.07) * (1.43 - y)) - 0.023, Math.max(Math.abs(y - (e ? 1.3 : 1.33)) - (e ? 0.13 : 0.1), 0.03 - p[2]), 0.008), 0.006)), 0.012); };
  const neck = (q) => cap(q, [0, 1.38, -0.02], [0, 1.48, -0.018], 0.046 - 0.006 * F);
  const pants = (p) => {
    const q = [Math.abs(p[0]), p[1], p[2]], y = q[1], k = ss(0.6, 0.48, y) * ss(0.36, 0.48, y);
    let l = cap(q, [0.09, 0.86, -0.005], [0.092, 0.48, 0.012], 0.088 + 0.004 * F, 0.064);
    l = smin(l, cap(q, [0.092, 0.48, 0.012], [0.095, 0.045, 0.004], 0.064, 0.06), 0.03);
    l -= fold(0.007 * ss(0.85, 0.6, y), p[0] * 13, y * 2.5, p[2] * 13) + fold(0.006 * k, p[0] * 4, y * 26, p[2] * 4) + fold(0.006 * ss(0.22, 0.06, y), p[0] * 5, y * 30, p[2] * 5) + fold(0.004 * ss(0.72, 0.8, y) * ss(0.92, 0.84, y) * ss(0, 0.04, q[2]), (y + q[0]) * 30, p[2] * 4, p[0] * 3);
    return smax(smax(smin(pelvis(q), l, 0.05), y - 1.005, 0.004), (SH ? 0.544 - 0.15 * q[0] : 0.05) - y, 0.004);
  };
  const shin = (q) => {
    let s = cap(q, [0.09, 0.85, 0], [0.093, 0.5, 0.014], 0.078 + 0.006 * F, 0.05);
    s = smin(s, sph(q, [0.093, 0.49, 0.018], 0.05), 0.03);
    s = smin(s, ell(q, [0.093, 0.49, 0.048], [0.028, 0.032, 0.018]), 0.02);
    s = smin(s, ell(q, [0.091, 0.36, -0.022], [0.05 - 0.004 * F, 0.125, 0.054 - 0.004 * F]), 0.05);
    s = smin(s, cap(q, [0.093, 0.47, 0.012], [0.095, 0.09, -0.004], 0.046 - 0.004 * F, 0.031), 0.04);
    return smin(s, sph(q, [0.095, 0.085, -0.004], 0.034), 0.02);
  };
  // in the foot's own frame (toes out by 7 degrees): the upper (heel, instep, toe box) above the sole's top, and the
  // sole, a slab with the outline of a foot
  const shoe = (q) => {
    const p = rotY(q, [0.1, 0, -0.01], -0.12), w = 1 - 0.1 * F, e2 = (cz, rx, rz) => (Math.hypot((p[0] - 0.1) / rx, (p[2] - cz) / rz) - 1) * Math.min(rx, rz);
    let s = ell(p, [0.1, 0.06, -0.035], [0.036 * w, 0.052, 0.042]);
    s = smin(s, ell(p, [0.1, 0.048, 0.045], [0.044 * w, 0.044, 0.085]), 0.03);
    s = smax(smin(s, ell(p, [0.1, 0.034, 0.142 - 0.01 * F], [0.047 * w, 0.03, 0.064]), 0.03), 0.018 - p[1], 0.005);
    return smin(s, smax(smin(e2(-0.035, 0.037 * w, 0.058), e2(0.115 - 0.01 * F, 0.05 * w, 0.098), 0.04), Math.abs(p[1] - 0.013) - 0.013, 0.006), 0.006);
  };
  const legs = (p, q) => { const s = shoe(q); return SH ? smin(Math.min(pants(p), shin(q)), s, 0.012) : Math.min(pants(p), s); };
  const f = (p) => { const q = [Math.abs(p[0]), p[1], p[2]], T = top(p), t = smin(T, neck(q), 0.016); return Math.min(__XMAS__ && F ? smin(t, scarf(p, T), 0.004) : t, legs(p, q)); };
  const rig = [];
  // each vertex: a leg's (below the waist, nearest the trousers, a bare leg or a shoe: following the thigh more the
  // lower it is, and bending at the knee) or the torso's; the shoe's sole. Top, neck, trousers and bare legs are one
  // (3), the fragment shader colouring it by where it is at rest, so every edge is sharp: the top above its hem, the
  // trousers below; skin inside the neck's radius (aU, negative) above the collar and, on shorts, below their hem
  // (aU: the hem's height, which slopes up to the inside leg)
  const paint = (p, n) => {
    const q = [Math.abs(p[0]), p[1], p[2]], y = p[1], T = top(p), K = neck(q), P = Math.min(pants(p), SH ? shin(q) : 1), H = shoe(q), dt = Math.min(T, K);
    const leg = y < 0.96 && Math.min(P, H) < dt + 0.002, s = H < P + 0.002 ? (y < 0.025 ? 11 : 8) : 3, nk = s === 3 && y > 1.38 && Math.hypot(q[0], q[2] + 0.014) < 0.09, sk = (nk && K < T - 0.002 && y > 1.44 - 0.25 * q[2]) || (SH && s === 3 && y < 0.54 - 0.15 * q[0]);
    rig.push(leg ? 2 + (p[0] < 0) : 0, leg ? ss(0.96, 0.78, y) : ss(0.98, 1.32, y), leg ? ss(0.86, 1.1, (0.91 - y) / 0.42) : 0, s + (__XMAS__ && F && s === 3) * 0.25, nk ? 0.006 * F - 0.052 : SH && s === 3 && y < 0.8 ? 0.54 - 0.15 * q[0] : 0);
    const a = sk ? 0.7 + 0.3 * ao(f, p, n) : 0.5 + 0.5 * ao(f, p, n);
    return [a, a, a];
  };
  return [f, [-0.25, -0.01, -0.2], [0.25, 1.545, 0.25], 0.016, paint, rig];
}

// The arms, hanging at the sides with the elbows a little bent and the palms to the thighs (a woman's slimmer, set
// in at the shoulder, the forearm angled out a little more): deltoid, upper arm with biceps and triceps, elbow,
// forearm tapering to an oval wrist, hand (palm, the fingers together and curled in a little, thumb in front; turned
// a little so the back of the hand shows from the front). The
// sleeve is the arm's own shape a little larger, so the arm never shows through it, joined to a looser tube: long
// (S 0: to a cuff at the wrist, creases at the elbow) or short (S 1: to a hem at mid upper arm, a fold or two). In
// the Christmas Edition the jacket's padded sleeves and gloves.
function arms(F, S) {
  const sx = SX(F), ex = 0.208 - 0.021 * F + AX, wx = 0.218 - 0.016 * F + AX, g = 1 - 0.13 * F;
  const arm = (q) => {
    let s = ell(q, [sx + 0.01, 1.372, -0.012], [0.046 * g, 0.068, 0.05 * g]);
    s = smin(s, cap(q, [sx + 0.004, 1.395, -0.015], [ex, 1.105, -0.035], 0.042 * g, 0.036 * g), 0.04);
    s = smin(s, ell(q, [sx + 0.013, 1.26, 0.002], [0.035 * g, 0.08, 0.036 * g]), 0.03);
    s = smin(s, ell(q, [sx + 0.013, 1.29, -0.045], [0.033 * g, 0.085, 0.03 * g]), 0.03);
    s = smin(s, cap(q, [ex, 1.105, -0.035], [wx, 0.87, 0.002], 0.037 * g, 0.022 * g), 0.03);
    s = smin(s, ell(q, [ex + 0.002, 1.035, -0.02], [0.038 * g, 0.075, 0.036 * g]), 0.035);
    s = smin(s, ell(q, [wx, 0.875, 0.004], [0.019 * g, 0.04, 0.027 * g]), 0.02);
    const h = rotY(q, [wx, 0, 0.004], 0.5);
    s = smin(s, rbox(h, [wx, 0.8, 0.012], [0.0135 * g, 0.046 * g, 0.041 * g], 0.012), 0.015);
    s = smin(s, rbox(rotZ(h, [wx, 0.755, 0], 0.25), [wx, 0.716, 0.015], [0.0105 * g, 0.042 * g, 0.037 * g], 0.01), 0.012);
    return smin(s, cap(h, [wx - 0.007, 0.83, 0.046 * g], [wx - 0.014, 0.776, 0.058 * g], 0.012 * g, 0.0095 * g), 0.01);
  };
  const sleeve = (q, a, o) => {
    const y = q[1], c = __XMAS__ ? (F ? 0.002 : -0.002) - 0.006 * S : 0;
    let v = smin(a - 0.006 - X / 2, cap(q, [sx + 0.006, 1.385, -0.014], [ex, 1.105, -0.035], (0.053 - 0.009 * S) * g + X + c, (0.047 - 0.002 * S) * g + X + c), 0.02);
    if (S && !__XMAS__) return smax(v - fold(0.004, q[0] * 16 + o, y * 6, q[2] * 16), 1.24 + 0.3 * (sx + 0.012 - q[0]) - y, 0.004);
    v = smin(v, cap(q, [ex, 1.105, -0.035], [wx, 0.875, 0.003], 0.047 * g + X + c, 0.033 * g + X * 0.6 + c / 2), 0.03);
    v -= fold(0.002, q[0] * 14 + o, y * 3, q[2] * 14) + fold(0.004 * ss(1.02, 1.08, y) * ss(1.2, 1.12, y) * ss(-0.04, 0, q[2]), q[0] * 5 + o, y * 28, q[2] * 5) + fold(0.004 * ss(0.97, 0.9, y), q[0] * 5 + o, y * 32, q[2] * 5) + (__XMAS__ && S ? 0.004 * ss(0.02, 0.014, Math.abs(y - 0.895)) : 0.003 * ss(0.89, 0.875, y));
    return smax(v, 0.862 - y, 0.004);
  };
  const f = (p) => { const q = [Math.abs(p[0]), p[1], p[2]], a = arm(q); return Math.min(a, sleeve(q, a, p[0] < 0 ? 5 : 0)); };
  const rig = [];
  // all sleeve cloth (the fragment shader showing skin below the hem, which slopes up to the inside, or the cuff,
  // 0.858); in the Christmas
  // Edition gloves below the cuff
  const paint = (p, n) => {
    const q = [Math.abs(p[0]), p[1], p[2]], y = p[1], a = arm(q), hm = S ? 1.236 + 0.3 * (sx + 0.012 - q[0]) : 0.858, s = __XMAS__ && sleeve(q, a, p[0] < 0 ? 5 : 0) > a + 0.002 ? 5 : 2;
    rig.push(4 + (p[0] < 0), ss(1.42, 1.3, y), ss(0.86, 1.12, (1.415 - y) / 0.31), s, __XMAS__ ? 0 : hm);
    const o = ao(f, p, n), k = !__XMAS__ && y < hm ? 0.7 + 0.3 * o : 0.5 + 0.5 * o;
    return [k, k, k];
  };
  return [f, [-0.3, 0.64, -0.12], [0.3, 1.48, 0.12], 0.011, paint, rig];
}

// The hairline's height every 0.2 rad round the head, from the back (-1.6) by the ear (0) to the front (1.6)
const HL = [1.565, 1.565, 1.567, 1.57, 1.575, 1.585, 1.615, 1.668, 1.678, 1.668, 1.632, 1.656, 1.7, 1.718, 1.725, 1.727, 1.727];
// The face, every 0.02 m from under the chin (1.52) to the forehead (1.72): half its width, and how far forward and
// back it reaches (a flattened oval in section, so the front of the face is broad and not round)
const HW = [0.02, 0.04, 0.053, 0.06, 0.066, 0.07, 0.069, 0.065, 0.062, 0.061, 0.058], HF = [0.035, 0.084, 0.088, 0.09, 0.09, 0.088, 0.086, 0.088, 0.09, 0.085, 0.075], HB = [-0.005, -0.012, -0.02, -0.025, -0.028, -0.03, -0.03, -0.03, -0.03, -0.03, -0.03];
// The head and neck (v39): the skull, the face lofted through the table above, cheekbones, the line of the jaw, the
// chin, a brow ridge, eye sockets with the eyeballs and upper and lower lids, the nose (bridge, tip, wings), lips,
// ears (rim, hollow and lobe), the neck. Everything drawn on it is the fragment shader's (eyes, brows, lips,
// nostrils, the skin's warmth, a man's beard shadow).
function head() {
  const f = (p) => {
    const q = [Math.abs(p[0]), p[1], p[2]], [x, y, z] = q, w = cr(HW, 1.52, 0.02, y), a = cr(HF, 1.52, 0.02, y), b = cr(HB, 1.52, 0.02, y), r = (a - b) / 2;
    // skull, the face, cheekbones, the line of the jaw, chin
    let d = ell(q, [0, 1.672, -0.012], [0.075, 0.088, 0.096]);
    d = smin(d, smax((Math.pow(Math.pow(x / w, 2.2) + Math.pow(Math.abs(z - a + r) / r, 2.2), 1 / 2.2) - 1) * Math.min(w, r), Math.max(1.522 - y, y - 1.712), 0.012), 0.02);
    d = smin(d, ell(q, [0.05, 1.622, 0.058], [0.018, 0.011, 0.02]), 0.02);
    d = smin(d, cap(q, [0.044, 1.572, 0.006], [0.02, 1.537, 0.06], 0.005), 0.01);
    d = smin(d, ell(q, [0, 1.542, 0.075], [0.017, 0.014, 0.014]), 0.012);
    // brow ridge; eye sockets, eyeballs, upper and lower lids
    d = smin(d, cap(q, [0, 1.673, 0.087], [0.044, 1.671, 0.074], 0.007), 0.015);
    d = smax(d, -sph(q, [0.032, 1.6485, 0.094], 0.0145), 0.006);
    d = Math.min(d, sph(q, [0.032, 1.646, 0.0705], 0.0125));
    d = smin(d, smax(ell(q, [0.032, 1.6498, 0.0728], [0.0146, 0.008, 0.0103]), 1.6472 - y, 0.002), 0.005);
    d = smin(d, smax(ell(q, [0.032, 1.6425, 0.0722], [0.014, 0.005, 0.0096]), y - 1.6432, 0.002), 0.005);
    // nose: bridge, tip, wings
    d = smin(d, cap(q, [0, 1.655, 0.088], [0, 1.614, 0.106], 0.0074, 0.0092), 0.01);
    d = smin(d, ell(q, [0, 1.611, 0.105], [0.0098, 0.0095, 0.0105]), 0.007);
    d = smin(d, ell(q, [0.0128, 1.6055, 0.0965], [0.0072, 0.0068, 0.009]), 0.009);
    // lips
    d = smin(d, ell(q, [0, 1.5835, 0.091], [0.021, 0.006, 0.0085]), 0.007);
    d = smin(d, ell(q, [0, 1.5735, 0.0885], [0.018, 0.0065, 0.009]), 0.007);
    // ears: the rim round a hollow, the lobe
    const e = rotX(q, [0.074, 1.636, -0.016], -0.25);
    d = smin(d, smin(smax(ell(e, [0.074, 1.636, -0.016], [0.0095, 0.03, 0.0185]), -ell(e, [0.0825, 1.632, -0.013], [0.005, 0.016, 0.0095]), 0.003), sph(q, [0.073, 1.611, -0.01], 0.0075), 0.006), 0.007);
    return smin(d, cap(q, [0, 1.36, -0.02], [0, 1.59, -0.03], 0.05), 0.025);
  };
  const rig = [];
  // all of it is face (9): the fragment shader draws the features on it; the vertex colour is only shade
  const paint = (p, n) => {
    rig.push(1, 0, 0, 9, 0);
    const a = 0.72 + 0.28 * ao(f, p, n);
    return [a, a, a];
  };
  return [f, [-0.1, 1.3, -0.125], [0.1, 1.775, 0.13], 0.006, paint, rig];
}

// The hairstyles, sculpted side by side 0.4 m apart (and moved back over the head once meshed): 1 short, 2 swept to
// one side over a longer fringe, 3 long to the shoulders, 4 a bun, 5 a wool flat cap over short hair (v40; men in
// the Christmas Edition), 6 tight curls, 7 a wool beret over long hair (v40; women in the Christmas Edition). Each is
// a shell over the head itself (v40), thinning at the hairline, which runs round the head like a real one (v41:
// across the forehead, down at the temples to the sideburns, just over the ear, down behind it to the nape; long hair
// comes down over the ears) and is a little uneven.
function hair() {
  const H = head()[0];
  // a shell t thick over the head itself, thinning to 6 mm at the hairline (l: how far below it); short hair keeps
  // off the ears
  const sc = (q, t, l) => H(q) - 0.006 - Math.max(0, t - 0.006) * ss(0, -0.012, l);
  const ear = (q) => -ell(q, [0.076, 1.636, -0.016], [0.03, 0.038, 0.027]);
  // the hairline, by the angle round the head (HL): across the forehead, down at the temples to the sideburns, over the
  // ear, down behind it to the nape; dn brings it down over the ears and at the back (long hair), rc lifts it at a
  // man's temples; a little uneven, like a real one
  const line = (q, dn, rc = 0) => { const a = Math.atan2(q[2] + 0.01, q[0]); return cr(HL, -1.6, 0.2, a) - dn * ss(0.35, 0.1, a) + rc * ss(0.65, 0.9, a) * ss(1.25, 1, a) + 0.0015 * noise3(q[0] * 90, q[1] * 20, q[2] * 90) - q[1]; };
  const cut = (q, t, dn, rc) => { const l = line(q, dn, rc); return smax(smax(sc(q, t, l), l, 0.004), dn ? -1 : ear(q), 0.004); };
  const long = (q, x) => smax(smax(ell(q, [0, 1.585, -0.035], [0.103 - 0.06 * ss(1.6, 1.44, q[1]) * ss(-0.02, -0.1, q[2]), 0.16, 0.098]) - 0.004 * noise3(x * 40, q[1] * 9, q[2] * 40), Math.min(0.071 - q[0], q[2] + 0.005), 0.015), 1.44 - q[1], 0.01);
  // a wool flat cap: a roomy crown, its top sloping down to the front, a short stiff brim
  const flat = (q) => smin(smax(smax(ell(q, [0, 1.715, -0.006], [0.088, 0.058, 0.112]), q[1] - 1.776 + 0.12 * (q[2] + 0.1), 0.012), 1.68 + 0.2 * q[2] - q[1], 0.004), smax(ell(q, [0, 1.699, 0.1], [0.07, 0.006, 0.04]), 0.075 - q[2], 0.004), 0.008);
  // a wool beret: a soft disc tipped to one side on a band round the head
  const beret = (q, x) => { const e = 1.7 + 0.12 * q[2]; return smin(ell(rotZ([x, q[1], q[2]], [0, 1.745, 0], 0.15), [0, 1.752, -0.012], [0.104, 0.028, 0.11]), smax(H(q) - 0.008, Math.max(e - q[1], q[1] - e - 0.035), 0.004), 0.02); };
  const ST = [
    (q) => cut(q, 0.009, 0, 0.012),
    (q, x) => { const l = line(q, 0); return smax(smax(sc(q, 0.016, l) - 0.004 * noise3(x * 50, q[1] * 20, q[2] * 50), l - 0.03 * ss(0.03, 0.08, q[2]) * ss(-0.02, 0.05, x), 0.008), ear(q), 0.004); },
    (q, x) => smin(cut(q, 0.017, 0.15), long(q, x), 0.03),
    (q) => smin(cut(q, 0.01, 0.01), sph(q, [0, 1.72, -0.118], 0.038), 0.015),
    (q) => Math.min(flat(q), cut(q, 0.009, 0, 0.012)),
    (q) => { const l = line(q, 0, 0.008); return smax(smax(sc(q, 0.016, l) - 0.005 * noise3(q[0] * 110, q[1] * 110, q[2] * 110), l, 0.008), ear(q), 0.004); },
    (q, x) => Math.min(beret(q, x), smax(long(q, x), q[1] - 1.7, 0.01)),
  ];
  const at = (x) => clamp(Math.round(x / 0.4), 0, NS - 1);
  const f = (p) => { const k = at(p[0]), x = p[0] - k * 0.4; return ST[k]([Math.abs(x), p[1], p[2]], x); };
  const rig = [];
  const paint = (p, n) => {
    const k = at(p[0]), x = p[0] - k * 0.4;
    const q = [Math.abs(x), p[1], p[2]], b = k === 4 ? flat(q) < ST[4](q, x) + 0.002 : k === 6 && beret(q, x) < ST[6](q, x) + 0.002;
    rig.push(1, k + 1, 0, b ? (k === 4 ? 7 : 5) : 1, 0);
    const a = (0.55 + 0.45 * ao(f, p, n)) * (b ? 1 : 0.85 + 0.15 * noise3(x * 30, p[1] * 90, p[2] * 30));
    return [a, a, a];
  };
  return [f, [-0.13, 1.42, -0.18], [NS * 0.4 - 0.27, 1.83, 0.14], 0.009, paint, rig];
}

// The meshes the sculpts fill when they are ready (empty until then; a near mesh not yet ready borrows the far one):
// per level of detail, the bodies (a man's then a woman's; in trousers then shorts), the arms (long then short
// sleeves; the Christmas Edition has one of each for a man and a woman, in the jacket), the head, the hairstyles
// (sharing the hair sculpt's vertices, each with its own triangles, so a person's hair costs only their style). The
// far set is sculpted coarser, for people far from the camera or in a car.
const NB = 4, NS = __XMAS__ ? 7 : 6, N = NB * 2 + 1 + NS, SPECS = [];
for (let F = 0; F < 2; F++) for (let L = 0; L < NB / 2; L++) SPECS.push(() => body(F, L));
for (let F = 0; F < 2; F++) for (let S = 0; S < NB / 2; S++) SPECS.push(() => arms(F, S));
SPECS.push(head, hair);
const GEO = Array.from({ length: N * 2 }, () => new BufferGeometry().setAttribute('position', new Float32BufferAttribute([], 3)));
const fill = (i, o, g, rig) => {
  const hr = i > NB * 2, n = g.vc, R = new Float32Array(n * 4), U = new Float32Array(n), A = {};
  for (let k = 0; k < n; k++) { for (let c = 0; c < 4; c++) R[k * 4 + c] = rig[k * 5 + c]; U[k] = rig[k * 5 + 4]; if (hr) g.pos[k * 3] -= (rig[k * 5 + 1] - 1) * 0.4; }
  A.position = new Float32BufferAttribute(g.pos, 3); A.normal = new Float32BufferAttribute(g.nor, 3); A.color = new Float32BufferAttribute(g.col, 3); A.aRig = new Float32BufferAttribute(R, 4); A.aU = new Float32BufferAttribute(U, 1);
  for (let k = i; k < (hr ? i + NS : i + 1); k++) {
    for (const a in A) GEO[k + o].setAttribute(a, A[a]);
    GEO[k + o].setIndex(hr ? g.idx.filter((_, t) => R[g.idx[t - (t % 3)] * 4 + 1] === k - i + 1) : g.idx);
  }
};
// the sculpting jobs (run with the Royals' in creatures.js: the far set first, so people appear soon; the sixth
// entry takes the finished mesh)
export const PEOPLE_JOBS = Object.fromEntries([...SPECS, ...SPECS].map((m, j) => {
  const far = j < SPECS.length, i = j % SPECS.length, s = m();
  return ['p' + j, [s[0], s[1], s[2], s[3] * (far ? (i < NB ? 2 : i < NB * 2 ? 1.8 : i === NB * 2 ? 2.6 : 1.7) : 1), s[4], (g) => fill(i, far ? N : 0, g, s[5])]];
}));

// The pose (both materials: the people and their shadows). Arms and legs bend at the elbow and knee, then swing from
// the shoulder and hip: in step (phase ph, stride sw: thighs about 24 degrees each way, the knee bending through the
// swing, arms swinging against the legs with the elbows bending as they come forward) or seated (si: thighs forward,
// shins down, forearms forward; v57, a stride below 0, cr: in a car, leaning back into the seat, feet out to the floor, the knees
// up in a low one, kn, hands on the thighs, or, dr, both on the steering yoke). The chest turns against the stride and the body bobs twice a step. A child's head is
// larger for its size; a heavier adult is broader in the belly and hips (more so in front), the arms and legs set out
// to match. Colour, roughness, how much it reflects and its texture follow what it is.
// (v61) A walk phase of 900: every joint by hand, BODY: left leg (hip forwards, hip out, knee, head up and down), left arm (shoulder, out, elbow, head
// sideways), right leg (.., .., .., bent at the waist), right arm. One person at a time (Bom, dragged off).
export const BODY = { value: [0, 0, 0, 0].map(() => new Vector4()) };
const VS = /* glsl */`uniform vec4 uBo[4]; attribute vec4 aRig, iP, iA, iB, iC, iD, iE; attribute float aU; varying vec3 vBase, vM, vO, vSk, vC, vD, vR;
mat3 rX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 rZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
vec3 pose(vec3 p, inout vec3 n) {
  float bo = step(900., iP.x), g = aRig.x, ph = iP.x * (1. - bo), sw = max(iP.y, 0.), cr = clamp(-iP.y, 0., 1.), dr = clamp(-iP.y - 1., 0., 1.), kn = cr * clamp(1.24 - 2. * (.91 * length(instanceMatrix[1].xyz) + instanceMatrix[3].y), 0., .35), si = iP.z, sd = mod(g, 2.) < .5 ? 1. : -1., lp = ph + (sd < 0. ? 3.1416 : 0.), tw = 1., s = aRig.w, b = iP.w < .5 ? iP.w : 0., W = iA.w;
  mat3 M; vec3 o; vec4 J = sd > 0. ? uBo[0] : uBo[2], A = sd > 0. ? uBo[1] : uBo[3];
  float ca = step(si, -.5); si = mix(si, -1. - si, ca); // (v51) sitting below -1: carrying something in both arms, and crouching by the rest
  vO = p; vR = vec3(aU, step(2.5, s) * step(s, 3.5) * (s - 2.), iC.w); vSk = iA.rgb; vC = iC.rgb; vD = g > .5 && g < 1.5 ? iB.rgb : iD.rgb;
  if (g < .5) { float k = b * smoothstep(.8, 1.08, p.y) * (1. - smoothstep(1.08, 1.42, p.y)); p.x = p.x * (1. + k) + sign(p.x) * b * .5 * max(abs(p.x) - .06, 0.) * smoothstep(1.1, 1.3, p.y); p.z = p.z * (1. + k) + k * max(p.z, 0.) * .8; }
  else if (g < 1.5) { p.xz *= 1. - W * (.03 + .035 * smoothstep(1.6, 1.52, p.y)); p = vec3(0., 1.5, 0.) + rX(.2 * cr) * (p - vec3(0., 1.5, 0.)) * (1. + .22 * step(.5, iP.w) * smoothstep(1.44, 1.53, p.y)); n = rX(.2 * cr) * n; }
  else if (g > 3.5) {
    vec3 h = vec3(-1.1 + .32 * cr - .9 * kn, -.5 + .4 * cr, 0.); // forearm, upper arm and wrist in a seat
    if (dr > 0.) { // both hands on the yoke, whatever the driver's size: elbow and shoulder reach for it, the wrist gives, the fingers close round the grip
      float q = length(instanceMatrix[1].xyz), X = ${(0.218 + AX).toFixed(3)} - .016 * W, t = .765 - p.y, r = .03 + sd * p.x + .25 * t - X, u = t / .034;
      vec2 D = vec2(.385, .375) / q - vec2(.01, 0.); D = vec2(.98 * D.x - .199 * D.y - .462, .199 * D.x + .98 * D.y - .083);
      float l = min(length(D), .52), A = atan(D.y, -D.x) - acos(clamp((l * l + .0255) / (.5814 * l), -1., 1.)), E = acos(clamp((.1435 - l * l) / .1413, -1., 1.));
      h = mix(h, vec3(E - 2.9156, -A - .069, A - E + 1.7346), dr);
      if (t > 0.) { p.xy = mix(p.xy, vec2(sd * (X - .03 + r * cos(u)), .765 - r * sin(u)), dr); u *= dr; float m = sd * n.x; n.xy = vec2(sd * (cos(u) * m + sin(u) * n.y), cos(u) * n.y - sin(u) * m); }
      o = vec3(0., .865, .003); M = rX(h.z); l = smoothstep(.885, .845, vO.y); p = mix(p, o + M * (p - o), l); n = mix(n, M * n, l);
      sw = dr * (X - .03 + b * .125 - .172 / q);
    }
    o = vec3(sd * (${(0.208 + AX).toFixed(3)} - .021 * W), 1.105, -.035); M = rX(mix(mix(-.12 - .32 * max(iP.y, 0.) * max(0., sin(lp)), h.x, si), -1.05, ca)); if (bo > .5) M = rX(A.z); p = mix(p, o + M * (p - o), aRig.z); n = mix(n, M * n, aRig.z);
    o = vec3(sd * (${(0.19 + AX).toFixed(3)} - .022 * W), 1.395, -.015); M = rX(mix(mix(-.3 * max(iP.y, 0.) * sin(lp), h.y, si), -.3, ca)); if (bo > .5) M = rZ(A.y) * rX(A.x); p = mix(p, o + M * (p - o), aRig.y); n = mix(n, M * n, aRig.y);
    if (dr > 0.) { p.x -= sd * sw * clamp((1.105 - vO.y) / .34, 0., 1.); sw = 0.; }
    p.x += sd * b * (.065 + .06 * smoothstep(1.4, 1.1, vO.y));
  } else {
    o = vec3(sd * .093, .49, .015); M = rX(mix(sw * (.05 + .85 * pow(max(0., cos(lp + .4)), 2.)), 1.55 + kn - cr * acos(clamp((1.286 * instanceMatrix[3].y - .265) / length(instanceMatrix[1].xyz) + 1.157, .3, 1.)), si)); if (bo > .5) M = rX(J.z); p = mix(p, o + M * (p - o), aRig.z); n = mix(n, M * n, aRig.z);
    o = vec3(sd * .09, .91, 0.); M = rX(mix(.42 * sw * sin(lp), -1.5 - kn, si)); if (bo > .5) M = rZ(J.y) * rX(J.x); p = mix(p, o + M * (p - o), aRig.y); n = mix(n, M * n, aRig.y);
    tw = 0.; p.x += sd * b * .06;
  }
  if (g < .5) tw = aRig.y;
  if (bo > .5 && g > .5 && g < 1.5) { float w = smoothstep(1.4, 1.54, vO.y), c = cos(uBo[1].w * w), e = sin(uBo[1].w * w); M = mat3(c, 0., -e, 0., 1., 0., e, 0., c) * rX(uBo[0].w * w); o = vec3(0., 1.46, -.02); p = o + M * (p - o); n = M * n; }
  if (g < 1.5 || g > 3.5) { M = rX(-.2 * cr + bo * uBo[2].w * (g < .5 ? smoothstep(.9, 1.2, vO.y) : 1.)); p = vec3(0., .91, 0.) + M * (p - vec3(0., .91, 0.)); n = M * n; }
  float a = -.08 * sw * sin(ph) * tw, c = cos(a), e = sin(a);
  M = mat3(c, 0., -e, 0., 1., 0., e, 0., c); p = M * p; n = M * n;
  p.y += .018 * sw * cos(2. * ph);
  vBase = s < .5 ? iA.rgb : s < 1.5 ? iB.rgb : s < 2.5 || (s < 3.5 && vO.y > ${__XMAS__ ? '.896' : '.961'} && (s < 3.1 || vO.y < 1.1)) ? iC.rgb : s < 3.5 && vO.y < 1.1 ? iD.rgb : s < 5.5 ? iE.rgb : s < 7.5 ? mix(iE.rgb, vec3(.12, .11, .1), .6) : s < 8.5 ? mix(vec3(.07, .045, .03), vec3(.8, .8, .78), iD.w) : s < 9.5 ? iA.rgb : mix(vec3(.05), vec3(.55, .52, .47), iD.w);
  vM = s < .5 ? vec3(.58, .35, 4.) : s < 1.5 ? vec3(.55, .35, 3.) : s < 2.5 ? vec3(${__XMAS__ ? '.9, .1, 5.' : '.92, .12, 1.'}) : s < 3.5 ? vec3(.9, .12, 2.) : s < 5.5 ? vec3(.95, .1, 1.) : s < 7.5 ? vec3(.9, .1, 5.) : s < 8.5 ? vec3(mix(.42, .7, iD.w), .6, 0.) : s < 9.5 ? vec3(.55, .35, 6. + W) : vec3(.8, .2, 0.);
  return p;
}`;
// Texture by kind (vM.z): 1 cotton and knit, 2 trouser twill, 3 hair (strands), 4 skin, 5 wool and nylon, 6 / 7 the
// face (a man's, a woman's); each fades out where it would be finer than a pixel. dress() does the rest per pixel, from
// where the fragment is at rest (vO): the body's cloth is the top above its hem (HEM, a little higher at the sides)
// and trousers below; skin below a hem (vR.x > 0) or inside the neck (vR.x < 0); stitching along hems, side and
// shoulder seams, the trousers' pockets and fly; knit ribs on a jumper's hem band and cuffs (vR.z 0: long sleeves);
// laces on shoes; the face (brows, eyes, lips, nostrils, warmth, a man's beard shadow). gS / gC: skin / cloth.
const FS = /* glsl */`varying vec3 vBase, vM, vO, vSk, vC, vD, vR;
float gS, gC;
float hs(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hs(i), hs(i + vec3(1., 0., 0.)), f.x), mix(hs(i + vec3(0., 1., 0.)), hs(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(hs(i + vec3(0., 0., 1.)), hs(i + vec3(1., 0., 1.)), f.x), mix(hs(i + vec3(0., 1., 1.)), hs(i + vec3(1., 1., 1.)), f.x), f.y), f.z); }
float fd(float k) { return clamp(2. - 2. * length(fwidth(vO)) * k, 0., 1.); }
float sm(float d) { return smoothstep(.0016, 0., abs(d)) * fd(90.); }
float pat(vec3 p, float k) {
  float m = (vn(p * 45.) - .5) * fd(15.) + (vn(p * 140.) - .5) * fd(45.);
  return k < .5 ? 1. : k < 1.5 ? 1. + .1 * m : k < 2.5 ? 1. + .12 * m + .07 * sin((p.y + (p.x + p.z) * .8) * 700.) * fd(220.) : k < 3.5 ? 1. + .35 * (vn(vec3(p.x * 400., p.y * 25., p.z * 400.)) - .5) * fd(130.) + .1 * m : k < 4.5 ? 1. + .06 * m : 1. + .08 * m;
}
vec3 dress(vec3 bc, inout vec3 mm) {
  float X = abs(vO.x), Y = vO.y, Z = vO.z, h = HEM + .3 * vO.x * vO.x, c = 0.;
  bool u = Y > h;
  if (vR.y > .5) {
    bc = u ? vC : vD; mm = u ? vec3(TOPM) : vec3(.9, .12, 2.);
    c = u ? sm(Y - h - .02) + sm(Z - .004) * step(.11, X) * step(Y, 1.31) + sm(Z + .015) * step(1.41, Y) * step(.06, X) : sm(Y - h + .03) + sm(Z - .004) * (step(.13, X) + step(X, .045) * step(Y, .8)) + step(.02, Z) * (sm(Y - .97 + 2. * (X - .11)) * step(.11, X) * step(.86, Y) + sm(X - .018) * step(.82, Y)) + step(Z, -.05) * step(.84, Y) * step(Y, .95) * (sm(X - .035) + sm(X - .125)) + sm(Y - .068) * step(Y, .1);
  }
  if (vR.x > 0. ? Y < vR.x : length(vec2(vO.x, Z + .02 - (Y - 1.38) * .02)) < -vR.x && Y > 1.44 - .25 * Z) { bc = vSk; mm = vec3(.58, .35, 4.); c = 0.; }
  else if (vR.x > 0.) c += sm(Y - vR.x - .018);
  if (vR.z < RIB && (vR.y > .5 ? u && Y < h + .045 : vR.x > .5 && Y < vR.x + .05)) bc *= .93 + .07 * sin((vO.x + Z) * 700.) * fd(220.);
#if XM
  if (vR.y > .5 && u && Z > .02) c += vR.z < .5 ? sm(vO.x) + sm(Y - .935) * step(abs(X - .09), .05) : sm(vO.x - .06) * step(Y, 1.24) + sm(X - .02 - (Y - 1.24) * .5) * step(1.24, Y) * step(.03, Z) + 3. * step(length(vec2(X - .045, (fract((Y - .95) / .1) - .5) * .1)), .007) * step(Y, 1.24) * step(.95, Y);
  bool k = vO.x > 0.;
  float r = length(vec2(X, Z + .02 - (Y - 1.38) * .02));
  if (vR.y > 1.1 && (Z > .03 && (length(vec2((vO.x - .006) / .042, (Y - 1.425) / .029)) < .97 || abs(vO.x - (k ? .03 : -.026) - (k ? .07 : -.07) * (1.43 - Y)) < .023 && abs(Y - (k ? 1.3 : 1.33)) < (k ? .13 : .1)) || Y > 1.456 - .3 * (Z + .024) && r > .047 && r < .1)) { bc = vBase; mm = vec3(.95, .1, 1.); c = 0.; }
#endif
  if (mm.z < .5 && Y < .12 && Y > .062 && Z > .02 && Z < .11 && abs(X - .1 - .12 * Z) < .013) bc *= .6 + .4 * step(.5, fract(Z * 90.));
  if (mm.z > 5.5) {
    float W = mm.z - 6., l = length(vec2(vO.x / .0215, (Y - 1.5785) / .0105)), b = (.0042 - .045 * (X - .011)) * (1. - .3 * W) - abs(Y - 1.6705 - .0035 * W - .004 * sin((X - .011) * 60.));
    vec2 e = vec2(X - .032, Y - 1.6462);
    float o = .0047 * (1. - e.x * e.x / .00025) - abs(e.y), r = .12 * smoothstep(.028, .005, length(vec2(X - .046, Y - 1.612))) + .1 * smoothstep(.016, .004, length(vec2(vO.x, Y - 1.612))) + .12 * smoothstep(.064, .074, X) * smoothstep(.04, .02, abs(Y - 1.636));
    mm = vec3(mix(.6, .45, max(smoothstep(1.65, 1.7, Y), step(.1, Z))), .35, 4.);
    bc *= vec3(1., 1. - r, 1. - 1.2 * r) * (1. - .1 * (1. - W) * smoothstep(1.603, 1.585, Y) * smoothstep(1.53, 1.55, Y) * step(0., Z) * step(1., l)) * (1. - .08 * smoothstep(.014, .006, length(vec2(e.x, e.y + .012))));
    if (l < 1. && Z > .08) { bc *= mix(vec3(.9, .66, .62), vec3(.8, .4, .43), W) * (1. - .7 * smoothstep(.0011, 0., abs(Y - 1.5785 - 1.5 * vO.x * vO.x))); mm = vec3(.4, .5, 4.); }
    if (length(vec2((X - .0068) / .0035, (Y - 1.6025) / .0018)) < 1. && Z > .09) bc *= .25;
    if (X > .011 && X < .052 && b > 0. && Z > .06) bc = mix(bc, vD, .85 * smoothstep(0., .0012, b));
    if (o > 0. && Z > .07) { float k = length(e); bc = k < .0026 ? vec3(.01) : k < .006 ? vec3(.07, .045, .03) * (1. - .5 * smoothstep(.0045, .006, k)) : vec3(.62, .58, .55) * (1. - .25 * smoothstep(.008, .016, abs(e.x))); if (length(vec2(vO.x - sign(vO.x) * .032 + .0014, e.y - .0016)) < .0008) bc = vec3(1.); mm = vec3(.12, 1., 0.); }
    else if (e.y > 0. && o > -.0016 && Z > .07) bc *= .35;
  }
  gS = step(3.5, mm.z) * step(mm.z, 4.5); gC = step(.5, mm.z) * step(mm.z, 2.5) + step(4.5, mm.z) * step(mm.z, 5.5);
  return bc * (1. - .3 * min(c, 1.));
}`.replace('HEM', __XMAS__ ? '(vR.z > .5 ? .796 : .836)' : '.961').replace('TOPM', __XMAS__ ? '.9,.1,5.' : '.92,.12,1.').replace('RIB', __XMAS__ ? '-1.' : '.5').replace('XM', __XMAS__ ? '1' : '0');

// Light on people: skin lets light into its shadow side, warm (a soft, reddish edge instead of a hard one), and cloth
// catches a little sheen at grazing angles (gS skin, gC cloth, set per pixel).
const LT = /* glsl */`
void RE_Ppl(const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 c, const in PhysicalMaterial m, inout ReflectedLight r) {
  RE_Direct_Physical(l, p, n, v, c, m, r);
  float d = dot(n, l.direction);
  r.directDiffuse += l.color * BRDF_Lambert(m.diffuseColor) * (gS * (max(0., (d + .5) / 1.5) - max(0., d)) * vec3(1., .42, .27) + gC * .35 * pow(1. - saturate(dot(n, v)), 3.) * saturate(d + .3));
}
#undef RE_Direct
#define RE_Direct RE_Ppl`;

// The residents' drawing: bodies, arms, heads, hairstyles (two levels of detail), each instanced with six fours a
// person: iP (walk phase, stride, sitting, child (1) or an adult's build), iA (skin), iB (hair), iC (top), iD
// (trousers, white trainers), iE (hat, scarf and gloves).
export class People {
  constructor(R) {
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 }), d = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uBo = BODY;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VS).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; vec3 pP = pose(position, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = pP;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FS).replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LT).replace('#include <color_fragment>', '#include <color_fragment>\nvec3 mm = vM; diffuseColor.rgb *= dress(vBase, mm) * pat(vO, mm.z);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mm.x;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= mm.y; reflectedLight.indirectSpecular *= mm.y;');
    };
    m.customProgramCacheKey = () => 'ppl';
    d.onBeforeCompile = (sh) => { sh.uniforms.uBo = BODY; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VS).replace('#include <begin_vertex>', 'vec3 nn = normal; vec3 transformed = pose(position, nn);'); };
    d.customProgramCacheKey = () => 'pplD';
    this.parts = GEO.map((g) => {
      const I = new Inst(g, m, 90, R.surface, { shadow: true, receive: true });
      I.at = ['iP', 'iA', 'iB', 'iC', 'iD', 'iE'].map((k) => { const b = new InstancedBufferAttribute(new Float32Array(360), 4).setUsage(DynamicDrawUsage); g.setAttribute(k, b); return b; });
      I.mesh.customDepthMaterial = d;
      return I;
    });
  }
  // One person (see person) at (x, y, z) facing yaw: walk phase ph, stride sw (0 standing .. 1), sitting si (v51: -1
  // carrying something in both arms, below that crouching as well, by how much more); the far
  // meshes for anyone seated (seen through car glass) or under about 120 pixels tall on the screen (cam: the camera,
  // set each frame), and for a near mesh still being sculpted.
  put(f, x, y, z, yaw, ph, sw, si, at) { // (v61) at: the whole place as a matrix
    const c = this.cam, far = si > 0.5 || (c && (f[4] * c.k) / Math.hypot(c.position.x - x, c.position.y - y - 1, c.position.z - z) < 68);
    for (const k of which(f)) {
      const I = this.parts[k + (far || !GEO[k].index ? N : 0)], i = I.push(x, y, z, yaw, f[4]);
      if (i < 0) continue; if (at) I.mesh.setMatrixAt(i, at);
      looks(f, ph, sw, si).forEach((v, j) => { I.at[j].array.set(v, i * 4); I.at[j].needsUpdate = true; });
    }
  }
}
// the meshes a person is made of, and the six fours of each
const which = (f) => [f[5] * (NB / 2) + f[8], NB + f[5] * (NB / 2) + f[7], NB * 2, NB * 2 + f[6]].slice(0, f[6] ? 4 : 3);
const looks = (f, ph, sw, si) => [[ph, sw, si, f[12] || f[13] || 0], [...f[0], f[5]], f[1], [...f[2], f[7]], [...f[3], f[11]], f[10]];

// (v60, ending.js) One person as a figure of light, on a group of its own: scan lines, a bright band going through, a rim, the
// face and the folds of the clothes from dress(). U: colour, strength (0 .. 1) and how broken the picture is (glitch 0 .. 1:
// slices of it jump sideways and drop out). pose(phase, stride, sitting) as in put().
export function holo(f) {
  const g = new Group(), U = (g.U = { uT: UT.time, uC: { value: new Color() }, uK: { value: 0 }, uG: { value: 0 }, uBo: BODY });
  const mat = new ShaderMaterial({ uniforms: U, transparent: true, blending: AdditiveBlending, vertexShader: `${VS}
varying vec3 vN, vW; uniform float uT, uG;
void main() { vec3 n = normal, p = pose(position, n); mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(p, 1.);
  float a = floor(p.y * 26.), b = floor(uT * 16.), h = fract(sin(a * 12.9 + b * 78.2) * 43758.5);
  w.x += uG * step(.62, h) * (fract(h * 91.) - .5) * .34; vW = vec3(w.x, p.y, w.z); vN = mat3(m) * n; gl_Position = projectionMatrix * viewMatrix * w; vW.y = w.y; }`,
  fragmentShader: `${FS}
varying vec3 vN, vW; uniform float uT, uK, uG; uniform vec3 uC;
void main() { vec3 mm = vM, c = dress(vBase, mm), V = normalize(cameraPosition - vW), M = normalize(vN + 1e-5); float l = dot(c, vec3(.4, .45, .15)) * (.16 + 1.25 * pow(max(0., dot(M, normalize(V + vec3(V.z, 1.1, -V.x) * .8))), 1.5)), r = pow(clamp(1. - abs(dot(M, V)), 0., 1.), 2.),
  s = .66 + .34 * sin(vO.y * 330. - uT * 11.), b = 1. + .8 * smoothstep(.04, 0., abs(fract(vO.y * .45 - uT * .22) - .5)), n = 1. - uG * step(.55, hs(vec3(floor(vO.y * 70.), floor(uT * 22.), 1.)));
  gl_FragColor = vec4(uC * (.04 + 1.5 * l + .5 * r) * s * b * n * uK, 1.); }` });
  const parts = which(f).map((k) => {
    const G = GEO[GEO[k].index ? k : k + N], q = new BufferGeometry().setIndex(G.index), I = new InstancedMesh(q, mat, 1);
    for (const a of ['position', 'normal', 'aRig', 'aU']) q.setAttribute(a, G.attributes[a]);
    I.at = looks(f, 0, 0, 0).map((v, j) => { const b = new InstancedBufferAttribute(new Float32Array(4), 4); b.array.set(v); q.setAttribute(['iP', 'iA', 'iB', 'iC', 'iD', 'iE'][j], b); return b; });
    I.setMatrixAt(0, new Matrix4().makeScale(f[4], f[4], f[4])); I.frustumCulled = false; g.add(I); return I;
  });
  g.pose = (...v) => { for (const I of parts) { I.at[0].array.set(v); I.at[0].needsUpdate = true; } };
  return g;
}

// What people wear and look like: natural skin tones and hair colours, everyday clothes in muted colours (in the
// Christmas Edition padded jackets, with a hat, scarf and gloves in a bright knit colour).
const SKIN = [0xe9b996, 0xdba57f, 0xc48c63, 0x9c6642, 0x774a2d, 0x52321f];
const HAIR = [0x16110d, 0x2e1d12, 0x5a3820, 0x24180f, 0xa88a58, 0x8c8a88, 0x6e3218];
const TOP = __XMAS__ ? [0x1f2a3d, 0x2b2b2e, 0x3b4f63, 0x6e1f2a, 0x2f4a36, 0x161618, 0xa3262a, 0x5c6066, 0x7a5a3a, 0x4f5133, 0x9a7b55] : [0x2c3e5c, 0x7b2b2f, 0x55613e, 0xc9a54a, 0x8e9196, 0xe9e6df, 0x2a2b2e, 0x4f7396, 0x7a6f9b, 0x3d6b5a, 0x9fb6cc, 0xa6475a];
const BOT = [0x2d3a52, 0x4a5d7e, 0x8b7d5e, 0x2a2b2f, 0x1c1c1f, 0x6d6f73, 0x5b4636];
const ACC = [0xb8282e, 0xe8e0d0, 0x2e5a3a, 0x7d8088, 0x24324e, 0xc8962e, 0x6a2a4a];
const pk = (a, r) => a[Math.floor(r * a.length)];
// [skin, hair, top, trousers (colours linear, as [r, g, b]), size, woman, hairstyle (0 none), short sleeves, shorts,
// -, hat colour, white trainers, child, build (-0.07 slim .. 0.17 heavy)]; children are about two thirds the size
export function person(r, kid) {
  const w = r() < 0.5 ? 1 : 0, hc = pk(HAIR, r());
  let st = w ? pk([3, 3, 4, 2], r()) : kid ? pk([1, 2, 6], r()) : hc === 0x8c8a88 && r() < 0.5 ? 0 : pk([1, 1, 2, 6], r());
  if (__XMAS__ && r() < 0.45) st = w ? 7 : 5;
  const j = r() < (__XMAS__ ? 0.4 + 0.25 * w : 0.5) ? 1 : 0;
  return [lin(pk(SKIN, r())), lin(hc), lin(pk(TOP, r())), lin(pk(BOT, r())), kid ? 0.64 + r() * 0.1 : 0.94 + r() * 0.12 - 0.05 * w, w, st,
    j, __XMAS__ ? j : r() < (kid ? 0.45 : 0.2) ? 1 : 0, 0, lin(pk(ACC, r())), r() < 0.25 ? 1 : 0, kid, (r() - 0.3) * 0.25];
}
// (v60) A man and his wife: Bom Tuinn's household, and Theo Novac's (doc: grey hair, a pale coat like the one he wore in the lab, no hat)
export function couple(r, doc, she) { // (v62) she: Mrs. Alvarez first, grey, in a red coat
  let m, w; do m = person(r, 0); while (m[5]); do w = person(r, 0); while (!w[5]);
  if (doc) { m[1] = lin(0xb9b5ae); m[2] = lin(0xe2dfd6); m[3] = lin(0x2a2b2f); m[4] = 0.98; m[6] = 1; m[7] = m[8] = 0; m[13] = 0.02; }
  if (she) { w[1] = lin(0xa9a6a0); w[2] = lin(0x7c2430); w[4] = 0.95; w[6] = 3; w[7] = w[8] = 1; w[13] = 0.06; return [w, m]; }
  return [m, w];
}
