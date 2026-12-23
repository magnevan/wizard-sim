/**
 * An old ward stone, flat in the ground, Shield and Fire cut in it: while it is lit, whoever stands on it wears
 * a Fire ward of one rune, free, and loses it on stepping off. It goes beside the wards they already wear, as a friend's
 * would (wards.ts). It is told from every other by its keeper, a seat nobody has (BY), so it needs no state of its own.
 */
import { STRUCT } from './config';
import { EL, N_EL } from './elements';
import { KIND, MAX_SEATS, WARD, WARD_SLOTS, type World } from './world';
import { endWard, wardsOn } from './wards';

/** u across and deep. */
export const OLD_STONE = { w: 4, d: 3.2 } as const;

/** Who keeps up a ward of the stone's: no seat, and not -1 either, which is any other ward nobody keeps up. */
const BY = -2;

export const onOldStone = (x: number, y: number, at: readonly [number, number]): boolean => Math.abs(x - at[0]) < OLD_STONE.w / 2 && Math.abs(y - at[1]) < OLD_STONE.d / 2;

export function tickOldStone(w: World, at: readonly [number, number], lit: boolean): void {
  const s = w.seats, b = w.bodies;
  for (let i = 0; i < MAX_SEATS; i++) {
    const on = lit && s.active[i] !== 0 && b.kind[i] === KIND.wizard && !b.downed[i] && onOldStone(b.x[i], b.y[i], at);
    const worn = wardsOn(w, i), k = worn.find((j) => s.wardBy[j] === BY) ?? (on && worn.length < WARD_SLOTS ? i + worn.length * MAX_SEATS : -1);
    if (k < 0) continue;
    if (!on) { endWard(w, k); continue; }
    s.ward[k] = WARD.ward; s.wardBy[k] = BY;
    s.wardEls.fill(0, k * N_EL, (k + 1) * N_EL);
    s.wardEls[k * N_EL + EL.fire - 1] = 1;
    s.wardHp[k] = s.wardMax[k] = STRUCT.wardHp;   // (a ward nobody keeps up wears out by its hits: whole again every tick)
  }
}
