/**
 * Stacks of straw in a barn (rated fights with `straw`, challenge.ts): cover that burns, and the harvest the fight is about.
 *
 *   whole    a stack is a wall to everybody and to every spell. Fire on the floor at its foot heats it, and so does a spell with Fire; left alone it cools again.
 *   burning  it lights the floor round it, and that fire creeps over the straw that lies in the lane to the next stack, which catches in its turn.
 *   ash      what has burnt down is open floor, and nothing there burns again.
 *   wet      Water or Cold puts a whole stack out, and for a while it can't catch. What has burnt of it stays burnt.
 *
 * With fewer than `keep` stacks left the harvest is lost, and the fight with it. All of its state is in w.straw; the drawing of it is the client's.
 * why: design/2027-01-02-a-barn-whose-straw-burns
 */
import { WALL } from './compile';
import { CELL, STRUCT, T } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { walledOff } from './indoors';
import { cellAt, surfLife, touchFloor } from './surfaces';
import { workAdd } from './work';
import { EV, SURF, TERRAIN, type World } from './world';

export const STRAW = {
  /** s from catching until it is ash, and s it stays wet. */
  burns: 12, wet: 15,
  /** s of fire at its foot until it catches, and s until it has cooled again. */
  catches: 1.2, cools: 4,
  /** What a cast heats a stack by: so much, and so much for each Fire rune. At 1 it burns. */
  cast: [0.5, 0.5],
  /** × what a held spell does in the same time, to heat or to wet it. */
  held: 1.6,
  /** How far its fire reaches over the floor as it catches, u; how much farther each s; and the most where no straw lies. */
  foot: 0.7, creeps: 0.6, bare: 1.4,
  /** The widest lane with straw all over it, u. */
  lane: 4.6,
  /** s between two rounds of lighting the floor, and the share of a fire floor's life that each gives. */
  every: 0.5, lasts: 0.2,
} as const;
/** The stacks a barn can have. */
export const STACKS = 10;
export const STACK = { none: 0, whole: 1, burning: 2, ash: 3 } as const;
const SIDES = 4;

/** `at`: x0, y0, x1, y1 of each stack, in the room's own u. Per stack: what it `is` (STACK), its first wall `slot` (the others follow downward), `heat` and `damp` (each 0 to 1), and the ticks it has `burnt`, has burnt since it was last `lit`, and is `wet` for. `keep`: how many have to be left. */
export interface Straw { at: Float64Array; is: Uint8Array; slot: Int32Array; heat: Float64Array; damp: Float64Array; burnt: Int32Array; lit: Int32Array; wet: Int32Array; keep: Int32Array }
export const newStraw = (): Straw => ({
  at: new Float64Array(STACKS * 4), is: new Uint8Array(STACKS), slot: new Int32Array(STACKS), heat: new Float64Array(STACKS), damp: new Float64Array(STACKS), burnt: new Int32Array(STACKS), lit: new Int32Array(STACKS), wet: new Int32Array(STACKS), keep: new Int32Array(1),
});

const stackOf = (s: Straw, k: number): [x0: number, y0: number, x1: number, y1: number] => [s.at[k * 4], s.at[k * 4 + 1], s.at[k * 4 + 2], s.at[k * 4 + 3]];

/** Puts up the stacks (from the place's middle at px, py), their sides in the wall slots from `slot` down. Returns the next free one. */
export function beginStraw(w: World, stacks: readonly (readonly [number, number, number, number])[], keep: number, px: number, py: number, slot: number): number {
  const s = w.straw!, wl = w.walls;
  s.keep[0] = keep;
  stacks.forEach(([a, b, c, d], k) => {
    const x0 = px + a, y0 = py + b, x1 = px + c, y1 = py + d;
    s.at.set([x0, y0, x1, y1], k * 4); s.is[k] = STACK.whole; s.slot[k] = slot;
    for (const [ax, ay, bx, by] of [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]]) {
      const q = slot--;
      wl.type[q] = WALL.rock; wl.owner[q] = TERRAIN; wl.born[q] = w.clock[0]; wl.hp[q] = wl.maxHp[q] = 1; wl.charge[q] = 0;
      wl.x1[q] = ax; wl.y1[q] = ay; wl.x2[q] = bx; wl.y2[q] = by; wl.els.fill(0, q * N_EL, (q + 1) * N_EL);
    }
  });
  return slot;
}

