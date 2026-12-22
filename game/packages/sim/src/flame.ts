/**
 * The flame at the ward line, in grey (`#flame`): one question, is guarding a fire from behind your own glass fun?
 * A throwaway test room: nothing else reads it, and taking it out is this file, its room and its rows in the tables.
 *
 *   FIRST   glass stands closed from the east edge to the first pylon. A heap of trunks lies on the line beyond it.
 *           Fire lights it, and it burns down while goblins come in from north and south to stamp it out.
 *   SECOND  the glass is on to the second pylon and the party has Shield. Archers across the open ground, soldiers who
 *           come up only behind a pane, and at the far end a second heap, with a brute as its last stamper. A pane of
 *           your own beyond the heap holds its stampers off the fire until they have beaten it down.
 *   DONE    the last glass is closed. X starts over.
 *
 * A heap is a few passive bodies that only Fire touches (ARCH.heap), so every spell that carries Fire lights or feeds it.
 * What has burned stays burned. All of it lives in w.flame and runs inside step(). why: code/2026-12-22-flame-grey
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { WALL } from './compile';
import { BODY, STRUCT, T } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import type { PlayerInput } from './input';
import { BTN } from './input';
import { getUp } from './rally';
import { allDown, forgetFalls, tickSink } from './sink';
import { ROUTE, grantRoute } from './route';
import { spawnAlly, spawnEnemy } from './spawn';
import { damageWall, isField, rayHitsSeg, segLen } from './walls';
import { atan2Turns } from './trig';
import { AI, EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, SURF, TERRAIN, concMax, newSinks, runeMax, type Flame, type World } from './world';

export const FLAME = {
  /** The line's y, and the pylons' x from the east end: the first heap lies between the first two, the second between the last two. */
  lineY: 0, pylons: [24, 16, -24, -32],
  /** s of burning each heap takes, and s of stamping that puts it out. */
  burn: [8, 14], stampOut: 1.5,
  /** s after it is stamped out that it can't catch again. */
  smother: 1,
  /** Share of a heap a further hit of Fire burns at once, and s before the next can. */
  feed: 0.025, feedEvery: 0.4,
  /** s from lighting to the first stamper, between the two of a pair, and between pairs for one wizard (shorter by `morePer` a wizard past the first). */
  first: 0.5, stagger: 1.2, every: 3, morePer: 0.35,
  /** How far north and south of the line stampers come from, and the most on their way to the fire or on it: `capBase` + `capPer` a wizard. */
  from: 9, capBase: 2, capPer: 2,
  /** s without being hit before a goblin that turned on you goes back to the fire. */
  back: 2,
  /** Share of a pane one blow takes off it: a goblin's, and the brute's (which goes for the pane before the fire). */
  crack: 0.1, bruteCrack: 0.4,
  /** u from its spot within which a stamper is on the heap. */
  onHeap: 1.1,
  /** Share of its health the brute must lose before it leaves the fire for whoever is hitting it. */
  brutePatience: 0.1,
  /** Share burned at which the brute comes, and the share the heap can't pass until it has reached the fire or died. */
  bruteAt: 0.5, bruteCap: 0.75,
  /** Archers: where they stand, how far they shoot, and s before a fallen one is replaced. Two alone, three in a party. */
  archers: [[-6, -10], [-20, -10], [6, -10]], shotRange: 32, archerBack: 10,
  /** Where the soldiers crouch, behind the low wall, and u behind a pane they stand. */
  soldiers: [[6.8, 10.8], [9.2, 10.8], [8, 12]], behind: 1.4,
  /** Where the party starts over once the second pylon's glass is up. */
  retry: [[18, 5], [20, 5], [18, 7], [20, 7]],
  /** s with everyone down before the step starts again. */
  again: 2.5,
  /** The share of health the fallen get up with as the glass closes over a heap. */
  closedHp: 0.5,
} as const;

