// (v58, the owner's idea of 23 December) Two inventors build for Purr: Bom Tuinn (#8 Maple Street) guns, Theo Novac (#1 Cinnamon Street) the
// rest. (v60, his script) Each greets him once their node is at 80%, and from then on, while it sounds, has one thing a day for him: a
// weapon he doesn't own yet waits in an open case on the porch (announced in a talk of its own), the next level of one he owns
// comes straight through the node. Bom's three guns come in the order of his talks. Orange hexagons on the map and the radar mark the two homes.
import { Group, Mesh, PlaneGeometry, CanvasTexture, SRGBColorSpace, NormalBlending } from 'three';
import { fxMat } from './gfx.js';
import { WEAPONS, DOC, BOMH, TUNE } from './config.js';
import { clamp, dist2, pick } from './util.js';
import { glowMat, waveRing, SHARED } from './models.js';
import { BOM, THEO, line } from './story.js';
import { Inst } from './render.js';
import { caseGeometry, showGeometry, inkMat, hdr, AM } from './guns.js';

// hi: the greeting (story.js TALKS; a new weapon's talk has the weapon's name); at: seconds into the day; pool: what they build, most: how many new ones
// a run (Bom's in this order), node: what comes with an upgrade ({w}: the weapon's name) and, the second time, the talk about it
const HOMES = [
  { id: BOMH, who: BOM, hi: 'bom', at: 24, pool: ['laser', 'hairball', 'fishbone', 'kibble'], most: 3, inTurn: true, node: 'Got your {w} upgrade, mighty, sent through the node. Good luck out there!', talk: 'manual' },
  { id: DOC, who: THEO, hi: 'theo', at: 62, pool: ['yarn', 'shuriken', 'static', 'bomb'], most: 2, node: 'I managed to squeeze more juice out of your {w}. Just sent the update to Mesh.', talk: 'idea' },
];

const DX = 0.56; // where the case stands: beside the way to the door, its open side to whoever comes up it

