/**
 * Conjured guards (docs/explorations/2026-11-05-guards.md, and its round 2,
 * 2026-11-05-guards-round-2.md). A guard is Shield + a lead element, conjured once; it lasts until its
 * HP runs out. It owns two gestures and two always-on traits:
 *
 *   Defend   Space (nothing queued): hold = block frontal hits into the guard's HP; a tap timed as a
 *            hit lands = parry, which stops the hit and sets off the guard's parry effect.
 *            Every guard blocks shots; only the Bulwark's block also stops melee (the others' block
 *            effects still answer a melee hit: Ember thorns, Tide shove). Only the Prism stops beams.
 *   Retreat  Shift+RMB (nothing queued): each guard moves you differently (one doesn't move you).
 *            Free, with a fixed 0.5 s recovery in which you can't Retreat or Defend again.
 *   Passive  always on while carried.
 *   Resists  always on while carried, from any direction. Carrying a guard costs a little walking speed.
 *   Mixing   the lead element sets Defend and Retreat. Every other element mixes in its passive and
 *            min(1, n·0.5) of its guard's resistance row (n: its runes; ARMS.mixShare): under a Leaf
 *            only its strengths, under any other lead its weaknesses too. It also coats the guard
 *            (not a Leaf): a block, parry or Retreat that touches someone bites them with it.
 *
 *   Guard (queue)          Defend: block / parry                 Retreat       Passive
 *   Mirror buckler (S)     narrow, glances shots / reflects one   Backstep 3u   Light: full speed blocking, widest parry
 *   Bulwark (S+E)          wide, stops melee / bashes down        Shove step    Anchored: no knockback (and 15 % slower)
 *   Ember targe (S+F)      a block / a burst of flame             Flame step    Warm: no chill, freeze or burning; dry at once.
 *                                                                               Searing: melee attackers that hit you catch fire
 *   Rime kite (S+C)        chills melee attackers / freezes them  Ice slide     Skater: glides on ice
 *   Spike kite (S+Ice)     stops melee and stabs / a spike burst  Spike step    Bristling: melee attackers that hit you are stabbed
 *                          and caltrops in front                  (caltrops)    (the defensive one of the two that hurt)
 *   Spark ring (S+L)       weakest / chain discharge              Blink         Grounded: chain lightning skips you
 *   Tide shield (S+W)      shoves and soaks / a shoving wave      Surge         Quenched: can't burn
 *   Prism (S+A)            stores what it blocks as charge /      Phase         Clear: allies' beams and sprays don't hurt you
 *                          returns the shot, beam or spray;
 *                          the only block that stops beams and sprays; lowered with charge, it fires the Lance
 *   Leaf aegis (S+Li)      heals allies around you / burst heal   Seed step     Regrowth: slow healing
 */
import { bulldozes } from './auras';
import { tideHarm, tideMore } from './tide';
import { indoorsClip, walledOff } from './indoors';
import { thornsClip } from './thorns';
import { ARCHETYPES } from './archetypes';
import { ARMS, FRIENDLY, FRONT, GUARD_STOPS, SHIELD, STATUS, STRUCT, T } from './config';
import { EL, N_EL, cancelOpposed, formOf } from './elements';
import { cellAt, floorDisc, touchFloor } from './surfaces';
import { hit, hitOpts, type Payload } from './payload';
import { spawnZone } from './zones';
import { jumpTarget, zap } from './effects';
import { kindle } from './blazes';
import { inCone, len } from './geom';
import { addChill, addKnock, applyHit, ignite, thawsSoon } from './hit';
import { friendShare, spared } from './friendly';
import { cosTurns, sinTurns } from './trig';
import { siphonTarget } from './held';
import { carries, putOn, standsStill } from './gear';
import { drainShield, isRockHit, payloadDamage, wallAt, wardResist } from './walls';
import { EV, GUARD, GUARD_NAME, KIND, MAX_SEATS, MISSILE, PF, ZONE, alive, concMax, hopSafe, inWay, mendable, trialArm, type World } from './world';
import { helped } from './worn';
import { healedInFight } from './fighting';

/** Resistance columns. */
export const RES = { physical: 0, fire: 1, cold: 2, lightning: 3, arcane: 4 } as const;
const COLS = ['physical', 'fire', 'cold', 'lightning', 'arcane'] as const;
/**
 * Guard g's resistance to `col` while carried, from the share of the damage it stops (GUARD_STOPS in config.ts), on a
 * hyperbolic scale: damage taken is 1 / (1 + r), so points add up and stacking never reaches immunity (r = 1/3 stops a
 * quarter, 1 half, 3 three quarters). A negative r is a weakness: damage taken is 1 - r.
 */
function rowAt(g: number, col: number): number {
  const stops = (GUARD_STOPS as Record<string, Partial<Record<string, number>>>)[GUARD_NAME[g]]?.[COLS[col]] ?? 0;
  return stops > 0 ? Math.min(stops, 0.95) / (1 - Math.min(stops, 0.95)) : stops;
}
/**
 * What each element lends whoever a heal with it touches, by column: its strongest in full. Its own table and not the
 * guards', so that tuning what a guard stops leaves heals alone. why: design/2026-12-28-the-bulwark-protects-when-raised
 */
const LENDS: Readonly<Record<number, readonly number[]>> = {
  [EL.earth]: [1, 1 / 3, 1 / 3, 0, 0], [EL.fire]: [0, 1, 1 / 3, 0, 0], [EL.cold]: [1 / 3 / 3, 0, 1, 0, 0], [EL.ice]: [1 / 3, 0, 1, 0, 0],
  [EL.lightning]: [0, 0, 0, 1, 0], [EL.water]: [0, 1, 0, 0, 0], [EL.arcane]: [0, 0, 0, 0, 1],
};
/** The guard an element leads to, and the resistance column that is "its own" (-1: Water and Life deal no damage). */
const GUARD_OF: Record<number, number> = { [EL.earth]: GUARD.bulwark, [EL.fire]: GUARD.ember, [EL.cold]: GUARD.rime, [EL.ice]: GUARD.spike, [EL.lightning]: GUARD.spark, [EL.water]: GUARD.tide, [EL.arcane]: GUARD.prism, [EL.life]: GUARD.leaf };
const OWN_COL: Record<number, number> = { [EL.earth]: RES.physical, [EL.fire]: RES.fire, [EL.cold]: RES.cold, [EL.ice]: RES.physical, [EL.lightning]: RES.lightning, [EL.arcane]: RES.arcane };
/** Is seat i's guard beaten down, and on its way back (FRONT.back)? Meanwhile it does nothing for its bearer, and nothing to anybody (guardOf). */
export const guardDown = (w: World, i: number): boolean => w.seats.guard[i] > 0 && w.seats.guardHp[i] <= 0;
/** Does seat i carry a shield that is kept up with Concentration (FRONT.pays): a Bulwark, or the Prism you chose, which stops spells alone? */
export const paidShield = (w: World, i: number): boolean => FRONT.pays > 0 && (w.seats.guard[i] === GUARD.bulwark || (FRONT.gear >= 3 && w.seats.guard[i] === GUARD.prism));
/** Is it raised: hands only behind it, and no Concentration coming back? */
export const behindShield = (w: World, i: number): boolean => w.seats.guardT[i] > 0 && paidShield(w, i);
/** A guard's colour element (the view, events). */
export const GUARD_EL: readonly number[] = [0, EL.earth, EL.shield, EL.fire, EL.cold, EL.lightning, EL.water, EL.arcane, EL.life, EL.ice];