export const FLAME_PHASE = { first: 0, second: 1, done: 2 } as const;
/** w.flame.state slots. */
export const FS = {
  phase: 0,
  /** Ticks since the last pair began (negative: the wait for the first). */
  wave: 1,
  /** Ticks with everyone down. */
  out: 2,
  /** The brute: 1 it has been sent; `bruteCame`: it has reached the fire or died. */
  brute: 3, bruteCame: 4,
  /** Seats that have planted a pane, a bit each. */
  planted: 5,
  /** Ticks each archer's place has been empty (three slots). */
  archer: 6,
  /** Seats that have been placed, a bit each. */
  seen: 9,
} as const;
const FS_LEN = 10;
/** w.flame.wedge: per heap (index * W_LEN). */
export const FW = { burned: 0, lit: 1, stamp: 2, feedT: 3 } as const;
export const W_LEN = 4;
/** w.flame.tag: what a body is here. */
export const FTAG = { none: 0, heap: 1, stamper: 2, brute: 3, angry: 4, archer: 5, soldier: 6 } as const;

/** A heap's bodies, and where heap `k` lies (its ends' x). */
const PIECES = 4;
export const heapSpan = (k: number): readonly [number, number] => (k ? [FLAME.pylons[3], FLAME.pylons[2]] : [FLAME.pylons[1], FLAME.pylons[0]]);

export const newFlame = (): Flame => ({
  state: new Int32Array(FS_LEN), wedge: new Float64Array(2 * W_LEN), tag: new Uint8Array(MAX_BODIES),
  spotX: new Float64Array(MAX_BODIES), spotY: new Float64Array(MAX_BODIES),
  cracks: new Float64Array(MAX_WALLS), crackBorn: new Float64Array(MAX_WALLS), ...newSinks(),
});

const note = (w: World, text: string, x: number, y: number): void => { w.events.push({ tick: w.clock[0], kind: 'fizzle', who: -1, x, y, ev: EV.wiped, text }); };

const wizards = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(1, n); };

/** The closed glass in slot k, from x1 east to x2: the place's own field, which nothing wears down. */
function closeGlass(w: World, k: number, x1: number, x2: number): void {
  const wl = w.walls;
  wl.type[k] = WALL.barrier; wl.owner[k] = TERRAIN; wl.born[k] = 0;
  wl.x1[k] = x1; wl.x2[k] = x2; wl.y1[k] = wl.y2[k] = FLAME.lineY;
  wl.hp[k] = wl.maxHp[k] = 100; wl.charge[k] = 0;
  wl.els.fill(0, k * N_EL, (k + 1) * N_EL);
  wl.els[k * N_EL + EL.shield - 1] = 1;
}

function body(w: World, i: number, tag: number, x: number, y: number): number {
  if (i >= 0) { const f = w.flame!; f.tag[i] = tag; f.spotX[i] = x; f.spotY[i] = y; }
  return i;
}

/** The room as it starts: the first glass, the two heaps. */
export function layFlame(w: World): void {
  grantRoute(w, EL.life, ROUTE.life);
  grantRoute(w, EL.fire, ROUTE.fire);
  closeGlass(w, 0, FLAME.pylons[0], w.dims.w / 2);
  for (let k = 0; k < 2; k++) {
    const [a, b] = heapSpan(k), each = (b - a) / PIECES;
    for (let p = 0; p < PIECES; p++) body(w, spawnEnemy(w, ARCH.heap, a + each * (p + 0.5), FLAME.lineY), FTAG.heap, k, 0);
  }
  w.flame!.state[FS.wave] = -T(FLAME.first);
  w.enc.state[0] = 1; // a fight is on: the downed stay down (sink.ts)
}

/** Is heap k the one to burn now? */
const active = (w: World, k: number): boolean => w.flame!.state[FS.phase] === k;

const myPane = (w: World, k: number): boolean => w.walls.owner[k] >= 0 && isField(w, k);

