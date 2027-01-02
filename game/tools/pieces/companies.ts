/** Who the bench (run.mjs) sends at each layout, and the fights it makes of them. */
import type { Challenge, Foes } from '../../packages/sim/src/challenges';
import { LAYOUTS } from '../../packages/sim/src/challenges/layouts';

/** Who comes. All begin -10 to -15 up the screen, so that a room's far wall is behind them. */
export const COMPANIES: Record<string, { says: string; who: readonly Foes[] }> = {
  goblins: { says: '16 goblins', who: [-7, -5, -3, -1, 1, 3, 5, 7].flatMap((x): Foes[] => [['goblin', x, -11], ['goblin', x, -13]]) },
  skeletons: { says: '10 skeletons, who leap', who: [-8, -4, 0, 4, 8].flatMap((x): Foes[] => [['skeleton', x, -11], ['skeleton', x, -13.5]]) },
  archers: { says: '6 archers, apart', who: [-9, -5.4, -1.8, 1.8, 5.4, 9].map((x, k): Foes => ['archer', x, k % 2 ? -13 : -11]) },
  brutes: { says: '2 brutes, 6 goblins', who: [['brute', -3, -11], ['brute', 3, -11], ...[-7, -5, 5, 7, -1, 1].map((x): Foes => ['goblin', x, -13])] },
  knights: { says: '2 dead knights, 6 skeletons', who: [['dead knight', -3, -11], ['dead knight', 3, -11], ...[-7, -5, 5, 7, -1, 1].map((x): Foes => ['skeleton', x, -13.5])] },
  mixed: { says: '2 shieldbearers and 6 goblins in front, 4 archers behind', who: [['shieldbearer', -2, -10], ['shieldbearer', 2, -10], ...[-7, -4, -1, 1, 4, 7].map((x): Foes => ['goblin', x, -11.5]), ...[-7.5, -2.5, 2.5, 7.5].map((x): Foes => ['archer', x, -14])] },
  grabbers: { says: '2 grabbers, 8 goblins', who: [['grabber', -5, -11], ['grabber', 5, -11], ...[-7, -5, -3, -1, 1, 3, 5, 7].map((x): Foes => ['goblin', x, -13])] },
  menders: { says: '2 brutes, 6 goblins and a shaman who heals them', who: [['brute', -3, -11], ['brute', 3, -11], ...[-7, -5, 5, 7, -1, 1].map((x): Foes => ['goblin', x, -13]), ['shaman', 0, -15, 'life']] },
  fire: { says: '2 shamans with fire, 10 goblins', who: [...[-8, -4, 0, 4, 8].flatMap((x): Foes[] => [['goblin', x, -10.5], ['goblin', x, -12.5]]), ['shaman', -4, -14.5, 'fire'], ['shaman', 4, -14.5, 'fire']] },
  necromancer: { says: 'a necromancer, a dead knight, 6 skeletons', who: [['dead knight', 0, -11], ...[-7, -5, 5, 7, -2, 2].map((x): Foes => ['skeleton', x, -13]), ['necromancer', 0, -15]] },
  cult: { says: '2 cult priests, 6 cultists, a bruiser', who: [['cult bruiser', 0, -10.5], ...[-7, -4, -1.5, 1.5, 4, 7].map((x): Foes => ['cultist', x, -12]), ['cult priest', -4, -14], ['cult priest', 4, -14]] },
};

/** One of each as a made fight, `layout:company`. */
export const fightsOf = (layouts: readonly string[], companies: readonly string[]): Challenge[] => layouts.flatMap((l) => companies.map((c): Challenge => {
  const at = LAYOUTS[l], who = COMPANIES[c].who.map(([kind, x, y, el], k): Foes => (at.other && k % 2 ? [kind, x + at.other[0], y + at.other[1], el] : [kind, x, y, el]));
  return { id: `${l}:${c}`, name: `${at.says}: ${COMPANIES[c].says}`, place: 'verge', start: [0, 4], sudden: true, ...(at.rocks && { rocks: at.rocks }), ...(at.indoors && { indoors: true }), groups: [{ who }], guess: { looks: 3, hard: 3, fun: 3, choice: '-', why: '-' } };
}));
export { LAYOUTS };
