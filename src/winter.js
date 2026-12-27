// Christmas edition (v35, v36): the streets in a blizzard. Snow builds up on the roads through a blizzard night (and on
// the sidewalks and driveways, until the residents shovel them the next day); once it lies, a snowplough comes into
// town along Cinnamon Street, works every street both ways (each street's run out to the edge of town ending in a
// three-point turn), pushes the snow into banks along the curbs and leaves up East Street. Purr leaves paw prints in the
// snow, and the falling snow fills them in.
// The snow map (XU.uSnowM, 1 m texels over the town, read by the world shader) holds per texel the build-up at the
// moment the plough last cleared it (R: the snow lying there is the build-up since) and the height of a snowbank (G).
// The banks are one mesh of strips along the road edges, raised in its vertex shader from G. (v47) The warm air rising
// out of the sewer grates keeps the ground round each one bare (about 1.5 to 2 m, wet; drawn by the world shader in
// gfx.js; no paw prints there), and (v48) melts away the snow the plough piles on a grate within two or three hours of
// the day. (v49) SEWER ↓ works on every grate; on one with snow on it Purr first clears it, a deep pile with a small stick
// of dynamite, a thin layer with his laser (startDig); coming up through one, his laser melts it from below. Steam rises
// from the grates day and night (ambient.js). The plough flattens rats,
// brakes and honks for Purr, waits at a junction for a car crossing it; cars keep back from it and wait while it turns.
import { BufferGeometry, Float32BufferAttribute, DataTexture, RGFormat, LinearFilter, Mesh, CircleGeometry, Matrix4, PlaneGeometry, ShaderMaterial, CustomBlending, ZeroFactor, SrcColorFactor, OneFactor } from 'three';
import { GB } from './geo.js';
import { T, worldMat, glowMat, fxMat, hdr, XU, puffMat } from './gfx.js';
import { tyre, cabin, glassMat } from './cars.js';
import { Inst, PITCH, YAW } from './render.js';
import { SHARED } from './models.js';
import { isRoad } from './world.js';
import { pawTexture } from './water.js';
import { lin } from './people.js';
import { UPPER_Z, LOWER_Z, WEST_X, EAST_X, CUL, GRATES } from './config.js';
import { clamp, damp, hyp, angDiff } from './util.js';
import { ploughSound } from './audio.js';

const P = Math.PI, MX = 256, MZ = 192, X0 = -128, Z0 = -96, WR = 0.5, WB = 5.1;
const cell = (x, z) => { const i = Math.floor(x - X0), j = Math.floor(z - Z0); return i >= 0 && j >= 0 && i < MX && j < MZ ? j * MX + i : -1; };
// The plough's tour: in from the east along Cinnamon Street, every street both ways in the lane 2.4 m right of the middle
// (its blade and wing clear from the middle to the curb), each street's run to the edge of town ending in a three-point
// turn, and out to the north up East Street. Steps: K on to (x or z) and turn round there; L / R turn left / right into
// the lane at; S straight on to.
const TOUR = 'K-100 L-77.6 K-70 K70 L31.6 K-100 K100 L79.6 K70 K-70 L-31.6 K100 L79.6 R31.6 R-77.6 R-31.6 L84.4 S-300';
const BOX = [[WEST_X, UPPER_Z], [EAST_X, UPPER_Z], [WEST_X, LOWER_Z], [EAST_X, LOWER_Z]];
// The tour as points about half a metre apart: X, Z; V the top speed there (11 m/s in town, 20 out of it, negative:
// reversing at 2.2); K a three-point turn; B the junction it is in (1..4); S the distance along; Y the way the truck
// faces after each point; F the speed it may do there (by the curve, stopping where it changes direction, and braking
// in time for both). On the west street the lanes swing out round the cul-de-sac island to pass it on the east (Purr's
// van stands on the west side of the circle).
function route() {
  const X = [], Z = [], V = [], K = [];
  let x = 300, z = -36.4, h = -P / 2, kt = 0;
  const put = (m) => {
    const w = Math.abs(x - CUL.x) < 3 && Math.abs(z - CUL.z) < 14 && Math.abs(Math.cos(h)) > 0.9;
    X.push(x + (w ? ((CUL.x + 9.5 - x) * (1 + Math.cos((P * (z - CUL.z)) / 14))) / 2 : 0)); Z.push(z);
    V.push(m < 0 ? -2.2 : Math.abs(x) < 110 && Math.abs(z) < 80 ? 11 : 20); K.push(kt);
  };
  const line = (d) => { const n = Math.ceil(d / 0.5), a = (Math.sin(h) * d) / n, b = (Math.cos(h) * d) / n; for (let i = 0; i < n; i++) { x += a; z += b; put(1); } };
  // turning by a on radius r: s 1 to the left, -1 to the right; m -1 reversing
  const arc = (r, s, m, a) => { const k = r * s * m, cx = x + Math.cos(h) * k, cz = z - Math.sin(h) * k, h0 = h, n = Math.ceil((r * a) / 0.5); for (let i = 1; i <= n; i++) { h = h0 + (s * a * i) / n; x = cx - Math.cos(h) * k; z = cz + Math.sin(h) * k; put(m); } };
  put(1);
  for (const st of TOUR.split(' ')) {
    const t = st[0], ax = Math.abs(Math.sin(h)) > 0.5, d = (+st.slice(1) - (ax ? x : z)) * Math.sign(ax ? Math.sin(h) : Math.cos(h));
    // (a three-point turn: forward on full left lock across the road, back on right lock, forward on left lock into
    // the other lane, 4.8 m across)
    if (t === 'K') { line(d); kt = 1; arc(6.5, 1, 1, 1.309); arc(6.5, 1, -1, 0.6428); arc(6.5, 1, 1, 1.1898); kt = 0; }
    else if (t === 'S') line(d);
    else { const r = t === 'L' ? 9 : 6.5; line(d - r); arc(r, t === 'L' ? 1 : -1, 1, P / 2); }
  }
  const n = X.length, S = new Float32Array(n), Y = new Float32Array(n), F = new Float32Array(n), B = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (i) S[i] = S[i - 1] + hyp(X[i] - X[i - 1], Z[i] - Z[i - 1]);
    Y[i] = i < n - 1 ? Math.atan2(X[i + 1] - X[i], Z[i + 1] - Z[i]) + (V[i + 1] < 0 ? P : 0) : Y[i - 1];
    B[i] = 1 + BOX.findIndex(([bx, bz]) => Math.abs(X[i] - bx) < 7 && Math.abs(Z[i] - bz) < 7);
  }
  for (let i = n - 1; i >= 0; i--) {
    const c = i && i < n - 1 ? Math.abs(angDiff(Y[i - 1], Y[i])) / Math.max(S[i + 1] - S[i], 0.01) : 0;
    F[i] = Math.min(Math.abs(V[i]), i && i < n - 1 && V[i] < 0 !== V[i + 1] < 0 ? 0.5 : Math.sqrt(1.7 / Math.max(c, 1e-4)), i < n - 1 ? Math.sqrt(F[i + 1] ** 2 + 4 * (S[i + 1] - S[i])) : 20);
  }
  return { X, Z, V, K, B, S, Y, F };
}
// wheels [x, z, width]: the steered front pair and the tandem's dual wheels
// a car's outline for inWay: across (x its half-width), along (x its half-length): the four corners and the middles of its ends
const EDGE = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]];
// (v51) the truck's outline for give, [along, across to its right] from its middle: rear, middle, cab, blade, the wing
const HULL = [[-4.6, -1.4], [-4.6, 1.4], [-4.6, 0], [0, -1.4], [0, 1.4], [3, -1.4], [3, 1.4], [6, -1.4], [6, 1.4], [6, 0], [1.5, 2.3]];
const WHEELS = [[1.02, 2.9, 0.34], [-1.02, 2.9, 0.34], [0.98, -1.5, 0.6], [-0.98, -1.5, 0.6], [0.98, -2.85, 0.6], [-0.98, -2.85, 0.6]];
const OR = 0xe86f17, OD = 0xc45a0e, DK = 0x24262a, BL = 0xf2b21c, CH = 0xb8bdc3;
// the driver: hi-vis jacket, navy work trousers, a dark beanie (people.js: a resident's record)
const DRIVER = [lin(0xc8956c), lin(0x2e1d12), lin(0xc8dc2a), lin(0x24324e), 1, 0, 5, 0, 0, 0, lin(0x2b2f3a), 0, 0];
// a mouldboard's side profile (z, y): the cutting edge at the front, the face curving back and its top curling forward
const MOULD = [[0, 0], [-0.16, 0.35], [-0.2, 0.68], [-0.1, 0.98], [0.12, 1.16], [0.07, 1.2], [-0.17, 1.03], [-0.28, 0.68], [-0.24, 0.32], [-0.08, 0]];