/** A wizard's pane standing between the heap and where its stampers come from: [slot, its middle], the nearest to the heap's middle, or undefined. */
function heapPane(w: World): [number, number, number] | undefined {
  const k0 = w.flame!.state[FS.phase];
  if (k0 >= FLAME_PHASE.done) return undefined;
  const [a, b] = heapSpan(k0), mid = (a + b) / 2, wl = w.walls;
  let best: [number, number, number] | undefined, bd = Infinity;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!myPane(w, k)) continue;
    const x = (wl.x1[k] + wl.x2[k]) / 2, y = (wl.y1[k] + wl.y2[k]) / 2;
    if (x < a - 1 || x > b + 1 || y >= FLAME.lineY || y < FLAME.lineY - FLAME.from) continue;
    const d = len(x - mid, y - FLAME.lineY);
    if (d < bd) { bd = d; best = [k, x, y]; }
  }
  return best;
}

/** Where stamper i is making for: its spot on the heap, or for the brute the pane it has gone for. */
function goalOf(w: World, i: number): [number, number] {
  const f = w.flame!, p = f.tag[i] === FTAG.brute ? heapPane(w) : undefined;
  return p ? [p[1], p[2]] : [f.spotX[i], f.spotY[i]];
}

/** The pane stamper i is up against on its way there (the brute: also the one it has gone for), or -1. */
export function paneInWay(w: World, i: number): number {
  const f = w.flame!, b = w.bodies, wl = w.walls, x = b.x[i], y = b.y[i], brute = f.tag[i] === FTAG.brute;
  const near = (k: number, slack: number) => segLen(x, y, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]) <= b.r[i] + STRUCT.wallThickness + slack;
  const p = brute ? heapPane(w) : undefined;
  if (p && near(p[0], 0.3)) return p[0];
  const [gx, gy] = goalOf(w, i), dx = gx - x, dy = gy - y, d = len(dx, dy);
  if (d < 1e-6) return -1;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!myPane(w, k) || !near(k, brute ? 0.3 : 0.15)) continue;
    const t = rayHitsSeg(x, y, dx / d, dy / d, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
    if (t >= 0 && t < d) return k;
  }
  return -1;
}

/** Where a stamper is making for this tick: its spot on the heap, where it stands (to beat on a pane), or the brute's pane. */
export function stamperSpot(w: World, i: number): [number, number] | undefined {
  const f = w.flame!, b = w.bodies;
  if (f.tag[i] !== FTAG.stamper && f.tag[i] !== FTAG.brute) return undefined;
  if (paneInWay(w, i) >= 0) return [b.x[i], b.y[i]];
  return goalOf(w, i);
}

/** Which way a stamper faces where it stands: at the pane it is beating, else as it came. */
export function stamperFace(w: World, i: number): number {
  const k = paneInWay(w, i), b = w.bodies, wl = w.walls;
  return k < 0 ? b.face[i] : atan2Turns((wl.y1[k] + wl.y2[k]) / 2 - b.y[i], (wl.x1[k] + wl.x2[k]) / 2 - b.x[i]);
}

/** How broken the pane segment in slot k is, 0..1, by the blows counted on it (a barrier has no health of its own). */
export const crackedOf = (w: World, k: number): number => (w.flame!.crackBorn[k] === w.walls.born[k] + 1 ? w.flame!.cracks[k]! : 0);

/** A blow cracks the whole pane it lands on; enough of them break it. */
function crack(w: World, k: number, share: number): void {
  const f = w.flame!, wl = w.walls, owner = wl.owner[k], born = wl.born[k];
  for (let n = 0; n < MAX_WALLS; n++) {
    if (wl.owner[n] !== owner || wl.born[n] !== born || !isField(w, n)) continue;
    f.cracks[n] = crackedOf(w, n) + share;
    f.crackBorn[n] = born + 1;
    if (f.cracks[n]! < 1 - 1e-6) continue;
    wl.type[n] = WALL.none;
    w.events.push({ tick: w.clock[0], kind: 'burst', who: owner, x: (wl.x1[n] + wl.x2[n]) / 2, y: (wl.y1[n] + wl.y2[n]) / 2, amount: 0.8, look: EL.shield, ev: EV.wallBreak });
  }
}

