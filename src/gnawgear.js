// (v51, 21 Dec) Models of the Gnawer arsenal (arsenal.js; the owner's six weapons) and the sewer trap gates (gates.js):
// the Royals' weapons, held and in flight, their traps, armed and sprung, and the gates' bars and posts. Sewer junk is
// rusty and patched (v55: but what a Royal holds in its hand is graphite with an amber light, like its armour); node tech is
// graphite with copper and a cyan band, like the nodes it was torn from.
import { GB } from './geo.js';
import { T } from './gfx.js';

const P = Math.PI, RUST = 0x7a4a2c, RUST2 = 0x5e3a24, IRON = 0x34302c, STEEL = 0x9aa2ab, COPPER = 0xc87a3a, GRAPH = 0x2b3038, CYAN = 0x6fe8ff, CORD = 0x6f6a48;

// ---------------------------------------------------------------- shots and throws (flying along +z)
// a rivet: a domed head and a short shaft (Rivet Gun: rusty; Volt Gun: steel with two cyan charge rings)
export function rivetGeometry(volt) {
  const g = new GB(), m = volt ? T.metal : T.rust;
  g.sphere(0.034, volt ? 0xa4aeb8 : RUST2, { z: 0.035, sz: 0.65, m }, 8, 5).cyl(0.014, 0.014, 0.11, volt ? STEEL : RUST, { z: -0.025, rx: P / 2, m }, 6);
  if (volt) g.torus(0.019, 0.006, CYAN, { z: -0.035, m: T.gloss }, 4, 10).torus(0.019, 0.006, CYAN, { z: -0.062, m: T.gloss }, 4, 10);
  return g.build();
}
// Flea Bomb: a dented tin can punched with holes, flea-ridden nest fluff bursting out of the top. Nano Fleas: a dented
// graphite canister with a copper cap, a cyan band and its status bead.
export function canGB(nano) {
  const g = new GB(), c = nano ? 0x3a4048 : 0x9c968a, m = nano ? T.metal : T.rust;
  g.lathe([[0, -0.07], [0.05, -0.07], [0.052, -0.062], [0.049, -0.02], [0.054, 0.018], [0.05, 0.062], [0, 0.064]], c, { m }, 12)
    .torus(0.05, 0.006, nano ? 0x23272d : 0x6e675c, { y: 0.062, rx: P / 2, m: T.metal }, 4, 14).torus(0.051, 0.006, nano ? 0x23272d : 0x6e675c, { y: -0.068, rx: P / 2, m: T.metal }, 4, 14);
  if (nano) return g.cyl(0.03, 0.034, 0.025, COPPER, { y: 0.075, m: T.metal }, 10).torus(0.053, 0.008, CYAN, { y: 0.0, rx: P / 2, m: T.gloss }, 4, 14).sphere(0.011, CYAN, { y: 0.092, m: T.gloss }, 6, 4);
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + (i % 2) * 0.3, y = -0.045 + (i % 3) * 0.036; g.sphere(0.0075, 0x14100c, { x: Math.cos(a) * 0.051, y, z: Math.sin(a) * 0.051 }, 4, 3); }
  for (let i = 0; i < 5; i++) { const a = i * 1.26; g.ico(0.026 + (i % 2) * 0.008, i % 2 ? 0xb4a68c : 0x9a8a70, { x: Math.cos(a) * 0.022, y: 0.078 + (i % 3) * 0.01, z: Math.sin(a) * 0.022, sy: 0.8 }, 0); }
  return g.box(0.07, 0.045, 0.004, 0xc8b070, { y: -0.01, z: 0.052 }); // a torn label
}
export const canGeometry = (nano) => canGB(nano).build();
// one firecracker of a Rat-a-Tat string, lying along +x, with the length of fuse that runs on to the next one (0.8 m)
export const crackerGeometry = () => new GB()
  .cyl(0.024, 0.024, 0.13, 0xc4231a, { y: 0.024, rz: P / 2, m: T.paint }, 8).cyl(0.025, 0.025, 0.022, 0xe2b440, { x: 0.03, y: 0.024, rz: P / 2 }, 8)
  .cyl(0.021, 0.021, 0.006, 0xe0d2b0, { x: -0.067, y: 0.024, rz: P / 2 }, 8)
  .tube([[0.065, 0.026, 0], [0.28, 0.012, 0.035], [0.52, 0.01, -0.03], [0.8, 0.024, 0]], 0.004, 0x3a2a1a, {}, 14, 3).build();
