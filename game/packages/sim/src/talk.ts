/**
 * Spoken lines in the opening: at each place one at a time from a short queue, heard near whoever says them (speakers.ts),
 * holding nobody.
 *
 * What has been said lives in w.talk, so it is the same for everyone and survives a rollback and a late joiner. A line
 * is queued with a time by which it must start, and is dropped if its moment passes; none starts with nobody to hear it.
 * While the sergeant's maul is moving the yard's line is put away and its clock stands.
 * why: code/2026-12-22-captions-in-state, code/2026-12-22-lines-come-from-speakers
 */
import { AMBUSH, AS, ambushThanks, soldierGoing, soldierStartled } from './ambush';
import { ROWS, rowCalls, rowLit, rowWaits } from './camp';
import { byCrystal, sergeantArrives, sergeantAtGate, sergeantCame } from './battery-guard';
import { BSTEP, askLight } from './battery-waves';
import { BOUT_PHASE, BS, faceHer } from './bout';
import { GLASS } from './battery-glass';
import { BA, BASIN, BASIN_PHASE, basinPhase, basinWellClear, bucketHand, byWell } from './basin';
import { OLD_STONE } from './old-stone';
import { T } from './config';
import { DID, DRUM_PHASE, DS, drumAt, drumCounted, drumOver, drumStopped, practiceDrum } from './drum';
import { sergeantAway } from './gate-fight';
import { bearsNews } from './slipped';
import { FLAME, FLAME_PHASE, FS, FW, flameFought, flameOn, resting, wallShut } from './flame';
import { len } from './geom';
import { IS, infirmaryWell, wellFree } from './infirmary';
import { LINES, lineId, linePlace, type Line, type LineKey } from './lines';
import type { Mode } from './mode';
import { orderlySpeaks } from './orderly';
import { PATIENT, PT, isSinking, nearestOnRoad, roadAt } from './patients';
import { OLD, PATIENTS } from './patients-roster';
import { markerOf } from './room';
import { PLACES, SPEAKERS, nearestSeat, speakerAt, type Place, type SpeakerKey } from './speakers';
import { roadOpen, roadOpenFor } from './way-on';
import { justWell, settingOff } from './wayside';
import { EV, KIND, MAX_SEATS, type Talk, type World } from './world';
import { hopsOf, outsideRing, someDid, stepOver, yardLaid, yetTo } from './yard-lesson';

export const TALK = {
  /** Lines that can wait their turn at one place. */
  queue: 8,
  /** s of quiet between two lines. */
  gap: 0.3,
  /** s a line of the lesson may wait for the one before it. */
  hold: 12,
  /** s after the drum split that the sergeant calls you over: the quiet first. */
  callOver: 2.4,
  /** s into the drum's breaking loose that she sees it. */
  wrong: 0.35,
  /** s before the sergeant calls again, while someone stays outside the arms. */
  again: 14,
  /** A line once begun is followed out to this many times its speaker's reach, so walking on doesn't cut it short. */
  follow: 1.5,
  /** u from a marker that brings out its line. */
  near: 9,
  /** s the lawn's soldier has to get his thanks in. */
  thanks: 5,
  /** s at most the young guard's news waits for him to be in the picture, and the u from a wizard that is, to each side, south and north (the panel covers the south). */
  shown: 3, picture: { side: 22, south: 8, north: 13 },
  /** u to each side of a wizard at which a 16:9 screen ends: past it nobody is heard who is heard only when seen (Speaker.seen). */
  edge: 19,
  /** s after the battery's fight is won before the sergeant speaks of the crystal, from beside it (the view has turned to it by then); and at which she does wherever she is. */
  won: 1.8, wonLatest: 5,
} as const;

/** u from the guard at the road out at which he speaks up: to stop you, and, once the well is free, to send you on. */
export const ROAD_GUARD_NEAR = 6, ROAD_GUARD_SENDS = 9;
/** s after he is due to send you on that he turns from you to look up the road, and that he looks back. */
const GUARD_TURNS = 2, GUARD_BACK = 8;

