// The hurt who come to the freed well (patients.ts): who comes, the two sinking, what healing and blows do to them, the
// nurse, who is kept as saved, and what holds for a late joiner, a wizard who walks away, and nobody healing at all.
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, EL, KIND, MAX_SEATS, NO_INPUT, OLD, PATIENT, PATIENTS, PT, T, createWorld, hashWorld, infirmaryWell, isSinking, partyOf, patientOf, quantize, restore, savedPatients, snapshot, step, type PartyState, type PlayerInput, type World } from '../src';

const NONE: PlayerInput[] = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const run = (w: World, ticks: number) => { for (let i = 0; i < ticks; i++) step(w, NONE); };
/** The infirmary with its well free and n wizards south of it. */
function freed(n = 1, party?: PartyState): World {
  const w = createWorld(7, n, { room: 'infirmary', checkpoint: 'free', ...(party ? { party } : {}) }), at = infirmaryWell(w.def)!;
  for (let s = 0; s < n; s++) { w.bodies.x[s] = at.x - 3 + s * 2; w.bodies.y[s] = at.y + 6; }
  return w;
}
const of = (id: string): number => PATIENTS.findIndex((p) => p.id === id);
const SHIELD = of('shield'), ARCHER = of('archer');
const phase = (w: World, k: number): number => w.inf!.phase[k];
const mend = (w: World, k: number, share = 1): void => { const i = w.inf!.slot[k]; w.bodies.hp[i] = Math.max(w.bodies.hp[i], w.bodies.maxHp[i] * share); };
function until(w: World, there: () => boolean, most = T(60)): number {
  let t = 0;
  while (!there() && t < most) { run(w, 1); t++; }
  expect(there()).toBe(true);
  return t;
}
const settled = (w: World) => () => PATIENTS.every((_, k) => ([PT.away, PT.safe, PT.cot] as number[]).includes(phase(w, k)) || (phase(w, k) === PT.down && !PATIENTS[k].sinking));

