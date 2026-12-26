import { devicePayload } from './device-events';
import { socketHeight, turretZap } from './turret';
/**
 * Lightning's casts in 3D, a first pass kept shallow on purpose, built to Codex's sheets (docs/reference/spell-concepts/
 * lightning/; the picks below are their panels). Every bolt is the sim's own zap event (a hop from one point to another), drawn as a jagged line:
 *
 * - **The arc** (Force, held; pick 3, tuned by runes so the power shows): one rune is a thin chain of bolts hopping body to
 *   body (pick 1); each more rune thickens it and adds branches, and from three runes tendrils reach down to the floor
 *   (pick 3's heavy current). It fires a new, still bolt `rate` times a second, each fading as an afterimage.
 * - **Discharge** (Area; picks 1 and 5): a starburst of bolts to everything in reach plus short ones crackling on the
 *   floor, a white flash at the caster, and a scorch star left on the paving.
 * - **The Shock burst** (the fork): a piece of Discharge's animation, so
 *   its bolts are Discharge's (fired once, still, fading), with a small flash at the staff.
 * - **The strike** (Place; pick 1, instant, no warning): a thick bolt from the sky with
 *   branches, a flash where it lands and a scorch star.
 * - **Shock** (Self; pick 4): bolts crackling over the caster.
 * - **Stunned** (pick 1): small arcs crawling over the body and down to the floor.
 * - **Parts** (picks 4 to 6): a star of short sparks at every bolt's end, a light, the scorch fading over a few seconds.
 *
 * Motion and look are tunable in the VFX Studio (knobs `3d.lightning.bolts.*` and `3d.lightning.scorch.*`, below).
 *
 * Palette: a white core in a pale violet-blue glow (Lightning's #c7a8ff, kept apart from Arcane's magenta). Bolts are
 * blended by max, not added, so where segments overlap at their joints the glow doesn't double into beads. Every shape
 * never moves once fired (a pure function of its seed and ends); only its brightness fades. Records are kept per tick and cut back on a rewind.
 */
import * as THREE from 'three';
import { auraReach, aurasOn, auraRunes, EL, EV, MAX_SEATS, specOf, STRUCT, type World } from '@wizard-sim/sim';
import { GroundDecal, type HeightAt } from './decal';
import { GeyserWatch } from './geyser';
import { caltropPops } from './caltrops-extra';
import { iceZapWait } from './ice-spikes';
import { beamsArriving } from './arcane';
import type { SpellLights } from './lights';
import type { CarriedLook } from './carried';
import { FX_U } from './stage';
import { knobUniforms } from './knobs3d';
import { auraStrength } from './sigil-body';
import { DEPTH, HASH, NOISE } from './glsl';
import { bodyHeight } from '../hud-marks';
import { blinkArea, selfDraws } from './from-sim';
import { TickList } from './tick-list';
import { hash, type V3 } from './math';

/** Times (s): a held arc's hop (the sim zaps every SHAPES.arcInterval, 0.2 s), Shock on yourself, the scorch. */
const L = { hop: 0.2, shock: 0.75, scorch: 3.2 };
const STAFF_H = 1.35, HIT_H = 1.0, SKY = 14;
const MAX_SEGS = 4000;

/**
 * `crawl`: a Lightning blast going off (x, y its middle, x2 its radius; geyser.ts). `zing`: a charged caltrop going off
 * (caltrops-extra.ts): on its own, or at a stabbed body (`who`).
 */
type Kind = 'aura' | 'chan' | 'snap' | 'strike' | 'discharge' | 'shock' | 'crawl' | 'zing';
/** The whip Heavy's chain: each hop past the first lash goes off this long (s) after the one before it. */
const WHIP_HOP = 0.06;
interface Rec { turret?: boolean; tick: number; kind: Kind; x: number; y: number; x2: number; y2: number; who: number; fromStaff: boolean; n: number; seed: number; link?: number; look: number; carry: number;
  /** Seconds after its tick that it goes off (a hop off a body an Ice ring struck waits for the spikes: ice-spikes.ts iceZapWait; a beam's chain jump off its target waits for the beam's line: arcane.ts beamsArriving). */
  wait?: number }

/**
 * One bolt of a held arc that carries another element (the Flame arc, the Frost arc): Lightning gives the path, the beat
 * and the chain, the carried element's look draws it (the second element dominates). Same seed, same shape.
 */
export interface ArcHop {
  /** The bolt's ends: from the staff (or the body before it in the chain) to the body hit, at its middle. */
  a: V3; b: V3;
  /** Lightning's runes (at least 1) and the carried element's. */
  n: number; carry: number;
  seed: number;
  /** Brightness: 1 while it strikes (the hold), then the afterimage falling to 0 (fadeOf). */
  k: number;
  /** Seconds since it fired. */
  age: number;
  fromStaff: boolean;
  /** How far down the chain: 0 from the staff, 1 the first body-to-body hop. */
  link: number;
  /**
   * Every line of the bolt Lightning would draw on this hop (its main channel, splits, parallel streaks and forks from the
   * staff; one plain link down the chain), computed when asked. strands()[0] is the main channel.
   */
  strands: () => Strand[];
}
/** A carried element's look for the held arc, registered with LightningFx.carry(). */
export interface ArcLook extends CarriedLook {
  begin(t: number, lights: SpellLights | null): void;
  /** Each bolt still showing (k > 0); a held hop shows only its newest. */
  bolt(h: ArcHop): void;
  /** Each bolt fired within `linger`, for what it leaves (h.k is 0 once the bolt itself has gone). */
  trail(h: ArcHop): void;
  end(): void;
}

/**
 * A jagged line from a to b: midpoint displacement, each level pushing the middle of every piece sideways by up to
 * `rough` of its length, seeded so the same seed gives the same bolt. The push is always across the whole bolt's line
 * (a to b), never across the piece's own: every point keeps its place along the bolt, so it can wander but never turn
 * back and curl into itself.
 */
export function jag(a: V3, b: V3, seed: number, rough: number, step = 0.22): V3[] {
  let pts: V3[] = [a, b];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const levels = Math.max(1, Math.min(7, Math.ceil(Math.log2(Math.max(len, 1e-3) / step))));
  // the two directions across the whole bolt
  const d: V3 = len > 1e-4 ? [(b[0] - a[0]) / len, (b[1] - a[1]) / len, (b[2] - a[2]) / len] : [1, 0, 0];
  let u: V3 = Math.abs(d[1]) < 0.9 ? [d[2], 0, -d[0]] : [1, 0, 0];
  const ul = Math.hypot(...u) || 1; u = [u[0] / ul, u[1] / ul, u[2] / ul];
  const v: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  for (let lv = 0; lv < levels; lv++) {
    const out: V3[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2];
      const sl = Math.abs(dx * d[0] + dy * d[1] + dz * d[2]) || 1e-4;   // the piece's length along the bolt
      // big bends first, finer kinks after (the first levels kick hardest, so a bolt wanders instead of zig-zagging down a line)
      const rl = rough * 1.5 * Math.pow(0.7, lv) * (lv < 2 ? K.k.uKBend.v : 1);
      const h = seed * 7.31 + lv * 131.7 + i * 17.3, r1 = (hash(h) - 0.5) * 2 * rl * sl, r2 = (hash(h + 3.7) - 0.5) * 2 * rl * sl, t = 0.3 + 0.4 * hash(h + 9.1);
      out.push([p[0] + dx * t + u[0] * r1 + v[0] * r2, p[1] + dy * t + u[1] * r1 + v[1] * r2, p[2] + dz * t + u[2] * r1 + v[2] * r2], q);
    }
    pts = out;
  }
  return pts;
}

/**
 * The Studio's knobs. Every bolt is fired whole and then never moves: it fades as an afterimage (a bolt that moves
 * reads as a rope wiggling). A held cast (the arc, Stunned, Shock) fires fresh bolts `rate` times a second, each with its own shape.
 */
