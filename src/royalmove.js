// (v52) How the royal family moves. As with Purr (purr.js), everything starts from where a body really went this frame: the
// gait's clock runs on distance, planted feet stay planted, knees and elbows are solved from the feet and hands up, the head
// looks at Purr, tails and capes are simulated. Every attack is a pose the limbs reach for, with its follow-through.
import { Vector3, Quaternion, Euler } from 'three';
import { step } from './purr.js';
import { angDiff, clamp, damp, rand } from './util.js';
import { ss, sat } from './sdf.js';
const { sin, cos, abs, hypot, PI, max, min, atan2 } = Math;
const V = [0, 1, 2, 3, 4, 5].map(() => new Vector3()), H = [new Vector3(), new Vector3()], VP = new Vector3(), QA = new Quaternion(), QH = new Quaternion(), EU = new Euler(), FWD = new Vector3(0, 0, 1), BACK = new Vector3(0, 0, -1), PV = [0, 0];
const fr = (x) => x - Math.floor(x), sm = (x) => { x = sat(x); return x * x * (3 - 2 * x); }, lerp = (a, b, k) => a + (b - a) * k;
const THROW = /^(hurl|w_flea|w_crackers|w_trap)$/;

// b: the Royal (royals.js); y: how high its feet are off the floor (climbing out, leaping, burrowing)
export function poseRoyal(G, b, dt, y) {
  const R = b.m, S = R.st, sk = R.sk, t = G.time, p = G.purr, SC = R.root.scale.x, B = R.b, j = B.j, quad = R.quad;
  // where it really went
  let vx = 0, vz = 0; if (!S.fresh && dt > 1e-4) { vx = (b.x - S.x) / dt; vz = (b.z - S.z) / dt; if (vx * vx + vz * vz > 40 * 40) { vx = vz = 0; S.fresh = 1; } } S.x = b.x; S.z = b.z;
  S.vx = damp(S.vx, vx, 14, dt); S.vz = damp(S.vz, vz, 14, dt);
  const a = b.act, ak = a ? a.kind : '', st = a ? a.step : '', k = a ? min(1, a.t / max(0.01, a.T)) : 0;
  if (a !== S.ref) { S.ref = a; if (ak !== S.act) { S.prev = S.act; S.act = ak; S.at = 0; } } S.at += dt;
  const rec = ak === 'recover' || !ak ? S.prev : '', ra = S.at; // the move just finished, and how long ago
  const sp = hypot(S.vx, S.vz), dying = b.state === 'dying', cy = cos(b.yaw), sy = sin(b.yaw);
  let lz = S.vx * sy + S.vz * cy, lx = S.vx * cy - S.vz * sy; const sl = hypot(lx, lz) || 1; lx /= sl; lz /= sl; if (sl < 0.2) { lx = 0; lz = 1; }
  const air = (ak === 'pounce' || ak === 'leap') && st === 'air', hop = !!b.hop || (ak === 'quake' && k < 1), climb = b.state === 'arrive' && b.from ? 1 - min(1, b.t / 1.6) : 0;
  const moving = sp > 0.35 && !air && !b.hop && !dying && climb < 0.02, yawR = S.fresh ? 0 : clamp(angDiff(S.yaw ?? b.yaw, b.yaw) / max(dt, 1e-3), -8, 8); S.yaw = b.yaw;
  S.amp = damp(S.amp, moving ? 1 : 0, moving ? 10 : 8, dt); const A = S.amp, turn = A < 0.4 && !air && !dying ? min(1, abs(yawR) * 0.45) * (1 - A) : 0, A1 = max(A, turn);
  const run4 = quad ? 0 : ak === 'charge' ? (st === 'wind' ? 0.85 : 1) : b.state === 'leave' || b.flee || b.den || b.hop ? 1 : 0; // on two legs, but down on all fours to charge, run or leap over something
  S.q = damp(S.q, run4, run4 ? 9 : 5, dt); const q = sm(S.q); S.u = damp(S.u, dying ? 0 : b.u || 0, 8, dt); const u = S.u * (1 - q);
  const L = quad ? 0.62 * B.leg : 0.92 * B.leg, sv = sp / SC, str = quad || q > 0.5 ? 0.95 * B.leg + 0.3 * sv : 1.0 * B.leg + 0.27 * sv, rmax = quad ? 0.6 * B.leg : lerp(0.86, 0.8, q) * B.leg, reach = min(rmax, str * 0.62), duty = clamp(reach / str, 0.16, 0.62);
  S.ph = fr(S.ph + ((sv * A + turn * 0.9) * dt) / str); const F = S.ph, C2 = 2 * PI;
  // breath, blinks, glances, ears, jaw
  const hot = b.phase >= 3 || ak === 'charge', br = sin(t * (hot ? 5.2 : A > 0.5 ? 4 : 2.2) + (b.child || 0)), live = !dying && ak !== 'stun';
  S.blink -= dt; if (S.blink < 0) S.blink = rand(2, 6); const bl = dying ? sm(b.t * 1.5) : S.blink < 0.18 ? sin((S.blink / 0.18) * PI) : ak === 'stun' ? 0.45 + 0.3 * sin(t * 3) : 0;
  let ly = 0, lp = 0; const near = p.layer === b.layer && live, dx = p.x - b.x, dz = p.z - b.z, dP = hypot(dx, dz) || 1;
  if (near && dP < 26) { ly = clamp(angDiff(b.yaw, atan2(dx, dz)), -1.05, 1.05); lp = clamp(atan2((quad ? 1 : 1.7) * SC - 0.8 - p.py, dP + 0.6), -0.3, 0.75); } else if (live) { ly = sin(t * 0.7 + (b.child || 0)) * 0.5; lp = sin(t * 0.43) * 0.12; }
  const bite = b.cd && b.cd.bite > 0.75 && b.cd.bite <= 1.2 && b.state === 'fight' ? 1 - (b.cd.bite - 0.75) / 0.45 : -1, lunge = bite >= 0 ? sin(min(1, bite * 1.6) * PI) : 0; // a bite: the head darts out, the jaws snap
  const cur = G.ui && G.ui.cur, talk = cur && cur.who === b.B.name ? 0.28 + 0.24 * sin(t * 17) + 0.12 * sin(t * 29) : 0;
  let jaw = talk + lunge * (bite < 0.35 ? 0.9 : 0.1) + (hot ? 0.12 + 0.05 * br : 0.02); S.hit = max(0, S.hit - dt * 4); if (b.hitT > (S.ht || 0)) S.hit = 1; S.ht = b.hitT;
  if (ak === 'roar' || ak === 'screech' || (ak === 'rain' && st === 'wind') || (rec === 'screech' && ra < 0.35)) jaw = 1; else if (ak === 'spray' || air) jaw = 0.75; else if (ak === 'slam' || ak === 'charge') jaw = 0.4; else if ((rec === 'slam' || rec === 'leap') && ra < 0.3) jaw = 0.85; if (dying) jaw = 0.55;
  S.jaw = damp(S.jaw, sat(jaw), 18, dt);
  // below, a canal's floor lies 0.36 m under the walkways: the body sinks as it wades, and each foot finds its own floor
  const flo = b.layer === 'sewer' ? (x, z) => (G.sew.inCanal(x, z) ? -0.36 : 0) : () => 0, y0 = y, fl0 = flo(b.x, b.z);
  S.wd = S.fresh ? fl0 : damp(S.wd, fl0, 7, dt); y += S.wd; R.root.position.y = y; S.wet.length = 0;
  const foot = (i, v, g) => {
    if (climb || abs(y0) > 0.01) return;
    const wx = b.x + (v.x * cy + v.z * sy) * SC, wz = b.z + (v.z * cy - v.x * sy) * SC, f = flo(wx, wz), F1 = S.gf;
    F1[i] = S.fresh ? f : damp(F1[i], f, 16, dt); v.y += (F1[i] - y) / SC;
    if (f < 0 && g) S.wet.push(wx, wz);
    if (S.pl[i] !== g) { S.pl[i] = g; if (g && f < 0 && sp > 0.8) { G.combat.burst(wx, -0.24, wz, 0xa8dcc0, 4, 'sewer', 1.7, -0.27); G.S.splash(); } }
  };
  R.root.rotation.y = b.yaw; R.rig.rotation.set(0, 0, 0); R.rig.position.set(0, 0, 0);
  (quad ? poseFour : poseTwo)(G, b, { R, S, sk, t, SC, B, j, a, ak, st, k, rec, ra, lx, lz, A, A1, turn, q, u, F, C2, reach, duty, str, sp, sv, br, ly, lp, lunge, air, hop, climb, dying, yawR, L, y, dt, live, hot, foot });

  // ears and jaw ride on the head
  S.earT -= dt; if (S.earT <= 0) { S.earT = rand(1, 4); S.earK = Math.random() < 0.35 ? 3 : Math.random() < 0.5 ? 1 : 2; S.earA = 0.3; } S.earA = max(0, S.earA - dt); const fl = S.earA > 0 ? sin(((0.3 - S.earA) / 0.3) * PI) * 0.4 : 0, pin = ak && ak !== 'recover' || S.hit > 0.2 ? 0.7 : 0;
  for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, e = (S.ear[i] = damp(S.ear[i], pin + (S.earK & (i + 1) ? fl : 0), 14, dt)), n = i ? 'earR' : 'earL'; sk.r(n, -e * 0.7, -s * e * 0.45, -s * e * 0.35); sk.one(sk.id[n]); }
  sk.r('jaw', -0.13 + S.jaw * 0.62, 0, 0); sk.one(sk.id.jaw);
  if (S.fresh) { R.tail.fresh = true; for (const c of R.cloths) c.fresh = true; }
  // the tail drags behind with a life of its own; it lashes, or swings out stiff in a sweep
  const root = { x: b.x, y, z: b.z, yaw: b.yaw + R.rig.rotation.y, s: SC, flo: climb || y0 < 0 ? () => min(0, y) : flo }, swp = ak === 'sweep' || (b.cd && b.cd.whip > 1.25 && quad), hp = quad ? -0.95 * S.u : 0.25 * (1 - S.q) + 1.3 * S.q; S.sw = damp(S.sw || 0, swp ? 1 : 0, 9, dt); R.tail.o.stiff = 0.045 + 0.4 * S.sw; R.tail.o.grav = 9 * (1 - 0.95 * S.sw);
  R.tail.step(dt, root, (i) => { const w = sin(t * (S.sw > 0.3 ? 15 : ak ? 4.2 : 2.1) - i * 0.8 + (b.child || 0) * 2) * (S.sw > 0.3 && quad ? 0.5 : 0.1 + 0.05 * i); PV[0] = i === 0 ? (quad ? 0.1 : 0.5) - hp + 0.1 : i < 3 ? 0.1 * (1 - S.sw) : -0.02; PV[1] = w; return PV; }, y0 > 0.3 ? () => -9 : root.flo);
  sk.push();
  for (const c of R.cloths) c.step(dt, root, (x, o) => c.pin(x, sk, o));
  // eyes: embers that flare when it means business
  const base = b.hitT > 0 ? 3.2 : ak === 'stun' ? 0.35 : a && a.danger ? 2.4 : 1.25;
  R.eye.uLid.value.set(bl, live ? 0.75 + (a && a.danger ? 0.35 : 0) : -0.2, 0.35 + 0.3 * G.R.winBoost, base); R.eye.uLook.value.set(-0.1 + clamp(ly * 0.12, -0.1, 0.1), clamp(-lp * 0.25, -0.18, 0.12));
  S.fresh = 0;
}
// set the head where it should look, the neck sharing the way (after the spine is in place)
function headTo(sk, x, y, z, nk = 0.5) { const h = sk.id.head, n = sk.id.neck, c = sk.id.chest; QH.setFromEuler(EU.set(x, y, z, 'YXZ')); sk.one(n); sk.Q[n].slerpQuaternions(sk.Q[c], QH, nk); sk.one1(h); sk.Q[h].copy(QH); }
// a leg down to where its foot goes: ball of the foot at v (root space), heel up by `heel`
function leg(sk, i, v, heel, s, uf, out = 0.12, toe = 0) {
  const h = i + 2; QA.setFromEuler(EU.set(heel, s * out, 0, 'YXZ')); V[5].copy(sk.P[h]).sub(sk.P[h + 1]); V[5].x = 0; V[5].applyQuaternion(QA).add(v); if (uf) sk.unfold(i, V[5], uf, V[5].y - v.y + 0.07);
  sk.ik(i, V[5], VP.set(s * 0.22, 0.1, 1).normalize(), FWD); sk.Q[h].copy(QA); sk.one1(h + 1); sk.Q[h + 1].setFromEuler(EU.set(toe, s * out, 0, 'YXZ'));
}
function arm(sk, i, v, px, py, pz, curl, s) { sk.one(i); sk.ik(i, v, VP.set(s * px, py, pz).normalize(), BACK); const h = i + 2; sk.Q[h].copy(sk.Q[i + 1]); QA.setFromEuler(EU.set(-curl, 0, 0)); sk.Q[h].multiply(QA); }

