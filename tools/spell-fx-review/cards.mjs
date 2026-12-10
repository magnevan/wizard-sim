// Builds cards.js (window.CARDS) from docs/systems/spell-look.md, the element cards' one home, so the
// review page shows them as its first tab without a second copy to keep in step.
// Run: node tools/spell-fx-review/cards.mjs   (again whenever spell-look.md or CLIPS changes)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const md = readFileSync(join(here, '../../docs/systems/spell-look.md'), 'utf8').replace(/\r/g, '');

// The clips each card shows: the newest kept take of each cast on this page (vid/). The Arcane beam and the
// Earth rock were reviewed on The Court in 3D, so they have no clip here.
const CLIPS = {
  fire: [['Flamethrower', 't4-mix-9.mp4'], ['Fire ring', 'f7-ring-14.mp4'], ['Fire burst', 'f7-burst-14.mp4'], ['Fire patch', 'p6-patch-14.mp4'], ['Burn', 's1-burn-7.mp4'], ['Burning', 'b1-burn-10.mp4']],
  cold: [['Frost spray', 'k1-spray-9.mp4'], ['Frost ring', 'k1-ring-12.mp4'], ['Frost burst', 'k1-burst-12.mp4'], ['Freezing fog', 'k1-fog-12.mp4'], ['Chill', 'k1-self-9.mp4']],
  arcane: [['Arcane nova, charged and released', 'a7-nova-10.mp4'], ['Arcane burst', 'a7-burst-12.mp4'], ['Arcane blast', 'r1-place-12.mp4'], ['Dispel', 'a7-dispel-8.mp4']],
  earth: [['Earthquake', 'e6-quake-12.mp4'], ['Stone burst', 'e3-burst-12.mp4'], ['Geyser', 'e7-geyser-9.mp4'], ['Bruise', 'e4-bruise-7.mp4']],
  water: [['Water spray', 'w11-spray-5.mp4'], ['Splash ring', 'w3-ring-10.mp4'], ['Water burst', 'w13-burst-12.mp4'], ['Rain', 'w3-rain-12.mp4'], ['Douse', 'w3-douse-6.mp4'], ['Wet', 'w13-wet-7.mp4']],
  lightning: [['Lightning arc', 'l5-arc3-10.mp4'], ['Discharge', 'l5-discharge-10.mp4'], ['Lightning strike', 'l7-strike-10.mp4'], ['Shock burst (the fork)', 'l7-fork-10.mp4'], ['Shock', 'l7-shock-5.mp4'], ['Stunned', 'l7-stunned-5.mp4']],
  life: [['Life beam', 'lf5-beam-10.mp4'], ['Healing ring', 'lf5-ring-10.mp4'], ['Healing palm', 'lf5-palm-10.mp4'], ['Healing spring', 'lf2-spring-10.mp4'], ['Heal', 'lf5-self-7.mp4'], ['Healed', 'lf2-healed-6.mp4']],
  ice: [['Shard stream', 'i5-stream3-18.mp4'], ['Ice ring', 'i9-ring5-16.mp4'], ['Ice burst', 'i8-burst-10.mp4'], ['Caltrops', 'i10-caltrops-14.mp4'], ['Impale', 'i10-impale-6.mp4'], ['Frozen, then shattered', 'i12-frozen.mp4'], ['Shards on bodies', 'i12-stream.mp4'], ['Caltrops dust', 'i12-caltrops-self.mp4']],
  shield: [['Raised, then enemy hits', 'sh-barrier.mp4'], ['An ally’s fireballs through it', 'sh-pass.mp4'], ['The ring round the caster', 'sh-ring.mp4']],
  steam: [['Scalding spray', 'st1-even.mp4'], ['Steam ring', 'st2-ring.mp4'], ['Steam burst', 'st2-burst.mp4'], ['Steam cloud', 'st2-cloud.mp4'], ['Scald', 'st2-self.mp4'], ['Steam beam', 'cb5-steam-final.mp4']],
};
const EL = { fire: 'fire', cold: 'cold', arcane: 'arcane', earth: 'earth', water: 'water', lightning: 'lightning', life: 'life', ice: 'ice', steam: 'neutral', shield: 'neutral' };

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Markdown inline to HTML: bold, code, links kept as their text (the doc's relative links don't resolve on the page),
// and every colour (#rrggbb or 0xrrggbb) gets a swatch in front of it.
function inline(s) {
  return esc(s)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, (_, c) => `<code>${c}</code>`)
    .replace(/(#|0x)([0-9a-fA-F]{6})\b/g, (m, _p, hex) => `<span class="sw" style="background:#${hex}"></span>${m}`);
}

// Split the doc into its ## sections.
const parts = md.split(/^## /m);
const intro = parts[0].split('\n').filter((l) => l && !l.startsWith('#'));
const status = intro.find((l) => l.startsWith('Status:')) || '';
const date = (status.match(/\d{4}-\d{2}-\d{2}/) || [''])[0];
const sec = Object.fromEntries(parts.slice(1).map((p) => { const [h, ...rest] = p.split('\n'); return [h.trim(), rest.join('\n').trim()]; }));

// A block of markdown (paragraphs and bullet lists, sub-bullets indented) to HTML.
function block(text) {
  const out = []; let list = null;
  for (const line of text.split('\n')) {
    const m = line.match(/^(\s*)- (.*)$/);
    if (m) { if (!list) { list = []; } list.push([m[1].length > 0, m[2]]); continue; }
    if (list) { out.push(listHtml(list)); list = null; }
    if (line.trim()) out.push(`<p>${inline(line.trim())}</p>`);
  }
  if (list) out.push(listHtml(list));
  return out.join('');
}
function listHtml(items) {
  let h = '<ul>';
  for (let i = 0; i < items.length; i++) {
    const [sub, t] = items[i];
    if (sub) continue;
    const kids = []; for (let j = i + 1; j < items.length && items[j][0]; j++) kids.push(items[j][1]);
    h += `<li>${inline(t)}${kids.length ? '<ul>' + kids.map((k) => `<li>${inline(k)}</li>`).join('') + '</ul>' : ''}</li>`;
  }
  return h + '</ul>';
}

const cards = [];
cards.push({
  id: 'cards', group: 'Cards', topic: 'Overview', tab: 'overview', el: 'neutral', date, home: true,
  title: 'The element cards',
  lead: 'What each element looks like in the 3D game, one card per element, written when its first effects pass closed. Combinations read from these: the carrier gives the shape, the extra element most of the look. Generated from docs/systems/spell-look.md (its one home).',
  sections: [
    { title: 'Keeping them apart', html: block(sec['Keeping them apart']) },
    { title: 'For combinations', html: block(sec['For combinations']) },
  ],
  general: 'Anything about the cards as a whole (what a card should hold, what is missing)',
});
for (const [name, body] of Object.entries(sec)) {
  const key = name.toLowerCase();
  if (!CLIPS[key]) continue;
  const lines = body.split('\n');
  const first = lines.findIndex((l) => l.startsWith('- '));
  const lead = lines.slice(0, first).join(' ').trim();
  const bullets = lines.slice(first).filter((l) => l.startsWith('- '));
  const rows = bullets.map((b) => {
    const m = b.match(/^- \*\*([^*]+?):?\*\*:?\s*(.*)$/);
    return m ? `<dt>${esc(m[1].replace(/:$/, ''))}</dt><dd>${inline(m[2])}</dd>` : `<dt></dt><dd>${inline(b.slice(2))}</dd>`;
  });
  const sections = [{ title: 'The card', html: `<dl class="card">${rows.join('')}</dl>` }];
  cards.push({
    id: 'card-' + key, group: 'Cards', topic: name, tab: 'card', el: EL[key], date,
    title: `${name}: the card`, lead: lead.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*|`/g, ''),
    sections: [{ title: 'Its casts', html: `<div class="clips">${CLIPS[key].map(([t, v]) => `<figure><video src="vid/${v}" muted loop autoplay playsinline></video><figcaption>${esc(t)}</figcaption></figure>`).join('')}</div>` }, ...sections],
    general: `Anything to change on ${name}'s card`,
  });
}

const out = `// Generated by cards.mjs from docs/systems/spell-look.md: don't edit by hand.\nwindow.CARDS = ${JSON.stringify(cards, null, 1)};\n`;
writeFileSync(join(here, 'cards.js'), out);
console.log(`cards.js: ${cards.length} pages (${cards.map((c) => c.topic).join(', ')})`);
