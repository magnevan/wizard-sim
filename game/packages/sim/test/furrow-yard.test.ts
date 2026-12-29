import { describe, expect, it } from 'vitest';
import {
  ARCH, BTN, CARRY, FURROW, FURROW_PHASE, KIND, MAX_SEATS, MAX_WALLS, NO_INPUT, OX, OX_DOES, STRUCT, T, TEAM, THING, YOKE, boarThorns, YOKE_PHASE, createWorld, furrowPhase, furrowSite, hashWorld, isOx, moment, MOMENTS, moveThing, oxNow, quantize, restore, rootsCut,
  snapshot, spawnEnemy, step, thingOf, yokeNow, yokeOpen, type PlayerInput, type World,
} from '../src';
import { segLen, wallAt } from '../src/walls';
import { fightOn, inputsOf, party } from './yoke-party';

const yard = (round: 0 | 1 | 2, players = 1, seed = 11): World => createWorld(seed, players, { room: 'furrow', checkpoint: ['yoke', 'yoke-2', 'yoke-3'][round] });
const bell = (w: World) => thingOf(w, THING.bell)!;
const stand = (w: World, ticks: number, each: (w: World) => void = () => {}): void => { for (let n = 0; n < ticks; n++) { step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); each(w); } };
/** Nobody comes: what is tried is him, his roots and the bell. */
const quiet = (w: World): void => { const b = w.bodies; for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && ![ARCH.yoke, ARCH.yokeRoot, ARCH.fern].includes(b.arch[i] as never)) b.kind[i] = KIND.none; };
const put = (w: World, x: number, y: number): void => { const s = furrowSite(w); moveThing(w, bell(w).k, s.mid.x + x, s.mid.y + y); };
/** The round has begun and its roots are in the ground. */
function begun(round: 0 | 1 | 2, players = 1): World { const w = yard(round, players); stand(w, T(4), quiet); expect(yokeNow(w)!.phase).toBe(YOKE_PHASE.fights); return w; }
const rootBodies = (w: World): number[] => [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.yokeRoot);
/** Cuts what is tight, by hand. */
const cut = (w: World): void => { for (const i of rootBodies(w)) w.bodies.hp[i] = 0; };

