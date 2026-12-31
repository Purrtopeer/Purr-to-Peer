// Keyboard, an invisible dynamic touch thumbstick, HUD buttons and optional Tab mouse-aim.
import { hyp } from './util.js';
import { CAPS } from './config.js';
// (v60, the owner's wish) The keys, which the player can change in the pause hub (KEYS; computers). Always there as well: the arrows (move), Enter
// (build / repair / sewer), Esc (pause), the number pad's 1-5, + and - (zoom), 1-3 for the upgrade cards. (v79, the owner: R builds, a tap on
// Shift switches the radar, F does nothing.)
export const KEYS = {
  up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD', pounce: 'Space', zoomies: 'KeyE', ctx: 'KeyR', bomb: 'KeyQ', i1: 'Digit1', i2: 'Digit2', i3: 'Digit3', i4: 'Digit4', i5: 'Digit5',
  aim: 'Tab', read: 'KeyT', cam: 'KeyC', turnL: 'KeyZ', turnR: 'KeyX', camlock: 'KeyL', hud: 'KeyH', radar: 'ShiftLeft', mute: 'KeyM', pause: 'KeyP',
};
const FIXED = { Enter: 'ctx', NumpadEnter: 'ctx', Escape: 'pause', Equal: 'zoomIn', NumpadAdd: 'zoomIn', Minus: 'zoomOut', NumpadSubtract: 'zoomOut' };
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.move = { x: 0, z: 0 };
    this.joy = { active: false, id: null, x: 0, z: 0, ox: 0, oy: 0 };
    this.mouse = { x: 0, y: 0, inside: false };
    this.mouseAim = false;
    this.canvas = canvas;
    this.onGesture = null;
    this.enabled = true;
    this.camLock = false; // camera lock (set by the game): right-side drags then steer Purr instead of turning the camera

    CAPS.name = (a) => this.name(a);
    this.map = { ...KEYS }; this.cap = {}; // cap: what is written on a key the player has set, as their keyboard says
    // 1-3 also pick upgrade cards on the banner
    const acts = (c) => { const d = /^(?:Digit|Numpad)([1-5])$/.exec(c), a = Object.keys(this.map).filter((k) => this.map[k] === c); if (FIXED[c]) a.push(FIXED[c]); if (d) { if (d[1] < 4) a.push('b' + d[1]); if (c[0] === 'N') a.push('i' + d[1]); } return a; };
    const code = (e) => e.code.replace('ShiftRight', 'ShiftLeft'); // either Shift key
    const PREVENT = new Set(['Space', 'Tab', 'Slash', 'Quote', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
    window.addEventListener('keydown', (e) => {
      // (v52) with Cmd, Ctrl or Alt held it is the browser's or the computer's shortcut (Cmd-R, Ctrl-C), not the game's;
      // and a Mac never says when a letter is let go while Cmd is down, so nothing stays pressed
      const c = code(e); if (!e.repeat) this.tap = 0;
      if (e.metaKey || e.ctrlKey || e.altKey) { this.keys.clear(); return; }
      if (PREVENT.has(c)) e.preventDefault();
      this.gesture();
      this.keys.add(c);
      if (!e.repeat) for (const x of acts(c)) if (x === 'radar' && e.shiftKey) this.tap = e.timeStamp; else this.pressed.add(x);
    }, { passive: false });
    // (v79) the radar on Shift: only a short tap switches it, when the key comes up; holding it (to run, as in other games) or Shift + scroll (tilt) does not
    window.addEventListener('keyup', (e) => { const c = code(e); this.keys.delete(c); if (e.timeStamp - this.tap < 400 && acts(c).includes('radar')) this.pressed.add('radar'); });
    window.addEventListener('blur', () => { this.keys.clear(); this.joyEnd(); this.look = null; });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault()); // no browser menu on a right-click in the game
    canvas.addEventListener('pointermove', (e) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.inside = true; });
    canvas.addEventListener('pointerleave', () => { this.mouse.inside = false; });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.shiftKey) { this.tap = 0; this.tilt += Math.sign(e.deltaY || e.deltaX) * 0.06; return; } // Shift + scroll tilts (trackpads)
      // a sideways swipe (trackpad, Magic Mouse, tilting wheel) turns the camera around Purr
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { this.yawD += Math.max(-0.25, Math.min(0.25, e.deltaX * (e.deltaMode ? 16 : 1) * 0.004)); return; }
      this.pressed.add(e.deltaY > 0 ? 'zoomOut' : 'zoomIn');
    }, { passive: false });
    // Hold the mouse wheel down and drag: up or down tilts the camera (down = more from above), sideways turns it.
    this.tilt = 0; this.tiltOn = false; this.yawD = 0; this.look = null;
    canvas.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }); // no auto-scroll icon
    canvas.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 1) return;
      e.preventDefault(); this.tiltOn = true; this.tiltY = e.clientY; this.tiltX = e.clientX;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.tiltOn) return;
      if (!(e.buttons & 4)) { this.tiltOn = false; return; }
      this.tilt += (e.clientY - this.tiltY) * 0.005; this.yawD -= (e.clientX - this.tiltX) * 0.006;
      this.tiltY = e.clientY; this.tiltX = e.clientX;
    });
    canvas.addEventListener('pointerup', (e) => { if (e.button === 1) this.tiltOn = false; });

    // Dynamic thumbstick (not drawn, so it never covers the view): touch anywhere on the left 55% of the screen, or
    // anywhere at all while the camera is locked. With the camera free, a drag on the right side turns (sideways) and
    // tilts (up/down) it.
    canvas.addEventListener('pointerdown', (e) => {
      this.gesture();
      if (e.pointerType === 'mouse') return;
      if (!this.camLock && e.clientX > window.innerWidth * 0.55) {
        e.preventDefault();
        if (!this.look) { this.look = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } }
        return;
      }
      if (this.joy.active) return;
      e.preventDefault();
      this.joy.active = true; this.joy.id = e.pointerId; this.joy.ox = e.clientX; this.joy.oy = e.clientY; this.joy.x = 0; this.joy.z = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    }, { passive: false });
    canvas.addEventListener('pointermove', (e) => {
      const L = this.look;
      if (L && e.pointerId === L.id) { this.yawD -= (e.clientX - L.x) * 0.009; this.tilt += (e.clientY - L.y) * 0.005; L.x = e.clientX; L.y = e.clientY; return; }
      if (!this.joy.active || e.pointerId !== this.joy.id) return;
      // past the stick's reach the (invisible) centre trails the thumb, so turning back answers at once
      const R = 46, J = this.joy;
      let dx = e.clientX - J.ox, dy = e.clientY - J.oy;
      const d = hyp(dx, dy);
      if (d > R) { J.ox += (dx / d) * (d - R); J.oy += (dy / d) * (d - R); dx = (dx / d) * R; dy = (dy / d) * R; }
      J.x = dx / R; J.z = dy / R;
    });
    const end = (e) => { if (this.look && e.pointerId === this.look.id) this.look = null; if (this.joy.active && e.pointerId === this.joy.id) this.joyEnd(); };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  joyEnd() {
    this.joy.active = false; this.joy.id = null; this.joy.x = 0; this.joy.z = 0;
  }

  // (v60) a key's name on screen: SPACE, R, 1 …
  name(a) { const c = this.map[a]; return this.cap[c] || c.replace(/^(Key|Digit)/, '').replace(/^(Shift).*/, '$1').toUpperCase(); }
  gesture() { if (this.onGesture) this.onGesture(); }
  takeTilt() { const t = this.tilt; this.tilt = 0; return t; }
  takeYaw() { const t = this.yawD; this.yawD = 0; return t; }

  // Wire a HUD button to an action (pointerdown for instant response on touch).
  bind(el, action) {
    if (!el) return;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.gesture(); this.pressed.add(action); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  consume(a) { if (this.pressed.has(a)) { this.pressed.delete(a); return true; } return false; }
  clearPressed() { this.pressed.clear(); this.tilt = 0; this.yawD = 0; }

  update() {
    let x = 0, z = 0;
    const k = this.keys, M = this.map;
    if (k.has(M.left) || k.has('ArrowLeft')) x -= 1;
    if (k.has(M.right) || k.has('ArrowRight')) x += 1;
    if (k.has(M.up) || k.has('ArrowUp')) z -= 1;
    if (k.has(M.down) || k.has('ArrowDown')) z += 1;
    x += this.joy.x; z += this.joy.z;
    const m = hyp(x, z);
    if (m > 1) { x /= m; z /= m; }
    if (m < 0.12) { x = 0; z = 0; }
    // screen-relative input -> world (the camera is yawed for the diagonal 3/4 view)
    const c = Math.cos(this.yaw || 0), s = Math.sin(this.yaw || 0);
    const wx = x * c + z * s, wz = -x * s + z * c;
    this.move.x = this.enabled ? wx : 0; this.move.z = this.enabled ? wz : 0;
  }
}
