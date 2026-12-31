// (v60, v61) The ending, as the owner wrote it on 25 December. In the cells: the bars rise, the cats thank Purr and go home, Peer
// and the four good rats come out, and Theo, a figure of light over a node cube, knows Peer again; the headsets go back; then Bom's
// cry for help cuts in. Up in the street the van comes by itself and takes the rats to Theo's house, while Purr runs to Bom's. There
// the player has him again, in the last fight (stand.js): half of the street goes dark, the blizzard, all kinds of rats attack him,
// and Bom is taken away. TO BE CONTINUED… Then the report, with the fight going on behind it. (Endless Night starts right there.)
// Each act is a generator: it yields seconds to wait (they don't run while a line waits for a tap) or a question to ask every
// frame until it is true. `live` runs every frame; `cue` holds what happens when a line (by its code) comes up: mostly the
// camera's next place. SKIP goes on to the next act.
import { Mesh, Group, CylinderGeometry, Float32BufferAttribute } from 'three';
import { TUNE, GRATES, VAN, PAL, DOC, BOMH as BOM } from './config.js';
import { glowMat, fxMat, hdr } from './gfx.js';
import { kitGeometry, SHARED, waveRing } from './models.js';
import { bare } from './geo.js';
import { holo } from './people.js';
import { clamp, damp, angDiff } from './util.js';
import { LastStand } from './stand.js';
import { royalJobs } from './creatures.js';
import { PORCH } from './evs.js';

const { sin, cos, PI, min, max, abs, hypot, atan2, random } = Math, N = { now: 1, prio: 3 }, sm = (k) => ((k = clamp(k, 0, 1)), k * k * (3 - 2 * k));
// where Peer, Buffer (with Ping) and Firewall (with Toast) stand once they are out of their cell, and the cats who come to thank him
const RATS = [[-80, -38.05], [-81.45, -39.05], [-78.8, -39.1]], CATS = [[-81.5, -36.7], [-82.5, -35.9], [-82.4, -37.7], [-83.5, -36.8], [-83.6, -38.3]];

// light that fades out upwards (or not at all)
const fade = (g, flat) => { const p = g.attributes.position; return g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: p.count * 3 }, (_, i) => (flat || p.getY((i / 3) | 0) < 0.5 ? 1 : 0)), 3)); };

export class Ending {
  constructor(G) {
    this.G = G; this.cast = []; this.war = new LastStand(G);
    // (without the pause for story a tap or a key goes on to the next act, but not one still held from the fight)
    const go = (e) => { if (!e.repeat && G.mode === 'outro' && !G.ui.holds() && this.T > 2) this.skip = true; };
    addEventListener('keydown', go); addEventListener('pointerdown', go);
    // the node cube that shows people in light
    const [b, w] = kitGeometry(), g = (this.box = new Group());
    this.boxM = glowMat(); this.coneM = fxMat({ side: 2, vertexColors: true });
    g.add(new Mesh(bare(b), SHARED.lit), new Mesh(w, this.boxM), new Mesh(fade(new CylinderGeometry(0.95, 0.1, 1.5, 40, 1, true).translate(0, 0.85, 0)), this.coneM), (this.ring = new Mesh(fade(waveRing(), 1), this.coneM)));
    g.scale.setScalar(0.5); for (const i of [0, 1]) g.children[i].scale.setScalar(2); G.R.ents.add(g);
    this.chip = new Mesh(new CylinderGeometry(0.014, 0.014, 0.012, 12), (this.chipM = glowMat({ vertexColors: false }))); G.R.ents.add(this.chip);
    this.reset();
  }
  reset() {
    const G = this.G, V = G.van, P = G.prison;
    this.acts = []; this.live = []; this.cue = {}; this.cast.length = 0; this.dark = []; this.lit = this.skip = false; this.T = 0; this.slow = 1;
    this.chip.visible = false; this.call(null); this.lens();
    for (const g of this.guns || []) g.removeFromParent(); this.guns = []; this.war.reset();
    if (!this.out) return; this.out = false; G.relaysDirty = true;
    for (const r of G.rats.list) r.swarmT = 9; // (Endless Night goes on from the last picture: the small ones stay)
    for (const q of P.all) P.stand(q);
    V.root.position.set(VAN.x, 0, VAN.z); V.root.rotation.y = V.rearT = V.hole.value = 0; V.marks.visible = V.rack.visible = true; if (this.arms) this.arms.visible = false;
  }

