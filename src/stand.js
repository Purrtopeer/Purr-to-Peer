// (v61) The last fight, as the owner asked for it on 25 December: a horde at Bom's house, half of the street going dark, the blizzard, rats of every kind
// attacking Purr, a few very big ones taking Bom away in a black and green van, and Purr still fighting when the end screen comes. ending.js says what comes
// when and what the camera sees; here are the big rats (horde.js) and how they fight, the small ones around them, Bom, the van and the lights.
// Purr can't fall in this fight, more of them keep coming, and he can't get through to Bom. (v62: at Bom's new house, #8 Maple Street: Purr comes from
// the roundabout, the van leaves the other way.)
import { Vector3, Quaternion, Euler, Matrix4, Mesh, PlaneGeometry } from 'three';
import { makeBig, hold, grab, muzzle } from './horde.js';
import { armoredVan } from './avan.js';
import { poseRoyal } from './royalmove.js';
import { coatLayers } from './rig.js';
import { royalJobs } from './creatures.js';
import { BODY } from './people.js';
import { fxMat, radialTexture } from './gfx.js';
import { BOMH } from './config.js';
import { ploughSound } from './audio.js';
import { angDiff, clamp, damp, rand, hyp } from './util.js';

const { sin, cos, PI, min, max, abs, atan2, random } = Math, GREEN = 0x5cff3a, _v = new Vector3(), _q = new Quaternion(), _e = new Euler(), _s = new Vector3();
// kind, weapon, size, health, how near it comes, how fast it is; the last three only on computers. (1 and 2 are the two who take Bom)
const CREW = [['h1', 'mini', 1.32, 2400, 8.5, 2.1], ['h1', '', 1.34, 9e9, 5, 2], ['h2', 'mini', 1.12, 1500, 7.5, 2.1], ['h3', 'acid', 0.92, 850, 7, 2.3], ['h4', 'rifle', 0.95, 750, 11, 2.7], ['h5', 'shot', 0.88, 750, 4.6, 3.8],
  ['h6', '', 1.2, 1700, 10, 2.8], ['h7', 'coil', 0.98, 750, 11, 2.9], ['h8', 'smg', 0.74, 420, 6, 3.8], ['h8', 'smg', 0.71, 420, 5, 3.8], ['h9', '', 0.97, 650, 5.5, 6.6], ['h8', 'smg', 0.76, 420, 5.5, 3.8], ['h3', 'acid', 0.88, 850, 8, 2.3], ['h9', '', 0.93, 650, 7, 6.6]];
