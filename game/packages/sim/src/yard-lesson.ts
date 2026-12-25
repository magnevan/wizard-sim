/**
 * The sergeant's lesson in the guards' yard, in plain steps that wait for you (docs/decisions/design/2026-12-22-four-plain-steps.md). It
 * runs in the opening's yard (yard-gate.ts) and in the practice room, on her body and state from bout.ts and the drum's
 * phases (drum.ts). She never leaves her place.
 *
 *   CALM      a wizard comes onto the floor: she says why they are here, and to make a blade. Then a goblin to hit, then a
 *             pair to Sweep, which she shows once: SPIN, her maul all the way round, touching nobody. What is left to do is
 *             each wizard's own (DID).
 *   BREAKING, WILD, BRAKE   the last of those Sweeps was too much for the drum; she only calls out (talk.ts).
 *   SPLIT     it has been stopped. WAIT at her place, till a wizard who has yet to hop her blow twice walks up to her: the
 *             maul goes up (RAISE), slowly the first time for each, falls (SWING) on everybody near, lies there (LEAN), and is
 *             taken back (LOWER). A hop pressed while it falls beats it (bout.ts hopNow); it knocks back whoever it fell on
 *             and didn't, never somebody who has learned it or walked in late.
 *   DONE      everyone at it has hopped twice, or YARD_LESSON.limit s from the split.
 *
 * With more than one wizard a step ends when each at it has done it, or YARD_LESSON.wait s after the first did (stepOver).
 * why: code/2026-12-25-lesson-waits-for-friends
 *
 * All of it lives in w.bout and her body, and runs inside step(). why: code/2026-12-22-four-steps-in-the-yard
 */
import { ARCH } from './archetypes';
import { BOUT, BOUT_PHASE, BOUT_SEAT, BS, dodged, faceHer, glance, go, layHer, markHops, meet, onFloor, steady } from './bout';
import { T } from './config';
import { DID, DRUM_PHASE, DS, STRAW_OUT, drumAt, drumCounted, endLesson, flungBy, practiceDrum } from './drum';
import { len } from './geom';
import { roadGroups } from './road';
import { lineBegun, lineDone } from './talk';
import { KIND, MAX_SEATS, type World } from './world';

export const YARD_LESSON = {
  /** u from the drum's middle: her place, clear of the straw, and the old soldier's, by the way in: near whoever is at the straw there, and well off her maul. */
  herX: 10.5, herY: 2, bramX: 4.9, bramY: 8.8,
  /** s of the spin: the maul drawn back, all the way round, and brought home. */
  wind: 0.45, spin: 0.75, home: 0.6,
  /** u nobody should be within for the spin, and s she waits for them to step back before she does it over their heads. */
  clear: 3.4, clearFor: 3,
  /** u from her that is walked up to her. */
  near: 3.4,
  /** s the maul is up: the first time for a wizard, and after. */
  raiseLong: 2.4, raise: 1.3,
  /** s with nobody left under it before she takes it down again; s it lies where it fell, and s to take it back. */
  gone: 0.6, lean: 0.9, lower: 0.45,
  /** Hops each. */
  hops: 2,
  /** s a step waits for friends once the first has done it. */
  wait: 8,
  /** s after the drum split that it is over whoever has hopped, and the same for whoever is still at it. */
  limit: 40, longest: 55,
  /** u a thorn knot on the road is near: whoever went past the yard needs their runes there. */
  thorns: 10,
} as const;

/** The old soldier, no body: he stands, lies knocked down, or sits hurt where he fell. */
export const BRAM = { stand: 0, down: 1, sit: 2 } as const;
/** u the straw that hits him knocks him, and s that takes; s he takes to sit up once the drum has stopped. */
export const BRAM_AT = { knock: 1, slide: 0.3, sit: 2 } as const;

/** Is the yard laid out: is the old soldier somewhere in it (w.bout.at)? */
export const yardLaid = (w: World): boolean => !!w.bout && (practiceDrum(w) || w.drum!.state[DS.laid] === 1);
/** Is she still waiting for somebody to teach? */
export const lessonAwaits = (w: World): boolean => yardLaid(w) && w.bout!.state[BS.her] >= 0 && w.drum!.state[DS.phase] === DRUM_PHASE.calm && !lineBegun(w, 'dangerous');

