/**
 * A brute who throws the small goblins beside him (rated fights with `hurls`, challenge.ts). They walk abreast of him, and those who come later run
 * to him first. When he is ready the nearest runs up, he takes it by the scruff and throws it overarm: it comes down just past the wizard, lies
 * there a moment and gets up to hold them while he walks in. Beat him, stun him or freeze him and he drops the one he holds; beat them
 * first and he has nothing to throw.
 * A drawing of it (view3d/hurl.ts) reads HURL's times and hurlNow. why: design/2026-12-30-a-brute-who-throws-goblins
 */
import { ARCH } from './archetypes';
import { canAct } from './cast';
import { BODY, T } from './config';
import { EL } from './elements';
import { len } from './geom';
import { clearWay } from './nav';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { AI, KIND, MAX_BODIES, MAX_SEATS, alive, type World } from './world';
import { clipRay, walkOf } from './walls';

export const HURL = {
  /** s from bending down for one until his hand reaches it, until he has it, and until it leaves his hand; how far into it he still turns after the wizard; and how long he follows through. */
  takes: 0.18, lifts: 0.36, throws: 1.1, aims: 0.9, after: 0.8,
  /** s from the start of the fight to his first throw at the soonest, and from one throw to the next. */
  first: 0.5, rest: 1.7,
  /** He throws at a wizard this far off, u: nearer than that he has his maul. */
  from: 4.5, to: 17,
  /** A goblin this near him is his to throw, u, and runs up when he is ready; within `grabs` he has hold of it; and one with a wizard this near fights instead. */
  heel: 30, grabs: 1.6, busy: 4.5,
  /** Times his own walk while he has one to throw: he is in no hurry to be near. */
  strolls: 0.5,
  /** Where they walk beside him: u to each side, and from one to the next one out; and times their own walk, to keep up with him. */
  beside: 2.2, apart: 1.8, pace: 1.5,
  /** s in the air, and more for each u it flies; how much of the wizard's walk in that time he allows for; and how far past them it comes down, u. */
  flies: 0.4, perU: 0.03, leads: 0.7, past: 1.2,
  /** s it lies there. */
  lies: 0.6,
  /** Coming down on somebody: how near, u, what it hurts, and how hard it shoves them back towards the brute. */
  hits: 1.1, damage: 8, knock: 7,
} as const;

/** What a body does in a throw. */
export const HURLED = { no: 0, held: 1, flies: 2, throws: 3 } as const;

/** Per body. `does`: HURLED; `t`: ticks of it; `with`: who holds it, or whom it holds; `rest`: ticks until a brute may throw; `flown`: it has been thrown, and is nobody's to throw any more. */
export interface Hurls { does: Uint8Array; t: Int32Array; with: Int16Array; rest: Int32Array; flown: Uint8Array; x0: Float64Array; y0: Float64Array; x1: Float64Array; y1: Float64Array; time: Int32Array }
export const newHurls = (): Hurls => ({
  does: new Uint8Array(MAX_BODIES), t: new Int32Array(MAX_BODIES), with: new Int16Array(MAX_BODIES).fill(-1), rest: new Int32Array(MAX_BODIES).fill(T(HURL.first)), flown: new Uint8Array(MAX_BODIES),
  x0: new Float64Array(MAX_BODIES), y0: new Float64Array(MAX_BODIES), x1: new Float64Array(MAX_BODIES), y1: new Float64Array(MAX_BODIES), time: new Int32Array(MAX_BODIES),
});

const lives = (w: World, i: number, arch: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === arch && w.bodies.hp[i] > 0;
/** Is body i in a brute's hand or in the air? It bumps into nobody then. */
export const aloft = (w: World, i: number): boolean => { const d = w.hurls?.does[i]; return d === HURLED.held || d === HURLED.flies; };

/** Slot i is somebody else's now (Mode.onSpawn): neither thrown nor held. */
export function forgetHurl(w: World, i: number): void {
  const h = w.hurls;
  if (!h) return;
  for (let j = 0; j < MAX_BODIES; j++) if (h.with[j] === i) h.with[j] = -1;
  h.does[i] = HURLED.no; h.with[i] = -1; h.t[i] = h.flown[i] = 0; h.rest[i] = T(HURL.first);
}

/** What body i does in a throw, for the drawing: how long (s), with whom, and how far through its flight. */
export function hurlNow(w: World, i: number, alpha = 0): { does: number; s: number; with: number; k: number } | null {
  const h = w.hurls;
  if (!h?.does[i]) return null;
  const s = (h.t[i] + alpha) / T(1);
  return { does: h.does[i], s, with: h.with[i], k: h.does[i] === HURLED.flies ? Math.min(1, (h.t[i] + alpha) / h.time[i]) : 0 };
}

function nearestWizard(w: World, i: number): [seat: number, d: number] {
  const b = w.bodies;
  let best = -1, bd = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || b.kind[s] !== KIND.wizard || b.downed[s]) continue;
    const d = len(b.x[s] - b.x[i], b.y[s] - b.y[i]);
    if (d < bd) { bd = d; best = s; }
  }
  return [best, bd];
}