/** The woman with the shield's place among the patients. */
const SHIELD = PATIENTS.findIndex((p) => p.id === 'shield');

/** w.talk.state slots, one set per place. `line` is a line's id plus one (0: none). */
const TS = { line: 0, t: 1, gap: 2, held: 3 } as const;
const SLOTS = 4;
/** Each line's place, as its number in PLACES. */
const PLACE_OF: readonly number[] = LINES.map((l) => PLACES.indexOf(linePlace(l)));
const YARD = PLACES.indexOf('yard');

export const newTalk = (): Talk => ({
  state: new Int32Array(SLOTS * PLACES.length), queue: new Int32Array(TALK.queue * PLACES.length), by: new Int32Array(TALK.queue * PLACES.length), told: new Int32Array(LINES.length),
});

/** Queues a line at its place, to start within `wait` s. Each is said once; with `again`, anew after that many s; `first` puts it ahead of those waiting. */
export function say(w: World, key: LineKey, wait: number, { again = 0, first = false } = {}): void {
  const tk = w.talk;
  if (!tk) return;
  const id = lineId(key), now = w.clock[0], last = tk.told[id];
  if (last && (!again || now + 1 - last < T(again))) return;
  const q = PLACE_OF[id] * TALK.queue;
  let free = q;
  while (free < q + TALK.queue && tk.queue[free]) free++;
  if (free === q + TALK.queue) return; // full: it is asked again next tick while its moment lasts
  const at = first ? q : free;
  if (first) { tk.queue.copyWithin(q + 1, q, free); tk.by.copyWithin(q + 1, q, free); }
  tk.queue[at] = id + 1; tk.by[at] = now + T(wait); tk.told[id] = now + 1;
}

/** Takes entry k out of place p's queue. */
function drop(tk: Talk, p: number, k: number): void {
  const end = (p + 1) * TALK.queue;
  tk.queue.copyWithin(k, k + 1, end); tk.by.copyWithin(k, k + 1, end);
  tk.queue[end - 1] = 0; tk.by[end - 1] = 0;
}

/** Takes a line back, waiting or being said: what it answered is past. */
export function unsay(w: World, key: LineKey): void {
  const tk = w.talk!, id = lineId(key), p = PLACE_OF[id], q = p * TALK.queue;
  if (tk.state[p * SLOTS + TS.line] === id + 1) tk.state[p * SLOTS + TS.line] = 0;
  for (let k = q + TALK.queue - 1; k >= q; k--) if (tk.queue[k] === id + 1) drop(tk, p, k);
}

/** Is line `key` still waiting its turn? */
function waiting(w: World, key: LineKey): boolean {
  const id = lineId(key), q = PLACE_OF[id] * TALK.queue;
  return w.talk!.queue.subarray(q, q + TALK.queue).includes(id + 1);
}

/** Is line `key` being said? */
export const saying = (w: World, key: LineKey): boolean => !!w.talk && w.talk.state[PLACE_OF[lineId(key)] * SLOTS + TS.line] === lineId(key) + 1;
/** Has line `key` been asked for, whatever came of it? */
export const lineAsked = (w: World, key: LineKey): boolean => !!w.talk && !!w.talk.told[lineId(key)];
/** Has line `key` begun, or been dropped for want of anyone to hear it? */
export const lineBegun = (w: World, key: LineKey): boolean => !!w.talk && !!w.talk.told[lineId(key)] && !waiting(w, key);

/** Has line `key` been said, or dropped for want of anyone to hear it: asked for, and no longer waiting or being said? */
export function lineDone(w: World, key: LineKey): boolean {
  const tk = w.talk, id = lineId(key);
  return !!tk && !!tk.told[id] && !waiting(w, key) && tk.state[PLACE_OF[id] * SLOTS + TS.line] !== id + 1;
}

/** The young guard has said what got past the wall. */
export const newsTold = (w: World): boolean => lineDone(w, 'noWater');

