// usage: node scripts/comments.mjs <count | check | baseline | same-code [base-ref] | list <kind> [path...]>   (from game/)
//   count               comment lines per area, and how many tell history or name a hack with no issue
//   check               the ratchet (npm run check runs it): history and unticketed-hack comments may not grow past
//                       scripts/comment-baseline.json; lower numbers are fine (run `baseline` to lock them in)
//   baseline            rewrite scripts/comment-baseline.json from today's counts
//   same-code [base]    proves a comment pass changed only comments: every .ts/.mjs/.js file that differs from
//                       base (default HEAD) parses to the same syntax tree once comments and positions are dropped
//   list <kind> [path…] print each flagged comment (kind: history | hack) with file:line, under optional paths
// Generated files (*.gen.ts/js/mjs) are skipped: fix their comments at the source they're generated from.
// History = a date (not one inside a docs/*.md path) or "the user" in a comment (that belongs in a decision record; a `why:` pointer line is fine).
// Hack = `hack:`, kludge, workaround, TODO, FIXME or XXX in a comment with no #issue number on it.
// See docs/decisions/README.md and game/CLAUDE.md (comments) for the rules.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseSync } from 'rolldown/utils';

const GAME = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE = join(GAME, 'scripts/comment-baseline.json');
// Areas the ratchet tracks, each a folder under game/.
const AREAS = ['packages/sim/src', 'packages/net/src', 'packages/rules/src', 'packages/client/src', 'packages/content/src', 'scripts', 'tools'];
const EXT = /\.(ts|mts|mjs|js)$/;
const SKIP = new Set(['node_modules', 'dist', 'shots']);
const GENERATED = /\.gen\.(ts|js|mjs)$/;
// A date inside a docs path (a link to a dated exploration or record) is a pointer, not history.
const HISTORY = /(?<![\w/-])20\d\d-\d\d-\d\d(?![\w-]*\.md)|\bthe user\b|\buser's\b/i;
const HACK = /\bhack:|\b(kludge|workaround|todo|fixme|xxx)\b/i;
const SELF = fileURLToPath(import.meta.url);
const POINTER = /\bwhy: (design|code)\//;

const posix = (p) => p.replace(/\\/g, '/');
function files(dir) {
  const out = [];
  const walk = (d) => {
    if (!existsSync(d)) return;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (SKIP.has(e.name)) continue;
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (EXT.test(e.name) && !GENERATED.test(e.name) && !e.name.endsWith('.d.ts') && p !== SELF) out.push(p);
    }
  };
  walk(dir);
  return out;
}

// Shader source in template strings: its // and /* */ comments are comments too (counted, and ignored by same-code).
const GLSL_HINT = /\bgl_\w+|\buniform\s|\bvarying\s|\bvoid main\b|\bvec[234]\b/;
const GLSL_COMMENT = /\/\/[^\n]*|\/\*[\s\S]*?\*\//g;
function templates(node, out = []) {
  if (Array.isArray(node)) { for (const n of node) templates(n, out); return out; }
  if (!node || typeof node !== 'object') return out;
  if (node.type === 'TemplateLiteral' && GLSL_HINT.test(node.quasis.map((q) => q.value.raw).join(''))) out.push(...node.quasis);
  for (const k in node) if (k !== 'quasis' || node.type !== 'TemplateLiteral') templates(node[k], out);
  return out;
}

function commentsOf(file, src) {
  const r = parseSync(file, src);
  const at = (start, text) => ({ text, line: src.slice(0, start).split('\n').length, lines: text.split('\n').length });
  const out = r.comments.map((c) => at(c.start, src.slice(c.start, c.end)));
  for (const q of templates(r.program)) {
    const raw = src.slice(q.start, q.end);
    for (const m of raw.matchAll(GLSL_COMMENT)) out.push(at(q.start + m.index, m[0]));
  }
  return out;
}

