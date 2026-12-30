/**
 * The people of the shadow town (trip.ts), who wait in the light of the lamps that still burn: they call the party into it, tell them
 * what holds the shades off and what lights a lamp, count the lamps with them, and thank them. The one nearest the party speaks.
 * Runs inside step(), on w.folk.cues. why: design/2026-12-27-the-dark-town-tells-you
 */
import { T } from './config';
import type { Kept } from './deeds';
import { turnToward } from './enemies';
import { len } from './geom';
import { packGive, type ItemId } from './pack';
import { markerOf } from './room';
import { atan2Turns } from './trig';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import { workAdd } from './work';
import { alive, KIND, MAX_BODIES, MAX_SEATS, type World } from './world';

/** What the road (trip.ts) tells of the town: whether its shades are on or beaten, and whether a point is in a lamp's light. */
export interface Town { readonly on: (w: World) => boolean; readonly won: (w: World) => boolean; readonly inLight: (w: World, x: number, y: number) => boolean }
const TAG = STOPS.findIndex((s) => s.id === 'town') + 1;

export const TOWNSFOLK = {
  /** By marker: the lamplighter, the nurse, the mayor and the gravedigger (the prepared roads have room for three). */
  names: ['Per', 'Edda', 'Halvard', 'Grim'],
  /** Their `place` is their marker's number more than this, which is who they are drawn as (client TRIP_FOLK). */
  from: 11,
  /** Which of them, by marker, shakes while there are shades about. */
  cowers: 2,
  /** u from one of them that a wizard hears them (they shout), s between two lines, s with no lamp lit before they say it again, and how often at most. */
  hears: 40, gap: 0.8, again: 28, times: 3,
  come: { text: "Into the light! They can't follow you in here!", secs: 3.4 },
  lamps: { text: 'Light the other lamps! Fire will do it!', secs: 3.4 },
  /** Said as a lamp catches; `{n}` are still dark. */
  one: { text: "It's burning! {n} still dark.", secs: 2.6 },
  last: { text: "It's burning! Only one left!", secs: 2.6 },
  stuck: { text: 'More will come while a lamp is dark! Put Fire to it!', secs: 3.4 },
  won: [{ text: "They're gone. Look at it. The whole street.", secs: 3.2 }, { text: "We'd have sat by that lamp till the oil ran out. Take this.", secs: 3.6 }],
  gift: [['provisions', 2], ['coin', 10]] as readonly (readonly [ItemId, number])[],
} as const;
const N = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
/** What there is to say, by number: 0 nothing. */
const CUE = { none: 0, come: 1, lamps: 2, one: 3, last: 4, stuck: 5, won: 6, thanks: 7 } as const;
/** w.folk.cues: what is being said, ticks of it (or of the quiet since), the last one said, the body that says it + 1, lamps lit when last counted, ticks since one caught, how often they have said it again, and how many lamps there are. */
const C = { now: 0, t: 1, last: 2, by: 3, lit: 4, since: 5, again: 6, all: 7 } as const;
export const CUE_SLOTS = 8;

/** Is body i one of them? */
export const inTown = (w: World, i: number): boolean => i >= MAX_SEATS && w.bodies.kind[i] === KIND.ally && w.trip!.stop[i] === TAG;
/** Which of them body i is, by marker. */
export const townsman = (w: World, i: number): number => w.trip!.place[i] - TOWNSFOLK.from;
const line = (cue: number): { readonly text: string; readonly secs: number } => (cue >= CUE.won ? TOWNSFOLK.won[cue - CUE.won] : [TOWNSFOLK.come, TOWNSFOLK.lamps, TOWNSFOLK.one, TOWNSFOLK.last, TOWNSFOLK.stuck][cue - 1]);
const lit = (w: World): number => { let n = 0; for (const l of w.trip!.lamps) n += l; return n; };

