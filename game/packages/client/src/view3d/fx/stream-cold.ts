/**
 * The Shard stream carrying Cold (stream-extra.ts): each shard carries more chill into what it strikes, and nothing else
 * (Cold's mod adds no area to a stream shard). So the touch stays inside each shard's own small reach, quiet, Ice the
 * main material. Spec and rounds: docs/reference/spell-critiques/2026-12-03-stream-cold.md.
 *
 * - **Where a shard ends** (a body or the ground alike: the chill is the shard's own hit): a small puff of white frost,
 *   colder and denser than the ice's breath, that bursts out, washes on a little the way the shard flew and sinks
 *   toward the floor, gone inside a second; a few flakes drift down out of it.
 * - **In flight:** a short frosty wake behind each shard, whiter than the plain stream's breath.
 *
 * A pure function of the records and the clock.
 */
import * as THREE from 'three';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import type { StreamExtra, StreamLand, StreamShard, StreamZap } from './stream-extra';
import { hash, type V3 } from './lightning';
import { knobUniforms } from './knobs3d';
import { StreamBits } from './stream-bits';

const K = knobUniforms('3d.stream.cold', {
  uKPuff: [1, { min: 0, max: 3, help: 'puff: how big the frost puff where each shard ends grows — higher = wider (out to about one goblin radius at 1)' }],
  uKDensity: [1, { min: 0, max: 3, help: 'density: how thick and white that puff is — higher = more solid frost, 0 = none' }],
  uKWash: [1, { min: 0, max: 3, help: 'wash: how far the puff washes on the way the shard flew — higher = further' }],
  uKSink: [1, { min: 0, max: 3, help: 'sink: how fast the puff settles toward the floor — higher = sinks faster' }],
  uKFlakes: [1, { min: 0, max: 3, help: 'flakes: the few snow flakes drifting down out of each puff — higher = more, 0 = none' }],
  uKWake: [1, { min: 0, max: 3, help: 'wake: the frosty wake behind each shard in flight — higher = longer and whiter, 0 = none' }],
});

const C = { puff: 0, wake: 1, flake: 2 } as const;

const FRAG = /* glsl */ `
${K.glsl}
vec4 piece(PieceIn i) {
  if (i.kind < 0.5) {
    // a frost puff: a soft lumpy cloud, white with a cold blue in its shadow, its noise turning slowly (age)
    if (i.s >= 1.0) return vec4(0.0);
    vec2 uv = vec2(i.along, i.across) / i.hw;
    vec2 q = uv * 1.2 + i.seed * 0.37;
    q += (vec2(vnoise3(vec3(q * 1.4, i.age * 0.4 + 2.0)), vnoise3(vec3(q * 1.4 + 5.2, i.age * 0.4))) - 0.5) * 1.1;
    float n = fbm3(vec3(q * 1.7, i.age * 0.3 + i.seed));
    // a dense white heart (holds against pale stone), a broken cool-blue rim
    float m = (1.0 - smoothstep(0.4, 1.0, i.s)) * smoothstep(0.25, 0.6, n + 0.22 * (1.0 - i.s));
    float a = min(1.0, m * i.k * 0.95 * uKDensity);
    vec3 col = mix(vec3(0.55, 0.72, 0.95), vec3(1.08, 1.12, 1.16), smoothstep(0.3, 0.75, n + 0.25 * (1.0 - i.s)));
    return vec4(col * a, a);
  }
  if (i.kind < 1.5) {
    // a wake: a soft frosty streak, broken along its length, thinning to its tail (the p end)
    if (i.s >= 1.0) return vec4(0.0);
    float n = fbm3(vec3(i.u * 3.0 + i.seed, i.across / i.hw * 0.8, i.seed * 0.1));
    float m = (1.0 - smoothstep(0.25, 1.0, i.s)) * smoothstep(0.15, 0.5, n) * smoothstep(0.0, 0.4, i.u);
    float a = m * i.k * 0.85;
    return vec4(mix(vec3(0.7, 0.85, 1.0), vec3(1.05, 1.1, 1.15), i.u) * a, a);
  }
  // a flake: a tiny soft six-point glint
  if (i.s >= 1.0) return vec4(0.0);
  vec2 uv = vec2(i.along, i.across) / i.hw;
  float ang = atan(uv.y, uv.x) + i.seed, r = length(uv);
  float star = exp(-r * r * 6.0) + 0.5 * exp(-r * 3.0) * pow(abs(cos(ang * 3.0)), 8.0);
  float a = clamp(star, 0.0, 1.0) * i.k;
  return vec4(vec3(1.2, 1.3, 1.45) * a, a * 0.6);
}`;

const TAU = Math.PI * 2;

export class StreamCold implements StreamExtra {
  readonly group = new THREE.Group();
  readonly linger = 1.6;
  private B = new StreamBits(5000, FRAG, 'stream.cold', { ...K.u }, 5, 0.3);

  constructor(readonly heightAt: HeightAt) { this.group.name = 'stream.cold'; this.group.add(this.B.mesh); }