/** Her body at her place (unless she is `gone` to the battery) and the old soldier at his, once the drum is laid. `over`: the drum was stopped before anyone came. */
export function layLesson(w: World, over = false, gone = false): void {
  const [x, y] = drumAt(w);
  if (!gone) layHer(w, x + YARD_LESSON.herX, y + YARD_LESSON.herY);
  restart(w);
  if (over) quietLesson(w);
}

/** The lesson over where it stands, for a yard ended early: no blow left hanging, and the old soldier sat where he is. */
export function quietLesson(w: World): void {
  const st = w.bout!.state;
  st[BS.t] = st[BS.dur] = st[BS.glanceT] = 0;
  st[BS.phase] = BOUT_PHASE.wait;
  st[BS.bram] = BRAM.sit; st[BS.bramT] = T(BRAM_AT.sit);
}

/** From the top. */
function restart(w: World): void {
  const bt = w.bout!, st = bt.state, [x, y] = drumAt(w);
  st[BS.shown] = st[BS.held] = st[BS.bram] = st[BS.bramT] = 0;
  st[BS.firstBlade] = st[BS.firstStrike] = st[BS.firstHop] = 0;
  for (let i = 0; i < MAX_SEATS; i++) bt.seat[i] &= BOUT_SEAT.in | BOUT_SEAT.asked;
  bt.at[0] = x + YARD_LESSON.bramX; bt.at[1] = y + YARD_LESSON.bramY;
  if (w.talk && practiceDrum(w)) { w.talk.told.fill(0); w.talk.queue.fill(0); } // (elsewhere it runs once, and others have spoken)
  go(w, BOUT_PHASE.wait);
}

type Step = 'blade' | 'strike' | 'hop';
/** (made when asked: this module and bout.ts import each other) */
const steps = (): Record<Step, { since: number; done: (w: World, i: number) => boolean }> => ({
  blade: { since: BS.firstBlade, done: (w, i) => (w.drum!.did[i] & (DID.blade | DID.strike)) !== 0 },
  strike: { since: BS.firstStrike, done: (w, i) => (w.drum!.did[i] & DID.strike) !== 0 },
  hop: { since: BS.firstHop, done: (w, i) => hopsOf(w, i) >= YARD_LESSON.hops },
});
/** Is a step of the lesson behind the party: each at it has done it, or the first did YARD_LESSON.wait s ago? */
export function stepOver(w: World, step: Step): boolean {
  const { since, done } = steps()[step], party = drumCounted(w);
  return party.length > 0 && (party.every((i) => done(w, i)) || w.bout!.state[since] > T(YARD_LESSON.wait));
}
/** Each step's clock, from the first who does it. */
function countSteps(w: World): void {
  const st = w.bout!.state, party = drumCounted(w);
  for (const { since, done } of Object.values(steps())) st[since] = party.some((i) => done(w, i)) ? st[since] + 1 : 0; // (who did it has gone: nobody waits)
}

/** How many of her blows wizard i has hopped, up to YARD_LESSON.hops. */
export const hopsOf = (w: World, i: number): number => (w.bout!.seat[i] & BOUT_SEAT.twice ? 2 : w.bout!.seat[i] & BOUT_SEAT.once ? 1 : 0);
/** Does wizard i still have her blow to learn, and stand on the floor able to? */
export const canHop = (w: World, i: number): boolean => onFloor(w, i) && !(w.bodies.down[i] > 0) && hopsOf(w, i) < YARD_LESSON.hops;
const from = (w: World, i: number): number => { const b = w.bodies, her = w.bout!.state[BS.her]; return len(b.x[i] - b.x[her], b.y[i] - b.y[her]); };
/** Has wizard i walked up to her for it? */
export const atHer = (w: World, i: number): boolean => canHop(w, i) && from(w, i) <= YARD_LESSON.near;