/** Has line `key` been over for `s` seconds (less, if it had to wait its turn)? */
export const lineOver = (w: World, key: LineKey, s: number): boolean => lineDone(w, key) && w.clock[0] - w.talk!.told[lineId(key)] > T(LINES[lineId(key)].seconds + s);

/** Is nothing being said or waiting where line `key` belongs? */
function quietFor(w: World, key: LineKey): boolean {
  const tk = w.talk!, p = PLACE_OF[lineId(key)];
  return !tk.state[p * SLOTS + TS.line] && !tk.queue[p * TALK.queue];
}

/** Is the sergeant's maul on the move? Nobody should be reading then. */
function hushed(w: World): boolean {
  // (a sleeping yard's lesson stands where it was left: nobody is there to watch the maul)
  if (!w.bout || drumOver(w) || w.drum!.state[DS.slept]) return false;
  return w.bout.state[BS.phase] === BOUT_PHASE.swing || w.bout.state[BS.phase] === BOUT_PHASE.spin;
}

/** The line being said at place p (a number in PLACES), or undefined. */
function lineAt(w: World, p: number): Line | undefined {
  const id = w.talk ? w.talk.state[p * SLOTS + TS.line] : 0;
  return id && !(p === YARD && hushed(w)) ? LINES[id - 1] : undefined;
}
/** The line being said at a place, or undefined. */
export const spokenIn = (w: World, place: Place): Line | undefined => lineAt(w, PLACES.indexOf(place));

/** Ticks speaker `by` has been saying the line they are on, or -1. */
export function speakingFor(w: World, by: SpeakerKey): number {
  const p = PLACES.indexOf(SPEAKERS[by].place);
  return lineAt(w, p)?.by === by ? w.talk!.state[p * SLOTS + TS.t] : -1;
}

/** u from seat i to whoever says a line, or Infinity: past `k` times their reach, or nobody there to say it. */
function earshot(w: World, i: number, by: SpeakerKey, k = 1): number {
  const at = speakerAt(w, by, Math.max(0, speakingFor(w, by)));
  if (!at) return Infinity;
  const d = len(w.bodies.x[i] - at[0], w.bodies.y[i] - at[1]);
  return d < SPEAKERS[by].reach * k ? d : Infinity;
}
/** Is seat i near enough for line `key` to begin? A sound told in words is heard everywhere. */
export function hears(w: World, i: number, key: LineKey): boolean {
  const by = LINES[lineId(key)].by;
  return !by || earshot(w, i, by) < Infinity;
}

/** The middle of the screen that `seats` share, as the camera takes it (view3d.ts): between those on their feet, or between all if nobody is. */
function middle(w: World, seats: readonly number[]): [number, number] {
  const b = w.bodies, up = seats.some((i) => !b.downed[i]);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const i of seats) if (!up || !b.downed[i]) { x0 = Math.min(x0, b.x[i]); x1 = Math.max(x1, b.x[i]); y0 = Math.min(y0, b.y[i]); y1 = Math.max(y1, b.y[i]); }
  return [(x0 + x1) / 2, (y0 + y1) / 2];
}
/** The line to show on one screen, whose wizards are `seats`: of those they hear, the one whose speaker is nearest. */
export function captionNow(w: World, seats: readonly number[]): Line | undefined {
  let best: Line | undefined, d = Infinity;
  for (let p = 0; p < PLACES.length; p++) {
    const l = lineAt(w, p);
    if (!l?.by) continue;
    const at = SPEAKERS[l.by].seen ? speakerAt(w, l.by) : undefined;
    if (at && !framedFrom(...middle(w, seats), at, TALK.edge)) continue;
    for (const i of seats) {
      const e = earshot(w, i, l.by, TALK.follow); if (e < d) { d = e; best = l; }
    }
  }
  return best;
}
/** The far-off sound told in words now, or undefined: everybody hears it. */
export function soundNow(w: World): Line | undefined {
  for (let p = 0; p < PLACES.length; p++) { const l = lineAt(w, p); if (l && !l.by) return l; }
  return undefined;
}

