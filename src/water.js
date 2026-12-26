// Water that reacts, and a sewer that breathes:
// - a ripple simulation on the GPU in a square that follows Purr: wakes behind Purr and the rats as they wade,
//   rings from drips and splashes, bouncing off the canal walls. The sewer canals and the night puddles on the
//   streets both read it (U.rip).
// - Purr and the rats sink into the canals to wade, with foam around them, splashes, and wet paw prints after.
// - steam: mist lying over the canals, wisps rising off the water and hissing leaks in the wall pipes.
// - leaves, paper and scum drifting down the canals with the current, pushed aside by whoever wades through.
import { WebGLRenderTarget, HalfFloatType, LinearFilter, ShaderMaterial, Scene, Mesh, OrthographicCamera, BufferGeometry, Float32BufferAttribute, DataTexture, RedFormat, UnsignedByteType, CanvasTexture, AdditiveBlending, RingGeometry, PlaneGeometry, MeshStandardMaterial, MeshBasicMaterial, Vector2, Vector3, Vector4 } from 'three';
import { U, puffMat } from './gfx.js';
import { Inst, PITCH, YAW } from './render.js';
import { SEWER_CANALS } from './world.js';
import { rand, damp, dist2, TAU, hyp } from './util.js';

// ------------------------------------------------------------------ ripple simulation
const N = 128, D = 18;
const SIM_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const SIM_F = /* glsl */`
uniform sampler2D uPrev; uniform sampler2D uMask; uniform vec4 uMaskR; uniform vec2 uShift; uniform float uTx; uniform vec3 uDom; uniform vec4 uDrop[12]; uniform float uMaskOn;
varying vec2 vUv;
void main() {
  vec2 uv = vUv + uShift;
  vec2 c = texture2D(uPrev, uv).rg;
  float s = texture2D(uPrev, uv - vec2(uTx, 0.0)).r + texture2D(uPrev, uv + vec2(uTx, 0.0)).r + texture2D(uPrev, uv - vec2(0.0, uTx)).r + texture2D(uPrev, uv + vec2(0.0, uTx)).r;
  float h = (2.0 * c.r - c.g + 0.04 * (s - 4.0 * c.r)) * 0.986;
  vec2 wp = uDom.xy + vUv * uDom.z;
  for (int i = 0; i < 12; i++) { vec2 d = wp - uDrop[i].xy; h += uDrop[i].w * exp(-dot(d, d) / (uDrop[i].z * uDrop[i].z)); }
  if (uMaskOn > 0.5) h *= step(0.5, texture2D(uMask, (wp - uMaskR.xy) / uMaskR.zw).r);
  float inside = step(0.0, uv.x) * step(0.0, uv.y) * step(uv.x, 1.0) * step(uv.y, 1.0);
  gl_FragColor = vec4(clamp(h, -2.0, 2.0) * inside, c.r * inside, 0.0, 1.0);
}`;

