/**
 * The ring's shape, shared by every element's ring (the Area cast on yourself): the shape half of a ring, apart from
 * its look (docs/threads/spell-effects-3d.md, "Split the shape from the look"). Taken out of the Frost ring (cold.ts),
 * the first ring built; each element's ring supplies only its parts and its timing.
 *
 * - **Where and how big**: the sim's burst event (its radius, effects.ts ringReach; the sim hits the
 *   whole disc at once), and the runes read back from the radius.
 * - **The front**: it starts at `RING.r0` and eases out to the radius (`frontR`); a bigger ring takes longer in
 *   proportion (`stretchOf`), so a front always travels at about the same speed.
 * - **Following the caster**: the front follows a caster who walks, most of the way (`RING.follow`), so the
 *   caster's spot is kept per sim tick (`RingTracker`), cut back on a rewind, and
 *   handed to the shaders as `uPath` (`PATH_GLSL`'s `centerAt`, `frontR`).
 *
 * Stateless in the kit's sense: every frame is a function of the clock, the event and the kept path, so rollback and
 * the lab's frozen moments draw the same thing.
 */
import * as THREE from 'three';
import { EL, MAX_SEATS, SHAPES, possessed, specOf, type SpellSpec, type World, inSeat } from '@wizard-sim/sim';
import { optNum } from '../../dev-options';
import { burstSpec } from './from-sim';
import { devicePayload } from './device-events';
import { TickList } from './tick-list';

export const RING = {
  /** Where the front starts (u from the centre). */
  r0: 0.35,
  /** How much of the caster's walk the front follows. */
  follow: 0.8,
  /** The ease of the front out to the radius: 1 - (1 - q)^ease. */
  ease: 1.3,
};
/** Where along a Stone burst's line its extra bursts out: small whole rings of the element's own burst, each `wait`
 * ticks after the cast, as Earth's spines reach it (they run the line in LINE_T s: earth-ground.ts Q.line). */
export interface StonePop { x: number; y: number; r: number; wait: number; line: Line }
/** A line of small rings that is one cast: where it starts, which way it runs (rad), how far (u) and for how long (s), and half its width (u). */
export interface Line { x: number; y: number; face: number; len: number; time: number; half: number }
const LINE_T = 0.4, POP_STEP = 1.3, POP_R = 0.75;
/** The most rings one line is made of: each is a slot of its element's pool (8), and a longer line spaces them wider. */
const POPS = 8;
/** `half`: half the line's width (u). */
export function stonePops(e: { x: number; y: number; x2?: number; y2?: number }, half = 0): StonePop[] {
  const dx = (e.x2 ?? e.x) - e.x, dy = (e.y2 ?? e.y) - e.y, len = Math.hypot(dx, dy), out: StonePop[] = [];
  if (len < 0.5) return out;
  const line: Line = { x: e.x, y: e.y, face: Math.atan2(dy, dx), len, time: LINE_T, half };
  // (the last one's edge, not its middle, is where the line ends)
  const r = Math.max(POP_R, half * 0.75), end = Math.max(0.9, len - r * 0.8), step = Math.max(POP_STEP, (end - 0.9) / (POPS - 1));
  for (let s = 0.9; s <= end + 1e-3; s += step) out.push({ line, x: e.x + (dx / len) * s, y: e.y + (dy / len) * s, r, wait: Math.round(60 * LINE_T * s / len) });
  return out;
}

/** How much slower than the tuned timing a ring of radius r plays. */
export const stretchOf = (r: number): number => Math.min(3, Math.max(0.7, r / SHAPES.novaRadius));
/** The runes behind a ring of radius r (the sim's radius ladder, read back). */
export const runesOf = (r: number): number => Math.max(1, Math.min(5, Math.round((r / SHAPES.novaRadius) ** 2)));
/** The front's radius at q reach times (0 at the cast, 1 at the full radius r). */
export const frontR = (r: number, q: number): number => RING.r0 + (r - RING.r0) * (1 - Math.pow(1 - Math.min(1, Math.max(0, q)), RING.ease));

/** Ticks of the caster's path kept a ring, and the spacing of its samples on the GPU. */
export const PATH_TICKS = 120, PATH_N = 32, PATH_STEP = 4;

