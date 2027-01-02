import type { Box, Round } from './challenge';

/** The four sides of a pier. */
const pier = (x1: number, y1: number, x2: number, y2: number): Box[] => [[x1, y1, x2, y1], [x2, y1, x2, y2], [x1, y2, x2, y2], [x1, y1, x1, y2]];
/** A square column about x, y: its sides are so short that a Blink goes past it. */
const column = (x: number, y: number): Box[] => pier(x - 0.75, y - 0.75, x + 0.75, y + 0.75);

/** The flooded cistern from the painting the user liked: walkways over water, a short way through the middle and a long one by the walls. why: design/2027-01-02-a-flooded-cistern */
export const CISTERN_1: Round = {
  made: '2027-01-02', by: 'Claude',
  fights: [
    {
      id: 'flooded-cistern', name: 'The flooded cistern', place: 'verge', start: [-9, 7.25], look: 'cistern', indoors: true, sees: 7.5,
      rocks: [
        [-15, -9, 15, -9], [15, -9, 15, 9], [-15, 9, 15, 9], [-15, -9, -15, 6], [-15, 8.5, -15, 9], // the hall, with the gate's doorway
        [-19, 6, -15, 6], [-19, 8.5, -15, 8.5], [-19, 6, -19, 8.5], // the stairs behind it
        // (wide piers before the places of those who call: nothing reaches either of them from where the other stands, or from where you come in)
        ...pier(-2, -6, 1, -5), ...pier(2.25, -6, 5.25, -5), ...pier(-13, 4, -10, 5), ...column(-11.5, -5.5), ...column(1.5, 3.5), ...column(10.75, 3.5),
        ...pier(-14.85, -8.45, -13.25, -5.35), // a boat, out of the way
      ],
      water: {
        in: [-15, -9, 15, 9],
        dry: [[-15, 5, -5, 9], [-8.5, 0.5, -5.5, 5], [-9.5, -3, -1, 1], [-1, -3, 4.5, 0], [4.5, -3.5, 9.5, 1], [5.5, -6, 8.5, -3.5], [-2, -9, 15, -6], [-5, 6.5, 15, 9], [12.5, -6, 15, 9]],
        rises: [[-12, 3], [-11, -1], [-7, -6], [-3, -5], [2, -4.2], [-2, 3], [3.5, 4.5], [7, 3.5], [10.75, 0.5], [10.75, -4.5], [9.5, 5]],
        posts: [[-0.75, -7.5], [-13.5, 7.25]], gate: [-15, 6, -15, 8.5],
      },
      rule: 'A necromancer across the water calls the dead out of it, 2 every 9 seconds, for as long as he stands. Go and get him: over the walkways, through the water, which is slow and soaks you, or over ice that you lay with Cold. He isn\'t alone: when he falls, the gate behind you opens.',
      groups: [
        { who: [['necromancer', -0.75, -7.5, 'cold'], ['dead knight', 1.5, -1.5], ['skeleton', 6, -1], ['skeleton', 8, -2], ['skeleton', 7, -7.25], ['skeleton', 9.5, -7.5]] },
        { next: true, who: [['necromancer', -18, 7.25, 'cold'], ['skeleton', -15.8, 7.25], ['skeleton', -16.6, 7.25], ['skeleton', -17.4, 7.25]] },
      ],
      sends: { while: 'necromancer', every: 9, most: 10, groups: [[['skeleton', 0, 0], ['skeleton', 0, 0]]] },
      aim: { feel: 'Stretched', most: 'room', beside: 'escape' },
      guess: { looks: 3, hard: 3, fun: 4, choice: 'Which way across: the short one through the knight, the long one by the wall, or one of your own over ice.', why: 'The dead come up round you wherever you stand, and the walkways leave few ways off, so the fight is won by crossing and not by clearing. The script at the player\'s level won 19 of 32 for 1.2 health bars; the player has found such fights easier than it does. Cold, which makes a way of your own, is the part it never plans for.' },
    },
  ],
};
