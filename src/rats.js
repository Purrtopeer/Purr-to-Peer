import { ROYAL_ARCH } from './world.js';
// The Gnawers: spawning, flow-field steering, per-type behaviour and instanced rendering.
import { DISP, RAT_TYPES, NIGHT_MIX, TUNE, PAL, NIGHT5, LAIRS } from './config.js';
import { SpatialHash, dist, dist2, rand, pick, weightedPick, angDiff, clamp, hyp, keep } from './util.js';
import { ratGeometry, ratGlowGeometry, ratGearGeometry, ratMaterial, jammerDishGeometry, nodeLootGeometry, glowMat, SHARED, unitDisc, fxMat } from './models.js';
import { markTexture, sharedRingTexture, hdr } from './gfx.js';
import { bare } from './geo.js';
import { Inst } from './render.js';
import { Frustum, Matrix4, Sphere } from 'three';

const _fr = new Frustum(), _pm = new Matrix4(), _sp = new Sphere();
const TYPES =['nibbler', 'snatcher', 'gnaw', 'chewer', 'spitter', 'jammer', 'bloater', 'guard'];
const SIDES = [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]];
const MARK = { nibbler: 0xff3355, snatcher: 0xff5a2a, gnaw: 0xff3355, chewer: 0xff6a3a, spitter: 0x4dff8a, jammer: 0xb06bff, bloater: 0x9dff4d, guard: 0xc8ccd2 };
const HIT_COL = { nibbler: 0x9a8c80, snatcher: 0xff3366, gnaw: 0x7a6c64, chewer: 0xb08a70, spitter: 0x7cdb6a, jammer: 0x9b51e0, bloater: 0x00ff88, guard: 0xa2a9b1 };

export class Rats {
  constructor(G) {
    this.G = G;
    this.list = []; this.corpses = [];
    this.hash = { surface: new SpatialHash(3), sewer: new SpatialHash(3) };
    this.inst = {}; this.lite = {};
    const ratMat = ratMaterial();
    const eyeMat = glowMat({ color: hdr(0xffffff, 2.6) });
    this.glow = {}; this.gear = {};
    // full sculpts only where they can show (computers and tablets, near the camera); phones draw the light ones
    this.full = !G.R.small;
    for (const t of TYPES) {
      const cap = t === 'guard' ? 40 : 220;
      if (this.full) this.inst[t] = new Inst(ratGeometry(t), ratMat, cap, G.R.ents, { shadow: true, colors: true });
      this.lite[t] = new Inst(ratGeometry(t, true), ratMat, cap, G.R.ents, { shadow: true, colors: true });
      const gg = ratGearGeometry(t);
      if (gg) this.gear[t] = new Inst(bare(gg), SHARED.lit, cap, G.R.ents, { shadow: true });
      this.glow[t] = new Inst(ratGlowGeometry(t), eyeMat, cap, G.R.ents);
    }
    this.dish = new Inst(jammerDishGeometry(), SHARED.prop, 30, G.R.ents);
    this.loot = new Inst(bare(nodeLootGeometry()), SHARED.lit, 40, G.R.ents, { shadow: true }); // nodes carried off or dropped (v51)
    this.aura = new Inst(unitDisc(), fxMat({ color: 0xff7a3c, opacity: 1, map: sharedRingTexture() }), 90, G.R.ents);
    // additive "danger" discs under every rat keep the swarm readable on dark asphalt at night
    this.mark = new Inst(unitDisc(), fxMat({ opacity: 1, map: markTexture() }), 420, G.R.ents, { colors: true });
    this.tmp = [];
    this.fv = { x: 0, z: 0, d: 0 }; this.fv2 = { x: 0, z: 0, d: 0 };
    this.reset();
  }

  reset() {
    this.list.length = 0; this.corpses.length = 0;
    this.spawnT = 0; this.dayT = 4; this.jamT = 5; this.raidT = TUNE.raid.first; this.safe = null; this.lootDirty = true; this.fields = {}; this.lures = []; this.nextId = 1; this.incT = 0;
  }

  // ------------------------------------------------------------ flow fields (shared by all rats)
  // Each field is checked once per frame (the first rat to ask builds its stamp; the rest reuse the answer), so a
  // swarm doesn't make new strings for every rat in every frame.
  field(layerName, key) {
    const G = this.G, F = this.fields[layerName] || (this.fields[layerName] = {});
    let f = F[key];
    if (f && f.seen === G.time) return f.d;
    const L = G.layer(layerName);
    let stamp;
    if (key === 'purr') stamp = G.purr.layer === layerName ? `${L.version}:${Math.round(G.purr.x)}:${Math.round(G.purr.z)}` : 'none';
    else if (key === 'relay') stamp = `${L.version}:${G.relays.map((r) => (r.alive ? 1 : 0)).join('')}`;
    else if (key === 'folk') stamp = f && G.time - f.t < 0.3 ? f.st : `${L.version}:${G.time}`;
    else if (key === 'loot') { if (this.lootDirty) { this.lootGen = (this.lootGen || 0) + 1; this.lootDirty = false; } stamp = `${L.version}:${this.lootGen || 0}`; }
    else stamp = `${L.version}`;
    if (key === 'purr' && f && G.time - f.t < 0.3) stamp = f.st;
    // (v58) up in the streets the ways go round the rings of the sounding nodes (hum.js); a Jammer walks through them
    const jam = key.startsWith('jam_'), st = stamp;
    if (layerName === 'surface' && !jam) stamp += `|${G.hum.v}`;
    if (f && f.stamp === stamp) { f.seen = G.time; return f.d; }
    let src = [];
    if (key === 'purr') src = G.purr.layer === layerName ? [G.purr] : [];
    else if (key === 'relay') src = G.relays.filter((r) => r.alive && !r.h.hum);
    else if (jam || key.startsWith('raid_')) { const h = G.houses[+key.slice(jam ? 4 : 5)]; src = [{ x: h.sx, z: h.sz }]; }
    else if (key === 'folk') src = G.evs.walkers.filter((w) => G.evs.open(w));
    else if (key === 'loot') src = G.lootTargets();
    else if (key === 'grate') src = G.grates;
    else if (key === 'ladder') src = G.ladders;
    else if (key === 'arch_king' || key === 'arch_queen') src = [ROYAL_ARCH[key.slice(5)]]; // a Royal's way home
    else if (key === 'tower') src = [G.tower];
    else if (key.startsWith('lair_')) { const q = LAIRS[key.slice(5)]; src = [{ x: q[0], z: q[1] }]; } // (v51) a Royal's lair below
    f = { stamp, st, d: L.field(src, layerName === 'surface' && !jam && G.hum.avoid()), t: G.time, seen: G.time };
    F[key] = f;
    return f.d;
  }