/** The brute goblin g keeps beside, or -1: nobody's, or a wizard is upon it. */
function heelOf(w: World, g: number): number {
  const b = w.bodies, h = w.hurls!;
  if (!lives(w, g, ARCH.swarmer) || h.flown[g] || h.does[g] || !canAct(w, g) || nearestWizard(w, g)[1] < HURL.busy) return -1;
  let best = -1, bd: number = HURL.heel;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) { const d = lives(w, i, ARCH.brute) ? len(b.x[i] - b.x[g], b.y[i] - b.y[g]) : Infinity; if (d < bd) { bd = d; best = i; } }
  return best;
}

/** How fast brute i walks, times his own pace. */
export function hurlPace(w: World, i: number): number {
  if (!w.hurls || w.bodies.arch[i] !== ARCH.brute) return 1;
  for (let g = MAX_SEATS; g < MAX_BODIES; g++) if (heelOf(w, g) === i) return HURL.strolls;
  return 1;
}

/** How far a goblin has come from where it stood into his hand, s after he bent for it: 0 to 1. */
export function inHand(s: number): number { const u = Math.max(0, Math.min(1, (s - HURL.takes) / (HURL.lifts - HURL.takes))); return u * u * (3 - 2 * u); }

/** Brute i's hand opens before it was meant to: whoever is in it falls at his feet. */
function drops(w: World, i: number): void {
  const h = w.hurls!, g = h.with[i];
  if (g >= 0 && h.does[g] === HURLED.held && h.with[g] === i) { h.does[g] = HURLED.no; h.with[g] = -1; if (alive(w, g)) w.bodies.down[g] = T(HURL.lies); }
  h.does[i] = HURLED.no; h.with[i] = -1; h.rest[i] = T(HURL.rest);
}

/** Goblin g leaves brute i's hand for just past wizard s, or as far that way as nothing stands in. */
function looses(w: World, i: number, g: number): void {
  const b = w.bodies, h = w.hurls!, [s, d] = nearestWizard(w, i), time = (HURL.flies + HURL.perU * Math.min(HURL.to, d)) / BODY.pace;
  const [lx, ly] = s >= 0 ? walkOf(w, s, time * HURL.leads) : [0, 0], dx = s >= 0 ? b.x[s] + lx - b.x[i] : cosTurns(b.face[i]) * HURL.from, dy = s >= 0 ? b.y[s] + ly - b.y[i] : sinTurns(b.face[i]) * HURL.from;
  const e = len(dx, dy) || 1, ux = dx / e, uy = dy / e, far = Math.max(1, clipRay(w, b.x[i], b.y[i], ux, uy, Math.min(HURL.to + 2, e + HURL.past), b.team[i], true)[0] - b.r[g]);
  h.does[g] = HURLED.flies; h.t[g] = 0; h.time[g] = T(time); h.flown[g] = 1;
  h.x0[g] = b.x[g]; h.y0[g] = b.y[g]; h.x1[g] = b.x[i] + ux * far; h.y1[g] = b.y[i] + uy * far;
}

