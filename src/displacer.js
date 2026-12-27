// (v58, 23 December, the owner's rules; in place of the Snap Traps) The Rat Displacer: a flying robot with a black hole inside. Where
// Purr sets it down it patrols 10 by 10 metres until it is destroyed. Rats that come within 2 m of it are pulled into the hole, one at
// a time at levels 1 and 2 and one more with each level from the third (the Royals and their children are too big: they get
// bumped). It has 50 health, 100 at level 5: rats throw bolts at it from a distance, Spitters spit at it, Bloaters, shock rings and
// cars hurt it too. As many as the level can be out at once, and a new level counts at once for those already out there.
import { BoxGeometry, ShaderMaterial, NormalBlending } from 'three';
import { TUNE, DISP } from './config.js';
import { RAILS } from './scenery.js';
import { GB, bare } from './geo.js';
import { T, U, hdr, glowMat } from './gfx.js';
import { inkMat, AM } from './guns.js';
import { SHARED } from './models.js';
import { Inst } from './render.js';
import { angDiff, clamp, damp, dist2, hyp, keep, rand } from './util.js';

const P = Math.PI, TI = 0xc6ccd2, GR = 0x2b3037, DK = 0x15181c, M = { m: T.metal }, PL = { m: T.plastic };
const R = 0.29; // its radius in metres

