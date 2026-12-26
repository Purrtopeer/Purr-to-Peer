// (v58) The nodes' sound: people can't hear it, rats can't stand it. Every node at TUNE.hum.hp or more keeps the Gnawers out of a
// ring round its house and porch (not the street), shown as a ring of light on the ground with waves running out to it. Only a Jammer
// rat mutes it: the ring turns violet and flickers, and the others can get in; once the Jammer is gone, every rat inside runs out.
// The King, the Queen and their children don't mind the sound, and a Jammer has its own noise.
import { RingGeometry, NormalBlending } from 'three';
import { COLS, ROWS, TUNE } from './config.js';
import { fxMat, U } from './gfx.js';
import { Inst } from './render.js';
import { damp } from './util.js';

// the ring: a circle pulled a little towards the corners of the house (|x/a|³ + |z/b|³ = 1), its middle ox east of the house's
const H = TUNE.hum, inside = (dx, dz, pad) => { const u = Math.abs(dx - H.ox) / (H.a + pad), v = Math.abs(dz) / (H.b + pad); return u * u * u + v * v * v < 1; };

export class Hum {
  constructor(G) {
    this.G = G; this.v = 0; this.uN = { value: 0 };
    const m = fxMat({ blending: NormalBlending });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.time; sh.uniforms.uHN = this.uN;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRg;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRg = position.xz;');
      // the instance colour's strength is its alpha: a bright rim, a soft glow and sound waves running outward up to it
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRg; uniform float uTime, uHN;').replace('#include <color_fragment>', `
        vec2 g = abs(vRg); g *= g * g;
        float ia = max(vColor.r, max(vColor.g, vColor.b)), d = pow(g.x + g.y, 0.3333), q = (d - 0.985) * 60.0;
        float w = 0.5 + 0.5 * sin((d * 9.0 - uTime * 1.3) * 7.5);
        float a = exp(-q * q) * 0.8 + exp(-abs(q) * 0.45) * 0.24 + w * w * w * 0.22 * smoothstep(0.7, 0.96, d) * step(d, 0.985);
        diffuseColor = vec4(vColor.rgb / max(ia, 0.001) * mix(1.5, 1.8, uHN), min(a, 1.0) * ia);`);
    };
    m.customProgramCacheKey = () => 'hum';
    this.inst = new Inst(new RingGeometry(0.68, 1.25, 72, 1).rotateX(-Math.PI / 2), m, 28, G.R.surface, { colors: true });
    this.inst.mesh.renderOrder = 1;
  }
  // The house whose sounding ring covers (x, z), or null. (The houses stand 20 m by 34 m apart; rings never meet.)
  at(x, z) {
    const c = Math.round((x - H.ox - COLS[0]) / 20), r = Math.round((z - ROWS[0]) / 34);
    if (c < 0 || c > 6 || r < 0 || r > 3) return null;
    const h = this.G.houses[r * 7 + c];
    return h.hum && inside(x - h.x, z - h.z, 0) ? h : null;
  }
  // Which nodes sound and which are muted (game.js updateCoverage, a few times a second).
  update(quiet) {
    let ch = false;
    for (const h of this.G.houses) {
      const n = h.node, ok = !!n && n.alive && n.popT >= 0 && n.hp >= H.hp && !this.G.silence, on = ok && !n.jammed;
      h.mute = ok && n.jammed;
      if (on === h.hum) continue;
      h.hum = on; ch = true;
      if (on && !quiet && this.G.mode === 'play') this.G.story.talk('sound', { soon: 1 });
    }
    if (ch) { this.v++; this.mask = null; this.G.rats.lootDirty = true; }
  }
  // The rats' way round the rings: every cell of the walking grid inside one carries its house's number (world.js field).
  avoid() {
    const n = this.G.surf.nav;
    if (this.mask && this.mask.length === n.nx * n.nz) return this.mask;
    const m = (this.mask = new Uint8Array(n.nx * n.nz));
    for (const h of this.G.houses) if (h.hum) for (let j = n.iz(h.z - 10); j <= n.iz(h.z + 10); j++) for (let i = n.ix(h.x - 10); i <= n.ix(h.x + 11); i++) {
      if (i >= 0 && j >= 0 && i < n.nx && j < n.nz && inside(n.cx(i) - h.x, n.cz(j) - h.z, 0.3)) m[j * n.nx + i] = h.id + 1;
    }
    return m;
  }
  render(dt) {
    const G = this.G, I = this.inst, t = G.time;
    this.uN.value = G.R.winBoost;
    I.begin();
    for (const h of G.houses) {
      const want = h.hum || h.mute ? 1 : 0;
      h.humK = damp(h.humK || 0, want, want ? 4 : 7, dt);
      if (h.humK < 0.02 || G.st.layer !== 'surface' || G.meet.on) continue;
      const k = h.humK, g = 0.55 + 0.45 * k, i = I.push(h.x + H.ox, 0.115, h.z, 0, 1, 0, 0, H.a * g, 1, H.b * g);
      if (h.mute) { const f = Math.sin(t * 23 + h.id) * Math.sin(t * 7.3 + h.id * 2) > 0.1 ? 0.8 : 0.16; I.rgb(i, 0.72 * f * k, 0.3 * f * k, f * k); }
      else I.rgb(i, 0, 0.64 * k, 0.8 * k);
    }
    I.end();
  }
}
