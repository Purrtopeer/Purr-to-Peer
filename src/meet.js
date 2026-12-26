// (v62, the owner, 25 December) The first meetings are scenes: the game waits, both stand in the picture, the camera goes to whoever
// speaks, a line comes a little slower, and SKIP goes past the rest. Mrs. Alvarez at the edge of the roundabout, as he comes in; the
// first grocer's van he sees; Bom and Theo, each on his porch as soon as Purr has fixed his node by day; every big rat the first time it
// has come up to him; the cats and Peer behind their bars. Two switches in the pause menu leave out the inventors' or the rats' (neither
// scene nor talk then). Without the pause for story the words go by while the game goes on, as ever.
import { ALVA, AVE_HALF } from './config.js';
import { PORCH } from './evs.js';
import { BODY } from './people.js';
import { folk } from './story.js';
import { angDiff, clamp, damp, dist, dist2, hyp } from './util.js';

const { sin, cos, tan, atan, atan2, min, max, abs, PI } = Math, PITCH = 0.13;
const LADY = [-65.5, -0.5], OUT = 15.6, MID = -80; // where Mrs. Alvarez stands; the roundabout: how far from its middle he has left it

export class Meet {
  constructor(G) { this.G = G; this.cast = []; this.f = G.evs.list[ALVA].fam[0]; }
  reset() { this.on = null; this.cast.length = 0; this.lady = { x: LADY[0], z: LADY[1], yaw: -PI / 2 }; }

  // ------------------------------------------------------------ one scene
  // s: o who he meets (x, z, y), h how tall, r how wide, at: where Purr stands (else where he is), beat: seconds before the first line,
  // say(o): its talk, run(dt, t): what moves meanwhile, end(): what follows, clear: no small rats in the picture, lens: how far the
  // camera of the picture of both stands off their line. False: not now (upgrade cards, a scene that still goes on)
  begin(s) {
    const G = this.G, u = G.ui, p = G.purr, o = s.o, C = G.combat, A = G.arsenal;
    if (this.on || G.opening || u.bannerOpen || G.mode !== 'play' || p.hp <= 0 || G.R.cinematic || G.end.war.on || (s.after && u.holds() && u.q.some((m) => m.pause && m.tk !== 'meet'))) return false; // (after: a talk that waits for its turn comes first: the grate lifted with one hand, then the one who did it)
    const say = () => s.say({ now: 1, front: 1, face: 1, tk: 'meet' });
    if (!u.holds()) { say(); if (s.end) s.end(); return true; }
    if (u.cur) { u.q.unshift(u.cur); u.cur = null; } // (what was just being said comes again afterwards)
    this.on = s; this.t = this.said = this.tk = 0; this.line = null; this.go = say;
    for (const L of [C.proj, C.acids, C.beams, C.bolts, C.waves, C.rocks, C.parts, A.shots, A.lobs]) L.length = 0;
    for (const t of C.texts) t.el.remove(); C.texts.length = 0;
    G.freePurr(); G.S.purr(false); G.I.joyEnd(); G.R.shake = 0; u.dip(); u.cinematic(true); u.staticT = 0; u.el.dialogue.classList.add('hidden');
    const [x, z] = s.at || [p.x, p.z]; G.end.place(x, z, atan2(o.x - x, o.z - z)); this.side(); this.view(s.first || 0);
    return true;
  }
  over() {
    const G = this.G, s = this.on, p = G.purr; this.on = null; this.cast.length = 0; G.R.cinematic = null; G.end.lens(); G.ui.cinematic(false); G.ui.dip();
    G.R.follow(p.x, p.z, 0, true); G.I.clearPressed(); p.iframe = max(p.iframe || 0, 1.2); G.story.free = G.time; if (s.end) s.end();
  }
  // every frame, drawn or held (game.js animate)
  step(dt) {
    const G = this.G, s = this.on, u = G.ui, C = G.R.cinematic, mine = (m) => m && m.tk === 'meet';
    this.cast.length = 0; this.wait(dt);
    if (!s) return;
    this.t += dt; if (C) C.yaw += C.turn * dt;
    if (s.run) s.run(dt, this.t);
    if (!this.said && this.t > (s.beat || 1.1)) { this.said = 1; this.go(); return; }
    const c = u.cur;
    if (!mine(c)) { if (this.said && !u.q.some(mine)) this.over(); return; }
    if (c === this.line) return;
    this.line = c; const k = c.who === 'PURR' ? 2 : c.who !== 'MESH' ? 1 : this.k === s.first ? this.k : 2; if (k !== this.k) this.view(k);
  }
  get talks() { const c = this.G.ui.cur; return !!(c && c.tk === 'meet' && c.who !== 'PURR' && c.who !== 'MESH' && this.G.ui.shown < c.text.length); }

