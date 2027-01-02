import { beforeAll, describe, expect, it } from 'vitest';
import { AI, ARCH, EV, GANG, GANGS, KIND, MAX_BODIES, MAX_SEATS, NO_INPUT, PLAN, T, challengeNow, createWorld, doorOf, findTunable, flees, gangLine, gangNow, hashWorld, loadRoom, planOf, resetTuning, restore, snapshot, step, type World } from '../src/index';
import { damageWall } from '../src/walls';
import { LAND } from '../src/gang';
import { NOW, SAID } from '../src/plans';
import { cornered, coverFrom, hidden, ropeSite } from '../src/gang-ground';
import { createTerrain } from '../src/terrain';

// The highwaymen (src/gang.ts) and how a band keeps to one plan (src/plans.ts).

const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
/** A world of one of their fights, with a wizard who can stand there all day. */
const fight = (id: string): World => { const w = createWorld(7, 1, { room: 'challenge', checkpoint: id }); w.bodies.hp[0] = w.bodies.maxHp[0] = 9000; return w; };
const all = (w: World, arch?: number): number[] => { const out: number[] = []; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 && (arch === undefined || w.bodies.arch[i] === arch)) out.push(i); return out; };
const now = (w: World, k: keyof typeof NOW): number => w.gang!.now[NOW[k]];
/** Step until `is` holds, `secs` at most; false when it never did. */
const until = (w: World, secs: number, is: () => boolean, each?: () => void): boolean => { for (let k = 0; k < T(secs); k++) { if (is()) return true; each?.(); step(w, still); } return is(); };
/** ... until a plan is called, and isn't out yet. */
const called = (w: World, plan?: number): boolean => until(w, 30, () => now(w, 'plan') > 0 && !now(w, 'told') && (plan === undefined || now(w, 'plan') === plan));

beforeAll(async () => { await loadRoom('challenge'); });

describe('the gang\'s plans', () => {
  it('are called by one who stands still and is heard to shout, before anybody acts on them', () => {
    const w = fight('the-captains-whistle');
    expect(called(w)).toBe(true);
    const by = now(w, 'caller');
    expect(w.bodies.arch[by]).toBe(ARCH.captain);
    expect([GANGS.calls, GANGS.whistles]).toContain(gangNow(w, by)?.does);
    expect(gangLine(w)?.body).toBe(by);
    expect(all(w).filter((i) => planOf(w, i) > 0)).toEqual([]);
  });

  it('reach those further off later, and nobody at once', () => {
    const w = fight('the-captains-whistle'), when = new Map<number, number>();
    expect(called(w)).toBe(true);
    const by = now(w, 'caller'), plan = now(w, 'plan'), far = (i: number): number => Math.hypot(w.bodies.x[i] - w.bodies.x[by], w.bodies.y[i] - w.bodies.y[by]);
    expect(until(w, 2, () => now(w, 'told') > 0)).toBe(true);
    const was = new Map(all(w).filter((i) => i !== by).map((i) => [i, far(i)]));
    for (let k = 1; k < T(1.2) && now(w, 'plan') === plan; k++) { step(w, still); for (const i of was.keys()) if (planOf(w, i) && !when.has(i)) when.set(i, k); }
    expect(when.size).toBeGreaterThan(4);
    const ticks = [...when.values()];
    expect(Math.min(...ticks)).toBeGreaterThanOrEqual(T(0.14));
    expect(new Set(ticks).size).toBeGreaterThan(3);
    const early = [...when].filter(([i, k]) => k < T(0.14 + was.get(i)! * 0.025) - 1);
    expect(early).toEqual([]);
  });

  it('come to nothing when the one who calls is floored first', () => {
    const w = fight('the-captains-whistle');
    expect(called(w)).toBe(true);
    const by = now(w, 'caller'), plan = now(w, 'plan');
    w.bodies.down[by] = T(1);
    step(w, still); step(w, still);
    expect(now(w, 'plan')).toBe(0);
    expect(all(w).filter((i) => planOf(w, i) > 0)).toEqual([]);
    expect(w.gang!.again[plan]).toBeGreaterThan(0);
    expect(gangLine(w)).toBeUndefined();
    let soonest = Infinity;
    for (let k = 0; k < T(5) && soonest === Infinity; k++) { step(w, still); if (now(w, 'plan')) soonest = k; }
    expect(soonest).toBeGreaterThan(T(GANG.plans.gap.led[1]) - 20);
  });

  it('can fail, which is said aloud and leaves them at a loss', () => {
    const w = fight('behind-the-coach-door'); let failed = 0, lost = 0;
    for (let k = 1; k < T(40); k++) {
      if (now(w, 'plan') === PLAN.rope && now(w, 'told') && now(w, 't') === T(2)) w.bodies.hp[all(w, ARCH.roper)[0]] = 0; // (and the rope has nobody at its other end)
      step(w, still);
      if (now(w, 'said') !== SAID.fails || now(w, 'saidT')) continue;
      failed++;
      expect(now(w, 'plan')).toBe(0);
      expect(gangLine(w)).toBeDefined();
      if (all(w).some((i) => gangNow(w, i)?.does === GANGS.looks)) lost++; // (not who is in the middle of a blow)
    }
    expect(failed).toBeGreaterThan(0);
    expect(lost).toBeGreaterThanOrEqual(failed / 2);
  });

  it('without a captain are never the whistle, and the shared shot only comes of the door', () => {
    const seen = new Set<number>(), before = new Set<number>();
    for (const id of ['rope-across-the-road', 'behind-the-coach-door']) { const w = fight(id); until(w, 40, () => false, () => { if (w.gang!.now[NOW.plan] && !w.gang!.now[NOW.told]) { seen.add(w.gang!.now[NOW.plan]); if (w.gang!.now[NOW.plan] === PLAN.aim) before.add(w.gang!.now[NOW.last]); } }); }
    expect(seen).toContain(PLAN.rope); expect(seen).toContain(PLAN.door);
    expect(seen).not.toContain(PLAN.whistle); expect([...before]).toEqual([PLAN.door]);
  });
});

