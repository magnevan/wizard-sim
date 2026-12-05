// usage: node scripts/move-decls.mjs (npm run move-decls --) <from.ts> <to.ts> <name,name,...> [--dry]
// Moves top-level declarations (with the comments above them) from one TypeScript module to another, unchanged, and
// keeps every import right: the moved code gets the imports it uses (paths rewritten for its new folder), every module
// that imported a moved name from <from> imports it from <to> instead, <from> imports what it still uses, and imports
// left unused are dropped. <to> is created if it doesn't exist. The moved declarations keep their order and go to the
// end of <to>. A non-exported helper of <from> that the moved code uses must be named too (the script stops and says
// which), so a move never makes the two modules import each other by accident. --dry prints what it would change.
// Imports are rewritten in packages/*/src and packages/*/test; run the typecheck after.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const args = process.argv.slice(2), dry = args.includes('--dry');
const [fromArg, toArg, namesArg] = args.filter((a) => !a.startsWith('--'));
if (!fromArg || !toArg || !namesArg) { console.log('usage: node scripts/move-decls.mjs <from.ts> <to.ts> <name,name,...> [--dry]'); process.exit(1); }
const FROM = resolve(fromArg), TO = resolve(toArg), NAMES = new Set(namesArg.split(',').map((s) => s.trim()).filter(Boolean));
const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '..');

/**
 * The top-level statements of a module: [start, end) offsets of each, `start` taking in the comments and blank lines
 * before it. Tracks strings, template literals (with ${} nesting), comments, regex literals and bracket depth, so GLSL
 * at column 0 inside a template doesn't end anything.
 */
function statements(src) {
  const out = [];
  let i = 0, depth = 0, stmtStart = 0, sawCode = false, prevSig = '';
  const tmpl = [];   // the bracket depth at each open ${ inside a template
  const push = (end) => { if (sawCode) out.push([stmtStart, end]); stmtStart = end; sawCode = false; };
  const regexOk = () => prevSig === '' || '(,=:[!&|?{};+-*%<>~^'.includes(prevSig) || /\b(return|typeof|case|in|of)$/.test(src.slice(Math.max(0, i - 7), i).trimEnd());
  const skipTemplate = () => {   // from just after a ` (or a closing } of ${) to the closing ` or an opening ${
    while (i < src.length) {
      const c = src[i];
      if (c === '\\') { i += 2; continue; }
      if (c === '`') { i++; return; }
      if (c === '$' && src[i + 1] === '{') { i += 2; tmpl.push(depth); depth++; return; }
      i++;
    }
  };
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (c === '/' && n === '/') { const e = src.indexOf('\n', i); i = e < 0 ? src.length : e; continue; }
    if (c === '/' && n === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; continue; }
    if (/\s/.test(c)) {
      i++;
      // a statement without a closing ; ends at a line break at depth 0 once its brackets closed (interfaces, functions)
      continue;
    }
    sawCode = true;
    if (c === '"' || c === "'") { i++; while (i < src.length && src[i] !== c) { if (src[i] === '\\') i++; i++; } i++; prevSig = 'x'; continue; }
    if (c === '`') { i++; skipTemplate(); prevSig = 'x'; continue; }
    if (c === '/' && regexOk()) {
      i++; let cls = false;
      while (i < src.length && (src[i] !== '/' || cls)) { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; i++; }
      i++; while (/[a-z]/i.test(src[i] ?? '')) i++; prevSig = 'x'; continue;
    }
    if ('{[('.includes(c)) { depth++; i++; prevSig = c; continue; }
    if ('}])'.includes(c)) {
      depth--; i++;
      if (c === '}' && tmpl.length && depth === tmpl[tmpl.length - 1]) { tmpl.pop(); skipTemplate(); prevSig = 'x'; continue; }
      prevSig = c;
      if (depth === 0 && c === '}') {
        // `}` closing a block at the top: the statement ends here unless more of it follows on the same line
        const rest = src.slice(i, src.indexOf('\n', i) < 0 ? src.length : src.indexOf('\n', i)).trim();
        if (rest === '' || rest.startsWith('//')) { const e = src.indexOf('\n', i); push(e < 0 ? src.length : e + 1); i = e < 0 ? src.length : e + 1; prevSig = ''; }
      }
      continue;
    }
    if (c === ';' && depth === 0) { i++; const e = src.indexOf('\n', i); const rest = src.slice(i, e < 0 ? src.length : e).trim(); const end = rest === '' || rest.startsWith('//') ? (e < 0 ? src.length : e + 1) : i; push(end); i = end; prevSig = ''; continue; }
    prevSig = /[\w$]/.test(c) ? 'x' : c; i++;
  }
  if (sawCode) out.push([stmtStart, src.length]);
  return out;
}

