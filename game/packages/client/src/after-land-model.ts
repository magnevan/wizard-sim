/**
 * What the page after a land (after-land.ts) says, from a run's count (run-stats.ts): what stood out, awards, favorites, how
 * everybody protected themselves. Texts are HTML, and the players' names, which come from other pages, are escaped as they
 * come in (runView). No DOM here. why: design/2026-12-30-the-page-after-a-land
 */
import { ARCHETYPES, SIM_HZ } from '@wizard-sim/sim';
import { STANDS, type Cover, type RunStatsData } from './run-stats';
import { shapeName, type Badge } from './after-land-art';
import type { PastRun } from './run-history';

export const EL_NAMES = ['', 'water', 'life', 'shield', 'cold', 'lightning', 'arcane', 'sigil', 'fire', 'earth', 'ice', 'steam'];
export interface Spell { title: string; look: number; shape: string; casts: number; runes: number; fought: number; foughtRunes: number; hurts: boolean; damage: number; kills: number; heal: number; held: number; best: number; /** Casts of each mix of runes, the most cast first. */ mixes: [number, number[]][] }
export interface Fall { tick: number; foe: string; bare: number }
export interface Seat {
  who: string; me: boolean; /** Which wizard of the world: their colours. */ seat: number;
  spells: Spell[]; foughtWith: number[]; damage: number; crowd: number; big: number; kills: number; killsBy: Record<string, number>; taken: number; takenBy: Record<string, number>;
  /** By seat of this list, not of the world. */
  healed: number[]; heldFor: number[]; fromFriends: number[];
  falls: Fall[]; kept: Partial<Record<string, { amount: number; blows: number; best: number; from: string }>>; keptOn: number; bareBy: Record<string, number>;
  /** Parts of the fighting. */
  cover: Record<Cover, number>; wardOf: number[];
  bestSave: { amount: number; hp: number; tick: number } | null; revives: number; closeCalls: number; least: number;
}
export interface Run { from: number; ticks: number; fightTicks: number; frozen: number; shattered: number; line: [number, number, number][]; seats: Seat[] }

const sum = (a: readonly number[]): number => a.reduce((p, q) => p + q, 0);
export const N = (n: number): string => Math.round(n).toLocaleString('en-US');
export const clock = (t: number): string => { const s = Math.floor(t / SIM_HZ); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const W = (n: number): string => WORDS[n] ?? N(n);
const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${W(n)} times`);
const pct = (x: number): string => `${Math.round(x * 100)}%`;
const listed = (l: readonly string[], and = 'and'): string => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ${and} ${l.at(-1)}`);
export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const GROUND = 'the ground', PROPER = /^(King |Yrsa|Vidar)/;
const foeName = (arch: number): string => ARCHETYPES[arch]?.name || GROUND;
/** Inside a sentence: "the troll", and not "The troll". */
const inside = (n: string): string => n.replace(/^(The|A|An) /, (x) => x.toLowerCase());
/** One of them: "a Brute", "an Archer", "the troll". */
export const oneFoe = (n: string): string => (/^(the|a|an) /i.test(n) || PROPER.test(n) ? inside(n) : /^(Ice|Bees|Road thorns)$/.test(n) ? n : `${/^[AEIOU]/.test(n) ? 'an' : 'a'} ${n}`);
/** All of them: "Brutes with a rider", "Wolves", "the troll". */
export function manyFoes(n: string): string {
  if (/^(the|a|an) /i.test(n) || PROPER.test(n) || /^(Ice|Bees|Road thorns|Hung straw)$/.test(n)) return inside(n);
  const [, head, rest] = /^(.*?)( (?:with|without|under) .*)?$/.exec(n)!;
  return (/wolf$/i.test(head) ? head.replace(/f$/, 'ves') : /man$/.test(head) ? head.replace(/an$/, 'en') : `${head}s`) + (rest ?? '');
}

