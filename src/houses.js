// Procedural house templates in the concept-art style: lap siding with white trim, double-hung windows
// with casings, sills and muntins, louvred shutters, panelled doors with lanterns, porches with turned
// columns and railings, roofs with fascia, gutters, rake boards, dormers and brick chimneys.
// Each template is built once (local frame: front faces +z, 12 x 10 m footprint) and shared by every
// house that uses it; colours come from per-house tints (1 = siding, 2 = shutters/door, 3 = roof).
import { Mesh, PlaneGeometry, MeshStandardMaterial } from 'three';
import { GB } from './geo.js';
import { worldMat, addSeeThrough, cutGlowMat, T, U } from './gfx.js';

export const SIDING = [0xf1f0ea, 0xe8cd84, 0xa6bdd1, 0xbad0a6, 0xe4c2a3, 0xd7d2c4];
export const ACCENT = [0x22324a, 0x2d4936, 0x7a2b33, 0x2a2a2f, 0x3b576b, 0x5b3d2a];
export const ROOFC = [0x50555d, 0x5c4c42, 0x40464f, 0x52574d];
const TRIM = 0xf4f2ec;
const W = 12, D = 10, BASE = 0.45, WALL = 5.6, TOP = BASE + WALL;
// the hall behind the front door: its left edge (the hinge side), top, depth and back wall
const DL = -3.15, DT = BASE + 2.34, HD = 1.35, HZ = D / 2 - HD;
const P = Math.PI;
const TR = { m: T.trim };

function face(f) {
  if (f === 'F') return (u, v, n) => ({ x: u, y: v, z: D / 2 + n, ry: 0 });
  if (f === 'B') return (u, v, n) => ({ x: -u, y: v, z: -D / 2 - n, ry: P });
  if (f === 'R') return (u, v, n) => ({ x: W / 2 + n, y: v, z: -u, ry: P / 2 });
  return (u, v, n) => ({ x: -W / 2 - n, y: v, z: u, ry: -P / 2 });
}
function part(gb, fc, w, h, d, r, col, u, v, n, o = {}) {
  const p = fc(u, v, n);
  const opts = { ...o, x: p.x, y: p.y, z: p.z, ry: p.ry, order: 'YXZ' };
  if (r > 0) gb.rbox(w, h, d, r, col, opts); else gb.box(w, h, d, col, opts);
}
function glass(gl, fc, w, h, u, v, n, k) {
  const p = fc(u, v, n);
  gl.add(new PlaneGeometry(w, h), (Math.round(k * 255) << 16) | (Math.round(k * 255) << 8) | Math.round(k * 255), { x: p.x, y: p.y, z: p.z, ry: p.ry });
  // red keeps the pane's night brightness; green / blue carry the pane's own uv for the room behind it
  const c = gl.col, i = c.length - 12;
  [0, 1, 1, 1, 0, 0, 1, 0].forEach((x, j) => { c[i + (j >> 1) * 3 + 1 + (j & 1)] = x; });
}
function beam(gb, a, b, w, h, col, o = {}) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz);
  gb.rbox(w, h, L, Math.min(w, h) * 0.3, col, { ...o, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, ry: Math.atan2(dx, dz), rx: -Math.asin(dy / L), order: 'YXZ' });
}
let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// ------------------------------------------------------------------ elements
function windowAt(b, gl, fc, u, v, w, h, o = {}) {
  part(b, fc, 0.12, h + 0.16, 0.075, 0.012, TRIM, u - w / 2 - 0.06, v, 0.0375, TR);
  part(b, fc, 0.12, h + 0.16, 0.075, 0.012, TRIM, u + w / 2 + 0.06, v, 0.0375, TR);
  part(b, fc, w + 0.42, 0.16, 0.09, 0.015, TRIM, u, v + h / 2 + 0.16, 0.045, TR);
  part(b, fc, w + 0.52, 0.05, 0.13, 0.015, TRIM, u, v + h / 2 + 0.265, 0.065, TR);
  part(b, fc, w + 0.36, 0.055, 0.16, 0.018, TRIM, u, v - h / 2 - 0.06, 0.08, TR);
  part(b, fc, w + 0.14, 0.1, 0.04, 0.01, TRIM, u, v - h / 2 - 0.14, 0.02, TR);
  part(b, fc, w, 0.06, 0.04, 0, TRIM, u, v + h / 2 - 0.03, 0.03, TR);
  part(b, fc, w, 0.07, 0.04, 0, TRIM, u, v - h / 2 + 0.035, 0.03, TR);
  part(b, fc, 0.05, h, 0.04, 0, TRIM, u - w / 2 + 0.025, v, 0.03, TR);
  part(b, fc, 0.05, h, 0.04, 0, TRIM, u + w / 2 - 0.025, v, 0.03, TR);
  const dh = o.dh !== false, cols = o.cols ?? 3, rows = o.rows ?? 2;
  if (dh) part(b, fc, w, 0.055, 0.05, 0, TRIM, u, v, 0.035, TR);
  for (let i = 1; i < cols; i++) part(b, fc, 0.022, h, 0.025, 0, TRIM, u - w / 2 + (w * i) / cols, v, 0.032, TR);
  if (dh) for (let j = 1; j < rows; j++) { const dv = (h / 2) * (j / rows); part(b, fc, w, 0.022, 0.025, 0, TRIM, u, v + dv, 0.032, TR); part(b, fc, w, 0.022, 0.025, 0, TRIM, u, v - dv, 0.032, TR); }
  else for (let j = 1; j < rows; j++) part(b, fc, w, 0.022, 0.025, 0, TRIM, u, v - h / 2 + (h * j) / rows, 0.032, TR);
  glass(gl, fc, w - 0.04, h - 0.04, u, v, 0.012, o.k ?? 0.45 + rnd() * 0.55);
  if (o.sh) for (const s of [-1, 1]) {
    const su = u + s * (w / 2 + 0.4);
    part(b, fc, 0.46, h + 0.2, 0.035, 0.008, 0xffffff, su, v, 0.03, { m: T.gloss, t: 2 });
    part(b, fc, 0.4, 0.05, 0.03, 0, 0xffffff, su, v, 0.05, { m: T.gloss, t: 2 });
    const n = 11;
    for (let k = 0; k < n; k++) {
      const vv = v - (h + 0.1) / 2 + 0.07 + (k + 0.5) * ((h - 0.05) / n) + (k >= n / 2 ? 0.03 : 0);
      part(b, fc, 0.38, 0.085, 0.012, 0, 0xffffff, su, vv, 0.05, { m: T.gloss, t: 2, rx: -0.55 });
    }
  }
  if (o.box) {
    part(b, fc, w + 0.24, 0.22, 0.26, 0.02, 0xffffff, u, v - h / 2 - 0.34, 0.15, { m: T.wood });
    b.flowerBoxes = (b.flowerBoxes || []); b.flowerBoxes.push({ ...fc(u, v - h / 2 - 0.2, 0.15), w: w + 0.1 });
  }
}