// One comment's flags, judged line by line (a long docblock with one dated line counts that line).
function flag(c) {
  let history = 0, hack = 0;
  const flagged = [];
  c.text.split('\n').forEach((l, i) => {
    if (POINTER.test(l)) return;
    if (HISTORY.test(l)) { history++; flagged.push({ kind: 'history', line: c.line + i, text: l.trim() }); }
    if (HACK.test(l) && !/#\d+/.test(c.text)) { hack++; flagged.push({ kind: 'hack', line: c.line + i, text: l.trim() }); }
  });
  return { history, hack, flagged };
}

function count() {
  const res = {};
  for (const area of AREAS) {
    const a = { lines: 0, history: 0, hack: 0 };
    for (const f of files(join(GAME, area))) {
      let src;
      try { src = readFileSync(f, 'utf8'); } catch { continue; }
      let cs;
      try { cs = commentsOf(f, src); } catch (e) { console.warn(`comments: can't parse ${posix(relative(GAME, f))} (${e.message}); its comments aren't counted`); continue; }
      for (const c of cs) { a.lines += c.lines; const fl = flag(c); a.history += fl.history; a.hack += fl.hack; }
    }
    res[area] = a;
  }
  return res;
}

function table(res) {
  const rows = Object.entries(res).map(([k, v]) => `${k.padEnd(22)} ${String(v.lines).padStart(6)} ${String(v.history).padStart(8)} ${String(v.hack).padStart(6)}`);
  const t = Object.values(res).reduce((s, v) => ({ lines: s.lines + v.lines, history: s.history + v.history, hack: s.hack + v.hack }), { lines: 0, history: 0, hack: 0 });
  return [`${'area'.padEnd(22)} ${'lines'.padStart(6)} ${'history'.padStart(8)} ${'hack'.padStart(6)}`, ...rows,
    `${'total'.padEnd(22)} ${String(t.lines).padStart(6)} ${String(t.history).padStart(8)} ${String(t.hack).padStart(6)}`].join('\n');
}

function git(args) { return execFileSync('git', args, { cwd: GAME, encoding: 'utf8' }); }

// The syntax tree without positions; in shader template strings, without GLSL comments and with whitespace collapsed.
function norm(file, src) {
  const program = parseSync(file, src).program;
  const strip = (s) => (s == null ? s : s.replace(GLSL_COMMENT, ' ').replace(/\s+/g, ' ').trim());
  for (const q of templates(program)) q.value = { raw: strip(q.value.raw), cooked: strip(q.value.cooked) };
  return JSON.stringify(program, (k, v) => (k === 'start' || k === 'end' ? undefined : v));
}

function sameCode(base) {
  const top = git(['rev-parse', '--show-toplevel']).trim();
  const changed = git(['diff', '--name-status', base, '--', '.']).trim().split('\n').filter(Boolean);
  let bad = 0, n = 0;
  for (const row of changed) {
    const [st, ...rest] = row.split('\t');
    const path = rest[rest.length - 1];
    if (!EXT.test(path)) continue;
    n++;
    if (st[0] !== 'M') { console.log(`NOT A COMMENT EDIT (${st}): ${path}`); bad++; continue; }
    const before = git(['show', `${base}:${path}`]);
    const after = readFileSync(join(top, path), 'utf8');
    let same;
    try { same = norm(path, before) === norm(path, after); } catch (e) { console.log(`PARSE ERROR: ${path}: ${e.message}`); bad++; continue; }
    if (!same) { console.log(`CODE CHANGED: ${path}`); bad++; }
  }
  console.log(`${n} code files differ from ${base} only in comments${bad ? `, except ${bad}` : ''}`);
  return bad;
}

const [cmd, a1, a2] = process.argv.slice(2);
if (cmd === 'count') console.log(table(count()));
else if (cmd === 'baseline') { const r = count(); writeFileSync(BASELINE, JSON.stringify(r, null, 2) + '\n'); console.log(table(r)); }
else if (cmd === 'check') {
  const base = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : {};
  const now = count();
  let bad = 0;
  for (const [area, v] of Object.entries(now)) {
    const b = base[area] ?? { history: 0, hack: 0 };
    for (const k of ['history', 'hack']) if (v[k] > b[k]) {
      console.log(`${area}: ${v[k]} ${k} comment lines, baseline ${b[k]}. Move history to a decision record (docs/decisions/) and leave a why: pointer; give a hack its #issue. See: node scripts/comments.mjs list ${k} ${area}`);
      bad++;
    }
  }
  const lower = Object.entries(now).some(([area, v]) => base[area] && (v.history < base[area].history || v.hack < base[area].hack));
  console.log(bad ? 'comments: ratchet failed' : `comments: ok${lower ? ' (below the baseline: run `node scripts/comments.mjs baseline` to lock it in)' : ''}`);
  process.exit(bad ? 1 : 0);
} else if (cmd === 'same-code') process.exit(sameCode(a1 || 'HEAD') ? 1 : 0);
else if (cmd === 'list') {
  const kind = a1, under = process.argv.slice(4).map(posix);
  for (const area of AREAS) for (const f of files(join(GAME, area))) {
    const rel = posix(relative(GAME, f));
    if (under.length && !under.some((u) => rel.startsWith(u))) continue;
    let cs;
    try { cs = commentsOf(f, readFileSync(f, 'utf8')); } catch { continue; }
    for (const c of cs) for (const x of flag(c).flagged) if (x.kind === kind) console.log(`${rel}:${x.line}: ${x.text.slice(0, 160)}`);
  }
} else { console.log('usage: node scripts/comments.mjs <count | check | baseline | same-code [base-ref] | list <kind> [path...]>'); process.exit(1); }
