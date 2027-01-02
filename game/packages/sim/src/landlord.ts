/**
 * The last fight of "The lake": the Landlord, a goblin as big as a door, who lets the drowned village's houses to robbers (lake.ts has the water).
 *
 * - Round 1: he wades round the square outside its wall of water, where nothing reaches him. The church bell tolls, and he sends a wave
 *   across the square; behind it his own lane stands open for a moment, and that is one way to him. The other is the arm in the
 *   square: whoever tilts it lays him bare where they aim, but the square shrinks meanwhile, he wades off faster than the arm turns, and
 *   his tenants go for whoever has it. A wall somebody raised stops as much of the wave as meets it.
 * - Round 2: he tears the arm out and the lake falls in on the square. Everybody stands on the church's ground. Bubbles show where he
 *   climbs out; he sweeps with the arm, stands there out of breath, and drops back.
 * - Round 3: he drops the arm, and it runs dry round him. He runs for the wall of water: a wall raised in his way holds him. Once he is
 *   out, only the arm on the ground lays him bare, and then he comes back in at whoever turns it.
 *
 * A round ends with a third of his health gone, and he can lose no more in it. With everybody down the round starts over and his wounds stay.
 * His body is moved by this file alone (ARCH.landlord is passive). Where he fights comes from lake.ts, on the lake's own marks.
 * why: design/2026-12-29-the-lake-stands-aside
 */
