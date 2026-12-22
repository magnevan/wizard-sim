/**
 * The ward line's two heaps, drawn in grey (sim flame.ts): trunks that sink and char as they burn, tongues of flame
 * while one is alight (lower while it is stamped on), and a bar over it for how much has burned. All of it is read from
 * w.flame, so a rollback needs nothing undone. The pylons, stumps and low wall are the scene's.
 */
import * as THREE from 'three';
import { FLAME, FW, W_LEN, heapSpan, stamping, type World } from '@wizard-sim/sim';

const TRUNKS = 9, FLAMES = 14, BAR = 5;
const WOOD = new THREE.Color(0x8a8378), CHAR = new THREE.Color(0x26211e);

interface Heap { group: THREE.Group; wood: THREE.MeshStandardMaterial; trunks: THREE.Group; flames: THREE.Mesh[]; bar: THREE.Group; fill: THREE.Mesh; light: THREE.PointLight }

export class FlameView {
  private heaps: Heap[] = [];

  constructor(parent: THREE.Object3D) {
    const flame = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.85, depthWrite: false });
    const tongue = new THREE.ConeGeometry(0.34, 1.6, 6).translate(0, 0.8, 0);
    for (let k = 0; k < 2; k++) {
      const [a, b] = heapSpan(k), w = b - a;
      const group = new THREE.Group(), trunks = new THREE.Group(), bar = new THREE.Group();
      const wood = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.95, emissive: 0xff5a10, emissiveIntensity: 0 });
      for (let n = 0; n < TRUNKS; n++) {
        const t = new THREE.Mesh(new THREE.BoxGeometry(2.6 + (n % 3) * 0.5, 0.5, 0.55), wood);
        t.position.set(-w / 2 + 1.5 + ((n * 5) % TRUNKS) * ((w - 3) / (TRUNKS - 1)), 0.25 + (n % 3) * 0.36, ((n * 7) % 5 - 2) * 0.28);
        t.rotation.set(0, ((n * 11) % 7 - 3) * 0.22, ((n * 3) % 5 - 2) * 0.08);
        t.castShadow = true;
        trunks.add(t);
      }
      const flames: THREE.Mesh[] = [];
      for (let n = 0; n < FLAMES; n++) {
        const m = new THREE.Mesh(tongue, flame);
        m.position.set(-w / 2 + 0.6 + n * ((w - 1.2) / (FLAMES - 1)), 0.4, ((n * 5) % 3 - 1) * 0.5);
        flames.push(m);
        group.add(m);
      }
      const back = new THREE.Mesh(new THREE.BoxGeometry(BAR + 0.14, 0.34, 0.1), new THREE.MeshBasicMaterial({ color: 0x14100e }));
      const fill = new THREE.Mesh(new THREE.BoxGeometry(1, 0.22, 0.12).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: 0xffb040 }));
      fill.position.set(-BAR / 2, 0, 0.02);
      bar.add(back, fill);
      bar.position.y = 3.4;
      const light = new THREE.PointLight(0xff7a20, 0, 16, 1.4);
      light.position.y = 2;
      group.add(trunks, bar, light);
      parent.add(group);
      this.heaps.push({ group, wood, trunks, flames, bar, fill, light });
    }
  }

  sync(w: World, now: number, ground: (x: number, y: number) => THREE.Vector3): void {
    const f = w.flame, t = now / 1000;
    this.heaps.forEach((h, k) => {
      h.group.visible = !!f;
      if (!f) return;
      const [a, b] = heapSpan(k), at = k * W_LEN, burned = f.wedge[at + FW.burned], lit = !!f.wedge[at + FW.lit];
      h.group.position.copy(ground((a + b) / 2, FLAME.lineY));
      let stamped = false;
      if (lit) for (let i = 0; i < w.bodies.kind.length; i++) if (f.tag[i] && stamping(w, i)) stamped = true;
      // ash: what is left lies flat and black, and nobody has to step round it
      h.trunks.scale.y = 1 - 0.85 * burned;
      h.wood.color.copy(WOOD).lerp(CHAR, Math.min(1, burned * 1.4));
      h.wood.emissiveIntensity = lit ? (stamped ? 0.15 : 0.35 + 0.1 * Math.sin(t * 9)) : 0;
      h.flames.forEach((m, n) => {
        m.visible = lit;
        m.scale.setScalar(stamped ? 0.35 : 0.8 + 0.35 * Math.sin(t * 11 + n * 2.3));
      });
      h.light.intensity = lit ? (stamped ? 5 : 16 + 3 * Math.sin(t * 13)) : 0;
      h.bar.visible = burned > 0 && burned < 1;
      h.fill.scale.x = Math.max(0.001, BAR * burned);
    });
  }
}
