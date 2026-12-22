// The road out of the infirmary (view3d/road-out.ts, infirmary-text.ts): lamps dark until the road opens (sim way-on.ts), then one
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
  it('lights the lamps from the well outward, over a few seconds, once the road opens and not before', () => {
    const w = createWorld(1, 1, { room: 'infirmary' });
    step(w, [NO_INPUT]);
    free(w, true);
    syncRoadOut(w);
    expect(ROAD_GLASS.every((m) => m.emissiveIntensity < 0.1)).toBe(true);
    const at = (s: number) => { w.inf!.state[IS.road] = 1 + s * 60; syncRoadOut(w); return lit(); };
    expect(at(0.7)).toEqual([true, false, false, false, false, false, false]);
    expect(at(1.4)).toEqual([true, true, false, false, false, false, false]);
    expect(at(6)).toEqual(Array(7).fill(true));
    w.inf!.state[IS.road] = 0;   // rolled back to before it
    syncRoadOut(w);
    expect(lit()).toEqual(Array(7).fill(false));
  });

  it('has the first two in view of the well, either side of the road', () => {
    for (const d of [infirmary, opening]) {
      const ins = d.instances as { src?: string; x: number; y: number }[], well = ins.find((i) => /^(infirmary\.)?well$/.test(i.src ?? ''))!;
      for (const k of [0, 1]) {
        const l = ins.find((i) => roadLamp(i.src) === k)!;
        expect(Math.abs(l.x - well.x)).toBeLessThan(20); expect(Math.abs(l.y - well.y)).toBeLessThan(16);
      }
    }
  });

  it('ends each lamp at its steady light', () => {
    expect(roadLampLevel(3, 10)).toBe(1);
    expect(roadLampLevel(0, -1)).toBeLessThan(0.1);
  });

  it('knows its lamps by their piece ids in both rooms', () => {
    for (const d of [infirmary, opening]) {
      const found = (d.instances as { src?: string }[]).map((i) => roadLamp(i.src)).filter((k) => k !== undefined);
      expect(found.sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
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
    expect(heard()).toBe(GUARD_GO.head);
    // once: he has sent you on
    for (let k = 0; k < 300; k++) { beside(o); step(o, [NO_INPUT]); }
    expect(heard()).toBeUndefined();
  });
});
