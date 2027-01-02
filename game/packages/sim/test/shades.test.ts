/** The three shades (shades.ts), in the room of fights, by the sim's own steps. why: design/2027-01-02-shades-turn-running-against-you */
import { beforeAll, describe, expect, it } from 'vitest';
import { AIM_UNIT, ARCH, EV, KIND, MAX_SEATS, NO_INPUT, SHADE, T, armOf, createWorld, hashWorld, loadRoom, quantize, restore, smoky, snapshot, spawnEnemy, step, sunk, type PlayerInput, type World } from '../src';
import { solidShare } from '../src/shades';
import { putThorns } from '../src/thorns';
import { AI, WARD } from '../src/world';

beforeAll(async () => { await loadRoom('challenge'); });
const MID = [-74, -51] as const;
/** An open lawn with these on it, hunting, u from the wizard. */
function lawn(...who: [arch: number, x: number, y: number][]): { w: World; ids: number[] } {
  const w = createWorld(7, 1, { room: 'challenge', checkpoint: 'smoke-in-the-grass' }), b = w.bodies;
  for (let i = MAX_SEATS; i < b.kind.length; i++) b.kind[i] = KIND.none;
  const ids = who.map(([arch, x, y]) => spawnEnemy(w, arch, MID[0] + x, MID[1] + y, { face: 0.25 }));
  [b.x[0], b.y[0]] = MID;
  return { w, ids };
}
/** Runs `n` ticks: the wizard is well, and is moved by `each`. */
const run = (w: World, n: number, each?: (t: number) => void, p: Partial<PlayerInput> = {}): number[] => {
  const seen: number[] = [];
  for (let t = 0; t < n; t++) { w.bodies.hp[0] = w.bodies.maxHp[0]; each?.(t); step(w, [quantize({ ...NO_INPUT, ...p }), NO_INPUT, NO_INPUT, NO_INPUT]); for (const e of w.events) if (e.ev) seen.push(e.ev); }
  return seen;
};
const until = (w: World, s: number, done: () => boolean, each?: (t: number) => void): boolean => { for (let t = 0; t < T(s); t++) { if (done()) return true; run(w, 1, () => each?.(t)); } return done(); };
const place = (w: World, x: number, y: number): void => { w.bodies.x[0] = MID[0] + x; w.bodies.y[0] = MID[1] + y; };

describe('a shade', () => {
  it('is smoke until it rises, and a blow finds little of it there; then it is whole', () => {
    const { w, ids: [i] } = lawn([ARCH.shade, 0, -9]);
    run(w, 5);
    expect([smoky(w, i), solidShare(w, i)]).toEqual([true, SHADE.smoke.share]);
    expect(until(w, 6, () => w.bodies.ai[i] === AI.windup)).toBe(true);
    expect([smoky(w, i), solidShare(w, i)]).toEqual([false, 1]);
    expect(until(w, 3, () => smoky(w, i))).toBe(true);
  });

  it('stands up where you are running to, and misses who turns back as it rises', () => {
    const blows = (turns: boolean): number => {
      const { w, ids: [i] } = lawn([ARCH.shade, 0, -6]), b = w.bodies;
      let way = 1, struck = 0, was = b.hp[0];
      for (let t = 0; t < T(5); t++) {
        if (turns && b.ai[i] === AI.windup && b.aiT[i] === T(SHADE.rise.aims) + 2) way = -1;
        b.hp[0] = was = b.maxHp[0];
        step(w, [quantize({ ...NO_INPUT, moveX: way * 127, aimX: (way * 5) / AIM_UNIT }), NO_INPUT, NO_INPUT, NO_INPUT]);
        if (b.hp[0] < was) struck++;
        if (b.ai[i] === AI.cooldown) break;
      }
      return struck;
    };
    expect([blows(false), blows(true)]).toEqual([1, 0]);
  });

  it('never more than two stand up at one wizard at a time', () => {
    const { w, ids } = lawn(...[0, 1, 2, 3, 4, 5].map((k): [number, number, number] => [ARCH.shade, Math.cos(k) * 7, Math.sin(k) * 7]));
    let most = 0, rose = 0;
    run(w, T(20), () => { const up = ids.filter((i) => w.bodies.ai[i] !== AI.approach).length; most = Math.max(most, up); if (up) rose++; });
    expect(most).toBe(SHADE.smoke.up);
    expect(rose).toBeGreaterThan(T(5));
  });

  it('reaches a wizard in stone armour, whose slabs take it', () => {
    const { w, ids: [i] } = lawn([ARCH.shade, 0, -5]);
    w.seats.ward[0] = WARD.stone; w.seats.wardBy[0] = 0; w.seats.wardHp[0] = w.seats.wardMax[0] = 60;
    const all = (): number => w.seats.ward[0] === WARD.stone ? w.seats.wardHp[0] : 0, was = all();
    until(w, 8, () => w.bodies.ai[i] === AI.cooldown);
    expect(all()).toBeLessThan(was);
  });
});

