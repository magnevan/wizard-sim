/**
 * The harvest barn (a rated fight with `straw`, sim straw.ts): boarded walls with their posts and braces, what the roof leaves to be seen of itself from
 * inside (the cut ends of its beams and the edge of its thatch), the stacks as they burn down to ash, the cart, and the yard and track outside its two
 * doors. Made once, of the game's own building timber; how far each stack has burnt is read from the world each frame. why: design/2027-01-02-a-barn-whose-straw-burns
 */
import * as THREE from 'three';
import { MAX_SEATS, STACK, STRAW, T, type Challenge, type World } from '@wizard-sim/sim';
import { boulder, colour, dice, type Rnd } from '../../world/building/dress';
import { M, geometry } from '../../world/building/mesh';
import { leafless, lookMats } from '../../world/building/surface';
import { ironLantern } from '../../world/kit-lights';
import { smokeMesh, tintSmoke } from '../../world/kit-smoke';
import { BodyBurn } from '../fx/body-burn';
import { MAX } from '../fx/statuses';
import { Masonry, stuffs } from '../masonry';
import { placeProp, type Place, type PlaceFrame, type PlaceLamp } from '../places';
import { ashGeometry, grassGeometry, litterGeometry, stackGeometry, strawMat } from './straw';

/** Its inside, u from the place's middle: west, north, east, south; half of its doors; how high its walls and its doors are. */
const IN = { w: -15, n: -9, e: 15, s: 9, door: 3.2, back: 3 } as const, HIGH = 4.5, LINTEL = 3.7;
/** The yard up the screen and the track down it: where their hedges stand. */
const YARD = { half: 6.5, n: -21 } as const, TRACK = { half: 28, s: 14.5 } as const;
/** A leaf of its door, thrown open, from its hinge: as the fight's `rocks` have it (the other is its mirror). */
const LEAF = [3.25, -8.9, 3.85, -6.1] as const;
/** u that the roof's edge lies over the walls and out past them, and its bundles' length. */
const EAVE = { in: 0.55, out: 1.15, rise: 0.3 } as const;
const BOARDS = ['#a5805a', '#93704e', '#b08a5e', '#856546', '#9c7850'] as const, FRAME = '#8d6a4a', CUT = '#e2b070', DOOR = '#ab8256';
/** Where the low sun comes in between the boards up the screen: x of each streak, and half of how wide it is. */
const STREAKS = [[-13.4, 0.35], [-10.9, 0.22], [-8.6, 0.4], [-6, 0.2], [5.2, 0.28], [7.9, 0.4], [11.2, 0.25]] as const;
/** How high a stack is, and the share of that it has sunk to just before it falls to ash. */
const TALL = 2.05, SUNK = 0.42, CHAR = new THREE.Color('#4a3a36');
/** The flames on a stack for each u of its length, and their height and radius. */
const FLAMES = 1.25, FLAME = [3.1, 0.8] as const;
/** How much of the wall up the screen shows while a wizard is behind it. */
const THIN = 0.16;
/** s that the ash takes to come up as a stack falls, and that its embers glow. */
const FALLS = 0.6, GLOWS = 40;

/** The lantern by the door, and the light of a burning stack: it grows, and sinks as the stack does, in steps (a change has all the light worked out anew). */
const LANTERN: PlaceLamp = { x: 9.4, y: -7.9, up: 2.5, color: 0xffb45a, strength: 16 }, BLAZE = [10, 20, 15, 8] as const, BLAZES = 0xff8a3a;

/** What stands along its walls (places/art.ts). */
const PROPS = [['barrel', 14.2, -1.2, 0.4, 1], ['stolen-sacks', -14, 8, 0.6, 0.75], ['yoke-buckets', 13.1, 7.7, -0.3, 0.8], ['baskets', -14.2, -0.6, 1.4, 0.8]] as const;

interface Heap { lit: boolean; straw: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; ash: THREE.Group; embers: THREE.MeshBasicMaterial; x: number; y: number; long: number; /** When it was seen to fall to ash (s), and whether it burnt when it was last seen. */ fell: number }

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

/** n places from a to b. */
const run = (a: number, b: number, n: number): number[] => Array.from({ length: n }, (_, k) => a + ((b - a) * k) / (n - 1));

