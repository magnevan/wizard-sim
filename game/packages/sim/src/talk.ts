/**
 * Spoken lines in the opening: one caption at a time, a short queue, shown to every player and holding nobody.
 *
 * What has been said lives in w.talk, so it is the same for everyone and survives a rollback and a late joiner. A line
 * is queued with a time by which it must start, and is dropped if its moment passes. While the sergeant's maul is moving
 * the line on screen is put away and its clock stands. why: code/2026-12-22-captions-in-state
 */
import { siteOf } from './battery';
import { sergeantCame, sergeantSpeaks } from './battery-guard';
import { BSTEP } from './battery-waves';
import { BOUT_PHASE, BOUT_SEAT, BS, onFloor } from './bout';
import { glassJamAt } from './battery-glass';
import { T } from './config';
import { DID, DRUM, DRUM_PHASE, DS, STRAW_OUT, drumAt, drumOver } from './drum';
import { len } from './geom';
import { IS, infirmaryWell, wellFree } from './infirmary';
import { LINE, atLine, lineBout } from './line-bout';
import { LINES, lineId, type LineKey } from './lines';
import type { Mode } from './mode';
import { PATIENT, PT, isSinking } from './patients';
import { PATIENTS } from './patients-roster';
import { markerOf } from './room';
import { stationOn } from './tents';
import { WAYSIDE, justWell } from './wayside';
import { KIND, MAX_SEATS, type Talk, type World } from './world';

export const TALK = {
  /** Lines that can wait their turn. */
  queue: 6,
  /** s of quiet between two lines. */
  gap: 0.3,
  /** s after the drum stops before anyone speaks. */
  quiet: 3,
  /** s before the old soldier calls again, while someone stays outside the arms. */
  again: 14,
  /** u from a marker that brings out its line. */
  near: 9,
  /** s after the well runs dry the horn is heard. */
  horn: 0.8,
  /** u from the main gate she calls after whoever makes for it, from the yard beside it. */
  call: 16,
} as const;

/** The guard at the road out (client view3d/townsfolk.ts): where from the infirmary's well he stands (u), and how near he is heard. */
export const ROAD_GUARD = { fromWell: [90, 40], heard: 6 } as const;

/** The woman with the shield's place among the patients. */
const SHIELD = PATIENTS.findIndex((p) => p.id === 'shield');

/** w.talk.state slots. `line` is a line's id plus one (0: none). */
const TS = { line: 0, t: 1, gap: 2 } as const;

export const newTalk = (): Talk => ({
  state: new Int32Array(3), queue: new Int32Array(TALK.queue), by: new Int32Array(TALK.queue), told: new Int32Array(LINES.length),
});

/** Queues a line to start within `wait` s. Each is said once; with `again`, anew after that many s; `first` puts it ahead of those waiting. */
export function say(w: World, key: LineKey, wait: number, { again = 0, first = false } = {}): void {
  const tk = w.talk;
  if (!tk) return;
  const id = lineId(key), now = w.clock[0], last = tk.told[id];
  if (last && (!again || now + 1 - last < T(again))) return;
  const free = tk.queue.indexOf(0);
  if (free < 0) return; // full: it is asked again next tick while its moment lasts
  const at = first ? 0 : free;
  if (first) { tk.queue.copyWithin(1, 0, free); tk.by.copyWithin(1, 0, free); }
  tk.queue[at] = id + 1; tk.by[at] = now + T(wait); tk.told[id] = now + 1;
}

/** Takes a line back, waiting or on screen: what it answered is past. */
function unsay(w: World, key: LineKey): void {
  const tk = w.talk!, id = lineId(key) + 1;
  if (tk.state[TS.line] === id) tk.state[TS.line] = 0;
  for (let k = tk.queue.indexOf(id); k >= 0; k = tk.queue.indexOf(id)) { tk.queue.copyWithin(k, k + 1); tk.by.copyWithin(k, k + 1); tk.queue[tk.queue.length - 1] = 0; tk.by[tk.by.length - 1] = 0; }
}

/** Is the sergeant's maul on the move? Nobody should be reading then. */
function hushed(w: World): boolean {
  // a sleeping yard's bout stands where it was left: nobody is there to watch the maul
  if (!w.bout || drumOver(w) || w.drum!.state[DS.slept]) return false;
  const p = w.bout.state[BS.phase];
  return p === BOUT_PHASE.swing || p === BOUT_PHASE.thrust || p === BOUT_PHASE.lift;
}

