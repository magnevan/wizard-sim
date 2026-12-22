/**
 * The practice drum (docs/explorations/2026-12-21-first-stage.md, "1:05 The yard" and "2:30 The yard breaks"):
 * a solid brass drum with four arms, a pair of straw goblins hanging from each on a ring round it.
 *
 *   CALM   the arms turn slowly and the straw is harmless. A knocked-down goblin swings back up; both of a pair down
 *          within DRUM.pairWindow folds the arm for a while.
 *   STILL  it has broken loose (breakLoose): every plain blade goes out and the arms stop dead, until each wizard has
 *          relit one.
 *   WILD   the arms go round fast and the straw hits. Only a Heavy with a lit plain blade cracks the brass, once per
 *          wizard per burst; after a crack it shudders, then bursts and shoves everyone near out through the ring.
 *   BRAKE  DRUM.brakeAt s after the stillness: the arms slow to a walk and any blow cracks.
 *   DONE   the last crack, or DRUM.stopAt: everything stops, the arms fold down, blades come back. Then CALM again.
 *
 * The straw and the brass are bodies (so every blow finds them as it finds anything), but the mode answers the blow
 * itself (drumStruck) and nothing ever hurts them. Where the straw hangs derives from the arms' angle, which is state.
 * Who brings a fainted wizard back is the orderly (orderly.ts).
 * All of it lives in w.drum and runs inside step(). why: code/2026-12-21-drum-state
 * In the practice room every seat counts and it starts over; in a world of several places only the wizards at it do, and
 * it plays once (yard-gate.ts). why: code/2026-12-22-drill-in-the-one-world
 */
import { ARCH, ARCHETYPES } from './archetypes';
import type { Blow } from './blows';
import { BODY, STRUCT, T } from './config';
import { boutCounts, boutHere, onFloor } from './bout';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { addKnock } from './hit';
import { markerOf } from './room';
import { spawnEnemy } from './spawn';
import { heldBindings } from './walls';
import { cosTurns, sinTurns } from './trig';
import { EV, KIND, MAX_BIND, MAX_SEATS, hopSafe, loseWeapon, type Drum, type World } from './world';

export const DRUM = {
  /** The drum's radius, the ring the straw hangs on, and half the gap between the two of a pair (side by side along the ring). */
  core: 1, ring: 6, pairHalf: 1.35,
  /** u past the blade's reach a Sweep still fells straw (drumSlack). why: code/2026-12-22-drum-orderly */
  sweepSlack: 0.4,
  /** s a turn: calm, when it first runs wild, the fastest it gets, and slowed by the brake. */
  calmTurn: 40, wildTurn: 6.5, minTurn: 5, brakeTurn: 14,
  /** Each burst: the turn's time is multiplied by this, and the shudder loses `shudderStep` s down to `shudderMin`. */
  speedUp: 0.93, shudder: 1, shudderStep: 0.1, shudderMin: 0.6,
  /** A burst catches wizards within `burstR` u of the middle and shoves them out to `burstOut`, past the straw for `shoveImmune` s. */
  burstR: 3.4, burstOut: 8.4, shoveImmune: 0.5,
  /** s a knocked-down goblin takes to swing back up; both of a pair within `pairWindow` s folds their arm, calm for `calmFold` s (wild: one turn). */
  strawUp: 1.5, pairWindow: 0.5, calmFold: 5,
  /** A wild straw goblin's blow: damage, shove (u/s), and s before the same arm can hit you again. */
  strawDmg: 15, strawShove: 14, strawAgain: 1,
  /** Cracks for one wizard, and one more for each extra. */
  cracks: 3,
  /** The stillness, s: at least, and at most. */
  stillMin: 1.5, stillMax: 5,
  /** s after the stillness: the brake bites, and it stops whatever happened. */
  brakeAt: 60, stopAt: 90,
  /** Grey test only: s after stopping before it is calm again. */
  replay: 8,
  /** s after it stops for good that nothing more of it runs: the orderly has reached the old soldier by then, and spoken up (orderly.ts). */
  over: 12,
  /** s a wizard lies still after fainting, before the orderly gets them up (orderly.ts). */
  faint: 1.5,
} as const;