  // ------------------------------------------------------------ what the acts are written with
  // the camera: [x, z, the height it looks at, distance, how steep, from where (0: from the south, turning east), and per second: turn, closer]
  // (a phone held upright gets a wider lens, so that the camera needn't step back into the houses across the street)
  cut(x, z, y, dist, pitch, yaw, turn = 0, zoom = 0) { const R = this.G.R, up = R.w < R.h; this.lens(up ? 54 : 0); R.cinematic = { x, z, y, dist: dist * (up ? 1.2 : 1), pitch, yaw, turn, zoom }; R.follow(0, 0, 0, true); }
  // the same in metres, as the comic book's pictures are set up: [x, z, height, from where, how steep, how far, lens]
  cam(x, z, y, yaw, pitch, m, fov = 36, turn = 0, zoom = 0) { const R = this.G.R, up = R.w < R.h; this.lens(up ? min(60, fov * 1.5) : fov); R.cinematic = { x, z, y, m: up ? m * 1.1 : m, pitch: pitch || 0.001, yaw, turn, zoom }; R.follow(0, 0, 0, true); }
  lens(f) { const c = this.G.R.camera; this.fov ||= c.fov; f ||= this.fov; if (c.fov !== f) { c.fov = f; c.updateProjectionMatrix(); } }
  say(id, o) { this.G.story.talk(id, { ...N, ...o }); }
  get read() { return () => !this.G.ui.cur && !this.G.ui.q.length; } // everything said so far has been read
  // Purr stands at (x, z), turned to yaw; goes along points at v metres a second
  place(x, z, yaw) { const p = this.G.purr; Object.assign(p, { x, z, yaw, vx: 0, vz: 0, py: 0, pounceT: 0, speedNow: 0 }); this.G.purrM.st.fresh = 1; this.go = null; this.yaw = yaw; }
  walk(v, ...pts) { this.go = pts; this.v = v; }
  turnTo(x, z) { const p = this.G.purr; this.yaw = atan2(x - p.x, z - p.z); }
  purr(dt) {
    const p = this.G.purr, q = this.go && this.go[0];
    if (q) {
      const dx = q[0] - p.x, dz = q[1] - p.z, d = hypot(dx, dz), s = min(d, this.v * dt);
      this.yaw = atan2(dx, dz); p.x += (dx / (d || 1)) * s; p.z += (dz / (d || 1)) * s; p.speedNow = this.v; if (d - s < 0.02) this.go.shift();
    } else p.speedNow = 0;
    p.yaw += angDiff(p.yaw, this.yaw) * min(1, dt * 7);
    if (p.pounceT > 0) { p.pounceT = max(0, p.pounceT - dt * this.hopV); p.py = sin((p.pounceT / TUNE.purr.pounceTime) * PI) * this.hopY; if (!p.pounceT) { p.py = 0; p.landT = 0.25; } }
  }
  hop(y, t) { const p = this.G.purr; p.pounceT = TUNE.purr.pounceTime; this.hopV = TUNE.purr.pounceTime / t; this.hopY = y; this.G.S.whoosh(); }
  // someone in light over the node cube at (x, z): one of a household, the colour, how broken the picture is, how tall
  call(f, x, z, yaw, col = 0x35c8ff, glitch = 0, size = 0.58) {
    if (this.fig) { this.fig.removeFromParent(); this.fig = null; }
    if (!f) { this.box.visible = false; return; }
    while (!royalJobs(1e9)); // (v62: a very slow device may still be sculpting people: a figure of light needs them finished)
    const g = (this.fig = holo(f)); g.position.set(x, 0.3, z); g.rotation.y = yaw; g.scale.setScalar(size); g.U.uC.value.copy(hdr(col, 1)); this.G.R.ents.add(g);
    Object.assign(this, { glitch, on: 1, figK: 0, sit: 0 }); this.box.visible = true; this.box.position.set(x, 0.01, z);
    this.boxM.color.copy(hdr(col, 2.4)); this.coneM.color.setHex(col);
  }
  figure(dt) {
    const g = this.fig, t = this.G.time; if (!g) return;
    const k = (this.figK = damp(this.figK, this.on, this.on ? 5 : 11, dt)), fl = 1 - this.glitch * 0.55 * (random() < 0.3 ? random() : 0);
    g.U.uK.value = k * fl * (0.94 + 0.06 * sin(t * 31)); g.U.uG.value = max(this.glitch, 1 - sm(k * 1.3)); g.scale.y = g.scale.x * (0.2 + 0.8 * sm(k * 1.4));
    this.sitK = damp(this.sitK || 0, this.sit, 3, dt); g.pose(t, 0, this.sitK); g.position.y = 0.26 + sin(t * 1.3) * 0.012;
    this.coneM.opacity = 0.075 * k * fl; this.ring.scale.setScalar(0.35 + 0.75 * ((t * 0.7) % 1));
    if (!this.on && k < 0.02) this.call(null);
  }
  arm(a, k) { const m = this.G.purrM.guns[k].clone(), h = a.m.arms[a.helps && a.helps.at < 0 ? 0 : 1].fore; m.visible = true; m.position.set(0, -0.115, 0.02); m.rotation.set(PI / 2, 0, 0); m.scale.setScalar(0.95); h.add(m); this.guns.push(m); a.gun = k; }

