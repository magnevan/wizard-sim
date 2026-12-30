/**
 * "The war", drawn (sim sledge.ts): the wagon on its runners with its walls of ice, its ram and its ropes, the wreck of it, the gate of the
 * fort, the holes in the ice and the goblins' buckets. The bodies move by war-people.ts, the ice is war-ice.ts. All of it is read from the world.
 */
import * as THREE from 'three';
import { BUCKET_DOES, MAX_BODIES, MAX_SEATS, SIDE, SLEDGE, SLEDGE_DOES, SLEDGE_PHASE, SLEDGE_ROOM, bucketNow, isBucketer, markerOf, moment, warNow, type WarNow, type World } from '@wizard-sim/sim';
import bucketUrl from '../../../../content/assets/war/bucket.glb?url';
import letterUrl from '../../../../content/assets/war/letter.glb?url';
import { clearOf } from '../world/relief-map';
import ramUrl from '../../../../content/assets/war/ram.glb?url';
import sledgeUrl from '../../../../content/assets/war/sledge.glb?url';
import { tag } from '../census';
import { modelLoader } from '../world/gltf';
import { moodLit } from '../world/mood';
import { hash } from './fx/math';
import { WarFort } from './war-fort';
import { IceCoat, IcePane, lump } from './war-ice';
import { ASIDE, BED, lordDoes } from './war-people';

type Ground = (x: number, y: number) => THREE.Vector3;
/** What the view asks of whoever draws the bodies (bodies.ts). */
export interface Hands { fists(i: number): [THREE.Vector3, THREE.Vector3] | null; boneAt(i: number, name: string): THREE.Object3D | null }
/** The ram on the wagon: how far ahead of its middle and how high its own middle lies; the rings of the ropes. */
const RAM = { ahead: SLEDGE.long + SLEDGE.ram - 2.75, high: 1.15 }, RINGS = { x: 1.15, y: 2, z: -SLEDGE.long } as const;
/** Buckets at once; u the empty one hangs from his hand. */
const BUCKET_BIG = 1.4, MOST = 8, SNOW = 60, BEADS = 14;
/** The gate: u high, planks to a leaf, and turns each leaf hangs open by blow taken. */
const GATE = { high: 4.2, planks: 5, ajar: [0, 0.012, 0.03, 0.21], wide: 0.23, shakes: 0.5 } as const;
/** u to either side of its middle that the snow is trodden. */
const RUTS = 4.6;
/** Trodden snow: two deep ruts where the runners go, and the feet of those who pull and pour between and beside them. */
const RUT_FRAG = /* glsl */ `
varying vec2 v; varying float vEnd;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float no(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  float x = abs(v.x) + 0.3 * (no(vec2(v.y * 0.45, 3.0 + step(0.0, v.x) * 9.0)) - 0.5) + 0.1 * (no(v * 3.0) - 0.5), n = no(v * vec2(2.6, 1.3)) * 0.6 + no(v * 6.0) * 0.4;
  float rut = 1.0 - smoothstep(0.16, 0.34, abs(x - 1.72)), lip = 1.0 - smoothstep(0.0, 0.14, abs(abs(x - 1.72) - 0.42));
  float trod = (1.0 - smoothstep(1.4, ${RUTS.toFixed(1)}, x + 1.3 * (no(v * 0.5) - 0.5))) * smoothstep(0.38, 0.72, n);
  // (a shade over whatever lies there, so that a track is sunk in snow and only a stain on bare ground)
  float a = max(rut * (0.2 + 0.28 * n), trod * 0.2);
  vec3 c = vec3(0.2, 0.18, 0.3);
  if (lip > 0.3 && rut < 0.3) { c = vec3(0.93, 0.9, 1.0); a = max(a * 0.5, lip * 0.22 * smoothstep(0.45, 0.75, n)); }
  gl_FragColor = vec4(c, a * vEnd);
}`;
/** u from the gate that the picture's middle may be for the fight to be drawn. */
const SEEN = 110;
/** s the wreck takes to go down. */
const FALLS = 0.5;
const UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), FROM = new THREE.Vector3(), TURN = new THREE.Quaternion();
/** The ram once he has let go of it: u from him to his left, turns (radians) out from the way he faces, and s it falls. */
const LIES = 2.6, ASIDE_LIES = -0.35, DROPS = 0.55;
/** s of a swing in which the ram still comes from his shoulder into his hands, and how fast it goes there and back (a share a second). */
const TAKES_UP = 0.3, EASE = 14;
const smooth = (k: number): number => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };

