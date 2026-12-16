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
const DATE = '2026-12-05';

// every reachable queue (cancels and Water + Cold = Ice applied); those holding Shield or Sigil go to phase 3's pages
const sets = new Map(), p3sets = new Map();
const ALL = [...ELS, 'shield', 'sigil'];
const walk = (q, d) => {
  const k = [...q].sort().join('+');
  const ss = q.includes('shield') || q.includes('sigil');
  if (ss) { if (!p3sets.has(k)) p3sets.set(k, q.slice()); }
  else if (new Set(q).size >= 2 && !sets.has(k)) sets.set(k, q.slice());
  if (d === R.MAX) return;
  for (const e of ALL) { const r = R.addElement(q, e).queue; if (r.join() !== q.join()) walk(r, d + 1); }
};
walk([], 0);

const name = (e) => (e === 'scald' ? 'Steam' : R.ELEMENTS[e].name);
const rows = new Map();
for (const q of [...sets.values()].sort((a, b) => a.length - b.length)) for (const cast of CASTS) {
  const s = R.resolve(q, cast);
  if (s.title === 'Lens') continue; // cut from the game (decisions/design/2026-12-14-lens-cut.md); rules-c.js still has it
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
  leader: 'Leader only', lesser: 'Second extra not shown', prop: 'Prop, effects stand-in', standin: 'Stand-in', check: 'To check',
};

// The versions carrying more than one extra (three or more elements in all). With a look (rings, Places and Force of
// Earth, Arcane and Lightning) the look is the first extra, so every listed extra is a second one; otherwise (Ice, Life,
// the bursts) a second extra is an extras set of two or more.
const isPair = (x) => x.includes(' + ');
function lesserSets(r) {
  if (r.cast === 'self') return [];
  return [...r.extras].filter((x) => (r.look ? true : isPair(x)));
}
function multiStatus(r) {
  const { cast, form } = r;
  if (form === 'life') return ['kept', 'each extra takes its own share of the motes and leaves, by its runes (life.ts EXTRAS)'];
  if (cast === 'force') {
    if (form === 'arcane') return ['kept', 'the lesser extra as filaments along the beam (beam-mix.ts), combo-7 to combo-11'];
    if (form === 'ice') return ['lesser', 'only one extra is drawn: the one whose shape change the sim compiled, the most runes (from-sim.ts streamExtraOf reads the shard’s mod)'];
    if (form === 'earth') return ['lesser', 'a rock wears one look (missile-look.ts rockKey); the second extra shows nowhere, flight or blast'];
  }
  if (cast === 'area') {
    if (form === 'ice') return ['lesser', 'the sim carries one look onto each body struck (effects.ts carryOnHit, p.look), so only that extra’s landing draws'];
    if (form === 'arcane') return ['lesser', 'the glyph circle and blast of the look element only (arcane-nova.ts)'];
    if (form === 'earth') return ['lesser', 'one ring rides out over the heave, the look’s (ring-shape.ts novaOrQuake)'];
  }
  if (cast === 'place') {
    if (form === 'ice') return ['built', 'each extra draws its own effect at once (caltrops-extra.ts, Rain, Freezing fog); never looked at together'];
    if (form === 'earth' || form === 'arcane') return ['lesser', 'one extra bursts out (geyser.ts placeExtra)'];
  }
  if (cast === 'conjure') {
    if (form === 'ice') return ['lesser', 'the sim carries one look onto each body struck (effects.ts carryOnHit), so only that extra’s landing draws'];
    if (form === 'earth') return ['lesser', 'one extra pops along the line, the first in Ice, Arcane, Fire, Cold, Water (ring-shape.ts stoneExtra)'];
    if (form === 'arcane') return ['lesser', 'one element’s burst under the glyph arc (arcane-nova.ts)'];
    if (form === 'lightning') return ['lesser', 'one arc look on the fork (lightning.ts)'];
  }
  return ['check', ''];
}

