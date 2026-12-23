import { describe, expect, test } from 'vitest';
import { DRUM_PHASE, DS, SILENCE, T, createWorld, silence } from '../src';

describe('the armillary’s silence', () => {
  const at = (s: number, entered = 1) => {
    const w = createWorld(1, 1, { room: 'opening' });
    w.drum!.state[DS.phase] = s > 20 ? DRUM_PHASE.done : DRUM_PHASE.split; w.drum!.state[DS.entered] = entered; w.drum!.state[DS.split] = T(s);
    return silence(w);
  };
  test('one second, shortly after a drum someone played stops', () => {
    expect([at(SILENCE.at - 0.5), at(SILENCE.at + 0.5), at(SILENCE.at + SILENCE.for), at(60)]).toEqual([0, 1, 2, 2]);
  });
  test('none for a yard nobody played', () => expect(at(SILENCE.at + 0.5, 0)).toBe(0));
});
