// (v62) The very last step of the build: words that the program says many times are said once. A string that comes back often ('surface',
// 'sewer', 'button') and a long property or method name of the browser's or of three.js (addEventListener, setAttribute, fillStyle: those
// names.mjs can't shorten; from eight letters on) get a variable of two characters at the top, and are written as that variable: "surface" becomes $a, el.addEventListener
// becomes el[$b]. The program does exactly the same. Left as they are: names used in the inner loops of every frame (HOT), keys,
// the function that audio.js hands to its worker as text (it has to stand alone), and anything where it would not save a byte.
// (v80) The same for what the language itself brings along: Object.assign, Array.from, Float32Array ... get a variable, Math.random() and performance.now()
// a function that calls them when it is called (so a test can still put its own in their place). About 4 KB.
import { parse } from 'acorn';

const HOT = new Set(['length', 'value', 'values', 'position', 'elements', 'matrixWorld', 'matrixWorldInverse', 'modelViewMatrix', 'normalMatrix', 'instanceMatrix', 'quaternion', 'rotation', 'children', 'attributes', 'geometry', 'material', 'visible', 'version', 'needsUpdate', 'isMesh', 'copy', 'array', 'offset', 'stride', 'count', 'x', 'y', 'z', 'w', 'forEach', 'random', 'multiplyMatrices', 'applyMatrix4', 'intersectsSphere', 'matrixAutoUpdate', 'matrixWorldNeedsUpdate', 'matrixWorldAutoUpdate', 'boundingSphere', 'drawElementsInstanced', 'drawElements', 'uniformMatrix4fv', 'groupOrder', 'renderOrder', 'frustumCulled']);
const OWN = { Object: ['assign', 'values', 'keys', 'entries', 'fromEntries'], Array: ['from', 'isArray'] }, CALL = ['Math.random', 'performance.now'], TYPED = /^(Float32|Uint8|Uint16|Uint32|Int8|Int16|Int32)Array$/;
function walk(n, f, p = null, key = '') {
  if (!n || typeof n.type !== 'string') return;
  f(n, p, key);
  for (const k in n) {
    if (k === 'type' || k === 'start' || k === 'end') continue;
    const v = n[k];
    if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') walk(c, f, n, k); } else if (v && typeof v.type === 'string') walk(v, f, n, k);
  }
}
export function sayOnce(code) {
  const ast = parse(code, { ecmaVersion: 'latest', sourceType: 'module' }), use = new Map(), ids = new Set();
  const own = []; // the functions whose text goes into a Blob: found by their names there
  walk(ast, (n) => { if (n.type === 'NewExpression' && n.callee.name === 'Blob') walk(n, (q, p) => { if (q.type === 'Identifier' && p.type === 'TemplateLiteral') own.push(q.name); }); });
  const alone = []; walk(ast, (n) => { if ((n.type === 'FunctionDeclaration' && own.includes(n.id.name)) || (n.type === 'VariableDeclarator' && own.includes(n.id.name))) alone.push([n.start, n.end]); });
  if (!own.length || alone.length < own.length) throw new Error("say-once: the worker's function not found");
  const add = (s, start, end, member) => { if (alone.some(([a, b]) => start >= a && end <= b)) return; if (!use.has(s)) use.set(s, []); use.get(s).push([start, end, member]); };
  const say = new Map(), note = (what, n) => { if (alone.some(([a, b]) => n.start >= a && n.end <= b)) return; if (!say.has(what)) say.set(what, []); say.get(what).push([n.start, n.end]); };
  walk(ast, (n, p, key) => {
    if (n.type === 'Identifier') ids.add(n.name);
    if (n.type === 'CallExpression' && !n.arguments.length && !n.optional && CALL.includes(code.slice(n.callee.start, n.callee.end))) note(code.slice(n.start, n.end), n);
    if (n.type === 'MemberExpression' && !n.computed && !n.optional && n.object.type === 'Identifier' && (OWN[n.object.name] || []).includes(n.property.name)) note(code.slice(n.start, n.end), n);
    if (n.type === 'Identifier' && TYPED.test(n.name) && !(p.type === 'MemberExpression' && key === 'property' && !p.computed) && !(/Property/.test(p.type) && key === 'key')) note(n.name, n);
    if (n.type === 'Literal' && typeof n.value === 'string') {
      if (!p || (/Property|MethodDefinition/.test(p.type) && key === 'key') || /^(Import|Export)/.test(p.type) || (p.type === 'ExpressionStatement' && p.directive)) return;
      add(n.value, n.start, n.end, p.type === 'MemberExpression' && key === 'property' ? 2 : 0);
    } else if (n.type === 'MemberExpression' && !n.computed && n.property.type === 'Identifier' && n.object.type !== 'Super' && n.property.name.length > 7 && !HOT.has(n.property.name) && !(OWN[n.object.name] || []).includes(n.property.name)) {
      if (n.optional) return; // (a?.b stays as it is)
      add(n.property.name, code.lastIndexOf('.', n.property.start), n.property.end, 1); // (from the dot on)
    }
  });
  // two characters each, none that the program has anywhere
  const A = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ$_', B = A + '0123456789', free = [];
  for (const a of A) for (const b of B) if (!ids.has(a + b) && !/^(as|do|if|in|is|of)$/.test(a + b)) free.push(a + b);
  // the language's own first: they save the most, and there are only so many names of two characters
  const R = [], head = [], top = [];
  for (const [what, u] of say) { // (a call: a function that makes it, written with its two brackets)
    const fn = what.endsWith('()'), save = u.length * (what.length - (fn ? 4 : 2)) - what.length - (fn ? 8 : 4); if (save < 2) continue;
    const v = free.shift(); head.push(v + '=' + (fn ? '()=>' : '') + what); top.push([save, what]); for (const [a, b] of u) R.push([a, b, fn ? v + '()' : v]);
  }
  const L = [...use].map(([s, u]) => {
    const q = JSON.stringify(s); let save = -(2 + 1 + q.length + 1);
    for (const [a, b, m] of u) save += b - a - (m === 1 ? 4 : 2);
    return [save, s, u, q];
  }).filter((x) => x[0] > 1 && !/[^\x20-\x7e]/.test(x[1])).sort((a, b) => b[0] - a[0]).slice(0, free.length);
  L.forEach(([, , u, q], i) => { const v = free[i]; head.push(v + '=' + q); for (const [a, b, m] of u) R.push([a, b, m === 1 ? `[${v}]` : v]); });
  R.sort((x, y) => x[0] - y[0]);
  let out = '', at = 0;
  for (const [a, b, t] of R) {
    // (the word before a string may have needed no space: return"x", case"x", typeof"x")
    const c = code.slice(at, a); out += c; at = b; out += (t[0] !== '[' && /[\w$]$/.test(c) ? ' ' : '') + t + (t[0] !== '[' && /^[\w$]/.test(code.slice(b, b + 1)) ? ' ' : '');
  }
  out += code.slice(at);
  // the list stands first, after the licence comment
  const lic = /^\s*\/\*[\s\S]*?\*\/\s*/.exec(out), i = lic ? lic[0].length : 0;
  out = out.slice(0, i) + 'let ' + head.join(',') + ';' + out.slice(i);
  parse(out, { ecmaVersion: 'latest', sourceType: 'module' });
  return { code: out, n: L.length + top.length, saved: Buffer.byteLength(code) - Buffer.byteLength(out), top: [...top, ...L.slice(0, 30)].map((x) => [x[1], x[0]]) };
}
