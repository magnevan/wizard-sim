/**
 * The bodies' per-tick upkeep: pushing apart, doubles vanishing, dummies healing and downed wizards getting up.
 */
import { aloft } from './hurl';
import { possessed } from './possess';
import { BODY, STRUCT, T } from './config';
import { len } from './geom';
import { collideWalls, settleWardLife } from './walls';
import { endWardLife, wardsOn } from './wards';
import { ARCHETYPES } from './archetypes';
import { barsAt, wizardGives } from './hunt';
import { phased } from './guards';
import { unbodied } from './shades';
import { cosTurns, sinTurns } from './trig';
import { AI, EV, KIND, MAX_BODIES, MAX_SEATS, WARD, inWay, isApart, type World } from './world';

/** Bodies nothing moves: the Sanctum's dummies, and rooted archetypes (brambles, vine knots), and whoever is apart. */
export const fixedBody = (w: World, i: number): boolean => possessed(w, i) || w.bodies.kind[i] === KIND.dummy || (w.bodies.kind[i] === KIND.enemy && !!ARCHETYPES[w.bodies.arch[i]].rooted) || isApart(w, i);

/** Bodies that hang clear of everyone (the drum's straw): nothing bumps into them. */
const hung = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && !!ARCHETYPES[w.bodies.arch[i]].hung;

/** How far enemies keep from body `i`'s centre: its radius, or out to the slabs while it wears stone armour. */
export function keepOut(w: World, i: number): number {
  const r = w.bodies.r[i];
  return wardsOn(w, i, WARD.stone).length ? Math.max(r, STRUCT.slabRing) : r;
}

const spreadX = new Float64Array(MAX_BODIES), spreadY = new Float64Array(MAX_BODIES);
/** Two bodies on the very same spot part along a direction of their own: this many turns further round per slot. */
const PART_TURNS = 0.382;

/** How far enemy i likes to keep from the next one's `room`, u; 0 for whoever only its radius keeps apart. */
const room = (w: World, i: number): number => (w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 && !aloft(w, i) ? ARCHETYPES[w.bodies.arch[i]].space ?? 0 : 0);

/** Is enemy i one that enemy j gives way to: a heavy one, coming up against a lighter one that can move its feet? */
const shoves = (w: World, i: number, j: number): boolean =>
  w.bodies.kind[i] === KIND.enemy && w.bodies.kind[j] === KIND.enemy && !!ARCHETYPES[w.bodies.arch[i]].heavy && !ARCHETYPES[w.bodies.arch[j]].heavy
  && !w.bodies.frozen[j] && !(w.bodies.root[j] > 0);

/** Does another enemy stand at enemy i's elbow: it has no more room to give, so what it is nearly at is as near as it gets? */
function crowded(w: World, i: number): boolean {
  const b = w.bodies, ri = room(w, i);
  if (ri) for (let j = MAX_SEATS; j < b.kind.length; j++) {
    const rj = j === i ? 0 : room(w, j);
    if (rj && len(b.x[j] - b.x[i], b.y[j] - b.y[i]) < ri + rj + 0.1) return true;
  }
  return false;
}

/**
 * Enemy i's spot (x, y), or where it stands once it is `within` of it and has others at its elbow: they would only push it
 * off again, and it would never settle to batter. why: code/2026-12-23-elbow-room
 */
export function nearEnough(w: World, i: number, within: number, x: number, y: number): [number, number] {
  const bx = w.bodies.x[i], by = w.bodies.y[i];
  return len(x - bx, y - by) <= within && crowded(w, i) ? [bx, by] : [x, y];
}

/**
 * Enemies edge apart while they are nearer than they are wide (Archetype.space), gently, hardly at all winding up a blow, and never off a grabber's dash.
 * It only spaces them: what a body bumps into and what hits it is still its radius (collide). Every push is worked out
 * from where they all stood, so the slots' order doesn't matter.
 */
function spread(w: World): void {
  const b = w.bodies, n = b.kind.length;
  spreadX.fill(0); spreadY.fill(0);
  for (let i = MAX_SEATS; i < n; i++) {
    const ri = room(w, i);
    if (!ri) continue;
    for (let j = i + 1; j < n; j++) {
      const rj = room(w, j);
      if (!rj) continue;
      let dx = b.x[j] - b.x[i], dy = b.y[j] - b.y[i], d = len(dx, dy);
      const over = ri + rj - d;
      if (over <= 0) continue;
      if (d < 1e-6) { dx = cosTurns(i * PART_TURNS); dy = sinTurns(i * PART_TURNS); d = 1; }
      const k = (over * BODY.spread) / 2 / d;
      const ki = shoves(w, i, j) ? 0 : shoves(w, j, i) ? 2 * k : k, kj = 2 * k - ki; // a heavy one's neighbour makes all the room
      spreadX[i] -= dx * ki; spreadY[i] -= dy * ki;
      spreadX[j] += dx * kj; spreadY[j] += dy * kj;
    }
  }
  for (let i = MAX_SEATS; i < n; i++) {
    const push = len(spreadX[i], spreadY[i]);
    if (push < 1e-9 || b.ai[i] === AI.dash || b.ai[i] === AI.grab || b.frozen[i] || b.down[i] || b.root[i] > 0 || fixedBody(w, i) || w.mode.planted?.(w, i)) continue;
    const most = (BODY.spreadSpeed / 60) * (b.ai[i] === AI.windup ? BODY.spreadPlanted : 1), k = Math.min(1, most / push);
    b.x[i] += spreadX[i] * k; b.y[i] += spreadY[i] * k;
  }
}

