// (v68, the owner, 26 December) Peer's cell before Purr has been there: all five stand at its back wall, their hands held up in locks of red
// force fields, and a Gnawer with a baseball bat hits Toast and Ping. When Purr has asked Peer why he should trust him (X-06) he shoots the Gnawer
// and the five locks through the bars: Peer, Buffer and Firewall are free in there, Toast and Ping sink to the floor. The bars stay shut (prison.js).
import { Mesh, Group } from 'three';
import { GB } from './geo.js';
import { T, worldMat, glowMat, fxMat, hdr } from './gfx.js';
import { makeRat, poseRat, swing, HIT } from './pack.js';
import { angDiff, damp, dist2 } from './util.js';

const { sin, cos, PI, min, max, abs, atan2 } = Math;
export const WALL = -43.5; // the back wall of the cell
// where they are held, by x: Peer, Ping, Buffer, Firewall, Toast; how far their backs are from the wall
export const HELD = [-78.1, -80.95, -81.9, -79.05, -80], OFF = 0.24;

// the lock of one of them: [the metal of it, its fields], around (0, 0, 0) where he stands, the wall behind him at z = -OFF
export function lock(m, lite) {
  const s = m.b.sz, g = new GB(), l = new GB(), f = new GB(), K = 0x39444f, G = 0x8b99a6, M = { m: T.metal }, [lx, ly, lz] = m.lock.map((v) => v * s), w = max(m.b.ww, m.b.hw) * s, W = 0xffffff, H = 0.29 * s;
  // a steel mast on the wall with two arms across, a power box above it on the cable that runs along the wall
  g.rbox(0.13, 1.0, 0.05, 0.012, G, { y: 0.56, z: -OFF + 0.025, ...M }).rbox(0.07, 0.96, 0.02, 0.006, K, { y: 0.56, z: -OFF + 0.054, ...M }).rbox(lx * 2 + 0.05, 0.05, 0.035, 0.009, K, { y: ly, z: -OFF + 0.03, ...M }).rbox((w + 0.075) * 2, 0.05, 0.035, 0.009, K, { y: H, z: -OFF + 0.03, ...M })
    .rbox(0.27, 0.15, 0.075, 0.014, K, { y: 1.14, z: -OFF + 0.038, ...M }).rbox(0.22, 0.1, 0.02, 0.006, G, { y: 1.14, z: -OFF + 0.08, ...M }).rbox(0.16, 0.05, 0.04, 0.01, K, { y: 0.045, z: -OFF + 0.02, ...M });
  for (const q of [-1, 1]) g.tube([[q * 0.1, 1.08, -OFF + 0.05], [q * 0.17, 0.98, -OFF + 0.045], [q * (lx + 0.01), ly + 0.13, -OFF + 0.04], [q * lx, ly + 0.05, -OFF + 0.05]], 0.0085, 0x15181c, { m: T.plastic }, 14, 6);
  l.rbox(0.012, 0.42, 0.006, 0.002, W, { y: 0.86, z: -OFF + 0.066 }).rbox(0.16, 0.012, 0.008, 0.003, W, { y: 1.155, z: -OFF + 0.092 }).rbox(0.1, 0.012, 0.008, 0.003, W, { y: 1.125, z: -OFF + 0.092 });
  for (const q of [-1, 1]) {
    const x = q * lx, o = { x, y: ly, z: lz, rx: PI / 2 + 0.25, rz: -q * 0.32 };
    // an arm out of the wall, the housing round his wrist, two rings of light in it and the field between them
    g.rbox(0.085, 0.13, 0.05, 0.014, G, { x, y: ly, z: -OFF + 0.05, ...M }).cyl(0.017, 0.022, OFF + lz - 0.06, K, { x, y: ly, z: (-OFF + lz) / 2 - 0.02, rx: PI / 2, ...M }, 12).torus(0.053, 0.0115, G, { ...o, ...M }, 8, lite ? 16 : 26).rbox(0.02, 0.05, 0.03, 0.006, K, { x: x + q * 0.058, y: ly - 0.004, z: lz, rz: -q * 0.32, ...M });
    for (const e of [-0.02, 0.02]) l.torus(0.044, 0.0052, W, { ...o, x: x + q * e * 0.32, y: ly + e }, 6, lite ? 18 : 30);
    f.cyl(0.043, 0.043, 0.1, W, { x, y: ly, z: lz, rz: -q * 0.32, rx: 0.25 }, 20, true).cyl(0.036, 0.036, 0.0015, 0x999999, { x: x + q * 0.012, y: ly + 0.035, z: lz, rz: -q * 0.32, rx: 0.25 }, 20);
    // the post beside his hips, from which the wide field round his waist comes
    g.rbox(0.045, 0.16, 0.07, 0.012, G, { x: q * (w + 0.075), y: H, z: -OFF + 0.06, ...M }).rbox(0.03, 0.12, 0.05, 0.01, K, { x: q * (w + 0.075), y: H, z: -OFF + 0.115, ...M });
    l.rbox(0.012, 0.09, 0.012, 0.003, W, { x: q * (w + 0.075), y: H, z: -OFF + 0.142 });
  }
  // the field round his waist: seven thin lines and a sheet of light, from post to post
  const a0 = 1.95, N = 26, r = w + 0.075, at = (i) => { const a = -a0 + (2 * a0 * i) / N; return [sin(a) * r, cos(a) * r * 0.92 + 0.01]; };
  for (let i = 0; i < N; i++) { const [x, z] = at(i), [x1, z1] = at(i + 1), n = Math.hypot(x1 - x, z1 - z), o = { x: (x + x1) / 2, z: (z + z1) / 2, ry: -atan2(z1 - z, x1 - x) }; for (let k = -1; k <= 1; k++) l.box(n * 1.06, 0.0045, 0.0045, W, { ...o, y: H + k * 0.042 }); f.box(n, 0.084, 0.001, 0x8a8a8a, { ...o, y: H }); }
  return [g, l, f];
}

