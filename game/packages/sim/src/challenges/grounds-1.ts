import type { Foes, Round } from './challenge';

export const GANG: readonly Foes[] = [['brute', 0, -12], ['goblin', -5, -11], ['goblin', -2.5, -10.5], ['goblin', 2.5, -10.5], ['goblin', 5, -11], ['archer', -6, -14], ['archer', 6, -14]];
export const BOWS: readonly Foes[] = [['archer', -15, -6], ['archer', -10, -10.5], ['archer', -3.5, -13], ['archer', 3.5, -13], ['archer', 10, -10.5], ['archer', 15, -6], ['goblin', -6, -10], ['goblin', 0, -10.5], ['goblin', 6, -10]];
export const CROWD: readonly Foes[] = [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].flatMap((x): Foes[] => [['goblin', x, -11.5], ['goblin', x + 0.8, -13.5]]).concat([['shieldbearer', -3, -10], ['shieldbearer', 3, -10], ['brute', 0, -14.8]]);

/**
 * The same enemies on two grounds, three times over, on one stretch of turf: what the ground adds can be read from the two ratings of a
 * pair, set side by side. All of them come at once, so that a long opening doesn't hide the difference.
 * why: design/2026-12-31-the-same-enemies-on-two-grounds
 */
export const GROUNDS_1: Round = {
  made: '2026-12-31', by: 'Claude',
  fights: [
    {
      id: 'gang-open', name: 'A gang on the turf', place: 'verge', start: [0, 4], sudden: true,
      groups: [{ who: GANG }],
      aim: { feel: 'Tested', most: 'close', beside: 'far' },
      guess: { looks: 3, hard: 2, fun: 3, choice: 'Fall back and take them as they string out, or stand and meet them with one big spell.', why: 'There is grass on every side, so whoever walks backwards is out of the brute\'s reach. Only the two bows can follow.' },
    },
    {
      id: 'gang-corner', name: 'Thorns at your back', place: 'verge', start: [0, 4], sudden: true,
      thorns: [[-5.5, -2, -5.5, 7.5], [5.5, -2, 5.5, 7.5], [-5.5, 7.5, 5.5, 7.5]],
      groups: [{ who: GANG }],
      aim: { feel: 'Tested', most: 'escape', beside: 'close' },
      guess: { looks: 4, hard: 4, fun: 4, choice: 'Get out before they shut the mouth, burn a way through the back, or hold the mouth and make them come through it.', why: 'The brute can\'t be walked away from here, and a Blink stops at the thorns. The same mouth also puts them all in one place for a spell.' },
    },
    {
      id: 'bows-open', name: 'Six bows on the turf', place: 'verge', start: [0, 4], sudden: true,
      groups: [{ who: BOWS }],
      aim: { feel: 'Tested', most: 'far' },
      guess: { looks: 3, hard: 4, fun: 3, choice: 'Run at one end of the line and roll it up, or put something up between you and them.', why: 'Spread bows did nearly all the harm in the hardest fight rated so far, and here is nothing to stand behind but what you raise.' },
    },
    {
      id: 'bows-stones', name: 'Six bows among stones', place: 'verge', start: [0, 4], sudden: true,
      rocks: [[-2.5, 0.8, 2.5, 0.8], [-10, 2.5, -7, -1.5], [7, -1.5, 10, 2.5], [-7, -5.5, -2.5, -6.5], [2.5, -6.5, 7, -5.5], [-13.5, -4, -11, -8], [11, -8, 13.5, -4]],
      groups: [{ who: BOWS }],
      aim: { feel: 'Clever', most: 'cover', beside: 'far' },
      guess: { looks: 3, hard: 3, fun: 4, choice: 'Which stone to go to next: each hides you from some of them and shows you to others, and they hide behind the same ones.', why: 'The stones take away half the arrows for whoever uses them, and let the player come close to one bow at a time.' },
    },
    {
      id: 'crowd-open', name: 'A crowd on the turf', place: 'verge', start: [0, 4], sudden: true,
      groups: [{ who: CROWD }],
      aim: { feel: 'Stretched', most: 'close', beside: 'room' },
      guess: { looks: 4, hard: 3, fun: 3, choice: 'Keep moving so that they stay on one side, or shut yourself in a ring and burn what stands round it.', why: 'Goblins alone are easy, but a dozen of them come round both sides while the brute walks in.' },
    },
    {
      id: 'crowd-gap', name: 'A gap in the rocks', place: 'verge', start: [0, 4], sudden: true,
      rocks: [[-19, -8.5, -13, -7], [-13, -7, -7, -5.3], [-7, -5.3, -2, -3.5], [2, -3.5, 7, -5.3], [7, -5.3, 13, -7], [13, -7, 19, -8.5]],
      groups: [{ who: CROWD }],
      aim: { feel: 'Powerful', most: 'close' },
      guess: { looks: 3, hard: 2, fun: 4, choice: 'When to let go of the big spell: the first through the gap are the small ones, and the brute comes last.', why: 'They have to come through a gap 4 u wide, one after another, right where the player is looking. That is what a big spell is for.' },
    },
  ],
};
