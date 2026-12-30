/**
 * The place of the last fight of "The supper bell" (sim bell.ts): the goblins' log wall with its gate and the old chain on it, the arches with their
 * links and hammers, the Cook's tower with the glass round its legs, and his pot. Everything is read from the world. The room's scene
 * (tools/wilds/bell-scene.mjs) has the ground, the larder and the core of the wall. What lies on the ground and flies is bell-marks.ts.
 * On the story's land the stronghold is one place, drawn while somebody is near it, and arches stand all over the pass: the nearest are drawn. The rest of that land is bell-land.ts.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BELL, BELL_LINK, BELL_PHASE, BELL_ROOM, COOK, MAX_SEATS, archesAll, archesNow, bellSite, cookNow, cookOver, cookSite, cookThere, quiltOff, towerLeft, towerNow, type World } from '@wizard-sim/sim';
import archUrl from '../../../../content/assets/bell/arch.glb?url';
import linkUrl from '../../../../content/assets/bell/link.glb?url';
import quiltUrl from '../../../../content/assets/bell/link-quilt.glb?url';
import hammerUrl from '../../../../content/assets/bell/log-hammer.glb?url';
import potUrl from '../../../../content/assets/bell/pot.glb?url';
import { tag } from '../census';
import { modelLoader } from '../world/gltf';
import { moodLit } from '../world/mood';
import { deckHigh, DECK, STAGE } from './bell-people';
import { BellLandView } from './bell-land';
import { BellMarks } from './bell-marks';
import { hash } from './fx/math';
import type { Occluder } from './kit-scene';

type Ground = (x: number, y: number) => THREE.Vector3;
/** u: the beam of an arch that the link and the hammer hang from, and where along it. */
const BEAM = 4.3, HAMMER = { x: 1.32, z: 0.42, size: 0.74, high: 0.84 }, BIG = 1.06;
/** How far back a hammer is drawn (radians), for a slow knock and a quick one; how far a link swings from a blow, and for how long (s) it does. */
const DRAWN = { slow: 0.34, fast: 0.17 }, SWINGS = 0.17, RINGS = 3.2;
/** u the logs stand before the middle of the stone that the wall has at its heart, so that none of it shows. */
const FRONT = 0.3;
const LOG = { from: 3.75, to: 27, high: 3.1 } as const;
const smooth = (k: number): number => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };

/** Split wood: long streaks, a few knots, darker toward its foot. */
export function grain(): THREE.DataTexture {
  const W = 64, H = 128, px = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const bend = 2.5 * Math.sin(y * 0.07 + x * 0.1), streak = hash(Math.floor(((x + bend + W) % W) / 3) * 3.7), fine = hash(Math.floor((x + bend + W) % W) * 1.3 + Math.floor(y / 21) * 7), knot = Math.hypot(((x - 40) / 5), ((y - 74) / 9)), o = (y * W + x) * 4;
    const l = 0.7 + 0.24 * streak + 0.12 * fine - (streak < 0.16 ? 0.24 : 0) - (knot < 1 ? 0.28 * (1 - knot) : 0);
    px[o] = Math.min(255, 255 * l); px[o + 1] = Math.min(255, 247 * l); px[o + 2] = Math.min(255, 235 * l); px[o + 3] = 255;
  }
  const t = new THREE.DataTexture(px, W, H, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
/** A geometry all of one colour, ready to be merged. */
export function coloured(g: THREE.BufferGeometry, colour: string, dark = 1): THREE.BufferGeometry {
  const q = g.index ? g.toNonIndexed() : g, c = new THREE.Color(colour).multiplyScalar(dark), n = q.attributes.position.count, at = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) at.set([c.r, c.g, c.b], k * 3);
  q.setAttribute('color', new THREE.BufferAttribute(at, 3));
  return q;
}
export const BARK = ['#8a6748', '#79583d', '#94714f', '#6d4f3a', '#83654d'], FRESH = '#d3a873', SNOW = '#eef3ff', ROPE = '#cda566';
/** A log that stands: its foot in the origin, a cut point on top, and snow on it. */
function stake(high: number, r: number, k: number, wood: THREE.BufferGeometry[], snow: THREE.BufferGeometry[] | null, put: (g: THREE.BufferGeometry) => THREE.BufferGeometry): void {
  const body = new THREE.CylinderGeometry(r * 0.93, r * 1.08, high, 9, 3), at = body.attributes.position as THREE.BufferAttribute;
  for (let n = 0; n < at.count; n++) { const e = 1 + 0.12 * (hash(k * 3 + Math.round(at.getX(n) * 9) * 1.7 + Math.round(at.getZ(n) * 9) * 2.9) - 0.5); at.setX(n, at.getX(n) * e); at.setZ(n, at.getZ(n) * e); }
  body.computeVertexNormals();
  wood.push(put(coloured(body.translate(0, high / 2, 0), BARK[Math.floor(hash(k * 5.3) * BARK.length)], 0.88 + 0.24 * hash(k * 9.1))));
  const tip = r * (1.7 + 0.8 * hash(k * 2.3));
  wood.push(put(coloured(new THREE.ConeGeometry(r * 0.95, tip, 7).translate(0, high + tip / 2, 0), FRESH, 0.8 + 0.2 * hash(k * 4.1))));
  if (snow && hash(k * 7.7) > 0.3) snow.push(put(new THREE.SphereGeometry(r * 0.62, 8, 5).scale(1, 0.75, 1).translate(-r * 0.12, high + tip * 0.68, -r * 0.1)));
}
export const beam = (a: THREE.Vector3, b: THREE.Vector3, r: number, sides = 7): THREE.BufferGeometry => { const d = b.clone().sub(a), l = d.length(); return new THREE.CylinderGeometry(r * 0.95, r, l, sides).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };
export const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** On a land: arches drawn at once, u from what the camera looks at that they are, and that the stronghold is. */
const DRAWN_ARCHES = 8, SEEN = { arch: 62, place: 95 } as const;

interface Hung { readonly at: THREE.Group; readonly link: THREE.Group; readonly quilt: THREE.Group; /** Wrapped by goblins, in a fleece. */ readonly wool: THREE.Group; readonly hammer: THREE.Group }

export class BellView {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly wood: THREE.MeshStandardMaterial; private readonly snow: THREE.MeshStandardMaterial;
  /** West and east of the gate. */
  private readonly walls: THREE.Group[] = [];
  private readonly stages = new THREE.Group();
  private readonly gate = new THREE.Group(); private readonly leaves: THREE.Group[] = []; private readonly broken = new THREE.Group();
  private readonly arches: Hung[] = [];
  private readonly deck = new THREE.Group(); private readonly pot = new THREE.Group();
  private readonly legs: { log: THREE.Mesh; stump: THREE.Mesh; glass: THREE.Mesh }[] = [];
  private readonly wreck = new THREE.Group();
  private readonly marks: BellMarks;
  private land: BellLandView | null = null;
  private readonly hides: Occluder[] = [];
  private def: World['def'] | null = null; private hp = 1; private hitAt = -9; private t = -1;