/** The line to show now, or undefined. */
export const captionNow = (w: World) => (w.talk && w.talk.state[TS.line] && !hushed(w) ? LINES[w.talk.state[TS.line] - 1] : undefined);
/** u from the well its nurses are heard, and from the hurt on the road up. */
const EARSHOT = { well: 45, wayside: 30 } as const;
/** Is seat i near enough to hear line `key`? A line with no place of its own is heard everywhere. */
export function hears(w: World, i: number, key: string): boolean {
  const well = infirmaryWell(w.def), nurse = key === 'feeds' || key === 'going' || key === 'haveThis', k = key === 'benchThanks' ? 0 : key === 'pairThanks' ? 1 : -1;
  if (!well || (!nurse && k < 0)) return true;
  const [x, y] = nurse ? [0, 0] : WAYSIDE[k].at;
  return len(w.bodies.x[i] - well.x - x, w.bodies.y[i] - well.y - y) < (nurse ? EARSHOT.well : EARSHOT.wayside);
}
/** How long the line on show has been up, in seconds. */
export const captionTime = (w: World) => (w.talk ? w.talk.state[TS.t] / T(1) : 0);

function take(tk: Talk): number {
  const line = tk.queue[0];
  tk.queue.copyWithin(0, 1); tk.by.copyWithin(0, 1);
  tk.queue[tk.queue.length - 1] = 0; tk.by[tk.by.length - 1] = 0;
  return line;
}

/** The caption's clock: ends the line that has had its time and starts the next one still wanted. */
export function tickTalk(w: World): void {
  const tk = w.talk!, st = tk.state;
  if (hushed(w)) return;
  if (st[TS.line]) {
    if (++st[TS.t] >= T(LINES[st[TS.line] - 1].seconds)) { st[TS.line] = 0; st[TS.gap] = T(TALK.gap); }
    return;
  }
  if (st[TS.gap] > 0) { st[TS.gap]--; return; }
  while (tk.queue[0]) {
    const late = w.clock[0] > tk.by[0], line = take(tk);
    if (!late) { st[TS.line] = line; st[TS.t] = 0; return; }
  }
}

/** Is a standing wizard within `r` u of (x, y)? */
function someoneNear(w: World, x: number, y: number, r: number): boolean {
  for (let i = 0; i < MAX_SEATS; i++) {
    if (w.seats.active[i] && w.bodies.kind[i] === KIND.wizard && len(w.bodies.x[i] - x, w.bodies.y[i] - y) < r) return true;
  }
  return false;
}
/** Says a place's line to whoever comes up to its marker, once nobody else is talking, so it can't go stale in the queue. */
function greetAt(w: World, marker: string, key: LineKey, r: number = TALK.near): void {
  const tk = w.talk!;
  if (tk.told[lineId(key)] || tk.state[TS.line] || tk.queue[0]) return;
  const m = markerOf(w.def, marker);
  if (m && someoneNear(w, m.x, m.y, r)) say(w, key, 3);
}

/** What the yard says, from where the drill has got to. */
function tellYard(w: World): void {
  const d = w.drum!, st = d.state, phase = st[DS.phase];
  if (!st[DS.laid]) return;
  if (phase === DRUM_PHASE.done) {
    // only after a stop someone played (endDrum and a later start jump past this window)
    if (st[DS.entered] && st[DS.t] >= T(TALK.quiet) && st[DS.t] < T(DRUM.replay)) {
      say(w, 'choked', 30); say(w, 'mend', 30); say(w, 'mostly', 30); say(w, 'thatsUs', 30);
    }
    return;
  }
  let here = false, outside = false, struck = false, folded = false;
  const [cx, cy] = drumAt(w);
  for (let i = 0; i < MAX_SEATS; i++) {
    struck ||= !!(d.did[i] & DID.strike); folded ||= !!(d.did[i] & DID.fold);
    if (!w.seats.active[i] || !onFloor(w, i)) continue;
    here = true;
    outside ||= len(w.bodies.x[i] - cx, w.bodies.y[i] - cy) > STRAW_OUT;
  }
  const bt = w.bout!.state[BS.phase];
  if (phase === DRUM_PHASE.calm) {
    if (bt === BOUT_PHASE.wait) {
      if (here) { say(w, 'greet', 8); say(w, 'greet2', 15); }
      if (folded) unsay(w, 'both');
      else if (struck) say(w, 'both', 6, { first: true }); // the hint is for the straw in front of you now
    } else {
      unsay(w, 'greet'); unsay(w, 'greet2'); unsay(w, 'both'); // past, once she has raised her maul
      say(w, 'hitBack', 4); say(w, 'notUs', 12);
      if (bt === BOUT_PHASE.raise) say(w, 'dontWalk', 3, { first: true });
      if (bt === BOUT_PHASE.kneel) say(w, 'better', 4);
    }
  } else if (phase === DRUM_PHASE.wild && (outside || !w.talk!.told[lineId('wontShut')])) {
    say(w, 'wontShut', 4, { again: TALK.again });
  }
}

