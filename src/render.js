// Renderer: physically based scene (image-based sky lighting, soft sun shadows, lamp lights),
// the two layer groups, the diagonal 3/4 camera, lighting presets per time of day.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Color, Fog, HemisphereLight, DirectionalLight, PointLight,
  PCFSoftShadowMap, InstancedMesh, Object3D, Vector3, DynamicDrawUsage, Mesh, NoToneMapping,
} from 'three';
import { clamp, damp, lerp, hyp3 } from './util.js';
import { Post, bakeMaterials, skyEnv, U } from './gfx.js';
import { TOUCH } from './config.js';

export const PITCH = 0.74;
export const YAW = 0.55; // diagonal 3/4 view: fronts and sides of houses both read, like the concept art

// Lighting presets. Colours are sRGB hex; sunI/envI in renderer units; exp = exposure into the ACES curve.
export const LIGHT = {
  dawn: { env: 'dawn', fog: 0xc8b9d6, near: 45, far: 150, sky: 0xffe2d2, ground: 0x6e6a5a, hemi: 0.25, sun: 0xffc596, sunI: 2.6, dir: [-0.9, 0.42, 0.5], envI: 0.9, exp: 1.05, purr: 0, lamps: 0.3, win: 0.25, tint: [1.03, 0.99, 0.97], sat: 1.06, bloom: 0.35, lift: [0.012, 0.0, 0.018] },
  day: { env: 'day', fog: 0xbcd7ea, near: 55, far: 175, sky: 0xdcefff, ground: 0x7b8a5a, hemi: 0.2, sun: 0xfff0dc, sunI: 3.3, dir: [-0.55, 0.85, 0.42], envI: 0.85, exp: 1.0, purr: 0, lamps: 0, win: 0, tint: [1.02, 1.0, 0.98], sat: 1.1, bloom: 0.22, lift: [0.0, 0.0, 0.008] },
  sunset: { env: 'sunset', fog: 0xe3a27c, near: 40, far: 145, sky: 0xffbb92, ground: 0x5c4252, hemi: 0.22, sun: 0xff9a52, sunI: 2.9, dir: [0.85, 0.36, 0.45], envI: 0.95, exp: 1.05, purr: 1.2, lamps: 0.7, win: 0.7, tint: [1.07, 0.98, 0.93], sat: 1.1, bloom: 0.45, lift: [0.015, 0.004, 0.0] },
  night: { env: 'night', fog: 0x121e3c, near: 28, far: 105, sky: 0x7393dc, ground: 0x2a2f48, hemi: 0.28, sun: 0xa9c0ff, sunI: 0.75, dir: [0.35, 1.0, 0.5], envI: 0.62, exp: 1.38, purr: 3.0, lamps: 1.0, win: 1.0, tint: [0.95, 0.98, 1.07], sat: 1.04, bloom: 0.7, lift: [0.0, 0.006, 0.022] },
  sewer: { env: 'sewer', fog: 0x050908, near: 13, far: 46, sky: 0xa9b8b4, ground: 0x1e2220, hemi: 0.45, sun: 0xd8e0dc, sunI: 0.9, dir: [0.25, 1.0, 0.5], envI: 0.5, exp: 1.32, purr: 3.0, lamps: 1.0, win: 1.0, tint: [1.0, 1.0, 0.99], sat: 1.06, bloom: 0.32, lift: [0.0, 0.006, 0.004] },
};
// the AgX curve wants a touch more exposure; colour is kept natural (slightly under the raw palette)
for (const k in LIGHT) { LIGHT[k].exp *= 1.12; LIGHT[k].sat *= 0.95; }
Object.assign(LIGHT.day, { cloud: 1 }); Object.assign(LIGHT.dawn, { cloud: 0.6, wet: __XMAS__ ? 0 : 0.45 }); Object.assign(LIGHT.sunset, { cloud: 0.7, wet: __XMAS__ ? 0 : 0.15 });
Object.assign(LIGHT.night, { wet: __XMAS__ ? 0 : 0.85 }); // (the Christmas edition is frozen, never wet)
const ENV = {
  day: { zen: 0x3a78c8, hor: 0xe2eef5, gnd: 0x8a8e84, sunDir: [-0.55, 0.85, 0.42], sunCol: 0xfff2dc, sunK: 1.0, glow: 0x0c1418 },
  dawn: { zen: 0x50609a, hor: 0xf2c6b0, gnd: 0x726c62, sunDir: [-0.9, 0.42, 0.5], sunCol: 0xffc090, sunK: 1.0, glow: 0x201010 },
  sunset: { zen: 0x3a3f80, hor: 0xffa36a, gnd: 0x6a5048, sunDir: [0.85, 0.36, 0.45], sunCol: 0xff9a50, sunK: 1.2, glow: 0x301408 },
  night: { zen: 0x050a1a, hor: 0x1b2a52, gnd: 0x0c0e16, sunDir: [0.35, 1.0, 0.5], sunCol: 0x9fb8ff, sunK: 0.15, sunSize: 3, glow: 0x2a1a10 },
  sewer: { zen: 0x0e1214, hor: 0x1d2522, gnd: 0x0a0d0c, sunDir: [0, 1, 0], sunCol: 0x9fffd0, sunK: 0.04, sunSize: 6, glow: 0x06120c },
};

