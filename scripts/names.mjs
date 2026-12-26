// (v58) Short names for the game's own properties. The minifier shortens variables but leaves every property name as it is
// (copy, castShadow, hurtPurr): about 250 KB of the bundle. This gives those that only the bundle itself uses a name of
// two letters, the same one everywhere: about 85 KB less in each edition, and nothing the player sees changes.
// A name stays as it is when anything outside the bundle could look for it, or a string could:
//  - every name a browser knows (terser's list of them, domprops, and RESERVED below: options objects and the like);
//  - every word in any string or shader of the bundle (sentences apart, v61), and in index.html (its error script, its data- attributes): names
//    looked up by a string, uniforms, attributes, #defines, ids;
//  - every name that begins like one that the program puts together (joins);
//  - names that begin with a capital (constants, key codes) or end as WebGL's extensions do, and names of one or two letters.
// The tests run on the shortened files: SHORT_NAMES=file writes the table, and tools/pw_names.py puts the names in the
// tests' scripts through the same table.
import { parse } from 'acorn';
import { readFileSync, writeFileSync } from 'node:fs';

const RESERVED = new Set(`passive capture once signal alpha antialias depth stencil desynchronized powerPreference preserveDrawingBuffer premultipliedAlpha
failIfMajorPerformanceCaveat xrCompatible colorSpace willReadFrequently latencyHint sampleRate bubbles cancelable composed detail behavior block inline
configurable enumerable writable value get set
earL earR aUL aUR aFL aFR aHL aHR lTL lTR lSL lSR lFL lFR lOL lOR
__PURR__ __THREE__ pass fail info pics labels cols`.split(/\s+/)); // (the ear to feet names are put together from two strings, purr.js and rig.js; the last line: the tests' handle, and what they hand back)

