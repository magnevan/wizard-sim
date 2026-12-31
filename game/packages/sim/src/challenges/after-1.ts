import { BOWS, CROWD, GANG } from './grounds-1';
import type { Foes, Round } from './challenge';

/** The runes of the big openers, and so little Concentration that a Blink is about 5 s away (40, at 5 a second in a fight). */
const SPENT = { conc: 10, runes: ['fire', 'arcane', 'lightning'] } as const;
/** The gang again, walking in from one side of the screen. */
const from = (side: 1 | -1): readonly Foes[] => [['brute', 24, 0], ['goblin', 23, -4], ['goblin', 23.5, -2], ['goblin', 23.5, 2], ['goblin', 23, 4], ['archer', 26, -5], ['archer', 26, 5]].map(([who, x, y]) => [who, (x as number) * side, y] as Foes);

/**
 * Enemies of the first round on two grounds, on the same open turf, met with half your power gone or in groups that overlap: each is
 * held against its twin there (gang-open, bows-open, crowd-open), which came all at once to a wizard with everything.
 * why: design/2026-12-31-fights-met-half-spent-and-in-waves
 */
export const AFTER_1: Round = {
  made: '2026-12-31', by: 'Claude',
  fights: [
    {
      id: 'gang-spent', name: 'A gang, when you are spent', place: 'verge', start: [0, 4], sudden: true, spent: SPENT,
      groups: [{ who: GANG }],
      aim: { feel: 'Tested', most: 'close', beside: 'far' },
      guess: { looks: 3, hard: 3, fun: 3, choice: 'Back away until your best runes return, or make do with the four you have.', why: 'Rated 2 for hard with everything ready, when a ward, a big burst and a Blink settled it. None but the ward is there in the first seconds. The scripted wizard lost three times as much.' },
    },
    {
      id: 'gang-more', name: 'Another gang on the turf', place: 'verge', start: [0, 4], sudden: true,
      groups: [{ who: GANG }, { left: 3, who: from(1) }, { left: 3, who: from(-1) }],
      aim: { feel: 'Stretched', most: 'grows', beside: 'close' },
      guess: { looks: 2, hard: 4, fun: 4, choice: 'Finish the last ones, or leave them and turn to whoever has just come.', why: 'Each gang alone was easy. The next comes while three of the last still stand, so the opener of the first is not ready for the second. The scripted wizard lost five times as much health as to one gang, and fell in two tries of five.' },
    },
    {
      id: 'bows-spent', name: 'Six bows, when you are spent', place: 'verge', start: [0, 4], sudden: true, spent: SPENT,
      groups: [{ who: BOWS }],
      aim: { feel: 'Tested', most: 'far' },
      guess: { looks: 3, hard: 3, fun: 2, choice: 'Spend what Concentration you have on a ward, or save it for a Blink to one end of their line.', why: 'Rated 2 for hard with everything ready, and the Blinks let the player pick off one end. For the first five seconds there is only enough for a ward.' },
    },
    {
      id: 'crowd-more', name: 'Goblins coming over the turf', place: 'verge', start: [0, 4], sudden: true,
      groups: [{ who: CROWD }, { left: 5, who: [['archer', 24, -6], ['archer', 25, 0], ['archer', 24, 6], ['goblin', 23, -3], ['goblin', 23, 3]] }, { left: 5, who: [['archer', -24, -6], ['archer', -25, 0], ['archer', -24, 6], ['brute', -23, 3], ['goblin', -23, -3]] }],
      aim: { feel: 'Stretched', most: 'grows', beside: 'far' },
      guess: { looks: 2, hard: 2, fun: 3, choice: 'Throw everything at the crowd, or keep a Blink and some runes in case that was not all.', why: 'The crowd alone was rated 1 for hard: one burst took seven of them. Here that burst brings the bows, from both sides in turn. The scripted wizard lost hardly more than to the crowd alone.' },
    },
  ],
};
