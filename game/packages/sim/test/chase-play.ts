// Scripted play of the walk from the main gate to the quay's foot (court-chase.ts), for its tests and its measuring: real inputs along the usual road.
import { AI, BTN, DOCK, EL, KIND, MAX_SEATS, T, chaseNear, chaseOver, chases, createWorld, gateWide, harborBody, spokenIn, step, type PlayerInput, type World } from '../src';
import { routeAt } from '../src/guide';
import { beside, harborWay } from '../src/harbor-folk';
import { aimAt, begin, casting, foe, goTo, hands, inputs, put, rune, type Hands } from './ice-play';

/** `n` wizards past the gate, on the road before the courtyard, with everything they have by then. */
export function pastGate(n = 1, seed = 5): World {
  const w = createWorld(seed, n, { room: 'opening', checkpoint: 'gate' });
  gateWide(w);
  for (let i = 0; i < n; i++) put(w, i, 30 + (i >> 1) * 1.5, 19.4 + (i & 1) * 1.4);
  return w;
}
export type Way = 'water' | 'fire' | 'blade' | 'run';
export const hunter = (w: World, t: number): boolean => w.chase!.tag[t] > 0 && !chases(w, t);

/** Is a friend where a blade swung at body t would cut them too? */
const mates = (w: World, i: number, t: number): boolean => { const b = w.bodies, dx = b.x[t] - b.x[i], dy = b.y[t] - b.y[i]; return [0, 1, 2, 3].some((s) => { const x = b.x[s] - b.x[i], y = b.y[s] - b.y[i], d = Math.hypot(x, y); return s !== i && w.seats.active[s] && d < 2.2 && x * dx + y * dy > 0.6 * d * Math.hypot(dx, dy); }); };

/** One tick of a wizard on that road: they fight whoever comes near, or just walk on. */
export function wayInput(w: World, i: number, n: number, h: Hands, how: Way): Partial<PlayerInput> {
  const b = w.bodies, near = how === 'run' ? undefined : foe(w, i, (t) => w.chase!.tag[t] > 0), up = near && (foe(w, i, (t) => w.chase!.tag[t] > 0 && !b.frozen[t] && !(how === 'water' && b.wet[t])) ?? near);
  const aim = up ? aimAt(w, i, b.x[up[0]], b.y[up[0]]) : {}, c = casting(h);
  if (c) return { ...(h.el === EL.life ? {} : aim), ...c };
  if (b.hp[i] < 45 && rune(w, i, EL.life) >= 1) { begin(h, EL.life, BTN.self, 8); return {}; }
  if (near && up && near[1] < 10) {
    const el = how === 'water' ? EL.water : how === 'fire' ? EL.fire : 0, friend = [0, 1, 2, 3].some((s) => s !== i && w.seats.active[s] && Math.hypot(b.x[s] - b.x[up[0]], b.y[s] - b.y[up[0]]) < 2.4);
    if (el && up[1] < 8 && up[1] > 2 && !friend && rune(w, i, el) >= 1) { begin(h, el, BTN.area, 6); return {}; }
    // (a step back from whoever has its arm up, and out of a fire)
    const swings = foe(w, i, (t) => w.chase!.tag[t] > 0 && b.ai[t] === AI.windup && b.target[t] === i);
    if ((swings && swings[1] < 1.5) || b.burn[i] > 0) { const [t] = swings ?? near, dx = b.x[i] - b.x[t], dy = b.y[i] - b.y[t], d = Math.hypot(dx, dy) || 1; return { moveX: Math.round((dx / d) * 127), moveY: Math.round((dy / d) * 127), ...aimAt(w, i, b.x[t], b.y[t]) }; }
    if (how === 'fire' && b.burn[near[0]] > 0 && near[1] > 1.6) return aim; // (it comes out of the flames by itself)
    const strike = near[1] < 1.9 && !mates(w, i, near[0]) && w.clock[0] % 24 < 5 ? { buttons: BTN.force } : {};
    // (friends come at one from different sides)
    const a = Math.atan2(b.y[i] - b.y[near[0]], b.x[i] - b.x[near[0]]) + (n > 1 && near[1] < 5 ? (i - (n - 1) / 2) * 0.5 : 0);
    return { ...goTo(w, i, b.x[near[0]] + Math.cos(a) * 1.3, b.y[near[0]] + Math.sin(a) * 1.3, 0.1), ...aimAt(w, i, b.x[near[0]], b.y[near[0]]), ...strike };
  }
  const s = routeAt(harborWay, b.x[i], b.y[i]), [x, y] = beside(Math.max(0, s - 2.5), (i - (n - 1) / 2) * 1.1);
  return s < 3 ? {} : { ...goTo(w, i, x, y, 0.2), ...aimAt(w, i, x, y) };
}

