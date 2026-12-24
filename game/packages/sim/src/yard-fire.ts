/**
 * The guards' yard on fire (docs/campaign/canon.md): the fight in which Water is the answer. The old soldier the drum hurt is
 * back at his post, beating at burning straw, and small goblins with torches (torchbearers) carry the fire from bale to bale towards him.
 *
 *   COLD   nothing of it is there. It has to be called (callYardFire): the dry basin does that as it begins to fill (basin.ts).
 *   LIT    called, and laid once a wizard comes near: bales burn, torchbearers stand round them, he beats at his. Nothing gets worse
 *          and nothing hurts him until a wizard has him in the picture, or puts out a bale or a torchbearer.
 *   FIGHT  from each burning bale a torchbearer sets off now and then with burning straw for the next one on the way to him (NEXT),
 *          and the rest of its pack goes with it. More come in over the wall, in YARD_FIRE.waves, with straw for another bale; with the last
 *          comes an ordinary goblin, which Water soaks like anybody and doesn't beat.
 *   OUT    no bale burns, no torchbearer is left and none is still to come. BEAT says how far he has got: he thanks whoever is
 *          there, walks towards the main gate, stops short of it as the cold reaches him, puts his shoulder to it
 *          (main-gate.ts), and points the way on through it.
 *
 * A bale is a body nothing hurts: enough Water soaks it out, some blows beat it out, and once out it never burns again. Fire
 * lights a dry one. A pack is drawn by its own bale only, and by any newer flame that is no bale (EnemyRules.draws), so a
 * wizard's Fire pulls packs away as it does anywhere.
 * With nothing left he sits down and is left alone, and they go for the wizards; healed to YARD_FIRE.mended he gets up again.
 * All of it lives in w.yardFire and runs inside step(). why: code/2026-12-23-the-yard-on-fire
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { basinFull } from './basin';
import { kindle } from './blazes';
import type { Blow } from './blows';
import { T } from './config';
import { drumAt } from './drum';
import { EL } from './elements';
import { turnToward } from './enemies';
import { flameWon } from './flame';
import { angleDiff, len } from './geom';
import { PT } from './patients';
import { OLD } from './patients-roster';
import type { Checkpoint, Mode } from './mode';
import { lineId } from './lines';
import { MAIN_PHASE, mainPhase, pushGate, shoulderAt } from './main-gate';
import { getUp } from './rally';
import { ROUTE, grantRoute } from './route';
import { allDown, forgetFalls, tickSink } from './sink';
import { soakOf } from './hit';
import { spawnAlly, spawnEnemy } from './spawn';
import { nearestSeat } from './speakers';
import { framed, inPicture, lineDone, lineOver, say } from './talk';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { KIND, MAX_BODIES, MAX_SEATS, type World, type YardFire } from './world';
import { yardNear, yardSteps } from './yard-gate';

/** The bales, u from the drum's middle: his own right of it, in the picture as you come up the steps, then two ways round to it: west (1, 2, 3, 6) and east (4, 5). */
export const BALES: readonly (readonly [number, number])[] = [[8.4, -1.6], [-8.5, 6], [-10.8, -1.5], [-6, -8.8], [7.5, 8.2], [11, 3], [2.5, -9.5]];
/** The bale a pack carries its fire to next. */
const NEXT: readonly number[] = [-1, 2, 3, 6, 5, 0, 0];

