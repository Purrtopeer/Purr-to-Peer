// World layout for both layers: collision grids, rat flow-field navigation and the static
// merged geometry of the Cheddarford suburb and its street-mirror sewers.
import { Mesh, Group, CylinderGeometry, ShaderMaterial, AdditiveBlending, DoubleSide } from 'three';
import { GB } from './geo.js';
import { PASTELS, SURF, SEW, ROWS, FACING, COLS, UPPER_Z, LOWER_Z, AVE_HALF, WEST_X, EAST_X, CROSS_HALF, CUL, OUT, VAN, GRATES, RESIDENT_FIRST, RESIDENT_LAST, AVES, DOC, BOMH, ALVA, MAPLE } from './config.js';
import { mulberry32, hyp } from './util.js';
import { gateGeometry, glowMat, litMat } from './models.js';
import { worldMat, waterMat, hdr, T } from './gfx.js';

// A ladder's light shaft from the street grate, one mesh per ladder (a chained ladder turns its own off and gates.js draws a red one).
// (v67) Light, not a cup: it is brightest where one looks through its middle, and fades at its sides, at its rim and towards the floor.
export function lightShaft(r, g, b) {
  return new Mesh(new CylinderGeometry(0.95, 1.3, 3.3, 28, 1, true).translate(0, 1.65, 0), new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: /* glsl */`varying float vY; varying float vF; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vY = position.y / 3.3; vF = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`varying float vY; varying float vF; void main() { gl_FragColor = vec4(vec3(${r}, ${g}, ${b}) * pow(vF, 2.5) * vY * (1.0 - smoothstep(0.6, 1.0, vY)) * 0.45, 1.0); }` }));
}

// ------------------------------------------------------------------ grids
export class Grid {
  constructor(minX, minZ, maxX, maxZ, cell, fill = 0) {
    this.minX = minX; this.minZ = minZ; this.maxX = maxX; this.maxZ = maxZ; this.cell = cell;
    this.nx = Math.ceil((maxX - minX) / cell); this.nz = Math.ceil((maxZ - minZ) / cell);
    this.a = new Uint8Array(this.nx * this.nz).fill(fill);
  }
  ix(x) { return Math.floor((x - this.minX) / this.cell); }
  iz(z) { return Math.floor((z - this.minZ) / this.cell); }
  cx(i) { return this.minX + (i + 0.5) * this.cell; }
  cz(j) { return this.minZ + (j + 0.5) * this.cell; }
  get(i, j) { return i >= 0 && j >= 0 && i < this.nx && j < this.nz ? this.a[j * this.nx + i] : 1; }
  at(x, z) { return this.get(this.ix(x), this.iz(z)); }
  rect(x0, z0, x1, z1, v) {
    const i0 = Math.max(0, this.ix(x0 + 1e-4)), i1 = Math.min(this.nx - 1, this.ix(x1 - 1e-4));
    const j0 = Math.max(0, this.iz(z0 + 1e-4)), j1 = Math.min(this.nz - 1, this.iz(z1 - 1e-4));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.a[j * this.nx + i] = v;
  }
  disc(x, z, r, v) {
    const i0 = this.ix(x - r), i1 = this.ix(x + r), j0 = this.iz(z - r), j1 = this.iz(z + r);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue;
      const dx = this.cx(i) - x, dz = this.cz(j) - z;
      if (dx * dx + dz * dz <= r * r) this.a[j * this.nx + i] = v;
    }
  }
}

// Collision layer: blocked cells (1) plus an optional canal mask. (v51) A sewer trap gate's cells are 2 while it is
// shut (gates.js): solid only for those with e.gates (Purr and the Royals); rats slip through the bars.
export class Layer {
  constructor(name, b, cell = 0.5, fill = 0) {
    this.name = name;
    this.grid = new Grid(b.minX, b.minZ, b.maxX, b.maxZ, cell, fill);
    this.canal = new Grid(b.minX, b.minZ, b.maxX, b.maxZ, cell, 0);
    this.nav = null;
    this.version = 0;
  }
  blocked(x, z) { return this.grid.at(x, z) === 1; }
  inCanal(x, z) { return this.canal.at(x, z) === 1; }
  free(x, z, r, gates) {
    const g = this.grid;
    let v = g.at(x, z);
    if (v && (v === 1 || gates)) return false;
    for (let k = 0; k < 8; k++) {
      const a = k * 0.785398;
      v = g.at(x + Math.cos(a) * r, z + Math.sin(a) * r);
      if (v && (v === 1 || gates)) return false;
    }
    return true;
  }
  // Push an entity out of solid cells (an EV parked on it, a relay built on top of it...).
  unstick(e, r, w = 0.4) {
    if (this.free(e.x, e.z, r, e.gates)) return false;
    for (let d = w; d <= 5; d += w) {
      for (let k = 0; k < 12; k++) {
        const a = k * 0.5236 + d, x = e.x + Math.cos(a) * d, z = e.z + Math.sin(a) * d;
        if (this.free(x, z, r, e.gates)) { e.x = x; e.z = z; return true; }
      }
    }
    return false;
  }
  // Axis-separated sliding move with sub-steps (no tunnelling through 0.2 m fences).
  move(e, dx, dz, r) {
    const len = hyp(dx, dz);
    const steps = Math.max(1, Math.ceil(len / 0.18));
    const sx = dx / steps, sz = dz / steps;
    let hit = false;
    for (let s = 0; s < steps; s++) {
      if (this.free(e.x + sx, e.z, r, e.gates)) e.x += sx; else hit = true;
      if (this.free(e.x, e.z + sz, r, e.gates)) e.z += sz; else hit = true;
    }
    return hit;
  }
  // Coarse 1 m navigation grid: a nav cell is blocked if any collision sub-cell is blocked.
  buildNav() {
    const g = this.grid;
    const n = new Grid(g.minX, g.minZ, g.maxX, g.maxZ, 1, 0);
    const k = Math.round(1 / g.cell);
    for (let j = 0; j < n.nz; j++) for (let i = 0; i < n.nx; i++) {
      let b = 0;
      for (let jj = 0; jj < k && !b; jj++) for (let ii = 0; ii < k; ii++) if (g.get(i * k + ii, j * k + jj) === 1) { b = 1; break; }
      n.a[j * n.nx + i] = b;
    }
    this.nav = n;
    this.version++;
  }
  // Multi-source BFS distance field over the nav grid (4-neighbour). 65535 = unreachable. (v58) m: cells that can't be crossed
  // (the sounding nodes' rings, hum.js: the ring's number, 0 outside), except in the ring a source lies in
  field(sources, m) {
    const n = this.nav, N = n.nx * n.nz, ok = (a, b) => !m || !m[b] || m[b] === m[a];
    const d = new Uint16Array(N).fill(65535);
    const q = new Int32Array(N);
    let h = 0, t = 0;
    for (const s of sources) {
      let i = n.ix(s.x), j = n.iz(s.z);
      if (i < 0 || j < 0 || i >= n.nx || j >= n.nz) continue;
      let id = j * n.nx + i;
      if (n.a[id] === 1) { // target sits inside an obstacle cell: seed its free neighbours
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
          const ii = i + di, jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= n.nx || jj >= n.nz) continue;
          const id2 = jj * n.nx + ii;
          if (n.a[id2] === 0 && d[id2] === 65535) { d[id2] = 0; q[t++] = id2; }
        }
        continue;
      }
      if (d[id] !== 0) { d[id] = 0; q[t++] = id; }
    }
    while (h < t) {
      const id = q[h++], i = id % n.nx, j = (id / n.nx) | 0, nd = d[id] + 1;
      if (i > 0) { const k2 = id - 1; if (n.a[k2] === 0 && d[k2] > nd && ok(id, k2)) { d[k2] = nd; q[t++] = k2; } }
      if (i < n.nx - 1) { const k2 = id + 1; if (n.a[k2] === 0 && d[k2] > nd && ok(id, k2)) { d[k2] = nd; q[t++] = k2; } }
      if (j > 0) { const k2 = id - n.nx; if (n.a[k2] === 0 && d[k2] > nd && ok(id, k2)) { d[k2] = nd; q[t++] = k2; } }
      if (j < n.nz - 1) { const k2 = id + n.nx; if (n.a[k2] === 0 && d[k2] > nd && ok(id, k2)) { d[k2] = nd; q[t++] = k2; } }
    }
    return d;
  }
  // Direction of steepest descent on a field from world position (x, z). Returns null if lost.
  flow(d, x, z, out) {
    const n = this.nav;
    const i = n.ix(x), j = n.iz(z);
    if (i < 0 || j < 0 || i >= n.nx || j >= n.nz) return null;
    const here = d[j * n.nx + i];
    let best = here, bi = 0, bj = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= n.nx || jj >= n.nz) continue;
      if (di && dj && (n.a[j * n.nx + ii] || n.a[jj * n.nx + i])) continue; // no corner cutting
      const v = d[jj * n.nx + ii];
      if (v < best) { best = v; bi = di; bj = dj; }
    }
    if (best === 65535) return null;
    if (!bi && !bj) { out.x = 0; out.z = 0; out.d = here; return out; }
    const tx = n.cx(i + bi) - x, tz = n.cz(j + bj) - z, l = hyp(tx, tz) || 1;
    out.x = tx / l; out.z = tz / l; out.d = here;
    return out;
  }
  dist(d, x, z) { const n = this.nav; const i = n.ix(x), j = n.iz(z); return i < 0 || j < 0 || i >= n.nx || j >= n.nz ? 65535 : d[j * n.nx + i]; }
  // Follow a field downhill from (x, z) to where it ends: the source a rat steering by it will reach. null if lost.
  fieldEnd(d, x, z, out) {
    const n = this.nav, nx = n.nx;
    let i = n.ix(x), j = n.iz(z);
    if (i < 0 || j < 0 || i >= nx || j >= n.nz) return null;
    for (let k = 0; k < 900; k++) {
      const here = d[j * nx + i];
      if (here === 0) break;
      let best = here, bi = 0, bj = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj;
        if ((!di && !dj) || ii < 0 || jj < 0 || ii >= nx || jj >= n.nz) continue;
        if (di && dj && (n.a[j * nx + ii] || n.a[jj * nx + i])) continue; // no corner cutting (as flow)
        const v = d[jj * nx + ii];
        if (v < best) { best = v; bi = di; bj = dj; }
      }
      if (!bi && !bj) { if (here === 65535) return null; break; }
      i += bi; j += bj;
    }
    out.x = n.cx(i); out.z = n.cz(j);
    return out;
  }
}

// ------------------------------------------------------------------ surface layout
const inRect = (x, z, r) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
// Both avenues and both cross streets run straight on out of the neighbourhood past all four corners.
export const ROADS = [
  [-OUT, UPPER_Z - AVE_HALF, OUT, UPPER_Z + AVE_HALF],
  [-OUT, LOWER_Z - AVE_HALF, OUT, LOWER_Z + AVE_HALF],
  [WEST_X - CROSS_HALF, -OUT, WEST_X + CROSS_HALF, OUT],
  [EAST_X - CROSS_HALF, -OUT, EAST_X + CROSS_HALF, OUT],
];
export function isRoad(x, z) {
  for (const r of ROADS) if (inRect(x, z, r)) return true;
  const d = hyp(x - CUL.x, z - CUL.z);
  return d <= CUL.r && d > CUL.island;
}

// Everything that is not lawn: [x0, z0, x1, z1, kind]. The scenery's grass mask and the relay build check
// share this list. garden = also flower beds and front-yard bushes (they sit on lawn, but a relay can't).
export function pavedRects(houses, garden = false) {
  const out = ROADS.map((r) => [...r, 'road']);
  for (const az of [UPPER_Z, LOWER_Z]) out.push([-OUT, az - AVE_HALF - 1.75, OUT, az + AVE_HALF + 1.75, 'sidewalk']);
  for (const cx of [WEST_X, EAST_X]) out.push([cx - CROSS_HALF - 1.75, -OUT, cx + CROSS_HALF + 1.75, OUT, 'sidewalk']);
  out.push([-68.5, -1.3, 72.5, 1.3, 'path']);
  const R = (x0, z0, x1, z1, k) => out.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), k]);
  for (const h of houses) {
    const f = h.facing, zB = h.aveZ - f * AVE_HALF;
    R(h.x - 6.3, h.z - 5.3, h.x + 6.3, h.z + 5.3, 'house');
    R(h.x - 5.9, h.front, h.x + 5.9, h.front + f * (h.template === 1 ? 1.9 : 2.4), 'house');
    R(h.park.x - 1.75, h.front, h.park.x + 1.75, zB, 'driveway');
    R(h.doorstep.x - 0.75, h.front, h.doorstep.x + 0.75, zB, 'walk');
    if (!garden || h.template === 1) continue;
    const bz = h.front + f * 2.95, L = (u) => h.x + u * f;
    R(L(-0.2) - 1.6, h.front + f * 2.85, L(-0.2) + 1.6, h.front + f * 3.75, 'garden');
    for (const u of h.template === 0 ? [-4.7, -0.6, 0.7] : [-4.7]) R(L(u) - 1, bz - 1, L(u) + 1, bz + 1, 'garden');
  }
  return out;
}
export function buildSurface(seed = 20261210) {
  const rnd = mulberry32(seed);
  const L = new Layer('surface', SURF, 0.5, 0);
  const g = L.grid;
  // outside the play area is blocked
  g.rect(SURF.minX, SURF.minZ, SURF.playMinX, SURF.maxZ, 1);
  g.rect(SURF.playMaxX, SURF.minZ, SURF.maxX, SURF.maxZ, 1);
  g.rect(SURF.minX, SURF.minZ, SURF.maxX, SURF.playMinZ, 1);
  g.rect(SURF.minX, SURF.playMaxZ, SURF.maxX, SURF.maxZ, 1);

  // residents
  const names = RESIDENT_FIRST.map((f, i) => `${f} ${RESIDENT_LAST[(i * 11 + 5) % RESIDENT_LAST.length]}`);
  for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
  for (const [n, id] of [['Theo', DOC], ['Bom', BOMH], ['Cal', ALVA]]) { const j = names.findIndex((q) => q.startsWith(n)); [names[id], names[j]] = [names[j], names[id]]; } // (v62: who lives where)

  const houses = [];
  ROWS.forEach((rz, row) => COLS.forEach((cx, col) => {
    const facing = FACING[row];
    const aveZ = row < 2 ? UPPER_Z : LOWER_Z;
    const ave = AVES[row >> 1], id = houses.length;
    const front = rz + facing * 5;
    const curb = aveZ - facing * AVE_HALF;
    const sx = facing;
    const num = facing > 0 ? 1 + col * 2 : 2 + col * 2;
    const h = {
      id, row, col, x: cx, z: rz, facing, front, aveZ, ave,
      template: id === DOC || id === BOMH ? 0 : (row * 2 + col * 2 + (col % 3 === 0 ? 1 : 0)) % 3, // (v62: the two inventors' houses have a real porch)
      color: PASTELS[(row + col * 3) % 4],
      doorstep: { x: cx - 2.6 * sx, z: front + facing * 1.7 },
      park: { x: cx + 3.5 * sx, z: (front + curb) / 2 + sx * 0.13 }, // (v75: 13 cm more room before the house; a pickup, 5.5 m long, stood in its flower boxes. No more than that: its tail would be in the big rats' way along the curb)
      laneZ: aveZ + (aveZ === UPPER_Z ? 2.2 : -2.2),
      name: names[houses.length % names.length], address: `#${num} ${ave}`,
      signal: 0, cleared: false, clearedOnce: false, fishCd: 20 + rnd() * 30, ev: null,
    };
    houses.push(h);
    g.rect(cx - 6, rz - 5, cx + 6, rz + 5, 1);
  }));

  // fences: 1.8 m with 1 m slat cut-throughs
  const fences = [];
  const addFence = (x0, z0, x1, z1, gaps) => {
    // gaps: list of [a, b] along the fence's run axis
    const horiz = z0 === z1;
    let s = horiz ? x0 : z0; const e = horiz ? x1 : z1;
    const sorted = [...gaps].sort((a, b) => a[0] - b[0]);
    for (const [a, b] of sorted) { if (a > s) fences.push(horiz ? [s, z0, a, z0] : [x0, s, x0, a]); s = b; }
    if (s < e) fences.push(horiz ? [s, z0, e, z0] : [x0, s, x0, e]);
  };
  for (const zEdge of [-4, 4]) addFence(-68, zEdge, 72, zEdge, COLS.flatMap((c) => [[c - 6, c - 5], [c + 5, c + 6]]));
  for (let k = 0; k <= 7; k++) {
    const x = -68 + 20 * k;
    addFence(x, -12, x, -4, [[-9, -8]]);
    addFence(x, 4, x, 12, [[8, 9]]);
  }
  // pad only across the fence so 1 m gaps stay exactly 1 m (aligned to the 1 m nav grid)
  for (const [x0, z0, x1, z1] of fences) {
    if (z0 === z1) g.rect(Math.min(x0, x1), z0 - 0.1, Math.max(x0, x1), z0 + 0.1, 1);
    else g.rect(x0 - 0.1, Math.min(z0, z1), x0 + 0.1, Math.max(z0, z1), 1);
  }

  // trees: merged north band + individually fadeable trees elsewhere
  const trees = [];
  const northTrees = [];
  // (gaps where the streets leave town)
  for (let x = -97; x <= 97; x += 6.5 + rnd() * 2) {
    if (Math.abs(x - EAST_X) < CROSS_HALF + 2.5 || Math.abs(x - WEST_X) < CROSS_HALF + 2.5) continue;
    northTrees.push({ x, z: -68.5 + rnd() * 1.5, h: 10 + rnd() * 2, tint: rnd() < 0.4 });
    trees.push({ x: x + rnd() * 2, z: 68.3 + rnd() * 1.4, h: 10 + rnd() * 2, tint: rnd() < 0.4 });
  }
  for (let z = -62; z <= 62; z += 7 + rnd() * 2) {
    if (Math.abs(Math.abs(z) - LOWER_Z) < AVE_HALF + 2.5) continue;
    trees.push({ x: -96.5 + rnd() * 1.5, z, h: 10 + rnd() * 2, tint: rnd() < 0.4 });
    trees.push({ x: 96 + rnd() * 1.5, z, h: 10 + rnd() * 2, tint: rnd() < 0.4 });
  }
  for (const [x, z] of [[-48, -61], [-8, -62], [31, -60], [53, -62], [-30, 61], [12, 62], [46, 61], [-62, 61]]) trees.push({ x, z, h: 9 + rnd() * 2, tint: rnd() < 0.5 });
  trees.push({ x: MAPLE[0], z: MAPLE[1], h: 7.4, maple: true });
  const hero = { x: CUL.x, z: CUL.z, h: 16.5, tint: false, hero: true };
  trees.push(hero);
  for (const t of trees) g.disc(t.x, t.z, t.hero ? 0.7 : 0.55, 1);

  // (since v22 the streets are open where they leave town: only the edge of play stops Purr)
  // Purr's van (solid: walk around it)
  g.rect(VAN.x - 1.12, VAN.z - 2.82, VAN.x + 1.12, VAN.z + 2.82, 1);

  // street lamps and hydrants stay off the driveways (v24: two lamps and a hydrant stood where cars park and back out)
  const offDrive = (x, z) => {
    for (const h of houses) if (Math.abs(z - h.aveZ) < 10 && Math.sign(z - h.aveZ) === -h.facing && Math.abs(x - h.park.x) < 2.9) return h.park.x + (x < h.park.x ? -2.9 : 2.9);
    return x;
  };
  // (v51) one street lamp in front of each house, at the edge of its lot on its front walk's side; the house's node
  // powers it (house: whose node). They were every 22 m along each side with the houses every 20 m, so one house had
  // none and another two.
  const lamps = houses.map((h) => { const z = h.aveZ - h.facing * (AVE_HALF + 0.9); return { x: h.x - 8 * h.facing, z, side: h.facing, house: h.id }; });
  for (const l of lamps) { l.x = offDrive(l.x, l.z); g.disc(l.x, l.z, 0.25, 1); }
  const hydrants = [];
  for (const az of [UPPER_Z, LOWER_Z]) for (const x of [-62, -18, 26, 70]) { const z = az - AVE_HALF - 0.55; hydrants.push({ x: offDrive(x + 3, z), z }); }

  const grates = GRATES.map((q, i) => ({ ...q, id: i, sewer: { x: q.x, z: i > 5 ? q.z : q.z < 0 ? (q.z < UPPER_Z ? -38.3 : -29.7) : (q.z > LOWER_Z ? 38.3 : 29.7) } }));

  // catnip zones (backyards, outer backyards, greenbelt)
  const catnipZones = [[-66, -11.5, 70, -5], [-66, 5, 70, 11.5], [-90, -65, 92, -57.5], [-90, 57.5, 92, 65], [-66, -3, 70, 3]];

  // EV loop (right-hand traffic) around both avenues, the cross street and the cul-de-sac.
  const evLoop = [
    [-77.8, -31.8], [79.8, -31.8], [79.8, 31.8], [-77.8, 31.8], [-77.8, 10.5], [-71.5, 5], [-70.6, 0], [-71.5, -5], [-77.8, -10.5],
  ];

  L.buildNav();
  return { layer: L, houses, fences, trees, northTrees, hero, lamps, hydrants, grates, catnipZones, evLoop, paved: pavedRects(houses, true) };
}

