/**
 * The shadow town's lamps (sim trip.ts): an iron street lamp, dark or burning, and the pool of light no shade comes into. The pool is
 * drawn as wide as the rule is, so where it ends is where they stop. Read from the world each frame.
 */
import * as THREE from 'three';
import { MAX_LAMPS, TRIP, townLamp, townLampHeat, townLampLit, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { LANTERN } from './kit-scene';
import { kitModel } from '../world/kit-render';

/** s a lamp takes to come up to its full light. */
const RISES = 0.7;
const WARM = 0xffb45a;

function glow(stops: readonly (readonly [number, number])[]): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of stops) r.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

interface Lamp { stand: THREE.Group; pool: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; halo: THREE.Sprite; k: number }

export class TownLamps {
  private group = tag(new THREE.Group(), 'props');
  private lamps: Lamp[] = [];
  private t = 0;
  constructor(private parent: THREE.Object3D) { this.group.name = 'town-lamps'; }

  hide(): void { this.group.removeFromParent(); }

  private make(at: THREE.Vector3): Lamp | null {
    const model = kitModel('iron-street-lamp');
    if (!model) return null;
    const stand = new THREE.Group(), light = { color: WARM, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    stand.add(model);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...light, map: glow([[0, 0.85], [0.35, 0.55], [0.62, 0.32], [0.82, 0.13], [0.93, 0.04], [1, 0]]) }));
    pool.position.y = 0.07; pool.scale.setScalar(TRIP.town.light * 2);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ ...light, map: glow([[0, 1], [0.22, 0.9], [0.5, 0.25], [1, 0]]) }));
    halo.position.set(...LANTERN['dress.iron-street-lamp']); halo.scale.setScalar(3.4);
    pool.raycast = halo.raycast = () => {};
    stand.position.copy(at); stand.add(pool, halo);
    this.group.add(stand);
    return { stand, pool, halo, k: 0 };
  }

  sync(w: World, t: number, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.group.parent) this.parent.add(this.group);
    const dt = Math.min(0.1, Math.max(0, t - this.t));
    this.t = t;
    for (let n = 0; n < MAX_LAMPS; n++) {
      const m = townLamp(w, n);
      if (!m) break;
      const l = (this.lamps[n] ??= this.make(ground(m.x, m.y))!);
      if (!l) return;
      l.k = Math.max(0, Math.min(1, l.k + (townLampLit(w, n) ? dt : -dt) / RISES));
      const flick = 0.94 + 0.06 * Math.sin(t * 9 + n * 2.1) * Math.sin(t * 5.3 + n);
      // (while the Fire is on it the lantern itself comes up; the light on the ground is only there once it burns)
      const glows = Math.max(l.k, 0.7 * townLampHeat(w, n));
      l.pool.visible = l.k > 0; l.halo.visible = glows > 0;
      l.pool.material.opacity = 0.62 * l.k * flick;
      l.halo.material.opacity = glows * flick;
    }
  }
}
