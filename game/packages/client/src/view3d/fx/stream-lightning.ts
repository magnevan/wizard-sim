/**
 * The Shard stream carrying Lightning (stream-extra.ts; concept stream-extras-1.jpg, panel 2): the shards stay Ice's, and
 * where one strikes a body the sim's chain zap jumps on to the nearest other body within SHAPES.arcJump. Drawn with
 * Lightning's own bolt (lightning.ts boltStrands and BoltBatch, its white core in violet glow), short and snappy:
 *
 * - **The hop**: each zap a bolt from the struck body to the next, a main channel with near-parallel strands beside it
 *   (one always, more with runes), splits and forks as the held arc's; it strikes bright for a moment, then fades fast,
 *   leaving a little ionised haze on its path. A star of sparks where it meets the next body.
 * - **The struck spot**: a small crackle (a flash and a few short sparks) where a shard hits a body, hop or no hop.
 * - **A ground landing**: a tiny spark, nothing more (it hits nobody).
 * - **In flight**: now and then a hair-thin crackle licking along a shard.
 *
 * Everything is a pure function of the records and the clock (every shape rolled from its seed, never moving).
 * Knobs: 3d.stream.lightning.
 */
import * as THREE from 'three';
import { SHAPES } from '@wizard-sim/sim';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import { BoltBatch, boltStrands, channel, fadeOf, jt, surface } from './lightning';
import { knobUniforms } from './knobs3d';
import type { StreamExtra, StreamLand, StreamShard, StreamZap } from './stream-extra';
import { hash, type V3 } from './math';

/** A body's middle, where a hop leaves and lands (lightning.ts HIT_H). */
const HIT_H = 1.15;
/** The chain's reach (u): every hop is drawn with the kinks of one this long. */
const ARC_JUMP = SHAPES.arcJump;

const K = knobUniforms('3d.stream.lightning', {
  uKFade: [0.11, { min: 0.05, max: 1, step: 0.01, help: 'seconds a hop\'s bolt takes to fade (shorter = snappier)' }],
  uKHold: [0.035, { min: 0, max: 0.2, step: 0.005, help: 'seconds a hop stays at full brightness as it strikes' }],
  uKGap: [0.22, { min: 0.05, max: 0.6, step: 0.01, help: 'seconds between strikes on one connection at most (a steady stream flickers instead of holding a band)' }],
  uKStrands: [2, { min: 0, max: 3, help: 'the parallel strands beside each hop (more with runes): 0 none' }],
  uKCrackle: [1, { min: 0, max: 2, help: 'the crackle where a shard strikes a body (size and brightness)' }],
  uKSpark: [0.5, { min: 0, max: 2, help: 'the tiny spark where a shard lands on the ground (0: none)' }],
  uKFlight: [0, { min: 0, max: 2, help: 'a faint crackle licking along shards in flight (0: none; unseen at game distance)' }],
  uKArch: [1.5, { min: 0, max: 4, help: 'how far a hop bows up over the bodies in its middle (0: straight)' }],
  uKWidth: [1.3, { min: 0.5, max: 3, help: 'a hop\'s width against Lightning\'s own bolt of the same runes (wider reads at game distance)' }],
  uKReach: [0.55, { min: 0.2, max: 1.5, help: 'how far the hops\' violet glow reaches past their white core, against Lightning\'s own (lower = crisper lines)' }],
  uKHaze: [0, { min: 0, max: 2, help: 'the ionised haze a hop leaves on its path (off: on short hops it smears into a band)' }],});

export class StreamLightning implements StreamExtra {
  readonly group = new THREE.Group();
  readonly linger = 1;
  private bolts = new BoltBatch();
  /** Draw the hops here (the first take); off: lightning.ts draws them as its own chain hops (streamHops), this file the rest. */
  ownHops = false;

  constructor(readonly heightAt: HeightAt) {
    this.group.name = 'stream.lightning';
    this.bolts.mesh.name = 'stream.lightning.bolts';   // ?fxoff= (view3d/fx-off.ts)
    // this batch's own glow reach (Lightning's ×uKReach): a short hop's glow on bright paving otherwise swamps its core
    const u = (this.bolts.mesh.material as THREE.ShaderMaterial).uniforms, base = u.uKSpread;
    u.uKSpread = { get value() { return base.value * K.k.uKReach.v; }, set value(_v: number) { /* the knobs own it */ } };
    this.group.add(this.bolts.mesh);
  }

  private line(pts: V3[], half: number, i: number): void { this.bolts.line(pts, half, i); }
  private seg(p: V3, q: V3, half: number, i: number): void { this.bolts.seg(p, q, half, i); }

