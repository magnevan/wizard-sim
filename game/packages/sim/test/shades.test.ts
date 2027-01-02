/** The three shades (shades.ts), in the room of fights, by the sim's own steps. why: design/2027-01-02-shades-turn-running-against-you */
import { beforeAll, describe, expect, it } from 'vitest';
import { AIM_UNIT, ARCH, EV, KIND, MAX_SEATS, NO_INPUT, SHADE, T, armOf, createWorld, hashWorld, loadRoom, quantize, restore, smoky, snapshot, spawnEnemy, step, sunk, type PlayerInput, type World } from '../src';
import { solidShare } from '../src/shades';
import { AI } from '../src/world';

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
