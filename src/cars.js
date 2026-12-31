// Cars (v22): a lofted body with real window openings, see-through glass with a fresnel edge, a cabin
// (seats, dashboard, a steering yoke since v57) and the people inside. Three kinds: a fastback sedan, a family van and
// an electric crew-cab pickup with a covered bed. Models face +z; metres. Purr's own van (models.js) uses the
// same loft and glass. v24: the doors open (front doors swing on their front edge, the van's rear doors slide back).
import { BufferGeometry, Float32BufferAttribute, MeshPhysicalMaterial, Vector4, DoubleSide, ShaderChunk } from 'three';
import { GB } from './geo.js';
import { T, addHole } from './gfx.js';

const P = Math.PI;
// Cross-section, right half from the bottom centre to the top centre: x as a share of the half width (above the
// beltline it also narrows by the station's tumblehome) and height as a share of bottom..top.
const TX = [0, 0.8, 0.95, 1, 1, 1, 0.99, 0.97, 1, 1, 1, 0.97, 0.72, 0.36, 0];
const TT = [0, 0, 0.03, 0.12, 0.3, 0.45, 0.56, 0.6, 0.75, 0.88, 0.93, 0.98, 1, 1, 1];
const RING = [...TX.keys(), ...[...TX.keys()].slice(1, -1).reverse()]; // template index of each ring vertex

