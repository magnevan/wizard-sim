/**
 * The furrow behind the ox (sim ox.ts furrowMark): bare earth where he has just been, ferns to the knee a little later, and at last
 * ferns over a wizard's head. How tall they are follows from when he came by, so everybody sees the same. The tall ones stand only
 * on the far side of the furrow, and any that would stand before a body in the picture bows down.
 * why: design/2026-12-29-lead-the-ox-by-his-bell
 */
import * as THREE from 'three';
import { TRAIL_KEPT, furrowLength, furrowMark, workAdd, type World } from '@wizard-sim/sim';
import { kitModel } from '../world/kit-render';
import { hash } from './fx/math';

/** s after he came by: the first green, to the knee, on to the full height, and full. */
const GROWS = { first: 1.2, knee: 3.5, on: 3.8, full: 7.5 } as const;
/** u high: to the knee, over a wizard's head, and one that has bowed down. */
const KNEE = 1.05, FULL = 3.7, BOWED = 0.55;
/** Every how many marks of the trail ferns stand, how many there, and u to each side they reach. */
const EVERY = 2, EACH = 5, REACH = 2.5;
/** u from the middle of the picture that they are drawn; half the width of the bare earth. */
const NEAR = 46, EARTH = 1.9;
/** The kit's fern is this high and this wide at its own size, u. */
const OWN = 0.95;
/** The colour laid over a fern that has gone brown, and the share of its height it loses. */
export const BROWN = new THREE.Color(1.15, 0.52, 0.2), SINKS = 0.72;
export const smooth = (a: number, b: number, v: number): number => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

/** How tall a fern stands `age` s after the ox came by; `far`: on the far side of the furrow, where they may grow tall. */
export const fernHeight = (age: number, far: boolean): number => smooth(GROWS.first, GROWS.knee, age) * KNEE + (far ? smooth(GROWS.on, GROWS.full, age) * (FULL - KNEE) : 0);
/** How much of its height a fern of `h` at (x, y) must give up for a body at (bx, by): 0 to 1. The camera looks from the south, down at 46 degrees. */
export function bows(x: number, y: number, h: number, bx: number, by: number, r: number): number {
  const dx = Math.abs(bx - x), south = y - by;
  if (dx > r + 2 || south < -r - 1.2 || south > h + r + 0.8) return 0;
  return Math.min(1 - smooth(r + 0.9, r + 2, dx), south < 0 ? 1 - smooth(r + 0.3, r + 1.2, -south) : 1 - smooth(h + r - 0.2, h + r + 0.8, south));
}

export class FernsView {
  readonly group = new THREE.Group();
  private ferns: THREE.InstancedMesh | null = null;
  /** Per place in the trail's ring and fern: how far it has bowed. */
  private readonly bowed = new Float32Array(TRAIL_KEPT * EACH);
  private readonly pos = new Float32Array(TRAIL_KEPT * 4 * 3);
  private readonly col = new Float32Array(TRAIL_KEPT * 4 * 4);
  private readonly earth: THREE.Mesh;

