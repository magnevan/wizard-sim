import { beforeAll, describe, expect, it } from 'vitest';
import {
  ARCH, EL, KIND, MAX_SEATS, N_EL, NO_INPUT, SIDE, SLEDGE, SLEDGE_DOES, SLEDGE_PHASE, T, WALL, createWorld, hashWorld, joinSeat, lordTakes, loadRoom, markerOf, moment, restore, setIce, sledgeLine, snapshot, step, warNow, type World,
} from '../src';
import { applyHit } from '../src/hit';
import { party, plays } from './sledge-party';

beforeAll(async () => { await loadRoom('sledge'); });
/** The slot for a wall the tests raise. */
const MAX_K = 20;
const none = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const now = (w: World) => warNow(w)!;
const at = (checkpoint: string, players = 1): World => createWorld(3, players, { room: 'sledge', checkpoint });
/** Plays on, with everybody kept whole, until `done` or for `s` seconds. */
function until(w: World, s: number, done: (w: World) => boolean, each?: () => void): boolean {
  for (let t = 0; t < T(s); t++) { for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) w.bodies.hp[i] = w.bodies.maxHp[i]; each?.(); step(w, none); if (done(w)) return true; }
  return false;
}
const all = (w: World, arch: number) => [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] !== KIND.none && w.bodies.arch[i] === arch && i >= MAX_SEATS && w.bodies.hp[i] > 0);
const wall = (w: World, side: number) => all(w, ARCH.iceWall).filter((i) => { const q = now(w), dx = w.bodies.x[i] - q.x; return side === SIDE.west ? dx < -1 : side === SIDE.east ? dx > 1 : Math.abs(dx) < 1; });
const hit = (w: World, i: number, el: number, n = 1) => { const e = new Uint8Array(N_EL); e[el - 1] = n; return applyHit(w, i, e, 0, { scale: 1, heal: false, scald: false, freeze: false, source: 0, dirX: 0, dirY: -1, push: 0, spell: true }); };
/** The wagon at its top, the letter about it read out. */
const read = (): World => { const w = at('wagon'); until(w, 12, (v) => !moment(v) && now(v).t > 1); return w; };
/** The wagon at its top with whole walls and nobody pouring: how much of the west side `n` casts of el leave. */
function leaves(el: number, n: number, before = 0): number {
  const w = read(); setIce(w, SIDE.west, 1);
  if (before) { hit(w, wall(w, SIDE.west)[0], before); step(w, none); }
  for (let k = 0; k < n; k++) { for (const i of wall(w, SIDE.west)) hit(w, i, el); step(w, none); }
  return now(w).ice[SIDE.west].thick;
}

describe('the ice on the wagon', () => {
  it('melts under Fire, breaks under Earth, thickens under Water', () => {
    expect(leaves(EL.fire, 1)).toBeCloseTo(1 - SLEDGE.ices.fire); // (once, however many pieces the spell met)
    expect(leaves(EL.earth, 1)).toBeCloseTo(1 - SLEDGE.ices.rock);
    const w = read(); setIce(w, SIDE.west, 0.5); hit(w, wall(w, SIDE.west)[0], EL.water); step(w, none);
    expect(now(w).ice[SIDE.west].thick).toBeGreaterThan(0.5);
  });
  it('is brittle after Cold: it breaks more easily and melts more slowly', () => {
    expect(1 - leaves(EL.earth, 1, EL.cold)).toBeCloseTo(SLEDGE.ices.rock * SLEDGE.snaps);
    expect(1 - leaves(EL.fire, 1, EL.cold)).toBeCloseTo(SLEDGE.ices.fire * SLEDGE.melts);
  });
  it('lets you at him only through an open side, from that side', () => {
    const w = read(), b = w.bodies;
    const q = now(w); b.x[0] = q.x - 6; b.y[0] = q.y;
    expect(lordTakes(w, q.lord, 0)).toBe(0);
    setIce(w, SIDE.west, 0, { open: true, broken: true }); step(w, none);
    expect(wall(w, SIDE.west)).toHaveLength(0); expect(wall(w, SIDE.east)).toHaveLength(3);
    expect(lordTakes(w, q.lord, 0)).toBe(1);
    b.x[0] = q.x + 6;
    expect(lordTakes(w, q.lord, 0)).toBe(0);
  });
  it('is poured back on by the goblins with buckets, and closes sooner where it melted than where it broke', () => {
    const closes = (broken: boolean): number => { const w = read(); setIce(w, SIDE.west, 0, { open: true, broken }); let t = 0; until(w, 60, (v) => { t++; return !now(v).ice[SIDE.west].open; }); return t; };
    const melted = closes(false), broke = closes(true);
    expect(melted).toBeGreaterThan(T(2)); expect(broke).toBeLessThan(T(60)); expect(broke).toBeGreaterThan(melted);
  });
});

