/**
 * How the small wild animals of the generated lands live (drawn by wildlife.ts): who is out at which hour and on which ground, what sends
 * them off, and what draws them in. Only the look: each player's own picture moves them, nothing stops at them and nothing can hurt
 * them. They are gone before a spell reaches them, and come back once it has been quiet for a while. Nobody vanishes or turns up in sight.
 * x and y are the sim's u, `h` u over the ground. why: design/2027-01-02-wild-animals-you-cannot-hurt
 */
import { HOUR } from '@wizard-sim/sim';

export type Land = '' | 'chalk' | 'pass';
/** What one does over and over where it stands: the move, how often against the others, and the least and most s it keeps at it. */
type Idle = readonly [string, number, number, number];
/**
 * `out`: how likely it is about, by the hour (day.ts HOUR): pairs of hour and weight, straight lines between. `lands`: where. `under`: the
 * share of the ground's sky that trees may take, least and most. `many`: in a group. `young`: whether one of three or more is a little one.
 * `shy`: u from a wizard at which it runs; `wary`: and at which it stops and looks. `walk`, `run`: u/s. `hops`: it covers ground only in the
 * middle half of its walk's round. `roam`: u from home. `idles`, and `fond`: what it does where somebody has healed. `curls`: a wizard makes
 * it a ball, not run. `flies`: it leaves through the air. `perches`: it lives on a stone and not on the grass. `start`: a leap it runs off with.
 * `goes`: every so often (s) it sets out for a place `far` u off, across the picture if it can, by `move` at `pace` u/s: so long (s) at a
 * time, and between them `rest` s of looking about. `visits`: a bird stays somewhere so long (s), then flies `on` (how likely) to another
 * place near by, or else out of the picture, and is back after so many s.
 */