/** What is said while the sergeant plays the goblin (line-bout.ts), each on the tick its moment starts. */
function tellLine(w: World): void {
  const st = w.bout!.state, d = w.drum!.state, now = st[BS.t] === 0, p = st[BS.phase];
  if (d[DS.phase] === DRUM_PHASE.wild) {
    const [cx, cy] = drumAt(w);
    let outside = !w.talk!.told[lineId('wontShut')];
    for (let i = 0; i < MAX_SEATS; i++) outside ||= !!w.seats.active[i] && onFloor(w, i) && len(w.bodies.x[i] - cx, w.bodies.y[i] - cy) > STRAW_OUT;
    if (outside) say(w, 'wontShut', 4, { again: TALK.again });
  }
  if (d[DS.phase] !== DRUM_PHASE.calm) return;
  if (st[BS.show]) {
    if (now && p === BOUT_PHASE.tap) say(w, 'goneBram', 1, { again: 1 });
    return;
  }
  if (st[BS.brief] === T(LINE.brief)) { unsay(w, 'goneBram'); say(w, 'gateLine', 1, { first: true }); }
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

/**
 * The guard at the road out: repeated every `TALK.again` while someone stands by him, never over another line, and silent
 * while the drill is running, whose lines can't wait.
 */
function tellGuard(w: World): void {
  const tk = w.talk!, well = w.inf && infirmaryWell(w.def);
  if (!well) return;
  const d = w.drum?.state;
  if (d && d[DS.entered] && d[DS.phase] !== DRUM_PHASE.done && !d[DS.slept]) return;
  const free = wellFree(w);
  if (free) unsay(w, 'notYet');
  if (tk.state[TS.line] || tk.queue[0]) return;
  const [x, y] = ROAD_GUARD.fromWell;
  if (someoneNear(w, well.x + x, well.y + y, ROAD_GUARD.heard)) say(w, free ? 'goOn' : 'notYet', 3, { again: TALK.again });
}

/** The road down: the sergeant's word at the main gate and, once the yard is over, the guard there, the nurse at the infirmary's, the guard past it. */
function tellRoad(w: World): void {
  // said to whoever goes out by the main gate, whatever they did in the yard; once that is over, called after them sooner
  const over = !!w.drum && w.drum.state[DS.phase] === DRUM_PHASE.done;
  if (w.battery && !sergeantCame(w)) greetAt(w, 'court--gate-battery', 'horn', over ? TALK.call : TALK.near);
  if (over) greetAt(w, 'court--gate-battery', 'wellLight');
  if (w.inf && !wellFree(w)) greetAt(w, 'infirmary--gate-court', 'thorns');
  // two ways to help, said as the well comes free, unless both tents have their light by then
  if (w.inf && wellFree(w) && w.inf.state[IS.free] < T(4) && !(stationOn(w, 0) && stationOn(w, 1))) say(w, 'feeds', 4);
  // called for the first of the sinking, as she lies down
  if (w.inf && isSinking(w, SHIELD) && w.inf.sink[SHIELD] < T(PATIENT.sink)) say(w, 'going', 2, { first: true });
  // for each who passes out, as she comes for them
  if (w.inf) for (let k = 0; k < PATIENTS.length; k++) if (w.inf.phase[k] === PT.out && w.inf.phaseT[k] >= T(1) && w.inf.phaseT[k] < T(2)) say(w, 'haveThis', 3, { again: 1.5, first: true });
  // the hurt on the road up
  if (justWell(w, 0)) say(w, 'benchThanks', 3);
  if (justWell(w, 1)) say(w, 'pairThanks', 3);
  tellGuard(w);
}

/** The battery's end: the horn as the well runs dry, the sergeant as she runs to the party, and the crunch as the returning glass jams, out of everyone's sight. */
function tellBattery(w: World): void {
  if (w.battery && siteOf(w.def).lotus) {
    if (w.battery.wellT[1] > T(TALK.horn) && w.enc.state[1] <= BSTEP.hands) say(w, 'hornTwice', 4);
    if (sergeantSpeaks(w, w.enc.state[1] === BSTEP.after)) say(w, 'thatWasTwo', 5, { first: true });
  }
  if (w.battery && w.battery.wellT[2] === glassJamAt(w.def)) say(w, 'crunch', 4);
}

/** A world whose places speak: the drill in the yard and the road to the infirmary. */
export function withTalk(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); w.talk = newTalk(); },
    director: (w) => { m.director(w); if (lineBout(w)) tellLine(w); else if (w.drum) tellYard(w); tellRoad(w); tellBattery(w); tickTalk(w); },
    pools: (w) => [...(m.pools?.(w) ?? []), w.talk!],
  };
}