/** Can a wizard hear line `id`? */
function anyHears(w: World, id: number): boolean {
  const by = LINES[id].by;
  if (!by) return true;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && w.bodies.kind[i] === KIND.wizard && earshot(w, i, by) < Infinity) return true;
  return false;
}

/**
 * Is line `id`, next at place p, still waiting for its speaker to come into the picture? The young guard's news waits for
 * him to run up into it (`TALK.shown` of nothing but this at most: then it is said from off the screen).
 */
function held(w: World, p: number, id: number): boolean {
  if (id !== lineId('gotIn') || inPicture(w, 'youngGuard')) return false;
  return ++w.talk!.state[p * SLOTS + TS.held] < T(TALK.shown);
}

/** Is speaker `by` on every wizard's screen and clear of the panel along its bottom, as the game camera frames them? */
export function inPicture(w: World, by: SpeakerKey): boolean {
  const at = speakerAt(w, by);
  if (!at) return false;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && w.bodies.kind[i] === KIND.wizard && !framed(w, i, at)) return false;
  return true;
}
/** Is a point on wizard i's screen, no more than `side` u to a side of them, and clear of the panel? */
export const framed = (w: World, i: number, at: readonly [number, number], side: number = TALK.picture.side): boolean => framedFrom(w.bodies.x[i], w.bodies.y[i], at, side);
/** Is a point on the screen that is centred on (x, y)? */
function framedFrom(x: number, y: number, at: readonly [number, number], side: number): boolean {
  const dx = at[0] - x, dy = at[1] - y;
  return Math.abs(dx) <= side && dy <= TALK.picture.south && dy >= -TALK.picture.north;
}

/** What a line sets off as it begins. */
function begin(w: World, id: number): void {
  if (id === lineId('getItLit')) askLight(w); // the crystal takes Fire from here on
  if (id !== lineId('hornTwice')) return;
  const [x, y] = drumAt(w);
  w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x, y, amount: 2, ev: EV.horn });
}

/** Each place's clock: ends the line that has had its time and starts the next one still wanted. */
export function tickTalk(w: World): void {
  const tk = w.talk!, st = tk.state;
  for (let p = 0; p < PLACES.length; p++) {
    if (p === YARD && hushed(w)) continue;
    const s = p * SLOTS, q = p * TALK.queue;
    if (st[s + TS.line]) {
      if (++st[s + TS.t] >= T(LINES[st[s + TS.line] - 1].seconds)) { st[s + TS.line] = 0; st[s + TS.gap] = T(TALK.gap); }
      continue;
    }
    if (st[s + TS.gap] > 0) { st[s + TS.gap]--; continue; }
    while (tk.queue[q] && w.clock[0] > tk.by[q]) drop(tk, p, q);
    // the first in the queue waits for someone to hear it, and the rest behind it: what people say to each other stays in order
    if (tk.queue[q] && anyHears(w, tk.queue[q] - 1) && !held(w, p, tk.queue[q] - 1)) { begin(w, tk.queue[q] - 1); st[s + TS.line] = tk.queue[q]; st[s + TS.t] = 0; st[s + TS.held] = 0; drop(tk, p, q); }
  }
  faceListener(w);
}

/** The sergeant turns to the nearest wizard while she speaks, unless the maul has her busy. The others who speak turn as they are drawn. */
function faceListener(w: World): void {
  if (speakingFor(w, 'sergeant') < 0 || w.bout!.state[BS.phase] !== BOUT_PHASE.wait) return;
  const at = speakerAt(w, 'sergeant');
  if (!at) return;
  const i = nearestSeat(w, at[0], at[1]);
  if (i >= 0) faceHer(w, w.bodies.x[i], w.bodies.y[i]);
}

