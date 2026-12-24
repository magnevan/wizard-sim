/**
 * The water that runs out of the burst trough at the bend above the quarry, on to whoever stands under it (sim bend.ts BEND.leak): a
 * stream bent over the broken end and past his shoulder, its streaks running down it, and the splash where it lands. The puddle is the sim's own, drawn as
 * any water on the floor is. Nothing is in the scene while nobody is near. why: design/2026-12-24-the-wagons-and-the-bend
 */
import * as THREE from 'three';
import { BEND, KIND, MAX_BODIES, MAX_SEATS, byBend, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { canvasTex, softPuff } from '../world/kit-lights';

/** u to the nearest wizard within which it is drawn. */
const NEAR = 45;
/** Its way out of the trough, from the marker quarry-bend: u across and down, and u over the floor. It begins inside, where the boards hide its end, and the last of these is where it falls from. How thick it is there and at the floor, u; it is thin inside. */
const LIP = [[-0.1, -3.5, 2.68], [-0.5, -3.45, 2.72], [-0.95, -3.3, 2.72]] as const, THICK = [0.27, 0.2] as const;
/** Where it lands, from the same marker: over the brute's shoulder and in front of him, since straight on to his head it reads as a hat. */
const LANDS = [-0.5, -0.45] as const;
/** Turns of the streaks a second, and drops of the splash. */
const RUNS = 1.9, DROPS = 9;
/** Drops that run off whoever stands in it: how many, from how high, and how far round him. */
const OFF = 10, HIGH = 2.6, ROUND = 0.95;

const streaks = canvasTex(128, 32, (x) => {
  x.fillStyle = '#5fa9cb'; x.fillRect(0, 0, 32, 128);
  for (let i = 0; i < 26; i++) { x.fillStyle = i % 3 ? 'rgba(236,250,255,0.75)' : 'rgba(70,140,175,0.5)'; x.fillRect((i * 13) % 32, (i * 37) % 128, 1 + (i % 3), 20 + ((i * 17) % 34)); }
});

export class BendLeak {
  private group = tag(new THREE.Group(), 'ground');
  private map = streaks!.clone();
  private drops: THREE.Sprite[] = [];
  constructor(private parent: THREE.Object3D) {
    this.group.name = 'bend-leak';
    this.map.wrapS = this.map.wrapT = THREE.RepeatWrapping; this.map.repeat.set(2, 1);
  }

  private make(ground: (x: number, y: number) => THREE.Vector3, w: World): void {
    const [px, py] = byBend(w, [...LANDS]), lip = LIP.map(([x, y, z]) => { const [mx, my] = byBend(w, [x, y]), p = ground(mx, my); return p.clone().setY(p.y + z); }), a = lip[lip.length - 1], b = ground(px, py), pts: THREE.Vector3[] = lip.slice(0, -1);
    // along the trough, then down: half a parabola from its broken end to the puddle's middle
    for (let i = 0; i <= 10; i++) { const k = i / 10; pts.push(new THREE.Vector3(a.x + (b.x - a.x) * k, b.y + (a.y - b.y) * (1 - k * k) + 0.03, a.z + (b.z - a.z) * k)); }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 1, 8), pos = geo.attributes.position, uv = geo.attributes.uv, c = new THREE.Vector3(), v = new THREE.Vector3(), curve = new THREE.CatmullRomCurve3(pts);
    for (let i = 0; i < pos.count; i++) {
      const k = uv.getX(i); curve.getPointAt(k, c); v.fromBufferAttribute(pos, i).sub(c).multiplyScalar((THICK[0] + (THICK[1] - THICK[0]) * k) * Math.min(1, 0.15 + k * 5) * (1 + 0.18 * Math.sin(k * 17 + uv.getY(i) * 12))).add(c);
      pos.setXYZ(i, v.x, v.y, v.z); uv.setXY(i, uv.getY(i), 1 - k);
    }
    geo.computeVertexNormals();
    const stream = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: this.map, emissive: 0x3f8fb4, emissiveIntensity: 0.2, roughness: 0.25, transparent: true, opacity: 0.88, depthWrite: false }));
    stream.raycast = () => {};
    this.group.add(stream);
    for (let i = 0; i < DROPS + OFF; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softPuff(), color: 0xe4f6ff, transparent: true, depthWrite: false })); s.raycast = () => {}; s.userData.at = b.clone(); this.drops.push(s); this.group.add(s); }
  }

  sync(w: World, alpha: number, ground: (x: number, y: number) => THREE.Vector3): void {
    const [x, y] = byBend(w, BEND.leak), b = w.bodies;
    let near = false;
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && Math.hypot(b.x[s] - x, b.y[s] - y) < NEAR) near = true;
    if (!near) { this.hide(); return; }
    if (!this.group.children.length) this.make(ground, w);
    if (!this.group.parent) this.parent.add(this.group);
    const now = (w.clock[0] + alpha) / 60;
    this.map.offset.y = (now * RUNS) % 1;
    let wet = -1;
    for (let i = 0; i < MAX_BODIES; i++) if (b.kind[i] !== KIND.none && b.hp[i] > 0 && !b.frozen[i] && Math.hypot(b.x[i] - x, b.y[i] - y) < 1.2) wet = i;
    const under = wet < 0 ? undefined : ground(b.x[wet], b.y[wet]);
    this.drops.forEach((s, i) => {
      if (i >= DROPS) {
        const t = now * 1.25 + i / OFF, k = t % 1, a = (i * 2.4 + Math.floor(t) * 1.9) % 6.283, r = ROUND * Math.min(1, 0.7 + b.r[Math.max(0, wet)] * 0.3);
        s.visible = !!under;
        if (under) { s.position.set(under.x + Math.cos(a) * r, under.y + HIGH * (1 - k * k), under.z + Math.sin(a) * r * 0.8 + 0.2); s.scale.set(0.13, 0.34, 1); s.material.opacity = 0.9 * Math.min(1, (1 - k) * 5); }
        return;
      }
      const life = 0.42, t = now + (i * life) / DROPS, k = (t % life) / life, a = (i * 2.4 + Math.floor(t / life) * 1.7) % 6.283, r = 0.15 + 0.75 * k, at = s.userData.at as THREE.Vector3;
      s.position.set(at.x + Math.cos(a) * r, at.y + 0.1 + 1.9 * k * (1 - k), at.z + Math.sin(a) * r); s.scale.setScalar(0.3 + 0.35 * k); s.material.opacity = 0.75 * (1 - k);
    });
  }

  hide(): void { this.group.removeFromParent(); }
}
