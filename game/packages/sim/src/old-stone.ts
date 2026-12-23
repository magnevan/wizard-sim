/**
 * An old ward stone, flat in the ground, Shield and Fire cut in it: while it is lit, whoever stands on it without a ward
 * wears a Fire ward of one rune, free, and loses it on stepping off. A ward somebody cast is never touched. The stone's
 * is told from every other by its keeper, a seat nobody has (BY), so it needs no state of its own.
 */
import { STRUCT } from './config';
import { EL, N_EL } from './elements';
import { KIND, MAX_SEATS, WARD, type World } from './world';

/** u across and deep. */
export const OLD_STONE = { w: 4, d: 3.2 } as const;

/** Who keeps up a ward of the stone's: no seat, and not -1 either, which is any other ward nobody keeps up. */
const BY = -2;

export const onOldStone = (x: number, y: number, at: readonly [number, number]): boolean => Math.abs(x - at[0]) < OLD_STONE.w / 2 && Math.abs(y - at[1]) < OLD_STONE.d / 2;

export function tickOldStone(w: World, at: readonly [number, number], lit: boolean): void {
  const s = w.seats, b = w.bodies;
  for (let i = 0; i < MAX_SEATS; i++) {
    const on = lit && s.active[i] !== 0 && b.kind[i] === KIND.wizard && !b.downed[i] && onOldStone(b.x[i], b.y[i], at);
    if (on && s.ward[i] === WARD.none) {
      s.ward[i] = WARD.ward; s.wardBy[i] = BY;
      s.wardEls.fill(0, i * N_EL, (i + 1) * N_EL);
      s.wardEls[i * N_EL + EL.fire - 1] = 1;
    }
    // (a ward nobody keeps up wears out by its hits: this one is made whole again every tick)
    if (on && s.wardBy[i] === BY) s.wardHp[i] = s.wardMax[i] = STRUCT.wardHp;
    else if (!on && s.ward[i] === WARD.ward && s.wardBy[i] === BY) s.ward[i] = WARD.none;
  }
}
