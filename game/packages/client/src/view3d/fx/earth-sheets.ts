/**
 * What the Earth family's effects share: its painted sheets (Codex; prompts and originals beside them in
 * content/generated/fx/, made into the game sheet by its prep.py), how big a rock is drawn and which rocks are plain.
 *
 * - `cracks`: 2 × 2 white crack stars on black (the impact's decal draws the white dark).
 * - `quake`: 2 × 2 white crack fields on black (a shattered plate, ring fractures, a spiderweb, a few deep
 *   faults), the Earthquake's cracks (earth-ground.ts), one cell per quake by its seed.
 *
 * The dust is not a sheet: a painted puff sheet (raw/earth-dust-1.png) was tried and read as a pile of sprites, so the
 * dust is eroded meshes (dust-mesh.ts). The sheet's load starts as this module loads and is waited for
 * before the effects are made (tex-ready.ts, as fire-sheets.ts), so a frozen shot never draws the cracks without it. Outside a browser (tests) it stays null and the cracks are drawn in code.
 */
import * as THREE from 'three';
import { N_EL, SHAPES, type World } from '@wizard-sim/sim';
import { fxTexLoad } from './tex-ready';

const urls = import.meta.glob<string>(['../../../../../content/generated/fx/earth-cracks.png', '../../../../../content/generated/fx/earth-quake.png'], { eager: true, query: '?url', import: 'default' });

export interface EarthTex { cracks: THREE.Texture | null; quake: THREE.Texture | null }

/** The sheets, once loaded (null if missing). */
export const EARTH_TEX: EarthTex = { cracks: null, quake: null };

async function load(name: keyof EarthTex, srgb: boolean): Promise<void> {
  const url = Object.entries(urls).find(([p]) => p.endsWith(`/earth-${name}.png`))?.[1];
  if (!url) return;
  try {
    const t = await new THREE.TextureLoader().loadAsync(url);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    EARTH_TEX[name] = t;
  } catch { /* drawn without it */ }
}

if (typeof document !== 'undefined') fxTexLoad(Promise.all([load('cracks', false), load('quake', false)]));   // (awaited all together: tex-ready.ts)

/**
 * How big a rock is drawn (radius, u). The sim's rock is a 0.3 u circle at any size; its drawn mass grows with its runes
 * as n^1.3, times `scale`, its share of a full charge's strength (rockShare). Its size follows from that mass: radius ∝ cube root, so one rune is about the sim's circle (0.34) and five about twice it.
 */
export function rockRadius(n: number, scale = 1): number {
  const k = Math.max(0.3, Math.min(3, scale));
  return 0.34 * Math.cbrt(Math.pow(Math.max(1, Math.min(5, n)), 1.3) * k);
}

/** A rock's strength charged to `k` (0..1), as a share of a full charge's. */
export const rockShare = (k: number): number => (SHAPES.rockTap + (SHAPES.rockFull - SHAPES.rockTap) * k) / SHAPES.rockFull;

/** A missile's runes, 1..5 (everything it carries). */
export function missileRunes(w: World, j: number): number {
  let s = 0;
  for (let k = 0; k < N_EL; k++) s += w.missiles.els[j * N_EL + k];
  return Math.max(1, Math.min(5, s));
}
