/**
 * The harvest barn (a rated fight with `straw`, sim straw.ts): boarded walls with their posts and braces, what the roof leaves to be seen of itself from
 * inside (the cut ends of its beams and the edge of its thatch), the stacks as they burn down to ash, the cart, and the yard and track outside its two
 * doors. Made once, of the game's own building timber; how far each stack has burnt is read from the world each frame. why: design/2027-01-02-a-barn-whose-straw-burns
 */
import * as THREE from 'three';
import { PLACES, STACK, STRAW, T, challengeNow, type World } from '@wizard-sim/sim';
import { tag } from '../../census';
import { boulder, colour, dice, type Rnd } from '../../world/building/dress';
import { M, geometry } from '../../world/building/mesh';
import { leafless, lookMats } from '../../world/building/surface';
import { ironLantern } from '../../world/kit-lights';
import { smokeMesh, tintSmoke } from '../../world/kit-smoke';
import { BodyBurn } from '../fx/body-burn';
import { MAX } from '../fx/statuses';
import { Masonry, stuffs } from '../lobby-hall';
import { ashGeometry, litterGeometry, stackGeometry, strawMat } from './straw';

/** Its inside, u from the place's middle: west, north, east, south; half of its doors; how high its walls and its door posts are, and how thick a wall is. */
const IN = { w: -15, n: -9, e: 15, s: 9, door: 3.2, back: 3 } as const, HIGH = 4.5, LINTEL = 3.7, THICK = 0.5;
/** The yard up the screen and the track down it: where their hedges stand. */
const YARD = { half: 6.5, n: -21 } as const, TRACK = { half: 28, s: 14.5 } as const;
/** u that the roof's edge lies over the walls and out past them, and its bundles' length. */
const EAVE = { in: 0.55, out: 3.4, rise: 0.75 } as const;
const BOARDS = ['#8a5a36', '#7a4e30', '#95633c', '#6e462c', '#845538'] as const, FRAME = '#6f4427', CUT = '#d8a566', DOOR = '#8d5b33';
/** How high a stack is, and the share of that it has sunk to just before it falls to ash. */
const TALL = 2.05, SUNK = 0.42, CHAR = new THREE.Color('#2a1c16');
/** The flames on a stack for each u of its length, and their height and radius. */
const FLAMES = 1.05, FLAME = [1.9, 0.72] as const;
/** s that the ash takes to come up as a stack falls, and that its embers glow. */
const FALLS = 0.6, GLOWS = 40;

/** The lamps, in the fight's own u: for whichever way rooms are lit. */
export const BARN_LAMPS = [{ x: 9.4, y: -8.2, up: 2.5, color: '#ffb45a', strength: 1 }] as const;

interface Heap { straw: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; ash: THREE.Group; embers: THREE.MeshBasicMaterial; x: number; y: number; long: number; fell: number }

const pick = <V>(of: readonly V[], rnd: Rnd): V => of[Math.floor(rnd() * of.length)];

