/**
 * The harbor's last fight: goblins come back on ice floes. Once the lighthouse is mended and somebody has cast Lightning,
 * three floes drift past its rock, so that everybody sees who is coming and where to, and wait off the quay's long side.
 * When a wizard is back on the quay the first one comes in on a wave, and the others after it, each further north. The
 * wave that carries one in soaks whoever jumps off it. The last holds a brute and lands beside the haul road, whose ice
 * goes when nobody is left.
 *
 * A goblin on a floe is a body like any other: it can be hit out there, and one knocked off swims. Wizards may come out to
 * them on ice of their own: once one of a floe is hit, or a wizard is close, everybody on it turns to face them, and as soon
 * as ice touches the floe they come over it, a brute first. Fire that reaches a floe melts it: it shrinks, and with enough
 * of it breaks and takes down whoever is still aboard (nothing says so: it is there to be found). Nothing of it runs while nobody is at the harbor. Every place is counted from the store's crystal, as in harbor.ts. why: design/2026-12-24-the-fight-comes-back-to-the-quay, design/2026-12-26-fire-melts-the-floes
 */
import { ARCH } from './archetypes';
import { canAct } from './cast';
import { CELL, T } from './config';
import { turnToward } from './enemies';
import { douse, drench } from './hit';
import { len } from './geom';
import { BAY, byStore, harborPhase, isHarbor } from './harbor';
import { ICE_PHASE, inBox, openWater, splashAt, touches } from './ice';
import { LAMP_PHASE, LS, lampPhase } from './lighthouse';
import { spawnEnemy } from './spawn';
import { STORM_EDGES, WAVE, inlandAt, waveCrest, waveEvery } from './storm';
import { EL, N_EL } from './elements';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { surfAt } from './surfaces';
import { workAdd } from './work';
import { EV, KIND, MAX_BODIES, MAX_SEATS, SURF, alive, type Floes, type World } from './world';

type At = readonly [number, number];

export const FLOES = {
  /** s after the first Lightning that they come into view, and the longest they wait for it once the lighthouse is mended. */
  after: 1, anyway: 14,
  /** u/s they drift at, and u from one to the next. */
  pace: 4, apart: 10,
  /** The way they all come, past the north side of the lighthouse's rock. */
  way: [[-106, 31], [-82, 31.5], [-70, 34], [-58, 40.5], [-44, 42]] as readonly At[],
  /** The way on for each to where it waits, where it comes to rest against the quay, and the middle of where its goblins land. */
  lands: [
    { to: [[-28, 41]], rests: [-16.3, 40], ashore: [-10.8, 40] },
    { to: [[-28, 23]], rests: [-16.3, 21.7], ashore: [-10.8, 21.7] },
    { to: [[-44, 26], [-25, 13.4]], rests: [-13.3, 13.2], ashore: [-6.8, 12.6] },
  ] as readonly { readonly to: readonly At[]; readonly rests: At; readonly ashore: At }[],
  /** Goblins on each for one wizard, more for each friend; and brutes on the last, for one or two wizards and for more. */
  crew: [4, 2], brutes: [1, 2],
  /** How many are on the last for one wizard, the brute among them. */
  alone: 3,
  /** s the first that lands waits at most for a wizard on the quay: s over again for each before it that lost everybody out there. */
  waits: 45,
  /** The next comes in once no more than this many of those ashore are left (and one more a friend), or after so many s. */
  left: 1, next: 12,
  /** s a goblin is in the air, and s from one to the next. */
  jump: 0.5, each: 0.07,
  /** s that the wave is over the quay's edge before the floe is there: whoever jumps lands in its water. */
  behind: 0.3,
  /** u from a floe's middle within which a wizard rouses everybody on it, s that a hit on one of them does, and turns/s they turn at. */
  sees: 9, angry: 6, turns: 1.5,
  /** u past a floe's rim, which is ragged, that ice counts as touching it, and the nearest and furthest past the rim that they come down on it. */
  touch: 1.2, lands0: 0.3, far: 2.2,
  /** u of open water at most between where they come down and the wizard they go for. */
  breaks: 1,
  /** s from one goblin's jump on to your ice to the next, and after a brute's. */
  each1: 0.35, eachBig: 0.7,
  /** s an empty floe takes to go under. */
  sinks: 2.5,
  /** Fire runes that melt a floe for one wizard, and more for each friend: a cast that reaches it counts all of its own, a flame held on it so many of its own a second. */
  melts: [3, 1], held: 1,
  /** s at least that a floe takes to melt, however much Fire it gets, the share of its reach it loses by then, s it then takes to go under with its crew, and the share of that after which the sea has put out whoever burns. */
  thaws: 1.2, shrinks: 0.4, goes: 2.2, douses: 0.35,
} as const;