import { spotHad, spotKept, turnsHad, turnsKept, type Kept } from './deeds';
import { ARCH } from './archetypes';
import { BODY, T } from './config';
import { strike } from './enemies';
import { angleDiff, len } from './geom';
import { BEGAN, DRY, LAKE, ARM, aimFrom, airAt, armNow, calmLake, dryNow, inLake, lakeX, lakeY, layBox, layDisc, openTo, setArm, squareX, squareY, turnTo, whoAt } from './lake';
import { momentNow } from './moment';
import { markerOf } from './room';
import { spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { clipRay, damageWall } from './walls';
import { EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, TEAM, TERRAIN, alive, type World } from './world';

export const LANDLORD = {
  /** His health for one wizard, and × it for one to four; the share of it a round takes. */
  hp: 760, party: [1, 1.6, 1.95, 2.3] as readonly number[], share: 1 / 3,
  /** Round 1. u from the square's middle that he wades, the stretch of that ring he keeps to (turns; south of the square), u/s, and s he wades between two waves, by how much of the round is gone. */
  ring: 22, arc: [0.06, 0.4], wades: 4.4, between: [3.4, 2.4],
  /** The bell: s from its toll until the water piles up, and the share of that he still turns after who he means. */
  bell: 1, tracks: 0.6,
  /** The wave: s it piles up, u/s, half as wide, in how many pieces (a raised wall stops those that meet it), damage, knock, u it is thick, and × its damage that a wall takes from each piece. */
  wave: { piles: 0.6, speed: 13, half: 4.5, parts: 5, hurts: 18, throws: 10, thick: 0.8, breaks: 2.2 },
  /** His own lane: s it stands open from when the wave starts, half as wide, u it reaches into the square and past him. */
  lane: { open: 3.3, half: 3.2, into: 3, past: 3 },
  /** s that he stands there once the arm lays him bare, before he wades off. */
  caught: 1.3,
  /** His tenants: s between two that come out, how many at most, and more for each friend; `alone`: with nobody left on the shore to send them (lakeside.ts). */
  tenants: { every: 5, most: 3, more: 2, alone: { every: 8, most: 2 } },
  /** Between two rounds: u/s he comes for the arm, or back with it, what his run does and u/s aside, and s he has hold of it when nothing stands still for it. */
  comes: 15, hurts: 14, throws: 11, grips: 1.2,
  /** Round 2: s under water, s of bubbles, s he climbs, s he draws the arm back, s he stands out of breath, s he takes to drop in. */
  under: 1.5, bubbles: 1.1, climbs: 0.6, draws: 0.9, winded: 2.6, drops: 0.5,
  /** His sweep: u it reaches from his middle, half as wide (turns), damage, knock. */
  sweep: { reach: 4.8, half: 0.27, hurts: 26, throws: 13 },
  /** Round 3: u it runs dry round the arm he dropped, s he sits there, u/s he runs, s from one blow at a wall in his way to the next and what it does to it, u from the water's edge he keeps once he is in it. */
  fallen: 15, sits: 3.2, runs: 4.6, pounds: 0.7, breaks: 70, off: 3.5,
  /** The lane of the arm on the ground: half as wide, how fast it turns; s he must stand bare before he comes; u/s, damage, and s he is out of breath after it. */
  bares: { half: 3, turns: 0.05, after: 0.35, speed: 10.5, hurts: 24, winded: 2.8 },
  /** s he waits outside before he sends a wave in, if nobody lays him bare. */
  waits: 5,
  /** s until he is there at the start; s with everybody down until the round starts over; s after he is beaten that the room does. */
  begins: 2, again: 2.5, over: 14,
  /** s he staggers once he is beaten, before he sits down: the water draws back from him meanwhile. */
  staggers: 0.9,
  /** As he staggers: u/s, u that he gets clear of the arm that lies there and of where it stands again, and turns from facing the view, so that he is seen from the side. */
  aside: { speed: 6, clear: 4.8, turns: 0.18 },
  /** s after that until the church door opens (bystanders.ts `door`): he and his tenants have had their say. */
  door: 5,
} as const;

/** What he is at. Round 1: wades to wave. Between: comes, grips. Round 2: under to drops. Round 3: sits to charges. `beaten` is the end. */
export const LORD = { quiet: 0, wades: 1, bell: 2, piles: 3, wave: 4, caught: 5, comes: 6, grips: 7, under: 8, bubbles: 9, climbs: 10, draws: 11, winded: 12, drops: 13, sits: 14, runs: 15, waits: 16, charges: 17, spent: 18, beaten: 19 } as const;
const S = { does: 0, t: 1, round: 2, body: 3, seat: 4, spot: 5, way: 6, tenant: 7, parts: 8, hit: 9, arm: 10, armT: 11, bared: 12, rolls: 13, rests: 14, alone: 15, size: 16 } as const;
const A = { share: 0, a: 1, want: 2, x: 3, y: 4, ux: 5, uy: 6, gone: 7, arm: 8, size: 9 } as const;
export interface Landlord { state: Int32Array; at: Float64Array }
export const newLandlord = (): Landlord => ({ state: new Int32Array(S.size), at: Float64Array.from({ length: A.size }, (_, k) => (k === A.share ? 1 : 0)) });

/** Where he climbs out on to the church's ground, a step in from its edge. */
export const CLIMBS = [[-2.1, -19], [30.1, -19], [4, -15.9], [24, -15.9], [14, -15.9]] as const;
/** u from the middle of the square, where the arm stands, that he stands as he tears it out of the ground, and as it slips from him: as far as his moves have it before him. */
const HOLDS = [1.35, 2.9] as const;
/** Round 3's way down from the church to the dry ground: from where, half as wide, how long (to the south). */
const DOWN = { x: 14, y: -18, half: 4, long: 13 } as const;
/** Where the party stands when the square has gone under. */
export const SAFE = [[12, -19], [16, -19], [10, -20], [18, -20]] as const;

/** CLIMBS and SAFE in the room. */
const climb = (w: World, n: number): readonly [number, number] => [lakeX(w, CLIMBS[n][0]), lakeY(w, CLIMBS[n][1])];
export const safe = (w: World, s: number): readonly [number, number] => [lakeX(w, SAFE[s][0]), lakeY(w, SAFE[s][1])];
export interface LandlordNow { does: number; t: number; round: number; body: number; share: number; /** Where he climbs out or drops in (CLIMBS), or -1. */ spot: number; /** The arm he dropped: where it points (turns), or undefined while he has it or it stands. */ fallen?: number; /** Somebody has hold of that arm. */ held: boolean; /** Has he the arm in his hands? */ armed: boolean; /** Beaten, and the match has watched him sit down (moment.ts lordSits). */ sat: boolean }
export function landlordNow(w: World): LandlordNow | null {
  const q = w.landlord;
  if (!q) return null;
  const st = q.state, lies = st[S.round] === 2 && st[S.does] >= LORD.sits && !(st[S.does] === LORD.beaten && armNow(w, ARM.well).there);
  return { does: st[S.does], t: st[S.t] / 60, round: st[S.round], body: st[S.body] - 1, share: q.at[A.share], spot: st[S.spot], fallen: lies ? q.at[A.arm] : undefined, held: lies && st[S.arm] > 0 && st[S.armT] >= T(LAKE.takes), armed: st[S.round] > 0 && !lies, sat: st[S.does] === LORD.beaten && st[S.bared] > 0 };
}
export interface WaveNow { x: number; y: number; ux: number; uy: number; /** u it has come, 0 while it piles up. */ gone: number; /** 0 to 1 as it piles up. */ piled: number; /** Which of its LANDLORD.wave.parts still roll, a bit each. */ parts: number }
/** The wave that piles up or rolls, or null. */
export function waveNow(w: World): WaveNow | null {
  const q = w.landlord;
  if (!q?.state[S.rolls]) return null;
  const st = q.state, at = q.at;
  return { x: at[A.x], y: at[A.y], ux: at[A.ux], uy: at[A.uy], gone: at[A.gone], piled: st[S.does] === LORD.piles ? st[S.t] / T(LANDLORD.wave.piles) : 1, parts: st[S.parts] };
}
export const isLandlord = (w: World, i: number): boolean => !!w.landlord && i >= MAX_SEATS && w.landlord.state[S.body] === i + 1 && w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.landlord;
/** Is body i the Landlord, and beaten? He sits there still, and is nobody's enemy. */
export const lordBeaten = (w: World, i: number): boolean => isLandlord(w, i) && w.landlord!.state[S.does] === LORD.beaten;
/** Is he beaten, there or gone? */
export const landlordOver = (w: World): boolean => !!w.landlord && w.landlord.state[S.does] === LORD.beaten;
/** Do those in the church come out of its door? */
export const churchOpens = (w: World): boolean => landlordOver(w) && w.landlord!.state[S.t] >= T(LANDLORD.staggers + LANDLORD.door);
/** Nothing reaches him in the water, on his way between two rounds, or when it is over. */
export function landlordSafe(w: World, i: number): boolean {
  if (!isLandlord(w, i)) return false;
  const does = w.landlord!.state[S.does];
  return does === LORD.quiet || does === LORD.comes || does === LORD.grips || does === LORD.beaten || airAt(w, w.bodies.x[i], w.bodies.y[i]) < 0;
}

const stands = (w: World, s: number): boolean => !!w.seats.active[s] && w.bodies.kind[s] === KIND.wizard && alive(w, s) && !w.bodies.downed[s];
const party = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(1, Math.min(4, n)); };
const least = (r: number): number => 1 - (r + 1) * LANDLORD.share;
/** The next seat in turn that stands, or -1. */
function nextSeat(w: World): number {
  const st = w.landlord!.state;
  for (let q = 1; q <= MAX_SEATS; q++) { const s = (st[S.seat] + q) % MAX_SEATS; if (stands(w, s)) { st[S.seat] = s; return s; } }
  return -1;
}
function does(w: World, what: number): void { const st = w.landlord!.state; st[S.does] = what; st[S.t] = 0; }
function note(w: World, ev: number, x: number, y: number, amount = 1): void { w.events.push({ tick: w.clock[0], kind: 'note', ev, who: w.landlord!.state[S.body] - 1, x, y, amount }); }

