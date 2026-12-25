import { expect, test } from 'vitest';
import { AI, ARCH, createWorld, devSpawnAlly, devSpawnEnemy, devStage, NO_INPUT, step, type World } from '@wizard-sim/sim';
import { deathFrom, livePose, riseTail } from '../src/art/live-pose';
import type { LivePose } from '../src/art/model-pose';
import { BodyTrack, modelOf } from '../src/view3d/bodies-track';

/** Runs a wizard for `ticks`, `at` changing the world after each step, and returns its pose after every tick. */
function run(ticks: number, at: (w: World, k: number) => void): LivePose[] {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), track = new BodyTrack(), out: LivePose[] = [];
  w.bodies.face[0] = 0;
  for (let k = 0; k < ticks; k++) {
    track.beforeStep(w);
    step(w, [NO_INPUT]);
    at(w, k);
    track.afterStep(w);
    const t = track.simTime(w);
    out.push(livePose('wizard', track.rigState(w, 0, t, t), 0));
  }
  return out;
}
const knock = (len: number, tick = 5, kx = 0) => (w: World, k: number) => { if (k === tick) { w.bodies.down[0] = len; w.bodies.kx[0] = kx; } };

test('a knockdown of any length falls, gets up and ends standing', () => {
  const bad: string[] = [];
  for (const len of [28, 36, 72, 90]) {
    const p = run(len + 60, knock(len)).slice(5), moves = p.map((x) => x.move);
    const up = moves.indexOf('rise'), end = moves.indexOf('walk');
    if (moves[0] !== 'death' || p[0].knock === undefined) bad.push(`${len}: does not start with a fall`);
    if (up < 0 || up >= len) bad.push(`${len}: gets up at tick ${up}, after it can act again`);
    if (end < len || end > len + riseTail(false) * 60 + 2) bad.push(`${len}: standing at tick ${end}`);
    if (moves.slice(end).some((m) => m !== 'walk')) bad.push(`${len}: falls again`);
    for (let k = up + 1; k < end; k++) if (p[k].t < p[k - 1].t - 1e-6) bad.push(`${len}: the get-up runs backwards at ${k}`);
  }
  expect(bad).toEqual([]);
});

test('a very short knockdown only drops the body to its knee', () => {
  const moves = run(50, knock(10)).slice(5).map((x) => x.move);
  expect(moves[0]).toBe('rise');
  expect(moves).not.toContain('death');
  expect(moves[moves.length - 1]).toBe('walk');
});

test('knocked down again while getting up, it falls again', () => {
  const moves = run(120, (w, k) => { knock(36)(w, k); knock(36, 35)(w, k); }).slice(5).map((x) => x.move);
  expect(moves[29]).toBe('rise');
  expect(moves[31]).toBe('death');
  expect(moves[moves.length - 1]).toBe('walk');
});

test('a knockdown the sim takes back (a rollback) stops at once', () => {
  const moves = run(40, (w, k) => { knock(72)(w, k); if (k === 12) w.bodies.down[0] = 0; }).map((x) => x.move);
  expect(moves[11]).toBe('death');
  expect(moves[12]).toBe('walk');
});

test('a brute knocked down just after its own blow still stands up in full', () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), track = new BodyTrack(), moves: string[] = [];
  w.bodies.x[0] = -9;
  const i = devSpawnEnemy(w, ARCH.brute, 4, 0);
  devStage(w, { hold: true, puppet: -1, goal: null, aim: 0 });
  let sawBlow = false;
  for (let k = 0; k < 90; k++) {
    track.beforeStep(w);
    step(w, [NO_INPUT]);
    w.bodies.ai[i] = k < 10 ? AI.cooldown : AI.approach;
    w.bodies.aiT[i] = k < 10 ? 60 - k : 0;
    if (k === 12) w.bodies.down[i] = 36;
    track.afterStep(w);
    const t = track.simTime(w), s = track.rigState(w, i, t, t);
    if (k === 49) sawBlow = s.hitT === s.hitT;
    moves.push(livePose('chieftain', s, i).move);
  }
  expect(sawBlow).toBe(true);
  expect(moves.slice(48, 60).every((m) => m === 'rise')).toBe(true);
});

test('it falls away from the blow, whichever way it faced', () => {
  // facing east and pushed east: its back goes east, so it is turned to face west
  const p = run(30, knock(36, 5, 6));
  expect(Math.cos(p[20].face)).toBeCloseTo(-1, 2);
});

