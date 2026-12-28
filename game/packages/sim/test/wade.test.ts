/** Rivers and lakes on the generated lands: walked into, soaking and slowing, frozen over, and slow to climb where it falls. */
import { beforeAll, describe, expect, it } from 'vitest';
import { ARCH, ARCHETYPES, BODY, BTN, EL, NO_INPUT, ROOMS, SURF, WADE, createWorld, elementId, loadRoom, registerRoom, spawnEnemy, step, type PlayerInput, type Room, type RoomDef, type World } from '../src';
import { clearWay, onFoot, wayTo } from '../src/nav';
import { cellAt, floorDisc } from '../src/surfaces';
import { carried, currentAt, raftAt } from '../src/rafts';
import { hashWorld, restore, snapshot } from '../src/state';
import { iceFor, touchWater, wadeAt, wadePace, wading } from '../src/wade';

/**
 * A field of 60 x 40 u with a river 10 u wide down its middle (x -5 to 5), a bridge over it at y 10 (2 u wide, a rail on
 * either side), and a fall at y -10: the water north of it lies higher.
 */
const ID = 'land0000wade' as Room;
const def = (): RoomDef => {
  const gw = 120, gh = 80, terrain: string[] = [], rows: string[] = [], rock: number[][] = [], low: number[] = [];
  for (let y = 0; y < gh; y++) {
    const bridge = y >= 58 && y < 62;
    terrain.push(Array.from({ length: gw }, (_, x) => (x >= 50 && x < 70 && !bridge ? '~' : '.')).join(''));
    rows.push(Array.from({ length: gw }, (_, x) => (x >= 50 && x < 70 && !bridge ? (y < 20 ? '1' : '0') : '2')).join(''));
  }
  for (const x of [-5, 5]) for (const [a, b] of [[-20, 9], [11, 20]]) { low.push(rock.length); rock.push([x, a, x, b]); }
  const propRock = [[-5, 9, 5, 9], [-5, 11, 5, 11]];
  return { id: ID, w: 60, h: 40, terrain, rock, low, propRock, starts: [[-10, 0], [-10, 1], [-10, 2], [-10, 3]], dummies: [], portals: [], altars: [], props: [], markers: [], regions: [], height: { metres: [-0.9, 0.6, 0], rows, cliffs: [] } } as unknown as RoomDef;
};
beforeAll(() => { registerRoom(ID, def()); });
const world = (x = -10, y = 0): World => { const w = createWorld(3, 1, { room: ID }); w.bodies.x[0] = x; w.bodies.y[0] = y; return w; };
const go = (w: World, n: number, inp: Partial<PlayerInput>): void => { for (let k = 0; k < n; k++) step(w, [{ ...NO_INPUT, ...inp }]); };
const freeze = (w: World, x: number, y: number, r: number): void => floorDisc(w, x, y, r, EL.cold);

describe('wading', () => {
  it('takes a wizard over a river, wet and slower the deeper it is', () => {
    const w = world(-6);
    let slowest = 9, dry = 0;
    for (let k = 0; k < 300 && w.bodies.x[0] < 7; k++) { go(w, 1, { moveX: 127 }); slowest = Math.min(slowest, k > 20 ? w.bodies.vx[0] : 9); if (wading(w, 0) && !w.bodies.wet[0]) dry++; }
    expect(w.bodies.x[0]).toBeGreaterThan(6);
    expect(dry).toBeLessThan(2);
    expect(slowest).toBeCloseTo(BODY.walkSpeed * (1 - WADE.slow), 1);
  });
  it('is deepest away from both shores, and nothing on the land', () => {
    const w = world();
    expect(wadeAt(w, 0, 0)).toBe(1); expect(wadeAt(w, -4.8, 0)).toBeLessThan(0.2); expect(wadeAt(w, -5.2, 0)).toBe(0);
  });
  it('climbs a fall far slower than it wades', () => {
    const over = (from: number, to: number): number => { const w = world(0, from); let n = 0; for (; n < 900 && w.bodies.y[0] > to; n++) go(w, 1, { moveY: -127 }); return n; };
    expect(over(-8.5, -10)).toBeGreaterThan(2 * over(-6.5, -8)); expect(over(-8.5, -10)).toBeLessThan(240);
  });
  it('carries nobody over the edge of the map on its ice either', () => {
    const w = world(0, 10 - WADE.rim);
    for (let k = 0; k < 900; k++) { freeze(w, w.bodies.x[0], w.bodies.y[0], 4); go(w, 1, { moveX: 0, moveY: 127 }); }
    expect(20 - w.bodies.y[0]).toBeGreaterThan(WADE.least - 0.1);
  });
  it('carries nobody over the edge of the map', () => {
    const w = world(0, 12);
    w.bodies.y[0] = 14;
    go(w, 900, { moveY: 127 });
    expect(w.bodies.y[0]).toBeLessThanOrEqual(20 - WADE.least + 1e-6);
  });
  it('lets you walk only where the rails of a bridge let you', () => {
    const w = world(0, 5);
    go(w, 200, { moveY: 127 });
    expect(w.bodies.y[0]).toBeLessThan(9);
  });
  it('changes nothing in a room that does not ask for it', async () => {
    await loadRoom('crossing');
    expect(Object.keys(ROOMS)).not.toContain(ID);
    const w = createWorld(1, 1, { room: 'crossing' as Room });
    expect(w.terrain.depth.length + w.terrain.churn.length).toBe(0);
    expect(w.terrain.bank.some((v) => v)).toBe(false);
  });
});