// a flea: a tiny dark speck (Nano Fleas: a metal one with a cyan glint)
export const fleaGeometry = (nano) => { const g = new GB().sphere(0.021, nano ? 0x56606a : 0x2a1608, nano ? { sy: 0.6, sz: 1.4, m: T.metal } : { sy: 0.6, sz: 1.4 }, 5, 3); if (nano) g.sphere(0.008, CYAN, { y: 0.008, m: T.gloss }, 4, 3); return g.build(); };
// Bomb Drone: four rotors on arms round a node's solar panel, its battery slung under with a cyan band, the antenna,
// the status bead, and a coil of firecracker string under the battery; rotorGeometry: one two-bladed rotor
export const droneGeometry = () => {
  const g = new GB();
  g.rbox(0.34, 0.03, 0.26, 0.01, 0x1a2a4c, { y: 0.06, m: T.gloss });
  for (let i = 1; i < 4; i++) g.box(0.005, 0.031, 0.25, 0x8aa2c8, { x: -0.17 + i * 0.085, y: 0.061 });
  g.box(0.33, 0.031, 0.005, 0x8aa2c8, { y: 0.061 });
  g.cyl(0.05, 0.05, 0.2, GRAPH, { y: 0, rz: P / 2, m: T.metal }, 12).torus(0.052, 0.008, CYAN, { x: 0.03, ry: P / 2, m: T.gloss }, 4, 14).cyl(0.032, 0.032, 0.02, COPPER, { x: 0.105, rz: P / 2, m: T.metal }, 10);
  for (const [x, z] of [[0.22, 0.18], [0.22, -0.18], [-0.22, 0.18], [-0.22, -0.18]]) {
    g.box(0.29, 0.016, 0.022, 0x2a2d32, { x: x / 2, y: 0.045, z: z / 2, ry: -Math.atan2(z, x), m: T.metal }).cyl(0.022, 0.027, 0.05, 0x22252a, { x, y: 0.065, z, m: T.metal }, 8);
  }
  g.cyl(0.004, 0.004, 0.22, STEEL, { x: -0.12, y: 0.18, z: 0.08 }, 4).sphere(0.012, 0xd84a2a, { x: -0.12, y: 0.29, z: 0.08 }, 6, 4).sphere(0.016, 0x7dffa0, { x: 0.13, y: 0.08, z: 0.1, m: T.gloss }, 6, 4);
  for (let i = 0; i < 4; i++) g.cyl(0.018, 0.018, 0.1, 0xc4231a, { x: -0.06 + i * 0.04, y: -0.065, rz: 0.15, m: T.paint }, 6);
  return g.build();
};
export const rotorGeometry = () => new GB().box(0.22, 0.004, 0.026, 0x15171a, {}).cyl(0.012, 0.012, 0.02, 0x6e757e, { m: T.metal }, 6).build();

