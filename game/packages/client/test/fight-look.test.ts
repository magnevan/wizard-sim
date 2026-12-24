/** The camera in the court's last fight (view3d/fight-look.ts): the wide portal is seen as it is hauled open, and nobody's view jumps. */
import { beforeAll, describe, expect, it } from 'vitest';
import { CF, FIGHT, LAST, RIFT, RING_PHASE, RS, T, byRing, createWorld, loadRoom, step, type World } from '@wizard-sim/sim';
import { FightLook, bothIn } from '../src/view3d/fight-look';

beforeAll(() => loadRoom('opening'));

/** The court with the near portal shut, and each tick from the haul's start for `s` seconds, seen from (x, y), u from the machine's middle. */
function film(at: readonly [number, number], s = 6, still: (t: number) => boolean = () => false): { x: number; y: number; pull: number }[] {
  const w: World = createWorld(5, 1, { room: 'opening', checkpoint: 'court' });
  step(w, []);
  const m = w.magic!, look = new FightLook(), c = w.court!.state;
  w.ring!.state[RS.phase] = RING_PHASE.mended; w.ring!.state[RS.t] = T(30); m.st[0] = RIFT.shut; m.st[1] = RIFT.open;
  for (let t = 0; t < 120; t++) look.frame(w, ...byRing(w, at), 0, 0, 1 / 60, 30);
  c[CF.phase] = FIGHT.widens;
  return Array.from({ length: T(s) }, (_, t) => {
    if (t === T(LAST.hauls)) c[CF.phase] = FIGHT.pours;
    c[CF.t] = t < T(LAST.hauls) ? t : t - T(LAST.hauls);
    return look.frame(w, ...byRing(w, at), 0, 0, 1 / 60, 30, still(t));
  });
}
const jump = (f: { x: number; y: number }[]): number => Math.max(...f.slice(1).map((p, k) => Math.hypot(p.x - f[k].x, p.y - f[k].y)));

describe('the look at the wide portal', () => {
  it('goes there and comes back without a jump, and leaves whoever is far away alone', () => {
    const near = film([26, 2]), far = film([-120, 2]);
    expect(Math.max(...near.map((f) => f.pull))).toBeGreaterThan(1.3);
    expect(near[near.length - 1].pull).toBeCloseTo(1, 2);
    expect(jump(near)).toBeLessThan(0.6);
    expect(Math.max(...far.map((f) => f.pull))).toBe(1); expect(jump(far)).toBe(0);
  });
  it('waits for a cast, and holds still under one', () => {
    const f = film([26, 2], 8, (t) => t < 60);
    expect(jump(f.slice(0, 60))).toBe(0);
    expect(Math.max(...f.map((q) => q.pull))).toBeGreaterThan(1.3);
  });
  it('has the portal and the party in one picture, from wherever the near one is shut', () => {
    const out: string[] = [];
    for (const [dx, dy] of [[-9, -22], [-14, -26], [-4, -18], [12, -20], [-20, -12]]) {
      const p = bothIn(dx, dy, 2, 1, 30), k = p.pull;
      if (dy - p.y < -11 * k || -p.y > 9 * k || Math.abs(dx - p.x) > 17 * k || Math.abs(p.x) > 17 * k) out.push(`${dx},${dy}: ${JSON.stringify(p)}`);
    }
    expect(out).toEqual([]);
  });
});