  // ------------------------------------------------------------ running it
  start() {
    const G = this.G, p = G.purr;
    G.mode = 'outro'; G.S.purr(false); G.ui.dip();
    this.layer('sewer');
    G.freePurr(1); G.arsenal.reset(); // (v52: caught in a trap, frozen or thrown when the last Royal fell: over now, or he shook, hung in the air or ran on the spot all through the rescue)
    G.ui.q.length = 0; G.ui.cur = null; // nothing left over from the fight talks over the rescue
    G.ui.cinematic(true); p.hp = max(p.hp, 1);
    this.acts = [this.cells, this.friends, this.street, this.fight, this.close]; this.next();
  }
  layer(to) {
    const G = this.G; for (const r of G.rats.list) r.dead = true; G.rats.list.length = 0;
    G.purr.layer = G.st.layer = to; G.R.setLayer(to); if (to === 'sewer') return;
    // up in the streets nothing drives through the pictures: no plough, no visitor (v69: and no neighbor stands in the middle of the road, on his way home or out)
    if (__XMAS__) G.winter.t.on = G.winter.shift = false;
    for (const e of G.evs.list) if (e.line || e.path) { if (e.courier) G.evs.home(e); else Object.assign(e, { line: null, path: null, state: 'away', z: 1e4, riders: [], awayT: 9 }); }
  }
  next() {
    const f = this.acts.shift(), G = this.G;
    G.ui.q.length = 0; G.ui.cur = null; this.live = []; this.cue = {}; this.skip = false; this.T = 0; this.w = 0; this.it = f && f.call(this);
    if (!f) { G.ui.el.cine.classList.add('hidden'); G.win(); G.S.vol = 0.25; G.S.setMuted(G.S.muted); }
  }
  step(dt) {
    const G = this.G, u = G.ui, C = G.R.cinematic;
    if (G.mode !== 'outro' && !(this.war.on && G.mode === 'play')) return;
    if (this.skip) { this.next(); return; }
    this.T += dt;
    const c = u.cur && u.cur.code; if (c !== this.code) { this.code = c; if (this.cue[c]) this.cue[c](); if (c) this.war.make(); }
    if (C) { C.yaw += C.turn * dt; C.dist *= 1 - C.zoom * dt; C.m *= 1 - C.zoom * dt; }
    if (G.mode === 'outro') { this.purr(dt); this.figure(dt); } for (const f of this.live) f(dt);
    if (G.st.layer === 'surface') G.prison.folk(dt);
    if (typeof this.w === 'function') { if (!this.w()) return; } else if (this.w > 0) { if (!u.talking) this.w -= dt; if (this.w > 0) return; }
    const r = this.it.next(); if (r.done) this.next(); else this.w = r.value;
  }