test('out of health it drops its staff and lies; raised, it gets up', () => {
  const p = run(160, (w, k) => { w.bodies.downed[0] = k >= 5 && k < 90 ? 1 : 0; });
  expect(p[80]).toMatchObject({ move: 'death' });
  expect(p[80].knock).toBeUndefined();
  expect(p[95].move).toBe('rise');
  expect(p[150].move).toBe('walk');
});

test('every goblin with a model and the ally soldier fall and get up too', () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), track = new BodyTrack();
  w.bodies.x[0] = -11;
  const foes = [ARCH.swarmer, ARCH.swarmer, ARCH.swarmer, ARCH.caster, ARCH.shieldbearer, ARCH.grabber, ARCH.brute].map((a, k) => devSpawnEnemy(w, a, k * 1.8 - 6, 4));
  const ids = [...foes, devSpawnAlly(w, ARCH.soldier, 0, -5)];
  devStage(w, { hold: true, puppet: -1, goal: null, aim: 0 });
  const seen = new Map<string, Set<string>>();
  for (let k = 0; k < 40; k++) {
    track.beforeStep(w);
    step(w, [NO_INPUT]);
    if (k === 2) for (const i of ids) w.bodies.down[i] = 36;
    track.afterStep(w);
    const t = track.simTime(w);
    if (k > 2) for (const i of ids) { const s = track.rigState(w, i, t, t), slug = modelOf(s)!; seen.set(slug, (seen.get(slug) ?? new Set()).add(livePose(slug, s, i).move)); }
  }
  expect([...seen.keys()].sort()).toEqual(['archer', 'chieftain', 'guard', 'hooker', 'raider-goggles', 'raider-hooded', 'shieldbearer']);
  for (const [slug, moves] of seen) expect([...moves], slug).toEqual(['death', 'rise']);
});

test('killed in a knockdown, a goblin dies from the pose it is in', () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), track = new BodyTrack();
  w.bodies.x[0] = -11;
  const i = devSpawnEnemy(w, ARCH.caster, 4, 0), from: (ReturnType<typeof deathFrom> & { move: string; t: number } | null)[] = [];
  devStage(w, { hold: true, puppet: -1, goal: null, aim: 0 });
  for (let k = 0; k < 70; k++) {
    track.beforeStep(w);
    step(w, [NO_INPUT]);
    if (k === 5) w.bodies.down[i] = 36;
    track.afterStep(w);
    const t = track.simTime(w), s = track.rigState(w, i, t, t), d = deathFrom('archer', s, i);
    from.push(d && { ...d, move: livePose('archer', s, i).move, t: livePose('archer', s, i).t });
  }
  const lying = from.filter((f) => f?.move === 'death'), rising = from.filter((f) => f?.move === 'rise');
  expect(lying.length).toBeGreaterThan(10);
  expect(rising.length).toBeGreaterThan(20);
  for (const f of lying) expect(f).toMatchObject({ from: f!.t });
  for (const f of rising) expect(f).toMatchObject({ rise: f!.t });
  // the further up it was, the earlier in the fall it starts: nearly flat at first, a whole fall once it stands
  expect(rising[0]!.from).toBeGreaterThan(0.95);
  expect(rising[rising.length - 1]!.from).toBeLessThan(0.3);
  for (let k = 1; k < rising.length; k++) expect(rising[k]!.from).toBeLessThanOrEqual(rising[k - 1]!.from);
  expect(from[69]).toBeNull();
});

test('a hit flashes a body white when a wizard gives or takes it, and only glimmers between others', () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), i = devSpawnEnemy(w, ARCH.swarmer, 6, 0);
  /** The flash of `who`, struck by `src` (undefined: a goblin's blow, which names nobody). */
  const flash = (who: number, src?: number): number => {
    const track = new BodyTrack();
    track.beforeStep(w); step(w, [NO_INPUT]);
    w.events.push({ tick: w.clock[0], kind: 'hit', who, src, x: w.bodies.x[who], y: w.bodies.y[who], amount: 5 });
    track.afterStep(w);
    const t = track.simTime(w);
    return track.rigState(w, who, t, t).flash;
  };
  expect([flash(i, 0), flash(0), flash(0, i)]).toEqual([16, 16, 16]);
  expect([flash(i), flash(i, i)]).toEqual([4, 4]);
});
