// Upgrade banners: Upgrade Points from rat kills, relays built and catnip eaten, with a hard
// 42-second minimum cooldown between banners (excess triggers queue up).
import { TUNE, WEAPONS, WEAPON_KEYS, CORE_UPGRADES, PERKS, BELT, TOUCH } from './config.js';
import { rand } from './util.js';

export class Upgrades {
  constructor(G) { this.G = G; this.reset(); }

  reset() {
    this.weapons = { kibble: 1 };
    this.core = { armor: 0, reflex: 0, health: 0 };
    this.perks = { glue: 0, snap: 0, zapmat: 0, cheese: 0 };
    this.stickyMat = false; // (v51) the combo: Glue Pad 3 + Zap Mat 3 (was Zap Decoy: Cheese Decoy 3 + Zap Mat 3)
    this.points = 0; this.next = TUNE.upgrade.first; this.cooldown = 0; this.queue = 0; this.level = 0;
    this.snapT = this.snapN = 0; this.cheeseT = 18; this.history = [];
    this.belt = BELT.map(() => ({ n: 0, t: 0, lv: 0 })); // charges, recharge timer, level last seen
  }

  addPoints(n) { this.points += n; }

  // ---- quick-use belt: Dynamite (weapon level) and the four trap perks (perk level)
  beltLevel(i) { const k = BELT[i].key; return k === 'bomb' ? this.weapons.bomb || 0 : this.perks[k] || 0; }
  updateBelt(dt) {
    BELT.forEach((b, i) => {
      const s = this.belt[i], lv = this.beltLevel(i);
      if (lv !== s.lv) { s.n = s.lv ? Math.min(b.max(lv), s.n + 1) : b.max(lv); s.lv = lv; s.t = 0; } // new: full, level-up: +1
      if (!lv) return;
      if (s.n >= b.max(lv)) { s.t = 0; return; }
      s.t += dt;
      if (s.t >= b.cd(lv)) { s.t = 0; s.n++; }
    });
  }
  useBelt(i) {
    const G = this.G, b = BELT[i], s = this.belt[i], lv = this.beltLevel(i);
    if (!b) return;
    if (!lv) { G.toast(`${b.name} isn't unlocked yet`); return; }
    if (s.n <= 0) { G.toast(`${b.name} recharging · ${Math.ceil(b.cd(lv) - s.t)}s`); return; }
    if (G.combat.useItem(b.key, lv)) { s.n--; G.ui.beltUsed(i); }
  }

  update(dt) {
    const G = this.G;
    this.updateBelt(dt);
    if (G.purr.zoomT <= 0) { this.snapN = 0; this.snapT = 0.25; }
    this.cooldown = Math.max(0, this.cooldown - dt);
    while (this.points >= this.next) { this.points -= this.next; this.next = Math.round(this.next * TUNE.upgrade.growth); this.queue++; }
    if (this.queue > 0 && this.cooldown <= 0 && G.mode === 'play' && G.purr.pounceT <= 0) this.open();
    // (v58) Litter Box perk: one drops beside the weakest node that has lost its sound (or is muted)
    if (this.perks.cheese && G.isNight()) {
      this.cheeseT -= dt;
      if (this.cheeseT <= 0) {
        this.cheeseT = 24 - this.perks.cheese * 4;
        const weak = G.relays.filter((r) => r.alive && !r.h.hum).sort((a, b) => (b.attackT > 0) - (a.attackT > 0) || a.hp - b.hp)[0];
        const p = G.purr;
        if (weak) { const q = { x: weak.x + rand(0.5, 2.5), z: weak.z + rand(-2, 2) }; G.surf.unstick(q, 0.4); G.combat.addBox(q.x, q.z, 'surface'); }
        else if (p.layer === 'sewer' && G.royals.activeBosses().length) { const q = { x: p.x + rand(-3, 3), z: p.z + rand(-3, 3) }; G.sew.unstick(q, 0.4); G.combat.addBox(q.x, q.z, 'sewer'); }
      }
    }
  }

  open() {
    const G = this.G;
    const choices = this.roll(3);
    if (!choices.length) { this.queue = 0; return; }
    G.mode = 'banner';
    G.S.upgrade();
    G.S.purr(false);
    G.ui.showBanner(choices, (c) => this.apply(c));
  }

  apply(c) {
    const G = this.G;
    if (c.kind === 'weapon') { this.weapons[c.key] = c.level; if (c.level > 5) G.story.talk('six'); }
    else if (c.kind === 'core') this.core[c.key]++;
    else if (c.kind === 'perk') { this.perks[c.key]++; if (c.key === 'zapmat') for (const r of G.relays) if (r.alive && r.zapMat) r.zapMat.lv = this.perks.zapmat; }
    else if (c.kind === 'combo') this.stickyMat = true;
    else if (c.kind === 'heal') G.healPurr(60);
    else if (c.kind === 'scrap') G.addScrap(40);
    if (c.key === 'health') { G.purr.maxHp += 40; G.healPurr(40); } // (v51) Health 300: the new 40 max HP comes filled
    this.first(c.key);
    this.history.push(c.title);
    this.queue = Math.max(0, this.queue - 1);
    this.cooldown = TUNE.upgrade.cooldown;
    this.level++;
    G.mode = 'play';
    G.S.meow(1.15);
    G.toast(c.title, 'good');
  }

