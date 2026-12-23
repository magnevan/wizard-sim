// The practice drum (drum.ts) in its room: calm, loose, wild, the brake and the end, played with real inputs.
import { describe, expect, it } from 'vitest';
import {
  ARCH, BRAM, BS, BTN, DA, DID, DRUM, DRUM_PHASE, DS, EL, KIND, MAX_SEATS, ORDERLY, STRAW_OUT, T, YARD_LESSON, breakLoose, drumAt, flungBy, hashWorld, restore, snapshot, step, strawPos,
  type World,
} from '../src';
import { aimAt, aimDrum, armNear, conjure, drum, foldCalm, goWild, heavy, inputs, pairMid, phase, put, run, stand, strike, sweep } from './drum-play';

const straws = (w: World) => Array.from({ length: w.bodies.kind.length }, (_, i) => i).filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.hung);
const radius = (w: World, i: number) => Math.hypot(w.bodies.x[i] - drumAt(w)[0], w.bodies.y[i] - drumAt(w)[1]);
const st = (w: World) => w.drum!.state;
const atBrass = (w: World, seats: number[]) => seats.forEach((i, k) => stand(w, i, 2.6, 0.15 + k * 0.066));
/** One round: everyone in `seats` lands a Heavy, then the drum shudders and bursts. */
function round(w: World, seats: number[]): void {
  atBrass(w, seats);
  run(w, 20);
  heavy(w, seats);
  run(w, T(DRUM.shudder) + 20);
}

describe('the practice drum, calm', () => {
  it('hangs eight straw goblins in pairs side by side, still until one is struck, and they are harmless', () => {
    const w = drum();
    expect(straws(w)).toHaveLength(8);
    const [ax, ay] = strawPos(w, 0, 0), [bx, by] = strawPos(w, 1, 0);
    expect(Math.hypot(ax - bx, ay - by)).toBeCloseTo(DRUM.pairHalf * 2, 6);
    const a0 = w.drum!.arm[DA.angle];
    run(w, 60);
    expect(w.drum!.arm[DA.angle]).toBe(a0);
    const [x, y] = pairMid(w, armNear(w, 0.25));
    put(w, 0, x, y);
    const hp = w.bodies.hp[0];
    run(w, 600);
    expect(w.bodies.hp[0]).toBe(hp);
    expect(phase(w)).toBe(DRUM_PHASE.calm);
    conjure(w);
    const [sx, sy] = strawPos(w, 2, w.drum!.arm[DA.angle]);
    put(w, 0, sx, sy + 1.3);
    strike(w, 0, [sx, sy]);
    run(w, T(3));
    expect(w.drum!.arm[DA.angle] - a0).toBeCloseTo(DRUM.give, 2); // it gives a little, and comes to rest
    expect(w.drum!.arm[DA.speed]).toBe(0);
  });

  it('one Strike of the blade fells one of a pair and no more, from the best spot there is; a Sweep fells both and folds the arm', () => {
    const w = drum(2); // (a friend has still to do theirs, so the drum stays calm)
    conjure(w);
    // from outside, between the two, facing between them: the widest a Strike could catch
    const [mx, my] = pairMid(w, armNear(w, 0.25)), [cx, cy] = drumAt(w), a = Math.atan2(my - cy, mx - cx) / (2 * Math.PI);
    const bearing = () => { const [x, y] = pairMid(w, armNear(w, a)); return Math.atan2(y - cy, x - cx) / (2 * Math.PI); };
    for (const r of [6.6, 7, 7.2, 7.4]) {
      stand(w, 0, r, bearing());
      strike(w, 0, pairMid(w, armNear(w, a)));
      expect(straws(w).length).toBeGreaterThanOrEqual(7);
      run(w, T(DRUM.strawUp));
    }
    expect(Array.from(w.drum!.foldT)).toEqual([0, 0, 0, 0]);
    stand(w, 0, 7.3, bearing());
    sweep(w, 0, pairMid(w, armNear(w, a)), 40);
    expect(w.drum!.foldT.some((t) => t > 0)).toBe(true);
    expect(w.drum!.did[0] & DID.fold).toBeTruthy();
  });

  it('a Sweep is forgiving about where you stand, and a Strike still never takes both', () => {
    const w = drum(2);
    conjure(w);
    const [cx, cy] = drumAt(w), [mx, my] = pairMid(w, armNear(w, 0.25)), a = Math.atan2(my - cy, mx - cx);
    const s = snapshot(w);
    /** A blow from `r` u out and `side` u along the ring from the pair's middle: did the arm fold? */
    const folds = (buttons: number, r: number, side: number): boolean => {
      restore(w, s);
      stand(w, 0, Math.hypot(r, side), (a + Math.atan2(side, r)) / (2 * Math.PI));
      const aim = pairMid(w, armNear(w, a / (2 * Math.PI)));
      for (let t = 0; t < 40; t++) step(w, inputs({ 0: { ...(t < 2 ? { buttons } : {}), ...aimAt(w, 0, ...aim) } }));
      return w.drum!.foldT.some((t) => t > 0);
    };
    // across 2.25 u of ground from just outside the ring, where the blade alone takes under 1.5
    for (const side of [-0.9, -0.45, 0, 0.45, 0.9, 1.35]) expect(folds(BTN.area, 7, side), `side ${side}`).toBe(true);
    for (let r = STRAW_OUT + 0.05; r < 8.6; r += 0.25) for (let side = -1.6; side <= 1.6; side += 0.2) expect(folds(BTN.force, r, side)).toBe(false);
  });

  it('a single goblin swings back up, and a folded arm stays down for calmFold s', () => {
    const w = drum(2);
    conjure(w);
    const k = armNear(w, 0.25) * 2, [x, y] = strawPos(w, k, w.drum!.arm[DA.angle]);
    put(w, 0, x, y + 1.3);
    strike(w, 0, [x, y]);
    expect(straws(w)).toHaveLength(7);
    run(w, T(DRUM.strawUp));
    expect(straws(w)).toHaveLength(8);
    foldCalm(w, 0);
    expect(straws(w)).toHaveLength(6);
    // breaking loose brings every arm back whole
    breakLoose(w);
    run(w, T(0.7));
    expect(straws(w)).toHaveLength(8);
  });

  it('rings off a Heavy while calm', () => {
    const w = drum();
    conjure(w);
    atBrass(w, [0]);
    heavy(w);
    expect(st(w)[DS.cracks]).toBe(0);
    expect(phase(w)).toBe(DRUM_PHASE.calm);
  });
});

