/**
 * Weapon blows: a weapon's or the bare staff's melee cone, swung by a wizard or held by a structure.
 */
import { touchLights } from './lights';
import { bulldozes, openPrice } from './auras';
import { ARMS, FRONT, DISRUPT, PERKS, SHAPES, STRUCT, T } from './config';
import { EL, N_EL, blowKey } from './elements';
import { angleDiff, inCone, len } from './geom';
import { HIT_KIND, addKnock, setHitKind, slabBlock, softenBlow } from './hit';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { RES, mendGuard, shieldGives, taken } from './guards';
import { solidShare } from './shades';
import { disruptSeat } from './held';
import { friendShare } from './friendly';
import { castOnFloes } from './floes';
import { metInFight } from './fighting';
import { castOnCore } from './ice';
import { castOnStraw } from './straw';
import { passesTear } from './enemy-magic';
import { facesMine } from './mine';
import { clipRay, disruptOf, disruptShare, isEnemyGlass, payloadDamage, rayHitsSeg, segT } from './walls';
import { batterWall } from './wallblow';
import { ARCH, ARCHETYPES, ATTACK } from './archetypes';
import { breakCall } from './jobs';
import { NOWHERE } from './enemies';
import { AI, EV, GUARD, KIND, MAX_SEATS, MAX_WALLS, PU, TEAM, alive, hopSafe, inWay, shapes, stackOf, trialArm, wearPlace, type World } from './world';
import { hit, hitEvent, hitOpts, type Payload, weaponPayload } from './payload';

/** One blow of a weapon, or of the bare staff (p null). */
export interface Blow {
  /** Cone half-angle (turns; 0.5 or more is a full circle that pushes outward) and reach (u). */
  half: number; reach: number;
  /** Physical damage and knockback (u/s), before `scale`'s share of the damage. */
  dmg: number; knock: number;
  /** Power multiplier (a Heavy, a Sweep). */
  scale: number;
  /** The weapon's element (0 for the staff): the move's look and a death's element. */
  look: number;
  /** The weapon's elements, landing at ARMS.blowPayload x scale; null for the staff. */
  p: Payload | null;
  /** The move event the view draws ('strike', 'sweep'). */
  move: string;
  ox?: number; oy?: number;
  /**
   * A timed Sweep's slice: only bodies whose bearing lies [from, to) turns behind `face` (the way the blade turns) are
   * hit. The move event goes out with the first slice (from 0) only.
   */
  arc?: readonly [number, number];
  /** A swung blade: how far to each side it passes (turns, ARMS.swingHalf). */
  swing?: number;
  /** A plain blade's Heavy: a mode can ask for one (mode.ts struck: the drum's brass). */
  heavy?: boolean;
  breaks?: 'goblins' | 'all';
  /** The lead element of the weapon's own runes in this blow (FRONT.infuse), 0 for bare steel: what the view draws it as. */
  lead?: number;
  /** What the elements land at, in place of `scale` and the payload's own factor. */
  power?: number;
  /** No move for the view, and nothing for the shield: a part of a blow that has told both. */
  quiet?: boolean;
  /** Told of every enemy it harmed. */
  each?: (i: number) => void;
}

/** The most a nudged friend is pushed (u/s). */
const NUDGE = 3;

/**
 * A weapon blow: everything in the cone takes a physical hit (damage and knockback) plus the
 * weapon's elements, so a weapon whose element deals no damage (the trident's Water) still lands.
 * The hands heal instead: their payload is a heal, with no physical hit. Emits the move event the
 * view draws as the weapon thrusting or spinning (no burst event: it would read as a nova). Returns how many bodies it met.
 */
