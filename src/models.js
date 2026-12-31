// Procedural models for nodes, EVs, pickups, traps and projectiles: rounded PBR geometry with vertex
// colours, world-space material layers (metal, concrete, plastic, paint...) and HDR glow parts for bloom.
// Models face +z. Units are metres (true cat-scale).
import { Group, Mesh, CircleGeometry, RingGeometry, BoxGeometry, TubeGeometry, CatmullRomCurve3, Vector3, TorusGeometry, MeshPhysicalMaterial } from 'three';
import { GB } from './geo.js';
import { PAL } from './config.js';
import { worldMat, charMat, glowMat, fxMat, nearHole, hdr, T } from './gfx.js';
import { loft, paintMat, glassMat, wheels, cabin, tyre } from './cars.js';
import { YAW, PITCH } from './render.js';

export { fxMat };
export const litMat = (o = {}) => worldMat(o);
export const SHARED = {
  lit: worldMat(), near: worldMat({ cut: 'near' }), // (near, v52: cars, vans, front doors: a small window where they cover Purr)
  char: charMat(),
  glow: glowMat({ color: hdr(0xffffff, 2.6) }),
  prop: charMat({ rimK: 0.18 }),
};
export { glowMat };

const P = Math.PI;
const tube = (pts, r, seg = 16, rs = 6) => new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), seg, r, rs, false);

export { makePurr, posePurr, FURSH } from './purr.js';
export { headsetGeo, keyHalfGeo, ratGeometry, ratGlowGeometry, ratEyesGeometry, jammerDishGeometry, ratGearGeometry, ratMaterial, catPack, catReady, prisonersFirst, mouseMeshes, mouseMaterial, mouseEyeMaterial } from './creatures.js';

// ================================================================= NODES (v51: one per house, on its front wall)
// A weatherproof radio box beside the corner downpipe: a small solar panel on top, a stub antenna on a side bracket,
// a status light, no cable. `root` stays on the lawn at the repair ring's centre; the game puts `unit` (and the
// health bar) on the wall. `spot` is the in-game help sign: a soft glowing outline on the wall where a node goes,
// shown while the house has no working node. Unit space: +z points out of the wall, the wall surface at z = 0.
export function makeNode() {
  const root = new Group();
  const lit = SHARED.lit;
  // unit: on the wall (+z out of it); the box turns 45 degrees on its bracket to face the street corner and the camera
  const unit = new Group(); root.add(unit);
  const arm = new GB()
    .rbox(0.12, 0.3, 0.02, 0.006, 0x34383e, { z: 0.01, m: T.metal })
    .rbox(0.05, 0.05, 0.12, 0.01, 0x3a3e45, { z: 0.07, m: T.metal })
    .cyl(0.012, 0.012, 0.02, 0x8d949b, { y: 0.1, z: 0.022, rx: P / 2, m: T.metal }, 6)
    .cyl(0.012, 0.012, 0.02, 0x8d949b, { y: -0.1, z: 0.022, rx: P / 2, m: T.metal }, 6);
  const armM = new Mesh(arm.build(), lit); armM.castShadow = true; unit.add(armM);
  const face = new Group(); face.position.z = NODE_FACE.z; face.rotation.y = NODE_FACE.ry; face.scale.setScalar(NODE_FACE.s); unit.add(face);
  const body = new Group(); face.add(body); // tilted and slipped down when the node is broken
  const g = new GB()
    .rbox(0.26, 0.5, 0.02, 0.008, 0x34383e, { z: 0.01, m: T.metal })
    .rbox(0.3, 0.4, 0.14, 0.03, 0xdde1e4, { z: 0.09, m: T.plastic })
    .box(0.304, 0.012, 0.144, 0xa9b0b7, { y: 0.09, z: 0.09, m: T.plastic })
    .rbox(0.12, 0.05, 0.006, 0.004, 0x2b6f88, { y: 0.0, z: 0.161, m: T.plastic })
    .rbox(0.06, 0.035, 0.035, 0.008, 0x3a3e45, { x: 0.165, y: 0.12, z: 0.09, m: T.metal })
    .cyl(0.022, 0.022, 0.05, 0x22262b, { x: 0.2, y: 0.155, z: 0.09, m: T.plastic }, 8)
    .cyl(0.01, 0.014, 0.72, 0x1f2328, { x: 0.2, y: 0.54, z: 0.09, m: T.plastic }, 8)
    .sphere(0.016, 0x1f2328, { x: 0.2, y: 0.9, z: 0.09 }, 8, 6)
    .cyl(0.008, 0.008, 0.08, 0x8d949b, { x: 0, y: 0.235, z: 0.07, m: T.metal }, 6)
    .rbox(0.38, 0.014, 0.27, 0.004, 0xb9c0c7, { y: 0.27, z: 0.1, rx: 0.5, m: T.metal })
    .rbox(0.36, 0.018, 0.25, 0.004, 0x1b3a72, { y: 0.278, z: 0.1, rx: 0.5, m: T.gloss });
  for (const x of [-0.06, 0.06]) g.box(0.006, 0.02, 0.24, 0x7f99c4, { x, y: 0.283, z: 0.1, rx: 0.5 });
  for (const k of [-1, 1]) g.rbox(0.04, 0.06, 0.02, 0.006, 0x9aa1a8, { x: k * 0.1, y: 0.09, z: 0.166, m: T.metal });
  for (let i = 0; i < 3; i++) g.box(0.16, 0.012, 0.008, 0x3a3e45, { y: -0.1 - i * 0.026, z: 0.162 });
  const box = new Mesh(g.build(), lit); box.castShadow = true; body.add(box);
  const ledMat = glowMat({ color: hdr(PAL.cyan, 3), vertexColors: false });
  const led = new Mesh(new BoxGeometry(0.2, 0.026, 0.012), ledMat); led.position.set(0, 0.155, 0.164); body.add(led); // status light strip
  const ringMat = fxMat({ color: hdr(PAL.cyan, 1.6), opacity: 0.6, side: 2 });
  const ring = new Mesh(new RingGeometry(2.04, 2.2, 64), ringMat); ring.rotation.x = -P / 2; ring.position.y = 0.06; root.add(ring);
  // floating HUD bar above the box, tilted to face the camera: cyan rim, navy track, coloured fill
  const barG = new Group(); barG.rotation.set(-PITCH, YAW, 0, 'YXZ'); root.add(barG);
  const rim = new Mesh(new BoxGeometry(0.8, 0.16, 0.02), glowMat({ color: hdr(PAL.cyan, 0.55), vertexColors: false }));
  const barBack = new Mesh(new BoxGeometry(0.76, 0.11, 0.03), glowMat({ color: 0x071322, vertexColors: false })); barBack.add(rim); rim.position.z = -0.012;
  const barMat = glowMat({ color: hdr(PAL.cyan, 1.5), vertexColors: false });
  const bar = new Mesh(new BoxGeometry(0.7, 0.07, 0.035), barMat); bar.position.set(0, 0, 0.01);
  barG.add(barBack, bar);
  return { root, unit, face, body, box, led, ledMat, ring, ringMat, bar, barBack, barMat, barG };
}
// where the box sits on its bracket (unit space): out from the wall, turned to face the street corner, and its size
// (a little larger than life, so it reads from the camera)
export const NODE_FACE = { z: 0.15, ry: -P / 4, s: 1.2 };

