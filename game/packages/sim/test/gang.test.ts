import { beforeAll, describe, expect, it } from 'vitest';
import { ARCH, EV, GANG, GANGS, KIND, MAX_BODIES, MAX_SEATS, NO_INPUT, PLAN, T, createWorld, doorOf, flees, gangLine, gangNow, hashWorld, loadRoom, planOf, restore, snapshot, step, type World } from '../src/index';
import { NOW, SAID } from '../src/plans';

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
    const w = fight('the-captains-whistle'); let failed = 0, lost = 0;
    for (let k = 1; k < T(40); k++) {
      if (k % T(6) === 0) for (const i of all(w, ARCH.roper)) w.bodies.down[i] = T(0.7);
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

  it('has one door for the woman who carries it, and no other when that is broken', () => {
    const w = fight('behind-the-coach-door');
    step(w, still);
    const [she] = all(w, ARCH.doorwoman), k = doorOf(w, she);
    expect(k).toBeGreaterThanOrEqual(0);
    w.walls.type[k] = 0;
    until(w, 6, () => false);
    expect(doorOf(w, she)).toBe(-1);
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