/** His body, made anew when somebody else has its slot. */
function body(w: World): number {
  const st = w.landlord!.state, b = w.bodies;
  let i = st[S.body] - 1;
  if (i >= 0 && b.kind[i] === KIND.enemy && b.arch[i] === ARCH.landlord) return i;
  i = spawnEnemy(w, ARCH.landlord, squareX(w), squareY(w) + LANDLORD.ring, { face: 0.75 });
  st[S.body] = i + 1;
  if (i >= 0) { b.maxHp[i] = LANDLORD.hp * LANDLORD.party[party(w) - 1]; b.hp[i] = Math.max(1, b.maxHp[i] * w.landlord!.at[A.share]); }
  return i;
}
/** Puts him a step nearer to a point, `speed` u/s, looking that way. True once he is there. */
function goes(w: World, i: number, x: number, y: number, speed: number): boolean {
  const b = w.bodies, dx = x - b.x[i], dy = y - b.y[i], d = len(dx, dy), step = speed / 60;
  if (d > 1e-6) { const k = Math.min(1, step / d); b.x[i] += dx * k; b.y[i] += dy * k; if (d > step) looks(w, i, x, y); }
  return d <= step;
}
/** Turns him toward a point. */
function looks(w: World, i: number, x: number, y: number): void { const b = w.bodies; b.face[i] = turnTo(b.face[i], atan2Turns(y - b.y[i], x - b.x[i]), 1.2); }
/** Nobody's wall holds him on his way to the arm: he goes through what stands before him. */
function breaksThrough(w: World, i: number): void {
  const b = w.bodies, fx = cosTurns(b.face[i]), fy = sinTurns(b.face[i]);
  for (let n = 0; n < 4; n++) {
    const far = b.r[i] + 1, [, k] = clipRay(w, b.x[i], b.y[i], fx, fy, far, TEAM.enemies, true);
    if (k < 0 || k >= MAX_WALLS) return;
    damageWall(w, k, 1e4, 0, b.x[i], b.y[i], 0, 0, i);
  }
}
/** Whoever stands where he takes hold of the arm is shoved aside. */
function makesRoom(w: World, i: number): void {
  const b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || b.kind[s] !== KIND.wizard) continue;
    const dx = b.x[s] - b.x[i], dy = b.y[s] - b.y[i], d = len(dx, dy), far = b.r[i] + b.r[s] + 1;
    if (d < far) { const ux = d > 1e-3 ? dx / d : 1, uy = d > 1e-3 ? dy / d : 0; b.x[s] = b.x[i] + ux * far; b.y[s] = b.y[i] + uy * far; }
  }
}
/** He runs over whoever is in his way, each once a run. */
function runsInto(w: World, i: number, hurts: number): void {
  const b = w.bodies, st = w.landlord!.state, fx = cosTurns(b.face[i]), fy = sinTurns(b.face[i]);
  for (let s = 0; s < MAX_SEATS; s++) {
    if (st[S.hit] & (1 << s) || !stands(w, s) || len(b.x[s] - b.x[i], b.y[s] - b.y[i]) > b.r[i] + b.r[s] + 0.35) continue;
    st[S.hit] |= 1 << s;
    const side = (b.x[s] - b.x[i]) * -fy + (b.y[s] - b.y[i]) * fx >= 0 ? 1 : -1, kx = fx * 0.5 - fy * side, ky = fy * 0.5 + fx * side, l = len(kx, ky);
    strike(w, i, s, hurts, LANDLORD.throws, kx / l, ky / l);
  }
}

/** Everything as round `r` begins with. `fresh`: his wounds are healed too. */
export function setLandlord(w: World, r: number, fresh: boolean): void {
  const { state: st, at } = w.landlord!, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i) || isLandlord(w, i)) b.kind[i] = KIND.none;
  const share = fresh ? 1 - r * LANDLORD.share : at[A.share], alone = st[S.alone];
  st.fill(0); at.fill(0);
  st[S.round] = r; st[S.seat] = MAX_SEATS - 1; st[S.way] = 1; st[S.spot] = -1; st[S.alone] = alone;
  at[A.share] = share; at[A.a] = at[A.want] = 0.25;
  calmLake(w, r === 0);
  const i = body(w);
  if (r === 1) { does(w, LORD.under); if (i >= 0) { b.x[i] = squareX(w); b.y[i] = squareY(w); } }
  if (r === 2) { driesRound(w); dropArm(w); if (i >= 0) { b.x[i] = squareX(w); b.y[i] = squareY(w) - 2; } }
}