function lantern(b, lg, fc, u, v) {
  const dk = 0x1b1d21;
  part(b, fc, 0.11, 0.26, 0.03, 0.01, dk, u, v - 0.02, 0.015, { m: T.gloss });
  part(b, fc, 0.18, 0.05, 0.18, 0.012, dk, u, v + 0.15, 0.11, { m: T.gloss });
  part(b, fc, 0.15, 0.04, 0.15, 0.01, dk, u, v - 0.14, 0.11, { m: T.gloss });
  for (const du of [-0.065, 0.065]) for (const dn of [0.045, 0.175]) part(b, fc, 0.018, 0.26, 0.018, 0, dk, u + du, v, dn, { m: T.gloss });
  const p = fc(u, v + 0.21, 0.11);
  b.cone(0.13, 0.09, dk, { x: p.x, y: p.y, z: p.z, ry: p.ry + P / 4, m: T.gloss }, 4);
  const q = fc(u, v, 0.11);
  lg.box(0.12, 0.24, 0.12, 0xffd5a0, { x: q.x, y: q.y, z: q.z, ry: q.ry });
}

function doorAt(b, gl, lg, fc, u, y0) {
  part(b, fc, 0.16, 2.44, 0.08, 0.015, TRIM, u - 0.63, y0 + 1.22, 0.04, TR);
  part(b, fc, 0.16, 2.44, 0.08, 0.015, TRIM, u + 0.63, y0 + 1.22, 0.04, TR);
  part(b, fc, 1.62, 0.22, 0.1, 0.02, TRIM, u, y0 + 2.52, 0.05, TR);
  part(b, fc, 1.76, 0.06, 0.15, 0.02, TRIM, u, y0 + 2.66, 0.075, TR);
  // the leaf itself is drawn per house (doorLeaf) so it can swing open into the hall behind it
  part(b, fc, 1.26, 0.04, 0.24, 0.01, 0xb9b2a6, u, y0 + 0.02, 0.12, { m: T.concrete });
  for (const s of [-1, 1]) lantern(b, lg, fc, u + s * 0.98, y0 + 1.8);
  // stoop: two steps down from the door to the porch floor
  part(b, fc, 1.7, 0.18, 0.36, 0.02, 0xffffff, u, y0 - 0.09, 0.18, { m: T.brick });
  part(b, fc, 1.9, 0.18, 0.34, 0.02, 0xffffff, u, y0 - 0.27, 0.53, { m: T.brick });
}

// A front door leaf (v22), hinged at the origin on its left edge, 5 cm proud of the wall; tinted per house. (v58: steel, with
// ribs, bolts, a viewing slit and a bar for a handle; the wreath still hangs on it)
export function doorLeaf() {
  const b = new GB(), y0 = BASE, g = { m: T.metal };
  b.rbox(1.1, 2.34, 0.055, 0.012, 0xffffff, { x: 0.55, y: y0 + 1.17, z: 0.0275, ...g });
  for (const v of [0.14, 0.76, 1.24, 2.22]) b.rbox(1.02, 0.11, 0.035, 0.012, 0xffffff, { x: 0.55, y: y0 + v, z: 0.066, ...g });
  for (const u of [0.09, 1.01]) b.rbox(0.1, 2.2, 0.03, 0.012, 0xffffff, { x: u, y: y0 + 1.17, z: 0.062, ...g });
  for (const v of [0.14, 0.76, 1.24, 2.22]) for (const u of [0.14, 0.42, 0.68, 0.96]) b.sphere(0.017, 0xb8bec4, { x: u, y: y0 + v, z: 0.084, sz: 0.6, ...g }, 8, 5);
  b.rbox(0.56, 0.16, 0.04, 0.014, 0xffffff, { x: 0.55, y: y0 + 1.98, z: 0.06, ...g }).box(0.46, 0.06, 0.02, 0x0e1216, { x: 0.55, y: y0 + 1.98, z: 0.074, m: T.gloss })
    .cyl(0.018, 0.018, 0.46, 0xd6dbe0, { x: 0.93, y: y0 + 1.0, z: 0.15, ...g }, 10).cyl(0.012, 0.012, 0.1, 0x8a9097, { x: 0.93, y: y0 + 0.82, z: 0.1, rx: P / 2, ...g }, 8).cyl(0.012, 0.012, 0.1, 0x8a9097, { x: 0.93, y: y0 + 1.18, z: 0.1, rx: P / 2, ...g }, 8);
  return b.build();
}
// (v58) The steel round the ground floor, which stands 0.3 m off the walls once it has come up out of the ground
// (game.js updateSteel): courses that lean back like scales, posts between the plates, a lip over the top that closes
// the gap to the wall. The windows' light comes out of the slits between the courses, brightest in front of a window
// (it follows the house's power, like the lanterns). Open at the front door; by the node's corner (the south-east
// one: f is the way the house faces) it lies flat on the wall, so that the rats can still climb up to the node. It ends
// below the node and the Christmas lights. [steel, light]
function armour(tpl, f) {
  const b = new GB(), l = new GB(), M = { m: T.metal }, G = { m: T.gloss }, side = [-2.3, 2.3];
  const wall = (k, u0, u1, wins, dry) => {
    const fc = face(k), n = Math.max(1, Math.round((u1 - u0) / 2.1)), w = (u1 - u0) / n;
    for (let i = 0; i < n; i++) {
      const u = u0 + (i + 0.5) * w;
      for (const [v, h] of [[0.54, 1.2], [1.45, 0.34], [1.93, 0.34], [2.4, 0.32]]) part(b, fc, w - 0.06, h, 0.05, 0, 0x99a2ab, u, v, 0.3, { ...G, rx: -0.13 });
      part(b, fc, w - 0.44, 0.78, 0.05, 0.02, 0x868f98, u, 0.56, 0.325, { ...G, rx: -0.13 });
    }
    for (let i = 0; i <= n; i++) part(b, fc, 0.13, 2.6, 0.16, 0.03, 0x59616a, u0 + i * w, 1.3, 0.3, M);
    const v0 = b.vc; part(b, fc, u1 - u0 + 0.13, 0.05, 0.46, 0.015, 0x6d757e, (u0 + u1) / 2, 2.65, 0.2, { ...M, rx: 0.36 }); if (dry) b.dry(v0);
    for (let u = u0 + 0.15; u < u1; u += 0.3) {
      const d = Math.min(...wins.map((x) => Math.max(0, Math.abs(u - x) - 0.6))), c = Math.round(255 * Math.exp(-d * d * 5));
      if (c > 12) for (const v of [1.205, 1.69, 2.165]) { const p = fc(u, v, 0.285); l.add(new PlaneGeometry(0.3, 0.16), (c << 16) | ((c * 0.56) << 8) | (c * 0.2), { x: p.x, y: p.y, z: p.z, ry: p.ry, rx: -0.5, order: 'YXZ' }); }
    }
  };
  const flat = (k) => { const fc = face(k); part(b, fc, 1.5, 2, 0.05, 0.02, 0x99a2ab, -4.25, 1, 0.06, G); for (const v of [0.3, 0.8, 1.3, 1.8]) part(b, fc, 1.4, 0.07, 0.06, 0.02, 0x59616a, -4.25, v, 0.09, M); };
  const own = [[-4.75, 0, 2.55, 4.65], [-4.8, 0], [-4.65, -0.75]][tpl], s = f > 0;
  wall('F', -6.3, -3.8, own, tpl !== 1); wall('F', -1.4, s ? 6 : 6.3, own, !tpl); wall('B', -6.3, s ? 6.3 : 6, [-4.1, -1.35, 1.35, 4.1]);
  wall('R', s ? -3.5 : -5.3, 5.3, side); wall('L', s ? -5.3 : -3.5, 5.3, side); flat(s ? 'R' : 'L');
  return [b.build(), l.build()];
}

