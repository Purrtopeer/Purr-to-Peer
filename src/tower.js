// (v58) The rats' relay. From the first night on, the Gnawers build one every night and every day in the middle of the
// greenbelt path, guarded by more rats than anything else, up the sewer entrance right beside it. The more of the
// town's nodes are down, the faster it grows, and faster still while one of the King's children is there. Its health
// grows with it. Finished, it silences every node and everyone locks themselves in: Purr has DIFF.tower seconds to
// bring it down, or the town is lost. One still standing at dusk or dawn goes on growing.
import { Group, Mesh, BoxGeometry, CylinderGeometry } from 'three';
import { GB } from './geo.js';
import { T, hdr, fxMat, glowMat } from './gfx.js';
import { SHARED, jammerDishGeometry } from './models.js';
import { PAL, TUNE, GRATES } from './config.js';
import { PITCH, YAW } from './render.js';
import { dist, dist2, rand, weightedPick } from './util.js';

const C = TUNE.tower, P = Math.PI, HI = 6, LT = 0xffe08a; // (LT: its light, a pale yellow)

// The mast, piece by piece in building order: steps[k] = [indices of the metal, indices of the lights, x, y, z of the
// piece], so that drawing up to step k shows it half built (scrap plates, a lattice of stolen angle iron, dishes, copper
// coils, and on top the blades of a crown round the emitter).
function mast() {
  const g = new GB(), w = new GB(), steps = [], DK = 0x3a3d42, IR = 0x6e737a, RU = 0x8a5a3c, M = { m: T.metal }, R = { m: T.rust };
  let p0 = 0, hi = 0, at = [0, 0, 0];
  const step = (n = 1) => {
    const p = g.pos, c = (p.length - p0) / 3, q = [0, 0, 0];
    for (let i = p0; i < p.length; i++) { q[i % 3] += p[i] / c; if (i % 3 === 1) hi = Math.max(hi, p[i]); }
    if (c) at = q;
    p0 = p.length; while (n--) steps.push([g.idx.length, w.idx.length, ...at, hi]);
  };
  const bar = (x0, y0, z0, x1, y1, z1, t, c, m) => {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = Math.hypot(dx, dy, dz);
    g.box(t, t, l, c, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, ry: Math.atan2(dx, dz), rx: -Math.asin(dy / l), order: 'YXZ', ...m });
  };
  g.cyl(1.2, 1.32, 0.2, DK, { y: 0.1, ...R }, 8).cyl(1.04, 1.04, 0.06, 0x55585e, { y: 0.22, ...M }, 8); step(3);
  for (let i = 0; i < 4; i++) { const s = i & 1 ? 1 : -1, u = i & 2 ? 1 : -1; bar(s * 0.85, 0.2, u * 0.85, s * 0.32, 1.5, u * 0.32, 0.1, i % 3 ? IR : RU, i % 3 ? M : R); g.rbox(0.26, 0.1, 0.26, 0.03, DK, { x: s * 0.85, y: 0.27, z: u * 0.85, ...M }); step(); }
  // the power box with its louvres and lamps, a cable reel, the cables out of the sewer
  g.rbox(0.7, 0.52, 0.42, 0.04, 0x4a4f3e, { y: 0.52, z: 0.92, m: T.paint }).rbox(0.76, 0.06, 0.48, 0.02, DK, { y: 0.8, z: 0.92, ...M });
  for (let k = 0; k < 4; k++) g.box(0.3, 0.02, 0.03, 0x1b1d20, { x: -0.14, y: 0.42 + k * 0.07, z: 1.135, ...M });
  w.box(0.1, 0.05, 0.02, 0xff3040, { x: 0.2, y: 0.62, z: 1.14 }).box(0.1, 0.05, 0.02, 0xffa030, { x: 0.2, y: 0.52, z: 1.14 }); step();
  g.cyl(0.36, 0.36, 0.05, 0xb08a5a, { x: -1.0, y: 0.38, z: 0.3, rz: P / 2, ry: 0.5, m: T.wood }, 16).cyl(0.36, 0.36, 0.05, 0xb08a5a, { x: -0.74, y: 0.38, z: 0.16, rz: P / 2, ry: 0.5, m: T.wood }, 16).cyl(0.22, 0.22, 0.26, 0x1c1e22, { x: -0.87, y: 0.38, z: 0.23, rz: P / 2, ry: 0.5, m: T.plastic }, 14); step();
  const gr = GRATES[HI], gx = gr.x - C.x, gz = gr.z - C.z;
  for (const [o, c] of [[0, 0x17181b], [0.22, 0x5a1a1e]]) { g.tube([[gx - 0.3 - o, -0.1, gz], [gx - 0.5 - o, 0.1, gz + 0.5], [2.35 - o, 0.06, -0.9], [1.8 - o, 0.06, 0.6 - o], [1.0 - o, 0.14, 1.45 - o * 0.6], [0.28 - o, 0.36, 1.12]], 0.055, c, { m: T.plastic }, 26, 7); step(); }
  // the lattice: five bays, each four posts, a ring and the braces
  const H0 = 1.5, BH = 0.56, wd = (k) => 0.32 - k * 0.032;
  for (let k = 0; k < 5; k++) {
    const y0 = H0 + k * BH, y1 = y0 + BH, a = wd(k), b = wd(k + 1), Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    Q.forEach(([s, u], i) => bar(s * a, y0, u * a, s * b, y1, u * b, 0.065, (k + i) % 4 ? IR : RU, (k + i) % 4 ? M : R)); step();
    Q.forEach(([s, u], i) => { const [q, v] = Q[(i + 1) % 4]; bar(s * b, y1, u * b, q * b, y1, v * b, 0.045, DK, M); }); step();
    Q.forEach(([s, u], i) => { const [q, v] = Q[(i + 1) % 4]; if (k % 2) bar(s * a, y0, u * a, q * b, y1, v * b, 0.035, IR, M); else bar(q * a, y0, v * a, s * b, y1, u * b, 0.035, IR, M); }); step();
    if (k % 2 === 0) { const s = k % 4 ? 1 : -1; g.rbox(0.36, 0.42, 0.03, 0.008, RU, { x: s * 0.03, y: y0 + 0.3, z: s * (a + 0.03), rz: 0.08 * s, ...R }); step(); }
  }
  // three stolen dishes looking out over the town, each on an arm with its red eye
  for (let k = 0; k < 3; k++) {
    const a = k * 2.094 + 0.5, s = Math.sin(a), c = Math.cos(a), y = 2.55 + k * 0.42, r = 0.62;
    bar(s * 0.2, y - 0.1, c * 0.2, s * r, y, c * r, 0.05, DK, M);
    g.add(jammerDishGeometry(), 0x9aa2ab, { x: s * (r + 0.02), y, z: c * (r + 0.02), ry: a, rx: P / 2 - 0.5, order: 'YXZ', sx: 3.6, sy: 3.6, sz: 3.6, m: T.metal });
    w.sphere(0.045, 0xff3040, { x: s * (r + 0.36), y: y + 0.2, z: c * (r + 0.36) }, 8, 6); step(2);
  }
  // the coils round the core, the crown of blades, the emitter, the aerial
  const yc = H0 + 5 * BH;
  w.cyl(0.075, 0.075, 0.72, LT, { y: yc + 0.36 }, 12);
  for (let k = 0; k < 4; k++) { g.torus(0.27 - k * 0.02, 0.04, 0xc0703a, { y: yc + 0.1 + k * 0.17, rx: P / 2, m: T.metal }, 8, 24); step(); }
  g.torus(0.36, 0.05, DK, { y: yc + 0.78, rx: P / 2, ...M }, 8, 24); step();
  for (let k = 0; k < 7; k++) { const a = (k / 7) * 2 * P, s = Math.sin(a), c = Math.cos(a); g.cone(0.075, 0.62, IR, { x: s * 0.42, y: yc + 1.06, z: c * 0.42, ry: a, rx: 0.24, order: 'YXZ', sz: 0.35, ...M }, 4); if (k % 2) step(); }
  g.cyl(0.02, 0.03, 0.9, DK, { y: yc + 1.5, ...M }, 6); step();
  w.sphere(0.2, LT, { y: yc + 1.02 }, 16, 12).sphere(0.045, 0xff3040, { y: yc + 1.97 }, 8, 6); step();
  return { g: g.build(), w: w.build(), steps, top: yc + 1.02 };
}

