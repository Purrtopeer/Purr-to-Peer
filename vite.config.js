import { defineConfig, transformWithEsbuild } from 'vite';
import { parse } from 'acorn';
import { readFileSync, writeFileSync } from 'node:fs';
import { trimModule, trimCore, quiet } from './scripts/trim-three.mjs';
import { prune } from './scripts/prune.mjs';
import { plan, apply } from './scripts/names.mjs';
import { packText } from './scripts/pack-text.mjs';
import { sayOnce } from './scripts/say-once.mjs';

// Three.js creates canvases with createElementNS + the XHTML namespace string.
// It is not a network request, but we swap it for createElement so the
// 1mbgame.com offline scanner never sees an http:// string in the bundle.
const stripNamespaceUrl = () => ({
  name: 'strip-xhtml-namespace',
  renderChunk(code) {
    return code.replace(/createElementNS\(\s*(["'`])http:\/\/www\.w3\.org\/1999\/xhtml\1\s*,/g, 'createElement(');
  },
});

// (v44) three.js carries the shader text of every material it has. The game draws only with standard, physical, basic
// and depth materials and shaders of its own (points too), with a colour background and no point-light shadows, so
// the text of the other materials (lambert, phong, toon, matcap, normal, points, dashed lines, sprites, background
// pictures, cube and equirect maps, point-light shadow distance, shadow catcher) is left out (about 27 KB). Using one
// of those materials would now fail to compile: put its name back here first.
const UNUSED = ['meshlambert', 'meshphong', 'meshtoon', 'meshmatcap', 'meshnormal', 'points', 'linedashed', 'sprite', 'background', 'backgroundCube', 'cube', 'equirect', 'distanceRGBA', 'shadow']
  .flatMap((p) => [p + '_vert', p + '_frag'])
  .concat(['lights_lambert_pars_fragment', 'lights_lambert_fragment', 'lights_phong_pars_fragment', 'lights_phong_fragment', 'lights_toon_pars_fragment', 'lights_toon_fragment', 'gradientmap_pars_fragment'])
  // (v46) and the parts of the standard and physical shaders for features no material of the game turns on: morph
  // targets, skinning, batching, logarithmic depth, clipping planes, alpha hash, iridescence, transmission, and the
  // light, AO, bump, normal, displacement, emissive and alpha maps (each chunk is all inside its feature's #ifdef;
  // about 20 KB). Turning one of those features on would draw without it: put its chunks back here first.
  .concat(['morphcolor_vertex', 'morphnormal_vertex', 'morphtarget_pars_vertex', 'morphtarget_vertex', 'morphinstance_vertex', 'skinbase_vertex', 'skinning_pars_vertex', 'skinning_vertex',
    'skinnormal_vertex', 'batching_pars_vertex', 'batching_vertex', 'logdepthbuf_fragment', 'logdepthbuf_pars_fragment', 'logdepthbuf_pars_vertex', 'logdepthbuf_vertex', 'clipping_planes_fragment',
    'clipping_planes_pars_fragment', 'clipping_planes_pars_vertex', 'clipping_planes_vertex', 'alphahash_fragment', 'alphahash_pars_fragment', 'iridescence_fragment', 'iridescence_pars_fragment',
    'transmission_fragment', 'transmission_pars_fragment', 'lightmap_pars_fragment', 'aomap_fragment', 'aomap_pars_fragment', 'bumpmap_pars_fragment', 'normalmap_pars_fragment',
    'displacementmap_pars_vertex', 'displacementmap_vertex', 'emissivemap_fragment', 'emissivemap_pars_fragment', 'alphamap_fragment', 'alphamap_pars_fragment'])
  // (v51) and the shadow catcher's mask and the points material's map (both materials already left out), the normal- and
  // bump-map step of the normals (their helpers are already out), dithering, the clearcoat maps, premultiplied alpha and
  // the specular, roughness and metalness map samplers: all inside their feature's #ifdef, none turned on (about 3 KB).
  .concat(['shadowmask_pars_fragment', 'map_particle_fragment', 'map_particle_pars_fragment', 'normal_fragment_maps', 'dithering_fragment', 'dithering_pars_fragment',
    'clearcoat_pars_fragment', 'clearcoat_normal_fragment_maps', 'premultiplied_alpha_fragment', 'specularmap_pars_fragment', 'roughnessmap_pars_fragment', 'metalnessmap_pars_fragment'])
  // (v51, 21 Dec) and three.js's tone-mapping curves: the game tone-maps in its own post pass (gfx.js, AgX), the renderer
  // runs with NoToneMapping, so this chunk is never inserted.
  .concat(['tonemapping_pars_fragment']);
// (v51) and WebXR: the game never starts a VR or AR session, so the renderer gets a stand-in that is never presenting
// (its WebXRManager, depth sensing and controllers, about 12 KB, are left out). Using WebXR would need it back.
const XR_STUB = `class WebXRManager extends EventDispatcher {
\tconstructor() { super(); this.enabled = false; this.isPresenting = false; this.cameraAutoUpdate = true; }
\tsetAnimationLoop() {} updateCamera() {} getCamera() { return null; } dispose() {}
\thasDepthSensing() { return false; } getDepthSensingMesh() { return null; } getEnvironmentBlendMode() {}
}`;
// (v68) and the classes whose questions trim-three.mjs answers with no (NEVER): the game can't use them without taking theirs out there first.
const GONE = /\b(Video|Compressed|CompressedArray|CompressedCube|External|Framebuffer|Cube|Data3D)Texture\b|\bWebGL(3D|Cube)RenderTarget\b|\b(CubeCamera|ArrayCamera|BatchedMesh|SkinnedMesh|Sprite|Line|LineSegments|LineLoop|LOD|LightProbe|RectAreaLight|SpotLight|FogExp2)\b|\b(InterleavedBuffer|GLBuffer)Attribute\b|\b(MeshToon|MeshPhong|MeshLambert|MeshDistance|MeshMatcap|MeshNormal|LineBasic|LineDashed|Points|Sprite|Shadow|RawShader)Material\b/;
const trimThree = () => ({
  name: 'trim-three-shaders',
  transform(code, id) {
    if (/\/src\/\w+\.js$/.test(id)) for (const m of code.matchAll(/import\s*\{([^}]*)\}\s*from 'three'/g)) { const w = GONE.exec(m[1]); if (w) this.error(`trim-three: ${w[0]} is not in this build (scripts/trim-three.mjs, NEVER)`); }
    const hush = process.env.LONG_NAMES ? (c) => c : quiet;
    if (id.includes('three.core.js')) { try { return hush(trimCore(code)); } catch (e) { this.error(e.message); } }
    if (!id.includes('three.module.js')) return null;
    const x0 = code.indexOf('class WebXRManager extends EventDispatcher {'), x1 = x0 < 0 ? -1 : code.indexOf('\n}\n', x0);
    if (x1 < 0) this.error('trim-three-shaders: WebXRManager not found');
    code = code.slice(0, x0) + XR_STUB + code.slice(x1 + 2);
    let n = 0;
    code = code.replace(new RegExp(`\\t(${UNUSED.join('|')}): [\\w$]+(,?)`, 'g'), (m, k, c) => { n++; return `\t${k}: ""${c}`; });
    if (n !== UNUSED.length) this.error(`trim-three-shaders: found ${n} of ${UNUSED.length} chunks`);
    // (v51, 21 Dec) and the rest of what the game never uses (scripts/trim-three.mjs, about 52 KB)
    try { return hush(trimModule(code)); } catch (e) { this.error(e.message); }
  },
});

// (v52) and what nothing ever calls: class methods whose name is never read in the whole program (scripts/prune.mjs, about
// 57 KB on each edition; nearly all of it is three.js). Stops the build when it finds suspiciously little or much.
const pruneUnused = () => ({
  name: 'prune-unused',
  renderChunk(code) {
    let n = 0, b = 0;
    const out = prune(code, (cut, bytes) => { n = cut.length; b = bytes; if (process.env.PRUNE_DUMP) writeFileSync(process.env.PRUNE_DUMP, cut.map((d) => `${d.kind} ${d.name} ${d.e - d.s}`).join('\n')); });
    if (n < 200 || n > 600) this.error(`prune-unused: ${n} definitions, ${b} characters: look at scripts/prune.mjs`);
    return { code: out, map: null };
  },
});

// The Christmas edition (v27) is the same code built with XMAS=1: __XMAS__ is a constant, so each build drops the
// other edition's code. It builds into dist-xmas.
const XMAS = process.env.XMAS === '1';

// (v35 for the Christmas edition, v37 for both; v51, 21 Dec: before the minifier, so any minifier can follow) The build
// squeezes the shader text: every string or template string in the bundle that runs over several lines and reads as
// GLSL (found by parsing the bundle, so nothing else is touched): three.js's shader chunks and the game's shaders. It
// drops the GLSL comments, each line's indentation and trailing spaces and the empty lines; on a line with no #
// directive and no ${} it also drops the spaces around = , ; ( ) { } * / ? : < > & | and writes float numbers short
// (1.0 as 1., 0.5 as .5, both valid GLSL); and it joins the lines, except that a # directive or a line with a ${} keeps
// its own line. A string that starts or ends with a line break keeps one, for what is put before or after it when the
// game runs. Text the game looks for in a shader to patch it must not depend on those spaces: '#include <...>' lines,
// single words, or a regular expression that allows the spaces (gfx.js, cars.js, creatures.js). (Before v51 three.js's
// chunks were squeezed but those patches looked for the spaced text: the cloud shadows and the cars' clearcoat patch had
// stopped working.) A string with a backslash, backtick or $ in it is left as it is.
const GLSL = /void main|gl_\w|\bvec[234]\b|\bmat[34]\b|#include|#ifn?def|#define|#endif|\b(uniform|varying|attribute) +\w+ +\w+/;
const M = '\u0001'; // stands for each ${} while a template is squeezed
export function squeezeShader(parts) {
  if (parts.some((r) => r == null || /[\\`$\u0001]/.test(r))) return null;
  let t = parts.join(M);
  if (!t.includes('\n') || !t.includes(';') || !GLSL.test(t)) return null;
  const lead = /^[ \t]*\n/.test(t), trail = /\n[ \t]*$/.test(t);
  // the comments (one that would run into a ${} leaves the string as it is)
  let c = '';
  for (let i = 0; i < t.length; ) {
    if (t[i] === '/' && t[i + 1] === '/') { const j = t.indexOf('\n', i), e = j < 0 ? t.length : j; if (t.slice(i, e).includes(M)) return null; i = e; continue; }
    if (t[i] === '/' && t[i + 1] === '*') { const j = t.indexOf('*/', i + 2); if (j < 0 || t.slice(i, j).includes(M)) return null; c += t.slice(i, j).includes('\n') ? '\n' : ' '; i = j + 2; continue; }
    c += t[i++];
  }
  const L = c.split('\n').map((l) => l.trim()).filter(Boolean)
    .map((l) => (l[0] === '#' || l.includes(M) ? l : l.replace(/ *([=,;(){}*/?:<>&|]) */g, '$1').replace(/(?<![\w.])(\d+)\.0+(?![\d\w.])/g, '$1.').replace(/(?<![\w.])0\.(\d)/g, '.$1')));
  let o = lead ? '\n' : '';
  L.forEach((l, i) => {
    if (i) { const a = L[i - 1]; o += a[0] === '#' || l[0] === '#' || a.includes(M) || l.includes(M) ? '\n' : /[;{},()]$/.test(a) || /^[;{},()]/.test(l) ? '' : ' '; }
    o += l;
  });
  if (trail && L.length) o += '\n';
  const out = o.split(M);
  return out.length === parts.length ? out : null;
}
// Walks a parsed program, calling f(node, parent) for every node.
function walk(n, f, parent = null) {
  if (!n || typeof n.type !== 'string') return;
  f(n, parent);
  for (const k in n) {
    if (k === 'type' || k === 'start' || k === 'end') continue;
    const v = n[k];
    if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') walk(c, f, n); }
    else if (v && typeof v.type === 'string') walk(v, f, n);
  }
}
// Replaces [start, end, text] spans in code (spans do not overlap).
const splice = (code, R) => { R.sort((x, y) => y[0] - x[0]); for (const [a, b, t] of R) code = code.slice(0, a) + t + code.slice(b); return code; };
const squeezeGlsl = () => ({
  name: 'squeeze-glsl',
  renderChunk(code) {
    const R = [], dump = [];
    let n = 0, before = 0, after = 0;
    walk(parse(code, { ecmaVersion: 'latest', sourceType: 'module' }), (node, parent) => {
      if (parent && ((/Property|MethodDefinition/.test(parent.type) && parent.key === node) || /^(Import|Export)/.test(parent.type) || parent.type === 'TaggedTemplateExpression')) return;
      let parts, out;
      if (node.type === 'TemplateLiteral') parts = node.quasis.map((q) => q.value.cooked);
      else if (node.type === 'Literal' && typeof node.value === 'string') parts = [node.value];
      else return;
      if (!(out = squeezeShader(parts))) return;
      n++; before += parts.join('').length; after += out.join('').length;
      if (process.env.SQ_DUMP) dump.push(JSON.stringify(parts.join('${}').slice(0, 60)) + '\n   -> ' + JSON.stringify(out.join('${}').slice(0, 60)));
      if (node.type === 'Literal') R.push([node.start, node.end, JSON.stringify(out[0])]);
      else node.quasis.forEach((q, i) => R.push([q.start, q.end, out[i]]));
    });
    if (n < 150) this.error(`squeeze-glsl: only ${n} shader strings found`);
    if (process.env.SQ_DUMP) writeFileSync(process.env.SQ_DUMP, `${n} strings, ${before} -> ${after} characters\n` + dump.join('\n'));
    return { code: splice(code, R), map: null };
  },
});
// (v55) Math.sin, Math.max and the like are said about 2,000 times. Each gets a name of its own at the top of the program,
// which the minifier shortens to a letter or two: about 12 KB less in each edition, and the same functions are called.
// Math.random stays as it is, so that a test can put a repeatable one in its place.
const shortMath = () => ({
  name: 'short-math',
  renderChunk(code) {
    const R = [], names = new Set();
    walk(parse(code, { ecmaVersion: 'latest', sourceType: 'module' }), (n) => {
      if (n.type === 'Identifier' && /^\$m_/.test(n.name)) this.error('short-math: the name ' + n.name + ' is taken');
      if (n.type !== 'MemberExpression' || n.computed || n.object.type !== 'Identifier' || n.object.name !== 'Math' || n.property.name === 'random') return;
      names.add(n.property.name); R.push([n.start, n.end, '$m_' + n.property.name]);
    });
    if (R.length < 500) this.error(`short-math: only ${R.length} uses found`);
    return { code: `const ${[...names].map((k) => `$m_${k} = Math.${k}`).join(', ')};\n` + splice(code, R), map: null };
  },
});

// (v61) The materials are changed by looking for three.js's '#include <name>' lines in their shader text, about 130 times. Said once instead:
// a method of the text that takes the name, and one that keeps the line and puts something after it. About 2 KB.
const sayInclude = () => ({
  name: 'say-include',
  renderChunk(code) {
    const R = [], text = (q) => (q.type === 'Literal' && typeof q.value === 'string' ? [q, q.value] : q.type === 'TemplateLiteral' ? [q, q.quasis[0].value.cooked] : q.type === 'BinaryExpression' && q.operator === '+' ? text(q.left) : null); let k = 0;
    walk(parse(code, { ecmaVersion: 'latest', sourceType: 'module' }), (n) => {
      if (n.type !== 'CallExpression' || n.callee.type !== 'MemberExpression' || n.callee.property.name !== 'replace' || n.arguments.length !== 2 || n.arguments[0].type !== 'Literal') return;
      const m = /^#include <(\w+)>$/.exec(n.arguments[0].value), t = m && text(n.arguments[1]); if (!m) return;
      const same = t && t[1].startsWith(m[0] + '\n'), P = n.callee.property, A = n.arguments[0];
      R.push([P.start, P.end, same ? '$keepInc' : '$inc'], [A.start, A.end, JSON.stringify(m[1])]);
      if (same) { k++; const q = t[0], cut = t[1].slice(m[0].length + 1); if (q.type === 'Literal') R.push([q.start, q.end, JSON.stringify(cut)]); else { const e = q.quasis[0], raw = code.slice(e.start, e.end), i = raw.search(/\n|\\n/); R.push([e.start, e.start + i + (raw[i] === '\n' ? 1 : 2), '']); } }
    });
    if (R.length < 200 || k < 50) this.error(`say-include: only ${R.length / 2}, ${k}`);
    return { code: "String.prototype.$inc = function (n, t) { return this.replace('#include <' + n + '>', t); }; String.prototype.$keepInc = function (n, t) { return this.$inc(n, '#include <' + n + '>\\n' + t); };\n" + splice(code, R), map: null };
  },
});

// (v61) `let` is two bytes shorter than `const`, and neighbours that are both `let` become one statement. The program has been checked as it
// is written (nothing assigns to a const, or the build would stop here), so nothing else changes: about 10 KB less.
const constToLet = () => ({
  name: 'const-to-let',
  renderChunk(code) {
    const R = [];
    walk(parse(code, { ecmaVersion: 'latest', sourceType: 'module' }), (n) => { if (n.type === 'VariableDeclaration' && n.kind === 'const') R.push([n.start, n.start + 5, 'let']); });
    return { code: splice(code, R), map: null };
  },
});

// (v51, 21 Dec) After the minifier: a string with line breaks in it (terser writes each as \n, two bytes) is written as a
// template string, where a line break is one byte. Same text, so this is safe anywhere but a property name, which
// stays as it was.
const realNewlines = () => ({
  name: 'real-newlines',
  generateBundle(_, bundle) {
    for (const c of Object.values(bundle)) {
      if (c.type !== 'chunk') continue;
      const R = [];
      walk(parse(c.code, { ecmaVersion: 'latest', sourceType: 'module' }), (node, parent) => {
        if (node.type !== 'Literal' || typeof node.value !== 'string' || !node.value.includes('\n')) return;
        if (parent && ((parent.type === 'Property' || parent.type === 'PropertyDefinition' || parent.type === 'MethodDefinition') && parent.key === node)) return;
        if (parent && /^(Import|Export)/.test(parent.type)) return;
        const t = node.value.replace(/[\\`]|\$\{|[\u0000-\u0008\u000b-\u001f\u2028\u2029]/g, (m) => (m === '\\' ? '\\\\' : m === '`' ? '\\`' : m === '${' ? '\\${' : '\\u' + m.charCodeAt(0).toString(16).padStart(4, '0')));
        R.push([node.start, node.end, '`' + t + '`']);
      });
      c.code = splice(c.code, R);
    }
  },
});

