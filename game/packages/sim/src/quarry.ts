/**
 * The opening's quarry, over the opening's rules: the haul road up from the harbor, the floor with its hammer, and the
 * bend above it. So far it is only ground and a checkpoint; the hammer stands still. Places are the map's own markers
 * (tools/opening-paper-map/greybox.py quarry()). why: design/2026-12-24-the-quarry-on-the-haul-road
 */
import { T } from './config';
import { EL } from './elements';
import { beforeFreePlay } from './flame';
import { isHarbor, putParty, roadGone } from './harbor';
import { LAMP_PHASE, LS } from './lighthouse';
import type { Mode } from './mode';
import { ROUTE, grantRoute } from './route';

/** Where the party starts, u from the harbor's crystal: on the haul road's foot, just before where its ice lay. */
const FOOT = [-22, 4] as const;

/** A world with the quarry among its places, over that world's own rules. */
export function withQuarry(m: Mode): Mode {
  return {
    ...m,
    checkpoints: beforeFreePlay(m.checkpoints ?? [], { id: 'quarry', name: 'The quarry: the haul road up from the harbor', apply: (w) => {
      m.checkpoints?.find((c) => c.id === 'lighthouse')?.apply(w);
      if (!isHarbor(w)) return;
      const lamp = w.lamp!.state;
      lamp[LS.phase] = LAMP_PHASE.mended; lamp[LS.t] = T(60); lamp[LS.cast] = 1; // (long since: the sea has eased)
      grantRoute(w, EL.lightning, ROUTE.lightning);
      roadGone(w);
      putParty(w, FOOT);
    } }),
  };
}
