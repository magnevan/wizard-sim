// The hurt at the well, drawn and prompted (view3d/patients.ts, infirmary-text.ts): how low a sinking one lies, and which
// prompt shows when.
import { describe, expect, it } from 'vitest';
import { BTN, CAMP, CP, KIND, MAX_SEATS, NO_INPUT, OLD, PATIENT, PATIENTS, PT, T, createWorld, infirmaryWell, step, type World } from '@wizard-sim/sim';
import { CAST, CUT, infirmaryPrompt } from '../src/infirmary-text';
import { liveMeta } from '../src/art/model-pose';
import { campBodyFx } from '../src/view3d/camp';
import { patientBodyFx, slump } from '../src/view3d/patients';

const NONE = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const run = (w: World, n: number) => { for (let t = 0; t < n; t++) step(w, NONE); };
const mend = (w: World, k: number) => { w.bodies.hp[w.inf!.slot[k]] = w.bodies.maxHp[w.inf!.slot[k]]; };
const SHIELD = PATIENTS.findIndex((p) => p.sinking);
function freed(): World {
  const w = createWorld(7, 1, { room: 'infirmary', checkpoint: 'free' }), at = infirmaryWell(w.def)!;
  w.bodies.x[0] = at.x + 4; w.bodies.y[0] = at.y + 6;
  run(w, 5);
  return w;
}
/** Its well free (state 2, infirmary.ts IS.free) long enough that the hurt from the road set out. */
const setOut = (w: World): World => { w.inf!.state[2] = T(PATIENT.setOut); return w; };
const until = (w: World, there: () => boolean) => { for (let t = 0; t < T(60) && !there(); t++) run(w, 1); expect(there()).toBe(true); };

describe('the hurt at the well, drawn', () => {
  it('every move they are posed in is one their model has', () => {
    const w = setOut(freed()), missing: string[] = [];
    for (let t = 0; t < T(50); t++) {
      if (t === 60) mend(w, OLD);
      if (t === T(40)) PATIENTS.forEach((_, k) => { if (w.inf!.slot[k] >= 0) mend(w, k); });
      run(w, 1);
      PATIENTS.forEach((p, k) => {
        const i = w.inf!.slot[k], fx = i >= 0 ? patientBodyFx(w, i) : null;
        if (i < 0 || w.inf!.phase[k] === PT.back) return; // on their way out they walk as any ally does
        const c = liveMeta(p.model)?.clips[fx!.move!];
        if (!c || !(fx!.t! >= 0 && fx!.t! <= c.duration)) missing.push(`${p.id} ${fx!.move} ${fx!.t}`);
      });
    }
    expect([...new Set(missing)]).toEqual([]);
  });
  it('a sinking one slumps as their time runs out, and healing brings them back up', () => {
    const w = setOut(freed());
    until(w, () => w.inf!.phase[SHIELD] === PT.down);
    const fresh = slump(w, SHIELD);
    run(w, T(PATIENT.sink) - 30);
    const low = slump(w, SHIELD);
    expect(fresh).toBeLessThan(0.05);
    expect(low).toBeGreaterThan(0.9);
    const i = w.inf!.slot[SHIELD];
    w.bodies.hp[i] = w.bodies.maxHp[i] * (PATIENT.safe - 0.05);
    run(w, 1);
    expect(slump(w, SHIELD)).toBeLessThan(0.15);
  });
});

describe("the infirmary's prompts once Life has come", () => {
  it('are the keys of the cast the people in front of you need, and nothing for the hurt from the road', () => {
    const w = freed(), b = w.bodies, at = infirmaryWell(w.def)!, put = (x: number, y: number) => { b.x[0] = at.x + x; b.y[0] = at.y + y; };
    put(-12, 4);
    expect(infirmaryPrompt(w, 0)).toBe(CAST.beam);
    expect(CAST.beam.head).toBeUndefined();
    b.hp[0] = b.maxHp[0] * 0.4;
    expect(infirmaryPrompt(w, 0)).toBe(CAST.beam); // the one Life is his
    mend(w, OLD); put(-26, 7);
    until(w, () => infirmaryPrompt(w, 0) === CAST.spring); // once their tent is lit
    w.inf!.campPhase.fill(CP.well);
    put(4, 6);
    until(w, () => PATIENTS.every((p, k) => !p.sinking || p.wizards > 1 || w.inf!.phase[k] === PT.down));
    expect(infirmaryPrompt(w, 0)).toBeUndefined();
  });
});

describe('the vines', () => {
  it('ask to be cut only where a swing reaches one, and one there is cut', () => {
    const w = createWorld(3, 1, { room: 'infirmary' }), b = w.bodies, far: number[] = [];
    run(w, 5);
    const k = [...b.kind.keys()].find((i) => i >= MAX_SEATS && b.kind[i] === KIND.enemy && w.inf!.tag[i] > 0)!;
    for (let d = 1; d < 4.5; d += 0.1) {
      for (let j = MAX_SEATS; j < b.kind.length; j++) if (j !== k && w.inf!.tag[j]) b.kind[j] = KIND.none;
      b.x[0] = b.x[k] + d; b.y[0] = b.y[k];
      if (infirmaryPrompt(w, 0) === CUT) far.push(d);
    }
    const reach = Math.max(...far), hp = b.hp[k];
    expect(reach).toBeGreaterThan(2);
    b.x[0] = b.x[k] + reach; b.y[0] = b.y[k];
    for (let t = 0; t < 40; t++) { b.x[0] = b.x[k] + reach; step(w, [{ ...NO_INPUT, aimX: -60, ...(t > 2 && t < 6 ? { buttons: BTN.force } : {}) }]); }
    expect(b.hp[k]).toBeLessThan(hp);
  });
});

describe('the camp, drawn', () => {
  it('every move they are posed in is one their model has, hurt, healing and well', () => {
    const w = freed(), missing: string[] = [];
    for (let t = 0; t < T(22); t++) {
      if (t > T(3)) CAMP.forEach((_, k) => { const i = w.inf!.campSlot[k]; if (i >= 0) w.bodies.hp[i] = Math.min(w.bodies.maxHp[i], w.bodies.hp[i] + 0.2); });
      run(w, 1);
      CAMP.forEach((p, k) => {
        const i = w.inf!.campSlot[k];
        if (i < 0) return;
        const fx = campBodyFx(w, i)!, c = liveMeta(p.model.split('~')[0])?.clips[fx.move!];
        if (!c || !(fx.t! >= 0 && fx.t! <= c.duration)) missing.push(`${p.model} ${fx.move} ${fx.t}`);
        const look = p.model.split('~')[1];
        if (look && !liveMeta(p.model.split('~')[0])?.looks?.[look]) missing.push(`${p.model} has no such look`);
      });
    }
    expect([...new Set(missing)]).toEqual([]);
    expect(Array.from(w.inf!.campPhase).every((p) => p === CP.well)).toBe(true);
  });

  it('a sleeper is drawn on their cot, and stands at its foot once up', () => {
    const w = freed(), k = CAMP.findIndex((p) => p.stands), i = w.inf!.campSlot[k], at = infirmaryWell(w.def)!, p = CAMP[k];
    const on = campBodyFx(w, i)!;
    expect(Math.hypot(w.bodies.x[i] + on.off![0] - at.x - p.bed![0], w.bodies.y[i] + on.off![1] - at.y - p.bed![1])).toBeLessThan(0.3);
    expect(on.lift).toBeGreaterThan(1);
    w.bodies.hp[i] = w.bodies.maxHp[i];
    run(w, T(5));
    expect(campBodyFx(w, i)!.lift).toBe(0);
  });
});