// how they shoot: how many, the time between them, the pause after, spread, speed, damage
const FIRE = { h1: [16, 0.07, 1.8, 0.1, 25, 4], h2: [12, 0.075, 1.9, 0.12, 24, 4], h3: [5, 0.13, 2.4, 0, 0, 7], h4: [1, 0, 2.1, 0.02, 36, 10], h5: [6, 0, 1.7, 0.36, 24, 4], h6: [2, 0.35, 3, 0, 0, 12], h7: [1, 0, 3, 0, 0, 12], h8: [5, 0.09, 1.3, 0.09, 25, 3], h9: [4, 0.08, 0.9, 0.06, 27, 3] };
// where each of them stands when a picture begins: x, z in the order above (the last pictures of the comic book)
const SPOTS = {
  cry: [8.2, 39, 12.4, 38.4, 10.9, 41.4, 7.2, 42.1, 0.6, 41.6, 2.6, 40.4, 0, 38, -1.4, 39.2, 6, 40.7, 3.35, 42.2, 9.9, 43.4, 4.6, 37, -2.8, 37, 11.8, 36],
  siege: [7.4, 39.4, 10.6, 40.4, 1.2, 40.2, -1, 38.2, 3.4, 38.6, 5.6, 37.4, 4.6, 34.6, -2.4, 41.4, 0.4, 36.6, 2.2, 36.2, -1.6, 34.8, 9, 37, 11.6, 35, 7, 33.2],
  march: [-15.4, 39.1, -1.5, 38, -20.4, 37.4, -10, 38.4, -12.4, 39.6, -8, 39.8, -4.4, 36.8, -6, 38.6, -17.8, 38.2, -11.2, 37.4, -20, 39.4, -13.8, 37.2, -23.6, 39, -23.4, 37],
  eyes: [-4.8, 35, 0.6, 41.6, -1.8, 31.4, -6.4, 29.3, -8.4, 31.1, -9, 37.6, -3.6, 27.6, -5.6, 39.4, -10.4, 33.1, -7.8, 33, -10.8, 39.4, -2.6, 37.4, 1.6, 29.4, 0, 28],
  attack: [-5.4, 33.4, 12, 38, -9, 36, -10.4, 32.4, -7, 30.6, -11.4, 37.8, -9.8, 29.2, -7.6, 39.4, -12.4, 35, -12, 30.8, -14.1, 32, -21.4, 38.2, -4, 38, -22.4, 30],
  grab: [-2.2, 43.6, 3.05, 42.8, 6.05, 42.9, 9, 43.3, 0.6, 41.9, -1.4, 40.4, 11.6, 41, 6.6, 45.4, 7.9, 41.4, 2.1, 44.9, 0.2, 40, -4, 41, 13, 43, 11, 38],
  load: [-5, 27.8, 0.2, 34.6, 2.5, 32.1, 0.2, 29, 2.8, 37.2, -1, 30.4, -3.4, 39.4, 1, 39.2, -2, 37.4, 1.2, 37, -3, 30.4, -7, 38, -8.6, 29.4, -10.4, 36],
};
// Bom, joint by joint (people.js BODY): his hands up at his door, dragged along by his arms, over a giant's shoulder
const POSE = [[[0.06, 0.02, 0.12, -0.06], [-0.75, 0.5, -1.9, 0.18], [-0.16, -0.02, 0.1, -0.1], [-0.7, -0.5, -1.95, 0]], [[-0.95, 0.12, 0.75, -0.12], [-0.35, 1.25, -0.35, 0.3], [0.42, -0.1, 1.15, 0.05], [-0.3, -1.3, -0.5, 0]], [[-1, 0, 0.5, -0.74], [-2.5, 0.2, -0.12, -0.1], [-1.35, 0, 0.95, -0.62], [-2, -0.45, -0.5, 0]]];
const KINDS = ['nibbler', 'gnaw', 'chewer', 'nibbler', 'snatcher', 'guard', 'spitter', 'gnaw', 'nibbler', 'chewer', 'bloater']; // (the last not in the fight: its cloud hides everything)

export class LastStand {
  constructor(G) { this.G = G; this.foes = []; this.M = new Matrix4(); this.box = [0, 0, 0, 0]; this.reset(); }
  reset() {
    const G = this.G; this.on = this.calm = this.guns = this.still = this.storm = this.auto = this.took = this.t = this.want = this.go = this.open = 0; this.lamps = null;
    this.block(0); for (const b of this.foes) { b.show = b.grip = false; b.m.root.visible = false; } if (this.van) for (const o of [this.van.root, ...this.halo]) o.visible = false;
    if (this.arms) { G.up.weapons = this.arms; this.arms = null; } if (G.S && G.S.vol < 0.6) { G.S.vol = 0.6; G.S.setMuted(G.S.muted); } for (const [n, hp] of this.nodes || []) { n.hp = hp; n.alive = true; } this.nodes = null;
  }

  // ------------------------------------------------------------ making them: one with each line of the rescue, so that nothing stops for long
  get left() { return CREW.length - (this.G.R.small ? 3 : 0) + 1 - this.foes.length - (this.van ? 1 : 0); }
  make() {
    const R = this.G.R, n = this.foes.length; if (this.left < 1) return;
    if (n === 5 && !this.van) { const V = (this.van = armoredVan()); V.root.visible = false; R.surface.add(V.root); const T = radialTexture([[0, '#fff'], [0.12, '#fff9'], [0.3, '#fff4'], [0.55, '#fff1'], [1, '#fff0']]); this.halo = [0, 1, 2].map(() => { const m = new Mesh(new PlaneGeometry(2, 2), fxMat({ map: T })); m.visible = false; m.renderOrder = 3; R.surface.add(m); return m; }); return; }
    const [k, gun, s, hp, near, v] = CREW[n], b = makeBig(k, gun, s, R.small);
    Object.assign(b, { n, isBoss: true, four: k === 'h6' || k === 'h9', maxHp: hp, hp, near, v, r: 0.62 * s, radius: 0.62 * s, y: 0, show: false }); b.u = b.four ? 0 : 1; R.ents.add(b.m.root); this.foes.push(b);
    if (this.left < 1) { R.r.setRenderTarget(R.post.main); R.r.compile(R.scene, R.camera); R.r.setRenderTarget(null); } // (their shaders now, not at first sight)
  }
  ready() { while (this.left > 0) this.make(); while (!royalJobs(1e9)); }

