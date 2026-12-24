// Scripted play of the opening's quarry (quarry.ts) for its tests and its measuring: real inputs from the checkpoint on.
import { ARCH, BTN, EL, KIND, MAX_SEATS, QS, QUARRY, QUARRY_PHASE, T, atEarthWell, bySlab, createWorld, hammerLift, markerOf, onSlab, quarryPhase, step, type PlayerInput, type World } from '../src';
import { aimAt, begin, casting, foe, goTo, hands, inputs, rune, type Hands } from './ice-play';

export const quarry = (players = 1, seed = 5): World => createWorld(seed, players, { room: 'opening', checkpoint: 'quarry' });
/** Seat or body i, u from the slab's middle. */
export const fromSlab = (w: World, i: number): [number, number] => { const [x, y] = bySlab(w, [0, 0]); return [w.bodies.x[i] - x, w.bodies.y[i] - y]; };
/** The party at the haul road's head, about to step on the floor. */
export function atMouth(players = 1, seed = 5): World {
  const w = quarry(players, seed), b = w.bodies;
  for (let i = 0; i < players; i++) [b.x[i], b.y[i]] = bySlab(w, [15.5 + (i >> 1) * 1.4, 16.4 + (i & 1) * 1.4]);
  return w;
}
export const s = (w: World, slot: keyof typeof QS): number => w.quarry!.state[QS[slot]];
/** s until the next blow. */
export const toBlow = (w: World): number => QUARRY.beat - s(w, 'beat') / T(1);