// ---------------------------------------------------------------- traps, on the ground (y = 0)
// Tripwire Net, armed: two stakes, the wire between them and the folded net beside it
export const netSetGeometry = () => {
  const g = new GB();
  for (const x of [-0.7, 0.7]) g.cyl(0.02, 0.012, 0.26, 0x6a4a2e, { x, y: 0.11, m: T.wood }, 6).sphere(0.03, IRON, { x, y: 0.12 }, 6, 4);
  g.cyl(0.004, 0.004, 1.4, 0xc8ccd2, { y: 0.12, rz: P / 2, m: T.metal }, 4);
  for (let i = 0; i < 4; i++) g.torus(0.2 - i * 0.03, 0.03, i % 2 ? CORD : 0x5e5a3c, { x: 0.25, y: 0.03 + i * 0.035, z: -0.32, rx: P / 2, sx: 1.3 }, 5, 12);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * P * 2; g.sphere(0.025, IRON, { x: 0.25 + Math.cos(a) * 0.26, y: 0.03, z: -0.32 + Math.sin(a) * 0.2 }, 6, 4); }
  return g.build();
};
// the net over Purr: a sagging mesh of thin cord, flaring out onto the ground, weights round its rim
export const netDrapeGeometry = () => {
  const g = new GB(), R = 0.9, H = 0.82, N = 18, K = 7, at = (a, v) => { const r = R * (1 - v ** 1.35) * (1 + 0.05 * Math.sin(a * 5 + v * 7)), y = H * Math.sin(v * P / 2) * (0.9 + 0.1 * Math.cos(a * 3)); return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  for (let k = 1; k <= K; k++) { const pts = []; for (let i = 0; i <= N; i++) pts.push(at((i / N) * P * 2, k / (K + 1.5))); g.tube(pts, 0.008, k % 2 ? 0xa08e5c : 0x8c7a4c, {}, N * 2, 3, true); }
  for (let i = 0; i < N; i++) {
    const a = (i / N) * P * 2, pts = [];
    for (let k = 0; k <= K; k++) pts.push(at(a + Math.sin(k) * 0.04, k / (K + 1.5)));
    pts.push([0, H * 0.98, 0]);
    g.tube(pts, 0.008, 0x9a885a, {}, 14, 3);
    if (i % 2 === 0) g.sphere(0.04, 0x3a3630, { x: Math.cos(a) * R, y: 0.03, z: Math.sin(a) * R }, 6, 4);
  }
  return g.torus(R, 0.016, 0x6e6040, { y: 0.02, rx: P / 2 }, 4, 30).build();
};
// Sensor Net: a small graphite box, its lens to the front (+z), a red light on top, a short antenna and the folded net
// on its back
export const sensorGeometry = () => {
  const g = new GB();
  g.rbox(0.24, 0.13, 0.17, 0.02, GRAPH, { y: 0.067, m: T.metal }).cyl(0.046, 0.05, 0.035, 0x15181c, { y: 0.072, z: 0.095, rx: P / 2, m: T.metal }, 12)
    .sphere(0.037, 0x0c1a28, { y: 0.072, z: 0.108, sz: 0.5, m: T.gloss }, 10, 6).torus(0.047, 0.006, CYAN, { y: 0.072, z: 0.112, m: T.gloss }, 4, 14)
    .cyl(0.015, 0.015, 0.02, 0x2a0a08, { x: 0.075, y: 0.14, m: T.metal }, 8).sphere(0.017, 0xff3a2a, { x: 0.075, y: 0.155, m: T.gloss }, 8, 5)
    .cyl(0.003, 0.003, 0.17, STEEL, { x: -0.09, y: 0.21, z: -0.05 }, 4).box(0.13, 0.01, 0.06, 0x6e757e, { y: 0.134, z: -0.05, m: T.metal });
  for (let i = 0; i < 3; i++) g.torus(0.07 - i * 0.012, 0.02, i % 2 ? CORD : 0x5e5a3c, { y: 0.15 + i * 0.02, z: -0.045, rx: P / 2, sx: 1.5 }, 5, 12);
  return g.build();
};
// Grease Trap: the stolen kitchen tub it comes in (thrown), and the slick it leaves, 4 m across, wet and shiny
export const tubGeometry = () => new GB()
  .lathe([[0, 0], [0.1, 0], [0.122, 0.15], [0.128, 0.152], [0.108, 0.012], [0, 0.014]], 0xe6e2d8, { m: T.gloss }, 14)
  .cyl(0.112, 0.112, 0.01, 0x8a8476, { y: 0.11, m: T.gloss }, 14).box(0.1, 0.06, 0.004, 0x3a6ac8, { y: 0.07, z: 0.112 }).build();
export const slickGeometry = () => {
  const g = new GB();
  // overlapping glossy lenses of pale grey grease (two shades), each big one with a soft highlight so it reads wet
  [[0, 0, 1.25, 1.2, 0], [0.9, 0.6, 0.75, 1.3, 0.5], [-0.95, 0.45, 0.7, 1.1, 2.1], [0.6, -0.95, 0.72, 1.4, 1.2], [-0.7, -0.85, 0.66, 1.2, 2.8], [1.35, -0.2, 0.5, 1.5, 0.2], [-1.4, -0.1, 0.48, 1.3, 1.7], [0.1, 1.3, 0.55, 1.6, 0.9], [-0.2, -1.4, 0.5, 1.3, 2.4]].forEach(([x, z, r, k, a], i) => {
    g.sphere(r, i & 1 ? 0x7c776c : 0x89847a, { x, y: 0.004, z, sx: k, sy: 0.014 / r, sz: 1 / k, ry: a, m: T.gloss }, 16, 5);
    if (r > 0.6) g.sphere(r * 0.3, 0xd6d2c8, { x: x - r * 0.3, y: 0.012, z: z - r * 0.25, sx: 1.7, sy: 0.033 / r, sz: 0.4, ry: 0.7, m: T.gloss }, 8, 3);
  });
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.4, r = 1.95 + (i % 2) * 0.22; g.sphere(0.12 + (i % 3) * 0.05, 0x7c776c, { x: Math.cos(a) * r, y: 0.003, z: Math.sin(a) * r, sy: 0.08, m: T.gloss }, 10, 4); }
  for (let i = 0; i < 6; i++) { const a = i * 1.3, r = 0.4 + (i % 3) * 0.48; g.sphere(0.07 + (i % 2) * 0.03, 0xc8c2b2, { x: Math.cos(a) * r, y: 0.016, z: Math.sin(a) * r, sy: 0.3, m: T.gloss }, 8, 4); } // lumps of fat
  return g.build();
};
// Grease Fire: a node battery at the slick's edge with two bare wires run into the grease
export const greaseRigGeometry = () => new GB()
  .cyl(0.062, 0.062, 0.2, GRAPH, { x: 2.2, y: 0.064, rx: P / 2, m: T.metal }, 14).torus(0.064, 0.009, CYAN, { x: 2.2, y: 0.064, z: 0.03, m: T.gloss }, 4, 16)
  .cyl(0.04, 0.04, 0.03, COPPER, { x: 2.2, y: 0.064, z: 0.115, rx: P / 2, m: T.metal }, 12)
  .tube([[2.2, 0.1, 0.12], [1.95, 0.04, 0.3], [1.55, 0.016, 0.36]], 0.009, 0xd84a2a, {}, 10, 4).tube([[2.2, 0.1, -0.08], [1.95, 0.04, -0.3], [1.5, 0.016, -0.32]], 0.009, 0x222222, {}, 10, 4)
  .sphere(0.02, COPPER, { x: 1.55, y: 0.016, z: 0.36, m: T.metal }, 6, 4).sphere(0.02, COPPER, { x: 1.5, y: 0.016, z: -0.32, m: T.metal }, 6, 4).build();