// A municipal plough truck, nose to +z (its right side at -x): orange cab and dump body with the salt load, chrome
// grille, stack and tank, an angled front blade on its push frame with marker rods, a wing plough out to the right,
// a spreader at the back. The cab has glass all round its window line: inside, the dark cab floor at the sills, the
// seats, dashboard and wheel (and the driver, drawn with the residents). Lights, glass and the turning parts are
// geometries of their own.
function truckKit() {
  const b = new GB(), hl = new GB(), tl = new GB(), am = [new GB(), new GB()], rl = new GB(), gl = new GB(), cb = new GB(), M = { m: T.metal }, G = { m: T.gloss };
  b.box(1.0, 0.3, 7.4, DK, { y: 0.75, z: 0.05, ...M }).rbox(2.5, 0.34, 0.28, 0.04, DK, { y: 0.78, z: 3.95, ...M })
    .rbox(1.95, 0.9, 1.6, 0.14, OR, { y: 1.45, z: 3.1, ...G }).box(1.35, 0.66, 0.05, 0x15171a, { y: 1.38, z: 3.91, m: T.plastic })
    .rbox(2.36, 0.74, 1.95, 0.1, OR, { y: 1.67, z: 1.33, ...G }).rbox(2.36, 0.16, 1.95, 0.07, OR, { y: 2.74, z: 1.33, ...G }).box(2.3, 0.64, 0.1, OR, { y: 2.35, z: 0.42, ...G })
    .cyl(0.075, 0.075, 1.5, CH, { x: -1.0, y: 2.35, z: 0.2, ...M }, 10).cyl(0.3, 0.3, 1.1, CH, { x: 1.12, y: 0.8, z: 0.75, rx: P / 2, ...M }, 14)
    // the dump body, its cab shield, the load of salt and grit heaped in it, the tailgate, the spreader
    .box(2.4, 0.12, 4.2, OR, { y: 1.38, z: -1.45, ...G }).rbox(2.4, 1.6, 0.1, 0.03, OR, { y: 2.18, z: 0.6, ...G }).box(2.4, 0.06, 0.8, OR, { y: 2.98, z: 1.0, ...G })
    .rbox(2.4, 1.2, 0.1, 0.03, OR, { y: 2.0, z: -3.55, ...G }).box(2.2, 0.06, 4.0, 0x8c7d68, { y: 2.38, z: -1.45, m: T.dirt })
    .sphere(1, 0x8c7d68, { y: 2.32, z: -1.25, sx: 1.05, sy: 0.24, sz: 1.8, m: T.dirt }, 12, 6)
    .rbox(0.7, 0.4, 0.55, 0.04, DK, { y: 0.95, z: -3.95, ...M });
  for (let k = 0; k < 4; k++) b.box(1.3, 0.04, 0.03, CH, { y: 1.15 + k * 0.15, z: 3.94, ...M });
  // inside (no snow falls in there): the cab floor at the sills, the seats, dashboard and wheel (the driver is one of
  // the residents' figures, see crew)
  cabin(cb.box(2.2, 0.02, 1.8, 0x34363a, { y: 2.05, z: 1.33 }), { sy: 1.98, fz: 1.1, dz: 1.86, dy: 2.12, w: 1.05, c: 0x5a5d63, wy: 2.13, base: [2.24, 2.07] });
  gl.box(2.12, 0.62, 0.03, 0, { y: 2.35, z: 2.27, rx: -0.12 });
  for (const y of [2.05, 2.65]) b.box(2.16, 0.045, 0.05, 0x0c0d0f, { y, z: 2.27 - (y - 2.35) * 0.12, m: T.plastic });
  for (const s of [-1, 1]) {
    b.rbox(0.42, 0.12, 1.25, 0.04, DK, { x: s * 1.06, y: 1.08, z: 2.9, m: T.plastic }).box(0.1, 0.64, 0.1, OR, { x: s * 1.13, y: 2.35, z: 2.24, ...G })
      .box(0.06, 0.5, 0.2, 0x111214, { x: s * 1.42, y: 2.25, z: 2.12, m: T.plastic }).rbox(0.1, 1.2, 4.2, 0.03, OR, { x: s * 1.15, y: 2.0, z: -1.45, ...G })
      .box(0.14, 0.08, 4.25, OD, { x: s * 1.17, y: 2.62, z: -1.45, ...G }).box(0.14, 0.16, 0.6, DK, { x: s * 0.62, y: 0.62, z: 4.25, ...M }).cyl(0.025, 0.025, 0.55, DK, { x: s * 0.82, y: 2.15, z: 3.55 }, 6);
    gl.box(0.03, 0.6, 1.72, 0, { x: s * 1.165, y: 2.35, z: 1.36 });
    for (const y of [2.05, 2.65]) b.box(0.05, 0.045, 1.76, 0x0c0d0f, { x: s * 1.17, y, z: 1.36, m: T.plastic });
    for (let k = 0; k < 4; k++) b.box(0.06, 1.15, 0.08, OD, { x: s * 1.22, y: 2.0, z: -3.2 + k * 1.15, ...G });
    hl.rbox(0.32, 0.16, 0.05, 0.02, 0xffffff, { x: s * 0.72, y: 1.62, z: 3.92 }).rbox(0.28, 0.18, 0.08, 0.03, 0xffffff, { x: s * 0.82, y: 2.48, z: 3.6 });
    tl.box(0.14, 0.14, 0.04, 0xff2a2a, { x: s * 1.1, y: 2.45, z: -3.62 });
    am[s > 0 ? 0 : 1].rbox(0.8, 0.14, 0.26, 0.04, 0xffa21a, { x: s * 0.42, y: 2.93, z: 1.75 }).cyl(0.09, 0.1, 0.16, 0xffa21a, { x: s * 1.08, y: 2.72, z: -3.4 }, 10);
  }
  // the front blade (4 m, angled to throw the snow right) with its steel edge and marker rods, and the snow rolling
  // along its face (drawn as deep as the snow it meets)
  const bl = new GB().ext(MOULD, 4, BL, G, 0.02, 8).box(4, 0.12, 0.07, 0x34373c, { y: 0.06, ...M });
  for (const s of [-1, 1]) bl.cyl(0.02, 0.02, 1.1, 0x111214, { x: s * 1.95, y: 1.7, z: -0.25 }, 6).sphere(0.06, BL, { x: s * 1.95, y: 2.27, z: -0.25 }, 8, 6);
  for (let k = 0; k < 11; k++) rl.sphere(0.34 + (k % 3) * 0.05, 0xf2f5fa, { x: 1.85 - k * 0.37, y: 0.08, z: 0.3, sx: 1.2, sy: 0.55, sz: 0.85 }, 7, 4);
  b.merge(bl.transform(-0.38, 0.4, 5.05)); rl.transform(-0.38, 0.4, 5.05);
  // the wing plough out on the right, on its strut
  b.merge(new GB().ext(MOULD.map(([z, y]) => [z * 0.7, 0.12 + y * 0.62]), 2.3, BL, G, 0.02, 6).transform(-0.456, -2.3, 0.9)).box(0.85, 0.1, 0.12, DK, { x: -1.5, y: 0.75, z: 1.25, ry: 0.4, ...M });
  // (the glass shader's door attribute, none here)
  const glass = gl.build();
  glass.setAttribute('aDoor', new Float32BufferAttribute(new Float32Array(glass.attributes.position.count * 3), 3));
  return { body: b.build(), cab: cb.build(), glass, head: hl.build(), tail: tl.build(), am: am.map((g) => g.build()), roll: rl.build(), front: tyre(new GB(), 0, 0, 0, 1, WR, 0.34, 0xd8dadc).build(), duals: tyre(new GB(), 0, 0, 0, 1, WR, 0.6, 0xd8dadc).build() };
}