export const guardOf = (w: World, i: number): number => (i >= 0 && i < MAX_SEATS && !guardDown(w, i) ? w.seats.guard[i] : 0);
/**
 * The guard's lead element, as in spells: formOf on guardEls, which hold no Shield or Sigil, so the
 * strongest element present leads (Life, then Earth, Ice, Arcane, Lightning); without one, the
 * most runes of Water, Fire or Cold (ties in that order). 0 for none (Shield alone: the Mirror buckler).
 */
export const guardLead = (w: World, i: number): number => formOf(w.seats.guardEls, i);
/** Runes of element `id` in seat i's guard other than its lead (its mixed-in elements). */
const extra = (w: World, i: number, id: number): number => (id === guardLead(w, i) ? 0 : w.seats.guardEls[i * N_EL + id - 1]);
/** How much of its row a mixed-in element brings: half at 1 rune, all of it at 2. */
const share = (n: number): number => Math.min(1, n * ARMS.mixShare);

/** Shield + `counts` conjured as a guard by seat `src`: the lead element picks it. */
export function conjureGuard(w: World, src: number, counts: Uint8Array): void {
  const s = w.seats;
  s.guardEls.set(counts.subarray(0, N_EL), src * N_EL);
  s.guardEls[src * N_EL + EL.shield - 1] = 0;
  s.guardEls[src * N_EL + EL.sigil - 1] = 0;
  const lead = guardLead(w, src);
  s.guard[src] = lead ? GUARD_OF[lead] : GUARD.mirror;
  s.guardHp[src] = (ARMS.hp as Record<string, number>)[GUARD_NAME[s.guard[src]]] * guardSize(w, src);
  s.guardT[src] = 0; s.guardCd[src] = 0; s.retreatT[src] = 0; s.guardCharge[src] = 0;
}

/** What seat i brings to a fight by FRONT.gear: the sword, and the Bulwark at 2. As if conjured, so runes on Weapon still make others. */
export function takeGear(w: World, i: number): void {
  if (!FRONT.arms || !FRONT.gear) return;
  if (carries(w)) { putOn(w, i); return; }
  const s = w.seats, at = i * N_EL;
  s.weapon[i] = EL.fire; s.weaponUses[i] = STRUCT.weaponUses; s.wand[i] = 0;
  s.weaponEls.fill(0, at, at + N_EL); s.weaponEls[at + EL.fire - 1] = s.weaponEls[at + EL.lightning - 1] = 1;
  if (FRONT.gear < 2) return;
  const earth = new Uint8Array(N_EL); earth[EL.earth - 1] = 1;
  conjureGuard(w, i, earth);
}

/**
 * Seat t's guard's resistance to `col` (the hyperbolic r of rowAt; negative = a weakness). 0 without
 * a guard. Every mixed-in element adds its guard's row by its share. Under a Leaf (Life: preservation)
 * they add only their strengths; under any other lead, their weaknesses come too.
 */
export function resist(w: World, t: number, col: number): number {
  const g = guardOf(w, t);
  if (!g || (t < MAX_SEATS && paidShield(w, t))) return 0;
  let r = rowAt(g, col);
  for (let id = 1; id <= N_EL; id++) {
    const n = extra(w, t, id), mg = GUARD_OF[id];
    if (!n || !mg) continue;
    const v = rowAt(mg, col);
    if (g === GUARD.leaf && v < 0) continue;
    r += share(n) * v;
  }
  return r;
}
/** taken, with `x` more resistance points on top (a ward's): every point on the same scale, added. Column -1 has no other resistance. */
export function takenPlus(w: World, t: number, col: number, x: number): number {
  const b = w.bodies, r = (col >= 0 ? resist(w, t, col) + (b.blessT[t] > 0 ? b.bless[t * 5 + col] : 0) : 0) + x;
  return r >= 0 ? 1 / (1 + r) : 1 - r;
}

/** Is seat `seat`'s ward a general one (Shield alone, no elements)? It softens every element a little instead of resisting some strongly. */
export function wardGeneral(w: World, seat: number): boolean {
  const e = w.seats.wardEls, at = seat * N_EL;
  for (let id = 1; id <= N_EL; id++) if (id !== EL.shield && id !== EL.sigil && e[at + id - 1]) return false;
  return true;
}

/**
 * The resistance points seat `seat`'s ward gives against element `id` (wardResist). Cold's chill and an Ice coat
 * are one family against Cold; Ice's impact is matter, which only an Ice coat meets (a Cold coat refuses its chill, not its stab).
 * why: code/2026-12-21-water-states
 */
export function wardPoints(w: World, seat: number, id: number): number {
  const e = w.seats.wardEls, at = seat * N_EL;
  const n = id === EL.cold ? Math.max(e[at + EL.cold - 1], e[at + EL.ice - 1]) : e[at + id - 1];
  return wardResist(n);
}

/**
 * The share of `col` damage body t takes: 1 / (1 + r), or 1 - r for a weakness. r is its guard's
 * resistance (seats only) plus what a heal lent it (any body).
 */
