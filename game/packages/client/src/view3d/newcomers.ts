/**
 * Whoever and whatever joins the scene in play (a soldier as you near him, the drum, a cart) wears materials the loading
 * screen never saw. Drawn at once, each would stop the game while its shader compiles, up to a second and a half at the
 * guards' yard. So each is looked over the frame it joins: kept out of the haze as everything outside the world is, its
 * pictures sent to the graphics card one a frame, and its programs handed to the driver a few at a time, those on screen
 * first and the parts still hidden after them. Until its programs are ready it isn't drawn: a person of a crowd as a
 * whole, anything else mesh by mesh, so a warning on the ground never waits for the cart beside it. Bodies, which may be
 * in the fight, and plain unlit shapes, which are mostly warnings and cheap to compile, wait behind nobody.
 * why: code/2026-12-23-newcomers-wait-for-shaders
 */
import * as THREE from 'three';
import { workAdd } from '@wizard-sim/sim';
import { unhaze } from '../world/mood';

/** The longest a body is kept back, and anything else (ms; and for that this many frames, or a machine that stalls once would give up). */
const BODY_WAIT_MS = 1500, WAIT_MS = 10000, WAIT_FRAMES = 24;
/** Scenery's meshes the driver has at once: it compiles side by side, but takes them in one by one while the frame waits. */
const AT_ONCE = 3;
/** The longest to wait for one mesh's programs once handed over (ms): some never say they are ready. */
const PATIENCE_MS = 6000;
/** ms a frame may spend handing over. */
const BUDGET_MS = 3;

export interface Prog { isReady(): boolean }
export interface NewcomerHost {
  /** Hand over the programs `mesh` will be drawn with, and give them back. */
  compile(mesh: THREE.Mesh): readonly Prog[];
  /** Send a picture to the graphics card. */
  upload(t: THREE.Texture): void;
}

/** What is kept back as one: a new child of a crowd, or one new mesh. */
interface Unit { since: number; frames: number; body: boolean; meshes: THREE.Mesh[]; waits: Set<THREE.Mesh> }
interface Job { mesh: THREE.Mesh; unit: Unit | null; urgent: boolean; progs: readonly Prog[]; pictures: THREE.Texture[]; at: number; out: boolean }

const isDrawn = (o: THREE.Object3D): o is THREE.Mesh => !!(o as THREE.Mesh).material;
const materials = (m: THREE.Mesh): THREE.Material[] => (Array.isArray(m.material) ? m.material : [m.material]);
/** What a mesh wore when it was looked over. */
type Worn = THREE.Material | THREE.Material[];
const picturesOf = (o: THREE.Mesh): THREE.Texture[] => materials(o).flatMap((m) => Object.values(m).filter((v): v is THREE.Texture => !!(v as THREE.Texture | null)?.isTexture && !!(v as THREE.Texture).image));

export class Newcomers {
  private seen = new WeakMap<THREE.Object3D, Worn>();
  private sent = new WeakSet<THREE.Texture>();
  /** Children of a crowd that have been drawn: what they gain later waits by itself. */
  private met = new WeakSet<THREE.Object3D>();
  /** Those of a crowd still waiting whole. */
  private whole = new Map<THREE.Object3D, Unit>();
  private units = new Set<Unit>();
  /** Not ready yet: to hand over, or with the driver (`out`). */
  private jobs = new Map<THREE.Object3D, Job>();
  private masked: { mesh: THREE.Mesh; mask: number }[] = [];
  private looked = 0;
  /** Shown this frame though not ready, for the wait was up: their draw waits for the driver. */
  readonly early: string[] = [];
  /** Programs' meshes the driver has now. */
  get compiling(): number { let n = 0; for (const j of this.jobs.values()) if (j.out) n++; return n; }
  /** A picture has gone over this frame. */
  private sending = false;

  /** `crowds`: groups whose children come and go one by one. `bodies` is the one whose children may be in the fight. */
  constructor(private crowds: ReadonlySet<THREE.Object3D>, private bodies: THREE.Object3D, private clock: () => number = () => performance.now()) {}

  /** Everything there now is compiled already, or about to be: behind a loading screen. */
  take(scene: THREE.Scene, world: THREE.Object3D): void {
    this.jobs.clear(); this.units.clear(); this.whole.clear();
    for (const c of this.crowds) for (const u of c.children) this.met.add(u);
    for (const c of scene.children) if (c !== world) c.traverse((o) => {
      if (!isDrawn(o)) return;
      this.seen.set(o, o.material);
      if (o.visible) for (const t of picturesOf(o)) this.sent.add(t);
    });
  }

