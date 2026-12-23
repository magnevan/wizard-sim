// Scripted play of the grey ice room (ice.ts) for its tests: real inputs, and how a party crosses the gap or fights at the quay.
import { AIM_UNIT, BTN, EL, GAP, ICE_PHASE, IS, KIND, MAX_SEATS, N_EL, NO_INPUT, PHASE, createWorld, onIslet, openWater, quantize, step, type PlayerInput, type World } from '../src';

export const iceRoom = (players = 1, checkpoint?: string, seed = 7): World => createWorld(seed, players, { room: 'ice', checkpoint });
export const icePhase = (w: World): number => w.ice!.state[IS.phase];
export const inputs = (by: Record<number, Partial<PlayerInput>>): PlayerInput[] => [0, 1, 2, 3].map((s) => (by[s] ? { ...NO_INPUT, ...by[s] } : NO_INPUT));
export const put = (w: World, i: number, x: number, y: number): void => { const b = w.bodies; b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; };
export const aimAt = (w: World, i: number, x: number, y: number): Partial<PlayerInput> => {
  const q = quantize({ ...NO_INPUT, aimX: (x - w.bodies.x[i]) / AIM_UNIT, aimY: (y - w.bodies.y[i]) / AIM_UNIT });
  return { aimX: q.aimX, aimY: q.aimY };
};
/** Seat 0 casts `el` with `button` held for `hold` ticks, aimed at (x, y). */
export const cast = (w: World, el: number, button: number, x: number, y: number, hold = 10, after = 30): void => {
  for (let t = 0; t < hold + after; t++) step(w, inputs({ 0: { ...aimAt(w, 0, x, y), ...(t === 0 ? { press0: el } : t > 1 && t < 2 + hold ? { buttons: button } : {}) } }));
};
export const rune = (w: World, i: number, el: number): number => w.seats.runes[i * N_EL + el - 1];

/** A cast in hand: the element, the button, how long it is held, and since when. */
export interface Hands { t: number; el: number; button: number; hold: number }
export const hands = (): Hands => ({ t: -1, el: 0, button: 0, hold: 0 });
export function casting(h: Hands): Partial<PlayerInput> | undefined {
  if (h.t < 0) return undefined;
  const t = h.t++;
  if (t > h.hold + 2) { h.t = -1; return {}; }
  return t === 0 ? { press0: h.el } : t > 1 && t < 2 + h.hold ? { buttons: h.button } : {};
}
export const begin = (h: Hands, el: number, button: number, hold: number): void => { h.t = 0; h.el = el; h.button = button; h.hold = hold; };

export const goTo = (w: World, i: number, x: number, y: number, slack = 0.15): Partial<PlayerInput> => {
  const dx = x - w.bodies.x[i], dy = y - w.bodies.y[i], d = Math.hypot(dx, dy);
  return d > slack ? { moveX: Math.round((dx / d) * 127), moveY: Math.round((dy / d) * 127) } : {};
};

/** u of solid floor west of seat i along the causeway's middle, up to 12. */
export function footing(w: World, i: number): number {
  let d = 0;
  while (d < 12 && !openWater(w, w.bodies.x[i] - d - 0.25, w.bodies.y[i])) d += 0.25;
  return d;
}

export type Way = 'place' | 'ring' | 'spray';
/** One tick of a wizard laying their own ice west over the gap. */
export function layInput(w: World, i: number, h: Hands, way: Way): Partial<PlayerInput> {
  const b = w.bodies, x = b.x[i], y = b.y[i], ahead = footing(w, i);
  const walk = ahead > 0.9 ? { moveX: -127, moveY: Math.round(Math.max(-1, Math.min(1, -y)) * 60) } : {};
  const aim = way === 'place' ? aimAt(w, i, x - ahead - 1.7, y) : way === 'ring' ? aimAt(w, i, x, y) : aimAt(w, i, x - 6, y);
  // (a spray is let go once it runs dry, and pressed again with the next rune)
  if (way === 'spray' && h.t > 30 && w.seats.phase[i] !== PHASE.channel) h.t = -1;
  const c = casting(h);
  if (c) return { ...walk, ...aim, ...c };
  if (x > GAP[1] && ahead < (way === 'spray' ? 3 : way === 'ring' ? 1.2 : 3) && rune(w, i, EL.cold) >= 1) begin(h, EL.cold, way === 'place' ? BTN.area : way === 'ring' ? BTN.weapon : BTN.force, way === 'spray' ? 400 : 6);
  return { ...walk, ...aim };
}