  // ------------------------------------------------------------ spawning
  spawn(type, x, z, layer, o = {}) {
    const T = RAT_TYPES[type];
    const surfaceDay = layer === 'surface' && (this.G.st.phase === 'day' || this.G.st.phase === 'dawn');
    const D = this.G.D, might = 1 + TUNE.loot.rat * this.G.might, hpMul = (o.hpMul || 1) * (1 + 0.05 * (this.G.st.cycle - 1)) * D.hp * might; // (v62: stronger with all they have stolen)
    const r = {
      id: this.nextId++, type, T, x, z, vx: 0, vz: 0, yaw: rand(0, 6.28), layer,
      hp: T.hp * hpMul, maxHp: T.hp * hpMul, scale: T.scale, speed: T.speed * rand(0.88, 1.12) * D.speed, dmg: T.dmg * might * TUNE.ratDmg,
      state: 'move', t: rand(0, 3), emergeT: o.emerge ? 0.6 : 0, think: rand(0, 0.4), atkCd: rand(0.3, 1), stunT: 0, glueT: 0, hitT: 0,
      carry: null, buffed: false, post: !!o.post, weak: surfaceDay, goal: null, tgt: null, deployed: false, fuse: 0, lunge: 0, lungeCd: rand(1, 3), spitCd: rand(1, 2.5),
      followT: 0, home: o.home || null, bite: 0, eatT: 0, plan: null, r: 0.13 * T.scale, stuck: 0, score: 0, swarmT: 0,
      // a gait of its own: weave, dash-and-pause rhythm, size and fur tint
      wf: rand(1.6, 3.2), wa: rand(0.12, 0.32), ph: rand(0, 6.28), gait: 1, gaitT: rand(0.2, 1), calm: false, rear: 0, groom: 0,
      freezeT: 0, scatT: 0, sx: 0, sz: 0, backT: 0, hurt: false, windT: 0, lungeT: 0, hopT: 0, lx: 0, lz: 0, lsp: 8, bit: false,
      sideT: 0, sdx: 0, sdz: 0, dodgeCd: 0, coverRel: null, slotT: 0, slot: (this.nextId * 2.39996) % 6.2832, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: rand(0.8, 1.6), hx: 0, hz: 0, cover: null,
      cling: 0, ca: 0, cbite: 0, ramCd: rand(1.5, 3), ramW: 0, ramT: 0, rdx: 0, rdz: 0, pulseCd: rand(1, 2.5), // v21 attacks
      balkT: 0, shyT: 0, huntT: 0, raid: null, inHum: false, scr: 0, pwT: 0, jw: 0, px: 0, pz: 0, jt: null, // v58: at the edge of a node's sound, scratching at a door, nosing about, a Jammer's node
      sv: rand(0.92, 1.08), tr: rand(0.9, 1.08), tg: rand(0.9, 1.04), tb: rand(0.88, 1.02),
    };
    this.list.push(r);
    if (o.emerge) { if (o.dirt) this.G.combat.burst(x, 0.15, z, 0x6b5a45, 6, layer, 2.5); else this.G.combat.splash(x, z, layer); }
    return r;
  }
  // Grates (fewer where the Royals' nest below is gone, or where the zone has no rat nest) and live rat nests.
  spawnPoint() {
    const G = this.G, p = G.purr, N = TUNE.nest;
    if (Math.random() < 0.1) return { x: 82 + rand(-3, 3), z: Math.random() < 0.5 ? -63 : 63, emerge: false };
    const pts = G.grates.map((g, i) => {
      let k = i < 6 && G.nests.liveIn(i) ? 1 : N.calm;
      if (i < 6 && !G.royals.nestAlive(i < 3 ? 'north' : 'south')) k *= 0.35;
      if (p.layer === 'surface' && dist(p.x, p.z, g.x, g.z) < 7) k *= 0.2;
      return { k, x: g.x + rand(-0.4, 0.4), z: g.z, dirt: false };
    });
    for (const n of G.nests.live()) {
      const a = rand(0, 6.283);
      pts.push({ k: N.spawnW * (p.layer === 'surface' && dist(p.x, p.z, n.x, n.z) < 8 ? 0.3 : 1), x: n.x + Math.sin(a) * 1.2, z: n.z + Math.cos(a) * 1.2, dirt: true });
    }
    let q = Math.random() * pts.reduce((a, b) => a + b.k, 0), idx = 0;
    for (; idx < pts.length - 1; idx++) { q -= pts[idx].k; if (q <= 0) break; }
    const s = pts[idx];
    return { x: s.x, z: s.z, emerge: true, dirt: s.dirt };
  }
  spawnWave(type) {
    const sp = this.spawnPoint(), n0 = this.list.length;
    if (type === 'gnaw') {
      const n = 4 + ((Math.random() * 3) | 0);
      for (let i = 0; i < n; i++) this.spawn('gnaw', sp.x + rand(-0.8, 0.8), sp.z + rand(-0.6, 0.6), 'surface', { emerge: sp.emerge, dirt: sp.dirt });
    } else this.spawn(type, sp.x, sp.z, 'surface', { emerge: sp.emerge, dirt: sp.dirt });
    // (v51, 21 Dec) night 5 with Purr below: most of the new ones head straight down after him too
    if (this.G.purr.layer === 'sewer' && this.G.royals.n5()) {
      let room = NIGHT5.max - this.countLayer('sewer');
      for (let i = n0; i < this.list.length && room > 0; i++) {
        const r = this.list[i];
        if (Math.random() > NIGHT5.follow) continue;
        r.followT = rand(2, 6); r.followTo = 'sewer'; r.followIdx = this.G.grates.indexOf(this.nearestGrate(r)); room--;
      }
    }
  }
  // (v76, the owner) how many more there may be in the streets now, whatever brings them up (the guards of the rats' relay come on top)
  get cap() { return this.G.st.endless ? TUNE.caps.endless[this.full ? 0 : 1] : this.full ? this.G.D.most : this.G.D.top; }
  get room() { let n = this.cap; for (const r of this.list) if (!r.dead && r.layer === 'surface' && !r.post) n--; return n; }
  // how many come in a group that attacks a node tonight
  get raidSize() { return Math.round(TUNE.raid.size[Math.min(this.G.st.cycle, 5) - 1] * this.G.D.count); }
  spawnLogic(dt) {
    const G = this.G, s = G.st, n = this.cap - this.room;
    if (s.phase === 'day') {
      this.dayT -= dt;
      if (this.dayT <= 0 && n < TUNE.caps.surfaceDay * G.D.count * (s.cycle > 1 ? 1 : 0.6)) { this.dayT = rand(2, 3.6) / Math.min(2, 0.8 + s.cycle * 0.25) / G.D.count; this.spawnWave(Math.random() < 0.55 ? 'nibbler' : 'snatcher'); }
    } else if (s.phase === 'sunset') {
      this.dayT -= dt;
      if (this.dayT <= 0 && n < 30 * G.D.count) { this.dayT = 1.1; this.spawnWave(Math.random() < 0.5 ? 'nibbler' : 'snatcher'); }
    } else if (s.phase === 'night' || (s.phase === 'finale' && s.endless)) {
      const c = s.cycle;
      const NT = TUNE.nightRats, ci = Math.min(c, 5) - 1;
      let target = s.phase === 'finale' ? 16 : NT.base[ci] + (s.phaseT / G.len.night) * NT.ramp[ci];
      if (s.endless) target = 70 + s.phaseT * 0.45;
      const nests = (G.royals.nestAlive('north') ? 1 : 0.7) * (G.royals.nestAlive('south') ? 1 : 0.7);
      // rainy nights and blizzards bring more of them, sooner; the last night as many as there can be. Room is left for a group that attacks a node
      const rain = (s.hunt || s.rainy) && !s.endless ? TUNE.rain : null, last = rain && ci > 3;
      target = Math.min(this.cap - this.raidSize, target * nests * (1 + 0.03 * s.royalFeed) * (1 - G.nests.cut()) * (last ? G.D.top / (NT.base[4] + NT.ramp[4]) : G.D.count * (rain ? rain.rats : 1)));
      if (n < target) {
        this.spawnT -= dt * (s.phase === 'finale' ? 0.5 : 1.0 + 0.5 * c) * (rain ? rain.rate : 1);
        let guard = 0;
        while (this.spawnT <= 0 && guard++ < 6) { this.spawnT += 1; const n0 = this.list.length; const x = last && Math.random() < rain.last; this.spawnWave(x ? pick(rain.kinds) : weightedPick(NIGHT_MIX[ci])); if (x || Math.random() < NT.hunt) for (let i = n0; i < this.list.length; i++) this.list[i].huntT = rand(...NT.for); }
      }
      if (s.phase === 'night') { this.jamLogic(dt); this.raidLogic(dt); }
    }
  }
  // (v58) the Jammers come on top of the night's rats, one by one, from the first night on: TUNE.jam.base at once and one
  // more for every `per` nodes at 80% or more, but never so many that they alone could silence the town
  jamLogic(dt) {
    const G = this.G, J = TUNE.jam, up = G.relays.filter((r) => r.alive), on = up.filter((r) => r.hp >= TUNE.hum.hp).length;
    if (!on || (this.jamT -= dt) > 0 || this.room < 1) return;
    this.jamT = rand(J.every[0], J.every[1]);
    let n = 0;
    for (const r of this.list) if (!r.dead && r.type === 'jammer') n++;
    if (n < Math.min(Math.round((J.base + Math.floor(on / J.per)) * G.D.count), up.length - TUNE.relay.quietMin - TUNE.raid.jam[Math.min(G.st.cycle, 5) - 1])) this.spawnWave('jammer'); // (v62: some are left for the groups)
  }
  // (v62, the owner) Attacks on the nodes: a group comes up together, goes for one node, and brings at least one Jammer to silence it; the
  // others wait at the edge of its sound until it does. Half of them go for the node nearest to Purr, the others for any.
  raidLogic(dt) {
    const G = this.G, Q = TUNE.raid, c = Math.min(G.st.cycle, 5) - 1, p = G.purr, top = p.layer === 'surface', up = G.relays.filter((r) => r.alive && r.popT >= 0);
    if ((this.raidT -= dt) > 0) return;
    let jam = 0; for (const r of this.list) if (!r.dead && r.layer === 'surface' && r.type === 'jammer') jam++;
    const J = Math.min(Q.jam[c], Math.max(1, up.length - TUNE.relay.quietMin) - jam), size = this.raidSize;
    if (!up.length || J < 1 || this.room < size) { this.raidT = 1; return; }
    this.raidT = Q.every[c] * rand(0.8, 1.2);
    const free = up.filter((r) => !this.list.some((q) => !q.dead && (q.jt === r || (q.raid && q.raid.rel === r)))), L = free.length ? free : up, far = (a, b) => dist2(a.x, a.z, b.x, b.z);
    const rel = top && Math.random() < 0.5 ? L.reduce((a, b) => (far(b, p) < far(a, p) ? b : a)) : pick(L);
    const holes = [...G.grates, ...G.nests.live()], ok = holes.filter((h) => (!top || far(h, p) > 80) && far(h, rel) > 50), h = (ok.length ? ok : holes).reduce((a, b) => (far(b, rel) < far(a, rel) ? b : a));
    const R = { rel, jam: [] }, kinds = ['gnaw', 'nibbler', 'snatcher', 'chewer', c ? 'spitter' : 'gnaw', 'gnaw', 'nibbler', c > 2 ? 'bloater' : 'gnaw', 'chewer', 'gnaw', 'snatcher'];
    for (let i = 0; i < size; i++) {
      const j = i < J, r = this.spawn(j ? 'jammer' : kinds[(i - J) % kinds.length], h.x + rand(-1, 1), h.z + rand(-0.8, 0.8), 'surface', { emerge: true, dirt: !!h.isNest });
      if (!j || !i) r.raid = R; if (j && !i) { r.jt = rel; R.jam.push(r); } // (v63: a group's other Jammers silence the nodes next to it)
    }
  }
  // the node a Jammer goes for: a near one that is sounding, with no other Jammer on it
  jamPick(r) {
    let best = null, bd = 1e9;
    for (const rel of this.G.relays) {
      if (!rel.alive || rel.popT < 0) continue;
      let d = dist(r.x, r.z, rel.x, rel.z) + (rel.hp < TUNE.hum.hp ? 150 : 0);
      for (const o of this.list) if (o.jt === rel && o !== r && !o.dead) d += 80;
      if (d < bd) { bd = d; best = rel; }
    }
    return best;
  }
  dawn() {
    let stay = this.G.tower.on ? this.G.tower.want() : 0; // (v58: the relay's guards stay with it)
    for (const r of this.list) if (!r.dead && r.layer === 'surface' && !(r.post && stay-- > 0)) { r.post = false; r.state = 'retreat'; r.deployed = false; r.think = 0; if (r.cl) r.cl.ph = 'down'; } // (v52: one up on a house wall climbs down too; it used to stay and finish off the node)
    this.G.relaysDirty = true;
  }
  addLure(x, z, layer, t, radius = 14, kind = 'lure') {
    this.lures.push({ x, z, layer, t, radius, kind });
  }

  // ------------------------------------------------------------ queries
  query(x, z, R, layer, out = []) {
    out.length = 0;
    const h = this.hash[layer];
    h.query(x, z, R + 0.4, this.tmp);
    for (const r of this.tmp) if (!r.dead && r.emergeT <= 0 && r.followT <= 0) out.push(r);
    return out;
  }
  jammedAt(x, z) {
    const R2 = TUNE.relay.jamR * TUNE.relay.jamR;
    for (const r of this.list) if (r.deployed && !r.dead && r.layer === 'surface' && dist2(r.x, r.z, x, z) < R2) return true;
    return false;
  }
  nearestCarrier(x, z, R, layer) {
    let best = null, bd = R * R;
    for (const r of this.list) {
      if (r.dead || !r.carry || r.layer !== layer) continue;
      const d = dist2(r.x, r.z, x, z);
      if (d < bd) { bd = d; best = r; }
    }
    return best;
  }
  countLayer(layer) { let n = 0; for (const r of this.list) if (!r.dead && r.layer === layer) n++; return n; }

  // Purr just took a grate/ladder: nearby chasers follow after a beat.
  followDown(from, to, idx) {
    const p = this.G.purr;
    for (const r of this.list) {
      if (r.dead || r.layer !== from || r.carry || r.deployed) continue;
      if (r.goal === 'purr' && dist2(r.x, r.z, from === 'surface' ? this.G.grates[idx].x : this.G.ladders[idx].x, from === 'surface' ? this.G.grates[idx].z : this.G.ladders[idx].z) < 12 * 12) {
        r.followT = rand(0.6, 1.6); r.followTo = to; r.followIdx = idx;
      }
    }
    void p;
  }

