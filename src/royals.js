// Sewer nests, Armored Chewer Nest Guards, the Rat King & Rat Queen (in the sewers, and in the streets on rainy nights),
// the All-Sewer Finale; when both are dead, the ending (ending.js).
import { BOSSES, KIDS, KID, TUNE, PAL, NIGHT5, LAIRS, SWARM, AVES } from './config.js';
import { Mesh } from 'three';
import { kidCodes, line, ROYAL_CODES } from './story.js';
import { dist, dist2, rand, angDiff, clamp, hyp } from './util.js';
import { makeNest, unitDisc, fxMat, SHARED } from './models.js';
import { royalJobs } from './creatures.js';
import { makeRoyal } from './royalty.js';
import { poseRoyal } from './royalmove.js';
import { coatLayers } from './rig.js';
import { sectionAt } from './gates.js';
import { CAR } from './evs.js';
import { markTexture } from './gfx.js';
import { Inst } from './render.js';
import { NESTS, ROYAL_ARCH } from './world.js';
import { squashStretch, emissivePulse } from './anim.js';
// (v51) the children's day patrols round their parents' nests: the nest room and the walkway in front of it in the
// cistern (the King's children north, the Queen's south), two to a loop, starting on opposite corners
const FLEE_REACH = 16; // (v51, 22 Dec) a hurt child running for its den fights back when Purr is within this many metres
const ROUTE = { north: [[-5, -50.5], [5, -50.5], [6, -41.5], [-6, -41.5]], south: [[5, 50.5], [-5, 50.5], [-6, 41.5], [6, 41.5]] };

export class Royals {
  constructor(G) {
    this.G = G;
    this.nests = {};
    for (const k of ['north', 'south']) {
      const m = makeNest();
      m.root.position.set(NESTS[k].x, 0, NESTS[k].z);
      G.R.sewer.add(m.root);
      this.nests[k] = { key: k, isNest: true, x: NESTS[k].x, z: NESTS[k].z, layer: 'sewer', radius: 1.7, m, hp: 1, maxHp: 1, dead: false, score: 0 };
    }
    this.bosses = {};
    for (const k of ['king', 'queen']) {
      const m = makeRoyal(k, undefined, G.R.small);
      m.root.visible = false; m.root.scale.setScalar(1.1);
      G.R.sewer.add(m.root);
      this.bosses[k] = { kind: k, isBoss: true, B: BOSSES[k], codes: ROYAL_CODES[k], m, layer: 'sewer', radius: 1.25, x: 0, z: 0, yaw: 0, state: 'away', hpFrac: 1, hp: 1, maxHp: 1, dead: false, score: 0 };
    }
    // (v51) the King's five children (KIDS). (v52) each its own body, coat and clothes (royalty.js), in a headset
    this.kids = KIDS.map((o, i) => {
      const m = makeRoyal('c' + (i + 1), o.col, G.R.small), codes = kidCodes(i + 1);
      m.root.visible = false; m.root.scale.setScalar(o.size); G.R.sewer.add(m.root);
      return (this.bosses['c' + (i + 1)] = { kind: o.kind, child: i + 1, codes, col: o.col, isBoss: true, B: { ...BOSSES[o.kind], name: line(codes.name) || o.name, hp: KID.hp, rest: KID.rest }, m, layer: 'sewer', radius: 0.85, x: 0, z: 0, yaw: 0, state: 'away', hpFrac: 1, hp: 1, maxHp: 1, dead: false, score: 0 });
    });
    this.mark = new Inst(unitDisc(), fxMat({ opacity: 1, map: markTexture() }), 24, G.R.ents, { colors: true }); // either layer
    // (v51, 21 Dec) every Royal: blocked by shut gates (gates.js), a lair below (night 5, the finale) and a weapon hand
    // for the Gnawer arsenal (arsenal.js): the right hand, the right forepaw
    for (const [k, b] of Object.entries(this.bosses)) {
      b.gates = true; b.lk = k; b.lair = LAIRS[k];
      const held = new Mesh(G.arsenal.props.gun[0], SHARED.lit), m = b.m;
      held.castShadow = true; held.visible = false; m.held = held;
      m.grip.add(held);
    }
    this.reset();
  }

  reset() {
    for (const n of Object.values(this.nests)) {
      n.maxHp = 900 * this.G.D.hp; n.hp = n.maxHp; n.dead = false; n.called = false; n.spawnT = 3; n.guardT = 0; n.hitT = 0;
      n.m.root.scale.setScalar(1); n.m.eggMat.color.set(PAL.green);
    }
    // v21: a Royal's health is fixed for the run (BOSSES.hp times the difficulty) and damage stays between fights
    for (const b of Object.values(this.bosses)) {
      b.state = 'away'; b.dead = false; b.m.root.visible = false; b.act = null; b.hidden = false;
      this.toLayer(b, 'sewer');
      b.maxHp = this.top(b); b.hp = b.maxHp; b.hpFrac = 1; b.upNight = 0; b.hpFin = 0; b.from = null; b.incT = 0; b.met = b.hurtSaid = false; b.patrol = false; b.route = null;
      b.lairOn = b.heal = b.hurtUp = false; b.hitAt = b.wake = 0; // (v51) at its lair below / on its way down to heal; when it was last hit; (21 Dec) went down hurt
      b.told = {}; // (v51, 21 Dec) the King's and Queen's one-off lines already said this run
      b.flee = b.den = b.covered = b.back = false; b.ward = null; b.visit = 0; // (21 Dec) add-on 2: a hurt child on its way to the den, siblings covering it
      if (b.m.key) b.m.key.visible = true; // add-on 6: the King's and Queen's halves of the cell key
    }
    this.finale = false; this.endT = 0; this.combos = 0; this.patrolSaid = false; this.am4 = false; this.healSaid = false; this.fleeSaid = this.coverSaid = false;
  }

  nestAlive(k) { return !this.nests[k].dead; }
  activeBosses() { return Object.values(this.bosses).filter((b) => b.state === 'fight' || b.state === 'arrive'); }
  // (v51) a Royal meets Purr: its arrival lines (Royal, Purr, Royal), once. (v51, 21 Dec, the owner's add-on 1) children
  // 1 to 3 end theirs with "Get him!" (G-04, G-12, G-20): when that line shows, the rats attack Purr
  // (v62) a scene (meet.js), once it has come up to him; until then it doesn't strike (updateBoss)
  meet(b) {
    if (b.met) return true;
    const G = this.G, end = () => { if (b.child && b.child <= 3) this.rally(b, true); };
    if (!G.settings.meetRats) { b.met = true; end(); return true; }
    return (b.met = G.meet.rat(b, end));
  }
  // (v51, 21 Dec) one of the King's or Queen's one-off lines (heal, gates, lair, mate), once a run (v60: Purr answers some of them, and then it is a
  // talk that holds the fight; alone it is a shout)
  tell(b, key) { if (b.child || b.dead && key !== 'mate' || b.told[key]) return; b.told[key] = true; const c = b.codes[key]; this.G.story.run(c, { by: b, pause: c.includes(' ') }); }
  // (v51, 21 Dec, the owner's add-ons) the rats round a Royal and round Purr turn on him for a while (SWARM); call: the
  // Royal also calls in its pack at once (a child within the rat cap)
  rally(b, call) {
    const G = this.G, p = G.purr;
    if (b.dead || b.layer !== p.layer || G.mode !== 'play') return;
    if (call) this.summon(b);
    G.rats.swarm([b.x, b.z, p.x, p.z], SWARM.r, SWARM.t);
  }
  // (v51, 21 Dec, the owner's add-on 2) hurt, children 1 to 3 (not on the last night) run for the nearest grate and on
  // through the sewers into their parent's den, the rats covering them; there one heals to 75% and stays in till the
  // next night. Purr can follow and finish it on the way.
  flee(b) {
    const G = this.G;
    this.rally(b, true);
    this.endAct(b); b.hunt = false; b.flee = true; b.t = 0;
    if (b.layer === 'surface') { b.state = 'leave'; b.heal = true; } else b.den = true; // already below: straight for the den
    G.toast(`${b.B.name} is going below to heal!`, 'bad');
    if (!this.fleeSaid) { this.fleeSaid = true; G.hint(`${b.B.name} is running for its den below to heal. Catch it before it escapes!`, { prio: 2, force: true }); }
  }
  // Purr below after it: its brothers and sisters still in the dens (children 1 to 4) come out to cover it
  // (v51, 22 Dec, the owner's note on add-on 2) a hurt child on its way to the den still fights back: it bites (one that
  // takes after the Queen also whips) when Purr is on it, and turns to use its weapons and traps on him when he's in
  // reach, then runs on. True while a move holds it; the time it spends fighting doesn't count against its run.
  fightBack(b, dt, onLayer) {
    const G = this.G, p = G.purr, dP = onLayer ? dist(b.x, b.z, p.x, p.z) : 1e9;
    if (b.act) { const gun = b.act.kind === 'w_gun'; this.runAct(b, dt, dP, onLayer); b.u += ((b.act ? b.act.up || 0 : 0) - b.u) * Math.min(1, dt * 3.5); b.t -= dt; return !gun; } // (v64: it fires as it runs)
    if (dP > FLEE_REACH || G.mode !== 'play') return false;
    if (dP < 1.6 && b.cd.bite <= 0) { b.cd.bite = b.child ? 0.9 : 1.2; G.hurtPurr(this.dmg(b, b.B.dmg * 0.8), b.x, b.z, 'bite'); }
    if (b.kind === 'queen' && dP < 2.8 && b.cd.whip <= 0) { b.cd.whip = b.child ? 1.2 : 1.6; G.hurtPurr(this.dmg(b, 16), b.x, b.z, 'whip'); }
    if (!G.arsenal.pick(b, dP, G.sight.see(b.x, b.z, p.x, p.z, b.layer))) return false;
    b.t -= dt;
    return true;
  }
  cover(w) {
    let n = 0;
    for (const s of this.kids) if (s !== w && !s.dead && s.child < 5 && s.layer === 'sewer' && (s.state === 'away' || s.state === 'patrol')) { this.arrive(s); s.ward = w; n++; }
    if (n && !this.coverSaid) { this.coverSaid = true; this.G.hint(`Its brothers and sisters are coming out of the dens to cover ${w.B.name}!`, { prio: 2, force: true }); }
  }
  // into its parent's den: the hurt child to heal, a sibling once its ward is safe; false while it is still on its way
  intoDen(b, dt) {
    const a = ROYAL_ARCH[b.kind];
    if (dist(b.x, b.z, a.x, a.z) > 1.2 && b.t < 60) { this.go(b, dt, 'arch_' + b.kind, a.x, a.z, this.sp(b) * (b.child ? 0.8 : 1.05)); return false; }
    this.endAct(b); b.state = 'away'; b.m.root.visible = false; b.den = b.covered = b.back = false; b.ward = null;
    if (b.flee) { b.flee = false; b.hp = Math.max(b.hp, b.maxHp * 0.75); b.hpFrac = b.hp / b.maxHp; this.G.toast(`${b.B.name} got away!`, 'bad'); this.G.story.tell('J-159'); }
    return true;
  }
  // (v51, 21 Dec, the owner's add-on 7) night 5: the Queen back up after healing brings her brood, and they go for Purr
  brood(b) {
    const G = this.G, L = this.L(b), n = Math.min(G.rats.room, Math.round(SWARM.brood * G.D.count));
    for (let i = 0; i < n; i++) { const q = this.near(b.x, b.z, 0.9, 2.8, L); G.rats.spawn(i % 3 === 2 ? 'nibbler' : 'gnaw', q.x, q.z, 'surface', { emerge: true }); }
    G.rats.swarm([b.x, b.z, G.purr.x, G.purr.z], SWARM.r, SWARM.t);
    G.say('MESH', `${b.B.name} is back up, and her brood came with her. They're after you!`, { prio: 2, force: true });
  }
  // A Royal's mesh lives in the sewer scene or, in the streets, with the other creatures (drawn only on its own layer).
  toLayer(b, layer) { b.layer = layer; (layer === 'surface' ? this.G.R.ents : this.G.R.sewer).add(b.m.root); }
  L(b) { return this.G.layer(b.layer); }
  bodyR(b) { return b.layer === 'surface' ? TUNE.royal.surfR : 0.75; }
  // (v70, the owner: "yes make them solid too") The big rats are solid for Purr (game.js walk): [x, z, how near his middle comes, who], two round things for one on two legs, its
  // body and its head, three in a row for one on four (one while it stands upright); those of the last fight one. Not in the air, under the ground or fallen.
  hulls(layer) {
    const L = [], W = this.G.end.war;
    for (const b of Object.values(this.bosses)) {
      if (b.layer !== layer || b.dead || b.hidden || b.hop || b.state === 'away' || b.state === 'gone' || (b.act && b.act.step === 'air')) continue;
      const k = b.m.root.scale.x / 1.1, H = (b.hull ||= [{ big: 1 }, { big: 1 }, { big: 1 }]);
      (b.m.quad ? [[-0.25, 0.45], [0.3, 0.38], [0.86, 0.36]].slice(0, b.u < 0.5 ? 3 : 1) : [[-0.12, 0.6], [b.u < 0.5 ? 0.42 : 0.3, 0.3]]).forEach(([z, r], i) => L.push([b.x + Math.sin(b.yaw) * z * k, b.z + Math.cos(b.yaw) * z * k, r * k + CAR, H[i]]));
    }
    if (W.on && layer === 'surface') for (const b of W.foes) if (b.show && !b.dead) L.push([b.x, b.z, b.r + 0.3, b]);
    return L;
  }
  touch(b, gap = 0.12) { const p = this.G.purr; return this.hulls(b.layer).some((q) => b.hull && b.hull.includes(q[3]) && hyp(p.x - q[0], p.z - q[1]) < q[2] + gap); }
  // Is a Royal close to Purr on his layer (for the losing line)?
  nearPurr(r) { const p = this.G.purr; return Object.values(this.bosses).some((b) => (b.state === 'fight' || b.state === 'arrive') && b.layer === p.layer && dist2(b.x, b.z, p.x, p.z) < r * r); }

