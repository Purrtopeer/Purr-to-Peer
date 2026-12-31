// Cheddarford's cars and residents (v24). Every house owns a car (a sedan, a family van or an electric pickup),
// parked nose-in on its driveway, and a household: one or two adults, with kids in some. Each household keeps its
// own routine. Families with kids all go out together in the morning (school and work) and are home in the
// afternoon; couples and people living alone go out in the morning and come back in the evening, go out over lunch,
// go out for the evening and come back during the night, or both (out in the morning, home at lunch, out again in
// the evening). For an outing the people walk out
// of the front door (it swings open) along the paths and round the car to their own doors, open them and get in;
// the car waits for a gap in the traffic and a clear driveway, backs out and leaves town along the lane by its
// kerb, and comes back later from the other end. Home again, they get out and walk in. Visitors' cars pass through
// on every lane. (v58) Rats run after people on foot, who lock themselves in the house or the car until they are gone.
// Parked cars are solid acid cover, block shots and set off alarm lures when zapped; moving ones
// flatten rats and brake for Purr, for the car ahead and for a car backing out, and the east street gives way at
// the avenues. People on foot step round street lamps, hydrants, mailboxes, bins and Purr. (v51, 21 Dec) The grocer's
// two self-driving vans bring the porch deliveries each morning, a mini robot in the back of each (v58; see deliver).
import { Frustum, Matrix4, Sphere, Vector3, InstancedBufferAttribute, DynamicDrawUsage, BufferGeometry, Float32BufferAttribute } from 'three';
import { carKit, paintMat, glassMat } from './cars.js';
import { People, person, couple } from './people.js';
import { doorLeaf, wreathLeaf } from './houses.js';
import { RAILS } from './scenery.js';
import { glowMat, hdr, fxMat, nearHole, worldMat, T } from './gfx.js';
import { GB } from './geo.js';
import { SHARED } from './models.js';
import { Inst } from './render.js';
import { TUNE, UPPER_Z, LOWER_Z, EAST_X, AVE_HALF, DOC, BOMH, ALVA } from './config.js';
import { dist2, angDiff, clamp, damp, hyp } from './util.js';

const STEELC = [0x74839a, 0x74897a, 0xa0737a, 0x83858b, 0x7e93a2, 0x987f6e]; // (v58) steel front doors, each with a breath of its shutters' colour
const KINDS = ['sedan', 'van', 'pickup'];
const PAINT = [0xf2f4f6, 0xaab2bb, 0x202429, 0x1f3d63, 0x8f1d24, 0x2e4b3b, 0xc4b08f, 0x5b6169, 0x6b1f3a, 0x2f6aa0];
const FAR = 300; // cars leave and enter town this far out along the roads
const NV = 6; // visitors' cars
const NC = 2, GROCER = 0x2f8a4a, CX = 140, DOOR = 0.46; // (v51) the grocer's vans: how many, their green, how far out they turn round, the robot's door behind the middle
export const PORCH = 0.1; // (v51) a porch's deck (and a portico's slab) stands 10 cm proud of the ground
// right-hand traffic: the lane by each row's kerb (rows 0 and 2 drive west, 1 and 3 east), and the visitors' lanes
const LANE = [-36.2, -31.8, 31.8, 36.2];
const VIS = [[FAR, -36.2, -1, 0], [-FAR, -31.8, 1, 0], [FAR, 31.8, -1, 0], [-FAR, 36.2, 1, 0], [84.2, FAR, 0, -1], [79.8, -FAR, 0, 1]];
// routines: trips of [leave in phase, from, to, back in phase, from, to, who]; who: 2 one or both adults, 3 the whole
// household. Families with kids keep the school run; the rest are dealt out among couples and people living alone.
const ROUTINE = {
  school: [['day', 0.02, 0.16, 'day', 0.62, 0.86, 3]],
  morning: [['day', 0.02, 0.2, 'day', 0.74, 0.95, 2]],
  lunch: [['day', 0.34, 0.5, 'day', 0.56, 0.72, 2]],
  evening: [['day', 0.78, 0.94, 'night', 0.12, 0.45, 3]],
  home: [], // (v60) the two inventors never leave the house
  mixed: [['day', 0.04, 0.16, 'day', 0.38, 0.5, 2], ['day', 0.82, 0.96, 'night', 0.1, 0.36, 3]],
};
const PHASES = ['dawn', 'day', 'sunset', 'night'];
const _fr = new Frustum(), _pm = new Matrix4(), _sp = new Sphere(), _m = new Matrix4(), _r = new Matrix4(), _v = new Vector3();
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const pick = (a, r = Math.random()) => a[Math.floor(r * a.length)];
// fixed random numbers from a seed (the first few of a small seed run low, so they are skipped)
const lcg = (k) => { const r = () => ((k = (k * 16807) % 2147483647) / 2147483647); r(); r(); return r; };
const STILL = ['parked', 'board', 'ready', 'unload'];
// (v69) how near Purr's middle comes to what drives; and the snowplough as boxes: across, along (from its middle), half as wide, half as long: truck, blade, wing
const MAN = 0.72, BOT = 0.8; // (v70) how near he comes to the middle of someone on foot, and of a grocer's robot
export const CAR = 0.42;
const PLOUGH = [[0, 0, 1.3, 4.3], [0, 5.05, 1.9, 0.75], [-2.3, 0.9, 1.05, 0.55]];
// The light an open front door throws at night (door frame: x across, z out of the house): on the top step, the step
// below and down the path, brightest by the door, soft at the sides and fading out away from it.
function doorLight() {
  const p = [], c = [], q = (y, z0, z1, a0, a1, k0, k1) => {
    for (const [u0, u1, s0, s1] of [[-1.6, -1, 0, 1], [-1, 1, 1, 1], [1, 1.6, 1, 0]]) {
      const v = [[u0 * a0, z0, s0 * k0], [u1 * a0, z0, s1 * k0], [u1 * a1, z1, s1 * k1], [u0 * a1, z1, s0 * k1]];
      for (const i of [0, 2, 1, 0, 3, 2]) p.push(v[i][0], y, v[i][1]), c.push(v[i][2], v[i][2], v[i][2]);
    }
  };
  q(0.496, 0.02, 0.36, 0.5, 0.52, 1, 0.9); q(0.277, 0.36, 0.7, 0.52, 0.56, 0.85, 0.75); q(0.112, 0.7, 3.4, 0.56, 1.1, 0.7, 0);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setAttribute('color', new Float32BufferAttribute(c, 3));
  return g;
}
const CY = 0.022;
// (v58) The grocer's mini robot: a flat rover on six wheels in the grocer's green and white, two round eyes on a tilted
// face, an aerial with a pennant; the order rides on its back. [body, lights, a wheel]
function robotGeometry() {
  const M = { m: T.metal }, G = { m: T.gloss }, b = new GB();
  b.rbox(0.44, 0.13, 0.62, 0.05, 0xf2f4f5, { y: 0.21, ...G }, 2).rbox(0.45, 0.045, 0.63, 0.02, GROCER, { y: 0.185, ...G }).rbox(0.36, 0.03, 0.4, 0.012, 0x2b3037, { y: 0.285, z: -0.07, ...M })
    .rbox(0.34, 0.17, 0.11, 0.045, 0xf2f4f5, { y: 0.35, z: 0.25, rx: -0.2, ...G }, 2).rbox(0.27, 0.105, 0.02, 0.03, 0x101418, { y: 0.357, z: 0.306, rx: -0.2, ...G }, 2)
    .cyl(0.005, 0.005, 0.42, 0x8a9097, { x: -0.17, y: 0.5, z: -0.24, ...M }, 6).rbox(0.006, 0.07, 0.11, 0.002, GROCER, { x: -0.17, y: 0.67, z: -0.3, ...G });
  for (const s of [-1, 1]) b.rbox(0.03, 0.05, 0.5, 0.012, 0x2b3037, { x: s * 0.225, y: 0.12, ...M });
  const w = new GB().cyl(0.085, 0.085, 0.06, 0x1a1c1f, { rz: Math.PI / 2, m: T.plastic }, 16).cyl(0.045, 0.045, 0.066, 0xc6ccd2, { rz: Math.PI / 2, ...M }, 10);
  for (let k = 0; k < 3; k++) w.box(0.063, 0.02, 0.172, 0x26292d, { rx: k * 1.047, m: T.plastic });
  return [b.build(), new GB().sphere(0.03, 0x3fe0ff, { x: -0.06, y: 0.36, z: 0.318, sz: 0.4 }, 12, 8).sphere(0.03, 0x3fe0ff, { x: 0.06, y: 0.36, z: 0.318, sz: 0.4 }, 12, 8).box(0.3, 0.012, 0.006, 0xff7a18, { y: 0.215, z: -0.312 }).build(), w.build()].map((g) => g.scale(1.2, 1.2, 1.2));
}