  // (v51, 21 Dec) Night 5: Purr went below, and most of the Gnawers in the streets follow him down to guard their Royals
  // (NIGHT5.follow of them, at most NIGHT5.max below), each by the grate nearest it, out of sight. Returns how many.
  massFollow() {
    const G = this.G, N = NIGHT5;
    let room = N.max - this.countLayer('sewer'), n = 0;
    for (const r of this.list) {
      if (room <= 0) break;
      if (r.dead || r.layer !== 'surface' || r.carry || r.deployed || r.cl || r.cling > 0 || r.followT > 0 || r.type === 'guard' || r.post || Math.random() > N.follow) continue;
      const g = this.nearestGrate(r);
      r.followT = clamp(1.5 + dist(r.x, r.z, g.x, g.z) / Math.max(1, r.speed), 1.5, 14); r.followTo = 'sewer'; r.followIdx = G.grates.indexOf(g);
      room--; n++;
    }
    return n;
  }
  // A blast or a pounce nearby: rats freeze for a moment, then scatter away from it.
  startle(x, z, layer, R) {
    for (const r of this.query(x, z, R, layer, this.tmp2 || (this.tmp2 = []))) {
      if (r.type === 'guard' || r.deployed || r.fuse > 0 || r.carry) continue;
      const dx = r.x - x, dz = r.z - z, l = hyp(dx, dz) || 1;
      r.freezeT = rand(0.12, 0.3); r.scatT = rand(0.45, 0.8); r.sx = dx / l; r.sz = dz / l; r.windT = r.lungeT = 0;
    }
  }
  // A shot coming at this rat: quick ones hop aside (Gnaw Packs most often).
  dodge(r, ax, az) {
    if (r.dodgeCd > 0 || r.stunT > 0 || r.fuse > 0 || r.deployed || r.windT > 0 || r.lungeT > 0 || r.cling > 0 || r.ramT > 0) return;
    r.dodgeCd = rand(1.2, 2);
    if (Math.random() > ({ gnaw: 0.35, snatcher: 0.22, nibbler: 0.12, spitter: 0.1 }[r.type] || 0)) return;
    const s = Math.random() < 0.5 ? 1 : -1;
    r.sideT = 0.16; r.sdx = -az * s; r.sdz = ax * s;
  }

  // ------------------------------------------------------------ damage
  damage(r, dmg, o = {}) {
    if (r.dead || r.emergeT > 0) return;
    const G = this.G;
    r.hp -= dmg * (1 - (r.T.armor || 0));
    r.hitT = 0.12;
    if (r.cl && r.cl.y > 0.5) this.knockOff(r);
    if (o.knock) {
      const fx = o.fx ?? G.purr.x, fz = o.fz ?? G.purr.z;
      const dx = r.x - fx, dz = r.z - fz, l = hyp(dx, dz) || 1;
      const k = o.knock * (r.type === 'guard' || r.type === 'chewer' ? 0.35 : 1) / Math.max(1, r.scale);
      r.vx += (dx / l) * k; r.vz += (dz / l) * k;
    }
    if (o.stun) r.stunT = Math.max(r.stunT, o.stun * (r.type === 'guard' ? 0.35 : 1));
    if (o.pounce && r.carry) this.dropCarry(r);
    // badly hurt: back off for a moment (then limp back into the fight)
    if (!r.hurt && r.hp > 0 && r.hp < r.maxHp * 0.35) { r.hurt = true; if (r.type !== 'guard' && r.type !== 'bloater' && !r.deployed) r.backT = rand(0.5, 0.9); }
    if (r.hp <= 0) this.kill(r, o.cause || 'weapon');
    else G.S.hit();
  }
  kill(r, cause) {
    if (r.dead) return;
    const G = this.G;
    r.dead = true;
    G.st.kills++;
    G.addPoints(r.T.pts);
    G.purr.zoomCharge = Math.min(TUNE.purr.zoomiesCharge, G.purr.zoomCharge + 0.5);
    if (r.cl) this.unclimb(r);
    if (r.carry) this.dropCarry(r);
    // a short death: squashed flat by a pounce, otherwise flung into a roll that sinks away
    if (this.corpses.length < 40) this.corpses.push({ type: r.type, x: r.x, z: r.z, yaw: r.yaw, s: r.scale, t0: G.time, layer: r.layer, flat: cause === 'squash', ...this.hole(r, cause), vx: r.vx * 0.25, vz: r.vz * 0.25, y0: r.airY || 0 }); // (v52: shot off a wall it falls)
    G.dropScrap(r.x, r.z, r.T.scrap + (r.buffed ? 2 : 0), r.layer);
    if (!(cause && cause.vac)) G.combat.burst(r.x, 0.2, r.z, HIT_COL[r.type], cause === 'squash' ? 14 : 7, r.layer);
    if (cause === 'squash') { G.S.squash(); G.combat.decal(r.x, r.z, 0x3a2a22, 0.6, 6, r.layer); } else G.S.squeak();
    if (r.type === 'bloater' && !(cause && cause.vac)) this.burst(r); // (v58: a Rat Displacer swallows the burst as well)
    else if (r.type === 'jammer') G.relaysDirty = true; // (v58: its node sounds again at once)
  }
  // (v58) swallowed by a Rat Displacer: from where, and how long it takes
  hole(r, v) { if (!v || !v.vac) return null; const dx = r.x - v.x, dz = r.z - v.z, rd = hyp(dx, dz); return { vac: v, ra: Math.atan2(dx, dz), rd, T: r.hole || 0.8 }; }
  dropCarry(r) {
    const it = r.carry;
    r.carry = null;
    if (it && it.node) this.G.nodeDropped(it.node, r.x + (r.cl ? 0.5 : 0), r.z);
    else if (it && !it.food) this.G.lootDropped(it, r.x, r.z);
  }
  // (v51) On the wall: up beside the downpipe, then gnaw the box (Chewers and the small rats) or work it loose and carry
  // it down (Snatchers), then back down. Every node is on an east wall, so out of the wall is +x. Two at a time.
  climb(r, dt) {
    const G = this.G, c = r.cl, rel = c.rel, s = r.scale * 0.8;
    r.x = rel.h.wx + 0.06 + 0.12 * s; r.z = rel.wz + (c.i ? -1 : 1) * (0.24 + 0.22 * s); r.vx = r.vz = 0;
    if (rel.h.hum) { this.unclimb(r); r.airY = Math.max(0.01, c.y); r.airV = 1.2; r.x += 0.45; r.vx = 2; r.state = 'move'; G.S.squeak(); return; } // (v58: the sound is back: it lets go)
    if (c.ph === 'up') {
      c.y += 1.8 * dt;
      if (!rel.alive) c.ph = 'down';
      else if (c.y >= rel.wy - 0.06) { c.y = rel.wy - 0.06; c.ph = 'work'; c.t = 0; }
    } else if (c.ph === 'work') {
      if (!rel.alive) { c.ph = 'down'; return; }
      c.t += dt;
      rel.attackT = Math.max(rel.attackT, 0.4);
      if (this.incT <= 0) { this.incT = 3; G.incident(rel.x, rel.z, 'surface', 'relay'); if (G.settings.alarms && G.heard()) G.S.alarm(); }
      if (r.type === 'snatcher') { // prying the box off its bracket
        if (Math.random() < dt * 4) G.combat.spark(rel.wx, rel.wy - 0.2, rel.wz, 1, c.i ? -0.5 : 0.5, 0xffb040, 2, 'surface', 2);
        if (c.t > TUNE.relay.steal) { G.nodeStolen(rel); r.carry = { node: rel }; r.plan = 'haul'; c.ph = 'down'; G.S.squeak(); }
      } else {
        G.hitRelay(rel, (r.T.chew || 2.4) * (r.buffed ? 1.25 : 1) * (r.weak ? 0.5 : 1) * dt);
        if (Math.random() < dt * 5) G.combat.spark(rel.wx, rel.wy, rel.wz + (c.i ? -0.12 : 0.12), 1, c.i ? -1 : 1, Math.random() < 0.5 ? PAL.cyan : 0xffb040, 2, 'surface', 2.2);
      }
    } else {
      c.y -= 2.6 * dt;
      if (c.y <= 0) { this.unclimb(r); r.x += 0.45; r.think = 0; }
    }
  }
  unclimb(r) {
    const c = r.cl;
    if (c && c.rel.cs && c.rel.cs[c.i] === r) c.rel.cs[c.i] = null;
    r.cl = null;
  }
  // one hit and a climber falls off the wall (stunned for a moment; a stolen node falls with it)
  knockOff(r) {
    const y = r.cl.y;
    if (r.carry && r.carry.node) this.dropCarry(r);
    this.unclimb(r);
    r.airY = y; r.airV = 1.2; r.x += 0.45; r.vx = 2.2; r.vz = 0; r.stunT = Math.max(r.stunT, 1.1); r.state = 'move';
    this.G.combat.popText(r.x, r.z, 'KNOCKED OFF!', '#7ff4ff');
  }
  burst(r) {
    const G = this.G;
    G.S.splat(); G.S.boom();
    G.combat.toxicCloud(r.x, r.z, 3.2, r.layer);
    G.combat.disp.hurtAt(r.x, r.z, 3, DISP.boom, r.layer);
    if (r.layer === 'surface') for (const rel of G.relays) if (rel.alive && !rel.h.hum && dist2(rel.x, rel.z, r.x, r.z) < 3.6 * 3.6) G.hitRelay(rel, 35 * (r.buffed ? 1.25 : 1), 1);
    const p = G.purr;
    if (p.layer === r.layer && dist2(p.x, p.z, r.x, r.z) < 3.1 * 3.1) G.hurtPurr(20 * TUNE.ratDmg, r.x, r.z, 'burst');
    for (const o of this.query(r.x, r.z, 3, r.layer, [])) if (o !== r && !o.dead) this.damage(o, 22, { knock: 3, fx: r.x, fz: r.z });
  }
  buff(r) {
    if (r.buffed) return;
    r.buffed = true; r.scale *= 1.25; r.maxHp *= 1.25; r.hp = Math.min(r.maxHp, r.hp * 1.25 + 4); r.dmg *= 1.25; r.speed *= 1.08;
  }