// The body, the lights, one of the two brushes that whirl in front.
function parts() {
  const g = new GB(), w = new GB(), b = new GB();
  g.lathe([[0.001, 0.03], [0.25, 0.038], [0.283, 0.062], [0.29, 0.1], [0.283, 0.134], [0.25, 0.158], [0.2, 0.166], [0.001, 0.16]], TI, M, 48)
    .torus(0.196, 0.011, GR, { y: 0.166, rx: P / 2, ...M }, 8, 48).cyl(0.19, 0.19, 0.01, DK, { y: 0.162, ...PL }, 40)
    .torus(0.293, 0.026, GR, { y: 0.092, rx: P / 2, rz: 0.35, ...PL }, 8, 30, P - 0.7) // (the bumper: the front half)
    .rbox(0.1, 0.05, 0.05, 0.014, GR, { y: 0.1, z: -0.272, ...M }, 2).rbox(0.11, 0.022, 0.05, 0.008, GR, { y: 0.166, z: -0.232, ...PL });
  for (const x of [-1, 1]) g.cyl(0.034, 0.04, 0.03, GR, { x: x * 0.17, y: 0.03, z: 0.2, ...PL }, 14).cone(0.036, 0.062, TI, { x: x * 0.105, y: 0.176, z: 0.2, rz: -x * 0.2, ...M }, 4); // (it has ears, too)
  w.torus(0.293, 0.007, 0xffffff, { y: 0.128, rx: P / 2, rz: 0.5 }, 5, 26, P - 1).torus(0.21, 0.008, 0xffffff, { y: 0.026, rx: P / 2 }, 5, 36).box(0.05, 0.012, 0.008, 0xffffff, { x: -0.1, y: 0.1, z: -0.272 }).box(0.05, 0.012, 0.008, 0xffffff, { x: 0.1, y: 0.1, z: -0.272 });
  for (let i = 0; i < 3; i++) for (const s of [-1, 0, 1]) { const a = i * 2.0944 + s * 0.16; b.rbox(0.008, 0.006, 0.115, 0.002, s ? DK : 0xff8a30, { x: Math.sin(a) * 0.062, y: -s * s * 0.004, z: Math.cos(a) * 0.062, ry: a, rx: 0.16, ...PL }); }
  return [g.build(), w.build(), b.build()];
}
// The corners of the square it patrols, as light on the ground.
const corners = () => { const g = new GB(), H = DISP.half; for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(0.7, 0.01, 0.05, 0xffffff, { x: x * (H - 0.325), z: z * H }).box(0.05, 0.01, 0.7, 0xffffff, { x: x * H, z: z * (H - 0.325) }); return g.build(); };
const VS = 'varying vec2 vP; varying float vK; void main() { vP = position.xz; vK = instanceMatrix[1].y; vec4 p = instanceMatrix * vec4(position.x, 0.0, position.z, 1.0); gl_Position = projectionMatrix * viewMatrix * modelMatrix * p; }';
// The black hole under its glass: a glowing disc that winds inward, a bright ring round nothing at all, and a few stars.
const holeMat = () => new ShaderMaterial({ uniforms: { uT: U.time }, vertexShader: VS,
  fragmentShader: `varying vec2 vP; varying float vK; uniform float uT;
void main() {
  float r = length(vP), a = atan(vP.y, vP.x + 1e-5), d = smoothstep(0.3, 0.4, r) * (1.0 - smoothstep(0.5, 0.92, r));
  float s = 0.5 + 0.5 * sin(a * 2.0 + 7.0 / (r + 0.2) - uT * 9.0), n = 0.5 + 0.5 * sin(a * 5.0 + 15.0 / (r + 0.35) - uT * 14.0);
  vec3 c = mix(vec3(1.1, 0.12, 0.01), vec3(2.6, 1.1, 0.3), s * s * (0.5 + 0.5 * n)) * d * (0.3 + 0.9 * s);
  float k = (r - 0.34) * 30.0;
  c += vec3(2.0, 1.3, 0.7) * exp(-k * k);
  vec2 q = vP * 9.0, i = floor(q), f = fract(q) - 0.5;
  float h = fract(sin(dot(i, vec2(12.99, 78.23))) * 43758.5);
  c += vec3(1.0, 1.1, 1.4) * step(0.72, h) * (1.0 - smoothstep(0.0, 0.16, length(f + (h - 0.86) * 1.6))) * smoothstep(0.55, 0.8, r) * (0.7 + 0.6 * sin(uT * 5.0 + h * 90.0));
  gl_FragColor = vec4(c + 0.004, 1.0);
}` });
// What it pulls in, on the ground: thin spiral arms that run into it (vK: how strong they show).
const swirlMat = () => new ShaderMaterial({ transparent: true, depthWrite: false, blending: NormalBlending, uniforms: { uT: U.time }, vertexShader: VS,
  fragmentShader: `varying vec2 vP; varying float vK; uniform float uT;
void main() {
  float r = length(vP), a = atan(vP.y, vP.x + 1e-5), s = 0.5 + 0.5 * sin(a * 3.0 - 5.0 * log(r + 0.05) - uT * 5.0), q = (r - 0.985) * 70.0;
  float k = s * s * s * s * smoothstep(0.12, 0.3, r) * (1.0 - smoothstep(0.55, 1.0, r)) * 0.55 + exp(-q * q) * (0.45 + 0.55 * step(0.35, fract(a * 3.8197 + uT * 0.4)));
  gl_FragColor = vec4(mix(vec3(1.5, 0.28, 0.02), vec3(1.7, 0.75, 0.2), s), min(1.0, k * vK));
}` });