// (v58) Last of all: short names for the properties that only the bundle uses (scripts/names.mjs says which and why, and how the
// tests cope). LONG_NAMES=1 leaves them as they are; SHORT_NAMES=file writes the table.
const shortNames = () => ({
  name: 'short-names',
  generateBundle(_, bundle) {
    if (process.env.LONG_NAMES) return;
    for (const c of Object.values(bundle)) {
      if (c.type !== 'chunk') continue;
      const map = plan(c.code, [readFileSync('index.html', 'utf8').replace(/<!--[\s\S]*?-->|<p>[^<]*/g, '')]), n = c.code.length;
      if (map.size < 1200) this.error(`short-names: only ${map.size} names`);
      c.code = apply(c.code, map);
      if (n - c.code.length < 60000) this.error(`short-names: only ${n - c.code.length} characters`);
      if (process.env.SHORT_NAMES) writeFileSync(process.env.SHORT_NAMES, JSON.stringify(Object.fromEntries(map)));
    }
  },
});

// (v60) After that: words that come back again and again in the shaders and the story are listed once (scripts/pack-text.mjs).
// PLAIN_TEXT=1 leaves the text as it is.
const wordList = () => ({
  name: 'word-list',
  generateBundle(_, bundle) {
    if (process.env.PLAIN_TEXT) return;
    for (const c of Object.values(bundle)) {
      if (c.type !== 'chunk') continue;
      const r = packText(c.code);
      if (r.saved < 40000) this.error(`word-list: only ${r.saved} bytes`);
      c.code = r.code; console.log(`word-list: ${r.n} texts, ${r.words} words, ${r.saved} bytes less`);
    }
  },
});