export class EVs {
  constructor(G) {
    this.G = G;
    // instanced parts per kind (paint, glass, trim and cabin, head and tail lights), the people, the front doors;
    // op: each car's door openings (front left, front right, rear left, rear right) for the paint and glass shaders
    const R = G.R, glass = glassMat(), n = G.houses.length + NV + NC;
    this.kits = {};
    for (const k of KINDS) {
      const K = carKit(k), op = new InstancedBufferAttribute(new Float32Array(n * 4), 4);
      op.setUsage(DynamicDrawUsage); K.body.setAttribute('aOpen', op); K.glass.setAttribute('aOpen', op);
      this.kits[k] = {
        K, op, body: new Inst(K.body, paintMat(K.well), n, R.surface, { shadow: true, receive: true, colors: true }),
        glass: new Inst(K.glass, glass, n, R.surface),
        trim: new Inst(K.trim, SHARED.near, n, R.surface, { shadow: true, receive: true }),
        head: new Inst(K.head, nearHole(glowMat({ color: hdr(0xffffff, 1) })), n, R.surface, { colors: true }),
        tail: new Inst(K.tail, nearHole(glowMat({ color: hdr(0xffffff, 1) })), n, R.surface, { colors: true }),
        wheel: new Inst(K.wheel, SHARED.near, n * 4, R.surface, { shadow: true, receive: true }),
      };
    }
    // the households, fixed per house
    this.list = G.houses.map((h, i) => {
      const r = lcg((i === DOC ? 9 : i === BOMH ? 15 : i) * 977 + 13), kind = KINDS[(h.row + h.col * 2 + (h.col > 3 ? 1 : 0)) % 3];
      const adults = r() < 0.35 ? 1 : 2, kids = r() < (adults > 1 ? 0.55 : 0.25) ? Math.min(1 + Math.floor(r() * 3), this.kits[kind].K.seats.length - adults) : 0;
      // (v62: the two inventors moved house; they look as they did)
      h.doorA = h.doorT = h.doorOpen = 0; h.doorCol = STEELC[(i * 3 + 1) % 6];
      const duo = i === DOC || i === BOMH || i === ALVA; // (v62: and Mrs. Alvarez with her husband) (v60) Theo Novac and Bom Tuinn, each with his wife; their children are grown up and gone
      return { id: i, home: h, kind, color: pick(PAINT, r()), dir: h.row % 2 ? 1 : -1, laneZ: LANE[h.row], adults: duo ? 2 : adults,
        fam: duo ? couple(r, i === DOC, i === ALVA) : [...Array.from({ length: adults }, () => person(r, 0)), ...Array.from({ length: kids }, () => person(r, 1))],
        x: 0, z: 0, yaw: 0, u: 0, speed: 0, state: 'parked', t: 0, path: null, line: null, flash: 0, honkCd: 0, braking: false,
        riders: [], dA: [0, 0, 0, 0], plan: [], ti: 0, backAt: 0, ut: 0 };
    });
    // routines: families with kids do the school run; the others get, shuffled, about 3 in 10 a morning commute, 2 in 10
    // a lunch errand, a quarter evenings out, and the rest both a commute and an evening out
    const solo = this.list.filter((e) => e.fam.length === e.adults && e.id !== DOC && e.id !== BOMH && e.id !== ALVA), rt = lcg(20261215), m = solo.length;
    const deck = solo.map((_, i) => (i < m * 0.31 ? 'morning' : i < m * 0.5 ? 'lunch' : i < m * 0.75 ? 'evening' : 'mixed'));
    for (let i = m - 1; i > 0; i--) { const j = Math.floor(rt() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    for (const e of this.list) e.routine = e.id === DOC || e.id === BOMH || e.id === ALVA ? 'home' : e.fam.length > e.adults ? 'school' : deck.pop();
    for (let i = 0; i < NV; i++) this.list.push({ id: G.houses.length + i, visitor: true, kind: KINDS[i % 3], color: PAINT[i], x: 0, z: 1e4, yaw: 0, u: 0, speed: 0, state: 'away', awayT: 0, riders: [], dA: [0, 0, 0, 0], flash: 0, honkCd: 0 });
    // (v51) the grocer's vans (the upper and the lower avenue), each with its robot (v58; before, a courier)
    for (let i = 0; i < NC; i++) {
      const f = [0, 0, 0, 0, 1];
      this.list.push({ id: G.houses.length + NV + i, courier: true, ave: i, kind: 'van', color: GROCER, x: 0, z: 1e4, yaw: 0, u: 0, speed: 0, state: 'away', riders: [], dA: [0, 0, 0, 0], flash: 0, honkCd: 0, todo: [], stops: [], P: { f } });
    }
    for (const e of this.list) this.fit(e);
    this.folk = new People(R); this.ppl = this.folk.parts;
    const [bb, bg, bw] = robotGeometry();
    this.bot = [new Inst(bb, SHARED.near, NC, R.surface, { shadow: true, receive: true }), new Inst(bg, nearHole(glowMat({ color: hdr(0xffffff, 1.8) })), NC, R.surface), new Inst(bw, SHARED.near, NC * 6, R.surface, { shadow: true })];
    const leaf = worldMat({ cut: true }); // (v52: a front door goes with its house when that opens round Purr)
    this.doors = new Inst(doorLeaf(), leaf, G.houses.length, R.surface, { colors: true, receive: true });
    this.wreaths = __XMAS__ ? new Inst(wreathLeaf(), leaf, G.houses.length, R.surface, { receive: true }) : null;
    this.lit = new Inst(doorLight(), fxMat({ vertexColors: true, toneMapped: false }), G.houses.length, R.surface, { colors: true });
    this.lit.mesh.renderOrder = 2;
    this.all = [...KINDS.flatMap((k) => ['body', 'glass', 'trim', 'head', 'tail', 'wheel'].map((p) => this.kits[k][p])), ...this.ppl, this.doors, this.lit, ...this.bot];
    if (__XMAS__) this.all.push(this.wreaths);
    // what people on foot step round: street lamps, hydrants, each lot's mailbox and bins ([x, z, radius for them, how near
    // Purr's middle comes (v56: measured, so that no part of him is ever inside one), too tall to leap over])
    const W = G.W;
    this.obst = [...W.lamps.map((l) => [l.x, l.z, 0.32, 0.5, 1]), ...W.hydrants.map((q) => [q.x, q.z, 0.3, 0.58])];
    for (const h of G.houses) {
      const f = h.facing;
      this.obst.push([h.doorstep.x - 1.5 * f, h.aveZ - f * 6.9, 0.32, 0.46]);
      for (const d of [0.6, 1.4]) this.obst.push([h.x + 5.55 * f, h.front + d * f, 0.45, 0.8]);
    }
    this.walkers = [];
    this.reset();
  }
  fit(e) { const K = this.kits[e.kind].K; e.K = K; e.hw = K.hw; e.hl = K.hl; e.seats = K.seats; e.spin = e.steer = 0; }
  // The wheels roll with the ground the car covers (to the eye never faster than about a quarter of a spoke gap a
  // frame, so they never seem to turn backwards), and the front pair steers into the car's turn (from how far it
  // turned for how far it went: the wheelbase over the turning radius). A car that jumps (into town) keeps its wheels.
  roll(e, dt) {
    const ds = (e.x - (e.ox ?? e.x)) * Math.sin(e.yaw) + (e.z - (e.oz ?? e.z)) * Math.cos(e.yaw), dy = angDiff(e.oy ?? e.yaw, e.yaw);
    e.ox = e.x; e.oz = e.z; e.oy = e.yaw;
    if (Math.abs(ds) > 3) return;
    e.spin = (e.spin + clamp(ds / e.K.wr, -0.4, 0.4)) % 6.2832;
    if (Math.abs(ds) > 1e-3) e.steer = damp(e.steer, clamp(Math.atan((e.K.wb * dy) / ds), -0.55, 0.55), 10, dt);
  }
  homeYaw(e) { return e.home.park.z < e.laneZ ? Math.PI : 0; }
  isParked(e) { return STILL.includes(e.state); }

  // (the game restores the street grid before this, so only the parked cars are blocked again)
  reset() {
    this.walkers.length = 0;
    for (const e of this.list) {
      Object.assign(e, { riders: [], line: null, path: null, flash: 0, dA: [0, 0, 0, 0], speed: 0, braking: false, qt: undefined });
      if (e.visitor) { e.state = 'away'; e.awayT = 1 + (e.id % NV) * 4; e.z = 1e4; continue; }
      if (e.courier) { this.home(e); continue; }
      const h = e.home;
      Object.assign(e, { state: 'parked', house: h, x: h.park.x, z: h.park.z, yaw: this.homeYaw(e) });
      h.ev = e; h.doorA = h.doorT = h.doorOpen = 0;
      this.block(e, false);
    }
    this.G.surf.buildNav();
    this.plan();
  }

  // The clock through a day and night (seconds since dawn), and the clock time of a share of a phase.
  now() {
    const s = this.G.st;
    if (!s || !this.G.len) return 0;
    const k = PHASES.indexOf(s.phase);
    if (k < 0) return 1e9; // the finale: everyone heads home, nobody leaves
    let t = s.phaseT;
    for (let i = 0; i < k; i++) t += this.G.len[PHASES[i]];
    return t;
  }
  at(ph, fr) { let t = fr * this.G.len[ph]; for (const p of PHASES) { if (p === ph) break; t += this.G.len[p]; } return t; }
  // Today's outings for each household, its routine with the times shuffled a little; anyone still out comes home.
  plan() {
    if (!this.G.len) return; // (built before the first run: planned when it starts)
    const now = this.now();
    for (const e of this.list) {
      if (!e.home) continue;
      e.plan = ROUTINE[e.routine].map(([gp, g0, g1, bp, b0, b1, who]) => ({ go: this.at(gp, g0 + Math.random() * (g1 - g0)), back: this.at(bp, b0 + Math.random() * (b1 - b0)), who }));
      e.ti = 0;
      while (e.ti < e.plan.length && e.plan[e.ti].go < now - 6) e.ti++;
      if (e.state === 'away') e.backAt = now + 2 + Math.random() * 10;
    }
  }
  morning() { this.plan(); }
  sunset() {}

  // (v51, 21 Dec) The grocer. Each dawn brings the day's orders (game.js spawnDeliveries): milk, eggs or a bag of
  // groceries for some of the houses. The van of each avenue drives down the lane by each of its rows' kerbs that has
  // orders (in from beyond the town's end and out the other side, rows 0 and 2 westward, 1 and 3 eastward) and stops
  // beside each house's front walk, double-parked with its hazard lights blinking. The back door slides open and its robot
  // rolls out with the order on its back, up the walk, sets it down on the porch and rolls back; the door shuts and the
  // van drives on. A round still going at the next dawn is called off.
  deliver(orders) {
    for (const e of this.list) {
      if (!e.courier) continue;
      this.home(e);
      for (const row of e.ave ? [2, 3] : [0, 1]) {
        const d = row % 2 ? 1 : -1, x0 = -d * CX, stops = orders.filter((o) => o.house.row === row).map((o) => ({ o, u: (o.house.doorstep.x + DOOR * d - x0) * d })).sort((a, b) => a.u - b.u);
        if (stops.length) e.todo.push({ L: [x0, LANE[row], d, 0, 2 * CX], stops });
      }
      this.nextPass(e);
    }
  }
  // Off the street: the van, its courier and any order still in their arms.
  home(e) {
    const P = e.P;
    if (P.it) { this.G.freeItem(P.it); P.it = null; }
    if (e.state === 'drop') this.unblock(e);
    Object.assign(e, { state: 'away', line: null, z: 1e4, riders: [], todo: [], stops: [], speed: 0 });
    e.dA.fill(0); P.pts = null;
  }
  // The next row of the round (it waits off the town's end while another car is just there), or home when done.
  nextPass(e) {
    const T = e.todo[0];
    if (!T) { this.home(e); return; }
    const L = T.L;
    if (this.list.some((o) => o !== e && o.line && o.line[2] === L[2] && hyp(o.x - L[0], o.z - L[1]) < 25) || (__XMAS__ && this.G.winter.near(L[0], L[1], 30))) { Object.assign(e, { state: 'wait', wait: 1, line: null, z: 1e4 }); return; }
    e.todo.shift();
    Object.assign(e, { state: 'deliver', stops: T.stops, line: L, u: 0, x: L[0], z: L[1], yaw: Math.atan2(L[2], L[3]), speed: 13 });
    if (!e.riders.length) e.riders = [{ f: e.P.f, seat: 3, sit: 1, mode: 'seat' }];
  }
  // The courier's own states (true: this frame is done); driving between stops is the ordinary driving.
  courier(e, dt) {
    if (e.state === 'wait' && (e.wait -= dt) <= 0) this.nextPass(e);
    if (e.state === 'drop') this.dropping(e, dt);
    return e.state !== 'deliver';
  }
  // Stopped by a house: the courier gets out on the house's side (the van is solid while it stands).
  arrive(e) {
    const G = this.G, D = e.stops.shift(), h = D.o.house, r = e.riders[0];
    Object.assign(e, { state: 'drop', speed: 0, braking: false, D });
    this.block(e);
    r.seat = (h.x - e.x) * Math.cos(e.yaw) - (h.z - e.z) * Math.sin(e.yaw) > 0 ? 2 : 3;
    r.mode = 'out';
  }
  dropping(e, dt) {
    this.doorsTick(e, dt);
    const r = e.riders[0], P = e.P, D = e.D, h = D.o.house, open = e.dA[this.slot(e, r.seat)] > 0.7;
    if (r.mode === 'out' && open && this.wayOut(e, r) && (r.sit = Math.max(0, r.sit - dt / 0.5)) <= 0) {
      // out, with the order in both arms: from the door straight up the front walk to the porch's edge (onto the deck
      // of a house with a porch; the portico's slab is shorter, so short of it)
      r.mode = 'away';
      const s = e.seats[r.seat][0] > 0 ? 1 : -1, c = Math.cos(e.yaw), n = Math.sin(e.yaw), ox = s * (e.hw + 0.42), oz = this.spotZ(e, r.seat);
      P.pts = this.avoid([[e.x + ox * c + oz * n, 0, e.z - ox * n + oz * c], [h.doorstep.x, 0, h.aveZ - h.facing * (AVE_HALF + 0.4)], [h.doorstep.x, h.template === 1 ? 0 : PORCH, h.front + h.facing * 2.1]]);
      Object.assign(P, { k: 0, x: undefined, delay: 0, h: null, ph: 0, v: 1.9, set: -1, back: 0, R: BOT, pc: 0, it: this.G.newDelivery(D.o) });
    }
    if (P.pts) {
      if (P.set >= 0) {
        // the order slides off its back onto the porch
        if ((P.set += dt) > 0.5 && P.it) { this.G.dropDelivery(P.it); P.it = null; }
        if (P.set > 0.95) { P.set = -1; P.back = 1; P.pts.reverse(); P.k = 0; }
      } else if (this.step(P, dt)) {
        if (!P.back) P.set = 0;
        else { P.pts = null; r.mode = 'door'; r.yaw0 = P.yaw; }
      }
    }
    if (r.mode === 'door' && open && (r.sit = Math.min(1, r.sit + dt / 0.6)) >= 1) r.mode = 'seat';
    if (r.mode === 'seat' && e.dA.every((a) => a === 0)) { this.unblock(e); e.state = 'deliver'; }
  }

  // Who goes: who 3 everyone, 2 one or both adults. The first adult drives; another adult takes the front passenger
  // seat, the kids the back.
  crew(e, who) {
    const F = e.fam, A = e.adults, list = who === 3 ? F : F.slice(0, A > 1 && Math.random() < 0.5 ? 2 : 1);
    const free = e.seats.map((_, i) => i);
    return list.map((f, j) => {
      const pref = j === 0 ? [0] : F.indexOf(f) >= A ? [2, 3, 4, 5, 1] : [1, 2, 3, 4, 5], seat = pref.find((i) => free.includes(i));
      free.splice(free.indexOf(seat), 1);
      return { f, seat, sit: 0, mode: 'walk' };
    });
  }
  // A seat's door (slot 0 front left, 1 front right, 2 rear left, 3 rear right), and where along the car its
  // person stands to get in (inside the door opening).
  slot(e, i) { return (i < 2 ? 0 : 2) + (e.seats[i][0] > 0 ? 0 : 1); }
  spotZ(e, i) { const [z0, z1] = e.K.doors[i < 2 ? 0 : 1]; return clamp(e.seats[i][2], z1 + 0.28, z0 - 0.28); }

  // The way between the front door and a seat's car door: from round the corner of the hall inside (out of the wall
  // beside it, as from another room), out of the door, down the stoop and the garden path to the sidewalk, then
  // up the near side of the car, or behind it to the far side; round anything standing in the way. Lot frame: u
  // across the lot, d out from the house front; the car (nose to the house) has its driver's side at smaller u.
  route(e, seat, home) {
    const h = e.home, f = h.facing, pc = (h.park.z - h.front) * f, side = e.seats[seat][0] > 0 ? 1 : -1;
    const us = 3.5 - side * (e.hw + 0.42), ds = pc - this.spotZ(e, seat);
    const P = [[-1.5, 0.45, -1], [-2.6, 0.45, -0.75], [-2.6, 0.45, 0.3], [-2.6, 0, 2.75], [-2.6, 0, 5.1]];
    if (side > 0) P.push([us, 0, 5.1]);
    else { const dr = pc + e.hl + 0.5; P.push([3.5 - e.hw - 0.5, 0, dr], [us, 0, dr]); }
    P.push([us, 0, ds]);
    const w = this.avoid(P.map(([u, y, d]) => [h.x + u * f, y, h.front + d * f]));
    return home ? w.reverse() : w;
  }
  avoid(pts) {
    // corners too near a post move clear of it, then the legs bend round anything they would brush
    for (const p of pts.slice(1, -1)) for (const o of this.obst) {
      const dx = p[0] - o[0], dz = p[2] - o[1], d = hyp(dx, dz), R = o[2] + 0.32;
      if (d < R) { p[0] = o[0] + (d > 1e-3 ? (dx * R) / d : R); p[2] = o[1] + (d > 1e-3 ? (dz * R) / d : 0); }
    }
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) { this.detour(out[out.length - 1], pts[i], out, 0); out.push(pts[i]); }
    return out;
  }
  // If a → b passes too close to an obstacle, go round the first one in two points (and check the new legs too).
  detour(a, b, out, depth) {
    const dx = b[0] - a[0], dz = b[2] - a[2], L2 = dx * dx + dz * dz;
    if (L2 < 1e-4 || depth > 3) return;
    let hit = null, bt = 2;
    for (const o of this.obst) {
      const t = ((o[0] - a[0]) * dx + (o[1] - a[2]) * dz) / L2;
      if (t <= 0 || t >= 1 || t >= bt) continue;
      const px = a[0] + dx * t, pz = a[2] + dz * t, R = o[2] + 0.3;
      if (hyp(o[0] - px, o[1] - pz) < R) { bt = t; hit = [o, px, pz, R]; }
    }
    if (!hit) return;
    const [o, px, pz, R] = hit, L = Math.sqrt(L2), ux = dx / L, uz = dz / L, y = a[1] + (b[1] - a[1]) * bt;
    let nx = px - o[0], nz = pz - o[1];
    const nl = hyp(nx, nz);
    if (nl < 1e-3) { nx = -uz; nz = ux; } else { nx /= nl; nz /= nl; }
    const p1 = [o[0] + nx * R * 1.08 - ux * R, y, o[1] + nz * R * 1.08 - uz * R], p2 = [o[0] + nx * R * 1.08 + ux * R, y, o[1] + nz * R * 1.08 + uz * R];
    this.detour(a, p1, out, depth + 1); out.push(p1, p2); this.detour(p2, b, out, depth + 1);
  }

  // An outing: the people come out of the house and walk to their doors; the car goes once all are in.
  board(e, T) {
    e.state = 'board'; e.ti++; e.backAt = T.back; e.home.doorOpen = 1.6;
    e.riders = this.crew(e, T.who);
    e.riders.forEach((r, i) => this.walkers.push({ e, trip: 1, car: 1, f: r.f, rider: r, pts: this.route(e, r.seat, false), k: 0, delay: 0.7 + i * 0.9, h: e.home, ph: Math.random() * 6 }));
  }
  // (v58) Rats and the people on foot. Rats see them from afar and run after them, but never catch anyone: with a rat within
  // TUNE.folk.scare they run for the front door or the car, whichever is nearer along their way, lock up, and come out (or drive
  // off) once no rat has been within `clear` for `wait` seconds. The rats scratch at what they shut for a moment (rats.js).
  ratNear(x, z, R) {
    const G = this.G;
    return G.silence || G.rats.query(x, z, R, 'surface', this.tq || (this.tq = [])).length > 0 || Object.values(G.royals.bosses).some((b) => !b.dead && b.layer === 'surface' && b.state === 'fight' && dist2(b.x, b.z, x, z) < R * R);
  }
  quiet(o, x, z, dt) {
    const F = TUNE.folk;
    if ((o.qc = (o.qc || 0) - dt) <= 0) { o.qc = 0.25; if (this.ratNear(x, z, F.clear)) o.qt = 0; }
    return (o.qt = (o.qt ?? F.wait) + dt) >= F.wait;
  }
  // someone a rat can go for: on foot, outdoors, and not inside a sounding node's ring
  open(w) { return !!w.e && !w.hid && !w.done && !(w.delay > 0) && w.x !== undefined && !this.G.hum.at(w.x, w.z); }
  prey(x, z) {
    let best = null, bd = TUNE.folk.see ** 2;
    for (const w of this.walkers) { const d = this.open(w) && !(w.nr > 4) ? dist2(w.x, w.z, x, z) : 1e9; if (d < bd) { bd = d; best = w; } }
    return best;
  }
  wary(w, dt) {
    if (w.run || w.delay > 0 || w.x === undefined || (w.sc = (w.sc || 0) - dt) > 0) return;
    w.sc = 0.15;
    if (!this.ratNear(w.x, w.z, TUNE.folk.scare)) return;
    w.run = 1; w.v = TUNE.folk.run;
    const P = w.pts, len = (i, j) => { let s = 0; for (; i < j; i++) s += hyp(P[i + 1][0] - P[i][0], P[i + 1][2] - P[i][2]); return s; }, to = (q) => hyp(q[0] - w.x, q[2] - w.z);
    if (!w.solo && to(P[w.k]) + len(0, w.k) < to(P[w.k + 1]) + len(w.k + 1, P.length - 1)) { w.pts = [[w.x, w.y, w.z], ...P.slice(0, w.k + 1).reverse()]; w.k = 0; w.car = !w.car; }
  }
  // at the end of their way, running or not: into the car, or indoors (and out again later if a trip was on)
  there(w) {
    const e = w.e, h = w.h, r = w.rider, f = h.facing;
    if (w.run) { // shut and locked: this is where the rats scratch
      const s = r && e.seats[r.seat][0] > 0 ? 1 : -1, ox = s * (e.hw + 0.4), oz = r ? this.spotZ(e, r.seat) : 0, c = Math.cos(e.yaw), n = Math.sin(e.yaw);
      w.shut = w.car ? { x: e.x + ox * c + oz * n, z: e.z - ox * n + oz * c, yaw: e.yaw - s * Math.PI / 2 } : { x: h.doorstep.x, z: h.front + f * 1, yaw: f > 0 ? Math.PI : 0 };
      if (w.car) { e.flash = 0.5; this.G.S.evChirp(); } else this.G.S.slam();
      this.G.story.talk('lock', { soon: 1, ttl: 9 });
    }
    if (w.car) {
      Object.assign(r, { mode: 'door', yaw0: w.yaw, sit: 0, fast: w.run }); e.qt = w.run ? 0 : e.qt; e.ut = 0;
      if (!w.trip) { if (!e.riders.includes(r)) e.riders.push(r); e.state = 'unload'; }
      w.done = true;
    } else if (w.trip) { w.hid = 1; w.qt = 0; } else w.done = true;
  }
  // Doors open while someone is getting in or out at them, and close behind.
  doorsTick(e, dt) {
    for (let i = 0; i < 4; i++) {
      const want = e.riders.some((r) => this.slot(e, r.seat) === i && (r.mode === 'door' || r.mode === 'out' || r.mode === 'away' || (r.mode === 'left' && r.clr > 0)));
      e.dA[i] = damp(e.dA[i], want ? 1 : 0, want ? 5 : 6.5, dt);
      if (!want && e.dA[i] < 0.004) e.dA[i] = 0;
    }
  }
  boarding(e, dt) {
    this.doorsTick(e, dt);
    for (const r of e.riders) if (r.mode === 'door' && e.dA[this.slot(e, r.seat)] > 0.7 && (r.sit = Math.min(1, r.sit + dt / (r.fast ? 0.4 : 0.9))) >= 1) r.mode = 'seat';
    if (e.riders.every((r) => r.mode === 'seat') && e.dA.every((a) => a === 0)) e.state = 'ready';
  }
  unloading(e, dt) {
    this.doorsTick(e, dt);
    e.ut += dt;
    const ok = this.quiet(e, e.x, e.z, dt);
    e.riders.forEach((r, i) => {
      if (r.mode === 'door') { if (e.dA[this.slot(e, r.seat)] > 0.7 && (r.sit = Math.min(1, r.sit + dt / 0.4)) >= 1) { r.mode = 'seat'; e.ut = 0; } } // (v58: back into the car, rats about)
      else if (r.mode === 'seat' && ok && e.ut > 0.6 + i * 0.55) r.mode = 'out';
      else if (r.mode === 'out' && e.dA[this.slot(e, r.seat)] > 0.7 && this.wayOut(e, r) && (r.sit = Math.max(0, r.sit - dt / 0.8)) <= 0) {
        r.mode = 'left'; r.clr = 0.8;
        this.walkers.push({ e, rider: r, f: r.f, pts: this.route(e, r.seat, true), k: 0, delay: 0, h: e.home, ph: Math.random() * 6 });
      } else if (r.mode === 'left') r.clr -= dt;
    });
    if (e.riders.every((r) => r.mode === 'left' && r.clr <= 0) && e.dA.every((a) => a === 0)) { e.state = 'parked'; e.riders = []; }
  }
  // (v70, the owner: "solid too") Everyone on foot is solid for Purr. at1: where one stands to get in or out at his seat's door; wayOut: he doesn't get out as long as
  // Purr stands there. afoot: who is about outdoors, and how near Purr's middle comes: [x, z, how near, who]
  at1(e, r) { const s = e.seats[r.seat][0] > 0 ? 1 : -1, c = Math.cos(e.yaw), n = Math.sin(e.yaw), a = s * (e.hw + 0.42), b = this.spotZ(e, r.seat); return [e.x + a * c + b * n, e.z - a * n + b * c]; }
  wayOut(e, r) { const p = this.G.purr, [x, z] = this.at1(e, r); return r.sit < 1 || p.layer !== 'surface' || hyp(p.x - x, p.z - z) > (e.courier ? BOT : MAN); }
  afoot() {
    const L = this.walkers.filter((w) => w.x !== undefined && !w.hid && !w.done).map((w) => [w.x, w.z, MAN, w]), l = this.G.meet.lady;
    if (l) L.push([l.x, l.z, MAN, l]);
    for (const e of this.list) {
      if (e.courier && e.P.pts && e.P.x !== undefined) L.push([e.P.x, e.P.z, BOT, e.P]);
      for (const r of e.riders) if (r.mode === 'out' ? r.sit < 1 : r.mode === 'door' && r.sit < 0.5) L.push([...this.at1(e, r), e.courier ? BOT : MAN, r]);
    }
    return L;
  }
  // room for someone on foot at (x, z): no house, fence, car, railing, post or bin. free: along the way from a person past these points (it may begin in a doorway)
  room(x, z) {
    const G = this.G, g = G.surf.grid;
    return [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]].every(([a, b]) => !G.baseGrid[g.iz(z + b) * g.nx + g.ix(x + a)]) && !this.hit(x, z, 0.3, this.list.filter((e) => hyp(e.x - x, e.z - z) < 6).map((e) => [e, 0, 0, e.hw, e.hl]).concat(RAILS)) && !(G.solid || []).some((q) => hyp(x - q[0], z - q[1]) < q[2] - 0.15);
  }
  free(w, ...Q) {
    let x = w.x, z = w.z, out = false;
    for (const [a, , b] of Q) { const n = Math.ceil(hyp(a - x, b - z) / 0.25); for (let i = 1; i <= n; i++) if (this.room(x + ((a - x) * i) / n, z + ((b - z) * i) / n)) out = true; else if (out) return false; x = a; z = b; }
    return out;
  }
  // Purr or anyone on foot inside a box.
  inBox(x0, z0, x1, z1) {
    const p = this.G.purr, a = (x, z) => x > x0 && x < x1 && z > z0 && z < z1;
    if (p.layer === 'surface' && a(p.x, p.z)) return true;
    return this.walkers.some((w) => w.x !== undefined && a(w.x, w.z));
  }
  // Clear to back out: nobody between the car and the lane, no other car manoeuvring close by, and no car in the
  // lane that would reach the spot within about four seconds.
  clearToBack(e) {
    const x0 = e.home.park.x, lz = e.laneZ, d = e.dir, xa = x0 - d * (4.2 + e.hl), xb = x0 + d * (e.hw + 1.2);
    if (__XMAS__ && this.G.winter.near(x0, lz, 45)) return false; // (a plough coming by; v51: 45 m, was 28)
    if (this.inBox(Math.min(xa, xb), Math.min(e.z, lz) - 1.6, Math.max(xa, xb), Math.max(e.z, lz) + 1.6)) return false;
    for (const o of this.list) {
      if (o === e) continue;
      if (o.path && Math.abs(o.x - x0) < 14 && Math.abs(o.z - lz) < 10) return false;
      if (!o.line || !o.line[2] || Math.abs(o.z - lz) > 1.6) continue;
      const s = (o.x - x0) * d; // along the lane from the driveway (that lane's traffic drives this way)
      if (s - o.hl < e.hw + 1.5 && s + o.hl > -4.4 - e.hl - Math.max(o.speed, 6) * 4.2) return false;
    }
    return true;
  }
  clearToTurn(e) {
    const h = e.home, x0 = h.park.x;
    return !this.inBox(x0 - 2.4, Math.min(h.front, e.laneZ), x0 + 2.4, Math.max(h.front, e.laneZ));
  }
  // Everyone is in and the way is clear: back out of the driveway on a curve into the lane.
  leave(e) {
    const h = e.home, x0 = h.park.x, lz = e.laneZ;
    this.unblock(e);
    h.ev = null; e.house = null;
    e.state = 'out'; e.t = 0;
    e.path = [e.x, e.z, x0, lz, x0 - 3.2 * e.dir, lz, -1, 2.6];
  }
  // Back to town: a house car along its own lane from the far end, a visitor along any through lane.
  enter(e) {
    let L;
    if (e.visitor) L = [...pick(VIS)];
    else { const tx = e.home.park.x - 4.2 * e.dir; L = [-e.dir * FAR, e.laneZ, e.dir, 0, Math.abs(tx + e.dir * FAR)]; }
    if (L.length < 5) L.push(2 * FAR);
    if (this.list.some((o) => o.line && o.line[2] === L[2] && o.line[3] === L[3] && hyp(o.x - L[0], o.z - L[1]) < 30) || (__XMAS__ && this.G.winter.near(L[0], L[1], 30))) { e.awayT = 2; e.backAt += 2; return; }
    if (e.visitor) {
      e.kind = pick(KINDS); e.color = pick(PAINT); this.fit(e);
      e.riders = Array.from({ length: 1 + (Math.random() < 0.4) }, (_, i) => ({ f: person(Math.random, 0), seat: i, sit: 1, mode: 'seat' }));
      e.state = 'visit';
    } else {
      if (!e.riders.length) e.riders = this.crew(e, 2).map((r) => ({ ...r, sit: 1, mode: 'seat' }));
      e.state = 'enter';
    }
    e.line = L; e.u = 0; e.speed = 13; e.x = L[0]; e.z = L[1]; e.yaw = Math.atan2(L[2], L[3]);
  }
  turnIn(e) {
    const h = e.home;
    e.state = 'in'; e.t = 0; e.line = null; e.path = [e.x, e.z, h.park.x, e.laneZ, h.park.x, h.park.z, 1, 2.4];
  }
  // (v69: a grocer's van stands along the lane, not across it: half of it could be walked through, and beside it was a wall one couldn't see)
  block(e, nav = true, v = 1) {
    const q = Math.abs(Math.sin(e.yaw)) > 0.7, a = q ? e.hl + 0.12 : e.hw + 0.05, b = q ? e.hw + 0.05 : e.hl + 0.12;
    this.G.surf.grid.rect(e.x - a, e.z - b, e.x + a, e.z + b, v);
    if (nav) this.G.surf.buildNav();
  }
  unblock(e) {
    this.block(e, false, 0);
    this.G.surf.buildNav();
  }

