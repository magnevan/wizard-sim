/**
 * Goblin shamans who cast: each has one element, the one that glows in his staff, and does with it what a wizard would.
 *
 *   FIRE    marks the ground under a wizard, and a second later it burns.
 *   COLD    levels his staff, then holds a spray of frost that follows you, slowly.
 *   LIFE    holds a mending beam on whoever of his own is hurt. It mends the first body in its way, whoever that is.
 *   SHIELD  holds a pane of glass in front of a friend, one who is casting if there is one.
 *
 * He casts, walks a few steps, and casts again. All of it is magic he holds or has laid, so Arcane undoes it: one touch ends
 * his spell, puts out his ground and bursts his glass, he reels, and the goblins beside him go down. Any other hit only
 * breaks off the cast. Fire and Cold never go for the same wizard at once: water against the one is what the other freezes.
 * A shaman with no element (`el` 0) keeps to his own glass and his bolts (enemy-magic.ts).
 * With CASTERS.trades each does something else with it, which asks more of you, and priests cast too: trades.ts.
 * why: design/2026-12-24-casters-that-cast
 */
import { ARCH, ARCHETYPES, standsBy } from './archetypes';
import { compile, type SpellSpec } from './compile';
import { SURFACE, T } from './config';
import { channelTick, clearLine, fireSpell, placeRadius } from './effects';
import { EL } from './elements';
import { angleDiff, len } from './geom';
import { snuffFloor } from './surfaces';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { TRADE, aimWall, breakCall, carryGlass, carryTo, isBig, layWall, plies, snuffWall, startCloud, widenGlass } from './trades';
import { breakGlass, paneOf } from './walls';
import { AI, EV, KIND, MAX_BODIES, MAX_SEATS, type World } from './world';

export const CASTER = {
  /** Fire: s of warning, how long his ground burns as a share of a wizard's, how long he stands over it with his arms out, and s till the next. */
  fire: { warns: 1, lasts: 0.45, ends: 1.7, rests: 2.6, reach: 11, stands: 8 },
  /** Cold: s he levels his staff, s the spray ends, turns a second it follows at, its strength as a share of a wizard's, s till the next. */
  cold: { warns: 0.8, ends: 3.2, turns: 0.07, power: 0.6, rests: 2.6, reach: 6.4, stands: 5 },
  /** Life: s to the beam, the longest he holds it; whom he mends (below this share of their health). */
  life: { warns: 0.4, ends: 4, rests: 1.4, reach: 11, stands: 9.5, below: 0.8 },
  /** Shield: how far off a friend he covers, u, and the longest he holds it, s. */
  shield: { warns: 0.4, ends: 5, rests: 2.5, reach: 9, stands: 8 },
  /** s one with nobody left to help takes to turn to Fire. */
  turns: 1,
  /** Turns round his target he moves on between two casts. */
  steps: 0.06,
  /** A cast is broken off by so much damage; s before he tries again. */
  hurt: 12, breaks: 1.2,
  /** Arcane: s he reels, s without glass, how near a goblin goes down with him, u, and for how long, s; and s before it can do that to him again. */
  undone: { reels: 2.5, glass: 8, near: 3, down: 1.1, again: 3 },
} as const;
/** What one who is no shaman casts by (EnemyRules.casts): s before Arcane can undo him again, the damage that breaks a spell of his off, how strong his Life is as a share of a wizard's, and other numbers for his spell than a shaman's. */
export interface OwnCasts { readonly again: number; /** s of rest once undone, if more than a shaman's. */ readonly pause?: number; readonly hurt: number; readonly mends?: number; readonly rule?: CastNumbers }
export type CastNumbers = { warns: number; ends: number; rests: number; reach: number; stands: number };

const ruleOf = (el: number): CastNumbers | undefined => (el === EL.fire ? CASTER.fire : el === EL.cold ? CASTER.cold : el === EL.life ? CASTER.life : el === EL.shield ? CASTER.shield : undefined);
const ruleFor = (w: World, i: number, el: number): CastNumbers | undefined => w.mode.enemies?.casts?.(w, i)?.rule ?? (plies(w, i) ? TRADE.casts[el] : undefined) ?? ruleOf(el);
const specs: SpellSpec[] = [];
/** The spell a shaman of element `el` casts: one rune of it, as a wizard's. */
export const castSpec = (el: number): SpellSpec => (specs[el] ??= el === EL.fire ? compile(['fire'], 'place') : el === EL.cold ? compile(['cold'], 'force') : compile(['life'], 'force'));

