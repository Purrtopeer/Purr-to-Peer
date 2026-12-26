// Characters sculpted from smoothly blended signed-distance shapes (see sdf.js): Purr the cyber-cat,
// the eight Gnawer rat types (instanced, legs/tail animated in the vertex shader) and the two Royals.
// Fur markings are painted per vertex; hard-surface gear uses the textured world material.
import { Group, Mesh, InstancedMesh, InstancedBufferAttribute, DynamicDrawUsage, MeshPhysicalMaterial, MeshStandardMaterial, MeshDepthMaterial, RGBADepthPacking, Color, SphereGeometry, TubeGeometry, CatmullRomCurve3, Vector3, Matrix4, Quaternion, Float32BufferAttribute, BufferGeometry } from 'three';
import { GB, off, plate } from './geo.js';
import { PEOPLE_JOBS } from './people.js';
import { sculpt, sculptSteps, smin, smax, sph, ell, cap, rotX, rotY, rotZ, noise3, srgbLin as C, mixc, onSurface, clamp, vn } from './sdf.js';
import { glowMat, hdr, T, U, worldMat, cloudVert } from './gfx.js';
import { FUR_N } from './rig.js';
import { PAL } from './config.js';

const P = Math.PI;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lit = worldMat({ char: 1 });

// ------------------------------------------------------------------ materials
const RAT_V = /* glsl */`
{
  #ifdef USE_INSTANCING
  vec3 fw = normalize(vec3(instanceMatrix[2].x, 0.0, instanceMatrix[2].z) + 1e-5);
  float ph = dot(instanceMatrix[3].xyz, fw) * 11.0 / max(length(instanceMatrix[0].xyz), 0.2);
  #else
  float ph = uTime * 6.0;
  #endif
  float leg = (1.0 - smoothstep(0.045, 0.075, position.y)) * step(0.03, abs(position.x)) * step(-0.17, position.z) * step(position.z, 0.19);
  float side = sign(position.x) * sign(position.z + 0.0001);
  transformed.z += leg * sin(ph + side * 1.5708) * 0.042;
  transformed.y += leg * max(0.0, cos(ph + side * 1.5708)) * 0.022;
  float tl = (1.0 - smoothstep(-0.6, -0.2, position.z)) * step(position.y, 0.2);
  transformed.x += tl * sin(uTime * 7.0 + position.z * 9.0 + ph * 0.5) * (-position.z - 0.18) * 0.32;
}`;
// (v45) The prisoners' house cats walk with the legs swinging from shoulder and hip in diagonal pairs (uWalk.x the
// phase, .y the stride, 0 standing) and the paws lifting as they come forward; the tail sways from its root (.z).
// (v46) The prisoners' house cats are one sculpt, drawn as an instanced mesh per cell. Each cat's pose rides on
// instance attributes: iW (walk phase, stride 0..1, lying, sitting) and iH (head turn, head tilt, tail up, tail
// phase). The legs bend at shoulder, elbow and wrist (hip, knee and hock behind) in a walk where each foot follows the
// one before by a quarter beat; lying folds them under; sitting folds the hind legs and tips the body up about the
// hips, the front legs kept upright. The head tilts and turns at the neck; the tail lifts, sways and curls at four
// joints. Weights come from the rest pose: near a leg's bones, beyond a joint, along the tail. Normals turn with it.
const CAT_RIG = /* glsl */`
attribute vec4 iW, iH;
vec2 cR2(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
void cRX(inout vec3 p, inout vec3 n, vec3 c, float a) { p.yz = c.yz + cR2(p.yz - c.yz, a); n.yz = cR2(n.yz, a); }
void cRY(inout vec3 p, inout vec3 n, vec3 c, float a) { p.zx = c.zx + cR2(p.zx - c.zx, a); n.zx = cR2(n.zx, a); }
float cSeg(vec3 p, vec3 a, vec3 b) { vec3 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
float cOff(float a, float b, float x) { return 1.0 - smoothstep(b, a, x); }
vec3 catPose(vec3 p0, inout vec3 n) {
  vec3 p = p0;
  float s = p0.x < 0.0 ? -1.0 : 1.0, fr = step(0.0, p0.z);
  vec3 S = mix(vec3(s * 0.038, 0.19, -0.11), vec3(s * 0.035, 0.19, 0.112), fr);
  vec3 E = mix(vec3(s * 0.04, 0.115, -0.088), vec3(s * 0.033, 0.122, 0.093), fr);
  vec3 W = mix(vec3(s * 0.037, 0.058, -0.158), vec3(s * 0.03, 0.034, 0.108), fr);
  vec3 F = mix(vec3(s * 0.035, 0.012, -0.135), vec3(s * 0.03, 0.012, 0.125), fr);
  float dl = min(min(cSeg(p0, S, E) * mix(0.62, 1.0, fr), cSeg(p0, E, W)), cSeg(p0, W, F));
  float wl = cOff(0.036, 0.022, dl) * cOff(S.y + 0.005, S.y - 0.035, p0.y);
  float wE = wl * cOff(E.y + 0.012, E.y - 0.012, p0.y), wW = wl * cOff(W.y + 0.006, W.y - 0.008, p0.y);
  float ph = iW.x + fr * 1.5708 + step(s, 0.0) * 3.1416, A = iW.y, lie = iW.z, sit = iW.w, up = max(0.0, cos(ph));
  float a1 = -A * 0.36 * sin(ph) + mix(-0.55 * lie - 0.9 * sit, -0.25 * lie + 0.69 * sit, fr);
  float a2 = mix(A * 0.45 * up + 1.13 * lie + 1.53 * sit, A * up + 2.0 * lie, fr);
  float a3 = mix(-A * 0.85 * up - 1.83 * lie - 1.19 * sit, A * 0.9 * up + 0.5 * lie, fr);
  cRX(p, n, W, a3 * wW); cRX(p, n, E, a2 * wE); cRX(p, n, S, a1 * wl);
  float wh = smoothstep(0.135, 0.185, p0.z) * smoothstep(0.2, 0.235, p0.y);
  vec3 NP = vec3(0.0, 0.245, 0.15);
  cRX(p, n, NP, (iH.y + 0.62 * sit) * wh); cRY(p, n, NP, iH.x * wh);
  vec3 T0 = vec3(0.0, 0.214, -0.168), D = vec3(0.0, 0.2201, -0.9755);
  float ts = dot(p0 - T0, D), wt = step(0.165, p0.y) * step(abs(p0.x), 0.03) * cOff(0.03, 0.022, length(p0 - T0 - D * ts));
  if (wt > 0.0) for (int k = 3; k >= 0; k--) {
    float fk = float(k), sj = 0.03 + fk * 0.06, wj = wt * smoothstep(sj - 0.02, sj + 0.02, ts);
    vec3 c = T0 + D * sj;
    float pa = k == 0 ? iH.z * 1.2 - 0.45 * lie + 0.29 * sit : k == 3 ? iH.z * 0.7 : iH.z * 0.12 - 0.1 * lie + (k == 1 ? 0.3 * sit : 0.0);
    float ya = sin(iH.w - fk * 0.9) * (0.1 + 0.05 * fk) + (lie + sit) * 0.42;
    cRX(p, n, c, pa * wj); cRY(p, n, c, ya * wj);
  }
  cRX(p, n, vec3(0.0, 0.19, -0.11), -0.69 * sit);
  p.y -= 0.14 * sit + 0.112 * lie + A * 0.004 * (1.0 + cos(2.0 * iW.x));
  return p;
}`;
// The coat, worked out per vertex from the sculpt's painted masks (r tabby stripes, g white bib and socks, b white
// belly and face; aTint bare skin) and the cat's iB (coat colour, colourpoint) and iC (white bib and socks, white belly
// and face, stripes, tortie/calico patches).
const CAT_COAT = /* glsl */`
attribute vec4 iB, iC;
varying vec3 vCoat;
vec3 catCoat(vec3 p) {
  vec3 b = iB.rgb, w = vec3(0.9, 0.87, 0.81);
  vec3 c = mix(b, mix(b, w, 0.3), smoothstep(0.21, 0.14, p.y) * 0.6) * (0.93 + 0.14 * sin(p.x * 61.0 + p.y * 47.0) * sin(p.z * 53.0 + 1.7));
  c = mix(c, b * 0.34, smoothstep(0.35, 0.65, color.r) * iC.z);
  float sd = b.r * 7.0 + b.g * 3.0, pn = sin(p.x * 37.0 + sd + 1.3) * sin(p.y * 31.0 + p.z * 19.0) + sin(p.z * 27.0 - p.y * 21.0 + sd) * 0.6;
  c = mix(c, vec3(0.6, 0.25, 0.055), smoothstep(0.22, 0.4, pn) * iC.w);
  c = mix(c, vec3(0.028, 0.022, 0.02), smoothstep(0.32, 0.5, -pn) * iC.w);
  float ts = dot(p - vec3(0.0, 0.214, -0.168), vec3(0.0, 0.2201, -0.9755));
  float pt = max(max(1.0 - smoothstep(0.05, 0.1, p.y), step(0.05, ts) * step(abs(p.x), 0.03) * step(0.17, p.y)), max(1.0 - smoothstep(0.022, 0.05, length(p - vec3(0.0, 0.276, 0.236))), step(0.312, p.y) * step(0.165, p.z)));
  c = mix(c, vec3(0.085, 0.055, 0.042), pt * iB.a);
  c = mix(c, w, clamp(color.g * iC.x + color.b * iC.y, 0.0, 1.0));
  float l = dot(b, vec3(0.3, 0.55, 0.15)) + iC.x * 0.3;
  return mix(c, mix(vec3(0.16, 0.11, 0.11), vec3(0.82, 0.48, 0.52), clamp(l * 2.2, 0.0, 1.0)), aTint);
}`;
function furMaterial(o = {}) {
  const P2 = o.physical ? MeshPhysicalMaterial : MeshStandardMaterial;
  const m = new P2({ vertexColors: true, roughness: o.rough ?? 0.72, metalness: 0, envMapIntensity: 0.8, ...(o.physical ? { sheen: 1, sheenRoughness: 0.45, sheenColor: new Color(o.sheen ?? 0xffd9b0) } : {}) });
  const rim = { value: new Color(o.rim ?? 0xffe6c8) }, rimK = { value: o.rimK ?? 0.12 }, coat = o.coat && { value: new Vector3(...o.coat) };
  if (coat) { const k = new Color(...o.coat.map((v) => Math.min(1, v))); if (m.sheenColor) m.sheenColor.multiply(k); rim.value.multiply(k); m.envMapIntensity *= Math.max(0.3, Math.min(1, (k.r + k.g + k.b) / 3)); } // a dark coat's sheen, rim and reflections go dark too
  const sF = o.fine || 240, flow = { value: o.flow === 'z' ? new Vector3(sF, sF, sF / 3) : new Vector3(sF, sF / 3, sF) }; // streaks run along the hair
  m.userData.rim = rim;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = rim; sh.uniforms.uRimK = rimK; sh.uniforms.uTime = U.time; sh.uniforms.uFlow = flow;
    if (coat) sh.uniforms.uCoat = coat; // (v51) o.coat (with o.skin): the fur's colour times this, bare skin left as painted
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
    // o.skin: the aTint attribute marks bare skin (ears, nose, paws, tail): no fur grain, smoother, a little translucent
    if (o.skin) sh.vertexShader = sh.vertexShader.replace('uniform float uTime;', 'uniform float uTime; attribute float aTint; varying float vSkin;').replace(/vOP *= *position;/, 'vOP = position; vSkin = aTint;');
    if (o.anim === 'rat') sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + RAT_V);
    // o.cat: the prisoners' cats (instanced: pose and coat per cat)
    if (o.cat) sh.vertexShader = sh.vertexShader.replace('varying vec3 vOP;', 'varying vec3 vOP;\n' + CAT_RIG + CAT_COAT).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 cP = catPose(position, objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = cP; vCoat = catCoat(position);');
    const cF = o.coarse || (o.anim ? 45 : 70), sk = o.skin ? 'vSkin' : '0.0';
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform float uRimK; uniform vec3 uFlow; varying vec3 vOP;\n' + (coat ? 'uniform vec3 uCoat;\n' : '') + (o.skin ? 'varying float vSkin;\n' : '') + (o.cat ? 'varying vec3 vCoat;\n' : '') + FUR_N)
      .replace('#include <color_fragment>', `#include <color_fragment>${o.cat ? '\ndiffuseColor.rgb = vCoat;' : ''}${coat ? '\ndiffuseColor.rgb *= mix(uCoat, vec3(1.0), clamp(vSkin, 0.0, 1.0));' : ''}
      float fwp = length(fwidth(vOP)), fkC = 1.0 - smoothstep(0.4, 1.0, fwp * ${cF}.0), fkS = 1.0 - smoothstep(0.4, 1.0, fwp * ${sF}.0);
      float fC = fn3(vOP * ${cF}.0), fS = fn3(vOP * uFlow), fH = mix(0.5, mix(0.5, fC, fkC) * 0.6 + mix(0.5, fS, fkS) * 0.4, 1.0 - ${sk} * 0.85);
      diffuseColor.rgb *= ${(1 - 0.16 * (o.grain ?? 1)).toFixed(3)} + ${(0.32 * (o.grain ?? 1)).toFixed(3)} * fH;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hx = dFdx(fH), hy = dFdy(fH);
        vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
        normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2) * ${o.bump || 0.012}); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 0.4, ${sk});`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * ${sk} * 0.05;`)
      .replace('#include <opaque_fragment>', 'outgoingLight += uRim * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) * uRimK;\n#include <opaque_fragment>');
    cloudVert(sh, o.anim === 'rat' || o.cat ? '(modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz' : '(modelMatrix * vec4(transformed, 1.0)).xyz');
  };
  m.customProgramCacheKey = () => `fur3${o.physical ? 'P' : 'S'}${o.anim || ''}${o.skin ? 'K' : ''}${o.cat ? 'T' : ''}${o.coarse || ''}${o.fine || ''}${o.bump || ''}${o.grain || ''}`;
  return m;
}
export const eyeMaterial = () => new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.2 });

// tapered tube (tails, whiskers)
export function taperTube(gb, pts, r0, r1, color, seg = 18, rs = 8, rings = false) {
  const v0 = gb.vc;
  const g = new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), seg, 1, rs, false);
  const pos = g.attributes.position, path = g.parameters.path;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, c = path.getPointAt(t), r = r0 + (r1 - r0) * t;
    for (let j = 0; j <= rs; j++) { const k = i * (rs + 1) + j; pos.setXYZ(k, c.x + (pos.getX(k) - c.x) * r, c.y + (pos.getY(k) - c.y) * r, c.z + (pos.getZ(k) - c.z) * r); }
  }
  g.computeVertexNormals();
  gb.add(g, color);
  if (rings) for (let v = v0; v < gb.vc; v++) { const f = Math.floor((v - v0) / (rs + 1)) % 2 ? 0.84 : 1; gb.col[v * 3] *= f; gb.col[v * 3 + 1] *= f; gb.col[v * 3 + 2] *= f; }
  return gb;
}
// Purr's eyes (v26), drawn per pixel so the pupil can change: a thin vertical slit in daylight that opens to a wide,
// nearly round pupil at night and in the sewers (uDil 0..1, eased by the game with the light). Like a real cat's, the
// eye is nearly all iris: golden with fine radial fibres, greener round the pupil and amber to the rim, a darker ring
// round the pupil, then the dark lid line; what shows of the eyeball beyond is shaded. The glossy cornea comes from
// the clearcoat. The eyeball faces +z.
export function catEyeMaterial(inst) {
  const m = eyeMaterial(), uDil = { value: 0 };
  m.vertexColors = false;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDil = uDil;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEp = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEp;\nuniform float uDil;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 q = normalize(vEp);
      float a = acos(clamp(q.z, -1.0, 1.0)), ang = atan(q.y, q.x);
      vec3 col = mix(vec3(0.015, 0.01, 0.008), vec3(0.42, 0.38, 0.3), smoothstep(1.3, 1.5, a));
      if (a < 1.32) {
        float fib = 0.5 + 0.5 * sin(ang * 53.0 + sin(ang * 17.0) * 2.3) * sin(ang * 31.0 + a * 9.0);
        vec3 ir = ${inst ? 'mix(vColor, vColor * vec3(0.66, 0.42, 0.25), smoothstep(0.3, 0.98, a))' : 'mix(vec3(0.9, 0.6, 0.06), vec3(0.62, 0.24, 0.015), smoothstep(0.3, 0.98, a))'};
        ir = mix(ir, vec3(0.5, 0.56, 0.1), (1.0 - smoothstep(0.1, 0.46, a)) * 0.5) * (0.74 + 0.36 * fib);
        col = mix(ir, col, smoothstep(0.96, 1.12, a));
        float d = uDil, w = mix(0.05, 0.5, d), h = mix(0.8, 0.62, d), y = q.y / h;
        float lens = abs(y) < 1.0 ? abs(q.x) / max(w * (1.0 - y * y), 1e-3) : 9.0;
        float f = mix(lens, length(vec2(q.x / w, y)), smoothstep(0.05, 0.75, d)), e = fwidth(f) + 0.03;
        col *= mix(1.0, 0.7, 1.0 - smoothstep(1.0, 1.9, f));
        col = mix(col, vec3(0.006), 1.0 - smoothstep(1.0 - e, 1.0 + e, f));
      }
      diffuseColor.rgb = col;`);
  };
  m.customProgramCacheKey = () => 'catEye' + (inst ? 'I' : '');
  return { m, uDil };
}

