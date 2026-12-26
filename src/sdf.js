// Sculpting kit: signed-distance primitives with smooth blending, meshed at load time with naive surface
// nets into smooth organic geometry (normals from the SDF gradient, colours from a paint function).
import { GB } from './geo.js';

const sq = (x) => x * x;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
export function smax(a, b, k) { return -smin(-a, -b, k); }
const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
export function sph(p, c, r) { return len3(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r; }
export function ell(p, c, r) {
  const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2];
  const k0 = len3(x, y, z), k1 = len3(x / r[0], y / r[1], z / r[2]);
  return k1 < 1e-9 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
}
// round cone between a (radius ra) and b (radius rb)
export function cap(p, a, b, ra, rb = ra) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2];
  const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return len3(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
}
export function rbox(p, c, half, r) {
  const qx = Math.abs(p[0] - c[0]) - half[0] + r, qy = Math.abs(p[1] - c[1]) - half[1] + r, qz = Math.abs(p[2] - c[2]) - half[2] + r;
  return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
}
// rotate a point about y (yaw) around centre c, for oriented sub-shapes
export function rotY(p, c, a) { const s = Math.sin(a), co = Math.cos(a), x = p[0] - c[0], z = p[2] - c[2]; return [c[0] + co * x + s * z, p[1], c[2] - s * x + co * z]; }
export function rotX(p, c, a) { const s = Math.sin(a), co = Math.cos(a), y = p[1] - c[1], z = p[2] - c[2]; return [p[0], c[1] + co * y - s * z, c[2] + s * y + co * z]; }
export function rotZ(p, c, a) { const s = Math.sin(a), co = Math.cos(a), x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + co * x - s * y, c[1] + s * x + co * y, p[2]]; }

// small 3D value noise for fur markings
function h3(x, y, z) { let n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); }
export function noise3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h3(ix, iy, iz), h3(ix + 1, iy, iz), u), L(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), u), v),
    L(L(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), u), L(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), u), v), w);
}
export const srgbLin = (hex) => [Math.pow(((hex >> 16) & 255) / 255, 2.2), Math.pow(((hex >> 8) & 255) / 255, 2.2), Math.pow((hex & 255) / 255, 2.2)];
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
// Mesh the zero level set of f inside [bmin, bmax] with cell size h. paint(p, n) -> linear rgb.
// The field is evaluated in a narrow band: 4-cell blocks whose centre is far from the surface are filled with
// the centre's (sign-correct) value, so only blocks near the surface pay for exact evaluation.
export function sculpt(f, bmin, bmax, h, paint) { const it = sculptSteps(f, bmin, bmax, h, paint); let r; while (!(r = it.next()).done); return r.value; }
// The same, as a generator that yields between slabs, so big sculpts can be spread over several frames.
export function* sculptSteps(f, bmin, bmax, h, paint) {
  const nx = Math.ceil((bmax[0] - bmin[0]) / h) + 1, ny = Math.ceil((bmax[1] - bmin[1]) / h) + 1, nz = Math.ceil((bmax[2] - bmin[2]) / h) + 1;
  const V = new Float32Array(nx * ny * nz).fill(NaN), P = [0, 0, 0];
  const B = 4, bx = Math.ceil((nx - 1) / B), by = Math.ceil((ny - 1) / B), bz = Math.ceil((nz - 1) / B);
  const lim = B * h * 0.5 * Math.sqrt(3) * 2 + 2 * h, dc = new Float32Array(bx * by * bz);
  for (let pass = 0; pass < 2; pass++) for (let K = 0; K < bz; K++) for (let J = 0; J < by; J++) for (let I = 0; I < bx; I++) {
    if (I === 0 && J === 0 && pass === 0) yield;
    const b = I + bx * (J + by * K);
    if (pass === 0) { P[0] = bmin[0] + (I + 0.5) * B * h; P[1] = bmin[1] + (J + 0.5) * B * h; P[2] = bmin[2] + (K + 0.5) * B * h; dc[b] = f(P); }
    const near = Math.abs(dc[b]) < lim;
    if (pass === 0 ? !near : near) continue; // pass 0: exact values near the surface; pass 1: fill the rest
    for (let k = K * B, k1 = Math.min(k + B, nz - 1); k <= k1; k++) for (let j = J * B, j1 = Math.min(j + B, ny - 1); j <= j1; j++) for (let i = I * B, i1 = Math.min(i + B, nx - 1); i <= i1; i++) {
      const q = i + nx * (j + ny * k);
      if (V[q] === V[q]) continue;
      if (pass === 0) { P[0] = bmin[0] + i * h; P[1] = bmin[1] + j * h; P[2] = bmin[2] + k * h; V[q] = f(P); } else V[q] = dc[b];
    }
  }
  const cx = nx - 1, cy = ny - 1, cz = nz - 1;
  const vid = new Int32Array(cx * cy * cz).fill(-1);
  const g = new GB();
  const c = new Float32Array(8), e = h * 0.5;
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    if (i === 0 && j === 0 && (k & 3) === 0) yield;
    let mask = 0;
    for (let q = 0; q < 8; q++) { const v = V[(i + (q & 1)) + nx * ((j + ((q >> 1) & 1)) + ny * (k + ((q >> 2) & 1)))]; c[q] = v; if (v < 0) mask |= 1 << q; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of EDGES) {
      if ((c[a] < 0) === (c[b] < 0)) continue;
      const t = c[a] / (c[a] - c[b]);
      sx += (a & 1) + (((b & 1) - (a & 1)) * t); sy += ((a >> 1) & 1) + ((((b >> 1) & 1) - ((a >> 1) & 1)) * t); sz += ((a >> 2) & 1) + ((((b >> 2) & 1) - ((a >> 2) & 1)) * t); n++;
    }
    const p = [bmin[0] + (i + sx / n) * h, bmin[1] + (j + sy / n) * h, bmin[2] + (k + sz / n) * h];
    const a = f([p[0] + e, p[1] - e, p[2] - e]), b = f([p[0] - e, p[1] - e, p[2] + e]), d = f([p[0] - e, p[1] + e, p[2] - e]), q = f([p[0] + e, p[1] + e, p[2] + e]);
    const gx = a - b - d + q, gy = -a - b + d + q, gz = -a + b - d + q;
    const gl = len3(gx, gy, gz) || 1, nn = [gx / gl, gy / gl, gz / gl];
    const col = paint(p, nn); // [r, g, b] or [r, g, b, skin]: the 4th value (0..1) marks bare skin for the fur shader
    vid[i + cx * (j + cy * k)] = g.vc++;
    g.pos.push(p[0], p[1], p[2]); g.nor.push(nn[0], nn[1], nn[2]); g.col.push(col[0], col[1], col[2]); g.mat.push(0); g.tint.push(col[3] || 0);
    if (col.length > 4) (g.fur || (g.fur = [])).push(col[4], col[5] ?? 1, col[6] ?? 0); // (v52) rig.js: hair length, shade, wetness
    if (col[3]) g.hasTint = true;
  }
  const cell = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= cx || j >= cy || k >= cz ? -1 : vid[i + cx * (j + cy * k)]);
  const quad = (a, b, cc, d, flip) => {
    if (a < 0 || b < 0 || cc < 0 || d < 0) return;
    if (flip) g.idx.push(a, cc, b, a, d, cc); else g.idx.push(a, b, cc, a, cc, d);
  };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v0 = V[i + nx * (j + ny * k)];
    if (i < nx - 1 && j > 0 && k > 0) { const v1 = V[i + 1 + nx * (j + ny * k)]; if ((v0 < 0) !== (v1 < 0)) quad(cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k), !(v0 < 0)); }
    if (j < ny - 1 && i > 0 && k > 0) { const v1 = V[i + nx * (j + 1 + ny * k)]; if ((v0 < 0) !== (v1 < 0)) quad(cell(i - 1, j, k - 1), cell(i - 1, j, k), cell(i, j, k), cell(i, j, k - 1), !(v0 < 0)); }
    if (k < nz - 1 && i > 0 && j > 0) { const v1 = V[i + nx * (j + ny * (k + 1))]; if ((v0 < 0) !== (v1 < 0)) quad(cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k), !(v0 < 0)); }
  }
  return g;
}
// push a point onto the surface along the gradient (for placing eyes, gems...)
export function onSurface(f, p, out = 0) {
  let q = p.slice();
  for (let it = 0; it < 12; it++) {
    const e = 1e-3, d = f(q) - out; if (Math.abs(d) < 2e-5) break; // (there already: usually after two or three steps)
    const gx = (f([q[0] + e, q[1], q[2]]) - f([q[0] - e, q[1], q[2]])) / (2 * e), gy = (f([q[0], q[1] + e, q[2]]) - f([q[0], q[1] - e, q[2]])) / (2 * e), gz = (f([q[0], q[1], q[2] + e]) - f([q[0], q[1], q[2] - e])) / (2 * e);
    const g2 = gx * gx + gy * gy + gz * gz || 1;
    q = [q[0] - (d * gx) / g2, q[1] - (d * gy) / g2, q[2] - (d * gz) / g2];
  }
  return q;
}
export { sq };