/** Where everyone stood before this tick's pushing (`collide`). */
const stoodX = new Float64Array(MAX_BODIES), stoodY = new Float64Array(MAX_BODIES);

/** Bodies push apart (enemies stop at a stone-armoured wizard's slabs), and everyone stays in the arena. Dummies are rooted. */
export function collide(w: World): void {
  const b = w.bodies;
  stoodX.set(b.x); stoodY.set(b.y);
  spread(w);
  for (let i = 0; i < b.kind.length; i++) {
    if (!inWay(w, i) || hung(w, i)) continue;
    for (let j = i + 1; j < b.kind.length; j++) {
      if (!inWay(w, j) || hung(w, j) || phased(w, i) || phased(w, j)) continue; // the Prism's Phase drifts through bodies
      const enemyI = b.kind[i] === KIND.enemy, enemyJ = b.kind[j] === KIND.enemy;
      const ri = enemyJ && !enemyI ? keepOut(w, i) : b.r[i], rj = enemyI && !enemyJ ? keepOut(w, j) : enemyJ && i < MAX_SEATS ? barsAt(w, i, j) : b.r[j];
      const dx = b.x[j] - b.x[i], dy = b.y[j] - b.y[i], d = len(dx, dy), min = ri + rj;
      if (d >= min || d < 1e-9 || w.mode.passes?.(w, i) || w.mode.passes?.(w, j) || (w.shades && (unbodied(w, i) || unbodied(w, j)))) continue;
      let wi = fixedBody(w, i) || w.mode.planted?.(w, i) ? 0 : 1, wj = fixedBody(w, j) || w.mode.planted?.(w, j) ? 0 : 1;
      // Stone armour's slabs are a wall for the enemy, not a shove on the wearer: only real body contact moves the wearer.
      // why: code/2026-12-21-slab-spacing
      if (d >= b.r[i] + b.r[j]) { if (ri !== b.r[i]) wi = 0; if (rj !== b.r[j] && !enemyJ) wj = 0; }
      if (wi && wj) { if (shoves(w, i, j)) wi = 0; else if (shoves(w, j, i)) wj = 0; }
      if (wi && wj && i < MAX_SEATS && b.kind[i] === KIND.wizard && enemyJ) { wi = wizardGives(w, i, j); wj = 1 - wi; }
      if (i < MAX_SEATS && w.mode.givesWay?.(w, j)) wi = 0;
      const tot = wi + wj || 1, push = min - d, ux = dx / d, uy = dy / d;
      b.x[i] -= (ux * push * wi) / tot; b.y[i] -= (uy * push * wi) / tot;
      b.x[j] += (ux * push * wj) / tot; b.y[j] += (uy * push * wj) / tot;
    }
  }
  collideWalls(w, stoodX, stoodY);
  for (let i = 0; i < b.kind.length; i++) {
    b.x[i] = Math.max(-w.dims.w / 2 + b.r[i], Math.min(w.dims.w / 2 - b.r[i], b.x[i]));
    b.y[i] = Math.max(-w.dims.h / 2 + b.r[i], Math.min(w.dims.h / 2 - b.r[i], b.y[i]));
  }
}

/** Dummies heal back to full after a quiet spell; outside an encounter, downed wizards get straight back up. */
export function tickHealth(w: World): void {
  const b = w.bodies;
  for (let i = 0; i < b.kind.length; i++) {
    if (b.kind[i] === KIND.dummy) {
      if (b.hp[i] < b.maxHp[i] && w.clock[0] - b.lastHit[i] > T(BODY.dummyResetAfter)) b.hp[i] = b.maxHp[i];
      if (b.hp[i] < 1) b.hp[i] = 1;
    } else if (b.kind[i] === KIND.wizard && b.hp[i] <= 0 && w.enc.state[0] && !b.downed[i] && !w.mode.sheltered?.(w, i)) {
      // In waves a downed wizard is out until the wave ends.
      endWardLife(w, i); settleWardLife(w, i); // before the fall is measured, so getting up costs what it always does
      b.downed[i] = 1; b.hp[i] = 0; b.burn[i] = 0;
      if (b.heldBy[i] >= 0) b.heldBy[i] = -1;
      w.events.push({ tick: w.clock[0], kind: 'fizzle', who: i, x: b.x[i], y: b.y[i], ev: EV.downed, text: 'downed' });
    } else if (b.kind[i] === KIND.wizard && b.hp[i] <= 0 && (!w.enc.state[0] || w.mode.sheltered?.(w, i))) {
      endWardLife(w, i); settleWardLife(w, i);
      b.hp[i] = b.maxHp[i];
      b.burn[i] = b.frozen[i] = b.stun[i] = 0; b.chill[i] = 0;
      w.events.push({ tick: w.clock[0], kind: 'fizzle', who: i, x: b.x[i], y: b.y[i], ev: EV.downed, text: 'downed' });
    }
  }
}
