/**
 * The end of the opening: the way back from the armillary to the graduation court, where it began. It starts as the court's
 * last fight is won (court-ring.ts RS.over) and nothing in it hurries anybody: no goblin, no clock, no way to lose.
 *
 *   THE QUIET    comes first: the sergeant steps to where a wizard sees her, listens, and says what she hears. Until she has, nobody cheers,
 *                nobody of theirs sets off, and no lamp lights.
 *   THE LEAD     with nobody on their way yet, the sergeant looks at the machine, waves them along, and walks with Bram to the
 *                foot of the stair, where the two wait and she waves again. They go no further ahead than that, and only once.
 *   THE LAMPS    along the way back, dark until then, light one after another: the first few as those two get to the stair, or a
 *                wizard does, and the rest a little ahead of whoever is furthest along it. Once lit they stay lit. No other lamp is lit until everybody is past the garden's fork.
 *   THE EVENING  falls from the moment they have won until they are at the way's end, for everybody alike (homeDusk).
 *   THE SOLDIERS who came to help stay behind until nobody sees them, and are among those who wait in the court.
 *   THE WALK     the sergeant and Bram go along with the party at its own pace, then to their places among those who wait there.
 *   THE LANTERN  each wizard's own on the bench, which burst that morning, lights as they walk up to it.
 *   THE LETTER   opens a moment after that, for that wizard alone (client letter.ts).
 *
 * It lives in w.home, so a late joiner and a rollback find it as it is. why: design/2026-12-24-the-way-back
 */
import { stride } from './battery-guard';
import { relightWestRoad } from './bend';
import { BODY, T } from './config';
import { LOOSE, RING_PHASE, RS, byRing, ringPhase, ringSergeant } from './court-ring';
import { CF, FIGHT, LAST, courtBram, courtFriend } from './court-fight';
import { EL } from './elements';
import { layRift, RIFT } from './enemy-magic';
import { beforeFreePlay } from './flame';
import { len } from './geom';
import { getUp } from './rally';
import { ARCH, ARCHETYPES } from './archetypes';
import type { Mode } from './mode';
import { ROUTE, grantRoute } from './route';
import { nearestSeat } from './speakers';
import { spawnAlly } from './spawn';
import { lineAsked, lineDone, say } from './talk';
import { LESSON, benchAt } from './teaching';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { EV, KIND, MAX_BODIES, MAX_SEATS, type Home, type World } from './world';

type At = readonly [number, number];