/** The caster's path and the front's radius, for particles: `centerAt(age)`, `frontR(age)`. */
export const PATH_GLSL = /* glsl */ `
uniform vec2 uPath[${PATH_N}];
uniform float uAge, uR, uTr, uR0, uH, uGy;
vec2 centerAt(float a) {
  float f = clamp(a * 60.0 / ${PATH_STEP}.0, 0.0, ${PATH_N - 1}.0); int i = int(floor(f)), j = min(i + 1, ${PATH_N - 1});
  return mix(uPath[i], uPath[j], fract(f));
}
float frontR(float a) { float q = clamp(a / uTr, 0.0, 1.0); return mix(uR0, uR, 1.0 - pow(1.0 - q, ${RING.ease.toFixed(2)})); }
`;

/** The most runes of any of `els` in what seat `who` cast, 1..5 (RingRec.hot). */
export const heatOf = (w: World, who: number, ...els: number[]): number => Math.min(5, Math.max(1, ...els.map((e) => specOf(w, who)?.counts[e - 1] ?? 0)));

/** A fresh `uPath` uniform's value. */
export const pathUniform = (): THREE.Vector2[] => Array.from({ length: PATH_N }, () => new THREE.Vector2());

/** A ring as the sim cast it, and the caster's path since (sim x, y per tick). */
/**
 * `tick` is when the ring is drawn going off; `cast`, if set, the sim tick it was cast on (the lab's held Arcane charge
 * draws it later: see heldTicks).
 */
// `n`: its runes, where the radius doesn't tell them (a fixture's ring grows its own way); `line`: it's one of a line of them;
// `hot`: the runes of its element (1..5), for the fluid alone
export interface RingRec { tick: number; who: number; x: number; y: number; r: number; seed: number; path: number[]; cast?: number; n?: number; parting?: SpellSpec; device?: boolean; line?: Line; hot?: number }

/** The lab's preview of rule set D's held Arcane cast (`?archold=<s>`): seconds held after the sim's cast, else 0. */
export const arcHoldS = (): number => Math.max(0, Math.min(2, optNum('archold', 0)));
/**
 * Ticks an element's ring or burst waits when Arcane carries it (counts, or an imbue's element mask): its blast goes off
 * when the drawn charge is released, not when the sim cast it. 0 in the game (no hold before rule set D).
 */
export function heldTicks(arg: { counts: ArrayLike<number>; look?: number; form?: number } | number | undefined): number {
  if (arg === undefined) return 0;
  const carried = typeof arg === 'number'
    ? (arg & (1 << EL.arcane)) !== 0 && (arg & ~(1 << EL.arcane)) !== 0
    : (arg.counts[EL.arcane - 1] ?? 0) > 0 && (arg.look || arg.form) !== EL.arcane;
  return carried ? Math.round(arcHoldS() * 60) : 0;
}

/** The front's centre at `age` s: the cast point dragged most of the way toward where the caster was then. */
export function centerAt(r: RingRec, age: number): [number, number] {
  const p = r.path, n = p.length / 2;
  if (!n) return [r.x, r.y];
  const f = Math.min(n - 1, Math.max(0, age * 60)), i = Math.floor(f), j = Math.min(n - 1, i + 1), k = f - i;
  const bx = p[i * 2] + (p[j * 2] - p[i * 2]) * k, by = p[i * 2 + 1] + (p[j * 2 + 1] - p[i * 2 + 1]) * k;
  return [r.x + (bx - r.x) * RING.follow, r.y + (by - r.y) * RING.follow];
}

/** Fill a `uPath` uniform from ring `r`, sampled every PATH_STEP ticks from the cast. */
export function fillPath(out: THREE.Vector2[], r: RingRec): void {
  out.forEach((v, i) => v.set(...centerAt(r, (i * PATH_STEP) / 60)));
}

/**
 * Keeps the rings one element draws: new ones from the sim's burst events whose spell `match`es, each caster's spot
 * per tick, cut back on a rewind, and forgotten `lifeOf(r)` seconds after the cast.
 */
export class RingTracker {
  private readonly list: TickList<RingRec>;

  constructor(
    private readonly match: (s: SpellSpec | null | undefined) => boolean,
    private readonly lifeOf: (r: number) => number,
  ) { this.list = new TickList<RingRec>((r) => r, (r) => lifeOf(r.r) + 0.1); }

  /** The rings kept, oldest first. */
  get recs(): RingRec[] { return this.list.items; }

