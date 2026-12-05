// The combinations checklist: every spell with more than one element under rule set C, one row per spell
// (cast + leading form + look), with the extras it can also carry, and how the 3D game draws it today.
// Run: node tools/spell-fx-review/checklist.mjs [--print]   (writes checklist.js, the review page's Checklist tab)
// The rows come from the atlas's resolver (tools/spell-atlas/rules-c.js), so they are complete by construction.
// The statuses are read off the thread (docs/threads/spell-effects-3d.md) and the 3D client's draw predicates
// (game/packages/client/src/view3d/fx/*.ts, the is<Element><Cast>() functions); update status() as work closes.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const R = createRequire(import.meta.url)(join(here, '../spell-atlas/rules-c.js'));
const ELS = ['water', 'life', 'cold', 'lightning', 'arcane', 'earth', 'fire'];
const CASTS = ['force', 'area', 'place', 'self', 'conjure'];
const DATE = '2026-12-03';

// every reachable queue (cancels and Water + Cold = Ice applied), Shield and Sigil left to phase 3
const sets = new Map();
const walk = (q, d) => {
  const k = [...q].sort().join('+');
  if (new Set(q).size >= 2 && !sets.has(k)) sets.set(k, q.slice());
  if (d === R.MAX) return;
  for (const e of ELS) { const r = R.addElement(q, e).queue; if (r.join() !== q.join()) walk(r, d + 1); }
};
walk([], 0);

const name = (e) => (e === 'scald' ? 'Steam' : R.ELEMENTS[e].name);
const rows = new Map();
for (const q of [...sets.values()].sort((a, b) => a.length - b.length)) for (const cast of CASTS) {
  const s = R.resolve(q, cast);
  const steam = q.includes('fire') && q.includes('water');
  const look = s.look || (steam && (s.form === 'water' || s.form === 'fire') ? 'scald' : null);
  const self = cast === 'self' ? [...new Set(q)].sort().join('+') : '';
  const key = cast === 'self' ? `self|${self}` : `${cast}|${s.title}|${look || ''}`;
  if (!rows.has(key)) rows.set(key, { cast, form: s.form === 'fire' && look === 'scald' ? 'water' : s.form, look, title: s.title, extras: new Set(), example: q.slice(), els: new Set(q) });
  const lead = [s.form, look].filter(Boolean);
  const rest = [...new Set(q)].filter((e) => !lead.includes(e) && !(look === 'scald' && (e === 'fire' || e === 'water')) && !(look === 'ice' && e === 'ice'));
  if (cast !== 'self' && rest.length) rows.get(key).extras.add(rest.sort().map(name).join(' + '));
}