// (v52) The same shapes on plain numbers, no arrays: the big sculpts evaluate them a few million times.
const { sqrt, abs, max, min, floor } = Math;
export const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const ss = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// smooth union; smooth intersection (or, with -b, a smooth cut)
export const sU = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const sX = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * k * 0.25; };
// ellipsoid and sphere (the point given from the centre), round cone (the point and the far end given from the near end)
export function E(x, y, z, rx, ry, rz) {
  const a = x / rx, b = y / ry, c = z / rz, k0 = sqrt(a * a + b * b + c * c), k1 = sqrt((a * a) / (rx * rx) + (b * b) / (ry * ry) + (c * c) / (rz * rz));
  return k1 < 1e-9 ? -min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}
export const S = (x, y, z, r) => sqrt(x * x + y * y + z * z) - r;
export function K(px, py, pz, bx, by, bz, ra, rb) {
  const h = sat((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)), dx = px - bx * h, dy = py - by * h, dz = pz - bz * h;
  return sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h);
}
// value noise with an integer hash (fast, no trig)
function hs(i, j, k) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) & 0xffff) / 65535; }
export function vn(x, y, z) {
  const ix = floor(x), iy = floor(y), iz = floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const a = hs(ix, iy, iz), b = hs(ix + 1, iy, iz), c = hs(ix, iy + 1, iz), d = hs(ix + 1, iy + 1, iz);
  const e = hs(ix, iy, iz + 1), f = hs(ix + 1, iy, iz + 1), g = hs(ix, iy + 1, iz + 1), h = hs(ix + 1, iy + 1, iz + 1);
  const l0 = a + (b - a) * u, l1 = c + (d - c) * u, l2 = e + (f - e) * u, l3 = g + (h - g) * u;
  const m0 = l0 + (l1 - l0) * v, m1 = l2 + (l3 - l2) * v;
  return m0 + (m1 - m0) * w;
}
