// The opening's save: a party that starts at one of its checkpoints is told to be at that one, and playing on never takes it back.
import { describe, expect, it } from 'vitest';
import { MODES, NO_INPUT, createWorld, step } from '../src';

const all = MODES.opening.checkpoints!.map((c) => c.id), at = (checkpoint: string, seats = 1) => createWorld(3, seats, { room: 'opening', checkpoint });

describe('how far a party has come in the opening', () => {
  for (const id of all.filter((c) => c !== 'start' && c !== 'freeplay')) it(id, () => {
    const w = at(id), told: (string | undefined)[] = [];
    for (let t = 0; t < 240; t++) { step(w, [NO_INPUT]); if (t % 60 === 59) told.push(w.mode.reached!(w)); }
    expect(new Set(told)).toEqual(new Set([id]));
  });
  it('is nothing at the start, and in free play', () => {
    for (const id of ['start', 'freeplay']) { const w = at(id); for (let t = 0; t < 120; t++) step(w, [NO_INPUT]); expect([id, w.mode.reached!(w)]).toEqual([id, undefined]); }
  });
});
