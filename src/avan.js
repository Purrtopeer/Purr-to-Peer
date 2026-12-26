// (v61) The armored van that takes Bom away (the owner, 25 December): big, black and green, six wheels, a ram in front, a gun ring and green beacons on the
// roof, a hold with a cage behind two steel doors and a ramp. Drawn first for his comic book (tools/comic/van67.js). Its front faces +z; metres.
import { Group, Mesh, MeshPhysicalMaterial } from 'three';
import { GB } from './geo.js';
import { T, glowMat, hdr, worldMat } from './gfx.js';
import { tyre, paintMat } from './cars.js';

const { sin, cos, abs, atan2, asin, PI: P } = Math;
export function armoredVan() {
  const GN = 0x4dff2a, B0 = 0x0d0f11, B1 = 0x15181b, B2 = 0x24282d, G0 = 0x0f3f1a, G1 = 0x1b6a2a, ST = 0x8d969f, BO = 0x4a5058, D1 = 0x2a2e33, D2 = 0x3a4047, M = { m: T.metal }, S = { m: T.gloss }, L = { m: T.plain }, PL = { m: T.plastic };
  const root = new Group(), p = new GB(), g = new GB(), l = new GB(), hl = new GB(), red = new GB(), inn = new GB(), wy = 0.58, R = 0.58, AX = [2.42, -1.12, -2.42];
  const both = (f) => { f(1); f(-1); }, arc = (zc, r) => { const a0 = asin(0.1 / r), o = []; for (let i = 0; i <= 9; i++) { const a = a0 + (i / 9) * (P - 2 * a0); o.push([zc + r * cos(a), wy + r * sin(a)]); } return o; };
  // the hull: a low, wide tub with the arches cut out, the cab on it, and a hollow box behind
  p.ext([[3.5, 0.68], ...arc(AX[0], 0.76), [1.5, 0.68], [-0.3, 0.68], ...arc(AX[1], 0.72), ...arc(AX[2], 0.72), [-3.62, 0.68], [-3.62, 1.16], [0.42, 1.16], [0.42, 1.7], [2.4, 1.7], [3.34, 1.56], [3.74, 1.3], [3.74, 0.98]], 2.5, B1, {}, 0.045)
    .ext([[0.4, 1.66], [2.44, 1.66], [2.36, 1.98], [1.34, 2.98], [1.1, 3.08], [0.4, 3.08]], 2.24, B1, {}, 0.05).rbox(2.2, 0.1, 3.92, 0.03, B1, { y: 3.03, z: -1.56 }).rbox(2.1, 1.9, 0.08, 0.02, B0, { y: 2.05, z: 0.42 });
  both((s) => { // a chamfered shoulder where the tub meets the box, a strip of light over it
    const x = s * 1.2;
    p.ext([[-3.6, 1.14], [-3.6, 2.92], [-3.44, 3.08], [0.45, 3.08], [0.45, 1.14]], 0.12, B1, { x: s * 1.075 }, 0.03).rbox(0.15, 0.15, 7.0, 0.03, B2, { x: s * 1.17, y: 1.68, z: -0.12, rz: P / 4 }).rbox(0.13, 0.13, 4.5, 0.03, B2, { x: s * 1.08, y: 3.02, z: -1.35, rz: P / 4 }); l.box(0.012, 0.026, 5.55, GN, { x: s * 1.247, y: 1.735, z: -0.75 });
    // armour plates bolted to the box, one of them with a slit, a green slash painted across all three
    for (const [i, z] of [[0, -2.92], [1, -1.62], [2, -0.32]]) { p.rbox(0.07, 1.06, 1.2, 0.022, i === 1 ? B2 : B1, { x: s * 1.15, y: 2.36, z }); for (const dy of [-0.45, 0.45]) for (const dz of [-0.52, 0, 0.52]) g.cyl(0.022, 0.026, 0.02, BO, { x, y: 2.36 + dy, z: z + dz, rz: P / 2, ...M }, 6); }
    for (const [z, w] of [[-2.05, 0.36], [-1.56, 0.16], [-1.28, 0.07]]) p.ext([[z, 1.86], [z + w, 1.86], [z + w + 0.62, 2.86], [z + 0.62, 2.86]], 0.02, G1, { x: s * 1.194 }, 0.004);
    p.rbox(0.05, 0.2, 0.84, 0.02, B0, { x: s * 1.172, y: 2.52, z: -0.32 }); l.rbox(0.03, 0.055, 0.68, 0.01, GN, { x: s * 1.19, y: 2.52, z: -0.32 }); for (let i = 0; i < 5; i++) g.rbox(0.02, 0.1, 0.02, 0.004, B0, { x, y: 2.52, z: -0.56 + i * 0.12, ...S });
    // the skirts between the wheels, steps
    p.rbox(0.09, 0.4, 1.7, 0.025, B2, { x: s * 1.24, y: 0.95, z: 0.62 }).rbox(0.03, 0.06, 1.62, 0.01, G1, { x: s * 1.287, y: 0.83, z: 0.62 }); for (const z of [0.0, 0.62, 1.24]) g.cyl(0.02, 0.024, 0.02, BO, { x: s * 1.29, y: 1.06, z, rz: P / 2, ...M }, 6); g.rbox(0.26, 0.045, 1.2, 0.015, 0x2c3035, { x: s * 1.3, y: 0.56, z: 0.62, ...M });
    // the cab's door: a grab rail, a window like a gun slit, a mirror
    p.rbox(0.05, 1.3, 1.0, 0.03, B2, { x: s * 1.125, y: 2.2, z: 1.06 }).ext([[0.66, 2.36], [1.42, 2.36], [1.18, 2.74], [0.66, 2.74]], 0.03, B0, { x: s * 1.145 }, 0.012); inn.ext([[0.72, 2.41], [1.34, 2.41], [1.14, 2.69], [0.72, 2.69]], 0.012, 0x030a05, { x: s * 1.164 }, 0.004);
    g.tube([[s * 1.15, 1.9, 0.68], [s * 1.23, 1.95, 0.68], [s * 1.23, 2.2, 0.68], [s * 1.15, 2.25, 0.68]], 0.014, ST, M, 14, 7).rbox(0.07, 0.36, 0.2, 0.02, B1, { x: s * 1.36, y: 2.3, z: 1.62, ...PL }); for (const [a, b] of [[2.5, 2.44], [2.1, 2.18]]) g.tube([[s * 1.1, a, 1.58], [s * 1.25, a + 0.02, 1.63], [s * 1.34, b, 1.62]], 0.018, D1, M, 10, 6);
    // arches: a rolled lip and a dark housing; a ring of green in each rim
    for (const z of AX) { const n = g.vc, r = z > 0 ? 0.74 : 0.7, o = { y: wy, z, rz: -s * P / 2 }, a = (s > 0 ? P : 0) - 0.12; g.lathe([[r + 0.07, 1.2], [r + 0.06, 1.275], [r + 0.02, 1.3], [r - 0.02, 1.28], [r - 0.03, 1.2]], 0x101214, { ...o, ...PL }, 22, a, P + 0.24).lathe([[r, 1.24], [r, 0.7], [0, 0.7]], 0x060707, { ...o, ...L }, 18, a, P + 0.24).dry(n); l.torus(0.3, 0.012, GN, { x: s * 1.255, y: R, z, ry: P / 2 }, 6, 30); }
    // the nose: eyes narrowed to slits, the ram's two blades with their stripes, a cage of bars
    hl.rbox(0.46, 0.075, 0.05, 0.02, 0xe8ffe0, { x: s * 0.86, y: 1.36, z: 3.7, ry: s * 0.12 }).rbox(0.34, 0.03, 0.05, 0.01, 0xe8ffe0, { x: s * 0.92, y: 1.27, z: 3.75, ry: s * 0.12 });
    p.rbox(1.32, 0.62, 0.09, 0.03, B1, { x: s * 0.62, y: 0.62, z: 4.0, ry: s * 0.36, rx: -0.16 }); for (let i = 0; i < 4; i++) p.ext([[-0.27, 0], [-0.13, 0], [0.09, 0.56], [-0.05, 0.56]], 0.012, G1, { x: s * (0.2 + i * 0.29), y: 0.345, z: 4.215 - i * 0.109, ry: s * 0.36 + P / 2 }, 0.003);
    g.rbox(1.34, 0.05, 0.13, 0.015, BO, { x: s * 0.62, y: 0.31, z: 4.03, ry: s * 0.36, ...M }).rbox(0.12, 0.16, 0.5, 0.02, D1, { x: s * 0.72, y: 0.72, z: 3.72, ...M }).tube([[s * 0.98, 0.95, 3.8], [s * 1.02, 1.3, 4.0], [s * 0.94, 1.66, 3.86], [s * 0.6, 1.76, 3.72]], 0.042, 0x1c1f23, S, 20, 9).tube([[s * 0.34, 0.95, 3.86], [s * 0.34, 1.3, 4.02], [s * 0.34, 1.66, 3.9]], 0.034, 0x1c1f23, S, 14, 8);
    // the roof: beacons, rails, aerials; behind the cab the stacks; at the back a frame with its lights
    g.cyl(0.12, 0.14, 0.05, B1, { x: s * 0.72, y: 3.19, z: 0.98, ...S }, 20).tube([[s * 0.95, 3.08, -3.2], [s * 0.95, 3.24, -3.2], [s * 0.95, 3.24, -1.9], [s * 0.95, 3.08, -1.9]], 0.022, D1, M, 26, 7).cyl(0.009, 0.004, 1.5, 0x15171a, { x: s * 0.9, y: 3.8, z: 0.35, rx: -0.12, ...L }, 6);
    l.cyl(0.085, 0.1, 0.14, GN, { x: s * 0.72, y: 3.28, z: 0.98 }, 20).sphere(0.085, GN, { x: s * 0.72, y: 3.35, z: 0.98, sy: 0.5 }, 18, 8).rbox(0.07, 0.5, 0.05, 0.015, GN, { x: s * 1.1, y: 2.5, z: -3.69 });
    g.cyl(0.075, 0.075, 1.2, D2, { x: s * 1.22, y: 2.5, z: 0.34, ...M }, 14).cyl(0.092, 0.092, 0.5, B2, { x: s * 1.22, y: 2.35, z: 0.34, ...M }, 14).cyl(0.076, 0.076, 0.16, BO, { x: s * 1.22, y: 3.14, z: 0.31, rx: -0.35, ...M }, 14).torus(0.05, 0.016, ST, { x: s * 0.6, y: 0.7, z: -3.78, ry: P / 2, ...M }, 6, 14);
    p.rbox(0.16, 1.95, 0.12, 0.03, B2, { x: s * 1.05, y: 2.08, z: -3.62 }); red.rbox(0.07, 0.62, 0.05, 0.015, 0xff1a20, { x: s * 1.1, y: 1.72, z: -3.69 }).rbox(0.3, 0.05, 0.05, 0.012, 0xff1a20, { x: s * 0.82, y: 0.86, z: -3.72 });
    // the hold: ribs, benches, tubes of green light, chains
    const n = g.vc; for (let i = 0; i < 6; i++) g.rbox(0.06, 1.78, 0.08, 0.015, 0x202429, { x: s * 0.985, y: 2.08, z: -3.35 + i * 0.72, ...M }); g.rbox(0.42, 0.07, 2.2, 0.02, 0x1b2320, { x: s * 0.76, y: 1.58, z: -2.4, ...S }).rbox(0.05, 0.36, 2.2, 0.01, 0x202429, { x: s * 0.6, y: 1.37, z: -2.4, ...M });
    for (let i = 0; i < 9; i++) g.torus(0.028, 0.008, ST, { x: s * 0.42, y: 2.88 - i * 0.05, z: -2.1, ry: i % 2 ? P / 2 : 0, sy: 1.35, ...M }, 5, 10); g.torus(0.06, 0.013, ST, { x: s * 0.42, y: 2.4, z: -2.1, ...M }, 6, 16).dry(n); l.rbox(0.03, 0.03, 3.5, 0.008, GN, { x: s * 0.9, y: 2.93, z: -1.6 });
  });
  p.rbox(2.1, 0.34, 0.1, 0.03, B0, { y: 1.42, z: 3.56, rx: -0.42 }); for (let i = 0; i < 5; i++) { g.rbox(1.5, 0.03, 0.09, 0.008, D1, { y: 1.02 + i * 0.075, z: 3.77, rx: 0.5, ...S }).rbox(0.9, 0.03, 0.05, 0.006, 0x06070a, { y: 1.755 - i * 0.016, z: 2.62 + i * 0.12, rx: 0.15, ...L }); l.box(1.36, 0.012, 0.012, GN, { y: 1.055 + i * 0.075, z: 3.755 }); }
  g.tube([[-0.99, 1.32, 4.0], [0, 1.32, 4.06], [0.99, 1.32, 4.0]], 0.042, 0x1c1f23, S, 16, 9).tube([[-0.62, 1.76, 3.72], [0, 1.78, 3.76], [0.62, 1.76, 3.72]], 0.036, 0x1c1f23, S, 12, 8).cyl(0.07, 0.07, 0.5, D2, { y: 0.98, z: 3.86, rz: P / 2, ...M }, 14).torus(0.04, 0.014, ST, { y: 0.86, z: 3.95, ry: P / 2, ...M }, 6, 14);
  for (const x of [-0.6, -0.2, 0.2, 0.6]) { const z = 3.68 - abs(x) * 0.1; g.cyl(0.095, 0.075, 0.09, B1, { x, y: 1.88, z, rx: P / 2, ...S }, 20); hl.cyl(0.08, 0.08, 0.012, 0xe8ffe0, { x, y: 1.88, z: z + 0.05, rx: P / 2 }, 20); } // four lamps on the bar
  // the bonnet; the windscreen: two thick panes behind bars
  p.rbox(1.5, 0.07, 0.75, 0.03, B2, { y: 1.71, z: 2.86, rx: 0.15 });
  { const a = atan2(1.0, 1.02), cy = 2.47, cz = 1.87, rx = a - P / 2; both((s) => { p.rbox(1.02, 1.12, 0.07, 0.03, B0, { x: s * 0.54, y: cy, z: cz + 0.03, rx }); inn.rbox(0.9, 0.86, 0.03, 0.03, 0x030a05, { x: s * 0.54, y: cy + 0.045, z: cz + 0.07, rx }); }); for (let i = 0; i < 4; i++) { const f = -0.33 + i * 0.22; g.rbox(2.06, 0.035, 0.045, 0.01, B2, { y: cy + 0.075 + f * sin(a), z: cz + 0.105 - f * cos(a), rx, ...S }); } l.box(1.9, 0.02, 0.02, GN, { y: 2.03, z: 2.36 }); }
  g.rbox(1.7, 0.09, 0.26, 0.03, B2, { y: 3.13, z: 0.98, ...S }).rbox(0.9, 0.07, 0.8, 0.02, B2, { y: 3.11, z: -2.55, ...S }).tube([[-0.25, 3.14, -2.35], [-0.25, 3.22, -2.35], [0.25, 3.22, -2.35], [0.25, 3.14, -2.35]], 0.016, ST, M, 14, 6); l.rbox(0.9, 0.05, 0.275, 0.01, GN, { y: 3.14, z: 0.98 });
  { const z = -0.95; g.cyl(0.6, 0.64, 0.12, D1, { y: 3.12, z, ...M }, 34).cyl(0.42, 0.52, 0.32, B1, { y: 3.32, z, ...S }, 8).rbox(1.0, 0.5, 0.05, 0.02, B1, { y: 3.5, z: z + 0.48, rx: -0.12, ...S }).cyl(0.075, 0.085, 0.5, 0x33383e, { y: 3.46, z: z + 0.62, rx: P / 2, ...M }, 16); both((s) => g.cyl(0.036, 0.036, 1.35, BO, { x: s * 0.09, y: 3.46, z: z + 1.3, rx: P / 2, ...M }, 12).cyl(0.052, 0.052, 0.16, 0x1c1f23, { x: s * 0.09, y: 3.46, z: z + 1.92, rx: P / 2, ...S }, 12).rbox(0.24, 0.3, 0.4, 0.03, G0, { x: s * 0.52, y: 3.34, z: z - 0.1, ...S })); l.torus(0.61, 0.012, GN, { y: 3.17, z, rx: P / 2 }, 6, 44); } // the gun ring
  // the hold's floor and the cage at its end; the back: a step, a beam
  { const n = g.vc; g.rbox(2.02, 0.04, 3.95, 0.01, 0x2a2d31, { y: 1.18, z: -1.6, ...M }); for (let i = 0; i <= 12; i++) g.cyl(0.02, 0.02, 1.8, 0x59616b, { x: -0.96 + i * 0.16, y: 2.08, z: -1.12, ...M }, 8); for (const y of [1.26, 2.0, 2.85]) g.rbox(2.0, 0.05, 0.05, 0.01, D2, { y, z: -1.12, ...M }); g.dry(n); }
  p.rbox(2.3, 0.14, 0.14, 0.03, B2, { y: 3.02, z: -3.62 }).rbox(2.46, 0.26, 0.16, 0.04, B1, { y: 0.9, z: -3.7 }); g.rbox(2.2, 0.05, 0.36, 0.015, 0x2c3035, { y: 0.76, z: -3.84, ...M }).box(2.1, 0.2, 6.4, 0x050607, { y: 0.62, z: -0.1, ...L });

  const paint = paintMat([99, 99, 99, 0.01], { color: 0xffffff, roughness: 0.42, metalness: 0.35, clearcoat: 0.55, clearcoatRoughness: 0.25, envMapIntensity: 1.25 }), trim = worldMat({}), lamp = (k) => glowMat({ color: hdr(0xffffff, k) });
  const add = (par, b, m, sh = true) => { const q = new Mesh(b.build(), m); q.castShadow = q.receiveShadow = sh; par.add(q); return q; }, gm = lamp(2.4), hm = lamp(2.6), rm = lamp(2);
  add(root, p, paint); add(root, g, trim); add(root, l, gm, false); add(root, hl, hm, false); add(root, red, rm, false);
  add(root, inn, new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6 }), false);
  // six wheels that turn: studded tyres
  const wg = new GB(); tyre(wg, 0, 0, 0, 1, R, 0.42, 0x3b4148); for (let i = 0; i < 22; i++) for (const [x, o] of [[-0.11, 0], [0.11, 0.14]]) { const a = (i / 22) * 2 * P + o; wg.rbox(0.17, 0.05, 0.075, 0.012, 0x121315, { x, y: cos(a) * R, z: sin(a) * R, rx: a, ...PL }); }
  const w0 = add(root, wg.dry(0), trim), rolls = []; w0.removeFromParent(); for (const z of AX) for (const s of [1, -1]) { const q = new Group(), w = w0.clone(); q.position.set(s * 1.05, R, z); q.rotation.y = s > 0 ? 0 : P; q.add(w); root.add(q); rolls.push([w, s]); }
  // the doors, hung at the corners, and the ramp under them
  const doors = [1, -1].map((s) => {
    const d = new Group(), q = new GB(), t = new GB(), x = -s * 0.49; d.position.set(s * 0.98, 0, -3.7);
    q.rbox(0.96, 1.78, 0.1, 0.03, B1, { x, y: 2.06 }).rbox(0.74, 0.62, 0.05, 0.02, B2, { x, y: 1.62, z: -0.06 }).rbox(0.6, 0.22, 0.05, 0.02, B0, { x, y: 2.5, z: -0.06 });
    for (const y of [1.35, 2.06, 2.78]) t.cyl(0.035, 0.035, 0.2, D2, { y, z: -0.02, ...M }, 10); for (const [a, y] of [[0.08, 1.24], [0.9, 1.24], [0.08, 2.88], [0.9, 2.88], [0.9, 2.06]]) t.cyl(0.02, 0.024, 0.02, BO, { x: -s * a, y, z: -0.06, rx: P / 2, ...M }, 6); t.rbox(0.05, 0.42, 0.05, 0.012, ST, { x: -s * 0.87, y: 1.86, z: -0.09, ...M }).cyl(0.016, 0.016, 1.62, 0x59616b, { x: -s * 0.8, y: 2.06, z: -0.075, ...M }, 8);
    add(d, q, paint); add(d, t, trim); add(d, new GB().rbox(0.46, 0.06, 0.02, 0.006, GN, { x, y: 2.5, z: -0.085 }), gm, false); root.add(d); return d;
  });
  const ramp = new Group(), rg = new GB().rbox(1.7, 0.06, 1.75, 0.02, D1, { z: -0.87, ...M }); for (let i = 0; i < 9; i++) rg.rbox(1.6, 0.03, 0.05, 0.008, 0x50575f, { y: 0.04, z: -0.12 - i * 0.19, ...M }); both((s) => rg.rbox(0.05, 0.1, 1.75, 0.012, B2, { x: s * 0.84, y: 0.03, z: -0.87, ...S }));
  ramp.position.set(0, 1.16, -3.72); add(ramp, rg, trim); root.add(ramp);
  // k: 0 shut, 1 open; the ramp comes down with the doors
  const open = (k) => { doors[0].rotation.y = k * 2; doors[1].rotation.y = -k * 2; ramp.visible = k > 0.05; ramp.rotation.x = 1.5 - k * (1.5 + asin(1.1 / 1.75)); };
  open(0); return { root, open, rolls, gm, hm };
}
