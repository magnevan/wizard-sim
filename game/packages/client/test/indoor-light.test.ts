import { describe, expect, it } from 'vitest';
import { createWorld } from '@wizard-sim/sim';
import { setOpt } from '../src/dev-options';
import { indoorWay } from '../src/view3d/indoor-light';

describe('the light on trial indoors', () => {
  it('leaves the barrow\'s fights as they were, and is on in the room to try it in', () => {
    const at = (checkpoint?: string, room: 'barrow' | 'practice' = 'barrow') => indoorWay(createWorld(1, 1, { room, checkpoint }));
    expect(at()).toBeUndefined(); expect(at('hall')).toBeUndefined(); expect(at('light')).toBe('lamps');
    setOpt('indoorlight', 'cascades');
    expect(at('light')).toBe('cascades'); expect(at('hall')).toBe('cascades'); expect(at(undefined, 'practice')).toBeUndefined();
    setOpt('indoorlight', null);
  });
});