export interface Wild {
  out: readonly (readonly [number, number])[]; lands: readonly Land[]; under: readonly [number, number]; many: readonly [number, number]; young?: boolean;
  shy: number; wary: number; walk: number; run: number; hops?: boolean; roam: number; turns: number;
  idles: readonly Idle[]; fond: readonly Idle[]; curls?: boolean; flies?: boolean; perches?: boolean; start?: string;
  goes?: Goes; visits?: { stays: readonly [number, number]; on: number; back: readonly [number, number] };
}
interface Goes { every: readonly [number, number]; far: readonly [number, number]; move: string; pace: number; dash: readonly [number, number]; rest: readonly [number, number]; stop: readonly string[] }
const DAY = [[HOUR.dark + 0.5, 0], [HOUR.sunrise, 1], [HOUR.gold, 0.9], [HOUR.storm, 0.5], [HOUR.clear, 0.9], [HOUR.sunset, 0.8], [HOUR.dusk - 0.4, 0]] as const;
const EDGES = [[HOUR.night, 0.15], [HOUR.dark, 0.6], [HOUR.sunrise, 1], [HOUR.gold, 0.55], [HOUR.storm, 0.35], [HOUR.clear, 0.55], [HOUR.sunset, 1], [HOUR.dusk, 0.6], [HOUR.late, 0.15]] as const;
const NIGHT = [[HOUR.night, 1], [HOUR.dark, 1], [HOUR.sunrise - 0.2, 0], [HOUR.sunset + 0.4, 0], [HOUR.dusk, 1], [HOUR.late, 1]] as const;
const part = (of: readonly (readonly [number, number])[], k: number) => of.map(([h, w]) => [h, w * k] as const);
const RABBIT = { out: EDGES, under: [0, 0.5], many: [2, 4], young: true, shy: 6, wary: 9.5, walk: 1.5, run: 9.5, hops: true, roam: 4.5, turns: 9, idles: [['nibble', 6, 4, 9], ['stand', 2, 2, 5], ['wash', 1.5, 3, 5], ['alert', 1, 2, 3.5]], goes: { every: [14, 38], far: [18, 34], move: 'bound', pace: 4, dash: [1.4, 3.6], rest: [0.5, 1.8], stop: ['alert', 'stand', 'nibble'] }, fond: [['nibble', 6, 4, 8], ['lie', 3, 7, 12], ['wash', 2, 3, 5]] } as const;
const BIRD = { out: DAY, under: [0, 0.75], many: [3, 6], shy: 5, wary: 0, walk: 1.5, run: 10, hops: true, roam: 2.8, turns: 12, flies: true, visits: { stays: [9, 24], on: 0.55, back: [3, 12] }, idles: [['peck', 5, 2, 5], ['stand', 2, 1, 3], ['worm', 1.5, 4, 4], ['sing', 1.5, 3, 7]], fond: [['peck', 4, 2, 4], ['stand', 3, 1.5, 4]] } as const;
export const WILD = {
  rabbit: { ...RABBIT, lands: ['', 'chalk'] },
  hare: { ...RABBIT, lands: ['pass'], many: [1, 3], out: part(EDGES, 1.3) },
  robin: { ...BIRD, lands: ['', 'chalk'], many: [2, 4], idles: [['worm', 4, 4, 4], ['peck', 2, 2, 4], ['stand', 2, 1, 3], ['sing', 2, 3, 7]] },
  tit: { ...BIRD, lands: ['', 'chalk'] },
  finch: { ...BIRD, lands: ['pass'], many: [3, 6], out: part(DAY, 0.7) },
  squirrel: { ...RABBIT, lands: [''], out: part(DAY, 0.7), under: [0.3, 1], many: [1, 2], young: false, shy: 6.5, walk: 1.8, run: 8, idles: [['nibble', 5, 4, 8], ['stand', 2, 1.5, 3], ['alert', 1, 1.5, 3]], goes: { every: [10, 28], far: [12, 26], move: 'run', pace: 5, dash: [0.7, 1.8], rest: [0.4, 1.6], stop: ['alert', 'stand'] }, fond: [['nibble', 5, 4, 8], ['stand', 1, 2, 3]] },
  hedgehog: { out: NIGHT, lands: ['', 'chalk'], under: [0, 1], many: [1, 2], shy: 3.2, wary: 0, walk: 0.75, run: 2.6, roam: 6, turns: 4, curls: true, goes: { every: [10, 25], far: [9, 16], move: 'walk', pace: 0.9, dash: [4, 8], rest: [0.8, 2.5], stop: ['stand'] }, idles: [['stand', 3, 2, 5]], fond: [['stand', 3, 3, 6]] },
  fox: { out: part(NIGHT, 0.55), lands: ['', 'chalk', 'pass'], under: [0, 1], many: [1, 1], shy: 9, wary: 14, walk: 1.9, run: 9.5, roam: 10, turns: 5, idles: [['stand', 3, 2, 4], ['sniff', 3, 2.5, 5], ['sit', 2, 5, 9]], goes: { every: [10, 26], far: [20, 36], move: 'run', pace: 3.7, dash: [2, 4.5], rest: [0.8, 2.6], stop: ['stand', 'sniff'] }, fond: [['sit', 4, 6, 10], ['sniff', 2, 2.5, 5]] },
  owl: { out: part(NIGHT, 0.5), lands: ['', 'chalk'], under: [0, 1], many: [1, 1], shy: 4.5, wary: 0, walk: 1, run: 7.5, roam: 0, turns: 5, flies: true, perches: true, visits: { stays: [20, 45], on: 0, back: [8, 20] }, idles: [['stand', 4, 3, 6], ['look', 3, 3, 5]], fond: [['stand', 1, 3, 6]] },
  doe: { out: part(EDGES, 0.3), lands: ['', 'chalk'], under: [0, 0.8], many: [1, 2], shy: 8, wary: 13, walk: 2.2, run: 9.4, roam: 9, turns: 3.4, start: 'leap', goes: { every: [25, 60], far: [16, 28], move: 'walk', pace: 2.2, dash: [4, 8], rest: [1, 3], stop: ['stand'] }, idles: [['graze', 6, 8, 16], ['stand', 3, 4, 8]], fond: [['graze', 4, 6, 12], ['stand', 2, 4, 7]] },
} satisfies Record<string, Wild>;
export type WildKind = keyof typeof WILD;
export const wild = (kind: WildKind): Wild => WILD[kind];

/** s of quiet before one comes back, least and most; u round a wizard's fight (a foe who is up) that it keeps away from; u from which it hears somebody heal; s it stays on when that has ended; u round the place where they gather. */
export const WARY = { back: [14, 26], foes: 15, hears: 26, stays: 7, ring: [1.1, 2.9] } as const;
/** A wizard who has stood still for so long (s) is let this much nearer. */
const STILL = { after: 2.5, near: 0.5 } as const;
/** One that was near when somebody healed minds no wizard who stands, for `s` s on, and one who walks only from `near` u. */
const TAME = { s: 30, near: 1.3 } as const;
/** u off a place near by that a bird flies to, u from its den that it keeps within, how likely it is a stone to sit on, and u it flies over the ground on the way. */
const FLIT = { far: [6, 17], den: 24, stone: 0.4, high: 3.4 } as const;
/** u/s a bird climbs, and u it has to climb to be out of the picture. */
const CLIMB = 4.6, UP = 13;
/** u side of the squares of land that each hold one group or none, and how many of them hold one, where every weight is 1. */
export const SQUARE = 14;
const LIVED_IN = 0.62;

