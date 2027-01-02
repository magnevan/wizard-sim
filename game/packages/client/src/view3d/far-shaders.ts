/**
 * A wide land wears many shaders nobody can see from where they start. The loading screen waits only for what stands near a
 * wizard; the rest are handed to the driver in play, a few at a time and the nearest first. Nothing is hidden meanwhile:
 * a piece that comes into view before its turn is drawn at once, and the page waits for its shader there.
 * why: code/2027-01-02-far-shaders-compile-in-play
 */
import * as THREE from 'three';
import type { Prog } from './newcomers';

/** What stands within this of a wizard is waited for (u): the view reaches about 35, and a walk of 15 s the rest. */
export const NEAR = 120;
/** Programs the driver has at once: it compiles on cores of its own, which the game needs some of too. */
const AT_ONCE = 4;
/** The longest to wait for one mesh's programs (ms): some never say they are ready. */
const PATIENCE_MS = 60_000;
/** ms a frame may spend handing over. */
const BUDGET_MS = 2;

export interface FarHost {
  /** Hand over the programs `mesh` will be drawn with, and give them back. */
  compile(mesh: THREE.Mesh): readonly Prog[];
  /** The pictures it reads, once that is done. */
  pictures(mesh: THREE.Mesh): readonly THREE.Texture[];
  /** Send a picture to the graphics card: nothing is done for one that is there. */
  upload(t: THREE.Texture): void;
  /** Somebody new waits for the driver: nothing more is handed over until they are through. */
  busy: boolean;
}

/**
 * Worn behind the loading screen by a far piece that is to be drawn once there wherever it is, so that its corners are on the graphics
 * card (world/seen-once.ts): its own material would stop the page for its shader.
 */
const PLAIN = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, fog: false });
PLAIN.name = 'far';

const ball = new THREE.Sphere();
/** How far the edge of what `o` draws is from (x, z) on the ground (scene u; its world matrix must be up to date); 0 for what is always drawn, wherever it is. */
export function edgeFrom(o: THREE.Mesh, x: number, z: number): number {
  const { geometry: g, userData: { once, standsFor } } = o, many = o as THREE.Mesh & { boundingSphere?: THREE.Sphere | null; computeBoundingSphere?: () => void };
  if (standsFor) return Math.min(...(standsFor as THREE.Mesh[]).map((m) => edgeFrom(m, x, z)));
  if (!(o.frustumCulled || once) || !g) return 0;
  if (many.boundingSphere !== undefined) { if (!many.boundingSphere) many.computeBoundingSphere?.(); } else if (!g.boundingSphere) g.computeBoundingSphere();
  const own = many.boundingSphere ?? g.boundingSphere;
  if (!own || !(own.radius >= 0)) return 0;   // (nothing in it, or a shape that can't say)
  ball.copy(own).applyMatrix4(o.matrixWorld);
  return Math.max(0, Math.hypot(ball.center.x - x, ball.center.z - z) - ball.radius);
}

/** What of a mesh, besides its material, picks its programs (its shadow's too). */
function shapeOf(o: THREE.Mesh): string {
  const { attributes, morphAttributes } = o.geometry, { isInstancedMesh, instanceColor, isBatchedMesh, isSkinnedMesh } = o as THREE.Mesh & Partial<THREE.InstancedMesh & THREE.BatchedMesh & THREE.SkinnedMesh>;
  return `${!!isInstancedMesh}${!!instanceColor}${!!isBatchedMesh}${!!isSkinnedMesh}${o.castShadow}${o.receiveShadow}${o.customDepthMaterial?.uuid ?? ''}|${Object.keys(morphAttributes)}|${Object.entries(attributes).map(([n, a]) => n + a.itemSize).sort()}`;
}

export class FarShaders {
  /** Still to hand over, the next first. */
  private queue: THREE.Mesh[] = [];
  private out: { progs: readonly Prog[]; at: number }[] = [];
  private unmet = new Set<Prog>();
  private pictures = new Set<THREE.Texture>();
  private sent = new WeakSet<THREE.Texture>();
  /** What those in PLAIN wear otherwise. */
  private own = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  /** Meshes whose programs are still to be made, or being made. */
  get left(): number { return this.queue.length + this.out.length; }

