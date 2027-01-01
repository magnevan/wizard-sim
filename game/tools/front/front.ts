/** Sword and shield against a pack, for the page beside this file: the game's own rules, drawn as shapes. Trial rules in FRONT (config.ts). */
import { AI, ARCH, BTN, CASTING, EL, FOES_MODE, KIND, MAX_SEATS, N_EL, NO_INPUT, PHASE, createWorldWith, loadRoom, quantize, spawnEnemy, step, withEnemyMagic, type Mode, type PlayerInput, type World } from '../../packages/sim/src';
import { ARMS, FRIENDLY, FRONT, HUNT } from '../../packages/sim/src/config';
import { ARCHETYPES } from '../../packages/sim/src/archetypes';
import { guardFull } from '../../packages/sim/src/guards';

export { FRONT, ARMS, HUNT, EL };
export const ready = loadRoom('foes');
const MODE = withEnemyMagic({ ...FOES_MODE, setup: () => {}, director: () => {}, regen: () => 0.6, runeMax: (_w: World, _i: number, id: number) => (id === EL.shield ? 4 : id === EL.sigil ? CASTING.bindings : id === EL.fire ? 3 : 1) } as Mode);
const g = ARCH.swarmer, fill = (n: number, a: number) => Array<number>(n).fill(a);
export const PACKS: Record<string, number[]> = { goblins: fill(14, g), brute: [...fill(6, g), ARCH.brute], archers: [...fill(6, g), ...fill(2, ARCH.caster)] };
export interface Play { w: World; now: boolean; plan: number[]; want: '' | 'swing' | 'fire'; hold: number; rest: number; tick: number; over: '' | 'won' | 'fell'; face: number }

const go = (w: World, a: PlayerInput) => step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p ? NO_INPUT : a)));
/** A wizard with the Flame sword and the Bulwark already in hand, and a pack a few steps off. `now`: today's rules. */
export function begin(seed: number, pack: string, now: boolean): Play {
  Object.assign(FRONT, { swing: +!now, stops: +!now, down: now ? 0 : 4, mend: now ? 0 : 4 }); HUNT.block = 12; FRIENDLY.damage = FRIENDLY.push = FRIENDLY.control = 0;
  const w = createWorldWith({ ...MODE, swordTrial: !now }, seed, 1, { room: 'foes', dummies: false }), b = w.bodies, s = w.seats;
  for (let i = MAX_SEATS; i < b.kind.length; i++) b.kind[i] = KIND.none;
  b.x[0] = b.y[0] = 0; w.enc.state[1] = 2;
  const full = () => { for (let e = 1; e <= N_EL; e++) s.runes[e - 1] = MODE.runeMax!(w, 0, e as never); };
  for (const q of [[EL.sigil, EL.fire], [EL.shield, EL.earth]]) { full(); for (const e of q) go(w, quantize({ ...NO_INPUT, press0: e, aimX: 64 })); for (let k = 0; k < 70; k++) go(w, quantize({ ...NO_INPUT, buttons: k < 3 ? BTN.weapon : 0, aimX: 64 })); }
  full(); b.hp[0] = b.maxHp[0]; b.x[0] = b.y[0] = 0;
  const who = PACKS[pack];
  who.forEach((a, k) => { const far = a === ARCH.caster, t = (k / who.length - 0.5) * 1.5 + ((seed * 7 + k) * 0.618 % 1) * 0.15, r = (far ? 12 : 8) + ((seed + k) * 0.414 % 1) * 2; spawnEnemy(w, a, Math.cos(t) * r, Math.sin(t) * r, { face: 0.5 }); });
  return { w, now, plan: [], want: '', hold: 0, rest: 0, tick: 0, over: '', face: 0 };
}
export const foes = (w: World): number[] => { const o: number[] = []; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0) o.push(i); return o; };
export interface Hands { mx: number; my: number; swing: boolean; fire: boolean; shield: boolean; /** A tap not used yet. */ tap?: '' | 'swing' | 'fire' }
const gap = (w: World, i: number) => Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0]) - w.bodies.r[i];