  morning() { for (const n of Object.values(this.nests)) if (!n.dead) n.hp = Math.min(n.maxHp, n.hp + n.maxHp * 0.12); }

  addTargets(x, z, r, layer, out) {
    if (layer === 'sewer') for (const n of Object.values(this.nests)) if (!n.dead && dist2(n.x, n.z, x, z) < (r + n.radius) * (r + n.radius)) out.push(n);
    for (const b of Object.values(this.bosses)) if (b.layer === layer && (b.state === 'fight' || b.state === 'arrive' || b.state === 'patrol' || (b.state === 'leave' && b.heal)) && !b.hidden && dist2(b.x, b.z, x, z) < (r + b.radius) * (r + b.radius)) out.push(b);
  }

  feed() { return this.G.st.royalFeed; }

  damageNest(n, dmg) {
    const G = this.G;
    if (n.dead) return;
    n.hp -= dmg; n.hitT = 0.1;
    for (const b of this.kids) if (b.state === 'patrol' && (b.kind === 'king') === (n.key === 'north')) this.engage(b); // its patrols come running
    if (!n.called && n.hp < n.maxHp * 0.25 && !this.finale) {
      n.called = true;
      const k = n.key === 'north' ? 'king' : 'queen';
      G.S.screech(0, 0.75);
      G.incident(n.x, n.z, 'sewer', 'boss');
      // only a Royal still in its den answers (one already out, below or in the streets, keeps on hunting)
      if (!this.bosses[k].dead && this.bosses[k].state === 'away') { this.arrive(this.bosses[k], false); G.hint(`${BOSSES[k].name} heard the nest screech. Brace yourself!`, { prio: 2, force: true }); }
    }
    if (n.hp <= 0) {
      n.dead = true; n.hp = 0;
      G.combat.burst(n.x, 0.8, n.z, 0x5e4b38, 30, 'sewer', 6);
      G.combat.burst(n.x, 0.8, n.z, PAL.green, 16, 'sewer', 5);
      G.combat.ring(n.x, n.z, 5, PAL.green, 0.6, 'sewer');
      G.S.boom(); G.shake(0.4);
      G.addPoints(30);
      G.toast(`${n.key === 'north' ? 'North' : 'South'} nest destroyed!`, 'good');
      G.hint(`Nest down. Fewer rats will climb the ${AVES[n.key === 'north' ? 0 : 1]} grates at night.`, { force: true });
    }
  }

  damageBoss(b, dmg) {
    const G = this.G;
    if (b.state === 'patrol') this.engage(b); // (v51) a patrolling child, hit: it turns on Purr
    if ((b.state !== 'fight' && b.state !== 'arrive' && !(b.state === 'leave' && b.heal)) || b.hidden) return; // burrowed: nothing reaches her
    if (b.act && b.act.kind === 'stun') dmg *= 1.25; // a King dazed by a wall takes extra damage
    b.hp -= dmg; b.hitT = 0.1; b.hitAt = G.time;
    b.hpFrac = Math.max(0, b.hp / b.maxHp);
    if (b.child && !b.hurtSaid && b.hpFrac <= 0.5 && b.hp > 0) { b.hurtSaid = true; G.story.say(b, line(b.codes.hurt)); if (b.child <= 3 && !this.n5() && !this.finale) this.flee(b); }
    if (b.hp <= 0) {
      b.hp = 0; b.state = 'dying'; b.t = 0; b.dead = true; this.endAct(b); b.y0 = Math.max(0, b.m.root.position.y); // (v52: caught in mid-leap it falls; it used to be on the ground at once)
      if (b.child) { G.st.kidsDown++; G.dropHeadset(b); G.story.run(b.codes.last, { by: b }); }
      else { // (v51, 21 Dec) the King's or Queen's last words and Purr's answer(s), then the other one's cry if alive
        G.st.bossesDown++; G.story.run(b.codes.last, { by: b });
        const o = this.bosses[b.kind === 'king' ? 'queen' : 'king'];
        if (!o.dead) this.tell(o, 'mate');
        G.dropKey(b, o); // (v51, 21 Dec, add-on 6) its half of the cell key
      }
      G.S.roar(); G.shake(0.6);
      G.combat.burst(b.x, 1, b.z, b.kind === 'king' ? PAL.gold : PAL.cheese, 40, b.layer, 7);
      G.toast(`${b.B.name} defeated!`, 'good');
      G.addPoints(b.child ? 40 + 10 * b.child : 150); // (v79, the owner: Bratla 50, Arata 60, Hratu 70, Greata 80, Drat 90, the King and the Queen 150 each)
      if (this.finale && Object.values(this.bosses).every((o) => o.dead)) this.endT = 1.8;
      else if (this.n5() && Object.values(this.bosses).every((o) => o.dead)) G.startFinale(); // (v51) every one down on the last night: the night ends here, and the rescue follows
      // the survivor flies into a rage at once and takes over the fallen Royal's summons
      const o = this.bosses[b.kind === 'king' ? 'queen' : 'king'];
      if (this.finale && !b.child && !o.dead && (o.state === 'fight' || o.state === 'arrive')) { o.enraged = true; o.inherit = true; }
      return;
    }
  }

  // Into the fight through its arch in the sewers (a nest's screech, or the finale). Health carries over.
  arrive(b, finale) {
    const G = this.G, a = ROYAL_ARCH[b.kind];
    this.toLayer(b, 'sewer');
    b.ao = b.child ? [-1.5, -1.5, 1.5, 1.5, 2.9][b.child - 1] : 0; // (v51) a child beside its parent, a moment later
    b.x = a.x + b.ao; b.z = a.wallZ; b.from = null;
    this.ready(b);
    if (b.child) b.t = -0.7 * b.child;
    b.hunt = false; b.patrol = false; // (v51) a child that patrolled by day is in the den fight now, not on its loop
    G.S.roar(); G.S.gate();
    G.shake(0.35);
    void finale;
  }
  // (v51) Out on its day patrol: in the sewers on its loop round its parent's nest.
  startPatrol(b) {
    const r = ROUTE[b.kind === 'king' ? 'north' : 'south'], i = b.child <= 2 ? 0 : 2;
    this.endAct(b); this.toLayer(b, 'sewer'); this.ready(b);
    b.state = 'patrol'; b.patrol = true; b.hunt = false; b.from = null; b.route = r; b.wp = (i + 1) % r.length;
    b.x = r[i][0]; b.z = r[i][1];
  }
  // A patrolling child sees Purr (or is hit, or its nest is): it fights him where he is.
  engage(b) {
    if (b.state !== 'patrol') return;
    b.state = 'fight'; b.fightT = 0; b.act = null;
    this.G.S.growl(); this.G.toast(`${b.B.name} spotted you!`, 'bad');
  }
  // Purr got away (up a ladder, or far off): back on its loop, from the nearest corner.
  backToPatrol(b) {
    this.endAct(b); b.state = 'patrol';
    let bd = 1e9;
    b.route.forEach((w, i) => { const d = dist2(w[0], w[1], b.x, b.z); if (d < bd) { bd = d; b.wp = i; } });
  }
  // Up a curb grate into the streets on a rainy night, to hunt Purr (v21).
  surface(b, at) {
    const G = this.G, p = G.purr;
    // a grate 18 to 60 m from Purr if he is up top (he should see it come), the nearest such; else any grate
    let g = at || null, bd = 1e9;
    if (!at) for (const q of G.grates) {
      const d = p.layer === 'surface' ? dist(q.x, q.z, p.x, p.z) : rand(0, 50);
      if (p.layer === 'surface' && (d < 18 || d > 60)) continue;
      if (d < bd) { bd = d; g = q; }
    }
    if (!g) g = G.grates[(Math.random() * G.grates.length) | 0];
    this.endAct(b);
    this.toLayer(b, 'surface');
    b.x = g.x; b.z = g.z; b.from = g;
    this.ready(b);
    b.hunt = true; b.patrol = false; // tonight it goes after Purr wherever he is, up top or below
    G.S.roar(); G.shake(0.3);
    G.combat.burst(g.x, 0.3, g.z, 0x6b5a45, 24, 'surface', 5); G.combat.splash(g.x, g.z, 'surface');
    G.incident(g.x, g.z, 'surface', 'boss');
    G.toast('It is out on the streets. Watch out, Purr!', 'bad');
  }
  // (v58) One of the King's children at the rats' relay for `secs` (tower.js): one already met and still alive, up the entrance
  // beside it from its den, or called over from the streets while Purr is far off. It works there, fights him when he
  // comes near, and goes again when its time is up.
  visit(secs) {
    const p = this.G.purr, L = this.kids.filter((b) => b.met && !b.dead && !b.flee && b.child < 5 && (b.state === 'away' || b.state === 'patrol' || (b.state === 'fight' && b.layer === 'surface' && b.hunt && !b.act && !b.hop && !(p.layer === 'surface' && dist2(b.x, b.z, p.x, p.z) < 484))));
    const b = L[(Math.random() * L.length) | 0];
    if (!b) return null;
    if (b.layer !== 'surface' || b.state !== 'fight') { this.surface(b, this.G.grates[6]); b.hunt = false; }
    b.visit = secs;
    return b;
  }
  // its time there, every frame of it; true while it is busy with the relay (else it fights as usual)
  visiting(b, dt, onLayer) {
    const G = this.G, p = G.purr, W = G.tower;
    b.visit -= dt;
    if (!W.on || b.visit <= 0) { b.visit = 0; if (!b.hunt) { this.endAct(b); b.state = 'leave'; b.t = 0; return true; } return false; }
    if (b.act || b.hop || (onLayer && dist(p.x, p.z, W.x, W.z) < 13)) return false;
    const d = dist(b.x, b.z, W.x, W.z);
    if (d > 2.7) this.go(b, dt, 'tower', W.x, W.z, this.sp(b) * 0.9);
    else { b.yaw += angDiff(b.yaw, Math.atan2(W.x - b.x, W.z - b.z)) * Math.min(1, dt * 4); if (Math.random() < dt * 3) G.combat.spark(W.x + (b.x - W.x) * 0.45, 1.1, W.z + (b.z - W.z) * 0.45, b.x - W.x, b.z - W.z, 0xffc060, 3, 'surface', 2.6); }
    b.u += ((d > 2.7 ? 0 : 1) - b.u) * Math.min(1, dt * 3);
    return true;
  }
  // A fresh fight: cooldowns, phase from the health it has left, poses.
  ready(b) {
    royalJobs(1e9, b.lk); // it could come before the background sculpting is done: finish this one now
    b.state = 'arrive'; b.t = 0; b.fightT = 0;
    b.dmgMul = (1 + 0.015 * Math.min(this.feed(), 30)) * (b.child ? KID.dmg : 1);
    b.cd = { bite: 1, slam: 2.5, charge: 3, hurl: 5, quake: 4, sweep: 0, summon: 6, volley: 2.5, rain: 5, pounce: 3.5, spray: 2, burrow: 7, whip: 1, leap: 4, grab: 1.5, dash: 2.5, screech: 4, wpn: 2.5, gun: 1.5, flea: 4, crackers: 2, sludge: 5, trap: 6 };
    b.hpFrac = Math.max(0, b.hp / b.maxHp);
    b.phase = b.hpFrac > 0.6 ? 1 : b.hpFrac > 0.3 ? 2 : 3;
    b.act = null; b.enraged = false; b.inherit = false; b.hidden = false; b.behindT = 0; b.rise = 0; b.summons = 0; b.hop = null; b.stuckT = 0;
    b.orbit = Math.random() < 0.5 ? 1 : -1; b.orbitT = rand(4, 7);
    b.u = 0; b.up = false; b.upT = rand(4, 7); b.rear = 0; // u: 0 = usual gait, 1 = walking upright
    b.m.root.visible = true;
  }
  // Dawn: the hunt is over. Royals in the streets go back down the nearest grate with the rest of the Gnawers; one that
  // followed Purr below stays where it is.
  dawn() {
    for (const b of Object.values(this.bosses)) {
      if (b.state !== 'fight' && b.state !== 'arrive') continue;
      b.hunt = false; b.visit = 0;
      if (b.layer === 'surface') { this.endAct(b); b.state = 'leave'; b.t = 0; }
    }
  }

