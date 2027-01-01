/**
 * The same kind of fight in rising steps (sim challenges/edge-1.ts), to find the hardest one a player can win: up after a win, down
 * after a loss, two steps at a time until there has been one of each, then between them.
 * why: design/2026-12-31-find-the-edge-in-steps
 */
import type { Challenge } from '@wizard-sim/sim';
import { setupOf, type FightRating } from './challenge-run';

export interface Kind { of: string; steps: readonly Challenge[] }

/** The kinds among these fights, each with its steps in order. */
export function kindsOf(fights: readonly Challenge[]): Kind[] {
  const names = [...new Set(fights.flatMap((f) => (f.step ? [f.step.of] : [])))];
  return names.map((of) => ({ of, steps: fights.filter((f) => f.step?.of === of).sort((a, b) => a.step!.n - b.step!.n) }));
}

/** Won once is won, however many goes it took. Undefined: not fought to its end by these rules (`trial`: a trial's id, '' for today's) and without cheats. */
export function wentAt(all: readonly FightRating[], f: Challenge, players = 1, trial = ''): 'won' | 'lost' | undefined {
  const ends = all.filter((r) => r.id === f.id && r.setup === setupOf(f) && r.players === players && !r.cheats && (r.trial ?? '') === trial).map((r) => r.end);
  return ends.includes('won') ? 'won' : ends.includes('lost') ? 'lost' : undefined;
}

/** Where the edge is known to be: `won` the hardest step won, `lost` the easiest one above it that was lost (0: none yet). `next` is null once nothing lies between them. */
export function climb(all: readonly FightRating[], { steps }: Kind, players = 1, trial = ''): { won: number; lost: number; next: Challenge | null } {
  const ends = steps.map((f) => wentAt(all, f, players, trial)), top = steps.length;
  const won = ends.lastIndexOf('won') + 1, lost = ends.indexOf('lost', won) + 1;
  const first = Math.max(1, steps.findIndex((f) => f.step!.first) + 1);
  const n = won && lost ? Math.floor((won + lost) / 2) : won ? Math.min(top, won + 2) : lost ? Math.max(1, lost - 2) : first;
  return { won, lost, next: n === won || n === lost ? null : steps[n - 1] };
}

/** What is known of a kind so far, in a line. */
export function climbText(all: readonly FightRating[], kind: Kind, players = 1, trial = ''): string {
  const { won, lost, next } = climb(all, kind, players, trial);
  if (!won && !lost) return 'not fought yet';
  if (next) return won && lost ? `won step ${won}, lost step ${lost}` : won ? `won step ${won}` : `lost step ${lost}`;
  return won && lost ? `your edge: step ${won} is won, step ${lost} is not` : won ? 'won to the last step' : 'lost from the first step';
}

/** A kind laid to rest is offered by nobody, though any step of it can be picked. */
export const offered = ({ steps }: Kind): boolean => !steps[0].step!.rest;

/** The step to offer next: of the kind just fought until its edge is found, then of the next kind among `fights`. */
export function nextStep(all: readonly FightRating[], fights: readonly Challenge[], last: Kind | undefined, players = 1, trial = ''): Challenge | undefined {
  const kinds = kindsOf(fights).filter(offered), at = kinds.findIndex((k) => k.of === last?.of), turn = [...(last && offered(last) ? [last] : []), ...kinds.slice(at + 1), ...kinds.slice(0, Math.max(0, at))];
  for (const k of turn) { const { next } = climb(all, k, players, trial); if (next) return next; }
  return undefined;
}
