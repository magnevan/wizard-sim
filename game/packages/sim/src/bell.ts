/**
 * The last fight of "The supper bell": the goblins' Cook on his tower behind a log wall, and a troll who comes when somebody knocks on the old chain.
 *
 * Three rounds:
 * 1. The gate. A goblin knocks at an arch, and the troll comes and hits whatever stands beside the ringing link. Another arch stands against the gate
 *    with its link wrapped up: strip it, ring it, get clear, and the troll breaks the gate (bell-chain.ts, bell-troll.ts).
 * 2. The yard. The troll has gone for the butter in the larder. A shaman's glass is round the legs of the tower: fell him, or burst it with Arcane,
 *    and break the legs. The tower comes down a storey, and the Cook lies open (bell-cook.ts). It never takes more than a third of him.
 * 3. The larder is empty. A hungry troll follows the smell of stew: the Cook's, or that of whoever he has splashed. One that was let finish its supper
 *    sits down in the gateway with his ladle, and he and the rest run at the party under pot lids (bell-lids.ts). Either way only the troll knocks his lid off in one blow.
 *
 * With everybody down or gone the round starts over, and the Cook stays as hurt as he was. The place is a BellSite, so that the fight stands wherever a
 * story puts a wall that runs west to east with a yard north of it. why: design/2026-12-30-the-troll-comes-to-a-knock
 */
import { ARCH } from './archetypes';
import { tickArches, wraps } from './bell-chain';
import { COOK as COOKS, clearBurns, cookFalls, cookStands, legsUp, setCook, tickCook } from './bell-cook';
import { lidsRun } from './bell-lids';
import { TROLL, setTroll, tickTroll, trollAt, trollGoesIn } from './bell-troll';
import { WALL } from './compile';
import { T } from './config';
import { N_EL } from './elements';
import { strike } from './enemies';
import type { FolkLine } from './folk';
import { len } from './geom';
import type { Rest } from './mode';
import { moment, momentAgain, momentNow, type MomentName } from './moment';
import { getUp } from './rally';
import { allDown, forgetFalls, here, risesAlone } from './sink';
import { spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, TERRAIN, alive, type World } from './world';