export class Tower {
  constructor(G) {
    this.G = G;
    const m = mast(), root = (this.root = new Group());
    this.m = m; this.x = C.x; this.z = C.z; this.isNest = this.tower = true; this.layer = 'surface'; this.radius = 1.2;
    this.B = { name: '' }; // (its bar on the screen, ui.js)
    root.position.set(C.x, 0, C.z);
    const a = new Mesh(m.g, SHARED.lit); a.castShadow = a.receiveShadow = true;
    this.wm = glowMat({ color: hdr(0xffffff, 2) });
    root.add(a, new Mesh(m.w, this.wm));
    // done: a beam into the sky
    this.beamM = fxMat({ color: hdr(LT, 1.2), opacity: 0.5, side: 2 });
    this.beam = new Mesh(new CylinderGeometry(1.1, 0.1, 46, 20, 1, true).translate(0, 23, 0), this.beamM); this.beam.position.y = m.top; root.add(this.beam);
    // its health: the dark bar is a finished relay's, so it is seen to grow
    const barG = (this.barG = new Group()); barG.rotation.set(-PITCH, YAW, 0, 'YXZ'); root.add(barG);
    this.bar = new Mesh(new BoxGeometry(2.9, 0.14, 0.06), glowMat({ color: hdr(0xff4a5e, 1.6), vertexColors: false })); this.bar.position.z = 0.01;
    barG.add(new Mesh(new BoxGeometry(3, 0.22, 0.05), glowMat({ color: 0x0b1626, vertexColors: false })), this.bar);
    G.R.surface.add(root);
    this.reset();
  }
  reset() { this.on = this.done = false; this.dead = true; this.p = 0; this.k = 0; this.fall = 0; this.hp = 0; this.maxHp = 1; this.hitT = this.mad = this.jamT = 0; this.root.visible = false; this.G.silence = false; }

