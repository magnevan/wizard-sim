/**
 * Everybody who speaks in the opening: their name, the place whose queue their lines wait in (talk.ts), how near a wizard
 * must be to hear them, and where they are. Some are bodies; the rest are scenery the client draws, and it reads where
 * they stand from here (client view3d/townsfolk.ts, teaching.ts, patients.ts), so a line comes from the one who says it.
 * why: code/2026-12-22-lines-come-from-speakers
 */
import { ambushSoldier } from './ambush';
import { ARCH } from './archetypes';
import { sergeantAtGate } from './battery-guard';
import { BASIN, bucketHand, byWell } from './basin';
import { BS } from './bout';
import { ringSergeant } from './court-ring';
import { drumLoose, drumStopped } from './drum';
import { FTAG, flameOn } from './flame';
import { len } from './geom';
import { leadBody, leadWho, LEAD_GUARD, ORDERLY_LEAD, WEST_LEAD } from './guide';
import { DOCK, harborBody } from './harbor-folk';
import { infirmaryWell } from './infirmary';
import { orderlyPlace } from './orderly';
import { PT, comingNurse } from './patients';
import { OLD, PATIENTS } from './patients-roster';
import { markerOf, type RoomDef } from './room';
import { guideBody } from './way-on';
import { WAYSIDE } from './wayside';
import { KIND, MAX_SEATS, type World } from './world';
import { newsBody } from './slipped';
import { fireBram } from './yard-fire';
import { yardLaid } from './yard-lesson';

/** Where lines are said: each has its own queue, so one place's lines never wait for another's. */
export const PLACES = ['court', 'yard', 'road', 'infirmary', 'battery', 'basin', 'harbor'] as const;
export type Place = (typeof PLACES)[number];

/** What the guards' yard's soldiers go by. */
export type Beat = 'calm' | 'loose' | 'over';
export function folkBeat(w: World): Beat {
  return drumLoose(w) ? 'loose' : drumStopped(w) ? 'over' : 'calm';
}

/** Where a speaker who is no body stands: u from a marker, by the yard's beat if they move with it. */
type Off = readonly [number, number];
interface Stand { from: (def: RoomDef) => Off | undefined; at: Off | Readonly<Record<Beat, Off>> }
const marker = (id: string) => (def: RoomDef): Off | undefined => { const m = markerOf(def, id); return m && [m.x, m.y]; };
const well = (def: RoomDef): Off | undefined => { const m = infirmaryWell(def); return m && [m.x, m.y]; };

interface Speaker {
  readonly who: string;
  /** Their own name, where who it is depends on the party. */
  readonly name?: (w: World) => string | undefined;
  readonly place: Place;
  /** u within which they are heard. */
  readonly reach: number;
  /** Heard only on a screen that shows them. */
  readonly seen?: boolean;
  /** A place they stand, or else their body or a point worked out from the world. */
  readonly stand?: Stand;
  readonly body?: (w: World) => number;
  readonly spot?: (w: World, said: number) => Off | undefined;
}

/**
 * To give a line its speaker, name one of these in its `by` (lines.ts). A new speaker is a row here: a body, or a `stand`
 * the client's scenery is placed by (`who` on their row in client view3d/townsfolk.ts).
 */
