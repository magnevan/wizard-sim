/**
 * What a coat on Shield's force field is made of (force-field.ts draws the glass; each coat-<element>.ts is one coat):
 *
 *   - `glsl`: its layer in the glass itself, a function `vec4 <fn>(float k, float u, float y, float dC, float dFoot,
 *     float dEdge, float s)` returning premultiplied colour and alpha, composited over the glass and under its crest,
 *     edges and seam (k its strength, u along the chain, y up from the floor, dC from the crest, above it > 0, dFoot and
 *     dEdge to the foot and to a chain's end, s the chain's seed; uTime, the noise helpers vnoise, fbm, cellEdge, h21 and
 *     h22 are in scope). It may declare uniforms of its own in `glsl` and give their values in `uniforms`.
 *   - `group` and `update`: anything off the glass (volumes, particles, marks on the floor, lights), drawn from the
 *     segments that wear this coat, the hits on them and allies' spells through them, every frame.
 *
 * A lesser coat is the same look at a lower strength, so sparser.
 * why: code/2026-12-06-coated-fields
 */
import type * as THREE from 'three';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';

/** One segment wearing this coat, as drawn this frame. */
export interface CoatSeg {
  /** The cast it belongs to (owner:born): its hits carry the same key. */
  key: string;
  ax: number; ay: number; bx: number; by: number;
  /** The pane's normal (sim x, y) and length (u). */
  nx: number; ny: number; len: number;
  /** This coat's strength on it (0..1): the lead coat's grows with its runes, a lesser one's with its share. */
  k: number;
  /** 0..1 how far the pane has risen out of its seam (overshoots past 1 as it erupts). */
  rise: number;
  /** 1 standing, falling to 0 as it sinks or once it's broken. */
  live: number;
  /** Seconds since it was raised. */
  age: number;
  /** How firmly it's held (its caster's concentration above the reserve), 0..1. */
  hold: number;
  /** Seconds since it broke (shattered), or -1. */
  broke: number;
  /** The chain's seed (0..1) and this segment's start along it (u). */
  seed: number; u0: number;
}

/** A blow on a coated field, or an ally's spell through it. */
export interface CoatHit {
  key: string;
  x: number; y: number;
  /** Height on the pane (u). */
  h: number;
  /** Seconds since it landed, and since it was last touched (a held beam keeps touching). */
  age: number; held: number;
  /** 0 an enemy's hit, 1 a shot turned back, 2 an ally's shot through, 3 an ally's beam or spray through. */
  mode: number;
  /** Which way a pass travels along the pane's normal (+1 / -1). */
  sign: number;
  amp: number;
}

export interface CoatLook {
  /** The look's id in the glass (force-field.ts coatOf). */
  readonly id: number;
  /** The glass layer's GLSL function name, and its source (with any uniforms it declares). */
  readonly fn: string;
  readonly glsl: string;
  /** Optional: a name for the build of `glsl` in use now, when it varies (the pane is rebuilt when the name changes). */
  variant?(): string;
  /** Optional GLSL function (same arguments as fn) giving how much this coat dims the pane's own glass tint and glow
   *  where it covers it, 0..1; none means 0, so the glass draws as it always has. */
  readonly dim?: string;
  readonly uniforms?: Record<string, THREE.IUniform>;
  readonly group?: THREE.Object3D;
  /** Meshes for the stage's distortion pass (FxStage.distort): the coat bending what is behind it. */
  readonly haze?: THREE.Object3D;
  update?(segs: CoatSeg[], hits: CoatHit[], t: number, heightAt: HeightAt, lights: SpellLights | null): void;
  reset?(): void;
  dispose?(): void;
}
