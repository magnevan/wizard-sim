/**
 * What lies and moves on the land of "The supper bell" besides its arches and the Cook's place (bell-place.ts): the old chain, half in the ground from
 * arch to arch; the sledge full of goats and the pot, with whoever carries them; the bowls the troll has been fed from; the fleeces hung to dry;
 * the watchmen's stones with what each knock was for; and Thursdays by the washtub. All of it is read from the world (sim bell-land.ts).
 */
import * as THREE from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import dishUrl from '../../../../content/assets/bell/dish.glb?url';
import linkUrl from '../../../../content/assets/bell/link.glb?url';
import potUrl from '../../../../content/assets/bell/pot.glb?url';
import { POT, fleeceBurnt, loadNow, markerOf, potNow, taleEnded, workAdd, type World } from '@wizard-sim/sim';
import { modelLoader } from '../world/gltf';
import { kitModel } from '../world/kit-render';
import { moodLit } from '../world/mood';
import { beast } from './animals';
import { hash } from './fx/math';
import { inColour } from './oath-people';

type Ground = (x: number, y: number) => THREE.Vector3;
type Pt = { readonly x: number; readonly y: number };
const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0);
/** u from what the camera looks at that things are drawn, and that it moves before the chain is laid anew. */
const SEEN = 48, AGAIN = 6;
/** The chain on the ground: how much smaller than on an arch its links are drawn, u from the middle of one to the next, how deep they lie, and links at once. */
const LIES = { size: 0.66, each: 2.3, deep: [-0.06, 0.2], most: 120 } as const;
/** The sledge: goats on it, u its bed is up, and where each stands (u ahead, u to its side, turn). */
const BED = 0.62, HERD: readonly (readonly [number, number, number])[] = [[1.45, -0.5, 0.2], [1.3, 0.55, -0.3], [0.45, -0.1, 0.5], [-0.35, -0.6, -0.2], [-0.45, 0.5, 2.9], [-1.35, 0, 0.3], [-1.6, -0.75, 3.3]];
/** s they take to be off it once nobody pulls it, and u they go. */
const HOPS = 1.6, OFF = 3.4;
/** The pot on its way home once nobody holds it: how fast it gets (u/s²) and s that it slides. */
const SLIDES = { by: 5, for: 6 } as const;
const CARRIED = 0.42;
const WOOL = ['#efe6d3', '#e4d8c1', '#f5efe2'], WOOD = ['#8a6748', '#6d4f3a', '#94714f'];