export const YARD_FIRE = {
  /** Which bales burn at the start, by how many wizards; and the torchbearers round his, and round each of the others. */
  start: [[0, 1], [0, 1, 4], [0, 1, 4, 2], [0, 1, 4, 2, 6]], his: 2, pack: 3,
  /** Bales' radius and u their flame reaches. */
  bale: 1, flame: 1,
  /** The soak that puts a bale out: its health is a body's no blow should kill, so it soaks slowly and needs little of it. */
  soaked: 0.05,
  /** The share of a bale's fire one blow beats down, and s after the last that it starts to come back, and takes to. */
  blow: 0.2, again: 2.5, regrow: 8,
  /** s from the fight's start, and from a pack's coming to a bale, that one of it sets off with straw; how much sooner for each wizard past the first (a share). */
  carry: 9, sooner: 0.15,
  /** Round its fire a torchbearer runs for so many s, then stands and hops for the rest of `turn` s, and the next time runs the other way; u it keeps from him on the way. */
  runs: 1.5, turn: 2.8, clear: 1.8,
  /** Torchbearers over the wall in each wave, and more for each wizard past the first; s after the last one (or the start) that a wave comes at the latest, and with how many left it comes at once, but never sooner than `gap` s (by how many wizards), nor while it would make more than `most` of them. */
  waves: [4, 5, 5, 5], perWizard: 5, every: 14, few: 1, gap: [4.6, 4.6, 4.2, 4], most: 34,
  /** u from the middle that they come in, and s they are in the air (the view's). */
  rim: 12.8, leap: 0.6,
  /** His place, u from his bale's middle; his health's share of a body's; the share healed to that gets him up, and s that takes; how far a push moves him, u/s. */
  stands: [1.8, 0.7], hp: 0.6, mended: 0.4, rises: 0.9, nudge: 2,
  /** s of quiet after the last fire before he speaks, s more he waits to be in everybody's picture, and s at most before he sets off; the way the main gate is from him (turns), and the way he points once it is open: on, through it. */
  breath: 2.5, seen: 3, sets: 9, wayOn: 0.5,
  /** Where he stops short of the gate (u from its marker), s he stands there before he speaks and after it, and s at most. */
  stops: [8.5, 0.5], sees: 1.1, after: 0.4, wonders: 6,
  /** s with everyone down before they are up again at the steps. */
  retry: 2.5,
} as const;

export const YF_PHASE = { cold: 0, lit: 1, fight: 2, out: 3 } as const;
/** w.yardFire.state slots. */
export const YF = {
  phase: 0,
  /** Ticks in this phase. */
  t: 1,
  /** 1 once it is laid. */
  laid: 2,
  /** Waves that have come, and ticks since the last. */
  waves: 3, waveT: 4,
  /** His body's slot + 1 (0: none), ticks he has sat hurt, ticks left of his getting up, and the point of his way to the gate he is walking to. */
  bram: 5, sat: 6, rising: 7, leg: 8,
  /** Ticks with everybody down. */
  down: 9,
  /** How many attackers it was laid with, and ticks he has pointed on through the main gate. */
  first: 10, stood: 11,
  /** How far he has got once the fire is out (BEAT), and ticks in that. */
  beat: 12, beatT: 13,
} as const;
const YF_LEN = 14;
export const BEAT = { breath: 0, thanks: 1, walk: 2, wonder: 3, on: 4, push: 5, point: 6 } as const;

export const newYardFire = (): YardFire => ({
  state: new Int32Array(YF_LEN), slot: new Int16Array(BALES.length).fill(-1), lit: new Int32Array(BALES.length), out: new Uint8Array(BALES.length),
  beat: new Float64Array(BALES.length), beatT: new Int32Array(BALES.length), carryT: new Int32Array(BALES.length),
  home: new Uint8Array(MAX_BODIES), bring: new Uint8Array(MAX_BODIES), came: new Int32Array(MAX_BODIES),
});

/** Has it been called: is the old soldier back in the yard? */
export const yardFireCalled = (w: World): boolean => !!w.yardFire && w.yardFire.state[YF.phase] !== YF_PHASE.cold;
export const yardFireLaid = (w: World): boolean => !!w.yardFire && w.yardFire.state[YF.laid] === 1;
export const yardFirePhase = (w: World): number => (w.yardFire ? w.yardFire.state[YF.phase] : YF_PHASE.cold);
/** Is it being fought, with somebody near: the downed and starting over are its business then, not the battery's? */
export const yardFought = (w: World): boolean => yardFireLaid(w) && yardFirePhase(w) < YF_PHASE.out && yardNear(w);

