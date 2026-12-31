/**
 * Trials of other rules as one switch, for the fights room (challenge-panel.ts): the same fight by today's rules or by a trial's.
 * A trial is a set of knobs of the Tune panel and nothing else, so a recording and a report carry it as they do any other tuning.
 * It is on for the fights room alone: never saved with the player's own tuning, and put back on leaving the room or as a match starts.
 * To add one, add a line to TRIALS. why: design/2026-12-31-a-blink-priced-by-distance
 */
import { findTunable } from '@wizard-sim/sim';

export interface Trial {
  /** Kept in ratings: never give it to another trial, nor change what `set` does once somebody has rated with it. */
  id: string;
  name: string;
  /** What is different, for who is about to play it. */
  says: string;
  /** Knobs by their id (sim tuning.ts) and what they are turned to. */
  set: Readonly<Record<string, number>>;
}

export const TODAY: Trial = { id: '', name: "Today's", says: 'The game as it is: a Blink costs 40 at any distance, and only thorns and a roof\'s walls stop it.', set: {} };
export const TRIALS: readonly Trial[] = [
  { id: 'blink-far', name: 'Long Blinks cost more', says: 'A Blink costs 40 up to 12 units and more beyond: 60 at 20 units. One you can\'t pay for costs nothing, and a ghost of you shows how far you could go.', set: { 'casting.blinkPerU': 2.5 } },
  { id: 'blink-stops', name: 'Walls stop Blinks', says: 'Rock, walls and big enemies stop a Blink, small enemies don\'t. A stopped one costs nothing, and a ghost of you shows where you could go.', set: { 'casting.blinkStops': 2 } },
  { id: 'blink-both', name: 'Both', says: 'Long Blinks cost more, and rock, walls and big enemies stop them. A refused one costs nothing, and a ghost of you shows where you could go.', set: { 'casting.blinkPerU': 2.5, 'casting.blinkStops': 2 } },
];
/** Every knob a trial turns. */
const KNOBS = [...new Set(TRIALS.flatMap((t) => Object.keys(t.set)))];

export const trialNamed = (id: string): Trial | undefined => TRIALS.find((t) => t.id === id);

/** The rules that are on: TODAY, a trial (also where the Tune panel turned the same knobs), or null where those knobs stand otherwise. */
export function rulesOn(): Trial | null {
  return [TODAY, ...TRIALS].find((t) => KNOBS.every((id) => { const k = findTunable(id)!; return k.get() === (t.set[id] ?? k.def); })) ?? null;
}

/** The knobs the switch has turned: what each was before, and what it was turned to. */
const held = new Map<string, { was: number; now: number }>();

/** Turns every knob a trial has to this one's value, or back to the game's own. Other knobs stay as they are. */
export function playBy(t: Trial): void {
  dropTrial();
  for (const id of KNOBS) {
    const k = findTunable(id)!, was = k.get(), now = t.set[id] ?? k.def;
    if (was !== now) { held.set(id, { was, now }); k.set(now); }
  }
}

/** Puts back what the switch turned, but for a knob the player has turned since. True: something was. */
export function dropTrial(): boolean {
  const had = held.size > 0;
  for (const [id, h] of held) { const k = findTunable(id)!; if (k.get() === h.now) k.set(h.was); }
  held.clear();
  return had;
}

/** A tuning without the switch's part in it: what the player's own is (tune-io.ts saves that). */
export function withoutTrial(map: Readonly<Record<string, number>>): Record<string, number> {
  const out = { ...map };
  for (const [id, h] of held) {
    const def = findTunable(id)!.def;
    if ((map[id] ?? def) !== h.now) continue;
    if (h.was === def) delete out[id]; else out[id] = h.was;
  }
  return out;
}