const byName = (of: Readonly<Record<number, number>>): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const [a, v] of Object.entries(of)) if (Math.round(v)) out[foeName(+a)] = (out[foeName(+a)] ?? 0) + v;
  return out;
};

/** The count of a run, for those who played. `who`: a seat's name, as its player gave it; `me`: this page's seats. */
export function runView(d: RunStatsData, who: (seat: number) => string, me: (seat: number) => boolean): Run {
  const at = d.seats.flatMap((s, i) => (s && (s.casts || s.taken || s.damage) ? [i] : [])), pick = (l: readonly number[]): number[] => at.map((i) => l[i] ?? 0);
  return {
    from: d.from, ticks: d.ticks, fightTicks: d.fightTicks, frozen: d.frozen, shattered: d.shattered, line: d.line,
    seats: at.map((i): Seat => {
      const s = d.seats[i]!, up = Math.max(1, s.upTicks);
      return {
        who: esc(who(i)), me: me(i), seat: i, foughtWith: s.foughtWith, damage: s.damage, crowd: s.crowd, big: s.big, kills: s.kills, killsBy: byName(s.killsBy), taken: s.taken, takenBy: byName(s.takenBy),
        spells: Object.values(s.spells).filter((x) => x.casts || x.damage || x.kills).map((x): Spell => ({
          title: x.title, look: x.look, shape: x.shape, casts: x.casts, runes: x.runes, fought: x.fought, foughtRunes: x.foughtRunes, hurts: x.hurts, damage: x.damage, kills: x.kills, heal: x.heal, held: x.held, best: x.bestKills,
          mixes: Object.entries(x.mixes).map(([m, n]): [number, number[]] => [n, [...new Set(m.split('+').map(Number))].filter(Boolean)]).sort((a, b) => b[0] - a[0]),
        })),
        healed: pick(s.healed), heldFor: pick(s.heldFor), fromFriends: pick(s.fromFriends),
        falls: s.falls.map((f) => ({ tick: f.tick, foe: foeName(f.arch), bare: f.bare })),
        kept: Object.fromEntries(Object.entries(s.kept).map(([k, v]) => [k, { amount: v.amount, blows: v.blows, best: v.best, from: foeName(v.bestFrom) }])), keptOn: s.keptOn, bareBy: byName(s.bareBy),
        cover: Object.fromEntries(Object.entries(s.cover).map(([k, v]) => [k, v / up])) as Record<Cover, number>, wardOf: s.wardOf.map((v) => v / up),
        bestSave: s.bestSave, revives: s.revives, closeCalls: s.closeCalls, least: s.least,
      };
    }),
  };
}
/** What is kept of a run, to compare the next with. */
export const asPast = (r: Run, land: string): PastRun => ({
  v: 1, land, ticks: r.ticks, frozen: r.frozen,
  seats: r.seats.map((s) => ({ me: s.me, who: s.who, spells: Object.fromEntries(attacks(s).map((x) => [x.title, [x.fought, x.best]])) })),
});

export const attacks = (s: Seat): Spell[] => s.spells.filter((x) => x.hurts && x.fought > 0);
/** Names among friends, "you" alone. */
const voice = (r: Run, s: Seat): { who: string; whose: string; them: string; their: string; co: boolean } => (r.seats.length > 1 ? { who: s.who, whose: `${s.who}’s`, them: 'them', their: 'their', co: true } : { who: 'you', whose: 'your', them: 'you', their: 'your', co: false });
/** That wizard's own lands before this one. */
const own = (r: Run, s: Seat, past: readonly PastRun[]): Record<string, [number, number]>[] => {
  // (friends on one machine are all "me": there the names tell them apart)
  const one = (l: readonly { me: boolean }[]): boolean => l.filter((x) => x.me).length === 1;
  return past.flatMap((p) => p.seats.filter((x) => x.me === s.me && ((s.me && one(r.seats) && one(p.seats)) || x.who === s.who)).map((x) => x.spells));
};