// How the 3D game draws a row today. kind: kept | built | carried | other | leader | standin | check
const K = {
  kept: 'Kept', built: 'Built, waiting', carried: 'The carried element’s own cast', other: 'Borrows another effect',
  leader: 'Leader only', standin: 'Stand-in', check: 'To check',
};
function status(r) {
  const { cast, form, look } = r;
  if (cast === 'self') {
    if (r.els.size === 2 && r.els.has('fire') && r.els.has('water')) return ['kept', 'Scald, round combo-2'];
    if (r.els.has('life')) return ['kept', 'a heal: Heal alone, the others only ward you (self-mix.ts), kept 2026-12-03'];
    if (r.els.has('fire') && r.els.has('water')) return ['kept', 'Scald with the others’ own Selfs on top (self-mix.ts), kept 2026-12-03'];
    return ['kept', 'each element’s own Self at once (self-mix.ts), kept 2026-12-03'];
  }
  if (look === 'scald' && (form === 'water' || form === 'fire')) return ['kept', 'Steam, rounds combo-1 and combo-2'];
  if (form === 'life' && cast === 'place') return ['kept', 'Life’s meadow, a share of its blades, flowers and motes in the extras’ colours (the extras’ runes over all the runes; life.ts), kept 2026-12-04'];
  if (form === 'life') return ['kept', 'Life’s own look in the lent shape (Healing spray, Life arc, healing missile and shards, Healing tremor) or Life’s ring and palm, a share of its motes and leaves in the extras’ colours as on the spring (life.ts, arc-life.ts), kept 2026-12-05 (combo-25)'];
  if (cast === 'force') {
    if (form === 'ice') return ['kept', 'one extra at a time kept on combo-20; two or three together not looked at'];
    if (form === 'arcane') return ['kept', 'beams, combo-4 to combo-11 (a lesser extra as the filaments rule)'];
    if (form === 'lightning') return ['kept', 'arcs, combo-14 and combo-15'];
    if (form === 'earth') return ['kept', 'missiles, combo-17 to combo-19'];
  }
  if (cast === 'area') {
    if (form === 'ice') return ['built', 'Ice’s ring, and each body it strikes gets the Shard stream’s landing for the extra when the spikes reach it (Arcane bursts round it and Lightning chains on, in the sim too: effects.ts carryOnHit; stream-*.ts), draft 2026-12-05'];
    if (form === 'arcane') return ['kept', `the nova's layered ${name(look)} glyph circle under the element's own blast, combo-23`];
    if (form === 'earth') return ['kept', look === 'arcane' ? 'Earth’s heave with Arcane’s nova at the start and its sigil burning on the tiles the crest lifts (earth-ground.ts), kept 2026-12-04 (combo-24)' : `Earth’s heave with the ${name(look)} ring riding out over it (ring-shape.ts novaOrQuake), kept 2026-12-04 (combo-24)`];
    if (form === 'lightning') return ['kept', `the ${look === 'fire' ? 'Flame' : 'Frost'} arc’s look on Discharge’s own bolts to bodies and its floor crackles (lightning.ts), kept 2026-12-04`];
  }
  if (cast === 'place') {
    if (form === 'ice') return ['kept', 'the field with real Rain over it (Water), real Freezing fog (Cold) (effects.ts), violet shards with a small shockwave only on a stab (Arcane), Lightning crackles popping over it and on each stab (caltrops-extra.ts), kept 2026-12-04'];
    if (form === 'lightning') return ['kept', `the ${look === 'fire' ? 'Flame' : 'Frost'} arc’s look on the strike’s own bolt (lightning.ts strikeStrands), kept 2026-12-03`];
    if (form === 'earth') return ['kept', look === 'ice' ? 'Earth’s bulge, then Ice’s spikes bursting up out of the patch (geyser.ts), kept 2026-12-03'
      : look === 'arcane' ? 'Earth’s bulge carrying Arcane’s sigil on the same fuse, then both go off on one tick (geyser.ts), kept 2026-12-03'
      : 'Earth’s bulge, then the element’s own ring bursting out of the patch (geyser.ts), kept 2026-12-03'];
    if (form === 'arcane') return ['kept', look === 'lightning' ? 'Arcane’s sigil over the fuse, then its wave and strands of lightning crawling out over the floor in jerks (lightning.ts groundCrawl), kept 2026-12-04'
      : 'Arcane’s sigil over the fuse, then its wave and the element’s own ring bursting out together (geyser.ts), kept 2026-12-04'];
    if (look === 'cold') return ['other', 'drawn as Freezing fog: cold.ts claims every Place with Cold’s look, whatever its shape'];
    if (look === 'water') return ['check', 'a Water Place may be claimed by water.ts’s Rain or fall to the stand-ins: confirm in the lab'];
    return ['standin', form === 'earth' ? 'earth-ground.ts claims only a geyser of Earth alone' : 'Arcane’s blast is claimed only in Arcane’s own look'];
  }
  if (cast === 'conjure') {
    if (form === 'arcane') return ['kept', 'the element’s own burst with Arcane’s glyph arc (arcane-nova.ts), combo-23'];
    if (form === 'ice') return ['built', 'Ice’s burst, and each body it strikes gets the Shard stream’s landing for the extra when the spikes reach it (Arcane bursts round it and Lightning chains on, in the sim too), draft 2026-12-05'];
    if (form === 'earth') return ['built', 'Earth’s line, and the extra’s own small rings bursting out of it as the spines reach them (ring-shape.ts stonePops), draft 2026-12-05'];
    if (form === 'lightning') return ['built', 'the Flame or Frost arc’s look (whichever it carries) on the fork’s own bolts and their chain hops, as the discharges (lightning.ts), draft 2026-12-05'];
    return ['leader', `${name(form)}’s own burst; the extras show only on what it hits (a burst keeps its leader’s look: ring-shape.ts burstLead, 2026-12-05). How the extras should show is open`];
  }
  return ['check', ''];
}

