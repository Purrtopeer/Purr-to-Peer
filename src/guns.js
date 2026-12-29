// (v58) What Purr built himself, in titanium and light: his four guns (he holds the one he knows best), the Antimatter
// Treat, the Litter Box (a sentry gun) and the Yarn Field's force fields.
import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, ShaderMaterial, NormalBlending, Vector3 } from 'three';
import { GB } from './geo.js';
import { T, U, hdr, fxMat } from './gfx.js';

const P = Math.PI, TI = 0xc6ccd2, GR = 0x2b3037, DK = 0x15181c, M = { m: T.metal }, PL = { m: T.plastic };
const CY = 0x22c8ff, IC = 0x6fb8ff, AM = 0xff7a18, RE = 0xff1a30, VI = 0xb04dff;

// The guns, along +z, the grip under the middle: [metal, light, spinning barrels].
const base = (g, w, h, l, z) => g.rbox(w, h, l, 0.013, TI, { z, ...M }, 2).rbox(w * 0.8, h * 0.6, l * 0.72, 0.008, GR, { y: -h * 0.42, z: z + 0.01, ...PL })
  .rbox(0.022, 0.078, 0.027, 0.008, GR, { y: -0.063, z: -0.026, rx: 0.3, ...PL })
  .torus(0.0165, 0.0026, TI, { y: -0.044, z: 0.0085, ry: P / 2, ...M }, 6, 18).rbox(0.006, 0.02, 0.005, 0.002, DK, { y: -0.042, z: 0.0, rx: -0.3, ...M }); // (v73) the trigger in its guard
