// (v52) What nothing ever calls, left out of the build. three.js's classes (vectors, matrices, geometries, materials, the
// renderer) carry hundreds of methods this game never uses, and a bundler can't drop them, because they sit inside
// classes and closures that are used. This reads the whole program and marks what is reachable, from the code outside
// any such definition: a definition is alive once its name is read somewhere alive (as .name, as a quoted "name", in a
// { name } pattern), and the names read inside it count only then. What stays unmarked can't be called by anyone, since
// nobody says its name, and goes:
// - class methods, getters and setters
// - this.name = function, this.name = someFunction in a constructor, and this.name = a plain value (nobody reads it)
// - name: someFunction in an object a closure returns (three.js's renderer parts); the minifier then drops the function
// (functions and classes count too: what they read counts once something alive names them; the minifier drops those)
// Names made up while the game runs (obj[x]) are the one way round this: the ones in the bundle index arrays, attributes,
// uniforms and settings, never methods
// (looked at one by one at v52: three.js's setValues and attribute tables, the uniform tables, the game's own caches).
import { parse } from 'acorn';
const KEEP = new Set(['constructor', 'toString', 'valueOf', 'then', 'handleEvent', 'next', 'return', 'throw']);
const FN = /^(Arrow)?FunctionExpression$/;
export function walk(n, f, parent = null) {
  if (!n || typeof n.type !== 'string') return;
  f(n, parent);
  for (const k in n) {
    if (k === 'type' || k === 'start' || k === 'end') continue;
    const v = n[k];
    if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') walk(c, f, n); }
    else if (v && typeof v.type === 'string') walk(v, f, n);
  }
}
export function prune(code, log) {
  const ast = parse(code, { ecmaVersion: 'latest', sourceType: 'module' });
  const defs = [], reads = [], pure = (v) => FN.test(v.type) || v.type === 'Identifier' || v.type === 'Literal' || (v.type === 'UnaryExpression' && v.argument.type === 'Literal');
  const own = new Set(); // functions and classes by name (any scope: the same name anywhere keeps them alive)
  const keys = new Set(); // keys written in object literals: a plain field of that name may be set through a settings object
  walk(ast, (n, p) => {
    if ((n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') && n.id) { own.add(n.id); defs.push({ name: '\0' + n.id.name, s: n.start, e: n.end, kind: 'id' }); }
    else if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && n.init && FN.test(n.init.type)) { own.add(n.id); defs.push({ name: '\0' + n.id.name, s: n.start, e: n.end, kind: 'id' }); }
    if (n.type === 'ClassBody') { for (const m of n.body) if (m.type === 'MethodDefinition' && !m.computed && m.key.type === 'Identifier' && m.kind !== 'constructor') defs.push({ name: m.key.name, s: m.start, e: m.end, kind: 'method' }); }
    else if (n.type === 'ExpressionStatement' && n.expression.type === 'AssignmentExpression' && n.expression.operator === '=' && n.expression.left.type === 'MemberExpression' && !n.expression.left.computed && n.expression.left.object.type === 'ThisExpression' && pure(n.expression.right)) {
      const v = n.expression.right; n.expression.left.def = true;
      defs.push({ name: n.expression.left.property.name, s: n.start, e: n.end, kind: FN.test(v.type) || v.type === 'Identifier' ? 'this' : 'field' });
    } else if (n.type === 'ReturnStatement' && n.argument && n.argument.type === 'ObjectExpression') {
      for (const q of n.argument.properties) if (q.type === 'Property' && !q.computed && q.key.type === 'Identifier' && (q.value.type === 'Identifier' || FN.test(q.value.type))) defs.push({ name: q.key.name, s: q.start, e: q.end, kind: 'prop', list: n.argument });
    }
  });
  walk(ast, (n, p) => {
    if (n.type === 'Identifier') { if (!own.has(n) && !(p.type === 'MemberExpression' && p.property === n && !p.computed) && !(/^(Property|MethodDefinition|PropertyDefinition)$/.test(p.type) && p.key === n && p.value !== n && !p.computed)) reads.push(['\0' + n.name, n.start]); }
    else if (n.type === 'MemberExpression' && !n.computed) { if (!n.def) reads.push([n.property.name, n.start]); }
    else if (n.type === 'Literal' && typeof n.value === 'string') reads.push([n.value, n.start]);
    else if (n.type === 'ObjectPattern') { for (const q of n.properties) if (q.key && !q.computed) reads.push([String(q.key.name ?? q.key.value), q.start]); }
    else if (n.type === 'ObjectExpression') { for (const q of n.properties) if (q.key && !q.computed) keys.add(String(q.key.name ?? q.key.value)); }
  });
  // each read's enclosing definitions (they nest), found by a sweep over the sorted starts
  defs.sort((a, b) => a.s - b.s || b.e - a.e); reads.sort((a, b) => a[1] - b[1]);
  const st = []; let j = 0;
  const inside = (at) => { while (j < defs.length && defs[j].s <= at) st.push(defs[j++]); for (let k = st.length - 1; k >= 0; k--) if (st[k].e <= at) st.splice(k, 1); return st.slice(); };
  const byName = new Map(), wait = new Map();
  for (const d of defs) { if (!byName.has(d.name)) byName.set(d.name, []); byName.get(d.name).push(d); }
  const R = reads.map(([name, at]) => ({ name, in: inside(at) }));
  for (const r of R) for (const d of r.in) { if (!wait.has(d)) wait.set(d, []); wait.get(d).push(r); }
  const live = new Set(), todo = [];
  const mark = (name) => { if (live.has(name)) return; live.add(name); for (const d of byName.get(name) || []) { d.live = true; todo.push(d); } };
  const look = (r) => { if (r.in.every((d) => d.live)) mark(r.name); };
  for (const d of defs) if (KEEP.has(d.name) || (d.kind === 'field' && keys.has(d.name))) { d.live = true; todo.push(d); }
  for (const r of R) look(r);
  while (todo.length) for (const r of wait.get(todo.pop()) || []) look(r);
  const gone = defs.filter((d) => !d.live && d.kind !== 'id').sort((a, b) => b.s - a.s);
  let n = 0;
  const cut = []; for (const g of [...gone].reverse()) if (!cut.length || g.s >= cut[cut.length - 1].e) cut.push(g); // the outermost ones
  for (const g of cut.reverse()) {
    let e = g.e;
    if (g.kind === 'prop') { while (/\s/.test(code[e])) e++; if (code[e] === ',') e++; else e = g.e; } // (a trailing comma before the } is fine)
    n += e - g.s; code = code.slice(0, g.s) + code.slice(e);
  }
  if (log) log(cut, n);
  return code;
}
