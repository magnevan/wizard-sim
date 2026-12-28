/**
 * The test room for how long a fight lasts (?room=lengths): the goblins' toll gate of the wilds (trip-stops.ts) as a short, a
 * standard and a long fight, one after another, each begun whole. It stands on the fourth prepared road's own ground (content's
 * DERIVED_ROOMS), with a wizard's runes and falls as they are there, and a regen of its own. The road's own gate is left alone.
 *
 * A fight is a list of groups. The first waits at the gate until a wizard comes near or hurts one of them; each after it comes
 * when only a few are left of those before, so that one overlaps the next.
 * why: design/2026-12-28-three-fight-lengths
 */
import { ARCH, ARCHETYPES, standsBy } from './archetypes';
import { LENGTHS, T } from './config';
import { elementName, KEYED_EL, N_EL } from './elements';
import { withEnemyMagic } from './enemy-magic';
import { len } from './geom';
import type { Mode, Rest } from './mode';
import { getUp } from './rally';
import { markerOf } from './room';
import { ROUTE } from './route';
import { allDown, forgetFalls, tickSink } from './sink';
import { spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { KIND, MAX_SEATS, alive, concMax, newSinks, runeMax, type Lengths, type World } from './world';

/** Where a group comes from: the road before the gate, behind a party that has come to it, and the road past it. (The valley's sides are on the screen from its middle.) */
const FROM = { before: [150, 8], past: [146, 68] } as const;
type From = keyof typeof FROM;
interface Group {
  /** Those who come from `from`; with no `from` they stand at the gate, each at a marker. */
  readonly who: readonly (readonly [arch: number, at: string])[];
  /** The first of these that is out of every wizard's sight; every other one of them from the next such, where `split`. */
  readonly from?: readonly From[];
  readonly split?: boolean;
  /** They come as soon as the fight begins. */
  readonly atOnce?: boolean;
}
export interface Fight { readonly id: string; readonly name: string; /** u at which those at the gate notice a wizard, if not LENGTHS.sees. */ readonly sees?: number; readonly groups: readonly Group[] }

const come = (...arch: number[]): Group['who'] => arch.map((a) => [a, '']);
const { swarmer, shieldbearer, grabber, caster, wardrum } = ARCH;
/** Those at the road's own gate. */
const GATE: Group['who'] = [[swarmer, 'toll-post-0'], [shieldbearer, 'toll-gate-0'], [grabber, 'toll-gate-1'], [caster, 'toll-post-1'], [caster, 'toll-post-2']];
/** In order: about one, two to three and four to five times what a wizard's seven runes do. */
export const FIGHTS: readonly Fight[] = [
  { id: 'short', name: 'short', sees: 15, groups: [
    { who: [[swarmer, 'toll-gate-0'], [swarmer, 'toll-gate-1'], [caster, 'toll-post-1']] },
    { who: come(grabber, swarmer, swarmer), from: ['before', 'past'], atOnce: true },
  ] },
  { id: 'standard', name: 'standard', groups: [
    { who: GATE },
    { who: come(grabber, swarmer, swarmer, caster, swarmer), from: ['past', 'before'] },
  ] },
  { id: 'long', name: 'long', groups: [
    { who: [...GATE, [wardrum, 'toll-drum']] },
    { who: come(grabber, swarmer, swarmer, caster, swarmer), from: ['past', 'before'] },
    { who: come(shieldbearer, swarmer, swarmer, caster, swarmer), from: ['before', 'past'] },
    { who: come(grabber, swarmer, swarmer, caster, swarmer, swarmer), from: ['past', 'before'], split: true },
  ] },
];
/** Who comes besides, in turn, until a group has the health a bigger party asks for. */
const MORE = [swarmer, caster, swarmer, grabber];

/** w.lengths.state: which fight, how many of its groups have come, the ticks since it began (0: nobody has noticed), those since it was won or everybody fell. */
const LS = { fight: 0, came: 1, t: 2, rest: 3 } as const;
/** w.lengths.seats, for each: health as it was last tick, health lost and the fewest runes in this fight; then the last two of the fight before. All -1 where nobody sits, so that who joins is counted from then on. */
const PER = 5;
export const newLengths = (): Lengths => ({ state: new Int32Array(4), last: new Int32Array(2).fill(-1), seats: new Float64Array(MAX_SEATS * PER) });

const party = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(1, n); };
/** How far the nearest standing wizard is from a point, u. */
function near(w: World, x: number, y: number): number {
  let d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && !w.bodies.downed[s]) d = Math.min(d, len(w.bodies.x[s] - x, w.bodies.y[s] - y));
  return d;
}
/** Would a group that comes at a point be on a standing wizard's screen? */
function onScreen(w: World, x: number, y: number): boolean {
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && !w.bodies.downed[s] && Math.abs(w.bodies.x[s] - x) < LENGTHS.unseen[0] && Math.abs(w.bodies.y[s] - y) < LENGTHS.unseen[1]) return true;
  return false;
}
/** Those still to beat. A drum is none. */
function left(w: World): number {
  let n = 0;
  for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && alive(w, i) && w.bodies.hp[i] > 0 && !standsBy(w.bodies.arch[i])) n++;
  return n;
}
/** A group for a party of `n`: its list, and more of the light ones until its health is LENGTHS.perFriend of itself more for each friend. */
export function groupFor(g: Group, n: number): Group['who'] {
  const hp = (who: Group['who']): number => who.reduce((sum, [a]) => sum + (standsBy(a) ? 0 : ARCHETYPES[a].hp), 0);
  const out = [...g.who], want = hp(g.who) * (1 + LENGTHS.perFriend * (n - 1));
  for (let k = 0; hp(out) + ARCHETYPES[MORE[k % MORE.length]].hp / 2 <= want; k++) out.push([MORE[k % MORE.length], g.who[k % g.who.length][1]]);
  return out;
}