export const HOME = {
  /** The way back, u from the armillary's middle: up the stair, through the passage, round by the garden to the star in the graduation court. */
  way: [[14, -12], [14, -44], [12, -52], [5, -68], [2, -76], [2, -122], [2, -128], [5, -131], [21, -131], [25.5, -132], [29.5, -134.5], [33, -143], [33, -154]] as readonly At[],
  /** The lamps along it in the order they light, u from the middle: the two at the stair's foot, the passage's in pairs, the garden's on the way, the court's; and last the one by the lower path at the garden's fork, which is off the way. */
  lamps: [
    [[-16.2, -50], [16.2, -50]],
    ...[-73.7, -78.1, -82.5, -86.85, -91.2, -95.6, -99.97, -104.34].map((y): At[] => [[-3.3, y], [3.3, y]]),
    [[13, -127]], [[13, -135]],
    [[25.8, -150.2], [40.2, -150.2]], [[17.4, -157.8], [48.6, -157.8]],
    [[11, -115]],
  ] satisfies readonly (readonly At[])[],
  /** Which of those groups is the first to light in the graduation court. */
  court: 11,
  /**
   * What the sergeant does before anything else: `lifts` s after the fight she lets go and looks up, comes to `lead.to` u from the nearest wizard if she
   * is more than `lead.near` off, and says it `says` s after the fight at the soonest, once she is there; `latest` s after it she says it wherever she is.
   */
  quiet: { lifts: 0.7, says: 2, latest: 12 },
  /**
   * Where she stands to say it, so that nobody lying there hides her: `off` u clear of a body's edge, and none for `below` u on the camera's side of her within
   * `wide` u to either side. Who fell lies `thrown` u along the blow (a goblin; the bigger the less) for `lies` s. She tries `turns` directions from the
   * wizard at each of `rings` u, no further `up` or `down` the picture than that; the nearest to her is taken.
   */
  clear: { off: 1.5, below: 3.2, wide: 1.4, thrown: 0.8, lies: 6, turns: 24, rings: [6.5, 5, 7.2], up: 6.5, down: 4 },
  /** u from the armillary's middle that it is solid to, and that somebody walking round it keeps to; and how much further round they make for (the cosine and sine of it). */
  machine: { solid: 14, out: 17, turn: [0.8, 0.6] },
  /**
   * The view goes to the way out of the plaza, once, for `look` s, with those two walking there in it: as they set off, or as a wizard comes near
   * enough to it, and `latest` s after the fight whatever holds them up. The first lamp lights as she is `nears` u from the stair's foot, or a
   * wizard near enough, and `lights` s into the look at the soonest; `step` s between one and the next at least; how many light by themselves; u
   * along the way ahead of the foremost wizard that the rest do.
   */
  look: 14, nears: 2.5, latest: 24, lights: 1, step: 0.3, first: 4, ahead: 10.5,
  /**
   * The garden's fork, as the passage comes out: a wizard this far north, from the armillary's middle, has taken the right way. No lamp off the way is lit before
   * all of them have. And where on the way the foremost is as the garden's `lamps` beyond it light, before the fork is in the picture.
   */
  fork: { past: -126, shows: [2, -97] as At, lamps: [9, 10] as readonly number[] },
  /**
   * Who walks back with them, the sergeant and Bram: s after she has spoken that each sets off, u along the way they keep behind the foremost wizard and to the
   * right of its middle, where they wait at the stair's foot, u from the armillary's middle, and their place in the court, u from the bench's marker.
   */
  walkers: [{ sets: 0.3, by: 1.5, side: -1.2, foot: [11.4, -45.6], at: [-3.2, 4.6] }, { sets: 1.1, by: 3.6, side: -1.2, foot: [14.6, -44.8], at: [0.5, 4.5] }] as readonly { sets: number; by: number; side: number; foot: At; at: At }[],
  /**
   * What she does once nobody has been on their way for `still` s: comes to `to` u from the nearest wizard if she is more than `near` off (for `over` s at
   * most), looks at the machine for `turns` s, and by `waved` s has waved them along; `after`: s Bram sets off after her; s between her waves at the
   * stair's foot; u/s the two walk there, faster if it would take them more than `by` s, up to `most`; u/s along the way that counts as on their way.
   */
  lead: { still: 3, near: 7.5, to: 6.5, over: 5, turns: 0.9, waved: 2.7, after: 0.4, again: 5, walks: 4.4, most: 7, by: 9, going: 1.5 },
  /** u/s they walk at least while they have somewhere to be, and at most; 1/s of that for each u they are short of their place beside the wizard; u short of the way's end from which they go on by themselves. */
  walks: 2.6, most: 7.2, pull: 0.6, near: 14,
  /** u from every wizard past which a walker is out of the picture, and u/s they catch up at from there: a party may have run on while she spoke. */
  behind: { past: 16, most: 10 },
  /** u from every wizard at which nobody sees them: there they keep to the way whatever is in it. */
  unseen: 30,
  /** s in which evening falls for whoever dawdles, and the fewest it can take, however fast they are; u short of the way's end by which it has fallen for whoever walks. */
  dusk: { slow: 100, fast: 28, short: 12 },
  /** u: the bench the lanterns stand on, half as long and half as deep, and how near it its owner's lantern lights from whichever side. */
  bench: { long: 3, deep: 0.8, north: 5, near: 1.6 },
  /** u from the star in the floor within which the teacher calls a wizard up. */
  called: 11,
  /** u off the way beyond which a wizard is somewhere else. */
  off: 45,
} as const;

/**
 * w.home.state slots, all ticks on the clock in the first but `lit` and `called` (0: not yet). Ticks since the fight was won; how many of the lamps'
 * groups are lit; whether the teacher has called; when the view went to the way out; when somebody was last on their way; and of the two's going
 * ahead: when the sergeant began it, had come to the wizards, set off, and came to the stair's foot. And when she had said how quiet it is.
 */
export const HS = { t: 0, lit: 1, called: 2, look: 3, still: 4, sign: 5, near: 6, off: 7, foot: 8, said: 9 } as const;
/** w.home.pos slots: how far along the way the foremost wizard has been, where they are now and their pace (u/s), how far the evening has fallen (0 to 1), and, from `on`, where each who walks with them is. */
const HP = { far: 0, now: 1, pace: 2, dusk: 3, on: 4 } as const;
/** w.home.walk: what each who walks back with them is at: standing where the fight left them, waving the party along and on ahead to the stair's foot, beside the foremost wizard, in their place. */
export const WALK = { waits: 0, leads: 1, walks: 2, there: 3 } as const;
/** The body of the kth of HOME.walkers, or -1. */
export const homeWalker = (w: World, k: number): number => (k === 0 ? ringSergeant(w) : k === 1 ? courtBram(w) : -1);