/** A fleece over a rail between two posts: its foot in the origin, its broad side to the south. */
const rackShape = (): THREE.BufferGeometry => mergeGeometries([
  ...[-1.35, 1.35].flatMap((x, k) => [inColour(new THREE.CylinderGeometry(0.08, 0.11, 2.35, 7).rotateZ(k ? -0.04 : 0.05).translate(x, 1.15, 0), WOOD[k]), inColour(new THREE.CylinderGeometry(0.05, 0.07, 1.5, 6).rotateX(0.6).translate(x, 0.62, -0.42), WOOD[2])]),
  inColour(new THREE.CylinderGeometry(0.07, 0.08, 3.1, 7).rotateZ(Math.PI / 2 + 0.02).translate(0, 2.18, 0), WOOD[2]),
])!;
/** The skin itself, hanging from its rail in the origin: a hide's outline with four short legs, and thick wool on it in locks. */
function fleeceShape(seed: number): THREE.BufferGeometry {
  const W = 2.9, H = 2.15, nx = 46, ny = 34, at = new Float32Array((nx + 1) * (ny + 1) * 3), rgb = new Float32Array(at.length), idx: number[] = [], pale = new THREE.Color(WOOL[seed % 3]), dark = new THREE.Color('#c4b397'), c = new THREE.Color();
  // (the middles of its locks, a little off a grid)
  const locks = Array.from({ length: 80 }, (_, k) => [((k % 10) + 0.5 + 0.9 * (hash(k * 1.7 + seed) - 0.5) + (Math.floor(k / 10) % 2) * 0.5) / 10 * W - W / 2, -((Math.floor(k / 10) + 0.5 + 0.8 * (hash(k * 2.9 + seed) - 0.5)) / 8) * H] as const);
  /** Half its width, u down from the rail: shoulders, a waist, haunches, and nothing below a ragged hem. */
  const half = (y: number, side: number): number => { const v = y / H, leg = Math.exp(-(((v - 0.16) / 0.1) ** 2)) * 0.34 + Math.exp(-(((v - 0.86) / 0.09) ** 2)) * 0.36; return (0.92 + leg - 0.1 * Math.sin(v * Math.PI) + 0.035 * Math.sin(y * 13 + side * 2 + seed)) * (v > 0.93 ? Math.sqrt(Math.max(0, 1 - ((v - 0.93) / 0.07) ** 2)) : 1); };
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const y = (j / ny) * H, u = (i / nx) * 2 - 1, x = u * half(y, Math.sign(u)), k = (j * (nx + 1) + i) * 3; let d = 9, e = 9;
    for (const [lx, ly] of locks) { const q = Math.hypot(x - lx, (-y - ly) * 0.8); if (q < d) { e = d; d = q; } else if (q < e) e = q; }
    const lump = Math.sin(Math.min(1, (e - d) * 4.2) * Math.PI / 2), rim = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 5)), fold = 0.06 * Math.sin(x * 3.1 + seed * 2) * (y / H);
    // (it goes over the rail at the top)
    at[k] = x; at[k + 1] = -y + 0.1; at[k + 2] = (j ? 0.09 : 0) + (0.05 + 0.08 * lump) * rim + fold;
    c.copy(dark).lerp(pale, 0.35 + 0.65 * lump).multiplyScalar(0.94 + 0.1 * hash(i * 3.1 + j * 7.7)); rgb.set([c.r, c.g, c.b], k);
    if (i < nx && j < ny) { const a = j * (nx + 1) + i; idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('color', new THREE.BufferAttribute(rgb, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** Runners, a bed of split logs and a rail round it: its middle in the origin, pulled toward +x. */
function sledgeShape(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, tilt = 0): void => { parts.push(inColour(new THREE.BoxGeometry(w, h, d).rotateZ(tilt).translate(x, y, z), c)); };
  for (const z of [-0.95, 0.95]) { box(4.6, 0.2, 0.16, -0.1, 0.14, z, WOOD[1]); box(0.9, 0.18, 0.16, 2.5, 0.38, z, WOOD[1], 0.62); for (const x of [-1.6, 0, 1.6]) box(0.16, 0.42, 0.14, x, 0.36, z, WOOD[0]); }
  for (let k = 0; k < 12; k++) box(0.4, 0.1, 2.35, -2.1 + k * 0.385, BED - 0.04, 0, k % 3 ? WOOD[k % 2 ? 0 : 2] : '#b58f63');
  for (const z of [-1.12, 1.12]) { for (let x = -2.1; x < 2.3; x += 1.05) box(0.1, 0.75, 0.1, x, BED + 0.34, z, WOOD[1]); box(4.4, 0.09, 0.08, 0, BED + 0.6, z, WOOD[2]); box(4.4, 0.08, 0.08, 0, BED + 0.3, z, WOOD[0]); }
  box(0.08, 0.09, 2.3, -2.15, BED + 0.6, 0, WOOD[2]); box(0.08, 0.09, 2.3, 2.15, BED + 0.45, 0, WOOD[2]);
  for (const z of [-0.6, 0.6]) parts.push(inColour(new THREE.CylinderGeometry(0.035, 0.035, 2, 5).rotateZ(Math.PI / 2 - 0.22).translate(3.4, 0.72, z), '#cda566'));
  return mergeGeometries(parts)!;
}
/** What each knock was for, cut into a stone (metres on its face, 0 0 its middle): one for snow, two for lost, three for supper, four for swords. */
const CUTS: readonly ((g: CanvasRenderingContext2D) => void)[] = [
  (g) => { for (let k = 0; k < 6; k++) { g.save(); g.rotate((k * Math.PI) / 3); line(g, [[0, 0], [0, -40]]); line(g, [[-12, -34], [0, -22], [12, -34]]); g.restore(); } },
  (g) => { g.beginPath(); g.arc(0, -28, 11, 0, TAU); g.stroke(); line(g, [[0, -17], [0, 12]]); line(g, [[-22, -30], [0, -8], [22, -30]]); line(g, [[-14, 38], [0, 12], [14, 38]]); },
  (g) => { g.beginPath(); g.arc(0, -4, 34, 0, Math.PI); g.closePath(); g.stroke(); for (const x of [-14, 0, 14]) line(g, [[x, -14], [x + 5, -22], [x - 5, -31], [x, -40]]); },
  (g) => { line(g, [[0, 40], [0, -26]]); line(g, [[-17, -16], [17, -16]]); line(g, [[0, 40], [-6, 30]]); line(g, [[0, 40], [6, 30]]); g.beginPath(); g.arc(0, -33, 6, 0, TAU); g.stroke(); },
];
function line(g: CanvasRenderingContext2D, pts: readonly (readonly [number, number])[]): void { g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
function cutIn(k: number): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 128; c.height = 192;
  const g = c.getContext('2d')!; g.lineCap = g.lineJoin = 'round';
  // (a pale lower edge and a dark cut: lit from above)
  for (const [off, colour, wide] of [[2.2, '#f3f0ea', 10], [0, '#2c2a30', 9]] as const) {
    g.strokeStyle = g.fillStyle = colour; g.lineWidth = wide; g.save(); g.translate(64 + off * 0.4, 68 + off); g.scale(1.25, 1.25); g.lineWidth = wide / 1.25; CUTS[k](g); g.restore();
    for (let n = 0; n <= k; n++) line(g, [[64 + (n - k / 2) * 22 + off * 0.4, 142 + off], [64 + (n - k / 2) * 22 + off * 0.4, 168 + off]]);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** u that a stone stands up out of the ground, so that small stones lying about don't hide its knocks. */
const HEAD_UP = 0.32;
/** A watchman's stone: its foot in the origin, its face to the south, leaning back. */
function headShape(k: number): THREE.BufferGeometry {
  const s = new THREE.Shape(), w = 0.86, h = 1.55, round = [0.5, 0.36, 0.62, 0.44][k], n = 9;
  s.moveTo(-w, -0.6); s.lineTo(w, -0.6); for (let q = 0; q <= n; q++) { const a = (q / n) * Math.PI; s.lineTo(Math.cos(a) * w * (0.97 + 0.05 * hash(q + k * 9)), h + Math.sin(a) * round * (0.95 + 0.1 * hash(q * 3 + k))); }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 }).translate(0, 0, -0.15), body = inColour(g, ['#9a968f', '#8d8b8a', '#a19a90', '#92908c'][k]);
  const snow = inColour(new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, Math.PI / 2).scale(w * 0.86, 0.17, 0.24).translate(0, h + round * 0.93, 0), '#eef3ff'), drift = inColour(new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, Math.PI / 2).scale(w * 1.3, 0.3, 0.55).translate(0.1, -HEAD_UP, 0.05), '#e8eefb');
  return mergeGeometries([body, snow, drift])!;
}
/** A shirt, a pair of long drawers and a sheet, on a line `wide` u long from the chain's arch to a pole, its middle over the origin. */
function washing(wide: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [inColour(new THREE.CylinderGeometry(0.02, 0.02, wide, 4).rotateZ(Math.PI / 2).toNonIndexed(), '#cda566')];
  // cloth hangs in folds that open downward and turns a little to the sky, or it is drawn as a flat grey sign
  const folds = new TessellateModifier(0.22, 6), cloth = (pts: readonly (readonly [number, number])[], x: number, c: string): void => {
    const g = folds.modify(new THREE.ShapeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))))), at = g.getAttribute('position'), n = g.getAttribute('normal');
    for (let i = 0; i < at.count; i++) {
      const px = at.getX(i), low = Math.min(1, -at.getY(i) / 1.1), k = 9, v = new THREE.Vector3(-0.09 * low * k * Math.cos(px * k + x), 0.45, 1).normalize();
      at.setZ(i, 0.09 * low * Math.sin(px * k + x)); n.setXYZ(i, v.x, v.y, v.z);
    }
    parts.push(inColour(g.translate(x, 0, 0), c));
  };
  cloth([[-0.35, 0], [0.35, 0], [0.75, -0.35], [0.6, -0.55], [0.38, -0.38], [0.4, -1.1], [-0.4, -1.1], [-0.38, -0.38], [-0.6, -0.55], [-0.75, -0.35]], -wide * 0.3, '#f1eadb');
  cloth([[-0.36, 0], [0.36, 0], [0.42, -1.15], [0.1, -1.15], [0, -0.4], [-0.1, -1.15], [-0.42, -1.15]], 0.05, '#c9564a');
  cloth([[-0.7, 0], [0.7, 0], [0.68, -1.2], [-0.72, -1.15]], wide * 0.31, '#b9c9dc');
  for (const g of parts) g.translate(0, 2.75, 0);
  parts.push(inColour(new THREE.CylinderGeometry(0.07, 0.1, 3, 7).translate(wide / 2, 1.45, 0).toNonIndexed(), WOOD[0]));
  return mergeGeometries(parts)!;
}

