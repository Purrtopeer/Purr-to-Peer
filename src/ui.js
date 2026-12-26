// DOM layer: HUD, Mesh OS dialogue box, toasts, edge alerts, mini-radar, upgrade banner,
// 4-tab Pause Hub, rank card and the developer menu.
import { Vector3 } from 'three';
import { DISP, WEAPONS, WEAPON_KEYS, CORE_UPGRADES, PERKS, SURF, TUNE, BELT, CAMS, TOUCH, VAN, DIFF, AVES } from './config.js';
import { ROADS, SEWER_ROOMS, SEWER_CANALS, SEWER_GATES, NESTS } from './world.js';
import { fmtClock, dist, dist2, clamp } from './util.js';
import { winterWind, ploughSound } from './audio.js';
import { KEYS } from './input.js';

// HUD parts the player can switch off one by one (Pause Hub > HUD); the eye button hides all but the controls.
const HUD_PARTS = [['top', 'Signal & clock'], ['stats', 'HP & counters'], ['radar', 'Radar'], ['talk', 'Messages'], ['toasts', 'Pop-ups'], ['edges', 'Edge alerts'], ['boss', 'Boss bars'], ['items', 'Item buttons'], ['buttons', 'Action buttons'], ['keys', 'Key line']];
const KEEP = ['items', 'buttons'];
// (v60) the pause hub's KEYS tab (computers): what a key does. Every text that names a key asks for the chosen one (input.js name).
const KEY_LIST = [['up', 'Move up'], ['left', 'Move left'], ['down', 'Move down'], ['right', 'Move right'], ['pounce', 'Pounce'], ['zoomies', 'Zoomies on/off'], ['ctx', 'Build / repair / sewer'], ['bomb', 'Throw / plant'],
  ...BELT.map((b, i) => [`i${i + 1}`, b.name]), ['aim', 'Mouse aim'], ['read', 'Read a whole message'], ['cam', 'Camera height'], ['turnL', 'Turn camera left'], ['turnR', 'Turn camera right'], ['camlock', 'Lock camera'], ['hud', 'Show or hide HUD'], ['radar', 'Radar'], ['mute', 'Sound'], ['pause', 'Pause']];

const $ = (id) => document.getElementById(id);
const _v = new Vector3();
const CIRC = 106.8; // 2 * PI * 17 (svg ring)
const bossCol = (b) => (b.child ? '#' + b.col.toString(16).padStart(6, '0') : b.kind === 'king' ? '#ff3366' : '#ffc93c');
const EDGE_LABEL = { relay: 'NODE!', loot: 'THIEF!', jam: 'JAMMER!', boss: 'Danger!', nest: 'NEST!', alarm: 'ALERT!', tower: 'RELAY!', gift: 'WEAPON!' };
const ICON = { kibble: 'gun', fishbone: 'fish', hairball: 'ball', laser: 'laser', shuriken: 'star', static: 'bolt', yarn: 'yarn', bomb: 'dyn', armor: 'shield', reflex: 'dash', health: 'heart', glue: 'drop', snap: 'vac', zapmat: 'grid', cheese: 'cheese', stickymat: 'drop', heal: 'heart', scrap: 'scrap' };

function txt(el, v) { if (el._v !== v) { el._v = v; el.textContent = v; } }
function cls(el, name, on) { if (el.classList.contains(name) !== on) el.classList.toggle(name, on); }