describe('the gang', () => {
  it('runs when the captain falls, and is gone without being beaten', () => {
    const w = fight('the-captains-whistle');
    until(w, 2, () => false);
    for (const i of all(w, ARCH.captain)) w.bodies.hp[i] = 0;
    until(w, 0.5, () => false);
    const left = all(w);
    expect(left.length).toBeGreaterThan(4);
    expect(left.filter((i) => !flees(w, i))).toEqual([]);
    until(w, 17, () => false);
    expect(challengeNow(w)?.over).toBe('won'); // (the group that was still to come stayed away)
    expect(left.filter((i) => w.bodies.kind[i] === KIND.enemy && flees(w, i))).toEqual([]);
  });

  it('pulls a rope that drops when either of the two is hurt, and catches who walks into it', () => {
    const w = fight('rope-across-the-road'), taut = (): number[] => all(w, ARCH.roper).filter((i) => gangNow(w, i)?.does === GANGS.taut), notes: number[] = [];
    const hears = (): void => { for (const e of w.events) if (e.ev !== undefined) notes.push(e.ev); w.events.length = 0; };
    expect(until(w, 30, () => notes.includes(EV.ropeTrips), hears)).toBe(true); // (he stands still, so they walk it through him)
    expect(until(w, 30, () => taut().length === 2, hears)).toBe(true);
    const [a] = taut();
    w.bodies.hp[a] -= 1; w.bodies.lastHit[a] = w.clock[0];
    step(w, still);
    expect(taut()).toEqual([]);
  });

  it('runs the rope at you slower by as much as everybody else (BODY.pace)', () => {
    const run = (pace: number): number => {
      const w = fight('rope-across-the-road'), b = w.bodies; let most = 0;
      findTunable('body.pace')!.set(pace);
      until(w, 40, () => false, () => { for (const i of all(w, ARCH.roper)) if (gangNow(w, i)?.does === GANGS.taut) most = Math.max(most, Math.hypot(b.vx[i], b.vy[i])); });
      return most;
    };
    // (with what it goes to the side; and no jump as it begins)
    const most = Math.hypot(GANG.rope.sweeps, GANG.rope.slides);
    try { const [all1, half] = [run(1), run(0.5)]; expect([all1 > GANG.rope.sweeps - 0.01, all1 < most + 0.01, half > GANG.rope.sweeps / 2 - 0.01, half < most / 2 + 0.01], `${all1} ${half}`).toEqual([true, true, true, true]); } finally { resetTuning(); }
  });

  it('floors a runner on its rope and holds a walker, and lets a Blink past', () => {
    const over = (pace: number): [down: number, root: number, caught: boolean] => { // (the rope is put before him, and he is moved over it)
      const w = fight('rope-across-the-road'), b = w.bodies, g = w.gang!, [i, j] = all(w, ARCH.roper);
      until(w, 1, () => false); // (they have found each other)
      for (const q of all(w, ARCH.crossbow)) b.hp[q] = 0;
      b.x[i] = b.x[0] - 2; b.x[j] = b.x[0] + 2; b.y[i] = b.y[j] = b.y[0] + 0.05;
      for (const q of [i, j, 0]) { g.lx[q] = b.x[q]; g.ly[q] = b.y[q]; }
      g.now[NOW.plan] = PLAN.rope; g.now[NOW.told] = 1; g.now[NOW.t] = 0; g.heard[i] = g.heard[j] = 0; g.does[i] = g.does[j] = GANGS.taut; g.t[i] = g.t[j] = 0;
      b.y[0] += pace / 60; // (as far as he comes in a tick)
      step(w, still);
      return [b.down[0], b.root[0], w.events.some((e) => e.ev === EV.ropeTrips)];
    };
    const [runDown, , ran] = over(11), [walkDown, walkRoot, walked] = over(5.5), [, , blinked] = over(240);
    expect([ran, walked, blinked]).toEqual([true, true, false]);
    expect(runDown).toBeGreaterThan(T(0.4));
    expect(walkDown).toBe(0); expect(walkRoot).toBeGreaterThan(T(0.1));
  });

  it('has one door for the woman who carries it, which blows break, and she has no other', () => {
    const w = fight('behind-the-coach-door');
    step(w, still);
    const [she] = all(w, ARCH.doorwoman), k = doorOf(w, she);
    expect(k).toBeGreaterThanOrEqual(0);
    damageWall(w, k, GANG.door.hp / 2);
    expect(doorOf(w, she)).toBe(k);
    w.events.length = 0;
    damageWall(w, k, GANG.door.hp);
    expect(doorOf(w, she)).toBe(-1);
    expect(w.events.some((e) => e.ev === EV.coachDoor && e.amount === 2)).toBe(true);
    until(w, 6, () => false);
    expect(doorOf(w, she)).toBe(-1);
  });

  it('never moves a door that stands by itself', () => {
    const w = fight('behind-the-coach-door'), moved: string[] = []; let was: number[] = [], stood = 0;
    until(w, 50, () => false, () => {
      const at: number[] = [];
      for (const i of all(w, ARCH.doorwoman)) { const k = doorOf(w, i); if (k >= 0 && gangNow(w, i)?.does === GANGS.down) at.push(i, w.walls.x1[k], w.walls.y1[k]); }
      for (let q = 0; q < at.length; q += 3) { stood++; const o = was.indexOf(at[q]); if (o >= 0 && o % 3 === 0 && (was[o + 1] !== at[q + 1] || was[o + 2] !== at[q + 2])) moved.push(`${w.clock[0]}`); }
      // (one that stood goes up by being lifted, or falls: never straight into her hands)
      for (let q = 0; q < was.length; q += 3) { const i = was[q], d = gangNow(w, i)?.does; if (doorOf(w, i) >= 0 && d !== GANGS.down && d !== GANGS.lifts) moved.push(`${w.clock[0]} at ${d}`); }
      was = at;
    });
    expect(stood).toBeGreaterThan(100);
    expect(moved).toEqual([]);
  });

  it('lets its crossbows go together, after the word', () => {
    const w = fight('behind-the-coach-door'), early: number[] = []; let shared = 0;
    until(w, 45, () => false, () => {
      if (now(w, 'plan') !== PLAN.aim || now(w, 'mark')) return;
      shared++;
      for (const i of all(w, ARCH.crossbow)) if (w.bodies.ai[i] === AI.windup && w.bodies.aiT[i] <= 1 && (!now(w, 'told') || planOf(w, i) === PLAN.aim)) early.push(w.clock[0]);
    });
    expect(shared).toBeGreaterThan(0);
    expect(early).toEqual([]);
  });

  it('goes on the same from a copy taken in the middle of it', () => {
    const wrong: string[] = [];
    for (const id of ['the-captains-whistle', 'rope-across-the-road']) {
      const w = fight(id);
      until(w, 9, () => false);
      const snap = snapshot(w), other = fight('held-up-in-the-street');
      const on = (v: World): string => { let h = ''; for (let k = 0; k < 360; k++) { step(v, still); if (k % 60 === 59) h += `${hashWorld(v)} `; } return h; };
      const first = on(w);
      until(other, 4, () => false); // (another world in between leaves nothing behind)
      restore(w, snap);
      if (on(w) !== first) wrong.push(id);
    }
    expect(wrong).toEqual([]);
  });
});

