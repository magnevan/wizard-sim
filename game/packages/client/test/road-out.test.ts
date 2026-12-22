// The road out of the infirmary (view3d/road-out.ts, infirmary-text.ts): lamps dark until the well is free, then one
// after another; the guard's two lines, beside him only, where the compiled scene has him.
import { describe, expect, it } from 'vitest';
import { createWorld, infirmaryWell, NO_INPUT, step, type World, captionNow, standAt } from '@wizard-sim/sim';
import { IS } from '../../sim/src/infirmary';
import { GUARD_GO, GUARD_WAIT, guardPrompt } from '../src/infirmary-text';
import { roadLampLevel, syncRoadOut } from '../src/view3d/road-out';
import { ROAD_GLASS, roadLamp } from '../src/world/kit-lights';
import infirmary from '../src/world/kit-infirmary.json';
import opening from '../src/world/kit-opening.json';

const lit = () => ROAD_GLASS.map((m) => m.emissiveIntensity >= 1);
const free = (w: World, on: boolean) => { w.inf!.state[IS.life] = on ? 1 : 0; };

describe('the road out of the infirmary', () => {
  it('lights the lamps from the well outward, over a few seconds, once the well comes free', () => {
    const w = createWorld(1, 1, { room: 'infirmary' });
    step(w, [NO_INPUT]);
    syncRoadOut(w);
    expect(ROAD_GLASS.every((m) => m.emissiveIntensity < 0.1)).toBe(true);
    free(w, true);
    syncRoadOut(w);
    const run = (ticks: number) => { for (let k = 0; k < ticks; k++) { w.clock[0]++; syncRoadOut(w); } };
    run(60);
    expect(lit()).toEqual([true, false, false, false]);
    run(3 * 60);
    expect(lit()).toEqual([true, true, true, true]);
    free(w, false);   // rolled back to before the freeing
    syncRoadOut(w);
    expect(lit()).toEqual([false, false, false, false]);
  });

  it('has them lit at once in a world first seen free (a late joiner, a checkpoint)', () => {
    const w = createWorld(1, 1, { room: 'infirmary' });
    free(w, true);
    syncRoadOut(w);
    expect(lit()).toEqual([true, true, true, true]);
  });

  it('lights them at once after a restart or checkpoint in the same World object', () => {
    const w = createWorld(1, 1, { room: 'infirmary' });
    free(w, true);
    w.clock[0] = 20000;
    syncRoadOut(w);
    free(w, false);
    syncRoadOut(w);
    free(w, true);
    syncRoadOut(w);
    w.clock[0] = 0;   // state.ts replaceWorld: same object, a new game
    syncRoadOut(w);
    expect(lit()).toEqual([true, true, true, true]);
  });

  it('ends each lamp at its steady light', () => {
    expect(roadLampLevel(3, 10)).toBe(1);
    expect(roadLampLevel(0, -1)).toBeLessThan(0.1);
  });

  it('knows its four lamps by their piece ids in both rooms', () => {
    for (const d of [infirmary, opening]) {
      const found = (d.instances as { src?: string }[]).map((i) => roadLamp(i.src)).filter((k) => k !== undefined);
      expect(found.sort()).toEqual([0, 1, 2, 3]);
    }
  });

  it('has the guard say his line beside him, where the scene stands him', () => {
    // sim speakers.ts has him 1.6 u in front of the last lamp (south), measured from the well
    for (const [d, room] of [[infirmary, 'infirmary'], [opening, 'opening']] as const) {
      const at = (re: RegExp) => (d.instances as { src?: string; x: number; y: number }[]).find((i) => re.test(i.src ?? ''))!;
      const lamp = at(/(^|\.)road-lamp-4$/), well = at(/^(infirmary\.)?well$/);
      const def = createWorld(1, 1, { room }).def, m = infirmaryWell(def)!, [gx, gy] = standAt(def, 'roadGuard', 'calm')!;
      expect(Math.hypot(lamp.x - well.x - gx + m.x, lamp.y + 1.6 - well.y - gy + m.y)).toBeLessThan(0.5);
    }
    const beside = (w: ReturnType<typeof createWorld>) => {
      const [x, y] = standAt(w.def, 'roadGuard', 'calm')!;
      w.bodies.x[0] = x - 3; w.bodies.y[0] = y;
    };
    // on its own the infirmary has no captions: the line is a prompt
    const w = createWorld(1, 1, { room: 'infirmary' });
    step(w, [NO_INPUT]);
    expect(guardPrompt(w, 0)).toBeUndefined();
    beside(w);
    expect(guardPrompt(w, 0)).toBe(GUARD_WAIT);
    free(w, true);
    expect(guardPrompt(w, 0)).toBe(GUARD_GO);
    // in the opening he says it in a caption
    const o = createWorld(1, 1, { room: 'opening', checkpoint: 'infirmary' });
    const heard = () => {
      for (let k = 0; k < 900; k++) { beside(o); step(o, [NO_INPUT]); const l = captionNow(o, [0]); if (l?.by === 'roadGuard') return l.text; }
      return undefined;
    };
    expect(heard()).toBe(GUARD_WAIT.head);
    expect(guardPrompt(o, 0)).toBeUndefined();
    free(o, true);
    for (let k = 0; k < 300; k++) step(o, [NO_INPUT]);
    expect(heard()).toBe(GUARD_GO.head);
  });
});