const between = ([a, z]: readonly [number, number], rnd: () => number): number => a + (z - a) * rnd();
export const dice = (x: number, y: number, n = 0): number => { const s = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453; return s - Math.floor(s); };
/** How likely one is about at an hour, 0 to 1. */
export function outAt(K: Wild, hour: number): number {
  const o = K.out; if (hour <= o[0][0]) return o[0][1];
  for (let i = 1; i < o.length; i++) if (hour <= o[i][0]) { const [a, p] = o[i - 1], [b, q] = o[i]; return p + ((q - p) * (hour - a)) / (b - a || 1); }
  return o[o.length - 1][1];
}
/** Who lives in a square of the land at an hour, if anybody: the same for everybody who looks. `shade`: how much of the sky the trees take there; `perch`: whether there is a stone to sit on. */
export function lives(i: number, j: number, hour: number, land: Land, shade: number, perch: boolean): WildKind | null {
  // (each kind throws its own die, so that one that stops being about leaves the others where they were)
  let best: WildKind | null = null, least = LIVED_IN;
  for (const [n, kind] of (Object.keys(WILD) as WildKind[]).entries()) {
    const K = wild(kind); if (!K.lands.includes(land) || shade < K.under[0] || shade > K.under[1] || (K.perches && !perch)) continue;
    const w = outAt(K, hour); if (w <= 0) continue;
    const d = (dice(i, j, n + 1) * 2.2) / w; if (d < least) { least = d; best = kind; }
  }
  return best;
}

/** calm: about its own business; travels: on its way somewhere over the ground, flits: through the air; departs: a bird off for a while; looks: has seen somebody; flees; gone: out of the picture; comes: on its way back; drawn: to where somebody healed. */
export type Doing = 'calm' | 'travels' | 'flits' | 'departs' | 'looks' | 'flees' | 'gone' | 'comes' | 'drawn';
export interface Critter { kind: WildKind; home: [number, number]; x: number; y: number; h: number; face: number; size: number; doing: Doing; move: string; /** s of the move so far, and left of it */ at: number; left: number; to: [number, number] | null; /** s it has done this */ t: number; /** s till it may come back */ away: number; from: [number, number]; steer: number; steerLeft: number; pace: number; late: number; /** s it still trusts wizards */ tame: number; /** where its group lives, whatever place it keeps to now */ den: [number, number]; /** s till it goes somewhere else, and where, if another has chosen */ plan: number; next: Spot | null; /** u over the ground of what it stands on */ floor: number }
/** A place to go to: x, y and how high it is to stand on. */
export type Spot = readonly [number, number, number];
export const critter = (kind: WildKind, x: number, y: number, size = 1, rnd: () => number = Math.random): Critter => ({ kind, home: [x, y], x, y, h: 0, face: rnd() * Math.PI * 2, size, doing: 'calm', move: wild(kind).idles[0][0], at: 0, left: rnd() * 3, to: null, t: 0, away: 0, from: [x, y], steer: 0, steerLeft: 0, pace: 0, late: 0, tame: 0, den: [x, y], plan: between(wild(kind).goes?.every ?? wild(kind).visits?.stays ?? [1e9, 1e9], rnd) * rnd(), next: null, floor: 0 });

/** What is round them this frame. `scares`: where a spell or a blow fell, and u it is heard. `lures`: where somebody heals. `free`: open ground to stand on. `seen`: whether a point is in the picture, or nearly. `lengths`: s of a move. */
export interface Around {
  wizards: readonly { x: number; y: number; still: number }[]; foes: readonly (readonly [number, number])[];
  scares: readonly { x: number; y: number; r: number }[]; lures: readonly { x: number; y: number }[];
  free: (x: number, y: number) => boolean; /** wild ground, off the roads and away from houses, where a journey or a flight may end */ wild?: (x: number, y: number) => boolean; seen: (x: number, y: number, h?: number) => boolean; lengths: Record<string, number>; rnd?: () => number; /** everybody, so that no two settle on one spot */ all?: readonly Critter[]; /** its own group, which goes with it */ band?: readonly Critter[]; /** stones to sit on */ stones?: readonly Spot[];
}

const turnOf = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
function goes(a: Critter, doing: Doing, move: string, left = 0): void { a.doing = doing; a.t = 0; plays(a, move, left); }
function plays(a: Critter, move: string, left = 0): void { if (a.move !== move) { a.move = move; a.at = 0; } a.left = left; }

