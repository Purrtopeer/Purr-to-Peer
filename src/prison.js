// (v45) The Royals' prison. Four of the barred dead ends at the corners of the sewers are cells: Cheddarford's house
// cats in two, field mice in one, Peer and the other good rats (v51) in the fourth. Purr sees them through the bars on
// his trips below, and they speak to him. When every Royal is dead they are freed: ending.js. A new run puts everyone back.
// (v68) The good rats are held at the wall of theirs until Purr has been there (cell.js, the scene in meet.js); from then on Ping and Toast sit
// there hurt, Buffer and Firewall stand by them, and Peer is at the bars.
import { Mesh, BufferGeometry, Matrix4, Quaternion, Euler, Vector3 } from 'three';
import { SEWER_GATES } from './world.js';
import { gateGeometry, SHARED, catPack, prisonersFirst, mouseMeshes, mouseMaterial, mouseEyeMaterial, glowMat } from './models.js';
import { makeRat, poseRat } from './pack.js';
import { Racks, WALL } from './cell.js';
import { coatLayers } from './rig.js';
import { GRAT, TRIO } from './story.js';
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
      else if (c.who === 'peer') { this.peer = { cell: c, m: makeRat(0, G.R.small) }; par.add(this.peer.m.root); }
      else for (let i = 0; i < c.who; i++) this.mice.push({ cell: c, tint: MOUSE_TINT[i % 10] });
    }
    const none = new BufferGeometry();
    this.mouseBody = new Inst(none, mouseMaterial(), 10, par, { shadow: true, colors: true });
    this.mouseEyes = new Inst(none, mouseEyeMaterial(), 10, par);
    mouseMeshes(this.mouseBody, this.mouseEyes);
    // the good rats: Ping, Buffer, Firewall and Toast (pack.js); hurt: the leg he spares; two and two belong together, the one next to the other's shoulder
    this.rats = [1, 2, 3, 4].map((k, i) => { const m = makeRat(k, G.R.small); par.add(m.root); return { cell: this.peer.cell, m, i, hurt: [-1, 0, 0, 1][i] }; });
    this.all = [this.peer, ...this.rats]; const [ping, buf, fire, toast] = this.rats; this.pairs = [[ping, buf, 1], [toast, fire, -1]]; this.racks = new Racks(this);
    this.reset();
  }

  // a new run: bars down, everyone back in a cell, nothing said yet
  reset() {
    this.met = this.catSeen = false;
    for (const c of this.cells) c.bars.position.y = 0;
    const spot = (a, c) => { const [x, z] = this.at(c, rand(1, 5.4), rand(-2.2, 2.2)); a.x = x; a.z = z; a.tx = x; a.tz = z; a.wait = rand(0, 3); a.yaw = rand(-3, 3); a.gone = a.stay = false; a.path = null; };
    for (const a of this.cats) { spot(a, a.cell); Object.assign(a, { ph: 0, amp: 0, sit: 0, lie: 0, mode: 'stand', hy: 0, hp: 0, hyT: 0, hpT: 0, look: rand(0, 3), tail: 0.5, tph: rand(0, 6) }); }
    for (const a of this.mice) { spot(a, a.cell); a.rear = 0; a.up = 0; }
    for (const a of this.all) { this.stand(a); a.gone = false; } this.racks.reset();
  }
  // Peer or a good rat as he is below: empty hands, on the floor of the sewers
  stand(a) { Object.assign(a, { ph: 0, mv: 0, wave: 0, talk: 0, free: false, stay: false, armed: 0, gun: 0, y: 0, pace: 0, face: null, path: null, wait: 0, held: 0, heldT: 0, sit: 0, sitT: 0, jerk: 0, side: 1, bend: 0, bendT: 0, on: null, helps: null, help: null, lean: 0, look: 0, st: 0.06 }); this.G.R.sewer.add(a.m.root); }
  // (v68) Out of the locks: Peer comes to the bars, Buffer and Firewall go to the two on the floor. now: they are there already
  release(now) {
    const c = this.peer.cell, [ping, buf, fire, toast] = this.rats, go = (a, x, z, pace, face) => { a.free = true; a.stay = true; a.face = face; a.pace = pace; if (now) Object.assign(a, { x, z, path: null }); else { a.path = [[x, z]]; [a.tx, a.tz] = a.path[0]; } };
    this.racks.free(now); if (now) for (const a of this.all) { a.held = 0; a.sit = a.sitT; }
    go(this.peer, ...this.at(c, 1.45, -0.4), 1.7, null); go(buf, ping.x - 0.52, WALL + 0.62, 0.7, ping); go(fire, toast.x + 0.55, WALL + 0.62, 0.7, toast);
  }

  // walk a towards (tx, tz) at speed v; true on arrival
  step(a, v, dt) {
    const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
    if (d < 0.08) return true;
    const k = Math.min(1, (v * dt) / d);
    a.x += dx * k; a.z += dz * k;
    a.yaw += angDiff(a.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 7);
    return false;
  }
  // a mouse in its cell: wander, stop, wander; once free: follow the way out, then leave
  roam(a, v, dt, near, rest) {
    if (a.gone) return false;
    if (a.path) {
      if (a.wait > 0) { a.wait -= dt; return false; }
      if (this.step(a, v * 2, dt)) { a.path.shift(); if (!a.path.length) { a.gone = true; return false; } [a.tx, a.tz] = a.path[0]; }
      return true;
    }
    if (a.wait > 0) { a.wait -= dt; return false; }
    if (this.step(a, v, dt)) { a.wait = rand(rest[0], rest[1]); [a.tx, a.tz] = this.at(a.cell, rand(0.8, near), rand(-2.3, 2.3)); }
    return true;
  }

  update(dt) {
    const G = this.G, p = G.purr, sewer = G.st.layer === 'sewer';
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
  // Peer and the good rats: at the wall in their locks, on their way, leaning on a friend, or where they stand (looking at Purr, or at who speaks)
  folk(dt) {
    const G = this.G, t = G.time, lay = [4, 7, 10][G.R.small ? 0 : G.R.cinematic ? 2 : G.R.q], R = this.racks, below = G.st.layer === 'sewer';
    if (this.met && R.on && !G.meet.on) this.release(); // (its scene was skipped or left out)
    if (below) R.update(dt);
    for (const a of this.all) { const m = a.m; m.root.visible = !!m.ready && !a.gone; if (!a.on) this.move(a, dt); }
    for (const a of this.all) if (a.on) this.move(a, dt);
    for (const a of this.all) if (!a.gone) { poseRat(a.m, this.how(a, dt, t), t); a.m.root.position.set(a.x, a.y, a.z); a.m.root.rotation.y = a.yaw; if (a.m.ready) coatLayers(a.m, lay, G.R.camera.position.distanceTo(a.m.root.position)); }
  }
  move(a, dt) {
    let mv = 0; const p = a.face || this.G.purr, b = a.on, to = (x, z, v) => { a.yaw += angDiff(a.yaw, Math.atan2(x - a.x, z - a.z)) * Math.min(1, dt * v); };
    a.held = damp(a.held, a.heldT, 9, dt); a.sit = damp(a.sit, a.sitT, 5, dt); a.bend = damp(a.bend, a.bendT, 6, dt); a.jerk = damp(a.jerk, 0, 5, dt);
    if (b) { // right beside his friend, step by step with him; a.lean: how far he has come there
      if (b.gone) { a.gone = true; return; }
      const s = a.at, D = this.near(a, b), k = a.lean = Math.min(1, a.lean + dt / 0.9), q = k * k * (3 - 2 * k), x = b.x + Math.cos(b.yaw) * s * D, z = b.z - Math.sin(b.yaw) * s * D;
      a.x = a.lx + (x - a.lx) * q; a.z = a.lz + (z - a.lz) * q;
      a.yaw += angDiff(a.yaw, b.yaw) * Math.min(1, dt * 12); a.y = b.y; a.mv = b.mv; a.ph = b.ph; a.st = b.st; return;
    }
    const x0 = a.x, z0 = a.z;
    if (a.path) {
      if (a.wait > 0) a.wait -= dt;
      else if (this.step(a, a.pace || 0.8, dt)) { a.path.shift(); if (a.path.length) { [a.tx, a.tz] = a.path[0]; mv = 1; } else { a.path = null; if (a.stay) a.free = true; else if (a !== this.peer) a.gone = true; } }
      else mv = 1;
    }
    if (!mv && a.free && !a.sitT && a.held < 0.1) to(p.x, p.z, 4);
    // his steps are as long as he is fast, and as many as the way needs: his feet don't slide
    const d = mv ? Math.hypot(a.x - x0, a.z - z0) : 0, v = dt > 0 ? d / dt : 0; a.mv = damp(a.mv, mv, 9, dt); if (mv) a.st = damp(a.st, 0.05 + 0.034 * Math.min(1, v / 0.7) + 0.034 * clamp((v - 1) / 2, 0, 1), 12, dt); a.ph += (Math.min(d, dt * 2.6) * 1.57) / (a.st * a.m.b.sz) + dt * 3 * a.mv * (1 - mv);
  }
  // how far apart two of them stand who hold on to each other
  near(a, b) { const w = (q) => q.m.b.sx * q.m.b.sz; return w(a) + w(b) + 0.035; }
  // what poseRat has to know about him
  how(a, dt, t) {
    const G = this.G, c = G.ui.cur, p = a.face || G.purr, m = a.m, S = m.b.sz, still = a.mv < 0.3, near = dist2(p.x, p.z, a.x, a.z) < 81, said = c && G.ui.shown < c.text.length && (a === this.peer ? c.who === 'PEER' || c.who === TRIO.n : a.i === 2 ? c.who === GRAT().n : a.i === 3 && c.who === TRIO.n);
    a.talk = damp(a.talk, said ? 1 : 0, 5, dt); a.armed = damp(a.armed, a.gun ? 1 : 0, 6, dt);
    a.wave = damp(a.wave, near && still && !a.face && !a.hurt && a.free && !a.gun && !a.helps && a.talk < 0.3 && !G.R.cinematic && Math.sin(t * 0.5 + 1 + (a.i ?? 0) * 1.9) > 0.6 ? 1 : 0, 4, dt);
    const e = clamp(angDiff(a.yaw, Math.atan2(p.x - a.x, p.z - a.z)), -0.9, 0.9), L = near && a.held < 0.5 && a.sit < 0.5 ? e : a.sit > 0.5 ? e * 0.4 : a === this.peer ? e * 0.8 : Math.sin(t * 0.4 + S * 9) * 0.25; a.look = damp(a.look, a.on ? (a.at > 0 ? Math.max(-0.1, L) : Math.min(0.1, L)) : still || a.free ? L : 0, 5, dt); // (his nose not in his friend's face)
    const hug = a.helps && a.helps.on === a, o = { mv: a.mv, ph: a.ph, st: a.st, talk: a.talk, wave: a.wave, look: a.look, gun: hug ? 0 : a.armed, held: a.held, sit: a.sit, hurt: a.hurt, bend: a.bend, jerk: a.jerk, side: a.side };
    if (a.on) { // his arm over his friend's shoulders, his weight on him
      const b = a.on, s = a.at, k = a.lean, D = this.near(a, b); o.lean = s * 0.15 * k; o.arm = { i: s > 0 ? 1 : 0, x: (-s * (D + 0.05)) / S, y: ((0.448 + b.m.b.up) * b.m.b.sz + b.y - a.y) / S - 0.05 * b.bend, z: -0.05, k };
    } else if (hug) { const b = a.helps, s = b.at, D = this.near(b, a); o.lean = -s * 0.03; o.hug = { i: s > 0 ? 0 : 1, x: (s * (D + 0.02)) / S, y: 0.3, z: -0.085, k: b.lean }; }
    if (a.help) { const b = a.help, dx = b.x - a.x, dz = b.z - a.z, si = Math.sin(a.yaw), co = Math.cos(a.yaw); o.help = { x: (dx * co - dz * si) / S, y: b.hy ?? 0.27, z: (dx * si + dz * co) / S - 0.05, k: b.hk ?? Math.min(1, a.bend * 2) }; }
    return o;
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
}