/** Group `k` of the fight comes, or is laid at the gate. */
function bring(w: World, k: number): void {
  const g = FIGHTS[w.lengths!.state[LS.fight]].groups[k], who = groupFor(g, party(w)), at = g.from;
  // off every wizard's screen, and where nowhere is, at the farthest
  const far = (f: From): number => near(w, FROM[f][0], FROM[f][1]), hidden = at?.filter((f) => !onScreen(w, FROM[f][0], FROM[f][1])) ?? [], sides = at && (hidden.length ? hidden : [[...at].sort((p, q) => far(q) - far(p))[0]]);
  who.forEach(([arch, id], n) => {
    if (!sides) {
      const m = markerOf(w.def, id)!, extra = n < g.who.length ? 0 : 1.3 * (1 + Math.floor((n - g.who.length) / g.who.length)), mid = markerOf(w.def, 'toll')!;
      spawnEnemy(w, arch, m.x + (m.x < mid.x ? -extra : extra), m.y, { face: 0.75 });
      return;
    }
    const f = FROM[sides[g.split ? n % sides.length : 0]], a = (n * 0.382) % 1, r = 0.9 * Math.sqrt(n);
    spawnEnemy(w, arch, f[0] + cosTurns(a) * r, f[1] + sinTurns(a) * r, { face: atan2Turns(45 - f[1], 151 - f[0]) });
  });
}

/** Fight `n` from its beginning: everybody whole where the party starts, and its first group at the gate. */
export function startFight(w: World, n: number): void {
  const l = w.lengths!, b = w.bodies, s = w.seats;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.kind[i] = KIND.none;
  l.state.fill(0); l.state[LS.fight] = n; l.state[LS.came] = 1;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!s.active[i] || b.kind[i] !== KIND.wizard) continue;
    getUp(w, i, 1);
    [b.x[i], b.y[i]] = w.starts[i]; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
    for (let e = 1; e <= N_EL; e++) s.runes[i * N_EL + e - 1] = runeMax(w, i, e);
    s.conc[i] = concMax(w, i);
    begin(w, i);
  }
  forgetFalls(w);
  bring(w, 0);
}
/** Seat i's count starts here. */
function begin(w: World, i: number): void { w.lengths!.seats.set([w.bodies.hp[i], 0, runesNow(w, i)], i * PER); }
/** All the runes seat i holds. */
function runesNow(w: World, i: number): number { let n = 0; for (let e = 1; e <= KEYED_EL; e++) n += w.seats.runes[i * N_EL + e - 1]; return n; }

