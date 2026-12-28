import { expect, it } from 'vitest';
import { AI, ARCH, BTN, EL, NO_INPUT, N_EL, createWorld, freeBindings, quantize, queueOf, spawnEnemy, step, type PlayerInput, type World } from '../src';
import { walkMult } from '../src/guards';

function run(w: World, n: number, input: Partial<PlayerInput> = {}) {
  const events = [];
  for (let t = 0; t < n; t++) {
    step(w, [quantize({ ...NO_INPUT, aimX: 200, ...input }), NO_INPUT, NO_INPUT, NO_INPUT]);
    events.push(...w.events);
  }
  return events;
}
function equip(trial = true) {
  const w = createWorld(3, 1, { room: 'practice' });
  w.mode = { ...w.mode, swordTrial: trial };
  run(w, 2);
  const free = freeBindings(w, 0);
  run(w, 1, { press0: EL.sigil, press1: EL.fire });
  run(w, 2, { buttons: BTN.weapon });
  run(w, 45);
  expect(w.seats.weapon[0]).toBe(EL.fire);
  expect(freeBindings(w, 0)).toBe(free - Number(!trial));
  return w;
}

it('keeps the normal sword and its ranged Heavy outside the trial', () => {
  const w = equip(false);
  expect(walkMult(w, 0)).toBeLessThan(1);
  run(w, 32, { buttons: BTN.force });
  expect(run(w, 10).some(e => e.text === 'firewave')).toBe(true);
});

it('allows a close Heavy and unlimited unpowered Strikes without slowing the wielder', () => {
  const w = equip(), uses = w.seats.weaponUses[0];
  expect(walkMult(w, 0)).toBe(1);
  run(w, 32, { buttons: BTN.force });
  expect(run(w, 24).some(e => e.text === 'strike')).toBe(true);
  for (let i = 0; i < 32; i++) {
    run(w, 2, { buttons: BTN.force });
    expect(run(w, 45).some(e => e.text === 'strike')).toBe(true);
  }
  expect(w.seats.weaponUses[0]).toBe(uses);
});

it('reaches further with a paid tap and saves the next rune for after contact', () => {
  const w = equip();
  const t = spawnEnemy(w, ARCH.swarmer, w.bodies.x[0] + 2.6, w.bodies.y[0]);
  const hp = w.bodies.hp[t];
  run(w, 1, { press0: EL.fire, buttons: BTN.force });
  run(w, 1, { press0: EL.earth });
  w.bodies.ai[t] = AI.windup;
  run(w, 10);
  expect(w.bodies.hp[t]).toBeLessThan(hp);
  expect(w.bodies.ai[t]).toBe(AI.cooldown);
  expect(queueOf(w, 0)).toEqual(['earth']);
});

it('turns a held Fire and Earth Force into a crescent with both elements', () => {
  const w = equip();
  run(w, 1, { press0: EL.earth, press1: EL.fire });
  run(w, 30, { buttons: BTN.force });
  expect(run(w, 9).some(e => e.text === 'firewave')).toBe(true);
  const k = w.waves.alive.findIndex(Boolean);
  expect(k).toBeGreaterThanOrEqual(0);
  for (const id of [EL.earth, EL.fire]) expect(w.waves.els[k * N_EL + id - 1]).toBe(1);
  expect(queueOf(w, 0)).toEqual([]);
});

it.each([[EL.life, EL.fire, BTN.force], [EL.arcane, 0, BTN.force], [EL.fire, 0, BTN.weapon], [EL.fire, 0, BTN.area]])('leaves other casts alone (%i, %i, %i)', (press0, press1, buttons) => {
  const w = equip();
  run(w, 1, { press0, press1 });
  const events = [...run(w, 25, { buttons }), ...run(w, 30)];
  expect(events.some(e => e.text === 'firewave' || e.text === 'strike')).toBe(false);
  expect(queueOf(w, 0)).toEqual([]);
});
