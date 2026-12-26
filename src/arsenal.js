// (v51, 21 Dec) The Gnawer arsenal (the owner's design and names): weapons and traps for the King, the Queen and their
// children: Rivet Gun, Tripwire Net, Flea Bomb, Grease Trap, Rat-a-Tat, Sludge Thrower, and their node-tech (upgraded)
// versions Volt Gun, Sensor Net, Nano Fleas, Grease Fire, Bomb Drone, Cryo Sludge: stronger, and aimed where Purr is
// heading. Each Royal carries its own kit (GNAW.kit); every GNAW.per nodes the rats wreck or carry down a grate, all
// their weapons go up a level (1 to 5, like Purr's). royals.js asks pick() for a move between its own attacks (the one
// it used longest ago, so it uses everything it has), runs it with run() and shows the weapon in the Royal's hand
// (propGeo); the shots, flea clouds, firecracker strings, drones, traps and puddles live here. Purr breaks drones, nets
// and the ice of a freeze only with the weapons GNAW.beat names (game.gearW says which weapon is hitting). Nothing is
// drawn on the floor as a warning (the owner's rule): moves give themselves away by sound and pose; traps are objects.
import { GNAW, KID } from './config.js';
import { SHARED } from './models.js';
import { bare } from './geo.js';
import { Inst } from './render.js';
import { rivetGeometry, canGeometry, crackerGeometry, fleaGeometry, droneGeometry, rotorGeometry, netSetGeometry, netDrapeGeometry, sensorGeometry, tubGeometry, slickGeometry, greaseRigGeometry, iceGeometry, dropGeometry, propGeometries } from './gnawgear.js';
import { dist2, rand, hyp, angDiff, segDist, keep } from './util.js';

const CYAN = 0x6fe8ff, SLUDGE = 0x4a3a1e, ICE = 0xcfe9f6, PI = Math.PI;
const SAY = { volt: 'STUNNED!', net: 'NETTED!', sensor: 'NETTED!', ice: 'FROZEN! WIGGLE FREE!', slow: 'SLOWED!', flea: 'FLEAS!', slide: 'SLIPPING!' };
const ROTORS = [[0.22, 0.18], [0.22, -0.18], [-0.22, 0.18], [-0.22, -0.18]];
// a firecracker string: six crackers (seven, eight at levels 3 and 5) 0.8 m apart, its fuse lit at the far end (past
// the last); they go off from there, one every GAP seconds
const crack = (i, n) => (i - (n - 1) / 2) * 0.8, FUSE = 0.6, GAP = 0.16;
const hash = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

export class Arsenal {
  constructor(G) {
    this.G = G;
    const P = G.R.fx, lit = SHARED.lit, I = (geo, n, shadow) => new Inst(bare(geo), lit, n, P, { shadow });
    this.i = {
      rivet: I(rivetGeometry(false), 48, true), volt: I(rivetGeometry(true), 16, true),
      flea: I(canGeometry(false), 12, true), nano: I(canGeometry(true), 12, true), speck: I(fleaGeometry(false), 260), nspeck: I(fleaGeometry(true), 260),
      cracker: I(crackerGeometry(), 84, true), drone: I(droneGeometry(), 7, true), rotor: I(rotorGeometry(), 28),
      net: I(netSetGeometry(), 12), drape: I(netDrapeGeometry(), 3, true), sensor: I(sensorGeometry(), 12, true),
      tub: I(tubGeometry(), 12, true), slick: I(slickGeometry(), 12), rig: I(greaseRigGeometry(), 12, true),
      ice: I(iceGeometry(), 2, true), drop: I(dropGeometry(0x3d2e18), 60), icy: I(dropGeometry(ICE), 60),
    };
    this.props = propGeometries(); Object.values(this.props).flat().forEach(bare);
    this.reset();
  }
  reset() { this.shots = []; this.lobs = []; this.traps = []; this.pools = []; this.drops = []; this.clouds = []; this.strings = []; this.drones = []; this.sayT = {}; this.biteT = 0; this.buzzT = 0; }

  // ------------------------------------------------------------ what the Gnawers have
  // Royal b's kit, in the order of GNAW.kinds: 0 nothing, 1 the junk version, 2 the upgraded one, 3 both
  kit(b) { return GNAW.kit[b.child ? 'c' + b.child : b.kind]; }
  // the Gnawers' weapon level less one (0 to 4): up one for every GNAW.per nodes lost
  lv() { return Math.min(4, Math.floor((this.G.st.taken || 0) / GNAW.per)); }
  // a level's damage, time-between-moves and effect factors; extra rivets, crackers and drone drops (levels 3 and 5)
  D() { return 1 + GNAW.up.dmg * this.lv(); }
  C() { return 1 - GNAW.up.cd * this.lv(); }
  E() { return 1 + GNAW.up.fx * this.lv(); }
  N() { return this.lv() >> 1; }
  // A node wrecked, or carried down a grate: every GNAW.per of them, the Gnawers' weapons go up a level.
  nodeTaken() {
    const G = this.G, s = G.st, l = this.lv();
    s.taken = (s.taken || 0) + 1;
    if (this.lv() > l) G.toast(`GNAWER WEAPONS: LEVEL ${this.lv() + 1}`, 'bad');
    G.lootTip();
  }