/** A boarded wall from a to b along x or y, its inside toward `s`: boards with the day between them, posts, rails and braces. */
function boarded(q: Masonry, along: 'x' | 'y', a: number, b: number, face: number, s: 1 | -1, high: number, rnd: Rnd, posts: readonly number[], from = 0): void {
  const at = (u: number, off: number, z: number): [number, number, number] => (along === 'x' ? [u, face - s * off, z] : [face - s * off, u, z]), inward: [number, number, number] = along === 'x' ? [0, s, 0] : [s, 0, 0];
  for (let u = a; u < b - 0.02;) {
    const w = Math.min(b - u, 0.42 + 0.26 * rnd()), gap = rnd() < 0.34 ? 0.07 : 0.015, top = high - 0.02;
    q.timber(at(u + w / 2, 0.2 + 0.03 * rnd(), from), at(u + w / 2, 0.2 + 0.03 * rnd(), top), w - gap, 0.1, inward, pick(BOARDS, rnd), rnd);
    u += w;
  }
  for (const z of [1.15, 3.05]) if (z > from + 0.2) q.timber(at(a, 0.08, z), at(b, 0.08, z), 0.3, 0.2, inward, FRAME, rnd);
  q.timber(at(a, 0.05, high - 0.16), at(b, 0.05, high - 0.16), 0.34, 0.3, inward, FRAME, rnd);
  for (const u of posts) q.timber(at(u, -0.06, from), at(u, -0.06, high), 0.5, 0.42, inward, FRAME, rnd);
  for (let k = 0; k + 1 < posts.length; k++) {
    const u = posts[k], v = posts[k + 1], d = Math.min(1.9, (v - u) * 0.6);
    if (from) continue;
    if (k % 2) q.timber(at(u + 0.1, 0.02, high - 0.3 - d), at(u + d, 0.02, high - 0.3), 0.26, 0.2, inward, FRAME, rnd); else q.timber(at(v - 0.1, 0.02, high - 0.3 - d), at(v - d, 0.02, high - 0.3), 0.26, 0.2, inward, FRAME, rnd);
  }
}

/** The barn's timber: its walls, posts, doors and the sill down the screen. */
function layBarn(q: Masonry, rnd: Rnd): void {
  const d = IN.door, run = (a: number, b: number, n: number): number[] => Array.from({ length: n }, (_, k) => a + ((b - a) * k) / (n - 1));
  boarded(q, 'x', IN.w, -d - 0.25, IN.n, 1, HIGH, rnd, run(IN.w + 0.2, -d - 0.25, 4)); boarded(q, 'x', d + 0.25, IN.e, IN.n, 1, HIGH, rnd, run(d + 0.25, IN.e - 0.2, 4));
  boarded(q, 'x', -d, d, IN.n, 1, HIGH, rnd, [], LINTEL);
  q.timber([-d - 0.3, IN.n + 0.1, LINTEL], [d + 0.3, IN.n + 0.1, LINTEL], 0.42, 0.44, [0, 1, 0], FRAME, rnd);
  for (const [x, s] of [[IN.w, 1], [IN.e, -1]] as const) boarded(q, 'y', IN.n, IN.s + 0.2, x, s, HIGH, rnd, run(IN.n + 0.3, IN.s, 5));
  // its doors up the screen, thrown open into the yard
  for (const s of [-1, 1]) {
    const hinge = s * d, out = (u: number): [number, number] => [hinge + s * u * 0.34, IN.n - 0.35 - u * 0.94];
    for (let k = 0; k < 6; k++) { const [x, y] = out((k + 0.5) * 0.5); q.timber([x, y, 0.08], [x, y, LINTEL - 0.3 - 0.06 * rnd()], 0.47, 0.1, [-s, 0, 0], k % 2 ? DOOR : BOARDS[2], rnd); }
    for (const z of [0.7, 2.7]) { const [x0, y0] = out(0.05), [x1, y1] = out(2.95); q.timber([x0 - s * 0.1, y0, z], [x1 - s * 0.1, y1, z], 0.28, 0.1, [-s, 0, 0], FRAME, rnd); }
  }
  // the sill down the screen, cut off low so that it hides nobody
  for (const s of [-1, 1]) {
    q.timber([s * IN.back, IN.s + 0.05, 0.36], [s * (IN.e + 0.3), IN.s + 0.05, 0.36], 0.5, 0.46, [0, 0, 1], FRAME, rnd);
    q.timber([s * (IN.back + 0.1), IN.s + 0.05, 0], [s * (IN.back + 0.1), IN.s + 0.05, 1.05], 0.5, 0.5, [0, 1, 0], FRAME, rnd);
    q.timber([s * (IN.e + 0.1), IN.s + 0.05, 0], [s * (IN.e + 0.1), IN.s + 0.05, HIGH], 0.6, 0.6, [0, 1, 0], FRAME, rnd);
  }
  // the roof's beams, sawn off over the walls
  for (const x of [-12, -7.6, -3.3, 3.3, 7.6, 12]) q.timber([x, IN.n - 0.6, HIGH + 0.2], [x, IN.n + 1.35, HIGH + 0.2], 0.46, 0.46, [0, 0, 1], CUT, rnd);
  for (const y of [-6.4, -2, 2.4, 6.8]) for (const s of [-1, 1]) q.timber([s * (IN.e + 0.6), y, HIGH + 0.2], [s * (IN.e - 1.2), y, HIGH + 0.2], 0.46, 0.46, [0, 0, 1], CUT, rnd);
  // what the roof stands on
  for (const x of [-3.9, 3.9]) for (const y of [-5.6, 4.4]) { q.trunk([x, y, 0.3], [x, y, 2.5], 0.3, '#8a5c3a', rnd); }
}