export function taken(w: World, t: number, col: number): number {
  if (col !== RES.fire && w.bodies.kind[t] === KIND.enemy && ARCHETYPES[w.bodies.arch[t]].onlyFire) return 0; // a bramble: blows bounce off
  if (w.bodies.kind[t] === KIND.enemy && ARCHETYPES[w.bodies.arch[t]].onlyArcane) return 0; // a portal: blows go through it
  if (w.bodies.kind[t] === KIND.enemy && (ARCHETYPES[w.bodies.arch[t]].onlyEarth || ARCHETYPES[w.bodies.arch[t]].wood)) return 0; // the armillary's ring: they ring off it
  return takenPlus(w, t, col, 0);
}

/**
 * The imbue: a heal carrying elements besides Life builds up resistance in whoever it heals,
 * like frost builds chill, and it decays (tickStatuses). Each other element's rune adds blessRate x the hit's scale to
 * its strengths (LENDS; never weaknesses: Life preserves). Resistance is hyperbolic (taken), so there's no cap, but the decay is proportional, so a
 * steady heal settles at blessRate x runes / blessDecay and fades soon after it stops. Every element in a heal does something.
 */
export function bless(w: World, t: number, els: Uint8Array, at: number, scale = 1): void {
  const b = w.bodies;
  for (let id = 1; id <= N_EL; id++) {
    const n = els[at * N_EL + id - 1], row = LENDS[id];
    if (!n || !row) continue;
    for (let col = 0; col < 5; col++) if (row[col] > 0) b.bless[t * 5 + col] += ARMS.blessRate * n * scale * row[col];
    b.blessT[t] = 1;
  }
}
/** The resistance column of an element's damage (Earth is physical), or -1. */
export const colOf = (id: number): number => OWN_COL[id] ?? -1;

/**
 * The coat: seat i's mixed-in elements, as a payload's 9 counts (0 when it has none, or under a Leaf,
 * whose extras only preserve). A block, parry or Retreat that touches someone bites them with it:
 * the Bulwark's sturdy barrier burns, chills, soaks...; a Prism's returned beam carries it.
 */
const COAT = new Uint8Array(N_EL);
function coatOf(w: World, i: number): Uint8Array | null {
  const g = guardOf(w, i);
  if (!g || g === GUARD.leaf) return null;
  let any = false;
  for (let id = 1; id <= N_EL; id++) { COAT[id - 1] = extra(w, i, id); if (COAT[id - 1]) any = true; }
  return any ? COAT : null;
}
/** Bites body j with seat i's coat, pushing along (ux, uy). */
function biteBack(w: World, i: number, j: number, ux: number, uy: number): void {
  const c = coatOf(w, i);
  if (!c || j < 0 || !alive(w, j) || j === i) return;
  applyHit(w, j, c, 0, { scale: ARMS.coatScale, heal: false, scald: false, freeze: false, source: i, dirX: ux, dirY: uy, push: 0 });
  w.events.push({ tick: w.clock[0], kind: 'move', who: i, x: w.bodies.x[j], y: w.bodies.y[j], text: 'coat', look: guardCoatLook(w, i) });
}
const MIX = new Uint8Array(N_EL);
/** A payload (els at `at`) plus seat i's coat, opposites cancelled; null when nothing is left. */
function mixCoat(w: World, i: number, els: Uint8Array, at: number): Uint8Array | null {
  const c = coatOf(w, i);
  for (let k = 0; k < N_EL; k++) MIX[k] = els[at * N_EL + k] + (c ? c[k] : 0);
  return cancelOpposed(MIX) ? MIX : null;
}
/** Runes in seat i's guard (Shield aside), at least 1. */
const guardRunes = (w: World, i: number): number => {
  let n = 0;
  for (let k = 0; k < N_EL; k++) n += w.seats.guardEls[i * N_EL + k];
  return Math.max(1, n);
};
/** Every rune past the first makes the guard bigger, as in spells: more guard HP and a longer Retreat. */
export const guardSize = (w: World, i: number): number => 1 + ARMS.runeSize * (guardRunes(w, i) - 1);
/** The colour of seat i's coat: its most numerous mixed-in element (0 for none). */
export function guardCoatLook(w: World, i: number): number {
  let best = 0, n = 0;
  for (let id = 1; id <= N_EL; id++) { const c = extra(w, i, id); if (c > n) { best = id; n = c; } }
  return best;
}

// ---- passives ----------------------------------------------------------------------------------

/** Does seat i's guard have guard g's passive: its lead's, or a mixed-in element's? */
export function hasPassive(w: World, i: number, g: number): boolean {
  const lead = guardOf(w, i);
  if (!lead || (paidShield(w, i) && !blocking(w, i))) return false;
  if (lead === g) return true;
  const id = GUARD_EL[g];
  return g !== GUARD.mirror && extra(w, i, id) > 0;
}
/** Anchored (Bulwark): no knockback while carried. */
export const anchored = (w: World, i: number): boolean => hasPassive(w, i, GUARD.bulwark);
/** No chill or freeze: Warm (Ember) and an own-element cold resistance (Rime). */
export const warm = (w: World, i: number): boolean => hasPassive(w, i, GUARD.ember) || resist(w, i, RES.cold) >= ARMS.resStatus;
/** Can't burn: an own-element fire resistance (Ember), or Quenched (Tide). */
export const unburnable = (w: World, i: number): boolean => hasPassive(w, i, GUARD.tide) || resist(w, i, RES.fire) >= ARMS.resStatus;
/** Skates on ice: knockback carries on (Rime's Ice slide). Nobody else slides. */
export const sureFooted = (w: World, i: number): boolean => hasPassive(w, i, GUARD.rime);
/** Grounded (Spark): chain lightning skips this seat. */
export const grounded = (w: World, i: number): boolean => hasPassive(w, i, GUARD.spark);
/** Clear (Prism): an ally's beams and sprays don't hurt this seat. */
export const clear = (w: World, i: number): boolean => i < MAX_SEATS && hasPassive(w, i, GUARD.prism);
/** Phasing back (the Prism's Retreat) or the spear's dash: passes through bodies. */
export const phased = (w: World, i: number): boolean => i < MAX_SEATS && ((guardOf(w, i) === GUARD.prism && w.seats.retreatT[i] > 0) || w.seats.dashT[i] > 0);
/**
 * The two-handed weapons, the ice bow and the earth maul: while one is out a carried guard rides on the back, keeping its
 * passive and its Retreat but not its block (docs/explorations/2026-11-20-weapon-motion-flow.md).
 */