describe('ice on water', () => {
  it('carries you dry, then goes', () => {
    const w = world(-6);
    freeze(w, 0, 0, 7);
    go(w, 170, { moveX: 127 });
    expect(w.bodies.x[0]).toBeGreaterThan(6); expect(w.bodies.wet[0]).toBe(0);
    go(w, WADE.ice * 60, {});
    expect(wadeAt(w, 0, 0)).toBe(1);
  });
  it('comes from a spray of Cold, chills nobody, and Fire opens it', () => {
    const w = world(-6);
    w.cheats.flags[0] = 0;
    step(w, [{ ...NO_INPUT, aimX: 200, press0: elementId('cold') }]);
    for (let k = 0; k < 40; k++) step(w, [{ ...NO_INPUT, aimX: 200, buttons: k > 2 ? BTN.force : 0 }]);
    const c = cellAt(w, -4, 0);
    expect(w.surf.kind[c]).toBe(SURF.floe);
    w.bodies.x[0] = -4; w.bodies.chill[0] = 0; go(w, 20, {});
    expect(w.bodies.chill[0]).toBe(0);
    floorDisc(w, -4, 0, 1, EL.fire);
    expect(w.surf.kind[c]).toBe(SURF.none);
  });
  it('forms round a goblin frozen in the water', () => {
    const w = world(-14), g = spawnEnemy(w, ARCH.swarmer, 0, 0);
    w.bodies.frozen[g] = 120;
    go(w, 2, {});
    expect(w.surf.kind[cellAt(w, 0, 0)]).toBe(SURF.floe);
  });
});

describe('goblins at water', () => {
  const chase = (gy: number, wy: number): { x: number; y: number; wet: boolean; t: number } => {
    const w = world(9, wy), g = spawnEnemy(w, ARCH.swarmer, -9, gy);
    let wet = false, t = 0;
    for (; t < 1500 && Math.abs(w.bodies.x[g] - 9) > 2; t++) { step(w, [NO_INPUT]); w.bodies.hp[0] = 100; wet ||= wading(w, g) > 0; }
    return { x: w.bodies.x[g], y: w.bodies.y[g], wet, t };
  };
  it('take the bridge near by', () => { const r = chase(10, 10); expect(r.x).toBeGreaterThan(6); expect(r.wet).toBe(false); });
  it('wade when it is far', () => { const r = chase(-4, -4); expect(r.x).toBeGreaterThan(6); expect(r.wet).toBe(true); });
  it('get past a fall', () => {
    const w = world(0, -13), g = spawnEnemy(w, ARCH.swarmer, 0, 0);
    let near = 99;
    for (let t = 0; t < 1500; t++) { step(w, [NO_INPUT]); w.bodies.hp[0] = 100; near = Math.min(near, Math.hypot(w.bodies.x[g] - w.bodies.x[0], w.bodies.y[g] - w.bodies.y[0])); }
    expect(near).toBeLessThan(2);
  });
});

it('a way over water counts as a way on foot, but no spot is chosen across it', () => {
  const w = world();
  expect(onFoot(w, -10, -4, 10, -4)).toBe(true);
  expect(clearWay(w, -10, -4, 10, -4)).toBe(false);
  expect(Math.sign(wayTo(w, 0, 10, 0)[1] - w.bodies.y[0])).toBe(1); // (a scripted wizard goes by the bridge)
});