/** Those in a hand and those in the air, before anybody else moves. `strike`: a plain blow (enemies.ts). */
export function tickHurls(w: World, strike: (w: World, src: number, t: number, dmg: number, knock: number, dx: number, dy: number) => void): void {
  const h = w.hurls, b = w.bodies;
  if (!h) return;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (h.does[i] !== HURLED.throws) continue;
    const g = h.with[i];
    if (!lives(w, i, ARCH.brute) || !canAct(w, i)) { drops(w, i); continue; }
    if (++h.t[i] >= T(HURL.throws + HURL.after)) { h.does[i] = HURLED.no; h.with[i] = -1; h.rest[i] = T(HURL.rest); continue; }
    if (h.t[i] > T(HURL.throws)) continue;
    if (g < 0 || !lives(w, g, ARCH.swarmer)) { drops(w, i); continue; }
    if (h.t[i] === T(HURL.throws)) { looses(w, i, g); h.with[i] = -1; }
  }
  for (let g = MAX_SEATS; g < MAX_BODIES; g++) {
    const does = h.does[g];
    if (does !== HURLED.held && does !== HURLED.flies) continue;
    if (!lives(w, g, ARCH.swarmer)) { h.does[g] = HURLED.no; h.with[g] = -1; continue; }
    h.t[g]++;
    b.vx[g] = b.vy[g] = b.kx[g] = b.ky[g] = 0; b.ai[g] = AI.approach; b.aiT[g] = 0;
    if (does === HURLED.held) {
      const i = h.with[g], left = 1 - inHand(h.t[g] / T(1)), k = left > 0 ? 1 - left / (1 - inHand((h.t[g] - 1) / T(1))) : 1;
      b.x[g] += (b.x[i] - b.x[g]) * k; b.y[g] += (b.y[i] - b.y[g]) * k; b.face[g] = b.face[i];
      continue;
    }
    const k = Math.min(1, h.t[g] / h.time[g]), x1 = h.x1[g], y1 = h.y1[g];
    b.x[g] = h.x0[g] + (x1 - h.x0[g]) * k; b.y[g] = h.y0[g] + (y1 - h.y0[g]) * k; b.face[g] = atan2Turns(y1 - h.y0[g], x1 - h.x0[g]);
    if (k < 1) continue;
    h.does[g] = HURLED.no; b.down[g] = Math.max(b.down[g], T(HURL.lies));
    for (let s = 0; s < MAX_SEATS; s++) {
      if (!w.seats.active[s] || b.kind[s] !== KIND.wizard || b.downed[s] || len(b.x[s] - x1, b.y[s] - y1) >= HURL.hits + b.r[s]) continue;
      const dx = h.x0[g] - x1, dy = h.y0[g] - y1, d = len(dx, dy) || 1;
      strike(w, g, s, HURL.damage * b.dmgMult[g], HURL.knock, dx / d, dy / d);
    }
    w.events.push({ tick: w.clock[0], kind: 'burst', who: g, x: x1, y: y1, amount: HURL.hits, look: EL.earth });
  }
}

/** Would brute i throw now, had he one in reach, with wizard s at d u? */
const ready = (w: World, i: number, s: number, d: number): boolean =>
  s >= 0 && w.hurls!.does[i] === HURLED.no && w.hurls!.rest[i] <= 0 && canAct(w, i) && w.bodies.ai[i] === AI.approach && d >= HURL.from && d <= HURL.to && clearWay(w, w.bodies.x[i], w.bodies.y[i], w.bodies.x[s], w.bodies.y[s]);

/** The goblin brute i throws next, and how far from him it is: the nearest of his, or -1. */
function nextOf(w: World, i: number): [g: number, off: number] {
  const b = w.bodies;
  let best = -1, bd = Infinity;
  for (let g = MAX_SEATS; g < MAX_BODIES; g++) { const d = heelOf(w, g) === i ? len(b.x[g] - b.x[i], b.y[g] - b.y[i]) : Infinity; if (d < bd) { bd = d; best = g; } }
  return [best, bd];
}

/** What enemy i does about a throw instead of what it would do: true when that is all it does this tick. `walk` takes it towards a spot. */
export function hurlWork(w: World, i: number, turn: (face: number) => void, walk: (x: number, y: number) => void): boolean {
  const h = w.hurls!, b = w.bodies;
  if (aloft(w, i)) return true;
  if (b.arch[i] === ARCH.brute) {
    const [s, d] = nearestWizard(w, i);
    if (h.does[i] === HURLED.throws) { if (s >= 0 && h.t[i] < T(HURL.aims)) turn(atan2Turns(b.y[s] - b.y[i], b.x[s] - b.x[i])); return true; }
    if (h.rest[i] > 0) h.rest[i]--;
    if (!ready(w, i, s, d)) return false;
    const [g, off] = nextOf(w, i);
    if (g < 0 || off > HURL.grabs) return false;
    h.does[i] = HURLED.throws; h.with[i] = g; h.t[i] = 0;
    h.does[g] = HURLED.held; h.with[g] = i; h.t[g] = 0;
    return true;
  }
  const lord = heelOf(w, i);
  if (lord < 0) return false;
  if (b.ai[i] !== AI.approach) { b.ai[i] = AI.approach; b.aiT[i] = 0; } // (a blow it had begun at somebody who is gone)
  if (ready(w, lord, ...nearestWizard(w, lord)) && nextOf(w, lord)[0] === i) { walk(b.x[lord], b.y[lord]); return true; }
  // (one to each side of him, the next ones further out, as their slots go)
  let n = 0;
  for (let q = MAX_SEATS; q < i; q++) if (heelOf(w, q) === lord) n++;
  const out = (HURL.beside + (n >> 1) * HURL.apart) * (n & 1 ? 1 : -1), c = cosTurns(b.face[lord]), s = sinTurns(b.face[lord]);
  if (len(b.x[lord] - s * out - b.x[i], b.y[lord] + c * out - b.y[i]) > 0.35) walk(b.x[lord] - s * out, b.y[lord] + c * out);
  else turn(b.face[lord]);
  return true;
}
