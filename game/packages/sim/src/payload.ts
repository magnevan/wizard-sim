/**
 * A Payload is what a hit carries: element counts plus a few flags. Missiles and zones store it in their typed
 * arrays (els, flags, mod, look) and rebuild the view object when they hit; hit() applies one to a body.
 */
import { compile, type Mod, type SpellSpec } from './compile';
import { SHAPES } from './config';
import { queueFromCounts } from './elements';
import { applyHit, leakedTo, type HitOpts } from './hit';
import { MOD_ID, PF, type World } from './world';

export interface Payload {
  counts: Uint8Array;
  /** Slot in `counts` (9 per slot). */
  at: number;
  heal: boolean; scald: boolean; freeze: boolean;
  /** From a conjured weapon: its damage grows with depth, not width (hit.ts weaponRunes). */
  arm?: boolean;
  /** From a spell, or an orb, aura or wall one made: it hits by DAMAGE and its form's number; anything else by GEAR. */
  spell?: boolean;
  /** An enemy's arrow or bolt: matter, whatever it carries, so wards and slabs meet it as a blow (also after its archer has died). */
  shot?: boolean;
  mod: Mod;
  look: number;
  formN: number;
}

const MODS: Mod[] = [null, 'push', 'shatter', 'chain', 'burst'];

export const modId = (m: Mod): number => (m ? MOD_ID[m] : 0);

export const flagsOf = (p: Payload): number => (p.heal ? PF.heal : 0) | (p.scald ? PF.scald : 0) | (p.freeze ? PF.freeze : 0) | (p.arm ? PF.arm : 0) | (p.spell ? PF.spell : 0) | (p.shot ? PF.shot : 0);

export function payloadOf(spec: SpellSpec): Payload {
  return { counts: spec.counts, at: 0, heal: spec.heal, scald: spec.scald, freeze: spec.freeze, mod: spec.mod, look: spec.look, formN: spec.formN };
}

/** What a cast spell carries (Payload.spell). */
export const spellPayload = (spec: SpellSpec): Payload => ({ ...payloadOf(spec), spell: true });

/** A conjured weapon's payload, from its runes: every hit the weapon makes carries it. */
export function weaponPayload(els: Uint8Array, seat: number): Payload {
  return { ...payloadOf(compile(queueFromCounts(els, seat), 'conjure')), arm: true };
}

export function stored(els: Uint8Array, at: number, flags: number, mod: number, look: number): Payload {
  return { counts: els, at, heal: !!(flags & PF.heal), scald: !!(flags & PF.scald), freeze: !!(flags & PF.freeze), arm: !!(flags & PF.arm), spell: !!(flags & PF.spell), shot: !!(flags & PF.shot), mod: MODS[mod], look, formN: 1 };
}

export function hitOpts(p: Payload, source: number, scale: number, dirX = 0, dirY = 0, statusScale = 1, frontal = false): HitOpts {
  return { scale, heal: p.heal, scald: p.scald, freeze: p.freeze, arm: p.arm, spell: p.spell, shot: p.shot, source, dirX, dirY, push: p.mod === 'push' ? SHAPES.push : 0, statusScale, frontal };
}

export function hitEvent(w: World, i: number, dealt: number, look: number, src = -1): void {
  if (!dealt) return;
  w.events.push({ tick: w.clock[0], kind: dealt > 0 ? 'hit' : 'heal', who: i, src, x: w.bodies.x[i], y: w.bodies.y[i], amount: Math.abs(dealt), look, ...(leakedTo(i) ? { blunted: 1 as const } : {}) });
}

export function hit(w: World, i: number, p: Payload, o: HitOpts, event = true): number {
  const dealt = applyHit(w, i, p.counts, p.at, o);
  if (event) hitEvent(w, i, dealt, p.look, o.source);
  return dealt;
}
