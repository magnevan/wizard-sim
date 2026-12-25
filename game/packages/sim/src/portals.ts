/**
 * The test room for magic that enemies hold (enemy-magic.ts, ?room=portals): a shaman behind his glass, then one hauling a
 * portal open, two holding a wide one, and one caster of each element (casters.ts) with goblins about him. The next comes when nobody is left standing, and after the last it starts over. No
 * encounter runs (enc.state[0] stays 0), so a wizard who falls gets straight up.
 */
import { ARCH, drillBody } from './archetypes';
import { giveElement } from './casters';
import { T } from './config';
import { EL } from './elements';
import { clearRift, holdRift, holderSpot, layRift, withEnemyMagic } from './enemy-magic';
import type { Mode } from './mode';
import { spawnEnemy } from './spawn';
import { KIND, MAX_SEATS, type World } from './world';

export const RITES = {
  /** Where the glass stage's shaman stands, and where the portals open: the middle of the north end, towards the party. */
  shaman: [0, -7], at: [0, -13], face: 0.25,
  /** Half the width of the small portal and the wide one, u, and the most goblins out of each at once (one wizard). */
  small: 1.6, wide: 3.2, few: 3, many: 5,
  /** s from the last goblin down to the next stage. */
  rest: 3,
} as const;
/** The stages, in enc.state[1]. */
export const RITE = { glass: 1, portal: 2, wide: 3, fire: 4, cold: 5, life: 6, shield: 7 } as const;
const ELEMENT: Record<number, number> = { [RITE.fire]: EL.fire, [RITE.cold]: EL.cold, [RITE.life]: EL.life, [RITE.shield]: EL.shield };

/** Is any enemy still in the fight? */
const foesUp = (w: World): boolean => {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && !drillBody(b.arch[i])) return true;
  return false;
};

function clearFoes(w: World): void {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.kind[i] = KIND.none;
}

/** Sets out stage `s`, over whatever stood there. */
export function startRite(w: World, s: number): void {
  const [x, y] = RITES.at, goblin = (dx: number, dy: number, arch: number = ARCH.swarmer) => spawnEnemy(w, arch, dx, dy, { face: RITES.face });
  clearFoes(w); clearRift(w, 0);
  w.enc.state[1] = s; w.enc.state[2] = 0;
  if (s === RITE.glass) {
    goblin(RITES.shaman[0], RITES.shaman[1], ARCH.shaman);
    goblin(-3, -8); goblin(3, -8);
    return;
  }
  if (ELEMENT[s]) {
    const i = goblin(RITES.shaman[0], RITES.shaman[1], ARCH.shaman);
    if (i >= 0) giveElement(w, i, ELEMENT[s]);
    for (const x of [-4, -2, 2, 4]) goblin(x, -6);
    if (s === RITE.life) goblin(0, -4, ARCH.brute);
    return;
  }
  const wide = s === RITE.wide;
  layRift(w, 0, x, y, RITES.face, wide ? RITES.wide : RITES.small, wide ? RITES.many : RITES.few);
  for (const side of wide ? [0, 1] as const : [1] as const) {
    const [hx, hy] = holderSpot(w, 0, side), i = goblin(hx + (side ? 2 : -2), hy + 1, ARCH.shaman);
    if (i >= 0) holdRift(w, 0, side, i);
  }
}

function tickRites(w: World): void {
  const st = w.enc.state;
  if (foesUp(w)) { st[2] = 0; return; }
  if (++st[2] >= T(RITES.rest)) startRite(w, (st[1] % RITE.shield) + 1);
}

export const PORTALS_MODE: Mode = withEnemyMagic({
  id: 'portals',
  shaping: true,
  navRoom: true,
  setup: (w) => startRite(w, RITE.glass),
  director: tickRites,
  checkpoints: [
    { id: 'glass', name: 'A shaman behind his glass', apply: () => {} },
    { id: 'portal', name: 'A portal, held by one', apply: (w) => startRite(w, RITE.portal) },
    { id: 'wide', name: 'A wide portal, held by two', apply: (w) => startRite(w, RITE.wide) },
    { id: 'fire', name: 'A caster of Fire', apply: (w) => startRite(w, RITE.fire) },
    { id: 'cold', name: 'A caster of Cold', apply: (w) => startRite(w, RITE.cold) },
    { id: 'life', name: 'A caster of Life', apply: (w) => startRite(w, RITE.life) },
    { id: 'shield', name: 'A caster of Shield', apply: (w) => startRite(w, RITE.shield) },
  ],
});
