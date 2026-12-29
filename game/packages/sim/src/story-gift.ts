/**
 * What the people of a land's story give the party once it is over (land-tales.ts Tale.gives): everybody who plays gets the item, now and then a
 * perfect one. The luck is the land's, the same for all of them and the same if it is played again, and better for who has an ordinary one already.
 * Who gets nothing better than they have gets coins in the party's pack for it.
 * why: design/2026-12-29-items-from-stories
 */
import { WEAR } from './config';
import { taleEnded, taleOf } from './folk';
import { momentNow } from './moment';
import { packGive } from './pack';
import { dealt } from './trip-stops';
import { MAX_SEATS, type World } from './world';
import { GOT, OWNS, PRIZE, WEARS, own, wearNo } from './worn';

/** 0 to 1, by the land. */
const luck = (w: World): number => dealt(w.def.id, 'perfect') / 2 ** 32;
/** Is the story over, and its item still to be given? */
export const giftWaits = (w: World): boolean => !!w.items && !w.items.got[GOT.given] && !!taleOf(w)?.gives && taleEnded(w);

/** The item of this land's story, to everybody. `to`: the seat it is handed to, whom the screen shows; without one it comes quietly. */
export function giveStory(w: World, to = -1): void {
  const it = w.items, id = taleOf(w)?.gives;
  if (!it || !id || !giftWaits(w)) return;
  const k = wearNo(id), at = luck(w);
  it.got[GOT.given] = 1; it.got[GOT.count]++; it.got[GOT.item] = k;
  let again = false;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s]) { it.prize[s] = PRIZE.none; continue; }
    const v = it.own[s * WEARS.length + k], had = v & OWNS.lent ? OWNS.none : v, level = at < (had ? WEAR.again : WEAR.chance) ? OWNS.perfect : OWNS.plain;
    it.prize[s] = level <= had ? PRIZE.other : level === OWNS.perfect ? PRIZE.perfect : PRIZE.plain;
    if (level > had) own(w, s, k, level); else again = true;
  }
  if (again) packGive(w, 'coin', WEAR.coins);
  if (to >= 0) momentNow(w, 'gift', to);
}