export const twoHanded = (weapon: number): boolean => weapon === EL.ice || weapon === EL.earth;
/** Is seat i's Prism raised: it blocks ARMS.prismBlock of the Arcane in what hits it (hit.ts). why: code/2026-12-21-arcane-gear */
export const prismRaised = (w: World, i: number): boolean => i >= 0 && i < MAX_SEATS && guardOf(w, i) === GUARD.prism && w.seats.guardT[i] > 0;
export const blocking = (w: World, i: number): boolean => guardOf(w, i) !== 0 && w.seats.guardT[i] > 0;

/**
 * Walking speed from what you carry: a guard or a weapon costs a little each; the Bulwark is slow;
 * a raised guard slows you (the Mirror is Light); channelling a weapon Special slows or roots you.
 */
export function walkMult(w: World, i: number): number {
  if (standsStill(w, i)) return 0;
  const s = w.seats;
  let k = !trialArm(w, i) && s.weapon[i] && s.weaponUses[i] > 0 ? ARMS.carryWalk : 1;
  if (s.specT[i] > 0) k *= s.weapon[i] === EL.arcane && siphonTarget(w, i) < 0 ? 0 : ARMS.auraWalk; // Siphon on nothing roots you, on a target slows you; Mend slows you
  const g = guardOf(w, i);
  if (!g) return k;
  if (paidShield(w, i)) return blocking(w, i) ? k * SHIELD.walk : k;
  k *= ARMS.carryWalk;
  if (hasPassive(w, i, GUARD.bulwark)) k *= ARMS.bulwarkWalk;
  const up = blocking(w, i);
  if (g === GUARD.bulwark) return k * (up ? ARMS.bulwarkBlockWalk : 1);
  return up && g !== GUARD.mirror ? k * ARMS.blockWalk : k;
}

const blockHalf = (g: number): number => (g === GUARD.mirror ? ARMS.blockMirror : g === GUARD.bulwark ? ARMS.blockBulwark : ARMS.block);
const parryTicks = (g: number): number => T(g === GUARD.mirror ? ARMS.parryMirror : ARMS.parry);

/** Is an attack travelling along (dx, dy) coming at seat i's front, within its guard's arc? */
export function fromFront(w: World, i: number, dx: number, dy: number): boolean {
  const d = len(dx, dy);
  if (d < 1e-9) return false;
  return (-dx * cosTurns(w.bodies.face[i]) - dy * sinTurns(w.bodies.face[i])) / d >= cosTurns(paidShield(w, i) ? SHIELD.half : blockHalf(guardOf(w, i)));
}
/**
 * Does a shot, beam or dash of `src`'s with elements `els`, going along (dx, dy), pass through body t? One of the party does
 * that for another (FRIENDLY.through), but not one it would help, by thawing them or putting them out, nor one who holds a guard up to it.
 * why: design/2027-01-01-shots-go-through-friends
 */
export function throughFriend(w: World, src: number, t: number, els: Uint8Array, at: number, dx: number, dy: number): boolean {
  if (!FRIENDLY.through || !spared(w, src, t)) return false;
  const b = w.bodies, has = (e: number): number => els[at * N_EL + e - 1];
  if (has(EL.fire) ? b.frozen[t] || b.chill[t] > 0 : b.burn[t] > 0 && (has(EL.cold) || has(EL.ice) || (has(EL.water) && !b.scald[t]))) return false;
  return !(t < MAX_SEATS && blocking(w, t) && fromFront(w, t, dx, dy));
}
/** Blocking, and the press was recent enough to be a parry. */
export const parrying = (w: World, i: number): boolean => blocking(w, i) && !paidShield(w, i) && w.seats.guardT[i] <= parryTicks(guardOf(w, i)); // (raising the paid one over and over would stop everything for nothing)

const move = (w: World, i: number, text: string, x2?: number, y2?: number, look = GUARD_EL[w.seats.guard[i]]) =>
  w.events.push({ tick: w.clock[0], kind: 'move', who: i, x: w.bodies.x[i], y: w.bodies.y[i], x2, y2, text, look });

/** A guard's full health. */
export const guardFull = (w: World, i: number): number => (ARMS.hp as Record<string, number>)[GUARD_NAME[w.seats.guard[i]]] * guardSize(w, i);
/** What a blow of its bearer's gives a guard that is up back. */
export const mendGuard = (w: World, i: number, n: number): void => { const s = w.seats; if (s.guard[i] && s.guardHp[i] > 0) s.guardHp[i] = Math.min(guardFull(w, i), s.guardHp[i] + n); };
/** Seat i's shield held off `held`: its bearer pays, and can't hold it up any longer with too little left. */
function payShield(w: World, i: number, held: number): void {
  drainShield(w, i, FRONT.pays * held);
  if (w.seats.conc[i] > SHIELD.falls) return;
  w.seats.guardHp[i] = 0; w.seats.guardT[i] = 0; move(w, i, 'guardbreak'); // (tickGuards brings it back)
}
/** The Prism you hold up with Concentration stopped a spell of `harm`: it pays, and keeps the spell's force for the Lance. */
function takeSpell(w: World, i: number, harm: number): void { store(w, i, harm); payShield(w, i, harm); }
/** A swing of seat i's landed from behind its shield. */
export const shieldGives = (w: World, i: number): void => { if (behindShield(w, i)) w.seats.conc[i] = Math.min(concMax(w, i), w.seats.conc[i] + SHIELD.gives); };
/** The guard soaks `amount`; at 0 it breaks. */
export function damageGuard(w: World, i: number, amount: number, wear = 1): void {
  const s = w.seats, g = s.guard[i];
  if (!g) return;
  if (g === GUARD.prism) store(w, i, amount);
  s.guardHp[i] -= amount * (g === GUARD.spark ? ARMS.sparkBlock : 1) * wear;
  if (s.guardHp[i] <= 0) {
    move(w, i, 'guardbreak');
    s.guardCharge[i] = 0;
    if (FRONT.back) { s.guardHp[i] = 0; s.guardCd[i] = T(FRONT.back); s.guardT[i] = 0; return; } // beaten down: it comes back (tickGuards)
    s.guard[i] = GUARD.none; s.guardT[i] = 0; s.guardEls.fill(0, i * N_EL, (i + 1) * N_EL);
  }
}

/** The Prism stores what its raised block takes, as charge. */
function store(w: World, i: number, amount: number): void {
  w.seats.guardCharge[i] = Math.min(ARMS.chargeMax, w.seats.guardCharge[i] + amount);
}