  // ------------------------------------------------------------ behaviour
  update(dt) {
    const G = this.G, p = G.purr;
    if (!G.end.war.on) this.spawnLogic(dt);
    this.hash.surface.clear(); this.hash.sewer.clear();
    for (const r of this.list) if (!r.dead) this.hash[r.layer].insert(r);
    for (const l of this.lures) l.t -= dt;
    keep(this.lures, (l) => l.t > 0);
    this.incT -= dt;
    this.safe = p.layer === 'surface' && G.mode === 'play' ? G.hum.at(p.x, p.z) : null; // (v58) Purr is inside a sounding ring
    const fish = G.items.fish;

    let clung = 0;
    for (const r of this.list) {
      if (r.dead) continue;
      r.t += dt; r.hitT -= dt; r.atkCd -= dt; r.stunT -= dt; r.glueT -= dt; r.bite -= dt; r.lungeCd -= dt; r.spitCd -= dt;
      r.dodgeCd -= dt; r.rear -= dt; r.groom -= dt; r.ramCd -= dt; r.pulseCd -= dt; r.swarmT -= dt; r.shyT -= dt; r.huntT -= dt;
      if (r.emergeT > 0) { r.emergeT -= dt; continue; }
      if (r.cling > 0) { if (this.ride(r, dt)) clung++; continue; }
      if (r.cl) { this.climb(r, dt); continue; }
      if (r.airY > 0) { r.airV -= 20 * dt; r.airY += r.airV * dt; if (r.airY <= 0) { r.airY = 0; G.combat.burst(r.x, 0.05, r.z, 0x6b5a45, 4, r.layer, 1.5); } }
      if (r.followT > 0) {
        r.followT -= dt;
        if (r.followT <= 0) {
          const dst = r.followTo === 'sewer' ? G.ladders[r.followIdx] : G.grates[r.followIdx];
          r.layer = r.followTo; r.x = dst.x + rand(-0.6, 0.6); r.z = dst.z + rand(-0.6, 0.6); r.emergeT = 0.4;
        }
        continue;
      }
      const L = G.layer(r.layer);
      if (!L.free(r.x, r.z, 0.05)) { // shoved into a wall: nudge out
        r.stuck += dt;
        if (r.stuck > 0.5) { r.x += rand(-0.5, 0.5); r.z += rand(-0.5, 0.5); r.stuck = 0; }
      }
      if (r.stunT > 0) {
        r.vx *= Math.exp(-6 * dt); r.vz *= Math.exp(-6 * dt);
        L.move(r, r.vx * dt, r.vz * dt, r.r);
        continue;
      }
      if (r.fuse > 0) { r.fuse -= dt; if (r.fuse <= 0) { r.dead = true; this.burst(r); } continue; }
      if (r.sideT > 0) { r.sideT -= dt; L.move(r, r.sdx * 7 * dt, r.sdz * 7 * dt, r.r); continue; } // hopping aside
      if (r.freezeT > 0) { r.freezeT -= dt; r.vx *= Math.exp(-12 * dt); r.vz *= Math.exp(-12 * dt); continue; } // startled stiff
      // (v58) a node's sound: a rat caught inside its ring (its Jammer has fallen, or he was knocked in) starts, then runs
      // straight out of it; one that came up to the edge shakes its head and turns away (balk)
      if (r.layer === 'surface' && r.type !== 'jammer') {
        const h = G.hum.at(r.x, r.z);
        if (h && !r.inHum) { r.inHum = true; r.freezeT = rand(0.05, 0.3); r.windT = r.lungeT = r.ramW = r.ramT = r.balkT = r.scatT = 0; r.shyT = rand(4, 9); r.state = r.state === 'retreat' ? r.state : 'move'; continue; }
        r.inHum = !!h;
        if (h) {
          const ox = r.x - h.x - TUNE.hum.ox, oz = r.z - h.z, l = hyp(ox, oz) || 1;
          r.calm = false; r.think = 0;
          this.steer(r, dt, L, null, r.x + (ox / l) * 6, r.z + (oz / l) * 6, 1.4);
          continue;
        }
        if (r.balkT > 0) { r.balkT -= dt; r.vx *= Math.exp(-14 * dt); r.vz *= Math.exp(-14 * dt); continue; }
      }
      if (r.scatT > 0) { r.scatT -= dt; this.steer(r, dt, L, null, r.x + r.sx * 4, r.z + r.sz * 4, 1.3); continue; }
      if (r.backT > 0 && p.layer === r.layer) { // hurt: back away from Purr, then regroup
        r.backT -= dt;
        const ax = r.x - p.x, az = r.z - p.z, l = hyp(ax, az) || 1;
        this.steer(r, dt, L, null, r.x + (ax / l) * 4, r.z + (az / l) * 4, 0.9);
        continue;
      }
      if (r.eatT > 0) {
        r.eatT -= dt;
        r.vx = r.vz = 0;
        if (r.eatT <= 0) { const it = r.carry; r.carry = null; if (it) G.lootLost(it, true); this.buff(r); }
        continue;
      }
      // fish & cheese left unguarded gets eaten by passing rats
      if (fish.length && r.type !== 'guard' && !r.carry) {
        for (const f of fish) if (!f.dead && dist2(f.x, f.z, r.x, r.z) < 0.45) { f.dead = true; G.freeItem(f); G.looted(); this.buff(r); r.eatT = 0.6; this.lootDirty = true; G.combat.popText(f.x, f.z, 'RAT ATE IT!', '#ff3366'); }
        if (r.eatT > 0) continue;
      }
      r.think -= dt;
      if (r.think <= 0) { r.think = rand(0.3, 0.5); this.decide(r); }
      this.act(r, dt, L);
    }
    p.clung = clung;
    // purge
    if (this.list.length > 40 && this.list.some((r) => r.dead)) keep(this.list, (r) => !r.dead);
  }
  // (v21) A Gnaw Pack rat that bit Purr can hang on: it rides on his side and keeps biting, and every rat hanging on
  // slows him. A pounce, Zoomies, a Reflex dodge or a throw shakes them all off; otherwise each lets go after a while.
  latch(r) {
    const G = this.G, p = G.purr;
    r.cling = rand(2.2, 3); r.cbite = 0.5; r.lungeT = r.hopT = r.windT = 0;
    r.ca = Math.atan2(r.x - p.x, r.z - p.z) - p.yaw;
    G.S.squeak();
    if (!G.st.clingTip) { G.st.clingTip = 1; G.hint('A rat is biting you. POUNCE to shake it off.', { prio: 1 }); }
  }
  ride(r, dt) {
    const G = this.G, p = G.purr;
    r.cling -= dt;
    if (p.layer !== r.layer || G.mode !== 'play' || r.cling <= 0 || p.pounceT > 0 || p.zoomT > 0 || p.dodgeT > 0 || p.flingT > 0 || p.heldT > 0 || this.safe) {
      // shaken off: flung clear and dazed for a moment
      const ox = r.x - p.x, oz = r.z - p.z, l = hyp(ox, oz) || 1;
      r.cling = 0; r.stunT = 0.6; r.vx = (ox / l) * 6; r.vz = (oz / l) * 6;
      G.layer(r.layer).unstick(r, r.r);
      return false;
    }
    const a = r.ca + p.yaw;
    r.x = p.x + Math.sin(a) * 0.24; r.z = p.z + Math.cos(a) * 0.24; r.yaw = a + Math.PI; r.vx = p.vx; r.vz = p.vz;
    r.cbite -= dt;
    if (r.cbite <= 0) { r.cbite = 0.6; r.bite = 0.15; G.nibblePurr(r.dmg * 0.45); }
    return true;
  }