/** Is body i on its spot and able to stamp? */
export const stamping = (w: World, i: number): boolean => {
  const f = w.flame!, b = w.bodies;
  return (f.tag[i] === FTAG.stamper || f.tag[i] === FTAG.brute) && b.kind[i] === KIND.enemy && !b.stun[i] && !b.frozen[i] && !b.down[i]
    && len(b.x[i] - f.spotX[i], b.y[i] - f.spotY[i]) <= FLAME.onHeap && paneInWay(w, i) < 0;
};

/** Sends a stamper to heap k from the north (side -1) or the south (1). */
function send(w: World, k: number, side: number, tag: number): void {
  const [a, b] = heapSpan(k), mid = (a + b) / 2;
  let sent = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.flame!.tag[i] === tag && w.bodies.kind[i] === KIND.enemy) sent++;
  // at the second heap, spread over more of it than one pane covers
  const at = (k ? [-3, 1, 2.8, -1] : [-2, 1.2, -0.4, 2.6])[sent & 3];
  const i = spawnEnemy(w, tag === FTAG.brute ? ARCH.brute : ARCH.swarmer, mid + at * 1.5, FLAME.lineY + side * FLAME.from, { face: side < 0 ? 0.25 : 0.75 });
  body(w, i, tag, mid + at, FLAME.lineY + side * 0.3);
}

/** The heaps: what touched them this tick, the burning, the stamping. */
function burnHeaps(w: World): void {
  const f = w.flame!, b = w.bodies, st = f.state;
  const touched = [false, false], hit = [false, false], stamp = [false, false];
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy) continue;
    if (f.tag[i] === FTAG.heap) {
      const k = f.spotX[i];
      // only Fire gets this far (onlyFire; the mode skips blows), so any hit since last tick is Fire
      if (b.burn[i] > 0) touched[k] = true;
      if (b.lastHit[i] > 0) { touched[k] = hit[k] = true; }
      b.lastHit[i] = 0; b.burn[i] = 0; b.burnPool[i] = 0; b.hp[i] = b.maxHp[i];
    } else if (st[FS.phase] < FLAME_PHASE.done && stamping(w, i)) stamp[st[FS.phase]] = true;
  }
  for (let k = 0; k < 2; k++) {
    const at = k * W_LEN, v = f.wedge;
    if (v[at + FW.feedT] > 0) v[at + FW.feedT]--;
    if (!active(w, k)) continue;
    const [x0, x1] = heapSpan(k), mid = (x0 + x1) / 2;
    if (!v[at + FW.lit]) {
      v[at + FW.stamp] = 0;
      if (!touched[k] || v[at + FW.feedT] > 0) continue;
      v[at + FW.lit] = 1; v[at + FW.feedT] = T(FLAME.feedEvery);
      note(w, 'It catches', mid, FLAME.lineY);
    } else if (hit[k] && !v[at + FW.feedT] && !stamp[k]) {
      v[at + FW.burned] += FLAME.feed; v[at + FW.feedT] = T(FLAME.feedEvery);
    }
    if (stamp[k]) {
      if (++v[at + FW.stamp] >= T(FLAME.stampOut)) { v[at + FW.lit] = 0; v[at + FW.stamp] = 0; v[at + FW.feedT] = T(FLAME.smother); note(w, 'Stamped out', mid, FLAME.lineY); continue; }
    } else {
      if (v[at + FW.stamp] > 0) v[at + FW.stamp]--;
      v[at + FW.burned] += 1 / T(FLAME.burn[k]!);
    }
    if (k === 1 && !st[FS.bruteCame]) v[at + FW.burned] = Math.min(v[at + FW.burned], FLAME.bruteCap);
    if (v[at + FW.burned] >= 1) { v[at + FW.burned] = 1; v[at + FW.lit] = 0; burned(w, k); }
  }
}

