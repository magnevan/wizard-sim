/**
 * A country bridge of stone: its paving of field stone, and along the water a wall with an arch every few steps, painted
 * (textures/bridge-side.png, one arch, tiling sideways). Drawn only: bodies walk on the compiler's floor. why: code/2026-12-27-stone-country-bridges
 */
import * as THREE from 'three';
import { landName } from './land-look';

/** Where the waterline lies down the picture; an arch's width to its height as built; how far the wall stands out of the floor's plain side at its top and at its foot (u): it leans, as old bridges do, so the game's camera sees more of it; and how far the strip under the water goes and how deep it lies (u). */
export const ARCH = { wide: 4, wet: 0.957, out: 0.03, foot: 0.75, sill: 3, deep: 1.1 };

/** Is this floor the paving of a stone bridge on a generated land? (tools/wilds/region-scene.mjs names them so) */
export const isBridge = (f: { id?: string }): boolean => !!f.id?.startsWith('t-stone-bridge') && !landName();

/** One straight stretch of a bridge's edge over one water: from a to b, the way out of the bridge, and the water's height (u). */
export interface Span { a: number[]; b: number[]; out: [number, number]; low: number }

/** The stretches of a bridge's outline with water beside them; `wet` tells the water's height (u) at a place, null on land. */
export function wetSpans(ring: readonly number[][], wet: (x: number, y: number) => number | null): Span[] {
  const n = ring.length, area = ring.reduce((s, [ax, ay], i) => { const [bx, by] = ring[(i + 1) % n]; return s + ax * by - bx * ay; }, 0), side = Math.sign(area), all: Span[] = [];
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue;
    const out: [number, number] = [(side * (b[1] - a[1])) / l, (-side * (b[0] - a[0])) / l], low = wet((a[0] + b[0]) / 2 + out[0] * 0.5, (a[1] + b[1]) / 2 + out[1] * 0.5);
    if (low != null) all.push({ a, b, out, low });
  }
  const joins = (p: Span, q: Span) => p.b[0] === q.a[0] && p.b[1] === q.a[1] && p.low === q.low && p.out[0] * q.out[0] + p.out[1] * q.out[1] > 0.999;
  const runs: Span[] = [];
  for (const s of all) { const was = runs[runs.length - 1]; if (was && joins(was, s)) was.b = s.b; else runs.push({ ...s }); }
  if (runs.length > 1 && joins(runs[runs.length - 1], runs[0])) runs[0].a = runs.pop()!.a;   // (one that runs on over the ring's first corner)
  return runs;
}

/** The arched wall along those stretches, down from the bridge's top (u): whole arches only, as near the picture's shape as their number allows. */
export function archWall(of: readonly Span[], top: number): THREE.BufferGeometry | null {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (const { a, b, out, low } of of) {
    const tall = (top - low) / ARCH.wet, n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (tall * ARCH.wide))), foot = top - tall;
    const [ax, ay, bx, by] = [a[0] + out[0] * ARCH.out, a[1] + out[1] * ARCH.out, b[0] + out[0] * ARCH.out, b[1] + out[1] * ARCH.out];
    const lean = ARCH.foot - ARCH.out, ex = out[0] * lean, ey = out[1] * lean, slope = Math.hypot(tall, lean);
    const flip = (bx - ax) * out[1] - (by - ay) * out[0] > 0, P = [[ax, top, ay, 0, 1], [ax + ex, foot, ay + ey, 0, 0], [bx + ex, foot, by + ey, n, 0], [bx, top, by, n, 1]];
    for (const k of flip ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { const [x, y, z, u, v] = P[k]; pos.push(x, y, z); nor.push((out[0] * tall) / slope, lean / slope, (out[1] * tall) / slope); uv.push(u, v); }
    // (under the water a strip of the wall's stone: a bank that comes in aslant leaves a corner open there, down to nothing)
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = ((b[0] - a[0]) / l) * ARCH.sill, uy = ((b[1] - a[1]) / l) * ARCH.sill, ox = out[0] * ARCH.sill, oy = out[1] * ARCH.sill, y = low - ARCH.deep;
    const Q = [[a[0] - ux, a[1] - uy], [a[0] - ux + ox, a[1] - uy + oy], [b[0] + ux + ox, b[1] + uy + oy], [b[0] + ux, b[1] + uy]];
    for (const k of flip ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { pos.push(Q[k][0], y, Q[k][1]); nor.push(0, 1, 0); uv.push(0.02, 0.5); }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

let wallMat: THREE.MeshStandardMaterial | null = null;
/** The wall's material, from its sheet. */
function archMat(sheet: THREE.Texture): THREE.MeshStandardMaterial {
  return (wallMat ??= new THREE.MeshStandardMaterial({ map: sheet, roughness: 0.92 }));
}
/** The wall as it stands in the land. `still`: relief.ts leaves it where it is, since a bridge's deck lies level and the wall's foot belongs under the water; bent with the ground, it was drawn up on to the banks as bare sheets. */
export function bridgeWall(g: THREE.BufferGeometry, sheet: THREE.Texture): THREE.Mesh {
  const m = new THREE.Mesh(g, archMat(sheet)); m.receiveShadow = true; m.name = 'bridge-wall'; m.userData.still = true; m.raycast = () => undefined; return m;
}