/** What frightens it now, or null: the nearest of them. */
function fright(a: Critter, K: Wild, w: Around): { x: number; y: number; wizard: boolean } | null {
  let best: { x: number; y: number; wizard: boolean } | null = null, near = Infinity;
  const say = (x: number, y: number, r: number, wizard = false): void => { const d = Math.hypot(a.x - x, a.y - y); if (d < r && d < near) { near = d; best = { x, y, wizard }; } };
  for (const s of w.scares) say(s.x, s.y, s.r);
  for (const f of w.foes) say(f[0], f[1], WARY.foes);
  // (one on the wing looks where it lands, not at who walks under it)
  const on = K.flies && a.to && (a.doing === 'comes' || a.doing === 'flits') ? a.to : null;
  // (and one on its way up and off minds nobody under it)
  if (!best && !(a.doing === 'departs' && a.h > 1)) for (const z of w.wizards) if (!on || Math.hypot(on[0] - z.x, on[1] - z.y) < K.shy) say(z.x, z.y, a.tame > 0 ? (z.still > 0.3 ? 0 : TAME.near) : K.shy * (z.still > STILL.after ? STILL.near : 1), true);
  return best;
}
/** The way nearest to `want` that has room ahead. */
function wayOn(a: Critter, want: number, far: number, free: Around['free']): number {
  let best = want, most = -1;
  for (const off of [0, 0.45, -0.45, 0.9, -0.9, 1.5, -1.5, 2.2, -2.2]) {
    let r = 0.3; while (r < far && free(a.x + Math.cos(want + off) * r, a.y + Math.sin(want + off) * r)) r += 0.4;
    const good = Math.min(r, far) * (1 - 0.16 * Math.abs(off)); if (good > most + 1e-6) { most = good; best = want + off; }
  }
  return best;
}
function pick(a: Critter, of: readonly Idle[], w: Around, rnd: () => number): void {
  let k = rnd() * of.reduce((s, [, n]) => s + n, 0), i = 0; while (i < of.length - 1 && (k -= of[i][1]) > 0) i++;
  const [move, , least, most] = of[i], whole = w.lengths[move] || 1;
  plays(a, move, Math.max(1, Math.round((least + (most - least) * rnd()) / whole)) * whole);
}
/** Goes `pace` u/s the way it faces, turning towards `want`, over ground it can stand on. Whether it got on. */
function steps(a: Critter, K: Wild, want: number, pace: number, dt: number, free: Around['free']): boolean {
  const off = turnOf(want - a.face), turn = K.turns * (a.doing === 'flees' ? 1.8 : 1) * dt;
  a.face += Math.max(-turn, Math.min(turn, off));
  const go = pace * Math.max(0.1, Math.cos(Math.min(1.5, Math.abs(off)))) * dt, x = a.x + Math.cos(a.face) * go, y = a.y + Math.sin(a.face) * go;
  a.pace = pace;
  // (one that finds itself where it can't stand may walk off it)
  if (K.flies || free(x, y) || !free(a.x, a.y)) { a.x = x; a.y = y; return true; }
  a.steerLeft = 0; return false;
}

/** Its next `dt` s. */
export function lives1(a: Critter, dt: number, w: Around): void {
  const K = wild(a.kind), rnd = w.rnd ?? Math.random;
  a.t += dt; a.at += dt; a.left -= dt; a.steerLeft -= dt; a.pace = 0;
  a.tame = lureNear(a, w) ? TAME.s : a.tame - dt;
  const why = a.doing === 'gone' ? null : fright(a, K, w);
  if (why) {
    if (!why.wizard) a.tame = 0;
    if (why.wizard && K.curls) { a.to = null; if (a.move !== 'curl') goes(a, 'looks', 'curl'); a.left = 1.6; return; }
    a.from = [why.x, why.y];
    if (a.doing !== 'flees') {
      // (a group doesn't start as one)
      if (a.late <= 0) a.late = 0.02 + 0.28 * rnd(); a.late -= dt;
      if (a.late <= 0) { a.late = 0; a.to = null; a.next = null; a.floor = 0; a.steerLeft = 0; goes(a, 'flees', K.flies ? 'fly' : K.start && rnd() < 0.4 ? K.start : 'run', K.start ? w.lengths[K.start] ?? 0 : 0); }
    } else a.t = Math.min(a.t, 1);
  } else a.late = 0;
  switch (a.doing) {
    case 'travels': return travels(a, K, dt, w, rnd);
    case 'flits': return flits(a, K, dt, w);
    case 'departs': case 'flees': return flees(a, K, dt, w, rnd);
    case 'gone': return waits(a, K, dt, w, rnd);
    case 'comes': return comes(a, K, dt, w);
    case 'drawn': return drawn(a, K, dt, w, rnd);
    default: return calm(a, K, dt, w, rnd);
  }
}

