import { describe, expect, it } from 'vitest';
import {
  ARCH, BTN, CARRY, DEER_DOES, alive, KIND, MAX_BODIES, MAX_SEATS, NO_INPUT, STAG, STAG_PHASE, T, THING, carriedBy, createWorld, deerNow, glowsNow, hashWorld, inGlow, isStag, quantize,
  restore, snapshot, stagPhase, stagRound, stagShare, step, stonesNow, thingOf, type PlayerInput, type World,
} from '../src/index';

const world = (seats = 1, checkpoint?: string): World => createWorld(7, seats, { room: 'stag', checkpoint });
const idle = (): PlayerInput[] => Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const run = (w: World, ticks: number, each?: (w: World) => PlayerInput[] | void): void => { for (let k = 0; k < ticks; k++) step(w, each?.(w) ?? idle()); };
const keep = (w: World): void => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) w.bodies.hp[s] = w.bodies.maxHp[s]; };
const put = (w: World, s: number, x: number, y: number): void => { w.bodies.x[s] = x; w.bodies.y[s] = y; w.bodies.kx[s] = w.bodies.ky[s] = 0; };
const stagBody = (w: World): number => { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && isStag(w, i)) return i; return -1; };
/** Seat s stands before stone n until the stag's run is on its way, and is then gone from its line. */
function bait(w: World, n: number, s = 0): boolean {
  const m = stonesNow(w)[n];
  let x = m.x * 0.81, y = m.y * 0.81, d = 1, ux = 0, uy = 0;
  for (let k = 0; k < T(30); k++) {
    keep(w);
    const g = deerNow(w, 0), aside = g.does === DEER_DOES.charges ? 3.4 : 0;
    if (g.does === DEER_DOES.paws) { d = Math.hypot(m.x - g.x, m.y - g.y); ux = (m.x - g.x) / d; uy = (m.y - g.y) / d; x = m.x - ux * 2.6; y = m.y - uy * 2.6; }
    put(w, s, x - uy * aside, y + ux * aside);
    step(w, idle());
    if (deerNow(w, 0).does === DEER_DOES.lies) return true;
  }
  return false;
}
/** Hurts it for as much as one round takes. */
const hurt = (w: World): void => { const i = stagBody(w); w.bodies.hp[i] = 1; step(w, idle()); };

