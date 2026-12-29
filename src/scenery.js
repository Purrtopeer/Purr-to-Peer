// Static surface scenery for Cheddarford: chunked merged geometry (so off-screen blocks are culled),
// streets and sidewalks, picket fences, street furniture, card-based fir and broadleaf trees,
// bushes and flower beds, an instanced wind-blown grass field, plus the ground AO / lawn mask map.
import { Mesh, Group, BufferGeometry, Float32BufferAttribute, InstancedBufferGeometry, InstancedBufferAttribute, MeshStandardMaterial, MeshPhysicalMaterial, DoubleSide, Vector2, Shape, ExtrudeGeometry, CanvasTexture, SRGBColorSpace, InstancedMesh, Object3D, Color, PlaneGeometry } from 'three';
import { GB } from './geo.js';
import { worldMat, addHole, T, U, firBranchTexture, leafTexture, makeGroundMap, cloudVert, SNOW_UP, glowMat, fxMat, radialTexture } from './gfx.js';
import { SURF, UPPER_Z, LOWER_Z, AVE_HALF, WEST_X, EAST_X, CROSS_HALF, CUL, OUT } from './config.js';
import { ROADS, pavedRects, isRoad } from './world.js';
import { mulberry32, hyp, hyp3 } from './util.js';
import { houseMesh } from './houses.js';
import { taperTube } from './creatures.js';
import { fireflies, windowSpill, drainSteam, lampCones, moths, blowingLeaves } from './ambient.js';

const P = Math.PI;
const CH = 24;
let rnd = mulberry32(777);

