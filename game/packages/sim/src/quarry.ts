/**
 * The opening's quarry, over the opening's rules: the haul road up from the harbor, the floor with its hammer, and the
 * bend above it. So far it is only ground and a checkpoint; the hammer stands still. Places are the map's own markers
 * (tools/opening-paper-map/greybox.py quarry()). why: design/2026-12-24-the-quarry-on-the-haul-road
 */
import { beforeFreePlay } from './flame';
import { isHarbor, putParty, roadGone } from './harbor';
import type { Mode } from './mode';

/** Where the party starts, u from the harbor's crystal: on the haul road's foot, where its ice lay. */
const FOOT = [-22, 4] as const;

/** A world with the quarry among its places, over that world's own rules. */
export function withQuarry(m: Mode): Mode {
  return {
    ...m,
    checkpoints: beforeFreePlay(m.checkpoints ?? [], { id: 'quarry', name: 'The quarry: the haul road up from the harbor', apply: (w) => {
      m.checkpoints?.find((c) => c.id === 'lighthouse')?.apply(w);
      if (!isHarbor(w)) return;
      roadGone(w);
      putParty(w, FOOT);
    } }),
  };
}