export class Displacers {
  constructor(G, parent) {
    this.G = G; this.list = []; this.bolts = []; this.tmp = []; this.tmp2 = []; this.total = 0; this.tick = 0;
    const [g, w, b] = parts(), disc = () => new GB().cyl(1, 1, 0.001, 0xffffff, {}, 48).build(), I = (geo, mat, n, o) => new Inst(geo, mat, n, parent, o);
    this.body = I(bare(g), SHARED.lit, 7, { shadow: true }); this.lamp = I(w, glowMat(), 7, { colors: true }); this.brush = I(bare(b), SHARED.lit, 14);
    this.hole = I(disc(), holeMat(), 7); this.swirl = I(disc(), swirlMat(), 7); this.area = I(corners(), inkMat(), 7, { colors: true });
    this.bar = I(new BoxGeometry(1, 1, 1), glowMat({ vertexColors: false }), 40, { colors: true }); // (their health and their level)
    this.nut = I(bare(new GB().torus(0.05, 0.022, GR, M, 4, 6).cyl(0.016, 0.016, 0.16, TI, { rx: P / 2, ...M }, 8).build()), SHARED.lit, 60);
  }
  clear() { this.list.length = this.bolts.length = this.total = 0; }
  get lv() { return clamp(this.G.up.perks.snap || 1, 1, 5); }
  live() { return this.list.filter((v) => !v.end); }
  // (free: Zoomies launch one, but only if there is room; else a new one beyond the most there can be takes the oldest one's place)
  add(x, z, layer, yaw, free = false) {
    const G = this.G, on = this.live();
    if (on.length >= this.lv) { if (free) return; on[0].end = 0.001; }
    const v = { x: x + Math.sin(yaw) * 0.7, z: z + Math.cos(yaw) * 0.7, layer, yaw, v: 0, vx: 0, vz: 0, hp: DISP.hp[this.lv - 1], lv: this.lv, n: 0, look: 0, tgt: null, want: yaw, bump: 0, skip: 0, stuck: 0, grip: [], gulp: 0, hitT: 0, end: 0, age: 0, vac: true };
    if (!G.layer(layer).free(v.x, v.z, R)) { v.x = x; v.z = z; G.layer(layer).unstick(v, R); }
    v.hx = v.x; v.hz = v.z;
    this.list.push(v); G.S.displace(0); G.combat.ring(v.x, v.z, DISP.pull, AM, 0.45, layer);
  }
  // any ordinary rat: not the Royals and their children, nests, the relay, drones and nets
  rat(e) { return !e.dead && !e.isBoss && !e.isNest && !e.isGear && !e.tower && !(e.emergeT > 0); }
  near(v, r) { return this.G.enemiesNear(v.x, v.z, r, v.layer, this.tmp); }
  hurt(v, dmg) {
    if (v.end || v.age < 0.4) return;
    const G = this.G; v.hp -= dmg; v.hitT = 0.18; G.combat.spark(v.x, 0.2, v.z, rand(-1, 1), rand(-1, 1), 0xffc060, 5, v.layer, 3); G.S.hit();
    if (v.hp > 0) return;
    v.end = 0.001; G.S.suck();
    if (v.layer === G.purr.layer || G.heard()) G.toast('RAT DISPLACER DESTROYED', 'bad');
  }
  hurtAt(x, z, r, dmg, layer) { for (const v of this.list) if (v.layer === layer && dist2(v.x, v.z, x, z) < (r + R) * (r + R)) this.hurt(v, dmg); }
  // a car drives over it (evs.js squash, the snow plough)
  run(x, z, fx, fz, hl, hw) { for (const v of this.list) if (v.layer === 'surface') { const a = v.x - x, b = v.z - z; if (Math.abs(a * fx + b * fz) < hl + 0.3 && Math.abs(a * fz - b * fx) < hw + 0.2) this.hurt(v, 1e3); } }