  startFinale() {
    this.finale = true;
    const G = this.G;
    // (v51, 21 Dec) every Royal still alive is below at its lair, with the health it has (one still in the streets, or in
    // its den, goes straight there; one already below stays where it is); the gates do the rest (gates.js)
    for (const b of Object.values(this.bosses)) if (!b.dead) { this.endAct(b); b.hpFin = b.hp; this.toLairNow(b); }
    if (Object.values(this.bosses).every((b) => b.dead)) this.endT = 1.2;
    G.rats.dawn(); // the Gnawers abandon the streets to defend their Royals
  }

  // (v76) A day once more: every Royal still alive is back in its den, with the health it has, and comes up again when its time comes that night.
  home() {
    this.am4 = false;
    for (const b of Object.values(this.bosses)) if (!b.dead) {
      this.endAct(b); this.toLayer(b, 'sewer');
      b.state = 'away'; b.m.root.visible = b.lairOn = b.heal = b.hurtUp = b.flee = b.den = b.covered = b.back = b.hunt = b.patrol = false; b.ward = b.from = null; b.upNight = b.visit = 0;
    }
  }
  // Second chance after falling in the finale: the Royals heal back to the health they had when the finale began.
  retryFinale() {
    for (const b of Object.values(this.bosses)) if (!b.dead) { this.endAct(b); b.hp = b.hpFin || b.maxHp; b.state = 'away'; this.toLairNow(b); }
  }
  // (v51) put a Royal at its lair below at once (unseen: Purr is elsewhere), waiting there
  toLairNow(b) {
    b.lairOn = true; b.hunt = b.patrol = b.heal = b.flee = b.den = b.back = false; b.ward = null; b.visit = b.wake = 0; // (v78: one that had just been at the rats' relay went away below in the last fight, for good, and the game could not be won any more)
    if (b.layer === 'sewer' && (b.state === 'fight' || b.state === 'arrive')) return;
    this.toLayer(b, 'sewer'); this.ready(b);
    b.x = b.lair[0]; b.z = b.lair[1]; b.from = null; b.state = 'fight';
  }
  // (v51) the Royals alive below in sewer section s (gates.js)
  inSection(s) { return Object.values(this.bosses).filter((b) => !b.dead && b.layer === 'sewer' && (b.state === 'fight' || b.state === 'arrive' || b.state === 'patrol') && sectionAt(b.x, b.z) === s); }
  n5() { const s = this.G.st; return s.phase === 'night' && s.cycle >= TUNE.cycles && !s.endless; }
  // (v51, 21 Dec) Night 5: the King, the Queen and every child still alive come up (NIGHT5.order and .at, at most
  // NIGHT5.up in the streets at once). Purr below: one due waits at its lair instead. Hurt below half it goes down to
  // heal (updateBoss) and, healed, comes up again until 4 am, when every one in the streets goes below for good.
  night5() {
    const G = this.G, st = G.st, p = G.purr, f = st.phaseT / G.phaseLen(), N = NIGHT5;
    if (f >= N.am4) {
      if (!this.am4) {
        this.am4 = true;
        for (const b of Object.values(this.bosses)) if (!b.dead && b.layer === 'surface' && (b.state === 'fight' || b.state === 'arrive')) this.retreat(b, false);
        G.hint('4 AM. The Royals are going below to heal. Hunt them down in the sewers before they are back to full strength.', { prio: 3, force: true });
      }
      return;
    }
    let up = 0;
    for (const b of Object.values(this.bosses)) if (!b.dead && b.layer === 'surface' && b.state !== 'away' && b.state !== 'gone') up++;
    N.order.forEach((k, i) => {
      const b = this.bosses[k];
      if (b.dead || f < N.at[i] || b.layer === 'surface' || b.state === 'dying' || b.state === 'gone') return;
      const near = p.layer === 'sewer' && dist(b.x, b.z, p.x, p.z) < 22;
      const home = b.state === 'away' || b.state === 'patrol', ready = b.state === 'fight' && !near && (!b.lairOn || b.hpFrac >= 0.95);
      if (!home && !ready) return;
      if (p.layer === 'sewer') { if (home) this.toLairNow(b); return; } // he is below: it waits for him at home
      if (up >= N.up) return;
      up++;
      this.surface(b); b.lairOn = false;
      if (b.upNight === st.cycle) { if (b.kind === 'queen' && !b.child && b.hurtUp) { b.hurtUp = false; this.brood(b); } return; } // healed and back up
      b.upNight = st.cycle;
      if (b.child && b.met) G.story.say(b, line(b.codes.back));
      G.say('MESH', up === 1 ? `A much bigger rat came up through the ${b.from.ave} grate. It's heading towards you fast!` : 'A different big rat is up. Watch out and keep moving!', { prio: 2, force: true });
    });
  }
  // (v51) night 5: hurt below half (or at 4 am), a Royal in the streets heads down the nearest grate to its lair to heal
  retreat(b, hurt) {
    const G = this.G;
    this.endAct(b); b.state = 'leave'; b.t = 0; b.heal = true; b.hunt = false; b.visit = 0;
    if (!hurt) return;
    G.toast(`${b.B.name} is going below to heal!`, 'bad');
    b.hurtUp = true; // (v51, 21 Dec) the Queen comes back with her brood (brood)
    if (b.kind === 'king' && !b.child) this.rally(b, false); // his "Swarm him!" (G-43): the rats go for Purr as he turns to go
    this.tell(b, 'heal'); // the King's or Queen's line
    if (!this.healSaid) { this.healSaid = true; G.say('MESH', `${b.B.name} is hurt and heading below to heal. Follow it down, or hold the street.`, { prio: 2, force: true }); }
  }
  // (v51) waiting at its lair below: walk back there, healing while Purr isn't on it
  toLair(b, dt) {
    const [x, z] = b.lair;
    if (dist(b.x, b.z, x, z) > 1.3) this.go(b, dt, 'lair_' + b.lk, x, z, this.sp(b) * 0.8);
    else b.yaw += 0.25 * dt;
  }

  // ------------------------------------------------------------ update
  update(dt) {
    const G = this.G, p = G.purr, inSewer = p.layer === 'sewer', st = G.st;
    if (this.endT > 0 && G.mode === 'play' && (this.endT -= dt) <= 0) this.startOutro(); // (v78: not in the very frame in which Purr falls; it would never have come)
    // (v51) every night the King's children come up the grates to hunt Purr and lead the Gnawers: night n brings
    // children 1 to n (nights 1 to 4), each at its own time; the last night is night5(): the King and Queen come up
    // too, with every child still alive
    if (G.mode === 'play' && this.n5()) this.night5(); // (v51, 21 Dec) the last night: every Royal comes up
    else if (G.mode === 'play' && st.phase === 'night' && !st.endless) {
      const f = st.phaseT / G.phaseLen();
      for (const b of this.kids) {
        if (b.child > Math.min(st.cycle, 4) || b.dead || b.upNight === st.cycle || f < (st.cycle < 2 ? KID.first : KID.at[b.child - 1]) || b.state === 'dying' || b.state === 'gone') continue;
        b.upNight = st.cycle;
        if (b.layer === 'surface' && b.state !== 'away') { if (b.visit > 0) { b.hunt = true; b.visit = 0; } continue; }
        if (b.layer === 'sewer' && b.state === 'fight') { b.hunt = true; b.patrol = false; continue; } // (v51) already on him below
        const first = !this.kids.some((o) => o !== b && o.layer === 'surface' && (o.state === 'fight' || o.state === 'arrive'));
        this.surface(b);
        if (first) G.say('MESH', `A much bigger rat came up through the ${b.from.ave} grate. It's heading towards you fast!`, { prio: 2, force: true });
        else G.say('MESH', 'A different big rat is up. Watch out and keep moving!', { prio: 2, force: true });
        if (b.child === 1 && !b.met) G.story.talk('hand', { now: 1, ttl: 10 });
        if (b.met) G.story.say(b, line(b.codes.back));
      }
    }
    // (v51) by day the children already met (1 to 4) patrol round their parents' nests in the sewers; at dusk they go
    // back in, to come up the grates at night as before
    if (G.mode === 'play' && !st.endless && !this.finale) {
      const day = st.phase === 'day' || st.phase === 'dawn';
      for (const b of this.kids) {
        if (b.child > 4 || b.dead) continue;
        if (day && b.met && b.state === 'away') {
          this.startPatrol(b);
          if (!this.patrolSaid) { this.patrolSaid = true; G.hint("By day the King's children guard the two nests below. Go down ready for a fight.", { prio: 1 }); }
        } else if (!day && b.state === 'patrol') { b.state = 'away'; b.patrol = false; b.m.root.visible = false; }
      }
    }
    // the difficulty can change mid-run, and what the rats steal adds to it (v62): keep each Royal's share of health
    for (const b of Object.values(this.bosses)) { const mh = this.top(b); if (mh !== b.maxHp) { b.hp *= mh / b.maxHp; b.maxHp = mh; } }
    for (const n of Object.values(this.nests)) {
      n.hitT = Math.max(0, n.hitT - dt);
      if (n.dead) continue;
      // guards
      const guards = G.rats.list.filter((r) => !r.dead && r.type === 'guard' && r.home === n).length;
      n.guardT -= dt;
      if (guards < 3 && n.guardT <= 0) { n.guardT = 18; G.rats.spawn('guard', n.x + rand(-3, 3), n.z + (n.z < 0 ? 3.5 : -3.5), 'sewer', { home: n }); }
      // breeding spawns while Purr is underground
      if (inSewer && G.mode === 'play') {
        n.spawnT -= dt;
        if (n.spawnT <= 0 && G.rats.countLayer('sewer') < TUNE.caps.sewer) {
          n.spawnT = (this.finale ? 2.6 : 4.2) - Math.min(1.6, this.feed() * 0.08);
          const type = Math.random() < 0.35 ? 'gnaw' : 'nibbler';
          const k = type === 'gnaw' ? 3 : 1;
          for (let i = 0; i < k; i++) G.rats.spawn(type, n.x + rand(-1.5, 1.5), n.z + (n.z < 0 ? 2.5 : -2.5), 'sewer', { emerge: true });
        }
      }
    }
    for (const b of Object.values(this.bosses)) { if (this.finale && !b.dead && b.state === 'away') this.toLairNow(b); this.updateBoss(b, dt, p.layer === b.layer); } // (v78: whoever is alive in the last fight is at its lair, whatever came before)
    void inSewer;
  }