export const BELL = {
  /** By how many wizards: × the health of the Cook, the gate, the legs and the lids. */
  party: [1, 1.55, 2, 2.4] as readonly number[],
  /** The hammers. Two seconds beside one is three slow knocks; goblins hammer fast. u from its spot that counts, and u/s of a shove that ends it. */
  knock: { slow: 40, knocks: 3, fast: 10, goblin: 90, near: 1.5, shoved: 2.2 },
  /** The goblins who knock: s before the first and between two of theirs, s until another comes after one has fallen, and how many arches they knock at, by wizards. */
  knocker: { first: 1.5, every: 17, after: 9, many: [1, 1, 2, 2] as readonly number[] },
  /** Its health, and the share of that a blow of the troll's takes: called twice, it is through. */
  gate: { hp: 620, blow: 0.255 },
  troll: {
    hp: 1100, walks: 2.2, calm: 2.6, hurries: 4.7, chases: 4.3, /** s to get up when it hears a knock. */ rises: 0.9,
    /** A blow at what stands beside a link: s for one, s into it that it lands, how many, u round the link, damage, push. */
    batter: { s: 2.4, lands: 1.42, n: 2, r: 4.1, hurts: 34, throws: 15 },
    /** A blow at somebody: s until it lands, share of that it still turns, s for all of it, u ahead of it and round that, u that it reaches out from, damage, push. */
    swat: { lands: 0.8, tracks: 0.55, s: 1.7, ahead: 2.7, r: 2.3, from: 4, hurts: 32, throws: 17 },
    /** What a blow of its takes from a goblin, and from a brute. */
    own: 60, brute: 130, /** u round it that it swats when it is shut in. */ round: 2.4,
    sniffs: 1.2, /** s it goes on looking for somebody after it was called for nothing, u it looks. */ hunts: 8, sees: 15, /** u somebody may come near it while it sits. */ minds: 3.4,
    /** s it bends over the stew it has knocked out of the Cook's hands. */ laps: 5, staggers: 1.8, /** s it sulks out on the pass before it goes. */ sulks: 5, /** s it takes to pluck the ladle out of his hands, and when it has it; s before that, with everything stopped for it. */ takes: 2, has: 0.83, reaches: 0.55, /** A swat from where it sits: s into it that it lands, and all of it. */ sit: [0.57, 1.2] as readonly [number, number],
  },
  cook: {
    hp: 800,
    /** The share of him that rounds 2 and 3 begin with. */
    left: [1, 1, 1, 2 / 3] as readonly number[],
    /** Stew thrown: s between two in round 2 and 3, and at somebody alone in the yard in round 1; s it flies, u round where it lands, damage, push, u he throws. */
    stew: { /** s he draws back first. */ winds: 0.7, every: 4.6, last: 7.5, alone: 1.5, flies: 1.15, r: 1.9, hurts: 12, throws: 3, far: 26, burn: [3, 1.5] as readonly [number, number] },
    /** s that somebody smells of it. */
    smells: 8,
    /** s he lies open once he is off his tower, or without his lid. */
    open: 6, climbs: 1.2, /** s until he is on his feet again once he is beaten; u/s he backs away, pleading. */ up: 3.2, backs: 1.32,
    walks: 3.3,
    /** What a lid lets through, and what it stands before spells alone have worn it off him; how many he has in round 3. */
    lid: { lets: 0.12, hp: 210, many: 2 },
    /** The ladle, for whoever comes too close to him on foot. */
    swing: { from: 2.5, lands: 0.55, s: 1.6, reach: 3, hurts: 14, throws: 12 },
    /** The share of his health that a blow of the troll's takes. */
    struck: 0.07,
  },
  /** The tower: storeys it comes down by, legs that hold it and how many must go, health of one, u from its middle to a leg; what falls on those under it. A glass round a leg stands that many runes of Arcane, and comes back after s. */
  tower: { storeys: 2, need: 2, hp: 36, out: 1.7, falls: 24, under: 2.8, glass: 1.2, again: 9, /** How soaked or chilled (0 to 1) a shaman is who can't hold it. */ shivers: 0.25 },
  /** Who comes, by wizards. */
  goblins: {
    gate: [4, 6, 8, 10] as readonly number[], archers: [1, 2, 3, 4] as readonly number[], shields: [1, 2, 3, 4] as readonly number[], pots: [1, 1, 1, 1] as readonly number[], shamans: [1, 1, 1, 1] as readonly number[], brutes: [1, 1, 1, 1] as readonly number[],
    /** Another lot: s between two in each round, how many, and the most there may be. s until the archers are back. */
    every: [0, 13, 19, 17] as readonly number[], lot: [2, 3, 3, 4] as readonly number[], most: [5, 7, 8, 10] as readonly number[], archersAfter: 14, brute: 0.55,
  },
  /** u from the middle of what a round is fought over that is away; s of that, and with everybody down, for the round to start over; s after it is won until the room does. */
  away: 6, down: 2.5, won: 13,
  /** On a land: u before the gate that nobody is left at behind the back of the troll in the gateway, and s they wait there till they are let past. */
  outside: 14, letIn: 1.5,
} as const;
/** `land`: out on the pass, at any of the other places the chain goes by (bell-land.ts). */
export const BELL_PHASE = { waits: 0, gate: 1, yard: 2, larder: 3, won: 4, land: 5 } as const;
interface Spot { readonly x: number; readonly y: number }
export interface BellSite {
  /** The middle of the gate, in the wall's line, and half its width; the wall runs `wide` u to either side of it. */ readonly gate: Spot; readonly gateHalf: number; readonly wide: number;
  /** The arches: two in the field, the one against the gate, the Cook's own in the yard. A link hangs `LINK` from its arch, and its hammer is beside `SPOT`. */ readonly arches: readonly Spot[];
  readonly home: Spot; readonly walls: readonly Spot[]; readonly tower: Spot; readonly larder: Spot; readonly door: Spot; readonly shamans: readonly Spot[];
  /** Where goblins come from: two beside the field, two behind the yard. */ readonly ways: readonly Spot[];
  /** u the field and the yard reach from the gate, south and north. */ readonly south: number; readonly north: number;
  /** Which link is wrapped up, for a spell to strip (GATE_ARCH), or -1. */ readonly wraps?: number;
  /** Whoever isn't of the party knocks for somebody else than the troll: four slow knocks. */ readonly four?: boolean;
}
/** From an arch: where its link hangs, where somebody stands to knock, and where the troll does to hit. */
export const LINK = { x: -1, y: 0 } as const, SPOT = { x: 0.9, y: 1.7 } as const, HITS = { x: -2.5, y: 2.9 } as const;
export const ARCHES = 4, GATE_ARCH = 2, COOKS_ARCH = 3, KNOCKERS = 2, LEGS = 4, SPLASHES = 4, BURNS = 10, LIDS = 9;
/** w.bell.state's slots. */
export const S = {
  phase: 0, t: 1, party: 2, fed: 3, line: 4, lineAt: 5, away: 6, down: 7, lotT: 8, archersT: 9,
  troll: 10, does: 11, dt: 12, arch: 13, blows: 14, after: 15, hunt: 16, calm: 17, /** Ticks until it is on its feet. */ rises: 18, hit: 19,
  cook: 20, cDoes: 21, cT: 22, lids: 23, stewT: 24, storeys: 25, lidUp: 26, swung: 27, fellAt: 28, struck: 29,
  wrapped: 30, prog: 34, by: 38, done: 42, rung: 46, calls: 50,
  knocker: 54, kDoes: 56, kT: 58, smell: 60, splash: 64, leg: 68, glass: 72, gate: 76, burn: 79, runner: 89, bare: 98,
  rush: 107, rushT: 108, rushHit: 109, pots: 110, wins: 111, shaman: 112, link: 114, said: 115, idle: 131, /** The shaman shivers. */ shivers: 133, /** The Cook is on his way to where he will plead. */ steps: 134,
  /** Out on the land: the place whose links these are, from 1 on; ticks that the troll won't come for. */ place: 135, hush: 136, size: 137,
} as const;
export const A = { hp: 0, max: 1, gate: 2, gateMax: 3, troll: 4, lid: 5, lidMax: 6, face: 7, gx: 8, gy: 9, ga: 10, gone: 11, sx: 12, sy: 16, glass: 20, bx: 24, by: 34, tx: 44, ty: 45, was: 46, far: 47, /** Where it came from. */ hx: 48, hy: 49, /** Where it stood a tick ago, and ticks that rock has held it on its way; below 0: ticks it still squeezes past. */ px: 50, py: 51, held: 52, size: 53 } as const;
/** `land`: what the pass remembers (bell-land.ts). */
export interface Bell { state: Int32Array; at: Float64Array; land: Int32Array }
export const LAND_SLOTS = 40;
export const newBell = (): Bell => ({ state: new Int32Array(S.size), at: new Float64Array(A.size), land: new Int32Array(LAND_SLOTS) });