// (v61) Names that a browser or a text has too, but that the bundle reads only on its own objects and three.js's (looked at one by one on 25 December: which
// objects they are read from, and that no string is one of them, so nothing looks them up): about 13 KB. The build stops if a string or a shader's
// uniform or attribute has one of these names after all (OWN: a kind of event, and two uniforms that are set by their name in a string).
const FREE = new Set(`visible normalize rotation attributes elements dispose texture update radius settings kind parameters mode version time count clone minFilter
root multiply speed list reset magFilter enabled camera quaternion channel side matrix equals buffers mapping toArray range force properties cache format copy houses
story rats bosses relays endless toast nests cleared incident deployed tilt receiveShadow relaysDirty relaysBuilt relaysLost relayMul relayDestroyed relayGone barBack barG barMat order
paused label zoom extensions signal hint surf band stencilWriteMask mark cast soft isPresenting col node say blink thickness leg isTexture flipY mask pressed chain place seed eye homes
shown told setPosition`.split(/\s+/)), OWN = new Set(['dispose', 'receiveShadow', 'radius']);
const parsed = (code, loose) => parse(code, { ecmaVersion: 'latest', sourceType: loose ? 'script' : 'module', allowReturnOutsideFunction: !!loose, allowAwaitOutsideFunction: !!loose });
// Every property name in the program with its places: f(name, start, end, shorthand)
export function names(ast, f, str) {
  const walk = (n) => {
    if (n.type === 'MemberExpression' && !n.computed && n.property.type === 'Identifier') f(n.property.name, n.property.start, n.property.end, false);
    else if ((n.type === 'Property' || n.type === 'MethodDefinition' || n.type === 'PropertyDefinition') && !n.computed && n.key.type === 'Identifier') f(n.key.name, n.key.start, n.key.end, !!n.shorthand);
    else if (str && n.type === 'Literal' && typeof n.value === 'string') str(n.value);
    else if (str && n.type === 'TemplateElement') str(n.value.cooked || '');
    for (const k in n) {
      if (k === 'type' || k === 'start' || k === 'end' || (n.shorthand && k === 'key')) continue; // (a shorthand's name once)
      const v = n[k];
      if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') walk(c); } else if (v && typeof v.type === 'string') walk(v);
    }
  };
  walk(ast);
}
const words = (s) => s.match(/[A-Za-z_$][\w$]*/g) || [];
// (v61) A sentence is not looked at: nothing looks up a property by a word of the story or of a message. A text counts as one if it has a capital, a full
// stop or the like and three spaces, and none of the signs of a shader, a style sheet or a page.
const prose = (s) => /[A-Z]/.test(s) && /[a-z][.!?…:](\s|$)/.test(s) && (s.match(/ /g) || []).length > 2 && !/[{}<>;=#]/.test(s.replace(/\{\w+\}|#\d/g, ''));
// The beginnings of names that the program puts together itself: the last word of a string right before a value (`dawn${n}`,
// 'ear' + side). A name with such a beginning of two letters or more stays; with one letter, if a number or a side follows.
const joins = (ast) => {
  const P = new Set(), tail = (s) => (/[\w$]+$/.exec(s) || [''])[0];
  const end = (n) => (n.type === 'Literal' && typeof n.value === 'string' ? n.value : n.type === 'BinaryExpression' && n.operator === '+' ? end(n.right) : '');
  const walk = (n) => {
    if (n.type === 'TemplateLiteral') n.quasis.slice(0, -1).forEach((q) => P.add(tail(q.value.cooked || '')));
    if (n.type === 'BinaryExpression' && n.operator === '+') P.add(tail(end(n.left)));
    for (const k in n) { const v = n[k]; if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') walk(c); } else if (v && typeof v.type === 'string') walk(v); }
  };
  walk(ast); P.delete('');
  const two = [...P].filter((p) => p.length > 1), one = new RegExp(`^[${[...P].filter((p) => p.length === 1).map((c) => (c === '$' ? '\\$' : c)).join('')}](\\d+|[LR])$`);
  return (n) => two.some((p) => n.startsWith(p)) || one.test(n);
};

// (v68) A name that begins with a value and ends with a text (a[k + 'T'] for heldT) can't be told from here: heldT would get a short name and a[k + 'T']
// would look for the long one. The build stops; write such names out.
const pieces = (ast) => {
  const str = (n) => (n.type === 'Literal' && typeof n.value === 'string') || n.type === 'TemplateLiteral' || (n.type === 'BinaryExpression' && (str(n.left) || str(n.right))), first = (n) => (n.type === 'BinaryExpression' ? first(n.left) : n);
  const look = (n) => { const f = n.type === 'TemplateLiteral' ? (n.quasis[0].value.cooked ? null : n) : n.type === 'BinaryExpression' && n.operator === '+' && str(n) && !str(first(n)) ? n : null; if (f) throw new Error('names: a name put together that begins with a value, near place ' + n.start); };
  const walk = (n) => { if ((n.type === 'MemberExpression' || n.type === 'Property') && n.computed) look(n.type === 'Property' ? n.key : n.property); for (const k in n) { const v = n[k]; if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') walk(c); } else if (v && typeof v.type === 'string') walk(v); } };
  walk(ast);
};

// The table: name -> short name. keep: more text whose words stay (index.html, the tests' own names).
export function plan(code, keep = []) {
  const dom = new Set(words(readFileSync(new URL('../node_modules/terser/tools/domprops.js', import.meta.url), 'utf8')));
  const stay = new Set(keep.flatMap(words)), count = new Map(), sh = new Map();
  const ast = parsed(code), joined = joins(ast); pieces(ast);
  names(ast, (n, a, b, s) => { count.set(n, (count.get(n) || 0) + 1); if (s) sh.set(n, (sh.get(n) || 0) + 1); }, (t) => {
    if (!prose(t)) words(t).forEach((w) => stay.add(w));
    for (const w of [t, ...[...t.matchAll(/\b(?:uniform|attribute|varying)\s+\w+\s+(\w+)/g)].map((m) => m[1])]) if (FREE.has(w) && !OWN.has(w)) throw new Error(`names: '${w}' is a string or a shader's name: take it out of FREE`);
  });
  const ok = (n) => FREE.has(n) || (n.length > 2 && !/^[A-Z]|(EXT|WEBGL|KHR|OVR|OES|ANGLE)$/.test(n) && !dom.has(n) && !stay.has(n) && !RESERVED.has(n) && !joined(n));
  if (process.env.NAMES_DUMP) writeFileSync(process.env.NAMES_DUMP, JSON.stringify([...count].map(([n, c]) => [n, c, c * (n.length - 2), dom.has(n), stay.has(n), joined(n), ok(n)]))), writeFileSync(process.env.NAMES_DUMP + '.js', code);
  // (worth it: what it saves; a shorthand { a } becomes { x: a })
  const cand = [...count].filter(([n, c]) => ok(n) && c * (n.length - 2) - (sh.get(n) || 0) * 3 > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const used = new Set([...count.keys(), ...stay, ...RESERVED]), A = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ$_', B = A + '0123456789', map = new Map();
  const pool = (function* () { for (const a of A) for (const b of B) yield a + b; for (const a of A) for (const b of B) for (const c of B) yield a + b + c; })();
  for (const [n] of cand) { let s; do s = pool.next().value; while (used.has(s) || dom.has(s)); if (s.length < n.length) map.set(n, s); }
  return map;
}
// (loose: a test's script, where a whole string that is a name of the game's ('zoomT' in a list to go through) is one too; not 'visible', a word of CSS)
export function apply(code, map, loose = false) {
  const R = [], ast = parsed(code, loose);
  names(ast, (n, a, b, s) => { const t = map.get(n); if (t) R.push([a, b, s ? `${t}:${n}` : t]); });
  if (loose) {
    const walk = (n) => { if (n.type === 'Literal' && typeof n.value === 'string' && map.has(n.value) && n.value !== 'visible') R.push([n.start, n.end, JSON.stringify(map.get(n.value))]); for (const k in n) { const v = n[k]; if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') walk(c); } else if (v && typeof v.type === 'string') walk(v); } };
    walk(ast);
  }
  R.sort((x, y) => x[0] - y[0]);
  let o = '', i = 0;
  for (const [a, b, t] of R) { o += code.slice(i, a) + t; i = b; }
  return o + code.slice(i);
}