// The help sign where a node goes (drawn for every house without a working node; not a real neon): a glowing outline
// of the box and its solar panel floating on the bracket's spot, and a small arrow under it. Box space, like `face`
// above; the vertex colours set how bright each part is.
export function nodeSpotGeometry() {
  const g = new GB(), c = 0xffffff, t = 0.018, X = 0.16, Y = 0.21, Z0 = 0.02, Z1 = 0.17, ZM = (Z0 + Z1) / 2;
  for (const y of [-Y, Y]) for (const z of [Z0, Z1]) g.box(2 * X, t, t, c, { y, z });
  for (const x of [-X, X]) for (const z of [Z0, Z1]) g.box(t, 2 * Y, t, c, { x, z });
  for (const x of [-X, X]) for (const y of [-Y, Y]) g.box(t, t, Z1 - Z0, c, { x, y, z: ZM });
  g.box(0.4, t, 0.28, 0x5a5a5a, { y: 0.29, z: 0.1, rx: 0.5 });
  g.box(0.3, 0.4, 0.004, 0x262626, { z: Z1 });
  for (const s of [-1, 1]) g.box(0.12, 0.024, 0.012, 0xd0d0d0, { x: s * 0.04, y: -0.33, z: ZM, rz: s * 0.6 });
  return g.build();
}

// A node box ripped off its bracket (carried by a Snatcher, or dropped where one was knocked down): the box, its
// panel and a stub of antenna, at the size of the box on the wall. Centred, +z its front.
export function nodeLootGeometry() {
  const s = NODE_FACE.s;
  return new GB()
    .rbox(0.3 * s, 0.4 * s, 0.14 * s, 0.03 * s, 0xdde1e4, { m: T.plastic })
    .rbox(0.12 * s, 0.05 * s, 0.006, 0.004, 0x2b6f88, { z: 0.072 * s, m: T.plastic })
    .rbox(0.36 * s, 0.018, 0.25 * s, 0.004, 0x1b3a72, { y: 0.21 * s, rx: 0.5, m: T.gloss })
    .cyl(0.012, 0.012, 0.25 * s, 0x1f2328, { x: 0.11 * s, y: 0.3 * s, rz: 0.4, m: T.plastic }, 6)
    .build();
}

// A node cube: a graphite cube of folded node with glowing seams that unpacks itself into a full node (future tech): [body, seams (drawn with a glow
// material)]. (v80, the owner: "less then 5% of the big ones in size so purr can carry them": 1.3 cm, it was 34; some seventy of them fill one of the cubes on the van's roof.)
export const kitGeometry = () => { const s = 0.013, b = s * 1.04, t = s * 0.1; return [new GB().rbox(s, s, s, s * 0.16, 0x2b3038, { m: T.metal }).build(), new GB().box(b, t, b, 0xffffff).box(t, b, b, 0xffffff).build()]; };

