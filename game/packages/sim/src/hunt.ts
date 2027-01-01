/**
 * Enemies who keep up with somebody who runs (config HUNT), in the modes that have it (mode.ts hunts): they run when you get
 * away and walk up close, some make for where you will be, a blow follows you until it lands, and who shoots aims ahead of a walker.
 * Everything follows from where the bodies stand and how they move, so it adds nothing to a world's state.
 * why: design/2026-12-26-running-is-not-winning
 */
import { ARCHETYPES, ATTACK } from './archetypes';
import { bulldozes } from './auras';
import { BODY, HUNT } from './config';
import { angleDiff, len } from './geom';
import { clearWay } from './nav';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { walkOf } from './walls';
import { KIND, MAX_SEATS, type World } from './world';

const share = (v: number): number => Math.max(0, Math.min(1, v));

/** The pace enemy i runs at when its target gets away, u/s; 0 for whoever never runs (its run is no faster than its walk). */
export function runOf(w: World, i: number): number {
  if (!w.mode.hunts || w.bodies.kind[i] !== KIND.enemy) return 0;
  const a = ARCHETYPES[w.bodies.arch[i]], run = (HUNT.run as Record<string, number>)[a.id] ?? 0;
  return a.speed > 0 && run > a.speed ? run : 0;
}

/** Enemy i's pace after body t, `gap` u off, as a multiple of its walk: up to a run when t is far off or walking away from it, and for who shoots only while t is far off (nearOf). */
export function huntPace(w: World, i: number, t: number, gap: number): number {
  const run = runOf(w, i), walk = ARCHETYPES[w.bodies.arch[i]].speed;
  if (!run) return 1;
  const b = w.bodies, dx = b.x[t] - b.x[i], dy = b.y[t] - b.y[i], d = len(dx, dy) || 1;
  // (nearer than that it walks, so you can catch one, unless its place is on another side of you)
  if (shoots(w, i)) {
    const spot = ringSpot(w, i, t, ARCHETYPES[b.arch[i]].bolt?.keepAway ?? 0), far = spot ? len(spot[0] - b.x[i], spot[1] - b.y[i]) : 0;
    return 1 + (run / walk - 1) * Math.max(share((d - nearOf(w, i)) / RUNS_IN), share(far / STRAY - 1));
  }
  const off = (b.vx[t] * dx + b.vy[t] * dy) / d / BODY.walkSpeed;
  const k = Math.max(share((gap - HUNT.from) / Math.max(0.1, HUNT.full - HUNT.from)), share(off));
  return 1 + (run / walk - 1) * k;
}

/** Where enemy i heads off wizard t, who walks past it or away: ahead of them, as far as it takes it to get there. null: it goes straight for them, as for one who comes at it, or it shoots. */
export function cutSpot(w: World, i: number, t: number, gap: number, speed: number): [number, number] | null {
  if (t >= MAX_SEATS || gap < HUNT.from || !runOf(w, i) || shoots(w, i) || (i * 0.7548776662) % 1 >= HUNT.cut) return null;
  const b = w.bodies, s = Math.min(HUNT.ahead, gap / Math.max(1, speed));
  const v = len(b.vx[t], b.vy[t]), dx = b.x[t] - b.x[i], dy = b.y[t] - b.y[i];
  if (v < BODY.walkSpeed * 0.4 || b.vx[t] * dx + b.vy[t] * dy < -0.3 * v * len(dx, dy)) return null;
  const x = b.x[t] + b.vx[t] * s, y = b.y[t] + b.vy[t] * s;
  return clearWay(w, b.x[i], b.y[i], x, y) ? [x, y] : null;
}

