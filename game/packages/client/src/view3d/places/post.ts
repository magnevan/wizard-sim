/**
 * The guard post as it is drawn (sim post.ts has its rules, view3d/post.ts what is shown of them): a stone house in the snow of a pass, without its
 * roof so that it can be seen into. Gate hall, guardroom and bell room, with the doors, the cellar hatch and the bell, and the pass outside the gate.
 * Laid once from the fight's own lines; doors, lid, bell and fires are read from the world each frame.
 * why: design/2027-01-02-the-guard-post-in-the-snow
 */
import * as THREE from 'three';
import { DOOR, GUARD_POST, SIM_HZ, challengeNow, doorHp, postNow, type Challenge } from '@wizard-sim/sim';
import { dice } from '../../world/building/dress';
import { leafless, lookMats, trimStone, wallStone } from '../../world/building/surface';
import { ironLantern } from '../../world/kit-lights';
import { clothPicture } from '../lobby-hall';
import { Masonry, joined, stuffs, type Stuff } from '../masonry';
import rocks from '../../../../../content/generated/rocks.json';
import { PlaceFires, placeProp, placeSheet, type Place, type PlaceFrame, type PlaceLamp } from '../places';
import { opened } from './post-door';
import { FALLEN, Lumps, blanket, blown, crags, drift, noise, snowOn } from './snow';

/** u: how high the far walls stand, and the near ones, which would hide the floor; how thick they are; how far their faces stand in from the sim's line. */
const TALL = 3.3, LOW = 0.95, THICK = 1.15, IN = 0.3;
/** A door's planks, its height and thickness, u (thick, as from the camera a shut one shows little more than its upper edge); s it swings. */
const PLANKS = 6, HIGH = 2.1, LEAF = 0.34, SWINGS = 0.14;
/** u that the gate hall's painted cobbles repeat after. */
const COBBLES = 5.5;
/** u a door hangs in from the middle of its frame, away from whoever beats on it. */
const INSET = 0.13;
/** The timber's colours. */
const OAK = '#8a5a38', PALE = '#a87446', DARK = '#5d3d2a';
/** What fire and lanterns give. */
const FIRE = 0xffa04c, LANTERN = 0xffb35c;
const clamp = (v: number): number => Math.max(0, Math.min(1, v));

interface Leaf { hinge: THREE.Group; planks: THREE.Object3D[]; straps: THREE.Object3D; k: number }

