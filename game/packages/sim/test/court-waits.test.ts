// The armillary's court while its ring hangs (court-fight.ts tickBack, atRing): it never goes still, the sergeant keeps at the ring, and the last fight comes in whatever order its casters fell.
import { beforeAll, describe, expect, it } from 'vitest';
import {
  ARCH, BTN, CF, EL, EV, FIGHT, KIND, LAST, LOOSE, MAX_SEATS, RIFT, RING_PHASE, RS, T, WALL, byRing, courtCalm, courtFoe, createWorld, hashWorld, lineBegun, lineId, loadRoom, meetRing, onRing, restore, riftHeldBy, ringPhase, ringSergeant, ringWorks, shutRift, snapshot, spawnEnemy, step, type World,
} from '../src';
import { cast, inputs, put } from './ice-play';

beforeAll(() => loadRoom('opening'));

const ALONG = 7;
/** `n` wizards beside the sergeant as the first sight ends, both portals held. */
function court(n = 1, seed = 5): World {
  const w = createWorld(seed, n, { room: 'opening', checkpoint: 'court' });
  for (let i = 0; i < n; i++) put(w, i, ...onRing(w, ALONG + i * 1.5, 19));
  while (w.ring!.state[RS.look] < T(LOOSE.look)) step(w, inputs({}));
  return w;
}
const foes = (w: World): number[] => [...w.bodies.kind.keys()].filter((i) => i >= MAX_SEATS && courtFoe(w, i));
const casters = (w: World, k?: number): number[] => foes(w).filter((i) => w.bodies.arch[i] === ARCH.shaman && (k === undefined || riftHeldBy(w, i) === k || w.magic!.by.slice(k * 2, k * 2 + 2).includes(i)));
const kill = (w: World, its: number[]): void => { for (const i of its) w.bodies.hp[i] = 0; step(w, inputs({})); };
function idle(w: World, s: number, each?: () => void): void {
  for (let t = 0; t < T(s); t++) { for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) w.bodies.hp[i] = w.bodies.maxHp[i]; step(w, inputs({})); each?.(); }
}
/** Seat 0 raises a wall of rock with its middle at a place by the ring. */
function wallAt(w: World, along: number, out: number): void {
  const b = w.bodies, [x, y] = onRing(w, along, out);
  for (let t = 0; t < 40; t++) step(w, inputs({ 0: { aimX: (x - b.x[0]) * 8, aimY: (y - b.y[0]) * 8, ...(t === 0 ? { press0: EL.shield } : t === 2 ? { press0: EL.earth } : t > 4 && t < 18 ? { buttons: BTN.area } : {}) } }));
}
/** The ring home and the calm over. */
function mend(w: World): void {
  w.ring!.state[RS.steps] = LOOSE.steps - 1; w.ring!.state[RS.since] = 9999;
  meetRing(w, [...w.bodies.kind.keys()].find((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.ring)!, true, 0);
  while (ringPhase(w) !== RING_PHASE.mended || courtCalm(w)) idle(w, 1 / 60);
}

describe('while the ring hangs', () => {
  it('gives peace once the casters are beaten, and then a new one at one portal, with a few goblins; the other only once he is beaten too', () => {
    const w = court();
    kill(w, foes(w));
    idle(w, LAST.back.after - 0.5); expect(foes(w)).toEqual([]);
    idle(w, 1);
    expect(casters(w).length).toBe(1); expect(foes(w).length).toBeLessThanOrEqual(1 + LOOSE.first.cap);
    const first = w.court!.state[CF.sent];
    idle(w, LAST.back.after + 6);
    expect([casters(w).length, w.court!.state[CF.sent]]).toEqual([1, first]);
    expect(riftHeldBy(w, casters(w)[0])).toBe(first - 1);
    kill(w, foes(w)); idle(w, LAST.back.after + 0.5);
    expect([casters(w).length, w.court!.state[CF.sent]]).toEqual([1, 3 - first]);
  });

  it('never has more casters than it began with, nor more goblins than the near portal lets out', () => {
    for (const n of [1, 4]) {
      const w = court(n), most = Math.round(LOOSE.first.cap * (0.5 + 0.5 * n));
      kill(w, casters(w, 1));
      let shamans = 0, goblins = 0;
      idle(w, 40, () => { const s = casters(w).length; shamans = Math.max(shamans, s); goblins = Math.max(goblins, foes(w).length - s); });
      expect(shamans, `${n}`).toBeLessThanOrEqual(3); expect(goblins, `${n}`).toBeLessThanOrEqual(most); expect(casters(w, 1).length, `${n}`).toBe(1);
    }
  });

  it('nor when the near one\'s goblins fell just before a caster comes out of the wide one', () => {
    const w = court(2), most = Math.round(LOOSE.first.cap * 1.5);
    kill(w, casters(w, 1));
    let goblins = 0;
    idle(w, 25, () => { const g = foes(w).filter((i) => w.bodies.arch[i] === ARCH.swarmer); goblins = Math.max(goblins, g.length); if (w.court!.state[CF.peace] === T(LAST.back.after) - 5) for (const i of g) w.bodies.hp[i] = 0; });
    expect(w.court!.state[CF.sent]).toBe(2); expect(goblins).toBeLessThanOrEqual(most);
  });

  it('sends nobody new once the ring is on its way home', () => {
    const w = court();
    kill(w, foes(w)); idle(w, LAST.back.after - 1);
    w.ring!.state[RS.steps] = LOOSE.steps - 1; w.ring!.state[RS.since] = 9999;
    meetRing(w, [...w.bodies.arch.keys()].find((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.ring)!, true, 0);
    idle(w, LOOSE.rises + LOOSE.hush + 3);
    expect(foes(w)).toEqual([]);
  });

  it('replays the same from a snapshot', () => {
    const w = court(2); kill(w, foes(w)); idle(w, LAST.back.after - 1);
    const at = snapshot(w), end = (): number => { idle(w, 8); return hashWorld(w); }, once = end();
    restore(w, at); expect(end()).toBe(once);
  });
});

describe('the sergeant at the hanging ring', () => {
  it('sets her shoulder to it again and again', () => {
    const w = court(); kill(w, foes(w));
    let on = 0;
    idle(w, 11, () => { on += ringWorks(w) !== undefined ? 1 : 0; });
    expect(w.court!.state[CF.slips]).toBeGreaterThanOrEqual(3);
    expect(on / T(11)).toBeGreaterThan(0.4); expect(on / T(11)).toBeLessThan(0.75);
  });

  it('shoves away a goblin that comes at her and doesn\'t kill it; that one leaves her alone, and she goes back', () => {
    const w = court(), her = ringSergeant(w), b = w.bodies;
    kill(w, foes(w)); idle(w, 0.5);
    put(w, 0, ...byRing(w, [-20, 5]));
    const its: number[] = [];
    // (every so many of them goes for her: LAST.share)
    while (its.length < 4) { const g = spawnEnemy(w, ARCH.swarmer, b.x[her] + 1.2, b.y[her] + its.length * 0.6); w.magic!.from[g] = 1; b.hp[g] = b.maxHp[g] = 5; its.push(g); }
    let down = 0;
    idle(w, 3, () => { down = Math.max(down, ...its.map((g) => b.down[g])); });
    expect(down).toBeGreaterThan(0); expect(its.filter((g) => b.kind[g] === KIND.enemy && b.hp[g] > 0).length).toBe(4);
    const slips = w.court!.state[CF.slips];
    idle(w, 9, () => { for (const g of its) if (b.hp[g] < b.maxHp[g]) expect(b.target[g]).not.toBe(her); });
    expect(w.court!.state[CF.slips]).toBeGreaterThan(slips);
  });

  it('calls out once it has slipped back on her twice, to somebody who can see her, once', () => {
    const w = court(); kill(w, foes(w));
    expect(lineBegun(w, 'cantShift')).toBe(false);
    const far = court(); kill(far, foes(far)); put(far, 0, ...byRing(far, [-30, 5]));
    idle(w, 6); idle(far, 9);
    expect(lineBegun(w, 'cantShift')).toBe(true); expect(lineBegun(far, 'cantShift')).toBe(false);
    put(far, 0, ...onRing(far, ALONG, 19)); idle(far, 7);
    expect(lineBegun(far, 'cantShift')).toBe(true);
    const told = w.talk!.told[lineId('cantShift')]; idle(w, 11); expect(w.talk!.told[lineId('cantShift')]).toBe(told);
  });

  it('takes it back as the ring rises', () => {
    const w = court(); kill(w, foes(w));
    while (!lineBegun(w, 'cantShift')) idle(w, 1 / 60);
    const said = (): boolean => [...w.talk!.state].includes(lineId('cantShift') + 1);
    expect(said()).toBe(true);
    w.ring!.state[RS.steps] = LOOSE.steps - 1; w.ring!.state[RS.since] = 9999;
    meetRing(w, [...w.bodies.arch.keys()].find((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.ring)!, true, 0);
    idle(w, 0.1); expect(said()).toBe(false);
  });

  it('works beside a wall that has come up in her place', () => {
    const w = court(), [hx, hy] = onRing(w, ...LOOSE.her); kill(w, foes(w)); idle(w, 0.5); put(w, 0, ...onRing(w, LOOSE.her[0], 18));
    wallAt(w, ...LOOSE.her); expect([...w.walls.type]).toContain(WALL.rock);
    idle(w, 1); expect(Math.hypot(w.bodies.x[ringSergeant(w)] - hx, w.bodies.y[ringSergeant(w)] - hy)).toBeGreaterThan(0.16); // (further than she comes to rest by herself)
    const slips = w.court!.state[CF.slips]; idle(w, 14);
    expect(w.court!.state[CF.slips]).toBeGreaterThan(slips);
  });

  it('never says it with the ring home before', () => {
    const w = court(); mend(w); idle(w, 12);
    expect(lineBegun(w, 'cantShift')).toBe(false);
  });
});

describe('the ring', () => {
  it('takes a blast of Earth that lands near its low end, and none from further off', () => {
    for (const [out, takes] of [[16.4, 1], [19.5, 0]] as const) {
      const w = court(); kill(w, foes(w)); put(w, 0, ...onRing(w, 0, 22));
      cast(w, EL.earth, BTN.area, ...onRing(w, 0, out), 10, 60);
      expect(w.ring!.state[RS.steps], `${out}`).toBe(takes);
    }
  });

  it('counts one wall of rock once, also as it crumbles', () => {
    const w = court(); kill(w, foes(w));
    put(w, 0, ...onRing(w, 0, 18)); wallAt(w, 0, 14.5);
    idle(w, 1); expect([...w.walls.type]).toContain(WALL.rock); expect(w.ring!.state[RS.steps]).toBe(1);
    let crumbled = 0; idle(w, 30, () => { for (const e of w.events) if (e.ev === EV.wallExpired) crumbled++; });
    expect(crumbled).toBeGreaterThan(0); expect(w.ring!.state[RS.steps]).toBe(1);
  });

  it('answers a wall of glass raised across it', () => {
    const w = court(); kill(w, foes(w)); put(w, 0, ...onRing(w, 0, 17));
    let least = 1e9;
    for (let t = 0; t < 70; t++) { const [x, y] = onRing(w, 0, LOOSE.row.out); step(w, inputs({ 0: { aimX: (x - w.bodies.x[0]) * 8, aimY: (y - w.bodies.y[0]) * 8, ...(t === 0 ? { press0: EL.shield } : t > 1 && t < 14 ? { buttons: BTN.area } : {}) } })); least = Math.min(least, w.ring!.state[RS.glance]); }
    expect(least).toBeLessThan(3); expect(w.ring!.state[RS.steps]).toBe(0);
  });
});

describe('the last fight', () => {
  const near = (w: World): number[] => casters(w, 0), wide = (w: World): number[] => casters(w, 1);
  const before: Record<string, (w: World) => void> = { nobody: () => {}, near: (w) => kill(w, near(w)), wide: (w) => kill(w, wide(w)), 'one of the wide': (w) => kill(w, wide(w).slice(0, 1)), 'near, then wide': (w) => { kill(w, near(w)); idle(w, 2); kill(w, wide(w)); }, 'wide, then near': (w) => { kill(w, wide(w)); idle(w, 2); kill(w, near(w)); }, 'all, and the new one': (w) => { kill(w, foes(w)); idle(w, LAST.back.after + 3); kill(w, foes(w)); } };
  const after: Record<string, (w: World) => void> = { nobody: () => {}, near: before.near, wide: before.wide, all: (w) => kill(w, foes(w)) };
  it.each(Object.entries(before))('comes whichever casters fell, and whenever: first %s', (b, first) => {
    const out: string[] = [];
    for (const [a, then] of Object.entries(after)) {
      const w = court(), m = w.magic!;
      first(w); mend(w); then(w);
      const shut = (k: number): void => { w.events.length = 0; shutRift(w, k); w.mode.late!(w); };
      shut(0); idle(w, LAST.after + LAST.hauls + 2);
      if (w.court!.state[CF.phase] !== FIGHT.pours || m.half[1] !== LAST.half || w.court!.state[CF.out] < 4 || casters(w, 1).length < 1) out.push(`${b} / ${a}: ${[...w.court!.state]} half ${m.half[1]}`);
      kill(w, foes(w)); shut(1); idle(w, LAST.fists.breath + LAST.tears.takes + 6);
      if (w.court!.state[CF.phase] !== FIGHT.last) out.push(`${b} / ${a}: no brute`);
      kill(w, foes(w)); shut(1); idle(w, LAST.longest + 1);
      if (m.st[1] !== RIFT.shut || !w.ring!.state[RS.over]) out.push(`${b} / ${a}: not won`);
    }
    expect(out).toEqual([]);
  }, 60000);
});
