// Scripted play of the opening's harbor (harbor.ts) for its tests and its measuring: real inputs from the checkpoint on.
import { BTN, EL, HARBOR, ICE_PHASE, IS, MAX_SEATS, PHASE, byStore, createWorld, harborPhase, step, type PlayerInput, type World } from '../src';
import { aimAt, begin, casting, fightInput, foe, goTo, hands, inputs, rune, type Fight, type Hands, type Walk } from './ice-play';

export const harbor = (players = 1, seed = 5): World => createWorld(seed, players, { room: 'opening', checkpoint: 'harbor' });
/** Seat i, u from the crystal. */
export const from = (w: World, i: number): [number, number] => { const [x, y] = byStore(w, [0, 0]); return [w.bodies.x[i] - x, w.bodies.y[i] - y]; };

/** Is a friend of seat i's where Water on body t would soak them too? */
const beside = (w: World, i: number, t: number): boolean => [0, 1, 2, 3].some((s) => s !== i && w.seats.active[s] && Math.hypot(w.bodies.x[s] - w.bodies.x[t], w.bodies.y[s] - w.bodies.y[t]) < 2.4);

/** One tick of a wizard on the way from the stair's foot to the store's door, and calming it: they freeze what is in their way, fight all of it, or just run. */
export function upInput(w: World, i: number, h: Hands, how: Walk): Partial<PlayerInput> {
  const b = w.bodies, st = w.ice!.state, up = foe(w, i, (t) => !b.frozen[t] && w.ice!.ours[t] > 0), [x, y] = from(w, i);
  // off the stair's foot first, then up the quay
  // (friends keep a few u apart until the door)
  const n = w.seats.active.reduce((a, v) => a + v, 0), lane = (i - (n - 1) / 2) * 3.4;
  const at = byStore(w, x > 9 && y < 47 ? [5, 47] : y > 15 ? [lane, y - 4] : [(i - (n - 1) / 2) * 1.1, 5.2]), there = y < 7;
  const el = h.t >= 0 || w.seats.phase[i] !== PHASE.idle ? h.el : 0;
  const aim = el === EL.fire && there ? aimAt(w, i, ...byStore(w, [0, 1])) : el === EL.life ? {} : up ? aimAt(w, i, b.x[up[0]], b.y[up[0]]) : {};
  const go = there ? {} : goTo(w, i, at[0], at[1], 0.4), fights = (how === 'blade' || how === 'fire') && up && up[1] < 8;
  const c = casting(h);
  if (c) return { ...(fights ? {} : go), ...aim, ...c };
  if (b.hp[i] < b.maxHp[i] * 0.45 && rune(w, i, EL.life) >= 1) { begin(h, EL.life, BTN.self, 8); return go; }
  if (how === 'freeze' && up && up[1] < 9 && up[1] > 2.4 && rune(w, i, EL.water) >= 1 && (b.chill[up[0]] >= 0.3 || st[IS.gust] < 90) && !b.wet[up[0]] && !beside(w, i, up[0])) { begin(h, EL.water, BTN.area, 6); return go; }
  if (how === 'fire' && up && up[1] < 8 && up[1] > 1.5 && rune(w, i, EL.fire) >= 1) { begin(h, EL.fire, BTN.area, 6); return go; }
  if (there && !fights && !st[IS.warmT] && rune(w, i, EL.fire) >= 1) { begin(h, EL.fire, BTN.area, 6); return {}; }
  const strike = up && how !== 'run' && up[1] < 1.9 && w.clock[0] % 24 < 5 ? { buttons: BTN.force } : {};
  if (fights) return { ...goTo(w, i, b.x[up[0]], b.y[up[0]], 1.3), ...aim, ...strike };
  return { ...go, ...aim, ...strike };
}

export interface Told { seconds: number; hurt: number; downs: number; froze: number; selfFroze: number; came: number; door: number; most: number }
/** Everybody the same way until `done`: s it took (-1: not done), damage and times down between them, goblins and wizards frozen, goblins that came, s until the first was at the door, and the most that were out at once. */
export function play(w: World, players: number, how: (i: number, h: Hands) => Partial<PlayerInput>, done: (w: World) => boolean, limit = 90, each?: (t: number) => void): Told {
  const hs = Array.from({ length: players }, hands), out: Told = { seconds: -1, hurt: 0, downs: 0, froze: 0, selfFroze: 0, came: 0, door: -1, most: 0 }, b = w.bodies;
  for (let t = 0; t < limit * 60; t++) {
    const hp = hs.map((_, i) => b.hp[i]);
    step(w, inputs(Object.fromEntries(hs.map((h, i) => [i, how(i, h)]))));
    hs.forEach((_, i) => { out.hurt += Math.max(0, hp[i] - Math.max(0, b.hp[i])); if (out.door < 0 && from(w, i)[1] < 10) out.door = t / 60; });
    for (const e of w.events) { if (e.kind === 'fizzle' && e.text === 'downed') out.downs++; if (e.kind === 'freeze') { if (e.who >= MAX_SEATS) out.froze++; else out.selfFroze++; } }
    let n = 0; for (let i = MAX_SEATS; i < b.kind.length; i++) if (w.ice!.ours[i] && b.kind[i] && b.hp[i] > 0) n++;
    out.most = Math.max(out.most, n);
    each?.(t);
    if (done(w)) { out.seconds = t / 60; break; }
  }
  out.came = w.ice!.state[IS.came];
  return out;
}
export const walkUp = (w: World, players: number, how: Walk, limit = 90, each?: (t: number) => void): Told => play(w, players, (i, h) => upInput(w, i, h, how), () => harborPhase(w) !== ICE_PHASE.quay, limit, each);
/** The store calm, everybody by its door with full health: Cold comes, somebody casts it, and they hold the quay by the north steps till nobody is left. */
export function calmed(players = 1, seed = 5): World {
  const w = harbor(players, seed), b = w.bodies;
  step(w, inputs({}));
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (w.ice!.ours[i]) b.kind[i] = 0; // (as if everybody before had been seen to)
  w.ice!.state[IS.woke] = 1; w.ice!.state[IS.heat] = 3;
  for (let i = 0; i < players; i++) [b.x[i], b.y[i]] = byStore(w, [-1.5 + i, 11 + (i & 1)]);
  return w;
}
export const holdQuay = (w: World, players: number, how: Fight, limit = 120, each?: (t: number) => void): Told => play(w, players, (i, h) => {
  const post = byStore(w, [-5, 19 + (i - (players - 1) / 2) * 3]);
  if (harborPhase(w) === ICE_PHASE.store && w.party!.pools[EL.cold - 1]) { const c = casting(h); if (c) return { ...c, ...aimAt(w, i, post[0] - 5, post[1]) }; if (i || w.ice!.state[IS.cast]) return {}; begin(h, EL.cold, BTN.area, 6); return {}; }
  return harborPhase(w) < ICE_PHASE.swim ? { ...goTo(w, i, post[0], post[1], 0.6), ...casting(h) } : fightInput(w, i, h, how, post);
}, () => harborPhase(w) === ICE_PHASE.over, limit, each);
