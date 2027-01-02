/**
 * The goblins with a job (archetypes.ts from `hornblower` on): what each does besides walking and striking, which is
 * enemies.ts's.
 *
 *   hornblower: keeps back and blows; heard out, he has more goblins come in from out of sight. Enough damage, a stun or a freeze breaks it off.
 *   wheeler: his wheel stops what comes from in front, rings and bursts too, for himself and for whoever is in the cone behind it. The ground shaking under them it doesn't stop.
 *     He keeps himself between a wizard and those who fight from further back, and shoves whoever comes close; that leaves him open for a moment.
 *   firepot: throws a pot over everything onto a marked spot; it bursts and the ground burns. Killed by fire, his pots burst at his feet.
 *   drummer: while he drums, the goblins round him walk faster and get over their blows sooner. Their wind-ups stay as they are.
 *   carrier: a brute with a rider, who shoots an arrow every few seconds whatever the brute is at.
 *   beekeeper: keeps back and stirs his hive until a swarm comes out. Fire is what bees can't stand; so is anything else that reaches them.
 *   boltcart: pushes a great crossbow that turns slowly and shoots where it points.
 */
import { ARCHETYPES, ATTACK, ARCH } from './archetypes';
import { BODY, JOBS, SCREEN, T } from './config';
import { burstEvent, clearLine, disc } from './effects';
import { EL, N_EL } from './elements';
import { angleDiff, len } from './geom';
import { HIT_KIND, setHitKind } from './hit';
import { spawnMissile } from './missiles';
import { canStand } from './nav';
import { walledOff } from './indoors';
import { walkOf } from './walls';
import { hit, hitOpts, type Payload } from './payload';
import { spawnEnemy } from './spawn';
import { floorDisc } from './surfaces';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { AI, EV, KIND, MAX_BODIES, MAX_SEATS, MISSILE, WILD, alive, type World } from './world';

const awake = (w: World, i: number): boolean => !w.bodies.stun[i] && !w.bodies.frozen[i] && !w.bodies.down[i];

// ---- the horn ------------------------------------------------------------------------------------------------------------

/** How many of `arch` are about body i, itself among them. */
function swarmsNear(w: World, i: number, arch: number): number {
  const b = w.bodies;
  let n = 0;
  for (let j = MAX_SEATS; j < b.kind.length; j++) if (b.kind[j] === KIND.enemy && b.arch[j] === arch && b.hp[j] > 0 && len(b.x[j] - b.x[i], b.y[j] - b.y[i]) < JOBS.crowdIn) n++;
  return n;
}

/** Has horn blower i another call in him, and is there room for whoever would come? How often he has been heard is in slamX (spawn.ts starts it at 0). */
export function mayCall(w: World, i: number): boolean {
  const b = w.bodies, c = ARCHETYPES[b.arch[i]].calls!;
  if (b.slamX[i] >= c.most) return false;
  if (c.beside) return swarmsNear(w, i, c.arch) < JOBS.swarms * swarmsNear(w, i, b.arch[i]);
  let near = 0;
  for (let j = MAX_SEATS; j < b.kind.length; j++) if (b.kind[j] === KIND.enemy && b.hp[j] > 0 && !ARCHETYPES[b.arch[j]].passive && len(b.x[j] - b.x[i], b.y[j] - b.y[i]) < JOBS.crowdIn) near++;
  return near < JOBS.crowd;
}

/** Those horn blower i called come in, out of sight of the wizards, on ground they can walk to them from. */
export function callHelp(w: World, i: number): void {
  const b = w.bodies, c = ARCHETYPES[b.arch[i]].calls!;
  let seat = -1, wizards = 0, bd = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (b.kind[s] !== KIND.wizard || !w.seats.active[s]) continue;
    wizards++;
    const d = len(b.x[s] - b.x[i], b.y[s] - b.y[i]);
    if (!b.downed[s] && d < bd) { bd = d; seat = s; }
  }
  if (seat < 0) return;
  const from: [number, number] | null = c.beside ? [b.x[i], b.y[i]] : wayIn(w, b.x[i], b.y[i], JOBS.comesFrom);
  if (!from) return;
  b.slamX[i]++;
  const [x, y] = from, fetch = w.mode.enemies?.fetch;
  for (let n = 0; n < c.n + (c.beside ? 0 : wizards - 1); n++) {
    const a = c.beside ? b.face[i] + n * 0.2 : (n * 0.382) % 1, r = c.beside ? b.r[i] + 0.5 : 0.9 * Math.sqrt(n), px = x + cosTurns(a) * r, py = y + sinTurns(a) * r, ok = canStand(w, px, py, seat) && (c.beside || !onScreen(w, px, py)) && (!c.beside || clearLine(w, b.x[i], b.y[i], px, py, b.team[i]));
    const at: [number, number] = ok ? [px, py] : from, j = fetch ? fetch(w, i, c.arch, ...at) : spawnEnemy(w, c.arch, ...at);
    if (c.beside && j >= 0) { b.slamX[j] = w.clock[0]; b.slamY[j] = i + MAX_BODIES * b.slamX[i]; }
  }
}

