// Scripted play of the burning yard (yard-fire.ts) for its tests and its measuring: real inputs from the checkpoint on.
import { ARCH, BALES, BTN, EL, KIND, MAX_SEATS, N_EL, YF_PHASE, baleAt, baleBurns, bringsTo, createWorld, drumAt, step, yardFirePhase, type PlayerInput, type World } from '../src';
import { aimAt, inputs } from './flame-play';

export const yard = (players = 1, seed = 5): World => createWorld(seed, players, { room: 'opening', checkpoint: 'yard-fire' });
/** Those that attack it: the torchbearers, and the goblin that comes with the last of them. */
export const attackers = (w: World): number[] => { const out: number[] = []; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && (w.bodies.arch[i] === ARCH.torchbearer || w.bodies.arch[i] === ARCH.swarmer)) out.push(i); return out; };
export const burningBales = (w: World): number[] => BALES.map((_, k) => k).filter((k) => baleBurns(w, k));

/** What a script fights with: a plain blade, Water's spray, or Water laid on the ground (and its spray for what is left). */
export type With = 'blade' | 'spray' | 'splash';
export interface Script { cast?: { el: number; button: number; hold: number; t: number; at: [number, number] }; busy: number }

/** One tick of a plain player: the nearest attacker or fire, one that carries fire first; with Water, the ordinary goblin last, and with the blade. */
export function yardBot(w: World, i: number, s: Script, how: With): Partial<PlayerInput> {
  const b = w.bodies, x = b.x[i], y = b.y[i];
  if (b.downed[i] || yardFirePhase(w) === YF_PHASE.out) { s.cast = undefined; return {}; }
  if (s.cast) {
    const c = s.cast, t = c.t++, aim = aimAt(w, i, ...c.at);
    if (t >= c.hold + 12) s.cast = undefined;
    return t === 0 ? { press0: c.el, ...aim } : { ...(t > 1 && t < c.hold ? { buttons: c.button } : {}), ...aim };
  }
  const start = (el: number, button: number, hold: number, at: [number, number]): Partial<PlayerInput> => { s.cast = { el, button, hold, t: 0, at }; return {}; };
  const rune = (el: number): number => w.seats.runes[i * N_EL + el - 1], armed = w.seats.weapon[i] === EL.sigil && w.seats.weaponUses[i] > 0;
  let best: [number, number, number, boolean, boolean] | undefined;
  const see = (tx: number, ty: number, straw: boolean, near = 0, dry = false): void => { const d = Math.hypot(tx - x, ty - y); if (!best || d - near < best[2]) best = [tx, ty, d - near, straw, dry]; };
  for (const c of attackers(w)) { const plain = b.arch[c] === ARCH.swarmer; see(b.x[c], b.y[c], false, bringsTo(w, c) >= 0 ? 4 : plain && how !== 'blade' ? -20 : 0, plain); }
  for (const k of burningBales(w)) see(...baleAt(w, k), true, -1.5);
  if (!best) return {};
  const [tx, ty, , straw, plain] = best, d = Math.hypot(tx - x, ty - y), [cx, cy] = drumAt(w);
  const go = (): Partial<PlayerInput> => {
    let dx = (tx - x) / d, dy = (ty - y) / d;
    const ox = x - cx, oy = y - cy, od = Math.hypot(ox, oy); // round the drum
    if (od < 3 && dx * ox + dy * oy < 0) { const side = dx * -oy + dy * ox > 0 ? 1 : -1; dx = (-oy / od) * side; dy = (ox / od) * side; }
    return { moveX: Math.round(dx * 127), moveY: Math.round(dy * 127), ...aimAt(w, i, tx, ty) };
  };
  if (b.hp[i] < b.maxHp[i] * 0.4 && rune(EL.life) >= 1) return start(EL.life, BTN.self, 14, [tx, ty]);
  if (how !== 'blade' && !plain && rune(EL.water) >= 1) {
    if (d > (how === 'spray' ? 4 : 5)) return go();
    return how === 'spray' ? start(EL.water, BTN.force, 75, [tx, ty]) : start(EL.water, BTN.area, 14, [tx, ty]);
  }
  if (!armed) return start(EL.sigil, BTN.weapon, 8, [tx, ty]);
  const reach = straw ? 2.3 : 1.7;
  return { ...(d > reach ? go() : aimAt(w, i, tx, ty)), ...(d < reach + 0.4 && w.clock[0] % 24 < 4 ? { buttons: BTN.force } : {}) };
}

/** Plays till the last fire is out, or for `limit` s: the seconds it took (or `limit`), and what became of everybody. */
export function playYard(w: World, how: With, limit = 240, each?: (w: World) => void): { s: number; downs: number; bramFell: number; lit: number } {
  const n = [0, 1, 2, 3].filter((s) => w.seats.active[s]).length, scripts: Script[] = Array.from({ length: n }, () => ({ busy: 0 }));
  let downs = 0, bramFell = 0, sat = 0, t = 0;
  const was = [0, 0, 0, 0], ever = new Set<number>();
  for (; t < limit * 60 && yardFirePhase(w) !== YF_PHASE.out; t++) {
    step(w, inputs(Object.fromEntries(scripts.map((s, i) => [i, yardBot(w, i, s, how)]))));
    for (let i = 0; i < n; i++) { if (w.bodies.downed[i] && !was[i]) downs++; was[i] = w.bodies.downed[i]; }
    const now = w.yardFire!.state[6]; if (now && !sat) bramFell++; sat = now;
    for (const k of burningBales(w)) ever.add(k);
    each?.(w);
  }
  return { s: Math.round(t / 6) / 10, downs, bramFell, lit: ever.size };
}