// Purr's van (v80, the owner: "to look like the one we use in the full version of the game the xl edition"): a white one-box van, lifted onto big
// off-road tyres, with a raked windscreen, light-line head lamps, a black steel bumper with a bull bar, a roof rack with a rail, relay masts and trays of
// small relay cubes, a cyan stripe and paw logos, and an amber beacon (front faces +z). `up` is all that stands on the wheels: LIFT higher than it is
// written here. Two hinged rear doors and a sliding side door (on the +x side) open onto racks of relay cubes; loading bays are painted on the asphalt.
export const LIFT = 0.3;
export function makeVan() {
  const root = new Group(), up = new Group(); up.position.y = LIFT; root.add(up);
  // the cab has a raked windscreen and door windows you can see into (seats, dashboard, yoke, a bulkhead behind)
  const st = [
    [2.62, 0.62, 0.5, 0.99, 1], [2.55, 0.84, 0.45, 1.07, 1], [2.42, 0.96, 0.4, 1.17, 1], [2.02, 1.02, 0.33, 1.36, 0.95, 2],
    [1.55, 1.02, 0.33, 1.72, 0.92, 2, -0.12], [1.1, 1.01, 0.33, 2.03, 0.9, 1, -0.32], [0.75, 1.0, 0.33, 2.15, 0.9, 1],
    [0.4, 1.0, 0.33, 2.2, 0.9], [-2.3, 1.0, 0.33, 2.25, 0.9], [-2.62, 0.99, 0.35, 2.22, 0.9], [-2.74, 0.94, 0.38, 2.14, 0.9],
  ];
  const g = new GB(), well = wheels(g, [0.42, 0.4, 0, 0.84, 1.6, -1.7, 1, 0.33], 1);
  const paint = paintMat(well, { color: 0xf3f5f7, roughness: 0.36, metalness: 0.04, clearcoat: 0.8, clearcoatRoughness: 0.12, envMapIntensity: 1.1 });
  const [bodyG, glassG] = loft(st);
  const body = new Mesh(bodyG, paint), glass = new Mesh(glassG, glassMat(0.4));
  const lights = new GB(), tail = new GB(), seams = new GB(), dark = 0x1d2024, cyan = 0x14c8e0, M = { m: T.metal };
  cabin(g, { sy: 0.86, fz: 0.86, dz: 1.62, dy: 1.32, w: 0.86, c: 0x2c2f35, base: [1.98, 1.33] });
  g.rbox(1.78, 1.76, 0.05, 0.03, 0x2b2e33, { y: 1.22, z: 0.38, m: T.panel }); // bulkhead
  let n = g.vc; g.box(1.4, 0.2, 5, 0x15171a, { y: 0.36 }).dry(n);
  // the steel bumper, its corners swept back, the bull bar and the shackles; the one at the back
  g.rbox(1.5, 0.3, 0.24, 0.05, dark, { y: 0.5, z: 2.62, ...M }).rbox(1.96, 0.24, 0.16, 0.05, dark, { y: 0.5, z: -2.78, ...M })
    .tube([[-0.5, 0.6, 2.7], [-0.44, 0.84, 2.78], [0, 0.87, 2.8], [0.44, 0.84, 2.78], [0.5, 0.6, 2.7]], 0.035, dark, M, 20, 7).box(0.9, 0.03, 0.03, dark, { y: 0.965, z: 2.6 });
  // the roof rack: slats, a rail all the way round, the relay mast sections, the whip aerial
  for (const y of [2.31, 2.43]) for (const x of [-0.82, 0.82]) g.tube([[0, y, 0.8], [x * 0.9, y, 0.78], [x, y, 0.6], [x, y, -0.8], [x, y, -2.3], [x * 0.9, y, -2.48], [0, y, -2.5]], 0.02, dark, M, 30, 6);
  for (let i = 0; i < 9; i++) g.rbox(1.64, 0.03, 0.05, 0.01, dark, { y: 2.31, z: 0.65 - i * 0.38, ...M });
  g.cyl(0.012, 0.012, 0.9, dark, { x: -0.6, y: 2.75, z: 0.5, ...M }, 6);
  n = g.vc; for (const [w, y, z, h] of [[0.94, 1.36, 2.02, 0.02], [0.83, 2.05, 0.86, 0.07]]) g.tube([[-w, y, z], [0, y + h, z + 0.04], [w, y, z]], 0.035, 0x111316, { m: T.plastic }, 10, 6); // the windscreen's black frame: below, above, both sides (and no snow on it)
  for (const s of [-1, 1]) {
    // livery stripe (on the door side it skips the sliding door, which carries its own piece)
    if (s < 0) g.box(0.014, 0.14, 4.4, cyan, { x: -1.015, y: 1.05, z: -0.4, m: T.gloss });
    else g.box(0.014, 0.14, 1.4, cyan, { x: 1.009, y: 1.05, z: -1.9, m: T.gloss }).box(0.014, 0.14, 1.6, cyan, { x: 1.017, y: 1.05, z: 1.05, m: T.gloss });
    // paw logo on the cargo side, behind the sliding door
    g.cyl(0.21, 0.21, 0.014, cyan, { x: s * 1.009, y: 1.44, z: -1.75, rz: P / 2, m: T.gloss }, 20);
    for (const [dy, dz] of [[0.25, -0.24], [0.36, -0.08], [0.36, 0.08], [0.25, 0.24]]) g.cyl(0.075, 0.075, 0.014, cyan, { x: s * 1.009, y: 1.44 + dy, z: -1.75 + dz, rz: P / 2, m: T.gloss }, 14);
    g.tube([[s * 0.94, 1.36, 2.02], [s * 0.92, 1.72, 1.5], [s * 0.83, 2.05, 0.86]], 0.035, 0x111316, { m: T.plastic }, 10, 6);
  }
  g.dry(n);
  // three screens of light on the dashboard: figures, a radar, figures
  for (const x of [-0.6, -0.24, 0.12]) {
    for (const s of [-1, 1]) seams.box(0.32, 0.006, 0.004, 0x9ab0b8, { x, y: 1.45 + s * 0.09, z: 1.6 }).box(0.006, 0.18, 0.004, 0x9ab0b8, { x: x + s * 0.16, y: 1.45, z: 1.6 }).torus(0.045 + s * 0.02, 0.003, 0xffffff, { x: -0.24, y: 1.45, z: 1.6 }, 4, 20);
    if (x !== -0.24) for (let i = 0; i < 6; i++) seams.box(0.02, 0.02 + ((i * 7) % 5) * 0.022, 0.004, 0xffffff, { x: x - 0.1 + i * 0.04, y: 1.45, z: 1.6 });
  }
  for (const s of [-1, 1]) {
    for (const z of [1.2, 0.43]) g.box(0.012, 0.86, 0.012, 0x1b1d21, { x: s * 1.012, y: 0.8, z }); // cab door seams
    g.rbox(0.03, 0.04, 0.16, 0.01, 0xc9ced3, { x: s * 1.015, y: 1.14, z: 0.56, ...M }); // door handles
    g.rbox(0.18, 0.07, 0.12, 0.03, 0xe8ebee, { x: s * 1.09, y: 1.34, z: 1.3, m: T.gloss }); // mirrors: cameras
    g.rbox(0.62, 0.28, 0.22, 0.05, dark, { x: s * 0.94, y: 0.5, z: 2.46, ry: s * 0.62, ...M }).torus(0.045, 0.014, 0xaab0b6, { x: s * 0.5, y: 0.38, z: 2.76, ry: P / 2, ...M }, 6, 12);
    g.cyl(0.07, 0.07, 2.9, 0xb7bec5, { x: s * 0.1 - 0.5, y: 2.41, z: -0.75, rx: P / 2, ...M }, 10); // relay mast sections
    g.cyl(0.06, 0.06, 1.5, dark, { y: 0.2, z: s > 0 ? 1.6 : -1.7, rz: P / 2, ...M }); // axles
    for (const z of [0.5, -0.85, -2.2]) g.box(0.05, 0.2, 0.1, dark, { x: s * 0.8, y: 2.23, z, ...M }); // the rack's feet
    // head lamps round the corners: dark panes, and in them the lines of light of the owner's picture; a lamp in each corner of the bumper
    for (const [x, z, a, w] of [[0.57, 2.625, 0.12, 0.34], [0.865, 2.535, 0.66, 0.33]]) {
      const o = { x: s * x, z, ry: s * a }, l = { ...o, z: z + 0.025 };
      g.rbox(w, 0.27, 0.05, 0.02, 0x0b0c0e, { ...o, y: 0.83, m: T.gloss }); lights.box(w * 0.94, 0.022, 0.03, 0xffffff, { ...l, y: 0.94 }).box(0.13, 0.045, 0.03, 0xffffff, { ...l, y: 0.86 });
    }
    lights.box(0.022, 0.21, 0.03, 0xffffff, { x: s * 0.985, y: 0.835, z: 2.47, ry: s * 0.66 }).box(0.17, 0.022, 0.03, 0xffffff, { x: s * 0.925, y: 0.73, z: 2.52, ry: s * 0.66 }).box(0.13, 0.06, 0.03, 0xffffff, { x: s * 0.97, y: 0.52, z: 2.57, ry: s * 0.62 });
    tail.rbox(0.05, 0.7, 0.05, 0.02, 0xff2040, { x: s * 0.9, y: 1.3, z: -2.74 });
  }
  // the relay cubes, 5.4 cm on the roof and 3.6 cm on the shelves (v80, the owner: "only 18% of their current size"): graphite, a cyan line of light through each row
  for (let i = 0; i < 48; i++) g.box(0.054, 0.054, 0.054, 0x2b3038, { x: 0.18 + (i % 8) * 0.075, y: 2.36, z: -2.2 + (i >> 3) * 0.075, ...M });
  for (let i = 0; i < 6; i++) seams.box(0.58, 0.006, 0.0545, 0xffffff, { x: 0.4425, y: 2.36, z: -2.2 + i * 0.075 });
  // the cargo bays behind the doors: a dark opening with two shelves of relay cubes (graphite faces, cyan seams)
  const bay = new GB(), rk = new GB(), rb = new GB(); // (rk, rb: the rear one's, on its own: in the ending one looks right in)
  rk.box(1.64, 1.64, 0.01, 0x0d0f12, { y: 1.26, z: -2.762, m: T.plain }); g.box(0.01, 1.16, 1.31, 0x0d0f12, { x: 1.006, y: 1.42, z: -0.475, m: T.plain });
  for (const z of [-0.9125, -0.0375]) g.box(0.01, 0.39, 0.435, 0x0d0f12, { x: 1.006, y: 0.645, z, m: T.plain }); // (v51) round the snack fridge
  for (const y of [0.88, 1.19, 1.5, 1.81]) {
    rk.box(1.6, 0.03, 0.03, 0x8a9099, { y: y - 0.035, z: -2.768, ...M }); g.box(0.03, 0.03, 1.27, 0x8a9099, { x: 1.009, y: y - 0.035, z: -0.475, ...M });
    for (const u of [0, 0.045]) {
      for (let i = 0; i < 31; i++) i < 17 ? rk.box(0.036, 0.036, 0.006, 0x4a525d, { x: (i - 8) * 0.09, y: y + u, z: -2.767, ...M }) : g.box(0.006, 0.036, 0.036, 0x4a525d, { x: 1.012, y: y + u, z: -1.02 + (i - 17) * 0.084, ...M });
      rb.box(1.5, 0.005, 0.004, 0xffffff, { y: y + u, z: -2.771 }); bay.box(0.004, 0.005, 1.14, 0xffffff, { x: 1.016, y: y + u, z: -0.475 });
    }
  }
  // loading bays painted on the asphalt behind the van and beside the side door: they light up when Purr steps in
  const marks = new GB();
  const frame = (cx, cz, w, d) => { for (const [a, b, ww, dd] of [[0, -d / 2, w, 0.07], [0, d / 2, w, 0.07], [-w / 2, 0, 0.07, d], [w / 2, 0, 0.07, d]]) marks.box(ww, 0.01, dd, 0xffffff, { x: cx + a, y: 0.03, z: cz + b }); };
  frame(0, -3.95, 2.1, 1.9); frame(0, -3.95, 0.42, 0.42); frame(1.95, -0.47, 1.45, 1.6); frame(1.95, -0.47, 0.42, 0.42);
  const extra = new Mesh(g.build(), SHARED.near);
  body.castShadow = body.receiveShadow = extra.castShadow = extra.receiveShadow = true;
  const headMat = nearHole(glowMat({ color: hdr(0xffffff, 0.4) })), tailMat = nearHole(glowMat({ color: hdr(0xff3048, 0.5) }));
  const beaconMat = nearHole(glowMat({ color: hdr(0xffa020, 1), vertexColors: false }));
  const beacon = new Mesh(new GB().cyl(0.09, 0.12, 0.13, 0xffffff, { y: 2.24, z: 0.86 }, 14).build(), beaconMat);
  const seamMat = nearHole(glowMat({ color: hdr(PAL.cyan, 1.8) })), bayMat = glowMat({ color: hdr(PAL.cyan, 0.8), vertexColors: false });
  up.add(body, glass, extra, new Mesh(lights.build(), headMat), new Mesh(tail.build(), tailMat), beacon, new Mesh(seams.build(), seamMat), new Mesh(bay.build(), seamMat));
  // an off-road tyre: the plain one with two rows of lugs and a dark rim
  const tg = tyre(new GB(), 0, 0, 0, 1, 0.47, 0.4, 0x33373d);
  n = tg.vc; for (let i = 0; i < 52; i++) { const a = (i / 26) * P, s = i & 1 ? 1 : -1, y = Math.cos(a), z = Math.sin(a); tg.box(0.15, 0.06, 0.075, 0x17181a, { x: s * 0.1, y: y * 0.48, z: z * 0.48, rx: a, ry: s * 0.2, m: T.plastic }).box(0.05, 0.13, 0.06, 0x17181a, { x: s * 0.185, y: y * 0.43, z: z * 0.43, rx: a, m: T.plastic }); } tg.dry(n);
  const paintMarks = new Mesh(marks.build(), bayMat), rack = new Group().add(new Mesh(rk.build(), SHARED.near), new Mesh(rb.build(), seamMat)), tb = tg.build(); root.add(paintMarks); up.add(rack);
  // (v60: the wheels turn, now that it drives in the ending)
  const rolls = [-1, 1].flatMap((s) => [1.6, -1.7].map((z) => { const w = new Mesh(tb, SHARED.near); w.position.set(s * 0.84, 0.5, z); w.rotation.y = s < 0 ? P : 0; w.castShadow = w.receiveShadow = true; root.add(w); return w; }));
  // rear doors hinge at the corners (pivot groups); the side door slides out and back along the body. Their
  // windows are dark privacy glass in a black rubber frame.
  const tint = nearHole(new MeshPhysicalMaterial({ color: 0x07090c, roughness: 0.04, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2 }));
  const rear = [-1, 1].map((s) => {
    const piv = new Group(); piv.position.set(s * 0.84, 0, -2.79);
    const d = new GB().rbox(0.82, 1.66, 0.03, 0.012, 0xffffff, { x: -s * 0.42, y: 1.26 }).rbox(0.64, 0.5, 0.036, 0.05, 0x111316, { x: -s * 0.42, y: 1.7 })
      .rbox(0.05, 0.16, 0.04, 0.01, 0xc9ced3, { x: -s * 0.72, y: 1.2, z: -0.03 });
    const m = new Mesh(d.build(), paint); m.castShadow = true; piv.add(m, new Mesh(new GB().rbox(0.58, 0.44, 0.04, 0.045, 0xffffff, { x: -s * 0.42, y: 1.7 }).build(), tint)); up.add(piv);
    return piv;
  });
  const side = new Group(); side.position.set(1.03, 0, -0.475);
  const sd = new GB().rbox(0.025, 1.6, 1.35, 0.01, 0xffffff, { y: 1.22 }).rbox(0.032, 0.44, 1.06, 0.05, 0x111316, { y: 1.72, z: 0.1 })
    .box(0.03, 0.14, 1.35, cyan, { y: 1.05 }).rbox(0.04, 0.05, 0.18, 0.01, 0xc9ced3, { x: 0.02, y: 1.18, z: 0.5 });
  const sm = new Mesh(sd.build(), paint); sm.castShadow = true; side.add(sm, new Mesh(new GB().rbox(0.036, 0.38, 1.0, 0.045, 0xffffff, { y: 1.72, z: 0.1 }).build(), tint)); up.add(side);
  // (v51, the owner's snacks) a mini fridge built in under the side bay's lower shelf. Like the cube racks it is drawn
  // within the 1.7 cm between the van's side and its closed sliding door: a lit white inside (it glows while open)
  // with a wire shelf, two tins and a bottle, the day's snack pouch on the shelf, a mint frame, and a mint door with
  // the paw logo and a white liner, hinged at its back edge; it opens with the van's doors (game.js)
  const fr = new GB(), mint = 0xa8e6d4, Z0 = -0.475, F = { x: 1.0125, m: T.gloss };
  for (const s of [-1, 1]) fr.box(0.008, 0.39, 0.02, mint, { ...F, y: 0.645, z: Z0 + s * 0.21 });
  for (const y of [0.835, 0.462]) fr.box(0.008, 0.024, 0.44, mint, { ...F, y, z: Z0 });
  fr.box(0.006, 0.01, 0.4, 0xc0c8cf, { x: 1.014, y: 0.652, z: Z0, m: T.metal }).box(0.002, 0.014, 0.4, 0x8d98a1, { x: 1.0118, y: 0.641, z: Z0 });
  for (const z of [-0.36, -0.44]) fr.rbox(0.004, 0.036, 0.075, 0.006, 0xc8ced4, { x: 1.0135, y: 0.494, z, m: T.metal }).rbox(0.0045, 0.018, 0.076, 0.004, 0x2a7fd0, { x: 1.0135, y: 0.494, z });
  fr.rbox(0.004, 0.1, 0.055, 0.012, 0xf4efe3, { x: 1.0135, y: 0.526, z: -0.6 }).rbox(0.004, 0.04, 0.026, 0.006, 0xf4efe3, { x: 1.0135, y: 0.59, z: -0.6 }).rbox(0.0045, 0.014, 0.028, 0.004, 0x2a7fd0, { x: 1.0135, y: 0.613, z: -0.6 });
  const fridgeMat = glowMat({ color: hdr(0xdff4ff, 0.02), vertexColors: false });
  const fridge = new Group(), door = new Group(); door.position.set(1.0125, 0, Z0 - 0.215);
  const dg = new GB().rbox(0.006, 0.37, 0.43, 0.004, mint, { y: 0.648, z: 0.215, m: T.gloss }).rbox(0.002, 0.33, 0.39, 0.01, 0xeef3f5, { x: -0.004, y: 0.648, z: 0.215 })
    .rbox(0.001, 0.18, 0.022, 0.004, 0x5c6a70, { x: 0.0035, y: 0.648, z: 0.392 }).cyl(0.05, 0.05, 0.001, 0x14c8e0, { x: 0.0035, y: 0.63, z: 0.2, rz: P / 2 }, 16);
  for (const [dy, dz] of [[0.06, -0.055], [0.085, -0.018], [0.085, 0.018], [0.06, 0.055]]) dg.cyl(0.017, 0.017, 0.001, 0x14c8e0, { x: 0.0035, y: 0.63 + dy, z: 0.2 + dz, rz: P / 2 }, 10);
  door.add(new Mesh(dg.build(), SHARED.near));
  const snackIn = new Mesh(new GB().rbox(0.004, 0.13, 0.1, 0.014, 0x5b2bc9, { x: 1.0135, y: 0.725, z: -0.52, m: T.gloss }).rbox(0.0045, 0.06, 0.07, 0.008, 0xf2ede2, { x: 1.0137, y: 0.72, z: -0.52 })
    .box(0.005, 0.026, 0.044, 0xff9a2e, { x: 1.0138, y: 0.72, z: -0.52 }).build(), SHARED.near);
  fridge.add(new Mesh(new GB().box(0.01, 0.37, 0.43, 0xffffff, { x: 1.006, y: 0.645, z: Z0 }).build(), fridgeMat), new Mesh(fr.build(), SHARED.near), door, snackIn);
  up.add(fridge);
  return { root, up, beaconMat, rear, side, bayMat, fridgeDoor: door, snackIn, fridgeMat, rolls, headMat, marks: paintMarks, rack, hole: paint.bay };
}

