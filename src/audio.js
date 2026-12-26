// Procedural Web Audio synth: every sound is generated at runtime (no audio files).
// v21: layered voices (a body, a transient and a tail per sound), soft distortion for the big ones, two kinds of
// noise (white and a deep brown rumble), and a generated reverb that is short in the streets and long in the sewers.
// v59: most sounds are now calculated sample by sample (takes.js), chosen by the owner on the sounds page (tools/sounds/README.txt).
import { kit } from './takes.js';
export class Sound {
  constructor() {
    this.ctx = null; this.master = null; this.muted = false; this.vol = 0.6; this.last = {}; this.purrNode = null; this.amb = 0; this.space = '';
    this.owlT = 14; this.groanT = 20;
    this.load();
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = this.ctx = new AC();
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
      this.master = c.createGain();
      this.master.gain.value = this.muted ? 0 : this.vol;
      // (v59) warmer: more body, softer highs, and loud peaks bent round instead of cut
      const eq = (type, f, g) => { const q = c.createBiquadFilter(); q.type = type; q.frequency.value = f; q.gain.value = g; return q; }, half = c.createGain(), soft = c.createWaveShaper(), k = new Float32Array(1025);
      for (let i = 0; i < 1025; i++) k[i] = (Math.tanh((i / 512 - 1) * 2.2 + 0.12) - Math.tanh(0.12)) / 1.1;
      half.gain.value = 0.5; soft.curve = k;
      this.master.connect(eq('lowshelf', 230, 2.5)).connect(eq('highshelf', 3600, -4.5)).connect(half).connect(soft).connect(comp).connect(c.destination);
      this.clear = c.createGain(); this.clear.gain.value = this.master.gain.value; this.clear.connect(comp); // the way out past all that, for the sounds the owner kept as they were
      const sr = c.sampleRate, mk = (len) => c.createBuffer(1, Math.floor(sr * len), sr);
      this.noiseBuf = mk(1); const w = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
      this.brownBuf = mk(2); const b = this.brownBuf.getChannelData(0); // deep rumble: integrated noise
      let y = 0;
      for (let i = 0; i < b.length; i++) { y = (y + 0.02 * (Math.random() * 2 - 1)) / 1.02; b[i] = y * 3.5; }
      // soft-clip curve for growls, roars and blasts
      this.curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = (i / 511.5 - 1) * 3; this.curve[i] = Math.tanh(x) / Math.tanh(3); }
      // reverb: a send bus into a convolver with a generated room
      this.verb = c.createConvolver();
      this.wet = c.createGain(); this.wet.gain.value = 0.55;
      this.verb.connect(this.wet).connect(this.master);
      this.irs = { street: this.room(1.3, 3.4, 0.02), sewer: this.room(2.6, 1.9, 0.045) };
      this.setSpace('street');
    }
    this.sleep(false);
  }
  // (v52) a hidden tab makes no sound (its clock stands still too). Back again it goes on: also on the next touch, since
  // an iPhone leaves the sound 'interrupted' after a call or a look at another app, and only a touch may restart it
  sleep(on) { const c = this.ctx; if (c && (on ? c.state === 'running' : c.state !== 'running')) (on ? c.suspend() : c.resume()).catch(() => {}); }
  room(len, decay, pre) { // (v59) as in a real street: walls keep the highs, so the tail darkens as it fades, and the first echoes are soft
    const c = this.ctx, sr = c.sampleRate, n = Math.floor(sr * len), buf = c.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let y = 0;
      for (let i = 0; i < n; i++) { const t = i / n; y += (0.05 + 0.32 * (1 - t) ** 3) * (Math.random() * 2 - 1 - y); d[i] = y * Math.pow(1 - t, decay) * (i < pre * sr ? i / (pre * sr) : 1); }
      for (let k = 0; k < 7; k++) { const i = Math.floor(sr * (pre + 0.004 + Math.random() * 0.07)), w = 14 + k * 5, a = (Math.random() < 0.5 ? -1 : 1) * (0.34 - k * 0.035); for (let j = 0; j < w; j++) d[i + j] += a * Math.sin(Math.PI * j / w) ** 2; }
    }
    return buf;
  }
  setSpace(s) { if (this.ctx && this.space !== s) { this.space = s; this.verb.buffer = this.irs[s]; } }

  setMuted(m) {
    this.muted = m;
    if (this.master) for (const g of [this.master, this.clear]) g.gain.setTargetAtTime(m ? 0 : this.vol, this.ctx.currentTime, 0.05);
  }

  ok(name, gap) {
    if (!this.ctx || this.muted) return false;
    const t = this.ctx.currentTime;
    if (gap && this.last[name] && t - this.last[name] < gap) return false;
    this.last[name] = t;
    return true;
  }

  // (v59) The new sounds: takes.js calculates them sample by sample, a few takes of each. A worker does it while the game
  // starts, so nothing waits for it; where a page allows no worker, the game makes them itself (prep): one take of each
  // while it loads, the long ones and the other takes whenever no fight is on.
  // Until a take is there its sound is simply not heard.
  load() {
    const [T, make] = kit(); this.T = T; this.make = make; this.take = {}; this.turn = {}; this.loops = {}; this.todo = []; this.slow = false; this.wait = 0;
    for (const id in T) { this.take[id] = []; T[id][1].forEach((_, i) => this.todo.push([id, i, i || T[id][4] > 0 ? 1 : 0])); }
    this.todo.sort((a, b) => a[2] - b[2]);
    try {
      const w = new Worker(URL.createObjectURL(new Blob([`const K=(${kit})();onmessage=()=>{for(const k in K[0])K[0][k][1].forEach((_,i)=>{const a=K[1](k,i);postMessage([k,i,a],[a.buffer])})}`], { type: 'text/javascript' })));
      w.onmessage = ({ data: [k, i, a] }) => { this.take[k][i] = a; this.todo = this.todo.filter((q) => q[0] !== k || q[1] !== i); if (!this.todo.length) w.terminate(); };
      w.onerror = (e) => { e.preventDefault(); this.slow = true; };
      w.postMessage(0);
    } catch (e) { this.slow = true; }
  }
  // every frame; busy: the fight is on, so only what can't be missed, one every half second. ms: how long it may take now
  prep(dt, busy, ms = 12) {
    const L = this.todo;
    if (!this.slow || !L.length || (busy && L[0][2]) || (this.wait -= dt) > 0) return false;
    const t = performance.now(); this.wait = busy ? 0.5 : 0.05;
    do { const [k, i] = L.shift(); this.take[k][i] = this.make(k, i); } while (!busy && L.length && performance.now() - t < ms);
    return true;
  }
  buf(id, i) { // a take as something the sound card can play (made once)
    let a = this.take[id][i];
    if (a instanceof Float32Array) { const b = this.ctx.createBuffer(1, a.length, this.T[id][5] || 44100); b.getChannelData(0).set(a); a = this.take[id][i] = b; }
    return a;
  }
  start(id, i, r, loop, at = 0) { // take -> its level -> the street, and a part of it into the echo
    const c = this.ctx, b = this.buf(id, i);
    if (!b) return null;
    const s = c.createBufferSource(), g = c.createGain(), w = this.T[id][3];
    s.buffer = b; s.playbackRate.value = r; s.loop = loop; g.gain.value = 0;
    s.connect(g).connect(this.T[id][6] ? this.clear : this.master);
    if (w) { const e = c.createGain(); e.gain.value = w; g.connect(e).connect(this.verb); }
    s.start(c.currentTime + at, loop ? Math.random() * b.duration : 0);
    return { s, g: g.gain };
  }
  // one sound, not again within gap seconds; v: how loud (1: as it should be), r: how fast (higher and shorter)
  one(id, gap, v = 1, r = 1) {
    if (!this.ok(id, gap)) return;
    const n = this.T[id][1].length, i = this.turn[id] = ((this.turn[id] ?? -1) + 1) % n, q = this.start(id, i, r * (0.97 + Math.random() * 0.06), false);
    if (q) q.g.value = this.T[id][2] * v;
  }
  // a note or a call: take i, r how fast, v how loud, in how many seconds, and after len seconds it is let go
  note(id, i, r, v, at = 0, len = 0) {
    const q = this.start(id, i, r, false, at), t = this.ctx.currentTime + at;
    if (!q) return;
    q.g.setValueAtTime(this.T[id][2] * v, t);
    if (len) { q.g.setTargetAtTime(0, t + len, 0.08); q.s.stop(t + len + 0.6); }
  }
  // a sound that goes on for as long as this is called; it fades when the calls stop for t seconds; r: how fast
  hold(id, v = 1, t = 0.3, r = 1) {
    if (!this.ctx) return;
    const L = this.loops[id] || (this.loops[id] = this.start(id, 0, 1, true)), now = this.ctx.currentTime;
    if (!L) return;
    L.s.playbackRate.setTargetAtTime(r, now, 0.2);
    L.g.cancelScheduledValues(now); L.g.setTargetAtTime(this.T[id][2] * v, now, 0.08); L.g.setTargetAtTime(0, now + t, 0.1);
  }
  // One voice. src: an oscillator type, 'noise' or 'brown'. f/f2: pitch (or, for noise, the filter) sweep;
  // bp/lp/hp: a filter (with its own sweep to f3); vib: [rate, depth] pitch wobble; am: [rate, depth] tremolo
  // (rough growls); sh: soft clipping; v: peak level; a: attack; t: length; d: delay; rv: reverb send.
  voice({ src = 'sine', f = 440, f2 = null, t = 0.15, v = 0.2, a = 0.005, d = 0, flt = null, ff = 1000, ff2 = null, q = 1, vib = null, am = null, sh = 0, rv = 0.12, hold = 0, kept = 0 }) {
    const c = this.ctx, t0 = c.currentTime + d, end = t0 + t;
    let s;
    if (src === 'noise' || src === 'brown') {
      s = c.createBufferSource(); s.buffer = src === 'noise' ? this.noiseBuf : this.brownBuf; s.loop = true;
      s.playbackRate.value = 0.85 + Math.random() * 0.3;
    } else {
      s = c.createOscillator(); s.type = src;
      s.frequency.setValueAtTime(f, t0);
      if (f2) s.frequency.exponentialRampToValueAtTime(Math.max(15, f2), end);
      if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vib[0]; lg.gain.value = vib[1]; l.connect(lg).connect(s.frequency); l.start(t0); l.stop(end + 0.05); }
    }
    let node = s;
    if (flt) {
      const fl = c.createBiquadFilter(); fl.type = flt; fl.Q.value = q;
      fl.frequency.setValueAtTime(ff, t0);
      if (ff2) fl.frequency.exponentialRampToValueAtTime(Math.max(20, ff2), end);
      node.connect(fl); node = fl;
    }
    if (sh) { const ws = c.createWaveShaper(), pre = c.createGain(); pre.gain.value = 1 + sh * 6; ws.curve = this.curve; node.connect(pre).connect(ws); node = ws; }
    const g = c.createGain();
    g.gain.value = 0; // (a gain sits at 1 until its first scheduled point: without this, noise could click at the start)
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + a);
    if (hold) g.gain.setValueAtTime(v, t0 + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    if (am) { // tremolo: a second gain whose level wobbles between 1 - depth and 1
      const ag = c.createGain(), l = c.createOscillator(), lg = c.createGain();
      ag.gain.value = 1 - am[1] / 2; l.frequency.value = am[0]; lg.gain.value = am[1] / 2;
      l.connect(lg).connect(ag.gain); l.start(t0); l.stop(end + 0.05);
      node.connect(ag); node = ag;
    }
    node.connect(g); g.connect(kept ? this.clear : this.master);
    if (rv) { const sg = c.createGain(); sg.gain.value = rv; g.connect(sg).connect(this.verb); }
    if (src === 'noise' || src === 'brown') s.start(t0, Math.random() * 0.8); else s.start(t0);
    s.stop(end + 0.05);
    return s;
  }
  // shorthands
  tone(f, f2, t, v, type = 'sine', o = {}) { return this.voice({ src: type, f, f2, t, v, ...o }); }
  hiss2(t, v, flt, ff, ff2, o = {}) { return this.voice({ src: 'noise', t, v, flt, ff, ff2, ...o }); }
  rumble2(t, v, ff, ff2, o = {}) { return this.voice({ src: 'brown', t, v, flt: 'lowpass', ff, ff2, ...o }); }
  // a bell or a struck bit of metal: a few partials that fade at different speeds
  bell(f, t, v, o = {}, parts = [1, 2.76, 5.4]) {
    parts.forEach((m, i) => this.tone(f * m, null, t / (1 + i * 0.7), v / (1 + i * 1.6), 'sine', { a: 0.002, ...o }));
  }

  // ---- Purr's voice
  meow(p = 1) { this.one('meow', 0.35, 1, 1 + (p - 1) * 0.35); }
  purr(on) { if (on) this.hold('purr'); }
  hiss() { this.one('hiss', 0.25); }
  whoosh() { if (this.ok('whoosh', 0.2)) this.hiss2(0.26, 0.2, 'bandpass', 500, 2800, { q: 1.6, a: 0.08, rv: 0.15, kept: 1 }); }
  hurt() { this.one('hurt', 0.3); }

  // ---- weapons
  kibble() { this.one('kibble', 0.08); }
  fishbone() { this.one('fishbone', 0.2); }
  hairball() { this.one('hairball', 0.07); }
  laser() { this.one('laser', 0.3); }
  shuriken() { this.one('shuriken', 0.2); }
  zap() { this.one('zap', 0.1); }
  bonk() { this.one('bonk', 0.12); }
  boom() { this.one('boom', 0.08); }
  fuse() { this.one('fuse', 0.4); }
  suck() { this.one('suck', 0.15); }
  displace(m, k = 1) { if (m === 2) this.hold('vac2', k); else this.one(m ? 'vac1' : 'vac0', m ? 0.06 : 0.2); }
  sentry() { this.one('sentry', 0.07); }
  crack() { this.one('crack', 0.05); }
  buzz() { this.hold('buzz', 1, 0.5); }
  splash() { this.one('splash', 0.2); }
  thunder() { // a crack, then the roll (the Christmas edition has no thunder, nor rain)
    if (__XMAS__ || !this.ok('thunder', 1)) return;
    this.hiss2(0.18, 0.22, 'highpass', 700, 300, { a: 0.004, rv: 0.4 });
    this.rumble2(3.2, 0.5, 520, 60, { a: 0.12, am: [1.6, 0.5], rv: 0.45 });
    this.rumble2(2.4, 0.35, 380, 50, { d: 0.7, a: 0.3, rv: 0.4 });
    this.tone(48, 30, 2.4, 0.18, 'sine', { d: 0.1, a: 0.2 });
  }
  // steady rain (k = 0..1): a bright hiss of drops over a deeper wash
  rain(k) {
    if (__XMAS__ || !this.ctx) return;
    if (!this.rainNode && k > 0.01 && !this.muted) {
      const c = this.ctx, mk = (buf, type, f, q) => {
        const s = c.createBufferSource(); s.buffer = buf; s.loop = true;
        const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const g = c.createGain(); g.gain.value = 0;
        s.connect(fl).connect(g).connect(this.master); s.start();
        return { s, g };
      };
      this.rainNode = { hi: mk(this.noiseBuf, 'bandpass', 3800, 0.45), lo: mk(this.brownBuf, 'lowpass', 900, 0.7) };
    }
    if (this.rainNode) {
      const t = this.ctx.currentTime, m = this.muted ? 0 : 1;
      this.rainNode.hi.g.gain.setTargetAtTime(m * k * 0.04, t, 0.3);
      this.rainNode.lo.g.gain.setTargetAtTime(m * k * 0.028, t, 0.3);
    }
  }

  // ---- world
  squash() { this.one('squash', 0.05); this.squeak(); }
  squeak() { this.one('squeak', 0.06); }
  nibble() { if (this.ok('nibble', 0.12)) for (const [d, v] of [[0, 0.2], [0.046 + Math.random() * 0.012, 0.15]]) { this.hiss2(0.03, v, 'bandpass', 2100 + Math.random() * 300, null, { q: 2.2, d, a: 0.0015 }); this.hiss2(0.025, v * 0.9, 'lowpass', 700, null, { d, a: 0.0015 }); } }
  hit() { this.one('hit', 0.04); }
  pickup() { if (this.ok('pick', 0.06)) { this.bell(784, 0.2, 0.05, { a: 0.004, rv: 0.16 }, [1, 2]); this.bell(1175, 0.24, 0.04, { a: 0.004, d: 0.055, rv: 0.16 }, [1, 2]); } }
  scrap() { if (this.ok('scrap', 0.05)) this.bell(1450 + Math.random() * 600, 0.1, 0.045, { a: 0.003, rv: 0.06 }, [1, 2.4]); }
  relayOnline() { this.one('relayOnline', 0.4); }
  relayDown() { this.one('relayDown', 0.4); }
  build() { // a ratchet, a rising whirr and a chime as the cube unfolds
    if (!this.ok('build', 0.2)) return;
    for (let i = 0; i < 6; i++) this.hiss2(0.014, 0.07, 'bandpass', 1500 + Math.random() * 250, null, { q: 3, d: i * 0.045 + Math.random() * 0.005, a: 0.0015, rv: 0.05 });
    this.tone(150, 620, 0.38, 0.08, 'triangle', { flt: 'lowpass', ff: 700, ff2: 1700, a: 0.03, rv: 0.12 });
    this.bell(880, 0.55, 0.09, { d: 0.3, a: 0.004, rv: 0.22 }, [1, 2, 3.01]);
  }
  upgrade() { this.one('upgrade', 0.3); }
  weak(k) { this.one('weak', 0.5, k); }
  
  alarm() { this.one('alarm', 1.2); }
  evChirp() { if (this.ok('ev', 0.6)) for (const d of [0, 0.14]) { this.tone(1400, 1950, 0.09, 0.13, 'sine', { d, a: 0.008, rv: 0.1 }); this.tone(700, 975, 0.08, 0.05, 'sine', { d, a: 0.008 }); } }
  honk() { this.one('honk', 1.5); }
  acid() { this.one('acid', 0.15); }
  screech(big) { this.one(big ? 'scream' : 'screech', 1); }
  roar() { this.one('roar', 1.2); }
  growl(small) { this.one(small ? 'grunt' : 'growl', small ? 0.25 : 0.5); }
  slam() { this.one('slam', 0.2); }
  shutter() { this.one('shutter', 0.4); }
  gate() { this.one('gate', 0.5); }
  stomp() { this.one('stomp', 0.12); }
  rumble() { this.one('rumble', 0.8); }
  spray() { this.one('spray', 0.12); }
  splat() { this.one('splat', 0.1); }

  // ---- ambience, called every frame: night crickets (and now and then an owl), day birds, sewer drips (and a pipe)
  ambience(dt, kind) {
    if (!this.ctx || this.muted) return;
    this.setSpace(kind === 'sewer' ? 'sewer' : 'street');
    this.amb -= dt;
    if (kind === 'night') { this.owlT -= dt; if (this.owlT <= 0) { this.owlT = 18 + Math.random() * 20; this.owl(); } }
    if (kind === 'sewer') { this.hold('stream'); this.groanT -= dt; if (this.groanT <= 0) { this.groanT = 16 + Math.random() * 18; this.tone(46, 58, 2.2, 0.03, 'sawtooth', { flt: 'lowpass', ff: 260, q: 4, a: 0.6, rv: 0.6 }); } }
    if (this.amb > 0) return;
    if (kind === 'night' && !__XMAS__) { // a cricket: three or four quick pulses (not in winter: the wind fills the night)
      this.amb = 0.45 + Math.random() * 1.1;
      const f = 4300 + Math.random() * 600, n = 3 + ((Math.random() * 2) | 0);
      for (let i = 0; i < n; i++) this.tone(f, f * 0.985, 0.03, 0.01, 'sine', { d: i * 0.05, a: 0.004, rv: 0.2 });
    } else if (kind === 'day') { // a songbird: a few warbled notes (in winter: crows far off, now and then church bells)
      if (__XMAS__) { this.amb = 3 + Math.random() * 6; winterDay(this, Math.random()); return; }
      this.amb = 1.4 + Math.random() * 3;
      let f = 2600 + Math.random() * 1600;
      const n = 2 + ((Math.random() * 3) | 0);
      for (let i = 0; i < n; i++) { const f2 = f * (0.8 + Math.random() * 0.5); this.tone(f, f2, 0.08 + Math.random() * 0.05, 0.022, 'sine', { vib: [30 + Math.random() * 20, f * 0.03], d: i * 0.13, a: 0.01, rv: 0.25 }); f = f2; }
    } else if (kind === 'sewer') { // a drip: a falling drop's quick rising "plink", in the long echo
      this.amb = 0.7 + Math.random() * 1.6;
      const f = 700 + Math.random() * 700;
      this.tone(f, f * 1.9, 0.07, 0.02, 'sine', { a: 0.002, rv: 0.6 });
    } else this.amb = 1;
  }
  owl() { this.one('owl', 5, 1, 0.92 + Math.random() * 0.16); }
}

