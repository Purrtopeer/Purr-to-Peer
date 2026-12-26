// (v51, 21 December 2026) More of three.js that the game never uses, left out of the build: about 52 KB on each
// edition (and about 4 KB more on 21 December, turn 3), nothing on screen changes. vite.config.js (trimThree) runs these on three.module.js and three.core.js.
// Every step stops the build when the text it looks for is gone (a three.js update), so nothing is cut blindly.
// Using one of these features again means taking its step out first:
// - shader text: the #if branches of features no material turns on (below: FALSE_DEF and ZERO)
// - renderer: clipping planes, morph targets and uniform buffers get stand-ins; the copy, read and init texture
//   methods, the compressed texture formats and the uniform updates of material types the game has none of go
// - core: raycasting (the game never picks objects with a ray) and the CSS colour names (colours are numbers)

import { parse } from 'acorn';

// (v61) three.js's messages for its users: its console lines go (the game has its own log for shader errors, main.js), and the errors it throws
// get a number for a text (where it happened stands in the error's details). About 5 KB. LONG_NAMES=1 keeps them.
let nr = 0;
export function quiet(code) {
  const R = [], walk = (n, p) => {
    if (!n || typeof n.type !== 'string') return;
    if (n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression' && n.expression.callee.type === 'MemberExpression' && n.expression.callee.object.name === 'console') { R.push([n.start, n.end, /Block|Program|SwitchCase/.test(p.type) ? '' : '{}']); return; }
    if (n.type === 'ThrowStatement' && n.argument.type === 'NewExpression' && /Error$/.test(n.argument.callee.name) && n.argument.arguments.length === 1) { R.push([n.argument.start, n.argument.end, `Error( 'three ${++nr}' )`]); return; }
    for (const k in n) { const v = n[k]; if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') walk(c, n); } else if (v && typeof v.type === 'string') walk(v, n); }
  };
  walk(parse(code, { ecmaVersion: 'latest', sourceType: 'module' }));
  if (R.length < 5) throw new Error('trim-three: only ' + R.length + ' messages');
  R.sort((a, b) => b[0] - a[0]); for (const [a, b, t] of R) code = code.slice(0, a) + t + code.slice(b);
  return code;
}

// end of the block whose { is at `open` (skips strings and comments)
function braceEnd(code, open) {
  let d = 0;
  for (let i = open; i < code.length; i++) {
    const c = code[i];
    if (c === '{') d++;
    else if (c === '}') { d--; if (!d) return i; }
    else if (c === '"' || c === "'" || c === '`') { const q = c; i++; while (i < code.length && code[i] !== q) { if (code[i] === '\\') i++; i++; } }
    else if (c === '/' && code[i + 1] === '/') i = code.indexOf('\n', i);
    else if (c === '/' && code[i + 1] === '*') i = code.indexOf('*/', i) + 1;
  }
  return -1;
}
// replace the block that starts with `head` (every one with all)
function replaceBlock(code, head, repl, all = false) {
  let n = 0, from = 0;
  for (;;) {
    const s = code.indexOf(head, from);
    if (s < 0) break;
    const e = braceEnd(code, code.indexOf('{', s + head.length - 1));
    if (e < 0) throw new Error('trim-three: no end for ' + head);
    code = code.slice(0, s) + repl + code.slice(e + 1); n++; from = s + repl.length;
    if (!all) break;
  }
  if (!n) throw new Error('trim-three: not found: ' + head);
  return code;
}

// Shader switches that are never on in this game (no material, light or renderer setting turns them on), and light
// counts that are always 0 (no spot, rect-area or probe lights, no point-light shadows).
const FALSE_DEF = new Set(('USE_ANISOTROPY USE_IRIDESCENCE USE_TRANSMISSION USE_DISPERSION USE_LIGHT_PROBES FOG_EXP2 SHADOWMAP_TYPE_VSM SHADOWMAP_TYPE_PCF ' +
  'USE_BATCHING USE_BATCHING_COLOR USE_MORPHTARGETS USE_MORPHNORMALS USE_MORPHCOLORS MORPHTARGETS_TEXTURE USE_SKINNING USE_POINTS_UV USE_LOGDEPTHBUF USE_LOGARITHMIC_DEPTH_BUFFER ' +
  'USE_CLIPPING_PLANES USE_ALPHAHASH DITHERING PREMULTIPLIED_ALPHA USE_NORMALMAP USE_NORMALMAP_OBJECTSPACE USE_NORMALMAP_TANGENTSPACE USE_BUMPMAP USE_DISPLACEMENTMAP ' +
  'USE_EMISSIVEMAP USE_LIGHTMAP USE_AOMAP USE_ALPHAMAP USE_ROUGHNESSMAP USE_METALNESSMAP USE_SPECULARMAP USE_SPECULAR_COLORMAP USE_SPECULAR_INTENSITYMAP ' +
  'USE_CLEARCOATMAP USE_CLEARCOAT_ROUGHNESSMAP USE_CLEARCOAT_NORMALMAP USE_SHEEN_COLORMAP USE_SHEEN_ROUGHNESSMAP USE_IRIDESCENCEMAP USE_IRIDESCENCE_THICKNESSMAP ' +
  'USE_TRANSMISSIONMAP USE_THICKNESSMAP USE_ANISOTROPYMAP USE_GRADIENTMAP USE_MATCAP USE_TANGENT FLAT_SHADED ENVMAP_TYPE_CUBE ENVMAP_MODE_REFRACTION USE_REFLECTIVITY').split(' '));
const ZERO = new Set(['NUM_RECT_AREA_LIGHTS', 'NUM_SPOT_LIGHTS', 'NUM_SPOT_LIGHT_SHADOWS', 'NUM_SPOT_LIGHT_MAPS', 'NUM_SPOT_LIGHT_COORDS', 'NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS', 'NUM_POINT_LIGHT_SHADOWS', 'NUM_LIGHT_PROBES']);

// true / false when a condition is decided by the lists above, null when it is not (the branch stays as it is)
function cond(kind, expr) {
  if (kind === 'ifdef') return FALSE_DEF.has(expr.trim()) ? false : null;
  if (kind === 'ifndef') return FALSE_DEF.has(expr.trim()) ? true : null;
  const ors = expr.split('||').map((o) => o.split('&&').map((t) => {
    t = t.trim().replace(/^\(\s*/, '').replace(/\s*\)$/, '');
    let m = t.match(/^(!?)\s*defined\s*\(?\s*(\w+)\s*\)?$/);
    if (m) return FALSE_DEF.has(m[2]) ? !!m[1] : null;
    m = t.match(/^(\w+)\s*(>|>=|==|!=|<)\s*(\d+)$/);
    if (m && ZERO.has(m[1])) { const n = +m[3]; return { '>': 0 > n, '>=': 0 >= n, '==': 0 === n, '!=': 0 !== n, '<': 0 < n }[m[2]]; }
    return null;
  }));
  let open = false;
  for (const ands of ors) {
    if (ands.some((x) => x === false)) continue;
    if (ands.every((x) => x === true)) return true;
    open = true;
  }
  return open ? null : false;
}
// one shader chunk without its dead branches (an undecided #if keeps its lines; a decided one loses its #if lines)
function stripGlsl(src) {
  const out = [], st = [];
  const live = () => st.every((f) => f.on);
  for (const line of src.split('\n')) {
    const m = line.match(/^\s*#\s*(ifdef|ifndef|if|elif|else|endif)\b\s*(.*)$/);
    if (!m) { if (live()) out.push(line); continue; }
    const [, kw, rest] = m, expr = rest.replace(/\/\/.*$/, '');
    if (kw === 'ifdef' || kw === 'ifndef' || kw === 'if') {
      if (!live()) { st.push({ on: false, dead: true }); continue; }
      const v = cond(kw, expr);
      if (v === false) st.push({ on: false, shown: false, done: false });
      else if (v === true) st.push({ on: true, shown: false, done: true });
      else { st.push({ on: true, shown: true, done: false }); out.push(line); }
      continue;
    }
    const f = st[st.length - 1];
    if (f.dead) { if (kw === 'endif') st.pop(); continue; }
    const parentLive = st.slice(0, -1).every((g) => g.on);
    if (kw === 'elif') {
      if (f.done) { f.on = false; continue; }
      const v = cond('if', expr);
      if (v === false) { f.on = false; continue; }
      if (v === true) { if (f.shown) out.push(line.replace(/#\s*elif.*/, '#else')); f.on = true; f.done = true; continue; }
      if (f.shown) out.push(line); else { out.push(line.replace(/#\s*elif/, '#if')); f.shown = true; }
      f.on = true; continue;
    }
    if (kw === 'else') {
      if (f.done) { f.on = false; continue; }
      if (f.shown) out.push(line);
      f.on = true; f.done = true; continue;
    }
    st.pop(); if (f.shown && parentLive) out.push(line); // endif
  }
  return out.join('\n');
}

export function trimModule(code) {
  // shader chunks: every `var name = "...";` line of three.module.js that holds #if branches
  let chunks = 0;
  code = code.replace(/^(var \w+(?:\$\d+)? = )"((?:[^"\\\n]|\\.)*)";$/gm, (all, head, body) => {
    if (!body.includes('#if') && !body.includes('#el')) return all;
    chunks++;
    return head + JSON.stringify(stripGlsl(JSON.parse('"' + body + '"'))) + ';';
  });
  if (chunks < 60) throw new Error(`trim-three: only ${chunks} shader chunks found`);
  code = replaceBlock(code, 'function WebGLClipping( properties ) {', 'function WebGLClipping() { return { uniform: { value: null, needsUpdate: false }, numPlanes: 0, numIntersection: 0, init() { return false; }, beginShadows() {}, endShadows() {}, setGlobalState() {}, setState() {} }; }');
  code = replaceBlock(code, 'function WebGLMorphtargets( gl, capabilities, textures ) {', 'function WebGLMorphtargets() { return { update() {} }; }');
  code = replaceBlock(code, 'function WebGLUniformsGroups( gl, info, capabilities, state ) {', 'function WebGLUniformsGroups() { return { bind() {}, update() {}, dispose() {} }; }');
  for (const m of ['copyTextureToTexture', 'copyFramebufferToTexture', 'readRenderTargetPixels', 'initRenderTarget', 'initTexture']) code = replaceBlock(code, `\t\tthis.${m} = function (`, '');
  code = replaceBlock(code, '\t\tthis.readRenderTargetPixelsAsync = async function (', '');
  const a = code.indexOf('\t\t// S3TC\n'), b = code.indexOf('\t\t//\n\n\t\tif ( p === UnsignedInt248Type )');
  if (a < 0 || b < a) throw new Error('trim-three: compressed texture formats not found');
  code = code.slice(0, a) + code.slice(b);
  for (const f of ['refreshUniformsLine', 'refreshUniformsDash', 'refreshUniformsPoints', 'refreshUniformsSprites', 'refreshUniformsPhong', 'refreshUniformsToon', 'refreshUniformsMatcap', 'refreshUniformsDistance'])
    code = replaceBlock(code, `\tfunction ${f}(`, `\tfunction ${f}() {}`);
  // (v51, 21 Dec, turn 3) and (about 4 KB): uploading compressed, array and 3D textures, and cube textures made of
  // pictures (the game's textures are flat data and canvas textures; its only cube maps are PMREM's render targets),
  // multi-draw (batched meshes), the transmission pass (no material is see-through by transmission), the VSM shadow
  // blur (the shadows are PCF soft) and PMREM from pictures (the game makes its environment with fromScene)
  const t0 = code.indexOf('\t\t\t} else if ( texture.isCompressedTexture ) {'), t1 = code.indexOf('\t\t\t} else if ( texture.isFramebufferTexture ) {', t0);
  if (t0 < 0 || t1 < t0) throw new Error('trim-three: texture upload branches not found');
  code = code.slice(0, t0) + code.slice(t1);
  code = replaceBlock(code, '\tfunction uploadCubeTexture( textureProperties, texture, slot ) {', '\tfunction uploadCubeTexture() {}');
  code = replaceBlock(code, '\tfunction renderMultiDraw( starts, counts, drawCount ) {', '\tfunction renderMultiDraw() {}', true);
  code = replaceBlock(code, '\tfunction renderMultiDrawInstances( starts, counts, drawCount, primcount ) {', '\tfunction renderMultiDrawInstances() {}', true);
  code = replaceBlock(code, '\t\tfunction renderTransmissionPass( opaqueObjects, transmissiveObjects, scene, camera ) {', '\t\tfunction renderTransmissionPass() {}');
  code = replaceBlock(code, '\tfunction VSMPass( shadow, camera ) {', '\tfunction VSMPass() {}');
  for (const m of ['compileCubemapShader', 'compileEquirectangularShader']) code = replaceBlock(code, `\t${m}() {`, `\t${m}() {}`);
  code = replaceBlock(code, '\t_textureToCubeUV( texture, cubeUVRenderTarget ) {', '\t_textureToCubeUV() {}');
  // (v68) cube maps made of pictures, and backgrounds that are pictures (the sky is a colour); point lights throw no shadows here
  code = replaceBlock(code, 'function WebGLCubeMaps( renderer ) {', 'function WebGLCubeMaps() { return { get( t ) { return t; }, dispose() {} }; }');
  code = replaceBlock(code, 'function WebGLCubeUVMaps( renderer ) {', 'function WebGLCubeUVMaps() { return { get( t ) { return t; }, dispose() {} }; }');
  code = replaceBlock(code, '\tfunction addToRenderList( renderList, scene ) {', '\tfunction addToRenderList() {}');
  const s0 = code.indexOf('function WebGLShadowMap( renderer, objects, capabilities ) {'), s1 = braceEnd(code, code.indexOf('{', s0)), S = code.slice(s0, s1).replaceAll('light.isPointLight === true', 'false');
  if (s0 < 0 || S.length > s1 - s0 - 20) throw new Error('trim-three: point light shadows not found');
  code = code.slice(0, s0) + S + code.slice(s1);
  // drawing straight into a texture with several samples (an extension of headsets' browsers) and throwing away a depth buffer early (only there)
  code = replaceBlock(code, '\tfunction useMultisampledRTT( renderTarget ) {', '\tfunction useMultisampledRTT() { return false; }');
  const q = code.replace(/(const supportsInvalidateFramebuffer = )[^;]+;/, '$1false;').replace(/(const multisampledRTTExt = )[^;]+;/, '$1null;'); if (q.length > code.length - 100) throw new Error('trim-three: headset switches not found');
  const [c, n] = never(q); if (n < 100) throw new Error(`trim-three: only ${n} questions answered`);
  return c;
}

export function trimCore(code) {
  code = replaceBlock(code, 'const _colorKeywords = {', 'const _colorKeywords = {}');
  // (v68) a running number instead of a long random name for every object: nothing here saves or loads them
  code = replaceBlock(code, 'function generateUUID() {', "let _nr = 0;\nfunction generateUUID() { return 'u' + ( ++ _nr ); }");
  return never(replaceBlock(code, '\traycast( raycaster, intersects ) {', '\traycast() {}', true))[0];
}

// (v68) What an object, a texture, a material or a light of three.js can say about itself, and what none of this game's ever does: videos, compressed,
// cube and 3D textures, skinned and batched meshes, lines and sprites, spot and area lights, the materials whose shaders are left out (vite.config.js),
// fog that grows by the square, headsets. Each question is answered with false right here, so that the minifier drops what would follow. The game
// itself may not use one of the classes: vite.config.js stops the build if it does.
export const NEVER = new Set(`isVideoTexture isVideoFrameTexture isCompressedTexture isCompressedArrayTexture isCompressedCubeTexture isExternalTexture isFramebufferTexture isCubeTexture
isCubeDepthTexture isData3DTexture isWebGL3DRenderTarget isWebGLCubeRenderTarget isXRRenderTarget isPresenting isBatchedMesh isSkinnedMesh isSprite isLine isLineSegments isLineLoop isLOD isLightProbe
isRectAreaLight isSpotLight isPointLightShadow isInterleavedBufferAttribute isGLBufferAttribute isMeshToonMaterial isMeshPhongMaterial isMeshLambertMaterial isMeshDistanceMaterial
isMeshMatcapMaterial isMeshNormalMaterial isMeshGouraudMaterial isLineBasicMaterial isLineDashedMaterial isPointsMaterial isSpriteMaterial isShadowMaterial isRawShaderMaterial isFogExp2 isArrayCamera`.split(/\s+/));
export function never(code) {
  const R = [], walk = (n, p, key) => {
    if (!n || typeof n.type !== 'string') return;
    if (n.type === 'MemberExpression' && !n.computed && NEVER.has(n.property.name) && !(p.type === 'AssignmentExpression' && key === 'left')) { R.push([n.start, n.end]); return; }
    for (const k in n) { const v = n[k]; if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') walk(c, n, k); } else if (v && typeof v.type === 'string') walk(v, n, k); }
  };
  walk(parse(code, { ecmaVersion: 'latest', sourceType: 'module' }));
  R.sort((a, b) => b[0] - a[0]); for (const [a, b] of R) code = code.slice(0, a) + 'false' + code.slice(b);
  return [code, R.length];
}