// (v51) A strap laid on a sculpted body f: the guide points are joined on a smooth curve, each of n samples is pushed
// onto the surface lifted by half the strap's thickness, and a flat band with rounded edges (w wide, th thick) is swept
// along it, its ends closed. Returns the geometry and the samples (to keep the coat off it).
export function bandOn(f, guide, w, th, n = 40) {
  const cv = new CatmullRomCurve3(guide.map((q) => new Vector3(q[0], q[1], q[2]))), P = [], N = [], e = 1e-3;
  for (let i = 0; i <= n; i++) {
    const v = cv.getPoint(i / n), q = onSurface(f, [v.x, v.y, v.z], th * 0.5 + 0.0012);
    const g = [f([q[0] + e, q[1], q[2]]) - f([q[0] - e, q[1], q[2]]), f([q[0], q[1] + e, q[2]]) - f([q[0], q[1] - e, q[2]]), f([q[0], q[1], q[2] + e]) - f([q[0], q[1], q[2] - e])], l = Math.hypot(...g) || 1;
    P.push(q); N.push(g.map((x) => x / l));
  }
  const prof = [];
  for (let k = 0; k < 10; k++) { const a = (k / 10) * 2 * Math.PI + Math.PI / 10, c = Math.cos(a), sn = Math.sin(a); prof.push([Math.sign(c) * Math.abs(c) ** 0.35 * w * 0.5, Math.sign(sn) * Math.abs(sn) ** 0.6 * th * 0.5]); }
  const pos = [], idx = [], K = prof.length;
  for (let i = 0; i <= n; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)];
    let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const tl = Math.hypot(...t) || 1; t = t.map((x) => x / tl);
    let nn = N[i]; const d = nn[0] * t[0] + nn[1] * t[1] + nn[2] * t[2]; nn = nn.map((x, j) => x - d * t[j]); const nl = Math.hypot(...nn) || 1; nn = nn.map((x) => x / nl);
    const sd = [t[1] * nn[2] - t[2] * nn[1], t[2] * nn[0] - t[0] * nn[2], t[0] * nn[1] - t[1] * nn[0]];
    for (const [u, h] of prof) pos.push(P[i][0] + sd[0] * u + nn[0] * h, P[i][1] + sd[1] * u + nn[1] * h, P[i][2] + sd[2] * u + nn[2] * h);
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < K; k++) { const a = i * K + k, b = i * K + ((k + 1) % K), c = a + K, d = b + K; idx.push(a, c, b, b, c, d); }
  for (const i of [0, n]) { const m = pos.length / 3; pos.push(...P[i]); for (let k = 0; k < K; k++) { const a = i * K + k, b = i * K + ((k + 1) % K); if (i) idx.push(m, b, a); else idx.push(m, a, b); } }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return { geo: g, pts: P };
}
// (v51) A cuff fitted round a limb: rad(a) is the limb's radius at angle a round its axis (a = 0 toward +x, PI/2 toward
// +z) through (cx, cz); y0 the cuff's middle, h its height, t its thickness. A rounded rim profile swept once round.
export function cuffGeo(rad, cx, cz, y0, h, t, K = 40) {
  const prof = [[0, -0.0006, -h / 2 + 0.002], [0, 0.0012, -h / 2], [1, -0.0016, -h / 2], [1, 0, -h / 2 + 0.0016], [1, 0.0004, 0], [1, 0, h / 2 - 0.0016], [1, -0.0016, h / 2], [0, 0.0012, h / 2], [0, -0.0006, h / 2 - 0.002]];
  const J = prof.length, R = [], pos = [], idx = [];
  for (let k = 0; k < K; k++) R.push(rad((k / K) * 2 * P));
  for (let k = 0; k < K; k++) {
    const a = (k / K) * 2 * P, c = Math.cos(a), sn = Math.sin(a);
    for (const [f, d, dy] of prof) { const r = R[k] + f * t + d; pos.push(cx + c * r, y0 + dy, cz + sn * r); }
  }
  for (let k = 0; k < K; k++) for (let j = 0; j < J; j++) { const a = k * J + j, b = k * J + ((j + 1) % J), c = ((k + 1) % K) * J + j, d = ((k + 1) % K) * J + ((j + 1) % J); idx.push(a, b, c, b, d, c); }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// The translator headset (v51): no band over the head (it went through Purr's ears) and no mic: a cyborg unit on each
// side of the head, an ear cup on a metal socket ring fixed to the skull with two bolts, an outer plate and a glowing
// ring (Purr's head space). The King's children each wear one, larger: the same geometry. o: how far each unit sits from
// the middle (a dropped headset lies as a pair, back to back: 0.03)
const HS_GEO = new Map();
export function headsetGeo(o = 0.124) {
  if (HS_GEO.has(o)) return HS_GEO.get(o);
  const hs = new GB(), gl = new GB(), X = (s, x) => s * (x - 0.124 + o);
  for (const s of [-1, 1]) {
    hs.cyl(0.04, 0.043, 0.032, 0x1d2b45, { x: X(s, 0.124), y: 0.068, rz: P / 2, m: T.plastic }, 30)
      .cyl(0.032, 0.032, 0.012, 0x3a4a64, { x: X(s, 0.143), y: 0.068, rz: P / 2, m: T.plastic }, 26)
      .cyl(0.047, 0.047, 0.008, 0x8e97a2, { x: X(s, 0.106), y: 0.068, rz: P / 2, m: T.metal }, 30)
      .sphere(0.0055, 0xc9ced3, { x: X(s, 0.108), y: 0.068 + 0.036, z: -0.026, m: T.metal }, 8, 6).sphere(0.0055, 0xc9ced3, { x: X(s, 0.108), y: 0.068 - 0.036, z: 0.026, m: T.metal }, 8, 6);
    gl.torus(0.029, 0.0065, 0xffffff, { x: X(s, 0.148), y: 0.068, ry: P / 2 }, 8, 30);
  }
  const g = [hs.build(), gl.build()]; HS_GEO.set(o, g); return g;
}
// (v51, 21 Dec, the owner's add-on 6) the cell key, broken in two: k 0, the King's half (the bow and half the shaft,
// a jagged break), k 1, the Queen's (the other half of the shaft and the bit); lying along x, upright. [body, glow]
const KEY_GEO = [];
// (v51, 23 Dec, the owner: much smaller, and futuristic) a half of the cell key: a slim graphite blade, 9 cm long, with
// a stepped end that locks into the other half (the King's has the tongue, the Queen's the two prongs round it), a
// metal rail along its spine, glowing circuit lines on both faces and a lens through its head. Each half is centred on
// itself; laid end to end (the King's at z -0.037, the Queen's at +0.037) they make the whole key.
export function keyHalfGeo(k) {
  if (KEY_GEO[k]) return KEY_GEO[k];
  const b = new GB(), w = new GB(), M = { m: T.metal }, D = 0.009, s = k ? -1 : 1, c = 0.037 * s, F = D / 2 + 0.0004;
  const out = k
    ? [[-0.006, -0.011], [0.074, -0.011], [0.08, -0.005], [0.08, 0.004], [0.068, 0.011], [-0.006, 0.011], [-0.006, 0.004], [0.006, 0.004], [0.006, -0.004], [-0.006, -0.004]]
    : [[-0.074, -0.011], [-0.006, -0.011], [-0.006, -0.004], [0.006, -0.004], [0.006, 0.004], [-0.006, 0.004], [-0.006, 0.011], [-0.066, 0.011], [-0.08, 0.004], [-0.08, -0.005]];
  b.ext(out, D, 0x262a31, { z: c, ...M }, 0.0016, 1);
  b.rbox(D + 0.0012, 0.0022, 0.05, 0.0008, k ? 0x9a7bd0 : 0xd9a441, { y: -0.0108, z: c - 0.04 * s, ...M });   // the rail
  for (const x of [-F, F]) { // the circuit lines, the same on both faces, from the head to the join
    w.box(0.0008, 0.0024, 0.036, 0xffffff, { x, y: 0.0042, z: c - 0.048 * s })
      .box(0.0008, 0.0082, 0.0024, 0xffffff, { x, y: 0.0013, z: c - 0.03 * s })
      .box(0.0008, 0.0024, 0.022, 0xffffff, { x, y: -0.0016, z: c - 0.019 * s })
      .box(0.0008, 0.004, 0.004, 0xffffff, { x, y: -0.0016, z: c - 0.0075 * s });
  }
  w.box(D + 0.0016, 0.0014, 0.05, 0xffffff, { y: 0.0114, z: c - 0.034 * s });   // a glowing strip along its top edge
  w.cyl(0.0046, 0.0046, D + 0.0014, 0xffffff, { z: c - 0.07 * s, rz: P / 2 }, 12);   // the lens through its head
  b.cyl(0.0062, 0.0062, D + 0.0008, 0x15181d, { z: c - 0.07 * s, rz: P / 2, ...M }, 12);   // its dark collar
  return (KEY_GEO[k] = [b.build(), w.build()]);
}
// ------------------------------------------------------------------ RATS
const RAT = {
  nibbler: { fur: 0x6f6b66, belly: 0xb2aba2, dk: 0x4f4b47, k: [1, 1, 1] },
  snatcher: { fur: 0x77695e, belly: 0xb7a895, dk: 0x54483f, k: [1, 1, 1] },
  gnaw: { fur: 0x55524f, belly: 0x8a847d, dk: 0x3a3836, k: [0.95, 0.95, 0.95] },
  chewer: { fur: 0x6d665e, belly: 0xa49a8d, dk: 0x4a443e, k: [1.1, 1.05, 1.05] },
  spitter: { fur: 0x66715a, belly: 0xa3b18a, dk: 0x48523f, k: [1, 1, 1] },
  jammer: { fur: 0x6b6784, belly: 0x9c97b5, dk: 0x4b4760, k: [1, 1, 1] },
  bloater: { fur: 0x9cb46f, belly: 0xcfe0a8, dk: 0x7b9450, k: [1.5, 1.4, 1.2] },
  guard: { fur: 0x5f5b57, belly: 0x8f8982, dk: 0x403d3a, k: [1.1, 1.05, 1.05] },
};
function ratF(k) {
  const [kx, ky, kz] = k, hz = 0.2 * kz + 0.02;
  return (p) => {
    let d = ell(p, [0, 0.168 * ky, -0.02 * kz], [0.098 * kx, 0.086 * ky, 0.17 * kz]);
    d = smin(d, ell(p, [0, 0.15 * ky, -0.1 * kz], [0.1 * kx, 0.08 * ky, 0.1 * kz]), 0.05);
    d = smin(d, ell(p, [0, 0.165 * ky, 0.12 * kz], [0.074 * kx, 0.07 * ky, 0.08 * kz]), 0.04);
    d = smin(d, ell(p, [0, 0.178 * ky, hz], [0.062, 0.058, 0.08]), 0.045);
    d = smin(d, cap(p, [0, 0.172 * ky, hz + 0.04], [0, 0.152 * ky, hz + 0.118], 0.038, 0.011), 0.03);
    for (const s of [-1, 1]) {
      const ec = [s * 0.046, 0.236 * ky, hz - 0.022];
      d = smin(d, ell(rotY(p, ec, -s * 0.55), ec, [0.035, 0.038, 0.009]), 0.012);
      d = smin(d, cap(p, [s * 0.055 * kx, 0.11 * ky, 0.1 * kz], [s * 0.064 * kx, 0.02, 0.12 * kz], 0.024, 0.016), 0.03);
      d = smin(d, cap(p, [s * 0.07 * kx, 0.12 * ky, -0.09 * kz], [s * 0.075 * kx, 0.02, -0.075 * kz], 0.031, 0.018), 0.03);
      d = smin(d, ell(p, [s * 0.066 * kx, 0.012, 0.136 * kz], [0.02, 0.011, 0.03]), 0.012);
      d = smin(d, ell(p, [s * 0.076 * kx, 0.012, -0.058 * kz], [0.022, 0.012, 0.038]), 0.012);
    }
    return d;
  };
}
function ratPaint(o) {
  const fur = C(o.fur), belly = C(o.belly), dk = C(o.dk), pink = C(0xe8a0a8), hz = 0.2 * o.k[2] + 0.02;
  return (p, n) => {
    const w = noise3(p[0] * 70, p[1] * 70, p[2] * 70);
    let c = mixc(belly, fur, clamp((p[1] - 0.12 * o.k[1]) / 0.06 + n[1] * 0.6, 0, 1));
    c = mixc(c, dk, ss(0.55, 0.95, n[1]) * 0.5);
    c = c.map((v) => v * (0.86 + 0.26 * w));
    if (p[2] > hz + 0.105) c = pink;
    if (p[1] > 0.205 * o.k[1] && n[2] > 0.1 && Math.abs(p[0]) > 0.02 && p[2] < hz + 0.01 && p[2] > hz - 0.05) c = mixc(c, pink, 0.85);
    if (p[1] < 0.026) c = mixc(c, pink, 0.85);
    return c;
  };
}
// (v55) the Armored Chewer's plates: bands across the back that slide under each other like an armadillo's, and a helmet
// (front to back: where along the body, half width and height at both ends; the rear end stands over the next band)
const BAND = [[0.29, 0.165, 0.036, 0.077, 0.034, 0.083], [0.155, 0.02, 0.112, 0.143, 0.1, 0.128], [0.05, -0.075, 0.12, 0.146, 0.106, 0.128], [-0.045, -0.175, 0.118, 0.138, 0.1, 0.112]];
const guardBand = (i, k) => { const [z0, z1, w0, w1, h0, h1] = BAND[i], y0 = (i ? 0.15 : 0.178) * k[1]; return (u, v) => { const a = u * (i ? 1.5 : 1.25), e = v * (2 - v), w = w0 + (w1 - w0) * e, h = h0 + (h1 - h0) * e, x = Math.sin(a), y = Math.cos(a); return [[x * w, y0 + y * h, z0 + (z1 - z0) * v], [x, y, 0]]; }; };
function ratGear(type, k) {
  const g = new GB(), hz = 0.2 * k[2] + 0.02;
  if (type === 'snatcher') { // (v55) a lit collar, a strip of implants down the spine, overlapping plates: gear from the same lab as the Royals'
    g.torus(0.064, 0.013, 0x23262c, { y: 0.175, z: hz - 0.07, rx: P / 2 - 0.25, sz: 1.5, m: T.gloss }, 8, 22);
  } else if (type === 'gnaw') {
    for (let i = 0; i < 5; i++) g.rbox(0.05, 0.03, 0.036, 0.008, 0x23262c, { y: 0.236 - Math.abs(i - 2) * 0.006, z: 0.05 - i * 0.046, m: T.gloss });
  } else if (type === 'chewer') {
    g.rbox(0.07, 0.045, 0.07, 0.012, 0x8e969f, { y: 0.17, z: hz + 0.075, m: T.metal }).rbox(0.075, 0.012, 0.03, 0.004, 0x3a3e45, { y: 0.19, z: hz + 0.075, m: T.metal })
      .rbox(0.014, 0.034, 0.01, 0.003, 0xf6f0e0, { x: -0.009, y: 0.143 * k[1], z: hz + 0.106, m: T.gloss }).rbox(0.014, 0.034, 0.01, 0.003, 0xf6f0e0, { x: 0.009, y: 0.143 * k[1], z: hz + 0.106, m: T.gloss });
  } else if (type === 'jammer') {
    g.rbox(0.15, 0.11, 0.12, 0.02, 0x3e434b, { y: 0.3, z: -0.05, m: T.metal }).rbox(0.16, 0.02, 0.13, 0.006, 0x2a2d31, { y: 0.36, z: -0.05, m: T.metal })
      .rbox(0.018, 0.13, 0.018, 0.004, 0x2a2d31, { x: -0.06, y: 0.235, z: 0.02, rz: 0.15, m: T.plain }).rbox(0.018, 0.13, 0.018, 0.004, 0x2a2d31, { x: 0.06, y: 0.235, z: 0.02, rz: -0.15, m: T.plain })
      .cyl(0.005, 0.005, 0.2, 0xd3d9e0, { x: 0.05, y: 0.46, z: -0.08, m: T.metal }, 6);
  } else if (type === 'guard') {
    for (let i = 0; i < 4; i++) plate(g, guardBand(i, k), 10, 3, i ? 0.013 : 0.011, i % 2 ? 0x3d424b : 0x23262c, { m: T.gloss, back: 1 }, 0.1);
    g.rbox(0.014, 0.034, 0.01, 0.003, 0xf6f0e0, { x: -0.009, y: 0.143 * k[1], z: hz + 0.106, m: T.gloss }).rbox(0.014, 0.034, 0.01, 0.003, 0xf6f0e0, { x: 0.009, y: 0.143 * k[1], z: hz + 0.106, m: T.gloss });
  } else {
    g.rbox(0.012, 0.026, 0.008, 0.003, 0xf6f0e0, { x: -0.007, y: 0.142 * k[1], z: hz + 0.104, m: T.gloss }).rbox(0.012, 0.026, 0.008, 0.003, 0xf6f0e0, { x: 0.007, y: 0.142 * k[1], z: hz + 0.104, m: T.gloss });
  }
  return g;
}
const RAT_CACHE = {};
// Sculpted parts are cached so the loader can build them ahead of the game, one creature per frame.
const SCULPT = new Map();
export function prewarmRats(lite) { for (const t of Object.keys(RAT)) { ratBody(t, true); if (!lite) ratBody(t); } }
// Two sculpts per rat type: the full one (0.85 cm step) for rats near the camera on computers, and a light one (1.7 cm
// step: about a quarter of the triangles, no whiskers) for phones and for far or crowded rats. Same shape and paint,
// so the leg and tail animation in the vertex shader (which keys on the model's coordinates) works on both.
function ratBody(type, lite = false) {
  const key = lite ? type + '~' : type;
  if (RAT_CACHE[key]) return RAT_CACHE[key];
  const o = RAT[type], k = o.k;
  const f = ratF(k);
  const g = sculpt(f, [-0.16 * k[0], -0.01, -0.22 * k[2]], [0.16 * k[0], 0.3 * k[1], 0.4], lite ? 0.017 : 0.0085, ratPaint(o));
  taperTube(g, [[0, 0.135 * k[1], -0.16 * k[2]], [0, 0.11, -0.3], [0.04, 0.055, -0.43], [0.0, 0.03, -0.55], [-0.05, 0.028, -0.64]], 0.017, 0.004, 0xe39aa3, lite ? 18 : 44, lite ? 5 : 8, true);
  const hz = 0.2 * k[2] + 0.02;
  // whiskers
  if (!lite) for (const s of [-1, 1]) for (let w = 0; w < 3; w++) taperTube(g, [[s * 0.016, 0.158 * k[1] - w * 0.006, hz + 0.106], [s * 0.06, 0.165 * k[1] - w * 0.012, hz + 0.1], [s * 0.1, 0.16 * k[1] - w * 0.024, hz + 0.075]], 0.0016, 0.0005, 0xd9d2c8, 5, 3);
  const eyes = [-1, 1].map((s) => onSurface(f, [s * 0.034, 0.192 * k[1], hz + 0.055]));
  return (RAT_CACHE[key] = { g, eyes, f });
}
export function ratGeometry(type, lite) { const r = ratBody(type, lite); const g = new GB(); g.merge(r.g); return g.build(); }
export function ratGearGeometry(type) { const g = ratGear(type, RAT[type].k); return g.vc ? g.build() : null; }
export function ratGlowGeometry(type) {
  const r = ratBody(type, true), g = new GB(); // the light sculpt has the same shape function, so the same eye spots
  for (const e of r.eyes) g.sphere(0.0125, 0xff2a3c, { x: e[0], y: e[1], z: e[2] }, 10, 8);
  if (type === 'spitter') g.sphere(0.042, 0x40ff80, { y: 0.115, z: 0.3, sy: 0.8 }, 12, 8);
  if (type === 'jammer') g.sphere(0.022, 0xb070ff, { x: 0.05, y: 0.57, z: -0.08 }, 8, 6).box(0.12, 0.012, 0.012, 0xb070ff, { y: 0.33, z: 0.012 });
  if (type === 'bloater') for (const [x, y, z] of [[0.14, 0.27, 0], [-0.13, 0.25, 0.08], [0.05, 0.33, -0.12], [-0.13, 0.22, -0.1], [0.0, 0.34, 0.05], [0.12, 0.2, -0.16]]) { const q = onSurface(r.f, [x, y, z]); g.sphere(0.024, 0x40ff80, { x: q[0], y: q[1], z: q[2], sy: 0.6 }, 10, 8); }
  if (type === 'snatcher') g.torus(0.078, 0.0045, 0xff2a3c, { y: 0.175, z: 0.15 * RAT[type].k[2] + 0.005, rx: P / 2 - 0.25 }, 5, 22);
  if (type === 'gnaw') for (let i = 0; i < 5; i++) g.box(0.026, 0.008, 0.014, 0xff5a2a, { y: 0.25 - Math.abs(i - 2) * 0.006, z: 0.05 - i * 0.046 });
  if (type === 'guard') for (let i = 0; i < 4; i++) { const B = guardBand(i, RAT.guard.k); g.tube([-0.5, -0.25, 0, 0.25, 0.5].map((u) => off(B(u, i ? 0.72 : 0.3), 0.014)), 0.0042, 0xff2a3c, {}, 10, 4); }
  return g.build();
}
export const ratEyesGeometry = () => ratGlowGeometry('nibbler');
export const ratMaterial = () => furMaterial({ anim: 'rat', rough: 0.78, rim: 0xffd8d8, rimK: 0.16 });
export const jammerDishGeometry = () => new GB().lathe([[0.0, 0.0], [0.05, 0.004], [0.1, 0.025], [0.12, 0.045], [0.115, 0.05], [0.0, 0.012]], 0xd3d9e0, { rx: 0.6, m: T.metal }, 20).cyl(0.006, 0.006, 0.09, 0x3a3e45, { y: 0.04, rx: 0.6, m: T.metal }, 6).build();

// ------------------------------------------------------------------ PRISONERS (v45)
// Kept by the Royals in four cells in the sewers until both fall (prison.js): Cheddarford's house cats, field mice,
// and Peer. Their sculpts are made in the background after the Royals'.
// (v46) A house cat standing, facing +z: 0.25 m at the shoulder, 0.43 m from nose to tail root, the tail straight
// back in the rest pose (the shader lifts and curls it). Deep chest, tucked belly, haunches, a real cat's head (wide
// cheeks, short muzzle, whisker pads, almond eyes under lids, big cupped ears). One sculpt for every cat; the paint
// gives the masks the coat is made from (CAT_COAT).
const CH = [0, 0.291, 0.198], CHS = 1.1, CT0 = [0, 0.214, -0.168], CT1 = [0, 0.276, -0.44];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
// an ear in its own frame (base at the origin, up +y, opening +z): a flattened cone, its front dished; thick enough
// for the mesh grid
function catEar(l) {
  const e = cap([l[0], l[1], l[2] * 1.7], [0, 0, 0], [0, 0.04, 0], 0.0195, 0.0022) / 1.35;
  return smax(e, -cap([l[0], l[1], (l[2] - 0.0092) * 1.7], [0, 0.006, 0], [0, 0.034, 0], 0.0135, 0.001) / 1.35, 0.003);
}
function catHeadF(q) {
  let d = ell(q, [0, 0.004, -0.004], [0.037, 0.032, 0.039]);
  for (const s of [-1, 1]) d = smin(d, ell(q, [s * 0.021, -0.013, 0.012], [0.024, 0.0215, 0.025]), 0.02);
  d = smin(d, ell(q, [0, -0.017, 0.035], [0.02, 0.0145, 0.018]), 0.014);
  for (const s of [-1, 1]) d = smin(d, sph(q, [s * 0.0085, -0.0205, 0.048], 0.0102), 0.006);
  d = smin(d, ell(q, [0, -0.031, 0.04], [0.0105, 0.0078, 0.011]), 0.008);
  d = smin(d, cap(q, [0, 0.006, 0.029], [0, -0.0065, 0.0515], 0.0095, 0.0068), 0.01);
  d = smin(d, ell(q, [0, -0.0078, 0.0552], [0.0068, 0.0048, 0.0042]), 0.004);
  for (const s of [-1, 1]) {
    d = smin(d, ell(q, [s * 0.016, 0.0085, 0.031], [0.013, 0.0072, 0.01]), 0.008);
    d = smax(d, -sph(q, [s * 0.0168, -0.0015, 0.0378], 0.0102), 0.0035);
    d = smin(d, ell(q, [s * 0.0172, 0.0098, 0.0392], [0.0118, 0.0034, 0.0072]), 0.003);
    d = smin(d, ell(q, [s * 0.0165, -0.0124, 0.0395], [0.0102, 0.0027, 0.006]), 0.003);
    let l = sub3(q, [s * 0.0285, 0.0205, -0.006]);
    l = rotY(l, [0, 0, 0], -s * 0.32); l = rotZ(l, [0, 0, 0], -s * 0.34); l = rotX(l, [0, 0, 0], 0.08);
    d = smin(d, catEar(l), 0.006);
  }
  return d;
}
function catF(p) {
  let d = ell(p, [0, 0.183, 0.072], [0.053, 0.066, 0.082]);
  d = smin(d, ell(p, [0, 0.19, -0.045], [0.057, 0.058, 0.1]), 0.05);
  d = smin(d, ell(p, [0, 0.202, -0.128], [0.052, 0.056, 0.058]), 0.045);
  d = smin(d, cap(p, [0, 0.222, 0.1], [0, 0.226, -0.13], 0.03), 0.04);
  for (const s of [-1, 1]) d = smin(d, ell(p, [s * 0.028, 0.222, 0.108], [0.022, 0.034, 0.034]), 0.025);
  d = smin(d, cap(p, [0, 0.21, 0.13], [0, 0.262, 0.178], 0.041, 0.034), 0.035);
  d = smin(d, catHeadF(sub3(p, CH).map((v) => v / CHS)) * CHS, 0.022);
  for (const s of [-1, 1]) {
    d = smin(d, cap(p, [s * 0.035, 0.19, 0.112], [s * 0.033, 0.122, 0.093], 0.022, 0.0165), 0.028);
    d = smin(d, cap(p, [s * 0.033, 0.122, 0.093], [s * 0.03, 0.034, 0.108], 0.0162, 0.0108), 0.012);
    d = smin(d, ell(p, [s * 0.03, 0.0125, 0.12], [0.0152, 0.0125, 0.02]), 0.012);
    d = smin(d, ell(rotX(p, [s * 0.038, 0.168, -0.108], 0.35), [s * 0.038, 0.168, -0.108], [0.029, 0.062, 0.047]), 0.03);
    d = smin(d, cap(p, [s * 0.04, 0.115, -0.088], [s * 0.037, 0.058, -0.158], 0.018, 0.0118), 0.014);
    d = smin(d, cap(p, [s * 0.037, 0.058, -0.158], [s * 0.035, 0.022, -0.146], 0.0102, 0.0092), 0.008);
    d = smin(d, ell(p, [s * 0.035, 0.012, -0.133], [0.0148, 0.012, 0.021]), 0.012);
  }
  return smin(d, cap(p, CT0, CT1, 0.0155, 0.0088), 0.012);
}
function catPaint(p, n) {
  const q = sub3(p, CH).map((v) => v / CHS), head = q[1] > -0.045 && p[2] > 0.165, w = noise3(p[0] * 30, p[1] * 30, p[2] * 30) * 0.5;
  const ts = (p[2] - CT0[2]) * -0.9755 + (p[1] - CT0[1]) * 0.2201, tail = ts > 0.012 && Math.abs(p[0]) < 0.03 && p[1] > 0.17;
  let band;
  if (head) band = q[1] > 0.014 && Math.abs(q[0]) < 0.016 && q[2] > -0.01 ? Math.sin(Math.abs(q[0]) * 400 + 1.4 + w) * 1.2 - 0.35
    : Math.abs(q[0]) > 0.018 && q[1] < 0.004 && q[1] > -0.02 && q[2] < 0.03 ? Math.sin(q[1] * 300 - q[2] * 90 + w * 2) : q[1] > 0 && q[2] < 0.01 ? Math.sin(q[2] * 160 + w * 2) : -1;
  else if (tail) band = ts > 0.215 ? 1 : Math.sin(ts * 92 + w);
  else if (p[1] < 0.15 && Math.abs(p[0]) > 0.015) band = Math.sin(p[1] * 105 + w * 2.2);
  else band = Math.max(Math.sin(p[2] * 78 + w * 2.4 - Math.abs(p[0]) * 8 + (p[1] - 0.2) * 20), ss(0.012, 0.003, Math.abs(p[0])) * ss(0.2, 0.235, p[1]) * 2 - 1);
  const chest = clamp(ss(0.25, 0.65, n[2]) * ss(0.23, 0.16, p[1]) * (p[2] > 0.06 ? 1 : 0) + ss(0.05, 0.03, p[1]), 0, 1);
  let belly = ss(-0.25, -0.65, n[1]) * (p[1] < 0.2 ? 1 : 0), sk = 0;
  if (head) {
    belly = Math.max(belly, ss(0.006, -0.004, ell(q, [0, -0.022, 0.04], [0.026, 0.018, 0.022])));
    if (q[1] > 0.028 && Math.abs(q[0]) > 0.014 && Math.abs(q[0]) < 0.04 && n[2] > 0.25) sk = ss(0.25, 0.6, n[2]) * 0.85;
    if (ell(q, [0, -0.0078, 0.0552], [0.0072, 0.0052, 0.0046]) < 0.0012 && n[2] > 0.2) sk = 1;
  }
  if (p[1] < 0.011 && n[1] < -0.6) sk = 1;
  return [clamp((band - 0.1) / 0.7, 0, 1) * ss(-0.65, -0.3, n[1]), chest, belly, sk];
}
// ten coats: colour, colourpoint; white bib and socks, white belly and face, tabby stripes, patches; iris colour
export const COATS = [
  [0xd2742a, 0, 0.6, 0.5, 1, 0, 0xe0a020], // ginger tabby
  [0x8a8d93, 0, 1, 0.7, 1, 0, 0x9cb83a], // silver tabby
  [0x1b191b, 0, 0, 0, 0, 0, 0xd89a1a], // black
  [0x1d1b1d, 0, 1, 1, 0, 0, 0x8fbf3a], // black and white
  [0xece6dc, 0, 1, 1, 0, 1, 0xd8901c], // calico
  [0x7a5a3a, 0, 0.35, 0.3, 1, 0, 0xc9a42a], // brown tabby
  [0xefebe4, 0, 0, 0, 0, 0, 0x5a9ee0], // white
  [0x2a2220, 0, 0, 0, 0, 1, 0xd08a18], // tortoiseshell
  [0xe6dac6, 1, 0, 0, 0, 0, 0x4f8fe8], // seal point
  [0x6c737d, 0, 0, 0, 0, 0, 0x7fc04a], // blue grey
];
const CAT = { packs: [], mat: null, depth: null, eye: null, geo: null };
// the head's place for a pose (as catPose moves it), for the eyes
const _hm = [new Matrix4(), new Matrix4(), new Matrix4()];
function catHeadMatrix(out, W, H) {
  const [a, b, c] = _hm, sit = W[3], lie = W[2];
  out.makeTranslation(0, -(0.14 * sit + 0.112 * lie + W[1] * 0.004 * (1 + Math.cos(2 * W[0]))), 0);
  out.multiply(a.makeTranslation(0, 0.19, -0.11)).multiply(b.makeRotationX(-0.69 * sit)).multiply(c.makeTranslation(0, -0.19, 0.11));
  out.multiply(a.makeTranslation(0, 0.245, 0.15)).multiply(b.makeRotationY(H[0])).multiply(c.makeRotationX(H[1] + 0.62 * sit)).multiply(a.makeTranslation(0, -0.245, -0.15));
  return out;
}
const CAT_EYE_M = [-1, 1].map((s) => new Matrix4().compose(new Vector3(s * 0.0185, 0.2893, 0.2376), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), s * 0.25), new Vector3(0.87, 0.87, 0.87)));
// A cell's cats: one instanced mesh (and one for their eyes) for coats `ks`. set(i, x, z, yaw, W, H) poses cat i
// (W, H: iW and iH above; gone: hidden), done() after the last. Drawn once the sculpt is ready.
export function catPack(ks, par) {
  if (!CAT.mat) {
    CAT.mat = furMaterial({ physical: true, rough: 0.7, sheen: 0x8a8076, rim: 0xffe8d0, rimK: 0.12, skin: true, cat: true, coarse: 150, fine: 420, bump: 0.0015, grain: 0.3 });
    CAT.depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
    CAT.depth.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + CAT_RIG).replace('#include <begin_vertex>', 'vec3 cN = vec3(0.0, 1.0, 0.0); vec3 transformed = catPose(position, cN);'); };
    CAT.depth.customProgramCacheKey = () => 'catD';
    CAT.eye = catEyeMaterial(true); CAT.eye.uDil.value = 0.85;
  }
  const n = ks.length, at = (k) => new InstancedBufferAttribute(new Float32Array(n * 4), 4);
  const iW = at(), iH = at(), iB = at(), iC = at();
  iW.setUsage(DynamicDrawUsage); iH.setUsage(DynamicDrawUsage);
  const mesh = new InstancedMesh(new BufferGeometry(), CAT.mat, n), eyes = new InstancedMesh(new SphereGeometry(0.012, 18, 12).rotateX(P / 2), CAT.eye.m, n * 2);
  mesh.customDepthMaterial = CAT.depth; mesh.castShadow = true; mesh.visible = eyes.visible = false;
  ks.forEach((k, i) => { const o = COATS[k], c = C(o[0]); iB.setXYZW(i, c[0], c[1], c[2], o[1]); iC.setXYZW(i, o[2], o[3], o[4], o[5]); eyes.setColorAt(2 * i, new Color(o[6])); eyes.setColorAt(2 * i + 1, new Color(o[6])); });
  par.add(mesh, eyes);
  const pk = { mesh, eyes, iW, iH, iB, iC, n };
  const _m = new Matrix4(), _h = new Matrix4(), _q = new Quaternion(), _y = new Vector3(0, 1, 0), _p = new Vector3(), _s = new Vector3(1, 1, 1), _z = new Matrix4().makeScale(0, 0, 0);
  pk.set = (i, x, z, yaw, W, H, gone) => {
    if (gone) { mesh.setMatrixAt(i, _z); eyes.setMatrixAt(2 * i, _z); eyes.setMatrixAt(2 * i + 1, _z); return; }
    _m.compose(_p.set(x, 0, z), _q.setFromAxisAngle(_y, yaw), _s);
    mesh.setMatrixAt(i, _m); iW.setXYZW(i, ...W); iH.setXYZW(i, ...H);
    _m.multiply(catHeadMatrix(_h, W, H));
    for (let e = 0; e < 2; e++) eyes.setMatrixAt(2 * i + e, _h.multiplyMatrices(_m, CAT_EYE_M[e]));
  };
  pk.done = () => {
    if (!CAT.geo) return;
    if (!mesh.visible) { const g = mesh.geometry; for (const k of ['position', 'normal', 'color', 'aTint']) g.setAttribute(k, CAT.geo.getAttribute(k)); g.setIndex(CAT.geo.index); g.setAttribute('iW', iW).setAttribute('iH', iH).setAttribute('iB', iB).setAttribute('iC', iC); mesh.visible = eyes.visible = true; }
    mesh.instanceMatrix.needsUpdate = eyes.instanceMatrix.needsUpdate = iW.needsUpdate = iH.needsUpdate = true;
    mesh.computeBoundingSphere(); eyes.computeBoundingSphere();
    mesh.boundingSphere.radius += 0.5;
  };
  CAT.packs.push(pk);
  return pk;
}
export const catReady = () => !!CAT.geo;
// (v46) A wood mouse, sculpted at three times life size on the rats' frame (their leg and tail animation) and drawn
// at about 0.36: a slim body wider behind, a big head with a pointed pink nose, big round cupped ears, big dark eyes,
// small hands, long pink hind feet, a long ringed tail; brown above, cream below (the instance colour shades it).
function mouseF(p) {
  let d = ell(p, [0, 0.09, -0.02], [0.054, 0.058, 0.128]);
  d = smin(d, ell(p, [0, 0.088, -0.075], [0.064, 0.064, 0.09]), 0.05);
  d = smin(d, ell(p, [0, 0.118, 0.122], [0.046, 0.046, 0.062]), 0.045);
  for (const s of [-1, 1]) d = smin(d, ell(p, [s * 0.024, 0.104, 0.148], [0.026, 0.024, 0.032]), 0.025);
  d = smin(d, cap(p, [0, 0.114, 0.15], [0, 0.1, 0.212], 0.028, 0.0095), 0.022);
  d = smin(d, sph(p, [0, 0.1, 0.214], 0.0105), 0.006);
  for (const s of [-1, 1]) {
    d = smax(d, -sph(p, [s * 0.031, 0.134, 0.158], 0.0165), 0.006);
    let l = sub3(p, [s * 0.04, 0.172, 0.1]);
    l = rotY(l, [0, 0, 0], -s * 0.55); l = rotZ(l, [0, 0, 0], -s * 0.3);
    d = smin(d, smax(ell(l, [0, 0, 0], [0.039, 0.041, 0.011]), -ell(l, [0, 0.002, 0.01], [0.032, 0.034, 0.009]), 0.004), 0.012);
    d = smin(d, cap(p, [s * 0.036, 0.062, 0.074], [s * 0.033, 0.012, 0.09], 0.0115, 0.008), 0.016);
    d = smin(d, ell(p, [s * 0.033, 0.007, 0.098], [0.0095, 0.0065, 0.013]), 0.006);
    d = smin(d, ell(p, [s * 0.048, 0.066, -0.084], [0.028, 0.043, 0.044]), 0.03);
    d = smin(d, ell(p, [s * 0.051, 0.008, -0.058], [0.0125, 0.008, 0.038]), 0.012);
  }
  return d;
}
const MOU = { bk: C(0x7a5a3c), sd: C(0xa77d4f), bl: C(0xf1e9dc), pk: C(0xe7a3a6), ea: C(0xc79a96), no: C(0xd77d88) };
function mousePaint(p, n) {
  let c = mixc(MOU.sd, MOU.bk, clamp(ss(0.1, 0.16, p[1]) * 0.8 + n[1] * 0.4 + noise3(p[0] * 60, p[1] * 60, p[2] * 60) * 0.15, 0, 1));
  c = mixc(c, MOU.bl, ss(-0.05, -0.35, n[1] - (0.075 - p[1]) * 4) * (p[2] < 0.19 ? 1 : 0.4));
  if (p[2] > 0.2) c = MOU.no;
  if (p[1] > 0.14 && Math.hypot(Math.abs(p[0]) - 0.04, p[1] - 0.172, p[2] - 0.1) < 0.042) c = mixc(MOU.ea, MOU.pk, ss(0.2, 0.6, n[2]));
  if (p[1] < 0.018) c = MOU.pk;
  return c;
}
const MICE = { g: null, e: null, insts: [] };
function mouseReady(g) {
  taperTube(g, [[0, 0.06, -0.17], [0, 0.035, -0.25], [0.02, 0.014, -0.33], [0, 0.01, -0.41], [-0.026, 0.012, -0.47]], 0.0085, 0.0022, 0xc99a96, 30, 6, true);
  MICE.g = g.build();
  MICE.e = new GB().sphere(0.0155, 0x050404, { x: -0.0305, y: 0.134, z: 0.1555 }, 10, 8).sphere(0.0155, 0x050404, { x: 0.0305, y: 0.134, z: 0.1555 }, 10, 8).build();
  for (const [b, i] of MICE.insts) { b.mesh.geometry = MICE.g; i.mesh.geometry = MICE.e; }
}
// the mice wear finer, softer fur than the rats (they are drawn small)
export const mouseMaterial = () => furMaterial({ anim: 'rat', rough: 0.76, rim: 0xffe2d6, rimK: 0.15, coarse: 140, fine: 420, grain: 0.45, bump: 0.003 }), mouseEyeMaterial = eyeMaterial;
// hand the mice's two instanced meshes (body, eyes) their geometry once it is sculpted
export function mouseMeshes(body, eyes) { if (MICE.g) { body.mesh.geometry = MICE.g; eyes.mesh.geometry = MICE.e; } else MICE.insts.push([body, eyes]); }
// Peer: one of the good rats (v51; a mouse until v50), who walks upright like Purr, the right arm a cyborg's in Purr's
// chrome and cyan, a tool harness and goggles. Built and posed like Purr (prison.js animates the parts; arms[0] is the
// left arm, arms[1] the cyborg's).
const PEER = { fur: C(0x86715f), fur2: C(0x9a836f), cr: C(0xefe6d6), pk: C(0xe9a3ab), nose: C(0xc9707e) };
function peerFur(p, n) { const w = noise3(p[0] * 60, p[1] * 60, p[2] * 60); return mixc(PEER.fur, PEER.fur2, clamp(w * 0.7 + 0.3 * n[1], 0, 1)); }
const PE_EAR = [0.064, 0.152, -0.036];
function peHeadF(p) {
  let d = ell(p, [0, 0.084, -0.016], [0.077, 0.073, 0.086]);
  for (const s of [-1, 1]) d = smin(d, ell(p, [s * 0.041, 0.05, 0.04], [0.046, 0.042, 0.05]), 0.04);
  d = smin(d, ell(p, [0, 0.056, 0.104], [0.041, 0.035, 0.074]), 0.035);
  d = smin(d, cap(p, [0, 0.056, 0.13], [0, 0.046, 0.198], 0.027, 0.0125), 0.022);
  d = smin(d, sph(p, [0, 0.046, 0.203], 0.0145), 0.008);
  for (const s of [-1, 1]) {
    const ec = [s * PE_EAR[0], PE_EAR[1], PE_EAR[2]], q = rotY(rotZ(p, ec, s * 0.5), ec, -s * 0.42);
    d = smin(d, smax(ell(q, ec, [0.043, 0.048, 0.011]), -ell(q, [ec[0], ec[1] - 0.003, ec[2] + 0.009], [0.033, 0.038, 0.009]), 0.005), 0.016);
    d = smax(d, -sph(p, [s * 0.047, 0.094, 0.068], 0.02), 0.009);
  }
  return d;
}
function peHeadPaint(p, n) {
  let c = peerFur(p, n), sk = 0;
  c = mixc(c, PEER.cr, ss(0.035, 0.075, p[2]) * ss(0.085, 0.055, p[1]));
  if (Math.hypot(Math.abs(p[0]) - PE_EAR[0], p[1] - PE_EAR[1], p[2] - PE_EAR[2]) < 0.05 && n[2] > 0) { c = mixc(c, PEER.pk, ss(0.0, 0.4, n[2])); sk = ss(0.0, 0.4, n[2]); }
  if (sph(p, [0, 0.046, 0.203], 0.018) < 0) { c = PEER.nose; sk = 1; }
  return [...c, sk];
}
// (v46) Peer's body: an athlete's, broad in the chest and shoulders over a narrow waist, with pecs, abs, lats,
// traps and deltoids; arms with biceps, triceps and forearms; legs with quads and calves; elbows and knees bend.
// Each part's paint darkens its creases (the sculpt sampled a little way out along the normal), so the muscles read.
function peTorsoF(p) {
  let d = ell(p, [0, 0.148, -0.004], [0.078, 0.072, 0.058]);
  d = smin(d, ell(p, [0, 0.062, 0.004], [0.057, 0.064, 0.05]), 0.05);
  for (const s of [-1, 1]) {
    d = smin(d, ell(rotZ(p, [s * 0.04, 0.168, 0.036], s * 0.25), [s * 0.04, 0.168, 0.036], [0.046, 0.032, 0.026]), 0.018);
    d = smin(d, ell(p, [s * 0.05, 0.14, -0.026], [0.034, 0.056, 0.03]), 0.03);
    d = smin(d, cap(p, [s * 0.058, 0.2, -0.012], [0, 0.232, -0.006], 0.02), 0.03);
    d = smin(d, sph(p, [s * 0.092, 0.19, -0.002], 0.033), 0.028);
    for (let k = 0; k < 3; k++) d = smin(d, ell(p, [s * 0.0155, 0.112 - k * 0.03, 0.046 - k * 0.002], [0.0148, 0.0128, 0.0105]), 0.011);
    d = smin(d, ell(p, [s * 0.046, 0.076, 0.016], [0.02, 0.038, 0.028]), 0.025);
  }
  return smin(d, cap(p, [0, 0.2, 0], [0, 0.258, 0.014], 0.04, 0.034), 0.035);
}
// (v62, owner's list) the four good rats have a body each: a soft torso without Peer's muscles, by the chest's width and depth, the belly's height, how far
// it stands out, its three sizes, where the shoulders are and how thick the neck is: a fat one, a thin one, an ordinary one (the fit one has Peer's, broader)
const softF = (cx, cz, y, z, bx, by, bz, s, n) => (p) => {
  let d = smin(ell(p, [0, 0.15, -0.004], [cx, 0.066, cz]), ell(p, [0, y, z], [bx, by, bz]), 0.045);
  for (const q of [-1, 1]) d = smin(smin(d, sph(p, [q * s, 0.188, -0.002], 0.027), 0.028), cap(p, [q * s * 0.6, 0.2, -0.01], [0, 0.23, -0.004], 0.017), 0.03);
  return smin(d, cap(p, [0, 0.2, 0], [0, 0.256, 0.013], n, n * 0.85), 0.035);
};
const peFatF = softF(0.084, 0.068, 0.074, 0.03, 0.122, 0.096, 0.112, 0.094, 0.056), peThinF = softF(0.047, 0.039, 0.07, 0.003, 0.035, 0.062, 0.032, 0.062, 0.027), peMidF = softF(0.063, 0.05, 0.07, 0.008, 0.06, 0.064, 0.054, 0.08, 0.036);
function peHipsF(p) {
  let d = ell(p, [0, 0.024, -0.008], [0.07, 0.04, 0.056]);
  for (const s of [-1, 1]) d = smin(d, ell(p, [s * 0.031, -0.004, -0.026], [0.03, 0.034, 0.026]), 0.028);
  return d;
}
function peThighF(p) {
  let d = cap(p, [0, 0, 0], [0, -0.096, 0.008], 0.034, 0.025);
  d = smin(d, ell(p, [0.002, -0.046, 0.012], [0.036, 0.055, 0.04]), 0.028);
  d = smin(d, ell(p, [-0.012, -0.066, 0.006], [0.022, 0.034, 0.028]), 0.022);
  return smin(d, sph(p, [0, -0.096, 0.016], 0.024), 0.02);
}
function peShinF(p) {
  let d = cap(p, [0, 0, 0], [0, -0.076, -0.006], 0.025, 0.016);
  d = smin(d, ell(p, [0, -0.026, -0.014], [0.026, 0.034, 0.025]), 0.022);
  d = smin(d, ell(p, [0, -0.086, 0.026], [0.026, 0.0125, 0.056]), 0.016);
  for (let k = -1; k <= 2; k++) d = smin(d, sph(p, [k * 0.011 - 0.005, -0.09, 0.08], 0.0085), 0.008);
  return d;
}
function peUpperF(p) {
  let d = cap(p, [0, 0, 0], [0, -0.096, 0.002], 0.027, 0.02);
  d = smin(d, sph(p, [0, -0.004, 0], 0.035), 0.02);
  d = smin(d, ell(p, [0, -0.052, 0.012], [0.025, 0.036, 0.024]), 0.016);
  return smin(d, ell(p, [0, -0.046, -0.012], [0.026, 0.04, 0.023]), 0.016);
}
function peForeF(p) {
  let d = cap(p, [0, 0, 0], [0, -0.082, 0.008], 0.022, 0.0145);
  d = smin(d, ell(p, [0, -0.024, 0.006], [0.025, 0.032, 0.023]), 0.018);
  d = smin(d, ell(p, [0, -0.1, 0.01], [0.017, 0.02, 0.0115]), 0.012);
  for (let k = 0; k < 4; k++) { const x = (k - 1.5) * 0.0082; d = smin(d, cap(p, [x, -0.112, 0.012], [x * 1.1, -0.136, 0.022], 0.0048, 0.0036), 0.004); }
  return smin(d, cap(p, [-0.014, -0.096, 0.014], [-0.02, -0.112, 0.03], 0.0055, 0.004), 0.005);
}
// fur, cream down the front of the torso, pink hands and feet below y0; creases darkened
const peAO = (f, p, n) => 0.62 + 0.38 * clamp(f([p[0] + n[0] * 0.009, p[1] + n[1] * 0.009, p[2] + n[2] * 0.009]) / 0.009, 0, 1);
const pePaint = (f, y0 = -9, w) => (p, n) => {
  let c = p[1] < y0 ? PEER.pk : peerFur(p, n);
  if (w) c = mixc(c, PEER.cr, ss(0.3, 0.6, n[2]) * ss(0.012, -0.004, Math.abs(p[0]) - w - 0.022 * ss(0.05, 0.16, p[1])) * ss(0.012, 0.03, p[1]) * ss(0.27, 0.24, p[1]));
  const k = peAO(f, p, n);
  return [c[0] * k, c[1] * k, c[2] * k, p[1] < y0 ? 1 : 0];
};
// (v46) Peer's cyborg arm: an armoured shoulder over a ball joint, an upper arm of plates, seams and pistons, a hinge
// drum at the elbow, a forearm with a vented top plate and pistons, a turning wrist ring, and a hand of three
// two-jointed fingers and a thumb, in chrome and gunmetal with cyan lights. o: the outward side (-1, his right).
export function cyberArm2(up, fore, add, glowM, o) {
  const C1 = 0xc9d0d8, C2 = 0x2c323a, C3 = 0x14181d, CU = 0x8e97a2, W = 0xffffff, M = { m: T.metal };
  const u = new GB().sphere(0.03, C3, M, 14, 10)
    .sphere(0.043, C1, { x: o * 0.004, y: 0.006, sy: 0.82, m: T.metal }, 18, 12)
    .torus(0.04, 0.0038, C2, { x: o * 0.004, y: -0.008, rx: P / 2, m: T.metal }, 6, 22)
    .cyl(0.03, 0.026, 0.016, C2, { x: o * 0.002, y: -0.022, m: T.metal }, 16).cyl(0.031, 0.031, 0.003, C3, { x: o * 0.002, y: -0.015, m: T.metal }, 16)
    .rbox(0.012, 0.03, 0.05, 0.004, C2, { x: o * 0.041, y: 0.002, m: T.metal })
    .cyl(0.0165, 0.015, 0.075, C3, { y: -0.055, m: T.metal }, 12)
    .rbox(0.03, 0.058, 0.012, 0.004, C1, { y: -0.055, z: 0.014, m: T.metal })
    .rbox(0.011, 0.06, 0.03, 0.004, CU, { x: o * 0.017, y: -0.055, m: T.metal })
    .rbox(0.0305, 0.0025, 0.0125, 0.001, C3, { y: -0.046, z: 0.0143, m: T.metal })
    .rbox(0.0305, 0.0025, 0.0125, 0.001, C3, { y: -0.066, z: 0.0143, m: T.metal })
    .cyl(0.0175, 0.0175, 0.04, C3, { y: -0.098, rz: P / 2, m: T.metal }, 14)
    .cyl(0.019, 0.019, 0.007, C1, { x: 0.022, y: -0.098, rz: P / 2, m: T.metal }, 14)
    .cyl(0.019, 0.019, 0.007, C1, { x: -0.022, y: -0.098, rz: P / 2, m: T.metal }, 14);
  for (const [x, y] of [[-o * 0.009, -0.04], [o * 0.006, -0.072]]) u.cyl(0.0032, 0.0032, 0.062, C1, { x, y: -0.055, z: -0.016, m: T.metal }, 8).cyl(0.0058, 0.0058, 0.026, C2, { x, y, z: -0.016, m: T.metal }, 8);
  const st = (me) => me.scale.set(1.3, 1, 1.3);
  st(add(up, u.build(), lit));
  st(add(up, new GB().rbox(0.004, 0.003, 0.03, 0.001, W, { x: o * 0.03, y: 0.022, rz: o * 0.6 }).rbox(0.004, 0.003, 0.022, 0.001, W, { x: o * 0.036, y: 0.012, rz: o * 0.9 })
    .rbox(0.0035, 0.044, 0.004, 0.001, W, { x: o * 0.0235, y: -0.055 }).torus(0.011, 0.0028, W, { x: o * 0.026, y: -0.098, ry: P / 2 }, 6, 16).build(), glowM, false));
  const f = new GB().cyl(0.0205, 0.0165, 0.074, C1, { y: -0.045, sz: 0.88, m: T.metal }, 16)
    .rbox(0.026, 0.05, 0.01, 0.0035, C2, { y: -0.044, z: 0.016, m: T.metal })
    .rbox(0.01, 0.046, 0.028, 0.003, C2, { x: o * 0.017, y: -0.046, m: T.metal })
    .cyl(0.003, 0.003, 0.06, C1, { x: -o * 0.016, y: -0.045, z: 0.004, m: T.metal }, 8).cyl(0.0052, 0.0052, 0.022, C2, { x: -o * 0.016, y: -0.03, z: 0.004, m: T.metal }, 8)
    .torus(0.0165, 0.004, C1, { y: -0.086, rx: P / 2, m: T.metal }, 6, 18).cyl(0.013, 0.013, 0.012, C3, { y: -0.088, m: T.metal }, 12)
    .rbox(0.03, 0.026, 0.017, 0.005, C2, { y: -0.106, z: 0.003, m: T.metal }).rbox(0.031, 0.008, 0.012, 0.003, C1, { y: -0.1, z: 0.012, m: T.metal })
    .sphere(0.0045, C3, { x: -o * 0.017, y: -0.104, z: 0.012, m: T.metal }, 8, 6)
    .rbox(0.007, 0.014, 0.007, 0.0022, C1, { x: -o * 0.02, y: -0.112, z: 0.02, rz: o * 0.4, rx: -0.6, m: T.metal });
  for (let k = 0; k < 3; k++) f.rbox(0.018, 0.0024, 0.003, 0.0008, C3, { y: -0.026 - k * 0.0075, z: 0.0215, m: T.metal });
  for (let k = -1; k <= 1; k++) {
    const x = k * 0.0095;
    f.sphere(0.0045, C3, { x, y: -0.12, z: 0.006, m: T.metal }, 8, 6).rbox(0.0075, 0.015, 0.0075, 0.0025, C1, { x, y: -0.128, z: 0.008, rx: -0.25, m: T.metal })
      .sphere(0.0038, C3, { x, y: -0.136, z: 0.011, m: T.metal }, 8, 6).rbox(0.0068, 0.012, 0.0068, 0.0022, C1, { x, y: -0.143, z: 0.015, rx: -0.5, m: T.metal });
  }
  st(add(fore, f.build(), lit));
  st(add(fore, new GB().rbox(0.012, 0.03, 0.0025, 0.001, W, { y: -0.052, z: 0.0215 }).torus(0.0142, 0.0016, W, { y: -0.086, rx: P / 2 }, 6, 18).sphere(0.0035, W, { y: -0.108, z: -0.0062 }, 8, 6).build(), glowM, false));
}
const PEER_PARTS = ['peH', 'peT', 'peP', 'peL', 'peS', 'peU', 'peF', 'peTa', 'peTb', 'peTc'];
// (v62) a thin body, a fat one, a fit one, an ordinary one: the torso, its width and depth, where the arms are and how far they hang out, how thick they are,
// the hips, how far apart the legs are and how thick, and the head's width, height and length
const FOLK = [['peTb', 1, 1, 0.073, 0.02, 0.72, 0.72, 0.04, 0.72, 0.84, 1.02, 1.05], ['peTa', 1, 1, 0.112, 0.46, 1.4, 1.55, 0.074, 1.42, 1.2, 0.98, 0.95], ['peT', 1.17, 1.12, 0.117, 0.13, 1.36, 1.12, 0.061, 1.2, 0.95, 0.95, 0.93], ['peTc', 1, 1, 0.09, 0.04, 0.94, 0.98, 0.053, 0.97, 1, 1, 1]];
export const peerReady = () => PEER_PARTS.every((k) => SCULPT.has(k));
// (v51) o: one of the good rats who share his cell: o.coat colours his fur (bare skin stays pink); both arms are their
// own, and there is no harness or goggles; o.i: which body (v62)
export function makePeer(o) {
  const [tk, tx, tz, ax, wide, ak, hk, lx, lk, ...hd] = o ? FOLK[o.i] : ['peT', 1, 1, 0.1, 0, 1, 1, 0.055, 1, 1, 1, 1], thick = (me, k) => me.scale.set(k, 1, k);
  const root = new Group(), rig = new Group(); rig.position.y = 0.19; root.add(rig);
  const fur = furMaterial({ physical: true, rough: 0.72, sheen: 0xd8c6b4, rim: 0xffe6dc, rimK: 0.12, coarse: 110, fine: 380, bump: 0.004, grain: 0.5, ...(o ? { skin: true, coat: o.coat } : {}) });
  const glowM = glowMat({ color: hdr(PAL.cyan, 2.6) });
  const add = (par, geo, m = fur, shadow = true) => { const me = new Mesh(geo, m); me.castShadow = shadow; par.add(me); return me; };
  const grp = (par, x, y, z) => { const g = new Group(); g.position.set(x, y, z); par.add(g); return g; };
  const hips = grp(rig, 0, 0, 0); thick(royalMesh('peP', hips, fur), hk);
  // legs: thigh from the hip, shin and foot from the knee
  const legs = [-1, 1].map((s) => { const thigh = grp(hips, s * lx, 0, 0); thick(royalMesh('peL', thigh, fur), lk); const shin = grp(thigh, 0, -0.096, 0.01); thick(royalMesh('peS', shin, fur), 0.4 + 0.6 * lk); return { thigh, shin }; });
  const torso = grp(hips, 0, 0.04, 0); royalMesh(tk, torso, fur).scale.set(tx, 1, tz);
  // (v55) a technician's rig: webbing crossed on his chest and back, a lit mesh node where it meets, a belt of modules
  const gg = new GB(), gl = new GB(), K = 0x23262c, wb = (g, f, q, w, th, c = K, m = T.plain) => g.add(bandOn(f, q, w, th).geo, c, { m });
  if (!o) {
    const h = new GB(), l = new GB();
    for (const s of [-1, 1]) {
      wb(h, peTorsoF, [[s * 0.06, 0.035, 0.05], [0, 0.13, 0.09], [-s * 0.05, 0.21, 0.065], [-s * 0.06, 0.25, 0], [-s * 0.05, 0.2, -0.065], [0, 0.125, -0.085], [s * 0.06, 0.035, -0.05]], 0.02, 0.007);
      const q = onSurface(peTorsoF, [0, 0.128, s * 0.09], 0.008); h.cyl(0.02, 0.024, 0.014, 0x111317, { x: q[0], y: q[1], z: q[2], rx: s * P / 2, m: T.gloss }, 6); l.torus(0.0135, 0.0024, 0xffffff, { x: q[0], y: q[1], z: q[2] + s * 0.007 }, 5, 6);
    }
    wb(h, peTorsoF, Array.from({ length: 15 }, (_, i) => [Math.sin(i * P / 7) * 0.1, 0.03, Math.cos(i * P / 7) * 0.1]), 0.026, 0.01, 0x111317, T.gloss);
    for (const a of [0.45, 0.95, 1.45, 2.3, 2.75]) for (const s of [-1, 1]) { const q = onSurface(peTorsoF, [s * Math.sin(a) * 0.1, 0.03, Math.cos(a) * 0.1], 0.016), c = { ry: s * a }; h.rbox(0.022, 0.034, 0.018, 0.004, 0x3d424b, { x: q[0], y: q[1], z: q[2], ...c, m: T.gloss }); if (a < 1) l.rbox(0.011, 0.004, 0.0195, 0.001, 0xffffff, { x: q[0], y: q[1] + 0.007, z: q[2], ...c }); }
    add(torso, h.build(), lit); add(torso, l.build(), glowM, false);
  }
  // arms: upper arm from the shoulder, forearm and hand from the elbow; [0] his own (left), [1] the cyborg's
  const arms = [1, -1].map((s) => { const up = grp(torso, s * ax, 0.182, -0.002); return { up, fore: grp(up, 0, -0.098, 0.002) }; });
  thick(royalMesh('peU', arms[0].up, fur), ak); thick(royalMesh('peF', arms[0].fore, fur), 0.3 + 0.7 * ak);
  if (o) { for (const q of [arms[1].up, arms[1].fore]) { const g = grp(q, 0, 0, 0), up = q === arms[1].up; g.scale.x = -1; thick(royalMesh(up ? 'peU' : 'peF', g, fur), up ? ak : 0.3 + 0.7 * ak); } } // the other arm, mirrored
  else cyberArm2(arms[1].up, arms[1].fore, add, glowM, -1);
  const head = new Group(); head.position.set(0, 0.24, 0.012); head.scale.set(...hd); torso.add(head); royalMesh('peH', head, fur);
  const eg = new GB(), hl = new GB();
  for (const s of [-1, 1]) { eg.sphere(0.019, 0x0a0707, { x: s * 0.047, y: 0.094, z: 0.071 }, 18, 14); hl.sphere(0.0036, 0xffffff, { x: s * 0.047 - 0.006, y: 0.102, z: 0.088 }, 8, 6); }
  add(head, eg.build(), eyeMaterial(), false);
  add(head, hl.build(), glowMat({ color: hdr(0xffffff, 1.2), vertexColors: false }), false);
  // a visor of dark glass pushed up on the brow, a line of light across it; its strap runs back under the ears
  if (!o) {
    const q = [[-0.066, 0.14, 0.045], [-0.04, 0.163, 0.08], [0, 0.168, 0.092], [0.04, 0.163, 0.08], [0.066, 0.14, 0.045]];
    wb(gg, peHeadF, q, 0.036, 0.013, 0x10181f, T.gloss); wb(gl, peHeadF, q, 0.0035, 0.0165, 0xffffff);
    for (const s of [-1, 1]) wb(gg, peHeadF, [[0.06, 0.145, 0.045], [0.074, 0.122, 0.024], [0.084, 0.098, -0.014], [0.074, 0.09, -0.06], [0.04, 0.094, -0.094], [0, 0.096, -0.1]].map(([x, y, z]) => [s * x, y, z]), 0.014, 0.005);
    add(head, gl.build(), glowM, false);
  }
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) taperTube(gg, [[s * 0.016, 0.05 - k * 0.006, 0.186], [s * 0.07, 0.052 - k * 0.01, 0.196], [s * 0.125, 0.05 - k * 0.018, 0.176]], 0.0014, 0.0005, 0xf3efe8, 6, 4);
  add(head, gg.build(), lit, false);
  // a rat's long, thick tail trailing on the floor, swung from its root
  const tail = new Group(); tail.position.set(0, -0.01, -0.058); hips.add(tail);
  add(tail, taperTube(new GB(), [[0, 0, 0], [0, -0.06, -0.055], [0, -0.13, -0.15], [0.03, -0.165, -0.29], [0, -0.168, -0.45], [-0.05, -0.15, -0.6]], 0.016, 0.0045, 0xd99aa1, 30, 8, true).build());
  return { root, rig, hips, legs, torso, arms, head, tail, wide };
}

