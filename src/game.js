// Core game: phases, Purr, relays + signal mesh, houses, pickups, deliveries, layer swaps, progression.
import { Mesh, Float32BufferAttribute } from 'three';
import { PAL, TUNE, WEAPONS, CORE_UPGRADES, RAT_TYPES, CAMS, VAN, TOUCH, DIFF, RANKS } from './config.js';
import { clamp, damp, dist, dist2, rand, randi, pick, angDiff, segDist, hyp } from './util.js';
import { setAnimTime, emissivePulse } from './anim.js';
import { coatLayers } from './rig.js';
import { buildSurface, buildSewer, buildSewerMeshes, isRoad, SEWER_PILLARS } from './world.js';
import { buildScenery, SOLID } from './scenery.js';
import { Rain, Snow } from './weather.js';
import { winterWind, carols } from './audio.js';
import { Water } from './water.js';
import { makePurr, posePurr, FURSH, headsetGeo, keyHalfGeo, makeNode, nodeSpotGeometry, NODE_FACE, makeVan, kitGeometry, shardGeometry, waveRing, glowMat, catnipGeometry, deliveryGeometry, fishCheeseGeometry, snackGeometry, SHARED, unitDisc, fxMat } from './models.js';
import { markTexture, charMat, hdr, U as GU } from './gfx.js';
import { bare } from './geo.js';
import { Inst } from './render.js';

import { Rats } from './rats.js';
import { EVs, PORCH, CAR } from './evs.js';
import { Meet } from './meet.js';
import { Combat } from './combat.js';
import { Royals } from './royals.js';
import { Prison } from './prison.js';
import { Ending } from './ending.js';
import { Upgrades } from './upgrades.js';
import { Nests } from './nests.js';
import { Hum } from './hum.js';
import { Gifts } from './gifts.js';
import { Tower } from './tower.js';
import { Sight } from './sight.js';
import { Winter } from './winter.js';
import { Story, folk } from './story.js';
import { Arsenal } from './arsenal.js';
import { Gates } from './gates.js';

const DELIVERY_KINDS = ['milk', 'eggs', 'groceries'];
const START = [-76, -1.5]; // where a run begins, and a day once more: at the roundabout
const NOMAT = 'Out of material: free node cubes at your van, or scrap from rats';
const HOMES = [[10, 'home10'], [20, 'home20'], [28, 'home28']]; // (v58) the talks when so many homes are back
const DAY_LINES = [
  "Thanks, kitty! Finally we've got enough power to charge the EV and a proper signal to work with.", "Pooweeer oon! You're the best cat! I'm going to put out some fish and cheese for you. Make sure you get it before the rats.", 'My smart fridge says hi. Thank you, Purr!',
  'Finally I can do stuff and check on Grandma! Fish is on the porch!', 'Signal at 100%. Leaving you some cheese, tiger.', "The doorbell cam caught rats. Not anymore! Where's that cat they sent us?",
  'Our home system says you fixed our node. Treat on the porch!', 'Homework uploaded! Thanks, Purr.',
];
// (v60: Purr answers three of the four; each morning brings another one)
const THANKS = [['Got my milk. Thanks for guarding the porch!', 'J-160'], ['Groceries are still here, I forgot to get them in! Thanks for protecting the hood!', 'J-161'], ['Intact. Impressive, cat.', 'J-162 @R-52'], ['Finally, our delivery is safe and sound. Thanks, Purr!']];

// does the segment a -> b cross the box [x0, y0, z0, x1, y1, z1]? (slab test)
const HOLE_Y = [0.15, 0.6, 1.05], SA = [0, 0, 0], SD = [0, 0, 0];
function segBox(ax, ay, az, bx, by, bz, B) {
  let t0 = 0, t1 = 1;
  const A = SA, D = SD;
  A[0] = ax; A[1] = ay; A[2] = az; D[0] = bx - ax; D[1] = by - ay; D[2] = bz - az;
  for (let i = 0; i < 3; i++) {
    const lo = B[i], hi = B[i + 3];
    if (Math.abs(D[i]) < 1e-9) { if (A[i] < lo || A[i] > hi) return false; continue; }
    let u = (lo - A[i]) / D[i], v = (hi - A[i]) / D[i];
    if (u > v) { const s = u; u = v; v = s; }
    if (u > t0) t0 = u;
    if (v < t1) t1 = v;
    if (t0 > t1) return false;
  }
  return true;
}

export class Game {
  constructor(R, I, S, ui) {
    this.R = R; this.I = I; this.S = S; this.ui = ui;
    // show: HUD parts on/off (Pause Hub > HUD); hudHidden: the eye button's clear view; camLock: no camera turning (on by default on phones)
    this.settings = { show: { top: true, stats: true, radar: true, talk: true, toasts: true, edges: true, boss: true, items: true, buttons: true, keys: true }, hudHidden: false, camLock: TOUCH, diff: 'rookie', gfx: 'auto', alarms: true, btnScale: 1, bombMode: 'throw', aim: 'smart', mouseAim: false, zoom: 1, tilt: 0, yaw: 0, bigCreatures: false, storyPause: true, hints: true, meetFolk: true, meetRats: true }; // (v51, 21 Dec) storyPause: add-on 3
    this.W = buildSurface();
    this.SW = buildSewer(this.W.grates);
    this.surf = this.W.layer; this.sew = this.SW.layer;
    this.layers = { surface: this.surf, sewer: this.sew };
    this.houses = this.W.houses;
    // v51: every house's node spot by its south-east corner: the bracket on the east wall (wx, wz), the box on it (bx,
    // bz, facing the corner), its antenna tip (tx, tz) and the repair ring's centre below (sx, sz)
    {
      const S = TUNE.relay.spot, c = Math.SQRT1_2 * NODE_FACE.s, fz = NODE_FACE.z;
      for (const h of this.houses) {
        h.wx = h.x + 6; h.wz = h.z + 5 - S.back;
        h.bx = h.wx + fz + 0.09 * c; h.bz = h.wz + 0.09 * c; h.tx = h.wx + fz + 0.29 * c; h.tz = h.wz - 0.11 * c;
        h.sx = h.x + 6 + S.rx; h.sz = h.z + 5 + S.rz; h.node = null;
      }
    }
    this.grates = this.W.grates;
    this.ladders = this.SW.ladders;
    this.sight = new Sight(this);
    this.baseGrid = this.surf.grid.a.slice();
    this.buildStatic();
    this.purrM = makePurr(R.small);
    R.ents.add(this.purrM.root);
    // Purr's van by the cul-de-sac: its rear and side bays hand out relay cubes
    this.van = makeVan();
    this.van.root.position.set(VAN.x, 0, VAN.z);
    R.surface.add(this.van.root);
    this.purrRing = new Mesh(unitDisc(), fxMat({ color: PAL.cyan, opacity: 0.7, map: markTexture() }));
    R.ents.add(this.purrRing);
    // where BUILD would put a relay: green on open grass, red where it isn't allowed
    this.items = { deliveries: [], fish: [], catnip: [], scrap: [] };
    this.makeItemMeshes();
    this.water = new Water(this); // made now, so the loader can prepare its shaders with the rest
    this.rats = new Rats(this);
    this.hum = new Hum(this); // (v58) the nodes' sound
    this.evs = new EVs(this);
    this.combat = new Combat(this);
    this.arsenal = new Arsenal(this); // (v51, 21 Dec) the Royals' weapons and traps
    this.royals = new Royals(this);
    this.gates = new Gates(this); // (v51, 21 Dec) the sewer's trap gates
    this.prison = new Prison(this);
    this.end = new Ending(this); // (v60) the owner's ending
    this.nests = new Nests(this);
    this.tower = new Tower(this); // (v58) the rats' relay
    this.gifts = new Gifts(this); // (v58) the two neighbours who build weapons for him
    this.meet = new Meet(this); // (v62) the first meetings, each a scene of its own
    this.up = new Upgrades(this);
    if (__XMAS__) this.winter = new Winter(this); // (the blizzard streets: snow on the roads, the ploughs, the banks)
    this.relays = []; this.lostNodes = [];
    this.mode = 'title';
    this.time = 0;
    this.reset(false);
  }

