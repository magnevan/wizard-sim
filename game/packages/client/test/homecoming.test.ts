// The way back to the graduation court as seen (view3d/homecoming.ts, letter.ts): its lamps are the map's own, nothing is asked of anybody on it, and the letter is to be read at one's own lantern.
import { describe, expect, it } from 'vitest';
import { HOME, RS, byRing, createWorld, lanternAt, step, NO_INPUT, type World } from '@wizard-sim/sim';
import { courtPrompt } from '../src/court-text';
import { letterOpen } from '../src/letter';
import { roomView, type BannerKit } from '../src/room-views';
import { LETTER, lampLevel } from '../src/view3d/homecoming';
import opening from '../src/world/kit-opening.json';

const won = (n = 1): World => createWorld(5, n, { room: 'opening', checkpoint: 'end' });
const run = (w: World, s: number): void => { for (let t = 0; t < s * 60; t++) step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); };

describe('the way back', () => {
  it('has a lamp of the map at each place it lights, but for the passage, whose lanterns are its walls own', () => {
    const w = won(), lamps = (opening.instances as { p: string; x: number; y: number }[]).filter((i) => i.p.includes('lamp'));
    HOME.lamps.forEach((g, k) => {
      if (k >= 1 && k <= 8) return;
      for (const at of g) {
        const [x, y] = byRing(w, at);
        expect(Math.min(...lamps.map((l) => Math.hypot(l.x - 373 - x, l.y - 233 - y))), `group ${k}`).toBeLessThan(0.6);
      }
    });
  });

  it('catches brighter than it burns, and ends steady', () => {
    expect(lampLevel(-1)).toBe(0);
    expect(Math.max(...[0.2, 0.3, 0.4, 0.5].map(lampLevel))).toBeGreaterThan(1.2);
    expect(lampLevel(9)).toBe(1);
  });

  it('asks nothing of anybody', () => {
    const w = won(), said: unknown[] = [];
    run(w, 1);
    expect(courtPrompt(w, 0)).toBeUndefined();
    roomView(w).banner!({ prompt: (p: unknown) => { said.push(p); }, lesson: () => { said.push('lesson'); }, seat: () => 0 } as unknown as BannerKit, w, 0);
    expect(said).toEqual([undefined]);
    expect(w.ring!.state[RS.over]).toBe(1);
  });

  it('opens a letter for the wizard whose lantern it is, there, and folds it as they walk off', () => {
    const w = won(2), at = lanternAt(w, 0)!;
    [w.bodies.x[0], w.bodies.y[0]] = at;
    run(w, 1);
    expect(letterOpen(w, 0, false)).toBe(false);
    run(w, LETTER.opens);
    expect([letterOpen(w, 0, false), letterOpen(w, 1, false), letterOpen(w, -1, false)]).toEqual([true, false, false]);
    w.bodies.y[0] = at[1] + 5;
    expect([letterOpen(w, 0, true), letterOpen(w, 0, false)]).toEqual([true, false]);
    w.bodies.y[0] = at[1] + 9;
    expect(letterOpen(w, 0, true)).toBe(false);
  });
});