export const FLOE_PHASE = { none: 0, coming: 1, won: 2 } as const;
/** w.floes.state slots; `in` and `crew` hold one a floe. */
export const FL = {
  phase: 0,
  /** Ticks since they set out (before that: since the lighthouse was mended), and that the first has waited for somebody on the quay (before that: since the first Lightning). */
  t: 1, waited: 2,
  /** Ticks since the last one landed; T(999) or more: none has yet. */
  gap: 3,
  /** Ticks since it began to come in, plus one (0: not yet). */
  in: 4,
  /** How many it set out with. */
  crew: 7,
  /** Ticks until the next goblin may jump off it on to a wizard's ice. */
  over: 10,
  /** Ticks since Fire broke it, plus one (0: it hasn't). */
  broke: 13,
} as const;
/** w.ice.ours of a goblin on a floe, or in the air off one. */
export const RIDES = 4;

export const newFloes = (): Floes => ({ state: new Int32Array(16), heat: new Float64Array(3), melt: new Float64Array(3), at: new Float64Array(6), on: new Uint8Array(MAX_BODIES), air: new Int32Array(MAX_BODIES), toX: new Float64Array(MAX_BODIES), toY: new Float64Array(MAX_BODIES) });

export const floePhase = (w: World): number => (isHarbor(w) && w.floes ? w.floes.state[FL.phase] : FLOE_PHASE.none);
/** Is somebody of theirs still to be beaten? */
export const floesComing = (w: World): boolean => floePhase(w) === FLOE_PHASE.coming;

/** The fight as it is once it is long won, for starting past it. */
export function floesGone(w: World): void { const st = w.floes!.state; st[FL.phase] = FLOE_PHASE.won; for (let k = 0; k < FLOES.lands.length; k++) st[FL.in + k] = T(600); }

const party = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(1, n); };
/** How far a floe reaches from its middle, u. */
export const floeSize = (w: World, k: number): number => Math.min(3, 1.15 * Math.sqrt(w.floes!.state[FL.crew + k])) * (1 - FLOES.shrinks * w.floes!.melt[k]);
/** Has Fire broken floe k: it goes under, or is gone? */
export const floeBroke = (w: World, k: number): boolean => w.floes!.state[FL.broke + k] > 0;