describe('the war', () => {
  it('begins as somebody steps out, with a line that breaks when a third of it has fallen', () => {
    const w = at('start'), b = w.bodies;
    expect(until(w, 2, (v) => now(v).phase !== SLEDGE_PHASE.waits)).toBe(false);
    b.y[0] -= 12;
    expect(until(w, 1, (v) => now(v).phase === SLEDGE_PHASE.lines)).toBe(true);
    expect(until(w, 0.1, (v) => !!moment(v))).toBe(true);
    expect(until(w, 20, (v) => now(v).marching > 0 && !moment(v))).toBe(true);
    until(w, 4, () => false);
    expect(now(w).marching).toBe(SLEDGE.line[0]);
    for (const i of all(w, ARCH.shieldbearer).slice(0, 2)) b.hp[i] = 0;
    until(w, 0.1, () => false);
    expect(now(w).marching).toBe(0);
    expect(all(w, ARCH.shieldbearer)).toHaveLength(SLEDGE.line[0] - 2);
  });
  it('sends the wagon down into the gate, which the third blow breaks, and each blow shakes its ice more', () => {
    const w = at('wagon'), b = w.bodies, lost: number[] = [];
    for (let k = 1; k <= 3; k++) {
      expect(until(w, 40, (v) => now(v).does === SLEDGE_DOES.slides, () => { b.x[0] = now(w).x + 20; for (const i of all(w, ARCH.bucketer)) b.hp[i] = 0; })).toBe(true);
      for (const s of [0, 1, 2]) setIce(w, s, 1);
      expect(until(w, 12, (v) => now(v).does === SLEDGE_DOES.stuck, () => { b.x[0] = now(w).x + 20; })).toBe(true);
      expect(now(w).gate).toBe(SLEDGE.gate - k); lost.push(1 - now(w).ice[SIDE.west].thick);
    }
    expect(lost[1]).toBeCloseTo(lost[0] * 2); expect(lost[2]).toBeCloseTo(lost[0] * 3);
    expect(all(w, ARCH.swarmer).length).toBeGreaterThan(0);
  });
  it('is slowed by a rock wall, which costs its front ice, and then does the gate no harm', () => {
    const w = at('wagon'), b = w.bodies, wl = w.walls;
    until(w, 40, (v) => now(v).does === SLEDGE_DOES.slides, () => { b.x[0] = now(w).x + 20; });
    setIce(w, SIDE.front, 1);
    const q = now(w), gate = q.gate, raise = (y: number) => { const k = Array.from(wl.type).findIndex((t, i) => !t && !(wl.charge[i] > 0)); wl.type[k] = WALL.rock; wl.owner[k] = 0; wl.born[k] = w.clock[0]; wl.hp[k] = wl.maxHp[k] = 50; wl.x1[k] = q.x - 2; wl.x2[k] = q.x + 2; wl.y1[k] = wl.y2[k] = y; };
    const g = markerOf(w.def, 'sledge-gate')!; raise(g.y - 3); raise(g.y + 2);
    expect(until(w, 20, (v) => now(v).does === SLEDGE_DOES.stuck, () => { b.x[0] = now(w).x + 20; })).toBe(true);
    expect(now(w).ice[SIDE.front].thick).toBeLessThan(0.7);
    expect(now(w).gate).toBe(gate);
  });
  it('falls to pieces with all three sides open, and he goes on on foot with half his health', () => {
    const w = at('wagon'); until(w, 5, (v) => !moment(v));
    for (const s of [0, 1, 2]) setIce(w, s, 0, { open: true });
    until(w, 0.1, () => false);
    expect(now(w).phase).toBe(SLEDGE_PHASE.foot); expect(now(w).hp).toBeCloseTo(SLEDGE.half); expect(all(w, ARCH.iceWall)).toHaveLength(0);
  });
  it('has him hit rock with the ram and stand there dazed, his ice cracked', () => {
    const w = at('foot'), b = w.bodies, wl = w.walls;
    until(w, 12, (v) => !moment(v) && now(v).t > 5);
    let cracked = false;
    until(w, 30, () => cracked, () => {
      const l = now(w).lord; b.x[0] = b.x[l]; b.y[0] = b.y[l] + 5; for (const i of [...all(w, ARCH.bucketer), ...all(w, ARCH.swarmer)]) b.hp[i] = 0;
      const y = b.y[l] + 3.4; wl.type[MAX_K] = WALL.rock; wl.owner[MAX_K] = 0; wl.born[MAX_K] = w.clock[0]; wl.hp[MAX_K] = wl.maxHp[MAX_K] = 50; wl.x1[MAX_K] = b.x[l] - 3; wl.x2[MAX_K] = b.x[l] + 3; wl.y1[MAX_K] = wl.y2[MAX_K] = y;
      cracked ||= now(w).dazed >= 0;
    });
    expect(cracked).toBe(true); expect(now(w).ice[SIDE.coat].thick).toBeCloseTo(1 - SLEDGE.coat.cracks, 1);
  });
  it('counts who is there as it begins, not as the room was made', () => {
    const w = at('start'), hp = now(w).lord; expect(w.bodies.maxHp[hp]).toBe(SLEDGE.hp);
    joinSeat(w, 1); w.bodies.y[0] -= 12;
    expect(until(w, 1, (v) => now(v).phase === SLEDGE_PHASE.lines)).toBe(true);
    until(w, 0.1, () => false);
    expect(w.bodies.maxHp[now(w).lord]).toBeCloseTo(SLEDGE.hp * SLEDGE.party[1]);
  });
  it('lets no more goblins through a broken gate than the fight can hold', () => {
    const w = at('start'), b = w.bodies; b.y[0] -= 12; until(w, 1, (v) => now(v).phase === SLEDGE_PHASE.lines);
    let most = 0;
    until(w, 90, () => false, () => { b.x[0] = 24; b.y[0] = now(w).y; most = Math.max(most, all(w, ARCH.swarmer).length); });
    expect(now(w).gate).toBe(0); expect(most).toBeLessThanOrEqual(SLEDGE.most[0]);
  });
  it('lets a hole made before the wagon runs count, down to a floor', () => {
    const w = createWorld(3, 1, { room: 'sledge' }), top = markerOf(w.def, 'sledge-top')!;
    until(w, 14, (v) => now(v).phase === SLEDGE_PHASE.lines && !moment(v) && now(v).t > 5, () => { w.bodies.x[0] = top.x - 6; w.bodies.y[0] = top.y + 1; });
    expect(now(w).phase).toBe(SLEDGE_PHASE.lines); hit(w, now(w).lord, EL.arcane, 5); step(w, none); expect(now(w).hp).toBe(1);
    setIce(w, SIDE.west, 0, { open: true }); hit(w, now(w).lord, EL.arcane, 5); step(w, none); expect(now(w).hp).toBeLessThan(1);
    for (let k = 0; k < 30; k++) { setIce(w, SIDE.west, 0, { open: true }); w.bodies.x[0] = top.x - 6; w.bodies.y[0] = top.y + 1; w.bodies.hp[0] = 100; hit(w, now(w).lord, EL.arcane, 5); step(w, none); }
    expect(now(w).hp).toBeCloseTo(SLEDGE.early, 2); expect(now(w).phase).toBe(SLEDGE_PHASE.lines);
  });
  it('starts the round over when everybody is down', () => {
    const w = at('wagon', 2), b = w.bodies; until(w, 6, (v) => !moment(v));
    setIce(w, SIDE.west, 0, { open: true });
    b.hp[0] = b.hp[1] = 0;
    for (let t = 0; t < T(12) && now(w).ice[SIDE.west].thick < 1; t++) step(w, none);
    expect(now(w).phase).toBe(SLEDGE_PHASE.wagon); expect(now(w).ice[SIDE.west].thick).toBe(1); expect(b.downed[0] + b.downed[1]).toBe(0);
    step(w, none); step(w, none); expect(sledgeLine(w)?.text).toMatch(/you got up again/);
  });
  it('is won by a party of two that melts and strikes, and the same again from a snapshot', () => {
    const w = at('wagon', 2), p = party();
    expect(plays(w, p, 150, (v) => now(v).phase === SLEDGE_PHASE.foot)).toBeGreaterThan(20);
    const s = snapshot(w), rest = (): number => { for (let t = 0; t < 300; t++) step(w, none); return hashWorld(w); }, a = rest();
    restore(w, s); expect(rest()).toBe(a);
    restore(w, s);
    expect(plays(w, p, 300, (v) => now(v).phase === SLEDGE_PHASE.won)).toBeGreaterThan(10);
  });
});