export const DRUM_PHASE = { calm: 0, still: 1, wild: 2, brake: 3, done: 4 } as const;
/** w.drum.state slots. */
export const DS = {
  phase: 0,
  /** Ticks in this phase. */
  t: 1,
  /** Ticks since the stillness ended. */
  fight: 2,
  cracks: 3,
  /** Cracks it takes: set as it breaks loose, only ever lowered. */
  need: 4,
  bursts: 5,
  /** Ticks left of the shudder before a burst (0: none). */
  shudder: 6,
  /** Seats that have cracked it since the last burst, a bit each. */
  cracked: 7,
  /** In a world of several places only (yard-gate.ts): its bodies are laid; someone has been on its floor. */
  laid: 8, entered: 9,
  /** The tick it fell asleep with nobody near, plus one (0: awake). */
  slept: 10,
  /** Ticks since a wizard first waited at the infirmary for it. */
  waited: 11,
} as const;
const DS_LEN = 12;
/** w.drum.arm slots. */
export const DA = { angle: 0, speed: 1, period: 2, shudderDur: 3 } as const;
/** w.drum.did bits, per seat: what a lesson can tick off, and `hop`: hopped since this shudder began. */
export const DID = { hop: 32, blade: 1, strike: 2, sweep: 4, fold: 8, crack: 16 } as const;
export const N_STRAW = 8;

/** A burst's shove: u travelled for each u/s of knockback, with its decay of 0.86 a tick (step.ts). */
const KNOCK_TRAVEL = 1 / (60 * 0.14);

export function newDrum(): Drum {
  const d: Drum = {
    state: new Int32Array(DS_LEN), arm: new Float64Array(4),
    slot: new Int16Array(N_STRAW).fill(-1), downT: new Int32Array(N_STRAW), downAt: new Int32Array(N_STRAW), by: new Int8Array(N_STRAW),
    foldT: new Int32Array(4), hitT: new Int32Array(MAX_SEATS * 4), did: new Uint8Array(MAX_SEATS), shoveT: new Int32Array(MAX_SEATS),
    faintT: new Int32Array(MAX_SEATS), raiseT: new Int32Array(MAX_SEATS),
  };
  d.arm[DA.period] = DRUM.wildTurn; d.arm[DA.shudderDur] = DRUM.shudder;
  return d;
}

/** The drum's middle: the room's `drum` marker. */
export const drumAt = (w: World): readonly [number, number] => {
  const m = markerOf(w.def, 'drum');
  return m ? [m.x, m.y] : [0, 0];
};
/** The practice room: the drum is all there is, so every seat counts, and it starts over when stopped. */
export const practiceDrum = (w: World): boolean => w.mode.id === 'drum';
/** Stopped for good: its arms have folded and the yard's rules have ended (never in the practice room). */
export const drumOver = (w: World): boolean =>
  !practiceDrum(w) && !!w.drum && w.drum.state[DS.phase] === DRUM_PHASE.done && w.drum.state[DS.t] >= T(DRUM.over);

/** The armillary's silence, heard from the yard: `at` s after a drum someone played stops, `for` s long. */
export const SILENCE = { at: 1, for: 1 } as const;
/** s since the silence began (negative: still to come), null with no drum that was played to a stop. */
export function silenceClock(w: World): number | null {
  const st = w.drum?.state;
  if (!st || practiceDrum(w) || st[DS.phase] !== DRUM_PHASE.done || !st[DS.entered]) return null;
  return (st[DS.t] - T(SILENCE.at)) / T(1);
}

/** 0 before the silence (or with no drum that was played to a stop), 1 during it, 2 ever after. Read by sound and view only. */
export function silence(w: World): 0 | 1 | 2 {
  const s = silenceClock(w);
  return s === null || s < 0 ? 0 : s < SILENCE.for ? 1 : 2;
}