// Cryo Sludge: chunks of ice frozen round Purr's paws
export const iceGeometry = () => {
  const g = new GB();
  for (let i = 0; i < 10; i++) { const a = i * 0.68, r = 0.16 + (i % 3) * 0.08; g.ico(0.11 + (i % 2) * 0.05, i % 3 ? 0xd2efff : 0xa6d8f2, { x: Math.cos(a) * r, y: 0.05 + (i % 2) * 0.05, z: Math.sin(a) * r, sy: 1.25, rz: (i % 4) * 0.3, m: T.gloss }, 0); }
  return g.build();
};
// a gob of sludge, or of icy slush (Cryo Sludge)
export const dropGeometry = (c) => new GB().sphere(0.075, c, { sy: 0.8, m: T.gloss }, 8, 6).build();

// ---------------------------------------------------------------- held in a Royal's hand (grip at 0, along -y)
// (v55: the first version of each had been a rusty pipe and a brass nozzle, too old for armour that glows)
// Rivet Gun: a slab-sided driver over a taped grip, a barrel in cooling rings, a clip of rivets under it, a line of amber
// charge down each side. Volt Gun: a node battery on its flank, copper coils round the barrel, its lights and muzzle cyan.
const AMBER = 0xffa23c, INK = 0x15181c, MT = { m: T.metal }, GS = { m: T.gloss };
const gunProp = (volt) => {
  const g = new GB(), c = volt ? CYAN : AMBER;
  g.cyl(0.024, 0.028, 0.13, INK, { y: -0.01, z: -0.03 }, 8).rbox(0.058, 0.27, 0.084, 0.014, GRAPH, { y: -0.09, z: 0.03, ...MT }, 2).rbox(0.036, 0.07, 0.056, 0.012, INK, { y: 0.06, z: 0.034, ...MT })
    .cyl(0.024, 0.027, 0.25, 0x59616b, { y: -0.33, z: 0.03, ...MT }, 14).rbox(0.032, 0.13, 0.05, 0.008, INK, { y: -0.14, z: -0.035, ...MT })
    .box(0.0605, 0.17, 0.007, c, { y: -0.1, z: 0.046, ...GS }).torus(0.027, 0.007, c, { y: -0.452, z: 0.03, rx: P / 2, ...GS }, 5, 16);
  for (let i = 0; i < 4; i++) g.sphere(0.011, STEEL, { y: -0.1 - i * 0.025, z: -0.063, ...MT }, 6, 4).torus(volt ? 0.036 : 0.031, 0.008, volt ? COPPER : GRAPH, { y: -0.28 - i * 0.04, z: 0.03, rx: P / 2, ...MT }, 5, 16);
  if (volt) g.rbox(0.07, 0.15, 0.05, 0.012, GRAPH, { x: 0.05, y: -0.16, z: 0.03, ...MT }).box(0.072, 0.018, 0.052, CYAN, { x: 0.05, y: -0.12, z: 0.03, ...GS });
  return g;
};
// Sludge Thrower: a nozzle on a hose back to the canister on the forearm, a window of glowing green round it. Cryo Sludge:
// the canister white and frosted over, its window cyan, a node battery running the cooler.
const sludgeProp = (cryo) => {
  const g = new GB(), c = cryo ? CYAN : 0x9dff4a, at = { x: 0.02, z: -0.06 };
  g.cyl(0.03, 0.036, 0.16, GRAPH, { y: -0.1, ...MT }, 14).cyl(0.038, 0.02, 0.07, 0x59616b, { y: -0.21, ...MT }, 14).torus(0.022, 0.006, c, { y: -0.245, rx: P / 2, ...GS }, 5, 14)
    .tube([[0, 0.0, 0], [0.06, 0.08, 0.04], [0.09, 0.2, 0.02], [0.05, 0.3, -0.04]], 0.021, INK, {}, 14, 7)
    .cyl(0.075, 0.075, 0.26, cryo ? 0xd4ecf6 : GRAPH, { ...at, y: 0.42, ...GS }, 18).cyl(0.0765, 0.0765, 0.075, c, { ...at, y: 0.42, ...GS }, 18);
  for (const y of [0.3, 0.375, 0.465, 0.54]) g.torus(0.075, 0.009, INK, { ...at, y, rx: P / 2, ...MT }, 5, 18);
  if (cryo) {
    g.rbox(0.06, 0.1, 0.06, 0.01, GRAPH, { x: 0.11, y: 0.42, z: -0.06, ...MT }).box(0.062, 0.014, 0.062, CYAN, { x: 0.11, y: 0.45, z: -0.06, ...GS });
    for (let i = 0; i < 6; i++) { const a = i * 1.05; g.ico(0.02, 0xf2fbff, { x: 0.02 + Math.cos(a) * 0.072, y: 0.33 + (i % 3) * 0.09, z: -0.06 + Math.sin(a) * 0.072, ...GS }, 0); }
  }
  return g;
};
// Rat-a-Tat: a bundle of six red firecrackers on one fuse
const crackersProp = () => {
  const g = new GB();
  for (let i = 0; i < 6; i++) g.cyl(0.022, 0.022, 0.13, 0xc4231a, { x: ((i % 3) - 1) * 0.046, y: -0.09, z: i < 3 ? 0.022 : -0.022, m: T.paint }, 8);
  return g.torus(0.075, 0.008, 0xe2b440, { y: -0.09, rx: P / 2, sz: 0.55 }, 4, 14).tube([[0.046, -0.02, 0.02], [0.08, 0.03, 0.03], [0.12, 0.02, -0.01]], 0.004, 0x3a2a1a, {}, 8, 3);
};
// prop geometries by weapon and tier
export function propGeometries() {
  const at = (g, y) => { g.transform(0, 0, 0, y); return g.build(); };
  return {
    gun: [gunProp(false).build(), gunProp(true).build()],
    sludge: [sludgeProp(false).build(), sludgeProp(true).build()],
    flea: [at(canGB(false), -0.1), at(canGB(true), -0.1)],
    crackers: [crackersProp().build(), droneGeometry().translate(0, -0.2, 0)],
  };
}

