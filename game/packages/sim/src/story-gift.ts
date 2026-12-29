/**
 * What the people of a land's story give the party once it is over (land-tales.ts Tale.gives): everybody who plays gets the item, now and then a
 * perfect one. The luck is the land's, the same for all of them and the same if it is played again, and better for who has an ordinary one already.
 * Who gets nothing better than they have gets something to use once (pocket.ts): the land's own kind, or the other for who still carries that. For who
 * carries both, the party's pack gets coins.
 * why: design/2026-12-29-items-from-stories, design/2026-12-29-things-to-use-once
 */
import { WEAR } from './config';
import { taleEnded, taleOf } from './folk';
import { momentNow } from './moment';
import { packGive } from './pack';
import { dealt } from './trip-stops';
import { MAX_SEATS, type World } from './world';
import { GOT, OWNS, POCKET, PRIZE, own, trulyHas, wearNo } from './worn';

/** 0 to 1, by the land. */
const luck = (w: World): number => dealt(w.def.id, 'perfect') / 4294967296;
/** Is the story over, and its item still to be given? */
export const giftWaits = (w: World): boolean => !!w.items && !w.items.got[GOT.given] && !!taleOf(w)?.gives && taleEnded(w);

/** The item of this land's story, to everybody. `to`: the seat it is handed to, whom the screen shows; without one it comes quietly. */
export function giveStory(w: World, to = -1): void {
  const it = w.items, id = taleOf(w)?.gives;
  if (!it || !id || !giftWaits(w)) return;
  const k = wearNo(id), at = luck(w);
  it.got[GOT.given] = 1; it.got[GOT.count]++; it.got[GOT.item] = k;
  let coins = false;
  const first = dealt(w.def.id, 'once') % 2 ? POCKET.salts : POCKET.flask, both = POCKET.salts | POCKET.flask;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s]) { it.prize[s] = PRIZE.none; continue; }
    const had = trulyHas(w, s, k), level = at < (had ? WEAR.again : WEAR.chance) ? OWNS.perfect : OWNS.plain;
    if (level > had) { it.prize[s] = level === OWNS.perfect ? PRIZE.perfect : PRIZE.plain; own(w, s, k, level); }
    else if ((it.once[s] & both) !== both) { const k = it.once[s] & first ? both - first : first; it.prize[s] = k === POCKET.salts ? PRIZE.salts : PRIZE.flask; it.once[s] |= k; }
    else { it.prize[s] = PRIZE.other; coins = true; }
  }
  if (coins) packGive(w, 'coin', WEAR.coins);
  if (to >= 0) momentNow(w, 'gift', to);
}