/** The wall up the screen. */
function layFront(q: Masonry, rnd: Rnd): void {
  const d = IN.door;
  boarded(q, 'x', IN.w, -d - 0.25, IN.n, 1, HIGH, rnd, run(IN.w + 0.2, -d - 0.25, 4)); boarded(q, 'x', d + 0.25, IN.e, IN.n, 1, HIGH, rnd, run(d + 0.25, IN.e - 0.2, 4));
  boarded(q, 'x', -d, d, IN.n, 1, HIGH, rnd, [], LINTEL);
  for (const x of [-12, -7.6, -3.3, 3.3, 7.6, 12]) q.timber([x, IN.n - 0.6, HIGH + 0.2], [x, IN.n + 1.35, HIGH + 0.2], 0.46, 0.46, [0, 0, 1], CUT, rnd);
  q.timber([-d - 0.3, IN.n + 0.1, LINTEL], [d + 0.3, IN.n + 0.1, LINTEL], 0.42, 0.44, [0, 1, 0], FRAME, rnd);
}

/** The barn's timber: its side walls, posts, doors and the sill down the screen. */
function layBarn(q: Masonry, rnd: Rnd): void {
  for (const [x, s] of [[IN.w, 1], [IN.e, -1]] as const) boarded(q, 'y', IN.n, IN.s + 0.2, x, s, HIGH, rnd, run(IN.n + 0.3, IN.s, 5));
  // its doors up the screen, thrown open into the barn
  for (const s of [-1, 1]) {
    const out = (u: number): [number, number] => [s * (LEAF[0] + ((LEAF[2] - LEAF[0]) * u) / 3), LEAF[1] + ((LEAF[3] - LEAF[1]) * u) / 3];
    for (let k = 0; k < 6; k++) { const [x, y] = out((k + 0.5) * 0.5); q.timber([x, y, 0.08], [x, y, LINTEL - 0.35 - 0.06 * rnd()], 0.47, 0.12, [-s, 0, 0], k % 2 ? DOOR : BOARDS[2], rnd); }
    for (const z of [0.7, 2.7]) { const [x0, y0] = out(0.05), [x1, y1] = out(2.95); q.timber([x0 - s * 0.1, y0, z], [x1 - s * 0.1, y1, z], 0.3, 0.1, [-s, 0, 0], FRAME, rnd); }
    const [x0, y0] = out(0.1), [x1, y1] = out(2.9); q.timber([x0 - s * 0.1, y0, 0.8], [x1 - s * 0.1, y1, 2.6], 0.24, 0.09, [-s, 0, 0], FRAME, rnd);
  }
  // the sill down the screen, cut off low so that it hides nobody
  for (const s of [-1, 1]) {
    q.timber([s * IN.back, IN.s + 0.05, 0.36], [s * (IN.e + 0.3), IN.s + 0.05, 0.36], 0.5, 0.46, [0, 0, 1], FRAME, rnd);
    q.timber([s * (IN.back + 0.1), IN.s + 0.05, 0], [s * (IN.back + 0.1), IN.s + 0.05, 1.05], 0.5, 0.5, [0, 1, 0], FRAME, rnd);
    q.timber([s * (IN.e + 1.1), IN.s + 0.1, HIGH + 0.3], [s * (IN.e - 0.7), IN.s + 0.1, HIGH + 0.75], 0.5, 0.24, [0, 1, 0], FRAME, rnd); // (closes the thatch's end)
    q.timber([s * (IN.e + 0.1), IN.s + 0.05, 0], [s * (IN.e + 0.1), IN.s + 0.05, HIGH], 0.6, 0.6, [0, 1, 0], FRAME, rnd);
  }
  // the roof's beams, sawn off over the walls
  for (const y of [-6.4, -2, 2.4, 6.8]) for (const s of [-1, 1]) q.timber([s * (IN.e + 0.6), y, HIGH + 0.2], [s * (IN.e - 1.2), y, HIGH + 0.2], 0.46, 0.46, [0, 0, 1], CUT, rnd);
  // what the roof stands on
  for (const x of [-3.9, 3.9]) for (const y of [-5.6, 4.4]) { q.trunk([x, y, 0.3], [x, y, 2.9], 0.32, '#b08c62', rnd); }
}

