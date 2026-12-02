/**
 * The second extra on a beam (phase 2, beams with two carried elements; 2026-12-02). Under rule set C the most numerous
 * carried element sets the beam's look (beam-<el>.ts, kept as built); this draws the lesser one. The approach the user
 * approved on combo-10 ("This approach looks good"): **the lesser element draws its own beam's signature parts, scaled by
 * its share of the runes** (the user: "the balance between elements in the spell should feel like it roughly matches the
 * rune, though in a 50/50 split it's ok that one side dominates a bit").
 *
 * - **Lightning lesser** (on Fire's or Cold's beam): the Lightning beam's near-parallel filaments beside the core, arches
 *   of struck bolts bowing out from the jet and travelling toward the target, leaps to the floor, a crown of arcs over
 *   the held body (combo-7 to combo-10: a faint accent and a blend were rejected; records
 *   docs/reference/spell-critiques/2026-12-02-codex-beam-fire-lightning.md). The sim's beam doesn't chain (#51).
 * - **Fire lesser** (on Lightning's beam): the Fire beam's burning gas (beam-fire.ts FireVolume) as a thinner, fainter
 *   sheath of flame round the rail, without its own white core (the rail is the core).
 * - **Cold lesser** (on Lightning's beam): the Cold beam's freezing vapour (beam-cold.ts ColdVolume) the same way.
 * One knob, `3d.beam.mix`: 0 the lead's beam alone, 1 the lesser element drawn (the default).
 */
import * as THREE from 'three';
import { BEAM_EL, type BeamFrame } from './beam-core';
import { ColdVolume } from './beam-cold';
import { FireVolume } from './beam-fire';
import { BODY, Bolts, across, add, channel, fadeOf, hash, latest, norm, type V3 } from './beam-lightning';
import { knobUniforms } from './knobs3d';

const K = knobUniforms('3d.beam', {
  uKMix: [1, { min: 0, max: 1, step: 1, help: 'the lesser carried element on a beam: 0 not shown, 1 drawn with its own beam\'s parts, scaled by its share of the runes (built: Fire or Cold leading with Lightning lesser, Lightning leading with Fire or Cold lesser)' }],
});

/** The pairs built, as `${lead}-${lesser}` (BEAM_EL). */
const BUILT = new Set([`${BEAM_EL.fire}-${BEAM_EL.lightning}`, `${BEAM_EL.cold}-${BEAM_EL.lightning}`, `${BEAM_EL.lightning}-${BEAM_EL.fire}`, `${BEAM_EL.lightning}-${BEAM_EL.cold}`]);

/** The mix drawn for a beam wearing `el` and carrying `el2` as its lesser extra: 0 none, 1 drawn. */
export function mixOf(el: number, el2: number): number {
  return BUILT.has(`${el}-${el2}`) ? Math.round(K.k.uKMix.v) : 0;
}

/** The lesser element's own drawing beside the lead's look, once per beam slot. */
export class MixParts {
  readonly group = new THREE.Group();
  private B = new Bolts();
  private fire = new FireVolume();
  private cold = new ColdVolume();
  constructor(private seed: number) {
    this.B.mesh.name = 'arcane.mix.bolts';
    this.fire.mesh.name = 'arcane.mix.fire';
    this.cold.mesh.name = 'arcane.mix.cold';
    // (drawn after the Lightning lead's sheath, order 4, which otherwise paints its violet haze over them)
    this.fire.mesh.renderOrder = 5; this.cold.mesh.renderOrder = 5;
    this.group.add(this.B.mesh, this.fire.mesh, this.cold.mesh);
  }