/** The hive swarm j came out of: the beekeeper's body, which of his swarms it is, and the ticks since. Null for one that nobody let out. */
export function hiveOf(w: World, j: number): { keeper: number; nth: number; age: number } | null {
  const b = w.bodies, code = b.slamY[j];
  return code < MAX_BODIES ? null : { keeper: code % MAX_BODIES, nth: Math.floor(code / MAX_BODIES), age: w.clock[0] - b.slamX[j] };
}

/** Is (x, y) on the screen of anybody playing, or within `past` u of its edge? The fallen look on too. */
export function onScreen(w: World, x: number, y: number, past = 0): boolean {
  const b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && w.seats.active[s] && Math.abs(b.x[s] - x) < SCREEN.halfW + past && Math.abs(b.y[s] - y) < SCREEN.halfH + past) return true;
  return false;
}
/**
 * Where somebody comes in who comes from the side of (x, y): past the edge of everybody's screen, `least` u or more from there, on
 * ground with a way on foot to a wizard, on that side of them or as near it as there is any: the wizard nearest to it, or else one who is
 * with them (within a screen's width). In a place too small for that, nearer. Null: there is no such ground, or no wizard within JOBS.comesTo u.
 */
export function wayIn(w: World, x: number, y: number, least: number): [number, number] | null {
  const b = w.bodies, off = (s: number): number => len(b.x[s] - x, b.y[s] - y);
  const seats = Array.from({ length: MAX_SEATS }, (_, s) => s).filter((s) => b.kind[s] === KIND.wizard && w.seats.active[s] && !b.downed[s]).sort((p, q) => off(p) - off(q) || p - q).filter((s, _, all) => len(b.x[s] - b.x[all[0]], b.y[s] - b.y[all[0]]) < SCREEN.halfW * 2 && off(s) < JOBS.comesTo);
  for (const past of JOBS.comesPast) for (const seat of seats) {
    const face = atan2Turns(y - b.y[seat], x - b.x[seat]);
    for (let k = 0; k < 32; k++) {
      const a = face + (k % 2 ? 1 : -1) * Math.ceil(k / 2) / 32, ux = cosTurns(a), uy = sinTurns(a), far = 1 / Math.max(Math.abs(ux) / (SCREEN.halfW + past), Math.abs(uy) / (SCREEN.halfH + past));
      const px = b.x[seat] + ux * far, py = b.y[seat] + uy * far;
      if (len(px - x, py - y) >= least && canStand(w, px, py, seat) && !onScreen(w, px, py, past - 1e-6)) return [px, py];
    }
  }
  return null;
}

/** Horn blower i's call is broken off: it is a while before he tries again. */
export function breakCall(w: World, i: number): void {
  const b = w.bodies, a = ARCHETYPES[b.arch[i]];
  b.ai[i] = AI.cooldown; b.aiT[i] = Math.max(0, T(a.cooldown - a.calls!.retry));
}

// ---- the wheel -----------------------------------------------------------------------------------------------------------

/** Is body j's guard up: on his feet, and not just after a shove that leaves him open? */
export function guardUp(w: World, j: number): boolean {
  const b = w.bodies, g = ARCHETYPES[b.arch[j]].guard;
  return !!g && !b.frozen[j] && !b.stun[j] && !b.down[j] && !(g.opens && b.ai[j] === AI.cooldown && b.aiT[j] < T(g.opens));
}