// Christmas edition (v27): a wreath for the front door, in the leaf's frame, drawn as its own instance (the leaf is
// tinted with the house colour, the wreath keeps its own): fir ring, red berries, a red bow.
export function wreathLeaf() {
  const b = new GB(), y = BASE + 1.62;
  b.torus(0.21, 0.06, 0x1d4f27, { x: 0.55, y, z: 0.12, m: T.plain }, 8, 22).torus(0.23, 0.03, 0x2c6b35, { x: 0.55, y, z: 0.1, m: T.plain }, 6, 22);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.3; b.sphere(0.024, 0xc21a1a, { x: 0.55 + Math.cos(a) * 0.21, y: y + Math.sin(a) * 0.21, z: 0.17, m: T.gloss }, 6, 5); }
  for (const s of [-1, 1]) b.rbox(0.13, 0.08, 0.035, 0.015, 0xb3151b, { x: 0.55 + s * 0.065, y: y - 0.2, z: 0.18, rz: s * 0.45, m: T.gloss }).rbox(0.04, 0.16, 0.025, 0.01, 0xb3151b, { x: 0.55 + s * 0.035, y: y - 0.3, z: 0.18, rz: s * 0.25, m: T.gloss });
  b.sphere(0.03, 0xb3151b, { x: 0.55, y: y - 0.2, z: 0.19, m: T.gloss }, 8, 6);
  return b.build();
}

let posts; // (v56) what stands out from a house at Purr's height, in the house's frame: x, z, how near his middle comes, below 0 a tall one (scenery.js ROUND)
let rails; // (v71) and its porch's railings: [the middle of one, how far out, half its length]
function column(b, x, z, y0, H) {
  posts.push(x, z, -0.5);
  b.rbox(0.32, 0.24, 0.32, 0.02, TRIM, { x, y: y0 + 0.12, z, m: T.trim });
  b.lathe([[0, 0], [0.135, 0], [0.135, 0.05], [0.115, 0.1], [0.108, 0.2], [0.096, H - 0.52], [0.115, H - 0.44], [0.13, H - 0.4], [0.12, H - 0.36], [0, H - 0.36]], TRIM, { x, y: y0 + 0.24, z, m: T.trim }, 18);
  b.rbox(0.34, 0.12, 0.34, 0.02, TRIM, { x, y: y0 + H - 0.06, z, m: T.trim });
}
function railing(b, x0, x1, z, y0) {
  const L = x1 - x0, cx = (x0 + x1) / 2;
  rails.push([cx, z, L / 2]); if (L < 1) for (let x = x0; x < x1; x += 0.2) posts.push(x, z, 0.485); // (the short piece beside the way in counts as posts too: he finds his way round it by himself)
  b.rbox(L, 0.065, 0.11, 0.02, TRIM, { x: cx, y: y0 + 0.88, z, m: T.trim });
  b.rbox(L, 0.05, 0.07, 0.015, TRIM, { x: cx, y: y0 + 0.14, z, m: T.trim });
  for (let x = x0 + 0.1; x < x1 - 0.05; x += 0.13) b.box(0.038, 0.7, 0.038, TRIM, { x, y: y0 + 0.5, z, m: T.trim });
}