/** How far ahead of wizard t a shot that leaves in `waits` s and flies at `v` u/s is aimed, u: over as much of their walk as it takes to get there. */
export function leadOf(w: World, i: number, t: number, waits: number, v: number): [number, number] {
  if (!w.mode.hunts || t >= MAX_SEATS || w.bodies.kind[i] !== KIND.enemy) return [0, 0];
  const b = w.bodies, dx = b.x[t] - b.x[i], dy = b.y[t] - b.y[i], d = len(dx, dy), round = ARCHETYPES[b.arch[i]].attack === ATTACK.bolt ? HUNT.round : 0, s = (HUNT.lead + (1 - HUNT.lead) * round) * (waits + d / v);
  if (!round) return walkOf(w, t, s);
  // round the shooter at the speed they cross its view: by the chord of that bow
  const half = Math.max(-0.25, Math.min(0.25, (round * s * (dx * b.vy[t] - dy * b.vx[t])) / Math.max(4, d * d) / (4 * Math.PI))), sin = sinTurns(half), short = Math.abs(half) < 1e-4 ? 1 : sin / (half * 2 * Math.PI);
  return walkOf(w, t, s, [cosTurns(half) * short, sin * short]);
}

/** How fast enemy i goes after body t while it winds up a blow, u/s: at least HUNT.step, or as fast as it runs; `speed` is its pace now. 0: it stands to swing. */
export function lungeOf(w: World, i: number, t: number, gap: number, speed: number): number {
  const walk = ARCHETYPES[w.bodies.arch[i]].speed;
  if (!w.mode.hunts || w.bodies.kind[i] !== KIND.enemy || !walk) return 0;
  return speed * Math.max(1, HUNT.step / (walk * huntPace(w, i, t, gap))) * HUNT.lunge;
}

/** Slower than this, u/s, nobody is walking: what friction leaves of a walk never quite ends. */
const STANDS = 0.1;
/** How fast wizard s walks into enemy e, u/s, and it into them. */
function closing(w: World, s: number, e: number): [mine: number, its: number] {
  const b = w.bodies, dx = b.x[e] - b.x[s], dy = b.y[e] - b.y[s], d = len(dx, dy) || 1;
  const mine = (b.vx[s] * dx + b.vy[s] * dy) / d, its = -(b.vx[e] * dx + b.vy[e] * dy) / d;
  return [mine > STANDS ? mine : 0, its > STANDS ? its : 0];
}

/**
 * How wide enemy e is in the way of wizard s who walks into it, u from its middle: as wide as it is drawn (Archetype.space), but never
 * so wide that its own blow falls short. Its radius for anybody else and for a Bulldoze, and once it lies on the ground.
 */
export function barsAt(w: World, s: number, e: number): number {
  const b = w.bodies, a = ARCHETYPES[b.arch[e]], r = b.r[e];
  if (!w.mode.hunts || !a.space || b.kind[s] !== KIND.wizard || b.down[e] > 0 || closing(w, s, e)[0] <= 0 || bulldozes(w, s)) return r;
  return r + Math.max(0, Math.min(a.space, r + a.reach - 0.1) - r) * HUNT.hold;
}

/**
 * How much of an overlap wizard s gives when they and enemy e meet, 0..1: all of it if they walked into it, none if it walked into
 * them, half when neither did. Past its radius (barsAt) only they give. A heavy one never gives way; one that lies on the ground does.
 * Under Bulldoze it is the enemy who gives all of it, and a heavy one half.
 */
export function wizardGives(w: World, s: number, e: number): number {
  const b = w.bodies;
  if (!w.mode.hunts || b.down[e] > 0) return 0.5;
  if (bulldozes(w, s)) return ARCHETYPES[b.arch[e]].heavy ? 0.5 : 0;
  if (len(b.x[e] - b.x[s], b.y[e] - b.y[s]) >= b.r[s] + b.r[e]) return 1;
  const [mine, its] = closing(w, s, e), all = ARCHETYPES[b.arch[e]].heavy ? 1 : mine + its > 0 ? mine / (mine + its) : 0.5;
  return 0.5 + (all - 0.5) * HUNT.hold;
}