const COOK = 'The Cook', GOBLIN = 'A goblin';
export const BELL_SAYS: readonly (readonly [who: string, text: string])[] = [
  ['', ''], [COOK, 'Knock, you lump! He comes when you knock!'], [COOK, 'Not that one! That one is by MY gate!'], [COOK, 'My gate!'], [COOK, 'Hold the tower! Hold the legs!'], [COOK, 'Ow. My soup.'],
  [COOK, 'Supper! Supper! Hey! Over here!'], [COOK, "It's THEM! They smell of supper!"], [COOK, 'My ladle! Give that back!'], [COOK, 'Lids on! Run at them!'], [COOK, 'The kitchen is closed!'], [GOBLIN, "Why isn't he coming?"], [COOK, 'Bad troll! Bad!'], [COOK, 'Easy now. Not the ladle. Please?'], [COOK, "Don't wash it off!"],
];
export const SAYS = { knock: 1, not: 2, gate: 3, legs: 4, fell: 5, supper: 6, them: 7, ladle: 8, lids: 9, closed: 10, why: 11, bad: 12, please: 13, wash: 14 } as const;
const STANDS = 3.4;

export const by = (list: readonly number[], w: World): number => list[Math.max(0, Math.min(3, w.bell!.state[S.party] - 1))];
export const stands = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && alive(w, s) && !w.bodies.downed[s];
export function say(w: World, line: number, again = false): void { const st = w.bell!.state; if (st[S.said + line] && !again) return; st[S.said + line] = 1; st[S.line] = line; st[S.lineAt] = w.clock[0]; }
export const note = (w: World, ev: number, x: number, y: number, amount = 0, who = -1): void => { w.events.push({ tick: w.clock[0], kind: 'note', who, x, y, amount, ev }); };
/** Everybody of the party who is up, nearest (x, y) first in distance; -1 with nobody. `ok`: who counts. */
export function nearest(w: World, x: number, y: number, ok: (s: number) => boolean = () => true): [number, number] {
  let s = -1, d = Infinity;
  for (let q = 0; q < MAX_SEATS; q++) if (stands(w, q) && ok(q)) { const e = len(w.bodies.x[q] - x, w.bodies.y[q] - y); if (e < d) { d = e; s = q; } }
  return [s, d];
}
export const inYard = (w: World, site: BellSite, i: number): boolean => { const y = w.bodies.y[i] - site.gate.y; return y < -0.4 && y > -site.north && Math.abs(w.bodies.x[i] - site.gate.x) < site.wide; };
/** Is body i of this fight, and not of some stop by the road? */
const ours = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && !w.trip?.stop[i];
export const goblins = (w: World, arch: number): number => { let n = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i) && w.bodies.arch[i] === arch && w.bodies.hp[i] > 0) n++; return n; };
export const isCook = (w: World, i: number): boolean => !!w.bell && i >= MAX_SEATS && w.bell.state[S.cook] === i + 1;
export const isTroll = (w: World, i: number): boolean => !!w.bell && i >= MAX_SEATS && w.bell.state[S.troll] === i + 1;
/** The gate, a leg of the tower or a link: they stand where they stand. */
export const isPlace = (w: World, i: number): boolean => i >= MAX_SEATS && (w.bodies.arch[i] === ARCH.bellGate || w.bodies.arch[i] === ARCH.bellLeg || w.bodies.arch[i] === ARCH.bellLink);
export const bellOn = (w: World): boolean => { const p = w.bell?.state[S.phase]; return p === BELL_PHASE.gate || p === BELL_PHASE.yard || p === BELL_PHASE.larder; };