/** Has anybody at the gate noticed: is a wizard near one of them, or one of them hurt? */
function noticed(w: World): boolean {
  const b = w.bodies, sees = FIGHTS[w.lengths!.state[LS.fight]].sees ?? LENGTHS.sees;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && (b.hp[i] < b.maxHp[i] || near(w, b.x[i], b.y[i]) < sees)) return true;
  return left(w) === 0;
}

function director(w: World): void {
  const l = w.lengths!, st = l.state, b = w.bodies, groups = FIGHTS[st[LS.fight]].groups;
  w.enc.state[0] = 1; // the downed stay down until a friend heals them (sink.ts)
  tickSink(w);
  if (allDown(w)) { if (++st[LS.rest] >= T(LENGTHS.again)) { l.last[0] = -1; startFight(w, st[LS.fight]); } return; }
  for (let i = 0; i < MAX_SEATS; i++) {
    const p = i * PER;
    if (!w.seats.active[i]) { l.seats.fill(-1, p, p + PER); continue; }
    if (!st[LS.t] || l.seats[p] < 0) { begin(w, i); continue; }
    if (st[LS.came] < groups.length || left(w)) { l.seats[p + 1] += Math.max(0, l.seats[p] - Math.max(0, b.hp[i])); l.seats[p + 2] = Math.min(l.seats[p + 2], runesNow(w, i)); }
    l.seats[p] = Math.max(0, b.hp[i]);
  }
  if (!st[LS.t]) { if (noticed(w)) st[LS.t] = 1; return; }
  if (st[LS.came] < groups.length) {
    st[LS.rest] = 0; st[LS.t]++;
    if (groups[st[LS.came]].atOnce || left(w) <= LENGTHS.few + party(w) - 1) bring(w, st[LS.came]++);
    return;
  }
  if (left(w)) { st[LS.rest] = 0; st[LS.t]++; return; }
  if (!st[LS.rest]++) {
    l.last[0] = st[LS.fight]; l.last[1] = st[LS.t];
    for (let i = 0; i < MAX_SEATS; i++) { l.seats.copyWithin(i * PER + 3, i * PER + 1, i * PER + 3); if (b.downed[i]) getUp(w, i, LENGTHS.risen); }
  }
  if (st[LS.rest] >= T(LENGTHS.rest)) startFight(w, (st[LS.fight] + 1) % FIGHTS.length);
}

/** What there is to tell between two fights: the next one and whether it stands ready, and how seat i did in the one last won, if they were in it. Undefined while one is on. */
export function lengthsNow(w: World, i: number): { next: string; ready: boolean; won?: { name: string; secs: number; lost: number; runes: number } } | undefined {
  const l = w.lengths;
  if (!l || (l.state[LS.t] && !l.state[LS.rest])) return undefined;
  const p = i * PER, k = l.last[0], over = l.state[LS.t] && !allDown(w) ? 1 : 0;
  return { next: FIGHTS[(l.state[LS.fight] + over) % FIGHTS.length].name, ready: !over, won: k < 0 || l.seats[p + 4] < 0 ? undefined : { name: FIGHTS[k].name, secs: l.last[1] / T(1), lost: l.seats[p + 3], runes: l.seats[p + 4] } };
}

/** Before anybody has noticed, each keeps to where they are. */
const waits = (w: World, i: number): Rest | undefined => (w.lengths!.state[LS.t] ? undefined : [w.bodies.x[i], w.bodies.y[i]]);

export const LENGTHS_MODE: Mode = withEnemyMagic({
  id: 'lengths',
  shaping: true,
  hunts: true,
  state: (w) => { w.wilds = newSinks(); w.lengths = newLengths(); },
  setup: (w) => startFight(w, 0),
  director,
  runeMax: (w, i, id) => ROUTE[elementName(id) as keyof typeof ROUTE],
  regen: () => LENGTHS.regen,
  pools: (w) => [w.wilds!, w.lengths!],
  enemies: { restAt: waits },
  checkpoints: FIGHTS.map((f, n) => ({ id: f.id, name: `The ${f.name} fight`, apply: (w: World) => { if (n) startFight(w, n); } })),
});