export class Gifts {
  constructor(G) {
    this.G = G;
    const [a, b] = caseGeometry(), wm = glowMat({ color: hdr(0xffffff, 2) });
    this.homes = HOMES.map((q) => { const g = new Group(); g.visible = false; const c = new Mesh(a, SHARED.lit); c.castShadow = true; g.add(c, new Mesh(b, wm)); G.R.ents.add(g); return { ...q, g, up: null, model: null, sign: this.sign(q) }; });
    this.ring = new Inst(waveRing(), inkMat(), 2, G.R.ents, { colors: true });
    this.wm = wm;
  }
  // (v62) over the garden path until he has met who lives there: the orange nut of the map, and the name
  sign(q) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 128;
    g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(64 + Math.sin(i * 1.0472) * 46, 64 + Math.cos(i * 1.0472) * 46); g.closePath(); g.fillStyle = '#ff8a1e'; g.strokeStyle = '#120c06'; g.lineWidth = 12; g.stroke(); g.fill();
    g.beginPath(); g.arc(64, 64, 19, 0, 6.3); g.fillStyle = '#120c06'; g.fill();
    g.font = '800 62px system-ui, sans-serif'; g.textBaseline = 'middle'; g.lineWidth = 14; const t = q.who.n.split(' ')[0]; g.strokeText(t, 128, 68); g.fillStyle = '#ffd9a8'; g.fillText(t, 128, 68);
    const map = new CanvasTexture(c), m = new Mesh(new PlaneGeometry(4.6, 1.15), fxMat({ map, blending: NormalBlending, fog: false, toneMapped: false, depthTest: false })); map.colorSpace = SRGBColorSpace; m.visible = false; m.renderOrder = 8; this.G.R.ents.add(m); return m;
  }
  met(b) { return this.G.story.told.has(b.hi); }
  reset() { for (const b of this.homes) { Object.assign(b, { due: 0, box: null, n: 0, call: 0, wait: 0, up: 0, nite: 0 }); b.g.visible = false; } this.told = 0; }
  // each morning both have something again (one that still waits on the porch stays; no second one beside it)
  morning() { for (const b of this.homes) b.due = 1; }

  update(dt) {
    const G = this.G, s = G.st, p = G.purr;
    const over = s.endless || s.phase === 'finale'; // (nothing new then; what waits can still be fetched)
    if (!this.told && s.phase === 'day' && s.phaseT > 14) { this.told = 1; const [a, b] = this.homes.map((q) => G.houses[q.id]); G.say('MESH', `${a.name} (${a.address}) and ${b.name} (${b.address}) are renowned inventors. They contributed a lot to the Open Source Foundation. Fix their nodes ASAP, Purr. They might be able to help…`); }
    for (const b of this.homes) {
      if (!this.met(b)) { // (v62) the moment his node works: by day he comes out, and that is a scene (meet.js; later, the first time Purr is at his house); by night Purr has a word
        const h = G.houses[b.id], n = h.node, up = !!n && n.alive && n.popT >= 0 && n.hp >= TUNE.hum.hp, was = b.up; b.up = up;
        if (over || !up) continue;
        if (G.isNight() && G.settings.meetFolk) { if (!was && !b.nite && p.repairing === n) { b.nite = 1; G.story.say('PURR', line('J-190'), { pause: true }); } } else if (!G.settings.meetFolk || (p.layer === 'surface' && dist2(p.x, p.z, h.x, h.z) < 150)) G.meet.home(b, () => { b.wait = G.time + 14; });
        continue;
      }
      if (!b.wait || G.time < b.wait) continue;
      if (b.box) {
        if (p.layer === 'surface' && p.pounceT <= 0 && dist2(p.x, p.z, b.x, b.z) < 1.2) { const k = b.box; b.box = null; G.up.gift(k); G.combat.burst(b.x, 0.6, b.z, AM, 16, 'surface', 4); if (k === 'laser') G.story.tell('J-139'); }
        else if ((b.call -= dt) <= 0) { b.call = 15; if (p.layer === 'surface' && dist2(p.x, p.z, b.x, b.z) > 150) G.incident(b.x, b.z, 'surface', 'gift'); }
      } else if (b.due && !over && s.phase !== 'dawn' && (s.phase !== 'day' || s.phaseT > b.at * (G.quick ? 0.55 : 1)) && G.houses[b.id].hum && G.heard()) this.give(b);
    }
  }
  give(b) {
    const G = this.G, W = G.up.weapons, h = G.houses[b.id], own = b.pool.filter((k) => W[k]), none = b.pool.filter((k) => !W[k]);
    const up = own.filter((k) => W[k] < 6).sort((x, y) => W[y] - W[x])[0], box = none.length && ((b.inTurn ? none[0] !== 'kibble' : own.length < b.most) || !up), k = box ? (b.inTurn ? none[0] : pick(none)) : up; // (the new ones first, then the best of theirs gets better)
    b.due = 0;
    if (!k) return;
    const w = WEAPONS[k].name;
    if (box) { // the talk about it, and as it begins the case stands on the porch
      G.story.talk(k, { soon: 1, w, go: () => {
        Object.assign(b, { box: k, call: 0, x: h.doorstep.x + DX * h.facing, z: h.doorstep.z });
        G.toast(`NEW WEAPON AT ${h.address.toUpperCase()}`, 'good'); G.S.build();
      } });
      return;
    }
    const p = G.purr; G.up.gift(k);
    if (p.layer === 'surface') G.combat.arc(h.tx, 3.4, h.tz, p.x, 0.6, p.z, AM);
    if (++b.n === 2) G.story.talk(b.talk, { now: 1, w }); else G.say(`${h.name} · ${h.address}`, b.node.replace('{w}', w), { resident: true, force: true });
  }

  render() {
    const G = this.G, t = G.time, on = G.st.layer === 'surface'; this.ring.begin();
    for (const b of this.homes) {
      const q = b.sign, h = G.houses[b.id]; q.visible = on && !this.met(b) && G.mode === 'play' && !G.R.cinematic && !G.st.endless;
      if (q.visible && (q.visible = dist2(G.purr.x, G.purr.z, h.x, h.front) < 1400)) { // in his street: over the path, or at the picture's edge on that side
        const c = G.R.camera, v = q.position.set(h.doorstep.x, 2.9 + Math.sin(t * 1.8) * 0.12, h.front + h.facing * 3.6).project(c), tall = G.R.w < G.R.h;
        v.x = clamp(v.x, -0.66, 0.66); v.y = clamp(v.y, tall ? -0.22 : -0.42, tall ? 0.18 : 0.7); v.unproject(c); q.quaternion.copy(c.quaternion); q.scale.setScalar(v.distanceTo(c.position) * 0.042 * (c.fov / 36));
      }
      b.g.visible = !!b.box && on; if (!b.g.visible) continue;
      const y = h.template === 1 ? 0.02 : 0.1;
      if (b.kind !== b.box) { // what hovers over the case: the gun itself, or a model of the rest
        b.kind = b.box; if (b.model) b.g.remove(b.model);
        const m = (b.model = new Group()), a = G.purrM.guns[b.box];
        if (a) for (const c of a.children) m.add(c.clone()); else { const [a, w] = showGeometry(b.box); if (a) m.add(new Mesh(a, SHARED.lit)); m.add(new Mesh(w, this.wm)); }
        m.scale.setScalar(a ? 1.9 : 1); b.g.add(m);
      }
      b.g.position.set(b.x, y, b.z); b.g.rotation.y = -h.facing * Math.PI / 2;
      b.model.position.y = 0.62 + 0.04 * Math.sin(t * 2.2 + b.id); b.model.rotation.y = t * 1.1;
      const ph = (t * 0.7 + b.id * 0.3) % 1; this.ring.color(this.ring.push(b.x, y + 0.03, b.z, 0, 0.4 + ph * 0.6, 0, 0, 0.4 + ph * 0.6, 1, 0.4 + ph * 0.6), AM, 1 - ph);
    }
    this.ring.end();
    this.wm.color.setScalar(1.7 + 0.5 * Math.sin(t * 4));
  }
}
