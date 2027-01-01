/** Sword, maul and shield against a pack, for the page beside this file: the game's own rules, drawn as shapes. Trial rules in FRONT (config.ts). */
import { AI, ARCH, BTN, CASTING, EL, FOES_MODE, KIND, MAX_SEATS, N_EL, NO_INPUT, PHASE, createWorldWith, formOf, loadRoom, quantize, spawnEnemy, step, withEnemyMagic, type Mode, type PlayerInput, type World } from '../../packages/sim/src';
import { ARMS, FRIENDLY, FRONT, HUNT } from '../../packages/sim/src/config';
import { ARCHETYPES } from '../../packages/sim/src/archetypes';
import { guardFull } from '../../packages/sim/src/guards';
import { SHAPED } from '../../packages/sim/src/hands';

export { FRONT, ARMS, HUNT, EL };
export const ready = loadRoom('foes');
/** How far along the wizard is: runes of each element, and runes a second in all. */
export const LEVELS: Record<string, { runes: number; regen: number }> = { early: { runes: 3, regen: 0.6 }, late: { runes: 4, regen: 1.6 } };
let level = LEVELS.early;
const MODE = withEnemyMagic({ ...FOES_MODE, setup: () => {}, director: () => {}, regen: () => level.regen, runeMax: (_w: World, _i: number, id: number) => (id === EL.shield ? 4 : id === EL.sigil ? CASTING.bindings : level.runes) } as Mode);
const g = ARCH.swarmer, fill = (n: number, a: number) => Array<number>(n).fill(a);
export const PACKS: Record<string, number[]> = { goblins: fill(14, g), brute: [...fill(6, g), ARCH.brute], archers: [...fill(6, g), ...fill(2, ARCH.caster)] };
export type Rule = 'today' | 'same' | 'twist' | 'built' | 'maul';
/** The runes offered on the page, by name. */
export const RUNES: Record<string, number> = { fire: EL.fire, cold: EL.cold, lightning: EL.lightning, arcane: EL.arcane, water: EL.water, earth: EL.earth };
export interface Play { w: World; now: boolean; /** The held weapon's element. */ arm: number; /** The rune put through it. */ rune: number; /** The lead element of the blow that landed this tick with the sword's own runes, or 0. */ lit: number; plan: number[]; want: '' | 'swing' | 'fire'; hold: number; rest: number; tick: number; over: '' | 'won' | 'fell'; face: number }

