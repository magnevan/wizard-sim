import type { Challenge, Foe, Foes, Round } from './challenge';
import { LAYOUTS } from './layouts';

/** `n` of a kind side by side about x, y, `gap` u apart. */
const row = (who: Foe, n: number, x: number, y: number, gap: number): Foes[] => Array.from({ length: n }, (_, k): Foes => [who, Math.round((x + (k - (n - 1) / 2) * gap) * 10) / 10, y]);

/** A layout's walls moved, so that whoever comes later begins off the screen of a wizard in its doors too. */
const moved = (id: string, dx: number, dy: number): Challenge['rocks'] => LAYOUTS[id].rocks!.map(([a, b, c, d]) => [a + dx, b + dy, c + dx, d + dy] as const);

/**
 * The first fights between walls: one layout of the library each (layouts.ts), and each begins another way: time to make ready, straight
 * in, or a walk up to them. why: design/2027-01-01-layouts-measured-apart
 */
export const ROOMS_1: Round = {
  made: '2027-01-01', by: 'Claude',
  fights: [
    {
      id: 'one-door', name: 'One door', place: 'verge', start: [0, 10], rocks: moved('door', 0, 6), indoors: true, ready: 20, sees: 3,
      rule: 'You have 20 seconds before they come, by the one door. Nothing goes through the walls: no spell, and no Blink.',
      groups: [
        { who: [...row('goblin', 6, 0, -6, 1.5), ...row('shieldbearer', 2, 0, -4.5, 3)] },
        { at: 31, who: [...row('skeleton', 5, 0, -21, 2)] },
        { at: 42, who: [...row('shieldbearer', 2, 0, -19.5, 2.5), ...row('archer', 3, 0, -21, 3), ['shaman', 4.5, -21, 'life']] },
        { at: 55, who: [['brute', 0, -19.5], ...row('goblin', 6, 0, -21, 1.5)] },
      ],
      aim: { feel: 'Clever', most: 'close', beside: 'cover' },
      guess: { looks: 3, hard: 3, fun: 4, choice: 'Stand in the doorway and let nobody in, or stand back and burst whoever bunches up in it.', why: "The scripted wizard at the player's level won 12 of 12 for 0.7 of a health bar, without using the 20 seconds, which a player will: so no harder than 3. Fun 4 for getting to defend something, which no fight has offered yet." },
    },
    {
      id: 'two-doors', name: 'Two doors', place: 'verge', start: [-6, 10], rocks: moved('doors', -6, 6), indoors: true, sudden: true,
      rule: 'They are coming by both doors already. Nothing goes through the walls: no spell, and no Blink.',
      groups: [
        { who: [...row('goblin', 7, -6, -4, 1.5), ...[0, 1, 2, 3].map((k): Foes => ['skeleton', 9 + 1.6 * k, 9 + (k % 2)])] },
        { at: 14, who: [...row('archer', 3, -6, -21, 3), ['brute', 28.5, 9], ['goblin', 29.5, 7], ['goblin', 29.5, 11]] },
        { at: 30, who: [...row('goblin', 6, -6, -21, 1.5), ['skeleton', 28.5, 7], ['skeleton', 28.5, 9], ['skeleton', 28.5, 11], ['archer', 30.5, 9]] },
      ],
      aim: { feel: 'Stretched', most: 'room', beside: 'escape' },
      guess: { looks: 4, hard: 4, fun: 4, choice: 'Shut one door with a wall and fight at the other, or keep the middle and answer both.', why: "The scripted wizard at the player's level won 11 of 12 for 0.7 of a health bar, and one who only runs circles loses 1.1 in 10 s, as in the fights that were fun. It is like the lane open at both ends (hard 4, fun 4), with no Blink out." },
    },
    {
      id: 'the-pillars', name: 'Between the pillars', place: 'verge', start: [0, 1], rocks: LAYOUTS.pillars.rocks, indoors: true, sees: 7,
      rule: 'They have not noticed you yet. The room is shut, and nothing goes through its walls.',
      groups: [
        { who: [['dead knight', 0, -9], ...row('skeleton', 5, 0, -12, 3), ['archer', -9, -13.5], ['archer', 9, -13.5], ['necromancer', 4.5, -14.5]] },
      ],
      aim: { feel: 'Tested', most: 'react', beside: 'close' },
      guess: { looks: 3, hard: 4, fun: 4, choice: 'Which pillar to keep between you and the knight, when the bows see past it.', why: "The scripted wizard at the player's level won 9 of 12 for 1.1 health bars, one fall in every other go. The player opens with a big spell at a sleeping group, so 4 and not 5. Fun 4 if the pillars are used, and less if the opener decides it." },
    },
  ],
};
