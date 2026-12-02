/**
 * The second extra on a beam (phase 2, beams with two carried elements; 2026-12-02). Under rule set C the most numerous
 * carried element sets the beam's look (beam-<el>.ts, kept as built); this draws the lesser one. The user, asked how it
 * should show: "Can we try both an accent and the real blend? I want to compare. We can start with just one combo". So
 * one knob, `3d.beam.mix`: 0 nothing (the lead's beam alone, as before), 1 the accent, 2 the blend. On combo-7 the
 * user: "neither of these quite hit the spot... the accent version is too faint, but the blend doesn't feel like the right
 * way of mixing", then "arcs traveling along the flame, maybe arcing to the floor and air sounds good".
 *
 * Built so far: Fire leading, Lightning lesser (arcane,fire,fire,lightning). The sim's beam doesn't chain (#51), so
 * Lightning's part is its Shocked: it stuns what it holds.
 * - **Accent, the live wire** (combo-8; combo-7's faint filaments replaced): the Fire beam as kept, with crawls of short
 *   bolts hopping along the jet's surface from the staff out, each hop struck in place and fading (Lightning's motion),
 *   stepping round the jet as they go; forks leaping off to the floor or into the air; arcs over the struck body.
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
  uKMix: [1, { min: 0, max: 2, step: 1, help: 'the lesser carried element on a beam: 0 not shown, 1 the live wire (arcs crawling along the jet, leaping to the floor and air; combo-8), 2 the blend (combo-7, not liked) (built: Fire leading, Lightning lesser)' }],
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
      // the live wire (combo-8; the user on combo-7's faint filaments: "arcs traveling along the flame, maybe arcing to the
      // floor and air sounds good"): crawls of short bolts hopping along the jet's surface from the staff out, each hop
      // struck in place and fading (Lightning's motion), stepping round the jet as they go (a loose wind, not a coil);
      // now and then a fork leaps off a hop to the floor or into the air
      const V = 12, hopL = 0.55, rate = 3.2 + 1.0 * f.n2, life = len / V + 0.25, hopLife = 0.2;
      const gy = f.groundY;
      for (let c = Math.floor((t - life) * rate) - 1; c <= Math.floor(t * rate) + 1; c++) {
        const cs = c * 3.71 + this.seed, born = (c + 0.7 * (hash(cs) - 0.5)) / rate;
        if (born > t || born < from || born <= t - life || f.on <= 0) continue;
        const th0 = hash(cs + 1) * 6.2832, turn = (hash(cs + 2) < 0.5 ? -1 : 1) * (0.5 + 0.6 * hash(cs + 3));
        const s0 = 0.2 + 0.5 * hash(cs + 4);
        // the joints: each a point on the jet's surface; hop i runs joint i to i+1 and is struck as the crawl reaches it
        const joint = (i: number): V3 => {
          const w = th0 + turn * i + (hash(cs + 20 + i) - 0.5) * 0.5, r = R * (1.05 + 0.25 * hash(cs + 40 + i));
          return add(add(at(Math.min(len, s0 + i * hopL)), u, Math.cos(w) * r), v, Math.sin(w) * r * 0.85 + 0.03);
        };
        const hops = Math.ceil((len - s0) / hopL);
        for (let i = 0; i < hops; i++) {
          const hb = born + (i * hopL) / V, a = t - hb;
          if (a < 0 || a >= hopLife) continue;
          const k = fadeOf(a, hopLife, 0.04, 0.5, 0.05) * on * k2, hs = cs * 7.3 + i * 31;
          const p = joint(i), q = joint(i + 1);
          B.line(channel(p, q, hs, 3, 0.07, 1), 0.02, 1.0 * k);
          if (a < 0.04) B.dot(q, 0.035, 0.9 * k);
          // a leap: to the floor (a strike point there) or out into the air
          const lp = hash(hs + 5);
          if (lp < 0.22) {
            const ang = th0 + turn * i, out: V3 = [Math.cos(ang) * u[0], 0, Math.cos(ang) * u[2]];
            const fl: V3 = add([q[0], gy + 0.02, q[2]], norm(add(out, d, 0.4 * (hash(hs + 6) - 0.5))), 0.25 + 0.5 * hash(hs + 7));
            B.line(channel(q, fl, hs + 9, 4, 0.12, 1), 0.016, 0.95 * k);
            if (a < 0.05) B.dot(fl, 0.05, 0.8 * k);
          } else if (lp < 0.36) {
            const ang = th0 + turn * i, dir = norm(add(add(add([0, 0, 0], u, Math.cos(ang)), v, Math.sin(ang) + 0.4), d, 0.3));
            B.line(channel(q, add(q, dir, 0.35 + 0.4 * hash(hs + 8)), hs + 11, 3, 0.1, 1), 0.012, 0.8 * k);
          }
        }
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
      const arcs = 3;
      for (let j = 0; j < arcs; j++) {
        const L = latest(t, 5, 161 + j * 3, 0.2, end, from);
        if (!L) continue;
        const sd = L.n * 17 + j * 113 + this.seed, k = fadeOf(t - L.born, 0.3, 0.05, 0.5, 0.1);
        const th = base + (hash(sd + 1) - 0.5) * 3.2, p = onBody(th, BODY.h * (0.35 + 0.55 * hash(sd + 2)), 1.08);
        const q = j === 2 ? onBody(th + (hash(sd + 3) - 0.5) * 1.2, 0.02, 1.5) : onBody(th + (hash(sd + 3) - 0.5) * 2.4, BODY.h * (0.2 + 0.7 * hash(sd + 5)), 1.08);
        B.line(channel(p, q, sd, 5, 0.08, 1), mode === 1 ? 0.02 : 0.017, (mode === 1 ? 1.0 : 0.85) * k * ho * k2);
      }
    }
    B.end();
  }

  dispose(): void { this.B.dispose(); }
}