export function gunKit() {
  const K = {}, make = (k, f) => { const g = new GB(), w = new GB(), s = new GB(); f(g, w, s); K[k] = [g, w, s].map((q) => (q.empty ? null : q.build())); };
  // a submachine gun: short, a ringed barrel, its magazine a glass tube of glowing kibble
  make('kibble', (g, w) => {
    base(g, 0.054, 0.062, 0.18, 0);
    g.cyl(0.0135, 0.0135, 0.15, GR, { z: 0.15, rx: P / 2, ...M }, 12).cyl(0.021, 0.015, 0.03, TI, { z: 0.226, rx: P / 2, ...M }, 14).rbox(0.032, 0.046, 0.07, 0.01, TI, { y: -0.004, z: -0.118, ...M }).rbox(0.012, 0.016, 0.1, 0.004, GR, { y: 0.039, z: 0.0, ...PL });
    for (let k = 0; k < 3; k++) g.cyl(0.0225, 0.0225, 0.011, TI, { z: 0.112 + k * 0.026, rx: P / 2, ...M }, 16);
    g.cyl(0.0185, 0.0185, 0.012, GR, { y: -0.034, z: 0.118, rx: 0.16, ...M }, 12).cyl(0.0185, 0.0185, 0.012, GR, { y: -0.096, z: 0.108, rx: 0.16, ...M }, 12); g.capsule(0.0125, 0.036, GR, { y: -0.058, z: 0.055, rx: -0.12, ...PL }, 6, 14).cyl(0.0165, 0.0165, 0.006, TI, { y: -0.087, z: 0.061, rx: -0.12, ...M }, 14); // (v73) and a post for his other hand
    for (let k = 0; k < 4; k++) w.sphere(0.0115, CY, { x: (k % 2 - 0.5) * 0.007, y: -0.046 - k * 0.0135, z: 0.116 - k * 0.002, sz: 0.75 }, 8, 6);
    w.box(0.0555, 0.0045, 0.13, CY, { y: 0.01, z: 0.002 }).sphere(0.0105, CY, { z: 0.24 }, 8, 6);
  });
  // a scatter gun: a mouth as wide as his grin with five emitters, a fish's backbone along the top and its tail for a stock
  make('fishbone', (g, w) => {
    base(g, 0.088, 0.05, 0.16, 0);
    g.rbox(0.142, 0.05, 0.062, 0.016, GR, { z: 0.112, ...M }, 2).rbox(0.15, 0.012, 0.05, 0.005, TI, { y: 0.024, z: 0.112, ...M }).rbox(0.15, 0.012, 0.05, 0.005, TI, { y: -0.024, z: 0.112, ...M }).cyl(0.0065, 0.0065, 0.21, 0xeef2f4, { y: 0.036, z: 0.0, rx: P / 2, ...M }, 8);
    for (let k = 0; k < 5; k++) for (const s of [-1, 1]) g.rbox(0.05 - k * 0.0045, 0.006, 0.009, 0.0025, 0xeef2f4, { x: s * (0.024 - k * 0.002), y: 0.033, z: 0.07 - k * 0.032, ry: s * 0.45, rz: -s * 0.24, ...M });
    for (const s of [-1, 1]) g.rbox(0.052, 0.009, 0.026, 0.004, 0xeef2f4, { x: s * 0.018, y: 0.034, z: -0.118, ry: -s * 0.75, ...M });
    for (let k = -2; k <= 2; k++) w.rbox(0.016, 0.026, 0.006, 0.002, IC, { x: k * 0.0255, z: 0.143 });
    g.rbox(0.05, 0.034, 0.074, 0.012, GR, { y: -0.042, z: 0.05, ...PL }, 2); for (let k = 0; k < 4; k++) g.rbox(0.053, 0.026, 0.006, 0.003, TI, { y: -0.046, z: 0.026 + k * 0.016, ...M });
    w.box(0.0895, 0.004, 0.11, IC, { y: 0.004, z: 0.0 });
  });
  // a rotary machine gun: six barrels that spin up, a drum with a glowing hairball in a cage
  make('hairball', (g, w, s) => {
    base(g, 0.06, 0.06, 0.11, -0.055);
    g.cyl(0.043, 0.047, 0.055, GR, { z: 0.02, rx: P / 2, ...M }, 20).cyl(0.049, 0.049, 0.01, TI, { z: -0.008, rx: P / 2, ...M }, 20).cyl(0.0455, 0.0455, 0.008, TI, { z: 0.048, rx: P / 2, ...M }, 20)
      .tube([[0, 0.034, -0.05], [0, 0.074, -0.036], [0, 0.08, 0.02], [0, 0.074, 0.052], [0, 0.04, 0.056]], 0.0085, GR, { m: T.plastic }, 18, 10);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * 2 * P; s.cyl(0.0085, 0.0085, 0.2, 0x4a5058, { x: Math.cos(a) * 0.024, y: Math.sin(a) * 0.024, z: 0.15, rx: P / 2, ...M }, 8); }
    for (const z of [0.09, 0.165, 0.238]) s.cyl(0.0355, 0.0355, 0.009, TI, { z, rx: P / 2, ...M }, 18);
    for (let k = 0; k < 3; k++) g.torus(0.034, 0.0035, TI, { x: 0.052, y: -0.022, z: -0.02, ry: k * 1.05, ...M }, 5, 18);
    w.ico(0.024, AM, { x: 0.052, y: -0.022, z: -0.02 }, 1).torus(0.0465, 0.0028, AM, { z: 0.036 }, 5, 22).cyl(0.009, 0.009, 0.17, AM, { z: 0.14, rx: P / 2 }, 8);
  });
  // a beam rifle: two long rails with the beam's core burning between them, a scope
  make('laser', (g, w) => {
    base(g, 0.044, 0.052, 0.2, -0.02);
    for (const s of [-1, 1]) g.rbox(0.015, 0.017, 0.26, 0.004, GR, { y: s * 0.0185, z: 0.19, ...M });
    for (const z of [0.09, 0.18, 0.27]) g.rbox(0.028, 0.06, 0.014, 0.005, TI, { z, ...M });
    g.rbox(0.036, 0.026, 0.12, 0.01, GR, { y: -0.03, z: 0.125, ...PL }, 2);
    g.cyl(0.0135, 0.0165, 0.1, GR, { y: 0.058, z: 0.01, rx: P / 2, ...M }, 14).rbox(0.01, 0.022, 0.05, 0.003, GR, { y: 0.038, z: 0.005, ...M }).rbox(0.024, 0.056, 0.03, 0.007, TI, { y: -0.01, z: -0.166, ...M }).rbox(0.016, 0.014, 0.06, 0.004, GR, { y: 0.006, z: -0.13, ...PL });
    w.cyl(0.0062, 0.0062, 0.27, RE, { z: 0.185, rx: P / 2 }, 10).sphere(0.0125, RE, { z: 0.326 }, 10, 8).cyl(0.0115, 0.0115, 0.004, RE, { y: 0.058, z: 0.061, rx: P / 2 }, 12).box(0.0455, 0.0045, 0.12, RE, { y: 0.008, z: -0.03 });
  });
  return K;
}
// Which of the four he holds: the one with the highest level (the first of them if equal).
export function heldGun(W) { let k = 'kibble'; for (const q of ['fishbone', 'hairball', 'laser']) if ((W[q] || 0) > (W[k] || 0)) k = q; return k; }

