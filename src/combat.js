// Weapons, projectiles, chain lightning, explosions, enemy acid, traps and all transient effects.
import { Vector3, MeshStandardMaterial, NormalBlending, PlaneGeometry, TorusGeometry, SphereGeometry, ShaderMaterial, AdditiveBlending } from 'three';
import { DISP, WEAPONS, PAL, TUNE, GATE } from './config.js';
import { dist, dist2, rand, clamp, TAU, hyp, hyp3, keep } from './util.js';
import { bare } from './geo.js';
import { Inst, PITCH, YAW } from './render.js';
import { hdr, radialTexture, puffMat, softBeamGeometry, beamMat, ringTexture, splatTexture, markTexture } from './gfx.js';
import { Displacers } from './displacer.js';
import { SHARED, glowMat, fxMat, unitDisc, kibbleGeometry, fishboneGeometry, hairballGeometry, shurikenGeometry, starCoreGeometry, rubbleGeometry, acidGeometry, glueGeometry, zapMatGeometry, zapMatGlowGeometry, stickyGeometry, litMat } from './models.js';

import { treatGeometry, treatRingGeometry, litterGeometry, yarnFieldMat, yarnWireGeometry, yarnWireMat, inkMat, heldGun, VI, AM } from './guns.js';

const _v = new Vector3();
// projectile trails: colour, length (m), width, brightness
const _mv = new Vector3(); // (v51) a wrist launcher's position
const TRAIL = { kibble: { c: PAL.cyan, len: 1.0, w: 0.2, k: 2.4 }, bone: { c: 0xbfe6ff, len: 0.8, w: 0.14, k: 1.3 }, hair: { c: 0xff9a40, len: 0.6, w: 0.13, k: 1.3 }, star: { c: 0x9ff4ff, len: 0.6, w: 0.05, k: 1.6 } };
// blast shell: a thin glowing dome that races out from an explosion, brightest at its rim
const SHOCK_V = `varying vec3 vN; varying vec3 vV; varying vec3 vC;
void main() {
  mat4 m = modelMatrix * instanceMatrix; vec4 wp = m * vec4(position, 1.0);
  vN = normalize(mat3(m) * normal); vV = normalize(cameraPosition - wp.xyz);
  #ifdef USE_INSTANCING_COLOR
  vC = instanceColor;
  #else
  vC = vec3(1.0);
  #endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const SHOCK_F = 'varying vec3 vN; varying vec3 vV; varying vec3 vC; void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float f2 = f * f; gl_FragColor = vec4(vC * f2 * f2 * f2, 1.0); }';

export class Combat {
  constructor(G) {
    this.G = G;
    const P = G.R.fx;
    this.iKibble = new Inst(kibbleGeometry(), glowMat({ color: hdr(0xa8fbff, 3.2) }), 160, P);
    this.iBone = new Inst(fishboneGeometry(), glowMat({ color: hdr(0xeaf6ff, 1.8) }), 140, P);
    this.iHair = new Inst(hairballGeometry(), glowMat({ color: hdr(0xffffff, 1.5) }), 220, P);
    this.iStar = new Inst(shurikenGeometry(), SHARED.lit, 140, P, { shadow: true }); // (v51) steel stars, lit, with shadows
    this.iStarCore = new Inst(starCoreGeometry(), glowMat({ color: hdr(PAL.cyan, 2.4) }), 90, P);
    // (v58) the Antimatter Treats: the capsule's halves, its rings and core of light, and the burst's ring of plasma
    this.iTreat = new Inst(bare(treatGeometry()), SHARED.lit, 60, P, { shadow: true });
    this.iTreatR = new Inst(treatRingGeometry(), glowMat({ color: hdr(0xffffff, 1) }), 60, P, { colors: true });
    this.iPlasma = new Inst(new TorusGeometry(1, 0.035, 6, 72).rotateX(Math.PI / 2), inkMat(), 40, P, { colors: true }); this.plasma = [];
    this.iAcid = new Inst(acidGeometry(), new MeshStandardMaterial({ color: 0x2f9a14, emissive: 0x2c9010, emissiveIntensity: 0.5, roughness: 0.04, vertexColors: true }), 360, P); // (v61: a wet, shining gob that draws droplets after it)
    this.iBeam = new Inst(softBeamGeometry(), beamMat(), 2000, P, { colors: true });
    // soft camera-facing sprites: additive sparks/glows and normal-blended smoke
    const sprite = new PlaneGeometry(1, 1); sprite.rotateX(-PITCH); sprite.rotateY(YAW);
    const soft = radialTexture();
    this.iPart = new Inst(sprite, fxMat({ map: soft }), 700, P, { colors: true });
    this.iSmoke = new Inst(sprite.clone(), puffMat(1), 200, P, { colors: true });
    this.iFlash = new Inst(sprite.clone(), puffMat(0), 60, P, { colors: true });
    this.flashes = [];
    this.iDecal = new Inst(unitDisc(), fxMat({ blending: NormalBlending, opacity: 0.8, map: splatTexture() }), 160, P, { colors: true });
    this.iRing = new Inst(unitDisc(), fxMat({ map: ringTexture() }), 190, P, { colors: true });
    this.iCloud = new Inst(sprite.clone(), puffMat(3), 120, P, { colors: true });
    this.iGlue = new Inst(bare(glueGeometry()), SHARED.lit, 30, P);
    this.disp = new Displacers(G, P); // (v58) the Rat Displacers
    this.iBox = litterGeometry().map((g, i) => new Inst(bare(g), i < 3 ? SHARED.lit : glowMat({ color: hdr(AM, 1) }), 16, P, i < 3 ? { shadow: true } : { colors: true })); // (v58) the Litter Boxes: tray, lids, gun, lights
    this.iMat = new Inst(bare(zapMatGeometry()), SHARED.lit, 30, P);
    this.iMatGlow = new Inst(zapMatGlowGeometry(), glowMat({ color: hdr(PAL.cyan, 2.6) }), 30, P);
    this.iSticky = new Inst(stickyGeometry(), litMat({ mat: { roughness: 0.45, emissive: 0x3d1c00 } }), 38, P); // (v51) the Sticky Zap Mat combo's glue coat
    this.iShock = new Inst(new SphereGeometry(1, 24, 8, 0, TAU, 0, Math.PI / 2), new ShaderMaterial({ vertexShader: SHOCK_V, fragmentShader: SHOCK_F, transparent: true, depthWrite: false, blending: AdditiveBlending }), 12, P, { colors: true });
    // Royal attacks: landing markers (invisible for the Royals, seen for Bloaters), shock rings and hurled rubble
    this.iMark = new Inst(unitDisc(), fxMat({ map: markTexture() }), 40, P, { colors: true });
    this.iRock = new Inst(rubbleGeometry(), SHARED.lit, 24, P, { shadow: true });
    this.iYarn = new Inst(new SphereGeometry(0.19, 28, 18), yarnFieldMat(), 8, P); this.iWire = new Inst(yarnWireGeometry(), yarnWireMat(), 8, P); this.yarn = []; // (v58) the Yarn Field's balls of light and their loose wires
    this.texts = [];
    this.tmp = []; this.tmp2 = []; this.tmp3 = []; this.cand = []; this.hits = [];
    this.reset();
  }

  reset() {
    this.proj = []; this.acids = []; this.beams = []; this.bolts = []; this.parts = []; this.decals = []; this.rings = []; this.clouds = [];
    this.glue = []; this.disp.clear(); this.mats = []; this.boxes = []; this.bombs = []; this.plasma = []; this.booms = []; this.tosses = []; this.shocks = []; this.drips = []; this.dripT = 0; this.matsDirty = true;
    this.marks = []; this.waves = []; this.rocks = []; this.stuck = [];
    this.cd = {}; this.yarnA = 0; this.yarnHit = new Map(); this.volley = {}; this.deathRay = null;
    for (const t of this.texts) t.el?.remove();
    this.texts = [];
  }

  // ------------------------------------------------------------ targeting
  priority(e) {
    const mode = this.G.settings.aim;
    const carrier = e.carry ? 0 : 1;
    const relayAtk = e.state === 'chew' || e.deployed || e.fuse > 0 || e.goal === 'spitRelay' || e.goal === 'jamGo' ? 0 : 1;
    if (mode === 'nearest') return 0;
    if (mode === 'relay') return relayAtk * 2 + carrier;
    return carrier * 2 + relayAtk + (e.isNest || (e.gk && e.gk !== 'drone') ? 0.5 : 0); // (v51) a Tripwire or Sensor Net when no rat is nearer, as nests
  }
  // The best target Purr can see: nothing behind a house, fence, wall or car (cars = false: EVs conduct, so
  // Static Fur may arc past them). Nothing in sight means the weapon holds fire. In mouse-aim mode the cursor
  // gives the direction instead (real = true still asks for an enemy).
  pickTarget(range, cars = true, real = false) {
    const G = this.G, p = G.purr;
    if (!real && G.settings.mouseAim && G.aim.ok && p.layer === G.st.layer) {
      const d = dist(p.x, p.z, G.aim.x, G.aim.z) || 1;
      return { x: p.x + ((G.aim.x - p.x) / d) * Math.min(range, Math.max(d, 2)), z: p.z + ((G.aim.z - p.z) / d) * Math.min(range, Math.max(d, 2)), aim: true };
    }
    const list = G.enemiesNear(p.x, p.z, range, p.layer, this.tmp), c = this.cand;
    c.length = 0;
    for (const e of list) if (!e.dead) { e.score = this.priority(e) * 1000 + dist2(p.x, p.z, e.x, e.z); c.push(e); }
    c.sort((a, b) => a.score - b.score);
    for (const e of c) if (G.sight.see(p.x, p.z, e.x, e.z, p.layer, cars)) return e;
    return null;
  }
  // Dynamite: the thickest cluster that can be reached with a throw (over fences and cars, never over a house).
  densest(range) {
    const G = this.G, p = G.purr;
    const list = G.enemiesNear(p.x, p.z, range, p.layer, []);
    let best = null, bn = 0;
    for (const e of list) {
      if (e.dead) continue;
      // (a deployed Jammer counts extra: Dynamite is the answer to one hiding behind a fence)
      const n = G.enemiesNear(e.x, e.z, 3, p.layer, this.tmp2).length + (e.isBoss ? 6 : 0) + (e.carry ? 2 : 0) + (e.deployed ? 4 : 0);
      if (n > bn && G.sight.canThrow(p.x, p.z, e.x, e.z, p.layer)) { bn = n; best = e; }
    }
    return best;
  }

  // ------------------------------------------------------------ main update
  update(dt) {
    const G = this.G;
    if (G.mode === 'play') this.updateWeapons(dt);
    else this.yarn.length = 0;
    this.updateProjectiles(dt); this.updateStuck(dt);
    this.updateAcid(dt);
    this.updateTraps(dt);
    this.updateDrips(dt);
    this.updateRoyalFx(dt);
    this.updateFx(dt);
  }
  // Sewer drips: drops falling from the pipes overhead around Purr, splashing in the canals and on the walkways.
  updateDrips(dt) {
    const G = this.G, p = G.purr;
    if (p.layer !== 'sewer' || G.R.cinematic) { this.drips.length = 0; return; } // (v60: none in the ending: right in front of the camera they were white blobs)
    if ((this.dripT -= dt) <= 0) {
      this.dripT = [0.5, 0.25, 0.14][G.R.q] * rand(0.6, 1.4);
      const x = p.x + rand(-9, 9), z = p.z + rand(-6, 6);
      if (!G.layer('sewer').blocked(x, z)) this.drips.push({ x, z, y: 3.1, vy: 0 });
    }
    for (const d of this.drips) {
      d.vy -= 14 * dt; d.y += d.vy * dt;
      const wet = G.sew.inCanal(d.x, d.z), fl = wet ? -0.3 : 0.02;
      if (d.y > fl) continue;
      d.dead = true;
      if (wet) { this.ring(d.x, d.z, 0.4, 0x8fe0b8, 0.5, 'sewer', -0.27); if (G.water) G.water.drop(d.x, d.z); }
      this.burst(d.x, fl + 0.04, d.z, 0x9fe0c8, wet ? 3 : 2, 'sewer', 1.1, wet ? -0.27 : 0.03);
    }
    if (this.drips.length) keep(this.drips, (d) => !d.dead);
  }

  dmgMul() { return this.G.purr.fishT > 0 ? 1.2 : 1; }

  updateWeapons(dt) {
    const G = this.G, p = G.purr, U = G.up;
    const rate = (p.zoomT > 0 ? 1.6 : 1) * (p.nipT > 0 ? 1.2 : 1);
    for (const k in U.weapons) {
      const lv = U.weapons[k];
      if (!lv) continue;
      const W = WEAPONS[k], i = Math.min(lv, 6) - 1;
      if (k === 'yarn') { this.updateYarn(dt, lv, W, i); continue; }
      this.cd[k] = (this.cd[k] ?? 0.3) - dt * rate;
      if (this.cd[k] > 0) continue;
      const fired = this.fire(k, lv, W, i);
      this.cd[k] = fired ? W.cd[i] : 0.12;
    }
    if (this.deathRay) this.updateDeathRay(dt);
    if (!U.weapons.yarn) this.yarn.length = 0;
  }

  // (v51) game.gearW: the weapon firing now, so Bomb Drones, nets and ice are aimed at and hit only by the weapons
  // that can break them (arsenal.js, GNAW.beat)
  fire(k, lv, W, i) { this.G.gearW = k; const r = this.fire1(k, lv, W, i); this.G.gearW = null; return r; }
  fire1(k, lv, W, i) {
    const G = this.G, p = G.purr;
    if (p.pounceT > 0) return false;
    const dm = this.dmgMul();
    switch (k) {
      case 'kibble': {
        const t = this.pickTarget(W.range);
        if (!t) return false;
        const [gx, gz, y] = this.gunAt(k), a = Math.atan2(t.x - gx, t.z - gz), d = hyp(t.x - gx, t.z - gz);
        if (t.type) G.rats.dodge(t, Math.sin(a), Math.cos(a));
        const n = lv >= 6 ? 2 : 1;
        for (let j = 0; j < n; j++) {
          const off = n > 1 ? (j ? 0.32 : -0.32) : 0;
          const ox = Math.cos(a) * off, oz = -Math.sin(a) * off;
          this.shoot('kibble', gx + ox, gz + oz, a, 26, W.dmg[i] * dm, { pierce: 0, life: W.range / 26, ric: lv >= 6 ? 1 : 0, y, d });
        }
        G.S.kibble();
        return true;
      }
      case 'fishbone': {
        const t = this.pickTarget(W.range);
        if (!t) return false;
        const [gx, gz, y] = this.gunAt(k), a = Math.atan2(t.x - gx, t.z - gz), d = hyp(t.x - gx, t.z - gz), n = W.count[i], spread = 0.9;
        for (let j = 0; j < n; j++) this.shoot('bone', gx, gz, a - spread / 2 + (spread * j) / Math.max(1, n - 1), 19, W.dmg[i] * dm, { pierce: 1, life: 0.42, knock: 5, y, d });
        this.volley.bone = (this.volley.bone || 0) + 1;
        if (lv >= 6 && this.volley.bone % 3 === 0) for (let j = 0; j < 14; j++) this.shoot('bone', gx, gz, (j / 14) * TAU, 17, W.dmg[i] * dm, { pierce: 2, life: 0.5, knock: 6, y, d: 3 });
        G.S.fishbone();
        return true;
      }
      case 'hairball': {
        const t = this.pickTarget(W.range);
        if (!t) return false;
        const [gx, gz, y] = this.gunAt(k), a = Math.atan2(t.x - gx, t.z - gz), d = hyp(t.x - gx, t.z - gz);
        if (t.type && Math.random() < 0.15) G.rats.dodge(t, Math.sin(a), Math.cos(a));
        const n = lv >= 6 ? 2 : 1;
        for (let j = 0; j < n; j++) this.shoot('hair', gx, gz, a + rand(-0.13, 0.13) + (lv >= 6 ? Math.sin(G.time * 9) * 0.35 * (j ? 1 : -1) : 0), 21, W.dmg[i] * dm, { pierce: 0, life: W.range / 21, y, d });
        G.S.hairball();
        return true;
      }
      case 'laser': {
        if (G.arsenal.melt(W.dmg[i] * dm * (lv >= 6 ? 3 : 1))) { G.S.laser(); return true; } // (v51) frozen: it melts the ice round his paws
        if (G.gates.melt) return false; // (v62) it is on a gate
        const t = this.pickTarget(W.range);
        if (!t) return false;
        const [gx, gz, y] = this.gunAt(k), a = Math.atan2(t.x - gx, t.z - gz);
        if (t.gk === 'drone') { // (v51) a Bomb Drone up in the air: the beam goes up to it (v52: asked by its kind; the Royals have a `phase` too, so the beam at one was lost and the Death Ray never came on)
          this.aimed(a); G.damageEnemy(t, W.dmg[i] * dm * (lv >= 6 ? 3 : 1));
          for (const [T, c, w] of [[0.18, 0xff2a3c, 0.09], [0.22, 0xff8a9a, 0.03]]) this.beams.push({ x0: gx, y0: y ?? 0.5, z0: gz, x1: t.x, y1: t.y, z1: t.z, t: T, T, c, w, layer: p.layer });
          G.S.laser(); return true;
        }
        if (lv >= 6) { this.deathRay = { a, t: 2.5, dmg: W.dmg[i] * dm, tick: 0 }; G.S.laser(); return true; }
        this.laserLine(gx, gz, a, W.range, W.dmg[i] * dm, true, false, y);
        G.S.laser();
        return true;
      }
      case 'shuriken': {
        const t = lv >= 6 ? true : this.pickTarget(W.range);
        if (!t) return false;
        const n = W.count[i];
        const a = t === true ? G.time * 2 : Math.atan2(t.x - p.x, t.z - p.z);
        if (t !== true && t.type) G.rats.dodge(t, Math.sin(a), Math.cos(a));
        const spread = lv >= 6 ? TAU : 0.55;
        // (v51) from the launcher bracelets on Purr's wrists, the two taking turns star by star
        const M = G.purrM, from = [];
        M.root.updateMatrixWorld(true);
        for (const mz of M.starMuzzles) {
          mz.getWorldPosition(_mv);
          let dx = _mv.x - M.root.position.x, dz = _mv.z - M.root.position.z;
          if (hyp(dx, dz) > 1.2) dx = dz = 0;
          from.push([p.x + dx, p.z + dz, clamp(_mv.y, 0.25, 0.8)]);
        }
        for (let j = 0; j < n; j++) {
          const [fx, fz, fy] = from[j % 2];
          const aj = lv >= 6 ? a + (j / n) * TAU : (t === true ? a : Math.atan2(t.x - fx, t.z - fz)) - spread / 2 + (spread * j) / Math.max(1, n - 1);
          this.shoot('star', fx, fz, aj, 17, W.dmg[i] * dm, { pierce: 2, life: W.range / 17, stun: 0.8, conduct: true, y: fy });
          if (j < 2) this.burst(fx, fy, fz, PAL.cyan, 2, p.layer, 1.2);
        }
        return true; // (v79, the owner) the stars make no sound, at any level
      }
      case 'static': {
        const first = this.pickTarget(W.range, false, true);
        if (!first) return false;
        this.aimed(Math.atan2(first.x - p.x, first.z - p.z));
        this.chain(p.x, 0.55, p.z, first, W.jumps[i], W.dmg[i] * dm, p.layer, true);
        this.volley.static = (this.volley.static || 0) + 1;
        if (lv >= 6 && this.volley.static % 3 === 0) {
          for (const e of G.enemiesNear(p.x, p.z, 3.5, p.layer, [])) { if (!G.sight.see(p.x, p.z, e.x, e.z, p.layer, false)) continue; G.damageEnemy(e, W.dmg[i] * 0.6 * dm, { stun: 0.4 }); this.arc(p.x, 0.5, p.z, e.x, 0.3, e.z, PAL.cyan); }
          this.ring(p.x, p.z, 3.5, PAL.cyan, 0.3, p.layer);
        }
        G.S.zap();
        return true;
      }
      case 'bomb': {
        if (G.settings.bombMode === 'plant') {
          if (this.bombs.filter((b) => b.planted).length >= 3) return false;
          this.bombs.push({ planted: true, x: p.x, z: p.z, layer: p.layer, arm: 0.8, t: 25, lv, dmg: W.dmg[i] * dm, r: W.radius[i] });
          G.S.fuse();
          return true;
        }
        const t = (lv >= GATE.bomb && G.gates.aim(p)) || this.densest(W.range); // (v51, v62) a shut gate beside him: at it
        if (!t) return false;
        this.bombs.push({ planted: false, x0: p.x, z0: p.z, x: p.x, z: p.z, tx: t.x, tz: t.z, layer: p.layer, f: 0, T: 0.7, lv, dmg: W.dmg[i] * dm, r: W.radius[i] });
        G.S.fuse();
        return true;
      }
    }
    return false;
  }

  shoot(kind, x, z, a, speed, dmg, o) {
    const p = this.G.purr;
    if (p.fleaT > 0) a += rand(-0.44, 0.44); // (v51) scratching at fleas: shots stray up to 25 degrees
    if (this.G.sight.solid(x, z, p.layer)) { x = p.x; z = p.z; }
    this.aimed(a);
    if (kind === 'kibble' && Math.random() < 0.6) this.burst(x + Math.sin(a) * 0.45, o.y ?? 0.42, z + Math.cos(a) * 0.45, PAL.cyan, 2, p.layer, 1.5);
    this.proj.push({ kind, x, z, x0: x, z0: z, y: o.y ?? 0.42, dy: o.y && o.d ? ((0.36 - o.y) / Math.max(o.d, 1)) * speed : 0, vx: Math.sin(a) * speed, vz: Math.cos(a) * speed, a, dmg, layer: this.G.purr.layer, life: o.life, pierce: o.pierce, knock: o.knock || 1.5, stun: o.stun || 0, ric: o.ric || 0, conduct: o.conduct, hit: new Set(), spin: rand(0, 6), w: kind === 'star' ? 'shuriken' : null });
  }

  // (v52) Purr turns his blaster to where he fires (the Laser and the Static Fur used to go off with it hanging down)
  // (v58) each gun has a target of its own; he turns to that of the gun in his hands, and to the others' while it is silent
  aimed(a) {
    const G = this.G, p = G.purr, k = G.gearW, t = G.time;
    p.lastShotT = t; if (k) (p.gunA || (p.gunA = {}))[k] = [a, t];
    if (!k || k === heldGun(G.up.weapons)) p.aimT = t; else if (t - (p.aimT ?? -9) < 0.6) return;
    p.aimA = a;
  }
  // (v58) where gun k's shot starts (x, z, height): on his shoulder or his hip, unless it is in his hands or a wall is there
  gunAt(k) {
    const G = this.G, p = G.purr, m = G.purrM.muz[k], x = p.x + (m ? m[0] : 0), z = p.z + (m ? m[2] : 0);
    return !m || hyp(m[0], m[2]) > 1 || G.sight.solid(x, z, p.layer) ? [p.x, p.z] : [x, z, m[1]];
  }
  laserLine(x, z, a, len, dmg, scorch, ray, y0 = 0.5) {
    const G = this.G, layer = G.purr.layer;
    if (G.purr.fleaT > 0 && !ray) a += rand(-0.44, 0.44); // (v51) fleas: the beam strays too
    this.aimed(a);
    const dx = Math.sin(a), dz = Math.cos(a);
    const w = G.sight.hit(x, z, x + dx * len, z + dz * len, layer);
    const end = w >= 0 ? w : len;
    const ex = x + dx * end, ez = z + dz * end;
    for (const e of G.enemiesNear((x + ex) / 2, (z + ez) / 2, end / 2 + 0.6, layer, [])) {
      if (e.gk === 'drone') continue; // (v51) a drone flies over the beam (fire aims one up at it)
      const t = clamp((e.x - x) * dx + (e.z - z) * dz, 0, end);
      if (dist(e.x, e.z, x + dx * t, z + dz * t) < 0.5 + (e.radius || 0)) { G.damageEnemy(e, dmg, { knock: 1.5, fx: x, fz: z }); this.spark(e.x, 0.4, e.z, -dx, -dz, 0xff5a3a, 2, layer, 3); }
    }
    if (end < len) { this.spark(ex, 0.4, ez, -dx, -dz, 0xffa070, 3, layer, 3.5); this.glow(ex, 0.4, ez, 0xff3a2a, 0.5, layer); }
    this.beams.push({ x0: x, y0, z0: z, x1: ex, y1: 0.4, z1: ez, t: 0.18, T: 0.18, c: 0xff2a3c, w: 0.09, layer });
    this.beams.push({ x0: x, y0, z0: z, x1: ex, y1: 0.4, z1: ez, t: 0.22, T: 0.22, c: 0xff8a9a, w: 0.03, layer });
    if (scorch) for (let s = 2; s < end; s += 2.4) this.decal(x + dx * s, z + dz * s, 0x2a0d05, 0.32, 1.8, layer, 'scorch');
  }
  // (v62) the Laser Pointer on a gate (gates.js): a steady beam to its hot spot at (x, z), molten drops, a red glow
  meltBeam(x, z, dt) {
    const G = this.G, p = G.purr; G.gearW = 'laser';
    const [gx, gz, gy] = this.gunAt('laser'), y = 1.05 + Math.sin(G.time * 0.9) * 0.25; this.aimed(Math.atan2(x - gx, z - gz)); G.gearW = null;
    for (const [c, w] of [[0xff2a3c, 0.1], [0xffd0c8, 0.035]]) this.beams.push({ x0: gx, y0: gy ?? 0.5, z0: gz, x1: x, y1: y, z1: z, t: 0.05, T: 0.05, c, w, layer: 'sewer' });
    this.glow(x, y, z, 0xff5a1e, 0.55 + Math.random() * 0.25, 'sewer');
    if (Math.random() < dt * 22) this.spark(x, y, z, gx - x, gz - z, 0xffb060, 2, 'sewer', 2.6);
    if ((this.meltT = (this.meltT || 0) - dt) <= 0) { this.meltT = 0.55; G.S.laser(); this.decal(x, z, 0x2a0d05, 0.4, 6, 'sewer', 'scorch'); }
    void p;
  }
  updateDeathRay(dt) {
    const G = this.G, p = G.purr, d = this.deathRay;
    d.t -= dt; d.tick -= dt; G.gearW = 'laser';
    if (G.gates.melt) { this.deathRay = G.gearW = null; return; }
    const t = this.pickTarget(WEAPONS.laser.range), [gx, gz, gy] = this.gunAt('laser');
    if (t) { const ta = Math.atan2(t.x - gx, t.z - gz); let da = ta - d.a; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU; d.a += clamp(da, -dt * 2.2, dt * 2.2); }
    if (d.tick <= 0) { d.tick = 0.1; this.laserLine(gx, gz, d.a, WEAPONS.laser.range, d.dmg * 0.1 * 3, Math.random() < 0.3, true, gy); }
    if (d.t <= 0) this.deathRay = null;
    G.gearW = null;
  }

  // Chain lightning: Purr -> rats (and parked EVs, and whole toxic canals underground).
  chain(x, y, z, first, jumps, dmg, layer, fromPurr) {
    const G = this.G;
    let cx = x, cy = y, cz = z, cur = first;
    const hit = new Set();
    let canalDone = false;
    for (let j = 0; j <= jumps && cur; j++) {
      hit.add(cur);
      const ty = cur.gk === 'drone' ? cur.y : cur.isBoss ? 0.8 : 0.35; // (v51) up to a Bomb Drone in the air
      this.arc(cx, cy, cz, cur.x, ty, cur.z, PAL.cyan);
      G.damageEnemy(cur, dmg * (j ? 0.85 : 1), { stun: 0.25 });
      if (layer === 'sewer' && !canalDone && G.sew.inCanal(cur.x, cur.z)) {
        canalDone = true;
        for (const e of G.enemiesNear(cur.x, cur.z, 10, 'sewer', [])) if (!hit.has(e) && G.sew.inCanal(e.x, e.z) && G.sight.see(cur.x, cur.z, e.x, e.z, 'sewer')) { hit.add(e); G.damageEnemy(e, dmg * 0.6, { stun: 0.4 }); this.arc(cur.x, 0.05, cur.z, e.x, 0.1, e.z, PAL.green); }
        this.ring(cur.x, cur.z, 4, PAL.green, 0.35, 'sewer');
      }
      if (layer === 'surface') {
        const evs = G.evs.strikeNear(cur.x, cur.z, 5, 'static', true);
        for (const e of evs) this.arc(cur.x, 0.35, cur.z, e.x, 1.4, e.z, PAL.cyan);
      }
      cx = cur.x; cy = ty; cz = cur.z;
      let next = null, nd = 5.5 * 5.5;
      for (const e of G.enemiesNear(cx, cz, 5.5, layer, this.tmp3)) { if (hit.has(e) || e.dead) continue; const d = dist2(cx, cz, e.x, e.z); if (d < nd && G.sight.see(cx, cz, e.x, e.z, layer, false)) { nd = d; next = e; } }
      cur = next;
    }
    void fromPurr;
  }
  evArcs(e, kind) {
    const G = this.G;
    const lvl = G.up.weapons.static || 1;
    const dmg = WEAPONS.static.dmg[Math.min(lvl, 6) - 1] * 0.9;
    const near = G.enemiesNear(e.x, e.z, 8, 'surface', []).filter((r) => G.sight.see(e.x, e.z, r.x, r.z, 'surface', false)).sort((a, b) => dist2(a.x, a.z, e.x, e.z) - dist2(b.x, b.z, e.x, e.z)).slice(0, kind === 'pounce' ? 3 : 2);
    for (const r of near) { this.arc(e.x, 1.5, e.z, r.x, 0.3, r.z, PAL.cyan); G.damageEnemy(r, dmg, { stun: 0.5 }); }
    this.ring(e.x, e.z, 3, PAL.cyan, 0.4, 'surface');
  }
  // Electric arc: re-jagged every few frames while it lives (drawn in render as a hot core + coloured glow).
  arc(x0, y0, z0, x1, y1, z1, c) {
    if (this.bolts.length > 90) this.bolts.shift();
    this.bolts.push({ x0, y0, z0, x1, y1, z1, c, t: 0.2, T: 0.2, seed: Math.random() * 1000, layer: this.G.st.layer });
    if (Math.random() < 0.5) this.burst(x1, y1, z1, 0xbff6ff, 2, this.G.st.layer, 2.5);
  }

  updateYarn(dt, lv, W, i) {
    const G = this.G, p = G.purr;
    const n = W.count[i], evo = lv >= 6;
    this.yarnA += dt * (evo ? 3.8 : 3.2);
    const R = evo ? 2.6 + Math.sin(G.time * 2) * 1.0 : W.range;
    const now = G.time;
    this.yarn.length = 0;
    for (let j = 0; j < n; j++) {
      const a = this.yarnA + (j / n) * TAU, sa = Math.sin(a), ca = Math.cos(a);
      const w = G.sight.hit(p.x, p.z, p.x + sa * (R + 0.3), p.z + ca * (R + 0.3), p.layer);
      const r = w >= 0 ? Math.max(0.3, Math.min(R, w - 0.3)) : R;
      const x = p.x + sa * r, z = p.z + ca * r;
      this.yarn.push([x, 0.5 + Math.sin(now * 6 + j) * 0.08, z, evo ? 1.6 : 1, a]); // (v58: drawn in render, spinning, thrown there by the lens of his belt)
      if (p.pounceT > 0) continue;
      for (const e of G.enemiesNear(x, z, evo ? 0.75 : 0.5, p.layer, this.tmp2)) {
        if (!G.sight.see(p.x, p.z, e.x, e.z, p.layer)) continue;
        const last = this.yarnHit.get(e) || 0;
        if (now - last < 0.45) continue;
        this.yarnHit.set(e, now);
        G.damageEnemy(e, W.dmg[i] * this.dmgMul(), { knock: evo ? 6 : 2.5, fx: p.x, fz: p.z, stun: Math.random() < 0.15 ? 0.5 : 0 });
        G.S.bonk(); this.glow(e.x, 0.45, e.z, 0xff2a3c, 0.8, p.layer);
      }
    }
    if (this.yarnHit.size > 400) this.yarnHit.clear();
  }

  // ------------------------------------------------------------ projectiles & explosions
  // (v51) thrown stars stay where they stop for a moment: dropped into the ground at a tilt, or flat in a wall, fence
  // or car, a blade tip in it; then they shrink away
  stick(q, x, z, wall) {
    if (q.kind !== 'star') return;
    if (this.stuck.length >= 48) this.stuck.shift();
    const sp = hyp(q.vx, q.vz) || 1;
    this.stuck.push({ x: x + (wall ? (q.vx / sp) * 0.025 : 0), z: z + (wall ? (q.vz / sp) * 0.025 : 0), y: q.y, a: q.spin * 0.6, tilt: 0, to: wall ? 0 : rand(0.45, 0.75) * (Math.random() < 0.5 ? -1 : 1), wall, t: 1.6, layer: q.layer });
  }
  updateStuck(dt) {
    for (const s of this.stuck) {
      s.t -= dt;
      if (!s.wall && s.y > 0.02) { s.y = Math.max(0.02, s.y - dt * 4.5); s.tilt += (s.to - s.tilt) * Math.min(1, dt * 14); }
      else if (!s.wall) s.tilt = s.to;
    }
    keep(this.stuck, (s) => s.t > 0);
  }
  updateProjectiles(dt) {
    const G = this.G;
    for (const q of this.proj) {
      G.gearW = q.w;
      q.life -= dt;
      if (q.life <= 0) { q.dead = true; this.stick(q, q.x, q.z, false); continue; }
      q.spin += dt * 20; if (q.dy) q.y = Math.max(0.3, q.y + q.dy * dt); // (v58: down from his shoulder)
      const tc = (TRAIL[q.kind] || TRAIL.star).c;
      // the whole path travelled this frame, cut short at the first house, fence, wall or car
      const ox = q.x, oz = q.z;
      let nx = ox + q.vx * dt, nz = oz + q.vz * dt;
      const w = G.sight.hit(ox, oz, nx, nz, q.layer);
      if (w >= 0) { const k = w / (hyp(nx - ox, nz - oz) || 1); nx = ox + (nx - ox) * k; nz = oz + (nz - oz) * k; }
      let turned = false;
      for (const h of this.sweep(q, ox, oz, nx, nz)) {
        const e = h.e;
        if (q.hit.has(e) || e.dead) continue;
        q.hit.add(e);
        const hx = ox + (nx - ox) * h.t, hz = oz + (nz - oz) * h.t;
        G.damageEnemy(e, q.dmg, { knock: q.knock, fx: hx - q.vx * 0.05, fz: hz - q.vz * 0.05, stun: q.stun });
        this.spark(hx, q.y, hz, -q.vx, -q.vz, tc, 4, q.layer, 3); this.glow(hx, q.y, hz, tc, 0.38, q.layer);
        if (q.conduct && G.up.weapons.static) this.chain(hx, 0.4, hz, this.nearestOther(e, q.layer, null, false), 1, q.dmg * 0.4, q.layer, false);
        if (q.ric > 0) {
          q.ric--;
          const n = this.nearestOther(e, q.layer, q.hit);
          if (n) { const a = Math.atan2(n.x - hx, n.z - hz), sp = hyp(q.vx, q.vz); q.vx = Math.sin(a) * sp; q.vz = Math.cos(a) * sp; q.life = 0.6; q.x = q.x0 = hx; q.z = q.z0 = hz; turned = true; break; }
        }
        if (q.pierce-- <= 0) { q.dead = true; q.x = hx; q.z = hz; this.stick(q, hx, hz, false); break; }
      }
      if (q.dead || turned) continue;
      q.x = nx; q.z = nz;
      if (w >= 0) { q.dead = true; this.spark(nx, q.y, nz, -q.vx, -q.vz, tc, 5, q.layer, 3.5); this.glow(nx, q.y, nz, tc, 0.32, q.layer); this.stick(q, nx, nz, true); }
    }
    G.gearW = null;
    keep(this.proj, (q) => !q.dead);
    for (const b of this.bombs) {
      if (b.pull !== undefined) { this.pulling(b, dt); continue; }
      if (b.planted) {
        b.arm -= dt; b.t -= dt;
        if (b.arm <= 0 && (G.enemiesNear(b.x, b.z, 2.4, b.layer, this.tmp2).length || b.t <= 0 || (b.lv >= GATE.bomb && G.gates.aim(b, 2.6)))) this.open(b);
      } else {
        b.f += dt;
        const k = Math.min(1, b.f / b.T);
        b.x = b.x0 + (b.tx - b.x0) * k; b.z = b.z0 + (b.tz - b.z0) * k; b.y = Math.sin(k * Math.PI) * 2.6;
        // (v49, Christmas) the small one tossed onto the snow on a grate: a low lob, then it opens on the snow and goes off
        if (__XMAS__ && b.snow) { b.y = 0.6 + (b.land - 0.6) * k + Math.sin(k * Math.PI) * 1.1; if (k >= 1 && (b.fuse -= dt) <= 0) G.winter.blast(b); }
        else if (k >= 1) { b.y = 0; this.open(b); }
      }
    }
    keep(this.bombs, (b) => !b.dead);
    for (const m of this.booms) { m.t -= dt; if (m.t <= 0) { m.dead = true; this.explode({ x: m.x, z: m.z, layer: m.layer, dmg: m.dmg, r: m.r, lv: 1 }); } }
    keep(this.booms, (m) => !m.dead);
  }
  // (v58) The Antimatter Treat opens: a point of white-violet light drags every rat in reach into it for half a second,
  // then it bursts (explode). Royals, nests and relays stay where they are.
  open(b) { b.pull = 0.5; b.y = b.y || 0; this.G.S.suck(); }
  pulling(b, dt) {
    const G = this.G, L = G.layer(b.layer), R = b.r * 1.3;
    b.pull -= dt;
    for (const r of G.rats.query(b.x, b.z, R, b.layer, [])) {
      if (r.cl || r.cling > 0) continue;
      const dx = b.x - r.x, dz = b.z - r.z, d = hyp(dx, dz) || 1, v = Math.min(d, (r.type === 'guard' ? 4 : 5 + 9 * (1 - d / R)) * dt);
      L.move(r, (dx / d) * v, (dz / d) * v, r.r); r.stunT = Math.max(r.stunT, 0.2); r.vx = r.vz = 0;
    }
    for (let k = 0; k < 2 && this.parts.length < 640; k++) { const a = rand(0, TAU), d = R * rand(0.5, 1), T = rand(0.2, 0.34); this.parts.push({ x: b.x + Math.sin(a) * d, y: rand(0.1, 0.9), z: b.z + Math.cos(a) * d, vx: (-Math.sin(a) * d) / T, vy: 2.2, vz: (-Math.cos(a) * d) / T, t: T, T, c: k ? VI : 0xffffff, s: rand(0.04, 0.08), layer: b.layer }); }
    if (b.pull <= 0) this.explode(b);
  }
  // Rats, nests and Royals along a projectile's path this frame, nearest first. Rats are hit within 0.78 m of the
  // path, bigger targets within their radius + 0.38 m (the same reach shots always had).
  sweep(q, ox, oz, nx, nz) {
    const dx = nx - ox, dz = nz - oz, l2 = dx * dx + dz * dz || 1e-9, out = this.hits;
    out.length = 0;
    for (const e of this.G.enemiesNear((ox + nx) / 2, (oz + nz) / 2, Math.sqrt(l2) / 2 + 0.38, q.layer, this.tmp2)) {
      if (e.dead || q.hit.has(e)) continue;
      const t = clamp(((e.x - ox) * dx + (e.z - oz) * dz) / l2, 0, 1), px = ox + dx * t - e.x, pz = oz + dz * t - e.z;
      const R = e.isBoss || e.isNest ? 0.38 + e.radius : 0.78;
      if (px * px + pz * pz <= R * R) out.push({ e, t });
    }
    if (out.length > 1) out.sort((a, b) => a.t - b.t);
    return out;
  }
  // The nearest other enemy within 6 m that e can see (for ricochets and conducting stars).
  nearestOther(e, layer, skip, cars = true) {
    let best = null, bd = 6 * 6;
    for (const o of this.G.enemiesNear(e.x, e.z, 6, layer, [])) { if (o === e || o.dead || (skip && skip.has(o))) continue; const d = dist2(o.x, o.z, e.x, e.z); if (d < bd && this.G.sight.see(e.x, e.z, o.x, o.z, layer, cars)) { bd = d; best = o; } }
    return best;
  }
  explode(b) {
    const G = this.G;
    b.dead = true;
    for (const e of G.enemiesNear(b.x, b.z, b.r, b.layer, [])) {
      const f = 1 - 0.5 * clamp(dist(b.x, b.z, e.x, e.z) / b.r, 0, 1);
      G.damageEnemy(e, b.dmg * f, { knock: 7, fx: b.x, fz: b.z, stun: 0.5 });
    }
    // (v58) no fire: a ring of plasma races out, a second one stands on its edge inside it, motes of light drift up
    this.ring(b.x, b.z, b.r * 1.9, 0xe9d2ff, 0.18, b.layer);
    for (const [k, T] of [[1.15, 0.42], [0.8, 0.55]]) this.plasma.push({ x: b.x, z: b.z, r: b.r * k, t: 0, T, layer: b.layer, up: k < 1 });
    if (this.shocks.length > 7) this.shocks.shift();
    this.shocks.push({ x: b.x, z: b.z, r: b.r, t: 0, layer: b.layer });
    // embers drifting up out of the blast
    for (let k = 0, ne = G.R.q ? 14 : 7; k < ne && this.parts.length < 680; k++) this.parts.push({ x: b.x + rand(-0.6, 0.6), y: 0.4 + rand(0, 0.6), z: b.z + rand(-0.6, 0.6), vx: rand(-1.6, 1.6), vy: rand(1.5, 3.8), vz: rand(-1.6, 1.6), t: rand(1.2, 2.6), T: 2.6, c: rand(0, 1) < 0.5 ? VI : 0xe6c8ff, s: rand(0.022, 0.04), layer: b.layer, ember: rand(0, 6) });
    // a ring of dust thrown outwards along the ground
    const nd = G.R.q ? 12 : 7;
    for (let k = 0; k < nd && this.parts.length < 670; k++) {
      const a = (k / nd) * TAU + rand(-0.2, 0.2), v = b.r * rand(2.2, 3.2);
      this.parts.push({ x: b.x + Math.sin(a) * b.r * 0.3, y: 0.25, z: b.z + Math.cos(a) * b.r * 0.3, vx: Math.sin(a) * v, vy: rand(0.2, 0.7), vz: Math.cos(a) * v, t: rand(0.6, 0.9), T: 0.9, c: 0x8f889c, s: rand(0.3, 0.5), layer: b.layer, smoke: true });
    }
    this.burst(b.x, 0.4, b.z, VI, 24, b.layer, 8);
    this.burst(b.x, 0.5, b.z, 0xffffff, 12, b.layer, 5);
    const R0 = b.r;
    for (let k = 0; k < 6; k++) { const a = rand(0, TAU); this.arc(b.x, 0.4, b.z, b.x + Math.sin(a) * R0 * 0.9, 0.12, b.z + Math.cos(a) * R0 * 0.9, VI); }
    this.decal(b.x, b.z, 0x0d0907, R0 * 0.62, 7, b.layer, 'splat');
    G.rats.startle(b.x, b.z, b.layer, b.r + 2.5); // survivors freeze, then scatter
    this.G.R.boomLight && this.G.R.boomLight(b.x, 1.1, b.z, R0, VI);
    G.S.boom(); G.S.zap();
    G.shake(0.3);
    if (b.lv >= 6) for (let i = 0; i < 4; i++) this.booms.push({ x: b.x + rand(-3, 3), z: b.z + rand(-3, 3), layer: b.layer, dmg: b.dmg / 3, r: 2.2, t: 0.35 + i * 0.12 }); // (28 each)
    // (v62) from level 4 on it blasts a shut gate open; any Treat clears the Royals' traps it goes off beside
    if (b.lv >= GATE.bomb && b.layer === 'sewer') G.gates.blast(b.x, b.z, b.r);
    G.arsenal.blast(b.x, b.z, b.r, b.layer);
  }

  // ------------------------------------------------------------ enemy acid (spitters, queen)
  // o.drop: falls straight down from the ceiling (the Queen's acid rain); o.pool: seconds the acid pool lasts;
  // o.r: splash radius
  acid(x0, z0, x1, z1, layer, dmg, relay = null, T = 0.8, o = {}) {
    const G = this.G;
    let tx = x1, tz = z1, onCar = false;
    if (layer === 'surface') { const b = G.evs.blocksLine(x0, z0, x1, z1); if (b) { tx = b.x; tz = b.z; onCar = true; relay = null; } }
    const a = { x0: o.drop ? tx : x0, z0: o.drop ? tz : z0, x1: tx, z1: tz, t: 0, T, dmg, layer, relay, onCar, x: x0, z: z0, y: 0.4, warned: false, drop: !!o.drop, pool: o.pool || 3, r: o.r || 1.3, y1: onCar ? 0 : o.y1 || 0, y0: o.y0 || 0.4, h: o.h || 2.2 };
    this.acids.push(a);
    G.S.acid();
    if (o.drop) this.mark(tx, tz, a.r, T, PAL.green, layer, false); // the Queen's acid rain: nothing shows where it lands
    else if (!o.quiet) this.decal(tx, tz, PAL.green, 1.3, T, layer, 'warn'); // a Spitter's target (not the Queen's volley)
  }
  // where it is after the share k of its way: thrown in an arc from y0 (up to a node at y1), or dropped
  lob(a, k) { return [a.x0 + (a.x1 - a.x0) * k, a.drop ? 0.25 + 6.5 * (1 - k * k) : a.y0 + (a.y1 - a.y0) * k + Math.sin(k * Math.PI) * (a.y1 ? 1.4 : a.h), a.z0 + (a.z1 - a.z0) * k]; }
  updateAcid(dt) {
    const G = this.G, p = G.purr;
    for (const a of this.acids) {
      a.t += dt;
      const k = Math.min(1, a.t / a.T);
      [a.x, a.y, a.z] = this.lob(a, k);
      if (!a.warned && a.T - a.t < 0.32 && p.layer === a.layer && dist2(p.x, p.z, a.x1, a.z1) < (a.r + 0.2) * (a.r + 0.2)) { a.warned = true; G.reflex(a.x1, a.z1); }
      if (k >= 1) {
        a.dead = true;
        this.burst(a.x1, a.y1 || 0.2, a.z1, PAL.green, 8, a.layer);
        G.S.splat();
        if (a.y1) { // (v51) up at a node on its wall: it eats at the box, and a little drips down the wall
          if (a.relay && a.relay.alive) { G.hitRelay(a.relay, 12, 1); G.incident(a.relay.x, a.relay.z, 'surface', 'relay'); }
          if (p.layer === a.layer && dist2(p.x, p.z, a.x1, a.z1) < 0.8) G.hurtPurr(a.dmg * 0.5, a.x1, a.z1, 'acid');
          this.decal(a.x1, a.z1, PAL.green, 0.55, a.pool, a.layer, 'acid');
          continue;
        }
        if (a.onCar) { this.decal(a.x1, a.z1, PAL.green, 0.7, 1.5, a.layer, 'splat'); continue; }
        if (p.layer === a.layer && dist2(p.x, p.z, a.x1, a.z1) < a.r * a.r) G.hurtPurr(a.dmg, a.x1, a.z1, 'acid');
        this.disp.hurtAt(a.x1, a.z1, a.r, DISP.acid, a.layer);
        if (a.relay && a.relay.alive && dist2(a.relay.x, a.relay.z, a.x1, a.z1) < 2.4 * 2.4) { G.hitRelay(a.relay, 12, 1); G.incident(a.relay.x, a.relay.z, 'surface', 'relay'); }
        this.decal(a.x1, a.z1, PAL.green, a.r * 0.92, a.pool, a.layer, 'acid');
      }
    }
    keep(this.acids, (a) => !a.dead);
  }

  // ------------------------------------------------------------ Royal attack warnings
  // Nothing is painted on the floor before a Royal attack (the owner's call, v18): no lanes, arrows, rings or circles.
  // The Royals warn only by sound and pose. Their marks are invisible (show = false) and only time the Reflex dodge.
  // A landing marker: a faint disc and a ring closing in on it. The attack lands as the ring closes.
  mark(x, z, r, T, c, layer = 'sewer', show = true) { const m = { x, z, r, t: 0, T, c, layer, warned: false, show }; this.marks.push(m); return m; }
  // An expanding shock ring that hurts Purr once as its front passes him, unless he is in the air (pounce) or
  // behind a wall.
  wave(x, z, v, maxR, dmg, c, layer, kind = 'quake') { this.waves.push({ x, z, r: 0.3, v, maxR, dmg, c, layer, kind, prev: null, done: false }); }
  // A chunk of rubble lobbed at (x1, z1), landing after T s.
  rock(x0, z0, x1, z1, T, dmg, layer = 'sewer') { this.rocks.push({ x0, z0, x1, z1, x: x0, z: z0, y: 1.8, t: 0, T, dmg, layer, spin: rand(0, 6) }); this.mark(x1, z1, 1.4, T, 0, layer, false); }
  updateRoyalFx(dt) {
    const G = this.G, p = G.purr;
    for (const m of this.marks) {
      m.t += dt;
      if (!m.warned && m.T - m.t < 0.32 && p.layer === m.layer && dist2(p.x, p.z, m.x, m.z) < (m.r + 0.3) * (m.r + 0.3)) { m.warned = true; G.reflex(m.x, m.z); }
    }
    keep(this.marks, (m) => m.t < m.T + 0.12);
    for (const w of this.waves) {
      w.r += w.v * dt;
      if (w.r > w.maxR) { w.done = true; continue; }
      // a few clods thrown up along the front
      for (let k = 0, n = G.R.q ? 3 : 1; k < n && this.parts.length < 660; k++) {
        const a = rand(0, TAU);
        this.parts.push({ x: w.x + Math.sin(a) * w.r, y: 0.15, z: w.z + Math.cos(a) * w.r, vx: Math.sin(a) * 1.5, vy: rand(1.5, 3), vz: Math.cos(a) * 1.5, t: rand(0.3, 0.5), T: 0.5, c: 0x7a6a58, s: rand(0.05, 0.09), layer: w.layer });
      }
      for (const v of this.disp.list) if (v.layer === w.layer && v.wave !== w && Math.abs(dist(v.x, v.z, w.x, w.z) - w.r) < 0.6) { v.wave = w; this.disp.hurt(v, DISP.boom); } // (a Rat Displacer: once per ring)
      if (p.layer !== w.layer || w.prev === false) continue;
      const s = dist(p.x, p.z, w.x, w.z) - w.r; // which side of the front Purr is on
      if (w.prev !== null && (Math.sign(s) !== Math.sign(w.prev) || Math.abs(s) < 0.45 + p.r)) {
        w.prev = false; // one try per ring
        if (G.sight.see(w.x, w.z, p.x, p.z, w.layer, false)) G.hurtPurr(w.dmg, w.x, w.z, w.kind);
        continue;
      }
      w.prev = s;
    }
    keep(this.waves, (w) => !w.done);
    for (const q of this.rocks) {
      q.t += dt; q.spin += dt * 7;
      const k = Math.min(1, q.t / q.T);
      q.x = q.x0 + (q.x1 - q.x0) * k; q.z = q.z0 + (q.z1 - q.z0) * k; q.y = 0.3 + 1.5 * (1 - k) + Math.sin(k * Math.PI) * 3.2;
      if (k < 1) continue;
      q.dead = true;
      if (p.layer === q.layer && dist2(p.x, p.z, q.x1, q.z1) < 1.4 * 1.4) G.hurtPurr(q.dmg, q.x1, q.z1, 'rubble');
      this.disp.hurtAt(q.x1, q.z1, 1.2, DISP.boom, q.layer);
      this.burst(q.x1, 0.2, q.z1, 0x6e655c, 10, q.layer, 2.6);
      this.burst(q.x1, 0.3, q.z1, 0xb08a6a, 8, q.layer, 4.5);
      this.decal(q.x1, q.z1, 0x1a1410, 0.9, 6, q.layer, 'splat');
      G.S.stomp(); G.shake(0.12);
    }
    keep(this.rocks, (q) => !q.dead);
  }

  // ------------------------------------------------------------ traps (perk-driven)
  addGlue(x, z, layer) { this.glue.push({ x, z, layer, t: 12 }); this.G.S.splat(); }
  addZapMat(relay, lv) { if (relay.zapMat) { relay.zapMat.lv = lv; return; } const m = { relay, x: relay.x, z: relay.z, lv, tick: 0, layer: 'surface', t: Infinity }; relay.zapMat = m; this.mats.push(m); this.matsDirty = true; }
  // A planted mat that isn't inside a relay's ring: lasts 30-50 s (at most 8 at once).
  addFreeMat(x, z, layer, lv) {
    const free = this.mats.filter((m) => !m.relay);
    if (free.length >= 8) free[0].dead = true;
    this.mats.push({ relay: null, x, z, lv, tick: 0, layer, t: 30 + 10 * lv }); this.matsDirty = true;
  }
  // (v58) A Litter Box: it unfolds into a sentry gun, shoots the nearest rats within 9 m for 10, 12 or 15 s, and folds up
  // again; two at most at once.
  addBox(x, z, layer) {
    const up = this.boxes.filter((b) => b.t > 0.4), lv = Math.max(1, this.G.up.perks.cheese);
    if (up.length > 1) up[0].t = 0.4;
    this.boxes.push({ x, z, layer, lv, t: [10, 12, 15][lv - 1], k: 0, a: rand(0, TAU), cd: 0.2, kick: 0 });
    this.G.S.build(); this.G.story.talk('box', { soon: 1 });
  }
  updateBoxes(dt) {
    const G = this.G;
    for (const b of this.boxes) {
      b.t -= dt; b.kick = Math.max(0, b.kick - dt * 8); b.k = b.t < 0.45 ? Math.max(0, b.t / 0.45) : Math.min(1, b.k + dt * 1.9);
      if (b.k < 0.95) continue;
      let t = null, bd = 1e9;
      for (const e of G.enemiesNear(b.x, b.z, 9, b.layer, this.tmp2)) { const d = dist2(e.x, e.z, b.x, b.z) + (e.isNest ? 90 : 0); if (!e.dead && d < bd && G.sight.see(b.x, b.z, e.x, e.z, b.layer)) { bd = d; t = e; } }
      b.cd -= dt;
      if (!t) { b.a += dt * 0.7; continue; }
      const w = Math.atan2(t.x - b.x, t.z - b.z); let da = w - b.a; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
      b.a += clamp(da, -dt * 9, dt * 9);
      if (b.cd > 0 || Math.abs(da) > 0.25) continue;
      b.cd = 0.26; b.kick = 1; b.side = -(b.side || 1);
      const s = Math.sin(b.a), c = Math.cos(b.a), x = b.x + s * 0.34 + c * 0.05 * b.side, z = b.z + c * 0.34 - s * 0.05 * b.side;
      this.proj.push({ kind: 'hair', x, z, x0: x, z0: z, y: 0.42, vx: s * 22, vz: c * 22, a: b.a, dmg: [10, 15, 17][b.lv - 1], layer: b.layer, life: 0.45, pierce: 0, knock: 1.5, stun: 0, ric: 0, hit: new Set(), spin: rand(0, 6), w: null });
      this.glow(x, 0.42, z, AM, 0.5, b.layer); G.S.sentry();
    }
    keep(this.boxes, (b) => b.t > 0);
  }
  relayGone(r) { keep(this.mats, (m) => m.relay !== r); this.matsDirty = true; }
  // mats: (v51) with the Sticky Zap Mat combo every Zap Mat holds rats and slows bosses like glue (not Purr)
  inGlueAt(x, z, layer, mats) {
    for (const g of this.glue) if (g.layer === layer && dist2(g.x, g.z, x, z) < 0.6) return true;
    if (mats && this.G.up.stickyMat) for (const m of this.mats) if (m.layer === layer && Math.abs(m.x - x) < 1.5 && Math.abs(m.z - z) < 1.5) return true;
    return false;
  }

  updateTraps(dt) {
    const G = this.G;
    for (const g of this.glue) g.t -= dt;
    keep(this.glue, (g) => g.t > 0);
    this.disp.update(dt);
    for (const m of this.mats) {
      if (m.dead || (m.relay ? !m.relay.alive : (m.t -= dt) <= 0)) { m.dead = true; this.matsDirty = true; continue; }
      m.tick -= dt;
      if (m.tick > 0) continue;
      m.tick = 0.5;
      const sticky = G.up.stickyMat; // (v51) a sticky mat shocks bosses too (they wade through it slowed)
      for (const e of G.enemiesNear(m.x, m.z, 2.1, m.layer, this.tmp2)) {
        if ((e.isBoss && !sticky) || Math.abs(e.x - m.x) > 1.6 || Math.abs(e.z - m.z) > 1.6) continue;
        G.damageEnemy(e, [7, 17, 25][m.lv - 1] * (e.isBoss ? 5 / 7 : 1), { stun: e.isBoss ? 0 : 0.3 });
        this.arc(m.x + rand(-1.4, 1.4), 0.1, m.z + rand(-1.4, 1.4), e.x, 0.25, e.z, PAL.cyan);
      }
    }
    keep(this.mats, (m) => !m.dead);
    if (this.matsDirty && G.R.grassMats) { G.R.grassMats(this.mats); this.matsDirty = false; } // (v51) no grass blades through a mat
    this.updateBoxes(dt);
    // thrown Litter Boxes in flight
    for (const q of this.tosses) {
      q.f += dt;
      const k = Math.min(1, q.f / q.T);
      q.x = q.x0 + (q.tx - q.x0) * k; q.z = q.z0 + (q.tz - q.z0) * k; q.y = Math.sin(k * Math.PI) * 1.8;
      if (k >= 1) { q.dead = true; this.addBox(q.tx, q.tz, q.layer); this.ring(q.tx, q.tz, 1.6, AM, 0.35, q.layer); }
    }
    keep(this.tosses, (q) => !q.dead);
  }

  // ------------------------------------------------------------ the quick-use belt (number keys / touch slots)
  // Somewhere sensible to throw at: the cursor in mouse-aim mode, else the thickest rat cluster in range
  // (Dynamite), else a few metres ahead of Purr, stopping short of walls.
  aimPoint(range, cluster) {
    const G = this.G, p = G.purr;
    if (G.settings.mouseAim && G.aim.ok && p.layer === G.st.layer) {
      const d = dist(p.x, p.z, G.aim.x, G.aim.z) || 1, k = Math.min(range, d) / d;
      return G.sight.throwTo(p.x, p.z, p.x + (G.aim.x - p.x) * k, p.z + (G.aim.z - p.z) * k, p.layer);
    }
    if (cluster) { const t = this.densest(range); if (t && !t.isNest) return { x: t.x, z: t.z }; }
    const s = Math.min(range, 6.5);
    return G.sight.throwTo(p.x, p.z, p.x + Math.sin(p.yaw) * s, p.z + Math.cos(p.yaw) * s, p.layer);
  }
  useItem(k, lv) {
    const G = this.G, p = G.purr, layer = p.layer;
    switch (k) {
      case 'bomb': {
        const W = WEAPONS.bomb, i = Math.min(lv, 6) - 1, dmg = W.dmg[i] * this.dmgMul(), r = W.radius[i];
        if (G.settings.bombMode === 'plant') this.bombs.push({ planted: true, x: p.x, z: p.z, layer, arm: 0.8, t: 25, lv, dmg, r });
        else { const t = this.aimPoint(W.range, true); this.bombs.push({ planted: false, x0: p.x, z0: p.z, x: p.x, z: p.z, tx: t.x, tz: t.z, layer, f: 0, T: 0.7, lv, dmg, r }); }
        G.S.fuse();
        return true;
      }
      case 'glue':
        this.addGlue(p.x, p.z, layer);
        if (lv >= 3) this.addGlue(p.x - Math.sin(p.yaw) * 1.3, p.z - Math.cos(p.yaw) * 1.3, layer);
        return true;
      case 'snap': this.disp.add(p.x, p.z, layer, p.yaw); return true;
      case 'zapmat': {
        const R2 = TUNE.relay.ringR * TUNE.relay.ringR;
        const rel = layer === 'surface' ? G.relays.find((r) => r.alive && !r.zapMat && dist2(r.x, r.z, p.x, p.z) < R2) : null;
        if (rel) { this.addZapMat(rel, G.up.perks.zapmat); G.toast(`Zap Mat guarding ${rel.label}`, 'good'); }
        else this.addFreeMat(p.x, p.z, layer, lv);
        this.ring(rel ? rel.x : p.x, rel ? rel.z : p.z, 2, PAL.cyan, 0.4, layer);
        G.S.zap();
        return true;
      }
      case 'cheese': {
        const t = this.aimPoint(8, false);
        this.tosses.push({ x0: p.x, z0: p.z, x: p.x, z: p.z, y: 0, tx: t.x, tz: t.z, layer, f: 0, T: 0.55 });
        G.S.hiss();
        return true;
      }
    }
    return false;
  }

  // ------------------------------------------------------------ transient fx
  burst(x, y, z, c, n, layer, sp = 4, fl = 0.03) {
    const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    const smoke = Math.abs(r - g) < 20 && Math.abs(g - b) < 20 && r < 120;
    for (let i = 0; i < n && this.parts.length < 680; i++) {
      if (smoke) this.parts.push({ x: x + rand(-0.3, 0.3), y, z: z + rand(-0.3, 0.3), vx: rand(-sp, sp) * 0.5, vy: rand(0.6, 1.4), vz: rand(-sp, sp) * 0.5, t: rand(0.9, 1.5), T: 1.5, c, s: rand(0.35, 0.6), layer, smoke: true });
      else this.parts.push({ x, y, z, vx: rand(-sp, sp), vy: rand(1, sp + 2), vz: rand(-sp, sp), t: rand(0.35, 0.7), T: 0.7, c, s: rand(0.05, 0.11), layer, fl });
    }
  }
  // hot sparks thrown mostly along (dx, dz), e.g. back off whatever a shot hit
  spark(x, y, z, dx, dz, c, n, layer, sp = 3) {
    const l = hyp(dx, dz) || 1, ux = dx / l, uz = dz / l;
    for (let i = 0; i < n && this.parts.length < 680; i++) {
      const v = sp * rand(0.5, 1.2), s = rand(-0.9, 0.9);
      this.parts.push({ x, y, z, vx: (ux - uz * s) * v, vy: rand(0.6, 2.8), vz: (uz + ux * s) * v, t: rand(0.18, 0.36), T: 0.36, c, s: rand(0.035, 0.07), layer });
    }
  }
  // a brief flare of light where something hit
  glow(x, y, z, c, s, layer) { if (this.parts.length < 690) this.parts.push({ x, y, z, vx: 0, vy: 0, vz: 0, t: 0.09, T: 0.09, c, s, layer, glow: true }); }
  splash(x, z, layer) { this.burst(x, 0.1, z, PAL.slime, 6, layer, 2.5); this.ring(x, z, 1, PAL.green, 0.3, layer); }
  ring(x, z, r, c, T, layer, y = 0.12) { this.rings.push({ x, z, r, c, t: T, T, layer, y }); }
  decal(x, z, c, r, T, layer, kind) { if (this.decals.length < 150) this.decals.push({ x, z, c, r, t: T, T, layer, kind, tick: 0 }); }
  toxicCloud(x, z, r, layer) { this.clouds.push({ x, z, r, t: 2.6, T: 2.6, layer, tick: 0 }); this.decal(x, z, PAL.green, r * 0.8, 3, layer, 'splat'); }
  afterimage(x, z) { this.ring(x, z, 0.8, PAL.cyan, 0.3, this.G.purr.layer); this.burst(x, 0.4, z, PAL.cyan, 8, this.G.purr.layer, 2); }
  popText(x, z, text, color) {
    const el = document.createElement('div');
    el.className = 'pop';
    el.textContent = text;
    el.style.color = color;
    this.G.ui.popLayer.appendChild(el);
    this.texts.push({ x, z, y: 1.2, t: 1.1, el, layer: this.G.st.layer });
    if (this.texts.length > 14) { const o = this.texts.shift(); o.el.remove(); }
  }

  // (v68) what flies and glows only (a scene moves it too, meet.js); updateFx has the pools and clouds that hurt as well
  moveFx(dt) {
    for (const b of this.beams) b.t -= dt;
    keep(this.beams, (b) => b.t > 0);
    for (const b of this.bolts) b.t -= dt;
    keep(this.bolts, (b) => b.t > 0);
    for (const q of this.parts) {
      q.t -= dt; if (q.glow) continue;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.ember !== undefined) { q.vy += (0.45 - q.vy) * 1.1 * dt; const k = 1 - 0.7 * dt; q.vx = q.vx * k + Math.sin(this.G.time * 3 + q.ember) * 0.9 * dt; q.vz *= k; continue; }
      if (q.smoke) { const k = 1 - 2.2 * dt; q.vx *= k; q.vz *= k; continue; }
      const fl = q.fl ?? 0.03;
      q.vy -= 14 * dt; if (q.y < fl) { if (fl < 0) q.t = 0; q.y = fl; q.vy *= -0.3; q.vx *= 0.7; q.vz *= 0.7; }
    }
    keep(this.parts, (q) => q.t > 0);
    for (const f of this.flashes) f.t -= dt;
    keep(this.flashes, (f) => f.t > 0);
    for (const s of this.shocks) s.t += dt;
    for (const q of this.plasma) q.t += dt;
    keep(this.plasma, (q) => q.t < q.T);
    keep(this.shocks, (s) => s.t < 1.1);
    for (const r of this.rings) r.t -= dt;
    keep(this.rings, (r) => r.t > 0);
  }
  updateFx(dt) {
    const G = this.G, p = G.purr; this.moveFx(dt);
    for (const d of this.decals) {
      d.t -= dt; d.tick -= dt;
      if (d.kind === 'acid' && d.tick <= 0 && p.layer === d.layer && dist2(p.x, p.z, d.x, d.z) < d.r * d.r) { d.tick = 0.5; G.hurtPurr(3, d.x, d.z, 'acid'); }
      if (d.kind === 'scorch' && d.tick <= 0) { d.tick = 0.3; for (const e of G.enemiesNear(d.x, d.z, d.r, d.layer, this.tmp2)) G.damageEnemy(e, 2.4, {}); }
    }
    keep(this.decals, (d) => d.t > 0);
    for (const c of this.clouds) {
      c.t -= dt; c.tick -= dt;
      if (c.tick <= 0) {
        c.tick = 0.4;
        if (p.layer === c.layer && dist2(p.x, p.z, c.x, c.z) < c.r * c.r) G.hurtPurr(4.2, c.x, c.z, 'toxic');
        for (const e of G.enemiesNear(c.x, c.z, c.r, c.layer, this.tmp2)) if (!e.isBoss && !e.isNest && e.type !== 'bloater') G.damageEnemy(e, 3, {});
      }
    }
    keep(this.clouds, (c) => c.t > 0);
    for (const t of this.texts) t.t -= dt;
    const dead = this.texts.filter((t) => t.t <= 0);
    for (const t of dead) t.el.remove();
    keep(this.texts, (t) => t.t > 0);
  }

  // ------------------------------------------------------------ rendering
  render() {
    const G = this.G, layer = G.st.layer, t = G.time;
    this.iKibble.begin(); this.iBone.begin(); this.iHair.begin(); this.iStar.begin(); this.iStarCore.begin();
    for (const q of this.proj) {
      if (q.layer !== layer) continue;
      if (q.kind === 'kibble') this.iKibble.push(q.x, q.y, q.z, q.spin);
      else if (q.kind === 'bone') this.iBone.push(q.x, q.y, q.z, q.a);
      else if (q.kind === 'hair') this.iHair.push(q.x, q.y, q.z, q.spin, 1, q.spin);
      else { const a = q.spin * 0.6, rx = Math.sin(q.spin * 0.31) * 0.12, rz = Math.cos(q.spin * 0.23) * 0.1; this.iStar.push(q.x, q.y, q.z, a, 1, rx, rz); this.iStarCore.push(q.x, q.y, q.z, a, 1, rx, rz); }
    }
    for (const s of this.stuck) if (s.layer === layer) this.iStar.push(s.x, s.y, s.z, s.a, Math.min(1, s.t / 0.3), 0, s.tilt);
    this.iKibble.end(); this.iBone.end(); this.iHair.end(); this.iStar.end(); this.iStarCore.end();
    // tapering, fading trails behind every shot (more segments at higher graphics levels)
    const TR = this.iBeam, segs = [2, 3, 4][G.R.q] || 3;
    TR.begin();
    for (const q of this.proj) {
      if (q.layer !== layer) continue;
      const T = TRAIL[q.kind] || TRAIL.star, sp = hyp(q.vx, q.vz) || 1, ux = q.vx / sp, uz = q.vz / sp;
      const len = Math.min(T.len, hyp(q.x - q.x0, q.z - q.z0));
      for (let j = 0; j < segs; j++) {
        const a = (len * j) / segs, b = (len * (j + 1)) / segs, f = 1 - j / segs;
        const i = TR.beam(q.x - ux * a, q.y, q.z - uz * a, q.x - ux * b, q.y, q.z - uz * b, T.w * (0.35 + 0.65 * f));
        TR.color(i, T.c, T.k * f * f);
      }
    }
    // (v58) the Antimatter Treats: tumbling through the air, standing where they were planted, or open round the light
    const TB = this.iTreat, TG = this.iTreatR, PL = this.iPlasma;
    TB.begin(); TG.begin(); PL.begin();
    const treat = (x, y, z, s, o, rx, ry) => {
      const g = 0.13 * o * s, c = Math.cos(rx), n = Math.sin(rx);
      for (const d of [1, -1]) TB.push(x, y + c * g * d, z + n * g * d, ry, s, d > 0 ? rx : rx + Math.PI);
      TG.color(TG.push(x, y, z, t * 5, s * (1 + o * 0.9), rx + t * 3 * o), 0xffffff, 2.4 + 3 * o);
    };
    for (const b of this.bombs) if (b.layer === layer) {
      if (b.pull !== undefined) {
        const o = Math.min(1, (0.5 - b.pull) * 5), k = b.pull / 0.5;
        treat(b.x, (b.land || 0) + 0.45, b.z, 1.3, o, 0, t * 4);
        PL.color(PL.push(b.x, 0.14, b.z, 0, 1, 0, 0, b.r * 1.3 * k, 1, b.r * 1.3 * k), VI, 0.35 + 0.6 * (1 - k)); // (what it drags in)
      } else if (__XMAS__ && b.snow) { const f = b.f < b.T; treat(b.x, b.y + 0.08, b.z, 0.85, f ? 0 : Math.max(0, 1 - b.fuse * 3), f ? t * 9 : 0, t * 2); } // (v49: the small one, on the snow once it lands)
      else treat(b.x, b.planted ? 0.16 : b.y + 0.3, b.z, 1.3, 0, b.planted ? 0 : t * 9, b.planted ? t * 0.8 : 0.8);
    }
    for (const m of this.booms) if (m.layer === layer) treat(m.x, 0.3, m.z, 0.9, 0.6, t * 9, t * 5);
    for (const q of this.plasma) if (q.layer === layer) {
      const k = q.t / q.T, r = q.r * (0.15 + 0.85 * Math.sqrt(k)), a = (1 - k) * (1 - k);
      for (const [w, c, y] of [[4.5, VI, 0.3], [1.6, 0xf6ecff, 0.3]]) PL.color(PL.push(q.x, y + (q.up ? 0.15 : 0), q.z, t * 3, 1, q.up ? Math.PI / 2 : 0, 0, r, w * (q.up ? 0.7 : 1), r), c, a * (c === VI ? 1.4 : 0.55));
    }
    TB.end(); TG.end(); PL.end();
    // (v58) the Yarn Field: the balls of light spin on their own axis, their loose wires trail behind them, rolling
    this.iYarn.begin(); this.iWire.begin();
    for (const [x, y, z, s, a] of this.yarn) { this.iYarn.push(x, y, z, t * 3.4 + x, s, t * 2.6 + z, 0); this.iWire.push(x, y, z, a + Math.PI / 2, s, 0, t * 2.2 + a); }
    this.iYarn.end(); this.iWire.end();
    this.iAcid.begin();
    for (const a of this.acids) if (a.layer === layer) for (let i = 0; i < 6; i++) {
      const k = a.t / a.T - i * 0.026; if (k < 0) break; const [x, y, z] = this.lob(a, k), w = (n) => Math.sin(a.x0 * 9 + i * n + t * 6) * 0.03 * i, s = 1.3 / (1 + i * 0.55) + Math.sin(t * 20 + i) * 0.1;
      this.iAcid.push(x + w(5), y + w(3), z + w(7), t * 3 + i, s, t * 2, 0, s * 0.86, s * 1.12, s);
    }
    this.iAcid.end();

    const B = this.iBeam;
    for (const b of this.beams) {
      if (b.layer !== layer) continue;
      const k = b.t / b.T;
      const i = B.beam(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, b.w * 2.4 * (0.6 + 0.4 * k));
      B.color(i, b.c, 1.2 + 2.2 * k);
    }
    // lightning: a jagged, flickering polyline with a white-hot core, a coloured halo and a side fork
    const fl = Math.floor(t * 24);
    for (const b of this.bolts) {
      if (b.layer !== layer) continue;
      const k = b.t / b.T, dx = b.x1 - b.x0, dy = b.y1 - b.y0, dz = b.z1 - b.z0;
      const len = hyp3(dx, dy, dz) || 0.01, n = Math.max(4, Math.min(11, Math.round(len * 2.6)));
      const ox = -dz / len, oz = dx / len;
      let h = (b.seed + fl * 7.31) % 1000;
      const rn = () => { h = (h * 9301 + 49297) % 233280; return h / 233280 - 0.5; };
      let px = b.x0, py = b.y0, pz = b.z0, fx = 0, fy = 0, fz = 0;
      const amp = Math.min(0.55, 0.12 + len * 0.07);
      for (let s2 = 1; s2 <= n; s2++) {
        const u = s2 / n, e = s2 < n ? Math.sin(u * Math.PI) * amp : 0;
        const side = rn() * 2 * e, up = rn() * 1.2 * e;
        const nx = b.x0 + dx * u + ox * side, ny = b.y0 + dy * u + up, nz = b.z0 + dz * u + oz * side;
        let i = B.beam(px, py, pz, nx, ny, nz, 0.42 * (0.5 + 0.5 * k)); B.color(i, b.c, 0.55 * k);
        i = B.beam(px, py, pz, nx, ny, nz, 0.075); B.color(i, 0xeafcff, 2.6 + 3 * k);
        if (s2 === (n >> 1)) { fx = nx; fy = ny; fz = nz; }
        px = nx; py = ny; pz = nz;
      }
      // fork
      let qx = fx, qy = fy, qz = fz;
      const fa = rn() > 0 ? 1 : -1;
      for (let s2 = 1; s2 <= 3; s2++) {
        const nx = qx + (dx / len) * 0.25 + ox * fa * 0.22 + rn() * 0.15, ny = qy - 0.06 + rn() * 0.1, nz = qz + (dz / len) * 0.25 + oz * fa * 0.22 + rn() * 0.15;
        const i = B.beam(qx, qy, qz, nx, ny, nz, 0.05); B.color(i, b.c, (1.6 + 2 * k) * (1 - s2 * 0.22));
        qx = nx; qy = ny; qz = nz;
      }
    }
    // hot sparks: short streaks along their velocity (the glow sprite is added below)
    for (const q of this.parts) {
      if (q.layer !== layer || q.smoke || q.glow) continue;
      const k = q.t / q.T, sp = 0.035;
      const i = B.beam(q.x - q.vx * sp, q.y - q.vy * sp, q.z - q.vz * sp, q.x, q.y + 0.001, q.z, q.s * 0.9);
      B.color(i, q.c, 3.2 * Math.min(1, k * 1.6));
    }
    // falling sewer drips
    for (const d of this.drips) { const i = B.beam(d.x, d.y - d.vy * 0.03, d.z, d.x, d.y, d.z, 0.035); B.color(i, 0x9fd8c8, 1.3); }
    // zap mat arcs + planted bomb rings handled as rings below
    B.end();

    const P = this.iPart, ry = G.R.yawOff; // camera-facing sprites turn with the camera
    P.begin();
    const SM = this.iSmoke;
    SM.begin();
    for (const q of this.parts) {
      if (q.layer !== layer) continue;
      const k = q.t / q.T;
      if (q.glow) { const i = P.push(q.x, q.y, q.z, ry, q.s * (1.6 - 0.6 * k)); P.color(i, q.c, 2.4 * k); continue; }
      if (q.smoke) { const i = SM.push(q.x, q.y, q.z, ry, q.s * (1.4 + (1 - k) * 2.6)); SM.rgb(i, 1 - k, q.seed ?? (q.seed = Math.random()), ((q.c >> 8) & 255) / 255 * 1.6); continue; }
      const i = P.push(q.x, q.y, q.z, ry, q.s * 2.2 * (0.45 + k));
      P.color(i, q.c, q.ember !== undefined ? 2.2 * k * (0.55 + 0.45 * Math.sin(G.time * 14 + q.ember * 3)) : 1.1 * Math.min(1, k * 1.6));
    }
    this.yarn.forEach(([x, y, z, s], j) => P.color(P.push(x, y, z, ry, (0.85 + 0.35 * G.R.lamps) * s), j % 2 ? 0xff2008 : 0xff6a08, 0.42 + 0.26 * G.R.lamps + 0.12 * Math.sin(t * 7 + j * 2))); // the Yarn Field's glow
    P.end(); SM.end();
    const FL = this.iFlash;
    FL.begin();
    for (const f of this.flashes) {
      if (f.layer !== layer) continue;
      const age = 1 - f.t / f.T; if (age < 0) continue;
      const i = FL.push(f.x, f.y + age * 0.9, f.z, ry, f.r * (1.25 + age * 0.6)); FL.rgb(i, age, f.seed, 1);
    }
    FL.end();
    // blast shells (all levels) and, on High, the screen-space heat haze and shock-front ripple over each explosion
    const SH = this.iShock, R = G.R, hz = R.post.comp.uniforms.uHz;
    SH.begin();
    let nh = 0;
    for (const s of this.shocks) {
      if (s.layer !== layer) continue;
      if (s.t < 0.26) { const k = s.t / 0.26, i = SH.push(s.x, 0, s.z, 0, s.r * (0.35 + 1.15 * Math.sqrt(k))); SH.color(i, 0xb98bff, 1.1 * (1 - k) * (1 - k)); }
      if (R.q >= 2 && nh < 4) {
        _v.set(s.x, 0.8, s.z);
        const d = _v.distanceTo(R.camera.position); if (_v.project(R.camera).z > 1) continue; // (v52: behind the camera, it came out mirrored)
        hz.value[nh++].set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5, s.r / (2 * d * Math.tan((R.camera.fov * Math.PI) / 360)), s.t);
      }
    }
    for (let j = nh; j < 4; j++) hz.value[j].z = 0;
    R.post.comp.uniforms.uHzOn.value = nh ? 1 : 0;
    SH.end();
    const D = this.iDecal;
    D.begin();
    for (const d of this.decals) {
      if (d.layer !== layer) continue;
      const k = Math.min(1, d.t / 0.4);
      const i = D.push(d.x, 0.1 + (d.kind === 'warn' ? 0.01 : 0), d.z, 0, d.r * (d.kind === 'warn' ? 1 - d.t / d.T + 0.2 : k));
      D.color(i, d.c, d.kind === 'warn' ? 0.6 : 1);
    }
    for (const g of this.glue) if (g.layer === layer) { const i = D.push(g.x, 0.1, g.z, 0, 0.75 * Math.min(1, g.t)); D.color(i, PAL.amber, 0.6); }
    D.end();
    const RG = this.iRing;
    RG.begin();
    for (const r of this.rings) { if (r.layer !== layer) continue; const k = 1 - r.t / r.T; const i = RG.push(r.x, r.y, r.z, 0, Math.max(0.05, r.r * (0.25 + 0.75 * Math.sqrt(k)))); RG.color(i, r.c, 2.6 * (1 - k) * (1 - k) + 0.1); }
    for (const b of this.bombs) if (b.planted && b.layer === layer) { const i = RG.push(b.x, 0.06, b.z, 0, 2.4 * (0.92 + 0.08 * Math.sin(t * 10))); RG.color(i, b.arm > 0 ? 0x666666 : VI, 0.9); }
    for (const b of this.boxes) if (b.layer === layer) RG.color(RG.push(b.x, 0.07, b.z, 0, 0.75 + 0.05 * Math.sin(t * 5)), AM, 0.55 * b.k);
    if (G.settings.mouseAim && G.aim.ok && G.purr.layer === layer) { const i = RG.push(G.aim.x, 0.1, G.aim.z, 0, 0.6); RG.color(i, PAL.red, 1); }
    // landing markers (the Bloater's burst; the Royals' are hidden) close in on their spot; shock rings race outwards
    for (const m of this.marks) { if (m.layer !== layer || !m.show) continue; const k = Math.min(1, m.t / m.T), i = RG.push(m.x, 0.1, m.z, 0, m.r * (1 + 1.3 * (1 - k))); RG.color(i, m.c, 0.9 + 2 * k); }
    for (const w of this.waves) { if (w.layer !== layer) continue; const i = RG.push(w.x, 0.12, w.z, 0, w.r); RG.color(i, w.c, 0.6 + 2.4 * (1 - w.r / w.maxR)); }
    RG.end();
    // landing marker discs (hidden for the Royals)
    const MK = this.iMark;
    MK.begin();
    for (const m of this.marks) { if (m.layer !== layer || !m.show) continue; const i = MK.push(m.x, 0.09, m.z, 0, m.r); MK.color(i, m.c, 0.5 + 1.3 * Math.min(1, m.t / m.T)); }
    MK.end();
    this.iRock.begin();
    for (const q of this.rocks) if (q.layer === layer) this.iRock.push(q.x, q.y, q.z, q.spin, 1.05, q.spin * 0.7, q.spin * 0.4);
    this.iRock.end();
    const C = this.iCloud;
    C.begin();
    // toxic gas: a few slowly churning puffs per cloud
    for (const c of this.clouds) {
      if (c.layer !== layer) continue;
      const k = c.t / c.T, s0 = c.r * (1.25 - k * 0.35);
      for (let j = 0; j < 4; j++) {
        const a = j * 1.57 + t * 0.3, d = j ? c.r * 0.45 : 0;
        const i = C.push(c.x + Math.cos(a) * d, 0.35 + j * 0.12, c.z + Math.sin(a) * d, ry, s0 * (j ? 1.3 : 1.9));
        C.rgb(i, (t * 0.05 + j * 0.25) % 1, j * 0.31 + c.x * 0.01, Math.min(1, k * 2.5));
      }
    }
    C.end();
    this.iGlue.begin(); for (const g of this.glue) if (g.layer === layer) this.iGlue.push(g.x, 0, g.z); this.iGlue.end();
    this.disp.render(layer, t, YAW + G.R.yawOff);
    // the Litter Boxes: the lid's halves swing open, the gun comes up out of the tray and turns to its rat
    const [BA, BL, BG, BW] = this.iBox, ez = (k) => k * k * (3 - 2 * k);
    for (const I of this.iBox) I.begin();
    const box = (x, y, z, ry, k, a, kick) => {
      const o = ez(Math.min(1, k * 2)), u = ez(clamp(k * 1.7 - 0.7, 0, 1)), S = 1.2, c = Math.cos(ry), s = Math.sin(ry), h = y + (0.03 + 0.27 * u) * S;
      BA.push(x, y, z, ry, S);
      for (const d of [1, -1]) BL.push(x + c * 0.205 * S * d, y + 0.115 * S, z - s * 0.205 * S * d, d > 0 ? ry : ry + Math.PI, S, 0, -2.0 * o);
      if (u > 0.02) { const q = kick * 0.04, gx = x - Math.sin(a) * q, gz = z - Math.cos(a) * q; BG.push(gx, h, gz, a, S); BW.color(BW.push(gx, h, gz, a, S), 0xffffff, 1.8 + 3 * kick + 0.4 * Math.sin(t * 6)); }
    };
    for (const b of this.boxes) if (b.layer === layer) box(b.x, 0.01, b.z, 0.6, b.k, b.a, b.kick);
    for (const q of this.tosses) if (q.layer === layer) box(q.x, q.y + 0.1, q.z, t * 7, 0, 0, 0);
    for (const I of this.iBox) I.end();
    this.iMat.begin(); this.iMatGlow.begin(); this.iSticky.begin();
    for (const m of this.mats) {
      if (m.layer !== layer || (m.t < 3 && Math.sin(t * 22) < 0)) continue;
      const sk = G.up.stickyMat; // (v51) under the glue the grid glows steadily (its pulse would poke through the coat)
      this.iMat.push(m.x, 0, m.z); this.iMatGlow.push(m.x, 0.002 * Math.sin(t * 20), m.z, 0, 1, 0, 0, 1, sk ? 1 : 1 + Math.sin(t * 9) * 0.5, 1);
      if (sk) this.iSticky.push(m.x, 0, m.z, (Math.round(m.x + m.z) & 3) * 1.5708); // a quarter turn each, for variety
    }
    this.iMat.end(); this.iMatGlow.end(); this.iSticky.end();

    // floating text (screen-projected DOM)
    const cam = G.R.camera, w = G.R.w, h = G.R.h;
    for (const tx of this.texts) {
      const k = tx.t / 1.1;
      _v.set(tx.x, tx.y + (1 - k) * 1.2, tx.z).project(cam);
      tx.el.style.transform = `translate(${((_v.x + 1) / 2) * w}px, ${((1 - _v.y) / 2) * h}px) translate(-50%,-50%)`;
      tx.el.style.opacity = tx.layer === layer && _v.z < 1 ? String(Math.min(1, k * 2)) : '0'; // (v52: z > 1 is behind the camera, mirrored)
    }
  }
}
export { TUNE };
