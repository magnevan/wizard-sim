/**
 * Three chevrons on the ground ahead of a wizard, pulsing the way to go, and one hanging over the thing itself where there is one to find: for whoever is stuck, not as a standing sign.
 * Any arrow on the ground is this one, so it always means the same.
 */
import * as THREE from 'three';
import { MAX_SEATS } from '@wizard-sim/sim';
import { tag } from '../census';

/** u from the wizard to the first chevron, between chevrons, and how far short of the place they stop. */
const FIRST = 1.8, STEP = 0.9, SHORT = 0.8;

/** u over the ground at the thing pointed to that the hanging chevron's middle is, and how far it bobs. */
const OVER = 3, BOB = 0.25;

/** A chevron pointing along +x, in the plane of the screen. */
export function chevron(): THREE.BufferGeometry {
  const s = new THREE.Shape([new THREE.Vector2(0.55, 0), new THREE.Vector2(-0.15, 0.6), new THREE.Vector2(-0.5, 0.6), new THREE.Vector2(0.2, 0), new THREE.Vector2(-0.5, -0.6), new THREE.Vector2(-0.15, -0.6)]);
  return new THREE.ShapeGeometry(s);
}

type At = readonly [number, number];

export class GroundArrow {
  private group = new THREE.Group();
  private hung: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private arrows: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[][] = [];

  constructor(private parent: THREE.Object3D) {
    tag(this.group, 'effects');
    const flat = chevron().rotateX(-Math.PI / 2), hanging = chevron().rotateZ(-Math.PI / 2);
    const mesh = (geo: THREE.BufferGeometry) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, depthWrite: false, depthTest: false }));
      m.renderOrder = 5;
      return m;
    };
    // seen against flowers or steps as pale as they are, so a larger dark one lies behind each
    const backed = (m: ReturnType<typeof mesh>) => {
      const dark = mesh(m.geometry);
      dark.material.color.set(0x2a1840); dark.renderOrder = 4; dark.scale.setScalar(1.35);
      m.add(dark);
      return m;
    };
    for (let s = 0; s < MAX_SEATS; s++) { this.arrows.push([0, 1, 2].map(() => backed(mesh(flat)))); this.hung.push(backed(mesh(hanging))); this.hung[s].scale.setScalar(1.25); }
  }

  hide(): void { this.group.removeFromParent(); }

  /** Each frame: `to(seat)` is where that seat is pointed (sim u), or undefined; `at` where it stands; `ground` a sim point's place in the scene; `hang`: the goal is a thing to find, so one hangs over it. */
  sync(now: number, to: (seat: number) => At | undefined, at: (seat: number) => At, ground: (x: number, y: number) => THREE.Vector3, hang = true): void {
    if (!this.group.parent) this.parent.add(this.group);
    for (let s = 0; s < MAX_SEATS; s++) {
      const goal = to(s), [x, y] = goal ? at(s) : [0, 0], dx = goal ? goal[0] - x : 0, dy = goal ? goal[1] - y : 0, d = Math.hypot(dx, dy) || 1;
      const h = this.hung[s];
      if (!goal || !hang) h.removeFromParent();
      else {
        if (!h.parent) this.group.add(h);
        h.position.copy(ground(goal[0], goal[1]));
        h.position.y += OVER + BOB * Math.sin(now / 260);
      }
      this.arrows[s].forEach((m, k) => {
        const u = FIRST + k * STEP;
        // in the scene only while it shows, so idle arrows cost the frame nothing
        if (!goal || u > d - SHORT) { m.removeFromParent(); return; }
        if (!m.parent) this.group.add(m);
        m.position.copy(ground(x + (dx / d) * u, y + (dy / d) * u));
        m.position.y += 0.12;
        m.rotation.y = -Math.atan2(dy, dx);
        m.material.opacity = 0.45 + 0.45 * Math.max(0, Math.sin(now / 160 - k * 1.1));
        (m.children[0] as typeof m).material.opacity = 0.6 * m.material.opacity;
      });
    }
  }
}