describe('the stag at the old stones', () => {
  it('waits until somebody comes in between the stones', () => {
    const w = world();
    run(w, 120);
    expect(stagPhase(w)).toBe(STAG_PHASE.quiet);
    put(w, 0, 0, 5); run(w, 2);
    expect(stagPhase(w)).toBe(STAG_PHASE.fight);
  });

  it('is smoke until it hits a stone, and has a body only while it lies there', () => {
    const w = world(1, 'start');
    put(w, 0, 0, 4); step(w, idle());
    run(w, T(3), keep);
    expect(stagBody(w)).toBe(-1);
    expect(bait(w, 5)).toBe(true);
    const i = stagBody(w);
    expect(i).toBeGreaterThan(0);
    expect(w.bodies.hp[i] / w.bodies.maxHp[i]).toBeCloseTo(1);
    put(w, 0, 0, 0);
    run(w, T(STAG.lies) + 5, keep);
    expect(stagBody(w)).toBe(-1);
  });

  it('loses at most a third of its health a round, and keeps what it lost', () => {
    const w = world(1, 'start');
    put(w, 0, 0, 4); step(w, idle());
    expect(bait(w, 5)).toBe(true);
    const i = stagBody(w);
    w.bodies.hp[i] -= w.bodies.maxHp[i] * 0.2;
    put(w, 0, 0, 0); run(w, T(STAG.lies) + 5, keep);
    expect(stagShare(w)).toBeCloseTo(0.8);
    expect(stagRound(w)).toBe(0);
    expect(bait(w, 6)).toBe(true);
    hurt(w);
    expect(stagShare(w)).toBeCloseTo(2 / 3);
    expect(stagRound(w)).toBe(1);
  });

  it('is stopped by a stone only where you stand before one: in the middle its run ends short of them', () => {
    const w = world(1, 'start');
    let lay = 0;
    for (let k = 0; k < T(45); k++) { keep(w); put(w, 0, 0, 0); step(w, idle()); if (deerNow(w, 0).does === DEER_DOES.lies) lay++; }
    expect(lay).toBe(0);
  });

  it('goes for whoever has the antlers', () => {
    const w = world(3, 'start');
    put(w, 0, 0, 3); put(w, 1, 4, 0); put(w, 2, -4, 0); step(w, idle());
    w.carry!.state[thingOf(w, THING.antlers)!.k * 4 + 1] = 3;
    const seats = new Set<number>();
    for (let k = 0; k < T(40); k++) { keep(w); put(w, 0, 0, 3); put(w, 1, 4, 0); put(w, 2, -4, 0); step(w, idle().map(() => ({ ...NO_INPUT, aimX: 1 }))); if (deerNow(w, 0).does === DEER_DOES.charges) seats.add(deerNow(w, 0).seat); }
    expect([...seats]).toEqual([2]);
    expect(carriedBy(w, 2)?.kind).toBe(THING.antlers);
  });

  it('puts out the lamps it runs by once there are wolves, and no wolf stands in the light of one that burns', () => {
    const w = world(1, 'wolves');
    let out = 0, wolves = 0;
    const bad: string[] = [];
    const inLight = new Map<number, number>();
    for (let k = 0; k < T(60); k++) {
      keep(w); put(w, 0, 0, 0); step(w, idle());
      out = Math.max(out, glowsNow(w).filter((g) => !g.lit).length);
      for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.wolf) {
        wolves++;
        const n = inGlow(w, w.bodies.x[i], w.bodies.y[i]) ? (inLight.get(i) ?? 0) + 1 : 0;
        inLight.set(i, n);
        if (n === T(3)) bad.push(`wolf ${i} at tick ${k}, ${w.bodies.x[i].toFixed(1)}, ${w.bodies.y[i].toFixed(1)}`);
      }
    }
    expect(out).toBeGreaterThan(1);
    expect(wolves).toBeGreaterThan(0);
    expect(bad).toEqual([]);
  });

  it('breaks the stones it hits in the last round, all but two, and no stone stops it twice running', () => {
    const w = world(1, 'broken');
    put(w, 0, 0, 0); step(w, idle());
    expect(bait(w, 5)).toBe(true);
    expect(stonesNow(w).filter((s) => s.broken).length).toBe(1);
    put(w, 0, 0, 0); run(w, T(STAG.lies + 2), (q) => { keep(q); put(q, 0, 0, 0); });
    expect(bait(w, 0)).toBe(true);
    expect(stonesNow(w)[0].broken).toBe(false);
    expect(stonesNow(w)[0].spent).toBe(true);
    run(w, T(STAG.lies + 2), (q) => { keep(q); put(q, 0, 0, 0); });
    expect(bait(w, 0)).toBe(false);
    expect(bait(w, 1)).toBe(true);
  });

  it('kneels when it is beaten, and is given its antlers back', () => {
    const w = world(1, 'broken');
    put(w, 0, 0, 0); step(w, idle());
    expect(bait(w, 5)).toBe(true);
    hurt(w);
    expect(stagPhase(w)).toBe(STAG_PHASE.kneels);
    run(w, T(30));
    expect(stagPhase(w)).toBe(STAG_PHASE.kneels);
    w.carry!.state[thingOf(w, THING.antlers)!.k * 4 + 1] = 1;
    const g = deerNow(w, 0);
    put(w, 0, g.x + 1.5, g.y);
    step(w, idle().map((q, s) => (s ? q : quantize({ ...NO_INPUT, buttons: BTN.use }))));
    expect(stagPhase(w)).toBe(STAG_PHASE.over);
    expect(thingOf(w, THING.antlers)!.fixed).toBe(true);
    run(w, T(16));
    expect(stagPhase(w)).toBe(STAG_PHASE.quiet);
    expect(thingOf(w, THING.antlers)!.fixed).toBe(false);
  });

  it('starts its round over when everybody has gone, and keeps the rounds they won', () => {
    const w = world(1, 'wolves');
    put(w, 0, 0, 0); step(w, idle());
    expect(bait(w, 5)).toBe(true);
    w.bodies.hp[stagBody(w)] -= 50;
    put(w, 0, 0, 30); run(w, T(STAG.gone) + 60);
    expect(stagRound(w)).toBe(1);
    expect(stagShare(w)).toBeCloseTo(2 / 3);
    expect(stagBody(w)).toBe(-1);
  });

  it('plays the same from a snapshot', () => {
    const w = world(2, 'wolves');
    put(w, 0, 0, 0); put(w, 1, 5, 5);
    run(w, T(20), keep);
    const snap = snapshot(w); run(w, 400); const h = hashWorld(w);
    restore(w, snap); run(w, 400);
    expect(hashWorld(w)).toBe(h);
  });
});