const LANCE = new Uint8Array(N_EL);
/**
 * Seat i lowered its block. A Prism holding at least lanceMin charge fires the Lance: an instant arcane
 * line straight ahead (stopped by rock) that hits everything on it, allies too, for lanceBase + the
 * charge. The coat rides on it (imbue, like the wand), opposites cancelled.
 */
export function guardRelease(w: World, i: number): void {
  const s = w.seats, b = w.bodies;
  if (guardOf(w, i) !== GUARD.prism || s.guardCharge[i] < ARMS.lanceMin) return;
  const f = b.face[i], ux = cosTurns(f), uy = sinTurns(f), x = b.x[i], y = b.y[i];
  let reach = ARMS.lanceRange;
  for (let d = 0.5; d < reach; d += 0.25) {
    if (isRockHit(w, wallAt(w, x + ux * d, y + uy * d, 0.1))) { reach = d; break; }
  }
  const mixed = mixCoat(w, i, one(EL.arcane).counts, 0);
  if (mixed) {
    LANCE.set(mixed);
    const scale = (ARMS.lanceBase + s.guardCharge[i]) / payloadDamage(LANCE, 0, 1);
    for (let j = 0; j < b.kind.length; j++) {
      if (j === i || !alive(w, j)) continue;
      const rx = b.x[j] - x, ry = b.y[j] - y, along = rx * ux + ry * uy;
      if (along < 0 || along > reach + b.r[j] || Math.abs(rx * uy - ry * ux) > b.r[j] + ARMS.lanceWidth) continue;
      applyHit(w, j, LANCE, 0, { scale, heal: false, scald: false, freeze: false, source: i, dirX: ux, dirY: uy, push: 0 });
    }
  }
  s.guardCharge[i] = 0;
  move(w, i, 'lance', x + ux * reach, y + uy * reach, guardCoatLook(w, i) || EL.arcane);
}

// Scratch payloads (one rune of an element), never kept.
const ONE: Payload[] = [];
function one(id: number): Payload {
  if (!ONE[id]) { const c = new Uint8Array(N_EL); c[id - 1] = 1; ONE[id] = { counts: c, at: 0, heal: id === EL.life, scald: false, freeze: false, mod: id === EL.water ? 'push' : null, look: id, formN: 1 }; }
  return ONE[id];
}

/** Every body in a cone in front of seat i (not i): `fn(body, ux, uy)` with the push direction. */
function cone(w: World, i: number, range: number, half: number, fn: (j: number, ux: number, uy: number) => void): void {
  const b = w.bodies, f = b.face[i];
  for (let j = 0; j < b.kind.length; j++) {
    if (j === i || !alive(w, j) || !inCone(b.x[i], b.y[i], f, half, range, b.x[j], b.y[j], b.r[j]) || walledOff(w, b.x[i], b.y[i], b.x[j], b.y[j])) continue;
    const dx = b.x[j] - b.x[i], dy = b.y[j] - b.y[i], d = len(dx, dy) || 1;
    fn(j, dx / d, dy / d);
  }
}

/** A parry by seat i against `src` (the attacker, -1 unknown): each guard's own effect, a big flash and a one-word pop. */
function parryEffect(w: World, i: number, src: number, melee: boolean): void {
  const b = w.bodies, g = guardOf(w, i);
  move(w, i, 'parry');
  w.events.push({ tick: w.clock[0], kind: 'hit', who: i, x: b.x[i], y: b.y[i], amount: 0, ev: EV.parry, text: 'Parry!' });
  const foe = src >= 0 && alive(w, src) && src !== i;
  const away = (j: number): [number, number] => { const dx = b.x[j] - b.x[i], dy = b.y[j] - b.y[i], d = len(dx, dy) || 1; return [dx / d, dy / d]; };
  switch (g) {
    case GUARD.bulwark: // bashes the attacker down
      if (foe && len(b.x[src] - b.x[i], b.y[src] - b.y[i]) < ARMS.bashRange) { const [ux, uy] = away(src), ff = friendShare(w, i, src); if (!bulldozes(w, src)) b.down[src] = Math.max(b.down[src], T(STATUS.knockdown * 2 * ff.control)); b.kx[src] += ux * ARMS.bashKnock * ff.push; b.ky[src] += uy * ARMS.bashKnock * ff.push; }
      break;
    case GUARD.ember: // a short burst of flame forward
      cone(w, i, ARMS.flameBurstRange, ARMS.flameBurstHalf, (j, ux, uy) => { hit(w, j, one(EL.fire), hitOpts(one(EL.fire), i, 1, ux, uy)); });
      move(w, i, 'flameburst');
      break;
    case GUARD.rime: // freezes a melee attacker for a moment
      if (foe && melee) { b.frozen[src] = Math.max(b.frozen[src], T(thawsSoon(w, src) ? ARMS.rimeFreezeOwn : ARMS.rimeFreeze)); w.events.push({ tick: w.clock[0], kind: 'freeze', who: src, x: b.x[src], y: b.y[src] }); }
      break;
    case GUARD.spark: { // discharges a chain arc to the nearest enemies, stunning them
      const done: number[] = [i];
      for (let k = 0; k < ARMS.dischargeJumps; k++) {
        const best = jumpTarget(w, b.x[i], b.y[i], ARMS.dischargeRange, done, b.team[i], undefined, -1);
        if (best < 0) break;
        zap(w, i, best, one(EL.lightning), ARMS.dischargePower);
        done.push(best);
      }
      break;
    }
    case GUARD.tide: // a wave that shoves everything in front
      cone(w, i, ARMS.tideWaveRange, ARMS.tideWaveHalf, (j, ux, uy) => { hit(w, j, one(EL.water), hitOpts(one(EL.water), i, 1, ux, uy)); if (!hopSafe(w, j)) { const shove = ARMS.tideWaveKnock * friendShare(w, i, j).push * tideMore(w, i, j); b.kx[j] += ux * shove; b.ky[j] += uy * shove; } });
      move(w, i, 'tidewave');
      break;
    case GUARD.leaf: healAround(w, i, ARMS.leafParryHeal, true, true); break;
    case GUARD.spike: { // spikes burst out in a cone, and caltrops are left in front
      const p = one(EL.ice), f = b.face[i];
      cone(w, i, ARMS.spikeBurstRange, ARMS.spikeBurstHalf, (j, ux, uy) => { if (b.team[j] !== b.team[i]) hit(w, j, p, hitOpts(p, i, ARMS.spikeBurstScale, ux, uy)); });
      spawnZone(w, ZONE.caltrops, i, p, b.x[i] + cosTurns(f) * 1.5, b.y[i] + sinTurns(f) * 1.5, ARMS.spikeCaltropR, T(ARMS.spikeCaltropLife), 0);
      move(w, i, 'spikeburst');
      break;
    }
    default: break; // the Mirror and the Prism send the shot back (guardMissile, applyHit)
  }
}

