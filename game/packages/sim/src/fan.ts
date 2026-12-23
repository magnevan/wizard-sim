/**
 * How a pack comes at you: each goblin takes a place in a fan round its target instead of walking straight in, so three
 * come from one side and nine from all round, and each walks at its own pace with a slight weave.
 *
 * It only bends the path. Close up they come straight in; one with no clear way to its target, or to where the bend
 * would take it, walks by the nav field as ever; and an order or a mode's post never comes here (enemies.ts).
 * Everything follows from where the bodies stand, their slots and the clock, so it adds nothing to a world's state.
 * why: design/2026-12-23-goblins-fan-out
 */
import { ARCHETYPES } from './archetypes';
import { FAN } from './config';
import { len } from './geom';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { keepOut } from './body-ticks';
import { clearWay } from './nav';
import { workAdd } from './work';
import { KIND, MAX_BODIES, MAX_SEATS, type World } from './world';

/** A share of 0..1 that is slot i's own, `k` for several of them. */
const own = (i: number, k: number): number => { const v = i * 0.6180339887 + k * 0.3819660113; return v - Math.floor(v); };

/** Slot i's own pace, as a multiple of its archetype's: up to FAN.uneven either way. */
export const paceOf = (w: World, i: number): number => (ARCHETYPES[w.bodies.arch[i]].fans ? 1 + FAN.uneven * (2 * own(i, 0) - 1) : 1);

// Scratch, worked out afresh by each tick's planFan (not state): how far round its target each body has yet to go, turns, on its
// way in (toGo) and once it is there (toEdge: no nearer its neighbours than they are wide, or `spread` would push it off again).
const toGo = new Float64Array(MAX_BODIES), toEdge = new Float64Array(MAX_BODIES), bearing = new Float64Array(MAX_BODIES);
const comers: number[] = [], pack: number[] = [];
const byBearing = (i: number, j: number): number => bearing[i] - bearing[j] || i - j;

/** The angle at which body i and one like it stand clear of each other, both at body t: turns. */
function elbow(w: World, i: number, t: number): number {
  const s = Math.min(0.99, (ARCHETYPES[w.bodies.arch[i]].space ?? 0) / (w.bodies.r[i] + keepOut(w, t)));
  return 2 * atan2Turns(s, Math.sqrt(1 - s * s));
}

/** Once a tick, before anyone walks: everyone's place in the fan round the body it went for last tick. */
export function planFan(w: World): void {
  const b = w.bodies, n = b.kind.length;
  toGo.fill(0); toEdge.fill(0);
  if (!FAN.gap) return;
  comers.length = 0;
  for (let i = MAX_SEATS; i < n; i++) if (b.kind[i] === KIND.enemy && b.target[i] >= 0 && ARCHETYPES[b.arch[i]].fans) comers.push(i);
  if (comers.length < 2) return;
  let asked = 0;
  for (let t = 0; t < n; t++) {
    if (b.kind[t] !== KIND.wizard && b.kind[t] !== KIND.ally) continue;
    pack.length = 0;
    asked += comers.length;
    for (const i of comers) {
      if (b.target[i] !== t) continue;
      const dx = b.x[i] - b.x[t], dy = b.y[i] - b.y[t];
      if (len(dx, dy) > FAN.from) continue;
      bearing[i] = atan2Turns(dy, dx);
      pack.push(i);
    }
    const m = pack.length;
    if (m < 2) continue;
    pack.sort(byBearing);
    // in order round the target from the far side of the widest gap, so nobody has to cross anybody
    let first = 0, widest = -1;
    for (let k = 0; k < m; k++) {
      const gap = k ? bearing[pack[k]] - bearing[pack[k - 1]] : bearing[pack[0]] - bearing[pack[m - 1]] + 1;
      if (gap > widest) { widest = gap; first = k; }
    }
    const from = bearing[pack[first]], gap = Math.min(FAN.gap / 360, 1 / m), edge = Math.min(Math.max(gap, elbow(w, pack[0], t)), 1 / m);
    const round = (k: number): number => { const a = bearing[pack[(first + k) % m]] - from; return a < 0 ? a + 1 : a; };
    let mid = 0;
    for (let k = 0; k < m; k++) mid += round(k) / m;
    for (let k = 0; k < m; k++) {
      const i = pack[(first + k) % m], place = k - (m - 1) / 2, now = round(k);
      toGo[i] = mid + place * gap - now;
      toEdge[i] = mid + place * edge - now;
    }
  }
  workAdd('fan bodies', asked);
}

/** Where body i walks now on its way to its target at (tx, ty), `gap` u short of its reach; null: straight there. */
export function fanSpot(w: World, i: number, tx: number, ty: number, gap: number): [number, number] | null {
  const b = w.bodies;
  if (!ARCHETYPES[b.arch[i]].fans || gap <= 0) return null;
  const dx = tx - b.x[i], dy = ty - b.y[i], d = len(dx, dy), most = FAN.turn / 360;
  const round = Math.max(-most, Math.min(most, toGo[i] * FAN.eager)) * Math.min(1, gap / FAN.straight);
  const weave = (FAN.weave / 360) * sinTurns(w.clock[0] / 60 * (0.35 + 0.2 * own(i, 1)) + own(i, 2)) * Math.min(1, gap / FAN.straight);
  const turn = weave - round; // turned left of straight in, it goes round one way; right, the other
  if (Math.abs(turn) < 1e-4) return null;
  const c = cosTurns(turn), s = sinTurns(turn), step = Math.min(d, FAN.look);
  const x = b.x[i] + ((dx * c - dy * s) / d) * step, y = b.y[i] + ((dx * s + dy * c) / d) * step;
  return clearWay(w, b.x[i], b.y[i], tx, ty) && clearWay(w, b.x[i], b.y[i], x, y) ? [x, y] : null;
}

/** Where body i edges to between two blows at its target at (tx, ty): round it, to its own place, once the pack has changed. null: it stays on it. */
export function fanEdge(w: World, i: number, tx: number, ty: number): [number, number] | null {
  const b = w.bodies;
  const dx = b.x[i] - tx, dy = b.y[i] - ty, turn = Math.max(-0.1, Math.min(0.1, toEdge[i])), c = cosTurns(turn), s = sinTurns(turn);
  const x = tx + dx * c - dy * s, y = ty + dx * s + dy * c;
  if (Math.abs(toEdge[i]) < FAN.settle / 360 || len(x - b.x[i], y - b.y[i]) < 0.3) return null; // nearer than 0.3 u it wouldn't walk (enemies.ts move)
  return clearWay(w, b.x[i], b.y[i], x, y) ? [x, y] : null;
}

/** Which way body i faces on its way to `spot`: along its path while it is far off, at its target from FAN.eyes u. */
export const fanFace = (w: World, i: number, spot: [number, number], d: number): number | null =>
  (d > FAN.eyes ? atan2Turns(spot[1] - w.bodies.y[i], spot[0] - w.bodies.x[i]) : null);
