/** The battery's end (battery-glass.ts): the crystal lit, the glass running west, the raiders bolting from it, and the quiet that ends with it. */
import { describe, expect, it } from 'vitest';
import {
  ARCH, BSTEP, EV, GLASS, KIND, MAX_SEATS, NO_INPUT, RAID, T, TERRAIN, WALL, WELL, createWorld, glassFront, glassEndAt, glassRunning, markerOf, spawnEnemy, step,
  type World,
} from '../src';
import { siteOf } from '../src/battery';

const NONE = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const raiders = (w: World): number[] => { const out: number[] = []; w.battery!.raid.forEach((r, i) => { if (r) out.push(i); }); return out; };
/** Every stretch of the glass, the battery's first. */
const panes = (w: World): number[] => [...w.walls.type.keys()].filter((k) => w.walls.type[k] === WALL.barrier && w.walls.owner[k] === TERRAIN).sort((a, b) => w.walls.x1[b] - w.walls.x1[a]);
const glass = (w: World): number => { for (let k = 0; k < w.walls.type.length; k++) if (w.walls.type[k] === WALL.barrier && w.walls.owner[k] === TERRAIN) return k; return -1; };

/** `n` wizards at the opening's crystal, the fight over, and Fire just come to it. */
function lit(n = 1): World {
  const w = createWorld(1, n, { room: 'opening', checkpoint: 'battery-repair' }), [x, y] = siteOf(w.def).well!;
  for (let i = 0; i < n; i++) { w.bodies.x[i] = x - 1.5 + i; w.bodies.y[i] = y + 3; }
  for (let t = 0; t < T(WELL.wait + 1) && !w.battery!.mend[2]; t++) step(w, NONE);
  w.bodies.burn[w.battery!.mend[2] - 1] = 60;
  step(w, NONE);
  expect(w.enc.state[1]).toBe(BSTEP.repair);
  return w;
}
/** Steps to `t` ticks after that, calling `each` after every tick. */
function to(w: World, t: number, each: () => void = () => {}): void {
  while (w.battery!.wellT[2] < t) { step(w, NONE); each(); }
}

describe('the glass comes back', () => {
  it('from the east end, once the lotuses are lit, pane by pane over the gorge to the last pylon', () => {
    const w = lit(), { gate, brink, end, wallY, well } = siteOf(w.def), notes: number[] = [], bad: string[] = [];
    expect(GLASS.from).toBeGreaterThan(WELL.relit);
    to(w, T(GLASS.from) - 1);
    expect(glass(w)).toBe(-1);
    let last = gate[1], passed = 0, ends = 0;
    to(w, glassEndAt(w.def) + 60, () => {
      const x = glassFront(w);
      if (x === undefined) return;
      if (x > last + 1e-9) bad.push(`back east at ${w.battery!.wellT[2]}`);
      if (last > well![0] && x <= well![0]) passed = w.battery!.wellT[2] / 60;
      last = x;
      const ks = panes(w), near = ks[0], far = ks[1];
      if (near === undefined || w.walls.x1[near] !== gate[1] || Math.abs(w.walls.x2[near] - Math.max(x, brink![1])) > 1e-6) bad.push(`the near stretch is wrong at ${w.battery!.wellT[2]}`);
      if ((far !== undefined) !== (x < brink![0])) bad.push(`the far stretch stands too soon or too late at ${w.battery!.wellT[2]}`);
      if (far !== undefined && (w.walls.x1[far] !== brink![0] || Math.abs(w.walls.x2[far] - x) > 1e-6)) bad.push(`the far stretch is wrong at ${w.battery!.wellT[2]}`);
      if (ks.some((k) => w.walls.y1[k] !== wallY || w.walls.y2[k] !== wallY)) bad.push('off its line');
      for (const e of w.events) { if (e.ev === EV.glassPane) notes.push(e.x); if (e.ev === EV.glassEnd) ends++; }
    });
    expect(bad).toEqual([]);
    expect(passed).toBeGreaterThan(8); // time to walk up from the well (23 u away, 4.2 u/s)
    expect(notes.length).toBe(8);
    expect(ends).toBe(1);
    expect(last).toBeCloseTo(end![0], 6);
    expect(end![0]).toBe(markerOf(w.def, 'glass-end')!.x);
    expect(glassRunning(w)).toBe(false);
  });

  it('is a real wall: goblins don\'t come through it, nor their arrows', () => {
    const w = lit(), { wallY } = siteOf(w.def), b = w.bodies;
    to(w, glassEndAt(w.def) + 5);
    for (const i of raiders(w)) b.kind[i] = KIND.none;
    b.x[0] = 234; b.y[0] = wallY + 5;
    const foes = [spawnEnemy(w, ARCH.swarmer, 233, wallY - 6, {}), spawnEnemy(w, ARCH.caster, 236, wallY - 8, {})], hp = b.hp[0];
    let south = -Infinity;
    for (let t = 0; t < 420; t++) { step(w, NONE); for (const i of foes) if (b.kind[i] === KIND.enemy && Math.abs(b.x[i] - 234) < 30) south = Math.max(south, b.y[i]); }
    expect(south).toBeLessThan(wallY);
    expect(b.hp[0]).toBe(hp);
  });

  it('ends the quiet: before it nobody stays down, after it a wizard can be downed again', () => {
    const w = lit(2);
    w.bodies.hp[0] = 0; to(w, T(1));
    expect(w.bodies.downed[0]).toBe(0);
    to(w, glassEndAt(w.def));
    w.bodies.hp[0] = 0; step(w, NONE); step(w, NONE);
    expect(w.bodies.downed[0]).toBe(1);
  });

  it('never in the battery\'s own room, which has no west', () => {
    const w = createWorld(1, 1, { room: 'battery' });
    w.enc.state[0] = 1; w.enc.state[1] = BSTEP.repair; w.battery!.wellT[2] = 1;
    to(w, T(30));
    expect(glass(w)).toBe(-1);
    expect(glassFront(w)).toBeUndefined();
    expect(raiders(w)).toEqual([]);
  });
});