/** Where straw k hangs with the arms at `angle`: arm k / 2 (a quarter turn apart), one each side of its end. */
export function strawPos(w: World, k: number, angle: number): [number, number] {
  const [cx, cy] = drumAt(w), a = angle + (k >> 1) * 0.25, c = cosTurns(a), s = sinTurns(a), side = k & 1 ? DRUM.pairHalf : -DRUM.pairHalf;
  return [cx + c * DRUM.ring - s * side, cy + s * DRUM.ring + c * side];
}

/** u from the drum's middle to where a straw goblin hangs: all eight, wherever the arms are. */
export const STRAW_OUT: number = len(DRUM.ring, DRUM.pairHalf);
/** u from the drum's middle inside which the straw can't reach a wizard. */
export const safeRadius = (): number => STRAW_OUT - BODY.wizardRadius - ARCHETYPES[ARCH.hung].radius;

/** The wizards the drum acts on: in the practice room every seat in play, else those on its floor lately (bout.ts). */
export function drumParty(w: World): number[] {
  const out: number[] = [], all = practiceDrum(w);
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.kind[s] === KIND.wizard && (all || boutHere(w, s))) out.push(s);
  return out;
}
/** Those of them its cracks and its stillness are counted by: in a world of several places, not the idle. */
export const drumCounted = (w: World): number[] => (practiceDrum(w) ? drumParty(w) : drumParty(w).filter((s) => boutCounts(w, s)));

const lit = (w: World, i: number): boolean => w.seats.weapon[i] === EL.sigil && w.seats.weaponUses[i] > 0;
const note = (w: World, ev: number, who: number, x: number, y: number, amount?: number): void => {
  w.events.push({ tick: w.clock[0], kind: 'note', ev, who, x, y, amount });
};

/** The drum's body, once the seats are in. Its straw hangs from the first tick. */
export function layDrum(w: World): void {
  const [x, y] = drumAt(w);
  spawnEnemy(w, ARCH.drum, x, y);
}

/** The straw goblins that should be up are bodies, where the arms have them. */
export function hang(w: World): void {
  const d = w.drum!, b = w.bodies, done = d.state[DS.phase] === DRUM_PHASE.done;
  for (let k = 0; k < N_STRAW; k++) {
    const up = !done && !d.downT[k] && !d.foldT[k >> 1];
    if (!up) { if (d.slot[k] >= 0) { b.kind[d.slot[k]] = KIND.none; d.slot[k] = -1; } continue; }
    const [x, y] = strawPos(w, k, d.arm[DA.angle]);
    if (d.slot[k] < 0) d.slot[k] = spawnEnemy(w, ARCH.hung, x, y);
    const i = d.slot[k];
    if (i < 0) continue;
    b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; b.hp[i] = b.maxHp[i];
  }
}

function knockStraw(w: World, k: number, src: number, o: Blow): void {
  const d = w.drum!, b = w.bodies, i = d.slot[k], a = k >> 1, j = k ^ 1, now = w.clock[0] + 1;
  note(w, EV.strawDown, src, b.x[i], b.y[i]);
  b.kind[i] = KIND.none; d.slot[k] = -1;
  d.downT[k] = T(DRUM.strawUp); d.downAt[k] = now; d.by[k] = src;
  d.did[src] |= o.move === 'sweep' ? DID.sweep : o.heavy ? 0 : DID.strike;
  if (!d.downT[j] || now - d.downAt[j] > T(DRUM.pairWindow)) return;
  // both of the pair: the arm folds, for a while when calm, for one turn once it has broken loose
  const speed = d.arm[DA.speed], turning = d.state[DS.phase] === DRUM_PHASE.wild || d.state[DS.phase] === DRUM_PHASE.brake;
  d.foldT[a] = turning && speed > 0 ? Math.round(1 / speed) : T(DRUM.calmFold);
  d.downT[k] = d.downT[j] = 0;
  d.did[src] |= DID.fold; d.did[d.by[j]] |= DID.fold;
  note(w, EV.drumFold, a, b.x[i], b.y[i]);
}

