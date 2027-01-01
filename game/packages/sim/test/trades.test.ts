/** What enemies who cast do with CASTERS.trades on (trades.ts), on the empty field of the fights room. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ARCH, CASTERS, EL, KIND, MAX_SEATS, NO_INPUT, SPOT, SURF, T, TRADE, cloudOf, createWorld, giveElement, paneOf, restore, snapshot, spawnEnemy, step, surfAt, hashWorld, type World } from '../src';
import { undoCaster } from '../src/casters';
import { disruptEnemy } from '../src/enemy-magic';

beforeEach(() => { CASTERS.trades = 1; });
afterEach(() => { CASTERS.trades = 0; });

const field = (): World => { const w = createWorld(7, 1, { room: 'challenge' }); w.enc.state[2] = 1; return w; };
/** One of `arch`, `dx` u to the right of the wizard and `dy` down. */
const put = (w: World, arch: number, dx: number, dy: number, el = 0): number => { const i = spawnEnemy(w, arch, w.bodies.x[0] + dx, w.bodies.y[0] + dy); if (el) giveElement(w, i, el, 0); return i; };
/** Runs `s` seconds, or until `done`; the wizard is kept where `at` says (by default where they are). */
function run(w: World, s: number, o: { done?: () => boolean; at?: (t: number) => [number, number]; well?: boolean } = {}): boolean {
  const b = w.bodies, x = b.x[0], y = b.y[0];
  for (let t = 0; t < T(s); t++) {
    if (o.done?.()) return true;
    const [px, py] = o.at?.(t) ?? [x, y];
    b.x[0] = px; b.y[0] = py; if (o.well !== false) b.hp[0] = b.maxHp[0];
    step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]);
  }
  return !!o.done?.();
}
const fires = (w: World, x: number, y: number, r: number): number => { let n = 0; for (let dx = -r; dx <= r; dx += 0.5) for (let dy = -r; dy <= r; dy += 0.5) if (surfAt(w, x + dx, y + dy) === SURF.fire) n++; return n; };