/** Somebody who fights from afar and picks where they stand. */
const shoots = (w: World, j: number): boolean => { const b = w.bodies, a = ARCHETYPES[b.arch[j]]; return b.kind[j] === KIND.enemy && b.hp[j] > 0 && a.speed > 0 && !!(a.bolt || a.keeps); };
/** How near enemy i, who fights from afar, comes in a hurry, u: halfway between the distance it likes and the end of its range, so that it still reaches who walks on. */
const nearOf = (w: World, i: number): number => { const a = ARCHETYPES[w.bodies.arch[i]], keep = a.bolt?.keepAway ?? a.keeps ?? 0; return (keep + Math.max(a.reach, keep)) / 2; };
/** How far past that it is at a full run, u. */
const RUNS_IN = 1;
/** Has another who shoots a place at (x, y), or nearer to it than half of HUNT.apart, before enemy i? Whoever is nearest to it has it. */
export function taken(w: World, i: number, x: number, y: number): boolean {
  if (!w.mode.hunts || w.bodies.kind[i] !== KIND.enemy) return false;
  const b = w.bodies, mine = len(b.x[i] - x, b.y[i] - y);
  for (let j = MAX_SEATS; j < b.kind.length; j++) {
    if (j === i || !shoots(w, j)) continue;
    const d = len(b.x[j] - x, b.y[j] - y);
    if (d < HUNT.apart / 2 && (d < mine || (d === mine && j < i))) return true;
  }
  return false;
}
/**
 * Where enemy i, who shoots and is far from (tx, ty) (nearOf), goes: their places are HUNT.abreast u from each other on an arc round
 * the wizard (less when they are many), in the order they come in, and those who are wider apart already stay so.
 */
function abreast(w: World, i: number, tx: number, ty: number, r: number): [number, number] {
  const b = w.bodies, mine = atan2Turns(b.y[i] - ty, b.x[i] - tx);
  let n = 1, before = 0, sum = 0, least = 0, most = 0;
  for (let j = MAX_SEATS; j < b.kind.length; j++) {
    if (j === i || !shoots(w, j) || b.target[j] !== b.target[i]) continue;
    const off = angleDiff(atan2Turns(b.y[j] - ty, b.x[j] - tx), mine);
    if (Math.abs(off) > 0.25) continue; // on another side of them already
    n++; sum += off; least = Math.min(least, off); most = Math.max(most, off);
    if (off < 0 || (off === 0 && j < i)) before++;
  }
  const each = Math.max((most - least) / Math.max(1, n - 1), Math.min(HUNT.abreast / (r * 2 * Math.PI), 0.5 / n));
  const to = mine + sum / n + (before - (n - 1) / 2) * each;
  return [tx + cosTurns(to) * r, ty + sinTurns(to) * r];
}
/** One who surrounds: an archer, who can run to its place. */
const rings = (w: World, j: number): boolean => shoots(w, j) && ARCHETYPES[w.bodies.arch[j]].attack === ATTACK.bolt && runOf(w, j) > 0;
/**
 * Where archer i's place is round wizard t, `r` u off, or the next step on its way round; null where nobody surrounds, or its way is
 * shut. The places are HUNT.ring of the whole way round, as far from each other as they can be, in the order the archers stand in
 * now, so nobody crosses another's way. In the middle is where t will be in HUNT.before s.
 */
export function ringSpot(w: World, i: number, t: number, r: number): [number, number] | null {
  if (!HUNT.ring || !w.mode.hunts || t >= MAX_SEATS || !rings(w, i)) return null;
  const b = w.bodies, [wx, wy] = walkOf(w, t, HUNT.before), cx = b.x[t] + wx, cy = b.y[t] + wy, mine = atan2Turns(b.y[i] - cy, b.x[i] - cx);
  let n = 1, before = 0, sum = 0;
  for (let j = MAX_SEATS; j < b.kind.length; j++) {
    if (j === i || b.target[j] !== b.target[i] || !rings(w, j)) continue;
    const off = angleDiff(atan2Turns(b.y[j] - cy, b.x[j] - cx), mine);
    n++; sum += off;
    if (off < 0 || (off === 0 && j < i)) before++;
  }
  // (no more than a sixth of the way round at a time: straight to the other side leads past the wizard)
  const to = mine + Math.max(-1 / 6, Math.min(1 / 6, sum / n + ((before - (n - 1) / 2) / n) * HUNT.ring)), x = cx + cosTurns(to) * r, y = cy + sinTurns(to) * r;
  return clearWay(w, b.x[i], b.y[i], x, y) ? [x, y] : null;
}
/** One of those who run to a runner's sides: of the kinds that open out round you (fan.ts), and by its slot among the HUNT.flank who do. */
const flanks = (w: World, j: number): boolean => { const b = w.bodies; return b.kind[j] === KIND.enemy && b.hp[j] > 0 && !!ARCHETYPES[b.arch[j]].fans && (j * 0.618034) % 1 < HUNT.flank; };
const TURN_IN = 2;
/**
 * Where enemy i runs to get to a side of wizard t, who is on the move, instead of after them; null: it goes in, being within half
 * HUNT.wide of them. The places are as far from each other as they can be round where t will be in HUNT.before s, in the order they come in.
 * Over the last TURN_IN u before it goes in, its way bends from the place to the wizard, so that nobody turns back and forth at the edge.
 */