export const BOLT_K = knobUniforms('3d.lightning.bolts', {
  uKRate: [4, { min: 1, max: 40, step: 0.5, help: 'held arc: new bolts a second (was 10; the user: "bolts disappear too fast and happen too fast")' }],
  uKFade: [1, { min: 0.02, max: 2, step: 0.01, help: 'held arc: seconds a bolt takes to fade' }],
  uKSnapFade: [0.3, { min: 0.02, max: 1.5, step: 0.01, help: 'Discharge, the fork, the strike: seconds their bolts take to fade' }],
  uKHold: [0.14, { min: 0, max: 0.4, step: 0.005, help: 'seconds a bolt stays at full brightness when it fires (the strike)' }],
  uKTail: [0.55, { min: 0, max: 1, help: 'the afterimage\'s brightness right after the strike' }],
  uKDecay: [0.35, { min: 0.02, max: 1.5, step: 0.01, help: 'seconds the afterimage takes to fall to about a third' }],
  uKKinks: [1.5, { min: 0.5, max: 4, step: 0.1, help: 'kinks per unit along a bolt (a hop gets 4 to 14)' }],
  uKJag: [1.4, { min: 0.2, max: 2, help: 'how jagged: the sideways kick at each split' }],
  uKWidth: [1, { min: 0.3, max: 3, help: 'core width' }],
  uKImpact: [1, { min: 0, max: 2.5, help: 'the strike: how hard a bolt hits the moment it fires (a flash on the body, a burst of sparks, a pulse of light, a brighter, wider bolt)' }],
  uKCore: [1, { min: 0, max: 2, help: 'white core brightness' }],
  uKGlow: [1.25, { min: 0, max: 2, help: 'violet glow brightness' }],
  uKSpread: [1.2, { min: 0.5, max: 3, help: 'how far the glow reaches past the core' }],
  uKBranches: [1, { min: 0, max: 3, help: 'branches off the arc (by runes)' }],
  uKTendrils: [0, { min: 0, max: 3, help: 'tendrils to the floor (arc at 3+ runes)' }],
  uKBend: [1, { min: 0, max: 2.5, help: 'how far a bolt wanders off the straight line (its big bends)' }],
  uKSplit: [1, { min: 0, max: 2, help: 'held arc: chance a bolt splits into two strands that rejoin (likelier, sometimes twice, with runes)' }],
  uKTwin: [1, { min: 0, max: 2.5, help: 'held arc: chance of a second streak running beside the bolt (more of them with runes)' }],
  uKHaze: [1, { min: 0, max: 2.5, help: 'ionised air: brightness of the violet haze left along a bolt\'s path and round what it hit' }],
  uKHazeWidth: [1, { min: 0.3, max: 3, help: 'ionised air: how wide the haze is' }],
  uKHazeTex: [3, { min: 0, max: 3, step: 1, help: 'ionised air texture: 0 smooth, 1 billowing cloud, 2 streaks along the path, 3 glowing veins' }],
  uKHazeGrain: [1, { min: 0, max: 1, help: 'ionised air: how much of the texture shows (0: smooth)' }],
  uKHazeScale: [1, { min: 0.3, max: 3, help: 'ionised air: the texture\'s size (higher: finer)' }],
  uKHazeLife: [1.6, { min: 0.05, max: 4, step: 0.05, help: 'ionised air: seconds the haze and filaments last' }],
  uKFilaments: [1, { min: 0, max: 2, help: 'ionised air: how often hair-thin filaments hang in the air round a hit' }],
  uKJitter: [0.8, { min: 0, max: 1, help: 'held casts: how unevenly bolts fire (0: a steady beat); Discharge and the fork: how staggered their bolts are' }],
  uKGaps: [0.05, { min: 0, max: 0.8, help: 'held casts: share of beats that fire nothing' }],
  uKVary: [0.35, { min: 0, max: 0.9, help: 'how much one bolt is dimmer than another' }],
  uKSpot: [1, { min: 0, max: 3, help: 'how far each bolt\'s ends stray on the staff and on the body' }],
  uKChain: [0.8, { min: 0, max: 1, help: 'chain hops (body to body): brightness against the bolt from the staff (each a single plain link)' }],
  uKStun: [6, { min: 1, max: 30, step: 0.5, help: 'Stunned and Shock: new arcs a second (was 8)' }],
  uKStunFade: [0.4, { min: 0.02, max: 1.5, step: 0.01, help: 'Stunned and Shock: seconds an arc takes to fade (was 0.2: they now strike and fade as the arc\'s bolts do)' }],
  uKStunAir: [1, { min: 0, max: 2.5, help: 'Stunned: the pocket of charged air round a stunned body' }],
});
const K = BOLT_K;
const KS = knobUniforms('3d.lightning.scorch', {
  uKLife: [1, { min: 0.2, max: 3, help: 'how long the scorch star stays (×3.2 s)' }],
  uKDark: [1, { min: 0, max: 2, help: 'how dark the scorch is' }],
  uKHot: [1, { min: 0, max: 3, help: 'its glow at first' }],
});
/** The Lightning blast going off: strands of lightning crawling out over the floor in jerks. */
const KC = knobUniforms('3d.lightning.crawl', {
  uKRate: [16, { min: 4, max: 40, step: 0.5, help: 'steps a second: how often each strand\'s tip jumps on (and its kinks change)' }],
  uKCount: [1, { min: 0.3, max: 3, help: 'how many strands (4 + 2 a rune at 1)' }],
  uKStride: [1.3, { min: 0.3, max: 3, help: 'how far a tip jumps each step (×0.11 of the radius)' }],
  uKTurn: [1, { min: 0, max: 2.5, help: 'how hard a strand turns at each step' }],
  uKStall: [0.18, { min: 0, max: 0.7, help: 'share of steps a tip holds still' }],
  uKTail: [7, { min: 1, max: 12, step: 1, help: 'steps of trail behind each tip' }],
  uKLife: [1.2, { min: 0.3, max: 3, step: 0.05, help: 'seconds until the last strands are gone' }],
  uKBright: [2, { min: 0.2, max: 3, help: 'brightness' }],
  uKWidth: [2, { min: 0.3, max: 3, help: 'strand width' }],
  uKHaze: [0.5, { min: 0, max: 2.5, help: 'the violet glow of charged air under each strand\'s newest steps' }],
});

/**
 * A bolt's brightness `a` seconds after it fired, gone at `fade`: full for `hold` (the strike), then dropping at once to a
 * faint afterimage (`tail`) that dies away, so only the newest bolt reads and the older ones are ghosts (with MAX
 * blending the hierarchy has to be in each bolt's own brightness).
 */
export function fadeOf(a: number, fade: number, hold = K.k.uKHold.v): number {
  if (a < 0 || a >= fade) return 0;
  if (a < hold) return 1;
  return K.k.uKTail.v * Math.exp(-(a - hold) / K.k.uKDecay.v) * (1 - a / fade);
}

/**
 * A bolt's main channel from a to b: `segs` straight pieces, each joint pushed sideways by an independent amount (most in
 * the middle, none at the ends), so it moves forward the whole way with sharp kinks and never bends into a noodle or a
 * loop. `amp` is the largest push as a share of the length.
 */
export function channel(a: V3, b: V3, seed: number, segs: number, amp: number): V3[] {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const d: V3 = L > 1e-4 ? [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L] : [1, 0, 0];
  let u: V3 = Math.abs(d[1]) < 0.9 ? [d[2], 0, -d[0]] : [1, 0, 0];
  const ul = Math.hypot(...u) || 1; u = [u[0] / ul, u[1] / ul, u[2] / ul];
  const v: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const pts: V3[] = [a];
  for (let i = 1; i < segs; i++) {
    const h = seed * 5.17 + i * 13.1, s = (i + (hash(h + 2) - 0.5) * 0.5) / segs, env = Math.sin(Math.PI * s);
    const o1 = (hash(h) - 0.5) * 2 * amp * L * env, o2 = (hash(h + 1) - 0.5) * amp * L * env;
    pts.push([a[0] + (b[0] - a[0]) * s + u[0] * o1 + v[0] * o2, a[1] + (b[1] - a[1]) * s + u[1] * o1 + v[1] * o2, a[2] + (b[2] - a[2]) * s + u[2] * o1 + v[2] * o2]);
  }
  pts.push(b);
  return pts;
}
/** The number of pieces for a channel `len` u long. */
export const segsFor = (len: number, min = 4, max = 14): number => Math.max(min, Math.min(max, Math.round(len * K.k.uKKinks.v)));
/** jag() with the knob's jaggedness. */
export const jt = (a: V3, b: V3, seed: number, rough: number, step = 0.22): V3[] => jag(a, b, seed, rough * K.k.uKJag.v, step);

/**
 * The bolts a held cast fires: one every 1/rate s on the world clock, each alive `fade` s; calls `draw(born, seed, k)`
 * for every one still showing at t that was fired between `from` and `to` (s).
 */
export function volley(t: number, from: number, to: number, rate: number, fade: number, draw: (born: number, seed: number, k: number) => void, latestOnly = false): void {
  // the beat jittered, some beats skipped, each bolt its own brightness
  const bornOf = (n: number): number => (n + K.k.uKJitter.v * (hash(n * 1.31) - 0.5)) / rate;
  const fires = (n: number): boolean => hash(n * 2.17 + 0.5) >= K.k.uKGaps.v;
  if (latestOnly) {
    // one bolt per connection at a time: the newest fired so far replaces the one before (overlapping
    // afterimages of different shapes read as a moving rope); after the cast ends the last one fades its full length
    for (let n = Math.floor(t * rate) + 1; n >= Math.floor((t - fade) * rate) - 1; n--) {
      const born = bornOf(n);
      if (born > t || !fires(n)) continue;
      if (born >= to) continue;   // fired after this record's window: a later record's, or none (after release); look further back
      if (born >= from) { const k = fadeOf(t - born, fade) * (1 - K.k.uKVary.v * hash(n * 3.7)); if (k > 0) draw(born, n, k); }
      return;
    }
    return;
  }
  for (let n = Math.floor((t - fade) * rate) - 1; n <= Math.floor(t * rate) + 1; n++) {
    const born = bornOf(n);
    if (born < from || born >= to || born > t || !fires(n)) continue;
    const k = fadeOf(t - born, fade) * (1 - K.k.uKVary.v * hash(n * 3.7));
    if (k > 0) draw(born, n, k);
  }
}
/** Where a bolt from `from` meets a body centred at `at`: on its surface, toward the bolt, so the model doesn't hide the spark. */
export function surface(at: V3, from: V3, r = 0.35): V3 {
  const dx = from[0] - at[0], dz = from[2] - at[2], l = Math.hypot(dx, dz) || 1;
  return [at[0] + (dx / l) * r, at[1], at[2] + (dz / l) * r];
}
/** When a held cast's first bolt at or after `from` fires (the beat, jitter and gaps as volley() has them). */
function firstBorn(from: number, rate: number): number {
  for (let n = Math.floor(from * rate) - 1; n < Math.floor(from * rate) + 40; n++) {
    const born = (n + K.k.uKJitter.v * (hash(n * 1.31) - 0.5)) / rate;
    if (born >= from && hash(n * 2.17 + 0.5) >= K.k.uKGaps.v) return born;
  }
  return Infinity;
}
/**
 * One line of a bolt: its points, its half-width and its brightness at full strength (×k as it fades, ×k² if `squared`).
 * `taper`: narrowing piece by piece to its tip (a fork). The main channel also widens and brightens on the strike.
 */
export interface Strand { kind: 'main' | 'split' | 'twin' | 'fork' | 'tendril'; pts: V3[]; half: number; i: number; squared?: boolean; taper?: boolean }

/**
 * Every line of one bolt from a to b, as LightningFx.bolt() draws it (see there): the main channel, then for a held arc
 * its splits, parallel streaks, forks and tendrils. A pure function of its seed and ends, so the carried looks draw the
 * very bolt Lightning would.
 */