  // ------------------------------------------------------------ 1: the bars rise, the cats
  rise(now) {
    if (this.up) return; this.up = 1; const G = this.G, P = G.prison; let t = now ? 2.2 : 0; G.S.gate();
    this.live.push((dt) => { t += dt; const k = sm(t / 2.2); for (const c of P.cells) c.bars.position.y = k * 3.3; if (t < 2.2) G.shake(0.05); });
    const out = (a, w) => { a.path = a.cell.out.map(([x, z]) => [x || a.x, z || a.z]); [a.tx, a.tz] = a.path[0]; a.wait = w; };
    P.mice.forEach((a, i) => out(a, 1.4 + i * 0.22));
    let n = 0; P.cats.forEach((a, i) => { if (a.cell !== P.cats[0].cell) { out(a, 1.4 + a.i * 0.35); return; } [a.x, a.z] = P.at(a.cell, 1 + (n % 2) * 0.7, (n - 2) * 0.85); a.path = [CATS[n++]]; [a.tx, a.tz] = a.path[0]; a.wait = 1.1 + a.i * 0.2; a.stay = true; a.sit = a.lie = 0; });
  }
  *cells() {
    const G = this.G, P = G.prison;
    this.up = 0; this.place(-80, -36.6, 0.45);
    P.release(1); // (v68: he may never have been here before the last fight: the locks are open by now)
    this.cut(-80.05, -36.8, 0.68, 0.25, 0.14, 0.3, -0.02, 0.01);
    this.cue = { 'X-08': () => this.rise(), 'X-09': () => this.cut(-81.35, -36.75, 0.26, 0.17, 0.14, 0.75, 0.02), 'X-23': () => this.cut(-80, -36.6, 0.66, 0.2, 0.1, -0.95, 0.02), 'X-11': () => this.cut(-81.2, -36.75, 0.32, 0.24, 0.16, 0.12, 0, 0.02) };
    yield 0.6; this.say('open'); yield this.read;
    this.rise(); yield 1.3; this.turnTo(-84, -36.8); this.cut(-81.7, -36.9, 0.4, 0.42, 0.34, -0.3, 0.03); yield 1.7;
    this.say('fluff'); yield this.read;
    for (const a of P.cats) if (a.stay) { a.stay = false; a.mode = 'stand'; a.path = a.cell.out.map(([x, z]) => [x, z || a.z]); [a.tx, a.tz] = a.path[0]; a.wait = a.i * 0.25; }
    this.cut(-81.7, -36.9, 0.4, 0.42, 0.34, -0.25, -0.05); yield 1.8;
  }
  // ------------------------------------------------------------ 2: Peer, Theo, the headsets, Bom's cry
  // (v68, the owner) a leans on b, on his side s (1: his left); now: he already does
  prop(a, b, s, now) { Object.assign(a, { on: b, at: s, lean: now ? 1 : 0, sitT: 0, path: null, lx: a.x, lz: a.z }); b.helps = a; if (now) a.sit = 0; }
  *friends() {
    const G = this.G, P = G.prison, a = P.peer, all = P.all, [ping, buf, fire, toast] = P.rats, lead = [a, buf, fire], doc = G.evs.list[DOC].fam[0], bom = G.evs.list[BOM].fam[0], X = -78.35, Z = -38.1, up = G.R.w < G.R.h ? 1.25 : 1;
    this.rise(1); // (the first act was skipped)
    for (const c of P.cats) if (c.stay) c.gone = true;
    this.place(-81.15, -37, 2.3);
    // Ping and Toast can't get up by themselves: Buffer, Firewall and Peer help them to their feet, and they come out limping, each with an arm over his friend's shoulders
    P.release(1); const to = (q, x, z, face) => Object.assign(q, { x, z, face, yaw: atan2(face.x - x, face.z - z), help: face, bend: 0, bendT: 0, path: null });
    to(buf, ping.x - 0.33, ping.z + 0.2, ping); to(fire, toast.x + 0.36, toast.z + 0.2, toast); to(a, toast.x - 0.37, toast.z + 0.24, toast);
    this.cut(-80.45, -43, 0.36, 0.21 * up, 0.16, 0.14, -0.03, 0.03); yield 0.35;
    for (const q of lead) q.bendT = 0.75; yield 0.55;
    const S = { x: -80, z: -30 }; for (const [q, b, s] of P.pairs) { this.prop(q, b, s); b.face = S; } G.S.nibble(); yield 0.35;
    for (const q of lead) q.bendT = 0; yield 0.45; a.face = S; for (const q of lead) q.help = null; yield 0.75;
    lead.forEach((q, i) => { const [x, z] = RATS[i]; Object.assign(q, { x, z: z - [2, 1.15, 1.25][i], tx: x, tz: z, yaw: 0, path: [[x, z]], wait: 0, pace: [0.95, 0.46, 0.48][i], stay: true, free: !i, face: null }); }); for (const [q, b, s] of P.pairs) this.prop(q, b, s, 1); P.folk(0);
    this.cut(-80.15, -38.6, 0.42, 0.36 * up, 0.24, -0.3, 0.02);
    const face = (o) => { for (const q of lead) q.face = o; }, T = { x: X, z: Z }, far = (k = 0) => this.cut(-79.8, -38.1, 0.5, 0.35 * up, 0.2, 0.02, 0.012, k), peer = (d, y) => this.cut(-80, -38.05, 0.5, d, 0.1, y, 0, 0.012), me = () => this.cut(-81.15, -37, 0.62, 0.2, 0.08, 1.75, -0.02), theo = (d) => this.cut(X, Z, 0.8, d, 0.06, -0.85, 0.015), one = (q, d, y) => { const l = q.on || q; l.yaw = y; l.face = { x: l.x + sin(y) * 9, z: l.z + cos(y) * 9 }; P.folk(0); this.cut(q.x, q.z, 0.4 * q.m.b.sz + 0.06, d, 0.07, y + (q.on ? 0.12 : -0.12) * (q.at || q.helps.at), 0.02, 0.02); };
    this.cue = {
      'X-12': () => peer(0.17, -0.25), 'X-13': me,
      'X-33': () => { this.call(doc, X, Z, -PI / 2); face(T); this.turnTo(X, Z); G.S.relayOnline(); far(); },
      'X-34': () => theo(0.2), 'X-35': () => peer(0.16, 0.5),
      // a picture of each as his name is said (and written), then Peer again
      'X-42': () => { let t = 0, k = -1, free = 0; const u = G.ui; this.live.push((dt) => { if (this.code !== 'X-42') return; const n = min(4, ((t += dt) / 0.95) | 0), e = [5, 13, 23, 30, 1e9][n]; if (n !== k) { k = n; if (n < 4) one(P.rats[n], 0.105, [0.45, 0.3, -0.62, -0.5][n]); else { face(T); peer(0.15, 0.35); } } if (u.shown > e + 4) free = 1; if (!free) u.shown = min(u.shown, e); }); },
      'X-36': () => peer(0.13, 0.62), 'X-37': () => { this.sit = -1; theo(0.22); }, 'X-43': () => { this.sit = 0; me(); },
      'X-14': () => { this.turnTo(fire.x, fire.z); one(fire, 0.12, -0.6); }, 'X-15': () => { this.call(null); a.face = fire; fire.face = a; a.yaw = 2.1; if (up > 1) this.cut(-80, -38.05, 0.5, 0.14, 0.08, 2.9, 0.015); else this.cut(-79.4, -38.5, 0.44, 0.17, 0.08, 3.86, 0.015); }, 'X-44': () => { face(null); this.turnTo(-80, -38.4); me(); },
      'X-45': () => { this.call(doc, X, Z, -PI / 2); face(T); theo(0.2); }, 'X-46': () => { this.turnTo(X, Z); this.cut(-79.95, -38.1, 0.48, 0.33 * up, 0.16, -0.2, 0.012); }, 'X-47': me,
      'X-17': () => { this.on = 0; face(null); this.turnTo(-80, -38); this.toss(all); this.cut(-80.4, -37.8, 0.45, 0.32, 0.24, 0.3, 0.02); }, 'X-18': () => this.cut(-79.9, -37.7, 0.3, 0.14, 0.2, 0.25, 0.03, 0.01),
      'X-38': () => { this.call(bom, X, Z, -PI / 2, 0xff2f22, 1); face(T); this.turnTo(X, Z); G.S.alarm(); G.shake(0.25); theo(0.2); let t = 0, n = 0; this.live.push((dt) => { if (this.on && this.fig && (n += dt) > 0.4) { n = 0; G.S.buzz(); } if (this.code === 'X-38' && t < 1.6 && (t += dt) >= 1.6) this.cry(); }); },
      'X-39': () => { this.on = 0; if (this.peek) { this.peek = 0; G.ui.dip(); this.cast.length = 0; this.war.reset(); this.lit = false; this.dark = []; this.layer('sewer'); } me(); this.hop(0.25, 0.3); }, 'X-40': () => far(0.02),
      'X-19': () => { this.on = 0; face(null); this.turnTo(-80, -38); G.S.pickup(); this.arm(a, 'laser'); this.cut(-80.55, -37.6, 0.5, 0.21, 0.1, 0.55, -0.03); }, 'X-41': () => far(),
    };
    yield 2.5;
    this.say('peer'); this.say('doc'); this.say('xeti'); yield this.read;
    this.say('back', { n: G.st.headsets }); yield this.read;
    this.chip.visible = false; far(); yield 0.7;
    this.say('help'); yield this.read;
    this.on = 0; if (!a.gun) this.arm(a, 'laser');
    // off to the ladder
    this.cut(-76, -37.2, 0.5, 0.75, 0.24, 1.1); this.walk(6.5, [-76, -36.9], [-66, -37]); G.S.whoosh();
    lead.forEach((q, i) => { q.pace = [3.2, 1.2, 1.1][i]; q.stay = false; q.face = null; q.path = [[-76, -37.4 - (i % 2) * 0.6], [-66, -37.5]]; [q.tx, q.tz] = q.path[0]; q.wait = i * 0.12; });
    yield 1.9;
  }
  // Purr hands back the headsets he took from the King's children: they float over, one to each
  toss(all) {
    const G = this.G, p = G.purr, L = [];
    for (let i = 0; i < min(5, G.st.headsets); i++) { const q = all[i], h = { x: p.x, z: p.z, layer: 'sewer', kid: i + 1, t: 0, s: 1.25, y: 0.2 }; L.push([h, p.x, p.z, q.x + (i ? 0 : 0.12), q.z + 0.5, -0.3 * i]); G.headsets.push(h); }
    G.S.pickup();
    this.live.push((dt) => {
      for (const l of L) { const k = sm((l[5] += dt) / 1.1), h = l[0]; h.x = l[1] + (l[3] - l[1]) * k; h.z = l[2] + (l[4] - l[2]) * k; h.y = 0.2 + 0.5 * sin(k * PI); }
      const c = this.chip, h = L[0] && L[0][0]; if (h && this.code === 'X-18') { c.visible = true; c.position.set(h.x + 0.03, h.y + 0.12, h.z + 0.06); this.chipM.color.setRGB(sin(G.time * 9) > 0 ? 9 : 1.2, 0.1, 0.05); }
    });
  }

