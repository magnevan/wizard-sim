import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHALLENGES, PLACES, ROUNDS } from '@wizard-sim/sim';
import { FOE_ARCH } from '../../sim/src/challenge';
// @ts-expect-error a plain script
import { PLAYER_TAGS, fightLog } from '../../../tools/challenges/fight-log.mjs';
// @ts-expect-error a plain script
import { load } from '../../../../tools/docs-check/decisions.mjs';

const f = CHALLENGES.find((c) => c.id === 'two-stones')!, made = ROUNDS.find((r) => r.fights.includes(f))!;
const change = (id: string, tags: string[], at: string) => ({ id, line: id, tags, at, commit: id });
type Entry = { kind: string; at: string; since?: { id: string }[]; change?: { id: string } };

describe('the log of a made fight', () => {
  const changes = [change('bows', ['archer'], '2026-12-29T10:00:00Z'), change('bees', ['beekeeper'], '2026-12-29T11:00:00Z'), change('regen', ['runes'], '2026-12-30T10:00:00Z')];
  const rating = { id: f.id, at: '2026-12-29T12:00:00Z', commit: 'abc' };

  it('holds the changes that touch the fight, in order, and what came after a rating', () => {
    const log: Entry[] = fightLog(f, made, { ratings: [rating, { ...rating, id: 'the-lane' }], notes: [{ fight: f.id, at: '2026-12-31', words: '' }], changes });
    expect(log.map((e) => e.change?.id ?? e.kind)).toEqual(['made', 'bows', 'rating', 'regen', 'note']);
    expect(log[2].since!.map((c) => c.id)).toEqual(['regen']);
    expect(log[4].since).toEqual([]);
  });

  it('goes by the build a rating was made on, also when the change was out by then', () => {
    const log: Entry[] = fightLog(f, made, { ratings: [rating], changes, has: () => false });
    expect(log.find((e) => e.kind === 'rating')!.since!.map((c) => c.id)).toEqual(['bows', 'regen']);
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