  updateBoss(b, dt, onLayer) {
    const G = this.G, p = G.purr;
    b.t += dt;
    b.hitT = Math.max(0, (b.hitT || 0) - dt);
    b.rise = Math.max(0, (b.rise || 0) - dt);
    if (b.state === 'away' || b.state === 'gone') return; // (a fallen Royal used to keep fighting, unseen)
    if (b.state === 'dying') { if (b.t > 2.2) { b.state = 'gone'; b.m.root.visible = false; } return; }
    const a = ROYAL_ARCH[b.kind];
    if (b.state === 'arrive') {
      const k = Math.min(1, b.t / 1.6);
      if (b.from) { // climbing out of a curb grate (the body rises on the spot), or dropping down a ladder shaft
        if (!b.from.down && Math.random() < dt * 10) G.combat.burst(b.x + rand(-0.6, 0.6), 0.2, b.z + rand(-0.6, 0.6), 0x6b5a45, 2, 'surface', 2.5);
        if (k >= 1) { b.state = 'fight'; b.from = null; }
        return;
      }
      b.x = a.x + (b.ao || 0); b.z = a.wallZ + (a.z - a.wallZ) * Math.max(0, k) + (a.z > a.wallZ ? 0.6 : -0.6) * Math.max(0, k);
      b.yaw = a.z > a.wallZ ? 0 : Math.PI;
      if (k >= 1) { b.state = 'fight'; if (!this.L(b).free(b.x, b.z, this.bodyR(b))) this.L(b).unstick(b, this.bodyR(b)); }
      return;
    }
    if (b.state === 'patrol') { // (v51) by day: walking its loop; Purr seen within 11 m (in a clear line) starts a fight
      const dP = onLayer ? dist(b.x, b.z, p.x, p.z) : 1e9;
      if (dP < 11 && G.sight.see(b.x, b.z, p.x, p.z, 'sewer')) { this.engage(b); return; }
      const w = b.route[b.wp];
      if (dist(b.x, b.z, w[0], w[1]) < 0.9) b.wp = (b.wp + 1) % b.route.length;
      this.walk(b, w[0], w[1], dt, 0.45, 0.2, true);
      b.u += (0 - b.u) * Math.min(1, dt * 3);
      return;
    }
    if (b.state === 'leave') { // dawn: back down the nearest grate (or, if it can't get there, it slips away)
      if (b.hop) { this.hopStep(b, dt); return; } // (v52: over the fences on its way home too; told to go in mid-hop it walked home in the air)
      if (b.flee) { for (const k in b.cd) b.cd[k] -= dt; if (this.fightBack(b, dt, onLayer)) return; } // (v51, 22 Dec) a hurt child fights back on its way
      b.u *= 1 - Math.min(1, dt * 3);
      let g = G.grates[0], bd = 1e9;
      for (const q of G.grates) { const d = dist2(q.x, q.z, b.x, b.z); if (d < bd) { bd = d; g = q; } }
      if (bd > 1.4 * 1.4 && b.t < 14) { this.go(b, dt, 'grate', g.x, g.z, this.sp(b) * (b.child ? 0.8 : 1.1)); return; }
      G.combat.burst(b.x, 0.3, b.z, 0x6b5a45, 18, 'surface', 4); G.combat.splash(b.x, b.z, 'surface');
      if (b.heal) { // (v51) night 5: down the shaft below, then on to its lair to heal
        const l = G.ladders.find((q) => q.id === G.grates.indexOf(g)) || G.ladders[0];
        this.endAct(b); this.toLayer(b, 'sewer');
        b.heal = false; b.lairOn = !b.flee; b.den = b.flee; b.x = l.x; b.z = l.z; b.from = { x: l.x, z: l.z, ave: g.ave, down: true }; b.state = 'arrive'; b.t = 0.8;
        if (!this.L(b).free(b.x, b.z, this.bodyR(b))) this.L(b).unstick(b, this.bodyR(b));
        return;
      }
      b.state = 'away'; b.m.root.visible = false; this.toLayer(b, 'sewer');
      return;
    }
    // fight (v21: no Royal retreats to its den any more; it fights on until it falls)
    b.fightT += dt;
    for (const k in b.cd) b.cd[k] -= dt;
    // (v51, 21 Dec, add-on 2) on its way into the den; Purr catching up with a sibling turns it on him again
    const dPu = onLayer ? dist(b.x, b.z, p.x, p.z) : 1e9;
    if (b.ward && (b.ward.dead || b.ward.state === 'away')) { b.ward = null; b.back = true; } // its ward is safe (or down)
    if (b.back && dPu > 12) { b.back = false; b.den = true; b.t = 0; } // ... and Purr isn't on it: back in
    if (b.den) {
      if (b.flee && !b.covered && onLayer) { b.covered = true; this.cover(b); }
      if (!b.flee && dPu < 9) { b.den = false; b.back = true; }
      else { if (!(b.flee && this.fightBack(b, dt, onLayer)) && !this.intoDen(b, dt)) b.u *= 1 - Math.min(1, dt * 3); return; }
    }
    // (v51, 21 Dec) night 5: hurt below half in the streets, it goes below to heal; at its lair it heals, Purr not on it
    if (b.layer === 'surface' && b.hpFrac < 0.5 && this.n5() && (!b.act || b.act.kind === 'recover')) { this.retreat(b, true); return; }
    if (b.lairOn && b.layer === 'sewer' && b.hp < b.maxHp && G.time - b.hitAt > 4 && !(onLayer && (b.wake > 0 || dist(b.x, b.z, p.x, p.z) < 12))) {
      b.hp = Math.min(b.maxHp, b.hp + b.maxHp * NIGHT5.heal * dt); b.hpFrac = b.hp / b.maxHp;
      if (Math.random() < dt * 3) G.combat.burst(b.x + rand(-0.5, 0.5), rand(0.4, 1.4), b.z + rand(-0.5, 0.5), 0x7dff9a, 1, 'sewer', 0.8);
    }
    // (v51, 21 Dec) the Queen in the finale, at her lair, has a line
    if (onLayer && b.met && this.finale && b.kind === 'queen' && !b.child && dist(b.x, b.z, p.x, p.z) < 14) this.tell(b, 'lair');
    // in the streets, off-screen: the edge of the screen points at it
    if (b.layer === 'surface' && (b.incT -= dt) <= 0) { b.incT = 2.5; G.incident(b.x, b.z, 'surface', 'boss'); }
    // Every so often a royal rears up and walks upright for a few seconds (a little slower, but towering).
    b.upT -= dt; b.rear = Math.max(0, b.rear - dt);
    if (b.upT <= 0) { b.up = !b.up; b.upT = b.up ? rand(3.5, 6) : rand(5, 9) * (b.kind === 'king' ? 1.6 : 1); }
    // three phases: below 60% and 30% health (or at once, when the other Royal falls) new attacks unlock
    const ph = b.enraged ? 3 : b.hpFrac > 0.6 ? 1 : b.hpFrac > 0.3 ? 2 : 3;
    if (ph > b.phase && (!b.act || b.act.kind === 'recover')) { b.phase = ph; this.phaseUp(b); }
    if (b.visit > 0 && this.visiting(b, dt, onLayer)) return;
    const dP = onLayer ? dist(b.x, b.z, p.x, p.z) : 1e9, here = sectionAt(b.x, b.z), there = sectionAt(p.x, p.z), trap = onLayer && G.gates.trap;
    b.bar = trap && (trap.s === here) !== (trap.s === there); // (v81) shut gates between them: it stops at the bars and shoots, but doesn't leap through them
    // (v81, the owner: "when i am in their sight, proximity, around 20m … they should charge already and attack") At its lair it goes for him as soon as it sees him within 22 m
    // (not through shut gates) or he hits it from anywhere, and gives up after 6 s without either. Before, it stood there and let itself be shot from the next part of the sewers
    if (b.lairOn && !b.hunt) b.wake = dP < 40 && (G.time - b.hitAt < 0.2 || (dP < 22 && !b.bar && G.sight.see(b.x, b.z, p.x, p.z, b.layer))) ? 6 : (b.wake || 0) - dt;
    const off = b.lairOn && !b.hunt && !(b.wake > 0) && (dP > 24 || (dP > 10 && there !== here)); // (off: it waits at its lair, he is far off)
    if (b.hop) this.hopStep(b, dt);
    else if (b.act) { this.runAct(b, dt, dP, onLayer); if (onLayer && b.act && /^w_[^s]/.test(b.act.kind)) { if (b.kind === 'queen' || dP < 9) this.circle(b, dP, dt); else this.walk(b, p.x, p.z, dt, 1, 6); } } // (v64: a child runs while it fires; v77: all of them, and while they throw something too)
    else if (onLayer && !b.met && !off) { // (v62) the first time: it comes up to him without a blow, and rears up before him (a fence between them: after a moment all the same)
      const see = G.sight.see(b.x, b.z, p.x, p.z, b.layer, false); b.nw = dP < 10 ? (b.nw || 0) + dt : 0;
      if (dP < 10 && (see ? dP < 8 || b.nw > 1 : b.nw > 2.5)) this.meet(b);
      if (dP > 5) this.walk(b, p.x, p.z, dt, 1.25, 1.2); else b.yaw += angDiff(b.yaw, Math.atan2(p.x - b.x, p.z - b.z)) * Math.min(1, dt * 5);
    } else if (!onLayer) { if (b.hunt && !(b.layer === 'sewer' && b.hpFrac < 0.5 && this.n5())) this.follow(b, dt); else if (b.patrol && !this.finale && G.st.phase !== 'night' && G.st.phase !== 'sunset') this.backToPatrol(b); else if (b.lairOn || b.hunt) { b.hunt = false; b.lairOn = true; this.toLair(b, dt); } } // Purr went up or down: on a hunt it follows him (v51: on night 5 not when hurt below half: it goes to its lair); a day patrol goes back to its loop; otherwise it waits where it is
    else if (b.patrol && !b.hunt && !this.finale && dP > 30) this.backToPatrol(b); // he got far away below
    else if (off) this.toLair(b, dt); // (v51) he is far off: back to its lair
    else {
      if (dP < (b.m.quad && !b.child ? 1.85 : 1.6) && b.cd.bite <= 0) { b.cd.bite = b.child ? 0.9 : 1.2; G.hurtPurr(this.dmg(b, b.B.dmg * 0.8), b.x, b.z, 'bite'); } // (v70: the Queen's head is that far out before her)
      const busy = b.kind === 'king' ? this.kingChoose(b, dP, dt) : this.queenChoose(b, dP);
      if (!busy) {
        if (b.kind === 'queen') this.circle(b, dP, dt);
        else this.walk(b, p.x, p.z, dt, b.phase >= 3 ? 1.25 : 1.1, 1.2); // the King stalks Purr without letting up
      }
    }
    const want = b.act ? b.act.up || 0 : b.up || b.rear > 0 ? 1 : 0;
    b.u += (want - b.u) * Math.min(1, dt * 3.5);
  }
  // On a night hunt Purr changed layers: the Royal heads for the nearest grate (or ladder) and goes after him.
  follow(b, dt) {
    const G = this.G, up = b.layer === 'sewer', exits = up ? G.ladders : G.grates;
    let e = exits[0], bd = 1e9;
    for (const q of exits) { const d = dist2(q.x, q.z, b.x, b.z); if (d < bd) { bd = d; e = q; } }
    if (bd > 1.6 * 1.6) { this.go(b, dt, up ? 'ladder' : 'grate', e.x, e.z, this.sp(b) * 1.05); return; }
    const gi = up ? e.id : G.grates.indexOf(e), g = G.grates[gi], to = up ? g : G.ladders.find((l) => l.id === gi) || e;
    this.endAct(b);
    G.combat.burst(b.x, 0.3, b.z, 0x6b5a45, 16, b.layer, 4);
    this.toLayer(b, up ? 'surface' : 'sewer');
    b.x = to.x; b.z = to.z; b.from = { x: to.x, z: to.z, ave: g.ave, down: !up };
    b.state = 'arrive'; b.t = 0.8; b.act = null;
    if (!this.L(b).free(b.x, b.z, this.bodyR(b))) this.L(b).unstick(b, this.bodyR(b));
    G.S.growl();
    G.toast(`${b.B.name} followed you ${up ? 'up' : 'down'}!`, 'bad');
    if (up) G.incident(b.x, b.z, 'surface', 'boss');
  }