/** Is seat i's keys panel still kept away: nobody has asked for a rune yet, and they haven't found one? For a world that opens in the court. */
export const unasked = (w: World, i: number): boolean => !!w.teach && !!w.bout && !(w.bout.seat[i] & BOUT_SEAT.asked);

/** Each tick, wherever they are: who has been asked for a rune (the sergeant's first word, or the road's thorns), found one, or come too late to be asked. */
export function markAsked(w: World): void {
  const s = w.seats, b = w.bodies, seat = w.bout!.seat, begun = w.drum!.state[DS.phase] !== DRUM_PHASE.calm || !!w.party?.sigilFull[0];
  for (let i = 0; i < MAX_SEATS; i++) {
    if (seat[i] & BOUT_SEAT.asked || !s.active[i]) continue;
    const knot = w.road && roadGroups(w.def).some(({ markers: [m] }) => len(b.x[i] - m.x, b.y[i] - m.y) < YARD_LESSON.thorns);
    if (begun || knot || s.queueLen[i] || s.weapon[i] || (onFloor(w, i) && lineBegun(w, 'dangerous'))) seat[i] |= BOUT_SEAT.asked;
  }
}

/** The old soldier each tick: the goblin that flies off the drum bowls him over, and he sits up hurt when it has stopped. */
function tickBram(w: World): void {
  const bt = w.bout!, st = bt.state, p = w.drum!.state[DS.phase];
  st[BS.bramT]++;
  const fling = flungBy(w);
  if (st[BS.bram] === BRAM.stand && fling && fling.u >= 1) { st[BS.bram] = BRAM.down; st[BS.bramT] = 0; }
  if (st[BS.bram] === BRAM.down && fling && st[BS.bramT] <= T(BRAM_AT.slide)) {
    bt.at[0] += (fling.dx * BRAM_AT.knock) / T(BRAM_AT.slide); bt.at[1] += (fling.dy * BRAM_AT.knock) / T(BRAM_AT.slide);
  }
  if ((p === DRUM_PHASE.split || p === DRUM_PHASE.done) && st[BS.bram] !== BRAM.sit) { st[BS.bram] = BRAM.sit; st[BS.bramT] = 0; }
}

/** The maul lands: whoever hopped has learned something, and whoever it fell on (told to hop as it began to, and still in reach) is knocked back. */
function lands(w: World): void {
  const b = w.bodies, seat = w.bout!.seat;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (b.kind[i] !== KIND.wizard || b.down[i] > 0) continue;
    if (hopsOf(w, i) >= YARD_LESSON.hops) continue;
    if (dodged(w, i)) { if (from(w, i) <= BOUT.reach || seat[i] & BOUT_SEAT.under) seat[i] |= seat[i] & BOUT_SEAT.once ? BOUT_SEAT.twice : BOUT_SEAT.once; }
    else if (seat[i] & BOUT_SEAT.under && from(w, i) <= BOUT.reach) meet(w, i);
  }
  go(w, BOUT_PHASE.lean, YARD_LESSON.lean);
}