describe('the raiders at the stores', () => {
  it.each([[1, RAID.few], [2, RAID.few], [3, RAID.many], [4, RAID.many]])('%i wizards: %i of them bolt for the bridge along the glass, hurt nobody, and are gone', (n, many) => {
    const w = lit(n), b = w.bodies, { west, wallY } = siteOf(w.def), hp = b.hp.slice(0, n), bad: string[] = [];
    expect(raiders(w)).toHaveLength(many);
    let ran = 0;
    to(w, T(45), () => {
      for (const i of raiders(w)) {
        if (b.x[i] > west![0] && b.y[i] < wallY) bad.push(`${i} north of the glass at ${w.battery!.wellT[2]}`);
        if (!ran && b.x[i] < west![0] - 5) ran = w.battery!.wellT[2];
      }
    });
    expect([...new Set(bad)]).toEqual([]);
    expect(ran).toBeGreaterThan(0);
    expect(ran).toBeLessThan(glassEndAt(w.def)); // over the bridge while the glass still runs beside them
    expect(raiders(w)).toEqual([]);
    expect(b.hp.slice(0, n)).toEqual(hp);
  });

  it('one followed all the way turns on you, rather than standing about', () => {
    const w = lit(), b = w.bodies, { end } = siteOf(w.def);
    b.x[0] = end![0] - 6; b.y[0] = end![1] - 30;
    to(w, T(60), () => { b.hp[0] = b.maxHp[0]; });
    expect(raiders(w)).toEqual([]);
  });

  it('one that is hit turns and fights', () => {
    const w = lit(), b = w.bodies, [i] = raiders(w);
    to(w, 5);
    b.x[0] = b.x[i] + 2; b.y[0] = b.y[i];
    b.hp[i] -= 1; step(w, NONE);
    expect(w.battery!.raid[i]).toBe(0);
    const hp = b.hp[0];
    for (let t = 0; t < 240; t++) step(w, NONE);
    expect(b.hp[0]).toBeLessThan(hp);
  });

  it('come out of the trees while you fight on foot, and the fight is won without them', () => {
    const w = createWorld(1, 1, { room: 'opening', checkpoint: 'battery-burst' }), b = w.bodies;
    for (let t = 0; t < T(WELL.breath) + 2; t++) step(w, NONE);
    expect(w.enc.state[1]).toBe(BSTEP.hands);
    const mine = raiders(w);
    expect(mine).toHaveLength(RAID.few);
    for (let t = 0; t < T(60) && w.enc.state[1] === BSTEP.hands; t++) {
      if (t % 60 === 0) { b.hp[0] = b.maxHp[0]; for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && !w.battery!.raid[i] && !w.yard?.tag[i] && !w.inf?.tag[i] && !w.ambush?.tag[i]) b.kind[i] = KIND.none; }
      step(w, NONE);
    }
    expect(w.enc.state[1]).toBe(BSTEP.after);
    expect(raiders(w)).toEqual(mine);
  });
});