// (v73) Where his paw takes hold of each: the wrist's place in the gun's space, the way the paw points, how its palm lies (a post, the pump
// under the front, the handle over the motor, the hand guard; the second blaster's own grip). The metal hand is always on the trigger.
export const HOLD = { kibble: [0.016, -0.054, 0.031, -0.62, -0.3, 0.72, 0.2], fishbone: [0.022, -0.042, 0.031, -0.62, -0.3, 0.72, 0.2], hairball: [0.0235, 0.082, 0.0025, -0.75, -0.2, 0.6, -0.8], laser: [0.02, -0.035, 0.065, -0.6, -0.2, 0.77, 0.2], twin: [0.078, -0.058, -0.049, -0.3, -0.3, 0.9, 0.2] };

// What carries the guns he isn't holding (bind pose, metal and light): a jointed arm from his pack to each shoulder and a bracket on the
// belt at his left hip; last, the spare Antimatter Treats clipped to the belt. MOUNT: where each of the three guns sits.
export const MOUNT = [[-0.244, 0.578, -0.04], [0.244, 0.578, -0.04], [0.192, 0.302, -0.012]];
export function mountKit() {
  const link = (g, a, b, w, h, c) => { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d); g.rbox(w, h, l, 0.004, c, { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, ry: Math.atan2(d[0], d[2]), rx: -Math.asin(d[1] / l), order: 'YXZ', ...M }, 2); };
  const arm = (s) => {
    const g = new GB(), w = new GB(), A = [s * 0.034, 0.492, -0.126], E = [s * 0.15, 0.566, -0.152], H = [s * 0.242, 0.534, -0.052];
    link(g, A, E, 0.013, 0.021, TI); link(g, E, H, 0.012, 0.018, TI);
    for (const [q, r] of [[A, 0.0165], [E, 0.0155], [H, 0.0135]]) { g.cyl(r, r, 0.026, GR, { x: q[0], y: q[1], z: q[2], ...M }, 18).cyl(r * 0.55, r * 0.55, 0.031, TI, { x: q[0], y: q[1], z: q[2], ...M }, 14); w.torus(r + 0.0006, 0.0016, AM, { x: q[0], y: q[1], z: q[2], rx: P / 2 }, 5, 20); }
    g.tube([[A[0], A[1] + 0.012, A[2] - 0.012], [s * 0.09, 0.553, -0.166], [E[0], E[1] + 0.014, E[2] - 0.008]], 0.0032, DK, PL, 12, 6).tube([[E[0], E[1] + 0.014, E[2] - 0.004], [s * 0.215, 0.58, -0.115], [H[0], H[1] + 0.022, H[2] - 0.03]], 0.0032, DK, PL, 12, 6); // (its cables)
    g.cyl(0.0075, 0.0095, 0.03, GR, { x: H[0], y: H[1] + 0.018, z: H[2] + 0.006, ...M }, 12);
    return [g.build(), w.build()];
  };
  const g = new GB(), w = new GB(), c = new GB(), v = new GB();
  link(g, [0.098, 0.343, -0.012], [0.168, 0.338, -0.012], 0.024, 0.018, TI);
  g.cyl(0.0145, 0.0145, 0.022, GR, { x: 0.17, y: 0.336, z: -0.012, ...M }, 18).cyl(0.008, 0.008, 0.027, TI, { x: 0.17, y: 0.336, z: -0.012, ...M }, 14).rbox(0.01, 0.034, 0.03, 0.003, GR, { x: 0.172, y: 0.316, z: -0.012, ...M });
  w.torus(0.0151, 0.0016, AM, { x: 0.17, y: 0.336, z: -0.012, rx: P / 2 }, 5, 20);
  for (const a of [-1.3, -2.02]) { const x = Math.sin(a) * 0.124, z = -0.004 + Math.cos(a) * 0.108; for (const s of [1, -1]) c.add(treatGeometry(), TI, { x, y: 0.318, z, rx: s < 0 ? P : 0, sx: 0.27, sy: 0.27, sz: 0.27, ...M }); c.rbox(0.012, 0.012, 0.024, 0.003, GR, { x: x * 0.93, y: 0.337, z: z * 0.93, ry: a, ...M }); v.cyl(0.0163, 0.0163, 0.0042, AM, { x, y: 0.318, z }, 16); }
  return [arm(-1), arm(1), [g.build(), w.build()], [c.build(), v.build()]];
}

