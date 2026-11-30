// How much of a rule set is reachable when each element's rune pool holds at most `d` runes.
// A combined rune (Ice, and Steam in D) spends one rune of each element it's made of; the casting styles (STYLES in D:
// Shield and Sigil) have no pool, so they cost nothing here.
// Run: node tools/spell-atlas/depth-c.js [rules file, default rules-c.js]
const C = require('./' + (process.argv[2] || 'rules-c.js').replace(/^\.\//, ''));
const STYLES = C.STYLES || [];

const seen = new Map();
let frontier = [[]];
while (frontier.length) {
  const next = [];
  for (const q of frontier) for (const el of C.BASE) {
    const r = C.addElement(q, el).queue;
    const k = r.slice().sort().join('+');
    if (r.length && !seen.has(k)) { seen.set(k, r); next.push(r); }
  }
  frontier = next;
}
const need = (q) => {
  const n = {};
  for (const e of q) for (const r of C.runesOf(e)) if (!STYLES.includes(r)) n[r] = (n[r] || 0) + 1;
  return Math.max(0, ...Object.values(n));
};
const key = (s) => `${s.id}|${s.payload.map((p) => p.el).sort().join(',')}`;

for (let d = 1; d <= C.MAX; d++) {
  const cells = new Set(), spells = new Set();
  for (const q of seen.values()) {
    if (need(q) > d) continue;
    for (const [cast] of C.CASTS) { const s = C.resolve(q, cast); cells.add(s.id); spells.add(cast + key(s)); }
  }
  console.log(`depth ${d}: cells ${cells.size}, distinct spells ${spells.size}`);
}