// The snowbanks: strips along the road edges (points about 1 m apart: [x, z, nx, nz], n pointing from the road to the
// curb), seven vertices across. Each vertex keeps its spot on the centre line (x, z), how far across it is (y: -1 road
// side .. 1 curb side), and the way out plus how far from a strip's end (normal: nx, end taper, nz). The vertex shader
// raises a mound from the bank height in the snow map: as wide as it is tall, lumpy, dirtier at the foot (and where
// there is no bank, the strip is out of sight under the ground; it is always drawn, so its shader is ready at boot).
const BANK_V = /* glsl */`
vec2 bC = position.xz, bN = normal.xz, bA = vec2(-bN.y, bN.x), bU = (bC - uSnowB.xy) * uSnowB.zw;
float bT = position.y, bE = normal.y * (0.85 + 0.3 * fract(sin(dot(bC, vec2(12.9898, 78.233))) * 43758.5453));
float bH = textureLod(uSnowM, bU, 0.0).g * bE, bD = (textureLod(uSnowM, bU + bA * uSnowB.zw, 0.0).g - textureLod(uSnowM, bU - bA * uSnowB.zw, 0.0).g) * 0.5 * bE;
float bW = sqrt(bH) * 1.1 + 1e-3, bQ = 1.0 - bT * bT;
vec3 bP = vec3(bC.x + bN.x * bT * bW, bH * bQ * (0.86 + 0.28 * fract(sin(dot(bC, vec2(4.1, 7.3)) + bT * 17.0) * 9431.7)) + 0.02 - step(bH, 0.004) * 2.0, bC.y + bN.y * bT * bW);
vec3 objectNormal = normalize(vec3(bN.x, 0.0, bN.y) * (2.0 * bH * bT / bW) - vec3(bA.x, 0.0, bA.y) * (bD * bQ) + vec3(0.0, 1.0, 0.0));`;
function bankMesh(houses) {
  const L = [], line = (fixed, a, b, alongX, nx, nz) => {
    const n = Math.round(b - a), p = [];
    for (let k = 0; k <= n; k++) { const t = a + ((b - a) * k) / n; p.push(alongX ? [t, fixed, nx, nz] : [fixed, t, nx, nz]); }
    L.push(p);
  };
  // the avenues, broken at the cross streets and at every driveway
  for (const az of [UPPER_Z, LOWER_Z]) for (const s of [-1, 1]) {
    const gaps = houses.filter((h) => h.aveZ === az && h.facing === -s).map((h) => h.park.x).sort((p, q) => p - q);
    for (const [a0, b0] of [[-128, -86.5], [-73.5, 75.5], [88.5, 128]]) {
      let a = a0;
      for (const g of [...gaps.filter((g) => g > a0 && g < b0), b0 + 2.2]) { if (g - 2.2 - a > 2) line(az + s * 5.45, a, g - 2.2, true, 0, s); a = g + 2.2; }
    }
  }
  // the cross streets, broken at the avenues (and on the west street at the cul-de-sac), and the east side of the circle
  for (const cx of [WEST_X, EAST_X]) for (const s of [-1, 1]) for (const [a, b] of cx === WEST_X ? [[-96, -40.5], [-27.5, -12.9], [12.9, 27.5], [40.5, 96]] : [[-96, -40.5], [-27.5, 27.5], [40.5, 96]]) line(cx + s * 5.45, a, b, false, s, 0);
  L.push(Array.from({ length: 31 }, (_, k) => { const a = -1.14 + (2.28 * k) / 30; return [CUL.x + 13.1 * Math.cos(a), CUL.z + 13.1 * Math.sin(a), Math.cos(a), Math.sin(a)]; }));
  line(GRATES[6].z, GRATES[6].x - 3, GRATES[6].x + 3, true, 0, 1); // (v58) the drift on the entrance in the greenbelt
  const pos = [], nor = [], col = [], idx = [];
  let v = 0;
  for (const p of L) {
    // (wound so the mound faces up: along x n turns left)
    if ((p[1][1] - p[0][1]) * p[0][2] - (p[1][0] - p[0][0]) * p[0][3] < 0) p.reverse();
    const n = p.length;
    p.forEach(([x, z, nx, nz], k) => {
      for (let j = 0; j < 7; j++) { const t = j / 3 - 1, d = 0.66 + 0.34 * (1 - t * t); pos.push(x, t, z); nor.push(nx, Math.min(1, k / 2, (n - 1 - k) / 2), nz); col.push(0.82 * d, 0.83 * d, 0.86 * d); }
      if (k) for (let j = 0; j < 6; j++) { const a = v + (k - 1) * 7 + j; idx.push(a, a + 7, a + 1, a + 1, a + 7, a + 8); }
    });
    v += n * 7;
  }
  const g = new BufferGeometry();
  // (in the smooth concrete layer: grey and grainy where the snow has not settled, like road grit and slush)
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3)); g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setAttribute('aMat', new Float32BufferAttribute(new Float32Array(v).fill(T.concrete), 1)); g.setIndex(idx);
  const m = worldMat(), ob = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    ob(sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D uSnowM; uniform vec4 uSnowB;').replace('#include <beginnormal_vertex>', BANK_V).replace('#include <begin_vertex>', 'vec3 transformed = bP;');
    // (v47: all snow on top, however high; it had patches of grey there, in the concrete layer's rule for walls and steps.
    // v48: wet slush where it melts over a grate)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#define BANK\n#include <common>');
  };
  m.customProgramCacheKey = () => 'bank';
  const mesh = new Mesh(g, m);
  mesh.receiveShadow = true; mesh.frustumCulled = false;
  return mesh;
}
// Paw prints: soft hollows multiplied onto the snow, a blue shadow in the print and its rim a little lighter, as deep
// as vA (the falling snow fills them in). The mask is read at a fixed blur, so a far print keeps its shape.
function pawMat() {
  return new ShaderMaterial({ transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, uniforms: { map: { value: pawTexture() } },
    vertexShader: 'varying vec2 vUv; varying float vA; void main(){ vUv = uv; vA = instanceColor.r; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vUv; varying float vA; void main(){ float m = textureLod(map, vUv, 1.0).a, r = textureLod(map, vUv, 2.6).a, a = pow(vA, 0.7); gl_FragColor = vec4(1.0 - vec3(0.56, 0.5, 0.34) * m * a + max(r - m, 0.0) * 0.3 * a, 1.0); }' });
}