/** A heap is ash: the glass moves on, its stampers turn on the party. */
function burned(w: World, k: number): void {
  const f = w.flame!, st = f.state, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (f.tag[i] === FTAG.heap && f.spotX[i] === k) { b.kind[i] = KIND.none; f.tag[i] = FTAG.none; }
    else if (f.tag[i] === FTAG.stamper || f.tag[i] === FTAG.brute || f.tag[i] === FTAG.angry) f.tag[i] = FTAG.none; // the party's now, for good
  }
  st[FS.wave] = -T(FLAME.first);
  if (k === 0) {
    closeGlass(w, 1, FLAME.pylons[1], FLAME.pylons[0]);
    st[FS.phase] = FLAME_PHASE.second;
    grantRoute(w, EL.shield, ROUTE.shield);
    fillOpenGround(w);
    for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && b.downed[s]) getUp(w, s, FLAME.closedHp);
    forgetFalls(w);
    note(w, 'The glass comes down', FLAME.pylons[1], FLAME.lineY);
    return;
  }
  closeGlass(w, 2, -w.dims.w / 2, FLAME.pylons[1]);
  st[FS.phase] = FLAME_PHASE.done;
  w.missiles.alive.fill(0);
  w.enc.state[0] = 0; // the fight is over: nobody stays down
  for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && b.downed[s]) getUp(w, s, FLAME.closedHp);
  // what was caught inside the line is gone; what is outside can't reach anyone
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.y[i] >= FLAME.lineY) { b.kind[i] = KIND.none; f.tag[i] = FTAG.none; }
  note(w, 'Silence', FLAME.pylons[2], FLAME.lineY);
}

const archerCount = (w: World): number => (wizards(w) === 1 ? 2 : 3);

function archer(w: World, k: number): void {
  const [x, y] = FLAME.archers[k];
  body(w, spawnEnemy(w, ARCH.caster, x, y, { face: 0.25 }), FTAG.archer, x, y);
}

function fillOpenGround(w: World): void {
  for (let k = 0; k < archerCount(w); k++) archer(w, k);
  for (let k = 0; k < (wizards(w) > 2 ? 3 : 2); k++) {
    const [x, y] = FLAME.soldiers[k];
    body(w, spawnAlly(w, ARCH.soldier, x, y, { face: 0.75 }), FTAG.soldier, x, y);
  }
}

/** A fallen archer's place is taken again after a while, so the open ground stays worth a pane. */
function reinforce(w: World): void {
  const f = w.flame!, st = f.state, b = w.bodies;
  for (let k = 0; k < archerCount(w); k++) {
    let there = false;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (f.tag[i] === FTAG.archer && b.kind[i] === KIND.enemy && f.spotX[i] === FLAME.archers[k][0]) there = true;
    if (there) st[FS.archer + k] = 0;
    else if (++st[FS.archer + k] >= T(FLAME.archerBack)) { st[FS.archer + k] = 0; archer(w, k); }
  }
}

