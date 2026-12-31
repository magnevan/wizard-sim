/**
 * Puts filmed fights on one page: node tools/fights/board.mjs <groups.json> <out.html>. A group: { id, tab, title, lead, fights: [{ name, note, film: <path> }] },
 * paths from the groups file. With `moments: true` a group shows its fights as they were lived: a frame for each change of danger, only what the screen showed.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
const [groups, out] = process.argv.slice(2).map((p) => resolve(p)), read = (p) => JSON.parse(readFileSync(p, 'utf8')), all = read(groups);
let measure;
if (all.some((g) => g.moments)) {
  process.chdir(join(dirname(fileURLToPath(import.meta.url)), '../..')); mkdirSync('shots/tmp', { recursive: true });
  const file = `shots/tmp/board-${process.pid}.mjs`, b = await rolldown({ input: 'tools/fights/measure.ts', platform: 'node', logLevel: 'silent' }); await b.write({ file, format: 'esm', codeSplitting: false });
  try { ({ measure } = await import(pathToFileURL(resolve(file)).href)); } finally { rmSync(file); }
}
const SAYS = { close: 'somebody close', shots: 'under fire', heavy: 'a heavy blow', held: 'held fast', 'no way out': 'no way out' };
/** s a frame lasts at the least and at the most. */
const LEAST = 2, MOST = 8;
/** The fight alone, from when the enemies noticed the wizard, at 0 s. */
function fromBegin(f) {
  const by = Math.max(0, (f.began ?? 0) - 0.1), t = (list, ...times) => list.filter((q) => q[times.at(-1) ?? 0] >= by).map((q) => q.map((v, k) => ((times.length ? times : [0]).includes(k) ? Math.max(0, v - by) : v)));
  return { ...f, secs: f.secs - by, you: { ...f.you, at: t(f.you.at) }, casts: t(f.casts), kept: t(f.kept), hurt: t(f.hurt), blows: t(f.blows), dealt: t(f.dealt), healed: t(f.healed), shots: t(f.shots, 0, 1), held: t(f.held ?? [], 0, 1), falls: f.falls.filter((q) => q >= by).map((q) => q - by),
    marks: f.marks.filter((m) => m.b >= by).map((m) => ({ ...m, a: Math.max(0, m.a - by), b: m.b - by, ...(m.kind === 'beam' ? { at: t(m.at) } : {}) })), on: f.on.filter((m) => m.b >= by).map((m) => ({ ...m, a: Math.max(0, m.a - by), b: m.b - by })),
    units: f.units.filter((u) => !u.died || u.died[0] >= by).map((u) => ({ ...u, at: t(u.at), ...(u.died ? { died: [u.died[0] - by, u.died[1], u.died[2]] } : {}) })).filter((u) => u.at.length) };
}
/** When something changed for the wizard, and what: other dangers, a heavy loss, several down at once, more enemies. */
function moments(f) {
  const { spells } = measure(f), max = f.you.max, at = [[0, 'It begins', 9]];
  for (const [t, d] of spells) if (t > 0.5) at.push([t, d.length ? '' : 'Nothing threatens', 1]);
  const lost = (t) => f.hurt.reduce((a, q) => a + (q[0] >= t && q[0] < t + 1.5 ? q[2] : 0), 0), down = f.units.flatMap((u) => (u.died ? [u.died[0]] : [])).sort((a, b) => a - b);
  let last = -9; for (const [t] of f.hurt) if (t - last > 3 && lost(t) >= max * 0.15) { at.push([Math.max(0, t - 0.3), `${Math.round(lost(t) / max * 100)} % of its health lost in a moment`, 3]); last = t; }
  last = -9; for (const t of down) { const n = down.filter((q) => q >= t && q < t + 1.5).length; if (t - last > 2 && n >= 3) { at.push([Math.max(0, t - 0.3), `${n} down at once`, 3]); last = t; } }
  const came = [...new Set(f.units.map((u) => u.at[0][0]).filter((t) => t > 3))]; for (const t of came) at.push([t, 'More of them come', 4]);
  at.sort((a, b) => a[0] - b[0] || b[2] - a[2]);
  // those close together share a frame, which the weightiest names
  const cuts = []; for (const q of at) { const p = cuts.at(-1); if (p && q[0] - p.t < LEAST) { if (q[1] && !p.why.includes(q[1])) p.why = [p.why, q[1]].filter(Boolean).join('; '); } else cuts.push({ t: q[0], why: q[1] }); }
  if (cuts.length > 1 && f.secs - cuts.at(-1).t < 1) { const { why } = cuts.pop(), p = cuts.at(-1); if (why && !p.why.includes(why)) p.why = [p.why, why].filter(Boolean).join('; '); }
  const whole = cuts.flatMap((c, k) => { const end = cuts[k + 1]?.t ?? f.secs, n = Math.max(1, Math.ceil((end - c.t) / MOST)); return Array.from({ length: n }, (_, i) => ({ t: c.t + (end - c.t) * i / n, why: i ? '' : c.why })); });
  return whole.map((c, k) => {
    const end = whole[k + 1]?.t ?? f.secs, on = new Set(spells.flatMap(([t, d], i) => (t < end - 0.3 && (spells[i + 1]?.[0] ?? f.secs) > c.t + 0.3 ? d : [])));
    const dangers = [...on].map((d) => SAYS[d]).join(', '), why = c.why.split('; ').filter((q) => q && !(dangers && q === 'Nothing threatens')).join('; ');
    const calm = f.hurt.some((q) => q[0] >= c.t && q[0] < end) || [...f.shots, ...f.blows].filter((q) => q[0] >= c.t && q[0] < end).length > 1 ? 'Little threatens' : 'Nothing threatens';
    return { t: c.t, why: [why.replace('Nothing threatens', calm) || (dangers ? '' : calm), dangers].filter(Boolean).join(': ') };
  });
}
/** What the player had before it began: time and spells, which enemies were on the screen (its half-width and reach up and down, u, as frames show), who came later. `before` in the groups file adds what a film can't say. */
function knew(film, before) {
  const t0 = film.began ?? 0, you = film.you.at.findLast((p) => p[0] <= t0 + 0.05) ?? film.you.at[0], first = film.units.filter((u) => u.at[0][0] <= t0 + 0.2 && !(u.died && u.died[0] < t0)), late = film.units.filter((u) => u.at[0][0] > t0 + 0.2);
  const seen = first.filter((u) => { const p = u.at.findLast((e) => e[0] <= t0 + 0.05) ?? u.at[0]; return Math.abs(p[1] - you[1]) <= 19.2 && p[2] - you[2] >= -18.4 && p[2] - you[2] <= 10; }).length;
  const spells = film.casts.filter((c) => c[0] < t0 - 0.1 && c[0] > t0 - 30).map((c) => c[1]), at = [...new Set(late.map((u) => Math.round(u.at[0][0] - t0)))];
  return [film.began === undefined ? '' : t0 < 2 ? 'No time to cast anything before it began.' : `${Math.round(t0)} s to get ready while the enemies waited${spells.length ? `, cast in the last 30: ${spells.join(', ')}` : ''}.`,
    `${seen === first.length ? `All ${seen}` : `${seen} of the ${first.length}`} enemies there were on the screen as it began.`, late.length ? `${late.length} more came later, unannounced, at ${at.join(', ')} s.` : 'Nobody came later, which the player couldn\'t know.', before].filter(Boolean).join(' ');
}
const data = all.map((g) => ({ ...g, fights: g.fights.map((q) => { const film = read(resolve(dirname(groups), q.film)); if (!g.moments) return { ...q, film }; const f = fromBegin(film); return { ...q, film: f, moments: moments(f), knew: knew(film, q.before) }; }) }));
const runes = Object.fromEntries(['water', 'life', 'shield', 'cold', 'lightning', 'arcane', 'sigil', 'fire', 'earth'].map((e) => [e, `data:image/webp;base64,${readFileSync(new URL(`../../packages/client/public/hud/${e}.webp`, import.meta.url)).toString('base64')}`]));
writeFileSync(out, readFileSync(new URL('board.html', import.meta.url), 'utf8').replace('/*RUNES*/', () => JSON.stringify(runes)).replace('/*DATA*/', () => JSON.stringify(data).replace(/</g, '\\u003c')));
