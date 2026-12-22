// The hurt at the well, drawn and prompted (view3d/patients.ts, infirmary-text.ts): how low a sinking one lies, and which
// prompt shows when.
import { describe, expect, it } from 'vitest';
import { CAMPAIGN, EL, MAX_SEATS, NO_INPUT, OLD, PATIENT, PATIENTS, PT, T, createWorld, infirmaryWell, step, type World } from '@wizard-sim/sim';
import { HEAL } from '../src/battery-text';
import { HEAL_OLD, HEAL_RING, infirmaryPrompt } from '../src/infirmary-text';
import { liveMeta } from '../src/art/model-pose';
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
const until = (w: World, there: () => boolean) => { for (let t = 0; t < T(60) && !there(); t++) run(w, 1); expect(there()).toBe(true); };

describe('the hurt at the well, drawn', () => {
  it('every move they are posed in is one their model has', () => {
    const w = freed(), missing: string[] = [];
    for (let t = 0; t < T(50); t++) {
      if (t === 60) mend(w, OLD);
      if (t === T(40)) PATIENTS.forEach((_, k) => { if (w.inf!.slot[k] >= 0) mend(w, k); });
      run(w, 1);
      PATIENTS.forEach((p, k) => {
        const i = w.inf!.slot[k], fx = i >= 0 ? patientBodyFx(w, i) : null;
        if (i < 0) return;
        const c = liveMeta(p.model)?.clips[fx!.move!];
        if (!c || !(fx!.t! >= 0 && fx!.t! <= c.duration)) missing.push(`${p.id} ${fx!.move} ${fx!.t}`);
      });
    }
    expect([...new Set(missing)]).toEqual([]);
  });
  it('a sinking one slumps as their time runs out, and healing brings them back up', () => {
    const w = freed();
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
  it('the old soldier first, yourself when hurt, the ring once the bunch sits and nobody is sinking', () => {
    const w = freed(), b = w.bodies;
    expect(infirmaryPrompt(w, 0)).toBe(HEAL_OLD);
    b.hp[0] = b.maxHp[0] * 0.4;
    expect(infirmaryPrompt(w, 0)).toBe(HEAL);
    b.hp[0] = b.maxHp[0];
    mend(w, OLD); run(w, 1);
    expect(infirmaryPrompt(w, 0)).toBeUndefined();
    until(w, () => PATIENTS.every((p, k) => !p.sinking || p.wizards > 1 || w.inf!.phase[k] === PT.down));
    expect(infirmaryPrompt(w, 0)).toBeUndefined();
    PATIENTS.forEach((p, k) => { if (p.sinking && w.inf!.slot[k] >= 0) mend(w, k); });
    until(w, () => infirmaryPrompt(w, 0) === HEAL_RING);
    run(w, T(20));
    expect(infirmaryPrompt(w, 0)).toBe(HEAL_RING); // it stays until it has been done
    w.party!.pools[EL.life - 1] = 0;
    expect(infirmaryPrompt(w, 0)).toBeUndefined(); // never to a wizard with no Life
    w.party!.pools[EL.life - 1] = CAMPAIGN.life;
    for (const id of ['wick', 'joss', 'hanne']) b.hp[w.inf!.slot[PATIENTS.findIndex((p) => p.id === id)]] += 0.05;
    run(w, 1);
    expect(infirmaryPrompt(w, 0)).toBeUndefined();
  });
});
