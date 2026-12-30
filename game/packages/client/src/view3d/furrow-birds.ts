/**
 * White birds that follow the ox as they follow a plough (sim furrow-land.ts): now and then a few fly over the picture towards where he
 * is, so a party that has met nobody still has a way to go. They come out of the clock alone, so everybody sees the same ones.
 * why: design/2026-12-29-the-long-furrow
 */
import * as THREE from 'three';
import { tag } from '../census';
import { hash } from './fx/math';

/** Birds in a flight; s from one flight to the next, and that it is in the air; u/s; u over the ground; and u from him within which there are none. */
const FLIGHT = { n: 5, every: 14, flies: 8, speed: 11, high: 9, near: 24 } as const;

export class FurrowBirds {
  private readonly group = tag(new THREE.Group(), 'bodies');
  private readonly wings: [THREE.Mesh, THREE.Mesh][] = [];

  constructor(parent: THREE.Object3D) {
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x8a8880, emissiveIntensity: 0.35 });
    const wing = new THREE.BufferGeometry(), body = new THREE.SphereGeometry(0.16, 8, 6).scale(2.3, 0.8, 0.8);
    // (its front is +x, its root along x at 0, and it reaches out along +z, swept back)
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0.24, 0, 0, -0.24, 0, 0, -0.02, 0.05, 0.62, -0.02, 0.05, 0.62, -0.24, 0, 0, -0.42, 0, 1.15], 3)); wing.computeVertexNormals();
    for (let n = 0; n < FLIGHT.n; n++) {
      const bird = new THREE.Group(), l = new THREE.Mesh(wing, white), r = new THREE.Mesh(wing, white);
      r.scale.z = -1; bird.add(new THREE.Mesh(body, white), l, r); this.wings.push([l, r]); this.group.add(bird);
    }
    this.group.traverse((o) => { o.castShadow = (o as THREE.Mesh).isMesh; o.raycast = () => {}; });
    parent.add(this.group);
  }

  /** `t`: the clock, s; `eye`: the picture's middle; `him`: where the ox is; `on`: whether they still have a way to show. */
  sync(t: number, eye: THREE.Vector3, him: THREE.Vector3, on: boolean): void {
    const dx = him.x - eye.x, dz = him.z - eye.z, far = Math.hypot(dx, dz), into = t % FLIGHT.every, flight = Math.floor(t / FLIGHT.every);
    this.group.visible = on && far > FLIGHT.near && into < FLIGHT.flies;
    if (!this.group.visible) return;
    const ux = dx / far, uz = dz / far, gone = (into - FLIGHT.flies / 2) * FLIGHT.speed;
    this.group.children.forEach((bird, n) => {
      const s = flight * 7.1 + n * 3.7, back = gone - Math.abs(n - 2) * 1.8 - hash(s), side = (n - 2) * 1.9 + (hash(s + 1) - 0.5) + 5 * (hash(flight * 1.3) - 0.5);
      bird.position.set(eye.x + ux * back - uz * side, eye.y + FLIGHT.high + 0.5 * Math.sin(t * 1.3 + n), eye.z + uz * back + ux * side);
      bird.rotation.y = -Math.atan2(uz, ux);
      const beat = Math.sin(t * 9 + n * 1.9) * 0.55; this.wings[n][0].rotation.x = -beat; this.wings[n][1].rotation.x = beat;
    });
  }
  dispose(): void { this.group.removeFromParent(); this.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose(); } }); }
}
