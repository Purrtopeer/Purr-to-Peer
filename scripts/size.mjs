// Size + rule check for 1mbgame.com: uncompressed total, file count, extensions, and forbidden patterns.
import fs from 'fs';
import path from 'path';
const ALLOWED = new Set(['.html', '.htm', '.js', '.mjs', '.css', '.svg', '.json', '.glsl', '.txt', '.png', '.webp', '.woff2']);
const D = process.argv[2] || 'dist'; // dist-xmas for the Christmas edition
let total = 0; const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { const s = fs.statSync(p).size; total += s; files.push([path.relative(D, p), s]); } } })(D);
for (const [f, s] of files) console.log(`  ${f}  ${s.toLocaleString()} B`);
console.log(`${files.length} files | ${total.toLocaleString()} / 1,048,576 B (${(total / 1048576 * 100).toFixed(1)}%)`);
const bad = files.filter(([f]) => !ALLOWED.has(path.extname(f)));
if (bad.length) console.log('DISALLOWED EXTENSIONS:', bad.map((b) => b[0]));
const text = files.filter(([f]) => /\.(js|html|css)$/.test(f)).map(([f]) => fs.readFileSync(path.join(D, f), 'utf8')).join('\n');
const checks = { 'http(s) URL': /https?:\/\//g, 'fetch(': /\bfetch\(/g, XMLHttpRequest: /XMLHttpRequest/g, WebSocket: /WebSocket/g, localStorage: /localStorage/g, sessionStorage: /sessionStorage/g, indexedDB: /indexedDB/g, 'document.cookie': /document\.cookie/g };
let fail = total > 1048576 || bad.length > 0 || files.length > 64;
for (const [k, re] of Object.entries(checks)) { const n = (text.match(re) || []).length; console.log(`  ${k.padEnd(16)} ${n}`); if (n) fail = true; }
if (!files.some(([f]) => f === 'index.html')) { console.log('MISSING root index.html'); fail = true; }
console.log(fail ? 'RULE CHECK: FAIL' : 'RULE CHECK: PASS');
process.exit(fail ? 1 : 0);