describe('what a caster does by his trade', () => {
  it('Fire: a wall across the way a wizard runs, not under them, and Arcane on him puts it out', () => {
    const w = field(), b = w.bodies, c = put(w, ARCH.cultPriest, -9, 0, EL.fire), x = b.x[0], y = b.y[0];
    const runs = (t: number): [number, number] => { b.vx[0] = 5.5; return [x + (5.5 * t) / 60, y]; };
    expect(run(w, 3, { at: runs, done: () => w.magic!.laid[c] > 0 })).toBe(true);
    const far = w.magic!.lx[c] - b.x[0];
    expect(far).toBeGreaterThan(1); expect(Math.abs(w.magic!.ly[c] - y)).toBeLessThan(1);
    expect(surfAt(w, b.x[0], b.y[0])).not.toBe(SURF.fire);
    expect(surfAt(w, w.magic!.lx[c], w.magic!.ly[c])).toBe(SURF.fire);
    undoCaster(w, c);
    expect(fires(w, w.magic!.lx[c], w.magic!.ly[c], 5)).toBe(0);
  });

  it('a hit breaks off what he is casting, and what he has laid burns on', () => {
    const w = field(), b = w.bodies, c = put(w, ARCH.shaman, 9, 0, EL.fire);
    run(w, 4, { done: () => w.magic!.laid[c] > 0 });
    b.hp[c] -= 20; run(w, 0.1);
    expect(w.magic!.cast[c]).toBe(0);
    expect(fires(w, w.magic!.lx[c], w.magic!.ly[c], 5)).toBeGreaterThan(10);
  });

  it('Fire: burns none of their own, and a caster waits before it', () => {
    const w = field(), b = w.bodies, c = put(w, ARCH.shaman, 9, 0, EL.fire), g = put(w, ARCH.swarmer, 9, 6), p = put(w, ARCH.cultPriest, 12, 0, EL.fire);
    run(w, 4, { done: () => w.magic!.laid[c] > 0 });
    for (const [i, x, y] of [[g, w.magic!.lx[c], w.magic!.ly[c]], [p, w.magic!.lx[c] - 3, w.magic!.ly[c]]]) { b.x[i] = x; b.y[i] = y; }
    b.stun[g] = T(1); run(w, 0.5); expect(b.burn[g]).toBe(0); expect(b.hp[g]).toBe(b.maxHp[g]);
    b.hp[c] = 0; b.stun[g] = T(2); b.x[g] = w.magic!.lx[c]; b.y[g] = w.magic!.ly[c]; run(w, 0.5); expect(surfAt(w, b.x[g], b.y[g])).toBe(SURF.fire); expect(b.burn[g]).toBe(0);
    for (let t = 0; t < 120; t++) { run(w, 0.02); expect(surfAt(w, b.x[p], b.y[p])).not.toBe(SURF.fire); }
  });

  it('Frost: a cloud that comes to a wizard who stands, slows and then hurts them, and goes with its maker', () => {
    const w = field(), b = w.bodies, c = put(w, ARCH.cultPriest, 8, 0, EL.cold);
    expect(run(w, 3, { done: () => !!cloudOf(w, c) })).toBe(true);
    const from = cloudOf(w, c)!.x;
    run(w, 1); expect(cloudOf(w, c)!.x).toBeCloseTo(from - TRADE.cold.pace, 0);
    expect(run(w, 4, { done: () => w.trades!.stood[0] > 0 })).toBe(true);
    const hp = b.hp[0] = b.maxHp[0];
    run(w, 0.7, { well: false }); expect(b.hp[0]).toBe(hp); expect(b.chill[0]).toBeGreaterThan(0.1);
    run(w, 1.5, { well: false }); expect(b.hp[0]).toBeLessThan(hp - 3); expect(b.frozen[0]).toBe(0);
    b.hp[c] = 0; run(w, 0.1); expect(cloudOf(w, c)).toBeNull();
  });

  it('Life: mends a big one before a small one that is worse off, and a wizard in the beam gets it instead', () => {
    const w = field(), b = w.bodies, c = put(w, ARCH.cultPriest, 10, 0, EL.life), big = put(w, ARCH.brute, 10, 6), small = put(w, ARCH.swarmer, 10, -5);
    for (const i of [big, small]) { b.hp[i] = b.maxHp[i] * (i === big ? 0.5 : 0.2); b.stun[i] = T(20); }
    const was = b.hp[big], less = b.hp[small];
    run(w, 2);
    expect(w.magic!.onto[c]).toBe(big); expect(b.hp[big]).toBeGreaterThan(was + 15); expect(b.hp[small]).toBe(less);
    b.hp[0] = 40; const now = b.hp[big];
    run(w, 1, { at: () => [(b.x[c] + b.x[big]) / 2, (b.y[c] + b.y[big]) / 2], well: false });
    expect(b.hp[0]).toBeGreaterThan(50); expect(b.hp[big]).toBeLessThan(now + 2);
  });

  it('Glass: a wide pane that comes on before the archers, never through a wizard', () => {
    const w = field(), b = w.bodies, wl = w.walls, c = put(w, ARCH.cultPriest, 14, 0, EL.shield), bows = [-3, 0, 3].map((dy) => put(w, ARCH.caster, 12, dy));
    for (const i of bows) b.stun[i] = T(30);
    expect(run(w, 4, { done: () => paneOf(w, c) >= 0 })).toBe(true);
    const k = paneOf(w, c), wide = (): number => Math.hypot(wl.x2[k] - wl.x1[k], wl.y2[k] - wl.y1[k]), mid = (): number => (wl.x1[k] + wl.x2[k]) / 2, from = mid();
    expect(wide()).toBeCloseTo(TRADE.shield.wide); expect(wl.hp[k]).toBe(TRADE.shield.pool);
    run(w, 4);
    expect(mid()).toBeLessThan(from - 1); expect(mid()).toBeGreaterThan(b.x[0] + 0.9); expect(wl.type[k]).toBeGreaterThan(0);
  });

  it('Glass: its caster comes on with it from afar, and stays by it when a wizard holds it up', () => {
    const w = field(), b = w.bodies, c = put(w, ARCH.cultPriest, 10, 0, EL.shield), f = put(w, ARCH.caster, 12, 2); b.stun[f] = T(60);
    expect(run(w, 4, { done: () => paneOf(w, c) >= 0 })).toBe(true);
    b.x[c] = b.x[0] + 22; b.x[f] = b.x[0] + 24; run(w, 2); expect(b.x[c] - b.x[0]).toBeLessThan(19);
    const wl = w.walls, k = paneOf(w, c), off = (): number => Math.hypot((wl.x1[k] + wl.x2[k]) / 2 - b.x[c], (wl.y1[k] + wl.y2[k]) / 2 - b.y[c]);
    run(w, 8, { at: () => [(wl.x1[k] + wl.x2[k]) / 2 - 0.9, (wl.y1[k] + wl.y2[k]) / 2] }); expect(off()).toBeLessThan(3.5);
  });

  it('Bones: a necromancer calls the fallen up, and with him they all drop', () => {
    const w = field(), b = w.bodies, c = put(w, ARCH.necromancer, 12, 0, EL.cold), s = put(w, ARCH.skeleton, 11, 3);
    const dead = (): number => b.kind.filter((k, i) => i >= MAX_SEATS && k === KIND.enemy && b.hp[i] > 0 && b.arch[i] === ARCH.skeleton).length;
    run(w, 0.1); b.hp[s] = 0; run(w, 0.2);
    expect(dead()).toBe(0); expect(w.trades!.kind.filter((k) => k === SPOT.bones).length).toBe(1);
    expect(run(w, 8, { done: () => dead() > 0 })).toBe(true);
    b.hp[c] = 0; run(w, 0.2);
    expect(dead()).toBe(0);
  });

  it('Frost: whoever walks on gets out of the cloud, and the soaked do not freeze in it', () => {
    const w = field(), b = w.bodies, c = put(w, ARCH.cultPriest, 8, 0, EL.cold), right = { ...NO_INPUT, moveX: -127 };
    run(w, 6, { done: () => w.trades!.stood[0] > T(0.9) });
    b.hp[0] = b.maxHp[0]; b.wet[0] = 1; b.soak[0] = 1;
    for (let t = 0; t < T(2.5) && w.trades!.stood[0]; t++) { step(w, [right, NO_INPUT, NO_INPUT, NO_INPUT]); expect(b.frozen[0]).toBe(0); }
    expect(w.trades!.stood[0]).toBe(0); expect(cloudOf(w, c)).not.toBeNull(); expect(b.hp[0]).toBeGreaterThan(b.maxHp[0] - 15);
  });

  it('Glass: covers the archers on its caster\'s side, not the middle of a ring round the wizard; stands while he is stunned; and is let go once he is alone', () => {
    const w = field(), b = w.bodies, wl = w.walls, c = put(w, ARCH.cultPriest, 12, 0, EL.shield), bows = [[8, 0], [-8, 0], [0, 8], [0, -8]].map(([x, y]) => put(w, ARCH.caster, x, y));
    for (const i of bows) b.stun[i] = T(60);
    expect(run(w, 4, { done: () => paneOf(w, c) >= 0 })).toBe(true);
    const k = paneOf(w, c), mid = (): [number, number] => [(wl.x1[k] + wl.x2[k]) / 2 - b.x[0], (wl.y1[k] + wl.y2[k]) / 2 - b.y[0]];
    run(w, 5);
    const [x, y] = mid(); expect(Math.hypot(b.x[0] + x - b.x[c], b.y[0] + y - b.y[c])).toBeLessThan(TRADE.shield.held + 0.3); expect(x).toBeGreaterThan(2.5); expect(x).toBeLessThan(8); expect(Math.abs(y)).toBeLessThan(2);
    b.stun[c] = T(2); b.x[bows[0]] += 4; run(w, 1); expect(mid()[0]).toBeCloseTo(x, 1);
    for (const i of bows) b.hp[i] = 0;
    b.stun[c] = 0; run(w, 0.1); expect(paneOf(w, c)).toBe(-1); expect(run(w, 10, { done: () => w.magic!.el[c] === EL.fire })).toBe(true);
  });

  it('Bones: a hit or Arcane breaks off a call, more than once, and several who call keep to the most there can be', () => {
    const w = field(), b = w.bodies, c = put(w, ARCH.necromancer, 12, 0), s = put(w, ARCH.skeleton, 11, 3), calls = (): boolean => w.trades!.of[c] > 0;
    b.stun[s] = T(1); run(w, 0.1); b.hp[s] = 0;
    expect(run(w, 8, { done: calls })).toBe(true); b.hp[c] -= 20; run(w, 0.1); expect(calls()).toBe(false);
    expect(run(w, 8, { done: calls })).toBe(true); expect(disruptEnemy(w, c, 1)).toBe(1); expect(calls()).toBe(false); expect(b.stun[c]).toBeGreaterThan(0);
    run(w, 4); b.stun[c] = 0; expect(disruptEnemy(w, c, 1)).toBe(1); expect(b.stun[c]).toBeGreaterThan(0);
    const q = field(), many = [0, 1, 2].map((k) => put(q, ARCH.necromancer, 14, k * 2)); let most = 0;
    for (let k = 0; k < 12; k++) { const j = put(q, ARCH.skeleton, 9 + (k % 4), -6 + k); run(q, 0.05); q.bodies.hp[j] = 0; run(q, 0.05); }
    for (let t = 0; t < 60; t++) { run(q, 1); most = Math.max(most, q.bodies.kind.filter((k, i) => i >= MAX_SEATS && k === KIND.enemy && q.bodies.hp[i] > 0 && q.bodies.arch[i] === ARCH.skeleton).length); for (const i of many) q.bodies.hp[i] = q.bodies.maxHp[i]; }
    expect(most).toBe(TRADE.bones.most);
  });

  it('is all in the snapshot, and nothing of it happens with the knob at 0', () => {
    const w = field(); put(w, ARCH.cultPriest, 9, 0, EL.fire); put(w, ARCH.shaman, 9, 5, EL.cold); put(w, ARCH.necromancer, 12, 0); const s = put(w, ARCH.skeleton, 11, 3);
    run(w, 3); w.bodies.hp[s] = 0; run(w, 1);
    const at = snapshot(w); run(w, 4); const first = hashWorld(w); restore(w, at); run(w, 4); expect(hashWorld(w)).toBe(first);
    CASTERS.trades = 0;
    const q = field(); const p = put(q, ARCH.cultPriest, 9, 0, EL.fire), c = put(q, ARCH.shaman, 9, 5, EL.cold); run(q, 4);
    expect(q.magic!.cast[p]).toBe(0); expect(cloudOf(q, c)).toBeNull(); expect(q.trades!.kind.some((k) => k > 0)).toBe(false);
  });
});