// st: stations front to back, [z, half width, bottom y, top y, tumblehome, flags, rake]. The flags of a station
// apply to the band behind it: 1 side windows, 2 top glass (windscreen, rear window), 4 dark top (a bed cover).
// Rake moves the upper ring back (-) or forward (+) with height, so the pillars lean. clad: template index up to
// which the sides are dark (underbody, cladding). Returns [body, glass] sharing one vertex buffer.
// doors: openings front to back, [front z (a swinging door hinges there), rear z, slides]; each gives a left and a
// right door (slots 0 front left (+x), 1 front right, 2 rear left, 3 rear right): the side panel from above the
// sill to the window top, glass included. extra: [geometry, slot] parts that move with a door (the mirrors).
// Door vertices are copies (the shell keeps its own, so an open door leaves a hole) tagged aDoor: hinge x, hinge z
// and code (slot + 1, or slot + 5 sliding); doorVS moves them by the car's per-instance aOpen.
export function loft(st, clad = 2, doors = [], extra = []) {
  const pos = [], col = [], ti = [], ib = [], ig = [], dq = [], n = RING.length;
  for (const [z, w, yb, yt, top, f = 0, rake = 0] of st) for (let k = 0; k < n; k++) {
    const j = RING[k], t = TT[j], u = Math.max(0, (t - 0.56) / 0.44);
    pos.push((k < 15 ? 1 : -1) * w * TX[j] * (j > 7 ? 1 - (1 - top) * u : 1), yb + (yt - yb) * t, z + rake * u);
    const d = j <= clad || (f & 4 && j > 10) ? 0.03 : 1; col.push(d, d, d);
    ti.push(j);
  }
  for (let i = 1; i < st.length; i++) {
    const f = st[i - 1][5] || 0, za = st[i - 1][0], zb = st[i][0], di = doors.findIndex(([z0, z1]) => za <= z0 + 1e-4 && zb >= z1 - 1e-4);
    for (let k = 0; k < n; k++) {
      const a0 = (i - 1) * n + k, b0 = (i - 1) * n + (k + 1) % n, a1 = a0 + n, b1 = b0 + n, e = Math.min(ti[k], ti[(k + 1) % n]);
      const q = [a0, a1, b1, a0, b1, b0], gl = (f & 1 && (e === 7 || e === 8)) || (f & 2 && e > 10);
      if (di >= 0 && e >= 3 && e <= 8) dq.push([q, gl, di * 2 + (k < 14 ? 0 : 1)]);
      else (gl ? ig : ib).push(...q);
    }
  }
  // (v67) the nose and the tail: flat panels with corners of their own, built in level strips. (As a fan from one point in
  // the middle, sharing the sides' corners, they showed a dark cross.)
  for (const i of [0, st.length - 1]) {
    const c = pos.length / 3;
    for (let k = 0; k < n; k++) { const v = (i * n + k) * 3, d = ti[k] <= clad ? 0.03 : 1; pos.push(pos[v], pos[v + 1], pos[v + 2]); col.push(d, d, d); }
    for (let j = 0; j < 14; j++) { const q = c + j, r = q + 1, u = c + 27 - j, w = c + (28 - j) % 28; ib.push(...(i ? [r, q, u, u, q, w] : [q, r, u, q, u, w])); }
  }
  const g = new BufferGeometry(), gl = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex([...ib, ...ig, ...dq.flatMap((d) => d[0])]); g.computeVertexNormals(); // smooth across the door seams
  const nor = Array.from(g.attributes.normal.array), ad = new Array(pos.length).fill(0), map = new Map();
  for (let i = 0; i < nor.length; i += 3) if (Math.hypot(nor[i], nor[i + 1], nor[i + 2]) < 0.5) nor[i + 2] = Math.sign(pos[i + 2]) || 1; // (v68: the corners of the nose and the tail had none: a broken pixel there, now and then, that the glow made a black blot)
  const tag = (slot) => { const [z0, , sl] = doors[slot >> 1], w = (st.find((q) => Math.abs(q[0] - z0) < 1e-3) || [0, 1])[1]; return [slot & 1 ? -w : w, z0, slot + (sl ? 5 : 1)]; };
  for (const [q, gls, slot] of dq) {
    const t = tag(slot);
    (gls ? ig : ib).push(...q.map((v) => {
      const key = v * 4 + slot;
      if (!map.has(key)) { map.set(key, pos.length / 3); for (const [A, B] of [[pos, pos], [nor, nor], [col, col]]) A.push(B[v * 3], B[v * 3 + 1], B[v * 3 + 2]); ad.push(...t); }
      return map.get(key);
    }));
  }
  for (const [x, slot] of extra) {
    const b = pos.length / 3, t = tag(slot), A = x.attributes;
    pos.push(...A.position.array); nor.push(...A.normal.array); col.push(...A.color.array);
    for (let i = 0; i < A.position.count; i++) ad.push(...t);
    ib.push(...Array.from(x.index.array, (v) => v + b));
  }
  for (const [a, v, k] of [['position', pos, 3], ['normal', nor, 3], ['aDoor', ad, 3]]) { const B = new Float32BufferAttribute(v, k); g.setAttribute(a, B); gl.setAttribute(a, B); }
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setIndex(ib); gl.setIndex(ig);
  return [g, gl];
}

// Doors in the shader: a door vertex (aDoor.z > 0) swings about the vertical line through its hinge, outward, by
// up to 64 degrees, or (a sliding door) steps out 11 cm and slides back 0.92 m; aOpen holds each slot's 0..1.
const DOOR_VS = `attribute vec3 aDoor;
#ifdef USE_INSTANCING
attribute vec4 aOpen;
#endif
mat3 dM = mat3(1.0); vec3 dT = vec3(0.0);
void doorXf() {
#ifdef USE_INSTANCING
  if (aDoor.z > 0.5) {
    float s = mod(aDoor.z - 1.0, 4.0), a = s < 0.5 ? aOpen.x : s < 1.5 ? aOpen.y : s < 2.5 ? aOpen.z : aOpen.w, sd = sign(aDoor.x);
    if (aDoor.z < 4.5) { float g = -sd * a * 1.12, c = cos(g), n = sin(g); dM = mat3(c, 0.0, -n, 0.0, 1.0, 0.0, n, 0.0, c); vec3 h = vec3(aDoor.x, 0.0, aDoor.y); dT = h - dM * h; }
    else dT = vec3(sd * 0.11 * min(1.0, a * 5.0), 0.0, -0.92 * a);
  }
#endif
}
`;
function doorVS(sh) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + DOOR_VS)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\ndoorXf(); objectNormal = dM * objectNormal;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = dM * transformed + dT;');
}