/** What one of them says now. */
export function cookLine(w: World): FolkLine | undefined {
  const st = w.bell?.state;
  if (!st) return undefined;
  const on = moment(w);
  // (he only shouts once it is out of his hands)
  if (on?.name === 'takesLadle' && on.t < BELL.troll.reaches + BELL.troll.has) return undefined;
  // (nothing over his head as the troll's fist comes down on his lid)
  if (st[S.line] === SAYS.them && ((st[S.does] === TROLL.swats && st[S.hunt] === st[S.cook]) || st[S.cDoes] === COOKS.open)) return undefined;
  let line = st[S.line], key = `bell-${line}-${st[S.lineAt]}`;
  if (on?.name === 'larderEmpty') { line = on.t < 2.6 ? SAYS.supper : SAYS.bad; key = `bell-m-${line}`; }
  else if (!line || w.clock[0] - st[S.lineAt] >= T(STANDS)) return undefined;
  const [who, text] = BELL_SAYS[line], i = (line === SAYS.why ? st[S.knocker] : st[S.cook]) - 1;
  return i < 0 ? undefined : { key, who, text, body: i, at: [w.bodies.x[i], w.bodies.y[i]] };
}

// ---- the rounds ----

export const goTo = (w: World, phase: number): void => { const st = w.bell!.state; st[S.phase] = phase; st[S.t] = 0; st[S.lotT] = 0; };
const partyNow = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && (here(w, s) || !w.wilds)) n++; return Math.max(1, n); };
export const BEATS = ['gateFalls', 'larderEmpty', 'sitsDown', 'kitchenShut', 'takesLadle'] as const;
/** Everything stops for body `i`, if it can. */
export function stops(w: World, name: MomentName, i: number): boolean { const [s] = nearest(w, w.bodies.x[i], w.bodies.y[i]); return i >= 0 && s >= 0 && momentNow(w, name, i, s); }
export function calls(w: World, arch: number, at: Spot, k = 0, o: Parameters<typeof spawnEnemy>[4] = {}): number { return spawnEnemy(w, arch, at.x + ((k % 3) - 1) * 1.1, at.y + Math.floor(k / 3) * 1.1, { face: 0.25, ...o }); }
/** u from the gate that everybody of this fight is within. */
const WITHIN = 62;
export function wipe(w: World, site: BellSite): void { const b = w.bodies; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i) && (!w.trip || len(b.x[i] - site.gate.x, b.y[i] - site.gate.y) < WITHIN)) b.kind[i] = KIND.none; }