// Wrap an existing BufferGeometry into a GB at an offset (used to merge static trees).
function geoToGB(geo) {
  const b = new GB();
  b.pos = Array.from(geo.attributes.position.array); b.nor = Array.from(geo.attributes.normal.array); b.col = Array.from(geo.attributes.color.array);
  b.idx = Array.from(geo.index.array); b.vc = geo.attributes.position.count;
  b.mat = geo.attributes.aMat ? Array.from(geo.attributes.aMat.array) : new Array(b.vc).fill(0);
  b.hasMat = !!geo.attributes.aMat;
  geo.dispose();
  return b;
}

// ------------------------------------------------------------------ sewer layout
export const SEWER_ROOMS = [
  [-86, -39, 88, -29], [-86, 29, 88, 39], [-86, -39, -74, 39], [76, -39, 88, 39],
  [-14, -45, 14, -23], [-14, 23, 14, 45], [-7, -53, 7, -45], [-7, 45, 7, 53], [-4, -23, 4, 23],
];
export const SEWER_CANALS = [
  [-84, -35.25, -14, -32.75], [14, -35.25, 86, -32.75], [-9, -37, 9, -31],
  [-84, 32.75, -14, 35.25], [14, 32.75, 86, 35.25], [-9, 31, 9, 37],
  [-81.25, -32.75, -78.75, 32.75], [80.75, -32.75, 83.25, 32.75], [-1, -23, 1, 23],
];
// 8 corner gates: [stub rect, gate line rect, facing]; four are the Royals' prison cells (v45, prison.js: their bars
// are a mesh of their own, so they can rise)
export const SEWER_GATES = [
  { id: 'NW-W', stub: [-95, -37, -86, -31], x: -86.6, z: -34, rot: Math.PI / 2, cell: 1 },
  { id: 'NW-N', stub: [-83, -43.5, -77, -39], x: -80, z: -39.6, rot: 0, cell: 1 }, // (v68: shallower, the good rats are held at its back wall, cell.js)
  { id: 'NE-E', stub: [88, -37, 95.5, -31], x: 88.6, z: -34, rot: Math.PI / 2, cell: 1 },
  { id: 'NE-N', stub: [79, -48, 85, -39], x: 82, z: -39.6, rot: 0, cell: 1 },
  { id: 'SW-W', stub: [-95, 31, -86, 37], x: -86.6, z: 34, rot: Math.PI / 2 },
  { id: 'SW-S', stub: [-83, 39, -77, 48], x: -80, z: 39.6, rot: 0 },
  { id: 'SE-E', stub: [88, 31, 95.5, 37], x: 88.6, z: 34, rot: Math.PI / 2 },
  { id: 'SE-S', stub: [79, 39, 85, 48], x: 82, z: 39.6, rot: 0 },
];
export const NESTS = { north: { x: 0, z: -49.5 }, south: { x: 0, z: 49.5 } };
// the brick pillars at the cistern entrances (0.95 m square, 2.3 m tall)
export const SEWER_PILLARS = [];
for (const cz of [-34, 34]) for (const x of [-14, 14]) for (const z of [cz - 5.4, cz + 5.4]) SEWER_PILLARS.push([x, z]);
export const ROYAL_ARCH = { king: { x: 11.5, z: -43.4, wallZ: -45 }, queen: { x: -11.5, z: 43.4, wallZ: 45 } };