const _c1 = new Color(), _c2 = new Color(), _v = new Vector3();
const mixHex = (out, a, b, t) => out.set(a).lerp(_c2.set(b), t);

export class Renderer {
  constructor(canvas) {
    const dpr = window.devicePixelRatio || 1;
    this.r = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.r.info.autoReset = false; // reset once per frame in render(), so the counts cover the whole frame
    // Computer or phone is decided by the pointer, not by the size of the window: a computer showing the game in a
    // small window still gets the computer's graphics (the window size only sets the resolution). Computers get full
    // Retina resolution and 1024 px material layers; touch devices stay lighter, and phone-sized ones ("small") most.
    this.desk = !TOUCH;
    this.small = TOUCH && Math.min(screen.width || 1e4, screen.height || 1e4, window.innerWidth, window.innerHeight) < 600;
    this.maxPR = Math.min(dpr, this.small ? 1.5 : this.desk ? 2 : 1.75);
    this.pr = this.maxPR;
    this.r.setPixelRatio(this.pr);
    this.r.toneMapping = NoToneMapping;
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = PCFSoftShadowMap;
    bakeMaterials(this.r, this.desk ? 1024 : 512);
    this.envs = {};
    for (const k in ENV) this.envs[k] = skyEnv(this.r, ENV[k]);
    // HDR targets need a colour-buffer-float extension; fall back to 8-bit targets rather than a black screen
    const ex = this.r.extensions, fl = ex.has('EXT_color_buffer_float');
    this.post = new Post(this.r, { half: fl || ex.has('EXT_color_buffer_half_float'), msaa: fl });
    if (this.small) { this.post.setMSAA(false); this.post.dofOn = false; }
    this.grade = { tint: new Color(1, 1, 1), sat: 1.05, bloom: 0.3, exp: 1, lift: new Color(0, 0, 0) };
    this.scene = new Scene();
    this.scene.background = new Color(0x9fd3f0);
    this.scene.fog = new Fog(0x9fd3f0, 70, 190);
    this.scene.environment = this.envs.day;
    this.camera = new PerspectiveCamera(36, 1, 0.3, 420);
    this.surface = new Group();
    this.sewer = new Group();
    this.sewer.visible = false;
    this.ents = new Group();
    this.fx = new Group();
    this.scene.add(this.surface, this.sewer, this.ents, this.fx);
    this.hemi = new HemisphereLight(0xe6f6ff, 0x6e8f4c, 0.2);
    this.sun = new DirectionalLight(0xfff1d6, 3.2);
    this.sun.castShadow = true;
    const ms = this.desk ? 4096 : this.small ? 1024 : 2048;
    this.sun.shadow.mapSize.set(ms, ms);
    const sc = this.sun.shadow.camera;
    sc.left = -18; sc.right = 18; sc.top = 18; sc.bottom = -18; sc.near = 1; sc.far = 160;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.purrLight = new PointLight(0x8ff0ff, 0, 9, 2);
    // a small pool of real lamp lights that follows the camera (nearest street lamps)
    this.lampLights = [0, 1, 2].map(() => { const l = new PointLight(0xffb468, 0, 11.5, 2); this.scene.add(l); return l; });
    this.lampPos = [];
    this.scene.add(this.hemi, this.sun, this.sun.target, this.purrLight);
    this.layer = 'surface';
    this.target = new Vector3();
    this.zoom = 1;
    this.yawOff = 0; this.yaw = YAW; // the player can turn the camera around Purr (yawOff on top of the diagonal)
    this.shake = 0;
    this.dirV = new Vector3(-0.45, 1, 0.4).normalize();
    this.lampMats = [];
    this.winBoost = 0; this.lamps = 0;
    this.envKey = 'day';
    this.cinematic = null; // { x, z, dist } overrides follow target
    this.low = 0; this.room = 45; this.slope = PITCH; // (v78) how low the player has tilted it (0..1), how far behind Purr there is room for it, the height's own angle
    this.w = 1; this.h = 1;
    this.q = this.desk ? 2 : 1; this.autoQ = true; // graphics level in use (0 low, 1 medium, 2 high); see setQuality
  }