// Clearcoat paint; the inside of the shell (seen through the windows) shades as dark matt trim. well: the wheel arches,
// cut right out of the shell (v57): [the front and the rear axle's z, the axles' height, the arch's radius].
export function paintMat(well, o = {}) {
  const m = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.2, side: DoubleSide, ...o });
  m.bay = { value: 0 }; // (v60, ending.js: Purr's van open at the back, so that one can see in)
  m.onBeforeCompile = (sh) => {
    doorVS(sh);
    sh.uniforms.uWell = { value: new Vector4(...well) }; sh.uniforms.uBay = m.bay;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBp = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBp; uniform vec4 uWell; uniform float uBay;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (abs(vBp.x) > 0.6 && length(vec2(vBp.y - uWell.z, min(abs(vBp.z - uWell.x), abs(vBp.z - uWell.y)))) < uWell.w || vBp.z < -2.6 && abs(vBp.x) < uBay && abs(vBp.y - 1.26) < 0.82) discard;\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(0.045, 0.047, 0.052);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (!gl_FrontFacing) roughnessFactor = 0.9;')
      // (v51: the clearcoat line is in a chunk that three.js puts in after this, so the chunk goes in here with the line changed)
      .replace('#include <lights_physical_fragment>', ShaderChunk.lights_physical_fragment.replace(/material\.clearcoat *= *clearcoat;/, __XMAS__ ? 'material.clearcoat = gl_FrontFacing ? clearcoat * (1.0 - cSn) : 0.0;' : 'material.clearcoat = gl_FrontFacing ? clearcoat : 0.0;'));
    // Christmas edition: snow on the roof, bonnet and boot
    if (__XMAS__) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float cSn = gl_FrontFacing ? smoothstep(0.62, 0.9, dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz))) : 0.0;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.88, 0.95), cSn); roughnessFactor = mix(roughnessFactor, 0.75, cSn);`);
    addHole(sh); // (v52) cars and vans open a small window where they cover Purr
  };
  m.customProgramCacheKey = () => 'paintIn';
  return m;
}
// Tinted glass: see-through when looked at straight on, a mirror of the sky at grazing angles.
export function glassMat(min = 0.45) {
  const m = new MeshPhysicalMaterial({ color: 0x0b1117, roughness: 0.03, metalness: 0, ior: 1.8, transparent: true, depthWrite: false, envMapIntensity: 2 });
  // bright reflections show whatever the angle; dark ones let the cabin through
  m.onBeforeCompile = (sh) => {
    doorVS(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `diffuseColor.a = max(mix(${min.toFixed(2)}, 0.96, pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.4)), clamp(dot(outgoingLight, vec3(0.3, 0.59, 0.11)) * 1.6, 0.0, 0.9));
      #include <opaque_fragment>`);
    addHole(sh);
  };
  m.customProgramCacheKey = () => 'glass' + min;
  return m;
}

