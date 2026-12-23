/**
 * Spoken lines in the opening: at each place one at a time from a short queue, heard near whoever says them (speakers.ts),
 * holding nobody.
 *
 * What has been said lives in w.talk, so it is the same for everyone and survives a rollback and a late joiner. A line
 * is queued with a time by which it must start, and is dropped if its moment passes; none starts with nobody to hear it.
 * While the sergeant's maul is moving the yard's line is put away and its clock stands.
 * why: code/2026-12-22-captions-in-state, code/2026-12-22-lines-come-from-speakers
 */
import { siteOf } from './battery';
import { ROWS, rowCalls, rowLit, rowWaits } from './camp';
import { sergeantCame, sergeantSpeaks } from './battery-guard';
import { BSTEP } from './battery-waves';
import { BOUT_PHASE, BOUT_SEAT, BS, faceHer, onFloor } from './bout';
import { glassJamAt } from './battery-glass';
import { T } from './config';
import { DRUM_PHASE, DS, STRAW_OUT, drumAt, drumOver, practiceDrum } from './drum';
import { len } from './geom';
import { IS, infirmaryWell, wellFree } from './infirmary';
import { LEAD } from './guide';
import { LINE, atLine, atPlace, lineLaid, lineShow } from './line-bout';
import { LINES, lineId, linePlace, type Line, type LineKey } from './lines';
import type { Mode } from './mode';
import { orderlySpeaks } from './orderly';
import { PATIENT, PT, isSinking, nearestOnRoad, roadAt } from './patients';
import { OLD, PATIENTS } from './patients-roster';
import { markerOf } from './room';
import { PLACES, SPEAKERS, nearestSeat, speakerAt, type Place, type SpeakerKey } from './speakers';
import { roadOpen, roadOpenFor } from './way-on';
import { justWell } from './wayside';
import { EV, KIND, MAX_SEATS, type Talk, type World } from './world';