  // ------------------------------------------------------------ a picture's beginning
  // everyone on his spot (moved by ox, oz), turned to (tx, tz), walking that way at v m/s
  put(name, tx, tz, v = 0, ox = 0, oz = 0) {
    this.ready(); const P = SPOTS[name], p = this.G.purr;
    for (const b of this.foes) {
      const [x, z] = this.room(b, P[b.n * 2] + ox, P[b.n * 2 + 1] + oz, this.foes.slice(0, b.n));
      Object.assign(b, { x, z, y: 0, yaw: atan2(tx - x, tz - z), walk: v, show: true, state: 'fight', hp: b.maxHp, dead: false, t: 0, act: null, grip: null, hitT: 0, burst: 0, vx: 0, vz: 0, a: atan2(x - p.x, z - p.z), aim: [0, -0.1] }); b.cd.gun = rand(0.3, 1.6); b.m.st.fresh = 1; if (b.gun) b.gun.visible = true;
    }
  }
  // (v62) the nearest clear place round (x0, z0): not in a car, the van, a wall, a hedge or one of the others
  room(b, x0, z0, L) {
    const S = this.G.surf, r = max(b.r, 0.5), bad = (x, z) => !S.free(x, z, r) || L.some((c) => c !== b && c.show && !c.dead && hyp(c.x - x, c.z - z) < c.r + b.r + 0.15); let x = x0, z = z0;
    for (let k = 1; k < 260 && bad(x, z); k++) { const d = 0.2 + k * 0.03; x = x0 + sin(k * 2.4) * d; z = z0 + cos(k * 2.4) * d; } return [x, z];
  }
  // n small ones inside a box (fewer on phones), turned to (tx, tz); run: all of them that way
  swarm(n, x0, x1, z0, z1, tx, tz, run) {
    const G = this.G, L = G.rats.list, p = G.purr; for (const r of L) r.dead = true; L.length = 0; this.box = [x0, x1, z0, z1]; this.run = run;
    for (let i = 0, k = 0; i < n * (G.R.small ? 0.65 : 1) && k < 3000; k++) {
      const x = rand(x0, x1), z = rand(z0, z1); if (!G.surf.free(x, z, 0.3) || hyp(x - p.x, z - p.z) < 1.8 || L.some((r) => abs(r.x - x) + abs(r.z - z) < 0.7) || this.foes.some((b) => b.show && hyp(b.x - x, b.z - z) < 0.7)) continue;
      this.small(KINDS[i++ % (this.on ? 6 : 11)], x, z).yaw = atan2(tx - x, tz - z) + rand(-0.4, 0.4);
    }
  }
  small(type, x, z) { const r = this.G.rats.spawn(type, x, z, 'surface', { hpMul: this.on ? 1.4 : 1 }); r.scale *= rand(1, 1.35) + (random() < 0.15 ? 0.4 : 0); r.swarmT = 99; return r; }
  // (before the fight: the small ones run about in their box, or all of them one way and in again at its other end; the big ones walk)
  mill(dt) {
    const G = this.G, q = G.rats.hash.surface, [x0, x1, z0, z1] = this.box, W = x1 - x0; q.clear();
    for (const r of G.rats.list) {
      if (r.dead) continue; q.insert(r); r.t += dt; if (!r.g || (r.gT -= dt) < 0) { r.g = [rand(x0, x1), rand(z0, z1)]; r.gT = rand(0.8, 3); } if (this.run) { r.g[0] = r.x + 9; if (r.x > x1) r.x -= W; }
      const dx = r.g[0] - r.x, dz = r.g[1] - r.z, d = hyp(dx, dz) || 1, v = d < 0.4 ? 0 : r.speed * (this.run ? 0.7 : 0.4);
      r.vx = damp(r.vx, (dx / d) * v, 6, dt); r.vz = damp(r.vz, (dz / d) * v, 6, dt); G.surf.move(r, r.vx * dt, r.vz * dt, r.r); if (v) r.yaw += angDiff(r.yaw, atan2(r.vx, r.vz)) * min(1, dt * 9);
    }
    this.stroll(dt); if (this.run) for (const b of this.foes) if (b.x > x1) { b.x -= W; b.m.st.fresh = 1; }
  }
  stroll(dt) {
    for (const b of this.foes) if (b.show && b.walk) { b.t += dt; this.G.surf.move(b, sin(b.yaw) * b.walk * dt, cos(b.yaw) * b.walk * dt, 0.5); }
    if (this.foes[0].walk > 0.5 && (this.foot = (this.foot || 0) - dt) < 0) { this.foot = 0.46; this.G.S.stomp(); this.G.shake(0.04); } // (one hears them come)
  }