// (v62) And the strings and long names the program says many times are said once (scripts/say-once.mjs).
const saidOnce = () => ({
  name: 'said-once',
  generateBundle(_, bundle) {
    if (process.env.PLAIN_TEXT || process.env.LONG_NAMES) return;
    for (const c of Object.values(bundle)) {
      if (c.type !== 'chunk') continue;
      const r = sayOnce(c.code);
      if (r.saved < 15000) this.error(`said-once: only ${r.saved} bytes`);
      c.code = r.code; console.log(`said-once: ${r.n} words, ${r.saved} bytes less`);
    }
  },
});

// (v50) index.html's plain script (the error screens, ES5 so it runs even where the game's module can't) is written
// readable and minified here. target es5 makes the build fail if it ever uses newer syntax.
const minifyErrScript = () => ({
  name: 'minify-error-script',
  async transformIndexHtml(html) {
    const m = html.match(/<script>([\s\S]*?)<\/script>/);
    if (!m) throw new Error('minify-error-script: no plain <script> in index.html');
    const { code } = await transformWithEsbuild(m[1], 'ppErr.js', { minify: true, target: 'es5' });
    return html.replace(m[0], () => `<script>${code.trim()}</script>`);
  },
});

// its page title and the kicker over the logo (boot and title screens)
const xmasHtml = () => ({
  name: 'xmas-html',
  // (v51, 21 Dec) and index.html loses its indentation (nothing in it is whitespace-sensitive): about 0.6 KB
  transformIndexHtml: (html) => (XMAS ? html.replace('<title>Purr-to-Peer</title>', '<title>Purr-to-Peer Christmas Edition</title>').replaceAll('MESH OS · CHEDDARFORD', 'CHRISTMAS IN CHEDDARFORD') : html).replace(/\n[ \t]+/g, '\n'),
});