export function boltStrands(a: V3, b: V3, n: number, seed: number, held: boolean, heightAt: HeightAt): Strand[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), pts = channel(a, b, seed, segsFor(len), 0.08 * K.k.uKJag.v);
  const half = 0.035 + 0.012 * Math.min(n - 1, 4);   // a little wider with runes; the splits and streaks carry the rest
  const out: Strand[] = [{ kind: 'main', pts, half, i: 1.1 }];
  if (!held) return out;   // a snapped bolt (the fork, Discharge) is one clean hit per target
  const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, px = -dz / l, pz = dx / l, runes = Math.min(n, 4);
  const at = (s: number): V3 => {   // the channel's point a share s along it
    const f = s * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), r = f - i, p = pts[i], q = pts[i + 1];
    return [p[0] + (q[0] - p[0]) * r, p[1] + (q[1] - p[1]) * r, p[2] + (q[2] - p[2]) * r];
  };
  // a strand from share s0 to s1 of the channel, bowed `off` u to one side in the middle (its own kinks on top)
  const strand = (s0: number, s1: number, off: number, h: number): V3[] => {
    const A = at(s0), Bp = at(s1), sl = Math.hypot(Bp[0] - A[0], Bp[1] - A[1], Bp[2] - A[2]);
    const sp = channel(A, Bp, h, Math.max(3, segsFor(sl, 3, 10)), 0.1 * K.k.uKJag.v);
    return sp.map((p, i) => { const e = Math.sin(Math.PI * i / (sp.length - 1)) * off; return [p[0] + px * e, p[1], p[2] + pz * e] as V3; });
  };
  // splits
  const pSplit = K.k.uKSplit.v * (0.45 + 0.15 * runes);
  const splits = hash(seed + 31) < pSplit ? (hash(seed + 32) < pSplit * 0.35 * (runes - 1) ? 2 : 1) : 0;
  for (let j = 0; j < splits; j++) {
    const h = seed + j * 21.7 + 300, s0 = 0.08 + 0.55 * hash(h), s1 = Math.min(0.95, s0 + 0.15 + 0.35 * hash(h + 1));
    const off = (hash(h + 2) < 0.5 ? -1 : 1) * (0.1 + 0.25 * hash(h + 3)) * Math.min(1, len * (s1 - s0) / 1.5);
    out.push({ kind: 'split', pts: strand(s0, s1, off, h), half: half * (0.65 + 0.3 * hash(h + 4)), i: 0.75 + 0.25 * hash(h + 5) });
  }
  // parallel streaks
  const tries = 1 + Math.max(0, runes - 2);
  for (let j = 0; j < tries; j++) {
    const h = seed + j * 17.3 + 700;
    if (hash(h) >= K.k.uKTwin.v * (0.3 + 0.15 * runes)) continue;
    const s0 = 0.03 + 0.25 * hash(h + 1), s1 = 0.75 + 0.22 * hash(h + 2), off = (hash(h + 3) < 0.5 ? -1 : 1) * (0.15 + 0.3 * hash(h + 4));
    const sp = strand(s0, s1, off, h);
    // it runs beside the channel the whole way, not bowed: the offset holds steady between its ends' first and last tenth
    const flat = sp.map((p, i) => { const s = i / (sp.length - 1), e = (Math.min(1, s / 0.15, (1 - s) / 0.15) - Math.sin(Math.PI * s)) * off; return [p[0] + px * e, p[1], p[2] + pz * e] as V3; });
    out.push({ kind: 'twin', pts: flat, half: half * (0.55 + 0.3 * hash(h + 5)), i: 0.55 + 0.35 * hash(h + 6) });
  }
  // forks, gathered toward the goblin, the longer ones forking again; forks fade before the channel (k²)
  const forks = Math.round((1 + (runes >= 3 ? 1 : 0) + (runes >= 4 ? 1 : 0)) * K.k.uKBranches.v);
  for (let j = 0; j < forks; j++) {
    const h = seed + j * 9.1 + 500, s = 0.45 + 0.45 * hash(seed + j * 4.7), p = at(s);
    const side = hash(h) < 0.5 ? -1 : 1, turn = side * (0.35 + 0.55 * hash(h + 1)), fl = Math.min(1.4, len * (0.12 + 0.15 * hash(h + 2)));
    const c = Math.cos(turn), sn = Math.sin(turn), ux = dx / l, uz = dz / l;
    const q: V3 = [p[0] + (ux * c - uz * sn) * fl, p[1] - fl * (0.15 + 0.3 * hash(h + 3)), p[2] + (ux * sn + uz * c) * fl];
    const fp = channel(p, q, h, 2 + Math.floor(hash(h + 4) * 2), 0.18 * K.k.uKJag.v);
    out.push({ kind: 'fork', pts: fp, half: half * 0.5, i: 0.6, squared: true, taper: true });
    if (runes >= 2 && fl > 0.6 && fp.length > 2) {
      const m0 = fp[1], t2 = turn - side * (0.6 + 0.4 * hash(h + 6)), f2 = fl * 0.5, c2 = Math.cos(t2), s2 = Math.sin(t2);
      const q2: V3 = [m0[0] + (ux * c2 - uz * s2) * f2, m0[1] - f2 * 0.3, m0[2] + (ux * s2 + uz * c2) * f2];
      out.push({ kind: 'fork', pts: channel(m0, q2, h + 13, 2, 0.2 * K.k.uKJag.v), half: half * 0.25, i: 0.45, squared: true });
    }
  }
  const tendrils = n >= 3 ? Math.round((n - 1) * K.k.uKTendrils.v) : 0;
  for (let j = 0; j < tendrils; j++) {   // tendrils to the floor
    const i = 1 + Math.floor((pts.length - 2) * hash(seed + j * 6.3 + 50)), p = pts[i], h = seed + j * 13.7 + 50;
    const q: V3 = [p[0] + (hash(h) - 0.5) * 1.6, heightAt(p[0], p[2]) + 0.02, p[2] + (hash(h + 1) - 0.5) * 1.6];
    out.push({ kind: 'tendril', pts: jt(p, q, h, 0.28), half: half * 0.35, i: 0.7 });
  }
  return out;
}

/**
 * Every line of a strike from the sky (top) to the floor (foot): the main channel, sometimes a twin beside it, branches off
 * its lower half. A pure function of its seed and ends, so a carried look (the Fire and Frost strikes) draws the very
 * bolt Lightning would.
 */
export function strikeStrands(top: V3, foot: V3, n: number, seed: number): Strand[] {
  const gy = foot[1], pts = channel(top, foot, seed, 14, 0.05 * K.k.uKJag.v);
  const out: Strand[] = [{ kind: 'main', pts, half: 0.105 + 0.03 * n, i: 1.1 }];
  // sometimes a second streak beside it, as the arc's twin (likelier with runes)
  if (hash(seed + 41) < K.k.uKTwin.v * (0.35 + 0.12 * n)) {
    const ox = (hash(seed + 42) - 0.5) * 1.2, oz = (hash(seed + 43) - 0.5) * 0.8;
    out.push({ kind: 'twin', pts: channel([top[0] + ox, top[1], top[2] + oz], [foot[0] + ox * 0.15, foot[1] + 1.5, foot[2] + oz * 0.15], seed + 44, 12, 0.06 * K.k.uKJag.v), half: 0.06 + 0.015 * n, i: 0.75 });
  }
  for (let j = 0; j < Math.round((3 + n) * K.k.uKBranches.v); j++) {   // branches off its lower half
    const i = Math.floor(pts.length * (0.35 + 0.55 * hash(seed + j * 5.1))), p = pts[i], h = seed + j * 11.3;
    const q: V3 = [p[0] + (hash(h) - 0.5) * 3, Math.max(gy, p[1] - 1 - 2 * hash(h + 1)), p[2] + (hash(h + 2) - 0.5) * 3];
    out.push({ kind: 'fork', pts: channel(p, q, h, 3, 0.2 * K.k.uKJag.v), half: 0.04, i: 0.7 });
  }
  return out;
}

/**
 * The smaller bolts that land round a strike of four or five runes, inside its reach, about a tenth of a second after it:
 * where each lands (from the strike's middle, u), when (s after it), and its seed.
 */
export function strikeSatellites(n: number, seed: number): { dx: number; dy: number; wait: number; seed: number }[] {
  const m = n < 4 ? 0 : 2 * n - 4, reach = 0.9 * Math.sqrt(n);
  return Array.from({ length: m }, (_, j) => {
    const h = seed * 1.3 + j * 23.7, an = ((j + 0.6 * hash(h)) / m) * Math.PI * 2 + seed, d = reach * (0.72 + 0.28 * hash(h + 1));
    return { dx: Math.cos(an) * d, dy: Math.sin(an) * d, wait: 0.08 + 0.1 * hash(h + 2), seed: h };
  });
}

/** A chain hop's one plain link (as LightningFx.link() draws it), thinner and dimmer down the chain. */
export function linkStrands(a: V3, b: V3, n: number, seed: number, down: number): Strand[] {
  const f = Math.pow(0.7, Math.max(0, down - 1)), half = (0.035 + 0.012 * Math.min(n - 1, 4)) * 0.6 * f;
  return [{ kind: 'main', pts: channel(a, b, seed, 4, 0.05 * K.k.uKJag.v), half, i: 1.1 * f }];
}