/** Everything as phase `p` begins with. `fresh`: his wounds are healed too, and the troll has had its supper or not. */
export function setBell(w: World, site: BellSite, p: number, fresh?: { fed: boolean }): void {
  const { state: st, at } = w.bell!, share = at[A.max] && !fresh ? at[A.hp] / at[A.max] : 1, fed = fresh ? +fresh.fed : st[S.fed], wins = st[S.wins];
  wipe(w, site); st.fill(0); at.fill(0);
  st[S.fed] = fed; st[S.wins] = wins; st[S.party] = partyNow(w);
  at[A.max] = BELL.cook.hp * by(BELL.party, w); at[A.hp] = at[A.max] * Math.min(share, BELL.cook.left[p] ?? 1);
  at[A.gateMax] = BELL.gate.hp * by(BELL.party, w); at[A.gate] = p <= BELL_PHASE.gate ? at[A.gateMax] : 0;
  st.fill(-1, S.by, S.by + ARCHES); st[S.wrapped + GATE_ARCH] = p <= BELL_PHASE.gate ? 1 : 0;
  if (fresh) momentAgain(w, BEATS);
  goTo(w, p);
  setTroll(w, site, p, !!fresh); setCook(w, site, p);
  const g = BELL.goblins, [ax, ay] = [site.arches[0].x, site.arches[0].y];
  if (p <= BELL_PHASE.gate) {
    // (two of them stand about by the arch, and learn what the troll does to whoever does)
    for (let k = 0; k < by(g.gate, w); k++) { const i = calls(w, ARCH.swarmer, k < 2 ? { x: ax + LINK.x - 0.2 + k * 1.3, y: ay + 2.4 + k * 0.5 } : { x: site.gate.x - 4 + (k % 4) * 2.6, y: site.gate.y + 6 + (k >> 2) * 1.6 }); if (k < 2) st[S.idle + k] = i + 1; }
  } else if (p === BELL_PHASE.yard) yard(w, site);
  else if (p === BELL_PHASE.larder) larder(w, site);
  tickPlace(w, site);
}
function yard(w: World, site: BellSite): void {
  const g = BELL.goblins, t = site.tower;
  for (let k = 0; k < by(g.shields, w); k++) calls(w, ARCH.shieldbearer, { x: t.x + (k % 2 ? 3.4 : -3.4) * (1 + (k >> 1) * 0.5), y: t.y + 4 });
  for (let k = 0; k < by(g.pots, w); k++) calls(w, ARCH.firepot, { x: t.x - 2.4 + k * 2.4, y: t.y - 5 });
}
function larder(w: World, site: BellSite): void {
  const st = w.bell!.state;
  if (st[S.fed]) lidsRun(w, site);
  else for (let k = 0; k < by(BELL.goblins.brutes, w); k++) calls(w, ARCH.brute, { x: site.arches[COOKS_ARCH].x - 2 - k * 2.4, y: site.arches[COOKS_ARCH].y + 4 }, 1, { dmg: BELL.goblins.brute, hpMult: 0.7 });
}
/** Whoever has come or gone counts from the next round on; the Cook keeps the share of his health he has. */
function recount(w: World): void { const { state: st, at } = w.bell!, was = by(BELL.party, w); st[S.party] = partyNow(w); const k = by(BELL.party, w) / was; at[A.max] *= k; at[A.hp] *= k; }
export function gateFalls(w: World, site: BellSite, byTroll: boolean): void {
  const { state: st, at } = w.bell!;
  at[A.gate] = 0; recount(w); goTo(w, BELL_PHASE.yard);
  note(w, EV.bellGateFalls, site.gate.x, site.gate.y); say(w, SAYS.gate);
  for (let k = 0; k < KNOCKERS; k++) st[S.knocker + k] = 0;
  tickPlace(w, site); yard(w, site); legsUp(w, site); trollGoesIn(w);
  if (byTroll) stops(w, 'gateFalls', trollAt(w));
}
/** A third of him has gone: the troll comes out of the larder, and nobody it cares about is knocking. */
export function larderEmpty(w: World, site: BellSite): void {
  const st = w.bell!.state;
  recount(w); goTo(w, BELL_PHASE.larder);
  // (the tower's people go, but whoever is about stays about)
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i) && (w.bodies.arch[i] === ARCH.bellLeg || w.bodies.arch[i] === ARCH.shaman)) w.bodies.kind[i] = KIND.none;
  st.fill(0, S.leg, S.leg + LEGS);
  setTroll(w, site, BELL_PHASE.larder); cookStands(w, site); larder(w, site);
  stops(w, 'larderEmpty', trollAt(w));
}
export function won(w: World): void {
  const st = w.bell!.state, b = w.bodies, i = st[S.cook] - 1;
  goTo(w, BELL_PHASE.won); st[S.wins]++;
  cookFalls(w); clearBurns(w); st.fill(0, S.smell, S.smell + MAX_SEATS); st.fill(0, S.splash, S.splash + SPLASHES);
  for (let q = MAX_SEATS; q < MAX_BODIES; q++) if (ours(w, q)) b.burn[q] = 0;
  raise(w); forgetFalls(w); say(w, SAYS.closed);
  stops(w, 'kitchenShut', i);
}
const raise = (w: World): void => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.downed[s]) getUp(w, s, 1); };

