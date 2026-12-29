/** A scripted party that fights the yoke the intended way (furrow-yard.ts): the bell down across the yard, and strike while he pulls. For its tests and for measuring it. */
import {
  AI, ARCH, BTN, EL, KIND, MAX_SEATS, N_EL, NO_INPUT, OX, OX_DOES, THING, YOKE_PHASE, carriedBy, inReach, newBotMemory, oxNow, quantize, rootFrom, standsBy, step, thingOf, yokeNow, yokeSite, type BotMemory, type PlayerInput, type World,
} from '../src';
import { wayTo } from '../src/nav';
import { segLen } from '../src/walls';

export interface Party { minds: BotMemory[]; /** They never touch the bell. */ deaf?: boolean; /** Health each has lost. */ lost: number[]; falls: number; /** Which way round him each is going. */ side: number[]; /** Whom each is mending, or -1. */ mends: number[]; /** What each began a spell at, or -1. */ aims: number[]; /** The tick the one who is alone last put the bell down to turn round. */ turned: number; /** Per wizard on the way somewhere: where they were, for how many steps they have come no further, and below 0 those for which they keep to one side round him. */ stuck: { x: number; y: number; n: number }[] }
export const party = (o: { deaf?: boolean } = {}): Party => ({ minds: Array.from({ length: MAX_SEATS }, newBotMemory), lost: [0, 0, 0, 0], falls: 0, side: [0, 0, 0, 0], mends: [-1, -1, -1, -1], aims: [-1, -1, -1, -1], turned: -Infinity, stuck: Array.from({ length: MAX_SEATS }, () => ({ x: 0, y: 0, n: 0 })), ...o });
const far = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);