// Gable roof, ridge along local x, built into `b` after a y-rotation + offset.
function gableRoof(b, len, halfD, yPlate, rise, e, rake, tf = {}) {
  const t = new GB();
  const ang = Math.atan2(rise, halfD), tn = Math.tan(ang), th = 0.16;
  const run = halfD + e, sl = run / Math.cos(ang), L = len + 2 * rake, yEave = yPlate - e * tn;
  for (const s of [1, -1]) {
    const mz = (s * run) / 2, my = yPlate + rise - (run / 2) * tn, ny = Math.cos(ang), nz = s * Math.sin(ang);
    t.rbox(L, th, sl + 0.03, 0.03, 0xffffff, { y: my - (ny * th) / 2, z: mz - (nz * th) / 2, rx: s * ang, m: T.shingle, t: 3 });
    t.rbox(L + 0.04, 0.24, 0.05, 0.012, TRIM, { y: yEave - 0.08, z: s * (run + 0.025), m: T.trim });
    if (len > 3) t.cyl(0.07, 0.07, L, TRIM, { y: yEave - 0.15, z: s * (run + 0.11), rz: P / 2, m: T.gloss }, 10);
    t.cyl(0.07, 0.07, L, TRIM, { y: yEave - 0.15, z: s * (run + 0.11), rz: P / 2, m: T.gloss }, 10);
    t.box(L, 0.025, e, TRIM, { y: yEave - 0.19, z: s * (halfD + e / 2), m: T.trim });
    for (const xs of [-1, 1]) t.rbox(0.05, 0.25, sl + 0.03, 0.012, TRIM, { x: xs * (len / 2 + rake + 0.025), y: my - ny * 0.05, z: mz - nz * 0.05, rx: s * ang, m: T.trim });
  }
  t.rbox(L + 0.04, 0.1, 0.38, 0.045, 0xffffff, { y: yPlate + rise + 0.03, m: T.shingle, t: 3 });
  for (const xs of [-1, 1]) {
    const x = (xs * len) / 2, A = [x, yPlate, -halfD], B = [x, yPlate, halfD], C = [x, yPlate + rise, 0];
    t.tris(xs > 0 ? [B, A, C] : [A, B, C], 0xffffff, { m: T.siding, t: 1 });
  }
  t.transform(tf.ry || 0, tf.x || 0, tf.z || 0);
  b.merge(t);
  return yEave;
}
function hipRoof(b, len, halfD, yPlate, rise, e) {
  const tn = rise / halfD, ye = yPlate - e * tn, yr = yPlate + rise;
  const X = len / 2 + e, Z = halfD + e, rx = len / 2 - halfD;
  const A = [-X, ye, Z], B = [X, ye, Z], C = [rx, yr, 0], Dd = [-rx, yr, 0], E = [X, ye, -Z], F = [-X, ye, -Z];
  const sh = { m: T.shingle, t: 3 };
  const lift = (p) => [p[0], p[1] + 0.04, p[2]];
  b.tris([A, B, C, A, C, Dd].map(lift), 0xffffff, sh);
  b.tris([E, F, Dd, E, Dd, C].map(lift), 0xffffff, sh);
  b.tris([B, E, C].map(lift), 0xffffff, sh);
  b.tris([F, A, Dd].map(lift), 0xffffff, sh);
  b.box(2 * X, 0.03, 2 * Z, TRIM, { y: ye - 0.16, m: T.trim });
  for (const s of [1, -1]) {
    b.rbox(2 * X + 0.05, 0.24, 0.05, 0.012, TRIM, { y: ye - 0.06, z: s * (Z + 0.025), m: T.trim });
    b.rbox(0.05, 0.24, 2 * Z + 0.05, 0.012, TRIM, { x: s * (X + 0.025), y: ye - 0.06, m: T.trim });
    b.cyl(0.07, 0.07, 2 * X, TRIM, { y: ye - 0.14, z: s * (Z + 0.11), rz: P / 2, m: T.gloss }, 10);
  }
  const cap = 0xffffff;
  beam(b, [-rx - 0.05, yr + 0.06, 0], [rx + 0.05, yr + 0.06, 0], 0.36, 0.1, cap, sh);
  for (const [p, q] of [[A, Dd], [B, C], [E, C], [F, Dd]]) beam(b, [p[0], p[1] + 0.08, p[2]], [q[0], q[1] + 0.08, q[2]], 0.3, 0.09, cap, sh);
  return ye;
}
function dormer(b, gl, x, zf, yb) {
  const w = 1.7, h = 1.25, d = 2.6;
  b.box(w, h, d, 0xffffff, { x, y: yb + h / 2, z: zf - d / 2, m: T.siding, t: 1 });
  for (const s of [-1, 1]) b.rbox(0.1, h, 0.1, 0.012, TRIM, { x: x + (s * w) / 2, y: yb + h / 2, z: zf, m: T.trim });
  const fc = (u, v, n) => ({ x: x + u, y: v, z: zf + n, ry: 0 });
  windowAt(b, gl, fc, 0, yb + h / 2 + 0.04, 0.8, 0.78, { cols: 3, rows: 2, dh: false });
  gableRoof(b, d, w / 2 + 0.05, yb + h, 0.6, 0.16, 0.14, { ry: P / 2, x, z: zf - d / 2 });
}
function chimney(b, x, z, y0, y1) {
  b.rbox(1.0, y1 - y0, 1.0, 0.015, 0xffffff, { x, y: (y0 + y1) / 2, z, m: T.brick });
  b.rbox(1.16, 0.1, 1.16, 0.02, 0xffffff, { x, y: y1 - 0.45, z, m: T.brick });
  b.rbox(1.2, 0.14, 1.2, 0.03, 0xd8d4cc, { x, y: y1 + 0.07, z, m: T.concrete });
  b.cyl(0.13, 0.13, 0.34, 0x8a4a32, { x: x + 0.2, y: y1 + 0.3, z }, 14);
  b.cyl(0.11, 0.11, 0.28, 0x8a4a32, { x: x - 0.22, y: y1 + 0.28, z: z + 0.1 }, 14);
}
function garage(b, gl, lg, fc, u) {
  const gw = 2.9, gh = 2.3, y0 = 0.04;
  part(b, fc, gw, gh, 0.06, 0.01, TRIM, u, y0 + gh / 2, 0.03, { m: T.panel });
  for (let i = 0; i < 4; i++) {
    const wu = u - gw / 2 + (gw * (i + 0.5)) / 4;
    glass(gl, fc, 0.5, 0.24, wu, y0 + gh - 0.36, 0.066, 0.75);
    part(b, fc, 0.58, 0.05, 0.03, 0, TRIM, wu, y0 + gh - 0.22, 0.07, TR);
    part(b, fc, 0.58, 0.05, 0.03, 0, TRIM, wu, y0 + gh - 0.5, 0.07, TR);
  }
  for (const s of [-1, 1]) part(b, fc, 0.17, gh + 0.12, 0.1, 0.015, TRIM, u + s * (gw / 2 + 0.085), y0 + gh / 2, 0.05, TR);
  part(b, fc, gw + 0.52, 0.24, 0.12, 0.02, TRIM, u, y0 + gh + 0.12, 0.06, TR);
  lantern(b, lg, fc, u + gw / 2 + 0.55, 2.0);
}
function porch(b, u0, u1, PD, gapU) {
  const cu = (u0 + u1) / 2, PW = u1 - u0, fy = 0.1, z1 = D / 2 + PD;
  b.rbox(PW, 0.1, PD, 0.02, 0xffffff, { x: cu, y: 0.05, z: D / 2 + PD / 2, m: T.deck });
  b.rbox(PW + 0.04, 0.12, 0.06, 0.012, TRIM, { x: cu, y: 0.06, z: z1 + 0.01, m: T.trim });
  const cz = z1 - 0.22, H = 2.75;
  const n = Math.max(2, Math.round(PW / 2.3) + 1), xs = [];
  for (let i = 0; i < n; i++) xs.push(u0 + 0.22 + ((PW - 0.44) * i) / (n - 1));
  for (const x of xs) column(b, x, cz, fy, H);
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i] + 0.16, c = xs[i + 1] - 0.16;
    if (gapU >= a - 0.2 && gapU <= c + 0.2) {
      if (gapU - 0.8 > a + 0.3) railing(b, a, gapU - 0.8, cz, fy);
      if (gapU + 0.8 < c - 0.3) railing(b, gapU + 0.8, c, cz, fy);
    } else railing(b, a, c, cz, fy);
  }
  b.rbox(PW + 0.12, 0.28, 0.24, 0.02, TRIM, { x: cu, y: fy + H + 0.14, z: cz, m: T.trim });
  b.rbox(PW, 0.05, PD, 0.01, 0xcde6ea, { x: cu, y: fy + H + 0.3, z: D / 2 + PD / 2, m: T.trim });
  const rise = 0.42, run = PD + 0.45, ang = Math.atan2(rise, run), L = Math.hypot(rise, run);
  const yTopWall = fy + H + 0.34 + rise;
  b.rbox(PW + 0.5, 0.12, L, 0.03, 0xffffff, { x: cu, y: yTopWall - rise / 2 + 0.02, z: D / 2 + run / 2, rx: ang, m: T.shingle, t: 3 });
  b.rbox(PW + 0.54, 0.2, 0.05, 0.012, TRIM, { x: cu, y: yTopWall - rise - 0.05, z: D / 2 + run + 0.02, m: T.trim });
  b.cyl(0.065, 0.065, PW + 0.5, TRIM, { x: cu, y: yTopWall - rise - 0.12, z: D / 2 + run + 0.1, rz: P / 2, m: T.gloss }, 10);
  b.rbox(PW + 0.5, 0.04, 0.1, 0.01, TRIM, { x: cu, y: yTopWall + 0.02, z: D / 2 + 0.04, m: T.trim });
}