/** Bale k's middle, in the world. */
export function baleAt(w: World, k: number): [number, number] {
  const [x, y] = drumAt(w);
  return [x + BALES[k][0], y + BALES[k][1]];
}
export const baleBurns = (w: World, k: number): boolean => w.yardFire!.lit[k] > 0;
/** How much of bale k's fire is left, 0..1: less as it is soaked or beaten. */
export function baleFire(w: World, k: number): number {
  const f = w.yardFire!;
  return f.lit[k] ? Math.max(0, Math.min(1 - f.beat[k], 1 - soakOf(w, f.slot[k]) / YARD_FIRE.soaked)) : 0;
}
const isBale = (w: World, i: number): boolean => i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.bale;
/** Which bale body i is, or -1. */
export const baleOf = (w: World, i: number): number => (yardFireLaid(w) && isBale(w, i) ? w.yardFire!.slot.indexOf(i) : -1);

/** His body, or -1. */
export function fireBram(w: World): number {
  const i = w.yardFire ? w.yardFire.state[YF.bram] - 1 : -1;
  return i >= 0 && w.bodies.kind[i] === KIND.ally ? i : -1;
}
const isBram = (w: World, i: number): boolean => i >= MAX_SEATS && fireBram(w) === i;
/** Does he sit hurt, or is he getting up? */
export const bramSits = (w: World): boolean => !!w.yardFire && (w.yardFire.state[YF.sat] > 0 || w.yardFire.state[YF.rising] > 0);
/** Is he at his bale, beating at a fire that burns there? */
export const bramBeats = (w: World): boolean => fireBram(w) >= 0 && !bramSits(w) && baleBurns(w, 0);
/** The bale torchbearer i is taking burning straw to, or -1. */
export const bringsTo = (w: World, i: number): number => (yardFireLaid(w) && w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.torchbearer ? w.yardFire!.bring[i] - 1 : -1);

/** Is body i one of the yard's attackers: a torchbearer, or the goblin that comes with the last of them? */
const ours = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.yardFire!.came[i] > 0;
const party = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(1, n); };

/** The yard burns from now on: he has left the infirmary for his post. */
export function callYardFire(w: World): void {
  if (!w.yardFire || yardFireCalled(w)) return;
  w.yardFire.state[YF.phase] = YF_PHASE.lit;
  if (!w.inf) return;
  const i = w.inf.slot[OLD];
  if (i >= 0) w.bodies.kind[i] = KIND.none;
  w.inf.slot[OLD] = -1; w.inf.phase[OLD] = PT.away;
}

function attacker(w: World, x: number, y: number, home: number, bring = -1, arch: number = ARCH.torchbearer): void {
  const i = spawnEnemy(w, arch, x, y);
  if (i < 0) return;
  const f = w.yardFire!;
  f.home[i] = home + 1; f.bring[i] = bring + 1; f.came[i] = w.clock[0] + 1;
}

function light(w: World, k: number): void {
  const f = w.yardFire!, [x, y] = baleAt(w, k);
  if (f.lit[k] || f.out[k] || f.state[YF.phase] === YF_PHASE.out) return;
  f.lit[k] = w.clock[0] + 1; f.carryT[k] = 0; f.beat[k] = 0;
  kindle(w, x, y, YARD_FIRE.flame, 3600);
}

function lay(w: World): void {
  const f = w.yardFire!, burning: readonly number[] = YARD_FIRE.start[party(w) - 1];
  f.state[YF.laid] = 1;
  for (let k = 0; k < BALES.length; k++) f.slot[k] = spawnEnemy(w, ARCH.bale, ...baleAt(w, k));
  for (const k of burning) {
    const [x, y] = baleAt(w, k), n = k === 0 ? YARD_FIRE.his : YARD_FIRE.pack;
    light(w, k);
    const r = YARD_FIRE.flame + ARCHETYPES[ARCH.torchbearer].lured!.ring;
    for (let c = 0; c < n; c++) { const a = 0.6 + c * 0.17; attacker(w, x + cosTurns(a) * r, y + sinTurns(a) * r, k); }
  }
  f.state[YF.first] = attackersLeft(w);
  const [bx, by] = baleAt(w, 0), i = spawnAlly(w, ARCH.patient, bx + YARD_FIRE.stands[0], by + YARD_FIRE.stands[1], { face: 0.5 });
  if (i < 0) return;
  w.bodies.hp[i] = w.bodies.maxHp[i] * YARD_FIRE.hp;
  f.state[YF.bram] = i + 1;
}