  // ------------------------------------------------------------ the fight
  start() {
    const G = this.G; this.on = this.calm = 1; this.t = 0; this.k0 = G.st.kills; for (const h of G.houses) h.hum = h.mute = false; G.hum.mask = null; G.hum.v++; this.arm(); G.purr.hp = G.purr.maxHp; G.purr.zoomCharge = 100;
  }
  arm() { const U = this.G.up, w = (this.arms ||= U.weapons); U.weapons = { ...w }; for (const k of ['kibble', 'laser', 'hairball', 'fishbone', 'static', 'shuriken']) U.weapons[k] = max(w[k] || 0, 3); } // "Lock and load all weapons"

  // the street goes dark, the storm is there at once
  dark() {
    const G = this.G; this.calm = 0; this.storm = 1; this.want = 80; G.S.relayDown(); G.S.slam(); G.S.roar(); G.shake(0.5);
    this.nodes = []; for (const i of [BOMH - 1, BOMH, BOMH + 1]) { const n = G.houses[i].node; if (n && n.alive) { this.nodes.push([n, n.hp]); n.hp = 0; n.alive = false; } }
    if (__XMAS__) { G.snow.bliz = max(G.snow.bliz, 0.75); G.winter.acc = max(G.winter.acc, 0.45); }
  }
  // the van stands in the way of everyone on foot, or not any more
  block(v) { const S = this.G.surf; if (!this.blk === !v) return; this.blk = v; S.grid.rect(2.9, 33.1, 13.7, 36, v); S.buildNav(); }
  park(open) { const r = this.van.root; this.block(1); r.visible = true; r.position.set(9.4, 0, 34.6); r.rotation.y = PI / 2; this.van.open((this.open = open)); this.go = 0; }
  update(dt) { // while Purr is the player's, in the films between, and behind the end screen
    const G = this.G, p = G.purr, F = this.foes; this.t += dt; if (this.calm) return this.mill(dt); if (!this.guns) return this.stroll(dt);
    // more and more small ones out of the snow
    if ((this.next = (this.next || 0) - dt) < 0 && G.rats.list.length < this.want * (G.R.small ? 0.65 : 1)) {
      this.next = 0.08; const a = rand(0, 2 * PI), d = rand(13, 19), x = clamp(p.x + sin(a) * d, -76, 39), z = clamp(p.z + cos(a) * d, 27, 41.5); if (hyp(x - p.x, z - p.z) > 9 && G.surf.free(x, z, 0.3)) this.small(KINDS[(random() * 10) | 0], x, z);
    }
    for (const b of F) {
      if (b.grip) continue; b.t += dt; b.hitT -= dt;
      if (!b.show) { if (b.n !== 1 && b.t > 2.5) { const a = rand(0, 2 * PI); const [x, z] = this.room(b, p.x + sin(a) * 17, clamp(p.z + cos(a) * 17, 27.5, 40), F); Object.assign(b, { show: true, state: 'fight', dead: false, hp: b.maxHp, t: 0, act: null, x, z, a }); b.m.st.fresh = 1; } } // (one that fell: another of its kind comes out of the snow)
      else if (b.dead) { if (b.t > 2.4) { b.show = false; b.t = 0; } } else this.think(b, dt, p);
    }
    // they don't stand in one another, and Purr not in them
    F.forEach((b, i) => {
      if (!b.show || b.dead) return; const w = (o) => [o.x - b.x, o.z - b.z, hyp(o.x - b.x, o.z - b.z) || 1];
      for (let k = i + 1; k < F.length; k++) { const c = F[k]; if (!c.show || c.dead) continue; const [dx, dz, d] = w(c), o = b.r + c.r + 0.25 - d; if (o > 0) { const q = min(o, dt * 8) / d / 2, M = G.surf; if (!b.grip) M.move(b, -dx * q, -dz * q, 0.45); if (!c.grip) M.move(c, dx * q, dz * q, 0.45); } }
      const [dx, dz, d] = w(p), o = b.r + 0.3 - d; if (o > 0 && p.pounceT <= 0) G.walk((dx / d) * o, (dz / d) * o, dt);
    });
    // no way through to Bom: a shell of the beasts' lands in front of him and throws him back
    if (!this.took && p.x > -0.5 && !G.R.cinematic && !(p.flingT > 0)) {
      const C = G.combat, x = p.x + 1, z = p.z; G.S.boom(); G.shake(0.4); C.ring(x, z, 2.6, 0x9dff4d, 0.35, 'surface'); C.burst(x, 0.4, z, 0xe8f0ff, 26, 'surface', 6); G.R.boomLight(x, 1.2, z, 2.6, 0x8dff5a); C.decal(x, z, 0x4dff2a, 1.4, 4, 'surface', 'acid'); G.flingPurr(-1, 0, 5.5);
    }
    // (behind the end screen he runs and leaps by himself)
    if (this.auto) {
      const C = G.R.cinematic, M = G.I.move, [x, z] = this.auto, dx = x + this.gx - p.x, dz = z + this.gz - p.z, d = hyp(dx, dz) || 1; M.x = d > 0.4 ? dx / d : 0; M.z = d > 0.4 ? dz / d : 0; if (C) { this.ct += dt; C.yaw += 0.03 * cos(this.ct * 0.07) * dt; C.x = damp(C.x, p.x, 1.6, dt); C.z = damp(C.z, max(p.z + 0.4, 34.8), 1.6, dt); }
      if ((this.hop -= dt) < 0) { this.hop = rand(0.8, 1.7); this.gx = rand(-2.4, 2.4); this.gz = rand(-0.8, 2.4); if (p.pounceCd <= 0) G.startPounce(); }
    }
  }
  think(b, dt, p) {
    const G = this.G, k = b.kind, run = k === 'h9', s1 = run || k === 'h8', dx = p.x - b.x, dz = p.z - b.z, d = hyp(dx, dz) || 1, to = atan2(dx, dz);
    // its place: at its own distance from Purr, on its own side of him, going round slowly (the white runners fast)
    b.a += (run ? 1.05 : 0.13) * (b.n % 2 ? 1 : -1) * dt; const sp = b.near * (run ? 1 + 0.35 * sin(b.t * 1.7) : 1), ex = p.x + sin(b.a) * sp - b.x, ez = clamp(p.z + cos(b.a) * sp, 27.5, 40) - b.z, e = hyp(ex, ez) || 1, v = e > 0.7 ? b.v * min(1, e / 1.5) * (b.burst ? 0.35 : 1) : 0;
    b.vx = damp(b.vx, (ex / e) * v, 5, dt); b.vz = damp(b.vz, (ez / e) * v, 5, dt); if (!this.still) G.surf.move(b, b.vx * dt, b.vz * dt, 0.45);
    b.yaw += angDiff(b.yaw, run || (v > 1 && d > b.near + 5) ? atan2(b.vx, b.vz) : to) * min(1, dt * 6);
    b.aim[0] = damp(b.aim[0], clamp(angDiff(b.yaw, to), -0.6, 0.6), 8, dt); b.aim[1] = damp(b.aim[1], clamp(atan2(0.5 - 1.4 * b.m.root.scale.x, d), -0.5, 0.1), 8, dt);
    const [n, gap, rest, sprd, vel, dmg] = FIRE[k], C = G.combat; b.cd.gun -= dt;
    if (b.cd.gun > 0) return; if (d > b.near + 7 || (run && abs(angDiff(b.yaw, to)) > 0.7)) { b.burst = 0; return; }
    b.burst ||= n; const m = b.gun ? muzzle(b, _v) : _v.set(b.x + sin(b.yaw) * 0.9, k === 'h6' ? 2 : 0.8, b.z + cos(b.yaw) * 0.9), a = atan2(p.x - m.x, p.z - m.z), one = (s) => { G.arsenal.shoot('rivet', m, a + s, vel, dmg, 'surface', b.near + 9); };
    if (k === 'h3' || k === 'h6') { const big = k === 'h6'; C.acid(m.x, m.z, p.x + p.vx * 0.5 + rand(-1.4, 1.4), p.z + p.vz * 0.5 + rand(-1.4, 1.4), 'surface', dmg, null, big ? 1.25 : 0.75, { quiet: 1, pool: 1.2, r: big ? 1.7 : 1.05, y0: m.y, h: big ? 2.6 : 1 }); C.glow(m.x, m.y, m.z, GREEN, 0.5, 'surface'); }
    else if (k === 'h7') { const L = d + 5; C.beams.push({ x0: m.x, y0: m.y, z0: m.z, x1: m.x + sin(a) * L, y1: 0.45, z1: m.z + cos(a) * L, t: 0.22, T: 0.22, c: 0x6dff5a, w: 0.06, layer: 'surface' }); C.glow(m.x, m.y, m.z, GREEN, 0.8, 'surface'); G.S.zap(); if (!G.reflex(m.x, m.z)) G.hurtPurr(dmg, m.x, m.z); } // a green beam, dead straight
    else { if (k === 'h5') { for (let i = 0; i < n; i++) one((i / (n - 1) - 0.5) * sprd); b.burst = 1; } else one(rand(-sprd, sprd)); C.glow(m.x, m.y, m.z, 0xffc070, 0.55, 'surface'); G.S.one('crack', 0.07, n > 1 && k !== 'h5' ? 0.4 : 0.9, s1 ? 1 : 0.7); }
    b.cd.gun = --b.burst > 0 ? gap : rest * rand(0.8, 1.3);
  }
  marks(I) { if (this.guns && !this.G.R.cinematic && this.G.mode === 'play') for (const b of this.foes) if (b.show && !b.dead) I.color(I.push(b.x, 0.06, b.z, 0, b.r * 1.7), 0x58c832, 0.6); } // (a ring under each, as under every rat)
  addTargets(x, z, r, out) { if (this.on && !this.calm) for (const b of this.foes) if (b.show && !b.dead && b.n !== 1 && !b.grip && hyp(b.x - x, b.z - z) < r + b.radius) out.push(b); }
  hurt(b, dmg) {
    const G = this.G; if (b.dead) return; b.hp -= dmg; b.hitT = 0.1; if (b.hp > 0) return G.S.hit();
    b.dead = true; b.state = 'dying'; b.t = 0; G.st.kills++; G.S.roar(); G.shake(0.25); G.combat.burst(b.x, 1, b.z, GREEN, 26, 'surface', 6);
  }