export function weaponBlow(w: World, src: number, face: number, o: Blow): number {
  const power = o.power ?? o.scale * (o.p?.spell ? 1.6 : ARMS.blowPayload);
  let met = 0, landed = false;
  const b = w.bodies, x = o.ox ?? b.x[src], y = o.oy ?? b.y[src], dx = cosTurns(face), dy = sinTurns(face), full = o.half >= 0.5, tick = w.clock[0];
  const heal = !!o.p?.heal, heart = 1 + PERKS.glassDmg * stackOf(w, src, PU.glass), strikes = !heal && o.dmg > 0;
  const physical = (i: number) => o.dmg * o.scale * heart * taken(w, i, RES.physical) * (w.mode.share?.(w, i, src) ?? 1) * solidShare(w, i);
  setHitKind(HIT_KIND.melee);
  const passed = o.swing ? passedOver(w, src, x, y, face, o, o.swing) : -1;
  const panes = strikes && (w.magic || w.klass || w.mine) && b.team[src] === TEAM.players ? glassInReach(w, x, y, face, o) : [];
  for (const [k, px, py] of panes) {
    met++;
    const d = o.dmg * o.scale * heart, share = o.p ? disruptShare(o.p.counts, o.p.at) : 0;
    batterWall(w, k, d + (o.p ? payloadDamage(o.p.counts, o.p.at, power) : 0), o.p ? o.p.counts[o.p.at * N_EL + EL.fire - 1] : 0, px, py, share ? d * share * DISRUPT.blow + disruptOf(o.p!.counts, o.p!.at, power) : 0, src, 0);
  }
  for (let i = 0; i < b.kind.length; i++) {
    if (!inWay(w, i) || i === src || (panes.length && panes.some(([k]) => behind(w, k, x, y, b.x[i], b.y[i])))) continue;
    const reach = o.reach + (w.mode.slack?.(w, i, o) ?? 0);
    if (i !== passed && !(o.arc ? inArc(x, y, face, o.arc, reach, b.x[i], b.y[i], b.r[i]) : inCone(x, y, face, o.half, reach, b.x[i], b.y[i], b.r[i]))) continue;
    if (hopSafe(w, i) || (!heal && w.mode.unhurt?.(w, i))) continue;
    // a full-circle sweep pushes outward from you, not along your facing
    const ox = b.x[i] - x, oy = b.y[i] - y, ol = len(ox, oy) || 1, ux = full ? ox / ol : dx, uy = full ? oy / ol : dy;
    // the mode's say in what a blow meets (the drum's brass and straw, a friend who is only nudged)
    const say = w.mode.struck?.(w, src, i, o);
    met++;
    if (say) {
      if (say === 'took') continue;
      if (say === 'nudge') addKnock(w, i, ux, uy, Math.min(o.knock, NUDGE));
      w.events.push({ tick, kind: 'note', ev: EV.knock, who: i, src, x: b.x[i], y: b.y[i], look: o.look });
      continue;
    }
    if (strikes) metInFight(w, src, i);
    // stone armour meets the elements and the physical damage as one blow, so it wears one slab (STRUCT.slabs)
    const ff = friendShare(w, src, i);
    const blow: { dmg: number; met: boolean; stopped?: boolean; past?: number } = { dmg: strikes ? physical(i) : 0, met: false };
    let dealt = o.p ? hit(w, i, o.p, { ...hitOpts(o.p, src, power, ux, uy), blow }, false) : 0;
    // A weapon with Arcane in it disrupts a little with every blow, on top of its payload's own (DISRUPT.blow). why: code/2026-12-21-arcane-gear
    // spell shaping spares allies here as it does in hit()
    const spared = src < MAX_SEATS && shapes(w, src) && b.team[i] === b.team[src];
    const arcane = o.p && strikes && wearPlace(w, i) >= 0 && !spared ? disruptShare(o.p.counts, o.p.at) : 0;
    const own = strikes && !blow.met ? openPrice(w, i, physical(i) * ff.damage) : 0; // asked first: the disruption may end the Opening
    if (arcane > 0) disruptSeat(w, i, blow.dmg * ff.damage * arcane * DISRUPT.blow);
    let past = blow.past ?? 1; // the share a general ward lets through, of the shove too
    if (strikes && !blow.met) {
      const whole = slabBlock(w, i, physical(i), ff.damage, src), d = softenBlow(w, i, whole, ff.damage, src); // after the elements
      if (whole > 0) past = d / whole;
      if (d <= 0 && blow.dmg > 0) blow.stopped = true; // only a slab returns 0 for a real blow
      if (ff.damage > 0) {
        const lands = d * ff.damage + own;
        w.tally?.harm(w, i, src, lands, HIT_KIND.melee, o.p ? { els: o.p.counts, at: o.p.at, arm: true } : null);
        b.hp[i] -= lands;
        if (dealt <= 0) { b.lastEl[i] = o.look || EL.earth; b.lastMix[i] = 0; }
        b.lastHit[i] = tick; b.lastDX[i] = ux; b.lastDY[i] = uy; b.lastKind[i] = HIT_KIND.melee;
        dealt += lands;
      }
    }
    if (!heal && !blow.stopped) addKnock(w, i, ux, uy, o.knock * past * ff.push);
    if (o.breaks && dealt > 0) breakWindup(w, i, o.breaks === 'all');
    if (strikes && dealt > 0 && b.kind[i] === KIND.enemy) landed = true;
    if (o.each && dealt > 0 && b.kind[i] === KIND.enemy) o.each(i);
    if (FRONT.leapBack && src < MAX_SEATS && strikes && dealt > 0 && b.team[i] !== b.team[src] && w.seats.guard[src] === GUARD.bulwark) w.seats.retreatT[src] = 0; // who fights on may hop back again
    if (FRONT.mend && src < MAX_SEATS && strikes && dealt > 0 && b.team[i] !== b.team[src]) mendGuard(w, src, FRONT.mend);
    hitEvent(w, i, dealt, o.look, src);
  }
  if (landed && src < MAX_SEATS && !o.arc && !o.quiet) shieldGives(w, src); // (once, however many it met; a Sweep, which comes slice by slice, gives nothing)
  // its elements reach the harbor's two sources too
  if (o.p) touchLights(w, o.p.counts, o.p.at, x, y, (px, py, pr) => o.arc ? inArc(x, y, face, o.arc, o.reach, px, py, pr) : inCone(x, y, face, o.half, o.reach, px, py, pr));
  if (o.p && (w.ice || w.straw)) castOnCore(w, o.p.counts, o.p.at, (px, py) => (o.arc ? inArc(x, y, face, o.arc, o.reach, px, py, 0) : inCone(x, y, face, o.half, o.reach, px, py)), undefined, o.arc ? 0 : 1);
  // (a Sweep comes slice by slice, and heats a floe or straw once, with the first)
  if (o.p && o.arc && o.arc[0] === 0) { const round = (px: number, py: number): boolean => len(px - x, py - y) <= o.reach; castOnFloes(w, o.p.counts, o.p.at, round); castOnStraw(w, o.p.counts, o.p.at, round); }
  if (!o.quiet && (!o.arc || o.arc[0] === 0)) w.events.push({ tick, kind: 'move', who: src, x, y, x2: x + dx * o.reach, y2: y + dy * o.reach, text: o.move, look: o.look, amount: o.reach, ...(o.lead !== undefined ? { el: o.lead, half: o.half } : {}), ...(o.arc ? (nobodyNear(w, src, x, y, o.reach) ? { met: 0 } : {}) : { met }) });
  return met;
}