/** Where floe k would be after drifting `u` along its way: it slows over the last 4 u. */
function along(k: number, u: number): [number, number] {
  const way = [...FLOES.way, ...FLOES.lands[k].to];
  let whole = 0;
  for (let j = 1; j < way.length; j++) whole += len(way[j][0] - way[j - 1][0], way[j][1] - way[j - 1][1]);
  const slow = u - (whole - 4);
  let left = Math.max(0, slow > 0 ? whole - 4 + slow / (1 + slow / 4) : u);
  for (let j = 1; ; j++) {
    const [ax, ay] = way[j - 1], [bx, by] = way[j], d = len(bx - ax, by - ay);
    if (left > d && j < way.length - 1) { left -= d; continue; }
    return [ax + ((bx - ax) * left) / d, ay + ((by - ay) * left) / d];
  }
}
const waits = (k: number): At => { const { to } = FLOES.lands[k]; return to[to.length - 1]; };
/** Ticks floe k takes to come in: it keeps pace with the wave. */
export const rideIn = (k: number): number => { const { rests } = FLOES.lands[k], [x, y] = waits(k); return Math.round((len(rests[0] - x, rests[1] - y) / WAVE.pace) * T(1)); };
/** The middle of floe k, from the crystal, at `alpha` of a tick on; undefined before it is there and once it has gone under. */
export function floeAt(w: World, k: number, alpha = 0): [number, number] | undefined {
  const st = w.floes!.state, u = ((st[FL.t] + alpha) / T(1)) * FLOES.pace - k * FLOES.apart, came = st[FL.in + k];
  if (st[FL.phase] === FLOE_PHASE.none || u < 0 || floeSunk(w, k, alpha) >= 1) return undefined;
  const [x, y] = along(k, u);
  if (!came) return [x, y];
  const [rx, ry] = FLOES.lands[k].rests, f = Math.min(1, (came - 1 + alpha) / rideIn(k));
  return [x + (rx - x) * f, y + (ry - y) * f];
}
/** How far floe k has gone under since it came in, 0 to 1. */
export function floeSunk(w: World, k: number, alpha = 0): number {
  const came = w.floes!.state[FL.in + k], broke = w.floes!.state[FL.broke + k];
  if (broke) return Math.min(1, (broke - 1 + alpha) / T(FLOES.goes));
  return came ? Math.max(0, Math.min(1, (came - 1 + alpha - rideIn(k) - T(1.2)) / T(FLOES.sinks))) : 0;
}
/** How far through its jump body i is, 0 to 1; undefined if it isn't in one. */
export function jumping(w: World, i: number, alpha = 0): number | undefined {
  const left = w.floes ? w.floes.air[i] : 0;
  return left && left <= T(FLOES.jump) ? Math.min(1, 1 - (left - alpha) / T(FLOES.jump)) : undefined;
}
/** Is body i a goblin on a floe, or in the air off one? */
export const rides = (w: World, i: number): boolean => !!w.floes && !!w.ice && w.ice.ours[i] === RIDES;

/** The nth of `n` round a middle, evenly spread over a circle of radius r: the first is in the middle. */
const spread = (n: number, of: number, r: number): At => { const d = r * Math.sqrt(n / of), a = n * 0.381966; return [d * cosTurns(a), d * sinTurns(a)]; };

function board(w: World, k: number): void {
  const st = w.floes!.state, [x, y] = byStore(w, FLOES.way[0]), big = k === FLOES.lands.length - 1 ? FLOES.brutes[party(w) > 2 ? 1 : 0] : 0, n = Math.max(big, st[FL.crew + k]);
  w.floes!.at[k * 2] = FLOES.way[0][0]; w.floes!.at[k * 2 + 1] = FLOES.way[0][1];
  for (let j = 0; j < n; j++) {
    const [dx, dy] = spread(j, n, floeSize(w, k) - 0.5), i = spawnEnemy(w, j < big ? ARCH.brute : ARCH.swarmer, x + dx, y + dy);
    if (i < 0) continue;
    w.ice!.ours[i] = RIDES; w.floes!.on[i] = k + 1; w.bodies.face[i] = 0;
  }
}

/** Is a wizard on their feet back on the quay, or on its broken causeway? */
function back(w: World): boolean {
  const b = w.bodies, [ox, oy] = byStore(w, [0, 0]);
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.kind[s] === KIND.wizard && !b.downed[s] && BAY.land.some((l) => inBox(l, b.x[s] - ox, b.y[s] - oy))) return true;
  return false;
}
/** Ticks until the next wave that floe k can still ride in on comes over the quay where it lands. */
function wave(w: World, k: number): number {
  const over = inlandAt(w, ...byStore(w, FLOES.lands[k].ashore), STORM_EDGES.shore), every = waveEvery();
  if (!over) return rideIn(k);
  const to = Math.ceil(((over.edge - waveCrest(w)) / WAVE.pace) * T(1)) + T(FLOES.behind) - rideIn(k);
  return rideIn(k) + (((to % every) + every) % every);
}