// ---------------------------------------------------------------- sewer trap gates
// Bars that rise out of a slot in the floor, `w` wide across local x: thick iron uprights 0.26 m apart (a rat slips
// through, a cat doesn't), two riveted straps, a heavy bottom rail, and a riveted top beam in hazard stripes that comes
// up first; they reach from the canal bed to 2.4 m.
export function gateBarsGeometry(w) {
  const g = new GB(), n = Math.max(2, Math.round(w / 0.26)), y0 = -0.66, y1 = 2.16;
  for (let i = 0; i <= n; i++) {
    const x = -w / 2 + (i / n) * w;
    g.cyl(0.05, 0.05, y1 - y0, i % 3 ? 0x4a3e34 : 0x5e4a3a, { x, y: (y0 + y1) / 2, m: T.rust }, 6);
  }
  for (const y of [0.5, 1.35]) {
    g.box(w + 0.1, 0.11, 0.06, 0x54463a, { y, m: T.rust });
    for (let i = 0; i <= n; i += 2) for (const z of [0.035, -0.035]) g.sphere(0.024, 0x7a6a5a, { x: -w / 2 + (i / n) * w, y, z, m: T.metal }, 5, 4);
  }
  g.box(w + 0.1, 0.14, 0.1, 0x2e2925, { y: y0 + 0.07, m: T.rust });
  g.rbox(w + 0.3, 0.28, 0.26, 0.03, 0x2a2c30, { y: y1 + 0.1, m: T.metal });
  const k = Math.round(w / 0.5);
  for (let i = 0; i < k; i++) for (const z of [0.132, -0.132]) g.box(w / k, 0.2, 0.01, i % 2 ? 0x161616 : 0xe0b020, { x: -w / 2 + (i + 0.5) * (w / k), y: y1 + 0.1, z, m: T.paint });
  for (let i = 0; i <= k; i += 2) for (const z of [0.14, -0.14]) g.sphere(0.03, 0x8a8e94, { x: -w / 2 + i * (w / k), y: y1 + 0.2, z, m: T.metal }, 5, 4);
  return g.build();
}
// red lamps on top of a gate's posts, lit while it is shut (a glow material)
export function gateLampGeometry(w) {
  const g = new GB();
  for (const s of [-1, 1]) g.sphere(0.1, 0xffffff, { x: s * (w / 2 + 0.2), y: 2.78 }, 10, 8);
  return g.build();
}
// The frame each gate stands in (merged into the sewer walls): steel posts with hazard bands at both ends and the
// grimy steel slot in the floor the bars sink into.
export function gateFrameGB(w) {
  const g = new GB();
  for (const s of [-1, 1]) {
    const x = s * (w / 2 + 0.2);
    g.rbox(0.34, 2.7, 0.42, 0.03, 0x4a4f57, { x, y: 1.2, m: T.metal }).rbox(0.4, 0.14, 0.48, 0.02, 0x2e3238, { x, y: 2.58, m: T.metal }).cyl(0.13, 0.15, 0.1, 0x1c1e22, { x, y: 2.68, m: T.metal }, 10);
    for (let k = 0; k < 4; k++) g.box(0.35, 0.12, 0.43, k % 2 ? 0x1a1a1a : 0xe0b020, { x, y: 0.35 + k * 0.12, m: T.paint });
    g.cyl(0.05, 0.05, 0.5, 0x2a2d31, { x: x - s * 0.22, y: 2.3, rz: P / 2, m: T.metal }, 8);
  }
  g.box(w, 0.03, 0.26, 0x1c1e20, { y: 0.012, m: T.metal }).box(w, 0.032, 0.05, 0x5c636c, { y: 0.014, z: 0.15, m: T.metal }).box(w, 0.032, 0.05, 0x5c636c, { y: 0.014, z: -0.15, m: T.metal });
  return g;
}
// A chained ladder: two lengths of chain crossed over the rails (local x across them, y up, +z out into the tunnel)
// and a brass padlock where they cross.
export function ladderChainGeometry() {
  const g = new GB(), link = (x0, y0, x1, y1) => {
    const len = Math.hypot(x1 - x0, y1 - y0), n = Math.round(len / 0.046), a = Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i <= n; i++) {
      const t = i / n, sag = Math.sin(t * P) * 0.035;
      g.torus(0.021, 0.0055, IRON, { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t - sag, z: 0.05 + (i % 2) * 0.004, sx: 1.5, rx: i % 2 ? P / 2 : 0, rz: a, order: 'ZYX', m: T.metal }, 4, 8);
    }
  };
  link(-0.36, 1.48, 0.36, 0.82); link(-0.36, 0.82, 0.36, 1.48);
  // wrapped round each rail where the chain ends
  for (const x of [-0.3, 0.3]) for (const y of [0.82, 1.48]) g.torus(0.05, 0.009, IRON, { x, y, rx: P / 2, m: T.metal }, 4, 10);
  return g.rbox(0.075, 0.088, 0.032, 0.012, 0xb48a3c, { y: 1.06, z: 0.075, m: T.metal }, 2)
    .torus(0.025, 0.0065, 0xc9ced4, { y: 1.104, z: 0.075, m: T.metal }, 4, 10, P)
    .box(0.012, 0.022, 0.006, 0x1a1612, { y: 1.05, z: 0.093 }).build();
}