describe('the fight for the yoke', () => {
  it.each([[1, 11], [2, 12], [4, 13]])('is won by a party of %i who puts the bell across the yard and strikes while he pulls', (players, seed) => {
    const w = yard(0, players, seed), p = party(), rounds = new Set<number>();
    let n = 0;
    for (; n < T(220) && yokeNow(w)!.phase < YOKE_PHASE.sleeps; n++) { fightOn(w, p); if (yokeNow(w)!.phase === YOKE_PHASE.fights) rounds.add(yokeNow(w)!.round); }
    expect(yokeNow(w)!.phase).toBe(YOKE_PHASE.sleeps);
    expect([...rounds]).toEqual([0, 1, 2]);
    expect(n / 60).toBeGreaterThan(60);
    // he lies at his door, and the room starts over in a while
    stand(w, 5);
    expect(oxNow(w)!.does).toBe(OX_DOES.lies);
    expect(Math.abs(oxNow(w)!.chest[0] - furrowSite(w).door.x)).toBeLessThan(2);
    expect(furrowPhase(w)).toBe(FURROW_PHASE.home);
    stand(w, T(FURROW.over) + 5);
    expect(furrowPhase(w)).toBe(FURROW_PHASE.start); expect(yokeNow(w)!.phase).toBe(YOKE_PHASE.waits);
  }, 60000);

  it.each([1, 4])('is not won by %i who never touch the bell', (players) => {
    const w = yard(0, players), p = party({ deaf: true });
    for (let n = 0; n < T(150); n++) fightOn(w, p);
    expect(yokeNow(w)!.round).toBe(0); expect(yokeNow(w)!.hp).toBe(1);
  }, 60000);

  it('tightens only the root he pulls against, and only a tight one can be hit', () => {
    const w = begun(0);
    put(w, 1, 5); stand(w, T(7), quiet);
    expect(yokeNow(w)!.roots.map((r) => r.taut)).toEqual([false, false]); expect(rootBodies(w)).toEqual([]);
    put(w, -17, 0); stand(w, T(8), quiet);
    const q = yokeNow(w)!;
    expect(q.roots.map((r) => r.taut)).toEqual([true, false]); // (the one in the east)
    expect(oxNow(w)!.does).toBe(OX_DOES.strains); expect(rootBodies(w).length).toBe(3);
    // he comes no further than it is long
    expect(Math.hypot(oxNow(w)!.chest[0] - q.roots[0].x, oxNow(w)!.chest[1] - q.roots[0].y)).toBeLessThan(q.roots[0].long + 0.1);
    // what hits all of it counts once
    for (const i of rootBodies(w)) w.bodies.hp[i] -= 10;
    stand(w, 2, quiet);
    expect(yokeNow(w)!.roots[0].hp).toBeCloseTo(1 - 10 / YOKE.root, 5);
  });

  it('is shut and heals while a root holds, opens with the last one, and one takes hold again after a while', () => {
    const w = begun(0), at = w.yoke!.at;
    at[0] -= 30; const was = at[0];
    put(w, -17, 0); stand(w, T(5), quiet);
    expect(at[0]).toBeGreaterThan(was); expect(yokeOpen(w)).toBe(false);
    const face = oxNow(w)!.chest[0];
    cut(w); stand(w, T(1), quiet);
    expect(face - oxNow(w)!.chest[0]).toBeGreaterThan(2.5); // (he stumbles ahead)
    expect(yokeOpen(w)).toBe(false); // the other one still holds
    put(w, 17, 0); stand(w, T(8), quiet); cut(w); stand(w, 5, quiet);
    expect(yokeOpen(w)).toBe(true);
    stand(w, T(YOKE.again - 1), quiet); expect(yokeOpen(w)).toBe(true);
    stand(w, T(2), quiet); expect(yokeOpen(w)).toBe(false);
    // and a third gone ends the round
    cut(w); for (let k = 0; k < 3000 && !yokeOpen(w); k++) { put(w, k % 1000 < 500 ? -17 : 17, 0); stand(w, 1, quiet); cut(w); }
    w.bodies.hp[yokeNow(w)!.body] -= at[1] / 3 + 30; stand(w, 2, quiet);
    expect(yokeNow(w)!.phase).toBe(YOKE_PHASE.lull); expect(yokeNow(w)!.hp).toBeCloseTo(2 / 3, 5);
    stand(w, T(YOKE.lull) + 1, quiet); expect(yokeNow(w)!.round).toBe(1);
  });

  it('holds him backwards as well, when he makes room for somebody shut in beside him', () => {
    const w = begun(0), s = furrowSite(w), b = w.bodies;
    put(w, 1, -15); // (he stands with his head towards the barn, and they are put against his flank and its wall over and over)
    for (let n = 0; n < T(30); n++) {
      stand(w, 1, quiet);
      if (n % 60 === 0) { b.x[0] = s.door.x + 5; b.y[0] = -39; b.hp[0] = b.maxHp[0]; }
      const o = oxNow(w)!;
      for (const r of yokeNow(w)!.roots) expect(Math.hypot(o.chest[0] - r.x, o.chest[1] - r.y)).toBeLessThan(r.long + 0.1);
    }
  });

  it('holds him in round 2 only when he stands', () => {
    const w = begun(1), s = furrowSite(w);
    put(w, -16, 4); // (led to and fro he is never held)
    for (let n = 0; n < T(30); n++) { const o = oxNow(w)!; if (Math.hypot(o.chest[0] - bell(w).x, o.chest[1] - bell(w).y) < 6) put(w, o.chest[0] > s.mid.x ? -16 : 16, 4); stand(w, 1, quiet); }
    expect(yokeNow(w)!.roots.length).toBe(0); expect(yokeOpen(w)).toBe(true);
    put(w, 0, 0); stand(w, T(12), quiet);
    expect(yokeNow(w)!.roots.length).toBe(1); expect(yokeOpen(w)).toBe(false);
  });

  it('wants its bell on the hook in round 3, and three ferns on his legs shut it until one is cut', () => {
    const w = begun(2), s = furrowSite(w), b = w.bodies;
    stand(w, T(5), quiet); expect(yokeOpen(w)).toBe(false);
    b.x[0] = s.hook.x; b.y[0] = s.hook.y + 1.5; put(w, s.hook.x - s.mid.x, s.hook.y + 1.5 - s.mid.y);
    const use = quantize({ ...NO_INPUT, buttons: BTN.use });
    step(w, [use]); step(w, [NO_INPUT]); expect(bell(w).by).toBe(0);
    step(w, [use]); expect(bell(w).fixed).toBe(true);
    b.x[0] = s.mid.x - 15; b.y[0] = s.mid.y;
    let opened = 0;
    for (let n = 0; n < T(60) && yokeNow(w)!.ferns.filter((f) => f.on).length < 3; n++) { stand(w, 1, quiet); if (yokeOpen(w)) opened++; b.hp[0] = b.maxHp[0]; }
    expect(opened / 60).toBeGreaterThan(8);
    stand(w, 1, quiet); expect(yokeOpen(w)).toBe(false);
    expect(Math.hypot(oxNow(w)!.chest[0] - s.held.x, oxNow(w)!.chest[1] - s.held.y)).toBeLessThan(1.6);
    const on = yokeNow(w)!.ferns.find((f) => f.on)!;
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.fern && b.x[i] === on.x && b.y[i] === on.y) b.hp[i] = 0;
    stand(w, 2, quiet); expect(yokeOpen(w)).toBe(true);
  });

  it('comes to where the last roots hold him from wherever he was led, and never goes round and round it', () => {
    const stuck: string[] = [];
    for (let k = 0; k < 16; k++) for (const [far, secs] of [[16, 9], [9, 7]]) {
      const w = begun(2), s = furrowSite(w), a = (k / 16) * 2 * Math.PI, x = Math.cos(a) * far, y = Math.sin(a) * far;
      stand(w, T(secs), (v) => { quiet(v); put(v, x, y); });
      moveThing(w, bell(w).k, s.hook.x, s.hook.y, true);
      let n = 0;
      for (; n < T(45) && !yokeOpen(w); n++) { stand(w, 1, quiet); w.bodies.hp[0] = w.bodies.maxHp[0]; }
      if (!yokeOpen(w)) stuck.push(`${x.toFixed(0)},${y.toFixed(0)} for ${secs} s`);
    }
    expect(stuck).toEqual([]);
  }, 60000);

  it('lets a friend take the bell from somebody who has left, and starts over without waiting for them', () => {
    const w = begun(0, 2), s = furrowSite(w), b = w.bodies, use = quantize({ ...NO_INPUT, buttons: BTN.use });
    const both = (secs: number, mine: (n: number) => PlayerInput): void => { for (let n = 0; n < T(secs); n++) { step(w, [mine(n), NO_INPUT, NO_INPUT, NO_INPUT]); quiet(w); b.hp[1] = b.maxHp[1]; } };
    const here = (n: number): PlayerInput => quantize({ ...NO_INPUT, aimX: 200 + (n % 2) * 40 });
    b.x[1] = bell(w).x; b.y[1] = bell(w).y + 0.5; b.x[0] = b.x[1] + 1.2; b.y[0] = b.y[1];
    step(w, [NO_INPUT, use]); expect(bell(w).by).toBe(1);
    const beside = (): void => { b.x[0] = b.x[1] + 1.2; b.y[0] = b.y[1]; };
    // (they only stand still for a while: it is theirs)
    both(CARRY.away - 5, here); beside(); step(w, [use]); expect(bell(w).by).toBe(1);
    both(6, here); beside(); step(w, [use]); expect(bell(w).by).toBe(0);
    // the one who still plays walks away: whoever has left does not keep the round going
    w.yoke!.at[0] -= 40; b.x[1] = s.mid.x; b.y[1] = s.mid.y + 6;
    both(YOKE.away + 1, (n) => { b.x[0] = s.mid.x - YOKE.leaves - s.r - 4; b.y[0] = s.mid.y - 3; return here(n); });
    expect(yokeNow(w)!.phase).toBe(YOKE_PHASE.gathers); expect(yokeNow(w)!.hp).toBe(1);
  });

  it('keeps him in the yard however far off the bell is led, so that the next root can still come taut', () => {
    const w = begun(1, 2), s = furrowSite(w);
    stand(w, T(20), (v) => { quiet(v); put(v, -43, -1); });
    expect(Math.hypot(oxNow(w)!.chest[0] - s.mid.x, oxNow(w)!.chest[1] - s.mid.y)).toBeLessThan(s.r + YOKE.leash + 0.1);
    const [r] = yokeNow(w)!.roots; expect(r).toBeDefined(); expect(r.long).toBeLessThanOrEqual(YOKE.long);
    let taut = false;
    for (let k = 0; k < 8 && !taut; k++) stand(w, T(4), (v) => { quiet(v); put(v, Math.cos(k * 2.4) * 17, Math.sin(k * 2.4) * 15); taut ||= yokeNow(v)!.roots.some((q) => q.taut); });
    expect(taut).toBe(true);
  });

  it('keeps thorns off a root that can be cut, and does not fill the yard with them', () => {
    const w = yard(1, 2), p = party(), b = w.bodies, hidden: string[] = [];
    let most = 0, tight = 0;
    for (let n = 0; n < T(60) && yokeNow(w)!.round === 1; n++) {
      fightOn(w, p); for (let s = 0; s < 2; s++) b.hp[s] = b.maxHp[s];
      w.yoke!.at[0] = Math.max(w.yoke!.at[0], w.yoke!.at[1] * 0.5); if (yokeNow(w)!.body >= 0) b.hp[yokeNow(w)!.body] = w.yoke!.at[0];
      const wl = w.walls, o = oxNow(w)!; let all = 0;
      const taut = yokeNow(w)!.roots.filter((r) => r.taut); if (taut.length) tight++;
      for (let k = 0; k < MAX_WALLS; k++) if (boarThorns(w, k)) { all++; for (const r of taut) if (segLen((wl.x1[k] + wl.x2[k]) / 2, (wl.y1[k] + wl.y2[k]) / 2, ...o.chest, r.x, r.y) < YOKE.thorns.root - 0.3) hidden.push(`${n}`); }
      most = Math.max(most, all);
    }
    expect(tight).toBeGreaterThan(0); expect(most).toBeGreaterThan(0); expect(most).toBeLessThanOrEqual(YOKE.thorns.most); expect(hidden).toEqual([]);
  }, 60000);

  it('stands still between two rounds while he bellows, each once, and not with a wizard far off', () => {
    const wins = (w: World): void => { for (let n = 0; n < T(60) && yokeNow(w)!.phase === YOKE_PHASE.fights; n++) { if (yokeNow(w)!.round === 0) for (const r of yokeNow(w)!.roots) if (r.taut) cut(w); if (yokeOpen(w)) w.bodies.hp[yokeNow(w)!.body] = 0; else put(w, n % T(16) < T(8) ? -17 : 17, 0); stand(w, 1, quiet); } };
    for (const round of [0, 1] as const) {
      const w = begun(round); wins(w);
      expect([moment(w)?.name, moment(w)?.by, yokeNow(w)!.line]).toEqual([round ? 'uproots' : 'stirs', oxNow(w)!.bodies[0], 0]);
      if (!round) expect(rootsCut(w).length).toBe(2); // (they are there to be torn out)
      const time = w.clock[0], snap = snapshot(w), rest = Math.round(MOMENTS.stirs.s * 60);
      stand(w, rest - 1); expect([w.clock[0], !!moment(w)]).toEqual([time, true]);
      stand(w, 90); const after = hashWorld(w); restore(w, snap); stand(w, rest - 1 + 90); expect(hashWorld(w)).toBe(after);
      stand(w, T(YOKE.lull)); expect([moment(w), yokeNow(w)!.phase, yokeNow(w)!.round]).toEqual([undefined, YOKE_PHASE.fights, round + 1]);
    }
    const w = begun(1, 2), s = furrowSite(w); w.bodies.x[1] = s.mid.x - 60; wins(w);
    expect([moment(w), yokeNow(w)!.phase]).toEqual([undefined, YOKE_PHASE.lull]);
    stand(w, T(YOKE.lull) + 2); expect(yokeNow(w)!.round).toBe(2);
  });

  it('comes back the same after a rollback, in every round', () => {
    for (const round of [0, 1, 2] as const) {
      const w = yard(round, 2), p = party();
      for (let n = 0; n < T(14); n++) fightOn(w, p);
      const snap = snapshot(w), inputs: PlayerInput[][] = [], hashes: number[] = [];
      for (let n = 0; n < T(12); n++) { const i = inputsOf(w, p); inputs.push(i); step(w, i); hashes.push(hashWorld(w)); }
      restore(w, snap);
      expect(inputs.map((i) => { step(w, i); return hashWorld(w); })).toEqual(hashes);
    }
  }, 60000);

  it('starts the round over, yoke and all, when they walk away, and waits for them', () => {
    const w = begun(1), s = furrowSite(w), b = w.bodies, at = w.yoke!.at;
    at[0] -= 60; put(w, 0, 0); stand(w, T(8), quiet); expect(yokeNow(w)!.roots.length).toBe(1);
    const boar = spawnEnemy(w, ARCH.boar, s.mid.x, s.mid.y + 8); w.yoke!.tag[boar] = 2;
    b.x[0] = s.mid.x - YOKE.leaves - s.r - 2; b.y[0] = s.mid.y - 3;
    stand(w, T(YOKE.away) - 5); expect(yokeNow(w)!.phase).toBe(YOKE_PHASE.fights);
    stand(w, 10);
    expect(yokeNow(w)!.phase).toBe(YOKE_PHASE.gathers); expect(yokeNow(w)!.round).toBe(1); expect(yokeNow(w)!.hp).toBeCloseTo(2 / 3, 5); expect(yokeNow(w)!.roots).toEqual([]); expect(b.kind[boar]).toBe(KIND.none);
    stand(w, T(20)); expect(yokeNow(w)!.phase).toBe(YOKE_PHASE.gathers);
    expect(Math.hypot(oxNow(w)!.chest[0] - s.mid.x, oxNow(w)!.chest[1] - s.mid.y)).toBeLessThan(2.5);
    b.x[0] = s.mid.x - 12; stand(w, 5); expect(yokeNow(w)!.phase).toBe(YOKE_PHASE.fights);
  });

  it('lets the bell lie where its bearer fell, and starts over once all of them have', () => {
    const w = begun(0, 2), b = w.bodies;
    b.x[0] = bell(w).x + 0.5; b.y[0] = bell(w).y; b.x[1] = b.x[0] + 14;
    step(w, [quantize({ ...NO_INPUT, buttons: BTN.use })]); expect(bell(w).by).toBe(0);
    b.hp[0] = -5; stand(w, 2, quiet);
    expect(b.downed[0]).toBe(1); expect(bell(w).by).toBe(-1); expect(Math.hypot(bell(w).x - b.x[0], bell(w).y - b.y[0])).toBeLessThan(2);
    // a friend takes it
    stand(w, T(1), quiet); b.x[1] = bell(w).x; b.y[1] = bell(w).y + 0.5;
    step(w, [NO_INPUT, quantize({ ...NO_INPUT, buttons: BTN.use })]); expect(bell(w).by).toBe(1);
    b.hp[1] = -5; stand(w, T(YOKE.down) + 10, quiet);
    expect(yokeNow(w)!.phase).toBeLessThanOrEqual(YOKE_PHASE.fights); expect([b.downed[0], b.downed[1]]).toEqual([0, 0]); expect(yokeNow(w)!.t).toBeLessThan(T(3)); expect(yokeNow(w)!.hp).toBe(1);
  });

  it('never leaves him stuck, wherever in the yard the bell lies, held or not', () => {
    const s = { x: 72, y: -21 }, stuck: string[] = [];
    for (const [x, y] of [[-18, -17], [18, -17], [18, 17], [-18, 17], [0, -14], [0, 17], [18, 0], [-18, 0]]) {
      const w = begun(0);
      // a root tightens whichever way he pulls, but for the way straight between them, and once they are cut he gets there
      for (let n = 0; n < T(60) && yokeNow(w)!.roots.length; n++) { const r = yokeNow(w)!.roots[0]; put(w, r.x > s.x ? -17 : 17, 0); stand(w, 1, quiet); if (yokeNow(w)!.roots.some((q) => q.taut)) cut(w); }
      if (yokeNow(w)!.roots.length) stuck.push(`${x},${y}: roots left`);
      put(w, x, y);
      for (let n = 0; n < T(7); n++) stand(w, 1, quiet);
      const o = oxNow(w)!, d0 = Math.hypot(o.chest[0] - s.x - x, o.chest[1] - s.y - y);
      // held again by now, or there
      if (d0 > 8) for (let n = 0; n < T(40) && Math.hypot(oxNow(w)!.chest[0] - s.x - x, oxNow(w)!.chest[1] - s.y - y) > 8; n++) { stand(w, 1, quiet); if (n % 60 === 0) cut(w); }
      const d = Math.hypot(oxNow(w)!.chest[0] - s.x - x, oxNow(w)!.chest[1] - s.y - y);
      if (d > 8) stuck.push(`${x},${y}: ${d.toFixed(1)} u short`);
    }
    expect(stuck).toEqual([]);
  }, 60000);

  it('lets him back off the edge of the yard, so that a bell led out past it and home again never pins him there', () => {
    const pinned: string[] = [];
    for (const [x, y] of [[-32, -4], [-32, 4], [-30, -10], [-30, 10], [-28, 0], [-34, -8], [32, -4], [32, 6], [-22, 20], [22, 20]]) {
      const w = begun(0), s = furrowSite(w), cuts = (v: World): void => { quiet(v); if (yokeNow(v)!.roots.some((q) => q.taut)) cut(v); };
      for (let n = 0; n < T(60) && yokeNow(w)!.roots.length; n++) { const r = yokeNow(w)!.roots[0]; put(w, r.x > s.mid.x ? -17 : 17, 0); stand(w, 1, cuts); }
      put(w, x, y); stand(w, T(14), cuts);
      put(w, 0, 0);
      const short = (): number => Math.hypot(oxNow(w)!.chest[0] - s.mid.x, oxNow(w)!.chest[1] - s.mid.y);
      let n = 0;
      for (; n < T(40) && short() > 8; n++) stand(w, 1, cuts);
      if (short() > 8) pinned.push(`${x},${y}: ${short().toFixed(1)} u short`);
    }
    expect(pinned).toEqual([]);
  }, 60000);

  it('pins nobody against the barn, nor hurts the ox', () => {
    const w = begun(0, 4), b = w.bodies, s = furrowSite(w), spots = [[66.5, -39], [70, -39], [74, -39], [77.5, -39]];
    for (let n = 0; n < T(30) && yokeNow(w)!.roots.length; n++) { put(w, [-17, 17][Math.floor(n / T(6)) % 2], n % T(12) < T(6) ? -10 : 10); stand(w, 1, quiet); cut(w); }
    let longest = 0; const inside = [0, 0, 0, 0], wrong: string[] = [];
    for (let n = 0; n < T(40); n++) {
      put(w, n % T(16) < T(8) ? -1 : 5, -17.5);
      // they stand in between him and the wall, and are put back there whenever he has moved them off
      if (n % T(4) === 0) spots.forEach(([x, y], i) => { b.x[i] = x; b.y[i] = y; inside[i] = 0; });
      step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); quiet(w); cut(w);
      const o = oxNow(w)!;
      for (let i = 0; i < 4; i++) {
        b.hp[i] = b.maxHp[i];
        if (wallAt(w, b.x[i], b.y[i], b.r[i] - STRUCT.wallThickness, TEAM.players, true) >= 0) wrong.push(`seat ${i} in a wall`);
        inside[i] = OX.r + b.r[i] - Math.min(segLen(b.x[i], b.y[i], ...o.chest, ...o.middle), segLen(b.x[i], b.y[i], ...o.middle, ...o.hind)) > 0.15 ? inside[i] + 1 : 0;
        longest = Math.max(longest, inside[i]);
      }
    }
    expect(wrong).toEqual([]); expect(longest).toBeLessThan(45);
    // and each of them walks out from there at once
    for (let n = 0; n < T(4); n++) { step(w, spots.map(([x], i) => quantize({ ...NO_INPUT, moveX: x < 72 ? -127 : 127, moveY: Math.abs(b.x[i] - 72) > 6 ? 127 : 0 }))); quiet(w); for (let i = 0; i < 4; i++) b.hp[i] = b.maxHp[i]; }
    for (let i = 0; i < 4; i++) expect(b.y[i]).toBeGreaterThan(-34);
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (isOx(w, i)) expect(b.hp[i]).toBe(b.maxHp[i]);
    expect(s.r).toBe(20);
  });
});