/** He is not there, and the lake lies as his last round has left it: until setLandlord. The round and his wounds stay. */
export function landlordRests(w: World): void {
  const { state: st, at } = w.landlord!, r = st[S.round], share = at[A.share], alone = st[S.alone];
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i) || isLandlord(w, i)) w.bodies.kind[i] = KIND.none;
  st.fill(0); at.fill(0);
  st[S.round] = r; st[S.alone] = alone; st[S.rests] = 1; at[A.share] = share;
  calmLake(w, r === 0);
}
/** Beaten, he sits there until nobody sees him any more. */
const sits = (w: World): Kept => { const st = w.landlord!.state, i = st[S.body] - 1, b = w.bodies; return lordBeaten(w, i) ? { sat: st[S.bared], x: spotKept(b.x[i]), y: spotKept(b.y[i]), face: turnsKept(b.face[i]) } : {}; };
/** For a save: his rounds behind him and how much of him is left, or that it is over. */
export const landlordKept = (w: World): Kept => { const { state: st, at } = w.landlord!; return { won: +landlordOver(w), round: st[S.round], share: Math.round(at[A.share] * 10000), ...sits(w) }; };
/** (after a rest: landlordRests) */
export function landlordHad(w: World, had: (name: string) => number): void {
  const { state: st, at } = w.landlord!, share = had('share');
  st[S.round] = Math.min(2, had('round')); if (share) at[A.share] = Math.min(1, share / 10000);
  if (!had('won')) { calmLake(w, st[S.round] === 0); return; }
  st[S.rests] = 0; st[S.does] = LORD.beaten; st[S.t] = T(600);
  if (!had('x') || !had('y')) return;
  const i = body(w), b = w.bodies;
  if (i >= 0) { st[S.bared] = +(had('sat') > 0); b.x[i] = spotHad(had('x')); b.y[i] = spotHad(had('y')); b.face[i] = turnsHad(had('face')); }
}
export const landlordRested = (w: World): boolean => !!w.landlord!.state[S.rests];
/** Has he nobody left on the shore to send him more tenants? */
export function leftAlone(w: World, alone: boolean): void { w.landlord!.state[S.alone] = alone ? 1 : 0; }
/** He waits a while longer before he begins. */
export function holdLandlord(w: World): void { if (w.landlord!.state[S.does] === LORD.quiet) w.landlord!.state[S.t] = 0; }
/** His body is gone once nobody sees it. */
export function clearLandlord(w: World): void { const i = w.landlord!.state[S.body] - 1; if (isLandlord(w, i)) w.bodies.kind[i] = KIND.none; }

/** The wave starts at the square's edge, on the line from him through where he looks. */
function pile(w: World, i: number, reach: number, mx: number, my: number): void {
  const at = w.landlord!.at, b = w.bodies, ux = cosTurns(b.face[i]), uy = sinTurns(b.face[i]);
  // (from him to the edge of the dry round (mx, my): where that line first meets it, or its nearest point to it)
  const dx = mx - b.x[i], dy = my - b.y[i], along = dx * ux + dy * uy, off2 = dx * dx + dy * dy - along * along, in2 = reach * reach - off2, go = along - (in2 > 0 ? Math.sqrt(in2) : 0);
  at[A.x] = b.x[i] + ux * go; at[A.y] = b.y[i] + uy * go; at[A.ux] = ux; at[A.uy] = uy; at[A.gone] = 0;
  w.landlord!.state[S.rolls] = 1; w.landlord!.state[S.parts] = (1 << LANDLORD.wave.parts) - 1; w.landlord!.state[S.hit] = 0;
}
/** A tick of the wave: over whoever is in its way, up to walls that wizards raised. It ends at the water on the other side. */
function roll(w: World, i: number): void {
  const { state: st, at } = w.landlord!, W = LANDLORD.wave, b = w.bodies, ux = at[A.ux], uy = at[A.uy], step = W.speed / 60;
  if (!st[S.rolls] || st[S.does] === LORD.piles) return;
  const wide = (W.half * 2) / W.parts, x = at[A.x] + ux * at[A.gone], y = at[A.y] + uy * at[A.gone];
  let any = false;
  for (let p = 0; p < W.parts; p++) {
    if (!(st[S.parts] & (1 << p))) continue;
    const off = (p - (W.parts - 1) / 2) * wide, px = x - uy * off, py = y + ux * off, [, k] = clipRay(w, px, py, ux, uy, step + 0.3, TEAM.enemies, true);
    // (what the lake has in its way already is water: it is over there)
    if (at[A.gone] > 2 && airAt(w, px, py) < 0) { st[S.parts] &= ~(1 << p); continue; }
    if (k >= 0 && k < MAX_WALLS && w.walls.owner[k] !== TERRAIN) { st[S.parts] &= ~(1 << p); damageWall(w, k, W.hurts * W.breaks, 0, px, py, 0, 0, i); continue; }
    any = true;
    for (let s = 0; s < MAX_SEATS; s++) {
      if (st[S.hit] & (1 << s) || !stands(w, s)) continue;
      const dx = b.x[s] - px, dy = b.y[s] - py;
      if (Math.abs(dx * ux + dy * uy) > W.thick + b.r[s] || Math.abs(dy * ux - dx * uy) > wide / 2 + b.r[s] * 0.5) continue;
      st[S.hit] |= 1 << s;
      strike(w, i, s, W.hurts, W.throws, ux, uy);
    }
  }
  at[A.gone] += step;
  if (!any || at[A.gone] > 60) st[S.rolls] = 0;
}

