/**
 * Three chevrons on the ground ahead of a wizard, pulsing the way to go: for whoever is stuck, not as a standing sign.
 * The look is the young guard's arrow (guide.ts), so an arrow on the ground always means the same.
 */
import * as THREE from 'three';
import { MAX_SEATS } from '@wizard-sim/sim';
import { tag } from '../census';

/** u from the wizard to the first chevron, between chevrons, and how far short of the place they stop. */
const FIRST = 1.8, STEP = 0.9, SHORT = 0.8;

/** A chevron lying on the ground, pointing along +x. */
function chevron(): THREE.BufferGeometry {
  const s = new THREE.Shape([new THREE.Vector2(0.55, 0), new THREE.Vector2(-0.15, 0.6), new THREE.Vector2(-0.5, 0.6), new THREE.Vector2(0.2, 0), new THREE.Vector2(-0.5, -0.6), new THREE.Vector2(-0.15, -0.6)]);
  return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
}

type At = readonly [number, number];

export class GroundArrow {
  private group = new THREE.Group();
  private arrows: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[][] = [];

  constructor(private parent: THREE.Object3D) {
    tag(this.group, 'effects');
    const geo = chevron();
    for (let s = 0; s < MAX_SEATS; s++) {
      this.arrows.push([0, 1, 2].map(() => {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, depthWrite: false, depthTest: false }));
        m.renderOrder = 5;
        return m;
      }));
    }
  }

  hide(): void { this.group.removeFromParent(); }

  /** Each frame: `to(seat)` is where that seat is pointed (sim u), or undefined; `at` where it stands; `ground` a sim point's place in the scene. */
  sync(now: number, to: (seat: number) => At | undefined, at: (seat: number) => At, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.group.parent) this.parent.add(this.group);
    for (let s = 0; s < MAX_SEATS; s++) {
      const goal = to(s), [x, y] = goal ? at(s) : [0, 0], dx = goal ? goal[0] - x : 0, dy = goal ? goal[1] - y : 0, d = Math.hypot(dx, dy) || 1;
      this.arrows[s].forEach((m, k) => {
        const u = FIRST + k * STEP;
        // in the scene only while it shows, so idle arrows cost the frame nothing
        if (!goal || u > d - SHORT) { m.removeFromParent(); return; }
        if (!m.parent) this.group.add(m);
        m.position.copy(ground(x + (dx / d) * u, y + (dy / d) * u));
        m.position.y += 0.12;
        m.rotation.y = -Math.atan2(dy, dx);
        m.material.opacity = 0.45 + 0.45 * Math.max(0, Math.sin(now / 160 - k * 1.1));
      });
    }
  }
}
