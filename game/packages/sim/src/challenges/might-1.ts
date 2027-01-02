import type { Foe, Foes, Round } from './challenge';

/** `n` of a kind side by side about x, y, `gap` u apart; `down`: one below the other instead. */
const row = (who: Foe, n: number, x: number, y: number, gap: number, down = false): Foes[] => Array.from({ length: n }, (_, k): Foes => { const d = Math.round((k - (n - 1) / 2) * gap * 10) / 10; return down ? [who, x, y + d] : [who, x + d, y]; });

/** Ground that makes whoever stands on it stronger: once in the open before a wall one could stand behind, and once on the move. why: design/2027-01-01-a-ring-that-makes-you-stronger */
export const MIGHT_1: Round = {
  made: '2027-01-01', by: 'Claude',
  fights: [
    {
      id: 'the-bright-ring', name: 'The bright ring', place: 'verge', start: [0, 7], sudden: true, twist: 'might', might: { at: [[0, -1]] },
      rocks: [[-8, 4.5, -2, 4.5], [2, 4.5, 8, 4.5]],
      rule: 'While you stand in the bright ring, your spells and blows hit two and a half times as hard. Arrows stop at the two walls behind it.',
      groups: [
        { who: [...row('archer', 2, 0, -11, 16), ...row('shieldbearer', 2, 0, -8, 4), ...row('goblin', 5, 0, -9.5, 2)] },
        { at: 14, who: [['brute', -24, 1], ...row('goblin', 4, -26, 1, 1.5, true)] },
        { at: 26, who: [['brute', 26, 1], ...row('archer', 2, 28, 0, 4, true), ...row('skeleton', 3, 24, 1, 1.5, true)] },
        { at: 40, who: [['dead knight', 0, -20], ...row('skeleton', 4, 0, -21, 3)] },
      ],
      aim: { feel: 'Powerful', most: 'far', beside: 'room' },
      guess: { looks: 3, hard: 3, fun: 4, choice: 'Stand in the ring for the harm, where every bow sees you, or behind a wall without it.', why: "The scripted wizard at the player's level won 11 of 12 for about 1.0 health bar both when it went for the ring and when it ignored it, but without it took half as long again. So the ring is a choice and not a must." },
    },
    {
      id: 'the-ring-moves-on', name: 'The ring moves on', place: 'verge', start: [0, 5], sudden: true, twist: 'might', might: { at: [[0, 4], [8, -3], [-8, -3]], stays: 12 },
      rule: 'While you stand in the bright ring, your spells and blows hit two and a half times as hard. Every 12 seconds it goes on to another place, and shows you where 4 seconds before.',
      groups: [
        { who: [...row('goblin', 8, 0, -12, 1.5), ...row('shieldbearer', 2, 0, -10, 3)] },
        { at: 11, who: [...row('skeleton', 4, 31, -3, 1.5, true), ['brute', 31, -7]] },
        { at: 24, who: [...row('goblin', 4, -31, -2, 1.5, true), ['brute', -31, -6], ...row('archer', 2, -31, 3, 2, true)] },
        { at: 38, who: [['dead knight', 0, -20], ...row('skeleton', 4, 0, -21, 3), ...row('archer', 2, 0, -21, 14)] },
      ],
      aim: { feel: 'Tested', most: 'close', beside: 'room' },
      guess: { looks: 3, hard: 3, fun: 4, choice: 'Go with the ring through those who come, or fight where you are without it.', why: "The scripted wizard at the player's level won 9 of 12 for 0.9 health bars in 68 s when it went after the ring, and 12 of 12 for 0.8 in 109 s when it ignored it. Going after it is the faster and riskier way, unless the way there is picked well, which is what a player does better." },
    },
  ],
};