/** `hammer`: they lead the brutes over the slab and freeze them there; `cold`: Cold and Lightning wherever they are; `fire`: Fire and Lightning; `blade`: blows alone. */
export type How = 'hammer' | 'cold' | 'fire' | 'blade';
export function fightQuarry(w: World, i: number, h: Hands, how: How): Partial<PlayerInput> {
  const b = w.bodies, near = foe(w, i, (t) => w.quarry!.tag[t] > 0), brute = foe(w, i, (t) => b.arch[t] === ARCH.brute && w.quarry!.tag[t] > 0), [ax, ay] = bySlab(w, [0, 0]);
  const mark = h.t >= 0 && h.button === BTN.self ? undefined : brute && (!near || near[1] > 6) ? brute : near;
  const aim = mark ? aimAt(w, i, b.x[mark[0]], b.y[mark[0]]) : {}, up = Math.hypot(b.x[i] - ax, b.y[i] - ay) < QUARRY.slab + 0.4 && (toBlow(w) < 0.9 || hammerLift(w) < QUARRY.low);
  const off = (): Partial<PlayerInput> => { const d = Math.hypot(b.x[i] - ax, b.y[i] - ay) || 1; return goTo(w, i, ax + ((b.x[i] - ax) / d) * 5, ay + ((b.y[i] - ay) / d) * 5); };
  // friends keep out of each other's spells and off each other's heels
  let crowd = -1;
  for (let k = 0; k < MAX_SEATS; k++) if (k !== i && w.seats.active[k] && !b.downed[k] && Math.hypot(b.x[k] - b.x[i], b.y[k] - b.y[i]) < 3) crowd = k;
  const clear = (t: number): boolean => [0, 1, 2, 3].every((k) => !w.seats.active[k] || Math.hypot(b.x[k] - b.x[t], b.y[k] - b.y[t]) > (k === i ? 2.7 : 3.2));
  // a whole rune on a brute who is far enough off, a quick one otherwise
  const full = (t: number): number => (b.arch[t] === ARCH.brute && (b.frozen[t] || onSlab(w, t) || Math.hypot(b.x[t] - b.x[i], b.y[t] - b.y[i]) > 5) ? 24 : 6);
  const c = casting(h);
  if (c) return { ...(up ? off() : {}), ...aim, ...c };
  if (up) return off();
  if (b.hp[i] < 50 && rune(w, i, EL.life) >= 1) { begin(h, EL.life, BTN.self, 8); return {}; }
  if (!near) return quarryPhase(w) === QUARRY_PHASE.fight ? goTo(w, i, ax + (i - 1.5) * 1.6, ay + 6, 0.5) : {};
  // nobody stays in a brute's reach: they go round him, toward the floor's middle, or toward the far side of the slab so that he comes over it
  if (brute && !b.frozen[brute[0]] && brute[1] < 4.6) {
    const t = brute[0], dx = b.x[i] - b.x[t], dy = b.y[i] - b.y[t], d = Math.hypot(dx, dy) || 1, sx = ax - b.x[t], sy = ay - b.y[t], sd = Math.hypot(sx, sy) || 1;
    const mx = (how === 'hammer' ? ax + (sx / sd) * 5 : ax) - b.x[i], my = (how === 'hammer' ? ay + (sy / sd) * 5 : ay + 8) - b.y[i], m = Math.max(4, Math.hypot(mx, my));
    return { ...goTo(w, i, b.x[i] + (dx / d) * 2 + (mx / m) * 2.4, b.y[i] + (dy / d) * 2 + (my / m) * 2.4), ...(near[1] < 1.9 ? aimAt(w, i, b.x[near[0]], b.y[near[0]]) : aim), ...(near[1] < 1.9 && near[0] !== t && w.clock[0] % 24 < 5 ? { buttons: BTN.force } : {}) };
  }
  if (near[1] < 1.9 && w.clock[0] % 24 < 5) return { ...aimAt(w, i, b.x[near[0]], b.y[near[0]]), buttons: BTN.force };
  if (crowd >= 0 && crowd < i && h.t < 0 && w.clock[0] % 60 < 30) return goTo(w, i, 2 * b.x[i] - b.x[crowd] + 0.1, 2 * b.y[i] - b.y[crowd]);
  const t = mark![0];
  if ((how === 'cold' || how === 'hammer') && mark![1] < 9 && clear(t)) {
    if (!b.wet[t] && !b.frozen[t] && rune(w, i, EL.water) >= 1) { begin(h, EL.water, BTN.area, full(t)); return aim; }
    if (rune(w, i, EL.lightning) >= 1 && (b.wet[t] || b.frozen[t]) && !(how === 'hammer' && onSlab(w, t))) { begin(h, EL.lightning, BTN.area, 6); return aim; }
    if (b.wet[t] && rune(w, i, EL.cold) >= 1) { begin(h, EL.cold, BTN.area, full(t)); return aim; }
  }
  if (how === 'fire' && mark![1] < 9 && clear(t)) for (const el of [EL.fire, EL.lightning]) if (rune(w, i, el) >= 1) { begin(h, el, BTN.area, 6); return aim; }
  if (b.arch[t] === ARCH.brute && how !== 'blade' && mark![1] < 7) return aim;
  return { ...goTo(w, i, b.x[t], b.y[t], 1.3), ...aim };
}
export interface Told { seconds: number; hurt: number; downs: number; crushed: number; floored: number; retries: number }
/** From the head of the haul road until nobody is left. s from the first step on the floor, damage and times down between them, brutes and goblins that the slab killed, times a wizard was floored by a blow. */
export function clearQuarry(players: number, how: How, seed = 5, limit = 150): Told {
  const w = atMouth(players, seed), b = w.bodies, hs = Array.from({ length: players }, hands), out: Told = { seconds: -1, hurt: 0, downs: 0, crushed: 0, floored: 0, retries: 0 };
  let blows = 0;
  for (let t = 0; t < limit * 60; t++) {
    const hp = hs.map((_, i) => b.hp[i]), was = quarryPhase(w);
    step(w, inputs(Object.fromEntries(hs.map((h, i) => [i, quarryPhase(w) <= QUARRY_PHASE.met ? goTo(w, i, ...bySlab(w, [6 + (i & 1) * 1.6, 11 + (i >> 1) * 1.6])) : fightQuarry(w, i, h, how)]))));
    hs.forEach((_, i) => { out.hurt += Math.max(0, hp[i] - Math.max(0, b.hp[i])); });
    for (const e of w.events) if (e.kind === 'fizzle' && e.text === 'downed') out.downs++;
    if (s(w, 'blows') !== blows) { blows = s(w, 'blows'); hs.forEach((_, i) => { if (b.down[i] >= T(QUARRY.floors) - 1) out.floored++; }); for (const e of w.events) if (e.kind === 'hit' && e.src === -1 && e.look === EL.earth && e.who >= MAX_SEATS && b.hp[e.who] <= 0) out.crushed++; }
    if (was === QUARRY_PHASE.fight && quarryPhase(w) === QUARRY_PHASE.met) out.retries++;
    if (quarryPhase(w) === QUARRY_PHASE.clear) { out.seconds = Math.round(s(w, 'seen') / 6) / 10; if (s(w, 'seen') >= T(60)) out.seconds = Math.round(t / 6) / 10; break; }
  }
  out.hurt = Math.round(out.hurt);
  return out;
}
/** One tick of a wizard who walks to the well and holds X there. */
export function mendInput(w: World, i: number): Partial<PlayerInput> {
  const { x, y } = markerOf(w.def, 'earth-well')!;
  return Math.hypot(w.bodies.x[i] - x, w.bodies.y[i] - y - 3.8) > 0.5 && !atEarthWell(w, i) ? goTo(w, i, x, y + 3.8, 0.3) : { buttons: BTN.use };
}
export const aliveFoes = (w: World): number => { let n = 0; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.quarry!.tag[i] && w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0) n++; return n; };
