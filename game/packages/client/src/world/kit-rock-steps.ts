/**
 * Steps cut into a rock (a flight with `"style": "rock"`): few and deep, each tread two or three slabs whose edges are
 * chipped and never quite level, running out past the way on both sides under whatever boulders close it. The lowest
 * are the wet rock's own dark stone, the upper ones the dry rock's. No sill, cheek or balustrade.
 * In the flight's own frame: x across from its head's start, z down it, y up (u).
 */
import * as THREE from 'three';

/** u of riser a cut step has, about; how far they run out past the way; how far apart their edges are bent; how ragged a front edge is. */
const RISER = 0.52, WINGS = 1.5, BEND = 0.55, RAGGED = 0.2;
/** The share of the steps, from the foot, that the waves keep wet. */
const WET = 0.45;

const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

/** The two halves of a flight W wide, L long, from `top` down to `low`: the wet steps at its foot and the dry ones over them. */
export function rockSteps(W: number, L: number, top: number, low: number): { wet: THREE.BufferGeometry; dry: THREE.BufferGeometry } {
  const n = Math.max(2, Math.round((top - low) / RISER)), rise = (top - low) / n, go = L / n, wet: number[] = [], dry: number[] = [];
  const wide = W + 2 * WINGS, cols = Math.ceil(wide / BEND);
  // (k -1: the lip of the ground above)
  for (let k = -1; k < n - 1; k++) {
    const out = k >= Math.floor((n - 1) * (1 - WET)) ? wet : dry, y = top - (k + 1) * rise, back = k < 0 ? -0.5 : k * go - 0.5;
    const cut = [0.22 + 0.2 * hash(k, 3), 0.62 + 0.2 * hash(k, 5)].slice(0, hash(k, 7) < 0.3 ? 1 : 2).map((c) => Math.round(c * cols));
    const slab = (c: number): number => cut.filter((at) => at <= c).length;
    /** Across column edge c, as part of slab s: the top's front edge, the chipped edge under it, and the riser's foot. */
    const line = (c: number, s: number): [number, number, number][] => {
      const x = -WINGS + (wide * c) / cols, joint = cut.includes(c) ? (c === cut[s] ? -0.05 : 0.05) : 0, lift = 0.02 + 0.1 * (hash(s + 9, k) - 0.5) + 0.03 * (hash(c, k + 40) - 0.5);
      const z = (k + 1) * go + RAGGED * (hash(c, k) - 0.5) + 0.25 * (hash(s, k + 20) - 0.5) - (joint ? 0.1 : 0), px = x + joint, chip = 0.07 + 0.12 * hash(c, k + 60);
      return [[px, y + lift, back], [px, y + lift, z - chip], [px, y + lift - chip, z], [px, y - rise - 0.25, z + 0.06 + 0.12 * hash(c, k + 80)]];
    };
    const quad = (a: number[], b: number[], c: number[], d: number[]): void => { out.push(...a, ...b, ...c, ...a, ...c, ...d); };
    for (let c = 0; c < cols; c++) {
      const s = slab(c), a = line(c, s), b = line(c + 1, s);
      for (let i = 0; i < 3; i++) quad(a[i], a[i + 1], b[i + 1], b[i]);
      // a slab's own end, at a joint and at the wings
      if (c === 0 || cut.includes(c)) quad([a[0][0], y - rise, back], a[3], a[1], a[0]);
      if (c === cols - 1 || cut.includes(c + 1)) quad(b[0], b[1], b[3], [b[0][0], y - rise, back]);
    }
  }
  const geo = (p: number[]): THREE.BufferGeometry => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; };
  return { wet: geo(wet), dry: geo(dry) };
}