/** The fight is over: the floes still there go on sinking. */
function sinkAll(w: World): void {
  const st = w.floes!.state;
  if (FLOES.lands.every((_, k) => floeSunk(w, k) >= 1)) return;
  thaw(w);
  st[FL.t]++;
  for (let k = 0; k < FLOES.lands.length; k++) st[FL.in + k]++;
}

/** The share of a whole cast's heat that a held flame gives in `ticks`. */
export const heldHeat = (ticks: number): number => (ticks / T(1)) * FLOES.held;
/** A cast that may touch the floes: its Fire heats each that `inside` reaches while its crew hasn't jumped. `share`: of a whole cast's heat. No heat in Fire that heals, or that Water goes with. */
export function castOnFloes(w: World, counts: Uint8Array, at: number, inside: (px: number, py: number) => boolean, share = 1): void {
  if (!share || !floesComing(w)) return;
  const f = w.floes!, st = f.state, fire = counts[at * N_EL + EL.fire - 1], [ox, oy] = byStore(w, [0, 0]);
  if (!fire || counts[at * N_EL + EL.water - 1] || counts[at * N_EL + EL.life - 1]) return;
  for (let k = 0; k < FLOES.lands.length; k++) {
    if (floeBroke(w, k) || st[FL.in + k] > rideIn(k) || !floeAt(w, k)) continue;
    const x = ox + f.at[k * 2], y = oy + f.at[k * 2 + 1], r = floeSize(w, k);
    if (!touches(inside, x, y, r)) continue;
    f.heat[k] = Math.min(1, f.heat[k] + (fire * share) / (FLOES.melts[0] + FLOES.melts[1] * (party(w) - 1)));
    // it steams
    if (share >= 1 || w.clock[0] % T(0.5) < T(share)) for (let n = 0; n < 3; n++) { const [dx, dy] = spread(n + 0.4 * f.heat[k], 3, r * 0.8); w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.quench, who: -1, x: x + dx, y: y + dy }); }
  }
}
/** The floes melt as far as Fire has heated them; one that is all melted breaks, and once it has gone under its crew is gone with it. */
function thaw(w: World): void {
  const f = w.floes!, st = f.state, b = w.bodies, [ox, oy] = byStore(w, [0, 0]);
  for (let k = 0; k < FLOES.lands.length; k++) {
    const x = ox + f.at[k * 2], y = oy + f.at[k * 2 + 1], n = st[FL.broke + k];
    if (!n) {
      if (f.melt[k] < f.heat[k]) f.melt[k] = Math.min(f.heat[k], f.melt[k] + 1 / T(FLOES.thaws));
      // (one whose crew has jumped goes under by itself)
      if (f.melt[k] >= 1 && st[FL.in + k] <= rideIn(k)) { st[FL.broke + k] = 1; splashAt(w, x, y, 1.6); }
      continue;
    }
    if (n > T(FLOES.goes)) continue;
    st[FL.broke + k]++;
    // the last is seen of them
    if (n === Math.round(T(FLOES.goes) * 0.8)) splashAt(w, x, y, 1.6);
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      if (!rides(w, i) || f.on[i] !== k + 1 || !alive(w, i)) continue;
      if (n >= T(FLOES.goes * FLOES.douses)) {
        if (b.burn[i]) w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.quench, who: -1, x: b.x[i], y: b.y[i] });
        b.scald[i] = 0; drench(w, i); douse(w, i);
      }
      if (n === T(FLOES.goes)) { b.kind[i] = KIND.none; w.ice!.ours[i] = f.on[i] = 0; }
    }
    if (n < T(FLOES.goes)) continue;
    if (st[FL.in + k]) {
      // (it was on its way in as the first of all: the next is that now, and waits for somebody on the quay)
      if (!FLOES.lands.some((_, j) => st[FL.in + j] && !floeBroke(w, j))) { st[FL.gap] = T(999); st[FL.waited] = 0; }
      st[FL.in + k] = T(600);
      continue;
    }
    // it lands nowhere. If it was the next to land: before the first landing it doesn't count as one, and after it the wait for the next starts again
    const turn = FLOES.lands.every((_, j) => j >= k || st[FL.in + j] > 0);
    st[FL.in + k] = T(600);
    if (!turn) continue;
    if (st[FL.gap] >= T(999)) st[FL.waited] = 0; else st[FL.gap] = 0;
  }
}

