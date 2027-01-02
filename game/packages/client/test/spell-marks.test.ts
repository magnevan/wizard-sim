import { PHASE, step, checkpointOf, createTerrain, createWorld, EL, loadRoom, PLACES, readMade, ZONE, type SimEvent, type World } from '@wizard-sim/sim';
import { MeshStandardMaterial, RepeatWrapping, ShaderLib } from 'three';
import { expect, test } from 'vitest';
import { demoInput, parseDemo } from '../src/demo';
import { marksTake } from '../src/world/marked-model';
import { cone, MarksFromSim } from '../src/view3d/spell-marks';
import { sceneX, sceneZ } from '../src/view3d/scene-map';
import { MARKS_U } from '../src/world/marks-glsl';
import { disc, KEPT, SpellMarks } from '../src/world/spell-marks';

const marks = (x = 0, z = 0): SpellMarks => { const m = new SpellMarks(() => 0); m.sync(x, z, 0); return m; };
/** Lay, and let it come all the way up. */
const whole = (m: SpellMarks): SpellMarks => { m.ease(Infinity); return m; };
const texels = (m: SpellMarks): number[] => { const o: number[] = []; for (let z = -6; z < 6; z += 0.25) for (let x = -6; x < 6; x += 0.25) for (const k of ['burnt', 'frost', 'bloom', 'torn'] as const) o.push(m.at(x, z, k)); return o; };

test('a mark is full in its middle, soft at its edge and nowhere past it, on no more squares than it covers', () => {
  const m = marks();
  m.lay('burnt', disc(0, 0, 3), 1); whole(m);
  expect(m.at(0, 0, 'burnt')).toBeGreaterThan(0.95);
  expect(m.at(2.6, 0, 'burnt')).toBeGreaterThan(0.1); expect(m.at(2.6, 0, 'burnt')).toBeLessThan(0.5);
  expect(m.at(3.3, 0, 'burnt')).toBe(0);
  expect(m.squares).toBeLessThan(75);
});

test('Life heals a burn, Fire thaws frost and burns flowers, Cold kills flowers', () => {
  const m = marks();
  m.lay('burnt', disc(0, 0, 3), 1); m.lay('bloom', disc(0, 0, 3), 1); whole(m);
  expect(m.at(0, 0, 'burnt')).toBe(0); expect(m.at(0, 0, 'bloom')).toBeGreaterThan(0.95);
  m.lay('frost', disc(0, 0, 3), 1); whole(m);
  expect(m.at(0, 0, 'bloom')).toBeLessThan(0.25);
  m.lay('burnt', disc(0, 0, 3), 1); whole(m);
  expect(m.at(0, 0, 'frost')).toBe(0);
});

test('a mark stays while you are near and is gone once you have walked far off', () => {
  const m = marks();
  m.lay('frost', disc(0, 0, 2), 1); whole(m);
  m.sync(20, 0, 60); expect(m.at(0, 0, 'frost')).toBeGreaterThan(0.95);
  m.sync(KEPT + 10, 0, 120); m.sync(0, 0, 180);
  expect(m.at(0, 0, 'frost')).toBe(0); expect(m.covers(0, 0)).toBe(false);
});

test('no mark is laid so far off that it would write over one in view', () => {
  const m = marks();
  m.lay('burnt', disc(0, 0, 2), 1); m.lay('bloom', disc(96, 0, 2), 1); whole(m);
  expect(m.at(0, 0, 'burnt')).toBeGreaterThan(0.95); expect(m.at(0, 0, 'bloom')).toBe(0);
});

test('water takes no mark', () => {
  const m = marks();
  m.lay('burnt', disc(0, 0, 3), 1, undefined, (x) => x > 0); whole(m);
  expect(m.at(-1, 0, 'burnt')).toBe(0); expect(m.at(1, 0, 'burnt')).toBeGreaterThan(0.9);
});

test('a blow heard twice is one blow, and it is over after a few seconds', () => {
  const m = marks(), hard = (): number => MARKS_U.mkBlow.value.filter((b) => b.w > 0).length;
  m.blow('a', 0, 0, 4, 1, 1); m.blow('a', 0, 0, 4, 1, 1); m.blow('b', 2, 0, 4, 1, 1);
  m.sync(0, 0, 1.5); expect(hard()).toBe(2);
  m.sync(0, 0, 9); expect(hard()).toBe(0);
});