/** Body j's guard has stopped `amount` of damage. Once that comes to what it holds he is thrown on his back, open, and it starts afresh. `grabHp` counts it. */
export function wearGuard(w: World, j: number, amount: number): void {
  const b = w.bodies, g = ARCHETYPES[b.arch[j]].guard;
  if (!g || b.hp[j] <= 0 || amount <= 0) return;
  b.grabHp[j] += amount;
  if (b.grabHp[j] < g.holds) return;
  b.grabHp[j] = 0;
  b.down[j] = Math.max(b.down[j], T(JOBS.guardFloors));
  w.events.push({ tick: w.clock[0], kind: 'note', who: j, x: b.x[j], y: b.y[j], ev: EV.guardGone });
}

/** Where on body j's guard something going (dirX, dirY) toward body t is met: before him, as far to the side as it flies past his middle. */
export function metAt(w: World, j: number, t: number, dirX: number, dirY: number): { x2: number; y2: number } {
  const b = w.bodies, d = len(dirX, dirY) || 1, ux = dirX / d, uy = dirY / d, out = b.r[j] + 0.25;
  const side = Math.max(-b.r[j], Math.min(b.r[j], (b.x[t] - b.x[j]) * -uy + (b.y[t] - b.y[j]) * ux));
  return { x2: b.x[j] - ux * out - uy * side, y2: b.y[j] - uy * out + ux * side };
}

/** Does something going (dirX, dirY) meet body j's guard? */
export const guardMeets = (w: World, j: number, dirX: number, dirY: number): boolean =>
  guardUp(w, j) && Math.abs(angleDiff(atan2Turns(-dirY, -dirX), w.bodies.face[j])) <= ARCHETYPES[w.bodies.arch[j]].guard!.half;

/** The wheel bearer that stands between body t and `src`, whose spell or shot reaches t going (dirX, dirY), or -1. */
export function coverFor(w: World, t: number, src: number, dirX: number, dirY: number): number {
  if (src < 0) return -1;
  const b = w.bodies, d = len(dirX, dirY) || 1, ux = dirX / d, uy = dirY / d;
  for (let j = MAX_SEATS; j < b.kind.length; j++) {
    if (j === t || b.kind[j] !== KIND.enemy || b.arch[j] !== ARCH.wheeler || b.hp[j] <= 0) continue;
    const ox = b.x[t] - b.x[j], oy = b.y[t] - b.y[j], along = ox * ux + oy * uy, side = Math.abs(ox * uy - oy * ux);
    if ((b.x[src] - b.x[j]) * ux + (b.y[src] - b.y[j]) * uy > 0) continue; // it set out from behind the wheel
    if (along > 0 && along <= JOBS.coverBehind && side <= JOBS.coverSide + along * JOBS.coverWidens && guardMeets(w, j, dirX, dirY)) return j;
  }
  return -1;
}

/** Is body t a wheel bearer whose wheel faces what comes along (dirX, dirY) from `src`, or in the cover of one? */
export const behindWheel = (w: World, t: number, src: number, dirX: number, dirY: number): boolean =>
  w.bodies.kind[t] === KIND.enemy && ((w.bodies.arch[t] === ARCH.wheeler && guardMeets(w, t, dirX, dirY)) || coverFor(w, t, src, dirX, dirY) >= 0);

/** Does an enemy of this kind fight from further back than a blow reaches? */
const fromBehind = (arch: number): boolean => { const a = ARCHETYPES[arch]; return !!(a.bolt || a.keeps || a.lob || a.turn); };

/**
 * Where wheel bearer i stands to guard the others from the one at (sx, sy): on the line between, in front of those who fight
 * from further back, or of all who are with him while they come on. Null: that one is close to him, or there is nobody to
 * guard, and he goes for them himself.
 */