  // ------------------------------------------------------------ attacks
  // Warnings last longer on Rookie and less on Hard; cooldowns shorten with each phase.
  W() { return this.G.D.warn || 1; }
  mul(b) { return [1, 0.85, 0.7][b.phase - 1] * (this.G.D.bcd || 1) * b.B.rest; }
  // (v62, the owner) full health: the King, the Queen, Greata and Drat grow with what the rats have stolen; the children's speed
  top(b) { const o = TUNE.loot; return b.B.hp * (b.child ? this.G.D.boss : this.G.D.royal) * (1 + (!b.child ? o.royal : b.child > 3 ? o.kid : 0) * (this.G.st ? this.G.might : 0)); }
  sp(b) { return this.G.D.kid * (b.child ? 1 : b.B.speed); }
  dmg(b, d) { return d * (b.dmgMul || 1) * TUNE.royal.dmg; }
  startAct(b, kind, T, o = {}) { b.act = { kind, t: 0, T, step: 'wind', ...o }; return true; }
  endAct(b) {
    // (v53) stopped in mid-leap over a wall (Purr took a grate just then), it came down inside the wall and stayed there
    const a = b.act, r = this.bodyR(b); if (a && a.step === 'air' && !b.dead && !this.L(b).free(b.x, b.z, r) && !this.L(b).unstick(b, r)) { b.x = a.x0; b.z = a.z0; }
    b.act = null; b.hidden = false;
  }
  recover(b, T, up = 0) { this.endAct(b); this.startAct(b, 'recover', T * b.B.rest, { up }); }
  // Where Purr will be in t seconds (kept out of the walls). `L` is the layer the Royal is on.
  lead(t, max = 5, L = this.G.sew) {
    const p = this.G.purr, x = p.x + clamp(p.vx * t, -max, max), z = p.z + clamp(p.vz * t, -max, max);
    return L.free(x, z, 0.3) ? { x, z } : { x: p.x, z: p.z };
  }
  // (v62, the owner) The children aim better: every other time at the spot where he will really be when it lands (T seconds on), else at where he is
  aim(b, T, L) { return Math.random() < 0.7 ? this.lead(T, 12, L) : { x: this.G.purr.x, z: this.G.purr.z }; }
  // ... and where something at v m/s from (x, z), let go in t0 seconds, meets him if he keeps going
  meetAt(x, z, v, L, t0 = 0) {
    const p = this.G.purr; let t = t0 + dist(x, z, p.x, p.z) / v;
    for (let i = 0; i < 4; i++) t = Math.min(1.7, t0 + dist(x, z, p.x + p.vx * t, p.z + p.vz * t) / v);
    return this.lead(t, 14, L);
  }
  // A free spot near (x, z), up to r metres away.
  near(x, z, r0, r1, L = this.G.sew) {
    for (let k = 0; k < 8; k++) { const a = rand(0, 6.283), d = rand(r0, r1), qx = x + Math.sin(a) * d, qz = z + Math.cos(a) * d; if (L.free(qx, qz, 0.3)) return { x: qx, z: qz }; }
    return { x, z };
  }
  phaseUp(b) {
    const G = this.G;
    this.endAct(b);
    this.startAct(b, 'roar', 1.1, { up: 1 });
    G.S.roar(); G.shake(0.45);
    G.combat.wave(b.x, b.z, 11, 5, this.dmg(b, 6), b.kind === 'king' ? 0xff4a3a : PAL.cheese, b.layer, 'roar');
    G.combat.burst(b.x, 0.3, b.z, 0x6b5a45, 18, b.layer, 5);
    b.cd.summon = 0.9;
    if (b.phase === 3) G.toast(`${b.B.name} is enraged!`, 'bad');
  }
  summon(b) {
    if (b.layer === 'surface' ? this.G.rats.room < 5 : b.child && this.G.rats.countLayer(b.layer) >= TUNE.caps.sewer) { b.cd.summon = 4; return; } // (v51) not past the rat cap where it is (below, only a child)
    const G = this.G, sets = b.inherit ? [b.kind, b.kind === 'king' ? 'queen' : 'king'] : [b.kind];
    const k = sets[(b.summons++) % sets.length], two = b.phase >= 2, L = this.L(b);
    const spawn = (type, n) => { for (let i = 0; i < n; i++) { const q = this.near(b.x, b.z, 0.8, 2.4, L); G.rats.spawn(type, q.x, q.z, b.layer, { emerge: true }); } };
    if (k === 'king') { if (two) { b.cd.summon = 18; spawn('guard', 2); } else { b.cd.summon = 10; spawn('nibbler', 4); } } // royal guard
    else { b.cd.summon = 11; if (two) { spawn('spitter', 2); spawn('gnaw', 3); } else spawn('gnaw', 5); } // brood call
    b.cd.summon *= G.D.bcd || 1;
  }