  update(dt) {
    const G = this.G, C = G.combat, p = G.purr, lv = this.lv, far = (this.tick -= dt) <= 0;
    if (far) this.tick = 0.1;
    for (const v of this.list) {
      v.age += dt; v.gulp = Math.max(0, v.gulp - dt * 3.5); v.hitT -= dt;
      if (v.end) { // the hole takes the robot too, and what stands close by gets a shove
        v.end += dt;
        if (v.end < 0.5) continue;
        v.dead = true;
        C.burst(v.x, 0.2, v.z, AM, 18, v.layer, 5); C.ring(v.x, v.z, DISP.r, AM, 0.45, v.layer);
        for (const e of this.near(v, DISP.r)) if (!e.dead && G.sight.see(v.x, v.z, e.x, e.z, v.layer)) G.damageEnemy(e, DISP.dmg, { knock: 6, fx: v.x, fz: v.z, stun: 0.6 });
        continue;
      }
      if (v.lv < lv) { v.lv = lv; v.hp = DISP.hp[lv - 1]; v.gulp = 1; C.ring(v.x, v.z, DISP.pull, 0xffd060, 0.6, v.layer); C.popText(v.x, v.z, `LV ${lv}`, '#ffd060'); }
      v.bump -= dt; v.skip -= dt;
      this.drive(v, dt); this.pull(v);
      if (far) this.pelt(v);
      if (G.st.scrap < TUNE.relay.scrapMax) for (const c of G.items.scrap) if (c.layer === v.layer && c.t > 0.5 && !c.dead) {
        const dx = v.x - c.x, dz = v.z - c.z, d = hyp(dx, dz); if (d > DISP.pull) continue;
        if (d < 0.35) { c.dead = true; G.addScrap(c.v); G.S.scrap(); } else { c.x += (dx / d) * 4 * dt; c.z += (dz / d) * 4 * dt; }
      }
      if (v.layer === p.layer) { const d = dist2(p.x, p.z, v.x, v.z); if (d < 100) G.S.displace(2, 0.7 * (1 - Math.sqrt(d) / 10)); }
    }
    keep(this.list, (v) => !v.dead);
    for (const q of this.bolts) { // the bolts in the air
      q.t += dt;
      if (q.t < q.T) continue;
      q.dead = true;
      const v = q.v; if (!v.end && dist2(v.x, v.z, q.x1, q.z1) < 0.5) this.hurt(v, DISP.bolt * G.D.dmg); else C.spark(q.x1, 0.06, q.z1, 0, 0, 0xc8d0d8, 2, q.layer, 1.6);
    }
    if (this.bolts.length) keep(this.bolts, (q) => !q.dead);
  }
  // On patrol: straight on, and at the edge of its square (or at a wall, or a porch's railing) a turn, as such robots do. After a rat in sight: straight at it,
  // as far as its square goes. Purr and people on foot nudge it aside.
  drive(v, dt) {
    const G = this.G, p = G.purr, L = G.layer(v.layer), H = DISP.half;
    if ((v.look -= dt) <= 0) {
      v.look = 0.2; v.tgt = null; let bd = 1e9;
      for (const e of this.near(v, DISP.reach)) if (this.rat(e) && !e.cl) { const d = dist2(v.x, v.z, e.x, e.z); if (d < bd && G.sight.see(v.x, v.z, e.x, e.z, v.layer)) { bd = d; v.tgt = e; } }
    }
    const e = v.skip <= 0 && v.tgt && !v.tgt.dead ? v.tgt : null, ox = v.x - v.hx, oz = v.z - v.hz;
    if (e) v.want = Math.atan2(e.x - v.x, e.z - v.z);
    else if ((Math.abs(ox) > H - 0.3 && Math.sin(v.want) * ox > 0) || (Math.abs(oz) > H - 0.3 && Math.cos(v.want) * oz > 0)) v.want = Math.atan2(-ox, -oz) + rand(-1.1, 1.1);
    const off = angDiff(v.yaw, v.want); v.yaw += clamp(off, -5 * dt, 5 * dt);
    v.v = damp(v.v, (e ? DISP.speed : 2.2) * Math.max(0, Math.cos(off)), 8, dt);
    let nx = v.x + Math.sin(v.yaw) * v.v * dt, nz = v.z + Math.cos(v.yaw) * v.v * dt;
    const push = (o) => { const dx = nx - o.x, dz = nz - o.z, d = hyp(dx, dz); if (d < 0.6 && d > 0.01) { nx += (dx / d) * (0.6 - d); nz += (dz / d) * (0.6 - d); } };
    if (p.layer === v.layer && p.pounceT <= 0) push(p);
    if (v.layer === 'surface') for (const w of G.evs.walkers) push(w);
    nx = clamp(nx, v.hx - H, v.hx + H); nz = clamp(nz, v.hz - H, v.hz + H);
    const x0 = v.x, z0 = v.z;
    let hit = L.move(v, nx - v.x, nz - v.z, R); const o = v.layer === 'surface' && G.evs.hit(v.x, v.z, R, RAILS); if (o) { hit = true; v.x += o[0] * o[2]; v.z += o[1] * o[2]; }
    v.vx = (v.x - x0) / dt; v.vz = (v.z - z0) / dt;
    if (hit && !e) v.want = v.yaw + rand(1.7, 4.6);
    v.stuck = hit && e && hyp(v.vx, v.vz) < 0.8 ? v.stuck + dt : 0; // (a corner in the way: it looks elsewhere for a moment)
    if (v.stuck > 0.5) { v.stuck = 0; v.skip = rand(0.8, 1.6); v.want = v.yaw + rand(1.7, 4.6); }
  }
  // The nearest rat within 2 m goes in, and the next one once it is gone: v.grip holds until when each of its grips is busy. One on a wall
  // comes off it first.
  pull(v) {
    const G = this.G, near = this.tmp2; near.length = 0;
    for (const q of this.near(v, DISP.pull + 0.6)) {
      const d = hyp(v.x - q.x, v.z - q.z);
      if (this.rat(q)) { if (d < DISP.pull && G.sight.see(v.x, v.z, q.x, q.z, v.layer)) { q.dd = d; near.push(q); } }
      else if (q.isBoss && !q.dead && v.bump <= 0 && d < 0.55 + (q.radius || 0.25)) { v.bump = 0.9; G.damageEnemy(q, DISP.bump[v.lv - 1], {}); G.S.bonk(); this.hurt(v, 25); }
    }
    keep(v.grip, (t) => t > G.time);
    near.sort((a, b) => a.dd - b.dd);
    for (const q of near) {
      if (v.grip.length >= DISP.grip[v.lv - 1]) return;
      if (q.cl) { G.rats.knockOff(q); continue; }
      if ((q.airY || 0) > 0) continue;
      const T = 0.5 + 0.28 * q.dd; v.grip.push(G.time + T); v.n++; v.gulp = 1; q.hole = T;
      G.damageEnemy(q, 1e5, { cause: v }); G.S.displace(1);
      if (++this.total === 3) G.story.talk('vac', { soon: 1 });
    }
  }
  // Rats that see it from further off stand up and throw a bolt at it; Spitters spit. Some of them back away then.
  pelt(v) {
    const G = this.G, now = G.time;
    for (const q of this.near(v, DISP.reach + 1.5)) {
      if (!this.rat(q) || q.carry || q.cl || q.cling > 0 || q.stunT > 0 || q.deployed || q.followT > 0 || q.freezeT > 0) continue;
      const dx = v.x - q.x, dz = v.z - q.z, d = hyp(dx, dz), spit = q.type === 'spitter';
      if (d < 0.8 || (!spit && d > DISP.reach)) continue;
      if (q.hurl === undefined) q.hurl = now + rand(0.2, 1.6);
      if (now < q.hurl || (spit && q.spitCd > 0)) continue;
      if (!G.sight.see(q.x, q.z, v.x, v.z, v.layer)) { q.hurl = now + 0.5; continue; }
      const T = spit ? 0.8 : 0.3 + d * 0.05, x1 = v.x + v.vx * T, z1 = v.z + v.vz * T; q.yaw = Math.atan2(dx, dz); q.vx = q.vz = 0; q.freezeT = 0.25;
      if (spit) { q.spitCd = 2.5; q.bite = 0.2; q.hurl = now + 2.5; G.combat.acid(q.x, q.z, x1, z1, v.layer, q.dmg, null, T, {}); continue; }
      q.hurl = now + rand(1.8, 3.4);
      if (this.bolts.length < 58) this.bolts.push({ x0: q.x, z0: q.z, x1, z1, t: 0, T, v, layer: v.layer, s: rand(0, 9), h: 0.5 + d * 0.12 });
      if (d < 4.5 && Math.random() < 0.6) { q.scatT = rand(0.35, 0.8); q.sx = -dx / d; q.sz = -dz / d; }
    }
  }

