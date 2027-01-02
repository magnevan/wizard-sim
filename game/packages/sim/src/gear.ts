/**
 * What a wizard carries into a fight where the weapons are found (FRONT.gear 3): two weapons and one thing in
 * the off hand. A weapon is known by its element as ever (the Flame sword's Fire), but begins as plain steel and is infused with any runes; only the one in hand keeps them.
 * The choice and the swap are says of the camp key (input.ts CAMP_PRESS), and the choice stands until the fight begins.
 * why: design/2027-01-02-weapons-you-carry
 */
import { FRONT, LOADOUT, STRUCT, T } from './config';
import { EL, N_EL, blowKey } from './elements';
import { blowOf } from './blows';
import { fighting } from './fighting';
import { len } from './geom';
import { conjureGuard } from './guards';
import { AIM_UNIT, BTN, CAMP_PRESS, type PlayerInput } from './input';
import { firstFoe, GUARD, KIND, MAX_BODIES, MAX_SEATS, MISSILE, PHASE, loseWeapon, type World } from './world';

/** The weapons by their elements, in the order a choice counts them: sword, maul, spear, bow, whip. */
export const ARM_ELS: readonly number[] = [EL.fire, EL.earth, EL.cold, EL.ice, EL.lightning];
export const OFF_HAND = { none: 0, bulwark: 1, prism: 2, hourglass: 3 } as const;

export interface Gear {
  /** Per seat: what they chose (packGear; 0: nothing yet), the weapon on their back, the off hand (OFF_HAND), and 1 while a swap waits for a blow to end. */
  pick: Int32Array; other: Uint8Array; off: Uint8Array; wants: Uint8Array;
  /** The sword's: the Concentration its next blow that lands gives back, and the last tick it may. */
  back: Float64Array; backT: Int32Array;
  /** The bow's: shots in a row at `mark` without a step, and the last tick another counts. */
  shots: Uint8Array; mark: Int16Array; shotT: Int32Array;
  /** Ticks the hourglass has run. */
  still: Int32Array;
  /** Per body: the tick from which a maul may throw it down again. */
  slam: Int32Array;
}
export const newGear = (): Gear => ({
  pick: new Int32Array(MAX_SEATS), other: new Uint8Array(MAX_SEATS), off: new Uint8Array(MAX_SEATS), wants: new Uint8Array(MAX_SEATS),
  back: new Float64Array(MAX_SEATS), backT: new Int32Array(MAX_SEATS),
  shots: new Uint8Array(MAX_SEATS), mark: new Int16Array(MAX_SEATS).fill(-1), shotT: new Int32Array(MAX_SEATS),
  still: new Int32Array(MAX_SEATS), slam: new Int32Array(MAX_BODIES),
});

/** Do wizards carry weapons they chose here? */
export const carries = (w: World): boolean => FRONT.arms > 0 && FRONT.gear >= 3 && w.gear !== null;

// ---- the choice ----------------------------------------------------------------------------------

export interface Loadout { /** Elements: in hand, and on the back. */ arm: number; other: number; /** OFF_HAND. */ off: number }
export const LOADOUT_FIRST: Loadout = { arm: EL.fire, other: EL.earth, off: OFF_HAND.bulwark };

/** A choice as one whole number, never 0. */
export const packGear = (l: Loadout): number => 1 | (Math.max(0, ARM_ELS.indexOf(l.arm)) << 1) | (Math.max(0, ARM_ELS.indexOf(l.other)) << 4) | ((l.off & 3) << 7);
/** Back from it, whatever the number: two weapons that differ. */
export function unpackGear(word: number): Loadout {
  const a = ((word >> 1) & 7) % ARM_ELS.length, b = ((word >> 4) & 7) % ARM_ELS.length;
  return { arm: ARM_ELS[a], other: ARM_ELS[a === b ? (a + 1) % ARM_ELS.length : b], off: (word >> 7) & 3 };
}
/** What seat i chose, or would begin with. */
export const loadoutOf = (w: World, i: number): Loadout => (w.gear?.pick[i] ? unpackGear(w.gear.pick[i]) : LOADOUT_FIRST);

/** Puts what seat i chose in their hands. */
export function putOn(w: World, i: number): void {
  const g = w.gear!, s = w.seats, l = loadoutOf(w, i);
  take(w, i, l.arm);
  g.other[i] = l.other; g.off[i] = l.off; g.wants[i] = 0; g.still[i] = 0;
  s.guard[i] = GUARD.none; s.guardT[i] = 0; s.guardEls.fill(0, i * N_EL, (i + 1) * N_EL);
  if (l.off === OFF_HAND.bulwark || l.off === OFF_HAND.prism) {
    const els = new Uint8Array(N_EL); els[(l.off === OFF_HAND.prism ? EL.arcane : EL.earth) - 1] = 1;
    conjureGuard(w, i, els);
  }
}
/** That weapon comes to hand, with no runes in it. */
function take(w: World, i: number, arm: number): void {
  const s = w.seats, g = w.gear!;
  loseWeapon(w, i);
  s.weapon[i] = arm; s.weaponUses[i] = STRUCT.weaponUses; s.weaponEls.fill(0, i * N_EL, (i + 1) * N_EL);
  s.linkT[i] = 0; s.handT[i] = 0; s.bowShot[i] = 0;
  g.shots[i] = 0; g.mark[i] = -1; g.back[i] = 0;
}

// ---- its two says ----------------------------------------------------------------------------------