/** Allies around seat i (within ARMS.leafRange of it, or of (cx, cy); any side; `self`: i too) are healed `amount`. */
function healAround(w: World, i: number, amount: number, event: boolean, self = false, cx = w.bodies.x[i], cy = w.bodies.y[i]): void {
  const b = w.bodies;
  for (let j = 0; j < MAX_SEATS; j++) {
    if ((j === i && !self) || b.kind[j] !== KIND.wizard || !mendable(w, j) || b.team[j] !== b.team[i]) continue;
    if (j !== i && (len(b.x[j] - cx, b.y[j] - cy) > ARMS.leafRange || walledOff(w, cx, cy, b.x[j], b.y[j]))) continue;
    w.tally?.heal(w, j, i, Math.max(0, Math.min(amount, b.maxHp[j] - b.hp[j])), null, 'guard');
    b.hp[j] = Math.min(b.maxHp[j], b.hp[j] + amount); helped(w, j, i); healedInFight(w, i, j);
    if (event) w.events.push({ tick: w.clock[0], kind: 'heal', who: j, src: i, x: b.x[j], y: b.y[j], amount, look: EL.life });
  }
}

/**
 * A shot reaching seat i, travelling along (ux, uy). 0: not blocked (it hits as usual); 1: the guard
 * took it (the shot is spent); 2: sent back (the caller has turned it round).
 */
export function guardMissile(w: World, i: number, j: number, ux: number, uy: number): 0 | 1 | 2 {
  if (!blocking(w, i) || !fromFront(w, i, ux, uy)) return 0;
  const m = w.missiles, g = guardOf(w, i), src = m.owner[j];
  if (g === GUARD.prism && paidShield(w, i)) {
    if (!(m.flags[j] & PF.spell) && !(w.magic && m.type[j] === MISSILE.bolt)) return 0; // (an arrow or a pot is no spell)
    const held = payloadDamage(m.els, j, m.scale[j], !!(m.flags[j] & PF.spell));
    w.tally?.held(w, i, i, held, 'guard', src);
    takeSpell(w, i, held * friendShare(w, src, i).damage); move(w, i, 'block');
    return 1;
  }
  if (paidShield(w, i)) { // (a shot it doesn't stop whole goes on, weaker)
    const held = payloadDamage(m.els, j, m.scale[j], !!(m.flags[j] & PF.spell)) * SHIELD.shots;
    w.tally?.held(w, i, i, held, 'guard', src);
    m.scale[j] *= 1 - SHIELD.shots; payShield(w, i, held * friendShare(w, src, i).damage); move(w, i, 'block');
    return SHIELD.shots < 1 ? 0 : 1;
  }
  w.tally?.held(w, i, i, payloadDamage(m.els, j, m.scale[j], !!(m.flags[j] & PF.spell)), parrying(w, i) ? 'parry' : 'guard', src);
  if (parrying(w, i)) {
    if (g === GUARD.mirror || g === GUARD.prism) {
      m.vx[j] = -m.vx[j]; m.vy[j] = -m.vy[j]; m.owner[j] = i; m.lastHit[j] = i;
      parryEffect(w, i, src, false);
      return 2;
    }
    parryEffect(w, i, src, false);
    return 1;
  }
  if (g === GUARD.mirror) { // a glancing block: the shot skips off to the side, and the buckler isn't worn down
    const side = m.vx[j] * cosTurns(w.bodies.face[i] + 0.25) + m.vy[j] * sinTurns(w.bodies.face[i] + 0.25) >= 0 ? 0.25 : -0.25;
    const sp = len(m.vx[j], m.vy[j]), a = w.bodies.face[i] + side;
    m.vx[j] = cosTurns(a) * sp; m.vy[j] = sinTurns(a) * sp; m.lastHit[j] = i;
    move(w, i, 'glance');
    return 2;
  }
  let dmg = payloadDamage(m.els, j, m.scale[j], !!(m.flags[j] & PF.spell));
  if (g === GUARD.ember && m.els[j * N_EL + EL.water - 1]) dmg = Math.max(dmg, ARMS.emberDouseMin) * ARMS.emberWater; // Water douses it
  damageGuard(w, i, dmg, friendShare(w, src, i).damage);
  move(w, i, 'block');
  return 1;
}

/**
 * An enemy's melee blow of `dmg` from `src` landing on seat t, travelling along (dx, dy). Returns
 * the share of it that lands: a parry stops it, a Bulwark block stops it; the rest are cut by the
 * guard's physical resistance. Block effects answer the attacker (Ember thorns, Tide shove).
 */
export function guardMelee(w: World, t: number, src: number, dmg: number, dx: number, dy: number): number {
  const g = guardOf(w, t);
  if (!g) return 1;
  const b = w.bodies, land = taken(w, t, RES.physical);
  const foe = src >= 0 && alive(w, src);
  if (paidShield(w, t)) {
    if (g === GUARD.prism) return 1;
    // (by where the striker stands: a slam comes from the spot it hits, which may be at your feet or behind you)
    const b = w.bodies, sx = src >= 0 ? b.x[t] - b.x[src] : dx, sy = src >= 0 ? b.y[t] - b.y[src] : dy;
    if (!blocking(w, t) || !fromFront(w, t, sx, sy)) return 1;
    w.tally?.held(w, t, t, dmg * SHIELD.blows, 'guard', src); move(w, t, 'block'); payShield(w, t, dmg * SHIELD.blows);
    return 1 - SHIELD.blows;
  }
  const parry = parrying(w, t), front = blocking(w, t) && fromFront(w, t, dx, dy), whole = front && (parry || !!FRONT.swing || g === GUARD.bulwark || g === GUARD.spike);
  if (whole || land < 1) w.tally?.held(w, t, t, whole ? dmg : dmg * (1 - land), front && parry ? 'parry' : 'guard', src);
  if (!front) { passiveBite(w, t, src, foe, dx, dy); return land; }
  if (parry) { parryEffect(w, t, src, true); biteBack(w, t, src, -dx, -dy); return 0; }
  if (foe) biteBack(w, t, src, -dx, -dy); // the coat bites back
  if (g === GUARD.prism && !FRONT.swing) store(w, t, dmg); // the blow still lands, and the Prism keeps its force (damageGuard keeps that of one it stops)
  passiveBite(w, t, src, foe, dx, dy);
  if (foe && g === GUARD.spike) { const p = one(EL.ice); hit(w, src, p, hitOpts(p, t, ARMS.spikeStab, -dx, -dy)); } // the block's spikes
  if (foe && g === GUARD.rime) { addChill(w, src, ARMS.rimeChill * tideMore(w, t, src)); w.events.push({ tick: w.clock[0], kind: 'move', who: t, x: b.x[src], y: b.y[src], text: 'chill', look: EL.cold }); } // frost bites back
  if (foe && g === GUARD.tide) { applyHit(w, src, one(EL.water).counts, 0, { scale: 1, heal: false, scald: false, freeze: false, source: t, dirX: -dx, dirY: -dy, push: 0 }); const shove = ARMS.tideShove * tideMore(w, t, src); b.kx[src] -= dx * shove; b.ky[src] -= dy * shove; }
  if (FRONT.swing || g === GUARD.bulwark || g === GUARD.spike) { damageGuard(w, t, dmg); move(w, t, 'block'); return 0; }
  return land;
}

