// (v45) The Royals' prison. Four of the barred dead ends at the corners of the sewers are cells: Cheddarford's house
// cats in two, field mice in one, Peer and the other good rats (v51) in the fourth. Purr sees them through the bars on
// his trips below, and they speak to him. When every Royal is dead they are freed: ending.js. A new run puts everyone back.
import { Mesh, BufferGeometry, Matrix4, Quaternion, Euler, Vector3 } from 'three';
import { SEWER_GATES } from './world.js';
import { gateGeometry, SHARED, catPack, prisonersFirst, makePeer, peerReady, mouseMeshes, mouseMaterial, mouseEyeMaterial, glowMat } from './models.js';
import { GRAT } from './story.js';
import { GB } from './geo.js';
import { hdr } from './gfx.js';
import { Inst } from './render.js';
import { rand, clamp, damp, angDiff, dist2 } from './util.js';

// [gate, who]: Peer, cats by coat (creatures.js COATS), or a number of mice; then the way out once free (Peer's is where
// he meets Purr, ending.js)
const CELLS = [
  ['NW-N', 'peer', [[-80, -38.05]]],
  ['NW-W', [0, 3, 4, 7, 9], [[-85.2, 0], [-85.2, -27], [-84.6, -6]]],
  ['NE-N', [1, 2, 5, 6, 8], [[0, -37.9], [86.2, -37.6], [86.4, -18]]],
  ['NE-E', 10, [[86.4, 0], [86.4, -18]]],
];
const MOUSE_TINT = [0xffffff, 0xe6dccf, 0xc9bdb0, 0xfff1df, 0xb3a596, 0xdcdce4, 0xf2e6d4, 0xa8998a, 0xece8e2, 0xd2c4b2];
// (v51) the good rats sharing Peer's cell: built and walking upright like him, in pet-rat coats (white, fawn,
// cinnamon, chocolate; each a multiplier of Peer's brown fur) and sizes, no headsets (v62: and a body each: thin, fat, fit, ordinary)
const RAT_COAT = [[3.7, 5.3, 7.5], [2.3, 1.85, 1.05], [1.55, 0.95, 0.55], [0.02, 0.022, 0.028]];
const RAT_SIZE = [1.13, 1, 1.05, 1.02];
const _mm = new Matrix4(), _mr = new Matrix4(), _mq = new Quaternion(), _me = new Euler(0, 0, 0, 'YXZ'), _mp = new Vector3(), _ms = new Vector3();
const W4 = [0, 0, 0, 0], H4 = [0, 0, 0, 0];

export class Prison {
  constructor(G) {
    this.G = G;
    const par = G.R.sewer, bars = gateGeometry(6, 2);
    this.cells = CELLS.map(([id, who, out]) => {
      const g = SEWER_GATES.find((q) => q.id === id), s = g.stub;
      // into the cell, and across it
      const ix = g.rot ? Math.sign((s[0] + s[2]) / 2 - g.x) : 0, iz = g.rot ? 0 : Math.sign((s[1] + s[3]) / 2 - g.z);
      const m = new Mesh(bars, SHARED.lit); m.position.set(g.x, 0, g.z); m.rotation.y = g.rot; m.castShadow = true; par.add(m);
      return { g, ix, iz, lx: iz, lz: -ix, out, bars: m, who };
    });
    this.at = (c, d, u) => [c.g.x + c.ix * d + c.lx * u, c.g.z + c.iz * d + c.lz * u];
    // a bare bulb hangs in each cell (and one of the sewer's lamp lights goes there when Purr is near)
    const bulbs = new GB();
    for (const c of this.cells) { const [x, z] = this.at(c, 3, 0); G.R.lampPosSewer.push([x, 2.3, z]); bulbs.sphere(0.07, 0xffffff, { x, y: 2.5, z }, 10, 8).cyl(0.006, 0.006, 0.8, 0x101010, { x, y: 2.95, z }, 4); }
    par.add(new Mesh(bulbs.build(), glowMat({ color: hdr(0xffc27a, 2.2) })));
    this.cats = []; this.mice = [];
    for (const c of this.cells) {
      if (Array.isArray(c.who)) { c.pack = catPack(c.who, par); c.who.forEach((k, i) => this.cats.push({ cell: c, i })); }
      else if (c.who === 'peer') { this.peer = { cell: c, m: makePeer() }; this.peer.m.root.scale.setScalar(1.12); par.add(this.peer.m.root); }
      else for (let i = 0; i < c.who; i++) this.mice.push({ cell: c, tint: MOUSE_TINT[i % 10] });
    }
    const none = new BufferGeometry();
    this.mouseBody = new Inst(none, mouseMaterial(), 10, par, { shadow: true, colors: true });
    this.mouseEyes = new Inst(none, mouseEyeMaterial(), 10, par);
    mouseMeshes(this.mouseBody, this.mouseEyes);
    // (v51) the good rats: Peer's body in their own coats (sculpted with his on Purr's first trip below)
    this.rats = RAT_COAT.map((coat, i) => { const m = makePeer({ coat, i }); m.root.scale.setScalar(RAT_SIZE[i]); par.add(m.root); return { cell: this.peer.cell, m, i }; });
    this.reset();
  }

