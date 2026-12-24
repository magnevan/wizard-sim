// Scripted play of the opening's harbor (harbor.ts) for its tests and its measuring: real inputs from the checkpoint on.
import { BTN, EL, BAY, ICE_PHASE, IS, LAMP_PHASE, LS, MAX_SEATS, PHASE, T, byStore, createWorld, freezeRound, harborPhase, isWet, inBox, openWater, step, type PlayerInput, type World } from '../src';
import { aimAt, begin, casting, fightInput, foe, goTo, hands, inputs, rune, type Fight, type Hands, type Walk } from './ice-play';

/** At the stair's foot, the look round over (unless `look`). */
export const harbor = (players = 1, seed = 5, look = false): World => { const w = createWorld(seed, players, { room: 'opening', checkpoint: 'harbor' }); if (!look) w.ice!.state[IS.look] = T(BAY.look); return w; };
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

/** The ice's last job done: at the causeway's broken end with Cold and the bay open, `n` of them. */
export const gap = (n = 1): World => createWorld(5, n, { room: 'opening', checkpoint: 'lighthouse' });
/** The gap's ends, the causeway's middle line, and the way over north of the piers' feet, u from the crystal. */
export const GAP_X = [-19, -39] as const, ROAD_Y = 55, LANE_Y = 51.4;
export const onRock = (w: World, i: number): boolean => { const [x, y] = from(w, i); return inBox(BAY.rock, x, y) && x < GAP_X[1] - 0.6 && !openWater(w, w.bodies.x[i], w.bodies.y[i]); };
export type Lay = 'place' | 'ring' | 'spray';
/** One tick of a wizard who lays their own ice west along the broken causeway's line. */
function layWest(w: World, i: number, h: Hands, way: Lay): Partial<PlayerInput> {
  const b = w.bodies, [x, y] = from(w, i), line = byStore(w, [0, LANE_Y])[1];
  let ahead = 0;
  while (ahead < 12 && !openWater(w, b.x[i] - ahead - 0.25, b.y[i])) ahead += 0.25;
  const walk = ahead > 0.9 ? { moveX: -127, moveY: Math.round(Math.max(-1, Math.min(1, line - b.y[i])) * 60) } : {};
  const aim = way === 'ring' ? aimAt(w, i, b.x[i], b.y[i]) : way === 'place' ? aimAt(w, i, b.x[i] - ahead - 1.7, line) : aimAt(w, i, b.x[i] - 6, line);
  if (way === 'spray' && h.t > 30 && w.seats.phase[i] !== PHASE.channel) h.t = -1;
  const c = casting(h);
  if (c) return { ...walk, ...aim, ...c };
  if (x > GAP_X[1] && y > 48 && ahead < (way === 'ring' ? 1.2 : 3) && rune(w, i, EL.cold) >= 1) begin(h, EL.cold, way === 'place' ? BTN.area : way === 'ring' ? BTN.weapon : BTN.force, way === 'spray' ? 400 : 6);
  return { ...walk, ...aim };
}
export interface Over { seconds: number; falls: number; longest: number; casts: number; arrived: number[] }
/** The party over the gap: the first lays the way, the others follow `behind[k]` u after. */
export function crossGap(n: number, way: Lay, behind: readonly number[] = [], limit = 40, spent = false): Over {
  const w = gap(n), h = hands(), out: Over = { seconds: -1, falls: 0, longest: 0, casts: 0, arrived: [] }, [x0, y0] = byStore(w, [GAP_X[0] + 1.4, LANE_Y]), b = w.bodies, wet = [0, 0, 0, 0], road = byStore(w, [0, ROAD_Y])[1];
  if (spent) for (const el of [EL.life, EL.fire, EL.water]) w.seats.runes[el - 1] = 0;
  w.lamp!.state[LS.phase] = LAMP_PHASE.dark; // (the way over alone, without the lightning beyond it)
  for (let i = 0; i < n; i++) { b.x[i] = x0 + (i ? behind[i - 1] : 0); b.y[i] = i ? road : y0; }
  let still = 0;
  for (let t = 0; t < limit * 60; t++) {
    const x = b.x[0], rest = byStore(w, [-50, LANE_Y]);
    if (h.t === 0) out.casts++;
    step(w, inputs(Object.fromEntries(Array.from({ length: n }, (_, i) => [i, onRock(w, i) ? goTo(w, i, rest[0] - i * 2, rest[1]) : !i ? layWest(w, 0, h, way) : goTo(w, i, onRock(w, 0) ? rest[0] : x + behind[i - 1], from(w, i)[0] > GAP_X[0] + 2.4 ? road : y0, 0.3)]))));
    for (let i = 0; i < n; i++) { const d = w.ice!.wetT[i]; if (d && !wet[i]) out.falls++; wet[i] = d; if (onRock(w, i)) out.arrived[i] ??= t / 60; }
    still = Math.abs(b.x[0] - x) < 0.01 && !onRock(w, 0) ? still + 1 : 0; out.longest = Math.max(out.longest, still / 60);
    if (out.arrived.filter((v) => v !== undefined).length === n) { out.seconds = t / 60; break; }
  }
  return out;
}