/** Is a standing wizard within `r` u of (x, y)? */
function someoneNear(w: World, x: number, y: number, r: number): boolean {
  for (let i = 0; i < MAX_SEATS; i++) {
    if (w.seats.active[i] && w.bodies.kind[i] === KIND.wizard && len(w.bodies.x[i] - x, w.bodies.y[i] - y) < r) return true;
  }
  return false;
}
/** Says a line to whoever comes up to a marker, once nobody else there is talking, so it can't go stale in the queue. */
function greetAt(w: World, marker: string, key: LineKey, r: number = TALK.near): void {
  if (w.talk!.told[lineId(key)] || !quietFor(w, key)) return;
  const m = markerOf(w.def, marker);
  if (m && someoneNear(w, m.x, m.y, r)) say(w, key, 3);
}

/** What the yard says once its drum has stopped: only after a stop someone played (endDrum and a later start jump past this window). */
function tellAfter(w: World): void {
  const st = w.drum!.state;
  if ((!st[DS.entered] && !practiceDrum(w)) || drumOver(w) || !orderlySpeaks(w)) return;
  say(w, 'lampOut', 30); say(w, 'choked', 30); say(w, 'mend', 30); say(w, 'mostly', 30);
  say(w, 'hornTwice', 30); say(w, 'thatsUs', 30);
}

/** What the sergeant says in her lesson (yard-lesson.ts): each step's word once somebody is ready for it, never one that is behind everybody. */
function tellYard(w: World): void {
  const d = w.drum?.state;
  if (!d || !yardLaid(w) || d[DS.slept]) return;
  const phase = d[DS.phase], now = (at: number) => d[DS.t] === T(at);
  if (phase === DRUM_PHASE.done) {
    if (d[DS.t] <= 1 && drumCounted(w).some((i) => hopsOf(w, i) > 0)) say(w, 'thatllDo', 3, { first: true });
    tellAfter(w);
    return;
  }
  if (phase === DRUM_PHASE.split) {
    if (d[DS.split] === 2) for (const key of ['notRight', 'hitMiddle'] as const) unsay(w, key);
    if (d[DS.split] >= T(TALK.callOver)) say(w, 'comeHere', TALK.hold);
    for (const e of w.events) if (e.kind === 'hit' && e.tick === w.clock[0] && e.src === -1 && e.who < MAX_SEATS && w.bout!.state[BS.phase] === BOUT_PHASE.lean) say(w, 'again', 2, { again: 1, first: true });
    return;
  }
  if (phase !== DRUM_PHASE.calm) {
    if (phase === DRUM_PHASE.breaking && now(TALK.wrong)) { for (const key of ['hitOne', 'many', 'dangerous'] as const) unsay(w, key); say(w, 'notRight', 2, { first: true }); }
    if (phase === DRUM_PHASE.wild && (now(0) || outsideRing(w))) say(w, 'hitMiddle', 4, { again: TALK.again });
    return;
  }
  if (!drumCounted(w).length || sergeantAway(w)) return; // (she is at the gate, or on her way back from it)
  if (!w.talk!.told[lineId('dangerous')]) {
    if (waiting(w, 'theSergeant')) unsay(w, 'theSergeant'); // too late to tell of her
    say(w, 'dangerous', TALK.hold);
    return;
  }
  if (!lineDone(w, 'dangerous')) return;
  if (stepOver(w, 'blade') && !someDid(w, DID.strike)) say(w, 'hitOne', TALK.hold);
  if (stepOver(w, 'strike') && yetTo(w, DID.fold)) { if (waiting(w, 'hitOne')) unsay(w, 'hitOne'); say(w, 'many', TALK.hold); }
}

/** One of the hurt by the road calls as they come into a wizard's picture, once, while whoever it is about (wayfarer k) is still hurt. */
function callFor(w: World, k: number, key: LineKey): void {
  if (!w.inf || w.inf.waySlot[k] < 0) return;
  if (w.inf.wayT[k]) { unsay(w, key); return; }
  const at = speakerAt(w, LINES[lineId(key)].by!);
  if (!at || w.talk!.told[lineId(key)] || !quietFor(w, key)) return;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && w.bodies.kind[i] === KIND.wizard && framed(w, i, at)) { say(w, key, 3); return; }
}

