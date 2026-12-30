import { beforeAll, describe, expect, it } from 'vitest';
import {
  ARCH, CLASS, CLASS_PHASE, DEVICE, EL, KIND, KNOWS, MAX_SEATS, N_EL, NO_INPUT, ROW, T, WALL, castNow, classLine, classNow, createWorld, hashWorld, joinSeat, loadRoom, markerOf, moment, restore, rowOf, snapshot, step, vidarDone, vidarTakes, type World,
} from '../src';
import { applyHit } from '../src/hit';
import { damageWall } from '../src/walls';
import { party, plays } from './class-party';

beforeAll(async () => { await loadRoom('class'); });
const none = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const now = (w: World) => classNow(w)!;
/** The party beside the crystal, so that the fight goes on. */
const at = (checkpoint: string, players = 1): World => { const w = createWorld(3, players, { room: 'class', checkpoint }); for (let s = 0; s < players; s++) { w.bodies.x[s] = -9 - s; w.bodies.y[s] = 0; } return w; };
/** Plays on, with everybody kept whole, until `done` or for `s` seconds. */
function until(w: World, s: number, done: (w: World) => boolean, each?: () => void): boolean {
  for (let t = 0; t < T(s); t++) { for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) w.bodies.hp[i] = w.bodies.maxHp[i]; each?.(); step(w, none); if (done(w)) return true; }
  return false;
}
const row = (w: World, r: number) => [...w.bodies.kind.keys()].filter((i) => rowOf(w, i) === r);
const hit = (w: World, i: number, el: number, n = 1, scale = 1) => { const e = new Uint8Array(N_EL); e[el - 1] = n; return applyHit(w, i, e, 0, { scale, heal: false, scald: false, freeze: false, source: 0, dirX: 0, dirY: -1, push: 0, spell: true }); };
const pane = (w: World) => [...w.walls.type.keys()].find((k) => w.walls.type[k] === WALL.barrier && w.walls.owner[k] === now(w).vidar)!;

describe('the lesson', () => {
  it('has three rows cast in turn, and nothing gets through his Shield meanwhile', () => {
    const w = at('start'), seen: number[] = [];
    until(w, CLASS.lesson.first + 3 * CLASS.lesson.turn, () => false, () => {
      for (const r of [ROW.water, ROW.cold, ROW.earth]) if (row(w, r).some((i) => castNow(w, i)) && seen[seen.length - 1] !== r) seen.push(r);
      hit(w, now(w).vidar, EL.fire);
    });
    expect(seen).toEqual([ROW.water, ROW.cold, ROW.earth]);
    expect(now(w).shield).toBe(true); expect(now(w).hp).toBe(1);
  });
  it('leaves him open when half a row is broken off before it casts', () => {
    const w = at('start');
    expect(until(w, 20, () => row(w, ROW.water).some((i) => castNow(w, i)))).toBe(true);
    hit(w, row(w, ROW.water)[0], EL.earth);
    expect(until(w, 1.2, (v) => !now(v).shield)).toBe(true);
    expect(classLine(w)?.who).toBe('Vidar'); expect(now(w).self).toBe(ROW.water);
    hit(w, now(w).vidar, EL.fire); step(w, none);
    expect(now(w).hp).toBeLessThan(1);
    expect(until(w, CLASS.himself.open + 0.5, (v) => now(v).shield)).toBe(true);
  });
  it('drops him for either of the two rows that cast at once', () => {
    const w = at('start', 4), other = (): number[] => [ROW.water, ROW.cold, ROW.earth].filter((r) => r !== now(w).turn && row(w, r).some((i) => castNow(w, i)));
    expect(until(w, 20, () => other().length > 0)).toBe(true);
    const r = other()[0]; for (const i of row(w, r).slice(0, 2)) hit(w, i, EL.earth);
    expect(until(w, 1.2, (v) => !now(v).shield)).toBe(true); expect(now(w).self).toBe(r);
  });
  it('seats a row for whoever is there as it begins, however few there were before', () => {
    for (const checkpoint of ['start', 'place']) {
      const w = createWorld(3, 1, { room: 'class', checkpoint }); step(w, none);
      for (let s = 1; s < 4; s++) { joinSeat(w, s); w.bodies.x[s] = -9 - s; w.bodies.y[s] = -4; }
      const share = now(w).hp; step(w, none); step(w, none);
      expect(row(w, ROW.water)).toHaveLength(CLASS.row[3]); expect(now(w).hp).toBeCloseTo(share, 1);
    }
  });
  it('has him go on to the next closed class within one opening, stunned or not', () => {
    const w = at('closed'), did: number[] = [];
    expect(until(w, 20, (v) => !now(v).shield)).toBe(true);
    until(w, 20, (v) => now(v).shield, () => { const q = now(w); if (q.self && !q.selfT) did.push(q.self); if (w.clock[0] % 60 < 24) w.bodies.stun[q.vidar] = 2; });
    expect(did).toContain(ROW.cold);
  });
  it('is his own to do for a class you have closed', () => {
    const w = at('closed'), did: number[] = [];
    until(w, 45, () => false, () => { const q = now(w); if (q.self && did[did.length - 1] !== q.self) did.push(q.self); });
    expect(did.slice(0, 2)).toEqual([ROW.water, ROW.cold]);
    expect(did).not.toContain(ROW.earth);
  });
});

