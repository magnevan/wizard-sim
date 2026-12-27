/**
 * The villager goblins carry off (sim carried.ts): the sledge, the rope to whoever pulls it, the rope round
 * whoever lies on it, and how they lie, struggle and get up. Read from the world alone.
 */
import * as THREE from 'three';
import { HAUL_PHASE, sledgeNow, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import sledgeUrl from '../../../../content/assets/goblins/sledge.glb?url';
import { modelLoader } from '../world/gltf';
import type { BodyFx } from './fx/infusion';
import { GROAN_S, UP, mix, smooth } from './patients';

/** u: how high the planks are, and a goblin's hands; and where the rope is tied to the sledge, ahead of its middle and over the ground. */
const DECK = 0.31, HANDS = 1.05, TIED = [1.45, 0.25] as const;
/** s a freed villager takes to get up. */
const RISES = 2.4;

/** How the villager lies on the sledge, writhing, and gets up once they are free; null for anybody else. */
export function carriedBodyFx(w: World, i: number, alpha: number): BodyFx | null {
  const s = sledgeNow(w);
  if (!s || s.who !== i) return null;
  const play = (move: string, t: number, lift: number): BodyFx => ({ lift, lean: 0, away: [1, 0], flash: 0, move, t, props: [] });
  if (s.phase !== HAUL_PHASE.free) return play('groan', ((w.clock[0] + alpha) / 60) % GROAN_S, DECK);
  const u = smooth((w.clock[0] + alpha - s.freed) / 60 / RISES);
  return u < 1 ? play('standup', mix(UP.flat, UP.feet, u), DECK * (1 - u)) : null;
}

export class CarriedView {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly sledge = new THREE.Group();
  private readonly straps = new THREE.Group();
  private readonly rope: THREE.Mesh;

  constructor(private readonly parent: THREE.Object3D) {
    this.group.name = 'carried-off';
    // (its front is +x)
    void modelLoader().loadAsync(sledgeUrl).then(({ scene }) => { scene.traverse((o) => { o.castShadow = o.receiveShadow = true; o.raycast = () => {}; }); this.sledge.add(scene); }).catch((e) => console.warn('no sledge to draw', e));
    const hemp = new THREE.MeshStandardMaterial({ color: 0xb98a3a, roughness: 1 });
    const part = (g: THREE.BufferGeometry, x: number, y: number, z: number, to: THREE.Object3D): THREE.Mesh => { const p = new THREE.Mesh(g, hemp); p.position.set(x, y, z); p.castShadow = p.receiveShadow = true; p.raycast = () => {}; to.add(p); return p; };
    for (const x of [-0.45, 0.05, 0.6]) part(new THREE.TorusGeometry(0.52, 0.055, 6, 20, Math.PI).scale(1, 0.95, 1).rotateY(Math.PI / 2), x, DECK, 0, this.straps);
    this.sledge.add(this.straps);
    this.rope = part(new THREE.CylinderGeometry(0.035, 0.035, 1, 5), 0, 0, 0, this.group);
    this.group.add(this.sledge);
  }

  sync(w: World, at: (i: number) => readonly [number, number], ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.group.parent) this.parent.add(this.group);
    const s = sledgeNow(w)!, [x, y] = s.phase === HAUL_PHASE.free ? [s.x, s.y] : at(s.who), a = s.face * Math.PI * 2, here = ground(x, y).clone();
    // (it lies along the slope it is on)
    const fore = ground(x + Math.cos(a) * 1.2, y + Math.sin(a) * 1.2).clone(), aft = ground(x - Math.cos(a) * 1.2, y - Math.sin(a) * 1.2).clone();
    this.sledge.position.copy(here); this.sledge.position.y = (fore.y + aft.y) / 2;
    this.sledge.rotation.set(0, -a, Math.atan2(fore.y - aft.y, 2.4), 'YXZ');
    this.straps.visible = s.phase !== HAUL_PHASE.free;
    this.sledge.updateMatrixWorld(true);
    const from = new THREE.Vector3(TIED[0], TIED[1], 0).applyMatrix4(this.sledge.matrix), to = s.by >= 0 ? ground(...at(s.by)).clone() : from.clone().add(new THREE.Vector3(Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5));
    if (s.by >= 0) to.y += HANDS; else to.y = ground(x + Math.cos(a) * 3.3, y + Math.sin(a) * 3.3).y + 0.05;
    const way = to.clone().sub(from), l = way.length() || 1;
    this.rope.position.copy(from).addScaledVector(way, 0.5); this.rope.scale.set(1, l, 1); this.rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.divideScalar(l));
  }

  hide(): void { this.group.removeFromParent(); }
}