export function guardSpot(w: World, i: number, sx: number, sy: number): [number, number] | null {
  const b = w.bodies;
  if (len(b.x[i] - sx, b.y[i] - sy) < JOBS.guardsFrom) return null;
  let x = 0, y = 0, n = 0, back = false;
  for (let j = MAX_SEATS; j < b.kind.length; j++) {
    if (j === i || b.kind[j] !== KIND.enemy || b.hp[j] <= 0 || b.arch[j] === ARCH.wheeler || ARCHETYPES[b.arch[j]].passive || len(b.x[j] - b.x[i], b.y[j] - b.y[i]) > JOBS.guardsIn) continue;
    const far = fromBehind(b.arch[j]);
    if (back && !far) continue;
    if (far && !back) { back = true; x = y = n = 0; }
    x += b.x[j]; y += b.y[j]; n++;
  }
  if (!n) return null;
  const dx = x / n - sx, dy = y / n - sy, d = len(dx, dy);
  if (d < JOBS.guardsFrom + 1) return null;
  const off = Math.min(JOBS.guardsOff[1], Math.max(d - JOBS.guardsAhead, Math.min(JOBS.guardsOff[0], d * 0.65)));
  return [sx + (dx / d) * off, sy + (dy / d) * off];
}

// ---- the fire pots -------------------------------------------------------------------------------------------------------

const POT_ELS = new Uint8Array(N_EL);
POT_ELS[EL.fire - 1] = 1;
const POT: Payload = { counts: POT_ELS, at: 0, heal: false, scald: false, freeze: false, spell: true, mod: null, look: EL.fire, formN: 1 };

/** s a pot is in the air over `d` u. */
export const potFlight = (d: number): number => (JOBS.potAir + d / JOBS.potSpeed) / BODY.pace;

/** Body i throws a pot to its locked spot. The missile's (tx, ty) is where it lands and arcR the ticks it flies: the view draws the mark and the arc from them. */
export function throwPot(w: World, i: number): void {
  const b = w.bodies, m = w.missiles, dx = b.lockX[i] - b.x[i], dy = b.lockY[i] - b.y[i], d = len(dx, dy) || 1;
  const j = spawnMissile(w, i, POT, dx / d, dy / d, MISSILE.pot, b.dmgMult[i] * ARCHETYPES[b.arch[i]].damage / JOBS.potRune, 0, 0);
  if (j < 0) return;
  const ticks = T(potFlight(d));
  m.tx[j] = b.lockX[i]; m.ty[j] = b.lockY[i]; m.life[j] = ticks; m.arcR[j] = ticks;
  m.vx[j] = ((m.tx[j] - m.x[j]) / ticks) * 60; m.vy[j] = ((m.ty[j] - m.y[j]) / ticks) * 60;
}

/** Pots burst at (x, y): on everyone there, goblins too, and the ground burns for a while. */
export function burstPot(w: World, src: number, x: number, y: number, r: number, scale: number): void {
  setHitKind(HIT_KIND.burst);
  disc(w, POT, src, x, y, r, scale, -1);
  burstEvent(w, src, x, y, r, EL.fire);
  floorDisc(w, x, y, r * JOBS.potBurns, EL.fire, JOBS.potFloor, 1, src);
}
/** A burst of fire from nobody that does `harm` and no more: it leaves nobody and nothing burning. */
export function burstFlash(w: World, x: number, y: number, r: number, harm: number): void {
  const b = w.bodies;
  setHitKind(HIT_KIND.burst);
  for (let i = 0; i < b.kind.length; i++) {
    const dx = b.x[i] - x, dy = b.y[i] - y, d = len(dx, dy);
    if (alive(w, i) && d <= r + b.r[i] && !walledOff(w, x, y, b.x[i], b.y[i])) hit(w, i, POT, { ...hitOpts(POT, WILD, harm / JOBS.potRune, d > 1e-6 ? dx / d : 1, d > 1e-6 ? dy / d : 0), flash: true });
  }
  burstEvent(w, WILD, x, y, r, EL.fire);
}

// ---- the drum ------------------------------------------------------------------------------------------------------------

/** Is body i a drummer who is drumming: up, and after somebody? */
export function drumming(w: World, i: number): boolean {
  const b = w.bodies;
  return b.kind[i] === KIND.enemy && b.arch[i] === ARCH.drummer && b.hp[i] > 0 && b.target[i] >= 0 && awake(w, i);
}

