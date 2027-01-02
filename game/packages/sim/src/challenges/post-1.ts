import type { Foe, Foes, Round } from './challenge';

/** `n` of a kind one above the other about x, y, `gap` u apart. */
const file = (who: Foe, n: number, x: number, y: number, gap: number): Foes[] => Array.from({ length: n }, (_, k): Foes => [who, x, Math.round((y + (k - (n - 1) / 2) * gap) * 10) / 10]);

/** The guard post from the painting the user picked: gate hall, guardroom and bell room in a row, with doors that don't line up. why: design/2027-01-01-a-guard-post-held-room-by-room */
export const POST_1: Round = {
  made: '2027-01-01', by: 'Claude',
  fights: [
    {
      id: 'guard-post', name: 'The guard post', place: 'verge', start: [0, 1], indoors: true, ready: 45, sees: 3,
      rocks: [
        [-6.5, -7, 7.5, -7], [7.5, -7, 18.5, -7], [18.5, -7, 28.5, -7], [-6.5, 7, 7.5, 7], [7.5, 7, 18.5, 7], [18.5, 7, 28.5, 7], [28.5, -7, 28.5, 7],
        [-6.5, -7, -6.5, -2.5], [-6.5, 2.5, -6.5, 7], [7.5, -7, 7.5, 0.8], [7.5, 3.8, 7.5, 7], [18.5, -7, 18.5, -3.6], [18.5, -0.6, 18.5, 7],
        // the pass they come up by: rock on both sides, and its end
        [-34, -8.5, -18, -9], [-18, -9, -6.5, -7], [-34, 8.5, -18, 9], [-18, 9, -6.5, 7], [-34, -8.5, -34, 8.5],
        // what stands against the walls: the spear rack, the crates and the barrel, the sled; the hearth, the table; the straw, the fire in its corner, the cot (with ends that slant to the wall: a brute stood for good at a line's bare end)
        [-4.4, -6.4, -1, -6.4], [-4.4, -6.4, -4.8, -7], [-1, -6.4, -0.6, -7], [0.5, -5.8, 4, -5.8], [0.5, -5.8, -0.3, -7], [4, -5.8, 4.8, -7], [-3.2, 5.5, -0.1, 5.5], [-3.2, 5.5, -4, 7], [-0.1, 5.5, 0.7, 7], [9.8, -6.1, 13.2, -6.1],
        [11.5, 4.9, 14.8, 4.9], [11.5, 4.9, 11.5, 7], [14.8, 4.9, 14.8, 7], [19.2, 5.7, 21.3, 5.7], [19.2, 5.7, 18.5, 7], [21.3, 5.7, 22, 7],
        [26.3, -5, 28.5, -5], [26.3, -7, 26.3, -5], [25.3, 5, 28.5, 5], [25.3, 5, 25.3, 7],
      ],
      look: 'post',
      post: { help: 135, doors: [[7.5, 0.8, 7.5, 3.8, 9.5, 2.3], [18.5, -3.6, 18.5, -0.6, 20.5, -2.1]], hatch: [16, -5.2], bell: [23.5, -6] },
      rule: 'You have 45 seconds before they come, by the gate. The bell has been rung: hold out until help arrives. You needn\'t hold one room all the way: walk back through the door behind you, and nobody can follow until they have broken it. There is no way back out, and no spell goes through. Listen to the cellar hatch.',
      groups: [
        { who: [...file('goblin', 5, -15, 0, 1.5), ...file('shieldbearer', 2, -13, 0, 3)] },
        { at: 16, who: [...file('goblin', 5, -26, 0, 1.5), ...file('archer', 2, -28, 0, 3)] },
        { at: 32, who: [['brute', -26, 0], ...file('goblin', 4, -28, 0, 2)] },
        { at: 48, who: [...file('shieldbearer', 2, -26, 0, 3), ...file('archer', 3, -28, 0, 2.5), ...file('goblin', 3, -29.5, 0, 2)] },
        { at: 62, hatch: true, who: file('goblin', 5, 16, -5, 0.2) },
        { at: 76, who: [['brute', -26, 0], ...file('goblin', 4, -29, 0, 2)] },
        { at: 90, hatch: true, who: file('goblin', 6, 16, -5, 0.2) },
        { at: 104, who: [...file('shieldbearer', 2, -26, 0, 3), ...file('archer', 2, -28, 0, 4), ['shaman', -29, 0, 'life'], ...file('goblin', 4, -30.5, 0, 2)] },
        { at: 118, who: [['brute', -26, -1.5], ['brute', -26, 2], ...file('goblin', 3, -29, 0, 1.5)] },
      ],
      aim: { feel: 'Stretched', most: 'room', beside: 'grows' },
      guess: {
        looks: 2, hard: 3, fun: 4, choice: 'Which room to hold and for how long: fight on where you stand, or walk back through the next door, with no way to return.',
        why: "The scripted wizard at the player's level won 7 of 24 by falling back, 6 by holding the gate hall and 5 by holding the bell room, for 1.5 to 1.7 health bars. But it prepares nothing in the 45 seconds, and the stone it also won a third of was a 2 to the player: so a 3. Who only hides is beaten after 43 s. Fun 4 if a door saves you at least once, and less if the gate hall does it all.",
      },
    },
  ],
};