// ------------------------------------------------------------------ SCULPTED IN THE BACKGROUND
// The residents, the royal family (royalty.js) and the prisoners are meshed after loading, a slice at a time between
// frames (royalJobs); until a sculpt is ready its mesh is empty.
// (the residents' sculpts go first: people are about from the start; they hand the mesh to people.js)
const RS = { ...PEOPLE_JOBS,
  cat: [catF, [-0.085, -0.005, -0.46], [0.085, 0.4, 0.28], 0.0042, catPaint, (g) => { g.hasTint = true; CAT.geo = g.build(); }],
  mouse: [mouseF, [-0.1, -0.005, -0.2], [0.1, 0.23, 0.24], 0.0058, mousePaint, mouseReady],
  peH: [peHeadF, [-0.15, -0.05, -0.13], [0.15, 0.23, 0.235], 0.0045, peHeadPaint], peT: [peTorsoF, [-0.135, -0.03, -0.09], [0.135, 0.29, 0.09], 0.0042, pePaint(peTorsoF, -9, 0.03)],
  peTa: [peFatF, [-0.15, -0.045, -0.1], [0.15, 0.31, 0.16], 0.005, pePaint(peFatF, -9, 0.055)], peTb: [peThinF, [-0.1, -0.03, -0.06], [0.1, 0.29, 0.06], 0.0042, pePaint(peThinF, -9, 0.014)], peTc: [peMidF, [-0.12, -0.03, -0.075], [0.12, 0.3, 0.08], 0.0042, pePaint(peMidF, -9, 0.028)],
  peP: [peHipsF, [-0.1, -0.07, -0.08], [0.1, 0.08, 0.07], 0.0048, pePaint(peHipsF)], peL: [peThighF, [-0.05, -0.13, -0.05], [0.05, 0.045, 0.065], 0.0044, pePaint(peThighF)],
  peS: [peShinF, [-0.04, -0.106, -0.045], [0.04, 0.03, 0.095], 0.0042, pePaint(peShinF, -0.073)], peU: [peUpperF, [-0.045, -0.125, -0.045], [0.045, 0.045, 0.045], 0.0042, pePaint(peUpperF)],
  peF: [peForeF, [-0.035, -0.15, -0.03], [0.035, 0.03, 0.04], 0.0035, pePaint(peForeF, -0.087)] };