/** w.home.lamps: the tick of w.home's clock each group lit at (0: dark). w.home.seat: the same for each wizard's lantern. */
export const newHome = (): Home => ({ state: new Int32Array(10), walk: new Uint8Array(HOME.walkers.length), pos: new Float64Array(HP.on + HOME.walkers.length), lamps: new Int32Array(HOME.lamps.length), seat: new Int32Array(MAX_SEATS) });

const LEGS = HOME.way.slice(1).map(([x, y], k) => { const [ax, ay] = HOME.way[k]; return { x: ax, y: ay, dx: x - ax, dy: y - ay, l: len(x - ax, y - ay) }; });
/** u along the whole way. */
export const HOME_LONG = LEGS.reduce((s, g) => s + g.l, 0);
/** How far along the way the point (x, y), u from the armillary's middle, is, and how far off it. */
function along(x: number, y: number): { s: number; off: number } {
  let s = 0, from = 0, off = Infinity;
  for (const g of LEGS) {
    const u = Math.max(0, Math.min(1, ((x - g.x) * g.dx + (y - g.y) * g.dy) / (g.l * g.l))), d = len(x - g.x - g.dx * u, y - g.y - g.dy * u);
    if (d < off) { off = d; s = from + g.l * u; }
    from += g.l;
  }
  return { s, off };
}
/** The point `s` u along the way and `side` u to the right of its middle, u from the armillary's. */
function wayAt(s: number, side: number): At {
  for (const g of LEGS) {
    if (s <= g.l || g === LEGS[LEGS.length - 1]) { const u = Math.min(1, s / g.l); return [g.x + g.dx * u - g.dy / g.l * side, g.y + g.dy * u + g.dx / g.l * side]; }
    s -= g.l;
  }
  return HOME.way[0];
}
/** How far along the way the stair's foot is. */
const FOOT_S = along(...HOME.walkers[0].foot).s;
/** How far along the way each group of lamps stands. */
const LAMP_S = HOME.lamps.map((g) => along(g.reduce((a, p) => a + p[0], 0) / g.length, g.reduce((a, p) => a + p[1], 0) / g.length).s);

/** How far along the way the foremost wizard is as each group lights. */
const LIGHTS_AT = LAMP_S.map((s, k) => (HOME.fork.lamps.includes(k) ? along(...HOME.fork.shows).s : s - HOME.ahead));