/** One tick of the fight; true as it is won. */
export function tickFloes(w: World): boolean {
  const f = w.floes!, st = f.state, b = w.bodies, lamp = w.lamp!.state;
  if (harborPhase(w) !== ICE_PHASE.over || lampPhase(w) !== LAMP_PHASE.mended) return false;
  if (st[FL.phase] === FLOE_PHASE.won) { sinkAll(w); return false; }
  st[FL.t]++;
  if (st[FL.phase] === FLOE_PHASE.none) {
    if (lamp[LS.cast]) st[FL.waited]++;
    if (st[FL.waited] < T(FLOES.after) && st[FL.t] < T(FLOES.anyway)) return false;
    st[FL.phase] = FLOE_PHASE.coming; st[FL.t] = st[FL.waited] = 0; st[FL.gap] = T(999);
    for (let k = 0; k < FLOES.lands.length; k++) st[FL.crew + k] = party(w) === 1 && k === FLOES.lands.length - 1 ? FLOES.alone : FLOES.crew[0] + FLOES.crew[1] * (party(w) - 1);
  }
  thaw(w);
  let ashore = 0, next = -1, out = 0;
  const aboard = [0, 0, 0];
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.ice!.ours[i] && alive(w, i) && b.kind[i] === KIND.enemy) { if (rides(w, i) && f.on[i]) aboard[f.on[i] - 1]++; else ashore++; }
  for (let k = 0; k < FLOES.lands.length; k++) {
    const u = (st[FL.t] / T(1)) * FLOES.pace - k * FLOES.apart, now = st[FL.t] === Math.ceil((k * FLOES.apart * T(1)) / FLOES.pace);
    if (now) { board(w, k); aboard[k] = 1; }
    if (u < 0) out++;
    if (floeBroke(w, k)) continue; // (thaw has it)
    if (st[FL.in + k]) st[FL.in + k]++;
    else if (next < 0) next = k;
    if (st[FL.in + k] === rideIn(k) + 1) leap(w, k);
    else if (!st[FL.in + k] && aboard[k]) { const t = rousedBy(w, k); if (t >= 0) boardIce(w, k, t); }
  }
  if (next >= 0) {
    const [x, y] = [f.at[next * 2], f.at[next * 2 + 1]], [wx, wy] = waits(next), there = len(x - wx, y - wy) < 1.2, first = st[FL.gap] >= T(999), empty = !aboard[next];
    st[FL.gap]++;
    if (there && first) st[FL.waited]++;
    // (one that nobody is left on comes in all the same, waiting for no landing and, before the first, not counting as one, and goes under there)
    const calls = there && (empty || (first ? back(w) || st[FL.waited] > T(FLOES.waits) : ashore <= FLOES.left + party(w) - 1 || st[FL.gap] >= T(FLOES.next)));
    if (calls && wave(w, next) <= rideIn(next) + 1) { st[FL.in + next] = 1; if (empty && first) st[FL.waited] = 0; else st[FL.gap] = 0; }
  }
  if (next >= 0 || out || ashore || aboard[0] + aboard[1] + aboard[2]) return false;
  st[FL.phase] = FLOE_PHASE.won;
  return true;
}

