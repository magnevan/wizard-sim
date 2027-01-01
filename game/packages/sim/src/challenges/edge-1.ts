import type { Challenge, Foe, Foes, Group, Guess, Round } from './challenge';

const near = (n: number): number => Math.round(n * 10) / 10;
/** `n` of a kind, up to `row` in a line across the field, `gap` u apart and `deep` u between lines, the first line at `y`. */
const lines = (who: Foe, n: number, y: number, row: number, gap: number, deep = 1.4): Foes[] => Array.from({ length: n }, (_, k): Foes => {
  const r = Math.floor(k / row), here = Math.min(row, n - r * row);
  return [who, near(((k % row) - (here - 1) / 2) * gap), near(y - r * deep)];
});
/** `n` of a kind on an arc `r` u from where the wizards begin, a sixth of a turn to either side of straight ahead. */
const arc = (who: Foe, n: number, r: number): Foes[] => Array.from({ length: n }, (_, k): Foes => {
  const a = n === 1 ? 0 : ((k / (n - 1)) * 2 - 1) * (Math.PI / 3);
  return [who, near(Math.sin(a) * r * 1.15), near(4 - Math.cos(a) * r)];
});
/** `n` of a kind walking in from one side, `gap` u apart. */
const file = (who: Foe, n: number, x: number, gap: number): Foes[] => Array.from({ length: n }, (_, k): Foes => [who, x, near((k - (n - 1) / 2) * gap)]);

/** One kind of fight in rising steps, no longer offered. `hard`: the guess for each. why: design/2027-01-01-a-fight-one-spell-solves */
const kind = (of: string, id: string, hard: readonly number[], guess: Pick<Guess, 'choice' | 'why'>, steps: readonly (readonly Group[])[]): Challenge[] => steps.map((groups, k) => ({
  id: `${id}-${k + 1}`, name: `${of}, step ${k + 1}`, place: 'verge', start: [0, 4], sudden: true, groups, step: { of, n: k + 1, ...(k === 2 ? { first: true } : {}), rest: true },
  guess: { looks: Math.min(5, hard[k] + 1), hard: hard[k], fun: hard[k] === 5 ? 2 : 3, ...guess },
}));

const CROWD = kind('A goblin crowd', 'edge-crowd', [1, 2, 2, 3, 4, 4], { choice: 'Spend everything on the first big burst, or keep a Blink and runes for those it leaves standing.', why: 'The user cleared a crowd of 15 with one burst and called it trivial, so the edge should lie at step 5 or 6. The scripted wizard at their level is worse at crowds: it wins the first three steps mostly, and later ones a quarter of the time.' },
  ([[18, 3, 1], [24, 4, 2], [29, 6, 3], [33, 8, 4], [36, 9, 7], [36, 12, 12]] as const).map(([goblins, shields, brutes]) => [{ who: [...lines('shieldbearer', shields, -8.5, 14, 2.2), ...lines('goblin', goblins, -10.2, 14, 2), ...lines('brute', brutes, -14.4, 12, 2.6)] }]));

const BOWS = kind('A host of bows', 'edge-bows', [2, 2, 3, 4, 4, 5], { choice: 'Go for one end of the arc and roll it up, or stay behind a wall and let them come nearer.', why: 'Six bows were rated 2 for hard on open turf. Each arrow hurts little, so this should get hard slowly and stay fair. The scripted wizard wins the first four steps mostly and the last two a third of the time. The edge should lie at step 5.' },
  ([[12, 5], [17, 6], [23, 8], [30, 10], [40, 10], [50, 10]] as const).map(([bows, goblins]) => [{ who: [...arc('goblin', goblins, 13), ...arc('archer', Math.min(bows, 17), 17), ...arc('archer', Math.max(0, Math.min(bows - 17, 17)), 18.6), ...arc('archer', Math.max(0, bows - 34), 15.4)] }]));

const KNIGHTS = kind('Dead knights', 'edge-knights', [2, 3, 4, 4, 5, 5], { choice: 'Break the skeletons first and dodge the knights meanwhile, or put all you have into a knight before he charges.', why: 'The user calls their charge threatening, and never rated them. The scripted wizard wins step 1 always, step 2 mostly and step 3 a third of the time. The edge should lie at step 3, and this is the kind that should feel unfair first.' },
  [1, 2, 3, 4, 6, 8].map((n) => [{ who: [...lines('dead knight', n, -12, 8, 4), ...lines('skeleton', 3 * n, -9, 12, 2.4)] }]));

const WAVES = kind('Four waves', 'edge-waves', [2, 3, 3, 4, 4, 5], { choice: 'Finish those before you, or save your best runes for the next, who come 12 s after the last at the latest.', why: 'The user said that waves, met with runes spent, would be harder than groups that come at once. The scripted wizard wins the first four steps mostly and the last seldom. The edge should lie at step 4 or 5.' },
  ([[3, 1, 1], [4, 2, 1], [5, 2, 1], [6, 3, 1], [7, 3, 2], [9, 4, 2]] as const).map(([g, a, b]) => [
    { who: [...lines('goblin', g, -10.5, 9, 2.4), ...lines('brute', b, -12.5, 2, 4), ...lines('archer', a, -14, 4, 6)] },
    ...[1, 2, 3].map((q): Group => { const side = q % 2 ? 1 : -1; return { at: 12 * q, who: [...file('goblin', g, 23 * side, 2), ...file('brute', b, 24.5 * side, 4), ...file('archer', a, 26 * side, 5)] }; }),
  ]));

/**
 * Four kinds of fight, each in six steps with more enemies in each, to find the hardest one a player can win. The ground, the start
 * and the kinds of enemy stay the same; the crowd's later steps have more of the strong among them. The room offers the next step by how the last one went (client challenge-steps.ts).
 * The names say the step, unlike those of other fights: the player climbs on purpose.
 * why: design/2026-12-31-find-the-edge-in-steps
 */
export const EDGE_1: Round = { made: '2026-12-31', by: 'Claude', fights: [...CROWD, ...BOWS, ...KNIGHTS, ...WAVES] };
