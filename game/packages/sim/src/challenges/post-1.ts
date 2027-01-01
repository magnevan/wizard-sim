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
      ],
      post: { help: 135, doors: [[7.5, 0.8, 7.5, 3.8, 9.1, -0.3], [18.5, -3.6, 18.5, -0.6, 20.1, 0.5]], hatch: [16, -5.2], bell: [23.5, -6] },
      rule: 'You have 45 seconds before they come, by the gate. The bell has been rung: hold out until help arrives. Stand by the bar behind a door to shut it, and again to open it. Small ones hardly mark a door, brutes break it. Listen to the cellar hatch.',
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
        looks: 2, hard: 3, fun: 4, choice: 'Which door to hold and for how long: fight on where you stand, or give the room up and bar the next door while nobody is in it.',
        why: "The scripted wizard at the player's level won 11 of 32 for 1.6 health bars, whichever room it held. But it prepares nothing in the 45 seconds, and the stone it also won a third of was a 2 to the player: so a 3. Who only hides behind both doors is beaten after 75 s, and a rock wall in the doorway stands for a few seconds. Fun 4 if you fall back at least once, and less if the first door does it all.",
      },
    },
  ],
};
