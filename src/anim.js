// The four procedural animation helpers from the spec. Every moving part in the
// game is driven through these; no animation files exist.
import { Color } from 'three';
import { hyp } from './util.js';
let T = 0;
export const setAnimTime = (t) => { T = t; };
export const animTime = () => T;

// 1. oscillate(part, axis, speed, amp): idle breathing, strides, sway, beacon spin.
//    mode 'rot' (default) writes rotation[axis]; 'pos' writes position[axis] around base.
export function oscillate(part, axis, speed, amp, phase = 0, base = 0, mode = 'rot') {
  const v = base + Math.sin(T * speed + phase) * amp;
  if (mode === 'pos') part.position[axis] = v; else part.rotation[axis] = v;
  return v;
}

// 2. squashStretch(mesh, amount, speed): volume-preserving squash (amount < 0) or stretch (> 0).
//    speed > 0 oscillates; speed = 0 applies the amount directly (one-shot poses).
export function squashStretch(mesh, amount, speed = 0, base = 1, phase = 0) {
  const a = speed > 0 ? Math.sin(T * speed + phase) * amount : amount;
  const sy = 1 + a;
  const sxz = 1 / Math.sqrt(Math.max(0.2, sy));
  mesh.scale.set(base * sxz, base * sy, base * sxz);
}

// 3. recoilTilt(mesh, dir, amount): tilts away from a hit direction (dir = {x, z}).
export function recoilTilt(mesh, dir, amount) {
  const l = hyp(dir.x, dir.z) || 1;
  mesh.rotation.x = (dir.z / l) * amount;
  mesh.rotation.z = (-dir.x / l) * amount;
}

// 4. emissivePulse(mat, color, freq): glowing parts, arcs, beacons, sky ramps.
const tmp = new Color();
export function emissivePulse(mat, color, freq, min = 0.45, max = 1, phase = 0) {
  const k = min + (max - min) * (0.5 + 0.5 * Math.sin(T * freq * Math.PI * 2 + phase));
  tmp.set(color).multiplyScalar(k);
  if (mat.emissive) mat.emissive.copy(tmp); else mat.color.copy(tmp);
  return k;
}