/** Round 1's place on his ring. */
const ringAt = (w: World, a: number): readonly [number, number] => [squareX(w) + cosTurns(a) * LANDLORD.ring, squareY(w) + sinTurns(a) * LANDLORD.ring];
function wadesOn(w: World, i: number): void {
  const { state: st, at } = w.landlord!, [lo, hi] = LANDLORD.arc, step = (LANDLORD.wades * BODY.pace) / 60 / (2 * Math.PI * LANDLORD.ring);
  let a = at[A.a] + st[S.way] * step;
  if (a > hi) { a = hi; st[S.way] = -1; } else if (a < lo) { a = lo; st[S.way] = 1; }
  at[A.a] = a;
  const [x, y] = ringAt(w, a), b = w.bodies;
  b.x[i] = x; b.y[i] = y;
  looks(w, i, x - sinTurns(a) * st[S.way], y + cosTurns(a) * st[S.way]);
}
/** Away from the arm that has him, along his ring. */
function shies(w: World): void {
  const { state: st, at } = w.landlord!, off = angleDiff(at[A.a], armNow(w, ARM.well).a);
  st[S.way] = off < 0 ? -1 : 1;
  if ((st[S.way] > 0 && LANDLORD.arc[1] - at[A.a] < 0.05) || (st[S.way] < 0 && at[A.a] - LANDLORD.arc[0] < 0.05)) st[S.way] *= -1;
}

/** Is body i one of this fight's? On a land others may be about: the road's own have a stop (trip.ts). */
const ours = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && !w.trip?.stop[i] && inLake(w, w.bodies.x[i], w.bodies.y[i]);
function tenants(w: World): void {
  const st = w.landlord!.state, b = w.bodies, R = LANDLORD.tenants, { every, most } = st[S.alone] ? R.alone : R;
  let n = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.arch[i] !== ARCH.landlord && ours(w, i)) n++;
  if (n >= most + R.more * (party(w) - 1) || ++st[S.tenant] % T(every)) return;
  const come = st[S.tenant] / T(every), door = markerOf(w.def, `door-${come % 3}`);
  if (door) spawnEnemy(w, come % 3 === 0 ? ARCH.caster : ARCH.swarmer, door.x, door.y);
}

/** Has a round's share of his health gone? He keeps what is left for the next. */
function wounds(w: World, i: number): boolean {
  const at = w.landlord!.at, b = w.bodies, floor = Math.max(0, least(w.landlord!.state[S.round]));
  const share = b.hp[i] / b.maxHp[i], over = share <= floor + 1e-9 || b.hp[i] <= 1;
  at[A.share] = over ? floor : share;
  if (over) b.hp[i] = Math.max(1, b.maxHp[i] * floor);
  return over;
}

/** The square runs dry again, round the arm in his hands or on the ground. */
function driesRound(w: World): void { layDisc(w, DRY.fallen, squareX(w), squareY(w), LANDLORD.fallen); openTo(w, DRY.fallen, 1); }
/** The arm lies in the middle of the square. */
function dropArm(w: World): void {
  const { state: st, at } = w.landlord!;
  st[S.arm] = st[S.armT] = st[S.bared] = st[S.rolls] = 0; at[A.arm] = 0;
  layBox(w, DRY.own, lakeX(w, DOWN.x), lakeY(w, DOWN.y), 0.25, DOWN.half, DOWN.long); openTo(w, DRY.own, 1);
  does(w, LORD.sits);
  note(w, EV.lakeArmFalls, squareX(w), squareY(w));
}
/** Whoever stands by the arm on the ground turns it after their aim, and its lane with it. */
function turnsFallen(w: World): boolean {
  const { state: st, at } = w.landlord!, had = st[S.arm] - 1, who = whoAt(w, squareX(w), squareY(w), had);
  if (who !== had) st[S.armT] = 0;
  st[S.arm] = who + 1;
  if (who >= 0) st[S.armT]++;
  const held = who >= 0 && st[S.armT] >= T(LAKE.takes);
  if (held) { const wants = aimFrom(w, who, squareX(w), squareY(w)); at[A.arm] = dryNow(w, DRY.bares).open < 0.05 ? wants : turnTo(at[A.arm], wants, LANDLORD.bares.turns); }
  layBox(w, DRY.bares, squareX(w), squareY(w), at[A.arm], LANDLORD.bares.half, LAKE.a * 2);
  openTo(w, DRY.bares, held ? 1 : 0);
  return held;
}
/** Where he runs for in round 3: the wall of water, straight away from the wizards. */
function wayToWater(w: World, i: number): readonly [number, number] {
  const b = w.bodies;
  let x = 0, y = 0;
  for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s)) { const dx = b.x[i] - b.x[s], dy = b.y[i] - b.y[s], d = len(dx, dy) || 1; x += dx / d / (d + 2); y += dy / d / (d + 2); }
  // (and never for the church, which stands dry)
  const ox = b.x[i] - squareX(w), oy = b.y[i] - squareY(w);
  x = x * 6 + ox / 12; y = y * 6 + oy / 12 + 0.25;
  let d = len(x, y);
  if (d < 1e-6) { x = 0; y = 1; d = 1; }
  let a = atan2Turns(y / d, x / d);
  if (a > 0.5) a = a < 0.75 ? 0.5 : 0;
  const r = LANDLORD.fallen + LANDLORD.off;
  return [squareX(w) + cosTurns(a) * r, squareY(w) + sinTurns(a) * r];
}

/** What comes after a round's share is gone. */
function roundOver(w: World, i: number): void {
  const st = w.landlord!.state, r = st[S.round];
  st[S.rolls] = 0; st[S.hit] = 0;
  if (r === 2) {
    does(w, LORD.beaten); openTo(w, DRY.bares, 0); st[S.bared] = 0;
    note(w, EV.lakeBeaten, w.bodies.x[i], w.bodies.y[i]);
    return;
  }
  openTo(w, DRY.own, 0);
  does(w, LORD.comes);
}

