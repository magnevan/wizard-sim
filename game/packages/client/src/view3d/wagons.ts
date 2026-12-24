/**
 * The haul road's runaway wagons, drawn (sim wagons.ts): standing with their load, rocking as goblins heave at them, rolling with
 * their wheels turning and dust behind, and wrecked: the first on its side with its load thrown out, the second down on its front. All of it is
 * worked out from the sim's state each frame, so a late joiner and a rollback see the same. Nothing is in the scene while nobody is near.
 * why: design/2026-12-24-the-wagons-and-the-bend
 */
import * as THREE from 'three';
import { MAX_SEATS, T, WAGON, WAGON_PHASE, markerOf, wagonOf, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { softPuff } from '../world/kit-lights';
import { kitModel } from '../world/kit-render';
import { hash } from './fx/math';

/** u from the road's head to the nearest wizard within which they are drawn. */
const NEAR = 75;
/** A wheel's radius, u (kit note), and how far to the front and the back of its middle the ground is asked for the slope. */
const WHEEL = 0.51, AXLE = 1.7;
/** Puffs of dust behind each, u rolled between two, s one lasts; and the puffs of the wreck. */
const TRAIL = 14, EVERY = 0.8, LASTS = 1.1, CLOUD = 12;
/** s the wreck takes to settle. The first lies on its side, towards the rock: how far it tips (radians), u its middle is lifted by its side, and where its load lands, u across and ahead of it, with its turn. The second, its axle gone, sags on its front and keeps its load. */
const SETTLES = 0.7, TIP = 1.45, SIDE = 1, SPILL = [-1.4, 1, 0.35] as const, SAG = [0.13, -0.16] as const;

type Ground = (x: number, y: number) => THREE.Vector3;
const BACK = new THREE.Quaternion(), TURN = new THREE.Quaternion(), NONE = new THREE.Quaternion(), LAND = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const ease = (k: number): number => { const e = Math.max(0, Math.min(1, k)); return e * (2 - e); };

interface Drawn { group: THREE.Group; body: THREE.Object3D; wheels: THREE.Object3D[]; load: THREE.Object3D | null; rest: THREE.Vector3; /** How far under its origin the load's underside is, u. */ under: number; dust: THREE.Sprite[] }

export class WagonsView {
  private group = tag(new THREE.Group(), 'ground');
  private drawn: Drawn[] = [];
  private mat = new THREE.SpriteMaterial({ map: softPuff(), color: 0xcdbb9f, transparent: true, depthWrite: false });
  constructor(private parent: THREE.Object3D) { this.group.name = 'wagons'; }

  private make(): void {
    const body = kitModel('quarry-wagon');
    if (!body) return;   // (asked again next frame)
    const group = new THREE.Group(), wheels = [0, 1, 2, 3].map((n) => body.getObjectByName(`wheel-${n}`)).filter((o): o is THREE.Object3D => !!o), load = body.getObjectByName('load') ?? null;
    body.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    group.add(body);
    const under = load ? -new THREE.Box3().setFromObject(load).min.y + load.getWorldPosition(new THREE.Vector3()).y : 0;
    const dust = Array.from({ length: TRAIL + CLOUD }, () => { const s = new THREE.Sprite(this.mat.clone()); s.raycast = () => {}; s.visible = false; this.group.add(s); return s; });
    this.group.add(group);
    this.drawn.push({ group, body, wheels, load, rest: load?.position.clone() ?? new THREE.Vector3(), under, dust });
  }

  sync(w: World, alpha: number, ground: Ground): void {
    const o = markerOf(w.def, 'quarry-mouth'), b = w.bodies;
    let near = false;
    if (o) for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && Math.hypot(b.x[s] - o.x, b.y[s] - o.y) < NEAR) near = true;
    if (!near) { this.hide(); return; }
    if (this.drawn.length < WAGON.at.length) this.make();
    if (!this.group.parent) this.parent.add(this.group);
    const now = (w.clock[0] + alpha) / 60;
    this.drawn.forEach((d, k) => {
      const g = wagonOf(w, k), t = (g.t + alpha) / 60, rolling = g.phase === WAGON_PHASE.roll, wreck = g.phase === WAGON_PHASE.wreck, on = rolling ? (g.speed * alpha) / 60 : 0;
      // heaved at, it rocks against its wheels, a little further each time
      const heave = g.phase === WAGON_PHASE.heave ? Math.max(0, Math.sin(t * 11)) * 0.16 * (0.4 + t / WAGON.heave) : 0;
      const x = g.x + on + heave, y = g.y, run = g.run + on + heave;
      const mid = ground(x, y), front = ground(x + AXLE, y).y, back = ground(x - AXLE, y).y, down = wreck ? ease(t / SETTLES) : 0, over = k ? 0 : down;
      d.group.position.set(mid.x, (front + back) / 2 + SIDE * over, mid.z);
      d.group.rotation.set(0, Math.PI / 2 + (k ? -0.22 : 0.3) * down, 0);
      d.body.rotation.order = 'YXZ';
      // (its front is +z: the slope tips it about x, the jolts too; the wreck lies on its side)
      const jolt = rolling ? Math.min(1, g.speed / 6) * (0.025 * Math.sin(run * 2.3 + k) + 0.018 * Math.sin(run * 5.1)) : 0;
      d.body.rotation.set(Math.atan2(back - front, 2 * AXLE) * (1 - down) + jolt + (k ? SAG[0] * down : 0), 0, k ? SAG[1] * down + jolt * 0.8 : -TIP * down + jolt * 0.8);
      for (const wh of d.wheels) wh.rotation.x = run / WHEEL;
      if (d.load && !k) {
        // the load goes on where the wagon tipped, and comes down beside it on the road (counted on the ground, whichever way the wagon lies)
        const fly = wreck ? Math.min(1, t / 0.55) : 0;
        BACK.copy(d.body.quaternion).invert();
        d.load.position.copy(d.rest).applyQuaternion(d.body.quaternion).lerp(LAND.set(SPILL[0], d.under - SIDE * over, SPILL[1]), fly);
        d.load.position.y += 1.3 * Math.sin(Math.PI * fly);
        d.load.position.applyQuaternion(BACK);
        d.load.quaternion.copy(BACK).multiply(TURN.setFromAxisAngle(UP, SPILL[2] * fly)).slerp(NONE, 1 - fly);
      }
      this.dust(d, g.phase, t, run, x, y, now, k, ground, g.thrown);
    });
  }

  private dust(d: Drawn, phase: number, t: number, run: number, x: number, y: number, now: number, k: number, ground: Ground, thrown: boolean): void {
    const speed = Math.max(1, Math.min(WAGON.most, Math.sqrt(2 * WAGON.gathers * Math.max(0.01, run)))), newest = Math.floor(run / EVERY), wreck = phase === WAGON_PHASE.wreck;
    d.dust.forEach((s, j) => {
      let px: number, py: number, age: number, size: number, up: number, most: number;
      if (j < TRAIL) {
        // the last puffs of its trail, each where the wheels were as it left them
        const n = newest - j, back = run - n * EVERY;
        age = (wreck ? t : 0) + back / speed;
        if (n < 1 || age > LASTS || phase < WAGON_PHASE.roll) { s.visible = false; return; }
        const h = hash(n * 1.7 + k * 31);
        px = x - WAGON.long + 0.6 - back; py = y + (n % 2 ? 1 : -1) * (0.9 + 0.4 * h); size = 1.7 + 2.4 * age + 0.8 * h; up = 0.25 + 0.7 * age; most = 0.34;
      } else {
        // the wreck's cloud
        const n = j - TRAIL, h = hash(n * 2.9 + k * 7), a = (n / CLOUD) * 6.283 + h;
        age = t / 1.7;
        if (!wreck || age > LASTS) { s.visible = false; return; }
        const r = (0.8 + 2.6 * h) * ease(age * 1.4);
        px = x + (thrown ? 0.5 : WAGON.long - 0.6) + Math.cos(a) * r; py = y + Math.sin(a) * r; size = 2.2 + 2.8 * ease(age) + h; up = 0.6 + (0.6 + 1.6 * h) * ease(age); most = 0.4;
      }
      const at = ground(px, py), k1 = age / LASTS;
      s.visible = true; s.position.set(at.x, at.y + Math.max(up, size * 0.42), at.z); s.scale.setScalar(size);
      s.material.rotation = hash(j) * 6 + now * 0.2; s.material.opacity = most * (1 - k1) * Math.min(1, age * 9);
    });
  }

  hide(): void { this.group.removeFromParent(); }
}
/** s into the heave of wagon `k`: how far a goblin at it leans into it, radians. */
export const heaveLean = (w: World, k: number, alpha: number): number => { const t = (wagonOf(w, k).t + alpha) / T(1); return Math.min(1, t / 0.2) * (0.38 + 0.12 * Math.max(0, Math.sin(t * 11))); };
