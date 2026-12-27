// Bootstrap: renderer, input, synth, UI and game loop. Nothing is stored between sessions
// (no localStorage / sessionStorage / IndexedDB / cookies), so it runs inside a sandboxed iframe.
import { Vector3 } from 'three';
import { Renderer, YAW } from './render.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';
import { Game } from './game.js';
import { makePurr } from './purr.js';
import { queueRoyals, royalJobs, royalsReady, prewarmRats } from './creatures.js';

const $ = (id) => document.getElementById(id);
const canvas = $('gl');
let R, I, S, ui, G, booted = false;

// ------------------------------------------------------------ loader; the error screens are in index.html (ppErr)
// (v50) index.html's plain script draws every error screen, so they also work where this module can't run. It hears
// window errors and stray promise rejections itself; this module says when the game starts, fails or loses its graphics.
const E = window.ppErr;
E.start(); // the game's code runs (without this, index.html shows L-21 once the page has loaded)
const bootEl = $('boot'), bootBar = $('boot-bar'), bootMsg = $('boot-msg');
let bootPct = 0, bootStep = '';
// What the game was doing, for the error details: the loading step, or mode, phase and night, level, difficulty,
// graphics and resolution
E.state = () => (!booted ? `loading ${bootPct}%: ${bootStep}`
  : [G.mode, G.st && `${G.st.phase} ${G.st.cycle}`, G.purr?.layer, `${G.settings.diff} ${G.quick ? 'quick' : 'full'}`,
    `${['Low', 'Medium', 'High'][R.q]}${R.autoQ ? ' auto' : ''}`, `${R.w}x${R.h} @${R.pr}`].filter(Boolean).join(' · '));