/** The blow met the brass: a crack (true), or a ring. */
function knockBrass(w: World, src: number, o: Blow): boolean {
  const d = w.drum!, st = d.state, [cx, cy] = drumAt(w), phase = st[DS.phase];
  const cracks = phase === DRUM_PHASE.brake || (phase === DRUM_PHASE.wild && !!o.heavy && o.look === EL.sigil);
  if (!cracks || st[DS.cracked] & (1 << src)) { note(w, EV.drumRing, src, cx, cy); return false; }
  st[DS.cracked] |= 1 << src;
  st[DS.cracks]++;
  d.did[src] |= DID.crack;
  note(w, EV.drumCrack, src, cx, cy, st[DS.cracks]);
  // the last crack never lands before the first burst, so there are two rounds even when someone has left
  if (st[DS.cracks] >= st[DS.need] && st[DS.bursts] > 0) stop(w);
  else if (!st[DS.shudder]) st[DS.shudder] = T(d.arm[DA.shudderDur]);
  return true;
}

/** mode.ts struck: the straw and the brass answer a blow here, and a friend is only nudged (not at all once it's loose). */
export function drumStruck(w: World, src: number, t: number, o: Blow): 'skip' | 'took' | 'nudge' | undefined {
  const d = w.drum!, b = w.bodies;
  if (src >= MAX_SEATS) return undefined;
  if (t < MAX_SEATS) {
    // friends are nudged only on the yard's floor, and only while it lasts
    if (!practiceDrum(w) && (drumOver(w) || !onFloor(w, src) || !onFloor(w, t))) return undefined;
    const p = d.state[DS.phase];
    return p === DRUM_PHASE.calm || p === DRUM_PHASE.done ? 'nudge' : 'skip';
  }
  if (b.kind[t] !== KIND.enemy) return undefined;
  if (b.arch[t] === ARCH.drum) return knockBrass(w, src, o) ? 'took' : 'skip';
  if (b.arch[t] !== ARCH.hung) return undefined;
  const k = d.slot.indexOf(t);
  if (k < 0 || d.state[DS.phase] === DRUM_PHASE.still) return 'skip';
  knockStraw(w, k, src, o);
  return 'took';
}

/** mode.ts slack: a Sweep is forgiven a little with the straw, so that standing about right takes both of a pair. */
export function drumSlack(w: World, t: number, o: Blow): number {
  return o.move === 'sweep' && w.bodies.kind[t] === KIND.enemy && w.bodies.arch[t] === ARCH.hung ? DRUM.sweepSlack : 0;
}

/**
 * It breaks loose: every plain blade goes out, its Binding free again at once, and the arms stop dead. The sergeant's
 * exercise calls it (line-bout.ts).
 */
export function breakLoose(w: World): void {
  const d = w.drum!, st = d.state, s = w.seats, party = drumParty(w), [cx, cy] = drumAt(w);
  st[DS.phase] = DRUM_PHASE.still; st[DS.t] = 0; st[DS.fight] = 0;
  st[DS.cracks] = 0; st[DS.need] = DRUM.cracks + drumCounted(w).length - 1; st[DS.bursts] = 0; st[DS.shudder] = 0; st[DS.cracked] = 0;
  d.arm[DA.speed] = 0; d.arm[DA.period] = DRUM.wildTurn; d.arm[DA.shudderDur] = DRUM.shudder;
  d.foldT.fill(0); d.downT.fill(0); // every arm comes up whole
  for (const i of party) {
    if (s.weapon[i] === EL.sigil) {
      loseWeapon(w, i);
      s.blowT[i] = 0; s.blowK[i] = 0; s.handT[i] = 0;
    }
    s.bindCool.fill(0, i * MAX_BIND, (i + 1) * MAX_BIND);
    s.bindHeld[i] = heldBindings(w, i); // nothing left cooling down, so everyone can relight at once
  }
  note(w, EV.drumLoose, -1, cx, cy);
}

