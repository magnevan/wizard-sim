/**
 * A small cue at the caster that a partner sees too: a Binding back from its cooldown (EV.bindingBack) winks a violet
 * four-pointed star over the wizard's head, and a charge that has just filled (EV.chargeFull: the Arcane nova and burst,
 * the Rock, the heal-stone) flashes once, quickly, where the spell is held. A refused cast draws nothing here, whatever
 * its element: a 'dry' event is its sound and the flash on its HUD cap.
 * Records are keyed by tick (TickList), so a replayed step adds none twice and a rewind drops what it undid. Everything
 * is one mesh of camera-facing quads, rebuilt while a record lives. why: code/2026-12-21-cast-cues
 */
import * as THREE from 'three';
import { EL, EV, MAX_SEATS, type World } from '@wizard-sim/sim';
import { rockRadius } from './earth-sheets';
import type { SpellLights } from './lights';
import { QuadBatch, type RGB, type V3 } from './quad-batch';
import { palOf } from './standins';
import { TickList } from './tick-list';

/** Seconds the star lasts, and its height (u) over the floor: above the hat. */
const LIFE = 0.9, SPARK_H = 3.35;
/** Seconds the full charge's flash lasts. */
const FLASH = 0.22;
/** `full`: a full charge's flash: its element, and its runes if it is thrown from the hand (0: a nova or burst). */
interface Cue { tick: number; who: number; full?: { el: number; thrown: number } }
/** The flash's own colours: hot stone for Earth, whose brown reads as dust; for Arcane a magenta deep enough for pale stone. */
const EMBER: RGB = [1.25, 0.62, 0.12], MAGENTA: RGB = [0.95, 0.0, 0.62];
const VIOLET: RGB = [0.3, 0.02, 0.85], LILAC: RGB = [0.85, 0.35, 1.7];

/** Which way a quad is shaded. */
const STAR = 0, DOT = 1, POP = 2;
const SHADE = /* glsl */ `
void shade(vec2 p, float k, float seed, out float cover, out float light) {
  float r = length(p);
  if (k < ${STAR}.5) {
    // four needle rays off a small hot heart, a soft halo behind
    float rays = max(exp(-abs(p.x) * 26.0 - abs(p.y) * 1.6), exp(-abs(p.y) * 26.0 - abs(p.x) * 2.2)) * (1.0 - smoothstep(0.7, 1.0, r));
    float heart = exp(-r * r * 40.0), halo = exp(-r * r * 9.0) * 0.3;
    cover = min(1.0, rays + heart + halo);
    light = rays * 0.9 + heart * 1.6;
  } else if (k < ${DOT}.5) {
    cover = exp(-r * r * 6.0) * (1.0 - smoothstep(0.8, 1.0, r));
    light = exp(-r * r * 30.0);
  } else {
    // a flash bulb: a white heart in the spell's colour, a crisp ring leaving it (seed: how far out, 0..1)
    float ring = 1.4 * exp(-pow((r - 0.2 - 0.7 * seed) / 0.045, 2.0)) * (1.0 - seed);
    float fade = (1.0 - seed) * (1.0 - seed), heart = exp(-r * r * 26.0) * fade, body = exp(-r * r * 6.5) * (1.0 - smoothstep(0.8, 1.0, r)) * mix(fade, 1.0, 0.3);
    cover = min(1.0, body + ring);
    light = heart * 2.2 + ring * 0.4 + body * 0.08;
  }
}`;

const hash = (a: number, b: number): number => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

export class CastCues {
  readonly group = new THREE.Group();
  private readonly list = new TickList<Cue>((c) => c, (c) => (c.full ? FLASH : LIFE) + 0.1);
  private readonly quads = new QuadBatch(SHADE, 'cues', 6);

  constructor(private readonly heightAt: (x: number, z: number) => number) { this.group.add(this.quads.mesh); }

  afterStep(w: World): void {
    for (const e of w.events) {
      if (e.kind !== 'note' || (e.ev !== EV.bindingBack && e.ev !== EV.chargeFull)) continue;
      const full = e.ev === EV.chargeFull ? { el: e.el ?? 0, thrown: e.amount ?? 0 } : undefined;
      // no star over the fallen
      if (e.who < 0 || e.who >= MAX_SEATS || w.bodies.downed[e.who] || this.list.some((c) => c.tick === e.tick && c.who === e.who && !c.full === !full)) continue;
      this.list.push({ tick: e.tick, who: e.who, full });
    }
    if (this.list.length) this.list.prune(w.clock[0]);
  }

