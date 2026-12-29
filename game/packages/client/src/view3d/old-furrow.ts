/**
 * The furrow a land is dealt with (tools/wilds/furrow-land.mjs, markers `furrow-<n>` from the farm to the bell and `furrow-spur-<n>` from it
 * to the start): where the ox walked before the party came. How tall its ferns stand says how long ago that was, so it can be read which
 * way he went: over the roofs at the farm, to the knee nearer the bell, and bare earth there. Behind him now is furrow-ferns.ts.
 *
 * A tall one never stands where it would hide a stretch of the furrow, or the ground of a fight, from the camera in the south.
 * why: design/2026-12-29-the-long-furrow
 */
import * as THREE from 'three';
import { farmSite, markerOf, stopsNow, workAdd, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { kitMat, kitModel } from '../world/kit-render';
import { hash } from './fx/math';
import { BROWN, SINKS, bows, smooth } from './furrow-ferns';
import { lineOf } from './furrow-line';

type Pt = readonly [number, number];
type Ground = (x: number, y: number) => THREE.Vector3;
/** u high: to the ankle in the middle where people walk, to the knee, over a wizard's head, and at the farm; and one that has bowed down. */
const ANKLE = 0.4, KNEE = 1.05, FULL = 3.8, FARM = 5.4, BOWED = 0.55;
/** By how much of the way from the bell to the farm: the first green, to the knee, tall from, and full. */
const GROWS = { first: 0.05, knee: 0.3, on: 0.38, full: 0.72 } as const;
/** How much has grown over the furrow by the start: he came by there long ago too, so it is tall there and gets shorter to where it meets the rest. */
const START = 0.78;
/** u between two places along it, ferns at each, and half its width (four metres in all). */
const STEP = 1.5, EACH = 6, HALF = 3.4;
/** Half its width where it goes in at a door, u. */
const DOOR = 1.5;
/** u from the picture's middle that they are drawn, and at the most how many. */
const NEAR = 48, MOST = 900, CELL = 24;
/** The kit's fern is this high at its own size, u, and how wide a fight's ground is. */
const OWN = 0.95, FIGHT = 15;
/** u round Turid that no fern stands, and how far down the screen from her they are only to the ankle. */
const ROUND = 3.2, SOUTH = 7;
/** u that the earth's texture covers once. */
const TILE = 6;

/** How tall it stands where `back` (0 at the bell, 1 at the farm) of the way has grown over. */
export const oldFern = (back: number): number => smooth(GROWS.first, GROWS.knee, back) * KNEE + smooth(GROWS.on, GROWS.full, back) * (FULL - KNEE) + smooth(0.85, 1, back) * (FARM - FULL);
/** Would a fern of `h` at (x, y) stand before any of these points, seen from the south? */
export const covers = (x: number, y: number, h: number, pts: readonly Pt[]): boolean => pts.some(([px, py]) => Math.abs(px - x) < 1.6 && y - py > 0.3 && y - py < h + 0.6);

interface Fern { x: number; y: number; z: number; gx: number; gz: number; h: number; wide: number; turn: number; lit: number; bowed: number }
const finely = (pts: readonly Pt[]): Pt[] => pts.flatMap((p, n) => { const q = pts[n + 1]; if (!q) return [p]; const k = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / STEP)); return Array.from({ length: k }, (_, i): Pt => [p[0] + ((q[0] - p[0]) * i) / k, p[1] + ((q[1] - p[1]) * i) / k]); });

/** Turned earth: the paths' own, darkened by the points' colours, and see-through at its edges. */
function turned(): THREE.MeshStandardMaterial {
  const dirt = kitMat('bank-earth') as THREE.MeshStandardMaterial | undefined, m = dirt?.clone() ?? new THREE.MeshStandardMaterial({ roughness: 1 });
  if (dirt) { m.onBeforeCompile = dirt.onBeforeCompile; m.customProgramCacheKey = () => `${dirt.customProgramCacheKey()} furrow`; }
  Object.assign(m, { vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 });
  return m;
}