/** How far on round its bale (turns) attacker i runs: to and fro, one after another but all the same way, and never into the old soldier at his. */
function circles(w: World, i: number): number | undefined {
  const b = w.bodies, k = w.yardFire!.home[i] - 1, t = w.clock[0] + k * 47 + (i % 5) * 7, m = fireBram(w);
  if (k < 0 || !ours(w, i)) return undefined;
  if (t % T(YARD_FIRE.turn) >= T(YARD_FIRE.runs)) return 0;
  const on = Math.floor(t / T(YARD_FIRE.turn)) & 1 ? 0.06 : -0.06;
  if (m < 0 || len(b.x[m] - b.x[i], b.y[m] - b.y[i]) > YARD_FIRE.clear) return on;
  const [x, y] = baleAt(w, k), side = angleDiff(atan2Turns(b.y[m] - y, b.x[m] - x), atan2Turns(b.y[i] - y, b.x[i] - x));
  return side > 0 ? -0.06 : 0.06;
}

/** The slot of bale k's own flame, or -1. */
function blazeOf(w: World, k: number): number {
  const z = w.blazes, [x, y] = baleAt(w, k);
  for (let q = 0; q < z.x.length; q++) if (z.until[q] > w.clock[0] && z.x[q] === x && z.y[q] === y) return q;
  return -1;
}
/** Is flame q one of the bales'? */
const isBaleBlaze = (w: World, q: number): number => { for (let k = 0; k < BALES.length; k++) { const [x, y] = baleAt(w, k); if (w.blazes.x[q] === x && w.blazes.y[q] === y) return k; } return -1; };

/** What touched the bales since the last tick, and what is left of their fire. */
function burnBales(w: World): void {
  const f = w.yardFire!, b = w.bodies;
  for (let k = 0; k < BALES.length; k++) {
    if (!isBale(w, f.slot[k])) f.slot[k] = spawnEnemy(w, ARCH.bale, ...baleAt(w, k)); // (the Tools panel clears them; or there was no room)
    const i = f.slot[k];
    if (i < 0) continue;
    if (b.burn[i] > 0 && !b.scald[i]) light(w, k);
    b.hp[i] = b.maxHp[i]; b.burn[i] = b.burnPool[i] = b.frozen[i] = b.stun[i] = b.chill[i] = 0;
    if (soakOf(w, i) >= YARD_FIRE.soaked && !f.lit[k]) f.out[k] = 1; // wet straw won't catch
    if (!f.lit[k]) continue;
    if (f.beatT[k] > 0) f.beatT[k]--;
    else f.beat[k] = Math.max(0, f.beat[k] - 1 / T(YARD_FIRE.regrow));
    const q = blazeOf(w, k);
    if (baleFire(w, k) > 1e-6) {
      // (wizards' own flames can push it off the short list: back, and no newer than it was)
      if (q < 0) { const [x, y] = baleAt(w, k); kindle(w, x, y, YARD_FIRE.flame, 3600); w.blazes.born[blazeOf(w, k)] = f.lit[k] - 1; }
      continue;
    }
    if (q >= 0) w.blazes.until[q] = 0;
    f.lit[k] = 0; f.out[k] = 1;
    w.events.push({ tick: w.clock[0], kind: 'fizzle', who: i, x: b.x[i], y: b.y[i], text: 'Out' });
  }
}