// ================================================================= PICKUPS, DELIVERIES, TRAPS, PROJECTILES
export const catnipGeometry = () => {
  const g = new GB();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * P * 2, r = 0.07 + (i % 2) * 0.05;
    g.sphere(0.1, i % 2 ? 0x2ee07c : 0x1cc765, { x: Math.cos(a) * r, y: 0.14 + (i % 3) * 0.05, z: Math.sin(a) * r, sx: 0.55, sy: 0.18, sz: 1.0, ry: -a, rx: 0.3 }, 8, 5);
  }
  g.cyl(0.012, 0.016, 0.22, 0x1f8a46, { y: 0.11 }, 5).sphere(0.09, 0x45f096, { y: 0.27, sx: 0.6, sy: 0.25, sz: 1.0, ry: 0.6 }, 8, 5);
  return g.build();
};
// Scrap: a broken corner off a relay cube: a graphite slab with a jagged break and glowing cyan seams along the two
// edges that were the cube's. Returns [body, seams] (the seams are drawn with a glow material).
export const shardGeometry = () => {
  const S = 0.17, D = 0.1, b = new GB(), w = new GB(), y = -S * 0.42, z = -S * 0.42;
  b.ext([[0, 0], [S, 0], [S, 0.38 * S], [0.74 * S, 0.52 * S], [0.84 * S, 0.78 * S], [0.5 * S, 0.86 * S], [0.36 * S, S], [0, S]], D, 0x2b3038, { y, z, m: T.metal }, 0.008, 1);
  w.box(D + 0.012, 0.022, S, 0xffffff, { y, z: z + S / 2 }).box(D + 0.012, S, 0.022, 0xffffff, { y: y + S / 2, z });
  return [b.build(), w.build()];
};
export function deliveryGeometry(kind) {
  const g = new GB();
  if (kind === 'milk') {
    for (const x of [-0.07, 0.07]) g.lathe([[0, 0], [0.06, 0], [0.065, 0.02], [0.065, 0.17], [0.03, 0.23], [0.028, 0.27], [0, 0.27]], 0xf8f8f4, { x, y: 0 }, 12).cyl(0.031, 0.031, 0.03, 0x2f6fd0, { x, y: 0.28 }, 10).box(0.11, 0.06, 0.05, 0x2f6fd0, { x, y: 0.12, z: 0.045 });
  } else if (kind === 'eggs') {
    g.box(0.32, 0.08, 0.17, 0xe0d2b4, { y: 0.04 }).box(0.32, 0.02, 0.17, 0xd0c09e, { y: 0.17, z: -0.09, rx: -1.0 });
    for (let i = 0; i < 6; i++) g.sphere(0.034, 0xf6ead2, { x: -0.11 + (i % 3) * 0.11, y: 0.1, z: i < 3 ? -0.04 : 0.04, sy: 1.25 }, 8, 6);
  } else {
    g.box(0.3, 0.38, 0.2, 0xc49a62, { y: 0.19 }).box(0.3, 0.05, 0.2, 0xb08a5a, { y: 0.4 })
      .cyl(0.025, 0.03, 0.38, 0xe3b26a, { x: 0.06, y: 0.48, z: -0.03, rz: 0.2 }, 8)
      .cone(0.04, 0.18, 0x4caf50, { x: -0.07, y: 0.46, z: 0.04 }, 6).cone(0.03, 0.15, 0x66bb6a, { x: -0.03, y: 0.45, z: 0.06 }, 6).sphere(0.055, 0xe53935, { x: 0.0, y: 0.42, z: -0.05 }, 8, 6);
  }
  return g.build();
}
export const fishCheeseGeometry = () => new GB()
  .cyl(0.3, 0.25, 0.04, 0xf7f7f4, { y: 0.02 }, 20).torus(0.27, 0.012, 0x7fb6d9, { y: 0.045, rx: P / 2 }, 4, 24)
  .sphere(0.5, 0x8fb4c9, { x: -0.08, y: 0.085, sx: 0.3, sy: 0.09, sz: 0.11, ry: 0.3 }, 12, 8).cone(0.07, 0.09, 0x6d93a8, { x: -0.27, y: 0.085, z: 0.06, rz: P / 2, ry: 0.3 }, 5)
  .prism(0.17, 0.11, 0.13, PAL.gold, { x: 0.13, y: 0.04, z: 0.04 }).sphere(0.02, 0xd9a400, { x: 0.12, y: 0.1, z: 0.105 }, 6, 4)
  .build();