/** The names a statement declares at the top (export or not). */
function declared(text) {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const flat = code.replace(/`(?:\\[\s\S]|[^`\\])*`/g, '``').replace(/'(?:\\.|[^'\\])*'/g, "''").replace(/"(?:\\.|[^"\\])*"/g, '""');
  const m = flat.match(/^\s*(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?(const|let|var|function\*?|async\s+function|class|interface|type|enum)\s+([\s\S]*)/);
  if (!m) return [];
  if (/^(const|let|var)$/.test(m[1])) {
    // const a = ..., b = ... (only the names at bracket depth 0 before each =)
    const names = []; let d = 0, expect = true, word = '', prev = '';
    for (const ch of m[2]) {
      if ('{[(<'.includes(ch)) d++; else if ('}])'.includes(ch) || (ch === '>' && prev !== '=')) d--;
      prev = ch;
      if (d === 0 && expect && /[\w$]/.test(ch)) word += ch;
      else if (word) { names.push(word); word = ''; expect = false; }
      if (d === 0 && ch === ',') expect = true;
      if (d === 0 && ch === ';') break;
    }
    return names;
  }
  return [m[2].match(/^[\w$]+/)[0]];
}

const words = (text) => new Set(text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/.*$/gm, ' ').match(/[A-Za-z_$][\w$]*/g) ?? []);

/** Import declarations: { start, end, names: [{ name, as, type }], from, typeOnly, ns, def }. */
function imports(src) {
  const out = [], re = /^import\s+(type\s+)?([\s\S]*?)\s+from\s+(['"])([^'"]+)\3;?[ \t]*\n?/gm;
  let m;
  while ((m = re.exec(src))) {
    const clause = m[2].trim(), rec = { start: m.index, end: m.index + m[0].length, from: m[4], typeOnly: !!m[1], names: [], ns: null, def: null, quote: m[3] };
    const brace = clause.match(/\{([\s\S]*)\}/);
    const head = clause.replace(/\{[\s\S]*\}/, '').replace(/,\s*$/, '').trim();
    if (head.startsWith('* as')) rec.ns = head.slice(4).trim(); else if (head) rec.def = head.replace(/,$/, '').trim();
    if (brace) for (const part of brace[1].split(',').map((s) => s.trim()).filter(Boolean)) {
      const t = part.match(/^(type\s+)?([\w$]+)(?:\s+as\s+([\w$]+))?$/);
      if (t) rec.names.push({ name: t[2], as: t[3] ?? t[2], type: !!t[1] });
    }
    out.push(rec);
  }
  return out;
}

const importText = (rec) => {
  const parts = [];
  if (rec.def) parts.push(rec.def);
  if (rec.ns) parts.push(`* as ${rec.ns}`);
  if (rec.names.length) parts.push(`{ ${rec.names.map((n) => `${n.type ? 'type ' : ''}${n.name}${n.as !== n.name ? ` as ${n.as}` : ''}`).join(', ')} }`);
  return `import ${rec.typeOnly ? 'type ' : ''}${parts.join(', ')} from ${rec.quote}${rec.from}${rec.quote};\n`;
};

const resolveSpec = (file, spec) => {
  if (!spec.startsWith('.')) return null;
  const base = resolve(dirname(file), spec);
  for (const c of [base, `${base}.ts`, `${base}/index.ts`]) if (existsSync(c) && statSync(c).isFile()) return c;
  return `${base}.ts` === TO ? TO : null; // <to> may not be written yet

};
const specFor = (file, target) => { let r = relative(dirname(file), target).replace(/\\/g, '/').replace(/\.ts$/, ''); if (!r.startsWith('.')) r = `./${r}`; return r; };

/** Rewrites `src`'s imports: drops names it no longer uses, adds `adds` ({ name, type, target }) as imports. */
function fixImports(file, src, adds) {
  const used = words(src.replace(/^import\s[\s\S]*?from\s+['"][^'"]+['"];?/gm, ''));
  let recs = imports(src);
  // drop unused names (and whole imports left empty, but keep side-effect-free ones only if they still import something)
  let text = src;
  for (const r of [...recs].reverse()) {
    const before = r.names.length + (r.def ? 1 : 0) + (r.ns ? 1 : 0);
    r.names = r.names.filter((n) => used.has(n.as));
    if (r.def && !used.has(r.def)) r.def = null;
    if (r.ns && !used.has(r.ns)) r.ns = null;
    const after = r.names.length + (r.def ? 1 : 0) + (r.ns ? 1 : 0);
    if (after === before) continue;
    text = text.slice(0, r.start) + (after ? importText(r) : '') + text.slice(r.end);
  }
  for (const a of adds) {
    if (!used.has(a.name)) continue;
    recs = imports(text);
    if (recs.some((r) => r.names.some((n) => n.as === a.name) || r.def === a.name)) continue;
    const spec = specFor(file, a.target), same = recs.find((r) => resolveSpec(file, r.from) === a.target && !r.ns);
    if (same) {
      same.names.push({ name: a.name, as: a.name, type: a.type && !same.typeOnly });
      if (same.typeOnly && !a.type) { same.typeOnly = false; for (const n of same.names) if (n.name !== a.name) n.type = true; }
      text = text.slice(0, same.start) + importText(same) + text.slice(same.end);
    } else {
      const last = recs[recs.length - 1], at = last ? last.end : 0;
      text = text.slice(0, at) + importText({ from: spec, quote: "'", typeOnly: false, names: [{ name: a.name, as: a.name, type: a.type }] }) + text.slice(at);
    }
  }
  return text;
}

function filesUnder(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...filesUnder(p)); else if (/\.(ts|tsx)$/.test(e.name) && !e.name.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

// ---- the move ------------------------------------------------------------------------------------------------------
const fromSrc = readFileSync(FROM, 'utf8');
const stmts = statements(fromSrc).map(([s, e]) => ({ s, e, text: fromSrc.slice(s, e), names: declared(fromSrc.slice(s, e).replace(/^[\s\S]*?(?=^(?:export\s|const\s|let\s|function\s|class\s|interface\s|type\s|enum\s|abstract\s|async\s|declare\s))/m, '')) }));
const moving = stmts.filter((st) => st.names.some((n) => NAMES.has(n)));
const found = new Set(moving.flatMap((st) => st.names));
const missing = [...NAMES].filter((n) => !found.has(n));
if (missing.length) { console.error(`move-decls: not a top-level declaration of ${relative(ROOT, FROM)}: ${missing.join(', ')}`); process.exit(1); }
const partial = moving.filter((st) => st.names.some((n) => !NAMES.has(n)));
if (partial.length) { console.error(`move-decls: these names are declared together with moved ones; name them too: ${[...new Set(partial.flatMap((s) => s.names.filter((n) => !NAMES.has(n))))].join(', ')}`); process.exit(1); }
// what stays in <from> and still uses a moved local gets it exported from <to>
let remaining = '';
{ let at = 0; for (const st of moving) { remaining += fromSrc.slice(at, st.s); at = st.e; } remaining += fromSrc.slice(at); }
const usedByRest = words(remaining.replace(/^import\s[\s\S]*?from\s+['"][^'"]+['"];?/gm, ''));
const exportIfUsed = (st) => (!/^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/.*\n\s*)*export\s/.test(st.text) && st.names.some((n) => usedByRest.has(n))
  ? st.text.replace(/^(\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/.*\n\s*)*)(?=const|let|function|class|interface|type|enum|abstract|async)/, '$1export ')
  : st.text);
const movedText = moving.map((st) => exportIfUsed(st).replace(/^\n+/, '')).join('\n').replace(/\n*$/, '\n');
const isType = (st) => /^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/.*\n\s*)*(?:export\s+)?(?:interface|type)\s/.test(st.text);
const movedNames = moving.flatMap((st) => st.names.map((name) => ({ name, type: isType(st) })));
const exported = (st) => /^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/.*\n\s*)*export\s/.test(st.text);

// what the moved code uses from what stays: locals (an error unless exported) and imports (copied over)
const usedByMoved = words(movedText);
const staying = stmts.filter((st) => !moving.includes(st));
const localsNeeded = staying.flatMap((st) => st.names.filter((n) => usedByMoved.has(n)).map((n) => ({ n, exp: exported(st), type: isType(st) })));
const hidden = localsNeeded.filter((l) => !l.exp && !/^import\s/.test(l.n));
if (hidden.length) { console.error(`move-decls: the moved code uses helpers of ${relative(ROOT, FROM)} that aren't exported; move them too (or export them): ${hidden.map((h) => h.n).join(', ')}`); process.exit(1); }