/** Packs whose bale is out go on to the next one that burns on the way, or for whoever is near; now and then one takes the fire further. */
function carry(w: World): void {
  const f = w.yardFire!, b = w.bodies, wait = T(YARD_FIRE.carry / (1 + YARD_FIRE.sooner * (party(w) - 1)));
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!ours(w, i)) continue;
    const to = f.bring[i] - 1;
    if (to >= 0) {
      const [x, y] = baleAt(w, to);
      if (len(b.x[i] - x, b.y[i] - y) < YARD_FIRE.bale + 0.4) { light(w, to); f.bring[i] = 0; }
      else if (f.out[to]) f.bring[i] = 0;
    }
    if (f.bring[i]) continue;
    let h = f.home[i] - 1;
    while (h >= 0 && f.out[h]) h = NEXT[h];
    f.home[i] = h + 1;
  }
  for (let k = 0; k < BALES.length; k++) {
    if (!f.lit[k] || NEXT[k] < 0 || ++f.carryT[k] < wait) continue;
    f.carryT[k] = 0;
    let to = NEXT[k];
    while (to > 0 && f.out[to]) to = NEXT[to];
    let one = true;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      if (!ours(w, i) || f.home[i] !== k + 1 || f.bring[i]) continue;
      const [x, y] = baleAt(w, k);
      if (len(b.x[i] - x, b.y[i] - y) > YARD_FIRE.bale + 1.5) continue; // off after somebody
      if (one && !f.lit[to] && !f.out[to]) f.bring[i] = to + 1;
      one = false;
      f.home[i] = to + 1;
    }
  }
}

const waveSize = (w: World): number => YARD_FIRE.waves[w.yardFire!.state[YF.waves]] + YARD_FIRE.perWizard * (party(w) - 1);
/** Over the wall: by a bale that has yet to burn, with straw for it, else by the one of them furthest from the wizards. */
function wave(w: World): void {
  const f = w.yardFire!, st = f.state, n = waveSize(w);
  const [cx, cy] = drumAt(w), first = st[YF.waves] & 1 ? [2, 3, 6, 5, 4, 1] : [5, 4, 6, 3, 2, 1], to = first.find((k) => !f.lit[k] && !f.out[k]), k = to ?? first[0];
  const mid = atan2Turns(BALES[k][1], BALES[k][0]), step = 1.1 / (YARD_FIRE.rim * 2 * Math.PI);
  st[YF.waves]++; st[YF.waveT] = 0;
  for (let c = 0; c < n; c++) {
    const a = mid + (c - (n - 1) / 2) * step; // (along the wall)
    attacker(w, cx + cosTurns(a) * YARD_FIRE.rim, cy + sinTurns(a) * YARD_FIRE.rim, k, to !== undefined && c === 0 ? to : -1);
  }
  if (st[YF.waves] === YARD_FIRE.waves.length) attacker(w, cx + cosTurns(mid) * (YARD_FIRE.rim - 1), cy + sinTurns(mid) * (YARD_FIRE.rim - 1), -1, -1, ARCH.swarmer);
}

const attackersLeft = (w: World): number => { let n = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i)) n++; return n; };

/** Out of health he sits down where he is (Mode.spares keeps the last of it); healed, or once the fire is out, he gets up. */
function tickBram(w: World): void {
  const st = w.yardFire!.state, b = w.bodies, i = fireBram(w);
  if (i < 0) return;
  const push = len(b.kx[i], b.ky[i]);
  if (push > YARD_FIRE.nudge) { b.kx[i] *= YARD_FIRE.nudge / push; b.ky[i] *= YARD_FIRE.nudge / push; }
  if (st[YF.rising] > 0) { st[YF.rising]--; b.down[i] = 1; return; }
  if (!st[YF.sat]) { if (b.hp[i] > 1) return; b.burn[i] = b.burnPool[i] = 0; }
  const up = b.maxHp[i] * YARD_FIRE.mended;
  if (st[YF.phase] === YF_PHASE.out) b.hp[i] = Math.max(b.hp[i], up);
  if (b.hp[i] < up) { st[YF.sat]++; b.down[i] = T(1); return; }
  st[YF.sat] = 0; st[YF.rising] = b.down[i] = T(YARD_FIRE.rises);
}