/** Where the guard at the road out looks once the well is free: at whoever comes, then, as he sends them on, up the road. Undefined: at nothing. */
export function roadGuardLooks(w: World): readonly [number, number] | undefined {
  const at = w.inf && speakerAt(w, 'roadGuard'), told = w.talk?.told[lineId('goOn')] ?? 0, well = infirmaryWell(w.def);
  if (!at || !well || !wellFree(w)) return undefined;
  const since = told ? (w.clock[0] + 1 - told) / T(1) : -1;
  if (since >= GUARD_TURNS && since < GUARD_BACK) {
    const [x, y] = roadAt(nearestOnRoad(at[0] - well.x, at[1] - well.y)[0] + 12);
    return [well.x + x, well.y + y];
  }
  const i = nearestSeat(w, at[0], at[1]);
  return i >= 0 && len(w.bodies.x[i] - at[0], w.bodies.y[i] - at[1]) < ROAD_GUARD_SENDS * 2 ? [w.bodies.x[i], w.bodies.y[i]] : undefined;
}

/** The guard at the road out: he stops whoever stands by him, again every `TALK.again`, till the well is free, and then sends them on, once; never over another line. */
function tellGuard(w: World): void {
  const at = w.inf && speakerAt(w, 'roadGuard');
  if (!at) return;
  const free = wellFree(w);
  if (free) unsay(w, 'notYet');
  if (!quietFor(w, 'goOn') || !someoneNear(w, at[0], at[1], free ? ROAD_GUARD_SENDS : ROAD_GUARD_NEAR)) return;
  if (!free) say(w, 'notYet', 3, { again: TALK.again });
  else if (!sergeantCame(w)) say(w, 'goOn', 3); // (with the battery won nobody needs them there)
}

/** The camp once the well is free (camp.ts): whom first, Bram on his feet again, the row beside him, and a row further off for whoever stands idle. */
function tellCamp(w: World): void {
  const inf = w.inf!, bram = inf.phase[OLD], since = inf.phaseT[OLD];
  if (inf.state[IS.free] < T(4) && bram === PT.down) say(w, 'himFirst', 4);
  if (bram === PT.safe && inf.by[OLD] >= 0 && since < T(1)) { unsay(w, 'himFirst'); say(w, 'bramUp', 3); }
  if (bram === PT.safe && since < T(8) && rowLit(w, 0) && rowWaits(w, 0)) say(w, 'wholeRow', 6);
  if (rowCalls(w, ROWS.length - 1)) say(w, 'overHere', 4);
}

/** The road down: the sergeant's word at the main gate and, once the yard is over, the guard there, the nurse at the infirmary's, the guard past it. */
function tellRoad(w: World): void {
  // what was true of the well only while it was choked is dropped once it is mended
  if (w.inf && wellFree(w)) unsay(w, 'wellLight');
  else if (w.inf && drumStopped(w)) greetAt(w, 'court--gate-battery', 'wellLight');
  if (w.inf && !wellFree(w)) greetAt(w, 'infirmary--gate-court', 'thorns');
  if (w.inf && wellFree(w)) tellCamp(w);
  // where next, as the road up opens (its lamps come on with it)
  if (w.inf && roadOpen(w) && roadOpenFor(w) < 1) say(w, 'moreUp', 8);
  // called for the first of the sinking, as she lies down
  if (w.inf && isSinking(w, SHIELD) && w.inf.sink[SHIELD] < T(PATIENT.sink)) say(w, 'going', 2, { first: true });
  // for each who passes out, as she comes for them
  if (w.inf) for (let k = 0; k < PATIENTS.length; k++) if (w.inf.phase[k] === PT.out && w.inf.phaseT[k] >= T(1) && w.inf.phaseT[k] < T(2)) say(w, 'haveThis', 3, { again: 1.5, first: true });
  // the hurt on the road up
  callFor(w, 0, 'benchCall'); callFor(w, 2, 'pairCall');
  if (justWell(w, 0)) say(w, 'benchThanks', 3);
  if (justWell(w, 1)) say(w, 'pairThanks', 3);
  if (settingOff(w, 0)) say(w, 'benchOff', 3);
  if (settingOff(w, 1)) say(w, 'pairOff', 3);
  if (soldierStartled(w)) say(w, 'startled', 1.5, { first: true });
  if ((w.ambush?.state[AS.sat] ?? 0) > T(AMBUSH.asks)) say(w, 'lawnDown', 2, { again: AMBUSH.asksAgain });
  else unsay(w, 'lawnDown');
  if (ambushThanks(w, TALK.thanks)) say(w, 'thanks', TALK.thanks, { first: true });
  if (soldierGoing(w)) say(w, 'toCamp', 4);
  tellGuard(w);
}

