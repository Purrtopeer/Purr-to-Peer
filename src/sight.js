// Line of sight for weapons and spitting rats.
// Shots are stopped by houses, fences, Purr's van, the map edge and sewer walls, and by EVs (parked or driving,
// tested as boxes). Relays, lamp posts, trees, bins and yard props don't block anything. Thrown things (Dynamite,
// Cheese Decoys) fly over fences, cars and bins, but not over a house or through a sewer wall.
import { Grid } from './world.js';
import { SURF, VAN, CROSS_HALF, WEST_X, EAST_X, UPPER_Z, LOWER_Z, AVE_HALF } from './config.js';

import { hyp } from './util.js';
const LOW = 1, TALL = 3; // bit 1 blocks shots, bit 2 also blocks throws
const CELL = 0.25; // finer than the 0.5 m walking grid, so a shot stops close to the real fence

export class Sight {
  constructor(G) {
    this.G = G;
    const s = this.surf = new Grid(SURF.minX, SURF.minZ, SURF.maxX, SURF.maxZ, CELL, 0);
    for (const [x0, z0, x1, z1] of G.W.fences) {
      if (z0 === z1) s.rect(Math.min(x0, x1), z0 - 0.1, Math.max(x0, x1), z0 + 0.1, LOW);
      else s.rect(x0 - 0.1, Math.min(z0, z1), x0 + 0.1, Math.max(z0, z1), LOW);
    }
    s.rect(VAN.x - 1.12, VAN.z - 2.82, VAN.x + 1.12, VAN.z + 2.82, LOW);
    for (const cx of [WEST_X, EAST_X]) { // road-closed barriers where the streets leave town
      s.rect(cx - CROSS_HALF, SURF.playMaxZ - 0.6, cx + CROSS_HALF, SURF.maxZ, LOW);
      s.rect(cx - CROSS_HALF, SURF.minZ, cx + CROSS_HALF, SURF.playMinZ + 0.6, LOW);
    }
    for (const az of [UPPER_Z, LOWER_Z]) {
      s.rect(SURF.minX, az - AVE_HALF, SURF.playMinX + 0.6, az + AVE_HALF, LOW);
      s.rect(SURF.playMaxX - 0.6, az - AVE_HALF, SURF.maxX, az + AVE_HALF, LOW);
    }
    for (const h of G.houses) s.rect(h.x - 6, h.z - 5, h.x + 6, h.z + 5, TALL);
    s.rect(SURF.minX, SURF.minZ, SURF.playMinX, SURF.maxZ, TALL);
    s.rect(SURF.playMaxX, SURF.minZ, SURF.maxX, SURF.maxZ, TALL);
    s.rect(SURF.minX, SURF.minZ, SURF.maxX, SURF.playMinZ, TALL);
    s.rect(SURF.minX, SURF.playMaxZ, SURF.maxX, SURF.maxZ, TALL);
    // sewers: every wall cell of the walking grid (the gate bars included)
    const W = G.sew.grid, w = this.sew = new Grid(W.minX, W.minZ, W.maxX, W.maxZ, CELL, 0);
    for (let j = 0; j < w.nz; j++) for (let i = 0; i < w.nx; i++) if (W.at(w.cx(i), w.cz(j)) === 1) w.a[j * w.nx + i] = TALL;
  }

  grid(layer) { return layer === 'sewer' ? this.sew : this.surf; }
  // Is this point inside something that blocks shots?
  solid(x, z, layer) { return (this.grid(layer).at(x, z) & LOW) !== 0; }

