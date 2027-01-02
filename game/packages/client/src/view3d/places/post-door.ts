import { KIND, MAX_SEATS, type World } from '@wizard-sim/sim';

/** u before a door's middle and behind it that a wizard has it open (less behind than one stands who leans on it from the inside). */
const OPENS = 1, SHUTS = 0.62;
/** Does a wizard have the guard post's door `d` open, on their way through? `at`: where a body is drawn. */
export function opened(w: World, d: number, at: (i: number) => readonly [number, number]): boolean {
  const [x1, y1, x2, y2] = w.post!.at.slice(d * 6, d * 6 + 4), mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (w.bodies.kind[s] !== KIND.wizard || !w.seats.active[s]) continue;
    const [x, y] = at(s);
    if (x > mx - OPENS && x < mx + SHUTS && Math.abs(y - my) < (y2 - y1) / 2) return true;
  }
  return false;
}