/** What one of them says now, and whose body it is. */
export function townLine(w: World): { body: number; who: string; text: string; key: string } | undefined {
  const c = w.folk!.cues, i = c[C.by] - 1;
  if (!c[C.now] || i < 0 || !inTown(w, i)) return undefined;
  const dark = c[C.all] - c[C.lit];
  return { body: i, who: TOWNSFOLK.names[townsman(w, i) % TOWNSFOLK.names.length], text: line(c[C.now]).text.replace('{n}', N[dark] ?? String(dark)), key: `town/${c[C.now]}/${c[C.lit]}/${c[C.again]}` };
}
/** Whether body i is the one who speaks, and for how many ticks. */
export const townSpeaks = (w: World, i: number): number => (w.folk!.cues[C.now] && w.folk!.cues[C.by] === i + 1 ? w.folk!.cues[C.t] : -1);
/** Are there shades about, as far as they know? */
export const townFights = (w: World): boolean => w.folk!.cues[C.lit] > 0 && w.folk!.cues[C.last] < CUE.won && w.folk!.cues[C.now] < CUE.won;
/** The town is dark again, and nobody has said anything. */
export const townHushed = (w: World): void => { w.folk!.cues.fill(0); };

/** Are they telling of it, with the shades gone, and about to hand something over? */
export const townThanks = (w: World): boolean => w.folk!.cues[C.now] >= CUE.won;
/** For a save: with the shades gone, whether they have said so. (A town still dark begins again.) */
export const townKept = (w: World): Kept => { const c = w.folk!.cues; return w.trip!.stops[(TAG - 1) * STOP_SLOTS] === STOP_PHASE.won ? { 'town.lit': c[C.lit], 'town.last': c[C.last] } : {}; };
export function townHad(w: World, had: (name: string) => number): void { const c = w.folk!.cues; c[C.lit] = c[C.all] = had('town.lit'); c[C.last] = Math.min(CUE.thanks, had('town.last')); }

export function tickTownsfolk(w: World, town: Town): void {
  const c = w.folk!.cues, b = w.bodies, on = town.on(w), over = town.won(w);
  if (!on && !(over && c[C.lit])) { if (c[C.lit] && !over) townHushed(w); return; }
  if (over && c[C.last] === CUE.thanks && !c[C.now]) return;
  // the one nearest a wizard, and which wizard
  workAdd('villagers', MAX_BODIES);
  let by = -1, d = Infinity, seat = -1;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!inTown(w, i)) continue;
    let near = -1, e = Infinity;
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.kind[s] === KIND.wizard && alive(w, s)) { const f = len(b.x[s] - b.x[i], b.y[s] - b.y[i]); if (f < e) { e = f; near = s; } }
    if (near < 0) continue;
    const dx = b.x[near] - b.x[i], dy = b.y[near] - b.y[i];
    if (!over && dx * dx + dy * dy > 1e-6) turnToward(w, i, atan2Turns(dy, dx), 0.5);
    if (e < d) { d = e; by = i; seat = near; }
  }
  const burning = lit(w);
  c[C.t]++; c[C.since]++;
  if (!c[C.lit]) { c[C.lit] = burning; c[C.since] = 0; while (markerOf(w.def, `lamp-${c[C.all]}`)) c[C.all]++; }
  const caught = burning > c[C.lit];
  if (caught) { c[C.lit] = burning; c[C.since] = 0; }
  if (c[C.now]) {
    if (c[C.now] === CUE.thanks && c[C.t] === T(1.7)) for (const [item, n] of TOWNSFOLK.gift) packGive(w, item, n);
    // (a lamp that catches is worth breaking off for)
    if (c[C.t] < T(line(c[C.now]).secs) && !(caught && c[C.now] < CUE.won)) return;
    c[C.last] = c[C.now]; c[C.now] = 0; c[C.t] = caught ? T(TOWNSFOLK.gap) : 0;
  }
  if (by < 0 || d > TOWNSFOLK.hears) return;
  const says = (cue: number): void => { c[C.now] = cue; c[C.t] = 0; c[C.by] = by + 1; };
  const dark = c[C.all] - burning;
  if (caught && dark > 0) { says(dark === 1 ? CUE.last : CUE.one); return; }
  if (c[C.t] < T(TOWNSFOLK.gap)) return;
  if (over) says(c[C.last] === CUE.won ? CUE.thanks : CUE.won);
  else if (!c[C.last]) says(town.inLight(w, b.x[seat], b.y[seat]) ? CUE.lamps : CUE.come);
  else if (c[C.last] === CUE.come) says(CUE.lamps);
  else if (c[C.since] > T(TOWNSFOLK.again) && c[C.again] < TOWNSFOLK.times) { c[C.again]++; c[C.since] = 0; says(CUE.stuck); }
}