/** Beaten, he staggers aside from the line of the arm he dropped, to the side the nearest wizard is on, and turns so that his seat shows. */
function staggers(w: World, i: number): void {
  const b = w.bodies, { speed, clear, turns } = LANDLORD.aside, a = w.landlord!.at[A.arm], nx = -sinTurns(a), ny = cosTurns(a), off = (x: number, y: number): number => (x - squareX(w)) * nx + (y - squareY(w)) * ny;
  let s = -1, d = Infinity;
  for (let q = 0; q < MAX_SEATS; q++) { const e = w.seats.active[q] ? len(b.x[q] - b.x[i], b.y[q] - b.y[i]) : Infinity; if (e < d) { d = e; s = q; } }
  const side = (s < 0 ? off(b.x[i], b.y[i]) : off(b.x[s], b.y[s])) < 0 ? -1 : 1, go = Math.min(speed / 60, Math.max(0, clear - off(b.x[i], b.y[i]) * side));
  b.x[i] += nx * side * go; b.y[i] += ny * side * go;
  b.face[i] = turnTo(b.face[i], 0.25 + turns, 0.8);
}

/** A tick of the fight. Before tickLake, which opens what it asks for. */
export function tickLandlord(w: World): void {
  const { state: st, at } = w.landlord!, b = w.bodies;
  // (beaten, he only lies there, and may be gone)
  if (st[S.does] === LORD.beaten) {
    const i = st[S.body] - 1;
    st[S.t]++;
    if (!isLandlord(w, i)) return;
    b.kx[i] = b.ky[i] = b.vx[i] = b.vy[i] = 0;
    if (st[S.t] < T(LANDLORD.staggers)) staggers(w, i);
    if (st[S.t] === T(LANDLORD.staggers) && momentNow(w, 'lordSits', i)) st[S.bared] = 1;
    return;
  }
  const i = body(w), L = LANDLORD;
  if (i < 0) return;
  const what = st[S.does], t = ++st[S.t], r = st[S.round];
  b.kx[i] = b.ky[i] = b.vx[i] = b.vy[i] = 0;
  if (what === LORD.quiet) { if (t > T(L.begins)) does(w, LORD.wades); return; }
  if (what !== LORD.comes && what !== LORD.grips && wounds(w, i)) { roundOver(w, i); return; }
  roll(w, i);
  const bare = airAt(w, b.x[i], b.y[i]) > 0;

  if (r === 0) tenants(w);
  if (r === 1) toChurch(w);
  if (r === 2 && what >= LORD.sits) turnsFallen(w);
  switch (what) {
    case LORD.wades: {
      if (bare && dryNow(w, DRY.well).open > 0.3) { does(w, LORD.caught); note(w, EV.lakeBares, b.x[i], b.y[i]); return; }
      wadesOn(w, i);
      const half = at[A.share] < 1 - L.share / 2 ? 1 : 0;
      // (while the arm is after him he only keeps out of its way)
      if (t >= T(L.between[half]) && !(armNow(w, ARM.well).held && t < T(L.between[half] * 2))) { if (nextSeat(w) >= 0) { does(w, LORD.bell); note(w, EV.lakeBell, b.x[i], b.y[i]); } else st[S.t] = 0; }
      return;
    }
    case LORD.caught:
      if (t < T(L.caught)) { looks(w, i, squareX(w), squareY(w)); return; }
      if (t === T(L.caught)) shies(w);
      wadesOn(w, i);
      if (!bare || t > T(6)) does(w, LORD.wades);
      return;
    case LORD.bell: {
      if (bare && dryNow(w, DRY.well).open > 0.3) { does(w, LORD.caught); note(w, EV.lakeBares, b.x[i], b.y[i]); return; }
      const s = st[S.seat];
      if (t < T(L.bell * L.tracks) && stands(w, s)) looks(w, i, b.x[s], b.y[s]);
      if (t >= T(L.bell)) { pile(w, i, dryNow(w, DRY.square).half - 0.5, squareX(w), squareY(w)); does(w, LORD.piles); note(w, EV.lakeWave, at[A.x], at[A.y]); }
      return;
    }
    case LORD.piles:
      if (t < T(L.wave.piles)) return;
      does(w, r === 0 ? LORD.wave : LORD.waits);
      if (r === 0) { const from = L.lane; layBox(w, DRY.own, at[A.x] + at[A.ux] * from.into, at[A.y] + at[A.uy] * from.into, b.face[i] + 0.5, from.half, len(at[A.x] - b.x[i], at[A.y] - b.y[i]) + from.into + from.past); openTo(w, DRY.own, 1); }
      return;
    case LORD.wave:
      if (t === T(L.lane.open)) openTo(w, DRY.own, 0);
      if (t > T(L.lane.open + LAKE.closes)) { st[S.way] = at[A.a] > 0.23 ? -1 : 1; does(w, LORD.wades); }
      return;

    case LORD.comes: {
      // (the arm that slips from him holds the water off him by then)
      if (r === 1 && t === 1) driesRound(w);
      // (for the arm that stands in the square, or back there with it: north of it, so that he faces whoever watches; round it, not through it)
      runsInto(w, i, L.hurts); breaksThrough(w, i);
      if (b.y[i] > squareY(w) && t < T(6 / BODY.pace)) { goes(w, i, squareX(w) + (b.x[i] < squareX(w) ? -4 : 4), squareY(w) - 0.5, L.comes * BODY.pace); return; }
      if (!goes(w, i, squareX(w), squareY(w) - HOLDS[r], L.comes * BODY.pace) && t < T(6 / BODY.pace)) return;
      if (r === 1 && dryNow(w, DRY.fallen).open < 0.98 && t < T(8 / BODY.pace)) { b.face[i] = 0.25; return; }
      b.x[i] = squareX(w); b.y[i] = squareY(w) - HOLDS[r]; b.face[i] = 0.25;
      makesRoom(w, i);
      does(w, LORD.grips);
      note(w, r === 0 ? EV.lakeArmTorn : EV.lakeArmSlips, squareX(w), squareY(w));
      momentNow(w, r === 0 ? 'armTorn' : 'armSlips', i);
      return;
    }
    case LORD.grips:
      if (t < T(L.grips)) return;
      st[S.round] = r + 1; st[S.hit] = 0;
      if (r === 1) { dropArm(w); return; }
      flood(w);
      does(w, LORD.under);
      return;

    case LORD.under: {
      const [x, y] = climbAt(w, st[S.spot] < 0 || t === 1 ? (st[S.spot] = nextSpot(w)) : st[S.spot]);
      // (round the church's ground, outside of it)
      const there = goes(w, i, x, y, Math.max(9, (len(x - b.x[i], y - b.y[i]) * 60) / Math.max(1, T(L.under) - t)));
      if (there && t >= T(L.under)) { does(w, LORD.bubbles); note(w, EV.lakeBubbles, ...climb(w, st[S.spot])); }
      return;
    }
    case LORD.bubbles: { const [x, y] = climb(w, st[S.spot]); looks(w, i, x, y); if (t >= T(L.bubbles)) { does(w, LORD.climbs); note(w, EV.lakeClimbs, b.x[i], b.y[i]); } return; }
    case LORD.climbs: {
      const [x, y] = climb(w, st[S.spot]);
      goes(w, i, x, y, (len(x - b.x[i], y - b.y[i]) * 60) / Math.max(1, T(L.climbs) - t));
      if (t >= T(L.climbs)) does(w, LORD.draws);
      return;
    }
    case LORD.draws: {
      const s = nearest(w, i);
      if (t < T(L.draws * 0.6) && s >= 0) looks(w, i, b.x[s], b.y[s]);
      if (t < T(L.draws)) return;
      sweep(w, i); does(w, LORD.winded);
      return;
    }
    case LORD.winded: if (t >= T(L.winded)) { does(w, LORD.drops); note(w, EV.lakeDrops, b.x[i], b.y[i]); } return;
    case LORD.drops: {
      // (backwards, over the edge he came up by)
      const [x, y] = climbAt(w, st[S.spot]), [cx, cy] = climb(w, st[S.spot]), inward = atan2Turns(cy - y, cx - x);
      goes(w, i, x, y, (len(x - b.x[i], y - b.y[i]) * 60) / Math.max(1, T(L.drops) - t)); b.face[i] = turnTo(b.face[i], inward, 0.06);
      if (t >= T(L.drops)) does(w, LORD.under);
      return;
    }

    case LORD.sits: if (t >= T(L.sits)) away(w, i); return;
    case LORD.spent: if (t >= T(L.bares.winded)) away(w, i); return;
    case LORD.runs: {
      const x = at[A.x], y = at[A.y], dx = x - b.x[i], dy = y - b.y[i], d = len(dx, dy) || 1, step = (L.runs * BODY.pace) / 60;
      const [free, k] = clipRay(w, b.x[i], b.y[i], dx / d, dy / d, b.r[i] + step + 0.1, TEAM.enemies, true);
      looks(w, i, x, y);
      if (k >= 0 && k < MAX_WALLS && free < b.r[i] + step + 0.1) {
        // somebody's wall holds him, and he beats at it
        if (++st[S.bared] % T(L.pounds) === 0) damageWall(w, k, L.breaks, 0, b.x[i], b.y[i], 0, 0, i);
        return;
      }
      runsInto(w, i, L.hurts);
      if (goes(w, i, x, y, L.runs * BODY.pace) || t > T(20)) { does(w, LORD.waits); st[S.bared] = 0; at[A.a] = atan2Turns(b.y[i] - squareY(w), b.x[i] - squareX(w)); st[S.way] = at[A.a] > 0.25 ? -1 : 1; }
      return;
    }
    case LORD.waits: {
      // he wades outside the ring of dry ground, until the arm on the ground has him, or he sends a wave in
      const R = L.fallen + L.off;
      if (bare && dryNow(w, DRY.bares).open > 0.3) st[S.bared]++; else st[S.bared] = 0;
      if (st[S.bared] >= T(L.bares.after)) { st[S.hit] = 0; st[S.rolls] = 0; does(w, LORD.charges); note(w, EV.lakeBares, b.x[i], b.y[i]); return; }
      if (!st[S.bared] && t < T(L.waits - L.bell)) {
        let a = at[A.a] + (st[S.way] * (L.wades * 0.6) * BODY.pace) / 60 / (2 * Math.PI * R);
        if (a > 0.5 || a < 0) { a = Math.max(0, Math.min(0.5, a)); st[S.way] *= -1; }
        at[A.a] = a; b.x[i] = squareX(w) + cosTurns(a) * R; b.y[i] = squareY(w) + sinTurns(a) * R;
      }
      const s = nearest(w, i);
      if (s >= 0 && t < T(L.waits - L.bell * (1 - L.tracks))) looks(w, i, b.x[s], b.y[s]);
      if (t === T(L.waits - L.bell)) note(w, EV.lakeBell, b.x[i], b.y[i]);
      if (t >= T(L.waits)) { pile(w, i, L.fallen - 0.5, squareX(w), squareY(w)); does(w, LORD.piles); note(w, EV.lakeWave, at[A.x], at[A.y]); }
      return;
    }
    case LORD.charges: {
      // back in along the lane, at whoever laid him bare
      const u = 3, x = squareX(w) + cosTurns(at[A.arm]) * u, y = squareY(w) + sinTurns(at[A.arm]) * u;
      const s = st[S.arm] - 1, gx = s >= 0 && stands(w, s) ? b.x[s] : x, gy = s >= 0 && stands(w, s) ? b.y[s] : y;
      const there = goes(w, i, gx, gy, L.bares.speed * BODY.pace);
      runsInto(w, i, L.bares.hurts);
      if (there || st[S.hit] || t > T(4)) { st[S.bared] = 0; does(w, LORD.spent); }
      return;
    }
  }
}

