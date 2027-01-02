/**
 * What a fight brings with it besides its enemies, from its data (sim set-piece.ts): things made of plain shapes, the words over them and the rings round them, boons as
 * rings under whoever has them, where something is about to come up or burst, and rooms with floors, walls and doors. Rooms are laid once; the rest is read from the world each frame.
 * why: design/2027-01-01-set-pieces-as-data
 */
import * as THREE from 'three';
import { GUARD_POST, KIND, MAX_BODIES, MAX_SEATS, PIECE, PLACES, SIM_HZ, boonsOf, challengeNow, pieceDoor, inRooms, layRooms, soonOf, stoodBy, type Boon, type Challenge, type Part, type PieceThing as Thing, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { GroundRings } from './ground-rings';
import { CUT, GLOW } from './indoor-walls';
import { Mown } from './mown';
import { PLACES_OF } from './places';

type Ground = (x: number, y: number) => THREE.Vector3;
/** u: a wall's height, its least, its thickness, and how much height it may have for each u it stands south of a floor, so that it hides none of it. */
const TALL = 2.9, LOW = 0.9, THICK = 0.6, RISE = 0.9;
/** How far one block of a wall goes into the next, u, so that no light comes between, and how far the black hangs off a wall. */
const LAP = 0.015, OFF = 0.02;
/** A door's planks, height and thickness, u; s it takes to move; bars in a u of grating. */
const PLANKS = 6, HIGH = 2.1, LEAF = 0.46, MOVES = 0.3, BARS = 2.2;
/** u the black goes on round the rooms of a dark fight. */
const BEYOND = 46;
/** s before a thing is gone that it begins to flicker. */
const GOING = 3;
const RED = new THREE.Color('#ff1030'), GOLD = new THREE.Color('#ffd76a'), PALE = new THREE.Color('#b9a98c'), BAD = new THREE.Color('#c04cff');
/** What each boon's ring looks like; one that does its wearer no good is BAD. */
export const BOON_LOOK: Readonly<Record<Boon, { color: string; word: string }>> = { runes: { color: '#7fc4ff', word: 'Runes come back' }, harm: { color: '#ffb02e', word: 'Harm done' }, taken: { color: '#f2f2ff', word: 'Harm taken' }, pace: { color: '#7dff9a', word: 'Pace' }, mend: { color: '#ff7f9f', word: 'Health' } };
const COLORS = Object.fromEntries(Object.entries(BOON_LOOK).map(([k, v]) => [k, new THREE.Color(v.color)])) as Record<Boon, THREE.Color>;
export const goodBoon = (kind: Boon, by: number): boolean => (kind === 'mend' ? by > 0 : kind === 'taken' ? by < 1 : by > 1);
/** Each floor: its colours, and how wide and deep one tile or board is, u. */
const FLOOR = { stone: [['#75706c', '#6a6561', '#7e7974'], 2, 1], wood: [['#7d5f45', '#735639', '#86684c'], 3, 1], earth: [['#6b5642', '#65513d', '#705b47'], 1, 1], tiles: [['#8d8271', '#6b5d52'], 1, 1], carpet: [['#4a5272', '#434b6a'], 1, 1] } as const;
const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const clamp = (v: number): number => Math.max(0, Math.min(1, v));

const shapeOf = (p: Part): THREE.BufferGeometry => {
  const [w, h, d] = p.size;
  switch (p.shape) {
    case 'ball': return new THREE.IcosahedronGeometry(0.5, 2).scale(w, h, d);
    case 'box': return new THREE.BoxGeometry(w, h, d);
    case 'post': case 'disc': return new THREE.CylinderGeometry(0.5, 0.5, 1, 14).scale(w, h, d);
    case 'cone': return new THREE.ConeGeometry(0.5, 1, 14).scale(w, h, d);
    case 'gem': return new THREE.OctahedronGeometry(0.5).scale(w, h, d);
    case 'ring': return new THREE.TorusGeometry(0.42, 0.08, 8, 24).scale(w, h, d / 0.16);
  }
};
/** Words on a plate, as a picture for a sprite. */
export function plate(text: string): THREE.Sprite {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, font = "600 40px 'Palatino Linotype', Palatino, Georgia, serif";
  g.font = font; c.width = Math.ceil(g.measureText(text).width) + 36; c.height = 62;
  g.fillStyle = '#1a1726d0'; g.beginPath(); g.roundRect(1, 1, c.width - 2, c.height - 2, 14); g.fill();
  g.font = font; g.fillStyle = '#ffe9bd'; g.textBaseline = 'middle'; g.fillText(text, 18, 33);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true }));
  s.scale.set((0.62 * c.width) / c.height, 0.62, 1); s.renderOrder = 60; s.raycast = () => {};
  return s;
}

