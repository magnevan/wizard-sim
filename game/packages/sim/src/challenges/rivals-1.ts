import type { Foe, Foes, Round } from './challenge';

/** `n` of a kind side by side about x, y, `gap` u apart. */
const row = (who: Foe, n: number, x: number, y: number, gap: number): Foes[] => Array.from({ length: n }, (_, k): Foes => [who, Math.round((x + (k - (n - 1) / 2) * gap) * 10) / 10, y]);

/** Enemy wizards, who cast your own spells from runes, Concentration and Bindings of their own (sim rivals.ts). why: design/2027-01-02-enemy-wizards-cast-as-you-do */
export const RIVALS_1: Round = {
  made: '2027-01-02', by: 'Claude',
  fights: [
    {
      id: 'a-duel', name: 'A duel', place: 'verge', start: [0, 4], sudden: true,
      groups: [{ who: [['wizard', 0, -7]] }],
      aim: { feel: 'Clever', most: 'react', beside: 'habit' },
      guess: { looks: 3, hard: 2, fun: 4, choice: 'Read the runes over his staff and answer them, or keep him too busy to cast. He wards against what you hit him with, so change it.', why: 'A scripted wizard at the player\'s level won 12 of 12 for 0.8 of a health bar in 81 s, one with perfect aim 3 of 3 for 0.1 in 17 s, and one with a single attack needed twice as long as the player\'s: his ward is the difference. Nobody else is there, so a player who aims well and blinks should have the better of him.' },
    },
    {
      id: 'two-apprentices', name: 'Two apprentices', place: 'glade', start: [0, 2], sudden: true,
      groups: [{ who: [['apprentice', -8, -4], ['apprentice', 8, -5]] }],
      aim: { feel: 'Clever', most: 'react', beside: 'escape' },
      guess: { looks: 3, hard: 2, fun: 3, choice: 'Rush one before the other has you, or stand where one of them is in the other\'s way.', why: 'The scripted wizard at the player\'s level won 12 of 12 for 0.25 of a health bar in 56 s. They are slow, have one rune to a spell and no Blink, so this is mostly to learn to read them; fun 3 for that.' },
    },
    {
      id: 'behind-the-goblins', name: 'A wizard behind goblins', place: 'crossroads', start: [0, 4], sudden: true,
      groups: [{ who: [...row('goblin', 9, 0, -10, 1.8), ['brute', 4, -11.5], ['wizard', 0, -13.5]] }],
      aim: { feel: 'Tested', most: 'react', beside: 'close' },
      guess: { looks: 4, hard: 3, fun: 4, choice: 'Clear the goblins while he aims at you, or go through them to him.', why: 'The scripted wizard at the player\'s level won 12 of 12 for 1.2 health bars in 111 s, most of it lost to the wizard; the one who stands his ground lost 1 of 3. The goblins die to one burst, but it is cast while he aims.' },
    },
    {
      id: 'the-old-master', name: 'An old master', place: 'verge', start: [0, 4], sudden: true,
      groups: [{ who: [['master wizard', 0, -7]] }],
      aim: { feel: 'Stretched', most: 'react', beside: 'habit' },
      guess: { looks: 4, hard: 3, fun: 4, choice: 'He sees what you queue and wards against it before it lands. Queue one thing and throw another, or hit him with more than he can ward.', why: 'The scripted wizard at the player\'s level won 10 of 12, went down 7 times and lost 1.7 health bars, the most of the four, in 104 s. One with perfect aim lost half a bar in 24 s. Most guesses before this one were a step too hard, so 3 and not 4.' },
    },
  ],
};