describe('the current', () => {
  const still = 'land0000pool' as Room;
  beforeAll(() => { const d = def(); registerRoom(still, { ...d, id: still, propRock: [], terrain: d.terrain.map((r, y) => (y < 24 || y >= 56 ? r.replaceAll('~', '.') : r)) }); });
  /** Ice from bank to bank, `runes` thick, from y -5 to 3. */
  const span = (w: World, runes = 2): void => { for (let x = -5; x <= 5; x += 2) for (let y = -3; y <= 1; y += 2) floorDisc(w, x, y, 2, EL.cold, iceFor(runes)); };
  const rafts = (w: World): number[] => [...w.rafts!.lasts.keys()].filter((k) => w.rafts!.lasts[k] > 0);

  it('runs from the high water to the low, and on under a bridge', () => {
    const w = world();
    for (const y of [-15, 0, 10, 16]) { const [x, v] = currentAt(w, 0, y); expect(v).toBeGreaterThan(0.5); expect(Math.abs(x)).toBeLessThan(0.2); }
    expect(currentAt(w, -10, 0)).toEqual([0, 0]);
  });
  it('carries a wader off, in the middle more than at the edge, and lets him walk against it', () => {
    const drift = (x: number, moveY = 0): number => { const w = world(x, 0); go(w, 60, { moveY }); return w.bodies.y[0]; };
    expect(drift(0)).toBeGreaterThan(0.4); expect(drift(-4.6)).toBeLessThan(drift(0) / 2); expect(drift(-8)).toBe(0); expect(drift(0, -127)).toBeLessThan(-1);
  });
  it('breaks its ice at the downstream edge, mid-river first, and the banks keep theirs longest', () => {
    const w = world(); span(w);
    let t = 0; while (!rafts(w).length && t < 1200) { go(w, 1, {}); t++; }
    const k = rafts(w)[0];
    expect(t).toBeGreaterThan(60); expect(t).toBeLessThan(360);
    expect(Math.abs(w.rafts!.x[k])).toBeLessThan(3.5); expect(w.rafts!.y[k]).toBeGreaterThan(0);
    const lies = (x: number): boolean => [-3, -1, 1].some((y) => w.surf.kind[cellAt(w, x, y)] === SURF.floe);
    while (lies(0) && t < 3000) { go(w, 1, {}); t++; }
    expect(lies(-4.7) || lies(4.7)).toBe(true);
  });
  it('leaves the ice of a pool alone', () => {
    const w = createWorld(3, 1, { room: still }); floorDisc(w, 0, 0, 3, EL.cold);
    go(w, 15 * 60, {});
    expect(rafts(w)).toEqual([]); expect(w.surf.kind[cellAt(w, 0, 0)]).toBe(SURF.floe);
  });
  it('takes along whoever stands on a loose piece, dry, frozen ones too', () => {
    const w = world(0, -4), g = spawnEnemy(w, ARCH.swarmer, 3, -4);
    floorDisc(w, 0, -4, 1.4, EL.cold, 3); w.bodies.frozen[g] = 250;
    go(w, 160, {});
    expect(raftAt(w, w.bodies.x[0], w.bodies.y[0])).toBeGreaterThanOrEqual(0);
    expect(w.bodies.y[0]).toBeGreaterThan(-3); expect(wading(w, 0)).toBe(0); expect(w.bodies.y[g]).toBeGreaterThan(-3.6);
  });
  it('smashes a piece that goes over a fall', () => {
    const w = world(); floorDisc(w, 0, -13, 1.4, EL.cold, 4);
    let far = -99; for (let t = 0; t < 900; t++) { go(w, 1, {}); for (const k of rafts(w)) far = Math.max(far, w.rafts!.y[k]); }
    expect(far).toBeGreaterThan(-12); expect(far).toBeLessThan(-9);
  });
  it('lets ice in mid-river grow while Cold falls on it, and only then takes it', () => {
    const w = world();
    for (let t = 0; t < 180; t++) { if (t % 10 === 0) floorDisc(w, 0, -3, 1.4, EL.cold); go(w, 1, {}); }
    expect(rafts(w)).toEqual([]); expect(w.surf.kind[cellAt(w, 0, -3)]).toBe(SURF.floe);
    go(w, 60, {});
    expect(rafts(w).length).toBe(1);
  });
  it('leaves a bridge of ice laid from mid-river to the bank whole when it gets there', () => {
    const w = world();
    for (let x = 1; x >= -5; x -= 0.6) { floorDisc(w, x, 0, 1.2, EL.cold, 2.6); go(w, 14, {}); }
    expect(rafts(w)).toEqual([]); expect(w.surf.kind[cellAt(w, 1, 0)]).toBe(SURF.floe);
  });
  it('is never stronger than the slowest wader', () => {
    const w = world(), g = spawnEnemy(w, ARCH.boltcart, 0, 5), [, v] = carried(w, g);
    expect(v).toBeGreaterThan(0.2); expect(v).toBeLessThan(ARCHETYPES[ARCH.boltcart].speed * wadePace(w, g));
    w.bodies.chill[g] = 3; expect(carried(w, g)[1]).toBeLessThan(v);
  });
  it('is the same after a snapshot taken when Fire has just opened thick ice', () => {
    const w = world(), c = cellAt(w, 0, 0);
    touchWater(w, c, EL.cold, 5); touchWater(w, c, EL.fire, 1);
    const s = snapshot(w), o = world(); restore(o, s);
    for (const at of [w, o]) touchWater(at, c, EL.cold, 1);
    expect(w.surf.heat[c]).toBe(o.surf.heat[c]); expect(hashWorld(o)).toBe(hashWorld(w));
  });
  it('gives the same pieces after a rollback', () => {
    const w = world(0, -1); span(w); go(w, 200, {});
    const s = snapshot(w); go(w, 300, {}); const h = hashWorld(w);
    expect(rafts(w).length).toBeGreaterThan(0);
    restore(w, s); go(w, 300, {});
    expect(hashWorld(w)).toBe(h);
  });
});