  // (v63, the owner) its guards, by night and by day: 10 for the first relay, 5 more for every new one they build (more on Normal and Hard)
  want() { const c = this.G.D.count; return Math.min(C.most[this.G.R.small ? 1 : 0], Math.round((C.guards[0] + C.guards[1] * ((this.G.st.built || 1) - 1)) * Math.max(1, c > 1 ? 1.4 : c < 1 ? 1 : 1.2))); }
  // Dusk and dawn: a new one, unless the last one still stands.
  start() {
    const G = this.G, s = G.st;
    if (this.on || s.endless || s.phase === 'finale') return;
    Object.assign(this, { on: true, dead: false, done: false, p: 0, k: 0, fall: 0, hp: 0, guardT: 0.6, visitT: rand(20, 45), incT: 0, weldT: 0, waveT: 0, sirenT: 0, kid: null, full0: 0 });
    this.full = C.hp[Math.min(s.cycle, 5) - 1]; s.built = (s.built || 0) + 1;
    this.maxHp = this.full * C.min; this.hp = this.maxHp;
    this.block(1);
    G.combat.burst(this.x, 0.3, this.z, 0x6b5a45, 20, 'surface', 4);
    G.toast("RATS' RELAY GOING UP", 'bad');
    G.story.talk(s.phase === 'day' ? 'relay2' : 'relay', { soon: 1 });
  }
  block(v) { const L = this.G.surf; L.grid.disc(this.x, this.z, C.r, v); L.buildNav(); }
  // The nodes that are down: wrecked, or carried off and not built again.
  down() { return this.G.houses.reduce((n, h) => n + (h.node ? !h.node.alive : h.lost) * 1, 0); }