  // ------------------------------------------------------------ 3: up in the street
  // the houses all have their light back, their steel is down
  town() {
    const G = this.G; this.layer('surface'); this.lit = this.out = true; G.headsets.length = 0; this.call(null); this.chip.visible = false;
    for (const h of G.houses) { h.steelK = h.humK = 0; h.steel.visible = h.shut = h.hum = h.mute = false; }
    G.prison.release(1); for (const q of G.prison.all) { G.R.surface.add(q.m.root); Object.assign(q, { path: null, face: null, help: null, bend: 0, bendT: 0, sit: 0, sitT: 0, on: null, lean: 0, gone: false, stay: false, free: true }); }
  }
  // the van along the avenue: arriving (slowing down) or leaving
  roll(x0, x1, z, T, stop) {
    const V = this.G.van, r = V.root, sg = x1 > x0 ? 1 : -1; let t = 0, was = x0; r.position.set(x0, 0, z); r.rotation.y = (sg * PI) / 2; V.marks.visible = false;
    this.live.push((dt) => {
      if (t >= T) return; t = min(T, t + dt); const k = t / T, x = x0 + (x1 - x0) * (stop ? 1 - (1 - k) ** 2 : k * k), d = (x - was) * sg; was = x; r.position.x = x;
      V.rolls.forEach((w, i) => { w.rotation.x += (i < 2 ? -d : d) / 0.5; });
    });
  }
  *street() {
    if (this.war.left) this.live.push(() => this.war.make()); // (the parts before were skipped: all of them now)
    const G = this.G, P = G.prison, V = G.van, all = P.all, lead = [P.peer, P.rats[1], P.rats[2]], g = GRATES[1], X = 5.6, Z = -35.6;
    G.ui.dip(); this.town(); if (!all[0].gun) this.arm(all[0], 'laser');
    this.armory(); V.rack.visible = false; V.hole.value = 0.82; V.rearT = 1;
    this.place(g.x, g.z, 0.2 + PI); this.hop(1.1, 0.55); this.walk(4.2, [g.x - 0.7, g.z - 2.8]); G.S.slam();
    this.cut(g.x - 0.2, g.z - 2.1, 0.75, 0.42, 0.16, 1.15 + PI, 0.03);
    this.roll(52, X, Z, 3.1, true);
    // out of the grate, over the road, up into the van: Peer, then Buffer with Ping and Firewall with Toast (v68: the two limp; helped along; in the van the others take a gun in the hand they have free)
    for (const [q, b, s] of P.pairs) this.prop(q, b, s, 1);
    lead.forEach((q, i) => {
      let t = -0.7 - i * 0.6, s = 0; Object.assign(q, { x: g.x - (i % 2 ? 0.16 : -0.16), z: g.z, y: -2, yaw: 0.3 + PI, pace: i ? 1.75 : 3.1 });
      this.live.push((dt) => {
        if ((t += dt) < 0) return; const x1 = X + 1 + i * 0.62, z1 = Z + [0, 0.42, -0.42][i];
        if (!s) { q.y = -0.7 + 0.95 * sin(min(1, t / 0.4) * PI * 0.7); if (t > 0.42) { s = 1; q.y = 0; q.stay = true; q.path = [[g.x - 0.3 - i * 0.2, g.z - 2.4], [X + 4.3, Z - (i - 1) * 0.3]]; [q.tx, q.tz] = q.path[0]; q.wait = 0; } }
        else if (s === 1 && !(q.path && q.path.length) && abs(V.root.position.x - X) < 0.05) { s = 2; t = 0; q.x0 = q.x; q.z0 = q.z; q.path = null; }
        else if (s === 2) { const k = min(1, t / 0.45); q.x = q.x0 + (x1 - q.x0) * k; q.z = q.z0 + (z1 - q.z0) * k; q.y = 0.75 * k + 0.55 * sin(k * PI); q.yaw = -PI / 2; if (k === 1) { s = 3; q.y = 0.75; if (i) this.arm(q, ['fishbone', 'hairball'][i - 1]); } }
        else if (s === 3) { q.x = V.root.position.x + 1 + i * 0.62; q.face = { x: q.x + 9, z: q.z }; }
      });
    });
    P.folk(0); yield 2; this.cut(8.6, -34.8, 0.85, 0.6, 0.24, PI - 1.0, 0.03);
    yield 4.7; this.turnTo(X, Z); yield 0.4;
    this.live.push((dt) => { V.rearT = max(0, V.rearT - dt * 2.4); }); G.S.slam(); this.vanGo = 1; yield 0.7;
    this.roll(X, -32, Z, 5.5, false); G.S.evChirp(); this.cut(6.5, -34.4, 1.1, 0.85, 0.2, PI - 1.35, 0.01); yield 2.6;
    // at Theo's door
    yield* this.door(all);
    // every porch light is on, but one house is dark; and Purr is on his way there, down Maple Street from the roundabout
    const p = G.purr, W = this.war, D = G.houses[BOM].doorstep, side = PI / 2; G.ui.dip(); this.night(); this.place(-18.8, 33.4, side); this.cast.length = 0;
    W.put('siege', D.x, D.z); W.swarm(110, -7, 12, 30.5, 43, D.x, D.z); W.lamps = [[-20.4, 6, 36, 0xffb468, 90], [4, 5.5, 37, 0x6f98ff, 90], [1, 2.4, 39, 0x54ff30, 10]]; this.live.push((dt) => W.mill(dt));
    this.cam(-6, 36.8, 0, 1.42 + PI, 0.16, 26, 34, -0.006, 0.008);
    this.cue = {
      'J-22': () => { G.ui.dip(); W.lamps = null; this.place(-33, 33.6, side); this.walk(2.6, [-20.5, 33.4]); this.cam(p.x, p.z, 0.45, PI - 0.95, 0.07, 5, 32, 0.012); const C = G.R.cinematic; C.snap = true; this.live.push(() => { C.x = p.x + 0.5; C.z = p.z; }); },
      'J-110': () => { G.ui.dip(); W.put('march', 54, 38, 1.25); W.swarm(90, -26, 0, 33, 40.8, 54, 37, 1); W.lamps = [[-10, 4.05, 40, 0xffb468, 150], [-30, 4.05, 40, 0xffb468, 120], [-14, 4.2, 29.5, 0x7fa8ff, 80]]; this.cam(-12.6, 38.8, 1.25, 0.16 + PI, 0.05, 9.4, 36, 0.008); },
      'J-189': () => { G.ui.dip(); W.put('siege', D.x, D.z, 0, -5); W.swarm(90, -10.8, 7, 30, 43, D.x, D.z); this.place(-22, 33.2, PI - 1.75); this.walk(5, [-15.7, 32.6]); W.lamps = [[-17, 4.5, 36.1, 0xffb468, 60], [0, 5, 38, 0x6f98ff, 90], [-6, 4.2, 31.5, 0x7fa8ff, 40]]; W.arm(); this.cam(p.x, p.z, 0.7, 1.33 + PI, 0.13, 6.6, 36, -0.012); const C = G.R.cinematic; C.snap = true; this.live.push(() => { C.x = p.x + 2.4; C.z = p.z + 0.9; p.lastShotT = G.time; p.aimA = p.yaw; }); },
    };
    yield 0.8; this.say('end'); yield this.read; this.say('attack'); yield this.read; yield 0.2;
  }
  *door(all) {
    const G = this.G, h = G.houses[DOC], D = h.doorstep, fam = G.evs.list[DOC].fam, V = G.van;
    G.ui.dip(); V.rearT = 0; V.root.position.set(D.x + 9.5, 0, -36.2); V.root.rotation.y = -PI / 2; this.live.length = 0;
    this.cast.push([fam[0], D.x, PORCH, h.front + 1.4, 0, 0, 0, -1.42], [fam[1], D.x - 0.1, 0.45, h.front - 0.35, 0, 0, 0, 0]); h.doorA = 1.4;
    // Peer in Theo's arms; the others on guard before the house, Ping and Toast still held up by their friends
    [0, 2, 3].forEach((k, i) => {
      const q = all[k], x = D.x + [0, -1.15, 1.05][i], z = h.front + [2.2, 3.9, 4.3][i]; Object.assign(q, { x, z, y: i ? 0 : PORCH, gone: false, path: null, face: i ? { x: x + (x - D.x) * 4, z: z + 20 } : { x: D.x, z: h.front } });
      if (i) { if (!q.gun) this.arm(q, ['fishbone', 'hairball'][i - 1]); } else { q.gun = 0; this.guns[0].visible = false; q.help = { x: D.x, z: h.front + 1.62, hy: 0.42, hk: 1 }; } q.yaw = atan2(q.face.x - q.x, q.face.z - q.z);
    }); for (const [q, b, s] of G.prison.pairs) { this.prop(q, b, s, 1); q.gone = false; } G.prison.folk(0);
    this.place(-90, 40, 0); this.cut(D.x - 0.2, h.front + 2.4, 0.85, 0.44, 0.24, 0.46, -0.02);
    yield 2.6; this.cut(D.x + 0.05, h.front + 1.8, 1.05, 0.215, 0.07, 0.64, -0.015, 0.012); yield 2.8;
    this.cast.length = 0; h.doorA = 0;
  }
  // what one sees through the van's open rear doors: a lit floor and racks of guns on both sides
  armory() {
    if (this.arms) { this.arms.visible = true; return; }
    const V = this.G.van, g = (this.arms = new Group()), guns = this.G.purrM.guns, K = Object.keys(guns), lm = new Mesh(new CylinderGeometry(0.012, 0.012, 2.6, 6).rotateX(PI / 2), glowMat({ color: hdr(PAL.cyan, 3), vertexColors: false }));
    for (const s of [-1, 1]) {
      for (const y of [0.52, 1.98]) { const l = lm.clone(); l.position.set(s * 0.78, y, -1.4); g.add(l); }
      for (let i = 0; i < 8; i++) { const m = guns[K[(i + (s > 0 ? 1 : 0)) % 4]].clone(); m.visible = true; m.scale.setScalar(1.5); m.position.set(s * 0.8, i % 2 ? 1.62 : 1.22, -2.35 + (i >> 1) * 0.6); m.rotation.set(-0.5, 0, 0); g.add(m); }
    }
    V.up.add(g);
  }