// The device took the graphics memory back (iPhones do this to pages left in the background, or short of memory).
// The town can't be rebuilt in place, so the game stops: while loading it is a start error with L-13 (loading stops
// too), during play a full-screen RELOAD (allowed in the sandbox).
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  halted = true;
  if (!booted) { E.fail('lost', 'The graphics context was lost while loading.', true); return; }
  if (ui) ui.closePause();
  E.lost();
});
const nextFrame = () => new Promise((res) => { let done = false; const go = () => { if (!done) { done = true; res(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 80); });
async function stage(pct, msg) {
  if (E.dead) await new Promise(() => {}); // the game can't start: loading stops here and its error screen stays
  bootPct = pct; bootStep = msg;
  bootBar.style.width = pct + '%';
  if (!bootEl.classList.contains('err')) bootMsg.textContent = msg; // (an error on screen keeps its heading, L-11)
  await nextFrame();
}

async function boot() {
  S = new Sound(); // (v59) first of all: its worker makes the sounds while the town is built
  await stage(4, 'Baking materials…');
  try {
    R = new Renderer(canvas);
  } catch (err) {
    E.fail('gl', err, true); // L-12
    return;
  }
  // A shader that doesn't compile on this device (three.js would only log it, and the thing it draws would vanish)
  // goes into the error details too. Its log keeps three.js's "Shader Error" words, which the test tools look for.
  R.r.debug.onShaderError = (gl, prog, vs, fs) => {
    // the material's type and name (three.js writes them into the shader); the compiler's ERROR lines first
    const m = (gl.getShaderSource(fs) || '').match(/SHADER_TYPE (\S+)\s+#define SHADER_NAME ?(\S*)/) || [];
    const name = [m[1], m[2]].filter(Boolean).join(' ') || '?';
    const log = [gl.getShaderInfoLog(fs), gl.getShaderInfoLog(vs), gl.getProgramInfoLog(prog)].join('\n').replace(/\n\s*\n/g, '\n').trim();
    console.error(`THREE.WebGLProgram: Shader Error (${name})\n${log}`);
    E.note(`Shader did not compile (${name}): ${log.slice(0, 300)}`);
  };
  await stage(24, "Brushing Purr's fur…");
  makePurr(R.small);
  await stage(34, 'Cornering the Gnawers…');
  prewarmRats(R.small); // phones only ever draw the light rats
  await stage(46, 'Cornering the Rat King & Queen…');
  queueRoyals(); // their sculpts are finished in the background (see frame), long before they are needed
  royalJobs(R.small ? 120 : 250);
  await stage(58, 'Arriving in Cheddarford…');
  I = new Input(canvas);
  I.yaw = YAW;
  ui = new UI();
  G = new Game(R, I, S, ui);
  G.aim = { ok: false, x: 0, z: 0 };
  ui.attach(G, I, S);
  I.onGesture = () => S.unlock();
  I.bind($('b-pounce'), 'pounce');
  I.bind($('b-zoom'), 'zoomies');
  I.bind($('b-ctx'), 'ctx');
  I.bind($('b-bomb'), 'bomb');
  I.bind($('b-pause'), 'pause');
  I.bind($('b-mute'), 'mute');
  I.bind($('b-cam'), 'cam');
  I.bind($('b-lock'), 'camlock');
  I.bind($('b-hud'), 'hud');
  I.bind($('b-more'), 'more');
  wire();
  await stage(82, 'Lighting street lamps & shaders…');
  // compile surface and sewer programs now (the Royals and the sewer water too), instead of hitching on the first
  // frame, the first manhole or the Royals' arrival. Frames are drawn into the HDR target, and the colour space drawn
  // into is part of each program, so the compile targets it as well (compiled for the screen, every one was built twice)
  R.sewer.visible = true;
  R.r.setRenderTarget(R.post.main);
  let done = false; const t0 = performance.now(), shaders = (async () => { try { await R.r.compileAsync(R.scene, R.camera); } catch (e) { /* compiled on first use instead */ } done = true; })();
  while (S.todo[0] && !S.todo[0][2] && (!done || performance.now() - t0 < 2500) && S.prep(9, false, 30)) await nextFrame(); // (v59) no worker for the sounds: the first of each are made while the graphics card works
  await shaders;
  R.r.setRenderTarget(null);
  R.setLayer('surface');
  R.applyLight('sunset', 'night', 0.62);
  R.render();
  await stage(100, 'Nodes set. Ready!');
  booted = true;
  E.live(); // errors that came in while loading (the game started anyway) now show in the notice, L-14
  bootEl.classList.add('done');
  setTimeout(() => bootEl.classList.add('hidden'), 600);
  requestAnimationFrame(frame);
  // Debug handle for automated play-testing (read-only use; nothing is persisted).
  window.__PURR__ = {
    G, R, ui, S, I,
    halt(on = true) { halted = on; },
    step(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) { I.update(); handleKeys(); tick(dt); ui.update(dt); } },
    draw() { R.render(); },
    jobs: royalJobs,
  };
}

function resize() {
  const vv = window.visualViewport;
  const w = Math.round(vv ? vv.width : window.innerWidth) || window.innerWidth;
  const h = Math.round(vv ? vv.height : window.innerHeight) || window.innerHeight;
  R.resize(w, h);
  titleDrawn = 0; // a resized canvas is blank: draw the held title backdrop again
}

function wire() {
  resize();
  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));
  // Desktop mouse aim: left click pounces toward the cursor while Tab-aim is on.
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button === 0 && G.mode === 'play' && G.settings.mouseAim) I.pressed.add('pounce');
  });
  // Auto-pause when the tab or app loses focus.
  const autoPause = () => { if (G.mode === 'play' && !ui.paused && !ui.bannerOpen) ui.openPause(); };
  window.addEventListener('blur', autoPause);
  document.addEventListener('visibilitychange', () => { S.sleep(document.hidden); if (document.hidden) autoPause(); });
}

// Cursor -> ground plane (y = 0) for Tab mouse-aim.
const ray = new Vector3();
function updateAim() {
  const m = I.mouse;
  if (!m.inside || !G.settings.mouseAim) { G.aim.ok = false; return; }
  const cam = R.camera;
  ray.set((m.x / R.w) * 2 - 1, -(m.y / R.h) * 2 + 1, 0.5).unproject(cam).sub(cam.position).normalize();
  if (ray.y > -1e-3) { G.aim.ok = false; return; }
  const t = -cam.position.y / ray.y;
  G.aim.x = cam.position.x + ray.x * t;
  G.aim.z = cam.position.z + ray.z * t;
  G.aim.ok = true;
}