/** The lesson each tick, before the drum's. */
export function tickLesson(w: World): void {
  const bt = w.bout!, st = bt.state, b = w.bodies, her = st[BS.her], ds = w.drum!.state, phase = ds[DS.phase];
  if (phase === DRUM_PHASE.calm && ds[DS.t] === 0 && ds[DS.again]) { ds[DS.again] = 0; restart(w); } // the practice room starts over
  tickBram(w);
  if (her < 0) return; // she has gone to the battery (battery-guard.ts)
  steady(w);
  st[BS.t]++;
  markHops(w);
  countSteps(w);
  const over = st[BS.t] >= st[BS.dur], [cx, cy] = drumAt(w);
  if (st[BS.phase] === BOUT_PHASE.spin) { if (over) go(w, BOUT_PHASE.wait); return; } // (she finishes it whatever the drum does)
  if (phase === DRUM_PHASE.calm) {
    if (!st[BS.shown] && lineDone(w, 'many')) {
      let close = false;
      for (let i = 0; i < MAX_SEATS; i++) close ||= b.kind[i] === KIND.wizard && from(w, i) < YARD_LESSON.clear;
      if (!close || ++st[BS.held] >= T(YARD_LESSON.clearFor)) { st[BS.shown] = 1; faceHer(w, cx, cy); go(w, BOUT_PHASE.spin, YARD_LESSON.wind + YARD_LESSON.spin + YARD_LESSON.home); }
    }
    return;
  }
  if (phase !== DRUM_PHASE.split) { if (phase !== DRUM_PHASE.done) faceHer(w, cx, cy); return; }

  const learned = stepOver(w, 'hop');
  let best = -1, under = false, fresh = false;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || !canHop(w, i)) continue;
    under ||= from(w, i) <= BOUT.reach;
    if (!atHer(w, i)) continue;
    fresh ||= !(bt.seat[i] & BOUT_SEAT.swung);
    if (best < 0 || from(w, i) < from(w, best)) best = i;
  }
  switch (st[BS.phase]) {
    case BOUT_PHASE.wait:
      if (learned || ds[DS.split] >= T(YARD_LESSON.longest) || (best < 0 && ds[DS.split] >= T(YARD_LESSON.limit))) { endLesson(w); break; }
      if (best < 0 || !lineDone(w, 'comeHere') || (lineBegun(w, 'again') && !lineDone(w, 'again'))) break; // (nobody reads with the maul up)
      faceHer(w, b.x[best], b.y[best]);
      for (let i = 0; i < MAX_SEATS; i++) if (atHer(w, i)) bt.seat[i] |= BOUT_SEAT.swung;
      go(w, BOUT_PHASE.raise, fresh ? YARD_LESSON.raiseLong : YARD_LESSON.raise);
      st[BS.held] = 0;
      break;
    case BOUT_PHASE.raise:
      if (best >= 0) faceHer(w, b.x[best], b.y[best]);
      // somebody new to it has walked up meanwhile: they get the whole of their own warning
      if (fresh) { st[BS.dur] = Math.max(st[BS.dur], st[BS.t] + T(YARD_LESSON.raiseLong)); for (let i = 0; i < MAX_SEATS; i++) if (atHer(w, i)) bt.seat[i] |= BOUT_SEAT.swung; }
      st[BS.held] = under ? 0 : st[BS.held] + 1;
      if (st[BS.held] >= T(YARD_LESSON.gone)) go(w, BOUT_PHASE.lower, YARD_LESSON.lower);
      else if (st[BS.t] >= st[BS.dur] && under) {
        for (let i = 0; i < MAX_SEATS; i++) bt.seat[i] = from(w, i) <= BOUT.reach ? bt.seat[i] | BOUT_SEAT.under : bt.seat[i] & ~BOUT_SEAT.under;
        go(w, BOUT_PHASE.swing, BOUT.swing);
      }
      break;
    case BOUT_PHASE.swing: if (over) lands(w); break;
    case BOUT_PHASE.lean: if (over) go(w, BOUT_PHASE.lower, YARD_LESSON.lower); break;
    case BOUT_PHASE.lower: if (over) go(w, BOUT_PHASE.wait); break;
  }
}

/** Who still has the goblin to hit, the blade to make or the pair to Sweep: what her next line is about. */
export function yetTo(w: World, bit: number): boolean { return drumCounted(w).some((i) => !(w.drum!.did[i] & bit)); }
/** Has anybody at it done that? */
export function someDid(w: World, bit: number): boolean { return drumCounted(w).some((i) => (w.drum!.did[i] & bit) !== 0); }
/** Is a wizard on the floor outside the ring the straw flies round? */
export function outsideRing(w: World): boolean {
  const [cx, cy] = drumAt(w);
  return drumCounted(w).some((i) => len(w.bodies.x[i] - cx, w.bodies.y[i] - cy) > STRAW_OUT);
}

/** mode.ts struck: a blow at the sergeant rings off her. */
export function sergeantStruck(w: World, src: number, t: number): 'skip' | undefined {
  if (t !== w.bout!.state[BS.her] || w.bodies.arch[t] !== ARCH.sergeant) return undefined;
  if (src < MAX_SEATS) glance(w, src);
  return 'skip';
}