// (v51, the owner's snacks) a pet bowl of fish-shaped cat treats, two spilled beside it, and the foil pouch they came
// in leaning on it (drawn with the world material: a glossy bowl, a shiny pouch)
export const snackGeometry = () => {
  const g = new GB(), fish = [[-0.04, 0], [-0.025, 0.014], [0, 0.018], [0.022, 0.009], [0.035, 0.019], [0.032, 0], [0.035, -0.019], [0.022, -0.009], [0, -0.018], [-0.025, -0.014]];
  g.lathe([[0, 0], [0.15, 0], [0.19, 0.015], [0.215, 0.07], [0.2, 0.076], [0.17, 0.036], [0, 0.036]], 0xc8303f, { m: T.gloss }, 24);
  for (let i = 0; i < 13; i++) { // treats piled in the bowl (and two on the ground)
    const out = i > 10, a = i * 2.4, r = out ? 0.27 + (i & 1) * 0.04 : 0.03 + (i % 4) * 0.035;
    g.ext(fish, 0.014, [0xc0803e, 0xa2622c, 0xd99c58][i % 3], { x: Math.cos(a) * r, y: out ? 0.008 : 0.046 + (i % 3) * 0.009, z: Math.sin(a) * r, rz: P / 2 + (i % 2 ? 0.15 : -0.1), ry: a * 1.7 }, 0.004, 3);
  }
  const lean = { x: -0.25, y: 0.105, z: 0.03, rz: -0.32, m: T.gloss };
  g.rbox(0.17, 0.22, 0.045, 0.018, 0x5b2bc9, lean).box(0.172, 0.022, 0.05, 0x8d63f2, { ...lean, x: -0.215, y: 0.21 }) // the pouch and its crimped top
    .rbox(0.12, 0.085, 0.006, 0.012, 0xf2ede2, { ...lean, x: -0.253, y: 0.098, z: 0.054 })
    .ext(fish.map(([a, b]) => [a * 1.3, b * 1.3]), 0.006, 0xff9a2e, { x: -0.253, y: 0.098, z: 0.06, ry: P / 2, rz: -0.32, order: 'ZYX' }, 0, 3); // the label's fish
  return g.build();
};
export const glueGeometry = () => {
  const g = new GB().cyl(0.62, 0.66, 0.035, 0xffaa00, { y: 0.018 }, 18);
  for (const [x, z, r] of [[0.2, 0.1, 0.16], [-0.25, -0.15, 0.13], [0.05, -0.3, 0.1], [-0.1, 0.32, 0.09], [0.4, -0.2, 0.08]]) g.sphere(r, 0xffc34d, { x, y: 0.03, z, sy: 0.4 }, 10, 6);
  return g.build();
};
export const zapMatGeometry = () => new GB().box(3.0, 0.04, 3.0, 0x1d2430, { y: 0.02 }).box(3.1, 0.05, 0.08, 0x3a3e45, { y: 0.03, z: 1.5 }).box(3.1, 0.05, 0.08, 0x3a3e45, { y: 0.03, z: -1.5 }).build();
export const zapMatGlowGeometry = () => {
  const g = new GB();
  for (let i = -2; i <= 2; i++) { g.box(2.8, 0.02, 0.04, 0xffffff, { y: 0.05, z: i * 0.6 }); g.box(0.04, 0.02, 2.8, 0xffffff, { y: 0.05, x: i * 0.6 }); }
  for (let i = 0; i < 9; i++) g.box(0.12, 0.025, 0.12, 0xffffff, { x: ((i % 3) - 1) * 1.2, y: 0.055, z: (((i / 3) | 0) - 1) * 1.2 });
  return g.build();
};
// (v51) the Sticky Zap Mat combo: glue puddles over the mat's glowing grid and a few drips over its edges
export const stickyGeometry = () => {
  const g = new GB();
  // glossy honey-amber lenses (gloss paint's sheen), overlapping into a few spreading pools, two shades, each big one
  // with a soft highlight on its dome so it reads wet
  [[-0.75, -0.45, 0.5, 1.5, 0.4], [-0.35, -0.75, 0.32, 1.2, 1.2], [0.55, 0.45, 0.56, 0.85, 0.3], [0.95, 0.15, 0.3, 1.4, 1.9], [-0.25, 0.85, 0.36, 1.7, 2.6], [0.8, -0.8, 0.34, 1.2, 0.9], [-1.0, 0.45, 0.26, 1, 0], [0.15, 0.05, 0.24, 1.3, 2.2], [1.1, 1.0, 0.18, 1, 0], [-1.12, -1.08, 0.16, 1.4, 0.7]].forEach(([x, z, r, s, a], i) => {
    g.sphere(r, i & 1 ? 0xc97400 : 0xe39000, { x, y: 0.05, z, sx: s, sy: 0.075, sz: 1 / s, ry: a, m: T.gloss }, 14, 6);
    if (r > 0.3) g.sphere(r * 0.32, 0xfff0c8, { x: x - r * 0.3, y: 0.05 + r * 0.07, z: z - r * 0.25, sx: 1.7, sy: 0.08, sz: 0.4, ry: 0.7, m: T.gloss }, 8, 3);
  });
  for (const [x, z] of [[1.5, 0.3], [-0.6, -1.5], [-1.5, 0.9], [0.5, 1.5]]) g.sphere(0.08, 0xd07a00, { x, y: 0.02, z, sy: 0.45, m: T.gloss }, 10, 6);
  return g.build();
};
export const rubbleGeometry = () => new GB()
  .sphere(0.3, 0x76695b, { sy: 0.72, m: T.flag }, 7, 5).sphere(0.21, 0x5f554b, { x: 0.2, y: 0.07, z: 0.06, sy: 0.82, m: T.flag }, 6, 4)
  .box(0.26, 0.14, 0.2, 0x8a4c3a, { x: -0.16, y: 0.12, z: -0.08, ry: 0.6, m: T.brick })
  .build();