  // ------------------------------------------------------------ the camera
  // q: how far round from behind Purr the picture of both is taken, the first way that is free of walls and houses
  side() {
    const G = this.G, s = this.on, o = s.o, p = G.purr, ly = p.layer, see = (x, z, a) => G.sight.see(x, z, a.x, a.z, ly);
    this.a = atan2(p.x - o.x, p.z - o.z);
    for (const q of s.lens || [1.15, -1.15, 0.8, -0.8, 1.5, -1.5, 0.5, -0.5]) {
      this.q = q; const [m] = this.two(), b = this.a + q, x = (p.x + o.x) / 2 + sin(b) * m, z = (p.z + o.z) / 2 + cos(b) * m;
      if (!G.sight.solid(x, z, ly) && see(x, z, p) && see(x, z, o)) return;
    }
    this.q = 0.32;
  }
  // how far away the picture of both has to be taken, and how high it looks
  two() {
    const R = this.G.R, s = this.on, p = this.G.purr, D = dist(p.x, p.z, s.o.x, s.o.z) / 2, up = R.w < R.h, v = tan(((up ? 46 : 34) * PI) / 360), w = v * (R.w / R.h) * 0.86, S = D * abs(sin(this.q)), K = D * cos(this.q), H = (s.o.y || 0) + s.h, T = tan(atan(0.62 * v) - PITCH);
    // (both heads under the upper bar, and of Purr as much as the talk box leaves)
    for (let m = max((S + 0.6) / w + K, (S + (s.r || 0.5)) / w - K); ; m *= 1.06) { const f = cos(PITCH) * m, y = max(H - (f + K) * T, 1.2 - (f - K) * T); if (m > 16 || tan(atan((0.4 - y) / (f - K)) + PITCH) > v * (up ? -0.24 : -0.36)) return [m, y - sin(PITCH) * m]; }
  }
  // k: 0 both, 1 whom he meets, 2 Purr, 3 all of what he sees
  view(k) {
    const s = this.on, o = s.o, p = this.G.purr, a = this.a, g = this.q < 0 ? -1 : 1, y = o.y || 0; this.k = k;
    if (!k) { const [m, h] = this.two(); this.shot((p.x + o.x) / 2, (p.z + o.z) / 2, h, a + this.q, PITCH, m); }
    else if (k === 1) this.near(o.x, o.z, y + s.h * 0.76, a + g * 0.4, s.up ? -0.06 : 0.04, s.h * 0.6);
    else if (k === 2) this.near(p.x, p.z, 0.66, a + PI - g * (s.lim ? 0.28 : 0.5), 0.1, 1.3, s.lim);
    else this.near(o.x, o.z, y + s.h * 0.5, a + g * 0.35, 0.16, s.h * 1.7);
  }
  near(x, z, y, yaw, pitch, h, lim) { // (lim: no further off than that, with a wider lens)
    const R = this.G.R, up = R.w < R.h, k = up ? 0.5 : 0.6, m = min(lim || 99, h / (2 * tan(((up ? 46 : 34) * PI) / 360) * k)), v = h / (2 * m * k); this.shot(x, z, y - v * m * (up ? 0.26 : 0.15), yaw, pitch, m, (atan(v) * 360) / PI);
  }
  shot(x, z, y, yaw, pitch, m, f) { const R = this.G.R; this.G.end.lens(f || (R.w < R.h ? 46 : 34)); R.cinematic = { x, z, y, m, pitch, yaw, turn: this.q < 0 ? 0.012 : -0.012 }; R.follow(0, 0, 0, true); }
  // small rats that stopped in mid-bite, or right before the camera, are left out of the picture (rats.js)
  hide(r) {
    const s = this.on, p = this.G.purr, c = this.G.R.camera.position; if (!s) return false;
    if (s.clear) return dist2(r.x, r.z, p.x, p.z) < 260;
    if (dist2(r.x, r.z, p.x, p.z) < 5) return true;
    return [p, s.o].some((q) => { const dx = q.x - c.x, dz = q.z - c.z, k = clamp(((r.x - c.x) * dx + (r.z - c.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return k < 0.95 && hyp(r.x - c.x - dx * k, r.z - c.z - dz * k) < 0.8; });
  }

  // ------------------------------------------------------------ people
  // someone stands there, joint by joint (people.js BODY, one at a time): the weight goes from foot to foot, the hands go with the words
  stand(f, x, y, z, yaw, dt) {
    const t = this.G.time, k = (this.tk = damp(this.tk || 0, this.talks ? 1 : 0, 5, dt)), [a, b, c, d] = BODY.value, w = sin(t * 0.9) * 0.02, g = sin(t * 2.6), q = sin(t * 1.7 + 1), e = this.G.purr, l = clamp(angDiff(yaw, atan2(e.x - x, e.z - z)), -0.7, 0.7);
    a.set(w - 0.02, 0.035, 0.04, k * sin(t * 4.3) * 0.05 + sin(t * 0.8) * 0.02 + 0.2); b.set(-0.05 - k * (0.28 + 0.16 * q), 0.1 + k * 0.1, -0.22 - k * (0.95 + 0.25 * q), l + sin(t * 0.7) * 0.05);
    c.set(-w - 0.02, -0.035, 0.04, -0.01 - k * 0.02); d.set(-0.04 - k * (0.42 + 0.22 * g), -0.1 - k * 0.12, -0.2 - k * (1.15 + 0.35 * g), 0);
    this.cast.push([f, x, y, z, yaw + w, 901, 0, 0]);
  }
  // Mrs. Alvarez waits outside until he has come (or left the roundabout by another way: then she has gone after him)
  wait(dt) {
    const G = this.G, L = this.lady, p = G.purr;
    if (L && G.st.layer === 'surface' && (G.mode === 'play' || G.mode === 'title')) this.stand(this.f, L.x, 0, L.z, (L.yaw += angDiff(L.yaw, atan2(p.x - L.x, p.z - L.z)) * min(1, dt * 3)), dt);
  }
  update() {
    const G = this.G, L = this.lady, p = G.purr; if (!L || this.on || p.layer !== 'surface') return;
    if (G.isNight()) { this.leave(); return; }
    const free = (x, z) => G.surf.free(x, z, 0.5) && G.sight.see(x, z, p.x, p.z, 'surface');
    let d = dist(p.x, p.z, L.x, L.z); const out = dist(p.x, p.z, MID, 0) > OUT;
    if (d > 6.6 && !out) return;
    let at = null;
    if (d > 6.6) { for (const a of [0, 0.7, -0.7, 1.4, -1.4, 2.4, -2.4, PI]) { const x = p.x + sin(p.yaw + a) * 2.8, z = p.z + cos(p.yaw + a) * 2.8; if (free(x, z)) { Object.assign(L, { x, z, yaw: p.yaw + a + PI }); break; } } d = 2.8; }
    else if (d > 3.6 || d < 2.2) for (const a of [0, 0.4, -0.4, 0.9, -0.9]) { const b = atan2(p.x - L.x, p.z - L.z) + a, x = L.x + sin(b) * 2.8, z = L.z + cos(b) * 2.8; if (free(x, z)) { at = [x, z]; break; } }
    this.begin({ o: L, h: 1.6, r: 0.4, at, clear: 1, lens: [0.75, -0.75, 1.1, -1.1, 0.4, -0.4], say: (o) => G.story.talk('alva', { ...o, by: folk('MRS. ALVAREZ') }), end: () => this.leave() });
  }
  // she walks home: round the roundabout, down the pavement and in at her door
  leave() {
    const G = this.G, L = this.lady, h = G.houses[ALVA], x = h.doorstep.x, z = h.aveZ - h.facing * (AVE_HALF + 0.9), P = [[L.x, 0, L.z]]; this.lady = null;
    const a0 = atan2(L.z, L.x - MID); for (let a = a0 + 0.3; a < 0.95; a += 0.25) if (a > -1.2) P.push([MID + cos(a) * 15.4, 0, sin(a) * 15.4]);
    P.push([-72.2, 0, 14.6], [-72.2, 0, z - 1.6], [-70.6, 0, z], [x, 0, z], [x, 0, h.front + h.facing * 2.7], [x, 0.45, h.front + h.facing * 0.3], [x, 0.45, h.front - 0.8 * h.facing]);
    G.evs.walkers.push({ e: G.evs.list[ALVA], h, f: this.f, pts: G.evs.avoid(P), k: 0, delay: 0.3, ph: 0, v: 1.25, solo: 1 });
  }
  // Bom or Theo (gifts.js): he comes out of his door onto the porch, Purr stands on the path before it. end: from then on he builds
  home(b, end) {
    const G = this.G, h = G.houses[b.id], f = h.facing, x = h.doorstep.x, who = G.evs.list[b.id].fam[0], yaw = f > 0 ? 0 : PI, z1 = h.front + f * 1.4, z0 = h.front - f;
    if (!G.settings.meetFolk) { G.story.told.add(b.hi); end(); return true; }
    return this.begin({ o: { x, z: z1, y: PORCH }, h: 1.68, r: 0.4, at: [x + 0.1 * f, h.front + f * 4.6], clear: 1, beat: 2.1, lim: 2.3, lens: [0.62, -0.62, 0.42, -0.42], say: (o) => G.story.talk(b.hi, o), end: () => { h.doorOpen = 0.6; end(); },
      run: (dt, t) => {
        const k = clamp(t / 1.7, 0, 1), d = -1 + 2.4 * k; h.doorT = 1; h.doorA = 1.45;
        if (k < 1) this.cast.push([who, x, d < 0.3 ? 0.45 : 0.45 + (PORCH - 0.45) * min(1, (d - 0.3) / 0.7), z0 + (z1 - z0) * k, yaw, t * 6.4, 0.8, 0]); else this.stand(who, x, PORCH, z1, yaw, dt);
      } });
  }
  // the first grocer's van in sight (evs.js): it drives on in the picture for a while
  van(e) {
    const G = this.G; return this.begin({ o: e, h: 2.1, r: 2.6, first: 3, clear: 1, beat: 0.8, say: (o) => G.story.talk('milk', o), run: (dt, t) => { const C = G.R.cinematic; if (t < 12) G.evs.update(dt); if (this.k === 3) { C.x = e.x; C.z = e.z; } } });
  }

  // ------------------------------------------------------------ rats, and whoever they keep below
  // One of the big ones has come up to him (royals.js): it rears up before him, and has a clear place to do it
  rat(b, end) {
    const G = this.G, p = G.purr, L = G.royals.L(b), R = G.royals.bodyR(b), ok = (x, z) => L.free(x, z, R) && G.sight.see(p.x, p.z, x, z, b.layer, false), d = dist(p.x, p.z, b.x, b.z);
    let at = d > 4 && d < 6 && ok(b.x, b.z) ? [b.x, b.z] : null;
    for (const r of [5.2, 6.2, 4.2, 7.4]) { let s0 = 1e9; if (at) break; for (let i = 0; i < 24; i++) { const x = p.x + sin(i * 0.2618) * r, z = p.z + cos(i * 0.2618) * r, s = dist2(x, z, b.x, b.z); if (s < s0 && ok(x, z)) { s0 = s; at = [x, z]; } } }
    const o = { x: at ? at[0] : b.x, z: at ? at[1] : b.z, y: 0 }, h = b.m.root.scale.x * (b.kind === 'king' ? 2.5 : 2.3);
    if (!this.begin({ o, h, r: h * 0.45, up: 1, after: 1, beat: 1.4, say: (q) => G.story.run(b.codes.arrive, { ...q, by: b }), end,
      run: (dt) => { b.yaw += angDiff(b.yaw, atan2(p.x - b.x, p.z - b.z)) * min(1, dt * 7); b.u += (1 - b.u) * min(1, dt * 4); } })) return false;
    if (!this.on) return true;
    G.royals.endAct(b); b.hop = null; b.x = o.x; b.z = o.z; b.yaw = atan2(p.x - b.x, p.z - b.z); b.up = true; b.upT = 2.5; G.S.growl(); return true;
  }
  // the cats' cell or Peer's (prison.js): one of them has come up to the bars
  cell(c, id) {
    const G = this.G, P = G.prison, peer = id === 'cell', a = peer ? P.peer : P.cats.find((q) => q.cell === c), [x, z] = P.at(c, peer ? 1.05 : 0.85, 0), out = [2.6, 2.4, 2.2, 2].find((d) => { const q = P.at(c, -d, 0.2); return G.sew.free(q[0], q[1], 0.3) && !G.sew.inCanal(q[0], q[1]); }) || 1.8;
    return this.begin({ o: { x, z, y: 0 }, h: peer ? 1.02 : 0.52, r: 0.4, beat: 1.2, lim: out - 0.45, lens: [0.75, -0.75, 1.1, -1.1, 0.4, -0.4], at: P.at(c, -out, 0.2), say: (o) => G.story.talk(id, o),
      run: (dt) => { Object.assign(a, { x, z, path: null }); if (peer) a.yaw += angDiff(a.yaw, atan2(G.purr.x - x, G.purr.z - z)) * min(1, dt * 5); else { a.mode = 'sit'; a.wait = 2; a.yaw = atan2(G.purr.x - x, G.purr.z - z); } } });
  }
}