  // (v51, 21 Dec, the owner's add-ons) "Get him!": the rats within rad of any of the spots (x, z pairs) on Purr's layer
  // turn on him for secs, those carrying loot or setting up jammers excepted
  swarm(spots, rad, secs) {
    const p = this.G.purr;
    for (const r of this.list) {
      if (r.dead || r.layer !== p.layer || r.carry || r.deployed || r.followT > 0) continue;
      for (let i = 0; i < spots.length; i += 2) if (dist2(r.x, r.z, spots[i], spots[i + 1]) < rad * rad) { r.swarmT = secs; r.think = 0; r.calm = false; break; }
    }
  }
  // (v62, the owner) One that a node's sound has turned away, or with no silent node to go for, goes straight for Purr, wherever he is up
  // here. If he stands in a node's sound, some wait for him at its edge and the others go for another node.
  decide(r) {
    const G = this.G, p = G.purr;
    this.choose(r);
    if (r.layer !== 'surface' || r.type === 'jammer' || r.post || r.carry || r.state === 'retreat') return;
    const free = this.nearestRelay(r), spit = r.type === 'spitter';
    if ((r.goal === 'relay' || r.goal === 'spitRelay') && (r.huntT > 0 || !free)) r.goal = p.layer === 'surface' && G.mode === 'play' ? 'purr' : 'prowl';
    if (r.goal === 'purr' && this.safe) { if (free && r.id % 2) r.goal = spit ? 'spitRelay' : 'relay'; else { r.goal = 'edge'; r.tgt = { h: this.safe }; } }
  }
  choose(r) {
    const G = this.G, p = G.purr;
    const samePurr = p.layer === r.layer && G.mode === 'play';
    let dP = samePurr ? dist(r.x, r.z, p.x, p.z) : 1e9;
    r.tgt = null; r.scr = 0;
    this.mood(r, dP);
    if (r.state === 'retreat') { r.goal = 'grate'; return; }
    // (v51, 21 Dec, the owner's add-ons) told to get him: every rat in the swarm goes for Purr (spitters from range)
    if (r.swarmT > 0 && samePurr && !r.carry && !r.deployed) { r.goal = r.type === 'spitter' && dP < TUNE.relay.jamR ? 'spitPurr' : 'purr'; return; }
    // lures (EV alarms, cheese decoys)
    if (!r.carry && !r.deployed && r.type !== 'guard') {
      for (const l of this.lures) if (l.layer === r.layer && dist2(l.x, l.z, r.x, r.z) < l.radius * l.radius && this.G.sight.see(r.x, r.z, l.x, l.z, r.layer, false)) { r.goal = 'lure'; r.tgt = l; return; }
    }
    // (v58) a guard of the rats' relay: it stays with it, and goes for Purr when he comes near
    if (r.post) {
      const W = G.tower;
      if (!W.on) r.post = false;
      else {
        const near = samePurr && (W.mad > 0 || ((dist(p.x, p.z, W.x, W.z) < 13 || dP < 4) && dist(r.x, r.z, W.x, W.z) < 16)); // (v62: he shoots at it: all of them, from any distance)
        r.goal = !near ? 'home' : r.type === 'spitter' && dP < TUNE.relay.jamR ? 'spitPurr' : 'purr';
        if (r.goal === 'purr' && this.safe) { r.goal = 'edge'; r.tgt = { h: this.safe }; }
        return;
      }
    }
    // (v62) one of a group on its way to a node (raidLogic); its Jammers dead before they silenced it, they all go for Purr
    const R = r.raid;
    if (R && r.type !== 'jammer' && !r.carry) {
      const on = R.rel.alive && R.rel.h.hum, wait = on && R.jam.some((q) => !q.dead);
      if (!R.rel.alive || r.huntT > 0) r.raid = null;
      else if (on && !wait) { r.raid = null; r.huntT = rand(...TUNE.raid.hunt); }
      else if (dP > 5) { r.goal = wait ? 'edge' : r.type === 'spitter' ? 'spitRelay' : 'relay'; r.tgt = R.rel; return; }
    }
    // (v63, the owner) the scrap that fallen rats leave: who comes past takes it, unless Purr is right there (case 'scrap')
    if (!r.carry && dP > 3 && 'nibbler gnaw snatcher chewer'.includes(r.type)) {
      let best = null, bd = TUNE.loot.near ** 2;
      for (const c of G.items.scrap) if (c.t > 1.5 && !c.dead && c.layer === r.layer) { const d = dist2(c.x, c.z, r.x, r.z); if (d < bd && !(r.layer === 'surface' && G.hum.at(c.x, c.z)) && G.sight.see(r.x, r.z, c.x, c.z, r.layer, false)) { bd = d; best = c; } }
      if (best) { r.goal = 'scrap'; r.tgt = best; return; }
    }
    if (this.safe && r.shyT > 0 && r.type !== 'jammer' && r.type !== 'spitter') dP = 1e9; // (v58: he stands in a node's sound, and it has just been turned away from there)
    // (v58) people on foot: the quick ones go after them when they are nearer than Purr
    if (r.layer === 'surface' && !r.carry && r.shyT <= 0 && 'nibbler gnaw snatcher'.includes(r.type)) {
      const w = G.evs.prey(r.x, r.z);
      if (w && dist2(w.x, w.z, r.x, r.z) < dP * dP) { r.goal = 'folk'; r.tgt = w; return; }
    }
    switch (r.type) {
      case 'snatcher': {
        if (r.carry) { r.goal = r.plan === 'eat' ? 'flee' : 'grate'; return; }
        const loot = r.layer === 'surface' ? G.lootTargets() : null;
        if (loot && loot.length) {
          // the parcel at the end of the shared path map (the way it actually runs), not the nearest in a straight
          // line: those two can differ, and the rat then ran on the spot against a wall
          const e = G.surf.fieldEnd(this.field('surface', 'loot'), r.x, r.z, this.fe || (this.fe = { x: 0, z: 0 }));
          const ex = e ? e.x : r.x, ez = e ? e.z : r.z;
          let best = null, bd = 1e9;
          for (const it of loot) { const d = dist2(it.x, it.z, ex, ez); if (d < bd) { bd = d; best = it; } }
          r.goal = 'loot'; r.tgt = best; return;
        }
        r.goal = dP < 9 || r.layer === 'sewer' ? 'purr' : 'relay'; // (v52: the nodes are all up in the streets; below, it hunts Purr)
        return;
      }
      case 'chewer': case 'bloater':
        r.goal = r.layer === 'surface' ? 'relay' : 'purr';
        if ((r.type === 'chewer' && dP < 1.2) || (r.type === 'bloater' && dP < 5.5)) r.goal = 'purr';
        return;
      case 'spitter':
        if (dP < TUNE.relay.jamR && samePurr) { r.goal = 'spitPurr'; return; }
        r.goal = r.layer === 'surface' ? 'spitRelay' : 'purr';
        return;
      case 'jammer': {
        // deployed, but its node is gone or gnawed below half: it packs up and walks to the next one
        if (!r.jt || !r.jt.alive || r.jt.hp < 50) { const q = this.jamPick(r); if (q !== r.jt) { r.jt = q; if (r.deployed) { r.deployed = false; G.relaysDirty = true; } } }
        r.goal = r.deployed ? 'jam' : r.layer === 'surface' ? 'jamGo' : 'purr';
        return;
      }
      case 'guard': {
        const home = r.home;
        if (!home) { r.goal = samePurr ? 'purr' : 'idle'; return; }
        const dh = dist(r.x, r.z, home.x, home.z);
        r.goal = samePurr && dist(p.x, p.z, home.x, home.z) < 11 && dh < 15 ? 'purr' : 'home';
        return;
      }
      default: { // nibbler, gnaw
        const aggro = r.type === 'gnaw' ? 30 : 22;
        if (samePurr && (dP < aggro || r.huntT > 0)) { r.goal = 'purr'; return; }
        if (r.layer === 'sewer') { r.goal = r.home ? 'home' : samePurr ? 'purr' : 'idle'; return; }
        r.goal = 'relay';
      }
    }
  }

  // Travelling rats with no threat near dash and pause; any rat likes to run along a wall or fence beside it.
  mood(r, dP) {
    const g = r.goal;
    r.calm = dP > 7 && !r.carry && r.state !== 'retreat' && (g === 'relay' || g === 'home' || g === 'idle' || g === 'prowl' || g === 'edge' || g === 'jamGo' || g === 'spitRelay' || g === 'loot' || g === null);
    const L = this.G.layer(r.layer);
    r.hx = r.hz = 0;
    for (const [ox, oz] of SIDES) if (L.blocked(r.x + ox, r.z + oz)) { r.hx = ox; r.hz = oz; break; }
  }

  // Move toward a flow-field goal, or straight at (tx, tz) when close.
  steer(r, dt, L, key, tx, tz, mul = 1, stopAt = 0) {
    let dx = 0, dz = 0;
    const near = tx !== undefined && dist2(r.x, r.z, tx, tz) < 9;
    if (near) {
      const l = hyp(tx - r.x, tz - r.z);
      if (l <= stopAt) { r.vx *= 0.7; r.vz *= 0.7; return true; }
      dx = (tx - r.x) / (l || 1); dz = (tz - r.z) / (l || 1);
    } else if (key) {
      const f = this.field(r.layer, key);
      const v = L.flow(f, r.x, r.z, this.fv);
      if (v && (v.x || v.z)) {
        dx = v.x; dz = v.z;
        // look a step ahead along the field and blend: rounder corners, fewer grid-straight runs
        const ax = r.x + dx * 1.3, az = r.z + dz * 1.3, v2 = L.blocked(ax, az) ? null : L.flow(f, ax, az, this.fv2);
        if (v2 && (v2.x || v2.z)) { dx = dx * 0.55 + v2.x * 0.45; dz = dz * 0.55 + v2.z * 0.45; const l = hyp(dx, dz) || 1; dx /= l; dz /= l; }
      }
      else if (tx !== undefined) { const l = hyp(tx - r.x, tz - r.z) || 1; dx = (tx - r.x) / l; dz = (tz - r.z) / l; }
      else { dx = Math.sin(r.t * 0.7 + r.id); dz = Math.cos(r.t * 0.5 + r.id * 2); }
    } else if (tx !== undefined) { // no field: head straight for the point (lures, scattering, fleeing; before, these only moved within 3 m)
      const l = hyp(tx - r.x, tz - r.z);
      if (l <= stopAt) { r.vx *= 0.7; r.vz *= 0.7; return true; }
      dx = (tx - r.x) / l; dz = (tz - r.z) / l;
    }
    // (v58) the edge of a sounding node's ring: here it stops, shakes its head and turns away
    if ((dx || dz) && r.layer === 'surface' && r.type !== 'jammer' && !r.inHum) {
      const h = this.G.hum.at(r.x + dx * 0.7, r.z + dz * 0.7);
      if (h) {
        const a = Math.atan2(r.x - h.x - TUNE.hum.ox, r.z - h.z) + rand(-1, 1);
        r.balkT = rand(0.45, 0.8); r.scatT = rand(0.6, 1.3); r.sx = Math.sin(a); r.sz = Math.cos(a); r.shyT = rand(4, 9); r.think = r.scatT;
        r.yaw = Math.atan2(dx, dz); if (r.goal !== 'edge') r.huntT = rand(...TUNE.raid.hunt); // (v62: turned away, it goes for Purr)
        return false;
      }
    }
    if (dx || dz) {
      // a weave of its own (a wild zig-zag for a Snatcher hauling loot), and a pull towards a wall alongside
      const zig = r.carry ? 2.4 : 1, w = Math.sin(r.t * r.wf * (r.carry ? 1.8 : 1) + r.ph) * r.wa * zig * (near ? 0.3 : 1);
      const ox = -dz * w, oz = dx * w; dx += ox; dz += oz;
      if ((r.hx || r.hz) && Math.abs(r.hx * dx + r.hz * dz) < 0.4) { dx += r.hx * 0.2; dz += r.hz * 0.2; }
      const l = hyp(dx, dz) || 1; dx /= l; dz /= l;
    }
    // dash and pause: scurry faster than before, then stop to sniff the air, rear up or groom (about the same pace overall)
    let gait = 1;
    if (r.calm) {
      r.gaitT -= dt;
      if (r.gaitT <= 0) {
        if (r.gait > 0 && Math.random() < 0.6) { r.gait = 0; r.gaitT = rand(0.15, 0.5); const q = Math.random(); if (q < 0.3) r.rear = r.gaitT; else if (q < 0.5) r.groom = r.gaitT; }
        else { r.gait = 1; r.gaitT = rand(0.4, 1.2); }
      }
      gait = r.gait ? 1.3 : 0;
      if (!r.gait) r.yaw += Math.sin(r.t * 9 + r.ph) * dt * 2.2; // looking around
    }
    // separation
    const nb = this.hash[r.layer].query(r.x, r.z, 0.55, this.tmp);
    let sx = 0, sz = 0;
    for (const o of nb) { if (o === r || o.dead) continue; const ox = r.x - o.x, oz = r.z - o.z, l2 = ox * ox + oz * oz; if (l2 > 1e-5) { const l = Math.sqrt(l2); sx += (ox / l) * (0.55 - l); sz += (oz / l) * (0.55 - l); } }
    let spd = r.speed * mul * gait * (r.weak ? 0.72 : 1) * (r.hurt && r.type !== 'guard' ? 0.8 : 1); // the hurt limp
    if (this.G.combat.inGlueAt(r.x, r.z, r.layer, 1)) r.glueT = Math.max(r.glueT, 0.2); // (v51: sticky mats too; checked first, so a rat
    if (r.glueT > 0) spd *= 0.1;                                                           // coming out of a stun doesn't skip a step)
    if (r.layer === 'sewer' && L.inCanal(r.x, r.z)) spd *= 0.65;
    const tvx = dx * spd + sx * 6, tvz = dz * spd + sz * 6;
    r.vx += (tvx - r.vx) * Math.min(1, dt * 8); r.vz += (tvz - r.vz) * Math.min(1, dt * 8);
    const hit = L.move(r, r.vx * dt, r.vz * dt, r.r);
    if (r.layer === 'surface') this.G.offSteel(r, r.r, 3 * dt);
    if (hit && !L.free(r.x, r.z, r.r)) L.unstick(r, r.r);
    if (hit) { r.stuck += dt; if (r.stuck > 1.2) { r.vx += rand(-3, 3); r.vz += rand(-3, 3); r.stuck = 0; } } else r.stuck = 0;
    if (hyp(r.vx, r.vz) > 0.3) r.yaw += angDiff(r.yaw, Math.atan2(r.vx, r.vz)) * Math.min(1, dt * 10);
    return false;
  }

