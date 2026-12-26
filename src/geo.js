// Geometry builder: merges Three.js primitives into one vertex-coloured BufferGeometry, so every
// procedural model is a single draw call (or one InstancedMesh). Each primitive can carry a texture
// layer id (`m`) that the world material uses to pick siding, shingles, brick, planks and so on.
import {
  BufferGeometry, Float32BufferAttribute, BoxGeometry, CylinderGeometry, ConeGeometry, SphereGeometry, TorusGeometry,
  CapsuleGeometry, LatheGeometry, ExtrudeGeometry, IcosahedronGeometry, TubeGeometry, CatmullRomCurve3, Matrix4, Matrix3, Vector3, Vector2, Quaternion, Euler, Color, Shape,
} from 'three';

const _m = new Matrix4(), _n = new Matrix3(), _v = new Vector3(), _q = new Quaternion(), _e = new Euler(), _s = new Vector3(), _p = new Vector3(), _c = new Color();

// Rounded box: a subdivided cube whose vertices are pulled onto an inner box plus radius.
export function roundedBox(w, h, d, r, seg = 1) {
  r = Math.max(1e-4, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
  const inner = [w / 2 - r, h / 2 - r, d / 2 - r];
  const axis = (k) => { const a = [], I = inner[k]; for (let i = 0; i <= seg; i++) a.push(-(I + r * Math.sin((Math.PI / 2) * (seg - i) / seg))); for (let i = 0; i <= seg; i++) a.push(I + r * Math.sin((Math.PI / 2) * i / seg)); return a; };
  const A = [axis(0), axis(1), axis(2)], half = [w / 2, h / 2, d / 2];
  const pos = [], nor = [], idx = [];
  const p = [0, 0, 0];
  for (let f = 0; f < 6; f++) {
    const ax = f >> 1, sg = f & 1 ? 1 : -1, ua = (ax + 1) % 3, va = (ax + 2) % 3;
    const U = A[ua], V = A[va], base = pos.length / 3;
    for (let j = 0; j < V.length; j++) for (let i = 0; i < U.length; i++) {
      p[ax] = sg * half[ax]; p[ua] = U[i]; p[va] = V[j];
      let dx = 0, dy = 0, dz = 0; const c = [0, 0, 0];
      for (let k = 0; k < 3; k++) c[k] = Math.max(-inner[k], Math.min(inner[k], p[k]));
      dx = p[0] - c[0]; dy = p[1] - c[1]; dz = p[2] - c[2];
      const l = Math.hypot(dx, dy, dz) || 1;
      pos.push(c[0] + (dx / l) * r, c[1] + (dy / l) * r, c[2] + (dz / l) * r); nor.push(dx / l, dy / l, dz / l);
    }
    const nu = U.length;
    for (let j = 0; j < V.length - 1; j++) for (let i = 0; i < nu - 1; i++) {
      const a = base + j * nu + i, b = a + 1, cc = a + nu, dd = cc + 1;
      if (sg > 0) idx.push(a, b, dd, a, dd, cc); else idx.push(a, dd, b, a, cc, dd);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

// (v58, Christmas edition) A thing that is carried, thrown or has only just been put down: no snow lies on it (gfx.js, SNOW_F).
export const bare = (g) => (__XMAS__ ? g.setAttribute('aTint', new Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(-1), 1)) : g);

export class GB {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.mat = []; this.tint = []; this.idx = []; this.vc = 0; this.hasMat = false; this.hasTint = false; }

  // o = { x, y, z, rx, ry, rz, sx, sy, sz, m }
  add(geo, color, o = {}) {
    _p.set(o.x || 0, o.y || 0, o.z || 0);
    _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ'));
    _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
    _m.compose(_p, _q, _s);
    _n.getNormalMatrix(_m);
    _c.set(color);
    const m = o.m || 0, tn = o.t || 0;
    if (m) this.hasMat = true;
    if (tn) this.hasTint = true;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const p = geo.attributes.position, n = geo.attributes.normal;
    const flip = _s.x * _s.y * _s.z < 0;
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(_m); this.pos.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(n, i).applyMatrix3(_n).normalize(); this.nor.push(_v.x, _v.y, _v.z);
      this.col.push(_c.r, _c.g, _c.b);
      this.mat.push(m); this.tint.push(tn);
    }
    if (geo.index) {
      const ix = geo.index;
      for (let i = 0; i < ix.count; i += 3) {
        const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2);
        if (flip) this.idx.push(a + this.vc, c + this.vc, b + this.vc); else this.idx.push(a + this.vc, b + this.vc, c + this.vc);
      }
    } else for (let i = 0; i < p.count; i += 3) {
      if (flip) this.idx.push(i + this.vc, i + 2 + this.vc, i + 1 + this.vc); else this.idx.push(i + this.vc, i + 1 + this.vc, i + 2 + this.vc);
    }
    this.vc += p.count;
    geo.dispose();
    return this;
  }
  box(w, h, d, color, o) { return this.add(new BoxGeometry(w, h, d), color, o); }
  // bevelled box: r = edge radius, seg = rounding steps (1 = chamfer with smooth normals)
  rbox(w, h, d, r, color, o, seg = 1) { return this.add(roundedBox(w, h, d, r, seg), color, o); }
  tube(pts, r, color, o, seg = 12, rs = 8, closed = false) { return this.add(new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(p[0], p[1], p[2]))), seg, r, rs, closed), color, o); }
  cyl(rt, rb, h, color, o, seg = 8, open = false) { return this.add(new CylinderGeometry(rt, rb, h, seg, 1, open), color, o); }
  cone(r, h, color, o, seg = 8) { return this.add(new ConeGeometry(r, h, seg), color, o); }
  sphere(r, color, o, ws = 10, hs = 7) { return this.add(new SphereGeometry(r, ws, hs), color, o); }
  ico(r, color, o, detail = 1) { return this.add(new IcosahedronGeometry(r, detail), color, o); }
  capsule(r, len, color, o, cs = 4, rs = 8) { return this.add(new CapsuleGeometry(r, len, cs, rs), color, o); }
  torus(R, r, color, o, rs = 6, ts = 14, arc = Math.PI * 2) { return this.add(new TorusGeometry(R, r, rs, ts, arc), color, o); }
  lathe(pts, color, o, seg = 12, ...arc) { return this.add(new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), seg, ...arc), color, o); }
  // Extrude a 2D outline drawn in the (z, y) side profile, `width` across x, centred.
  ext(pts, width, color, o = {}, bevel = 0.04, curve = 6) {
    const sh = new Shape(); pts.forEach(([a, b], i) => (i ? sh.lineTo(a, b) : sh.moveTo(a, b)));
    const g = new ExtrudeGeometry(sh, { depth: Math.max(0.001, width - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: curve });
    g.translate(0, 0, -(width - bevel * 2) / 2);
    g.rotateY(-Math.PI / 2);
    return this.add(g, color, o);
  }
  // Raw flat-shaded triangles (list of [x,y,z] triples, counter-clockwise = outward).
  tris(list, color, o) {
    const g = new BufferGeometry();
    const v = [];
    for (const p of list) v.push(p[0], p[1], p[2]);
    g.setAttribute('position', new Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return this.add(g, color, o);
  }
  // Triangular prism (gable roof / wedge). Cross-section in the x-y plane (base on y = 0), extruded along z.
  prism(w, h, d, color, o, peak = 0) {
    const hw = w / 2, hd = d / 2;
    const A0 = [-hw, 0, hd], B0 = [hw, 0, hd], C0 = [peak, h, hd];
    const A1 = [-hw, 0, -hd], B1 = [hw, 0, -hd], C1 = [peak, h, -hd];
    return this.tris([A0, B0, C0, B1, A1, C1, A1, A0, C0, A1, C0, C1, B0, B1, C1, B0, C1, C0, A0, A1, B1, A0, B1, B0], color, o);
  }
  merge(other, ox = 0, oz = 0, oy = 0) {
    const off = this.vc;
    for (let i = 0; i < other.pos.length; i += 3) { this.pos.push(other.pos[i] + ox, other.pos[i + 1] + oy, other.pos[i + 2] + oz); }
    for (let i = 0; i < other.nor.length; i++) { this.nor.push(other.nor[i]); this.col.push(other.col[i]); }
    for (let i = 0; i < other.mat.length; i++) this.mat.push(other.mat[i]);
    for (let i = 0; i < other.vc; i++) this.tint.push(other.tint[i] || 0);
    if (other.hasMat) this.hasMat = true;
    if (other.hasTint) this.hasTint = true;
    for (const i of other.idx) this.idx.push(i + off);
    this.vc += other.vc;
    return this;
  }
  // (v57, Christmas edition) What has been added since there were n vertices is under a roof: no snow lies on it (gfx.js, SNOW_F).
  dry(n) { if (__XMAS__) { this.tint.fill(-1, n); this.hasTint = true; } return this; }
  // Rotate/translate everything added so far (around the origin, y axis).
  transform(ry = 0, ox = 0, oz = 0, oy = 0) {
    const c = Math.cos(ry), s = Math.sin(ry);
    for (let i = 0; i < this.pos.length; i += 3) {
      const x = this.pos[i], z = this.pos[i + 2];
      this.pos[i] = x * c + z * s + ox; this.pos[i + 2] = -x * s + z * c + oz; this.pos[i + 1] += oy;
      const nx = this.nor[i], nz = this.nor[i + 2];
      this.nor[i] = nx * c + nz * s; this.nor[i + 2] = -nx * s + nz * c;
    }
    return this;
  }
  get empty() { return this.vc === 0; }
  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    if (this.hasMat) g.setAttribute('aMat', new Float32BufferAttribute(this.mat, 1));
    if (this.hasTint) g.setAttribute('aTint', new Float32BufferAttribute(this.tint, 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

// (v55) A plate th thick with a bevel all round, laid on a surface P(u -1..1 across, v 0..1 along) that gives [a point, the way
// out]: the armour of the Royals and of the small rats. o.back: closed behind as well (one that stands clear of the body);
// hide: takes points on the skin where hair has to lie flat under it.
export const off = ([p, n], h) => [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h];
export function plate(g, P, nu, nv, th, col, o, e = 0.08, hide) {
  const top = [], lo = [[], [], []], ed = [], k = 1 - e * 1.6;
  for (let j = 0; j <= nv; j++) { const row = []; for (let i = 0; i <= nu; i++) { const q = P((i / nu * 2 - 1) * (1 - e), 0.5 + (j / nv - 0.5) * k); row.push(off(q, th)); if (hide && (i + j) % 2 === 0) hide.push(...q[0], 0.0036); } top.push(row); }
  for (let i = 0; i < nu; i++) ed.push([i / nu * 2 - 1, 0]); for (let j = 0; j < nv; j++) ed.push([1, j / nv]); for (let i = nu; i > 0; i--) ed.push([i / nu * 2 - 1, 1]); for (let j = nv; j >= 0; j--) ed.push([-1, j / nv]);
  for (const [u, v] of ed) { const q = P(u, v); lo[0].push(off(P(u * (1 - e), 0.5 + (v - 0.5) * k), th)); lo[1].push(off(q, th * 0.45)); lo[2].push(off(q, o.back ? -th * 0.45 : -0.015)); }
  // which way round its faces go: the first sheet's must look the way out
  const n = P(0, 0.5)[1], q = top[nv >> 1], a = q[nu >> 1], b = q[(nu >> 1) + 1], c = top[(nv >> 1) + 1][nu >> 1], x = b.map((w, i) => w - a[i]), y = c.map((w, i) => w - a[i]);
  const fl = (x[1] * y[2] - x[2] * y[1]) * n[0] + (x[2] * y[0] - x[0] * y[2]) * n[1] + (x[0] * y[1] - x[1] * y[0]) * n[2] < 0;
  const sheet = (rows, flip) => {
    const W = rows[0].length, m = new BufferGeometry(), ix = []; m.setAttribute('position', new Float32BufferAttribute(rows.flat(2), 3));
    for (let j = 1; j < rows.length; j++) for (let i = 1; i < W; i++) { const t = (j - 1) * W + i - 1, r = t + 1, d = t + W, f = d + 1; flip ? ix.push(t, d, r, r, d, f) : ix.push(t, r, d, r, f, d); }
    m.setIndex(ix); g.add(m, col, o);
  };
  sheet(top, fl); sheet([lo[0], lo[1]], !fl); sheet([lo[1], lo[2]], !fl); if (o.back) sheet(top, !fl);
  return g;
}
