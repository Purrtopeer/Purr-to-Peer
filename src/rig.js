// (v52) Living bodies: Purr, the King, the Queen and their five children are each one sculpt over a skeleton, bent in the
// vertex shader, with a coat of real fur layers; feet are placed by inverse kinematics, tails and capes are simulated.
// Bones never carry a rest rotation: a body is sculpted in its bind pose and every bone's turn is relative to that, in the
// model's own space ("root space"), so gear, eyes and weapons hang on a bone with the coordinates they were built with.
import { Group, Mesh, MeshStandardMaterial, MeshPhysicalMaterial, MeshDepthMaterial, RGBADepthPacking, Color, SphereGeometry, Vector2, Vector3, Vector4, Matrix4, Quaternion, Euler, BufferGeometry, BufferAttribute, InstancedBufferGeometry, Sphere, DoubleSide } from 'three';
import { U, cloudVert } from './gfx.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const FUR_N = /* glsl */`
float fh3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float fn3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fh3(i), fh3(i + vec3(1, 0, 0)), f.x), mix(fh3(i + vec3(0, 1, 0)), fh3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(fh3(i + vec3(0, 0, 1)), fh3(i + vec3(1, 0, 1)), f.x), mix(fh3(i + vec3(0, 1, 1)), fh3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;

// ------------------------------------------------------------------ skeleton
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _u = new Vector3(), _f = new Vector3(), _x = new Vector3(), _y = new Vector3(), _z = new Vector3(), _m = new Matrix4(), _q = new Quaternion(), _q2 = new Quaternion(), _e = new Euler();
export class Skel {
  // defs: { name: [parent, x, y, z, ex, ey, ez, reach, flow] }: where the bone turns, its far end and its reach (for the
  // skin's weights), and which way hair lies along it. A parent comes before its children.
  constructor(defs) {
    const N = Object.keys(defs), n = (this.n = N.length);
    this.id = {}; N.forEach((k, i) => (this.id[k] = i));
    this.par = N.map((k) => (defs[k][0] ? this.id[defs[k][0]] : -1));
    this.P = N.map((k) => new Vector3(defs[k][1], defs[k][2], defs[k][3]));
    this.E = N.map((k) => new Vector3(defs[k][4], defs[k][5], defs[k][6]));
    this.R = N.map((k) => defs[k][7]);
    this.F = N.map((k, i) => (defs[k][8] ? new Vector3(...defs[k][8]) : this.E[i].clone().sub(this.P[i])).normalize());
    this.q = N.map(() => new Quaternion()); // turn relative to the parent
    this.o = N.map(() => new Vector3()); // shift relative to the parent (the hips' bob, a breath)
    this.Q = N.map(() => new Quaternion()); this.T = this.P.map((p) => p.clone()); // where it all ends up, root space
    this.U = new Float32Array(NB * 12); this.grp = []; if (this.id.t0) this.tl = this.chain(this.id.t0, n - this.id.t0);
    this.push();
  }
  // n bones in a row, all the same way and the same length (a tail)
  chain(i0, n) { const d = this.E[i0].clone().sub(this.P[i0]); return { i0, n, P: this.P[i0], len: d.length(), d: d.normalize() }; }
  // turn a bone: Euler angles relative to its parent
  r(k, x, y = 0, z = 0) { this.q[this.id[k]].setFromEuler(_e.set(x, y, z, 'YXZ')); return this; }
  // carry the turns down the tree (from bone `i0` on; bones in `skip` are placed by hand)
  fk(i0 = 0) {
    for (let i = i0; i < this.n; i++) this.one(i);
  }
  one(i) {
    const p = this.par[i], T = this.T[i], Q = this.Q[i];
    T.copy(this.P[i]).add(this.o[i]);
    if (p >= 0) { T.sub(this.P[p]).applyQuaternion(this.Q[p]).add(this.T[p]); Q.multiplyQuaternions(this.Q[p], this.q[i]); } else Q.copy(this.q[i]);
  }
  // where bone i starts, from its parent (its turn is set by hand)
  one1(i) { const p = this.par[i]; this.T[i].copy(this.P[i]).add(this.o[i]).sub(this.P[p]).applyQuaternion(this.Q[p]).add(this.T[p]); }
  // a point given in the bind pose near bone i, where it is now
  at(i, x, y, z, out = new Vector3()) { return out.set(x, y, z).sub(this.P[i]).applyQuaternion(this.Q[i]).add(this.T[i]); }
  // Two-part limb i -> i + 1 -> i + 2 (hip, knee, ankle) reaching for t (root space), the joint swinging towards `pole`;
  // `bind` is the way the joint points in the bind pose.
  ik(i, t, pole, bind) {
    const A = this.P[i], B = this.P[i + 1], C = this.P[i + 2], la = A.distanceTo(B), lb = B.distanceTo(C), S = this.T[i];
    _d.copy(t).sub(S); let L = _d.length(); _d.divideScalar(L || 1);
    L = clamp(L, Math.abs(la - lb) + 1e-4, (la + lb) * 0.9995);
    const ca = clamp((la * la + L * L - lb * lb) / (2 * la * L), -1, 1), sa = Math.sqrt(1 - ca * ca);
    _x.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
    _u.copy(_d).multiplyScalar(ca).addScaledVector(_x, sa); // the upper part's way
    _f.copy(_d).multiplyScalar(L).addScaledVector(_u, -la).divideScalar(lb); // the lower part's
    // (each part's front stays on the joint's side, also when the limb is folded so far that it points away from its target)
    const side = (e) => _c.copy(_x).multiplyScalar(e.dot(_d)).addScaledVector(_d, -e.dot(_x));
    frame(this.Q[i], _a.copy(B).sub(A), bind, _u, side(_u)); frame(this.Q[i + 1], _a.copy(C).sub(B), bind, _f, side(_f));
    this.T[i + 1].copy(S).addScaledVector(_u, la); this.T[i + 2].copy(this.T[i + 1]).addScaledVector(_f, lb);
  }
  // a leg swinging forward isn't folded tighter than share k of its length (else the knee came up over the back): v, where
  // the ankle goes, is lowered (not below lo)
  unfold(i, v, k, lo) { const S = this.T[i], D = (this.P[i].distanceTo(this.P[i + 1]) + this.P[i + 1].distanceTo(this.P[i + 2])) * k, x = v.x - S.x, z = v.z - S.z, h = D * D - x * x - z * z; if (h > 0) v.y = Math.min(v.y, Math.max(lo, S.y - Math.sqrt(h))); }
  // the skin's matrices, and the gear riding on bones
  push() {
    const U = this.U;
    for (let i = 0; i < this.n; i++) {
      const { x, y, z, w } = this.Q[i], T = this.T[i], P = this.P[i], k = i * 12;
      const a = 1 - 2 * (y * y + z * z), b = 2 * (x * y - z * w), c = 2 * (x * z + y * w), d = 2 * (x * y + z * w), e = 1 - 2 * (x * x + z * z), f = 2 * (y * z - x * w), g = 2 * (x * z - y * w), h = 2 * (y * z + x * w), j = 1 - 2 * (x * x + y * y);
      U[k] = a; U[k + 1] = b; U[k + 2] = c; U[k + 3] = T.x - a * P.x - b * P.y - c * P.z;
      U[k + 4] = d; U[k + 5] = e; U[k + 6] = f; U[k + 7] = T.y - d * P.x - e * P.y - f * P.z;
      U[k + 8] = g; U[k + 9] = h; U[k + 10] = j; U[k + 11] = T.z - g * P.x - h * P.y - j * P.z;
      if (this.grp[i]) { this.grp[i].position.copy(T); this.grp[i].quaternion.copy(this.Q[i]); }
    }
  }
  // the group that rides on a bone; what is put in it uses bind-pose coordinates minus the bone's pivot
  g(k, rig) { const i = this.id[k]; if (!this.grp[i]) { this.grp[i] = new Group(); this.grp[i].position.copy(this.P[i]); rig.add(this.grp[i]); } return this.grp[i]; }
}
// the turn that takes the bind-pose directions (a along the bone, p towards the joint's bend) onto (a2, p2)
const _m2 = new Matrix4();
function basis(m, a, p) { _y.copy(a).normalize(); _z.copy(p).addScaledVector(_y, -p.dot(_y)); if (_z.lengthSq() < 1e-8) _z.set(1, 0, 0).addScaledVector(_y, -_y.x); _z.normalize(); return m.makeBasis(_b.crossVectors(_y, _z), _y, _z); }
export function frame(out, a, p, a2, p2) { basis(_m, a2, p2); basis(_m2, a, p).transpose(); return out.setFromRotationMatrix(_m.multiply(_m2)); }

// ------------------------------------------------------------------ skin and fur geometry
// g: sculpts (sdf.js, whose paint gave [r, g, b, bare skin 0..1, hair length 0..1, shade 0..1]); sk: the skeleton in its bind
// pose; o.flow(p, i) may set the way the hair lies (else it follows the bones), o.w(i, p) scales bone i's hold on point p.
// A sculpt may bring its own w, and tl, the chain of bones it hangs on (a cap's tip).
export function skinGeo(list, sk, o = {}) {
  let n = 0, m = 0; for (const g of list) { n += g.vc; m += g.idx.length; }
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), col = new Uint8Array(n * 4), S = new Uint8Array(n * 4), F = new Int8Array(n * 4), Bi = new Uint8Array(n * 4), Bw = new Uint8Array(n * 4), idx = n > 65535 ? new Uint32Array(m) : new Uint16Array(m);
  const f = new Vector3(), nn = new Vector3(), p = new Vector3();
  let v = 0, j = 0;
  for (const g of list) {
    for (const i of g.idx) idx[j++] = i + v;
    for (let k = 0; k < g.vc; k++, v++) {
      const x = (pos[v * 3] = g.pos[k * 3]), y = (pos[v * 3 + 1] = g.pos[k * 3 + 1]), z = (pos[v * 3 + 2] = g.pos[k * 3 + 2]);
      p.set(x, y, z); nn.set(g.nor[k * 3], g.nor[k * 3 + 1], g.nor[k * 3 + 2]);
      col[v * 4 + 3] = 255; for (let c = 0; c < 3; c++) { nor[v * 4 + c] = Math.round(g.nor[k * 3 + c] * 127); col[v * 4 + c] = Math.round(Math.sqrt(clamp(g.col[k * 3 + c], 0, 1)) * 255); }
      if (g.bone) { Bi[v * 4] = TI[0] = sk.id[g.bone]; Bw[v * 4] = 255; TOP[0] = 1; TOP[1] = TOP[2] = TOP[3] = 0; } else hold(sk, p, g.w || o.w, Bi, Bw, v * 4, g.tl);
      // hair lies along the bone, on the surface
      f.set(0, 0, 0); for (let c = 0; c < 4; c++) f.addScaledVector(sk.F[TI[c]], TOP[c]);
      if (o.flow) o.flow(p, f.normalize(), nn, TI[0]);
      if (g.tl) f.set(0, 0, 0); // (fleece stands straight up)
      f.normalize().addScaledVector(nn, -f.dot(nn)); if (f.lengthSq() > 1e-6) f.normalize();
      F[v * 4] = f.x * 127; F[v * 4 + 1] = f.y * 127; F[v * 4 + 2] = f.z * 127;
      const e = k * 3;
      S[v * 4] = Math.round(clamp(g.tint[k] || 0, 0, 1) * 255); S[v * 4 + 1] = Math.round(clamp(g.fur[e] ?? 1, 0, 1) * 255); S[v * 4 + 2] = Math.round(clamp(g.fur[e + 1] ?? 1, 0, 1) * 255); S[v * 4 + 3] = Math.round(clamp(g.fur[e + 2] ?? 0, 0, 1) * 255);
    }
  }
  const G = new BufferGeometry(), at = (k, a, s, nm) => G.setAttribute(k, new BufferAttribute(a, s, nm));
  at('position', pos, 3); at('normal', nor, 4, true); at('color', col, 4, true); at('aS', S, 4, true); at('aF', F, 4, true); at('aB', Bi, 4); at('aW', Bw, 4, true);
  G.setIndex(new BufferAttribute(idx, 1));
  G.boundingSphere = new Sphere(new Vector3(0, o.mid ?? 0.4, 0), o.rad ?? 1);
  return G;
}

// ------------------------------------------------------------------ materials
export const NB = 32; // (every skeleton gets the same room in the shader, so all bodies share its programs)
const SKIN_V = /* glsl */`
attribute vec4 aB, aW, aS, aF; uniform vec4 uB[${NB * 3}];
vec4 kA, kB, kC;
void kIn() { kA = kB = kC = vec4(0.0); for (int i = 0; i < 4; i++) { int k = int(aB[i] + 0.5) * 3; float w = aW[i]; kA += uB[k] * w; kB += uB[k + 1] * w; kC += uB[k + 2] * w; } }
vec3 kP(vec3 p) { vec4 q = vec4(p, 1.0); return vec3(dot(kA, q), dot(kB, q), dot(kC, q)); }
vec3 kN(vec3 n) { return vec3(dot(kA.xyz, n), dot(kB.xyz, n), dot(kC.xyz, n)); }`;
// o: { sk, len: hair length (m), rough, sheen, rim, rimK, spec, grain, f1, f2: tuft and strand frequency (1/m), root: how dark
// the hair is at its root, tip: how much lighter at its tip, F (Purr's armor glow uniforms) }
// returns { base, shell(layers), depth, u } sharing the uniforms u
export function furSkin(o) {
  const sk = o.sk, u = { uB: { value: sk.U }, uLen: { value: o.len }, uNL: { value: 1 }, uRim: { value: new Color(o.rim ?? 0xffe6c8) }, uRimK: { value: o.rimK ?? 0.12 }, uFill: { value: 0 }, uTime: U.time, uWind: { value: new Vector3() }, uFr: { value: new Vector2(o.f1 ?? 70, o.f2 ?? 260) }, uRt: { value: new Vector4(o.root ?? 0.5, o.tip ?? 0.25, o.spec ?? 0.7, o.agouti ?? 0) }, uTl: { value: o.tail || new Vector4() }, ...(o.F || {}) };
  const fx = o.F ? 1 : 0;
  const patch = (m, shell, key) => {
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${SKIN_V}\nuniform float uLen, uNL, uTime; uniform vec3 uWind;${fx ? ' uniform vec4 uFurSh; uniform vec3 uArm[3]; uniform float uArmI;\nfloat cap(vec3 p, vec3 a, vec3 b) { b -= a; p -= a; return length(p - b * clamp(dot(p, b) / dot(b, b), 0.0, 1.0)); }' : ''} varying vec3 vOP, vFl; varying vec4 vS; varying float vLay;`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nkIn(); objectNormal = normalize(kN(objectNormal)); vec3 kF = kN(aF.xyz);')
        .replace('#include <color_vertex>', 'vColor = vec4(color.rgb * color.rgb, 1.0);')
        .replace('#include <begin_vertex>', `vec3 transformed = kP(position); vOP = position; vS = aS; vLay = 0.0;${fx ? `
        // (v73) his own arm darkens the fur behind it (not itself), so it stands out from his body
        vS.z *= 1.0 - 0.82 * dot(aW, step(1.5, abs(aB - uArmI))) * smoothstep(0.135, 0.055, min(cap(transformed, mix(uArm[0], uArm[1], 0.4), uArm[1]), cap(transformed, uArm[1], uArm[2])));` : ''}
        ${shell ? `{ float l = (float(gl_InstanceID) + 1.0) / uNL, L = (uLen${fx ? ' * (1.0 + uFurSh.x)' : ''}) * aS.y; vLay = l;
          vec3 bend = kF * 1.9 + uWind + vec3(0.0, -0.25, 0.0);
          transformed += (objectNormal * l * (1.0 - 0.36 * l) + bend * l * l * 0.62) * L; }` : ''}
        vFl = normalize(normalMatrix * (kF + objectNormal * 0.35));`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uRim; uniform float uRimK, uTime, uFill; uniform vec2 uFr; uniform vec4 uRt, uTl; varying vec3 vOP, vFl; varying vec4 vS; varying float vLay;${fx ? '\nuniform vec4 uFurSh; uniform vec3 uFurGlow, uFurZap;' : ''}\n${FUR_N}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        float fwp = length(fwidth(vOP)), fk = 1.0 - smoothstep(0.35, 1.1, fwp * uFr.y), fk1 = 1.0 - smoothstep(0.35, 1.1, fwp * uFr.x);
        float sk = vS.x, fL = vS.y, sh = 1.0 - smoothstep(0.12, 0.5, fL); // short hair is finer
        float n1 = mix(0.5, fn3(vOP * uFr.x), fk1), n2 = fn3(vOP * uFr.y); n2 = mix(0.5, sh > 0.01 ? mix(n2, fn3(vOP * uFr.y * 2.1), sh) : n2, fk);
        ${shell ? `float hH = mix(n1 * 0.42 + n2 * 0.58, n1 * 0.2 + n2 * 0.8, sh), tH = mix(0.3, 0.8, pow(vLay, 0.8)), eH = mix(0.22, 0.09, fk);
        float a = smoothstep(tH - eH, tH + eH, hH) * smoothstep(0.02, 0.12, fL) * (1.0 - sk);${fx ? `
        a = clamp(a * (1.0 + uFurSh.y), 0.0, 1.0);` : ''}
        if (a < 0.03) discard;
        diffuseColor.a = a;
        diffuseColor.rgb *= mix(uRt.x, 1.0 + uRt.y, vLay) * (0.86 + 0.28 * n2) * mix(1.0, 0.5 + 1.05 * n2 * n2 * 2.0, uRt.w) * vS.z;` : `
        float hb = n1 * 0.4 + n2 * 0.6;
        float rg = 0.0, tl = 0.0; if (dot(uTl.xyz, uTl.xyz) > 0.0 && vS.w > 0.6) { tl = sk; float s = dot(vOP, uTl.xyz) + uTl.w, fw = fwidth(s); rg = smoothstep(0.55, 0.95, abs(fract(s) - 0.5) * 2.0) * (1.0 - smoothstep(0.3, 0.8, fw)); diffuseColor.rgb *= 1.0 - 0.4 * rg; }
        diffuseColor.rgb *= mix(mix(uRt.x * 0.9 + 0.35 * hb, 0.8 + 0.4 * hb, smoothstep(0.25, 0.0, fL)), 0.93 + 0.14 * hb, sk) * vS.z;`}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, mix(0.42, 0.2, vS.w)${shell ? '' : ' + tl * (0.36 + 0.1 * rg)'}, max(sk, vS.w));`)
        // (hair has no smooth skin to mirror the sky at a glancing angle: that shine bleached every outline)
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = mix(0.12, 1.0, max(sk, vS.w));')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { // light runs along hair, not off a surface: a soft streak across the strands where they turn past the light
          vec3 V = normalize(vViewPosition), T = normalize(vFl);
          #if NUM_DIR_LIGHTS > 0
          vec3 Hv = normalize(V + directionalLights[0].direction); float th = dot(T, Hv), kk = pow(max(1.0 - th * th, 0.0), 28.0) * 0.55 + pow(max(1.0 - th * th, 0.0), 6.0) * 0.18;
          reflectedLight.directSpecular += reflectedLight.directDiffuse * kk * uRt.z * (1.0 - sk) * ${shell ? '(0.4 + 0.6 * vLay)' : '0.4'};
          #endif
        }`)
        .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * uFill + uRim * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) * uRimK * vS.z;${fx ? `
        { float ev = 1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), eg = smoothstep(0.2, 0.9, ev), sn = 0.7 + 0.3 * fract(sin(floor(uTime * 24.0) * 12.9898) * 43758.55);
          vec3 sj = floor(uTime * 12.0) * vec3(1.7, 3.1, 2.3);
          float zl = (1.0 - smoothstep(0.0, 0.05, abs(fn3(vOP * 30.0 + sj) - 0.5))) * smoothstep(0.55, 0.75, fn3(vOP * 6.0 + vec3(uTime * 0.9, 0.0, -uTime * 0.5)));
          outgoingLight += uFurGlow * uFurSh.z * (0.05 + 0.5 * ev * ev) * (0.3 + 0.7 * vLay) + mix(uFurZap, vec3(1.0), zl * 0.6) * uFurSh.w * sn * (0.35 * ev * ev + zl * (0.2 + 0.5 * eg)); }` : ''}\n#include <opaque_fragment>`);
      cloudVert(sh, '(modelMatrix * vec4(transformed, 1.0)).xyz');
    };
    m.customProgramCacheKey = () => key + (shell ? 'S' : 'B') + fx;
    return m;
  };
  const P = o.physical ? { sheen: 1, sheenRoughness: 0.5, sheenColor: new Color(o.sheen ?? 0x806040) } : {};
  const base = patch(new (o.physical ? MeshPhysicalMaterial : MeshStandardMaterial)({ vertexColors: true, roughness: o.rough ?? 0.78, metalness: 0, envMapIntensity: 0.8, ...P }), 0, 'fsk');
  const shell = patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, envMapIntensity: 0.9, transparent: true, depthWrite: false }), 1, 'fsk');
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  depth.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + SKIN_V).replace('#include <begin_vertex>', 'kIn(); vec3 transformed = kP(position);'); };
  depth.customProgramCacheKey = () => 'fskD';
  return { base, shell, depth, u };
}
// the layers of hair: the same mesh drawn `layers` times, pushed out along its hairs
export function shellGeo(geo) { const g = new InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); g.boundingSphere = geo.boundingSphere; g.instanceCount = 1; return g; }
export function shellMesh(geo, M, layers) { const m = new Mesh(shellGeo(geo), M.shell); m.geometry.instanceCount = M.u.uNL.value = layers; m.renderOrder = 1; return m; }
// how many layers of hair are drawn: all of them close by, down to half as the camera draws back (d metres away)
export function coatLayers(M, max, d) { const n = Math.max(max >> 1, Math.min(max, Math.round((max * 9) / d))); if (M.coat.geometry.instanceCount !== n || M.fur.u.uNL.value !== n) M.coat.geometry.instanceCount = M.fur.u.uNL.value = n; }
// (nothing yet, but with the four-part colour of the real one: its shaders are built while loading, not at first sight)
export const blank = () => { const g = new BufferGeometry(); g.setAttribute('color', new BufferAttribute(new Uint8Array(4), 4, true)); return g; };