test('grass takes seconds to char, and mends and thaws as slowly', () => {
  const m = marks(), run = (from: number, to: number): number[] => { const o: number[] = []; for (let t = from; t <= to + 1e-6; t += 1 / 60) { m.sync(0, 0, t); o.push(m.at(0, 0, 'burnt')); } return o; };
  m.sync(0, 0, 10); m.lay('burnt', disc(0, 0, 3), 1);
  const up = run(10, 14);
  expect(up[30]).toBeLessThan(0.3); expect(up[60]).toBeGreaterThan(0.25); expect(up[90]).toBeLessThan(0.65); expect(up[up.length - 1]).toBeGreaterThan(0.95);
  expect(Math.max(...up.map((v, i) => (i ? v - up[i - 1] : 0)))).toBeLessThan(0.06);
  m.lay('bloom', disc(0, 0, 3), 1);
  const down = run(14, 17);
  expect(down[30]).toBeGreaterThan(0.5); expect(down[down.length - 1]).toBe(0);
});

test('a spray held on a spot burns it more the longer it stays', () => {
  const after = (looks: number): number => { const m = marks(); for (let i = 0; i < looks; i++) m.lay('burnt', disc(0, 0, 3), 0.95, 0.5, undefined, 0.06); return whole(m).at(0, 0, 'burnt'); };
  expect(after(4)).toBeCloseTo(0.24, 1); expect(after(10)).toBeCloseTo(0.6, 1); expect(after(40)).toBeCloseTo(0.95, 1);
});

test('a square taken over by another place forgets what it was on its way to', () => {
  const m = marks();
  m.lay('burnt', disc(0, 0, 2), 1); m.sync(96, 0, 0.2); m.lay('frost', disc(96, 0, 2), 1); whole(m);
  expect(m.at(96, 0, 'burnt')).toBe(0); expect(m.at(96, 0, 'frost')).toBeGreaterThan(0.95);
});

test('a cone reaches ahead and to its sides, not behind', () => {
  const c = cone(0, 0, 0, 0.5, 6);
  expect(c.inside(4, 0)).toBeGreaterThan(0); expect(c.inside(4, 1.5)).toBeGreaterThan(0);
  expect(c.inside(4, 3)).toBeLessThan(0); expect(c.inside(-1, 0)).toBeLessThan(0); expect(c.inside(6.5, 0)).toBeLessThan(0);
});

const burst = (look: number, amount: number): SimEvent => ({ kind: 'burst', x: 0, y: 0, who: -1, look, amount } as SimEvent);
const heard = (w: World, m: MarksFromSim, e: SimEvent, times = 1): void => {
  const t0 = w.clock[0];
  for (let i = 0; i <= 30; i++) for (let k = 0; k < times; k++) { w.clock[0] = t0 + i; w.events.length = 0; if (!i) w.events.push(e); m.afterStep(w); }
  whole(m.marks);
};
const world = (): { w: World; m: MarksFromSim } => { const w = createWorld(7, 1, { room: 'sanctum', dummies: false }); w.terrain = createTerrain(w.def); w.terrain.water.fill(0); return { w, m: new MarksFromSim(marks(sceneX(0), sceneZ(0))) }; };

test('a burst of Fire burns the ground as far as it reaches, and spreads there', () => {
  const { w, m } = world();
  w.events.length = 0; w.events.push(burst(EL.fire, 4)); m.afterStep(w); whole(m.marks);
  expect(m.marks.at(sceneX(0), sceneZ(0), 'burnt')).toBeGreaterThan(0.4);
  expect(m.marks.at(sceneX(2.5), sceneZ(0), 'burnt')).toBe(0);
  heard(w, m, burst(EL.fire, 4));
  expect(m.marks.at(sceneX(2.5), sceneZ(0), 'burnt')).toBeGreaterThan(0.4);
  expect(m.marks.at(sceneX(4.2), sceneZ(0), 'burnt')).toBe(0);
});

test('Earth tears the turf only where it struck, and Water leaves nothing', () => {
  const { w, m } = world();
  heard(w, m, burst(EL.earth, 5));
  expect(m.marks.at(sceneX(0), sceneZ(0), 'torn')).toBeGreaterThan(0.9); expect(m.marks.at(sceneX(3), sceneZ(0), 'torn')).toBe(0);
  const dry = world(); heard(dry.w, dry.m, burst(EL.water, 5));
  expect(Math.max(...texels(dry.m.marks))).toBe(0);
});

test('steps played again (netcode) leave the same marks as steps played once', () => {
  const a = world(), b = world();
  heard(a.w, a.m, burst(EL.cold, 4)); heard(b.w, b.m, burst(EL.cold, 4), 3);
  expect(texels(b.m.marks)).toEqual(texels(a.m.marks));
});

test('a healing spring mends the burnt ground it stands on', () => {
  const { w, m } = world(), z = w.zones;
  heard(w, m, burst(EL.fire, 3));
  z.type[0] = ZONE.spring; z.x[0] = z.y[0] = 0; z.r[0] = 3; z.life[0] = 60;
  for (let i = 0; i < 40; i++) { w.clock[0]++; z.life[0]--; w.events.length = 0; m.afterStep(w); }
  whole(m.marks);
  expect(m.marks.at(sceneX(0), sceneZ(0), 'burnt')).toBeLessThan(0.06); expect(m.marks.at(sceneX(0), sceneZ(0), 'bloom')).toBeGreaterThan(0.9);
});