  update(t: number, lands: readonly StreamLand[], zaps: readonly StreamZap[], shards: readonly StreamShard[], lights: SpellLights | null): void {
    const B = this.bolts, g = (x: number, z: number): number => this.heightAt(x, z);
    const fade = K.k.uKFade.v, hold = K.k.uKHold.v;
    B.begin();
    // one bolt per connection at a time, and at most one strike per `gap` s on it (the first zap of each beat of the
    // clock): a steady stream's hops would otherwise overlap into a band that never goes dark; each strike flashes and dies
    const gap = K.k.uKGap.v, first = new Set<string>(), newest = new Map<string, StreamZap>();
    for (const z of zaps) {
      if (z.t > t) continue;
      const key = `${z.from}:${Math.round(z.x2 * 2)}:${Math.round(z.z2 * 2)}`, beat = `${key}:${Math.floor(z.t / gap)}`;
      if (first.has(beat)) continue;
      first.add(beat);
      const o = newest.get(key);
      if (!o || z.t >= o.t) newest.set(key, z);
    }
    for (const z of this.ownHops ? newest.values() : []) {
      const age = t - z.t;
      const k = fadeOf(age, fade, hold), seed = z.seed * 1.7 + 11;
      // the runes of the shard that struck (the zap's tick, a body hit)
      let n = 1;
      for (const l of lands) if (l.tick === z.tick && l.hit >= 0) n = Math.max(n, l.n);
      const A: V3 = [z.x, g(z.x, z.z) + HIT_H, z.z], Bp: V3 = [z.x2, g(z.x2, z.z2) + HIT_H, z.z2];
      const a = surface(A, Bp, 0.35), b = surface(Bp, A, 0.35);
      if (k > 0) {
        this.hop(a, b, n, seed, k);
        if (k >= 1) { B.dot(b, 0.05, 1.5); B.dot(a, 0.04, 1.3); }   // the strike: a flash on both bodies
        this.sparks(b, seed + 5, k, 4, 0.3);
        lights?.add(b[0], b[1] + 0.2, b[2], 0xb8a8ff, (k >= 1 ? 9 : 4) * k, 5);
      }
      // the ionised air it leaves on its path, outliving the bolt a little
      const hl = 0.3, hz = K.k.uKHaze.v;
      if (hz > 0 && age < hl) {
        const f = 1 - age / hl, len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        B.line(this.arch(channel(a, b, seed, Math.max(4, Math.round(len * 1.5)), 0.1), a, b), -0.2, 0.5 * hz * f * Math.min(1, age / 0.06 + 0.3));
      }
    }
    for (const l of lands) {
      const age = t - l.t;
      if (age < 0) continue;
      const p: V3 = [l.x, Math.max(l.h, l.g + 0.05), l.z], seed = l.seed * 3.1 + 7;
      if (l.hit >= 0) {
        // the struck spot: a flash and a few short sparks thrown back off the body
        const c = K.k.uKCrackle.v, k = fadeOf(age, 0.22, 0.04);
        if (c > 0 && k > 0) {
          if (k >= 1) B.dot(p, 0.035 * c, 1.4);
          this.sparks(p, seed, k * Math.min(1, c), 3 + Math.min(l.n, 3), 0.28 * c, [-l.dx, -l.dz]);
        }
      } else {
        // a ground landing: a tiny spark, nothing more
        const s = K.k.uKSpark.v, k = fadeOf(age, 0.12, 0.03);
        if (s > 0 && k > 0) { B.dot(p, 0.05 * s, 1.2 * k); this.sparks(p, seed, k * 0.7, 2, 0.14 * s); }
      }
    }
    // in flight: a hair-thin crackle along the shard now and then, a new shape 14 times a second
    const fl = K.k.uKFlight.v;
    if (fl > 0) for (const s of shards) {
      const beat = Math.floor(t * 14), h = s.seed * 1.37 + beat * 7.7;
      if (s.age < 0.05 || hash(h) > 0.45) continue;
      const sp = Math.hypot(s.vx, s.vz) || 1, ux = s.vx / sp, uz = s.vz / sp, back = 0.15 + 0.25 * hash(h + 1), side = (hash(h + 2) - 0.5) * 0.2;
      const p: V3 = [s.x, s.h, s.z], q: V3 = [s.x - ux * back - uz * side, s.h + (hash(h + 3) - 0.5) * 0.15, s.z - uz * back + ux * side];
      B.line(jt(p, q, h, 0.35, 0.06), 0.012, 0.55 * fl);
    }
    B.end();
  }

