/**
 * A guard post that is held room by room (sim post.ts), in plain blocks: walls, floors, the two doors and how much of each is left, where
 * their bars are, the cellar hatch, and the bell. Made once from the fight's own lines; the rest is read from the world each frame.
 * why: design/2027-01-01-a-guard-post-held-room-by-room
 */
import * as THREE from 'three';
import { DOOR, GUARD_POST, KIND, MAX_SEATS, PLACES, POST_DOORS, SIM_HZ, challengeNow, doorHp, fallsBack, postNow, roomAt, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { GroundRings } from './ground-rings';
import { GroundArrow, chevron } from './ground-arrow';
import { GLOW } from './indoor-walls';
import { Mown } from './mown';
import { plate } from './set-piece';

type Ground = (x: number, y: number) => THREE.Vector3;
/** u: a wall's height, its least, and how thick it is; how much of its height it may have for each u it stands south of a floor or doorway, so that it hides none of it. */
const TALL = 2.9, LOW = 0.9, THICK = 0.6, RISE = 0.9;
/** A door's planks, its height and thickness, u (thick, as from the camera a shut one shows little more than its upper edge); s it swings. */
const PLANKS = 6, HIGH = 2.1, LEAF = 0.46, SWINGS = 0.14;
/** u a door hangs in from the middle of its frame, away from whoever beats on it. */
const INSET = 0.13;
/** u before a door that its first chevron lies, and between them. */
const AHEAD = 3, EACH = 0.85;
/** u before a door's middle and behind it that a wizard has it open (less behind than one stands who leans on it from the inside). */
const OPENS = 1, SHUTS = 0.62;
const GOLD = new THREE.Color('#ffd76a'), PALE = new THREE.Color('#d8c79f'), RED = new THREE.Color('#ff1030');
/** The floors, from the gate inward. */
const FLOORS = ['#6f6a66', '#7d5f45', '#75604c'] as const;
const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const clamp = (v: number): number => Math.max(0, Math.min(1, v));

interface Leaf { hinge: THREE.Group; planks: THREE.Mesh[]; /** What points through it on the floor before it, and the words over it. */ way: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]; sign: THREE.Sprite; k: number }

export class PostView {
  private readonly group = tag(new THREE.Group(), 'buildings');
  private readonly rings = new GroundRings(POST_DOORS + 1);
  private readonly leaves: Leaf[] = [];
  private lid: THREE.Group | null = null;
  private bell: THREE.Group | null = null;
  private made = ''; private last = -1;
  /** Where its floors lie, [west, north, east, south]. */
  private floors: readonly [number, number, number, number] | null = null;
  /** The land's small plants that stand where its floor is: they are put away while it stands. */
  private readonly mown = new Mown();
  /** From a wizard who is losing their room to the door behind it. */
  private readonly arrow: GroundArrow;

  constructor(private readonly parent: THREE.Object3D) { this.group.name = 'guard post'; this.arrow = new GroundArrow(parent); }