/** s since the last fight was won; negative before. */
export const homeFor = (w: World): number => (w.home?.state[HS.t] ? w.home.state[HS.t] / T(1) : -1);
/** s since the sergeant had said how quiet it is; negative before. */
export const homeSaid = (w: World): number => (w.home?.state[HS.said] ? (w.home.state[HS.t] - w.home.state[HS.said]) / T(1) : -1);
/** s since she looked up to listen, until she has said what she hears; undefined at any other time. */
export const homeListens = (w: World): number | undefined => { const s = homeFor(w) - HOME.quiet.lifts; return s >= 0 && !w.home!.state[HS.said] ? s : undefined; };
/** Is the opening's trouble over? */
export const goingHome = (w: World): boolean => !!w.home && w.home.state[HS.t] > 0;
/** How far the evening has fallen, 0 (the day's own light) to 1: it only ever falls, and never in a jump. */
export const homeDusk = (w: World): number => w.home?.pos[HP.dusk] ?? 0;
/** s since group k of the lamps lit; negative while it is dark. */
export const homeLamp = (w: World, k: number): number => (w.home?.lamps[k] ? (w.home.state[HS.t] - w.home.lamps[k]) / T(1) : -1);
/** How many groups of the way's lamps are lit, the last of them for as much of it as it has had of the `rise` s it takes to come up. */
export function homeLit(w: World, rise: number): number { const n = w.home?.state[HS.lit] ?? 0; return n ? n - 1 + Math.min(1, homeLamp(w, n - 1) / rise) : 0; }
/** Are the way's lamps out: since the ring came off its track, until the last of them is lit? */
export const wayDark = (w: World): boolean => !!w.home && ringPhase(w) !== RING_PHASE.whole && w.home.state[HS.lit] < HOME.lamps.length;
/** s since seat i's lantern lit again; negative while it hasn't. */
export const lanternFor = (w: World, i: number): number => (w.home?.seat[i] ? (w.home.state[HS.t] - w.home.seat[i]) / T(1) : -1);
/** Where seat i stands to light it: before its own lantern on the bench (sim point), in a room that has the court. */
export function lanternAt(w: World, i: number): [number, number] | undefined { const m = benchAt(w); return m && [m.x + LESSON.lamps[i + 1], m.y + LESSON.front]; }
/** How far through the look at the way out they are, 0..1; undefined with none under way. */
export const homeLook = (w: World): number | undefined => { const u = lookFor(w) / HOME.look; return u >= 0 && u < 1 ? u : undefined; };
/** s since the view went to the way out; negative before. */
const lookFor = (w: World): number => (w.home?.state[HS.look] ? (w.home.state[HS.t] - w.home.state[HS.look]) / T(1) : -1);
/** Has that look been and gone? */
export const homeLooked = (w: World): boolean => lookFor(w) >= HOME.look;
/** s into the sergeant's wave (0 to HOME.lead.waved - turns), while she waves them along; undefined while she doesn't. */
export function homeWave(w: World): number | undefined {
  const i = homeWalker(w, 0), b = w.bodies;
  if (!w.home || !goingHome(w) || i < 0 || w.home.walk[0] !== WALK.leads || b.frozen[i] > 0 || b.stun[i] > 0) return undefined;
  const st = w.home.state, o = HOME.lead, since = (from: number): number => (st[from] ? (st[HS.t] - st[from]) / T(1) : -1);
  const s = st[HS.off] ? (since(HS.foot) - 0.6) % o.again : since(HS.near) - o.turns;
  return s >= 0 && s < o.waved - o.turns ? s : undefined;
}

/** What seat i has left of the way, u to their lantern along it; and the point to make for next, a little further along (sim). */
export function homeWayLeft(w: World, i: number): { left: number; next: [number, number] } {
  const b = w.bodies, [mx, my] = byRing(w, [0, 0]), p = along(b.x[i] - mx, b.y[i] - my), at = lanternAt(w, i)!;
  if (p.s >= HOME_LONG - 1) return { left: len(b.x[i] - at[0], b.y[i] - at[1]), next: at };
  const [x, y] = wayAt(p.off > 3 ? p.s : p.s + 4, 0), end = HOME.way[HOME.way.length - 1];
  return { left: HOME_LONG - p.s + p.off + len(mx + end[0] - at[0], my + end[1] - at[1]), next: [mx + x, my + y] };
}

const isWizard = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard;

/** Where the foremost wizard is along the way, and how fast they go. */
function follow(w: World): void {
  const pos = w.home!.pos, b = w.bodies, [mx, my] = byRing(w, [0, 0]);
  let now = -1;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!isWizard(w, s)) continue;
    const p = along(b.x[s] - mx, b.y[s] - my);
    if (p.off <= HOME.off) now = Math.max(now, p.s);
  }
  if (now < 0) { pos[HP.pace] = 0; return; }
  // (a blink, or somebody else come foremost, counts as a tick at her fastest)
  const pace = Math.max(0, Math.min(HOME.most, ((now - pos[HP.now]) * T(1)) / BODY.pace));
  pos[HP.pace] += (pace - pos[HP.pace]) * 0.06;
  pos[HP.now] = now; pos[HP.far] = Math.max(pos[HP.far], now);
}

/** The evening falls with the foremost wizard's way, or with the time if they stay behind. */
function fallDusk(w: World): void {
  const { state: st, pos } = w.home!, to = Math.min(1, Math.max(pos[HP.far] / (HOME_LONG - HOME.dusk.short), st[HS.t] / T(HOME.dusk.slow)));
  pos[HP.dusk] = Math.max(pos[HP.dusk], Math.min(to, pos[HP.dusk] + 1 / T(HOME.dusk.fast)));
}