  constructor(private readonly parent: THREE.Object3D) {
    this.group.name = 'bell-place';
    const lit = (o: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ roughness: 0.95, ...o }); moodLit(m); return m; };
    this.wood = lit({ vertexColors: true, map: grain() }); this.snow = lit({ color: SNOW });
    for (let k = 0; k < DRAWN_ARCHES; k++) { const a: Hung = { at: new THREE.Group(), link: new THREE.Group(), quilt: new THREE.Group(), wool: new THREE.Group(), hammer: new THREE.Group() }; a.link.position.set(BELL_LINK.x, BEAM, 0); a.quilt.position.copy(a.link.position); a.wool.position.copy(a.link.position); a.hammer.position.set(HAMMER.x, BEAM, HAMMER.z); a.hammer.scale.set(HAMMER.size, HAMMER.high, HAMMER.size); a.at.scale.setScalar(BIG); a.at.add(a.link, a.quilt, a.wool, a.hammer); this.arches.push(a); this.group.add(a.at); }
    const load = (url: string, use: (scene: THREE.Group) => void): void => { void modelLoader().loadAsync(url).then(({ scene }) => {
      scene.traverse((o) => { o.raycast = () => {}; const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true; (m.material as THREE.Material).customProgramCacheKey = () => 'bell-prop'; moodLit(m.material as THREE.Material); } });
      use(scene);
    }).catch((e) => console.warn(`no ${url} to draw`, e)); };
    load(archUrl, (s) => this.arches.forEach((a) => a.at.add(s.clone())));
    load(linkUrl, (s) => { this.arches.forEach((a) => a.link.add(s.clone())); this.chain(s); });
    load(quiltUrl, (s) => {
      this.arches.forEach((a) => a.quilt.add(s.clone()));
      const wool = lit({ color: '#eadfc9', roughness: 1 }), fleece = s.clone(); fleece.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.name === 'link') m.material = wool; });
      this.arches.forEach((a) => a.wool.add(fleece.clone()));
    });
    load(hammerUrl, (s) => this.arches.forEach((a) => a.hammer.add(s.clone())));
    load(potUrl, (s) => { const h = s.getObjectByName('handle'); if (h) h.rotation.x = 1.15; this.pot.add(s); this.marks.pots(s); });
    for (const s of [-1, 1]) this.walls.push(this.wall(s));
    this.leaf(-1); this.leaf(1); this.splinters();
    this.tower();
    this.marks = new BellMarks();
    this.group.add(...this.walls, this.stages, this.gate, this.broken, this.deck, this.pot, this.wreck, this.marks.solid);
  }
  private mesh(g: THREE.BufferGeometry[], mat: THREE.Material): THREE.Mesh { const m = new THREE.Mesh(mergeGeometries(g.map((q) => (q.index ? q.toNonIndexed() : q)))!, mat); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; return m; }

  /** Logs side by side, never two alike, with rails and rope across them and snow drifted at their foot. */
  private wall(s: number): THREE.Group {
    const g = new THREE.Group(), wood: THREE.BufferGeometry[] = [], snow: THREE.BufferGeometry[] = [];
    let k = s > 0 ? 100 : 0;
    for (let x = LOG.from; x < LOG.to; k++) {
      const r = 0.34 + 0.12 * hash(k * 1.7), post = x === LOG.from, high = post ? LOG.high + 1.1 : LOG.high * (0.86 + 0.3 * hash(k * 6.1)), lean = post ? 0 : (hash(k * 8.3) - 0.5) * 0.09, tilt = (hash(k * 3.1) - 0.5) * 0.08, z = FRONT + (hash(k * 2.7) - 0.5) * 0.16;
      stake(high, post ? 0.5 : r, k, wood, snow, (q) => q.rotateY(k * 2.1).rotateZ(lean).rotateX(tilt).translate(s * (x + r), 0, z));
      x += r * 1.86 + (hash(k * 4.9) > 0.9 ? 0.18 : 0);
    }
    for (const y of [0.95, 2.15]) for (let n = 0; n < 4; n++) {
      const a = LOG.from + 0.2 + n * 5.75, b = Math.min(LOG.to, a + 6.1); wood.push(coloured(beam(v(s * a, y + 0.12 * hash(n + y), 0.5 + FRONT), v(s * b, y + 0.12 * hash(n * 3 + y), 0.52 + FRONT), 0.17), BARK[(n + 2) % 5]));
      for (const x of [a + 0.7, (a + b) / 2, b - 0.8]) for (let q = 0; q < 3; q++) wood.push(coloured(new THREE.TorusGeometry(0.23, 0.055, 5, 9).rotateY(Math.PI / 2).translate(s * (x + q * 0.11), y + 0.06, 0.5 + FRONT), ROPE, 0.9));
    }
    for (let x = LOG.from + 1, n = 0; x < LOG.to; n++) { const w = 0.7 + 1.1 * hash(n * 3.3 + s); snow.push(new THREE.SphereGeometry(1, 12, 6).scale(w * 1.15, 0.3 + 0.25 * hash(n + s * 3), 0.62).translate(s * (x + w * 0.6), 0, 0.6 + FRONT + 0.2 * hash(n))); x += w * 1.7; }
    g.add(this.mesh(wood, this.wood), this.mesh(snow, this.snow));
    return g;
  }
  /** Lengths of the old chain slung along the wall's front. */
  private chain(link: THREE.Group): void {
    for (const [s, from, n] of [[-1, 18.5, 5], [1, 18.6, 5]] as const) for (let k = 0; k < n; k++) {
      const q = link.clone(), sag = Math.sin(((k + 0.5) / n) * Math.PI) * 0.85;
      q.scale.setScalar(0.55); q.rotation.set(k % 2 ? 1.25 : 0.12, 0, Math.PI / 2 + s * Math.cos(((k + 0.5) / n) * Math.PI) * 0.35, 'ZXY'); q.position.set(s * (from + k * 1.75) + 0.9, 2.75 - sag, 0.72);
      this.walls[s < 0 ? 0 : 1].add(q);
    }
  }
  private leaf(s: number): void {
    const g = new THREE.Group(), wood: THREE.BufferGeometry[] = [], wide = BELL_ROOM.gateHalf, n = 5, each = wide / n;
    for (let k = 0; k < n; k++) stake(2.75 + 0.35 * hash(k * 3.9 + s), each * 0.52, 300 + k + (s > 0 ? 9 : 0), wood, null, (q) => q.translate(-s * each * (k + 0.5), 0.08, 0));
    for (const y of [0.8, 2.1]) wood.push(coloured(beam(v(0, y, 0.34), v(-s * wide * 0.98, y + 0.08, 0.34), 0.15), BARK[1]));
    wood.push(coloured(beam(v(-s * 0.2, 0.8, 0.42), v(-s * wide * 0.9, 2.1, 0.42), 0.13), BARK[3]));
    for (const y of [0.8, 2.1]) for (const x of [0.4, wide * 0.55]) wood.push(coloured(new THREE.TorusGeometry(0.24, 0.06, 5, 9).rotateY(Math.PI / 2).translate(-s * x, y, 0.3), ROPE));
    g.add(this.mesh(wood, this.wood)); g.position.x = s * wide; this.leaves.push(g); this.gate.add(g);
  }
  /** What is left of the gate: stumps and split logs, flung into the yard. */
  private splinters(): void {
    const wood: THREE.BufferGeometry[] = [], w = BELL_ROOM.gateHalf;
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) stake(0.55 + 0.7 * hash(k + s * 3), 0.28, 330 + k, wood, null, (q) => q.rotateZ(s * (0.18 + 0.2 * k)).translate(s * (w - 0.35 - k * 0.55), 0, 0));
    for (let k = 0; k < 13; k++) { const l = 0.9 + 1.7 * hash(k * 5.7), s = k % 2 ? 1 : -1, x = s * (1.5 + 3.4 * hash(k * 3.3)), z = -0.6 - 4.4 * hash(k * 7.1), r = 0.13 + 0.12 * hash(k); wood.push(coloured(new THREE.CylinderGeometry(r * 0.35, r, l, 6).rotateZ(Math.PI / 2 - 0.12).rotateY(k * 2.4).translate(x, r * 0.8, z), k % 3 ? BARK[k % 5] : FRESH)); }
    this.broken.add(this.mesh(wood, this.wood));
  }
  private tower(): void {
    const out = BELL.tower.out, wood: THREE.BufferGeometry[] = [], snow: THREE.BufferGeometry[] = [], half = out + 0.55;
    // the deck: split logs, two beams under them, stakes round it but on the side it is seen from
    for (let k = 0; k < 9; k++) wood.push(coloured(new THREE.BoxGeometry(half * 2 * (0.97 + 0.08 * hash(k * 3)), 0.2, (half * 2) / 9 - 0.03).rotateY((hash(k) - 0.5) * 0.03).translate((hash(k * 5) - 0.5) * 0.14, -0.1, -half + ((k + 0.5) * half * 2) / 9), k % 3 === 1 ? FRESH : BARK[k % 5], 0.95));
    for (const s of [-1, 1]) wood.push(coloured(beam(v(-half - 0.25, -0.34, s * out), v(half + 0.25, -0.34, s * out), 0.18), BARK[1]));
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) stake(0.95 + 0.35 * hash(k + s * 7), 0.15, 400 + k * 2 + s, wood, snow, (q) => q.rotateZ(-s * 0.08).translate(s * half, -0.2, -half + 0.2 + (k * (half * 2 - 0.4)) / 4));
    for (let k = 0; k < 6; k++) stake(1.05 + 0.4 * hash(k * 3), 0.16, 420 + k, wood, snow, (q) => q.rotateX(-0.06).translate(-half + 0.3 + (k * (half * 2 - 0.6)) / 5, -0.2, -half));
    for (const s of [-1, 1]) wood.push(coloured(beam(v(s * half, 0.62, -half), v(s * half, 0.62, half), 0.09), BARK[0]));
    this.deck.add(this.mesh(wood, this.wood), this.mesh(snow, this.snow));
    const glass = new THREE.MeshStandardMaterial({ color: '#9fe4f2', emissive: '#2a7f9c', emissiveIntensity: 0.5, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.42, depthWrite: false, flatShading: true }); moodLit(glass);
    for (let k = 0; k < 4; k++) {
      const parts: THREE.BufferGeometry[] = [], low: THREE.BufferGeometry[] = []; stake(1, 0.3, 440 + k, parts, null, (q) => q.rotateY(k * 2)); stake(0.42, 0.31, 450 + k, low, null, (q) => q.rotateZ(0.15 * (k % 2 ? 1 : -1)));
      parts.splice(1);   // (its top is under the deck)
      const pane = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 1, 7, 1), glass.clone()); pane.raycast = () => {}; pane.renderOrder = 2; moodLit(pane.material as THREE.Material);
      const leg = { log: this.mesh(parts, this.wood), stump: this.mesh(low, this.wood), glass: pane }; this.legs.push(leg); this.group.add(leg.log, leg.stump, leg.glass);
    }
    const bits: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 16; k++) { const a = k * 2.4, d = 1.5 + 2.1 * hash(k * 1.9), l = 0.8 + 1.8 * hash(k * 4.3), r = 0.12 + 0.13 * hash(k * 2.2); bits.push(coloured(new THREE.CylinderGeometry(r * 0.5, r, l, 6).rotateZ(Math.PI / 2 - 0.15).rotateY(k * 1.7).translate(Math.cos(a) * d, r, Math.sin(a) * d), k % 4 ? BARK[k % 5] : FRESH)); }
    this.wreck.add(this.mesh(bits, this.wood));
  }
  /** What never moves. */
  private place(w: World, ground: Ground): void {
    this.def = w.def;
    const s = w.trip ? cookSite(w) : bellSite(w), g = ground(s.gate.x, s.gate.y).clone();
    for (const o of [...this.walls, this.gate, this.broken]) o.position.copy(g);
    this.wreck.position.copy(ground(s.tower.x, s.tower.y));
    this.stages.clear();
    const wood: THREE.BufferGeometry[] = [], snow: THREE.BufferGeometry[] = [];
    s.walls.forEach((p, n) => {
      const x = p.x - s.gate.x, z = p.y - s.gate.y;
      for (let k = 0; k < 5; k++) wood.push(coloured(new THREE.BoxGeometry(0.43, 0.14, 1.9).rotateY((hash(k + n * 5) - 0.5) * 0.05).translate(x - 0.92 + k * 0.46, STAGE - 0.07, z - 0.25), k % 2 ? BARK[(k + n) % 5] : FRESH, 0.92));
      for (const q of [-1, 1]) { wood.push(coloured(beam(v(x + q * 0.85, 0, z + 0.5), v(x + q * 0.85, STAGE - 0.1, z + 0.5), 0.14), BARK[1])); wood.push(coloured(beam(v(x + q * 0.85, 0.1, z - 0.7), v(x + q * 0.85, STAGE - 0.15, z + 0.55), 0.08), BARK[3])); }
      snow.push(new THREE.SphereGeometry(1, 10, 5).scale(0.5, 0.1, 0.22).translate(x - 0.5, STAGE, z - 1));
    });
    this.stages.add(this.mesh(wood, this.wood), this.mesh(snow, this.snow)); this.stages.position.copy(g);
    this.hides.length = 0; this.group.updateMatrixWorld(true);
    for (const o of this.walls) this.hides.push({ obj: o, box: new THREE.Box3().setFromObject(o), hole: true });
  }
  hide(): void { this.group.removeFromParent(); this.t = -1; }

  sync(w: World, alpha: number, drawnAt: (i: number) => readonly [number, number], ground: Ground, headAt: (i: number) => THREE.Vector3 | null, occluders: Occluder[], eye: { x: number; y: number }): void {
    if (!this.group.parent) this.parent.add(this.group);
    if (this.def !== w.def) this.place(w, ground);
    for (const h of this.hides) if (!occluders.includes(h)) occluders.push(h);
    const t = (w.clock[0] + alpha) / 60, cook = cookNow(w), site = bellSite(w), s = w.trip ? cookSite(w) : site, back = t < this.t; this.t = t;
    const here = !w.trip || Math.hypot(s.gate.x - eye.x, s.gate.y - eye.y) < SEEN.place, there = cookThere(w);
    for (const o of [...this.walls, this.stages, this.gate, this.broken, this.deck, this.pot, this.wreck, ...this.legs.flatMap((l) => [l.log, l.stump, l.glass])]) o.visible = here;
    // the hammers and the links
    const hung = there || site !== s ? archesNow(w, site) : [], rests = { wrapped: false, knocks: 0, by: -1, struck: -1, calls: false }, off = quiltOff(w), hammers = cook?.does === COOK.hammers || cook?.does === COOK.pleads;
    const cooks = here ? s.arches.map((a, k) => ({ ...rests, x: a.x, y: a.y, wrapped: k === 2 && !cookOver(w), ...(site === s ? hung[k] : {}), busy: k === 3 && hammers, quilt: false, fleece: false })) : [];
    const roads = archesAll(w).map((a) => ({ ...rests, x: a.x, y: a.y, wrapped: a.wrapped, ...(a.now ? hung[a.k] : {}), busy: false, quilt: a.id === 'quilt', fleece: a.id === 'fleeces' }));
    const all = [...cooks, ...roads].map((a) => ({ a, d: Math.hypot(a.x - eye.x, a.y - eye.y) })).filter(({ d }) => !w.trip || d < SEEN.arch).sort((a, b) => a.d - b.d).slice(0, DRAWN_ARCHES);
    this.arches.forEach((q, n) => { q.at.visible = n < all.length; });
    all.forEach(({ a }, n) => {
      const q = this.arches[n], busy = a.busy, seat = a.by >= 0 && a.by < MAX_SEATS, beat = (busy || !seat ? BELL.knock.fast * (busy ? 3.6 : 1) : BELL.knock.slow) / 60, whole = seat ? (BELL.knock.slow * BELL.knock.knocks) / 60 : BELL.knock.goblin / 60;
      const u = busy ? (t % beat) / beat : a.by >= 0 ? ((a.knocks * whole + alpha / 60) % beat) / beat : -1, far = seat ? DRAWN.slow : DRAWN.fast;
      // drawn back, let go, and on the link as the knock lands
      const swing = u < 0 ? 0 : u < 0.62 ? far * smooth(u / 0.62) : far * (1 - ((u - 0.62) / 0.38) ** 2);
      const since = busy ? (t % beat) : a.struck >= 0 ? a.struck / 60 + alpha / 60 : 99, dies = a.wrapped ? 0.35 : 1, k2 = Math.max(a.calls ? 0.28 : 0, since < RINGS ? (1 - since / RINGS) ** 1.5 : 0);
      q.hammer.rotation.z = u < 0 && since < 1.6 ? 0.16 * Math.exp(-since * 2.4) * Math.sin(since * 5) : swing;
      q.link.rotation.z = q.quilt.rotation.z = q.wool.rotation.z = -SWINGS * dies * k2 * Math.sin((since < RINGS ? since : t) * 5.4); q.link.rotation.y = 0.05 * k2 * Math.sin(t * 31);
      q.link.visible = !a.wrapped; q.quilt.visible = a.wrapped && !a.fleece; q.wool.visible = a.wrapped && a.fleece; q.at.position.copy(ground(a.x, a.y));
      // (pulled at from below until it is off)
      if (a.wrapped && a.quilt && off > 0) { q.quilt.rotation.y = 0.05 * Math.sin(t * 9); q.quilt.rotation.z += 0.07 * Math.sin(t * 6.3) * Math.min(1, off * 4); } else q.quilt.rotation.y = 0;
    });
    // the gate, by what is left of it
    if (w.trip) { if (!this.land) this.group.add((this.land = new BellLandView()).group); this.land.sync(w, alpha, ground, eye); }
    if (!here) { this.marks.sync(w, alpha, drawnAt, ground, headAt, 0); return; }
    const at = w.bell!.at, up = there ? at[2] > 0 : !cookOver(w), hp = !there ? 1 : up ? at[2] / Math.max(1, at[3]) : 0;
    if (back) this.hitAt = -9;
    if (hp < this.hp - 0.004) this.hitAt = t;
    this.hp = hp;
    const since = t - this.hitAt, shake = since < 0.5 ? Math.sin(since * 42) * (1 - since * 2) * 0.05 : 0, worn = 1 - hp;
    this.gate.visible = up; this.broken.visible = !up;
    this.leaves.forEach((g, k) => { const side = k ? 1 : -1; g.rotation.y = side * (-0.42 * worn * worn + shake); g.rotation.x = -0.2 * worn * worn + shake * 0.6; g.rotation.z = side * 0.1 * worn; });
    // the tower
    const now = there ? towerNow(w, s) : towerLeft(s, !cookOver(w)), high = there ? deckHigh(w, alpha) : DECK[now.storeys], feet = ground(s.tower.x, s.tower.y), fell = now.fell >= 0 && now.fell < 0.45;
    this.deck.position.set(feet.x, feet.y + Math.max(0.42, high), feet.z); this.deck.rotation.set(fell ? 0.12 * Math.sin(now.fell * 30) : now.storeys ? 0 : 0.1, 0, fell ? 0.1 * Math.sin(now.fell * 24) : now.storeys ? 0 : -0.14);
    now.legs.forEach((l, k) => {
      const m = this.legs[k], p = ground(l.x, l.y);
      m.log.visible = l.up && high > 0.6; m.stump.visible = !l.up; m.glass.visible = l.up && l.glass > 0 && there && w.bell!.state[0] >= BELL_PHASE.yard;
      m.log.position.copy(p); m.log.scale.set(1, high - 0.3, 1); m.log.rotation.z = (1 - l.hp) * 0.09 * (k % 2 ? -1 : 1); m.stump.position.copy(p);
      const tall = Math.min(2.5, high - 0.4); m.glass.position.set(p.x, p.y + tall / 2, p.z); m.glass.scale.set(1, tall, 1); (m.glass.material as THREE.MeshStandardMaterial).opacity = 0.2 + 0.24 * l.glass;
    });
    this.wreck.visible = now.storeys < DECK.length - 1; this.wreck.scale.setScalar(now.storeys ? 0.85 : 1.1);
    // his pot: up there with him, else by whatever is left of it
    if (cook) { const on = cook.up || now.storeys > 0; this.pot.position.set(feet.x + (on ? -0.95 : -2.7), on ? this.deck.position.y : feet.y, feet.z + (on ? -0.7 : 1.4)); this.pot.scale.setScalar(on ? 0.72 : 0.9); this.pot.rotation.y = 0.6; }
    this.marks.sync(w, alpha, drawnAt, ground, headAt, high);
  }
}