/** The gate is a wall of the place's own until it breaks, with bodies in it for spells to meet; the wrapped link has one too. */
function tickPlace(w: World, site: BellSite): void {
  const { state: st, at } = w.bell!, b = w.bodies, wl = w.walls, up = at[A.gate] > 0, y = site.gate.y, x1 = site.gate.x - site.gateHalf, x2 = site.gate.x + site.gateHalf;
  let have = -1, free = -1;
  for (let k = MAX_WALLS - 1; k >= 0; k--) { if (wl.type[k] === WALL.rock && wl.owner[k] === TERRAIN && wl.x1[k] === x1 && wl.y1[k] === y) have = k; else if (free < 0 && !wl.type[k] && !(wl.charge[k] > 0)) free = k; }
  if (!up && have >= 0) wl.type[have] = WALL.none;
  if (up && have < 0 && free >= 0) { wl.type[free] = WALL.rock; wl.owner[free] = TERRAIN; wl.born[free] = w.clock[0]; wl.hp[free] = wl.maxHp[free] = 1; wl.x1[free] = x1; wl.x2[free] = x2; wl.y1[free] = wl.y2[free] = y; wl.els.fill(0, free * N_EL, (free + 1) * N_EL); }
  for (let k = 0; k < 3; k++) {
    let i = st[S.gate + k] - 1;
    if (!up) { if (i >= 0) b.kind[i] = KIND.none; st[S.gate + k] = 0; continue; }
    if (i < 0) { i = spawnEnemy(w, ARCH.bellGate, site.gate.x + (k - 1) * site.gateHalf * 0.66, y + 0.2, { hp: 9999 }); st[S.gate + k] = i + 1; if (i < 0) continue; }
    // (a wide spell meets all three, and counts once)
    const lost = b.maxHp[i] - b.hp[i];
    b.hp[i] = b.maxHp[i];
    if (lost > at[A.far]) at[A.far] = lost;
  }
  if (up && at[A.far] > 0) at[A.gate] = Math.max(1, at[A.gate] - at[A.far]);
  at[A.far] = 0;
}