const go = (w: World, a: PlayerInput) => step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p ? NO_INPUT : a)));
/** The sword is made of these runes from now on (FRONT.infuse). */
export const build = (w: World, made: string[]): void => { w.seats.weaponEls.fill(0, 0, N_EL); for (const e of made) w.seats.weaponEls[RUNES[e] - 1]++; };
/** A wizard with the Flame sword and the Bulwark, or the maul, already in hand, and a pack a few steps off. */
export function begin(seed: number, pack: string, rule: Rule, rune = 'fire', made: string[] = [], lv = 'early'): Play {
  level = LEVELS[lv];
  const now = rule === 'today', arm = rule === 'maul' ? EL.earth : EL.fire;
  Object.assign(FRONT, { any: rule === 'same' ? 1 : rule === 'twist' || rule === 'built' ? 2 : 0, infuse: rule === 'built' ? 0.25 : 0, arms: +!now, swing: +!now, back: now ? 0 : 4, mend: now ? 0 : 4 }); HUNT.block = 12; FRIENDLY.damage = FRIENDLY.push = FRIENDLY.control = 0;
  const w = createWorldWith(MODE, seed, 1, { room: 'foes', dummies: false }), b = w.bodies, s = w.seats;
  for (let i = MAX_SEATS; i < b.kind.length; i++) b.kind[i] = KIND.none;
  b.x[0] = b.y[0] = 0; w.enc.state[1] = 2;
  const full = () => { for (let e = 1; e <= N_EL; e++) s.runes[e - 1] = MODE.runeMax!(w, 0, e as never); };
  for (const q of rule === 'maul' ? [[EL.sigil, arm]] : [[EL.sigil, arm], [EL.shield, EL.earth]]) { full(); for (const e of q) go(w, quantize({ ...NO_INPUT, press0: e, aimX: 64 })); for (let k = 0; k < 70; k++) go(w, quantize({ ...NO_INPUT, buttons: k < 3 ? BTN.weapon : 0, aimX: 64 })); }
  if (rule === 'built') build(w, made);
  full(); b.hp[0] = b.maxHp[0]; b.x[0] = b.y[0] = 0;
  const who = PACKS[pack];
  who.forEach((a, k) => { const far = a === ARCH.caster, t = (k / who.length - 0.5) * 1.5 + ((seed * 7 + k) * 0.618 % 1) * 0.15, r = (far ? 12 : 8) + ((seed + k) * 0.414 % 1) * 2; spawnEnemy(w, a, Math.cos(t) * r, Math.sin(t) * r, { face: 0.5 }); });
  return { w, now, arm, rune: now || rule === 'maul' ? arm : RUNES[rule === 'built' ? made[0] ?? 'fire' : rune], lit: 0, plan: [], want: '', hold: 0, rest: 0, tick: 0, over: '', face: 0 };
}
/** The rune with the fullest pool: what the page's cast button casts beside a sword that has its own. */
const fullest = (w: World): number => Object.values(RUNES).reduce((a, e) => (w.seats.runes[e - 1] > w.seats.runes[a - 1] + 0.01 ? e : a));
export const foes = (w: World): number[] => { const o: number[] = []; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0) o.push(i); return o; };
export interface Hands { mx: number; my: number; swing: boolean; fire: boolean; shield: boolean; /** A tap not used yet. */ tap?: '' | 'swing' | 'fire' }
const gap = (w: World, i: number) => Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0]) - w.bodies.r[i];