function away(w: World, i: number): void { const at = w.landlord!.at, [x, y] = wayToWater(w, i); at[A.x] = x; at[A.y] = y; w.landlord!.state[S.bared] = 0; w.landlord!.state[S.hit] = 0; does(w, LORD.runs); }
function nearest(w: World, i: number): number {
  const b = w.bodies;
  let who = -1, near = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s)) { const d = len(b.x[s] - b.x[i], b.y[s] - b.y[i]); if (d < near) { near = d; who = s; } }
  return who;
}
/** The next place he climbs out: the nearest to the wizard whose turn it is, but not where he was. */
function nextSpot(w: World): number {
  const st = w.landlord!.state, s = nextSeat(w), b = w.bodies;
  let n = 0, near = Infinity;
  CLIMBS.forEach((_, k) => { const [x, y] = climb(w, k); const d = s < 0 ? (k * 7) % 5 : len(b.x[s] - x, b.y[s] - y); if (k !== st[S.spot] && d < near) { near = d; n = k; } });
  return n;
}
/** Where he is in the water below climb n. */
function climbAt(w: World, n: number): readonly [number, number] {
  const [x, y] = climb(w, n), [x1, , x2, y2] = LAKE.high[0], out = 2.2;
  return n === 0 ? [lakeX(w, x1) - out, y] : n === 1 ? [lakeX(w, x2) + out, y] : [x, lakeY(w, y2) + out];
}
function sweep(w: World, i: number): void {
  const b = w.bodies, W = LANDLORD.sweep;
  note(w, EV.lakeSweep, b.x[i], b.y[i]);
  for (let s = 0; s < MAX_BODIES; s++) {
    if (s < MAX_SEATS ? !stands(w, s) : b.kind[s] !== KIND.ally || !alive(w, s)) continue;
    const dx = b.x[s] - b.x[i], dy = b.y[s] - b.y[i], d = len(dx, dy);
    if (d > W.reach + b.r[s] || d < 1e-6 || (d > b.r[i] + b.r[s] && Math.abs(angleDiff(atan2Turns(dy, dx), b.face[i])) > W.half)) continue;
    // (somebody's wall between them takes it)
    const [, k] = clipRay(w, b.x[i], b.y[i], dx / d, dy / d, d, TEAM.enemies, true);
    if (k >= 0 && k < MAX_WALLS) { damageWall(w, k, W.hurts * 3, 0, b.x[i], b.y[i], 0, 0, i); continue; }
    strike(w, i, s, W.hurts, W.throws, dx / d, dy / d);
  }
}
/**
 * Round 2 is fought on the church's ground, and no dry way leads there: whoever is in the square as it floods, or in the water round it later, is put there. Friends on the
 * dry road or in another fight stay where they are, unless nobody at all is up there with him. In the test room everybody is put there.
 */