// Phase 3: Shield and Sigil. Every one runs in the sim; the 3D view draws them as the flat stand-ins
// (view3d/fx/standins.ts), checked 2026-12-05. The conjured weapons alone have 3D props (art/live-pose.ts WEAPON_PROP).
function p3status(r) {
  const { cast, form, title } = r;
  const SI = 'standins.ts';
  if (form === 'shield') {
    if (cast === 'force') return title === 'Blink' ? ['standin', `the blink stand-in (${SI})`] : ['standin', `the blink stand-in, then the element’s own ring where you stood, as drawn on the Rings page (effects.ts blink)`];
    if (cast === 'area' || cast === 'place') return ['standin', /stone|rock/i.test(title) ? `a plain slab (${SI} walls)` : /ice/i.test(title) ? `a slab with a glow sheet (${SI} walls)` : `a tinted sheet with rails and posts, thinning as it weakens, in the lead element’s colour (${SI} walls); the coating not drawn`];
    if (cast === 'conjure') return ['built', `the guard's model and shell with its emitters, a raise flare, its own reaction to a blocked hit, a parry flash and a Retreat mark (guards.ts), draft 2026-12-13 (shield-10); mixed infusions not drawn`];
    if (cast === 'self') return ['standin', `a ring on the body in the ward’s colour (${SI}); the coat on stone armour not drawn`];
  }
  // Sigil: Codex's drafts (rounds sigil-1 to sigil-4, 2026-12-13 to 14): lines of light on the floor that rise (fx/sigil.ts, turret.ts, sigil-orbit.ts, device-events.ts, sigil-body.ts)
  const SD = 'draft 2026-12-14 (sigil-4)';
  if (cast === 'force') return ['built', `a violet crystal frame (split crown, lower point, glowing runes) round an open diamond where the element’s crystal turns, over a two-ring floor seal, after the concept art; it breathes on its hover, kicks when it fires and dims to slate, settled, while its caster can’t pay a shot; its shot is the element’s own Force from the crystal (sigil.ts, turret.ts), draft 2026-12-14 (sigil-7)`];
  if (cast === 'area') return ['built', title === 'Rune motes' ? `small hollow diamonds on a drawn ring round the body (sigil-orbit.ts), draft 2026-12-14 (sigil-3)` : `faceted element cores circling on a drawn ring, striking with the element’s impact (sigil-orbit.ts), draft 2026-12-14 (sigil-3)`];
  if (cast === 'place') return ['built', title === 'Snare glyph' ? `lines drawn taut from the glyph’s points to a collar round the held body (sigil.ts), draft 2026-12-14 (sigil-3)` : `a violet seal with an inner star in the element’s colour and a small jewel per charge; on trigger it flashes and sets off the element’s own Place, its centre dark while it re-arms (device-events.ts, sigil.ts), ${SD}`];
  if (cast === 'conjure') {
    if (title === 'Sculpting wand' || title === 'Arcane wand' || /^Healing hands/.test(title)) return ['standin', `no prop; blows are the blow stand-in (${SI})`];
    return ['prop', 'a 3D prop in the extras’ material (live-pose.ts, infuse.ts); its blows, Heavy and Special are swing and thrust stand-ins'];
  }
  if (cast === 'self') return ['built', title === 'Haste' ? `fading violet afterimages of the wizard left along the path while moving, gone at rest (sigil-body.ts, haste-echo.ts), draft 2026-12-14 (sigil-13)`
    : title === 'Lightning aura' ? `a few channels a second between robe and floor in the strike bolts’ drawing, leaving ionised haze, a faint reach line, and a bolt to each enemy it strikes leaving charged air (sigil-body.ts, lightning.ts), draft 2026-12-14 (sigil-13)`
    : title === 'Stacked auras' ? `each element’s look layered at reduced strength under one reach line (sigil-body.ts), draft 2026-12-14 (sigil-11)`
    : title === 'Bulldoze, coated' ? `the aura folds (sigil-body.ts); the coats on the shove not drawn, ${SD}`
    : `each element its own matter: Fire’s candle-like licks, Regeneration’s green crests and crosses (kept), Frost’s mist and glints, Mist’s rolling waves, Bulldoze’s V of rock like a snowplow with stones rising and sinking in place; a faint reach line where it reaches (sigil-body.ts), draft 2026-12-14 (sigil-12)`];
  return ['check', ''];
}
const p3rows = new Map();
for (const q of [...p3sets.values()].sort((a, b) => a.length - b.length)) {
  for (const [cast, drag] of [['force'], ['area'], ['place'], ['place', true], ['self'], ['conjure']]) {
    const s = R.resolve(q, cast, { drag });
    if (!s.form || (drag && !s.drag) || s.title === 'Lens') continue; // the Lens is cut (see above)
    // one row per kind of Self: the coated armours, coated bulldozes and stacked auras each fold into one
    let title = s.title.replace(/^Stone armour coated in .*/, 'Stone armour, coated').replace(/ \(.*\)$/, '');
    if (cast === 'self' && s.form === 'sigil') title = / bulldoze$/.test(title) ? 'Bulldoze, coated' : title.includes(' + ') ? 'Stacked auras' : title;
    const key = `${s.form}|${cast}|${title}`;
    if (!p3rows.has(key)) p3rows.set(key, { cast, form: s.form, title, extras: new Set(), example: q.slice(), els: new Set(q) });
    const rest = [...new Set(q)].filter((e) => e !== s.form).sort();
    if (rest.length) p3rows.get(key).extras.add(rest.map(name).join(' + '));
  }
}
function status(r) {
  const { cast, form, look } = r;
  if (cast === 'self') {
    if (r.els.size === 2 && r.els.has('fire') && r.els.has('water')) return ['kept', 'Scald, round combo-2'];
    if (r.els.has('life')) return ['kept', 'a heal: Heal alone, the others only ward you (from-sim.ts selfDraws), kept 2026-12-03'];
    if (r.els.has('fire') && r.els.has('water')) return ['kept', 'Scald with the others’ own Selfs on top (from-sim.ts selfDraws), kept 2026-12-03'];
    return ['kept', 'each element’s own Self at once (from-sim.ts selfDraws), kept 2026-12-03'];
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


const all = [...rows.values()].map((r) => {
  const [kind, why] = status(r);
  const multi = lesserSets(r);
  const [mkind, mwhy] = multi.length ? multiStatus(r) : [null, ''];
  return { ...r, kind, why, multi, mkind, mwhy };
});
const p3 = [...p3rows.values()].map((r) => { const [kind, why] = p3status(r); return { ...r, kind, why, multi: [], mkind: null, mwhy: '' }; });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const chip = (k) => `<span class="ck ck-${k}">${K[k]}</span>`;
const runes = (q) => q.map(name).join(' + ');
const LEAD = { arcane: 'Arcane carries (novas, blasts)', earth: 'Earth carries (quakes, geysers, missiles)', lightning: 'Lightning carries (arcs, discharges, strikes)', ice: 'Ice leads, extras on top', life: 'Life leads, the others lend a shape or add a payload', water: 'Steam (Fire + Water)' };
const leadOf = (r) => (r.look === 'scald' && r.form !== 'arcane' && r.form !== 'earth' ? 'water' : r.form);

function table(list, { multi = true } = {}) {
  const body = list.map((r) => {
    const one = r.extras.size ? [...r.extras].filter((x) => !r.multi.includes(x)) : [];
    const m = r.multi.length ? `${chip(r.mkind)}<br><small>${esc(r.multi.join(' · '))}</small><br><small><em>${esc(r.mwhy)}</em></small>` : '—';
    return `<tr><td><strong>${esc(r.title)}</strong><br><small>${esc(runes(r.example))}</small></td><td>${chip(r.kind)}<br><small>${esc(r.why)}</small></td>`
      + (multi ? `<td><small>${one.length ? esc(one.join(' · ')) : '—'}</small></td><td>${m}</td>` : `<td><small>${r.extras.size ? esc([...r.extras].join(' · ')) : '—'}</small></td>`) + '</tr>';
  }).join('');
  const head = multi ? '<th>Spell (runes, e.g.)</th><th>Draws today</th><th>One extra (covered by “Draws today”)</th><th>With a second extra (3+ elements)</th>'
    : '<th>Spell (runes, e.g.)</th><th>Draws today</th><th>Elements it can carry</th>';
  return `<table class="cl"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}
function counts(list, key = 'kind') {
  const c = {}; for (const r of list) if (r[key]) c[r[key]] = (c[r[key]] || 0) + 1;
  return Object.keys(K).filter((k) => c[k]).map((k) => `${chip(k)} ${c[k]}`).join(' ') || '—';
}
function sections(cast) {
  const list = all.filter((r) => r.cast === cast);
  const order = ['arcane', 'earth', 'lightning', 'ice', 'water', 'life'];
  return order.map((f) => [f, list.filter((r) => leadOf(r) === f)]).filter(([, l]) => l.length)
    .map(([f, l]) => ({ title: `${LEAD[f]} (${l.length})`, html: `<p>${counts(l)}${l.some((r) => r.mkind) ? ` · with a second extra: ${counts(l, 'mkind')}` : ''}</p>${table(l)}` }));
}

const CAST_NAME = { force: 'Force', area: 'Rings', place: 'Places', self: 'Selfs', conjure: 'Bursts' };
const P3_CAST = { force: 'Force', area: 'Ring (Shift+RMB on you)', place: 'Place', self: 'Self', conjure: 'Weapon' };
const tot = (cast) => all.filter((r) => r.cast === cast);
const p3of = (form) => p3.filter((r) => r.form === form);
const lesserRows = all.filter((r) => r.mkind === 'lesser');
const lesserSum = lesserRows.reduce((n, r) => n + r.multi.length, 0);
const byForm = (f, c) => lesserRows.filter((r) => r.form === f && (!c || r.cast === c)).map((r) => r.title).join(', ');
const overview = {
  id: 'checklist', group: 'Checklist', topic: 'Overview', tab: 'overview', el: 'neutral', date: DATE, home: true,
  title: 'Every spell, and what draws today',
  lead: `Every spell with more than one element under rule set C (${sets.size} rune sets up to five runes, after cancels and Water + Cold making Ice), one row per spell, and since 2026-12-05 every Shield and Sigil spell (phase 3, ${p3sets.size} rune sets). A row’s status covers it with one extra; the last column says whether a second extra (three or more elements) shows too. Generated by tools/spell-fx-review/checklist.mjs from the atlas’s resolver, so nothing is missing from the list; the statuses are read off the thread and the 3D client’s code.`,
  sections: [
    { title: 'At a glance', html: `<table class="cl"><thead><tr><th>Cast</th><th>Spells</th><th>Draws today (one extra)</th><th>With a second extra</th></tr></thead><tbody>${CASTS.map((c) => `<tr><td><strong>${CAST_NAME[c]}</strong></td><td>${tot(c).length}</td><td>${counts(tot(c))}</td><td>${c === 'self' ? '— (each Self stacks)' : counts(tot(c), 'mkind')}</td></tr>`).join('')}
${['shield', 'sigil'].map((f) => `<tr><td><strong>${name(f)}</strong> (phase 3)</td><td>${p3of(f).length}</td><td>${counts(p3of(f))}</td><td>—</td></tr>`).join('')}</tbody></table>
<p><small>${chip('kept')} built and kept on this page. ${chip('built')} built, not yet seen by you. ${chip('lesser')} the spell draws, but the second extra shows nowhere. ${chip('prop')} a 3D prop, its effects stand-ins. ${chip('leader')} the leading element’s own cast, its extras invisible. ${chip('standin')} the flat stand-in. ${chip('check')} unclear from the code.</small></p>` },
    { title: 'What’s left, in order', html: `<ol>
<li><strong>Round combo-26, waiting on you.</strong> The Ice ring, Ice burst, Stone burst and Shock burst carrying an extra (built 2026-12-05).</li>
<li><strong>The second extra (${lesserRows.length} spells, ${lesserSum} rune sets).</strong> With three or more elements, only beams (the filaments rule) and Life (a share per extra) show every extra. Everything else draws the first extra and drops the rest: the Shard stream, missiles (${byForm('earth', 'force')}), quakes (${byForm('earth', 'area')}), novas (${byForm('arcane', 'area')}), geysers and blasts (${[byForm('earth', 'place'), byForm('arcane', 'place')].filter(Boolean).join(', ')}), the Ice ring and burst, and the Stone, Arcane and Shock bursts. Each is one look today (rockKey, placeExtra, stoneExtra, streamExtraOf, the sim’s single p.look on Ice’s hits), so this needs a rule per shape, as beams got one.</li>
<li><strong>Caltrops with two or three extras.</strong> Each extra draws its own effect at once (Rain, fog, violet shards, crackles); never looked at together.</li>
<li><strong>Phase 3: Shield (${p3of('shield').length} spells).</strong> Blink and the element blinks, the rings and arcs of barriers, coated fields, stone and ice, the drawn walls, the eight guards, the wards and stone armour. All run in the sim; all are flat stand-ins in 3D (standins.ts).</li>
<li><strong>Phase 3: Sigil (${p3of('sigil').length} spells).</strong> Turrets, rune motes, orbitals, glyphs, line glyphs and the snare glyph, the auras and Haste, Bulldoze’s coats (Codex’s drafts since 2026-12-13; round sigil-13 waiting on you); the sculpting wand and the conjured weapons (3D props, stand-in blows) close phase 3.</li>
<li><strong>Not on this list:</strong> two statuses on one body at once (wet and shocked, burning and bruised); after the three phases, enemy attacks, deaths and cast previews.</li></ol>` },
    { title: 'Settled so far', html: `<p>Beams, arcs, missiles and the Shard stream with one extra; the Arcane novas, bursts and blasts, the quakes, geysers, discharges and strikes carrying an element; Caltrops with one extra; the Healing spring and every Life-led spell (combo-25); the mixed Selfs (each element’s own Self at once, kept 2026-12-03); Steam everywhere. How the carrier shows is decided spell by spell (2026-12-04: “What makes sense is going to vary spell to spell”).</p>` },
  ],
  general: 'Gaps you see, or anything to add or drop',
};
const casts = CASTS.map((c) => ({
  id: `checklist-${c}`, group: 'Checklist', topic: CAST_NAME[c], tab: CAST_NAME[c].toLowerCase(), el: 'neutral', date: DATE,
  title: `${CAST_NAME[c]}: ${tot(c).length} spells`,
  lead: {
    force: 'The Force casts: beams, arcs, missiles, the Shard stream and Life’s lent shapes are done with one extra. A second extra shows on beams and Life only.',
    area: 'The rings: each carrier’s Area in the carried element’s material (novas, quakes, discharges), plus Ice and Life leading with extras. A second extra shows on Life only.',
    place: 'The Places: blasts, geysers and strikes in the carried element’s material, plus Caltrops and the Healing spring with extras.',
    self: 'Self casts with more than one element: each element’s own Self at once (no carrier here), so three and four elements stack the same way. Pairs first, then the stacks.',
    conjure: 'The bursts (Shift+LMB): the leading element keeps its burst, the others add payload. No carried look here, so these read against each element’s card.',
  }[c],
  sections: c === 'self' ? selfSections() : sections(c),
  general: `Gaps or notes on the ${CAST_NAME[c].toLowerCase()}`,
}));
function selfSections() {
  const list = tot('self');
  const pairs = list.filter((r) => r.els.size === 2), stacks = list.filter((r) => r.els.size > 2);
  const t = (l) => table(l, { multi: false });
  return [{ title: `Pairs (${pairs.length})`, html: `<p>${counts(pairs)}</p>${t(pairs)}` },
    { title: `Stacks of three or four (${stacks.length})`, html: `<p>${counts(stacks)}</p><details><summary>Show all ${stacks.length}</summary>${t(stacks)}</details>` }];
}
const p3pages = ['shield', 'sigil'].map((f) => ({
  id: `checklist-${f}`, group: 'Checklist', topic: name(f), tab: f, el: 'neutral', date: DATE,
  title: `${name(f)}: ${p3of(f).length} spells (phase 3)`,
  lead: f === 'shield'
    ? 'Shield takes the form of every spell it is in and is never a payload: a barrier, a wall, a guard or a ward, coated by the other elements. Phase 3 of the thread; nothing here has its own 3D effect yet.'
    : 'Sigil makes devices and shapes your own magic: turrets, orbitals, glyphs, auras, Haste and the conjured weapons, picked by its leading other element. Phase 3 of the thread; the devices and auras are Codex’s drafts (round sigil-13 waiting on you), the weapons have 3D props.',
  sections: ['force', 'area', 'place', 'conjure', 'self'].map((c) => [c, p3of(f).filter((r) => r.cast === c)]).filter(([, l]) => l.length)
    .map(([c, l]) => ({ title: `${P3_CAST[c]} (${l.length})`, html: `<p>${counts(l)}</p>${table(l, { multi: false })}` })),
  general: `Gaps or notes on ${name(f)}`,
}));

const out = [overview, ...casts, ...p3pages];
writeFileSync(join(here, 'checklist.js'), `// Generated by checklist.mjs from tools/spell-atlas/rules-c.js: don't edit by hand.\nwindow.CHECKLIST = ${JSON.stringify(out, null, 1)};\n`);

if (process.argv.includes('--print')) {
  console.log('queues', sets.size, 'rows', all.length, 'phase 3 queues', p3sets.size, 'rows', p3.length);
  for (const c of CASTS) {
    console.log(`\n== ${c} ${tot(c).length}`);
    for (const r of tot(c)) console.log(`${r.kind.padEnd(8)} ${(r.mkind || '').padEnd(8)} ${r.title.padEnd(32)} ${runes(r.example).padEnd(28)} 2nd: ${r.multi.join(' | ') || '-'}`);
  }
  for (const f of ['shield', 'sigil']) {
    console.log(`\n== ${f} ${p3of(f).length}`);
    for (const r of p3of(f)) console.log(`${r.kind.padEnd(8)} ${r.cast.padEnd(8)} ${r.title.padEnd(34)} ${runes(r.example).padEnd(28)} els: ${[...r.extras].join(' | ') || '-'}`);
  }
}
