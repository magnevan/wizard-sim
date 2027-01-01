import type { Foe, Foes, Round } from './challenge';

/** `n` of a kind side by side, `gap` u apart, the middle one at x, y; `up`: one behind the other up the screen instead, for who walks in from a side. */
const row = (who: Foe, n: number, x: number, y: number, gap: number, up = false): Foes[] => Array.from({ length: n }, (_, k): Foes => { const o = Math.round((k - (n - 1) / 2) * gap * 10) / 10; return up ? [who, x, y + o] : [who, x + o, y]; });

/** Three hard fights with two of the rules of rules-1.ts at once, each pair pulling in two directions. why: design/2027-01-01-six-fights-with-a-rule-of-their-own */
export const RULES_2: Round = {
  made: '2027-01-01', by: 'Claude', fights: [
    {
      id: 'stone-under-fire', name: 'The stone under fire', place: 'crossroads', start: [0, 3], twist: ['stone', 'volleys'], sudden: true, roams: true, rocks: [[-0.3, 0, 0.3, 0]],
      rule: 'Stand near the stone to charge it, 30 seconds in all; then it beats everybody. They keep coming until it does. Your runes come back twice as fast there, and the archers shoot together at the marked ground.',
      groups: [
        { who: [...row('goblin', 5, 0, -10, 1.3), ...row('archer', 5, 0, -13, 3)] },
        { at: 8, who: [...row('goblin', 4, -24, 3, 1.3, true), ...row('archer', 2, -27, 3, 4, true)] },
        { at: 16, who: [...row('skeleton', 4, 24, 0, 1.5, true), ['brute', 26, -4]] },
        { at: 24, who: [...row('goblin', 4, 24, 0, 1.3, true), ...row('archer', 2, 27, 0, 4, true)] },
      ],
      aim: { feel: 'Stretched', most: 'room', beside: 'far' },
      guess: { looks: 3, hard: 4, fun: 4, choice: 'Leave the ring for each volley, or stay in it and take some arrows for the charge and the runes.', why: 'The stone wants you in one place and the volleys want you out of it. The script at the player\'s level won 15 of 32 for 1.4 health bars.' },
    },
    {
      id: 'kegs-and-bones', name: 'Kegs and bones', place: 'verge', start: [0, 0], twist: ['bones', 'kegs'], sudden: true,
      rule: 'The necromancers call the dead up again where they fell. With the last of them gone, every one of their dead drops. Goblins with a keg run faster than you: killed or close to you, the keg goes off, on goblins and the dead too.',
      groups: [
        { who: [['necromancer', -15, -5], ['necromancer', 15, -5], ...row('skeleton', 3, -12, -4, 1.4, true), ...row('skeleton', 2, 12, -4, 1.4, true)] },
        { at: 8, who: [['powder goblin', -24, 2], ['powder goblin', 24, 2]] },
        { at: 18, who: [['powder goblin', -24, -4], ['powder goblin', 24, 4]] },
        { at: 28, who: [['powder goblin', -24, 3], ['powder goblin', 24, -3], ...row('goblin', 4, -26, 0, 1.3, true)] },
      ],
      aim: { feel: 'Stretched', most: 'react', beside: 'grows' },
      guess: { looks: 3, hard: 5, fun: 4, choice: 'Go for a caller at once, or stay and lead the kegs into the dead.', why: 'Time among the dead is what the kegs punish, and the dead are what stand between you and the callers. The script won 8 of 32 for 1.7 health bars, the fewest of both rounds: this one is meant to lie near the edge.' },
    },
    {
      id: 'empty-in-the-ring', name: 'Empty hands in the ring', place: 'crossroads', start: [0, 5], twist: ['hedge', 'motes'], sudden: true,
      rule: 'The thorns close in as long as the shaman stands; Fire burns a way through for a while. Your runes hardly come back by themselves: whoever falls leaves some on the ground for 12 seconds.',
      groups: [{ who: [['shaman', 0, -10.5], ...row('shieldbearer', 2, 0, -8, 3), ...row('goblin', 9, 0, -6, 1.3), ...row('goblin', 7, 0, -7.4, 1.3), ...row('archer', 2, -6.5, -7.5, 2.4), ...row('archer', 2, 6.5, -7.5, 2.4), ...row('skeleton', 3, -4.5, -5, 1.6, true)] }],
      aim: { feel: 'Stretched', most: 'room', beside: 'habit' },
      guess: { looks: 4, hard: 4, fun: 4, choice: 'Spend your runes on a way to the shaman, or on the small ones, who give runes back.', why: 'Less room and few runes, but the crowd is also where the runes are. The script won 22 of 32 for 1.1 health bars.' },
    },
  ],
};