  damage(e, dmg) {
    if (!this.on) return;
    this.hp -= dmg; this.hitT = 0.1;
    // (v62, the owner) whoever shoots at it has every guard after him, however far away he stands; from inside a node's sound he hears a Jammer coming too
    if (this.mad <= 0) for (const r of this.G.rats.list) if (r.post) r.think = 0;
    this.mad = C.mad;
    const R = this.G.rats, h = R.safe;
    if (h && h.node && this.jamT <= 0 && R.room > 0 && !R.list.some((r) => !r.dead && r.jt === h.node)) { this.jamT = 12; const q = this.G.grates[HI], r = R.spawn('jammer', q.x, q.z, 'surface', { emerge: true }); r.jt = h.node; }
    if (this.hp <= 0) this.destroy();
  }
  destroy() {
    const G = this.G, was = this.done;
    this.on = this.done = false; this.dead = true; this.hp = 0; this.fall = 0.001; this.fa = rand(0, 6.28);
    this.block(0);
    G.silence = false; G.relaysDirty = true; G.st.offlineT = 0;
    for (const y of [0.5, 2, 3.6]) if (y < this.top() + 1) { G.combat.burst(this.x, y, this.z, 0xffa040, 16, 'surface', 6); G.combat.burst(this.x, y, this.z, 0x55585e, 14, 'surface', 5); }
    G.combat.ring(this.x, this.z, 6, LT, 0.7, 'surface');
    G.S.boom(); G.S.relayDown(); G.shake(0.5);
    G.R.boomLight(this.x, 2, this.z, 2.4, LT);
    G.addPoints(C.points); G.dropScrap(this.x, this.z + 1.6, C.scrap, 'surface');
    G.toast("RATS' RELAY DESTROYED", 'good'); G.st.towers++;
    if (was) { G.S.relayOnline(); G.shake(0.7); }
    G.story.talk('relayDown');
  }
  // The finale: the Gnawers leave it behind.
  clear() { if (this.on) this.block(0); this.reset(); this.G.relaysDirty = true; }
  top() { return this.k ? this.m.steps[Math.min(this.k, this.m.steps.length) - 1][5] : 0; }