/** The thatch's edge, all round but down the screen: bundles of straw laid from the walls outward and down, as the roof goes. */
function thatch(rnd: Rnd): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], c = new THREE.Color(), lo = new THREE.Color('#7a4f1c'), hi = new THREE.Color('#f0bf57');
  const lock = (p: THREE.Vector3, dir: THREE.Vector3, side: THREE.Vector3, l: number, w: number, tone: number): void => {
    const up = new THREE.Vector3().crossVectors(side, dir).normalize(); if (up.y < 0) up.negate();
    const tip = p.clone().addScaledVector(dir, l), a = p.clone().addScaledVector(side, -w / 2), b = p.clone().addScaledVector(side, w / 2), m = p.clone().addScaledVector(dir, l * 0.5).addScaledVector(up, w * 0.55), e = tip.clone().addScaledVector(side, -w * 0.22), f = tip.clone().addScaledVector(side, w * 0.22);
    const put = (x: THREE.Vector3, n: THREE.Vector3, k: number): void => { pos.push(x.x, x.y, x.z); nor.push(n.x, n.y, n.z); c.copy(lo).lerp(hi, Math.max(0, Math.min(1, k))); col.push(c.r, c.g, c.b); }, na = up.clone().addScaledVector(side, -0.7).normalize(), nb = up.clone().addScaledVector(side, 0.7).normalize();
    for (const [x, y, z, n] of [[a, m, e, na], [m, b, f, nb], [m, f, e, up]] as const) { put(x, n, tone); put(y, up, tone + 0.25); put(z, n, tone + 0.05); }
  };
  const band = (from: [number, number], to: [number, number], out: [number, number]): void => {
    const L = Math.hypot(to[0] - from[0], to[1] - from[1]), t = new THREE.Vector3((to[0] - from[0]) / L, 0, (to[1] - from[1]) / L), o = new THREE.Vector3(out[0], 0, out[1]), deep = EAVE.in + EAVE.out;
    // (rows from the far edge in, each lying over the one before; the last hangs over the wall into the barn)
    for (let row = 0; row * 0.42 < deep; row++) for (let u = -EAVE.out; u < L + EAVE.out; u += 0.16) {
      const g = EAVE.out - row * 0.42, along = u + 0.14 * rnd(); if (along < -Math.max(0, g) || along > L + Math.max(0, g)) continue; // (mitred at the corners)
      const p = new THREE.Vector3(from[0], HIGH + 0.42 + EAVE.rise * (1 - Math.max(0, g) / EAVE.out) + 0.05 * rnd(), from[1]).addScaledVector(t, along).addScaledVector(o, g - 0.3);
      lock(p, o.clone().multiplyScalar(1).setY(-0.25 - 0.1 * rnd()).addScaledVector(t, (rnd() - 0.5) * 0.3).normalize(), t, 0.85 + 0.2 * rnd(), 0.2 + 0.08 * rnd(), 0.25 + 0.6 * rnd());
    }
    for (let u = 0; u < L; u += 0.075) { // its cut edge, looking in
      const p = new THREE.Vector3(from[0], HIGH + 1.12 + 0.08 * rnd(), from[1]).addScaledVector(t, u + 0.05 * rnd()).addScaledVector(o, -EAVE.in + 0.12 * rnd());
      lock(p, o.clone().multiplyScalar(-0.3 - 0.15 * rnd()).setY(-1).addScaledVector(t, (rnd() - 0.5) * 0.35).normalize(), t, 0.5 + 0.28 * rnd(), 0.13, 0.1 + 0.55 * rnd());
    }
  };
  band([IN.w, IN.n], [IN.e, IN.n], [0, -1]); band([IN.w, IN.n], [IN.w, IN.s], [-1, 0]); band([IN.e, IN.n], [IN.e, IN.s], [1, 0]);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
}