  // the nearest standing node it can get at (v58: one that isn't sounding)
  nearestRelay(r) {
    let best = null, bd = 1e9; const R = r.raid && r.raid.rel; if (R && R.alive && !R.h.hum) return R;
    for (const rel of this.G.relays) {
      if (!rel.alive || rel.h.hum) continue;
      const d = dist2(rel.x, rel.z, r.x, r.z);
      if (d < bd) { bd = d; best = rel; }
    }
    return best;
  }

  act(r, dt, L) {
    const G = this.G, p = G.purr, there = p.layer === r.layer && G.mode === 'play';
    const samePurr = there && !(this.safe && r.layer === 'surface' && r.type !== 'jammer'); // (v58: within its reach; it can't get at him in a node's sound)
    const dP = there ? dist(r.x, r.z, p.x, p.z) : 1e9;
    const vis = G.settings.bigCreatures ? 1.5 : 1;
    // attacks: a short crouch (the warning), a lunge, a bite if it connects, then a hop back (hit and run)
    const reach = 0.42 + 0.12 * r.scale + (vis - 1) * 0.15;
    if (r.windT > 0) {
      r.windT -= dt; r.vx *= 0.5; r.vz *= 0.5;
      if (samePurr) r.yaw += angDiff(r.yaw, Math.atan2(p.x - r.x, p.z - r.z)) * Math.min(1, dt * 14);
      if (r.windT <= 0) { const l = dP || 1; r.lx = samePurr ? (p.x - r.x) / l : Math.sin(r.yaw); r.lz = samePurr ? (p.z - r.z) / l : Math.cos(r.yaw); r.lungeT = r.lunge = clamp((dP + 0.2) / r.lsp, 0.08, 0.3); r.bit = false; }
      return;
    }
    if (r.lungeT > 0) {
      r.lungeT -= dt; r.lunge = r.lungeT;
      L.move(r, r.lx * r.lsp * dt, r.lz * r.lsp * dt, r.r);
      r.yaw = Math.atan2(r.lx, r.lz);
      if (!r.bit && samePurr && dist(r.x, r.z, p.x, p.z) < reach + 0.1) {
        r.bit = true; r.bite = 0.15;
        if (G.hurtPurr(r.dmg * (r.weak ? 0.6 : 1), r.x, r.z) && r.type === 'gnaw' && !r.weak && p.clung < 3 && Math.random() < 0.35) { this.latch(r); return; }
      }
      if (r.lungeT <= 0) r.hopT = 0.22;
      return;
    }
    if (r.hopT > 0) { r.hopT -= dt; L.move(r, -r.lx * 3.4 * dt, -r.lz * 3.4 * dt, r.r); return; }
    // (v21) Chewers and Armored Chewers put their heads down and ram Purr when he comes close
    if (r.ramW > 0) {
      r.ramW -= dt; r.vx *= 0.5; r.vz *= 0.5;
      if (samePurr) r.yaw += angDiff(r.yaw, Math.atan2(p.x - r.x, p.z - r.z)) * Math.min(1, dt * 10);
      if (Math.random() < dt * 10) G.combat.burst(r.x - Math.sin(r.yaw) * 0.3, 0.05, r.z - Math.cos(r.yaw) * 0.3, 0x6b5a45, 1, r.layer, 1.2); // pawing the ground
      if (r.ramW <= 0) { r.ramT = 0.42; r.rdx = Math.sin(r.yaw); r.rdz = Math.cos(r.yaw); r.bit = false; G.S.whoosh(); }
      return;
    }
    if (r.ramT > 0) {
      r.ramT -= dt;
      const x0 = r.x, z0 = r.z;
      L.move(r, r.rdx * 10 * dt, r.rdz * 10 * dt, r.r);
      if (!r.bit && samePurr && dist(r.x, r.z, p.x, p.z) < reach + 0.3) {
        r.bit = true;
        if (G.hurtPurr(r.dmg * 1.1 * (r.weak ? 0.6 : 1), r.x - r.rdx, r.z - r.rdz, 'ram')) { p.vx += r.rdx * 6; p.vz += r.rdz * 6; }
        r.ramT = 0; r.hopT = 0.22; r.lx = r.rdx; r.lz = r.rdz;
      } else if (hyp(r.x - x0, r.z - z0) < 10 * dt * 0.3) { r.ramT = 0; r.stunT = 0.5; } // into a fence: dazed
      return;
    }
    if (samePurr && (r.type === 'chewer' || r.type === 'guard') && r.ramCd <= 0 && dP > 1.4 && dP < 5.5 && G.sight.see(r.x, r.z, p.x, p.z, r.layer, false)) {
      r.ramW = 0.5; r.ramCd = rand(4.5, 6.5); G.S.growl(true); G.reflex(r.x, r.z, 0.4);
      return;
    }
    // (v21) a Bloater waddles up to Purr and bursts beside him
    if (samePurr && r.type === 'bloater' && r.fuse <= 0 && dP < 1.7) { r.fuse = 0.7; G.S.fuse(); G.combat.mark(r.x, r.z, 3.1, 0.7, 0x9dff4d, r.layer); return; }
    // (v21) a deployed Jammer guards itself with a static pulse when Purr comes in close
    if (samePurr && r.type === 'jammer' && r.deployed && r.pulseCd <= 0 && dP < 4.5) { r.pulseCd = 3.2; G.S.zap(); G.combat.wave(r.x, r.z, 9, 4.8, r.dmg * 1.2, 0xb06bff, r.layer, 'pulse'); }
    if (samePurr && r.type !== 'jammer' && r.fuse <= 0) {
      const far = r.type === 'gnaw' && r.lungeCd <= 0 && dP > 1.4 && dP < 3.2; // Gnaw Packs spring from further out
      if ((far || (dP < reach + 0.65 && r.atkCd <= 0)) && (dP < 1.2 || G.sight.see(r.x, r.z, p.x, p.z, r.layer, false))) {
        r.windT = r.type === 'gnaw' ? 0.2 : 0.25; r.lsp = far ? 12 : 8; r.atkCd = rand(0.85, 1.25);
        if (far) { r.lungeCd = rand(2.2, 3.4); G.reflex(r.x, r.z); }
        return;
      }
    }
    switch (r.goal) {
      case 'purr': {
        if (!there) { r.goal = null; this.steer(r, dt, L, null); return; }
        // a Gnaw Pack spreads round Purr and comes at him from several sides
        if (samePurr && r.type === 'gnaw' && dP > 1.8 && dP < 8) {
          const sx = p.x + Math.sin(r.slot) * 1.7, sz = p.z + Math.cos(r.slot) * 1.7;
          if (G.sight.see(r.x, r.z, sx, sz, r.layer, false)) { this.steer(r, dt, L, null, sx, sz, 1.05, 0.2); return; }
        }
        this.steer(r, dt, L, 'purr', p.x, p.z, r.post && G.tower.mad > 0 ? 1.35 : 1, 0.3);
        return;
      }
      case 'relay': {
        const rel = this.nearestRelay(r);
        if (!rel) { r.think = 0; this.steer(r, dt, L, null); return; }
        const d = dist(r.x, r.z, rel.x, rel.z), way = r.raid ? 'raid_' + rel.h.id : 'relay';
        if (r.type === 'bloater') { // waddles in under the node and bursts at the foot of the wall
          if (d < 1.1) { r.vx *= 0.5; r.vz *= 0.5; r.fuse = 0.7; G.S.fuse(); G.combat.mark(r.x, r.z, 3.1, 0.7, 0x9dff4d, r.layer); return; }
          this.steer(r, dt, L, d < 3.5 ? null : way, rel.x, rel.z, 1, 0.5);
          return;
        }
        // (v51) the rest climb: to the foot of the wall beside the downpipe, then up; two at a time, the rest wait below
        const cs = rel.cs || (rel.cs = [null, null]);
        for (let i = 0; i < 2; i++) if (cs[i] && (cs[i].dead || !cs[i].cl || cs[i].cl.rel !== rel)) cs[i] = null;
        const i = cs[0] ? (cs[1] ? -1 : 1) : 0;
        if (i >= 0) {
          const fx = rel.h.wx + 0.5, fz = rel.wz + (i ? -0.45 : 0.45);
          if (dist(r.x, r.z, fx, fz) < 0.5) { cs[i] = r; r.cl = { rel, i, y: 0, ph: 'up', t: 0 }; r.state = 'chew'; return; }
          if (d < 4.5) { r.state = 'move'; this.steer(r, dt, L, null, fx, fz, 1, 0.05); return; }
        } else if (d < 3.5) { // waiting below for a turn, scurrying round under the node
          const a = r.t * 0.8 + r.slot;
          this.steer(r, dt, L, null, rel.x + Math.sin(a) * 1.3, rel.z + Math.cos(a) * 1.3, 0.7, 0.2);
          return;
        }
        r.state = 'move';
        this.steer(r, dt, L, way, rel.x, rel.z, 1, 0.9);
        return;
      }
      case 'spitRelay': case 'spitPurr': {
        let tx, tz, rel = null;
        if (r.goal === 'spitPurr' && there) { tx = p.x; tz = p.z; }
        else { rel = this.nearestRelay(r); if (!rel) { r.goal = 'purr'; return; } tx = rel.wx + 0.35; tz = rel.wz; } // (v51) at the box on the wall
        const d = dist(r.x, r.z, tx, tz);
        if (d < r.T.range) {
          // spitting needs a clear line too (parked cars still soak up the acid): otherwise work round the obstacle
          if (!G.sight.see(r.x, r.z, tx, tz, r.layer, false)) { this.steer(r, dt, L, rel ? 'relay' : 'purr'); return; }
          r.vx *= 0.8; r.vz *= 0.8;
          r.yaw = Math.atan2(tx - r.x, tz - r.z);
          if (r.spitCd <= 0) { r.spitCd = 2.5; r.bite = 0.2; G.combat.acid(r.x, r.z, tx, tz, r.layer, r.dmg * (r.buffed ? 1.25 : 1), rel, 0.8, rel ? { y1: rel.wy } : {}); }
          else if (r.spitCd < 2.1) { // sidestep between spits
            r.strafeT -= dt;
            if (r.strafeT <= 0) { r.strafe = -r.strafe; r.strafeT = rand(0.8, 1.6); }
            const ux = (tz - r.z) / d, uz = -(tx - r.x) / d;
            if (L.move(r, ux * r.strafe * 1.6 * dt, uz * r.strafe * 1.6 * dt, r.r)) r.strafeT = 0;
          }
          return;
        }
        this.steer(r, dt, L, rel ? (r.raid ? 'raid_' + rel.h.id : 'relay') : 'purr', tx, tz);
        return;
      }
      case 'jamGo': {
        const rel = r.jt;
        if (!rel || !rel.alive) { r.think = 0; this.steer(r, dt, L, null); return; }
        const key = `jam_${rel.h.id}`;
        const d = dist(r.x, r.z, rel.x, rel.z);
        if (r.coverRel !== rel) { r.cover = null; r.coverRel = rel; }
        if (d < 9 && !r.cover) r.cover = this.coverNear(rel, r) || { none: true };
        const c = r.cover && !r.cover.none ? r.cover : null;
        if (d < 5.5 && (!c || dist(r.x, r.z, c.x, c.z) < 0.8 || (r.jw += dt) > 2.5)) { r.jw = 0; r.deployed = true; r.goal = 'jam'; G.relaysDirty = true; G.incident(rel.x, rel.z, 'surface', 'jam'); if (G.time > (this.jamMsg || 0)) { this.jamMsg = G.time + 12; G.alarm('Jammer deployed! A node falls silent'); } G.story.talk('jam', { soon: 1, ttl: 12 }); return; }
        if (c) { this.steer(r, dt, L, d > 6 ? key : null, c.x, c.z); return; }
        this.steer(r, dt, L, key, rel.x, rel.z);
        return;
      }
      case 'jam': r.vx *= 0.6; r.vz *= 0.6; return;
      case 'loot': {
        const it = r.tgt;
        if (!it || it.dead || it.carrier || it.fly) { r.think = 0; return; }
        if (dist2(r.x, r.z, it.x, it.z) < 0.5) {
          if (r.type === 'snatcher') {
            r.carry = it; G.lootGrabbed(it, r);
            r.plan = Math.random() < 0.42 ? 'eat' : 'haul';
            r.think = 0; G.S.squeak();
            if (it.food) { r.carry = null; this.buff(r); r.eatT = 0.8; } // Fish & Cheese, or a snack (v51)
          } else { r.think = 0; }
          return;
        }
        this.steer(r, dt, L, 'loot', it.x, it.z, 1.05);
        return;
      }
      case 'scrap': { // (v63) every piece counts for all of them (G.might); three make the thief itself bigger and stronger
        const c = r.tgt;
        if (!c || c.dead) { r.think = 0; return; }
        if (dist2(r.x, r.z, c.x, c.z) < 0.16) { c.dead = true; G.st.loot += TUNE.loot.scrap; G.st.scrapped = (G.st.scrapped || 0) + 1; if ((r.ate = (r.ate || 0) + 1) > 2) this.buff(r); G.combat.spark(r.x, 0.15, r.z, 0, 0, 0x7ff4ff, 4, r.layer, 2); G.lootTip(); r.think = 0; return; }
        this.steer(r, dt, L, null, c.x, c.z, 1.1);
        return;
      }
      case 'flee': {
        // run away from Purr for a moment, then eat the loot
        if (!r.fleeT) r.fleeT = rand(1.2, 2);
        r.fleeT -= dt;
        const ax = r.x - p.x, az = r.z - p.z, l = hyp(ax, az) || 1;
        this.steer(r, dt, L, null, r.x + (ax / l) * 4, r.z + (az / l) * 4, 1.1);
        if (r.fleeT <= 0) { r.fleeT = 0; r.eatT = 2.6; }
        return;
      }
      case 'grate': {
        const g = this.nearestGrate(r);
        if (dist2(r.x, r.z, g.x, g.z) < 0.8) {
          r.dead = true;
          G.combat.splash(r.x, r.z, 'surface');
          if (r.carry && r.carry.node) { G.nodeLost(r.carry.node); r.carry = null; }
          else if (r.carry) { G.lootLost(r.carry, false); r.carry = null; G.alarm('A delivery was hauled down to the Royals'); }
          return;
        }
        this.steer(r, dt, L, 'grate', g.x, g.z, r.carry ? 1.05 : 1.2);
        return;
      }
      case 'folk': { // (v58) at the heels of someone on foot, and never nearer; then a good scratching at the door or the car they shut
        const w = r.tgt, q = w && w.shut;
        if (!w || (!q && !G.evs.open(w))) { r.think = 0; return; }
        if (!q) {
          this.steer(r, dt, L, 'folk', w.x, w.z, dist(r.x, r.z, w.x, w.z) < 2.6 ? 0.5 : 1.05, 1.5); return;
        }
        if (dist2(r.x, r.z, q.x + r.wa, q.z) < 0.3) {
          r.vx = r.vz = 0; r.yaw += angDiff(r.yaw, q.yaw) * Math.min(1, dt * 10); r.scr += dt; r.think = 0.3;
          if (Math.random() < dt * 5) G.combat.burst(r.x + Math.sin(q.yaw) * 0.25, 0.4, r.z + Math.cos(q.yaw) * 0.25, 0xcfd6dd, 1, 'surface', 1.4);
          if (r.scr > 2 + r.wa * 5) { r.scr = 0; r.shyT = rand(12, 20); r.think = 0; }
          return;
        }
        r.think = 0.3; if ((r.scr += dt * 0.3) > 4) { r.scr = 0; r.shyT = rand(8, 14); r.think = 0; } // (no way to it)
        this.steer(r, dt, L, null, q.x + r.wa, q.z, 1, 0.1);
        return;
      }
      case 'prowl': { // (v58) nothing it can get at: it noses about
        if ((r.pwT -= dt) <= 0 || dist2(r.x, r.z, r.px, r.pz) < 1) {
          r.pwT = rand(3, 6); r.px = clamp(r.x + rand(-10, 10), -74, 76); r.pz = clamp(r.z + rand(-8, 8), -60, 60);
          // round the ring of the nearest house that sounds: a little way on along its edge, now and then right up to it
          let h = null, bd = 900;
          for (const q of G.houses) { const d = q.hum ? dist2(q.x, q.z, r.x, r.z) : 1e9; if (d < bd) { bd = d; h = q; } }
          if (h && Math.random() < 0.8) {
            const H = TUNE.hum, a = Math.atan2(r.x - h.x - H.ox, r.z - h.z) + rand(-0.8, 0.8), f = rand(0.98, 1.35);
            r.px = h.x + H.ox + Math.sin(a) * H.a * f; r.pz = h.z + Math.cos(a) * H.b * f;
          }
        }
        this.steer(r, dt, L, null, r.px, r.pz, 0.75, 0.6);
        return;
      }
      case 'edge': { // (v62) at the edge of a node's sound: till its Jammer has silenced it, or till Purr comes out of it (on his side of it)
        const n = r.raid && r.raid.rel, h = n ? n.h : r.tgt && r.tgt.h, H = TUNE.hum; if (!h) { r.think = 0; return; }
        if ((r.pwT -= dt) <= 0) {
          const q = n || p, cx = h.x + H.ox, a = Math.atan2(q.x - cx, q.z - h.z) + Math.sin(r.slot) * 0.9 + rand(-0.25, 0.25); let f = rand(1.06, 1.18); r.pwT = rand(1.2, 3);
          do { r.px = cx + Math.sin(a) * H.a * f; r.pz = h.z + Math.cos(a) * H.b * f; } while (G.hum.at(r.px, r.pz) && (f += 0.07) < 1.7);
        }
        if (this.steer(r, dt, L, dist2(r.x, r.z, r.px, r.pz) > 90 ? (n ? 'raid_' + h.id : 'purr') : null, r.px, r.pz, 0.9, 0.4)) r.yaw += angDiff(r.yaw, Math.atan2(h.x - r.x, h.z - r.z)) * Math.min(1, dt * 6);
        return;
      }
      case 'lure': {
        const l = r.tgt;
        if (!l || l.t <= 0) { r.think = 0; return; }
        this.steer(r, dt, L, null, l.x, l.z, 1.1, 0.5);
        return;
      }
      case 'home': {
        const h = r.home;
        const a = r.t * 0.4 + r.id;
        if (r.post) { // (v58) the relay's: some work at its foot, the others walk round it
          const far = dist2(r.x, r.z, h.x, h.z) > 49, b = r.slot, x = h.x + Math.sin(b) * 1.75, z = h.z + Math.cos(b) * 1.75;
          if (r.id % 5 < 2 && !far && !h.done) {
            if (dist2(r.x, r.z, x, z) > 0.12) { r.scr = 0; this.steer(r, dt, L, null, x, z, 0.8, 0.1); return; }
            r.vx = r.vz = 0; r.scr = 1; r.yaw += angDiff(r.yaw, b + Math.PI) * Math.min(1, dt * 8);
            if (Math.random() < dt * 2.5) G.combat.spark(r.x - Math.sin(b) * 0.35, 0.35, r.z - Math.cos(b) * 0.35, Math.sin(b), Math.cos(b), 0xffb050, 2, 'surface', 2);
            return;
          }
          this.steer(r, dt, L, far ? 'tower' : null, h.x + Math.cos(a) * 3.4, h.z + Math.sin(a) * 3.2, 0.7, 0.4);
          return;
        }
        this.steer(r, dt, L, null, h.x + Math.cos(a) * 4, h.z + Math.sin(a) * 3, 0.6, 0.5);
        return;
      }
      default: this.steer(r, dt, L, null);
    }
  }
  // A spot 3.5-5 m from the relay that Purr can't see (behind a fence or house), if there is one.
  coverNear(rel, r) {
    const G = this.G, p = G.purr, L = G.layer('surface');
    if (p.layer !== 'surface') return null;
    for (let k = 0; k < 10; k++) {
      const a = r.slot + k * 0.63, d = rand(3.5, 5), x = rel.x + Math.sin(a) * d, z = rel.z + Math.cos(a) * d;
      if (L.free(x, z, 0.3) && !G.sight.see(p.x, p.z, x, z, 'surface', false)) return { x, z };
    }
    return null;
  }
  nearestGrate(r) {
    let best = this.G.grates[0], bd = 1e9;
    for (const g of this.G.grates) { const d = dist2(g.x, g.z, r.x, r.z); if (d < bd) { bd = d; best = g; } }
    return best;
  }