type Goat = NonNullable<ReturnType<typeof beast>>;
/** The goats of one place, once their body has loaded: all doing `move`, each from a time of its own. */
class Herd {
  readonly at = new THREE.Group(); private readonly all: { g: Goat; on: THREE.AnimationAction | null; move: string }[] = [];
  constructor(private readonly many: number) {}
  each(dt: number, pose: (k: number, o: THREE.Object3D) => string): void {
    while (this.all.length < this.many) { const g = beast('goat'); if (!g) return; g.body.scale.multiplyScalar(0.92 + 0.2 * hash(this.all.length * 3.3)); this.at.add(g.body); this.all.push({ g, on: null, move: '' }); }
    this.all.forEach((q, k) => {
      const move = pose(k, q.g.body), clip = q.g.clips[move];
      if (move !== q.move && clip) { const next = q.g.mixer.clipAction(clip).reset(); if (q.on) next.crossFadeFrom(q.on, 0.18, false); else next.time = hash(k * 7.1) * clip.duration; q.on = next.play(); q.move = move; }
      q.g.mixer.update(dt);
    });
  }
}
/** Something that is carried, where it was last, and the tick somebody still had it. */
interface Carried { x: number; y: number; a: number; at: number }

export class BellLandView {
  readonly group = new THREE.Group();
  private links: THREE.InstancedMesh | null = null; private chain: { x: number; y: number; a: number; k: number }[] = []; private laidAt: Pt | null = null;
  private readonly sledge = new THREE.Group(); private readonly goats = new Herd(HERD.length); private readonly pot = new THREE.Group(); private stew: THREE.Object3D | null = null;
  private readonly bowls: THREE.Group[] = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
  private readonly racks: { at: THREE.Group; wool: THREE.Mesh }[] = []; private readonly stones: THREE.Group[] = [];
  private readonly rests = new Herd(3); private readonly wash: THREE.Mesh; private readonly tub = new THREE.Group();
  private readonly last = new Map<string, Carried>();
  private def: World['def'] | null = null; private t = -1; private readonly o = new THREE.Object3D();

