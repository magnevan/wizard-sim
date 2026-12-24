// Scripted play of the opening's harbor (harbor.ts) for its tests and its measuring: real inputs from the checkpoint on.
import { rides } from '../src/floes';
import { AI, ARCH, BTN, EL, BAY, FL, FLOES, FLOE_PHASE, ICE_PHASE, IS, LAMP_PHASE, LS, MAX_SEATS, PHASE, QUEUE_MAX, T, byStore, createWorld, floeSize, freezeRound, harborPhase, isWet, inBox, openWater, step, type PlayerInput, type World } from '../src';
import { aimAt, begin, casting, fightInput, foe, goTo, hands, inputs, rune, type Fight, type Hands, type Walk } from './ice-play';

/** At the stair's foot, the look round over (unless `look`). */
export const harbor = (players = 1, seed = 5, look = false): World => { const w = createWorld(seed, players, { room: 'opening', checkpoint: 'harbor' }); if (!look) w.ice!.state[IS.look] = T(BAY.look); return w; };
/** Seat i, u from the crystal. */
export const from = (w: World, i: number): [number, number] => { const [x, y] = byStore(w, [0, 0]); return [w.bodies.x[i] - x, w.bodies.y[i] - y]; };

/** Is a friend of seat i's where a spell placed on body t would hit them too? */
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
  // (a Fire still in hand, from a cast that a friend's came before or a blow broke off, goes first: with one in everybody's hand nobody has another)
  if (there && !fights && !st[IS.warmT] && w.seats.queueLen[i]) { begin(h, EL.fire, BTN.area, 6); h.t = 1; return {}; }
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

