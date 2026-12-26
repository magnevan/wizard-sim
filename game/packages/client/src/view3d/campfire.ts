/**
 * The fires people have lit in the wilds (the room's markers `fire` and `fire-0` on): two more logs laid across the one the scene
 * stands there, and the flames, smoke and glow the burning yard uses. Only the one nearest the picture's middle is drawn: they lie
 * further apart than a screen. The sim knows only which of them Water has put out (doused): those smoke on.
 */
import * as THREE from 'three';
import { cook, doused, fireOut, markerOf, nightFire, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { kitModel } from '../world/kit-render';
import { smokeMesh, tintSmoke } from '../world/kit-smoke';
import { BodyBurn } from './fx/body-burn';
import { MAX } from './fx/statuses';

/** Its tongues of flame: u along x, u up, u toward the camera, height, radius. */
const TONGUES = [[0, 0.55, 0, 2, 0.6], [-0.55, 0.45, 0.1, 1.3, 0.42], [0.5, 0.45, -0.1, 1.45, 0.45]] as const;
/** The logs across the scene's own: turned (rad), and their size beside the kit's. */
const LOGS = [0.9, 2.2], SIZE = 0.36;
/** How far from the picture's middle a fire is still drawn (u). */
const SEEN = 60;
const vec4s = (): THREE.Vector4[] => Array.from({ length: MAX }, () => new THREE.Vector4());

export class CampfireView {
  private group = tag(new THREE.Group(), 'props');
  private gas = { uP: { value: vec4s() }, uS: { value: vec4s() }, uS2: { value: vec4s() }, uClock: { value: 0 } };
  private burn = new BodyBurn(MAX, this.gas);
  private smoke = smokeMesh({ z: 0, r: 0.4, puffs: 10, life: 5, rise: 5.5, drift: 2.2, grow: 2.6 }, 1, 23);
  private glow: THREE.Mesh;
  private laid = false;

  constructor(parent: THREE.Object3D, fx: THREE.Object3D) {
    // its light on the ground: no lamp, which would build every shader again
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,150,50,1)'); r.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.42 }));
    tintSmoke(this.smoke, new THREE.Color('#b9b0a6'), new THREE.Color('#6a6166'), 0.4);
    this.glow.position.y = 0.06; this.smoke.position.y = 1.6;
    this.group.add(this.glow, this.smoke);
    this.group.visible = false;
    parent.add(this.group);
    fx.add(this.burn.mesh);
  }

  hide(): void { this.group.visible = false; this.burn.count = 0; }

  sync(w: World, t: number, ground: (x: number, y: number) => THREE.Vector3, mid: THREE.Vector3): void {
    let m: { x: number; y: number } | null = null, at = mid, near = SEEN, out = false;
    const camp = nightFire(w); // (a night camp's)
    for (let n = -2; ; n++) {
      const f = n < -1 ? camp : markerOf(w.def, n < 0 ? 'fire' : `fire-${n}`);
      if (!f && n >= 0) break;
      if (!f) continue;
      const p = ground(f.x, f.y), far = p.distanceTo(mid);
      if (far < near) { near = far; m = f; at = p.clone(); out = n > -2 && doused(w, n); }
    }
    if (!m) { this.hide(); return; }
    this.group.visible = true;
    this.group.position.copy(at);
    if (!this.laid) for (const turn of LOGS) {
      const log = kitModel('mossy-log');
      if (!log) break;
      const stand = new THREE.Group(); // (the model's own turn stays its own)
      stand.add(log); stand.rotation.y = turn; stand.scale.setScalar(SIZE); stand.position.y = 0.12;
      this.group.add(stand);
      this.laid = true;
    }
    // (a night camp's has burnt out by morning: night-camp.ts lays its ash)
    const ash = m === camp && fireOut(w);
    for (const o of this.group.children) o.visible = !ash;
    if (ash) { this.burn.count = 0; return; }
    this.gas.uClock.value = t;
    // (kept low under a pot)
    const fire = m, low = m === camp && cook(w) >= 0 ? 0.55 : 1;
    TONGUES.forEach(([dx, dy, dz, high, r], n) => {
      // (the effects are drawn in sim u; the world's scene is set off from it by `ground`)
      this.gas.uP.value[n].set(fire.x + dx, at.y + dy * low, fire.y + dz, high * low); this.gas.uS.value[n].set(1, 0, 0, 0); this.gas.uS2.value[n].set(0, r, n * 2.7, 0);
    });
    const wide = 7 + 0.35 * Math.sin(t * 11);
    this.glow.scale.set(wide, 1, wide);
    this.glow.visible = !out;
    this.burn.count = out ? 0 : TONGUES.length;
  }
}