export const kibbleGeometry = () => new GB().capsule(0.04, 0.16, 0xffffff, { rx: P / 2 }, 4, 8).build();
export const fishboneGeometry = () => new GB().box(0.025, 0.025, 0.28, 0xffffff).box(0.12, 0.018, 0.018, 0xffffff, { z: 0.05 }).box(0.1, 0.018, 0.018, 0xffffff, { z: -0.02 }).box(0.08, 0.018, 0.018, 0xffffff, { z: -0.08 }).cone(0.05, 0.08, 0xffffff, { z: 0.16, rx: P / 2 }, 4).build();
export const hairballGeometry = () => new GB().ico(0.07, 0xffb060, {}, 1).build();
// (v51) a steel throwing star, lying flat, paw size (about 0.1 m across; drawn at 0.46 m and scaled down): four
// blades with curved edges, each ground to a ridge (its two halves catch the light differently, top and underside),
// a gunmetal hub ring and a dark centre hole. starCoreGeometry: the small charged core shown while it flies.
export const shurikenGeometry = () => {
  const g = new GB(), R = 0.23, v = 0.068 * Math.SQRT1_2, h = 0.016, m = T.metal;
  const M = (s) => [(R + v) / 2, 0, (s * v) / 2 * 0.62]; // edge midpoints pulled in: curved edges
  const C = [0, h, 0], D = [0, -h, 0], Tp = [R, 0, 0], Vp = [v, 0, v], Vm = [v, 0, -v], Mp = M(1), Mm = M(-1);
  for (let i = 0; i < 4; i++) {
    const o = { ry: (i * P) / 2, m };
    g.tris([C, Vp, Mp, C, Mp, Tp, C, Tp, Mm, C, Mm, Vm], 0xd9dfe6, o); // top faces
    g.tris([D, Mp, Vp, D, Tp, Mp, D, Mm, Tp, D, Vm, Mm], 0xb9c0c9, o); // underside
  }
  g.torus(0.052, 0.015, 0x59606a, { rx: P / 2, m }, 6, 18).cyl(0.036, 0.036, 0.05, 0x0d0f12, { m }, 14);
  return g.build().scale(STAR_K, STAR_K, STAR_K);
};
export const STAR_K = 0.22;
export const starCoreGeometry = () => new GB().cyl(0.024, 0.024, 0.004, 0xffffff, { y: 0.027 }, 12).build().scale(0.4, STAR_K, 0.4);
export const acidGeometry = () => { const g = new GB().sphere(0.12, 0xffffff, {}, 18, 12).build(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const [x, y, z] = [0, 1, 2].map((k) => p.getComponent(i, k) * 26), k = 1 + 0.16 * Math.sin(x * 1.7 + y) * Math.cos(z * 1.3 - y * 1.9) - 0.1 * Math.sin(y * 2.3 + z); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } g.computeVertexNormals(); return g; }; // a wobbling gob
export const unitDisc = () => { const g = new CircleGeometry(1, 24); g.rotateX(-P / 2); return g; };
export const waveRing = () => { const g = new TorusGeometry(1, 0.035, 4, 32); g.rotateX(P / 2); return g; };

