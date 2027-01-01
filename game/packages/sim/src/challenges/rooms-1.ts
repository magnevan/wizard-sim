import type { Foe, Foes, Round } from './challenge';
import { LAYOUTS } from './layouts';

/** `n` of a kind side by side about x, y, `gap` u apart. */
const row = (who: Foe, n: number, x: number, y: number, gap: number): Foes[] => Array.from({ length: n }, (_, k): Foes => [who, Math.round((x + (k - (n - 1) / 2) * gap) * 10) / 10, y]);

/**
 * The first fights between walls: one layout of the library each (layouts.ts), and each begins another way: time to make ready, straight
 * in, or a walk up to them. why: design/2027-01-01-layouts-measured-apart
 */
export const ROOMS_1: Round = {
  made: '2027-01-01', by: 'Claude',
  fights: [
    {
      id: 'one-door', name: 'One door', place: 'verge', start: [0, 4], rocks: LAYOUTS.door.rocks, indoors: true, ready: 20, sees: 3,
      rule: 'You have 20 seconds before they come, by the one door. Nothing goes through the walls: no spell, and no Blink.',
      groups: [
        { who: [...row('goblin', 6, 0, -12, 1.5), ...row('shieldbearer', 2, 0, -10.5, 3)] },
        { at: 32, who: [...row('skeleton', 5, 0, -18, 2)] },
        { at: 44, who: [...row('shieldbearer', 2, 0, -18, 2.5), ...row('archer', 3, 0, -20, 3), ['shaman', 0, -19.5, 'life']] },
        { at: 58, who: [['brute', 0, -18], ...row('goblin', 6, 0, -20, 1.5)] },
      ],
      aim: { feel: 'Clever', most: 'close', beside: 'cover' },
      guess: { looks: 3, hard: 3, fun: 4, choice: 'Stand in the doorway and let nobody in, or stand back and burst whoever bunches up in it.', why: "The scripted wizard at the player's level won 6 of 8 for 0.7 of a health bar, without using the 20 seconds, which a player will: so no harder than 3. Fun 4 for getting to defend something, which no fight has offered yet." },
    },
    {
      id: 'two-doors', name: 'Two doors', place: 'verge', start: [0, 4], rocks: LAYOUTS.doors.rocks, indoors: true, sudden: true,
      rule: 'They are coming by both doors already. Nothing goes through the walls: no spell, and no Blink.',
      groups: [
        { who: [...row('goblin', 7, 0, -10, 1.5), ...[0, 1, 2, 3].map((k): Foes => ['skeleton', 15 + 1.6 * k, 3 + (k % 2)])] },
        { at: 16, who: [...row('archer', 3, 0, -19, 3), ['brute', 26, 3], ['goblin', 27, 1], ['goblin', 27, 5]] },
        { at: 32, who: [...row('goblin', 6, 0, -19, 1.5), ['skeleton', 25, 1], ['skeleton', 25, 3], ['skeleton', 25, 5], ['archer', 28, 3]] },
      ],
      aim: { feel: 'Stretched', most: 'room', beside: 'escape' },
      guess: { looks: 4, hard: 4, fun: 4, choice: 'Shut one door with a wall and fight at the other, or keep the middle and answer both.', why: "The scripted wizard at the player's level won 8 of 8 for 0.8 of a health bar, and one who only runs circles loses 1.2 in 10 s, as in the fights that were fun. It is like the lane open at both ends (hard 4, fun 4), with no Blink out." },
    },
    {
      id: 'the-pillars', name: 'Between the pillars', place: 'verge', start: [0, 4], rocks: LAYOUTS.pillars.rocks, indoors: true, sees: 9,
      rule: 'They have not noticed you yet. The room is shut, and nothing goes through its walls. A Blink goes past a pillar.',
      groups: [
        { who: [['dead knight', 0, -9], ...row('skeleton', 5, 0, -12, 3), ['archer', -9, -13.5], ['archer', 9, -13.5], ['necromancer', 0, -14.5]] },
      ],
      aim: { feel: 'Tested', most: 'react', beside: 'close' },
      guess: { looks: 3, hard: 4, fun: 4, choice: 'Which pillar to keep between you and the knight, when the bows see past it.', why: "The scripted wizard at the player's level won 3 of 8 and a better one 8 of 8. The player opens with a big spell at a sleeping group, so 4 and not 5. Fun 4 if the pillars are used, and less if the opener decides it." },
    },
  ],
};
