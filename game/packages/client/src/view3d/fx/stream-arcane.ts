/**
 * The Shard stream carrying Arcane (stream-extra.ts): Ice's shards, and each one that strikes a body bursts (sim:
 * SHAPES.burstRadius, at 0.4 of its hit, everyone round it but the body struck). Spec and rounds:
 * docs/reference/spell-critiques/2026-12-03-stream-arcane.md.
 *
 * - **A body struck:** many small snappy bursts, never one big one, and discrete magic, never gas: a white-hot point
 *   where the shard went in (70 ms), a broken rune-ring flickering open round it (130 ms), a few blades thrown out low,
 *   and a thin ring on the floor thrown out to exactly the burst's reach over a dark violet band and gone (under a fifth of a second), so who's in
 *   it reads; then two or three faint violet threads rising and gone (the aftermath).
 * - **The ground:** no burst there in the rules, so no area: a tiny magenta glint in the ice's glitter.
 * - **In flight:** a thin magenta tracer behind each shard and a pink glint now and then at its head.
 *
 * Arcane's palette (spell-look.md ## Arcane): magenta to white-hot, a dark violet rim. Pure function of the records and
 * the clock.
 */
import * as THREE from 'three';
import { SHAPES } from '@wizard-sim/sim';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import type { StreamExtra, StreamLand, StreamShard, StreamZap } from './stream-extra';
import { hash, type V3 } from './lightning';
import { knobUniforms } from './knobs3d';
import { StreamBits } from './stream-bits';

const K = knobUniforms('3d.stream.arcane', {
  uKPoint: [1, { min: 0, max: 3, help: 'point: the white-hot flash where a shard strikes a body — higher = bigger, brighter' }],
  uKRing: [1, { min: 0, max: 3, help: 'ring: the rune-ring flickering open round each struck point — higher = stronger, 0 = none' }],
  uKReach: [1, { min: 0, max: 3, help: 'reach: the thin floor ring thrown out to the burst\'s reach (1.4 u) — higher = brighter, 0 = none' }],
  uKBlades: [1, { min: 0, max: 3, help: 'blades: the blades of magic thrown out low inside the reach — higher = more and brighter' }],
  uKWisps: [1, { min: 0, max: 3, help: 'wisps: the faint violet threads left rising after a burst — higher = more, 0 = none' }],
  uKFlight: [1, { min: 0, max: 3, help: 'flight: the magenta tracer and glint on each shard in flight — higher = stronger, 0 = plain ice' }],
  uKGlint: [1, { min: 0, max: 3, help: 'glint: the tiny magenta glint where a shard ends on the ground (no burst there) — higher = brighter' }],
  uKLight: [1, { min: 0, max: 3, help: 'light: the violet light a burst throws on the floor — higher = brighter' }],
});

const G = { glow: 0, strand: 1, band: 2, spark: 3, dark: 4 } as const;