// ------------------------------------------------------------------ eyes
// An eye drawn per pixel on a smooth ball: the almond opening between the lids, their dark margin, the iris behind a clear
// cornea (it shifts as the camera moves, like a real one) with a slit or a round pupil, a catchlight, and a little
// eyeshine in the dark. Local space: +z the way it looks, +x outward (the other eye is the mirror image).
// u: uLid (closed 0..1, angry -1..1, pupil 0..1, glow), uLook (gaze, radians). o: iris, iris2 (rim), lid (skin colour), slit, shape
// [half width, up, down, slant]
export function eyeMat(o) {
  const u = { uLid: { value: new Vector4(0, 0, 0, 0) }, uLook: { value: new Vector2() }, uIr: { value: new Color(o.iris) }, uIr2: { value: new Color(o.iris2) }, uSkin: { value: new Color(o.lid) }, uGl: { value: new Color(o.glow ?? o.iris) } };
  const m = new MeshPhysicalMaterial({ roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.1 }), [W, UP, DN, SL] = o.shape || [0.8, 0.62, 0.52, 0.3], n = (x) => x.toFixed(3);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEp, vEv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEp = position; vEv = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEp, vEv; uniform vec4 uLid; uniform vec2 uLook; uniform vec3 uIr, uIr2, uSkin, uGl; float eIn, eGl;')
      .replace('#include <color_fragment>', `
      vec3 q = normalize(vEp), ev = normalize(vEv);
      float t = clamp(q.x / ${n(W)}, -1.0, 1.0), arc = 1.0 - t * t, base = q.x * ${n(SL)};
      float up = base + (mix(${n(UP)}, ${n(-DN * 0.86)}, uLid.x) - uLid.y * (0.24 - 0.3 * t) * (1.0 - uLid.x)) * pow(arc, 0.62), dn = base - ${n(DN)} * pow(arc, 0.8) * (1.0 - 0.18 * max(uLid.y, 0.0));
      float dU = (up - q.y) * 0.86, dD = (q.y - dn) * 0.86, dl = min(min(dU, dD), (${n(W)} - abs(q.x))), ee = max(fwidth(dl), 0.004) * 0.9;
      if (q.z < 0.05) dl = -1.0;
      eIn = smoothstep(-ee, ee, dl);
      // the iris, a little way behind the cornea
      vec2 g = q.xy - uLook * vec2(1.0, 1.0) - ev.xy / max(ev.z, 0.35) * 0.13 * (1.0 - 0.6 * dot(q.xy, q.xy));
      float a = length(g) / ${n(0.86 * (o.ir ?? 1))}, th = atan(g.y, g.x);
      float fib = 0.5 + 0.5 * sin(th * 61.0 + sin(th * 19.0) * 2.1) * sin(th * 37.0 + a * 11.0);
      vec3 ir = mix(uIr, uIr2, smoothstep(0.35, 0.95, a)) * (0.72 + 0.42 * fib) * (0.8 + 0.45 * smoothstep(0.5, -0.6, g.y));
      float d = uLid.z;${o.slit ? `
      float w = mix(0.055, 0.56, d), h = mix(0.8, 0.68, d), y = g.y / ${n(0.86 * (o.ir ?? 1))} / h, gx = g.x / ${n(0.86 * (o.ir ?? 1))};
      float len = abs(y) < 1.0 ? abs(gx) / max(w * (1.0 - y * y), 1e-3) : 9.0, pf = mix(len, length(vec2(gx / w, y)), smoothstep(0.05, 0.75, d));` : `
      float w = mix(0.3, 0.52, d), pf = a / w;`}
      float pe = fwidth(pf) + 0.04;
      ir *= mix(1.0, 0.62, 1.0 - smoothstep(1.0, 1.7, pf));
      float pup = 1.0 - smoothstep(1.0 - pe, 1.0 + pe, pf);
      ir = mix(ir, vec3(0.004), pup);
      ir = mix(ir, ${o.slit ? 'vec3(0.03, 0.02, 0.016)' : 'vec3(0.012, 0.006, 0.006)'}, smoothstep(0.86, 1.06, a));
      // shade under the upper lid
      ir *= mix(${n(o.sh ?? 0.28)}, 1.0, smoothstep(0.0, 0.34, dU)) * (0.7 + 0.3 * smoothstep(0.0, 0.2, dD));
      vec3 rw = normalize(reflect(-ev, normalize(q))); float ct = smoothstep(0.962, 0.985, dot(rw, normalize(vec3(-0.45, 0.72, 0.62))));
      eGl = (1.0 - smoothstep(0.75, 1.0, a)) * eIn;
      float m0 = smoothstep(-0.16, -0.05, dl);
      diffuseColor.rgb = mix(mix(uSkin * (0.74 + 0.2 * smoothstep(0.9, 0.2, abs(q.y)) + 0.07 * sin(q.x * 150.0 + 3.0 * sin(q.y * 17.0)) * sin(q.y * 38.0 + 3.4 * sin(q.x * 31.0))), vec3(0.022, 0.012, 0.01), m0), ir, eIn);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.72, 0.12, max(eIn, m0 * 0.75));')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= eIn;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += (vec3(1.0, 0.98, 0.94) * ct * 0.9 + uGl * uLid.w * eGl * (${o.slit ? '0.25 + 0.75 * pup' : '(0.12 + 1.25 * exp(-pow(abs(a - w * 1.25) / 0.24, 2.0))) * (0.55 + 0.6 * fib) * (1.0 - pup)'})) * eIn;`);
  };
  m.customProgramCacheKey = () => 'eye2' + (o.slit ? 1 : 0) + (o.ir ?? 1) + (o.sh ?? '') + W + UP + DN + SL;
  return { m, u };
}
const EYE_G = new Map();
export function eyePair(par, o, c, r, ry, rx) {
  const E = eyeMat(o); let g = EYE_G.get(r); if (!g) EYE_G.set(r, (g = new SphereGeometry(r, 30, 22).rotateX(Math.PI / 2)));
  for (const s of [1, -1]) { const e = new Mesh(g, E.m); e.position.set(s * c[0], c[1], c[2]); e.rotation.set(rx, s * ry, 0, 'YXZ'); e.scale.x = s; par.add(e); }
  return E.u;
}