describe('the practice drum, loose', () => {
  it('races up past anything it does after, hurts nobody till it runs wild, and leaves every blade lit', () => {
    const w = drum(2);
    conjure(w, [0, 1]);
    breakLoose(w);
    let top = 0;
    while (phase(w) === DRUM_PHASE.breaking) { if (st(w)[DS.t] < T(DRUM.breaking) - 2) stand(w, 0, DRUM.ring, 0.25); else stand(w, 0, 9); run(w, 1); top = Math.max(top, w.drum!.arm[DA.speed]); }
    expect(1 / top / 60).toBeCloseTo(DRUM.breakTurn, 1);
    expect(DRUM.breakTurn).toBeLessThan(DRUM.minTurn);
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]);
    for (const i of [0, 1]) expect(w.seats.weapon[i]).toBe(EL.sigil);
    run(w, 120);
    expect(1 / w.drum!.arm[DA.speed] / 60).toBeCloseTo(DRUM.wildTurn, 1);
  });

  it('takes a wizard felled a pair: a Sweep at the one still up counts while the other is down', () => {
    const w = drum(2);
    conjure(w);
    const k = armNear(w, 0.25) * 2, at = (j: number) => strawPos(w, j, w.drum!.arm[DA.angle]);
    put(w, 0, at(k)[0], at(k)[1] + 1.3);
    strike(w, 0, at(k));
    expect(w.drum!.did[0] & DID.fold).toBe(0);
    put(w, 0, at(k + 1)[0], at(k + 1)[1] + 1.3);
    sweep(w, 0, at(k + 1));
    expect(w.drum!.did[0] & DID.fold).toBeTruthy();
  });

  it('lets one goblin go, straight at the old soldier, wherever the arms were', () => {
    for (let k = 0; k < 8; k++) {
      const w = drum();
      w.drum!.arm[DA.angle] = k / 32;
      breakLoose(w);
      for (let t = 0; t < T(DRUM.breaking) && !flungBy(w); t++) run(w, 1);
      const f = flungBy(w)!, [cx, cy] = drumAt(w), at = w.bout!.at;
      expect(f.far).toBeLessThan(DRUM.ring + 6);
      // off the arm the way it was going, not across the drum
      expect((f.x - cx) * f.dy - (f.y - cy) * f.dx).toBeGreaterThan(0);
      expect(Math.hypot(f.x + f.dx * f.far - at[0], f.y + f.dy * f.far - at[1])).toBeLessThan(1e-6);
      expect(straws(w)).toHaveLength(7);
      run(w, T(2));
      expect(w.bout!.state[BS.bram]).toBe(BRAM.down);
    }
  });

  it('wild straw hurts and shoves a wizard standing on the ring, once a pass, and not one under the arms', () => {
    const w = drum(2);
    goWild(w, [0, 1]);
    stand(w, 0, DRUM.ring + 0.1, 0.25);
    stand(w, 1, 2.6, 0.75);
    let hits = 0;
    for (let t = 0; t < T(DRUM.wildTurn); t++) {
      const hp = w.bodies.hp[0];
      step(w, inputs({}));
      if (w.bodies.hp[0] < hp) { hits++; stand(w, 0, DRUM.ring + 0.1, 0.25); }
    }
    expect(hits).toBeGreaterThanOrEqual(4);
    expect(hits).toBeLessThanOrEqual(6);
    expect(w.bodies.hp[1]).toBe(w.bodies.maxHp[1]);
  });

  it('a wizard felled by the straw lies a moment (the orderly gets them up: orderly.test.ts)', () => {
    const w = drum();
    goWild(w);
    w.bodies.hp[0] = 1;
    let fainted = false;
    for (let t = 0; t < 200 && !fainted; t++) { stand(w, 0, DRUM.ring, 0.25); step(w, inputs({})); fainted = w.bodies.down[0] > 0; }
    expect(fainted).toBe(true);
    run(w, T(DRUM.faint));
    expect(w.bodies.down[0]).toBe(0);
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0] * ORDERLY.raise);
  });

  it('the gap between arms lets a well timed walk through, not every walk; a folded arm lets more', () => {
    const w = drum();
    goWild(w);
    run(w, 90);
    const s = snapshot(w), [, cy] = drumAt(w), period = Math.round(T(DRUM.wildTurn) / 4);
    const through = (fold: boolean): number => {
      let n = 0;
      for (let off = 0; off < period; off++) {
        restore(w, s);
        for (let t = 0; t < off; t++) { stand(w, 0, 9); step(w, inputs({})); }
        if (fold) w.drum!.foldT[armNear(w, 0.13)] = 600; // the arm about to cross the walk
        stand(w, 0, 8.4);
        const hp = w.bodies.hp[0];
        for (let t = 0; t < 120 && w.bodies.y[0] > cy + 4; t++) step(w, inputs({ 0: { moveY: -127 } }));
        if (w.bodies.hp[0] === hp) n++;
      }
      return n;
    };
    const open = through(false), folded = through(true);
    expect(open).toBeGreaterThan(period * 0.2);
    expect(open).toBeLessThan(period * 0.8);
    expect(folded).toBeGreaterThan(open);
  });

  it('a well timed Sweep from just outside the ring fells a pair at speed, leaving a gap for one turn; a Strike never does', () => {
    const w = drum();
    goWild(w);
    run(w, 90);
    const s = snapshot(w), period = Math.round(T(DRUM.wildTurn) / 4);
    const folds = (buttons: number): number => {
      let n = 0;
      for (let off = 0; off < period; off++) {
        restore(w, s);
        for (let t = 0; t < off; t++) { stand(w, 0, 9); step(w, inputs({})); }
        stand(w, 0, 7.2);
        for (let t = 0; t < 40; t++) step(w, inputs({ 0: { ...(t < 2 ? { buttons } : {}), ...aimDrum(w, 0) } }));
        const down = w.drum!.foldT.find((t) => t > 0);
        if (down !== undefined) { n++; expect(down).toBeGreaterThan(T(DRUM.wildTurn) - 40); }
      }
      return n;
    };
    expect(folds(BTN.area)).toBeGreaterThanOrEqual(6);
    expect(folds(BTN.force)).toBe(0);
  });
});