  /** One hop: Lightning's own bolt (boltStrands as a held arc's, so splits and forks), with near-parallel strands beside it. */
  private hop(a: V3, b: V3, n: number, seed: number, k: number): void {
    const strike = k >= 1 ? 1.5 : 1, W = K.k.uKWidth.v;
    // Lightning's bolt drawn at the scale of a full jump (SHAPES.arcJump) and shrunk onto this hop, so a short hop keeps a
    // long one's kinks and forks instead of running nearly straight
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), S = Math.max(1, ARC_JUMP / Math.max(len, 0.1));
    const big: V3 = [a[0] + (b[0] - a[0]) * S, a[1] + (b[1] - a[1]) * S, a[2] + (b[2] - a[2]) * S];
    const strands = boltStrands(a, big, Math.min(4, n + 1), seed, true, this.heightAt);
    // along the hop by S, across it only by √S, so its kinks stay wider than its glow
    const d: V3 = len > 1e-4 ? [(b[0] - a[0]) / len, (b[1] - a[1]) / len, (b[2] - a[2]) / len] : [1, 0, 0], q = 1 / Math.sqrt(S);
    const shrink = (p: V3): V3 => {
      const v0 = p[0] - a[0], v1 = p[1] - a[1], v2 = p[2] - a[2], al = v0 * d[0] + v1 * d[1] + v2 * d[2];
      return [a[0] + d[0] * al / S + (v0 - d[0] * al) * q, a[1] + d[1] * al / S + (v1 - d[1] * al) * q, a[2] + d[2] * al / S + (v2 - d[2] * al) * q];
    };
    for (const s of strands) {
      if (s.kind === 'tendril') continue;
      s.pts = this.arch(s.pts.map(shrink), a, b);
      if (s.kind === 'main') { this.line(s.pts, s.half * W * (k >= 1 ? 1.3 : 1), s.i * k * strike); continue; }
      const ik = s.squared ? k * k : k;
      if (s.taper) for (let m = 0; m < s.pts.length - 1; m++) this.seg(s.pts[m], s.pts[m + 1], s.half * W * (1 - m / (s.pts.length - 1)) + 0.004, s.i * ik);
      else this.line(s.pts, s.half * W, s.i * ik);
    }
    // the parallel strands: one always (more with the knob and runes), running beside the channel, pinched at its ends
    const want = Math.round(K.k.uKStrands.v * (1 + (n >= 3 ? 1 : 0))) - strands.filter((s) => s.kind === 'twin').length;
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, px = -dz / l, pz = dx / l, half = strands[0].half;
    for (let j = 0; j < want; j++) {
      const h = seed + j * 23.9 + 900, off = (j % 2 ? -1 : 1) * (hash(h) < 0.5 ? -1 : 1) * (0.1 + 0.14 * hash(h + 1));
      const pts = channel(a, big, h, Math.max(4, Math.round(l * S * 1.5)), 0.1).map(shrink);
      const sp = pts.map((p, i) => { const s = i / (pts.length - 1), e = Math.min(1, s / 0.18, (1 - s) / 0.18) * off; return [p[0] + px * e, p[1] + 0.04 * e, p[2] + pz * e] as V3; });
      this.line(this.arch(sp, a, b), half * W * (0.6 + 0.25 * hash(h + 2)), (0.6 + 0.3 * hash(h + 3)) * k);
    }
  }

  /** The hop bowed up over the bodies between its ends (by its share along a to b), so the models don't hide its middle. */
  private arch(pts: V3[], a: V3, b: V3): V3[] {
    const dx = b[0] - a[0], dz = b[2] - a[2], l2 = dx * dx + dz * dz || 1, up = K.k.uKArch.v * Math.min(0.6, 0.22 * Math.sqrt(l2));
    return pts.map((p) => { const s = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / l2)); return [p[0], p[1] + up * Math.sin(Math.PI * s), p[2]] as V3; });
  }

  /** A star of short jagged sparks at p (thrown mostly toward `toward`, an x/z heading, if given), with a spark at the contact. */
  private sparks(p: V3, seed: number, k: number, m: number, len: number, toward?: [number, number]): void {
    if (k <= 0) return;
    for (let j = 0; j < m; j++) {
      const h = seed * 1.3 + j * 7.7;
      let th = hash(h) * Math.PI * 2;
      if (toward) th = Math.atan2(toward[1], toward[0]) + (hash(h) - 0.5) * 2.4;
      const ph = (hash(h + 1) - 0.3) * 1.4, l = len * (0.5 + 0.5 * hash(h + 2));
      const q: V3 = [p[0] + Math.cos(th) * Math.cos(ph) * l, p[1] + Math.sin(ph) * l, p[2] + Math.sin(th) * Math.cos(ph) * l];
      this.bolts.line(jt(p, q, h, 0.3, 0.08), 0.02, 0.9 * k);
    }
    this.bolts.dot(p, 0.035, 1.4 * k);
  }

  reset(): void { this.bolts.begin(); this.bolts.end(); }
  dispose(): void { this.bolts.dispose(); }
}