// The Antimatter Treat: one half of the capsule (the other is it turned over), its bright rings, the point of light.
export const treatGeometry = () => new GB().lathe([[0.001, 0.008], [0.05, 0.008], [0.058, 0.012], [0.058, 0.055], [0.05, 0.082], [0.03, 0.1], [0.001, 0.105]], TI, M, 20).cyl(0.0605, 0.0605, 0.012, GR, { y: 0.03, ...M }, 20)
  .rbox(0.012, 0.03, 0.006, 0.002, AM, { y: 0.06, z: 0.055, rx: -0.15 }).build();
export const treatRingGeometry = () => new GB().torus(0.09, 0.0055, VI, { rx: P / 2 }, 6, 28).torus(0.09, 0.004, VI, { rx: P / 2, ry: 1.1 }, 6, 28).cyl(0.053, 0.053, 0.014, 0xf3e4ff, {}, 18).sphere(0.034, 0xffffff, {}, 12, 8).build();

// The Litter Box: the tray with its feet, one half of the lid (hinged at x = 0, reaching inward), the gun, its lights.
export const litterGeometry = () => [
  new GB().rbox(0.42, 0.1, 0.32, 0.035, TI, { y: 0.07, ...M }, 2).rbox(0.44, 0.03, 0.34, 0.012, GR, { y: 0.035, ...M }).box(0.36, 0.01, 0.26, 0xb9a58a, { y: 0.121, m: T.dirt }).rbox(0.11, 0.045, 0.01, 0.004, DK, { y: 0.075, z: 0.161, ...PL })
    .cyl(0.05, 0.062, 0.05, GR, { y: 0.13, ...M }, 14).build(),
  new GB().rbox(0.205, 0.075, 0.31, 0.03, TI, { x: -0.1025, y: 0.03, ...M }, 2).rbox(0.02, 0.05, 0.2, 0.006, GR, { x: -0.004, y: 0.012, ...M }).build(),
  new GB().rbox(0.15, 0.11, 0.17, 0.028, TI, { ...M }, 2).rbox(0.155, 0.035, 0.1, 0.01, GR, { y: -0.012, z: -0.01, ...PL }).cyl(0.028, 0.028, 0.1, GR, { y: -0.085, ...M }, 12)
    .cyl(0.0145, 0.0145, 0.16, GR, { x: -0.04, y: -0.012, z: 0.15, rx: P / 2, ...M }, 10).cyl(0.0145, 0.0145, 0.16, GR, { x: 0.04, y: -0.012, z: 0.15, rx: P / 2, ...M }, 10).cyl(0.021, 0.021, 0.03, TI, { x: -0.04, y: -0.012, z: 0.22, rx: P / 2, ...M }, 12).cyl(0.021, 0.021, 0.03, TI, { x: 0.04, y: -0.012, z: 0.22, rx: P / 2, ...M }, 12)
    .cone(0.028, 0.055, TI, { x: -0.048, y: 0.074, ...M }, 4).cone(0.028, 0.055, TI, { x: 0.048, y: 0.074, ...M }, 4).build(), // (two ears: it is his, after all)
  new GB().sphere(0.026, 0xffffff, { y: 0.022, z: 0.08, sz: 0.5 }, 12, 8).box(0.11, 0.007, 0.004, 0xffffff, { y: -0.034, z: 0.0862 }).build(),
];