/** The thatch's edge, all round but down the screen: bundles of straw laid from the walls outward and down, as the roof goes. */
function thatch(rnd: Rnd, part: 'front' | 'sides'): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], c = new THREE.Color(), lo = new THREE.Color('#7a4f1c'), hi = new THREE.Color('#f0bf57');
  const lock = (p: THREE.Vector3, dir: THREE.Vector3, side: THREE.Vector3, l: number, w: number, tone: number): void => {
    const up = new THREE.Vector3().crossVectors(side, dir).normalize(); if (up.y < 0) up.negate();
    const tip = p.clone().addScaledVector(dir, l), a = p.clone().addScaledVector(side, -w / 2), b = p.clone().addScaledVector(side, w / 2), m = p.clone().addScaledVector(dir, l * 0.5).addScaledVector(up, w * 0.55), e = tip.clone().addScaledVector(side, -w * 0.22), f = tip.clone().addScaledVector(side, w * 0.22);
    const put = (x: THREE.Vector3, n: THREE.Vector3, k: number): void => { pos.push(x.x, x.y, x.z); nor.push(n.x, n.y, n.z); c.copy(lo).lerp(hi, Math.max(0, Math.min(1, k))); col.push(c.r, c.g, c.b); }, na = up.clone().addScaledVector(side, -0.7).normalize(), nb = up.clone().addScaledVector(side, 0.7).normalize();
    for (const [x, y, z, n] of [[a, m, e, na], [m, b, f, nb], [m, f, e, up]] as const) { put(x, n, tone); put(y, up, tone + 0.25); put(z, n, tone + 0.05); }
  };
  const band = (from: [number, number], to: [number, number], out: [number, number], ends: number): void => {
    const L = Math.hypot(to[0] - from[0], to[1] - from[1]), t = new THREE.Vector3((to[0] - from[0]) / L, 0, (to[1] - from[1]) / L), o = new THREE.Vector3(out[0], 0, out[1]), deep = EAVE.in + EAVE.out;
    // (rows from the far edge in, each lying over the one before; the last hangs over the wall into the barn)
    for (let row = 0; row * 0.42 < deep; row++) for (let u = -EAVE.out; u < L + EAVE.out; u += 0.16) {
      const g = EAVE.out - row * 0.42, along = u + 0.14 * rnd(); if (along < -Math.max(0, g) || along > L + Math.max(0, g) * ends) continue; // (mitred at the corners)
      const p = new THREE.Vector3(from[0], HIGH + 0.42 + EAVE.rise * (1 - Math.max(0, g) / EAVE.out) + 0.05 * rnd(), from[1]).addScaledVector(t, along).addScaledVector(o, g - 0.3);
      lock(p, o.clone().multiplyScalar(1).setY(-0.25 - 0.1 * rnd()).addScaledVector(t, (rnd() - 0.5) * 0.3).normalize(), t, 0.85 + 0.2 * rnd(), 0.2 + 0.08 * rnd(), 0.25 + 0.6 * rnd());
    }
    for (let u = 0; u < L; u += 0.075) { // its cut edge, looking in
      const p = new THREE.Vector3(from[0], HIGH + 1.12 + 0.08 * rnd(), from[1]).addScaledVector(t, u + 0.05 * rnd()).addScaledVector(o, -EAVE.in + 0.12 * rnd());
      lock(p, o.clone().multiplyScalar(-0.3 - 0.15 * rnd()).setY(-1).addScaledVector(t, (rnd() - 0.5) * 0.35).normalize(), t, 0.5 + 0.28 * rnd(), 0.13, 0.1 + 0.55 * rnd());
    }
  };
  if (part === 'front') band([IN.w, IN.n], [IN.e, IN.n], [0, -1], 1);
  else { band([IN.w, IN.n], [IN.w, IN.s], [-1, 0], 0); band([IN.e, IN.n], [IN.e, IN.s], [1, 0], 0); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
}