describe('a follower', () => {
  it('walks in your footsteps, not straight at you', () => {
    const { w, ids: [i] } = lawn([ARCH.follower, -9, 0]), b = w.bodies;
    // (a right angle: 8 u to the right, then 8 u up)
    let off = 0;
    run(w, T(4), (t) => { const s = Math.min(16, (t / 60) * 5.5); place(w, Math.min(8, s), -Math.max(0, s - 8)); if (b.x[i] > MID[0] + 1) off = Math.max(off, Math.min(Math.abs(b.y[i] - MID[1]), Math.abs(b.x[i] - MID[0] - 8))); });
    expect(b.x[i]).toBeGreaterThan(MID[0] + 1);
    expect(off).toBeLessThan(1);
  });

  it('goes under where you blinked and comes up where you landed', () => {
    const { w, ids: [i] } = lawn([ARCH.follower, -6, 0]);
    run(w, T(1), (t) => place(w, (t / 60) * 5.5, 0));
    const hop = (t: number): void => place(w, 5.5 + (t / 60) * 5.5, 8);
    expect(until(w, 4, () => sunk(w, i), hop)).toBe(true);
    expect(solidShare(w, i)).toBe(0);
    expect(until(w, 2, () => !sunk(w, i), (t) => place(w, 16 + (t / 60) * 5.5, 8))).toBe(true);
    expect(Math.abs(w.bodies.y[i] - MID[1] - 8)).toBeLessThan(0.6);
  });

  it('comes round a wall that stands across the footsteps', () => {
    const { w, ids: [i] } = lawn([ARCH.follower, -7, 0]);
    run(w, T(1.6), (t) => place(w, (t / 60) * 5.5, 0));
    w.bodies.x[i] = MID[0] - 2; w.bodies.y[i] = MID[1];
    putThorns(w, 0, { x1: MID[0] + 1, y1: MID[1] - 3, x2: MID[0] + 1, y2: MID[1] + 3 });
    expect(until(w, 8, () => Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0]) < 2.5, () => place(w, 12, 0))).toBe(true);
  });
});

describe('a hurt shade', () => {
  const hurt = (w: World, i: number, k = 0.4): void => { w.bodies.hp[i] = w.bodies.maxHp[i] * k; };
  it.each([ARCH.shade, ARCH.follower, ARCH.tallShade])('of kind %i slips away once as smoke, is gone, and comes back no better off', (arch) => {
    const { w, ids: [i] } = lawn([arch, 0, -5]), b = w.bodies;
    run(w, 20, () => place(w, 0, 0)); hurt(w, i); run(w, 2, () => place(w, 0, 0));
    expect(smoky(w, i)).toBe(true); expect(solidShare(w, i)).toBe(SHADE.smoke.share);
    const near = Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]);
    expect(until(w, 2, () => sunk(w, i), () => place(w, 0, 0))).toBe(true);
    expect(Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0])).toBeGreaterThan(near + 2);
    expect(solidShare(w, i)).toBe(0);
    expect(until(w, 4, () => !sunk(w, i), () => place(w, 0, 0))).toBe(true);
    expect(Math.abs(Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) - SHADE.slips.back)).toBeLessThan(0.5);
    expect(b.hp[i]).toBeCloseTo(b.maxHp[i] * 0.4);
    hurt(w, i, 0.1); let gone = false; run(w, T(2), () => { place(w, 0, 0); gone ||= sunk(w, i); });
    expect(gone).toBe(false);
  });
  it('stays where ice holds it, and a blow that is enough ends it on its way', () => {
    const { w, ids: [i, j] } = lawn([ARCH.shade, 0, -5], [ARCH.shade, 3, -5]), b = w.bodies;
    run(w, 5); b.frozen[i] = T(3); hurt(w, i); hurt(w, j); run(w, 5);
    expect(smoky(w, i)).toBe(false); expect(smoky(w, j)).toBe(true);
    b.hp[j] = 0; run(w, 2); expect(b.kind[j]).not.toBe(KIND.enemy);
  });
});

