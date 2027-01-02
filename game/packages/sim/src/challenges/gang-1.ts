import type { Foe, Foes, Round } from './challenge';

/** `n` of a kind side by side, `gap` u apart, the middle one at x, y; `up`: one behind the other up the screen instead, for who walks in from a side. */
const row = (who: Foe, n: number, x: number, y: number, gap: number, up = false): Foes[] => Array.from({ length: n }, (_, k): Foes => { const o = Math.round((k - (n - 1) / 2) * gap * 10) / 10; return up ? [who, x, y + o] : [who, x + o, y]; });

type Line = readonly [x1: number, y1: number, x2: number, y2: number];
/** Banks of rock on both sides of the road, with gaps a rope closes: up the road, down it, and between the two on either side. */
const BANKS: readonly Line[] = [[-11, -5, -7, -4.5], [-7, -4.5, -3.4, -5.5], [3.4, -5.5, 7, -4.5], [7, -4.5, 11, -5], [-12, 1, -11, 5], [-11, 5, -7, 8], [-7, 8, -3, 8.5], [4, 8.5, 8, 7.5], [8, 7.5, 12, 4]];
/** Stones somebody can stand behind, and no more than that. */
const STONES: readonly Line[] = [[-9, -5, -5.5, -6], [5.5, -6, 9, -5], [-10, 4, -7.5, 7], [6, 7.5, 9, 6]];
/** Rock on three sides of a hollow, open up the road, and a stone in front of it. */
const HOLLOW: readonly Line[] = [[-9, 2, -7.5, 6], [-7.5, 6, -3.5, 9], [3.5, 9, 7.5, 6], [7.5, 6, 9, 2], [-11, -7, -7, -7.5], [7, -7.5, 11, -7]];

/** The highwaymen (gang.ts), from a small ambush to the whole gang. why: design/2027-01-02-highwaymen-who-fight-by-a-plan */
export const GANG_1: Round = {
  made: '2027-01-02', by: 'Claude', fights: [
    {
      id: 'rope-across-the-road', name: 'A rope across the road', place: 'crossroads', start: [0, 3], sudden: true, roams: true, rocks: BANKS,
      rule: 'They fight by one plan at a time, and one of them points and shouts it. Two carry a rope: they stretch it between the rocks where you are going, or run it at you. Walk into it and you stumble, run into it and you fall. Blink goes past it, and a hit on either of the two drops it.',
      groups: [
        { who: [...row('roper', 2, 0, -9, 5), ...row('crossbowman', 2, 0, -12, 9)] },
        { left: 2, who: [...row('roper', 2, 25, 0, 4, true), ['fencer', 24, 3]] },
        { left: 2, who: [['fencer', -24, -2], ['fencer', 24, 2], ...row('crossbowman', 2, -24, 4, 4, true)] },
      ],
      aim: { feel: 'Clever', most: 'habit', beside: 'far' },
      guess: { looks: 3, hard: 3, fun: 4, choice: 'Keep running and watch for the rope, or stop for a moment and bring one of the two down.', why: 'Nobody has met them yet. Running in circles, which won the goblin crowd, is what the rope is for.' },
    },
    {
      id: 'behind-the-coach-door', name: 'Behind the coach door', place: 'crossroads', start: [0, 3], sudden: true, roams: true, rocks: STONES,
      rule: 'She walks at you with a coach\'s door, and the crossbows come behind it. Once she is near they step out and shoot together. Hit her or break the door first, and they have to think again.',
      groups: [
        { who: [['door woman', 0, -9], ...row('crossbowman', 3, 0, -12, 6)] },
        { at: 16, who: [['fencer', 24, 0], ...row('roper', 2, 25, 3, 4, true)] },
        { left: 2, who: [['door woman', -24, 0], ...row('crossbowman', 2, -24, 4, 3, true), ['fencer', 24, 0]] },
      ],
      aim: { feel: 'Tested', most: 'far', beside: 'cover' },
      guess: { looks: 3, hard: 3, fun: 3, choice: 'Break the door, which Fire does fastest, or go round it with the others shooting at your back.', why: 'Archers are the hardest enemy for the player already; these stand on all sides and one of them has cover.' },
    },
    {
      id: 'the-captains-whistle', name: "The captain's whistle", place: 'crossroads', start: [0, 3], sudden: true, roams: true, rocks: HOLLOW,
      rule: 'The captain points and shouts what they all do next. When he whistles they all come at once for a few seconds. Floor him, freeze him or stun him before the word is out and nothing comes of it. Beat him and the others run. Badly hurt he runs for it himself, and if he gets away it is over too.',
      groups: [
        { who: [['captain', 0, -14], ['door woman', 0, -10], ...row('crossbowman', 2, 0, -12, 9), ...row('roper', 2, 0, -9, 6), ['fencer', -5, -8], ['fencer', 5, -8]] },
        { at: 18, who: [...row('roper', 2, 25, 2, 4, true), ['crossbowman', 26, -3], ['fencer', -24, 2]] },
      ],
      aim: { feel: 'Clever', most: 'react', beside: 'helped' },
      guess: { looks: 4, hard: 4, fun: 4, choice: 'Cut through the gang to the captain and end it, or thin them out first and bear the whistles.', why: 'The whole gang at once, with a way to end it early that lies behind all of them.' },
    },
    {
      id: 'held-up-in-the-street', name: 'Held up in the street', place: 'village', sudden: true, roams: true,
      rule: 'They fight by one plan at a time, between the houses. With a wall at your back they shut you in. Floor, freeze or stun whoever shouts it before the others are on their way, and there is no plan.',
      groups: [
        { who: [...row('roper', 2, 0, -5, 5), ['fencer', -8, 0], ['fencer', 8, 0]] },
        { at: 12, who: [...row('crossbowman', 2, 24, 0, 5, true), ['door woman', 23, 0]] },
        { at: 26, who: [...row('roper', 2, -24, 0, 4, true), ['fencer', -24, 2], ['fencer', 24, 2], ['crossbowman', -26, 0]] },
      ],
      aim: { feel: 'Stretched', most: 'close', beside: 'habit' },
      guess: { looks: 3, hard: 4, fun: 4, choice: 'Use the spells they can\'t step aside from, or make them step first and then strike.', why: 'Four fencers, who step out of a beam, in a street with little room to run.' },
    },
  ],
};
