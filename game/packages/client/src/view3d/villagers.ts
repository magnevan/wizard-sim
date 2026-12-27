/**
 * The people of the houses by the road (sim villagers.ts), as drawn: what each does as a clip of their own model, their walk in
 * and out through the doorway, and the door itself standing open. All of it is read from the world, so everybody sees the same.
 */
import * as THREE from 'three';
import { FOLK_DOES, KIND, MAX_SEATS, VILLAGERS, folkDoes, folkDoors, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import type { BodyFx } from './fx/infusion';
import { model } from '../art/model-pose';
import { sway } from './guide';

const D = FOLK_DOES;
/** Behind the doorway, where nobody sees them; in it, clear of the dark that is drawn there (part way through it, a nose and a hat would stick out); and the share of the time they are behind it. All u from where a body stands before the door. Then the step on the way: how high, and u from there that it ends. */
const BEHIND = 2.6, INSIDE = 1.2, UNSEEN = 0.2, STEP = { h: 0.22, at: 0.3 };
/** u a walk's clip covers in its s, by person. */
const WALK = [{ u: 1.75, s: 1.0333 }, { u: 1.5223, s: 1.0333 }] as const;
/** The stretches of clips that are used, and s there and back (they stand up from both kinds of work at the end). `points`: the arm goes up as far as `up`, and is held there. */
const STANDS = 5.9667, TENDS = { from: 1, to: 4.6, s: 7.2 }, WORKS = { from: 0.1, to: 4.3, s: 8.4 }, COWERS = { from: 0.3, to: 3.4, s: 5 }, POINTS = { up: 1.1, to: 2.4, s: 3 };
/** The head of one who looks round: how far to each side (rad) and s there and back. */
const LOOKS = { by: 0.95, s: 3.6 };
/** The hand of one who talks: how high (radians, 0 level), how far it goes, and how often. */
const TALKS = { high: -0.75, by: 0.3, s: 1.15 };
/** How high both hands are held out with something in them, how far apart, and s till they are. */
const GIVES = { high: -0.12, apart: -0.12, s: 0.35 };
/** rad they turn their head at most to look at a wizard who comes by while they work. */
const GLANCES = 1.1;

/** Looking at the nearest wizard, if one is near: rad off the way they face. */
function glance(w: World, i: number): number {
  const b = w.bodies;
  let d: number = VILLAGERS.notices, by = -1;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.kind[s] === KIND.wizard) { const e = Math.hypot(b.x[s] - b.x[i], b.y[s] - b.y[i]); if (e < d) { d = e; by = s; } }
  if (by < 0) return 0;
  const a = Math.atan2(b.y[by] - b.y[i], b.x[by] - b.x[i]) - b.face[i] * Math.PI * 2, off = Math.atan2(Math.sin(a), Math.cos(a));
  return Math.max(-GLANCES, Math.min(GLANCES, off)) * Math.min(1, (VILLAGERS.notices - d) / 1.5);
}

/** The pose of one of them (bodies.ts fx); null for anybody else. */
export function villagerBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  const f = folkDoes(w, i);
  if (!f) return null;
  const s = (f.t + alpha) / 60, now = (w.clock[0] + alpha) / 60, pose: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0, props: [] };
  switch (f.does) {
    case D.out: case D.in: {
      const k = Math.min(1, s / (VILLAGERS.door * (f.hurries && f.does === D.in ? VILLAGERS.hurries : 1))), walk = WALK[f.who], left = f.does === D.out ? 1 - k : k;
      const back = left > 1 - UNSEEN ? BEHIND : (INSIDE * left) / (1 - UNSEEN);
      return { ...pose, move: 'walk', t: ((INSIDE * k) / walk.u) * walk.s % walk.s, off: [0, -back], lift: STEP.h * Math.min(1, Math.max(0, (back - STEP.at + 0.15) / 0.3)) };
    }
    case D.looks: return { ...pose, move: 'idle', t: now % STANDS, glance: LOOKS.by * Math.sin((s / LOOKS.s) * Math.PI * 2) };
    case D.stands: return { ...pose, move: 'idle', t: (now + f.who * 1.7) % STANDS };
    case D.speaks: return { ...pose, move: 'idle', t: (now + f.who * 1.7) % STANDS, reach: [0, Math.min(1, s / 0.3), TALKS.high + TALKS.by * Math.sin((s / TALKS.s) * Math.PI * 2)] };
    case D.points: return { ...pose, move: 'point', t: s < POINTS.up ? s : sway({ from: POINTS.up, to: POINTS.to, s: POINTS.s }, s - POINTS.up), glance: glance(w, i) * 0.7 };
    case D.gives: { const k = Math.min(1, s / GIVES.s); return { ...pose, move: 'idle', t: (now + f.who * 1.7) % STANDS, reach: [k, k, GIVES.high, GIVES.apart], stoop: 0.12 * k }; }
    case D.cowers: return { ...pose, move: 'cower', t: sway(COWERS, s) };
    case D.tends: return { ...pose, move: 'weed', t: sway(TENDS, s), glance: glance(w, i) };
    case D.fetches: return { ...pose, move: 'bench', t: sway(WORKS, s), glance: glance(w, i) };
    default: return { ...pose, glance: f.does === D.goes ? glance(w, i) * 0.6 : 0 };
  }
}