const changes = new Map();
// <to>: the moved code at the end, with <from>'s imports it uses and <from>'s exports it still needs
let toSrc = existsSync(TO) ? readFileSync(TO, 'utf8') : '';
// <to>'s own imports of the moved names from <from> go (the names are its own now)
for (const r of imports(toSrc).reverse()) {
  if (resolveSpec(TO, r.from) !== FROM) continue;
  const n0 = r.names.length;
  r.names = r.names.filter((n) => !NAMES.has(n.name));
  if (r.names.length === n0) continue;
  toSrc = toSrc.slice(0, r.start) + (r.names.length || r.def || r.ns ? importText(r) : '') + toSrc.slice(r.end);
}
toSrc = toSrc.replace(/\n*$/, toSrc ? '\n\n' : '') + movedText;
const adds = [];
for (const r of imports(fromSrc)) {
  const target = resolveSpec(FROM, r.from);
  if (r.ns && usedByMoved.has(r.ns)) {
    const spec = target ? specFor(TO, target) : r.from;
    if (!imports(toSrc).some((x) => x.ns === r.ns)) { const head = imports(toSrc); const at = head.length ? head[head.length - 1].end : 0; toSrc = toSrc.slice(0, at) + importText({ ...r, from: spec, names: [], def: null }) + toSrc.slice(at); }
  }
  for (const n of r.names) if (usedByMoved.has(n.as)) {
    if (target === TO) continue;
    if (target) adds.push({ name: n.name, type: n.type || r.typeOnly, target });
    else {
      // a package import: merge into <to>'s import of that package, or add one
      const recs = imports(toSrc), same = recs.find((x) => x.from === r.from && !x.ns);
      if (same) { if (!same.names.some((x) => x.as === n.as)) { same.names.push({ ...n, type: n.type || (r.typeOnly && !same.typeOnly) }); toSrc = toSrc.slice(0, same.start) + importText(same) + toSrc.slice(same.end); } }
      else { const at = recs.length ? recs[recs.length - 1].end : 0; toSrc = toSrc.slice(0, at) + importText({ from: r.from, quote: r.quote, typeOnly: r.typeOnly, names: [n] }) + toSrc.slice(at); }
    }
  }
}
for (const l of localsNeeded) adds.push({ name: l.n, type: l.type, target: FROM });
// imports must sit at the top: if <to> was new, its first lines are the moved code's own comments; move imports up
toSrc = fixImports(TO, toSrc, adds);
changes.set(TO, toSrc);