/** One tick. The aim goes to the nearest enemy, or the one about to strike, as a mouse would. Returns what happened, for drawing. */
export function tick(p: Play, h: Hands) {
  const { w } = p, b = w.bodies, s = w.seats, all = foes(w); if (p.over) return [];
  if (!all.length) { p.over = 'won'; return []; }
  const near = all.reduce((a, i) => (gap(w, i) - (b.ai[i] === AI.windup ? 1 : 0) < gap(w, a) - (b.ai[a] === AI.windup ? 1 : 0) ? i : a)), ax = b.x[near] - b.x[0], ay = b.y[near] - b.y[0], l = Math.hypot(ax, ay) || 1;
  if (FRONT.infuse && !p.want && !p.plan.length) p.rune = fullest(w);
  let buttons = 0, press0 = 0; const idle = s.phase[0] === PHASE.idle && !s.queueLen[0] && !s.blowT[0] && !s.handT[0];
  if (p.plan.length) press0 = p.plan.shift()!;
  else if (p.want) { // Force held: a swing is a tap, Fire for as long as the finger is down
    const on = p.want === 'swing' ? p.hold < 3 : p.hold < (p.now || FRONT.infuse ? 30 : 3) || (h.fire && p.hold < 90); p.hold++;
    if (on) buttons = BTN.force; else { p.want = ''; p.rest = 1; }
  } else if (p.rest > 0) p.rest--;
  else if (idle && (h.fire || h.tap === 'fire') && s.runes[p.rune - 1] >= 1) { p.plan = [p.rune]; p.want = 'fire'; p.hold = 0; }
  else if (idle && (h.swing || h.tap === 'swing')) { p.want = 'swing'; p.hold = 0; }
  if (h.shield && !p.plan.length && !s.queueLen[0] && !press0 && (!p.now || !p.want)) buttons |= BTN.self;
  const before = b.hp[0], pools = s.runes.slice(0, N_EL), free = !press0;
  go(w, quantize({ ...NO_INPUT, buttons, press0, moveX: h.mx * 127, moveY: h.my * 127, aimX: ax / l * 64, aimY: ay / l * 64 }));
  p.tick++;
  p.lit = FRONT.infuse && free ? formOf(s.weaponEls.slice(0, N_EL).map((n, k) => (n && s.runes[k] < pools[k] - 0.1 ? n : 0))) : 0;
  const down = w.events.some((e) => e.who === 0 && e.text === 'downed') || b.hp[0] <= 0; if (down) { p.over = 'fell'; b.hp[0] = Math.min(before, 0); }
  return w.events;
}
/** A simple player: walks at the nearest, keeps the shield up while they are close, and puts Fire through the blade on two or more. */
export function auto(p: Play): Hands {
  const { w } = p, b = w.bodies, all = foes(w); if (!all.length) return { mx: 0, my: 0, swing: false, fire: false, shield: false };
  const t = all.reduce((a, i) => (gap(w, i) < gap(w, a) ? i : a)), d = gap(w, t), l = Math.hypot(b.x[t] - b.x[0], b.y[t] - b.y[0]) || 1, go = d > 1.3 ? 1 : 0, close = all.filter((i) => gap(w, i) < 2.2), danger = all.some((i) => gap(w, i) < 3.2 && b.ai[i] === AI.windup);
  const big = all.find((i) => b.arch[i] === ARCH.brute && b.ai[i] === AI.windup), away = big === undefined ? 9 : Math.hypot(b.x[0] - b.lockX[big], b.y[0] - b.lockY[big]);
  // Earth through the maul stops it: a smash up close, its wave from further off
  if (p.arm === EL.earth && big !== undefined && gap(w, big) < 6 && (p.want || p.plan.length || w.seats.runes[EL.earth - 1] >= 1)) return { mx: 0, my: 0, swing: false, fire: !p.want || (p.hold < 20 && gap(w, big) > 2.5), shield: false };
  if (big !== undefined && away < 3.2) { const q = Math.hypot(b.x[big] - b.x[0], b.y[big] - b.y[0]) || 1; return { mx: (b.x[0] - b.x[big]) / q, my: (b.y[0] - b.y[big]) / q, swing: false, fire: false, shield: false }; } // out from under the slam
  return { mx: (b.x[t] - b.x[0]) / l * go, my: (b.y[t] - b.y[0]) / l * go, swing: d < 1.8 && !(p.now && danger), fire: !FRONT.infuse && d < 2.4 && close.length >= 2 && !p.want && !(p.now && danger), shield: p.now ? danger : d < 3 };
}
/** How wide (rad, to each side) the blow of these runes swings. */
export const wide = (el: number): number => 2 * Math.PI * ((FRONT.any === 2 ? SHAPED[el]?.half : undefined) ?? 1 / (2 * Math.PI));
export function look(w: World, rune = w.seats.weapon[0]) {
  const b = w.bodies, m = w.missiles, s = w.seats, shots: [number, number][] = []; for (let j = 0; j < m.alive.length; j++) if (m.alive[j] && !m.wait[j]) shots.push([m.x[j], m.y[j]]);
  const S = ARCH.brute;
  return {
    foes: foes(w).map((i) => ({ x: b.x[i], y: b.y[i], r: b.r[i], big: b.arch[i] === S, far: b.arch[i] === ARCH.caster, hits: b.ai[i] === AI.windup, lies: b.down[i] > 0, on: b.frozen[i] || b.chill[i] > 0 ? EL.cold : b.burn[i] > 0 ? EL.fire : b.wet[i] > 0 ? EL.water : 0, hp: b.hp[i] / b.maxHp[i], slam: b.arch[i] === S && b.ai[i] === AI.windup ? [b.lockX[i], b.lockY[i], ARCHETYPES[S].slamRadius!] : null })), shots,
    pools: Object.entries(RUNES).map(([name, el]) => ({ name, made: s.weaponEls[el - 1], has: s.runes[el - 1] / level.runes })),
    me: { x: b.x[0], y: b.y[0], face: b.face[0] * 2 * Math.PI, hp: Math.max(0, b.hp[0] / b.maxHp[0]), fire: s.runes[rune - 1], maul: s.weapon[0] === EL.earth, guard: !!s.guard[0], up: s.guardT[0] > 0, gh: s.guard[0] ? s.guardHp[0] / guardFull(w, 0) : 0, back: s.guardCd[0] / 60, sword: !!s.weapon[0], half: ARMS.blockBulwark * 2 * Math.PI },
  };
}