// The part of a wheel that turns: the tyre with a dark inside, and in it (on the side s) an EV's aero rim, cast in one piece:
// five broad blades with a slight twist, a ring round them and the hub; its axle along x at (x, y, z). (v57: before, the
// spokes were turned the wrong way.)
export function tyre(g, x, y, z, s, r, w, rim) {
  const n = g.vc, f = x + s * w * 0.41, o = { x: f, y, z, rz: P / 2, m: T.metal }, star = [];
  for (let i = 0; i < 15; i++) { const a = (i / 15 + [-0.02, 0.0015, 0.013][i % 3]) * P * 2, q = r * (i % 3 > 1 ? 0.25 : 0.7); star.push([Math.sin(a) * q, Math.cos(a) * q]); }
  return g.lathe([[0, -w * 0.3], [r * 0.7, -w * 0.3], [r * 0.68, -w / 2], [r * 0.93, -w / 2], [r, -w * 0.3], [r, w * 0.3], [r * 0.93, w / 2], [r * 0.68, w / 2], [r * 0.7, w * 0.3], [0, w * 0.3]], 0x17181a, { ...o, x, m: T.plastic }, 24)
    .torus(r * 0.7, 0.015, rim, { x: f, y, z, ry: P / 2, m: T.metal }, 4, 24).ext(star, 0.034, rim, { x: f, y, z, m: T.metal }, 0.008)
    .cyl(r * 0.19, r * 0.19, 0.046, rim, o, 14).cyl(r * 0.1, r * 0.1, 0.054, 0x15171a, { ...o, m: T.gloss }, 10).dry(n);
}
// A car's wheels (loose: they turn and steer, so they are drawn on their own) and their arches: [radius, width, rim, their middle's
// x, front z, rear z, the body's half width there, its bottom]. (v57: real arches: a rounded black lip on the car's side, and
// from there a dark housing round the wheel, deep enough for the front pair to steer in. Before, there was only a dark disc in
// front of the closed side, so a steered wheel sank into it.) Returns what paintMat needs to cut the shell open.
export function wheels(g, [r, w, rim, x, zf, zr, b, yb], loose) {
  const R = r * 1.16, e = Math.asin((r - yb - 0.02) / R);
  for (const s of [-1, 1]) for (const z of [zf, zr]) {
    if (!loose) tyre(g, s * x, r, z, s, r, w, rim);
    const a = x - w / 2 - (loose && z > 0 ? r * 0.55 : 0.005), n = g.vc, arch = (p, c, m) => g.lathe(p, c, { y: r, z, rz: -s * P / 2, m }, 18, (s > 0 ? P : 0) - e, P + 2 * e);
    if (loose && z < 0) arch([[0, a - 0.01], [R + 0.03, a - 0.01], [R + 0.03, b - 0.03]], 0x15181c, T.plain); // (v80) the wheel arch as one sees it inside Purr's van
    arch([[R - 0.004, b - 0.004], [R, a], [0, a]], 0x0a0b0c, T.plain).dry(n);
    arch([[R + 0.055, b - 0.035], [R + 0.045, b + 0.004], [R + 0.025, b + 0.016], [R + 0.004, b + 0.012], [R - 0.004, b - 0.004]], 0x17191c, T.plastic);
  }
  return [zf, zr, r, R + 0.02];
}
// (v57) A steering yoke, as the newest EVs have: two grips with nothing above or below them, joined by the spokes and the
// hub, on a column that comes up out of the dash. (x, y, z): its middle. It leans back like any steering wheel (its top away
// from the driver); u, v, n: along it, up it, and from the driver to the dash.
function yoke(g, x, y, z) {
  const t = 0.42, c = Math.cos(t), s = Math.sin(t), at = (u, v, n, m, o) => ({ x: x + u, y: y + v * c - n * s, z: z + v * s + n * c, rx: t, m, ...o });
  for (const k of [-1, 1]) {
    g.torus(0.172, 0.0185, 0x1a1c20, at(0, 0, 0, T.plastic, { rz: (k > 0 ? 0 : P) - 0.72 }), 7, 9, 1.44);
    for (const a of [-0.72, 0.72]) g.sphere(0.0185, 0x1a1c20, at(k * Math.cos(a) * 0.172, Math.sin(a) * 0.172, 0, T.plastic), 7, 5);
    g.rbox(0.11, 0.03, 0.016, 0.006, 0xaab0b6, at(k * 0.108, 0.012, 0.004, T.metal)).rbox(0.115, 0.013, 0.014, 0.005, 0xaab0b6, at(k * 0.098, -0.062, 0.004, T.metal, { rz: -k * 0.46 }));
  }
  g.rbox(0.125, 0.092, 0.042, 0.018, 0x24262b, at(0, -0.006, 0.006, T.plastic)).cyl(0.014, 0.014, 0.006, 0xd5d9dd, at(0, 0.006, -0.016, T.metal, { rx: t + P / 2 }), 10)
    .rbox(0.075, 0.075, 0.2, 0.02, 0x15161a, at(0, -0.004, 0.12, T.plastic));
}
// Seats, dashboard and steering yoke (left-hand drive: the driver sits on +x). c: seat colour; wy: the yoke's height (where
// the driver's hands are, people.js: 43 cm over the cushion and 37 cm before the hips); base: the foot of the windscreen (z, y),
// up to which the dash reaches (v57: before, it was a beam with a gap in front of it); shelf: under the rear window (the
// wheel arches showed through it) [width, depth, y, z, tilt].
export function cabin(g, { sy, fz, rz = [], dz, dy, w, c, wy = sy + 0.43, base: [bz, by], shelf }) {
  const n = g.vc;
  const seat = (x, z, bw) => {
    g.rbox(bw, 0.12, 0.5, 0.05, c, { x, y: sy - 0.06, z, m: T.plain })
      .rbox(bw, 0.62, 0.13, 0.05, c, { x, y: sy + 0.26, z: z - 0.27, rx: -0.2, m: T.plain });
    for (const hx of bw > 0.6 ? [-0.36, 0.36] : [0]) g.rbox(0.26, 0.16, 0.1, 0.04, c, { x: x + hx, y: sy + 0.66, z: z - 0.36, rx: -0.2, m: T.plain });
  };
  seat(0.38, fz, 0.5); seat(-0.38, fz, 0.5);
  for (const z of rz) seat(0, z, w * 1.75);
  g.rbox(w * 2, 0.22, 0.55, 0.08, 0x1b1d21, { y: dy - 0.11, z: dz, m: T.plastic })
    .rbox(0.22, 0.22, 0.75, 0.05, 0x1b1d21, { y: sy - 0.08, z: fz + 0.15, m: T.plastic });
  const z0 = dz + 0.1, y0 = dy - 0.012, a = Math.atan2(y0 - by, bz - z0);
  g.box(w * 2.12, 0.02, Math.hypot(bz - z0, y0 - by), 0x1b1d21, { y: (y0 + by) / 2, z: (z0 + bz) / 2, rx: a, m: T.plastic });
  if (shelf) g.box(shelf[0], 0.02, shelf[1], 0x1b1d21, { y: shelf[2], z: shelf[3], rx: shelf[4], m: T.plain });
  yoke(g, 0.38, wy, fz + 0.37);
  g.dry(n);
}