test('the plants find the ground under a mark as far out as the land goes, not only in its first corner', () => {
  marks(300, 300);
  const low = MARKS_U.mkLow.value, tex = MARKS_U.mkTex.value;
  expect([low.wrapS, low.wrapT]).toEqual([RepeatWrapping, RepeatWrapping]); expect([tex.wrapS, tex.wrapT]).toEqual([RepeatWrapping, RepeatWrapping]);
});

test('a bolt out of the sky burns where it lands, wherever that is', () => {
  for (let i = 0; i < 40; i++) {
    const { w, m } = world(), ty = -9 + i * 0.4637;
    heard(w, m, { kind: 'zap', x: 0, y: ty - 6, x2: 0, y2: ty, who: -1, look: EL.lightning } as SimEvent);
    expect(m.marks.at(sceneX(0), sceneZ(ty), 'burnt')).toBeGreaterThan(0.8);
  }
});

test('the same land begun again has no marks on it, and a short rewind keeps them', () => {
  const { w, m } = world();
  w.clock[0] = 1000; heard(w, m, burst(EL.fire, 3));
  w.clock[0] -= 12; w.events.length = 0; m.afterStep(w);
  expect(m.marks.at(sceneX(0), sceneZ(0), 'burnt')).toBeGreaterThan(0.75);
  w.clock[0] = 1; m.afterStep(w); m.marks.sync(sceneX(0), sceneZ(0), 0);
  expect(m.marks.at(sceneX(0), sceneZ(0), 'burnt')).toBe(0);
});

test('the floor of a made fight takes no mark, the land beyond its walls does', async () => {
  await loadRoom('challenge');
  const f = readMade({ id: 'a-test', name: 'A test', place: 'verge', start: [0, 8], sees: 2, rule: 'None.', rooms: [{ from: [-8, -12], to: [8, 10] }], groups: [{ who: [['goblin', 0, -9]] }], guess: { looks: 2, hard: 2, fun: 3, choice: 'None.', why: 'A test.' } });
  if (typeof f === 'string') throw new Error(f);
  const w = createWorld(7, 1, { room: 'challenge', checkpoint: checkpointOf(f) }), [px, py] = PLACES.verge; w.terrain = createTerrain(w.def); w.terrain.water.fill(0);
  const x = sceneX(px + 8), z = sceneZ(py), m = new MarksFromSim(marks(x, z));
  heard(w, m, { ...burst(EL.fire, 5), x: px + 8, y: py } as SimEvent);
  expect(m.marks.at(x - 2, z, 'burnt')).toBe(0); expect(m.marks.at(x + 2.5, z, 'burnt')).toBeGreaterThan(0.5);
});

/** A wizard in an empty room who holds a spray of Fire. */
const spraying = (): World => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), b = w.bodies, d = parseDemo(`fire,fire/force@${b.x[0] + 5},${b.y[0]}`);
  for (let i = 0; i < 200 && !(w.seats.phase[0] === PHASE.channel && w.seats.chanTicks[0] > 20); i++) step(w, [demoInput(w, i, 0, d!)]);
  expect(w.seats.phase[0]).toBe(PHASE.channel);
  return w;
};

test('a step that netcode plays again adds nothing to what a held spray has burnt', () => {
  const w = spraying(), px = sceneX(w.bodies.x[0]), pz = sceneZ(w.bodies.y[0]), once = new MarksFromSim(marks(px, pz)), again = new MarksFromSim(marks(px, pz));
  const start = w.clock[0], along = (m: SpellMarks): number[] => Array.from({ length: 40 }, (_, k) => m.at(px + k * 0.25, pz, 'burnt'));
  for (let i = 0; i < 60; i++) { w.clock[0] = start + i; w.events.length = 0; once.afterStep(w); again.afterStep(w); if (i % 10 === 9) for (let k = 6; k >= 0; k--) { w.clock[0] = start + i - k; again.afterStep(w); } }
  whole(once.marks); whole(again.marks);
  expect(Math.max(...along(once.marks))).toBeGreaterThan(0.3); expect(Math.max(...along(once.marks))).toBeLessThan(0.8);
  expect(along(again.marks)).toEqual(along(once.marks));
});

test('a model takes the marks in every stage three gives it', () => {
  const sh = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
  marksTake(new MeshStandardMaterial()).onBeforeCompile(sh as never, null as never);
  expect(sh.vertexShader).toContain('vMmM = marksAt('); expect(sh.fragmentShader).toContain('= marked('); expect(sh.fragmentShader).toContain('= markedLit(');
  expect(sh.uniforms).toHaveProperty('mkTex');
});
