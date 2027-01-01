import type { Foe, Foes, Round } from './challenge';

/** `n` of a kind side by side, `gap` u apart, the middle one at x, y; `up`: one behind the other up the screen instead, for who walks in from a side. */
const row = (who: Foe, n: number, x: number, y: number, gap: number, up = false): Foes[] => Array.from({ length: n }, (_, k): Foes => { const o = Math.round((k - (n - 1) / 2) * gap * 10) / 10; return up ? [who, x, y + o] : [who, x + o, y]; });

/** What the first ratings of rules-1.ts and rules-2.ts asked for. why: design/2027-01-01-fights-that-ramp-up */
export const RULES_3: Round = {
  made: '2027-01-01', by: 'Claude', fights: [
    {
      id: 'kegs-while-they-call', name: 'Kegs while they call', place: 'verge', start: [0, 0], twist: ['bones', 'kegs'], sudden: true, roams: true,
      rule: 'The necromancers call the dead up again where they fell, and send for kegs for as long as they stand: one each. With the last of them gone, every one of their dead drops and no more kegs come: beat who is left to win. Killed or close to you, a keg goes off, on goblins and the dead too.',
      groups: [
        { who: [['necromancer', -15, -5], ['necromancer', 15, -5], ...row('skeleton', 3, -12, -4, 1.4, true), ...row('skeleton', 2, 12, -4, 1.4, true)] },
        { at: 8, who: [['powder goblin', -24, 2], ['powder goblin', 24, 2]] },
        { at: 18, who: [['powder goblin', -24, -4], ['powder goblin', 24, 4]] },
      ],
      again: { every: 13, who: [['powder goblin', 24, 0], ['powder goblin', -24, 0]] },
      aim: { feel: 'Stretched', most: 'react', beside: 'grows' },
      guess: { looks: 4, hard: 5, fun: 4, choice: 'Keep something back for the next keg, or spend it all to bring a caller down and have half as many.', why: 'Kegs and bones was hard 5 twice and 4 once it was won, and waiting until its kegs ran out would have worked. Here it doesn\'t, but no keg appears in front of you any more. The script at the player\'s level won 4 of 16, the expert 6 of 8.' },
    },
    {
      id: 'the-long-stone', name: 'The long stone', place: 'crossroads', start: [0, 3], twist: ['stone', 'kegs'], sudden: true, roams: true, stone: { needs: 60, runes: 2 }, rocks: [[-0.3, 0, 0.3, 0]],
      rule: 'Stand near the stone to charge it, 60 seconds in all; your runes come back twice as fast there. Then it beats everybody. They come slowly at first, and never stop.',
      groups: [
        { who: [...row('goblin', 6, 0, -12, 1.3)] },
        { at: 9, who: [...row('skeleton', 4, 24, 0, 1.5, true)] },
        { at: 18, who: [...row('goblin', 5, -24, 2, 1.3, true), ...row('archer', 2, -27, 2, 4, true)] },
        { at: 27, who: [...row('goblin', 5, 24, 0, 1.3, true), ['brute', 26, -4], ['powder goblin', 27, 3]] },
        { at: 37, who: [...row('skeleton', 4, -24, 2, 1.5, true), ['archer', -27, 2]] },
        { at: 46, who: [['dead knight', 25, 0], ...row('goblin', 3, 27, 0, 1.6, true), ['powder goblin', 29, 4]] },
        { at: 55, who: [...row('goblin', 5, -24, 4, 1.3, true), ['brute', -24, -1.5], ...row('archer', 2, -28, 2, 3, true)] },
        { at: 64, who: [...row('skeleton', 4, 24, 0, 1.5, true), ['powder goblin', 29, -4], ['powder goblin', 29, 4]] },
      ],
      aim: { feel: 'Powerful', most: 'grows', beside: 'room' },
      guess: { looks: 2, hard: 4, fun: 4, choice: 'Hold the stone through the heavy ones for the runes, or give them the ring and take it back.', why: 'Hold the stone was hard 2 and over before it got going. This one starts as easily and is twice as long. The script at the player\'s level leaves the stone too often and won 0 of 16; the expert, who stays as the player did, won 6 of 8 for 1.5 health bars.' },
    },
    {
      id: 'the-bare-stone', name: 'The bare stone', place: 'crossroads', start: [0, 3], twist: 'stone', sudden: true, roams: true, stone: { needs: 45, runes: 1 }, rocks: [[-0.3, 0, 0.3, 0]],
      rule: 'Stand near the stone to charge it, 45 seconds in all. Then it beats everybody. It gives you nothing until then. They come slowly at first, and never stop.',
      groups: [
        { who: [...row('goblin', 5, 0, -12, 1.3)] },
        { at: 9, who: [...row('goblin', 4, 24, 0, 1.3, true)] },
        { at: 18, who: [...row('skeleton', 3, -24, 2, 1.5, true), ['archer', -27, 2]] },
        { at: 28, who: [...row('goblin', 5, 24, 0, 1.3, true), ['brute', 26, -4]] },
        { at: 38, who: [...row('skeleton', 3, -24, 2, 1.5, true), ['archer', -27, 2]] },
        { at: 48, who: [...row('goblin', 5, 24, 0, 1.3, true), ['archer', 27, 3]] },
      ],
      aim: { feel: 'Stretched', most: 'room', beside: 'grows' },
      guess: { looks: 2, hard: 3, fun: 4, choice: 'Which of them to spend a rune on, and which to bear or step round inside the ring.', why: 'The same place without the extra runes, so it is about making them last, against fewer. The script at the player\'s level won 2 of 16, the expert 8 of 8 for 0.8 health bars.' },
    },
  ],
};