function flees(a: Critter, K: Wild, dt: number, w: Around, rnd: () => number): void {
  if (a.move === K.start && a.left <= 0) plays(a, 'run');
  const away = Math.atan2(a.y - a.from[1], a.x - a.from[0]);
  if (K.flies) {
    if (a.steerLeft <= 0) { a.steer = away + (rnd() - 0.5) * 1.1; a.steerLeft = 9; }
    a.h = Math.min(UP, a.h + CLIMB * Math.min(1, 0.35 + a.t) * dt); steps(a, K, a.steer, K.run * Math.min(1, 0.3 + a.t * 1.4), dt, w.free);
    if (a.t > 0.8 && !w.seen(a.x, a.y, a.h)) leaves(a, rnd);
    return;
  }
  // (a hare doubles back and forth as it goes)
  if (a.steerLeft <= 0) { a.steer = wayOn(a, away + (K.hops ? (rnd() - 0.5) * 1.5 : 0), 5, w.free); a.steerLeft = K.hops ? 0.35 + 0.3 * rnd() : 0.5; }
  steps(a, K, a.steer, K.run, dt, w.free);
  if (a.t > 0.6 && !w.seen(a.x, a.y)) leaves(a, rnd);
  else if (a.t > 4.5) { a.to = null; goes(a, 'calm', 'stand', 1 + rnd()); }   // (far enough, and still in the picture)
}
function leaves(a: Critter, rnd: () => number): void { a.to = null; a.h = a.floor = 0; a.away = between((a.doing === 'departs' && wild(a.kind).visits?.back) || WARY.back, rnd); goes(a, 'gone', 'stand'); }

/** Out of sight: till it has been quiet round its home for long enough, or somebody heals near by. */
function waits(a: Critter, K: Wild, dt: number, w: Around, rnd: () => number): void {
  const [hx, hy] = a.home, by = (x: number, y: number, r: number): boolean => Math.hypot(x - hx, y - hy) < r;
  if (w.scares.some((s) => by(s.x, s.y, s.r + 6)) || w.foes.some((f) => by(f[0], f[1], WARY.foes + 4))) { a.away = Math.max(a.away, WARY.back[0]); return; }
  const lure = w.lures.find((l) => by(l.x, l.y, WARY.hears));
  a.away -= lure ? dt * 8 : dt;
  if (a.away > 0) return;
  // (a bird comes back to another place than it left, in the picture if there is one)
  if (K.visits && !K.perches && !lure) { const to = landing(a, w, rnd, a.den, [0, FLIT.den * 0.7]); if (!to) { a.away = 2; return; } [a.home[0], a.home[1]] = to; a.floor = to[2]; return arrives(a, K, w, rnd); }
  if (!lure && w.wizards.some((z) => by(z.x, z.y, K.shy * 1.3))) return;
  if (!w.seen(hx, hy) && !lure) { a.x = hx; a.y = hy; a.h = 0; goes(a, 'calm', 'stand', rnd()); return; }
  arrives(a, K, w, rnd, lure);
}
/** It comes in from outside the picture, from its home's side if it can. */
function arrives(a: Critter, K: Wild, w: Around, rnd: () => number, lure?: { x: number; y: number }): void {
  const [hx, hy] = a.home; a.plan = between(K.goes?.every ?? K.visits?.stays ?? [1e9, 1e9], rnd); a.next = null;
  for (let n = 0; n < 8; n++) {
    const t = rnd() * Math.PI * 2, r = K.flies ? 20 + 3 * n : 12 + 14 * rnd(), x = hx + Math.cos(t) * r, y = hy + Math.sin(t) * r;
    if (w.seen(x, y, K.flies ? UP : 0) || (!K.flies && !w.free(x, y))) continue;
    const spot = lure && !K.perches ? beside(a, lure, w, rnd) : null, to = spot ?? a.home; if (spot) a.floor = 0;
    a.x = x; a.y = y; a.h = K.flies ? UP : 0; a.to = [to[0], to[1]]; a.face = Math.atan2(to[1] - y, to[0] - x); a.steerLeft = 0; a.away = WARY.stays; goes(a, spot ? 'drawn' : 'comes', K.flies ? 'fly' : 'run'); return;
  }
  a.away = 2;
}