  // ------------------------------------------------------------ static scene
  buildStatic() {
    const R = this.R;
    // (v51) power: a working node powers its house and the street lamp in front of it. R.pow holds each house's power
    // (0..1, set each frame in animate); the lamp glass and a house's Christmas lights carry aTint = 1 + that house.
    R.pow = new Float32Array(this.houses.length); R.powU = { value: R.pow }; R.lampK = { value: 0 };
    const lampMat = glowMat();
    lampMat.onBeforeCompile = (sh) => {
      sh.uniforms.uPow = R.powU; sh.uniforms.uLampK = R.lampK;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute float aTint; uniform float uPow[${R.pow.length}]; varying float vPow;`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPow = aTint < 0.5 ? 1.0 : uPow[int(aTint - 0.5)];');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLampK; varying float vPow;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= (0.3 + uLampK * 3.2 * vPow) / (0.3 + uLampK * 3.2);');
    };
    lampMat.customProgramCacheKey = () => 'lampPow';
    R.lampMats.push(lampMat);
    const sc = buildScenery(this.W, R, lampMat);
    // glow chunks with no lamp of a house in them have no aTint: give them zeros (always lit)
    sc.group.traverse((o) => { if (o.material === lampMat && !o.geometry.getAttribute('aTint')) o.geometry.setAttribute('aTint', new Float32BufferAttribute(new Float32Array(o.geometry.getAttribute('position').count), 1)); });
    R.surface.add(sc.group);
    this.grass = sc.grass; R.grass = sc.grass; this.flies = sc.flies; this.steam = sc.steam; this.cones = sc.cones; this.moths = sc.moths; this.blow = sc.blow;
    this.houses.forEach((h, i) => {
      const hm = sc.houses[i];
      h.steel = hm.steel; h.steelK = 0; h.winMat = hm.glassMat; h.spillMat = hm.spill; h.glowMat = hm.glowMat; h.slitMat = hm.slitMat; h.pw = 0;
      // a house that hides Purr opens a see-through hole (gfx.js addSeeThrough); its boxes in world space decide when
      const f = h.facing > 0 ? 1 : -1, wb = (b) => (f > 0 ? [h.x + b[0], b[1], h.z + b[2], h.x + b[3], b[4], h.z + b[5]] : [h.x - b[3], b[1], h.z - b[5], h.x - b[0], b[4], h.z - b[2]]);
      h.cut = hm.cut; h.box = { wall: wb(hm.boxes.wall), roof: wb(hm.boxes.roof), porch: wb(hm.boxes.porch) };
    });
    const sw = buildSewerMeshes(this.SW);
    R.sewer.add(sw.floorMesh, sw.wallMesh, sw.archMesh, sw.glowMesh, sw.waterMesh, sw.voidMesh, sw.beamMesh);
    R.lampPosSewer = sw.lampPos;
    this.slimeMat = sw.slimeMat;
    this.sewCut = sw.cut; this.sewH = sw.H;
    this.pillarBox = SEWER_PILLARS.map(([x, z]) => [x - 0.5, -0.1, z - 0.5, x + 0.5, 2.35, z + 0.5]);
  }

  makeItemMeshes() {
    const R = this.R;
    this.catnipInst = new Inst(catnipGeometry(), charMat({ rim: 0x9effc0, rimK: 0.5 }), 24, R.surface, { shadow: true });
    // scrap: broken relay-cube shards (graphite body + glowing cyan seams)
    const [sb, sw] = shardGeometry();
    this.scrapInst = new Inst(sb, charMat({ rim: 0x7ff4ff, rimK: 0.3 }), 260, R.ents, {});
    this.scrapGlow = new Inst(sw, glowMat({ color: hdr(PAL.cyan, 1.35) }), 260, R.ents, {});
    this.deliveryGeo = Object.fromEntries(DELIVERY_KINDS.map((k) => [k, deliveryGeometry(k)]));
    this.fishGeo = fishCheeseGeometry(); this.snackGeo = bare(snackGeometry());
    this.itemPool = [];
    // radio-wave pulses rising off healthy relay beacons
    this.waveInst = new Inst(waveRing(), fxMat({ color: 0xffffff }), 80, R.surface, { colors: true });
    this.spotInst = new Inst(nodeSpotGeometry(), fxMat({ color: 0xffffff, vertexColors: true }), 28, R.surface, { colors: true });
    // (v51, 21 Dec, add-on 6) a dropped half of the cell key: [body, glow] for the King's half and the Queen's
    // (v51, 23 Dec) the key halves on the floor: the King's glows red, the Queen's cheese yellow
    this.keyInst = [0, 1].map((k) => { const [g, w] = keyHalfGeo(k); return [new Inst(bare(g), SHARED.lit, 1, R.ents, { shadow: true }), new Inst(w, glowMat({ color: hdr(k ? PAL.cheese : PAL.red, 2.8), vertexColors: false }), 1, R.ents)]; });
    this.keyRing = new Inst(waveRing(), fxMat({ color: 0xffffff }), 4, R.ents, { colors: true }); // and a ring of light pulsing on the floor under each
    { const [hg, hw] = headsetGeo(0.03); this.hsInst = [new Inst(bare(hg), SHARED.lit, 5, R.ents, { shadow: true }), new Inst(hw, glowMat({ color: hdr(PAL.cyan, 2.6), vertexColors: false }), 5, R.ents)]; } // dropped headsets (v51)
    this.story = new Story(this); this.headsets = [];
    this.weather = __XMAS__ ? null : new Rain(R); // (the Christmas edition has no rain: snow and blizzards)
    if (__XMAS__) this.snow = new Snow(R);
    // relay kit cubes in flight / unpacking: graphite body plus glowing seams (cyan from a kit, gold from scrap)
    const [kb, kw] = kitGeometry();
    this.kitInst = new Inst(bare(kb), SHARED.lit, 8, R.surface, { shadow: true });
    this.kitGlow = new Inst(kw, glowMat({ color: 0xffffff }), 8, R.surface, { colors: true });
  }
  itemMesh(kind) {
    const geo = kind === 'fish' ? this.fishGeo : kind === 'snack' ? this.snackGeo : this.deliveryGeo[kind];
    const m = new Mesh(geo, kind === 'snack' ? SHARED.lit : SHARED.prop);
    m.castShadow = true;
    this.R.ents.add(m);
    return m;
  }
  freeItem(it) { if (it.mesh) { this.R.ents.remove(it.mesh); it.mesh = null; } }

  // ------------------------------------------------------------ run state
  reset(quick) {
    this.quick = quick;
    const k = quick ? TUNE.quickMul : 1;
    this.len = { dawn: TUNE.dawn, day: TUNE.day * k, sunset: TUNE.sunset, night: TUNE.night * k };
    this.st = {
      cycle: 1, phase: 'dawn', phaseT: 0, time: 0, layer: 'surface', endless: false,
      scrap: 40, kits: 0, catnip: 0, kills: 0, signal: 0, royalFeed: 0, loot: 0, saved: 0, stolen: 0, eaten: 0, thanks: 0,
      relaysBuilt: 0, relaysLost: 0, towers: 0, taken: 0, headsets: 0, key: 0, hs4: 0, kidsDown: 0, catnipEaten: 0, fishEaten: 0, bossesDown: 0, peakCleared: 0, signalSum: 0, signalN: 0,
      over: false, won: false, blackoutT: 0, offlineT: 0,
    };
    const P = TUNE.purr;
    const p = this.purr = {
      x: START[0], z: START[1], vx: 0, vz: 0, yaw: Math.PI / 2, hp: P.hp, maxHp: P.hp, layer: 'surface', r: P.radius,
      pounceT: 0, pounceCd: 0, pdx: 0, pdz: 0, py: 0, zoomT: 0, zoomCharge: 0, reflexCd: 0, iframe: 0,
      dodgeT: 0, dodgeBack: null, fishT: 0, nipT: 0, hurtT: 0, lastHit: 0, repairing: null, carryAnim: 0, landT: 0, walkPhase: 0,
      heldT: 0, flingT: 0, fdx: 0, fdz: 0, dazeT: 0, clung: 0, // v21: in the King's claws, thrown, rattled, rats hanging on
      trapT: 0, trapK: null, dropV: 0, slowT: 0, fleaT: 0, biteT: 0, biteDmg: 0, slideT: 0, sdx: 0, sdz: 0, slick: null, gates: true, // v51: held by a trap, a stun or ice, slowed by sludge, fleas in his fur (robot ones biting), sliding on grease; shut gates stop him
    };
    // relays: the old ones are taken down and their geometry and own materials freed (the shared ones stay)
    for (const r of this.relays) this.freeNode(r);
    this.relays = []; this.lostNodes = []; this.headsets = [];
    if (this.story) this.story.reset();
    this.surf.grid.a.set(this.baseGrid);
    for (const h of this.houses) { h.node = null; h.hum = h.mute = h.lost = h.shut = false; h.humK = h.steelK = 0; h.steel.visible = false; h.qt = undefined; }
    for (const id in TUNE.relay.start) this.addRelay(this.houses[id], TUNE.relay.start[id], true); // (v60: four near the van, Bom's among them, and Theo's)
    this.surf.buildNav();
    // houses
    for (const h of this.houses) { h.signal = 0; h.cleared = false; h.clearedOnce = false; h.fishCd = 25 + Math.random() * 30; h.pw = 0; h.pwT = -9; h.snack = false; }
    [...this.houses].sort(() => Math.random() - 0.5).slice(0, TUNE.snack.homes).forEach((h) => (h.snack = true)); // (v51) these leave Purr a snack instead of Fish & Cheese
    if (this.R.pow) this.R.pow.fill(0);
    // items
    for (const list of Object.values(this.items)) { for (const it of list) this.freeItem(it); list.length = 0; }
    this.rats.reset(); this.evs.reset(); this.combat.reset(); this.arsenal.reset(); this.royals.reset(); this.gates.reset(); this.end.reset(); this.prison.reset(); this.nests.reset(); this.tower.reset(); this.gifts.reset(); this.meet.reset(); this.up.reset();
    if (this.weather) this.weather.amt = 0;
    if (__XMAS__) this.winter.reset();
    this.incidents = [];
    this.coverT = 0;
    this.hasSignal = true;
    this.R.setLayer('surface');
    this.R.cinematic = null;
    this.relaysDirty = true;
    this.updateCoverage(true);
    this.R.follow(p.x, p.z, 0, true);
    this.lightPhase(0);
  }

  start(quick) {
    this.reset(quick);
    this.god = false; // (for the tests: nothing hurts Purr, for one run)
    this.mode = 'play';
    this.spawnDeliveries(); this.keepMorning();
    this.ui.onStart();
    this.S.meow(1.1);
    this.story.talk('van', { now: 1 }); // (v58) the opening, in the van
    if (this.ui.holds()) { this.opening = 1; this.R.cinematic = { x: VAN.x + 0.3, z: VAN.z + 1.5, dist: this.R.w < this.R.h ? 0.42 : 0.4, pitch: 0.3, yaw: 0.24, y: 1.55 }; this.R.follow(0, 0, 0, true); this.ui.cinematic(true); }
    this.say('MESH', 'Their system is still online. Checking the status of their network… Five houses here still have a node, all of them damaged.');
    this.story.talk('day1', { now: 1, then: () => this.toast('DAY 1', 'phase') }); // (v60: day 1 had neither its banner nor its line)
    this.hint('Stand in the ring under a node to repair it. At 80% its house has full power again, and its sound keeps rats away.');
    this.hint('Daylight: repair, install, eat catnip, collect scrap. When the sun sets, the Gnawers come up through the grates.');
    this.hint(`Your van by the roundabout carries node cubes: step behind it or by its side door and Purr pockets ${TUNE.relay.kits}. Scrap from rats builds nodes too.`);
  }

  // (v58) The opening: while its talk holds the game, Purr sits at the wheel of his van and the camera looks in through the
  // windscreen (main.js keeps the picture alive); then he stands at his starting place.
  still(dt) { this.time += dt; setAnimTime(this.time); this.animate(dt); } // the picture alone goes on: the opening, and the scenes of meet.js
  outOfVan() { this.opening = 0; this.ui.cinematic(false); this.R.cinematic = null; this.R.follow(this.purr.x, this.purr.z, 0, true); this.ui.dip(); this.S.gate(); }

  // ------------------------------------------------------------ helpers used by every system
  layer(name) { return this.layers[name]; }
  say(who, text, opt = {}) { if (!this.end?.war.on) this.ui.say(who, text, opt); } // (v61: no messages in the last fight)
  hint(text, opt = {}) { if (this.settings.hints) this.say('HINT', text, { ...opt, hint: true }); } // (v60, his wish) what explains how to play, and can be switched off
  toast(text, kind = '') { this.ui.toast(text, kind); }
  // Surface alarms only reach Purr underground near a ladder whose grate has 90%+ Signal.
  heard() { return this.purr.layer === 'surface' || this.hasSignal; }
  alarm(text) { if (this.heard()) this.ui.toast(this.purr.layer === 'sewer' ? `SURFACE · ${text}` : text, 'bad'); }
  shake(v) { this.R.shake = Math.max(this.R.shake, v); }
  addScrap(n) { this.st.scrap = Math.min(TUNE.relay.scrapMax, this.st.scrap + n); }
  // Relay material: relay cubes (st.kits, one whole relay each) and scrap. A new relay takes a cube first, else 30
  // scrap; a rebuild takes 15 scrap first, else a cube.
  canBuild() { return this.st.kits >= 1 || this.st.scrap >= TUNE.relay.build; }
  canRebuild() { return this.st.kits >= 1 || this.st.scrap >= TUNE.relay.rebuild; }
  addPoints(n) { if (!this.end.war.on) this.up.addPoints(n * this.D.xp); }
  // the difficulty level in play (Pause Hub > Attack, or the title screen); changes apply at once
  get D() { return DIFF[this.settings.diff] || DIFF.normal; }
  isNight() { return this.st.phase === 'night' || this.st.phase === 'finale' || this.st.phase === 'sunset'; }
  dayFactor() { return this.st.phase === 'day' || this.st.phase === 'dawn'; }
  incident(x, z, layer = 'surface', kind = 'alarm') {
    this.incidents.push({ x, z, layer, t: 3, kind });
    if (this.incidents.length > 24) this.incidents.shift();
  }
  enemiesNear(x, z, r, layer, out = []) {
    this.rats.query(x, z, r, layer, out);
    this.royals.addTargets(x, z, r, layer, out);
    this.nests.addTargets(x, z, r, layer, out);
    this.tower.addTargets(x, z, r, layer, out);
    this.arsenal.addTargets(x, z, r, layer, out); // (v51) Bomb Drones and Sensor Nets
    this.end.war.addTargets(x, z, r, out); // (v61) the big ones of the last fight
    return out;
  }
  damageEnemy(e, dmg, o = {}) {
    if (e.big) this.end.war.hurt(e, dmg);
    else if (e.isBoss) this.royals.damageBoss(e, dmg, o);
    else if (e.tower) this.tower.damage(e, dmg);
    else if (e.isNest) { if (e.surf) this.nests.damage(e, dmg); else this.royals.damageNest(e, dmg, o); }
    else if (e.isGear) this.arsenal.damage(e, dmg);
    else this.rats.damage(e, dmg, o);
  }

  // ------------------------------------------------------------ relays
  // A node on house h (v51; the code keeps the name relay). x, z: the repair ring's centre on the lawn, where rats
  // aim and Purr repairs; wx, wy, wz: the box on the wall. It doesn't stand in anyone's way.
  addRelay(h, hp, silent) {
    const m = makeNode(), x = h.sx, z = h.sz, wy = TUNE.relay.spot.y;
    m.root.position.set(x, 0, z);
    m.unit.position.set(h.wx - x, wy, h.wz - z); m.unit.rotation.y = Math.PI / 2; // out of the east wall (+x)
    m.barG.position.set(h.bx + 0.15 - x, wy + 0.72, h.bz + 0.15 - z);
    this.R.surface.add(m.root);
    // wx, wy, wz: the box (where the cube flies, sparks fly and Purr's repair beam points)
    const r = { id: this.relays.length, x, z, wx: h.bx, wy, wz: h.bz, h, hp, alive: hp > 0, online: false, jammed: false, out: 0, m, popT: silent ? 1 : 0, attackT: 0, zapMat: null, full: hp >= 100, lowT: 0, label: `${h.name.split(' ')[0]}'s node` };
    h.node = r; h.lost = false;
    this.relays.push(r);
    this.relaysDirty = true;
    return r;
  }
  relayDestroyed(r) {
    if (!r.alive) return;
    r.alive = false; r.hp = 0; r.full = false;
    this.st.relaysLost++;
    this.S.relayDown();
    this.shake(0.25);
    this.combat.burst(r.wx + 0.1, r.wy, r.wz + 0.1, 0xff3366, 24, 'surface');
    this.incident(r.x, r.z, 'surface', 'relay');
    this.alarm(`${r.label} destroyed!`);
    this.story.tell('J-15');
    if (this.st.layer === 'surface' || this.hasSignal) this.hint(`${r.label} at ${r.h.address} is down. Rebuild it with ${TUNE.relay.rebuild} scrap or a node cube.`, { prio: 1 });
    this.arsenal.nodeTaken(); // (v51, 21 Dec) every third one, the Gnawers' weapons go up a level
    if (r.zapMat) { r.zapMat.dead = true; r.zapMat = null; }
    this.relaysDirty = true;
    this.combat.relayGone(r);
  }
  // A node's meshes are taken down and their geometry and own materials freed (the shared ones stay).
  freeNode(r) {
    const keep = new Set(Object.values(SHARED));
    this.R.surface.remove(r.m.root);
    r.m.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && !keep.has(o.material)) o.material.dispose(); });
  }
  // v51: a Snatcher ripped this node off its bracket and carries it to a grate. Knock it down and the box drops where
  // the rat stood; walk over it and it goes back on its wall for free. (Meanwhile REBUILD works as for a broken one.)
  nodeStolen(r) {
    if (!r.alive) return;
    r.keepHp = Math.max(r.hp, TUNE.relay.rebuildHp);
    r.alive = false; r.gone = true; r.hp = 0; r.full = false;
    this.st.relaysLost++;
    this.S.relayDown();
    this.combat.burst(r.wx + 0.1, r.wy, r.wz + 0.1, 0xffb040, 14, 'surface');
    this.incident(r.x, r.z, 'surface', 'loot');
    this.alarm(`${r.label} stolen!`);
    this.story.tell('J-16');
    if (r.zapMat) { r.zapMat.dead = true; r.zapMat = null; }
    this.relaysDirty = true;
    this.combat.relayGone(r);
  }
  nodeDropped(r, x, z) {
    this.lostNodes.push({ r, x, z });
    if (!this.st.lostTip) { this.st.lostTip = 1; this.hint('The rat dropped the node! Pick it up and install it.', { prio: 2 }); }
  }
  // the Snatcher got down a grate with it: that house needs a new node (unless it already has one again)
  nodeLost(r) {
    if (r.alive || !r.gone) return;
    const i = this.relays.indexOf(r);
    if (i >= 0) this.relays.splice(i, 1);
    if (r.h.node === r) { r.h.node = null; r.h.lost = true; }
    this.freeNode(r);
    this.arsenal.nodeTaken(); this.looted(); // (v51, 21 Dec) every third one, the Gnawers' weapons go up a level
    this.alarm(`${r.label} was carried down a grate`);
    this.relaysDirty = true;
  }
  // Purr walks over a dropped node: back on its wall (free), or a spare cube if the house has a node again
  updateLostNodes() {
    const p = this.purr, T = TUNE.relay;
    for (const ln of this.lostNodes) {
      if (p.layer !== 'surface' || dist2(p.x, p.z, ln.x, ln.z) > 1.7) continue;
      ln.dead = true;
      const r = ln.r;
      this.S.pickup();
      if (!r.alive && r.gone && this.relays.includes(r)) {
        r.alive = true; r.gone = false; r.hp = r.keepHp || T.rebuildHp; r.full = false;
        this.toss(r, true, false);
        this.relaysDirty = true;
        this.toast(`${r.label} back on the wall`, 'good');
      } else if (this.st.kits < T.kits) { this.st.kits++; this.toast(`+1 NODE CUBE (${this.st.kits}/${T.kits})`, 'good'); }
      else this.addScrap(T.build);
    }
    if (this.lostNodes.some((l) => l.dead)) this.lostNodes = this.lostNodes.filter((l) => !l.dead);
  }
  // v51: what a Snatcher goes for: parcels on the porches of dark houses (no working node) first; with none, the
  // nodes themselves (rats.js); with no node standing either, anything left out
  lootTargets() {
    const all = this.lootAvailable().filter((it) => !this.hum.at(it.x, it.z)), dark = all.filter((it) => it.house && !it.house.cleared); // (v58: not in a node's sound)
    return dark.length || this.relays.some((r) => r.alive) ? dark : all;
  }
  // v51: a defeated child drops its headset (cyan glow, on the radar and the map); Purr walks over it to take it. In
  // the finale it comes to him by itself (the rescue starts soon after the last Royal falls).
  dropHeadset(b) { this.headsets.push({ x: b.x, z: b.z, layer: b.layer, kid: b.child, t: 0 }); }
  // (v51, 21 Dec, the owner's add-on 6) the King and Queen each carry half of the cell key: a fallen one drops its half
  // (picked up like a headset; in the finale it comes to Purr). o: the other one
  dropKey(b, o) {
    if (b.m.key) b.m.key.visible = false;
    this.headsets.push({ x: b.x, z: b.z, layer: b.layer, key: b.kind === 'king' ? 1 : 2, kid: 0, t: 0, s: 3 }); // (v51, 23 Dec) about 26 cm across (the old key was 84)
    if (!o.dead) this.say('MESH', `${b.B.name} dropped half of the cell key! ${o.B.name} has the other half.`, { prio: 2, force: true });
  }
  updateHeadsets(dt) {
    const p = this.purr;
    for (const h of this.headsets) {
      h.t += dt;
      if (h.layer !== p.layer) continue;
      const d = dist(h.x, h.z, p.x, p.z);
      if (this.royals.finale && h.t > 0.8 && d > 0.1) { const k = Math.min(1, (dt * 9) / d); h.x += (p.x - h.x) * k; h.z += (p.z - h.z) * k; }
      if (d > 1.3) continue;
      h.dead = true;
      if (h.key) { const k = ++this.st.key; this.S.pickup(); this.toast(k < 2 ? `KEY HALF ${k}/2` : 'CELL KEY WHOLE!', 'good'); continue; } // (v51, 21 Dec) add-on 6
      const n = ++this.st.headsets;
      this.S.pickup();
      this.toast(`Items ${n}/5`, 'good');
      this.story.tell('J-18');
      if (h.kid < 5 && ++this.st.hs4 === 4) this.story.talk('sets'); // all four from the streets
    }
    if (this.headsets.some((h) => h.dead)) this.headsets = this.headsets.filter((h) => !h.dead);
  }
  standing() { return this.relays.filter((r) => r.alive).length; }
  // (v51, 22 Dec, the owner's add-on 4) a broken node's very low, interrupted signal: seconds since its last blip (each
  // node blips every 2.4 to 4.2 s, out of step); a new blip chirps softly when Purr is within 7 m
  weakSig(r) {
    const P = 2.4 + ((r.id * 0.618) % 1) * 1.8, u = this.time + r.id * 1.7, k = Math.floor(u / P);
    if (k !== r.weakK) {
      r.weakK = k;
      const p = this.purr, d = p.layer === 'surface' && this.mode === 'play' ? dist(p.x, p.z, r.wx, r.wz) : 99;
      if (d < 7) this.S.weak(1 - d / 7);
    }
    return u - k * P;
  }
  // Every rat attack on a relay goes through here: relays near a live rat nest take extra damage.
  hitRelay(r, dmg, t = 0.6) { r.hp -= dmg * (r.nestMul || 1) * this.D.relay; r.attackT = Math.max(r.attackT, t); }

  // v51: peer to peer, no hub and no chains: a node is online while it stands and isn't jammed, and a house's signal
  // is its own node's output (80% health gives the 90% that brings the house online).
  updateCoverage(force) {
    const T = TUNE.relay;
    for (const r of this.relays) { r.jammed = r.alive && (this.silence || this.rats.jammedAt(r.x, r.z)); r.nestMul = this.nests.relayMul(r); r.online = r.alive && !r.jammed && r.popT >= 0; } // (v51: once unfolded)
    this.hum.update(force);
    for (const r of this.relays) r.out = r.online ? Math.min(1, (r.hp / T.maxHp) * 1.125) : 0;
    let sum = 0, cleared = 0;
    for (const h of this.houses) {
      h.signal = h.node ? h.node.out : 0;
      const was = h.cleared;
      h.cleared = h.signal >= TUNE.house.clearAt - 1e-6;
      if (h.cleared) cleared++;
      if (h.cleared && !was && this.mode === 'play' && !force) this.houseCleared(h);
      if (h.cleared !== was) this.rats.lootDirty = true;
      sum += h.signal;
    }
    for (const g of this.grates) g.signal = this.signalAt(g.x, g.z);
    this.st.signal = sum / this.houses.length;
    this.st.cleared = cleared;
    this.st.peakCleared = Math.max(this.st.peakCleared, cleared);
    if (this.mode === 'play' && !force) for (const [n, id] of HOMES) if (cleared >= n) this.story.talk(id);
  }
  signalAt(x, z) {
    let best = 0;
    for (const r of this.relays) {
      if (r.out <= 0) continue;
      const d = dist(x, z, r.x, r.z);
      const f = d <= TUNE.relay.full ? 1 : d >= TUNE.relay.linkMax ? 0 : (TUNE.relay.linkMax - d) / (TUNE.relay.linkMax - TUNE.relay.full);
      best = Math.max(best, r.out * f);
    }
    return best;
  }
  houseCleared(h) {
    this.S.relayOnline();
    if (!h.clearedOnce) {
      h.clearedOnce = true;
      h.fishCd = 6;
      if (!this.gifts.homes.some((q) => q.id === h.id)) this.say(`${h.name} · ${h.address}`, pick(DAY_LINES), { resident: true }); // (v60: the two inventors have a talk of their own)
      this.addPoints(this.D.earn[2]);
    }
  }

  // ------------------------------------------------------------ context action (Build / Repair / Rebuild / Sewer)
  context() {
    const p = this.purr, T = TUNE.relay;
    if (this.mode !== 'play') return { label: '—', ok: false };
    if (p.layer === 'surface') {
      for (const g of this.grates) if (dist(p.x, p.z, g.x, g.z) < 1.9) return { label: 'SEWER ↓', ok: true, act: 'down', g };
      const h = this.nodeHouse(), r = h && h.node;
      if (h && !r) { const ok = this.canBuild(); return { label: 'BUILD', ok, act: 'build', h, why: ok ? '' : NOMAT }; }
      if (r && !r.alive) { const ok = this.canRebuild(); return { label: 'REBUILD', ok, act: 'rebuild', r, why: ok ? '' : NOMAT }; }
      if (r && dist(p.x, p.z, r.x, r.z) < T.ringR && r.hp < T.maxHp) return { label: 'REPAIRING', ok: false };
      return { label: '—', ok: false };
    }
    for (const l of this.ladders) if (dist(p.x, p.z, l.x, l.z) < 1.9) return this.gates.chained(l) ? { label: 'LADDER CHAINED', ok: false, why: 'The Gnawers chained this ladder while the gates are shut.' } : { label: 'SURFACE ↑', ok: true, act: 'up', l };
    if (this.gates.btn) return { label: this.gates.melt ? 'LASER OFF' : 'MELT GATE', ok: true, act: 'melt' }; // (v62)
    return { label: 'FIND AN OPENING', ok: false };
  }
  // The house whose node spot (the ring's centre) Purr is closest to, within reach of BUILD.
  nodeHouse() {
    const p = this.purr; let best = null, bd = TUNE.relay.buildR ** 2;
    for (const h of this.houses) { const d = dist2(p.x, p.z, h.sx, h.sz); if (d < bd) { bd = d; best = h; } }
    return best;
  }
  doContext() {
    if (__XMAS__ && this.winter.job) return; // (clearing the snow off a grate: he goes down when done)
    const c = this.context(), T = TUNE.relay, p = this.purr;
    if (!c.ok) { if (c.why) this.toast(c.why); return; }
    if (c.act === 'build') {
      const kit = this.st.kits >= 1;
      if (kit) this.st.kits--; else this.st.scrap -= T.build;
      const r = this.addRelay(c.h, T.newHp, false);
      this.toss(r, kit, false);
      this.st.relaysBuilt++;
      this.addPoints(this.D.earn[0]);
      this.toast(`${r.label} built`, 'good');
      if (this.st.relaysBuilt === 1) { this.say('MESH', 'New node up and connected to the mesh.'); this.story.tell('J-14'); }
    } else if (c.act === 'rebuild') {
      const r = c.r, kit = this.st.scrap < T.rebuild; // short of scrap: a whole cube, which comes back as a fresh relay
      if (kit) this.st.kits--; else this.st.scrap -= T.rebuild;
      r.alive = true; r.gone = false; r.hp = kit ? T.newHp : T.rebuildHp; r.full = r.hp >= T.maxHp;
      this.toss(r, kit, true);
      this.relaysDirty = true;
      this.toast(`${r.label} rebuilt`, 'good');
    } else if (this.stuck) return;
    else if (c.act === 'down') { if (!(__XMAS__ && this.winter.startDig(c.g))) this.swapLayer('sewer', c.g.id); } // (snow on it: cleared first)
    else if (c.act === 'up') this.swapLayer('surface', c.l.id);
    else if (c.act === 'melt') this.gates.press();
  }

  // A node cube flies from Purr's fur pocket up to the glowing spot on the wall, sticks, charges up and unfolds into the
  // node. Built from scrap, a handful of shards fly up instead and snap together into the cube at the spot.
  toss(r, kit, wreck) {
    r.popT = -1.1; r.cube = { x0: this.purr.x, z0: this.purr.z, kit, wreck };
    this.S.scrap();
  }

  // The van: walking into the bay behind it or beside its sliding door opens that door; once it is open, Purr's
  // pockets fill up with relay cubes. The doors close again when he walks away.
  updateVan(dt) {
    const p = this.purr, v = this.van, T = TUNE.relay, lx = p.x - VAN.x, lz = p.z - VAN.z, on = p.layer === 'surface' && this.mode === 'play';
    const rear = on && Math.abs(lx) < 1.2 && lz < -2.82 && lz > -5;
    const side = on && lx > 1.1 && lx < 2.8 && lz > -1.35 && lz < 0.45;
    v.rearT = clamp((v.rearT || 0) + (rear ? dt : -dt) * 2.6, 0, 1);
    v.sideT = clamp((v.sideT || 0) + (side ? dt : -dt) * 2.6, 0, 1);
    v.inBay = rear || side;
    if (((rear && v.rearT > 0.75) || (side && v.sideT > 0.75)) && this.st.snackDay !== this.st.cycle) { this.st.snackDay = this.st.cycle; this.snack(p.x, p.z, true); } // (v51) the day's snack, from the mini fridge
    if (((rear && v.rearT > 0.75) || (side && v.sideT > 0.75)) && this.st.kits < T.kits) {
      const n = T.kits - this.st.kits;
      this.st.kits = T.kits;
      this.vanOpen = 1.2;
      this.combat.ring(p.x, p.z, 1.4, PAL.cyan, 0.35, 'surface');
      this.S.pickup();
      this.toast(`+${n} NODE CUBE${n > 1 ? 'S' : ''} (${T.kits}/${T.kits})`, 'good');
      if (!this.st.kitTip) { this.st.kitTip = 1; this.hint(`Node cubes ride in your fur pockets. Near the glowing spot on a house, press BUILD${TOUCH ? '' : ` (${this.I.name('ctx')})`} and you install one.`); }
    }
  }

  swapLayer(to, idx) {
    const p = this.purr;
    const from = p.layer;
    const tgt = to === 'sewer' ? this.ladders[idx] : this.grates[idx];
    p.x = tgt.x; p.z = to === 'surface' ? tgt.z + (tgt.z < 0 ? (tgt.z < -34 ? -1.2 : 1.2) : (tgt.z > 34 ? 1.2 : -1.2)) : tgt.z;
    p.layer = to; this.freePurr(); p.iframe = 0.8; this.layer(to).unstick(p, p.r); if (to === 'surface') this.evs.keep(p, CAR, p.r); // (v67: clear of a car parked right beside the grate; v69: or one just driving by)
    if (to === 'sewer') this.story.tell('J-17');
    if (__XMAS__ && to === 'surface') this.winter.upBlast(this.grates[idx]); // (snow on the grate: his laser melts it from below)
    this.st.layer = to;
    this.R.setLayer(to);
    this.R.follow(p.x, p.z, 0, true);
    this.rats.followDown(from, to, idx);
    if (to === 'sewer' && this.royals.n5() && this.rats.massFollow() && !this.st.followTip) { this.st.followTip = 1; this.say('MESH', 'Most of the Gnawers are following you down to guard their Royals!', { prio: 2 }); } // (v51, 21 Dec)
    this.S.gate();
    if (to === 'sewer') {
      this.toast('Descending into the sewers', '');
      if (!this.st.sewTip) { this.st.sewTip = 1; this.hint('Underground, the Mesh signal only reaches you near grates whose surface Signal is 90% or more.'); }
    } else this.toast('Back on the surface', '');
    this.ui.dip();
  }

  // ------------------------------------------------------------ phases & lighting
  phaseLen() {
    const s = this.st;
    if (s.phase === 'finale' || s.endless) return Infinity; // (v52: Endless is a flag, not a phase; its clock used to restart every night's length, and its waves with it)
    return this.len[s.phase];
  }
  nextPhase() {
    const s = this.st;
    const order = ['dawn', 'day', 'sunset', 'night'];
    if (s.phase === 'night') {
      if (s.endless) { s.phaseT = 0; return; }
      if (s.cycle >= TUNE.cycles) { this.startFinale(); return; }
      s.cycle++;
      s.phase = 'dawn';
    } else s.phase = order[order.indexOf(s.phase) + 1];
    s.phaseT = 0;
    this.onPhase(s.phase);
  }
  onPhase(ph) {
    const s = this.st;
    if (ph === 'dawn') {
      this.toast(`DAY ${s.cycle}`, 'phase');
      this.morningThanks();
      this.spawnDeliveries();
      this.evs.morning();
      this.royals.morning();
      this.royals.dawn();
      this.nests.morning();
      this.rats.dawn();
      this.hint("The rats retreat from the sun. Don't waste any time: repair the nodes, eat catnip, put nodes on more houses and lay more traps.");
      const n = s.kills - (s.kills0 || 0); // (v58) the real number of the night, and Purr's
      if (!s.endless && s.cycle >= 2 && s.cycle <= TUNE.cycles) this.story.talk(`dawn${s.cycle}${s.cycle === 3 && this.story.told.has('tale') ? 'b' : ''}`, { now: 1, n, m: Math.max(10, Math.round(n * 0.3) * 10) }); // at the dawns of days 2 to 5
      this.keepMorning();
    } else if (ph === 'sunset') {
      // some nights it rains (never the first; the third if the second stayed dry; always the last, which took the
      // blood moon's place in v21). Rain brings more rats, and the Royals come up to hunt Purr.
      const wild = !s.endless && s.cycle >= 2 && (s.cycle === TUNE.cycles || (s.cycle === 3 && !s.rained) ? true : Math.random() < 0.45);
      if (__XMAS__) {
        // Christmas edition: no rain. On a blizzard night (the same odds) the King and Queen come up at random times.
        s.hunt = wild; s.rainy = false;
        if (wild) { s.rained = true; this.say('MESH', 'Blizzard coming in tonight. More Gnawers will come up the grates with it.'); }
      } else {
        s.rainy = wild;
        if (s.rainy) { s.rained = true; this.say('MESH', 'Rain rolling in tonight. More Gnawers will come up the grates.'); }
      }
      this.toast('SUNSET', 'phase');
      this.evs.sunset();
      this.nests.dusk();
      this.say('MESH', s.cycle >= 3 ? 'Sunset. Expect Bloaters tonight, and more Jammers. The EVs are parking in their driveways.' : 'Sunset. The EVs are heading home to park. Doorstep deliveries are exposed.', { prio: 1 });
      s.kills0 = s.kills;
      if (!s.endless && s.cycle <= TUNE.cycles) this.story.talk(`dusk${s.cycle}`, { now: 1 }); // at sunsets 1 to 5
    } else if (ph === 'day') { if (s.cycle > 1) this.tower.start(); this.gifts.morning(); }
    else if (ph === 'night') {
      this.tower.start();
      this.toast(`NIGHT ${s.cycle}${s.rainy ? ' · RAIN' : __XMAS__ && s.hunt ? ' · BLIZZARD' : ''}`, 'phase-bad');
      if (!s.endless && s.cycle >= TUNE.cycles) this.say('MESH', 'Last night. The King, the Queen and all their children are coming up. Hurt one below half and it runs below to heal.', { prio: 2 }); // (v51, 21 Dec)
      this.S.screech();
      this.say('MESH', __XMAS__ && s.hunt ? `Night ${s.cycle}, and the blizzard is here. More Gnawers are coming up.` : s.rainy ? `Night ${s.cycle}, and it's raining. More Gnawers are coming up.` : 'The Gnawers are climbing out of the sewers. Shoot them down, Purr!', { prio: 1 });
      // (v60) nights 2 and 4 begin with a word between the two; on the last one Theo calls, if Purr had Peer's story sent to him
      if (!s.endless) { if (s.cycle === 2 || s.cycle === 4) this.story.talk(`night${s.cycle}`, { now: 1 }); else if (s.cycle >= TUNE.cycles && this.story.told.has('tale')) this.story.talk('night5', { soon: 1 }); }
    }
  }
  startFinale() {
    const s = this.st;
    s.phase = 'finale'; s.phaseT = 0;
    const left = Object.values(this.royals.bosses).some((b) => !b.dead); // (v51) all down during the last night: no final fight
    if (left) this.toast('THE ROYALS RISE', 'phase-bad');
    // the King and Queen first; with both already down, a child still alive (the fifth first: it is always below)
    const R = this.royals, par = [R.bosses.king, R.bosses.queen].filter((b) => !b.dead), alive = par.length ? par : R.kids.filter((b) => !b.dead).reverse();
    this.say('MESH', par.length === 2 ? 'You held all five nights! The Gnawers are fleeing underground to guard the Rat King and Rat Queen. Take any grate down and end this.'
      : alive.length ? `You held all five nights! The Gnawers are fleeing underground to guard ${alive[0].B.name}. Take any grate down and end this.`
        : 'You held all five nights, and both Royals are already down. Cheddarford is safe.', { prio: 2, force: true });
    if (left) this.story.talk('below', { now: 1 });
    this.tower.clear();
    this.royals.startFinale();
  }
  lightPhase(dt) {
    const s = this.st, R = this.R;
    if (s.layer === 'sewer') { R.applyLight('sewer', 'sewer', 0); return; }
    const t = clamp(s.phaseT / this.phaseLen(), 0, 1);
    const nightKey = 'night';
    switch (s.phase) {
      case 'dawn': R.applyLight(s.cycle === 1 && s.time < 1 ? 'dawn' : nightKey, 'dawn', s.cycle === 1 ? 1 : clamp(t * 2, 0, 1)); if (t > 0.5) R.applyLight('dawn', 'day', (t - 0.5) * 2); break;
      case 'day': R.applyLight('day', 'day', 0); break;
      case 'sunset': R.applyLight('day', 'sunset', clamp(t * 1.6, 0, 1)); if (t > 0.62) R.applyLight('sunset', nightKey, (t - 0.62) / 0.38); break;
      default: R.applyLight(nightKey, nightKey, 0);
    }
  }

  morningThanks() {
    const s = this.st;
    let n = 0;
    for (const d of this.items.deliveries) { if (!d.taken && !d.carrier) { n++; this.freeItem(d); d.dead = true; } }
    this.items.deliveries = this.items.deliveries.filter((d) => !d.dead);
    if (n && s.cycle > 1) {
      s.thanks += n;
      this.addScrap(n * 2);
      this.addPoints(n * this.D.earn[3]);
      const h = pick(this.houses);
      s.thankI = ((s.thankI ?? Math.floor(Math.random() * 4)) + 1) % 4;
      const [t, a] = THANKS[s.thankI], who = `${h.name} · ${h.address}`, words = `${t} (+${n * 2} scrap from ${n} porch${n > 1 ? 'es' : ''})`;
      if (a) { this.story.say(folk(who), words, { pause: true }); this.story.run(a, { by: folk(who) }); } else this.say(who, words, { resident: true });
    }
  }
  // The day's porch orders; the grocer's vans bring them (evs.js deliver; v51, 21 Dec: before, they were simply there).
  spawnDeliveries() {
    const n = Math.min(this.houses.length, 6 + this.st.cycle * 2), pool = this.houses.filter((h) => !this.items.deliveries.some((d) => d.house === h)), orders = [];
    for (let i = 0; i < n && pool.length; i++) orders.push({ house: pool.splice((Math.random() * pool.length) | 0, 1)[0], kind: pick(DELIVERY_KINDS) });
    this.evs.deliver(orders);
  }
  // an order in the courier's arms, and set down on its porch
  newDelivery(o) {
    const h = o.house, it = { kind: o.kind, house: h, x: h.doorstep.x + rand(-0.3, 0.1) * h.facing, y: PORCH, z: h.doorstep.z, home: { x: h.doorstep.x, z: h.doorstep.z }, carrier: null, claim: null, taken: false, fly: 0 };
    it.mesh = this.itemMesh(o.kind);
    return it;
  }
  dropDelivery(it) { this.items.deliveries.push(it); this.rats.lootDirty = true; }

  // ------------------------------------------------------------ loot hand-offs (snatchers)
  lootAvailable() {
    const out = [];
    for (const d of this.items.deliveries) if (!d.carrier && !d.fly && !d.dead) out.push(d);
    for (const f of this.items.fish) if (!f.carrier && !f.dead) out.push(f);
    return out;
  }
  lootGrabbed(it, rat) {
    it.carrier = rat;
    if (it.food) { it.dead = true; this.freeItem(it); this.looted(); return; }
    this.incident(it.x, it.z, 'surface', 'loot');
    if (this.settings.alarms && Math.random() < 0.5) this.say(`${it.house.name} · ${it.house.address}`, pick(['A rat is running off with my groceries!', 'My milk! The rat took my milk!', 'Thief on my porch! Help, Purr!']), { resident: true });
    this.rats.lootDirty = true;
  }
  // (v62, the owner) every meal, snack and node the rats get away with makes them stronger (TUNE.loot): 0 .. 1
  looted() { this.st.loot++; this.lootTip(); }
  get might() { return Math.min(1, this.st.loot / TUNE.loot.full); }
  lootTip() { if (!this.st.lootTip) { this.st.lootTip = 1; this.hint("Every node the Gnawers wreck or steal makes the Royals' weapons stronger. Every meal, snack and node they steal makes the rats grow stronger too. Stop the looting!", { prio: 2 }); } }
  lootDropped(it, x, z) {
    if (it.dead) return;
    it.carrier = null;
    it.x = x; it.z = z;
    it.fly = 0.0001;
    this.st.saved++;
    this.combat.popText(x, z, 'SAVED!', '#ffd000');
    this.S.pickup();
    this.rats.lootDirty = true;
  }
  lootLost(it, eaten) {
    it.dead = true; it.taken = true;
    this.freeItem(it);
    this.looted(); if (eaten) this.st.eaten++; else { this.st.stolen++; this.st.royalFeed++; }
    this.items.deliveries = this.items.deliveries.filter((d) => !d.dead);
    this.rats.lootDirty = true;
  }

  // ------------------------------------------------------------ Purr
  hurtPurr(dmg, fromX, fromZ, kind = 'bite') {
    const p = this.purr;
    if (p.iframe > 0 || p.pounceT > 0 || this.mode !== 'play' || this.god) return false;
    const A = this.armor();
    p.hp -= dmg * (1 - A) * this.D.dmg;
    p.iframe = 0.5; p.hurtT = 0.25; p.lastHit = this.st.time;
    const dx = p.x - fromX, dz = p.z - fromZ, l = hyp(dx, dz) || 1;
    const kb = 5 * Math.max(0.1, 1 - 1.5 * A);
    p.vx += (dx / l) * kb; p.vz += (dz / l) * kb;
    p.hitDir = { x: -dx / l, z: -dz / l };
    // the Queen's screech and a Jammer's pulse rattle him: slower for a moment
    if (kind === 'screech' || kind === 'pulse') p.dazeT = Math.max(p.dazeT, kind === 'screech' ? 1.8 : 0.9);
    this.S.hurt();
    this.ui.hurt();
    this.purrDown();
    return true;
  }
  // A rat hanging on bites without the knock-back or the short safe time a normal hit gives.
  nibblePurr(dmg) {
    const p = this.purr;
    if (p.pounceT > 0 || p.dodgeT > 0 || this.mode !== 'play' || this.god) return;
    p.hp -= dmg * (1 - this.armor()) * this.D.dmg;
    p.hurtT = Math.max(p.hurtT, 0.12); p.lastHit = this.st.time;
    this.S.nibble();
    this.purrDown();
  }
  purrDown() {
    const p = this.purr;
    if (this.end.war.on) { p.hp = Math.max(p.hp, p.maxHp * 0.12); return; } // (v61) the story's end: he doesn't fall
    if (p.hp > 0) { if (p.hp < p.maxHp * 0.2) this.story.talk('low', { now: 1, front: 1 }); return; }
    p.hp = 0;
    this.gameOver(this.st.phase === 'finale' || this.royals.nearPurr(16) ? 'The Royals overpowered Purr.' : 'The Gnawers swarmed Purr.', 'purr');
  }
  // Thrown (the King's grab): Purr flies `d` metres along (dx, dz), with no control until he lands.
  flingPurr(dx, dz, d) {
    const p = this.purr;
    if (this.mode !== 'play' || p.hp <= 0) return;
    p.flingT = 0.42; p.fdx = dx * (d / 0.42); p.fdz = dz * (d / 0.42); p.heldT = 0;
  }
  healPurr(n) { const p = this.purr; p.hp = Math.min(p.maxHp, p.hp + n); }
  // (v52) Whatever held, threw, slid or carried Purr ends and he stands on the ground: a grate or ladder, the rescue, a
  // second try at the last fight. `all` also ends what still bothers him (fleas, sludge, being rattled).
  freePurr(all) {
    const p = this.purr;
    p.vx = p.vz = p.py = p.speedNow = p.pounceT = p.dodgeT = p.springT = p.slideT = p.heldT = p.flingT = p.trapT = 0;
    p.dodgeBack = p.slick = p.trapK = null;
    if (all) p.fleaT = p.biteT = p.slowT = p.dazeT = p.zoomT = p.landT = 0;
  }
  // (v52) Held, thrown, netted, stunned or frozen he can't take a grate or a ladder (the King used to drag him along
  // underground to where he himself stood above)
  get stuck() { const p = this.purr; return p.heldT > 0 || p.flingT > 0 || p.trapT > 0; }
  // the share of damage Purr shrugs off: 8% a Fur Armor level, and (v51, 23 Dec) 5% for each of the van's first five snacks
  armor() { return 0.08 * this.up.core.armor + TUNE.snack.armor * (this.st.vanSnacks || 0); }

  // Reflex: called by threats (acid landing, lunges, slams, shots). (v51, 23 Dec, the owner) his reflexes are always on,
  // with no recharge: each threat he dodges by a chance that grows with the level (20% to 60%)
  reflex(threatX, threatZ, delay = 0) {
    const p = this.purr, lv = this.up.core.reflex;
    if (!lv || p.pounceT > 0 || p.dodgeT > 0 || this.stuck || this.mode !== 'play' || Math.random() >= CORE_UPGRADES.reflex.chance[lv - 1]) return false;
    let dx = p.x - threatX, dz = p.z - threatZ, l = hyp(dx, dz);
    // (v51) standing right where the shot lands (it was aimed at him): dash back and to the side, not on the spot
    if (l < 0.3) { dx = -Math.sin(p.yaw); dz = -Math.cos(p.yaw); l = 1; }
    let ax = -dz / l, az = dx / l;
    if (Math.random() < 0.5) { ax = -ax; az = -az; }
    const L = this.layer(p.layer);
    const tx = p.x + (ax * 0.6 + (dx / l) * 0.8) * 2.4, tz = p.z + (az * 0.6 + (dz / l) * 0.8) * 2.4;
    // (v52) again while springing back to the node: still back to where he worked. (Held or thrown he can't dodge: it
    // waited until he landed, then pulled him back to where the King had caught him)
    if (!(p.springT > 0)) p.dodgeBack = p.repairing ? { x: p.x, z: p.z } : null;
    p.springT = 0;
    p.dodgeFrom = { x: p.x, z: p.z }; p.dodgeTo = { x: tx, z: tz };
    p.dodgeT = 0.22; p.iframe = Math.max(p.iframe, 0.45);
    this.S.whoosh();
    this.combat.afterimage(p.x, p.z, p.yaw);
    return true;
  }

  // (v56) Purr's way over the ground, on foot (go), dodging, sliding or landing: in steps of 12 cm at most, and after each one
  // he is outside the round solid things (bins, hydrants, mailboxes, air conditioners, lamp posts, nests), so he slides round
  // them. Where one stands too close to a wall to pass between, he has to go round the other side (the wall used to win: he
  // clipped through the bin), and on foot he does so by himself; at a low frame rate he can't jump through a thin one.
  // air: in the middle of a leap, only the tall ones (lamp posts, columns, signs) are in his way.
  // (v69) What drives on the street is solid too, on foot and in a leap (evs.js road and hit): he slides along it. (v70) So are people on foot (afoot).
  // (v71) So are the porches' railings, unless he is above them in a leap.
  walk(dx, dz, dt, go, air) {
    const p = this.purr, L = this.layer(p.layer), len = hyp(dx, dz), n = Math.ceil(len / 0.12) || 1, near = [];
    const add = (x, z, R, w) => { if (hyp(p.x - x, p.z - z) < R + len * 2 + 3) near.push([x, z, R, w]); };
    const top = p.layer === 'surface', road = top ? this.evs.road(p.x, p.z, 9, air && p.py > 0.7) : [], car = (gap, x = p.x, z = p.z) => road.length && this.evs.hit(x, z, CAR - gap, road);
    const in1 = (gap, x = p.x, z = p.z) => near.some((q) => hyp(x - q[0], z - q[1]) < q[2] - gap) || car(gap, x, z);
    const into = (x, z, o) => near.find((q) => (q[0] !== o.x || q[1] !== o.z) && hyp(x - q[0], z - q[1]) < q[2] - 0.01);
    if (top) {
      for (const q of this.solid || (this.solid = [...this.evs.obst.map((q) => [q[0], q[1], q[3], q[4]]), ...SOLID])) if (!air || q[3]) add(q[0], q[1], q[2]);
      if (!air) for (const o of this.nests.live()) add(o.x, o.z, 1.5);
      for (const q of this.evs.afoot()) add(...q); // (v70: people on foot, and the grocer's robots, in a leap too)
    } else if (!air) for (const o of Object.values(this.royals.nests)) if (!o.dead) add(o.x, o.z, 1.8);
    for (const q of this.royals.hulls(p.layer)) add(...q); // (v70: the King, the Queen, their children, and the big ones of the last fight)
    if (p.round && p.round.w) { const q = near.find((n) => n[3] === p.round.w); if (q) { p.round.x = q[0]; p.round.z = q[1]; } else p.round = null; } // (someone who moves: round where he is now)
    if (in1(0.02)) { // set down on one (a pounce that came down there): first of all, off it to the nearest free spot
      p.round = null; const v = near.some((q) => q[3] && q[3].big && hyp(p.x - q[0], p.z - q[1]) < q[2]) ? 16 : 8; // (a big rat that runs or leaps at him shoves him aside)
      for (let r = 0.1; r < 3; r += 0.1) for (let k = 0; k < 16; k++) {
        const c = Math.cos(k * Math.PI / 8), s = Math.sin(k * Math.PI / 8), m = Math.min(r, v * dt + len); let ok = !in1(0, p.x + c * r, p.z + s * r) && !(top && this.evs.across(p.x, p.z, p.x + c * r, p.z + s * r));
        for (let t = 0.1; ok && t < r + 0.05; t += 0.1) ok = L.free(p.x + c * t, p.z + s * t, p.r, p.gates);
        if (ok) { p.x += c * m; p.z += s * m; return; }
      }
      L.move(p, dx, dz, p.r); return;
    }
    const front = Math.atan2(-dz, -dx), h = len / n; // (where on a round thing he runs into it head-on)
    for (let i = 0; i < n; i++) {
      const x0 = p.x, z0 = p.z, o = p.round, back = () => { p.x = x0; p.z = z0; };
      if (o && (!go || Math.abs(hyp(x0 - o.x, z0 - o.z) - o.R) > 0.1)) p.round = null; // (no longer at it: a pounce, a dodge, a grate)
      if (p.round) { // on his way round one: along its edge (and on along the next one's, where two stand together) until he is past its front
        const a = Math.atan2(z0 - o.z, x0 - o.x) + (o.s * h) / o.R, x = o.x + Math.cos(a) * o.R, z = o.z + Math.sin(a) * o.R, b = into(x, z, o);
        if (b) { [o.x, o.z, o.R, o.w] = b; continue; }
        const m = Math.min(1, h / (hyp(x - x0, z - z0) || 1)); L.move(p, (x - x0) * m, (z - z0) * m, p.r);
        if (in1(0.01) || hyp(p.x - x0, p.z - z0) < h * 0.4) { back(); p.round = null; }
        if (angDiff(front, a) * o.s > 0.45) p.round = null;
        continue;
      }
      L.move(p, dx / n, dz / n, p.r);
      for (let k = 0; k < 4; k++) for (const [x, z, R] of near) { const ex = p.x - x, ez = p.z - z, f = R / (hyp(ex, ez) || 1e-6) - 1; if (f > 1e-6) L.move(p, ex * f, ez * f, p.r); }
      for (let k = 0, q; k < 3 && (q = car(0)); k++) L.move(p, q[0] * q[2], q[1] * q[2], p.r);
      // no room for this step, or only backwards (he would tremble in the corner): he stays where he was
      const on = ((p.x - x0) * dx + (p.z - z0) * dz) / (len * h || 1);
      if (in1(0.01) || on < 0) back();
      const held = on < 0.02 || (p.x === x0 && p.z === z0);
      if (!go || !len || (!held && on > 0.95)) continue;
      // one is in his way: held up, he rounds it by the shorter way, if there is one past it and what stands with it; sliding
      // off to a side that ends at a wall, he takes the other side at once. (Asked once a second for each, so that he can't
      // pace up and down in front of one.)
      let q = null, d = 9; // (d: how far round from its front he is)
      for (const c of near) if (hyp(x0 - c[0], z0 - c[1]) < c[2] + 0.05) { const e = angDiff(front, Math.atan2(z0 - c[1], x0 - c[0])); if (Math.abs(e) < Math.abs(d)) { q = c; d = e; } }
      if (!q || Math.abs(d) > 1.5) continue;
      const id = q[3] || q[0] + q[1] * 1e3, m = held ? 'heldAt' : 'slidAt', k = p[m];
      if (k && k[0] === id && this.time < k[1]) continue;
      p[m] = [id, this.time + 1];
      const way = (s) => { // how far it is round that side (99: a wall is in the way or right behind it, or he would have to run back)
        for (let c = q, a = front + d, i = 1; i < 60; i++) {
          a += (s * 0.08) / c[2];
          const x = c[0] + Math.cos(a) * c[2], z = c[1] + Math.sin(a) * c[2], b = into(x, z, { x: c[0], z: c[1] });
          if (((x - x0) * dx + (z - z0) * dz) / len < -0.65) return 99;
          if (b) { c = b; a = Math.atan2(z - b[1], x - b[0]); } else if (!L.free(x, z, p.r, p.gates) || car(0.01, x, z)) return 99; else if (angDiff(front, a) * s > 1.4) return L.free(x + (dx / len) * 0.3, z + (dz / len) * 0.3, p.r, p.gates) ? i : 99;
        }
        return 99;
      };
      const l = way(-1), r = way(1);
      if (Math.min(l, r) < 99 && (held || (d < 0 ? l : r) === 99)) p.round = { x: q[0], z: q[1], R: q[2], w: q[3], s: r < l ? 1 : -1 };
    }
  }

  updatePurr(dt) {
    const p = this.purr, I = this.I, L = this.layer(p.layer), P = TUNE.purr, U = this.up;
    p.dazeT = Math.max(0, p.dazeT - dt);
    // in the King's claws: he holds Purr up in front of him (royals.js moves him) until he throws
    if (p.heldT > 0) { p.heldT -= dt; p.py = 0.85; p.vx = p.vz = 0; I.consume('pounce'); if (p.heldT <= 0) p.dropV = 0; return; }
    if (p.flingT > 0) { // thrown: a long flat arc, sliding along walls, then a hard landing
      p.flingT -= dt;
      const k = 1 - Math.max(0, p.flingT) / 0.42, a = (dt * (1.4 - 0.8 * k)) / 4;
      for (let i = 0; i < 4; i++) { L.move(p, p.fdx * a, p.fdz * a, p.r); if (p.layer === 'surface') this.evs.keep(p, CAR, p.r); }
      p.py = 0.85 * (1 - k) + Math.sin(k * Math.PI) * 0.6;
      if (p.flingT <= 0) { p.py = 0; p.vx = p.vz = 0; this.shake(0.2); this.S.stomp(); this.combat.burst(p.x, 0.15, p.z, 0x6b5a45, 8, p.layer, 2.5); }
      return;
    }
    // (v52) let go in mid-air without a throw (the King fell, or went below, with Purr in his claws): he drops
    if (p.py > 0 && p.pounceT <= 0) { p.dropV += 22 * dt; p.py -= p.dropV * dt; if (p.py <= 0) { p.py = 0; p.landT = 0.25; } }
    L.unstick(p, p.r, 0.1); // (v69: a car that parks right beside him moves him no further than it has to)
    p.maxHp = P.hp + 40 * U.core.health + TUNE.snack.hp * (this.st.vanSnacks || 0); // (v51, the owner's Health 300: 40 a level; 23 Dec: +10 a van snack)
    p.iframe = Math.max(0, p.iframe - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.pounceCd = Math.max(0, p.pounceCd - dt);
    p.fishT = Math.max(0, p.fishT - dt);
    p.nipT = Math.max(0, p.nipT - dt);
    if (p.zoomT > 0) { p.zoomCharge = Math.max(0, p.zoomCharge - dt * P.zoomiesCharge / P.zoomies); p.zoomT = (p.zoomCharge / P.zoomiesCharge) * P.zoomies; U.zoomTrail(dt); } // (v51) on: the bar drains (seconds left)
    // regen
    const regen = 0.6 * U.core.health + (this.dayFactor() ? P.regenDay : 0) + (this.st.time - p.lastHit > 5 ? 0.5 : 0);
    if (p.hp > 0) this.healPurr(regen * this.D.regen * dt);
    p.slowT = Math.max(0, p.slowT - dt); p.fleaT = Math.max(0, p.fleaT - dt);
    // (v51, 21 Dec) held by a net, a Volt Gun stun or Cryo Sludge ice: he can't move (pushing to move breaks the ice
    // 2.4 times faster); his weapons still fire
    if (p.trapT > 0) {
      p.trapT -= dt * (p.trapK === 'ice' && (I.move.x || I.move.z) ? 2.4 : 1);
      p.vx = p.vz = 0; p.speedNow = 0; I.consume('pounce');
      if (p.trapT <= 0) { p.trapT = 0; p.trapK = null; }
      this.walk(0, 0, dt); // (v70: but a big rat that comes down on him shoves him aside)
      return;
    }

    // dodge (Reflex). (v70) dash: held up by something round he doesn't make up for it in one jump to the far side of it
    const dash = (x, z) => { const a = x - p.x, b = z - p.z, f = Math.min(1, (17 * dt) / (hyp(a, b) || 1)); this.walk(a * f, b * f, dt); };
    if (p.dodgeT > 0) {
      p.dodgeT -= dt;
      const k = 1 - Math.max(0, p.dodgeT) / 0.22;
      dash(p.dodgeFrom.x + (p.dodgeTo.x - p.dodgeFrom.x) * k, p.dodgeFrom.z + (p.dodgeTo.z - p.dodgeFrom.z) * k);
      if (p.dodgeT <= 0 && p.dodgeBack) { p.springT = 0.3; p.springFrom = { x: p.x, z: p.z }; }
      return;
    }
    if (p.springT > 0) {
      p.springT -= dt;
      const k = 1 - Math.max(0, p.springT) / 0.3;
      dash(p.springFrom.x + (p.dodgeBack.x - p.springFrom.x) * k, p.springFrom.z + (p.dodgeBack.z - p.springFrom.z) * k);
      if (p.springT <= 0) p.dodgeBack = null;
      return;
    }

    // pounce
    if (p.pounceT > 0) {
      p.pounceT -= dt;
      const sp = P.pounceDist / P.pounceTime;
      const k = 1 - Math.max(0, p.pounceT) / P.pounceTime, vx = p.pdx * sp * dt, vz = p.pdz * sp * dt;
      p.py = Math.sin(k * Math.PI) * 1.25;
      const air = k < 0.7 && p.py > 0.3; this.walk(vx, vz, dt, air, air); // (over the bins and hydrants, but up and down beside them, and round a lamp post)
      if (p.pounceT <= 0) { p.py = 0; this.pounceLand(); }
      return;
    }
    // (v51) sliding on a Grease Trap: he can't steer or stop until he's off the far side (up to 1.2 s); a pounce gets
    // him out
    if (p.slideT > 0) {
      p.slideT -= dt;
      this.walk(p.sdx * dt, p.sdz * dt, dt);
      p.vx = p.sdx; p.vz = p.sdz; p.speedNow = hyp(p.sdx, p.sdz); p.walkPhase += p.speedNow * dt * 1.2;
      p.yaw += angDiff(p.yaw, Math.atan2(p.sdx, p.sdz)) * Math.min(1, dt * 10);
      const s = p.slick;
      if (!s || s.dead || dist2(p.x, p.z, s.x, s.z) > (s.R + 0.15) * (s.R + 0.15)) p.slideT = 0;
      if (I.consume('pounce') && p.pounceCd <= 0) { p.slideT = 0; this.startPounce(); }
      if (p.slideT <= 0) { p.slideT = 0; p.slick = null; }
      return;
    }
    // (v49) clearing the snow off a grate before climbing down (winter.js): he stands still, facing it
    if (__XMAS__ && this.winter.job) { p.vx = p.vz = 0; p.speedNow = 0; p.yaw += angDiff(p.yaw, this.winter.job.a) * Math.min(1, dt * 14); I.consume('pounce'); I.consume('zoomies'); return; }
    if (I.consume('pounce') && p.pounceCd <= 0) this.startPounce();
    if (I.consume('zoomies')) { // (v51, the owner's rule) on and off at will, while the bar has charge
      if (p.zoomT > 0) { p.zoomT = 0; this.toast('ZOOMIES OFF'); }
      else if (p.zoomCharge >= 0.5) { p.zoomT = (p.zoomCharge / P.zoomiesCharge) * P.zoomies; p.fleaT = p.biteT = 0; this.S.meow(1.4); this.toast('ZOOMIES!', 'good'); }
      else this.toast('Zoomies bar empty: defeat rats, eat catnip or a snack');
    }

    // walk / run
    let spd = P.speed * (p.zoomT > 0 ? 1.5 : 1) * (p.nipT > 0 ? 1.08 : 1) * (p.dazeT > 0 ? 0.55 : 1) * (1 - 0.1 * Math.min(3, p.clung));
    if (p.layer === 'sewer' && L.inCanal(p.x, p.z)) spd *= 0.65;
    if (this.combat.inGlueAt(p.x, p.z, p.layer)) spd *= 0.9;
    if (p.slowT > 0) spd *= 0.6; // (v51) sludge
    if (p.fleaT > 0) spd *= 0.8; // (v51) scratching at fleas
    const mx = I.move.x, mz = I.move.z;
    const ax = mx * spd, az = mz * spd;
    p.vx = damp(p.vx, ax, mx || mz ? 14 : 18, dt);
    p.vz = damp(p.vz, az, mx || mz ? 14 : 18, dt);
    this.walk(p.vx * dt, p.vz * dt, dt, mx || mz);
    if (p.layer === 'surface') this.offSteel(p, p.r, 4 * dt);
    const sp2 = hyp(p.vx, p.vz);
    if (sp2 > 0.6) p.yaw += angDiff(p.yaw, Math.atan2(p.vx, p.vz)) * Math.min(1, dt * 14);
    p.walkPhase += sp2 * dt * 2.2;
    p.speedNow = sp2;
  }

  startPounce() {
    const p = this.purr, P = TUNE.purr;
    let dx = this.I.move.x, dz = this.I.move.z;
    // auto-aim at the nearest thief carrying loot, if one is close
    const thief = this.rats.nearestCarrier(p.x, p.z, 8.5, p.layer);
    if (thief) { dx = thief.x - p.x; dz = thief.z - p.z; }
    else if (this.settings.mouseAim && this.aim && this.aim.ok) { dx = this.aim.x - p.x; dz = this.aim.z - p.z; }
    if (!dx && !dz) { dx = Math.sin(p.yaw); dz = Math.cos(p.yaw); }
    const l = hyp(dx, dz) || 1;
    let travel = P.pounceDist;
    if (thief) travel = Math.min(P.pounceDist, hyp(thief.x - p.x, thief.z - p.z) + 0.4);
    p.pdx = (dx / l) * (travel / P.pounceDist); p.pdz = (dz / l) * (travel / P.pounceDist);
    p.yaw = Math.atan2(dx, dz);
    p.pounceT = P.pounceTime; p.pounceCd = P.pounceCd; p.iframe = Math.max(p.iframe, P.pounceTime + 0.1);
    p.fleaT = p.biteT = 0; // (v51) a pounce shakes the fleas off
    this.S.hiss();
  }
  pounceLand() {
    const p = this.purr, P = TUNE.purr;
    p.landT = 0.25;
    this.shake(0.12);
    const hits = this.enemiesNear(p.x, p.z, P.pounceR, p.layer, []);
    for (const e of hits) if (this.sight.see(p.x, p.z, e.x, e.z, p.layer, false)) this.damageEnemy(e, P.pounceDmg * (p.fishT > 0 ? 1.2 : 1), { stun: 1.1, knock: 4, fx: p.x, fz: p.z, pounce: true });
    this.combat.ring(p.x, p.z, P.pounceR, 0x00e5ff, 0.3, p.layer);
    this.rats.startle(p.x, p.z, p.layer, 4.5);
    this.up.onPounceLand(p.x, p.z);
    if (p.layer === 'surface') this.evs.strikeNear(p.x, p.z, 1.8, 'pounce');
  }

  updateRepair(dt) {
    const p = this.purr, T = TUNE.relay;
    let rep = null;
    if (p.layer === 'surface' && p.pounceT <= 0) {
      for (const r of this.relays) {
        if (!r.alive || r.hp >= T.maxHp) continue;
        if (dist2(p.x, p.z, r.x, r.z) < T.ringR * T.ringR) { rep = r; break; }
      }
    }
    if (p.dodgeBack) rep = p.repairing;
    p.repairing = rep;
    this.S.purr(!!rep && this.mode === 'play');
    if (rep) {
      const before = rep.hp;
      rep.hp = Math.min(T.maxHp, rep.hp + T.repair * dt);
      if (before < 80 && rep.hp >= 80) { this.relaysDirty = true; this.toast(`${rep.label} broadcasting`, 'good'); }
      if (rep.hp >= T.maxHp && before < T.maxHp) { rep.full = true; this.relaysDirty = true; this.up.onRelayFull(rep); }
      if (Math.floor(before / 10) !== Math.floor(rep.hp / 10)) this.relaysDirty = true;
    }
  }

  // ------------------------------------------------------------ pickups
  updateItems(dt) {
    const p = this.purr, s = this.st;
    // catnip: daytime growth in the backyards
    if ((s.phase === 'day' || s.phase === 'dawn') && this.items.catnip.length < 10 && Math.random() < dt * 0.5) {
      const z = pick(this.W.catnipZones);
      for (let k = 0; k < 6; k++) {
        const x = rand(z[0], z[2]), zz = rand(z[1], z[3]);
        if (this.surf.free(x, zz, 0.6) && !isRoad(x, zz) && !(this.solid || []).some((q) => dist2(x, zz, q[0], q[1]) < q[2] * q[2])) { this.items.catnip.push({ x, z: zz, t: 0, ph: Math.random() * 6 }); break; }
      }
    }
    for (const c of this.items.catnip) {
      c.t += dt;
      if (p.layer === 'surface' && dist2(p.x, p.z, c.x, c.z) < 0.8) {
        c.dead = true; s.catnip++; s.catnipEaten++;
        this.addPoints(this.D.earn[1]); this.healPurr(8); p.nipT = 6; this.zoomUp();
        this.S.pickup(); this.combat.popText(c.x, c.z, '+CATNIP', '#00ff88');
        if (s.catnipEaten === 1) this.hint('Catnip: +upgrade points, a short fire-rate rush and a third of the Zoomies bar.');
      }
    }
    this.items.catnip = this.items.catnip.filter((c) => !c.dead);

    // fish & cheese, or a snack, on the porches of cleared houses, beside the door (v62; it was the driveway)
    for (const h of this.houses) {
      if (!h.cleared) continue;
      h.fishCd -= dt;
      if (h.fishCd <= 0 && !this.items.fish.some((f) => f.house === h)) {
        h.fishCd = TUNE.house.fishCd;
        const f = { kind: h.snack ? 'snack' : 'fish', food: true, house: h, x: h.doorstep.x + (h.template === 1 ? 0.6 : 0.95) * h.facing, z: h.front + (h.template === 1 ? 1 : 1.3) * h.facing, carrier: null };
        f.mesh = this.itemMesh(f.kind);
        this.items.fish.push(f);
        this.rats.lootDirty = true;
      }
    }
    for (const f of this.items.fish) {
      if (p.layer === 'surface' && dist2(p.x, p.z, f.x, f.z) < 0.9 && f.kind === 'snack') { f.dead = true; this.freeItem(f); this.snack(f.x, f.z); this.rats.lootDirty = true; }
      else if (p.layer === 'surface' && dist2(p.x, p.z, f.x, f.z) < 0.9) {
        f.dead = true; this.freeItem(f); s.fishEaten++;
        this.healPurr(TUNE.house.fishHeal); p.fishT = 10;
        this.S.pickup(); this.S.meow(1.2);
        this.combat.popText(f.x, f.z, 'FISH & CHEESE', '#ffd000');
        this.rats.lootDirty = true;
      }
    }
    this.items.fish = this.items.fish.filter((f) => !f.dead);

    // deliveries returning home after a rescue
    for (const d of this.items.deliveries) {
      if (d.fly > 0) {
        d.fly += dt * 1.6;
        const k = Math.min(1, d.fly);
        d.x += (d.home.x - d.x) * Math.min(1, dt * 5); d.z += (d.home.z - d.z) * Math.min(1, dt * 5);
        d.y = Math.sin(k * Math.PI) * 1.2 + PORCH * k; // (v51: on the porch's deck, not 10 cm into it)
        if (k >= 1) { d.fly = 0; d.x = d.home.x; d.z = d.home.z; d.y = PORCH; this.rats.lootDirty = true; }
      }
    }

    // scrap coins: magnet to Purr
    for (const c of this.items.scrap) {
      c.t += dt;
      if (c.vy !== undefined) { c.y += c.vy * dt; c.vy -= 18 * dt; c.x += c.vx * dt; c.z += c.vz * dt; if (c.y <= 0) { c.y = 0; c.vy = undefined; } }
      if (c.layer === p.layer) {
        const d2 = dist2(p.x, p.z, c.x, c.z);
        // full pockets (two relays' worth): coins stay put until some scrap is spent
        const full = this.st.scrap >= TUNE.relay.scrapMax;
        if (d2 < 2.8 * 2.8 && c.t > 0.25 && !full) { const d = Math.sqrt(d2) || 1; c.x += ((p.x - c.x) / d) * dt * 14; c.z += ((p.z - c.z) / d) * dt * 14; }
        if (d2 < 0.35) {
          if (!full) { c.dead = true; this.addScrap(c.v); this.S.scrap(); }
          else if (this.time > (this.fullT || 0)) { this.fullT = this.time + 3; this.combat.popText(p.x, p.z, 'SCRAP FULL', '#5ff3ff'); }
        }
      }
      if (c.t > 45) c.dead = true;
    }
    this.items.scrap = this.items.scrap.filter((c) => !c.dead);
  }
  // (v51, the owner's snacks and catnip) a third of the Zoomies bar, or all of it (while Zoomies are on, they last longer)
  zoomUp(full = false) { const p = this.purr, P = TUNE.purr; p.zoomCharge = full ? P.zoomiesCharge : Math.min(P.zoomiesCharge, p.zoomCharge + P.zoomiesCharge / 3); if (p.zoomT > 0) p.zoomT = (p.zoomCharge / P.zoomiesCharge) * P.zoomies; }
  // Purr eats a snack: the van's of the day, or one a home left out instead of Fish & Cheese. Either fills the whole Zoomies
  // bar (the owner's rules, v53 and v54). The van's, one a day, also heals him fully and makes him tougher for the rest of
  // the run: +10 max health and +5 armor (5% less damage), for the first five. A home's heals what Fish & Cheese heals.
  snack(x, z, van = false) {
    const s = this.st, T = TUNE.snack, up = van && (s.vanSnacks || 0) < T.ups;
    if (up) { s.vanSnacks = (s.vanSnacks || 0) + 1; this.purr.maxHp += T.hp; }
    this.zoomUp(true); this.healPurr(van ? 1e4 : TUNE.house.fishHeal);
    s.snacks = (s.snacks || 0) + 1;
    this.S.pickup(); this.S.meow(1.3); this.combat.popText(x, z, up ? '+10 HP · +5 ARMOR' : '+SNACK', '#ff9be0');
    if (s.snacks === 1) this.hint("Just reminding you, Purr: make sure you grab a Mesh snack every day from the van's mini fridge. The nanites inside will strengthen your tissue and repair any wounds a bit faster.");
    if (van) this.story.talk('snack', { now: 1 });
  }
  dropScrap(x, z, n, layer) {
    if (this.end.war.on) return; // (v61: nothing left to build in the last fight)
    // no more shards on the ground than can be drawn, with room left for scrap builds in flight (the oldest go first)
    const S = this.items.scrap, over = S.length + n - (this.scrapInst.max - 20);
    if (over > 0) S.splice(0, over);
    for (let i = 0; i < n; i++) S.push({ x, z, y: 0.2, vx: rand(-2, 2), vz: rand(-2, 2), vy: rand(3, 5), t: 0, v: 1, layer, rx: rand(-0.7, 0.7), rz: rand(-0.7, 0.7) });
  }

  // ------------------------------------------------------------ main update
  update(dt) {
    const s = this.st, I = this.I;
    this.time += dt;
    setAnimTime(this.time);
    if (this.opening && this.opening++ > 1) this.outOfVan();
    if (this.end.war.on) this.lastFight(dt);
    else if (this.mode === 'play') {
      s.time += dt;
      s.phaseT += dt;
      if (s.phaseT >= this.phaseLen()) this.nextPhase();
      this.updatePurr(dt);
      this.updateVan(dt);
      if (this.lostNodes.length) this.updateLostNodes();
      if (this.headsets.length) this.updateHeadsets(dt);
      this.updateRepair(dt);
      this.updateItems(dt);
      this.rats.update(dt);
      this.evs.update(dt); this.updateSteel(dt); this.story.update();
      this.combat.update(dt);
      this.royals.update(dt);
      this.arsenal.update(dt); this.gates.update(dt);
      this.nests.update(dt); this.tower.update(dt); this.gifts.update(dt); this.meet.update();
      this.up.update(dt);
      for (const r of this.relays) {
        r.attackT = Math.max(0, r.attackT - dt);
        const was = r.popT;
        r.popT = Math.min(1, r.popT + dt * 1.6);
        const c = r.cube;
        if (c) { // kit cube: lands, then unfolds into the mast
          const col = PAL.cyan;
          if (was < -0.62 && r.popT >= -0.62 && !c.kit) this.combat.burst(r.wx + 0.1, r.wy, r.wz + 0.1, col, 10, 'surface', 2.5);
          if (was < 0 && r.popT >= 0) { this.combat.burst(r.wx + 0.1, r.wy, r.wz + 0.1, col, 18, 'surface', 4); this.combat.ring(r.x, r.z, 2.3, col, 0.55, 'surface'); this.S.build(); this.relaysDirty = true; if (r.hp >= TUNE.relay.maxHp) this.up.onRelayFull(r); } // (v51: a new node is full: Zap Mat perk)
          if (r.popT >= 0.4) r.cube = null;
        }
        if (r.alive && r.hp <= 0) this.relayDestroyed(r);
      }
      this.coverT -= dt;
      if (this.coverT <= 0 || this.relaysDirty) { this.coverT = 0.25; this.relaysDirty = false; this.updateCoverage(false); }
      s.signalSum += s.signal * dt; s.signalN += dt;
      // dead zones underground
      if (this.purr.layer === 'sewer') {
        this.hasSignal = this.ladders.some((l) => this.grates[l.id].signal >= TUNE.house.clearAt && dist2(this.purr.x, this.purr.z, l.x, l.z) < 8 * 8);
      } else this.hasSignal = true;
      // blackout: every relay down at once; mesh offline: no relay can reach the Hub for too long. Neither ends the run
      // once the five nights are held: the finale is fought below and nothing attacks the mesh any more.
      const fin = s.phase === 'finale' && !s.endless;
      // v51: a peer needs another peer, so the town goes silent when fewer than two houses have a working node (standing
      // and not jammed); then there are D.offline seconds to fix it. (Losing every node no longer ends the run at once.)
      // (v58) a finished rats' relay silences them all: then it is D.tower seconds to bring it down
      const boom = this.silence, lim = boom ? this.D.tower : this.D.offline;
      if (!fin && (boom || this.relays.filter((r) => r.alive && !r.jammed).length < TUNE.relay.quietMin)) {
        const before = s.offlineT;
        s.offlineT += dt;
        const k = this.relays.find((r) => r.alive && r.jammed) || this.relays.find((r) => !r.alive);
        if (before === 0 && !boom) {
          this.S.relayDown();
          this.hint(k && k.alive ? `Jammers have silenced the town. Clear them within ${this.D.offline} s!` : `The town has gone silent: fewer than two houses have a working node. Rebuild one within ${this.D.offline} s!`, { prio: 3, force: true });
        }
        if (k && !boom && Math.floor(before) !== Math.floor(s.offlineT)) this.incident(k.x, k.z, 'surface', 'relay');
        const left = lim - s.offlineT;
        if (left <= 10 && Math.ceil(left) !== Math.ceil(left + dt) && Math.ceil(left) % 5 === 0) this.toast(`TOWN SILENT · ${Math.ceil(left)}s`, 'bad');
        if (s.offlineT > lim) this.gameOver('Cheddarford went silent, and the rats moved into the houses.');
      } else s.offlineT = 0;
      for (const inc of this.incidents) inc.t -= dt;
      this.incidents = this.incidents.filter((i) => i.t > 0);
      this.S.ambience(dt, this.purr.layer === 'sewer' ? 'sewer' : this.isNight() ? 'night' : 'day');
      if (I.consume('ctx')) this.doContext();
      if (I.consume('melt')) this.gates.press();
      if (I.consume('bomb')) this.toggleBomb();
      for (let i = 0; i < 5; i++) if (I.consume(`i${i + 1}`)) this.up.useBelt(i);
      if (I.consume('aim')) { this.settings.mouseAim = !this.settings.mouseAim; this.toast(`${this.settings.mouseAim ? 'Mouse aim' : 'Auto-aim'} ON (${I.name('aim')})`); }
    } else if (this.mode === 'outro') {
      this.combat.update(dt * 0.5);
    }
    if (I.consume('zoomIn')) this.setZoom(this.settings.zoom / 1.12);
    if (I.consume('zoomOut')) this.setZoom(this.settings.zoom * 1.12);
    if (I.consume('cam')) this.cycleCam();
    // turn the camera around Purr (wheel-drag / sideways swipe / right-side touch drag, or hold Z / X) and tilt it,
    // unless the player has locked the camera
    const tl = I.takeTilt(), yw = I.takeYaw() + ((I.keys.has(I.map.turnL) ? 1 : 0) - (I.keys.has(I.map.turnR) ? 1 : 0)) * 1.8 * dt;
    if (this.settings.camLock) {
      if ((tl || yw) && this.mode === 'play' && this.time > (this.lockTipT || 0)) { this.lockTipT = this.time + 6; this.toast(`Camera locked: press ${I.name('camlock')} or click the lock to turn it`); } // phones never get here: with the lock on, a drag moves Purr
    } else {
      if (tl) this.setTilt(this.settings.tilt + tl);
      if (yw) this.setYaw(this.settings.yaw + yw);
    }
    this.lightPhase(dt);
    this.animate(dt);
  }
  // (v61) The last fight (stand.js): Purr, the rats and the weapons, nothing else of the game. It goes on behind the report.
  lastFight(dt) {
    const s = this.st, I = this.I, W = this.end.war, m = this.mode; this.mode = 'play'; s.time += dt; s.phaseT = 60;
    W.update(dt); this.updatePurr(dt); this.updateItems(dt); if (!W.calm) this.rats.update(dt); this.combat.update(dt); this.arsenal.update(dt); this.S.ambience(dt, 'night');
    if (I.consume('bomb')) this.toggleBomb(); for (let i = 0; i < 5; i++) if (I.consume(`i${i + 1}`)) this.up.useBelt(i);
    this.mode = m;
  }
  toggleBomb() {
    this.settings.bombMode = this.settings.bombMode === 'throw' ? 'plant' : 'throw';
    this.toast(`Antimatter: ${this.settings.bombMode.toUpperCase()}`);
  }
  setZoom(z) { this.settings.zoom = clamp(z, 0.7, CAMS[CAMS.length - 1][1]); this.R.zoom = this.settings.zoom; }
  // extra camera pitch on top of the height's own angle (radians): positive looks more straight down
  setTilt(t) { this.settings.tilt = clamp(t, 0.045 - this.R.slope, 0.62); this.R.tilt = this.settings.tilt; } // (v78: down to Purr's height)
  // camera turn around Purr (radians on top of the diagonal view), kept within one turn
  setYaw(y) { this.settings.yaw = Math.atan2(Math.sin(y), Math.cos(y)); this.R.yawOff = this.settings.yaw; }
  // back to the plain diagonal view, unless the camera is locked (then height changes keep the player's angle)
  straighten() { if (!this.settings.camLock) { this.setTilt(0); this.setYaw(0); } }
  // Camera button / C: step up through Near, Mid, Far, High and Top, then back to Near.
  cycleCam() {
    const z = this.settings.zoom, next = CAMS.find((c) => c[1] > z + 0.02) || CAMS[0];
    this.setZoom(next[1]); this.straighten();
    this.toast(`CAMERA · ${next[0].toUpperCase()}`);
  }

  gameOver(reason, cause = 'mesh') {
    if (this.mode !== 'play') return;
    this.st.cause = cause;
    this.st.over = true;
    this.ui.q.length = 0; this.ui.cur = null; // Purr's last line alone, then the report (v52: without that line too; the report waited up to 12 s for old messages)
    this.mode = 'over';
    this.story.talk(cause === 'mesh' ? 'lost' : 'fell', { now: 1 });
    this.S.purr(false);
    this.S.roar();
    this.ui.showRank(this.result(false, reason));
  }
  win() {
    this.st.won = true;
    this.mode = 'rank';
    this.ui.showRank(this.result(true));
  }
  result(won, reason = '') {
    const s = this.st;
    const avg = s.signalN ? s.signalSum / s.signalN : 0;
    const score = Math.round((this.end.war.on ? this.end.war.k0 : s.kills) * 2 + s.saved * 25 + s.thanks * 15 + s.relaysBuilt * 30 + s.peakCleared * 20 + avg * 600 + s.bossesDown * 400 + (won ? 1500 : 0) - s.stolen * 15 - s.relaysLost * 10);
    // (v76, the owner) five ranks, A the best, each with its own minimum (a quick run needs less); after a fall C at best
    const rank = 'ABCDE'[Math.max(won ? 0 : 2, RANKS.filter((v) => score < v * (this.quick ? RANKS.quick : 1)).length)];
    return { won, reason, cause: s.cause, score, rank, phase: s.phase, retries: s.retries || 0, time: s.time, kills: s.kills, saved: s.saved, stolen: s.stolen, eaten: s.eaten, relaysBuilt: s.relaysBuilt, relaysLost: s.relaysLost, towers: s.towers, headsets: s.headsets, cleared: s.peakCleared, avg, catnip: s.catnipEaten, bosses: s.bossesDown, cycle: s.cycle, endless: s.endless };
  }
  // (v76, the owner) RETRY DAY, on Rookie and Normal: after a fall on one of the five days or nights that day once more. The page keeps its morning (nothing is stored):
  // what has been counted, the nodes with their health, the nests. What Purr has won stays his: upgrades, beaten Royals, headsets, key halves.
  keepMorning() { this.morning = [{ ...this.st }, this.relays.filter((r) => r.alive).map((r) => [r.h, r.hp]), this.nests.list.map((n) => ({ ...n }))]; }
  retryDay() {
    const p = this.purr, [m, nodes, nests] = this.morning, { time, layer, headsets, hs4, key, kidsDown, bossesDown, retries } = this.st;
    this.st = { ...m, time, layer, headsets, hs4, key, kidsDown, bossesDown, retries };
    for (const r of this.rats.list) r.dead = true;
    this.rats.reset(); this.royals.home(); this.tower.clear(); this.lostNodes = []; this.incidents = [];
    this.story.late = this.story.late.filter((q) => !/^(relay|dusk|night)/.test(q[0])); // (talks of that evening which were still waiting: they come again with it)
    for (const it of this.items.deliveries) this.freeItem(it); this.items.deliveries.length = 0;
    this.nests.list.forEach((n, i) => { Object.assign(n, nests[i]); n.m.root.visible = !n.dead; n.m.root.position.set(n.x, 0, n.z); }); this.nests.killed = 0;
    for (const [h, hp] of nodes) { const r = h.node || this.addRelay(h, hp, true); r.alive = true; r.gone = false; r.hp = Math.max(r.hp, hp); }
    if (p.layer !== 'surface') this.swapLayer('surface', 0);
    p.x = START[0]; p.z = START[1]; p.yaw = Math.PI / 2; // at the roundabout
    this.surf.grid.a.set(this.baseGrid); this.evs.reset(); this.spawnDeliveries(); // everybody is at home again, and the grocer comes
    this.relaysDirty = true; this.updateCoverage(true); this.R.follow(p.x, p.z, 0, true); this.ui.dip();
    this.toast(`DAY ${m.cycle}`, 'phase');
  }
  retry() {
    const s = this.st, p = this.purr;
    s.over = false; s.retries = (s.retries || 0) + 1; s.offlineT = 0; s.blackoutT = 0;
    this.freePurr(1); this.arsenal.reset(); this.mode = 'play';
    if (s.phase !== 'finale') this.retryDay(); else this.retryFinale();
    p.hp = p.maxHp; p.iframe = 3; // (v52: nothing he was caught in follows him into the second round)
  }
  retryFinale() {
    const p = this.purr;
    for (const r of this.rats.list) if (!r.dead && r.layer === 'sewer' && dist2(r.x, r.z, p.x, p.z) < 12 * 12) { r.dead = true; }
    this.royals.retryFinale();
    this.toast('THE ROYALS RISE AGAIN', 'phase-bad');
    this.hint('Rebooting Purr… The Royals healed while you were down. Second round!', { force: true });
  }
  startEndless() {
    const s = this.st;
    this.mode = 'play';
    s.endless = true; s.phase = 'night'; s.phaseT = 0; s.cycle = TUNE.cycles;
    this.purr.hp = this.purr.maxHp; this.freePurr(1);
    this.headsets = []; // (v52: the good rats have theirs back; they flew to Purr again, "Items 6/5")
    if (this.purr.layer !== 'surface') this.swapLayer('surface', 0);
    this.R.cinematic = null; this.end.reset(); this.ui.cinematic(false);
    this.toast('ENDLESS NIGHT', 'phase-bad');
    this.say('MESH', 'Endless Night: waves keep growing. Hold the mesh as long as you can.');
  }

  // (v58) The houses' steel (houses.js armour): it comes up out of the ground at sunset, and by day when rats come close, and sinks
  // again when it is light and none has been near for a while. Nobody walks into it: offSteel keeps Purr and the rats
  // that hug a wall in front of the plates (r: how wide they are; at most `max` m a frame).
  updateSteel(dt) {
    const dark = this.isNight() || this.silence, p = this.purr;
    for (const h of this.houses) {
      const calm = this.evs.quiet(h, h.x, h.z, dt), want = dark ? this.st.phase !== 'sunset' || this.st.phaseT > 2 + (h.id * 0.37) % 3 : !calm;
      if (want !== h.shut) { h.shut = want; if (p.layer === 'surface' && dist2(p.x, p.z, h.x, h.z) < 600) this.S.shutter(); }
      h.steelK = clamp(h.steelK + (want ? dt : -dt) / 1.1, 0, 1);
      if (dark && this.st.phaseT > 5 && p.layer === 'surface') this.story.talk('steel', { soon: 1 });
      h.steel.visible = h.steelK > 0; h.steel.position.y = (h.steelK * h.steelK * (3 - 2 * h.steelK) - 1) * 2.7;
    }
  }
  offSteel(e, r, max) {
    const c = Math.round((e.x + 58) / 20), q = Math.round((e.z + 51) / 34), h = c < 0 || c > 6 || q < 0 || q > 3 ? null : this.houses[q * 7 + c];
    if (!h || h.steelK < 0.4) return;
    const dx = e.x - h.x, dz = e.z - h.z, ax = 6.35 + r - Math.abs(dx), az = 5.35 + r - Math.abs(dz);
    if (ax <= 0 || az <= 0) return;
    if (ax < az) { if (dx < 0 || dz < 3.5) e.x += Math.sign(dx) * Math.min(ax, max); }
    else if (dz * h.facing < 0 || Math.abs(dx + 2.6 * h.facing) > 1.2) e.z += Math.sign(dz) * Math.min(az, max);
  }
  // ------------------------------------------------------------ animation & per-frame visuals
  // Which houses hide Purr from the camera: lines from the camera to his feet, middle and head against each house's
  // wall, roof and porch-roof boxes. Walls or roof in the way: the hole goes right through the house (mode 1);
  // only a porch roof in the way (High and Top cameras): just the porch roof in front of him (mode 2). Eased in and out.
  updateHoles(dt) {
    const c = this.R.camera.position, p = this.purr, play = this.mode === 'play' && !this.R.cinematic, live = play && p.layer === 'surface';
    const ease = (k, want) => { k.value = damp(k.value, want, 9, dt); if (Math.abs(k.value - want) < 0.01) k.value = want; };
    // only houses near the line from the camera to Purr (in plan) can stand in the way
    const sx = c.x - p.x, sz = c.z - p.z, sl = sx * sx + sz * sz || 1;
    for (const h of this.houses) {
      let main = false, porch = false;
      const t = Math.max(0, Math.min(1, ((h.x - p.x) * sx + (h.z - p.z) * sz) / sl)), ex = p.x + sx * t - h.x, ez = p.z + sz * t - h.z;
      if (live && ex * ex + ez * ez < 15 * 15) for (const y of HOLE_Y) {
        if (segBox(c.x, c.y, c.z, p.x, y, p.z, h.box.wall) || segBox(c.x, c.y, c.z, p.x, y, p.z, h.box.roof)) { main = true; break; }
        if (segBox(c.x, c.y, c.z, p.x, y, p.z, h.box.porch)) porch = true;
      }
      const want = main || porch ? 1 : 0;
      ease(h.cut.on, want);
      if (want) h.cut.mode.value = main ? 1 : 2;
    }
    // sewers: the walls and the ground between the tunnels hide Purr when he stands close behind them
    ease(this.sewCut.on, play && p.layer === 'sewer' && this.sewerHides(c, p) ? 1 : 0);
  }
  // Does solid ground (up to the wall tops) or a cistern pillar lie on a line from the camera to Purr's feet, middle
  // or head? Walked from Purr towards the camera in 0.25 m steps, only below the wall tops (v78: all the way to a camera that is tilted down below them).
  sewerHides(c, p) {
    const g = this.sew.grid, gm = this.sew.gateMask, H = this.sewH;
    for (const y of HOLE_Y) {
      const t1 = c.y > H ? (H - y) / (c.y - y) : 1, n = Math.ceil((hyp(c.x - p.x, c.z - p.z) * t1) / 0.25);
      for (let k = 1; k <= n; k++) {
        const t = (k / n) * t1, x = p.x + (c.x - p.x) * t, z = p.z + (c.z - p.z) * t;
        if (g.at(x, z) !== 0 && gm.at(x, z) !== 1) return true;
      }
      for (const b of this.pillarBox) if (segBox(c.x, c.y, c.z, p.x, y, p.z, b)) return true;
    }
    return false;
  }

  animate(dt) {
    const p = this.purr, M = this.purrM, R = this.R, U = this.up;
    const vis = this.settings.bigCreatures ? 1.5 : 1;
    R.tick(this.time);
    posePurr(this, M, dt); // (v52) purr.js: his whole body, from where his feet really go
    M.fur.u.uFill.value = 0.05 * R.winBoost;
    coatLayers(M, R.small ? 6 : [6, 10, 16][R.q], R.camera.position.distanceTo(M.root.position)); // (v52) his coat: 16 layers of hair on High, fewer on Medium, Low and phones
    // headset glow
    emissivePulse(M.glowM, PAL.cyan, this.hasSignal ? 0.8 : 3, this.hasSignal ? 1.7 : 0.4, this.hasSignal ? 2.8 : 1.4);
    // (v51) Fur Armor makes his hair longer and denser level by level, and at level 5 it glows a warm orange; Thunder
    // Fluff (Static Fur evolved) makes it bristle a little and flicker with the lightning's blue-white
    const tier = U.core.armor, zap = (U.weapons.static || 0) >= 6 ? 1 : U.weapons.static ? 0.4 : 0; // (v58: a charge runs through his fur from the first level on)
    FURSH.uFurSh.value.set(0.13 * tier + 0.2 * zap, 0.1 * tier, tier >= 5 ? 1 + 0.15 * Math.sin(this.time * 2.2) : 0, zap);
    const br = !!U.weapons.shuriken; if (M.bracelets[0].visible !== br) for (const b of M.bracelets) b.visible = br; // (v51) wrist launchers
    if (!U.core.reflex) M.pipMat.color.set(0x2a4a55); else M.pipMat.color.set(PAL.cyan).multiplyScalar(p.dodgeT > 0 ? 9 : 3); // (v51, 23 Dec) always on; it flares as he dashes
    M.root.visible = p.dodgeT <= 0 || Math.floor(this.time * 30) % 2 === 0;
    R.purrLight.position.set(p.x, 2.4 + p.py, p.z + 0.6);
    const pr = this.purrRing;
    const film = this.mode === 'outro' || this.mode === 'rank' || (this.mode === 'play' && !!R.cinematic); // (v60: no rings, bars and discs in the ending's pictures)
    pr.position.set(p.x, 0.12, p.z); pr.visible = !film;
    pr.scale.setScalar((0.7 + (p.pounceT > 0 ? 0.25 : 0)) * vis);
    pr.material.opacity = (this.st.layer === 'sewer' ? 0.6 : 0.3 + 0.45 * R.winBoost) * (p.hurtT > 0 ? 0.3 : 1);
    pr.material.color.set(p.hurtT > 0 ? PAL.red : p.zoomT > 0 ? PAL.orange : PAL.cyan);
    pr.scale.multiplyScalar(Math.max(1, R.zoom * 0.8)); // keep Purr easy to find from the high cameras
    if (this.opening) { M.root.position.set(VAN.x + 0.42, 0.96, VAN.z + 0.98); M.root.rotation.set(0, 0.1, 0); M.root.visible = true; }
    // the van: doors swing / slide open with the bay Purr stands in, the bay marks light up, the roof beacon blinks
    // after dark and flares when he loads
    const V = this.van, ease = (k) => k * k * (3 - 2 * k), er = ease(V.rearT || 0), es = V.sideT || 0;
    V.rear[0].rotation.y = er * 1.9; V.rear[1].rotation.y = -er * 1.9;
    V.side.position.set(1.03 + 0.07 * Math.min(1, es * 4), 0, -0.475 - 1.33 * ease(Math.max(0, (es - 0.25) / 0.75)));
    { const f = ease(Math.max(V.rearT || 0, es)); V.fridgeDoor.rotation.y = f * 1.9; V.fridgeMat.color.setRGB(0.86, 0.95, 1).multiplyScalar(0.02 + f * 0.62); V.snackIn.visible = this.st.snackDay !== this.st.cycle; } // (v51) the snack fridge opens with the doors
    V.bayMat.color.setRGB(0, 0.9, 1).multiplyScalar((V.inBay ? 2.2 : 0.55 + 0.25 * Math.sin(this.time * 2.4)) * (this.st.layer === 'surface' ? 1 : 0));
    this.vanOpen = Math.max(0, (this.vanOpen || 0) - dt);
    const vb = this.isNight() || this.st.phase === 'sunset' ? (Math.sin(this.time * 6) > 0.2 ? 3.2 : 0.25) : 0.6;
    this.van.beaconMat.color.setRGB(1, 0.62, 0.12).multiplyScalar(vb + this.vanOpen * 3);

    // v51: the help signs: a glowing outline on the wall of every house without a working node, brighter on the one
    // whose spot Purr is close enough to BUILD at
    const SP = this.spotInst, nh = this.mode === 'play' && p.layer === 'surface' && !this.end.war.on ? this.nodeHouse() : null;
    SP.begin();
    if (this.st.layer === 'surface') for (const h of this.houses) {
      const r = h.node;
      if (r && (r.alive || r.cube)) continue;
      const i = SP.push(h.wx + NODE_FACE.z, TUNE.relay.spot.y, h.wz, Math.PI / 2 + NODE_FACE.ry, NODE_FACE.s);
      SP.color(i, PAL.cyan, h === nh ? 2.4 + 0.8 * Math.sin(this.time * 6) : 0.75 + 0.3 * Math.sin(this.time * 2.2 + h.id));
    }
    SP.end();

    // nodes: the box on the wall (crooked and dark once broken), its status light, health bar and repair ring
    for (const r of this.relays) {
      const m = r.m;
      // while its cube is still flying or unpacking, the new node isn't shown yet (a broken box stays until then)
      const up = r.alive && r.popT >= 0, broken = !up && !r.gone && (!r.alive || !!r.cube?.wreck);
      m.ring.visible = m.barG.visible = up && !film;
      m.unit.visible = up || broken;
      m.barG.rotation.y = R.yaw; // health bar keeps facing the camera as it turns
      if (!up) { // a broken node hangs crooked and dark on its bracket and spits a spark now and then
        if (broken) {
          m.body.rotation.z = 0.55; m.body.position.y = -0.1; m.unit.scale.setScalar(1);
          // (v51, 22 Dec, add-on 4) ... but the mesh keeps a very low, interrupted signal: two or three faint blips
          // every few seconds (a soft broken chirp when Purr is close)
          const c = this.weakSig(r);
          m.ledMat.color.set(PAL.cyan).multiplyScalar(c < 0.07 || (c > 0.16 && c < 0.21) || (r.id % 3 === 0 && c > 0.42 && c < 0.46) ? 0.9 : 0);
          if (Math.random() < dt * 0.8 && this.st.layer === 'surface') this.combat.burst(r.wx + 0.1, r.wy - 0.1, r.wz + 0.1, PAL.amber, 2, 'surface', 2);
        }
        continue;
      }
      m.unit.scale.setScalar(Math.min(1, 0.15 + 0.85 * easeBack(r.popT)));
      m.body.rotation.z = r.hp < 35 ? 0.1 : 0; m.body.position.y = 0;
      const col = r.jammed ? PAL.purple : !r.online ? 0x56606a : r.hp >= 80 ? PAL.cyan : r.hp >= 35 ? PAL.amber : PAL.red;
      emissivePulse(m.ledMat, col, r.attackT > 0 ? 6 : r.jammed ? 4 : 1, r.online ? 1.6 : 0.5, r.online ? 3.2 : 1.2);
      m.barMat.color.set(r.hp >= 80 ? PAL.cyan : r.hp >= 35 ? PAL.amber : PAL.red).multiplyScalar(1.6);
      // badly damaged boxes hang a little crooked and spark
      if (r.hp < 35 && Math.random() < dt * 3 && this.st.layer === 'surface') this.combat.burst(r.wx + 0.1, r.wy, r.wz + 0.1, PAL.amber, 3, 'surface', 3);
      m.bar.scale.x = Math.max(0.01, r.hp / 100);
      m.bar.position.x = -0.45 * (1 - r.hp / 100);
      const inside = p.repairing === r;
      // a relay inside a live nest's reach gets an orange ring: it takes extra damage until the nest is gone
      m.ringMat.color.set(inside ? PAL.green : r.jammed ? PAL.purple : r.nestMul > 1 ? 0xff6a2a : PAL.cyan).multiplyScalar(1.5);
      m.ringMat.opacity = inside ? 0.8 : r.hp < 100 ? 0.4 + 0.2 * Math.sin(this.time * 4) : 0.22 + 0.08 * Math.sin(this.time * 2 + r.id);
    }
    const WI = this.waveInst;
    WI.begin();
    for (const r of this.relays) {
      if (!r.alive && !r.gone && r.m.unit.visible && !r.cube && this.st.layer === 'surface') { // (v51, 22 Dec) a broken node's faint, broken ring
        const ph = this.weakSig(r) / 0.9;
        if (ph < 1) WI.color(WI.push(r.h.tx, r.wy + 0.8 * NODE_FACE.s + ph * 0.3, r.h.tz, 0, 0.12 + ph * 0.6, 0, 0, 0.12 + ph * 0.6, 0.3 + ph * 0.4, 0.12 + ph * 0.6), PAL.cyan, (1 - ph) * 0.55);
      }
      if (!r.alive || !r.online || r.jammed || r.popT < 1) continue;
      const k = r.hp >= 80 ? 1 : 0.35;
      for (let j = 0; j < 2; j++) { // rings rising off the antenna tip
        const ph = (this.time * 0.55 + j * 0.5 + r.id * 0.137) % 1, w = 0.12 + ph * 0.75;
        const i = WI.push(r.h.tx, r.wy + 0.92 * NODE_FACE.s + ph * 0.3, r.h.tz, 0, w, 0, 0, w, 0.35 + ph * 0.5, w);
        WI.color(i, PAL.cyan, (1 - ph) * 2.2 * k);
      }
    }
    WI.end();
    // (v51) dropped headsets: turning slowly over the ground, rings glowing
    {
      const [HB, HW] = this.hsInst;
      HB.begin(); HW.begin();
      for (const k of this.keyInst) for (const q of k) q.begin();
      this.keyRing.begin();
      for (const h of this.headsets) if (h.layer === this.st.layer) { const y = (h.y ?? 0.5) + Math.sin(this.time * 3 + h.kid) * 0.07, ry = this.time * 1.3, s = h.s || 2.4; for (const q of h.key ? this.keyInst[h.key - 1] : this.hsInst) q.push(h.x, y + (h.key ? 0.15 : 0), h.z, ry, s); }
      for (const h of this.headsets) if (h.key && h.layer === this.st.layer) { const ph = (this.time * 0.8 + h.key * 0.5) % 1; this.keyRing.color(this.keyRing.push(h.x, (h.y ?? 0.5) - 0.42, h.z, 0, 0.18 + ph * 0.32, 0, 0, 0.18 + ph * 0.32, 1, 0.18 + ph * 0.32), h.key === 1 ? PAL.red : PAL.cheese, (1 - ph) * 0.9); }
      HB.end(); HW.end(); for (const k of this.keyInst) for (const q of k) q.end(); this.keyRing.end();
    }
    // node cubes: an arc out of Purr's fur pocket up to the spot on the wall, there they glow and unfold (v80: from 1.3 cm to a hand's breadth), then
    // they shrink into the node. In the air one sees their light more than the cube. The cube the scrap snaps into is a hand's breadth at once
    const KB = this.kitInst, KW = this.kitGlow;
    KB.begin(); KW.begin();
    for (const r of this.relays) {
      const c = r.cube, t = r.popT;
      if (!c || !r.alive || (!c.kit && t < -0.62)) continue; // scrap shards are drawn with the scrap until they snap together
      const tx = r.wx + 0.06;
      let x = tx, z = r.wz + 0.06, y = r.wy, s = 1, spin, glow, w = 1;
      if (t < -0.62) {
        const k = (t + 1.1) / 0.48;
        x = c.x0 + (tx - c.x0) * k; z = c.z0 + (r.wz + 0.06 - c.z0) * k; y = 0.55 + (r.wy - 0.55) * k + Math.sin(k * Math.PI) * 1.4; spin = k * 7; glow = 9; w = 2.7;
      } else if (t < 0) {
        const k = (t + 0.62) / 0.62;
        y = r.wy + Math.sin(k * 9) * 0.03 * (1 - k); spin = 7 + k * k * 5; s = 1 + 12.5 * (c.kit ? k * k : 0.6 + 0.4 * k); glow = 1.6 + 4 * k;
      } else {
        const k = t / 0.4;
        s = 13.5 * (1 - k); spin = 12 + k * 6; glow = 5.5;
      }
      KB.push(x, y, z, spin, s);
      KW.color(KW.push(x, y, z, spin, s * w), PAL.cyan, glow);
    }
    KB.end(); KW.end();
    // houses: (v51) a working node powers its house: steady once the house is back on the mesh (node 80%+), browning out
    // and flickering below that (more often the weaker the node). (v51, 22 Dec, the owner's add-on 4: peer to peer can't
    // be shut down) with its node down, jammed, carried off or not built yet a house still lights at 25%. The power
    // lights the windows (warm), the porch lanterns and hall, the Christmas lights and the street lamp in front.
    const wb = R.winBoost, PW = R.pow, tm = this.time, LOW = TUNE.house.low;
    for (const h of this.houses) {
      const n = h.node;
      let want = this.silence ? 0.02 : LOW; // (v58: the rats' relay is up: all dark)
      const black = this.end.dark.includes(h.id); if (this.end.lit) want = black ? 0 : 1; // (v60) the ending: every light in town is on but one's (v61: then three)
      else if (n && n.online) {
        if (h.cleared) want = 1;
        else {
          const q = clamp(n.hp / 80, 0, 1), s = Math.sin(tm * 1.3 + h.id * 2.1) + 0.6 * Math.sin(tm * 3.7 + h.id * 5.3);
          want = Math.max(LOW, (0.5 + 0.35 * q) * (s > 0.95 + q * 0.6 ? (Math.sin(tm * 21 + h.id) > 0 ? 0.12 : 0.6) : 1));
        }
      }
      if (want > 0.5 && h.pw < LOW + 0.05 && tm - h.pwT > 0.6) h.pwT = tm; // switching on: two quick blinks first
      const on = tm - h.pwT;
      if (on < 0.5 && !(on < 0.08 || (on > 0.16 && on < 0.24))) want = LOW;
      h.pw += (want - h.pw) * Math.min(1, dt * (want > h.pw ? 14 : 18));
      const p = h.pw, w = Math.min(1, p * 4); // any power lights the windows warm
      PW[h.id] = black ? -0.085 : p; // (its Christmas lights black as well)
      h.winMat.emissive.setRGB(0.45 + 0.55 * w, 0.6 + 0.02 * w, 1.0 - 0.72 * w).multiplyScalar((0.06 + 2.54 * p) * wb);
      h.spillMat.color.setRGB(1.0, 0.58, 0.26).multiplyScalar(0.16 * wb * p * (1 - 0.6 * h.steelK));
      h.glowMat.color.setScalar(0.3 + R.lamps * 3.2 * p); h.slitMat.color.setScalar((0.15 + R.lamps * 2.6) * p * Math.sqrt(p));
    }
    this.slimeMat.uniforms.uGlow.value = 0.9 + 0.12 * Math.sin(this.time * 3.1);

    // items
    this.catnipInst.begin();
    for (const c of this.items.catnip) this.catnipInst.push(c.x, 0, c.z, c.ph, Math.min(1, c.t * 2) * 1.2, Math.sin(this.time * 2 + c.ph) * 0.12, Math.cos(this.time * 1.7 + c.ph) * 0.12);
    this.catnipInst.end();
    const SI = this.scrapInst, SG = this.scrapGlow;
    SI.begin(); SG.begin();
    for (const c of this.items.scrap) {
      if (c.layer !== this.st.layer) continue;
      const y = (c.y || 0) + 0.1 + Math.abs(Math.sin(this.time * 4 + c.x)) * 0.05, ry = this.time * 3 + c.z;
      SI.push(c.x, y, c.z, ry, 1.15, c.rx, c.rz); SG.push(c.x, y, c.z, ry, 1.15, c.rx, c.rz);
    }
    // a scrap build: five shards arc out of Purr's pockets and converge on the spot, where they snap into a cube
    if (this.st.layer === 'surface') for (const r of this.relays) {
      const c = r.cube;
      if (!c || c.kit || !r.alive || r.popT >= -0.62) continue;
      const k = clamp((r.popT + 1.1) / 0.48, 0, 1), sp = (1 - k) * 0.3 + Math.sin(k * Math.PI) * 0.45, tx = r.wx + 0.06;
      for (let j = 0; j < 5; j++) {
        const a = j * 1.2566 + r.id, x = c.x0 + (tx - c.x0) * k + Math.cos(a) * sp, z = c.z0 + (r.wz + 0.06 - c.z0) * k + Math.sin(a) * sp;
        const y = 0.55 + (r.wy - 0.55) * k + Math.sin(k * Math.PI) * (1.1 + 0.12 * (j % 3)), ry = k * 9 + j;
        SI.push(x, y, z, ry, 1.15, j * 0.7, k * 5); SG.push(x, y, z, ry, 1.15, j * 0.7, k * 5);
      }
    }
    SI.end(); SG.end();
    for (const d of this.items.deliveries) {
      if (!d.mesh) continue;
      d.mesh.visible = this.st.layer === 'surface';
      if (d.carrier) { d.mesh.position.set(d.carrier.x, 0.26 * d.carrier.scale * vis, d.carrier.z); d.mesh.rotation.y = d.carrier.yaw; }
      else { d.mesh.position.set(d.x, d.y || 0, d.z); d.mesh.rotation.y = 0; }
    }
    for (const f of this.items.fish) if (f.mesh) { f.mesh.visible = this.st.layer === 'surface'; f.mesh.position.set(f.x, PORCH + 0.01, f.z); f.mesh.rotation.y = this.time * 0.6; }
    // the camera first: the rats are culled against this frame's view, and bars and sprites face its new angle
    // near a node's spot the camera eases up the screen a little, so the box on the wall and its bar stay in view
    {
      let k = 0;
      if (this.mode === 'play' && p.layer === 'surface') for (const h of this.houses) { const d = dist(p.x, p.z, h.sx, h.sz); if (d < 5) k = Math.max(k, clamp((5 - d) / 2.2, 0, 1)); }
      this.camLift = damp(this.camLift || 0, k, 3, dt);
      const L = this.camLift * clamp(((R.coverage() * R.h) / R.w - 9.3) * 0.35 + 1.3, 1.1, 2.8); // more on tall phone screens (their speech box sits up top)
      // (v78) tilted down: how far behind Purr is there room for the camera
      if (R.low) { const S = this.sight, x = p.x + Math.sin(R.yaw) * 45, z = p.z + Math.cos(R.yaw) * 45, a = S.cast(S.grid(p.layer), p.x, p.z, x, z, 3, true), b = p.layer === 'surface' ? S.carHit(p.x, p.z, x, z) : -1, m = Math.min(a < 0 ? 45 : a, b < 0 ? 45 : b) - 0.35; R.room = damp(R.room, Math.min(m, 20), m < R.room ? 5 : 2.5, dt); }
      R.follow(p.x - Math.sin(R.yaw) * L * (1 - R.low), p.z - Math.cos(R.yaw) * L * (1 - R.low), dt);
    }
    this.I.yaw = R.yaw;
    this.rats.render(); this.evs.render(); this.combat.render(); this.royals.render(); this.arsenal.render(); this.gates.render(); this.nests.render(); this.tower.render(); this.gifts.render(); this.hum.render(dt); this.prison.update(dt); this.end.step(dt); this.meet.step(dt); this.end.war.render(dt);
    // rain (late sunset and night on rainy nights); the hiss is muffled down in the sewers
    const st = this.st, wet = this.end.war.storm || this.mode === 'play' && st.rainy && (st.phase === 'night' || st.phase === 'finale' || (st.phase === 'sunset' && st.phaseT > this.phaseLen() * 0.5));
    R.rainFlash = __XMAS__ ? 0 : this.weather.update(dt, wet, R.target.x, R.target.z, R.q, () => this.S.thunder());
    if (__XMAS__) {
      const storm = this.end.war.storm || this.mode === 'play' && st.hunt && (st.phase === 'night' || (st.phase === 'sunset' && st.phaseT > this.phaseLen() * 0.5));
      this.snow.update(dt, R.target.x, R.target.z, R.q, this.time, storm, R.winBoost, this.S.wind ? this.S.wind.g : 0.5);
      R.bliz = this.snow.bliz;
      // the blizzard streets: snow building up on the roads, the ploughs clearing them, the banks they leave
      this.winter.update(dt, storm); this.winter.render(R.winBoost, R.lamps);
      // the winter wind follows the snowfall (a blizzard howls), softer by day, none in the sewers
      winterWind(this.S, dt, this.mode === 'play' && st.layer !== 'surface' ? 0 : clamp((this.snow.amt - 0.22) / 0.73, 0, 1) * (this.isNight() ? 1 : 0.6));
      // carols near the houses (their doors), the Christmas tree and the van, in play on the surface
      carols(this.S, p.x, p.z, this.mode === 'play' && st.layer === 'surface' && !this.end.war.on ? this.carolSrc || (this.carolSrc = [...this.W.houses.map((h) => [h.doorstep.x, h.doorstep.z, h.id % 4, 0, 9]), [this.W.hero.x, this.W.hero.z, 4, 1, 15], [VAN.x, VAN.z, 5, 2, 8]]) : []);
    }
    this.water.update(dt);
    if (!__XMAS__) this.S.rain(this.weather.amt * (st.layer === 'surface' ? 1 : 0.15)); // movement stays screen-relative as the camera turns
    // the see-through hole in houses and trees aims at Purr; off on the title screen and in cinematics
    GU.fadeCam.value.copy(R.camera.position);
    if (this.mode === 'play' && !R.cinematic) GU.fadeTgt.value.set(p.x, 0.5, p.z); else GU.fadeTgt.value.copy(R.camera.position);
    this.updateHoles(dt);
    // the grass and firefly windows grow with the camera height (in steps, so the blades don't reshuffle every frame)
    const ws = Math.max(1, Math.ceil(R.zoom * 1.05 * 4) / 4);
    if (this.grass) this.grass.update(R.target.x, R.target.z, ws);
    if (__XMAS__) { if (this.steam) { this.steam.update(this.time, R.winBoost, R.yawOff); this.cones.update(R.lamps); } } // (no fireflies, moths or blowing leaves in winter)
    else if (this.flies) { this.flies.update(R.target.x, R.target.z, R.winBoost, ws); this.steam.update(this.time, R.winBoost, R.yawOff); this.cones.update(R.lamps); this.moths.update(R.winBoost); this.blow.update(dt, R.target.x, R.target.z, this.time); }
  }
}

function easeBack(t) { const c = 1.7; return t >= 1 ? 1 : 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
export { WEAPONS, RAT_TYPES, randi, segDist };