// <from>: without the moved code, importing what it still uses of it
changes.set(FROM, fixImports(FROM, remaining, movedNames.map((m) => ({ ...m, target: TO }))));

// every other module importing a moved name from <from>
const roots = readdirSync(join(ROOT, 'packages')).flatMap((p) => ['src', 'test'].map((d) => join(ROOT, 'packages', p, d))).filter(existsSync);
for (const file of roots.flatMap(filesUnder)) {
  if (file === FROM || file === TO) continue;
  const src = readFileSync(file, 'utf8');
  const recs = imports(src).filter((r) => resolveSpec(file, r.from) === FROM && r.names.some((n) => movedNames.some((m) => m.name === n.name)));
  if (!recs.length) continue;
  let text = src;
  const moved = [];
  for (const r of [...recs].reverse()) {
    const keep = r.names.filter((n) => !movedNames.some((m) => m.name === n.name));
    moved.push(...r.names.filter((n) => !keep.includes(n)).map((n) => ({ name: n.name, type: n.type || r.typeOnly, as: n.as })));
    r.names = keep;
    const left = r.names.length + (r.def ? 1 : 0) + (r.ns ? 1 : 0);
    text = text.slice(0, r.start) + (left ? importText(r) : '') + text.slice(r.end);
  }
  if (moved.some((m) => m.as !== m.name)) { console.error(`move-decls: ${relative(ROOT, file)} renames a moved import; fix it by hand`); process.exit(1); }
  changes.set(file, fixImports(file, text, moved.map((m) => ({ name: m.name, type: m.type, target: TO }))));
}

for (const [file, text] of changes) {
  console.log(`${dry ? 'would write' : 'wrote'} ${relative(ROOT, file)}`);
  if (!dry) writeFileSync(file, text);
}
console.log(`moved ${movedNames.map((m) => m.name).join(', ')} -> ${relative(ROOT, TO)}`);