/** One tick. The aim goes to the nearest enemy, or the one about to strike, as a mouse would. Returns what happened, for drawing. */
export function tick(p: Play, h: Hands) {
  const { w } = p, b = w.bodies, s = w.seats, all = foes(w); if (p.over) return [];
  if (!all.length) { p.over = 'won'; return []; }
  const near = all.reduce((a, i) => (gap(w, i) - (b.ai[i] === AI.windup ? 1 : 0) < gap(w, a) - (b.ai[a] === AI.windup ? 1 : 0) ? i : a)), ax = b.x[near] - b.x[0], ay = b.y[near] - b.y[0], l = Math.hypot(ax, ay) || 1;
  let buttons = 0, press0 = 0; const idle = s.phase[0] === PHASE.idle && !s.queueLen[0] && !s.blowT[0] && !s.handT[0];
  if (p.plan.length) press0 = p.plan.shift()!;
  else if (p.want) { // Force held: a swing is a tap, Fire for as long as the finger is down
    const on = p.want === 'swing' ? p.hold < 3 : p.hold < (p.now ? 30 : 3) || (h.fire && p.hold < 90); p.hold++;
    if (on) buttons = BTN.force; else { p.want = ''; p.rest = 1; }
  } else if (p.rest > 0) p.rest--;
  else if (idle && (h.fire || h.tap === 'fire') && s.runes[EL.fire - 1] >= 1) { p.plan = [EL.fire]; p.want = 'fire'; p.hold = 0; }
  else if (idle && (h.swing || h.tap === 'swing')) { p.want = 'swing'; p.hold = 0; }
  if (h.shield && !p.plan.length && !s.queueLen[0] && !press0 && (!p.now || !p.want)) buttons |= BTN.self;
  const before = b.hp[0];
  go(w, quantize({ ...NO_INPUT, buttons, press0, moveX: h.mx * 127, moveY: h.my * 127, aimX: ax / l * 64, aimY: ay / l * 64 }));
  p.tick++;
  const down = w.events.some((e) => e.who === 0 && e.text === 'downed') || b.hp[0] <= 0; if (down) { p.over = 'fell'; b.hp[0] = Math.min(before, 0); }
  return w.events;
}
/** A simple player: walks at the nearest, keeps the shield up while they are close, and puts Fire through the blade on two or more. */
export function auto(p: Play): Hands {
  const { w } = p, b = w.bodies, all = foes(w); if (!all.length) return { mx: 0, my: 0, swing: false, fire: false, shield: false };
  const t = all.reduce((a, i) => (gap(w, i) < gap(w, a) ? i : a)), d = gap(w, t), l = Math.hypot(b.x[t] - b.x[0], b.y[t] - b.y[0]) || 1, go = d > 1.3 ? 1 : 0, close = all.filter((i) => gap(w, i) < 2.2), danger = all.some((i) => gap(w, i) < 3.2 && b.ai[i] === AI.windup);
  const big = all.find((i) => b.arch[i] === ARCH.brute && b.ai[i] === AI.windup), away = big === undefined ? 9 : Math.hypot(b.x[0] - b.lockX[big], b.y[0] - b.lockY[big]);
  if (big !== undefined && away < 3.2) { const q = Math.hypot(b.x[big] - b.x[0], b.y[big] - b.y[0]) || 1; return { mx: (b.x[0] - b.x[big]) / q, my: (b.y[0] - b.y[big]) / q, swing: false, fire: false, shield: false }; } // out from under the slam
  return { mx: (b.x[t] - b.x[0]) / l * go, my: (b.y[t] - b.y[0]) / l * go, swing: d < 1.8 && !(p.now && danger), fire: d < 2.4 && close.length >= 2 && !p.want && !(p.now && danger), shield: p.now ? danger : d < 3 };
}
export function look(w: World) {
  const b = w.bodies, m = w.missiles, s = w.seats, shots: [number, number][] = []; for (let j = 0; j < m.alive.length; j++) if (m.alive[j] && !m.wait[j]) shots.push([m.x[j], m.y[j]]);
  const S = ARCH.brute;
  return {
    foes: foes(w).map((i) => ({ x: b.x[i], y: b.y[i], r: b.r[i], big: b.arch[i] === S, far: b.arch[i] === ARCH.caster, hits: b.ai[i] === AI.windup, hp: b.hp[i] / b.maxHp[i], slam: b.arch[i] === S && b.ai[i] === AI.windup ? [b.lockX[i], b.lockY[i], ARCHETYPES[S].slamRadius!] : null })), shots,
    me: { x: b.x[0], y: b.y[0], face: b.face[0] * 2 * Math.PI, hp: Math.max(0, b.hp[0] / b.maxHp[0]), fire: s.runes[EL.fire - 1], guard: !!s.guard[0], up: s.guardT[0] > 0, gh: s.guard[0] ? s.guardHp[0] / guardFull(w, 0) : 0, back: s.guardCd[0] / 60, sword: !!s.weapon[0], half: ARMS.blockBulwark * 2 * Math.PI },
  };
}
