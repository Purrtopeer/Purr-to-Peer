// Ambient life for the surface: fireflies over the lawns at night (dust motes catching the sun by day),
// warm light spilling from lit windows onto porches and lawns, and steam curling out of storm drains
// after dark. All GPU-animated or a handful of instances, so they cost almost nothing per frame.
import { Points, BufferGeometry, Float32BufferAttribute, ShaderMaterial, AdditiveBlending, Mesh, PlaneGeometry, MeshBasicMaterial, MeshStandardMaterial, Color, Vector2, ConeGeometry, InstancedMesh, InstancedBufferAttribute, Object3D, DoubleSide } from 'three';
import { U, radialTexture, puffMat } from './gfx.js';
import { Inst, PITCH, YAW } from './render.js';

// ------------------------------------------------------------------ fireflies / motes
export function fireflies(R, gmap) {
  const N = R.small ? 160 : 300, a = new Float32Array(N * 4), p = new Float32Array(N * 3);
  let s = 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < N * 4; i++) a[i] = rnd();
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setAttribute('aSeed', new Float32BufferAttribute(a, 4));
  const win = R.small ? new Vector2(20, 22) : new Vector2(30, 24), base = win.clone();
  const uni = { uTime: U.time, uWinMin: { value: new Vector2() }, uWin: { value: win }, uNight: { value: 0 }, uG: { value: gmap.tex }, uGmin: { value: gmap.min }, uGsize: { value: gmap.size }, uPx: { value: 1 } };
  const mat = new ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uTime, uNight, uPx; uniform vec2 uWinMin, uWin, uGmin, uGsize; uniform sampler2D uG;
      varying float vB; varying float vN;
      void main() {
        vec2 b = uWinMin + mod(aSeed.xy * uWin - uWinMin, uWin);
        float t = uTime * (0.25 + aSeed.z * 0.3) + aSeed.w * 40.0;
        vec2 xz = b + vec2(sin(t * 0.9) + sin(t * 0.37 + 2.0), cos(t * 0.7) + sin(t * 0.53)) * 0.6;
        float lawn = texture2D(uG, (xz - uGmin) / uGsize).g;
        float y = 0.25 + aSeed.z * 1.4 + sin(t * 1.3) * 0.18;
        vec4 mv = modelViewMatrix * vec4(xz.x, y, xz.y, 1.0);
        gl_Position = projectionMatrix * mv;
        float blink = pow(max(0.0, sin(uTime * (1.1 + aSeed.w) + aSeed.x * 31.0)), 3.0);
        vN = uNight;
        vB = (0.25 + 0.75 * blink) * smoothstep(0.1, 0.4, lawn) * smoothstep(0.3, 0.8, uNight);
        gl_PointSize = vB < 0.01 ? 0.0 : uPx * (0.16 + blink * 0.18) / -mv.z;
      }`,
    fragmentShader: /* glsl */`
      varying float vB; varying float vN;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0, k = exp(-d * d * 5.0) - 0.0067;
        if (k <= 0.0) discard;
        gl_FragColor = vec4(vec3(0.85, 1.0, 0.32) * 4.0 * k * vB, 1.0);
      }`,
  });
  const pts = new Points(g, mat);
  pts.frustumCulled = false;
  return {
    mesh: pts,
    update(tx, tz, night, k = 1) {
      if (win.x !== base.x * k) win.copy(base).multiplyScalar(k);
      uni.uWinMin.value.set(tx - win.x / 2, tz - win.y / 2);
      uni.uNight.value = night;
      uni.uPx.value = R.h * R.pr / (2 * Math.tan((R.camera.fov * Math.PI) / 360));
    },
  };
}


// ------------------------------------------------------------------ moths circling the street lamps at night
// (v51) pow: the houses' power ({ value: Float32Array }, see game.js); a lamp's moths come only while it is lit
export function moths(R, lampPos, pow) {
  const per = 5, N = lampPos.length * per, ctr = new Float32Array(N * 3), seed = new Float32Array(N * 4), pw = new Float32Array(N);
  lampPos.forEach((p, i) => { for (let k = 0; k < per; k++) { const j = i * per + k; ctr[j * 3] = p[0]; ctr[j * 3 + 1] = p[1] - 0.2; ctr[j * 3 + 2] = p[2]; pw[j] = (p[3] ?? -1) + 1; for (let q = 0; q < 4; q++) seed[j * 4 + q] = Math.random(); } });
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(ctr, 3)); g.setAttribute('aSeed', new Float32BufferAttribute(seed, 4)); g.setAttribute('aPw', new Float32BufferAttribute(pw, 1));
  const uni = { uTime: U.time, uK: { value: 0 }, uPx: { value: 1 }, uPow: pow };
  const mat = new ShaderMaterial({ uniforms: uni, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
    vertexShader: /* glsl */`attribute vec4 aSeed; attribute float aPw; uniform float uTime, uK, uPx; uniform float uPow[${pow.value.length}]; varying float vB;
      void main() {
        float t = uTime * (1.4 + aSeed.x * 1.8) + aSeed.y * 40.0;
        vec3 p = position + vec3(sin(t) * (0.22 + aSeed.z * 0.35) + sin(t * 3.7) * 0.07, sin(t * 1.7 + aSeed.w * 6.0) * 0.2 - 0.12, cos(t * 1.13) * (0.22 + aSeed.w * 0.35) + cos(t * 3.1) * 0.07);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        float on = aPw < 0.5 ? 1.0 : uPow[int(aPw - 0.5)];
        vB = uK * on * (0.55 + 0.45 * sin(t * 11.0));
        gl_PointSize = uK * on < 0.02 ? 0.0 : uPx * 0.05 / -mv.z;
      }`,
    fragmentShader: 'varying float vB; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.88, 0.66) * exp(-d * d * 4.0) * vB * 0.9, 1.0); }' });
  const mesh = new Points(g, mat); mesh.frustumCulled = false;
  return { mesh, update(night) { uni.uK.value = night; uni.uPx.value = R.h * R.pr / (2 * Math.tan((R.camera.fov * Math.PI) / 360)); mesh.visible = night > 0.05; } };
}
// ------------------------------------------------------------------ leaves blown along the ground near the camera
export function blowingLeaves(parent, map) {
  const N = 16, m = new InstancedMesh(new PlaneGeometry(0.09, 0.09), new MeshStandardMaterial({ map, alphaTest: 0.5, side: DoubleSide, roughness: 0.85 }), N);
  m.frustumCulled = false; m.castShadow = true; parent.add(m);
  if (__XMAS__) m.visible = false; // no leaves blowing about in the snow
  const o = new Object3D(), c = new Color(), cols = [0xc8922e, 0xa0522d, 0xd8b040, 0xb23a26, 0x7a5230];
  const L = [];
  for (let i = 0; i < N; i++) { L.push({ x: 0, z: 0, ph: Math.random() * 9, sp: 1 + Math.random() * 1.6, sw: Math.random() * 9, t: -1 }); m.setColorAt(i, c.set(cols[i % cols.length])); }
  return {
    update(dt, tx, tz, time) {
      const gust = 0.6 + 0.4 * Math.sin(time * 0.37) * Math.sin(time * 0.11 + 1);
      L.forEach((l, i) => {
        if (l.t < 0 || Math.abs(l.x - tx) > 16 || Math.abs(l.z - tz) > 12) { l.x = tx - 15 + Math.random() * 4; l.z = tz + (Math.random() - 0.5) * 22; l.t = 0; }
        l.t += dt; l.ph += dt * l.sp * 3 * gust;
        l.x += dt * l.sp * 2.2 * gust; l.z += dt * (0.6 * Math.sin(time * 0.5 + l.sw) + 0.3) * gust;
        o.position.set(l.x, 0.03 + Math.abs(Math.sin(l.ph)) * 0.35 * gust, l.z);
        o.rotation.set(l.ph * 1.7, l.ph * 0.6 + l.sw, l.ph * 1.1); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    },
  };
}

// ------------------------------------------------------------------ window light spill (house-local frame)
let spillTex = null;
export function windowSpill(depth = 7) {
  spillTex = spillTex || radialTexture([[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
  const m = new MeshBasicMaterial({ map: spillTex, color: new Color(0, 0, 0), transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: true });
  const g = new PlaneGeometry(16, depth * 2); g.rotateX(-Math.PI / 2);
  const mesh = new Mesh(g, m);
  mesh.position.set(0, 0.12, 5);
  mesh.renderOrder = 2;
  return { mesh, mat: m };
}

// ------------------------------------------------------------------ storm-drain steam
// (v47: in the Christmas edition the grates steam day and night in the cold, white by day)
export function drainSteam(parent, grates) {
  const n = __XMAS__ ? 4 : 3, m = puffMat(__XMAS__ ? 5 : 2), I = new Inst(stemGeo(), m, grates.length * n, parent, { colors: true });
  return {
    mesh: I.mesh,
    update(t, night, ry = 0) { // ry: how far the camera has been turned from the diagonal view
      I.begin();
      const k0 = __XMAS__ ? Math.max(night, 0.8) : night;
      if (__XMAS__) m.uniforms.uDay.value = 1 - night;
      if (k0 > 0.05) for (let i = 0; i < grates.length; i++) {
        const gr = grates[i];
        for (let k = 0; k < n; k++) {
          const age = (t * 0.16 + k / n + i * 0.37) % 1;
          const j = I.push(gr.x + Math.sin(t * 0.5 + k + i) * 0.25 * age, 0.25 + age * 2.2, gr.z + Math.cos(t * 0.4 + k) * 0.2 * age, ry, 0.9 + age * 1.8);
          I.rgb(j, age, (i * 3 + k) * 0.137 % 1, k0);
        }
      }
      I.end();
    },
  };
}
function stemGeo() { const g = new PlaneGeometry(1, 1); g.rotateX(-PITCH); g.rotateY(YAW); return g; }

// ------------------------------------------------------------------ street-lamp light cones (night haze)
export function lampCones(lampPos, pow) {
  const g = new ConeGeometry(2.3, 3.7, 28, 1, true); g.translate(0, -1.85, 0);
  // (v51) each cone's lamp: 1 + the house whose node powers it (0: always lit)
  g.setAttribute('aPw', new InstancedBufferAttribute(new Float32Array(lampPos.map((p) => (p[3] ?? -1) + 1)), 1));
  const uni = { uK: { value: 0 }, uPow: pow };
  const m = new ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false, fog: false,
    vertexShader: /* glsl */`attribute float aPw; uniform float uPow[${pow.value.length}]; varying float vY; varying float vF; varying float vOn;
      void main() {
        vOn = aPw < 0.5 ? 1.0 : uPow[int(aPw - 0.5)];
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        vY = -position.y / 3.7; vF = abs(dot(n, normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`uniform float uK; varying float vY; varying float vF; varying float vOn;
      void main() { float y = clamp(vY, 0.0, 1.0); float a = pow(1.0 - y, 1.6) * smoothstep(0.0, 0.18, y) * pow(clamp(vF, 0.0, 1.0), 1.4) * uK * vOn; gl_FragColor = vec4(vec3(1.0, 0.72, 0.42) * a * 0.22, 1.0); }`,
  });
  const mesh = new InstancedMesh(g, m, lampPos.length);
  const o = new Object3D();
  lampPos.forEach((p, i) => { o.position.set(p[0], p[1] - 0.05, p[2]); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
  mesh.frustumCulled = false; mesh.renderOrder = 3;
  return { mesh, update(night) { uni.uK.value = night; mesh.visible = night > 0.02; } };
}