function handleKeys() {
  if (I.consume('mute')) ui.setMuted(!S.muted);
  if (I.consume('dev')) ui.toggleDev();
  if (I.consume('radar')) { G.settings.show.radar = !G.settings.show.radar; ui.applySettings(); }
  if (I.consume('camlock')) ui.toggleCamLock();
  if (I.consume('hud')) ui.toggleHud();
  if (I.consume('pause')) { if (ui.paused) ui.closePause(); else if (G.mode === 'play') ui.openPause(); }
  // the same key also asks for belt slot i: drop that so picking a card doesn't throw dynamite too
  for (let i = 0; i < 3; i++) if (I.consume(`b${i + 1}`) && ui.bannerOpen) { I.consume(`i${i + 1}`); ui.pickBanner(i, 'key'); }
  if (I.consume('more')) ui.toggleMore();
  if (G.mode === 'title' && (I.consume('ctx') || I.consume('pounce'))) ui.startRun(false);
  if (G.mode !== 'play' || ui.paused || ui.storyHold || R.cinematic) I.clearPressed(); // (v51) a held story line: no game input
}

let last = performance.now();
let titleT = 0;
// frame-time monitor: if the device can't hold ~45 fps during play, lower render cost
const perf = { t: 0, n: 0, sum: 0, cool: 4 };
function watchPerf(rawDt) {
  if (G.mode !== 'play' || ui.paused || ui.storyHold || document.hidden || !royalsReady()) return;
  perf.cool -= rawDt;
  if (perf.cool > 0 || rawDt > 0.25) return;
  perf.sum += rawDt; perf.n++;
  if (perf.n >= 90) {
    const avg = perf.sum / perf.n;
    perf.sum = 0; perf.n = 0;
    if (avg > 1 / 42 && R.autoQ && !(G.end.war.on && R.pr < 1.02)) { // (v61: in the last fight only what costs no time: with the shadows off every shader is built again)
      const what = R.degrade(); if (what) { perf.cool = 3; console.info(`[purr] adaptive quality: ${what}`); } }
  }
}
// Frame-rate line in the developer menu: frames per second, graphics level, resolution, triangles and draw calls
const fps = { t: 0, n: 0, el: null };
function showFps(rawDt) {
  fps.t += rawDt; fps.n++;
  if (fps.t < 0.5) return;
  const el = fps.el || (fps.el = $('dev-fps'));
  if (el && !ui.el.dev.classList.contains('hidden')) {
    const i = R.r.info.render;
    el.textContent = `${Math.round(fps.n / fps.t)} FPS · ${['Low', 'Medium', 'High'][R.q]}${R.autoQ ? ' (Auto)' : ''} · ${R.pr.toFixed(2)}x · ${(i.triangles / 1e6).toFixed(2)} M triangles · ${i.calls} calls`;
  }
  fps.t = 0; fps.n = 0;
}
let halted = false, titleDrawn = 0;
function tick(dt) {
  if (ui.paused) return;
  if (G.meet.on || (ui.storyHold && G.opening)) G.still(dt); // (v58: in the opening Purr breathes and the snow falls; v62: a scene goes on by itself)
  else if (!ui.storyHold) G.update(dt * G.end.slow); // (v51, 21 Dec, add-on 3) the fight waits while a story line holds; (v60) slow motion at the very end
}
// (v72) An error in a frame is caught here, with its place in the code: where the game's file counts as somebody else's (the 1MB site's
// frame), the page itself would only be told "Script error." The next frame comes all the same.
function frame(now) {
  requestAnimationFrame(frame);
  try { beat(now); } catch (e) { console.error(e); E.note(e); }
}
function beat(now) {
  if (halted) { last = now; return; }
  let dt = (now - last) / 1000;
  last = now;
  watchPerf(dt);
  showFps(dt);
  if (!(dt > 0)) dt = 0;
  if (dt > 0.05) dt = 0.05;
  I.enabled = G.mode === 'play' && !ui.paused && !ui.storyHold && !R.cinematic;
  I.update();
  handleKeys();
  updateAim();
  if (G.mode === 'title') {
    titleT += dt;
    R.cinematic = { x: -40 + Math.sin(titleT * 0.06) * 36, z: -4 + Math.sin(titleT * 0.04) * 14, dist: 2.1 };
  }
  tick(dt);
  if (G.mode === 'title') R.applyLight('sunset', 'night', 0.62);
  ui.update(dt);
  // on phones the title card covers most of the town: it is drawn a few times, then held still (no drawing)
  if (G.mode === 'title' && R.small) { if (titleDrawn++ < 3) R.render(); } else R.render();
  S.prep(dt, G.mode === 'play' && !ui.paused);
  if (!royalsReady()) royalJobs(G.mode === 'play' && !ui.paused ? 4 : R.small ? 9 : 14);
}
boot().catch((e) => E.fail('fail', e, true)); // the loading code threw: L-20
