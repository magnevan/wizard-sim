/**
 * The camp the party makes for the night (sim night-camp.ts), all of it laid out here since no scene knows where it will be: the fire's log (campfire.ts lays the rest and burns it), the stone and the
 * lookout's log, bedrolls, the stakes at each way in
 * with what has been set between them, the pot over the fire while somebody cooks, and the fire's light on everything round it. That
 * light is a number the world's lit materials read (world/mood.ts mdFire): a lamp more in the scene would build every shader again.
 */
import * as THREE from 'three';
import { HOUR, MAX_SEATS, NIGHT_SIDES, bellAt, cameBy, cook, nightBed, nightFire, nightLookout, nightSide, nightStone, snareAt, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { kitModel } from '../world/kit-render';
import { MOOD_U, moodLitAll } from '../world/mood';

/** The fire's light in the evening and at night: beside the sky's, the same fire does more in the dark. */
const LIGHT = { dusk: 2.6, night: 6 };
/** u from the middle of a way in to its stakes. */
const HALF = 1.7;
const mat = (color: number, rough = 1, metal = 0): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const wool = (color: number): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness: 1, vertexColors: true });
const MATS = { wood: mat(0xa88454), rope: mat(0xdcc08a), bronze: mat(0xc8871c, 0.35, 0.45), rag: mat(0xc0392b), iron: mat(0x3c3a44, 0.6, 0.2), wool: [0x8a3226, 0x2c4672, 0x47602f, 0x5c3a62].map(wool), linen: wool(0xb59f74), pillow: mat(0xc2ad82) };