/**
 * The two guards that hurt whoever lands a melee blow on you, from any side, blocking or not
 * (Fire the damage-heavy one, Ice the defensive one): Searing (Ember) sets the attacker alight; Bristling (Spike kite)
 * stabs it. A mixed-in Fire or Ice brings its passive, as every passive does.
 */
function passiveBite(w: World, t: number, src: number, foe: boolean, dx: number, dy: number): void {
  if (!foe) return;
  if (hasPassive(w, t, GUARD.ember)) ignite(w, src, STATUS.burnContact * tideHarm(w, t, src), t);
  if (hasPassive(w, t, GUARD.spike)) { const p = one(EL.ice); hit(w, src, p, hitOpts(p, t, ARMS.spikeTouch, -dx, -dy)); }
}

/**
 * A beam (or spray) tick on seat t from `src`. Returns the scale left of it: an ally's does nothing
 * to a Clear seat (the Prism's passive, or mixed in); the Prism stops it from the front while
 * blocking, and a parry turns it on its caster.
 */
export function guardBeam(w: World, t: number, src: number, els: Uint8Array, at: number, scale: number, dx: number, dy: number, spell = false): number {
  const b = w.bodies;
  if (src >= 0 && src !== t && clear(w, t) && b.team[src] === b.team[t]) return 0;
  if (guardOf(w, t) !== GUARD.prism || !blocking(w, t) || !fromFront(w, t, dx, dy)) return 1;
  w.tally?.held(w, t, t, payloadDamage(els, at, scale, spell), parrying(w, t) ? 'parry' : 'guard', src);
  if (parrying(w, t) && src >= 0 && src !== t && alive(w, src)) {
    // The returned beam carries the coat, mixed as in the queue: opposites cancel rune for rune, so a
    // Cold Prism sends a Fire beam back weaker, and swallows it whole when the coat matches its runes.
    const r = mixCoat(w, t, els, at);
    if (r) applyHit(w, src, r, 0, { scale, spell, heal: false, scald: false, freeze: false, source: t, dirX: -dx, dirY: -dy, push: 0 });
    if (w.clock[0] % 6 === 0) move(w, t, 'parry');
  } else {
    const harm = payloadDamage(els, at, scale, spell), ours = friendShare(w, src, t).damage;
    if (paidShield(w, t)) takeSpell(w, t, harm * ours); else damageGuard(w, t, harm, ours);
    if (w.clock[0] % 12 === 0) move(w, t, 'block');
  }
  return 0;
}

// ---- Retreat -----------------------------------------------------------------------------------

/** Knockback speed that carries a body `d` units on plain floor (it decays by 0.86 a tick). */
const glide = (d: number): number => d * 0.14 * 60;

/** Lays an element on the floor along a line, every half cell, optionally with its own lifetime. */
function floorLine(w: World, x1: number, y1: number, x2: number, y2: number, el: number, life = 0): void {
  const d = len(x2 - x1, y2 - y1), n = Math.max(1, Math.ceil(d / 0.25));
  for (let k = 0; k <= n; k++) {
    const c = cellAt(w, x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n);
    if (c < 0) continue;
    touchFloor(w, c, el);
    if (life && w.surf.kind[c]) w.surf.life[c] = life;
  }
}

/** Can body i stand at (x, y): in the arena, not in rock or on water, not on another body? */
function free(w: World, i: number, x: number, y: number): boolean {
  const b = w.bodies, r = b.r[i];
  if (Math.abs(x) > w.dims.w / 2 - r || Math.abs(y) > w.dims.h / 2 - r) return false;
  if ((w.terrain.water[cellAt(w, x, y)] && !w.terrain.depth.length) || isRockHit(w, wallAt(w, x, y, r, -1, true))) return false;
  for (let j = 0; j < b.kind.length; j++) if (j !== i && inWay(w, j) && len(b.x[j] - x, b.y[j] - y) < b.r[j] + r) return false;
  return true;
}