const RJ = [], EMPTY = new BufferGeometry();
const rjob = (key) => { if (SCULPT.has(key)) return null; let j = RJ.find((q) => q.key === key); if (!j) RJ.push((j = { key, meshes: [] })); return j; };
export function queueRoyals() { for (const k in RS) rjob(k); }
// (v52) one of the royal family's bodies (royalty.js): it waits behind the residents, before the prisoners
export function folkJob(key, make, done) { const i = RJ.findIndex((q) => PRISONER.test(q.key)); RJ.splice(i < 0 ? RJ.length : i, 0, { key, make, done }); }
// run sculpting for up to `ms` milliseconds; true once the queue is empty (`key`: only that one, for a Royal that is needed now)
export function royalJobs(ms, key) {
  const t0 = performance.now();
  for (;;) {
    const j = key ? RJ.find((q) => q.key === key) : RJ[0];
    if (!j) return true;
    if (!j.it) j.it = j.make ? j.make() : sculptSteps(...RS[j.key]);
    let r;
    do r = j.it.next(); while (!r.done && performance.now() - t0 < ms);
    if (!r.done) return false;
    RJ.splice(RJ.indexOf(j), 1);
    if (j.done) { j.done(r.value); continue; }
    if (RS[j.key][5]) { RS[j.key][5](r.value); continue; }
    const g = r.value; g.hasTint = true;
    const geo = g.build();
    SCULPT.set(j.key, geo);
    for (const m of j.meshes) m.geometry = geo;
  }
}
// (v46) the prisoners' sculpts go to the front of the queue once Purr is down in the sewers
const PRISONER = /^(cat|mouse|pe)/;
export function prisonersFirst() { const q = RJ.filter((j) => PRISONER.test(j.key)); for (const j of q) RJ.splice(RJ.indexOf(j), 1); RJ.unshift(...q); }
export const royalsReady = () => !RJ.length;
// shadow = false for parts the light (from above) never sees past the cape, armour or body: saves shadow-pass triangles
function royalMesh(key, par, mat, shadow = true) { const me = new Mesh(SCULPT.get(key) || EMPTY, mat); me.castShadow = shadow; par.add(me); const j = rjob(key); if (j) j.meshes.push(me); return me; }

// claws: curved, dark horn, from each tip along dir
export function claws(g, tips, dir, len, r, col = 0x2a2420) {
  const v0 = g.vc;
  for (const p of tips) taperTube(g, [[p[0], p[1], p[2]], [p[0] + dir[0] * len * 0.55, p[1] + dir[1] * len * 0.55 + len * 0.06, p[2] + dir[2] * len * 0.55], [p[0] + dir[0] * len, p[1] + dir[1] * len - len * 0.3, p[2] + dir[2] * len]], r, r * 0.12, col, 6, 6);
  for (let v = v0; v < g.vc; v++) g.mat[v] = T.gloss;
  g.hasMat = true;
  return g;
}