// Christmas edition (v32): winter sounds of its own. winterWind, every frame: two bands of noise that rise and fall in
// gusts, and with k near 1 (a blizzard) a howl, a narrow band that whistles up and down with the gusts.
// k: 0 (still) .. 1 (blizzard); k 0 fades it out (the sewers, the pause hub).
export function winterWind(S, dt, k) {
  const c = S.ctx;
  if (!c) return;
  if (!S.wind) {
    const mk = (buf, f, q) => {
      const s = c.createBufferSource(); s.buffer = buf; s.loop = true;
      const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q;
      const g = c.createGain(); g.gain.value = 0;
      s.connect(fl).connect(g).connect(S.master); s.start();
      return { f: fl.frequency, g: g.gain };
    };
    S.wind = { a: mk(S.brownBuf, 260, 0.7), b: mk(S.noiseBuf, 600, 1.2), h: mk(S.noiseBuf, 1200, 12), t: 0, g: 0.5, w: 0.5 };
  }
  const W = S.wind, t = c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.25);
  if ((W.t -= dt) <= 0) { W.t = 1 + Math.random() * 3; W.w = 0.2 + Math.random() * 0.8; } // the next gust
  W.g += (W.w - W.g) * Math.min(1, dt * 0.9);
  const g = W.g * k * Math.sqrt(k); // (a blizzard is much louder than a windy night)
  set(W.a.g, g * 0.14); set(W.b.g, g * 0.05); set(W.b.f, 380 + W.g * 900);
  set(W.h.g, g * k * k * 0.05); set(W.h.f, 700 + W.g * 1300);
  // (v59) under it two long beds of wind from takes.js, one for a night and a heavier one for a blizzard, blown by the same gusts
  if (k <= 0) return;
  const b = Math.max(0, (k - 0.45) / 0.55);
  S.hold('breeze', Math.min(1, k / 0.45) * (0.35 + W.g) * (1 - 0.5 * b), 0.6, 0.85 + 0.25 * W.g); if (b > 0) S.hold('storm', b * (0.45 + 0.75 * W.g), 0.6, 0.88 + 0.22 * W.g);
}