/** What a CAMP_PRESS says in press1 where weapons are carried (1 is the lobby's book): the choice, in aimX's place, or the swap. The camp key itself (0, a pad's right stick) swaps as well: there is no camp where weapons are carried. */
const SAY = { pick: 2, swap: 3 } as const;
const says = (i: PlayerInput): number => (i.press0 === CAMP_PRESS && (i.press1 === SAY.pick || i.press1 === SAY.swap) ? i.press1 : i.press0 === CAMP_PRESS && !i.press1 ? SAY.swap : 0);
/** The inputs (press0, press1 - 1 and the word in the aim's place) for this choice, and for a swap. */
export const sayGear = (l: Loadout): [kind: number, say: number, word: number] => [CAMP_PRESS, SAY.pick - 1, packGear(l)];
export const SAY_SWAP: readonly [kind: number, say: number] = [CAMP_PRESS, SAY.swap - 1];

/** Mode.press: who chose, who swaps, and who takes a step (the bow's shots in a row end). `open`: may they still change what they carry? */
export function pressGear(w: World, inputs: readonly PlayerInput[], open: boolean): void {
  if (!carries(w)) return;
  const g = w.gear!, s = w.seats;
  for (let i = 0; i < MAX_SEATS; i++) {
    const q = inputs[i];
    if (!q || !s.active[i] || w.bodies.kind[i] !== KIND.wizard) continue;
    const say = says(q);
    if (say === SAY.pick) {
      const word = q.aimX;
      if (word && word !== g.pick[i]) { g.pick[i] = word; if (open || !s.weapon[i]) putOn(w, i); }
    }
    if (say === SAY.swap && g.other[i] && s.weapon[i]) g.wants[i] = 1;
    if (g.wants[i] && !s.blowT[i] && (s.phase[i] === PHASE.idle || s.phase[i] === PHASE.recover)) swap(w, i);
    if (q.moveX || q.moveY || w.clock[0] > g.shotT[i]) g.shots[i] = 0;
  }
}
/** Mode.hands: a say isn't an aim. */
export const handsGear = (w: World, i: number, given: PlayerInput): PlayerInput =>
  (says(given) ? { ...given, press0: 0, press1: 0, ...(says(given) === SAY.pick ? { aimX: Math.round(w.seats.aimX[i] / AIM_UNIT), aimY: Math.round(w.seats.aimY[i] / AIM_UNIT) } : {}) } : given);

function swap(w: World, i: number): void {
  const g = w.gear!, s = w.seats, was = s.weapon[i];
  take(w, i, g.other[i]);
  g.other[i] = was; g.wants[i] = 0;
  // (the rest of the last swing isn't cut short by it)
  s.timer[i] = Math.max(s.phase[i] === PHASE.recover ? s.timer[i] : 0, T(LOADOUT.swap)); s.cancelAt[i] = 0; s.phase[i] = PHASE.recover;
  w.events.push({ tick: w.clock[0], kind: 'move', who: i, x: w.bodies.x[i], y: w.bodies.y[i], text: 'swap', look: s.weapon[i] });
}

// ---- the sword's Blink, and the hourglass --------------------------------------------------------

/** Seat i Blinked for `paid` Concentration: next to an enemy with the sword, the next swing is the chain's heavy third, and gives most of it back if it lands. */
export function blinkedIn(w: World, i: number, paid: number): void {
  const b = w.bodies, s = w.seats;
  if (!carries(w) || s.weapon[i] !== EL.fire || !FRONT.chain) return;
  const near = blowOf(blowKey(EL.fire)).reach + FRONT.step;
  for (let j = firstFoe(w); j < b.kind.length; j++) {
    if (b.kind[j] !== KIND.enemy || b.team[j] === b.team[i] || len(b.x[j] - b.x[i], b.y[j] - b.y[i]) - b.r[j] > near) continue;
    s.linkT[i] = CHAINED + T(LOADOUT.blinkHit);
    w.gear!.back[i] = Math.max(0, paid) * LOADOUT.blinkGives; w.gear!.backT[i] = w.clock[0] + T(LOADOUT.blinkHit + 0.6);
    return;
  }
}
/** hands.ts keeps a chain's place times this in Seats.linkT, and the ticks left to go on. */
export const CHAINED = 1024;

/** May seat i's hourglass run: in the off hand, in a fight, with Concentration for it? */
const mayRun = (w: World, i: number): boolean => w.gear!.off[i] === OFF_HAND.hourglass && fighting(w, i) && w.seats.conc[i] > (w.gear!.still[i] ? 0 : LOADOUT.glassNeeds);
export const standsStill = (w: World, i: number): boolean => i < MAX_SEATS && !!w.gear && w.gear.still[i] > 0;
/** One tick of Space held or not for it. `free`: nothing else keeps the hands busy. True while it runs. */
export function tickGlass(w: World, i: number, buttons: number, free: boolean): boolean {
  if (!w.gear) return false;
  const g = w.gear, s = w.seats, on = carries(w) && !!(buttons & BTN.self) && free && mayRun(w, i) && (g.still[i] > 0 || s.queueLen[i] === 0);
  g.still[i] = on ? g.still[i] + 1 : 0;
  if (!on) return false;
  s.conc[i] = Math.max(0, s.conc[i] - LOADOUT.glassCosts / 60);
  if (g.still[i] % 30 === 1) w.events.push({ tick: w.clock[0], kind: 'move', who: i, x: w.bodies.x[i], y: w.bodies.y[i], text: 'siphon', look: EL.arcane });
  return true;
}
/** A body slot is somebody else's now. */
export function forgetGear(w: World, j: number): void {
  const g = w.gear;
  if (!g) return;
  g.slam[j] = 0;
  const m = w.missiles;   // (an arrow on its way comes down where they were)
  for (let k = 0; k < m.type.length; k++) if (m.type[k] === MISSILE.shot && m.lastHit[k] === j) m.lastHit[k] = -1;
  for (let i = 0; i < MAX_SEATS; i++) if (g.mark[i] === j) { g.mark[i] = -1; g.shots[i] = 0; }
}