  // ------------------------------------------------------------ the Royals' moves
  // A weapon or a trap for Royal b if one it carries is ready and fits the distance: of those, the one it used longest
  // ago (so the King and the Queen use everything, not just a favourite). True when it started (b.act).
  pick(b, dP, see) {
    const G = this.G, R = G.royals, cd = b.cd, p = G.purr;
    if (cd.wpn > 0) return false;
    const k0 = b.child ? KID.rest : 1, mul = R.mul(b) * this.C(), W = R.W() * (b.child ? KID.warn : 1), kit = this.kit(b), used = b.used || (b.used = {}), alt = b.alt || (b.alt = {});
    const lob = () => G.sight.canThrow(b.x, b.z, p.x, p.z, b.layer);
    const fits = (k, t) => k === 'gun' ? see && dP > 4 && dP < (t > 1 ? 20 : 16)
      : k === 'flea' ? dP > 5 && dP < 15 && lob()
        : k === 'crackers' ? (t > 1 ? dP < GNAW.drone.range && !this.drones.some((d) => d.by === b) : dP > 3 && dP < 12 && lob())
          : k === 'sludge' ? see && dP < 7.5 * this.E()
            : dP > 3.5 && dP < 14 && this.traps.filter((q) => q.by === b && !q.sprung && !q.dead).length < GNAW.perBoss; // traps
    let k = null, t = 0, u = 1e9;
    for (let i = 0; i < 6; i++) {
      const kk = GNAW.kinds[i], v = kit[i], trap = kk === 'net' || kk === 'grease';
      if (!v || (trap ? cd.trap : cd[kk]) > 0) continue;
      let tt = v < 3 ? v : alt[kk] ? 2 : 1; // both versions: they take turns (the other one if this one doesn't fit)
      if (!fits(kk, tt)) { if (v < 3 || !fits(kk, (tt = 3 - tt))) continue; }
      const uu = used[kk] ?? -Math.random();
      if (uu < u) { u = uu; k = kk; t = tt; }
    }
    if (!k) return false;
    used[k] = G.time; if (kit[GNAW.kinds.indexOf(k)] === 3) alt[k] = t < 2;
    cd.wpn = GNAW.cd.wpn * k0 * this.C();
    if (k === 'net' || k === 'grease') { cd.trap = GNAW.cd.trap * mul; return R.startAct(b, 'w_trap', 0.55 * W, { k, tr: t }); }
    cd[k] = GNAW.cd[k] * mul;
    if (k === 'sludge') G.S.hiss(); else if (k === 'crackers' && t < 2) G.S.fuse(); else G.S.growl();
    return R.startAct(b, 'w_' + k, { gun: 0.5, flea: 0.6, crackers: 0.6, sludge: 0.42 }[k] * (t > 1 ? 1.12 : 1) * W, { tr: t, up: 1, danger: true });
  }
  // where the weapon hand is: where it was drawn last, or (out of sight) near enough in front of the shoulder
  hand(b) { const e = b.m.held.matrixWorld.elements; if (b.m.held.visible && b.layer === this.G.st.layer && dist2(e[12], e[14], b.x, b.z) < 4) return { x: e[12], y: e[13], z: e[14] }; const s = b.child ? KID.size : 1, f = 0.6 * s; return { x: b.x + Math.sin(b.yaw) * f, z: b.z + Math.cos(b.yaw) * f, y: (b.kind === 'king' ? 1.45 : 1.1) * s }; }
  // the weapon to show in Royal b's hand (royals.js render), or null
  propGeo(b) {
    const a = b.act, k = a && a.kind.startsWith('w_') ? a.kind.slice(2) : '';
    return k && k !== 'trap' ? this.props[k][a.tr - 1] : null;
  }
  // One step of Royal b's weapon move a (royals.js runAct); a.t has already grown.
  run(b, a, dt, dP, onLayer) {
    const G = this.G, R = G.royals, p = G.purr, ly = b.layer, L = R.L(b), two = a.tr > 1;
    const face = (x, z, k = 10) => { b.yaw += angDiff(b.yaw, Math.atan2(x - b.x, z - b.z)) * Math.min(1, dt * k); };
    const dmg = (k) => R.dmg(b, GNAW.dmg[k] * this.D());
    switch (a.kind) {
      case 'w_gun': { // rusty rivets in a fan at where he is (3, 4 at level 3, 5 at level 5); Volt Gun: a charged rivet (two when enraged) where he's going
        const kid = !!b.child, v = two ? (kid ? 34 : 26) : kid ? 30 : 21, aim = kid ? R.meetAt(b.x, b.z, v, L, Math.max(0, a.T - a.t)) : two ? R.lead(0.45, 5, L) : { x: p.x, z: p.z }; // (v63, the owner: the children fire bursts, faster and closer together, at where he will really be)
        face(aim.x, aim.z, kid ? 18 : 12);
        if (two && Math.random() < dt * 20) { const h = this.hand(b); G.combat.glow(h.x, h.y, h.z, CYAN, 0.15 + (0.3 * a.t) / a.T, ly); }
        if (a.t < a.T) return;
        const h = this.hand(b);
        if (two) {
          for (let i = 0; i < (kid || b.phase >= 2 ? 2 : 1); i++) this.shoot('volt', h, kid ? Math.atan2(aim.x - h.x, aim.z - h.z) + (i - 0.5) * 0.05 : i ? Math.atan2(p.x - h.x, p.z - h.z) : Math.atan2(aim.x - h.x, aim.z - h.z), v, dmg('volt'), ly, 20);
          G.combat.glow(h.x, h.y, h.z, CYAN, 0.7, ly); G.S.zap();
        } else {
          const a0 = Math.atan2(aim.x - h.x, aim.z - h.z), n = 3 + this.N(), e = kid ? 0.01 : 0.04;
          for (let i = 0; i < n; i++) this.shoot('rivet', h, a0 + (i - (n - 1) / 2) * (kid ? 0.04 : 0.17) + rand(-e, e), v, dmg('rivet'), ly, 16);
          G.combat.burst(h.x, h.y, h.z, 0x8a6a4a, 5, ly, 2); G.S.bonk();
        }
        if (kid && (a.n = (a.n ?? (two ? 2 : 3)) - 1) > 0) { a.t = a.T - (two ? 0.34 : 0.24); return; }
        R.recover(b, 0.35, 1);
        return;
      }
      case 'w_flea': { // a punched tin can of flea-ridden fluff near him; Nano Fleas: a canister (two when enraged) where he's going
        face(p.x, p.z, 8);
        if (a.t < a.T) return;
        const h = this.hand(b);
        for (let i = 0; i < (b.child || (two && b.phase >= 2) ? 2 : 1); i++) {
          const e = b.child && !i ? R.lead(0.9, 12, L) : p, q = two ? (i ? { x: p.x, z: p.z } : b.child ? e : R.lead(0.85, 5, L)) : R.near(e.x, e.z, 0.6, 1.8, L), T = (two ? 0.8 : 0.95) + i * 0.15;
          this.lobs.push({ kind: two ? 'nano' : 'flea', x0: h.x, z0: h.z, y0: h.y, x1: q.x, z1: q.z, x: h.x, z: h.z, y: h.y, t: 0, T, layer: ly, spin: rand(0, 6), dmg: dmg('bite') });
          G.combat.mark(q.x, q.z, (two ? 3 : 2.25) * this.E(), T, 0, ly, false); // unseen: it only times Purr's Reflex dodge
        }
        G.S.whoosh();
        R.recover(b, 0.45, 1);
        return;
      }
      case 'w_crackers': {
        face(p.x, p.z, 8);
        if (two && Math.random() < dt * 12) { const h = this.hand(b); G.combat.glow(h.x, h.y + 0.2, h.z, 0x7dffa0, 0.12, ly); }
        if (a.t < a.T) return;
        const h = this.hand(b);
        if (two) { // Bomb Drone: held up while its rotors spin up, then it lifts off after him
          this.drones.push({ by: b, x: h.x, z: h.z, y: h.y + 0.2, layer: ly, phase: 'up', t: 0, drops: 0, max: GNAW.drone.drops + this.N(), dropT: 0, hp: GNAW.hp.drone, maxHp: GNAW.hp.drone, yaw: b.yaw, spin: 0, isGear: true, gk: 'drone', radius: 0.45, dmg: dmg('bang'), dive: dmg('dive'), lost: 0 });
          G.S.whoosh();
        } else { const q = b.child ? R.lead(0.75, 9, L) : R.lead(0.6, 4, L); this.throwString(h, q.x, q.z, ly, dmg('bang'), false); } // Rat-a-Tat: lit and thrown across his path
        R.recover(b, 0.45, 1);
        return;
      }
      case 'w_sludge': { // a sweep of sludge that slows him and leaves puddles; Cryo Sludge: icy slush that freezes his paws
        if (a.step === 'wind') {
          face(p.x, p.z, 10);
          if (a.t >= a.T) { a.step = 'spray'; a.t = 0; a.T = 1.2; a.a0 = Math.atan2(p.x - b.x, p.z - b.z); a.dir = Math.random() < 0.5 ? 1 : -1; a.tick = 0; a.hits = 0; }
          return;
        }
        const ang = a.a0 + a.dir * (-0.6 + 1.2 * Math.min(1, a.t / a.T)), sx = Math.sin(ang), sz = Math.cos(ang), h = this.hand(b), E = this.E();
        b.yaw = ang;
        G.S.spray();
        for (let k = 0; k < (G.R.q ? 3 : 2) && this.drops.length < 60; k++) { // gobs of sludge (or slush), and a wet mist
          const v = rand(6, 9), j = rand(-0.14, 0.14);
          this.drops.push({ x: h.x, y: h.y * 0.8, z: h.z, vx: (sx + sz * j) * v, vy: rand(0.5, 2.2), vz: (sz - sx * j) * v, layer: ly, ice: two });
        }
        if (Math.random() < 0.5 && G.combat.parts.length < 660) G.combat.parts.push({ x: h.x + sx, y: h.y * 0.7, z: h.z + sz, vx: sx * 4, vy: rand(0.2, 0.8), vz: sz * 4, t: rand(0.5, 0.8), T: 0.8, c: two ? 0x9fb8c4 : 0x3a2a14, s: rand(0.08, 0.12), layer: ly, smoke: true });
        if (two && Math.random() < dt * 20) G.combat.glow(h.x + sx * rand(1, 4), rand(0.3, 1), h.z + sz * rand(1, 4), 0xe8f8ff, 0.08, ly); // frost glinting in the spray
        if ((a.tick -= dt) <= 0) {
          a.tick = 0.15;
          const d = rand(2, 6.5) * E, x = b.x + sx * d, z = b.z + sz * d, T = (two ? 6 : 4.5) * E;
          if (!L.blocked(x, z)) { G.combat.decal(x, z, two ? ICE : SLUDGE, 0.65, T, ly, 'splat'); this.pools.push({ kind: two ? 'ice' : 'sludge', x, z, r: 0.75, t: T, layer: ly }); }
          const rx = p.x - b.x, rz = p.z - b.z;
          if (onLayer && hyp(rx, rz) < 7 * E && Math.abs(angDiff(ang, Math.atan2(rx, rz))) < 0.32 && G.sight.see(b.x, b.z, p.x, p.z, ly)) {
            G.nibblePurr(dmg('sludge')); this.status('slow', 2.2 * E);
            if (two && ++a.hits >= 3 && !(p.trapT > 0)) { this.hold('ice', GNAW.hold.ice * E); a.hits = -99; G.S.squash(); }
          }
        }
        if (a.t >= a.T) R.recover(b, 0.4);
        return;
      }
      case 'w_trap': { // a trap tossed into his way: junk ones somewhere between them, node-tech ones where he's going
        face(p.x, p.z, 8);
        if (a.t < a.T) return;
        let q;
        if (two) { q = R.lead(1.6, b.child ? 12 : 6, L); if (dist2(q.x, q.z, p.x, p.z) < 2) q = R.lead(2.4, 8, L); }
        else { const f = rand(0.55, 0.85), lat = rand(-1.6, 1.6), dx = p.x - b.x, dz = p.z - b.z, d = hyp(dx, dz) || 1; q = { x: b.x + dx * f - (dz / d) * lat, z: b.z + dz * f + (dx / d) * lat }; }
        if (!L.free(q.x, q.z, a.k === 'grease' ? 0.9 : 0.45)) q = R.near(q.x, q.z, 0.5, 2.2, L);
        this.addTrap(a.k, a.tr, b, q.x, q.z, ly);
        R.recover(b, 0.35);
        return;
      }
    }
  }
  shoot(kind, h, a, speed, dmg, layer, range) {
    this.shots.push({ kind, x: h.x, z: h.z, y: h.y * 0.85, vx: Math.sin(a) * speed, vz: Math.cos(a) * speed, a, life: range / speed, dmg, layer, spin: rand(0, 6), warned: false });
  }
  // A Rat-a-Tat string: thrown by hand (or dropped by a drone) to land across his path, and lit
  throwString(h, x, z, layer, dmg, drop) {
    const p = this.G.purr, v = hyp(p.vx, p.vz);
    let ux, uz;
    if (v > 1) { ux = -p.vz / v; uz = p.vx / v; } else { const dx = x - h.x, dz = z - h.z, d = hyp(dx, dz) || 1; ux = -dz / d; uz = dx / d; }
    const T = drop ? 0.45 : 0.75, n = 6 + this.N();
    this.lobs.push({ kind: 'crackers', x0: h.x, z0: h.z, y0: h.y, x1: x, z1: z, x: h.x, z: h.z, y: h.y, t: 0, T, layer, spin: rand(0, 6), ux, uz, dmg, drop, n });
    this.G.combat.mark(x, z, (n - 1) * 0.4 + 0.2, T + FUSE, 0, layer, false); // Reflex: it goes off once the fuse burns down
  }
  addTrap(k, tr, by, x, z, layer) {
    const G = this.G, p = G.purr, kind = tr > 1 ? (k === 'net' ? 'sensor' : 'gfire') : k, h = this.hand(by), live = this.traps.filter((t) => t.layer === layer && !t.sprung && !t.dead);
    if (live.length >= GNAW.traps) live[0].dead = true;
    const E = this.E(), D = this.D(), t = { kind, x, z, x0: h.x, z0: h.z, y0: h.y, fly: 0.45, arm: 0.7, life: GNAW.life, layer, by, ry: rand(0, 6.28), R: kind === 'net' ? 0.95 : 2 * E, spread: 0, E, slide: 1.2 * E };
    if (kind === 'net') Object.assign(t, { dmg: G.royals.dmg(by, GNAW.dmg.net * D), hp: GNAW.hp.net, maxHp: GNAW.hp.net, isGear: true, gk: 'net', radius: 0.4 });
    if (kind === 'sensor') Object.assign(t, { ry: Math.atan2(p.x - x, p.z - z), R: 3, dmg: G.royals.dmg(by, GNAW.dmg.sensor * D), shots: 2 + (this.lv() > 2), rearm: 0, blink: 0, hp: GNAW.hp.sensor, maxHp: GNAW.hp.sensor, isGear: true, gk: 'sensor', sensor: true, radius: 0.3 });
    if (kind === 'gfire') t.fire = G.royals.dmg(by, GNAW.dmg.fire * D);
    this.traps.push(t);
    G.S.whoosh();
  }
  // Purr's own Dynamite clears traps it goes off beside.
  blast(x, z, r, layer) {
    for (const t of this.traps) if (!t.sprung && t.layer === layer && dist2(t.x, t.z, x, z) < (r + (t.kind === 'grease' || t.kind === 'gfire' ? 1.5 : 0)) ** 2) { t.dead = true; this.G.combat.burst(t.x, 0.2, t.z, 0x8a9098, 8, layer, 4); }
  }
  // Purr hit by one of the moves: what it does to him, and a pop-up (not more than one of a kind every 3 s)
  status(k, T = 0) {
    const G = this.G, p = G.purr;
    if (k === 'slow') p.slowT = Math.max(p.slowT || 0, T);
    if (G.time > (this.sayT[k] || 0)) { this.sayT[k] = G.time + 3; G.toast(SAY[k], 'bad'); }
  }
  hold(k, T) {
    const p = this.G.purr;
    p.trapT = Math.max(p.trapT || 0, T); p.trapK = k; p.vx = p.vz = 0; p.slideT = 0;
    if (k === 'ice') p.iceT = T; // the whole freeze: the ice's health (GNAW.hp.ice) melts away over it
    this.status(k);
  }
  spring(t) { // a Tripwire Net: the net drops over him
    const G = this.G, p = G.purr;
    t.sprung = true; t.x = p.x; t.z = p.z;
    G.hurtPurr(t.dmg, t.x, t.z, 'net');
    this.hold('net', (t.hold = GNAW.hold.net * t.E));
    G.S.whoosh(); G.combat.burst(t.x, 0.6, t.z, 0x6f6a48, 10, t.layer, 2.5); G.shake(0.18);
  }
  // Can the weapon hitting now (game.gearW, set by combat.js) break this drone, net or ice? (the owner's rules: GNAW.beat)
  can(gk) { const G = this.G, w = G.gearW, need = w && GNAW.beat[gk][w]; return !!need && (G.up.weapons[w] || 0) >= need; }
  // Purr's weapons hit a drone, a Tripwire Net or a Sensor Net (game.js damageEnemy)
  damage(e, dmg) {
    if (e.dead || e.hp <= 0 || !this.can(e.gk)) return;
    e.hp -= dmg; e.hitT = 0.12;
    this.G.combat.spark(e.x, e.y || 0.15, e.z, 0, 0, 0xd5dbe2, 3, e.layer, 2);
    if (e.hp > 0) return;
    if (e.phase) this.droneBlast(e, false);
    else { e.dead = true; this.G.combat.burst(e.x, 0.15, e.z, 0x8a9098, 10, e.layer, 3); if (e.sensor) this.G.combat.burst(e.x, 0.2, e.z, 0xff3a2a, 4, e.layer, 2); this.G.S.bonk(); }
  }
  // the drones and nets near (x, z) on the layer that the weapon firing now can break, for it to aim at (game.js enemiesNear)
  addTargets(x, z, r, layer, out) {
    if (!this.G.gearW) return;
    if (this.can('drone')) for (const d of this.drones) if (d.layer === layer && !d.dead && d.phase !== 'up' && dist2(d.x, d.z, x, z) < (r + 0.45) ** 2) out.push(d);
    const net = this.can('net'), sen = this.can('sensor');
    if (net || sen) for (const t of this.traps) if ((t.sensor ? sen : t.kind === 'net' && net && !t.sprung) && !t.dead && t.fly <= 0 && t.layer === layer && dist2(t.x, t.z, x, z) < (r + 0.4) ** 2) out.push(t);
  }
  // Purr frozen to the ground: his Laser Pointer (above level 3) fires at the ice round his paws and melts some of its
  // health (GNAW.hp.ice) at once; true when it did (combat.js fire)
  melt(dmg) {
    const G = this.G, p = G.purr, C = G.combat;
    if (!(p.trapK === 'ice' && p.trapT > 0) || !this.can('ice')) return false;
    p.trapT -= (dmg / GNAW.hp.ice) * p.iceT;
    const x = p.x + Math.sin(p.yaw) * 0.25, z = p.z + Math.cos(p.yaw) * 0.25;
    C.beams.push({ x0: p.x, y0: 0.5, z0: p.z, x1: x, y1: 0.04, z1: z, t: 0.2, T: 0.2, c: 0xff2a3c, w: 0.09, layer: p.layer });
    C.burst(x, 0.1, z, 0xe8f6ff, 8, p.layer, 2.5); C.glow(x, 0.08, z, 0xff3a2a, 0.5, p.layer);
    for (let k = 0; k < 6 && C.parts.length < 640; k++) C.parts.push({ x: p.x + rand(-0.4, 0.4), y: 0.15, z: p.z + rand(-0.4, 0.4), vx: rand(-0.2, 0.2), vy: rand(0.8, 1.6), vz: rand(-0.2, 0.2), t: rand(0.6, 1), T: 1, c: 0xdfe8ee, s: rand(0.18, 0.3), layer: p.layer, smoke: true }); // steam
    if (p.trapT <= 0) { p.trapT = 0; p.trapK = null; C.burst(p.x, 0.2, p.z, ICE, 12, p.layer, 3.5); G.S.splat(); }
    return true;
  }
  droneBlast(d, dive) {
    const G = this.G, C = G.combat, p = G.purr, y = Math.max(0.3, d.y);
    d.dead = true;
    C.burst(d.x, y, d.z, 0xff9a30, 22, d.layer, 6); C.burst(d.x, y, d.z, 0x4a4542, 8, d.layer, 3); C.burst(d.x, y, d.z, CYAN, 8, d.layer, 4);
    for (let k = 0; k < 5 && C.flashes.length < 56; k++) C.flashes.push({ x: d.x + rand(-0.6, 0.6), y: y * 0.5 + 0.2, z: d.z + rand(-0.6, 0.6), r: rand(0.6, 1.1), t: 0.5, T: 0.5, seed: Math.random(), layer: d.layer });
    if (G.R.boomLight && d.layer === G.st.layer) G.R.boomLight(d.x, y, d.z, 6);
    G.S.boom(); G.shake(dive ? 0.35 : 0.2);
    if (dive && p.layer === d.layer && dist2(p.x, p.z, d.x, d.z) < 2.5 * 2.5) G.hurtPurr(d.dive, d.x, d.z, 'drone');
    if (!dive) C.decal(d.x, d.z, 0x140a05, 0.9, 4, d.layer, 'splat');
  }
  // one cracker of string s going off
  bang(s, i) {
    const G = this.G, C = G.combat, p = G.purr, o = crack(i, s.n), x = s.x + s.ux * o, z = s.z + s.uz * o;
    C.burst(x, 0.15, z, 0xffd070, 10, s.layer, 4); C.burst(x, 0.2, z, 0xc4231a, 6, s.layer, 3); C.burst(x, 0.3, z, 0x6e655c, 3, s.layer, 1.5);
    if (C.flashes.length < 56) C.flashes.push({ x, y: 0.2, z, r: rand(0.35, 0.5), t: 0.25, T: 0.25, seed: Math.random(), layer: s.layer });
    C.decal(x, z, 0x140a05, 0.35, 5, s.layer, 'splat');
    G.S.crack();
    if (p.layer === s.layer && G.mode === 'play' && p.pounceT <= 0 && p.dodgeT <= 0 && !(p.iframe > 0.2) && dist2(p.x, p.z, x, z) < 1.5 * 1.5) {
      G.nibblePurr(s.dmg); // no safe time between bangs: standing in the middle of a string, three of them get him
      const dx = p.x - x, dz = p.z - z, l = hyp(dx, dz) || 1; p.vx += (dx / l) * 2.2; p.vz += (dz / l) * 2.2;
    }
  }

