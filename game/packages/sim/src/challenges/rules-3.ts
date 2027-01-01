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
    {
      id: 'sung-from-outside', name: 'Sung from outside', place: 'crossroads', start: [0, 3], twist: 'hedge', sudden: true, outside: true,
      rule: 'The thorns close in, and goblins crawl out of them for a minute and a half, or until the shaman falls. He sings from outside, up the screen, with guards. Fire burns a way through, and it grows shut again.',
      groups: [
        { who: [...row('goblin', 6, 0, -7, 1.3), ['shaman', 0, -20.5], ...row('shieldbearer', 2, 0, -18.5, 2.6), ['brute', -3, -20]] },
        { at: 9, who: row('goblin', 4, 0, 0, 1) },
        { at: 18, who: row('skeleton', 3, 0, 0, 1) },
        { at: 28, who: [...row('goblin', 4, 0, 0, 1), ['archer', 0, 0]] },
        { at: 38, who: row('skeleton', 4, 0, 0, 1) },
        { at: 48, who: [...row('goblin', 5, 0, 0, 1), ['archer', 0, 0]] },
        { at: 58, who: [...row('goblin', 4, 0, 0, 1), ...row('shieldbearer', 2, 0, 0, 1)] },
        { at: 68, who: row('skeleton', 5, 0, 0, 1) },
        { at: 78, who: [...row('goblin', 5, 0, 0, 1), ...row('archer', 2, 0, 0, 1)] },
        { at: 88, who: [...row('goblin', 4, 0, 0, 1), ['brute', 0, 0]] },
      ],
      aim: { feel: 'Stretched', most: 'room', beside: 'grows' },
      guess: { looks: 3, hard: 4, fun: 4, choice: 'Go out to the shaman and end it, burn yourself some room for a while, or stand it out in less and less of it.', why: 'The ring comes in from 12.5 u to 4.5 in the first half minute, and after that every group is upon you as it stands up. Of scripted tries, 1 of 16 stood it out at a level like a player\'s and 16 of 16 at an expert\'s. Put outside the ring at the start, 5 of 8 and 8 of 8 won within three minutes, none lost, with a third to a half of the harm. He has five times a shaman\'s health and three guards, so getting out is not yet winning.' },
    },
    {
      id: 'light-to-light', name: 'From light to light', place: 'crossroads', start: [-78, 9], twist: ['stone', 'push'], sudden: true, roams: true, stone: { needs: 25, runes: 1 },
      rule: 'Follow the road to the right, to the stone at its end, and stand by it for 25 s to win. Your runes come back slowly, and goblins keep coming. A light brings runes back faster for a while: small ones lie on the road, great ones off it, with guards.',
      push: {
        stone: [80, -11],
        lights: [[-56, 9, 'small'], [-30, 8, 'small'], [1, 4, 'small'], [31, -8, 'small'], [57, -14, 'small'], [1, 26, 'great'], [-4, -26, 'great'], [75, -33, 'great']],
        flow: {
          every: 22, most: 9, groups: [
            row('goblin', 2, -102, 9, 1.4, true), row('goblin', 3, -102, 9, 1.4, true), row('skeleton', 2, -102, 9, 1.6, true), [...row('goblin', 3, -102, 9, 1.4, true), ['archer', -103, 12]],
            row('goblin', 4, -102, 9, 1.4, true), row('skeleton', 3, -102, 9, 1.6, true), [...row('shieldbearer', 2, -102, 9, 1.6, true), ...row('goblin', 2, -104, 9, 1.4, true)],
          ],
        },
      },
      groups: [
        { who: [...row('goblin', 5, -62, 9, 1.4, true), ['brute', 1, 22], ...row('goblin', 3, 1, 29, 1.3), ...row('archer', 2, -4, -29, 3), ...row('shieldbearer', 2, -4, -23, 2), ['shaman', 75, -36, 'fire'], ...row('archer', 2, 75, -35, 5), ...row('shieldbearer', 2, 75, -30, 2)] },
        { past: -50, who: [...row('shieldbearer', 2, -54, 9, 2, true), ['archer', -52, 9]] },
        { past: -25, who: [...row('goblin', 4, -54, 9, 1.4, true), ['archer', -52, 9]] },
        { past: 2, who: [['brute', -54, 9], ...row('goblin', 2, -52, 9, 1.4, true)] },
        { past: 28, who: [...row('archer', 3, -53, 9, 4, true), ['shieldbearer', -54, 9]] },
        { past: 50, who: [['brute', -54, 9], ['shaman', -51, 9, 'cold'], ...row('goblin', 2, -53, 9, 1.4, true)] },
        { past: 72, who: [...row('goblin', 5, -54, 9, 1.4, true), ...row('archer', 2, -51, 9, 5, true)] },
      ],
      aim: { feel: 'Stretched', most: 'grows', beside: 'habit' },
      guess: { looks: 3, hard: 4, fun: 4, choice: 'Go for the great lights and fight their guards, or keep to the road and make do with fewer runes.', why: 'Scripted, the expert won 5 of 8 clearing the road from light to light, in 3.5 to 4.5 minutes, and 5 of 8 running straight for the stone, in 2 to 3.5. At a level like a player\'s it won none of 8, as in The long stone. Hold the stone and The stone under fire were guessed hard 4 on such numbers and turned out 2, so 4 and not 5.' },
    },
  ],
};