const add = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; o.raycast = () => {}; g.add(o); return o; };
const tube = (pts: readonly THREE.Vector3[], r: number, n = 14, closed = false): THREE.TubeGeometry => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...pts], closed), n, r, 6, closed);
const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** A cloth lying on the ground, `w` by `d` u, `h` u thick in the middle and down to the ground at its edges, creased, with a band of `trim` across each end. */
function cloth(w: number, d: number, h: number, seed: number, trim: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(w, d, 16, 22).rotateX(-Math.PI / 2), at = geo.getAttribute('position'), col = new Float32Array(at.count * 3), light = new THREE.Color(trim);
  for (let n = 0; n < at.count; n++) {
    const x = at.getX(n), z = at.getZ(n), u = (2 * x) / w, v = (2 * z) / d;
    const crease = Math.sin(x * 5 + z * 3.1 + seed) * Math.sin(z * 4.3 - x * 1.7 + seed * 2) * 0.035;
    at.setXYZ(n, x + 0.05 * Math.sin(z * 3 + seed) * Math.abs(u), 0.03 + h * (1 - Math.abs(u) ** 5) * (1 - Math.abs(v) ** 7) + crease * (1 - u * u), z + 0.05 * Math.sin(x * 4 + seed) * Math.abs(v));
    const band = Math.abs(Math.abs(v) - 0.78) < 0.07;
    col.set(band ? [light.r, light.g, light.b] : [1, 1, 1], n * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  return geo;
}
/** A bedroll, its head up the screen: a wool blanket over a bigger linen one, and a bundle for a pillow. */
function bedroll(k: number): THREE.Group {
  const g = new THREE.Group();
  add(g, cloth(1.55, 2.75, 0.07, k, 0xffffff), MATS.linen, 0, 0, 0);
  add(g, cloth(1.5, 1.95, 0.24, k * 1.7 + 1, 0xd8c08a), MATS.wool[k % 4], 0, 0.02, 0.4).rotation.y = 0.05 * Math.sin(k * 2.3 + 1);
  add(g, new THREE.CapsuleGeometry(0.19, 0.6, 5, 12).rotateZ(Math.PI / 2).scale(1, 0.85, 1.25), MATS.pillow, 0, 0.2, -0.98).rotation.y = 0.12 * Math.cos(k * 1.9);
  return g;
}
/** Two stakes with a sagging cord of bells between them. Turned so that the cord lies across the way in. */
function bellCord(): THREE.Group {
  const g = new THREE.Group(), sag = (u: number): number => 0.95 + 0.4 * (2 * u - 1) ** 2;
  add(g, tube(Array.from({ length: 9 }, (_, n) => v(-HALF + (2 * HALF * n) / 8, sag(n / 8), 0)), 0.045, 20), MATS.rope, 0, 0, 0);
  const cup = new THREE.LatheGeometry([[0.36, 0], [0.33, 0.05], [0.22, 0.16], [0.19, 0.34], [0.12, 0.45], [0, 0.48]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  for (let n = 1; n < 4; n++) {
    const o = add(g, cup.clone().translate(0, -0.48, 0), MATS.bronze, -HALF + (2 * HALF * n) / 4, sag(n / 4), 0); // (it swings from the cord)
    add(o, new THREE.SphereGeometry(0.09, 8, 6), MATS.iron, 0, -0.52, 0); o.name = 'bell';
  }
  return g;
}
/** A loop of rope on the ground, its line up to a bent stick. */
function snareLoop(): THREE.Group {
  const g = new THREE.Group();
  add(g, tube(Array.from({ length: 10 }, (_, n) => { const a = (n / 10) * 2 * Math.PI; return v(Math.cos(a) * 0.75, 0.05, Math.sin(a) * 0.6); }), 0.07, 40, true), MATS.rope, 0, 0, 0);
  add(g, tube([v(-HALF, 0, 0), v(-HALF + 0.02, 0.9, 0), v(-HALF + 0.35, 1.5, 0), v(-HALF + 0.95, 1.55, 0)], 0.08), MATS.wood, 0, 0, 0);
  add(g, tube([v(-HALF + 0.95, 1.55, 0), v(-0.72, 0.8, 0), v(-0.72, 0.06, 0)], 0.035), MATS.rope, 0, 0, 0);
  return g;
}
/** A pot on a tripod of sticks, over the flames. */
function pot(): THREE.Group {
  const g = new THREE.Group(), top = v(0, 2.7, 0);
  for (let n = 0; n < 3; n++) { const a = (n / 3) * 2 * Math.PI + 0.5; add(g, tube([v(Math.cos(a) * 1.25, 0, Math.sin(a) * 1.05), top.clone().add(v(-Math.cos(a) * 0.14, 0.24, -Math.sin(a) * 0.12))], 0.06, 2), MATS.wood, 0, 0, 0); }
  add(g, tube([top, v(0, 1.95, 0)], 0.025, 2), MATS.iron, 0, 0, 0);
  add(g, new THREE.LatheGeometry([[0, 0], [0.3, 0.04], [0.46, 0.24], [0.45, 0.46], [0.38, 0.56], [0.46, 0.62], [0.4, 0.62], [0.32, 0.55]].map(([x, y]) => new THREE.Vector2(x, y)), 18), MATS.iron, 0, 1.35, 0);
  return g;
}

interface Way { group: THREE.Group; bells: THREE.Group; snare: THREE.Group }

export class NightCampView {
  private group = tag(new THREE.Group(), 'props');
  private ways: Way[] = [];
  private pot = pot();
  private lit = 0;
  private t = 0;
  /** Where the fire of the camp that is laid out here lies, u. */
  private laidAt = [NaN, NaN];

  constructor(private parent: THREE.Object3D) { this.group.name = 'night-camp'; }

  hide(): void { this.group.removeFromParent(); MOOD_U.mdFire.value.w = 0; this.lit = 0; }

  private lay(w: World, ground: (x: number, y: number) => THREE.Vector3): void {
    const f = nightFire(w)!;
    this.laidAt = [f.x, f.y]; this.group.clear(); this.ways = [];
    const model = (name: string, m: { x: number; y: number }, size: number, turn: number): void => {
      const o = kitModel(name);
      if (!o) return;
      const g = new THREE.Group(); // (the model's own turn stays its own)
      g.add(o); g.position.copy(ground(m.x, m.y)); g.rotation.y = turn; g.scale.setScalar(size); this.group.add(g);
    };
    const stone = nightStone(w), log = nightLookout(w);
    model('mossy-log', f, 0.42, 0);
    model('standing-stone', stone, 0.62, stone.x < f.x ? 0.5 : -0.5); // (its carved ring to the screen)
    model('mossy-log', log, 0.62, Math.atan2(log.x - f.x, log.y - f.y));
    for (let n = 0; n < MAX_SEATS; n++) { const m = nightBed(w, n), o = bedroll(n); o.position.copy(ground(m.x, m.y)); this.group.add(o); }
    for (let k = 0; k < NIGHT_SIDES; k++) {
      const m = nightSide(w, k), group = new THREE.Group(), bells = bellCord(), snare = snareLoop();
      group.position.copy(ground(m.x, m.y)); group.rotation.y = Math.atan2(m.x - f.x, m.y - f.y);
      for (const x of [-HALF, HALF]) add(group, new THREE.CylinderGeometry(0.1, 0.13, 1.7, 7).translate(0, 0.7, 0), MATS.wood, x, 0, 0).rotation.z = x * -0.05;
      // (a red cloth round the top of each says that these are a way in)
      for (const x of [-HALF, HALF]) add(group, new THREE.CylinderGeometry(0.17, 0.2, 0.34, 9).translate(0, 1.28, 0), MATS.rag, x, 0, 0).rotation.z = x * -0.05;
      snare.position.z = 1.9; // (outside the bells)
      group.add(bells, snare); this.group.add(group); this.ways.push({ group, bells, snare });
    }
    this.pot.position.copy(ground(f.x, f.y)); this.group.add(this.pot);
    moodLitAll(this.group);
  }

  sync(w: World, t: number, ground: (x: number, y: number) => THREE.Vector3): void {
    const f = nightFire(w)!;
    if (this.laidAt[0] !== f.x || this.laidAt[1] !== f.y) this.lay(w, ground);
    if (!this.group.parent) this.parent.add(this.group);
    const dt = Math.min(0.1, Math.max(0, t - this.t)), rings = cameBy(w);
    this.t = t;
    this.pot.visible = cook(w) >= 0;
    this.ways.forEach((way, k) => {
      way.bells.visible = bellAt(w, k); way.snare.visible = snareAt(w, k);
      way.bells.children.forEach((o, n) => { if (o.name === 'bell') o.rotation.x = k === rings ? 0.8 * Math.sin(t * 17 + n * 1.3) * Math.max(0, 1 - w.night!.state[1] / 200) : 0; });
    });
    this.lit = Math.max(0, Math.min(1, this.lit + dt));
    const at = ground(f.x, f.y), hour = w.day?.pos[0] ?? HOUR.dusk;
    // (in the morning's light it is only a fire)
    const k = hour < HOUR.dark ? LIGHT.night : hour >= HOUR.sunset ? LIGHT.dusk : LIGHT.dusk * Math.max(0, 1 - (hour - HOUR.sunrise) / 0.5);
    MOOD_U.mdFire.value.set(at.x, at.y + 1.3, at.z, this.lit * k * (0.92 + 0.05 * Math.sin(t * 9.1) + 0.05 * Math.sin(t * 15.7 + 1.3)));
  }
}