describe('a tall shade', () => {
  it('sweeps its arm over who stands off from it, and past who stands close', () => {
    const struck = (y: number): boolean => {
      const { w, ids: [i] } = lawn([ARCH.tallShade, 0, -7]), b = w.bodies;
      let hit = false;
      const swept = until(w, 6, () => { const a = armOf(w, i); return !!a && a.u >= 0; }, () => place(w, 0, 0));
      for (let t = 0; t < T(SHADE.arm.secs) + 2; t++) { place(w, 0, b.y[i] - MID[1] + y); const was = (b.hp[0] = b.maxHp[0]); step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); if (b.hp[0] < was) hit = true; }
      expect(swept).toBe(true);
      return hit;
    };
    expect([struck(6), struck(1.8)]).toEqual([true, false]);
  });

  it('strikes a wizard once in a sweep, whether they run with it or against it, and does not let them through', () => {
    const wrong: string[] = [];
    for (const from of [-3.5, -5, -6.5]) for (const way of [-1, 0, 1]) {
      const { w, ids: [i] } = lawn([ARCH.tallShade, 0, from]), b = w.bodies, move = quantize({ ...NO_INPUT, moveX: way * 127, aimX: way * 200 });
      until(w, 6, () => { const a = armOf(w, i); return !!a && a.u >= 0; }, () => place(w, 0, 0));
      const side = (): number => { const a = armOf(w, i)!, turn = Math.atan2(b.y[0] - b.y[i], b.x[0] - b.x[i]) / (2 * Math.PI) - a.at; return Math.sign((turn - Math.round(turn)) * (a.to - a.at || 1)); };
      const before = side();
      let hits = 0, after = before;
      while (b.ai[i] === AI.dash) { const was = (b.hp[0] = b.maxHp[0]); if (armOf(w, i)!.u < 0.97) after = side(); step(w, [move, NO_INPUT, NO_INPUT, NO_INPUT]); if (b.hp[0] < was) hits++; }
      const d = Math.hypot(b.x[0] - b.x[i], b.y[0] - b.y[i]);
      if (hits > 1 || (before > 0 && after < 0 && !hits && d > SHADE.arm.inner && d < SHADE.arm.long)) wrong.push(`${from} ${way}: ${hits}`);
    }
    expect(wrong).toEqual([]);
  });

  it('says so when it begins to sweep', () => {
    const { w } = lawn([ARCH.tallShade, 0, -7]);
    expect(run(w, T(4), () => place(w, 0, 0))).toContain(EV.shadeSweeps);
  });
});

it('plays on the same after a rollback', () => {
  const { w } = lawn([ARCH.shade, 3, -6], [ARCH.follower, -6, 0], [ARCH.tallShade, 0, -8]), go = (): number => { for (let t = 0; t < T(4); t++) step(w, [quantize({ ...NO_INPUT, moveX: t % 90 < 45 ? 127 : -127 }), NO_INPUT, NO_INPUT, NO_INPUT]); return hashWorld(w); };
  run(w, T(2));
  const at = snapshot(w), one = go();
  restore(w, at);
  expect(go()).toBe(one);
});