/** The wizard on their feet nearest to the middle of floe k whom everybody on it answers, or -1: one is close, or one of the crew was just hit. */
export function rousedBy(w: World, k: number): number {
  const f = w.floes!, b = w.bodies, [ox, oy] = byStore(w, [0, 0]), x = ox + f.at[k * 2], y = oy + f.at[k * 2 + 1];
  if (f.state[FL.phase] !== FLOE_PHASE.coming) return -1;
  let who = -1, d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || b.kind[s] !== KIND.wizard || b.downed[s]) continue;
    const e = len(b.x[s] - x, b.y[s] - y);
    if (e < d) { d = e; who = s; }
  }
  if (who < 0 || d <= FLOES.sees) return who;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (f.on[i] === k + 1 && rides(w, i) && b.lastHit[i] > 0 && w.clock[0] - b.lastHit[i] < T(FLOES.angry)) return who;
  return -1;
}
/** Is body i going under with the floe that Fire broke under it? */
export const goesUnder = (w: World, i: number): boolean => rides(w, i) && w.floes!.on[i] > 0 && floeBroke(w, w.floes!.on[i] - 1);
/** Does body i stand on its floe and shake its weapon, at a wizard it can't reach or because the floe goes down under it? `roused`: rousedBy of its floe, for a caller who has it. */
export const braces = (w: World, i: number, roused = (k: number): number => rousedBy(w, k)): boolean => rides(w, i) && !!w.floes!.on[i] && !w.floes!.air[i] && canAct(w, i) && (floeBroke(w, w.floes!.on[i] - 1) || roused(w.floes!.on[i] - 1) >= 0);

/** Ice touches floe k: they come over it at wizard t, one after the other, as there is room for them to come down. */
function boardIce(w: World, k: number, t: number): void {
  const f = w.floes!, st = f.state, b = w.bodies, [ox, oy] = byStore(w, [0, 0]), x = ox + f.at[k * 2], y = oy + f.at[k * 2 + 1], r = floeSize(w, k), out = r + FLOES.far;
  if (st[FL.over + k] > 0) { st[FL.over + k]--; return; }
  // (whoever comes ashore out here has to have somebody to go for, or it would swim home)
  if (len(b.x[t] - x, b.y[t] - y) > BAY.nears) return;
  let who = -1, best = Infinity;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!rides(w, i) || f.on[i] !== k + 1 || !alive(w, i) || !canAct(w, i)) continue;
    const d = len(b.x[i] - b.x[t], b.y[i] - b.y[t]) - (b.arch[i] === ARCH.brute ? 1000 : 0);
    if (d < best) { best = d; who = i; }
  }
  if (who < 0) return;
  const wide = 2 * Math.ceil(out / CELL) + 1;
  workAdd('floe rim cells', wide * wide);
  let touches = false, tx = 0, ty = 0, near = Infinity;
  for (let gy = -Math.ceil(out / CELL); gy <= out / CELL; gy++) for (let gx = -Math.ceil(out / CELL); gx <= out / CELL; gx++) {
    const px = x + gx * CELL, py = y + gy * CELL, d = len(px - x, py - y) - r;
    if (d < 0 || d > FLOES.far || surfAt(w, px, py) !== SURF.floe) continue;
    if (d <= FLOES.touch) touches = true;
    const cost = len(px - b.x[t], py - b.y[t]) + len(px - b.x[who], py - b.y[who]);
    if (d >= FLOES.lands0 && cost < near && roomAt(w, who, px, py) && leads(w, px, py, t)) { near = cost; tx = px; ty = py; }
  }
  if (!touches || near === Infinity) return;
  st[FL.over + k] = T(b.arch[who] === ARCH.brute ? FLOES.eachBig : FLOES.each1);
  leapTo(w, who, tx, ty, 0);
}
/** Can one who comes down at (x, y) walk to wizard t, straight over the ice? */
function leads(w: World, x: number, y: number, t: number): boolean {
  const dx = w.bodies.x[t] - x, dy = w.bodies.y[t] - y, n = Math.ceil(len(dx, dy) / CELL);
  let gap = 0;
  for (let k = 1; k < n; k++) if (openWater(w, x + (dx * k) / n, y + (dy * k) / n)) gap += CELL;
  return gap <= FLOES.breaks;
}
/** Is there room for body i to come down at (x, y): nobody stands there, or is on the way there? */
function roomAt(w: World, i: number, x: number, y: number): boolean {
  const b = w.bodies, f = w.floes!;
  for (let j = 0; j < MAX_BODIES; j++) {
    if (j === i || !alive(w, j) || !b.kind[j]) continue;
    const air = j >= MAX_SEATS && f.air[j] > 0, d = air ? len(f.toX[j] - x, f.toY[j] - y) : len(b.x[j] - x, b.y[j] - y);
    if (d < (b.r[i] + b.r[j]) * 0.9) return false;
  }
  return true;
}

