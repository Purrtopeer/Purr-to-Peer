// Small math helpers, seeded RNG and a spatial hash for fast neighbour queries.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
// Math.hypot is slow in V8 and makes a new number object on every call (garbage); these don't
export const hyp = (a, b) => Math.sqrt(a * a + b * b);
export const hyp3 = (a, b, c) => Math.sqrt(a * a + b * b + c * c);
export const dist = (ax, az, bx, bz) => hyp(ax - bx, az - bz);
// filter an array in place (keeps the same array, so per-frame clean-ups make no new ones)
export function keep(a, f) { let n = 0; for (let i = 0; i < a.length; i++) { const x = a[i]; if (f(x)) a[n++] = x; } a.length = n; return a; }
export const dist2 = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);
export const TAU = Math.PI * 2;

export function angDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function weightedPick(weights) {
  let total = 0;
  for (const k in weights) total += weights[k];
  let r = Math.random() * total;
  for (const k in weights) { r -= weights[k]; if (r <= 0) return k; }
  return Object.keys(weights)[0];
}

// Point-to-segment distance (2D).
export function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1e-6;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
  return hyp(px - (ax + dx * t), pz - (az + dz * t));
}

export function fmtClock(s) {
  s = Math.max(0, Math.ceil(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Uniform-grid spatial hash keyed on x/z.
export class SpatialHash {
  constructor(cell = 4) { this.cell = cell; this.map = new Map(); }
  // buckets are kept and emptied, not thrown away every frame (less garbage)
  clear() { const u = this.used || (this.used = []); for (let i = 0; i < u.length; i++) u[i].length = 0; u.length = 0; }
  key(ix, iz) { return ix * 73856093 ^ iz * 19349663; }
  insert(o) {
    const k = this.key(Math.floor(o.x / this.cell), Math.floor(o.z / this.cell));
    let b = this.map.get(k);
    if (!b) { b = []; this.map.set(k, b); }
    if (!b.length) (this.used || (this.used = [])).push(b);
    b.push(o);
  }
  query(x, z, r, out = []) {
    out.length = 0;
    const c = this.cell, x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c), z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
    const r2 = r * r;
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const b = this.map.get(this.key(ix, iz));
        if (!b) continue;
        for (let i = 0; i < b.length; i++) {
          const o = b[i];
          const dx = o.x - x, dz = o.z - z;
          if (dx * dx + dz * dz <= r2) out.push(o);
        }
      }
    }
    return out;
  }
}