/** How large a part of their fighting casts other wizards give a spell (0: nobody else is known). */
function usual(r: Run, s: Seat, past: readonly PastRun[], title: string): number {
  const others = [...r.seats.filter((x) => x !== s).map((x) => Object.fromEntries(attacks(x).map((y): [string, number] => [y.title, y.fought]))),
    ...past.flatMap((p) => p.seats.filter((x) => (s.me ? !x.me : x.me)).map((x) => Object.fromEntries(Object.entries(x.spells).map(([t, v]): [string, number] => [t, v[0]]))))];
  const all = sum(others.flatMap((o) => Object.values(o)));
  return all ? sum(others.map((o) => o[title] ?? 0)) / all : 0;
}
/**
 * Only spells that can hurt, cast in fights. A cast weighs more the less other wizards cast that spell, so one that
 * everybody leans on doesn't win by numbers alone.
 */
export function favorite(r: Run, s: Seat, past: readonly PastRun[]): Spell | undefined {
  const all = attacks(s), n = sum(all.map((x) => x.fought)), pull = (x: Spell): number => x.fought * Math.log2((x.fought / n + 0.01) / (usual(r, s, past, x.title) + 0.01));
  return [...all].sort((a, b) => pull(b) - pull(a))[0];
}

export interface Finding { score: number; kind: Badge; big: string; head: string; text: string; /** Whose it is (-1: everybody's). */ i: number }
/** Lands before this one it takes to call anything unusual for somebody. */
const KNOWN = 2;
/** What stood out: a clear gap to their other lands, or a story of its own. Four at most; no more than two are about pain, and those never lead. */
export function findings(r: Run, past: readonly PastRun[]): Finding[] {
  type Found = Finding & { pain: boolean; spell: string };
  const out: Found[] = [], co = r.seats.length > 1, S = SIM_HZ;
  const add = (score: number, kind: Badge, big: string | number, head: string, text: string, i = -1, pain = false, spell = ''): void => { out.push({ score, kind, big: String(big), head, text, i, pain, spell }); };
  const falls = r.seats.flatMap((s) => s.falls).sort((a, b) => a.tick - b.tick), span = (co ? 90 : 600) * S;
  let most = [0, 0, 0];
  falls.forEach((f, j) => { let k = j; while (k + 1 < falls.length && falls[k + 1].tick - f.tick <= span) k++; if (k - j + 1 > most[0]) most = [k - j + 1, j, k]; });
  if (most[0] >= 4) {
    const g = falls.slice(most[1], most[2] + 1), by: Record<string, number> = {};
    for (const f of g) by[f.foe] = (by[f.foe] ?? 0) + 1;
    const [foe, n] = Object.entries(by).sort((a, b) => b[1] - a[1])[0], t = Math.round((g.at(-1)!.tick - g[0].tick) / S);
    add(2.5 + most[0] / 8, 'graves', most[0], t < 100 ? `falls in ${t} seconds` : `falls in ${W(Math.ceil(t / 60))} minutes`, `From ${clock(g[0].tick - r.from)}. ${n === g.length ? 'All' : cap(W(n))} to ${manyFoes(foe)}.`, -1, true);
  }
  r.seats.forEach((s, i) => {
    const v = voice(r, s), before = own(r, s, past), at = attacks(s), known = before.length >= KNOWN;
    const best = [...at].sort((a, b) => b.best - a.best)[0];
    if (best && best.best >= 5) {
      const was = Math.max(0, ...before.flatMap((o) => Object.values(o).map((x) => x[1]))), record = known && was > 0 && best.best > was;
      add((record ? (best.best / was) * 1.6 : 1) + best.best / 12, 'burst', best.best, STANDS.includes(best.shape) ? `beaten in a second by ${v.whose} ${best.title}` : `beaten by one ${best.title}`,
        record ? `${cap(v.whose)} best on the lands before was ${was}.` : `${cap(v.whose)} best single spell here.`, i, false, best.title);
    }
    const top = [...at].sort((a, b) => b.kills - a.kills)[0];
    if (top && s.kills >= 20 && top.kills / s.kills > 0.28) add((top.kills / s.kills) * 5, 'share', pct(top.kills / s.kills), `of ${v.whose} kills were by ${top.title}`, `${top.kills} of ${s.kills}, in ${top.fought === 1 ? 'one cast' : `${top.fought} casts`}.`, i, false, top.title);
    const [foe, hurt] = Object.entries(s.takenBy).sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
    if (s.taken >= 200 && hurt / s.taken > 0.42) {
      const fb = s.falls.filter((f) => f.foe === foe).length;
      add((hurt / s.taken) * 4, 'foe', pct(hurt / s.taken), `of ${v.whose} hurt came from ${manyFoes(foe)}`, fb ? s.falls.length === 1 ? 'They caused the only fall.' : `They caused ${fb === s.falls.length ? 'all' : W(fb)} of ${W(s.falls.length)} falls.` : `${N(hurt)} damage.`, i, true);
    }
    const bare = s.falls.filter((f) => f.bare < 0 || f.bare > 15).length;
    if (s.falls.length >= 4 && bare / s.falls.length >= 0.7) add(3.2, 'bare', `${bare} of ${s.falls.length}`, 'falls came unprotected', s.cover.plain > 0.2 ? `A plain Ward was up in ${pct(s.cover.plain)} of the fights, but not then.` : 'No plain ward, rocks or shield was up.', i, true);
    if (s.bestSave) add(s.bestSave.hp < 50 ? 2.6 : 1.2, 'saved', Math.ceil(s.bestSave.hp), `health left at ${clock(s.bestSave.tick - r.from)}, thanks to protection`, `It had just kept off ${N(s.bestSave.amount)}. Without it ${v.who} would have fallen.`, i);
    if (known) for (const x of at) {
      const m = Math.max(0, ...before.map((o) => o[x.title]?.[0] ?? 0));
      if (x.fought >= 8 && x.fought > m * 3) add(1 + (x.fought / Math.max(5, m * 3)) * 0.45, 'fresh', `${x.fought}×`, `${x.title} in fights`, m ? `Never more than ${W(m)} on the lands before.` : `${cap(v.who)} didn’t cast it once on the lands before.`, i, false, x.title);
    }
    if (s.closeCalls && s.least < 0.1 && s.least <= Math.min(...r.seats.map((x) => x.least))) add(1.3 + (0.1 - s.least) * 6, 'close', `${Math.max(1, Math.floor(s.least * 100))}%`, `health, and ${v.who} lived`, `${cap(W(s.closeCalls))} close ${s.closeCalls === 1 ? 'call' : 'calls'} in all.`, i, true);
  });
  const froze = Math.max(0, ...past.map((p) => p.frozen));
  if (past.length >= KNOWN && r.frozen >= 20 && r.frozen > froze * 2) add(Math.min(4, (r.frozen / Math.max(1, froze)) * 1.2), 'ice', r.frozen, 'freezes', `${r.shattered ? `${r.shattered} of them shattered. ` : ''}${froze ? `The most on a land before was ${froze}.` : 'None on the lands before.'}`);
  const got: Found[] = [];
  for (const f of out.sort((a, b) => b.score - a.score)) {
    if (got.length > 3) break;
    if (got.some((g) => g.kind === f.kind || (f.spell && g.spell === f.spell && g.i === f.i)) || (f.pain && got.filter((g) => g.pain).length > 1) || (co && f.i >= 0 && got.filter((g) => g.i === f.i).length > 1)) continue;
    got.push(f);
  }
  return got.sort((a, b) => Number(a.pain) - Number(b.pain));
}