/** The models of a home's two (bodies-track.ts TRIP_FOLK). */
const AT_HOME = ['farmhand', 'farmwife'] as const;

/** The doorway: u wide and high, how high its sill is, and from where a body stands before it back to the wall; how far the door stands open (rad) and how fast it swings (per s). */
const DOOR = { w: 1.78, h: 2.66, sill: 0.22, back: 1.47, open: 1.5, swings: 7 };

let seen: THREE.CanvasTexture | undefined;
/** The room as it is seen from the yard: boards that run in to a back wall, a hearth's light from the side, and dark under the beams. */
function roomSeen(): THREE.CanvasTexture {
  if (seen) return seen;
  const W = 96, H = 128, c = document.createElement('canvas'), g = c.getContext('2d')!, back = { l: 16, r: 80, t: 10, b: 84 };
  c.width = W; c.height = H;
  const flat = (fill: string, ...pts: number[][]): void => { g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); };
  flat('#150c09', [0, 0], [W, 0], [W, H], [0, H]);
  flat('#2b1a12', [back.l, back.t], [back.r, back.t], [back.r, back.b], [back.l, back.b]);
  flat('#1f120d', [0, 0], [back.l, back.t], [back.l, back.b], [0, H]);
  flat('#24150e', [W, 0], [back.r, back.t], [back.r, back.b], [W, H]);
  for (let n = 0; n < 6; n++) { // the floor's boards
    const a = n / 6, b = (n + 1) / 6, x = (k: number, far: boolean): number => (far ? back.l + (back.r - back.l) * k : W * k);
    flat(n % 2 ? '#6b4426' : '#5d3a20', [x(a, true), back.b], [x(b, true), back.b], [x(b, false), H], [x(a, false), H]);
  }
  flat('#3a2417', [26, 54], [62, 54], [62, 59], [26, 59]); flat('#2e1c12', [29, 59], [33, 59], [33, 90], [29, 90]); flat('#2e1c12', [55, 59], [59, 59], [59, 90], [55, 90]); // a table
  const glow = g.createRadialGradient(W - 6, 82, 2, W - 6, 82, 74);
  glow.addColorStop(0, 'rgba(255,170,80,0.75)'); glow.addColorStop(0.4, 'rgba(230,120,50,0.3)'); glow.addColorStop(1, 'rgba(120,50,20,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  const dark = g.createLinearGradient(0, 0, 0, 46); dark.addColorStop(0, 'rgba(8,4,3,0.95)'); dark.addColorStop(1, 'rgba(8,4,3,0)');
  g.fillStyle = dark; g.fillRect(0, 0, W, 46);
  seen = new THREE.CanvasTexture(c); seen.colorSpace = THREE.SRGBColorSpace;
  return seen;
}

/** The doors of their houses. The houses are built shut, so an open one is a doorway with the light of the room in it and a leaf swung out beside it. */
export class VillagerDoors {
  readonly group = new THREE.Group();
  private readonly doors: { all: THREE.Group; leaf: THREE.Group; k: number }[] = [];
  constructor(parent: THREE.Object3D) { tag(this.group, 'effects'); parent.add(this.group); }

  update(w: World, dt: number, ground: (x: number, y: number) => THREE.Vector3): void {
    const now = folkDoors(w);
    // (their bodies are fetched while the house is still beset, so that nobody comes out as a stand-in)
    if (now.some((d) => w.seats.active.some((on, s) => on && Math.hypot(w.bodies.x[s] - d.x, w.bodies.y[s] - d.y) < VILLAGERS.awake))) for (const slug of AT_HOME) model(slug);
    while (this.doors.length < now.length) this.doors.push(this.make());
    this.doors.forEach((d, n) => {
      const at = now[n];
      d.k += ((at?.open ? 1 : 0) - d.k) * Math.min(1, dt * DOOR.swings);
      d.all.visible = !!at && d.k > 0.02;
      if (!d.all.visible) return;
      const g = ground(at.x, at.y);
      d.all.position.set(g.x, g.y + DOOR.sill, g.z - DOOR.back);
      d.leaf.rotation.y = DOOR.open * d.k;
    });
  }

  hide(): void { for (const d of this.doors) { d.all.visible = false; d.k = 0; } }

