/** The flooded cistern (cistern.ts): a fight on walkways over water, whose callers are won one after the other. */
import { beforeAll, describe, expect, it } from 'vitest';
import { ARCH, CHALLENGES, EL, KIND, MAX_SEATS, NO_INPUT, PLACES, SURF, T, cellAt, createWorld, gateSlot, hashWorld, indoorsClip, loadRoom, restore, snapshot, step, touchWater, wadeAt, type World } from '../src/index';
import { CISTERN, risesAt } from '../src/cistern';

const f = CHALLENGES.find((c) => c.id === 'flooded-cistern')!, [px, py] = PLACES[f.place], still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const world = (): World => createWorld(7, 1, { room: 'challenge', checkpoint: f.id });
/** Seat 0 stands at x, y of the fight for so many s and comes to no harm. */
const stay = (w: World, secs: number, x = -11, y = 7.25): void => { const b = w.bodies; for (let t = 0; t < T(secs); t++) { b.x[0] = px + x; b.y[0] = py + y; b.hp[0] = b.maxHp[0]; b.down[0] = 0; step(w, still); } };
const foes = (w: World, arch?: number): number[] => [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 && (arch === undefined || w.bodies.arch[i] === arch));
const wet = (w: World, x: number, y: number): boolean => w.terrain.water[cellAt(w, px + x, py + y)] > 0;
const on = (): World => { const w = world(); w.enc.state[2] = 1; return w; };

beforeAll(async () => { await loadRoom('challenge'); });

describe('the flooded cistern', () => {
  it('has water beside its walkways, which freezes, and none in another fight at the same place', () => {
    const w = world();
    expect(wadeAt(w, px - 2, py + 3)).toBeGreaterThan(0.9); expect(wadeAt(w, px - 7, py + 3)).toBe(0); expect(wadeAt(w, px - 20, py)).toBe(0);
    const c = cellAt(w, px - 2, py + 3); touchWater(w, c, EL.cold, 1);
    expect(w.surf.kind[c]).toBe(SURF.floe); expect(wadeAt(w, px - 2, py + 3)).toBe(0);
    const other = CHALLENGES.find((q) => q.place === f.place && !q.water)!;
    expect(wadeAt(createWorld(7, 1, { room: 'challenge', checkpoint: other.id }), px - 2, py + 3)).toBe(0);
  });

  it('puts everybody on a walkway and everyone who rises in the water, clear of its walls', () => {
    const w = world(), wrong: string[] = [], near = (x: number, y: number): number => Math.min(...f.rocks!.map(([a, b, c, d]) => Math.hypot(Math.max(Math.min(a, c) - x, 0, x - Math.max(a, c)), Math.max(Math.min(b, d) - y, 0, y - Math.max(b, d)))));
    for (const [x, y] of f.water!.rises) if (!wet(w, x, y) || !wet(w, x + CISTERN.beside, y) || near(x, y) < 0.6) wrong.push(`rises ${x}, ${y}`);
    for (const g of f.groups) for (const [who, x, y] of g.who) if (wet(w, x, y) || near(x, y) < 0.5) wrong.push(`${who} ${x}, ${y}`);
    expect(wrong).toEqual([]);
  });

  it('calls two out of the water every so often, near the wizard and not on top of them, up to a most', () => {
    const w = on(), before = foes(w).length;
    stay(w, f.sends!.every - 0.2); expect(foes(w).length).toBe(before);
    stay(w, 0.4); const came = foes(w).slice(-2); expect(foes(w).length).toBe(before + 2);
    for (const i of came) { const d = Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0]); expect(w.bodies.down[i]).toBeGreaterThan(0); expect(d).toBeGreaterThan(CISTERN.apart - 0.5); expect(d).toBeLessThan(12); }
    stay(w, 40); expect(foes(w).length).toBeLessThanOrEqual(f.sends!.most + 1);
    expect(risesAt(w, f, [['skeleton', 0, 0], ['skeleton', 0, 0]], 0)).not.toEqual(risesAt(w, f, [['skeleton', 0, 0], ['skeleton', 0, 0]], 1));
  });

  it('opens the gate when the first who calls falls, and is won with the second, whoever else stands', () => {
    const w = on(); stay(w, 0.1);
    expect(gateSlot(w, f)).toBeGreaterThan(0); expect(indoorsClip(w, px - 13, py + 7.25, px - 17, py + 7.25)).toBeLessThan(1);
    w.bodies.hp[foes(w, ARCH.necromancer)[0]] = 0; stay(w, 0.1);
    expect(gateSlot(w, f)).toBe(-1); expect(indoorsClip(w, px - 13, py + 7.25, px - 17, py + 7.25)).toBe(1);
    expect(foes(w, ARCH.necromancer).length).toBe(1); expect(w.enc.state[3]).toBe(0);
    w.bodies.hp[foes(w, ARCH.necromancer)[0]] = 0; stay(w, 0.1);
    expect(foes(w)).toEqual([]); expect(w.enc.state[3]).toBeGreaterThan(0);
  });

  it('has a caller who keeps across the water until somebody comes near', () => {
    const w = on(), n = foes(w, ARCH.necromancer)[0]; stay(w, 12, -14, 8);
    expect(Math.hypot(w.bodies.x[n] - px + 0.75, w.bodies.y[n] - py + 7.5)).toBeLessThan(1.5);
  });

  it('has walls that no blow throws anybody through, in its corners too', () => {
    const w = on(), b = w.bodies, out: string[] = [];
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.hp[i] = b.maxHp[i] = 1e9;
    for (const v of [30, 45, 60]) for (const [x, y] of [[-14.3, 8.3], [14.3, 8.3], [0, 8.3], [14.3, 0], [0, -8.3]]) for (let a = 0; a < 16; a++) {
      b.x[0] = px + x; b.y[0] = py + y; b.vx[0] = b.vy[0] = 0; b.kx[0] = v * Math.cos((a * Math.PI) / 8); b.ky[0] = v * Math.sin((a * Math.PI) / 8);
      for (let t = 0; t < 20; t++) { b.hp[0] = b.maxHp[0]; b.down[0] = 0; for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) { b.stun[i] = 9; b.x[i] = px + 7; b.y[i] = py - 5; } step(w, still); }
      if (Math.abs(b.x[0] - px) > 15 || Math.abs(b.y[0] - py) > 9) out.push(`${v} u/s from ${x}, ${y}, way ${a}`);
    }
    expect(out).toEqual([]);
  });

  it('goes on the same from a snapshot', () => {
    const w = on(); stay(w, 10); const s = snapshot(w), a: number[] = [], b: number[] = [];
    for (const out of [a, b]) { restore(w, s); for (let k = 0; k < 5; k++) { stay(w, 1); out.push(hashWorld(w)); } }
    expect(a).toEqual(b);
  });
});