  // The King, a bruiser: telegraphed charges into walls, slams, hurled rubble, quake rings, a tail sweep and (v21) a
  // grab-and-throw up close and a leaping smash from mid range.
  kingChoose(b, dP, dt) {
    const G = this.G, p = G.purr, W = this.W(), mul = this.mul(b), ly = b.layer;
    const see = G.sight.see(b.x, b.z, p.x, p.z, ly);
    // standing behind him is no longer safe
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), front = (p.x - b.x) * fx + (p.z - b.z) * fz;
    const behind = dP < 3.6 && front < -0.35 * dP;
    b.behindT = behind ? b.behindT + dt : Math.max(0, b.behindT - dt * 2);
    if (b.behindT > 1.5 && b.cd.sweep <= 0) { b.behindT = 0; b.cd.sweep = b.child ? 2.2 : 3; G.S.growl(); G.combat.mark(b.x, b.z, 3.5, 0.35 * W, 0, ly, false); return this.startAct(b, 'sweep', 0.35 * W, { danger: true }); }
    if (dP < 2.4 && front > 0.35 * dP && b.cd.grab <= 0) { b.cd.grab = 7 * mul; G.S.growl(); return this.startAct(b, 'grab', 0.42 * W, { up: 0.5, danger: true }); }
    if (G.arsenal.pick(b, dP, see)) return true; // (v51, 21 Dec) the Gnawer arsenal
    if (dP < 4.6 && see && b.cd.slam <= 0) { // (v77: only when it sees him: it stood behind a fence and beat the ground)
      b.cd.slam = 4.6 * mul;
      const r = b.phase >= 2 ? 5.2 : 4.5;
      G.combat.mark(b.x, b.z, r, 0.95 * W, 0, ly, false); G.S.growl();
      return this.startAct(b, 'slam', 0.95 * W, { r, up: 1, danger: true });
    }
    if (b.phase >= 3 && b.cd.quake <= 0 && dP < 13 && see) { b.cd.quake = 9 * mul; G.S.growl(); G.combat.mark(b.x, b.z, 2.2, 0.75 * W, 0, ly, false); return this.startAct(b, 'quake', 0.75 * W, { n: 3, up: 1, danger: true }); }
    if (b.cd.leap <= 0 && dP > 6 && dP < 15 && see && !b.bar) { b.cd.leap = 8.5 * mul; G.S.growl(); return this.startAct(b, 'leap', 0.55 * W, { danger: true }); }
    if (b.phase >= 2 && b.cd.hurl <= 0 && dP > 5 && dP < 18 && see) { b.cd.hurl = 7 * mul; G.S.growl(); return this.startAct(b, 'hurl', 0.65 * W, { up: 1 }); }
    if (b.cd.charge <= 0 && dP > 4.5 && dP < 24 && this.clear(b, p.x, p.z)) { b.cd.charge = 4.5 * mul; return this.windCharge(b, G.D.combo ? b.phase : 1, 0.45 * W); }
    if (b.cd.summon <= 0) this.summon(b);
    return false;
  }
  windCharge(b, n, T) {
    const G = this.G, p = G.purr;
    const d = dist(b.x, b.z, p.x, p.z) || 1;
    G.S.growl();
    return this.startAct(b, 'charge', T, { n, ax: (p.x - b.x) / d, az: (p.z - b.z) / d, danger: true, fore: Math.random() < 0.75 });
  }

  // The Queen, a skirmisher and caster: circles Purr, leads her volleys, rains acid, pounces, sprays and burrows.
  queenChoose(b, dP) {
    const G = this.G, p = G.purr, W = this.W(), mul = this.mul(b), ly = b.layer;
    const see = G.sight.see(b.x, b.z, p.x, p.z, ly);
    if (dP < 2.8 && b.cd.whip <= 0) { b.cd.whip = b.child ? 1.2 : 1.6; G.hurtPurr(this.dmg(b, 16), b.x, b.z, 'whip'); }
    if (G.arsenal.pick(b, dP, see)) return true; // (v51, 21 Dec) the Gnawer arsenal
    // (v21) a screech that rattles Purr (he slows for a moment), and a zig-zag dash that ends in a claw
    if (b.phase >= 2 && b.cd.screech <= 0 && dP < 10.5 && see) { b.cd.screech = 12 * mul; G.S.hiss(0.75); return this.startAct(b, 'screech', 0.55 * W, { up: 1, danger: true }); }
    if (b.cd.dash <= 0 && dP > 3.2 && dP < 10 && see) { b.cd.dash = 6.5 * mul; G.S.hiss(0.75); return this.startAct(b, 'dash', 0.28 * W, { danger: true }); }
    if (b.phase >= 3 && b.cd.spray <= 0 && dP < 6.5 && see) {
      b.cd.spray = 8 * mul;
      const a0 = Math.atan2(p.x - b.x, p.z - b.z), T = 0.5 * W;
      G.S.hiss(0.75);
      return this.startAct(b, 'spray', T, { a0, dir: Math.random() < 0.5 ? 1 : -1, up: 1, danger: true, tick: 0 });
    }
    if (b.phase >= 3 && b.cd.burrow <= 0 && dP > 4) { b.cd.burrow = 12 * mul; G.S.rumble(); G.combat.burst(b.x, 0.3, b.z, 0x6b5a45, 16, ly, 4); return this.startAct(b, 'burrow', 0.5, { danger: true }); }
    if (b.phase >= 2 && b.cd.pounce <= 0 && dP > 4 && dP < 14 && see && !b.bar) { b.cd.pounce = 7 * mul; return this.startAct(b, 'pounce', 0.3 * W, { danger: true }); }
    if (b.phase >= 2 && b.cd.rain <= 0 && dP < 16) { b.cd.rain = 9 * mul; G.S.screech(0, 0.75); return this.startAct(b, 'rain', 0.6 * W, { up: 1 }); }
    if (b.cd.volley <= 0 && dP < 16 && see) { b.cd.volley = 3.6 * mul; return this.startAct(b, 'volley', 0.5 * W, { up: 1 }); }
    if (b.cd.summon <= 0) this.summon(b);
    return false;
  }
  // Circle Purr at 6-9 m instead of walking straight at him; turn the other way now and then, or when cornered.
  circle(b, dP, dt) {
    const G = this.G, p = G.purr;
    const see = this.clear(b, p.x, p.z); if (dP > 12 || !see) { this.walk(b, p.x, p.z, dt, 1, see ? 4.5 : 1.3); return; }
    b.orbitT -= dt;
    const R = dP < 5 ? 8.5 : 7.5, ang = Math.atan2(b.x - p.x, b.z - p.z) + b.orbit * 0.75;
    let tx = p.x + Math.sin(ang) * R, tz = p.z + Math.cos(ang) * R;
    if (b.orbitT <= 0 || !this.clear(b, tx, tz)) {
      b.orbit = -b.orbit; b.orbitT = rand(4, 7); tx = p.x + Math.sin(ang + b.orbit * 1.5) * R; tz = p.z + Math.cos(ang + b.orbit * 1.5) * R;
      if (!this.clear(b, tx, tz)) { this.walk(b, p.x, p.z, dt, 1, 3); return; } // (v77) no way round to either side (it stood behind a gate): straight at him
    }
    const x0 = b.x, z0 = b.z;
    this.walk(b, tx, tz, dt, 1.05, 0.3, true);
    if (hyp(b.x - x0, b.z - z0) < dt * 0.5) b.orbitT = 0; // stuck against a wall: swap direction
    b.yaw += angDiff(b.yaw, Math.atan2(p.x - b.x, p.z - b.z)) * Math.min(1, dt * 6); // keep her eyes on Purr
  }

  runAct(b, dt, dP, onLayer) {
    const G = this.G, p = G.purr, L = this.L(b), ly = b.layer, br = this.bodyR(b), a = b.act, W = this.W();
    a.t += dt;
    if (!onLayer && a.kind !== 'recover' && !(a.kind === 'grab' && a.step === 'hold')) { this.recover(b, 0.3); return; }
    const face = (x, z, k = 10) => { b.yaw += angDiff(b.yaw, Math.atan2(x - b.x, z - b.z)) * Math.min(1, dt * k); };
    switch (a.kind) {
      case 'recover': case 'roar': if (a.t >= a.T) this.endAct(b); return;
      case 'stun': // dazed: stars circle his crown
        for (let k = 0; k < 3; k++) { const q = G.time * 5 + k * 2.09; G.combat.glow(b.x + Math.cos(q) * 0.5, 2.25 + Math.sin(q * 2) * 0.06, b.z + Math.sin(q) * 0.5, PAL.gold, 0.2, ly); }
        if (Math.random() < dt * 4) G.combat.burst(b.x + rand(-0.4, 0.4), 2.2, b.z + rand(-0.4, 0.4), PAL.gold, 1, ly, 1.2);
        if (a.t >= a.T) this.endAct(b);
        return;
      case 'slam':
        if (a.t >= a.T) {
          G.combat.burst(b.x, 0.3, b.z, 0x6b5a45, 20, ly, 6); // no coloured ring: dust and debris only
          G.S.boom(); G.shake(0.45);
          if (dP < a.r) G.hurtPurr(this.dmg(b, b.B.dmg), b.x, b.z, 'slam');
          this.recover(b, 0.4, 1);
        }
        return;
      case 'charge': {
        if (a.step === 'wind') {
          if (a.t < a.T * 0.8) { const q = a.fore ? this.meetAt(b.x, b.z, 16, L, a.T - a.t) : p, d = dist(b.x, b.z, q.x, q.z) || 1; a.ax = (q.x - b.x) / d; a.az = (q.z - b.z) / d; } // then the aim locks (v62: a child's later, and every other time it cuts him off)
          face(b.x + a.ax, b.z + a.az, 14);
          const reach = 16 * 1.3, w = G.sight.hit(b.x, b.z, b.x + a.ax * reach, b.z + a.az * reach, ly);
          const len = w >= 0 ? Math.max(1, w) : reach;
          if (Math.random() < dt * 8) G.combat.burst(b.x - a.ax * 0.6, 0.1, b.z - a.az * 0.6, 0x6b5a45, 1, ly, 1.5); // pawing the floor
          if (a.t >= a.T) {
            a.step = 'run'; a.t = 0; a.T = 1.3;
            G.S.roar(); G.shake(0.15);
            const s = (p.x - b.x) * a.ax + (p.z - b.z) * a.az, off = Math.abs((p.x - b.x) * a.az - (p.z - b.z) * a.ax);
            if (s > 0 && s < len && off < 1.8) G.reflex(b.x, b.z);
          }
          return;
        }
        const sp = b.phase >= 3 ? 17.5 : 16, x0 = b.x, z0 = b.z;
        L.move(b, a.ax * sp * dt, a.az * sp * dt, br); this.offCar(b);
        const moved = hyp(b.x - x0, b.z - z0);
        if (Math.random() < dt * 14) G.combat.burst(b.x - a.ax * 0.8, 0.12, b.z - a.az * 0.8, ly === 'sewer' && L.inCanal(b.x, b.z) ? PAL.slime : 0x6b5a45, 2, ly, 2);
        if (onLayer && dist(b.x, b.z, p.x, p.z) < 1.7) {
          if (G.hurtPurr(this.dmg(b, b.B.dmg * 1.25), b.x - a.ax * 2, b.z - a.az * 2, 'charge')) { p.vx += a.ax * 7; p.vz += a.az * 7; }
          this.recover(b, 0.55); return;
        }
        if (moved < sp * dt * 0.45) { // slammed into a wall: dazed, and he takes extra damage meanwhile (v77: a fence it clears in its run, and a child is up again sooner)
          if (ly === 'surface' && this.tryHop(b, a.ax, a.az)) return;
          G.combat.burst(b.x + a.ax * 0.9, 1.2, b.z + a.az * 0.9, 0x8a6a52, 22, ly, 5);
          G.combat.burst(b.x + a.ax * 0.9, 2.2, b.z + a.az * 0.9, 0x5e544a, 10, ly, 2.5);
          G.combat.ring(b.x, b.z, 3, PAL.gold, 0.4, ly);
          G.S.stomp(); G.S.boom(); G.shake(0.38);
          this.endAct(b); this.startAct(b, 'stun', (b.child ? 0.4 : 1.2) * Math.max(1, W));
          return;
        }
        if (a.t >= a.T) {
          if (a.n > 1) { const n = a.n - 1; this.endAct(b); this.windCharge(b, n, 0.3 * W); return; } // re-aim and go again
          this.recover(b, 0.35);
          // finale team-up: the Queen pounces on Purr while he recovers from the dodge
          const q = this.bosses.queen;
          if (this.finale && G.D.combo && q.state === 'fight' && !q.act && dist(q.x, q.z, p.x, p.z) < 14) { q.cd.pounce = Math.min(q.cd.pounce, 0.4); this.combos++; }
        }
        return;
      }
      case 'hurl':
        if (a.step === 'wind') {
          face(p.x, p.z, 6);
          if (a.t >= a.T) {
            const n = (b.child ? 4 : 3) + (G.D.extra || 0), aim = this.lead(0.95 * W, 12, L);
            for (let i = 0; i < n; i++) { const q = i === 1 ? { x: p.x, z: p.z } : i ? this.near(aim.x, aim.z, 1.2, 2.6, L) : aim; G.combat.rock(b.x, b.z, q.x, q.z, (0.95 + 0.12 * i) * W, this.dmg(b, 18), ly); }
            G.S.whoosh();
            this.recover(b, 0.45, 1); b.act.thrown = true;
          }
        }
        return;
      case 'quake':
        if (a.t >= a.T) { // a stomp: one shock ring per hop
          G.S.stomp(); G.S.boom(); G.shake(0.42);
          G.combat.burst(b.x, 0.2, b.z, 0x6b5a45, 16, ly, 5);
          G.combat.wave(b.x, b.z, 7.5, 14, this.dmg(b, 16), 0xffa040, ly);
          if (--a.n > 0) { a.t = 0; a.T = 0.8; } else this.recover(b, 0.5);
        }
        return;
      case 'sweep':
        if (a.step === 'wind') {
          if (a.t >= a.T) {
            a.step = 'spin'; a.t = 0; a.T = 0.32;
            G.S.whoosh();
            const rx = p.x - b.x, rz = p.z - b.z, d = hyp(rx, rz) || 1;
            const front = (rx * Math.sin(b.yaw) + rz * Math.cos(b.yaw)) / d > 0.7; // only the front quarter is safe
            if (d < 3.6 && !front && G.hurtPurr(this.dmg(b, 16), b.x, b.z, 'tail')) { p.vx += (rx / d) * 5; p.vz += (rz / d) * 5; }
          }
        } else if (a.t >= a.T) this.recover(b, 0.3);
        return;
      case 'volley':
        face(p.x, p.z, 8);
        if (a.t >= a.T) {
          const n = (b.child ? 7 : 5) + G.D.combo + (b.phase >= 3 ? 1 : 0); // (v76, the owner) one more on Normal and Hard
          for (let i = 0; i < n; i++) { const fl = 0.9 + i * 0.08, q = i % 2 ? p : this.lead(fl, 12, L), o = i > 1 ? this.near(q.x, q.z, 0.4, 1.6, L) : q; G.combat.acid(b.x, b.z, o.x, o.z, ly, this.dmg(b, 14), null, fl, { quiet: true }); }
          this.recover(b, 0.25, 1);
        }
        return;
      case 'rain':
        face(p.x, p.z, 5);
        if (a.t >= a.T) {
          const n = 8 + 2 * (G.D.extra || 0), first = this.lead(1.0 * W, 12, L);
          for (let i = 0; i < n; i++) { const q = i ? this.near(p.x, p.z, 1.5, 5.2, L) : first; G.combat.acid(q.x, q.z, q.x, q.z, ly, this.dmg(b, 14), null, (1.0 + 0.05 * i) * W, { drop: true, pool: 4, r: 1.2 }); }
          this.recover(b, 0.5, 1);
          // finale team-up: the King charges across the acid while Purr dodges it
          const k = this.bosses.king;
          if (this.finale && G.D.combo && k.state === 'fight' && !k.act && dist(k.x, k.z, p.x, p.z) < 22) { k.cd.charge = Math.min(k.cd.charge, 0.5); this.combos++; }
        }
        return;
      case 'pounce':
        if (a.step === 'wind') {
          face(p.x, p.z, 12);
          if (a.t >= a.T) {
            const q = this.aim(b, 0.6 * W, L);
            a.step = 'air'; a.t = 0; a.T = 0.6 * W; a.x0 = b.x; a.z0 = b.z; a.x1 = q.x; a.z1 = q.z;
            G.combat.mark(q.x, q.z, 3, a.T, 0, ly, false); G.S.hiss(0.75);
          }
          return;
        }
        { const k = Math.min(1, a.t / a.T); b.x = a.x0 + (a.x1 - a.x0) * k; b.z = a.z0 + (a.z1 - a.z0) * k; face(a.x1, a.z1, 12); }
        if (a.t >= a.T) {
          G.combat.burst(b.x, 0.2, b.z, 0x6b5a45, 16, ly, 5);
          G.S.stomp(); G.shake(0.32);
          if (onLayer && dist(b.x, b.z, p.x, p.z) < 3) G.hurtPurr(this.dmg(b, 20), b.x, b.z, 'pounce');
          this.recover(b, 0.6);
        }
        return;
      case 'spray': {
        if (a.step === 'wind') { face(Math.sin(a.a0) + b.x, Math.cos(a.a0) + b.z, 10); if (a.t >= a.T) { a.step = 'spray'; a.t = 0; a.T = 1.4; } return; }
        const ang = a.a0 + a.dir * (-0.78 + 1.56 * Math.min(1, a.t / a.T)), sx = Math.sin(ang), sz = Math.cos(ang);
        b.yaw = ang;
        G.S.spray();
        for (let k = 0; k < (G.R.q ? 4 : 2) && G.combat.parts.length < 660; k++) {
          const v = rand(7, 10), j = rand(-0.12, 0.12);
          G.combat.parts.push({ x: b.x + sx * 0.9, y: 0.75, z: b.z + sz * 0.9, vx: (sx + sz * j) * v, vy: rand(0.5, 2), vz: (sz - sx * j) * v, t: rand(0.45, 0.65), T: 0.65, c: 0x7dff5a, s: rand(0.05, 0.09), layer: ly });
        }
        a.tick -= dt;
        if (a.tick <= 0) {
          a.tick = 0.14;
          const d = rand(2, 6); G.combat.decal(b.x + sx * d, b.z + sz * d, PAL.green, 0.55, 1.6, ly, 'acid');
          const rx = p.x - b.x, rz = p.z - b.z, pd = hyp(rx, rz);
          if (pd < 6.3 && Math.abs(angDiff(ang, Math.atan2(rx, rz))) < 0.3 && G.sight.see(b.x, b.z, p.x, p.z, ly)) G.hurtPurr(this.dmg(b, 7), b.x, b.z, 'venom');
        }
        if (a.t >= a.T) this.recover(b, 0.4);
        return;
      }
      case 'grab': { // (v21) the King's grab: a reach with one claw; if Purr is still in front, he is lifted and thrown
        if (a.step === 'wind') {
          face(p.x, p.z, 10);
          if (a.t >= a.T) {
            const rx = p.x - b.x, rz = p.z - b.z, d = hyp(rx, rz) || 1, fr = (rx * Math.sin(b.yaw) + rz * Math.cos(b.yaw)) / d;
            if (onLayer && d < 2.9 && fr > 0.1 && p.pounceT <= 0 && p.dodgeT <= 0 && !(p.heldT > 0) && p.flingT <= 0 && G.mode === 'play' && !G.god) { // (v52: not out of another's claws; two of them threw him back and forth)
              a.step = 'hold'; a.t = 0; a.T = 0.5; a.up = 1; p.heldT = 0.5; G.S.growl();
            } else { G.S.whoosh(); this.recover(b, 0.55); } // a miss leaves him open
          }
          return;
        }
        const hx = b.x + Math.sin(b.yaw) * 1.05, hz = b.z + Math.cos(b.yaw) * 1.05;
        if (p.heldT > 0) { p.x = hx; p.z = hz; p.vx = p.vz = 0; }
        if (a.t >= a.T) {
          p.heldT = 0; p.iframe = 0;
          const tx = Math.sin(b.yaw), tz = Math.cos(b.yaw);
          G.hurtPurr(this.dmg(b, 24), b.x, b.z, 'grab');
          G.flingPurr(tx, tz, 7);
          G.S.whoosh(); G.shake(0.3);
          this.recover(b, 0.5, 1);
        }
        return;
      }
      case 'leap': // (v21) the King crouches, then leaps at where Purr is heading and lands in a shock ring
        if (a.step === 'wind') {
          face(p.x, p.z, 10);
          if (Math.random() < dt * 8) G.combat.burst(b.x + rand(-0.5, 0.5), 0.1, b.z + rand(-0.5, 0.5), 0x6b5a45, 1, ly, 1.5);
          if (a.t >= a.T) {
            const q = this.aim(b, 0.75, L), dx = q.x - b.x, dz = q.z - b.z, d = hyp(dx, dz), k = d > 15 ? 15 / d : 1;
            let x1 = b.x + dx * k, z1 = b.z + dz * k;
            if (!L.free(x1, z1, br)) { x1 = p.x; z1 = p.z; }
            a.step = 'air'; a.t = 0; a.T = 0.75; a.x0 = b.x; a.z0 = b.z; a.x1 = x1; a.z1 = z1;
            G.combat.mark(x1, z1, 2.8, a.T, 0, ly, false); G.S.roar();
          }
          return;
        }
        { const k = Math.min(1, a.t / a.T); b.x = a.x0 + (a.x1 - a.x0) * k; b.z = a.z0 + (a.z1 - a.z0) * k; face(a.x1, a.z1, 12); }
        if (a.t >= a.T) {
          if (!L.free(b.x, b.z, br)) L.unstick(b, br);
          G.combat.burst(b.x, 0.2, b.z, 0x6b5a45, 26, ly, 6); G.combat.burst(b.x, 0.4, b.z, 0x8a7a68, 12, ly, 3);
          G.S.stomp(); G.S.boom(); G.shake(0.45);
          if (onLayer && dist(b.x, b.z, p.x, p.z) < 2.8) G.hurtPurr(this.dmg(b, 30), b.x, b.z, 'leap');
          G.combat.wave(b.x, b.z, 9, 6.5, this.dmg(b, 12), 0xffa040, ly);
          this.recover(b, 0.75);
        }
        return;
      case 'dash': { // (v21) the Queen darts in: two zig-zag dashes, then a claw
        if (a.step === 'wind') { face(p.x, p.z, 12); if (a.t >= a.T) { a.step = 'go'; a.t = 0; a.T = 0.2; a.n = 2; this.dashDir(b, a, true); G.S.whoosh(); } return; }
        if (a.step === 'go') {
          if (onLayer && this.touch(b)) { a.step = 'strike'; a.t = 0; a.T = 0.18; return; } // (v70: she has reached him)
          L.move(b, a.dx * 15 * dt, a.dz * 15 * dt, br); this.offCar(b);
          b.yaw += angDiff(b.yaw, Math.atan2(a.dx, a.dz)) * Math.min(1, dt * 16);
          if (Math.random() < dt * 12) G.combat.burst(b.x, 0.12, b.z, 0x6b5a45, 1, ly, 1.5);
          if (a.t >= a.T) {
            if (--a.n > 0) { a.t = 0; this.dashDir(b, a, false); G.S.whoosh(); } else { a.step = 'strike'; a.t = 0; a.T = 0.18; }
          }
          return;
        }
        face(p.x, p.z, 14);
        if (a.t >= a.T) { if (onLayer && dP < 2.5) G.hurtPurr(this.dmg(b, 20), b.x, b.z, 'claw'); this.recover(b, 0.45); }
        return;
      }
      case 'screech': // (v21) the Queen rears up and screams: a ring that rattles Purr and slows him for a moment
        face(p.x, p.z, 6);
        if (a.t >= a.T) {
          G.S.screech(true); G.shake(0.25);
          G.combat.wave(b.x, b.z, 15, 11, this.dmg(b, 9), PAL.cheese, ly, 'screech');
          G.combat.ring(b.x, b.z, 4, PAL.cheese, 0.45, ly, 1.4);
          this.recover(b, 0.6, 1);
        }
        return;
      case 'burrow': {
        if (a.step === 'wind') { if (a.t >= a.T) { a.step = 'chase'; a.t = 0; a.T = 1.5; a.tick = 0; b.hidden = true; } return; }
        if (a.step === 'chase') { // a ripple of dirt chases Purr under the floor
          const d = dist(b.x, b.z, p.x, p.z);
          if (d > 0.5) {
            let dx = (p.x - b.x) / d, dz = (p.z - b.z) / d;
            if (d > 4) { const v = L.flow(G.rats.field(ly, 'purr'), b.x, b.z, { x: 0, z: 0 }); if (v && (v.x || v.z)) { dx = v.x; dz = v.z; } }
            L.move(b, dx * 9 * dt, dz * 9 * dt, 0.4);
          }
          a.tick -= dt;
          if (a.tick <= 0) { a.tick = 0.1; G.combat.burst(b.x, 0.1, b.z, 0x6b5a45, 3, ly, 2.2); G.combat.ring(b.x, b.z, 1.2, 0x9a7a5a, 0.3, ly); }
          if (a.t >= a.T) {
            const q = L.free(p.x, p.z, 0.5) ? { x: p.x, z: p.z } : { x: b.x, z: b.z };
            a.step = 'warn'; a.t = 0; a.T = 0.55 * W; a.x1 = q.x; a.z1 = q.z; b.x = q.x; b.z = q.z;
            G.combat.mark(q.x, q.z, 2.2, a.T, 0, ly, false); G.S.rumble();
          }
          return;
        }
        if (a.t >= a.T) { // bursts up under the spot
          b.hidden = false; b.rise = 0.3;
          G.combat.burst(b.x, 0.3, b.z, 0x6b5a45, 28, ly, 6); G.combat.burst(b.x, 0.5, b.z, PAL.green, 10, ly, 4);
          G.S.stomp(); G.S.boom(); G.shake(0.4);
          if (onLayer && dist(b.x, b.z, p.x, p.z) < 2.2) G.hurtPurr(this.dmg(b, 22), b.x, b.z, 'burrow');
          this.recover(b, 0.6);
        }
        return;
      }
      default: G.arsenal.run(b, a, dt, dP, onLayer); // (v51, 21 Dec) a weapon or a trap (arsenal.js)
    }
  }

  dashDir(b, a, zig) {
    const p = this.G.purr, ang = Math.atan2(p.x - b.x, p.z - b.z) + (zig ? (Math.random() < 0.5 ? 0.6 : -0.6) : 0);
    a.dx = Math.sin(ang); a.dz = Math.cos(ang);
  }
  walk(b, tx, tz, dt, mul, stopAt = 1, direct = false) {
    const G = this.G, L = this.L(b);
    const d = dist(b.x, b.z, tx, tz);
    if (d < stopAt) return;
    if (b.bar && G.gates.list.some((g) => g.state === 'up' && G.gates.near(g, b.x, b.z).d < 1.8)) { b.yaw += angDiff(b.yaw, Math.atan2(tx - b.x, tz - b.z)) * Math.min(1, dt * 5); return; } // (v81) at the bars: it doesn't run against them
    let dx = (tx - b.x) / d, dz = (tz - b.z) / d;
    if (d > 1.3 && !direct && !this.clear(b, tx, tz)) { // no straight way: follow the tunnels / streets (v77: however near he is, or it stood at the wall he was behind)
      const v = G.purr.layer === b.layer && Math.abs(tx - G.purr.x) < 0.1 ? this.flowDir(b, 'purr') : null;
      if (v) { dx = v.x; dz = v.z; }
    }
    // glue only slows a Royal by 30%
    const sp = this.sp(b) * mul * (b.layer === 'sewer' && L.inCanal(b.x, b.z) ? 0.75 : 1) * (1 - (b.kind === 'king' ? 0.1 : 0.2) * (b.u || 0)) * (G.combat.inGlueAt(b.x, b.z, b.layer, 1) ? 0.7 : 1);
    this.stride(b, dx, dz, sp, dt);
  }
  // The flow-field direction towards a goal, blended with the direction one step ahead (rounder corners).
  flowDir(b, key) {
    const L = this.L(b), f = this.G.rats.field(b.layer, key);
    const v = L.flow(f, b.x, b.z, this.fv || (this.fv = { x: 0, z: 0 }));
    if (!v || (!v.x && !v.z)) return null;
    let dx = v.x, dz = v.z;
    const v2 = L.flow(f, b.x + dx * 1.6, b.z + dz * 1.6, this.fv2 || (this.fv2 = { x: 0, z: 0 }));
    if (v2 && v2.x * dx + v2.z * dz > 0 && L.free(b.x + dx * 1.6, b.z + dz * 1.6, 0.4)) { dx = dx * 0.5 + v2.x * 0.5; dz = dz * 0.5 + v2.z * 0.5; } // (v79: not when it leads back, past a gap in a fence: the two cancelled each other out and it went to and fro on the spot)
    const l = hyp(dx, dz) || 1;
    return { x: dx / l, z: dz / l };
  }
  // Head for (tx, tz): straight when it can be seen, else along a shared path map (`key`: 'grate', 'relay').
  // (v77) Nothing between it and (x, z) that it would run against: neither a house or a fence nor a parked car or a bin (v81: nor shut gates).
  clear(b, x, z) {
    const G = this.G, L = this.L(b), d = dist(b.x, b.z, x, z), r = this.bodyR(b) * 0.9;
    if (!G.sight.see(b.x, b.z, x, z, b.layer)) return false;
    const E = b.layer === 'surface' ? G.evs.road(b.x, b.z, 16, 1) : []; // (v79) nor what drives on the street: head-on with the snowplough it charged at the blade again and again, and the plough waited for it
    for (let s = 0.6; s < Math.min(d - 0.6, 9); s += 0.5) { const u = b.x + ((x - b.x) * s) / d, v = b.z + ((z - b.z) * s) / d; if (!L.free(u, v, r, 1) || G.evs.hit(u, v, 0.6, E)) return false; }
    return true;
  }
  go(b, dt, key, tx, tz, sp) {
    let dx = tx - b.x, dz = tz - b.z;
    const l = hyp(dx, dz) || 1, v = l > 1.5 && !this.clear(b, tx, tz) ? this.flowDir(b, key) : null;
    if (v) { dx = v.x; dz = v.z; } else { dx /= l; dz /= l; }
    this.stride(b, dx, dz, sp, dt);
  }
  // (v69) What drives on the street is as solid for the big rats as for Purr (evs.js)
  offCar(b) { if (b.layer === 'surface') this.G.evs.keep(b, 0.62, this.bodyR(b)); }
  // One step of movement, with a nudge free if a Royal has been pressed against a wall for a second. In the streets a
  // Royal too big for a gap hops the fence in its way instead.
  stride(b, dx, dz, sp, dt) {
    const L = this.L(b), r = this.bodyR(b);
    if (!L.free(b.x, b.z, r)) L.unstick(b, r); // after a charge or a burrow left it hugging a wall
    const x0 = b.x, z0 = b.z, s = sp * dt;
    const go = (x, z) => { b.x = x0; b.z = z0; L.move(b, x * s, z * s, r); this.offCar(b); return hyp(b.x - x0, b.z - z0); }, step = (q) => { const c = Math.cos(q), n = Math.sin(q); return go(dx * c + dz * n, dz * c - dx * n); };
    // (v79) before something that drives (the snowplough, which waits for it): along its front to the end it is nearer to, the other way if that is blocked; it danced there until Purr moved on
    const o = (b.roundT = (b.roundT || 0) - dt) < 0 && b.layer === 'surface' && this.G.evs.hit(x0 + dx * 0.6, z0 + dz * 0.6, 0.6, this.G.evs.road(x0, z0, 9, 1));
    if (o) { const e = o[3], c = Math.cos(e.yaw), n = Math.sin(e.yaw), q = o[1] * c + o[0] * n, k = q * ((x0 - e.x) * c - (z0 - e.z) * n) < 0 ? -1 : 1; if (q * q > 0.1) { b.rx = o[1] * k; b.rz = -o[0] * k; b.roundT = 0.3; } }
    if (b.roundT > 0) { if (go(b.rx, b.rz) < s * 0.7) { b.rx *= -1; b.rz *= -1; b.roundT = 0.9; } dx = b.rx; dz = b.rz; }
    else if (step(0) > s * 0.5) b.stuckT = Math.max(0, (b.stuckT || 0) - dt / 2); // (v79: it wears off, it isn't gone at once: before a gap too narrow for it, two steps on and three aside in turn, it never came to the hop)
    else { // (v77) something in its way: over a fence at once, along a house's or a car's corner to the side it took last (it stood there, pressed against it)
      b.stuckT = (b.stuckT || 0) + dt;
      if (b.layer === 'surface' && b.stuckT > 0.1 && this.tryHop(b, dx, dz)) { b.stuckT = 0; return; }
      for (const a of [0.7, -0.7, 1.3, -1.3, 1.9, -1.9]) if (step(a * (b.side || 1)) > s * 0.7) { if (a < 0) b.side = -(b.side || 1); break; }
    }
    if (b.stuckT > 1) { b.stuckT = 0; if (!L.unstick(b, r + 0.15)) { const a = rand(0, 6.283); L.move(b, Math.sin(a) * 0.8, Math.cos(a) * 0.8, r); } this.offCar(b); }
    b.yaw += angDiff(b.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 5);
  }
  // A fence (not a house), a porch's railing (v71) or a gap too narrow for a Royal right ahead, with room on the far side: leap over it.
  tryHop(b, dx, dz) {
    const G = this.G, L = this.L(b), E = G.evs;
    for (let d = 0.4; d <= 1.6; d += 0.3) {
      const v = G.sight.surf.at(b.x + dx * d, b.z + dz * d), rail = E.across(b.x, b.z, b.x + dx * d, b.z + dz * d);
      if (!v && L.free(b.x + dx * d, b.z + dz * d, this.bodyR(b)) && !rail) continue;
      if (v > 1) return false; // a house or the edge of town
      for (let e = d + 0.8; e <= d + 2.2; e += 0.35) {
        const x1 = b.x + dx * e, z1 = b.z + dz * e;
        if (L.free(x1, z1, this.bodyR(b)) && !G.sight.surf.at(x1, z1) && !E.hit(x1, z1, 0.6)) { b.hop = { t: 0, T: 0.5, x0: b.x, z0: b.z, x1, z1, h: rail ? 0.95 : 1.3 }; this.G.S.whoosh(); return true; }
      }
      return false;
    }
    return false;
  }
  hopStep(b, dt) {
    const h = b.hop;
    h.t += dt;
    const k = Math.min(1, h.t / h.T);
    b.x = h.x0 + (h.x1 - h.x0) * k; b.z = h.z0 + (h.z1 - h.z0) * k;
    b.yaw += angDiff(b.yaw, Math.atan2(h.x1 - h.x0, h.z1 - h.z0)) * Math.min(1, dt * 10);
    if (k >= 1) { b.hop = null; this.G.S.stomp(); this.G.combat.burst(b.x, 0.15, b.z, 0x6b5a45, 8, b.layer, 2.5); }
  }

  // the end of the Royals: the ending (ending.js), then the report
  startOutro() { const G = this.G; for (const h of G.headsets) h.key ? G.st.key++ : G.st.headsets++; G.headsets.length = 0; G.end.start(); } // (a headset or a half of the cell key still on the floor goes with Purr)

  // ------------------------------------------------------------ render
  render() {
    const G = this.G, t = G.time;
    for (const n of Object.values(this.nests)) {
      const m = n.m;
      if (n.dead) { m.root.scale.set(1.2, 0.35, 1.2); m.eggMat.color.set(0x1a2a1a); m.bar.visible = m.barBack.visible = false; continue; }
      m.bar.visible = m.barBack.visible = true;
      m.bar.parent.rotation.y = G.R.yaw;
      emissivePulse(m.eggMat, n.hitT > 0 ? 0xffffff : PAL.green, n.hp < n.maxHp * 0.25 ? 4 : 1.2, 1.1, 2.4);
      m.bar.scale.x = Math.max(0.01, n.hp / n.maxHp);
      m.bar.position.x = -1.25 * (1 - n.hp / n.maxHp);
      m.barMat.color.set(n.hp < n.maxHp * 0.25 ? PAL.red : PAL.green).multiplyScalar(1.6);
      squashStretch(m.root, 0.03, 2.5, 1);
    }
    this.mark.begin(); G.end.war.marks(this.mark);
    const dt = Math.min(0.05, Math.max(0, t - (this.rt ?? t))), film = !!G.meet.on, lay = [4, 7, 11][G.R.small ? 0 : film ? 2 : G.R.q]; this.rt = t; // (v62: in its scene no ring, its shadow and its best coat)
    for (const b of Object.values(this.bosses)) {
      const m = b.m;
      if (b.state === 'away' || b.state === 'gone' || b.layer !== G.st.layer) { m.root.visible = false; m.st.fresh = 1; continue; }
      // shadows: always below; in the streets (a heavy scene) only on High, like the rats
      const sh = b.layer === 'sewer' || G.R.q >= 2 || film;
      if (b.sh !== sh) { b.sh = sh; m.root.traverse((o) => { if (o.isMesh) { if (o.userData.cs0 === undefined) o.userData.cs0 = o.castShadow; o.castShadow = sh && o.userData.cs0; } }); }
      const a = b.act, ak = a ? a.kind : '', st = a ? a.step : '', k = a ? Math.min(1, a.t / Math.max(0.01, a.T)) : 0;
      // burrowed: only the dirt ripple shows
      m.root.visible = !(ak === 'burrow' && st !== 'wind');
      if (!m.root.visible) { m.st.fresh = 1; continue; }
      if (b.state !== 'dying' && !film) { const i = this.mark.push(b.x, 0.06, b.z, 0, (b.child ? 1.05 : 1.5) + Math.sin(t * 5) * 0.08); this.mark.color(i, b.child ? b.col : b.kind === 'king' ? 0xb3143a : 0xc98a10, 0.75); }
      let y = b.state === 'arrive' ? (b.from ? (b.from.down ? 2.6 : -2.2) : -1.2) * (1 - Math.min(1, b.t / 1.6)) : 0; // out of the arch, up out of a grate, or down a shaft
      if (ak === 'quake') y += Math.sin(k * Math.PI) * 0.75; // hops before each stomp
      if (ak === 'pounce' && st === 'air') y += Math.sin(k * Math.PI) * 2.6;
      if (ak === 'leap' && st === 'air') y += Math.sin(k * Math.PI) * 3.2;
      if (b.hop) y += Math.sin(Math.min(1, b.hop.t / b.hop.T) * Math.PI) * b.hop.h; // over a fence (v71: lower over a railing, a porch has a roof)
      if (ak === 'burrow' && st === 'wind') y -= 1.9 * k * k;
      if (b.rise > 0) y -= 1.9 * (b.rise / 0.3); // bursting back up
      if (b.state === 'dying') y = Math.max(0, b.y0 - 11 * b.t * b.t) - Math.max(0, b.t - 1.2) * 1.1;
      m.root.position.set(b.x, y, b.z);
      { const pg = G.arsenal.propGeo(b); m.held.visible = !!pg && b.state !== 'dying'; if (pg) m.held.geometry = pg; } // (v51) its weapon in hand
      m.fur.u.uRimK.value = 0.11 + 0.08 * G.R.winBoost; m.fur.u.uFill.value = 0.07 * G.R.winBoost; // (a little light of its own in the dark, like a film's: the black ones stay readable at night)
      if (m.ready) coatLayers(m, lay, G.R.camera.position.distanceTo(m.root.position));
      if (m.flick) m.flick(t);
      poseRoyal(G, b, dt, y);
    }
    this.mark.end();
  }
}