// ------------------------------------------------------------------ card (foliage) geometry builder
class Cards {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.idx = []; this.vc = 0; }
  // quad: centre-bottom `b`, length axis A (texture +v), half-width vector Wv; normals bent out from `o`
  card(b, A, Wv, col, o, up = 0.45) {
    const pts = [[b[0] - Wv[0], b[1] - Wv[1], b[2] - Wv[2]], [b[0] + Wv[0], b[1] + Wv[1], b[2] + Wv[2]],
      [b[0] + A[0] + Wv[0], b[1] + A[1] + Wv[1], b[2] + A[2] + Wv[2]], [b[0] + A[0] - Wv[0], b[1] + A[1] - Wv[1], b[2] + A[2] - Wv[2]]];
    const uvs = [0, 0, 1, 0, 1, 1, 0, 1];
    for (let i = 0; i < 4; i++) {
      const q = pts[i];
      let nx = q[0] - o[0], ny = q[1] - o[1], nz = q[2] - o[2];
      const l = hyp3(nx, ny, nz) || 1; nx = nx / l * (1 - up); ny = ny / l * (1 - up) + up; nz = nz / l * (1 - up);
      const l2 = hyp3(nx, ny, nz) || 1;
      this.p.push(q[0], q[1], q[2]); this.n.push(nx / l2, ny / l2, nz / l2); this.uv.push(uvs[i * 2], uvs[i * 2 + 1]);
      this.c.push(col[0], col[1], col[2]);
    }
    const v = this.vc; this.idx.push(v, v + 1, v + 2, v, v + 2, v + 3); this.vc += 4;
  }
  // (v74) a spray of twigs: a card folded along its middle. b: its foot, A: along it, W: to its sides, dy: how far the sides hang, colours at its foot and
  // its tip, o: the way out of the crown (for the light)
  spray(b, A, W, dy, c0, c1, o) {
    for (const f of [0, 1]) for (const s of [0, -1, 1]) {
      this.p.push(b[0] + A[0] * f + W[0] * s, b[1] + A[1] * f - dy * s * s, b[2] + A[2] * f + W[2] * s);
      this.n.push(...norm([o[0] + W[0] * s, o[1], o[2] + W[2] * s])); this.uv.push(0.5 + s / 2, f); this.c.push(...(f ? c1 : c0));
    }
    for (const i of [0, 2, 5, 0, 5, 3, 0, 4, 1, 0, 3, 4]) this.idx.push(this.vc + i);
    this.vc += 6;
  }
  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new Float32BufferAttribute(this.c, 3));
    g.setIndex(this.idx); g.computeBoundingSphere();
    return g;
  }
}
const norm = (v) => { const l = hyp3(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scale = (v, k) => [v[0] * k, v[1] * k, v[2] * k];
const lin = (k, tint = [1, 1, 1]) => [Math.pow(k * tint[0], 2.2), Math.pow(k * tint[1], 2.2), Math.pow(k * tint[2], 2.2)];

// chunked merging
class Chunks {
  constructor() { this.map = new Map(); }
  get(kind, x, z) {
    const k = `${kind}|${Math.floor(x / CH)}|${Math.floor(z / CH)}`;
    let g = this.map.get(k);
    if (!g) { g = kind === 'fir' || kind === 'leaf' || kind === 'flower' || kind === 'xfir' || kind === 'maple' ? new Cards() : new GB(); this.map.set(k, g); }
    return g;
  }
  build(parent, mats, flags) {
    for (const [k, g] of this.map) {
      const kind = k.split('|')[0];
      if (!g.vc) continue;
      const m = new Mesh(g.build(), mats[kind]);
      const f = flags[kind] || {};
      m.castShadow = !!f.cast; m.receiveShadow = f.receive !== false;
      parent.add(m);
    }
  }
}
// iterate a rectangle split along chunk boundaries
function forRect(x0, z0, x1, z1, fn) {
  for (let cx = Math.floor(x0 / CH) * CH; cx < x1; cx += CH) for (let cz = Math.floor(z0 / CH) * CH; cz < z1; cz += CH) {
    const a = Math.max(x0, cx), b = Math.min(x1, cx + CH), c = Math.max(z0, cz), d = Math.min(z1, cz + CH);
    if (b - a > 1e-3 && d - c > 1e-3) fn(a, c, b, d);
  }
}

// ------------------------------------------------------------------ materials
// trees open the same see-through hole as the houses (gfx.js)
const addDither = (sh) => addHole(sh, '0.0');
function foliageMat(map, o = {}) {
  const m = new MeshStandardMaterial({ map, alphaTest: 0.42, alphaToCoverage: true, side: DoubleSide, vertexColors: true, roughness: 0.8, metalness: 0, envMapIntensity: 0.7 });
  const wind = { value: o.wind ?? 1 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time; sh.uniforms.uWind = wind; sh.uniforms.uSunDir = U.sun;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec4 wp0 = modelMatrix * vec4(position, 1.0); float hg = max(wp0.y - 0.8, 0.0);
          float sw = sin(uTime * 1.3 + wp0.x * 0.21 + wp0.z * 0.17) * 0.6 + sin(uTime * 2.9 + wp0.x * 0.9 + wp0.y) * 0.22;
          transformed.x += sw * hg * 0.013 * uWind; transformed.z += cos(uTime * 1.1 + wp0.z * 0.23) * hg * 0.01 * uWind; }`);
    if (o.dither !== false) addDither(sh);
    cloudVert(sh, '(modelMatrix * vec4(transformed, 1.0)).xyz');
    // soft translucency: light passing through leaves toward the camera
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunDir;')
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * 0.22 * max(0.0, dot(normalize(vViewPosition), normalize(mat3(viewMatrix) * uSunDir)));\n#include <opaque_fragment>');
    if (__XMAS__) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + SNOW_UP(o.snow || '0.13', o.lo || '0.75'));
  };
  m.customProgramCacheKey = () => `fol2${o.dither === false ? 'n' : 'd'}${o.snow || ''}`;
  return m;
}
function flowerTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = mulberry32(31);
  for (let i = 0; i < 60; i++) { g.strokeStyle = `rgb(${40 + r() * 30},${100 + r() * 50},${30 + r() * 20})`; g.lineWidth = 3; const x = r() * S; g.beginPath(); g.moveTo(x, S); g.quadraticCurveTo(x + (r() - 0.5) * 30, S * 0.6, x + (r() - 0.5) * 40, S * (0.25 + r() * 0.4)); g.stroke(); }
  const cols = ['#ff5a7a', '#ffd23f', '#f8f6ff', '#b07cff', '#ff8a3a', '#ff4e4e'];
  for (let i = 0; i < 26; i++) {
    const x = 20 + r() * (S - 40), y = 20 + r() * S * 0.55, rr = 9 + r() * 8, col = cols[(r() * cols.length) | 0];
    for (let k = 0; k < 5; k++) { const a = (k / 5) * P * 2 + r(); g.fillStyle = col; g.beginPath(); g.ellipse(x + Math.cos(a) * rr * 0.6, y + Math.sin(a) * rr * 0.6, rr * 0.55, rr * 0.32, a, 0, P * 2); g.fill(); }
    g.fillStyle = '#ffe066'; g.beginPath(); g.arc(x, y, rr * 0.28, 0, P * 2); g.fill();
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

// ------------------------------------------------------------------ vegetation
function firTree(cards, trunk, x, z, h, tint = 0) {
  const k = h / 10.5;
  trunk.cyl(0.07 * k, 0.3 * k, h * 0.96, 0xffffff, { x, y: h * 0.48, z, m: T.bark }, 10);
  trunk.cyl(0.32 * k, 0.42 * k, 0.4 * k, 0xffffff, { x, y: 0.2 * k, z, m: T.bark }, 10);
  const tiers = 13;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), y = h * (0.15 + 0.82 * t);
    const R = 3.3 * k * Math.pow(1 - t, 0.9) + 0.3 * k;
    const n = Math.round(6 + 10 * (1 - t));
    for (let j = 0; j < n; j++) {
      const a = (j / n) * P * 2 + i * 0.77 + rnd() * 0.5;
      const droop = 0.12 + 0.32 * (1 - t) + rnd() * 0.18;
      const dir = norm([Math.cos(a), -droop, Math.sin(a)]);
      const len = R * (1.05 + rnd() * 0.25), wid = len * 0.58;
      const roll = (rnd() - 0.5) * 0.9;
      const side = [-Math.sin(a), roll * 0.6, Math.cos(a)];
      const shade = (0.62 + 0.38 * t) * (0.85 + rnd() * 0.25) * (tint ? 0.9 : 1);
      cards.card([x + dir[0] * 0.08 * k, y, z + dir[2] * 0.08 * k], scale(dir, len), scale(norm(side), wid / 2), lin(shade, tint ? [0.92, 1, 0.95] : [1, 1, 1]), [x, y - 1.4 * k, z]);
    }
  }
  for (let j = 0; j < 3; j++) {
    const a = (j / 3) * P;
    cards.card([x, h * 0.9, z], [0, h * 0.14, 0], [Math.cos(a) * 0.35 * k, 0, Math.sin(a) * 0.35 * k], lin(1), [x, h * 0.85, z]);
  }
}
// Christmas edition: every tree a full fir or blue spruce (v29). (v74, the owner: trunks that taper to the top, and better crowns: fine, uneven, wide above the middle
// too) The trunk runs out in a point. Boughs in whorls, closer to the top, at uneven heights; they rise up there and hang below, and their tips lie round a crown
// that is a little fuller than a cone. tiers: 26 for the Christmas tree, 14 in town, 8 out of town (those without side sprays); sp: 1 a spruce, 0 a fir; b: how wide
// the crown is at its foot, for a tree of 10.5 m.
const XFIR = [0.74, 1, 0.76], XSPRUCE = [0.95, 0.98, 1.45];
const skip = (r, n) => { while (n--) r(); };
const trunkOf = (g, x, z, h) => g.cyl(0.001 * h, 0.024 * h, h * 0.98, 0xb0a89e, { x, y: h * 0.49, z, m: T.bark }, 8);
function conifer(c, x, z, h, tiers, sp, b = 3.6 + 0.3 * sp, lim = 99) {
  const tint = sp ? XSPRUCE : XFIR, r = mulberry32(x * 97 + z * 7 + h * 99), k = h / 10.5, Y = (u) => h * (0.12 + 0.82 * u), Rt = (u) => b * k * (Math.pow(1 - u, 0.72) + 0.03), far = tiers < 9;
  for (let i = 0; i < tiers; i++) for (let v0 = Math.pow(1 - i / (tiers - 0.6), 1.15), n = Math.round(8 + 6 * v0), j = 0; j < n; j++) {
    // v: 1 the lowest bough, 0 the top one. rise, sag: its curve. R: its length. L: its sprays'
    const v = v0 * 0.97 + (r() - 0.4) * 0.05, a = (j / n) * P * 2 + i * 2.4 + r() * 0.4, ca = Math.cos(a), sa = Math.sin(a), rise = 0.42 * (1 - v), sag = 0.08 + 0.3 * v, y = h * (0.95 - 0.78 * v), R = Math.min(lim, Rt(Math.min(1, (y + Rt(y / h) * (rise - sag)) / h)) * (0.82 + r() * 0.32) * (lim < 9 && v0 > 0.82 ? 1.3 : 1)), L = far ? R * 0.7 + 0.2 * k : Math.min(R * 0.5 + 0.12 * k, 1.45);
    // from its tip inward: a spray along the bough, then pairs to its sides; and twigs hanging from the bough itself (9), dark, that close the gaps
    for (let p = R - L * 0.95, m = [0, 9]; p > -L * 0.4; p -= L * 0.62, m = far ? [] : [-0.75, 0.75, 9]) for (const w of m) {
      const dn = w > 8, s = Math.max(p / R, 0.05), q = a + (dn ? 0 : w + (r() - 0.5) * 0.3), l = L * (0.9 + r() * 0.2), wd = l * (dn ? 0.14 : 0.37), sh = (f) => lin((0.36 + 0.64 * f) * (0.8 + r() * 0.3), tint);
      c.spray([x + ca * R * s, y + R * (rise - sag * s) * s, z + sa * R * s], [Math.cos(q) * l, (rise - 2 * sag * (s + 0.2) + 0.16) * l, Math.sin(q) * l], [-Math.sin(q) * wd, 0, Math.cos(q) * wd], l * (dn ? 0.5 : 0.21), sh(dn ? 0.1 : s * 0.7), sh(dn ? 0.4 : Math.min(1, s + 0.45)), [ca * 0.6, dn ? -0.4 : 0.9, sa * 0.6]);
    }
  }
  for (const a of [0, 1.57]) c.card([x, h * 0.88, z], [0, h * 0.12, 0], [Math.cos(a) * 0.24 * k, 0, Math.sin(a) * 0.24 * k], lin(0.85, tint), [x, h * 0.8, z]);
  return [Y, (u) => Math.min(lim, Rt(Y(u) / h) * 0.95)];
}
function leafCluster(cards, c, r, n, tint, shade = 1) {
  for (let i = 0; i < n; i++) {
    const u = rnd() * 2 - 1, th = rnd() * P * 2, s = Math.sqrt(1 - u * u);
    const d = [s * Math.cos(th), u * 0.85 + 0.12, s * Math.sin(th)];
    const nd = norm(d), p = [c[0] + nd[0] * r * 0.55, c[1] + nd[1] * r * 0.55, c[2] + nd[2] * r * 0.55];
    const t1 = norm(cross(nd, Math.abs(nd[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), t2 = cross(nd, t1);
    const sz = r * (0.75 + rnd() * 0.35), rot = rnd() * P * 2, cr = Math.cos(rot), sr = Math.sin(rot);
    const A = scale([t1[0] * cr + t2[0] * sr, t1[1] * cr + t2[1] * sr, t1[2] * cr + t2[2] * sr], sz * 1.6);
    const Wv = scale([-t1[0] * sr + t2[0] * cr, -t1[1] * sr + t2[1] * cr, -t1[2] * sr + t2[2] * cr], sz * 0.8);
    const b = [p[0] - A[0] / 2, p[1] - A[1] / 2, p[2] - A[2] / 2];
    const lit = (0.7 + 0.3 * Math.max(0, nd[1])) * (0.85 + rnd() * 0.25) * shade;
    cards.card(b, A, Wv, lin(lit, tint), c, 0.35);
  }
}
function broadleafTree(cards, trunk, x, z, h) {
  const k = h / 8;
  trunk.cyl(0.14 * k, 0.26 * k, 3.6 * k, 0xffffff, { x, y: 1.8 * k, z, m: T.bark }, 10);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + rnd(), L = 2.0 * k;
    trunk.tube([[x, 3.2 * k, z], [x + Math.cos(a) * L * 0.4, 4.0 * k, z + Math.sin(a) * L * 0.4], [x + Math.cos(a) * L, 4.9 * k, z + Math.sin(a) * L]], 0.1 * k, 0xffffff, { m: T.bark }, 6, 6);
  }
  const tint = [0.95, 1.05, 0.85];
  const cl = [[0, 5.6, 0, 2.1], [1.5, 5.0, 0.6, 1.6], [-1.4, 5.1, -0.5, 1.6], [0.4, 6.7, -0.6, 1.5], [-0.6, 4.6, 1.4, 1.4], [0.9, 4.7, -1.4, 1.4], [-0.2, 6.4, 0.9, 1.3]];
  for (const [cx, cy, cz, r] of cl) leafCluster(cards, [x + cx * k, cy * k, z + cz * k], r * k, 22, tint);
}
// (v62, the owner) A Japanese red maple on Maple Street's corner: a low fork, limbs that wind outward and up, flat pads of leaves in tiers.
function redMaple(cards, trunk, x, z, h) {
  const k = h / 7, r = mulberry32(62), b = { m: T.bark }, col = 0xb9a08e, pad = (a, d, y, s) => {
    const cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
    for (let i = 0; i < 5; i++) { const q = i * 1.2566 + r(), e = i ? s * 0.62 : 0; leafCluster(cards, [cx + Math.cos(q) * e, y + (r() - 0.5) * 0.3 * k - (i ? 0.12 : 0), cz + Math.sin(q) * e], s * (i ? 0.62 : 0.8), i ? 11 : 15, [1.02 + r() * 0.12, 0.98, 0.98], 0.92); }
  };
  trunk.tube([[x, -0.1, z], [x + 0.1, 0.6 * k, z - 0.06], [x - 0.06, 1.3 * k, z + 0.1]], 0.2 * k, col, b, 10, 10).cyl(0.2 * k, 0.36 * k, 0.4, col, { x, y: 0.14, z, ...b }, 12);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + r() * 0.5, L = (1.7 + r() * 0.9) * k, y = (3.3 + (i % 3) * 0.95 + r() * 0.3) * k, c = Math.cos(a), s = Math.sin(a);
    trunk.tube([[x - 0.06, 1.15 * k, z + 0.1], [x + c * L * 0.3, 1.9 * k, z + s * L * 0.3], [x + c * L * 0.62 - s * 0.25, y * 0.74, z + s * L * 0.62 + c * 0.25], [x + c * L, y - 0.1, z + s * L]], 0.085 * k, col, b, 14, 7);
    for (const e of [-0.55, 0.6]) trunk.tube([[x + c * L * 0.6, y * 0.73, z + s * L * 0.6], [x + Math.cos(a + e) * L * 0.95, y * 0.88, z + Math.sin(a + e) * L * 0.95]], 0.04 * k, col, b, 6, 5);
    pad(a, L, y, (1.25 + r() * 0.35) * k); pad(a + 0.5, L * 0.62, y * 0.86, 0.95 * k);
  }
  pad(0.4, 0.3, h * 0.86, 1.35 * k); pad(2.6, 0.9 * k, h * 0.76, 1.1 * k);
}
// (v66, v67, the owner: "it is winter", "no leaves in it or under it") The maple in the Christmas Edition: bare, its limbs forking down to fine
// twigs, every one of them wood with a clean line of snow on top (the world shader lays it on whatever faces up).
function bareMaple(trunk, x, z, h, sc) {
  const r = mulberry32(66), k = h / 7.4, R = (a, b) => a + (b - a) * r(), b = { m: T.bark }, col = 0xb6b4b4, C = Math.cos, S = Math.sin, tri = [];
  const to = (p, a, e, L) => [p[0] + C(a) * C(e) * L, p[1] + S(e) * L, p[2] + S(a) * C(e) * L], mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
  // none in the street lamp or through the wall of the house beside it
  const free = (p) => !sc.lamps.some((l) => hyp(l.x - p[0], l.z - p[2]) < 0.9) && !sc.houses.some((o) => Math.abs(o.x - p[0]) < 6.4 && Math.abs(o.z - p[2]) < 5.4);
  // a twig from p to q, w thick at first and a third thinner at its end, bent a little: three sides, the flat one on top
  const stick = (p, q, w, n) => {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], s = norm([-d[2], 0, d[0]]), u = norm(cross(s, d)), L = hyp3(...d);
    let o = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, m = mix(p, q, t), v = w * (1 - 0.36 * t), f = n > 1 && i === 1 ? R(-0.06, 0.06) * L : 0, at = (a, c) => [m[0] + s[0] * (a * v + f) + u[0] * c * v, m[1] + u[1] * c * v, m[2] + s[2] * (a * v + f) + u[2] * c * v], e = [at(1, 0.55), at(-1, 0.55), at(0, -1)];
      if (o) tri.push(o[0], e[0], o[1], o[1], e[0], e[1], o[0], o[2], e[0], o[2], e[2], e[0], o[1], e[1], o[2], o[2], e[1], e[2]);
      o = e;
    }
  };
  // twigs grow in pairs, and end in a fork
  const spray = (p, a, e, L, w, n) => {
    const q = to(p, a, e, L); if (!free(q)) return;
    stick(p, q, w, n > 1 ? 2 : 1);
    if (n > 0) for (const t of n > 1 ? [0.42, 0.72, 1] : [1]) for (const s of [-1, 1]) spray(mix(p, q, t), a + s * R(0.42, 0.78) * (t < 1 ? 1 : 0.7), e * 0.75 + R(0, 0.3), L * R(0.5, 0.64), w * 0.76, n - 1);
  };
  const grow = (p, a, e, L, w, n) => {
    const t = to(p, a, e, L), m = mix(p, t, 0.5).map((v, i) => v + R(-0.09, 0.09) * L), s = r() < 0.5 ? 1 : -1;
    if (n > 1 && !free(t)) return;
    taperTube(trunk, n ? [p, m, t] : [p, [p[0] + C(a) * 0.13, p[1] + 0.55 * k, p[2] + S(a) * 0.13], m, t], w, w * (n ? 0.66 : 0.5), col, n > 1 ? 3 : 10, n > 1 ? 5 : 8, false, b);
    if (n > 2) return [-0.5, 0.5].forEach((d) => spray(t, a + d + R(-0.12, 0.12), e * 0.7 + R(0, 0.25), R(0.66, 0.86) * k, w * 0.66, 2));
    w *= n ? 1 : 0.76;
    grow(t, a + s * R(0.25, 0.5), e * R(0.6, 0.86), L * R(0.68, 0.8), w * 0.64, n + 1);
    grow(t, a - s * R(0.45, 0.8), e * R(0.5, 0.9), L * R(0.56, 0.72), w * 0.54, n + 1);
    grow(m, a - s * R(0.8, 1.2), e * R(0.4, 0.7), L * R(0.45, 0.6), w * 0.42, n + 2);
  };
  taperTube(trunk, [[x, -0.1, z], [x + 0.07, 0.5 * k, z - 0.04], [x - 0.03, 1.15 * k, z + 0.06]], 0.3 * k, 0.12 * k, col, 10, 14, false, b);
  for (let i = 0; i < 9; i++) { const a = i * 0.698 + R(-0.2, 0.2), d = R(0.34, 0.45) * k; taperTube(trunk, [[x + C(a) * 0.1, R(0.5, 0.75) * k, z + S(a) * 0.1], [x + C(a) * 0.25 * k, 0.13, z + S(a) * 0.25 * k], [x + C(a) * d, -0.08, z + S(a) * d]], 0.13 * k, 0.06 * k, col, 7, 7, false, b); }
  for (let i = 0; i < 6; i++) { const a = i ? i * 1.257 + R(-0.2, 0.2) : 1; grow([x + 0.03 + C(a) * 0.05, (0.42 + (i % 3) * 0.06) * k, z + S(a) * 0.05], a, i ? R(0.98, 1.18) : 1.45, R(2.2, 2.55) * k, 0.15 * k, 0); }
  trunk.tris(tri, 0xa8938c, b);
  skip(rnd, 95234); // (as many as the red one's leaves took, and the 78 firs and spruces in town until v73: everything built after them stays as it was)
}
function bush(cards, x, z, s = 1, tint = [0.85, 1, 0.8]) {
  leafCluster(cards, [x, 0.5 * s, z], 0.72 * s, 16, tint, 0.85);
  leafCluster(cards, [x + 0.5 * s, 0.38 * s, z + 0.18 * s], 0.55 * s, 11, tint, 0.8);
  leafCluster(cards, [x - 0.48 * s, 0.36 * s, z - 0.1 * s], 0.52 * s, 11, tint, 0.8);
}
function flowers(cards, x, z, w, d, n, y = 0.02) {
  for (let i = 0; i < n; i++) {
    const fx = x + (rnd() - 0.5) * w, fz = z + (rnd() - 0.5) * d, a = rnd() * P, s = 0.28 + rnd() * 0.12;
    for (const da of [0, P / 2]) cards.card([fx, y, fz], [0, s, 0], [Math.cos(a + da) * s * 0.7, 0, Math.sin(a + da) * s * 0.7], lin(0.95 + rnd() * 0.1), [fx, y - 0.4, fz], 0.6);
  }
}

// ------------------------------------------------------------------ street furniture
// (v51) pw: 1 + the id of the house whose node powers the lamp (its glass lights only with that power, see game.js)
function lampPost(gb, glow, x, z, side, pw = 0) {
  const dk = 0x1a1c20, o = { m: T.gloss };
  gb.lathe([[0, 0], [0.27, 0], [0.27, 0.06], [0.21, 0.1], [0.17, 0.28], [0.115, 0.42], [0.1, 0.56], [0, 0.56]], dk, { x, z, ...o }, 18);
  gb.cyl(0.052, 0.072, 3.55, dk, { x, y: 0.56 + 1.775, z, ...o }, 12);
  for (const y of [1.25, 4.05]) gb.torus(0.07, 0.02, dk, { x, y, z, rx: P / 2, ...o }, 6, 14);
  const lz = z + side * 0.88;
  gb.tube([[x, 3.95, z], [x, 4.42, z + side * 0.16], [x, 4.56, z + side * 0.58], [x, 4.46, z + side * 0.84]], 0.034, dk, o, 14, 6);
  gb.lathe([[0, 0.17], [0.16, 0.17], [0.23, 0.22], [0.21, 0.26], [0.07, 0.36], [0.03, 0.42], [0, 0.42]], dk, { x, y: 3.95, z: lz, ...o }, 16);
  gb.lathe([[0, -0.14], [0.05, -0.12], [0.11, -0.06], [0.135, -0.02], [0, -0.02]], dk, { x, y: 3.95, z: lz, ...o }, 14);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * P * 2 + P / 4; gb.box(0.018, 0.2, 0.018, dk, { x: x + Math.cos(a) * 0.125, y: 4.06, z: lz + Math.sin(a) * 0.125, ...o }); }
  glow.cyl(0.115, 0.1, 0.2, 0xffe1ad, { x, y: 4.06, z: lz, t: pw }, 14);
  return [x, 3.98, lz, pw - 1];
}
function mailbox(gb, x, z, f) {
  gb.rbox(0.1, 1.06, 0.1, 0.015, 0xffffff, { x, y: 0.53, z, m: T.wood });
  gb.rbox(0.14, 0.05, 0.42, 0.012, 0xffffff, { x, y: 1.07, z, m: T.wood });
  const s = new Shape(); s.moveTo(-0.11, 0); s.lineTo(0.11, 0); s.lineTo(0.11, 0.13); s.absarc(0, 0.13, 0.11, 0, P, false); s.lineTo(-0.11, 0);
  const g = new ExtrudeGeometry(s, { depth: 0.46, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 12 });
  g.translate(0, 0, -0.23);
  gb.add(g, 0x22262b, { x, y: 1.1, z: z + f * 0.04, m: T.gloss });
  gb.rbox(0.02, 0.22, 0.07, 0.006, 0xc8302c, { x: x + 0.13, y: 1.34, z: z - f * 0.08, m: T.gloss });
  gb.rbox(0.03, 0.03, 0.08, 0.006, 0xc8302c, { x: x + 0.13, y: 1.25, z: z - f * 0.08, m: T.gloss });
}
function wheelieBin(gb, x, z, col) {
  gb.rbox(0.58, 0.9, 0.68, 0.05, col, { x, y: 0.52, z, m: T.plastic });
  gb.rbox(0.64, 0.06, 0.76, 0.03, col, { x, y: 1.0, z: z + 0.02, m: T.plastic });
  gb.cyl(0.018, 0.018, 0.52, 0x25282c, { x, y: 0.98, z: z - 0.38, rz: P / 2, m: T.plastic }, 8);
  for (const s of [-1, 1]) gb.cyl(0.1, 0.1, 0.06, 0x15171a, { x: x + s * 0.26, y: 0.1, z: z - 0.3, rz: P / 2, m: T.plastic }, 14);
}
function hydrant(gb, x, z) {
  const r = 0xc32f2b, o = { m: T.gloss };
  gb.lathe([[0, 0], [0.2, 0], [0.2, 0.06], [0.15, 0.08], [0.14, 0.12], [0.135, 0.5], [0.165, 0.52], [0.165, 0.56], [0.13, 0.58], [0.12, 0.62], [0.08, 0.7], [0.05, 0.74], [0.035, 0.82], [0, 0.82]], r, { x, z, ...o }, 18);
  gb.cyl(0.055, 0.055, 0.38, r, { x, y: 0.42, z, rz: P / 2, ...o }, 12);
  gb.cyl(0.08, 0.08, 0.12, r, { x, y: 0.4, z: z + 0.14, rx: P / 2, ...o }, 14);
  for (const s of [-1, 1]) gb.cyl(0.04, 0.04, 0.03, 0xd9d9d9, { x: x + s * 0.2, y: 0.42, z, rz: P / 2, ...o }, 6);
  gb.cyl(0.045, 0.045, 0.03, 0xd9d9d9, { x, y: 0.4, z: z + 0.21, rx: P / 2, ...o }, 6);
}
function stormDrain(gb, glow, x, z) {
  gb.rbox(1.55, 0.08, 0.95, 0.02, 0x8c8a84, { x, y: 0.02, z, m: T.concrete });
  gb.box(1.25, 0.04, 0.65, 0x0a0b0c, { x, y: 0.045, z, m: T.plain });
  for (let i = 0; i < 9; i++) gb.rbox(0.06, 0.05, 0.66, 0.01, 0x4a4d52, { x: x - 0.56 + i * 0.14, y: 0.07, z, m: T.rust });
  gb.rbox(1.25, 0.05, 0.06, 0.01, 0x4a4d52, { x, y: 0.07, z, m: T.rust });
  glow.box(1.1, 0.01, 0.5, 0x2a7a50, { x, y: 0.05, z });
}
// cast-iron manhole cover with a raised grid, flush with the asphalt
function manhole(gb, x, z, a) {
  gb.cyl(0.47, 0.47, 0.02, 0x6d6a64, { x, y: 0.006, z, m: T.concrete }, 30);
  gb.cyl(0.4, 0.4, 0.02, 0x46423e, { x, y: 0.012, z, m: T.rust }, 30);
  for (let i = -3; i <= 3; i++) {
    const L = 2 * Math.sqrt(Math.max(0, 0.34 * 0.34 - (i * 0.1) ** 2));
    gb.box(L, 0.012, 0.025, 0x3a3734, { x: x + Math.sin(a) * i * 0.1, y: 0.024, z: z + Math.cos(a) * i * 0.1, ry: a + P / 2, m: T.metal });
  }
  gb.torus(0.36, 0.012, 0x3a3734, { x, y: 0.022, z, rx: P / 2, m: T.metal }, 4, 28);
}
function plankGeometry() {
  const w = 0.14, h = 1.8, c = 0.035, s = new Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - c); s.lineTo(w / 2 - c, h); s.lineTo(-w / 2 + c, h); s.lineTo(-w / 2, h - c); s.lineTo(-w / 2, 0);
  const g = new ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 });
  g.translate(0, 0, -0.009);
  return g;
}
function fence(gb, x0, z0, x1, z1, plank) {
  const horiz = z0 === z1, L = horiz ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
  const ry = horiz ? 0 : P / 2, dirx = horiz ? Math.sign(x1 - x0) : 0, dirz = horiz ? 0 : Math.sign(z1 - z0);
  const n = Math.floor(L / 0.152);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) * 0.152;
    const px = x0 + dirx * t, pz = z0 + dirz * t, hs = 0.96 + rnd() * 0.06, k = 0.78 + rnd() * 0.24;
    const c = (Math.round(255 * k) << 16) | (Math.round(240 * k) << 8) | Math.round(225 * k);
    gb.add(plank, c, { x: px, y: 0.02, z: pz, ry: ry + (rnd() - 0.5) * 0.03, rz: (rnd() - 0.5) * 0.02, sy: hs, m: T.wood });
  }
  const off = horiz ? [0, 0, 0.04] : [0.04, 0, 0];
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  for (const y of [0.35, 1.45]) gb.rbox(horiz ? L : 0.045, 0.09, horiz ? 0.045 : L, 0.012, 0xc9b49a, { x: cx + off[0], y, z: cz + off[2], m: T.wood });
  const np = Math.max(1, Math.round(L / 2.4));
  for (let i = 0; i <= np; i++) {
    const t = (i / np) * L, px = x0 + dirx * t + off[0] * 1.6, pz = z0 + dirz * t + off[2] * 1.6;
    gb.rbox(0.1, 1.98, 0.1, 0.012, 0xb59e84, { x: px, y: 0.99, z: pz, m: T.wood });
    gb.cone(0.085, 0.08, 0xb59e84, { x: px, y: 2.02, z: pz, ry: P / 4, m: T.wood }, 4);
  }
}


// ------------------------------------------------------------------ porch and yard life (varied per lot)
// Each prop is built at the origin facing +z, then turned and moved into its chunk.
function yardProp(kind, c = 0xffffff) {
  const t = new GB();
  if (kind === 'chair') { // Adirondack chair
    t.rbox(0.56, 0.05, 0.5, 0.015, c, { y: 0.4, m: T.trim }).rbox(0.56, 0.62, 0.05, 0.015, c, { y: 0.72, z: -0.27, rx: -0.28, m: T.trim });
    for (const s of [-1, 1]) {
      t.rbox(0.08, 0.04, 0.58, 0.01, c, { x: s * 0.31, y: 0.62, z: 0.02, m: T.trim });
      t.box(0.05, 0.62, 0.05, c, { x: s * 0.31, y: 0.31, z: 0.26, m: T.trim }).box(0.05, 0.45, 0.05, c, { x: s * 0.27, y: 0.22, z: -0.2, m: T.trim });
    }
  } else if (kind === 'pot') {
    t.cyl(0.17, 0.12, 0.32, 0xb4643c, { y: 0.16, m: T.plain }, 12).torus(0.165, 0.02, 0xa45a34, { y: 0.31, rx: Math.PI / 2 }, 5, 14).cyl(0.15, 0.15, 0.02, 0x3a2a1e, { y: 0.3, m: T.dirt }, 12);
  } else if (kind === 'mat') t.rbox(0.8, 0.02, 0.48, 0.008, c, { y: 0.01, m: T.plain });
  else if (kind === 'gnome') {
    t.cyl(0.07, 0.09, 0.16, 0x2a55a0, { y: 0.08, m: T.gloss }, 10).sphere(0.065, 0xf0c8a0, { y: 0.21, m: T.gloss }, 10, 8)
      .cone(0.075, 0.2, 0xc8302a, { y: 0.34, m: T.gloss }, 10).cone(0.055, 0.12, 0xf2f2ea, { y: 0.15, z: 0.045, rx: Math.PI, m: T.gloss }, 8);
  } else if (kind === 'bath') {
    t.cyl(0.09, 0.15, 0.68, 0x9a968c, { y: 0.34, m: T.concrete }, 12).cyl(0.36, 0.28, 0.1, 0x9a968c, { y: 0.73, m: T.concrete }, 16).cyl(0.31, 0.31, 0.02, 0x6e8c98, { y: 0.785, m: T.gloss }, 16);
  } else if (kind === 'ball') t.sphere(0.11, c, { y: 0.11, m: T.plastic }, 12, 8);
  else if (kind === 'bike') { // lying on its side in the grass
    for (const x of [-0.5, 0.5]) t.torus(0.3, 0.025, 0x1c1c1e, { x, y: 0.035, rx: Math.PI / 2, m: T.plastic }, 6, 20).cyl(0.03, 0.03, 0.06, 0x8a9096, { x, y: 0.05, m: T.metal }, 6);
    t.rbox(0.92, 0.045, 0.045, 0.01, c, { y: 0.07, z: 0.04, m: T.gloss }).rbox(0.55, 0.045, 0.045, 0.01, c, { x: -0.18, y: 0.07, z: 0.22, ry: 0.7, m: T.gloss })
      .rbox(0.22, 0.05, 0.08, 0.02, 0x1c1c1e, { x: -0.25, y: 0.08, z: 0.42, m: T.plastic }).rbox(0.05, 0.05, 0.46, 0.01, 0x8a9096, { x: 0.42, y: 0.08, z: 0.3, m: T.metal });
  } else if (kind === 'hose') t.torus(0.25, 0.03, 0x2e7a3c, { y: 0.03, rx: Math.PI / 2, m: T.plastic }, 6, 20).torus(0.18, 0.03, 0x2e7a3c, { y: 0.07, rx: Math.PI / 2, m: T.plastic }, 6, 18);
  else if (kind === 'barrow') {
    t.rbox(0.6, 0.24, 0.85, 0.08, c, { y: 0.48, m: T.metal }).torus(0.17, 0.045, 0x1c1c1e, { y: 0.19, z: 0.5, ry: Math.PI / 2, m: T.plastic }, 6, 16);
    for (const s of [-1, 1]) t.rbox(0.04, 0.04, 1.3, 0.01, 0x6a4a2a, { x: s * 0.24, y: 0.42, z: -0.05, rx: -0.12, m: T.wood }).box(0.04, 0.36, 0.04, 0x6a4a2a, { x: s * 0.24, y: 0.18, z: -0.3, m: T.wood });
  } else if (kind === 'trampoline') {
    // (v52) high enough for Purr to walk under it: his ears came through the mat
    t.cyl(1.7, 1.7, 0.06, 0x2a6ab0, { y: 1.2, m: T.plastic }, 36).cyl(1.42, 1.42, 0.06, 0x141416, { y: 1.22, m: T.plastic }, 36);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; t.cyl(0.03, 0.03, 1.2, 0x9aa1a8, { x: Math.cos(a) * 1.6, y: 0.6, z: Math.sin(a) * 1.6, m: T.metal }, 6); }
  } else if (kind === 'swing') {
    for (const x of [-1.25, 1.25]) for (const z of [-0.55, 0.55]) t.cyl(0.035, 0.035, 2.35, 0x2f6aa8, { x, y: 1.08, z: z * 0.7, rx: -z * 0.6, m: T.gloss }, 8);
    t.cyl(0.04, 0.04, 2.6, 0x2f6aa8, { y: 2.18, rz: Math.PI / 2, m: T.gloss }, 8);
    for (const x of [-0.55, 0.55]) { for (const s of [-1, 1]) t.box(0.012, 1.7, 0.012, 0x8a9096, { x: x + s * 0.2, y: 1.3, m: T.metal }); t.rbox(0.46, 0.04, 0.18, 0.015, 0xc8302a, { x, y: 0.45, m: T.plastic }); }
  } else if (kind === 'patio') {
    t.cyl(0.55, 0.55, 0.04, 0xe8e6e0, { y: 0.73, m: T.plastic }, 20).cyl(0.04, 0.04, 0.72, 0xe8e6e0, { y: 0.36, m: T.plastic }, 8).cyl(0.025, 0.025, 2.2, 0xd8d8d0, { y: 1.1, m: T.metal }, 6)
      .cone(__XMAS__ ? 0.12 : 1.25, __XMAS__ ? 1.2 : 0.38, c, { y: __XMAS__ ? 1.62 : 2.12, m: T.plain }, 8); // (folded for the winter)
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.4; t.rbox(0.45, 0.05, 0.45, 0.02, 0xe8e6e0, { x: Math.cos(a) * 0.95, y: 0.42, z: Math.sin(a) * 0.95, m: T.plastic }).rbox(0.45, 0.42, 0.05, 0.02, 0xe8e6e0, { x: Math.cos(a) * 1.15, y: 0.66, z: Math.sin(a) * 1.15, ry: -a + Math.PI / 2, m: T.plastic }); }
  } else if (kind === 'bbq') {
    t.sphere(0.3, 0x1c1c1e, { y: 0.82, sy: 0.85, m: T.gloss }, 14, 10);
    for (let k = 0; k < 3; k++) { const a = k * 2.094; t.cyl(0.018, 0.018, 0.75, 0x2a2a2c, { x: Math.cos(a) * 0.2, y: 0.36, z: Math.sin(a) * 0.2, m: T.metal }, 6); }
  } else if (kind === 'doghouse') {
    t.rbox(0.82, 0.62, 0.95, 0.02, c, { y: 0.31, m: T.wood }).box(0.34, 0.42, 0.02, 0x120c0a, { y: 0.24, z: 0.48 });
    for (const s of [-1, 1]) t.rbox(0.62, 0.04, 1.08, 0.01, 0x4a3226, { x: s * 0.24, y: 0.78, rz: -s * 0.62, m: T.shingle });
  } else if (kind === 'hoop') {
    t.rbox(0.14, 0.14, 0.32, 0.01, 0x8a9096, { y: 3.3, z: -0.1, m: T.metal }).rbox(1.05, 0.66, 0.04, 0.01, 0xf2f2f2, { y: 3.35, z: 0.06, m: T.plastic })
      .rbox(0.44, 0.32, 0.01, 0.003, 0xd04a2a, { y: 3.24, z: 0.085, m: T.plastic }).rbox(0.36, 0.25, 0.01, 0.003, 0xf2f2f2, { y: 3.235, z: 0.09, m: T.plastic })
      .torus(0.23, 0.012, 0xe8601c, { y: 3.07, z: 0.33, rx: Math.PI / 2, m: T.metal }, 6, 18);
  } else if (kind === 'stop') { // stop sign with street-name blades on top
    t.cyl(0.035, 0.035, 2.9, 0x9aa1a8, { y: 1.45, m: T.metal }, 8).cyl(0.34, 0.34, 0.02, 0xf2f2f2, { y: 2.15, z: 0.04, rx: Math.PI / 2, m: T.paint }, 8)
      .cyl(0.31, 0.31, 0.02, 0xc0202a, { y: 2.15, z: 0.055, rx: Math.PI / 2, m: T.gloss }, 8).rbox(0.36, 0.08, 0.01, 0.003, 0xf2f2f2, { y: 2.15, z: 0.07, m: T.gloss })
      .rbox(0.95, 0.17, 0.02, 0.005, 0x1f6b3a, { y: 2.72, m: T.gloss }).rbox(0.02, 0.17, 0.95, 0.005, 0x1f6b3a, { y: 2.5, m: T.gloss });
  } else if (kind === 'solar') t.cyl(0.022, 0.022, 0.32, 0x2a2d31, { y: 0.16, m: T.metal }, 6).cyl(0.065, 0.05, 0.06, 0x2a2d31, { y: 0.38, m: T.metal }, 8);
  return t;
}
// (v52) the solid ones, [x, z, how near Purr's middle comes, too tall to leap over]: he walks round them, and round what people step round
// (game.js walk, evs.obst). (v56) Measured, so that no part of him is ever inside one, and the garden table's chairs, the
// swing, the trampoline's legs, the stop signs, the porch columns, front steps and downspouts (houses.js) are solid too.
export const SOLID = [];
// (v71, the owner: "yes make the porch railing s solid too") The railings of all porches, as boxes like the cars on the street (evs.js road, hit)
export const RAILS = [];
const ROUND = { // (x, z, the distance: below 0 a tall one)
  doghouse: [0, 0, 0.92], bbq: [0, 0, 0.66], barrow: [0, 0, 0.92], bath: [0, 0, 0.62], chair: [0, 0, 0.72], pot: [0, 0, 0.53], stop: [0, 0, -0.36], gnome: [0, 0, 0.32], ball: [0, 0, 0.3],
  patio: [0, 0, 0.8, ...[0.4, 2.5, 4.6].flatMap((a) => [Math.cos(a), Math.sin(a), 0.6])],
  swing: [-0.55, 0, -0.5, 0.55, 0, -0.5, ...[-1.25, 1.25].flatMap((x) => [x, -0.65, -0.36, x, 0.65, -0.36])],
  trampoline: [0, 1, 2, 3, 4, 5].flatMap((k) => [Math.cos(k * P / 3) * 1.6, Math.sin(k * P / 3) * 1.6, 0.34]),
};
function putProp(gb, kind, x, z, ry, y = 0, c) { gb.merge(yardProp(kind, c).transform(ry, x, z, y)); solid(ROUND[kind] || [], x, z, ry); }
function solid(l, x, z, ry) { const c = Math.cos(ry), s = Math.sin(ry); for (let i = 0; i < l.length; i += 3) SOLID.push([x + l[i] * c + l[i + 1] * s, z - l[i] * s + l[i + 1] * c, Math.abs(l[i + 2]), l[i + 2] < 0]); }


// ------------------------------------------------------------------ ground cover: fallen leaves, weeds, litter
function shapeTexture(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 64; draw(c.getContext('2d'));
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}
export const leafShape = () => shapeTexture((g) => {
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(32, 2); g.bezierCurveTo(56, 16, 54, 46, 32, 62); g.bezierCurveTo(10, 46, 8, 16, 32, 2); g.fill();
  g.strokeStyle = 'rgba(60,40,20,0.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(32, 5); g.lineTo(32, 61);
  for (let y = 16; y < 54; y += 9) { g.moveTo(32, y + 6); g.lineTo(18, y); g.moveTo(32, y + 6); g.lineTo(46, y); }
  g.stroke();
});
function weedShape() {
  const r = mulberry32(5);
  return shapeTexture((g) => {
    g.lineCap = 'round';
    for (let i = 0; i < 11; i++) {
      const x0 = 32 + (r() - 0.5) * 16, a = (r() - 0.5) * 1.4, l = 26 + r() * 34;
      g.strokeStyle = `rgb(${(150 + r() * 70) | 0},${(185 + r() * 60) | 0},${(110 + r() * 50) | 0})`; g.lineWidth = 2 + r() * 2.2;
      g.beginPath(); g.moveTo(x0, 64); g.quadraticCurveTo(x0 + Math.sin(a) * l * 0.3, 64 - l * 0.6, x0 + Math.sin(a) * l, 64 - l); g.stroke();
    }
  });
}
function crossQuads() {
  const P3 = [], N3 = [], UV = [], I = [];
  for (const a of [0, Math.PI / 2]) {
    const c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5, v = P3.length / 3;
    P3.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); UV.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let k = 0; k < 4; k++) N3.push(0, 1, 0);
    I.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(P3, 3)); g.setAttribute('normal', new Float32BufferAttribute(N3, 3)); g.setAttribute('uv', new Float32BufferAttribute(UV, 2)); g.setIndex(I);
  return g;
}
// Static instanced cover in random order, so lower graphics levels can simply draw fewer of them.
function cover(geo, map, list, cols, cast) {
  for (let i = list.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; const t = list[i]; list[i] = list[j]; list[j] = t; }
  const m = new InstancedMesh(geo, new MeshStandardMaterial({ map, alphaTest: 0.5, side: DoubleSide, roughness: 0.88 }), list.length);
  const o = new Object3D(), c = new Color();
  list.forEach((q, i) => {
    o.position.set(q[0], q[1], q[2]); o.rotation.set(q[4] || 0, q[3], q[5] || 0); o.scale.setScalar(q[6]); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, c.set(cols[(rnd() * cols.length) | 0]).multiplyScalar(0.75 + rnd() * 0.4));
  });
  m.receiveShadow = true; m.castShadow = !!cast; m.frustumCulled = false;
  m.userData.full = list.length;
  return m;
}
function groundCover(S, R) {
  const hb = S.houses.map((h) => [h.x - 6.4, h.z - 5.4, h.x + 6.4, h.z + 5.4]);
  const blocked = (x, z) => Math.abs(x) > 97 || Math.abs(z) > 67 || hb.some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3]);
  const leaves = [], weeds = [];
  const leaf = (x, z) => { if (!blocked(x, z)) leaves.push([x, 0.012 + rnd() * 0.01, z, rnd() * 6.3, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3, 0.08 + rnd() * 0.07]); };
  const weed = (x, z, s = 1) => { if (!blocked(x, z)) weeds.push([x, 0, z, rnd() * 6.3, (rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.2, (0.12 + rnd() * 0.16) * s]); };
  // under the broadleaf trees
  S.trees.forEach((t, i) => { if (!t.hero && !t.maple && i % 3 === 1) for (let k = 0; k < 70; k++) { const a = rnd() * 6.3, r = 0.3 + 4.4 * Math.sqrt(rnd()); leaf(t.x + Math.cos(a) * r, t.z + Math.sin(a) * r); } });
  // blown into the gutters and growing out of the curb line along every street in town
  for (const r of ROADS) {
    const hz = r[2] - r[0] > r[3] - r[1];
    for (const e of hz ? [r[1], r[3]] : [r[0], r[2]]) {
      const inw = e === (hz ? r[1] : r[0]) ? 1 : -1;
      for (let t = -100; t < 100; t += 0.45) {
        const x = hz ? t : e, z = hz ? e : t;
        if (ROADS.some((o) => o !== r && x > o[0] - 0.5 && x < o[2] + 0.5 && z > o[1] - 0.5 && z < o[3] + 0.5)) continue;
        if (rnd() < 0.4) { const d = 0.05 + rnd() * 0.4; leaf(hz ? x + rnd() * 0.4 : x + inw * d, hz ? z + inw * d : z + rnd() * 0.4); }
        if (rnd() < 0.12) weed(hz ? x : x - inw * 0.06, hz ? z - inw * 0.06 : z, 0.8);
      }
    }
  }
  // along fences and house foundations
  for (const [x0, z0, x1, z1] of S.fences) {
    const L = hyp(x1 - x0, z1 - z0), nx = -(z1 - z0) / L, nz = (x1 - x0) / L;
    for (let t = 0; t < L; t += 0.7) if (rnd() < 0.4) { const s = rnd() < 0.5 ? 1 : -1, k = t / L; weed(x0 + (x1 - x0) * k + nx * s * 0.13, z0 + (z1 - z0) * k + nz * s * 0.13, 1.2); }
  }
  for (const h of S.houses) for (let t = 0; t < 44; t += 1.0) {
    if (rnd() > 0.3) continue;
    const e = 0.2, p = t < 12 ? [h.x - 6 + t, h.z - 5 - e] : t < 22 ? [h.x + 6 + e, h.z - 5 + (t - 12)] : t < 34 ? [h.x + 6 - (t - 22), h.z + 5 + e] : [h.x - 6 - e, h.z + 5 - (t - 34)];
    if (!isRoad(p[0], p[1])) weeds.push([p[0], 0, p[1], rnd() * 6.3, 0, 0, 0.14 + rnd() * 0.14]);
  }
  // a scatter over the lawns
  for (let k = 0; k < 600; k++) { const x = (rnd() - 0.5) * 190, z = (rnd() - 0.5) * 130; if (!isRoad(x, z)) leaf(x, z); }
  const LC = [0xc8922e, 0xa0522d, 0x7a5230, 0xd8b040, 0x8a8a3a, 0xb23a26, 0x6a4a2a];
  const lm = cover(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), leafShape(), leaves, LC);
  const wm = cover(crossQuads(), weedShape(), weeds, [0x6a9a3a, 0x7aa848, 0x8a9a40, 0x5a8a34, 0x9aa04a]);
  return { meshes: [lm, wm], density(k) { lm.count = Math.floor(lm.userData.full * k); wm.count = Math.floor(wm.userData.full * Math.min(1, k * 1.4)); } };
}

// ------------------------------------------------------------------ grass field (instanced clumps around the camera)
function grassField(R, gmap) {
  const r = mulberry32(99);
  const pos = [], uvs = [], idx = [];
  const blades = 9, segs = 2;
  let vc = 0;
  for (let b = 0; b < blades; b++) {
    const a = r() * P * 2, rr = Math.sqrt(r()) * 0.16, ox = Math.cos(a) * rr, oz = Math.sin(a) * rr;
    const la = a + (r() - 0.5) * 1.2, lean = 0.12 + r() * 0.3, h = 0.6 + r() * 0.4, w = 0.035 + r() * 0.02, fa = r() * P;
    const fx = Math.cos(fa), fz = Math.sin(fa);
    for (let s = 0; s <= segs; s++) {
      const t = s / segs, ww = w * (1 - t * 0.88);
      const cx = ox + Math.cos(la) * lean * t * t, cz = oz + Math.sin(la) * lean * t * t, cy = h * t;
      pos.push(cx - fx * ww, cy, cz - fz * ww, cx + fx * ww, cy, cz + fz * ww);
      uvs.push(t, t);
    }
    for (let s = 0; s < segs; s++) { const v = vc + s * 2; idx.push(v, v + 1, v + 3, v, v + 3, v + 2); }
    vc += (segs + 1) * 2;
  }
  // one flower head per clump (a clover or dandelion), shown on a few clumps only
  for (const [x, z] of [[-0.07, 0], [0, -0.07], [0.07, 0], [0, 0.07]]) { pos.push(x + 0.04, 0.5, z + 0.03); uvs.push(2); }
  idx.push(vc, vc + 1, vc + 2, vc, vc + 2, vc + 3);
  const geo = new InstancedBufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setAttribute('aH', new Float32BufferAttribute(uvs, 1));
  geo.setIndex(idx);
  const N = R.small ? 5200 : R.desk ? 20000 : 15000;
  const off = new Float32Array(N * 2), ra = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) { off[i * 2] = r(); off[i * 2 + 1] = r(); ra[i * 4] = r(); ra[i * 4 + 1] = r(); ra[i * 4 + 2] = r(); ra[i * 4 + 3] = r(); }
  geo.setAttribute('aOff', new InstancedBufferAttribute(off, 2));
  geo.setAttribute('aRnd', new InstancedBufferAttribute(ra, 4));
  geo.instanceCount = N;
  const win = R.small ? new Vector2(26, 24) : new Vector2(38, 32);
  const uni = { uWinMin: { value: new Vector2() }, uWin: { value: win }, uG: { value: gmap.tex }, uGmin: { value: gmap.min }, uGsize: { value: gmap.size } };
  const mat = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, side: DoubleSide, envMapIntensity: 0.4 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni); sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aOff; attribute vec4 aRnd; attribute float aH; uniform vec2 uWinMin; uniform vec2 uWin; uniform sampler2D uG; uniform vec2 uGmin; uniform vec2 uGsize; uniform float uTime;
      varying float vH; varying float vR; varying float vAO; varying float vDry;`)
      .replace('#include <begin_vertex>', `
      vec2 wp = uWinMin + mod(aOff * uWin - uWinMin, uWin);
      vec4 gs = texture(uG, (wp - uGmin) / uGsize);
      float keep = step(aRnd.x, gs.g * 0.97);
      float sc = (0.13 + aRnd.y * 0.13) * keep * (aH > 1.5 ? step(0.95, fract(aRnd.w * 7.31)) : 1.0);
      float an = aRnd.z * 6.2831; float cs = cos(an), sn = sin(an);
      vec3 p = position; p.xz = vec2(cs * p.x - sn * p.z, sn * p.x + cs * p.z);
      p.xz *= 2.4; p *= sc;
      float ah = min(aH, 1.0), wv = (sin(uTime * 1.9 + wp.x * 0.37 + wp.y * 0.23) * 0.65 + sin(uTime * 3.3 + wp.x * 1.1) * 0.25) * ah * ah * sc * 0.35;
      p.x += wv; p.z += wv * 0.45;
      vec3 transformed = vec3(wp.x, 0.0, wp.y) + p;
      vH = aH; vR = aRnd.w; vAO = gs.r * (0.93 + 0.12 * smoothstep(-0.2, 0.2, sin(wp.x * 2.4166)) * step(abs(wp.x), 100.0) * step(abs(wp.y), 72.0));
      vec2 dq = wp * 0.07; vec2 di = floor(dq), df = fract(dq); df = df * df * (3.0 - 2.0 * df);
      float h00 = fract(sin(dot(di, vec2(127.1, 311.7))) * 43758.5), h10 = fract(sin(dot(di + vec2(1, 0), vec2(127.1, 311.7))) * 43758.5);
      float h01 = fract(sin(dot(di + vec2(0, 1), vec2(127.1, 311.7))) * 43758.5), h11 = fract(sin(dot(di + vec2(1, 1), vec2(127.1, 311.7))) * 43758.5);
      vDry = smoothstep(0.55, 0.85, mix(mix(h00, h10, df.x), mix(h01, h11, df.x), df.y));`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH; varying float vR; varying float vAO; varying float vDry;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 base = mix(vec3(0.02, 0.055, 0.01), vec3(0.04, 0.09, 0.015), vR);
        vec3 tip = mix(vec3(0.1, 0.23, 0.035), vec3(0.2, 0.25, 0.05), step(0.9, vR));
        tip = mix(tip, vec3(0.24, 0.22, 0.07), vDry * 0.75);
        tip *= mix(vec3(1.08, 1.02, 0.85), vec3(0.88, 1.0, 1.06), fract(vR * 13.7));
        diffuseColor.rgb = mix(base, tip, smoothstep(0.0, 1.0, vH)) * mix(0.55, 1.0, vAO);
        if (vH > 1.5) diffuseColor.rgb = fract(vR * 3.1) > 0.4 ? vec3(0.62, 0.62, 0.56) : vec3(0.75, 0.55, 0.04);`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0));');
    cloudVert(sh, 'transformed');
  };
  mat.customProgramCacheKey = () => 'grassF';
  const mesh = new Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.receiveShadow = true;
  const base = win.clone(), full = geo.instanceCount;
  return {
    mesh,
    density(k) { geo.instanceCount = Math.floor(full * k); },
    update(tx, tz, k = 1) { if (win.x !== base.x * k) win.copy(base).multiplyScalar(k); uni.uWinMin.value.set(tx - win.x / 2, tz - win.y / 2); },
    thin() { geo.instanceCount = Math.floor(geo.instanceCount * 0.6); },
  };
}

// ------------------------------------------------------------------ main builder
export function buildScenery(S, R, lampMat) {
  rnd = mulberry32(777);
  const C = new Chunks();
  // (v74) snow lies where the branch's texture has red, on what looks up and not deep in the crown; elsewhere there are needles
  const fb = firBranchTexture(), sn = 'sampledDiffuseColor.r', snow = (k) => `(diffuseColor.rgb *= mix(vec3(1.0), vec3(0.04, 0.15, 0.05), ${sn}), ${sn} * clamp(vColor.g * 3.0 - 0.4, 0.0, ${k}))`;
  const mats = {
    ground: worldMat(), props: worldMat({ cut: 'near' }), trunk: worldMat({ cut: true }), glow: lampMat,
    fir: foliageMat(fb, __XMAS__ ? { wind: 0.8, snow: snow('1.0'), lo: '-1.0' } : { wind: 0.8 }), leaf: foliageMat(leafTexture([88, 150, 52], 5), { wind: 1.1, snow: '1.0', lo: '0.84' }), maple: __XMAS__ ? null : foliageMat(leafTexture([214, 40, 26], 9, 1), { wind: 0.7 }), flower: __XMAS__ ? null : foliageMat(flowerTexture(), { wind: 1.4, dither: false }),
    ...(__XMAS__ ? { xfir: foliageMat(fb, { wind: 0.3, snow: snow('0.2'), lo: '-1.0' }) } : {}),
  };
  const flags = { ground: { cast: false }, props: { cast: true }, trunk: { cast: true }, glow: { cast: false, receive: false }, fir: { cast: true }, leaf: { cast: true }, maple: { cast: true }, flower: { cast: false }, xfir: { cast: true } };
  const G = (k, x, z) => C.get(k, x, z);
  const lampPos = [];

  // ground: lawn tiles (chunk-aligned, covering IN), roads, cul-de-sac
  const IN = [Math.floor((SURF.minX - 24) / CH) * CH, Math.floor((SURF.minZ - 24) / CH) * CH, Math.ceil((SURF.maxX + 24) / CH) * CH, Math.ceil((SURF.maxZ + 24) / CH) * CH];
  for (let x = IN[0]; x < IN[2]; x += CH) for (let z = IN[1]; z < IN[3]; z += CH) G('ground', x + CH / 2, z + CH / 2).box(CH, 0.1, CH, 0xffffff, { x: x + CH / 2, y: -0.05, z: z + CH / 2, m: T.lawn });
  // Inside the lawn tiles everything is chunked (culls well); the streets leaving town, their sidewalks and the
  // fields around them go into one merged mesh (OG). span() splits a rect between the two.
  const OG = new GB();
  const span = (x0, z0, x1, z1, kind, fn) => {
    const a = Math.max(x0, IN[0]), b = Math.min(x1, IN[2]), c = Math.max(z0, IN[1]), d = Math.min(z1, IN[3]);
    if (b - a > 1e-3 && d - c > 1e-3) forRect(a, c, b, d, (p, q, r, t) => fn(G(kind, (p + r) / 2, (q + t) / 2), p, q, r, t));
    for (const [p, q, r, t] of [[x0, z0, Math.min(x1, IN[0]), z1], [Math.max(x0, IN[2]), z0, x1, z1], [a, z0, b, Math.min(z1, IN[1])], [a, Math.max(z0, IN[3]), b, z1]])
      if (r - p > 1e-3 && t - q > 1e-3) fn(OG, p, q, r, t);
  };
  for (const rr of ROADS) span(rr[0], rr[1], rr[2], rr[3], 'ground', (g, a, c, b, d) => g.box(b - a, 0.04, d - c, 0xffffff, { x: (a + b) / 2, y: -0.005, z: (c + d) / 2, m: T.asphalt }));
  for (const [x0, z0, x1, z1] of [[-OUT, -OUT, OUT, IN[1]], [-OUT, IN[3], OUT, OUT], [-OUT, IN[1], IN[0], IN[3]], [IN[2], IN[1], OUT, IN[3]]])
    OG.box(x1 - x0, 0.1, z1 - z0, 0xffffff, { x: (x0 + x1) / 2, y: -0.05, z: (z0 + z1) / 2, m: T.lawn });
  G('ground', CUL.x, CUL.z).cyl(CUL.r, CUL.r, 0.04, 0xffffff, { x: CUL.x, y: -0.004, z: CUL.z, m: T.asphalt }, 64);
  G('ground', CUL.x, CUL.z).cyl(CUL.island + 0.28, CUL.island + 0.32, 0.16, 0xd8d5ce, { x: CUL.x, y: 0.06, z: CUL.z, m: T.concrete }, 48);
  G('ground', CUL.x, CUL.z).cyl(CUL.island, CUL.island, 0.17, 0xffffff, { x: CUL.x, y: 0.07, z: CUL.z, m: T.lawn }, 48);
  const SW = 0xffffff, CURB = 0xe6e3dc;
  const strip = (kind, x0, z0, x1, z1, y, h, col, m, r = 0) => span(x0, z0, x1, z1, kind, (g, a, c, b, d) => {
    const o = { x: (a + b) / 2, y, z: (c + d) / 2, m };
    if (r > 0) g.rbox(b - a, h, d - c, r, col, o); else g.box(b - a, h, d - c, col, o);
  });
  // sidewalks and curbs along every street, broken where another street crosses
  const ZS = UPPER_Z - AVE_HALF - 1.6, ZN = UPPER_Z + AVE_HALF + 1.6, ZS2 = LOWER_Z - AVE_HALF - 1.6, ZN2 = LOWER_Z + AVE_HALF + 1.6;
  for (const az of [UPPER_Z, LOWER_Z]) {
    // (cut where a driveway crosses: the slab runs on through to the road and the curb is dropped, so the cars roll
    // over level paving)
    for (const [x0, x1] of [[-OUT, WEST_X - CROSS_HALF], [WEST_X + CROSS_HALF, EAST_X - CROSS_HALF], [EAST_X + CROSS_HALF, OUT]]) for (const s of [-1, 1]) {
      const z = az + s * (AVE_HALF + 0.8);
      let a = x0;
      for (const d of [...S.houses.filter((h) => h.aveZ === az && h.facing === -s && h.park.x > x0 && h.park.x < x1).map((h) => h.park.x).sort((p, q) => p - q), x1 + 1.65]) {
        const b = d - 1.65;
        strip('ground', a, z - 0.8, b, z + 0.8, 0.015, 0.09, SW, T.slab);
        strip('props', a, az + s * AVE_HALF - 0.11, b, az + s * AVE_HALF + 0.11, 0.035, 0.11, CURB, T.concrete, 0.035);
        a = d + 1.65;
      }
    }
    for (let x = -66; x < 66; x += 6) G('ground', x + 1.4, az).box(2.8, 0.01, 0.14, 0xf4f1e6, { x: x + 1.4, y: 0.02, z: az, m: T.paint });
    for (const sx of [-1, 1]) for (let d = 96; d < 210; d += 6) { const x = sx * d; span(x - 1.4, az - 0.07, x + 1.4, az + 0.07, 'ground', (g, a, c, b, e) => g.box(b - a, 0.01, e - c, 0xf4f1e6, { x: (a + b) / 2, y: 0.02, z: (c + e) / 2, m: T.paint })); }
    for (const cx of [WEST_X + CROSS_HALF + 2.2, EAST_X - CROSS_HALF - 2.2]) {
      for (let k = -5; k <= 5; k++) G('ground', cx, az).box(2.4, 0.01, 0.55, 0xf4f1e6, { x: cx, y: 0.02, z: az + k * 1.05, m: T.paint });
      G('ground', cx, az).box(0.35, 0.01, AVE_HALF * 2 - 0.4, 0xf4f1e6, { x: cx + (cx < 0 ? 1.8 : -1.8), y: 0.02, z: az, m: T.paint });
    }
  }
  for (const s of [-1, 1]) {
    for (const [za, zb] of [[-OUT, ZS], [ZN, ZS2], [ZN2, OUT]]) {
      strip('ground', EAST_X + s * (CROSS_HALF + 0.8) - 0.8, za, EAST_X + s * (CROSS_HALF + 0.8) + 0.8, zb, 0.015, 0.09, SW, T.slab);
      strip('props', EAST_X + s * CROSS_HALF - 0.11, za, EAST_X + s * CROSS_HALF + 0.11, zb, 0.035, 0.11, CURB, T.concrete, 0.035);
    }
    for (const [za, zb] of [[-OUT, ZS], [ZN, -12.8], [12.8, ZS2], [ZN2, OUT]]) strip('ground', WEST_X + s * (CROSS_HALF + 0.8) - 0.8, za, WEST_X + s * (CROSS_HALF + 0.8) + 0.8, zb, 0.015, 0.09, SW, T.slab);
    for (const [za, zb] of [[-OUT, UPPER_Z - AVE_HALF], [LOWER_Z + AVE_HALF, OUT]]) strip('props', WEST_X + s * CROSS_HALF - 0.11, za, WEST_X + s * CROSS_HALF + 0.11, zb, 0.035, 0.11, CURB, T.concrete, 0.035);
  }
  // centre dashes: the east cross street, and every stretch that leaves town (out to where the fog takes over)
  for (const cx of [WEST_X, EAST_X]) for (let z = -210; z < 210; z += 6) {
    const zc = z + 1.4;
    if (Math.abs(zc - UPPER_Z) < 8 || Math.abs(zc - LOWER_Z) < 8 || (cx === WEST_X && Math.abs(zc) < 44)) continue;
    span(cx - 0.07, zc - 1.4, cx + 0.07, zc + 1.4, 'ground', (g, a, c, b, d) => g.box(b - a, 0.01, d - c, 0xf4f1e6, { x: cx, y: 0.02, z: (c + d) / 2, m: T.paint }));
  }
  // greenbelt path with stepping stones
  strip('ground', -68, -1.2, 72, 1.2, 0.0, 0.03, 0xffffff, T.dirt);
  for (let x = -66; x < 70; x += 2.2) { const px = x + rnd() * 0.4, pz = (rnd() - 0.5) * 0.6; G('ground', px, pz).lathe([[0, 0], [0.46, 0], [0.47, 0.03], [0.44, 0.06], [0, 0.065]], 0xffffff, { x: px, y: 0.0, z: pz, ry: rnd() * 3, m: T.flag }, 12); }

  // per-lot details
  const plank = plankGeometry();
  const binCols = [0x2c6a3c, 0x2f4f8a, 0x4a4e54];
  for (const h of S.houses) {
    const f = h.facing, zB = h.aveZ - f * AVE_HALF, tpl = h.template;
    G('ground', h.park.x, (h.front + zB) / 2).rbox(3.3, 0.06, Math.abs(zB - h.front), 0.02, 0xffffff, { x: h.park.x, y: 0.0, z: (h.front + zB) / 2, m: T.slab });
    const stoop = tpl === 1 ? 1.8 : 2.3;
    const wz0 = h.front + f * stoop, wz1 = zB - f * 1.6;
    G('ground', h.doorstep.x, (wz0 + wz1) / 2).rbox(1.3, 0.05, Math.abs(wz1 - wz0), 0.015, 0xffffff, { x: h.doorstep.x, y: 0.0, z: (wz0 + wz1) / 2, m: T.brick });
    mailbox(G('props', h.doorstep.x, zB), h.doorstep.x - 1.5 * f, zB - f * 0.9, f);
    const L = (u) => h.x + u * f;
    const bz = tpl === 1 ? h.front + f * 1.05 : h.front + f * 2.95;
    for (const u of (tpl === 0 ? [-4.7, -0.6, 0.7] : tpl === 1 ? [-4.8, -0.7, 0.9] : [-4.7, 0.6])) bush(G('leaf', L(u), bz), L(u), u === 0.6 && tpl === 2 ? h.front + f * 0.9 : bz, 0.85 + rnd() * 0.25);
    const fbz = tpl === 1 ? h.front + f * 0.6 : h.front + f * 2.5;
    if (tpl === 1) { G('ground', L(-4.6), fbz).rbox(2.4, 0.1, 0.9, 0.03, 0x6a5a48, { x: L(-4.6), y: 0.0, z: fbz, m: T.dirt }); if (!__XMAS__) flowers(G('flower', L(-4.6), fbz), L(-4.6), fbz, 2.2, 0.7, 9); }
    else { G('ground', L(-0.2), h.front + f * 3.3).rbox(3.0, 0.1, 0.8, 0.03, 0x6a5a48, { x: L(-0.2), y: 0.0, z: h.front + f * 3.3, m: T.dirt }); if (!__XMAS__) flowers(G('flower', L(-0.2), h.front + f * 3.3), L(-0.2), h.front + f * 3.3, 2.8, 0.6, 10); } // (no flowers in December: the beds and boxes lie under snow)
    if (!__XMAS__) for (const b of houseFlowerBoxes(h)) flowers(G('flower', b.x, b.z), b.x, b.z, b.w, 0.16, 7, 0.88);
    wheelieBin(G('props', L(5.55), h.front + f * 0.6), L(5.55), h.front + f * 0.6, binCols[h.id % 3]);
    wheelieBin(G('props', L(5.55), h.front + f * 1.4), L(5.55), h.front + f * 1.4, binCols[(h.id + 1) % 3]);
    // porch chairs, potted plants by the door, a welcome mat, solar lights along the path, a hoop over some garages,
    // a thing or two on the front lawn and in the back yard; picked per house so no two lots look the same
    const ry = f > 0 ? 0 : P, hr = mulberry32(h.id * 7919 + 13), pk = (a) => a[(hr() * a.length) | 0], pz = (d) => h.front + f * d;
    const PC = pk([0xf4f2ec, 0x2d5a3a, 0x8a5a33, 0x3a5b8a, 0xb8442e]);
    if (tpl !== 1 && hr()) for (const u of [-4.95, -4.15]) putProp(G('props', L(u), pz(1.35)), 'chair', L(u), pz(1.35), ry + 0.25 * f, 0.1, PC);
    for (const s of [-1, 1]) { const x = L(-2.6 + s * (tpl === 1 ? 1.3 : 0.95)), z = pz(tpl === 1 ? 0.55 : 0.4); putProp(G('props', x, z), 'pot', x, z, 0, 0.1); leafCluster(G('leaf', x, z), [x, 0.62, z], 0.27, 10, [0.85, 1, 0.8], 0.85); }
    // the bins have been raided: paper, cans and a torn bag strewn about
    if (hr() < 0.55) for (let k = 0; k < 4 + ((hr() * 4) | 0); k++) {
      const x = L(5.55 + (hr() - 0.6) * 2.4), z = pz(1.0 + (hr() - 0.5) * 2.6), gb = G('props', x, z), r = hr() * 6.3, kk = hr();
      if (kk < 0.5) gb.rbox(0.13 + hr() * 0.08, 0.006, 0.1, 0.002, pk([0xeeeae0, 0xd8d0b0, 0xc8d8e8, 0xe8c8b0]), { x, y: 0.012, z, ry: r, rx: (hr() - 0.5) * 0.3, m: T.plain });
      else if (kk < 0.85) gb.cyl(0.033, 0.033, 0.12, pk([0xc8302a, 0x2a6ad0, 0xd8d8d0, 0x30a050]), { x, y: 0.035, z, rz: P / 2, ry: r, m: T.metal }, 8);
      else gb.rbox(0.26, 0.09, 0.3, 0.04, 0x1c1e22, { x, y: 0.045, z, ry: r, m: T.plastic });
    }
    putProp(G('props', L(-2.6), pz(tpl === 1 ? 1.2 : 0.95)), 'mat', L(-2.6), pz(tpl === 1 ? 1.2 : 0.95), ry, 0.1, pk([0x6a3b2a, 0x3a4a3a, 0x7a2b2a, 0x4a3a2a]));
    for (let z = Math.min(wz0, wz1) + 0.6; z < Math.max(wz0, wz1) - 0.3; z += 1.8) for (const s of [-1, 1]) { const x = h.doorstep.x + s * 0.85; putProp(G('props', x, z), 'solar', x, z, 0); G('glow', x, z).sphere(0.035, 0xffe0a0, { x, y: 0.36, z }, 6, 4); }
    if (tpl !== 0 && hr() < 0.45) putProp(G('props', L(3.3), pz(0)), 'hoop', L(3.3), pz(0), ry);
    for (let k = 0, n = 1 + (hr() < 0.5 ? 1 : 0); k < n; k++) { const u = k ? 1.4 + hr() * 0.6 : -5.4 + hr() * 1.2, x = L(u), z = pz(tpl === 1 ? 2.6 + hr() * 1.0 : 3.75 + hr() * 0.3); putProp(G('props', x, z), pk(['gnome', 'bath', 'ball', 'hose', 'gnome', 'ball']), x, z, hr() * 6.3, 0, pk([0xd03a2a, 0x2a6ad0, 0xf0c020, 0x30a050])); }
    const zc = Math.abs(h.z) < 30 ? Math.sign(h.z) * 8 : Math.sign(h.z) * 60.5, kinds = ['trampoline', 'swing', 'patio', 'bbq', 'doghouse', 'barrow', 'bike'];
    const a = (hr() * kinds.length) | 0, b2 = (a + 1 + ((hr() * (kinds.length - 1)) | 0)) % kinds.length;
    for (const [k, dx] of [[a, -4.6], [b2, 4.4]]) { const x = h.x + dx + (hr() - 0.5), z = zc + (hr() - 0.5) * 1.5; putProp(G('props', x, z), kinds[k], x, z, hr() * 6.3, 0, pk([0xc8302a, 0x2a7a9a, 0xe0b040, 0x6a8a3a, 0x9a5a3a])); }
  }
  for (const q of S.hydrants) hydrant(G('props', q.x, q.z), q.x, q.z);
  for (const cx of [WEST_X, EAST_X]) for (const az of [UPPER_Z, LOWER_Z]) for (const s of [-1, 1]) { const x = cx + s * (CROSS_HALF + 0.9), z = az + s * (AVE_HALF + 0.9); putProp(G('props', x, z), 'stop', x, z, s > 0 ? 0 : P); }
  for (const l of S.lamps) lampPos.push(lampPost(G('props', l.x, l.z), G('glow', l.x, l.z), l.x, l.z, l.side, l.house + 1));
  for (const gr of S.grates) stormDrain(G('props', gr.x, gr.z), G('glow', gr.x, gr.z), gr.x, gr.z);
  for (const az of [UPPER_Z, LOWER_Z]) for (const [k, x] of [-52, -8, 36, 61].entries()) { const z = az + (k % 2 ? 1.6 : -1.6); manhole(G('props', x, z), x, z, k * 0.7); }
  for (const x of [WEST_X, EAST_X]) for (const z of [-14, 15]) manhole(G('props', x + 1.4, z), x + 1.4, z, z * 0.1);
  for (const [x0, z0, x1, z1] of S.fences) {
    // split long fences so chunks cull well
    const horiz = z0 === z1, L = horiz ? Math.abs(x1 - x0) : Math.abs(z1 - z0), n = Math.max(1, Math.ceil(L / 12));
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n;
      const sx0 = x0 + (x1 - x0) * a, sz0 = z0 + (z1 - z0) * a, sx1 = x0 + (x1 - x0) * b, sz1 = z0 + (z1 - z0) * b;
      fence(G('props', (sx0 + sx1) / 2, (sz0 + sz1) / 2), sx0, sz0, sx1, sz1, plank);
    }
  }
  // (v74) the firs and spruces in town and at its edge are four crowns, turned and scaled: six times the twigs of before, and less memory
  const group = new Group(), crowns = [], grow = (tr, x, z, h, sp) => {
    const v = sp * 2 + (x & 1);
    if (!crowns[v]) { const c = new Cards(); conifer(c, 0, 0, 10.5 + v / 9, 14, sp); crowns[v] = c.build(); }
    const m = new Mesh(crowns[v], mats.fir); m.position.set(x, 0, z); m.rotation.y = x * 9; m.scale.setScalar(h / 10.5); m.castShadow = m.receiveShadow = true; group.add(m); trunkOf(tr, x, z, h);
  };
  // trees: card firs (and some broadleaf) — merged per chunk; occluders dither out in the shader
  S.trees.forEach((t, i) => {
    if (t.maple) { const g = G('trunk', t.x, t.z); if (__XMAS__) bareMaple(g, t.x, t.z, t.h, S); else redMaple(G('maple', t.x, t.z), g, t.x, t.z, t.h); return; }
    if (__XMAS__) { if (!t.hero) grow(G('trunk', t.x, t.z), t.x, t.z, t.h * 0.92, i % 5 < 2 ? 1 : 0); return; } // (the Christmas tree: xmasDecor)
    else if (!t.hero && i % 3 === 1) broadleafTree(G('leaf', t.x, t.z), G('trunk', t.x, t.z), t.x, t.z, t.h * 0.78);
    else firTree(G('fir', t.x, t.z), G('trunk', t.x, t.z), t.x, t.z, t.h, t.tint);
  });
  if (__XMAS__) S.northTrees.forEach((t, i) => grow(G('trunk', t.x, t.z), t.x, t.z, t.h * 0.92, i % 3 ? 0 : 1));
  else for (const t of S.northTrees) firTree(G('fir', t.x, t.z), G('trunk', t.x, t.z), t.x, t.z, t.h, t.tint);

  if (__XMAS__) { const f = lampMat.onBeforeCompile; lampMat.onBeforeCompile = (sh) => { f(sh); addDither(sh); }; } // (v52: a house's string lights open with its roof)
  const xm = __XMAS__ ? xmasDecor(S, G, R) : null;
  C.build(group, mats, flags);
  if (xm) group.add(...xm);
  const og = new Mesh(OG.build(), mats.ground); og.receiveShadow = true; group.add(og);
  // outer trees, grouped in 60 m cells so the ones off screen are culled
  const cells = new Map(), r2 = mulberry32(91);
  const outTree = (x, z) => {
    if (isRoad(x, z) || (Math.abs(x) < 104 && Math.abs(z) < 76)) return;
    for (const rr of ROADS) if (x > rr[0] - 6 && x < rr[2] + 6 && z > rr[1] - 6 && z < rr[3] + 6) return;
    const key = `${Math.floor(x / 60)}|${Math.floor(z / 60)}`;
    let c = cells.get(key);
    if (!c) cells.set(key, (c = { fir: new Cards(), leaf: new Cards(), trunk: new GB() }));
    if (__XMAS__) { // firs and blue spruces; (v74) those one comes near are as full as the town's
      const sp = r2() < 0.4 ? 1 : 0, h = 8.5 + r2() * 4; skip(r2, 556);
      if (Math.abs(x) < 126 && Math.abs(z) < 98) grow(c.trunk, x, z, h, sp); else { conifer(c.fir, x, z, h, 8, sp); trunkOf(c.trunk, x, z, h); }
    }
    else if (r2() < 0.35) broadleafTree(c.leaf, c.trunk, x, z, 7 + r2() * 3); else firTree(c.fir, c.trunk, x, z, 9 + r2() * 4, r2() < 0.4);
  };
  for (const az of [UPPER_Z, LOWER_Z]) for (const sx of [-1, 1]) for (let d = 104; d < 200; d += 9 + r2() * 5) for (const s of [-1, 1]) outTree(sx * d, az + s * (11 + r2() * 5));
  for (const cx of [WEST_X, EAST_X]) for (const sz of [-1, 1]) for (let d = 76; d < 200; d += 9 + r2() * 5) for (const s of [-1, 1]) outTree(cx + s * (11 + r2() * 5), sz * d);
  for (let i = 0; i < 70; i++) { const a = r2() * 6.283, d = 130 + r2() * 90; outTree(Math.cos(a) * d * 1.25, Math.sin(a) * d); }
  for (const c of cells.values()) for (const k of ['fir', 'leaf', 'trunk']) if (c[k].vc) { const m = new Mesh(c[k].build(), mats[k]); m.receiveShadow = true; group.add(m); }

  // houses
  const houses = S.houses.map((h, i) => {
    const hm = houseMesh(h.template, i, h.facing); // (v51: its lanterns and hall light follow the house's power, set in game.js)
    const g = new Group();
    g.position.set(h.x, 0, h.z); g.rotation.y = h.facing > 0 ? 0 : P;
    solid(hm.posts, h.x, h.z, g.rotation.y); // (the air conditioner, columns, front steps, downspouts)
    for (const [x, z, l] of hm.rails) { const e = { x: h.x + x * h.facing, z: h.z + z * h.facing, yaw: 0 }; RAILS.push([e, 0, 0, l, 0.055]); hm.cut.rail.value = e.z; }
    const sp = windowSpill();
    g.add(hm.body, hm.glass, hm.glow, hm.steel, sp.mesh);
    group.add(g);
    return { ...hm, group: g, spill: sp.mat };
  });

  // ground AO + lawn mask
  const gmap = makeGroundMap(SURF.minX - 30, SURF.minZ - 30, SURF.maxX + 30, SURF.maxZ + 30, (A) => {
    for (const h of S.houses) {
      A.rect(h.x - 6.1, h.z - 5.1, h.x + 6.1, h.z + 5.1, 1);
      const pz0 = h.front, pz1 = h.front + h.facing * (h.template === 1 ? 1.8 : 2.3);
      A.rect(h.x - 5.8, Math.min(pz0, pz1), h.x + 5.8, Math.max(pz0, pz1), 0.45);
    }
    for (const [x0, z0, x1, z1] of S.fences) A.rect(Math.min(x0, x1) - 0.08, Math.min(z0, z1) - 0.08, Math.max(x0, x1) + 0.08, Math.max(z0, z1) + 0.08, 0.8);
    for (const t of S.trees) A.disc(t.x, t.z, 1.1, 0.75);
    for (const t of S.northTrees) A.disc(t.x, t.z, 1.1, 0.75);
    for (const l of S.lamps) A.disc(l.x, l.z, 0.3, 0.6);
    A.lawnFill(1);
    for (const r of pavedRects(S.houses)) A.lawnClear(r[0], r[1], r[2], r[3]);
    A.lawnRing(CUL.x, CUL.z, CUL.island - 0.2, CUL.r + 0.4);
  });
  R.groundMap = gmap;
  U.gao.value = gmap.tex; U.gaoMin.value.copy(gmap.min); U.gaoSize.value.copy(gmap.size);
  // (the Christmas edition builds none of the summer things: grass, fallen leaves and weeds, fireflies, moths, blowing
  // leaves; they lie under the snow or sleep for the winter)
  const grass = __XMAS__ ? null : grassField(R, gmap);
  // (v51) no grass blades through a Zap Mat: the lawn mask is cleared under each mat while it lies there (combat.js)
  if (!__XMAS__) {
    const d = gmap.tex.image.data, o = d.slice(), W = gmap.tex.image.width, res = gmap.size.x / W, hid = [];
    R.grassMats = (mats) => {
      for (const k of hid) d[k] = o[k];
      hid.length = 0;
      for (const m of mats) if (m.layer === 'surface') {
        const i0 = Math.floor((m.x - 1.6 - gmap.min.x) / res), j0 = Math.floor((m.z - 1.6 - gmap.min.y) / res);
        for (let j = j0; j < j0 + 3.2 / res + 1; j++) for (let i = i0; i < i0 + 3.2 / res + 1; i++) { const k = (j * W + i) * 2 + 1; d[k] = 0; hid.push(k); }
      }
      gmap.tex.needsUpdate = true;
    };
  }
  if (!__XMAS__) group.add(grass.mesh);
  const gc = __XMAS__ ? null : groundCover(S, R);
  if (!__XMAS__) { group.add(...gc.meshes); gc.density([0.35, 0.65, 1][R.q] ?? 1); }
  if (!__XMAS__) grass.cover = gc;
  const flies = __XMAS__ ? null : fireflies(R, gmap);
  if (!__XMAS__) group.add(flies.mesh);
  const steam = drainSteam(group, S.grates);
  const cones = lampCones(lampPos, R.powU);
  group.add(cones.mesh);
  const mo = __XMAS__ ? null : moths(R, lampPos, R.powU); if (!__XMAS__) group.add(mo.mesh);
  const blow = __XMAS__ ? null : blowingLeaves(group, leafShape());
  R.lampPos = lampPos;
  return { group, houses, grass, flies, steam, cones, moths: mo, blow };
}
// Christmas edition (v27, styles v30-31): lights along every house's front eave and porch or portico, in one of six
// styles that take turns along each row: (0) gold bulbs with icicle strands hanging from the level runs; (1) big
// old-fashioned coloured bulbs; (2) gold bulbs with a fir garland and red bows along the porch; (3) small coloured
// bulbs; (4) blue and white bulbs with blue and white icicles; (5) red and gold bulbs with the garland, its bows, and red
// and gold baubles. All but the gold houses light their front-yard bushes too. Lights go in the lamp glow chunks, so
// they are dim by day and bright at night, and culled with their block. (v51) They light only while the house's node
// powers it (tagged with the house, like the street lamps). The gold is darker than the other colours on
// purpose: at night the glow is multiplied and the tone curve would turn a bright gold white. Light lines per house
// template, house-local [x, y, z] (front wall at z = 5).
const XLINES = [
  [[[-6.4, 5.44, 5.74], [6.4, 5.44, 5.74]], [[-6, 2.95, 7.95], [1.58, 2.95, 7.95]]],
  [[[-6.55, 5.44, 5.76], [6.55, 5.44, 5.76]], [[-3.98, 2.95, 7.12], [-2.6, 4.05, 7.12], [-1.22, 2.95, 7.12]]],
  [[[-6.48, 5.66, 5.56], [0, 8.82, 5.56], [6.48, 5.66, 5.56]], [[-6, 2.95, 7.95], [-0.2, 2.95, 7.95]]],
];
const XGOLD = [0xa8861a, 0xb89428, 0x9c7a12], XMULTI = [0xff2a2a, 0x2aff5a, 0xffb52a, 0x3a7dff, 0xff4fd2];
const XTH = [XGOLD, XMULTI, XGOLD, XMULTI, [0x1d4be8, 0xc8d8ff, 0x3a70ff], [0xb80c0c, 0xa8861a]];
// a red velvet bow facing out along angle a (two lobes, tails and a knot); s: size
function xbow(g, px, py, pz, a, s = 1, m = 0) {
  const o = { order: 'YXZ', ry: P / 2 - a, m }, c = Math.sin(a) * s, sn = Math.cos(a) * s;
  for (const sg of [-1, 1]) g.sphere(0.11 * s, 0xa80f1b, { ...o, x: px + c * sg * 0.11, y: py + 0.03 * s, z: pz - sn * sg * 0.11, sx: 1.25, sy: 0.75, sz: 0.4, rz: -sg * 0.3 }, 10, 7)
    .rbox(0.06 * s, 0.26 * s, 0.02 * s, 0.01 * s, 0xa80f1b, { ...o, x: px + c * sg * 0.05, y: py - 0.15 * s, z: pz - sn * sg * 0.05, rz: sg * 0.25 });
  g.sphere(0.05 * s, 0x8a0c16, { x: px, y: py + 0.02 * s, z: pz, m }, 8, 6);
}
function xmasDecor(S, G, R) {
  const d = mulberry32(1225);
  for (const h of S.houses) {
    const f = h.facing, st = (h.id + 1) % 6, th = XTH[st], bs = st === 1 ? 1.5 : 1, pw = h.id + 1; // (v51: lit by the house's power)
    let i = 0;
    XLINES[h.template].forEach((line, li) => { for (let j = 1; j < line.length; j++) {
      const a = line[j - 1], b = line[j], L = hyp3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.ceil(L / (0.32 * Math.sqrt(bs))), ex = ((b[0] - a[0]) / L) * f, ey = (b[1] - a[1]) / L;
      const at = (t, sag) => [h.x + (a[0] + (b[0] - a[0]) * t) * f, a[1] + (b[1] - a[1]) * t - sag, h.z + (a[2] + (b[2] - a[2]) * t) * f];
      for (let q = 0; q <= n; q++) {
        const [x, y, z] = at(q / n, 0.07 * Math.abs(Math.sin((q / n) * L * P / 0.95))), g = G('glow', x, z);
        g.sphere(0.042 * bs, th[i++ % th.length], { x, y, z, sy: 1.25, t: pw }, 6, 4);
        if (!(st % 4) && !ey) for (let m = 1; m <= ((q * 7) % 4) + 1; m++) g.sphere(0.03, th[(m + q) % th.length], { x, y: y - m * 0.14, z, sy: 1.3, t: pw }, 6, 4); // icicle strands
      }
      // the fir garland: overlapping sprigs, drooping between red bows every 1.6 m (and red and gold baubles)
      if (st % 3 === 2 && li) for (let c = 0, s2 = 0; s2 <= L; s2 = ++c * 0.16) {
        const p = at(s2 / L, 0.13 * Math.abs(Math.sin((s2 * P) / 1.6)));
        for (let w = 0; w < 2; w++) { const r = d() * P * 2, Wv = [-ey * Math.cos(r) * 0.2, ex * Math.cos(r) * 0.2, Math.sin(r) * f * 0.2];
          G('xfir', p[0], p[2]).card([p[0] - ex * 0.3, p[1] - ey * 0.3, p[2]], [ex * 0.6, ey * 0.6 + (d() - 0.5) * 0.12, (d() - 0.5) * 0.12], Wv, lin(0.62 + d() * 0.25, XFIR), [p[0], p[1] - 0.3, p[2] - f * 0.6]); }
        if (!(c % 10)) xbow(G('trunk', p[0], p[2]), p[0], p[1], p[2] + f * 0.06, (f * P) / 2, 1.3, T.gloss);
        else if (st > 4 && c % 10 % 4 === 3) G('trunk', p[0], p[2]).sphere(0.085, c % 10 < 5 ? 0xb3081c : 0xd9a521, { x: p[0], y: p[1] - 0.13, z: p[2] + f * 0.07, m: T.gloss }, 10, 7);
      }
    } });
    if (!(st % 2) && st < 4) continue;
    const tpl = h.template, bz = h.front + f * (tpl === 1 ? 1.05 : 2.95);
    for (const u of tpl === 0 ? [-4.7, -0.6, 0.7] : tpl === 1 ? [-4.8, -0.7, 0.9] : [-4.7, 0.6]) {
      const bx = h.x + u * f, bzz = u === 0.6 && tpl === 2 ? h.front + f * 0.9 : bz;
      for (let k = 0; k < 11; k++) {
        const a = d() * P * 2, e = 0.15 + d() * 1.0, r = 0.8;
        G('glow', bx, bzz).sphere(0.03, th[k % th.length], { x: bx + Math.cos(a) * Math.cos(e) * r, y: 0.42 + Math.sin(e) * r * 0.8, z: bzz + Math.sin(a) * Math.cos(e) * r, t: pw }, 6, 4);
      }
    }
  }
  return xmasTree(S.hero, G, R, d);
}
// The town's Christmas tree (v75, the owner: in the middle of the roundabout, and all of it inside the curb): a dense, deep green fir with a dusting of snow, twinkling coloured
// lights, a gold tinsel garland spiralling up in swags, glass globes (mostly red and gold, shiny and satin), red bows,
// candy canes, porcelain angels big and small, pairs of white turtle doves, an angel on top with a glowing halo, presents
// under it and a warm glow on the snow at night. Ornaments sit at random spots, more low down where the tree is wider,
// never two too close. Returns its extra meshes (one each for the glass, the porcelain and the lights, and the glow).
function xmasTree(t, G, R, d) {
  const x = t.x, z = t.z, h = t.h, k = h / 10.5, pr = G('props', x, z), glass = new GB(), pc = new GB(), lt = new GB();
  const [Y, Rt] = conifer(G('xfir', x, z), x, z, h, 26, 0, 3.4, 4.73); trunkOf(G('trunk', x, z), x, z, h);
  const on = (u, a, f = 0.96) => [x + Math.cos(a) * Rt(u) * f, Y(u) - 0.3 * k, z + Math.sin(a) * Rt(u) * f];
  const used = [], spot = (gap, hi = 0.84, f = 0.98) => {
    for (let i = 0; ; i++) {
      const a = d() * P * 2, p = on(0.05 + (hi - 0.05) * (1 - Math.sqrt(d())), a, f);
      if (i > 40 || used.every((q) => hyp3(q[0] - p[0], q[1] - p[1], q[2] - p[2]) > gap)) { used.push(p); return [...p, a]; }
    }
  };
  // a local frame for small figures: +z faces out, sc scales
  const fr = (ax, ay, az, sc, ry) => { const c = Math.cos(ry), sn = Math.sin(ry); return (lx, ly, lz, e = {}) => ({ x: ax + (lx * c + lz * sn) * sc, y: ay + ly * sc, z: az + (-lx * sn + lz * c) * sc, order: 'YXZ', ...e, ry: ry + (e.ry || 0) }); };
  // porcelain angels (the big one on top has a glowing halo)
  const angel = (ax, ay, az, sc, ry, glow) => {
    const o = fr(ax, ay, az, sc, ry);
    pc.lathe([[0, 0], [0.24, 0], [0.22, 0.12], [0.16, 0.42], [0.11, 0.62], [0.07, 0.72], [0, 0.74]].map(([r, yy]) => [r * sc, yy * sc]), 0xf4eee0, o(0, 0, 0), 14)
      .torus(0.235 * sc, 0.02 * sc, 0xd9a93a, o(0, 0.02, 0, { rx: P / 2 }), 6, 18).torus(0.12 * sc, 0.016 * sc, 0xd9a93a, o(0, 0.56, 0, { rx: P / 2 }), 6, 14)
      .sphere(0.1 * sc, 0xf2d3b8, o(0, 0.84, 0.01), 12, 9).sphere(0.106 * sc, 0xd6a23c, o(0, 0.865, -0.03), 12, 9)
      .sphere(0.035 * sc, 0xf2d3b8, o(-0.06, 0.56, 0.12), 6, 5).sphere(0.035 * sc, 0xf2d3b8, o(0.06, 0.56, 0.12), 6, 5);
    for (const sg of [-1, 1]) pc.sphere(0.3 * sc, 0xfbf7ee, o(sg * 0.17, 0.6, -0.12, { sx: 0.18, sy: 1, sz: 0.55, rz: -sg * 0.5, ry: sg * 0.55 }), 12, 10);
    (glow ? lt : pc).torus(0.11 * sc, 0.016 * sc, 0xffd56a, o(0, 1.0, -0.02, { rx: P / 2 - 0.3, t: glow ? 0.5 : 0 }), 6, 16);
  };
  // a small white porcelain dove ornament, its wings spread and raised, its tail fanned, a gold beak
  const dove = (ax, ay, az, sc, ry) => {
    const o = fr(ax, ay, az, sc, ry), W = 0xf7f5f0;
    pc.sphere(0.2 * sc, W, o(0, 0.2, 0, { sx: 0.72, sy: 0.75, sz: 1.7, rx: -0.12 }), 12, 9).sphere(0.105 * sc, W, o(0, 0.33, 0.3), 10, 8)
      .cone(0.026 * sc, 0.09 * sc, 0xd4a73a, o(0, 0.32, 0.44, { rx: P / 2 }), 6)
      .sphere(0.16 * sc, W, o(0, 0.2, -0.36, { sx: 0.95, sy: 0.12, sz: 1.25, rx: -0.12 }), 10, 7);
    for (const sg of [-1, 1]) pc.sphere(0.22 * sc, W, o(sg * 0.24, 0.3, 0, { sx: 1.2, sy: 0.13, sz: 0.62, rz: sg * 0.55, ry: sg * 0.1 }), 12, 8)
      .sphere(0.18 * sc, W, o(sg * 0.47, 0.5, -0.05, { sx: 1.25, sy: 0.1, sz: 0.5, rz: sg * 0.75, ry: sg * 0.3 }), 10, 7)
      .sphere(0.02 * sc, 0x2a2420, o(sg * 0.075, 0.355, 0.36), 6, 5);
  };
  for (let q = 0; q < 16; q++) { const [px, py, pz, a] = spot(q < 9 ? 1.2 : 0.9, 0.8, 1.02), sc = q < 9 ? 0.75 : 0.44 + d() * 0.08; angel(px, py - 0.6 * sc, pz, sc, P / 2 - a + (d() - 0.5) * 0.5, false); }
  angel(x, h * 0.935, z, 1.7, 0.54, true);
  // four pairs of turtle doves side by side, heads turned to each other
  for (let q = 0; q < 4; q++) { const [px, py, pz, a] = spot(1.3, 0.72, 1.01); for (const sg of [-1, 1]) dove(px - Math.sin(a) * sg * 0.34, py - 0.05, pz + Math.cos(a) * sg * 0.34, 0.42, P / 2 - a + sg * 0.3); }
  // lights: 420 bulbs over the whole cone, not quite evenly, in random colours, each twinkling at its own pace
  const LC = [0xff2a2a, 0x2aff5a, 0xffc03a, 0x2f6bff, 0xff7a1a, 0xff4fd2, 0xfff2cc];
  for (let q = 0; q < 420; q++) { const u = Math.sqrt((q + d()) / 420) * 0.93, [px, py, pz] = on(0.95 - u, q * 2.39996 + d() * 0.7, 0.93 + d() * 0.06); lt.sphere(0.075, LC[(d() * 7) | 0], { x: px, y: py, z: pz, t: 0.01 + d() * 0.98 }, 6, 4); }
  // a gold tinsel garland spiralling up in swags of uneven width and depth
  const tp = [];
  for (let s2 = 0, a = d() * 6; s2 < 1; ) { const ds = 0.022 + d() * 0.014, sg = 0.018 + d() * 0.026; for (let q = 0; q < 5; q++) tp.push(on(0.1 + 0.7 * (s2 + (ds * q) / 5) - sg * Math.sin((q / 5) * P), a + (ds * 29 * q) / 5, 1)); s2 += ds; a += ds * 29; }
  glass.tube(tp, 0.065, 0xe2b13c, { m: 0 }, tp.length * 2, 6);
  // glass globes with silver caps: mostly red and gold, then blue, purple and violet, a few silver and green; half the
  // red ones satin
  const GC = [0xb3081c, 0xb3081c, 0x8e0614, 0xc8102a, 0xd9a521, 0xd9a521, 0xe8c25a, 0xc79018, 0xd8dde3, 0x0f6b34, 0x1a3fb0, 0x2350d8, 0x5a1a8c, 0x8a3cc0];
  for (let q = 0; q < 60; q++) {
    const [px, py, pz] = spot(0.78), r = 0.16 + d() * 0.16;
    const c = (d() * (r > 0.25 ? 8 : 14)) | 0; // (the big ones all red or gold)
    (c < 4 && d() < 0.5 ? pc : glass).sphere(r, GC[c], { x: px, y: py - r, z: pz }, 14, 10); // (the satin ones are red)
    glass.cyl(0.035, 0.035, 0.06, 0xc8ccd2, { x: px, y: py + 0.02, z: pz }, 8);
  }
  // red bows and candy canes
  for (let q = 0; q < 12; q++) { const [px, py, pz, a] = spot(0.7, 0.8, 1.0); xbow(pc, px, py, pz, a); }
  for (let q = 0; q < 10; q++) {
    const [px, py, pz, a] = spot(0.7, 0.8, 1.0), cs = [];
    for (let s2 = 0; s2 <= 12; s2++) { const v = s2 / 12, hk = Math.max(0, v - 0.66) / 0.34 * P; cs.push([px - Math.sin(a) * (v > 0.66 ? (1 - Math.cos(hk)) * 0.09 : 0), py - 0.45 + (v > 0.66 ? 0.3 + Math.sin(hk) * 0.09 : v * 0.45), pz + Math.cos(a) * (v > 0.66 ? (1 - Math.cos(hk)) * 0.09 : 0)]); }
    for (let s2 = 0; s2 < 12; s2++) pc.tube([cs[s2], cs[s2 + 1]], 0.028, s2 % 2 ? 0xf6f3ee : 0xc8101e, {}, 1, 6);
  }
  // presents under the tree, on the side that Purr starts on and the camera looks from, with bows
  d = mulberry32(2969116021);
  for (let q = 0; q < 9; q++) {
    const a = 1.16 + (d() - 0.5) * 2.6, r = 2.6 + d() * 1.6, w = 0.35 + d() * 0.35, hh = 0.25 + d() * 0.35, dp = w * (0.7 + d() * 0.5), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, ry = d() * 3, rib = q % 5 === 3 ? 0xb81d24 : 0xf2d16a, o = { x: px, y: hh / 2, z: pz, ry, m: T.gloss };
    SOLID.push([px, pz, hyp3(w, dp, 0) / 2 + 0.28]);
    pr.rbox(w, hh, dp, 0.02, [0xb81d24, 0x1f6b3a, 0x2856b8, 0xd8a62a, 0xf2efe6][q % 5], o).rbox(w + 0.02, hh + 0.02, 0.06, 0.01, rib, o).rbox(0.06, hh + 0.02, dp + 0.02, 0.01, rib, o)
      .torus(0.06, 0.02, rib, { x: px, y: hh + 0.04, z: pz, ry, m: T.gloss }, 6, 10).torus(0.06, 0.02, rib, { x: px, y: hh + 0.04, z: pz, ry: ry + P / 2, m: T.gloss }, 6, 10);
  }
  // materials: mirror glass and gold, glazed porcelain and satin, twinkling lights (brighter at night), a warm glow.
  // (v52) All open the branches' see-through hole: the garland and the baubles hid Purr, who starts every game behind the tree
  const see = (m) => { m.onBeforeCompile = addDither; return m; };
  const gm = new Mesh(glass.build(), see(new MeshPhysicalMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.7 })));
  const pm = new Mesh(pc.build(), see(new MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.05, envMapIntensity: 1.1 })));
  const lm = glowMat();
  lm.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTint; uniform float uTime; varying float vTw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTw = aTint == 0.5 ? 1.0 : 0.55 + 0.6 * pow(0.5 + 0.5 * sin(uTime * (0.9 + fract(aTint * 13.7) * 2.4) + aTint * 61.0), 2.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTw;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTw;');
    addDither(sh);
  };
  lm.customProgramCacheKey = () => 'xmasLights';
  R.lampMats.push(lm);
  const lmesh = new Mesh(lt.build(), lm);
  const gg = new PlaneGeometry(15, 15).rotateX(-P / 2);
  gg.setAttribute('color', new Float32BufferAttribute(Array.from({ length: 4 }, () => [1, 0.62, 0.32]).flat(), 3));
  const gmat = fxMat({ map: radialTexture(), vertexColors: true, opacity: 0.09 });
  R.lampMats.push(gmat);
  const glow = new Mesh(gg, gmat);
  glow.position.set(x, 0.2, z); glow.renderOrder = 2;
  for (const m of [gm, pm]) m.castShadow = m.receiveShadow = true;
  return [gm, pm, lmesh, glow];
}
function houseFlowerBoxes(h) {
  const out = [];
  const t = [0, 1, 2][h.template];
  if (t !== 0) return out;
  for (const u of [2.55, 4.65]) out.push({ x: h.x + u * h.facing, z: h.front + h.facing * 0.17, w: 1.3 });
  return out;
}
