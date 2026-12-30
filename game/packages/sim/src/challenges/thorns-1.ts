import type { Foes, Round } from './challenge';

const ENDS: readonly Foes[] = [-1, 1].flatMap((s): Foes[] => [['goblin', 9 * s, -1.3], ['goblin', 9 * s, 0], ['goblin', 9 * s, 1.3], ['archer', 12 * s, -0.7], ['archer', 12 * s, 0.7]]);
const BOTH: readonly Foes[] = [-1, 1].flatMap((s): Foes[] => [['shieldbearer', 8.5 * s, 0], ['goblin', 9.5 * s, -1.5], ['goblin', 9.5 * s, 1.5], ['goblin', 10.5 * s, 0], ['archer', 12.5 * s, -1.2], ['archer', 12.5 * s, 1.2], ['archer', 14 * s, 0]]);
const hedges = (x: number, y: number) => [[-x, -y, x, -y], [-x, y, x, y]] as const;

/**
 * Two things made the first fights easier for the player than for the scripts their guesses came from: a Blink over the rocks of a
 * lane, and all the time in the world for an opening spell. Here thorns stop the Blink (the one wall of the game known for it), or the
 * enemies are on their way already, from the edge of the screen: time for a ward and a spell, not for a rune to arm. `thorn-ends` and
 * `thorn-ends-two` have the enemies of `open-ends` and `an-end-each` where they stand there, so that the ratings can be set side by side.
 * why: design/2026-12-30-no-easy-way-out-of-a-rated-fight
 */
export const THORNS_1: Round = {
  made: '2026-12-30', by: 'Claude',
  fights: [
    {
      id: 'thorn-lane', name: 'A lane between thorns', place: 'verge', sudden: true, thorns: hedges(23, 3.5),
      groups: [{ who: [['brute', -16.5, 0], ['goblin', -15, -1.5], ['goblin', -15, 1.5], ['archer', 17, -2], ['archer', 17, 2], ['archer', 18, 0], ['shieldbearer', 14.5, 0]] }],
      guess: { looks: 4, hard: 3, fun: 4, choice: 'Which side your first spell is for: shut one off, or burn yourself a way out through the thorns before they meet.', why: 'The enemies of the lane between rocks, which was rated hard 4 with the player keeping to the lane and more than a minute to prepare. Here there is no such minute, but they start further off: the careful script won 12 of 12 for 0.3 health bars.' },
    },
    {
      id: 'thorn-ends', name: 'Thorns on both sides, open at both ends', place: 'verge', sees: 7, thorns: hedges(16, 3),
      groups: [{ who: ENDS }],
      guess: { looks: 3, hard: 3, fun: 4, choice: 'Break through one end at its archers, or shut one end with a wall and fight at the other.', why: 'Between rocks the player blinked out as it began and rated it 2. Without that way out a step more: the careful script won 8 of 8 for half a health bar.' },
    },
    {
      id: 'hooks-coming', name: 'Hooks and bows on their way', place: 'timber', sudden: true,
      groups: [{ who: [['grabber', -15.5, -0.7], ['grabber', -15.5, 0.7], ['goblin', -15.5, -2.2], ['goblin', -15.5, 2.2], ['archer', -18, -2.5], ['archer', -18, -0.8], ['archer', -18, 0.8], ['archer', -18, 2.5]] }],
      guess: { looks: 3, hard: 2, fun: 3, choice: 'Stop the hooks before they have you, or get at the archers while they are still in one bunch.', why: 'The same eight standing still were rated 1, because the opening spells beat half of them. Coming at the player they should be a step harder: the careful script won 12 of 12 for half a health bar, one without a ward lost 4, nearly all to the archers.' },
    },
  ],
};

export const THORNS_2: Round = {
  made: '2026-12-30', by: 'Claude', players: 2,
  fights: [
    {
      id: 'thorn-ends-two', name: 'A passage between thorns', place: 'verge', sees: 6, thorns: hedges(16, 3),
      groups: [{ who: BOTH }],
      guess: { looks: 4, hard: 5, fun: 4, choice: 'An end each, back to back, or one shuts an end while both fight at the other.', why: 'Two scripts lost 6 of 8 tries, nearly all to the archers. They never put up a wall between them, which is what a pair of players can do.' },
    },
  ],
};
