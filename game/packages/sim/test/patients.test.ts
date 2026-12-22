// The hurt who come to the freed well (patients.ts): who comes, the two sinking, what healing and blows do to them, the
// nurse, who is kept as saved, and what holds for a wizard who joins late or walks away, and nobody healing at all.
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, CARE, EL, EV, KIND, MAX_SEATS, NO_INPUT, OLD, PATIENT, PATIENTS, PT, T, TENTS, createWorld, hashWorld, infirmaryWell, isSinking, partyOf, patientOf, quantize, restore, runeMax, savedPatients, snapshot, stationAt, stationOn, step, wellKnot, type PartyState, type PlayerInput, type World } from '../src';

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
    run(w, 2);
    const there = PATIENTS.map((_, k) => k).filter((k) => k !== OLD && phase(w, k) !== PT.away);
    expect(there).toHaveLength(come);
    expect(there.filter((k) => PATIENTS[k].sinking)).toHaveLength(sinking);
  });

  it('nobody sets out while a knot holds the well, and they do the moment it comes free, with Life in every wizard', () => {
    const w = createWorld(7, 1, { room: 'infirmary' }), at = infirmaryWell(w.def)!, b = w.bodies;
    b.x[0] = at.x - 3; b.y[0] = at.y + 8;
    run(w, 5);
    const knots = Array.from(b.kind.keys()).filter((i) => i >= MAX_SEATS && b.kind[i] === KIND.enemy && wellKnot(w, i));
    for (const i of knots.slice(1)) b.kind[i] = KIND.none;
    run(w, T(20));
    expect(PATIENTS.map((_, k) => phase(w, k)).filter((p) => p !== PT.away)).toEqual([PT.down]);
    b.kind[knots[0]] = KIND.none;
    run(w, 2);
    expect(phase(w, SHIELD)).toBe(PT.coming);
    expect(runeMax(w, 0, EL.life)).toBeGreaterThan(0);
  });

  it('the sinking ones all sit down at about the same moment', () => {
    const w = freed(3), at: number[] = [];
    for (let t = 0; t < T(25); t++) { run(w, 1); PATIENTS.forEach((p, k) => { if (p.sinking && phase(w, k) === PT.down) at[k] ??= t; }); }
    const times = Object.values(at);
    expect(times).toHaveLength(3);
    expect(Math.max(...times) - Math.min(...times)).toBeLessThan(T(1));
  });

  it('one pushed off the way in and caught on a corner still comes to sit down', () => {
    const w = freed(), at = infirmaryWell(w.def)!, b = w.bodies;
    until(w, () => phase(w, SHIELD) === PT.coming);
    const i = w.inf!.slot[SHIELD];
    // held where they are for longer than any stretch of the way takes
    for (let t = 0; t < T(6); t++) { b.x[i] = at.x + 15.5; b.y[i] = at.y + 20; run(w, 1); }
    until(w, () => phase(w, SHIELD) === PT.down, T(40));
  });

  it('the old soldier stays on his stretcher, hurt or mended, whatever pushes him', () => {
    const w = freed(), at = infirmaryWell(w.def)!, b = w.bodies, [x, y] = PATIENTS[OLD].spot;
    run(w, 5);
    for (const mended of [false, true]) {
      if (mended) { mend(w, OLD); run(w, 2); expect(phase(w, OLD)).toBe(PT.safe); }
      const i = w.inf!.slot[OLD];
      for (let t = 0; t < T(3); t++) { b.kx[i] = 30; b.x[0] = b.x[i] - 0.6; b.y[0] = b.y[i]; run(w, 1); }
      expect(Math.hypot(b.x[i] - at.x - x, b.y[i] - at.y - y)).toBeLessThan(PATIENT.stretcher + 0.2);
    }
  });

  it('with nobody healing: the two pass out, a nurse walks them to their cots, and nobody dies', () => {
    const w = freed();
    const downAt: number[] = [], outAt: number[] = [];
    let fell = false;
    for (let t = 0; t < T(75); t++) {
      run(w, 1);
      for (const k of [SHIELD, ARCHER]) { if (phase(w, k) === PT.down) downAt[k] ??= t; if (phase(w, k) === PT.out) outAt[k] ??= t; }
      fell ||= w.events.some((e) => e.ev === EV.death && e.look === ARCH.patient);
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

  /** One wizard at the freed well, both tents' lines cut. */
  function lit(): World {
    const w = freed(), b = w.bodies;
    run(w, 2);
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && w.inf!.tag[i]) b.hp[i] = 0;
    run(w, 3);
    return w;
  }

  it('a lit tent mends the bunch, and whoever passed out', () => {
    const w = lit();
    expect([stationOn(w, 0), stationOn(w, 1)]).toEqual([true, true]);
    until(w, () => PATIENTS.every((p, k) => k === OLD || p.wizards > 1 || phase(w, k) === PT.safe), T(90));
    expect(savedPatients(w).map((p) => p.id)).toEqual(['shield', 'archer', 'wick', 'joss', 'hanne']);
  });

  it('the bunch sit down at the well together, and go to a lit tent only when the sinking are settled and nobody is healing them', () => {
    const w = lit(), bunch = [of('wick'), of('joss'), of('hanne')], gone = () => bunch.filter((k) => w.inf!.tent[k]);
    until(w, () => bunch.every((k) => phase(w, k) === PT.down));
    until(w, () => phase(w, SHIELD) === PT.down && phase(w, ARCHER) === PT.down);
    mend(w, SHIELD);
    run(w, T(4));
    expect(gone()).toEqual([]); // the archer is still sinking
    mend(w, ARCHER);
    run(w, T(TENTS.settle) - 5);
    expect(gone()).toEqual([]);
    for (let t = 0; t < T(5); t++) { w.bodies.hp[w.inf!.slot[bunch[0]]] += 0.05; run(w, 1); }
    expect(gone()).toEqual(bunch.slice(1)); // the first is being healed, so stays
    until(w, () => bunch.slice(1).every((k) => phase(w, k) === PT.safe));
  });

  it('a cutter who stays by a tent does not leave the bunch waiting for a sinking one nobody is near', () => {
    for (const t of [0, 1]) {
      const w = lit(), at = infirmaryWell(w.def)!, [x, y] = stationAt(t), b = w.bodies;
      b.x[0] = at.x + x; b.y[0] = at.y + y + 3;
      until(w, () => [of('wick'), of('joss'), of('hanne')].every((k) => phase(w, k) === PT.safe), T(90));
    }
  });

  it('one healed to full on the nurse\'s arm is saved', () => {
    const w = freed();
    until(w, () => phase(w, SHIELD) === PT.led);
    mend(w, SHIELD);
    until(w, () => phase(w, SHIELD) === PT.safe);
    expect(savedPatients(w).map((p) => p.id)).toEqual(['shield']);
  });

  it('a lit station mends a wizard beside it too, and a dark one does not', () => {
    for (const lit of [false, true]) {
      const w = freed(), b = w.bodies, at = infirmaryWell(w.def)!, [x, y] = stationAt(1);
      run(w, 2);
      if (lit) { for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && w.inf!.tag[i]) b.hp[i] = 0; run(w, 2); }
      b.x[0] = at.x + x; b.y[0] = at.y + y + 3; b.hp[0] = 10;
      const own = w.bodies.maxHp[0];
      run(w, T(3));
      expect(b.hp[0] > own * 0.45).toBe(lit);
    }
  });

  it('with the tents dark they stay where they are', () => {
    const w = freed();
    run(w, T(75));
    expect(settled(w)()).toBe(true);
    expect(w.inf!.tent.every((t) => t === 0)).toBe(true);
    expect(phase(w, SHIELD)).toBe(PT.cot);
  });

  it('the mended turn to whoever healed them, and then to the well, wherever that wizard stands', () => {
    const w = freed(2), b = w.bodies;
    until(w, () => phase(w, of('wick')) === PT.down);
    const k = of('wick'), i = w.inf!.slot[k];
    b.x[0] = b.x[i] - 4; b.y[0] = b.y[i]; b.x[1] = b.x[i] + 3; b.y[1] = b.y[i];
    for (let t = 0; t < T(8) && phase(w, k) !== PT.safe; t++) {
      const ready = w.seats.queueLen[0] > 0 || w.seats.phase[0] !== 0;
      step(w, [quantize({ ...NO_INPUT, press0: !ready && t % 8 === 0 ? EL.life : 0, buttons: ready ? BTN.force : 0, aimX: 128, aimY: 0 }), NO_INPUT, NO_INPUT, NO_INPUT]);
    }
    expect(w.inf!.by[k]).toBe(0);
    run(w, T(2));
    expect(b.face[i]).toBeCloseTo(0.5, 1); // seat 0 is west of them
    run(w, T(PATIENT.thanks));
    const at = infirmaryWell(w.def)!, turn = Math.atan2(at.y - b.y[i], at.x - b.x[i]) / (Math.PI * 2);
    expect(Math.cos((b.face[i] - turn) * Math.PI * 2)).toBeGreaterThan(0.99);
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
    run(w, 5);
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

  it('a wizard who joins late finds them as they are, and the hurt who came are no more for it', () => {
    const w = freed();
    until(w, () => phase(w, SHIELD) === PT.down);
    const before = Array.from(w.inf!.phase), left = w.inf!.sink[SHIELD];
    step(w, [NO_INPUT, quantize({ ...NO_INPUT, buttons: BTN.join }), NO_INPUT, NO_INPUT]);
    expect(w.seats.active[1]).toBe(1);
    expect(Array.from(w.inf!.phase)).toEqual(before);
    expect(left - w.inf!.sink[SHIELD]).toBeLessThanOrEqual(1);
    run(w, T(PATIENT.sink) + 2);
    expect(phase(w, SHIELD)).toBe(PT.out);
    expect(w.inf!.care[CARE.came]).toBe(1);
  });

  it("a ring over the bunch is what puts its prompt away, not several wizards' beams at once", () => {
    const w = freed(3), b = w.bodies, bunch = [of('wick'), of('joss'), of('hanne')];
    until(w, () => bunch.every((k) => phase(w, k) === PT.down) && PATIENTS.every((p, k) => !p.sinking || phase(w, k) === PT.down));
    PATIENTS.forEach((p, k) => { if (p.sinking) mend(w, k); });
    // each wizard's beam on one of them
    const slot = (k: number) => w.inf!.slot[k];
    for (let t = 0; t < T(1.5); t++) {
      step(w, [0, 1, 2, 3].map((s) => {
        if (s > 2) return NO_INPUT;
        const i = slot(bunch[s]);
        b.x[s] = b.x[i] + [-1.6, 1.6, 0][s]; b.y[s] = b.y[i] + [0, 0, 1.6][s];
        const ready = w.seats.queueLen[s] > 0 || w.seats.phase[s] !== 0;
        return quantize({ ...NO_INPUT, press0: !ready && t % 8 === 0 ? EL.life : 0, buttons: ready ? BTN.force : 0, aimX: (b.x[i] - b.x[s]) * 32, aimY: (b.y[i] - b.y[s]) * 32 });
      }));
    }
    expect(bunch.every((k) => b.hp[slot(k)] > PATIENT.hurtHp * b.maxHp[slot(k)])).toBe(true);
    expect(w.inf!.care[CARE.ring]).toBe(0);
    // and one wizard's ring
    const mid = bunch.map(slot);
    for (const i of mid) w.bodies.hp[i] = w.bodies.maxHp[i] * 0.3;
    run(w, T(1));
    b.x[0] = mid.reduce((n, i) => n + b.x[i], 0) / 3; b.y[0] = mid.reduce((n, i) => n + b.y[i], 0) / 3;
    for (let t = 0; t < T(3) && !w.inf!.care[CARE.ring]; t++) {
      const ready = w.seats.queueLen[0] > 0 || w.seats.phase[0] !== 0;
      step(w, [quantize({ ...NO_INPUT, press0: t === 0 ? EL.life : 0, buttons: ready && t < T(0.4) ? BTN.weapon : 0 }), NO_INPUT, NO_INPUT, NO_INPUT]); // let go with the cursor on yourself: the ring
    }
    expect(w.inf!.care[CARE.ring]).toBe(1);
  });

  it('a rollback gets the same world: all of it is in the snapshot', () => {
    for (const [make, from] of [[() => freed(2), (w: World) => phase(w, SHIELD) === PT.down], [lit, (w: World) => phase(w, of('wick')) === PT.toTent]] as const) {
      const w = make();
      until(w, () => from(w), T(90));
      const snap = snapshot(w);
      run(w, T(12));
      const end = hashWorld(w), other = make();
      restore(other, snap);
      run(other, T(12));
      expect(hashWorld(other)).toBe(end);
    }
  });
});