describe('the rounds', () => {
  it('end with a third of his health each, and everything stands still between them', () => {
    const w = at('start'), names: string[] = [];
    until(w, 200, (v) => now(v).phase === CLASS_PHASE.won && !moment(v), () => {
      const q = now(w), m = moment(w); if (m && names[names.length - 1] !== m.name) names.push(m.name);
      if (q.phase >= 1 && q.phase <= 3) expect(q.hp).toBeGreaterThanOrEqual(1 - q.phase / 3 - 1e-6);
      if (!m && !q.shield) hit(w, q.vidar, EL.arcane, 4, 6);
      if (q.phase === CLASS_PHASE.lesson) for (const i of row(w, ROW.water)) w.bodies.hp[i] = 0;
      if (q.phase === CLASS_PHASE.place && q.shield) damageWall(w, pane(w), 40);
    });
    expect(names).toEqual(['slides', 'runs', 'staffBreaks']); expect(now(w).phase).toBe(CLASS_PHASE.won);
  });
  it('begins a round again, no further back, when everybody has fallen', () => {
    const w = at('place');
    until(w, 3, () => false);
    for (let t = 0; t < T(20) && !(t > 60 && now(w).t < 5); t++) { if (now(w).phase === CLASS_PHASE.place) w.bodies.hp[0] = Math.min(w.bodies.hp[0], 0.01); hit(w, 0, EL.fire); step(w, none); }
    expect(now(w).hp).toBeCloseTo(2 / 3, 2);
    expect([CLASS_PHASE.waits, CLASS_PHASE.place]).toContain(now(w).phase);
  });
});

describe('the place he prepared', () => {
  it('has turrets that fall silent while his Shield is broken, and it mends if you let it be', () => {
    const w = at('place');
    until(w, 2, () => false);
    expect([...w.devices.type].filter((t) => t === DEVICE.turret)).toHaveLength(CLASS.turrets[0]);
    damageWall(w, pane(w), CLASS.place.pool * 0.5);
    const low = now(w).pool; expect(low).toBeCloseTo(0.5);
    until(w, CLASS.place.mends + 3, () => false);
    expect(now(w).pool).toBeGreaterThan(low);
    for (let k = 0; k < 6 && now(w).shield; k++) { damageWall(w, pane(w), 30); step(w, none); }
    expect(now(w).shield).toBe(false);
  });
  it('sends late pupils down until whoever rings the bell has fallen', () => {
    const w = at('place');
    expect(until(w, 6, () => row(w, ROW.late).length > 0)).toBe(true);
    w.bodies.hp[now(w).bell] = 0; for (const i of row(w, ROW.late)) w.bodies.kind[i] = KIND.none;
    until(w, 20, () => false);
    expect(row(w, ROW.late)).toHaveLength(0);
  });
});