describe('the hurt at the freed well', () => {
  it('only the old soldier is there until the well is free, and he is in no hurry', () => {
    const w = createWorld(7, 1, { room: 'infirmary' }), at = infirmaryWell(w.def)!;
    w.bodies.x[0] = at.x - 8; w.bodies.y[0] = at.y + 8;
    run(w, T(20));
    expect(PATIENTS.map((_, k) => phase(w, k)).filter((p) => p !== PT.away)).toEqual([PT.down]);
    expect(phase(w, OLD)).toBe(PT.down);
    expect(isSinking(w, OLD)).toBe(false);
  });

  it.each([[1, 5, 2], [2, 7, 2], [3, 9, 3], [4, 11, 3]])('%i wizards: %i come, %i of them sinking', (n, come, sinking) => {
    const w = freed(n);
    run(w, T(PATIENT.latest) + 2);
    const there = PATIENTS.map((_, k) => k).filter((k) => k !== OLD && phase(w, k) !== PT.away);
    expect(there).toHaveLength(come);
    expect(there.filter((k) => PATIENTS[k].sinking)).toHaveLength(sinking);
  });

  it('mending the old soldier brings the others sooner', () => {
    const w = freed();
    run(w, 10);
    mend(w, OLD);
    expect(until(w, () => phase(w, SHIELD) === PT.coming)).toBeLessThan(T(PATIENT.soonest) + 5);
  });

  it('with nobody healing: the two pass out, a nurse walks them to their cots, and nobody dies', () => {
    const w = freed();
    const downAt: number[] = [], outAt: number[] = [];
    let fell = false;
    for (let t = 0; t < T(75); t++) {
      run(w, 1);
      for (const k of [SHIELD, ARCHER]) { if (phase(w, k) === PT.down) downAt[k] ??= t; if (phase(w, k) === PT.out) outAt[k] ??= t; }
      fell ||= w.events.some((e) => e.type === 'kill' && w.bodies.arch[e.who] === ARCH.patient);
    }
    for (const k of [SHIELD, ARCHER]) { expect(outAt[k] - downAt[k]).toBe(T(PATIENT.sink)); expect(phase(w, k)).toBe(PT.cot); expect(w.inf!.slot[k]).toBe(-1); }
    expect(fell).toBe(false);
    expect(savedPatients(w)).toEqual([]);
    expect(settled(w)()).toBe(true);
  });

  it('any healing stops a sinking one\'s clock while it lasts', () => {
    const w = freed();
    until(w, () => phase(w, SHIELD) === PT.down);
    const left = w.inf!.sink[SHIELD];
    for (let t = 0; t < T(6); t++) { w.bodies.hp[w.inf!.slot[SHIELD]] += 0.05; run(w, 1); }
    expect(left - w.inf!.sink[SHIELD]).toBeLessThanOrEqual(1);
    run(w, T(PATIENT.held) + T(2));
    expect(left - w.inf!.sink[SHIELD]).toBeGreaterThan(T(1.8));
  });

  it('healed far enough they are well again, stand by the well, and are kept as saved by name', () => {
    const w = freed();
    until(w, () => phase(w, SHIELD) === PT.down);
    mend(w, SHIELD, PATIENT.safe);
    run(w, 1);
    const i = w.inf!.slot[SHIELD], at = infirmaryWell(w.def)!, [x, y] = PATIENTS[SHIELD].stand;
    expect(phase(w, SHIELD)).toBe(PT.safe);
    expect(w.bodies.hp[i]).toBe(w.bodies.maxHp[i]);
    run(w, T(6));
    expect(Math.hypot(w.bodies.x[i] - at.x - x, w.bodies.y[i] - at.y - y)).toBeLessThan(1);
    expect(savedPatients(w).map((p) => p.id)).toEqual(['shield']);
    expect(partyOf(w)?.saved).toEqual(['shield']);
  });

  it('the party carries the saved on, and they stand by the well in a world picked up from it', () => {
    const w = freed(1, { v: 1, pools: { life: 2 }, saved: ['archer', 'nobody'] });
    expect(savedPatients(w).map((p) => p.id)).toEqual(['archer']);
    run(w, T(PATIENT.latest) + 5);
    expect(phase(w, ARCHER)).toBe(PT.safe);
    expect(phase(w, SHIELD)).toBe(PT.coming);
  });

  it('a wizard\'s Life beam mends the old soldier', () => {
    const w = freed(), b = w.bodies;
    run(w, 5);
    const i = w.inf!.slot[OLD];
    b.x[0] = b.x[i]; b.y[0] = b.y[i] + 5;
    for (let t = 0; t < T(6) && phase(w, OLD) !== PT.safe; t++) {
      const ready = w.seats.queueLen[0] > 0 || w.seats.phase[0] !== 0;
      step(w, [quantize({ ...NO_INPUT, press0: !ready && t % 8 === 0 ? EL.life : 0, buttons: ready ? BTN.force : 0, aimX: 0, aimY: -160 }), NO_INPUT, NO_INPUT, NO_INPUT]);
    }
    expect(phase(w, OLD)).toBe(PT.safe);
  });

  it('nothing takes their last health, and blows only nudge them', () => {
    const w = freed();
    until(w, () => phase(w, SHIELD) === PT.down);
    const b = w.bodies, i = w.inf!.slot[SHIELD], x = b.x[i], y = b.y[i], hp = b.hp[i], push = (t: number): PlayerInput[] => [quantize({ ...NO_INPUT, buttons: t % 50 < 2 ? BTN.force : 0, aimX: (b.x[i] - b.x[0]) * 32, aimY: (b.y[i] - b.y[0]) * 32 }), NO_INPUT, NO_INPUT, NO_INPUT];
    // the blade
    for (let t = 0; t < T(4); t++) { b.x[0] = b.x[i] - 1.2; b.y[0] = b.y[i]; step(w, push(t)); }
    expect(b.hp[i]).toBe(hp);
    // anything that would kill, and shove
    for (let t = 0; t < T(2); t++) { b.hp[i] = -20; b.kx[i] = 40; run(w, 1); }
    expect(b.kind[i]).toBe(KIND.ally);
    expect(patientOf(w, i)).toBe(SHIELD);
    expect(b.hp[i]).toBeGreaterThan(0);
    expect(phase(w, SHIELD)).toBe(PT.down);
    expect(Math.hypot(b.x[i] - x, b.y[i] - y)).toBeLessThan(PATIENT.nudge * 6);
  });

  it('a wizard who walks away stops the clocks, and finds them as they were', () => {
    const w = freed(), at = infirmaryWell(w.def)!, b = w.bodies;
    until(w, () => phase(w, SHIELD) === PT.down);
    run(w, T(2));
    const left = w.inf!.sink[SHIELD], home = [b.x[0], b.y[0]];
    // out of sight of her, still in the infirmary
    b.x[0] = at.x + 16; b.y[0] = at.y - 6;
    run(w, T(4));
    expect(w.inf!.sink[SHIELD]).toBe(left);
    // and right away: with nobody near, no bodies
    w.seats.active[0] = 0;
    run(w, 2);
    expect(w.inf!.slot.every((s) => s < 0)).toBe(true);
    w.seats.active[0] = 1; b.kind[0] = KIND.wizard; [b.x[0], b.y[0]] = home;
    run(w, 2);
    expect(phase(w, SHIELD)).toBe(PT.down);
    expect(w.inf!.sink[SHIELD]).toBeGreaterThanOrEqual(left - 2);
    expect(w.bodies.hp[w.inf!.slot[SHIELD]]).toBeCloseTo(PATIENT.sinkingHp * w.bodies.maxHp[w.inf!.slot[SHIELD]], 0);
  });

  it('a late joiner or a rollback gets the same world: all of it is in the snapshot', () => {
    const w = freed(2);
    until(w, () => phase(w, SHIELD) === PT.down);
    const snap = snapshot(w);
    run(w, T(12));
    const end = hashWorld(w);
    const other = freed(2);
    restore(other, snap);
    run(other, T(12));
    expect(hashWorld(other)).toBe(end);
  });
});