// ------------------------------------------------------------------ templates
function houseTemplate(tpl) {
  seed = 1337 + tpl * 101;
  posts = [-3.1, D / 2 + 0.2, 0.75, -2.1, D / 2 + 0.2, 0.75]; rails = []; // (the front steps)
  const b = new GB(), gl = new GB(), lg = new GB();
  const F = face('F'), Bk = face('B'), R = face('R'), L = face('L');
  b.rbox(W + 0.14, BASE + 0.05, D + 0.14, 0.03, 0xffffff, { y: (BASE - 0.05) / 2, m: tpl === 1 ? T.brick : T.concrete });
  // the walls and the skirt board, built round a hall behind the front door (as wide and tall as the door, HD deep)
  // that the door swings open into: the part behind the hall, either side of it and above it
  const slot = (x0, y0, x1, y1, e, f) => {
    for (const [a, c, p, q, r, t] of [[x0, -D / 2 - e, x1, HZ, y0, y1], [x0, HZ, DL, D / 2 + e, y0, y1], [DL + 1.1, HZ, x1, D / 2 + e, y0, y1], [DL, HZ, DL + 1.1, D / 2 + e, DT, y1]])
      if (t > r) f(p - a, t - r, q - c, { x: (a + p) / 2, y: (r + t) / 2, z: (c + q) / 2 });
  };
  slot(-W / 2, BASE, W / 2, TOP, 0, (w, h, d, o) => b.box(w, h, d, 0xffffff, { ...o, m: T.siding, t: 1 }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.rbox(0.17, WALL, 0.17, 0.015, TRIM, { x: (sx * W) / 2, y: BASE + WALL / 2, z: (sz * D) / 2, m: T.trim });
  slot(-W / 2 - 0.045, BASE, W / 2 + 0.045, BASE + 0.2, 0.045, (w, h, d, o) => b.rbox(w, h, d, 0.02, TRIM, { ...o, m: T.trim }));
  // inside it (in the lamp layer: dim by day, warmly lit at night): painted walls and ceiling, a wooden floor with a
  // runner, a picture facing the door and a ceiling light
  const hx = DL + 0.55, hz = (HZ + D / 2) / 2, hh = DT - BASE, hy = BASE + hh / 2;
  lg.box(1.1, 0.02, HD, 0x4a3122, { x: hx, y: BASE + 0.01, z: hz }).box(0.6, 0.012, HD - 0.25, 0x6a221e, { x: hx, y: BASE + 0.024, z: hz + 0.05 })
    .box(1.1, 0.02, HD, 0x524436, { x: hx, y: DT - 0.01, z: hz }).box(1.1, hh, 0.02, 0x7e6a54, { x: hx, y: hy, z: HZ + 0.01 })
    .box(0.02, hh, HD, 0x66553f, { x: DL + 0.01, y: hy, z: hz }).box(0.02, hh, HD, 0x66553f, { x: DL + 1.09, y: hy, z: hz })
    .box(0.62, 0.48, 0.02, 0x2a1b12, { x: hx, y: BASE + 1.5, z: HZ + 0.03 }).box(0.5, 0.36, 0.02, 0x7d8a72, { x: hx, y: BASE + 1.5, z: HZ + 0.04 })
    .box(1.1, 0.1, 0.02, 0xa89880, { x: hx, y: BASE + 0.07, z: HZ + 0.025 })
    .cyl(0.17, 0.12, 0.07, 0xffe6bd, { x: hx, y: DT - 0.05, z: hz }, 14);
  b.rbox(W + 0.07, 0.14, D + 0.07, 0.015, TRIM, { y: BASE + 2.86, m: T.trim });
  b.rbox(W + 0.09, 0.3, D + 0.09, 0.02, TRIM, { y: TOP - 0.15, m: T.trim });
  const yl = BASE + 1.45, yu = BASE + 4.12, doorU = -2.6;
  doorAt(b, gl, lg, F, doorU, BASE);
  // back + side windows (all templates)
  for (const u of [-4.1, -1.35, 1.35, 4.1]) { windowAt(b, gl, Bk, u, yl, 1.15, 1.45); windowAt(b, gl, Bk, u, yu, 1.05, 1.3); }
  for (const fc of [R, L]) for (const u of [-2.3, 2.3]) { windowAt(b, gl, fc, u, yl, 1.05, 1.4); windowAt(b, gl, fc, u, yu, 1.0, 1.25); }
  // AC unit + meter on the left side
  { const p = L(-3.4, 0.42, 0.52); posts.push(p.x, p.z, 0.92); b.rbox(0.86, 0.78, 0.86, 0.05, 0xd3d7db, { x: p.x, y: 0.42, z: p.z, m: T.metal }); b.cyl(0.32, 0.32, 0.04, 0x2a2d31, { x: p.x, y: 0.82, z: p.z }, 20); b.cyl(0.07, 0.07, 0.06, 0x8a9096, { x: p.x, y: 0.85, z: p.z }, 10); }
  part(b, L, 0.28, 0.4, 0.14, 0.02, 0x9aa1a8, -4.6, 1.5, 0.07, { m: T.metal });
  let ye;
  if (tpl === 0) {
    for (const u of [-4.75, 0.0, 2.55, 4.65]) windowAt(b, gl, F, u, yl, 1.2, 1.55, { sh: true, box: u > 2 });
    for (const u of [-4.75, -2.6, 0.0, 2.55, 4.65]) windowAt(b, gl, F, u, yu, 1.05, 1.35, { sh: true });
    for (const u of [2.1, 2.55, 3, 4.2, 4.65, 5.1]) posts.push(u, D / 2, 0.55); // (the flower boxes at head height)
    porch(b, -5.75, 1.326, 2.3, doorU); // (v75: it ends beside the driveway; the cars stood in its railing)
    ye = gableRoof(b, W, D / 2, TOP, 2.5, 0.5, 0.4);
    for (const x of [-2.9, 2.9]) dormer(b, gl, x, D / 2 - 1.55, TOP + 0.42);
    chimney(b, 4.3, -1.6, TOP - 1, TOP + 3.3);
  } else if (tpl === 1) {
    windowAt(b, gl, F, -4.8, yl, 1.2, 1.55, { sh: true });
    windowAt(b, gl, F, 0.0, yl, 1.0, 1.45, { sh: true });
    for (const u of [-4.8, -2.6, 0.0, 2.35, 4.35]) windowAt(b, gl, F, u, yu, 1.0, 1.3, { sh: u < 1 });
    garage(b, gl, lg, F, 3.3);
    // portico over the door with two columns and a small gable
    b.rbox(2.6, 0.1, 1.8, 0.02, 0xffffff, { x: doorU, y: 0.05, z: D / 2 + 0.9, m: T.slab });
    for (const s of [-1, 1]) column(b, doorU + s * 0.95, D / 2 + 1.55, 0.1, 2.8);
    b.rbox(2.3, 0.26, 0.22, 0.02, TRIM, { x: doorU, y: 3.05, z: D / 2 + 1.55, m: T.trim });
    gableRoof(b, 1.95, 1.2, 3.2, 0.95, 0.18, 0.08, { ry: -P / 2, x: doorU, z: D / 2 + 0.9 });
    ye = hipRoof(b, W, D / 2, TOP, 2.35, 0.55);
    chimney(b, -4.6, -1.4, TOP - 1, TOP + 3.0);
  } else {
    for (const u of [-4.65, -0.75]) windowAt(b, gl, F, u, yl, 1.1, 1.5, { sh: true });
    for (const u of [-3.6, 0.0, 3.3]) windowAt(b, gl, F, u, yu, 1.05, 1.3, { sh: u < 0 });
    windowAt(b, gl, F, 0, TOP + 1.05, 0.95, 0.75, { cols: 3, rows: 2, dh: false });
    garage(b, gl, lg, F, 3.3);
    porch(b, -5.75, -0.45, 2.3, doorU);
    ye = gableRoof(b, D, W / 2, TOP, 2.9, 0.5, 0.42, { ry: P / 2 });
    chimney(b, -3.2, -2.6, TOP, TOP + 3.6);
  }
  // downspouts at the four corners
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (W / 2 + 0.12), z = sz * (D / 2 + 0.1), hgt = ye - 0.4;
    posts.push(x, z + sz * 0.1, -0.42);
    b.rbox(0.09, hgt, 0.07, 0.02, TRIM, { x, y: 0.25 + hgt / 2, z, m: T.gloss });
    b.rbox(0.09, 0.07, 0.32, 0.02, TRIM, { x, y: 0.22, z: z + sz * 0.13, m: T.gloss });
  }
  // roof plumbing stacks and a box vent on the back slope, louvred gable vents, basement windows, a hose reel,
  // a dryer vent, a satellite dish on the gable-sided template and a window air conditioner at the back
  const roofY = (x, z) => (tpl === 2 ? TOP + 2.9 * (1 - Math.abs(x) / (W / 2)) : TOP + (tpl === 1 ? 2.35 : 2.5) * (1 - Math.abs(z) / (D / 2)));
  for (const [x, z] of tpl === 2 ? [[-2.4, -1.6], [-3.1, 1.9]] : [[-1.6, -2.3], [1.8, -2.0]]) {
    const y = roofY(x, z);
    b.cyl(0.13, 0.15, 0.1, 0x2a2d31, { x, y: y + 0.02, z }, 10).cyl(0.055, 0.055, 0.5, 0x3d4046, { x, y: y + 0.27, z, m: T.metal }, 10);
  }
  { const x = tpl === 2 ? -1.9 : 0.3, z = tpl === 2 ? -3.2 : -1.3, y = roofY(x, z); b.rbox(0.5, 0.26, 0.5, 0.05, 0x3a3e44, { x, y: y + 0.08, z, m: T.metal }).rbox(0.6, 0.06, 0.6, 0.02, 0x2e3237, { x, y: y + 0.23, z, m: T.metal }); }
  const vent = (fc, v) => { part(b, fc, 0.62, 0.8, 0.06, 0.02, TRIM, 0, v, 0.04, TR); for (let i = 0; i < 6; i++) part(b, fc, 0.5, 0.05, 0.05, 0, 0x8f8c84, 0, v - 0.3 + i * 0.12, 0.08, { rx: -0.5, m: T.trim }); };
  if (tpl === 0) { vent(R, TOP + 1.25); vent(L, TOP + 1.25); } else if (tpl === 2) vent(Bk, TOP + 1.5);
  for (const fc of [R, L]) for (const u of [-2.3, 2.3]) { glass(gl, fc, 0.62, 0.22, u, 0.24, 0.085, 0.3); part(b, fc, 0.74, 0.32, 0.02, 0.005, 0x3a3d42, u, 0.24, 0.07, { m: T.metal }); }
  { const p = R(3.6, 0.85, 0.16); posts.push(p.x, p.z, 0.46); b.torus(0.21, 0.03, 0x2f7a3c, { x: p.x, y: 0.85, z: p.z, ry: P / 2 }, 6, 18).torus(0.15, 0.03, 0x2f7a3c, { x: p.x + 0.03, y: 0.85, z: p.z, ry: P / 2 }, 6, 16); part(b, R, 0.06, 0.1, 0.12, 0.01, 0xb08a3a, 3.0, 0.7, 0.06, { m: T.metal }); }
  part(b, L, 0.2, 0.18, 0.12, 0.03, 0xe8e6e0, 1.4, 0.95, 0.06, { m: T.plastic });
  if (tpl === 2) {
    const x = -4.1, z = 2.2, y = roofY(x, z);
    b.cyl(0.03, 0.03, 0.5, 0x8a9096, { x, y: y + 0.2, z, m: T.metal }, 6)
      .lathe([[0, 0], [0.18, 0.02], [0.3, 0.08], [0.33, 0.11], [0.31, 0.12], [0, 0.03]], 0xe4e6e8, { x: x + 0.05, y: y + 0.5, z: z + 0.05, rx: 1.1, ry: -0.6, m: T.plastic }, 16);
  }
  { const p = Bk(1.35, BASE + 4.12 - 0.62, 0.22); b.rbox(0.66, 0.42, 0.5, 0.03, 0xd8dadc, { x: p.x, y: p.y, z: p.z, ry: p.ry, m: T.metal }); }
  // boxes (local, [x0, y0, z0, x1, y1, z1]) that decide whether this house hides Purr: walls, roof, porch roof
  const body = b.build(); body.computeBoundingBox();
  const porchRoof = tpl === 0 ? [-6.1, 2.6, D / 2, 1.7, 4.0, D / 2 + 2.9] : tpl === 1 ? [doorU - 1.4, 2.8, D / 2, doorU + 1.4, 4.3, D / 2 + 2.2] : [-6.1, 2.6, D / 2, -0.2, 4.0, D / 2 + 2.9];
  const boxes = { wall: [-W / 2 - 0.3, 0, -D / 2 - 0.3, W / 2 + 0.3, TOP, D / 2 + 0.3], /* (v52: a corner that covers half of him counts) */ roof: [-W / 2 - 0.6, TOP - 0.3, -D / 2 - 0.6, W / 2 + 0.6, body.boundingBox.max.y, D / 2 + 0.6], porch: porchRoof };
  return { body, glass: gl.build(), glow: lg.build(), flowerBoxes: b.flowerBoxes || [], boxes, posts, rails };
}

let TEMPLATES = null;
export function houseTemplates() { if (!TEMPLATES) { TEMPLATES = [0, 1, 2].map(houseTemplate); for (const t of [0, 1, 2]) TEMPLATES[t].steel = [1, -1].map((f) => armour(t, f)); } return TEMPLATES; }

// A fake room behind every pane (interior mapping): the view ray is traced through a box behind the glass, so walls,
// floor, ceiling, a picture, a sofa and curtains shift with the angle. Rooms are dim by day; at night the house's
// emissive colour lights them (warm when Cleared), some rooms stay dark and a few flicker blue with a TV.
const ROOM_F = /* glsl */`
vec3 gN = normalize(vWNg), gR = vec3(gN.z, 0.0, -gN.x), gV = normalize(vWPg - cameraPosition);
vec2 pu = vColor.gb;
float pa = dot(vWPg, gR);
vec2 du = vec2(dFdx(pu.x), dFdy(pu.x)), dv = vec2(dFdx(pu.y), dFdy(pu.y));
float Ws = dot(vec2(dFdx(pa), dFdy(pa)), du) / max(dot(du, du), 1e-9);
float pW = clamp(abs(Ws), 0.5, 2.6), pH = clamp(abs(dot(vec2(dFdx(vWPg.y), dFdy(vWPg.y)), dv)) / max(dot(dv, dv), 1e-9), 0.5, 2.6);
float rW = max(pW * 1.9, 2.6), rH = max(2.5, pH + 1.2), rD = 3.0;
vec3 ro = vec3((pu.x - 0.5) * pW * sign(Ws), (pu.y - 0.5) * pH + pH * 0.5 + 0.85, 0.0);
vec3 rv = vec3(dot(gV, gR), gV.y, max(-dot(gV, gN), 0.02));
rv.x = abs(rv.x) < 1e-4 ? 1e-4 : rv.x; rv.y = abs(rv.y) < 1e-4 ? 1e-4 : rv.y;
vec3 tq = vec3(((rv.x > 0.0 ? 0.5 : -0.5) * rW - ro.x) / rv.x, ((rv.y > 0.0 ? rH : 0.0) - ro.y) / rv.y, rD / rv.z);
float tt = min(min(tq.x, tq.y), tq.z);
vec3 rp = ro + rv * tt;
vec2 pc = vec2(pa - (pu.x - 0.5) * Ws, vWPg.y - (pu.y - 0.5) * pH);
float rid = fract(sin(dot(floor(pc * 1.3) + gN.xz * 3.7, vec2(12.9898, 78.233))) * 43758.5453);
vec3 wallC = mix(vec3(0.85, 0.76, 0.62), vec3(0.6, 0.7, 0.78), fract(rid * 7.31));
wallC = mix(wallC, vec3(0.84, 0.62, 0.56), step(0.72, fract(rid * 3.17)));
vec3 rc;
if (tt == tq.z) {
  rc = wallC * (0.93 + 0.07 * step(0.5, fract(rp.x * 3.0)));
  vec2 pq = abs(vec2(rp.x - (fract(rid * 5.3) - 0.5) * rW * 0.4, rp.y - 1.55));
  if (pq.x < 0.3 && pq.y < 0.22) rc = (pq.x < 0.25 && pq.y < 0.17) ? mix(vec3(0.22, 0.35, 0.45), vec3(0.6, 0.45, 0.25), fract(rid * 11.0)) : vec3(0.2, 0.13, 0.08);
  if (rp.y < 0.75 && abs(rp.x - (fract(rid * 2.7) - 0.5) * rW * 0.3) < 0.75) rc = mix(vec3(0.35, 0.22, 0.2), vec3(0.25, 0.3, 0.38), fract(rid * 9.1)) * (rp.y > 0.62 ? 1.2 : 0.85);
} else if (tt == tq.x) rc = wallC * 0.6;
else if (rv.y < 0.0) rc = mix(vec3(0.36, 0.22, 0.13), vec3(0.5, 0.33, 0.2), step(0.5, fract(rp.x * 2.5 + step(0.5, fract(rp.z * 0.7)) * 0.5))) * 0.55;
else rc = vec3(0.88, 0.86, 0.82);
vec3 lp = vec3(0.0, rH - 0.3, rD * 0.55);
float lit = 0.12 + 1.5 * exp(-dot(rp - lp, rp - lp) * 0.55) + (rv.y < 0.0 && tt == tq.y ? 0.9 * exp(-(rp.x * rp.x + (rp.z - lp.z) * (rp.z - lp.z)) * 0.8) : 0.0), on = step(0.2, fract(rid * 13.7));
vec3 lc = fract(rid * 29.0) > 0.86 ? vec3(0.45, 0.65, 1.3) * (0.75 + 0.25 * sin(uTime * 13.0 + rid * 40.0) * sin(uTime * 4.1)) : vec3(1.0);
float cu = step(0.42, fract(rid * 17.1)) * (1.0 - smoothstep(0.15, 0.19, min(pu.x, 1.0 - pu.x)));
vec3 cc = mix(vec3(0.72, 0.22, 0.2), vec3(0.86, 0.8, 0.62), fract(rid * 23.0)) * (0.82 + 0.18 * sin(pu.x * 95.0));
diffuseColor.rgb = mix(rc * 0.24, cc * 0.36, cu);
vec3 roomLit = mix(rc * rc * lit * lc, cc * 0.45, cu) * on * 0.9;`;
export function glassMat(cut) {
  const m = new MeshStandardMaterial({ color: 0x2a3d52, roughness: 0.05, metalness: 0.1, vertexColors: true, envMapIntensity: 1.5, emissive: 0x000000 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPg; varying vec3 vWNg;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPg = (modelMatrix * vec4(transformed, 1.0)).xyz; vWNg = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPg; varying vec3 vWNg; uniform float uTime;')
      .replace('#include <color_fragment>', ROOM_F)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.r * vColor.r * roomLit;');
    addSeeThrough(sh, 'vWPg', cut);
  };
  m.customProgramCacheKey = () => 'glassR2';
  return m;
}
export function houseMesh(tpl, idx, facing) {
  const t = houseTemplates()[tpl];
  // the see-through hole: on (0..1) and mode are set each frame by game.js updateHoles
  const cut = { on: { value: 0 }, mode: { value: 1 }, rail: { value: 1e4 } };
  const mat = worldMat({ tint1: SIDING[idx % SIDING.length], tint2: ACCENT[(idx * 3 + 1) % ACCENT.length], tint3: ROOFC[(idx + tpl) % ROOFC.length], cut });
  const body = new Mesh(t.body, mat); body.castShadow = body.receiveShadow = true;
  const gm = glassMat(cut);
  const glassM = new Mesh(t.glass, gm);
  const lm = cutGlowMat(cut);
  const glow = new Mesh(t.glow, lm);
  const [sg, sl] = t.steel[facing > 0 ? 0 : 1], steel = new Mesh(sg, worldMat({ cut })); steel.receiveShadow = true; steel.visible = false; const sm = cutGlowMat(cut); steel.add(new Mesh(sl, sm));
  return { body, glass: glassM, glow, steel, mat, glassMat: gm, glowMat: lm, slitMat: sm, flowerBoxes: t.flowerBoxes, cut, boxes: t.boxes, posts: t.posts, rails: t.rails };
}