export class Racks {
  constructor(P) {
    const G = (this.G = P.G), par = G.R.sewer, lite = G.R.small; this.P = P; this.all = [P.peer, ...P.rats];
    this.lit = glowMat({ color: hdr(0xff2a16, 3) }); this.field = fxMat({ side: 2, vertexColors: true, color: 0xff3018 });
    const metal = new GB();
    this.locks = this.all.map((a, i) => { const [g, l, f] = lock(a.m, lite), x = HELD[i], z = WALL + OFF, o = new Group(); metal.merge(g, x, z); o.position.set(x, 0, z); o.add(new Mesh(l.build(), this.lit), new Mesh(f.build(), this.field)); par.add(o); return o; });
    const x0 = min(...HELD) - 0.3, x1 = max(...HELD) + 0.42; metal.cyl(0.022, 0.022, x1 - x0, 0x2a3138, { x: (x0 + x1) / 2, y: 1.19, z: WALL + 0.03, rz: PI / 2, m: T.metal }, 10).cyl(0.022, 0.022, 1.7, 0x2a3138, { x: x1 - 0.02, y: 2.03, z: WALL + 0.03, m: T.metal }, 10).sphere(0.03, 0x2a3138, { x: x1 - 0.02, y: 1.19, z: WALL + 0.03, m: T.metal }, 10, 8);
    const m = (this.metal = new Mesh(metal.build(), worldMat({ char: 1 }))); m.castShadow = m.receiveShadow = !lite; par.add(m);
    this.thug = makeRat(5, lite); par.add(this.thug.root);
  }
  // a new run: everybody at the wall, the Gnawer at work
  reset() {
    this.on = true; this.left = 5; this.stop = 0; const T = this.thug, z = WALL + OFF;
    this.b = { x: (HELD[1] + HELD[4]) / 2, z: WALL + 1.06, yaw: PI, t: 1.35, n: 0, wait: 0.6, dead: 0, mv: 0, ph: 0, side: 1 };
    if (T.bat.parent !== T.rig) T.rig.add(T.bat); T.bat.scale.setScalar(1);
    this.all.forEach((a, i) => { Object.assign(a, { x: HELD[i], z, yaw: 0, held: 1, heldT: 1, sit: 0, sitT: 0, jerk: 0 }); this.locks[i].visible = true; });
  }
  // the Gnawer takes a swing at one, then the other (one hears it from 20 m on, softly); stop: he has heard Purr and looks at him
  update(dt) {
    const G = this.G, b = this.b, T = this.thug, t = G.time, p = G.purr; T.root.visible = !!T.ready && !b.dead;
    const k = 0.75 + 0.25 * sin(t * 23) * sin(t * 7.3); this.field.opacity = 0.2 * k + 0.06; this.lit.color.copy(hdr(0xff2a16, 2.6 + 0.8 * k));
    this.metal.visible = true;
    if (b.dead) return;
    const v = this.all[b.n % 2 ? 1 : 4], loud = min(1, 1.45 - Math.sqrt(dist2(p.x, p.z, b.x, b.z)) / 14); let yaw = atan2(v.x - b.x, v.z - b.z);
    if (this.stop) yaw = atan2(p.x - b.x, p.z - b.z);
    const e = angDiff(b.yaw, yaw), mv = abs(e) > 0.25 ? 1 : 0; b.yaw += e * min(1, dt * 5); b.mv = damp(b.mv, mv * 0.45, 8, dt); b.ph += dt * 9 * b.mv;
    if (b.t < 1.35) {
      const was = b.t; b.t += dt;
      if (was < 0.4 && b.t >= 0.4 && loud > 0.7) G.S.whoosh();
      if (was < HIT && b.t >= HIT) { v.jerk = 1; v.side = b.n % 2 ? 1 : -1; if (loud > 0) { G.S.one('bonk', 0.12, loud); G.S.one('squeak', 0.06, loud); G.combat.burst(v.x, 0.42, v.z + 0.1, 0xffd9a0, 4, 'sewer', 1.3); } }
      if (b.t >= 1.35) { b.n++; b.wait = 0.55; }
    } else if (!this.stop && (b.wait -= dt) <= 0 && !mv) b.t = 0;
    T.root.position.set(b.x, 0, b.z); T.root.rotation.y = b.yaw;
    poseRat(T, { mv: b.mv, ph: b.ph, bat: swing(b.t), look: this.stop ? 0 : 0.1 }, t);
  }
  // Purr's shot at the Gnawer: he bursts like any of them, and his bat falls
  kill(quiet) {
    const G = this.G, b = this.b, C = G.combat; if (b.dead) return; b.dead = 1; this.thug.root.visible = false; if (!G.royals.finale) G.addPoints(100); // (v79, the owner)
    if (!quiet) { G.S.squeak(); G.S.hit(); C.burst(b.x, 0.35, b.z, 0x4a4440, 4, 'sewer', 1.2); C.burst(b.x, 0.4, b.z, 0x8a5a34, 16, 'sewer', 3.4); C.burst(b.x, 0.45, b.z, 0x9fe8ff, 10, 'sewer', 2.8); C.glow(b.x, 0.45, b.z, 0x9fe8ff, 1.1, 'sewer'); }
    // the bat stays where it falls
    const m = this.thug.bat; this.G.R.sewer.add(m); m.scale.setScalar(this.thug.b.sz); m.position.set(b.x - 0.3, 0.032, b.z + 0.42); m.rotation.set(PI / 2, 0, 1.15); m.visible = true;
  }
  // one lock goes: its fields burst
  open(i, quiet) {
    const G = this.G, a = this.all[i], o = this.locks[i], C = G.combat; if (!o.visible) return; o.visible = false; this.left--; a.heldT = 0; if (a.hurt) a.sitT = 1; if (!this.left) this.on = false;
    if (quiet) return; const [lx, ly] = a.m.lock.map((v) => v * a.m.b.sz);
    G.S.crack(); if (i === 0) G.S.zap(); for (const q of [-1, 1]) { C.burst(a.x + q * lx, ly, a.z, 0xff4a24, 7, 'sewer', 2.4); C.glow(a.x + q * lx, ly, a.z, 0xff5a30, 0.7, 'sewer'); }
  }
  // all of it at once (the scene was tapped through, skipped or switched off, or the last fight is over already)
  free(quiet) {
    this.kill(quiet); for (let i = 0; i < 5; i++) this.open(i, quiet);
  }
}
