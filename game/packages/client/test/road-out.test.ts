// The road out of the infirmary (view3d/road-out.ts, infirmary-text.ts): lamps dark until the road opens (sim way-on.ts), then one
// after another; the guard's two lines, beside him only, where the compiled scene has him.
import { describe, expect, it } from 'vitest';
import { createWorld, infirmaryWell, NO_INPUT, step, type World, captionNow, roadGuardLooks, standAt, WAYSIDE } from '@wizard-sim/sim';
import { IS } from '../../sim/src/infirmary';
import { GUARD_GO, GUARD_WAIT, guardPrompt, HEAL_WAY } from '../src/infirmary-text';
import { type BannerKit, roomView } from '../src/room-views';
import { roadLampLevel, syncRoadOut } from '../src/view3d/road-out';
import { INFIRMARY_LAMPS, ROAD_GLASS, roadLamp } from '../src/world/kit-lights';
import infirmary from '../src/world/kit-infirmary.json';
import opening from '../src/world/kit-opening.json';

// (the west road's lamps come after them in the same list: view3d/west-lamps.ts)
const GLASS = ROAD_GLASS.slice(0, INFIRMARY_LAMPS), lit = () => GLASS.map((m) => m.emissiveIntensity >= 1);
const free = (w: World, on: boolean) => { w.inf!.state[IS.life] = on ? 1 : 0; };

describe('the road out of the infirmary', () => {
  it('lights the lamps from the well outward, over a few seconds, once the road opens and not before', () => {
    const w = createWorld(1, 1, { room: 'infirmary' });
    step(w, [NO_INPUT]);
    free(w, true);
    syncRoadOut(w);
    expect(GLASS.every((m) => m.emissiveIntensity < 0.1)).toBe(true);
    const at = (s: number) => { w.inf!.state[IS.road] = 1 + s * 60; syncRoadOut(w); return lit(); };
    expect(at(0.7)).toEqual([true, false, false, false, false, false]);
    expect(at(1.4)).toEqual([true, true, false, false, false, false]);
    expect(at(6)).toEqual(Array(6).fill(true));
    w.inf!.state[IS.road] = 0;   // rolled back to before it
    syncRoadOut(w);
    expect(lit()).toEqual(Array(6).fill(false));
  });

  it('has the first in view of the well', () => {
    for (const d of [infirmary, opening]) {
      const ins = d.instances as { src?: string; x: number; y: number }[], well = ins.find((i) => /^(infirmary\.)?well$/.test(i.src ?? ''))!;
      const l = ins.find((i) => roadLamp(i.src) === 0)!;
      expect(Math.abs(l.x - well.x)).toBeLessThan(20); expect(Math.abs(l.y - well.y)).toBeLessThan(16);
    }
  });

  it('ends each lamp at its steady light', () => {
    expect(roadLampLevel(3, 10)).toBe(1);
    expect(roadLampLevel(0, -1)).toBeLessThan(0.1);
  });

  it('knows its lamps by their piece ids in both rooms', () => {
    for (const d of [infirmary, opening]) {
      const found = (d.instances as { src?: string }[]).map((i) => roadLamp(i.src)).filter((k) => k !== undefined && k < INFIRMARY_LAMPS);
      expect(found.sort()).toEqual([0, 1, 2, 3, 4, 5]);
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
    // he looks at you, then up the road, away from the well, and at you again if you are still there
    const [gx, gy] = standAt(o.def, 'roadGuard', 'calm')!, well = infirmaryWell(o.def)!, away = Math.hypot(gx - well.x, gy - well.y);
    const look = (s: number) => { for (let k = 0; k < s * 60; k++) { beside(o); step(o, [NO_INPUT]); } return roadGuardLooks(o)!; };
    expect(look(0.5)).toEqual([o.bodies.x[0], o.bodies.y[0]]);
    const [x, y] = look(3);
    expect(Math.hypot(x - well.x, y - well.y)).toBeGreaterThan(away + 5);
    expect(look(6)).toEqual([o.bodies.x[0], o.bodies.y[0]]);
    // once: he has sent you on
    for (let k = 0; k < 300; k++) { beside(o); step(o, [NO_INPUT]); }
    expect(heard()).toBeUndefined();
  });

  it('asks for a heal beside the hurt on the road up, also while a friend is still at the well', () => {
    const w = createWorld(1, 2, { room: 'opening', checkpoint: 'infirmary-lit' });
    const well = infirmaryWell(w.def)!;
    const shown = () => { let p: unknown; roomView(w).banner!({ seat: () => 0, prompt: (q: unknown) => { p = q; }, lesson: () => {} } as unknown as BannerKit, w, 0); return p; };
    for (let k = 0; k < 3; k++) {
      const [hx, hy] = WAYSIDE[k].at;
      w.bodies.x[0] = well.x + hx + 3; w.bodies.y[0] = well.y + hy;
      step(w, [NO_INPUT, NO_INPUT]);   // their bodies come into the world as a wizard nears
      for (const x of [w.bodies.x[0], well.x + 5]) {
        w.bodies.x[1] = x; w.bodies.y[1] = x === well.x + 5 ? well.y + 5 : w.bodies.y[0];
        expect(shown()).toBe(HEAL_WAY);
      }
    }
    w.inf!.hasHealed[1] = 1;
    expect(shown()).toBe(HEAL_WAY);   // a friend's healing teaches you nothing
    w.inf!.hasHealed[0] = 1;
    expect(shown()).toBeUndefined();
    w.inf!.hasHealed[0] = 0;
    w.bodies.x[0] += 30;
    expect(shown()).not.toBe(HEAL_WAY);
  });
});