/** The cart in the middle, piled with straw that nobody can light. */
function layCart(q: Masonry, rnd: Rnd): void {
  const [x0, x1, y0, y1] = [-1.25, 1.25, -5, -2.2], z = 0.75;
  for (let k = 0; k < 6; k++) { const x = x0 + ((k + 0.5) * (x1 - x0)) / 6; q.timber([x, y0, z], [x, y1, z], 0.4, 0.1, [0, 0, 1], pick(BOARDS, rnd), rnd); }
  for (const h of [0.98, 1.36]) { for (const x of [x0, x1]) q.timber([x, y0, h], [x, y1, h], 0.34, 0.1, [1, 0, 0], pick(BOARDS, rnd), rnd); for (const y of [y0, y1]) q.timber([x0, y, h], [x1, y, h], 0.34, 0.1, [0, 1, 0], pick(BOARDS, rnd), rnd); }
  for (const x of [x0, x1]) for (const y of [y0, y1]) q.timber([x, y, z - 0.15], [x, y, 1.68], 0.16, 0.16, [0, 1, 0], FRAME, rnd);
  for (const s of [-1, 1]) { // (wheels: a rim of short pieces, and spokes)
    const x = s * 1.46, cy = -3.1, r = 0.92, N = 14;
    for (let k = 0; k < N; k++) { const a = (k / N) * 2 * Math.PI, b = ((k + 1.06) / N) * 2 * Math.PI; q.timber([x, cy + Math.cos(a) * r, r + 0.03 + Math.sin(a) * r], [x, cy + Math.cos(b) * r, r + 0.03 + Math.sin(b) * r], 0.15, 0.14, [1, 0, 0], FRAME, rnd); if (k % 2) q.timber([x, cy, r + 0.03], [x, cy + Math.cos(a) * r, r + 0.03 + Math.sin(a) * r], 0.1, 0.08, [1, 0, 0], BOARDS[2], rnd); }
    q.trunk([x - 0.14, cy, r + 0.03], [x + 0.14, cy, r + 0.03], 0.16, FRAME, rnd);
  }
  for (const x of [-0.75, 0.75]) q.timber([x, y1 - 0.3, z - 0.05], [x * 0.8, y1 + 1.35, 0.1], 0.14, 0.14, [0, 0, 1], FRAME, rnd);
  q.timber([-0.85, y1 + 1.1, 0.26], [0.85, y1 + 1.1, 0.26], 0.13, 0.13, [0, 0, 1], FRAME, rnd);
}

/** The ground as one sheet of squares, each corner with a colour: `tone` gives it. (Squares: the headless renderer gets the depth of very large triangles wrong.) */
function sheet(x0: number, y0: number, x1: number, y1: number, each: number, up: number, tone: (x: number, y: number) => THREE.Color): THREE.BufferGeometry {
  const nx = Math.ceil((x1 - x0) / each), ny = Math.ceil((y1 - y0) / each), pos: number[] = [], col: number[] = [], nor: number[] = [], index: number[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = x0 + ((x1 - x0) * i) / nx, y = y0 + ((y1 - y0) * j) / ny, c = tone(x, y); pos.push(x, up, y); nor.push(0, 1, 0); col.push(c.r, c.g, c.b); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3)).setIndex(index);
}

/** Where grass stands: along the yard's path and its fences, the barn's foot down the screen, and both sides of the track. */
function tufts(rnd: Rnd): [number, number][] {
  const at: [number, number][] = [];
  for (let k = 0; k < 900; k++) { const s = rnd() < 0.5 ? -1 : 1, x = s * (3.4 + (YARD.half - 2.6) * Math.sqrt(rnd())); at.push([x, IN.n - 1 - rnd() * (IN.n - YARD.n - 0.5)]); }
  for (let k = 0; k < 1500; k++) { const x = (rnd() * 2 - 1) * (TRACK.half - 1); if (rnd() < 0.55) { if (Math.abs(x) > IN.back + 0.4) at.push([x, IN.s + 0.6 + 1.1 * rnd() ** 1.5]); } else at.push([x, TRACK.s - 0.6 + 1.2 * rnd()]); }
  return at;
}