const CARRIES = 24;
function toChurch(w: World, floods = false): void {
  const b = w.bodies, [x1, y1, x2, y2] = LAKE.high[0], off = LAKE.holds + 0.75;
  const up = (s: number): boolean => { const x = b.x[s] - lakeX(w, 0), y = b.y[s] - lakeY(w, 0); return x > x1 - off && x < x2 + off && y > y1 - off && y < y2 + off; };
  const is = (s: number): boolean => !!w.seats.active[s] && b.kind[s] === KIND.wizard;
  let empty = true;
  for (let s = 0; s < MAX_SEATS; s++) if (is(s) && up(s)) empty = false;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!is(s) || up(s)) continue;
    if (w.trip) {
      const far = len(b.x[s] - squareX(w), b.y[s] - squareY(w));
      if (far > CARRIES || !inLake(w, b.x[s], b.y[s]) || !(empty || (floods && far < LAKE.square.r + 2) || airAt(w, b.x[s], b.y[s]) < 0)) continue;
    }
    [b.x[s], b.y[s]] = safe(w, s); b.vx[s] = b.vy[s] = b.kx[s] = b.ky[s] = 0; w.lake!.under[s] = 0;
  }
}
/** The arm is out of the ground: the lake falls in on the square and the street, and everybody is up at the church. His tenants are gone with it. */
function flood(w: World): void {
  const b = w.bodies;
  setArm(w, ARM.well, false);
  for (const k of [DRY.street, DRY.square, DRY.well, DRY.own]) openTo(w, k, 0, true);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.arch[i] !== ARCH.landlord && ours(w, i) && airAt(w, b.x[i], b.y[i]) < 0) b.hp[i] = 0;
  toChurch(w, true);
  w.lake!.began[BEGAN.flood] = w.clock[0];
  note(w, EV.lakeFloods, squareX(w), squareY(w));
}
/** Whom his tenants go for: whoever has hold of the arm in the square. */
export function tenantTarget(w: World, i: number): number {
  if (!w.landlord || w.landlord.state[S.round] !== 0 || !ours(w, i)) return -1;
  const { held, seat } = armNow(w, ARM.well);
  return held ? seat : -1;
}