// ------------------------------------------------------------------ gear that bends with the body
// Metal, leather, cloth, bone and gems from one material: a metal / gloss / plain id and a wear amount per vertex, as before,
// now with bones. Things strapped to the body bend with it; `bone` pins a part to one.
export function gearSkin(sk, u) {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0, envMapIntensity: 1.6 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uB = u.uB; sh.uniforms.uFill = u.uFill;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + SKIN_V + '\nattribute float aMat; attribute float aTint; varying float vGM, vWear; varying vec3 vOP;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nkIn(); objectNormal = normalize(kN(objectNormal));')
      .replace('#include <begin_vertex>', 'vec3 transformed = kP(position); vGM = aMat; vWear = aTint; vOP = position;');
    gearFrag(sh);
    cloudVert(sh, '(modelMatrix * vec4(transformed, 1.0)).xyz');
  };
  m.customProgramCacheKey = () => 'gearK';
  return m;
}
export function gearFrag(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGM; varying float vWear; varying vec3 vOP; uniform float uFill;\n' + FUR_N)
    .replace('#include <opaque_fragment>', 'outgoingLight = vGM > 19.5 ? diffuseColor.rgb * (0.55 + 1.35 * saturate(dot(normal, normalize(vViewPosition)))) : outgoingLight + diffuseColor.rgb * uFill * (gMet ? 2.0 : 1.0);\n#include <opaque_fragment>') // (v55: material 20 is light: strips, screens, cores)
    .replace('#include <color_fragment>', `#include <color_fragment>
      float gN = fn3(vOP * 23.0), gF = fn3(vOP * 97.0), gS = fn3(vOP * vec3(300.0, 21.0, 300.0)), gG = fn3(vOP * 260.0);
      bool gMet = abs(vGM - 13.0) < 0.5, gGl = abs(vGM - 16.0) < 0.5;
      diffuseColor.rgb *= gMet ? 0.86 + 0.28 * gF : gGl || vGM > 19.5 ? 1.0 : (0.84 + 0.3 * gN) * (0.86 + 0.28 * gG);`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = gMet ? mix(0.22 + 0.2 * gN + 0.2 * step(0.8, gS), 0.85, vWear) : gGl ? 0.1 + 0.35 * vWear : 0.68 + 0.26 * gN;`)
    .replace('#include <metalnessmap_fragment>', `float gSat = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
      float metalnessFactor = gMet ? mix(0.55, 0.95, smoothstep(0.08, 0.25, gSat)) * (1.0 - 0.9 * vWear) : 0.0;`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float hb = gGl ? 0.0 : gMet ? gN * 0.55 + gF * 0.45 : gG * (1.0 - smoothstep(0.3, 1.0, length(fwidth(vOP)) * 260.0)); vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hx = dFdx(hb), hy = dFdy(hb);
        vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
        normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2) * (gMet ? 0.003 : 0.0022)); }`);
}
// parts: [GB, bone name or null (bends with whatever is near, like the skin)]
export function gearGeo(parts, sk, o = {}) {
  let n = 0, m = 0; for (const [g] of parts) { n += g.vc; m += g.idx.length; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), mat = new Float32Array(n), tint = new Float32Array(n), Bi = new Uint8Array(n * 4), Bw = new Uint8Array(n * 4), idx = n > 65535 ? new Uint32Array(m) : new Uint16Array(m), p = new Vector3();
  let v = 0, j = 0;
  for (const [g, bone] of parts) {
    for (const i of g.idx) idx[j++] = i + v;
    for (let k = 0; k < g.vc; k++, v++) {
      for (let c = 0; c < 3; c++) { pos[v * 3 + c] = g.pos[k * 3 + c]; nor[v * 3 + c] = g.nor[k * 3 + c]; col[v * 3 + c] = g.col[k * 3 + c]; }
      mat[v] = g.mat[k]; tint[v] = g.tint[k] || 0;
      if (bone) { Bi[v * 4] = sk.id[bone]; Bw[v * 4] = 255; continue; }
      p.fromArray(pos, v * 3); hold(sk, p, o.w, Bi, Bw, v * 4);
    }
  }
  const G = new BufferGeometry(), at = (k, a, s, nm) => G.setAttribute(k, new BufferAttribute(a, s, nm));
  at('position', pos, 3); at('normal', nor, 3); at('color', col, 3); at('aMat', mat, 1); at('aTint', tint, 1); at('aB', Bi, 4); at('aW', Bw, 4, true);
  G.setIndex(new BufferAttribute(idx, 1)); G.boundingSphere = new Sphere(new Vector3(0, o.mid ?? 0.4, 0), o.rad ?? 1);
  return G;
}
// the four bones that hold point p, (reach / distance)^8 each, written to Bi and Bw; returns the weights and their bones
const HW = new Float32Array(64), TOP = [0, 0, 0, 0], TI = [0, 0, 0, 0];
function hold(sk, p, ow, Bi, Bw, at, tl = sk.tl) {
  const N = sk.n, A = sk.ax || (sk.ax = sk.P.map((q, i) => sk.E[i].clone().sub(q))), L = sk.l2 || (sk.l2 = A.map((a) => a.lengthSq() || 1e-9));
  for (let i = 0; i < N; i++) {
    const P = sk.P[i], a = A[i], qx = p.x - P.x, qy = p.y - P.y, qz = p.z - P.z, h = clamp((qx * a.x + qy * a.y + qz * a.z) / L[i], 0, 1), dx = qx - a.x * h, dy = qy - a.y * h, dz = qz - a.z * h;
    let t = (sk.R[i] * sk.R[i]) / (dx * dx + dy * dy + dz * dz + 1e-7); t *= t; t *= t; HW[i] = ow ? t * ow(i, p) : t;
  }
  let sum = 0;
  for (let c = 0; c < 4; c++) { let bi = 0, bv = -1; for (let i = 0; i < N; i++) if (HW[i] > bv) { bv = HW[i]; bi = i; } TOP[c] = bv; TI[c] = bi; HW[bi] = -1; sum += bv; }
  // (along a tail: shared smoothly between the two bones it lies nearest, so it curves instead of kinking)
  if (tl && TI[0] >= tl.i0 && TI[0] < tl.i0 + tl.n) {
    const s = ((p.x - tl.P.x) * tl.d.x + (p.y - tl.P.y) * tl.d.y + (p.z - tl.P.z) * tl.d.z) / tl.len - 0.5;
    if (s > 0) { const i = Math.min(tl.n - 1, Math.floor(s)), f = Math.min(1, s - i), g = f * f * (3 - 2 * f), k = Math.min(1, s * 2.5); if (k >= 1 || i) { TI[0] = tl.i0 + i; TI[1] = tl.i0 + Math.min(tl.n - 1, i + 1); TI[2] = TI[3] = TI[0]; TOP[0] = 1 - g; TOP[1] = g; TOP[2] = TOP[3] = 0; sum = 1; } }
  }
  let left = 255; for (let c = 3; c > 0; c--) { const q = Math.round((TOP[c] / (sum || 1)) * 255); Bw[at + c] = q; left -= q; } Bw[at] = left;
  for (let c = 0; c < 4; c++) Bi[at + c] = TI[c];
}