// (v58, gifts.js) The open case a new weapon waits in (metal, light), and a model of each weapon that is not a gun.
export const caseGeometry = () => {
  const g = new GB(), w = new GB();
  g.rbox(0.6, 0.15, 0.36, 0.03, TI, { y: 0.09, ...M }, 2).rbox(0.62, 0.028, 0.38, 0.01, GR, { y: 0.16, ...M }).box(0.52, 0.01, 0.28, DK, { y: 0.172, ...PL })
    .rbox(0.6, 0.36, 0.05, 0.022, TI, { y: 0.35, z: -0.235, rx: -0.32, ...M }, 2).rbox(0.52, 0.28, 0.012, 0.006, DK, { y: 0.355, z: -0.206, rx: -0.32, ...PL }).cyl(0.012, 0.012, 0.56, GR, { y: 0.172, z: -0.184, rz: P / 2, ...M }, 12);
  for (const x of [-0.27, 0.27]) for (const z of [-0.15, 0.15]) g.rbox(0.07, 0.17, 0.07, 0.012, GR, { x, y: 0.088, z, ...M }).cyl(0.02, 0.026, 0.016, DK, { x, y: 0.008, z, ...PL }, 10);
  for (const x of [-0.13, 0.13]) g.rbox(0.05, 0.05, 0.016, 0.005, GR, { x, y: 0.12, z: 0.184, ...M });
  w.box(0.4, 0.008, 0.006, AM, { y: 0.075, z: 0.181 }).box(0.44, 0.006, 0.2, 0x6a2c08, { y: 0.178 }).box(0.46, 0.006, 0.006, AM, { y: 0.505, z: -0.252, rx: -0.32 });
  return [g.build(), w.build()];
};
export function showGeometry(k) {
  const g = new GB(), w = new GB(), S = Math.sin, C = Math.cos;
  if (k === 'yarn') { w.sphere(0.13, 0xd81a04, {}, 24, 16); for (const [rx, ry] of [[0, 0], [1.1, 0.3], [0.6, 1.3], [2.0, 0.9], [1.5, 2.1]]) w.torus(0.1315, 0.007, 0xff7a14, { rx, ry }, 6, 36); return [null, w.build()]; }
  if (k === 'shuriken') { for (let i = 0; i < 4; i++) { const a = i * P / 2; g.cone(0.06, 0.2, TI, { x: S(a) * 0.13, y: C(a) * 0.13, rz: -a, sz: 0.3, ...M }, 4); } g.cyl(0.075, 0.075, 0.035, GR, { rx: P / 2, ...M }, 20); w.torus(0.05, 0.007, CY, {}, 6, 24).cyl(0.02, 0.02, 0.04, CY, { rx: P / 2 }, 12); }
  if (k === 'static') { g.rbox(0.36, 0.07, 0.04, 0.016, TI, { y: 0.07, ...M }, 2).rbox(0.3, 0.03, 0.046, 0.008, GR, { y: 0.075, ...PL }); for (let i = 0; i < 11; i++) g.cyl(0.009, 0.005, 0.13, 0xd9dee3, { x: -0.15 + i * 0.03, y: -0.02, ...M }, 8); for (let i = 0; i < 6; i++) w.ico(0.013, 0xbff6ff, { x: -0.135 + i * 0.054, y: -0.1 - (i % 2) * 0.03 }, 0); w.box(0.24, 0.008, 0.05, CY, { y: 0.075 }); } // (a comb: that is how he found out)
  if (k === 'bomb') { for (const s of [1, -1]) g.add(treatGeometry(), TI, { y: s * 0.02, rx: s < 0 ? P : 0, sx: 1.5, sy: 1.5, sz: 1.5, ...M }); w.torus(0.135, 0.008, VI, { rx: P / 2 }, 6, 28).torus(0.135, 0.006, VI, { rx: P / 2, ry: 0.9 }, 6, 28).cyl(0.08, 0.08, 0.03, 0xf3e4ff, {}, 18); }
  return [g.build(), w.build()];
}

// The Yarn Field: a ball of light, brightest at its rim, wound with strands like a ball of yarn that run round it.
export function yarnFieldMat() {
  return new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: U.time },
    vertexShader: 'varying vec3 vN, vV, vP; void main() { mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.0); vP = normalize(position); vN = normalize(mat3(m) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vN, vV, vP; uniform float uT;