const VERT = /* glsl */ `
${K.glsl}
in vec3 aA, aB; in vec2 aC, aS;
out float vAlong, vAcross, vLen, vHalf, vI, vViewZ, vHz;
out vec3 vWp, vDir;
void main() {
  vec3 d = aB - aA; float len = length(d); vec3 dir = len > 1e-5 ? d / len : vec3(1.0, 0.0, 0.0);
  // a negative width is haze (ionised air): its own soft band, no core, no glow spread
  vHz = aS.x < 0.0 ? 1.0 : 0.0;
  float half_ = vHz > 0.5 ? -aS.x : aS.x * uKWidth, H = vHz > 0.5 ? half_ : half_ * 4.0 * uKSpread;
  float along = mix(-H, len + H, aC.x);
  vec3 p = aA + dir * along;
  vec3 side = cross(dir, normalize(cameraPosition - p)); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(0.0, 1.0, 0.0);
  vec4 mv = viewMatrix * vec4(p + side * aC.y * H, 1.0);
  vAlong = along; vAcross = aC.y * H; vLen = len; vHalf = half_; vI = aS.y; vViewZ = mv.z;
  vWp = p + side * aC.y * H; vDir = dir;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
#include <packing>
${DEPTH} uniform vec3 uGlow; uniform float uHazeT;
${K.glsl}
${HASH}
${NOISE}
in float vAlong, vAcross, vLen, vHalf, vI, vViewZ, vHz;
in vec3 vWp, vDir;
// the ionised air's texture, not a smooth gradient: in world space, so it doesn't seam where the path's pieces meet; drifting slowly
float hazeTex(float m) {
  vec3 q = vWp * uKHazeScale;
  float n = 1.0;
  if (uKHazeTex > 2.5) {
    // glowing veins: the ridges of a noise field, thin bright filaments through a dim haze (plasma)
    float r = 1.0 - abs(2.0 * fbm3(q * 1.1 + vec3(0.0, uHazeT * 0.5, uHazeT * 0.2)) - 1.0);
    n = 0.12 + 4.0 * pow(r, 10.0);
  } else if (uKHazeTex > 1.5) {
    // streaks along the path: fine striations running with the bolt, flickering
    float al = dot(vWp, vDir) * 1.1 * uKHazeScale;
    n = 3.0 * pow(vnoise3(vec3(al * 0.7, vAcross * 6.0 * uKHazeScale, uHazeT * 1.2)), 3.0);
  } else if (uKHazeTex > 0.5) {
    // billowing cloud: lumps of charged air, rolling up slowly
    n = 2.4 * smoothstep(0.45, 0.75, fbm3(q * 1.4 + vec3(0.0, -uHazeT * 0.6, 0.0)));
  }
  return m * mix(1.0, n, uKHazeGrain);
}
out vec4 fxColor;
void main() {
  if (vHz > 0.5) {
    // haze: a soft violet band that is brightest on the path and gone at its edge (no square, no beads)
    if (vLen > 1e-4 && vAlong > vLen) discard;
    float o = vAlong < 0.0 ? -vAlong : max(vAlong - vLen, 0.0), s = length(vec2(vAcross, o)) / vHalf;
    float m = max(0.0, 1.0 - s); m = m * m * (3.0 - 2.0 * m);
    vec3 hc = vec3(0.32, 0.18, 1.35) * hazeTex(m) * vI;   // a deeper violet than the bolts' glow, so it reads as charged air on the sand
    if (hc.r + hc.g + hc.b < 0.003) discard;
    float sc = sceneZ();
    fxColor = vec4(hc * clamp((sc + vViewZ) / 0.4, 0.0, 1.0), 0.0);
    return;
  }
  // distance to the segment (round caps), in core half-widths
  // only the start of a piece is rounded; its end is cut square under the next piece's start, so with additive blending
  // the joints aren't lit twice (a dot alone, len 0, keeps both caps)
  if (vLen > 1e-4 && vAlong > vLen) discard;
  float out_ = vAlong < 0.0 ? -vAlong : max(vAlong - vLen, 0.0);
  float s = length(vec2(vAcross, out_)) / vHalf;
  // the glow reaches zero at the quad's edge (s = 4 spread, where it was e^-2.24), so added light leaves no square
  float core = exp(-s * s * 1.6), glow = max(0.0, (exp(-s * s * 0.14 / (uKSpread * uKSpread)) - 0.1065) / 0.8935);
  vec3 c = (vec3(2.2) * core * uKCore + uGlow * glow * 0.85 * uKGlow) * vI;
  if (c.r + c.g + c.b < 0.004) discard;
  float scene = sceneZ();
  fxColor = vec4(c * clamp((scene + vViewZ) / 0.2, 0.0, 1.0), 0.0);
}`;