export class Winter {
  constructor(G) {
    this.G = G; this.mA = new Matrix4(); this.mB = new Matrix4(); this.Q = route();
    const R = G.R;
    this.data = new Uint8Array(MX * MZ * 2);
    this.road = new Uint8Array(MX * MZ).map((_, k) => (isRoad(X0 + (k % MX) + 0.5, Z0 + Math.floor(k / MX) + 0.5) ? 1 : 0));
    const tx = (this.tex = new DataTexture(this.data, MX, MZ, RGFormat));
    tx.magFilter = tx.minFilter = LinearFilter; tx.needsUpdate = true;
    XU.uSnowM.value = tx;
    this.banks = bankMesh(G.houses);
    R.surface.add(this.banks);
    // the plough: instanced (paint and chrome, glass, lights, the amber bar's two halves, wheels, the snow on the
    // blade, flung snow), the amber flashes and headlight pool on the snow (additive discs, brightest at the middle),
    // and Purr's paw prints
    const K = truckKit(), lit = { shadow: true, receive: true }, disc = new CircleGeometry(1, 20).rotateX(-P / 2), n = disc.attributes.position.count;
    disc.setAttribute('color', new Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (i < 3 ? 1 : 0)), 3));
    this.body = new Inst(K.body, SHARED.near, 1, R.surface, lit);
    this.cab = new Inst(K.cab, SHARED.char, 1, R.surface);
    this.glass = new Inst(K.glass, glassMat(), 1, R.surface);
    this.head = new Inst(K.head, glowMat({ color: hdr(0xffffff, 1) }), 1, R.surface, { colors: true });
    this.tail = new Inst(K.tail, glowMat({ color: hdr(0xffffff, 1) }), 1, R.surface, { colors: true });
    this.am = K.am.map((g) => new Inst(g, glowMat({ color: hdr(0xffffff, 1) }), 1, R.surface, { colors: true }));
    this.wf = new Inst(K.front, SHARED.near, 2, R.surface, lit);
    this.wd = new Inst(K.duals, SHARED.near, 4, R.surface, lit);
    this.roll = new Inst(K.roll, SHARED.near, 1, R.surface, lit);
    this.puff = new Inst(new GB().ico(0.14, 0xf4f7fb, {}, 0).build(), SHARED.lit, 120, R.surface, {});
    this.dec = new Inst(disc, fxMat({ vertexColors: true, toneMapped: false }), 2, R.surface, { colors: true });
    this.dec.mesh.renderOrder = 2;
    this.paws = new Inst(new PlaneGeometry(0.19, 0.19).rotateX(-P / 2), pawMat(), 380, R.surface, { colors: true });
    // (v49) puffs of snow powder and steam: the snow blasted or melted off a grate (white by day, grey at night)
    const sg = new PlaneGeometry(1, 1); sg.rotateX(-PITCH); sg.rotateY(YAW);
    this.pm = puffMat(5);
    this.pf = new Inst(sg, this.pm, 48, R.surface, { colors: true });
    this.all = [this.body, this.cab, this.glass, this.head, this.tail, ...this.am, this.wf, this.wd, this.roll, this.puff, this.dec, this.paws, this.pf];
    this.t = { on: false, i: 0, u: 0, x: 1e4, z: 1e4, yaw: 0, speed: 0, spin: 0, steer: 0, load: 0, honk: 0, wait: 0, pause: 0, line: [0, 0, 0, 0], claim: 0, way: new Set() };
    this.trucks = [this.t];
    // (v48) the texels the grates' warm air reaches: warmF 1 within 1.4 m of a grate, falling to 0 at 3.2 m
    this.warmK = []; this.warmF = []; this.warmG = [];
    for (const g of G.grates) for (let j = Math.floor(g.z - 3.2); j <= g.z + 3.2; j++) for (let i = Math.floor(g.x - 3.2); i <= g.x + 3.2; i++) {
      const u = clamp((hyp(i + 0.5 - g.x, j + 0.5 - g.z) - 1.4) / 1.8, 0, 1), k = cell(i + 0.5, j + 0.5);
      if (k >= 0 && u < 1) { this.warmK.push(k); this.warmF.push(1 - u * u * (3 - 2 * u)); this.warmG.push(g.id); }
    }
    this.warmA = new Float32Array(this.warmK.length);
    this.reset();
  }
  reset() {
    this.data.fill(0); this.tex.needsUpdate = true;
    this.acc = this.walk = 0; this.shift = false; this.melt = 1; this.up = 0; this.time = 0;
    this.spray = []; this.prints = []; this.step = 0; this.warmA.fill(0); this.puffs = []; this.job = null;
    Object.assign(this.t, { on: false, wait: 8, x: 1e4, z: 1e4, speed: 0, load: 0, claim: 0 }); this.t.way.clear();
  }
  near(x, z, r) { const t = this.t; return t.on && hyp(t.x - x, t.z - z) < r; }
  // The driver (drawn with the residents, from evs.render): seated low enough for his head to clear the roof, both hands
  // on the yoke (a stride of -2, people.js).
  crew(E) { const t = this.t, c = Math.cos(t.yaw), s = Math.sin(t.yaw); if (t.on) E.body(DRIVER, t.x + 0.38 * c + 1.1 * s, 0.86, t.z - 0.38 * s + 1.1 * c, t.yaw, 0, -2, 1); }
  // How fast a car (heading fx, fz) may go with the plough about: it stops 7 m short of any part of it in its way.
  // (v51) Nor does it drive into the junction the truck is in or has started into: it waits 2 m short of it (the blade
  // swings out over the corner on a right turn), unless the truck is waiting for this car to clear the road ahead of it.
  give(e, fx, fz) {
    const t = this.t;
    let v = Infinity;
    if (!t.on) return v;
    // (v51: the truck's outline, its corners, blade and wing, not just three points down its middle: in a three-point
    // turn it lies across the road and its blade reached into a lane beside them)
    const c = Math.cos(t.yaw), s = Math.sin(t.yaw), w = (e.hw || 1) + 0.9;
    for (const [a, b] of HULL) {
      const rx = t.x + s * a - c * b - e.x, rz = t.z + c * a + s * b - e.z, f = rx * fx + rz * fz;
      if (f > 0 && f < 40 && Math.abs(rx * fz - rz * fx) < w) v = Math.min(v, Math.max(0, (f - 7) * 1.1));
    }
    // (v51) a junction it is in or has started into, or the road round a three-point turn, is its own
    const K = this.Q.K[t.i], box = t.claim && !t.way.has(e) ? BOX[t.claim - 1] : K ? [t.x, t.z] : null;
    if (box) {
      const dx = box[0] - e.x, dz = box[1] - e.z, d = dx * fx + dz * fz, entry = d - (K ? 9 : 7) - e.hl;
      if (d > 0 && Math.abs(dx * fz - dz * fx) < 7 && entry > -0.5) v = Math.min(v, Math.max(0, (entry - 2) * 1.4));
    }
    return v;
  }
  // (v51) The road the truck covers next: how far along it (from the truck's middle) a car first gets in the way,
  // Infinity if none does. Each car near it is tested by its four corners and the middles of its ends against the
  // route's points over the next len metres: in the way where one lies within the truck's reach of the path there
  // (the body 1.7 m to its left; body, blade and wing 2.6 m to its right). The cars found go in t.way.
  inWay(t, cars, len) {
    const Q = this.Q;
    let best = Infinity;
    for (const e of cars) {
      if (hyp(e.x - t.x, e.z - t.z) > len + 14) continue;
      const c = Math.cos(e.yaw), s = Math.sin(e.yaw);
      let mine = Infinity;
      for (const [a, b] of EDGE) {
        const px = e.x + s * b * e.hl - c * a * e.hw, pz = e.z + c * b * e.hl + s * a * e.hw;
        for (let j = t.i + 1; j < Q.S.length && Q.S[j] - t.u < len; j++) {
          const gx = Math.sin(Q.Y[j]), gz = Math.cos(Q.Y[j]), dx = px - Q.X[j], dz = pz - Q.Z[j], along = dx * gx + dz * gz;
          if (Math.abs(along) > 0.4) continue;
          const lat = dz * gx - dx * gz;
          if (lat > -1.7 && lat < 2.6) { mine = Math.min(mine, Q.S[j] - t.u + along); break; }
        }
      }
      if (mine < Infinity) { t.way.add(e); best = Math.min(best, mine); }
    }
    return best;
  }
  // How much snow lies at (x, z): the lawns are white (and the island in the circle), the sidewalks, drives and paths
  // have what the residents have not shovelled yet, a road what has fallen since the plough last passed (dc: that
  // road texel, or -1; dy: the height of the ground there, the slabs standing a little above the lawn).
  deep(x, z) {
    this.dc = -1; this.dy = 0;
    for (const g of this.G.grates) if (hyp(x - g.x, z - g.z) < 2.1) return 0;
    if (hyp(x - CUL.x, z - CUL.z) < CUL.island) { this.dy = 0.155; return 1; }
    if (isRoad(x, z)) { const k = (this.dc = cell(x, z)); return this.acc - (k < 0 ? 0 : this.data[k * 2] / 255); }
    for (const r of this.G.W.paved) if (x > r[0] && x < r[2] && z > r[1] && z < r[3]) { this.dy = { sidewalk: 0.06, driveway: 0.03, walk: 0.025, path: 0.065 }[r[4]] || 0; return r[4] === 'house' ? 0 : this.walk; }
    return 1;
  }

  // (v67) How high the plough's bank is at (x, z), in metres.
  bank(x, z) { const k = cell(x, z); return k < 0 ? 0 : this.data[k * 2 + 1] / 255; }

  // (v49) How much snow lies on grate g: the highest bank texel within 1.6 m of it (0 to 255; 255 is about 1 m).
  snowOn(g) {
    const D = this.data;
    let m = 0;
    for (const k of this.warmK) if (D[k * 2 + 1] > m && hyp(X0 + (k % MX) + 0.5 - g.x, Z0 + Math.floor(k / MX) + 0.5 - g.z) < 1.6) m = D[k * 2 + 1];
    return m;
  }

  // (v49) Lowers the snow on grate g to the share `keep` of what lies there (0 clears it) within 1.7 m of it, less so
  // out to 2.8 m (rounded ends; the rest still melts), and throws lumps of it off (`lumps` scales how many, 0 none).
  // Returns how much snow went.
  dig(g, keep = 0, lumps = 1) {
    const D = this.data;
    let n = 0;
    for (let i = 0; i < this.warmK.length; i++) {
      const k = this.warmK[i], b = D[k * 2 + 1];
      if (!b) continue;
      const d = hyp(X0 + (k % MX) + 0.5 - g.x, Z0 + Math.floor(k / MX) + 0.5 - g.z), u = clamp((d - 1.7) / 1.1, 0, 1), v = Math.floor(b * (keep + (1 - keep) * u * u * (3 - 2 * u)));
      if (v < b) { n += b - v; D[k * 2 + 1] = v; this.warmA[i] = 0; }
    }
    if (!n) return 0;
    this.dirty = true; this.up = 0;
    const m = Math.min(70, Math.round((10 + n / 40) * lumps));
    this.spray.splice(0, Math.max(0, this.spray.length + m - 120)); // (room made: the plough's oldest lumps go first)
    for (let j = 0; j < m; j++) {
      const a = Math.random() * 2 * P, r = 0.3 + Math.random() * 0.6, v = 1.2 + Math.random() * 2.6;
      this.spray.push({ x: g.x + Math.cos(a) * r, y: 0.25 + Math.random() * 0.5, z: g.z + Math.sin(a) * r, vx: Math.cos(a) * v, vy: 2.2 + Math.random() * 3, vz: Math.sin(a) * v, t: Math.random() * 0.25 });
    }
    return n;
  }

  // (v49) n puffs of snow powder or steam at (x, y, z), spreading out at up to v and rising at about up; a: how thick.
  poof(x, y, z, n, v, up, a, T = 1.4) {
    for (let i = 0; i < n && this.puffs.length < 48; i++) {
      const h = Math.random() * 2 * P, w = v * (0.3 + 0.7 * Math.random());
      this.puffs.push({ x: x + Math.cos(h) * 0.25, y, z: z + Math.sin(h) * 0.25, vx: Math.cos(h) * w, vy: up * (0.5 + Math.random()), vz: Math.sin(h) * w, t: 0, T: T * (0.75 + 0.5 * Math.random()), s: 0.7 + Math.random() * 0.5, a, seed: Math.random() });
    }
  }

  // (v49) SEWER ↓ on grate g with snow on it (more than about 8 cm): Purr clears it first, standing still and facing it
  // (game.js holds him). A deep pile (more than about 35 cm) gets a small stick of dynamite tossed onto it, which lands,
  // fizzes for a moment and blows the snow off (blast); a thinner layer gets three shots of his laser, each melting more
  // of it away in steam. Then he climbs down: about a second in all. Returns false when there is nothing to clear.
  startDig(g) {
    const G = this.G, p = G.purr, h = this.snowOn(g);
    if (h <= 20) return false;
    const a = Math.atan2(g.x - p.x, g.z - p.z), y = 0.03 + (h / 255) * 0.9, bomb = h > 90;
    this.job = { g, a, y, t: 0, n: 0, bomb, end: bomb ? 1.25 : 0.95 };
    p.lastShotT = p.aimT = G.time; p.aimA = a;
    if (bomb) {
      G.combat.bombs.push({ planted: false, x0: p.x, z0: p.z, x: p.x, z: p.z, tx: g.x, tz: g.z, layer: 'surface', f: 0, T: 0.45, lv: 1, dmg: 30, r: 1.8, snow: g, land: y, fuse: 0.35 });
      G.S.suck();
    }
    return true;
  }
  // the clearing, every frame while it lasts (called off if Purr is grabbed, thrown, netted or frozen, falls, or play stops)
  digging(dt) {
    const G = this.G, p = G.purr, J = this.job, g = J.g;
    if (G.mode !== 'play' || p.layer !== 'surface' || G.stuck || p.hp <= 0) { this.job = null; return; }
    J.t += dt; p.lastShotT = p.aimT = G.time; p.aimA = J.a;
    if (!J.bomb && J.n < 3 && J.t >= 0.06 + J.n * 0.3) {
      // a shot: the beam from his blaster to the snow on the grate, red-hot where it hits, the snow going up in steam
      const C = G.combat, x0 = p.x + Math.sin(J.a) * 0.4, z0 = p.z + Math.cos(J.a) * 0.4, y = J.y * [1, 0.6, 0.25][J.n];
      C.beams.push({ x0, y0: 0.55, z0, x1: g.x, y1: y, z1: g.z, t: 0.18, T: 0.18, c: 0xff2a3c, w: 0.09, layer: 'surface' });
      C.beams.push({ x0, y0: 0.55, z0, x1: g.x, y1: y, z1: g.z, t: 0.22, T: 0.22, c: 0xff8a9a, w: 0.03, layer: 'surface' });
      C.glow(g.x, y, g.z, 0xff6a3a, 0.7, 'surface');
      C.spark(g.x, y, g.z, x0 - g.x, z0 - g.z, 0xffd0a0, 4, 'surface', 2.5);
      this.dig(g, [0.55, 0.2, 0][J.n], 0);
      this.poof(g.x, y + 0.1, g.z, 4, 0.5, 1.4, 1.8);
      G.S.laser(); G.S.hiss();
      J.n++;
    }
    if (J.t >= J.end) { this.job = null; G.swapLayer('sewer', g.id); }
  }
  // the stick of dynamite on the snow goes off (combat.js, when its fuse has burnt down): the snow is thrown off the
  // grate in lumps and a cloud of powder; rats close by are hurt and the rest startled
  blast(b) {
    const G = this.G, C = G.combat, g = b.snow, y = b.land;
    b.dead = true;
    for (const e of G.enemiesNear(b.x, b.z, b.r, 'surface', [])) G.damageEnemy(e, b.dmg, { knock: 6, fx: b.x, fz: b.z, stun: 0.4 });
    this.dig(g, 0, 1.5);
    this.poof(g.x, y * 0.6 + 0.2, g.z, 12, 2.2, 1.2, 3, 1.8);
    C.burst(g.x, y + 0.15, g.z, 0xb04dff, 12, 'surface', 5);
    C.burst(g.x, y + 0.2, g.z, 0xffffff, 14, 'surface', 5.5);
    C.plasma.push({ x: g.x, z: g.z, r: 1.7, t: 0, T: 0.4, layer: 'surface' }, { x: g.x, z: g.z, r: 1.2, t: 0, T: 0.55, layer: 'surface', up: true });
    G.rats.startle(g.x, g.z, 'surface', 4);
    G.R.boomLight(g.x, 0.8, g.z, 0.9, 0xb04dff); G.S.zap();
    G.S.boom(); G.shake(0.14);
  }
  // Purr comes up through grate g with snow on it: his laser from below melts a way through and the rest is thrown off
  upBlast(g) {
    if (this.snowOn(g) <= 20) { this.dig(g, 0, 0); return; }
    const C = this.G.combat;
    C.beams.push({ x0: g.x, y0: -0.3, z0: g.z, x1: g.x, y1: 2.8, z1: g.z, t: 0.2, T: 0.2, c: 0xff2a3c, w: 0.1, layer: 'surface' });
    C.beams.push({ x0: g.x, y0: -0.3, z0: g.z, x1: g.x, y1: 2.8, z1: g.z, t: 0.24, T: 0.24, c: 0xff8a9a, w: 0.035, layer: 'surface' });
    C.glow(g.x, 0.5, g.z, 0xff6a3a, 0.8, 'surface');
    this.dig(g, 0, 1);
    this.poof(g.x, 0.4, g.z, 8, 1.2, 1.3, 2.2);
    this.G.S.laser();
  }

  // storm: the blizzard is on. Every frame, in any mode (nothing moves until a blizzard night).
  update(dt, storm) {
    const G = this.G, st = G.st, D = this.data, t = this.t, Q = this.Q;
    this.time += dt;
    // the build-up: about 15 cm through a blizzard night; afterwards traffic and salt take it away over the next day
    // and night (and no texel keeps a mark above it); the sidewalks are shovelled during the day after
    if (storm) this.acc = Math.min(1, this.acc + dt / 120);
    else if (this.acc > 0 && (this.melt -= dt) <= 0) {
      this.melt = 1; this.acc = Math.max(0, this.acc - 1 / 600);
      const A = Math.round(this.acc * 255);
      for (let k = 0; k < D.length; k += 2) if (D[k] > A) D[k] = A;
      this.dirty = true;
    }
    this.walk = storm ? Math.max(this.walk, this.acc) : Math.max(0, this.walk - dt / 80);
    XU.uSnowP.value.set(this.acc, G.snow.bliz, this.walk, +(G.st.layer === 'sewer'));
    // the plough's shift: from when the snow lies (about 2 cm) until the next evening. It comes into town about 20 s
    // after the call (again half a minute after a tour if the shift is still on), and finishes a tour once begun: about
    // five minutes, through the blizzard night and the next day.
    if (storm && this.acc > 0.12 && !G.end.war.on) this.shift = true;
    else if (st.phase === 'sunset' && !storm) this.shift = false;
    if (!t.on && this.shift && (t.wait -= dt) <= 0) {
      // (v51) not on top of a car coming into town the same way
      if (G.evs.list.some((e) => e.state !== 'away' && hyp(e.x - Q.X[0], e.z - Q.Z[0]) < 30)) t.wait = 1;
      else Object.assign(t, { on: true, i: 0, u: 0, x: Q.X[0], z: Q.Z[0], yaw: Q.Y[0], speed: 20, pause: 0 });
    }
    if (t.on) this.drive(t, dt);
    if (t.on && Q.V[t.i + 1] > 0 && Math.abs(t.x) < 160 && Math.abs(t.z) < 130) this.clear(t, dt);
    else t.load = damp(t.load, 0, 4, dt);
    ploughSound(G.S, t.on && G.purr.layer === 'surface' && G.mode === 'play' ? hyp(t.x - G.purr.x, t.z - G.purr.z) : Infinity, t.load, t.speed);
    // snow flung off the wing, falling onto the bank
    for (const q of this.spray) { q.vy -= 9.8 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.t += dt; }
    this.spray = this.spray.filter((q) => q.t < 0.9 && q.y > 0);
    // (v49) the powder and steam drift out, slow down and rise; the clearing of a grate goes on
    for (const q of this.puffs) { const k = 1 - 1.8 * dt; q.vx *= k; q.vz *= k; q.vy *= 1 - 0.6 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.t += dt; }
    this.puffs = this.puffs.filter((q) => q.t < q.T);
    if (this.job) this.digging(dt);
    this.paw(dt);
    // (v48) the warm air out of the grates melts the snow the plough piles on them: a full bank right over a grate in
    // about three hours of the day (34 s; one pass's bank in about two), slower further out, none beyond 3.2 m
    for (let i = 0; i < this.warmK.length; i++) {
      const k = this.warmK[i] * 2 + 1;
      if (!D[k]) { this.warmA[i] = 0; continue; }
      const a = this.warmA[i] + this.warmF[i] * 7.5 * dt, m = Math.floor(a);
      this.warmA[i] = a - m;
      if (m) { D[k] = Math.max(0, D[k] - m); this.dirty = true; }
    }
    // (v58) no plough comes to the entrance in the greenbelt: the blizzard drifts over it, faster than it melts
    if (storm) for (let i = 0; i < this.warmK.length; i++) if (this.warmG[i] > 5) { const k = this.warmK[i] * 2 + 1; if (D[k] < 235 * this.warmF[i] && Math.random() < dt * 16) { D[k]++; this.dirty = true; } }
    // the map goes to the GPU at most four times a second
    if (this.dirty && (this.up -= dt) <= 0) { this.up = 0.25; this.dirty = false; this.tex.needsUpdate = true; }
  }

  // Along the tour: the speed it may do there; it stops for Purr or a Royal in its way (and honks), keeps back from a
  // car ahead and waits short of a junction while a car is in it or about to cross it (not in a three-point turn:
  // then the cars wait for it). The wheels roll (backwards when reversing) and the front pair steers from the motion;
  // it squashes any rat under its blade or wheels.
  drive(t, dt) {
    const G = this.G, Q = this.Q, p = G.purr, k = Q.V[t.i + 1] < 0 ? -1 : 1, fx = Math.sin(t.yaw) * k, fz = Math.cos(t.yaw) * k;
    const ahead = (x, z, len, w) => { const rx = x - t.x, rz = z - t.z, f = rx * fx + rz * fz; return f > 0 && f < len && Math.abs(rx * fz - rz * fx) < w ? f : 0; };
    let target = Q.F[t.i + 1];
    if ((p.layer === 'surface' && ahead(p.x, p.z, 11, 2.6)) || G.royals.activeBosses().some((b) => b.layer === 'surface' && ahead(b.x, b.z, 12, 3.4))) { target = 0; if ((t.honk -= dt) <= 0) { t.honk = 3; G.S.honk(); } }
    t.claim = 0; t.way.clear();
    if (!Q.K[t.i]) {
      const cars = G.evs.list.filter((e) => e.state !== 'away' && !G.evs.isParked(e));
      // (v51) a car in the way: on the road the truck itself will cover, not just straight ahead of it (one waiting at
      // the edge of a junction the truck turns away from is not in its way)
      const f = this.inWay(t, cars, 16);
      if (f < Infinity) target = Math.min(target, Math.max(0, (f - 7) * 1.2));
      // (stopping with the blade, 5.5 m ahead of its middle, short of the junction; once past that point it goes on.
      // v51: before a left turn it also waits for oncoming cars, whose lane it crosses; and the junction it is in, or
      // can no longer stop short of, is its own: the cars keep out of it until it is through, see give)
      t.claim = Q.B[t.i];
      if (!t.claim) for (let j = t.i + 1; j < t.i + 50 && j < Q.B.length; j++) if (Q.B[j]) {
        const [bx, bz] = BOX[Q.B[j] - 1], d = Q.S[j] - t.u - 6.5;
        let jx = j; while (jx < Q.B.length - 1 && Q.B[jx]) jx++;
        const left = angDiff(Q.Y[j], Q.Y[jx]) > 0.8;
        if (d > 0 && cars.some((e) => {
          const ex = Math.sin(e.yaw), ez = Math.cos(e.yaw), dx = bx - e.x, dz = bz - e.z, dot = ex * fx + ez * fz;
          if (Math.abs(dx) < 7 && Math.abs(dz) < 7) return true;
          return e.speed > 1 && (Math.abs(dot) < 0.7 || (left && dot < -0.7)) && dx * ex + dz * ez > 0 && Math.abs(dx * ez - dz * ex) < 7 && hyp(dx, dz) < 9 + e.speed * 2.6;
        })) target = Math.min(target, d * 1.3);
        if (d < 3 + t.speed * 0.6) t.claim = Q.B[j];
        break;
      }
    }
    if (t.pause > 0) { t.pause -= dt; target = 0; }
    t.speed = damp(t.speed, target, target < t.speed ? 3.5 : 1.2, dt);
    const u0 = t.u, i0 = t.i, was = { x: t.x, z: t.z, yaw: t.yaw, u: u0, i: i0 };
    t.u += t.speed * dt;
    while (t.i < Q.S.length - 2 && Q.S[t.i + 1] <= t.u) t.i++;
    // (where it changes direction: a stop for the gear change)
    if (Q.V[i0 + 1] < 0 !== Q.V[t.i + 1] < 0) { t.u = Q.S[t.i]; t.speed = 0; t.pause = 0.6; }
    const i = t.i, a = Math.min(1, (t.u - Q.S[i]) / Math.max(Q.S[i + 1] - Q.S[i], 1e-3)), yaw = Q.Y[i] + angDiff(Q.Y[i], Q.Y[i + 1]) * a, ds = t.u - u0;
    if (ds > 1e-3) t.steer = damp(t.steer, clamp(Math.atan((WB * angDiff(t.yaw, yaw)) / ds) * k, -0.65, 0.65), 8, dt);
    t.spin = (t.spin + k * Math.min(ds / WR, 0.4) + 6.2832) % 6.2832;
    t.x = Q.X[i] + (Q.X[i + 1] - Q.X[i]) * a; t.z = Q.Z[i] + (Q.Z[i + 1] - Q.Z[i]) * a; t.yaw = yaw;
    if (G.evs.plough(t)) { Object.assign(t, was); return; } // (v69: it stands still rather than drive into him)
    t.line[2] = Math.abs(fx) > 0.7 ? Math.sign(fx) : 0; t.line[3] = Math.abs(fz) > 0.7 ? Math.sign(fz) : 0;
    const cx = Math.sin(yaw), cz = Math.cos(yaw);
    if (t.speed > 0.5) G.combat.disp.run(t.x + cx * 0.75 + cz * 0.5, t.z + cz * 0.75 - cx * 0.5, cx, cz, 4.8, 3);
    if (t.speed > 0.5) for (const r of G.rats.query(t.x + cx, t.z + cz, 6, 'surface', [])) {
      const rx = r.x - t.x, rz = r.z - t.z, f = rx * cx + rz * cz, u = rx * cz - rz * cx;
      if (f > -4.2 && f < 5.7 && u > -2.6 && u < 3.6) G.rats.kill(r, 'squash');
    }
    if (i >= Q.S.length - 2) { Object.assign(t, { on: false, wait: 30, x: 1e4, z: 1e4, claim: 0 }); t.way.clear(); }
  }
  // The blade and wing clear from 2.4 m left of the truck's middle to 2.2 m right of it: each road texel there takes
  // today's build-up as its mark, and what it held goes onto the bank 3 m to the right (and the next texel toward the
  // curb). load: how deep the snow is just ahead of the blade (the snow roll, the flung snow, the scraping).
  clear(t, dt) {
    const D = this.data, A = Math.round(this.acc * 255), f = [Math.sin(t.yaw), Math.cos(t.yaw)], r = [-f[1], f[0]];
    const tex = (x, z) => { const k = cell(x, z); return k >= 0 && this.road[k] ? k * 2 : -1; };
    let sum = 0, dep = 0;
    for (let u = -2.4; u < 2.25; u += 0.5) {
      const x = t.x + f[0] * 5.1 + r[0] * u, z = t.z + f[1] * 5.1 + r[1] * u, a = tex(x + f[0] * 1.5, z + f[1] * 1.5), k = tex(x, z);
      if (a >= 0) dep += Math.max(0, A - D[a]) / 2550;
      if (k >= 0 && D[k] < A) { sum += A - D[k]; D[k] = A; }
    }
    t.load = damp(t.load, Math.min(1, dep * 4), 4, dt);
    if (sum) {
      const bx = t.x + f[0] * 3.6 + r[0] * 3.05, bz = t.z + f[1] * 3.6 + r[1] * 3.05;
      for (const s of [0, 1]) { const k = cell(bx + r[0] * s, bz + r[1] * s); if (k >= 0) D[k * 2 + 1] = Math.min(255, D[k * 2 + 1] + sum * 0.135); }
      this.dirty = true;
    }
    // snow flung off the wing's end, up and out over the bank
    if (t.load > 0.05 && t.speed > 1 && this.spray.length < 120 && Math.random() < t.load * dt * 70) {
      const c = Math.cos(t.yaw), s = Math.sin(t.yaw), lx = -4 - Math.random() * 3, lz = 1 + Math.random();
      this.spray.push({ x: t.x - 3.3 * c + 0.55 * s, y: 0.7, z: t.z + 3.3 * s + 0.55 * c, vx: lx * c + lz * s + f[0] * t.speed * 0.6, vy: 2.5 + Math.random() * 2, vz: -lx * s + lz * c + f[1] * t.speed * 0.6, t: 0 });
    }
  }
  // Purr's paw prints: one each time a foot comes down (a cat sets the hind paw in the front paw's print), left and
  // right of his line and longer at a run, four together where he lands from a pounce; as deep as the snow lets them
  // be (none on a ploughed road or bare path; a plough passing wipes them out), filled in by the falling snow in about
  // 6 s in a blizzard to 11 s in light snow: half an hour to an hour of the day.
  paw(dt) {
    const G = this.G, p = G.purr, L = this.prints, k = Math.floor((p.walkPhase * 3.2) / P), c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    const put = (f, o) => { const x = p.x + s * f - c * o, z = p.z + c * f + s * o, d = this.deep(x, z); if (d > 0.12) L.push({ x, z, y: this.dy, a: p.yaw, k: Math.min(1, d * 2), l: clamp(((p.speedNow || 0) - 4) * 0.04, 0, 0.35), c: this.dc }); };
    if (G.mode === 'play' && p.layer === 'surface') {
      if (k !== this.step && p.pounceT <= 0) put(0, k & 1 ? 0.07 : -0.07);
      if (p.landT > 0 && !this.land) for (const f of [0.18, 0]) for (const o of [0.07, -0.07]) put(f, o);
    } else L.length = 0;
    this.step = k; this.land = p.landT > 0;
    const D = this.data, f = dt * (0.05 + 0.12 * G.snow.amt), A = this.acc * 255 - 25;
    let j = 0;
    for (const q of L) { q.k = q.c >= 0 && D[q.c * 2] > A ? 0 : q.k - f; if (q.k > 0) L[j++] = q; }
    L.length = j;
    if (j > 380) L.splice(0, j - 380);
  }

  // night: 0..1 (the headlights), lamps: 0..1 (the amber flashes and headlight pool show at dusk and at night)
  render(night, lamps) {
    const t = this.t;
    for (const m of this.all) m.begin();
    if (t.on) {
      const c = Math.cos(t.yaw), s = Math.sin(t.yaw), Y = 0.02, fl = (this.time * 2.6) % 1 < 0.5;
      this.body.push(t.x, Y, t.z, t.yaw); this.cab.push(t.x, Y, t.z, t.yaw); this.glass.push(t.x, Y, t.z, t.yaw);
      this.head.color(this.head.push(t.x, Y, t.z, t.yaw), 0xffffff, 0.8 + night * 2.2);
      this.tail.color(this.tail.push(t.x, Y, t.z, t.yaw), 0xffffff, 0.9 + night * 1.2);
      this.am.forEach((I, h) => I.color(I.push(t.x, Y, t.z, t.yaw), 0xffffff, fl === !h ? 3.5 : 0.25));
      // (the right-hand wheels face out the other way and roll the other way round; the front pair steers)
      for (const [wx, wz, ww] of WHEELS) {
        const W = ww > 0.5 ? this.wd : this.wf, f = wx < 0;
        W.mesh.setMatrixAt(W.n++, this.mA.makeRotationY(t.yaw + (wz > 0 ? t.steer : 0) + (f ? P : 0)).multiply(this.mB.makeRotationX(f ? -t.spin : t.spin)).setPosition(t.x + wx * c + wz * s, Y + WR, t.z - wx * s + wz * c));
      }
      if (t.load > 0.03) this.roll.push(t.x, Y, t.z, t.yaw, 1, 0, 0, 1, Math.min(1, t.load * 2.5), 1);
      if (lamps > 0.05) {
        this.dec.color(this.dec.push(t.x, 0.06, t.z, 0, 8), 0xff9a2a, (fl ? 0.5 : 0.15) * lamps);
        if (this.Q.V[t.i + 1] > 0) this.dec.color(this.dec.push(t.x + s * 11, 0.06, t.z + c * 11, t.yaw, 1, 0, 0, 3.6, 1, 7), 0xfff1d6, 0.35 * lamps);
      }
    }
    for (const q of this.spray) this.puff.push(q.x, q.y, q.z, q.t * 9, 1 - q.t);
    this.pm.uniforms.uDay.value = 1 - night;
    for (const q of this.puffs) { const k = q.t / q.T; this.pf.rgb(this.pf.push(q.x, q.y, q.z, this.G.R.yawOff || 0, q.s * (0.8 + 1.8 * k)), k, q.seed, q.a); }
    // (the paw texture's toes point to its top, -z once laid flat: turned round to point the way Purr went)
    for (const q of this.prints) this.paws.rgb(this.paws.push(q.x, q.y + 0.012, q.z, q.a + P, 1, 0, 0, 1, 1, 1 + q.l), q.k, 0, 0);
    for (const m of this.all) m.end();
  }
}