/** The battery's end: the sergeant as she runs in, once the fight is won, and as the glass sets off. */
function tellBattery(w: World): void {
  const d = w.battery;
  if (!d || sergeantAtGate(w) < 0) return;
  const step = w.enc.state[1];
  if (step === BSTEP.hands && sergeantArrives(w)) say(w, 'keepAt', 3, { first: true });
  if (step === BSTEP.after && d.mend[0] >= T(TALK.won) && (byCrystal(w) || d.mend[0] >= T(TALK.wonLatest))) say(w, 'getItLit', 5, { first: true });
  if (step === BSTEP.repair && d.wellT[2] >= T(GLASS.from)) say(w, 'goWest', 5, { first: true });
}

/** The soldier at the shield fight: as Shield has landed, once somebody has the cart in view that stops the wall, while he sits hurt, as the first goblins get at its fire, and as the wall stands shut. */
function tellShield(w: World): void {
  if (flameOn(w) && w.flame!.state[FS.phase] === FLAME_PHASE.done) {
    unsay(w, 'stamping');
    if (wallShut(w) >= 0) say(w, 'itHolds', 6, { first: true });
    if (bearsNews(w)) say(w, 'noWater', 12, { first: true });
  }
  if (!flameFought(w)) return;
  const st = w.flame!.state;
  if (resting(w) && st[FS.calm] >= T(FLAME.landed)) say(w, 'putItUp', 2, { first: true });
  if (st[FS.sight] >= T(FLAME.seen) && !st[FS.held]) say(w, 'cantClose', 3, { first: true });
  if (st[FS.sat] > T(FLAME.asks)) say(w, 'needLife', 2, { again: FLAME.asksAgain });
  else unsay(w, 'needLife');
  if (w.flame!.wedge[FW.stamp] > 0 && st[FS.held]) say(w, 'stamping', 1.5, { first: true });
}

/** The dry basin: the well's keeper as somebody comes up to her, and once the well is clear and nobody goes to it; the bucket people as the water starts to fill it, and once it is full. */
function tellBasin(w: World): void {
  const p = basinPhase(w), i = bucketHand(w, 0);
  if (i < 0) return;
  if (p === BASIN_PHASE.well) {
    const at = speakerAt(w, 'wellKeeper')!, s = nearestSeat(w, ...at);
    if (s >= 0 && framed(w, s, at) && byWell(w, BASIN.stone)[1] + OLD_STONE.d / 2 - w.bodies.y[s] <= BASIN.heard) say(w, 'offMyWell', 4, { first: true });
    if (w.basin!.state[BA.idle] >= T(BASIN.calls)) say(w, 'nowTheWell', 4, { first: true }); else unsay(w, 'nowTheWell');
    if (basinWellClear(w)) unsay(w, 'offMyWell');
  } else { unsay(w, 'offMyWell'); unsay(w, 'nowTheWell'); }
  if (p === BASIN_PHASE.fill) say(w, 'itsComing', 3, { first: true });
  if (p >= BASIN_PHASE.run) say(w, 'gotAway', 4, { first: true });
}

/** A world whose places speak: the drill in the yard and the road to the infirmary. */
export function withTalk(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); w.talk = newTalk(); },
    director: (w) => { m.director(w); tellYard(w); tellRoad(w); tellBattery(w); tellShield(w); tellBasin(w); tickTalk(w); },
    pools: (w) => [...(m.pools?.(w) ?? []), w.talk!],
  };
}
