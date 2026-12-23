import { expect, test } from 'vitest';
import { ARCH, HIT_KIND, createWorld, devSpawnEnemy, NO_INPUT, step } from '@wizard-sim/sim';
import { FALLS, fallAt, planFalls, type Death } from '../src/art/death-falls';
import { BodyTrack, type Fallen } from '../src/view3d/bodies-track';

const CLIPS = Object.keys(FALLS);
/** `n` goblins in a ring round (0, 0), all facing the middle, killed by one burst there. */
const ring = (n: number, tick = 100): Death[] => Array.from({ length: n }, (_, k) => {
  const a = (k / n) * Math.PI * 2, x = Math.cos(a) * 2, y = Math.sin(a) * 2;
  return { who: 4 + k, tick, x, y, face: a + Math.PI, from: 2, clips: CLIPS, light: 1, blow: { x: x / 2, y: y / 2, kind: HIT_KIND.burst, over: 0 } };
});

test('a crowd killed by one burst falls in different ways, at different times, outward', () => {
  const bad: string[] = [];
  for (let tick = 0; tick < 200; tick++) {
    const dead = ring(12, tick), plans = planFalls(dead);
    if (new Set(plans.map((p) => p.clip)).size < 4) bad.push(`tick ${tick}: only ${new Set(plans.map((p) => p.clip)).size} falls`);
    plans.forEach((p, k) => {
      if (p.clip === plans[(k + 1) % 12].clip && k < 11) bad.push(`tick ${tick}: ${k} falls as its neighbour`);
      if (p.dx * dead[k].blow!.x + p.dy * dead[k].blow!.y < 0.3) bad.push(`tick ${tick}: ${k} isn't thrown outward`);
      if (p.delay > 0.161) bad.push(`tick ${tick}: ${k} stands dead for ${p.delay}`);
    });
    if (new Set(plans.map((p) => p.delay.toFixed(2))).size < 3) bad.push(`tick ${tick}: they start together`);
  }
  expect(bad).toEqual([]);
});

test('the same deaths always fall the same way', () => {
  expect(planFalls(ring(12))).toEqual(planFalls(ring(12)));
});

test('a lone kill falls at once, and a body no blow threw drops where it stood', () => {
  const [d] = ring(1);
  expect(planFalls([d])[0].delay).toBe(0);
  const [p] = planFalls([{ ...d, blow: null }]);
  expect([p.dx, p.dy]).toEqual([0, 0]);
  expect(['fallface', 'fallside']).toContain(p.clip);
});

test('a model with only the knock-down plays it, whatever killed it', () => {
  for (const d of ring(6)) for (const face of [d.face, d.face + Math.PI]) for (const blow of [d.blow, null]) expect(planFalls([{ ...d, face, blow, clips: ['walk', 'death'] }])[0].clip).toBe('death');
});

test('a fall runs from the blow to its last frame and holds it', () => {
  const [p] = planFalls(ring(12)), f = FALLS[p.clip];
  expect(fallAt(p, p.delay - 0.01)).toBeNull();
  expect(fallAt(p, p.delay)).toMatchObject({ t: f.from, gone: 0, up: 0 });
  expect(fallAt(p, 9)).toMatchObject({ t: f.end, gone: 1, up: 0 });
});

test('a burned body is not thrown, a struck one is', () => {
  const falls: Fallen[] = [];
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), track = new BodyTrack(), b = w.bodies;
  track.onFall = (f) => falls.push(f);
  const at = [b.x[0], b.y[0]], [a, c] = [2, 3].map((d) => devSpawnEnemy(w, ARCH.swarmer, at[0] + d, at[1]));
  const tick = () => { track.beforeStep(w); step(w, [NO_INPUT]); track.afterStep(w); };
  for (let k = 0; k < 30; k++) tick();
  for (const i of [a, c]) { b.hp[i] = 0; b.lastDX[i] = 0; b.lastDY[i] = -1; b.lastKind[i] = HIT_KIND.burst; }
  b.lastHit[a] = w.clock[0];
  b.hp[c] = 0.01; b.burn[c] = 60; b.burnPool[c] = 40;   // struck once, long ago; the burn finishes it
  tick();
  expect(falls.map((f) => f.who).sort()).toEqual([a, c].sort());
  const thrown = (i: number) => { const p = falls.find((f) => f.who === i)!.plan!; return Math.hypot(p.dx, p.dy); };
  expect(thrown(a)).toBeGreaterThan(0.2);
  expect(thrown(c)).toBe(0);
});