export class OldFurrow {
  readonly def: World['def'];
  private readonly group = tag(new THREE.Group(), 'foliage');
  /** The ferns by square of CELL u, so that only those near the picture are looked at. */
  private readonly cells = new Map<string, Fern[]>();
  private readonly earth = turned();
  private readonly yard: ReturnType<typeof farmSite>;
  private readonly turid: { x: number; y: number } | undefined;
  private ferns: THREE.InstancedMesh | null = null;

  constructor(w: World, parent: THREE.Object3D, ground: Ground) {
    const line = (name: string): Pt[] => lineOf(w.def.markers ?? [], name);
    this.def = w.def; this.yard = farmSite(w); this.turid = markerOf(w.def, 'turid-0'); this.group.name = 'old furrow'; parent.add(this.group);
    const main = finely(line('furrow')), spur = finely(line('furrow-spur')), joins = spur.length ? main.reduce((b, p, n) => (Math.hypot(p[0] - spur[0][0], p[1] - spur[0][1]) < Math.hypot(main[b][0] - spur[0][0], main[b][1] - spur[0][1]) ? n : b), 0) : 0;
    const fights = stopsNow(w).filter((s) => s.id !== 'farm' && !s.id.startsWith('calm')).map((s): Pt => [s.x, s.y]), ways = [...main, ...spur], last = Math.max(1, main.length - 1);
    this.lay(main, (n) => 1 - n / last, ways, fights, ground, 0);
    if (spur.length > 1) this.lay(spur, (n) => { const from = 1 - joins / last; return from + Math.max(0, START - from) * (n / (spur.length - 1)); }, ways, fights, ground, 5000);
    // (through somebody's kitchen: in at the door, and out at the back)
    ['furrow-door', 'furrow-back'].forEach((name, k) => { const pts = finely(line(name)); if (pts.length > 1) this.lay(pts, () => (k ? START : GROWS.knee), ways, fights, ground, 7000 + k * 900, DOOR); });
  }