/** What a wizard with these runes throws at somebody `d` u away: runes, the button and how long it is held. */
function choose(w: World, s: number, d: number): [number[], number, number] | null {
  const has = (...els: number[]): boolean => els.every((el) => w.seats.runes[s * N_EL + el - 1] >= 1), hp = w.bodies.hp[s];
  if (hp < 65 && has(EL.life)) return [[EL.life], BTN.self, 2];
  if (d < 5 && has(EL.fire, EL.arcane)) return [[EL.fire, EL.arcane], BTN.force, 80];
  if (has(EL.arcane, EL.lightning)) return [[EL.arcane, EL.lightning], BTN.force, 80];
  if (has(EL.earth, EL.fire)) return [[EL.earth, EL.fire], BTN.force, 2];
  if (has(EL.earth)) return [[EL.earth], BTN.force, 2];
  if (d < 6 && has(EL.lightning)) return [[EL.lightning], BTN.force, 60];
  if (d < 4 && has(EL.fire)) return [[EL.fire], BTN.force, 60];
  return has(EL.arcane) ? [[EL.arcane], BTN.force, 60] : null;
}
/** Seat s goes for body i: near enough and with nothing of the ox between, then whatever their runes are enough for, and a step back from goblins between two spells. */
function fights(w: World, s: number, p: Party, i: number): PlayerInput {
  const b = w.bodies, m = p.minds[s], x = b.x[i], y = b.y[i], c = far(x, y, b.x[s], b.y[s]), d = c - b.r[i], own = standsBy(b.arch[i]);
  const aim = { aimX: (x - b.x[s]) * 32, aimY: (y - b.y[s]) * 32 }, edge = Math.max(0, 1 - (b.r[i] + 0.6) / (c || 1)), open = own ? clear(w, b.x[s], b.y[s], b.x[s] + (x - b.x[s]) * edge, b.y[s] + (y - b.y[s]) * edge, 2.1) : clear(w, b.x[s], b.y[s], x, y, 2.1);
  if (m.plan.length) return quantize({ ...NO_INPUT, ...aim, press0: m.plan.shift()!, press1: m.plan.shift() ?? 0 });
  if (m.hold > 0) { m.hold--; return quantize({ ...NO_INPUT, ...aim, buttons: m.button }); }
  if (m.rest > 0) { m.rest--; return quantize({ ...NO_INPUT, ...aim, ...(!own && d < 2 ? { moveX: (-aim.aimX / 32 / (c || 1)) * 127, moveY: (-aim.aimY / 32 / (c || 1)) * 127 } : d > 3 || !open ? walk(w, s, p, x, y) : {}) }); }
  // (never through a friend)
  const past = [0, 1, 2, 3].some((k) => k !== s && k !== i && w.seats.active[k] && segLen(b.x[k], b.y[k], b.x[s], b.y[s], x, y) < 1.1);
  if (past && d < 8) return quantize({ ...NO_INPUT, ...aim, moveX: (-aim.aimY / 32 / (c || 1)) * (s % 2 ? 127 : -127), moveY: (aim.aimX / 32 / (c || 1)) * (s % 2 ? 127 : -127) });
  const spell = d < 7 && open ? choose(w, s, d) : null;
  if (spell) { [m.plan, m.button, m.hold] = [[...spell[0]], spell[1], spell[2]]; m.rest = 12; p.aims[s] = i; return quantize({ ...NO_INPUT, ...aim }); }
  return quantize({ ...NO_INPUT, ...aim, ...(d > 3 || !open ? walk(w, s, p, x, y) : {}) });
}
/** Does the straight way from a to b go clear of the ox? */
export function clear(w: World, ax: number, ay: number, bx: number, by: number, room = 2.7): boolean {
  const o = oxNow(w), n = Math.ceil(far(ax, ay, bx, by) * 2);
  if (!o) return true;
  for (let q = 1; q <= n; q++) { const x = ax + ((bx - ax) * q) / n, y = ay + ((by - ay) * q) / n; if (Math.min(segLen(x, y, ...o.chest, ...o.middle), segLen(x, y, ...o.middle, ...o.hind)) < room) return false; }
  return true;
}
/** The walk towards (x, y), round the ox where he is in the way: past his head or his tail, and by the side begun with. */
export function walk(w: World, s: number, p: Party, x: number, y: number): { moveX: number; moveY: number } {
  const b = w.bodies, me = [b.x[s], b.y[s]] as const, o = oxNow(w)!;
  let to: readonly [number, number] = [x, y];
  // (once on the way round him, straight on only with room to spare, and whoever comes no further for a second goes round by the other side: else they turn back and forth on the spot for ever)
  const q = p.stuck[s];
  if (q.n < 0) q.n++; else if (far(...me, q.x, q.y) > 0.6) { q.x = me[0]; q.y = me[1]; q.n = 0; } else if (++q.n > 60) { q.n = -90; p.side[s] = p.side[s] > 0 ? -1 : 1; }
  if (q.n < 0 || !clear(w, ...me, x, y, p.side[s] ? 3.2 : 2.7)) {
    const ux = Math.cos(o.face * 2 * Math.PI), uy = Math.sin(o.face * 2 * Math.PI), vx = (o.chest[0] - o.hind[0]) / OX.long, vy = (o.chest[1] - o.hind[1]) / OX.long;
    // six posts round him, and the shorter way along them
    const posts: [number, number][] = [[o.chest[0] + ux * 4, o.chest[1] + uy * 4], [o.chest[0] - uy * 4, o.chest[1] + ux * 4], [o.hind[0] - vy * 4, o.hind[1] + vx * 4], [o.hind[0] - vx * 4, o.hind[1] - vy * 4], [o.hind[0] + vy * 4, o.hind[1] - vx * 4], [o.chest[0] + uy * 4, o.chest[1] - ux * 4]];
    const near = (q: readonly [number, number]): number => posts.reduce((a, c, i) => (far(...c, ...q) < far(...posts[a], ...q) ? i : a), 0), from = near(me), end = near([x, y]);
    const on = (end - from + 6) % 6, back = 6 - on;
    // (what lies close by him is gone for straight from the post it is nearest to, or from nearer than that)
    if (q.n < 0) to = posts[(from + p.side[s] + 6) % 6];
    else if (!on) to = far(...me, ...posts[from]) < 1.2 || far(...me, x, y) < far(...posts[from], x, y) ? [x, y] : posts[from];
    else { if (!p.side[s] || on < back - 1 || back < on - 1) p.side[s] = on <= back ? 1 : -1; to = posts[(from + p.side[s] + 6) % 6]; }
  } else p.side[s] = 0;
  const [px, py] = wayTo(w, s, ...to), dx = px - me[0], dy = py - me[1], n = Math.hypot(dx, dy) || 1;
  return { moveX: (dx / n) * 127, moveY: (dy / n) * 127 };
}
/** Where the bell should lie now, or null while it lies well. */
function bellGoal(w: World): readonly [number, number] | null {
  const q = yokeNow(w)!, s = yokeSite(w)!, o = oxNow(w)!, bell = thingOf(w, THING.bell)!;
  if (q.round === 2) return [s.hook.x, s.hook.y + 1.5];
  if (q.roots.length) {
    // across the yard from a root, so far that he can't come up to it
    const r = q.roots[0], pulls = (x: number, y: number): boolean => far(x, y, r.x, r.y) > r.long + 7;
    if (bell.by < 0 && pulls(bell.x, bell.y) && (o.does !== OX_DOES.stands || far(bell.x, bell.y, ...o.chest) > 7)) return null;
    let best: readonly [number, number] | null = null, bd = Infinity;
    for (let k = 0; k < 16; k++) { const a = (k / 16) * 2 * Math.PI, x = s.mid.x + Math.cos(a) * 17, y = s.mid.y + Math.sin(a) * 15.5, d = far(x, y, bell.x, bell.y); if (pulls(x, y) && d < bd && far(x, y, ...o.chest) > 7) { bd = d; best = [x, y]; } }
    if (!best) { const l = far(s.mid.x, s.mid.y, r.x, r.y) || 1; best = [s.mid.x + ((s.mid.x - r.x) / l) * 17, s.mid.y + ((s.mid.y - r.y) / l) * 15.5]; if (far(bell.x, bell.y, ...best) < 1.5) return null; }
    return best;
  }
  // nothing holds him: keep him walking, from one side to the other
  if (bell.by < 0 && far(bell.x, bell.y, ...o.chest) > 10 && far(bell.x, bell.y, s.mid.x, s.mid.y) > 10) return null;
  return [s.mid.x + (o.chest[0] > s.mid.x ? -16 : 16), s.mid.y + 3];
}