interface Kind { thing: Thing; parts: { mesh: THREE.InstancedMesh; at: THREE.Matrix4 }[]; top: number; color: THREE.Color; signs: THREE.Sprite[]; takes: boolean }
interface Leaf { sign?: THREE.Sprite; group: THREE.Group; planks: THREE.Mesh[]; bar: THREE.Mesh | null; idle: THREE.Mesh | null; grate: boolean; k: number }

export class SetPieceView {
  private readonly group = tag(new THREE.Group(), 'buildings');
  private readonly rings = new GroundRings(160);
  private kinds: Kind[] = []; private leaves: Leaf[] = [];
  private readonly mown = new Mown();
  private fight: Challenge | null = null; private at = [0, 0]; private loaded = -1; private last = -1;
  private readonly m = new THREE.Matrix4(); private readonly base = new THREE.Matrix4(); private readonly o = new THREE.Object3D();

  constructor(private readonly parent: THREE.Object3D) { this.group.name = 'set piece'; }

  private box(to: THREE.Object3D, wide: number, high: number, deep: number, mat: THREE.Material, x: number, up: number, y: number): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(wide, high, deep), mat);
    m.position.set(x, up + high / 2, y); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; to.add(m);
    return m;
  }

  private build(f: Challenge, ground: Ground): void {
    const [px, py] = this.at;
    if (f.rooms && !(f.look && PLACES_OF[f.look])) this.lay(f, ground); // (a place of its own draws its rooms itself)
    this.kinds = (f.things ?? []).map((thing): Kind => {
      const many = thing.solid ? thing.at!.length : PIECE.things, o = this.o;
      let top = 0;
      const parts = thing.parts.map((p) => {
        const mesh = new THREE.InstancedMesh(shapeOf(p), new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.75, flatShading: p.shape !== 'ball', emissive: p.color, emissiveIntensity: p.glows ? 1.1 : GLOW }), many);
        mesh.frustumCulled = false; mesh.castShadow = !p.glows; mesh.receiveShadow = true; mesh.raycast = () => {}; mesh.count = 0; this.group.add(mesh);
        const [x, up, y] = p.at ?? [0, p.size[1] / 2, 0], [a, b, c] = p.turn ?? [0, 0, 0];
        o.position.set(x, up, y); o.rotation.set((a * Math.PI) / 180, (b * Math.PI) / 180, (c * Math.PI) / 180); o.scale.setScalar(1); o.updateMatrix();
        top = Math.max(top, up + Math.max(p.size[1], p.turn ? Math.max(p.size[0], p.size[2]) : 0) / 2);
        return { mesh, at: o.matrix.clone() };
      });
      const bright = thing.parts.find((p) => p.glows) ?? thing.parts[0];
      return { thing, parts, top, color: new THREE.Color(bright.color), signs: [], takes: !!f.acts?.some((a) => 'take' in a.when && a.when.take === thing.id) };
    });
    // (where a thing that stands in the way is, no grass)
    for (const t of f.things ?? []) if (t.solid) for (const [x, y] of t.at!) this.mown.take(this.parent, ground(px + x - t.solid / 2, py + y - t.solid / 2), ground(px + x + t.solid / 2, py + y + t.solid / 2));
    this.group.add(this.rings.mesh);
  }

  /** Floors, walls and doors. */
  private lay(f: Challenge, ground: Ground): void {
    const [px, py] = this.at, rooms = f.rooms!, doors = f.doors ?? [], laid = layRooms(rooms, doors);
    const paint = (color: THREE.ColorRepresentation, more: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness: 0.95, emissive: color, emissiveIntensity: GLOW, ...more });
    const inDoor = (x: number, y: number): boolean => laid.doors.some((l) => !!l && x >= l[0] - 0.35 && x <= l[2] + 0.35 && y >= l[1] - 0.35 && y <= l[3] + 0.35);
    /** As high as it can be at x, y without hiding the floor north of it. */
    const floored = (x: number, y: number): boolean => inRooms(rooms, x, y) || inDoor(x, y);
    const high = (x: number, y: number): number => {
      let d = 0.35;
      while (d < 3.4 && !floored(x, y - d)) d += 0.25;
      if (d >= 3.4) return TALL;
      for (let k = 0, step = 0.125; k < 5 && d > 0.35; k++, step /= 2) d += floored(x, y - d) ? -step : step;
      return Math.min(TALL, LOW + Math.max(0, d - 0.6) * RISE);
    };
    // (blocks whose tops lean with the height, so that a side wall slopes down instead of standing in steps)
    const c = new THREE.Color(), stone: number[] = [], shades: number[] = [];
    const block = (x1: number, y1: number, x2: number, y2: number, north: number, south: number): void => {
      const a = ground(px + x1, py + y1), b = ground(px + x2, py + y2), low = Math.min(a.y, b.y) - 0.5, n = a.y + north, z = b.y + south;
      const v = [[a.x, low, a.z], [b.x, low, a.z], [b.x, low, b.z], [a.x, low, b.z], [a.x, n, a.z], [b.x, n, a.z], [b.x, z, b.z], [a.x, z, b.z]];
      for (const q of [4, 7, 6, 4, 6, 5, 3, 2, 6, 3, 6, 7, 1, 0, 4, 1, 4, 5, 2, 1, 5, 2, 5, 6, 0, 3, 7, 0, 7, 4]) stone.push(...v[q]);
      c.set('#8a847d').multiplyScalar(0.84 + 0.24 * hash(x1, y1));
      for (let k = 0; k < 30; k++) shades.push(c.r, c.g, c.b);
    };
    const ends: [number, number][] = [], half = THICK / 2;
    for (const [x1, y1, x2, y2] of laid.walls) {
      const flat = y1 === y2, l = flat ? x2 - x1 : y2 - y1, n = Math.max(1, Math.round(l / 1.1)), d = l / n;
      for (let k = 0; k < n; k++) {
        if (flat) { const up = high(x1 + (k + 0.5) * d, y1); block(x1 + k * d - LAP, y1 - half, x1 + (k + 1) * d + LAP, y1 + half, up, up); }
        else block(x1 - half, y1 + k * d - LAP, x1 + half, y1 + (k + 1) * d + LAP, high(x1, y1 + k * d + 0.01), high(x1, y1 + (k + 1) * d - 0.01));
      }
      for (const q of [[x1, y1], [x2, y2]] as [number, number][]) if (!ends.some(([x, y]) => x === q[0] && y === q[1])) ends.push(q);
    }
    for (const [x, y] of ends) { const e = half * 1.25, up = Math.min(high(x - 0.45, y), high(x, y), high(x + 0.45, y)) + 0.1; block(x - e, y - e, x + e, y + e, up, up); }
    const made = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(stone, 3)).setAttribute('color', new THREE.Float32BufferAttribute(shades, 3)); made.computeVertexNormals();
    const walls = new THREE.Mesh(made, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, emissive: '#8a847d', emissiveIntensity: GLOW, shadowSide: THREE.DoubleSide }));
    walls.castShadow = walls.receiveShadow = true; walls.raycast = () => {}; this.group.add(walls);

    const pos: number[] = [], col: number[] = [], index: number[] = [];
    const tile = (x: number, y: number, x2: number, y2: number, up: number, shade: THREE.Color): void => {
      const q = pos.length / 3;
      for (const [a, b] of [[x, y], [x2, y], [x2, y2], [x, y2]]) { const g = ground(px + a, py + b); pos.push(g.x, g.y + up, g.z); col.push(shade.r, shade.g, shade.b); }
      index.push(q, q + 2, q + 1, q, q + 3, q + 2);
    };
    rooms.forEach((r, n) => {
      const [colors, wide, deep] = FLOOR[r.floor ?? 'stone'];
      for (let y = r.from[1]; y < r.to[1] - 1e-6; y++) for (let x = r.from[0]; x < r.to[0] - 1e-6; x++) {
        const row = Math.floor((y - r.from[1]) / deep), at = Math.floor((x - r.from[0] + (row % 2) * (wide / 2)) / wide);
        c.set(colors[colors.length === 2 ? (row + at) % 2 : Math.floor(hash(at + n * 7, row) * colors.length)]).multiplyScalar(0.92 + 0.14 * hash(at, row + n));
        tile(x, y, Math.min(x + 1, r.to[0]), Math.min(y + 1, r.to[1]), 0.06 + n * 0.001, c);
      }
      this.mown.take(this.parent, ground(px + r.from[0] - 0.4, py + r.from[1] - 0.4), ground(px + r.to[0] + 0.4, py + r.to[1] + 0.4));
    });
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3)).setIndex(index); g.computeVertexNormals();
    const floor = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); floor.receiveShadow = true; floor.raycast = () => {}; this.group.add(floor);
    if (f.dark) this.blacken(rooms, high, ground);

    const wood = paint('#8a5a34'), pale = paint('#b07c48'), iron = paint('#3b3d45');
    this.leaves = doors.map((d, k): Leaf => {
      // (a frame of its own: x along the door, z across it, away from the side it is barred from)
      const [x1, y1, x2, y2] = laid.doors[k]!, flat = y1 === y2, long = flat ? x2 - x1 : y2 - y1, group = new THREE.Group(), frame = new THREE.Group(), q = ground(px + (x1 + x2) / 2, py + (y1 + y2) / 2), grate = !d.bar;
      frame.position.copy(q); frame.rotation.y = flat ? 0 : -Math.PI / 2; this.group.add(frame);
      for (const e of [-1, 1]) { const tall = Math.min(TALL - 0.3, high(flat ? (e < 0 ? x1 : x2) : x1, flat ? y1 : e < 0 ? y1 : y2) + 0.25); this.box(frame, 0.26, tall, THICK + 0.14, wood, (e * long) / 2, 0, 0); }
      const hinge = new THREE.Group(); hinge.position.x = -long / 2; frame.add(hinge); hinge.add(group);
      if (!d.bar && !d.shut && !d.id) return { group, planks: [], bar: null, idle: null, grate, k: 0 };
      const planks = grate
        ? [...Array.from({ length: Math.round(long * BARS) }, (_, n) => this.box(group, 0.13, HIGH, 0.13, iron, ((n + 0.5) / Math.round(long * BARS)) * long, 0, 0)), ...[0.5, 1.5].map((up) => this.box(group, long, 0.14, 0.18, iron, long / 2, up, 0))]
        : Array.from({ length: PLANKS }, (_, n) => this.box(group, long / PLANKS - 0.04, HIGH - 0.12 * hash(n, x1), LEAF, n % 2 ? wood : pale, (n + 0.5) * (long / PLANKS), 0.05, 0));
      if (grate) return { group, planks, bar: null, idle: null, grate, k: -1 };
      const side = flat ? Math.sign(d.bar![1] - y1) : -Math.sign(d.bar![0] - x1), bar = this.box(frame, long + 0.5, 0.24, 0.2, iron, 0, 1.05, side * (LEAF / 2 + 0.12)), r = ground(px + d.bar![0], py + d.bar![1]);
      hinge.userData.way = side;
      const idle = this.box(this.group, 0.24, 2.2, 0.2, iron, r.x + (flat ? 0 : -side * 0.9), r.y, r.z - (flat ? side * 0.9 : 0)); idle.rotation.z = 0.12;
      return { group, planks, bar, idle, grate, k: -1 };
    });
  }

  /** Everything but the rooms, black, and over all that stands there: as high at each spot as a wall would be. */
  private blacken(rooms: NonNullable<Challenge['rooms']>, high: (x: number, y: number) => number, ground: Ground): void {
    const [px, py] = this.at, e = THICK / 2, near = (x: number, y: number): boolean => rooms.some((r) => x > r.from[0] - e && x < r.to[0] + e && y > r.from[1] - e && y < r.to[1] + e);
    const west = Math.min(...rooms.map((r) => r.from[0])), east = Math.max(...rooms.map((r) => r.to[0])), north = Math.min(...rooms.map((r) => r.from[1])), south = Math.max(...rooms.map((r) => r.to[1]));
    const cuts = (from: 0 | 1, a: number, b: number): number[] => { const at = [a - BEYOND, b + BEYOND]; for (const r of rooms) at.push(r.from[from] - e, r.to[from] + e); for (let v = Math.floor(a) - 1; v <= b + 5; v++) at.push(v); return [...new Set(at)].sort((p, q) => p - q); };
    const xs = cuts(0, west, east), ys = cuts(1, north, south), pos: number[] = [], index: number[] = [], level = ground(px, py).y;
    const quad = (...at: number[]): void => { const q = pos.length / 3; pos.push(...at); index.push(q, q + 2, q + 1, q, q + 3, q + 2); };
    /** How high the black lies along the north and the south edge of a cell of the grid, null where a room is. */
    const over = (i: number, j: number): [number, number] | null => { if (i + 1 >= xs.length) return null; const x = (xs[i] + xs[i + 1]) / 2; return near(x, (ys[j] + ys[j + 1]) / 2) ? null : [level + high(x, ys[j] + 0.01), level + high(x, ys[j + 1] - 0.01)]; };
    for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < xs.length; i++) {
      const up = over(i, j), next = over(i + 1, j);
      if (!up) continue;
      const a = ground(px + xs[i], py + ys[j]), b = ground(px + xs[i + 1], py + ys[j + 1]);
      quad(a.x, up[0], a.z, b.x, up[0], a.z, b.x, up[1], b.z, a.x, up[1], b.z);
      // (and what shows between two cells at different heights)
      if (next && (next[0] !== up[0] || next[1] !== up[1])) quad(b.x, up[0], a.z, b.x, up[1], b.z, b.x, next[1], b.z, b.x, next[0], a.z);
    }
    // (and down to the ground where it meets the rooms, behind their walls: over a low corner the land would show under it)
    const hung: number[] = [], hang = (x1: number, y1: number, x2: number, y2: number, up1: number, up2: number): void => { const a = ground(px + x1, py + y1), b = ground(px + x2, py + y2), low = level - 1; hung.push(a.x, up1, a.z, a.x, low, a.z, b.x, up2, b.z, b.x, up2, b.z, a.x, low, a.z, b.x, low, b.z); };
    for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < xs.length; i++) {
      const up = over(i, j);
      if (!up) continue;
      if (i && !over(i - 1, j)) hang(xs[i] + OFF, ys[j], xs[i] + OFF, ys[j + 1], up[0], up[1]);
      if (i + 2 < xs.length && !over(i + 1, j)) hang(xs[i + 1] - OFF, ys[j], xs[i + 1] - OFF, ys[j + 1], up[0], up[1]);
      if (j && !over(i, j - 1)) hang(xs[i], ys[j] + OFF, xs[i + 1], ys[j] + OFF, up[0], up[0]);
      if (j + 2 < ys.length && !over(i, j + 1)) hang(xs[i], ys[j + 1] - OFF, xs[i + 1], ys[j + 1] - OFF, up[1], up[1]);
    }
    const skirt = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(hung, 3)), new THREE.MeshBasicMaterial({ color: CUT, fog: false, side: THREE.DoubleSide }));
    skirt.frustumCulled = false; skirt.raycast = () => {}; this.group.add(skirt);
    const m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setIndex(index), new THREE.MeshBasicMaterial({ color: CUT, fog: false, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide }));
    m.renderOrder = 50; m.frustumCulled = false; m.raycast = () => {}; this.group.add(m);
  }

  private clear(): void {
    this.mown.back();
    this.group.traverse((m) => {
      if (m instanceof THREE.Sprite) { m.material.map?.dispose(); m.material.dispose(); }
      if (m instanceof THREE.Mesh && m !== this.rings.mesh) { if (m instanceof THREE.InstancedMesh) m.dispose(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    });
    this.group.clear(); this.kinds = []; this.leaves = [];
  }

  /** Is there a floor underfoot? */
  floored(x: number, y: number): boolean { const f = this.fight; return !!f?.rooms && inRooms(f.rooms, x - this.at[0], y - this.at[1]); }

  /** `now`: s of the world. `at`: where a body is drawn. `loadedAt`: of the land it stands on (kit-scene.ts), for it is laid on that ground and among those plants. */
  sync(w: World, now: number, at: (i: number) => readonly [number, number], ground: Ground, loadedAt: number): void {
    const f = challengeNow(w)?.fight;
    if (!f || !w.piece) return this.hide();
    if (this.fight !== f || this.loaded !== loadedAt) { this.clear(); this.at = [...PLACES[f.place]]; this.build(f, ground); this.fight = f; this.loaded = loadedAt; }
    if (!this.group.parent) this.parent.add(this.group);
    const gap = now - this.last, dt = this.last < 0 || gap < -0.5 || gap > 1 ? 1e3 : Math.max(0, gap);
    this.last = now; this.rings.begin();
    this.drawThings(w, f, now, ground);
    this.drawDoors(w, f, dt, ground);
    for (const s of soonOf(w, f, this.at[0], this.at[1])) this.rings.add(ground(s.x, s.y), s.r, RED, 0.95, s.k, 0.55, 1, s.kind === 'blast' ? 0.07 : 0.14);
    this.drawBoons(w, at, ground);
    this.rings.end();
  }

  private drawThings(w: World, f: Challenge, now: number, ground: Ground): void {
    const p = w.piece!, n = this.kinds.map(() => 0);
    const stood = this.kinds.map((_, k) => stoodBy(w, f, k));
    for (let k = 0; k < PIECE.things; k++) {
      if (!p.what[k] || p.st[k] <= 0) continue;
      const d = p.what[k] - 1, kind = this.kinds[d], { thing } = kind, s = p.st[k] / SIM_HZ, g = ground(p.x[k], p.y[k]), left = (thing.lies ?? Infinity) - s, o = this.o;
      const dim = left < GOING && Math.sin(now * (14 - left * 2)) < -0.1, fresh = Math.min(1, s / 0.3), many = n[d]++;
      const sign = thing.label ? (kind.signs[many] ??= this.sign(thing.label)) : null;
      if (kind.parts[0].mesh.instanceMatrix.count <= many) continue;
      const up = thing.moves === 'bobs' || thing.moves === 'floats' ? 0.12 * Math.sin(now * 2.6 + k) + (thing.moves === 'floats' ? 0.5 : 0.12) : 0;
      o.position.set(g.x, g.y + up, g.z); o.rotation.set(0, thing.moves === 'spins' || thing.moves === 'floats' ? now * 1.6 + k : 0, 0); o.scale.setScalar(dim ? 0.55 : Math.max(0.01, fresh)); o.updateMatrix(); this.base.copy(o.matrix);
      for (const q of kind.parts) q.mesh.setMatrixAt(many, this.m.multiplyMatrices(this.base, q.at));
      if (sign) { sign.visible = !(stood[d] > 0); /* (the ring tells them, and the words would lie over who stands there) */ sign.position.set(g.x, g.y + up + kind.top + 0.55, g.z); }
      if (kind.takes) this.rings.add(g, Math.max(0.7, (thing.near ?? PIECE.near) * 0.75), kind.color, dim ? 0.3 : 0.95, 1, 0.22, 1, 0.13);
      if (stood[d] >= 0) this.rings.add(g, thing.near ?? PIECE.near, stood[d] > 0 ? GOLD : kind.color, 1, stood[d], 0.35, 1, 0.07);
    }
    this.kinds.forEach((kind, d) => {
      for (const q of kind.parts) { q.mesh.count = Math.min(n[d], q.mesh.instanceMatrix.count); q.mesh.instanceMatrix.needsUpdate = true; }
      kind.signs.forEach((s, k) => { if (k >= n[d]) s.visible = false; });
    });
  }
  private sign(text: string): THREE.Sprite { const s = plate(text); this.group.add(s); return s; }

  private drawDoors(w: World, f: Challenge, dt: number, ground: Ground): void {
    this.leaves.forEach((l, k) => {
      if (!l.planks.length) return;
      const q = pieceDoor(w, f, k), shut = +q.shut, hinge = l.group.parent!;
      l.k = clamp(l.k < 0 ? shut : l.k + (q.shut ? dt : -dt) / MOVES);
      // (a grating sinks into the floor: from above, one drawn up would hang in the picture)
      if (l.grate) { l.group.position.y = -(1 - l.k) * (HIGH + 0.1); l.group.visible = l.k > 0; return; }
      const whole = q.whole / GUARD_POST.hp, post = w.post!, since = post.hit[q.bar] / SIM_HZ, jolt = since < 0.35 ? (1 - since / 0.35) * Math.sin(since * 70) : 0;
      hinge.rotation.y = -(hinge.userData.way as number) * (1 - l.k) * Math.PI * 0.97;
      const gone = q.whole <= 0 ? PLANKS - 1 : Math.floor((1 - whole) * (PLANKS - 1) + 1e-6);
      l.planks.forEach((m, n) => { m.visible = [2, 4, 1, 3, 5, 0].indexOf(n) >= gone; m.position.z = 0.12 * jolt * (n % 2 ? 1 : 0.5); });
      l.bar!.visible = q.shut; l.idle!.visible = !q.shut && q.whole > 0;
      const [x, y] = f.doors![k].bar!, t = post.bar[q.bar], sign = (l.sign ??= this.sign('Bar the door')), by = ground(this.at[0] + x, this.at[1] + y);
      sign.visible = !q.shut && q.whole > 0 && !t; sign.position.set(by.x, by.y + 2.9, by.z);
      if (q.whole <= 0) return;
      this.rings.add(by, GUARD_POST.near, t ? GOLD : PALE, t ? 1 : 0.75, t > 0 ? t / (GUARD_POST.takes * SIM_HZ) : 0, 0.5, whole, 0.12);
    });
  }

  private drawBoons(w: World, at: (i: number) => readonly [number, number], ground: Ground): void {
    const b = w.bodies, foes = boonsOf(w, MAX_SEATS);
    for (let i = 0; i < MAX_BODIES; i++) {
      const own = i < MAX_SEATS ? (b.kind[i] === KIND.wizard && w.seats.active[i] && !b.downed[i] ? boonsOf(w, i) : []) : b.kind[i] === KIND.enemy && b.hp[i] > 0 ? foes : [];
      if (!own.length) continue;
      const [x, y] = at(i), g = ground(x, y);
      own.forEach((q, n) => this.rings.add(g, b.r[i] + 0.45 + 0.22 * n, goodBoon(q.kind, q.by) ? COLORS[q.kind] : BAD, i < MAX_SEATS ? 1 : 0.7, n ? 0 : 1, n ? 0 : 0.14, q.share, 0.16));
    }
  }

  hide(): void { if (!this.fight) return; this.group.removeFromParent(); this.clear(); this.fight = null; }
}