/** The cart in the middle, piled with straw that nobody can light. */
function layCart(q: Masonry, rnd: Rnd): void {
  const [x0, x1, y0, y1] = [-1.25, 1.25, -5, -2.2], z = 0.75;
  for (let k = 0; k < 6; k++) { const x = x0 + ((k + 0.5) * (x1 - x0)) / 6; q.timber([x, y0, z], [x, y1, z], 0.4, 0.1, [0, 0, 1], pick(BOARDS, rnd), rnd); }
  for (const h of [0.98, 1.36]) { for (const x of [x0, x1]) q.timber([x, y0, h], [x, y1, h], 0.34, 0.1, [1, 0, 0], pick(BOARDS, rnd), rnd); for (const y of [y0, y1]) q.timber([x0, y, h], [x1, y, h], 0.34, 0.1, [0, 1, 0], pick(BOARDS, rnd), rnd); }
  for (const x of [x0, x1]) for (const y of [y0, y1]) q.timber([x, y, z - 0.15], [x, y, 1.68], 0.16, 0.16, [0, 1, 0], FRAME, rnd);
  for (const s of [-1, 1]) { // (wheels: a rim of short pieces, and spokes)
    const x = s * 1.42, cy = -3.1, r = 0.72, N = 12;
    for (let k = 0; k < N; k++) { const a = (k / N) * 2 * Math.PI, b = ((k + 1.06) / N) * 2 * Math.PI; q.timber([x, cy + Math.cos(a) * r, r + 0.03 + Math.sin(a) * r], [x, cy + Math.cos(b) * r, r + 0.03 + Math.sin(b) * r], 0.15, 0.14, [1, 0, 0], FRAME, rnd); if (k % 2) q.timber([x, cy, r + 0.03], [x, cy + Math.cos(a) * r, r + 0.03 + Math.sin(a) * r], 0.1, 0.08, [1, 0, 0], BOARDS[2], rnd); }
    q.trunk([x - 0.14, cy, r + 0.03], [x + 0.14, cy, r + 0.03], 0.16, FRAME, rnd);
  }
  for (const x of [-0.5, 0.5]) q.timber([x, y1, z - 0.05], [x * 0.9, y1 + 0.85, 0.14], 0.13, 0.13, [0, 0, 1], FRAME, rnd);
}

/** The ground as one sheet of squares, each corner with a colour: `tone` gives it. (Squares: the headless renderer gets the depth of very large triangles wrong.) */
function sheet(x0: number, y0: number, x1: number, y1: number, each: number, up: number, tone: (x: number, y: number) => THREE.Color): THREE.BufferGeometry {
  const nx = Math.ceil((x1 - x0) / each), ny = Math.ceil((y1 - y0) / each), pos: number[] = [], col: number[] = [], nor: number[] = [], index: number[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = x0 + ((x1 - x0) * i) / nx, y = y0 + ((y1 - y0) * j) / ny, c = tone(x, y); pos.push(x, up, y); nor.push(0, 1, 0); col.push(c.r, c.g, c.b); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3)).setIndex(index);
}

