// (v60) The shader text and the story are full of the same words. Each word or piece of a line that is worth it is listed
// once, at the top of the bundle, and stands in the text as one letter from Latin Extended (two bytes); a line of code
// puts the words back when the game starts. The text is the same, letter for letter (checked here in every build): about
// 60 KB less in each edition. The list is made by Re-Pair (the most frequent pair of neighbours becomes a new letter, again
// and again), and a letter that saves nothing is put back.
import { parse } from 'acorn';

const FIRST = 0xc0, MAX = 496, SEP = '~'; // À to ʯ
const bytes = (c) => (c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4);

function repair(strs, merges) {
  const B = 2e6, seqs = strs.map((s) => Array.from(s, (c) => c.codePointAt(0))), body = [];
  for (let r = 0; r < merges; r++) {
    const cnt = new Map();
    for (const q of seqs) for (let i = 0; i + 1 < q.length; i++) { const k = q[i] * 4194304 + q[i + 1]; cnt.set(k, (cnt.get(k) || 0) + 1); if (q[i] === q[i + 1] && q[i + 1] === q[i + 2]) i++; }
    let bk = 0, bn = 3; for (const [k, n] of cnt) if (n > bn || (n === bn && k < bk)) { bn = n; bk = k; }
    if (!bk) break;
    const a = Math.floor(bk / 4194304), b = bk % 4194304, id = B + body.length; body.push([a, b]);
    for (const q of seqs) { let j = 0; for (let i = 0; i < q.length; i++) { if (q[i] === a && q[i + 1] === b) { q[j++] = id; i++; } else q[j++] = q[i]; } q.length = j; }
  }
  const cost = (q) => q.reduce((a, x) => a + (x >= B ? 2 : bytes(x)), 0);
  const drop = (i) => { const id = B + i, bd = body[i]; body[i] = null; const ex = (q) => (q.includes(id) ? q.flatMap((x) => (x === id ? bd : [x])) : q); for (let s = 0; s < seqs.length; s++) seqs[s] = ex(seqs[s]); for (let k = 0; k < body.length; k++) if (body[k]) body[k] = ex(body[k]); };
  for (;;) {
    const use = new Int32Array(body.length); for (const q of [...seqs, ...body]) if (q) for (const x of q) if (x >= B) use[x - B]++;
    const gain = body.map((q, i) => (q ? use[i] * (cost(q) - 2) - cost(q) - 1 : 1e9)), n = body.filter(Boolean).length;
    let w = 0; for (let i = 1; i < gain.length; i++) if (gain[i] < gain[w]) w = i;
    if (gain[w] > 0 && n <= MAX) break;
    drop(w);
  }
  const name = new Map(); body.forEach((q, i) => { if (q) name.set(B + i, FIRST + name.size); });
  const out = (q) => q.map((x) => String.fromCodePoint(name.get(x) ?? x)).join('');
  return { words: body.filter(Boolean).map(out), strs: seqs.map(out), size: seqs.reduce((a, q) => a + cost(q), 0) };
}

function walk(n, f, parent = null) {
  if (!n || typeof n.type !== 'string') return;
  f(n, parent);
  for (const k in n) { const v = n[k]; if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') walk(c, f, n); } else if (v && typeof v.type === 'string') walk(v, f, n); }
}
const tpl = (t) => t.replace(/[\\`]|\$\{/g, (m) => '\\' + m);

// code: the finished bundle (ES module). Returns { code, saved, n, words }.
export function packText(code, min = 40) {
  const ast = parse(code, { ecmaVersion: 'latest', sourceType: 'module' }), P = [], ids = new Set();
  const odd = new RegExp(`[\\u00c0-\\u02af${SEP}\\r\\u2028\\u2029]`);
  walk(ast, (n, p) => {
    if (n.type === 'Identifier') ids.add(n.name);
    if (n.type === 'Literal' && typeof n.value === 'string') {
      if (n.value.length < min || odd.test(n.value) || !p || (/Property|MethodDefinition/.test(p.type) && p.key === n && !p.computed) || /^(Import|Export|ExpressionStatement)/.test(p.type)) return;
      P.push({ s: n.start, e: n.end, t: n.value });
    } else if (n.type === 'TemplateLiteral' && p.type !== 'TaggedTemplateExpression') {
      for (const q of n.quasis) if (q.value.cooked.length >= min && !odd.test(q.value.cooked)) P.push({ s: q.start, e: q.end, t: q.value.cooked, q: n.quasis.length > 1, whole: n.quasis.length > 1 ? null : n });
    }
  });
  let u = '$'; while (ids.has(u) || ids.has(u + 'w')) u += '$';
  const R = repair(P.map((p) => p.t), 1500);
  // what the game itself does with them
  const W = R.words.slice(), un = (s) => s.replace(/[\u00c0-\u02af]/g, (c) => W[c.charCodeAt() - FIRST]);
  W.forEach((s, i) => { W[i] = un(s); });
  P.forEach((p, i) => { if (un(R.strs[i]) !== p.t) throw new Error('pack-text: a text does not come back the same: ' + p.t.slice(0, 80)); });
  const E = [];
  P.forEach((p, i) => {
    const t = '`' + tpl(R.strs[i]) + '`';
    if (p.q) E.push([p.s, p.e, '${' + u + '(' + t + ')}']);
    else { const [s, e] = p.whole ? [p.whole.start, p.whole.end] : [p.s, p.e]; E.push([s, e, `${u}(${t})`]); }
  });
  const before = Buffer.byteLength(code);
  E.sort((a, b) => b[0] - a[0]);
  for (const [s, e, t] of E) if (Buffer.byteLength(t) < Buffer.byteLength(code.slice(s, e))) code = code.slice(0, s) + t + code.slice(e);
  const head = `const ${u}w=\`${tpl(R.words.join(SEP))}\`.split("${SEP}"),${u}=s=>s.replace(/[À-ʯ]/g,c=>${u}w[c.charCodeAt()-${FIRST}]);${u}w.forEach((s,i)=>${u}w[i]=${u}(s));\n`;
  // (behind the licence comment, which stays first)
  const at = /^\s*\/\*[\s\S]*?\*\/\n?/.exec(code)?.[0].length || 0;
  code = code.slice(0, at) + '/* words of the shaders and the story, listed once and put back when the game starts */\n' + head + code.slice(at);
  parse(code, { ecmaVersion: 'latest', sourceType: 'module' });
  return { code, saved: before - Buffer.byteLength(code), n: P.length, words: R.words.length };
}