/** Is anybody at the stair: the sergeant on ahead, or a wizard near enough to have its first lamps light? */
function atStair(w: World): boolean {
  const { walk, pos } = w.home!, b = w.bodies, her = homeWalker(w, 0), [x, y] = byRing(w, HOME.walkers[0].foot);
  return pos[HP.far] > LAMP_S[0] - HOME.ahead || (her >= 0 && walk[0] === WALK.leads && len(b.x[her] - x, b.y[her] - y) < HOME.nears);
}
/** Where body i makes for on its way to (x, y): that, or with the machine in the way a point a little further round it, on the shorter side. */
function roundMachine(w: World, i: number, x: number, y: number): At {
  const b = w.bodies, [mx, my] = byRing(w, [0, 0]), ax = b.x[i] - mx, ay = b.y[i] - my, dx = x - mx - ax, dy = y - my - ay, r = HOME.machine;
  const u = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
  if (!u || len(ax + dx * u, ay + dy * u) >= r.solid) return [x, y];   // (0: away from it, from however close)
  const l = len(ax, ay) || 1, side = ax * dy - ay * dx < 0 ? -1 : 1, ux = ax / l, uy = ay / l;
  return [mx + (ux * r.turn[0] - uy * side * r.turn[1]) * r.out, my + (uy * r.turn[0] + ux * side * r.turn[1]) * r.out];
}

/** Does somebody standing at (x, y) show, with no body on them or lying before them? `i`: whose place it is; `more`: u to spare. */
function shows(w: World, i: number, x: number, y: number, more = 0): boolean {
  const b = w.bodies, o = HOME.clear, [mx, my] = byRing(w, [0, 0]), t = w.clock[0];
  if (len(x - mx, y - my) < HOME.machine.solid + 1 + more) return false;
  for (let k = MAX_SEATS; k < MAX_BODIES; k++) {
    if (k === i || !b.r[k]) continue;
    // (a slot keeps its last body's place: that is where who fell lies)
    const fell = b.kind[k] === KIND.none;
    if (fell && (!b.lastHit[k] || t - b.lastHit[k] > T(o.lies))) continue;
    const far = fell ? o.thrown * Math.min(1, ARCHETYPES[ARCH.swarmer].radius / b.r[k]) : 0, dx = b.x[k] + b.lastDX[k] * far - x, dy = b.y[k] + b.lastDY[k] * far - y;
    if (len(dx, dy) < o.off + b.r[k] + more || (fell && dy > -more && dy < o.below + b.r[k] + more && Math.abs(dx) < o.wide + b.r[k] + more)) return false;
  }
  return true;
}
/** u to spare a place is picked with: she stops a little short of it. */
const SPARE = 0.2;
/** The place near wizard s, the nearest to body i, where it shows; straight towards them if there is none. */
function placeBy(w: World, i: number, s: number): At {
  const b = w.bodies, o = HOME.clear, dx = b.x[i] - b.x[s], dy = b.y[i] - b.y[s], d = len(dx, dy) || 1, to = HOME.lead.to;
  const straight: At = [b.x[s] + dx / d * to, b.y[s] + dy / d * to];
  if (shows(w, i, ...straight, SPARE)) return straight;
  let best = straight, bd = Infinity;
  for (const r of o.rings) for (let k = 0; k < o.turns; k++) {
    const ox = cosTurns(k / o.turns) * r, oy = sinTurns(k / o.turns) * r, x = b.x[s] + ox, y = b.y[s] + oy, l = len(x - b.x[i], y - b.y[i]);
    if (oy < -o.up || oy > o.down || l >= bd || !shows(w, i, x, y, SPARE)) continue;
    bd = l; best = [x, y];
  }
  return best;
}

/** The sergeant's one line, once the fight's noise has gone: she says it near a wizard, and everything else waits until it is said. */
function listens(w: World): void {
  const st = w.home!.state, b = w.bodies, i = homeWalker(w, 0), o = HOME.quiet, L = HOME.lead, t = st[HS.t];
  if (st[HS.said]) return;
  const free = i >= 0 && !b.frozen[i] && !b.stun[i] && !b.down[i];
  if (t < T(o.lifts)) return;
  if (i < 0) { st[HS.said] = t; return; }
  const s = nearestSeat(w, b.x[i], b.y[i]), d = s < 0 ? 0 : len(b.x[i] - b.x[s], b.y[i] - b.y[s]), asked = lineAsked(w, 'listen');
  // (she keeps up with whoever runs on; once she speaks she only moves to do that)
  let there = d <= L.near && (asked || s < 0 || shows(w, i, b.x[i], b.y[i]));
  if (free) {
    const to = there ? undefined : placeBy(w, i, s);
    // (with no such place near them, where she gets to is it)
    if (!to || len(to[0] - b.x[i], to[1] - b.y[i]) < 0.2) { there = true; watch(w, i); }
    else stride(w, i, ...roundMachine(w, i, ...to), 0.1, Math.min(d > HOME.behind.past ? HOME.behind.most : HOME.most, L.walks + 3 * Math.max(0, d - L.near)), s);
  }
  if (asked) { if (lineDone(w, 'listen')) st[HS.said] = t; return; }
  if (t >= T(o.latest) || (t >= T(o.says) && there)) say(w, 'listen', 1);
}