/** Seat i's guard's Retreat, away from where it faces. Starts the fixed recovery. */
export function guardRetreat(w: World, i: number, face: number): void {
  const b = w.bodies, s = w.seats, g = guardOf(w, i);
  const bx = -cosTurns(face), by = -sinTurns(face), x = b.x[i], y = b.y[i];
  const k = guardSize(w, i); // more runes, a longer Retreat
  s.guardCd[i] = T(ARMS.retreatRecovery);
  s.guardT[i] = 0;
  const push = (d: number, ux = bx, uy = by) => { b.kx[i] += ux * glide(d); b.ky[i] += uy * glide(d); }; // your own move: never blocked by Anchored
  switch (g) {
    case GUARD.bulwark: { // Shove step: a short step back, and the slab knocks back whatever was in front
      const far = (FRONT.leapBack || ARMS.shoveStep) * k;
      if (FRONT.leapBack) s.retreatT[i] = T(FRONT.leapRest);
      push(far);
      cone(w, i, ARMS.shoveRange, 0.2, (j, ux, uy) => { if (b.team[j] !== b.team[i]) { addKnock(w, j, ux, uy, ARMS.shoveKnock); b.stun[j] = Math.max(b.stun[j], T(ARMS.shoveStun)); biteBack(w, i, j, ux, uy); } });
      move(w, i, 'shovestep', x + bx * far, y + by * far);
      return;
    }
    case GUARD.ember: {
      push((ARMS.flameStep * k));
      floorLine(w, x, y, x + bx * (ARMS.flameStep * k), y + by * (ARMS.flameStep * k), EL.fire, T(ARMS.flameLine));
      kindle(w, x + bx * ARMS.flameStep * k / 2, y + by * ARMS.flameStep * k / 2, ARMS.flameStep * k / 2, ARMS.flameLine, { floor: true });
      move(w, i, 'flamestep', x + bx * (ARMS.flameStep * k), y + by * (ARMS.flameStep * k));
      return;
    }
    case GUARD.rime: {
      const d = (ARMS.iceSlide * k);
      floorLine(w, x, y, x + bx * (d + 0.5), y + by * (d + 0.5), EL.cold);
      // on ice, knockback decays by 0.985 a tick, so the slide needs far less push
      b.kx[i] += bx * d * ARMS.iceSlidePush; b.ky[i] += by * d * ARMS.iceSlidePush; // most of it in the first 0.7 s; the strip's end stops you
      move(w, i, 'iceslide', x + bx * d, y + by * d);
      return;
    }
    case GUARD.spark: {
      const to = ARMS.blink * k, far = to * Math.min(thornsClip(w, x, y, x + bx * to, y + by * to), indoorsClip(w, x, y, x + bx * to, y + by * to)); // (not over a ring of thorns)
      let nx = x + bx * far, ny = y + by * far;
      for (let n = 0; n < 16 && !free(w, i, nx, ny); n++) { nx -= bx * (far / 16); ny -= by * (far / 16); }
      if (!free(w, i, nx, ny)) { nx = x; ny = y; }
      spawnZone(w, ZONE.spark, i, one(EL.lightning), x, y, ARMS.sparkRadius, T(ARMS.spark), 0);
      w.events.push({ tick: w.clock[0], kind: 'blink', who: i, x, y, x2: nx, y2: ny });
      move(w, i, 'spark', nx, ny);
      b.x[i] = nx; b.y[i] = ny;
      if (w.ice) w.ice.wetT[i] = 0;
      b.heldBy[i] = -1; // out of a grabber's claws (enemies.ts grab)
      return;
    }
    case GUARD.tide: {
      push((ARMS.surge * k));
      cone(w, i, ARMS.surgeReach, ARMS.surgeHalf, (j, ux, uy) => { hit(w, j, one(EL.water), hitOpts(one(EL.water), i, 1, ux, uy)); if (!hopSafe(w, j)) { const shove = ARMS.surgeKnock * friendShare(w, i, j).push * tideMore(w, i, j); b.kx[j] += ux * shove; b.ky[j] += uy * shove; } });
      floorDisc(w, x, y, 0.8, EL.water);
      move(w, i, 'surge', x + bx * (ARMS.surge * k), y + by * (ARMS.surge * k));
      return;
    }
    case GUARD.spike: { // Spike step: a step back, caltrops left where you stood
      push((ARMS.spikeStep * k));
      spawnZone(w, ZONE.caltrops, i, one(EL.ice), x, y, ARMS.spikeCaltropR, T(ARMS.spikeCaltropLife), 0);
      move(w, i, 'spikestep', x + bx * (ARMS.spikeStep * k), y + by * (ARMS.spikeStep * k));
      return;
    }
    case GUARD.prism: push((ARMS.phase * k)); s.retreatT[i] = T(ARMS.phaseTime); move(w, i, 'phase', x + bx * (ARMS.phase * k), y + by * (ARMS.phase * k)); return;
    case GUARD.leaf: { // Seed step: a hop back that blooms where you land, healing you and the allies there (never enemies)
      const lx = x + bx * (ARMS.seedStep * k), ly = y + by * (ARMS.seedStep * k);
      push((ARMS.seedStep * k));
      healAround(w, i, ARMS.seedHeal, true, true, lx, ly);
      move(w, i, 'seedstep', lx, ly);
      return;
    }
    default: break;
  }
  push((ARMS.backstep * k)); // the Mirror's crisp hop
  move(w, i, 'backstep', x + bx * (ARMS.backstep * k), y + by * (ARMS.backstep * k));
}

// ---- per tick ----------------------------------------------------------------------------------

/** Guards' timers, passives and held-block effects; pins wearing off. After the surfaces, before statuses. */
export function tickGuards(w: World): void {
  const b = w.bodies, s = w.seats;
  for (let i = 0; i < b.kind.length; i++) if (b.root[i] > 0) b.root[i]--;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (s.guardCd[i] > 0) s.guardCd[i]--;
    if (s.retreatT[i] > 0) s.retreatT[i]--;
    if (s.dashT[i] > 0) s.dashT[i]--;
    const g = s.guard[i];
    if (paidShield(w, i)) { if (guardDown(w, i)) { if (s.conc[i] < SHIELD.rises) continue; s.guardHp[i] = guardFull(w, i); move(w, i, 'guardback'); } }
    else if (guardDown(w, i)) { if (!s.guardCd[i]) { s.guardHp[i] = guardFull(w, i) / 2; move(w, i, 'guardback'); } else continue; }
    if (!g || !s.active[i] || b.kind[i] !== KIND.wizard || b.downed[i]) continue;
    // Passives, the lead's or mixed in from a second element.
    if (hasPassive(w, i, GUARD.ember)) { b.wet[i] = 0; b.chill[i] = 0; b.frozen[i] = 0; b.burn[i] = 0; } // Warm: dry at once; fire can't hurt it
    if (hasPassive(w, i, GUARD.tide)) b.burn[i] = 0; // Quenched
    if (hasPassive(w, i, GUARD.leaf) && b.hp[i] > 0) { w.tally?.heal(w, i, i, Math.max(0, Math.min(ARMS.regrowth / 60, b.maxHp[i] - b.hp[i])), null, 'guard'); b.hp[i] = Math.min(b.maxHp[i], b.hp[i] + ARMS.regrowth / 60); } // Regrowth
    if (s.guardT[i] && g === GUARD.leaf) healAround(w, i, ARMS.leafBlockHeal / 60, false);
    if (!s.guardT[i] && s.guardCharge[i] > 0) s.guardCharge[i] = Math.max(0, s.guardCharge[i] - ARMS.chargeFade / 60);
  }
}