/** The stampers: sent in pairs while the heap burns, turned for a moment on whoever hits them, beating down panes in their way. */
function stampers(w: World): void {
  const f = w.flame!, st = f.state, b = w.bodies, phase = st[FS.phase];
  if (phase === FLAME_PHASE.done) return;
  const at = phase * W_LEN, n = wizards(w), pane = heapPane(w);
  let coming = 0, brute = -1;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    let tag: number = f.tag[i];
    if (tag !== FTAG.stamper && tag !== FTAG.brute && tag !== FTAG.angry) continue;
    if (b.kind[i] !== KIND.enemy) continue;
    // a goblin turns on whoever hits it, and goes back once left alone; the brute shrugs off a touch, and everything while there is a pane to break
    const big = b.arch[i] === ARCH.brute, hit = b.lastHit[i] > 0 && w.clock[0] - b.lastHit[i] < T(FLAME.back);
    const roused = big ? hit && !pane && b.hp[i] < b.maxHp[i] * (1 - FLAME.brutePatience) : hit;
    tag = f.tag[i] = roused ? FTAG.angry : big ? FTAG.brute : FTAG.stamper;
    if (!big) coming++;
    if (tag === FTAG.angry) continue;
    if (big) brute = i;
    const k = paneInWay(w, i);
    if (k < 0) continue;
    b.slamX[i] = b.x[i] + 100; // the brute's blow on glass rolls no shockwave: put its start out of reach
    if (b.ai[i] !== AI.cooldown || b.aiT[i] !== 0) continue; // the tick its blow lands
    damageWall(w, k, ARCHETYPES[b.arch[i]].damage, 0, b.x[i], b.y[i]);
    crack(w, k, big ? FLAME.bruteCrack : FLAME.crack);
    if (big) st[FS.bruteCame] = 1;
  }
  if (phase === FLAME_PHASE.second && st[FS.brute] && !st[FS.bruteCame] && (brute < 0 || stamping(w, brute))) st[FS.bruteCame] = 1;
  if (!f.wedge[at + FW.lit]) return;
  if (phase === FLAME_PHASE.second && f.wedge[at + FW.burned] >= FLAME.bruteAt) {
    if (!st[FS.brute]) { st[FS.brute] = 1; send(w, 1, -1, FTAG.brute); }
    return; // the brute is the last
  }
  const t = ++st[FS.wave], gap = T(FLAME.every / (1 + FLAME.morePer * (n - 1))), cap = FLAME.capBase + FLAME.capPer * n;
  if (t === 0 && coming < cap) send(w, phase, -1, FTAG.stamper);
  // at the second heap every stamper comes from outside, so a pane beyond it stands in their way
  if (t === T(FLAME.stagger) && coming < cap) send(w, phase, phase === FLAME_PHASE.first ? 1 : -1, FTAG.stamper);
  if (t >= Math.max(gap, T(FLAME.stagger) + 1)) st[FS.wave] = -1;
}

/** One pane each: raising a new one drops the one before. */
function onePane(w: World): void {
  const wl = w.walls, f = w.flame!;
  for (let s = 0; s < MAX_SEATS; s++) {
    let newest = -1;
    for (let k = 0; k < MAX_WALLS; k++) if (wl.owner[k] === s && isField(w, k) && wl.born[k] > newest) newest = wl.born[k];
    if (newest < 0) continue;
    f.state[FS.planted] |= 1 << s;
    for (let k = 0; k < MAX_WALLS; k++) {
      if (wl.owner[k] !== s || !isField(w, k) || wl.born[k] === newest) continue;
      wl.type[k] = WALL.none;
      w.events.push({ tick: w.clock[0], kind: 'burst', who: s, x: (wl.x1[k] + wl.x2[k]) / 2, y: (wl.y1[k] + wl.y2[k]) / 2, amount: 0.5, look: EL.shield, ev: EV.wallExpired });
    }
  }
}

/** The archers shoot at wizards, not at the soldiers crouched behind their wall: the nearest one up, or -1. */
export function archerMark(w: World, i: number): number {
  const b = w.bodies;
  if (w.flame!.tag[i] !== FTAG.archer) return -1;
  let best = -1, bd = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (b.kind[s] !== KIND.wizard || b.downed[s]) continue;
    const d = len(b.x[s] - b.x[i], b.y[s] - b.y[i]);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

/** Where soldier i goes: behind the westmost pane that stands north of the low wall, else back behind the wall. */
export function soldierPost(w: World, i: number): [number, number] | undefined {
  const f = w.flame!, wl = w.walls;
  if (f.tag[i] !== FTAG.soldier) return undefined;
  const home: [number, number] = [f.spotX[i], f.spotY[i]];
  let px = Infinity, py = 0;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (wl.owner[k] < 0 || !isField(w, k)) continue;
    const x = (wl.x1[k] + wl.x2[k]) / 2, y = (wl.y1[k] + wl.y2[k]) / 2;
    if (y < home[1] - 2 && y > FLAME.lineY + 0.5 && x < px) { px = x; py = y; }
  }
  if (px === Infinity) return home;
  return [px + (f.spotX[i] - FLAME.soldiers[2][0]), py + FLAME.behind];
}