// ------------------------------------------------------------------ tails: a chain of points with weight, pulled towards a pose
const _w = new Vector3(), _rq = new Quaternion(), _v0 = new Vector3(), _v1 = new Vector3();
export class Tail {
  // sk's bones i0 .. i0 + n - 1 in a row; o: r (radius at the root), stiff (how firmly it holds its pose), grav, drag
  constructor(sk, i0, n, o) { this.sk = sk; this.i0 = i0; this.n = n; this.o = o; this.x = []; this.v = []; for (let i = 0; i <= n; i++) { this.x.push(new Vector3()); this.v.push(new Vector3()); } this.len = sk.P[i0].distanceTo(sk.E[i0]); this.fresh = true; }
  // root: { x, y, z, yaw, s } the model's place in the world; pose(i) -> [pitch, yaw] of joint i relative to the one before
  step(dt, root, pose, floor) { // (floor(x, z): how high the ground is there)
    const { sk, i0, n, x, v, o } = this, L = this.len * root.s, up = _w.set(0, 1, 0);
    _rq.setFromAxisAngle(up, root.yaw);
    const toW = (q, out) => out.copy(q).multiplyScalar(root.s).applyQuaternion(_rq).add(_v1.set(root.x, root.y, root.z));
    sk.one(i0); toW(sk.T[i0], _v0);
    if (this.fresh || _v0.distanceToSquared(x[0]) > 9) { this.fresh = false; for (let i = 0; i <= n; i++) { x[i].copy(_v0); v[i].set(0, 0, 0); if (i) { _c.copy(sk.F[i0]).multiplyScalar(L * i).applyQuaternion(sk.Q[sk.par[i0]]).applyQuaternion(_rq); x[i].add(_c); } } }
    const N = dt > 0.02 ? 2 : 1, h = Math.min(dt, 0.05) / N;
    for (let s = 0; s < N && h > 0; s++) {
      x[0].lerp(_v0, (s + 1) / N);
      _q.copy(_rq).multiply(sk.Q[sk.par[i0]]); // the pose, carried down from the body
      for (let i = 1; i <= n; i++) {
        const [px, py] = pose(i - 1), k = 1 - Math.exp(-o.stiff * (1 - 0.6 * (i / n)) * h * 60);
        _q.multiply(_q2.setFromEuler(_e.set(px, py, 0, 'YXZ')));
        _d.copy(sk.F[i0]).applyQuaternion(_q).multiplyScalar(L).add(x[i - 1]); // where this point would like to be
        const X = x[i], V = v[i];
        V.y -= o.grav * h; V.multiplyScalar(Math.exp(-o.drag * h));
        _c.copy(X).addScaledVector(V, h).lerp(_d, k);
        _f.copy(_c).sub(x[i - 1]).normalize(); if (i > 1) { _u.copy(x[i - 1]).sub(x[i - 2]).normalize(); const cs = _f.dot(_u); if (cs < 0.8) { _x.copy(_f).addScaledVector(_u, -cs); if (_x.lengthSq() < 1e-6) _x.set(0, 1, 0); _f.copy(_u).multiplyScalar(0.8).addScaledVector(_x.normalize(), 0.6); } }
        _f.multiplyScalar(L).add(x[i - 1]);
        const fl = floor(_f.x, _f.z) + (o.r * (1 - 0.6 * (i / n))) * root.s; if (_f.y < fl) { _f.y = fl; V.multiplyScalar(0.6); }
        if (h > 1e-5) V.copy(_f).sub(X).divideScalar(h).clampLength(0, 30);
        X.copy(_f);
        // the next joint's pose hangs from where this one really is
        _u.copy(X).sub(x[i - 1]).normalize(); _x.copy(sk.F[i0]).applyQuaternion(_q); _q.premultiply(_q2.setFromUnitVectors(_x, _u).slerp(_y0, 0.35));
      }
    }
    // the bones follow the points
    const inv = _q2.copy(_rq).invert(); let pq = sk.Q[sk.par[i0]];
    for (let i = 0; i < n; i++) {
      const b = i0 + i; _u.copy(x[i + 1]).sub(x[i]).applyQuaternion(inv).normalize(); _x.copy(sk.F[i0]).applyQuaternion(pq);
      sk.Q[b].setFromUnitVectors(_x, _u).multiply(pq); pq = sk.Q[b];
      if (i) sk.T[b].copy(sk.T[b - 1]).addScaledVector(_u1(sk, b - 1, i0), this.len);
    }
  }
}
const _y0 = new Quaternion(), _u2 = new Vector3();
const _u1 = (sk, b, i0) => _u2.copy(sk.F[i0]).applyQuaternion(sk.Q[b]);

