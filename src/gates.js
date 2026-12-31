// (v51, 21 Dec) The sewer's ten sections and the trap gates between them (the owner's design). When one of the Royals
// or their children fights Purr in a section, the Gnawers slam that section's gates shut and trap him in with it. Rats
// slip through the bars; Purr and the Royals can't (their collision treats a shut gate's cells, 2 in the walking grid,
// as walls: Layer.free with e.gates). The gates sink again when the Royals shut in with him are down, or after
// GATE.hold seconds, and while they are shut the section's ladder is chained. (v62, the owner) An Antimatter Treat of level 4 set
// off at a gate blasts it open for good, and the Laser Pointer of level 3 melts it, once Purr has pressed the small button on it.
import { Group, Mesh, BoxGeometry } from 'three';
import { GATE, PAL, TOUCH } from './config.js';
import { gateBarsGeometry, gateFrameGB, gateLampGeometry, ladderChainGeometry } from './gnawgear.js';
import { lightShaft } from './world.js';
import { GB } from './geo.js';
import { SHARED, glowMat } from './models.js';
import { hdr, worldMat } from './gfx.js';
import { YAW, PITCH } from './render.js';
import { clamp, dist } from './util.js';

// [x0, z0, x1, z1]: the King's nest area (the north cistern and the nest room behind it), the Queen's, the middle
// tunnel's north and south halves, the north and south tunnels' west and east halves (with their corners and corner
// stubs), the west and east tunnels
export const SECTIONS = [
  [-14, -54, 14, -23], [-14, 23, 14, 54], [-4, -23, 4, 0], [-4, 0, 4, 23],
  [-96, -49, -14, -29], [14, -49, 96, -29], [-96, 29, -14, 49], [14, 29, 96, 49], [-96, -29, -74, 29], [74, -29, 96, 29],
];
export const SECTION_NAMES = ["the King's nest", "the Queen's nest", 'the middle tunnel', 'the middle tunnel', 'the north tunnel', 'the north tunnel', 'the south tunnel', 'the south tunnel', 'the west tunnel', 'the east tunnel'];
// gate i joins sections a and b along a line across x (x given) or across z (z given), from u0 to u1 along it
export const GATE_LINES = [
  { a: 0, b: 4, x: -14, u0: -38.9, u1: -29.1 }, { a: 0, b: 5, x: 14, u0: -38.9, u1: -29.1 },
  { a: 0, b: 2, z: -23, u0: -4, u1: 4 }, { a: 2, b: 3, z: 0, u0: -4, u1: 4 }, { a: 3, b: 1, z: 23, u0: -4, u1: 4 },
  { a: 1, b: 6, x: -14, u0: 29.1, u1: 38.9 }, { a: 1, b: 7, x: 14, u0: 29.1, u1: 38.9 },
  { a: 4, b: 8, z: -29, u0: -86, u1: -74 }, { a: 8, b: 6, z: 29, u0: -86, u1: -74 },
  { a: 5, b: 9, z: -29, u0: 76, u1: 88 }, { a: 9, b: 7, z: 29, u0: 76, u1: 88 },
];
export function sectionAt(x, z) {
  for (let i = 0; i < SECTIONS.length; i++) { const s = SECTIONS[i]; if (x >= s[0] && x <= s[2] && z >= s[1] && z <= s[3]) return i; }
  return -1;
}
const SINK = -2.95; // the bars' height when open: all of them down in the slot