/** Fences of two rails, round the yard and along the track. */
function layFences(q: Masonry, rnd: Rnd): void {
  const rails = (x0: number, y0: number, x1: number, y1: number): void => {
    const L = Math.hypot(x1 - x0, y1 - y0), n = Math.round(L / 2.4), at = (k: number): [number, number] => [x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n];
    for (let k = 0; k <= n; k++) { const [x, y] = at(k); q.trunk([x, y, 0], [x, y, 1.05 + 0.15 * rnd()], 0.13, '#9a7048', rnd); if (k < n) for (const z of [0.45, 0.88]) { const [u, v] = at(k + 1); q.timber([x, y, z + 0.06 * rnd()], [u, v, z + 0.06 * rnd()], 0.16, 0.1, x0 === x1 ? [1, 0, 0] : [0, 1, 0], pick(BOARDS, rnd), rnd); } }
  };
  for (const s of [-1, 1]) { rails(s * YARD.half, IN.n - 1.4, s * YARD.half, YARD.n); rails(s * IN.e + s * 0.9, IN.s + 0.1, s * TRACK.half, IN.s + 0.1); rails(s * TRACK.half, IN.s + 0.1, s * TRACK.half, TRACK.s); }
  rails(-YARD.half, YARD.n, YARD.half, YARD.n); rails(-TRACK.half, TRACK.s, TRACK.half, TRACK.s);
}

/** What hangs on the walls: forks, a winnowing basket. */
function hangTools(q: Masonry, rnd: Rnd): void {
  for (const x of [-13.6, 13.4]) { const y = IN.n + 0.22; q.timber([x, y, 1.3], [x, y, 3], 0.09, 0.09, [0, 1, 0], '#c89858', rnd); q.timber([x - 0.22, y, 3], [x + 0.22, y, 3], 0.08, 0.08, [0, 1, 0], '#6b6a78', rnd); for (const d of [-0.2, 0, 0.2]) q.timber([x + d, y, 3], [x + d, y, 3.6], 0.06, 0.06, [0, 1, 0], '#8a8a98', rnd); }
  const c = [11.6, 2.6] as const, y = IN.n + 0.2; for (const r of [0.62, 0.44, 0.26, 0.1]) for (let k = 0; k < 14; k++) { const a = (k / 14) * 2 * Math.PI, b = ((k + 1.05) / 14) * 2 * Math.PI; q.timber([c[0] + r * Math.cos(a), y, c[1] + r * Math.sin(a)], [c[0] + r * Math.cos(b), y, c[1] + r * Math.sin(b)], 0.2, 0.08, [0, 1, 0], r > 0.6 ? '#a06c38' : '#dcae66', rnd); }
}

const vec4s = (): THREE.Vector4[] => Array.from({ length: MAX }, () => new THREE.Vector4());

class Barn implements Place {
  readonly group = new THREE.Group();
  private readonly gas = { uP: { value: vec4s() }, uS: { value: vec4s() }, uS2: { value: vec4s() }, uClock: { value: 0 } };
  private readonly burn = new BodyBurn(MAX, this.gas);
  private readonly smokes = [7, 19, 43].map((seed) => smokeMesh({ z: 0, r: 0.6, puffs: 10, life: 4.5, rise: 4.5, drift: 1.1, grow: 2.6 }, 1, seed));
  private heaps: Heap[] = [];
  /** The wall up the screen with its thatch, which fades while a wizard is in the yard behind it; the day in its gaps; and how much of it shows. */
  private readonly front = new THREE.Group(); private readonly fades: THREE.Material[] = []; private readonly days: THREE.Object3D[] = []; private shows = -1;

  constructor(f: Challenge, private readonly effects: THREE.Object3D) { this.build(f); effects.add(this.burn.mesh); }

  private mesh(g: THREE.BufferGeometry, m: THREE.Material, casts = true): THREE.Mesh { const o = new THREE.Mesh(g, m); o.castShadow = casts; o.receiveShadow = true; o.raycast = () => {}; this.group.add(o); return o; }

