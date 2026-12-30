/** What the heavy things of the king's fight throw up where they come down: dust, clods of turf and splinters of stone (view3d/oath-army.ts, oath-slab.ts). */
import * as THREE from 'three';
import { moodLit } from '../world/mood';
import { hash } from './fx/math';
import { clodShape, puffMap } from './oath-marks';

const TAU = Math.PI * 2;
/** The most at once, puffs and clods of each, s one lasts, and u/s² that the clods fall. */
const MOST = 7, PUFFS = 9, CLODS = 14, LASTS = 0.95, FALLS = 22;

interface Thud { x: number; y: number; z: number; at: number; /** How far it goes, 1 for a sword's blow. */ big: number; stone: boolean; seed: number }

export class Thuds {
  readonly group = new THREE.Group();
  private all: Thud[] = [];
  private readonly puffs: THREE.Sprite[] = [];
  private readonly clods: THREE.InstancedMesh;
  private readonly chips: THREE.InstancedMesh;
  private readonly o = new THREE.Object3D();
  private made = 0;
  constructor() {
    const map = puffMap();
    for (let j = 0; j < MOST * PUFFS; j++) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: j % 3 ? '#b3a286' : '#85735c', transparent: true, depthWrite: false, rotation: hash(j * 4.7) * TAU })); p.visible = false; p.renderOrder = 2; this.puffs.push(p); }
    const many = (g: THREE.BufferGeometry, m: THREE.MeshStandardMaterial): THREE.InstancedMesh => { moodLit(m); const i = new THREE.InstancedMesh(g, m, MOST * CLODS); i.castShadow = true; i.frustumCulled = false; i.count = 0; return i; };
    this.clods = many(clodShape(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    this.chips = many(new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ color: '#a8a395', roughness: 0.95, flatShading: true }));
    for (const m of [...this.puffs, this.clods, this.chips]) { m.raycast = () => {}; this.group.add(m); }
  }
  /** `t`: s, the clock sync goes by. */
  add(at: THREE.Vector3, t: number, big: number, stone = false): void { this.all.push({ x: at.x, y: at.y, z: at.z, at: t, big, stone, seed: this.made++ * 3.7 }); if (this.all.length > MOST) this.all.shift(); }
  sync(t: number): void {
    this.all = this.all.filter((d) => t >= d.at - 0.05 && t - d.at < LASTS);
    let n = 0, c = 0, s = 0;
    for (const d of this.all) {
      const age = Math.max(0, t - d.at), u = age / LASTS;
      for (let j = 0; j < PUFFS; j++) {
        const p = this.puffs[n++], a = ((j + 0.7 * hash(j * 6.1 + d.seed)) / PUFFS) * TAU, far = d.big * (0.3 + 2 * (0.5 + 0.5 * hash(j * 2.9 + d.seed))) * (1 - (1 - u) ** 2.6), big = d.big * (0.9 + 0.8 * hash(j * 8.7 + d.seed)) * (0.5 + 1.1 * Math.sqrt(u));
        p.visible = true; p.position.set(d.x + Math.cos(a) * far, d.y + big * 0.3 + 1.1 * u * hash(j * 1.9), d.z + Math.sin(a) * far); p.scale.setScalar(big); p.material.opacity = 0.8 * (1 - u) ** 1.5 * Math.min(1, age * 30);
      }
      for (let j = 0; j < CLODS; j++) {
        const own = (q: number): number => hash(j * 3.7 + d.seed + q), a = own(0) * TAU, fast = d.big * (1.6 + 3.2 * own(1)), up = 3.4 + 3.6 * own(2), h = up * age - (FALLS / 2) * age * age;
        if (h < -0.1) continue;
        const big = (0.12 + 0.2 * own(3)) * Math.sqrt(d.big);
        this.o.position.set(d.x + Math.cos(a) * fast * age, d.y + h, d.z + Math.sin(a) * fast * age); this.o.rotation.set(own(4) * 6 + age * 9, own(5) * 6, age * 7); this.o.scale.set(big, big * 0.8, big * 1.1); this.o.updateMatrix();
        if (d.stone && j % 3) this.chips.setMatrixAt(s++, this.o.matrix); else this.clods.setMatrixAt(c++, this.o.matrix);
      }
    }
    for (; n < this.puffs.length; n++) this.puffs[n].visible = false;
    this.clods.count = c; this.chips.count = s; this.clods.instanceMatrix.needsUpdate = this.chips.instanceMatrix.needsUpdate = true;
  }
}