  // ------------------------------------------------------------ update
  update(dt) {
    const G = this.G, p = G.purr, C = G.combat, play = G.mode === 'play';
    for (const q of this.shots) { // rivets: a hit on Purr (a Volt Gun rivet stuns him), or a clatter on a wall
      q.life -= dt; q.spin += dt * 18;
      const ox = q.x, oz = q.z;
      let nx = ox + q.vx * dt, nz = oz + q.vz * dt;
      const w = G.sight.hit(ox, oz, nx, nz, q.layer);
      if (w >= 0) { const k = w / (hyp(nx - ox, nz - oz) || 1); nx = ox + (nx - ox) * k; nz = oz + (nz - oz) * k; }
      // Reflex can dodge a shot: a fifth of a second out
      if (!q.warned && p.layer === q.layer && segDist(p.x, p.z, ox, oz, ox + q.vx * 0.2, oz + q.vz * 0.2) < 0.6) { q.warned = true; G.reflex(ox, oz); }
      if (p.layer === q.layer && p.py < 0.9 && segDist(p.x, p.z, ox, oz, nx, nz) < 0.5) {
        q.dead = true;
        if (G.hurtPurr(q.dmg, ox, oz, q.kind) && q.kind === 'volt') { this.hold('volt', GNAW.hold.volt * this.E()); G.S.zap(); }
        C.spark(nx, 0.6, nz, -q.vx, -q.vz, q.kind === 'volt' ? 0xbff6ff : 0xd09060, 5, q.layer, 3);
        continue;
      }
      if (C.beams.length < 1900) C.beams.push({ x0: ox, y0: q.y, z0: oz, x1: nx, y1: q.y, z1: nz, t: 0.08, T: 0.08, c: q.kind === 'volt' ? 0x9ff4ff : 0xc88a58, w: q.kind === 'volt' ? 0.04 : 0.025, layer: q.layer }); // a faint streak
      if (q.kind === 'volt' && Math.random() < dt * 25) C.arc(nx, q.y, nz, nx + rand(-0.4, 0.4), q.y + rand(-0.3, 0.3), nz + rand(-0.4, 0.4), CYAN);
      q.x = nx; q.z = nz;
      if (w >= 0 || q.life <= 0) { q.dead = true; C.spark(nx, 0.6, nz, -q.vx, -q.vz, q.kind === 'volt' ? 0xbff6ff : 0xd09060, 4, q.layer, 2.5); G.S.nibble(); }
    }
    keep(this.shots, (q) => !q.dead);
    for (const o of this.lobs) { // flea cans, canisters and firecracker strings in flight
      o.t += dt; o.spin += dt * 11;
      const k = Math.min(1, o.t / o.T);
      o.x = o.x0 + (o.x1 - o.x0) * k; o.z = o.z0 + (o.z1 - o.z0) * k; o.y = o.drop ? o.y0 * (1 - k * k) + 0.04 : o.y0 * (1 - k) + Math.sin(k * PI) * 2.8 + 0.06;
      if (k < 1) continue;
      o.dead = true;
      if (o.kind === 'crackers') { this.strings.push({ x: o.x1, z: o.z1, ux: o.ux, uz: o.uz, t: 0, next: 0, n: o.n, layer: o.layer, dmg: o.dmg }); G.S.bonk(); continue; }
      const nano = o.kind === 'nano', E = this.E();
      C.burst(o.x1, 0.3, o.z1, nano ? 0x8a949e : 0x9c968a, 8, o.layer, 3); C.burst(o.x1, 0.5, o.z1, nano ? 0x5a6068 : 0x6a5a44, 6, o.layer, 2);
      G.S.splat();
      this.clouds.push({ nano, x: o.x1, z: o.z1, r: (nano ? 3 : 2.25) * E, ft: 3 * E, sp: 2 * E, t: 4, T: 4, layer: o.layer, dmg: o.dmg, seed: Math.random() * 99 });
    }
    keep(this.lobs, (o) => !o.dead);
    for (const s of this.strings) { // a lit string: the fuse fizzes, then the crackers go off one after another
      s.t += dt;
      if (s.t < FUSE) { const f = 1 - s.t / FUSE, o = crack(s.n - 1, s.n) + 0.8 * f; if (Math.random() < dt * 40) C.spark(s.x + s.ux * o, 0.05, s.z + s.uz * o, rand(-1, 1), rand(-1, 1), 0xffd070, 1, s.layer, 1.5); if (Math.random() < dt * 4) G.S.fuse(); continue; }
      while (s.next < s.n && s.t >= FUSE + s.next * GAP) { this.bang(s, s.n - 1 - s.next); s.next++; }
      if (s.next >= s.n) s.dead = true;
    }
    keep(this.strings, (s) => !s.dead);
    for (const c of this.clouds) { // flea clouds: fleas get in his fur (Nano Fleas drift after him and bite)
      c.t -= dt;
      if (c.nano && p.layer === c.layer) { const dx = p.x - c.x, dz = p.z - c.z, d = hyp(dx, dz); if (d > 0.3) { const s = Math.min(d, c.sp * dt) / d; c.x += dx * s; c.z += dz * s; } }
      if (c.layer === G.st.layer && Math.random() < dt * 14 && C.parts.length < 600) { const a = rand(0, 6.28), r = Math.sqrt(Math.random()) * c.r * 0.8; C.parts.push({ x: c.x + Math.sin(a) * r, y: rand(0.2, 1.2), z: c.z + Math.cos(a) * r, vx: rand(-0.2, 0.2), vy: rand(0, 0.2), vz: rand(-0.2, 0.2), t: rand(0.8, 1.3), T: 1.3, c: c.nano ? 0x40484e : 0x3a2e22, s: rand(0.28, 0.45), layer: c.layer, smoke: true }); }
      if (c.nano && Math.random() < dt * 40) C.glow(c.x + rand(-c.r, c.r) * 0.7, rand(0.3, 1.4), c.z + rand(-c.r, c.r) * 0.7, 0xbff4ff, 0.06, c.layer);
      if (play && p.layer === c.layer && p.pounceT <= 0 && dist2(p.x, p.z, c.x, c.z) < c.r * c.r) {
        if (!(p.fleaT > 0)) this.status('flea');
        p.fleaT = Math.max(p.fleaT, c.ft);
        if (c.nano) { p.biteT = 4; p.biteDmg = c.dmg; }
      }
    }
    keep(this.clouds, (c) => c.t > 0);
    if (p.biteT > 0) { p.biteT -= dt; if ((this.biteT -= dt) <= 0) { this.biteT = 0.5; G.nibblePurr(p.biteDmg); } } // robot fleas biting
    for (const d of this.drones) { // Bomb Drones: up, over to him, a string dropped every 3 s three times, then the dive
      d.t += dt; d.spin += dt * 70; d.hitT = Math.max(0, (d.hitT || 0) - dt);
      const on = p.layer === d.layer;
      if (d.phase === 'up') { d.y += (3.2 - d.y) * Math.min(1, dt * 2.5); if (d.t > 0.7) { d.phase = 'fly'; d.t = 0; } }
      else if (d.phase === 'dive') {
        const k = Math.min(1, d.t / 0.55);
        d.x = d.x0 + (d.tx - d.x0) * k; d.z = d.z0 + (d.tz - d.z0) * k; d.y = d.y0 * (1 - k * k) + 0.3 * k * k;
        if (k >= 1) this.droneBlast(d, true);
      } else {
        const dx = (on ? p.x : d.x) - d.x, dz = (on ? p.z : d.z) - d.z, dd = hyp(dx, dz), sp = d.phase === 'fly' ? 7 : 4.5;
        if (dd > 0.05) { const s = Math.min(dd, sp * dt) / dd; d.x += dx * s; d.z += dz * s; d.yaw += angDiff(d.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 4); }
        d.y += (3.2 + Math.sin(d.t * 3) * 0.08 - d.y) * Math.min(1, dt * 3);
        if (d.phase === 'fly' && dd < 1.6) { d.phase = 'hover'; d.dropT = 0.5; }
        if (d.phase === 'hover' && on && play && (d.dropT -= dt) <= 0) {
          if (d.drops < d.max) { d.drops++; d.dropT = GNAW.drone.every; const q = G.royals.lead(0.5, 3, G.layer(d.layer)); this.throwString({ x: d.x, z: d.z, y: d.y - 0.1 }, q.x, q.z, d.layer, d.dmg, true); }
          else { d.phase = 'dive'; d.t = 0; d.x0 = d.x; d.z0 = d.z; d.y0 = d.y; d.tx = p.x; d.tz = p.z; G.combat.mark(p.x, p.z, 2.5, 0.55, 0, d.layer, false); G.S.alarm(); }
        }
        if (on) d.lost = 0; else if ((d.lost += dt) > 8) this.droneBlast(d, false); // he got away to the other layer: it gives up
      }
      if (on && d.layer === G.st.layer && (this.buzzT -= dt) <= 0) { this.buzzT = 0.3; G.S.buzz(); }
    }
    keep(this.drones, (d) => !d.dead);
    for (const d of this.drops) { // sludge and slush gobs: they fall, and splat
      d.vy -= 16 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < 0.04) { d.dead = true; if (Math.random() < 0.3) C.decal(d.x, d.z, d.ice ? 0xbcdcec : 0x3a2c16, rand(0.18, 0.32), 3.5, d.layer, 'splat'); }
    }
    keep(this.drops, (d) => !d.dead);
    for (const q of this.pools) { // sludge and ice puddles slow him while he's in them
      q.t -= dt;
      if (q.kind === 'ice' && q.layer === G.st.layer && Math.random() < dt * 1.5) C.glow(q.x + rand(-0.5, 0.5), 0.05, q.z + rand(-0.5, 0.5), 0xf2fbff, 0.06, q.layer);
      if (play && p.layer === q.layer && p.py < 0.4 && dist2(p.x, p.z, q.x, q.z) < q.r * q.r) p.slowT = Math.max(p.slowT || 0, 0.5);
    }
    keep(this.pools, (q) => q.t > 0);
    // held: a Volt Gun stun crackles round him
    if (p.trapK === 'volt' && p.trapT > 0 && Math.random() < dt * 14) C.arc(p.x + rand(-0.5, 0.5), rand(0.1, 0.4), p.z + rand(-0.5, 0.5), p.x, 0.7, p.z, CYAN);
    if (p.trapK === 'ice' && p.trapT > 0 && Math.random() < dt * 8) C.glow(p.x + rand(-0.4, 0.4), rand(0.1, 0.5), p.z + rand(-0.4, 0.4), 0xe8f8ff, 0.07, p.layer);
    for (const t of this.traps) this.trapStep(t, dt, play);
    keep(this.traps, (t) => !t.dead);
  }
  trapStep(t, dt, play) {
    const G = this.G, p = G.purr, C = G.combat;
    if (t.fly > 0) { // tossed: the tub splats into a slick, the box or the net lands
      if ((t.fly -= dt) <= 0) {
        if (t.kind === 'grease' || t.kind === 'gfire') { C.burst(t.x, 0.1, t.z, 0x8c887e, 12, t.layer, 4); G.S.splat(); }
        else { C.burst(t.x, 0.1, t.z, 0x6b5a45, 5, t.layer, 2); G.S.bonk(); }
      }
      return;
    }
    t.spread = Math.min(1, t.spread + dt / 0.3);
    t.arm -= dt;
    const free = play && p.layer === t.layer && p.pounceT <= 0 && p.flingT <= 0 && p.dodgeT <= 0 && !(p.heldT > 0);
    if (t.kind === 'sensor') { // the red light blinks faster as he comes near; within 3 m in front it fires its net
      t.rearm -= dt;
      const d = Math.sqrt(dist2(p.x, p.z, t.x, t.z)), near = p.layer === t.layer;
      t.blink += dt * (near ? Math.max(1.4, 9 - d * 0.9) : 1.2);
      if (t.blink % 1 < 0.35) { const lx = t.x + Math.cos(t.ry) * 0.075, lz = t.z - Math.sin(t.ry) * 0.075; if (t.layer === G.st.layer) C.glow(lx, 0.16, lz, 0xff3020, 0.16, t.layer); }
      if (t.shots > 0 && t.arm <= 0 && t.rearm <= 0 && free && !(p.trapT > 0) && d < t.R && Math.abs(angDiff(t.ry, Math.atan2(p.x - t.x, p.z - t.z))) < 0.95 && G.sight.see(t.x, t.z, p.x, p.z, t.layer)) {
        t.shots--; t.rearm = GNAW.hold.sensor * t.E + 2.5;
        C.burst(t.x, 0.2, t.z, 0x6f6a48, 6, t.layer, 2.5); G.S.whoosh();
        G.hurtPurr(t.dmg, t.x, t.z, 'sensor'); this.hold('sensor', GNAW.hold.sensor * t.E);
        G.shake(0.15);
      }
      if (t.shots <= 0 && t.rearm < GNAW.hold.sensor * t.E + 1) t.life = Math.min(t.life, 1.2); // spent
      if ((t.life -= dt) <= 0) t.dead = true;
      return;
    }
    if (t.kind === 'grease' || t.kind === 'gfire') { // a slick: he slides; a Grease Fire lights under him
      if (t.burn > 0) {
        t.burn -= dt;
        const n = G.R.q ? 60 : 32;
        if (Math.random() < dt * n && C.parts.length < 640) { const a = rand(0, 6.28), r = Math.sqrt(Math.random()) * t.R * 0.9; C.parts.push({ x: t.x + Math.sin(a) * r, y: 0.12, z: t.z + Math.cos(a) * r, vx: rand(-0.2, 0.2), vy: rand(0.9, 1.8), vz: rand(-0.2, 0.2), t: rand(0.45, 0.9), T: 0.9, c: Math.random() < 0.6 ? 0xff7020 : 0xffb848, s: rand(0.14, 0.22), layer: t.layer, ember: rand(0, 6) }); }
        if (Math.random() < dt * 26 && C.flashes.length < 50) { const a = rand(0, 6.28), r = Math.sqrt(Math.random()) * t.R * 0.8, T = rand(0.5, 0.8); C.flashes.push({ x: t.x + Math.sin(a) * r, y: 0.2, z: t.z + Math.cos(a) * r, r: rand(0.45, 0.75), t: T, T, seed: Math.random(), layer: t.layer }); }
        if (Math.random() < dt * 6 && C.parts.length < 640) C.parts.push({ x: t.x + rand(-1.2, 1.2), y: 0.7, z: t.z + rand(-1.2, 1.2), vx: rand(-0.3, 0.3), vy: rand(0.6, 1.2), vz: rand(-0.3, 0.3), t: rand(1, 1.6), T: 1.6, c: 0x2a2a2a, s: rand(0.3, 0.5), layer: t.layer, smoke: true });
        if ((t.tick -= dt) <= 0) {
          t.tick = 0.5;
          if (play && p.layer === t.layer && p.py < 0.4 && dist2(p.x, p.z, t.x, t.z) < t.R * t.R) G.nibblePurr(t.fire);
          for (const e of G.rats.query(t.x, t.z, t.R, t.layer, [])) if (!e.dead) G.damageEnemy(e, 8, {}); // rats in it burn too
        }
        if (t.burn <= 0) t.dead = true;
      } else if (t.kind === 'gfire' && t.layer === G.st.layer && Math.random() < dt * 1.2) C.spark(t.x + Math.cos(t.ry) * 1.55 * t.E, 0.05, t.z - Math.sin(t.ry) * 1.55 * t.E, 0, 0, 0xcff4ff, 3, t.layer, 1.5); // the bare wires spark now and then
      if (t.arm <= 0 && free && p.py < 0.3 && !(p.slideT > 0) && !(p.trapT > 0) && dist2(p.x, p.z, t.x, t.z) < t.R * t.R) {
        const v = hyp(p.vx, p.vz), ux = v > 0.5 ? p.vx / v : Math.sin(p.yaw), uz = v > 0.5 ? p.vz / v : Math.cos(p.yaw), s = Math.max(v, 4.5);
        p.slideT = t.slide; p.sdx = ux * s; p.sdz = uz * s; p.slick = t;
        this.status('slide'); G.S.squeak();
        if (t.kind === 'gfire' && !t.burn) { t.burn = 3.5 * t.E; t.tick = 0.15; t.life = 99; G.S.boom(); C.burst(t.x, 0.3, t.z, 0xff9a30, 16, t.layer, 5); }
      }
      if (!t.burn && (t.life -= dt) <= 0) t.dead = true;
      return;
    }
    // Tripwire Net
    if (t.sprung) { t.hold -= dt; if (t.hold <= 0 || !(p.trapT > 0)) t.dead = true; return; }
    if ((t.life -= dt) <= 0) { t.dead = true; return; }
    if (t.arm > 0 || !free || p.trapT > 0) return;
    if (dist2(p.x, p.z, t.x, t.z) < t.R * t.R) this.spring(t);
  }

  // ------------------------------------------------------------ render
  render() {
    const G = this.G, ly = G.st.layer, p = G.purr, I = this.i, tm = G.time;
    for (const k in I) I[k].begin();
    for (const q of this.shots) if (q.layer === ly) I[q.kind].push(q.x, q.y, q.z, q.a, 1.7, 0, q.spin);
    for (const o of this.lobs) {
      if (o.layer !== ly) continue;
      if (o.kind === 'crackers') { I.cracker.push(o.x, o.y, o.z, o.spin, 0.9, o.spin * 0.7, 0.4); I.cracker.push(o.x, o.y, o.z, o.spin + 1.7, 0.9, -o.spin * 0.5, -0.3); }
      else I[o.kind].push(o.x, o.y, o.z, o.spin * 0.4, 1.3, o.spin, 0);
    }
    for (const s of this.strings) {
      if (s.layer !== ly) continue;
      const ry = Math.atan2(-s.uz, s.ux);
      for (let i = 0; i < s.n - s.next; i++) I.cracker.push(s.x + s.ux * crack(i, s.n), 0, s.z + s.uz * crack(i, s.n), ry, 1);
    }
    for (const c of this.clouds) { // the swarm: specks buzzing round the cloud
      if (c.layer !== ly) continue;
      const S = c.nano ? I.nspeck : I.speck, n = G.R.q ? 56 : 34, f = Math.min(1, c.t * 2, (c.T - c.t) * 4 + 0.2);
      for (let i = 0; i < n; i++) {
        const a = hash(i, c.seed) * 6.28, r = Math.sqrt(hash(i, c.seed + 1)) * c.r * 0.85 * f, w = 3 + hash(i, 3) * 5;
        S.push(c.x + Math.sin(a) * r + Math.sin(tm * w + i) * 0.22, 0.15 + hash(i, c.seed + 2) * 1.5 + Math.sin(tm * w * 1.3 + i * 2) * 0.15, c.z + Math.cos(a) * r + Math.cos(tm * w * 0.9 + i) * 0.22, tm * w, 1.3);
      }
    }
    if (p.fleaT > 0 && p.layer === ly) { const S = p.biteT > 0 ? I.nspeck : I.speck; for (let i = 0; i < 10; i++) { const a = i * 0.63 + tm * (3 + (i % 3)); S.push(p.x + Math.sin(a) * 0.32, 0.2 + ((tm * 2 + i * 0.37) % 1) * 0.7, p.z + Math.cos(a) * 0.32, tm * 9 + i, 1.1); } }
    for (const d of this.drones) {
      if (d.layer !== ly) continue;
      const cy = Math.cos(d.yaw), sy = Math.sin(d.yaw);
      I.drone.push(d.x, d.y, d.z, d.yaw, 1.5);
      for (let k = 0; k < 4; k++) { const [rx, rz] = ROTORS[k]; I.rotor.push(d.x + (rx * cy + rz * sy) * 1.5, d.y + 0.13, d.z + (-rx * sy + rz * cy) * 1.5, d.spin + k, 1.5); }
      if ((tm * 2.5) % 1 < 0.5) G.combat.glow(d.x + (0.13 * cy + 0.1 * sy) * 1.5, d.y + 0.13, d.z + (-0.13 * sy + 0.1 * cy) * 1.5, d.phase === 'dive' ? 0xff3020 : 0x7dffa0, 0.14, d.layer);
    }
    for (const d of this.drops) if (d.layer === ly) (d.ice ? I.icy : I.drop).push(d.x, d.y, d.z, 0, 1);
    if (p.layer === ly && p.trapT > 0) {
      if (p.trapK === 'net' || p.trapK === 'sensor') I.drape.push(p.x, 0, p.z, p.yaw);
      else if (p.trapK === 'ice') I.ice.push(p.x, 0, p.z, 0.4);
    }
    for (const t of this.traps) {
      if (t.layer !== ly || t.sprung) continue;
      const slick = t.kind === 'grease' || t.kind === 'gfire';
      if (t.fly > 0) {
        const k = 1 - t.fly / 0.45, y = t.y0 * (1 - k) + Math.sin(k * PI) * 1.2, x = t.x0 + (t.x - t.x0) * k, z = t.z0 + (t.z - t.z0) * k;
        I[slick ? 'tub' : t.kind === 'sensor' ? 'sensor' : 'net'].push(x, y, z, t.ry + k * 4, slick ? 1.1 : 0.8, slick ? k * 3 : 0);
        continue;
      }
      const fade = Math.min(1, t.life / 1.2);
      if (slick) {
        const s = (0.3 + 0.7 * (1 - (1 - t.spread) ** 2)) * (t.burn > 0 ? Math.min(1, t.burn / 0.6) : fade);
        I.slick.push(t.x, 0, t.z, t.ry, s * t.E);
        if (t.kind === 'gfire') I.rig.push(t.x, 0, t.z, t.ry, fade * t.E);
      } else I[t.kind].push(t.x, 0, t.z, t.ry, fade);
    }
    for (const k in I) I[k].end();
  }
}