export function buildSewer(grates) {
  const L = new Layer('sewer', SEW, 0.5, 1);
  const g = L.grid;
  for (const r of SEWER_ROOMS) g.rect(r[0], r[1], r[2], r[3], 0);
  for (const gt of SEWER_GATES) g.rect(gt.stub[0], gt.stub[1], gt.stub[2], gt.stub[3], 0);
  // gate bars block the stubs at their mouths (remembered so walls are not built over them)
  L.gateMask = new Grid(SEW.minX, SEW.minZ, SEW.maxX, SEW.maxZ, 0.5, 0);
  for (const gt of SEWER_GATES) {
    const r = gt.rot ? [gt.x - 0.35, gt.stub[1], gt.x + 0.35, gt.stub[3]] : [gt.stub[0], gt.z - 0.35, gt.stub[2], gt.z + 0.35];
    g.rect(r[0], r[1], r[2], r[3], 1);
    L.gateMask.rect(r[0], r[1], r[2], r[3], 1);
  }
  for (const c of SEWER_CANALS) L.canal.rect(c[0], c[1], c[2], c[3], 1);
  // ladders block a small footprint against the walkway edge
  const ladders = grates.map((gr) => ({ id: gr.id, x: gr.sewer.x, z: gr.sewer.z, surf: gr }));
  L.buildNav();
  return { layer: L, ladders, nests: NESTS, gates: SEWER_GATES };
}