// Scratch, worked out afresh by each tick's planDrums (not state).
const drummers: number[] = [];
/** Once a tick, before anyone walks: who is drumming. */
export function planDrums(w: World): void {
  drummers.length = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (drumming(w, i)) drummers.push(i);
}
const hears = (w: World, i: number, j: number): boolean => i !== j && w.bodies.arch[i] !== ARCH.drummer && len(w.bodies.x[i] - w.bodies.x[j], w.bodies.y[i] - w.bodies.y[j]) <= JOBS.drumReach;
/** Is enemy i driven on by a drum this tick (after planDrums)? */
export const drivenNow = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && drummers.some((j) => hears(w, i, j));
/** The same, for the view. */
export function driven(w: World, i: number): boolean {
  if (w.bodies.kind[i] !== KIND.enemy || ARCHETYPES[w.bodies.arch[i]].passive) return false;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (drumming(w, j) && hears(w, i, j)) return true;
  return false;
}

// ---- the rider -----------------------------------------------------------------------------------------------------------

/** Ticks until the rider on body i would next let go of an arrow; 0 on the tick he does. By the clock, each on his own beat. */
export const riderWaits = (w: World, i: number): number => { const n = T(ARCHETYPES[w.bodies.arch[i]].rider!.every); return (n - ((w.clock[0] + i * 41) % n)) % n; };
/** Has the rider on body i somebody to shoot at: who it is after, near enough and in plain sight? */
export function riderSees(w: World, i: number): boolean {
  const b = w.bodies, t = b.target[i], a = ARCHETYPES[b.arch[i]];
  return t >= 0 && b.hp[i] > 0 && awake(w, i) && len(b.x[t] - b.x[i], b.y[t] - b.y[i]) <= a.rider!.reach && clearLine(w, b.x[i], b.y[i], b.x[t], b.y[t], b.team[i]);
}

// ---- the great crossbow --------------------------------------------------------------------------------------------------

const GREAT_ELS = new Uint8Array(N_EL);
GREAT_ELS[EL.arcane - 1] = 1;
const GREAT: Payload = { counts: GREAT_ELS, at: 0, heal: false, scald: false, freeze: false, shot: true, mod: null, look: EL.arcane, formN: 1 };

/** Which way the great crossbow of body i points, turns: the barrow's way, and how far it is turned off that. */
export const bowFace = (w: World, i: number): number => w.bodies.face[i] + w.bodies.slamX[i];
/** Where its post stands. */
export const bowAt = (w: World, i: number): [number, number] => { const b = w.bodies; return [b.x[i] + cosTurns(b.face[i]) * JOBS.greatPost, b.y[i] + sinTurns(b.face[i]) * JOBS.greatPost]; };

/** Which way it has to point to meet body t at (x, y) with a bolt loosed in `wait` s, if it keeps on as it goes. Of someone inside the post, where they are from him. */
export function aheadOf(w: World, i: number, t: number, x: number, y: number, live: boolean, wait: number): number {
  const b = w.bodies, near = len(x - b.x[i], y - b.y[i]) < JOBS.greatPost + 0.6, [ox, oy] = near ? [b.x[i], b.y[i]] : bowAt(w, i), s = wait + len(x - ox, y - oy) / (JOBS.greatSpeed * BODY.pace);
  const [ax, ay] = live ? walkOf(w, t, s) : [0, 0];
  return atan2Turns(y + ay - oy, x + ax - ox);
}

/** The bolt goes where the bow points, whoever is there by now. */
export function looseGreat(w: World, i: number): void {
  const b = w.bodies, m = w.missiles, dx = cosTurns(bowFace(w, i)), dy = sinTurns(bowFace(w, i)), a = ARCHETYPES[b.arch[i]], back = b.r[i] + 0.25;
  // with something between him and the post, from where he stands, into it
  let [ox, oy] = bowAt(w, i);
  if (!clearLine(w, b.x[i], b.y[i], ox, oy, b.team[i])) { ox = b.x[i]; oy = b.y[i]; }
  const j = spawnMissile(w, i, GREAT, dx, dy, MISSILE.great, (a.damage * b.dmgMult[i]) / 14, 0, 0, ox - dx * back, oy - dy * back);
  if (j < 0) return;
  const v = JOBS.greatSpeed * BODY.pace;
  m.vx[j] = dx * v; m.vy[j] = dy * v; m.r[j] = 0.32; m.life[j] = T(JOBS.greatFlies / v);
}

/** Does enemy i shoot, throw or call from a distance: it starts by how far off its target is, not by the gap to it? */
export const fromAfar = (attack: number): boolean => attack === ATTACK.bolt || attack === ATTACK.grab || attack === ATTACK.lob || attack === ATTACK.call || attack === ATTACK.great;