/** Every bolt of the frame in one draw: camera-facing quads per segment, written on the CPU each frame. */
export class BoltBatch {
  readonly mesh: THREE.Mesh;
  private a = new Float32Array(MAX_SEGS * 4 * 3); private b = new Float32Array(MAX_SEGS * 4 * 3);
  private s = new Float32Array(MAX_SEGS * 4 * 2);
  private n = 0;
  constructor() {
    const g = new THREE.BufferGeometry(), c = new Float32Array(MAX_SEGS * 4 * 2), idx = new Uint32Array(MAX_SEGS * 6);
    for (let i = 0; i < MAX_SEGS; i++) {
      c.set([0, -1, 1, -1, 1, 1, 0, 1], i * 8);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_SEGS * 4 * 3), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(this.a, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aB', new THREE.BufferAttribute(this.b, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(c, 2));
    g.setAttribute('aS', new THREE.BufferAttribute(this.s, 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { ...FX_U, ...K.u, uSeed: { value: 0 }, uHazeT: { value: 0 }, uGlow: { value: new THREE.Vector3(0.3, 0.22, 1.5) } }, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      // added light, so the blue-violet halo lifts the bright sand (MAX hid it wherever the floor was brighter)
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.name = 'lightning.bolts';   // ?fxoff= (view3d/fx-off.ts)
  }
  begin(): void { this.n = 0; }
  seg(p: V3, q: V3, half: number, i: number): void {
    if (this.n >= MAX_SEGS || i <= 0.004) return;
    for (let k = 0; k < 4; k++) { const o = (this.n * 4 + k); this.a.set(p, o * 3); this.b.set(q, o * 3); this.s[o * 2] = half; this.s[o * 2 + 1] = i; }
    this.n++;
  }
  line(pts: V3[], half: number, i: number): void { for (let k = 0; k < pts.length - 1; k++) this.seg(pts[k], pts[k + 1], half, i); }
  dot(p: V3, half: number, i: number): void { this.seg(p, p, half, i); }
  end(): void {
    const g = this.mesh.geometry;
    if (this.n) for (const k of ['aA', 'aB', 'aS']) { const a = g.attributes[k] as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4 * a.itemSize); a.needsUpdate = true; }
    g.setDrawRange(0, this.n * 6);
    this.mesh.visible = this.n > 0;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** The scorch star a strike or a Discharge leaves: dark rays of burnt paving, glowing violet for a moment, fading. */
const SCORCH = /* glsl */ `
uniform vec2 uC; uniform float uR, uAge, uRot, uStrength;
${KS.glsl}
vec4 decal(vec3 wp) {
  vec2 d = wp.xz - uC; float r = length(d) / uR;
  if (r > 1.2 || uAge >= 1.0) return vec4(0.0);
  float a = atan(d.y, d.x);
  // rays: a few long ones and many short, broken by noise
  float rays = pow(abs(sin(a * 4.0 + uRot)), 6.0) * 0.6 + pow(abs(sin(a * 7.0 + uRot * 2.3)), 10.0) * 0.4 + 0.25 * vnoise3(vec3(a * 3.0, r * 4.0, uRot));
  float reach = 0.28 + 0.75 * rays;
  float m = 1.0 - smoothstep(reach * 0.75, reach, r);
  float hot = (1.0 - smoothstep(0.0, 0.12, uAge)) * (1.0 - smoothstep(0.0, reach, r));
  float fade = 1.0 - smoothstep(0.55, 1.0, uAge);
  hot *= uKHot;
  vec3 c = vec3(0.04, 0.03, 0.03) + vec3(0.5, 0.55, 1.4) * hot * 1.2;
  float al = min(1.0, m * (0.62 * fade) * uKDark * uStrength * (0.75 + 0.25 * vnoise3(vec3(d * 5.0, 2.0))));
  return vec4(c * al + vec3(0.5, 0.55, 1.4) * hot * m * 0.6, al);
}`;

/** Lightning's casts, Stunned on bodies and the scorch (see the head of this file). */
export class LightningFx {
  readonly group = new THREE.Group();
  heightAt: HeightAt = () => 0;
  private recs = new TickList<Rec>((r) => r, () => Math.max(L.scorch * 3, L.shock) + 0.1);   // the scorch's life knob goes to ×3
  private bolts = new BoltBatch();
  private scorch: GroundDecal[] = [];
  private carried = new Map<number, ArcLook>();
  /** Draw the Shard stream's chain hops (zaps in the Ice look) as this file's chain hops (stream-lightning.ts draws the rest). */
  streamHops = false;
  auraStandin = () => false;
  orbitalStandin = () => true;
  /** Whether the turrets' beams count as arriving beams (as spells3d.ts statusView asks). */
  beamDevices = () => true;
  private readonly blasts = new GeyserWatch();

  constructor() {
    this.group.add(this.bolts.mesh);
    for (let i = 0; i < 6; i++) {
      const s = new GroundDecal({ look: SCORCH, uniforms: { ...KS.u, uC: { value: new THREE.Vector2() }, uR: { value: 1 }, uAge: { value: 1 }, uRot: { value: 0 }, uStrength: { value: 1 } }, order: -1, step: 0.2 }, (x, z) => this.heightAt(x, z));
      s.mesh.name = 'lightning.scorch'; s.mesh.visible = false;
      this.scorch.push(s); this.group.add(s.mesh);
    }
  }

  /** Draw held arcs carrying element `el` (an EL id) with `look` instead of leaving them to the stand-ins. */
  carry(el: number, look: ArcLook): void { this.carried.set(el, look); this.group.add(look.group); }

  /** After each sim step: its Lightning events become records. */
  afterStep(w: World): void {
    const tick = w.clock[0];
    let n = 1, carry = 0, shape = '', hop = 0, link = 0, lifeChain = false, forkLook = 0, whip = false;
    // a whip Heavy's lash this tick: its chain's hops go off WHIP_HOP s apart (drawn only; the sim hits them at once)
    const lashers = new Set(w.events.filter((e) => e.kind === 'move' && e.text === 'lash').map((e) => e.who));
    for (const g of this.blasts.afterStep(w)) {
      if (g.blast && g.extra === EL.lightning) this.add({ tick, kind: 'crawl', x: g.x, y: g.y, x2: g.r, y2: 0, who: g.owner, fromStaff: false, n: g.en, seed: (tick * 7 + Math.round(g.x * 13 + g.y * 29)) % 9973, look: EL.lightning, carry: 0 });
    }
    for (const p of caltropPops(w, EL.lightning)) this.add({ tick, kind: 'zing', x: p.x, y: p.y, x2: p.x, y2: p.y, who: p.who, fromStaff: false, n: p.n, seed: p.seed, look: EL.lightning, carry: 0 });
    for (const e of w.events) {
      if (e.kind === 'cast' && e.who >= 0 && e.who < MAX_SEATS && w.seats.active[e.who]) {
        const cast = specOf(w, e.who), area = blinkArea(w, e.who, cast);
        const sp = area?.spec ?? cast, nl = sp.counts[EL.lightning - 1];
        if (sp.shape === 'discharge') {
          // the Fire and Frost discharges: the carried look draws it, as the arcs and strikes
          const lk = sp.look && sp.look !== EL.lightning && this.carried.has(sp.look) ? sp.look : EL.lightning;
          this.add({ tick, kind: 'discharge', x: area?.x ?? w.bodies.x[e.who], y: area?.y ?? w.bodies.y[e.who], x2: 0, y2: 0, who: e.who, fromStaff: true, n: Math.max(1, nl), seed: tick, look: lk, carry: lk === EL.lightning ? 0 : sp.counts[lk - 1] });
        }
        else if (selfDraws(sp, EL.lightning)) this.add({ tick, kind: 'shock', x: w.bodies.x[e.who], y: w.bodies.y[e.who], x2: 0, y2: 0, who: e.who, fromStaff: false, n: nl, seed: tick, look: EL.lightning, carry: 0 });
      }
    }
    for (const e of w.events) {
      if (e.kind !== 'zap') continue;
      if (e.ev === EV.orbital && !this.orbitalStandin()) {
        if (e.look === EL.lightning) this.add({ tick, kind: 'snap', x: e.x, y: e.y, x2: e.x2 ?? e.x, y2: e.y2 ?? e.y, who: e.who, fromStaff: false, n: 1, seed: tick * 37 + e.who, look: EL.lightning, carry: 0 });
        continue;
      }
      if (e.text === 'aura') {
        this.add({ tick, kind: 'aura', x: e.x, y: e.y, x2: e.x2 ?? e.x, y2: e.y2 ?? e.y,
          who: e.who, fromStaff: false, n: 1, seed: tick * 37 + e.who, look: EL.lightning, carry: 0 });
        continue;
      }
      const shot = devicePayload(e) ?? turretZap(w, e);
      if (shot === 'cue') continue;
      const seat0 = e.who >= 0 && e.who < MAX_SEATS && w.seats.active[e.who], sp0 = shot ?? (seat0 ? specOf(w, e.who) : null);
      // a Life heal held as an arc or placed as a strike (Lightning lending Life its shape) draws in Life's arc look, whatever look its zaps carry
      const lifeArc: boolean = seat0 ? !!sp0?.heal && sp0.form === EL.life && (sp0.shape === 'arc' || sp0.shape === 'strike') : lifeChain;
      if (seat0) lifeChain = lifeArc;
      let look = lifeArc ? EL.life : e.look ?? EL.lightning;
      // the Shock burst carrying Fire or Cold (the fork keeps Lightning's look in the sim): its bolts in the Flame or Frost
      // arc's look, as the discharges and strikes; a chained hop comes from the struck body, so it keeps its burst's look
      if (look === EL.lightning && seat0) forkLook = sp0?.shape === 'imbue' ? [EL.fire, EL.cold].find((el) => sp0.counts[el - 1] > 0 && this.carried.has(el)) ?? 0 : 0;
      if (look === EL.lightning && forkLook) look = forkLook;
      // the Shard stream's chain (Ice + Lightning): a struck body's hop on to the next, drawn as Lightning's own chain hop
      if (look === EL.ice && this.streamHops) {
        const x2 = e.x2 ?? e.x, y2 = e.y2 ?? e.y;
        this.add({ tick, kind: 'snap', x: e.x, y: e.y, x2, y2, who: e.who, fromStaff: false, n: 1, link: 1, look: EL.lightning, carry: 0, seed: tick * 3 + Math.round(x2 * 7 + y2 * 13), wait: iceZapWait(w, e) });
        continue;
      }
      if (look !== EL.lightning && !this.carried.has(look)) continue;   // the stand-ins draw it
      const seat = e.who >= 0 && e.who < MAX_SEATS && w.seats.active[e.who];
      const area = blinkArea(w, e.who, sp0), sp = area?.spec ?? sp0;
      if (sp?.heal && !lifeArc) continue;
      if (sp) { n = Math.max(1, sp.counts[EL.lightning - 1]); carry = look === EL.lightning ? 0 : sp.counts[look - 1]; shape = sp.shape; }
      if (look !== EL.lightning && shape !== 'arc' && shape !== 'strike' && shape !== 'discharge' && shape !== 'imbue') continue;   // the held arc, the strike, Discharge and the fork have carried looks
      const x2 = e.x2 ?? e.x, y2 = e.y2 ?? e.y;
      if (shape === 'strike' && Math.abs(x2 - e.x) < 1e-6) { this.add({ tick, kind: 'strike', x: x2, y: y2, x2, y2, who: e.who, fromStaff: false, n, seed: tick + e.who * 13, look, carry }); continue; }
      const kind: Kind = shape === 'arc' ? 'chan' : 'snap';
      link = seat ? 0 : link + 1;   // how far down the chain this hop is
      if (seat) whip = lashers.has(e.who);
      this.add({ tick, kind, turret: !!shot, x: area?.x ?? e.x, y: area?.y ?? e.y, x2, y2, who: e.who, fromStaff: !!seat, n, link, look, carry, ...(whip && link ? { wait: link * WHIP_HOP } : !seat && !shot && link === 1 && look === EL.lightning ? { wait: beamsArriving(w, this.beamDevices()).get(e.who) ?? 0 } : {}), seed: kind === 'chan' ? 1000 + hop++ * 37 : tick * 3 + Math.round(x2 * 7 + y2 * 13) });   // a held arc's hops keep their seed from zap to zap, so only the shape clock changes them
    }
    this.recs.prune(tick);
  }

  private add(r: Rec): void {
    if (this.recs.some((q) => q.tick === r.tick && q.kind === r.kind && q.who === r.who && q.x === r.x && q.y === r.y && q.x2 === r.x2 && q.y2 === r.y2)) return;
    this.recs.push(r);
  }

  rewind(tick: number): void { this.recs.rewind(tick); }
  reset(): void { this.recs.reset(); for (const s of this.scorch) s.mesh.visible = false; this.bolts.begin(); this.bolts.end(); for (const c of this.carried.values()) c.reset(); }

  /** Each frame at effect time t (s): bolts, sparks, flashes, Stunned on bodies, scorch. */
  update(w: World, t: number, lights: SpellLights | null, bodyAt: (i: number) => [number, number] = (i) => [w.bodies.x[i], w.bodies.y[i]]): void {
    const B = this.bolts, g = (x: number, y: number): number => this.heightAt(x, y);
    const rate = K.k.uKRate.v, fade = K.k.uKFade.v, snapFade = K.k.uKSnapFade.v, stunRate = K.k.uKStun.v, stunFade = K.k.uKStunFade.v;
    const scorchLife = L.scorch * KS.k.uKLife.v;
    B.begin();
    for (const c of this.carried.values()) c.begin(t, lights);
    ((B.mesh.material as THREE.ShaderMaterial).uniforms.uHazeT as THREE.IUniform<number>).value = t;   // the haze texture drifts on the effect clock (frozen frames and rollback draw it the same)
    let sc = 0;
    for (const r of this.recs.items) {
      const t0 = r.tick / 60 + (r.wait ?? 0), age = t - t0;
      if (age < 0) continue;
      if (r.kind === 'chan' || r.kind === 'snap' || r.kind === 'aura') {
        const ang = Math.atan2(r.y2 - r.y, r.x2 - r.x);
        const offset = r.fromStaff && !r.turret ? .6 : 0;
        const ax = r.x + Math.cos(ang) * offset, ay = r.y + Math.sin(ang) * offset;
        const a: V3 = [ax, g(r.x, r.y) + (r.turret ? socketHeight(r.x, r.y, t) : r.fromStaff ? STAFF_H : r.kind === 'aura' ? 1.24 : HIT_H), ay], b: V3 = [r.x2, g(r.x2, r.y2) + HIT_H, r.y2];
        let lit = 0;
        // each bolt leaves the staff and lands on the body at its own spot; a chain hop meets each body at one steady point,
        // so the links join up
        const ends = (seed: number): [V3, V3] => {
          const sp = K.k.uKSpot.v, j = (o: number): number => (hash(seed + o) - 0.5) * sp, s1 = r.fromStaff ? 1 : 0;
          return [[a[0] + j(1) * 0.16 * s1, a[1] + j(2) * 0.16 * s1, a[2] + j(3) * 0.16 * s1], [b[0] + j(4) * 0.5 * s1, b[1] + j(5) * 0.7 * s1, b[2] + j(6) * 0.5 * s1]];
        };
        const C = this.carried.get(r.look);
        if (C && r.kind === 'chan') {
          // a carried look: Lightning's beat and ends, the look's bolt and what it leaves
          const hopAt = (seed: number, k: number, age: number): ArcHop => {
            const [a1, b1] = ends(seed), down = r.link ?? 0;
            let s: Strand[] | null = null;
            const strands = (): Strand[] => (s ??= r.fromStaff ? boltStrands(a1, b1, r.n, seed, true, this.heightAt) : linkStrands(a1, b1, r.n, seed, down || 1));
            return { a: a1, b: b1, n: r.n, carry: r.carry, seed, k, age, fromStaff: r.fromStaff, link: down, strands };
          };
          const later = this.recs.some((q) => q.kind === 'chan' && q.seed === r.seed && q.look === r.look && q.tick > r.tick && t >= firstBorn(q.tick / 60, rate));
          if (!later) volley(t, t0, t0 + L.hop, rate, fade, (born, n, k) => C.bolt(hopAt(r.seed * 1.7 + n * 7.31, k, t - born)), true);
          volley(t, t0, t0 + L.hop, rate, C.linger, (born, n) => C.trail(hopAt(r.seed * 1.7 + n * 7.31, fadeOf(t - born, fade), t - born)));
          continue;
        }
        if (C && r.kind === 'snap') {
          // a carried Discharge's bolt to a body: one clean hit, a little apart from the others, as Lightning's own
          const lag = K.k.uKJitter.v * 0.07 * hash(r.seed * 0.37), sd = r.seed * 1.7, [a1, b1] = ends(sd), down = r.link ?? 0;
          const k = fadeOf(age - lag, snapFade) * (1 - K.k.uKVary.v * hash(r.seed * 3.7));
          let s: Strand[] | null = null;
          const hop: ArcHop = { a: a1, b: b1, n: r.n, carry: r.carry, seed: sd, k, age: Math.max(0, age - lag), fromStaff: r.fromStaff, link: down, strands: () => (s ??= r.fromStaff ? boltStrands(a1, b1, r.n, sd, false, this.heightAt) : linkStrands(a1, b1, r.n, sd, down || 1)) };
          if (age >= lag && k > 0) C.bolt(hop);
          if (age >= lag && age - lag < C.linger) C.trail(hop);
          continue;
        }
        const hazeLife = K.k.uKHazeLife.v;
        const one = (seed: number, k: number): void => {
          const [a1, b1] = ends(seed);
          // a hop between bodies is plainer than the bolt from the staff
          if (r.fromStaff || r.kind === 'aura') {
            this.bolt(a1, b1, r.n, seed, k, r.kind === 'chan', r.kind === 'aura' ? .72 : 1);
            const hit = surface(b1, a1);
            this.sparks(hit, seed, k, 4 + Math.round(4 * K.k.uKImpact.v * (k >= 1 ? 1 : 0)), 0.45 + 0.35 * K.k.uKImpact.v * (k >= 1 ? 1 : 0));
            // the strike: a white flash on the body while the bolt is at full strength
            if (k >= 1) this.bolts.dot(hit, (0.2 + 0.08 * Math.min(r.n, 4)) * K.k.uKImpact.v, 1.6);
          }
          else this.link(a1, b1, r.n, seed, k * K.k.uKChain.v, r.link ?? 1);
          lit = Math.max(lit, k);
        };
        // a held arc fires a new bolt along this hop `rate` times a second until the next zap takes over; a snap fires one
        if (r.kind === 'chan') {
          // this connection's next zap takes over once it has come (after release, the last bolt fades its full length)
          const later = this.recs.some((q) => q.kind === 'chan' && q.seed === r.seed && q.tick > r.tick && t >= firstBorn(q.tick / 60, rate));
          if (!later) volley(t, t0, t0 + L.hop, rate, fade, (_b, n, k) => one(r.seed * 1.7 + n * 7.31, k), true);
          // the ionised air every recent bolt left along its own path, outliving it
          volley(t, t0, t0 + L.hop, rate, hazeLife, (born, n) => { const sd = r.seed * 1.7 + n * 7.31, [a1, b1] = ends(sd); this.air(a1, b1, r.n, sd, t - born, true); });
        }
        else if (r.kind === 'aura') {
          // Keep the contact sparks below the full strike's flash threshold.
          const k = .94 * fadeOf(age, .21, .075);
          if (k > 0) one(r.seed, k);
          this.air(a, b, r.n, r.seed, age * 2, true, .65);
        }
        else {
          // Discharge's and the fork's bolts go off a little apart, not on one frame
          const k = fadeOf(age - K.k.uKJitter.v * 0.07 * hash(r.seed * 0.37), snapFade) * (1 - K.k.uKVary.v * hash(r.seed * 3.7));
          if (k > 0) { one(r.seed * 1.7, k); if (r.fromStaff && k >= 1) B.dot(a, 0.22 * K.k.uKImpact.v, 1.4); }   // the fork: a flash at the staff as it fires
          const [a1, b1] = ends(r.seed * 1.7);
          this.air(a1, b1, r.n, r.seed * 1.7, age - K.k.uKJitter.v * 0.07 * hash(r.seed * 0.37), true);
        }
        if (lit > 0) {
          lights?.add(b[0], b[1] + 0.2, b[2], 0xb8a8ff, (4 + (lit >= 1 ? 8 * K.k.uKImpact.v : 0)) * lit, lit >= 1 ? 7 : 5);   // a pulse of light on the strike
          // the floor under the arc lit cold violet (lightning-3 ionised 6)
          if (r.fromStaff) lights?.add((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 0x9078ff, 2.5 * lit, 4);
        }
      } else if (r.kind === 'strike') {
        const k = fadeOf(age, snapFade * 1.4, K.k.uKHold.v * 2), gy = g(r.x, r.y);
        const top: V3 = [r.x + 0.3 * (hash(r.seed) - 0.5), gy + SKY, r.y - 0.3], foot: V3 = [r.x, gy, r.y];
        const C = this.carried.get(r.look);
        if (C) {
          // a carried look (the Fire and Frost strikes): Lightning's bolt and beat, the look draws it and what it leaves
          let s: Strand[] | null = null;
          const hop: ArcHop = { a: top, b: foot, n: r.n, carry: r.carry, seed: r.seed, k, age, fromStaff: true, link: 0, strands: () => (s ??= strikeStrands(top, foot, r.n, r.seed)) };
          if (k > 0) C.bolt(hop);
          if (age < C.linger) C.trail(hop);
          for (const q of strikeSatellites(r.n, r.seed)) {
            const a = age - q.wait;
            if (a < 0) continue;
            const x = r.x + q.dx, y = r.y + q.dy, b1: V3 = [x, g(x, y), y], a1: V3 = [x + 0.4 * q.dx, gy + SKY, y - 0.3], k1 = fadeOf(a, snapFade);
            let s1: Strand[] | null = null;
            const small: ArcHop = { a: a1, b: b1, n: 1, carry: 1, seed: q.seed, k: k1, age: a, fromStaff: false, link: 1, strands: () => (s1 ??= linkStrands(a1, b1, r.n, q.seed, 1)) };
            if (k1 > 0) C.bolt(small);
            if (a < C.linger) C.trail(small);
          }
          continue;
        }
        for (const q of strikeSatellites(r.n, r.seed)) {
          const a = age - q.wait, k1 = fadeOf(a, snapFade);
          if (k1 <= 0) continue;
          const x = r.x + q.dx, y = r.y + q.dy, gq = g(x, y), full = k1 >= 1;
          B.line(channel([x + 0.4 * q.dx, gy + SKY, y - 0.3], [x, gq, y], q.seed, 12, 0.05 * K.k.uKJag.v), full ? 0.1 : 0.07, (full ? 1.3 : 0.9) * k1);
          if (full) B.dot([x, gq + 0.2, y], 0.22 * K.k.uKImpact.v, 1.4);
          this.sparks([x, gq + 0.1, y], q.seed, k1, 5, 0.8);
        }
        if (k > 0) {
          const imp = K.k.uKImpact.v, full = k >= 1;
          // the strike: wider and brighter while it lands (impact), like the arc's
          for (const s of strikeStrands(top, foot, r.n, r.seed)) {
            if (s.kind === 'main') B.line(s.pts, s.half * (full ? 1 + 0.4 * imp : 1), s.i * k * (full ? 1 + 0.6 * imp : 1));
            else B.line(s.pts, s.half, s.i * k);
          }
          if (full) B.dot([r.x, gy + 0.3, r.y], (0.3 + 0.05 * r.n) * imp, 1.6);   // (its glow reaches four times this)
          this.sparks([r.x, gy + 0.1, r.y], r.seed, k, 8, 1.1);
          lights?.add(r.x, gy + 2, r.y, 0xc8b8ff, (full ? 14 + 10 * imp : 14) * k, 12);
        }
        // the air it leaves: a column of charged air up its path and a big pocket where it landed
        this.air([r.x + 0.3 * (hash(r.seed) - 0.5), gy + 6, r.y - 0.15], [r.x, gy + 0.6, r.y], r.n, r.seed, age, true, 2);
        if (age < scorchLife) this.scorchAt(sc++, r.x, r.y, 0.55 + 0.9 * Math.sqrt(r.n), age / scorchLife, r.seed);
      } else if (r.kind === 'discharge') {
        // the flash at the caster and short bolts crackling out over the floor round them (the bolts to bodies are zaps)
        const k = fadeOf(age, snapFade), gy = g(r.x, r.y);
        const C = this.carried.get(r.look);
        if (C) {
          // a carried look: the same short floor bolts as chain links in the look, which draws what they leave
          const m = 4 + r.n;
          for (let j = 0; j < m; j++) {
            const an = (j / m) * Math.PI * 2 + hash(r.seed + j) * 0.6, d = 0.6 + 0.9 * hash(r.seed + j * 3.3);
            const a1: V3 = [r.x, gy + 0.9, r.y], b1: V3 = [r.x + Math.cos(an) * d, g(r.x + Math.cos(an) * d, r.y + Math.sin(an) * d) + 0.05, r.y + Math.sin(an) * d], sd = r.seed + j * 7;
            let s: Strand[] | null = null;
            const hop: ArcHop = { a: a1, b: b1, n: r.n, carry: r.carry, seed: sd, k, age, fromStaff: false, link: 1, strands: () => (s ??= linkStrands(a1, b1, r.n, sd, 1)) };
            if (k > 0) C.bolt(hop);
            if (age < C.linger) C.trail(hop);
          }
          continue;
        }
        if (k > 0) {
          // restrained: the bolts to bodies are the event; a small flash and a few short floor bolts
          if (age < 0.14) B.dot([r.x, gy + 0.9, r.y], 0.45 * (1 - age / 0.14) + 0.15, 1.3);
          const m = 4 + r.n;
          for (let j = 0; j < m; j++) {
            const an = (j / m) * Math.PI * 2 + hash(r.seed + j) * 0.6, d = 0.6 + 0.9 * hash(r.seed + j * 3.3);
            B.line(channel([r.x, gy + 0.9, r.y], [r.x + Math.cos(an) * d, g(r.x + Math.cos(an) * d, r.y + Math.sin(an) * d) + 0.05, r.y + Math.sin(an) * d], r.seed + j * 7, 4, 0.14 * K.k.uKJag.v), 0.03, 0.55 * k);
          }
          lights?.add(r.x, gy + 1.2, r.y, 0xc8b8ff, 12 * k, 9);
        }
        if (age < scorchLife) this.scorchAt(sc++, r.x, r.y, 1.0 + 0.1 * r.n, age / scorchLife, r.seed, 0.5);
      } else if (r.kind === 'crawl') {
        this.groundCrawl(r, age, lights);
        if (age < scorchLife) this.scorchAt(sc++, r.x, r.y, r.x2 * 0.85, age / scorchLife, r.seed, 0.6);
      } else if (r.kind === 'zing') {
        this.zing(w, r, age, lights, bodyAt);
      } else if (r.kind === 'shock' && age < L.shock + stunFade) {
        // Shock on yourself: arcs fired over the caster for a moment, each still, fading
        const [bx, by] = bodyAt(r.who), gy = g(bx, by), h = bodyHeight(w, r.who), rad = Math.max(0.3, w.bodies.r[r.who]);
        for (let j = 0; j < 2 + r.n; j++) volley(t, t0, t0 + L.shock, stunRate, stunFade, (_b, n) => this.crawl(bx, gy, by, h, rad, r.seed * 3 + j * 17 + n * 53, fadeOf(t - _b, stunFade), j % 2 === 0, 1.5));
        // the zap: a flash on the caster as it goes off, then a pocket of charged air round them (pick 4: zapped)
        if (age < K.k.uKHold.v) B.dot([bx, gy + h * 0.6, by], (0.16 + 0.03 * r.n) * K.k.uKImpact.v, 1.5);
        const hl = K.k.uKHazeLife.v;
        if (age < hl) { const f = 1 - age / hl; B.dot([bx, gy + h * 0.55, by], -(0.7 + 0.3 * (1 - f)) * K.k.uKHazeWidth.v * (0.9 + 0.1 * r.n), 0.8 * K.k.uKHaze.v * f * Math.min(1, age / 0.08 + 0.3)); }
        if (age < L.shock) lights?.add(bx, gy + h * 0.6, by, 0xc8b8ff, (age < K.k.uKHold.v ? 10 : 4) * (1 - age / L.shock), 4);
      }
    }
    // Stagger the local channels and leave the brightest flash for the actual hit.
    if (!this.auraStandin()) for (let i = 0; i < MAX_SEATS; i++) {
      const s = w.seats;
      if (!s.active[i] || !w.bodies.kind[i] || !s.aura[i]) continue;
      const shock = aurasOn(w, i).find((k) => auraRunes(w, k, EL.lightning)); // a second one beats with it: the arcs that hit are drawn apart
      if (shock === undefined) continue;
      const [x, z] = bodyAt(i), y = g(x, z), strength = auraStrength(w, i), wide = auraReach(w, shock) / STRUCT.auraRadius, arcs = Math.round(5 * wide);
      const pulse = ((s.aura[shock] % 30 || 30) / 30) ** 5;
      for (let j = 0; j < arcs; j++) {
        const phase = t + (j * 2) / arcs, seed = 89 * Math.floor(phase / 2) + 13 * j + i;
        const age = phase % 2; // Five channels over two seconds (more on a wider aura), with full-speed fades.
        const a = ((j + hash(seed)) * Math.PI * 2) / arcs;
        const h = (1.35 + hash(seed + 1)) * (1 - 0.5 * Math.max(0, Math.sin(a)));
        const start: V3 = [x + 0.49 * Math.cos(a), y + h, z + 0.49 * Math.sin(a)];
        const r = (1.06 + 0.53 * hash(seed + 2)) * wide, endAngle = a + hash(seed + 3) - 0.5;
        const ex = x + r * Math.cos(endAngle), ez = z + r * Math.sin(endAngle);
        const end: V3 = [ex, g(ex, ez) + 0.04, ez];
        const k = strength * (0.74 + 0.23 * pulse) * fadeOf(age, 0.22, 0.065);
        this.air(start, end, 1, seed, age * 2.5, false, 1, strength);
        if (k <= 0) continue;
        this.bolt(start, end, 1, seed, k, false, 0.59);
        B.dot(end, 0.046, k);
      }
    }
    // Stunned: small arcs fired over each stunned body and down to the floor, each still, fading
    const b = w.bodies;
    for (let i = 0; i < b.kind.length; i++) {
      if (!b.kind[i] || b.hp[i] <= 0 || b.stun[i] <= 0) continue;
      const [bx, by] = bodyAt(i), gy = g(bx, by), h = bodyHeight(w, i), rad = Math.max(0.3, b.r[i]);
      volley(t, -Infinity, Infinity, stunRate, stunFade, (_b, n) => this.crawl(bx, gy, by, h, rad, i * 31 + n * 53, 0.9 * fadeOf(t - _b, stunFade), hash(i + n * 0.37) < 0.5, 1.25));
      // a faint pocket of charged air round a stunned body, breathing slowly (the veins texture drifts through it)
      B.dot([bx, gy + h * 0.5, by], -(0.55 + 0.05 * Math.sin(t * 5 + i)) * K.k.uKHazeWidth.v, 0.35 * K.k.uKHaze.v * K.k.uKStunAir.v);
    }
    for (let i = sc; i < this.scorch.length; i++) this.scorch[i].mesh.visible = false;
    B.end();
    for (const c of this.carried.values()) c.end();
  }

  /**
   * One bolt from a to b (lightning-3's channels 1 and 4, Codex's 2 and 5; never a uniform braid):
   * - the main channel, a little wider with runes;
   * - by chance, a **split**: the channel parts into two strands for a stretch (15 to 50 % of it) that rejoin, the second
   *   nearly as bold as the first, each on its own kinks (`split`; likelier and sometimes twice with runes);
   * - by chance, a **parallel streak**: a second bolt running beside the first for most of the way, a hand's width to an
   *   arm's length off, a little dimmer (`twin`; more of them with runes: the bundle of strokes at three and four runes);
   * - **forks** gathered toward the goblin end, spreading over it like roots (Codex's 5), one forking again from two runes;
   * - tendrils to the floor (knob, off by default).
   * Nothing here is regular: every split, streak and fork is rolled from the bolt's seed, so no two bolts match and none
   * is braided. Its shape is its seed's alone: it never moves.
   */
  private bolt(a: V3, b: V3, n: number, seed: number, k: number, held: boolean, width = 1): void {
    const B = this.bolts, imp = K.k.uKImpact.v;
    // the strike: brighter and wider while at full strength, then the afterimage at its own width
    const strike = k >= 1 ? 1 + 0.6 * imp : 1;
    for (const s of boltStrands(a, b, n, seed, held, this.heightAt)) {
      if (s.kind === 'main') { B.line(s.pts, s.half * width * (k >= 1 ? 1 + 0.4 * imp : 1), s.i * k * strike); continue; }
      const ik = s.squared ? k * k : k;
      if (s.taper) for (let m = 0; m < s.pts.length - 1; m++) B.seg(s.pts[m], s.pts[m + 1], s.half * (1 - m / (s.pts.length - 1)) + 0.004, s.i * ik);
      else B.line(s.pts, s.half, s.i * ik);
    }
  }

  /**
   * Ionised air where a bolt has been (lightning-3's ionised 1, 5 and 6): a soft violet haze along the
   * bolt's path that outlives the bolt (`haze`, `hazeLife`), and after some hits a few hair-thin filaments hanging in the
   * air round what was hit, drifting up and fading. `age` is seconds since the bolt fired.
   */
  private air(a: V3, b: V3, n: number, seed: number, age: number, hit: boolean, pocket = 1, strength = 1): void {
    const life = K.k.uKHazeLife.v;
    if (age < 0 || age >= life) return;
    const f = 1 - age / life, len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const pts = channel(a, b, seed, segsFor(len), 0.08 * K.k.uKJag.v);
    // the haze: the same path, wide and soft (a negative width draws haze, not a bolt: the shader's vHz)
    const hz = strength * K.k.uKHaze.v * f * Math.min(1, age / 0.08 + 0.3), wd = K.k.uKHazeWidth.v;
    this.bolts.line(pts, -(0.4 + 0.08 * Math.min(n, 4)) * wd, 0.7 * hz);
    // a pocket of charged air round what it hit, swelling a little as it fades (lightning-3 ionised 1)
    if (hit) this.bolts.dot(b, -(0.6 + 0.4 * (1 - f) + 0.1 * Math.min(n, 4)) * wd * pocket, 0.9 * hz);
    if (!hit || hash(seed * 0.71) > 0.8 * K.k.uKFilaments.v) return;
    for (let j = 0; j < 4; j++) {
      const h = seed * 1.9 + j * 31.1, th = hash(h) * Math.PI * 2, r = 0.25 + 0.45 * hash(h + 1);
      const p: V3 = [b[0] + Math.cos(th) * r, b[1] + (hash(h + 2) - 0.3) * 0.6 + age * 0.35, b[2] + Math.sin(th) * r];
      const q: V3 = [p[0] + (hash(h + 3) - 0.5) * 0.4, p[1] + 0.1 + 0.2 * hash(h + 4), p[2] + (hash(h + 5) - 0.5) * 0.4];
      this.bolts.line(channel(p, q, h + Math.floor(age * 12), 3, 0.35), 0.016, 1.1 * f);   // twitching: a new kink pattern 12 times a second
    }
  }

  /**
   * A chain hop (goblin to goblin): one plain link of four pieces, thinner and dimmer than the bolt from the staff, no
   * forks or sparks, so the chain reads as a line of connections and the main bolt stays the focus.
   */
  private link(a: V3, b: V3, n: number, seed: number, k: number, down: number): void {
    // thinner and dimmer the further down the chain, a small impact star on each body it reaches
    const f = Math.pow(0.7, Math.max(0, down - 1));
    for (const s of linkStrands(a, b, n, seed, down)) this.bolts.line(s.pts, s.half, s.i * k);
    this.bolts.dot(surface(b, a), 0.08, 1.5 * k * Math.sqrt(f));   // a crisp white spark where it meets the body
  }

  /** The star of short sparks where a bolt lands (fired with it, still, fading with it). */
  private sparks(at: V3, seed: number, k: number, m = 4, len = 0.45): void {
    for (let j = 0; j < m; j++) {
      const h = seed * 1.3 + j * 7.7, th = hash(h) * Math.PI * 2, ph = (hash(h + 1) - 0.3) * 1.6, l = len * (0.5 + 0.5 * hash(h + 2));
      const q: V3 = [at[0] + Math.cos(th) * Math.cos(ph) * l, at[1] + Math.sin(ph) * l, at[2] + Math.sin(th) * Math.cos(ph) * l];
      this.bolts.line(jt(at, q, h, 0.3, 0.12), 0.025, 0.9 * k);
    }
    this.bolts.dot(at, 0.11, 1.6 * k);   // the hit: a crisp white spark at the contact
  }

  /** A small arc over a body: from one point on it to another, or down to the floor beside it. */
  private crawl(x: number, gy: number, y: number, h: number, rad: number, seed: number, k: number, toFloor: boolean, bold = 1): void {
    const at = (s: number, hy: number, out: number): V3 => { const a = hash(s) * Math.PI * 2; return [x + Math.cos(a) * rad * out, gy + hy, y + Math.sin(a) * rad * out]; };
    const p = at(seed, h * (0.3 + 0.6 * hash(seed + 1)), 0.8);
    const q = toFloor ? at(seed + 5, 0.02, 1.4 + 0.6 * hash(seed + 6)) : at(seed + 9, h * (0.2 + 0.6 * hash(seed + 2)), 0.8);
    this.bolts.line(jt(p, q, seed, 0.3, 0.1), 0.022 * bold, 0.85 * k);
    if (k >= 1) this.bolts.dot(q, 0.05 * bold, 1.2);   // a spark where it lands, as it fires
  }

  /**
   * A Lightning blast going off: a flash at its middle, then strands of lightning crawling out over the floor. Each
   * strand's tip jumps on at its own beat (`rate` steps a second), sometimes holding a step, turning hard at random but
   * leaning outward; only the last few steps show behind it, and their kinks are new every step, so the strand jerks
   * and twitches rather than gliding. A pure function of the seed and the age, like every bolt here.
   */
  private groundCrawl(r: Rec, age: number, lights: SpellLights | null): void {
    const B = this.bolts, R = r.x2, c = KC.k, rate = c.uKRate.v, life = c.uKLife.v, TAU = Math.PI * 2;
    if (age >= life) return;
    const floor = (x: number, y: number): V3 => [x, this.heightAt(x, y) + 0.04, y];
    const gy = this.heightAt(r.x, r.y), end = Math.min(1, (life - age) / 0.3), bright = c.uKBright.v;
    if (age < 0.12) B.dot([r.x, gy + 0.5, r.y], 0.5 * (1 - age / 0.12) + 0.15, 1.4);
    const m = Math.max(1, Math.round(c.uKCount.v * (4 + 2 * Math.min(r.n, 4)))), stride = R * 0.11 * c.uKStride.v, tail = Math.round(c.uKTail.v);
    let lit = 0;
    for (let j = 0; j < m; j++) {
      const h = r.seed * 3.1 + j * 17.7, a = age - 0.2 * hash(h + 1);
      if (a < 0) continue;
      const beat = rate * (0.8 + 0.4 * hash(h + 3)), sf = a * beat, s = Math.floor(sf), steps = 6 + Math.floor(10 * hash(h + 2));
      if (s > steps + tail) continue;
      // the walk, from near the middle outward
      const out = (j / m) * TAU + (hash(h + 4) - 0.5) * 0.8, r0 = R * (0.12 + 0.25 * hash(h + 5));
      let th = out, px = r.x + Math.cos(out) * r0, py = r.y + Math.sin(out) * r0;
      const pts: [number, number][] = [[px, py]], last = Math.min(s, steps);
      for (let i = 1; i <= last; i++) {
        const hi = h * 1.37 + i * 7.13;
        if (hash(hi) < c.uKStall.v) { pts.push([px, py]); continue; }
        const d = Math.atan2(Math.sin(th - out), Math.cos(th - out));
        th += (hash(hi + 1) - 0.5) * 2.2 * c.uKTurn.v - d * 0.35;
        const l = stride * (0.6 + 0.8 * hash(hi + 2));
        px += Math.cos(th) * l; py += Math.sin(th) * l;
        pts.push([px, py]);
      }
      // full while it crawls, its trail going out a step at a time once it stops; now and then a step blinks dim
      const gone = s > steps ? s - steps : 0, flick = hash(h + s * 3.3) < 0.15 ? 0.35 : 1;
      const k = end * flick * bright;
      for (let q = Math.max(1, last - tail + 1 + gone); q <= last; q++) {
        const [ax, ay] = pts[q - 1], [bx, by] = pts[q];
        if (ax === bx && ay === by) continue;
        const f = Math.pow(0.55, last - q), seg = jt(floor(ax, ay), floor(bx, by), h + q * 5.1 + s * 11.3, 0.35, 0.08);
        B.line(seg, 0.02 * c.uKWidth.v * (1 + 0.12 * Math.min(r.n, 4)) * (0.6 + 0.4 * f), 0.95 * k * f);
        // charged air under it (a negative width draws haze), so the strand reads on pale paving
        if (c.uKHaze.v > 0 && f > 0.3) B.line([floor(ax, ay), floor(bx, by)], -0.22 * c.uKWidth.v, 0.6 * c.uKHaze.v * k * f);
      }
      if (gone || !last) continue;
      const tip = floor(px, py);
      // a spark at the tip just after it jumps, and now and then a short fork off it
      if (sf - s < 0.4) B.dot(tip, 0.06, 1.3 * k);
      if (hash(h + s * 1.9) < 0.3) {
        const fa = th + (hash(h + s * 2.7) < 0.5 ? -1 : 1) * (0.6 + 0.6 * hash(h + s * 4.1)), fl = stride * (0.4 + 0.5 * hash(h + s * 5.3));
        B.line(jt(tip, floor(px + Math.cos(fa) * fl, py + Math.sin(fa) * fl), h + s * 9.7, 0.4, 0.06), 0.014, 0.7 * k);
      }
      lit = Math.max(lit, k);
    }
    // the floor's light flickers with the steps
    if (lit > 0) lights?.add(r.x, gy + 0.6, r.y, 0xb8a8ff, (age < 0.12 ? 12 : 5) * lit * (0.6 + 0.4 * hash(r.seed + Math.floor(age * rate))), R + 2);
  }

  /**
   * A charged caltrop going off. On its own: a short crackle hopping over the floor from shard to shard and a spark
   * where it lands. At a stabbed body: a bolt from the shards up into its legs, a few short arcs over the floor round its
   * feet and a flash. Fired whole, still, fading (as Discharge's bolts).
   */
  private zing(w: World, r: Rec, age: number, lights: SpellLights | null, bodyAt: (i: number) => [number, number]): void {
    const B = this.bolts, stab = r.who >= 0, k = fadeOf(age, stab ? 0.35 : 0.25);
    if (k <= 0) return;
    const fl = (x: number, y: number, up = 0.05): V3 => [x, this.heightAt(x, y) + up, y];
    const hops = stab ? 3 + Math.min(r.n, 3) : 2 + (hash(r.seed) < 0.5 ? 1 : 0);
    const [cx, cy] = stab ? bodyAt(r.who) : [r.x, r.y];
    for (let j = 0; j < hops; j++) {
      const hh = r.seed * 1.7 + j * 9.3, a = hash(hh) * Math.PI * 2, d0 = stab ? 0.2 + 0.3 * hash(hh + 1) : 0.1 * hash(hh + 1), d1 = d0 + 0.45 + 0.5 * hash(hh + 2);
      const p = fl(cx + Math.cos(a) * d0, cy + Math.sin(a) * d0, 0.12), q = fl(cx + Math.cos(a) * d1, cy + Math.sin(a) * d1, 0.06);
      // an arc lifting off the floor between shards, not lying flat
      const mid: V3 = [(p[0] + q[0]) / 2, Math.max(p[1], q[1]) + 0.12 + 0.1 * hash(hh + 3), (p[2] + q[2]) / 2];
      B.line([...jt(p, mid, hh, 0.35, 0.08), ...jt(mid, q, hh + 5, 0.35, 0.08).slice(1)], 0.034 * (stab ? 1.3 : 1), (stab ? 1.6 : 1.4) * k);
      if (k >= 1) B.dot(q, 0.07, 1.5);
    }
    if (!stab && k >= 1) B.dot(fl(cx, cy, 0.12), 0.1, 1.4);   // the shard it leapt from
    if (stab) {
      const h = bodyHeight(w, r.who), gy = this.heightAt(cx, cy), foot = fl(cx + 0.15, cy - 0.1, 0.1), leg: V3 = [cx, gy + h * 0.35, cy];
      B.line(jt(foot, leg, r.seed + 3, 0.4, 0.08), 0.03, 1.3 * k);
      if (k >= 1) B.dot(leg, 0.12 * K.k.uKImpact.v, 1.5);
      this.sparks(foot, r.seed, k, 4, 0.35);
    }
    lights?.add(cx, this.heightAt(cx, cy) + 0.4, cy, 0xb8a8ff, (stab ? 6 : 2.5) * k, stab ? 4 : 2.5);
  }

  private scorchAt(i: number, x: number, y: number, r: number, age: number, seed: number, strength = 1): void {
    const s = this.scorch[i];
    if (!s) return;
    s.mesh.visible = true;
    s.u.uC.value.set(x, y); s.u.uR.value = r; s.u.uAge.value = age; s.u.uRot.value = hash(seed) * 6.28; s.u.uStrength.value = strength;
    const key = `${x},${y},${r}`;
    if (s.mesh.userData.at !== key) { s.mesh.userData.at = key; s.cover({ x0: x - r * 1.25, z0: y - r * 1.25, x1: x + r * 1.25, z1: y + r * 1.25 }); }
  }

  dispose(): void { this.bolts.dispose(); for (const s of this.scorch) { s.mesh.geometry.dispose(); s.material.dispose(); } for (const c of this.carried.values()) c.dispose(); }
}