// (v72) The game also starts when index.html is opened by a double click. A browser lets a page from the disk load a plain script and a
// plain style sheet, but no module and nothing marked crossorigin (Vite writes both), so all one saw was the bare page. The program needs
// neither: it is one file without imports, wrapped in a function in strict mode, as a module would be.
const plainTags = () => ({
  name: 'plain-tags', enforce: 'post',
  transformIndexHtml: { order: 'post', handler(html, ctx) {
    if (!ctx.bundle) return html; // (the dev server serves modules)
    const h = html.replace('<script type="module" crossorigin src=', '<script defer src=').replace('<link rel="stylesheet" crossorigin href=', '<link rel="stylesheet" href=');
    if (h.length !== html.length - 32 || /crossorigin|type="module"/.test(h)) throw new Error('plain-tags: the two tags are not as they were');
    return h;
  } },
  generateBundle(_, bundle) {
    for (const c of Object.values(bundle)) {
      if (c.type !== 'chunk') continue;
      if (c.imports.length || c.exports.length || /\bimport\s*[.(]/.test(c.code)) this.error('plain-tags: this program needs to be a module');
      c.code = `(()=>{"use strict";${c.code.trim()}})()`;
    }
  },
});

export default defineConfig({
  base: './',
  plugins: [trimThree(), stripNamespaceUrl(), pruneUnused(), squeezeGlsl(), shortMath(), sayInclude(), constToLet(), realNewlines(), shortNames(), wordList(), saidOnce(), xmasHtml(), minifyErrScript(), plainTags()],
  define: { __XMAS__: JSON.stringify(XMAS) },
  build: {
    outDir: XMAS ? 'dist-xmas' : 'dist',
    target: 'es2020',
    // (v51, 21 Dec) terser, not Vite's default esbuild: it packs the same code about 7 KB smaller (it inlines and drops
    // more). pure_getters off keeps reads that look useless but are not (ui.js pulse: void el.offsetWidth restarts a CSS
    // animation). The three.js licence comment stays.
    minify: 'terser',
    // (v51, 21 Dec) two of terser's "unsafe" steps, about 1.3 KB in each edition with nothing on screen changed: object
    // methods written as key: function become methods, and comparisons are turned round where shorter. They would break
    // code that calls such a method with new, or compares objects that compute their value; the game does neither. (Its
    // unsafe_arrows step saves 2.2 KB more but breaks three.js, which calls some of those functions with new.)
    terserOptions: { safari10: false, ecma: 2020, compress: { passes: 3, pure_getters: false, unsafe_methods: true, unsafe_comps: true }, format: { comments: /@license/, ecma: 2020 } },
    assetsInlineLimit: 0,
    modulePreload: false,
    chunkSizeWarningLimit: 1200,
    // stable file names, so a rebuild overwrites the previous one in place (no stale assets piling up in dist/)
    rollupOptions: { output: { entryFileNames: 'assets/game.js', assetFileNames: 'assets/game[extname]' } },
  },
});
