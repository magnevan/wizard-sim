/**
 * Whoever and whatever joins the scene in play (a soldier as you near him, the drum, a cart) wears materials the loading
 * screen never saw. Drawn at once, each would stop the game while its shader compiles, up to a second and a half at the
 * guards' yard. So each is looked over the frame it joins: kept out of the haze as everything outside the world is, its
 * pictures sent to the graphics card one a frame, and its programs handed to the driver one at a time, those on screen
 * first and the parts still hidden after them. Until what it shows is ready it isn't drawn, as a whole (never a drum
 * without its arms), and never for long: a driver may say nothing is ready before it is drawn.
 * why: code/2026-12-23-newcomers-wait-for-shaders
 */
import * as THREE from 'three';
import { workAdd } from '@wizard-sim/sim';
import { unhaze } from '../world/mood';

/** The longest a unit is kept back: scenery, and a body, which may be in the fight (ms, and in frames, or a machine that stalls once would give up). */
const WAIT_MS = 3000, BODY_WAIT_MS = 800, WAIT_FRAMES = 24;
/** The most frames to wait for one mesh's programs before the next is handed over. */
const PATIENCE = 120;

/** ms a frame may spend handing over. */
const BUDGET_MS = 3;

export interface Prog { isReady(): boolean }
export interface NewcomerHost {
  /** Hand over the programs `mesh` will be drawn with, and give them back. */
  compile(mesh: THREE.Mesh): readonly Prog[];
  /** Send a picture to the graphics card. */
  upload(t: THREE.Texture): void;
}

/** What is kept back as one: a child of the scene, or each child of a crowd in it. */
interface Unit { root: THREE.Object3D; until: number; frames: number; waits: Set<THREE.Mesh> }
interface Job { mesh: THREE.Mesh; unit: Unit | null; progs: readonly Prog[]; pictures: THREE.Texture[] }

const isDrawn = (o: THREE.Object3D): o is THREE.Mesh => !!(o as THREE.Mesh).material;
const materials = (m: THREE.Mesh): THREE.Material[] => (Array.isArray(m.material) ? m.material : [m.material]);
/** What a mesh wore when it was looked over. */
type Worn = THREE.Material | THREE.Material[];

export class Newcomers {
  private seen = new WeakMap<THREE.Object3D, Worn>();
  private sent = new WeakSet<THREE.Texture>();
  private units = new Map<THREE.Object3D, Unit>();
  /** On screen, and the parts not shown yet. */
  private now: Job[] = [];
  private later: Job[] = [];
  private out: Job | null = null;
  private hidden: THREE.Object3D[] = [];
  private looked = 0;
  private waited = 0;

  /** `crowds`: groups whose children come and go one by one. `bodies` is the one whose children may be in the fight. */
  constructor(private crowds: ReadonlySet<THREE.Object3D>, private bodies: THREE.Object3D) {}

  /** Everything there now is compiled already, or about to be: behind a loading screen. */
  take(scene: THREE.Scene, world: THREE.Object3D): void {
    this.now = []; this.later = []; this.out = null; this.units.clear();
    for (const c of scene.children) if (c !== world) c.traverse((o) => { if (isDrawn(o)) this.seen.set(o, o.material); });
  }

  /** Each frame before it is drawn: look for who is new, and move the compiling on. */
  frame(scene: THREE.Scene, world: THREE.Object3D, now: number, host: NewcomerHost): void {
    this.looked = 0;
    for (const c of scene.children) {
      if (c === world) continue;
      if (this.crowds.has(c)) for (const u of c.children) this.look(u, u, c.visible, now, c === this.bodies);
      else this.look(c, c, true, now, false);
    }
    workAdd('newcomers looked over', this.looked);
    // (most wear a program already made, which costs little: a crowd is through in a frame or two)
    for (const until = performance.now() + BUDGET_MS; performance.now() < until;) {
      if (this.out) {
        if (!this.out.progs.every((p) => p.isReady()) && ++this.waited <= PATIENCE) break;
        this.done(this.out); this.out = null;
      }
      const job = this.now[0] ?? this.later[0];
      if (!job) break;
      const pic = job.pictures.pop();
      if (pic) { if (this.sent.has(pic)) continue; this.sent.add(pic); host.upload(pic); break; }
      (this.now.length ? this.now : this.later).shift();
      // (taken away, or dressed anew, before its turn came)
      if (this.seen.get(job.mesh) !== job.mesh.material || !this.inScene(job.mesh, scene)) { this.done(job); this.seen.delete(job.mesh); continue; }
      job.progs = host.compile(job.mesh);
      this.out = job; this.waited = 0;
    }
    for (const [root, u] of this.units) if (!u.waits.size || (++u.frames > WAIT_FRAMES && now >= u.until)) this.units.delete(root);
  }

  /** Round the drawing itself: those not ready are left out, whatever their view says of them. */
  begin(): void { for (const root of this.units.keys()) if (root.visible) { root.visible = false; this.hidden.push(root); } }
  end(): void { for (const root of this.hidden) root.visible = true; this.hidden.length = 0; }

  get waiting(): number { return this.units.size; }

  private look(o: THREE.Object3D, root: THREE.Object3D, shown: boolean, now: number, body: boolean): void {
    this.looked++;
    shown &&= o.visible;
    if (isDrawn(o) && this.seen.get(o) !== o.material) {
      this.seen.set(o, o.material);
      for (const m of materials(o)) unhaze(m);
      const pictures = materials(o).flatMap((m) => Object.values(m).filter((v): v is THREE.Texture => !!(v as THREE.Texture | null)?.isTexture && !!(v as THREE.Texture).image && !this.sent.has(v as THREE.Texture)));
      let unit: Unit | null = null;
      if (shown) {
        unit = this.units.get(root) ?? null;
        if (!unit) this.units.set(root, unit = { root, until: now + (body ? BODY_WAIT_MS : WAIT_MS), frames: 0, waits: new Set() });
        unit.waits.add(o);
      }
      (shown ? this.now : this.later).push({ mesh: o, unit, progs: [], pictures });
    }
    for (const c of o.children) this.look(c, root, shown, now, body);
  }

  private done(job: Job): void { job.unit?.waits.delete(job.mesh); }
  private inScene(o: THREE.Object3D, scene: THREE.Scene): boolean { let a: THREE.Object3D | null = o; while (a && a !== scene) a = a.parent; return !!a; }
}