/** Is there a spot along the foot of stack k, `off` u out from it and on its own side of every wall, that `is` says yes to? */
function atFoot(w: World, k: number, off: number, is: (x: number, y: number) => boolean): boolean {
  const [x0, y0, x1, y1] = stackOf(w.straw!, k), on = (x: number, y: number, dx: number, dy: number): boolean => is(x + dx * off, y + dy * off) && !walledOff(w, x + dx * 0.05, y + dy * 0.05, x + dx * off, y + dy * off), nx = Math.ceil((x1 - x0) / CELL), ny = Math.ceil((y1 - y0) / CELL);
  for (let q = 0; q <= nx; q++) { const x = x0 + ((x1 - x0) * q) / nx; if (on(x, y0, 0, -1) || on(x, y1, 0, 1)) return true; }
  for (let q = 0; q <= ny; q++) { const y = y0 + ((y1 - y0) * q) / ny; if (on(x0, y, -1, 0) || on(x1, y, 1, 0)) return true; }
  return false;
}

function alight(w: World, k: number): void {
  const s = w.straw!, [x0, y0, x1, y1] = stackOf(s, k);
  s.is[k] = STACK.burning; s.heat[k] = 1; s.damp[k] = s.lit[k] = 0;
  w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: (x0 + x1) / 2, y: (y0 + y1) / 2, amount: 1.4, look: EL.fire });
}

function putOut(w: World, k: number): void {
  const s = w.straw!, [x0, y0, x1, y1] = stackOf(s, k), burning = s.is[k] === STACK.burning;
  s.is[k] = STACK.whole; s.heat[k] = s.damp[k] = 0; s.wet[k] = T(STRAW.wet);
  if (burning) for (let n = 0; n < 4; n++) w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.quench, who: -1, x: n % 2 ? x1 : x0, y: y0 + ((y1 - y0) * (n + 0.5)) / 4 });
}

/** A cast that reaches the floor at the stacks' feet where `inside` says: Fire heats them, Water and Cold wet them, and both together do neither. `share`: of a whole cast, for a spell that is held. */
export function castOnStraw(w: World, counts: Uint8Array, at: number, inside: (px: number, py: number) => boolean, share = 1): void {
  const s = w.straw;
  if (!s || !share) return;
  const has = (e: number): number => counts[at * N_EL + e - 1], fire = has(EL.fire), wets = has(EL.water) + has(EL.cold) + has(EL.ice) > 0;
  if (!fire === !wets || (fire && has(EL.life))) return;
  const much = share < 1 ? share * STRAW.held : 1;
  for (let k = 0; k < STACKS; k++) {
    if (s.is[k] !== STACK.whole && s.is[k] !== STACK.burning) continue;
    if (!atFoot(w, k, STRUCT.wallThickness + 0.1, inside)) continue;
    if (wets) { s.damp[k] += much; if (s.damp[k] >= 1) putOut(w, k); continue; }
    if (s.is[k] === STACK.burning || s.wet[k]) continue;
    s.heat[k] += much * (STRAW.cast[0] + STRAW.cast[1] * fire);
    if (s.heat[k] >= 1) alight(w, k);
  }
}

/** Does the lane between stack k and another hold this spot, with straw all over it? */
function onStraw(s: Straw, k: number, x: number, y: number): boolean {
  const [x0, , x1] = stackOf(s, k);
  for (let q = 0; q < STACKS; q++) {
    if (q === k || !s.is[q] || y < Math.max(s.at[k * 4 + 1], s.at[q * 4 + 1]) || y > Math.min(s.at[k * 4 + 3], s.at[q * 4 + 3])) continue;
    const [a, b] = s.at[q * 4] > x1 ? [x1, s.at[q * 4]] : [s.at[q * 4 + 2], x0];
    if (b - a <= STRAW.lane && x >= a && x <= b) return true;
  }
  return false;
}