  update(dt) {
    const G = this.G, s = G.st, p = G.purr, up = p.layer === 'surface';
    this.hitT = Math.max(0, this.hitT - dt); this.mad -= dt; this.jamT -= dt;
    if (this.fall > 0 && this.fall < 1) this.fall = Math.min(1, this.fall + dt * (0.4 + this.fall * 3.4));
    if (!this.on) return;
    const n = this.m.steps.length, d = dist(p.x, p.z, this.x, this.z);
    if (!this.done) {
      const v = (1 + C.down * this.down()) * (this.kid && this.kid.visit > 0 && !this.kid.dead && dist(this.kid.x, this.kid.z, this.x, this.z) < 6 ? 1 + C.kid : 1), was = this.maxHp;
      this.p = Math.min(1, this.p + (dt / (C.work * (G.quick ? TUNE.quickMul : 1))) * v);
      this.maxHp = this.full * (C.min + (1 - C.min) * this.p); this.hp += this.maxHp - was; // what they add is as strong as new
      const k = Math.max(3, Math.ceil(this.p * n));
      if (k > this.k) { this.k = k; if (up && d < 26) G.S.scrap(); this.weldT = 0; }
      if ((this.weldT -= dt) <= 0) { // welding: at the newest piece
        this.weldT = rand(0.12, 0.7);
        const q = this.m.steps[this.k - 1], x = this.x + q[2], z = this.z + q[4];
        if (up) { G.combat.spark(x, q[3], z, rand(-1, 1), rand(-1, 1), 0xffc060, 3, 'surface', 2.4); G.combat.glow(x, q[3], z, 0xbfe0ff, rand(0.3, 0.8), 'surface'); }
      }
      if (this.p >= 1) this.finish();
    } else if ((this.waveT -= dt) <= 0) { this.waveT = 1.1; G.combat.ring(this.x, this.z, 46, LT, 2.4, 'surface'); G.combat.ring(this.x, this.z, 9, LT, 0.8, 'surface'); }
    if (this.done && (this.sirenT -= dt) <= 0) { this.sirenT = 3; if (G.settings.alarms) G.S.alarm(); }
    // the edge of the screen points at it: now and then while it grows, more often near the end, all the time once it is up
    if ((this.incT -= dt) <= 0) { this.incT = this.done ? 2.4 : this.p > 0.75 ? 9 : 22; if (d > 12) G.incident(this.x, this.z, 'surface', 'tower'); }
    // the guards come up the entrance beside it, and new ones for those that fall
    {
      const day = s.phase === 'day' || s.phase === 'dawn', want = this.want();
      let k = 0; for (const r of G.rats.list) if (r.post && !r.dead) k++;
      if (k < want && (this.guardT -= dt) <= 0) {
        this.guardT = this.full0 === s.cycle + day / 2 ? C.again : 0.7;
        const q = G.grates[HI], c = Math.min(s.cycle, 5), t = weightedPick({ nibbler: 5, gnaw: 4, chewer: 1 + c * 0.6, spitter: c > 1 ? 1.4 : 0, guard: c > 2 ? 0.5 * (c - 2) : 0 });
        G.rats.spawn(t, q.x + rand(-0.4, 0.4), q.z, 'surface', { emerge: true, home: this, post: true });
        if (k + 1 >= want) this.full0 = s.cycle + day / 2; // all up: from now on they are only replaced
      }
    }
    if (!this.done && (this.visitT -= dt) <= 0) { const b = G.royals.visit(rand(C.stay[0], C.stay[1])); this.visitT = b ? rand(45, 80) : 6; if (b) { this.kid = b; G.toast(`${b.B.name} is at the relay`, 'bad'); } }
  }
  finish() {
    const G = this.G;
    this.done = true; this.waveT = this.sirenT = this.incT = 0;
    G.silence = true; G.relaysDirty = true; G.st.offlineT = 0;
    G.S.relayDown(); G.S.screech(true); G.shake(0.6);
    G.combat.burst(this.x, this.m.top, this.z, LT, 40, 'surface', 9);
    G.toast('THE RELAY IS UP!', 'phase-bad');
    G.hint(`The relay is up. Every node is silent and everyone is locked in. Destroy it within ${G.D.tower} s!`, { prio: 3, force: true });
  }
  addTargets(x, z, r, layer, out) { if (this.on && layer === 'surface' && dist2(this.x, this.z, x, z) < (r + this.radius) ** 2) out.push(this); }

  render() {
    const G = this.G, m = this.m, f = this.fall, r = this.root;
    r.visible = this.on || (f > 0 && f < 1);
    if (!r.visible) return;
    const q = m.steps[Math.max(0, Math.min(this.k, m.steps.length) - 1)], t = G.time;
    m.g.setDrawRange(0, q[0]); m.w.setDrawRange(0, q[1]);
    r.rotation.set(Math.cos(this.fa || 0) * f * f * 1.5, 0, Math.sin(this.fa || 0) * f * f * 1.5); r.position.y = -f * f * 0.5; // brought down, it topples
    r.scale.setScalar(this.hitT > 0 ? 1 + 0.02 * Math.sin(t * 90) : 1);
    this.wm.color.setScalar(this.on ? (this.done ? 3.2 + 1.6 * Math.sin(t * 11) : 1.1 + 0.7 * Math.sin(t * 3)) : 0.1);
    this.beam.visible = this.done; this.beamM.opacity = 0.32 + 0.14 * Math.sin(t * 9) + 0.06 * Math.sin(t * 31); this.beam.rotation.y = t;
    this.barG.visible = this.on; this.barG.position.y = Math.max(1.9, this.top() + 0.6); this.barG.rotation.y = G.R.yaw;
    const k = Math.max(0.01, this.hp / this.full); this.bar.scale.x = k; this.bar.position.x = -1.45 * (1 - k);
  }
}