/** The view goes to the way out once: as there is somebody on their way there. */
function lookThere(w: World): void {
  const st = w.home!.state;
  if (st[HS.said] && !st[HS.look] && (st[HS.off] || atStair(w) || st[HS.t] >= T(HOME.latest))) st[HS.look] = st[HS.t];
}

/** Has everybody taken the right way at the garden's fork? */
function pastFork(w: World): boolean {
  const b = w.bodies, [mx, my] = byRing(w, [0, 0]);
  let any = false;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!isWizard(w, s)) continue;
    if (b.y[s] - my > HOME.fork.past || along(b.x[s] - mx, b.y[s] - my).off > HOME.off) return false;
    any = true;
  }
  return any;
}

function lightLamps(w: World): void {
  const { state: st, pos, lamps } = w.home!, k = st[HS.lit], t = st[HS.t];
  if (k >= lamps.length || !st[HS.look] || t - st[HS.look] < T(HOME.lights) || (k && t - lamps[k - 1] < T(HOME.step))) return;
  // (whatever holds the sergeant up on her way there, not long past the look)
  if (!k && !atStair(w) && t - st[HS.look] < T(HOME.look * 0.75)) return;
  if (k === lamps.length - 1 ? !pastFork(w) : k >= HOME.first && pos[HP.far] < LIGHTS_AT[k]) return;
  lamps[k] = t; st[HS.lit]++;
}

/** Who takes a seat on the way back starts beside whoever is furthest along it: from the court's start, where the way ends, they would light it all and call the sergeant off. */
function beside(w: World, i: number): void {
  const b = w.bodies, [mx, my] = byRing(w, [0, 0]);
  let by = -1, far = -1;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (s === i || !isWizard(w, s)) continue;
    const p = along(b.x[s] - mx, b.y[s] - my), at = p.off <= HOME.off ? p.s : 0;
    if (at > far) { far = at; by = s; }
  }
  if (by >= 0) { b.x[i] = b.x[by] + 0.5; b.y[i] = b.y[by]; }
}