// ================================================================= NEST (woven, spiked, glowing eggs, stolen groceries)
export function makeNest() {
  const root = new Group();
  const g = new GB();
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * P * 2 * 3.1, r = 1.05 + (i % 5) * 0.12;
    g.cyl(0.05, 0.04, 1.7, i % 3 ? 0x6b5236 : 0x85663f, { x: Math.cos(a) * r, y: 0.35 + (i % 4) * 0.12, z: Math.sin(a) * r, ry: -a + 1.2, rz: P / 2 - 0.25, rx: 0.3 * Math.sin(i) }, 5);
  }
  g.sphere(1.2, 0x4a3b2c, { y: 0.25, sy: 0.45, m: T.dirt }, 14, 8);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * P * 2; g.cone(0.07, 0.55, 0xcfc8b8, { x: Math.cos(a) * 1.45, y: 0.65, z: Math.sin(a) * 1.45, rz: -Math.cos(a) * 0.7, rx: Math.sin(a) * 0.7 }, 5); }
  g.box(0.22, 0.35, 0.22, 0xf8f8f4, { x: 1.2, y: 0.11, z: 0.6, rz: Math.PI / 2, ry: 0.4 }).box(0.3, 0.36, 0.2, 0xc49a62, { x: -1.1, y: 0.18, z: 0.8, ry: -0.3 }); // (v51) on the floor beside the mound, not in the air at its edge
  const mound = new Mesh(g.build(), SHARED.prop); mound.castShadow = true; root.add(mound);
  const eggMat = glowMat({ color: hdr(PAL.green, 2.2) });
  const eggs = new Mesh(new GB().sphere(0.2, 0xffffff, { x: 0.3, y: 0.62, sy: 1.3 }, 10, 8).sphere(0.18, 0xffffff, { x: -0.35, y: 0.58, z: 0.2, sy: 1.3 }, 10, 8).sphere(0.19, 0xffffff, { x: 0.05, y: 0.66, z: -0.35, sy: 1.3 }, 10, 8).sphere(0.16, 0xffffff, { x: -0.1, y: 0.7, z: 0.32, sy: 1.3 }, 10, 8).build(), eggMat);
  root.add(eggs);
  const barG = new Group(); barG.position.y = 2.6; barG.rotation.set(-PITCH, YAW, 0, 'YXZ'); root.add(barG);
  const barBack = new Mesh(new BoxGeometry(2.6, 0.2, 0.05), glowMat({ color: 0x0b1626, vertexColors: false }));
  const barMat = glowMat({ color: hdr(PAL.green, 1.5), vertexColors: false });
  const bar = new Mesh(new BoxGeometry(2.5, 0.13, 0.06), barMat); bar.position.set(0, 0, 0.01);
  barG.add(barBack, bar);
  return { root, eggMat, bar, barMat, barBack };
}

