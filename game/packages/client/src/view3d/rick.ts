/**
 * The hay that Pots sets alight and the barn it creeps towards (sim rick.ts). The scene leaves the rick to this (`live`): it sinks and
 * blackens as it burns. The flames on the ground are the ground's own; here are those on the hay and up the barn's wall, and the smoke.
 * why: design/2026-12-29-pots-and-the-hay
 */
import * as THREE from 'three';
import { barnAlight, markerOf, RICK_PHASE, rickAlight, rickBurnt, rickPhase, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { pieceAlone, type KitData } from '../world/kit-render';
import { smokeMesh, tintSmoke } from '../world/kit-smoke';
import { BodyBurn } from './fx/body-burn';
import { MAX } from './fx/statuses';

const PIECE = 'dress.hay-rick';
/** u from the picture's middle within which it is drawn; how low the hay ends, a share of its height; and how dark. */
const NEAR = 70, ASH = 0.4, CHAR = new THREE.Color('#231d1a');
/** Tongues of flame on the hay: u along x and y from its middle, u up while it is whole, height, radius. Then on the barn: u along its wall, u up, height, radius. */
const HAY = [[0, 0, 1.7, 2.1, 0.8], [0.9, 0.5, 0.7, 1.5, 0.6], [-0.9, 0.5, 0.7, 1.6, 0.6], [0.2, 1.2, 0.4, 1.3, 0.55], [-0.5, -0.7, 1.1, 1.6, 0.6], [0.8, -0.5, 1, 1.4, 0.55]] as const;
const WALL = [[0, 0.1, 2.4, 0.7], [1, 0.1, 1.9, 0.6], [-1, 0.1, 2, 0.6], [0.5, 1.5, 1.8, 0.55], [-0.6, 1.7, 1.6, 0.5], [1.9, 0.1, 1.3, 0.5], [-1.9, 0.1, 1.4, 0.5]] as const;
const vec4s = (): THREE.Vector4[] => Array.from({ length: MAX }, () => new THREE.Vector4());

export class RickView {
  private group = tag(new THREE.Group(), 'props');
  private hay: THREE.Group | null = null;
  private skins: { m: THREE.MeshStandardMaterial; c: THREE.Color }[] = [];
  private of: KitData | null = null;
  private piece: KitData['instances'][number] | undefined;
  private gas = { uP: { value: vec4s() }, uS: { value: vec4s() }, uS2: { value: vec4s() }, uClock: { value: 0 } };
  private burn = new BodyBurn(MAX, this.gas);
  private smokes = [31, 47].map((seed) => smokeMesh({ z: 0, r: 0.7, puffs: 12, life: 6, rise: 7, drift: 2.4, grow: 3 }, 1, seed));

  constructor(parent: THREE.Object3D, fx: THREE.Object3D) {
    this.group.name = 'the hay Pots burns'; this.group.visible = false;
    for (const s of this.smokes) { tintSmoke(s, new THREE.Color('#8f867e'), new THREE.Color('#4a4347'), 0.3); this.group.add(s); }
    parent.add(this.group); fx.add(this.burn.mesh);
  }
  hide(): void { this.group.visible = false; this.burn.count = 0; }

  sync(w: World, data: KitData, t: number, eye: THREE.Vector3, ground: (x: number, y: number) => THREE.Vector3): void {
    const m = markerOf(w.def, 'rick'), to = markerOf(w.def, 'rick-barn');
    if (!m || !to) { this.hide(); return; }
    if (this.of !== data) { this.of = data; this.hay?.removeFromParent(); this.hay = null; for (const { m: k } of this.skins) k.dispose(); this.skins = []; this.piece = data.instances.find((q) => q.live && q.p === PIECE); }
    const at = ground(m.x, m.y).clone();
    if (Math.hypot(at.x - eye.x, at.z - eye.z) > NEAR) { this.hide(); return; }
    this.group.visible = true;
    const it = this.hay ? null : this.piece, g = it ? pieceAlone(it) : null;
    if (g) {
      // (its own skin: the other ricks of the land stay as they are)
      const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
      g.traverse((o) => {
        const q = o as THREE.Mesh; if (!q.isMesh) return;
        const mine = (s: THREE.Material): THREE.Material => { let k = own.get(s); if (!k) { k = s.clone() as THREE.MeshStandardMaterial; k.onBeforeCompile = s.onBeforeCompile; k.customProgramCacheKey = s.customProgramCacheKey; own.set(s, k); if (k.color) this.skins.push({ m: k, c: k.color.clone() }); } return k; };
        q.material = Array.isArray(q.material) ? q.material.map(mine) : mine(q.material);
      });
      g.position.y = at.y; this.group.add(g); this.hay = g; g.userData.tall = g.scale.y;
    }
    const gone = rickBurnt(w), hot = rickAlight(w), wall = barnAlight(w), lost = rickPhase(w) === RICK_PHASE.lost;
    if (this.hay) this.hay.scale.y = (this.hay.userData.tall as number) * (1 - (1 - ASH) * gone);
    for (const { m: k, c } of this.skins) k.color.copy(c).lerp(CHAR, Math.min(1, gone * 1.6));
    this.gas.uClock.value = t;
    let n = 0;
    const flame = (x: number, up: number, y: number, high: number, r: number): void => { this.gas.uP.value[n].set(x, up, y, high); this.gas.uS.value[n].set(1, 0, 0, 0); this.gas.uS2.value[n].set(0, r, n * 2.7, 0); n++; };
    if (hot) { const low = 1 - (1 - ASH) * gone; for (const [dx, dy, up, high, r] of HAY) flame(m.x + dx, at.y + up * low, m.y + dy, high * (1 - 0.5 * gone), r); }
    const foot = ground(to.x, to.y).clone(), d = Math.hypot(to.x - m.x, to.y - m.y) || 1, ux = (to.x - m.x) / d, uy = (to.y - m.y) / d;
    if (wall) for (const [along, up, high, r] of WALL) flame(to.x - uy * along, foot.y + up, to.y + ux * along, high, r);
    this.burn.count = n;
    const [hay, barn] = this.smokes;
    hay.visible = hot || (gone > 0.3 && rickPhase(w) !== RICK_PHASE.whole); hay.position.set(at.x, at.y + 1.4, at.z);
    barn.visible = wall || lost; barn.position.set(foot.x, foot.y + 2.6, foot.z);
  }
}
