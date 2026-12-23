/**
 * Where a hop would put you, while the sergeant's lesson asks for one (drum-text.ts hopAsked): a faint ring on the
 * ground on the far side of you from the cursor, moving with it. It goes with the step.
 */
import * as THREE from 'three';
import { MAX_SEATS, hopLanding, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { hopAsked } from '../drum-text';

const COLOR = 0xfff0c0;
/** u: the ring's outer edge, about a wizard's own footprint drawn large enough to read on the sand. */
const R = 0.75;

export class HopMark {
  private group = new THREE.Group();
  private marks: THREE.Group[] = [];

  constructor(private parent: THREE.Object3D) {
    tag(this.group, 'effects');
    const mat = (opacity: number) => new THREE.MeshBasicMaterial({ color: COLOR, transparent: true, opacity, depthWrite: false, depthTest: false });
    const ring = new THREE.RingGeometry(R - 0.14, R, 40).rotateX(-Math.PI / 2), disc = new THREE.CircleGeometry(R - 0.14, 40).rotateX(-Math.PI / 2);
    const edge = mat(0.65), fill = mat(0.18);
    // drawn over what stands there: a hop toward her lands at her feet
    const over = (g: THREE.BufferGeometry, m: THREE.Material) => Object.assign(new THREE.Mesh(g, m), { renderOrder: 4 });
    for (let s = 0; s < MAX_SEATS; s++) this.marks.push(new THREE.Group().add(over(ring, edge), over(disc, fill)));
  }

  hide(): void { this.group.removeFromParent(); }

  /** Each frame: `mine(seat)` is whether that seat is played here; `ground` a sim point's place in the scene. */
  sync(w: World, now: number, mine: (seat: number) => boolean, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.group.parent) this.parent.add(this.group);
    for (let s = 0; s < MAX_SEATS; s++) {
      const m = this.marks[s];
      // (a conjured guard has its own retreat, which goes elsewhere)
      if (!mine(s) || !w.seats.active[s] || w.seats.guard[s] || !hopAsked(w, s)) { m.removeFromParent(); continue; }
      if (!m.parent) this.group.add(m);
      const [x, y] = hopLanding(w, s);
      m.position.copy(ground(x, y));
      m.position.y += 0.1;
      m.scale.setScalar(1 + 0.06 * Math.sin(now / 200));
    }
  }
}
