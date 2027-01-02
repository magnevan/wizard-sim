import type { Round } from './challenge';

/**
 * A mine that comes down behind you while the goblins who dug it run for the same way out (mine.ts): a stope, a first wall to break under attack, a breath with a pocket beside it, a fork (straight on through
 * rock, or a long way round with a light), and the last wall with daylight behind it. Laid out in seconds of walking. why: design/2027-01-02-the-wall-the-crowd-and-the-roof
 */
export const MINE_1: Round = {
  made: '2027-01-02', by: 'Claude',
  fights: [
    {
      id: 'out-of-the-mine', name: 'Out of the mine', place: 'deep', start: [-120, 0], dark: true, sudden: true, twist: 'kegs', look: 'mine',
      rule: 'The mine is coming down. Get out at the right end, and break through the rock that is in your way.',
      rooms: [
        // the stope, a gallery with a step in it, and the hall before the first wall
        { from: [-130, -7], to: [-110, 7], floor: 'earth' }, { from: [-111, -3], to: [-82, 3], floor: 'earth' }, { from: [-88, -3], to: [-82, 14], floor: 'earth' }, { from: [-88, 8], to: [-62, 14], floor: 'earth' }, { from: [-63, 2], to: [-37, 21], floor: 'earth' },
        // the breath, and a pocket up the screen that leads nowhere
        { from: [-38, 8], to: [2, 14], floor: 'earth' }, { from: [-16, -11], to: [-11, 9], floor: 'earth' }, { from: [-21, -18], to: [-6, -10], floor: 'earth' },
        // the fork: straight on through rock, or round by the top
        { from: [1, 2], to: [21, 20], floor: 'earth' }, { from: [20, 8], to: [79, 14], floor: 'earth' },
        { from: [10, -36], to: [16, 3], floor: 'earth' }, { from: [10, -36], to: [62, -30], floor: 'earth' }, { from: [56, -36], to: [62, 9], floor: 'earth' },
        // the last hall, and the way out
        { from: [78, 1], to: [110, 21], floor: 'earth' }, { from: [109, 7.5], to: [140, 14.5], floor: 'earth' },
      ],
      things: [{ id: 'shell', near: 1.8, label: 'Blows hurt you half as much', at: [[-13.5, -14.5]], moves: 'floats', parts: [{ shape: 'gem', size: [0.6, 0.8, 0.6], color: '#8fc4ff', glows: true }] }, { id: 'light', near: 1.8, label: 'Spells strike twice as hard', at: [[48, -33]], moves: 'floats', parts: [{ shape: 'gem', size: [0.6, 0.9, 0.6], color: '#ffb02e', glows: true }] }, { id: 'heart', near: 1.8, label: 'Health', at: [[-24, 11], [59, -8]], moves: 'floats', parts: [{ shape: 'gem', size: [0.5, 0.7, 0.5], color: '#7be08a', glows: true }] }],
      acts: [{ when: { take: 'shell' }, times: 1, does: [{ do: 'boon', to: 'wizards', kind: 'taken', by: 0.5, secs: 45 }, { do: 'say', text: 'Blows hurt you half as much for a while.' }] }, { when: { take: 'heart' }, times: 2, does: [{ do: 'heal', to: 'wizards', health: 75 }] }, { when: { take: 'light' }, times: 1, does: [{ do: 'boon', to: 'wizards', kind: 'harm', by: 2, secs: 40 }, { do: 'say', text: 'Your spells strike twice as hard for a while.' }] }],
      mine: {
        from: -130, begins: 5, to: -125,
        roof: [[-62, 2.6, 40], [-32, 2, 40], [2, 2.6, 40], [48, 2.3, 45], [79, 3, 45], [115, 2.1, 40], [140, 5, 60]],
        blocks: [{ at: [-36, 8, -32, 14], holds: 100 }, { at: [44, 8, 48, 14], holds: 90 }, { at: [111, 7.5, 115, 14.5], holds: 150 }],
        burrows: [
          [-121, -6.3, 0, -1], [-114, 5.2, 0, 0], [-98, -2.3, 0, -1], [-75, 8.7, 0, -1],
          [-55, 2.7, 0, -1], [-44, 2.7, 0, -1], [-37.7, 5, 1, 0], [-37.7, 17.5, 1, 0], [-50, 18.5, 0, 0],
          [5, 2.7, 0, -1], [6, 17.5, 0, 0], [33, 8.7, 0, -1], [39.5, 8.7, 0, -1], [26, -35.3, 0, -1], [48, -35.3, 0, -1], [67, 8.7, 0, -1],
          [85, 1.7, 0, -1], [100, 1.7, 0, -1], [109.3, 4.2, 1, 0], [109.3, 18, 1, 0], [92, 18.5, 0, 0], [-82.7, 5, 1, 0],
        ],
        track: [[-122, 0], [-85, 0], [-85, 11], [140, 11]],
        deadEnds: ['shell'],
        stands: [
          { past: -99, first: 1, every: 7, most: 10, from: [21, 3, 2, 0, 1], waves: [['goblin', 'goblin', 'goblin', 'goblin']] },
          { past: -62, first: 1, every: 6, most: 14, from: [6, 5, 7, 4, 8], waves: [['goblin', 'goblin', 'goblin', 'goblin', 'goblin'], ['powder goblin', 'goblin', 'goblin', 'goblin'], ['goblin', 'goblin', 'goblin', 'goblin', 'goblin']] },
          { past: -31, every: 60, most: 0, from: [9], waves: [[]] },
          { past: 4, first: 1.5, every: 7, most: 9, from: [9, 10, 11, 12, 13, 14], waves: [['goblin', 'goblin', 'goblin', 'goblin'], ['powder goblin', 'goblin', 'goblin', 'goblin']] },
          { past: 63, every: 60, most: 0, from: [15], waves: [[]] },
          { past: 80, first: 1.5, every: 6, most: 20, from: [18, 17, 19, 20, 16], waves: [['goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin'], ['powder goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin'], ['goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin'], ['brute', 'goblin', 'goblin', 'goblin', 'goblin'], ['powder goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin']] },
        ],
        out: 136,
      },
      groups: [
        { who: [['goblin', -127, -4], ['goblin', -128, 0], ['goblin', -127, 4]] },
        { past: 20, who: [['goblin', 57, -20], ['goblin', 60, -18], ['goblin', 58, -15]] },
      ],
      aim: { feel: 'Stretched', most: 'room', beside: 'react' },
      guess: { looks: 4, hard: 4, fun: 4, choice: 'At a wall with the roof coming: spend your runes on the rock, or on the crowd that keeps you from it.', why: 'The rock, the crowd and the roof all want you at once. Shooting only the rock never got a scripted wizard out, doing both did in less than one try of three.' },
    },
  ],
};