  // a new run: bars down, everyone back in a cell, nothing said yet
  reset() {
    this.met = this.catSeen = false;
    for (const c of this.cells) c.bars.position.y = 0;
    const spot = (a, c) => { const [x, z] = this.at(c, rand(a.m ? 2 : 1, 5.4), rand(-2.2, 2.2)); a.x = x; a.z = z; a.tx = x; a.tz = z; a.wait = rand(0, 3); a.yaw = rand(-3, 3); a.gone = a.stay = false; a.path = null; };
    for (const a of this.cats) { spot(a, a.cell); Object.assign(a, { ph: 0, amp: 0, sit: 0, lie: 0, mode: 'stand', hy: 0, hp: 0, hyT: 0, hpT: 0, look: rand(0, 3), tail: 0.5, tph: rand(0, 6) }); }
    for (const a of this.mice) { spot(a, a.cell); a.rear = 0; a.up = 0; }
    for (const a of this.rats) { spot(a, a.cell); this.stand(a); }
    const p = this.peer, [x, z] = this.at(p.cell, 1.15, 0);
    Object.assign(p, { x, z, yaw: Math.atan2(-p.cell.ix, -p.cell.iz), path: null }); this.stand(p);
  }
  // Peer or a good rat as he is in his cell: empty hands, on the floor of the sewers
  stand(a) { Object.assign(a, { ph: 0, mv: 0, wave: 0, talk: 0, free: false, stay: false, armed: 0, gun: 0, y: 0, pace: 0, face: null }); this.G.R.sewer.add(a.m.root); }

  // walk a towards (tx, tz) at speed v; true on arrival
  step(a, v, dt) {
    const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
    if (d < 0.08) return true;
    const k = Math.min(1, (v * dt) / d);
    a.x += dx * k; a.z += dz * k;
    a.yaw += angDiff(a.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 7);
    return false;
  }
  // in a cell: wander, stop, wander; once free: follow the way out, then leave
  roam(a, v, dt, near, rest) {
    if (a.gone) return false;
    if (a.path) {
      if (a.wait > 0) { a.wait -= dt; return false; }
      if (this.step(a, a.pace || v * 2, dt)) { a.path.shift(); if (!a.path.length) { if (a.stay) { a.path = null; a.free = true; } else a.gone = true; return false; } [a.tx, a.tz] = a.path[0]; }
      return true;
    }
    if (a.free) return false; // (v51) a good rat out with Peer stays by him
    if (a.wait > 0) { a.wait -= dt; return false; }
    if (this.step(a, v, dt)) { a.wait = rand(rest[0], rest[1]); [a.tx, a.tz] = this.at(a.cell, rand(a.m ? 2 : 0.8, near), rand(-2.3, 2.3)); } // (v62: the good rats behind Peer, never through where he stands)
    return true;
  }