export interface Award { name: string; /** Who won it. */ i: number; text: string }
/** Awards among friends. Each needs a clear win: a fifth more than the next. Everybody who won one gets one before anybody gets a second; four in all. */
export function awards(r: Run): Award[] {
  const s = r.seats, two = s.length === 2;
  if (s.length < 2) return [];
  const others = (l: readonly number[], i: number): number => sum(l.filter((_, j) => j !== i)), friend = (i: number): string => (two ? s[1 - i].who : 'the others'), next = (b: number, i: number): string => (two ? `. ${s[1 - i].who}: ${N(b)}` : `. Next: ${N(b)}`);
  const all: [string, number[], (a: number, b: number, i: number) => string, number?][] = [
    ['Guardian angel', s.map((x, i) => others(x.healed, i) + others(x.heldFor, i)), (a, b, i) => `healed and warded ${friend(i)} for ${N(a)}${two ? `, and got ${N(b)} back` : next(b, i)}`],
    ['Storm caller', s.map((x) => x.crowd), (a, b, i) => `did ${N(a)} damage to crowds${next(b, i)}`],
    ['Sharpshooter', s.map((x) => x.damage - x.crowd), (a, b, i) => `did ${N(a)} damage aimed at one or two${next(b, i)}`],
    ['Giant slayer', s.map((x) => x.big), (a, b, i) => `did ${N(a)} damage to the big ones${next(b, i)}`],
    ['Stone wall', s.map((x) => sum(Object.values(x.kept).map((k) => k!.amount))), (a, b, i) => `stopped ${N(a)} damage before it landed${next(b, i)}`],
    ['Punching bag', s.map((x) => x.taken), (a, b, i) => `took ${N(a)} damage${next(b, i)}`],
    ['Butterfingers', s.map((_, i) => sum(s.map((y, j) => (j === i ? 0 : y.fromFriends[i])))), (a, b, i) => `hurt ${friend(i)} for ${N(a)}${two ? `, and got ${N(b)} back` : next(b, i)}`],
    ['Helping hand', s.map((x) => x.revives), (a, _b, i) => (two ? `got ${friend(i)} back on their feet ${times(a)}` : `got a friend back on their feet ${times(a)}`), 1],
    ['Spellbook', s.map((x) => x.spells.filter((y) => y.casts).length), (a, b, i) => `cast ${N(a)} different spells${next(b, i)}`, 5],
  ];
  const won = all.map(([name, v, text, gap = 60]) => {
    const order = v.map((_, i) => i).sort((p, q) => v[q] - v[p]), i = order[0], a = v[i], b = v[order[1]];
    return { name, i, by: Math.min(4, a / Math.max(1, b)), text: `${s[i].who} ${text(a, b, i)}.`, ok: a >= b * 1.2 && a - b >= gap };
  }).filter((x) => x.ok).sort((p, q) => q.by - p.by);
  const first = won.filter((x, k) => won.findIndex((y) => y.i === x.i) === k), got = [...first, ...won.filter((x) => !first.includes(x))].slice(0, 4);
  return won.filter((x) => got.includes(x)).map(({ name, i, text }) => ({ name, i, text }));
}