  // ------------------------------------------------------------ 4: the last fight
  // Bom's house has no power, the others shine
  night(...more) { const G = this.G; this.lit = true; this.dark = [BOM, ...more]; for (const i of this.dark) G.houses[i].pw = 0; for (const h of G.houses) { h.steelK = h.humK = 0; h.steel.visible = h.hum = h.mute = false; } }
  // what Bom's cry for help shows: he at his door with his hands up, rats of every size on his lawn
  cry() {
    const G = this.G, W = this.war, D = G.houses[BOM].doorstep; this.peek = 1; G.ui.dip(); this.layer('surface'); this.night(); G.houses[BOM].doorA = 0.9;
    W.put('cry', D.x, D.z, 0.12); W.swarm(100, -3, 12, 36.4, 43, D.x, D.z); W.lamps = [[D.x - 0.5, 2.5, D.z - 2.4, 0xd8ffc0, 9], [8, 3.6, 35.5, 0x7fa8ff, 70], [0, 3.6, 35.5, 0x7fa8ff, 60]];
    this.cam(D.x - 0.1, D.z - 2, 1.72, 0.1 + PI, 0.08, 8.8, 36, 0.012, 0.02); this.live.push((dt) => { if (this.peek) { W.mill(dt); W.bom(0, D.x - 0.05, PORCH, D.z + 0.15, 0.1 + PI, 0, 0, 0, 0.12); } });
  }
  // a picture in the middle of the fight, and back to the player
  film(on) { const G = this.G, p = G.purr; G.freePurr(); G.ui.dip(); G.ui.cinematic(on); G.ui.el.cine.classList.toggle('sk', !!on); this.live.length = 0; this.war.lamps = null; if (!on) { G.R.cinematic = null; this.lens(); G.R.follow(p.x, p.z, 0, true); } }
  // Purr's turn again at (x, z): they come from every side
  round(x, z) { const G = this.G, W = this.war; this.place(x, z, PI / 2); W.put('attack', x, z, 0, x + 16.6, clamp(z, 32, 36) - 34.2); W.foes[1].show = false; W.still = 0; for (const b of W.foes) G.surf.unstick(b, 0.45); W.swarm(74, x - 6, x + 11, 28, 40, x, z); W.guns = 1; this.film(0); }
  *fight() {
    const G = this.G, p = G.purr, W = this.war, D = G.houses[BOM].doorstep; if (!this.out) this.town(); this.night(); this.cast.length = 0;
    for (const q of G.prison.all) q.gone = true;
    // he runs at them, down the street
    G.mode = 'play'; W.start(); this.place(-25, 33.3, PI / 2); W.put('siege', D.x, D.z); W.swarm(100, -7, 12, 30.5, 43, D.x, D.z); this.film(0);
    yield () => (p.x > -15 && this.T > 1.6) || this.T > 7;
    // Bom's house and the two beside it go dark with their street lamps, and the blizzard is there
    this.film(1); W.dark(); this.night(BOM - 1, BOM + 1); this.place(-12, 33.8, PI / 2);
    for (const b of W.foes) { b.walk = 1.3; b.yaw = atan2(p.x - b.x, p.z - b.z); } this.cam(-5, 34.8, 1.2, 1.5 + PI, 0.3, 24, 40, 0, 0.03); yield 2.8;
    // out of the snow come eyes and green lights
    this.film(1); this.place(-24, 34, PI / 2); W.park(1); W.put('eyes', -32, 34, 1.3); W.swarm(74, -12.6, 4, 26, 42, -20, 34); W.lamps = [[4.3, 2.2, 34.4, 0x5cff3a, 380], [-14, 3.6, 30.5, 0x7fa8ff, 70], [-14.5, 3, 38, 0x7fa8ff, 40]]; this.cam(-8.6, 34, 1.3, -PI / 2, 0.004, 8.6, 36, 0, -0.03); yield 2.6;
    this.round(-16.6, 34.2); yield 7;
    // two of the biggest carry him out of his house, his feet off the ground
    let [x, z] = [p.x, p.z]; const [, one, two] = W.foes, Z = D.z - 5.4; this.film(1); W.guns = 0; W.van.root.visible = false; G.houses[BOM].doorA = 1.3; W.put('grab', D.x, -22, 0.9, 0, -4.4); // (v62: off the porch already, not through its rail)
    W.swarm(64, D.x - 8, D.x + 8, Z - 3.4, D.z - 1.5, D.x - 2, D.z - 40);
    W.lamps = [[D.x - 0.4, 2.8, Z - 1.2, 0xe4ffd8, 15], [D.x + 3.5, 3.4, Z - 5, 0x7fa8ff, 40], [D.x - 4.5, 2, Z - 5.5, 0x54ff30, 40]]; two.gun.visible = false; one.yaw = PI - 0.15; two.yaw = PI + 0.3; one.grip = () => [[0, W.at(0.4, 1.36, 0.16)]]; two.grip = () => [[W.at(-0.4, 1.36, 0.16)]];
    this.cam(D.x - 0.2, Z, 1.42, 0.2 + PI, 0, 5.9, 36, -0.03, 0.02); this.live.push(() => W.bom(1, (one.x + two.x) / 2 - 0.05, 0.62, one.z - 0.35, 0.12 + PI, -0.16, 0.05)); yield 3;
    this.cast.length = 0; W.park(1); this.round(x, z); yield 7;
    // to the van, over a giant's shoulder: he is too big for it (v62: his back went through its roof), so he comes up the ramp as far as its
    // doors, throws Bom in and steps back; the doors shut, and off it goes
    [x, z] = [p.x, p.z]; this.film(1); W.still = 1; this.place(-5.4, 32.5, PI - 1.75); W.put('load', -5.4, 32.5); W.swarm(84, -4.8, 3.5, 27.5, 41, -5.4, 32.5); W.lamps = [[6.8, 2.2, 34.6, 0x5cff3a, 90], [2.8, 3.3, 35.5, 0xf0ffe8, 13], [-7, 3.2, 30.9, 0x9fbaff, 9]];
    one.yaw = PI / 2; one.grip = () => [[W.at(0, 1.05, -0.24)], 1.2, 0.2]; let shut = 0, t = 0;
    this.live.push((dt) => {
      const s = t += dt, k = clamp((s - 2.35) / 0.6, 0, 1), q = k * k * (3 - 2 * k); // (k: Bom on his way from the shoulder into the hold)
      if (s < 2.2) one.x = min(4.5, one.x + 1.95 * dt); else if (s > 2.95) one.x = max(3.1, one.x - 2.2 * dt);
      one.y = clamp((one.x - 3.2) * 0.47, 0, 1.16); if (k > 0.45) one.grip = null; if (k > 0 && !W.thrown) { W.thrown = 1; G.S.whoosh(); } if (k === 1 && W.thrown === 1) { W.thrown = 2; G.S.stomp(); }
      if (shut < 2) W.bom(2, 4.4 + (one.x - 4.5) * (1 - q) * (s < 2.4) + 3.35 * q, one.y * (1 - q) + 2.44 - 0.98 * q + 0.1 * sin(k * PI), 35.26 - 0.66 * q, -PI / 2, 1.84 - 0.27 * q, 0, 0.96); else this.cast.length = 0;
      if (shut) { W.van.open((W.open = max(0, W.open - dt * 1.9))); if (!W.open) shut = 2; }
    });
    this.cam(0, 34.2, 1.42, 0.03 - PI / 2, 0.07, 10.2, 33, 0, 0.03); yield 2.1;
    // (from the side: Bom flies in under the roof; whoever would stand before the camera steps aside)
    for (const b of W.foes) if (b !== one && b.x > -4 && b.z > 34) { b.x -= 9; b.m.st.fresh = 1; } this.cam(5.1, 34.9, 1.72, -1.18, 0.07, 7.6, 40, 0.02); yield 1.8; shut = 1; G.S.gate(); yield 0.75; G.S.slam(); one.grip = null; W.thrown = 0; this.cast.length = 0; W.took = 1;
    this.live.length = 0; W.lamps = [[16.2, 1.2, 34.6, 0xe6ffd8, 16], [11, 3.8, 29, 0xcfdcff, 46], [1.8, 1.6, 33.8, 0xffb060, 14]]; W.go = 0.5; W.block(0); G.ui.dip(); this.cam(13, 33.7, 1.5, 0.66 + PI / 2, 0.12, 11.6, 33, 0, 0); yield 2.7;
    this.round(min(x, -5), z); yield 9;
  }
  // ------------------------------------------------------------ 5: wave after wave, and still he fights
  *close() {
    const G = this.G, W = this.war; if (!this.out) this.town(); this.cast.length = 0; if (!W.on) { G.mode = 'play'; W.start(); W.dark(); } this.night(BOM - 1, BOM + 1); if (!W.took) W.van.root.visible = false; W.took = 1; W.block(0); for (const q of G.prison.all) q.gone = true;
    this.round(-2, 34); this.film(1); G.ui.el.cine.classList.remove('sk'); W.auto = [-2, 34]; W.gx = W.gz = W.ct = 0; W.hop = 0.6; W.lamps = [[-2.3, 2.3, 33.3, 0xcfeeff, 22], [3.4, 1.8, 35.4, 0xffb060, 9], [0.6, 1.8, 31.4, 0x54ff30, 8]];
    this.cam(-1.9, 34.8, 0.1, PI - 0.32, 0.34, 9.4, 34); yield 3.2; this.slow = 0.35; G.ui.el.cine.classList.add('tbc'); yield 0.9; this.slow = 1;
  }
}