  private box(to: THREE.Object3D, wide: number, high: number, deep: number, mat: THREE.Material, x: number, up: number, y: number): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(wide, high, deep), mat);
    m.position.set(x, up + high / 2, y); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; to.add(m);
    return m;
  }

  private build(w: World, ground: Ground): void {
    const f = challengeNow(w)!.fight, [px, py] = PLACES[f.place], rocks = f.rocks!, post = f.post!;
    const paint = (color: THREE.ColorRepresentation, more: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness: 0.95, emissive: color, emissiveIntensity: GLOW, ...more });
    const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), paint('#9a9186'), 160), o = new THREE.Object3D(), c = new THREE.Color();
    const wood = paint('#8a5a34'), pale = paint('#b07c48'), iron = paint('#3b3d45'), dark = new THREE.MeshBasicMaterial({ color: '#0d0b10' });
    let n = 0;
    const block = (x: number, y: number, wide: number, deep: number, high: number): void => {
      const g = ground(px + x, py + y); o.position.set(g.x, g.y + high / 2 - 0.1, g.z); o.scale.set(wide, high + 0.2, deep); o.updateMatrix();
      walls.setMatrixAt(n, o.matrix); walls.setColorAt(n++, c.setScalar(0.86 + 0.22 * hash(x, y)));
    };
    const west = Math.min(...rocks.map((r) => r[0])), east = Math.max(...rocks.map((r) => r[2])), north = Math.min(...rocks.map((r) => r[1])), south = Math.max(...rocks.map((r) => r[3]));
    for (const [x1, y1, x2, y2] of rocks) {
      const along = Math.abs(x2 - x1) > Math.abs(y2 - y1), l = along ? x2 - x1 : y2 - y1, pieces = Math.max(1, Math.round(l / 1.1));
      for (let k = 0; k < pieces; k++) {
        const u = ((k + 0.5) / pieces) * l, d = l / pieces;
        // (a wall across the screen hides what is north of it, and one up the screen only the doorway at its upper end)
        const high = along ? (y1 > 0 ? LOW : TALL) : y1 <= north ? TALL : Math.min(TALL, LOW + Math.max(0, u - 0.5) * RISE);
        block(along ? x1 + u : x1, along ? y1 : y1 + u, along ? d : THICK, along ? THICK : d, high);
      }
    }
    for (const x of [west, ...post.doors.map((q) => q[0]), east]) for (const y of [north, south]) block(x, y, THICK * 1.25, THICK * 1.25, y > 0 ? LOW + 0.15 : TALL + 0.15);
    walls.count = n; walls.castShadow = walls.receiveShadow = true; walls.raycast = () => {}; walls.computeBoundingSphere(); this.group.add(walls);

    this.floors = [px + west, py + north, px + east, py + south];
    this.mown.take(this.parent, ground(px + west - 0.4, py + north - 0.4), ground(px + east + 0.4, py + south + 0.4));

    // the floors, a tile to a u, laid on the ground
    const pos: number[] = [], col: number[] = [], index: number[] = [], at = (x: number, y: number): void => { const g = ground(px + x, py + y); pos.push(g.x, g.y + 0.03, g.z); };
    for (let x = west; x < east; x++) for (let y = north; y < south; y++) {
      const room = post.doors.filter((q) => x >= q[0]).length, q = pos.length / 3; c.set(FLOORS[Math.min(room, FLOORS.length - 1)]).multiplyScalar(0.86 + 0.2 * hash(room ? Math.floor(y * 1) : x, room ? Math.floor(x / 3) : y));
      at(x, y); at(x + 1, y); at(x + 1, y + 1); at(x, y + 1); for (let e = 0; e < 4; e++) col.push(c.r, c.g, c.b);
      index.push(q, q + 2, q + 1, q, q + 3, q + 2);
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3)).setIndex(index); g.computeVertexNormals();
    const floor = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); floor.receiveShadow = true; floor.raycast = () => {}; this.group.add(floor);

    // the doors: hung at their upper end, and they swing inward
    post.doors.forEach(([x1, y1, , y2]) => {
      const long = y2 - y1, hinge = new THREE.Group(), q = ground(px + x1, py + y1);
      hinge.position.set(q.x + INSET, q.y, q.z); this.group.add(hinge);
      const planks = Array.from({ length: PLANKS }, (_, k) => this.box(hinge, LEAF, HIGH - 0.12 * hash(k, x1), long / PLANKS - 0.04, k % 2 ? wood : pale, 0, 0.05, (k + 0.5) * (long / PLANKS)));
      for (const y of [y1, y2]) { const e = ground(px + x1, py + y); this.box(this.group, THICK + 0.14, y === y1 ? TALL - 0.3 : LOW + 0.25, 0.26, wood, e.x, e.y, e.z); }
      const way = [0, 1, 2].map((k) => {
        const g = ground(px + x1 - AHEAD + k * EACH, py + (y1 + y2) / 2), m = new THREE.Mesh(chevron().rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: PALE, transparent: true, depthWrite: false }));
        m.position.set(g.x, g.y + 0.06, g.z); m.scale.setScalar(1.15); m.renderOrder = 2; m.raycast = () => {}; this.group.add(m); return m;
      });
      const sign = plate('Way back: holds them off a while'), s = ground(px + x1, py + y1); sign.position.set(s.x, s.y + TALL + 0.5, s.z); this.group.add(sign);
      this.leaves.push({ hinge, planks, way, sign, k: -1 });
    });

    const [hx, hy] = post.hatch, hole = ground(px + hx, py + hy); // the hatch: a frame, the dark under it, and its lid
    const pit = this.box(this.group, 1.9, 0.02, 1.7, dark, hole.x, hole.y + 0.04, hole.z); pit.castShadow = false;
    for (const s of [-1, 1]) { this.box(this.group, 2.3, 0.14, 0.2, iron, hole.x, hole.y, hole.z + s * 0.95); this.box(this.group, 0.2, 0.14, 1.9, iron, hole.x + s * 1.05, hole.y, hole.z); }
    this.lid = new THREE.Group(); this.lid.position.set(hole.x, hole.y + 0.12, hole.z - 0.85); this.group.add(this.lid);
    for (let k = 0; k < 4; k++) this.box(this.lid, 0.44, 0.1, 1.7, k % 2 ? wood : pale, (k - 1.5) * 0.48, 0, 0.85);

    const [gx, gy] = post.bell, hang = ground(px + gx, py + gy); // the bell, in a frame against the far wall
    for (const s of [-1, 1]) this.box(this.group, 0.24, 3.2, 0.24, wood, hang.x + s * 0.95, hang.y, hang.z);
    this.box(this.group, 2.4, 0.24, 0.3, wood, hang.x, hang.y + 3.1, hang.z);
    this.bell = new THREE.Group(); this.bell.position.set(hang.x, hang.y + 3.1, hang.z); this.group.add(this.bell);
    const cup = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.22, -0.05], [0.34, -0.3], [0.4, -0.75], [0.6, -1.05]].map(([x, y]) => new THREE.Vector2(x, y)), 14), paint('#d8a640', { roughness: 0.4, metalness: 0.4, side: THREE.DoubleSide })); cup.castShadow = true; cup.raycast = () => {}; this.bell.add(cup);
    this.group.add(this.rings.mesh);
  }

  private clear(): void {
    this.mown.back(); this.floors = null;
    this.group.traverse((m) => { if (m instanceof THREE.Sprite) { m.material.map?.dispose(); m.material.dispose(); } else if (m instanceof THREE.Mesh && m !== this.rings.mesh) { if (m instanceof THREE.InstancedMesh) m.dispose(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    this.group.clear(); this.leaves.length = 0; this.lid = this.bell = null;
  }

  /** Is there a floor underfoot? */
  floored(x: number, y: number): boolean { const f = this.floors; return !!f && x > f[0] && x < f[2] && y > f[1] && y < f[3]; }

  /** `now`: s of the world. `local`: does a seat play on this page, and `at`: where a body is drawn. `loadedAt`: of the land it stands on (kit-scene.ts), for it is laid on that ground and among those plants. */
  sync(w: World, now: number, ground: Ground, loadedAt: number, local: (seat: number) => boolean, at: (i: number) => readonly [number, number]): void {
    const fight = challengeNow(w);
    if (!fight?.fight.post) return this.hide();
    const made = `${fight.fight.id} ${loadedAt}`;
    if (this.made !== made) { this.clear(); this.build(w, ground); this.made = made; }
    if (!this.group.parent) this.parent.add(this.group);
    const p = w.post!, t = postNow(w)!, gap = now - this.last, dt = this.last < 0 || gap < -0.5 || gap > 1 ? 1e3 : Math.max(0, gap);
    this.last = now; this.rings.begin();
    const falls = Array.from({ length: MAX_SEATS }, (_, s) => local(s) && fallsBack(w, s)), mid = (d: number): [number, number] => [(p.at[d * 6] + p.at[d * 6 + 2]) / 2, (p.at[d * 6 + 1] + p.at[d * 6 + 3]) / 2];
    // (the wizard's own arrows lead to where those on the floor begin, so that the two never lie on each other)
    const start = (d: number): [number, number] => { const [x, y] = mid(d); return [x - AHEAD, y]; };
    this.arrow.sync(now * 1000, (s) => (falls[s] && at(s)[0] < start(roomAt(w, w.bodies.x[s]))[0] ? start(roomAt(w, w.bodies.x[s])) : undefined), at, ground, false);
    this.leaves.forEach((l, d) => {
      const is = p.is[d], shut = is === DOOR.shut, whole = p.hp[d] / doorHp(w), since = p.hit[d] / SIM_HZ, jolt = since < 0.35 ? (1 - since / 0.35) * Math.sin(since * 70) : 0, [mx, my] = mid(d);
      let through = false, before = false, falling = false;
      for (let s = 0; s < MAX_SEATS; s++) {
        if (w.bodies.kind[s] !== KIND.wizard || !w.seats.active[s]) continue;
        const [x, y] = at(s);
        through ||= x > mx - OPENS && x < mx + SHUTS && Math.abs(y - my) < (p.at[d * 6 + 3] - p.at[d * 6 + 1]) / 2;
        if (local(s) && roomAt(w, x) === d) { before = true; falling ||= falls[s]; }
      }
      const to = +(shut && !through);
      l.k = clamp(l.k < 0 ? to : l.k + (to ? dt : -dt) / SWINGS);
      l.hinge.rotation.y = (1 - l.k) * Math.PI * 0.48;
      // (it loses a plank for each sixth of what it can take, from the middle outward; of a broken one the last hangs open)
      const gone = is === DOOR.broken ? PLANKS - 1 : Math.floor((1 - whole) * (PLANKS - 1) + 1e-6);
      l.planks.forEach((m, k) => { const order = [2, 4, 1, 3, 5, 0].indexOf(k); m.visible = order >= gone; m.position.x = 0.12 * jolt * (k % 2 ? 1 : 0.5); m.rotation.y = 0.05 * jolt * (k % 2 ? 1 : -1); });
      l.sign.visible = shut && before && !through;
      l.way.forEach((m, k) => { m.visible = shut; m.material.color.copy(falling ? GOLD : PALE); m.material.opacity = falling ? 0.45 + 0.5 * Math.max(0, Math.sin(now * 6.5 - k * 1.1)) : before ? 0.7 : 0.45; });
    });
    const shakes = t.rattles > 0 && !t.open;
    if (this.lid) this.lid.rotation.x = t.open ? -1.9 * clamp((t.rattles - GUARD_POST.rattles) / 0.2) : shakes ? -0.16 * Math.abs(Math.sin(now * 19)) * (Math.sin(now * 5) > -0.3 ? 1 : 0) : 0;
    if (shakes) this.rings.add(ground(p.hatch[0], p.hatch[1]), 1.6, RED, 1, t.rattles / GUARD_POST.rattles, 0.55, 1, 0.14);
    if (this.bell) this.bell.rotation.z = fight.secs > 0 && !fight.over ? 0.5 * Math.sin(now * 4.2) : 0;
    this.rings.end();
  }

  hide(): void { if (!this.made) return; this.group.removeFromParent(); this.arrow.hide(); this.clear(); this.made = ''; }
}