const vec4s = (): THREE.Vector4[] => Array.from({ length: MAX }, () => new THREE.Vector4());

export class BarnView {
  private readonly group = tag(new THREE.Group(), 'buildings');
  private readonly gas = { uP: { value: vec4s() }, uS: { value: vec4s() }, uS2: { value: vec4s() }, uClock: { value: 0 } };
  private readonly burn = new BodyBurn(MAX, this.gas);
  private readonly smokes = [7, 19, 43].map((seed) => smokeMesh({ z: 0, r: 0.6, puffs: 10, life: 4.5, rise: 4.5, drift: 1.1, grow: 2.6 }, 1, seed));
  private heaps: Heap[] = [];
  private made = '';

  constructor(private readonly parent: THREE.Object3D, private readonly fx: THREE.Object3D) { this.group.name = 'harvest barn'; }

  private mesh(g: THREE.BufferGeometry, m: THREE.Material, casts = true): THREE.Mesh { const o = new THREE.Mesh(g, m); o.castShadow = casts; o.receiveShadow = true; o.raycast = () => {}; this.group.add(o); return o; }

  private build(w: World): void {
    const f = challengeNow(w)!.fight, rnd = dice('harvest barn'), q = new Masonry(), mats = stuffs(), straw = strawMat();
    layBarn(q, rnd); layCart(q, rnd);
    // the threshing floor between the doors: boards, worn pale down their middle
    for (let y = IN.n - 0.3; y < IN.s + 0.3; y += 0.5) { let x = -3.9; while (x < 3.9 - 0.01) { const l = Math.min(3.9 - x, 1.7 + 1.6 * rnd()); q.timber([x + 0.02, y + 0.25, -0.02], [x + l - 0.02, y + 0.25, -0.02], 0.47, 0.1, [0, 0, 1], pick(['#8b6446', '#7d583d', '#96704f', '#84603f'], rnd), rnd); x += l; } }
    for (const m of q.meshes(mats)) this.group.add(m);
    const rough = leafless(lookMats().rough), stones = [];
    for (const x of [-3.9, 3.9]) for (const y of [-5.6, 4.4]) for (let k = 0; k < 7; k++) { const a = (k / 7) * 2 * Math.PI; stones.push(...boulder([(x + 0.36 * Math.cos(a)) / M, (y + 0.36 * Math.sin(a)) / M, 0.12 / M], (0.2 + 0.05 * rnd()) / M, colour('#8d8478', 'rough'), rnd).rough); }
    for (const s of [-1, 1]) for (const x of [3.9, 7.4, 11, 14.4]) for (const o of [-0.34, 0.3]) stones.push(...boulder([(s * x + o) / M, (IN.s + 0.2) / M, 0.06 / M], (0.34 + 0.08 * rnd()) / M, colour('#8d8478', 'rough'), rnd).rough);
    this.mesh(geometry(stones, false, true), rough);
    // the day outside, through the gaps between the boards
    const day = new THREE.MeshBasicMaterial({ color: '#ffcf7a' });
    for (const [x0, x1] of [[IN.w, -IN.door - 0.3], [IN.door + 0.3, IN.e]]) { const o = this.mesh(new THREE.PlaneGeometry(x1 - x0, HIGH - 0.5), day, false); o.position.set((x0 + x1) / 2, HIGH / 2, IN.n - 0.34); }
    for (const s of [-1, 1]) { const o = this.mesh(new THREE.PlaneGeometry(IN.s - IN.n, HIGH - 0.5), day, false); o.position.set(s * (IN.e + 0.34), HIGH / 2, 0); o.rotation.y = -s * Math.PI / 2; }
    this.mesh(thatch(rnd), straw);

    // the floors: trodden earth inside, a yard of grass with a path up the screen, and a track down it
    const earth = new THREE.Color('#6b4a38'), dark = new THREE.Color('#3e2a2c'), grass = new THREE.Color('#5d7d2c'), pale = new THREE.Color('#a98a5c'), c = new THREE.Color(), grain = (x: number, y: number): number => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
    const wave = (x: number, y: number): number => 0.5 + 0.25 * Math.sin(x * 0.9 + 1.3 * Math.sin(y * 0.6)) + 0.25 * Math.sin(y * 1.1 + 1.7 * Math.sin(x * 0.5)), soil = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    this.mesh(sheet(IN.w - 0.3, IN.n - 0.3, IN.e + 0.3, IN.s + 0.2, 0.25, 0.01, (x, y) => c.copy(earth).lerp(dark, 0.55 * Math.max(0, 1 - Math.min(x - IN.w, IN.e - x, y - IN.n) / 1.4)).multiplyScalar(0.8 + 0.22 * wave(x, y) + 0.16 * grain(x, y))), soil, false);
    this.mesh(sheet(-YARD.half - 3, YARD.n - 3, YARD.half + 3, IN.n - 0.3, 0.25, 0.005, (x, y) => c.copy(grass).lerp(pale, Math.max(0, Math.min(1, (2.9 + 0.6 * wave(x, y * 2) - Math.abs(x)) / 0.9))).multiplyScalar(0.85 + 0.2 * wave(x * 2, y) + 0.2 * grain(x, y))), soil, false);
    this.mesh(sheet(-TRACK.half - 1, IN.s + 0.2, TRACK.half + 1, TRACK.s + 0.6, 0.25, 0.005, (x, y) => c.copy(grass).multiplyScalar(0.72).lerp(pale, Math.max(0, Math.min(1, (1.5 + 0.4 * wave(x, y * 2) - Math.min(Math.abs(y - 12), Math.abs(x) < 3 && y < 12 ? 0 : 9)) / 0.6))).multiplyScalar(0.72 + 0.2 * wave(x * 2, y) + 0.2 * grain(x, y))), soil, false);

    const stacks = f.straw!.stacks, inStack = (x: number, y: number): boolean => stacks.some(([a, b, e, d]) => x > a && x < e && y > b && y < d);
    const spots: [number, number][] = []; while (spots.length < 2600) { const x = IN.w + 0.3 + rnd() * 29.4, y = IN.n + 0.3 + rnd() * 17.4, lane = Math.abs(x) > 6.5 && Math.abs(x) < 10.1; if (!inStack(x, y) && rnd() < (lane ? 1 : Math.abs(x) < 3.9 ? 0.1 : 0.45)) spots.push([x, y]); }
    let n = 0; this.mesh(litterGeometry(spots.length, () => spots[n++], rnd), straw, false);
    const pile = this.mesh(stackGeometry(2.5, 2.9, 1, rnd), straw); pile.position.set(0, 0.85, -3.6);

    this.heaps = stacks.map(([a, b, e, d]) => {
      const x = (a + e) / 2, y = (b + d) / 2, wide = e - a, long = d - b, s = new THREE.Mesh(stackGeometry(wide, long, TALL, rnd), strawMat()), ash = new THREE.Group(), g = ashGeometry(wide, long, rnd), embers = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true });
      s.castShadow = s.receiveShadow = true; s.raycast = () => {}; s.position.set(x, 0, y); ash.position.set(x, 0.02, y); ash.visible = false;
      const bed = new THREE.Mesh(g.ash, strawMat()), hot = new THREE.Mesh(g.embers, embers); bed.receiveShadow = true; bed.raycast = hot.raycast = () => {}; ash.add(bed, hot); this.group.add(s, ash);
      return { straw: s, ash, embers, x, y, long, fell: -1 };
    });
    for (const s of this.smokes) { s.visible = false; this.group.add(s); }
    for (const l of BARN_LAMPS) { const g = new THREE.Group(); g.position.set(l.x, l.up, l.y); ironLantern(g, 0); this.group.add(g); this.hang(g, l.up); }
  }
  /** A lantern's hook on the wall behind it. */
  private hang(g: THREE.Group, up: number): void { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.9), new THREE.MeshStandardMaterial({ color: '#2d2a30', roughness: 0.7 })); arm.position.set(0, HIGH - up - 0.7, -0.35); arm.raycast = () => {}; g.add(arm); }

  private clear(): void {
    this.group.traverse((o) => { if (o instanceof THREE.Mesh && !this.smokes.includes(o)) { o.geometry.dispose(); for (const m of [o.material].flat() as THREE.Material[]) m.dispose(); } });
    this.group.clear(); this.heaps = [];
  }

  hide(): void { this.group.removeFromParent(); this.burn.mesh.removeFromParent(); this.burn.count = 0; if (this.made) this.clear(); this.made = ''; }

  /** `now`: s of the world. `loadedAt`: of the land it stands on, which its floor lies over. */
  sync(w: World, now: number, ground: (x: number, y: number) => THREE.Vector3, loadedAt: number): void {
    const f = challengeNow(w)?.fight;
    if (!f?.straw || !w.straw) return this.hide();
    const made = `${f.id} ${loadedAt}`, [px, py] = PLACES[f.place];
    if (this.made !== made) { this.clear(); this.build(w); this.made = made; }
    if (!this.group.parent) { this.parent.add(this.group); this.fx.add(this.burn.mesh); }
    const at = ground(px, py), s = w.straw; this.group.position.copy(at);
    let n = 0, smoke = 0; this.gas.uClock.value = now;
    this.heaps.forEach((h, k) => {
      const is = s.is[k], gone = s.burnt[k] / T(STRAW.burns), low = 1 - (1 - SUNK) * gone;
      h.straw.visible = is !== STACK.ash; h.ash.visible = is === STACK.ash;
      h.straw.scale.y = low; h.straw.material.color.setRGB(1, 1, 1).lerp(CHAR, Math.min(1, gone * 1.5)).multiplyScalar(s.wet[k] ? 0.7 : 1);
      if (is === STACK.ash) { if (h.fell < 0) h.fell = now; const t = now - h.fell; h.ash.scale.y = Math.min(1, 0.2 + t / FALLS); h.embers.opacity = Math.max(0, 1 - t / GLOWS) * (0.75 + 0.25 * Math.sin(now * 2.3 + k)); } else h.fell = -1;
      if (is !== STACK.burning) { if (is === STACK.whole && s.heat[k] > 0.15 && smoke < this.smokes.length) this.puff(smoke++, h, TALL * 0.6, 0.35); return; }
      const many = Math.round(h.long * FLAMES), t = s.burnt[k] / T(1), full = Math.min(1, 0.35 + t / 2.5) * (1 - 0.45 * gone);
      for (let e = 0; e < many && n < MAX; e++, n++) {
        const side = ((e * 7 + k) % 3) - 1, z = ((e + 0.5) / many - 0.5) * (h.long - 0.6);
        this.gas.uP.value[n].set(at.x + h.x + side * 0.55, at.y + TALL * low * (side ? 0.3 : 0.62), at.z + h.y + z, FLAME[0] * full * (side ? 0.85 : 1.1)); this.gas.uS.value[n].set(1, 0, 0, 0); this.gas.uS2.value[n].set(0, FLAME[1], (n + k) * 2.7, 0);
      }
      if (smoke < this.smokes.length) this.puff(smoke++, h, TALL * low + 0.8, 0.3);
    });
    for (; smoke < this.smokes.length; smoke++) this.smokes[smoke].visible = false;
    this.burn.count = n;
  }
  private puff(k: number, h: Heap, up: number, alpha: number): void { const s = this.smokes[k]; s.position.set(h.x, up, h.y); tintSmoke(s, new THREE.Color('#9a8f86'), new THREE.Color('#4c4549'), alpha); }
}