const all = [...rows.values()].map((r) => { const [kind, why] = status(r); return { ...r, kind, why }; });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const chip = (k) => `<span class="ck ck-${k}">${K[k]}</span>`;
const runes = (q) => q.map(name).join(' + ');
const LEAD = { arcane: 'Arcane carries (novas, blasts)', earth: 'Earth carries (quakes, geysers, missiles)', lightning: 'Lightning carries (arcs, discharges, strikes)', ice: 'Ice leads, extras on top', life: 'Life leads, the others lend a shape or add a payload', water: 'Steam (Fire + Water)' };
const leadOf = (r) => (r.look === 'scald' && r.form !== 'arcane' && r.form !== 'earth' ? 'water' : r.form);

function table(list) {
  const body = list.map((r) => `<tr><td><strong>${esc(r.title)}</strong><br><small>${esc(runes(r.example))}</small></td><td>${chip(r.kind)}<br><small>${esc(r.why)}</small></td><td><small>${r.extras.size ? esc([...r.extras].join(' · ')) : '—'}</small></td></tr>`).join('');
  return `<table class="cl"><thead><tr><th>Spell (runes, e.g.)</th><th>Draws today</th><th>Extras it can also carry</th></tr></thead><tbody>${body}</tbody></table>`;
}
function counts(list) {
  const c = {}; for (const r of list) c[r.kind] = (c[r.kind] || 0) + 1;
  return Object.keys(K).filter((k) => c[k]).map((k) => `${chip(k)} ${c[k]}`).join(' ');
}
function sections(cast) {
  const list = all.filter((r) => r.cast === cast);
  const order = ['arcane', 'earth', 'lightning', 'ice', 'water', 'life'];
  return order.map((f) => [f, list.filter((r) => leadOf(r) === f)]).filter(([, l]) => l.length)
    .map(([f, l]) => ({ title: `${LEAD[f]} (${l.length})`, html: `<p>${counts(l)}</p>${table(l)}` }));
}