// ---------------------------------------------------------------- on two legs
function poseTwo(G, b, o) {
  const { R, S, sk, t, SC, B, j, a, ak, st, k, rec, ra, lx, lz, A, A1, turn, q, u, F, C2, reach, duty, br, ly, lp, lunge, air, hop, climb, dying, yawR, L, y, live, hot, foot } = o, id = sk.id;
  const midL = C2 * 2 * (F - duty / 2), bob = -cos(midL) * 0.028 * L * A * (1 - q), T0 = B.torso;
  // how the body carries this move: pitch (forward +), twist, crouch (0..1), sink
  let pitch = lerp(0.56, 0.1, u), twist = 0, crouch = 0.16 * (1 - u), sideR = 0, hl = 0;
  const strike = (rec === 'slam' || rec === 'leap' || rec === 'quake') ? 1 - ss(0.28, 0.55, ra) : 0, thr = THROW.test(rec) ? 1 - ss(0.2, 0.45, ra) : 0, kk = sm(k);
  if (ak === 'slam') { pitch = lerp(pitch, -0.3, kk); crouch = 0.1 * kk; hl = -0.35 * kk; }
  else if (ak === 'quake') { pitch = lerp(0.15, -0.15, sin(k * PI)); crouch = 0.55 * (1 - sin(k * PI)); }
  else if (ak === 'roar') { pitch = -0.22; hl = -0.45; twist = sin(t * 31) * 0.02; }
  else if (ak === 'hurl' || ak === 'w_flea' || (ak === 'w_crackers' && a.tr < 2)) { pitch = lerp(pitch, -0.12, kk); twist = -0.55 * kk; }
  else if (ak === 'w_trap') { pitch = 0.42; twist = -0.45 * kk; crouch = 0.3 * kk; }
  else if (ak === 'grab') { pitch = st === 'hold' ? 0.05 : lerp(pitch, 0.5, kk); twist = st === 'hold' ? 0 : 0.45 * kk; crouch = st === 'hold' ? 0 : 0.25 * kk; }
  else if (ak === 'sweep') { pitch = 0.6; crouch = 0.45; twist = st === 'wind' ? -0.7 * kk : 0.35; }
  else if (ak === 'leap') { pitch = st === 'wind' ? 0.75 : lerp(0.0, 0.5, k); crouch = st === 'wind' ? 0.8 * kk : 0; }
  else if (ak === 'stun') { pitch = 0.5 + sin(t * 2.3) * 0.1; sideR = sin(t * 3.1) * 0.13; crouch = 0.2; }
  else if (ak === 'w_gun' || ak === 'w_sludge') { pitch = 0.18; twist = -0.32; crouch = 0.18; }
  if (strike) { pitch = lerp(pitch, 0.85, strike); crouch = lerp(crouch, 0.6, strike); }
  if (thr) { pitch = lerp(pitch, 0.5, thr); twist = lerp(twist, 0.6, thr); }
  if (rec === 'w_gun') pitch -= 0.14 * (1 - ss(0, 0.25, ra));
  if (climb) { pitch = lerp(pitch, 0.5, sat(climb * 2)); }
  S.pit = damp(S.pit ?? pitch, pitch, strike || thr ? 26 : 9, o.dt); S.tw = damp(S.tw || 0, twist, thr ? 24 : 9, o.dt); S.cr = damp(S.cr || 0, crouch, strike ? 26 : 9, o.dt); S.hl = damp(S.hl || 0, hl, 10, o.dt);
  const fall = dying ? sm(b.t / 0.55) : 0, tip = dying ? sm((b.t - 0.35) / 0.65) : 0;
  const pit = S.pit * (1 - q) + q * 0 + fall * 0.4 - S.hit * 0.12, tw = S.tw * (1 - q), walkTw = sin(C2 * F) * 0.2 * A * lz * (1 - q), flex = cos(C2 * (F - 0.87)) * A * q;
  const hy0 = j.hy + 0.05, hipY = lerp(hy0 - 0.05 * A - S.cr * 0.34 * L, 0.72 * B.leg + 0.02, q) + bob - cos(C2 * 2 * (F - 0.12)) * 0.03 * A * q - fall * 0.42 * L + br * 0.004;
  sk.o[0].set(0, hipY - sk.P[0].y, -0.05 * S.pit * (1 - q) - 0.24 * T0 * q);
  const roll = sin(C2 * (F - duty / 2) + PI / 2) * 0.09 * A * (1 - q) + sideR;
  sk.r('hips', pit * 0.32 + q * (1.36 - 0.2 * flex), tw * 0.3 + walkTw, roll);
  sk.r('belly', pit * 0.36 + q * (0.06 + 0.2 * flex), tw * 0.32 - walkTw * 0.8, -roll * 0.8 + S.hit * 0.06);
  sk.r('chest', pit * 0.36 + q * (0.04 + 0.18 * flex) + br * 0.018, tw * 0.38 - walkTw * 0.9, -roll * 0.6);
  sk.fk();
  headTo(sk, lp * (1 - q) + S.hl + pit * 0.12 + lunge * 0.12 + q * 0.12 + fall * 0.5 + S.hit * -0.16 + (ak === 'stun' ? 0.35 : 0) + sin(midL) * 0.025 * A, ly * (ak === 'charge' ? 0.3 : 0.85) + tw * 0.4, -roll * 0.3 + (ak === 'stun' ? sin(t * 2.7) * 0.25 : 0) + (ak === 'roar' ? sin(t * 27) * 0.03 : 0), 0.45);
  if (lunge > 0.01) for (const n of ['neck', 'head']) { const i = id[n]; sk.T[i].add(V[4].set(0, -0.04, n === 'head' ? 0.2 : 0.08).multiplyScalar(lunge)); }
  // legs
  const gait = sat(o.sv / 5), oH = [0, lerp(0.5, 0.12, q * gait)], oF = [lerp(0.5, 0.46, q * gait), lerp(0, 0.58, q * gait)], lift = (0.16 + 0.05 * sat(o.sv / 4)) * L;
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, n = id[i ? 'lTR' : 'lTL'], w = step(F + oH[i], duty), e = w.a * A;
    V[0].set(s * (j.BA[0] * (1 - 0.18 * A) + 0.05 * S.cr) + lx * reach * e, 0.055 + w.y * lift * A1, lerp(j.BA[2] - 0.02 + (i ? -0.1 : 0.1) * (0.4 + u) * (1 - A), sk.o[0].z + 0.16, q) + lz * reach * e);
    let heel = w.h * (0.62 * A + 0.2 * turn) * (0.4 + 0.6 * lz) + 0.35 * q * A + 0.25 * S.cr;
    if (air) { V[0].set(s * 0.26, lerp(0.02, 0.32, sm(k * 1.4)), lerp(-0.55, 0.42, sm(k))); heel = lerp(1.2, -0.1, k); } else if (hop && b.hop) { V[0].y += 0.2; heel = 0.8; } else if (ak === 'quake') { V[0].y += 0.22 * sin(k * PI); heel = 0.5 * sin(k * PI); }
    if (climb > 0.3) { V[0].set(s * 0.25, 0.1 + 0.35 * abs(sin(t * 5 + i * 1.6)), 0.12); heel = 0.4; }
    if (dying) { V[0].x += s * 0.1 * fall; V[0].z += (i ? -0.35 : 0.2) * fall; }
    if (ak === 'charge' && st === 'wind') { V[0].z += i ? -0.3 : 0.05 + 0.16 * sin(t * 15); V[0].y += i ? 0 : 0.07 * max(0, cos(t * 15)); }
    foot(i, V[0], w.g); leg(sk, n, V[0], heel, s, w.g || air || dying || climb > 0.3 ? 0 : lerp(0.42, 0.58, q) * A);
  }
  // arms: hanging and swinging; claws up; or whatever the move needs. (H[0] left, H[1] right, the weapon hand)
  const cI = id.chest, up = j.up, sw = j.SH[0], AR = B.arm;
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, n = id[i ? 'aUR' : 'aUL'], h = H[i], sgn = sin(C2 * (F + (i ? 0 : 0.5))) * A;
    // at rest: low and forward; upright: claws up in front of it
    V[1].set(s * (sw + 0.14), up(1.55) - 0.66 * AR + 0.02 * br, 0.2); sk.at(cI, V[1].x, V[1].y, V[1].z, V[1]); V[1].y = max(0.4, V[1].y); V[1].z += sgn * 0.3 * AR + 0.06;
    V[2].set(s * (sw + 0.02), up(1.36) + 0.05 * sin(t * 2.1 + i * 2), 0.5); sk.at(cI, V[2].x, V[2].y, V[2].z, V[2]);
    h.copy(V[1]).lerp(V[2], u * 0.9); let px = 0.7, py = -0.35, pz = -0.7, curl = 0.3, wt = 1;
    const to = (x, yy, z, w = 1) => { V[3].set(x, yy, z); h.lerp(V[3], w); }, C = (x, yy, z, w = 1) => { sk.at(cI, x, yy, z, V[3]); h.lerp(V[3], w); };
    if (q > 0.01) { // on all fours they are front legs
      const w = step(F + oF[i], duty), e = w.a * A; V[3].set(s * 0.3 * B.sh + lx * reach * e, 0.13 + w.y * lift * A, sk.o[0].z + 0.72 * T0 + lz * reach * e); if (q > 0.5) foot(i + 2, V[3], w.g);
      if (ak === 'charge' && st === 'wind' && i) { V[3].z += 0.12 * sin(t * 15); V[3].y += 0.08 * max(0, cos(t * 15)); }
      h.lerp(V[3], q); px = lerp(px, 0.25, q); py = lerp(py, 0, q); pz = -1; curl = lerp(curl, 1.15, q);
    }
    if (ak === 'slam') C(s * 0.26, up(2.35), 0.12 - 0.2 * kk, kk);
    else if (ak === 'quake') C(s * 0.42, up(1.4) + 0.75 * sin(k * PI), 0.4, 1);
    else if (ak === 'roar') { C(s * (sw + 0.5), up(1.18) + 0.02 * sin(t * 33), 0.22, sm(S.at * 5)); curl = 0.9; }
    else if (ak === 'hurl') { if (i) C(-(sw + 0.18), up(1.95), -0.42, kk); else C(sw - 0.1, up(1.42), 0.55, kk); }
    else if (ak === 'w_flea' || (ak === 'w_crackers' && a.tr < 2)) { if (i) C(-(sw + 0.12), up(1.98), -0.3, kk); else C(sw - 0.05, up(1.4), 0.5, kk); }
    else if (ak === 'w_crackers') { if (i) C(-(sw - 0.05), up(2.15), 0.3, kk); }
    else if (ak === 'w_trap') { if (i) C(-(sw + 0.1), up(1.0), -0.35, kk); }
    else if (ak === 'w_gun') { if (i) C(-0.15, up(1.47), 0.62, sm(k * 3)); else C(0.02, up(1.36), 0.66, sm(k * 3)); curl = i ? 0 : 0.5; }
    else if (ak === 'w_sludge') { if (i) C(-0.22, up(1.22), 0.6, st === 'wind' ? kk : 1); else C(0.06, up(1.2), 0.42, 0.8); curl = 0; }
    else if (ak === 'grab') { if (st === 'hold') { to(s * 0.2, (0.85 / SC) * lerp(0.85, 1.15, k) + 0.34 - y / SC, 1.05 / SC, 1); curl = 0.8; } else if (i) to(-0.05, 0.75, 1.3, kk); }
    else if (ak === 'sweep') C(s * (sw + 0.35), up(1.3), st === 'wind' ? 0.1 : -0.1, 0.9);
    else if (ak === 'leap') { if (st === 'wind') to(s * 0.55, 0.45, -0.25, kk); else C(s * 0.4, up(lerp(2.2, 1.5, k)), lerp(0.1, 0.65, k), 1); }
    else if (ak === 'stun') C(s * (sw + 0.05), up(0.98) + 0.03 * sin(t * 2 + i), 0.18, 0.8);
    if (strike) { to(s * 0.34, 0.16, 0.95 * AR, strike); curl = 0.9; }
    if (thr && i) C(-0.02, up(1.05), 0.85, thr);
    if (rec === 'grab' && ra < 0.3) C(s * 0.25, up(1.75), 0.75, 1 - ra / 0.3);
    if (rec === 'w_gun' && ra < 0.25 && i) C(-0.2, up(1.62), 0.5, 1 - ra / 0.25);
    if (climb > 0.05) { to(s * 0.62, max(0.2, -y / SC + 0.1), 0.42, sat(climb * 4)); curl = 1.2; }
    if (dying) { to(s * 0.55, 0.16, 0.5, fall); }
    // (hands move quickly but never jump)
    const pr = S.w[i] || (S.w[i] = h.clone()); if (S.fresh || q > 0.5) pr.copy(h); else pr.lerp(h, 1 - Math.exp(-(strike || thr || ak === 'grab' ? 34 : 15) * o.dt)); h.copy(pr);
    arm(sk, n, h, px, py, pz, curl, s);
  }
  if (tip) { R.rig.rotation.z = tip * 1.35; R.rig.position.y = tip * 0.42; }
  if (ak === 'sweep' && st === 'spin') R.rig.rotation.y = sm(k) * C2; // a full turn, tail out
}