  private make(): { all: THREE.Group; leaf: THREE.Group; k: number } {
    const all = new THREE.Group(), leaf = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x4a2f22, roughness: 0.9 }), iron = new THREE.MeshStandardMaterial({ color: 0x25232c, roughness: 0.7 });
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.w, DOOR.h), new THREE.MeshBasicMaterial({ map: roomSeen() }));
    hole.position.set(0, DOOR.h / 2, 0);
    const box = (sx: number, sy: number, sz: number, x: number, y: number, z: number, m: THREE.Material): void => { const q = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); q.position.set(x, y, z); q.castShadow = true; leaf.add(q); };
    const planks = 5, each = DOOR.w / planks;
    for (let n = 0; n < planks; n++) box(each - 0.025, DOOR.h - 0.08 - (n % 2) * 0.03, 0.09, -each * (n + 0.5), DOOR.h / 2, 0, wood);
    for (const y of [0.4, 2]) for (const z of [-0.055, 0.055]) box(DOOR.w * 0.86, 0.12, 0.03, -DOOR.w * 0.43, y, z, iron);
    // the sill, which the boards end at
    const sill = new THREE.Mesh(new THREE.BoxGeometry(DOOR.w + 0.1, 0.1, 0.22), wood); sill.position.set(0, 0, 0.08); sill.receiveShadow = true; all.add(sill);
    leaf.position.set(DOOR.w / 2, 0, 0.06); // (hung on the side the house's own is)
    all.add(hole, leaf); this.group.add(all);
    return { all, leaf, k: 0 };
  }
}

/** The bundle somebody holds out and gives away: how big, s that it takes to go over, and how high it is held if the hands aren't known. */
const BUNDLE = { size: 0.4, goes: 0.4, high: 1.1 };
/** What they give you, on its way from their hands to yours (sim VILLAGERS.hands says when it is there). */
export class VillagerGift {
  private readonly mesh: THREE.Group;
  private readonly from = new THREE.Vector3();
  constructor(parent: THREE.Object3D) {
    this.mesh = new THREE.Group(); tag(this.mesh, 'effects');
    const cloth = new THREE.MeshStandardMaterial({ color: 0x4f7396, roughness: 1, flatShading: true }), band = new THREE.MeshStandardMaterial({ color: 0xe2cf9c, roughness: 1 });
    const pts = [[0, -0.5], [0.42, -0.44], [0.6, -0.1], [0.5, 0.22], [0.16, 0.42], [0.13, 0.5], [0.3, 0.74], [0.2, 0.7], [0, 0.55]].map(([x, y]) => new THREE.Vector2(x * BUNDLE.size, y * BUNDLE.size));
    const sack = new THREE.Mesh(new THREE.LatheGeometry(pts, 9), cloth), tie = new THREE.Mesh(new THREE.TorusGeometry(0.15 * BUNDLE.size, 0.05 * BUNDLE.size, 5, 9), band);
    tie.rotation.x = Math.PI / 2; tie.position.y = 0.45 * BUNDLE.size; sack.castShadow = true;
    this.mesh.add(sack, tie); this.mesh.visible = false; parent.add(this.mesh);
  }
  hide(): void { this.mesh.visible = false; }
  /** `at`: where body i is drawn; `hands`: where its two hands are, if they are known. */
  update(w: World, alpha: number, at: (i: number) => readonly [number, number], ground: (x: number, y: number) => THREE.Vector3, hands: (i: number) => readonly THREE.Vector3[] | null | undefined): void {
    this.mesh.visible = false;
    if (!w.folk) return;
    for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) {
      const f = w.bodies.kind[i] === KIND.ally ? folkDoes(w, i) : undefined, s = f ? (f.t + alpha) / 60 : 0;
      if (f?.does !== D.gives || s > VILLAGERS.hands) continue;
      const h = hands(i), a = w.bodies.face[i] * Math.PI * 2;
      if (h && h.length > 1) this.from.addVectors(h[0], h[1]).multiplyScalar(0.5);
      else { const [x, y] = at(i); this.from.copy(ground(x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5)); this.from.y += BUNDLE.high; }
      let to = -1, d = Infinity;
      for (let q = 0; q < MAX_SEATS; q++) if (w.seats.active[q] && w.bodies.kind[q] === KIND.wizard) { const e = Math.hypot(w.bodies.x[q] - w.bodies.x[i], w.bodies.y[q] - w.bodies.y[i]); if (e < d) { d = e; to = q; } }
      const k = Math.max(0, Math.min(1, (s - VILLAGERS.hands + BUNDLE.goes) / BUNDLE.goes));
      if (to >= 0 && k > 0) { const [x, y] = at(to), g = ground(x, y); this.from.lerp(new THREE.Vector3(g.x, g.y + BUNDLE.high, g.z), k); this.from.y += Math.sin(k * Math.PI) * 0.5; }
      this.mesh.position.copy(this.from); this.mesh.scale.setScalar(Math.min(1, s / 0.2) * (1 - 0.5 * k)); this.mesh.visible = true;
      return;
    }
  }
}