export class Gates {
  constructor(G) {
    this.G = G;
    const L = G.sew, grid = L.grid, root = G.R.sewer, geos = {}, frames = new GB();
    this.list = GATE_LINES.map((d, i) => {
      const vert = d.x !== undefined, w = d.u1 - d.u0, cx = vert ? d.x : (d.u0 + d.u1) / 2, cz = vert ? (d.u0 + d.u1) / 2 : d.z;
      const g = new Group(); g.position.set(cx, 0, cz); g.rotation.y = vert ? Math.PI / 2 : 0; root.add(g);
      const bars = new Mesh(geos[w] || (geos[w] = gateBarsGeometry(w)), SHARED.lit); bars.castShadow = true; bars.visible = false; g.add(bars);
      const lamps = new Mesh(gateLampGeometry(w), this.lampMat || (this.lampMat = glowMat({ color: hdr(0xff2a20, 3) }))); lamps.visible = false; g.add(lamps);
      frames.merge(gateFrameGB(w).transform(vert ? Math.PI / 2 : 0, cx, cz));
      // a health bar over it, facing the camera, once it has been hit
      const barG = new Group(); barG.position.y = 3.1; root.add(barG); barG.position.x = cx; barG.position.z = cz;
      barG.rotation.set(-PITCH, YAW, 0, 'YXZ');
      const back = new Mesh(new BoxGeometry(2.2, 0.18, 0.05), glowMat({ color: 0x0b1626, vertexColors: false }));
      const fill = new Mesh(new BoxGeometry(2.1, 0.11, 0.06), glowMat({ color: hdr(PAL.gold, 1.6), vertexColors: false })); fill.position.z = 0.01;
      barG.add(back, fill); barG.visible = false;
      // the walking-grid cells under the bars (only open floor and canal: walls stay walls)
      const cells = [], x0 = vert ? d.x - 0.36 : d.u0, x1 = vert ? d.x + 0.36 : d.u1, z0 = vert ? d.u0 : d.z - 0.36, z1 = vert ? d.u1 : d.z + 0.36;
      for (let j = grid.iz(z0); j <= grid.iz(z1); j++) for (let k = grid.ix(x0); k <= grid.ix(x1); k++) {
        const x = grid.cx(k), z = grid.cz(j);
        if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && grid.get(k, j) === 0) cells.push(j * grid.nx + k);
      }
      return { i, ...d, vert, w, cx, cz, g, bars, lamps, barG, fill, cells, hp: GATE.hp, state: 'open', y: SINK, hitT: 0 };
    });
    const fm = new Mesh(frames.build(), worldMat({ cut: 'near' })); // (v52: a small window where a frame covers Purr)
    fm.castShadow = true; fm.receiveShadow = true; root.add(fm);
    // a chained ladder (each section has one at most): a chain and padlock over its rails, its light shaft turned red
    this.chain = new Mesh(ladderChainGeometry(), SHARED.lit); this.chain.castShadow = true; this.chain.visible = false;
    this.redShaft = lightShaft('1.0', '0.1', '0.06'); this.redShaft.visible = false;
    root.add(this.chain, this.redShaft);
    this.reset();
  }
  reset() {
    for (const g of this.list) { g.hp = GATE.hp; g.y = SINK; g.hitT = 0; this.set(g, 'open'); g.g.rotation.x = g.g.rotation.z = 0; g.g.position.y = 0; }
    this.trap = this.melt = this.btn = null; this.rest = new Float32Array(SECTIONS.length); this.restAll = 0; this.said = false;
  }
  // shut: the gate's cells block Purr and the Royals (2); open or broken: free again
  set(g, state) {
    const a = this.G.sew.grid.a, v = state === 'up' || state === 'rising' ? 2 : 0;
    for (const c of g.cells) a[c] = v;
    g.state = state;
  }
  // where along the gate's line point (x, z) is closest, and how far it is
  near(g, x, z) {
    const u = clamp(g.vert ? z : x, g.u0, g.u1), px = g.vert ? g.x : u, pz = g.vert ? u : g.z;
    return { x: px, z: pz, d: dist(x, z, px, pz) };
  }
  at(x, z) { return sectionAt(x, z); }
  shutAround(s) { return this.list.filter((g) => (g.a === s || g.b === s) && g.state !== 'broken'); }
  // Is this ladder chained (its section shut in a trap)?
  chained(l) { return !!this.trap && sectionAt(l.x, l.z) === this.trap.s; }
  // A Royal on Purr's trail in this section: slam the gates.
  close(s, bosses) {
    const G = this.G, p = G.purr, gates = this.shutAround(s);
    if (!gates.length) return;
    // nothing caught in the bars: Purr and the Royals are pushed clear, into the section
    const cs = SECTIONS[s], mx = (cs[0] + cs[2]) / 2, mz = (cs[1] + cs[3]) / 2;
    for (const e of [p, ...bosses]) for (const g of gates) {
      const n = this.near(g, e.x, e.z);
      if (n.d < 1.1) { const ax = g.vert ? Math.sign(mx - g.x) : 0, az = g.vert ? 0 : Math.sign(mz - g.z); e.x = n.x + ax * 1.2 + (g.vert ? 0 : e.x - n.x); e.z = n.z + az * 1.2 + (g.vert ? e.z - n.z : 0); }
    }
    for (const g of gates) { this.set(g, 'rising'); g.t = 0; G.combat.burst(g.cx, 0.1, g.cz, 0x6b5a45, 14, 'sewer', 4); }
    this.trap = { s, t: 0, bosses }; for (const b of Object.values(G.royals.bosses)) if (sectionAt(b.x, b.z) !== s) b.wake = 0; // (v81) those left outside go home
    G.S.gate(); G.S.boom(); G.shake(0.45);
    G.toast('GATES SHUT!', 'bad');
    // (v51, 21 Dec) in the finale the King has a line the first time the gates shut on him (his meeting lines first,
    // if Purr has not met him yet)
    if (G.royals.finale) for (const b of bosses) if (b.kind === 'king' && !b.child) G.royals.tell(b, 'gates');
    if (!this.said) {
      this.said = true;
      const W = G.up.weapons, how = [W.bomb >= GATE.bomb && 'set off an Antimatter Treat at a gate to blast it open', W.laser >= GATE.laser && `${TOUCH ? 'tap' : 'click'} the button on a gate and your Laser Pointer melts it`].filter(Boolean);
      if (how.length) G.say('MESH', `The Gnawers shut the gates! Beat ${bosses[0].B.name}, or ${how.join(', or ')}.`, { prio: 3, force: true });
      else G.hint(`The Gnawers shut the gates! Beat ${bosses[0].B.name} and they open. They can't hold them shut for long.`, { prio: 3, force: true });
    }
  }
  open(why) {
    const G = this.G, t = this.trap;
    if (!t) return;
    for (const g of this.shutAround(t.s)) if (g.state === 'up' || g.state === 'rising') { this.set(g, 'sinking'); g.t = 0; }
    this.rest[t.s] = GATE.rest; this.restAll = 6; this.trap = null;
    G.S.gate();
    if (why) G.toast(why, 'good');
  }
  // an Antimatter Treat that goes off at (x, z), r its reach: one is enough
  blast(x, z, r) { for (const g of this.list) if (g.state === 'up' && this.near(g, x, z).d < r + 0.3) this.damage(g, GATE.hp); }
  // the button: the laser on, or off again
  press() { const b = this.btn; if (b) { this.melt = this.melt ? null : b.g; this.G.S.pickup(); } }
  // the laser on the gate: a steady beam from his gun to the hot spot, for as long as he stays near
  melting(dt) {
    const G = this.G, p = G.purr, lv = G.up.weapons.laser || 0, g = this.melt, n = g && this.near(g, p.x, p.z);
    if (g && (g.state !== 'up' || p.layer !== 'sewer' || n.d > 7 || G.mode !== 'play')) this.melt = null;
    else if (g && !G.stuck) { G.combat.meltBeam(n.x + (g.vert ? 0 : Math.sin(G.time * 1.3) * 0.12), n.z + (g.vert ? Math.sin(G.time * 1.3) * 0.12 : 0), dt); this.damage(g, (GATE.hp / GATE.melt[Math.min(lv, 6) - 3]) * dt, true); }
    const a = lv >= GATE.laser && G.mode === 'play' ? (this.melt ? { ...this.near(this.melt, p.x, p.z), g: this.melt } : this.aim(p, 3.6)) : null;
    this.btn = a;
  }
  damage(g, dmg, hot) {
    const G = this.G;
    g.hp -= dmg; g.hitT = 0.12; g.barG.visible = true;
    if (!hot && Math.random() < 0.5) G.combat.spark(g.cx + (g.vert ? 0 : (Math.random() - 0.5) * g.w), 1 + Math.random(), g.cz + (g.vert ? (Math.random() - 0.5) * g.w : 0), 0, 0, 0xffc070, 4, 'sewer', 3);
    if (g.hp > 0) return;
    // blasted out of its track: the bars topple into the tunnel, scorched
    g.hp = 0; this.set(g, 'broken'); g.t = 0; g.barG.visible = false; G.addPoints(20); // (v79, the owner: a gate gives upgrade points too)
    G.combat.burst(g.cx, 0.8, g.cz, 0x4a4542, 26, 'sewer', 5); G.combat.burst(g.cx, 0.5, g.cz, 0xff9a30, 20, 'sewer', 7);
    G.combat.decal(g.cx, g.cz, 0x0d0907, Math.min(3, g.w * 0.3), 9, 'sewer', 'splat');
    G.S.boom(); G.S.gate(); G.shake(0.5);
    G.toast(hot ? 'GATE MELTED!' : 'GATE BLASTED OPEN!', 'good'); if (this.melt === g) this.melt = null;
    if (this.trap && (g.a === this.trap.s || g.b === this.trap.s)) this.open('');
  }
  // the closed gate right beside Purr (within `r`), for the Antimatter Treat to aim at, and for the button
  aim(p, r = 3.2) {
    if (p.layer !== 'sewer') return null;
    let best = null, bd = r;
    for (const g of this.list) {
      if (g.state !== 'up') continue;
      const n = this.near(g, p.x, p.z);
      if (n.d < bd) { bd = n.d; best = n; n.g = g; }
    }
    return best;
  }

  update(dt) {
    const G = this.G, p = G.purr, R = G.royals;
    for (let i = 0; i < this.rest.length; i++) this.rest[i] = Math.max(0, this.rest[i] - dt);
    this.restAll = Math.max(0, this.restAll - dt);
    for (const g of this.list) {
      g.hitT = Math.max(0, g.hitT - dt);
      if (g.state === 'rising' && (g.t += dt) >= 0.45) this.set(g, 'up');
      if (g.state === 'sinking' && (g.t += dt) >= 1.2) this.set(g, 'open');
      if (g.state === 'broken') g.t += dt;
    }
    this.melting(dt);
    const t = this.trap;
    if (t) {
      t.t += dt;
      const inside = R.inSection(t.s);
      if (!inside.length) this.open('THE GATES ARE OPENING');
      else if (t.t >= GATE.hold) this.open('THE GATES GIVE WAY');
      else if (p.layer !== 'sewer' || sectionAt(p.x, p.z) !== t.s) this.open('');
      return;
    }
    if (G.mode !== 'play' || p.layer !== 'sewer' || this.restAll > 0) return;
    const s = sectionAt(p.x, p.z);
    if (s < 0 || this.rest[s] > 0) return;
    if (R.inSection(s).some((b) => b.den)) return; // (v64: nor before a hurt child on its way to the den is out of the section)
    const on = R.inSection(s).filter((b) => b.state === 'fight' && !b.hidden && !b.den && dist(b.x, b.z, p.x, p.z) < 16); // (v51, 21 Dec) not for a Royal going into its den
    if (on.length) this.close(s, on);
  }
  render() {
    const G = this.G, show = G.st.layer === 'sewer';
    const lad = this.trap ? G.ladders.find((l) => this.chained(l)) : null;
    for (const l of G.ladders) if (l.shaft) l.shaft.visible = l !== lad;
    this.chain.visible = this.redShaft.visible = show && !!lad;
    if (lad) { this.chain.position.set(lad.rx, 0, lad.rz); this.chain.rotation.y = lad.ry; this.redShaft.position.set(lad.x, 0, lad.z); }
    for (const g of this.list) {
      const st = g.state;
      const y = st === 'up' ? 0 : st === 'rising' ? SINK * (1 - Math.min(1, g.t / 0.45)) ** 2 : st === 'sinking' ? SINK * Math.min(1, g.t / 1.2) : st === 'broken' ? -0.25 : SINK;
      g.bars.visible = show && y > SINK + 0.01;
      g.bars.position.y = y + (g.hitT > 0 ? (Math.random() - 0.5) * 0.04 : 0);
      g.bars.rotation.x = st === 'broken' ? -Math.min(1.35, g.t * 5) : 0;
      g.lamps.visible = show && (st === 'up' || st === 'rising') && Math.sin(G.time * 7 + g.i) > -0.4; // red lamps on the posts while shut
      const b = this.btn && this.btn.g === g ? this.btn : null; g.barG.rotation.y = G.R.yaw; g.barG.position.set(b ? b.x : g.cx, b ? 2 : 3.1, b ? b.z : g.cz); g.barG.scale.setScalar(b ? 0.55 : 1); // (v62: right over the button)
      g.barG.visible = show && st === 'up' && g.hp < GATE.hp;
      g.fill.scale.x = Math.max(0.01, g.hp / GATE.hp); g.fill.position.x = -1.05 * (1 - g.hp / GATE.hp);
    }
  }
}
