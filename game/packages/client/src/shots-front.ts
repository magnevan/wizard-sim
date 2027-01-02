/**
 * Fighting up close by the trial's rules (FRONT, sim config.ts), for a still (shots.ts `front-<moment>`): seat 0 conjures its arms and does
 * the one thing, goblins and a brute before it, `ticks` on from the button.
 */
import { ARCH, ARM_ELS, BTN, EL, FRONT, MAX_SEATS, NO_INPUT, N_EL, devSpawnEnemy, newGear, packGear, putOnGear, quantize, step, type PlayerInput, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

/** Held still behind the guard, a Strike from behind it, a long Strike and a wave with Fire, the guard beaten down, the maul's smash and fissure with Earth, and a plain blow of a sword made with one element (FRONT.infuse), the second or the last of a chain too (FRONT.chain). */
export const FRONT_MOMENTS = ['raised', 'swing', 'slash', 'wave', 'down', 'smash', 'fissure', 'made-steel', 'made-fire', 'made-cold', 'made-lightning', 'made-arcane', 'made-water', 'made-earth', 'hit-steel', 'hit-fire', 'hit-lightning', 'hit-earth', 'second-steel', 'second-fire', 'second-earth', 'last-steel', 'last-fire', 'last-lightning', 'last-earth',
  'carry-sword-steel', 'carry-sword-fire', 'carry-maul-steel', 'carry-maul-fire', 'carry-spear-steel', 'carry-spear-fire', 'carry-bow-steel', 'carry-bow-fire', 'carry-whip-steel', 'carry-whip-fire', 'carry-sword-chain', 'carry-spear-chain', 'carry-whip-chain', 'carry-bow-chain', 'carry-sword-guard', 'carry-spear-guard', 'carry-whip-guard', 'carry-sword-stride', 'carry-spear-stride', 'carry-whip-stride', 'carry-prism', 'carry-hourglass'] as const;
export type FrontMoment = (typeof FRONT_MOMENTS)[number];

/** A weapon you carry by choice (FRONT.gear 3), its third blow among a few goblins, plain or with Fire in it, or one after another, also from behind the raised shield, standing (guard) or walking (stride); or the off hand, held. */
function stageCarried(w: World, view: View3D, to: string, ticks: number): () => void {
  Object.assign(FRONT, { arms: 1, swing: 1, back: 4, mend: 4, any: 2, infuse: 0.25, feel: 1, step: 2.5, leapBack: 3, chain: 1, pays: 0.5, gear: 3 });
  const [, what, rune] = to.split('-'), b = w.bodies, s = w.seats, at = ['sword', 'maul', 'spear', 'bow', 'whip'].indexOf(what), guards = rune === 'guard' || rune === 'stride', off = at >= 0 ? 1 : what === 'prism' ? 2 : 3, home = [b.x[0], b.y[0]];
  w.gear = newGear(); w.gear.pick[0] = packGear({ arm: ARM_ELS[Math.max(0, at)], other: ARM_ELS[at ? 0 : 1], off }); putOnGear(w, 0);
  const turn = ticks * Math.PI / 180; // (for the films, guard, stride and chain, `ticks` says which way it faces instead, in degrees: 0 right, 90 toward the camera)
  const foes = (guards || rune === 'chain' ? [[2.3 * Math.cos(turn), 2.3 * Math.sin(turn)]] : [[1.7, 0.5], [1.5, 1.7], [2.9, 1.9], [0.2, 2]]).map(([x, y]) => devSpawnEnemy(w, ARCH.swarmer, home[0] + x * (what === 'bow' ? 3 : 1), home[1] + y * (what === 'bow' ? 3 : 1)));
  const next = (input: Partial<PlayerInput> = {}): void => {
    b.hp[0] = b.maxHp[0]; if (rune === 'stride') { home[0] = b.x[0]; home[1] = b.y[0]; } else { b.x[0] = home[0]; b.y[0] = home[1]; } s.runes.fill(3, 0, N_EL); s.conc[0] = 90; s.fought[0] = w.clock[0] + 1; for (const i of foes) { b.hp[i] = b.maxHp[i] = 400; b.stun[i] = 5; if (guards || rune === 'chain') { b.x[i] = home[0] + 2.3 * Math.cos(turn); b.y[i] = home[1] + 2.3 * Math.sin(turn); } }
    view.beforeStep(w); step(w, Array.from({ length: MAX_SEATS }, (_, i) => (i ? NO_INPUT : quantize({ ...NO_INPUT, aimX: (b.x[foes[0]] - home[0]) * 32, aimY: (b.y[foes[0]] - home[1]) * 32, ...input })))); view.afterStep(w);
  };
  if (rune === 'fire') s.weaponEls[EL.fire - 1] = 1;
  for (let k = 0; k < 20; k++) next();
  const held = at < 0 ? BTN.self : 0;
  // (for a film: swinging on, or the shield raised first and then swinging on behind it)
  if (rune === 'chain') return () => next({ buttons: s.blowT[0] || s.phase[0] || s.prevButtons[0] ? 0 : BTN.force });
  let n = 0;
  if (guards) return () => next({ buttons: n++ < 6 ? 0 : BTN.self | (n < 30 || s.blowT[0] || s.phase[0] || s.prevButtons[0] & BTN.force ? 0 : BTN.force), ...(rune === 'stride' ? { moveX: 127 * Math.cos(turn), moveY: 127 * Math.sin(turn) } : {}) });
  if (at >= 0) for (let k = 0; k < 3; k++) { next({ buttons: BTN.force }); next({ buttons: BTN.force }); if (k < 2) { next(); for (let n = 0; n < 200 && (s.blowT[0] || s.phase[0]); n++) next(); } }
  for (let k = 0; k < ticks; k++) next({ buttons: held });
  return () => next({ buttons: held });
}

export function stageFront(w: World, view: View3D, to: FrontMoment, ticks: number): () => void {
  if (to.startsWith('carry-')) return stageCarried(w, view, to, ticks);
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