export type Climb = 'careless' | 'warded' | 'shielded' | 'rim' | 'dried';
/** Where the lighthouse's well is worked from, u from the crystal. */
export const BY_LAMP: readonly [number, number] = [-74.5, 53];
export interface Climbed { seconds: number; thrown: number; stung: number; falls: number; hp: number; longest: number; top: number[] }
/**
 * The party over the gap (on ice that is laid for them) and up to the lighthouse, `n` of them 2 u apart: straight up the old
 * road, with a ward on themselves (Water's or plain Shield), by the rock's dry south rim, or drying themselves with Fire when wet.
 * Seconds from the first one's step ashore until everybody is at the well; `longest`: s that anybody took from their own.
 */
export function climb(n: number, how: Climb, seed = 0, limit = 60): Climbed {
  const w = gap(n), b = w.bodies, hs = Array.from({ length: n }, hands), out: Climbed = { seconds: -1, thrown: 0, stung: 0, falls: 0, hp: 100, longest: 0, top: [] }, on: number[] = [], wet = [0, 0, 0, 0], raised = [0, 0, 0, 0];
  for (let t = 0; t < seed; t++) step(w, inputs({}));
  for (let i = 0; i < n; i++) { [b.x[i], b.y[i]] = byStore(w, [-22 + i * 2, LANE_Y]); }
  let first = -1;
  for (let t = 0; t < limit * 60; t++) {
    const by: Record<number, Partial<PlayerInput>> = {};
    for (let i = 0; i < n; i++) {
      const [x, y] = from(w, i);
      if (x < -20 && x > -40) freezeRound(w, b.x[i], b.y[i], 2);
      const there = Math.hypot(x - BY_LAMP[0], y - BY_LAMP[1]) < 1.6 + i * 0.8;
      if (on[i] === undefined && x < -41) { on[i] = t; if (first < 0) first = t; }
      if (there) out.top[i] ??= (t - on[i]) / 60;
      const way: [number, number] = x > -37 ? [-38, LANE_Y] : x > -42 && how !== 'rim' ? [-43, 55] : how === 'rim' && x > -57 ? (x > -44 ? [-45, 58.6] : [-58, 58]) : x > -62 ? [-63, 55.5] : [...BY_LAMP];
      const go = there ? {} : goTo(w, i, ...byStore(w, way), 0.3), c = casting(hs[i]);
      by[i] = { ...go, ...c, ...(how === 'warded' && c?.press0 ? { press1: EL.shield } : {}) };
      if (c) continue;
      if (how === 'warded' && !raised[i] && x < -24) { raised[i] = 1; begin(hs[i], EL.water, BTN.self, 6); }
      if (how === 'shielded' && !raised[i] && x < -24) { raised[i] = 1; begin(hs[i], EL.shield, BTN.self, 6); }
      if (how === 'dried' && x < -41 && isWet(w, i) && rune(w, i, EL.fire) >= 1) begin(hs[i], EL.fire, BTN.self, 6);
    }
    step(w, inputs(by));
    for (const e of w.events) if (e.kind === 'hit' && e.look === EL.lightning && e.who >= 0 && e.who < n) { if (b.down[e.who]) out.thrown++; else out.stung++; }
    for (let i = 0; i < n; i++) { const d = w.ice!.wetT[i]; if (d && !wet[i]) out.falls++; wet[i] = d; out.hp = Math.min(out.hp, b.hp[i]); }
    if (out.top.filter((v) => v !== undefined).length === n) { out.seconds = (t - first) / 60; break; }
  }
  out.longest = Math.max(...out.top.map((v) => v ?? Infinity));
  return out;
}