export interface Meeting { from: number; seconds: number; hurt: number; /** Of that, what the goblins did, not a friend's blade or one's own fire. */ bites: number; froze: number; came: number }
export interface Walked { court: Meeting; road: Meeting; seconds: number; downs: number; spoke: number; spokeInFight: boolean; dockHurt: boolean; runes: number[]; hp: number; w: World }
/** The whole walk, everybody the same way: each meeting's s from the first goblin that turned to the last one gone, health lost and goblins frozen; `alone`: without any of them. */
export function walkDown(n: number, how: Way, seed = 5, limit = 200, each?: (w: World, t: number) => void, alone = false): Walked {
  const w = pastGate(n, seed), b = w.bodies, hs = Array.from({ length: n }, hands);
  const none = (): Meeting => ({ from: -1, seconds: 0, hurt: 0, bites: 0, froze: 0, came: 0 });
  const out: Walked = { court: none(), road: none(), seconds: -1, downs: 0, spoke: -1, spokeInFight: false, dockHurt: false, runes: [], hp: 0, w };
  if (alone) chaseOver(w);
  const seen = new Set<number>();
  for (let t = 0; t < seed * 7; t++) step(w, inputs({})); // (nothing here is drawn by lot: the clock is what differs)
  for (let t = 0; t < T(limit); t++) {
    const hp = hs.map((_, i) => b.hp[i]);
    step(w, inputs(Object.fromEntries(hs.map((h, i) => [i, wayInput(w, i, n, h, how)]))));
    const m = out.road.from < 0 ? out.court : out.road;
    hs.forEach((_, i) => { m.hurt += Math.max(0, hp[i] - Math.max(0, b.hp[i])); });
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && w.chase!.tag[i]) {
      if (!seen.has(w.chase!.tag[i])) { seen.add(w.chase!.tag[i]); (w.chase!.tag[i] > 100 ? out.road : out.court).came++; }
      if (hunter(w, i)) { const l = w.chase!.tag[i] > 100 ? out.road : out.court; if (l.from < 0) l.from = t / 60; l.seconds = t / 60 - l.from; }
    }
    for (const e of w.events) if (e.kind === 'hit' && e.who < n && e.src === undefined && !e.look) m.bites += e.amount ?? 0;
    for (const e of w.events) { if (e.kind === 'fizzle' && e.text === 'downed') out.downs++; if (e.kind === 'freeze' && e.who >= MAX_SEATS) m.froze++; }
    if (spokenIn(w, 'harbor')?.key === 'seaFrozen') { if (out.spoke < 0) out.spoke = t / 60; if (chaseNear(w)) out.spokeInFight = true; }
    const d = harborBody(w, DOCK); if (d >= 0 && b.lastHit[d] > 0) out.dockHurt = true;
    each?.(w, t);
    if (hs.every((_, i) => routeAt(harborWay, b.x[i], b.y[i]) < 3.1)) { out.seconds = t / 60; break; }
  }
  out.runes = [EL.life, EL.fire, EL.water].map((el) => Math.min(...hs.map((_, i) => rune(w, i, el)))); out.hp = Math.min(...hs.map((_, i) => b.hp[i]));
  return out;
}