const CAST_NAME = { force: 'Force', area: 'Rings', place: 'Places', self: 'Selfs', conjure: 'Bursts' };
const tot = (cast) => all.filter((r) => r.cast === cast);
const overview = {
  id: 'checklist', group: 'Checklist', topic: 'Overview', tab: 'overview', el: 'neutral', date: DATE, home: true,
  title: 'Every combination, and what draws today',
  lead: `Every spell with more than one element under rule set C (${sets.size} rune sets up to five runes, after cancels and Water + Cold making Ice), one row per spell: its cast, the element that leads and the one it is made of. Shield and Sigil are left for phase 3. Generated by tools/spell-fx-review/checklist.mjs from the atlas’s resolver, so nothing is missing from the list; the statuses are read off the thread and the 3D client’s code, and the ones marked “to check” need a look in the lab.`,
  sections: [
    { title: 'At a glance', html: `<table class="cl"><thead><tr><th>Cast</th><th>Spells</th><th>Draws today</th></tr></thead><tbody>${CASTS.map((c) => `<tr><td><strong>${CAST_NAME[c]}</strong></td><td>${tot(c).length}</td><td>${counts(tot(c))}</td></tr>`).join('')}</tbody></table>
<p><small>${chip('kept')} built and kept on this page. ${chip('built')} built, not yet seen by you. ${chip('carried')} drawn as the carried element’s own cast, the carrier adds nothing. ${chip('other')} drawn as some other kept effect, which is wrong for it. ${chip('leader')} the leading element’s own cast, its extras invisible. ${chip('standin')} the flat stand-in. ${chip('check')} unclear from the code.</small></p>` },
    { title: 'Gaps I found (outside the thread’s order)', html: `<ol>
<li><strong>Life leading with others.</strong> The user, 2026-12-05: like the Healing spring, accent colours in the effect to say it also gives resistance. Drafted the same day: the Healing ring and palm carry extras, and the lent shapes draw in Life’s look (the Healing spray, the Life arc, the healing missile and shards, the Healing tremor).</li>
<li><strong>Mixed Selfs.</strong> ${tot('self').length} stacks (Burn + Shock, Heal + Chill + Bruise…); Kept 2026-12-03: each element’s own Self at once; with Life in it, Heal alone (the sim makes it a heal, the others only ward you); Fire with Water stays Scald.</li>
<li><strong>Bursts with extras.</strong> A burst keeps its leader’s look (the rules: the extras change what the hit does). Since 2026-12-05 the Stone, Ice and Shock bursts draw their own burst whatever they carry, the extras showing only on what they hit; the Arcane bursts carry the element’s own burst (combo-23). How the extras should show on the others is open.</li>
<li><strong>Places borrowing the wrong effect.</strong> Fixed for the strikes, geysers and blasts (2026-12-03 and 12-04); left: the discharges carrying Fire or Cold as the plain Lightning discharge.</li>
<li><strong>The lesser extra.</strong> With three elements, how the smaller extra shows is settled only for beams (the filaments rule). Missiles with a second extra (a Fireball with Arcane), the Shard stream with two extras, and every ring, Place and burst are untouched.</li>
<li><strong>Steam through a carrier.</strong> The Steam quake rides Steam’s ring over Earth’s heave, and the Steam geyser and blast burst with Steam’s ring; the Steam nova draws as Steam’s own ring.</li>
<li><strong>Not on this list:</strong> two statuses on one body at once (wet and shocked, burning and bruised), and Shield and Sigil with elements (phase 3).</li></ol>` },
    { title: 'How the carrier shows', html: '<p>Decided 2026-12-04: spell by spell, not one rule for every ring and Place (“What makes sense is going to vary spell to spell”). Arcane caltrops: violet shards, a shockwave only on a stab. The Healing spring: the extras’ colours in a share of its blades, flowers and motes, larger with more extra runes.</p>' },
  ],
  general: 'Gaps you see, or anything to add or drop',
};
const casts = CASTS.map((c) => ({
  id: `checklist-${c}`, group: 'Checklist', topic: CAST_NAME[c], tab: CAST_NAME[c].toLowerCase(), el: 'neutral', date: DATE,
  title: `${CAST_NAME[c]}: ${tot(c).length} spells`,
  lead: {
    force: 'The Force casts: beams, arcs, missiles and the Shard stream are done; Life’s lent shapes are not.',
    area: 'The rings: each carrier’s Area in the carried element’s material (novas, quakes, discharges), plus Ice and Life leading with extras.',
    place: 'The Places: blasts, geysers and strikes in the carried element’s material, plus Caltrops and the Healing spring with extras.',
    self: 'Self casts with more than one element: each element’s own Self at once (no carrier here). Pairs first, then the stacks of three and four.',
    conjure: 'The bursts (Shift+LMB): the leading element keeps its burst, the others add payload. No carried look here, so these read against each element’s card.',
  }[c],
  sections: c === 'self' ? selfSections() : sections(c),
  general: `Gaps or notes on the ${CAST_NAME[c].toLowerCase()}`,
}));
function selfSections() {
  const list = tot('self');
  const pairs = list.filter((r) => r.els.size === 2), stacks = list.filter((r) => r.els.size > 2);
  const t = (l) => table(l.map((r) => ({ ...r, title: r.title })));
  return [{ title: `Pairs (${pairs.length})`, html: `<p>${counts(pairs)}</p>${t(pairs)}` },
    { title: `Stacks of three or four (${stacks.length})`, html: `<p>${counts(stacks)}</p><details><summary>Show all ${stacks.length}</summary>${t(stacks)}</details>` }];
}

const out = [overview, ...casts];
writeFileSync(join(here, 'checklist.js'), `// Generated by checklist.mjs from tools/spell-atlas/rules-c.js: don't edit by hand.\nwindow.CHECKLIST = ${JSON.stringify(out, null, 1)};\n`);

if (process.argv.includes('--print')) {
  console.log('queues', sets.size, 'rows', all.length);
  for (const c of CASTS) {
    console.log(`\n== ${c} ${tot(c).length}`);
    for (const r of tot(c)) console.log(`${r.kind.padEnd(8)} ${r.title.padEnd(32)} ${runes(r.example).padEnd(28)} extras: ${[...r.extras].join(' | ') || '-'}`);
  }
}
