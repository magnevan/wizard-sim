import { beforeAll, describe, expect, it } from 'vitest';
import { EL, HOLDS, MAX_SEATS, NO_INPUT, SUN_PHASE, createWorld, loadRoom, markerOf, moment, step, sunNow, type World } from '@wizard-sim/sim';
import { sunPrompt } from '../src/sun-text';

beforeAll(async () => { await loadRoom('pit'); });
const none = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
/** What is asked of seat 0 over `s` seconds beside the pit, in order, with or without Shield. */
function asked(checkpoint: string, s: number, shield: boolean): { heads: string[]; w: World } {
  const w = createWorld(3, 1, { room: 'pit', checkpoint }), p = markerOf(w.def, 'pit')!, heads: string[] = [];
  let was: string | undefined;
  if (!shield) w.cheats.runes[EL.shield - 1] = -9;
  for (let t = 0; t < s * 60; t++) {
    w.bodies.hp[0] = w.bodies.maxHp[0]; w.bodies.x[0] = p.x + 13; w.bodies.y[0] = p.y;
    step(w, none); const h = sunPrompt(w, 0)?.head; if (h && h !== was) heads.push(h); was = h;
    if (sunNow(w)!.holds === HOLDS.on && !moment(w)) expect(!!h && h.includes('between him')).toBe(shield);
  }
  return { heads, w };
}

describe('what the pit asks', () => {
  it('says first what the light does, then how to block it, to one who has a Shield', () => {
    const { heads, w } = asked('start', 30, true); expect(sunNow(w)!.phase).toBe(SUN_PHASE.light);
    expect(heads).toEqual([expect.stringMatching(/Break the mirrors/), expect.stringMatching(/between a mirror and him/)]);
    expect(asked('start', 30, false).heads).toEqual([expect.stringMatching(/Break the mirrors/)]);
  });
  it('and at the edge how to take the pit\'s light from him, whenever he holds it', () => {
    expect(asked('edge', 40, true).heads.filter((h) => /between him/.test(h)).length).toBeGreaterThan(1);
  });
});
