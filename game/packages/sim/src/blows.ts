/**
 * Weapon blows: a weapon's or the bare staff's melee cone, swung by a wizard or held by a structure.
 */
import { ARMS, PERKS, SHAPES, STATUS, STRUCT } from './config';
import { EL, elementName, queueFromCounts } from './elements';
import { inCone, len } from './geom';
import { HIT_KIND, addKnock, setHitKind, slabBlock } from './hit';
import { cosTurns, sinTurns } from './trig';
import { compile } from './compile';
import { RES, taken } from './guards';
import { PU, alive, stackOf, type World } from './world';
import { hit, hitEvent, hitOpts, type Payload, payloadOf } from './payload';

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
}

/**
 * A weapon blow: everything in the cone takes a physical hit (damage and knockback) plus the
 * weapon's elements, so a weapon whose element deals no damage (the trident's Water) still lands.
 * The hands heal instead: their payload is a heal, with no physical hit. Emits the move event the
 * view draws as the weapon thrusting or spinning (no burst event: it would read as a nova).
 */
export function weaponBlow(w: World, src: number, face: number, o: Blow): void {
  const b = w.bodies, x = o.ox ?? b.x[src], y = o.oy ?? b.y[src], dx = cosTurns(face), dy = sinTurns(face), full = o.half >= 0.5, tick = w.clock[0];
  const heal = !!o.p?.heal, glass = 1 + PERKS.glassDmg * stackOf(w, src, PU.glass), strikes = !heal && o.dmg > 0;
  const physical = (i: number) => o.dmg * o.scale * glass * taken(w, i, RES.physical) * (b.expose[i] ? STATUS.exposeMult : 1);
  setHitKind(HIT_KIND.melee);
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i) || i === src || !inCone(x, y, face, o.half, o.reach, b.x[i], b.y[i], b.r[i])) continue;
    // a full-circle sweep pushes outward from you, not along your facing
    const ox = b.x[i] - x, oy = b.y[i] - y, ol = len(ox, oy) || 1, ux = full ? ox / ol : dx, uy = full ? oy / ol : dy;
    // stone armour meets the elements and the physical damage as one blow, so it wears one slab (STRUCT.slabs)
    const blow = { dmg: strikes ? physical(i) : 0, met: false };
    let dealt = o.p ? hit(w, i, o.p, { ...hitOpts(o.p, src, o.scale * ARMS.blowPayload, ux, uy), blow }, false) : 0;
    if (strikes && !blow.met) {
      const d = slabBlock(w, i, physical(i)); // after the elements: an Arcane weapon's own Expose counts
      b.hp[i] -= d;
      if (dealt <= 0) { b.lastEl[i] = o.look || EL.earth; b.lastMix[i] = 0; }
      b.lastHit[i] = tick; b.lastDX[i] = ux; b.lastDY[i] = uy; b.lastKind[i] = HIT_KIND.melee;
      dealt += d;
    }
    if (!heal) addKnock(w, i, ux, uy, o.knock);
    hitEvent(w, i, dealt, o.look, src);
  }
  w.events.push({ tick, kind: 'move', who: src, x, y, x2: x + dx * o.reach, y2: y + dy * o.reach, text: o.move, look: o.look, amount: o.reach });
}

/**
 * A blow with seat i's conjured weapon (the staff's if it holds none), with that weapon's numbers
 * (ARMS.blow*): a Strike with half undefined, a Sweep with half 0.5. `scale` multiplies the power,
 * `reach` the reach, `knock` the knockback. Spends nothing (hands.ts does).
 */
export function heldBlow(w: World, i: number, face: number, move: string, o: { half?: number; scale?: number; reach?: number; knock?: number } = {}): void {
  const s = w.seats, el = s.weapon[i] && s.weaponUses[i] > 0 ? s.weapon[i] : 0, n = blowOf(el ? elementName(el) : 'staff');
  const p = el ? payloadOf(compile(queueFromCounts(s.weaponEls, i), 'conjure')) : null;
  weaponBlow(w, i, face, {
    half: o.half ?? n.half, reach: n.reach * (o.reach ?? 1), dmg: n.dmg, knock: n.knock * (o.knock ?? 1),
    scale: o.scale ?? 1, look: el, p, move,
  });
}

/** A weapon's blow from ARMS.blow* (key: its lead element's name, or 'staff'): cone, reach, damage, knockback. */
export function blowOf(key: string): { half: number; reach: number; dmg: number; knock: number } {
  const num = (t: Record<string, number>, d: number) => t[key] ?? d;
  const base = key === 'staff' ? SHAPES.swingRange : ((STRUCT.reach as Record<string, number>)[key] ?? 1.8);
  return { half: num(ARMS.blowHalf, SHAPES.swingHalfAngle), reach: base * num(ARMS.blowReach, 1), dmg: num(ARMS.blowDmg, 6), knock: num(ARMS.blowKnock, 3) };
}