// Christmas edition (v35): the snowploughs, every frame: electric, a hum that rises with the speed; while the blade has snow to move, its
// edge scrapes the road. d: metres from Purr to the nearer plough (Infinity: none), k: how much snow its blade is moving (0..1), v: its speed (m/s).
export function ploughSound(S, d, k, v) {
  const n = Math.max(0, 1 - d / 55) ** 2;
  if (n > 0) { S.hold('ehum', n, 0.5, 0.78 + v * 0.03); if (k > 0) S.hold('scrape', n * k, 0.4, 0.85 + v * 0.02); }
}

// a winter day: a robin's phrase, or two to four crows calling far off (k: chance)
export function winterDay(S, k) {
  if (k < 0.6) S.note('robin', k * 1e4 % 4 | 0, 0.93 + Math.random() * 0.12, 0.6 + Math.random() * 0.4);
  else for (let i = 0, n = 2 + Math.random() * 3 | 0, r = 0.88 + Math.random() * 0.16; i < n; i++) S.note('crow', i % 3, r * (0.97 + Math.random() * 0.06), 0.6 + Math.random() * 0.4, i * 0.56 + Math.random() * 0.1);
}

// Christmas edition (v33): carols (all public domain), played as Purr comes near: from the houses a piano behind the
// walls, at the Christmas tree a music box, from Purr's van its radio. One string per carol: the speed (the length of
// a sixteenth in hundredths of a second), then two characters per note: the pitch ('a' = G3, one letter a semitone,
// all in C major; '`' a rest) and the length in sixteenths ('4' a quarter, '<' a dotted half, '@' a whole).
// Each note is doubled a sixth below, more softly. Songs: 0 We Wish You a Merry Christmas, 1 Silent Night, 2 Deck the
// Halls, 3 Good King Wenceslas, 4 O Christmas Tree, 5 Jingle Bells.
const DECK = 'm6k2j4h4f4h4j4f4h2j2k2h2j6h2f4e4f8';
const SONGS = [
  ':m4r4r2t2r2q2o4o4o4t4t2v2t2r2q4m4m4v4v2w2v2t2r4o4m2m2o4t4q4r<',
  '=m6o2m4j<m6o2m4j<t8t4q<r8r4m<o8o4r6q2o4m6o2m4j<o8o4r6q2o4m6o2m4j<t8t4w6t2q4r<v<r6m2j4m6k2h4f<',
  '9' + DECK + DECK + 'h6j2k4h4j6k2m4h4j2l2m4o2q2r4q4o4m8m6k2j4h4f4h4j4f4o2o2o2o2m6k2j4h4f8',
  ':r4r4r4t4r4r4m8o4m4o4q4r8r8r4r4r4t4r4r4m8o4m4o4q4r8r8y4w4v4t4v4t4r8o4m4o4q4r8r8m4m4o4q4r4r4t8y4w4v4t4r8w8r@',
  ';a4f3f1f4h4j3j1j6j2h2j2k4e4h4f4a4f3f1f4h4j3j1j6j2h2j2k4e4h4f8',
  '8j4j4j8j4j4j8j4m4f6h2j@k4k4k6k2k4j4j4j2j2j4h4h4j4h8m8j4j4j8j4j4j8j4m4f6h2j@k4k4k6k2k4j4j4j2j2m4m4k4h4f@',
];
// every frame: the source nearest Purr (relative to its reach) plays its carol, louder as he comes closer; none in
// reach, or an empty list (the sewers, the title screen), and it stops. src: [x, z, song, kind, reach], kind 0 a house,
// 1 the tree, 2 the van.
export function carols(S, x, z, list) {
  const c = S.ctx;
  if (!c || S.muted) return;
  let b = null, bd = 1;
  for (const q of list) { const d = Math.hypot(q[0] - x, q[1] - z) / q[4]; if (d < bd) { bd = d; b = q; } }
  const C = S.carol || (S.carol = {}), now = c.currentTime, key = b && b[0] + b[1] * 999;
  if (C.k !== key) { C.k = key; C.i = 1; C.t = now + 0.4; }
  if (!b) return;
  if (C.t < now) C.t = now + 0.05; // (back from the pause hub: no rush of missed notes)
  const song = SONGS[b[2]], k = b[3], sx = (song.charCodeAt(0) - 48) / 100, v = (1 - bd) ** 2 * (k > 1 ? 0.06 : k ? 0.045 : 0.032);
  while (C.t < now + 0.3) {
    const p = song.charCodeAt(C.i) - 97, du = (song.charCodeAt(C.i + 1) - 48) * sx, d = C.t - now;
    if (p >= 0) for (const [f, w] of [[p, v], [p - +'889998988999'[(p + 7) % 12], v * 0.45]]) {
      const o = { f: 196 * 2 ** (f / 12), v: w, d, a: 0.006, kept: b[2] !== 1 && b[2] !== 3 };
      if (k === 1) { S.voice({ ...o, t: du + 0.7, rv: 0.3 }); S.voice({ ...o, f: o.f * 2, v: w * 0.3, t: du * 0.6 + 0.2, rv: 0.3 }); } // music box
      else S.voice({ ...o, src: 'triangle', t: du + (k ? 0.15 : 0.4), flt: k ? 'bandpass' : 'lowpass', ff: k ? 1000 : 950, q: 0.7, rv: k ? 0.05 : 0.15 });
    }
    C.t += du; C.i += 2;
    if (C.i >= song.length) { C.i = 1; C.t += 2; } // a breath, then from the top
  }
}
