/**
 * The second extra on a beam (phase 2, beams with two carried elements; 2026-12-02). Under rule set C the most numerous
 * carried element sets the beam's look (beam-<el>.ts, kept as built); this draws the lesser one. The user, asked how it
 * should show: "Can we try both an accent and the real blend? I want to compare. We can start with just one combo". So
 * one knob, `3d.beam.mix`: 0 nothing (the lead's beam alone, as before), 1 the accent, 2 the blend.
 *
 * Built so far: Fire leading, Lightning lesser (arcane,fire,fire,lightning). The sim's beam doesn't chain (#51), so
 * Lightning's part is its Shocked: it stuns what it holds.
 * - **Accent:** the Fire beam as kept, with hair-thin violet-white filaments crawling short stretches over the jet's
 *   surface, struck as still frames that flash and fade (Lightning's motion), and small arcs over the struck body.
 * - **Blend:** one material that is both: a jagged white-violet rail struck through the jet's core in place of its
 *   white-hot thread, the flames violet at their roots before they burn orange (beam-fire.ts `uBlend`), and the same arcs
 *   over the body.
 * Both use Lightning's own bolts (beam-lightning.ts), so the lesser element keeps its card.
 */
import * as THREE from 'three';
import { BEAM_EL, type BeamFrame } from './beam-core';
import { BODY, Bolts, across, add, channel, fadeOf, hash, latest, norm, type V3 } from './beam-lightning';
import { knobUniforms } from './knobs3d';

const K = knobUniforms('3d.beam', {
  uKMix: [1, { min: 0, max: 2, step: 1, help: 'the lesser carried element on a beam: 0 not shown, 1 an accent over the lead\'s beam, 2 a blend into it (built: Fire leading, Lightning lesser)' }],
});

/** The mix mode drawn for a beam wearing `el` and carrying `el2` as its lesser extra: 0 none, 1 accent, 2 blend. */
export function mixOf(el: number, el2: number): number {
  if (!(el === BEAM_EL.fire && el2 === BEAM_EL.lightning)) return 0;
  return Math.round(K.k.uKMix.v);
}

/** The lesser element's own drawing beside the lead's look, once per beam slot. */
export class MixParts {
  readonly group = new THREE.Group();
  private B = new Bolts();
  constructor(private seed: number) {
    this.B.mesh.name = 'arcane.mix.bolts';
    this.group.add(this.B.mesh);
  }

  update(f: BeamFrame): void {
    const B = this.B, t = f.age, len = f.len, mode = f.mix;
    B.begin();
    B.hazeT.value = t;
    this.group.visible = mode > 0;
    if (mode <= 0 || len < 0.3 || (f.on <= 0 && f.after >= 0.5)) { B.end(); return; }
    const A: V3 = [f.a.x, f.a.y, f.a.z], E: V3 = [f.b.x, f.b.y, f.b.z];
    const d: V3 = norm([E[0] - A[0], E[1] - A[1], E[2] - A[2]]), [u, v] = across(d);
    const at = (s: number): V3 => add(A, d, s);
    // the Fire jet's radius about here (beam-fire.ts radiusAt: 0.2 + 0.025n, narrower at the nozzle)
    const R = (0.2 + 0.025 * f.n) * 0.9;
    const k2 = 0.6 + 0.4 * Math.min(1, f.share2 * 2);   // more Lightning runes, a little more of it
    const on = f.on * (f.grow >= 1 ? 1 : f.grow), end = Infinity;
    const from = 0.12;   // after the fire has landed

    if (mode === 1) {
      // the accent: filaments crawling over the jet's surface, each a short stretch struck at once and fading
      for (let j = 0; j < 3; j++) {
        const L = latest(t, 6, 141 + j * 11, 0.3, end, from);
        if (!L) continue;
        const sd = L.n * 9.7 + j * 173 + this.seed, k = fadeOf(t - L.born, 0.22, 0.04, 0.45, 0.07);
        const s0 = (0.1 + 0.75 * hash(sd)) * len, sl = 0.8 + 1.4 * hash(sd + 1), th = hash(sd + 2) * 6.2832;
        const segs = 6 + Math.floor(sl * 3), pts: V3[] = [];
        for (let i = 0; i <= segs; i++) {
          const s = Math.min(len, s0 + sl * (i / segs)), w = th + (hash(sd + 10 + i) - 0.5) * 0.9;
          pts.push(add(add(at(s), u, Math.cos(w) * R), v, Math.sin(w) * R * 0.8 + 0.02));
        }
        B.line(pts, 0.014, 0.85 * k * on * k2);
      }
    } else {
      // the blend: a jagged white-violet rail struck through the core, re-struck as still frames
      const L = latest(t, 9, 151, 0.05, end, 0.02);
      if (L) {
        const sd = L.n * 7.1 + this.seed, k = fadeOf(t - L.born, 0.2, 0.06, 0.6, 0.06);
        const pts = channel(at(0.15), E, sd, Math.max(8, Math.round(len * 3)), R * 0.35, 0.6);
        B.line(pts, 0.02 + 0.003 * f.n, 0.8 * Math.max(0.45, k) * on);
      }
    }

    // the hit: a few small arcs over the struck body, Lightning's Shocked
    if (f.hit && f.hitOn > 0) {
      const ho = f.hitOn, gy = f.groundY, C: V3 = [E[0] + d[0] * BODY.past, gy, E[2] + d[2] * BODY.past];
      const base = Math.atan2(-d[2], -d[0]);
      const onBody = (th: number, y: number, out = 1): V3 => [C[0] + Math.cos(th) * BODY.r * out, gy + y, C[2] + Math.sin(th) * BODY.r * out];
      const arcs = mode === 1 ? 2 : 3;
      for (let j = 0; j < arcs; j++) {
        const L = latest(t, 5, 161 + j * 3, 0.2, end, from);
        if (!L) continue;
        const sd = L.n * 17 + j * 113 + this.seed, k = fadeOf(t - L.born, 0.3, 0.05, 0.5, 0.1);
        const th = base + (hash(sd + 1) - 0.5) * 3.2, p = onBody(th, BODY.h * (0.35 + 0.55 * hash(sd + 2)), 1.08);
        const q = j === 2 ? onBody(th + (hash(sd + 3) - 0.5) * 1.2, 0.02, 1.5) : onBody(th + (hash(sd + 3) - 0.5) * 2.4, BODY.h * (0.2 + 0.7 * hash(sd + 5)), 1.08);
        B.line(channel(p, q, sd, 5, 0.08, 1), 0.017, 0.85 * k * ho * k2);
      }
    }
    B.end();
  }

  dispose(): void { this.B.dispose(); }
}