  // Graphics level. 'auto' keeps the device defaults (High on computers, Medium on phones) and lets the frame-time
  // monitor step down; 'low' / 'medium' / 'high' pin resolution, anti-aliasing, depth of field, ambient occlusion,
  // shadow detail and grass. this.q also tells the game which extra effects to run (rain density, heat shimmer...).
  setQuality(lv) {
    const P = this.post, auto = lv === 'auto', q = auto ? (this.desk ? 2 : 1) : { low: 0, medium: 1, high: 2 }[lv];
    this.q = q; this.autoQ = auto;
    P.setMSAA(auto ? !this.small : q === 2);
    P.dofOn = auto ? !this.small : q === 2;
    P.aoOn = auto || q > 0;
    P.bloomOn = true;
    if (!this.r.shadowMap.enabled) { this.r.shadowMap.enabled = true; this.sun.castShadow = true; this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
    const ms = auto ? (this.desk ? 4096 : this.small ? 1024 : 2048) : [1024, 2048, 4096][q];
    if (this.sun.shadow.mapSize.x !== ms) { this.sun.shadow.mapSize.set(ms, ms); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    if (this.grass) { this.grass.density(q ? 1 : 0.6); this.grassThin = !q; if (this.grass.cover) this.grass.cover.density([0.35, 0.65, 1][q]); }
    U.caus.value = q ? 1 : 0;
    const pr = auto ? this.maxPR : Math.min(window.devicePixelRatio || 1, [1, 1.5, 2][q]);
    if (pr !== this.pr) { this.pr = pr; this.r.setPixelRatio(pr); this.resize(this.w, this.h); }
  }

  // Adaptive quality for older phones: MSAA, depth of field, bloom, resolution, shadow detail, shadows.
  degrade() {
    const P = this.post;
    if (P.msaa) { P.setMSAA(false); return 'msaa off'; }
    if (P.dofOn) { P.dofOn = false; return 'dof off'; }
    if (P.aoOn) { P.aoOn = false; return 'ambient occlusion off'; }
    if (this.grass && !this.grassThin) { this.grassThin = true; this.grass.thin(); return 'grass thinned'; }
    if (this.pr > 1.01) { this.pr = Math.max(1, this.pr - 0.25); this.r.setPixelRatio(this.pr); this.resize(this.w, this.h); return `resolution ${this.pr.toFixed(2)}x`; }
    if (P.bloomOn) { P.bloomOn = false; return 'bloom off'; }
    if (this.sun.shadow.mapSize.x > 1024) { const n = this.sun.shadow.mapSize.x / 2; this.sun.shadow.mapSize.set(n, n); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; return `shadow map ${n}`; }
    if (this.r.shadowMap.enabled) { this.r.shadowMap.enabled = false; this.sun.castShadow = false; this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); return 'shadows off'; }
    return '';
  }
  resize(w, h) {
    this.w = w; this.h = h;
    this.r.setSize(w, h, false);
    this.post.setSize(w * this.pr, h * this.pr);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // Horizontal metres visible around Purr: tighter on portrait phones.
  coverage() {
    const a = this.w / this.h;
    const base = a < 1 ? 9.5 : a < 1.4 ? 13 : 16.5;
    return base * this.zoom;
  }

  follow(x, z, dt, snap = false) {
    const tgt = this.cinematic || { x, z };
    if (snap || tgt.snap) this.target.set(tgt.x, 0, tgt.z);
    else { const k = 6 + 30 * this.low; this.target.x = damp(this.target.x, tgt.x, k, dt); this.target.z = damp(this.target.z, tgt.z, k, dt); }
    const cam = this.camera;
    const hfov = 2 * Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect);
    // the High and Top cameras climb and tilt toward a map-like view (zoom 1.15 -> 2.6)
    const up = this.cinematic ? 0 : clamp((this.zoom - 1.15) / 1.45, 0, 1), lift = up * up * (3 - 2 * up);
    // plus the player's own tilt (middle-drag / Shift + scroll), kept between Purr's own height (v78, the owner: "to be able to see further ahead"; until then 26 degrees) and a near top-down view
    const slope = this.slope = PITCH + 0.32 * lift, pitch = this.cinematic ? this.cinematic.pitch || PITCH : clamp(slope + (this.tilt || 0), 0.045, 1.42);
    const low = this.low = this.cinematic ? 0 : clamp((0.45 - pitch) / 0.4, 0, 1);
    const yaw = this.yaw = this.cinematic ? this.cinematic.yaw ?? YAW : YAW + this.yawOff, SY = Math.sin(yaw), CY = Math.cos(yaw);
    this.pitch = pitch;
    const base = this.coverage() / this.zoom; // cinematics (title, outro) ignore the player's camera height
    let D = ((this.cinematic ? base : base * this.zoom) / 2) / Math.tan(hfov / 2);
    const dRef = clamp((base / 2) / Math.tan(hfov / 2), 9, 50);
    D = this.cinematic?.m || clamp(D, 9, 90) * (this.cinematic?.dist || 1);
    // push the fog back by however much further the camera sits than at the default height
    const fa = this.cinematic ? 0 : Math.max(0, D - dRef);
    if (fa > 0 && this.scene.fog) { this.scene.fog.near += fa; this.scene.fog.far += fa * 1.25; }
    let sx = 0, sz = 0;
    if (this.shake > 0) { sx = (Math.random() - 0.5) * this.shake; sz = (Math.random() - 0.5) * this.shake; this.shake = Math.max(0, this.shake - dt * 2.2); }
    // (v78) down there it comes nearer to Purr when a house, a fence or a car stands behind him (room: game.js); nearer than 3.5 m the wall opens for it (gfx.js, the see-through hole)
    if (low) D = Math.min(D, Math.max(this.room, 3.5) + 45 * (1 - low));
    const hz = Math.cos(pitch) * D, y = this.cinematic?.y || low * 0.65;
    const far = low ? this.scene.fog.far + 9 : 420; if (Math.abs(cam.far - far) > 2) { cam.far = far; cam.updateProjectionMatrix(); } // nothing is drawn that the haze hides
    cam.position.set(this.target.x + sx + SY * hz, y + Math.sin(pitch) * D, this.target.z + sz + CY * hz);
    cam.lookAt(this.target.x + sx, this.cinematic?.y || 0.4 + low * 0.6, this.target.z + sz);
    // keep the shadow frustum centred on the action
    const s = this.sun;
    const ah = 2 + 10 * low, cx = this.target.x - SY * ah, cz = this.target.z - CY * ah;
    s.target.position.set(cx, 0, cz);
    s.position.set(cx + this.dirV.x * 70, this.dirV.y * 70, cz + this.dirV.z * 70);
    const half = clamp(D * 0.95, 11 + (this.small ? 4 : 11) * low, 30 + 18 * lift);
    const sc = s.shadow.camera;
    if (Math.abs(sc.right - half) > 0.5) { sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.updateProjectionMatrix(); }
    if (this.boom) { this.boom.t -= dt; if (this.boom.t <= 0) this.boom = null; }
    this.updateLampLights();
  }

  // A short orange light pulse for explosions (borrows the farthest lamp light, so no shader recompiles).
  boomLight(x, y, z, r, c = 0xff7a2e) { this.boom = { x, y, z, r, c, t: 0.5, T: 0.5 }; }

  updateLampLights() {
    this.lampLightsBase();
    const L = this.lampLights, l = L[L.length - 1], b = this.boom; for (const q of L) q.color.setHex(0xffb468);
    if (b) { const k = b.t / b.T; l.position.set(b.x, b.y, b.z); l.color.setHex(b.c); l.intensity = 75 * k * k * (b.r / 2.6); }
  }
  lampLightsBase() {
    const sew = this.layer === 'sewer', L = this.lampLights, k = sew ? 0.55 : this.lamps, list = sew ? this.lampPosSewer || [] : this.lampPos;
    if (k <= 0.01 || !list.length) { for (const l of L) l.intensity = 0; return; }
    const tx = this.target.x, tz = this.target.z, pw = this.pow;
    // (v51) a street lamp shines only with its house's power (p[3]: that house; the sewer's lamps always)
    const on = (p) => (p[3] >= 0 && pw ? pw[p[3]] : 1);
    const near = list.filter((p) => on(p) > 0.02).map((p) => [p, (p[0] - tx) ** 2 + (p[2] - tz) ** 2]).sort((a, b) => a[1] - b[1]);
    L.forEach((l, i) => { // (v67: about half on snow, which throws it all back: Purr stood in a white glare under a lamp)
      const e = near[i]; if (!e) { l.intensity = 0; return; }
      const d = Math.sqrt(e[1]);
      l.position.set(e[0][0], e[0][1], e[0][2]);
      l.intensity = (sew ? 62 : __XMAS__ ? 115 : 210) * k * on(e[0]) * (1 - clamp((d - 12) / 10, 0, 1));
    });
  }

  setLayer(layer) {
    this.layer = layer;
    this.surface.visible = layer === 'surface';
    this.sewer.visible = layer === 'sewer';
    // the soft shade on the ground round houses, fences and trees is the streets' only (v58: it lay on the sewers' floor too)
    if (this.groundMap) U.gaoMin.value.copy(this.groundMap.min).addScalar(layer === 'surface' ? 0 : 1e5);
  }

  // Blend two lighting presets.
  applyLight(a, b, t, flash = 0) {
    const A = LIGHT[a], B = LIGHT[b] || A;
    const bg = mixHex(_c1, A.fog, B.fog, t);
    this.scene.background.copy(bg);
    this.scene.fog.color.copy(bg);
    this.scene.fog.near = lerp(A.near, B.near, t);
    this.scene.fog.far = lerp(A.far, B.far, t);
    this.hemi.color.copy(mixHex(_c1, A.sky, B.sky, t));
    this.hemi.groundColor.copy(mixHex(_c1, A.ground, B.ground, t));
    this.hemi.intensity = lerp(A.hemi, B.hemi, t) + flash;
    this.sun.color.copy(mixHex(_c1, A.sun, B.sun, t));
    this.sun.intensity = lerp(A.sunI, B.sunI, t) + flash * 2;
    this.dirV.set(lerp(A.dir[0], B.dir[0], t), lerp(A.dir[1], B.dir[1], t), lerp(A.dir[2], B.dir[2], t)).normalize();
    U.sun.value.copy(this.dirV);
    U.wetN.value = lerp(A.wet || 0, B.wet || 0, t); U.cloud.value = lerp(A.cloud || 0, B.cloud || 0, t);
    // rain: mist closes in, the sky and sun dim, every street gets wet; lightning lifts everything for a moment
    const rn = !__XMAS__ && this.layer === 'surface' ? this.rain || 0 : 0, lf = rn * (this.rainFlash || 0);
    if (rn) {
      this.scene.fog.near *= 1 - 0.4 * rn; this.scene.fog.far *= 1 - 0.28 * rn;
      this.scene.fog.color.multiplyScalar(1 - 0.22 * rn).lerp(_c2.set(0x8a9cd8), lf * 0.2); this.scene.background.copy(this.scene.fog.color);
      this.hemi.intensity = this.hemi.intensity * (1 - 0.12 * rn) + lf * 0.7; this.sun.intensity = this.sun.intensity * (1 - 0.45 * rn) + lf * 2.2;
      U.wetN.value = Math.max(U.wetN.value, rn); U.cloud.value = Math.max(U.cloud.value, rn * 0.8);
    }
    // (the Christmas edition, v35) a blizzard: the snow closes in, the haze pales, the sun or moon is veiled
    if (__XMAS__ && this.layer === 'surface' && this.bliz) {
      const b = this.bliz;
      this.scene.fog.near *= 1 - 0.45 * b; this.scene.fog.far *= 1 - 0.35 * b;
      this.scene.fog.color.lerp(_c2.set(0xdde4ec), 0.08 * b); this.scene.background.copy(this.scene.fog.color);
      this.sun.intensity *= 1 - 0.35 * b; this.hemi.intensity *= 1 + 0.25 * b;
    }
    const ek = t < 0.5 ? A.env : B.env;
    if (ek !== this.envKey) { this.envKey = ek; this.scene.environment = this.envs[ek]; }
    this.scene.environmentIntensity = lerp(A.envI, B.envI, t);
    this.purrLight.intensity = lerp(A.purr, B.purr, t) * 1.6;
    const lamps = lerp(A.lamps, B.lamps, t);
    for (const m of this.lampMats) m.color.setScalar(0.3 + lamps * 3.2);
    this.lamps = lamps; if (this.lampK) this.lampK.value = lamps; // (v51: unpowered street lamps stay at day level, game.js)
    this.winBoost = lerp(A.win, B.win, t);
    const g = this.grade;
    g.tint.setRGB(lerp(A.tint[0], B.tint[0], t), lerp(A.tint[1], B.tint[1], t), lerp(A.tint[2], B.tint[2], t));
    g.lift.setRGB(lerp(A.lift[0], B.lift[0], t), lerp(A.lift[1], B.lift[1], t), lerp(A.lift[2], B.lift[2], t));
    g.sat = lerp(A.sat, B.sat, t); g.bloom = lerp(A.bloom, B.bloom, t); g.exp = lerp(A.exp, B.exp, t) + flash * 0.4;
  }

  render() {
    const cu = this.post.comp.uniforms, g = this.grade;
    cu.uTint.value.copy(g.tint);
    cu.uLift.value.copy(g.lift);
    cu.uSat.value = g.sat;
    cu.uBloom.value = g.bloom;
    cu.uExp.value = g.exp;
    cu.uDof.value = this.cinematic ? 0.25 : 0.5 - 0.3 * this.low;
    cu.uTime.value = U.time.value;
    this.r.info.reset();
    this.post.render(this.scene, this.camera);
  }
  tick(t) { U.time.value = t; }
}

// Pooled InstancedMesh: begin(), push(...) each frame, end().
const _o = new Object3D();
export class Inst {
  constructor(geo, mat, max, parent, opt = {}) {
    this.mesh = new InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = !!opt.shadow;
    this.mesh.receiveShadow = !!opt.receive;
    this.max = max; this.n = 0;
    if (opt.colors) {
      for (let i = 0; i < max; i++) this.mesh.setColorAt(i, _c1.setRGB(1, 1, 1));
      this.mesh.instanceColor.setUsage(DynamicDrawUsage);
    }
    this.mesh.count = 0;
    parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  push(x, y, z, ry = 0, s = 1, rx = 0, rz = 0, sx = s, sy = s, sz = s) {
    if (this.n >= this.max) return -1;
    _o.position.set(x, y, z);
    _o.rotation.set(rx, ry, rz);
    _o.scale.set(sx, sy, sz);
    _o.updateMatrix();
    this.mesh.setMatrixAt(this.n, _o.matrix);
    return this.n++;
  }
  // A thin box stretched between two points (beams, arcs, links).
  beam(x0, y0, z0, x1, y1, z1, t) {
    if (this.n >= this.max) return -1;
    const len = hyp3(x1 - x0, y1 - y0, z1 - z0) || 0.001;
    _o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    _o.scale.set(t, t, len);
    _o.lookAt(x1, y1, z1);
    _o.updateMatrix();
    this.mesh.setMatrixAt(this.n, _o.matrix);
    return this.n++;
  }
  color(i, c, k = 1) {
    if (i < 0 || !this.mesh.instanceColor) return;
    _c1.set(c);
    this.mesh.setColorAt(i, k === 1 ? _c1 : _c1.multiplyScalar(k));
  }
  rgb(i, r, g, b) { if (i >= 0 && this.mesh.instanceColor) this.mesh.setColorAt(i, _c1.setRGB(r, g, b)); }
  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

export { Mesh };
