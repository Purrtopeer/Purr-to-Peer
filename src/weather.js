// Rainy nights: GPU-animated streaks and splash rings in a box that follows the camera (no per-drop work on the CPU),
// rippling puddles in the world shader (U.rain), a darker, mistier sky and now and then lightning with thunder.
// How many drops and splashes are drawn follows the graphics level.
import { InstancedMesh, InstancedBufferAttribute, PlaneGeometry, ShaderMaterial, AdditiveBlending, Vector2, Vector3, Color } from 'three';
import { U } from './gfx.js';

const HEAD = 'attribute vec4 aOff; uniform vec3 uC; uniform vec3 uS; uniform float uT; uniform float uAmt; uniform vec2 uWind; varying float vA; varying vec2 vUv;';
const DROP_V = `${HEAD}
void main() {
  float y = uS.y * (1.0 - fract(aOff.y + uT * (10.0 + aOff.w * 5.0) / uS.y));
  vec2 xz = uC.xz + (fract(aOff.xz - uC.xz / uS.xz) - 0.5) * uS.xz + uWind * y * 0.06;
  vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
  vec3 p = vec3(xz.x, y, xz.y) + right * position.x + vec3(uWind.x * 0.05, 1.0, uWind.y * 0.05) * position.y;
  vA = step(aOff.w, uAmt) * (1.0 - smoothstep(0.3, 0.5, length((xz - uC.xz) / uS.xz))) * smoothstep(4.0, 12.0, distance(p, cameraPosition));
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const DROP_F = 'uniform vec3 uCol; varying float vA; varying vec2 vUv; void main() { gl_FragColor = vec4(uCol * vA * smoothstep(0.0, 0.7, vUv.y) * (1.0 - smoothstep(0.92, 1.0, vUv.y)), 1.0); }';
const SPL_V = `${HEAD}
void main() {
  float ph = uT * 1.7 + aOff.w * 7.0, k = fract(ph), cyc = floor(ph);
  vec2 j = fract(sin(vec2(cyc * 12.9898 + aOff.x * 78.233, cyc * 39.346 + aOff.z * 11.135)) * 43758.5453);
  vec2 xz = uC.xz + (fract(aOff.xz + j - uC.xz / uS.xz) - 0.5) * uS.xz * 0.8;
  float r = 0.05 + k * 0.3;
  vA = step(aOff.w, uAmt) * (1.0 - k);
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * vec4(xz.x + position.x * r, 0.04, xz.y - position.y * r, 1.0);
}`;
const SPL_F = 'uniform vec3 uCol; varying float vA; varying vec2 vUv; void main() { float d = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(uCol * vA * smoothstep(0.62, 0.86, d) * (1.0 - smoothstep(0.88, 1.0, d)), 1.0); }';

const DROPS = [350, 800, 1600], SPLASHES = [70, 150, 280];

// Christmas edition (v27, v35): snow instead of rain. Soft round flakes in a box that follows the camera, drifting
// down, swaying, a little dimmer at night; light by day, heavier on and off. A blizzard (Royal nights) is another kind
// of storm: up to 7,000 finer flakes (by graphics level) driven sideways by a gusting wind, each drawn as a streak along
// its flight. The wind and the fall are summed on the CPU (uDr, uFall), so a gust never makes the flakes jump.
const FLAKES = [[350, 2200], [800, 4200], [1600, 7000]];
const FLAKE_V = `${HEAD} uniform vec2 uDr; uniform float uFall; uniform float uBl;
void main() {
  float sp = 0.7 + aOff.w * 0.8, y = uS.y * (1.0 - fract(aOff.y + uFall * sp / uS.y));
  vec2 xz = uC.xz + (fract(aOff.xz + (uDr + vec2(sin(uT * 0.9 + aOff.x * 40.0), cos(uT * 0.7 + aOff.z * 40.0)) * (0.5 + uBl) - uC.xz) / uS.xz) - 0.5) * uS.xz;
  vec3 c = vec3(xz.x, y, xz.y), v = vec3(uWind.x, -sp * (1.0 + uBl * 1.6), uWind.y), a = normalize(v), b = normalize(cross(a, vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])));
  float r = (0.035 + aOff.w * 0.045) * (1.0 - 0.15 * uBl), L = r + length(v) * 0.02;
  vA = step(aOff.w, uAmt) * (1.0 - smoothstep(0.3, 0.5, length((xz - uC.xz) / uS.xz))) * smoothstep(3.0, 9.0, distance(c, cameraPosition)) * pow(r / L, 0.3);
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * vec4(c + a * position.y * L + b * position.x * r, 1.0);
}`;
const FLAKE_F = 'uniform vec3 uCol; varying float vA; varying vec2 vUv; void main() { float a = vA * (1.0 - smoothstep(0.25, 1.0, length(vUv - 0.5) * 2.0)); gl_FragColor = vec4(uCol, a * 0.9); }';
export class Snow {
  constructor(R) {
    const n = FLAKES[2][1], geo = new PlaneGeometry(2, 2), off = new Float32Array(n * 4);
    for (let i = 0; i < off.length; i++) off[i] = Math.random();
    geo.setAttribute('aOff', new InstancedBufferAttribute(off, 4));
    this.mesh = new InstancedMesh(geo, new ShaderMaterial({ vertexShader: FLAKE_V, fragmentShader: FLAKE_F, transparent: true, depthWrite: false,
      uniforms: { uC: { value: new Vector3() }, uS: { value: new Vector3(34, 16, 34) }, uT: U.time, uAmt: { value: 0.4 }, uWind: { value: new Vector2() }, uCol: { value: new Color(1, 1, 1) },
        uDr: { value: new Vector2() }, uFall: { value: 0 }, uBl: { value: 0 } } }), n);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
    R.surface.add(this.mesh);
    this.amt = 0.4; this.bliz = 0; this.dx = this.dz = this.fall = 0;
  }
  // storm: a blizzard (Royal nights); night: 0..1, to dim the flakes; q: graphics level; gust: the wind's gusts now
  // (0.2..1, from the sound of the wind)
  update(dt, cx, cz, q, time, storm, night, gust) {
    const want = storm ? 0.95 : 0.3 + 0.32 * (0.5 + 0.5 * Math.sin(time / 37) * Math.sin(time / 13 + 1));
    this.amt += (want - this.amt) * Math.min(1, dt / 6);
    const b = (this.bliz += ((storm ? 1 : 0) - this.bliz) * Math.min(1, dt / 8)), w = 0.32 + b * 9 * (0.45 + 0.75 * gust), u = this.mesh.material.uniforms;
    this.dx = (this.dx + w * 0.94 * dt) % 34; this.dz = (this.dz + w * 0.34 * dt) % 34; this.fall += dt * (1 + b * 1.6);
    this.mesh.count = Math.round(FLAKES[q][0] + (FLAKES[q][1] - FLAKES[q][0]) * b);
    u.uAmt.value = this.amt; u.uC.value.set(cx, 0, cz); u.uCol.value.setRGB(1 - 0.2 * b, 1 - 0.16 * b, 1 - 0.1 * b).multiplyScalar(1 - 0.45 * night * (1 - 0.4 * b)); // (driving snow a little grey against the white ground)
    u.uWind.value.set(w * 0.94, w * 0.34); u.uDr.value.set(this.dx, this.dz); u.uFall.value = this.fall; u.uBl.value = b;
  }
}

export class Rain {
  constructor(R) {
    this.R = R; this.amt = 0; this.flashT = 10; this.fl = 0; this.thunderT = -1;
    const mk = (geo, n, V, F, col) => {
      const off = new Float32Array(n * 4);
      for (let i = 0; i < off.length; i++) off[i] = Math.random();
      geo.setAttribute('aOff', new InstancedBufferAttribute(off, 4));
      const mat = new ShaderMaterial({ vertexShader: V, fragmentShader: F, transparent: true, depthWrite: false, blending: AdditiveBlending,
        uniforms: { uC: { value: new Vector3() }, uS: { value: new Vector3(30, 14, 30) }, uT: U.time, uAmt: { value: 0 }, uWind: { value: new Vector2(1.3, 0.5) }, uCol: { value: new Color(col) } } });
      const m = new InstancedMesh(geo, mat, n);
      m.frustumCulled = false; m.count = 0; m.renderOrder = 3;
      R.surface.add(m);
      return m;
    };
    this.drops = mk(new PlaneGeometry(0.02, 0.62).translate(0, 0.31, 0), DROPS[2], DROP_V, DROP_F, 0x4c5a6e);
    this.splash = mk(new PlaneGeometry(1, 1), SPLASHES[2], SPL_V, SPL_F, 0x62748c);
  }
  // on: rain wanted now; (cx, cz): camera target; q: graphics level. Returns the lightning flash (0..1) and calls
  // thunder() a moment after each strike.
  update(dt, on, cx, cz, q, thunder) {
    this.amt = Math.max(0, Math.min(1, this.amt + (on ? dt / 8 : -dt / 5)));
    const a = this.amt;
    for (const [m, n] of [[this.drops, DROPS[q]], [this.splash, SPLASHES[q]]]) {
      m.count = a > 0.01 ? n : 0;
      m.material.uniforms.uAmt.value = a;
      m.material.uniforms.uC.value.set(cx, 0, cz);
    }
    this.R.rain = a; U.rain.value = a;
    this.flashT -= dt; this.fl = Math.max(0, this.fl - dt * 3);
    if (a > 0.7 && this.flashT <= 0) { this.flashT = 9 + Math.random() * 16; this.fl = 1; this.thunderT = 0.5 + Math.random() * 1.6; }
    if (this.thunderT > 0 && (this.thunderT -= dt) <= 0) thunder();
    // a strike is two quick flickers
    return this.fl > 0 ? this.fl * (this.fl > 0.7 || (this.fl < 0.45 && this.fl > 0.25) ? 1 : 0.2) : 0;
  }
}