const SPEAKER_LIST = {
  teacher: { who: 'Teacher', place: 'court', reach: 40, stand: { from: marker('start--bench'), at: [-7.4, -2.6] } },
  // (as far as from anywhere on her floor to the main gate)
  sergeant: { who: 'Sergeant', place: 'yard', reach: 48, body: sergeant },
  // and once she has come to the battery
  gateSergeant: { who: 'Sergeant', place: 'battery', reach: 50, body: sergeantAtGate },
  // and home in the court, at the armillary's hanging ring
  courtSergeant: { who: 'Sergeant', place: 'court', reach: 30, body: (w) => ringSergeant(w) },
  // whoever leads the party west from there (guide.ts)
  // the soldier who holds the ward line with you (flame.ts)
  lineGuard: { who: 'Guard', place: 'battery', reach: 60, body: lineGuard },
  // the young guard again, up the ramp with the news (slipped.ts)
  newsGuard: { who: 'Young guard', place: 'battery', reach: 60, body: newsBody },
  // the nearer of the two bucket people at the dry basin (basin.ts)
  bucketHand: { who: 'Groundskeeper', place: 'basin', reach: 40, body: (w) => bucketHand(w, 0) },
  // the well's keeper, safe on her ward stone (she is scenery: client view3d/keeper.ts)
  wellKeeper: { who: 'Keeper', place: 'basin', reach: 45, spot: (w) => (w.basin ? byWell(w, BASIN.keeper) : undefined) },
  westGuide: { who: 'Guard', name: (w) => PATIENTS[leadWho(w)]?.name, place: 'battery', reach: 45, body: (w) => leadBody(w, WEST_LEAD) },
  orderly: { who: 'Orderly', place: 'yard', reach: 40, spot: (w) => { if (!w.drum) return undefined; const { x, y } = orderlyPlace(w); return [x, y]; } },
  // the two who lead the way (guide.ts)
  youngGuard: { who: 'Young guard', place: 'court', reach: 45, body: (w) => leadBody(w, LEAD_GUARD) },
  // (on the way his lines don't wait behind the teacher's)
  youngGuardOnWay: { who: 'Young guard', place: 'road', reach: 45, body: (w) => leadBody(w, LEAD_GUARD) },
  youngGuardAtYard: { who: 'Young guard', place: 'yard', reach: 45, body: (w) => leadBody(w, LEAD_GUARD) },
  leadOrderly: { who: 'Orderly', place: 'road', reach: 40, body: (w) => leadBody(w, ORDERLY_LEAD) },
  leadOrderlyThere: { who: 'Orderly', place: 'infirmary', reach: 40, body: (w) => leadBody(w, ORDERLY_LEAD) },
  // (he sits where the drum's goblin knocked him down: yard-lesson.ts)
  oldSoldier: { who: 'Bram', place: 'yard', reach: 40, spot: (w) => (yardLaid(w) ? [w.bout!.at[0], w.bout!.at[1]] : undefined) },
  // (and as he fights the fire there, and after: yard-fire.ts)
  fireBram: { who: 'Bram', place: 'yard', reach: 40, body: fireBram },
  dockWorker: { who: 'Dock worker', place: 'harbor', reach: 30, seen: true, body: (w) => harborBody(w, DOCK) },
  // the one with his arm in a sling: from the yard he is heard by whoever goes out by the main gate beside it
  slingSoldier: { who: 'Wounded guard', place: 'yard', reach: 45, stand: { from: marker('drum'), at: { calm: [11.86, -5.53], loose: [9.2, -9.2], over: [10, -7.31] } } },
  roadGuard: { who: 'Guard', place: 'road', reach: 30, stand: { from: well, at: [90, 36] } },
  // the nurse between Bram and the row beside him, the one at the last row before the road out, and the one who comes for whoever has passed out
  nurse: { who: 'Nurse', place: 'infirmary', reach: 50, stand: { from: well, at: [-24.8, 3.4] } },
  farNurse: { who: 'Nurse', place: 'infirmary', reach: 70, stand: { from: well, at: [22.4, 18.6] } },
  bram: { who: 'Bram', place: 'infirmary', reach: 40, body: (w) => w.inf?.slot[OLD] ?? -1 },
  // whoever of the hurt says where next (way-on.ts)
  wellSoldier: { who: 'Hurt soldier', place: 'infirmary', reach: 50, body: guideBody },
  comingNurse: { who: 'Nurse', place: 'infirmary', reach: 50, spot: comingNurse },
  benchSoldier: { who: 'Soldier on the bench', place: 'road', reach: 30, body: (w) => w.inf?.waySlot[0] ?? -1, spot: (w) => wayside(w, 0) },
  pairSoldier: { who: 'Soldier on the road', place: 'road', reach: 30, body: (w) => w.inf?.waySlot[1] ?? -1, spot: (w) => wayside(w, 1) },
  ambushSoldier: { who: 'Soldier', place: 'road', reach: 40, body: ambushSoldier },
} as const satisfies Record<string, Speaker>;
/** The soldier at the shield fight. */
function lineGuard(w: World): number { return flameOn(w) ? w.flame!.tag.findIndex((g, i) => g === FTAG.guard && w.bodies.kind[i] === KIND.ally) : -1; }
/** The sergeant's body, once the yard has been laid. */
function sergeant(w: World): number {
  const i = w.bout?.state[BS.her] ?? -1;
  return i >= 0 && w.bodies.arch[i] === ARCH.sergeant ? i : -1;
}
export type SpeakerKey = keyof typeof SPEAKER_LIST;
export const SPEAKERS: Readonly<Record<SpeakerKey, Speaker>> = SPEAKER_LIST;

/** Where one of the hurt by the road waits, while their body isn't in the world. */
function wayside(w: World, k: number): Off | undefined {
  const m = well(w.def);
  return m && [m[0] + WAYSIDE[k].at[0], m[1] + WAYSIDE[k].at[1]];
}

/** Where a speaker who only stands about is at that beat of the yard's, or undefined: they are a body, or this room hasn't their marker. */
export function standAt(def: RoomDef, key: SpeakerKey, beat: Beat): Off | undefined {
  const s = SPEAKERS[key].stand, o = s?.from(def);
  if (!s || !o) return undefined;
  const at = 'calm' in s.at ? s.at[beat] : s.at;
  return [o[0] + at[0], o[1] + at[1]];
}

/** The body a speaker is, or -1. */
export function speakerBody(w: World, key: SpeakerKey): number {
  const i = SPEAKERS[key].body?.(w) ?? -1;
  return i >= 0 && w.bodies.kind[i] !== KIND.none ? i : -1;
}

/** Where a speaker is now, or undefined if they aren't in the world. `said`: ticks they have been speaking. */
export function speakerAt(w: World, key: SpeakerKey, said = 0): Off | undefined {
  const i = speakerBody(w, key);
  if (i >= 0) return [w.bodies.x[i], w.bodies.y[i]];
  if (key === 'oldSoldier' && w.inf && w.inf.phase[OLD] !== PT.away) return undefined; // carried down to the well
  return SPEAKERS[key].spot?.(w, said) ?? standAt(w.def, key, folkBeat(w));
}

/** The wizard nearest (x, y), or -1: whom a speaker there turns to. */
export function nearestSeat(w: World, x: number, y: number): number {
  let best = -1, d = Infinity;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || w.bodies.kind[i] !== KIND.wizard) continue;
    const l = len(w.bodies.x[i] - x, w.bodies.y[i] - y);
    if (l < d) { d = l; best = i; }
  }
  return best;
}
