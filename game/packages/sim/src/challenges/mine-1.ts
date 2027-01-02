import type { Round } from './challenge';

/**
 * A mine whose roof falls in behind you (mine.ts), from the left to the daylight at its right end. Three screens of 40 u: a fork between fallen rock and goblins, one between timber and shields,
 * a hall of stone that holds for a while, and the last way out. why: design/2027-01-02-a-mine-that-falls-in-behind-you
 */
export const MINE_1: Round = {
  made: '2027-01-02', by: 'Claude',
  fights: [
    {
      id: 'the-falling-mine', name: 'The falling mine', place: 'deep', start: [-53, 0], dark: true, sudden: true,
      rule: 'The roof falls in behind you. Get out at the right end. Shoot or burn what blocks the way, or go round it. A rock or ice wall where the roof cracks holds it up for a while.',
      rooms: [
        { from: [-60, -3.5], to: [-12, 3.5], floor: 'earth' }, { from: [-46, 0], to: [-42, 9.5], floor: 'earth' }, { from: [-46, 6], to: [-20, 9.5], floor: 'earth' }, { from: [-24, 0], to: [-20, 9.5], floor: 'earth' },
        { from: [-14, -9.5], to: [-9, 9.5], floor: 'earth' }, { from: [-14, -9.5], to: [9, -5.5], floor: 'earth' }, { from: [-14, 6], to: [9, 9.5], floor: 'earth' }, { from: [4, -9.5], to: [9, 9.5], floor: 'earth' },
        { from: [22, -3.5], to: [58, 3.5], floor: 'earth' }, { from: [30, -11.5], to: [39, -5], floor: 'earth' }, { from: [33, -6], to: [36, -2], floor: 'earth' },
        { from: [57, -5], to: [70, 5], floor: 'stone' },
        { from: [8, -6], to: [24, 6], floor: 'stone' },
      ],
      things: [
        { id: 'light', label: 'Runes come back faster', at: [[35, -9.3]], moves: 'floats', parts: [{ shape: 'gem', size: [0.6, 0.9, 0.6], color: '#7fc4ff', glows: true }] },
        { id: 'pillar', at: [[13, -2.6], [18, 2.6]], solid: 1.6, parts: [{ shape: 'box', size: [1.6, 1.3, 1.6], color: '#77716c' }, { shape: 'box', size: [2, 0.35, 2], at: [0, 1.2, 0], color: '#8a847d' }] },
      ],
      acts: [{ when: { take: 'light' }, times: 1, does: [{ do: 'boon', to: 'wizards', kind: 'runes', by: 3, secs: 25 }, { do: 'say', text: 'Your runes come back three times as fast for a while.' }] }],
      mine: {
        from: -60, out: 58.5,
        sections: [[-50, 16], [-40, 12], [-30, 12], [-20, 12], [-10, 12], [0, 12], [9, 11], [24, 20], [34, 13], [44, 14], [57, 16]],
        blocks: [
          { kind: 'rocks', at: [-37, -3.5, -33, 3.5] }, { kind: 'timber', at: [-4, -9.5, 0, -5.5] }, { kind: 'rocks', at: [25, -3.5, 28, 3.5] }, { kind: 'rocks', at: [52, -3.5, 55, 3.5] },
        ],
      },
      groups: [
        { who: [['goblin', -38, 7.1], ['goblin', -37, 8.4], ['goblin', -35.5, 7.1], ['goblin', -34, 8.4], ['goblin', -33, 7.1]] },
        { past: -36, who: [['shieldbearer', -2, 7.1], ['shieldbearer', -2, 8.5], ['archer', 2, 7.8]] },
        { past: -12, who: [['goblin', 15, -3.5], ['goblin', 16, 0], ['goblin', 19, -2], ['goblin', 21, 4], ['archer', 22, 1.5]] },
        { past: 7, who: [['goblin', 32, -9], ['goblin', 32, -7], ['goblin', 36, -8]] },
        { past: 20, who: [['brute', 45, 0], ['goblin', 43.5, -2], ['goblin', 43.5, 2]] },
      ],
      aim: { feel: 'Stretched', most: 'room', beside: 'react' },
      guess: { looks: 3, hard: 3, fun: 4, choice: 'At each fork: spend runes on what blocks the short way, or health on the goblins in the long one.', why: 'A scripted wizard at the level of your ratings got out in 12 of 20 tries, in 78 to 121 seconds, with the roof about a screen behind. What beat it was the shields at the second fork or the brute at the last rockfall. It always took the long way round, so the short one is a guess.' },
    },
  ],
};