export type Last = 'lightning' | 'coldlightning' | 'fire' | 'blade' | 'water';
/** The nearest goblin ashore or swimming, not one out on a floe. */
const landed = (w: World, i: number, want: (t: number) => boolean = () => true): [number, number] | undefined => foe(w, i, (t) => w.ice!.ours[t] === 3 && want(t));
const packed = (w: World, i: number, r: number, want: (t: number) => boolean = () => true): number => { let n = 0; for (let t = MAX_SEATS; t < w.bodies.kind.length; t++) if (w.ice!.ours[t] === 3 && w.bodies.kind[t] && w.bodies.hp[t] > 0 && want(t) && Math.hypot(w.bodies.x[t] - w.bodies.x[i], w.bodies.y[t] - w.bodies.y[i]) < r) n++; return n; };
/** One tick of a wizard in the last fight on the quay: they meet each landing with one element and the blade, and Life when low. */
export function lastInput(w: World, i: number, n: number, h: Hands, how: Last): Partial<PlayerInput> {
  const b = w.bodies, near = landed(w, i), up = landed(w, i, (t) => !b.frozen[t]), st = w.floes!.state, k = [0, 1, 2].findIndex((j) => !st[FL.in + j]);
  const home = byStore(w, [-3, FLOES.lands[k < 0 ? 2 : k].ashore[1] + (i - (n - 1) / 2) * 3]);
  const mark = up ?? near, aim = h.button === BTN.weapon || !mark ? {} : aimAt(w, i, b.x[mark[0]], b.y[mark[0]]), c = casting(h);
  if (c) return { ...aim, ...c };
  // (runes still in hand from a cast that a blow broke off go first)
  if (w.seats.queueLen[i]) { begin(h, 0, w.seats.queue[i * QUEUE_MAX] === EL.life ? BTN.self : BTN.area, 6); h.t = 1; return {}; }
  if (b.hp[i] < 45 && rune(w, i, EL.life) >= 1) { begin(h, EL.life, BTN.self, 8); return {}; }
  if (!near || near[1] > 11) return goTo(w, i, home[0], home[1], 0.6);
  const main = how === 'fire' ? EL.fire : how === 'water' ? EL.water : how === 'blade' ? 0 : EL.lightning;
  const cold = how === 'coldlightning' && rune(w, i, EL.cold) >= 1 && packed(w, i, 9, (t) => !b.frozen[t] && isWet(w, t)) >= 2;
  const el = cold ? EL.cold : main && rune(w, i, main) >= 1 ? main : 0;
  // (a brute is hit from out of its reach, and with the blade only while it gathers itself after a slam)
  const big = landed(w, i, (t) => b.arch[t] === ARCH.brute && !b.frozen[t]);
  if (big && big[1] < (b.ai[big[0]] === AI.cooldown ? 0 : 5.5)) {
    const dx = b.x[i] - b.x[big[0]], dy = b.y[i] - b.y[big[0]], [px, py] = byStore(w, [-1, 26]), away = Math.hypot(b.x[i] - px, b.y[i] - py) > 9 ? [px - b.x[i], py - b.y[i]] : [dx, dy];
    if (el && b.ai[big[0]] !== AI.windup) { begin(h, el, BTN.area, 6); return {}; }
    // away from it, round it once it is between them and the open quay
    const d = Math.hypot(away[0], away[1]) || 1, side = away[0] * dx + away[1] * dy < 0 ? 1 : 0;
    return { moveX: Math.round(((side ? -dy / big[1] : away[0] / d)) * 127), moveY: Math.round(((side ? dx / big[1] : away[1] / d)) * 127), ...aim };
  }
  if (el && mark && mark[1] < 9 && !beside(w, i, mark[0])) { const ring = packed(w, i, 3.6) >= 3; begin(h, el, ring ? BTN.weapon : BTN.area, 6); return {}; }
  const strike = near[1] < 1.9 + b.r[near[0]] - 0.3 && w.clock[0] % 24 < 5 ? { buttons: BTN.force } : {};
  return { ...goTo(w, i, b.x[near[0]], b.y[near[0]], 1 + b.r[near[0]]), ...aim, ...strike };
}
/** Goblins on the floes, the wizards with one rune of everything already back on the quay's south end. */
export function floes(n = 1, seed = 5): World {
  const w = createWorld(seed, n, { room: 'opening', checkpoint: 'floes' }), b = w.bodies;
  w.lamp!.state[LS.cast] = 1;
  for (let i = 0; i < n; i++) [b.x[i], b.y[i]] = byStore(w, [-3 + i * 1.5, 48]);
  return w;
}
/** Out to them on ice of their own (`out`); the same but home to the quay for the brute's landing (`home`); or only so far that the ice doesn't touch, and Lightning's stream from there (`short`). */
export type Goes = 'out' | 'home' | 'short';
/** The same, but nobody walks off the ice by themselves. */
const dryShod = (w: World, i: number, p: Partial<PlayerInput>): Partial<PlayerInput> => {
  const mx = p.moveX ?? 0, my = p.moveY ?? 0, d = Math.hypot(mx, my), b = w.bodies;
  return d && !openWater(w, b.x[i], b.y[i]) && openWater(w, b.x[i] + (mx / d) * 0.7, b.y[i] + (my / d) * 0.7) ? { ...p, moveX: 0, moveY: 0 } : p;
};
/** One tick over the bay towards (tx, ty) and to `stop` u from it: the one furthest on lays the ice in rings round them (whoever stands on ground they are freezing is chilled by it), the others come 1.8 u behind each. */
function overIce(w: World, i: number, h: Hands, tx: number, ty: number, stop: number): Partial<PlayerInput> {
  const b = w.bodies, dx = tx - b.x[i], dy = ty - b.y[i], d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, off = (s: number): number => Math.hypot(b.x[s] - tx, b.y[s] - ty), up = [0, 1, 2, 3].filter((s) => w.seats.active[s] && !b.downed[s]).sort((p, q) => off(p) - off(q) || p - q), at = up.indexOf(i);
  if (d < stop) return {};
  let ahead = 0;
  while (ahead < 8 && !openWater(w, b.x[i] + ux * (ahead + 0.25), b.y[i] + uy * (ahead + 0.25))) ahead += 0.25;
  if (!at && ahead < 1.2 && rune(w, i, EL.cold) >= 1) { begin(h, EL.cold, BTN.weapon, 6); return {}; }
  return !at || d > off(up[0]) + 1.8 * at ? dryShod(w, i, { moveX: Math.round(ux * 127), moveY: Math.round(uy * 127) }) : {};
}
/** One tick of a wizard who doesn't wait for the landings: over ice of their own from the quay to the nearest floe with somebody on it. Whoever comes at them they fight as on the quay. */
export function outInput(w: World, i: number, n: number, h: Hands, how: Last, goes: Goes): Partial<PlayerInput> {
  const b = w.bodies, f = w.floes!, near = landed(w, i), aboard = foe(w, i, (t) => rides(w, t) && f.on[t] > 0 && (goes !== 'home' || f.on[t] < 3) && !f.state[FL.in + f.on[t] - 1]);
  const [ox, oy] = byStore(w, [0, 0]), [x, y] = from(w, i);
  // (off the stair's foot first, where a party that was down begins again)
  if (x > 9 && h.t < 0) return goTo(w, i, ox + 5, oy + 48, 0.5);
  if (w.seats.queueLen[i] || (near && near[1] < 11)) return dryShod(w, i, lastInput(w, i, n, h, how));
  if (!aboard && x > -12) return lastInput(w, i, n, h, how);
  const c = casting(h);
  // (home round the fishing boat, which lies between the two northern landings)
  if (!aboard) return c ?? (x > -13 || Math.abs(y - 27) > 4 ? overIce(w, i, h, ox - 9, oy + y, 0.5) : overIce(w, i, h, ox + x, oy + (y < 27 ? 21 : 33), 0.5));
  const k = f.on[aboard[0]] - 1, fx = ox + f.at[k * 2], fy = oy + f.at[k * 2 + 1], stop = floeSize(w, k) + (goes === 'short' ? 5 : 1.6), d = Math.hypot(fx - b.x[i], fy - b.y[i]);
  if (c) return { ...(h.button === BTN.self || h.button === BTN.weapon ? {} : aimAt(w, i, b.x[aboard[0]], b.y[aboard[0]])), ...c };
  if (b.hp[i] < 45 && rune(w, i, EL.life) >= 1) { begin(h, EL.life, BTN.self, 8); return {}; }
  // along the quay first, to where the way out is shortest
  if (x > -11 && (Math.abs(fy - b.y[i]) > 1.5 || d > 26)) return goTo(w, i, ox - (Math.abs(oy + FLOES.lands[k].ashore[1] - b.y[i]) > 1.5 ? 5 : 9), oy + FLOES.lands[k].ashore[1], 0.5);
  if (d < stop + (goes === 'short' ? 1.5 : 3) && rune(w, i, EL.lightning) >= 1) { begin(h, EL.lightning, goes === 'short' ? BTN.force : BTN.area, goes === 'short' ? 60 : 6); return {}; }
  return d > 26 ? {} : overIce(w, i, h, fx, fy, stop);
}
export interface LastTold { seconds: number; hurt: number; downs: number; soaked: number; came: number; /** s from the start, with everybody on the quay as the floes set out, and falls into the water. */ since: number; falls: number }
/** The last fight, from the first landing on: s until nobody is left (-1: not done), health lost and times down, and how many came ashore, and soaked. */
export function lastFight(n: number, how: Last, seed = 5, limit = 150, goes?: Goes): LastTold {
  const w = floes(n, seed), out: LastTold = { seconds: -1, hurt: 0, downs: 0, soaked: 0, came: 0, since: -1, falls: 0 }, wet = [0, 0, 0, 0], hs = Array.from({ length: n }, hands), b = w.bodies, seen = new Map<number, number>();
  let from0 = -1;
  for (let t = 0; t < limit * 60; t++) {
    const hp = hs.map((_, i) => b.hp[i]);
    step(w, inputs(Object.fromEntries(hs.map((h, i) => [i, goes ? outInput(w, i, n, h, how, goes) : lastInput(w, i, n, h, how)]))));
    hs.forEach((_, i) => { out.hurt += Math.max(0, hp[i] - Math.max(0, b.hp[i])); });
    for (const e of w.events) if (e.kind === 'fizzle' && e.text === 'downed') out.downs++;
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] && w.ice!.ours[i] === 3 && b.hp[i] > 0) {
      if (!seen.has(i)) { seen.set(i, 0); out.came++; if (from0 < 0) from0 = t; }
      if (isWet(w, i) && !seen.get(i)) { seen.set(i, 1); out.soaked++; }
    }
    if (w.floes!.state[FL.phase] === FLOE_PHASE.won) { out.seconds = (t - from0) / 60; out.since = t / 60; break; }
    for (let i = 0; i < n; i++) { const d = w.ice!.wetT[i]; if (d && !wet[i]) out.falls++; wet[i] = d; }
  }
  return out;
}