/** They walk beside the foremost wizard, as fast as that one does, and from the way's end to their own place, where they watch the party. */
function walkAlong(w: World, k: number): void {
  const o = HOME.walkers[k], i = homeWalker(w, k), { state: st, walk, pos } = w.home!, b = w.bodies, bench = benchAt(w)!;
  if (i < 0 || !st[HS.said] || st[HS.t] - st[HS.said] < T(o.sets) || b.frozen[i] > 0 || b.stun[i] > 0 || b.down[i] > 0) return;
  if (walk[k] === WALK.there) { if (stride(w, i, bench.x + o.at[0], bench.y + o.at[1], 0.1, LOOSE.walks)) watch(w, i); return; }
  const [mx, my] = byRing(w, [0, 0]);
  if (walk[k] <= WALK.leads && !joins(w, k, i)) return;
  const short = (pos[HP.now] >= HOME_LONG - HOME.near ? HOME_LONG : pos[HP.now] - o.by) - pos[HP.on + k];
  const s0 = nearestSeat(w, b.x[i], b.y[i]), most = s0 >= 0 && len(b.x[s0] - b.x[i], b.y[s0] - b.y[i]) > HOME.behind.past ? HOME.behind.most : HOME.most;
  const v = Math.min(most, Math.max(short > 1 ? HOME.walks : 0, pos[HP.pace] + HOME.pull * short));
  const [ox, oy] = wayAt(pos[HP.on + k], o.side), x = mx + ox, y = my + oy, away = len(x - b.x[i], y - b.y[i]), s = nearestSeat(w, x, y);
  if (away < 2) { if (short > 0) pos[HP.on + k] = Math.min(HOME_LONG, pos[HP.on + k] + (v * BODY.pace) / 60); }
  else if (s >= 0 && Math.min(len(b.x[s] - x, b.y[s] - y), len(b.x[s] - b.x[i], b.y[s] - b.y[i])) > HOME.unseen) { b.x[i] = x; b.y[i] = y; }
  if (away > 0.3) stride(w, i, x, y, 0.1, Math.min(most, v + away)); else watch(w, i);
  if (pos[HP.on + k] >= HOME_LONG - 0.5) walk[k] = WALK.there;
}
/** The two go ahead once, together, when nobody has been on their way for a while and the stair is still before them; whoever sets off before they do has them beside them instead. */
function mayLead(w: World): void {
  const { state: st, walk, pos } = w.home!, L = HOME.lead, t = st[HS.t], going = pos[HP.pace] > L.going;
  if (going || !st[HS.said]) st[HS.still] = t;
  if (st[HS.off] || !st[HS.said]) return;
  if (going && st[HS.sign]) { st[HS.sign] = st[HS.near] = 0; walk.fill(WALK.waits); }
  if (!st[HS.sign] && t - st[HS.still] >= T(L.still) && pos[HP.now] < FOOT_S - HOME.ahead) { st[HS.sign] = t; walk.fill(WALK.leads); }
}
/** Is walker k to walk beside the foremost wizard from here on? Until then they stand, or go ahead to the stair's foot and wait for the party there. */
function joins(w: World, k: number, i: number): boolean {
  const o = HOME.walkers[k], L = HOME.lead, { state: st, walk, pos } = w.home!, b = w.bodies, [mx, my] = byRing(w, [0, 0]), t = st[HS.t], s = along(b.x[i] - mx, b.y[i] - my).s;
  // (on the way to the stair, as soon as the party has come up)
  const past = pos[HP.now] - o.by, leads = walk[k] === WALK.leads;
  if (past >= FOOT_S || (pos[HP.pace] > L.going && (!leads || past > s))) { walk[k] = WALK.walks; pos[HP.on + k] = s; return true; }
  if (!leads || !st[HS.off]) { if (leads && k === 0) waves(w, i); else watch(w, i); return false; }
  if (t - st[HS.off] < k * T(L.after)) return false;
  const [x, y] = [mx + o.foot[0], my + o.foot[1]], left = Math.max(1, L.by - (t - st[HS.off]) / T(1));
  if (!stride(w, i, x, y, 0.1, Math.min(L.most, Math.max(L.walks, len(x - b.x[i], y - b.y[i]) / left)))) return false;
  if (k === 0 && !st[HS.foot]) st[HS.foot] = t;
  watch(w, i);
  return false;
}
/** The sergeant, body i, comes to where the nearest wizard sees her, looks at the machine, turns back, waves them along (homeWave), and sets off. */
function waves(w: World, i: number): void {
  const st = w.home!.state, b = w.bodies, L = HOME.lead, t = st[HS.t], s = nearestSeat(w, b.x[i], b.y[i]);
  if (!st[HS.near]) {
    const dx = s < 0 ? 0 : b.x[i] - b.x[s], dy = s < 0 ? 0 : b.y[i] - b.y[s], d = len(dx, dy);
    if (d <= L.near || t - st[HS.sign] >= T(L.over) || stride(w, i, b.x[s] + dx / d * L.to, b.y[s] + dy / d * L.to, 0.1, L.walks)) st[HS.near] = t;
    return;
  }
  const u = t - st[HS.near], [mx, my] = byRing(w, [0, 0]);
  if (u < T(L.turns)) b.face[i] = atan2Turns(my - b.y[i], mx - b.x[i]); else watch(w, i);
  if (u >= T(L.waved)) st[HS.off] = t;
}
/** Body i turns to the nearest wizard. */
function watch(w: World, i: number): void {
  const b = w.bodies, s = nearestSeat(w, b.x[i], b.y[i]);
  if (s >= 0) b.face[i] = atan2Turns(b.y[s] - b.y[i], b.x[s] - b.x[i]);
}

/** Is wizard s at their lantern: before it, or anywhere at the bench it stands on, its ends too? */
export function atLantern(w: World, s: number): boolean {
  const at = benchAt(w), to = lanternAt(w, s), b = w.bodies, o = HOME.bench;
  if (!at || !to) return false;
  const off = len(Math.max(0, Math.abs(b.x[s] - at.x) - o.long), Math.max(0, Math.abs(b.y[s] - at.y + o.north) - o.deep));
  return off < o.near || len(b.x[s] - to[0], b.y[s] - to[1]) < LESSON.light;
}