// Iron portcullis set in a brick arch (the sealed gates at the sewers' corners), oriented across local x; part 1 the
// brick frame alone, part 2 the bars alone (the prison's cells raise them, prison.js).
export function gateGeometry(width = 6, part = 0) {
  const g = new GB();
  const H = 3.2;
  if (part !== 2) g.box(0.7, H, 0.7, 0x6b3f30, { x: -width / 2 - 0.35, y: H / 2, m: T.brick }).box(0.7, H, 0.7, 0x6b3f30, { x: width / 2 + 0.35, y: H / 2, m: T.brick })
    .torus(width / 2 + 0.35, 0.35, 0x6b3f30, { y: H, sz: 1.0, rx: 0 }, 6, 18, P);
  if (part === 1) return g.build();
  for (let i = 0; i <= 12; i++) g.cyl(0.05, 0.05, H + 0.6, 0x2a2d31, { x: -width / 2 + (i / 12) * width, y: (H + 0.6) / 2 }, 6).cone(0.07, 0.18, 0x2a2d31, { x: -width / 2 + (i / 12) * width, y: 0.05, rx: P }, 5);
  g.box(width, 0.1, 0.12, 0x2a2d31, { y: 1.0 }).box(width, 0.1, 0.12, 0x2a2d31, { y: 2.2 });
  return g.build();
}