  constructor() {
    const g = new THREE.BufferGeometry(), index: number[] = [];
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(TRAIL_KEPT * 12).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    for (let q = 0; q + 1 < TRAIL_KEPT; q++) for (let e = 0; e < 3; e++) { const a = q * 4 + e, b = a + 4; index.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setIndex(index);
    this.earth = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }));
    this.earth.receiveShadow = true; this.earth.frustumCulled = false; this.earth.raycast = () => {};
    this.group.add(this.earth);
  }

  private make(): void {
    let own: THREE.Mesh | null = null;
    kitModel('fern')?.traverse((o) => { if (!own && (o as THREE.Mesh).isMesh) own = o as THREE.Mesh; });
    if (!own) return;   // (asked again next frame)
    const { geometry, material } = own as THREE.Mesh;
    this.ferns = new THREE.InstancedMesh(geometry, material, (TRAIL_KEPT / EVERY) * EACH);
    this.ferns.castShadow = this.ferns.receiveShadow = true; this.ferns.frustumCulled = false; this.ferns.raycast = () => {};
    this.ferns.setColorAt(0, new THREE.Color(1, 1, 1));
    this.group.add(this.ferns);
  }

  /** Mark q's four points all at one spot, unseen. */
  private fold(q: number, x: number, y: number, z: number): void {
    for (let k = q * 4; k < q * 4 + 4; k++) { this.pos[k * 3] = x; this.pos[k * 3 + 1] = y; this.pos[k * 3 + 2] = z; this.col[k * 4 + 3] = 0; }
  }

  /** `sunk`: how far the ferns have gone brown and down, 0 to 1. `mid`: the middle of the picture, sim u; `keep`: who must be seen: x, y and how wide; `most`: u high at most. */
  sync(w: World, alpha: number, dt: number, mid: readonly [number, number], keep: readonly (readonly [number, number, number])[], ground: (x: number, y: number) => THREE.Vector3, most = FULL, sunk = 0): void {
    if (!this.ferns) this.make();
    const n = furrowLength(w), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3(), tint = new THREE.Color(), ease = 1 - Math.exp(-dt * 8);
    let count = 0, px = 0, py = 1, first = -1, lx = 0, ly = 0, lz = 0;
    for (let q = 0; q < TRAIL_KEPT; q++) {
      const a = furrowMark(w, Math.min(q, n - 1)), b = furrowMark(w, Math.min(q + 1, n - 1)), age = (w.clock[0] + alpha - a.since) / 60;
      const dx = a.x - b.x, dy = a.y - b.y, l = Math.hypot(dx, dy);
      if (l > 1e-6) { px = -dy / l; py = dx / l; }
      const far = q >= n || Math.hypot(a.x - mid[0], a.y - mid[1]) > NEAR;
      // (out of the picture: all of it in one spot at the edge, with no look at the ground)
      if (far) { this.fold(q, lx, ly, lz); continue; }
      for (let e = 0; e < 4; e++) {
        const s = [-1, -0.55, 0.55, 1][e] * (EARTH + 0.35 * (hash(a.k * 3.1 + e * 7.7) - 0.5)), g = ground(a.x + px * s, a.y + py * s), v = (q * 4 + e) * 3, c = (q * 4 + e) * 4, edge = e === 0 || e === 3;
        this.pos[v] = g.x; this.pos[v + 1] = g.y + 0.1; this.pos[v + 2] = lz = g.z; lx = g.x; ly = g.y;
        if (first < 0) { first = q; for (let k = 0; k < q; k++) this.fold(k, lx, ly, lz); }
        const lit = 0.8 + 0.35 * hash(a.k * 1.7 + e * 3.3);
        this.col[c] = 0.066 * lit; this.col[c + 1] = 0.052 * lit; this.col[c + 2] = 0.031 * lit; this.col[c + 3] = edge || q === 0 || q >= n - 1 ? 0 : 0.92 - 0.35 * smooth(GROWS.first, GROWS.full, age);
      }
      if (!this.ferns || a.k % EVERY) continue;
      for (let f = 0; f < EACH; f++) {
        const s = a.k * 13.7 + f * 5.3, side = ((f + hash(s)) / EACH) * 2 - 1, along = (hash(s + 1.9) - 0.5) * EVERY * 0.5;
        const x = a.x + px * side * REACH - py * along, y = a.y + py * side * REACH + px * along;
        const h = Math.min(most, fernHeight(age - hash(s + 3.1) * 1.2, y < a.y - 0.3)) * (0.78 + 0.4 * hash(s + 4.7)) * (1 - SINKS * sunk);
        let give = 0;
        if (h > BOWED) for (const [bx, by, r] of keep) give = Math.max(give, bows(x, y, h, bx, by, r));
        const slot = a.k * EACH + f;
        this.bowed[slot] = h < 0.05 ? 0 : this.bowed[slot] + (give - this.bowed[slot]) * ease;
        const tall = h * (1 - this.bowed[slot]) + Math.min(h, BOWED) * this.bowed[slot];
        if (tall < 0.06) continue;
        // (a tall one is narrower for its height)
        const wide = Math.min(1.45, 0.55 + tall * 0.32) * (0.85 + 0.3 * hash(s + 6.1)) * Math.min(1, tall * 2);
        at.copy(ground(x, y)); q4.setFromAxisAngle(up, hash(s + 7.3) * Math.PI * 2); size.set(wide, tall / OWN, wide);
        this.ferns.setMatrixAt(count, m4.compose(at, q4, size));
        const g = 0.8 + 0.35 * hash(s + 8.9); this.ferns.setColorAt(count++, tint.setRGB(g, g * 1.02, g * 0.9).lerp(BROWN, sunk));
      }
    }
    const g = this.earth.geometry; g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
    workAdd('ox ferns', TRAIL_KEPT + count);
    if (this.ferns) { this.ferns.count = count; this.ferns.instanceMatrix.needsUpdate = true; if (this.ferns.instanceColor) this.ferns.instanceColor.needsUpdate = true; }
  }
}