  update(dt) {
    const G = this.G, p = G.purr, t = G.time, sewer = G.st.layer === 'sewer';
    if (G.mode === 'title' || !sewer) return;
    if (!this.first) { this.first = true; prisonersFirst(); } // sculpt them next, now that Purr is down here
    // the first time he comes by: a cat speaks to him, and Peer (v51, 21 Dec: conversations hold the fight, add-on 3)
    if (G.mode === 'play' && p.layer === 'sewer') for (const c of this.cells) {
      const d2 = dist2(p.x, p.z, c.g.x, c.g.z), meet = (id) => !G.settings.meetRats || G.meet.cell(c, id); // (v62: a scene, meet.js)
      if (!this.catSeen && Array.isArray(c.who) && d2 < 49) this.catSeen = meet('cats');
      if (!this.met && c.who === 'peer' && (d2 < 42 || (G.st.phase === 'finale' && !G.ui.cur && !G.ui.q.length))) this.met = meet('cell'); // (v60: he never came by before the last fight: Peer calls out to him now)
    }
    this.catsStep(dt, p);
    const B = this.mouseBody, E = this.mouseEyes;
    B.begin(); E.begin();
    // the mice scurry, stop, and now and then sit up on their hind feet to sniff the air (tipped up about the heels)
    for (const a of this.mice) {
      const mv = this.roam(a, 1.1, dt, 3.4, [0.4, 2.6]);
      if (a.gone) continue;
      if (!mv && a.up === 0 && Math.random() < dt * 0.4) a.up = rand(0.8, 2);
      if (a.up > 0 && (mv || (a.up -= dt) <= 0)) a.up = 0;
      a.rear = damp(a.rear, a.up > 0 ? 1 : 0, 7, dt);
      _mm.compose(_mp.set(a.x, 0, a.z), _mq.setFromEuler(_me.set(0, a.yaw, 0)), _ms.set(0.36, 0.36, 0.36));
      if (a.rear > 0.01) _mm.multiply(_mr.makeTranslation(0, 0, -0.058)).multiply(_mr.makeRotationX(-0.95 * a.rear)).multiply(_mr.makeTranslation(0, 0, 0.058));
      if (B.n < B.max) { B.mesh.setMatrixAt(B.n, _mm); B.color(B.n++, a.tint); E.mesh.setMatrixAt(E.n++, _mm); }
    }
    B.end(); E.end();
    this.folk(dt);
  }
  // Peer and the good rats: they walk about the cell on two legs like him (and stand facing Purr once out with him)
  folk(dt) {
    const G = this.G, p = G.purr, t = G.time, pr = peerReady(), gr = G.ui.cur && G.ui.cur.who === GRAT().n;
    for (const a of [this.peer, ...this.rats]) a.m.root.visible = pr && !a.gone;
    this.rats.forEach((a, i) => { const mv = this.roam(a, 0.55, dt, 4.6, [1.5, 5]); a.sp = a.path ? 1.4 : 0.7; this.anim(a, dt, t, p, mv, gr && i === 0); });
    // no walking through each other (or Peer)
    const all = [this.peer, ...this.rats];
    for (const a of all) for (const b of all) { if (a === b) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d > 0.001 && d < 0.5) { const k = ((0.5 - d) / d) * 0.5; if (a !== this.peer) { a.x -= dx * k; a.z -= dz * k; } } }
    this.anim(this.peer, dt, t, p);
  }

  // The cats: walk somewhere in the cell, then stand, sit or lie down a while, looking about (at Purr when he is near);
  // once free they trot out. Two never walk through each other.
  catsStep(dt, p) {
    for (const a of this.cats) {
      if (a.gone) continue;
      if (!a.path) {
        if (a.mode === 'walk') {
          if (a.sit + a.lie < 0.08 && this.step(a, 0.42, dt)) { const r = Math.random(); a.mode = r < 0.3 ? 'stand' : r < 0.65 ? 'sit' : 'lie'; a.wait = a.mode === 'stand' ? rand(2, 5) : rand(5, 12); }
        } else if ((a.wait -= dt) < 0) { a.mode = 'walk'; this.pick(a); }
      } else if (a.wait > 0) a.wait -= dt;
      else if (a.sit + a.lie < 0.08 && this.step(a, a.stay ? 2.2 : 1.1, dt)) { a.path.shift(); if (!a.path.length) { if (a.stay) { a.path = null; a.mode = 'sit'; a.wait = 1e3; } else { a.gone = true; continue; } } else [a.tx, a.tz] = a.path[0]; } // (stay: he sits down there, ending.js)
      if (a.stay && !a.path) a.yaw += angDiff(a.yaw, Math.atan2(p.x - a.x, p.z - a.z)) * Math.min(1, dt * 4);
      const walking = a.path ? a.wait <= 0 : a.mode === 'walk';
      a.sit = damp(a.sit, !walking && a.mode === 'sit' ? 1 : 0, 2.6, dt); a.lie = damp(a.lie, !walking && a.mode === 'lie' ? 1 : 0, 2.2, dt);
      a.amp = damp(a.amp, walking && a.sit + a.lie < 0.08 ? 1 : 0, 6, dt); a.ph += dt * (a.path ? a.stay ? 19 : 13 : 8.5) * a.amp;
      if ((a.look -= dt) < 0) { a.look = rand(1.2, 4); a.hyT = rand(-0.75, 0.75); a.hpT = rand(-0.25, 0.2); }
      const d2 = dist2(p.x, p.z, a.x, a.z), toP = clamp(angDiff(a.yaw, Math.atan2(p.x - a.x, p.z - a.z)), -1, 1);
      a.hy = damp(a.hy, d2 < 36 && !walking ? toP : walking ? 0 : a.hyT, 3, dt); a.hp = damp(a.hp, walking ? 0.12 : a.hpT, 3, dt);
      a.tail = damp(a.tail, walking ? 0.95 : a.mode === 'stand' ? 0.45 : 0, 2, dt); a.tph += dt * (walking ? 3.2 : 1.4);
    }
    // keep apart: a resting cat holds its ground, a walking one gives way
    for (const a of this.cats) for (const b of this.cats) {
      if (a === b || a.cell !== b.cell || a.gone || b.gone) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d > 0.001 && d < 0.4) { const k = (0.4 - d) / d, ka = b.amp > a.amp ? 0.1 : 0.5; a.x -= dx * k * ka; a.z -= dz * k * ka; }
    }
    for (const c of this.cells) if (c.pack) {
      for (const a of this.cats) if (a.cell === c) { W4[0] = a.ph; W4[1] = a.amp; W4[2] = a.lie; W4[3] = a.sit; H4[0] = a.hy; H4[1] = a.hp; H4[2] = a.tail; H4[3] = a.tph; c.pack.set(a.i, a.x, a.z, a.yaw, W4, H4, a.gone); }
      c.pack.done();
    }
  }
  // a new spot in the cell, clear of the others and their spots
  pick(a) {
    for (let k = 0; k < 8; k++) {
      [a.tx, a.tz] = this.at(a.cell, rand(0.9, 5.6), rand(-2.3, 2.3));
      if (this.cats.every((b) => b === a || b.cell !== a.cell || (dist2(b.x, b.z, a.tx, a.tz) > 0.5 && dist2(b.tx, b.tz, a.tx, a.tz) > 0.5))) return;
    }
  }

  anim(P, dt, t, p, ratMv, ratTalk) {
    const m = P.m, cur = this.G.ui.cur, peer = P === this.peer, g = P.armed = damp(P.armed, P.gun ? 1 : 0, 6, dt);
    let mv = !!ratMv;
    if (peer && P.path && P.path.length) { [P.tx, P.tz] = P.path[0]; if (this.step(P, P.pace || 0.8, dt)) P.path.shift(); else mv = true; }
    if (P.face) p = P.face; // (who he talks to, ending.js; else Purr)
    if (!mv && (P.face || P.free)) P.yaw += angDiff(P.yaw, Math.atan2(p.x - P.x, p.z - P.z)) * Math.min(1, dt * 4);
    P.mv = damp(P.mv, mv ? 1 : 0, 7, dt); P.ph += dt * (P.pace ? P.pace * 9 : 8.5) * P.mv * (P.sp || 1);
    const k = P.mv, ph = P.ph, near = dist2(p.x, p.z, P.x, P.z) < 81, talk = damp(P.talk || 0, (peer ? cur && cur.who === 'PEER' : ratTalk) ? 1 : 0, 5, dt);
    P.talk = talk;
    m.root.position.set(P.x, P.y, P.z); m.root.rotation.y = P.yaw;
    // the walk: the thighs swing, each knee bends as its foot comes through, the body bobs and turns with the stride
    m.legs.forEach((l, i) => { const f = ph + i * Math.PI; l.thigh.rotation.x = -Math.sin(f) * 0.5 * k; l.shin.rotation.x = (Math.max(0, Math.cos(f)) * 0.85 + 0.06) * k; });
    m.rig.position.y = 0.19 + (Math.abs(Math.cos(ph)) * 0.012 - 0.006) * k;
    m.torso.rotation.y = Math.sin(ph) * 0.08 * k;
    m.torso.scale.y = 1 + Math.sin(t * 2.3) * 0.01 * (1 - k);
    // his own arm swings as he walks and talks with him; the cyborg arm swings too, and waves at Purr now and then
    // (a good rat waves now and then too, at its own moments)
    P.wave = damp(P.wave, near && !mv && talk < 0.5 && Math.sin(t * 0.5 + 1 + (P.i ?? 0) * 1.9) > (peer ? 0.55 : 0.8) ? 1 : 0, 4, dt);
    const [L, R] = m.arms, w = P.wave;
    L.up.rotation.x = -Math.sin(ph) * 0.42 * k + talk * (-0.35 + Math.sin(t * 2.3) * 0.12);
    L.up.rotation.z = 0.06 + m.wide + talk * 0.12; L.fore.rotation.z = -m.wide * 0.5;
    L.fore.rotation.x = -0.22 - 0.25 * k - talk * (0.85 + Math.sin(t * 3.1) * 0.25);
    R.up.rotation.x = Math.sin(ph) * 0.36 * k - 0.25 * w;
    R.up.rotation.z = -0.06 - m.wide * (1 - w) - 1.25 * w;
    R.fore.rotation.x = (-0.2 - 0.2 * k) * (1 - w);
    R.fore.rotation.z = m.wide * 0.5 * (1 - w) + w * (-1.7 + Math.sin(t * 8) * 0.28);
    if (g > 0.01) { // (v60) a gun held in both hands before him
      const to = (o, x, z) => { o.rotation.x += (x - o.rotation.x) * g; o.rotation.z += (z - o.rotation.z) * g; }, b = Math.sin(ph * 2) * 0.05 * k;
      to(R.up, 0.18 + b, -0.1); to(R.fore, -1.5 - b, 0.12); to(L.up, -0.42 + b, -0.3); to(L.fore, -1.15 - b, -0.55);
    }
    // he looks at Purr when he is close, and nods as he talks
    const look = near ? clamp(angDiff(P.yaw, Math.atan2(p.x - P.x, p.z - P.z)), -0.9, 0.9) : Math.sin(t * 0.4) * 0.3;
    m.head.rotation.y = damp(m.head.rotation.y, look, 5, dt);
    m.head.rotation.x = Math.sin(t * 1.1) * 0.04 + talk * Math.sin(t * 5.2) * 0.05;
    m.tail.rotation.y = Math.sin(t * 1.3) * 0.3 + Math.sin(ph) * 0.15 * k; m.tail.rotation.x = Math.sin(t * 0.9) * 0.04;
  }
}