/**
 * Breaks body i's wind-up: a goblin's, which then rests, or (`all`) anybody's, who also lies on the ground for FRONT.floors s. Things that
 * only stand there keep their beat (a war drum), a caller tries again as after any broken call, and a slam broken off sends no shockwave.
 */
export function breakWindup(w: World, i: number, all: boolean, floors = FRONT.floors): void {
  const b = w.bodies, a = ARCHETYPES[b.arch[i]];
  if (b.kind[i] !== KIND.enemy || b.ai[i] !== AI.windup || a.passive || (!all && b.arch[i] !== ARCH.swarmer)) return;
  if (a.attack === ATTACK.slam) b.slamX[i] = NOWHERE;
  if (a.calls) breakCall(w, i); else { b.ai[i] = AI.cooldown; b.aiT[i] = 0; }
  if (all && floors && !bulldozes(w, i)) b.down[i] = Math.max(b.down[i], T(floors));
}

/** The enemies' panes this blow meets, and what blocks a mine, each with where: at its nearest point, or straight ahead. What stands behind one is safe from the blow. */
function glassInReach(w: World, x: number, y: number, face: number, o: Blow): [number, number, number][] {
  const wl = w.walls, out: [number, number, number][] = [], dx = cosTurns(face), dy = sinTurns(face), pad = STRUCT.wallThickness;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!isEnemyGlass(w, k) && !facesMine(w, k, x)) continue;
    const t = segT(x, y, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]), px = wl.x1[k] + (wl.x2[k] - wl.x1[k]) * t, py = wl.y1[k] + (wl.y2[k] - wl.y1[k]) * t;
    if (o.arc ? inArc(x, y, face, o.arc, o.reach, px, py, pad) : inCone(x, y, face, o.half, o.reach, px, py, pad)) { out.push([k, px, py]); continue; }
    const ahead = o.arc ? -1 : rayHitsSeg(x, y, dx, dy, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
    if (ahead >= 0 && ahead <= o.reach + pad) out.push([k, x + dx * ahead, y + dy * ahead]);
  }
  return out;
}
/** Does pane k, whole as the blow met it, stand between (x, y) and (bx, by)? */
function behind(w: World, k: number, x: number, y: number, bx: number, by: number): boolean {
  const wl = w.walls, d = len(bx - x, by - y), t = d < 1e-6 ? -1 : rayHitsSeg(x, y, (bx - x) / d, (by - y) / d, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
  return t >= 0 && t < d;
}

/** The enemy nearest the aim that a swung blade passes over, when its cone holds no enemy; else -1. why: design/2026-12-22-a-swing-hits-what-it-passes */
function passedOver(w: World, src: number, x: number, y: number, face: number, o: Blow, swing: number): number {
  const b = w.bodies;
  let best = -1, off = Infinity;
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i) || i === src || b.team[i] === b.team[src] || hopSafe(w, i) || passesTear(w, i, w.seats.weaponEls, src)) continue;
    if (inCone(x, y, face, o.half, o.reach, b.x[i], b.y[i], b.r[i])) return -1;
    if (!inCone(x, y, face, swing, o.reach + ARMS.swingSlack, b.x[i], b.y[i], b.r[i])) continue;
    // what you didn't aim at isn't hit through a wall (what you did aim at is, as ever)
    const dx = b.x[i] - x, dy = b.y[i] - y, d = len(dx, dy), gap = d - b.r[i];
    if (gap > 0 && clipRay(w, x, y, dx / d, dy / d, gap, b.team[src])[0] < gap - 1e-6) continue;
    const a = Math.abs(angleDiff(atan2Turns(b.y[i] - y, b.x[i] - x), face));
    if (a < off) { best = i; off = a; }
  }
  return best;
}

