import type { Foe, Foes, Round } from './challenge';

/** `n` of a kind side by side, `gap` u apart, the middle one at x, y; `up`: one behind the other up the screen instead, for who walks in from a side. */
const row = (who: Foe, n: number, x: number, y: number, gap: number, up = false): Foes[] => Array.from({ length: n }, (_, k): Foes => { const o = Math.round((k - (n - 1) / 2) * gap * 10) / 10; return up ? [who, x, y + o] : [who, x + o, y]; });
/** `n` of a kind on a bow round the place's middle, `r` u off up and down the screen and a third farther to the sides, `gap` degrees apart, the middle one at `at` degrees (0: right, 90: down the screen). */
const bow = (who: Foe, n: number, at: number, r: number, gap: number): Foes[] => Array.from({ length: n }, (_, k): Foes => { const a = ((at + (k - (n - 1) / 2) * gap) * Math.PI) / 180; return [who, Math.round(Math.cos(a) * r * 13) / 10, Math.round(Math.sin(a) * r * 10) / 10]; });

/**
 * Fights that one big burst doesn't settle, because more come while the strong ones still stand, or before you are done with the last.
 * why: design/2027-01-02-more-come-while-they-stand
 */
export const MORE_1: Round = {
  made: '2027-01-02', by: 'Claude', fights: [
    {
      id: 'bones-for-knights', name: 'Two knights and their dead', place: 'verge', start: [0, 0], sudden: true, roams: true,
      rule: 'For each dead knight who stands, more bones come every 12 seconds. Beat both knights and nobody else comes.',
      groups: [{ who: [...[30, 150, 270].flatMap((a) => bow('skeleton', 3, a, 12, 10)), ['dead knight', 0, 8.5], ...bow('dead knight', 1, 210, 13, 0), ...bow('archer', 2, 330, 13, 16)] }],
      sends: { while: 'dead knight', every: 12, most: 16, groups: [row('skeleton', 3, 24, 0, 1.6, true), [...row('skeleton', 2, 24, 0, 1.6, true), ['archer', 26, 0]]] },
      aim: { feel: 'Stretched', most: 'grows', beside: 'close' },
      guess: { looks: 4, hard: 4, fun: 4, choice: 'x', why: 'x' },
    },
    {
      id: 'bruisers-and-mender', name: 'The masked procession', place: 'verge', start: [0, 4], sudden: true, roams: true,
      rule: 'For each bruiser who stands, more cultists come every 14 seconds. The priest in the back mends the bruisers. Beat both bruisers and nobody else comes.',
      groups: [{ who: [...row('cult bruiser', 2, 0, -10.5, 6), ...row('cultist', 5, 0, -12.5, 2.4), ['cult priest', 0, -15, 'life']] }],
      sends: { while: 'cult bruiser', every: 14, most: 14, groups: [row('cultist', 2, 24, 0, 1.6, true), [['cultist', 24, 0], ['archer', 26, 0]]] },
      aim: { feel: 'Clever', most: 'helped', beside: 'grows' },
      guess: { looks: 3, hard: 3, fun: 4, choice: 'x', why: 'x' },
    },
    {
      id: 'bolts-and-bows', name: 'Two bolt carriers', place: 'verge', start: [0, 5], sudden: true, roams: true,
      rule: 'For each bolt carrier who stands, more bows and goblins come every 11 seconds. Beat both and nobody else comes.',
      groups: [{ who: [['ballista', -9, -12], ['ballista', 9, -12], ...row('shieldbearer', 2, -9, -9, 2), ...row('shieldbearer', 2, 9, -9, 2), ...row('goblin', 5, 0, -9, 2)] }],
      sends: { while: 'ballista', every: 11, most: 16, groups: [[...row('goblin', 2, 24, 0, 1.6, true), ['archer', 26, 0]], row('archer', 2, 25, 0, 4, true)] },
      aim: { feel: 'Tested', most: 'far', beside: 'grows' },
      guess: { looks: 3, hard: 4, fun: 3, choice: 'x', why: 'x' },
    },
    {
      id: 'four-kinds-of-trouble', name: 'Goblins at the two stones', place: 'verge', start: [0, 5], sudden: true, roams: true,
      rocks: [[-13, -3, -6, -3], [6, -3, 13, -3]],
      groups: [
        { who: [...row('goblin', 9, 0, -11, 1.8), ...row('archer', 2, 0, -13, 6)] },
        { left: 2, at: 11, who: [...row('archer', 3, 25, -2, 4, true), ...row('archer', 2, -25, 2, 4, true)] },
        { left: 2, at: 22, who: [['brute with rider', 25, 0], ...row('goblin', 5, -24, 0, 1.5, true)] },
        { left: 2, at: 36, who: [...row('goblin', 6, 24, 2, 1.5, true), ...row('goblin', 6, -24, -2, 1.5, true), ['brute', -27, 0], ['drummer', 28, 0]] },
      ],
      aim: { feel: 'Stretched', most: 'grows', beside: 'far' },
      guess: { looks: 2, hard: 4, fun: 4, choice: 'x', why: 'x' },
    },
  ],
};