describe('what the stag\'s fight must not do', () => {
  it('nothing in the middle can be hit: whoever the herd\'s blows come from is part of no fight', () => {
    const w = world(1, 'start');
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.arch[i] === ARCH.herd && w.bodies.kind[i] !== KIND.none) expect(alive(w, i)).toBe(false);
    run(w, 60, keep);
    let there = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.arch[i] === ARCH.herd && w.bodies.kind[i] !== KIND.none) { there++; expect(alive(w, i)).toBe(false); expect(w.bodies.kind[i]).not.toBe(KIND.enemy); }
    expect(there).toBe(1);
  });

  it('a stag beaten as everybody falls stays beaten, and they get up', () => {
    const w = world(2, 'broken');
    const a = thingOf(w, THING.antlers)!, use = idle();
    put(w, 0, a.x, a.y); use[0] = { ...NO_INPUT, buttons: BTN.use }; step(w, use);
    for (let k = 0; k < 4 && stagBody(w) < 0; k++) bait(w, 5);
    hurt(w);
    expect(stagPhase(w)).toBe(STAG_PHASE.kneels);
    for (const s of [0, 1]) { w.bodies.hp[s] = 0; w.bodies.downed[s] = 1; }
    run(w, T(STAG.again) + 30);
    expect(stagPhase(w)).toBe(STAG_PHASE.kneels);
    expect(w.bodies.downed[0] + w.bodies.downed[1]).toBe(0);
  });

  it('nobody stands in the stag as it kneels, and they can still give it its antlers', () => {
    const w = world(1, 'broken'), a = thingOf(w, THING.antlers)!, use = idle();
    put(w, 0, a.x, a.y); use[0] = { ...NO_INPUT, buttons: BTN.use }; step(w, use);
    for (let k = 0; k < 4 && stagBody(w) < 0; k++) bait(w, 5);
    hurt(w);
    const g = deerNow(w, 0);
    put(w, 0, g.x + 0.5, g.y); run(w, 60);
    const n = deerNow(w, 0), f = n.face * Math.PI * 2, nose = [n.x + Math.cos(f) * STAG.nose, n.y + Math.sin(f) * STAG.nose];
    expect(Math.hypot(w.bodies.x[0] - nose[0], w.bodies.y[0] - nose[1])).toBeGreaterThan(1);
    expect(Math.hypot(w.bodies.x[0] - n.x, w.bodies.y[0] - n.y)).toBeGreaterThan(1);
    w.carry!.state[a.k * 4 + 1] = 1; // (nothing came from the seat all that while, so they were let go of)
    step(w, use);
    expect(stagPhase(w)).toBe(STAG_PHASE.over);
  });

  it('a friend can take the antlers from whoever stopped playing', () => {
    const w = world(2);
    const a = thingOf(w, THING.antlers)!;
    put(w, 1, a.x, a.y); step(w, idle());
    const use = idle(); use[1] = { ...NO_INPUT, buttons: BTN.use }; step(w, use);
    expect(carriedBy(w, 1)?.kind).toBe(THING.antlers);
    run(w, T(CARRY.away) + 2);
    put(w, 0, w.bodies.x[1] + 1.2, w.bodies.y[1]); step(w, idle());
    const mine = idle(); mine[0] = { ...NO_INPUT, buttons: BTN.use }; step(w, mine);
    expect(carriedBy(w, 0)?.kind).toBe(THING.antlers);
  });

  it('is thrown back off the stone it hit, and the herd keeps off it', () => {
    const w = world(1, 'start');
    put(w, 0, 0, 4); step(w, idle());
    expect(bait(w, 5)).toBe(true);
    const m = stonesNow(w)[5], near = (): number => Math.hypot(deerNow(w, 0).x - m.x, deerNow(w, 0).y - m.y), was = near();
    put(w, 0, 0, 0); run(w, T(2), keep);
    const g = deerNow(w, 0);
    expect(near() - was).toBeCloseTo(STAG.bounce, 1);
    expect(Math.hypot(w.bodies.x[stagBody(w)] - g.x, w.bodies.y[stagBody(w)] - g.y)).toBeLessThan(0.5);
    for (let k = 1; k < STAG.herd; k++) { const d = deerNow(w, k); if (d.does === DEER_DOES.runs) expect(Math.hypot(d.x - g.x, d.y - g.y)).toBeGreaterThan(4.5); }
  });
});