/** The way back: from the lighthouse, `n` of them and the first laying the ice in rings round them, until each stands on the quay's landing; s until each is there, and falls into the water. */
export function backOver(n: number, limit = 60): { arrived: number[]; falls: number } {
  const w = createWorld(5, n, { room: 'opening', checkpoint: 'floes' }), b = w.bodies, h = hands(), out = { arrived: [] as number[], falls: 0 }, wet = [0, 0, 0, 0];
  w.lamp!.state[LS.cast] = 1;
  for (let t = 0; t < limit * 60 && out.arrived.filter((v) => v !== undefined).length < n; t++) {
    const by: Record<number, Partial<PlayerInput>> = {};
    for (let i = 0; i < n; i++) {
      const [x, y] = from(w, i), to: [number, number] = x < -64 ? [-63, 55.5] : x < -44 ? [-42.5, LANE_Y + 0.6] : [-15, x > -22 ? 55 : LANE_Y];
      if (x > -18.6 && y > 51) out.arrived[i] ??= t / 60;
      if (out.arrived[i] !== undefined) { by[i] = goTo(w, i, ...byStore(w, [-12, 55]), 1); continue; }
      by[i] = goTo(w, i, ...byStore(w, to), 0.3);
      if (i) { if (x > -44 && from(w, 0)[0] - x < 2 * i && out.arrived[0] === undefined) by[i] = {}; continue; }
      if (x < -44) continue;
      let ahead = 0;
      while (ahead < 12 && !openWater(w, b.x[0] + ahead + 0.25, b.y[0])) ahead += 0.25;
      if (ahead <= 0.9) by[0] = {};
      const c = casting(h);
      if (c) by[0] = { ...by[0], ...c };
      else if (x < GAP_X[0] && ahead < 1.2 && rune(w, 0, EL.cold) >= 1) begin(h, EL.cold, BTN.weapon, 6);
    }
    step(w, inputs(by));
    for (let i = 0; i < n; i++) { const d = w.ice!.wetT[i]; if (d && !wet[i]) out.falls++; wet[i] = d; }
  }
  return out;
}