  /** One frame of the beam wearing `el` (BEAM_EL). */
  update(f: BeamFrame, el: number): void {
    const B = this.B, t = f.age, len = f.len, mode = f.mix;
    B.begin();
    B.hazeT.value = t;
    this.group.visible = mode > 0;
    // its amount by its share of the carried runes: 1 at an even split, 0.67 at two to one, 0.5 at three to one
    const amt = Math.min(1, f.share2 * 2), k2 = 0.6 + 0.4 * amt;
    // Fire or Cold lesser: its own beam's volume, thinner and fainter round the lead's rail
    const vol = mode > 0 && f.el2 === BEAM_EL.fire ? this.fire : mode > 0 && f.el2 === BEAM_EL.cold ? this.cold : null;
    for (const v of [this.fire, this.cold]) {
      if (v !== vol) { v.mesh.visible = false; continue; }
      v.update(f);
      // (its full width: a narrower jet is torn apart by its own edge noise; the share shows in its density and glow)
      v.u.uFaint.value = 0.5 + 0.5 * amt;
      // (part of its core's glow kept: along the jet most of what shows of the Fire and Cold beams is that glow, not the gas)
      v.u.uNoCore.value = 0.6 - 0.6 * amt;
    }
    if (vol || mode <= 0 || f.el2 !== BEAM_EL.lightning || len < 0.3 || (f.on <= 0 && f.after >= 0.5)) { B.end(); return; }
    const A: V3 = [f.a.x, f.a.y, f.a.z], E: V3 = [f.b.x, f.b.y, f.b.z];
    const d: V3 = norm([E[0] - A[0], E[1] - A[1], E[2] - A[2]]), [u, v] = across(d);
    const at = (s: number): V3 => add(A, d, s);
    // the lead jet's radius about here: Fire's (beam-fire.ts radiusAt: 0.2 + 0.025n, narrower at the nozzle) or Cold's
    // (beam-cold.ts: 0.17 + 0.02n, swelling to 1.25x)
    const R = el === BEAM_EL.cold ? (0.17 + 0.02 * f.n) * 1.05 : (0.2 + 0.025 * f.n) * 0.9;
    const on = f.on * (f.grow >= 1 ? 1 : f.grow), end = Infinity;
    const from = 0.12;   // after the lead has landed


    if (mode === 1) {
      // the live wire (combo-8; the user on combo-7's faint filaments: "arcs traveling along the flame, maybe arcing to the
      // floor and air sounds good"; then "the balance between elements in the spell should feel like it roughly matches the
      // rune"). After the concept (docs/reference/spell-concepts/beams/beam-fire-lightning-2.jpg) and three Codex judges
      // (a glow round the jet read as "a continuous parallel luminous rail"; hops hugging the flame as "an attached lower
      // rail"; then twice "Lightning lacks a sufficiently large, branching silhouette outside the flame"), the structure:
      // runs of ARCHES. Each arch leaves the flame, bows well out above, below or beside it and lands back on it 1.2 to 2.5 u
      // along, with forks off its crown; the arches of a run strike one after another toward the target (the travel), each
      // struck in place and fading (Lightning's motion). Some forks leap to the floor, with a strike point there. How many
      // runs follows the runes: Lightning's over Fire's, so an even split has twice two to one's.
      const ratio = Math.min(1.2, f.share2 / Math.max(0.2, 1 - f.share2));
      const rate = 1.5 + 9 * ratio, arcLife = 0.26, gap = 0.07, perRun = 3, life = perRun * gap + arcLife + 0.05;
      const gy = f.groundY, core = 0.02 + 0.006 * amt;
      // the filaments (the user on combo-9: "the pure lightning beam has near parallel lightning rays to accent the core,
      // but the fire/lightning ray is not utilizing that at all"): the Lightning beam's own sheath filaments
      // (beam-lightning.ts sheath()), each running most of the jet's length near-parallel to its core at about the flame's
      // radius, struck anew several times a second as still frames; more with more Lightning
      const fils = 1 + Math.round(3 * Math.min(1, ratio));
      const prof = (s: number): number => Math.pow(Math.max(0, Math.sin(Math.PI * s)), 0.6);
      for (let j = 0; j < fils; j++) {
        const L = latest(t, 7, 261 + j * 7, 0.05, end, from);
        if (!L || f.on <= 0) continue;
        const sd = L.n * 11.3 + j * 211 + this.seed, k = fadeOf(t - L.born, 0.35, 0.05, 0.5, 0.1) * on;
        const s0 = 0.03 + 0.12 * hash(sd), s1 = 0.84 + 0.14 * hash(sd + 1);
        const sideK = (j % 2 === 0 ? 1 : -1) * (0.75 + 0.45 * hash(sd + 2)), up = (hash(sd + 3) - 0.5) * 0.9;
        const segs = Math.max(8, Math.round(len * 5)), pts: V3[] = [];
        for (let i = 0; i <= segs; i++) {
          const s = s0 + (s1 - s0) * (i / segs), w = R * prof(s), h = sd * 3.1 + i * 7.7, mid = i > 0 && i < segs;
          pts.push(add(add(at(s * len), u, sideK * w * (mid ? 0.8 + 0.45 * hash(h) : 0.3)), v, up * w * (mid ? 1 : 0)));
        }
        B.line(pts, 0.013 + 0.004 * amt, 1.0 * k);
      }
      for (let c = Math.floor((t - life) * rate) - 1; c <= Math.floor(t * rate) + 1; c++) {
        const cs = c * 3.71 + this.seed, born = (c + 0.7 * (hash(cs) - 0.5)) / rate;
        if (born > t || born < from || born <= t - life || f.on <= 0) continue;
        let s = 0.15 + Math.max(0, len - 2.5) * hash(cs + 4);
        for (let i = 0; i < perRun && s < len - 0.4; i++) {
          const hs = cs * 7.3 + i * 31, span = Math.min(len - s, 1.2 + 1.3 * hash(hs + 1));
          const a = t - (born + i * gap), s1 = s + span;
          s = s1;
          if (a < 0 || a >= arcLife) continue;
          const k = fadeOf(a, arcLife, 0.05, 0.55, 0.06) * on;
          // which way it bows: mostly above or below the flame (what reads from the game camera), sometimes beside it
          const side = hash(hs + 2), ang = side < 0.4 ? 1.57 : side < 0.8 ? -1.2 : (hash(hs + 3) < 0.5 ? 0 : 3.14);
          const out = add(add([0, 0, 0], u, Math.cos(ang)), v, Math.sin(ang));
          const h = 0.35 + 0.45 * hash(hs + 4) * (0.6 + 0.4 * amt);
          const p0 = add(at(s1 - span), out, R * 0.9), p2 = add(at(s1), out, R * 0.9);
          const mid = add(at(s1 - span * (0.4 + 0.2 * hash(hs + 5))), out, R + h);
          const arch = [...channel(p0, mid, hs + 6, 6, 0.16, 1), ...channel(mid, p2, hs + 7, 6, 0.16, 1).slice(1)];
          B.line(arch, core, 1.3 * k);
          B.haze(arch, 0.09 + 0.06 * amt, (0.2 + 0.25 * amt) * k);
          if (a < 0.05) { B.dot(p0, 0.04, 0.9 * k); B.dot(p2, 0.04, 0.9 * k); }
          // forks off the crown, ending in the air
          const forks = 1 + (hash(hs + 8) < 0.4 + 0.4 * amt ? 1 : 0);
          for (let w = 0; w < forks; w++) {
            const m = arch[2 + Math.floor(hash(hs + 50 + w) * (arch.length - 4))];
            const tdir = norm(add(add(out, d, (hash(hs + 52 + w) - 0.5) * 1.6), u, (hash(hs + 54 + w) - 0.5) * 0.8));
            const fp = channel(m, add(m, tdir, 0.25 + 0.35 * hash(hs + 56 + w)), hs + 58 + w, 3, 0.07, 1);
            B.line(fp, core * 0.6, 0.85 * k);
          }
          // a leap to the floor from the crown, with a strike point
          if (hash(hs + 9) < 0.18 + 0.2 * amt) {
            const fl: V3 = add([mid[0], gy + 0.02, mid[2]], u, (hash(hs + 10) - 0.5) * 0.8);
            B.line(channel(mid, fl, hs + 11, 4, 0.12, 1), core, 1.05 * k);
            if (a < 0.06) B.dot(fl, 0.08, 1.0 * k);
            B.dot(fl, -0.22, 0.4 * k);
          }
        }
      }
    }

    // the hit: a few small arcs over the struck body, Lightning's Shocked
    if (f.hit && f.hitOn > 0) {
      const ho = f.hitOn, gy = f.groundY, C: V3 = [E[0] + d[0] * BODY.past, gy, E[2] + d[2] * BODY.past];
      const base = Math.atan2(-d[2], -d[0]);
      const onBody = (th: number, y: number, out = 1): V3 => [C[0] + Math.cos(th) * BODY.r * out, gy + y, C[2] + Math.sin(th) * BODY.r * out];
      const arcs = mode === 1 ? 3 + Math.round(4 * amt) : 3;
      for (let j = 0; j < arcs; j++) {
        const L = latest(t, 5, 161 + j * 3, 0.2, end, from);
        if (!L) continue;
        const sd = L.n * 17 + j * 113 + this.seed, k = fadeOf(t - L.born, 0.3, 0.05, 0.5, 0.1);
        const th = base + (hash(sd + 1) - 0.5) * 3.2, p = onBody(th, BODY.h * (0.35 + 0.55 * hash(sd + 2)), 1.08);
        // (the live wire: a crown, some arcs reaching up over the head, the judge's "branching crown over the held goblin")
        const crown = mode === 1 && j % 3 === 1;
        const q = j % 3 === 2 ? onBody(th + (hash(sd + 3) - 0.5) * 1.2, 0.02, 1.5)
          : crown ? onBody(th + (hash(sd + 3) - 0.5) * 1.6, BODY.h * (1.2 + 0.35 * hash(sd + 5)), 0.6 + 0.8 * hash(sd + 6))
          : onBody(th + (hash(sd + 3) - 0.5) * 2.4, BODY.h * (0.2 + 0.7 * hash(sd + 5)), 1.08);
        B.line(channel(p, q, sd, 5, 0.08, 1), mode === 1 ? 0.024 : 0.017, (mode === 1 ? 1.05 : 0.85) * k * ho * k2);
      }
    }
    B.end();
  }

  dispose(): void { this.B.dispose(); this.fire.dispose(); this.cold.dispose(); }
}
