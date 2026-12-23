/**
 * Looks too heavy or too many to compile behind the loading screen (a shield's and a ward's elements, and every pair of
 * them): their programs are handed to the driver in play, one at a time, and whoever wants one early draws something
 * simpler until it is ready, so nobody waits for it. why: code/2026-12-23-shields-ready-soon-after-load
 */
import type * as THREE from 'three';

type Prog = { isReady(): boolean };

export class FirstUse {
  /** Off (labs, stills, the bench), everything counts as ready and compiles as it is drawn, so a picture never depends on the driver's speed. */
  hold = false;
  /** Still to hand over, the next first. */
  private queue: THREE.Mesh[] = [];
  private compiling = new Set<THREE.Mesh>();
  private done = new WeakSet<THREE.Mesh>();

  /** Make `mesh`'s program when there is time. It is never drawn itself, and the stage's warm-up passes it over. */
  later(mesh: THREE.Mesh): void { mesh.visible = false; mesh.userData.later = true; this.queue.push(mesh); }

  /** Whether what `mesh` (given to later()) wears can be drawn without a wait; if not, its program is made next. */
  ready(mesh: THREE.Mesh): boolean {
    if (!this.hold || this.done.has(mesh)) return true;
    const i = this.queue.indexOf(mesh);
    if (i > 0) { this.queue.splice(i, 1); this.queue.unshift(mesh); }
    return false;
  }

  /** Once a frame: hand over the next when the last has finished (`program`, of a mesh's material). */
  step(compile: (mesh: THREE.Mesh) => void, program: (m: THREE.Material) => Prog | undefined): void {
    for (const m of this.compiling) if (program(m.material as THREE.Material)?.isReady() ?? true) { this.compiling.delete(m); this.done.add(m); }
    const next = this.compiling.size ? undefined : this.queue.shift();
    if (next) { compile(next); this.compiling.add(next); }
  }
}