  // ------------------------------------------------------------ Bom
  // how he hangs (POSE), where, turned (yaw, forwards, sideways), which point of him is there, how much he struggles
  bom(k, x, y, z, yaw, rx = 0, rz = 0, up = 0, kick = 1) {
    const G = this.G, f = (this.who ||= G.evs.list[BOMH].fam[0]), t = G.time * 7, w = kick * 0.3;
    BODY.value.forEach((v, i) => v.fromArray(POSE[k][i])); const [a, b, c, d] = BODY.value; a.x += w * sin(t); a.z += w * cos(t); c.x -= w * sin(t * 1.1); c.z += w * cos(t * 1.1 + 1); b.x += w * 0.4 * sin(t * 0.8); d.x += w * 0.4 * cos(t * 0.9); b.w += w * sin(t * 0.4);
    _q.setFromEuler(_e.set(rx, yaw, rz, 'YXZ')); _s.set(0, up * f[4], 0).applyQuaternion(_q); this.M.compose(_v.set(x, y, z).sub(_s), _q, _s.setScalar(f[4])); G.end.cast[0] = [f, x, y, z, yaw, 901, 0, 0, this.M];
  }
  at(x, y, z) { return new Vector3(x, y, z).applyMatrix4(this.M).toArray(); } // a point of his body, in the street