  rewind(tick: number): void { this.list.rewind(tick); }

  reset(): void { this.list.reset(); this.quads.mesh.visible = false; }

  /** Draw at time t (s, the sim clock); `castAt` is where a seat's spells leave its hands as drawn (sim x, height, sim y). */
  update(w: World, t: number, cam: THREE.Camera, bodyAt: (i: number) => [number, number], lights: SpellLights | null, castAt?: (i: number) => [number, number, number] | null): void {
    this.quads.begin(cam);
    for (const c of this.list.items) {
      const age = t - c.tick / 60;
      if (age < 0) continue;
      const [bx, by] = bodyAt(c.who);
      if (!c.full) { if (age < LIFE) this.back(c, age, bx, by, lights); continue; }
      if (age >= FLASH) continue;
      const ax = w.seats.aimX[c.who], ay = w.seats.aimY[c.who], L = Math.hypot(ax, ay) || 1, g = this.heightAt(bx, by);
      // round the rock at the staff (earth.ts's spot for a charging one), or at the hands
      const r = c.full.thrown ? rockRadius(c.full.thrown) : 0, d = r ? 0.55 + r : 0.45;
      const hands: V3 = [bx + (ax / L) * d, g + (r ? Math.max(1.1, r + 0.2) : 1.1), by + (ay / L) * d];
      const at = new THREE.Vector3(...((r ? null : castAt?.(c.who)) ?? hands));
      // on the near side, or the rock (or the caster's own back) hides it
      at.add(new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld).sub(at).setLength(r ? r * 1.15 : 1.1));
      this.flash(c.full.el, age, [at.x, at.y, at.z], r ? 1.0 + r : 1.5, lights);
    }
    this.quads.end();
  }

  /** The charge is full: one quick pop of light at `at`, white in the spell's colour, a ring leaving it. */
  private flash(el: number, age: number, at: V3, size: number, lights: SpellLights | null): void {
    const q = age / FLASH, a = (1 - q) ** 2 * Math.min(1, age / 0.012 + 0.4), color = el === EL.earth ? EMBER : el === EL.arcane ? MAGENTA : palOf(el).mid;
    this.quads.sprite({ at, w: size * (0.8 + 0.45 * q), color, a, kind: POP, seed: q });
    this.quads.sprite({ at, w: size * 1.35 * (1 - 0.4 * q), color, a, kind: STAR });
    lights?.add(at[0], at[1], at[2], new THREE.Color(...color), 2.2 * a * a, 5);
  }

  private back(c: Cue, age: number, bx: number, by: number, lights: SpellLights | null): void {
    const k = age / LIFE, Q = this.quads;
    // pops past its size, twinkles, then draws in to a point
    const pop = age < 0.14 ? 1.35 * (age / 0.14) : 1 + 0.35 * Math.max(0, 1 - (age - 0.14) / 0.12);
    const size = 1.25 * pop * (1 - clamp01((k - 0.45) / 0.55) ** 2) * (0.92 + 0.08 * Math.sin(age * 38));
    // over the hat, a little to the screen's right
    const h = this.heightAt(bx, by) + SPARK_H + age * 0.35;
    const at: V3 = [bx + Q.right.x * 0.55, h, by + Q.right.z * 0.55];
    const fade = 1 - clamp01((k - 0.75) / 0.25);
    Q.sprite({ at, w: size, color: VIOLET, a: fade, kind: STAR, rot: age * 0.5 });
    Q.sprite({ at, w: size * 0.6, color: VIOLET, a: fade, kind: DOT });   // a deep violet bloom, so it reads at the game's zoom on pale stone
    Q.sprite({ at, w: size * 0.35, color: LILAC, a: fade * 0.8, kind: STAR, rot: Math.PI / 4 });
    for (let i = 0; i < 5; i++) {
      const r = (n: number) => hash(c.tick + i * 31, c.who * 7 + n);
      const a = r(1) * Math.PI * 2, out = 0.25 + (0.6 + r(2) * 0.7) * (1 - (1 - clamp01(age / 0.5)) ** 2);
      const u = Math.cos(a) * out, v = Math.sin(a) * out * 0.8 - age * age * 0.9;
      Q.sprite({ at: Q.off(at, u, v), w: 0.13 * (1 - k) + 0.03, color: LILAC, a: 1 - k, kind: i % 2 ? DOT : STAR });
    }
    lights?.add(at[0], at[1], at[2], 0x9b4dff, 1.4 * fade * Math.min(1, age / 0.1), 4);
  }

  dispose(): void { this.quads.dispose(); }
}