  /** Whether frame() still has something to do. */
  get working(): boolean { return this.left > 0 || this.unmet.size > 0 || this.pictures.size > 0 || this.own.size > 0; }

  clear(): void { this.queue = []; this.out = []; this.unmet.clear(); this.pictures.clear(); this.dress(); }

  /** Their own materials back on those in PLAIN: before the first frame anyone sees. */
  dress(): void {
    for (const [m, own] of this.own) if (m.material === PLAIN) m.material = own;
    this.own.clear();
  }

  /** Take on the meshes of `world` that are far from every one of `starts` (scene x, z), and give them back: the warm-up leaves them out. */
  split(world: THREE.Object3D, starts: readonly (readonly [number, number])[]): ReadonlySet<THREE.Object3D> {
    this.clear();
    const far = new Map<THREE.Object3D, number>();
    if (!starts.length) return new Set();
    world.updateMatrixWorld();   // (what has just joined it; the frozen kit is passed over)
    world.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.material) return;
      const d = m.isMesh ? Math.min(...starts.map(([x, z]) => edgeFrom(m, x, z))) : 0;
      if (d > NEAR) far.set(m, d);
    });
    // one mesh for each new material, the nearest first, then one for each other shape it is worn on, whose program may differ
    const all = [...far].sort((a, b) => a[1] - b[1]).map(([m]) => m as THREE.Mesh), seen = new Set<THREE.Material>(), shapes = new Set<string>(), firsts: THREE.Mesh[] = [], rest: THREE.Mesh[] = [];
    for (const m of all) {
      const mats = [m.material].flat(), shape = shapeOf(m), fresh = mats.some((x) => !seen.has(x));
      if (fresh || mats.some((x) => !shapes.has(x.uuid + shape))) (fresh ? firsts : rest).push(m);
      for (const x of mats) { seen.add(x); shapes.add(x.uuid + shape); }
    }
    this.queue = [...firsts, ...rest];
    for (const m of all) if (m.userData.once && !m.frustumCulled) { this.own.set(m, m.material); m.material = PLAIN; far.delete(m); }
    return new Set(far.keys());
  }

  /** Each frame of play: move the compiling on. */
  frame(now: number, host: FarHost, clock: () => number = () => performance.now()): void {
    this.dress();
    if (this.out.length) this.out = this.out.filter((j) => {
      const ready = j.progs.every((p) => p.isReady());
      if (!ready && now - j.at <= PATIENCE_MS) return true;
      if (!ready) for (const p of j.progs) this.unmet.delete(p);   // (asking would wait for it)
      return false;
    });
    if (host.busy) return;
    const [t] = this.pictures;
    if (t) { this.pictures.delete(t); this.sent.add(t); host.upload(t); return; }   // (one a frame: each may take a few ms)
    for (const until = clock() + BUDGET_MS; this.queue.length && this.out.reduce((n, j) => n + j.progs.length, 0) < AT_ONCE && clock() < until;) {
      const mesh = this.queue.shift()!, made = host.compile(mesh), progs = made.filter((p) => !p.isReady());
      for (const p of made) this.unmet.add(p);
      for (const x of host.pictures(mesh)) if (!this.sent.has(x)) this.pictures.add(x);
      if (progs.length) this.out.push({ progs, at: now });
    }
    // three asks a program for its inputs at its first draw, which waits for all the driver has in hand: asked here, one a frame, with nothing in
    // hand. why: code/2027-01-02-programs-met-while-loading
    if (this.left) return;
    const [p] = this.unmet as Set<Prog & { program?: unknown; getUniforms?: () => unknown }>;
    if (!p) return;
    this.unmet.delete(p);
    if (p.program) try { p.getUniforms?.(); } catch { /* (three logs a program that fails) */ }
  }
}