/** A rope that hangs a little between two points. */
class Rope {
  readonly mesh: THREE.InstancedMesh;
  private readonly o = new THREE.Object3D();
  constructor(mat: THREE.Material, private readonly n = 10) { this.mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.055, 0.055, 1, 6), mat, n); this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.raycast = () => {}; }
  set(a: THREE.Vector3, b: THREE.Vector3, sag: number, floor: number): void {
    const at = (u: number): THREE.Vector3 => { const p = a.clone().lerp(b, u); p.y = Math.max(floor, p.y - 4 * sag * u * (1 - u)); return p; };
    for (let k = 0; k < this.n; k++) {
      const p = at(k / this.n), q = at((k + 1) / this.n), way = q.clone().sub(p), l = way.length() || 1e-3;
      this.o.position.copy(p).add(q).multiplyScalar(0.5); this.o.scale.set(1, l * 1.05, 1); this.o.quaternion.setFromUnitVectors(UP, way.divideScalar(l)); this.o.updateMatrix(); this.mesh.setMatrixAt(k, this.o.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** A sheet of ice of no exact shape round (x, y), about 5 u across from its middle, laid over the ground there and going over into the snow at its edge. As seen from its own middle. */
function pool(k: number, x: number, y: number, ground: Ground): THREE.BufferGeometry {
  const N = 32, rings = [0.24, 0.42, 0.6, 0.78, 1], at: number[] = [], col: number[] = [], index: number[] = [], o = ground(x, y).clone();
  rings.forEach((q, r) => { for (let n = 0; n < N; n++) {
    const a = (n / N) * Math.PI * 2, d = q * (5.4 + 0.9 * Math.sin(a * 2 + k) + 0.5 * Math.sin(a * 5 + k * 2)), p = ground(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8), pale = r / (rings.length - 1);
    at.push(p.x - o.x, p.y - o.y + 0.07, p.z - o.z); col.push(0.62 + 0.38 * pale, 0.8 + 0.2 * pale, 1, r === rings.length - 1 ? 0 : 1);
    if (r) { const m = (n + 1) % N, b = (r - 1) * N; index.push(b + n, b + m, b + n + N, b + m, b + m + N, b + n + N); }
  } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(index); g.computeVertexNormals(); return g;
}
/** `o` lies as the ground does within 1.4 u of (x, y), and clear of it as it is drawn. */
function leans(o: THREE.Object3D, x: number, y: number, ground: Ground): void {
  const d = 1.4, e = ground(x + d, y).y, w = ground(x - d, y).y, s = ground(x, y + d).y, n = ground(x, y - d).y;
  const X = o.position.x, Z = o.position.z; o.position.y = Math.max(o.position.y, (e + w + s + n) / 4) + Math.max(clearOf(X, Z), clearOf(X - d, Z), clearOf(X, Z + d)); o.quaternion.setFromUnitVectors(UP, new THREE.Vector3(w - e, 2 * d, n - s).normalize());
}
/** Dark water in a hole: a bowl that is black in the middle and catches the sky at its rim. */
function hollow(): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(0, 1.25, 28, 3).rotateX(-Math.PI / 2), p = g.getAttribute('position'), col: number[] = [];
  for (let n = 0; n < p.count; n++) { const d = Math.hypot(p.getX(n), p.getZ(n)) / 1.25, up = Math.max(0, -p.getZ(n) / 1.25), l = 0.35 + 0.35 * d + 0.9 * d * d * up; col.push(l, l, l); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
/** The markers of the holes in the ice. */
const HOLES = ['hole-0', 'hole-1', 'waterhole-dip-0', 'waterhole-dip-1'] as const;
/** Water on its way out of a bucket: from the lip at 0 up a little and down, 1 u ahead, wider as it falls. */
function sheet(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 1, 1, 8, 12, true), p = g.attributes.position as THREE.BufferAttribute;
  for (let k = 0; k < p.count; k++) { const u = p.getY(k) + 0.5, a = p.getX(k), c = p.getZ(k), wide = (0.17 + 0.17 * u) * (1 + 0.12 * Math.sin(u * 14 + a * 3)); p.setXYZ(k, a * wide, 0.45 * u - 1.45 * u * u + c * (0.07 + 0.03 * u) * (1 - 0.4 * u), u + c * 0.07 * u); }
  g.computeVertexNormals();
  return g;
}
/** The planks of one leaf, hinged at x 0 and reaching to x `wide`. */
function leaf(wide: number, wood: THREE.Material, iron: THREE.Material): { leaf: THREE.Group; planks: THREE.Mesh[] } {
  const g = new THREE.Group(), planks: THREE.Mesh[] = [], each = Math.abs(wide) / GATE.planks, way = Math.sign(wide), put = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh => { const p = new THREE.Mesh(geo, m); p.position.set(x, y, z); p.castShadow = p.receiveShadow = true; p.raycast = () => {}; g.add(p); return p; };
  for (let k = 0; k < GATE.planks; k++) { const h = GATE.high * (0.95 + 0.07 * hash(k * 3.1 + wide)); planks.push(put(new THREE.BoxGeometry(each * 0.95, h, 0.24), wood, way * each * (k + 0.5), h / 2, 0.02 * (k % 2))); }
  for (const y of [0.8, GATE.high - 0.85]) put(new THREE.BoxGeometry(Math.abs(wide) * 0.97, 0.3, 0.36), iron, wide / 2, y, 0);
  const brace = put(new THREE.BoxGeometry(Math.hypot(wide * 0.8, GATE.high - 2), 0.26, 0.12), wood, wide / 2, GATE.high / 2, 0.14); brace.rotation.z = way * Math.atan2(GATE.high - 2, Math.abs(wide) * 0.8);
  return { leaf: g, planks };
}

export class WarWagonView {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly wagon = new THREE.Group();
  private readonly panes = [new IcePane(6.2, 1), new IcePane(6.2, 2), new IcePane(3.3, 3, 0.62)];
  private readonly coat = new IceCoat();
  private readonly ram = new THREE.Group();
  private readonly letters = [new THREE.Group(), new THREE.Group()];
  private readonly pot = new THREE.Group();
  private readonly ropes: Rope[];
  private readonly gate = new THREE.Group();
  private readonly leaves: { leaf: THREE.Group; planks: THREE.Mesh[] }[];
  private readonly holes = new THREE.Group();
  private readonly buckets: THREE.InstancedMesh[] = [];
  private readonly beads: THREE.InstancedMesh; private readonly sheets: THREE.InstancedMesh;
  private readonly snow: THREE.InstancedMesh;
  private readonly worn = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    vertexShader: 'attribute float end; varying vec2 v; varying float vEnd; void main() { v = uv; vEnd = end; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: RUT_FRAG,
  }));
  private readonly shards = new THREE.Group(); private readonly fort = new WarFort();
  private readonly flakes: { p: THREE.Vector3; v: THREE.Vector3; t: number; s: number }[] = [];
  private readonly o = new THREE.Object3D();
  private near = true; private t = -1; private hitAt = -9; private hits = -1; private lean = 0; private open = 0; private def: World['def'] | null = null;

  constructor(private readonly parent: THREE.Object3D) {
    this.group.name = 'war-wagon';
    const load = (url: string, use: (scene: THREE.Group) => void): void => { void modelLoader().loadAsync(url).then(({ scene }) => {
      scene.traverse((o) => { o.raycast = () => {}; const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true; moodLit(m.material as THREE.Material); } });
      use(scene);
    }).catch((e) => console.warn(`no ${url} to draw`, e)); };
    load(sledgeUrl, (s) => this.wagon.add(s));
    load(ramUrl, (s) => this.ram.add(s));
    load(letterUrl, (s) => { this.letters[0].add(s); this.letters[1].add(s.clone()); });
    load(bucketUrl, (s) => {
      s.updateMatrixWorld(true);
      for (const name of ['bucket', 'water']) { const m = s.getObjectByName(name) as THREE.Mesh, q = new THREE.InstancedMesh(m.geometry.clone().applyMatrix4(m.matrixWorld), m.material, MOST); q.castShadow = name === 'bucket'; q.frustumCulled = false; q.count = 0; q.raycast = () => {}; this.buckets.push(q); this.group.add(q); }
    });
    const lit = (color: string, roughness = 0.95, metalness = 0): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color, roughness, metalness }); moodLit(m); return m; };
    const wood = lit('#6a4a30'), iron = lit('#5b616b', 0.6), hemp = lit('#cda566'), water = new THREE.MeshStandardMaterial({ color: '#63b4dc', roughness: 0.08, transparent: true, opacity: 0.85 }), white = lit('#eef4ff');
    this.panes[SIDE.west].group.position.set(-SLEDGE.wide + 0.3, BED, 0); this.panes[SIDE.west].group.rotation.y = -Math.PI / 2;
    this.panes[SIDE.east].group.position.set(SLEDGE.wide - 0.3, BED, 0); this.panes[SIDE.east].group.rotation.y = Math.PI / 2;
    this.panes[SIDE.front].group.position.set(0, BED, SLEDGE.long - 0.45);
    for (const p of this.panes) this.wagon.add(p.group);
    // his pot: a cook's, with a ring on top of what is its bottom
    const pot = new THREE.Mesh(new THREE.LatheGeometry([[0.0, 0.62], [0.42, 0.6], [0.56, 0.5], [0.6, 0.05], [0.7, 0], [0.7, -0.07], [0.55, -0.05], [0.52, 0.45], [0, 0.55]].map(([x, y]) => new THREE.Vector2(x, y)), 20), lit('#8f98a3', 0.45, 0.2)), ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 6, 14), iron);
    ring.position.y = 0.74; for (const m of [pot, ring]) { m.castShadow = true; m.raycast = () => {}; this.pot.add(m); }
    (pot.material as THREE.Material).side = THREE.DoubleSide; this.pot.children.forEach((m) => { m.scale.multiplyScalar(0.82); m.position.multiplyScalar(0.82); });
    this.ropes = [new Rope(hemp), new Rope(hemp), new Rope(hemp), new Rope(hemp)];
    this.leaves = [leaf(SLEDGE_ROOM.gateHalf, wood, iron), leaf(-SLEDGE_ROOM.gateHalf, wood, iron)];
    this.leaves[0].leaf.position.x = -SLEDGE_ROOM.gateHalf; this.leaves[1].leaf.position.x = SLEDGE_ROOM.gateHalf;
    this.gate.add(this.leaves[0].leaf, this.leaves[1].leaf);
    const dark = lit('#1f5876', 0.05), rimmed = lit('#d5e8f7', 0.5);
    // (two by the wagon's slope, and two at the water hole down the road, each in a sheet of ice of its own)
    dark.vertexColors = true;
    const frozen = lit('#a9cfe4', 0.12); frozen.transparent = frozen.vertexColors = true; frozen.depthWrite = false;
    for (let k = 0; k < HOLES.length; k++) {
      const h = new THREE.Group(), disc = new THREE.Mesh(hollow(), dark); disc.position.y = 0.1; disc.receiveShadow = true; h.add(disc);
      for (let n = 0; n < 13; n++) { const m = new THREE.Mesh(lump(n + k * 20, 0.35), rimmed), a = (n / 13) * Math.PI * 2; m.position.set(Math.cos(a) * 1.35, 0.03, Math.sin(a) * 1.35); m.scale.set(0.42, 0.16 + 0.08 * hash(n), 0.3); m.rotation.y = -a + Math.PI / 2; m.castShadow = m.receiveShadow = true; h.add(m); }
      if (k > 1) { const ice = new THREE.Mesh(new THREE.BufferGeometry(), frozen); ice.name = 'ice'; ice.renderOrder = -1; ice.receiveShadow = true; h.add(ice); }
      h.traverse((o) => { o.raycast = () => {}; }); this.holes.add(h);
    }
    const many = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number): THREE.InstancedMesh => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; m.raycast = () => {}; this.group.add(m); return m; };
    this.sheets = many(sheet(), water, MOST); this.beads = many(new THREE.IcosahedronGeometry(1, 1), water, MOST * BEADS); this.snow = many(new THREE.IcosahedronGeometry(1, 0), white, SNOW);
    // the wreck's splinters
    for (let k = 0; k < 14; k++) {
      const plank = k < 8, m = new THREE.Mesh(plank ? new THREE.BoxGeometry(0.34, 0.12, 0.9 + hash(k) * 1.3) : lump(k), plank ? wood : rimmed), a = k * 2.4, d = 2.4 + 1.6 * hash(k * 1.9);
      m.position.set(Math.cos(a) * d, 0.08, Math.sin(a) * d * 1.4); m.rotation.set(0.15 * hash(k), k * 1.7, 0.2 * hash(k + 3)); if (!plank) m.scale.setScalar(0.25 + 0.2 * hash(k)); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; this.shards.add(m);
    }
    this.group.add(this.wagon, this.coat.group, this.ram, ...this.letters, this.pot, ...this.ropes.map((r) => r.mesh), this.gate, this.holes, this.shards, this.worn, this.fort.group);
    this.worn.raycast = () => {}; this.worn.renderOrder = -1;
  }

  /** The ruts it has worn into the snow, from the top to the gate. */
  private ruts(top: { x: number; y: number }, gate: { x: number; y: number }, ground: Ground): void {
    const at: number[] = [], uv: number[] = [], end: number[] = [], index: number[] = [], long = gate.y - top.y + 7, n = Math.ceil(long / 1.2);
    for (let k = 0; k <= n; k++) for (const s of [-1, 1]) { const y = top.y - 3.5 + (k / n) * long, p = ground(top.x + s * RUTS, y); at.push(p.x, p.y + 0.025, p.z); uv.push(s * RUTS, y); end.push(smooth(k / 5) * smooth((n - k) / 4)); if (k) { if (s > 0) index.push(k * 2 - 2, k * 2, k * 2 - 1, k * 2 - 1, k * 2, k * 2 + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('end', new THREE.Float32BufferAttribute(end, 1)); g.setIndex(index);
    this.worn.geometry.dispose(); this.worn.geometry = g;
  }

  hide(): void { this.group.removeFromParent(); this.t = -1; }

  sync(w: World, alpha: number, drawnAt: (i: number) => readonly [number, number], ground: Ground, hands: Hands, eye: THREE.Vector3): void {
    if (!this.group.parent) this.parent.add(this.group);
    const q = warNow(w)!, t = (w.clock[0] + alpha) / 60, dt = this.t < 0 || t < this.t ? 0 : Math.min(0.1, t - this.t), wrecked = q.does === SLEDGE_DOES.wreck;
    this.t = t;
    if (this.def !== w.def) this.place(w, ground);
    this.carries(w, alpha, ground, hands);
    // (a land is big: far from the slope nothing of it moves or shows but the goblins' buckets elsewhere)
    const near = Math.hypot(eye.x - this.gate.position.x, eye.z - this.gate.position.z) < SEEN;
    if (near !== this.near) { this.near = near; for (const o of this.group.children) if (o !== this.holes && o !== this.beads && o !== this.sheets && !this.buckets.includes(o as THREE.InstancedMesh)) o.visible = near; }
    if (!near) return;
    const [x, y] = q.lord >= 0 && !wrecked ? [drawnAt(q.lord)[0], drawnAt(q.lord)[1] - 0.5] : [q.x, q.y];
    const m = moment(w);
    this.rides(q, x, y, t, (q.doesT + alpha) / 60 + (m?.name === 'letterNot' ? m.t : 0), ground);
    if (!wrecked) this.panes.forEach((p, k) => { p.group.visible = true; p.sync(q.ice[k], dt); }); else for (const p of this.panes) p.group.visible = false;
    this.holds(w, q, alpha, dt, hands, drawnAt, ground);
    this.pulls(w, q, ground, hands);
    this.stands(q, t, dt); { const g = markerOf(w.def, 'sledge-gate')!; this.fort.sync(w, q, g.x, g.y + SLEDGE.long + SLEDGE.ram, t, ground); }
    this.sprays(q, x, y, dt, ground);
  }

  /** What never moves. */
  private place(w: World, ground: Ground): void {
    this.def = w.def;
    const g = markerOf(w.def, 'sledge-gate')!;
    this.gate.position.copy(ground(g.x, g.y + SLEDGE.long + SLEDGE.ram));
    this.ruts(markerOf(w.def, 'sledge-top')!, g, ground);
    this.holes.children.forEach((h, k) => { const m = markerOf(w.def, HOLES[k]); h.visible = !!m; if (!m) return; h.position.copy(ground(m.x, m.y)); leans(h, m.x, m.y, ground); const ice = h.getObjectByName('ice') as THREE.Mesh | undefined; if (ice) { ice.geometry.dispose(); ice.geometry = pool(k, m.x, m.y, ground); /* (it follows the ground by itself) */ ice.quaternion.copy(h.quaternion).invert(); ice.position.set(0, ground(m.x, m.y).y - h.position.y, 0).applyQuaternion(ice.quaternion); } });
  }

  private rides(q: WarNow, x: number, y: number, t: number, since: number, ground: Ground): void {
    const here = ground(x, y).clone(), fore = ground(x, y + 3).y, aft = ground(x, y - 3).y, west = ground(x - 2.2, y).y, east = ground(x + 2.2, y).y, wrecked = q.does === SLEDGE_DOES.wreck, down = wrecked ? smooth(since / FALLS) : 0;
    const wobble = q.shakes ? 0.018 * Math.sin(t * 38) : q.does === SLEDGE_DOES.slides ? 0.008 * Math.sin(t * 31) * Math.min(1, q.v / 8) : 0;
    this.wagon.position.set(here.x + wobble * 1.5, (fore + aft + west + east) / 4 - down * 0.28, here.z);
    this.wagon.rotation.set(-Math.atan2(fore - aft, 6) + down * 0.12, down * 0.22, Math.atan2(east - west, 4.4) + wobble + down * 0.17);
    this.wagon.updateMatrixWorld(true);
    this.shards.visible = wrecked; if (wrecked) { this.shards.position.copy(here); this.shards.scale.setScalar(0.4 + 0.6 * down); }
  }

  /** Whether he had the ram the frame before. */
  private had = false;
  /** Where it was as he let go of it, if that was seen. */
  private readonly from = new THREE.Vector3(); private readonly turn = new THREE.Quaternion(); private drops = false;
  /** The ram goes from where it was (FROM, TURN) part of the way to where it is to be. */
  private eases(dt: number): void { if (!this.had) return; const k = Math.exp(-dt * EASE); this.ram.position.lerp(FROM, k); this.ram.quaternion.slerp(TURN, k); }
  /** The ram on its cradle or in his fists, the letters, his pot. */
  private holds(w: World, q: WarNow, alpha: number, dt: number, hands: Hands, drawnAt: (i: number) => readonly [number, number], ground: Ground): void {
    const wrecked = q.does === SLEDGE_DOES.wreck, does = q.lord >= 0 ? lordDoes(w, alpha, q) : null, held = q.lord >= 0 ? hands.boneAt(q.lord, 'held') : null, fists = q.lord >= 0 ? hands.fists(q.lord) : null, yaw = Math.PI / 2 - (q.lord >= 0 ? w.bodies.face[q.lord] : 0.25) * Math.PI * 2, m = moment(w);
    const on = (o: THREE.Object3D, bone: THREE.Object3D): void => { bone.matrixWorld.decompose(o.position, o.quaternion, W); };
    if (!wrecked) { this.ram.position.set(0, RAM.high, RAM.ahead).applyMatrix4(this.wagon.matrixWorld); this.ram.quaternion.copy(this.wagon.quaternion); }
    else if (q.phase === SLEDGE_PHASE.won && q.lord >= 0) {
      // he lets go of it (in the moment, which stops the fight's clock) and it lies in the snow at his left, clear of him as he sits
      const at = drawnAt(q.lord), sits = -ASIDE, way = sits - ASIDE_LIES, fx = Math.sin(way), fz = Math.cos(way), x = at[0] + Math.cos(sits) * LIES, y = at[1] - Math.sin(sits) * LIES;
      if (this.had) { this.from.copy(this.ram.position); this.turn.copy(this.ram.quaternion); this.drops = true; }
      const fore = ground(x + fx * 2, y + fz * 2).y, aft = ground(x - fx * 2, y - fz * 2).y, k = this.drops ? smooth(((q.t + alpha) / 60 + (m ? m.t : 9)) / DROPS) : 1;
      this.ram.position.copy(ground(x, y)); this.ram.position.y = (fore + aft) / 2 + 0.34; // (it has sunk in by a hand, its point deeper)
      this.ram.quaternion.setFromAxisAngle(UP, way).multiply(Q.setFromAxisAngle(V.set(1, 0, 0), 0.05 - Math.atan2(fore - aft, 4)));
      if (k < 1) { const high = this.from.y; this.ram.position.lerp(this.from, 1 - k); this.ram.position.y = high + (this.ram.position.y - high) * k; this.ram.quaternion.slerp(this.turn, 1 - k); }
    } else if (q.phase === SLEDGE_PHASE.won || does?.move === 'snatch' || !fists) { /* (as it was) */ }
    else if (held && does?.move === 'swing') { FROM.copy(this.ram.position); TURN.copy(this.ram.quaternion); on(this.ram, held); if (does.t < TAKES_UP) this.eases(dt); }
    else {
      // along his left side, away from his reader, from that fist, and up there from where the blow ended without a jump
      FROM.copy(this.ram.position); TURN.copy(this.ram.quaternion);
      this.ram.position.copy(fists[0]).addScaledVector(V.set(Math.sin(yaw), 0, Math.cos(yaw)), 0.6); this.ram.position.y += 0.35;
      this.ram.quaternion.setFromAxisAngle(UP, yaw).multiply(Q.setFromAxisAngle(V.set(1, 0, 0), -0.35));
      this.eases(dt);
    }
    if (q.phase !== SLEDGE_PHASE.won) this.drops = false;
    this.had = wrecked && !!fists && q.phase === SLEDGE_PHASE.foot && does?.move !== 'snatch';
    const reader = q.reader >= 0 ? hands.fists(q.reader) : null, own = q.reader >= 0 ? hands.boneAt(q.reader, 'held') : null, reads = !!m && m.name.startsWith('letter') && !(m.name === 'letterNot' && does?.move === 'snatch');
    this.letters[0].visible = reads && !!reader; if (reads && reader) { if (own) { on(this.letters[0], own); this.letters[0].scale.copy(own.scale); /* (it folds) */ } else { this.letters[0].position.copy(reader[0]).add(reader[1]).multiplyScalar(0.5); this.letters[0].position.y += 0.25; } }
    this.letters[1].visible = does?.move === 'snatch' && !!held; if (this.letters[1].visible) on(this.letters[1], held!);
    const head = q.lord >= 0 ? hands.boneAt(q.lord, 'Head') : null, top = q.lord >= 0 ? hands.boneAt(q.lord, 'head_end') : null, wears = !wrecked || (q.phase === SLEDGE_PHASE.won && does?.move === 'sat' && (q.t + alpha) / 60 > 3.4);
    this.pot.visible = !!head && (wears || (does?.move === 'pot' && !!held));
    if (this.pot.visible) { if (!wears) { on(this.pot, held!); this.pot.quaternion.multiply(Q.setFromAxisAngle(V.set(1, 0, 0), Math.PI)); /* (its bone has the rim up) */ } else { head!.getWorldPosition(this.pot.position); if (top) this.pot.position.lerp(top.getWorldPosition(V), wrecked ? 0.78 : 0.62); this.pot.quaternion.setFromAxisAngle(UP, wrecked ? -ASIDE : yaw).multiply(Q.setFromAxisAngle(V.set(1, 0, 0), -0.12)); } }
    if (q.phase !== SLEDGE_PHASE.foot || q.lord < 0) this.coat.forget();
    else { const i = q.lord; this.coat.sync(q.ice[SIDE.coat], (name) => hands.boneAt(i, name)?.getWorldPosition(W.set(0, 0, 0)) ?? null, yaw, dt); }
  }

  /** The ropes: to whoever pulls, else slack on the snow. */
  private pulls(w: World, q: WarNow, ground: Ground, hands: Hands): void {
    const wrecked = q.does === SLEDGE_DOES.wreck;
    this.ropes.forEach((r, k) => {
      const i = q.haulers.find((h) => (w.bodies.x[h] < q.x ? 0 : 1) === k % 2 && (q.haulers.filter((o) => (w.bodies.x[o] < q.x ? 0 : 1) === k % 2).indexOf(h) === k >> 1)), side = k % 2 ? 1 : -1;
      r.mesh.visible = !wrecked && (k < 2 || i !== undefined);
      if (!r.mesh.visible) return;
      const from = V.set(side * RINGS.x, RINGS.y, RINGS.z).applyMatrix4(this.wagon.matrixWorld).clone(), fists = i === undefined ? null : hands.fists(i);
      if (fists) r.set(from, (hands.boneAt(i!, side > 0 ? 'LeftShoulder' : 'RightShoulder')?.getWorldPosition(new THREE.Vector3()) ?? fists[0].clone().add(fists[1]).multiplyScalar(0.5)), 0.12, -99);
      else { const far = ground(q.x + side * 1.9, q.y - SLEDGE.long - 3.4).clone(); far.y += 0.06; r.set(from, far, 0.9, far.y); }
    });
  }

  private stands(q: WarNow, t: number, dt: number): void {
    if (this.hits >= 0 && q.gate < this.hits) this.hitAt = t;
    this.hits = q.gate;
    const took = SLEDGE.gate - q.gate, since = t - this.hitAt, shake = since >= 0 && since < GATE.shakes ? Math.sin(since * 40) * (1 - since / GATE.shakes) * 0.05 : 0, want = GATE.ajar[took];
    this.lean = since >= 0 && since < 1 ? GATE.ajar[Math.max(0, took - 1)] + (want - GATE.ajar[Math.max(0, took - 1)]) * smooth(since / 0.28) : want;
    // (on a land they stand open until the fight begins, and shut in a second)
    this.open = q.ajar && took < SLEDGE.gate ? (dt ? Math.min(1, this.open + dt) : 1) : dt ? Math.max(0, this.open - dt) : 0;
    this.leaves.forEach(({ leaf: g, planks }, k) => {
      g.rotation.y = (k ? 1 : -1) * ((this.lean + (GATE.wide - this.lean) * smooth(this.open)) * Math.PI * 2 + shake);
      g.rotation.z = took === 3 ? (k ? 0.06 : -0.09) : 0;
      // the planks by the middle take it: they splinter, then they are gone
      planks.forEach((p, n) => { const mid = n >= GATE.planks - 2; p.visible = !(took >= 3 && (n === GATE.planks - 1 || (k === 0 && n === GATE.planks - 2))); p.scale.y = mid && took >= 1 ? 1 - 0.13 * took * (0.6 + 0.6 * hash(n + k * 7)) : 1; p.rotation.z = mid && took ? (k ? 1 : -1) * 0.035 * took * (n % 2 ? 1 : -0.6) : 0; });
    });
  }

  private carries(w: World, alpha: number, ground: Ground, hands: Hands): void {
    if (!this.buckets.length) return;
    const o = this.o;
    let n = 0, full = 0, beads = 0, sheets = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES && n < MOST; i++) {
      if (!isBucketer(w, i) || w.bodies.hp[i] <= 0) continue;
      const f = hands.fists(i);
      if (!f) continue;
      const k = bucketNow(w, i), yaw = Math.PI / 2 - w.bodies.face[i] * Math.PI * 2, tips = k.does === BUCKET_DOES.pours ? smooth(k.t * 2.2) * 1.9 : k.does === BUCKET_DOES.throws ? smooth(k.t * 1.6) * 1.7 : 0, both = k.full || k.does === BUCKET_DOES.fills;
      if (both) { o.position.copy(f[0]).add(f[1]).multiplyScalar(0.5); o.position.y += 0.22; o.position.x += Math.sin(yaw) * 0.3; o.position.z += Math.cos(yaw) * 0.3; } else o.position.copy(f[1]);
      o.quaternion.setFromAxisAngle(UP, yaw).multiply(Q.setFromAxisAngle(V.set(1, 0, 0), tips)); o.scale.setScalar(BUCKET_BIG); o.updateMatrix();
      this.buckets[0].setMatrixAt(n++, o.matrix);
      if (k.full && k.t < 0.75) this.buckets[1].setMatrixAt(full++, o.matrix);
      if (tips < 0.5 || k.t < 0.25) continue;
      // the water on its way
      const mouth = V.set(0, -0.1, 0.35).applyMatrix4(M.copy(o.matrix)).clone(), fx = Math.sin(yaw), fz = Math.cos(yaw), floor = ground(w.bodies.x[i] + fx, w.bodies.y[i] + fz).y, far = k.does === BUCKET_DOES.throws ? 2.4 : 1.25;
      const come = smooth((k.t - 0.25) / 0.25), goes = 1 - smooth((k.t - 0.8) / 0.2);
      o.position.copy(mouth); o.quaternion.setFromAxisAngle(UP, yaw); o.scale.set(Math.max(0.05, goes), Math.max(0.05, come * come), Math.max(0.05, far * come)); o.updateMatrix(); this.sheets.setMatrixAt(sheets++, o.matrix);
      // (and what splashes up where it lands)
      for (let b = 0; b < BEADS; b++) {
        const s = ((b + 0.5) / BEADS), u = 0.86 + 0.3 * hash(b * 5.1 + Math.floor(k.t * 9));
        if (come < 0.95 || k.t > 0.92) break;
        const wide = (s - 0.5) * 0.9;
        o.position.set(mouth.x + fx * far * u + fz * wide, Math.max(floor + 0.05, mouth.y - 0.95 + 0.4 * hash(b * 1.9 + Math.floor(k.t * 9))), mouth.z + fz * far * u - fx * wide); o.quaternion.identity(); o.scale.setScalar(0.04 + 0.07 * hash(b)); o.updateMatrix(); this.beads.setMatrixAt(beads++, o.matrix);
      }
    }
    void alpha;
    this.buckets[0].count = n; this.buckets[1].count = full; this.beads.count = beads; this.sheets.count = sheets;
    for (const m of [...this.buckets, this.beads, this.sheets]) m.instanceMatrix.needsUpdate = true;
  }

  /** The snow its runners throw up. */
  private sprays(q: WarNow, x: number, y: number, dt: number, ground: Ground): void {
    if (q.does === SLEDGE_DOES.slides && q.v > 2 && dt) for (let k = 0; k < 3 && this.flakes.length < SNOW; k++) {
      const side = Math.random() < 0.5 ? -1 : 1, p = ground(x + side * 1.8, y + 3.2 - Math.random() * 1.5).clone(); p.y += 0.1;
      this.flakes.push({ p, v: new THREE.Vector3(side * (1.2 + 2.4 * Math.random()), 1.2 + 0.22 * q.v * Math.random(), q.v * 0.35), t: 0, s: 0.09 + 0.16 * Math.random() });
    }
    let n = 0;
    for (let k = this.flakes.length - 1; k >= 0; k--) {
      const f = this.flakes[k]; f.t += dt; f.v.y -= 9 * dt; f.p.addScaledVector(f.v, dt);
      if (f.t > 0.8) { this.flakes.splice(k, 1); continue; }
      this.o.position.copy(f.p); this.o.rotation.set(f.t * 5, k, 0); this.o.scale.setScalar(f.s * (1 - f.t / 0.8)); this.o.updateMatrix(); this.snow.setMatrixAt(n++, this.o.matrix);
    }
    this.snow.count = n; this.snow.instanceMatrix.needsUpdate = true;
  }
}