  private build(f: Challenge): void {
    const rnd = dice('harvest barn'), q = new Masonry(), mats = stuffs(), straw = strawMat();
    layBarn(q, rnd); layCart(q, rnd); layFences(q, rnd); hangTools(q, rnd);
    // the threshing floor between the doors: boards, worn pale down their middle
    for (let y = IN.n - 0.3; y < IN.s + 0.3; y += 0.5) { let x = -3.9; while (x < 3.9 - 0.01) { const l = Math.min(3.9 - x, 1.7 + 1.6 * rnd()); q.timber([x + 0.02, y + 0.25, -0.02], [x + l - 0.02, y + 0.25, -0.02], 0.47, 0.1, [0, 0, 1], pick(['#a8947c', '#99866e', '#b3a088', '#a08c74'], rnd), rnd); x += l; } }
    for (const x of [-3.98, 3.98]) q.timber([x, IN.n - 0.2, 0], [x, IN.s + 0.2, 0], 0.24, 0.16, [0, 0, 1], FRAME, rnd);
    q.timber([-IN.door, IN.n - 0.35, 0], [IN.door, IN.n - 0.35, 0], 0.3, 0.16, [0, 0, 1], FRAME, rnd);
    for (const m of q.meshes(mats)) this.group.add(m);
    // (the wall up the screen lets the sun in by its streaks alone, the same on every machine, so its own boards cast none)
    const wall = new Masonry(); layFront(wall, rnd);
    for (const m of wall.meshes(stuffs())) { m.castShadow = false; this.front.add(m); }
    this.front.add(new THREE.Mesh(thatch(rnd, 'front'), strawMat()));
    const rough = leafless(lookMats().rough), stones = [];
    for (const x of [-3.9, 3.9]) for (const y of [-5.6, 4.4]) for (let k = 0; k < 7; k++) { const a = (k / 7) * 2 * Math.PI; stones.push(...boulder([(x + 0.36 * Math.cos(a)) / M, (y + 0.36 * Math.sin(a)) / M, 0.12 / M], (0.2 + 0.05 * rnd()) / M, colour('#8d8478', 'rough'), rnd).rough); }
    for (const s of [-1, 1]) for (const x of [3.9, 7.4, 11, 14.4]) for (const o of [-0.34, 0.3]) stones.push(...boulder([(s * x + o) / M, (IN.s + 0.2) / M, 0.06 / M], (0.34 + 0.08 * rnd()) / M, colour('#8d8478', 'rough'), rnd).rough);
    this.mesh(geometry(stones, false, true), rough);
    // the day outside, through the gaps between the boards
    const day = new THREE.MeshBasicMaterial({ color: '#ffcf7a' });
    for (const [x0, x1] of [[IN.w, -IN.door - 0.3], [IN.door + 0.3, IN.e]]) { const o = this.mesh(new THREE.PlaneGeometry(x1 - x0, HIGH - 0.5), day, false); o.position.set((x0 + x1) / 2, HIGH / 2, IN.n - 0.34); this.days.push(o); }
    for (const s of [-1, 1]) { const o = this.mesh(new THREE.PlaneGeometry(IN.s - IN.n, HIGH - 0.5), day, false); o.position.set(s * (IN.e + 0.34), HIGH / 2, 0); o.rotation.y = -s * Math.PI / 2; }
    this.mesh(thatch(rnd, 'sides'), straw);
    this.group.add(this.front); this.front.traverse((o) => { if (o instanceof THREE.Mesh) { o.receiveShadow = true; o.raycast = () => {}; o.material.transparent = true; this.fades.push(o.material); } });

    // the floors: trodden earth inside, a yard of grass with a path up the screen, and a track down it
    const earth = new THREE.Color('#7c6a5c'), dark = new THREE.Color('#403640'), grass = new THREE.Color('#5d7d2c'), pale = new THREE.Color('#a98a5c'), c = new THREE.Color(), grain = (x: number, y: number): number => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
    const fade = (d: number): number => Math.max(0, Math.min(1, d)) ** 2, wave = (x: number, y: number): number => 0.5 + 0.25 * Math.sin(x * 0.9 + 1.3 * Math.sin(y * 0.6)) + 0.25 * Math.sin(y * 1.1 + 1.7 * Math.sin(x * 0.5)), soil = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), outside = new THREE.MeshLambertMaterial({ vertexColors: true }); // (one that shines not at all goes quite dark at its edges)
    this.mesh(sheet(IN.w - 0.3, IN.n - 0.3, IN.e + 0.3, IN.s + 0.2, 0.25, 0.01, (x, y) => c.copy(earth).lerp(dark, 0.55 * Math.max(0, 1 - Math.min(x - IN.w, IN.e - x, y - IN.n) / 1.4)).multiplyScalar(0.8 + 0.22 * wave(x, y) + 0.16 * grain(x, y))), soil, false);
    this.mesh(sheet(-YARD.half - 3, YARD.n - 3, YARD.half + 3, IN.n - 0.3, 0.25, 0.005, (x, y) => c.copy(grass).lerp(pale, Math.max(0, Math.min(1, (2.9 + 0.6 * wave(x, y * 2) - Math.abs(x)) / 0.9))).multiplyScalar((0.85 + 0.2 * wave(x * 2, y) + 0.2 * grain(x, y)) * fade((YARD.half + 2.4 - Math.abs(x)) / 2.6) * fade((y - YARD.n + 2.4) / 2.6))), outside, false);
    this.mesh(sheet(-TRACK.half - 1, IN.s + 0.2, TRACK.half + 1, TRACK.s + 1.6, 0.25, 0.005, (x, y) => c.copy(grass).multiplyScalar(0.72).lerp(pale, Math.max(0, Math.min(1, (1.5 + 0.4 * wave(x, y * 2) - Math.min(Math.abs(y - 12), Math.abs(x) < 3 && y < 12 ? 0 : 9)) / 0.6))).multiplyScalar((0.72 + 0.2 * wave(x * 2, y) + 0.2 * grain(x, y)) * fade((TRACK.half + 1 - Math.abs(x)) / 3) * fade((TRACK.s + 1.6 - y) / 1.8))), outside, false);
    this.mesh(grassGeometry(tufts(rnd), rnd), strawMat(), false);