const FRAG = /* glsl */ `
vec3 arcRamp(float h) {
  h = clamp(h, 0.0, 1.0);
  vec3 c0 = vec3(2.5, 2.1, 2.7), c1 = vec3(1.8, 0.45, 2.0), c2 = vec3(1.0, 0.07, 1.2), c3 = vec3(0.48, 0.03, 0.6), c4 = vec3(0.14, 0.015, 0.18);
  if (h < 0.2) return mix(c0, c1, h / 0.2);
  if (h < 0.45) return mix(c1, c2, (h - 0.2) / 0.25);
  if (h < 0.72) return mix(c2, c3, (h - 0.45) / 0.27);
  return mix(c3, c4, (h - 0.72) / 0.28);
}
const vec3 RIM = vec3(0.16, 0.02, 0.2);
vec4 piece(PieceIn i) {
  float s = i.s;
  if (i.kind < 0.5) {
    // a glow: white-hot at its heart through magenta (heat), ex the share that covers
    if (s >= 1.0) return vec4(0.0);
    float g = max(0.0, (exp(-s * s * 4.0) - 0.02) / 0.98), core = exp(-s * s * 30.0);
    vec3 c = mix(arcRamp(i.heat), vec3(3.0, 2.7, 3.2), core) * g * i.k;
    return vec4(c, g * i.ex * i.k);
  }
  if (i.kind < 1.5) {
    // a strand: a white-hot core line (half-width ex) in magenta, its edge dark violet so it reads on stone
    if (s >= 1.0) return vec4(0.0);
    float r = s * i.hw, core = i.ex > 0.0 ? exp(-(r / i.ex) * (r / i.ex) * 1.8) : 0.0;
    float g = smoothstep(1.0, 0.6, s);
    vec3 col = mix(arcRamp(i.heat), RIM, smoothstep(0.5, 0.92, s));
    return vec4((col * g + arcRamp(max(0.0, i.heat - 0.35)) * core) * i.k, min(1.0, g * 0.9 + core * 0.4) * i.k);
  }
  if (i.kind < 2.5) {
    // a band on the floor: a crisp bright line on saturated magenta, dark violet each side
    float a0 = abs(i.across) / i.hw;
    if (a0 >= 1.0) return vec4(0.0);
    float line = exp(-a0 * a0 * 30.0), fill = 1.0 - smoothstep(0.4, 0.8, a0), dark = exp(-pow((a0 - 0.75) / 0.16, 2.0));
    vec3 col = mix(arcRamp(0.5), arcRamp(i.heat), line);
    col = mix(col, RIM, dark * (1.0 - line));
    float a = min(1.0, line * 0.95 + fill * 0.7 + dark * 0.6) * i.k;
    return vec4(col * a, a);
  }
  if (i.kind > 3.5) {
    // a dark violet band on the floor, covering: the reach ring's outer edge, so it reads on pale stone at game distance
    float a0 = abs(i.across) / i.hw;
    if (a0 >= 1.0) return vec4(0.0);
    float a = (1.0 - smoothstep(0.5, 1.0, a0)) * 0.7 * i.k;
    return vec4(RIM * 1.4 * a, a);
  }
  // a spark: a fine streak tapering to its root, brightest at its head (the q end)
  s = i.len > 1e-4 && i.along >= 0.0 && i.along <= i.len ? abs(i.across) / (i.hw * (0.3 + 0.7 * i.u)) : s;
  if (s >= 1.0) return vec4(0.0);
  float head = 0.3 + 0.7 * i.u * i.u, g = exp(-s * s * 5.0), rim = exp(-s * s * 2.0);
  return vec4((arcRamp(i.heat + 0.2 * (1.0 - i.u)) * g * 1.2 + RIM * (rim - g)) * head * i.k, rim * 0.8 * head * i.k);
}`;