/** Their casts in fights by shape, the most first. */
export function shapes(s: Seat): [string, number][] {
  const t: Record<string, number> = {};
  for (const x of attacks(s)) t[x.shape] = (t[x.shape] ?? 0) + x.fought;
  return Object.entries(t).sort((a, b) => b[1] - a[1]);
}
/** Everything that came at them. */
const cameAt = (s: Seat): number => s.keptOn + s.taken;

export interface Core { name: string; /** What stands before the value: a shape, or runes. */ shape?: string; runes?: number[]; value: string; small: string }
export function core(r: Run, s: Seat, past: readonly PastRun[]): Core[] {
  const v = voice(r, s), out: Core[] = [], fav = favorite(r, s, past), sh = shapes(s), n = sum(sh.map((x) => x[1]));
  if (sh.length) out.push({ name: 'Favorite shape', shape: sh[0][0], value: shapeName(sh[0][0]), small: `${pct(sh[0][1] / n)} of attacks${sh[1] ? `, then ${shapeName(sh[1][0]).toLowerCase()} (${pct(sh[1][1] / n)})` : ''}` });
  if (fav) {
    const friends = r.seats.filter((x) => x !== s), did = friends.length === 1 ? friends[0].spells.find((x) => x.title === fav.title)?.fought ?? 0 : -1, casts = `${fav.fought} ${fav.fought === 1 ? 'cast' : 'casts'} in fights`;
    out.push({ name: 'Favorite spell', runes: fav.mixes[0]?.[1] ?? [], value: fav.title, small: did < 0 ? casts : `${casts}, ${friends[0].who} ${did ? did : 'none'}` });
  }
  const most = Math.max(...s.foughtWith), e = s.foughtWith.indexOf(most);
  if (most > 0) out.push({ name: 'Favorite element', runes: [e], value: cap(EL_NAMES[e]), small: `${N(most)} runes in fights` });
  const foe = Object.entries(s.killsBy).sort((a, b) => b[1] - a[1])[0];
  out.push({ name: 'Beaten', value: N(s.kills), small: `${N(s.damage)} damage${foe ? `. Most: ${manyFoes(foe[0])} (${foe[1]})` : ''}` });
  if (cameAt(s) >= 1) out.push({ name: 'Protection stopped', value: pct(s.keptOn / cameAt(s)), small: `${N(s.keptOn)} of the ${N(cameAt(s))} damage that came at ${v.them}` });
  out.push({ name: 'Falls', value: N(s.falls.length), small: `${s.closeCalls} close ${s.closeCalls === 1 ? 'call' : 'calls'}` });
  return out;
}

