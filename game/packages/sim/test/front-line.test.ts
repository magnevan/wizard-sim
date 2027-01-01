import { afterEach, beforeEach, expect, it } from 'vitest';
import { AI, ARCH, BTN, EL, GUARD, NO_INPUT, N_EL, createWorld, freeBindings, quantize, spawnEnemy, step, type PlayerInput, type World } from '../src';
import { FRONT } from '../src/config';
import { damageGuard, guardFull, guardMelee } from '../src/guards';

const ON = { arms: 1, swing: 1, back: 4, mend: 4 }, OFF = { ...FRONT };
beforeEach(() => void Object.assign(FRONT, ON));
afterEach(() => void Object.assign(FRONT, OFF));

function run(w: World, n: number, input: Partial<PlayerInput> = {}) {
  const events = [];
  for (let t = 0; t < n; t++) { step(w, [quantize({ ...NO_INPUT, aimX: 200, ...input }), NO_INPUT, NO_INPUT, NO_INPUT]); events.push(...w.events); }
  return events;
}
function armed(weapon: number, guard = 0) {
  const w = createWorld(3, 1, { room: 'practice' });
  run(w, 2); w.seats.runes.fill(3, 0, N_EL);
  run(w, 1, { press0: EL.sigil, press1: weapon }); run(w, 2, { buttons: BTN.weapon }); run(w, 45);
  expect(w.seats.weapon[0]).toBe(weapon);
  if (guard) { run(w, 1, { press0: EL.shield, press1: guard }); run(w, 2, { buttons: BTN.weapon }); run(w, 45); expect(w.seats.guard[0]).toBe(GUARD.bulwark); }
  w.seats.runes.fill(3, 0, N_EL);
  return w;
}
/** A body of this kind about to strike, where the next blow lands. */
function striker(w: World, arch: number) { const i = spawnEnemy(w, arch, w.bodies.x[0] + 1.5, w.bodies.y[0]); w.bodies.ai[i] = AI.windup; w.bodies.aiT[i] = 0; return i; }

it('takes its own runes through the maul, and no others', () => {
  for (const [els, text] of [[[EL.earth], 'strike'], [[EL.fire], ''], [[EL.life, EL.earth], '']] as const) {
    const w = armed(EL.earth);
    run(w, 1, { press0: els[0], press1: els[1] ?? 0 }); run(w, 1, { buttons: BTN.force });
    expect(run(w, 40).some((e) => e.text === 'strike')).toBe(!!text);
  }
  const w = armed(EL.earth);
  run(w, 1, { press0: EL.earth }); run(w, 40, { buttons: BTN.force });
  expect(run(w, 40).some((e) => e.text === 'fissure')).toBe(true);
});

it('costs no Binding, and the guard does', () => {
  const w = createWorld(3, 1, { room: 'practice' }); run(w, 2);
  const free = freeBindings(w, 0), a = armed(EL.fire, EL.earth);
  expect(freeBindings(a, 0)).toBe(free - 1);
});

it('stops a brute\'s slam with Earth through the maul only', () => {
  for (const runes of [0, 1]) for (const arch of [ARCH.brute, ARCH.swarmer]) {
    const w = armed(EL.earth);
    if (runes) run(w, 1, { press0: EL.earth });
    const i = striker(w, arch); w.bodies.hp[i] = w.bodies.maxHp[i] = 900;
    let broke = false;
    for (let t = 0; t < 30 && !broke; t++) { run(w, 1, { buttons: t === 0 ? BTN.force : 0 }); broke = w.bodies.ai[i] !== AI.windup; } // (Earth may throw it down too, which ends the wind-up as well)
    expect(broke, `${runes} runes, kind ${arch}`).toBe(!!runes || arch === ARCH.swarmer);
  }
});

it('keeps the guard up over strikes and over runes queued behind it', () => {
  const w = armed(EL.fire, EL.earth);
  run(w, 10, { buttons: BTN.self });
  for (let t = 0; t < 60; t++) { run(w, 1, { buttons: BTN.self | (t % 20 < 3 ? BTN.force : 0) }); expect(w.seats.guardT[0]).toBeGreaterThan(0); }
  run(w, 40, { buttons: BTN.self });
  run(w, 1, { buttons: BTN.self, press0: EL.fire }); run(w, 10, { buttons: BTN.self });
  expect(w.seats.guardT[0]).toBeGreaterThan(0);
  run(w, 30); // letting go casts nothing on yourself
  expect(w.seats.queueLen[0]).toBe(1);
});

it('brings a beaten guard back half whole, and blows mend it', () => {
  const w = armed(EL.fire, EL.earth), s = w.seats;
  damageGuard(w, 0, 999); expect(s.guard[0]).toBe(GUARD.bulwark);
  run(w, 200, { buttons: BTN.self }); expect(s.guardT[0]).toBe(0);
  const back = run(w, 60, { buttons: BTN.self });
  expect(back.some((e) => e.text === 'guardback')).toBe(true);
  expect(s.guardHp[0]).toBeCloseTo(guardFull(w, 0) / 2); expect(s.guardT[0]).toBeGreaterThan(0);
  const i = striker(w, ARCH.swarmer); w.bodies.ai[i] = AI.cooldown;
  const had = s.guardHp[0]; run(w, 1, { buttons: BTN.force }); run(w, 20);
  expect(s.guardHp[0]).toBe(had + FRONT.mend);
});

it('is today\'s game while it is off', () => {
  Object.assign(FRONT, OFF);
  const w = armed(EL.fire, EL.earth);
  run(w, 10, { buttons: BTN.self }); expect(guardMelee(w, 0, -1, 10, -1, 0)).toBe(0);
  run(w, 1, { buttons: BTN.self | BTN.force }); run(w, 2, { buttons: BTN.self | BTN.force }); expect(w.seats.guardT[0]).toBe(0);
  damageGuard(w, 0, 999); expect(w.seats.guard[0]).toBe(0);
});