/** u a bird that comes down keeps from any other animal. */
const ROOM = 1.3;
/** A place for a bird to come down, `off` u from `by`: one in the picture if there is, where nobody walks and no other animal is or is about to be. */
function landing(a: Critter, w: Around, rnd: () => number, by: readonly [number, number], off: readonly [number, number]): Spot | null {
  const apart = (x: number, y: number, d: number): boolean => !w.wizards.some((z) => Math.hypot(z.x - x, z.y - y) < wild(a.kind).shy * 1.4) && !w.foes.some((f) => Math.hypot(f[0] - x, f[1] - y) < WARY.foes + 4) && !w.band?.some((o) => o !== a && Math.hypot(o.home[0] - x, o.home[1] - y) < d)
    && !w.all?.some((o) => o !== a && o.doing !== 'gone' && (Math.hypot(o.x - x, o.y - y) < ROOM || Math.hypot(o.home[0] - x, o.home[1] - y) < ROOM));
  if (rnd() < FLIT.stone) for (const s of w.stones ?? []) if (Math.hypot(s[0] - by[0], s[1] - by[1]) < off[1] && w.seen(s[0], s[1], s[2]) && apart(s[0], s[1], 1) && !(a.floor && a.home[0] === s[0])) return s;
  let second: Spot | null = null;
  for (let n = 0; n < 10; n++) {
    const t = rnd() * Math.PI * 2, r = between(off, rnd), x = by[0] + Math.cos(t) * r, y = by[1] + Math.sin(t) * r;
    if (!w.free(x, y) || w.wild?.(x, y) === false || !apart(x, y, 0.8) || Math.hypot(x - a.den[0], y - a.den[1]) > FLIT.den) continue;
    if (w.seen(x, y)) return [x, y, 0]; second ??= [x, y, 0];
  }
  return second;
}
/** Whether more stands in the straight way there than it can walk round: water, a wall, a cliff. */
function walled(a: Critter, x: number, y: number, free: Around['free']): boolean {
  const d = Math.hypot(x - a.x, y - a.y); let shut = 0;
  for (let r = 0.8; r < d; r += 0.8) { shut = free(a.x + ((x - a.x) * r) / d, a.y + ((y - a.y) * r) / d) ? 0 : shut + 0.8; if (shut > 2.5) return true; }
  return false;
}
/** It is time to go somewhere else, and its group goes too, each in its own moment. Whether it went. */
function setsOut(a: Critter, K: Wild, w: Around, rnd: () => number): boolean {
  const call = (to: Spot | null, late: number, wide: number): void => {
    for (const o of w.band ?? []) if (o !== a && o.doing === 'calm' && !o.next) {
      const t = rnd() * Math.PI * 2, r = wide * (0.5 + 0.5 * rnd()), x = to ? to[0] + Math.cos(t) * r : 0, y = to ? to[1] + Math.sin(t) * r : 0;
      if (to && (!w.free(x, y) || w.wild?.(x, y) === false || (!K.flies && walled(o, x, y, w.free)))) continue;
      o.next = to ? [x, y, 0] : [NaN, NaN, 0]; o.plan = late * (0.15 + rnd());
    }
  };
  if (K.visits) {
    const own = a.next, led = own && !Number.isNaN(own[0]), to = led ? own : !own && rnd() < K.visits.on ? landing(a, w, rnd, [a.x, a.y], FLIT.far) : null;
    a.next = null; a.plan = between(K.visits.stays, rnd);
    if (!own) call(to, 1.6, 1.8);
    if (to) { a.home = [to[0], to[1]]; a.floor = to[2]; a.to = [to[0], to[1]]; goes(a, 'flits', 'fly'); return true; }
    const t = rnd() * Math.PI * 2; a.from = [a.x - Math.cos(t), a.y - Math.sin(t)]; a.floor = 0; a.steerLeft = 0; goes(a, 'departs', 'fly'); return true;
  }
  const G = K.goes!; a.plan = between(G.every, rnd);
  let to = a.next; a.next = null;
  if (!to) {
    // (out from its den, and then back; the way that shows most of it)
    const back = Math.hypot(a.home[0] - a.den[0], a.home[1] - a.den[1]) > G.far[0] * 0.6; let most = -1;
    for (let n = 0; n < (back ? 4 : 14); n++) {
      const t = rnd() * Math.PI * 2, r = back ? 3 * rnd() : between(G.far, rnd), x = a.den[0] + Math.cos(t) * r, y = a.den[1] + Math.sin(t) * r; if (!w.free(x, y) || w.wild?.(x, y) === false || walled(a, x, y, w.free)) continue;
      const on = [0.2, 0.4, 0.6, 0.8, 1].map((k) => [a.x + (x - a.x) * k, a.y + (y - a.y) * k]);
      if (on.some(([u, v]) => w.wizards.some((z) => Math.hypot(z.x - u, z.y - v) < K.shy * 1.15) || w.foes.some((f) => Math.hypot(f[0] - u, f[1] - v) < WARY.foes + 2))) continue;
      const shows = on.filter(([u, v]) => w.seen(u, v)).length + rnd(); if (shows > most) { most = shows; to = [x, y, 0]; }
    }
    if (!to) { a.plan = 4; return false; }
    call(to, 2, 1.6);
  }
  a.home = [to[0], to[1]]; a.to = [to[0], to[1]]; a.steerLeft = 0; goes(a, 'travels', G.move); dashes(a, G, w, rnd); return true;
}
/** A stretch of whole strides. */
function dashes(a: Critter, G: Goes, w: Around, rnd: () => number): void { const whole = w.lengths[G.move] || 1; a.at = 0; plays(a, G.move, Math.max(1, Math.round(between(G.dash, rnd) / whole)) * whole); a.at = 0; }
/** Over the ground to another place, a stretch at a time, sitting up to look in between. */
function travels(a: Critter, K: Wild, dt: number, w: Around, rnd: () => number): void {
  const G = K.goes!;
  if (!a.to || a.t > 30 || lureNear(a, w)) { a.to = null; if (a.t > 30) a.home = [a.x, a.y]; goes(a, 'calm', 'stand', 0.3); return; }
  if (a.move !== G.move) { if (a.left <= 0) dashes(a, G, w, rnd); return; }
  const there = towards(a, K, dt, w, G.pace * (K.hops && a.move === 'bound' ? hop(a, w) : 1), 0.7);
  if (there) { a.to = null; goes(a, 'calm', 'stand', 0.6 + rnd()); return; }
  if (a.left <= 0) { const m = G.stop[Math.floor(rnd() * G.stop.length)]; plays(a, m, between(G.rest, rnd)); a.at = 0; }
}
function flits(a: Critter, K: Wild, dt: number, w: Around): void {
  if (!a.to || towards(a, K, dt, w, K.run * 0.75 * Math.min(1, 0.3 + a.t * 1.5), 0.3)) { a.to = null; a.h = a.floor; goes(a, 'calm', 'stand', 0.7); }
}