const smooth = (e0: number, e1: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
/** Thrown out under drag: D far at T s, fast at once and slowing. */
const thrown = (a: number, D: number, k: number, T: number): number => D * (1 - Math.exp(-k * a)) / (1 - Math.exp(-k * T));
const TAU = Math.PI * 2;

export class StreamArcane implements StreamExtra {
  readonly group = new THREE.Group();
  readonly linger = 0.9;
  private B = new StreamBits(6000, FRAG, 'stream.arcane', { ...K.u }, 6, 0.15);

  constructor(readonly heightAt: HeightAt) { this.group.name = 'stream.arcane'; this.group.add(this.B.mesh); }

  update(t: number, lands: readonly StreamLand[], _zaps: readonly StreamZap[], shards: readonly StreamShard[], lights: SpellLights | null): void {
    this.B.begin(t);
    const k = K.k;
    // the shards in flight: a thin magenta tracer behind each, and a pink glint now and then at its head
    const fl = k.uKFlight.v;
    if (fl > 0) for (const s of shards) {
      const sp = Math.hypot(s.vx, s.vz) || 1, ux = s.vx / sp, uz = s.vz / sp, grow = Math.min(1, s.age / 0.1);
      // shorter than the shard's own streak, so Ice stays the material and the magenta reads as its rim
      const L = Math.min(0.4, sp * 0.014) * grow, h0: V3 = [s.x - ux * 0.12, s.h, s.z - uz * 0.12];
      this.B.seg([h0[0] - ux * L, s.h, h0[2] - uz * L], h0, 0.04 + 0.004 * s.n, 0.55 * fl * grow, s.seed, G.strand, 0, 0.5, 0.006);
      const ph = t * (7 + 5 * hash(s.seed)) + s.seed * 3.1, gl = Math.pow(0.5 + 0.5 * Math.sin(ph), 12);
      if (gl > 0.05) this.B.seg([s.x, s.h, s.z], [s.x, s.h, s.z], 0.1, gl * 0.7 * fl * grow, s.seed + 1, G.glow, 0, 0.25, 0);
    }
    let lit = 0;
    for (let li = lands.length - 1; li >= 0; li--) {
      const L = lands[li], i = t - L.t;
      if (i < 0) continue;
      // where the sim ended it: one step on from where it was last seen
      const st = L.speed / 60, cx = L.x + L.dx * st, cz = L.z + L.dz * st, g = this.heightAt(cx, cz);
      if (L.hit < 0) { this.glint(L, i, [cx, L.h, cz]); continue; }
      this.burst(L, i, cx, cz, g);
      if (lights && i < 0.09 && lit < 2 && k.uKLight.v > 0) { lights.add(cx, g + 0.6, cz, 0xe040ff, 2.2 * k.uKLight.v * (1 - i / 0.09), SHAPES.burstRadius * 1.3); lit++; }
    }
    this.B.end();
  }

  /** A shard ending on the ground: a tiny glint, no area (the rules burst only on a body). */
  private glint(L: StreamLand, i: number, p: V3): void {
    const kg = K.k.uKGlint.v;
    if (kg <= 0 || i > 0.06) return;
    const q = i / 0.06;
    this.B.seg(p, p, 0.09, (1 - q * q) * 0.8 * kg, L.seed, G.glow, 0, 0.3, 0);
  }

  /** A shard striking a body: the point, the rune-ring, the blades, the reach ring, the wisps. */
  private burst(L: StreamLand, i: number, cx: number, cz: number, g: number): void {
    const k = K.k, n = L.n, sd = L.seed, R = SHAPES.burstRadius, hp: V3 = [cx, L.h, cz];
    const fx = L.dx, fz = L.dz;
    // the white-hot point where it went in
    if (i < 0.07 && k.uKPoint.v > 0) {
      // held white for two frames, then gone through magenta
      const q = i / 0.07, k2 = q < 0.5 ? 1 : 1 - (q - 0.5) * 2;
      this.B.seg(hp, hp, (0.34 + 0.05 * n) * k.uKPoint.v * (1 + 0.4 * q), k2, sd, G.glow, 0, 0.05 + 0.5 * q, 0.6);
    }
    // the rune-ring: three broken arcs flickering open round the point, facing the camera, notched with rune ticks
    if (i < 0.13 && k.uKRing.v > 0) {
      const q = i / 0.13, rad = 0.2 + thrown(i, 0.32 + 0.04 * n, 30, 0.13), rot = hash(sd + 7) * TAU + i * 9;
      const flick = (Math.floor(i / 0.03 + hash(sd)) % 3 === 2 ? 0.55 : 1) * Math.pow(1 - q, 1.2) * k.uKRing.v;
      // the ring faces the game camera (camera3d.ts: behind +z, pitched down about 46°), a little in front of the body so
      // it isn't buried in it: a halo round the struck point
      const uy = 0.69, uz = -0.72, ox = 0, oy = 0.72 * 0.3, oz = 0.69 * 0.3;
      const at = (a: number, r: number): V3 => [cx + ox + Math.cos(a) * r, L.h + oy + Math.sin(a) * r * uy, cz + oz + Math.sin(a) * r * uz];
      for (let a3 = 0; a3 < 3; a3++) {
        const a0 = rot + a3 * TAU / 3, span = 1.5, M = 6;
        for (let s = 0; s < M; s++) {
          const p = at(a0 + span * s / M, rad), p2 = at(a0 + span * (s + 1) / M, rad);
          this.B.seg(p, p2, 0.12 * (1 - 0.4 * q) + 0.025, flick, sd + a3 * 10 + s, G.strand, 0, 0.42, 0.018);
        }
        // a rune tick across the arc
        const am = a0 + span * (0.3 + 0.4 * hash(sd + a3)), pi = at(am, rad - 0.07), po = at(am, rad + 0.08);
        this.B.seg(pi, po, 0.045, flick, sd + a3, G.strand, 0, 0.3, 0.014);
      }
    }
    // blades: thrown out low from the point, mostly on the way the shard flew, all inside the reach
    if (k.uKBlades.v > 0) {
      const m = Math.round((3 + n) * Math.min(2, k.uKBlades.v));
      for (let j = 0; j < m; j++) {
        const s2 = sd * 0.71 + j * 5.3, T = 0.13 + 0.07 * hash(s2), a = i - 0.01 * hash(s2 + 1);
        if (a < 0 || a > T) continue;
        const q = a / T, th = Math.atan2(fz, fx) + (hash(s2 + 2) - 0.5) * (j % 3 === 2 ? TAU : 2.2);
        const D = R * (0.55 + 0.4 * hash(s2 + 3)), tip = thrown(a, D, 22, T), root = tip * Math.pow(q, 0.6) * 0.7;
        const yT = g + 0.25 + 0.35 * hash(s2 + 4), yR = L.h + (yT - L.h) * 0.4, ux = Math.cos(th), uz = Math.sin(th);
        this.B.seg([cx + ux * root, yR, cz + uz * root], [cx + ux * tip, yT - 0.25 * q, cz + uz * tip], 0.065 + 0.01 * n, (1 - smooth(0.55, 1, q)) * Math.min(1.5, k.uKBlades.v), s2, G.spark, 0, 0.3 + 0.25 * q, 0);
      }
    }
    // the reach: a thin ring on the floor thrown out to exactly the burst's radius, broken, gone in a quarter second
    if (i < 0.18 && k.uKReach.v > 0) {
      const q = i / 0.18, D = thrown(Math.min(i, 0.07), R, 34, 0.07), M = 28;
      const kk = Math.pow(1 - q, 1.2) * k.uKReach.v, hw = 0.05 + 0.04 * (1 - q);
      for (let s = 0; s < M; s++) {
        if (hash(sd + s * 1.7) < 0.2) continue;
        const a0 = (s / M) * TAU, a1 = ((s + 1) / M) * TAU, kd = kk * (0.7 + 0.3 * hash(sd + s * 3.1)), Dd = D - 0.6 * hw;
        // a dark violet band under the line, its outer edge on the reach, so the ring reads on pale stone
        this.B.seg([cx + Math.cos(a0) * Dd, g + 0.035, cz + Math.sin(a0) * Dd], [cx + Math.cos(a1) * Dd, g + 0.035, cz + Math.sin(a1) * Dd], hw * 1.7, kd, sd + s, G.dark, 0, 0, 0, true);
        this.B.seg([cx + Math.cos(a0) * D, g + 0.04, cz + Math.sin(a0) * D], [cx + Math.cos(a1) * D, g + 0.04, cz + Math.sin(a1) * D], hw, kk * (0.7 + 0.3 * hash(sd + s * 3.1)), sd + s, G.band, 0, 0.3 + 0.25 * q, 0, true);
      }
    }
    // the aftermath: a few faint violet threads rising from round the point, thinning, gone well inside a second
    if (k.uKWisps.v > 0) {
      const m = Math.round(2 * k.uKWisps.v) + (n > 2 ? 1 : 0);
      for (let j = 0; j < m; j++) {
        const s2 = sd * 0.41 + j * 7.3, born = 0.1 + 0.15 * hash(s2), life = 0.5 + 0.2 * hash(s2 + 1), ag = i - born;
        if (ag < 0 || ag > life) continue;
        const q = ag / life, th = hash(s2 + 2) * TAU, d = 0.15 + 0.35 * hash(s2 + 3);
        const p: V3 = [cx + Math.cos(th) * d, L.h - 0.3 + 0.4 * hash(s2 + 4) + 0.35 * ag, cz + Math.sin(th) * d];
        const w = 0.06 * Math.sin(ag * 9 + s2);
        this.B.seg(p, [p[0] + w, p[1] + 0.22 + 0.15 * q, p[2]], 0.06, 0.85 * Math.sin(Math.PI * Math.min(1, q * 1.2)), s2, G.strand, 0, 0.55, 0.01);
      }
    }
  }

  reset(): void { this.B.begin(0); this.B.end(); }
  dispose(): void { this.B.dispose(); }
}