  update(dt) {
    const G = this.G, p = G.purr, st = G.st, now = this.now();
    const moving = this.list.filter((e) => e.line || e.path), feet = this.feet();
    // (the Christmas edition: the snowplough at work is in the traffic too, as a car would be 4 m behind its middle,
    // for the cars giving way at the avenues)
    if (__XMAS__) for (const t of G.winter.trucks) if (t.on) moving.push({ x: t.x - Math.sin(t.yaw) * 4, z: t.z - Math.cos(t.yaw) * 4, line: t.line, hl: 4, speed: t.speed });
    for (const e of this.list) {
      e.flash = Math.max(0, e.flash - dt);
      e.honkCd -= dt;
      if (e.courier && this.courier(e, dt)) continue;
      switch (e.state) {
        case 'parked': {
          // time for today's next outing (by day; one whose time has run out is dropped)
          const T = e.plan[e.ti];
          if (T && now >= T.go) { if (st.phase !== 'day' || now >= T.back - 5) e.ti++; else if (this.quiet(e, e.home.doorstep.x, e.home.front, dt) && !this.walkers.some((w) => w.e === e)) this.board(e, T); }
          continue;
        }
        case 'board': this.boarding(e, dt); continue;
        case 'ready': if (this.quiet(e, e.x, e.z, dt) && this.clearToBack(e)) this.leave(e); continue;
        case 'unload': this.unloading(e, dt); continue;
        case 'away':
          // a household back on time; visitors come through by day and at dusk
          if (!e.visitor) { if (now >= e.backAt) this.enter(e); }
          else if ((e.awayT -= dt) <= 0) { if (st.phase === 'night' || now > 1e8) e.awayT = 3; else this.enter(e); }
          continue;
      }
      if (e.path) {
        // a manoeuvre on a curve: P0, control, P1, direction (-1 reversing), seconds
        const [x0, z0, cx, cz, x1, z1, dir, T] = e.path, was = [e.x, e.z, e.yaw, e.t];
        e.t = Math.min(1, e.t + dt / T);
        const k = ease(e.t), u = 1 - k;
        e.x = u * u * x0 + 2 * u * k * cx + k * k * x1;
        e.z = u * u * z0 + 2 * u * k * cz + k * k * z1;
        const tx = (cx - x0) * u + (x1 - cx) * k, tz = (cz - z0) * u + (z1 - cz) * k;
        if (tx * tx + tz * tz > 1e-6) e.yaw = Math.atan2(tx * dir, tz * dir);
        e.speed = 2; e.braking = dir < 0;
        if (this.held(e, feet)) { [e.x, e.z, e.yaw, e.t] = was; continue; }
        this.squash(e);
        if (e.t < 1) continue;
        e.path = null;
        if (e.state === 'out') { e.state = 'exit'; e.u = 0; e.line = [e.x, e.z, e.dir, 0, FAR - e.dir * e.x]; }
        else {
          // home: park, and the people get out and walk to the front door
          const h = e.home;
          Object.assign(e, { state: 'unload', x: h.park.x, z: h.park.z, yaw: this.homeYaw(e), speed: 0, braking: false, house: h, ut: 0 });
          h.ev = e;
          this.block(e);
        }
        continue;
      }
      // driving: slow for the turn home, keep a gap to whatever is ahead, stop short of a car backing out into the
      // lane, give way at the avenues (east street), and brake for Purr in front of the car
      const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), L = e.line;
      let target = Math.abs(e.x) > 96 || Math.abs(e.z) > 70 ? 16 : TUNE.ev.speed, brake = false;
      if (e.state === 'enter') target = Math.min(target, 2.5 + Math.max(0, L[4] - e.u) * 0.7);
      for (const o of moving) {
        if (o === e) continue;
        const rx = o.x - e.x, rz = o.z - e.z, fwd = rx * fx + rz * fz;
        if (fwd > 0 && fwd < 12 && Math.abs(rx * fz - rz * fx) < 2.1) { target = Math.min(target, Math.max(0, (fwd - 5.8) * 1.6)); brake = brake || fwd < 10; }
        if (o.state === 'out' && L[2] && Math.abs(o.path[5] - e.z) < 1.6) {
          const fe = (o.path[4] - e.x) * fx;
          if (fe > 0 && fe < 45) { target = Math.min(target, Math.max(0, (fe - o.hl - e.hl - 2) * 1.1)); brake = brake || fe < 24; }
        }
      }
      if (__XMAS__) target = Math.min(target, G.winter.give(e, fx, fz)); // (the snowplough: keep back, and wait while it turns round)
      const S = e.courier && e.stops[0]; // (v51) a grocer's van slows for its next stop
      if (S) { target = Math.min(target, Math.sqrt(Math.max(0, S.u - e.u) * 4)); brake = brake || S.u - e.u < 9; }
      if (L[3]) for (const az of [UPPER_Z, LOWER_Z]) {
        const entry = (az - L[3] * 6.8 - e.z) * L[3] - e.hl;
        if (entry < 0 || entry > 18) continue;
        if (moving.some((o) => o.line && o.line[2] && Math.abs(o.z - az) < 6.5 && (EAST_X - o.x) * o.line[2] > -8 - o.hl && (EAST_X - o.x) * o.line[2] < 8 + o.hl + Math.max(o.speed, 6) * 2.8)) {
          target = Math.min(target, Math.max(0, (entry - 1.2) * 1.4)); brake = true;
        }
      }
      let hard = 4;
      for (const [q, r] of feet) {
        const rx = q.x - e.x, rz = q.z - e.z, fwd = rx * fx + rz * fz;
        if (fwd > 0 && fwd < 7 && Math.abs(rx * fz - rz * fx) < 1.2 + r) { target = 0; brake = true; if (fwd < e.hl + 2) hard = 14; this.honk(e); }
      }
      e.speed = damp(e.speed, target, hard, dt);
      e.braking = brake || target < e.speed - 1;
      const u = e.u, wx = e.x, wz = e.z;
      e.u = Math.min(e.u + e.speed * dt, L[4]);
      e.x = L[0] + L[2] * e.u; e.z = L[1] + L[3] * e.u;
      if (this.held(e, feet)) { e.u = u; e.x = wx; e.z = wz; continue; }
      if (S && e.u > S.u - 0.04) { e.u = S.u; e.x = L[0] + L[2] * e.u; e.z = L[1] + L[3] * e.u; this.arrive(e); continue; }
      if (e.u >= L[4]) {
        if (e.courier) this.nextPass(e);
        else if (e.state === 'enter') { if (this.clearToTurn(e)) this.turnIn(e); else { e.speed = 0; e.braking = true; } }
        else { e.line = null; e.state = 'away'; e.z = 1e4; if (e.visitor) { e.riders = []; e.awayT = 4 + Math.random() * 16; } }
      }
      if (e.speed > 1) this.squash(e);
    }
    for (const e of this.list) this.roll(e, dt);
    this.walk(dt);
    // (v62) the first of the grocer's vans that Purr sees, any day: a scene (meet.js)
    if (!this.G.st.grocer && !this.G.meet.on && (this.gt = (this.gt || 0) - dt) <= 0) { this.gt = 0.2; const e = this.list.find((q) => q.courier && q.line && this.seen(q)); if (e && this.G.meet.van(e)) this.G.st.grocer = 1; }
  }
  seen(e) {
    const G = this.G, p = G.purr, v = _v.set(e.x, 1.2, e.z).project(G.R.camera);
    return p.layer === 'surface' && v.z < 1 && Math.abs(v.x) < 0.85 && v.y > -0.6 && v.y < 0.7 && dist2(e.x, e.z, p.x, p.z) < 700 && G.sight.see(p.x, p.z, e.x, e.z, 'surface', false);
  }

  // People on foot follow their path at walking pace; a front door swings open (in about three quarters of a second,
  // easing in and out) as one comes near it and shuts a second after the last has gone; one who would walk
  // into Purr steps round him. One who reaches the car stands at the door to get in.
  walk(dt) {
    for (const h of this.G.houses) { h.doorOpen -= dt; h.doorT = clamp(h.doorT + (h.doorOpen > 0 ? dt : -dt) * 1.3, 0, 1); h.doorA = 1.45 * h.doorT * h.doorT * (3 - 2 * h.doorT); }
    for (const w of this.walkers) w.nr = 0;
    this.queue = [];
    if (this.walkers.length) for (const r of this.G.rats.list) if (!r.dead && r.goal === 'folk' && r.tgt) r.tgt.nr++;
    for (const w of this.walkers) {
      if (w.hid) { // (v58: indoors till the rats have gone, then off to the car after all)
        if (this.quiet(w, w.h.doorstep.x, w.h.front, dt)) { Object.assign(w, { hid: 0, run: 0, v: 1, x: undefined, k: 0, car: 1, shut: null, pts: this.route(w.e, w.rider.seat, false), delay: 0.4 + Math.random() }); w.h.doorOpen = 2; }
        continue;
      }
      this.wary(w, dt);
      if (this.open(w)) for (const r of this.G.rats.query(w.x, w.z, 0.7, 'surface', this.tq || (this.tq = []))) { const dx = r.x - w.x, dz = r.z - w.z, l = 0.12 * dt * 60 / (hyp(dx, dz) || 1); this.G.surf.move(r, dx * l, dz * l, r.r); } // (rats in the way jump aside)
      if (this.step(w, dt)) this.there(w);
    }
    this.walkers = this.walkers.filter((w) => !w.done);
  }
  // One person on foot one frame along their path (w.v: their pace, 1 a walk); true once at its end. (v70) Never into Purr: round him on the side where there is
  // room (the two points of the way round carry a mark), past a corner on which he stands, along his edge; or they stand and wait until he is out of their way, and
  // so does whoever comes behind them. (w.R: a robot's size; w.go: how far their stride goes, 0 standing)
  step(w, dt) {
    if ((w.delay -= dt) > 0) return false;
    const p = this.G.purr, on = p.layer === 'surface', P = w.pts, R = w.R || MAN;
    if (w.x === undefined) { if (w.e && this.queue.some((v) => dist2(v.x, v.z, P[0][0], P[0][2]) < 0.5)) return false; [w.x, w.y, w.z] = P[0]; } // (one after the other)
    if (on && (w.pc = (w.pc || 0) - dt) <= 0) {
      let j = w.k + 1; while (P[j][3]) j++;
      const [x, , z] = P[j], l = hyp(x - w.x, z - w.z) || 1e-6, ux = (x - w.x) / l, uz = (z - w.z) / l, rx = p.x - w.x, rz = p.z - w.z, ah = rx * ux + rz * uz, lat = rz * ux - rx * uz, s = R + 0.28;
      let N = null;
      if (hyp(x - p.x, z - p.z) < R) { if (P[j + 1] && this.free(w, P[j + 1])) { j++; N = []; } }
      else if (ah > 0 && ah < Math.min(1.5, l + R) && Math.abs(lat) < R + 0.07) N = [1, -1].map((q) => { const g = lat > 0 ? q : -q, a = p.x + g * uz * s, b = p.z - g * ux * s; return [[a, w.y, b, 1], [a + ux * 0.8, w.y, b + uz * 0.8, 1]]; }).find((q) => this.free(w, ...q));
      w.pc = N && N.length ? 0.6 : 0.15;
      P.splice(w.k + 1, j - w.k - 1, ...(N || []));
    }
    const [tx, ty, tz] = P[w.k + 1], dx = tx - w.x, dz = tz - w.z, l = hyp(dx, dz), sp = 1.3 * (w.v || 1) * Math.sqrt(w.f[4]) * dt, m = Math.min(1, sp / (l || 1));
    if (w.h && dist2(w.x, w.z, w.h.doorstep.x, w.h.front) < 5) w.h.doorOpen = 1.1; // (a front door opens for its household; not for a courier)
    let x = w.x + dx * m, z = w.z + dz * m, still = !!w.e && this.queue.some((v) => v.e === w.e && dist2(v.x, v.z, w.x, w.z) < 0.6 && (v.x - w.x) * dx + (v.z - w.z) * dz > 0), slid = false;
    if (on && !still) {
      const a = w.x - p.x, b = w.z - p.z, d = hyp(a, b) || 1e-6, n = hyp(x - p.x, z - p.z);
      if (n < R && n < d) { // along his edge, if that's a way forward
        const t = (a * dz - b * dx) / (d * (l || 1)), c = Math.abs(t) * sp, q = Math.max(R, d), u = w.x - (Math.sign(t) * b * c) / d - p.x, v = w.z + (Math.sign(t) * a * c) / d - p.z, f = q / hyp(u, v);
        x = p.x + u * f; z = p.z + v * f; slid = true; still = Math.abs(t) < 0.3 || !this.free(w, [x, 0, z]);
      }
    }
    w.go = damp(w.go ?? 1, still ? 0 : 1, 10, dt);
    if (still) {
      if (w.e) this.queue.push(w);
      return !!w.R && !w.back && w.k + 2 >= P.length && l < 1.6 && !!++w.k; // (a robot sets the order down from where it is: it slides to its place)
    }
    w.ph += sp * (w.run ? 3.4 : 5.2);
    if (l > sp || slid) { w.y += (ty - w.y) * m; w.yaw = Math.atan2(x - w.x, z - w.z); w.x = x; w.z = z; return false; }
    w.x = tx; w.y = ty; w.z = tz;
    return ++w.k >= P.length - 1;
  }

  // Rats in the road get flattened.
  squash(e) {
    const G = this.G, fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
    G.combat.disp.run(e.x, e.z, fx, fz, e.hl, e.hw); // (v58: and Rat Displacers)
    for (const r of G.rats.query(e.x, e.z, 3.2, 'surface', [])) {
      const rx = r.x - e.x, rz = r.z - e.z;
      if (Math.abs(rx * fx + rz * fz) < e.hl + 0.3 && Math.abs(rx * fz - rz * fx) < e.hw + 0.1) G.rats.kill(r, 'squash');
    }
  }

  // (v69, the owner: "tha cars that are driven on the street let purr walk through") What drives is as solid for Purr and the big rats as what is parked (that is in
  // the street's grid). feet: who is about, and how near a car comes to him. road: the boxes of all that drives near (x, z), [whose, across, along, half as wide, half
  // as long]. hit: is (x, z) nearer than R to one; then the way out of the one it is deepest in, and how far. keep: out of it at once. held: a car that would run
  // into someone stands still. (v71) The porches' railings are among the boxes (over: not for someone in the air above them); across: the way from (x, z) to (a, b)
  // leads over one.
  feet() { const G = this.G; return [[G.purr, CAR - 0.02], ...G.royals.activeBosses().filter((b) => !b.hidden && !(b.act && b.act.step === 'air')).map((b) => [b, 0.6])].filter(([q]) => q.layer === 'surface'); }
  road(x, z, r = 9, over) {
    const L = this.list.filter((e) => (e.line || e.path) && e.state !== 'drop').map((e) => [e, 0, 0, e.hw, e.hl]); if (!over) L.push(...RAILS);
    if (__XMAS__) for (const t of this.G.winter.trucks) if (t.on) for (const b of PLOUGH) L.push([t, ...b]);
    return L.filter(([e]) => hyp(e.x - x, e.z - z) < r);
  }
  across(x, z, a, b) { return RAILS.some(([e, , , l]) => (z - e.z) * (b - e.z) < 0 && Math.abs(x + ((a - x) * (e.z - z)) / (b - z) - e.x) < l); }
  hit(x, z, R, L = this.road(x, z)) {
    let m = 1e-4, out = null;
    for (const [e, a, b, w, l] of L) {
      const c = Math.cos(e.yaw), s = Math.sin(e.yaw), dx = x - e.x, dz = z - e.z, u = dx * c - dz * s - a, v = dx * s + dz * c - b, p = Math.abs(u) - w, q = Math.abs(v) - l;
      if (p > R || q > R) continue;
      const h = p > 0 && q > 0 ? hyp(p, q) : Math.max(p, q), k = p > 0 && q > 0 ? p / h : p > q ? 1 : 0, n = p > 0 && q > 0 ? q / h : 1 - k, d = R - h, i = u < 0 ? -k : k, j = v < 0 ? -n : n;
      if (d > m) { m = d; out = [i * c + j * s, j * c - i * s, d, e]; }
    }
    return out;
  }
  keep(q, R, r) {
    for (let k = 0, o; k < 4 && (o = this.hit(q.x, q.z, R, this.road(q.x, q.z, 9, q.py > 0.7))); k++) this.G.surf.move(q, o[0] * o[2], o[1] * o[2], r);
    if (q === this.G.purr) for (const [x, z, D] of this.afoot()) { const a = q.x - x, b = q.z - z, f = D / (hyp(a, b) || 1e-6) - 1; if (f > 0) this.G.surf.move(q, a * f, b * f, r); }
  }
  honk(e) { if (e.honkCd <= 0) { e.honkCd = 3; this.G.S.honk(); } }
  held(e, feet, boxes = [[e, 0, 0, e.hw, e.hl]]) { if (!feet.some(([q, R]) => hyp(q.x - e.x, q.z - e.z) < 9 && this.hit(q.x, q.z, R, boxes))) return false; e.speed = 0; e.braking = true; this.honk(e); return true; }
  plough(t) { return this.held(t, this.feet(), PLOUGH.map((b) => [t, ...b])); }
  parked() { return this.list.filter((e) => this.isParked(e)); }
  footDist(e, x, z) { return hyp(Math.max(Math.abs(x - e.x) - e.hw, 0), Math.max(Math.abs(z - e.z) - e.hl, 0)); }
  // Pounce / Static Fur striking a parked car: headlight flash, alarm chirp lure, bonus arcs.
  // see: the strike comes from a distance (a Static Fur arc), so a fence or house in between stops it.
  strikeNear(x, z, r, kind, see = false) {
    const hit = [];
    for (const e of this.parked()) if (this.footDist(e, x, z) < r && (!see || this.G.sight.see(x, z, e.x, e.z, 'surface', false))) { this.alarm(e, kind); hit.push(e); }
    return hit;
  }
  alarm(e, kind) {
    const G = this.G;
    if (e.flash > 0.6) return;
    e.flash = 1.4;
    G.S.evChirp();
    G.rats.addLure(e.x, e.z, 'surface', 4, 14, 'ev');
    G.combat.evArcs(e, kind);
  }
  // Parked cars block acid lobs: returns the impact point if the segment crosses one.
  blocksLine(x0, z0, x1, z1) {
    for (const e of this.parked()) {
      if (Math.min(x0, x1) > e.x + e.hw || Math.max(x0, x1) < e.x - e.hw || Math.min(z0, z1) > e.z + e.hl || Math.max(z0, z1) < e.z - e.hl) continue;
      for (let i = 1; i < 12; i++) {
        const t = i / 12, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
        if (Math.abs(x - e.x) < e.hw && Math.abs(z - e.z) < e.hl) return { x, z, e };
      }
    }
    return null;
  }

  // One instance of a person part: at (x, y, z), turned by yaw, the limb swung by rx, scaled by s.
  // A whole person (people.js): walking (phase ph, stride sw) or sitting (sit 0..1: standing to seated).
  body(f, x, y, z, yaw, ph, sw, sit) { this.folk.put(f, x, y, z, yaw, ph, sw, sit); }
  // Someone in or by the car: from standing at the open door (facing the car to get in, away to get out) to sitting
  // in the seat, facing forward.
  rider(e, r, c, s) {
    const [sx, sy, sz] = e.seats[r.seat], side = sx > 0 ? 1 : -1, ox = side * (e.hw + 0.42), oz = this.spotZ(e, r.seat);
    const k = r.sit * r.sit * (3 - 2 * r.sit), lx = ox + (sx - ox) * k, lz = oz + (sz - oz) * k;
    let yaw = e.yaw + (r.mode === 'out' ? 1 : -1) * side * (Math.PI / 2) * (1 - k);
    if (r.mode === 'door' && r.yaw0 !== undefined) yaw = r.yaw0 + angDiff(r.yaw0, yaw) * Math.min(1, e.dA[this.slot(e, r.seat)] * 1.6 + k);
    // (v57: a stride below 0: in a car, leaning back into the seat; at -2 with both hands on the yoke, the driver once the
    // door is shut)
    this.body(r.f, e.x + lx * c + lz * s, (sy + 0.07 - 0.9 * r.f[4]) * k, e.z - lx * s + lz * c, yaw, 0, -k - (r.seat || r.mode !== 'seat' ? 0 : 1 - e.dA[0]), k);
  }

  // (v58) The robot: at (x, y, z), turned by yaw, its wheels rolled by ph, tipped by rx; and rolling out of its van's side door
  // or back in (r.sit 1 inside, 0 on the street).
  bot1(x, y, z, yaw, ph, rx = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw), [B, L, W] = this.bot, put = (I, r, px, py, pz) => { if (I.n < I.max) I.mesh.setMatrixAt(I.n++, _m.makeRotationY(yaw).multiply(_r.makeRotationX(r)).setPosition(px, py, pz)); };
    put(B, -rx, x, y, z); put(L, -rx, x, y, z);
    for (const wx of [-0.306, 0.306]) for (const wz of [-0.264, 0, 0.264]) put(W, ph * 1.9, x + wx * c + wz * s, y + 0.102, z - wx * s + wz * c);
  }
  robot(e, r, c, s) {
    const [sx] = e.seats[r.seat], side = sx > 0 ? 1 : -1, k = 1 - r.sit, ox = side * (0.35 + (e.hw + 0.07) * k), oz = this.spotZ(e, r.seat);
    this.bot1(e.x + ox * c + oz * s, 0.42 * (1 - k * k), e.z - ox * s + oz * c, e.yaw + (side * Math.PI) / 2, 0);
  }

  render() {
    const G = this.G, R = G.R, night = R.winBoost, cam = R.camera;
    cam.updateMatrixWorld();
    _fr.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const vis = (x, z, r) => { _sp.center.set(x, 1, z); _sp.radius = r; return _fr.intersectsSphere(_sp); };
    for (const m of this.all) m.begin();
    // (people: the camera and its pixels per metre at 1 m, for choosing the near or far meshes)
    this.folk.cam = cam; cam.k = R.r.domElement.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
    for (const e of this.list) {
      if (e.state === 'away' || !vis(e.x, e.z, 7)) continue;
      // (cars ride 2 cm up: the tyres sit on the asphalt and the driveway slabs, not in them)
      const K = this.kits[e.kind], c = Math.cos(e.yaw), s = Math.sin(e.yaw), bi = K.body.push(e.x, CY, e.z, e.yaw), W = K.wheel;
      K.body.color(bi, e.color);
      if (bi >= 0) K.op.array.set(e.dA, bi * 4);
      K.glass.push(e.x, CY, e.z, e.yaw); K.trim.push(e.x, CY, e.z, e.yaw);
      // each wheel: turned to the car (the right-hand ones face out the other way, and roll the other way round), the
      // front ones steered, rolled about the axle
      for (const [wx, wz] of e.K.wp) if (W.n < W.max) {
        const f = wx < 0;
        W.mesh.setMatrixAt(W.n++, _m.makeRotationY(e.yaw + (wz > 0 ? e.steer : 0) + (f ? Math.PI : 0)).multiply(_r.makeRotationX(f ? -e.spin : e.spin)).setPosition(e.x + wx * c + wz * s, CY + e.K.wr, e.z - wx * s + wz * c));
      }
      const fl = e.flash > 0 ? (Math.floor(e.flash * 10) % 2 ? 2.2 : 0.3) : 0, off = e.state !== 'ready' && this.isParked(e);
      const hz = e.state === 'drop' && (G.st.time * 1.6) % 1 < 0.5; // (v51: a grocer's van's hazard lights while it stands)
      K.head.color(K.head.push(e.x, CY, e.z, e.yaw), hz ? 0xff9a2a : 0xffffff, clamp((off ? 0.12 : 0.8 + night * 2.2) + fl * 2 + hz * 2.5, 0, 5));
      K.tail.color(K.tail.push(e.x, CY, e.z, e.yaw), hz ? 0xffb050 : 0xffffff, clamp((off ? 0.25 : 0.9 + night * 1.2) + (e.braking ? 2 : 0) + fl + hz * 2.5, 0, 5));
      for (const r of e.riders) if (e.courier) { if (r.mode === 'door' || r.mode === 'out') this.robot(e, r, c, s); } else if (r.mode === 'door' || r.mode === 'seat' || r.mode === 'out') this.rider(e, r, c, s);
    }
    for (const k of KINDS) this.kits[k].op.needsUpdate = true;
    for (const w of this.walkers) if (w.x !== undefined && !w.hid && vis(w.x, w.z, 2)) this.body(w.f, w.x, w.y, w.z, w.yaw || 0, w.ph, (w.run ? 1.55 : 1) * (w.go ?? 1), 0);
    for (const c of G.end.cast) this.folk.put(...c); // (v60) the ending's people
    for (const c of G.meet.cast) if (vis(c[1], c[3], 2)) this.folk.put(...c); // (v62) and those of the first meetings
    // (v58) the robot on its way, the order on its back: at the porch it tips up behind and the order slides off
    for (const e of this.list) {
      const P = e.P;
      if (!P || !P.pts || P.x === undefined) continue;
      const u = P.set >= 0 ? P.set / 0.95 : 0, k = P.set >= 0 ? clamp((P.set - 0.1) / 0.38, 0, 1) : 0, sn = Math.sin(P.yaw), cs = Math.cos(P.yaw);
      if (vis(P.x, P.z, 2)) this.bot1(P.x, P.y, P.z, P.yaw, P.ph, 0.2 * Math.sin(u * Math.PI));
      if (P.it) {
        const M = P.it.mesh, hx = P.x - sn * 0.08, hz2 = P.z - cs * 0.08;
        M.position.set(hx + (P.it.x - hx) * k, (P.y + 0.36) * (1 - k * k) + P.it.y * k * k + 0.25 * Math.sin(k * Math.PI), hz2 + (P.it.z - hz2) * k); M.rotation.y = P.yaw; M.visible = G.st.layer === 'surface';
      }
    }
    if (__XMAS__) G.winter.crew(this);
    for (const h of G.houses) {
      const x = h.x - 3.15 * h.facing, z = h.front;
      if (vis(x, z, 3)) {
        this.doors.color(this.doors.push(x, 0, z, (h.facing > 0 ? 0 : Math.PI) + h.doorA), h.doorCol);
        if (__XMAS__) this.wreaths.push(x, 0, z, (h.facing > 0 ? 0 : Math.PI) + h.doorA);
        if (h.doorA > 0.02 && R.lamps > 0.05) this.lit.color(this.lit.push(h.doorstep.x, 0, z, h.facing > 0 ? 0 : Math.PI), 0xffb26a, h.doorA * R.lamps * 0.4 * (R.pow ? R.pow[h.id] : 1)); // (v51: with the house's power)
      }
    }
    for (const m of this.all) m.end();
  }
}
export { dist2 };
