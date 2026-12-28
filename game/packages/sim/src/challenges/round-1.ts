import type { Round } from './challenge';

/** Six fights that each ask one question, to learn how far the guesses are off. */
export const ROUND_1: Round = {
  made: '2026-12-28', by: 'Claude',
  fights: [
    {
      id: 'two-stones', name: 'Two stones on the field', place: 'crossroads', start: [0, 5],
      rocks: [[-5, 1.5, -1.5, 1.5], [2, 1.5, 5.5, 1.5]],
      groups: [
        { who: [['archer', -10, -8], ['archer', -5, -10], ['archer', 0, -11], ['archer', 5, -10], ['archer', 10, -8], ['goblin', -2, -6], ['goblin', 2, -6]] },
        { at: 9, who: [['grabber', -24, 7], ['grabber', 24, 7]] },
      ],
      guess: { looks: 3, hard: 4, fun: 3, choice: 'Stay behind a stone and be found by the grabbers, or run out at archers who stand too far apart for one spell.', why: 'Spread archers did nearly all the harm to every script. The careful one won 5 of 6 and paid more than a whole health bar, and the others mostly lost.' },
    },
    {
      id: 'the-lane', name: 'A lane between rocks', place: 'verge', start: [0, 0], sees: 7,
      rocks: [[-16, -3.5, -8, -3.5], [-8, -3.5, 0, -3.5], [0, -3.5, 8, -3.5], [8, -3.5, 16, -3.5], [-16, 3.5, -8, 3.5], [-8, 3.5, 0, 3.5], [0, 3.5, 8, 3.5], [8, 3.5, 16, 3.5]],
      groups: [{ who: [['brute', -11, 0], ['goblin', -9, -1.5], ['goblin', -9, 1.5], ['archer', 12, -2], ['archer', 12, 2], ['archer', 14, 0], ['shieldbearer', 9, 0]] }],
      guess: { looks: 4, hard: 4, fun: 3, choice: 'Break out past the brute, or through the shield towards the bows. Standing in the middle gives you both.', why: 'The careful script won 4 of 6. The ones without a ward nearly always lost, within half a minute.' },
    },
    {
      id: 'on-his-feet', name: 'The brute and his friends', place: 'verge', start: [0, 5.5], sees: 7,
      rocks: [[-4, -8, 4, -8]],
      groups: [{ who: [['brute', 0, -4], ['shieldbearer', -4, -5], ['shieldbearer', 4, -5], ['shaman', 0, -10.5, 'life'], ['goblin', -7, -5], ['goblin', 7, -5]] }],
      guess: { looks: 3, hard: 3, fun: 3, choice: 'Fight the brute while somebody keeps mending him, or go round the rock for the one who does it.', why: 'The careful script lost 2 of 6 and won none within two minutes, because it never goes for the mender. A player who does should have an easier time.' },
    },
    {
      id: 'far-drum', name: 'A drum in the village', place: 'village', start: [-10, 6],
      groups: [{ who: [['war drum', 7, -7], ['goblin', 4, -6], ['goblin', 5.5, -4.5], ['goblin', -2, -1], ['goblin', -1, 1], ['goblin', 0, 3], ['goblin', -3, -3], ['wheel bearer', 2, 1], ['archer', 6, -2], ['archer', 7, 3]] }],
      guess: { looks: 2, hard: 2, fun: 4, choice: 'Run through them to silence the drum, or fight where you are and take on whoever it calls.', why: 'The careful script won every time for a fifth of a health bar; one that keeps no ward up lost a third of its tries. The fun is a guess: it has a goal other than the nearest enemy.' },
    },
    {
      id: 'quiet-camp', name: 'They have not seen you', place: 'camp', start: [0, 8.5],
      groups: [
        { who: [['archer', -6, -4], ['archer', -5, -3.4], ['archer', -5.4, -5], ['ballista', 0, -7], ['brute', 6, -4], ['goblin', 3, -1], ['goblin', 4, -2], ['goblin', 4.6, -0.8], ['goblin', 3.4, -2.6]] },
      ],
      guess: { looks: 4, hard: 3, fun: 4, choice: 'Which side you come from, and whom your first full set of runes goes to: the bows, the bolt cart or the brute.', why: 'Walking in, the careful script won 4 of 6 and paid a whole health bar, and the one without a ward won 3. A player gets to plan as long as they like, which no script does.' },
    },
    {
      id: 'three-calls', name: 'Five goblins', place: 'town', start: [0, 2],
      groups: [
        { who: [['goblin', 0.5, -9], ['goblin', 2, -10], ['goblin', 4, -10], ['goblin', 5.5, -9], ['goblin', 3, -8]] },
        { left: 1, at: 14, who: [['goblin', -23, 4], ['goblin', -24, 2], ['goblin', -23, 0], ['goblin', 23, 4], ['goblin', 24, 2], ['goblin', 23, 0], ['archer', -26, 2], ['archer', 26, 2]] },
        { left: 2, at: 32, who: [['brute with rider', 25, 2], ['grabber', -24, 1], ['grabber', -24, 4]] },
      ],
      guess: { looks: 1, hard: 4, fun: 3, choice: 'Spend your runes on the small ones to be quick, or save them for whoever sends them.', why: 'The careful script won 5 of 6 and paid a whole health bar, the one without a ward won 1. The waves come on a clock, so slow play stacks them, and the rider did most of the harm.' },
    },
  ],
};
