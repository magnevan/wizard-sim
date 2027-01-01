/**
 * Fighting up close by the trial's rules (FRONT, sim config.ts), for a still (shots.ts `front-<moment>`): seat 0 conjures its arms and does
 * the one thing, goblins and a brute before it, `ticks` on from the button.
 */
import { ARCH, BTN, EL, FRONT, MAX_SEATS, NO_INPUT, N_EL, devSpawnEnemy, quantize, step, type PlayerInput, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

/** Held still behind the guard, a Strike from behind it, a long Strike and a wave with Fire, the guard beaten down, the maul's smash and fissure with Earth, and a plain blow of a sword made with one element (FRONT.infuse), the second or the last of a chain too (FRONT.chain). */
export const FRONT_MOMENTS = ['raised', 'swing', 'slash', 'wave', 'down', 'smash', 'fissure', 'made-steel', 'made-fire', 'made-cold', 'made-lightning', 'made-arcane', 'made-water', 'made-earth', 'hit-steel', 'hit-fire', 'hit-lightning', 'hit-earth', 'second-steel', 'second-fire', 'second-earth', 'last-steel', 'last-fire', 'last-lightning', 'last-earth'] as const;
export type FrontMoment = (typeof FRONT_MOMENTS)[number];

export function stageFront(w: World, view: View3D, to: FrontMoment, ticks: number): () => void {
  Object.assign(FRONT, { arms: 1, swing: 1, back: 4, mend: 4 });
  const b = w.bodies, s = w.seats, maul = to === 'smash' || to === 'fissure' || to.endsWith('-earth'), own = maul ? EL.earth : EL.fire, home = [b.x[0], b.y[0]];
  const next = (input: Partial<PlayerInput> = {}): void => {
    b.hp[0] = b.maxHp[0]; b.x[0] = home[0]; b.y[0] = home[1];
    view.beforeStep(w); step(w, Array.from({ length: MAX_SEATS }, (_, i) => (i ? NO_INPUT : quantize({ ...NO_INPUT, aimX: 150, aimY: 130, ...input })))); view.afterStep(w);
  };
  const run = (n: number, input: Partial<PlayerInput> = {}): void => { for (let k = 0; k < n; k++) next(input); };
  const conjure = (a: number, c: number): void => { s.runes.fill(3, 0, N_EL); next({ press0: a, press1: c }); run(2, { buttons: BTN.weapon }); run(50); };
  conjure(EL.sigil, own);
  if (!maul) conjure(EL.shield, EL.earth);
  s.runes.fill(3, 0, N_EL);
  const up = maul ? 0 : BTN.self;
  for (const [x, y] of [[2.9, 0.6], [1.3, 2.9], [3, 2.9]]) devSpawnEnemy(w, ARCH.swarmer, home[0] + x, home[1] + y);
  if (maul) devSpawnEnemy(w, ARCH.brute, home[0] + 4.4, home[1] + 3.4);
  run(20, { buttons: up });
  const made = /^(made|hit|second|last)-/.test(to) ? to.split('-')[1] : '';
  const before = to.startsWith('second-') ? 1 : to.startsWith('last-') ? 2 : 0;
  if (to.startsWith('hit-') || before) FRONT.feel = 1;
  if (made) { Object.assign(FRONT, { any: 2, infuse: 0.25 }); s.weaponEls.fill(0, 0, N_EL); if (made !== 'steel') s.weaponEls[EL[made as keyof typeof EL] - 1] = 2; }
  const held = to === 'wave' || to === 'fissure' ? 40 : 2;
  if (before) { FRONT.chain = 1; for (let k = 0; k < before; k++) { run(2, { buttons: up | BTN.force }); next({ buttons: up }); for (let n = 0; n < 200 && (s.blowT[0] || s.phase[0]); n++) next({ buttons: up }); } }
  if (to === 'down') { s.guardHp[0] = 0.01; for (let k = 0; k < 120 && s.guardHp[0] > 0; k++) next({ buttons: up }); } // (the next blow breaks it)
  else if (to !== 'raised') { if (to !== 'swing' && !made) next({ buttons: up, press0: own }); run(held, { buttons: up | BTN.force }); }
  run(ticks, { buttons: up });
  return () => next({ buttons: up });
}