  /** `back`: how much has grown over point n (oldFern); `half`: how wide it is to each side. In at a door it is ferns all over. */
  private lay(pts: readonly Pt[], back: (n: number) => number, ways: readonly Pt[], fights: readonly Pt[], ground: Ground, seed: number, half = HALF): void {
    if (pts.length < 2) return;
    const { yard, turid } = this, pos: number[] = [], col: number[] = [], uv: number[] = [], index: number[] = [];
    pts.forEach(([x, y], n) => {
      const a = pts[Math.max(0, n - 2)], b = pts[Math.min(pts.length - 1, n + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, px = -(b[1] - a[1]) / l, py = (b[0] - a[0]) / l, k = back(n), tall = oldFern(k), s0 = seed + n * 11.3;
      const end = Math.min(n, pts.length - 1 - n) / 5, dark = Math.min(1, end) * (0.97 - 0.12 * smooth(0.1, 0.6, k));
      for (let e = 0; e < 4; e++) {
        const s = [-1, -0.62, 0.62, 1][e] * (half - 0.6 + 1.5 * (hash(s0 + e * 7.7) - 0.5)) * (0.55 + 0.45 * Math.min(1, end)), g = ground(x + px * s, y + py * s), lit = 0.75 + 0.5 * hash(s0 + e * 3.3);
        pos.push(g.x, g.y + 0.12, g.z); uv.push(g.x / TILE, g.z / TILE); col.push(0.39 * lit, 0.49 * lit, 0.35 * lit, e % 3 ? dark : 0);
        if (n && e < 3) { const q = n * 4 + e; index.push(q - 4, q, q - 3, q - 3, q, q + 1); }
      }
      for (let f = 0; f < EACH; f++) {
        const s = s0 + f * 5.3, side = ((f + hash(s)) / EACH) * 2 - 1, at = side * half * 1.12, along = (hash(s + 1.9) - 0.5) * STEP, fx = x + px * at - py * along, fy = y + py * at + px * along, inner = half === HALF && Math.abs(side) < 0.5;
        let h = inner ? Math.min(tall, ANKLE) : tall;
        if (Math.hypot(yard.mid.x - fx, yard.mid.y - fy) < yard.r + 3) h = Math.min(h, ANKLE); // (trodden down where the yoke is fought)
        // (she has trodden it down where she waits, and nothing hides her from the camera)
        if (turid && Math.hypot(turid.x - fx, turid.y - fy) < ROUND) continue;
        if (turid && Math.abs(turid.x - fx) < ROUND && fy > turid.y && fy < turid.y + SOUTH) h = Math.min(h, ANKLE);
        if (h > KNEE && (fights.some((c) => Math.hypot(c[0] - fx, c[1] - fy) < FIGHT && fy > c[1] - 4) || covers(fx, fy, h, ways.filter((q) => Math.abs(q[0] - fx) < 2)))) h = KNEE;
        h *= 0.78 + 0.4 * hash(s + 4.7);
        if (h < 0.08 || (inner && hash(s + 2.2) < 0.5)) continue;
        const g = ground(fx, fy);
        const key = `${Math.floor(fx / CELL)},${Math.floor(fy / CELL)}`, cell = this.cells.get(key) ?? this.cells.set(key, []).get(key)!;
        cell.push({ x: fx, y: fy, gx: g.x, z: g.y, gz: g.z, h, wide: Math.min(1.9, 0.5 + h * 0.34) * (0.85 + 0.3 * hash(s + 6.1)), turn: hash(s + 7.3) * Math.PI * 2, lit: 0.8 + 0.35 * hash(s + 8.9), bowed: 0 });
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(index);
    const m = new THREE.Mesh(g, this.earth); m.receiveShadow = true; m.renderOrder = 2; m.raycast = () => {}; this.group.add(m);
  }

  /** `mid`, `keep`, `sunk`: as FernsView.sync has them. */
  sync(_w: World, dt: number, mid: Pt, keep: readonly (readonly [number, number, number])[], sunk: number): void {
    if (!this.ferns) {
      let own: THREE.Mesh | null = null;
      kitModel('fern')?.traverse((o) => { if (!own && (o as THREE.Mesh).isMesh) own = o as THREE.Mesh; });
      if (!own) return; // (asked again next frame)
      this.ferns = new THREE.InstancedMesh((own as THREE.Mesh).geometry, (own as THREE.Mesh).material, MOST);
      this.ferns.castShadow = this.ferns.receiveShadow = true; this.ferns.frustumCulled = false; this.ferns.raycast = () => {};
      this.ferns.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(this.ferns);
    }
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3(), tint = new THREE.Color(), ease = 1 - Math.exp(-dt * 8);
    let count = 0;
    for (let cy = Math.floor((mid[1] - NEAR) / CELL); cy <= Math.floor((mid[1] + NEAR) / CELL); cy++) for (let cx = Math.floor((mid[0] - NEAR) / CELL); cx <= Math.floor((mid[0] + NEAR) / CELL); cx++) for (const f of this.cells.get(`${cx},${cy}`) ?? []) {
      if (count >= MOST || Math.abs(f.x - mid[0]) > NEAR || Math.abs(f.y - mid[1]) > NEAR) continue;
      const h = f.h * (1 - SINKS * sunk);
      let give = 0;
      if (h > BOWED) for (const [bx, by, r] of keep) give = Math.max(give, bows(f.x, f.y, h, bx, by, r));
      f.bowed += (give - f.bowed) * ease;
      const tall = h * (1 - f.bowed) + Math.min(h, BOWED) * f.bowed;
      at.set(f.gx, f.z, f.gz); q4.setFromAxisAngle(up, f.turn); size.set(f.wide, tall / OWN, f.wide);
      this.ferns.setMatrixAt(count, m4.compose(at, q4, size));
      this.ferns.setColorAt(count++, tint.setRGB(f.lit, f.lit * 1.02, f.lit * 0.9).lerp(BROWN, sunk));
    }
    workAdd('old furrow', count);
    this.ferns.count = count; this.ferns.instanceMatrix.needsUpdate = true; if (this.ferns.instanceColor) this.ferns.instanceColor.needsUpdate = true;
  }

  dispose(): void { this.group.removeFromParent(); this.ferns?.dispose(); this.earth.dispose(); this.group.traverse((o) => { if (o !== this.ferns && (o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); }
}