/** Puts a lit plain blade in seat i's hand, as conjuring it does. */
function relight(w: World, i: number): void {
  const s = w.seats;
  s.weapon[i] = EL.sigil; s.wand[i] = 0; s.weaponEls.fill(0, i * N_EL, (i + 1) * N_EL);
  s.weaponUses[i] = STRUCT.weaponUses; s.wandBorn[i] = w.clock[0];
  s.bindCool.fill(0, i * MAX_BIND, (i + 1) * MAX_BIND);
  s.bindHeld[i] = heldBindings(w, i);
}

function stop(w: World): void {
  const d = w.drum!, st = d.state, [cx, cy] = drumAt(w);
  st[DS.phase] = DRUM_PHASE.done; st[DS.t] = 0; st[DS.shudder] = 0;
  d.arm[DA.speed] = 0;
  for (const i of drumParty(w)) if (!w.seats.weapon[i]) relight(w, i);
  note(w, EV.drumStop, -1, cx, cy);
}

/** Stopped, with no crack to hear: a start past the yard, or the infirmary's beat taking over from an empty one. */
export function endDrum(w: World): void {
  const d = w.drum!, st = d.state, p = st[DS.phase];
  if (p !== DRUM_PHASE.calm && p !== DRUM_PHASE.done) for (const i of drumParty(w)) if (!w.seats.weapon[i]) relight(w, i);
  st[DS.phase] = DRUM_PHASE.done; st[DS.t] = T(DRUM.over); st[DS.shudder] = 0;
  d.arm[DA.speed] = 0;
  hang(w); // the straw comes down
}

/** Nobody at it counts: the arms go on round, harmlessly, and nothing else moves on. */
export function idleDrum(w: World): void {
  const d = w.drum!;
  if (d.state[DS.phase] === DRUM_PHASE.calm) d.arm[DA.speed] = 1 / T(DRUM.calmTurn);
  d.arm[DA.angle] = (d.arm[DA.angle] + d.arm[DA.speed]) % 1;
  hang(w);
}

function calm(w: World): void {
  const d = w.drum!, angle = d.arm[DA.angle];
  d.state.fill(0); d.downT.fill(0); d.foldT.fill(0); d.hitT.fill(0); d.did.fill(0); d.shoveT.fill(0);
  d.arm[DA.angle] = angle; d.arm[DA.period] = DRUM.wildTurn; d.arm[DA.shudderDur] = DRUM.shudder;
}

function burst(w: World): void {
  const d = w.drum!, st = d.state, b = w.bodies, [cx, cy] = drumAt(w);
  st[DS.bursts]++; st[DS.cracked] = 0;
  d.arm[DA.period] = Math.max(DRUM.minTurn, d.arm[DA.period] * DRUM.speedUp);
  d.arm[DA.shudderDur] = Math.max(DRUM.shudderMin, d.arm[DA.shudderDur] - DRUM.shudderStep);
  note(w, EV.drumBurst, -1, cx, cy, DRUM.burstR);
  for (const i of drumParty(w)) {
    const dx = b.x[i] - cx, dy = b.y[i] - cy, r = len(dx, dy);
    if (r > DRUM.burstR || r < 1e-6 || b.down[i] > 0 || d.did[i] & DID.hop) continue; // a hop at any point of the shudder answers it, as the prompt says
    b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
    addKnock(w, i, dx / r, dy / r, (DRUM.burstOut - r) / KNOCK_TRAVEL);
    d.shoveT[i] = T(DRUM.shoveImmune);
  }
}