class Ripples {
  constructor(R, canal) {
    this.R = R; this.ok = !!(R.post && R.post.caps.half);
    if (!this.ok) return;
    const o = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, stencilBuffer: false };
    this.a = new WebGLRenderTarget(N, N, o); this.b = new WebGLRenderTarget(N, N, o);
    // canal mask: 255 where there is water, so waves bounce off the walls
    const m = new Uint8Array(canal.a.length);
    for (let i = 0; i < m.length; i++) m[i] = canal.a[i] === 1 ? 255 : 0;
    const mt = new DataTexture(m, canal.nx, canal.nz, RedFormat, UnsignedByteType); mt.needsUpdate = true;
    this.drops = Array.from({ length: 12 }, () => new Vector4());
    this.mat = new ShaderMaterial({ vertexShader: SIM_V, fragmentShader: SIM_F, depthTest: false, depthWrite: false,
      uniforms: { uPrev: { value: null }, uMask: { value: mt }, uMaskR: { value: new Vector4(canal.minX, canal.minZ, canal.nx * canal.cell, canal.nz * canal.cell) },
        uShift: { value: new Vector2() }, uTx: { value: 1 / N }, uDom: { value: new Vector3() }, uDrop: { value: this.drops }, uMaskOn: { value: 0 } } });
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    const q = new Mesh(g, this.mat); q.frustumCulled = false;
    this.scene = new Scene(); this.scene.add(q);
    this.cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.ox = this.oz = 0; this.acc = 0; this.n = 0; this.on = false;
  }
  drop(x, z, r, s) { if (this.ok && this.n < 12) this.drops[this.n++].set(x, z, r, s); }
  // Advance the water around (cx, cz); `mask`: canals (sewer) or open ground (puddles); `on`: false when nothing to show.
  update(dt, cx, cz, mask, on) {
    if (!this.ok) return;
    if (!on) { U.ripP.value.w = 0; this.on = false; this.n = 0; return; }
    const tx = D / N, ox = Math.floor((cx - D / 2) / tx) * tx, oz = Math.floor((cz - D / 2) / tx) * tx;
    let sx = Math.round((ox - this.ox) / tx), sz = Math.round((oz - this.oz) / tx);
    if (!this.on || this.mask !== mask) sx = sz = N * 4; // start from still water
    this.on = true; this.mask = mask; this.ox = ox; this.oz = oz;
    this.acc = Math.min(this.acc + dt, 0.1);
    let steps = Math.floor(this.acc * 60); this.acc -= steps / 60;
    if (!steps && (sx || sz)) steps = 1;
    const u = this.mat.uniforms, r = this.R.r, prev = r.getRenderTarget();
    u.uMaskOn.value = mask ? 1 : 0; u.uDom.value.set(ox, oz, D);
    for (let i = 0; i < steps; i++) {
      u.uPrev.value = this.a.texture;
      u.uShift.value.set(i ? 0 : sx / N, i ? 0 : sz / N);
      r.setRenderTarget(this.b); r.render(this.scene, this.cam);
      const t = this.a; this.a = this.b; this.b = t;
    }
    r.setRenderTarget(prev);
    for (const d of this.drops) d.w = 0;
    this.n = 0;
    U.rip.value = this.a.texture; U.ripP.value.set(ox, oz, D, mask ? 10 : 8);
  }
}

