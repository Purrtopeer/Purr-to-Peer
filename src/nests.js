// Surface rat nests. At dusk the Gnawers dig a nest in the yards (v62: as many as the night's number; at most one per zone; zone i shares grate i).
// A live nest breeds rats and makes every relay within reach take extra damage. Destroying it calms that part
// of Cheddarford, so the fight shrinks to the zones that still have a nest. Nests that survive a night grow.
import { PAL, TUNE, NEST_ZONES, zoneOf } from './config.js';
import { dist, dist2, rand } from './util.js';
import { makeNest } from './models.js';
import { emissivePulse, squashStretch } from './anim.js';

const S = 0.8; // surface nests are smaller than the Royals' breeding nests

export class Nests {
  constructor(G) {
    this.G = G;
    this.list = NEST_ZONES.map((zone, i) => {
      const m = makeNest();
      m.root.visible = false;
      G.R.surface.add(m.root);
      return { i, zone, isNest: true, surf: true, layer: 'surface', radius: 1.25, x: 0, z: 0, m, hp: 0, maxHp: 1, state: 'none', dead: true, hitT: 0, woke: false, t: 0, score: 0 };
    });
    this.reset();
  }

  reset() {
    for (const n of this.list) this.clear(n);
    this.killed = 0; this.told = false; this.endlessT = 30;
  }
  clear(n) { n.state = 'none'; n.dead = true; n.m.root.visible = false; }
  live() { return this.list.filter((n) => n.state === 'live'); }
  liveIn(i) { return this.list[i].state === 'live'; }

  // Dusk: as many nests as the night's number (v62, the owner: 1 on night 1 .. 5 on night 5; those still there count).
  dusk() {
    const G = this.G, L = [];
    // zones that hold standing relays get dug first: that's where a nest hurts
    const busy = (n) => (G.relays.some((r) => r.alive && zoneOf(r.x, r.z) === n.i) ? 1 : 0);
    for (let k = Math.min(G.st.cycle, 5) - this.live().length; k > 0; k--) {
      const n = this.list.filter((n) => n.state !== 'live').map((n) => [busy(n) + Math.random() * 0.9, n]).sort((a, b) => b[0] - a[0])[0][1];
      this.dig(n); L.push(n.zone.name);
    }
    if (!L.length) return;
    G.toast(L.length > 1 ? `${L.length} NEW RAT NESTS` : 'NEW RAT NEST', 'bad');
    if (!this.told) {
      this.told = true;
      G.say('MESH', `A rat nest dug in along ${L[0]}! Nodes near it take ${Math.round((TUNE.nest.relayMul - 1) * 100)}% more damage. Destroy the nest to stop them from spreading!`, { prio: 2 });
    } else G.say('MESH', `New rat nest${L.length > 1 ? 's' : ''} along ${L.join(', ').replace(/, ([^,]*)$/, ' and $1')}.`, { prio: 1 });
  }

  dig(n) {
    const G = this.G, p = G.purr;
    let best = null, bs = -1;
    for (const [x, z] of n.zone.sites) {
      let near = 1e9;
      for (const r of G.relays) near = Math.min(near, dist(x, z, r.x, r.z));
      const dp = p.layer === 'surface' ? dist(x, z, p.x, p.z) : 99;
      // must be clear of relays and out of Purr's face; best within striking distance of a relay
      const s = (near > 7 && dp > 12 && G.surf.free(x, z, 0.8) ? 100 : 0) + (near > 9 && near < 22 ? 20 : 0) + Math.random() * 12;
      if (s > bs) { bs = s; best = [x, z]; }
    }
    n.x = best[0]; n.z = best[1];
    n.maxHp = (TUNE.nest.hp + TUNE.nest.hpCycle * Math.min(G.st.cycle, 5)) * G.D.hp; n.hp = n.maxHp;
    n.state = 'live'; n.dead = false; n.hitT = 0; n.woke = false; n.t = 0;
    const m = n.m, a = rand(0, 6.28);
    m.root.visible = true; m.root.position.set(n.x, 0, n.z);
    m.root.children[0].rotation.y = m.root.children[1].rotation.y = a; // spin the mound, not the health bar
    G.combat.burst(n.x, 0.3, n.z, 0x6b5a45, 18, 'surface', 4);
    G.incident(n.x, n.z, 'surface', 'nest');
    return true;
  }

