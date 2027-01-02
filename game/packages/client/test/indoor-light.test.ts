import { describe, expect, it } from 'vitest';
import { CHALLENGES, createWorld } from '@wizard-sim/sim';
import { setOpt } from '../src/dev-options';
import { TUNE, hasPanel, lampSpot, underRoof } from '../src/view3d/indoor-light';
import { PLACES_OF } from '../src/view3d/places';
import { MOODS, SCENE_MOOD } from '../src/world/mood';

describe('the light indoors', () => {
  const barrow = (checkpoint?: string) => createWorld(1, 1, { room: 'barrow', checkpoint }), fights = CHALLENGES.filter((f) => f.look).map((f) => createWorld(1, 1, { room: 'challenge', checkpoint: f.id }));
  it('is in the barrow and in every fight with a place of its own, and nowhere else', () => {
    expect(fights.length).toBeGreaterThan(2);
    for (const w of [barrow(), barrow('hall'), barrow('light'), ...fights]) expect(underRoof(w)).toBe(true);
    expect(underRoof(createWorld(1, 1, { room: 'practice' }))).toBe(false);
  });
  it('has the sun and sky of a mood with lamps, and no point lights beside it for the wizards', () => {
    for (const m of [SCENE_MOOD.barrow, ...Object.values(PLACES_OF).map((p) => p.mood)]) { expect(MOODS[m].lamps, m).toBeGreaterThan(0); expect(MOODS[m].carry, m).toBe(0); }
  });
  it('has its panel in the room to try it in, and in a fight when asked for', () => {
    expect([barrow(), barrow('hall'), barrow('light'), fights[0]].map(hasPanel)).toEqual([false, false, true, false]);
    setOpt('lightpanel', '1'); expect([barrow('hall'), ...fights].map(hasPanel)).toEqual([false, ...fights.map(() => true)]); setOpt('lightpanel', null);
  });
  it('puts each lamp on a free spot', () => {
    const w = barrow('light'), at = (x: number, y: number): void => { for (let k = 0; k < 4; k++) { const s = lampSpot(w, x, y); expect(s).toBeDefined(); TUNE.lamps.push({ x: s![0], y: s![1], color: 0 }); } };
    at(5, -5); at(18.5, -8);   // (in the open, and against the hall's east wall)
    for (const [k, l] of TUNE.lamps.entries()) { expect(l.x).toBeLessThan(19); for (const m of TUNE.lamps.slice(0, k)) expect(Math.hypot(l.x - m.x, l.y - m.y)).toBeGreaterThan(0.9); }
    TUNE.lamps.length = 0;
  });
});