describe('the brass', () => {
  it('cracks only to a Heavy: a Strike, a Sweep and the bare staff ring off it', () => {
    const w = drum();
    goWild(w);
    atBrass(w, [0]);
    run(w, 20);
    strike(w, 0, drumAt(w));
    atBrass(w, [0]);
    sweep(w, 0, drumAt(w));
    expect(st(w)[DS.cracks]).toBe(0);
    w.seats.weapon[0] = 0;
    atBrass(w, [0]);
    heavy(w);
    expect(st(w)[DS.cracks]).toBe(0);
    w.seats.weapon[0] = EL.sigil; w.seats.weaponUses[0] = 30;
    atBrass(w, [0]);
    heavy(w);
    expect(st(w)[DS.cracks]).toBe(1);
  });

  it('counts a wizard once a burst, shudders, then bursts and shoves them out through the ring unhurt', () => {
    const w = drum();
    goWild(w);
    atBrass(w, [0]);
    run(w, 20);
    heavy(w);
    expect(st(w)[DS.shudder]).toBeGreaterThan(0);
    heavy(w, [0], 8);
    expect(st(w)[DS.cracks]).toBe(1);
    const hp = w.bodies.hp[0];
    for (let t = 0; t < 90 && !st(w)[DS.bursts]; t++) step(w, inputs({}));
    expect(st(w)[DS.bursts]).toBe(1);
    run(w, 30);
    expect(radius(w, 0)).toBeGreaterThan(DRUM.ring + 1);
    expect(w.bodies.hp[0]).toBe(hp);
    // and each burst leaves it faster, with a shorter warning
    expect(w.drum!.arm[DA.period]).toBeCloseTo(DRUM.wildTurn * DRUM.speedUp, 9);
    expect(w.drum!.arm[DA.shudderDur]).toBeCloseTo(DRUM.shudder - DRUM.shudderStep, 9);
  });

  it('a hop pressed at any moment of the shudder answers the burst, and standing there does not', () => {
    const out = (wait: number, before = false): number => {
      const w = drum();
      goWild(w);
      stand(w, 0, DRUM.core + 1);
      heavy(w, [0], 0);
      for (let t = 0; t < 120 && !st(w)[DS.shudder]; t++) step(w, inputs({ 0: aimDrum(w, 0) }));
      const left = st(w)[DS.shudder];
      expect(left).toBeGreaterThan(0);
      if (before) w.seats.hopCd[0] = 3; // a hop's gap still running from before
      for (let t = 0; t <= left && !st(w)[DS.bursts]; t++) step(w, inputs({ 0: { ...aimDrum(w, 0), buttons: t === wait ? BTN.weapon : 0 } }));
      expect(st(w)[DS.bursts]).toBe(1);
      return w.drum!.shoveT[0];
    };
    expect(out(-1)).toBeGreaterThan(0);
    for (const s of [0.2, 0.3, 0.4, 0.6, 0.8]) { expect(out(T(s))).toBe(0); expect(out(T(s), true)).toBe(0); }
    expect(out(0, true)).toBe(0);
  });

  it('a hop clears the burst from where a Heavy is landed, and leaves you inside the ring', () => {
    const w = drum();
    goWild(w);
    // the farthest a Heavy reaches the drum from
    stand(w, 0, 3.3, 0.25);
    run(w, 20);
    heavy(w, [0], 8);
    expect(st(w)[DS.cracks]).toBe(1);
    while (st(w)[DS.shudder] > 6) run(w, 1, { 0: aimDrum(w, 0) });
    run(w, 2, { 0: { buttons: BTN.weapon, ...aimDrum(w, 0) } });
    run(w, 40);
    expect(st(w)[DS.bursts]).toBe(1);
    expect(radius(w, 0)).toBeGreaterThan(4.5);
    expect(radius(w, 0)).toBeLessThan(Math.hypot(DRUM.ring, DRUM.pairHalf) - 0.3 - w.bodies.r[0]); // short of where the straw passes
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]);
  });

  for (const n of [1, 2, 4]) {
    it(`takes ${DRUM.cracks + n - 1} cracks for ${n}, over at least two rounds; then stops, and once the lesson is over starts again`, () => {
      const w = drum(n), seats = Array.from({ length: n }, (_, i) => i);
      goWild(w, seats);
      expect(st(w)[DS.need]).toBe(DRUM.cracks + n - 1);
      let rounds = 0;
      while (phase(w) === DRUM_PHASE.wild && rounds < 8) { round(w, seats); rounds++; }
      expect(phase(w)).toBe(DRUM_PHASE.split);
      expect(st(w)[DS.cracks]).toBe(DRUM.cracks + n - 1);
      expect(rounds).toBeGreaterThanOrEqual(2);
      expect(st(w)[DS.bursts]).toBeGreaterThanOrEqual(1);
      expect(w.drum!.arm[DA.speed]).toBe(0);
      expect(straws(w)).toHaveLength(0);
      for (const i of seats) expect(w.seats.weapon[i]).toBe(EL.sigil);
      run(w, T(YARD_LESSON.longest));
      expect(phase(w)).toBe(DRUM_PHASE.done);
      run(w, T(DRUM.replay));
      expect(phase(w)).toBe(DRUM_PHASE.calm);
      expect(straws(w)).toHaveLength(8);
    });
  }

  it('asks less when someone leaves, never more when someone joins', () => {
    const w = drum(3);
    goWild(w, [0, 1, 2]);
    expect(st(w)[DS.need]).toBe(DRUM.cracks + 2);
    w.seats.active[2] = 0; w.bodies.kind[2] = KIND.none;
    run(w, 2);
    expect(st(w)[DS.need]).toBe(DRUM.cracks + 1);
    step(w, inputs({ 2: { buttons: BTN.join }, 3: { buttons: BTN.join } }));
    run(w, 2);
    expect(w.seats.active.filter((a) => a).length).toBe(MAX_SEATS);
    expect(st(w)[DS.need]).toBe(DRUM.cracks + 1);
  });

  it('lets any blow crack it once the brake has bitten, and stops at stopAt whatever happened', () => {
    const w = drum(2);
    goWild(w, [0, 1]);
    run(w, T(DRUM.brakeAt) - st(w)[DS.fight] - 2);
    expect(phase(w)).toBe(DRUM_PHASE.wild);
    run(w, T(2));
    expect(phase(w)).toBe(DRUM_PHASE.brake);
    expect(1 / w.drum!.arm[DA.speed] / 60).toBeCloseTo(DRUM.brakeTurn, 1);
    atBrass(w, [0, 1]);
    strike(w, 0, drumAt(w));
    expect(st(w)[DS.cracks]).toBe(1);
    run(w, T(DRUM.stopAt) - st(w)[DS.fight] - 2);
    expect(phase(w)).toBe(DRUM_PHASE.brake);
    run(w, 4);
    expect(phase(w)).toBe(DRUM_PHASE.split);
    for (const i of [0, 1]) expect(w.seats.weapon[i]).toBe(EL.sigil);
  });

  it('only nudges a friend, and not at all once it is loose', () => {
    const w = drum(2);
    conjure(w, [0, 1]);
    const beside = () => { stand(w, 0, 9, 0.25); stand(w, 1, 10.2, 0.25); };
    const [x, y] = [drumAt(w)[0], drumAt(w)[1] + 12];
    beside();
    strike(w, 0, [x, y]);
    expect(w.bodies.hp[1]).toBe(w.bodies.maxHp[1]);
    expect(radius(w, 1)).toBeGreaterThan(10.2);
    breakLoose(w);
    conjure(w, [0, 1]);
    beside();
    strike(w, 0, [x, y]);
    expect(radius(w, 1)).toBeCloseTo(10.2, 6);
    expect(w.bodies.hp[1]).toBe(w.bodies.maxHp[1]);
  });

  it('rolls back and replays to the same bytes', () => {
    const play = (): World => { const w = drum(2); goWild(w, [0, 1]); return w; };
    const w = play();
    atBrass(w, [0, 1]);
    const s = snapshot(w);
    const go = () => { heavy(w, [0, 1]); run(w, 200); return hashWorld(w); };
    const first = go();
    restore(w, s);
    expect(go()).toBe(first);
  });
});