/** His way towards the main gate once the fire is out: clear of the wreck and the straw, down the steps, and to where he stops. */
function wayOut(w: World): (readonly [number, number])[] {
  const [x, y] = drumAt(w), [sx, sy] = yardSteps(w), gate = w.def.markers.find((m) => m.id === 'court--gate-battery');
  return [[x + 8.6, y + 1.2], [x + 4.5, y + 6.5], [sx, sy - 2], [sx, sy + 3], ...(gate ? [[gate.x + YARD_FIRE.stops[0], gate.y + YARD_FIRE.stops[1]] as const] : [])];
}
function bramPost(w: World, i: number): [number, number] | undefined {
  if (!isBram(w, i)) return undefined;
  const st = w.yardFire!.state, [bx, by] = baleAt(w, 0), way = wayOut(w);
  if (st[YF.beat] >= BEAT.on && w.mainGate) return shoulderAt(w);
  if (st[YF.beat] < BEAT.walk) return [bx + YARD_FIRE.stands[0], by + YARD_FIRE.stands[1]];
  const at = way[Math.min(st[YF.leg], way.length - 1)];
  if (st[YF.leg] < way.length - 1 && len(w.bodies.x[i] - at[0], w.bodies.y[i] - at[1]) < 0.8) st[YF.leg]++;
  return [at[0], at[1]];
}
/** The last fire is out already, for a start at that moment. */
export function yardSaved(w: World): void {
  const f = w.yardFire;
  if (!f) return;
  if (!f.state[YF.laid]) lay(w);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i)) w.bodies.kind[i] = KIND.none;
  w.blazes.until.fill(0); f.lit.fill(0); f.out.fill(1); f.home.fill(0);
  f.state[YF.waves] = YARD_FIRE.waves.length;
  go(w, YF_PHASE.out);
}

const bramNear = (w: World, i: number, at: readonly [number, number], r: number): boolean => len(w.bodies.x[i] - at[0], w.bodies.y[i] - at[1]) < r;
/** How far he has got once the fire is out (BEAT), and s in that. */
export const bramBeat = (w: World): readonly [number, number] => [w.yardFire!.state[YF.beat], w.yardFire!.state[YF.beatT] / T(1)];
/** Does he stand at the open gate and point on? */
export const bramAtGate = (w: World): boolean => fireBram(w) >= 0 && yardFirePhase(w) === YF_PHASE.out && w.yardFire!.state[YF.beat] === BEAT.point;
/** Has anybody (x, y) in the picture? */
function anySees(w: World, at: readonly [number, number]): boolean {
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.kind[s] === KIND.wizard && framed(w, s, at)) return true;
  return false;
}