export function flankSpot(w: World, i: number, t: number, gap: number): [number, number] | null {
  if (!HUNT.flank || !w.mode.hunts || t >= MAX_SEATS || gap < HUNT.wide / 2 || !flanks(w, i)) return null;
  const b = w.bodies; if (len(b.vx[t], b.vy[t]) < BODY.walkSpeed * 0.4) return null;
  const [wx, wy] = walkOf(w, t, HUNT.before), cx = b.x[t] + wx, cy = b.y[t] + wy, mine = atan2Turns(b.y[i] - cy, b.x[i] - cx);
  let n = 1, before = 0, sum = 0;
  for (let j = MAX_SEATS; j < b.kind.length; j++) {
    if (j === i || b.target[j] !== t || !flanks(w, j)) continue;
    const off = angleDiff(atan2Turns(b.y[j] - cy, b.x[j] - cx), mine);
    n++; sum += off;
    if (off < 0 || (off === 0 && j < i)) before++;
  }
  const to = mine + Math.max(-1 / 6, Math.min(1 / 6, sum / n + (before - (n - 1) / 2) / n)), x = cx + cosTurns(to) * HUNT.wide, y = cy + sinTurns(to) * HUNT.wide, out = Math.min(1, (gap - HUNT.wide / 2) / TURN_IN);
  return clearWay(w, b.x[i], b.y[i], x, y) ? [b.x[t] + (x - b.x[t]) * out, b.y[t] + (y - b.y[t]) * out] : null;
}
/** From how far off its place in a ring an archer starts to run there, u; twice that far it is at full pace. */
const STRAY = 1.5;
/** The spot (x, y) enemy i shoots at (tx, ty) from, moved round them so that whoever else shoots is HUNT.apart u away: no blast reaches them all. From further off they come on abreast. Behind rock is no spot: the way round it leads past the wizard. */
export function keepApart(w: World, i: number, tx: number, ty: number, x: number, y: number): [number, number] {
  if (!w.mode.hunts || w.bodies.kind[i] !== KIND.enemy) return [x, y];
  const b = w.bodies, r = len(x - tx, y - ty) || 1, ux = (x - tx) / r, uy = (y - ty) / r;
  if (len(b.x[i] - tx, b.y[i] - ty) > nearOf(w, i)) {
    const to = abreast(w, i, tx, ty, r);
    if (clearWay(w, b.x[i], b.y[i], ...to)) return to;
  }
  let side = 0;
  for (let j = MAX_SEATS; j < b.kind.length; j++) {
    const dx = b.x[i] - b.x[j], dy = b.y[i] - b.y[j], near = HUNT.apart - len(dx, dy);
    if (j === i || near <= 0 || !shoots(w, j)) continue;
    const off = dy * ux - dx * uy;
    side += Math.abs(off) > 1e-6 ? Math.sign(off) * near : i < j ? -near : near;
  }
  if (!side) return [x, y];
  const by = Math.max(-HUNT.apart, Math.min(HUNT.apart, side)), nx = x - uy * by - tx, ny = y + ux * by - ty, n = len(nx, ny) || 1, X = tx + (nx / n) * r, Y = ty + (ny / n) * r;
  return clearWay(w, b.x[i], b.y[i], X, Y) ? [X, Y] : [x, y];
}