  render(layer, t, ry) {
    const { body, lamp, brush, hole, swirl, area, bar, nut } = this, all = [body, lamp, brush, hole, swirl, area, bar, nut], rx = Math.cos(ry), rz = -Math.sin(ry);
    for (const I of all) I.begin();
    for (const v of this.list) if (v.layer === layer) {
      const k = v.end ? clamp(v.end / 0.5, 0, 1) : 0, gu = Math.sin(v.gulp * P), s = (0.95 + 0.05 * v.lv) * Math.min(1, 0.3 + v.age * 3) * (1 - k * k) * (1 + 0.14 * gu), yaw = v.yaw + k * k * 14, full = DISP.hp[v.lv - 1], low = v.hp < full * 0.35;
      if (s < 0.02) continue;
      const wet = layer === 'sewer' && this.G.sew.inCanal(v.x, v.z), g = wet ? -0.24 : 0, sh = v.hitT > 0 ? 0.03 * Math.sin(t * 90) : 0, x = v.x + sh, z = v.z - sh, y = g + 0.04 + 0.014 * Math.sin(t * 6 + v.hx) + k * 0.25, sy = s * (1 - 0.1 * gu), sn = Math.sin(yaw), cs = Math.cos(yaw);
      body.push(x, y, z, yaw, s, 0, 0, s, sy, s);
      lamp.color(lamp.push(x, y, z, yaw, s, 0, 0, s, sy, s), low ? 0xff2010 : AM, v.hitT > 0 ? 4 : low && Math.sin(t * 16) < 0 ? 0.3 : 1.9 + 2.5 * v.gulp);
      hole.push(x, y + 0.169 * sy, z, yaw, 1, 0, 0, 0.186 * s, 1, 0.186 * s);
      for (const b of [-1, 1]) { const bx = b * 0.17 * s, bz = 0.2 * s; brush.push(x + bx * cs + bz * sn, y + 0.018 * s, z - bx * sn + bz * cs, -b * t * 17, s); }
      swirl.push(x, g + 0.055, z, 0, 1, 0, 0, DISP.pull * (1 - k), (v.tgt ? 0.75 : 0.4) + 0.4 * v.gulp, DISP.pull * (1 - k));
      if (!k) area.color(area.push(v.hx, g + 0.05, v.hz), AM, 0.55);
      for (let i = 0; i < v.lv && !k; i++) { const bx = (i - (v.lv - 1) / 2) * 0.021 * s, bz = -0.232 * s; bar.color(bar.push(x + bx * cs + bz * sn, y + 0.179 * sy, z - bx * sn + bz * cs, yaw, 1, 0, 0, 0.013, 0.006, 0.03), 0xffd060, 2.2); }
      if (v.hp < full && !k) { const W = 0.62, f = clamp(v.hp / full, 0.02, 1), o = (f - 1) * W * 0.5; bar.color(bar.push(x, 0.72, z, ry, 1, 0, 0, W + 0.05, 0.12, 0.01), 0x0a1018, 1); bar.color(bar.push(x + rx * o, 0.722, z + rz * o, ry, 1, 0, 0, W * f, 0.075, 0.03), low ? 0xff2a18 : AM, 1.7); }
    }
    for (const q of this.bolts) if (q.layer === layer) { const k = q.t / q.T; nut.push(q.x0 + (q.x1 - q.x0) * k, 0.35 - 0.2 * k + Math.sin(k * P) * q.h, q.z0 + (q.z1 - q.z0) * k, q.s + t * 14, 1.1, t * 11 + q.s); }
    for (const I of all) I.end();
  }
}