  // Walk every cell the segment crosses (Amanatides-Woo). Returns the distance to the first cell with a `mask` bit,
  // or -1 when the way is clear. The start cell never counts; the end cell only when `end` is set.
  cast(g, x0, z0, x1, z1, mask, end) {
    const dx = x1 - x0, dz = z1 - z0, len = hyp(dx, dz);
    if (len < 1e-6) return -1;
    const C = g.cell, nx = g.nx, nz = g.nz, a = g.a;
    let i = Math.floor((x0 - g.minX) / C), j = Math.floor((z0 - g.minZ) / C);
    const i1 = Math.floor((x1 - g.minX) / C), j1 = Math.floor((z1 - g.minZ) / C);
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, adx = Math.abs(dx), adz = Math.abs(dz);
    const tdi = adx > 1e-9 ? C / adx : Infinity, tdj = adz > 1e-9 ? C / adz : Infinity;
    let ti = adx > 1e-9 ? (dx > 0 ? g.minX + (i + 1) * C - x0 : x0 - (g.minX + i * C)) / adx : Infinity;
    let tj = adz > 1e-9 ? (dz > 0 ? g.minZ + (j + 1) * C - z0 : z0 - (g.minZ + j * C)) / adz : Infinity;
    for (let n = 0; n < 4000; n++) {
      if (i === i1 && j === j1) return -1;
      let t;
      if (ti < tj) { t = ti; ti += tdi; i += si; } else { t = tj; tj += tdj; j += sj; }
      if (t >= 1) return -1;
      if (!end && i === i1 && j === j1) return -1;
      const v = i < 0 || j < 0 || i >= nx || j >= nz ? TALL : a[j * nx + i];
      if (v & mask) return t * len;
    }
    return -1;
  }

  // Distance to the first EV body the segment enters, or -1. A car the segment starts inside is ignored.
  carHit(x0, z0, x1, z1) {
    const dx = x1 - x0, dz = z1 - z0, len = hyp(dx, dz), l2 = len * len || 1e-9;
    let best = -1;
    for (const e of this.G.evs.list) {
      const ox = x0 - e.x, oz = z0 - e.z;
      const k = Math.max(0, Math.min(1, -(ox * dx + oz * dz) / l2)), qx = ox + dx * k, qz = oz + dz * k;
      if (qx * qx + qz * qz > 9) continue; // the segment never comes near this car
      const s = Math.sin(e.yaw), c = Math.cos(e.yaw);
      const u0 = ox * c - oz * s, v0 = ox * s + oz * c; // across / along the car
      const W = e.hw - 0.03, L = e.hl - 0.05;
      if (Math.abs(u0) < W && Math.abs(v0) < L) continue;
      const t = slab(u0, dx * c - dz * s, W, v0, dx * s + dz * c, L);
      if (t >= 0 && (best < 0 || t * len < best)) best = t * len;
    }
    return best;
  }

  // Shots: distance along the segment to the first blocker (-1 = clear). cars: whether EVs block.
  hit(x0, z0, x1, z1, layer, cars = true, end = true) {
    let d = this.cast(this.grid(layer), x0, z0, x1, z1, LOW, end);
    if (cars && layer === 'surface') { const c = this.carHit(x0, z0, x1, z1); if (c >= 0 && (d < 0 || c < d)) d = c; }
    return d;
  }
  // Can a shot from A reach the target at B? (The target's own cell never blocks.)
  see(x0, z0, x1, z1, layer, cars = true) { return this.hit(x0, z0, x1, z1, layer, cars, false) < 0; }
  // Can something be thrown from A to B? Only houses, the map edge and sewer walls stop a throw.
  canThrow(x0, z0, x1, z1, layer) { return this.cast(this.grid(layer), x0, z0, x1, z1, 2, true) < 0; }
  // Where a throw aimed at B comes down: at B, or just short of the house or wall in the way.
  throwTo(x0, z0, x1, z1, layer) {
    const d = this.cast(this.grid(layer), x0, z0, x1, z1, 2, true);
    if (d < 0) return { x: x1, z: z1 };
    const k = Math.max(0, d - 0.6) / (hyp(x1 - x0, z1 - z0) || 1);
    return { x: x0 + (x1 - x0) * k, z: z0 + (z1 - z0) * k };
  }
}

// Entry time (0..1) of a segment into a box centred at the origin, in the box's own axes (u, v), or -1.
function slab(u, du, hu, v, dv, hv) {
  let t0 = 0, t1 = 1;
  if (Math.abs(du) < 1e-9) { if (Math.abs(u) >= hu) return -1; } else {
    let a = (-hu - u) / du, b = (hu - u) / du;
    if (a > b) { const q = a; a = b; b = q; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  if (Math.abs(dv) < 1e-9) { if (Math.abs(v) >= hv) return -1; } else {
    let a = (-hv - v) / dv, b = (hv - v) / dv;
    if (a > b) { const q = a; a = b; b = q; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  return t0 <= t1 ? t0 : -1;
}