/** Lights the floor round burning stack k as far as its fire has got: each spot from the one before it, so that a wet strip stops it. */
function spread(w: World, k: number): void {
  const s = w.straw!, [x0, y0, x1, y1] = stackOf(s, k), far = STRAW.foot + (STRAW.creeps * s.lit[k]) / T(1), most = Math.min(far, STRAW.lane);
  const lit: [number, number, number][] = [];
  for (let y = y0 - STRAW.bare; y <= y1 + STRAW.bare; y += CELL) for (let x = x0 - most; x <= x1 + most; x += CELL) {
    const nx = Math.max(x0, Math.min(x1, x)), ny = Math.max(y0, Math.min(y1, y)), d = len(x - nx, y - ny);
    if (d > 0 && d <= far && (d <= STRAW.bare || onStraw(s, k, x, y))) lit.push([d, x, y]);
  }
  lit.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  workAdd('straw.spread', lit.length);
  const lasts = Math.round(surfLife(SURF.fire) * STRAW.lasts);
  for (const [d, x, y] of lit) {
    const c = cellAt(w, x, y), is = c < 0 ? SURF.water : w.surf.kind[c];
    if (is !== SURF.none && is !== SURF.fire) continue;
    const nx = Math.max(x0, Math.min(x1, x)), ny = Math.max(y0, Math.min(y1, y)), back = d > STRAW.foot ? CELL / d : 0;
    if (back) { const from = cellAt(w, x + (nx - x) * back, y + (ny - y) * back); if (from < 0 || w.surf.kind[from] !== SURF.fire) continue; }
    if (walledOff(w, nx + ((x - nx) / d) * 0.05, ny + ((y - ny) / d) * 0.05, x, y)) continue;
    if (is === SURF.fire && w.surf.life[c] >= lasts) continue; // (a fire that burns longer stays as it is)
    touchFloor(w, c, EL.fire, STRAW.lasts);
  }
}

function burnDown(w: World, k: number): void {
  const s = w.straw!, [x0, y0, x1, y1] = stackOf(s, k);
  s.is[k] = STACK.ash; s.heat[k] = 0;
  for (let q = 0; q < SIDES; q++) w.walls.type[s.slot[k] - q] = WALL.none;
  for (let n = 0; n < 3; n++) w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: (x0 + x1) / 2, y: y0 + ((y1 - y0) * (n + 0.5)) / 3, amount: 0.8, look: EL.earth });
}

/** How many stacks are left, burning ones too. */
export const stacksLeft = (w: World): number => { let n = 0; for (let k = 0; k < STACKS; k++) if (w.straw!.is[k] === STACK.whole || w.straw!.is[k] === STACK.burning) n++; return n; };

/** Once a tick. True: too little of the harvest is left. */
export function tickStraw(w: World): boolean {
  const s = w.straw!, looks = T(0.1);
  for (let k = 0; k < STACKS; k++) {
    if (s.wet[k]) s.wet[k]--;
    s.damp[k] = Math.max(0, s.damp[k] - 1 / T(STRAW.cools));
    if (s.is[k] === STACK.burning) {
      s.burnt[k]++;
      if (s.lit[k]++ % T(STRAW.every) === 0) spread(w, k);
      if (s.burnt[k] >= T(STRAW.burns)) burnDown(w, k);
    } else if (s.is[k] === STACK.whole && w.clock[0] % looks === 0) {
      const kind = (is: number) => (x: number, y: number): boolean => { const c = cellAt(w, x, y); return c >= 0 && w.surf.kind[c] === is; };
      const hot = w.live.n > 0 && !s.wet[k] && atFoot(w, k, 0.3, kind(SURF.fire));
      s.heat[k] = Math.max(0, s.heat[k] + (hot ? looks / T(STRAW.catches) : -looks / T(STRAW.cools)));
      if (s.heat[k] >= 1) alight(w, k);
    }
  }
  return stacksLeft(w) < s.keep[0];
}

/** For whoever shows it: the stacks left, those of them that burn, how many there were, and how many have to be left. */
export function strawNow(w: World): { left: number; burning: number; all: number; keep: number } | null {
  const s = w.straw;
  if (!s) return null;
  return { left: stacksLeft(w), burning: s.is.filter((q) => q === STACK.burning).length, all: s.is.filter((q) => q !== STACK.none).length, keep: s.keep[0] };
}