const standing = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0;
const canAct = (w: World, i: number): boolean => !w.bodies.stun[i] && !w.bodies.frozen[i] && !w.bodies.down[i];

/** Makes shaman i a caster of element `el` (EL.fire, cold, life or shield; 0: glass and bolts). His first cast is `wait` s off. */
export function giveElement(w: World, i: number, el: number, wait = 1): void {
  const m = w.magic!;
  m.el[i] = el; m.cast[i] = 0; m.rest[i] = T(wait);
}

/** The numbers of the spell caster i has: a shaman's, or his own. Undefined with none. */
export const castRule = (w: World, i: number): CastNumbers | undefined => ruleFor(w, i, elementOf(w, i));

/** The element shaman i casts, 0 for none. */
export const elementOf = (w: World, i: number): number => (i >= MAX_SEATS && standing(w, i) ? w.magic?.el[i] ?? 0 : 0);

/** s into what shaman i is casting (its warning included), or undefined. */
export const castTime = (w: World, i: number, alpha = 0): number | undefined => (w.magic?.cast[i] ? (w.magic.cast[i] - 1 + alpha) / 60 : undefined);

/** Is his spell out: does his spray blow, his beam mend, his glass stand? */
export const castHeld = (w: World, i: number): boolean => { const r = castRule(w, i); return !!r && w.magic!.cast[i] > T(r.warns); };

/** Has shaman i magic about him that Arcane can undo: a spell, or ground of his that burns? */
export const castsMagic = (w: World, i: number): boolean => !!w.magic?.el[i] && standing(w, i);

/** Has a caster of the other of Fire and Cold his mind on wizard t? (By their trades both may: a fire you go round and a cold you can't wait out.) */
function claimed(w: World, i: number, t: number): boolean {
  if (plies(w, i)) return false;
  const m = w.magic!, other = m.el[i] === EL.fire ? EL.cold : m.el[i] === EL.cold ? EL.fire : 0;
  if (!other) return false;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (m.el[j] === other && ((m.cast[j] > 0 && m.onto[j] === t) || (m.laid[j] > 0 && m.lonto[j] === t)) && standing(w, j)) return true;
  return false;
}

/** The nearest wizard within `reach` u that caster i can see and may go for, or -1. */
function markFor(w: World, i: number, reach: number): number {
  const b = w.bodies;
  let best = -1, bd = reach;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (b.kind[s] !== KIND.wizard || b.hp[s] <= 0 || b.downed[s] || claimed(w, i, s)) continue;
    const d = len(b.x[s] - b.x[i], b.y[s] - b.y[i]);
    if (d < bd && clearLine(w, b.x[i], b.y[i], b.x[s], b.y[s], b.team[i])) { bd = d; best = s; }
  }
  return best;
}

/** Whom caster i helps: with Life the one with the least of their health left (a brute first), with Shield a friend who is casting, else whoever is nearest to a wizard. -1 for nobody. */
function friendFor(w: World, i: number, reach: number, big = false): number {
  const b = w.bodies, m = w.magic!, mends = m.el[i] === EL.life, below = big ? TRADE.life.below : CASTER.life.below;
  let best = -1, bv = Infinity;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) {
    if (j === i || !standing(w, j) || ARCHETYPES[b.arch[j]].passive || (big && !isBig(w.bodies.arch[j])) || (mends && b.hp[j] >= b.maxHp[j] * below) || (!mends && paneOf(w, j) >= 0)) continue;
    if (len(b.x[j] - b.x[i], b.y[j] - b.y[i]) > reach || !clearLine(w, b.x[i], b.y[i], b.x[j], b.y[j], b.team[i])) continue;
    let v = mends ? b.hp[j] / b.maxHp[j] - (b.arch[j] === ARCH.brute ? 1 : 0) : m.cast[j] > 0 ? -1000 : 0;
    if (!mends) { const [s, d] = nearestWizard(w, j); if (s < 0) continue; v += d; }
    if (v < bv) { bv = v; best = j; }
  }
  return best;
}

/** Has caster i nobody else standing on his side near him? */
function alone(w: World, i: number): boolean {
  const b = w.bodies;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (j !== i && standing(w, j) && !ARCHETYPES[b.arch[j]].passive && !standsBy(b.arch[j]) && len(b.x[j] - b.x[i], b.y[j] - b.y[i]) < CASTER.life.reach * 1.5) return false;
  return true;
}