export const TALK = {
  /** Lines that can wait their turn at one place. */
  queue: 8,
  /** s of quiet between two lines. */
  gap: 0.3,
  /** s the sergeant lets somebody else finish before she says why she is coming. */
  hold: 5,
  /** s after the practice drum stops before anyone speaks (in the opening the orderly first runs to the old soldier). */
  quiet: 3,
  /** s before the old soldier calls again, while someone stays outside the arms. */
  again: 14,
  /** A line once begun is followed out to this many times its speaker's reach, so walking on doesn't cut it short. */
  follow: 1.5,
  /** u from a marker that brings out its line. */
  near: 9,
  /** s at most the young guard's news waits for him to be in the picture, and the u from a wizard that is, to each side, south and north (the panel covers the south). */
  shown: 3, picture: { side: 22, south: 8, north: 13 },
  /** u from the main gate she calls after whoever makes for it, from the yard beside it. */
  call: 16,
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
function unsay(w: World, key: LineKey): void {
  const tk = w.talk!, id = lineId(key), p = PLACE_OF[id], q = p * TALK.queue;
  if (tk.state[p * SLOTS + TS.line] === id + 1) tk.state[p * SLOTS + TS.line] = 0;
  for (let k = q + TALK.queue - 1; k >= q; k--) if (tk.queue[k] === id + 1) drop(tk, p, k);
}

/** Is line `key` still waiting its turn? */
function waiting(w: World, key: LineKey): boolean {
  const id = lineId(key), q = PLACE_OF[id] * TALK.queue;
  return w.talk!.queue.subarray(q, q + TALK.queue).includes(id + 1);
}

/** Has line `key` been said, or dropped for want of anyone to hear it: asked for, and no longer waiting or being said? */
export function lineDone(w: World, key: LineKey): boolean {
  const tk = w.talk, id = lineId(key);
  return !!tk && !!tk.told[id] && !waiting(w, key) && tk.state[PLACE_OF[id] * SLOTS + TS.line] !== id + 1;
}

/** Is nothing being said or waiting where line `key` belongs? */
function quietFor(w: World, key: LineKey): boolean {
  const tk = w.talk!, p = PLACE_OF[lineId(key)];
  return !tk.state[p * SLOTS + TS.line] && !tk.queue[p * TALK.queue];
}

/** Is the sergeant's maul on the move? Nobody should be reading then. */
function hushed(w: World): boolean {
  // a sleeping yard's exercise stands where it was left: nobody is there to watch the maul
  // (nor is it meant for anyone while she and the old soldier show it)
  if (!w.bout || drumOver(w) || w.drum!.state[DS.slept] || lineShow(w)) return false;
  return w.bout.state[BS.phase] === BOUT_PHASE.swing;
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

/** The line to show on one screen, whose wizards are `seats`: of those they hear, the one whose speaker is nearest. */
export function captionNow(w: World, seats: readonly number[]): Line | undefined {
  let best: Line | undefined, d = Infinity;
  for (let p = 0; p < PLACES.length; p++) {
    const l = lineAt(w, p);
    if (!l?.by) continue;
    for (const i of seats) { const e = earshot(w, i, l.by, TALK.follow); if (e < d) { d = e; best = l; } }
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
/** Is a point on wizard i's screen and clear of the panel? */
function framed(w: World, i: number, at: readonly [number, number]): boolean {
  const dx = at[0] - w.bodies.x[i], dy = at[1] - w.bodies.y[i];
  return Math.abs(dx) <= TALK.picture.side && dy <= TALK.picture.south && dy >= -TALK.picture.north;
}

/** What a line sets off as it begins. */
function begin(w: World, id: number): void {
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

/** The sergeant turns to the nearest wizard while she speaks, unless the exercise has her busy. The others who speak turn as they are drawn. */
function faceListener(w: World): void {
  if (speakingFor(w, 'sergeant') < 0 || lineShow(w)) return; // (in the show she speaks to the old soldier)
  const ph = w.bout!.state[BS.phase], at = speakerAt(w, 'sergeant');
  if (!at || (ph !== BOUT_PHASE.wait && !(ph === BOUT_PHASE.clear && atPlace(w)))) return;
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
  if (!st[DS.entered] || drumOver(w) || !(practiceDrum(w) ? st[DS.t] >= T(TALK.quiet) : orderlySpeaks(w))) return;
  say(w, 'lampOut', 30); say(w, 'choked', 30); say(w, 'mend', 30); say(w, 'mostly', 30);
  say(w, 'hornTwice', 30); say(w, 'thatsUs', 30);
  // what the horn means, while you are still there to hear it: before the orderly leads off (guide.ts)
  if (w.battery) say(w, 'horn', 30);
}

/** Has any wizard the sergeant in view? */
function seesYard(w: World): boolean {
  const at = speakerAt(w, 'sergeant');
  return !!at && someoneNear(w, at[0], at[1], LEAD.sees);
}

/** What the yard says while the sergeant plays the goblin (line-bout.ts), each on the tick its moment starts, and while the drum is loose. */
function tellYard(w: World): void {
  if (!lineLaid(w) || w.drum!.state[DS.slept]) return;
  if (w.drum!.state[DS.phase] === DRUM_PHASE.done) { tellAfter(w); return; }
  const st = w.bout!.state, d = w.drum!.state, now = st[BS.t] === 0, p = st[BS.phase];
  if (d[DS.phase] === DRUM_PHASE.wild) {
    const [cx, cy] = drumAt(w);
    let outside = !w.talk!.told[lineId('wontShut')];
    for (let i = 0; i < MAX_SEATS; i++) outside ||= !!w.seats.active[i] && onFloor(w, i) && len(w.bodies.x[i] - cx, w.bodies.y[i] - cy) > STRAW_OUT;
    if (outside) say(w, 'wontShut', 4, { again: TALK.again });
  }
  if (d[DS.phase] !== DRUM_PHASE.calm) return;
  if (st[BS.show]) {
    // (news of nothing to whoever can't see the yard and hasn't been told who she is)
    if (now && p === BOUT_PHASE.tap && (lineDone(w, 'theSergeant') || seesYard(w))) say(w, 'goneBram', 1, { again: 1 });
    return;
  }
  if (st[BS.brief] === T(LINE.brief)) {
    unsay(w, 'goneBram');
    for (const key of ['theSergeant', 'helpHere'] as const) if (waiting(w, key)) unsay(w, key); // she has seen them: too late to tell of her, or call her
    say(w, 'gateLine', TALK.hold, { first: true });
    // a friend is still speaking: her time to say why runs from when she begins
    if (waiting(w, 'gateLine')) st[BS.brief]++;
  }
  if (!now) return;
  if (p === BOUT_PHASE.raise && st[BS.fresh]) say(w, 'whenFalls', 1, { again: 1, first: true });
  if (p === BOUT_PHASE.open) {
    unsay(w, 'whenFalls');
    let can = false; // somebody still up who has yet to land one
    for (let i = 0; i < MAX_SEATS; i++) can ||= atLine(w, i) && !(w.bout!.seat[i] & (BOUT_SEAT.beaten | BOUT_SEAT.done));
    if (can) say(w, 'hitHard', 0.5, { again: 4, first: true });
  }
  if (p === BOUT_PHASE.thrown) unsay(w, 'hitHard');
  if (p === BOUT_PHASE.tap) say(w, 'gone', 1, { again: 1, first: true });
  if (p === BOUT_PHASE.kneel) say(w, 'notPast', 1, { first: true });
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
  // called after whoever goes on down the road, whatever they did in the yard: with its drill still to do, only once they are past its steps, as the way in is by the main gate too
  const over = !!w.drum && w.drum.state[DS.phase] === DRUM_PHASE.done;
  // (after a drill someone played she says it in the yard, tellAfter)
  if (w.battery && !sergeantCame(w) && !(over && w.drum!.state[DS.entered] && !drumOver(w))) greetAt(w, over ? 'court--gate-battery' : 'road-thorns-0-2', 'horn', over ? TALK.call : TALK.near);
  if (over) greetAt(w, 'court--gate-battery', 'wellLight');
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
  tellGuard(w);
}

/** The battery's end: the sergeant as she runs to the party, and the crunch as the returning glass jams, out of everyone's sight. */
function tellBattery(w: World): void {
  if (w.battery && siteOf(w.def).lotus) {
    if (sergeantSpeaks(w, w.enc.state[1] === BSTEP.after)) say(w, 'thatWasTwo', 5, { first: true });
  }
  if (w.battery && w.battery.wellT[2] === glassJamAt(w.def)) say(w, 'crunch', 4);
}

/** A world whose places speak: the drill in the yard and the road to the infirmary. */
export function withTalk(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); w.talk = newTalk(); },
    director: (w) => { m.director(w); tellYard(w); tellRoad(w); tellBattery(w); tickTalk(w); },
    pools: (w) => [...(m.pools?.(w) ?? []), w.talk!],
  };
}
