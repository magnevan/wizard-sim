import type { Foe, Foes, Round } from './challenge';

/** `n` of a kind side by side, `gap` u apart, the middle one at x, y; `up`: one behind the other up the screen instead, for who walks in from a side. */
const row = (who: Foe, n: number, x: number, y: number, gap: number, up = false): Foes[] => Array.from({ length: n }, (_, k): Foes => { const o = Math.round((k - (n - 1) / 2) * gap * 10) / 10; return up ? [who, x, y + o] : [who, x + o, y]; });
/** `n` of a kind on a bow round the place's middle, `r` u off up and down the screen and a third farther to the sides, `gap` degrees apart, the middle one at `at` degrees (0: right, 90: down the screen). */
const bow = (who: Foe, n: number, at: number, r: number, gap: number): Foes[] => Array.from({ length: n }, (_, k): Foes => { const a = ((at + (k - (n - 1) / 2) * gap) * Math.PI) / 180; return [who, Math.round(Math.cos(a) * r * 13) / 10 + 0, Math.round(Math.sin(a) * r * 10) / 10 + 0]; });

/**
 * Fights that one big burst doesn't settle, because more come while the strong ones still stand, or before you are done with the last.
 * why: design/2027-01-02-more-come-while-they-stand
 */
export const MORE_1: Round = {
  made: '2027-01-02', by: 'Claude', fights: [
    {
      id: 'bones-for-knights', name: 'Two knights and their dead', place: 'verge', start: [0, 0], sudden: true, roams: true,
      rule: 'For each dead knight who stands, more bones come every 13 seconds. Beat both knights and nobody else comes.',
      groups: [{ who: [...[30, 150, 270].flatMap((a) => bow('skeleton', 3, a, 12, 10)), ['dead knight', 0, 8.5], ...bow('dead knight', 1, 210, 13, 0), ...bow('archer', 1, 330, 13, 0)] }],
      sends: { while: 'dead knight', every: 13, most: 12, groups: [row('skeleton', 2, 24, 0, 1.6, true), row('skeleton', 3, 24, 0, 1.6, true)] },
      aim: { feel: 'Stretched', most: 'react', beside: 'grows' },
      guess: { looks: 4, hard: 4, fun: 4, choice: 'Put all you have into a knight while his dead come at you, or keep clearing them and wait for a better moment.', why: "Bones all round with an end you have to go and get: clearing the small ones buys 13 seconds at most. The wizard at the player's level won 10 of 24 and lost 1.5 health bars, the strongest one 4 of 4. The player bursts small ones faster than the script, and expected the knights to be the hard part." },
    },
    {
      id: 'bruisers-and-mender', name: 'The masked procession', place: 'verge', start: [0, 4], sudden: true, roams: true,
      rule: 'For each bruiser who stands, more cultists come every 14 seconds. One priest mends the bruisers, the other burns the ground ahead of you. Beat both bruisers and nobody else comes.',
      groups: [{ who: [...row('cult bruiser', 2, 0, -10.5, 6), ...row('cultist', 4, 0, -12.5, 2.4), ['cult priest', -2.5, -15, 'life'], ['cult priest', 4, -15, 'fire']] }],
      sends: { while: 'cult bruiser', every: 14, most: 14, groups: [row('cultist', 2, 24, 0, 1.6, true)] },
      aim: { feel: 'Clever', most: 'close', beside: 'react' },
      guess: { looks: 3, hard: 3, fun: 4, choice: 'The healer first, one bruiser faster than he is mended, or the one who burns the ground you run on.', why: "The wizard at the player's level won 22 of 24 and lost a health bar. Fewer come than with the knights, and they are easier to keep off." },
    },
    {
      id: 'four-kinds-of-trouble', name: 'Between two stones', place: 'verge', start: [0, 5], sudden: true, roams: true,
      rocks: [[-13, -3, -6, -3], [6, -3, 13, -3]],
      groups: [
        { who: [...row('goblin', 6, 0, -10.5, 2), ...row('archer', 3, 0, -13, 5)] },
        { left: 2, at: 11, who: [['beekeeper', 25, -3], ['fire pots', 25, 3], ...row('goblin', 3, -24, 0, 1.5, true)] },
        { left: 2, at: 23, who: [...row('grabber', 2, 25, 0, 4, true), ...row('skeleton', 4, -24, 0, 1.6, true)] },
        { left: 2, at: 34, who: [...row('goblin', 8, 24, 2, 1.5, true), ...row('goblin', 8, -24, -2, 1.5, true)] },
      ],
      aim: { feel: 'Stretched', most: 'grows', beside: 'escape' },
      guess: { looks: 2, hard: 3, fun: 4, choice: 'Spend your best on who is here, or keep a big one back for whoever comes next.', why: 'The player called four waves more interesting than the rest, and less so for being all the same. Here each asks something else, and the last is a crowd from both sides. The wizard at their level won 18 of 24 and lost a health bar; most of the fight is over within 25 s of the last ones coming.' },
    },
  ],
};