export interface Crossing { seconds: number; waited: number; longest: number; falls: number; casts: number; arrived: number[] }
/** The party over the gap from the causeway's end: the first lays, the others walk `behind[k]` u after them. */
export function cross(players: number, way: Way, behind: readonly number[] = [], limit = 25, spent = false): Crossing {
  const w = iceRoom(players, 'gap');
  if (spent) for (const el of [EL.life, EL.fire, EL.water]) w.seats.runes[el - 1] = 0; // straight out of a fight
  const h = hands(), out: Crossing = { seconds: -1, waited: 0, longest: 0, falls: 0, casts: 0, arrived: [] };
  put(w, 0, 1.6, 0);
  for (let i = 1; i < players; i++) put(w, i, 1.6 + (behind[i - 1] ?? 2 * i), 0);
  let still = 0; const wet = [0, 0, 0, 0];
  for (let t = 0; t < limit * 60; t++) {
    const by: Record<number, Partial<PlayerInput>> = { 0: onIslet(w, 0) ? goTo(w, 0, -22, 0) : layInput(w, 0, h, way) };
    for (let i = 1; i < players; i++) by[i] = goTo(w, i, onIslet(w, 0) ? -20 : w.bodies.x[0] + (behind[i - 1] ?? 2 * i), 0, 0.3);
    const x0 = w.bodies.x[0];
    if (h.t === 0) out.casts++;
    step(w, inputs(by));
    for (let i = 0; i < players; i++) { const n = w.ice!.wetT[i]; if (n && !wet[i]) out.falls++; wet[i] = n; if (onIslet(w, i) && !out.arrived[i]) out.arrived[i] = t / 60; }
    if (Math.abs(w.bodies.x[0] - x0) < 0.01 && !onIslet(w, 0)) { still++; out.waited += 1 / 60; out.longest = Math.max(out.longest, still / 60); } else still = 0;
    if (out.arrived.filter((v) => v !== undefined).length === players) { out.seconds = t / 60; break; }
  }
  return out;
}

export type Fight = 'blade' | 'water' | 'fire' | 'cold' | 'coldring';
/** The nearest goblin to seat i: [slot, distance]. */
export function foe(w: World, i: number, want: (t: number) => boolean = () => true): [number, number] | undefined {
  const b = w.bodies;
  let best: [number, number] | undefined;
  for (let t = MAX_SEATS; t < b.kind.length; t++) {
    if (b.kind[t] !== KIND.enemy || b.hp[t] <= 0 || !want(t)) continue;
    const d = Math.hypot(b.x[t] - b.x[i], b.y[t] - b.y[i]);
    if (!best || d < best[1]) best = [t, d];
  }
  return best;
}
/** One tick of a wizard who holds the quay with the blade, and one element beside it. */
export function fightInput(w: World, i: number, h: Hands, how: Fight): Partial<PlayerInput> {
  const b = w.bodies, near = foe(w, i), home = [17, (i - 1.5) * 3 + 1.5 + (icePhase(w) >= ICE_PHASE.crack ? 7 : 0)];
  const el = how === 'water' ? EL.water : how === 'fire' ? EL.fire : how === 'blade' ? 0 : EL.cold;
  const mark = near && (el ? foe(w, i, (t) => !b.frozen[t] && (how !== 'water' || b.chill[t] >= 0.3)) : undefined);
  const aim = h.t >= 0 && h.button === BTN.weapon ? aimAt(w, i, b.x[i], b.y[i]) : mark && h.t >= 0 ? aimAt(w, i, b.x[mark[0]], b.y[mark[0]]) : near ? aimAt(w, i, b.x[near[0]], b.y[near[0]]) : {};
  const c = casting(h);
  if (c) return { ...aim, ...c };
  if (b.hp[i] < 45 && rune(w, i, EL.life) >= 1) { begin(h, EL.life, BTN.self, 8); return {}; }
  if (!near) return goTo(w, i, home[0], home[1], 0.6);
  // a ring once two are close, a placed patch or a spray at whoever comes
  if (el && mark && rune(w, i, el) >= 1) {
    if (how === 'coldring' || how === 'fire') { let n = 0; for (let t = MAX_SEATS; t < b.kind.length; t++) if (b.kind[t] === KIND.enemy && b.hp[t] > 0 && !b.frozen[t] && Math.hypot(b.x[t] - b.x[i], b.y[t] - b.y[i]) < 3.8) n++; if (n >= 2) { begin(h, el, BTN.weapon, 6); return {}; } }
    else if (mark[1] < 9) { begin(h, el, BTN.area, 6); return {}; }
  }
  const strike = near[1] < 1.9 && w.clock[0] % 24 < 5 ? { buttons: BTN.force } : {};
  return { ...(near[1] < 9 && !openWater(w, b.x[near[0]], b.y[near[0]]) ? goTo(w, i, b.x[near[0]], b.y[near[0]], 1.3) : goTo(w, i, home[0], home[1], 0.6)), ...aim, ...strike };
}
/** Plays the fight under way with everybody the same: s it took (-1: not done), damage taken and times down. */
export function fight(w: World, players: number, how: Fight, done: (w: World) => boolean, limit = 120): { seconds: number; hurt: number; downs: number; froze: number; selfFroze: number } {
  const hs = Array.from({ length: players }, hands), out = { seconds: -1, hurt: 0, downs: 0, froze: 0, selfFroze: 0 };
  for (let t = 0; t < limit * 60; t++) {
    const hp = Array.from({ length: players }, (_, i) => w.bodies.hp[i]);
    step(w, inputs(Object.fromEntries(hs.map((h, i) => [i, fightInput(w, i, h, how)]))));
    for (let i = 0; i < players; i++) out.hurt += Math.max(0, hp[i] - w.bodies.hp[i]);
    for (const e of w.events) { if (e.kind === 'fizzle' && e.text === 'downed') out.downs++; if (e.kind === 'freeze') { if (e.who >= MAX_SEATS) out.froze++; else out.selfFroze++; } }
    if (done(w)) { out.seconds = t / 60; break; }
  }
  return out;
}
