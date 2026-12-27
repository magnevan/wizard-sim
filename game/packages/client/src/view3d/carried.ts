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
const DECK = 0.42, HANDS = 1.05, TIED = [1.45, 0.25] as const;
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
  /** The rope as it lies there with nobody at its end. */
  private readonly slack: THREE.Mesh;
  private readonly rope: THREE.Mesh;

  constructor(private readonly parent: THREE.Object3D) {
    this.group.name = 'carried-off';
    // (its front is +x)
    void modelLoader().loadAsync(sledgeUrl).then(({ scene }) => { scene.traverse((o) => { o.castShadow = o.receiveShadow = true; o.raycast = () => {}; }); this.sledge.add(scene); }).catch((e) => console.warn('no sledge to draw', e));
    const hemp = new THREE.MeshStandardMaterial({ color: 0xd9b26a, roughness: 1 });
    const part = (g: THREE.BufferGeometry, x: number, y: number, z: number, to: THREE.Object3D): THREE.Mesh => { const p = new THREE.Mesh(g, hemp); p.position.set(x, y, z); p.castShadow = p.receiveShadow = true; p.raycast = () => {}; to.add(p); return p; };
    // (over the chest, the belly and the shins: how far along, and how high each stands off the planks)
    for (const [x, high] of [[-0.42, 0.68], [0.06, 0.62], [0.68, 0.36]]) part(new THREE.TorusGeometry(0.46, 0.05, 6, 20, Math.PI).scale(1, high / 0.46, 1).rotateY(Math.PI / 2), x, DECK, 0, this.straps);
    // (a pale sheet under them, so that somebody in brown stands out from the planks)
    const sheet = part(new THREE.CapsuleGeometry(0.42, 1.25, 4, 12).rotateZ(Math.PI / 2).scale(1, 0.16, 1.1), 0.05, DECK - 0.05, 0, this.sledge); sheet.material = new THREE.MeshStandardMaterial({ color: 0xe9dcb8, roughness: 1 });
    this.slack = part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[TIED[0], TIED[1], 0], [1.75, 0.06, 0.1], [2.2, 0.05, 0.42], [2.65, 0.05, 0.2], [3.0, 0.05, -0.25], [2.7, 0.05, -0.5]].map((p) => new THREE.Vector3(...(p as [number, number, number])))), 28, 0.05, 5), 0, 0, 0, this.sledge);
    this.sledge.add(this.straps);
    this.rope = part(new THREE.CylinderGeometry(0.05, 0.05, 1, 5), 0, 0, 0, this.group);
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
    this.rope.visible = s.by >= 0; this.slack.visible = s.by < 0;
    if (s.by < 0) return;
    const from = new THREE.Vector3(TIED[0], TIED[1], 0).applyMatrix4(this.sledge.matrix), to = ground(...at(s.by)).clone(); to.y += HANDS;
    const way = to.clone().sub(from), l = way.length() || 1;
    this.rope.position.copy(from).addScaledVector(way, 0.5); this.rope.scale.set(1, l, 1); this.rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.divideScalar(l));
  }

  hide(): void { this.group.removeFromParent(); }
}
