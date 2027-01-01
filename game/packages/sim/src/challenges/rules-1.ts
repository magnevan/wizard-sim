import type { Foe, Foes, Round } from './challenge';

/** `n` of a kind side by side, `gap` u apart, the middle one at x, y; `up`: one behind the other up the screen instead, for who walks in from a side. */
const row = (who: Foe, n: number, x: number, y: number, gap: number, up = false): Foes[] => Array.from({ length: n }, (_, k): Foes => { const o = Math.round((k - (n - 1) / 2) * gap * 10) / 10; return up ? [who, x, y + o] : [who, x + o, y]; });

/**
 * Six fights with a rule of their own each (twists.ts), for the same reason: to keep away, run circles and burst the ball is not the
 * answer, or not all of it. why: design/2027-01-01-six-fights-with-a-rule-of-their-own
 */
export const RULES_1: Round = {
  made: '2027-01-01', by: 'Claude', fights: [
    {
      id: 'powder-runners', name: 'Powder runners', place: 'crossroads', start: [0, 4], sudden: true, twist: 'kegs',
      rule: 'Goblins with a keg run faster than you. Killed or close to you, the keg goes off, on goblins too.',
      groups: [
        { who: [...row('goblin', 7, 0, -10, 1.3), ...row('goblin', 6, 0, -12, 1.3), ['powder goblin', -3, -14], ['powder goblin', 3, -14]] },
        { at: 8, who: [...row('powder goblin', 2, -24, 4, 5, true), ...row('goblin', 5, -26, 4, 1.3, true)] },
        { at: 17, who: [...row('powder goblin', 2, 24, 0, 5, true), ...row('goblin', 5, 26, 0, 1.3, true), ...row('archer', 2, 28, 0, 4, true)] },
        { at: 27, who: [['powder goblin', -24, 1], ['powder goblin', 24, -4], ['powder goblin', -24, 6], ['powder goblin', 24, 5], ...row('goblin', 5, 26, 0, 1.3, true), ...row('goblin', 5, -26, 4, 1.3, true)] },
      ],
      aim: { feel: 'Clever', most: 'react', beside: 'close' },
      guess: { looks: 3, hard: 3, fun: 4, choice: 'Shoot a keg while the others run beside it, or save a spell to stop the ones that come straight at you.', why: 'Kegs run faster than a wizard, so distance alone doesn\'t help. The script at the player\'s level won 22 of 32 for 1.3 health bars; the player has found such losses easier than it does.' },
    },
    {
      id: 'bone-callers', name: 'Two callers', place: 'verge', start: [0, 0], twist: 'bones', sudden: true,
      rule: 'The necromancers call the dead up again where they fell. With the last of them gone, every one of their dead drops.',
      groups: [{ who: [['necromancer', -15, -5], ['necromancer', 15, -5], ...row('skeleton', 3, -12, -4, 1.4, true), ...row('skeleton', 3, 12, -4, 1.4, true), ...row('archer', 2, 0, -13, 5)] }],
      aim: { feel: 'Tested', most: 'grows', beside: 'habit' },
      guess: { looks: 3, hard: 3, fun: 4, choice: 'Go through the dead at one caller and then the other, or keep beating the dead where they can\'t be called for a while.', why: 'Fighting whoever is nearest never ends. The script won 24 of 32 for 1.4 health bars. The callers stand far apart, so one Blink doesn\'t settle it.' },
    },
    {
      id: 'hold-the-stone', name: 'Hold the stone', place: 'crossroads', start: [0, 3], twist: 'stone', sudden: true, rocks: [[-0.3, 0, 0.3, 0]],
      rule: 'Stand near the stone to charge it, 30 seconds in all; your runes come back twice as fast there. Then it beats everybody. They keep coming until it does.',
      groups: [
        { who: [...row('goblin', 6, 0, -12, 1.3)] },
        { at: 6, who: [...row('goblin', 4, -24, 3, 1.3, true), ...row('archer', 2, -27, 3, 4, true)] },
        { at: 13, who: [...row('goblin', 4, 24, 0, 1.3, true), ['brute', 25, -3]] },
        { at: 21, who: [...row('goblin', 4, -24, 3, 1.3, true), ...row('fire pots', 2, 26, 0, 4, true)] },
      ],
      aim: { feel: 'Stretched', most: 'room', beside: 'close' },
      guess: { looks: 2, hard: 4, fun: 4, choice: 'Stand there and take it for the runes, or leave the ring to breathe while more of them come.', why: 'The one where running away costs something every second. The script won 23 of 32 for 1.3 health bars.' },
    },
    {
      id: 'closing-hedge', name: 'The closing hedge', place: 'crossroads', start: [0, 5], twist: 'hedge', sudden: true,
      rule: 'The thorns close in as long as the shaman stands. Fire burns a way through them, and it grows shut again.',
      groups: [{ who: [['shaman', 0, -10.5], ...row('shieldbearer', 3, 0, -8, 2.6), ...row('goblin', 7, 0, -6, 1.3), ...row('archer', 2, -6.5, -7.5, 2.4), ...row('archer', 2, 6.5, -7.5, 2.4), ['brute', -7, -4]] }],
      aim: { feel: 'Stretched', most: 'room', beside: 'habit' },
      guess: { looks: 4, hard: 3, fun: 4, choice: 'Break through to the shaman while there is room, or burn a way out and fight from outside.', why: 'The ring is wide at first, and the shaman stands behind everybody. The script won 26 of 32 for 0.8 health bars.' },
    },
    {
      id: 'runes-on-the-ground', name: 'Runes where they fall', place: 'verge', start: [0, 4], twist: 'motes', sudden: true, roams: true,
      rule: 'Your runes hardly come back by themselves. Whoever falls leaves some on the ground for 12 seconds: go and fetch them.',
      groups: [
        { who: [...row('goblin', 6, 0, -9, 1.3), ...row('skeleton', 3, 0, -11, 1.6)] },
        { at: 9, left: 3, who: [...row('goblin', 4, 24, 0, 1.3, true), ...row('archer', 2, 26, 0, 4, true)] },
        { at: 20, left: 3, who: [...row('skeleton', 4, -24, 0, 1.6, true), ['brute', -26, 0]] },
      ],
      aim: { feel: 'Clever', most: 'habit', beside: 'close' },
      guess: { looks: 2, hard: 2, fun: 3, choice: 'Spend big and go in to fetch, or make each rune last and stay away.', why: 'The groups come one at a time, and who fights close hardly notices the rule. The script won 32 of 32 for 0.6 health bars. Whether fetching is fun or a chore is what this fight is to tell.' },
    },
    {
      id: 'volleys', name: 'Volleys', place: 'crossroads', start: [0, 5], twist: 'volleys', sudden: true, roams: true,
      rule: 'The archers shoot together, high up, at the marked ground: where you are going, all round you, or where you stand.',
      groups: [
        { who: [...row('archer', 5, 0, -12, 3), ...row('goblin', 6, 0, -8, 1.4)] },
        { at: 10, who: [...row('skeleton', 4, -24, 2, 1.6, true)] },
        { at: 18, who: [...row('skeleton', 4, 24, 2, 1.6, true), ...row('archer', 2, 26, -4, 3, true)] },
      ],
      aim: { feel: 'Tested', most: 'escape', beside: 'far' },
      guess: { looks: 3, hard: 2, fun: 3, choice: 'Get in among the archers, or stay and read the marks.', why: 'All the marks can be seen for 1.3 s and none follow you. The script won 31 of 32 for 0.7 health bars.' },
    },
  ],
};