// ------------------------------------------------------------------ helpers
const canalAt = (x, z) => SEWER_CANALS.find((r) => x > r[0] && x < r[2] && z > r[1] && z < r[3]);
// flow direction of a canal (everything drains towards the outfall gates; see world.js)
function flowDir(c) {
  const hz = c[2] - c[0] > c[3] - c[1], mx = (c[0] + c[2]) / 2;
  return hz ? [mx < 0 ? -1 : 1, 0] : [0, mx < 0 ? 1 : -1];
}
function quadFacing() { const g = new PlaneGeometry(1, 1); g.rotateX(-PITCH); g.rotateY(YAW); return g; }
export function pawTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.beginPath(); g.ellipse(32, 42, 13, 11, 0, 0, TAU); g.fill();
  for (const [x, y, a] of [[15, 24, -0.4], [26, 15, -0.12], [38, 15, 0.12], [49, 24, 0.4]]) { g.beginPath(); g.ellipse(x, y, 5.5, 7, a, 0, TAU); g.fill(); }
  return new CanvasTexture(c);
}
// mist lying over the canals: two sheets, one just above the water and one over the walkways
const MIST_V = 'attribute vec3 aF; varying vec3 vF; varying vec3 vW; void main(){ vF = aF; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }';
const MIST_F = /* glsl */`
uniform float uTime; uniform float uK; varying vec3 vF; varying vec3 vW;
float mh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mh(i), mh(i + vec2(1, 0)), f.x), mix(mh(i + vec2(0, 1)), mh(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float fc = floor(vF.y * 4.0 + 0.5);
  vec2 fd = fc < 0.5 ? vec2(1.0, 0.0) : fc < 1.5 ? vec2(-1.0, 0.0) : fc < 2.5 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
  vec2 p = vW.xz * 0.55 - fd * uTime * 0.2 + vW.y * 4.0;
  float m = mn(p) * 0.55 + mn(p * 2.3 + vec2(uTime * 0.07, -uTime * 0.05)) * 0.3 + mn(p * 5.1 - uTime * 0.11) * 0.15;
  float a = smoothstep(0.38, 0.95, m) * smoothstep(0.0, 0.3, min(vF.x, 1.0 - vF.x)) * vF.z * uK * 0.3;
  gl_FragColor = vec4(vec3(0.2, 0.28, 0.24), a);
}`;
function mistGeometry(q) {
  const P = [], F = [], I = [];
  const sheet = (x0, z0, x1, z1, y, hz, code, k) => {
    const v = P.length / 3;
    P.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
    // aF.x runs across the canal (0..1) so the mist thins out at the edges
    const c = hz ? [0, 0, 1, 1] : [0, 1, 1, 0];
    for (let i = 0; i < 4; i++) F.push(c[i], code, k);
    I.push(v, v + 2, v + 1, v, v + 3, v + 2);
  };
  for (const c of SEWER_CANALS) {
    const hz = c[2] - c[0] > c[3] - c[1], d = flowDir(c), code = d[0] > 0 ? 0 : d[0] < 0 ? 0.25 : d[1] > 0 ? 0.5 : 0.75;
    sheet(c[0] + 0.1, c[1] + 0.1, c[2] - 0.1, c[3] - 0.1, -0.17, hz, code, 1);
    if (q) { const m = 0.9; sheet(c[0] - (hz ? 0 : m), c[1] - (hz ? m : 0), c[2] + (hz ? 0 : m), c[3] + (hz ? m : 0), 0.3, hz, code, 0.65); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(P, 3)); g.setAttribute('aF', new Float32BufferAttribute(F, 3)); g.setIndex(I);
  return g;
}

// ------------------------------------------------------------------ main
export class Water {
  constructor(G) {
    this.G = G; const R = G.R;
    this.rip = new Ripples(R, G.sew.canal);
    // foam rings around whoever wades
    const ring = new RingGeometry(0.72, 1, 28); ring.rotateX(-Math.PI / 2);
    this.foam = new Inst(ring, new MeshBasicMaterial({ color: 0x9fc8b0, transparent: true, depthWrite: false, blending: AdditiveBlending }), 44, R.sewer, { colors: true });
    // wet paw prints on the walkways after wading
    const pq = new PlaneGeometry(0.075, 0.075); pq.rotateX(-Math.PI / 2);
    this.paws = new Inst(pq, new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: pawTexture() } },
      vertexShader: 'varying vec2 vUv; varying float vA; void main(){ vUv = uv; vA = 1.0;\n#ifdef USE_INSTANCING_COLOR\nvA = instanceColor.r;\n#endif\ngl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv; varying float vA; void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, texture2D(map, vUv).a * vA * 0.55); }' }), 48, R.sewer, { colors: true });
    this.prints = []; this.wetT = 0; this.stride = 0; this.side = 1;
    // steam: wisps off the water and puffs from leaking pipes
    this.puffs = new Inst(quadFacing(), puffMat(4), 110, R.sewer, { colors: true });
    this.wisps = [];
    this.leaks = [];
    for (let x = -78; x <= 80; x += 28) for (const z of [-28.6, 28.6]) this.leaks.push({ x: x + 4 + (z > 0 ? 2.6 : -2.6), z, s: -Math.sign(z), t: rand(0, 3), on: rand(0, 1) < 0.7 });
    this.jets = [];
    // mist sheets (the upper sheet only from Medium up)
    this.mistK = { value: 1 };
    this.mist = new Mesh(mistGeometry(R.q > 0), new ShaderMaterial({ vertexShader: MIST_V, fragmentShader: MIST_F, transparent: true, depthWrite: false, uniforms: { uTime: U.time, uK: this.mistK } }));
    this.mist.frustumCulled = false; this.mist.renderOrder = 2; R.sewer.add(this.mist);
    // drifting debris
    const dg = new BufferGeometry(), dp = [0, 0, 0];
    for (let i = 0; i <= 6; i++) { const a = (i / 6) * TAU, r = 0.5 + 0.35 * Math.sin(i * 2.7); dp.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
    const di = []; for (let i = 1; i <= 6; i++) di.push(0, i + 1, i);
    dg.setAttribute('position', new Float32BufferAttribute(dp, 3)); dg.setIndex(di); dg.computeVertexNormals();
    this.debris = new Inst(dg, new MeshStandardMaterial({ roughness: 0.75 }), 60, R.sewer, { colors: true });
    this.bits = [];
    this.splT = 0; this.t = 0;
  }
  // a splash or drip at (x, z): rings on the water
  drop(x, z, s = 0.25, r = 0.12) { this.rip.drop(x, z, r, s); }

  update(dt) {
    const G = this.G, R = G.R, p = G.purr, sew = p.layer === 'sewer', L = G.sew;
    this.t += dt;
    const sp = hyp(p.vx || 0, p.vz || 0), inC = sew && L.inCanal(p.x, p.z);
    // wading depth (the game lowers Purr by this)
    p.wade = damp(p.wade || 0, inC && p.py < 0.05 ? 1 : 0, 9, dt); // (v52: not while he is up in the air, the King's claws included)
    const night = G.R.winBoost || 0, wet = !sew && U.wetN.value > 0.3;
    // ripple sources: Purr and up to seven rats near him
    if (sew ? p.wade > 0.3 : wet) this.rip.drop(p.x, p.z, sew ? 0.24 : 0.18, (sew ? 0.05 : 0.035) * Math.min(1, sp / 2.2) + (sew ? 0.004 : 0));
    const royal = sew ? Object.values(G.royals.bosses).filter((b) => b.m.root.visible && b.m.st.wet.length) : []; // (v52) the Royals wade too
    for (const b of royal) this.rip.drop(b.x, b.z, 0.4, 0.004 + 0.05 * Math.min(1, hyp(b.m.st.vx, b.m.st.vz) / 3));
    let nr = 0;
    for (const r of G.rats.list) {
      if (nr >= 7 || r.dead || r.layer !== p.layer || dist2(r.x, r.z, p.x, p.z) > 64) continue;
      if (sew ? !L.inCanal(r.x, r.z) : !wet) continue;
      this.rip.drop(r.x, r.z, 0.16, 0.03); nr++;
    }
    this.rip.update(dt, p.x, p.z, sew, sew || (wet && night > 0.2));
    // foam rings, splashes and the splash sound while wading
    const F = this.foam; F.begin();
    if (sew) {
      if (p.wade > 0.4) F.color(F.push(p.x, -0.262, p.z, 0, 0.27 + 0.025 * Math.sin(this.t * 7)), 0x9fc8b0, 0.25 + Math.min(1, sp / 2) * 0.55);
      for (const r of G.rats.list) if (!r.dead && r.layer === 'sewer' && dist2(r.x, r.z, p.x, p.z) < 100 && L.inCanal(r.x, r.z)) { const i = F.push(r.x, -0.262, r.z, 0, 0.17 * (r.s || 1)); if (i < 0) break; F.color(i, 0x9fc8b0, 0.35); }
      for (const b of royal) for (let i = 0, W = b.m.st.wet; i < W.length; i += 2) F.color(F.push(W[i], -0.262, W[i + 1], 0, 0.19 * b.m.root.scale.x), 0x9fc8b0, 0.5);
      if (p.wade > 0.5 && sp > 0.6 && (this.splT -= dt) <= 0) {
        this.splT = 0.11;
        G.combat.burst(p.x + rand(-0.12, 0.12), -0.24, p.z + rand(-0.12, 0.12), 0xa8dcc0, 2, 'sewer', 1.3, -0.27);
        G.S.splash();
      }
    } else if (!__XMAS__ && G.st.rainy && G.weather.amt > 0.5 && sp > 1 && (this.splT -= dt) <= 0) {
      this.splT = 0.16; G.combat.burst(p.x, 0.05, p.z, 0xb4c0cc, 2, 'surface', 1.1);
    }
    F.end();
    this.updatePrints(dt, sew, inC, sp);
    this.updateSteam(dt, sew);
    this.updateDebris(dt, sew);
  }

  updatePrints(dt, sew, inC, sp) {
    const p = this.G.purr;
    if (sew && inC) this.wetT = 5;
    else if (sew && this.wetT > 0 && sp > 0.3 && p.pounceT <= 0) {
      this.wetT -= dt; this.stride += sp * dt;
      if (this.stride > 0.2) {
        this.stride = 0; this.side = -this.side;
        const a = Math.atan2(p.vx, p.vz), o = 0.05 * this.side;
        if (this.prints.length > 46) this.prints.shift();
        this.prints.push({ x: p.x + Math.cos(a) * o, z: p.z - Math.sin(a) * o, a, k: Math.min(1, this.wetT / 2.5) });
      }
    }
    if (!sew) this.prints.length = 0;
    const W = this.paws; W.begin();
    for (const q of this.prints) { q.k -= dt / 9; if (q.k > 0) W.rgb(W.push(q.x, 0.012, q.z, q.a), q.k, 0, 0); }
    if (this.prints.length && this.prints[0].k <= 0) this.prints = this.prints.filter((q) => q.k > 0);
    W.end();
  }

  updateSteam(dt, sew) {
    const p = this.G.purr, L = this.G.sew, Pf = this.puffs, q = this.G.R.q, ry = this.G.R.yawOff;
    Pf.begin();
    if (!sew) { this.wisps.length = 0; this.jets.length = 0; Pf.end(); return; }
    // wisps rising off the canals around Purr
    const want = [6, 10, 16][q] || 10;
    while (this.wisps.length < want) {
      let x = 0, z = 0, ok = false;
      for (let k = 0; k < 8 && !ok; k++) { x = p.x + rand(-10, 10); z = p.z + rand(-7, 7); ok = L.inCanal(x, z); }
      const c = canalAt(x, z);
      this.wisps.push({ x, z, age: this.wisps.length ? 0 : rand(0, 1), T: rand(5, 8), d: c ? flowDir(c) : [0, 0], seed: Math.random(), ok });
    }
    for (const w of this.wisps) {
      w.age += dt / w.T; w.x += w.d[0] * 0.25 * dt; w.z += w.d[1] * 0.25 * dt;
      if (w.ok) Pf.rgb(Pf.push(w.x + Math.sin(this.t * 0.6 + w.seed * 9) * 0.3 * w.age, -0.2 + w.age * 2.2, w.z, ry, 0.8 + w.age * 2.2), w.age, w.seed, 1);
    }
    this.wisps = this.wisps.filter((w) => w.age < 1 && dist2(w.x, w.z, p.x, p.z) < 260);
    // hissing pipe leaks nearby: short puffs blown out of the wall
    for (const l of this.leaks) {
      if (!l.on || dist2(l.x, l.z, p.x, p.z) > 400) continue;
      if ((l.t -= dt) <= 0) { l.t = 0.22 + Math.random() * 0.2; this.jets.push({ x: l.x, y: 0.95, z: l.z + l.s * 0.25, vz: l.s * rand(1.4, 2.2), vy: rand(0.2, 0.5), age: 0, seed: Math.random() }); }
    }
    for (const j of this.jets) {
      j.age += dt / 1.3; j.z += j.vz * dt; j.y += j.vy * dt; j.vz *= 1 - 2.4 * dt;
      Pf.rgb(Pf.push(j.x, j.y, j.z, ry, 0.35 + j.age * 1.4), j.age, j.seed, 1.3);
    }
    this.jets = this.jets.filter((j) => j.age < 1);
    Pf.end();
  }

  updateDebris(dt, sew) {
    const G = this.G, p = G.purr, L = G.sew, B = this.debris;
    B.begin();
    if (!sew) { this.bits.length = 0; B.end(); return; }
    const want = [18, 32, 50][G.R.q] || 32;
    const COLS = [0x6b4a22, 0x8a6a2c, 0x5a3b1c, 0xd8d2c0, 0xb9c8b0, 0x2a2622, 0x9a8a50];
    while (this.bits.length < want) {
      let x = 0, z = 0, c = null;
      for (let k = 0; k < 10 && !c; k++) { x = p.x + rand(-11, 11); z = p.z + rand(-8, 8); c = L.inCanal(x, z) ? canalAt(x, z) : null; }
      if (!c) break;
      this.bits.push({ x, z, c, d: flowDir(c), a: rand(0, TAU), w: rand(-0.5, 0.5), s: rand(0.05, 0.13), col: COLS[(Math.random() * COLS.length) | 0], px: 0, pz: 0, bob: Math.random() * 9 });
    }
    for (const b of this.bits) {
      const c = b.c, hz = b.d[0] !== 0, across = hz ? (b.z - c[1]) / (c[3] - c[1]) : (b.x - c[0]) / (c[2] - c[0]);
      const v = 0.5 * (0.4 + 0.6 * Math.min(1, Math.min(across, 1 - across) * 5));
      // pushed aside by whoever wades past
      const dx = b.x - p.x, dz = b.z - p.z, d2 = dx * dx + dz * dz;
      if (p.wade > 0.4 && d2 < 0.5) { const d = Math.sqrt(d2) + 1e-3, k = (0.75 - d) * 4; b.px += (dx / d) * k * dt * 6; b.pz += (dz / d) * k * dt * 6; }
      b.px *= 1 - 2 * dt; b.pz *= 1 - 2 * dt;
      b.x += (b.d[0] * v + b.px) * dt; b.z += (b.d[1] * v + b.pz) * dt; b.a += b.w * dt;
      // keep inside the canal
      if (hz) b.z = Math.min(c[3] - 0.15, Math.max(c[1] + 0.15, b.z)); else b.x = Math.min(c[2] - 0.15, Math.max(c[0] + 0.15, b.x));
      const out = b.x < c[0] || b.x > c[2] || b.z < c[1] || b.z > c[3] || dist2(b.x, b.z, p.x, p.z) > 220;
      if (out) { b.dead = true; continue; }
      B.color(B.push(b.x, -0.268 + Math.sin(this.t * 2 + b.bob) * 0.004, b.z, b.a, b.s), b.col, 1);
    }
    if (this.bits.some((b) => b.dead)) this.bits = this.bits.filter((b) => !b.dead);
    B.end();
  }
}