export interface Guard {
  /** The share of what came at them that was stopped, what stopped it, and what got through. */
  share: string; who: string; parts: { name: string; color: string; amount: number }[]; through: number;
  tale: [Badge, string][];
  /** Parts of the fighting that each was on. */
  worn: [string, number][]; idle: string;
}
/** How somebody protected themselves, in words that the numbers bear out. */
export function guard(r: Run, s: Seat): Guard {
  const v = voice(r, s), k = s.kept, W2 = v.co ? s.who : 'You', tale: [Badge, string][] = [];
  // (what their protection kept off friends is in `kept` too, so what was kept off them is the measure and the kinds share it)
  const kinds: [string, string, string][] = [['ward', 'Plain ward', '#e3b53c'], ['element', 'Element ward', '#58a7d8'], ['stone', 'Floating rocks', '#a58467'], ['guard', 'Worn shield', '#7fae5a'], ['parry', 'Parried', '#d8d0c0']];
  const self = kinds.map(([q, name, color]) => ({ name, color, amount: k[q]?.amount ?? 0 })), mine = sum(self.map((p) => p.amount)), lent = s.keptOn - s.heldFor[r.seats.indexOf(s)];
  const parts = self.map((p) => ({ ...p, amount: mine ? (p.amount / mine) * (s.keptOn - Math.max(0, lent)) : 0 })).filter((p) => p.amount >= 0.5);
  if (lent >= 1) parts.push({ name: 'Friends’ wards', color: '#c98be0', amount: lent });
  if (k.ward?.blows) tale.push(['saved', `<b>${cap(v.whose)} plain Ward met ${k.ward.blows === 1 ? 'one blow' : `${k.ward.blows} blows`}</b> and took ${N(k.ward.amount)} damage out of ${k.ward.blows === 1 ? 'it' : 'them'}.${k.ward.blows > 1 ? ` The most it stopped at once was ${N(k.ward.best)}, from ${oneFoe(k.ward.from)}.` : ''}`]);
  if (k.stone?.blows) tale.push(['rocks', `<b>Floating rocks stopped ${k.stone.blows === 1 ? 'one blow' : `${k.stone.blows} blows`},</b> ${N(k.stone.amount)} damage. They were up for ${s.cover.stone < 0.01 ? 'under 1%' : pct(s.cover.stone)} of the fights.`]);
  const shield = (k.guard?.blows ?? 0) + (k.parry?.blows ?? 0);
  if (shield) tale.push(['saved', `<b>${cap(v.whose)} shield met ${shield === 1 ? 'one blow' : `${shield} blows`}</b>${k.parry?.blows ? `, and ${W(k.parry.blows)} of them ${k.parry.blows === 1 ? 'was' : 'were'} parried` : ''}: ${N((k.guard?.amount ?? 0) + (k.parry?.amount ?? 0))} damage stopped.`]);
  if (k.wall?.blows) tale.push(['rocks', `<b>Walls that ${v.who} put up took ${k.wall.blows === 1 ? 'one blow' : `${k.wall.blows} blows`},</b> ${N(k.wall.amount)} damage in all.`]);
  if (k.element?.blows) tale.push(['saved', `<b>Element wards took the edge off ${k.element.blows === 1 ? 'one hit' : `${k.element.blows} hits`},</b> ${N(k.element.amount)} damage.`]);
  else if (s.cover.element > 0.15) {
    const els = s.wardOf.map((x, e): [number, number] => [x, e]).filter(([x, e]) => x > 0.1 && EL_NAMES[e] !== 'life' && EL_NAMES[e] !== 'shield').sort((a, b) => b[0] - a[0]).map(([, e]) => cap(EL_NAMES[e]));
    if (els.length) tale.push(['bare', `<b>Wards with ${listed(els)} in them were up ${pct(s.cover.element)} of the fights and stopped nothing.</b> They only stop their own elements.`]);
  }
  const bare = Object.entries(s.bareBy).sort((p, q) => q[1] - p[1])[0];
  if (bare && bare[1] >= 20) tale.push(['foe', `<b>${cap(manyFoes(bare[0]))} did ${N(bare[1])} damage with nothing in the way,</b> ${pct(bare[1] / Math.max(1, s.taken))} of all ${v.who} took.`]);
  if (s.bestSave) tale.push(['saved', `<b>At ${clock(s.bestSave.tick - r.from)} protection kept ${v.them} on ${v.their} feet:</b> ${Math.ceil(s.bestSave.hp)} health left, just after it had kept off ${N(s.bestSave.amount)}.`]);
  const f = s.falls.map((x) => x.bare), none = f.filter((x) => x < 0 || x > 15).length, late = f.filter((x) => x > 0 && x <= 15).length;
  if (f.length) tale.push(['close', `<b>${W2} fell ${times(f.length)}${f.length > 1 ? ':' : ','}</b> ${([[none, 'unprotected'], [late, 'just after a ward ended'], [f.length - none - late, 'with a ward or rocks still up']] as [number, string][]).filter(([n]) => n).map(([n, t]) => (f.length > 1 ? `${W(n)} ` : '') + t).join(', ')}.`]);
  const worn = ([['Life ward', s.cover.life], ['Plain ward', s.cover.plain], ['Element ward', s.cover.element], ['Floating rocks', s.cover.stone], ['Raised shield', s.cover.guard]] as [string, number][]).filter((x) => x[1] >= 0.005).sort((a, b) => b[1] - a[1]);
  const idle = ([[!k.stone, 'floating rocks'], [!k.guard && !k.parry, 'a worn shield'], [!k.wall, 'walls']] as [boolean, string][]).filter((x) => x[0]).map((x) => x[1]);
  return { share: cameAt(s) >= 1 ? pct(s.keptOn / cameAt(s)) : '0%', who: v.co ? s.who : 'you', parts, through: s.taken, tale, worn, idle: idle.length ? `No blow was stopped by ${listed(idle, 'or')}.` : '' };
}