export function nearestWizard(w: World, i: number): [number, number] {
  const b = w.bodies;
  let best = -1, bd = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (b.kind[s] !== KIND.wizard || b.hp[s] <= 0 || b.downed[s]) continue;
    const d = len(b.x[s] - b.x[i], b.y[s] - b.y[i]);
    if (d < bd) { bd = d; best = s; }
  }
  return [best, bd];
}

/** Ends what caster i is casting; the next is `rest` s off. */
function endCast(w: World, i: number, rest: number): void {
  const m = w.magic!;
  if (m.el[i] === EL.shield && m.cast[i]) { const pane = paneOf(w, i); if (pane >= 0) breakGlass(w, pane, true); }
  m.cast[i] = 0; m.rest[i] = T(rest);
  m.side[i] ^= 1; // the next few steps go the other way
}

/** Arcane has touched shaman i, one who holds no portal: his spell ends, his ground goes out, his glass bursts, he reels, and the goblins beside him go down. */
export function undoCaster(w: World, i: number): void {
  const m = w.magic!, b = w.bodies, u = CASTER.undone, pane = paneOf(w, i), own = w.mode.enemies?.casts?.(w, i);
  if (own && m.undone[i] > 0) return; // (it steels itself: only the first touch undoes it)
  if (pane >= 0) breakGlass(w, pane);
  if (plies(w, i)) snuffWall(w, i);
  else if (m.laid[i] > 0) snuffFloor(w, m.lx[i], m.ly[i], placeRadius(w, i, castSpec(EL.fire)) + 0.3);
  m.laid[i] = 0;
  if (w.trades) breakCall(w, i, CASTER.breaks);
  if (m.cast[i]) endCast(w, i, CASTER.breaks);
  m.glassT[i] = Math.max(m.glassT[i], T(u.glass));
  if (m.undone[i] > 0) return; // (a beam held on him touches him every tick)
  m.undone[i] = T(own?.again ?? u.again); if (own?.pause) m.rest[i] = Math.max(m.rest[i], T(own.pause));
  b.stun[i] = Math.max(b.stun[i], T(u.reels));
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) {
    const a = ARCHETYPES[b.arch[j]];
    if (j === i || !standing(w, j) || a.passive || a.heavy || b.arch[j] === ARCH.shaman || len(b.x[j] - b.x[i], b.y[j] - b.y[i]) > u.near) continue;
    b.down[j] = Math.max(b.down[j], T(u.down));
  }
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.castUndone, who: i, x: b.x[i], y: b.y[i], amount: u.near, look: m.el[i] || EL.shield });
}

