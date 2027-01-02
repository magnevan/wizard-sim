import type { Round } from './challenge';

/**
 * A mine that comes down behind you while the goblins who dug it run for the same way out (mine.ts): a stope, a first wall to break under attack, a breath, a fork whose long way has a light and a brute, and the last wall with
 * daylight behind it. why: design/2027-01-02-the-wall-the-crowd-and-the-roof
 */
export const MINE_1: Round = {
  made: '2027-01-02', by: 'Claude',
  fights: [
    {
      id: 'out-of-the-mine', name: 'Out of the mine', place: 'deep', start: [-46, 0], dark: true, sudden: true, twist: 'kegs', look: 'mine',
      rule: 'The mine is coming down. Get out at the right end, and break through the rock that is in your way.',
      rooms: [
        { from: [-56, -6], to: [-42, 6], floor: 'earth' }, { from: [-43, -3], to: [-23, 3], floor: 'earth' }, { from: [-24, -7], to: [-10, 6.5], floor: 'earth' }, { from: [-11, -3], to: [11, 3], floor: 'earth' },
        { from: [6, -13], to: [11, 3], floor: 'earth' }, { from: [6, -13], to: [30, -8], floor: 'earth' }, { from: [25, -13], to: [30, 3], floor: 'earth' }, { from: [10, -3], to: [32, 3], floor: 'earth' },
        { from: [31, -8], to: [49, 7], floor: 'earth' }, { from: [48, -3.5], to: [68, 3.5], floor: 'earth' },
      ],
      things: [{ id: 'light', near: 1.8, label: 'Spells strike twice as hard', at: [[20, -11]], moves: 'floats', parts: [{ shape: 'gem', size: [0.6, 0.9, 0.6], color: '#ffb02e', glows: true }] }, { id: 'heart', near: 1.8, label: 'Health', at: [[1, 0]], moves: 'floats', parts: [{ shape: 'gem', size: [0.5, 0.7, 0.5], color: '#7be08a', glows: true }] }],
      acts: [{ when: { take: 'heart' }, times: 1, does: [{ do: 'heal', to: 'wizards', health: 75 }] }, { when: { take: 'light' }, times: 1, does: [{ do: 'boon', to: 'wizards', kind: 'harm', by: 2, secs: 30 }, { do: 'say', text: 'Your spells strike twice as hard for a while.' }] }],
      mine: {
        from: -56, begins: 5, to: -53,
        roof: [[-24, 1.7, 17], [-7, 1.15, 20], [31, 2.3, 34], [52, 2.5, 28], [68, 2.5, 60]],
        blocks: [{ at: [-10, -3, -7, 3], holds: 140 }, { at: [49, -3.5, 53, 3.5], holds: 200 }],
        burrows: [
          [-50, -5.3, 0, -1], [-47, 4.4, 0, 0], [-34, -2.3, 0, -1], [-20, -6.3, 0, -1], [-12.5, -6.3, 0, -1], [-17, 5, 0, 0],
          [18, -2.3, 0, -1], [35, -7.3, 0, -1], [44, -7.3, 0, -1], [48.3, -5.7, 1, 0], [48.3, 5.3, 1, 0], [38, 5.4, 0, 0],
        ],
        stands: [
          { past: -99, every: 5, most: 14, from: [0, 1, 2], waves: [['goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin']] },
          { past: -27, first: 1.5, every: 5.5, most: 16, from: [3, 4, 5], waves: [['goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin'], ['powder goblin', 'goblin', 'goblin', 'goblin', 'goblin'], ['goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin']] },
          { past: -6, every: 60, most: 0, from: [6], waves: [[]] },
          { past: 9, first: 2, every: 6, most: 12, from: [6], waves: [['goblin', 'goblin', 'goblin', 'goblin']] },
          { past: 32, first: 2, every: 5, most: 20, from: [9, 8, 10, 11, 7], waves: [['goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin'], ['powder goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin'], ['goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin'], ['brute', 'goblin', 'goblin', 'goblin', 'goblin'], ['powder goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin']] },
        ],
        out: 61,
      },
      groups: [
        { who: [['goblin', -35, -1], ['goblin', -34, 1], ['goblin', -32, 0]] },
        { past: -10, who: [['goblin', 22, -9.5], ['goblin', 23, -11.5], ['goblin', 24, -10.3]] },
      ],
      aim: { feel: 'Stretched', most: 'room', beside: 'react' },
      guess: { looks: 4, hard: 4, fun: 4, choice: 'At a wall with the roof coming: spend your runes on the rock, or on the crowd that keeps you from it.', why: 'The rock, the crowd and the roof all want you at once. Shooting only the rock never got a scripted wizard out, doing both did in about one try of four.' },
    },
  ],
};