    const stacks = f.straw!.stacks, inStack = (x: number, y: number): boolean => stacks.some(([a, b, e, d]) => x > a && x < e && y > b && y < d);
    const spots: [number, number][] = []; while (spots.length < 1900) { const x = IN.w + 0.3 + rnd() * 29.4, y = IN.n + 0.3 + rnd() * 17.4, lane = Math.abs(x) > 6.5 && Math.abs(x) < 10.1; if (!inStack(x, y) && rnd() < (lane ? 1 : Math.abs(x) < 3.9 ? 0.1 : 0.45)) spots.push([x, y]); }
    let n = 0; this.mesh(litterGeometry(spots.length, () => spots[n++], rnd), straw, false);
    const pile = this.mesh(stackGeometry(1.9, 2.1, 1.15, rnd), straw); pile.position.set(0, 0.8, -3.45);

    this.heaps = stacks.map(([a, b, e, d]) => {
      const x = (a + e) / 2, y = (b + d) / 2, wide = e - a, long = d - b, s = new THREE.Mesh(stackGeometry(wide, long, TALL, rnd), strawMat()), ash = new THREE.Group(), g = ashGeometry(wide, long, rnd), embers = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true });
      s.castShadow = s.receiveShadow = true; s.raycast = () => {}; s.position.set(x, 0, y); ash.position.set(x, 0.02, y); ash.visible = false;
      const bed = new THREE.Mesh(g.ash, strawMat()), hot = new THREE.Mesh(g.embers, embers); bed.receiveShadow = true; bed.raycast = hot.raycast = () => {}; ash.add(bed, hot); this.group.add(s, ash);
      return { straw: s, ash, embers, x, y, long, fell: -1, lit: false };
    });
    for (const [name, x, y, turn, size] of PROPS) { const o = placeProp(name, x, y, turn, size); if (o) this.group.add(o); }
    for (const s of this.smokes) { s.visible = false; this.group.add(s); }
    const g = new THREE.Group(); g.position.set(LANTERN.x, LANTERN.up, LANTERN.y); ironLantern(g, 0); this.group.add(g); this.hang(g, LANTERN.up);
    // the roof, never drawn: it keeps the sun out but for what comes in by the door and between the boards
    const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), shade = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => { const o = this.mesh(new THREE.BoxGeometry(x1 - x0, z1 - z0, y1 - y0), unseen); o.position.set((x0 + x1) / 2, (z0 + z1) / 2, (y0 + y1) / 2); o.receiveShadow = false; };
    shade(-TRACK.half - 2, TRACK.half + 2, IN.n - 0.3, TRACK.s + 2, HIGH + 0.5, HIGH + 0.9);
    let from = -TRACK.half - 2;
    for (const [x, half] of [...STREAKS.filter((t) => t[0] < 0), [0, IN.door], ...STREAKS.filter((t) => t[0] > 0)]) { shade(from, x - half, IN.n - 0.3, IN.n - 0.1, 0, HIGH + 0.5); from = x + half; }
    shade(from, TRACK.half + 2, IN.n - 0.3, IN.n - 0.1, 0, HIGH + 0.5); shade(-IN.door, IN.door, IN.n - 0.3, IN.n - 0.1, LINTEL, HIGH + 0.5);
  }
  /** A lantern's hook on the wall behind it. */
  private hang(g: THREE.Group, up: number): void { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.9), new THREE.MeshStandardMaterial({ color: '#2d2a30', roughness: 0.7 })); arm.position.set(0, HIGH - up - 0.7, -0.35); arm.raycast = () => {}; g.add(arm); }

  lamps(w: World): readonly PlaceLamp[] {
    const s = w.straw;
    return s ? [LANTERN, ...this.heaps.flatMap((h, k): PlaceLamp[] => (s.is[k] === STACK.burning ? [{ x: h.x, y: h.y, up: 1.6, color: BLAZES, strength: BLAZE[Math.min(3, Math.floor((4 * s.burnt[k]) / T(STRAW.burns)))], r: 0.8 }] : []))] : [LANTERN];
  }

  dispose(): void { this.burn.count = 0; this.effects.remove(this.burn.mesh); this.burn.dispose(); }

  frame({ w, now, dt, at, from: [px, py, base] }: PlaceFrame): void {
    let out = false; for (let q = 0; q < MAX_SEATS; q++) if (w.seats.active[q] && at(q)[1] < py + IN.n + 0.2 && Math.abs(at(q)[0] - px) < IN.e) out = true;
    const want = out ? THIN : 1;
    if (this.shows !== want) {
      const step = dt * 3.5; this.shows = this.shows < 0 || !dt ? want : want < this.shows ? Math.max(want, this.shows - step) : Math.min(want, this.shows + step);
      for (const m of this.fades) m.opacity = this.shows; for (const o of this.days) o.visible = this.shows === 1;
    }
    const s = w.straw; if (!s) return;
    let n = 0, smoke = 0, lit = 0; for (const q of s.is) if (q === STACK.burning) lit++;
    const share = Math.floor(MAX / Math.max(1, lit)); this.gas.uClock.value = now;
    this.heaps.forEach((h, k) => {
      const is = s.is[k], gone = s.burnt[k] / T(STRAW.burns), low = 1 - (1 - SUNK) * gone;
      h.straw.visible = is !== STACK.ash; h.ash.visible = is === STACK.ash;
      h.straw.scale.y = low; h.straw.material.color.setRGB(1, 1, 1).lerp(CHAR, Math.min(1, gone * 1.5)).multiplyScalar(s.wet[k] ? 0.7 : 1);
      if (is === STACK.ash) { if (h.fell < 0) h.fell = h.lit ? now : now - 6; const t = now - h.fell; h.ash.scale.y = Math.min(1, 0.2 + t / FALLS); h.embers.opacity = Math.max(0, 1 - t / GLOWS) * (0.75 + 0.25 * Math.sin(now * 2.3 + k)); } else h.fell = -1;
      h.lit = is === STACK.burning;
      if (is !== STACK.burning) { if (is === STACK.whole && s.heat[k] > 0.15 && smoke < this.smokes.length) this.puff(smoke++, h, TALL * 0.6, 0.35); return; }
      const many = Math.min(share, Math.round(h.long * FLAMES)), t = s.burnt[k] / T(1), full = Math.min(1, 0.35 + t / 2.5) * (1 - 0.45 * gone);
      for (let e = 0; e < many && n < MAX; e++, n++) {
        const side = ((e * 7 + k) % 3) - 1, z = ((e + 0.5) / many - 0.5) * (h.long - 0.6);
        this.gas.uP.value[n].set(px + h.x + side * 0.55, base + TALL * low * (side ? 0.45 : 0.8), py + h.y + z, FLAME[0] * full * (side ? 0.85 : 1.1)); this.gas.uS.value[n].set(1, 0, 0, 0); this.gas.uS2.value[n].set(0, FLAME[1], (n + k) * 2.7, 0);
      }
      if (smoke < this.smokes.length) this.puff(smoke++, h, TALL * low + 0.8, 0.3);
    });
    for (; smoke < this.smokes.length; smoke++) this.smokes[smoke].visible = false;
    this.burn.count = n;
  }
  private puff(k: number, h: Heap, up: number, alpha: number): void { const s = this.smokes[k]; s.position.set(h.x, up, h.y); tintSmoke(s, new THREE.Color('#9a8f86'), new THREE.Color('#4c4549'), alpha); }
}

export const make = (fight: Challenge, effects: THREE.Object3D): Place => new Barn(fight, effects);
