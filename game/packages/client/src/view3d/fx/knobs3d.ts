/**
 * Knobs for the 3D effects (docs/threads/vfx-tooling.md, step 1): a knob (art/fx-knobs.ts: its registry, json and
 * Save) bound to a shader uniform, so moving it redraws at once with no recompile.
 *
 *     const K = knobUniforms('3d.spray.water.sheet', {
 *       uKFoam: [1, { min: 0, max: 2, help: 'foam: streaks and clumps' }],
 *     });
 *     ... uniforms: { ...K.u }, fragmentShader: `${K.glsl} ... foam *= uKFoam; ...`
 *
 * Ids of 3D knobs start with `3d.`. The uniform's name after `uK`
 * gives the rest of the knob's id (`uKFoam` -> `3d.spray.water.sheet.foam`). Each uniform reads the
 * knob's live value when three.js uploads it, so the effect needs no update code. A default must draw the look as it
 * was before the knob existed (write the shader so the knob multiplies or replaces a literal of that value).
 *
 * `?knobs=id:v,id:v` (Tune › URL options › Effect knobs, live) sets knobs by id over the saved values: the way scripts
 * (`npm run fx-sheet -- ... --knobs a=1`) draw a variant without touching the code. `window.__knobs` lists and sets them
 * from a page or a script (cast3d.html; set, then `__seek(t)` again to redraw a frozen frame).
 */
import type * as THREE from 'three';
import { allKnobs, defKnob, setKnob, type Knob, type KnobOpts } from '../../art/fx-knobs';
import { onOption, opt } from '../../dev-options';


/** `?knobs=` parsed: id -> value. Bad entries are skipped (and reported once). */
export function urlKnobs(raw = opt('knobs') ?? ''): Record<string, number> {
  const out: Record<string, number> = {};
  for (const part of raw.split(',').map((s) => s.trim()).filter(Boolean)) {
    const i = Math.max(part.lastIndexOf(':'), part.lastIndexOf('='));
    const id = part.slice(0, i), v = Number(part.slice(i + 1));
    if (i > 0 && Number.isFinite(v)) out[id] = v; else console.warn(`?knobs=: "${part}" isn't id:value`);
  }
  return out;
}

/** Applies `?knobs=` to the knobs declared so far; returns the ids that matched no knob. */
export function applyUrlKnobs(): string[] {
  const miss: string[] = [];
  for (const [id, v] of Object.entries(urlKnobs())) if (!setKnob(id, v)) miss.push(id);
  return miss;
}
onOption('knobs', () => { applyUrlKnobs(); });

const idOf = (prefix: string, name: string): string => `${prefix}.${name.replace(/^uK/, '').replace(/^./, (c) => c.toLowerCase())}`;

export interface KnobUniforms<N extends string> {
  /** The uniforms, to spread into a material's. */
  readonly u: Record<N, THREE.IUniform<number>>;
  /** `uniform float uKA, uKB;` for the shaders that read them. */
  readonly glsl: string;
  /** The knobs, by uniform name (read `.v` on the CPU side). */
  readonly k: Record<N, Knob>;
}

/** Declares a group of knobs under `prefix`, each as a uniform named `uK...` (see the file's head). */
export function knobUniforms<N extends `uK${string}`>(prefix: string, spec: Record<N, [number, KnobOpts]>): KnobUniforms<N> {
  const u = {} as Record<N, THREE.IUniform<number>>, k = {} as Record<N, Knob>;
  const url = urlKnobs();
  for (const name of Object.keys(spec) as N[]) {
    const [dflt, o] = spec[name];
    const knob = defKnob(idOf(prefix, name), dflt, o);
    if (knob.id in url) setKnob(knob.id, url[knob.id]);
    k[name] = knob;
    u[name] = { get value() { return knob.v; }, set value(_v: number) { /* the knob owns it */ } };
  }
  return { u, k, glsl: `uniform float ${Object.keys(spec).join(', ')};` };
}

/** For pages and scripts: window.__knobs.list() / .get() / .set({ id: v }) (returns the ids it didn't know). */
export function exposeKnobs(): void {
  (window as unknown as { __knobs: unknown }).__knobs = {
    list: () => allKnobs().map(({ id, dflt, min, max, step, help, v }) => ({ id, v, dflt, min, max, step, help })),
    get: () => Object.fromEntries(allKnobs().map((k) => [k.id, k.v])),
    set: (vals: Record<string, number>) => Object.entries(vals).filter(([id, v]) => !setKnob(id, v)).map(([id]) => id),
  };
}

export const sigilKnobs = knobUniforms('3d.sigil', {
  uKBrightness: [1, { min: 0, max: 2, help: 'Light in the chalk, inscriptions and elemental core' }],
  uKWidth: [1, { min: .5, max: 2, help: 'Width of the violet strokes' }],
}).k;

export const orbitKnobs = knobUniforms('3d.sigil', {
  uKOrbit: [1, { min: 0, max: 2, help: 'Orbital chalk, cores and strikes' }],
  uKMotes: [1, { min: 0, max: 2, help: 'Rune motes and their track' }],
  uKLens: [1, { min: 0, max: 2, help: 'Lens inscriptions and amplification flash' }],
}).k;

export const bodySigilKnobs = knobUniforms('3d.sigil', {
  uKAura: [1, { min: 0, max: 2, help: 'Aura chalk, elemental nodes and Haste trails' }],
  uKDouble: [1, { min: 0, max: 2, help: 'Double outline, ring and chalk dust' }],
  uKStore: [1, { min: 0, max: 2, help: 'Stored spell and release flash' }],
}).k;