  constructor() {
    const lit = (o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, ...o }); moodLit(m); return m; };
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.raycast = () => {}; return o; };
    this.sledge.add(mesh(sledgeShape(), lit()));
    const rack = rackShape(), wood = lit();
    for (let k = 0; k < 6; k++) { const at = new THREE.Group(), wool = mesh(fleeceShape(k), lit({ roughness: 1, side: THREE.DoubleSide })); wool.position.set(0, 2.2, 0.06); at.add(mesh(rack, wood), wool); this.racks.push({ at, wool }); }
    for (let k = 0; k < 4; k++) { const g = new THREE.Group(), cut = lit({ vertexColors: false, map: cutIn(k), transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), face = mesh(new THREE.PlaneGeometry(1.2, 1.8).translate(0, 1.02, 0.206), cut); face.castShadow = false; g.add(mesh(headShape(k), lit()), face); this.stones.push(g); }
    this.wash = mesh(washing(4.4), lit({ side: THREE.DoubleSide }));
    this.group.add(this.sledge, this.goats.at, this.pot, ...this.bowls, ...this.racks.map((r) => r.at), ...this.stones, this.rests.at, this.wash, this.tub);
    const load = (url: string, use: (s: THREE.Group) => void): void => { void modelLoader().loadAsync(url).then(({ scene }) => { scene.updateMatrixWorld(true); scene.traverse((o) => { const m = o as THREE.Mesh; o.raycast = () => {}; if (m.isMesh) { m.castShadow = m.receiveShadow = true; moodLit(m.material as THREE.Material); } }); use(scene); }).catch((e) => console.warn(`no ${url} to draw`, e)); };
    load(potUrl, (s) => { this.stew = s.getObjectByName('stew') ?? null; this.pot.add(s); });
    load(dishUrl, (s) => { this.bowls.forEach((o, k) => { const one = s.clone(); one.scale.setScalar([0.45, 0.85, 1.35][k]); one.position.y = 0.07; o.add(one); }); });
    load(linkUrl, (s) => { let src: THREE.Mesh | null = null; s.traverse((o) => { if (!src && (o as THREE.Mesh).isMesh) src = o as THREE.Mesh; }); if (!src) return; const m: THREE.Mesh = src; this.links = new THREE.InstancedMesh(m.geometry.clone().applyMatrix4(m.matrixWorld).translate(0, 1.6, 0), m.material, LIES.most); this.links.castShadow = this.links.receiveShadow = true; this.links.frustumCulled = false; this.links.raycast = () => {}; this.links.count = 0; this.group.add(this.links); this.laidAt = null; });
  }

  /** What stands where it was set, and the way of the chain. */
  private place(w: World, ground: Ground): void {
    this.def = w.def; this.last.clear(); this.laidAt = null;
    const put = (o: THREE.Object3D, id: string, turn = 0, size = 1): void => { const m = markerOf(w.def, id); o.userData.on = m ? { x: m.x, y: m.y } : null; if (!m) return; o.position.copy(ground(m.x, m.y)); o.rotation.set(0, turn, 0, 'YXZ'); o.scale.setScalar(size); };
    this.bowls.forEach((o, k) => put(o, `trollhollow-bowl-${k}`, k * 2, 1));
    this.racks.forEach(({ at }, k) => put(at, `fleeces-rack-${k}`, (hash(k * 3.7) - 0.5) * 0.5, 1));
    this.stones.forEach((o, k) => { put(o, `watchgraves-stone-${k}`, (hash(k * 5.3) - 0.5) * 0.22, 1.12); o.position.y += HEAD_UP * 1.12; o.rotation.x = -0.16; o.rotation.z = (hash(k * 2.9) - 0.5) * 0.12; });
    put(this.wash, 'village-arch-0', 0, 1); this.wash.position.x += 5.6; { const m = markerOf(w.def, 'village-arch-0'); if (m) this.wash.position.y = ground(m.x + 5.6, m.y).y; }
    put(this.tub, 'thursday-tub', 0.4, 1);
    this.chain = [];
    for (let leg = 0; leg < 24; leg++) {
      const pts: Pt[] = []; for (let m = markerOf(w.def, `chain-${leg}-0`); m; m = markerOf(w.def, `chain-${leg}-${pts.length}`)) pts.push(m);
      // (a road or a thing of a place between two of them: there it goes on underground)
      let run = LIES.each / 2, n = 0, from = this.chain.length;
      // (one or two by themselves would look lost)
      const ends = (): void => { if (this.chain.length - from < 3) this.chain.length = from; from = this.chain.length; };
      for (let k = 1; k < pts.length; k++) {
        const p = pts[k - 1], q = pts[k], d = Math.hypot(q.x - p.x, q.y - p.y), a = Math.atan2(q.y - p.y, q.x - p.x);
        if (d > 5.5) { run = LIES.each / 2; ends(); continue; }
        for (; run < d; run += LIES.each, n++) this.chain.push({ x: p.x + Math.cos(a) * run, y: p.y + Math.sin(a) * run, a, k: leg * 97 + n });
        run -= d;
      }
      ends();
    }
  }
  /** The links near the camera: every other one flat, those between on their edge, and all of them more or less in the ground. */
  private lay(ground: Ground, eye: Pt): void {
    if (!this.links || (this.laidAt && Math.hypot(this.laidAt.x - eye.x, this.laidAt.y - eye.y) < AGAIN)) return;
    this.laidAt = { ...eye }; let n = 0; const o = this.o, turn = new THREE.Quaternion();
    workAdd('bell-chain', this.chain.length);
    for (const c of this.chain) {
      if (n >= LIES.most || Math.hypot(c.x - eye.x, c.y - eye.y) > SEEN) continue;
      const g = ground(c.x, c.y).clone(), reach = 1.1, a = ground(c.x + Math.cos(c.a) * reach, c.y + Math.sin(c.a) * reach).y, b = ground(c.x - Math.cos(c.a) * reach, c.y - Math.sin(c.a) * reach).y, edge = c.k % 2 === 1;
      const deep = LIES.deep[0] + (LIES.deep[1] - LIES.deep[0]) * hash(c.k * 1.9);
      o.position.set(g.x, g.y + (edge ? 0.3 : 0.16) - deep, g.z);
      // its long side along the way, tipped with the ground, and turned over
      o.quaternion.setFromAxisAngle(UP, -c.a + (hash(c.k * 3.1) - 0.5) * 0.3).multiply(turn.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(a - b, reach * 2) - Math.PI / 2 + (hash(c.k * 4.7) - 0.5) * 0.12)).multiply(turn.setFromAxisAngle(UP, edge ? 0.35 : Math.PI / 2 + (hash(c.k * 2.3) - 0.5) * 0.4));
      o.scale.setScalar(LIES.size * (0.95 + 0.1 * hash(c.k))); o.updateMatrix(); this.links.setMatrixAt(n++, o.matrix);
    }
    this.links.count = n; this.links.instanceMatrix.needsUpdate = true;
  }
  /** Where the load of a stop is or was let go of, and s since then. */
  private carried(w: World, id: string, now: number): (Carried & { since: number; held: boolean }) | null {
    const at = loadNow(w, id), m = markerOf(w.def, id);
    if (!m) return null;
    if (at) this.last.set(id, { x: at.x, y: at.y, a: at.a * TAU, at: now });
    // (a page that never saw them carry it finds it where they set out)
    const to = markerOf(w.def, `${id}-walk-1`) ?? m, from = markerOf(w.def, `${id}-walk-0`) ?? m, c = this.last.get(id) ?? { x: m.x, y: m.y, a: Math.atan2(to.y - from.y, to.x - from.x), at: -1e9 };
    return { ...c, held: !!at, since: at ? 0 : now - c.at };
  }

  sync(w: World, alpha: number, ground: Ground, eye: Pt): void {
    if (this.def !== w.def) this.place(w, ground);
    const t = (w.clock[0] + alpha) / 60, dt = this.t < 0 || t < this.t ? 0 : Math.min(0.1, t - this.t), over = taleEnded(w); if (t < this.t) this.last.clear(); this.t = t;
    const near = (p: Pt | null | undefined, r = SEEN): p is Pt => !!p && Math.hypot(p.x - eye.x, p.y - eye.y) < r;
    this.lay(ground, eye);
    for (const o of [...this.bowls, ...this.stones, ...this.racks.map((r) => r.at)]) o.visible = near(o.userData.on as Pt | null);
    this.racks.forEach(({ wool }, k) => { const burnt = fleeceBurnt(w, k), m = wool.material as THREE.MeshStandardMaterial; wool.visible = burnt < 1; m.color.setScalar(1 - 0.88 * Math.min(1, burnt * 1.8)); wool.scale.set(1 - 0.25 * burnt, 1 - 0.7 * burnt * burnt, 1); wool.rotation.x = 0.05 * Math.sin(t * 1.3 + k * 2) * (1 - burnt); });
    // the goats: pulled along, and off it by themselves when nobody has the rope
    const s = this.carried(w, 'goatroad', t), sees = !!s && near(s);
    this.sledge.visible = this.goats.at.visible = sees;
    if (s && sees) {
      const g = ground(s.x, s.y).clone(), c = Math.cos(s.a), q = Math.sin(s.a), f = ground(s.x + c * 1.8, s.y + q * 1.8).y - ground(s.x - c * 1.8, s.y - q * 1.8).y, u = s.held ? 0 : Math.min(1, s.since / HOPS);
      this.sledge.position.copy(g); this.sledge.rotation.set(0, -s.a, Math.atan2(f, 3.6) + (s.held ? 0.015 * Math.sin(t * 7) : 0), 'YXZ');
      this.goats.each(dt, (k, o) => {
        const [ahead, side, turn] = HERD[k], v = Math.max(0, Math.min(1, (u - k * 0.05) * 1.6)), out = v * v * (3 - 2 * v), a2 = s.a + (k / HERD.length) * TAU + 0.4, far = OFF + 1.6 * hash(k * 3.1), bx = s.x + c * ahead - q * side, by = s.y + q * ahead + c * side, tx = s.x + Math.cos(a2) * far * 1.2, ty = s.y + Math.sin(a2) * far * 0.9;
        const x = bx + (tx - bx) * out, y = by + (ty - by) * out, h = ground(x, y);
        o.position.set(h.x, h.y + BED * (1 - out) + (v > 0 && v < 1 ? 0.7 * Math.sin(v * Math.PI) : 0) + (s.held ? 0.02 * Math.abs(Math.sin(t * 7 + k)) : 0), h.z); o.rotation.y = Math.PI / 2 - (out > 0 ? a2 + (1 - out) * (s.a + turn - a2) : s.a + turn);
        return v > 0 && v < 1 ? 'hop' : v >= 1 ? (k % 3 ? 'graze' : 'chew') : k % 2 ? 'stand' : 'chew';
      });
    }
    // the pot: with the four who have it, on its way home by itself, and by the bowls
    const p = this.carried(w, 'trollpot', t), home = potNow(w); this.pot.visible = false;
    if (p && home) {
      const there = home.is !== POT.theirs, u = Math.min(home.t, SLIDES.for), away = there ? 0.5 * SLIDES.by * u * u : 0, sx = p.x - Math.cos(p.a) * away, sy = p.y - Math.sin(p.a) * away, slides = there && home.is === POT.back && home.t < SLIDES.for && near({ x: sx, y: sy });
      const at = slides || !there ? { x: sx, y: sy } : home;
      if (near(at)) {
        const g = ground(at.x, at.y), up = p.held ? CARRIED + 0.05 * Math.sin(t * 9) : 0, tugs = home.taken > 0 ? 0.09 * Math.sin(t * 13) : 0;
        this.pot.visible = true; this.pot.position.set(g.x, g.y + up, g.z); this.pot.rotation.set(tugs, slides ? t * 3 : 0.6, slides ? 0.12 * Math.sin(t * 11) : p.held ? 0.04 * Math.sin(t * 4.5) : tugs * 0.6); this.pot.scale.setScalar(0.92);
        if (this.stew) { const left = there ? 1 - home.eaten : 1; this.stew.visible = left > 0.02; this.stew.position.y = 0.35 + 1.37 * left; this.stew.scale.setScalar(0.8 + 0.2 * left); }
      }
    }
    // Thursdays
    const by = markerOf(w.def, 'thursday-troll'); this.wash.visible = over && near(this.wash.userData.on as Pt | null); this.tub.visible = over && near(this.tub.userData.on as Pt | null);
    if (this.tub.visible && !this.tub.children.length) { const m = kitModel('wash-tub'); if (m) { m.traverse((o) => { o.raycast = () => {}; }); this.tub.add(m); } } this.rests.at.visible = over && near(by);
    if (this.rests.at.visible && by) this.rests.each(dt * 0.6, (k, o) => { const a = [0.15, 0.95, 1.6][k], x = by.x + Math.cos(a) * 2.9, y = by.y + Math.sin(a) * 2.7, g = ground(x, y); o.position.set(g.x, g.y - 0.24, g.z); o.rotation.set(0, Math.PI / 2 - a - [0.8, -0.5, 0.9][k], k % 2 ? 0.1 : -0.1); return 'stand'; });
  }
}