describe('the ground under their plans', () => {
  /** An empty field with these rocks, the wizard in its middle. */
  const ground = (...rock: [number, number, number, number][]): World => {
    const w = fight('behind-the-coach-door'), b = w.bodies;
    w.terrain = createTerrain({ ...w.def, rock: rock.map(([x1, y1, x2, y2]) => [x1 + b.x[0], y1 + b.y[0], x2 + b.x[0], y2 + b.y[0]]) });
    return w;
  };
  const at = (w: World, x: number, y: number): [number, number] => [w.bodies.x[0] + x, w.bodies.y[0] + y];

  it('a rope closes the gap between two rocks rather than lie in the open', () => {
    const w = ground([6, -12, 6, -2.5], [6, 2.5, 6, 12]), q = ropeSite(w, 0, ...at(w, 5, -2), ...at(w, 5, 2), 6, ...at(w, 0, 6))!;
    expect(q.gap).toBe(true);
    expect(Math.abs(q.x - w.bodies.x[0] - 6)).toBeLessThan(1);
    expect(Math.hypot(q.ax - q.bx, q.ay - q.by)).toBeGreaterThan(3);
  });

  it('knows a corner and its way out, and what hides them', () => {
    const open = ground(), w = ground([-4, -4, 4, -4], [-4, -4, -4, 4], [4, -4, 4, 4]);
    expect(cornered(open, 0).shut).toBe(0);
    const c = cornered(w, 0);
    expect(c.shut).toBeGreaterThan(GANG.pin.shut);
    expect(c.uy).toBeGreaterThan(0.9);
    const h = ground([-2, 6, 2, 6]), i = all(h, ARCH.crossbow)[0];
    [h.bodies.x[i], h.bodies.y[i]] = at(h, 3.5, 6.5);
    expect(hidden(h, ...at(h, 3.5, 6.5))).toBe(false);
    const spot = coverFrom(h, i, 0)!;
    expect(hidden(h, ...spot)).toBe(true);
  });

  it('a wizard with rock on three sides is shut in, and they turn to something else once he is out', () => {
    const w = fight('the-captains-whistle'), b = w.bodies;
    w.terrain = createTerrain({ ...w.def, rock: [[-4, 3, 4, 3], [-4, -3, -4, 3], [4, -3, 4, 3]].map(([x1, y1, x2, y2]) => [x1 + b.x[0], y1 + b.y[0], x2 + b.x[0], y2 + b.y[0]]) });
    expect(until(w, 40, () => now(w, 'plan') === PLAN.pin && now(w, 'told') > 0 && now(w, 't') > 20)).toBe(true);
    w.terrain = createTerrain({ ...w.def, rock: [] });
    expect(until(w, 1.5, () => now(w, 'plan') !== PLAN.pin)).toBe(true);
  });

  it('the captain is not away while a friend of the wizard stands by him, and goes on running when the one he ran from falls', () => {
    const w = createWorld(7, 2, { room: 'challenge', checkpoint: 'the-captains-whistle' }), b = w.bodies, c = all(w, ARCH.captain)[0];
    b.hp[0] = b.maxHp[0] = b.hp[1] = b.maxHp[1] = 9000;
    until(w, 2, () => false);
    b.hp[c] = b.maxHp[c] * 0.3;
    expect(until(w, 3, () => now(w, 'plan') === PLAN.escape)).toBe(true);
    const seat = now(w, 'seat'), other = 1 - seat, beside = (): void => { b.x[other] = b.x[c] + 2; b.y[other] = b.y[c]; };
    until(w, 6, () => false, beside);
    expect(flees(w, c)).toBe(false);
    b.hp[c] = b.maxHp[c] * 0.3;
    b.downed[seat] = 1;
    step(w, still);
    expect([now(w, 'plan'), now(w, 'seat')]).toEqual([PLAN.escape, other]);
  });

  it('crossbows who were reloading come out of cover again, and a fencer ends his step first', () => {
    const w = fight('the-captains-whistle'), b = w.bodies, g = w.gang!;
    until(w, 3, () => false);
    g.harm[0] = 1; w.gang!.again.fill(0); g.now[NOW.plan] = 0; g.now[NOW.told] = 0;
    expect(until(w, 1, () => now(w, 'plan') === PLAN.cover)).toBe(true);
    const bows = all(w, ARCH.crossbow), f = all(w, ARCH.fencer)[0];
    for (const i of bows) { b.ai[i] = AI.cooldown; b.aiT[i] = T(1.5); }
    b.ai[f] = AI.approach; g.does[f] = GANGS.steps; g.t[f] = 0;
    const out = new Set<number>();
    until(w, 2.7, () => now(w, 'plan') !== PLAN.cover, () => { for (const i of bows) if (b.ai[i] !== AI.cooldown) out.add(i); });
    expect(out.size).toBe(bows.length);
    expect(g.does[f]).not.toBe(GANGS.steps);
  });

  it('a captain who is badly hurt runs for it, and away he is away', () => {
    const w = fight('the-captains-whistle'), c = all(w, ARCH.captain)[0], b = w.bodies;
    until(w, 2, () => false);
    b.hp[c] = b.maxHp[c] * 0.3;
    expect(until(w, 3, () => now(w, 'plan') === PLAN.escape)).toBe(true);
    const far = (): number => Math.hypot(b.x[c] - b.x[0], b.y[c] - b.y[0]), was = far();
    expect(until(w, 12, () => flees(w, c) || b.kind[c] === KIND.none)).toBe(true);
    expect(far()).toBeGreaterThan(was);
    expect(until(w, 25, () => challengeNow(w)?.over === 'won')).toBe(true); // (and nobody comes after that)
  });

  it('they draw off once, when half of them are down', () => {
    const w = fight('the-captains-whistle'), b = w.bodies; let times = 0, was = 0, off = Infinity;
    until(w, 20, () => false);
    for (const i of all(w).filter((q) => b.arch[q] !== ARCH.captain).slice(0, 7)) b.hp[i] = 0;
    for (let k = 0; k < T(40); k++) {
      step(w, still);
      const p = now(w, 'plan'), L = w.gang!.land, they = all(w).filter((i) => planOf(w, i) === PLAN.back && b.arch[i] !== ARCH.roper);
      if (p === PLAN.back && was !== p) times++;
      if (they.length > 1) off = Math.min(off, Math.max(...they.map((i) => Math.hypot(b.x[i] - L[LAND.rx], b.y[i] - L[LAND.ry]))));
      was = p;
    }
    expect(times).toBe(1);
    expect(off).toBeLessThan(5); // (all of them about the one place)
  });
});