// ------------------------------------------------------------------ cloth: a grid of points with weight, hung from the body
// o: { nx, ny, w (width at the top), wb (at the hem), len, col: [[bone, radius], ...] what it lies on, sub: how much finer it is
// drawn, mat }. step(dt, root, pin): pin(u, out) gives where point u (0..1) of the top edge is held, in root space.
export class Cloth {
  constructor(sk, o) {
    this.sk = sk; this.o = o; const { nx, ny } = o, n = nx * ny; this.x = new Float32Array(n * 3); this.p = new Float32Array(n * 3); this.fresh = true; this.links = [];
    const X = (i, j) => (o.w + (o.wb - o.w) * (j / (ny - 1))) * (i / (nx - 1) - 0.5), Y = (j) => (o.len * j) / (ny - 1), L = (a, b, c, d, k) => this.links.push([a + b * nx, c + d * nx, Math.hypot(X(a, b) - X(c, d), Y(b) - Y(d)), k]);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (i) L(i, j, i - 1, j, 1); if (j) L(i, j, i, j - 1, 1); if (i && j) { L(i, j, i - 1, j - 1, 0.5); L(i - 1, j, i, j - 1, 0.5); }
      if (i > 1) L(i, j, i - 2, j, 0.25); if (j > 1) L(i, j, i, j - 2, 0.25);
    }
    // drawn as a smooth sheet through the points
    const s = o.sub || 3, fx = (this.fx = (nx - 1) * s + 1), fy = (this.fy = (ny - 1) * s + 1), N = fx * fy, uv = new Float32Array(N * 2), idx = [];
    this.pos = new Float32Array(N * 3); this.nor = new Float32Array(N * 3); this.tmp = new Float32Array(fx * ny * 3);
    for (let j = 0; j < fy; j++) for (let i = 0; i < fx; i++) { uv[(i + j * fx) * 2] = i / (fx - 1); uv[(i + j * fx) * 2 + 1] = j / (fy - 1); if (i && j) { const a = i - 1 + (j - 1) * fx, b = a + 1, c = a + fx, d = c + 1; idx.push(a, b, c, b, d, c); } }
    const g = (this.geo = new BufferGeometry()); g.setAttribute('position', new BufferAttribute(this.pos, 3)); g.setAttribute('normal', new BufferAttribute(this.nor, 3)); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setIndex(idx);
    g.boundingSphere = new Sphere(new Vector3(0, 1, 0), 4); this.mesh = new Mesh(g, o.mat);
  }
  step(dt, root, pin) {
    const { o, x, p, links } = this, { nx, ny } = o, n = nx * ny, cy = Math.cos(root.yaw), sy = Math.sin(root.yaw), s = root.s;
    const W = (v, k, a) => { a[k] = root.x + (v.x * cy + v.z * sy) * s; a[k + 1] = root.y + v.y * s; a[k + 2] = root.z + (v.z * cy - v.x * sy) * s; };
    if (this.fresh || (this.rx - root.x) ** 2 + (this.rz - root.z) ** 2 > 9) {
      this.fresh = false; this.rx = root.x; this.ry = root.y; this.rz = root.z; this.ra = root.yaw;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { pin(i / (nx - 1), _a); _a.y -= (o.len * j) / (ny - 1) * (o.flat ? 0.05 : 0.9); _a.z -= (o.len * j) / (ny - 1) * (o.flat ? 0.95 : 0.25); const r = o.rest && o.rest[i + j * nx]; if (r) this.sk.at(r[0], r[1], r[2], r[3], _a); W(_a, (i + j * nx) * 3, x); }
      p.set(x);
    }
    const col = o.col.map(([b, r, z, y]) => { const i = this.sk.id[b], q = new Float32Array(7); _a.copy(this.sk.T[i]); _b.copy(this.sk.E[i]).sub(this.sk.P[i]).applyQuaternion(this.sk.Q[i]).add(_a); if (z || y) { _c.set(0, y || 0, z || 0).applyQuaternion(this.sk.Q[i]); _a.add(_c); _b.add(_c); } W(_a, 0, q); W(_b, 3, q); q[6] = r * s; return q; });
    // the cloth goes where the body goes (points would never catch up at a gallop); the speed comes back as wind
    const mx = root.x - this.rx, my = root.y - this.ry, mz = root.z - this.rz, da = root.yaw - this.ra, ca = Math.cos(da * 0.8), sa = Math.sin(da * 0.8);
    for (const e of [x, p]) for (let k = 0; k < n * 3; k += 3) { const X = e[k] - this.rx, Z = e[k + 2] - this.rz; e[k] = this.rx + X * ca + Z * sa + mx; e[k + 1] += my; e[k + 2] = this.rz + Z * ca - X * sa + mz; }
    this.rx = root.x; this.ry = root.y; this.rz = root.z; this.ra = root.yaw;
    const wv = (v) => clamp((-v / Math.max(dt, 1e-3)) * 2.4, -34, 34), wx = (this.wx = (this.wx || 0) * 0.8 + wv(mx) * 0.2), wz = (this.wz = (this.wz || 0) * 0.8 + wv(mz) * 0.2), wy = clamp((-my / Math.max(dt, 1e-3)) * 1.6, -14, 14);
    let rest = null; if (o.rest) { rest = this.rest || (this.rest = new Float32Array(n * 6)); for (let i = 0; i < n; i++) { const r = o.rest[i]; if (r) { this.sk.at(r[0], r[1], r[2], r[3], _a); W(_a, i * 3, rest); rest[(i + n) * 3] = r[4]; } } }
    const N = dt > 0.024 ? 3 : 2, h = Math.min(dt, 0.05) / N, dr = Math.exp(-(o.drag ?? 2.2) * h), t = U.time.value, gust = (0.7 + 0.6 * Math.sin(t * 1.7 + root.x)) * (o.wind ?? 1);
    for (let q = 0; q < N && h > 1e-5; q++) {
      for (let k = nx * 3; k < n * 3; k += 3) {
        const vx = (x[k] - p[k]) * dr, vy = (x[k + 1] - p[k + 1]) * dr, vz = (x[k + 2] - p[k + 2]) * dr; p[k] = x[k]; p[k + 1] = x[k + 1]; p[k + 2] = x[k + 2];
        const f = Math.sin(t * 3.1 + k * 0.37) * 1.2 * gust;
        const fl = 1 + 0.35 * Math.sin(t * 11 + k * 0.9); x[k] += vx + (f + wx * fl) * h * h; x[k + 1] += vy + (wy - 13) * h * h; x[k + 2] += vz + (Math.cos(t * 2.3 + k * 0.21) * 1.2 * gust + wz * fl) * h * h;
      }
      for (let i = 0; i < nx; i++) { pin(i / (nx - 1), _a); W(_a, i * 3, p); for (let c = 0; c < 3; c++) x[i * 3 + c] += (p[i * 3 + c] - x[i * 3 + c]) * ((q + 1) / N); }
      if (rest) for (let k = nx * 3; k < n * 3; k += 3) { const f = rest[k + n * 3]; if (f) for (let e = 0; e < 3; e++) { const d = (rest[k + e] - x[k + e]) * f; x[k + e] += d; p[k + e] += d * 0.8; } }
      for (let it = 0; it < 4; it++) {
        for (const [a, b, L0, k] of links) {
          const A = a * 3, B = b * 3, dx = x[B] - x[A], dy = x[B + 1] - x[A + 1], dz = x[B + 2] - x[A + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; let L = L0 * s; if (k < 0.4 && d > (L *= 0.86)) continue; // (every second point: only resists being folded)
          const wa = a < nx ? 0 : 1, wb = b < nx ? 0 : 1; if (!(wa + wb)) continue; const f = ((d - L) / d / (wa + wb)) * k;
          x[A] += dx * f * wa; x[A + 1] += dy * f * wa; x[A + 2] += dz * f * wa; x[B] -= dx * f * wb; x[B + 1] -= dy * f * wb; x[B + 2] -= dz * f * wb;
        }
        for (let k = nx * 3; k < n * 3; k += 3) {
          for (const c of col) {
            const bx = c[3] - c[0], by = c[4] - c[1], bz = c[5] - c[2], qx = x[k] - c[0], qy = x[k + 1] - c[1], qz = x[k + 2] - c[2], H = clamp((qx * bx + qy * by + qz * bz) / (bx * bx + by * by + bz * bz + 1e-9), 0, 1), dx = qx - bx * H, dy = qy - by * H, dz = qz - bz * H, d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < c[6] * c[6]) { const f = c[6] / (Math.sqrt(d2) || 1e-6) - 1; x[k] += dx * f; x[k + 1] += dy * f; x[k + 2] += dz * f; if (!it) for (let e = k; e < k + 3; e++) p[e] += (x[e] - p[e]) * 0.35; }
          }
          const flo = root.flo(x[k], x[k + 2]) + 0.025; if (x[k + 1] < flo) { x[k + 1] = flo; x[k] += (p[k] - x[k]) * 0.35; x[k + 2] += (p[k + 2] - x[k + 2]) * 0.35; }
        }
      }
    }
    // back into root space, and through a smooth (Catmull-Rom) surface
    const S = this.o.sub || 3, { fx, fy, tmp, pos, nor } = this, is = 1 / s;
    const cr = (a, b, c, d, f) => b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
    for (let j = 0; j < ny; j++) for (let i = 0; i < fx; i++) {
      const i1 = Math.min((i / S) | 0, nx - 2), f = i / S - i1, r = j * nx, a = (Math.max(0, i1 - 1) + r) * 3, b = (i1 + r) * 3, c = (i1 + 1 + r) * 3, d = (Math.min(nx - 1, i1 + 2) + r) * 3;
      const X = cr(x[a], x[b], x[c], x[d], f) - root.x, Y = cr(x[a + 1], x[b + 1], x[c + 1], x[d + 1], f) - root.y, Z = cr(x[a + 2], x[b + 2], x[c + 2], x[d + 2], f) - root.z, k = (i + j * fx) * 3;
      tmp[k] = (X * cy - Z * sy) * is; tmp[k + 1] = Y * is; tmp[k + 2] = (Z * cy + X * sy) * is;
    }
    for (let j = 0; j < fy; j++) { const j1 = Math.min((j / S) | 0, ny - 2), f = j / S - j1, A = Math.max(0, j1 - 1) * fx, B = j1 * fx, C = (j1 + 1) * fx, D = Math.min(ny - 1, j1 + 2) * fx; for (let i = 0; i < fx * 3; i++) pos[j * fx * 3 + i] = cr(tmp[A * 3 + i], tmp[B * 3 + i], tmp[C * 3 + i], tmp[D * 3 + i], f); }
    for (let j = 0; j < fy; j++) for (let i = 0; i < fx; i++) {
      const l = (Math.max(0, i - 1) + j * fx) * 3, r = (Math.min(fx - 1, i + 1) + j * fx) * 3, u = (i + Math.max(0, j - 1) * fx) * 3, d = (i + Math.min(fy - 1, j + 1) * fx) * 3;
      const ax = pos[r] - pos[l], ay = pos[r + 1] - pos[l + 1], az = pos[r + 2] - pos[l + 2], bx = pos[u] - pos[d], by = pos[u + 1] - pos[d + 1], bz = pos[u + 2] - pos[d + 2], nx_ = ay * bz - az * by, ny_ = az * bx - ax * bz, nz_ = ax * by - ay * bx, q = 1 / (Math.sqrt(nx_ * nx_ + ny_ * ny_ + nz_ * nz_) || 1), k = (i + j * fx) * 3;
      nor[k] = -nx_ * q; nor[k + 1] = -ny_ * q; nor[k + 2] = -nz_ * q;
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true;
  }
}
// (v55) coated technical cloth, a fine honeycomb in chevron panels with light piped round its edge: o { c colour, c2 lining, trim: the light,
// b: its distance from the edge, W, L (metres), tat: how deep the hem's cut goes }
export function clothMat(o) {
  const m = new MeshPhysicalMaterial({ color: o.c, roughness: 0.5, metalness: 0, sheen: 0.6, sheenRoughness: 0.35, sheenColor: new Color(o.c).lerp(new Color(0xffffff), 0.3), envMapIntensity: 0.9, side: DoubleSide });
  const u = { uC2: { value: new Color(o.c2 ?? 0x1a1012) }, uTr: { value: new Color(o.trim) }, uSz: { value: new Vector4(o.W, o.L, o.tat ?? 0, o.b ?? 0.03) }, uVt: { value: new Vector4(...(o.vent || [0, -9]), 0, 0) } }; // (vent: a slit for the tail, half its width and how far up from the hem)
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCu;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCu = uv;');
    // (v55) a coated technical fabric: a fine hexagon weave, panels set in chevrons, the hem cut in two points, light piping
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCu; uniform vec3 uC2, uTr; uniform vec4 uSz, uVt; float cTr, cSe;')
      .replace('#include <color_fragment>', `
      vec2 q = vec2(min(vCu.x, 1.0 - vCu.x) * uSz.x, (1.0 - vCu.y) * uSz.y), g = vec2((vCu.x - 0.5) * uSz.x, vCu.y * uSz.y); q.y -= uSz.z * abs(abs(vCu.x - 0.5) * 4.0 - 1.0);
      float vt = length(vec2(abs(g.x), max(q.y - uVt.y, 0.0))) - uVt.x; if (q.y < 0.0 || vt < 0.0) discard;
      float e = min(min(q.x, vt), q.y), b = uSz.w, aa = fwidth(e) + 1e-4, ch = (g.y + abs(g.x) * 0.9) * 2.6, fc = fract(ch), fa = fwidth(ch) + 1e-3;
      cTr = smoothstep(b - aa, b + aa, e) * (1.0 - smoothstep(b * 1.55 - aa, b * 1.55 + aa, e)); cSe = (1.0 - smoothstep(0.03, 0.03 + fa, min(fc, 1.0 - fc))) * step(b * 2.4, e);
      vec2 h = g * 90.0, r = vec2(1.0, 1.732), ha = mod(h, r) - r * 0.5, hb = mod(h - r * 0.5, r) - r * 0.5, hx = abs(dot(ha, ha) < dot(hb, hb) ? ha : hb); float hd = smoothstep(0.36, 0.5, max(hx.x, dot(hx, vec2(0.5, 0.866)))) * (1.0 - smoothstep(0.25, 0.9, length(fwidth(h))));
      diffuseColor.rgb *= (0.82 + 0.3 * step(0.5, fract(ch * 0.5))) * (1.0 - 0.35 * hd) * (1.0 - 0.6 * cSe);
      if (!gl_FrontFacing) diffuseColor.rgb = uC2 * (1.0 - 0.5 * cSe);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + 0.3 * hd, 0.0, 1.0);')
      .replace('#include <opaque_fragment>', 'outgoingLight += uTr * cTr * 1.6;\n#include <opaque_fragment>');
  };
  m.u = u; m.customProgramCacheKey = () => 'cloth2';
  return m;
}