export function inputsOf(w: World, p: Party): PlayerInput[] {
  const q = yokeNow(w)!, b = w.bodies, o = oxNow(w)!, bell = thingOf(w, THING.bell)!, all: number[] = [];
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) all.push(i);
  // (who is still on the way in is left alone: nobody goes out of the yard after them)
  const site = yokeSite(w)!, foes = all.filter((i) => !standsBy(b.arch[i]) && far(b.x[i], b.y[i], site.mid.x, site.mid.y) < site.r + 1), use = quantize({ ...NO_INPUT, buttons: w.clock[0] % 2 ? BTN.use : 0 });
  return Array.from({ length: MAX_SEATS }, (_, s) => {
    if (!w.seats.active[s] || b.downed[s]) return NO_INPUT;
    const me = [b.x[s], b.y[s]] as const, near = (list: number[]): number => list.reduce((a, i) => (a < 0 || far(...me, b.x[i], b.y[i]) < far(...me, b.x[a], b.y[a]) ? i : a), -1);
    const go = (x: number, y: number): PlayerInput => (far(...me, x, y) > 0.8 ? quantize({ ...NO_INPUT, ...walk(w, s, p, x, y) }) : NO_INPUT);
    // (a round that is gathering waits till somebody is well in)
    if (far(...me, site.mid.x, site.mid.y) > site.r + (q.phase === YOKE_PHASE.gathers ? -2 : 1)) return go(site.mid.x, site.mid.y);
    // a friend who fell, and Life to spare
    const lies = [0, 1, 2, 3].find((i) => i !== s && w.seats.active[i] && b.downed[i]);
    if (lies !== undefined && w.seats.runes[s * N_EL + EL.life - 1] >= 1 && !p.minds[s].plan.length && p.minds[s].hold <= 0 && !p.minds[s].rest) {
      if (far(...me, b.x[lies], b.y[lies]) > 3) return quantize({ ...NO_INPUT, ...walk(w, s, p, b.x[lies], b.y[lies]) });
      Object.assign(p.minds[s], { plan: [EL.life], button: BTN.force, hold: 80, rest: 10 }); p.mends[s] = lies;
    }
    if (p.mends[s] >= 0 && (p.minds[s].plan.length || p.minds[s].hold > 0)) return fights(w, s, p, p.mends[s]);
    p.mends[s] = -1;
    // (a spell begun is ended at what it was begun at, also on the move)
    const m = p.minds[s], busy = (): boolean => m.plan.length > 0 || m.hold > 0, target = (): number => (p.aims[s] >= 0 && all.includes(p.aims[s]) ? p.aims[s] : near(all));
    // off a boar's line
    for (const i of foes) if (b.arch[i] === ARCH.boar && ((b.ai[i] === AI.windup && b.grabHp[i] === 1) || b.ai[i] === AI.dash)) {
      const dx = b.lockX[i] - b.x[i], dy = b.lockY[i] - b.y[i], l = Math.hypot(dx, dy);
      if (l < 3) continue;
      const along = ((me[0] - b.x[i]) * dx + (me[1] - b.y[i]) * dy) / l, side = ((me[0] - b.x[i]) * -dy + (me[1] - b.y[i]) * dx) / l;
      if (along > -1 && along < l + 2 && Math.abs(side) < 1.9) { const k = side >= 0 ? 1 : -1; const off = { moveX: ((-dy * k) / l) * 127, moveY: ((dx * k) / l) * 127 }; return quantize({ ...(busy() ? fights(w, s, p, target()) : NO_INPUT), ...off }); }
    }
    const foe = near(foes), fd = foe < 0 ? 99 : far(...me, b.x[foe], b.y[foe]);
    if (busy()) return fights(w, s, p, target());
    // (whoever has the bell, he pulls: strike)
    const roots = all.filter((i) => b.arch[i] === ARCH.yokeRoot), seen = near(roots.filter((i) => clear(w, ...me, b.x[i] + ((me[0] - b.x[i]) / (far(...me, b.x[i], b.y[i]) || 1)) * 1.2, b.y[i] + ((me[1] - b.y[i]) / (far(...me, b.x[i], b.y[i]) || 1)) * 1.2, 2.1)));
    const taut = seen >= 0 ? seen : roots.reduce((a, i) => (a < 0 || far(b.x[i], b.y[i], ...o.chest) > far(b.x[a], b.y[a], ...o.chest) ? i : a), -1);
    if (taut >= 0 && fd > 3 && !carriedBy(w, s)) return fights(w, s, p, taut);
    // whoever has the bell, or else the first of them who stands, sees to it
    const first = [0, 1, 2, 3].find((i) => w.seats.active[i] && !b.downed[i] && (bell.by < 0 || bell.by >= MAX_SEATS || bell.by === i));
    const full = [EL.fire, EL.arcane, EL.lightning, EL.earth].filter((el) => w.seats.runes[s * N_EL + el - 1] >= 1).length;
    if (q.open && q.round < 2 && fd > 2 && (q.round === 0 || full >= 2) && !carriedBy(w, s)) return fights(w, s, p, q.body);
    if (!p.deaf && s === first && !bell.fixed && q.phase === YOKE_PHASE.fights && b.hp[s] > 40) {
      if (bell.by >= MAX_SEATS) return fights(w, s, p, bell.by);
      const goal = bellGoal(w);
      // (alone, with goblins at their back, they put it down and turn round, for nobody casts with it in hand; but not again at once, or hurt as they are they would never get it anywhere)
      if (carriedBy(w, s) && w.seats.active.reduce((n, a) => n + a, 0) === 1 && q.round < 2 && fd < 2 && b.arch[foe] !== ARCH.boar && b.hp[s] < 70 && (w.clock[0] - p.turned < 4 || w.clock[0] - p.turned > 900)) { if (w.clock[0] - p.turned > 900) p.turned = w.clock[0]; return use; }
      if (carriedBy(w, s)) return !goal || far(...me, ...goal) < 1.5 ? use : go(...goal);
      // (a boar is only stepped out of the way of, or the bell would never move)
      if (goal && bell.by < 0 && (fd > 3 || q.round === 2 || b.arch[foe] === ARCH.boar)) return inReach(w, s) ? use : go(bell.x, bell.y);
    }
    // (one behind the ox is let be while the yoke stands open)
    if (foe >= 0 && fd < (s === first ? 5 : 8) && !(q.open && !clear(w, ...me, b.x[foe], b.y[foe], 2.1))) return fights(w, s, p, foe);
    const fern = near(all.filter((i) => b.arch[i] === ARCH.fern)), on = q.ferns.filter((f) => f.on).length;
    if (fern >= 0 && (on >= 2 || (s % 2 === 1 && far(b.x[fern], b.y[fern], ...o.middle) < 9))) return fights(w, s, p, fern);
    if (q.open) return fights(w, s, p, q.body);
    if (foe >= 0) return fights(w, s, p, foe);
    if (b.hp[s] < 45) return fights(w, s, p, near(all));
    if (q.round < 2 && q.roots.length) { const r = q.roots[0], [fx, fy] = rootFrom(o, r.k, r.x, r.y); return go((fx + r.x) / 2, (fy + r.y) / 2 + 3); }
    return NO_INPUT;
  });
}
/** One tick, and what it cost each of them. */
function play(w: World, p: Party, inputs: readonly PlayerInput[]): void {
  const b = w.bodies, was = [0, 1, 2, 3].map((s) => b.hp[s]), up = [0, 1, 2, 3].map((s) => !b.downed[s]);
  step(w, inputs);
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && up[s]) { p.lost[s] += Math.max(0, was[s] - Math.max(0, b.downed[s] ? 0 : b.hp[s])); if (b.downed[s]) p.falls++; }
}
/** One tick of the fight for the yoke. */
export const fightOn = (w: World, p: Party): void => play(w, p, inputsOf(w, p));
/** One tick of the same party in any other fight: each goes for the nearest, or towards (x, y) while nobody is near. */
export function brawl(w: World, p: Party, x: number, y: number): void {
  const b = w.bodies;
  play(w, p, Array.from({ length: MAX_SEATS }, (_, s) => {
    if (!w.seats.active[s] || b.downed[s]) return NO_INPUT;
    let foe = -1, fd = 14;
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && far(b.x[i], b.y[i], b.x[s], b.y[s]) < fd) { fd = far(b.x[i], b.y[i], b.x[s], b.y[s]); foe = i; }
    return foe >= 0 ? fights(w, s, p, foe) : quantize({ ...NO_INPUT, ...walk(w, s, p, x + (s % 2), y - Math.floor(s / 2)) });
  }));
}