/** The fire is out: what he does, one thing after another. He waits for somebody to have him in the picture before he speaks at the gate, and before he pushes. */
function tickEnding(w: World): void {
  const st = w.yardFire!.state, b = w.bodies, i = fireBram(w);
  if (i < 0 || bramSits(w)) return;
  const t = ++st[YF.beatT], next = (beat: number): void => { st[YF.beat] = beat; st[YF.beatT] = 0; }, seen = anySees(w, [b.x[i], b.y[i]]);
  const toGate = (): void => turnToward(w, i, YARD_FIRE.wayOn);
  switch (st[YF.beat]) {
    case BEAT.breath:
      if (t >= T(YARD_FIRE.breath) && (inPicture(w, 'fireBram') || t >= T(YARD_FIRE.breath + YARD_FIRE.seen))) { say(w, 'savedMe', 3, { first: true }); next(BEAT.thanks); }
      return;
    case BEAT.thanks: {
      const s = nearestSeat(w, b.x[i], b.y[i]);
      if (s >= 0) turnToward(w, i, atan2Turns(b.y[s] - b.y[i], b.x[s] - b.x[i]));
      if (lineDone(w, 'savedMe') || t >= T(YARD_FIRE.sets)) next(BEAT.walk);
      return;
    }
    case BEAT.walk:
      if (st[YF.leg] === wayOut(w).length - 1 && bramNear(w, i, wayOut(w).at(-1)!, 0.8)) next(BEAT.wonder);
      return;
    case BEAT.wonder:
      toGate();
      if (!w.talk!.told[lineId('inSummer')]) { if (!seen) st[YF.beatT] = 0; else if (t >= T(YARD_FIRE.sees)) say(w, 'inSummer', 3, { first: true }); }
      else if (lineOver(w, 'inSummer', YARD_FIRE.after) || t >= T(YARD_FIRE.wonders)) next(BEAT.on);
      return;
    case BEAT.on:
      if (!w.mainGate || !bramNear(w, i, shoulderAt(w), 0.6)) return;
      toGate();
      if (seen && Math.abs(angleDiff(b.face[i], YARD_FIRE.wayOn)) < 0.03) { pushGate(w); next(BEAT.push); }
      return;
    case BEAT.push:
      if (mainPhase(w) === MAIN_PHASE.wide) next(BEAT.point);
      return;
    default: st[YF.stood]++;
  }
}
/** Last in the tick: he goes with the leaf he pushes, and then points on. */
function atLeaf(w: World): void {
  const i = fireBram(w), beat = w.yardFire!.state[YF.beat], b = w.bodies;
  if (i < 0 || yardFirePhase(w) !== YF_PHASE.out || beat < BEAT.push) return;
  const [x, y] = shoulderAt(w);
  b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = 0;
  b.face[i] = YARD_FIRE.wayOn + (beat === BEAT.push ? w.mainGate!.at[0] * 0.25 : 0);   // (square to the leaf)
}

/** Has a wizard seen him, or begun on the fire? */
function noticed(w: World): boolean {
  const f = w.yardFire!, b = w.bodies, i = fireBram(w);
  for (let s = 0; s < MAX_SEATS; s++) if (i >= 0 && w.seats.active[s] && b.kind[s] === KIND.wizard && framed(w, s, [b.x[i], b.y[i]])) return true;
  return f.out.some((o) => o) || attackersLeft(w) < f.state[YF.first];
}

function again(w: World): void {
  const [x, y] = yardSteps(w), b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s]) continue;
    b.x[s] = x - 0.6 + (s % 2) * 1.2; b.y[s] = y + 0.6 + Math.floor(s / 2) * 1.2; b.kx[s] = b.ky[s] = 0;
    getUp(w, s, 1);
  }
  forgetFalls(w);
}

function go(w: World, phase: number): void { w.yardFire!.state[YF.phase] = phase; w.yardFire!.state[YF.t] = 0; }

/** The yard each tick, after the seats and before the enemies. */
function tickYardFire(w: World): void {
  const f = w.yardFire!, st = f.state;
  if (st[YF.phase] === YF_PHASE.cold || !yardNear(w)) return; // (left alone it waits as it is: a pack has nobody to go for)
  if (!st[YF.laid]) lay(w);
  st[YF.t]++;
  tickBram(w);
  burnBales(w);
  if (st[YF.phase] === YF_PHASE.out) { tickEnding(w); return; }
  tickSink(w);
  st[YF.down] = allDown(w) ? st[YF.down] + 1 : 0;
  if (st[YF.down] >= T(YARD_FIRE.retry)) { st[YF.down] = 0; again(w); }
  if (st[YF.phase] === YF_PHASE.lit) { if (noticed(w)) go(w, YF_PHASE.fight); return; }
  carry(w);
  st[YF.waveT]++;
  const left = attackersLeft(w), more = st[YF.waves] < YARD_FIRE.waves.length;
  const size = more ? waveSize(w) : 0;
  if (more && left + size <= YARD_FIRE.most && (st[YF.waveT] >= T(YARD_FIRE.every) || (left <= YARD_FIRE.few && st[YF.waveT] >= T(YARD_FIRE.gap[party(w) - 1])))) wave(w);
  if (more || left || f.lit.some((l) => l)) return;
  for (let s = 0; s < MAX_SEATS; s++) if (w.bodies.kind[s] === KIND.wizard && w.bodies.downed[s]) getUp(w, s, 0.5);
  forgetFalls(w);
  go(w, YF_PHASE.out);
}