export function buildSewerMeshes(SW) {
  const L = SW.layer, g = L.grid;
  const floor = new GB(), walls = new GB(), glow = new GB(), water = new GB();
  const C = g.cell;
  const open = (i, j) => g.get(i, j) === 0 || L.gateMask.get(i, j) === 1;
  const rnd = mulberry32(77);
  // stone walkways and canal channels by run-length rows
  for (let j = 0; j < g.nz; j++) {
    let i = 0;
    while (i < g.nx) {
      const v = open(i, j) ? (L.canal.get(i, j) ? 2 : 1) : 0;
      if (!v) { i++; continue; }
      let k = i;
      while (k + 1 < g.nx && (open(k + 1, j) ? (L.canal.get(k + 1, j) ? 2 : 1) : 0) === v) k++;
      const x0 = g.minX + i * C, x1 = g.minX + (k + 1) * C, z = g.cz(j);
      if (v === 1) floor.box(x1 - x0, 0.1, C, 0x8a8f86, { x: (x0 + x1) / 2, y: -0.05, z, m: T.flag });
      else { water.box(x1 - x0, 0.04, C, 0xffffff, { x: (x0 + x1) / 2, y: -0.3, z }); floor.box(x1 - x0, 0.06, C, 0x2a2420, { x: (x0 + x1) / 2, y: -0.62, z }); }
      i = k + 1;
    }
  }
  // canal edges: brick channel walls down to the water and raised concrete ledges
  for (const c of SEWER_CANALS) {
    const hz = c[2] - c[0] > c[3] - c[1];
    const len = hz ? c[2] - c[0] : c[3] - c[1], mid = hz ? (c[0] + c[2]) / 2 : (c[1] + c[3]) / 2;
    for (const e of hz ? [c[1], c[3]] : [c[0], c[2]]) {
      const inner = e === (hz ? c[1] : c[0]) ? 1 : -1;
      if (hz) {
        floor.box(len, 0.62, 0.1, 0x6b3f33, { x: mid, y: -0.33, z: e + inner * 0.05, m: T.brick });
        floor.box(len, 0.14, 0.4, 0xa9a69d, { x: mid, y: 0.02, z: e - inner * 0.17, m: T.concrete });
      } else {
        floor.box(0.1, 0.62, len, 0x6b3f33, { x: e + inner * 0.05, y: -0.33, z: mid, m: T.brick });
        floor.box(0.4, 0.14, len, 0xa9a69d, { x: e - inner * 0.17, y: 0.02, z: mid, m: T.concrete });
      }
    }
    // floating junk: bottles, cans, cheese rinds bobbing in the sludge (static)
    for (let s2 = 0; s2 < len / 9; s2++) {
      const a = (rnd() - 0.5) * (len - 2), b = (rnd() - 0.5) * ((hz ? c[3] - c[1] : c[2] - c[0]) - 0.8);
      const x = hz ? mid + a : (c[0] + c[2]) / 2 + b, z = hz ? (c[1] + c[3]) / 2 + b : mid + a;
      if (rnd() < 0.5) floor.cyl(0.05, 0.05, 0.26, rnd() < 0.5 ? 0x3f7a4a : 0x8a5a2a, { x, y: -0.27, z, rz: Math.PI / 2, ry: rnd() * 3 }, 6);
      else floor.cyl(0.06, 0.06, 0.12, 0xb8bec6, { x, y: -0.26, z, rx: Math.PI / 2, ry: rnd() * 3, m: T.metal }, 8);
    }
  }
  // brick walls along every walkable/blocked boundary (merged runs): an open-top cutaway
  const H = 1.75, TH = 0.35;
  const wall = (x0, z0, x1, z1) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = Math.max(TH, x1 - x0), d = Math.max(TH, z1 - z0);
    walls.box(w, H, d, 0x9a5a44, { x: cx, y: H / 2 - 0.1, z: cz, m: T.brick });
    walls.box(w + 0.02, 0.3, d + 0.02, 0x4a3a30, { x: cx, y: 0.05, z: cz, m: T.brick });
    walls.box(w + 0.1, 0.14, d + 0.1, 0x8d8a82, { x: cx, y: H - 0.15, z: cz, m: T.concrete });
  };
  for (let j = 0; j <= g.nz; j++) {
    for (const side of [-1, 1]) {
      let i = 0;
      while (i < g.nx) {
        const edge = (ii) => open(ii, j) && !open(ii, j + side);
        if (!edge(i)) { i++; continue; }
        let k = i;
        while (k + 1 < g.nx && edge(k + 1)) k++;
        const z = side === 1 ? g.minZ + (j + 1) * C + TH / 2 : g.minZ + j * C - TH / 2;
        wall(g.minX + i * C, z, g.minX + (k + 1) * C, z);
        i = k + 1;
      }
    }
  }
  for (let i = 0; i <= g.nx; i++) {
    for (const side of [-1, 1]) {
      let j = 0;
      while (j < g.nz) {
        const edge = (jj) => open(i, jj) && !open(i + side, jj);
        if (!edge(j)) { j++; continue; }
        let k = j;
        while (k + 1 < g.nz && edge(k + 1)) k++;
        const x = side === 1 ? g.minX + (i + 1) * C + TH / 2 : g.minX + i * C - TH / 2;
        wall(x, g.minZ + j * C, x, g.minZ + (k + 1) * C);
        j = k + 1;
      }
    }
  }
  // caged wall lamps, pipes with flanges, iron-gated outfall pipes leaking into the canals
  const lampPos = [];
  // (v51) wall fittings go only where a wall stands behind them: the corridor walls stop at the two cisterns (|x| < 14)
  // and at the corner gates, where lamps, an outfall grate and pipes used to hang in the air
  const onWall = (x, z) => g.at(x, z) !== 0 && L.gateMask.at(x, z) !== 1;
  for (let x = -78; x <= 80; x += 14) {
    for (const z of [-39.3, 39.3, -28.7, 28.7]) {
      if (Math.abs(z) < 30 && (Math.abs(x + 7) < 9 || (x + 78) % 28 !== 0)) continue;
      let lx = x, zz = z + (Math.abs(z) > 30 ? (z < 0 ? 0.25 : -0.25) : (z < 0 ? -0.25 : 0.25));
      const back = Math.sign(z - zz); // towards the wall
      if (!onWall(lx - 0.25, zz + back * 0.45) || !onWall(lx + 0.25, zz + back * 0.45)) {
        if (Math.abs(z) < 30 || Math.abs(x) >= 14) continue;
        lx = Math.sign(x || 1) * 8.5; zz = Math.sign(z) * 44.75; // the cistern's back wall, beside the den
        if (!onWall(lx - 0.25, zz + Math.sign(z) * 0.45) || !onWall(lx + 0.25, zz + Math.sign(z) * 0.45)) continue;
      }
      lampPos.push([lx, 1.3, zz + Math.sign(-zz) * 0.5]);
      glow.box(0.34, 0.3, 0.14, 0xffc46b, { x: lx, y: 1.3, z: zz });
      walls.box(0.46, 0.06, 0.22, 0x2a2d31, { x: lx, y: 1.48, z: zz }).box(0.46, 0.06, 0.22, 0x2a2d31, { x: lx, y: 1.12, z: zz });
      for (const dx of [-0.2, 0, 0.2]) walls.box(0.03, 0.38, 0.03, 0x2a2d31, { x: lx + dx, y: 1.3, z: zz + Math.sign(-zz) * 0.08 });
    }
    for (const z of [-28.6, 28.6]) {
      if (![-3, -1.5, 0, 1.5, 3].every((d) => onWall(x + 4 + d, z))) continue;
      walls.cyl(0.2, 0.2, 6, 0x56705f, { x: x + 4, y: 0.95, z, rz: Math.PI / 2, m: T.metal }, 10);
      for (const dx of [-2.6, 0, 2.6]) walls.cyl(0.26, 0.26, 0.16, 0x3f4f45, { x: x + 4 + dx, y: 0.95, z, rz: Math.PI / 2 }, 10);
    }
  }
  for (const [x, z, s] of [[-60, -39.2, 1], [-28, -39.2, 1], [30, -39.2, 1], [62, -39.2, 1], [-44, 39.2, -1], [-12, 39.2, -1], [44, 39.2, -1], [70, 39.2, -1]]) {
    if (!onWall(x - 0.5, z - s * 0.4) || !onWall(x + 0.5, z - s * 0.4)) continue;
    walls.torus(0.55, 0.13, 0x6f747c, { x, y: 0.62, z: z + s * 0.12, m: T.metal }, 6, 18).cyl(0.52, 0.52, 0.1, 0x0b0d0c, { x, y: 0.62, z: z + s * 0.08, rx: Math.PI / 2 }, 16);
    for (let k = -2; k <= 2; k++) walls.box(0.05, 1.0, 0.05, 0x2a2d31, { x: x + k * 0.2, y: 0.62, z: z + s * 0.2 });
    glow.box(0.5, 0.02, 1.4, 0x40ff90, { x, y: 0.07, z: z + s * 0.9 });
  }
  // cistern entrance pillars and royal brick arches
  for (const [x, z] of SEWER_PILLARS) walls.box(0.95, 2.3, 0.95, 0x8a4c3a, { x, y: 1.05, z, m: T.brick }).box(1.12, 0.18, 1.12, 0x8d8a82, { x, y: 2.25, z, m: T.concrete });
  for (const a of Object.values(ROYAL_ARCH)) {
    // (v51) set into the cistern side of the wall and kept below the wall top (1.75 m): it used to rise 0.4 m above the
    // wall and stand half out of its back, where it showed hanging over the ground behind the Queen's den
    const az = a.wallZ + Math.sign(a.z - a.wallZ) * 0.33;
    walls.torus(1.25, 0.3, 0x8a4c3a, { x: a.x, y: 0.05, z: az, m: T.brick }, 6, 16, Math.PI).box(0.42, 0.42, 0.6, 0x8d8a82, { x: a.x, y: 1.38, z: az, m: T.concrete });
    walls.box(2.4, 0.04, 0.6, 0x120c0a, { x: a.x, y: 0.02, z: a.wallZ + (a.z > a.wallZ ? 0.3 : -0.3) });
    // (v51, 21 Dec, owner's report) the den's opening is darkness: an unlit black disc just in front of the wall's face
    // (the wall stands behind wallZ), tucked under the brick ring, its lower half under the floor. It used to show the
    // brick wall inside the arch with two red eyes glowing on it, as if there were no opening.
    glow.cyl(1.1, 1.1, 0.02, 0x000000, { x: a.x, y: 0.05, z: a.wallZ + Math.sign(a.z - a.wallZ) * 0.02, rx: Math.PI / 2 }, 24);
  }
  // ladders: rails + rungs, a light shaft from the street grate and a bright pool on the floor
  const beamMesh = new Group();
  for (const l of SW.ladders) {
    // (v51) rx, rz: where the rails stand, ry: which way is the tunnel (the chain, gates.js); (v58) the one in the middle
    // tunnel stands against its east wall
    const w = [-39, -29, 29, 39].reduce((a, c) => (Math.abs(c - l.z) < Math.abs(a - l.z) ? c : a)), e = l.id > 5, out = Math.sign(l.z - w);
    l.rx = e ? 3.78 : l.x; l.rz = e ? l.z : w + out * 0.22; l.ry = e ? -Math.PI / 2 : out > 0 ? 0 : Math.PI;
    for (const s of [-0.3, 0.3]) walls.box(0.07, 3.4, 0.07, 0xc2c8cf, { x: l.rx + (e ? 0 : s), y: 1.6, z: l.rz + (e ? s : 0), m: T.metal });
    for (let r = 0; r < 8; r++) walls.box(e ? 0.05 : 0.6, 0.04, e ? 0.6 : 0.05, 0xc2c8cf, { x: l.rx, y: 0.2 + r * 0.42, z: l.rz });
    l.shaft = lightShaft('0.42', '0.8', '0.78'); l.shaft.position.set(l.x, 0, l.z); beamMesh.add(l.shaft);
  }
  const arches = new GB(); // (v52) the brick arches with bars at the corners: each opens a small window where it covers Purr
  for (const gt of SW.gates) {
    const b = geoToGB(gateGeometry(6, gt.cell ? 1 : 0));
    arches.merge(b.transform(gt.rot, gt.x, gt.z));
  }
  const floorMesh = new Mesh(floor.build(), worldMat({ wet: 1 })); floorMesh.receiveShadow = true;
  // the walls and the ground between the tunnels open a see-through hole when they hide Purr (game.js updateHoles)
  const cut = { on: { value: 0 }, mode: { value: 0 } };
  const wallMesh = new Mesh(walls.build(), worldMat({ cut })); wallMesh.receiveShadow = true; wallMesh.castShadow = true;
  const archMesh = new Mesh(arches.build(), worldMat({ cut: 'near' })); archMesh.receiveShadow = archMesh.castShadow = true;
  const slimeMat = waterMat();
  // flow data per water box for the shader: r = position across its canal (0..1), g = canal width / 8, b = flow direction
  // (0 = +x, 0.25 = -x, 0.5 = +z, 0.75 = -z: everything drains towards the outfall gates)
  const wg = water.build(), wpos = wg.attributes.position, wcol = wg.attributes.color;
  for (let i = 0; i < wpos.count; i += 24) {
    let cx = 0, cz = 0;
    for (let j = i; j < i + 24; j++) { cx += wpos.getX(j); cz += wpos.getZ(j); }
    cx /= 24; cz /= 24;
    const c = SEWER_CANALS.find((r) => cx > r[0] - 0.3 && cx < r[2] + 0.3 && cz > r[1] - 0.3 && cz < r[3] + 0.3) || SEWER_CANALS[0];
    const hz = c[2] - c[0] > c[3] - c[1], W = hz ? c[3] - c[1] : c[2] - c[0], mx = (c[0] + c[2]) / 2;
    const code = hz ? (mx < 0 ? 0.25 : 0) : (mx < 0 ? 0.5 : 0.75);
    for (let j = i; j < i + 24; j++) wcol.setXYZ(j, Math.min(1, Math.max(0, hz ? (wpos.getZ(j) - c[1]) / W : (wpos.getX(j) - c[0]) / W)), W / 8, code);
  }
  const waterMesh = new Mesh(wg, slimeMat);
  const glowMesh = new Mesh(glow.build(), glowMat({ color: hdr(0xffffff, 2.2) }));
  // dark void under everything, plus a packed-earth cut-away surface over solid ground at wall height
  const earth = new GB().box(260, 0.2, 180, 0x030807, { y: -0.9 });
  for (let j = 0; j < g.nz; j++) {
    let i = 0;
    while (i < g.nx) {
      if (open(i, j)) { i++; continue; }
      let k = i;
      while (k + 1 < g.nx && !open(k + 1, j)) k++;
      const x0 = g.minX + i * C, x1 = g.minX + (k + 1) * C;
      earth.box(x1 - x0, 0.04, C, 0x3a2e24, { x: (x0 + x1) / 2, y: H - 0.06, z: g.cz(j), m: T.dirt });
      i = k + 1;
    }
  }
  // roots and rocks poking through the cut-away
  for (let n = 0; n < 260; n++) {
    const x = SEW.minX + rnd() * (SEW.maxX - SEW.minX), z = SEW.minZ + rnd() * (SEW.maxZ - SEW.minZ);
    if (g.at(x, z) === 0 || g.at(x + 1, z) === 0 || g.at(x - 1, z) === 0 || g.at(x, z + 1) === 0 || g.at(x, z - 1) === 0) continue;
    if (rnd() < 0.55) earth.sphere(0.3 + rnd() * 0.4, rnd() < 0.5 ? 0x5a5048 : 0x4a423b, { x, y: H - 0.05, z, sy: 0.45, m: T.flag }, 7, 5);
    else earth.cyl(0.05, 0.09, 1.6 + rnd() * 1.5, 0x5a3d26, { x, y: H, z, rz: Math.PI / 2, ry: rnd() * 6.3, m: T.bark }, 5);
  }
  const voidMesh = new Mesh(earth.build(), worldMat({ cut }));
  voidMesh.receiveShadow = true;
  return { floorMesh, wallMesh, archMesh, glowMesh, waterMesh, slimeMat, voidMesh, beamMesh, lampPos, cut, H };
}
export { litMat };