// ---------------------------------------------------------------- on four legs
function poseFour(G, b, o) {
  const { R, S, sk, t, SC, B, j, a, ak, st, k, rec, ra, lx, lz, A, A1, turn, u, F, C2, reach, duty, br, ly, lp, lunge, air, climb, dying, yawR, L, y, live, hot, foot } = o, id = sk.id, kk = sm(k);
  const gait = ss(2.6, 6.5, o.sv), oH = [0, lerp(0.5, 0.1, gait)], oF = [lerp(0.5, 0.46, gait), lerp(0, 0.57, gait)], rear = u;
  const crouchW = ak === 'pounce' && st === 'wind' ? kk : ak === 'dash' && st === 'wind' ? kk * 0.8 : 0, land = (rec === 'pounce' || rec === 'burrow') ? 1 - ss(0.1, 0.4, ra) : 0, fall = dying ? sm(b.t / 0.5) : 0, tip = dying ? sm((b.t - 0.25) / 0.6) : 0;
  const flex = air ? lerp(-1, 0.8, sm(k * 1.5 - 0.4)) : cos(C2 * (F - 0.87)) * A * gait, bob = -cos(C2 * 2 * (F - (gait > 0.5 ? 0.12 : duty / 2))) * (0.014 + 0.018 * gait) * A;
  const dig = ak === 'burrow' && st === 'wind', scream = ak === 'screech' || ak === 'rain' || ak === 'roar', cr = max(crouchW, land, fall * 1.1, dig ? 0.3 : 0), hy = sk.P[0].y;
  S.sideL = damp(S.sideL || 0, clamp(-yawR * 0.05, -0.22, 0.22), 8, o.dt);
  sk.o[0].set(crouchW * sin(t * 22) * 0.025, bob - 0.24 * L * cr + br * 0.004 - 0.03 * A + 0.1 * rear * L, 0.26 * rear + (ak === 'dash' && st === 'strike' ? 0.15 : 0));
  // reared up: the hips tip back over the hind feet and the spine follows; at a run it folds and stretches
  const rr = rear * (scream ? 1.12 : 0.98) + (ak === 'dash' && st === 'strike' ? 0.3 * sin(k * PI) : 0);
  sk.r('hips', -0.72 * rr - 0.2 * flex + 0.1 * crouchW - (climb ? 0.7 * sat(climb * 2) : 0) + (dig ? 0.18 : 0), -yawR * 0.03 + sin(C2 * F) * 0.07 * A * (1 - gait), S.sideL + sin(C2 * F) * 0.05 * A * (1 - gait));
  sk.r('belly', -0.16 * rr + 0.22 * flex + 0.1 * cr + (dig ? 0.16 : 0), yawR * 0.05, -S.sideL * 0.4);
  sk.r('chest', -0.1 * rr + 0.18 * flex + br * 0.014 + (dig ? 0.12 : 0) + S.hit * 0.05, yawR * 0.05 + (ak === 'volley' ? sin(k * PI) * 0.25 : 0), -S.sideL * 0.4 + S.hit * 0.06);
  sk.fk();
  const hx = ak === 'screech' ? -0.55 + sin(t * 38) * 0.03 : ak === 'rain' ? -0.75 : ak === 'roar' ? -0.4 + sin(t * 29) * 0.03 : ak === 'spray' ? 0.22 + sin(t * 22) * 0.05 : ak === 'stun' ? 0.5 : dig ? 0.6 : 0;
  S.hx = damp(S.hx || 0, hx, 12, o.dt);
  headTo(sk, S.hx + (hx ? 0 : lp * 0.9) + 0.06 * A * gait + lunge * 0.1 + fall * 0.5 - S.hit * 0.15, ly * (ak === 'spray' ? 0.2 : 0.9), -S.sideL * 0.5 + (ak === 'stun' ? sin(t * 2.7) * 0.25 : 0), 0.5);
  const thrust = lunge * 0.16 + (ak === 'spray' && st === 'spray' ? 0.1 : 0); if (thrust > 0.01) for (const n of ['neck', 'head']) sk.T[id[n]].add(V[4].set(0, -0.02, n === 'head' ? 1 : 0.45).multiplyScalar(thrust));
  const lift = (0.13 + 0.06 * gait) * L * 1.3, hz = sk.o[0].z;
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, n = id[i ? 'lTR' : 'lTL'], w = step(F + oH[i], duty), e = w.a * A;
    V[0].set(s * (j.BA[0] * (1 - 0.15 * A) + 0.05 * rear) + lx * reach * e, 0.045 + w.y * lift * A1, j.BA[2] + hz * 0.75 + (i ? -0.05 : 0.05) * (1 - A) * (1 + rear) + lz * reach * e);
    let heel = w.h * (0.7 * A + 0.25 * turn) * (0.4 + 0.6 * lz);
    if (air) { V[0].set(s * 0.18, lerp(0.02, 0.2, k), j.BA[2] + lerp(-0.42, 0.35, sm(k * 1.2))); heel = lerp(1.3, 0, k); } else if (b.hop) { V[0].y += 0.15; heel = 0.8; }
    if (climb > 0.3) { V[0].y = 0.1 + 0.2 * abs(sin(t * 5 + i * 1.6)); }
    if (dying) V[0].x += s * 0.1 * fall;
    foot(i, V[0], w.g); leg(sk, n, V[0], heel, s, w.g || air || dying || climb > 0.3 ? 0 : 0.55 * A, 0.14);
  }
  const cI = id.chest;
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, n = id[i ? 'aUR' : 'aUL'], w = step(F + oF[i], duty), e = w.a * A, h = H[i], wr = j.WR; let curl = w.g ? 0 : 0.9 * A, py = 0, px = 0.12, pz = -1;
    sk.o[n].set(0, -0.02 * A + 0.02 * e, 0.05 * e * lz);
    h.set(s * (wr[0] * (1 - 0.12 * A)) + lx * reach * e, 0.085 + w.y * lift * A1, wr[2] + (i ? 0.05 : -0.05) * (1 - A) + 0.12 * crouchW + lz * reach * e); if (rear < 0.6) foot(i + 2, h, w.g);
    if (air) { h.set(s * 0.17, lerp(0.75, 0.12, sm(k * 1.3 - 0.3)), wr[2] + lerp(0.38, 0.32, k)); curl = -0.4; }
    if (dig) { h.z += 0.18 * sin(t * 20 + i * PI); h.y += 0.1 * max(0, cos(t * 20 + i * PI)); }
    // reared: forepaws up before the chest, busy; the right one holds the weapon
    if (rear > 0.01) {
      const y0 = j.SH[1], C = (x, yy, z) => sk.at(cI, x, yy, z, V[3]);
      if (scream) C(s * (0.36 + 0.02 * sin(t * 31 + i)), y0 - 0.02, j.zs + 0.42); else if (ak === 'volley') C(s * 0.2, y0 - lerp(0.36, 0.02, kk), j.zs + lerp(0.12, 0.3, kk)); else if (rec === 'volley' && ra < 0.25) C(s * 0.16, y0 - 0.02 + 0.1 * (ra / 0.25), j.zs + 0.46);
      else if (i && (ak === 'w_gun' || ak === 'w_sludge')) C(-0.1, y0 - 0.02, j.zs + 0.42); else if (i && (ak === 'w_flea' || ak === 'w_crackers')) C(-0.24, y0 - 0.1, j.zs + lerp(0.2, a.tr > 1 && ak === 'w_crackers' ? 0.42 : -0.06, kk)); else if (i && THROW.test(rec) && ra < 0.3) C(-0.08, y0 - 0.12, j.zs + 0.44);
      else C(s * (0.17 + 0.02 * sin(t * 2.3 + i * 2)), y0 - 0.28 + 0.03 * sin(t * 3.1 + i * 2.4), j.zs + 0.24);
      h.lerp(V[3], sat(rear * 1.15)); curl = lerp(curl, i && ak.startsWith('w_') ? 0 : 0.7, rear); px = lerp(px, 0.6, rear);
    }
    if (ak === 'dash' && st === 'strike' && i) { V[3].set(-0.25 + 0.5 * k, 0.7 - 0.5 * k, j.zs + 0.45); h.copy(V[3]); curl = -0.2; }
    if (ak === 'w_trap' && i) { V[3].set(-0.2, 0.3 + 0.1 * kk, j.zs + lerp(0.1, 0.35, kk)); h.lerp(V[3], kk); }
    if (climb > 0.05) { V[3].set(s * 0.32, max(0.1, -y / SC + 0.06), j.zs + 0.2); h.lerp(V[3], sat(climb * 4)); curl = 0; }
    const pr = S.w[i] || (S.w[i] = h.clone()); if (S.fresh || rear < 0.05) pr.copy(h); else pr.lerp(h, 1 - Math.exp(-22 * o.dt)); h.copy(pr);
    // the paw is flat on the ground, or hangs from the wrist
    sk.one(n); sk.ik(n, h, VP.set(s * px, py, pz).normalize(), BACK); const m = n + 2, fl = 1 - sat(rear * 1.3); sk.Q[m].copy(sk.Q[n + 1]); QA.setFromEuler(EU.set(curl * 0.9, 0, 0, 'YXZ')); if (fl > 0 && !air) sk.Q[m].slerp(QA, fl); else sk.Q[m].multiply(QA);
  }
  if (tip) { R.rig.rotation.z = tip * 1.45; R.rig.position.y = tip * 0.24; }
}