/** Goblin i jumps to (x, y), `nth` in a row of them: in the air it is like one on a floe. */
export function leapTo(w: World, i: number, x: number, y: number, nth: number): void {
  const f = w.floes!, b = w.bodies;
  w.ice!.ours[i] = RIDES; f.on[i] = 0; f.air[i] = T(FLOES.jump) + nth * T(FLOES.each); f.toX[i] = x; f.toY[i] = y;
  b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
}
/** Whoever is on floe k jumps ashore, one after the other. */
function leap(w: World, k: number): void {
  const f = w.floes!, [x, y] = byStore(w, FLOES.lands[k].ashore), who: number[] = [];
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (rides(w, i) && f.on[i] === k + 1 && alive(w, i)) who.push(i);
  who.forEach((i, n) => {
    const [dx, dy] = spread(n, who.length, 0.75 * Math.sqrt(who.length) + 0.3);
    leapTo(w, i, x + dx, y + dy, n);
  });
}

/** After everybody has moved: the floes carry whoever is on them, and the jumps go on. */
export function lateFloes(w: World): void {
  const f = w.floes!, b = w.bodies;
  if (f.state[FL.phase] !== FLOE_PHASE.coming) return;
  const [ox, oy] = byStore(w, [0, 0]), go = [0, 0, 0, 0, 0, 0];
  for (let k = 0; k < FLOES.lands.length; k++) {
    const p = floeAt(w, k);
    if (!p) continue;
    for (const a of [0, 1]) { go[k * 2 + a] = p[a] - f.at[k * 2 + a]; f.at[k * 2 + a] = p[a]; }
  }
  const at = [0, 1, 2].map((k) => rousedBy(w, k)), size = [0, 1, 2].map((k) => floeSize(w, k));
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!rides(w, i) || !alive(w, i)) continue;
    if (f.air[i]) {
      const n = f.air[i]--;
      if (n > T(FLOES.jump)) continue;
      b.x[i] += (f.toX[i] - b.x[i]) / n; b.y[i] += (f.toY[i] - b.y[i]) / n;
      if (n === 1) w.ice!.ours[i] = 3;
      continue;
    }
    const k = f.on[i] - 1, t = canAct(w, i) ? at[k] : -1;
    if (t >= 0) turnToward(w, i, atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i]), FLOES.turns);
    b.x[i] += go[k * 2]; b.y[i] += go[k * 2 + 1];
    const dx = b.x[i] - ox - f.at[k * 2], dy = b.y[i] - oy - f.at[k * 2 + 1], d = len(dx, dy);
    // as it melts they crowd together, unless a blow has them flying
    if (f.melt[k] && d > size[k] - 0.3 && len(b.kx[i], b.ky[i]) < 1) { const in0 = Math.max(0, size[k] - 0.3) / d; b.x[i] -= dx * (1 - in0); b.y[i] -= dy * (1 - in0); }
    // knocked off it, it swims
    else if (d > size[k] + 0.3) { f.on[i] = 0; w.ice!.ours[i] = 3; }
  }
}