/** Everyone down: up again at the last closed glass. What has burned stays burned. */
function restart(w: World): void {
  const f = w.flame!, st = f.state, b = w.bodies, s = w.seats, wl = w.walls, phase = st[FS.phase];
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (f.tag[i] !== FTAG.heap && b.kind[i] !== KIND.none) { b.kind[i] = KIND.none; f.tag[i] = FTAG.none; }
  for (let k = 0; k < MAX_WALLS; k++) if (wl.owner[k] !== TERRAIN && wl.type[k] !== WALL.none) wl.type[k] = WALL.none;
  w.missiles.alive.fill(0);
  // nothing still burning may relight a heap by itself
  w.zones.type.fill(0);
  for (let c = 0; c < w.surf.kind.length; c++) if (w.surf.kind[c] === SURF.fire) w.surf.life[c] = 1;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (f.tag[i] === FTAG.heap) b.burn[i] = b.burnPool[i] = b.lastHit[i] = 0;
  for (let k = 0; k < 2; k++) f.wedge[k * W_LEN + FW.lit] = 0;
  st[FS.wave] = -T(FLAME.first); st[FS.brute] = st[FS.bruteCame] = st[FS.out] = 0;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!s.active[i]) continue;
    const [x, y] = phase ? FLAME.retry[i] : w.starts[i];
    b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
    getUp(w, i, 1);
    for (let e = 1; e <= N_EL; e++) s.runes[i * N_EL + e - 1] = runeMax(w, i, e);
    s.conc[i] = concMax(w, i);
  }
  forgetFalls(w);
  if (phase) fillOpenGround(w);
  note(w, 'Again', b.x[0], b.y[0]);
}

/** X once it is done: the room as it was. */
export function flamePress(w: World, inputs: readonly PlayerInput[]): void {
  const f = w.flame!, s = w.seats;
  if (f.state[FS.phase] !== FLAME_PHASE.done) return;
  for (let i = 0; i < MAX_SEATS; i++) {
    const inp = inputs[i];
    if (!inp || !s.active[i] || !(inp.buttons & ~s.prevButtons[i] & BTN.use)) continue;
    const b = w.bodies, wl = w.walls;
    for (let j = MAX_SEATS; j < MAX_BODIES; j++) { b.kind[j] = KIND.none; f.tag[j] = FTAG.none; }
    for (let k = 0; k < MAX_WALLS; k++) wl.type[k] = WALL.none;
    f.state.fill(0); f.wedge.fill(0); f.cracks.fill(0); f.crackBorn.fill(0);
    w.party!.pools[EL.shield - 1] = 0;
    for (let t = 0; t < MAX_SEATS; t++) s.conc[t] = concMax(w, t);
    restart(w);
    layFlame(w);
    return;
  }
}

/** A player who joins once the glass has moved on starts with the party, not back at the east end. */
function placeJoiners(w: World): void {
  const st = w.flame!.state, b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || st[FS.seen] & (1 << s)) continue;
    st[FS.seen] |= 1 << s;
    if (st[FS.phase] === FLAME_PHASE.first) continue;
    b.x[s] = FLAME.retry[s][0]; b.y[s] = FLAME.retry[s][1];
    w.seats.conc[s] = concMax(w, s);
  }
}

/** The room each tick, after the seats and before the enemies. */
export function tickFlame(w: World): void {
  const f = w.flame!, st = f.state;
  placeJoiners(w);
  onePane(w);
  if (st[FS.phase] === FLAME_PHASE.done) return;
  tickSink(w);
  if (allDown(w)) { if (++st[FS.out] >= T(FLAME.again)) restart(w); return; }
  st[FS.out] = 0;
  burnHeaps(w);
  stampers(w);
  if (st[FS.phase] === FLAME_PHASE.second) reinforce(w);
}

/** Is wizard i within `r` of the live heap (the prompt's "you are at the fire")? */
export function nearHeap(w: World, i: number, r: number): boolean {
  const k = w.flame!.state[FS.phase];
  if (k >= FLAME_PHASE.done) return false;
  const [a, b] = heapSpan(k);
  return segLen(w.bodies.x[i], w.bodies.y[i], a, FLAME.lineY, b, FLAME.lineY) <= r + BODY.wizardRadius;
}