/** On towards `a.to`; whether it is there. */
function towards(a: Critter, K: Wild, dt: number, w: Around, pace: number, close: number): boolean {
  const [x, y] = a.to!, d = Math.hypot(x - a.x, y - a.y);
  if (K.flies && (a.h > a.floor || a.move === 'fly')) {
    // (up to a good height if it is far, and down a slope that ends where it lands)
    const go = pace * Math.min(1, 0.25 + d / 5), want = a.floor + Math.min(Math.max(FLIT.high, a.h - a.floor), Math.max(0, d - 0.25) * 0.65);
    a.h = want > a.h ? Math.min(want, a.h + CLIMB * dt) : Math.max(want, a.h - 9 * dt);
    if (d > 0.25) { const t = Math.min(1, (go * dt) / d); a.x += (x - a.x) * t; a.y += (y - a.y) * t; a.face += turnOf(Math.atan2(y - a.y, x - a.x) - a.face) * Math.min(1, dt * 8); a.pace = go; }
    return d <= 0.25 && a.h < a.floor + 0.05;
  }
  if (d < close) return true;
  if (a.steerLeft <= 0) { a.steer = wayOn(a, Math.atan2(y - a.y, x - a.x), Math.min(d, 4), w.free); a.steerLeft = 0.3; }
  steps(a, K, a.steer, pace, dt, w.free);
  return false;
}
function comes(a: Critter, K: Wild, dt: number, w: Around): void {
  if (!a.to) a.to = [a.home[0], a.home[1]];
  if (towards(a, K, dt, w, K.flies ? K.run * 0.8 : K.run * 0.6, 0.6) || (!K.flies && a.t > 9)) { a.to = null; a.h = a.floor; goes(a, 'calm', 'stand', 0.8); }
}

const lureNear = (a: Critter, w: Around): { x: number; y: number } | undefined => w.lures.find((l) => Math.hypot(l.x - a.x, l.y - a.y) < WARY.hears);
/** u between two that gather: the fox and the doe are long. */
const room = (...kinds: WildKind[]): number => (kinds.some((k) => k === 'fox' || k === 'doe') ? 1.7 : 1);
/** A spot of its own round where somebody heals, on ground it can stand on. */
function beside(a: Critter, l: { x: number; y: number }, w: Around, rnd: () => number): [number, number] | null {
  for (let n = 0; n < 16; n++) { const t = rnd() * Math.PI * 2, r = WARY.ring[0] + (WARY.ring[1] - WARY.ring[0]) * rnd(), x = l.x + Math.cos(t) * r, y = l.y + Math.sin(t) * r; if (w.free(x, y) && !w.wizards.some((z) => Math.hypot(z.x - x, z.y - y) < 0.9) && !w.all?.some((o) => o !== a && o.doing === 'drawn' && Math.hypot((o.to ? o.to[0] : o.x) - x, (o.to ? o.to[1] : o.y) - y) < room(a.kind, o.kind))) return [x, y]; }
  return null;
}
function drawn(a: Critter, K: Wild, dt: number, w: Around, rnd: () => number): void {
  const lure = lureNear(a, w);
  if (lure) a.away = WARY.stays * (0.7 + 0.6 * rnd()); else if ((a.away -= dt) <= 0) { a.to = null; goes(a, 'calm', 'stand', 0.5); return; }
  if (a.to) {
    if (towards(a, K, dt, w, K.flies && a.move === 'fly' ? K.run * 0.7 : Math.max(2.2, K.run * 0.5), 0.35) || a.t > 16) { a.to = null; a.h = 0; pick(a, K.fond, w, rnd); }
    return;
  }
  if (a.left > 0) return;
  // (now and then a few steps on, to the next flower)
  const on = lure && rnd() < 0.35 ? beside(a, lure, w, rnd) : null;
  if (on && !K.perches) { a.to = on; a.t = 0; a.steerLeft = 0; plays(a, K.hops || !K.flies ? 'walk' : 'fly'); } else pick(a, K.fond, w, rnd);
}