describe('everything he knows', () => {
  it('begins with a ward against what has hurt him most, which lets hardly any of it by', () => {
    const w = at('all'), of = (el: number) => { const e = new Uint8Array(N_EL); e[el - 1] = 1; return vidarTakes(w, now(w).vidar, 0, e, 0, 0); };
    until(w, 2.5, () => false);
    for (let k = 0; k < 3; k++) hit(w, now(w).vidar, EL.fire);
    expect(until(w, 40, (v) => now(v).ward === EL.fire)).toBe(true);
    expect(of(EL.fire)).toBeCloseTo(CLASS.all.lets); expect(of(EL.earth)).toBeCloseTo(CLASS.all.guarded);
    expect(until(w, 40, (v) => now(v).does === KNOWS.spent)).toBe(true);
    expect(of(EL.fire)).toBe(1);
  });
  it('shoves whoever a block comes down on out from under it', () => {
    const w = at('all'), b = w.bodies, blocks = (): [number, number][] => { const wl = w.walls, out: [number, number][] = []; for (let k = 0; k < wl.type.length; k++) if (wl.type[k] === WALL.rock && wl.owner[k] === now(w).vidar && Math.abs(wl.y1[k] - wl.y2[k]) < 1e-9) out.push([(wl.x1[k] + wl.x2[k]) / 2, wl.y1[k]]); return out; };
    expect(until(w, 40, (v) => now(v).does === KNOWS.chalk && now(v).chalk.length > 0)).toBe(true);
    until(w, 5, () => blocks().length > 0, () => { const c = now(w).chalk[0]; if (c) { b.x[0] = c.x; b.y[0] = c.y; } });
    const [[x, y], [, y2]] = blocks(), d = Math.max(Math.abs(b.x[0] - x), Math.abs(b.y[0] - (y + y2) / 2));
    expect(d).toBeGreaterThan(CLASS.all.block + b.r[0]); expect(d).toBeLessThan(3);
  });
  it('leaves him where he was beaten, and no enemy to anybody', () => {
    const w = at('all'), v = now(w).vidar;
    until(w, 8, () => false); const x = w.bodies.x[v], y = w.bodies.y[v];
    w.klass!.at[0] = 0.01; w.bodies.hp[v] = 0.5; until(w, 6, () => false);
    expect(now(w).phase).toBe(CLASS_PHASE.won); expect(vidarDone(w, v)).toBe(true);
    expect(Math.hypot(w.bodies.x[v] - x, w.bodies.y[v] - y)).toBeLessThan(0.5);
  });
  it('ends each time with a burst that chalk stops', () => {
    const lost = (behind: boolean): number => {
      const w = at('all'), b = w.bodies, wl = w.walls;
      let took = 0;
      for (let t = 0; t < T(40); t++) {
        const q = now(w), dx = -9 - b.x[q.vidar], dy = 0 - b.y[q.vidar], d = Math.hypot(dx, dy);
        b.x[0] = -9; b.y[0] = 0; b.hp[0] = b.maxHp[0];
        if (q.does === KNOWS.glow) { wl.type.fill(0); if (behind) { const k = 0, mx = b.x[q.vidar] + dx * 0.7, my = b.y[q.vidar] + dy * 0.7; wl.type[k] = WALL.rock; wl.owner[k] = q.vidar; wl.hp[k] = wl.maxHp[k] = 90; wl.born[k] = w.clock[0]; wl.x1[k] = mx - (dy / d) * 1.5; wl.y1[k] = my + (dx / d) * 1.5; wl.x2[k] = mx + (dy / d) * 1.5; wl.y2[k] = my - (dx / d) * 1.5; } }
        const was = q.does; step(w, none);
        if (was === KNOWS.glow && now(w).does === KNOWS.spent) { took = b.maxHp[0] - b.hp[0]; break; }
      }
      return took;
    };
    expect(lost(true)).toBe(0); expect(lost(false)).toBeGreaterThan(20);
  });
});

it('is won by a party that plays it, alone and by two, from each round', () => {
  for (const [players, checkpoint, to] of [[1, 'start', CLASS_PHASE.place], [2, 'place', CLASS_PHASE.all], [1, 'all', CLASS_PHASE.won]] as const) expect(plays(createWorld(3, players, { room: 'class', checkpoint }), party(), 130, (w) => now(w).phase >= to)).toBeGreaterThan(0);
});
it('plays the same again from a snapshot', () => {
  const w = createWorld(5, 2, { room: 'class', checkpoint: 'place' }), p = party();
  plays(w, p, 12, () => false);
  const s = snapshot(w); for (let t = 0; t < 240; t++) step(w, none);
  const h = hashWorld(w); restore(w, s); for (let t = 0; t < 240; t++) step(w, none);
  expect(hashWorld(w)).toBe(h); expect(ARCH.vidar).toBeGreaterThan(0); expect(markerOf(w.def, 'crystal-0')).toBeTruthy();
});