/** One tick of caster i. `glass`: puts a pane in front of body `of`, towards `face`, owned by him; false when there is no room for one. */
export function tickCaster(w: World, i: number, glass: (of: number, face: number) => boolean): void {
  const m = w.magic!, b = w.bodies, el = m.el[i], own = w.mode.enemies?.casts?.(w, i), trade = plies(w, i), r = ruleFor(w, i, el);
  if (m.undone[i] > 0) m.undone[i]--;
  if (m.laid[i] > 0) m.laid[i]--;
  if (!r) return;
  const pane = trade && el === EL.shield ? paneOf(w, i) : -1;
  if (pane >= 0) {
    m.cast[i] = 0;
    if (!canAct(w, i)) return; // (it stands where it is while he can't walk it)
    if (!alone(w, i)) { carryGlass(w, i); return; }
    breakGlass(w, pane, true);
  }
  if (!m.cast[i]) {
    if (m.rest[i] > 0) { m.rest[i]--; return; }
    if (!canAct(w, i) || (el === EL.shield && m.glassT[i] > 0)) return;
    const aids = el === EL.life || el === EL.shield, t = aids ? friendFor(w, i, r.reach, trade && el === EL.life && TRADE.someBig(w, i)) : markFor(w, i, r.reach);
    if (t < 0) {
      // (one who mends or covers, with nobody left to do it for, turns to Fire. The shamans of the opening keep to their one element)
      if ((w.trip || trade) && aids && alone(w, i)) { m.el[i] = EL.fire; m.rest[i] = T(CASTER.turns); return; }
      m.rest[i] = T(0.2); return;
    }
    if (w.trip && b.ai[i] === AI.windup) return; // (the bolt he is at goes first)
    m.onto[i] = t; m.cast[i] = 1; m.was[i] = b.hp[i];
    m.cx[i] = b.x[t]; m.cy[i] = b.y[t];
    if (trade && el === EL.fire) aimWall(w, i, t);
    b.face[i] = m.face0[i] = atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i]);
    w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.castBegins, who: i, x: b.x[i], y: b.y[i], x2: m.cx[i], y2: m.cy[i], amount: r.warns, look: el });
    return;
  }
  const t = m.onto[i], n = m.cast[i]++, out = n - T(r.warns);
  if (!canAct(w, i) || b.hp[i] < m.was[i] - (own?.hurt ?? CASTER.hurt)) { endCast(w, i, CASTER.breaks); return; }
  if (n >= T(r.ends)) { endCast(w, i, r.rests); return; }
  b.face[i] = m.face0[i];
  if (el === EL.fire) {
    if (out !== 0) return;
    if (trade) { layWall(w, i); m.laid[i] = T(TRADE.fire.burns); m.lx[i] = m.cx[i]; m.ly[i] = m.cy[i]; m.lonto[i] = t; return; }
    fireSpell(w, i, castSpec(el), m.face0[i], m.cx[i], m.cy[i], 0, { lasts: CASTER.fire.lasts });
    m.laid[i] = T(CASTER.fire.lasts * SURFACE.fire); m.lx[i] = m.cx[i]; m.ly[i] = m.cy[i]; m.lonto[i] = t;
    return;
  }
  const there = t >= 0 && b.hp[t] > 0 && b.kind[t] !== KIND.none && !b.downed[t], at = there ? atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i]) : m.face0[i];
  if (el === EL.cold && trade) { if (out === 0) startCloud(w, i); return; }
  if (el === EL.cold) {
    const off = angleDiff(at, m.face0[i]), step = CASTER.cold.turns / 60;
    m.face0[i] += Math.max(-step, Math.min(step, off));
    if (out >= 0) channelTick(w, i, castSpec(el), m.face0[i], { x: b.x[i], y: b.y[i], t: out, power: CASTER.cold.power, end: (x, y) => { m.cx[i] = x; m.cy[i] = y; } });
    return;
  }
  if (el === EL.life) {
    if (!there || b.hp[t] >= b.maxHp[t] || len(b.x[t] - b.x[i], b.y[t] - b.y[i]) > r.reach + 2) { endCast(w, i, r.rests); return; }
    m.face0[i] = at;
    if (out >= 0) channelTick(w, i, castSpec(el), at, { x: b.x[i], y: b.y[i], t: out, power: own?.mends ?? (trade ? TRADE.life.power : undefined), end: (x, y) => { m.cx[i] = x; m.cy[i] = y; } });
    return;
  }
  // Shield: the pane stands where he put it, before a friend who may walk on; it goes with the cast
  if (out === 0) {
    const [s] = there ? nearestWizard(w, t) : [-1];
    if (s < 0 || !glass(trade ? i : t, trade ? atan2Turns(b.y[s] - b.y[i], b.x[s] - b.x[i]) : atan2Turns(b.y[s] - b.y[t], b.x[s] - b.x[t]))) endCast(w, i, r.rests);
    else if (trade) { widenGlass(w, i); m.cast[i] = 0; } // (he carries it from here on)
  } else if (out > 0 && paneOf(w, i) < 0) { m.cast[i] = 0; m.rest[i] = T(r.rests); m.glassT[i] = T(CASTER.undone.glass); }
}

/** Where a caster walks to between two casts: his own distance from target t, a few steps round it from where he stood. By his trade he keeps to the side he is on, behind the others: his rests are long enough to walk all the way round. */
export function castStand(w: World, i: number, t: number): [number, number] | undefined {
  const m = w.magic!, b = w.bodies, r = (plies(w, i) ? TRADE.casts[m.el[i]] : undefined) ?? ruleOf(m.el[i]);
  if (!r) return undefined;
  if (m.cast[i]) return [b.x[i], b.y[i]];
  const carry = m.el[i] === EL.shield && plies(w, i) && paneOf(w, i) >= 0 ? carryTo(w, i) : undefined;
  if (carry) return carry;
  const a = atan2Turns(b.y[i] - b.y[t], b.x[i] - b.x[t]) + (plies(w, i) ? 0 : m.side[i] ? CASTER.steps : -CASTER.steps);
  return [b.x[t] + cosTurns(a) * r.stands, b.y[t] + sinTurns(a) * r.stands];
}