  /** After each sim step (shown or replayed): new rings, and every live ring's caster's spot this tick. */
  afterStep(w: World): void {
    const tick = w.clock[0];
    for (const e of w.events) {
      const impact = devicePayload(e);
      if (impact?.shape === 'nova' && this.match(impact)) {
        // An orbital hits one target. Keep its compact ring there even if the owner walks.
        const x = e.x2 ?? e.x, y = e.y2 ?? e.y;
        if (!this.recs.some(r => r.tick === tick && r.who === e.who && r.x === x && r.y === y))
          this.recs.push({ tick, who: e.who, x, y, r: 1.25, seed: tick * 31 + e.who, path: [], parting: impact, device: true });
      }
      if (e.kind !== 'burst' || e.who < 0 || e.who >= MAX_SEATS || !inSeat(w, e.who)) continue;
      const cast = specOf(w, e.who), sp = burstSpec(w, e, cast);
      if (!this.match(sp)) continue;
      if (this.recs.some((r) => (r.cast ?? r.tick) === tick && r.who === e.who)) continue;
      const t0 = tick + (sp ? heldTicks(sp) : 0);
      this.recs.push({ tick: t0, cast: tick, who: e.who, x: e.x, y: e.y, r: e.amount ?? SHAPES.novaRadius, seed: (tick * 31 + e.who * 7) % 9973, path: [], n: sp && possessed(w, e.who) ? Math.min(5, sp.formN) : undefined, parting: sp === cast ? undefined : sp });
    }
    for (const r of this.recs) {
      if (r.parting) continue;   // an empty path keeps the front at the sim's burst centre
      const k = tick - r.tick;
      if (k < 0 || k >= PATH_TICKS) continue;
      const b = w.bodies, on = b.hp[r.who] > 0, last = r.path.length >= 2 ? [r.path[r.path.length - 2], r.path[r.path.length - 1]] : [r.x, r.y];
      // the path holds tick k at index k (a gap after a skipped step repeats the last spot)
      while (r.path.length / 2 < k) r.path.push(last[0], last[1]);
      r.path.length = k * 2;
      r.path.push(on ? b.x[r.who] : last[0], on ? b.y[r.who] : last[1]);
    }
    this.list.prune(tick);
  }

  /** A rewind put the world back to `tick`: rings cast after it go, and every path is cut back to it. */
  rewind(tick: number): void {
    this.list.rewind(tick);
    for (const r of this.recs) r.path.length = Math.max(0, Math.min(r.path.length, (tick - r.tick + 1) * 2));
  }

  /** The rings drawn at time t (s, the sim clock). */
  live(t: number): RingRec[] {
    return this.recs.filter((r) => { const a = t - r.tick / 60; return a >= 0 && a <= this.lifeOf(r.r); });
  }

  reset(): void { this.list.reset(); }
}

/**
 * The one-off rings a ring family keeps beside its RingTracker (bursts, geysers, Stone pops, self casts): they stand
 * where they went off rather than following anyone, and are forgotten `lifeOf(b)` seconds after their tick. A record
 * with a `cast` tick (one that waits, as a pop does) is dropped by a rewind to before that cast.
 */
export class BurstList<B extends { rec: RingRec }> extends TickList<B> {
  constructor(private readonly lifeOf: (b: B) => number) { super((b) => b.rec, (b) => lifeOf(b) + 0.1); }

  /** The ones drawn at time t (s, the sim clock), added to `out`. */
  live(t: number, out: B[] = []): B[] {
    for (const b of this.items) { const a = t - b.rec.tick / 60; if (a >= 0 && a <= this.lifeOf(b)) out.push(b); }
    return out;
  }
}

/** A ring family's drawing slots: made as they're first needed (in index order, each added to `parent`), then reused. */
export class SlotPool<S extends { readonly group: THREE.Object3D; hide(): void; dispose(): void }> {
  readonly all: S[] = [];

  /** `make(i)` builds slot i; at most `cap` are ever made. */
  constructor(private readonly parent: THREE.Object3D, private readonly make: (i: number) => S, private readonly cap = Infinity) {}

  /** Slot i, made (with every slot before it) if it isn't yet. */
  at(i: number): S {
    while (this.all.length <= i) { const s = this.make(this.all.length); this.all.push(s); this.parent.add(s.group); }
    return this.all[i];
  }

  /** Make slots up to n (at most `cap`) first, then `draw` slot i for each i below n and hide the rest. */
  each(n: number, draw: (s: S, i: number) => void): void {
    if (n > 0) this.at(Math.min(n, this.cap) - 1);
    this.all.forEach((s, i) => { if (i < n) draw(s, i); else s.hide(); });
  }

  /** Hide every slot from index n on. */
  hideFrom(n: number): void { for (let i = n; i < this.all.length; i++) this.all[i].hide(); }

  dispose(): void { for (const s of this.all) s.dispose(); }
}