  // first time a throwable or plantable shows up: say how to use it at will
  first(key) {
    const i = BELT.findIndex((b) => b.key === key), b = BELT[i];
    if (b && this.beltLevel(i) === 1) this.G.hint(`${b.name} ready. ${TOUCH ? 'Tap its new round button on the right' : `Press ${this.G.I.name(`i${i + 1}`)}`} to ${b.verb} one whenever you like.`);
  }
  // (v58) a weapon, or the next level of one, from one of the two neighbours who build for him (gifts.js)
  gift(k) {
    const G = this.G, p = G.purr, W = WEAPONS[k];
    if (this.weapons[k] > 5) { G.addScrap(40); G.toast('+40 scrap', 'good'); return; } // (it got there by itself in the meantime)
    const lv = (this.weapons[k] = (this.weapons[k] || 0) + 1), n = lv > 5 ? W.evo : lv > 1 ? `${W.name} Lv${lv}` : W.name;
    if (lv > 5) G.story.talk('six');
    this.first(k); this.history.push(n);
    G.toast(n, 'good'); G.S.upgrade(); G.combat.ring(p.x, p.z, 1.9, 0xff7a18, 0.6, p.layer);
  }

  // Build the eligible pool and draw n distinct weighted choices.
  roll(n) {
    const pool = [];
    for (const k of WEAPON_KEYS) {
      const lv = this.weapons[k] || 0, W = WEAPONS[k];
      if (!lv) pool.push({ w: 3, kind: 'weapon', key: k, level: 1, title: W.name, tag: 'NEW WEAPON', desc: W.desc });
      else if (lv < 5) pool.push({ w: 4, kind: 'weapon', key: k, level: lv + 1, title: `${W.name} Lv${lv + 1}`, tag: `LV ${lv + 1}`, desc: levelDesc(k, lv + 1) });
      else if (lv === 5) pool.push({ w: 7, kind: 'weapon', key: k, level: 6, title: W.evo, tag: 'EVOLUTION', desc: `${W.name} evolves into ${W.evo}.` });
    }
    for (const k in CORE_UPGRADES) {
      const C = CORE_UPGRADES[k], lv = this.core[k];
      if (lv < C.max) pool.push({ w: 3.2, kind: 'core', key: k, title: `${C.name} ${lv + 1}`, tag: 'CORE', desc: C.desc(lv + 1) });
    }
    for (const k in PERKS) {
      const P = PERKS[k], lv = this.perks[k];
      if (lv < P.max) pool.push({ w: 2.4, kind: 'perk', key: k, title: `${P.name} ${lv + 1}`, tag: 'TRAP PERK', desc: P.desc(lv + 1) });
    }
    if (this.perks.glue >= 3 && this.perks.zapmat >= 3 && !this.stickyMat) pool.push({ w: 9, kind: 'combo', key: 'stickymat', title: 'Sticky Zap Mat', tag: 'COMBO EVOLUTION', desc: 'Glue Pad + Zap Mat fuse: rats stick to the shocks; bosses slow down and get zapped.' });
    const out = [];
    while (out.length < n && pool.length) {
      let tot = pool.reduce((a, b) => a + b.w, 0), r = Math.random() * tot, i = 0;
      for (; i < pool.length - 1; i++) { r -= pool[i].w; if (r <= 0) break; }
      out.push(pool.splice(i, 1)[0]);
    }
    if (!out.length) out.push({ kind: 'heal', key: 'heal', title: 'Big Fish Dinner', tag: 'HEAL', desc: 'Restore 60 HP.' }, { kind: 'scrap', key: 'scrap', title: 'Scrap Cache', tag: 'SCRAP', desc: '+40 scrap.' });
    return out;
  }

  // ---- perk hooks
  onPounceLand(x, z) { if (this.perks.glue) { this.G.combat.addGlue(x, z, this.G.purr.layer); if (this.perks.glue >= 3) this.G.combat.addGlue(x + rand(-1.5, 1.5), z + rand(-1.5, 1.5), this.G.purr.layer); } }
  // Zap Mat (any level): every relay Purr finishes repairing deploys a mat by itself (v51: and every new node, which
  // goes up at full health).
  onRelayFull(r) {
    const lv = this.perks.zapmat;
    if (!lv || r.zapMat) return;
    this.G.combat.addZapMat(r, lv); this.G.combat.ring(r.x, r.z, 2, 0x00e5ff, 0.4, 'surface');
    this.G.toast(`Zap Mat deployed at ${r.label}`, 'good');
  }
  // (v58) Zoomies deploy a Rat Displacer, if there may be one more
  zoomTrail(dt) {
    const p = this.G.purr;
    if (this.perks.snap && !this.snapN && (this.snapT -= dt) <= 0) { this.snapN = 1; this.G.combat.disp.add(p.x, p.z, p.layer, p.yaw, true); }
  }
}

function levelDesc(k, lv) {
  const W = WEAPONS[k], i = lv - 1;
  const parts = [`Damage ${W.dmg[i]}`];
  if (W.count) parts.push(k === 'yarn' ? `${W.count[i]} fields` : `${W.count[i]} per shot`); // (v52: the Yarn Orbit circles Purr, it doesn't shoot)
  if (W.jumps) parts.push(`${W.jumps[i]} jumps`);
  if (W.radius) parts.push(`${W.radius[i]} m blast`);
  if (k !== 'yarn') parts.push(`every ${W.cd[i]}s`);
  return parts.join(' · ');
}