/** Those who go where they are wanted: at the hammers, round the Cook, and home once it is over. Undefined: it fights. */
export function bellRest(w: World, site: BellSite, i: number): Rest | undefined {
  const st = w.bell?.state, b = w.bodies;
  if (!st || st[S.phase] === BELL_PHASE.waits || (w.trip && !ours(w, i))) return undefined;
  if (st[S.phase] === BELL_PHASE.won) return [site.gate.x + ((i % 3) - 1) * 1.4, site.gate.y + (b.y[i] < site.gate.y + 1 ? 3 : site.south + 20), 0.9];
  for (let k = 0; k < KNOCKERS; k++) if (st[S.knocker + k] === i + 1) {
    const a = site.arches[k], away = st[S.kDoes + k] === 2;
    // (he knows what comes, and gets clear of it)
    return away ? [a.x + (k ? 6 : -5.5), a.y + (k ? -5 : 5.5), 1.25] : [a.x + SPOT.x, a.y + SPOT.y, 1.2];
  }
  if (b.arch[i] === ARCH.shieldbearer && st[S.phase] === BELL_PHASE.yard) {
    // round the tower, and at whoever comes up to it
    const t = site.tower, [s, d] = nearest(w, t.x, t.y);
    if (s < 0 || d < 7.5) return undefined;
    const out = atan2Turns(b.y[s] - t.y, b.x[s] - t.x) + ((i % 4) - 1.5) * 0.09;
    return [t.x + cosTurns(out) * 3.6, t.y + sinTurns(out) * 3.6, 1.1, out];
  }
  for (let k = 0; k < 2; k++) if (st[S.idle + k] === i + 1) {
    // (until somebody comes at them, or the troll has been)
    if (b.hp[i] < b.maxHp[i] || nearest(w, b.x[i], b.y[i])[1] < 3.5) { st[S.idle + k] = 0; break; }
    return [site.arches[0].x + LINK.x - 0.2 + k * 1.3, site.arches[0].y + 2.4 + k * 0.5, 0.8];
  }
  if (b.arch[i] === ARCH.brute && st[S.phase] === BELL_PHASE.larder && st[S.cook]) {
    // between him and whoever comes for him
    const c = st[S.cook] - 1, [s, d] = nearest(w, b.x[i], b.y[i]);
    if (s < 0 || d < 5) return undefined;
    const dx = b.x[s] - b.x[c], dy = b.y[s] - b.y[c], l = len(dx, dy) || 1;
    return [b.x[c] + (dx / l) * 2.6, b.y[c] + (dy / l) * 2.6, 1.7];
  }
  return undefined;
}
/** Where an archer on the wall and a shaman at the tower keep to. */
export function bellPost(w: World, site: BellSite, i: number): [number, number] | undefined {
  const st = w.bell!.state, b = w.bodies;
  for (let k = 0; k < 2; k++) if (st[S.shaman + k] === i + 1) return [site.shamans[k].x, site.shamans[k].y];
  if (b.arch[i] !== ARCH.caster) return undefined;
  let to = site.walls[0], d = Infinity;
  for (const p of site.walls) { const e = len(p.x - b.x[i], p.y - b.y[i]); if (e < d) { d = e; to = p; } }
  return [to.x, to.y];
}

/** More of them, from out of sight; and archers back on the wall. */
function lots(w: World, site: BellSite): void {
  const st = w.bell!.state, p = st[S.phase], g = BELL.goblins;
  if (p === BELL_PHASE.gate) {
    if (goblins(w, ARCH.caster)) st[S.archersT] = 0;
    else if (++st[S.archersT] >= T(g.archersAfter) || st[S.t] <= 1) { st[S.archersT] = 0; for (let k = 0; k < by(g.archers, w); k++) { const q = site.walls[k % 4]; spawnEnemy(w, ARCH.caster, q.x, q.y, { face: 0.25 }); } }
  }
  if (p === BELL_PHASE.larder && st[S.fed]) return;
  if (++st[S.lotT] < T(g.every[p])) return;
  st[S.lotT] = 0;
  const way = p === BELL_PHASE.gate ? 0 : 2, n = Math.min(by(g.lot, w), by(g.most, w) - goblins(w, ARCH.swarmer));
  for (let k = 0; k < n; k++) calls(w, ARCH.swarmer, site.ways[way + (k % 2)], k >> 1);
}

/** Whoever has got into the larder while the troll is at its supper there comes out by the door, faster than they went in. */
function atSupper(w: World, site: BellSite): void {
  const st = w.bell!.state, b = w.bodies;
  if (st[S.phase] !== BELL_PHASE.yard || trollAt(w) >= 0 || st[S.t] % T(1.2)) return;
  for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s) && Math.abs(b.x[s] - site.larder.x) < 4.5 && b.y[s] < site.door.y - 2 && b.y[s] > site.larder.y - 8) {
    strike(w, st[S.cook] - 1, s, BELL.troll.swat.hurts, 0, 0, 1);
    b.x[s] = site.door.x; b.y[s] = site.door.y; b.kx[s] = 0; b.ky[s] = 9;
    note(w, EV.trollHits, site.door.x, site.door.y, 1);
  }
}