function calm(a: Critter, K: Wild, dt: number, w: Around, rnd: () => number): void {
  const lure = K.perches ? undefined : lureNear(a, w);
  if (lure && a.move !== 'curl') {
    const to = beside(a, lure, w, rnd);
    if (to) { a.to = to; a.floor = 0; a.next = null; a.steerLeft = 0; a.away = WARY.stays; goes(a, 'drawn', K.flies ? 'fly' : 'run'); return; }
  }
  if (a.doing === 'looks') {
    const z = K.curls ? undefined : w.wizards.find((o) => Math.hypot(o.x - a.x, o.y - a.y) < K.wary * 1.1);
    if (z && a.t < 6) { const off = turnOf(Math.atan2(z.y - a.y, z.x - a.x) - a.face), turn = K.turns * 0.6 * dt; a.face += Math.max(-turn, Math.min(turn, off)); return; }
    if (a.left > 0) return;
    goes(a, 'calm', 'stand', 0.6); return;
  }
  if (K.wary && a.t > 3 && w.wizards.some((z) => z.still < STILL.after && Math.hypot(z.x - a.x, z.y - a.y) < K.wary)) { a.to = null; goes(a, 'looks', K.idles.some(([m]) => m === 'alert') || K.start ? 'alert' : 'stand', 0); return; }
  if (a.to) {
    const pace = K.walk;
    if (a.left <= 0 || towards(a, K, dt, w, K.hops ? hop(a, w) * pace : pace, 0.3)) { a.to = null; a.left = 0; } else return;
  }
  a.plan -= dt;
  // (a bird at a worm or a song turns its breast and bill to whoever looks, or from above there is only a back)
  if (a.left > 0 && (a.move === 'worm' || a.move === 'sing')) { const off = turnOf((Math.cos(a.face) < 0 ? Math.PI - SHOWS : SHOWS) - a.face), turn = K.turns * 0.6 * dt; a.face += Math.max(-turn, Math.min(turn, off)); }
  if (a.left > 0) return;
  if ((K.goes || K.visits) && a.plan <= 0 && setsOut(a, K, w, rnd)) return;
  if (a.floor > 0) { pick(a, SITS, w, rnd); return; }
  const strayed = Math.hypot(a.x - a.home[0], a.y - a.home[1]) > K.roam * 1.5;
  if (K.roam && (strayed || rnd() < 0.5)) for (let n = 0; n < 6; n++) {
    // (a little way at a time: an animal that feeds doesn't walk across its whole meadow)
    const t = rnd() * Math.PI * 2, r = strayed ? 1 : Math.min(3.5, K.roam * Math.sqrt(rnd())), x = (strayed ? a.home[0] : a.x) + Math.cos(t) * r, y = (strayed ? a.home[1] : a.y) + Math.sin(t) * r;
    if (!w.free(x, y) || (!strayed && Math.hypot(x - a.home[0], y - a.home[1]) > K.roam)) continue;
    a.to = [x, y]; a.steerLeft = 0; plays(a, 'walk', strayed ? 12 : 5); return;
  }
  pick(a, K.idles, w, rnd);
}
/** How far down the picture, off straight across it, a bird turns to be seen from the front. */
const SHOWS = 0.65;
/** What a small bird does on a stone. */
const SITS: readonly Idle[] = [['sing', 3, 3, 7], ['stand', 2, 1, 3]];
/** How much of its pace a hopping one goes at now: none while its feet are on the ground. */
const hop = (a: Critter, w: Around): number => { const [up, down] = AIR[a.move === 'bound' ? 'bound' : 'walk'], k = (a.at / (w.lengths[a.move] || 1)) % 1; return k > up && k < down ? 1 / (down - up) : 0; };
/** The part of a hopping move's round that is in the air (tools/wildlife/moves.py). */
const AIR = { walk: [0.25, 0.75], bound: [0.2, 0.8] } as const;