export class UI {
  constructor() {
    this.popLayer = $('pops');
    const q = (s) => document.querySelector(s);
    this.el = {
      hud: $('hud'), sigBox: $('sigbox'), sigFill: q('#signal .fill'), sigLab: q('#signal .lab'), phase: q('#phase .t'), phaseBox: $('phase'), homes: q('#sigbox .homes'), hpFill: q('#hp .fill'), hpLab: q('#hp .lab'),
      scrap: q('#c-scrap b'), catnip: q('#c-catnip b'), kills: q('#c-kills b'), up: q('#c-up b'), upBox: $('c-up'),
      dialogue: $('dialogue'), who: q('#dialogue .who'), txt: q('#dialogue .txt'), boss: $('bossbar'), radar: $('radar'), toasts: $('toasts'),
      ctx: q('#b-ctx .t'), ctxBtn: $('b-ctx'), ctxIcon: q('#b-ctx use'), bomb: q('#b-bomb .t'), bombBtn: $('b-bomb'), zoom: $('b-zoom'), zoomProg: q('#b-zoom .prog'), pounce: $('b-pounce'), pounceProg: q('#b-pounce .prog'),
      flash: $('flash'), dip: $('dip'), cine: $('cine'), title: $('title'), banner: $('banner'), choices: $('choices'), pause: $('pause'), tabBody: $('tab-body'),
      rank: $('rank'), dev: $('dev'), mute: $('b-mute'), lock: $('b-lock'), eye: $('b-hud'), controls: $('controls'), app: $('app'),
    };
    this.q = []; this.cur = null; this.shown = 0; this.hold = 0; this.staticT = 0; this.deadShown = false; this.from = 0; this.ends = []; this.full = false;
    // (v51, 21 Dec, the owner's add-on 3) pause for story: while a held story line shows, a tap or click anywhere but the
    // top bar and the pause menu, or the pounce key, Space or Enter, goes on (it never reaches the game, so Purr doesn't pounce or walk)
    // (v60, his wish) The box types two rows. When there is more, that same tap or key opens the whole text in a big box, and the next one goes on.
    // A message that doesn't hold the fight shows its text two rows at a time; a tap on it, a click or T opens it whole, and the fight waits.
    const nx = this.el.next = document.createElement('b'); nx.className = 'next'; this.el.who.after(nx);
    const sk = this.el.skip = document.createElement('a'); sk.className = 'skip'; sk.textContent = 'SKIP \u25B6\u25B6'; // (v58: past the rest of a talk)
    this.el.dialogue.append(sk);
    const sf = sk.cloneNode(true); this.el.cine.append(sf); sf.onpointerdown = (e) => { e.preventDefault(); this.G.end.skip = true; }; // (v61: past the pictures in the last fight)
    addEventListener('keydown', (e) => {
      const M = this.I ? this.I.map : {}, read = e.code === M.read, stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
      if (this.grab) { stop(); this.setKey(e); return; } // (v60) the KEYS tab waits for a key
      if (this.paused || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!this.talking) { if (read && !e.repeat && this.more) { stop(); this.open(); } return; }
      if (!(read || e.code === M.pounce || e.code === 'Space' || e.code.endsWith('Enter'))) return;
      stop(); if (!e.repeat) this.nextStory();
    }, true);
    addEventListener('pointerdown', (e) => {
      const on = (s) => e.target.closest && e.target.closest(s);
      if (this.paused || on('#top, #pause, #dev') || !(this.talking || (this.more && on('#dialogue')))) return;
      e.preventDefault(); e.stopImmediatePropagation(); if (e.target === sk) this.skipTalk(); else if (this.talking) this.nextStory(); else this.open();
    }, true);
    this.paused = false; this.tab = 'hud'; this.mapLayer = 'surface';
    this.bannerOpen = false; this.bannerCb = null; this.bannerChoices = []; this.bannerT = 0;
    this.hudT = 0; this.radarT = 0; this.bg = {}; this.lastToast = { text: '', t: 0 };
    this.rpip = document.createElement('i');
    this.rpip.className = 'rpip hidden';
    this.rpip.title = 'Reflex: always on';
    document.querySelector('#top .bar2').prepend(this.rpip);
    this.hurtEl = document.createElement('div');
    this.hurtEl.id = 'hurt';
    this.el.app.appendChild(this.hurtEl);
    this.arrows = []; this.arrowAt = []; this.beltQ = [];
    for (let i = 0; i < 5; i++) { const a = document.createElement('div'); a.className = 'edge'; a.append(document.createElement('i'), document.createElement('b')); this.el.app.appendChild(a); this.arrows.push(a); }
    // (v62) the small button on a shut gate: the Laser Pointer (gates.js)
    const gb = (this.gbtn = document.createElement('button')); gb.className = 'gbtn'; gb.append(document.createElement('i'), document.createElement('b')); gb.lastChild.textContent = 'LASER'; this.el.app.appendChild(gb);
    this.beltEl = $('belt'); this.slots = []; this.beltKey = '';
    // BUILD shows Purr's material: eight small cubes (v51, two rows of four) for the node cubes he carries, and around it a wheel of scrap
    // (120 = 4 relays or 8 rebuilds): each quarter is one relay, each eighth one rebuild, filling up as coins come in.
    const arc = (a0, a1, c) => { const p = (a) => `${(Math.sin(a) * 20).toFixed(2)} ${(-Math.cos(a) * 20).toFixed(2)}`; return `<path class="${c}" d="M${p(a0)}A20 20 0 0 1 ${p(a1)}"/>`; };
    let h = '';
    for (const c of ['t', 'f']) for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; h += arc(a + (i % 2 ? 0.035 : 0.09), a + Math.PI / 4 - (i % 2 ? 0.09 : 0.035), c); }
    const mat = q('#b-ctx .mat');
    mat.innerHTML = h;
    this.seg = [...mat.querySelectorAll('.f')]; this.pips = [...q('#b-ctx .cubes').children]; this.matKey = '';
  }

  // ------------------------------------------------------------ quick-use belt (keys 1-5 / round touch slots)
  buildBelt() {
    BELT.forEach((b, i) => {
      const el = document.createElement('button');
      el.className = 'slot hidden';
      el.setAttribute('aria-label', b.name);
      el.innerHTML = `<svg class="gl"><use href="#i-${b.icon}"/></svg><b class="k">${i + 1}</b><i class="n"></i><svg class="ring" viewBox="0 0 40 40"><circle class="prog" cx="20" cy="20" r="17"/></svg>`;
      this.I.bind(el, `i${i + 1}`);
      this.beltEl.appendChild(el);
      this.slots.push({ el, n: el.querySelector('.n'), prog: el.querySelector('.prog'), f: -1 });
    });
  }
  beltUsed(i) { this.pulse(this.slots[i].el); }
  updateBelt() {
    const G = this.G, U = G.up, own = [];
    BELT.forEach((b, i) => { if (U.beltLevel(i)) own.push(i); });
    const key = `${own.join()}|${G.R.w}x${G.R.h}|${HUD_PARTS.map(([k]) => +this.partOn(k)).join('')}|${G.settings.btnScale}`;
    if (key !== this.beltKey) { this.beltKey = key; this.layoutBelt(own); }
    for (const i of own) {
      const b = BELT[i], st = U.belt[i], sl = this.slots[i], lv = U.beltLevel(i), full = st.n >= b.max(lv);
      txt(sl.n, String(st.n));
      cls(sl.el, 'empty', st.n <= 0);
      cls(sl.el, 'full', full);
      const f = full ? 1 : Math.round((st.t / b.cd(lv)) * 100) / 100;
      if (f !== sl.f) { sl.f = f; sl.prog.style.strokeDashoffset = String(CIRC * (1 - f)); }
    }
  }
  // Computers: a row at the bottom left with key numbers. Touch, upright: a column (or two) on the right, between the
  // radar and the action buttons, Dynamite nearest the thumb. Touch, on its side: a row along the bottom, left of the
  // action buttons (there is no room under the radar). Pop-ups, the Mesh OS box and the boss bars keep clear of it.
  layoutBelt(own) {
    const B = this.beltEl, E = this.el, W = window.innerWidth, H = window.innerHeight;
    const desk = matchMedia('(hover: hover) and (pointer: fine)').matches && W >= 760;
    cls(B, 'desk', desk); cls(B, 'keys', !TOUCH);
    this.slots.forEach((s, i) => cls(s.el, 'hidden', !own.includes(i)));
    const ctrl = E.controls.getBoundingClientRect(), hud = E.hud.style, dl = E.dialogue.style;
    const ctrlOn = this.partOn('buttons') && ctrl.width, ctrlL = ctrlOn ? ctrl.left : W - 8;
    let toastW = W - 16, bossW = '';
    dl.left = dl.width = dl.transform = '';
    const bs = this.G.settings.btnScale, n = own.length;
    if (desk) {
      own.forEach((i, j) => { const st = this.slots[i].el.style; st.width = st.height = '50px'; st.left = `${j * 58}px`; st.bottom = '0px'; st.right = 'auto'; });
      // the Mesh OS box sits at the bottom middle on wide screens: start it right of the item row, end it left of the buttons
      if (W / H >= 1) {
        const bw = Math.min(560, W * 0.46), left = Math.max(W / 2 - bw / 2, n ? 14 + n * 58 + 12 : 0), right = Math.min(left + bw, ctrlL - 12);
        if (left > W / 2 - bw / 2 || right < left + bw) { dl.left = `${left}px`; dl.width = `${Math.max(240, right - left)}px`; dl.transform = 'none'; }
      }
    } else if (W > H) {
      const sz = Math.round(42 * bs), gap = 6;
      own.forEach((i, j) => {
        const st = this.slots[i].el.style;
        st.width = st.height = `${sz}px`; st.left = 'auto';
        st.right = `${W - ctrlL + 8 + j * (sz + gap)}px`;
        st.bottom = `${Math.max(10, H - ctrl.bottom)}px`;
      });
      toastW = ctrlL - 24;
      if (n) bossW = `${Math.max(150, ctrlL - 8 - n * (sz + gap) - 20)}px`;
    } else if (n) {
      const sz = Math.round((H < 600 ? 42 : 48) * bs), gap = 6;
      const rb = this.partOn('radar') ? E.radar.parentNode.getBoundingClientRect().bottom : document.getElementById('top').getBoundingClientRect().bottom;
      const rows = Math.max(1, Math.min(n, Math.floor((ctrl.top - rb - 16 + gap) / (sz + gap))));
      own.forEach((i, j) => {
        const st = this.slots[i].el.style, col = Math.floor(j / rows), row = j % rows;
        st.width = st.height = `${sz}px`; st.left = 'auto';
        st.right = `${W - ctrl.right + 4 + col * (sz + gap)}px`;
        st.bottom = `${H - ctrl.top + 8 + row * (sz + gap)}px`;
      });
      toastW = W - (W - ctrl.right + 4 + Math.ceil(n / rows) * (sz + gap)) - 22;
    }
    hud.setProperty('--toastW', `${Math.round(toastW)}px`);
    E.boss.style.width = bossW;
    this.beltQ = own.map((i) => this.slots[i].el.getBoundingClientRect()).filter((r) => r.width); // (v52) where the items are: the warning arrows keep off them
  }

  attach(G, I, S) {
    this.G = G; this.I = I; this.S = S;
    const E = this.el;
    // difficulty picker on the title card (Normal by default); the Attack tab of the Pause Hub has it too
    for (const b of document.querySelectorAll('.dopts button')) b.addEventListener('click', () => this.setDiff(b.dataset.d));
    $('t-full').addEventListener('click', () => this.startRun(false));
    $('t-quick').addEventListener('click', () => this.startRun(true));
    $('p-resume').addEventListener('click', () => this.closePause());
    // RESTART asks for a second press (CONFIRM RESTART, for 3 s), so one stray tap can't end a run
    $('p-restart').addEventListener('click', () => {
      if (this.armT && performance.now() - this.armAt > 350) { this.closePause(); this.restart(); return; }
      if (this.armT) return;
      this.armAt = performance.now();
      this.armRestart(true); this.armT = setTimeout(() => this.armRestart(false), 3000);
    });
    // phones fold the camera, lock, eye and sound buttons into one: a tap on any of them keeps the row open a little longer
    for (const id of ['b-cam', 'b-lock', 'b-hud', 'b-mute']) $(id).addEventListener('pointerdown', () => { if (this.moreOn) this.toggleMore(true); });
    $('choices').nextElementSibling.textContent = TOUCH ? 'Tap a card' : 'Tap a card, or press 1 / 2 / 3';
    $('r-again').addEventListener('click', () => this.restart());
    $('r-endless').addEventListener('click', () => this.endless());
    $('r-retry').addEventListener('click', () => { this.hideRank(); this.q.length = 0; this.cur = null; this.G.retryFinale(); });
    this.buildBelt(); I.bind(this.gbtn, 'melt');
    for (const b of document.querySelectorAll('.tabs button')) { if (TOUCH && b.dataset.tab === 'keys') b.remove(); b.addEventListener('click', () => { this.tab = b.dataset.tab; this.grab = ''; this.renderTab(); }); }
    this.keyLine();
    for (const b of document.querySelectorAll('#dev button')) b.addEventListener('click', () => this.dev(b.dataset.dev));
    // long-press the timer pill to open the dev menu on touch devices
    let lp = null;
    const pb = E.phaseBox;
    pb.addEventListener('pointerdown', () => { lp = setTimeout(() => this.toggleDev(), 1200); });
    pb.addEventListener('pointerup', () => clearTimeout(lp));
    pb.addEventListener('pointerleave', () => clearTimeout(lp));
    this.applySettings();
  }

  // ------------------------------------------------------------ run flow
  startRun(quick) {
    this.S.unlock();
    this.G.start(quick);
  }
  restart() { this.hideRank(); this.G.start(this.G.quick); }
  endless() {
    const G = this.G, r = this.lastResult;
    this.hideRank();
    if (!r || !r.won) { G.start(G.quick); this.q.length = 0; this.cur = null; }
    G.royals.outro = null;
    G.startEndless();
  }
  onStart() {
    const E = this.el;
    E.title.classList.add('hidden'); E.rank.classList.add('hidden'); E.banner.classList.add('hidden'); E.pause.classList.add('hidden');
    E.hud.classList.remove('hidden');
    cls(E.hud, 'cine', false); E.cine.classList.add('hidden');
    this.bannerOpen = false; this.paused = false;
    this.q.length = 0; this.cur = null; E.dialogue.classList.add('hidden');
    E.toasts.textContent = '';
    this.toggleMore(false); this.armRestart(false);
  }

  phoneBars() { return innerWidth < 760 || innerWidth <= innerHeight; }
  // ------------------------------------------------------------ dialogue (Mesh OS + residents)
  say(who, text, opt = {}) {
    const m = { who, text, prio: opt.prio || 0, force: !!opt.force, resident: !!opt.resident, hint: !!opt.hint, peer: !!opt.peer, story: opt.story, col: opt.col, pause: !!opt.pause, code: opt.code, tk: opt.tk, then: opt.then };
    if (m.force) {
      this.q.unshift(m);
      if (this.cur && !this.cur.force) this.cur = null;
      return;
    }
    if ((this.cur && this.cur.text === text) || this.q.some((x) => x.text === text) || (m.resident && this.q.length >= 3)) { if (m.then) m.then(); return; }
    this.q.push(m);
    if (this.q.filter((x) => !x.pause).length > 6) { // (v58: a talk is never cut short, and doesn't push out what Mesh OS says)
      let idx = -1, lp = 99;
      this.q.forEach((x, i) => { if (!x.force && !x.pause && x.prio < lp) { lp = x.prio; idx = i; } });
      if (idx >= 0) { const d = this.q.splice(idx, 1)[0]; if (d.then) d.then(); }
    }
  }
  // (v51, 21 Dec, add-on 3) a held story line is showing: the fight waits (main.js), and taps go to nextStory
  // (v58: the lines of the rescue wait for a tap too; its picture goes on. After a defeat they go by themselves, and a tap
  // goes on sooner)
  get talking() { const c = this.cur; return !!(c && (c.held || this.full || (c.pause && this.G.mode === 'over'))); }
  get more() { return !!(this.cur && !this.full && this.long); } // (v60) there is more text than the box shows
  get storyHold() { return this.talking && this.G.mode === 'play'; }
  holds() { const G = this.G; return G.settings.storyPause && (G.mode === 'play' || G.mode === 'outro') && this.partOn('talk'); }
  // a tap, click, Space or Enter during a held line: the rest of it at once, or the next line (held again if it is
  // part of the story too; otherwise the fight goes on)
  nextStory() {
    const m = this.cur;
    if (!this.talking || this.paused) return;
    if (this.more) { this.open(); return; }
    if (this.shown < m.text.length) { this.shown = m.text.length; txt(this.el.txt, m.text.slice(this.from)); return; }
    this.cur = null; this.full = false;
    this.updateDialogue(0);
    if (!this.storyHold) this.I.clearPressed(); // the tap that ends the talk does nothing in the game
  }
  // (v60) the whole text in the big box (its letters a size smaller where a small screen needs it)
  open() {
    const E = this.el, T = E.txt, D = E.dialogue;
    this.full = true; this.shown = 1e4; T.style.minHeight = ''; txt(T, this.cur.text);
    D.style.setProperty('--fs', ''); cls(D, 'cut', false); cls(D, 'full', true); cls(D, 'ready', true);
    for (let k = parseFloat(getComputedStyle(T).fontSize); k > 11 && D.scrollHeight > D.clientHeight + 1; k--) D.style.setProperty('--fs', `${k - 1}px`);
    txt(E.next, `${TOUCH ? 'TAP' : this.I.name('pounce')} \u25B6`);
    this.I.joyEnd();
  }
  part(s, a, b) { return b < s.length ? s.slice(a, b).replace(/[\s.,;:\u2026]+$/, '') + '\u2026' : s.slice(a, b); }
  // (v60) where a text is cut into parts of two rows, at a space (held lines need only the first part)
  cut(text, all) {
    const T = this.el.txt, out = [], H = parseFloat(getComputedStyle(T).lineHeight) * 2.5, L = text.length;
    const fits = (a, b) => { T.textContent = this.part(text, a, b); return T.offsetHeight < H; };
    T.style.minHeight = '';
    for (let i = 0; i < L; ) {
      let b = L;
      if (!fits(i, b)) { let a = i + 8; while (a < b) { const c = (a + b + 1) >> 1; if (fits(i, c)) a = c; else b = c - 1; } const s = Math.max(text.lastIndexOf(' ', a), text.lastIndexOf('\n', a)); b = s > i ? s + 1 : a; }
      out.push(b); i = b; if (!all) break;
    }
    this.long = out[0] < L; fits(0, out[0]); T.style.minHeight = `${T.offsetHeight}px`; // (the box doesn't grow while it types)
    return out;
  }
  // (v58) SKIP: past the rest of this talk (in the ending: on to its next act)
  skipTalk() {
    const a = this.cur && this.cur.tk;
    while (this.q.length && this.q[0].pause && this.q[0].tk === a) { const d = this.q.shift(); if (d.then) d.then(); }
    if (this.G.mode === 'outro') this.G.end.skip = true;
    this.full = true; this.shown = 1e4; this.nextStory();
  }
  updateDialogue(dt) {
    const G = this.G, E = this.el, under = this.paused || this.bannerOpen;
    // (v52: the talk waits, out of sight, behind the upgrade cards and the pause menu; its lines used to go by there unread)
    if (under !== this.under) { this.under = under; E.dialogue.style.visibility = under ? 'hidden' : ''; }
    if (under) return;
    const dead = G.mode === 'play' && G.purr.layer === 'sewer' && !G.hasSignal;
    if (!dead) this.deadShown = false;
    if (this.staticT > 0) { this.staticT -= dt; if (this.staticT <= 0 && !this.cur) E.dialogue.classList.add('hidden'); }
    if (!this.cur) {
      // (v51, 21 Dec) a dead zone silences Mesh OS, not the story: the Royals and the cells speak to Purr face to face
      const i = G.meet.on && !G.meet.said ? -1 : dead ? this.q.findIndex((m) => m.force || m.story) : this.q.length ? 0 : -1; // (v62: a scene begins with its picture alone)
      if (i >= 0) {
        this.cur = this.q.splice(i, 1)[0];
        const c = this.cur; this.shown = this.hold = this.staticT = this.from = 0; this.full = false;
        E.who._v = E.txt._v = null;
        // (v67) on a phone a neighbour's first name and the address: the box is narrow, and the house is what matters ("IVY MONROE · #…")
        txt(E.who, window.innerWidth < 480 ? c.who.replace(/^(\S+) .+( · #)/, '$1$2') : c.who); txt(E.next, '');
        E.dialogue.className = c.resident ? 'resident' : c.hint ? 'tip' : c.peer ? 'peer' : c.story ? 'story ' + c.story : c.who === 'MESH' ? 'story net' : ''; // (v62: Mesh OS is the Mesh in every bubble)
        E.dialogue.style.setProperty('--sc', c.col || (c.who === 'MESH' ? '#4fe3ff' : ''));
        c.held = c.pause && this.holds(); cls(E.dialogue, 'hold', c.held); // (v51, 21 Dec) add-on 3
        // (v52) where the box will be with its words: the warning arrows stay off it
        this.ends = this.cut(c.text, !c.held); this.talk = E.dialogue.getBoundingClientRect(); E.txt.textContent = '';
        cls(E.dialogue, 'cut', this.more); txt(E.next, `${TOUCH ? 'TAP' : this.I.name(c.held ? 'pounce' : 'read')} ${this.more ? '· MORE \u25BC' : '\u25B6'}`);
        cls(E.skip, 'on', c.held && (G.mode === 'outro' || (this.q.length > 0 && this.q[0].pause)));
        if (c.then) { const f = c.then; c.then = null; f(); }
      } else if (dead && !this.deadShown && !G.meet.on) {
        this.deadShown = true; this.staticT = 2.8;
        E.who._v = E.txt._v = null; E.txt.style.minHeight = '';
        txt(E.who, 'MESH · NO SIGNAL');
        txt(E.txt, '…kssshh… dead zone. My signal only reaches ladders under 90% streets.');
        E.dialogue.className = 'static net';
      } else if (this.staticT <= 0) cls(E.dialogue, 'hidden', true);
      if (!this.cur) return;
    }
    const m = this.cur;
    if (this.full) return; // (v60) open: until the next tap
    if (m.held && !this.holds()) { m.held = false; cls(E.dialogue, 'hold', false); this.ends = this.cut(m.text, true); this.shown = this.from = 0; } // pause for story switched off meanwhile
    const end = this.ends[0], last = this.ends.length < 2;
    if (this.shown < end) {
      const before = Math.floor(this.shown);
      this.shown = Math.min(end, this.shown + dt * (G.meet.on ? 36 : 55)); // (v62: slower in the first meetings)
      const n = Math.floor(this.shown);
      if (n !== before) txt(E.txt, n < end ? m.text.slice(this.from, n) : this.part(m.text, this.from, n)); // (v59: the letters make no sound, the owner's wish)
    } else if (m.held) cls(E.dialogue, 'ready', true); // (v51) held: it waits for a tap, its corner hint showing
    else {
      this.hold += dt;
      const need = (last ? 1.7 - Math.min(1.2, this.q.length * 0.35) : 0.8) + (end - this.from) * 0.03;
      if (this.hold > need) {
        this.hold = 0;
        if (last) { this.cur = null; if (!this.q.length) cls(E.dialogue, 'hidden', true); }
        else { this.from = end; this.ends.shift(); } // (v60) the next two rows
      }
    }
  }

  toast(text, kind = '') {
    const now = performance.now();
    if (this.lastToast.text === text && now - this.lastToast.t < 900) return;
    this.lastToast = { text, t: now };
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = text;
    this.el.toasts.appendChild(el);
    setTimeout(() => el.remove(), kind.startsWith('phase') ? 2600 : 1900);
    // phones show the two newest; computers four
    while (this.el.toasts.children.length > (this.phoneBars() ? 2 : 4)) this.el.toasts.firstChild.remove();
    this.toastR = this.el.toasts.getBoundingClientRect(); // (v52: the warning arrows keep off them)
  }
  pulse(el) { el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 70); }
  hurt() { const G = this.G; if (G.R.cinematic || (G.end.war.on && G.time < (this.hurtT || 0))) return; this.hurtT = G.time + 1.8; this.pulse(this.hurtEl); } // (v61: in the last fight not at every hit)
  flash() { this.pulse(this.el.flash); }
  // (v51) a Royal's Strobe Panel: a white flash that fades slowly
  dip() { this.pulse(this.el.dip); }
  cinematic(on) { cls(this.el.cine, 'hidden', !on); cls(this.el.cine, 'tbc', false); cls(this.el.cine, 'sk', false); cls(this.el.hud, 'cine', on); this.beltKey = ''; } // (v60: and the talk box measured again. After the opening it stayed 240 px wide on computers)

  // ------------------------------------------------------------ upgrade banner
  showBanner(choices, cb) {
    this.bannerOpen = true; this.bannerCb = cb; this.bannerChoices = choices; this.bannerT = performance.now();
    const box = this.el.choices;
    box.textContent = '';
    choices.forEach((c, i) => {
      const b = document.createElement('button');
      b.className = `choice ${c.tag.split(' ')[0]}`;
      b.innerHTML = `<svg class="icon"><use href="#i-${ICON[c.key] || 'up'}"/></svg>`;
      const k = document.createElement('span'); k.className = 'k'; k.textContent = String(i + 1);
      const tg = document.createElement('span'); tg.className = 'tag'; tg.textContent = c.tag;
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = c.title;
      const ds = document.createElement('span'); ds.className = 'ds'; ds.textContent = c.desc;
      const sl = document.createElement('span'); sl.className = 'sel'; sl.textContent = 'SELECT';
      b.append(k, tg, nm, ds, sl);
      b.addEventListener('click', () => this.pickBanner(i));
      box.appendChild(b);
    });
    this.el.banner.classList.remove('hidden');
    this.I.joyEnd();
  }
  // A tap, click or number key within 0.45 s of the cards appearing is ignored: it was meant for the game (keys 1 to 3
  // also throw items). src === true skips the wait (test tools only).
  pickBanner(i, src) {
    if (!this.bannerOpen || (src !== true && performance.now() - this.bannerT < 450)) return;
    const c = this.bannerChoices[i];
    if (!c) return;
    this.bannerOpen = false;
    this.el.banner.classList.add('hidden');
    const cb = this.bannerCb;
    this.bannerCb = null;
    cb(c);
  }

  // ------------------------------------------------------------ pause hub
  openPause() {
    if (this.paused || this.G.mode !== 'play' || this.bannerOpen) return;
    this.paused = true;
    this.S.purr(false); this.S.rain(0);
    if (__XMAS__) { winterWind(this.S, 0, 0); ploughSound(this.S, Infinity, 0, 0); }
    this.I.joyEnd();
    this.armRestart(false); this.toggleMore(false);
    this.renderTab();
    this.el.pause.classList.remove('hidden');
    $('tab-body').scrollTop = 0;
  }
  closePause() { this.paused = false; this.grab = ''; this.el.pause.classList.add('hidden'); this.armRestart(false); }
  armRestart(on) {
    const b = $('p-restart');
    clearTimeout(this.armT); this.armT = 0;
    cls(b, 'armed', on); txt(b, on ? 'CONFIRM RESTART' : 'RESTART');
  }
  toggleMore(on = !this.moreOn) {
    this.moreOn = on; cls($('top'), 'open', on);
    clearTimeout(this.moreT);
    if (on) this.moreT = setTimeout(() => this.toggleMore(false), 3500);
  }
  // (v60) the KEYS tab waits for a key for this.grab: a key that does something else changes places with it (Esc and the keys that stay as they are: no change)
  setKey(e) {
    const I = this.I, M = I.map, a = this.grab, c = e.code;
    if (e.repeat) return;
    if (c && !/^(Escape|Control|Alt|Meta|OS|Fn|F\d|Enter|Numpad|Backquote|Arrow|Caps)/.test(c)) {
      const b = Object.keys(M).find((k) => M[k] === c);
      if (b) M[b] = M[a];
      M[a] = c; if (e.key.length === 1 && e.key !== ' ') I.cap[c] = e.key.toUpperCase();
    }
    this.grab = ''; this.keyLine(); this.renderTab();
  }
  // the line along the bottom edge and the numbers on the item buttons, with the chosen keys
  keyLine() {
    const k = (a) => this.I.name(a), all = (l, s) => { const n = l.map(k); return n.some((x) => x[1]) ? n.join('/') : n.join(s); }, it = [1, 2, 3, 4, 5].map((i) => `i${i}`), nm = all(it, '');
    txt($('keys-hint'), `${all(['up', 'left', 'down', 'right'], '')} move · ${k('pounce')} pounce · ${k('zoomies')} zoomies on/off · ${k('ctx')} build/repair/sewer · ${nm === '12345' ? '1-5' : nm} items · ${k('bomb')} throw/plant · ${k('read')} read message · ${k('cam')} camera · hold wheel + drag to turn/tilt · ${k('turnL')}/${k('turnR')} turn · ${k('camlock')} lock · ${k('hud')} HUD · ${k('aim')} mouse-aim · ${k('pause')} pause`);
    this.slots.forEach((s, i) => txt(s.el.querySelector('.k'), k(it[i])));
  }
  setMuted(m) { this.S.setMuted(m); cls(this.el.mute, 'off', m); if (this.paused) this.renderTab(); }
  // A HUD part shows when it is switched on and the eye button isn't hiding it.
  partOn(k) { const s = this.G.settings; return s.show[k] && !(s.hudHidden && !KEEP.includes(k)); }
  applySettings() {
    const s = this.G.settings, E = this.el;
    E.controls.style.setProperty('--bs', String(s.btnScale));
    for (const [k] of HUD_PARTS) cls(E.app, `no-${k}`, !this.partOn(k));
    E.lock.firstChild.firstChild.setAttribute('href', s.camLock ? '#i-lock' : '#i-unlock');
    cls(E.lock, 'free', !s.camLock); E.lock.setAttribute('aria-label', s.camLock ? 'Unlock camera' : 'Lock camera');
    E.eye.firstChild.firstChild.setAttribute('href', s.hudHidden ? '#i-eyeoff' : '#i-eye');
    cls(E.eye, 'hid', s.hudHidden);
    if (this.I) this.I.camLock = s.camLock;
  }
  toggleCamLock() {
    const s = this.G.settings;
    s.camLock = !s.camLock; this.applySettings();
    this.toast(s.camLock ? 'CAMERA LOCKED' : TOUCH ? 'CAMERA FREE · drag on the right side to turn it' : 'CAMERA FREE · hold the wheel and drag to turn it');
  }
  setDiff(d) {
    this.G.settings.diff = d;
    for (const b of document.querySelectorAll('.dopts button')) cls(b, 'on', b.dataset.d === d);
    txt(document.querySelector('.diff .dd'), DIFF[d].desc);
  }
  toggleHud() { this.G.settings.hudHidden = !this.G.settings.hudHidden; this.applySettings(); }
  opt(parent, label, options, cur, fn) {
    const row = document.createElement('div'); row.className = 'set';
    if (options.length === 2 && options[0][0] === 'On' && options[1][0] === 'Off') {
      const on = cur === options[0][1];
      const l = document.createElement('span'); l.textContent = label;
      const sw = document.createElement('button'); sw.className = `switch${on ? ' on' : ''}`;
      sw.innerHTML = on ? '<b>ON</b> / OFF<i class="knob"></i>' : 'ON / <b>OFF</b><i class="knob"></i>';
      sw.addEventListener('click', () => { fn(on ? options[1][1] : options[0][1]); this.applySettings(); this.renderTab(); });
      row.append(l, sw);
      parent.appendChild(row);
      return;
    }
    const l = document.createElement('span'); l.textContent = label;
    const o = document.createElement('div'); o.className = 'opts';
    for (const [name, val] of options) {
      const b = document.createElement('button');
      b.textContent = name;
      if (val === cur) b.className = 'on';
      b.addEventListener('click', () => { fn(val); this.applySettings(); this.renderTab(); });
      o.appendChild(b);
    }
    row.append(l, o);
    parent.appendChild(row);
  }
  note(parent, text) { const n = document.createElement('div'); n.className = 'legend'; n.textContent = text; parent.appendChild(n); }
  renderTab() {
    const G = this.G, s = G.settings, B = this.el.tabBody, K = (a) => (TOUCH ? '' : ` (${this.I.name(a)})`);
    for (const b of document.querySelectorAll('.tabs button')) cls(b, 'on', b.dataset.tab === this.tab);
    B.textContent = '';
    if (this.tab === 'hud') {
      this.opt(B, 'Graphics', [['Auto', 'auto'], ['Low', 'low'], ['Medium', 'medium'], ['High', 'high']], s.gfx, (v) => { s.gfx = v; G.R.setQuality(v); });
      this.note(B, 'Auto runs High on computers and Medium on phones, and steps down by itself if the game slows. Low is the lightest, for older phones; High adds the most detail.');
      this.opt(B, `Camera turning${K('camlock')}`, [['Locked', true], ['Free', false]], s.camLock, (v) => { s.camLock = v; });
      this.opt(B, 'Map alarms', [['On', true], ['Off', false]], s.alarms, (v) => { s.alarms = v; });
      // (v51, 21 Dec, the owner's add-on 3)
      this.opt(B, 'Pause for story', [['On', true], ['Off', false]], s.storyPause, (v) => { s.storyPause = v; });
      this.opt(B, 'Meetings with the inventors', [['On', true], ['Off', false]], s.meetFolk, (v) => { s.meetFolk = v; });
      this.opt(B, 'Meetings with the rats', [['On', true], ['Off', false]], s.meetRats, (v) => { s.meetRats = v; });
      this.note(B, `The fight waits while the story is told; ${TOUCH ? 'tap' : `click or press ${this.I.name('pounce')}`} to go on. Messages, hints and shouts never stop it. The box shows two rows: ${TOUCH ? 'tap it' : 'the same click or key opens the whole text; for a message that goes on by itself, click it or press ' + this.I.name('read')}${TOUCH ? ' to read the whole text' : ''}.`);
      this.opt(B, 'Hints', [['On', true], ['Off', false]], s.hints, (v) => { s.hints = v; }); // (v60, his wish)
      this.opt(B, 'Button size', [['S', 0.85], ['M', 1], ['L', 1.18]], s.btnScale, (v) => { s.btnScale = v; });
      this.opt(B, 'Creature size', [['True scale', false], ['Big x1.5', true]], s.bigCreatures, (v) => { s.bigCreatures = v; });
      const z = CAMS.map((c) => c[1]).reduce((a, c) => (Math.abs(c - s.zoom) < Math.abs(a - s.zoom) ? c : a));
      this.opt(B, TOUCH ? 'Camera' : `Camera (${this.I.name('cam')}, + / -)`, CAMS, z, (v) => { G.setZoom(v); G.straighten(); });
      this.opt(B, `Sound${K('mute')}`, [['On', false], ['Off', true]], this.S.muted, (v) => this.setMuted(v));
      this.note(B, 'True scale keeps the spec\'s real cat-sized rats; Big x1.5 helps on small phone screens.');
      // HUD parts, each switched on or off by itself
      const hh = document.createElement('div'); hh.className = 'chips-h'; hh.textContent = TOUCH ? 'SHOW ON SCREEN' : `SHOW ON SCREEN (${this.I.name('radar')} RADAR)`;
      const ch = document.createElement('div'); ch.className = 'chips';
      for (const [k, label] of HUD_PARTS) {
        if (k === 'keys' && TOUCH) continue;
        const b = document.createElement('button'); b.textContent = label; if (s.show[k]) b.className = 'on';
        b.addEventListener('click', () => { s.show[k] = !s.show[k]; this.applySettings(); this.renderTab(); });
        ch.appendChild(b);
      }
      B.append(hh, ch);
      this.note(B, `The eye button in the top bar${K('hud')} hides everything except the item and action buttons, for a clear view of the street; tap it again to bring it all back. The lock next to it stops the camera from turning${TOUCH ? ': then a drag anywhere moves Purr' : ''}.`);
      const U = G.up, nW = WEAPON_KEYS.filter((k) => U.weapons[k]).length;
      const st = document.createElement('div'); st.className = 'status';
      st.innerHTML = '<svg class="ic"><use href="#i-gun"/></svg>';
      const t = document.createElement('span'); t.textContent = `ARMORY: ${nW} WEAPON${nW === 1 ? '' : 'S'} · FUR LV.${U.core.armor} · REFLEX LV.${U.core.reflex} · SNACKS ${G.st.vanSnacks || 0}/${TUNE.snack.ups}`; // (v51, 23 Dec) the van snacks that made him tougher
      st.appendChild(t); B.appendChild(st);
      const mb = document.createElement('button'); mb.className = 'mapbtn';
      mb.innerHTML = '<svg class="ic"><use href="#i-map"/></svg>OPEN 28-HOUSE MAP';
      mb.addEventListener('click', () => { this.tab = 'map'; this.mapLayer = 'surface'; this.renderTab(); });
      B.appendChild(mb);
    } else if (this.tab === 'armory') {
      const U = G.up, box = document.createElement('div'); box.className = 'arm';
      const sec = (t) => { const d = document.createElement('div'); d.className = 'sec'; d.textContent = t; box.appendChild(d); };
      const row = (name, lv, max, evo) => {
        const n = document.createElement('span'); n.textContent = name; if (!lv) n.style.opacity = '0.45';
        const p = document.createElement('span'); p.className = 'pips';
        for (let i = 1; i <= max; i++) { const d = document.createElement('i'); if (i <= lv) d.className = evo && i === max ? 'on evo' : 'on'; p.appendChild(d); }
        box.append(n, p);
      };
      sec('WEAPONS · LV 1-5 + EVOLUTION');
      for (const k of WEAPON_KEYS) { const lv = U.weapons[k] || 0; row(lv >= 6 ? `${WEAPONS[k].evo} ★` : WEAPONS[k].name, lv, 6, true); }
      sec('CORE');
      for (const k in CORE_UPGRADES) row(CORE_UPGRADES[k].name, U.core[k], CORE_UPGRADES[k].max);
      sec('TRAP PERKS');
      for (const k in PERKS) row(PERKS[k].name, U.perks[k], PERKS[k].max);
      row('Sticky Zap Mat (Glue 3 + Zap Mat 3)', U.stickyMat ? 1 : 0, 1, true);
      B.appendChild(box);
      this.note(B, `Upgrades taken: ${U.level}. Banners need ${Math.max(0, Math.ceil(U.next - U.points))} more points; minimum 42 s between banners.`);
    } else if (this.tab === 'keys') { // (v60, his wish)
      const g = document.createElement('div'); g.className = 'keyg';
      for (const [a, label] of KEY_LIST) {
        const r = document.createElement('div'), l = document.createElement('span'), b = document.createElement('button');
        r.className = 'set'; l.textContent = label; b.textContent = this.grab === a ? 'PRESS A KEY' : this.I.name(a); if (this.grab === a) b.className = 'on';
        b.addEventListener('click', () => { this.grab = this.grab === a ? '' : a; this.renderTab(); });
        r.append(l, b); g.appendChild(r);
      }
      B.appendChild(g);
      const d = document.createElement('button'); d.className = 'mapbtn'; d.textContent = 'DEFAULT KEYS';
      d.addEventListener('click', () => { Object.assign(this.I.map, KEYS); this.grab = ''; this.keyLine(); this.renderTab(); });
      B.appendChild(d);
      this.note(B, 'Click a key, then press the new one. If it already does something else, the two change places. Reloading the page brings the default keys back.');
    } else if (this.tab === 'attack') {
      this.opt(B, 'Difficulty', [['Rookie', 'rookie'], ['Normal', 'normal'], ['Hard', 'hard']], s.diff, (v) => this.setDiff(v));
      this.note(B, `${G.D.desc} Changes apply at once; rats and bosses that come out from now on use the new level.`);
      this.opt(B, `Antimatter default${K('bomb')}`, [['Throw', 'throw'], ['Plant', 'plant']], s.bombMode, (v) => { s.bombMode = v; });
      this.opt(B, 'Auto-aim priority', [['Smart', 'smart'], ['Nearest', 'nearest'], ['Node guard', 'relay']], s.aim, (v) => { s.aim = v; });
      if (!TOUCH) this.opt(B, `Mouse aim${K('aim')}`, [['On', true], ['Off', false]], s.mouseAim, (v) => { s.mouseAim = v; });
      this.note(B, `Smart: rats carrying loot first, then rats attacking nodes, then the nearest. Node guard flips the first two.${TOUCH ? '' : ' Mouse aim: weapons fire at the cursor and a click pounces toward it.'}`);
    } else {
      const sw = document.createElement('div'); sw.className = 'opts';
      for (const [n, v] of [['Hood', 'surface'], ['Sewers', 'sewer']]) {
        const b = document.createElement('button'); b.textContent = n; if (this.mapLayer === v) b.className = 'on';
        b.addEventListener('click', () => { this.mapLayer = v; this.renderTab(); });
        sw.appendChild(b);
      }
      const row = document.createElement('div'); row.className = 'set';
      const l = document.createElement('span'); l.textContent = this.mapLayer === 'surface' ? 'Cheddarford surface' : 'Street-mirror sewers';
      row.append(l, sw);
      B.appendChild(row);
      const c = document.createElement('canvas'); c.id = 'mapc'; c.width = 600; c.height = 430;
      B.appendChild(c);
      this.drawMap(c, this.mapLayer, true);
      const lg = document.createElement('div'); lg.className = 'legend';
      const items = this.mapLayer === 'surface'
        ? [['#00e5ff', 'Node 80%+'], ['#ffaa00', 'Node damaged'], ['#ff3366', 'Node critical / incident'], ['#ffd000', 'House cleared (90%+)'], ['#2c3a4d', 'House dark'], ['#00ff88', 'Grate / catnip'], ['#ffffff', 'Parked / cruising EV'], ['#ff6a2a', 'Rat nest: nodes in its orange area take extra damage'], ['#ff8a1e', 'Hexagon: a neighbor who builds weapons for you while the node works'], ['#ffd060', 'Ring: your Rat Displacer'], ['#3fe0d0', 'Your van: step behind it or by its side door for node cubes']]
        : [['#00ff88', 'Nest'], ['#0a6a44', 'Toxic canal'], ['#00e5ff', 'Ladder with signal'], ['#8a94a0', 'Ladder (dead zone)'], ['#ff3366', 'Royals'], ['#ffd060', 'Ring: your Rat Displacer'], ['#5aa9ff', 'Bars: a prisoner calls from a cell'], ['#6b6f75', 'Sequel gate']];
      for (const [c2, t] of items) { const s2 = document.createElement('span'); const i = document.createElement('i'); i.style.background = c2; s2.append(i, t); lg.appendChild(s2); }
      B.appendChild(lg);
    }
  }

  // ------------------------------------------------------------ rank card
  showRank(r) {
    this.lastResult = r;
    const E = this.el;
    const fill = () => {
      $('r-letter').textContent = r.rank;
      cls($('r-letter'), 'fail', !r.won);
      cls(document.querySelector('.rank-card'), 'fail', !r.won);
      $('r-kicker').textContent = `${r.endless ? 'MESH OS · ENDLESS NIGHT REPORT' : 'MESH OS · RUN REPORT'} · ${this.G.D.name.toUpperCase()}`;
      $('r-title').textContent = r.won ? 'TO BE CONTINUED…' : r.endless ? 'THE NIGHT WINS' : r.cause === 'purr' ? 'PURR IS DOWN' : 'THE TOWN WENT SILENT';
      $('r-reason').textContent = r.won ? `Five nights held and both Royals defeated in ${fmtClock(r.time)}.` : `${r.reason} Survived to ${r.endless ? 'endless night' : `night ${r.cycle}`}.`;
      const st = $('r-stats');
      st.textContent = '';
      const rows = [
        ['Run time', fmtClock(r.time)], ['Nodes built', r.relaysBuilt], ['Rats zapped', r.kills.toLocaleString('en-US')], ['Catnip eaten', r.catnip],
        ['Groceries saved', r.saved], ['Signal (avg)', `${Math.round(r.avg * 100)}%`], ['Stolen / eaten', `${r.stolen} / ${r.eaten}`], ['Nodes lost', r.relaysLost], ['Relays wrecked', r.towers],
        ['Houses cleared', `${r.cleared} / 28`], ['Royals defeated', `${r.bosses} / 2`], ['Headsets', `${r.headsets} / 5`], ['Score', r.score.toLocaleString('en-US')], ['Retries', r.retries],
      ];
      for (const [k, v] of rows) { const d = document.createElement('div'); const a = document.createElement('span'); a.textContent = k; const b = document.createElement('b'); b.textContent = String(v); d.append(a, b); st.appendChild(d); }
      $('r-endless').textContent = r.won ? 'ENDLESS NIGHT' : 'TRY ENDLESS NIGHT';
      cls($('r-retry'), 'hidden', r.won || r.phase !== 'finale' || r.endless);
      E.rank.classList.remove('hidden'); cls(E.rank, 'won', r.won); // (v61: the fight goes on behind it)
      this.I.joyEnd();
    };
    let n = 0; const go = () => (!r.won && n++ < 60 && (this.cur || this.q.length) ? setTimeout(go, 200) : fill()); // after a loss, Purr's last line (J-21) first (12 s at most)
    setTimeout(go, r.won ? 200 : 1100);
  }
  hideRank() { this.el.rank.classList.add('hidden'); }

  // ------------------------------------------------------------ developer menu
  toggleDev() { if (this.G.mode === 'title') return; cls(this.el.dev, 'hidden', !this.el.dev.classList.contains('hidden')); }
  dev(a) {
    const G = this.G, s = G.st, p = G.purr;
    if ((G.mode !== 'play' || G.end.war.on) && a !== 'heal') return; // (v67: not in the last fight, where a warp left him below in the rock)
    switch (a) {
      case 'skip':
        if (s.phase === 'finale') { for (const b of Object.values(G.royals.bosses)) if (b.state === 'fight' || b.state === 'arrive') G.royals.damageBoss(b, b.hp + 1); }
        else s.phaseT = G.phaseLen();
        break;
      case 'warp':
        if (p.layer === 'surface') { let bi = 0, bd = 1e9; G.grates.forEach((g, i) => { const d = dist(p.x, p.z, g.x, g.z); if (d < bd) { bd = d; bi = i; } }); G.swapLayer('sewer', bi); }
        else { let bi = 0, bd = 1e9; G.ladders.forEach((l) => { const d = dist(p.x, p.z, l.x, l.z); if (d < bd) { bd = d; bi = l.id; } }); G.swapLayer('surface', bi); }
        break;
      case 'scrap': G.addScrap(999); s.kits = TUNE.relay.kits; break;
      case 'kills': s.kills += 50; G.addPoints(50); break;
      case 'catnip': s.catnip += 10; s.catnipEaten += 10; G.addPoints(40); break;
      case 'upgrade': G.up.queue++; G.up.cooldown = 0; break;
      case 'god': G.god = !G.god; break;
      case 'finale': if (s.phase !== 'finale') G.startFinale(); break;
      case 'nest': for (const n of Object.values(G.royals.nests)) if (!n.dead) { n.hp = n.maxHp * 0.26; G.royals.damageNest(n, n.maxHp * 0.06); } break;
      case 'clear': for (const r of G.rats.list) if (!r.dead) G.rats.damage(r, 1e5, {}); break;
      case 'heal': G.healPurr(1e4); break;
    }
    this.toast(`DEV · ${a}${a === 'god' ? (G.god ? ' ON' : ' OFF') : ''}`);
  }

  // ------------------------------------------------------------ per-frame
  update(dt) {
    const G = this.G;
    cls(this.el.title, 'hidden', G.mode !== 'title');
    if (G.mode === 'title') return;
    this.updateDialogue(dt);
    this.updateHud(dt);
    this.updateArrows();
    if (this.partOn('radar')) { this.radarT -= dt; if (this.radarT <= 0) { this.radarT = 0.066; this.drawRadar(this.el.radar, G.purr.layer); } }
  }

  updateHud(dt) {
    const G = this.G, s = G.st, p = G.purr, E = this.el, U = G.up, P = TUNE.purr;
    // rings every frame (cheap style writes)
    const pr = 1 - p.pounceCd / P.pounceCd;
    E.pounceProg.style.strokeDashoffset = String(CIRC * (1 - pr));
    const zr = Math.min(1, p.zoomCharge / P.zoomiesCharge); // (v51) Zoomies drain the bar while on
    E.zoomProg.style.strokeDashoffset = String(CIRC * (1 - zr));
    this.updateBelt();
    this.hudT -= dt;
    if (this.hudT > 0) return;
    this.hudT = 0.1;
    // (v51, 22 Dec, the owner's add-on 4: peer to peer can't be shut down) the signal never reads zero, and below 10% it
    // cuts in and out (the signal bars and the sliver of the bar flicker)
    const sg = s.signal, weak = sg < 0.1, cut = weak && Math.random() < 0.12, pc = Math.max(1, Math.round(sg * 100));
    E.sigFill.style.width = `${cut ? 0 : (Math.max(sg, 0.012) * 100).toFixed(1)}%`;
    cls(E.sigBox, 'weak', weak); cls(E.sigBox, 'cut', cut);
    const off = s.offlineT > 0;
    // narrow phones: the signal-bars icon says what the number is
    const left = Math.max(0, Math.ceil((G.silence ? G.D.tower : G.D.offline) - s.offlineT));
    G.tower.B.name = `Rats' relay${G.silence ? ` · ${left} s` : ''}`;
    txt(E.sigLab, off ? (G.R.w < 431 ? `${left} S LEFT` : `TOWN SILENT · ${left}s`) : G.R.w < 431 ? `${pc}%` : `SIGNAL ${pc}%`);
    txt(E.homes, `${s.cleared || 0}/28 HOMES`);
    cls(E.sigFill.closest('#signal'), 'alert', off); // (v60: the class sat on the bar inside, and the words never turned red)
    let label, kind;
    if (s.endless) { label = `ENDLESS · ${fmtClock(s.time)}`; kind = 'blood'; }
    else if (s.phase === 'finale') { label = `FINALE · ${fmtClock(s.time)}`; kind = 'blood'; }
    else {
      const rem = Math.max(0, G.phaseLen() - s.phaseT) + (s.phase === 'dawn' ? G.len.day : 0);
      const nm = s.phase === 'night' ? `NIGHT ${s.cycle}` : s.phase === 'sunset' ? `DUSK ${s.cycle}` : `DAY ${s.cycle}`;
      label = `${nm} · ${fmtClock(rem)}`;
      kind = s.phase === 'night' ? (s.rainy || (__XMAS__ && s.hunt) ? 'blood' : 'night') : 'day'; // a rainy (or blizzard) night shows red, like the finale
    }
    txt(E.phase, label);
    if (E.phaseBox._k !== kind) { E.phaseBox._k = kind; E.phaseBox.className = `pill ${kind}`; }
    E.hpFill.style.width = `${(p.hp / p.maxHp) * 100}%`;
    txt(E.hpLab, `HP ${Math.ceil(p.hp)}${G.god ? ' · GOD' : ''}`);
    txt(E.scrap, `${s.scrap}/${TUNE.relay.scrapMax}`);
    txt(E.catnip, String(s.catnip));
    txt(E.kills, String(s.kills));
    const ready = U.queue > 0;
    txt(E.up, ready ? (U.cooldown > 0 ? `${Math.ceil(U.cooldown)}s` : 'UP!') : `${Math.min(99, Math.floor((U.points / U.next) * 100))}%`);
    cls(E.upBox, 'ready', ready);
    const c = G.mode === 'play' && !G.end.war.on ? G.context() : { label: '—', ok: false };
    txt(E.ctx, c.label);
    cls(E.ctxBtn, 'no', !c.ok);
    const mk = `${s.kits}|${s.scrap}`;
    if (mk !== this.matKey) {
      this.matKey = mk;
      const su = s.scrap / TUNE.relay.rebuild;
      this.seg.forEach((el, i) => { el.style.strokeDasharray = `${(13.2 * clamp(su - i, 0, 1)).toFixed(2)} 40`; });
      this.pips.forEach((el, i) => cls(el, 'on', i < s.kits));
    }
    const ic = /SEWER|SURFACE|LADDER|OPENING/.test(c.label) ? '#i-ladder' : '#i-hammer';
    if (E.ctxIcon._h !== ic) { E.ctxIcon._h = ic; E.ctxIcon.setAttribute('href', ic); }
    txt(E.bomb, G.settings.bombMode === 'plant' ? 'PLANT' : 'THROW');
    cls(E.bombBtn, 'plant', G.settings.bombMode === 'plant');
    cls(E.bombBtn, 'locked', !U.weapons.bomb);
    cls(E.zoom, 'full', p.zoomCharge >= P.zoomiesCharge / 3); cls(E.zoom, 'on', p.zoomT > 0); // (v51) a third charged: it glows; on: orange
    cls(this.rpip, 'hidden', !U.core.reflex); // (v51, 23 Dec) Reflex is always on: lit once learned
    cls(this.rpip, 'ready', !!U.core.reflex);
    // boss bars
    let active = Object.values(G.royals.bosses).filter((b) => (b.state === 'fight' || b.state === 'arrive') && b.layer === p.layer); // only the Royals where Purr is
    if (G.tower.on && p.layer === 'surface' && (G.tower.done || dist2(p.x, p.z, G.tower.x, G.tower.z) < 400)) active.push(G.tower); // (v58) the rats' relay
    // (v51) phones: only the nearest one's bar, with how many more are up
    const more = this.phoneBars() && active.length > 1 ? active.length - 1 : 0;
    if (more) active = [active.reduce((a, b) => (dist2(a.x, a.z, p.x, p.z) < dist2(b.x, b.z, p.x, p.z) ? a : b))];
    if (more && G.silence) active = [G.tower];
    const key = active.map((b) => b.B.name).join(',') + more;
    if (E.boss._k !== key) {
      E.boss._k = key;
      E.boss.textContent = '';
      for (const b of active) {
        const d = document.createElement('div'); d.className = 'bb';
        const n = document.createElement('span'); n.textContent = b.B.name.toUpperCase() + (more ? ` +${more}` : '');
        const bar = document.createElement('div'); bar.className = 'bar';
        const f = document.createElement('i'); bar.appendChild(f);
        for (const v of [60, 30]) { const tk = document.createElement('b'); tk.style.left = `${v}%`; bar.appendChild(tk); } // phase marks
        d.append(n, bar); E.boss.appendChild(d);
        b._bar = f;
      }
      cls(E.boss, 'hidden', !active.length);
      cls(E.boss, 'many', active.length > 2);
      cls(E.hud, 'boss', active.length > 0); // pop-ups move below the boss bars
    }
    for (const b of active) if (b._bar) b._bar.style.width = `${Math.max(0, (b.hp / b.maxHp) * 100)}%`;
  }

  // Edge-of-screen arrows towards off-screen incidents (chewed relays, thefts, jammers, royals).
  updateArrows() {
    const G = this.G, cam = G.R.camera, W = G.R.w, H = G.R.h, gb = G.gates.btn, B = this.gbtn;
    let n = 0;
    cls(B, 'show', !!gb && G.mode === 'play' && G.purr.layer === 'sewer' && !G.R.cinematic); cls(B, 'on', !!G.gates.melt);
    if (gb) { _v.set(gb.x, 1.2, gb.z).project(cam); B.style.transform = `translate(${clamp(((_v.x + 1) / 2) * W, 30, W - 30)}px, ${clamp(((1 - _v.y) / 2) * H, 90, H - 60)}px)`; }
    if (G.mode === 'play') {
      // (v52) they stay off the talk box, the items, the radar, the buttons, Purr and each other (on a phone held
      // sideways they all sat on Purr)
      const sinY = Math.sin(G.R.yaw), cosY = Math.cos(G.R.yaw), cx = W / 2, cy = H / 2;
      const ph = this.phoneBars(), side = ph && H < W, K = this.cur && this.talk, Q = this.el.toasts.children.length && this.toastR, at = this.arrowAt, away = ph && !side ? 54 : 62;
      const top = Math.min(Math.max(ph && !side ? 196 : 92, ph && K ? K.bottom + 18 : 0), cy - 20), bot = side ? H - 64 : ph ? H - 190 : H - 26, right = W - (ph && !side ? 24 : H > 520 ? 206 : 168);
      const most = ph ? 3 : this.arrows.length; // (a phone's screen has room for three: the newest)
      next: for (let i = G.incidents.length - 1; i >= 0 && n < most; i--) {
        const inc = G.incidents[i];
        if (inc.layer !== G.st.layer && !(G.st.layer === 'sewer' && G.hasSignal)) continue;
        _v.set(inc.x, 0.6, inc.z).project(cam);
        const px = ((_v.x + 1) / 2) * W, py = ((1 - _v.y) / 2) * H;
        if (_v.z < 1 && px > 10 && px < W - 10 && py > top - 40 && py < H - 10) continue;
        // the way there on the ground, as the stick would take him (v52: a place behind the camera, z > 1, came out
        // mirrored, and its arrow pointed the opposite way)
        const ux = inc.x - G.purr.x, uz = inc.z - G.purr.z, dx = ux * cosY - uz * sinY, dy = ux * sinY + uz * cosY, lr = dx < 0 ? -1 : 1;
        let t = Infinity, up = top;
        if (ph && !side && dy < 0) { const y = K ? K.bottom + 18 : 96; if (y < top && cx + (dx * (y - cy)) / dy < W - 150) up = y; } // (upright phone: left of the radar there is room above the pop-ups)
        if (dx > 0) t = Math.min(t, (right - cx) / dx); else if (dx < 0) t = Math.min(t, (24 - cx) / dx);
        if (dy > 0) t = Math.min(t, (bot - cy) / dy); else if (dy < 0) t = Math.min(t, (up - cy) / dy);
        if (!isFinite(t)) continue;
        let ex = cx + dx * t, ey = cy + dy * t;
        if (K && !ph && ey > K.top - 24 && ex > K.left - 60 && ex < K.right + 100) { if (K.top - 24 > cy + 60 || Math.abs(ex - cx) > 110) ey = K.top - 24; else ex = lr < 0 ? K.left - 50 : K.right + 50; } // over the talk box or beside it
        if (Q && ex > Q.left - 44 && ex < Q.right + (ex > right - 66 ? 84 : 28) && ey > Q.top - 34 && ey < Q.bottom + 34) { // beside the pop-ups in the middle, or over or under them at the left of a phone (near the right edge its words reach left)
          if (!ph) ex = lr < 0 ? Q.left - 50 : Q.right + 34; else ey = (dy < 0 || Q.bottom + 22 > bot) && Q.top - 34 > (K ? K.bottom : 80) + 12 ? Q.top - 34 : Q.bottom + 36;
        }
        let left = ex > right - 66; // its words go left of it (near the right edge they ran off the screen)
        for (let k = 0, x = ex; k < 4; k++) { // off the items: above their row, or left of their column
          const r = this.beltQ.find((q) => q.right > x - (left ? 76 : 26) && q.left < x + (left ? 14 : 40) && q.bottom > ey - 16 && q.top < ey + 32);
          if (!r) { ex = x; break; }
          if (W >= H) { ey = r.top - 34; continue; }
          x = r.left - 16; left = true;
          if (x < cx + away) { ey = Math.max(Math.min(...this.beltQ.map((q) => q.top)) - 16, K ? K.bottom + 14 : 0); break; } // (no room: just above them)
        }
        const off = () => { const d = away * away - (ey - cy) * (ey - cy); if (d > 0 && Math.abs(ex - cx) < Math.sqrt(d)) ex = cx + lr * Math.sqrt(d); }; // not on Purr
        off();
        const gap = left || ex < 30 ? 26 : 44; // (the words beside the arrow, or under it)
        for (let k = 0, m = 0; k < n; k++) if (Math.abs(ex - at[k][0]) < 66 && Math.abs(ey - at[k][1]) < gap - 2) { if (at[k][2] === inc.kind || ++m > 3) continue next; ey += dy < 0 ? gap : -gap; off(); k = -1; } // one of a kind that way is enough
        at[n] = [ex, ey, inc.kind];
        const a = this.arrows[n++];
        a.style.transform = `translate(${ex}px, ${ey}px)`;
        a.firstChild.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
        const k = `edge on ${inc.kind} ${left ? 'r' : ex < 30 ? 'l' : dy < 0 ? 't' : 'b'}`;
        if (a.className !== k) { a.className = k; a.lastChild.textContent = EDGE_LABEL[inc.kind] || 'ALERT!'; }
      }
    }
    for (; n < this.arrows.length; n++) if (this.arrows[n].className !== 'edge') this.arrows[n].className = 'edge';
  }

  // Live radar: local window around Purr, rotated to match the diagonal camera, with a sweep.
  drawRadar(canvas, layer) {
    const G = this.G, W = canvas.width, H = canvas.height, g = canvas.getContext('2d'), t = G.time, p = G.purr;
    const span = layer === 'surface' ? 62 : 52, k = W / span;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = layer === 'surface' ? '#0a1a14' : '#040a09'; g.fillRect(0, 0, W, H);
    g.save();
    g.translate(W / 2, H / 2); g.rotate(G.R.yaw); g.scale(k, k); g.translate(-p.x, -p.z);
    if (layer === 'surface') {
      g.fillStyle = '#143322'; g.fillRect(SURF.playMinX, SURF.playMinZ, SURF.playMaxX - SURF.playMinX, SURF.playMaxZ - SURF.playMinZ);
      g.fillStyle = '#3a4250';
      for (const r of ROADS) g.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
      g.beginPath(); g.arc(-80, 0, 14, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#143322'; g.beginPath(); g.arc(-80, 0, 5, 0, Math.PI * 2); g.fill();
      for (const h of G.houses) { g.fillStyle = h.cleared ? '#ffc72c' : h.signal > 0.5 ? '#6d6236' : '#26364a'; g.fillRect(h.x - 6, h.z - 5, 12, 10); }
      this.hums(g, (x) => x, (z) => z, 1, 0.6);
      this.nestAreas(g, (x) => x, (z) => z, 1, 0.5);
      this.nestIcons(g, (x) => x, (z) => z, 1, false);
      this.towerIcon(g, (x) => x, (z) => z, 2.3); if (!G.end.war.on) this.giftIcons(g, (x) => x, (z) => z, 2, 1);
      for (const c of G.items.catnip) { g.fillStyle = '#00ff88'; g.beginPath(); g.arc(c.x, c.z, 1, 0, 6.3); g.fill(); }
      for (const f of G.items.fish) { g.fillStyle = f.kind === 'snack' ? '#ff9be0' : '#ffc72c'; g.beginPath(); g.arc(f.x, f.z, 1.1, 0, 6.3); g.fill(); }
      for (const e of G.evs.list) { g.fillStyle = '#e9eef4'; g.fillRect(e.x - 1.2, e.z - 1.2, 2.4, 2.4); }
      g.fillStyle = '#3fe0d0'; g.fillRect(VAN.x - 1.4, VAN.z - 3, 2.8, 6);
      for (const b of Object.values(G.royals.bosses)) if (b.layer === 'surface' && (b.state === 'fight' || b.state === 'arrive')) { g.fillStyle = bossCol(b); g.beginPath(); g.arc(b.x, b.z, 2.6, 0, 6.3); g.fill(); }
      for (const h of G.headsets) if (h.layer === 'surface') { g.fillStyle = '#7ff4ff'; g.fillRect(h.x - 1.4, h.z - 1.4, 2.8, 2.8); } // dropped headsets (v51)
      for (const r of G.relays) {
        const col = !r.alive ? '#55606a' : r.jammed ? '#9b51e0' : !r.online ? '#7d8790' : r.hp >= 80 ? '#00e5ff' : r.hp >= 35 ? '#ffaa00' : '#ff3366';
        g.fillStyle = col; g.beginPath(); g.arc(r.wx, r.wz, 1.8, 0, 6.3); g.fill();
      }
    } else {
      g.fillStyle = '#1e2c27';
      for (const r of SEWER_ROOMS) g.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
      g.fillStyle = '#0b6a44';
      for (const r of SEWER_CANALS) g.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
      for (const l of G.ladders) { g.fillStyle = G.grates[l.id].signal >= TUNE.house.clearAt ? '#00e5ff' : '#8a94a0'; g.fillRect(l.x - 1.2, l.z - 1.2, 2.4, 2.4); }
      for (const t of G.gates.list) { const up = t.state === 'up' || t.state === 'rising'; if (t.state === 'broken') continue; g.strokeStyle = up ? '#ff3366' : '#55635d'; g.lineWidth = up ? 1.6 : 0.7; g.beginPath(); if (t.vert) { g.moveTo(t.x, t.u0); g.lineTo(t.x, t.u1); } else { g.moveTo(t.u0, t.z); g.lineTo(t.u1, t.z); } g.stroke(); } // (v51) trap gates
      this.cellIcon(g, (x) => x, (z) => z, 2);
      for (const n of Object.values(G.royals.nests)) if (!n.dead) { g.fillStyle = '#00ff88'; g.beginPath(); g.arc(n.x, n.z, 2.4, 0, 6.3); g.fill(); }
      for (const b of Object.values(G.royals.bosses)) if (b.layer === 'sewer' && (b.state === 'fight' || b.state === 'arrive' || b.state === 'patrol')) { g.fillStyle = bossCol(b); g.beginPath(); g.arc(b.x, b.z, 2.4, 0, 6.3); g.fill(); }
      for (const h of G.headsets) if (h.layer === 'sewer') { g.fillStyle = '#7ff4ff'; g.fillRect(h.x - 1.4, h.z - 1.4, 2.8, 2.8); } // dropped headsets (v51)
    }
    this.dispIcons(g, (x) => x, (z) => z, 1.5, layer);
    let n = 0;
    for (const r of G.rats.list) {
      if (r.dead || r.layer !== layer || Math.abs(r.x - p.x) > span || Math.abs(r.z - p.z) > span || n++ > 200) continue;
      g.fillStyle = r.carry ? '#ffd000' : '#ff4d6d';
      g.beginPath(); g.arc(r.x, r.z, r.scale > 1.3 ? 1.2 : 0.85, 0, 6.3); g.fill();
    }
    for (const inc of G.incidents) if (inc.layer === layer) { g.strokeStyle = `rgba(${inc.kind === 'gift' ? '255,138,30' : '255,51,102'},${Math.min(1, inc.t)})`; g.lineWidth = 0.8; g.beginPath(); g.arc(inc.x, inc.z, 3 + (1 - (inc.t % 1)) * 5, 0, 6.3); g.stroke(); }
    // Purr arrow (world facing)
    g.translate(p.x, p.z); g.rotate(-p.yaw);
    g.fillStyle = '#ff8a15'; g.strokeStyle = '#fff'; g.lineWidth = 0.5;
    g.beginPath(); g.moveTo(0, 3.2); g.lineTo(2.2, -2.2); g.lineTo(0, -1); g.lineTo(-2.2, -2.2); g.closePath(); g.fill(); g.stroke();
    g.restore();
    // sweep + rings
    const cx = W / 2, cy = H / 2, R = W * 0.72, a = (t * 2.2) % (Math.PI * 2);
    g.fillStyle = 'rgba(0,229,255,0.10)';
    g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, a - 0.7, a); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,229,255,0.55)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke();
    g.strokeStyle = 'rgba(0,229,255,0.16)'; g.lineWidth = 1;
    for (const rr of [0.22, 0.42]) { g.beginPath(); g.arc(cx, cy, W * rr, 0, 6.3); g.stroke(); }
  }

  // (v58) The rings of the nodes' sound (hum.js): cyan, violet where a Jammer mutes one.
  hums(g, X, Z, k, lw) {
    g.lineWidth = lw;
    for (const h of this.G.houses) if (h.hum || h.mute) { g.strokeStyle = h.mute ? '#9b51e0' : 'rgba(0,229,255,0.5)'; g.beginPath(); g.arc(X(h.x + TUNE.hum.ox), Z(h.z), TUNE.hum.a * k, 0, 6.3); g.stroke(); }
  }
  // (v58) The rats' relay: a red mast with a ring that closes as it grows (blinking once it is up).
  towerIcon(g, X, Z, s) {
    const W = this.G.tower, x = X(W.x), z = Z(W.z);
    if (!W.on || (W.done && Math.sin(this.G.time * 12) < -0.2)) return;
    g.fillStyle = '#ff3366'; g.beginPath(); g.moveTo(x, z - s * 1.5); g.lineTo(x + s, z + s); g.lineTo(x - s, z + s); g.closePath(); g.fill();
    g.strokeStyle = '#ffe9a8'; g.lineWidth = s * 0.45; g.beginPath(); g.arc(x, z, s * 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * W.p); g.stroke();
  }
  // (v58) His Rat Displacers: an amber ring with a dot, red when badly damaged
  dispIcons(g, X, Z, s, layer) {
    for (const v of this.G.combat.disp.list) if (v.layer === layer && !v.end) { g.strokeStyle = g.fillStyle = v.hp < DISP.hp[v.lv - 1] * 0.35 ? '#ff3366' : '#ffd060'; g.lineWidth = s * 0.4; g.beginPath(); g.arc(X(v.x), Z(v.z), s, 0, 6.3); g.stroke(); g.beginPath(); g.arc(X(v.x), Z(v.z), s * 0.35, 0, 6.3); g.fill(); }
  }
  // (v58) The two neighbours who build weapons for him: an orange hexagon nut, dark while their node is down, blinking when a case waits.
  // (v62) Until he has met them: big, orange, a ring that spreads and the name; on the radar (rad) at its edge when they live further off.
  giftIcons(g, X, Z, s, rad) {
    const G = this.G, p = G.purr;
    for (const b of G.gifts.homes) {
      const h = G.houses[b.id], met = G.gifts.met(b), hz = rad ? h.z : h.z - h.facing * 6.2; let x = X(h.x), z = Z(hz), q = s; // (the map: behind the house, its number stays free)
      if (b.box && Math.sin(G.time * 8) < -0.3) continue;
      if (!met) {
        const dx = h.x - p.x, dz = h.z - p.z, d = Math.hypot(dx, dz), k = (G.time * 0.6) % 1; q *= 1.5;
        if (rad && d > 25) { x = p.x + (dx / d) * 25; z = p.z + (dz / d) * 25; }
        g.strokeStyle = `rgba(255,154,46,${1 - k})`; g.lineWidth = s * 0.4; g.beginPath(); g.arc(x, z, q * (1.3 + k * 1.6), 0, 6.3); g.stroke();
      }
      g.fillStyle = b.box || h.hum || !met ? '#ff8a1e' : '#8d6a4c'; g.strokeStyle = '#1a1208'; g.lineWidth = s * 0.25;
      g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(x + Math.sin(i * 1.0472) * q * 1.35, z + Math.cos(i * 1.0472) * q * 1.35); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#1a1208'; g.beginPath(); g.arc(x, z, q * 0.55, 0, 6.3); g.fill();
      if (met) continue;
      // (v67: near the radar's upper edge the name goes under its icon, and at its sides a little inwards: they were cut off)
      const w = G.R.yaw, sx = (x - p.x) * Math.cos(w) - (z - p.z) * Math.sin(w), sy = (x - p.x) * Math.sin(w) + (z - p.z) * Math.cos(w);
      g.save(); g.translate(x, z); if (rad) g.rotate(-w);
      this.word(g, (rad ? h.name.split(' ')[0] : h.name).toUpperCase(), rad ? -sx * 0.16 : 0, rad ? (sy < -12 ? 9.5 : -q * 2) : h.facing > 0 ? -q * 2 : q * 2 + 9, rad ? 5 : 14, '#ffb35c'); g.restore();
    }
  }
  // a word on a map, middle under it, dark round its edge
  word(g, t, x, y, px, col) { g.font = `800 ${px}px system-ui, sans-serif`; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = px * 0.28; g.strokeStyle = '#08131f'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); g.textAlign = 'left'; }
  // (v60) From day 2 on: the cell Peer calls from, until Purr has been there. Bars in Peer's blue, with a ring that spreads.
  cellIcon(g, X, Z, s) {
    const G = this.G, P = G.prison; if (P.met || G.st.cycle < 2) return;
    const [a, b] = P.at(P.peer.cell, 2, 0), x = X(a), z = Z(b), k = (G.time * 0.7) % 1;
    g.fillStyle = '#04121f'; g.fillRect(x - s, z - s, s * 2, s * 2);
    g.fillStyle = '#5aa9ff'; for (let i = -1; i < 2; i++) g.fillRect(x + i * s * 0.7 - s * 0.2, z - s, s * 0.4, s * 2);
    g.strokeStyle = `rgba(90,169,255,${1 - k})`; g.lineWidth = s * 0.35; g.beginPath(); g.arc(x, z, s * (1.4 + k * 2.2), 0, 6.3); g.stroke();
  }
  // Rat nests: an orange area where relays take extra damage, then the nest itself (and a cross once destroyed).
  nestAreas(g, X, Z, k, lw) {
    const R = TUNE.nest.reach;
    for (const n of this.G.nests.list) {
      if (n.state !== 'live') continue;
      g.fillStyle = 'rgba(255,106,42,0.13)'; g.strokeStyle = 'rgba(255,120,60,0.55)'; g.lineWidth = lw;
      g.beginPath(); g.arc(X(n.x), Z(n.z), R * k, 0, Math.PI * 2); g.fill(); g.stroke();
    }
  }
  nestIcons(g, X, Z, s, hp) {
    for (const n of this.G.nests.list) {
      const x = X(n.x), z = Z(n.z);
      if (n.state === 'dead') { g.strokeStyle = '#8a6a50'; g.lineWidth = s * 0.5; g.beginPath(); g.moveTo(x - s, z - s); g.lineTo(x + s, z + s); g.moveTo(x + s, z - s); g.lineTo(x - s, z + s); g.stroke(); continue; }
      if (n.state !== 'live') continue;
      g.fillStyle = '#ff6a2a'; g.beginPath(); g.arc(x, z, s * 1.25, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#3a1a0a'; g.beginPath(); g.arc(x, z, s * 0.55, 0, Math.PI * 2); g.fill();
      if (hp) { g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, z, s * 1.25 + 2, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * n.hp) / n.maxHp); g.stroke(); }
    }
  }

  // ------------------------------------------------------------ radar / hood & sewer map
  mapXf(W, H) {
    const pad = 3;
    const k = Math.min((W - pad * 2) / (SURF.maxX - SURF.minX), (H - pad * 2) / (SURF.maxZ - SURF.minZ));
    return { k, X: (x) => W / 2 + x * k, Z: (z) => H / 2 + z * k };
  }
  background(layer, W, H) {
    const id = `${layer}:${W}x${H}`;
    if (this.bg[id]) return this.bg[id];
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), { k, X, Z } = this.mapXf(W, H);
    if (layer === 'surface') {
      g.fillStyle = '#0d1c17'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#16301f'; g.fillRect(X(SURF.playMinX), Z(SURF.playMinZ), (SURF.playMaxX - SURF.playMinX) * k, (SURF.playMaxZ - SURF.playMinZ) * k);
      g.fillStyle = '#3d444d';
      for (const r of ROADS) g.fillRect(X(r[0]), Z(r[1]), (r[2] - r[0]) * k, (r[3] - r[1]) * k);
      g.beginPath(); g.arc(X(-80), Z(0), 14 * k, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#16301f'; g.beginPath(); g.arc(X(-80), Z(0), 5 * k, 0, Math.PI * 2); g.fill();
    } else {
      g.fillStyle = '#030807'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#1e2c27';
      for (const r of SEWER_ROOMS) g.fillRect(X(r[0]), Z(r[1]), (r[2] - r[0]) * k, (r[3] - r[1]) * k);
      for (const gt of SEWER_GATES) g.fillRect(X(gt.stub[0]), Z(gt.stub[1]), (gt.stub[2] - gt.stub[0]) * k, (gt.stub[3] - gt.stub[1]) * k);
      g.fillStyle = '#0a6a44';
      for (const r of SEWER_CANALS) g.fillRect(X(r[0]), Z(r[1]), (r[2] - r[0]) * k, (r[3] - r[1]) * k);
      g.fillStyle = '#6b6f75';
      for (const gt of SEWER_GATES) { if (gt.rot) g.fillRect(X(gt.x) - 1, Z(gt.stub[1]), 2, (gt.stub[3] - gt.stub[1]) * k); else g.fillRect(X(gt.stub[0]), Z(gt.z) - 1, (gt.stub[2] - gt.stub[0]) * k, 2); }
    }
    this.bg[id] = c;
    return c;
  }
  drawMap(canvas, layer, big) {
    const G = this.G, W = canvas.width, H = canvas.height, g = canvas.getContext('2d');
    const { k, X, Z } = this.mapXf(W, H), t = G.time;
    g.drawImage(this.background(layer, W, H), 0, 0);
    const dot = (x, z, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(X(x), Z(z), r, 0, Math.PI * 2); g.fill(); };
    if (layer === 'surface') {
      for (const h of G.houses) {
        g.fillStyle = h.cleared ? '#ffd000' : h.signal > 0.5 ? '#6d6236' : '#2c3a4d';
        g.fillRect(X(h.x - 6), Z(h.z - 5), 12 * k, 10 * k);
        this.word(g, h.address.split(' ')[0], X(h.x), Z(h.z) + 5, 14, '#e9f6ff'); // (v62: the numbers)
      }
      AVES.forEach((n, i) => { for (const x of [-32, 32]) this.word(g, n.toUpperCase(), X(x), Z(i * 68 - 34) + 5, 14, '#9fd8e6'); });
      this.hums(g, X, Z, k, 1);
      this.nestAreas(g, X, Z, k, 1.2);
      this.nestIcons(g, X, Z, big ? 3.2 : 2, true);
      this.towerIcon(g, X, Z, big ? 5 : 3); this.giftIcons(g, X, Z, big ? 5 : 3);
      for (const gr of G.grates) { g.fillStyle = '#00ff88'; g.fillRect(X(gr.x) - 1.5, Z(gr.z) - 1.5, 3, 3); }
      for (const c of G.items.catnip) dot(c.x, c.z, big ? 2.2 : 1.3, '#00ff88');
      for (const e of G.evs.list) { g.fillStyle = e.state === 'parked' ? '#e9eef4' : '#a9b3bf'; g.fillRect(X(e.x) - 2, Z(e.z) - 2, 4, 4); }
      g.fillStyle = '#3fe0d0'; g.fillRect(X(VAN.x) - 3, Z(VAN.z) - 6, 6, 12);
      for (const f of G.items.fish) dot(f.x, f.z, big ? 2.5 : 1.4, f.kind === 'snack' ? '#ff9be0' : '#ffd000');
      if (big) for (const d of G.items.deliveries) if (!d.carrier) dot(d.x, d.z, 2, '#ffffff');
      for (const r of G.relays) {
        const col = !r.alive ? '#55606a' : r.jammed ? '#9b51e0' : !r.online ? '#7d8790' : r.hp >= 80 ? '#00e5ff' : r.hp >= 35 ? '#ffaa00' : '#ff3366';
        const rr = 2.6 * (big ? 1.5 : 1);
        dot(r.wx, r.wz, rr, col);
        if (r.attackT > 0 && Math.sin(t * 16) > 0) { g.strokeStyle = '#ff3366'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(r.wx), Z(r.wz), rr + 2.5, 0, Math.PI * 2); g.stroke(); }
        if (big) { g.fillStyle = '#e9f6ff'; g.font = 'bold 10px system-ui, sans-serif'; g.fillText(r.alive ? `${Math.round(r.hp)}%` : 'X', X(r.wx) + rr + 2, Z(r.wz) + rr + 6); }
      }
      for (const b of Object.values(G.royals.bosses)) if (b.layer === 'surface' && (b.state === 'fight' || b.state === 'arrive')) dot(b.x, b.z, big ? 6 : 4, bossCol(b));
      for (const h of G.headsets) if (h.layer === 'surface') dot(h.x, h.z, big ? 3.2 : 2.2, '#7ff4ff');
    } else {
      for (const l of G.ladders) { const live = G.grates[l.id].signal >= TUNE.house.clearAt; g.fillStyle = live ? '#00e5ff' : '#8a94a0'; g.fillRect(X(l.x) - 2, Z(l.z) - 2, 4, 4); }
      for (const t of G.gates.list) { const up = t.state === 'up' || t.state === 'rising'; if (t.state === 'broken') continue; g.strokeStyle = up ? '#ff3366' : '#55635d'; g.lineWidth = up ? 3 : 1.2; g.beginPath(); if (t.vert) { g.moveTo(X(t.x), Z(t.u0)); g.lineTo(X(t.x), Z(t.u1)); } else { g.moveTo(X(t.u0), Z(t.z)); g.lineTo(X(t.u1), Z(t.z)); } g.stroke(); } // (v51) trap gates
      for (const n of Object.values(G.royals.nests)) {
        if (n.dead) { g.strokeStyle = '#3d4a44'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(n.x) - 4, Z(n.z) - 4); g.lineTo(X(n.x) + 4, Z(n.z) + 4); g.moveTo(X(n.x) + 4, Z(n.z) - 4); g.lineTo(X(n.x) - 4, Z(n.z) + 4); g.stroke(); continue; }
        dot(n.x, n.z, big ? 7 : 4, '#00ff88');
        g.strokeStyle = n.hp < n.maxHp * 0.25 ? '#ff3366' : '#ffffff'; g.lineWidth = 1.5;
        g.beginPath(); g.arc(X(n.x), Z(n.z), (big ? 7 : 4) + 2, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * n.hp) / n.maxHp); g.stroke();
      }
      for (const b of Object.values(G.royals.bosses)) if (b.layer === 'sewer' && (b.state === 'fight' || b.state === 'arrive' || b.state === 'patrol')) dot(b.x, b.z, big ? 6 : 4, bossCol(b));
      for (const h of G.headsets) if (h.layer === 'sewer') dot(h.x, h.z, big ? 3.2 : 2.2, '#7ff4ff');
      this.cellIcon(g, X, Z, big ? 6 : 4);
      if (big) { g.fillStyle = '#9fb3c6'; g.font = '11px system-ui, sans-serif'; g.fillText('NORTH NEST', X(NESTS.north.x) - 30, Z(NESTS.north.z) + 18); g.fillText('SOUTH NEST', X(NESTS.south.x) - 30, Z(NESTS.south.z) - 12); }
    }
    this.dispIcons(g, X, Z, big ? 4 : 2.6, layer);
    // rats on this layer (thieves in gold)
    let n = 0;
    for (const r of G.rats.list) {
      if (r.dead || r.layer !== layer || n++ > 260) continue;
      g.fillStyle = r.carry ? '#ffd000' : r.type === 'guard' ? '#c9ccd2' : '#ff4d6d';
      const s = r.scale > 1.3 ? 2.6 : 1.8;
      g.fillRect(X(r.x) - s / 2, Z(r.z) - s / 2, s, s);
    }
    for (const inc of G.incidents) if (inc.layer === layer || (layer === 'sewer' && G.hasSignal)) { g.strokeStyle = `rgba(${inc.kind === 'gift' ? '255,138,30' : '255,51,102'},${Math.min(1, inc.t)})`; g.lineWidth = 1.5; g.beginPath(); g.arc(X(inc.x), Z(inc.z), 4 + (1 - (inc.t % 1)) * 6, 0, Math.PI * 2); g.stroke(); }
    // Purr (or a marker at the nearest ladder/grate when viewing the other layer)
    const p = G.purr;
    if (p.layer === layer) {
      const x = X(p.x), z = Z(p.z), s = big ? 6 : 4;
      g.save(); g.translate(x, z); g.rotate(-p.yaw + Math.PI);
      g.fillStyle = '#ff8a15'; g.strokeStyle = '#ffffff'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(0, -s * 1.3); g.lineTo(s, s); g.lineTo(-s, s); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
  }
}