/** The wild straw meets the wizards: once a pass, a shove outward and along the ring, and some hurt. */
function swat(w: World): void {
  const d = w.drum!, b = w.bodies, [cx, cy] = drumAt(w);
  for (const i of drumParty(w)) {
    if (b.down[i] > 0 || d.shoveT[i] > 0 || hopSafe(w, i)) continue;
    for (let k = 0; k < N_STRAW; k++) {
      const j = d.slot[k], at = i * 4 + (k >> 1);
      if (j < 0 || d.hitT[at] > 0 || len(b.x[i] - b.x[j], b.y[i] - b.y[j]) > b.r[i] + b.r[j]) continue;
      d.hitT[at] = T(DRUM.strawAgain);
      // outward, and the way the arm is going (the angle grows)
      const rx = b.x[i] - cx, ry = b.y[i] - cy, r = len(rx, ry) || 1, a = d.arm[DA.angle] + (k >> 1) * 0.25;
      const ux = rx / r - sinTurns(a), uy = ry / r + cosTurns(a), u = len(ux, uy) || 1;
      addKnock(w, i, ux / u, uy / u, DRUM.strawShove);
      b.hp[i] -= DRUM.strawDmg; b.lastHit[i] = w.clock[0];
      w.events.push({ tick: w.clock[0], kind: 'hit', who: i, src: -1, x: b.x[i], y: b.y[i], amount: DRUM.strawDmg, look: EL.earth });
    }
  }
}

/** The drum each tick, after the seats and before movement: its phase, the arms, the straw. */
export function tickDrum(w: World): void {
  const d = w.drum!, st = d.state, s = w.seats, party = drumParty(w);
  for (const i of party) if (lit(w, i)) { s.weaponUses[i] = STRUCT.weaponUses; d.did[i] |= DID.blade; } // the blade doesn't wear out here
  for (let k = 0; k < N_STRAW; k++) if (d.downT[k] > 0) d.downT[k]--;
  for (let a = 0; a < 4; a++) if (d.foldT[a] > 0) d.foldT[a]--;
  for (let k = 0; k < d.hitT.length; k++) if (d.hitT[k] > 0) d.hitT[k]--;
  for (let i = 0; i < MAX_SEATS; i++) if (d.shoveT[i] > 0) d.shoveT[i]--;
  st[DS.t]++;
  switch (st[DS.phase]) {
    case DRUM_PHASE.calm:
      d.arm[DA.speed] = 1 / T(DRUM.calmTurn);
      break;
    case DRUM_PHASE.still:
      if (st[DS.t] >= T(DRUM.stillMax) || (st[DS.t] >= T(DRUM.stillMin) && drumCounted(w).every((i) => lit(w, i)))) { st[DS.phase] = DRUM_PHASE.wild; st[DS.t] = 0; }
      break;
    case DRUM_PHASE.wild: case DRUM_PHASE.brake: {
      st[DS.fight]++;
      st[DS.need] = Math.min(st[DS.need], DRUM.cracks + drumCounted(w).length - 1); // someone left; it never goes up
      if (st[DS.fight] >= T(DRUM.stopAt)) { stop(w); break; }
      if (st[DS.phase] === DRUM_PHASE.wild && st[DS.fight] >= T(DRUM.brakeAt)) { st[DS.phase] = DRUM_PHASE.brake; st[DS.t] = 0; }
      // up to speed over half a second; the brake drags it down as fast
      const want = 1 / T(st[DS.phase] === DRUM_PHASE.brake ? DRUM.brakeTurn : d.arm[DA.period]), ramp = 1 / T(DRUM.wildTurn) / 30;
      d.arm[DA.speed] += Math.max(-ramp, Math.min(ramp, want - d.arm[DA.speed]));
      if (st[DS.shudder] > 0) {
        for (const i of party) if (s.hopT[i] > 0) d.did[i] |= DID.hop;
        if (--st[DS.shudder] === 0) burst(w);
      } else for (const i of party) d.did[i] &= ~DID.hop;
      break;
    }
    case DRUM_PHASE.done:
      if (st[DS.t] >= T(DRUM.replay) && practiceDrum(w)) calm(w);
      break;
  }
  d.arm[DA.angle] = (d.arm[DA.angle] + d.arm[DA.speed]) % 1;
  hang(w);
  if (st[DS.phase] === DRUM_PHASE.wild || st[DS.phase] === DRUM_PHASE.brake) swat(w);
}
