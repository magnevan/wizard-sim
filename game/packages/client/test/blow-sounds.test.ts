import { afterEach, beforeEach, expect, it } from 'vitest';
import { ARCH, BTN, EL, FRONT, NO_INPUT, N_EL, createWorld, quantize, spawnEnemy, step, type PlayerInput } from '@wizard-sim/sim';
import { SoundDirector, type SoundSink } from '../src/audio/director';
import type { Plan } from '../src/audio/recipes';
import { seeded } from '../src/audio/variation';

const OFF = { ...FRONT };
beforeEach(() => void Object.assign(FRONT, { arms: 1, swing: 1, any: 2, infuse: 0.25, feel: 1, chain: 1 }));
afterEach(() => void Object.assign(FRONT, OFF));

/** What is heard of these presses of the force button (ticks held) with a straw man in reach, or nobody. */
function heard(weapon: number, holds: readonly number[], target = true, friend = false): string[] {
  const w = createWorld(3, friend ? 2 : 1, { room: 'practice' }), b = w.bodies, out: string[] = [];
  const sink = { mute() {}, ready: true, play: (p: Plan) => { out.push(p.name); }, loop() {}, place() {}, stop() {}, dip() {}, setEnv() {}, ambience() {} } as unknown as SoundSink, d = new SoundDirector(sink, seeded(5));
  const run = (n: number, input: Partial<PlayerInput> = {}) => { for (let t = 0; t < n; t++) { step(w, [quantize({ ...NO_INPUT, aimX: 200, ...input }), NO_INPUT, NO_INPUT, NO_INPUT]); d.afterStep(w, (s) => s === 0); d.frame(w, { cx: 0, cy: 0, halfW: 20, earX: b.x[0], earY: b.y[0] }, w.clock[0] / 60); } };
  run(2); w.seats.runes.fill(3, 0, N_EL); run(1, { press0: EL.sigil, press1: weapon }); run(2, { buttons: BTN.weapon }); run(45); out.length = 0;
  const i = target ? spawnEnemy(w, ARCH.straw, b.x[0] + 1.6, b.y[0]) : -1;
  if (target) b.hp[i] = b.maxHp[i] = 9000;
  for (const held of holds) {
    if (friend) { b.x[1] = b.x[0] + 1.6; b.y[1] = b.y[0]; }
    w.seats.runes.fill(3, 0, N_EL); if (target) { b.x[i] = b.x[0] + 1.6; b.y[i] = b.y[0]; }
    run(held, { buttons: BTN.force }); run(1);
    for (let t = 0; t < 200 && (w.seats.blowT[0] || w.seats.phase[0]); t++) run(1);
  }
  return out.filter((n) => /^(blow|move):/.test(n));
}

it('gives each of a chain\'s three blows its own sound, for the sword and for the maul', () => {
  expect(heard(EL.fire, [2, 2, 2, 2])).toEqual(['blow:sword:first:fire', 'blow:sword:back:fire', 'blow:sword:last:fire', 'blow:sword:first:fire']);
  expect(heard(EL.earth, [2, 2, 2])).toEqual(['blow:maul:first:earth', 'blow:maul:back:earth', 'blow:maul:last:earth']);
});
it('gives a Heavy the chain\'s biggest sound', () => {
  expect(heard(EL.fire, [40])).toEqual(['blow:sword:last:fire']);
});
it('leaves a swing at nobody as it was', () => {
  expect(heard(EL.fire, [2], false)).toEqual(['move:miss']);
});
it('is heard as a swing when it only meets a friend it does no harm to', () => {
  expect(heard(EL.fire, [2], false, true)).toEqual(['move:strike']);
});