  /** Each frame before it is drawn: look for who is new, and move the compiling on. */
  frame(scene: THREE.Scene, world: THREE.Object3D, now: number, host: NewcomerHost): void {
    this.looked = 0; this.sending = false; this.early.length = 0;
    for (const c of scene.children) {
      if (c === world) continue;
      if (this.crowds.has(c)) for (const u of c.children) this.look(u, u, c.visible, now, c === this.bodies);
      else this.look(c, null, true, now, false);
    }
    workAdd('newcomers looked over', this.looked);
    let out = 0;
    for (const job of this.jobs.values()) {
      if (!job.out) continue;
      const ready = job.progs.every((p) => p.isReady()) || now - job.at > PATIENCE_MS;
      if (!ready) out++;
      if (ready && this.pictured(job, host)) this.done(job);
    }
    // (most wear a program already made, which costs little: a crowd is through in a frame or two)
    for (const until = this.clock() + BUDGET_MS; this.clock() < until;) {
      const job = this.next(out);
      if (!job) break;
      // (taken away, or dressed anew, before its turn came)
      if (this.seen.get(job.mesh) !== job.mesh.material || !inScene(job.mesh, scene)) { this.done(job); this.seen.delete(job.mesh); continue; }
      job.progs = host.compile(job.mesh); job.out = true; job.at = now;
      if (!job.progs.every((p) => p.isReady())) out++; else if (this.pictured(job, host)) this.done(job);
    }
    for (const u of this.units) {
      const late = now - u.since;
      if (u.waits.size && (u.body ? late < BODY_WAIT_MS : late < WAIT_MS || u.frames < WAIT_FRAMES)) { u.frames++; continue; }
      for (const m of u.waits) if (inScene(m, scene, true)) this.early.push(`${m.name || materials(m)[0].name || m.type} after ${late.toFixed(0)} ms${this.jobs.get(m)?.out ? '' : ', not handed over'}`);
      this.units.delete(u);
      for (const [root, w] of this.whole) if (w === u) { this.whole.delete(root); this.met.add(root); }
    }
  }

  /** Round the drawing itself: the meshes not ready are left out, whatever their view says of them (never a light: a light fewer is another program for all the map). */
  begin(): void { for (const u of this.units) for (const mesh of u.meshes) { this.masked.push({ mesh, mask: mesh.layers.mask }); mesh.layers.mask = 0; } }
  end(): void { for (const { mesh, mask } of this.masked.reverse()) mesh.layers.mask = mask; this.masked.length = 0; }

  /** Whose turn it is: the urgent wait for nobody, the rest for the driver to have room, and what is hidden for it to be free of all of those. */
  private next(out: number): Job | null {
    let shown: Job | null = null, hidden: Job | null = null;
    for (const j of this.jobs.values()) {
      if (j.out) continue;
      if (j.unit && j.urgent) return j;
      if (j.unit) shown ??= j; else hidden ??= j;
    }
    return shown ? (out < AT_ONCE ? shown : null) : out ? null : hidden;
  }

  /** `person`: the child of a crowd `o` is part of. */
  private look(o: THREE.Object3D, person: THREE.Object3D | null, shown: boolean, now: number, body: boolean): void {
    this.looked++;
    shown &&= o.visible;
    if (isDrawn(o)) {
      if (this.seen.get(o) !== o.material) {
        this.seen.set(o, o.material);
        for (const m of materials(o)) unhaze(m);
        const old = this.jobs.get(o);
        if (old) this.done(old);   // (what it wore before is not waited for)
        this.jobs.set(o, { mesh: o, unit: null, urgent: body || materials(o).every((m) => (m as THREE.MeshBasicMaterial).isMeshBasicMaterial), progs: [], pictures: picturesOf(o).filter((t) => !this.sent.has(t)), at: 0, out: false });
      }
      const job = shown ? this.jobs.get(o) : undefined;
      if (job && !job.unit) {
        const asOne = person && !this.met.has(person) ? person : null;
        let unit = asOne ? this.whole.get(asOne) : undefined;
        if (!unit) {
          unit = { since: now, frames: 0, body, meshes: [], waits: new Set() };
          this.units.add(unit);
          if (asOne) this.whole.set(asOne, unit);
        }
        unit.meshes.push(o); unit.waits.add(o); job.unit = unit;
      }
    }
    for (const c of o.children) this.look(c, person, shown, now, body);
  }

  /** Whether all its pictures are on the graphics card; sends the next one if this frame has sent none. */
  private pictured(job: Job, host: NewcomerHost): boolean {
    for (let t; (t = job.pictures.at(-1)); job.pictures.pop()) {
      if (this.sent.has(t)) continue;
      if (this.sending) return false;
      this.sending = true; this.sent.add(t); host.upload(t);
    }
    return true;
  }

  private done(job: Job): void { job.unit?.waits.delete(job.mesh); this.jobs.delete(job.mesh); }
}

/** `shown`: and neither it nor what holds it is hidden. */
function inScene(o: THREE.Object3D, scene: THREE.Scene, shown = false): boolean {
  let a: THREE.Object3D | null = o;
  while (a && a !== scene) { if (shown && !a.visible) return false; a = a.parent; }
  return !!a;
}
