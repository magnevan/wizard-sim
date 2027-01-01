import { beforeAll, describe, expect, it } from 'vitest';
import { ARCH, CHALLENGES, EL, KIND, MAX_BODIES, MAX_SEATS, NO_INPUT, N_EL, SPOT, T, TWIST, createWorld, hashWorld, loadRoom, restore, snapshot, step, stoneCharged, type World } from '../src';
import { N, PIECES } from '../src/twists';

const idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const run = (w: World, until: () => boolean, most = 20): boolean => { for (let n = 0; n < T(most); n++) { step(w, idle); if (until()) return true; } return false; };
const of = (w: World, arch: number): number[] => Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === arch && w.bodies.hp[i] > 0);
const spots = (w: World, kind: number): number => w.twist!.kind.filter((k) => k === kind).length;
/** The fight, with the wizard as sturdy as it takes. */
function begun(id: string): World {
  const w = createWorld(3, 1, { room: 'challenge', checkpoint: id });
  w.bodies.hp[0] = w.bodies.maxHp[0] = 1e6;
  return w;
}
const won = (w: World): boolean => w.enc.state[3] > 0;

describe('fights with a rule of their own', () => {
  beforeAll(async () => { await loadRoom('challenge'); });

  it('tell their rule, and no other fight has one', () => {
    for (const f of CHALLENGES) expect(!!f.twist, f.id).toBe(!!f.rule);
    expect(createWorld(1, 1, { room: 'challenge', checkpoint: 'two-stones' }).twist).toBeNull();
  });

  it('go on the same from a snapshot', () => {
    for (const f of CHALLENGES.filter((q) => q.twist)) {
      const w = createWorld(5, 1, { room: 'challenge', checkpoint: f.id });
      for (let n = 0; n < T(6); n++) step(w, idle);
      const at = snapshot(w);
      for (let n = 0; n < T(4); n++) step(w, idle);
      const then = hashWorld(w);
      restore(w, at);
      for (let n = 0; n < T(4); n++) step(w, idle);
      expect(hashWorld(w), f.id).toBe(then);
    }
  });

  it('a keg goes off on the goblins beside it when its bearer falls, and the others are as they were', () => {
    const w = begun('powder-runners'), b = w.bodies, keg = w.twist!.has.indexOf(1), near = of(w, ARCH.swarmer).filter((i) => i !== keg && !w.twist!.has[i]);
    step(w, idle);
    for (const i of near) { b.x[i] = b.x[keg] + 1; b.y[i] = b.y[keg]; }
    b.hp[keg] = 0;
    const hp = b.hp[near[0]];
    expect(run(w, () => b.hp[near[0]] < hp, 1)).toBe(true);
    expect(w.twist!.has[keg]).toBe(0);
  });

  it('the dead get up where they fell, and all drop with the last caller', () => {
    const w = begun('bone-callers'), b = w.bodies;
    step(w, idle);
    const dead = of(w, ARCH.skeleton); for (const i of dead) b.hp[i] = 0;
    expect(run(w, () => spots(w, SPOT.bones) === dead.length, 1)).toBe(true);
    expect(run(w, () => of(w, ARCH.skeleton).some((i) => b.down[i] > 0), 8)).toBe(true);
    for (const i of of(w, ARCH.necromancer)) b.hp[i] = 0;
    expect(run(w, () => !of(w, ARCH.skeleton).length, 1)).toBe(true);
  });

  it('the stone is won by standing there, whoever is left', () => {
    const w = begun('hold-the-stone'), b = w.bodies, [x, y] = w.twist!.mid;
    b.x[0] = x + 20; for (let n = 0; n < T(2); n++) step(w, idle);
    const away = stoneCharged(w);
    expect(run(w, () => { b.x[0] = x + 1.5; b.y[0] = y + 1; return won(w); }, TWIST.stone.needs + 2)).toBe(true);
    expect(away).toBeLessThan(0.02);
    expect(of(w, ARCH.swarmer).length).toBe(0);
  });

  it('the hedge comes in until its shaman falls', () => {
    const w = begun('closing-hedge'), from = w.twist!.n[N.ring], standing = (): number => w.walls.type.filter((t, k) => t && k <= w.twist!.n[N.slot] && k > w.twist!.n[N.slot] - PIECES).length;
    expect(standing()).toBe(PIECES);
    expect(run(w, () => w.twist!.n[N.ring] < from, 4)).toBe(true);
    for (const i of of(w, ARCH.shaman)) w.bodies.hp[i] = 0;
    expect(run(w, () => standing() === 0, 1)).toBe(true);
  });

  it('the hedge holds against the blows of those inside it', () => {
    const w = begun('closing-hedge'), b = w.bodies, [x, y] = w.twist!.mid;
    b.hp[0] = b.maxHp[0] = 1e6;
    expect(run(w, () => b.kind.some((k, i) => k !== KIND.none && Math.hypot(b.x[i] - x, b.y[i] - y) > w.twist!.n[N.ring] / 100 + 0.5), 40)).toBe(false);
  });

  it('whoever falls leaves a rune, which the wizard has back by going there', () => {
    const w = begun('runes-on-the-ground'), b = w.bodies, r = w.seats.runes, q = w.twist!;
    step(w, idle); r[EL.fire - 1] = 0;
    const [i] = of(w, ARCH.swarmer); b.hp[i] = 0;
    expect(run(w, () => spots(w, SPOT.mote) === 1, 1)).toBe(true);
    const k = q.kind.indexOf(SPOT.mote);
    expect(q.what[k]).toBe(EL.fire);
    b.x[0] = q.x[k] + 1; b.y[0] = q.y[k];
    expect(run(w, () => !q.kind[k], 1)).toBe(true);
    expect(r[EL.fire - 1]).toBeGreaterThanOrEqual(1);
    expect(r.length).toBe(MAX_SEATS * N_EL);
  });

  it('a volley falls on its marks and nowhere else', () => {
    const w = begun('volleys'), b = w.bodies, q = w.twist!;
    for (const i of of(w, ARCH.swarmer)) b.hp[i] = 0;
    expect(run(w, () => spots(w, SPOT.mark) > 0, 4)).toBe(true);
    for (let k = 0; k < q.kind.length; k++) if (q.kind[k] === SPOT.mark) { q.x[k] = b.x[0] + 8; q.y[k] = b.y[0]; }
    const k = q.kind.indexOf(SPOT.mark);
    b.hp[0] = b.maxHp[0];
    expect(run(w, () => q.st[k] > T(TWIST.volleys.falls), 2)).toBe(true);
    const safe = b.hp[0];
    expect(run(w, () => q.kind[k] === SPOT.mark && q.st[k] < 5, 4)).toBe(true);
    q.x[k] = b.x[0]; q.y[k] = b.y[0];
    expect(run(w, () => b.hp[0] <= safe - TWIST.volleys.damage * 0.5, 2)).toBe(true);
  });
});