/** Nobody walks through a bale. */
function keepOff(w: World): void {
  const b = w.bodies;
  for (let k = 0; k < BALES.length; k++) {
    const [x, y] = baleAt(w, k);
    for (let s = 0; s < MAX_SEATS; s++) {
      const dx = b.x[s] - x, dy = b.y[s] - y, d = len(dx, dy), edge = YARD_FIRE.bale + b.r[s];
      if (b.kind[s] === KIND.wizard && d < edge && d > 1e-6) { b.x[s] = x + (dx / d) * edge; b.y[s] = y + (dy / d) * edge; }
    }
  }
}

/** A blow at a bale beats its fire down; one whose weapon carries Water lands, and soaks it too. */
function struckBale(w: World, t: number, o: Blow): 'skip' | 'took' | undefined {
  const k = baleOf(w, t), f = w.yardFire!;
  if (k < 0) return undefined;
  if (!f.lit[k]) return o.p ? undefined : 'skip';
  f.beat[k] = Math.min(1, f.beat[k] + YARD_FIRE.blow); f.beatT[k] = T(YARD_FIRE.again);
  return o.p?.counts[o.p.at + EL.water - 1] ? undefined : 'took';
}

/** A world with the burning yard among its places, over that world's own rules. */
export function withYardFire(m: Mode): Mode {
  const all = m.checkpoints ?? [], shield = all.find((c) => c.id === 'shield');
  const start: Checkpoint = { id: 'yard-fire', name: 'The guards\' yard on fire', apply: (w) => {
    shield?.apply(w);
    flameWon(w);
    basinFull(w);
    grantRoute(w, EL.water, ROUTE.water);
    callYardFire(w);
    again(w);
    const b = w.bodies;
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) b.y[s] += 1;
  } };
  const mine = (w: World): boolean => yardFireLaid(w);
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (w.drum && w.battery) w.yardFire = newYardFire(); },
    director: (w) => { m.director(w); if (w.yardFire) tickYardFire(w); },
    late: (w) => { m.late?.(w); if (!mine(w) || !yardNear(w)) return; keepOff(w); atLeaf(w); },
    struck: (w, src, t, o) => (mine(w) && baleOf(w, t) >= 0 ? struckBale(w, t, o) : m.struck?.(w, src, t, o)),
    spares: (w, i) => (mine(w) && isBram(w, i)) || (m.spares?.(w, i) ?? false),
    unhurt: (w, i) => (mine(w) && isBram(w, i) && (bramSits(w) || yardFirePhase(w) !== YF_PHASE.fight)) || (m.unhurt?.(w, i) ?? false),
    enemies: {
      ...m.enemies,
      restAt: (w, i) => { const to = mine(w) ? bringsTo(w, i) : -1; return to >= 0 ? baleAt(w, to) : m.enemies?.restAt?.(w, i); },
      circles: (w, i) => (mine(w) ? circles(w, i) : undefined) ?? m.enemies?.circles?.(w, i),
      allyPost: (w, i) => (mine(w) ? bramPost(w, i) : undefined) ?? m.enemies?.allyPost?.(w, i),
      draws: (w, i, q) => {
        const k = mine(w) && ours(w, i) ? isBaleBlaze(w, q) : -1;
        return k < 0 ? m.enemies?.draws?.(w, i, q) ?? true : k === w.yardFire!.home[i] - 1 && !(k === 0 && w.yardFire!.state[YF.sat] > 0);
      },
    },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.yardFire ? [w.yardFire] : [])],
    onSpawn: (w, i) => { m.onSpawn?.(w, i); const f = w.yardFire; if (f) f.home[i] = f.bring[i] = f.came[i] = 0; },
    checkpoints: [...all.filter((c) => c.id !== 'freeplay'), start, ...all.filter((c) => c.id === 'freeplay')],
  };
}