/** A timed Sweep's move goes out as its spin starts: is there nobody in its circle to meet? */
function nobodyNear(w: World, src: number, x: number, y: number, reach: number): boolean {
  const b = w.bodies;
  for (let i = 0; i < b.kind.length; i++) if (i !== src && inWay(w, i) && len(b.x[i] - x, b.y[i] - y) <= reach + b.r[i]) return false;
  return true;
}

/** Is a body within `reach` of (ox, oy), its centre's bearing [arc[0], arc[1]) turns behind `face`? */
function inArc(ox: number, oy: number, face: number, arc: readonly [number, number], reach: number, px: number, py: number, pr: number): boolean {
  const dx = px - ox, dy = py - oy, d = len(dx, dy);
  if (d > reach + pr) return false;
  const behind = d < 1e-6 ? 0 : (((face - atan2Turns(dy, dx)) % 1) + 1) % 1;
  return behind >= arc[0] && behind < arc[1];
}

/**
 * A blow with seat i's conjured weapon (the staff's if it holds none), with that weapon's numbers
 * (ARMS.blow*): a Strike with half undefined, a Sweep with half 0.5. `scale` multiplies the power,
 * `reach` the reach, `knock` the knockback. Spends nothing (hands.ts does). Returns how many bodies it met.
 */
export function heldBlow(w: World, i: number, face: number, move: string, o: { half?: number; scale?: number; reach?: number; knock?: number; arc?: readonly [number, number]; heavy?: boolean } = {}): number {
  const s = w.seats, el = s.weapon[i] && s.weaponUses[i] > 0 ? s.weapon[i] : 0, n = blowOf(el ? blowKey(el) : 'staff');
  const steel = !!FRONT.infuse && trialArm(w, i); // such a weapon pays for its runes blow by blow (hands.ts armBlow): a spin is bare steel
  const p = el && !steel ? weaponPayload(s.weaponEls, i) : null;
  return weaponBlow(w, i, face, {
    half: o.half ?? n.half, reach: n.reach * (o.reach ?? 1), dmg: n.dmg, knock: n.knock * (o.knock ?? 1),
    scale: o.scale ?? 1, look: el, p, lead: steel ? 0 : undefined, move, arc: o.arc, heavy: o.heavy,
    swing: el && o.half === undefined ? ARMS.swingHalf[blowKey(el)] : undefined,
  });
}

/** A weapon's blow from ARMS.blow* (key: its lead element's name, or 'staff'): cone, reach, damage, knockback. */
export function blowOf(key: string): { half: number; reach: number; dmg: number; knock: number } {
  const num = (t: Record<string, number>, d: number) => t[key] ?? d;
  const base = key === 'staff' ? SHAPES.swingRange : ((STRUCT.reach as Record<string, number>)[key] ?? 1.8);
  return { half: num(ARMS.blowHalf, SHAPES.swingHalfAngle), reach: base * num(ARMS.blowReach, 1), dmg: num(ARMS.blowDmg, 6), knock: num(ARMS.blowKnock, 3) };
}