// The three house cars. Each returns geometries for the paint shell, the glass, the trim (wheel arches, bumpers,
// mirrors, cabin), the head and tail lights, plus seat spots for the people (cushion tops) and the half size.
export function carKit(kind) {
  const g = new GB(), hl = new GB(), tl = new GB(), mir = [new GB(), new GB()];
  let st, clad = 2, seats, hw = 0.98, len, cab, doors, wh;
  if (kind === 'sedan') {
    st = [[2.38, 0.8, 0.35, 0.64, 1], [2.3, 0.9, 0.3, 0.71, 1], [2.0, 0.94, 0.28, 0.78, 1], [1.45, 0.955, 0.27, 0.86, 0.98, 2],
      [1.08, 0.96, 0.27, 1.05, 0.9, 2, -0.1], [0.72, 0.965, 0.27, 1.29, 0.8, 3, -0.3], [0.38, 0.97, 0.27, 1.41, 0.78, 1],
      [-0.12, 0.97, 0.27, 1.44, 0.77], [-0.26, 0.97, 0.27, 1.44, 0.77, 1], [-0.95, 0.965, 0.27, 1.39, 0.79, 2, 0.28],
      [-1.5, 0.955, 0.27, 1.13, 0.86], [-1.92, 0.94, 0.28, 1.0, 0.94], [-2.25, 0.9, 0.3, 0.93, 1], [-2.38, 0.81, 0.34, 0.86, 1]];
    wh = [0.34, 0.24, 0xb9c0c7, 0.835, 1.48, -1.46, 0.955, 0.27];
    // (v57: the seats 11 cm lower: a tall driver's head came through the roof)
    cab = { sy: 0.39, fz: 0.02, rz: [-0.88], dz: 0.78, dy: 0.93, w: 0.8, c: 0x2a2c31, base: [1.44, 0.835], shelf: [1.6, 0.36, 1.02, -1.34, 0.24] };
    seats = [[0.38, 0.39, 0.02], [-0.38, 0.39, 0.02], [0.38, 0.39, -0.88], [-0.38, 0.39, -0.88]];
    doors = [[1.08, -0.12], [-0.26, -0.95]];
    for (const s of [-1, 1]) {
      hl.rbox(0.42, 0.05, 0.1, 0.02, 0xffffff, { x: s * 0.57, y: 0.69, z: 2.29, ry: -s * 0.24 });
      mir[s < 0 ? 1 : 0].rbox(0.09, 0.07, 0.17, 0.02, 0x15171a, { x: s * 0.99, y: 1.03, z: 0.66 });
    }
    tl.rbox(1.55, 0.06, 0.05, 0.02, 0xff2040, { y: 0.9, z: -2.35 });
    len = 2.38;
  } else if (kind === 'van') {
    st = [[2.5, 0.82, 0.37, 0.72, 1], [2.4, 0.92, 0.33, 0.82, 1], [2.05, 0.96, 0.31, 0.94, 1], [1.7, 0.975, 0.31, 1.06, 0.97, 2],
      [1.3, 0.98, 0.31, 1.38, 0.9, 2, -0.15], [1.16, 0.98, 0.31, 1.508, 0.888, 2, -0.218], [0.95, 0.98, 0.31, 1.7, 0.87, 3, -0.32], [0.55, 0.98, 0.31, 1.82, 0.86, 1],
      [0.1, 0.98, 0.31, 1.84, 0.86], [-0.04, 0.98, 0.31, 1.84, 0.86, 1], [-1.0, 0.98, 0.31, 1.84, 0.86], [-1.14, 0.98, 0.31, 1.84, 0.86, 1],
      [-1.98, 0.98, 0.31, 1.82, 0.87, 2], [-2.4, 0.95, 0.33, 1.52, 0.9], [-2.52, 0.86, 0.37, 1.18, 0.93]];
    wh = [0.36, 0.25, 0xc9ced3, 0.855, 1.6, -1.58, 0.978, 0.31];
    cab = { sy: 0.66, fz: 0.42, rz: [-0.46, -1.36], dz: 1.16, dy: 1.14, w: 0.82, c: 0x463d36, base: [1.69, 1.035], shelf: [1.66, 0.62, 1.18, -2.06] };
    seats = [[0.38, 0.66, 0.42], [-0.38, 0.66, 0.42], [0.38, 0.66, -0.46], [-0.38, 0.66, -0.46], [0.36, 0.66, -1.36], [-0.36, 0.66, -1.36]];
    doors = [[1.16, 0.1], [-0.04, -1.0, 1]];
    for (const s of [-1, 1]) {
      hl.rbox(0.44, 0.12, 0.08, 0.03, 0xffffff, { x: s * 0.6, y: 0.8, z: 2.4, ry: -s * 0.3 });
      tl.rbox(0.09, 0.62, 0.06, 0.02, 0xff2040, { x: s * 0.86, y: 1.2, z: -2.42 });
      mir[s < 0 ? 1 : 0].rbox(0.09, 0.1, 0.19, 0.02, 0x15171a, { x: s * 1.02, y: 1.25, z: 1.0 });
      g.rbox(0.05, 0.04, 3.2, 0.015, 0x2a2d31, { x: s * 0.66, y: 1.86, z: -0.5, m: T.metal }); // roof rails
    }
    len = 2.52;
  } else {
    // an electric crew-cab pickup: tall square nose with a light bar, black cladding, a covered bed
    clad = 4; hw = 1.03;
    st = [[2.72, 0.9, 0.46, 0.96, 1], [2.62, 0.99, 0.41, 1.06, 1], [2.25, 1.0, 0.4, 1.15, 1], [1.5, 1.0, 0.4, 1.23, 0.98, 2],
      [1.12, 1.0, 0.4, 1.58, 0.9, 2, -0.15], [0.8, 1.0, 0.4, 1.86, 0.86, 3, -0.28], [0.45, 1.0, 0.4, 1.93, 0.85, 1],
      [-0.02, 1.0, 0.4, 1.93, 0.85], [-0.16, 1.0, 0.4, 1.93, 0.85, 1], [-0.88, 1.0, 0.4, 1.91, 0.86, 2, 0.04],
      [-1.06, 1.0, 0.4, 1.25, 0.99, 4], [-2.62, 1.0, 0.41, 1.25, 0.99, 4], [-2.74, 0.96, 0.44, 1.2, 1, 4]];
    wh = [0.42, 0.3, 0x646b74, 0.86, 1.74, -1.8, 1, 0.4];
    cab = { sy: 0.8, fz: 0.22, rz: [-0.6], dz: 1.0, dy: 1.3, w: 0.84, c: 0x6a4f34, base: [1.49, 1.205] };
    seats = [[0.38, 0.8, 0.22], [-0.38, 0.8, 0.22], [0.38, 0.8, -0.6], [-0.38, 0.8, -0.6]];
    doors = [[1.12, -0.02], [-0.16, -0.88]];
    hl.rbox(1.86, 0.05, 0.05, 0.02, 0xffffff, { y: 1.02, z: 2.71 });
    for (const s of [-1, 1]) {
      hl.rbox(0.3, 0.1, 0.05, 0.03, 0xffffff, { x: s * 0.7, y: 0.86, z: 2.7 });
      mir[s < 0 ? 1 : 0].rbox(0.1, 0.12, 0.2, 0.02, 0x15171a, { x: s * 1.05, y: 1.36, z: 0.84 });
      g.rbox(0.06, 0.05, 1.5, 0.015, 0x1c1e22, { x: s * 0.97, y: 1.27, z: -1.84, m: T.plastic }); // bed rails
    }
    tl.rbox(0.08, 0.5, 0.05, 0.02, 0xff2040, { x: -0.92, y: 0.98, z: -2.75 }).rbox(0.08, 0.5, 0.05, 0.02, 0xff2040, { x: 0.92, y: 0.98, z: -2.75 });
    g.rbox(1.6, 0.16, 0.18, 0.04, 0x1c1e22, { y: 0.56, z: 2.65, m: T.plastic }).rbox(0.5, 0.06, 0.06, 0.02, 0x8d949b, { y: 0.5, z: -2.8, m: T.metal });
    len = 2.74;
  }
  const well = wheels(g, wh, 1), [wr, ww, rim, wx, zf, zr] = wh;
  // the cabin, and the screens on the dash, the big one and the driver's behind the yoke (they glow dimly with the headlights)
  cabin(g, cab);
  hl.box(0.28, 0.15, 0.014, 0x0a3a52, { y: cab.dy + 0.07, z: cab.dz - 0.2, rx: 0.3 }).box(0.24, 0.055, 0.012, 0x0a3a52, { x: 0.38, y: cab.dy + 0.03, z: cab.dz - 0.19, rx: 0.3 });
  const [body, glass] = loft(st, clad, doors, mir.map((m, i) => [m.build(), i]));
  return { body, glass, trim: g.build(), head: hl.build(), tail: tl.build(), seats, hw, hl: len, doors, well, wheel: tyre(new GB(), 0, 0, 0, 1, wr, ww, rim).build(), wr, wp: [[-wx, zf], [wx, zf], [-wx, zr], [wx, zr]], wb: zf - zr };
}