  update(t: number, lands: readonly StreamLand[], _zaps: readonly StreamZap[], shards: readonly StreamShard[], _lights: SpellLights | null): void {
    this.B.begin(t);
    const k = K.k;
    // the wake: a short frosty streak behind each shard, straight back along its flight
    const wk = k.uKWake.v;
    if (wk > 0) for (const s of shards) {
      const sp = Math.hypot(s.vx, s.vz) || 1, ux = s.vx / sp, uz = s.vz / sp, grow = Math.min(1, s.age / 0.15);
      const L = Math.min(1.2, sp * 0.03) * wk * grow, h0: V3 = [s.x - ux * 0.3, s.h - 0.02, s.z - uz * 0.3];   // behind the shard, never over it (the painted shard stays clear ice)
      this.B.seg([h0[0] - ux * L, s.h - 0.06, h0[2] - uz * L], h0, 0.09 + 0.012 * s.n, 0.6 * grow, s.seed, C.wake, 0, 0, 0);
    }
    // a landing within 0.6 u (or on the same body) and a fifth of a second of a full puff gets a faint echo, not another
    // full puff, so a dense stream keeps its target readable (lands come in time order; the chain of full puffs can in
    // rare cases shift when the oldest records drop, past the puffs' life)
    const full: StreamLand[] = [];
    for (const L of lands) {
      const i = t - L.t;
      let w = 1;
      // (by place, not by body: shards ending on the ground at a target's feet pile up just the same)
      while (full.length && L.t - full[0].t >= 0.2) full.shift();
      if (full.some((f) => (L.hit >= 0 && f.hit === L.hit) || Math.hypot(f.x - L.x, f.z - L.z) < 0.6)) w = 0.35; else full.push(L);
      if (i < 0 || i > 1.35) continue;
      this.puff(L, i, w);
    }
    this.B.end();
  }

  /** The frost puff where a shard ended: bursts out, washes on a little, sinks, gone inside a second. */
  private puff(L: StreamLand, i: number, w: number): void {
    const k = K.k, n = L.n, sd = L.seed, st = L.speed / 60;
    const cx = L.x + L.dx * st, cz = L.z + L.dz * st, g = this.heightAt(cx, cz);
    const life = (0.6 + 0.05 * Math.min(5, n)) * (w < 1 ? 0.7 : 1), q = i / life, size = k.uKPuff.v * (1 + 0.12 * (n - 1)) * (w < 1 ? 0.8 : 1);
    if (q < 1 && k.uKDensity.v > 0) {
      const m = w < 1 ? 2 : 3 + Math.min(2, n);
      for (let j = 0; j < m; j++) {
        const s2 = sd * 0.67 + j * 3.9, th = hash(s2) * TAU, off = 0.05 + 0.08 * hash(s2 + 1);
        // thrown out fast and stopped by the air: most of the wash in the first fifth of a second
        const wash = 0.25 * k.uKWash.v * (1 - Math.exp(-i / 0.12)) * (0.7 + 0.6 * hash(s2 + 2));
        const x = cx + Math.cos(th) * off * (0.5 + q) + L.dx * wash, z = cz + Math.sin(th) * off * (0.5 + q) + L.dz * wash;
        const y = Math.max(g + 0.12, L.h + (hash(s2 + 3) - 0.5) * 0.2 - 0.45 * k.uKSink.v * i * (0.7 + 0.5 * hash(s2 + 4)));
        const r = size * (0.14 + 0.22 * (1 - Math.exp(-i / 0.1)) + 0.05 * i) * (0.75 + 0.5 * hash(s2 + 5));
        const kk = w * Math.min(1, i / 0.03) * Math.pow(1 - q, 1.4) * (1 - 0.35 * hash(s2 + 6));
        const tl = 0.4 * wash * (0.4 + q);   // drawn out behind along the flight as it washes on: a plume, not a ball
        this.B.seg([x - L.dx * tl, y, z - L.dz * tl], [x, y, z], r, kk, s2, C.puff, i + hash(s2 + 7) * 3, 0, 0);
      }
    }
    // a few flakes drifting down out of it
    const fl = w < 1 ? 0 : Math.round((2 + Math.min(1, n - 1)) * k.uKFlakes.v);
    for (let j = 0; j < fl; j++) {
      const s2 = sd * 0.53 + j * 6.1, born = 0.1 + 0.2 * hash(s2), lf = 0.8 + 0.3 * hash(s2 + 1), a = i - born;
      if (a < 0 || a > lf) continue;
      const qq = a / lf, th = hash(s2 + 2) * TAU, d = 0.25 * hash(s2 + 3) * size;
      const x = cx + Math.cos(th) * d + L.dx * 0.2 * k.uKWash.v + 0.05 * Math.sin(a * 6 + s2), z = cz + Math.sin(th) * d + L.dz * 0.2 * k.uKWash.v;
      // snow falling after: slowly, from the top of the puff
      const y = Math.max(g + 0.03, L.h + 0.25 - 0.55 * a);
      this.B.seg([x, y, z], [x, y, z], 0.095, Math.sin(Math.PI * qq) * 0.9, s2, C.flake, 0, 0, 0);
    }
  }

  reset(): void { this.B.begin(0); this.B.end(); }
  dispose(): void { this.B.dispose(); }
}