export function make(f: Challenge, effects: THREE.Object3D): Place {
  const group = new THREE.Group(), post = f.post!, rnd = dice('post'), q = new Masonry(), snow = new Lumps(), caps = new Lumps();
  const violet = { moss: 0, foot: 0.35 };
  const mats: Record<Stuff, THREE.Material> = {
    ...stuffs(),
    wall: wallStone({ ...violet, color: 0x8d8aa8, blocks: { l: 0.82, h: 0.44, joint: 0.016, shoulder: 0.05, tone: 0.5 } }), trim: trimStone({ ...violet, color: 0x9e9cba, alt: undefined }),
    shade: wallStone({ ...violet, color: 0x5a5068, blocks: { l: 0.9, h: 0.45, joint: 0.012, shoulder: 0.04, tone: 0.35 } }),
    wood: leafless(lookMats().wood), iron: new THREE.MeshStandardMaterial({ color: 0x565464, roughness: 0.55, metalness: 0.2 }),
  };
  for (const m of Object.values(mats)) { const t = (m as THREE.MeshStandardMaterial).map; if (t) t.userData.kit = true; } // (the buildings' own sheets, which other things use too)
  const white = new THREE.MeshStandardMaterial({ color: FALLEN, vertexColors: true, roughness: 0.92 });
  // ---- the walls: [west, north, east, south] of the floor, and the two across it
  const W = -6.5, E = 28.5, N = -7, S = 7, gate = [-2.5, 2.5] as const;
  /** A wall with a course of rough blocks on it and snow on those. `z`: how high at each end. */
  const wall = (x0: number, x1: number, y0: number, y1: number, high: number, cover = 1): void => {
    const along = x1 - x0 > y1 - y0, from = along ? x0 : y0, to = along ? x1 : y1;
    q.box('wall', x0, x1, y0, y1, -0.1, high - 0.34);
    for (let a = from; a < to - 0.05;) {
      let b = a + 1.1 + 0.9 * rnd(); if (to - b < 0.7) b = to;
      const up = high - 0.1 + 0.2 * rnd(), out = 0.05 + 0.06 * rnd();
      if (along) q.box('trim', a + 0.02, b - 0.02, y0 - out, y1 + out, high - 0.36, up); else q.box('trim', x0 - out, x1 + out, a + 0.02, b - 0.02, high - 0.36, up);
      a = b;
    }
    // (the snow lies in stretches, here and there blown off the stone, and to one side or the other)
    if (cover) for (let a = from - 0.06; a < to;) {
      const b = Math.min(to + 0.06, a + 1.4 + 3.4 * rnd()), side = 0.25 * rnd() * (rnd() < 0.4 ? 1 : 0), one = along ? y0 + 0.02 : x0 + 0.02, two = along ? y1 - 0.02 - side : x1 - 0.02 - side, deep = (0.13 + 0.24 * rnd()) * cover;
      if (along) snowOn(caps, a, b, one, two, high + 0.02, deep, rnd() * 50); else snowOn(caps, one, two, a, b, high + 0.02, deep, rnd() * 50);
      a = b - 0.12 + (rnd() < 0.82 ? 0 : 0.6 * rnd());
    }
  };
  const pier = (x: number, y: number, r: number, high: number): void => { q.box('wall', x - r, x + r, y - r, y + r, -0.1, high - 0.3); q.box('trim', x - r - 0.08, x + r + 0.08, y - r - 0.08, y + r + 0.08, high - 0.3, high); snowOn(caps, x - r, x + r, y - r, y + r, high, 0.36, x + y); };
  wall(W - THICK, E + THICK, N - THICK + IN, N + IN, TALL);
  wall(W - THICK, E + THICK, S - IN, S - IN + THICK, LOW);
  // (a wall up the screen hides nothing but what is beside it, so it may stand; it steps down to the near one)
  const down = (x0: number, x1: number, y0: number, y1: number, high: number, low: number): void => { const n = Math.max(1, Math.round((y1 - y0) / 2.2)); for (let k = 0; k < n; k++) wall(x0, x1, y0 + ((y1 - y0) * k) / n, y0 + ((y1 - y0) * (k + 1)) / n, high + ((low - high) * (k + 0.5)) / n); };
  down(W - THICK + IN, W + IN, N + IN, gate[0], TALL, 2.3); down(W - THICK + IN, W + IN, gate[1], S - IN, 1.7, LOW + 0.1);
  down(E - IN, E - IN + THICK, N + IN, S - IN, TALL, LOW + 0.1);
  for (const [x, y1, , y2] of post.doors) { down(x - 0.42, x + 0.42, N + IN, y1 - 0.3, TALL, 2.5); down(x - 0.42, x + 0.42, y2 + 0.3, S - IN, 1.5, LOW + 0.1); }
  for (const y of gate) pier(W - 0.15, y + (y < 0 ? -0.45 : 0.45), 0.62, y < 0 ? 2.9 : 2);
  pier(W - 0.3, S + 0.25, 0.7, LOW + 0.35); pier(E + 0.3, S + 0.25, 0.7, LOW + 0.35); pier(E + 0.3, N - 0.3, 0.7, TALL + 0.3); pier(W - 0.3, N - 0.3, 0.7, TALL + 0.3);
  for (const [x] of post.doors) pier(x, S + 0.1, 0.55, LOW + 0.3);
  // stones that stand a little out of the far walls, and the stumps of the roof's beams on them
  for (let k = 0; k < 26; k++) { const x = W + 0.8 + rnd() * (E - W - 2), z = 0.5 + rnd() * 2, l = 0.35 + 0.35 * rnd(); q.box('trim', x, x + l, N + IN - 0.1, N + IN + 0.07, z, z + 0.3); }
  for (const x of [-3.9, 2.2, 5.6, 9.1, 14.4, 20.4, 25.6]) { q.timber([x, N + IN + 0.14, 0], [x, N + IN + 0.14, TALL - 0.5], 0.3, 0.28, [0, 1, 0], DARK, rnd); q.timber([x, N + IN + 0.2, TALL - 0.75], [x, N + IN + 1.05, TALL - 0.35], 0.3, 0.3, [0, 0, 1], OAK, rnd); }

  // ---- the floors: cobbles in the gate hall, boards in the other two
  const [d1, d2] = post.doors.map((d) => d[0]);
  const cobbles = new THREE.Mesh(new THREE.PlaneGeometry(d1 - W + 1.2, S - N, 12, 12).rotateX(-Math.PI / 2).translate((d1 + W - 1.2) / 2, 0, 0), new THREE.MeshStandardMaterial({ color: 0xb8bce2, map: placeSheet('country-paving'), roughness: 0.9, emissive: 0x14162a }));
  { const at = cobbles.geometry.attributes.position, uv = cobbles.geometry.attributes.uv; for (let i = 0; i < at.count; i++) { uv.setXY(i, at.getX(i) / COBBLES, -at.getZ(i) / COBBLES); if (at.getX(i) < W - 1 && Math.abs(at.getZ(i)) > 2.6) at.setY(i, -0.5); } }
  cobbles.receiveShadow = true; group.add(cobbles);
  q.box('shade', d1, E, N, S, -0.3, -0.12);
  const boards = (x0: number, x1: number, tint: readonly string[]): void => {
    for (let y = N, r = 0; y < S - 0.1; y += 0.7, r++) for (let a = x0 - (r % 3) * 1.3; a < x1;) { const b = a + 3.4 + 1.2 * rnd(), from = Math.max(x0, a), to = Math.min(x1, b); if (to - from > 0.2) q.timber([from + 0.02, y + 0.35, -0.06 - 0.02 * rnd()], [to - 0.02, y + 0.35, -0.06 - 0.02 * rnd()], 0.67, 0.12, [0, 0, 1], tint[Math.floor(rnd() * tint.length)], rnd); a = b; }
  };
  boards(d1, d2, ['#7a5c3e', '#886746', '#6f5237', '#7e6042']); boards(d2, E, ['#846745', '#92734d', '#795d3e']);

  // ---- the hearth in the guardroom's far wall
  const hx = 11.5, hy = N + IN;
  q.box('wall', hx - 1.75, hx - 0.95, hy - 0.2, hy + 0.75, 0, 1.55); q.box('wall', hx + 0.95, hx + 1.75, hy - 0.2, hy + 0.75, 0, 1.55);
  q.box('shade', hx - 0.95, hx + 0.95, hy - 0.05, hy + 0.06, 0, 1.6); q.box('trim', hx - 1.1, hx + 1.1, hy, hy + 1.05, 0, 0.14);
  q.timber([hx - 1.95, hy + 0.42, 1.72], [hx + 1.95, hy + 0.42, 1.72], 0.95, 0.36, [0, 0, 1], PALE, rnd);
  q.box('wall', hx - 1.45, hx + 1.45, hy - 0.3, hy + 0.55, 1.9, TALL + 0.35); q.box('trim', hx - 1.6, hx + 1.6, hy - 1.3, hy + 0.68, TALL + 0.35, TALL + 0.65); snowOn(caps, hx - 1.53, hx + 1.53, hy - 1.24, hy + 0.61, TALL + 0.66, 0.3, 7);
  for (const [a, b] of [[-0.55, 0.5], [-0.35, 0.6], [-0.6, 0.35]]) q.trunk([hx + a, hy + 0.3 + 0.2 * rnd(), 0.24], [hx + b, hy + 0.5 + 0.15 * rnd(), 0.3 + 0.1 * rnd()], 0.11, '#4a3024', rnd);
  for (const x of [-1.3, -0.9, 1.25]) q.box('trim', hx + x - 0.1, hx + x + 0.1, hy + 0.3, hy + 0.5, 1.9, 2.1 + 0.12 * rnd());

  // ---- the spear rack in the gate hall
  const rx = -2.7, ry = N + IN + 0.35;
  for (const x of [-1.5, 1.5]) { q.timber([rx + x, ry, 0], [rx + x, ry, 1.35], 0.2, 0.3, [0, 1, 0], OAK, rnd); q.timber([rx + x, ry - 0.3, 0.07], [rx + x, ry + 0.35, 0.07], 0.2, 0.14, [0, 0, 1], OAK, rnd); }
  for (const z of [0.5, 1.15]) q.timber([rx - 1.65, ry, z], [rx + 1.65, ry, z], 0.24, 0.13, [0, 0, 1], PALE, rnd);
  for (let k = 0; k < 6; k++) {
    if (k === 3) continue;   // (one is out)
    const x = rx - 1.2 + k * 0.48, lean = 0.06 * (rnd() - 0.5); q.trunk([x, ry + 0.04, 0.05], [x + lean, ry + 0.04, 1.95], 0.045, PALE, rnd);
    const z = 1.95; for (const [a, b] of [[-0.11, 0], [0, 0.11]]) { q.face('iron', [a < 0 ? -0.5 : 0.5, 1, 0], [x + lean + a, ry + 0.05, z + 0.14], [x + lean + b, ry + 0.09, z + (a < 0 ? 0 : 0.14)], [x + lean, ry + 0.09, z + 0.5]); q.face('iron', [0, 1, -0.3], [x + lean + (a < 0 ? a : 0), ry + 0.07, z + (a < 0 ? 0.14 : 0)], [x + lean + (a < 0 ? 0 : b), ry + 0.07, z + (a < 0 ? 0 : 0.14)], [x + lean, ry + 0.07, z + 0.5]); }
  }

  // ---- the bell's frame
  const [bx, by] = post.bell, beam = 2.95;
  for (const s of [-1, 1]) {
    q.timber([bx + s * 1.15, by, 0], [bx + s * 1.05, by, beam], 0.3, 0.3, [0, 1, 0], OAK, rnd); q.timber([bx + s * 1.1, by, beam - 0.75], [bx + s * 0.5, by, beam - 0.1], 0.18, 0.2, [0, 1, 0], PALE, rnd);
    q.timber([bx + s * 1.15, by - 0.5, 0.11], [bx + s * 1.15, by + 0.6, 0.11], 0.34, 0.22, [0, 0, 1], OAK, rnd);
    q.box('iron', bx + s * 1.1 - 0.19, bx + s * 1.1 + 0.19, by - 0.19, by + 0.19, beam - 0.9, beam - 0.78);
  }
  q.timber([bx - 1.5, by, beam + 0.08], [bx + 1.5, by, beam + 0.08], 0.36, 0.32, [0, 0, 1], PALE, rnd); snowOn(caps, bx - 1.45, bx + 1.45, by - 0.17, by + 0.17, beam + 0.24, 0.12, 3);

  // ---- the fire in the bell room, in its ring of stones
  const fx = 27.3, fy = -5.85;
  for (let k = 0; k < 11; k++) { const a = (k / 11) * 2 * Math.PI, r = 0.82, s = 0.2 + 0.05 * rnd(), x = fx + r * Math.cos(a), y = fy + r * Math.sin(a); q.box('shade', x - s, x + s, y - s, y + s, 0, 0.3 + 0.12 * rnd()); }
  for (let k = 0; k < 4; k++) { const a = k * 0.8 + 0.3; q.trunk([fx - 0.5 * Math.cos(a), fy - 0.5 * Math.sin(a), 0.12], [fx + 0.5 * Math.cos(a), fy + 0.5 * Math.sin(a), 0.26 + 0.05 * k], 0.1, '#3c2820', rnd); }

  // ---- the hatch: its frame, and the dark under it
  const [cx, cy] = post.hatch;
  for (const s of [-1, 1]) { q.timber([cx - 1.25, cy + s * 0.98, 0.07], [cx + 1.25, cy + s * 0.98, 0.07], 0.24, 0.16, [0, 0, 1], DARK, rnd); q.timber([cx + s * 1.13, cy - 0.9, 0.07], [cx + s * 1.13, cy + 0.9, 0.07], 0.24, 0.16, [0, 0, 1], DARK, rnd); }
  for (const s of [-0.34, 0.34]) q.timber([cx + s, cy - 0.3, 0.055], [cx + s, cy + 0.86, 0.06], 0.08, 0.02, [0, 0, 1], PALE, rnd);
  for (let k = 0; k < 3; k++) q.timber([cx - 0.34, cy + 0.7 - k * 0.38, 0.062], [cx + 0.34, cy + 0.7 - k * 0.38, 0.062], 0.09, 0.02, [0, 0, 1], k ? DARK : OAK, rnd);

  // ---- the gate: one leaf thrown down inside, the other hanging from its pier
  const plankRow = (to: Masonry, n: number, wide: number, tall: number, thick: number, tint: readonly string[], jag = 0): void => { for (let k = 0; k < n; k++) to.timber([(k + 0.5 - n / 2) * (wide / n), 0, jag * rnd()], [(k + 0.5 - n / 2) * (wide / n), 0, tall - jag * rnd()], wide / n - 0.03, thick, [0, 1, 0], tint[k % tint.length], rnd); };
  const leaf = new Masonry(); plankRow(leaf, 5, 2.4, 3, 0.16, [OAK, '#7a4e32', PALE], 0.12);
  for (const z of [0.55, 2.4]) leaf.box('iron', -1.22, 1.22, 0.07, 0.12, z - 0.11, z + 0.11);
  const fallen = new THREE.Group(); fallen.add(...leaf.meshes(mats)); fallen.rotation.set(-Math.PI / 2, -0.95, 0, 'YXZ'); fallen.position.set(-5.3, 0.1, 3.9); group.add(fallen);
  const torn = new Masonry(); plankRow(torn, 3, 1.3, 2.1, 0.16, [OAK, PALE, '#7a4e32'], 0.5); torn.box('iron', -0.66, 0.6, 0.07, 0.12, 0.5, 0.7);
  const hung = new THREE.Group(); hung.add(...torn.meshes(mats)); hung.position.set(W + 1.05, 0.05, gate[0] - 0.25); hung.rotation.set(0, -0.3, 0.07); group.add(hung);

  for (const m of q.meshes(mats)) group.add(m);

  // ---- what stands in the rooms
  const stand = (name: string, x: number, y: number, turn = 0, size = 1, up = 0): void => { const o = placeProp(name, x, y, turn, size, up); if (o) group.add(o); };
  stand('crates', 1.7, -6.25, 0.06, 0.8); stand('barrel', 3.3, -6.25, 0.5, 1.05); stand('cracked-pot', 4.9, -6.2, 0.3, 0.9);
  stand('small-sled', -1.7, 5.9, Math.PI / 2 + 0.04, 1.1); stand('stolen-sacks', 6.2, 6.2, 0.4, 0.7); stand('snow-shovel', -5.4, -6, 0.2, 0.7);
  stand('firewood', 9, -6.1, 0.2, 0.55); stand('feast-table', 13.15, 5.85, 0, 0.68); stand('cooking-pot', 14, -6.25, 0.4, 0.9); stand('toppled-chair', 9, 5.55, 0.9, 0.8);
  stand('straw-bales', 20.3, 6.2, 0.1, 0.8); stand('bedroll', 23.5, 5.65, 0.35, 0.85);
  stand('cot', 26.85, 5.95, -Math.PI / 2, 0.9);
  const rug = (x: number, y: number, wide: number, deep: number, turn: number): void => {
    const t = clothPicture(wide, deep, '#8e2433', '#d9a24e', (g, px) => { const { width: w, height: h } = g.canvas; g.fillStyle = '#d9a24e'; for (const k of [-1, 0, 1]) { const r = px * (k ? 0.28 : 0.5), y = h / 2 + k * h * 0.27; g.beginPath(); g.moveTo(w / 2, y - r * 1.3); g.lineTo(w / 2 + r, y); g.lineTo(w / 2, y + r * 1.3); g.lineTo(w / 2 - r, y); g.fill(); } });
    const side = new THREE.MeshStandardMaterial({ color: 0x6a1c28, roughness: 1 }), m = new THREE.Mesh(new THREE.BoxGeometry(wide, 0.04, deep), [side, side, new THREE.MeshStandardMaterial({ map: t, roughness: 1 }), side, side, side]);
    m.position.set(x, 0.03, y); m.rotation.y = turn; m.receiveShadow = true; group.add(m);
  };
  // (a red blanket over the cot, its edges hanging down)
  const wool = new THREE.MeshStandardMaterial({ color: 0x9a2a34, roughness: 1 });
  { const y = 5.95, b = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.5, 1.9, 14, 4, 12), wool), at = b.geometry.attributes.position; for (let i = 0; i < at.count; i++) { const e = Math.max(Math.abs(at.getX(i)) / 1.025, Math.abs(at.getZ(i)) / 0.95); at.setY(i, at.getY(i) + (at.getY(i) > 0.2 ? 0.16 * noise(at.getX(i) * 2.6 + y, at.getZ(i) * 2.2) - 0.16 * e ** 6 : -0.1 * noise(at.getX(i) * 4, at.getZ(i) * 4 + y))); } b.geometry.computeVertexNormals(); b.position.set(26.36, 0.9, y); b.castShadow = b.receiveShadow = true; group.add(b); }
  rug(23.2, 1.2, 1.9, 3.2, 0.06); rug(22.9, -3.3, 3, 1.7, -0.05);

  // ---- lanterns
  const hang: readonly (readonly [number, number, number])[] = [[1.7, -6.25, 1.84], [6.6, -6.45, 1.75], [17.6, 6.15, LOW - 0.02], [19.5, -6.45, 1.75]];
  for (const [x, y, up] of hang) { const g = new THREE.Group(); g.position.set(x, up, y); g.scale.setScalar(0.8); ironLantern(g, 0); group.add(g); }
  for (const [x, y, up] of hang) if (up === 1.75) { const a = new Masonry(); a.timber([x, N + IN, up - 0.06], [x, y + 0.2, up - 0.06], 0.3, 0.12, [0, 0, 1], OAK, rnd); for (const m of a.meshes(mats)) group.add(m); }

  // ---- snow: on the walls, blown in by the gate, and all of the pass outside
  const inside = (x: number, y: number): boolean => x > W - 0.5 && x < E + 0.5 && y > N - 0.5 && y < S + 0.5;
  /** How much light the night leaves out there: most in the pass, where they come up, and round the walls; a little way off none. */
  const dim = (x: number, y: number): number => { const dx = Math.max(-31 - x, x - (E + 1), 0), dy = Math.max(-8.5 - y, y - 8.5, 0), deep = x < W ? 0.62 : 0.46; return deep * (1 - clamp(Math.hypot(dx, dy) / (y < 0 ? 11 : 8))) ** 1.5; };
  /** How bright open snow is there beside that: the wind's drifts, and the way they have trodden up to the gate. */
  const lie = (x: number, y: number): number => 0.5 + 0.75 * drift(x, y) - 0.26 * clamp(1.5 - Math.abs(y - 1.6 * (noise(x * 0.16, 2) - 0.5) * clamp((W - x) / 6)) * 0.9) * clamp((W + 3 - x) / 3) * (0.45 + 0.9 * noise(x * 2.3, y * 2.3));
  // (streaks along the way the wind comes in, and thicker in the corners beside the gate)
  const streak = (x: number, y: number): number => 1 - Math.abs(2 * noise(x * 0.28 + 9, y * 1.25 + 0.35 * x) - 1) * 1.9;
  const thin = blown(W - 3.4, 5, N + IN, S - IN, 0.16, (x, y) => {
    const far = clamp((x - W) / (4.5 + 5 * noise(y * 0.45, 3))), nook = clamp((Math.abs(y) - 2.6) / 2.5) * clamp(1.25 - (x - W) / 2.6);
    // (outside it is laid over the edge of the snow there, and from the gate on in tongues)
    if (x < W) return Math.abs(y) > 2.6 + clamp((W - 1.2 - x) * 3) * 2 ? 0 : clamp((x - W + 3.4 - 0.8 * noise(y * 1.4, 5)) / 1.1) * clamp((4.4 - Math.abs(y)) / 0.9) * (1 - 0.25 * clamp((x - W + 0.7) * 2) * noise(x * 2, y * 1.6));
    return (1 - far) * (0.3 + 0.75 * streak(x, y)) + 0.8 * nook - 0.18 * noise(x * 1.7, y * 1.7) + 0.75 * clamp(1 - (x - W) / (0.5 + 1.8 * noise(y * 1.5, 21))) - 0.1;
  }, (x, y) => (x < W - 1 ? dim(x, y) * lie(x, y) : dim(W - 1, y) * lie(W - 1, y) + (0.92 - dim(W - 1, y) * lie(W - 1, y)) * clamp((x - W + 1) / 3.5)));
  group.add(thin);
  blanket(snow, W + IN - 0.1, W + 3.4, N + IN, S - IN, 0.22, (x, y) => { const from = Math.min(y - N - IN, S - IN - y), out = x - W - IN; return 0.62 * (1 - clamp(from / (2.6 + noise(x, 4))) ** 0.6) * (1 - clamp(out / (1.2 + 1.9 * noise(y * 1.3, 8)))) + 0.16 * noise(x * 1.6, y * 1.6) - 0.16; }, () => 1);
  const edge = (x: number): number => (x < -18 ? 8.6 : x < W ? 9 - ((x + 18) / 11.5) * 1.6 : 8.4);
  const land = (x: number, y: number): number => {
    if (inside(x, y) && !(x < W && Math.abs(y) < 2.6)) return -0.5;
    if (x > W - 1 && Math.abs(y) < 3.4 && x < W) return -0.05;
    const over = Math.max(0, Math.abs(y) - edge(x) + 0.4, -33.6 - x), north = y < 0 ? 0.42 : 0.16;
    return -0.05 + 0.08 * drift(x, y) + Math.min(y < 0 ? 5 : 1.4, over * (north + 0.3 * drift(x, y))) * (y < 0 || x < -33 ? 1 : 0.9);
  };
  blanket(snow, -50, 44, -24, 24, 0.6, land, (x, y) => dim(x, y) * lie(x, y), true);
  const rough = crags(rnd, placeSheet('rocks'), rocks.crag, land, dim, [
    ...Array.from({ length: 15 }, (_, k) => ({ x: -36 + k * 2.1, y: -10.4 - 1.2 * rnd(), r: 1.5 + 0.9 * rnd(), high: 2.4 + 2.2 * rnd() })),
    ...Array.from({ length: 16 }, (_, k) => ({ x: -37 + k * 5, y: -15 - 3 * rnd(), r: 3 + 1.6 * rnd(), high: 5 + 4 * rnd() })),
    ...Array.from({ length: 13 }, (_, k) => ({ x: -35 + k * 2.3, y: 10.6 + 1.1 * rnd(), r: 1.1 + 0.7 * rnd(), high: 1 + 0.9 * rnd() })),
    ...Array.from({ length: 9 }, (_, k) => ({ x: -5 + k * 4.4, y: 11.2 + 1.6 * rnd(), r: 1.1 + 1 * rnd(), high: 1 + 1 * rnd() })),
    ...Array.from({ length: 5 }, (_, k) => ({ x: -36.5 - rnd(), y: -7 + k * 3.4, r: 1.7 + 0.6 * rnd(), high: 2.6 - 0.35 * k })),
    { x: 32, y: -6, r: 2, high: 3.2 }, { x: 33, y: 1, r: 1.7, high: 1.8 },
  ]);
  group.add(rough);
  // icicles under the snow by the gate and along the far wall
  for (let k = 0; k < 34; k++) { const byGate = k < 12, x = byGate ? W - 0.83 + 0.05 * rnd() + (k % 2) * 1.36 : W + 1 + rnd() * (E - W - 2), y = byGate ? gate[k < 6 ? 0 : 1] + (k < 6 ? -1 : 1) * (0.1 + 0.75 * rnd()) : N + IN + 0.12, z = byGate ? (k < 6 ? 2.66 : 1.76) : TALL - 0.06, long = 0.25 + (byGate ? 0.6 : 0.35) * rnd(); snow.icicle(x, y, z, 0.05 + 0.03 * rnd(), long); }
  const drifts = new THREE.Mesh(snow.geometry(), white); drifts.castShadow = drifts.receiveShadow = true; group.add(drifts);
  // (what lies on the walls is over the lamps, and stays in the night's light)
  const high = new THREE.Mesh(caps.geometry(), white.clone()); high.material.color.set(0xdcd8e6); high.material.userData.night = true; high.castShadow = high.receiveShadow = true; group.add(high);

  // ---- what moves: the doors, the hatch's lid, the bell
  const leaves = post.doors.map(([x1, y1, , y2]): Leaf => {
    const long = y2 - y1, hinge = new THREE.Group(), each = long / PLANKS; hinge.position.set(x1 + INSET, 0, y1); group.add(hinge);
    const planks = Array.from({ length: PLANKS }, (_, k) => { const m = new Masonry(), g = new THREE.Group(); m.timber([0, (k + 0.5) * each, 0.05], [0, (k + 0.5) * each, HIGH - 0.14 * rnd()], each - 0.035, LEAF, [1, 0, 0], k % 2 ? OAK : PALE, rnd); g.add(...m.meshes(mats)); hinge.add(g); return g; });
    const s = new Masonry(), h = LEAF / 2 + 0.035; for (const z of [0.5, 1.6]) { s.box('iron', -h, h, 0.02, long - 0.1, z - 0.1, z + 0.1); for (let k = 0; k < PLANKS; k++) s.box('iron', -h - 0.03, h + 0.03, (k + 0.5) * each - 0.05, (k + 0.5) * each + 0.05, z - 0.05, z + 0.05); }
    const straps = new THREE.Group(); straps.add(...s.meshes(mats)); hinge.add(straps);
    const jambs = new Masonry(); for (const y of [y1 - 0.14, y2 + 0.14]) jambs.timber([x1, y, 0], [x1, y, y < y2 ? 2.55 : 1.55], 0.3, 1, [1, 0, 0], DARK, rnd); for (const m of jambs.meshes(mats)) group.add(m);
    return { hinge, planks, straps, k: -1 };
  });
  const lid = new THREE.Group(); lid.position.set(cx, 0.17, cy - 0.9); group.add(lid);
  const lidWood = new Masonry(); for (let k = 0; k < 5; k++) lidWood.timber([(k - 2) * 0.43, 0, 0], [(k - 2) * 0.43, 1.85, 0], 0.41, 0.1, [0, 0, 1], k % 2 ? OAK : PALE, rnd); for (const y of [0.4, 1.4]) lidWood.box('iron', -1.04, 1.04, y - 0.08, y + 0.08, 0.04, 0.09);
  lidWood.box('iron', -0.16, 0.16, 1.62, 1.7, 0.05, 0.16); lid.add(...lidWood.meshes(mats));
  const pit = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.8), new THREE.MeshBasicMaterial({ color: 0x08060a })); pit.rotation.x = -Math.PI / 2; pit.position.set(cx, 0.035, cy); group.add(pit);
  const bell = new THREE.Group(); bell.position.set(bx, beam - 0.06, by); group.add(bell);
  // (its shine is painted on: one broad streak toward the light and a thin one behind it, on dark brass; and it is dark inside)
  const brass = new THREE.MeshStandardMaterial({ color: 0xc98e3a, vertexColors: true, roughness: 0.42, metalness: 0.15 });
  const turned = (line: number[][], shine: boolean): THREE.BufferGeometry => {
    const g = new THREE.LatheGeometry(line.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 32), at = g.attributes.position, col: number[] = [];
    for (let i = 0; i < at.count; i++) { const a = Math.atan2(at.getX(i), at.getZ(i)), lip = at.getY(i) < -1.2 ? 0.25 : 0, k = shine ? 0.3 + lip + 0.95 * Math.max(0, Math.cos(a + 0.55)) ** 9 + 0.35 * Math.max(0, Math.cos(a - 0.75)) ** 24 : 0.07; col.push(k, k * (0.9 + 0.1 * k), k * (0.75 + 0.25 * k)); }
    return g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  };
  const cup = new THREE.Mesh(turned([[0, -0.1], [0.14, -0.1], [0.3, -0.2], [0.37, -0.42], [0.41, -0.85], [0.52, -1.12], [0.66, -1.27], [0.66, -1.34]], true), brass); cup.castShadow = true;
  const hollow = new THREE.Mesh(turned([[0.64, -1.33], [0.36, -1.15], [0.001, -1.05]], false), brass);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.04, 6, 24).rotateX(Math.PI / 2).translate(0, -0.82, 0), new THREE.MeshStandardMaterial({ color: 0xa8702a, roughness: 0.5 })), tongue = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8).translate(0, -1.38, 0), mats.iron); bell.add(cup, hollow, band, tongue);
  const moving = new Set<THREE.Object3D>([...leaves.map((l) => l.hinge), lid, bell, drifts, high, thin, rough]);
  joined(group, moving);
  group.traverse((o) => { o.raycast = () => {}; });

  const fires = new PlaceFires(effects, [{ x: hx, y: hy + 0.45, up: 0.22, size: 0.75 }, { x: fx, y: fy, up: 0.2, size: 1 }]);
  const lamps: readonly PlaceLamp[] = [
    { x: hx, y: hy + 0.2, up: 0.9, color: FIRE, strength: 42, r: 0.3 }, { x: fx, y: fy, up: 0.9, color: FIRE, strength: 40, r: 0.5 },
    ...hang.map(([x, y, up]) => ({ x, y: y + (y < 0 ? 0.4 : -0.5), up, color: LANTERN, strength: 12, r: 0.3 })),
  ];
  const shut = post.doors.map(([a, b, c, d]) => [a, b, c, d] as const);
  return {
    group, walls: f.rocks!.slice(0, 18), lamps: () => lamps,
    shut: (w) => shut.filter((_, d) => w.post?.is[d] === DOOR.shut),
    frame(at: PlaceFrame): void {
      const { w, now, dt } = at, p = w.post;
      fires.frame(at);
      if (!p) return;
      leaves.forEach((l, d) => {
        const is = p.is[d], whole = p.hp[d] / doorHp(w), since = p.hit[d] / SIM_HZ, jolt = since < 0.35 ? (1 - since / 0.35) * Math.sin(since * 70) : 0, to = +(is === DOOR.shut && !opened(w, d, at.at));
        l.k = l.k < 0 || !dt ? to : clamp(l.k + (to ? dt : -dt) / SWINGS);
        l.hinge.rotation.y = (1 - l.k) * Math.PI * 0.48;
        // (it loses a plank for each sixth of what it can take, from the middle outward; of a broken one the last hangs open)
        const gone = is === DOOR.broken ? PLANKS - 1 : Math.floor((1 - whole) * (PLANKS - 1) + 1e-6);
        l.planks.forEach((m, k) => { m.visible = [2, 4, 1, 3, 5, 0].indexOf(k) >= gone; m.position.x = 0.12 * jolt * (k % 2 ? 1 : 0.5); m.rotation.y = 0.05 * jolt * (k % 2 ? 1 : -1); });
        l.straps.visible = gone < 3;
      });
      const t = postNow(w)!, shakes = t.rattles > 0 && !t.open, fight = challengeNow(w)!;
      lid.rotation.x = t.open ? -1.9 * clamp((t.rattles - GUARD_POST.rattles) / 0.2) : shakes ? -0.16 * Math.abs(Math.sin(now * 19)) * (Math.sin(now * 5) > -0.3 ? 1 : 0) : 0;
      bell.rotation.z = fight.secs > 0 && !fight.over ? 0.5 * Math.sin(now * 4.2) : 0;
    },
    dispose: () => fires.dispose(),
  };
}