/** Once a tick. True on the tick the room should begin again. */
export function tickBell(w: World, site: BellSite): boolean {
  const { state: st, at } = w.bell!, b = w.bodies;
  st[S.t]++;
  tickPlace(w, site);
  let up = false, near = false, out = false, played = false, rises = false;
  for (let s = 0; s < MAX_SEATS; s++) { rises ||= !!b.downed[s] && risesAlone(w, s); played ||= here(w, s); }
  // (whoever has left doesn't count, unless nobody is at the keys at all)
  for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s) && (!played || here(w, s))) {
    up = true;
    const x = Math.abs(b.x[s] - site.gate.x), y = b.y[s] - site.gate.y;
    if (x < site.wide + 8 && y > -site.north - 8 && y < (st[S.phase] === BELL_PHASE.gate ? site.south + 6 : st[S.phase] === BELL_PHASE.larder && st[S.fed] ? 2 : 9)) near = true;
    if (x < site.wide && y < site.south - 8) out = true;
  }
  if (st[S.phase] === BELL_PHASE.waits) { tickTroll(w, site); tickCook(w, site); if (out) { recount(w); goTo(w, BELL_PHASE.gate); say(w, SAYS.knock); } return false; }
  if (st[S.phase] === BELL_PHASE.won) {
    tickTroll(w, site); tickCook(w, site);
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i) && !isPlace(w, i) && b.y[i] > site.gate.y + site.south - 6) b.kind[i] = KIND.none;
    return st[S.t] > T(BELL.won);
  }
  st[S.away] = near || !up ? 0 : st[S.away] + 1; st[S.down] = !w.trip && (allDown(w) || (!up && !rises)) ? st[S.down] + 1 : 0;
  if (w.trip) {
    // (out on the land whoever leaves has left: bell-land.ts keeps the round. But with the troll in the only way in, those who come up to it are let past)
    const waits = [0, 1, 2, 3].filter((s) => st[S.phase] === BELL_PHASE.larder && st[S.fed] && stands(w, s) && b.y[s] > site.gate.y && len(b.x[s] - site.gate.x, b.y[s] - site.gate.y) < BELL.outside);
    st[S.away] = waits.length ? st[S.away] + 1 : 0;
    if (st[S.away] > T(BELL.letIn)) { st[S.away] = 0; for (const s of waits) { b.x[s] = site.gate.x + (s - 1.5) * 1.5; b.y[s] = site.gate.y - 3.5; b.kx[s] = b.ky[s] = 0; } }
  } else if (st[S.down] > T(BELL.down) || st[S.away] > T(BELL.away)) {
    const p = st[S.phase], all = st[S.down] > 0, shut = p === BELL_PHASE.larder && !!st[S.fed];
    // whoever fell gets up where the round begins, not among those who are laid out anew; or by those who walked off
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.downed[s]) {
      const [q] = all ? [-1] : nearest(w, b.x[s], b.y[s]);
      b.x[s] = q >= 0 ? b.x[q] + 0.9 * (s - q) : site.gate.x + (s - 1.5) * 1.5; b.y[s] = q >= 0 ? b.y[q] : site.gate.y + (p === BELL_PHASE.gate ? site.south - 5 : shut ? -3.5 : 3.5);
    }
    // (the troll will sit in the only way in)
    if (shut) for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.kind[s] === KIND.wizard && !inYard(w, site, s)) { b.x[s] = site.gate.x + (s - 1.5) * 1.5; b.y[s] = site.gate.y - 3.5; b.kx[s] = b.ky[s] = 0; }
    raise(w); forgetFalls(w); setBell(w, site, p);
    return false;
  }
  // (friends who leave take their share of the fight with them)
  if (played && st[S.t] % T(1) === 0 && partyNow(w) < st[S.party]) recount(w);
  tickArches(w, site); wraps(w, site); lots(w, site);
  tickTroll(w, site); tickCook(w, site); atSupper(w, site);
  for (let s = 0; s < MAX_SEATS; s++) if (st[S.smell + s]) { st[S.smell + s]--; if (b.downed[s]) st[S.smell + s] = 0; else if (b.wet[s] > 0) { st[S.smell + s] = 0; note(w, EV.bellWashed, b.x[s], b.y[s], 0, s); say(w, SAYS.wash); } }
  if (st[S.phase] === BELL_PHASE.gate && at[A.gate] > 0 && at[A.gate] <= 1) gateFalls(w, site, false);
  return false;
}
/** Body i's slot has somebody new in it. */
export function bellForgets(w: World, i: number): void {
  const st = w.bell?.state;
  if (!st) return;
  for (const [from, n] of [[S.troll, 1], [S.cook, 1], [S.knocker, KNOCKERS], [S.leg, LEGS], [S.gate, 3], [S.runner, LIDS], [S.shaman, 2], [S.link, 1], [S.idle, 2]]) for (let k = 0; k < n; k++) if (st[from + k] === i + 1) st[from + k] = 0;
}
