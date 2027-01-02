import { describe, expect, it } from 'vitest';
import { createWorld } from '@wizard-sim/sim';
import { setOpt } from '../src/dev-options';
import { TRIAL, indoorWay, lampSpot } from '../src/view3d/indoor-light';

describe('the light on trial indoors', () => {
  it('leaves the barrow\'s fights as they were, and is on in the room to try it in', () => {
    const at = (checkpoint?: string, room: 'barrow' | 'practice' = 'barrow') => indoorWay(createWorld(1, 1, { room, checkpoint }));
    expect(at()).toBeUndefined(); expect(at('hall')).toBeUndefined(); expect(at('light')).toBe('lamps');
    setOpt('indoorlight', 'cascades');
    expect(at('light')).toBe('cascades'); expect(at('hall')).toBe('cascades'); expect(at(undefined, 'practice')).toBeUndefined();
    setOpt('indoorlight', null);
    // what is pressed in the room stays there
    TRIAL.way = 'cascades'; expect(at('light')).toBe('cascades'); expect(at('hall')).toBeUndefined(); TRIAL.way = undefined;
  });
  it('puts each lamp on a free spot', () => {
    const w = createWorld(1, 1, { room: 'barrow', checkpoint: 'light' }), at = (x: number, y: number): void => { for (let k = 0; k < 4; k++) { const s = lampSpot(w, x, y); expect(s).toBeDefined(); TRIAL.lamps.push({ x: s![0], y: s![1], color: 0 }); } };
    at(5, -5); at(18.5, -8);   // (in the open, and against the hall's east wall)
    for (const [k, l] of TRIAL.lamps.entries()) { expect(l.x).toBeLessThan(19); for (const m of TRIAL.lamps.slice(0, k)) expect(Math.hypot(l.x - m.x, l.y - m.y)).toBeGreaterThan(0.9); }
    TRIAL.lamps.length = 0;
  });
});
