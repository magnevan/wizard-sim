import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHALLENGES, PLACES, ROUNDS } from '@wizard-sim/sim';
import { FOE_ARCH } from '../../sim/src/challenge-sizes';
import { PLAYER_TAGS, fightLog, together, type FightChange, type KeptRating } from '../src/fight-log';
// @ts-expect-error a plain script
import { load } from '../../../../tools/docs-check/decisions.mjs';

const f = CHALLENGES.find((c) => c.id === 'two-stones')!, made = ROUNDS.find((r) => r.fights.includes(f))!;
const change = (id: string, tags: string[], at: string): FightChange => ({ id, line: id, tags, at, commit: id });

describe('the log of a made fight', () => {
  const changes = [change('bows', ['archer'], '2026-12-29T10:00:00Z'), change('bees', ['beekeeper'], '2026-12-29T11:00:00Z'), change('regen', ['runes'], '2026-12-30T10:00:00Z')];
  const rating = { id: f.id, at: '2026-12-29T12:00:00Z', commit: 'abc' } as KeptRating;

  it('holds the changes that touch the fight, in order, and what came after a rating', () => {
    const log = fightLog(f, made, { ratings: [rating, { ...rating, id: 'the-lane' }], notes: [{ fight: f.id, at: '2026-12-31', by: 'x', words: '' }], changes }), since = (k: number) => { const e = log[k]; return 'since' in e ? e.since.map((c) => c.id) : null; };
    expect(log.map((e) => (e.kind === 'change' ? e.change.id : e.kind))).toEqual(['made', 'bows', 'rating', 'regen', 'note']);
    expect(since(2)).toEqual(['regen']);
    expect(since(4)).toEqual([]);
  });

  it('goes by the build a rating was made on, also when the change was out by then', () => {
    const rated = fightLog(f, made, { ratings: [rating], changes, has: () => false }).find((e) => e.kind === 'rating')!;
    expect(rated.since.map((c) => c.id)).toEqual(['bows', 'regen']);
  });

  it('goes by the time of the build where nobody can say what it had', () => {
    const rated = fightLog(f, made, { ratings: [{ ...rating, built: '2026-12-29T09:00:00Z' }], changes }).find((e) => e.kind === 'rating')!;
    expect(rated.since.map((c) => c.id)).toEqual(['bows', 'regen']);
  });

  it('takes a rating that is both in the repo and on this machine once', () => {
    expect(together([{ report: 'a', n: 1 }, { n: 2 }, { report: 'b', n: 3 }], [{ report: 'a', n: 4 }]).map((x) => x.n)).toEqual([2, 3, 4]);
    expect(together<{ report: string; built?: string }>([{ report: 'a', built: 'x' }], [{ report: 'a' }])).toEqual([{ report: 'a', built: 'x' }]);
  });

  it('knows every tag of the decision records, and every fight that has a note', () => {
    const ids = CHALLENGES.map((c) => c.id), known = new Set(['rocks', ...PLAYER_TAGS, ...Object.keys(FOE_ARCH), ...Object.keys(PLACES), ...ids]);
    const { records } = load(join(__dirname, '../../../..')) as { records: { id: string; fights?: string | string[] }[] };
    const tagged = records.filter((r) => r.fights);
    expect(tagged.length).toBeGreaterThan(0);
    expect(tagged.flatMap((r) => [r.fights!].flat().filter((t) => !known.has(t)).map((t) => `${r.id}: ${t}`))).toEqual([]);
    const notes: { fight: string; at: string; by: string; words: string }[] = JSON.parse(readFileSync(join(__dirname, '../../../tools/challenges/notes.json'), 'utf8'));
    expect(notes.filter((n) => !ids.includes(n.fight) || Number.isNaN(Date.parse(n.at)) || !n.by || !n.words)).toEqual([]);
  });
});