/** Each wizard's lantern as they come up to it, and the teacher's word to the first who comes near without. */
function lightLanterns(w: World): void {
  const { state: st, seat } = w.home!, b = w.bodies, at = benchAt(w);
  if (!at) return;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!isWizard(w, s)) { seat[s] = 0; continue; }
    if (seat[s]) continue;
    if (atLantern(w, s)) {
      seat[s] = st[HS.t];
      w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.benchChime, who: s, x: at.x, y: at.y });
    } else if (!st[HS.called] && len(b.x[s] - at.x - LESSON.star[0], b.y[s] - at.y - LESSON.star[1]) < HOME.called) { st[HS.called] = 1; say(w, 'yourTurn', 5, { again: 1 }); }
  }
}

/** The four soldiers stay where they fought until no wizard is near enough to see them, and go home by themselves: they are among those who wait in the court. */
function sendHome(w: World): void {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (courtFriend(w, i) < 0) continue;
    const s = nearestSeat(w, b.x[i], b.y[i]);
    if (s < 0 || len(b.x[s] - b.x[i], b.y[s] - b.y[i]) > HOME.unseen) b.kind[i] = KIND.none;
  }
}

function tickHome(w: World): void {
  const st = w.home!.state;
  if (!w.ring!.state[RS.over]) return;
  if (st[HS.t] < T(36000)) st[HS.t]++;
  follow(w);
  fallDusk(w);
  listens(w);
  mayLead(w);
  for (let k = 0; k < HOME.walkers.length; k++) walkAlong(w, k);
  sendHome(w);
  lookThere(w);
  lightLamps(w);
  if (pastFork(w)) relightWestRoad(w);   // (the road they came by, and with it the academy's other street lamps: until then every lamp that is lit is on the way)
  lightLanterns(w);
}

/** A world whose opening ends where it began, over the court's own rules (withCourtRing). */
export function withHome(m: Mode): Mode {
  const ours = (w: World, i: number): boolean => goingHome(w) && HOME.walkers.some((_, k) => homeWalker(w, k) === i);
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (w.ring && benchAt(w)) w.home = newHome(); },
    director: (w) => { m.director(w); if (w.home) tickHome(w); },
    // nobody is left to hurt anybody: whoever falls all the same (a cliff, a friend's fire) gets straight back up
    sheltered: (w, i) => (m.sheltered?.(w, i) ?? false) || goingHome(w),
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (i < MAX_SEATS && goingHome(w)) beside(w, i); },
    // (the walkers are moved here, and by nothing else)
    enemies: { ...m.enemies, allyPost: (w, i) => (ours(w, i) ? undefined : m.enemies?.allyPost?.(w, i)), allyMinds: (w, i, t) => !ours(w, i) && (m.enemies?.allyMinds?.(w, i, t) ?? true) },
    // they walk through whoever stands in their way, and never push them
    passes: (w, i) => (m.passes?.(w, i) ?? false) || ours(w, i),
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.home ? [w.home] : [])],
    checkpoints: beforeFreePlay(m.checkpoints ?? [], { id: 'end', name: 'The way back: the last fight won', apply: (w) => {
      m.checkpoints?.find((c) => c.id === 'court')?.apply(w);
      if (!w.ring) return;
      const st = w.ring.state, b = w.bodies;
      grantRoute(w, EL.arcane, ROUTE.arcane);
      st[RS.phase] = RING_PHASE.mended; st[RS.steps] = LOOSE.steps; st[RS.t] = T(60); st[RS.look] = T(LOOSE.look); st[RS.laid] = st[RS.cast] = st[RS.over] = 1;
      st[RS.her] = spawnAlly(w, ARCH.sergeant, ...byRing(w, LAST.her.at), { face: 0 }) + 1;
      if (w.court) { w.court.state[CF.phase] = FIGHT.pours; w.court.state[CF.t] = T(60); w.court.state[CF.bram] = spawnAlly(w, ARCH.soldier, ...byRing(w, LAST.bram.at), { face: 0 }) + 1; }
      [LOOSE.first, LOOSE.wide].forEach((p, k) => { layRift(w, k, ...byRing(w, p.at), p.face, p.half, 0); w.magic!.st[k] = RIFT.shut; });
      const [x, y] = byRing(w, [21, -2]);
      for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s)) { b.x[s] = x + (s >> 1) * 1.6; b.y[s] = y - 0.8 + (s & 1) * 1.6; b.face[s] = 0.75; getUp(w, s, 1); }
    } }),
  };
}
