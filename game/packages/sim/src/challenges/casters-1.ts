import type { Foe, Foes, Round } from './challenge';

/** `n` of a kind side by side about x, y, `gap` u apart. */
const row = (who: Foe, n: number, x: number, y: number, gap: number): Foes[] => Array.from({ length: n }, (_, k): Foes => [who, Math.round((x + (k - (n - 1) / 2) * gap) * 10) / 10, y]);

/** A fight for each job a caster has (sim trades.ts), by the rules "New combat". By today's rules the priests and the necromancer in them only shoot. why: design/2027-01-01-a-job-for-each-caster */
export const CASTERS_1: Round = {
  made: '2027-01-01', by: 'Claude',
  fights: [
    {
      id: 'walls-of-fire', name: 'Walls of fire', place: 'verge', start: [0, 4], sudden: true,
      groups: [{ who: [['brute', 0, -10.5], ...row('goblin', 8, 0, -12, 1.7), ['shaman', -5, -14, 'fire'], ['shaman', 5, -14, 'fire']] }],
      aim: { feel: 'Tested', most: 'escape', beside: 'react' },
      guess: { looks: 3, hard: 3, fun: 4, choice: 'Turn when the ground cracks ahead of you, blink over the fire, or go for the two behind it first.', why: 'The scripted wizard at the player\'s level won 8 of 8 for 0.3 of a health bar, and 0.2 with the casters as they were. The brute and the goblins are easy by themselves, so the question is whether the walls make running a worse answer.' },
    },
    {
      id: 'frost-and-glass', name: 'Frost and glass', place: 'verge', start: [0, 4], sudden: true,
      groups: [{ who: [...row('archer', 4, 0, -12, 3), ...row('goblin', 4, 0, -10, 2.5), ['shaman', -3, -14.5, 'shield'], ['shaman', 4, -14, 'cold']] }],
      aim: { feel: 'Clever', most: 'room', beside: 'far' },
      guess: { looks: 4, hard: 4, fun: 3, choice: 'Round the glass to the one who walks it, or beat it down, while the frost is after you.', why: 'The scripted wizard won 8 of 8 for 0.7 of a health bar, and 0.4 with the casters as they were. Archers you can\'t hit from where you stand may feel slow, so fun 3.' },
    },
    {
      id: 'who-heals-whom', name: 'Two bruisers and a healer', place: 'verge', start: [0, 4], sudden: true,
      groups: [{ who: [...row('cult bruiser', 2, 0, -10.5, 5), ...row('cultist', 4, 0, -12.5, 3), ['cult priest', -2.5, -15, 'life'], ['cult priest', 4, -15, 'fire']] }],
      aim: { feel: 'Clever', most: 'helped', beside: 'close' },
      guess: { looks: 3, hard: 3, fun: 4, choice: 'The healer first, or a bruiser faster than he is mended, or into the beam yourself.', why: 'The scripted wizard won 8 of 8 for 0.5 of a health bar, and 0.1 with the casters as they were.' },
    },
    {
      id: 'the-gravedigger', name: 'The gravedigger', place: 'verge', start: [0, 4], sudden: true,
      groups: [{ who: [['dead knight', 0, -11], ...row('skeleton', 5, 0, -13, 2.5), ['necromancer', 1.2, -14.8]] }],
      aim: { feel: 'Clever', most: 'helped', beside: 'close' },
      guess: { looks: 4, hard: 4, fun: 4, choice: 'Through the dead to the one who calls them, or keep knocking them down where they stand.', why: 'The scripted wizard won 7 of 8 for 1.2 health bars, and 8 of 8 for 0.8 with a necromancer who only shoots. A player who sees the light from his lantern to the bones goes for him sooner than it does.' },
    },
  ],
};