float st(vec3 a, float s) { return smoothstep(0.8, 1.0, sin(acos(clamp(dot(vP, a), -1.0, 1.0)) * 15.0 + uT * s)); }
void main() {
  float r = 1.0 - abs(dot(normalize(vN), normalize(vV))), y = max(st(vec3(0.8, 0.6, 0.0), 2.0), max(st(vec3(-0.36, 0.48, 0.8), -2.6), st(vec3(0.0, -0.6, 0.8), 1.4)));
  r *= r * r;
  // (red inside, the strands and the rim orange, and the two colours wander round it)
  float o = 0.5 + 0.5 * sin(vP.y * 5.0 + vP.x * 3.0 + uT * 2.2);
  gl_FragColor = vec4(mix(mix(vec3(0.5, 0.0, 0.0), vec3(0.72, 0.075, 0.0), o), mix(vec3(1.25, 0.045, 0.0), vec3(1.5, 0.36, 0.0), o), min(1.0, y * 0.85 + r * 0.7)), min(0.98, 0.78 + 0.2 * y + 0.4 * r));
}` });
}
// (23 December) Its loose ends: glowing wires that stick out of the ball and lash about like flagella, swept back from where it flies
// (-z), a spark at each tip. aA, aB: the two ways a wire can bend at that place; aU: how far along it (0 to 1), its own beat.
export function yarnWireGeometry() {
  const pos = [], A = [], B = [], uu = [], idx = [], N = 16, K = 5, v = (x, y, z) => new Vector3(x, y, z), t = v(), a = v(), b = v(), q = v();
  for (let k = 0; k < 8; k++) {
    const az = k * 2.39996, e = 0.45 + 1.5 * ((k * 0.618) % 1), L = 0.34 + 0.3 * ((k * 0.382 + 0.2) % 1), d = v(Math.sin(e) * Math.cos(az), Math.sin(e) * Math.sin(az), -Math.cos(e)), at = (r, s) => d.clone().multiplyScalar(r).add(v(0, 0, -s));
    const c = new CatmullRomCurve3([at(0.16, 0), at(0.2 + 0.4 * L, 0.05 * L), at(0.2 + 0.72 * L, 0.35 * L), at(0.2 + 0.78 * L, 0.85 * L)]), n0 = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const u = i / N, r = i === N ? 0.001 : i > N - 3 ? 0.021 : 0.0155 * (1 - 0.5 * u); // (the last two rings: the spark)
      c.getPoint(u, q); c.getTangent(u, t); a.set(t.y, -t.x, 0).normalize(); b.crossVectors(t, a);
      for (let j = 0; j < K; j++) { const f = (j / K) * 2 * P, x = Math.cos(f) * r, y = Math.sin(f) * r; pos.push(q.x + a.x * x + b.x * y, q.y + a.y * x + b.y * y, q.z + a.z * x + b.z * y); A.push(a.x, a.y, a.z); B.push(b.x, b.y, b.z); uu.push(u, k * 0.37); }
      if (i) for (let j = 0; j < K; j++) { const m = n0 + (i - 1) * K, j1 = (j + 1) % K; idx.push(m + j, m + K + j, m + j1, m + j1, m + K + j, m + K + j1); }
    }
  }
  const g = new BufferGeometry(), at = (n, l, s) => g.setAttribute(n, new Float32BufferAttribute(l, s));
  at('position', pos, 3); at('aA', A, 3); at('aB', B, 3); at('aU', uu, 2); g.setIndex(idx);
  return g;
}
export const yarnWireMat = () => new ShaderMaterial({ side: 2, uniforms: { uT: U.time },
  vertexShader: `attribute vec3 aA, aB; attribute vec2 aU; uniform float uT; varying float vU;
void main() {
  float u = aU.x, t = uT * 11.0 + aU.y * 17.0 + float(gl_InstanceID) * 2.1;
  vec3 p = position + (aA * sin(u * 6.5 - t) + aB * sin(u * 4.7 - t * 0.71 + aU.y * 23.0)) * u * (0.35 + 0.65 * u) * 0.13;
  vU = u; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
}`,
  fragmentShader: `varying float vU; uniform float uT;
void main() { gl_FragColor = vec4(vU > 0.85 ? vec3(2.4, 0.9, 0.16) * (1.0 + 0.5 * sin(uT * 31.0)) : mix(vec3(1.7, 0.36, 0.0), vec3(1.25, 0.05, 0.0), vU), 1.0); }` });
// Rings of light that show on snow too: the instance colour's strength is its alpha (as hum.js).
export function inkMat(o = {}) {
  const m = fxMat({ blending: NormalBlending, ...o });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'float ia = max(vColor.r, max(vColor.g, vColor.b)); diffuseColor = vec4(vColor.rgb / max(ia, 0.001) * 1.9, min(diffuseColor.a * ia, 1.0));'); };
  m.customProgramCacheKey = () => 'ink' + !!o.map;
  return m;
}
export { VI, AM, hdr };