  // ------------------------------------------------------------ rendering
  // Only rats the camera can see are drawn (with a margin for their shadows and the camera's own movement). Near the
  // camera on computers they get the full sculpt (up to 24 at once, within 17 m), otherwise the light one (at that size
  // the two look alike); their shadows only on High.
  render() {
    const G = this.G, R = G.R, layer = G.st.layer, vis = G.settings.bigCreatures ? 1.5 : 1;
    const shadows = R.q >= 2 && R.r.shadowMap.enabled, cam = R.camera, cp = cam.position;
    cam.updateMatrixWorld();
    _fr.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const t of TYPES) {
      const L = this.lite[t], F = this.inst[t];
      L.begin(); L.mesh.castShadow = shadows;
      if (F) { F.begin(); F.mesh.castShadow = shadows; }
      if (this.gear[t]) this.gear[t].mesh.castShadow = shadows;
    }
    for (const t of TYPES) { this.glow[t].begin(); if (this.gear[t]) this.gear[t].begin(); }
    this.dish.begin(); this.aura.begin(); this.mark.begin(); this.loot.begin();
    const night = layer === 'sewer' ? 0.5 : R.winBoost, mk = 0.12 + 0.6 * night;
    let nFull = 0;
    for (const r of this.list) {
      if (r.dead || r.layer !== layer || r.followT > 0 || (G.meet.on && G.meet.hide(r))) continue;
      const s = r.scale * vis * 0.8 * r.sv;
      _sp.center.set(r.x, r.cl ? r.cl.y : 0.2, r.z); _sp.radius = 0.6 * s + 1.2 + (shadows ? 0.8 : 0);
      if (!_fr.intersectsSphere(_sp)) continue;
      let y = 0;
      if (r.emergeT > 0) y = -0.4 * s * (r.emergeT / 0.6);
      if (layer === 'sewer') { r.wd = (r.wd || 0) + ((G.sew.inCanal(r.x, r.z) ? 1 : 0) - (r.wd || 0)) * 0.2; y -= 0.33 * r.wd; } // wading in a canal
      const sp = hyp(r.vx, r.vz);
      const bob = sp > 0.3 ? Math.abs(Math.sin(r.t * 20 + r.id)) * 0.035 * s : 0;
      let rx = 0, rz = 0, sxz = s, sy = s;
      if (r.state === 'chew' && sp < 0.5) { rx = Math.sin(r.t * 24) * 0.2; if (r.type === 'chewer') rz = Math.sin(r.t * 31) * 0.16; } // Chewers worry at the mast
      if (r.eatT > 0) rx = 0.25 + Math.sin(r.t * 20) * 0.15;
      if (r.bite > 0) rx = -0.45;
      if (sp > 0.3) { const b = Math.abs(Math.sin(r.t * 20 + r.id)) - 0.5; sy = s * (1 + 0.16 * b); sxz = s * (1 - 0.07 * b); } // gait squash & stretch
      if (r.hitT > 0) { const k = r.hitT / 0.12; sy *= 1 - 0.24 * k; sxz *= 1 + 0.16 * k; rx -= 0.4 * k; } // hit: flinch back and squash
      if (r.lunge > 0) { rx = -0.3; sy = s * 0.85; sxz = s * 1.1; }
      if (r.windT > 0) { rx = 0.18; sy = s * 0.82; sxz = s * 1.1; } // crouched to spring: the warning
      if (r.hopT > 0) y += Math.sin((r.hopT / 0.22) * Math.PI) * 0.06;
      if (r.sideT > 0) y += Math.sin((r.sideT / 0.16) * Math.PI) * 0.1;
      if (r.rear > 0 || r.freezeT > 0) { rx = -0.38; y += 0.05 * s; } // up on the hind legs, sniffing / startled
      else if (r.groom > 0) rx = 0.22 + Math.sin(r.t * 26) * 0.12; // grooming
      else if (r.scr > 0 && sp < 0.4) { rx = -0.55 + Math.sin(r.t * 27) * 0.2; y += 0.06 * s; } // (v58) up against a shut door, scratching
      if (r.hurt && sp > 0.3 && r.type !== 'guard') { rz += Math.sin(r.t * 10 + r.id) * 0.1; y += Math.abs(Math.sin(r.t * 10 + r.id)) * 0.03 * s; } // limping
      if (r.fuse > 0) { const k = (0.7 - r.fuse) / 0.7; sxz = s * (1 + k * 0.5); sy = s * (1 + k * 0.35); }
      if (r.stunT > 0) rz = Math.sin(r.t * 30) * 0.25;
      if (r.cling > 0) { y += 0.3 + G.purr.py; rx = -0.95 + Math.sin(r.t * 22) * 0.12; } // clinging to Purr's side, chewing
      if (r.ramW > 0) { rx = 0.3; sy = s * 0.8; sxz = s * 1.12; } // head down, about to ram
      else if (r.ramT > 0) { rx = 0.22; sy = s * 0.86; sxz = s * 1.1; }
      if (r.type === 'spitter' && r.bite > 0) { sy = s * 1.12; }
      let ry = r.yaw + (r.balkT > 0 ? Math.sin(r.t * 42) * 0.32 : 0); // (v58: shaking its head at a node's sound)
      if (r.cl) { // (v51) on the wall (out of it is +x): nose up, nose to the box while at work, nose down coming down
        const c = r.cl; y = c.y; ry = 0;
        if (c.ph === 'up') { rx = -1.5708; rz = -1.5708; } else if (c.ph === 'work') { rx = c.i ? 0 : Math.PI; rz = -1.5708 + Math.sin(r.t * 24) * 0.14; } else { rx = 1.5708; rz = -1.5708; }
        y += Math.sin(r.t * (c.ph === 'work' ? 30 : 16)) * 0.025;
      }
      if (r.airY > 0) { y += r.airY; rz += r.t * 14; } // knocked off the wall, tumbling down
      if (r.carry && r.carry.node) { // a stolen node in its teeth: under its head on the way down, ahead of it on the run
        if (r.cl) this.loot.push(r.x + 0.08, y - 0.3 * s - 0.2, r.z, Math.PI / 2, 0.7, 0, 0.2);
        else this.loot.push(r.x + Math.sin(r.yaw) * 0.42 * s, 0.22 + bob, r.z + Math.cos(r.yaw) * 0.42 * s, r.yaw, 0.7, 0.35);
      }
      const near = this.full && nFull < 24 && (r.x - cp.x) ** 2 + (r.z - cp.z) ** 2 + cp.y * cp.y < 289;
      if (near) nFull++;
      const inst = near ? this.inst[r.type] : this.lite[r.type];
      const i = inst.push(r.x, y + bob, r.z, ry, s, rx, rz, sxz, sy, sxz);
      if (r.hitT > 0) inst.rgb(i, 2.4, 2.4, 2.4);
      else if (r.fuse > 0) { const f = 1 + Math.max(0, Math.sin(r.t * 40)) * 0.9; inst.rgb(i, f * 0.9, f * 1.2, f * 0.7); } // a Bloater about to burst
      else if (r.buffed) inst.rgb(i, 1.45 * r.tr, 1.05 * r.tg, 0.7 * r.tb);
      else if (r.weak) inst.rgb(i, 0.85 * r.tr, 0.85 * r.tg, 0.9 * r.tb);
      else inst.rgb(i, r.tr, r.tg, r.tb);
      this.glow[r.type].push(r.x, y + bob, r.z, ry, s, rx, rz, sxz, sy, sxz);
      if (this.gear[r.type]) this.gear[r.type].push(r.x, y + bob, r.z, ry, s, rx, rz, sxz, sy, sxz);
      if ((G.mode === 'play' && !R.cinematic) || G.mode === 'over') this.mark.color(this.mark.push(r.x, 0.115, r.z, 0, (0.24 + 0.05 * night) * s), r.carry ? 0xffd000 : MARK[r.type], mk * (r.hitT > 0 ? 1.8 : 1));
      if (r.type === 'jammer') this.dish.push(r.x, y + 0.4 * s, r.z, r.deployed ? G.time * 6 : r.yaw, s * 1.3);
      if (r.buffed) this.aura.push(r.x, 0.04, r.z, 0, 0.5 * s + Math.sin(G.time * 6) * 0.04);
    }
    // (v51) nodes dropped by Snatchers: the box on the grass, a slow bob and a cyan disc under it
    if (layer === 'surface') for (const ln of G.lostNodes) {
      this.loot.push(ln.x, 0.2 + Math.sin(G.time * 3) * 0.04, ln.z, G.time * 0.9, 1);
      this.mark.color(this.mark.push(ln.x, 0.115, ln.z, 0, 0.55), PAL.cyan, 0.9 + 0.4 * Math.sin(G.time * 5));
    }
    // dying rats: 0.5 s of roll / squash, darkening as they sink
    keep(this.corpses, (c) => G.time - c.t0 < (c.T || 0.5));
    for (const c of this.corpses) {
      if (c.layer !== layer) continue;
      const k = (G.time - c.t0) / (c.T || 0.5), s = c.s * vis * 0.8, x = c.x + c.vx * k, z = c.z + c.vz * k, up = c.y0 * (1 - k * k) + Math.sin(Math.min(1, k * 1.6) * Math.PI) * 0.22 * s - 0.18 * k * k;
      if (c.vac) { // (v58) into a Rat Displacer: round and round it, faster and faster, drawn out long and thin, and gone
        const q = Math.min(1, k), e = Math.pow(q, 2.4), a = c.ra + 5.5 * q * q, d = c.rd * (1 - e), u = 1 - 0.9 * e, st = Math.sin(q * Math.PI);
        const l = [c.vac.x + Math.sin(a) * d, 0.03 + 0.34 * Math.sin(Math.min(1, q * 1.1) * Math.PI * 0.86), c.vac.z + Math.cos(a) * d, a + Math.PI + 0.5 * st, s, -0.5 * st, 0, s * u * (1 - 0.4 * st), s * u * (1 - 0.4 * st), s * u * (1 + 0.9 * st)];
        if (q < 1) { this.lite[c.type].rgb(this.lite[c.type].push(...l), 1, 1, 1); if (this.gear[c.type]) this.gear[c.type].push(...l); }
        continue;
      }
      _sp.center.set(x, 0.2, z); _sp.radius = 0.6 * s + 1.2;
      if (!_fr.intersectsSphere(_sp)) continue;
      const I = this.lite[c.type];
      const i = c.flat ? I.push(x, -0.02 - 0.05 * k, z, c.yaw, s, 0, 0, s * (1.35 + 0.1 * k), s * 0.22, s * (1.35 + 0.1 * k))
        : I.push(x, up, z, c.yaw + k * 1.5, s, -0.3 * k, k * 2.9, s * (1 + 0.15 * k), s * (1 - 0.45 * k), s * (1 + 0.15 * k));
      const d = 1 - 0.55 * k; I.rgb(i, d, d, d);
      if (this.gear[c.type]) this.gear[c.type].push(x, c.flat ? -0.02 : up, z, c.yaw + k * 1.5, s, -0.3 * k, c.flat ? 0 : k * 2.9, s, s * (c.flat ? 0.22 : 1 - 0.45 * k), s);
    }
    for (const t of TYPES) { this.lite[t].end(); if (this.inst[t]) this.inst[t].end(); }
    for (const t of TYPES) { this.glow[t].end(); if (this.gear[t]) this.gear[t].end(); }
    this.dish.end(); this.aura.end(); this.mark.end(); this.loot.end();
  }
}
export { pick, clamp, PAL };