  // ------------------------------------------------------------ drawing it all
  render(dt) {
    const G = this.G, R = G.R, cam = R.camera, film = R.cinematic, up = G.st.layer === 'surface', L = R.lampLights;
    for (const b of this.foes) {
      const m = b.m, r = m.root, d = cam.position.distanceTo(r.position), fine = film && !(R.small && d > 13), lay = R.small ? (fine ? 4 : 2) : [4, 7, 11][R.q], sh = R.q > 1 ? 2 : fine ? 1 : 0; if (b.sh !== sh) { b.sh = sh; r.traverse((o) => { o.castShadow = (o.userData.cs ??= o.castShadow) && (sh > 1 || (sh > 0 && o === m.body)); }); } // (shadows: all on High; else in the pictures, of their bodies)
      r.visible = b.show && up; if (!r.visible) { m.st.fresh = 1; continue; }
      const y = b.y - (b.dead ? max(0, b.t - 1.2) * 1.3 : 0); r.position.set(b.x, y, b.z); m.fur.u.uRimK.value = 0.12 + 0.1 * R.winBoost; m.fur.u.uFill.value = 0.1 * R.winBoost;
      if (m.ready) coatLayers(m, lay, d); poseRoyal(G, b, dt, y); r.updateMatrixWorld();
      if (b.grip) grab(b, ...b.grip()); else if (b.gun && b.gun.visible && !b.dead) hold(b);
    }
    if (up && this.lamps) this.lamps.forEach(([x, y, z, c, k], i) => { L[i].position.set(x, y, z); L[i].color.setHex(c); L[i].intensity = k; });
    const V = this.van; if (!V) return; const q = V.root.position, o = this.open, on = V.root.visible && up;
    if (__XMAS__ && on) ploughSound(G.S, q.distanceTo(cam.position), this.go && 0.6, this.go * 1.5);
    if (on && this.go) { const v = (this.go += dt * 4.5), d = v * dt; q.x += d; for (const [w, s] of V.rolls) w.rotation.x += (d / 0.58) * s; for (let i = 0; i < 4; i++) G.combat.parts.push({ x: q.x + rand(-3.6, 3), y: 0.1, z: q.z + (random() < 0.5 ? 1.35 : -1.35), vx: rand(-4, -1), vy: rand(1, 2.8), vz: rand(-1.5, 1.5), t: 0.6, T: 0.6, c: 0xd8e4f4, s: rand(0.015, 0.06), layer: 'surface' }); if (q.x > 96) V.root.visible = false; }
    // the green light in its hold while the doors are open, and its lamps
    this.halo.forEach((h, i) => { const k = i ? 0.6 : 0.5 * o; h.visible = on && k > 0.01; h.position.set(q.x + (i ? 4.1 : -4), i ? 1.4 : 2, q.z + [0, 0.86, -0.86][i]); h.scale.setScalar(i ? 1.1 : 4.2); h.quaternion.copy(cam.quaternion); h.material.color.setHex(i ? 0xe6ffd8 : 0x4cff2c).multiplyScalar(k); });
    if (on && o > 0.02 && !this.lamps) { L[1].position.set(q.x - 4.6, 2.2, q.z); L[1].color.setHex(GREEN); L[1].intensity = 170 * o; }
  }
}