  damage(n, dmg) {
    const G = this.G;
    if (n.state !== 'live') return;
    n.hp -= dmg; n.hitT = 0.1;
    // a badly hurt nest spits out its defenders, once per night
    if (!n.woke && n.hp < n.maxHp * 0.6) {
      n.woke = true;
      G.S.splat();
      const k = Math.min(3 + Math.min(3, G.st.cycle - 1), G.rats.room);
      for (let j = 0; j < k; j++) G.rats.spawn(j % 3 === 2 ? 'gnaw' : 'nibbler', n.x + rand(-1.3, 1.3), n.z + rand(-1.3, 1.3), 'surface', { emerge: true, dirt: true });
    }
    if (n.hp <= 0) this.destroy(n);
  }

  destroy(n) {
    const G = this.G;
    n.state = 'dead'; n.dead = true; n.hp = 0;
    this.killed++;
    G.combat.burst(n.x, 0.6, n.z, 0x5e4b38, 26, 'surface', 6);
    G.combat.burst(n.x, 0.6, n.z, PAL.green, 14, 'surface', 5);
    G.combat.ring(n.x, n.z, 4.5, 0xff8a3c, 0.6, 'surface');
    G.S.boom(); G.shake(0.3);
    G.addPoints(TUNE.nest.points);
    G.dropScrap(n.x, n.z, TUNE.nest.scrap, 'surface');
    G.relaysDirty = true;
    G.toast('RAT NEST DESTROYED', 'good');
    G.say('MESH', `Nest gone. ${n.zone.name} calms down. You should get the nodes back in good condition and lay more traps.`, { force: true });
    G.story.tell('J-163'); // (v60: his answer, once)
  }

  // Dawn: craters disappear; surviving nests heal and grow tougher.
  morning() {
    let k = 0;
    for (const n of this.list) {
      if (n.state === 'dead') this.clear(n);
      else if (n.state === 'live') { k++; n.maxHp *= 1.2; n.hp = Math.min(n.maxHp, n.hp + n.maxHp * 0.35); n.woke = false; }
    }
    this.killed = 0;
    if (k) this.G.hint(`${k > 1 ? k + ' rat nests' : 'The rat nest'} survived the night and grew. Raid ${k > 1 ? 'them' : 'it'} by day, while the rats are sleepy.`);
  }

  update(dt) {
    const G = this.G;
    for (const n of this.list) { n.hitT = Math.max(0, n.hitT - dt); n.t += dt; }
    if (G.st.endless) { // Endless Night: a fresh nest every 40 s while a zone is free
      this.endlessT -= dt;
      if (this.endlessT <= 0) { this.endlessT = 40; const f = this.list.find((n) => n.state !== 'live'); if (f && this.dig(f)) G.toast('NEW RAT NEST', 'bad'); }
    }
  }

  // Damage multiplier for a relay: extra while any live nest is within reach.
  relayMul(r) {
    const R2 = TUNE.nest.reach * TUNE.nest.reach;
    for (const n of this.list) if (n.state === 'live' && dist2(n.x, n.z, r.x, r.z) < R2) return TUNE.nest.relayMul;
    return 1;
  }
  // Share of tonight's rats that never show up because nests were destroyed.
  cut() { return Math.min(TUNE.nest.cutMax, TUNE.nest.cut * this.killed); }

  addTargets(x, z, r, layer, out) {
    if (layer !== 'surface') return;
    for (const n of this.list) if (n.state === 'live' && dist2(n.x, n.z, x, z) < (r + n.radius) * (r + n.radius)) out.push(n);
  }

  render() {
    for (const n of this.list) {
      const m = n.m;
      if (n.state === 'none') { m.root.visible = false; continue; }
      if (n.state === 'dead') { m.root.scale.set(S * 1.15, S * 0.3, S * 1.15); m.eggMat.color.set(0x1a2a1a); m.bar.visible = m.barBack.visible = false; continue; }
      m.bar.visible = m.barBack.visible = true;
      m.bar.parent.rotation.y = this.G.R.yaw; // keep the health bar facing the turning camera
      const k = Math.min(1, n.t * 1.6); // the mound heaves up out of the lawn when dug
      squashStretch(m.root, 0.04, 2.5, S * Math.max(0.05, k * k * (3 - 2 * k)));
      emissivePulse(m.eggMat, n.hitT > 0 ? 0xffffff : PAL.green, n.hp < n.maxHp * 0.3 ? 4 : 1.2, 1.1, 2.4);
      const f = Math.max(0, n.hp / n.maxHp);
      m.bar.scale.x = Math.max(0.01, f);
      m.bar.position.x = -1.25 * (1 - f);
      m.barMat.color.set(f < 0.3 ? PAL.red : 0xff8a3c).multiplyScalar(1.6);
    }
  }
}
