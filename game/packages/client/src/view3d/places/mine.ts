/**
 * The mine that comes down (sim mine.ts), as it is drawn: rock hewn round its rooms, timber frames that give way just after you have run past them, lanterns that go out with what they hang on, the holes the crowd
 * comes out of, the rock across the way, which sinks a part at a time, the roof as it falls behind, and daylight behind the last rock. What hurts is lit, what only falls is dark. why: design/2027-01-02-the-wall-the-crowd-and-the-roof
 */
import * as THREE from 'three';
import { KIND, MAX_BODIES, MAX_SEATS, MINE, challengeNow, inRooms, mineBlock, mineNow, mineStirs, mineStones, type Challenge, type MineWay, type World } from '@wizard-sim/sim';
import { ironLantern } from '../../world/kit-lights';
import { dice } from '../../world/building/dress';
import { Masonry, stuffs } from '../masonry';
import type { Place, PlaceFrame, PlaceLamp } from '../places';
import { MineDust } from './mine-dust';

/** u: a cell of the rock, how high it stands at the most, how high it may for each u it lies south of a floor, and how far round the rooms it is drawn. */
const CELL = 0.5, TALL = 3.8, RISE = 0.9, ROUND = 8;
/** u from the wizard to each side within which lamps burn and fallen rock is drawn. */
const SEEN = 42;
/** A frame: how high, how thick its timber, how far its beam reaches from the wall, u between two; u past it that a wizard is when it goes, and s it takes to fall. */
const HIGH = 2.7, BEAM = 0.32, STUB = 0.9, EACH = 4.6, PAST = 2.6, TOPPLES = 0.7;
/** The roof's rocks: to a square u, from how high they come, s they take. */
const ROCKS = 1.9, ABOVE = 10, FALLS = 0.45;
/** u a wizard's gold shape stands nearer to the eye than they do, and how many have to crowd them before it shows. */
const NEARER = 1, CROWDS = 3;
/** Where the daylight begins, x past the last rock, and its colour. */
const DAY = 0xffe6b8, LANTERN = 0xffa855;
/** (the floor is dark and the light on it strong, so that goblins stand out from it) */
const ROCK = new THREE.Color('#434b60'), DEEP = new THREE.Color('#07080d'), FLOOR = new THREE.Color('#44464f'), DIRT = new THREE.Color('#34353c'), TURF = new THREE.Color('#647a38'), PATH = new THREE.Color('#8f7954'), GLARE = new THREE.Color('#fff3d0');
const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const smooth = (a: number, b: number, v: number): number => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Even noise over u, 0 to 1. */
const noise = (x: number, y: number): number => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };

/** The first lump still in sight when lump k is the newest. */
const sightOf = (k: number): number => Math.max(0, k - Math.ceil(SEEN / MINE.lump));

interface Frame { x: number; y: number; side: number; post: THREE.Object3D; lamp: number; went: number }
interface Lump { from: number; to: number }
interface Pile { mesh: THREE.InstancedMesh; at: THREE.Matrix4[]; goes: number[] }

export function make(fight: Challenge): Place { return new MinePlace(fight, fight.mine!); }

class MinePlace implements Place {
  readonly group = new THREE.Group();
  /** Its floor and rock are dark, and goblins read against a dark floor: more than this, or stronger lanterns, and they melt into it. */
  readonly gain = 8;
  readonly walls: (readonly [number, number, number, number])[] = [];
  private readonly frames: Frame[] = []; private readonly lanterns: { lamp: PlaceLamp; hangs: THREE.Object3D; on: boolean }[] = [];
  private readonly lie: { at: THREE.Vector3; turn: THREE.Quaternion; size: THREE.Vector3; late: number }[] = []; private readonly lumps: Lump[] = [];
  private readonly rocks: THREE.InstancedMesh; private readonly piles: Pile[] = [];
  private readonly holes: { glow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; eyes: THREE.Mesh }[] = [];
  private readonly rings: THREE.InstancedMesh; private readonly shades: THREE.InstancedMesh; private readonly single: THREE.InstancedMesh; private readonly eyes: THREE.InstancedMesh;
  private readonly rays: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly ghosts: THREE.Mesh[] = [];
  private readonly dust = new MineDust();
  private readonly o = new THREE.Object3D(); private readonly tone = new THREE.Color();
  /** About where the picture's middle is, x, in steps, so that which lamps burn changes seldom. */
  private about = 0;
  private down = -1; private parts: number[] = []; private trembled = 0; private moving = false;

  constructor(private readonly fight: Challenge, private readonly way: MineWay) {
    this.hew();
    this.brace(); this.rails();
    // what will come down, lump by lump
    const ends = [way.from, way.to]; while (ends[ends.length - 1] < way.out) ends.push(ends[ends.length - 1] + MINE.lump);
    const e = new THREE.Euler();
    for (let k = 0; k + 1 < ends.length; k++) {
      const from = this.lie.length;
      for (let x = ends[k]; x < ends[k + 1] - 1e-6; x += 0.5) for (const [a, b] of spans(fight, x + 0.25)) for (let n = 0; n < (b - a) * 0.5 * ROCKS; n++) {
        const h = (q: number): number => hash(x * 3.1 + n * 7.7 + a, q), s = 0.7 + 1.15 * h(1);
        e.set(h(5) * 6, h(6) * 6, h(7) * 6);
        this.lie.push({ at: new THREE.Vector3(x + 0.5 * h(2), s * 0.25 + h(4) * 0.9, a + 0.2 + (b - a - 0.4) * h(3)), turn: new THREE.Quaternion().setFromEuler(e), size: new THREE.Vector3(s, s * (0.6 + 0.4 * h(8)), s * (0.7 + 0.4 * h(9))), late: 0.3 * h(10) });
      }
      this.lumps.push({ from, to: this.lie.length });
    }
    const stone = new THREE.DodecahedronGeometry(0.62), many = (g: THREE.BufferGeometry, m: THREE.Material, n: number): THREE.InstancedMesh => { const q = new THREE.InstancedMesh(g, m, n); q.count = 0; q.frustumCulled = false; q.raycast = () => {}; this.group.add(q); return q; };
    // (no more at once than can be in sight)
    this.rocks = many(stone, rock('#ffffff'), Math.max(...this.lumps.map((l, k) => l.to - this.lumps[sightOf(k)].from))); this.rocks.castShadow = this.rocks.receiveShadow = true;
    for (let k = 0; k < this.rocks.instanceMatrix.count; k++) this.rocks.setColorAt(k, ROCK);
    this.pile(stone);
    // single stones: where each will strike, lit, and its shadow as it comes
    const flat = (color: number, opacity: number, add: boolean): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.shades = many(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), flat(0x000000, 0.5, false), 24); this.rings = many(new THREE.RingGeometry(0.86, 1, 28).rotateX(-Math.PI / 2), flat(0xff8a3c, 0.85, true), 24);
    this.single = many(stone, rock('#666a78'), 24); this.single.castShadow = true; this.shades.renderOrder = 2; this.rings.renderOrder = 3;
    this.eyes = many(new THREE.SphereGeometry(0.055, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffd84a }), MAX_BODIES * 2);
    this.burrows();
    // the day behind the last rock, and what of it comes in as that sinks
    const last = way.blocks[way.blocks.length - 1].at;
    for (let k = 0; k < 7; k++) {
      const y = last[1] + 0.5 + ((last[3] - last[1] - 1) * (k + 0.5)) / 7, long = 9 + 6 * hash(k, 21), half = 0.3 + 0.2 * hash(k, 22), open = half * 4, lean = ((y - (last[1] + last[3]) / 2) / 3.5) * 2.4 + (hash(k, 23) - 0.5) * 1.5;
      // soft across and along: a hard edge on the floor would read as the mark of a blow
      const at: number[] = [], tint: number[] = [], index: number[] = [], A = 8, B = 6;
      for (let a = 0; a <= A; a++) for (let b = 0; b <= B; b++) {
        const u = a / A, v = (b / B) * 2 - 1; at.push(-long * u, 0, lean * u + v * (half + (open - half) * u)); tint.push(1, 1, 1, (1 - v * v) ** 2 * (1 - u) ** 1.5 * smooth(0, 0.1, u));
        if (a < A && b < B) { const q = a * (B + 1) + b; index.push(q, q + B + 1, q + 1, q + 1, q + B + 1, q + B + 2); }
      }
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('color', new THREE.Float32BufferAttribute(tint, 4)).setIndex(index);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xfff0dc, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      m.position.set(last[0], 0.06, y); m.renderOrder = 4; m.raycast = () => {}; this.group.add(m); this.rays.push(m);
    }
    this.group.add(this.dust.points);
    // a wizard's shape in gold, seen through what stands before them once a crowd does
    const shape = new THREE.LatheGeometry([[0, 2.15], [0.14, 1.65], [0.44, 1.42], [0.24, 1.36], [0.22, 1.05], [0.34, 0.1], [0, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
    for (let s = 0; s < MAX_SEATS; s++) { const m = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: 0xffc64a, transparent: true, opacity: 0.6, depthWrite: false, depthFunc: THREE.GreaterDepth })); m.visible = false; m.renderOrder = 6; m.raycast = () => {}; this.group.add(m); this.ghosts.push(m); }
  }

  /** The rock round the rooms, and their floor. */
  private hew(): void {
    const rooms = this.fight.rooms!, { from, out } = this.way, last = this.way.blocks[this.way.blocks.length - 1].at, mouth = Math.min(out - 1, last[2] + 9);
    const xs = rooms.flatMap((r) => [r.from[0], r.to[0]]), ys = rooms.flatMap((r) => [r.from[1], r.to[1]]), x0 = Math.min(from, ...xs) - ROUND + CELL / 2, y0 = Math.min(...ys) - ROUND + CELL / 2, nx = Math.ceil((Math.max(...xs) + 24 - x0) / CELL), ny = Math.ceil((Math.max(...ys) + ROUND - y0) / CELL);
    const floored = (x: number, y: number): boolean => inRooms(rooms, x, y);
    const far = (x: number, y: number): number => { let d = Infinity; for (const r of rooms) d = Math.min(d, Math.hypot(Math.max(0, r.from[0] - x, x - r.to[0]), Math.max(0, r.from[1] - y, y - r.to[1]))); return d; };
    /** As high as it may stand without hiding the floor north of it. */
    const high = (x: number, y: number): number => { for (let d = 0.25; d < 5; d += 0.25) if (floored(x, y - d)) return Math.min(TALL, 0.4 + Math.max(0, d - 0.3) * RISE); return TALL; };
    const H = new Float32Array((nx + 1) * (ny + 1)), D = new Float32Array(H.length), c = new THREE.Color(), at = (i: number, j: number): number => j * (nx + 1) + i;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * CELL, y = y0 + j * CELL, d = far(x, y), open = smooth(mouth - 0.5, mouth + 1, x);
      D[at(i, j)] = d; H[at(i, j)] = d <= 0 ? 0 : Math.min(high(x - CELL, y), high(x, y), high(x + CELL, y)) * (0.3 + 0.7 * smooth(0.1, 1.7, d + 0.5 * hash(i, j))) * (0.72 + 0.45 * noise(x * 0.9, y * 0.9)) * (1 - open) + 0.02;
    }
    const pos: number[] = [], col: number[] = [], sheet: number[] = [], tint: number[] = [];
    const corner = (i: number, j: number): [number, number, number] => { const k = at(i, j), x = x0 + i * CELL, y = y0 + j * CELL, w = D[k] > 0 ? 0.34 : 0; return [x + w * (hash(i, j) - 0.5), H[k], y + w * (hash(j, i) - 0.5)]; };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const q = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]], near = Math.min(...q.map(([a, b]) => D[at(a, b)]));
      if (near > ROUND - 1 || x0 + i * CELL > mouth) continue;
      for (const t of [[0, 1, 2], [0, 2, 3]]) {
        const all = t.map((v) => q[v]), rocky = all.some(([a, b]) => D[at(a, b)] > 0 && x0 + a * CELL < mouth + 1);
        for (const [a, b] of all) {
          const x = x0 + a * CELL, y = y0 + b * CELL, n = noise(x * 1.3 + 9, y * 1.3), fine = hash(a, b);
          if (rocky) { c.copy(ROCK).multiplyScalar(0.66 + 0.42 * n + 0.16 * hash(i, j)).lerp(DEEP, smooth(0.9, 2.2, D[at(a, b)])); pos.push(...corner(a, b)); col.push(c.r, c.g, c.b); }
          else {
            c.copy(FLOOR).lerp(DIRT, n).multiplyScalar(0.82 + 0.26 * fine);             sheet.push(...corner(a, b)); tint.push(c.r, c.g, c.b);
          }
        }
      }
    }
    // the southern rim goes down to the ground, or whatever a spell does out there shows from under it
    const drawn = (i: number, j: number): boolean => j < ny && Math.min(D[at(i, j)], D[at(i, j + 1)], D[at(i + 1, j + 1)], D[at(i + 1, j)]) <= ROUND - 1 && x0 + i * CELL <= mouth;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (drawn(i, j) && !drawn(i, j + 1)) {
      const a = corner(i, j + 1), b = corner(i + 1, j + 1), low = (v: number[]): number[] => [v[0], -0.2, v[2]];
      pos.push(...a, ...low(a), ...low(b), ...a, ...low(b), ...b); for (let k = 0; k < 6; k++) col.push(DEEP.r, DEEP.g, DEEP.b);
    }
    const add = (p: number[], q: number[], flat: boolean): void => {
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('color', new THREE.Float32BufferAttribute(q, 3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, flatShading: flat })); m.receiveShadow = true; m.castShadow = flat; m.raycast = () => {}; m.renderOrder = -2; this.group.add(m);
    };
    add(pos, col, true); add(sheet, tint, false); this.outside(mouth, (last[1] + last[3]) / 2);
    // what stops light: round every room, where another one doesn't go on
    for (const r of rooms) for (const [ax, ay, bx, by] of [[r.from[0], r.from[1], r.to[0], r.from[1]], [r.from[0], r.to[1], r.to[0], r.to[1]], [r.from[0], r.from[1], r.from[0], r.to[1]], [r.to[0], r.from[1], r.to[0], r.to[1]]] as const) {
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 0.5)), flat = ay === by; let begun = -1;
      for (let k = 0; k <= n; k++) {
        const u = (k + 0.5) / n, x = ax + (bx - ax) * u, y = ay + (by - ay) * u, shut = k < n && x < mouth && !(flat ? floored(x, y - 0.1) && floored(x, y + 0.1) : floored(x - 0.1, y) && floored(x + 0.1, y)) && !rooms.some((q) => q !== r && x > q.from[0] && x < q.to[0] && y > q.from[1] && y < q.to[1]);
        if (shut && begun < 0) begun = k;
        if (!shut && begun >= 0) { this.walls.push([ax + ((bx - ax) * begun) / n, ay + ((by - ay) * begun) / n, ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]); begun = -1; }
      }
    }
  }

  /** What lies before the mouth: grass and a path in full daylight, which no lamp in here has a part in, as far as can be seen. */
  private outside(mouth: number, mid: number): void {
    const pos: number[] = [], col: number[] = [], index: number[] = [], c = new THREE.Color(), nx = 44, ny = 56, blades: number[] = [], tints: number[] = [], rnd = dice('mine grass'), glare = (x: number): number => 0.78 - 0.6 * smooth(1, 20, x - mouth);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const y = mid + j - ny / 2, x = mouth - 0.5 + i, n = noise(x * 0.35, y * 0.35), path = smooth(1.5, 2.9, Math.abs(y - mid) + 0.8 * noise(x, y));
      c.copy(PATH).lerp(TURF, path).multiplyScalar(0.95 + 0.5 * n + 0.1 * hash(i, j)).lerp(GLARE, glare(x));
      pos.push(x, 0.03, y); col.push(c.r, c.g, c.b);
      if (i < nx && j < ny) { const a = j * (nx + 1) + i; index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
      if (path > 0.9 && i) for (let k = 0; k < 3; k++) { const gx = x + rnd(), gy = y + rnd(), h = 0.35 + 0.4 * rnd(), a = rnd() * 3.14; blades.push(gx - 0.09 * Math.cos(a), 0, gy - 0.09 * Math.sin(a), gx + 0.09 * Math.cos(a), 0, gy + 0.09 * Math.sin(a), gx + 0.3 * (rnd() - 0.5), h, gy); const d = 0.55 + 0.7 * rnd(); for (const u of [0.7, 0.7, 1.35]) tints.push(c.r * d * u, c.g * d * u, c.b * d * u); }
    }
    const lay = (p: number[], q: number[], ix?: number[]): void => { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('color', new THREE.Float32BufferAttribute(q, 3)); if (ix) g.setIndex(ix); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.raycast = () => {}; m.renderOrder = -2; this.group.add(m); };
    lay(pos, col, index); lay(blades, tints);
    // the track goes on out there, and the glare stands over the edge of the rock (drawn after the ground and before whoever walks on it)
    const track: number[] = [], hue: number[] = [], bar = (x1: number, x2: number, y1: number, y2: number, up: number, tone: string): void => { for (const [x, y] of [[x1, y1], [x1, y2], [x2, y2], [x1, y1], [x2, y2], [x2, y1]]) { track.push(x, up, mid + y); c.set(tone).lerp(GLARE, glare(x) * 0.8); hue.push(c.r, c.g, c.b); } };
    for (let x = this.railsEnd(); x < mouth + 40; x += 0.95) { bar(x, x + 0.3, -1.15, 1.15, 0.06, '#6a5a4c'); for (const y of [-0.72, 0.72]) bar(x, x + 0.95, y - 0.05, y + 0.05, 0.12, '#4a4a50'); }
    lay(track, hue);
    const over = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-3.5, 0.5, 4].flatMap((x) => [-ny / 2, -4, 4, ny / 2].flatMap((y) => [mouth + x, 0.1, mid + y])), 3)).setAttribute('color', new THREE.Float32BufferAttribute([0, 1, 0].flatMap((a) => [0.45, 1, 1, 0.45].flatMap((v) => [1, 1, 1, a * v])), 4)).setIndex([0, 1, 2, 4, 5, 6].flatMap((k) => [k, k + 1, k + 4, k + 4, k + 1, k + 5]));
    const m = new THREE.Mesh(over, new THREE.MeshBasicMaterial({ color: GLARE, vertexColors: true, opacity: 0.9, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.renderOrder = -1; m.raycast = () => {}; this.group.add(m);
  }

  /** Timber frames along the galleries, and the lanterns. */
  private brace(): void {
    const mats = stuffs(), rnd = dice('mine frames'), { from, blocks } = this.way;
    const hang = (x: number, y: number, up: number, strength: number, to: THREE.Object3D): number => { const g = new THREE.Group(); ironLantern(g, 0); g.position.y = up - 0.45; to.add(g); this.lanterns.push({ lamp: { x, y, up, color: LANTERN, strength: strength * 6, r: 0.25 }, hangs: g, on: true }); return this.lanterns.length - 1; };
    const nth = new Map<number, number>();
    for (let x = from + 2; x < blocks[blocks.length - 1].at[2] + 3; x += EACH) for (const [a, b] of spans(this.fight, x)) {
      if (b - a > 7.5 || ![-1, 1].every((d) => spans(this.fight, x + d).some((s) => s[0] === a && s[1] === b)) || blocks.some(({ at }) => x > at[0] - 0.7 && x < at[2] + 0.7 && at[1] < b && at[3] > a)) continue;
      const n = (nth.get(a) ?? 0) + 1; nth.set(a, n); // (every other one of each gallery has a lantern)
      for (const side of [-1, 1]) {
        const q = new Masonry(), y = side < 0 ? a + 0.12 : b - 0.12, post = new THREE.Group(), lean = (rnd() - 0.5) * 0.18;
        q.timber([lean, 0, 0], [0, 0, HIGH], BEAM, BEAM, [0, 1, 0], '#7b6550', rnd); q.timber([0, side * 0.3, HIGH + 0.1], [0, -side * STUB, HIGH + 0.1], BEAM, BEAM, [0, 0, 1], '#8d745a', rnd); q.timber([0, -side * 0.02, HIGH - 0.75], [0, -side * 0.62, HIGH], 0.18, 0.18, [1, 0, 0], '#6d5946', rnd);
        for (const m of q.meshes(mats)) post.add(m);
        post.position.set(x, 0, y); this.group.add(post);
        this.frames.push({ x, y, side, post, lamp: side < 0 && n % 2 ? hang(x + 0.35, y + 0.35, 1.95, 7, post) : -1, went: Infinity });
      }
    }
    // (in galleries that run up the screen, and in the wider rooms, on hooks at the wall, where no frame is)
    for (const r of this.fight.rooms!) if (r.to[0] - r.from[0] <= 7.5 && r.to[1] - r.from[1] > 12) for (let y = r.from[1] + 9; y < r.to[1] - 5; y += 11) { const g = new THREE.Group(); g.position.set(r.from[0] + 0.2, 0, y); this.group.add(g); hang(r.from[0] + 0.5, y, 2.1, 7, g); }
    for (const r of this.fight.rooms!) if (r.to[1] - r.from[1] > 7.5 && r.to[0] - r.from[0] > 7.5 && r.from[0] < blocks[blocks.length - 1].at[0]) for (const u of r.to[0] - r.from[0] > 16 ? [0.22, 0.6] : [0.5]) {
      const x = r.from[0] + (r.to[0] - r.from[0]) * u, g = new THREE.Group(); g.position.set(x, 0, r.from[1] + 0.3); this.group.add(g); hang(x, r.from[1] + 0.55, 2.2, 9, g);
    }
  }

  /** To where the track is lit by the place's lamps; past it, it lies in the day (outside). */
  private railsEnd(): number { return this.way.blocks[this.way.blocks.length - 1].at[2] + 9; }

  /** The carts' track, from the stope out towards the day, with sleepers gone here and there. */
  private rails(): void {
    const q = new Masonry(), rnd = dice('mine rails'), end = this.railsEnd(), { track } = this.way;
    for (let t = 0; t + 1 < track.length; t++) {
      const [ax, ay] = track[t], [bx, by] = track[t + 1], along = ay === by, a = along ? ax : ay, b = along ? Math.min(end, bx) : by, at = along ? ay : ax;
      const spot = (u: number, v: number, up: number): [number, number, number] => (along ? [u, at + v, up] : [at + v, u, up]);
      for (let u = a; u < b; u += 0.95) if (rnd() > 0.1) { const d = 0.16 * (rnd() - 0.5); q.timber(spot(u - d, -1.15, 0.05), spot(u + d, 1.15, 0.05), 0.3, 0.1, [0, 0, 1], rnd() > 0.5 ? '#6a5a4c' : '#5c5048', rnd); }
      for (const v of [-0.72, 0.72]) for (let u = a - 0.72; u < b; u += 6) { const u2 = Math.min(b + (t + 2 < track.length ? 0.72 : 0), u + 6) - 0.03; if (along) q.box('iron', u + 0.03, u2, at + v - 0.05, at + v + 0.05, 0.08, 0.17); else q.box('iron', at + v - 0.05, at + v + 0.05, u + 0.03, u2, 0.08, 0.17); }
    }
    for (const m of q.meshes(stuffs())) { m.castShadow = false; m.renderOrder = -2; this.group.add(m); } // before the glare at the mouth, which lies over it
  }

  /** Rock across the way: pale, in rows that lie on one another. The top of its middle goes first, so that a gap opens in it; the lowest row stays to the last, since nobody gets through till then. */
  private pile(stone: THREE.BufferGeometry): void {
    const c = new THREE.Color(), e = new THREE.Euler(), o = this.o;
    for (const { at: [x1, y1, x2, y2] } of this.way.blocks) {
      const at: THREE.Matrix4[] = [], goes: number[] = [], shade: number[] = [];
      for (let row = 0; row < 4; row++) for (let x = x1 + 0.35 + row * 0.28; x < x2 - row * 0.28; x += 0.82) for (let y = y1 + 0.35; y < y2 - 0.1; y += 0.84) {
        const h = (q: number): number => hash(x * 5.3 + row * 1.9, y * 3.7 + q), s = 1 + 0.45 * h(1);
        e.set(h(2) * 6, h(3) * 6, h(4) * 6); o.position.set(x + 0.3 * (h(5) - 0.5), 0.3 + row * 0.78, y + 0.3 * (h(6) - 0.5)); o.quaternion.setFromEuler(e); o.scale.set(s, s * 0.85, s); o.updateMatrix();
        at.push(o.matrix.clone()); goes.push(row ? 0.15 * row + 0.42 * (1 - Math.min(1, Math.abs(y - (y1 + y2) / 2) / ((y2 - y1) / 2))) + 0.13 * h(7) : 0.3 * h(7)); shade.push(0.8 + 0.4 * h(8));
      }
      const mesh = new THREE.InstancedMesh(stone, rock('#ffffff'), at.length); at.forEach((m, k) => { mesh.setMatrixAt(k, m); mesh.setColorAt(k, c.set('#74767e').multiplyScalar(shade[k])); });
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.raycast = () => {}; this.group.add(mesh); this.piles.push({ mesh, at, goes }); this.parts.push(MINE.parts);
    }
  }

  /** The holes in the wall and the floor that they come out of: broken planks, spilt earth, dark inside. */
  private burrows(): void {
    const mats = stuffs(), rnd = dice('mine burrows'), dark = new THREE.MeshBasicMaterial({ color: 0x020203 }), glow = glowSheet(), earth = rock('#3d3b44');
    for (const [x, y, dx, dy] of this.way.burrows) {
      const g = new THREE.Group(), q = new Masonry(), floor = !dx && !dy; g.position.set(x, 0, y); g.rotation.y = floor ? 0 : Math.atan2(-dx, -dy); this.group.add(g); // (into the wall is up the screen)
      const hole = new THREE.Mesh(floor ? new THREE.CircleGeometry(0.95, 18).rotateX(-Math.PI / 2) : arch(0.85, 1.75), dark); hole.position.set(0, floor ? 0.03 : 0, floor ? 0 : -0.42); hole.raycast = () => {}; g.add(hole);
      if (floor) for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.28 + rnd() * 0.8; q.timber([Math.cos(a) * 1.25, Math.sin(a) * 1.15, 0.1], [Math.cos(a + 0.9) * 1.3, Math.sin(a + 0.9) * 1.15, 0.12 + 0.3 * rnd()], 0.3, 0.1, [0, 0, 1], '#8d745a', rnd); }
      else { for (const s of [-1, 1]) q.timber([s * 0.98, 0.3, 0], [s * 0.85, 0.34, 1.9], 0.26, 0.2, [0, 1, 0], '#8d745a', rnd); q.timber([-1.25, 0.34, 1.85], [1.2, 0.36, 2.05], 0.3, 0.2, [0, 1, 0], '#9a8064', rnd); q.timber([0.5, 0.5, 0.05], [1.5, 1.1, 0.12], 0.26, 0.08, [0, 0, 1], '#8d745a', rnd); }
      for (const m of q.meshes(mats)) { if (!floor) m.position.z = -0.72; g.add(m); }
      for (let k = 0; k < 9; k++) { const s = 0.16 + 0.24 * rnd(), a = rnd() * 6.28, m = new THREE.Mesh(new THREE.DodecahedronGeometry(s), earth); m.position.set(floor ? Math.cos(a) * 1.3 : (rnd() - 0.5) * 2.6, s * 0.4, floor ? Math.sin(a) * 1.2 : 0.1 + 0.6 * rnd()); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; g.add(m); }
      const light = new THREE.Mesh(new THREE.PlaneGeometry(5, 5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glow, color: 0xff6428, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); light.position.set(0, 0.07, floor ? 0 : 0.3); light.renderOrder = 3; light.raycast = () => {}; g.add(light);
      const pos: number[] = []; for (const [ex, ez, up] of floor ? [[-0.35, 0, 0.12], [0.3, -0.25, 0.12], [0.1, 0.35, 0.12]] : [[-0.35, -0.38, 0.75], [0.3, -0.38, 1.05], [0.05, -0.38, 0.5]]) for (const s of [-1, 1]) pos.push(ex + s * 0.09, up, ez);
      const eyes = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)), new THREE.PointsMaterial({ color: 0xffd84a, size: 0.16 })); eyes.raycast = () => {}; g.add(eyes);
      this.holes.push({ glow: light, eyes: eyes as unknown as THREE.Mesh });
    }
  }

  lamps(w: World): readonly PlaceLamp[] {
    const last = this.way.blocks.length - 1, { whole } = mineBlock(w, last), [x1, y1, x2, y2] = this.way.blocks[last].at, out: PlaceLamp[] = this.lanterns.filter((l) => l.on && Math.abs(l.lamp.x - this.about) < SEEN).map((l) => l.lamp);
    // (the day stands outside; while rock is in the way its light comes through between the stones)
    out.push({ x: x2 + 13, y: (y1 + y2) / 2, up: 5, color: DAY, strength: 44, r: 1.8 });
    const open = Math.round((1 - whole) * 8) / 8;
    if (whole > 0 && open) for (const u of [0.25, 0.7]) out.push({ x: x1 - 0.5, y: y1 + (y2 - y1) * u, up: 2, color: DAY, strength: 4 + 22 * open, r: 0.3 });
    return out;
  }
  shut(w: World): readonly (readonly [number, number, number, number])[] {
    return this.way.blocks.flatMap(({ at: [x1, y1, x2, y2] }, k): [number, number, number, number][] => (mineBlock(w, k).whole > 0 ? [[x1 + 0.3, y1, x1 + 0.3, y2], [x2 - 0.3, y1, x2 - 0.3, y2]] : []));
  }

  frame({ w, now, dt, at, from, view, jolt }: PlaceFrame): void {
    const q = mineNow(w)!, [px, py] = from, o = this.o, b = w.bodies, way = this.way, over = !!challengeNow(w)?.over, jumped = !dt;
    let first = -Infinity;
    // (a little towards the eye, or all of their own front would count as before them)
    this.ghosts.forEach((m, s) => { let by = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && Math.hypot(b.x[i] - b.x[s], b.y[i] - b.y[s]) < 1.7) by++; m.visible = by >= CROWDS && b.kind[s] === KIND.wizard && !b.downed[s]; if (m.visible) m.position.set(at(s)[0] - px, NEARER * 0.8, at(s)[1] - py + NEARER * 0.6); });
    for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard) { const x = at(s)[0] - px; if (x > first) first = x; }
    const mine = view[0] - px, near = Math.max(0, mine - q.to);
    this.about = Math.round(mine / 12) * 12;

    // the roof
    const lump = q.begun ? Math.round((q.to - way.to) / MINE.lump) + 1 : 0, moves = q.since < FALLS + 0.4, whole = this.down !== lump;
    if (whole && !jumped && lump > this.down && this.down >= 0) { jolt?.(lump === 1 ? 0.75 : Math.max(0.05, 0.42 - near * 0.017)); this.dust.cloud(now, q.to, spans(this.fight, q.to - 1), 1); }
    if (whole || moves || this.moving) {
      // (only what can be in sight, the newest of it last)
      const newest = this.lumps[lump - 1], begin = this.lumps[sightOf(Math.max(0, lump - 1))]?.from ?? 0, end = newest?.to ?? 0;
      for (let i = whole ? begin : newest?.from ?? 0; i < end; i++) {
        const r = this.lie[i], t = i >= (newest?.from ?? 0) ? Math.max(0, Math.min(1, (q.since - r.late) / FALLS)) : 1;
        o.position.copy(r.at); o.position.y += ABOVE * (1 - t * t); o.quaternion.copy(r.turn); o.scale.copy(r.size); o.updateMatrix(); this.rocks.setMatrixAt(i - begin, o.matrix);
        if (whole) this.rocks.setColorAt(i - begin, this.tone.copy(ROCK).multiplyScalar(0.75 + 0.5 * hash(i, 3)));
      }
      if (whole && this.rocks.instanceColor) this.rocks.instanceColor.needsUpdate = true;
      const m = this.rocks.instanceMatrix; m.clearUpdateRanges(); if (!whole && newest) m.addUpdateRange((newest.from - begin) * 16, (end - newest.from) * 16);
      this.rocks.count = end - begin; m.needsUpdate = true; this.moving = moves;
    }
    this.down = lump;

    // the frames go once somebody is past them, and what hangs on them with them
    for (const f of this.frames) {
      const gone = q.begun && (f.x < first - PAST || f.x < q.to);
      if (!gone) f.went = Infinity; else if (f.went === Infinity) { f.went = jumped ? -99 : now + 0.25 * hash(f.x, f.side); if (!jumped) { this.dust.cloud(f.went, f.x, [[f.y - 0.8, f.y + 0.8]], 0.35); if (f.side < 0) jolt?.(0.1); } }
      const t = Math.max(0, Math.min(1, (now - f.went) / TOPPLES)), lean = q.begun && !gone && near < 14 ? 0.03 * Math.sin(now * 40 + f.x) * (1 - near / 14) : 0;
      // (it goes down along the wall, so that it lies in nobody's way)
      f.post.rotation.set(0, 0, lean + (hash(f.x, 5) > 0.5 ? -1 : 1) * 1.42 * t * t); f.post.position.y = -0.1 * t; f.post.visible = f.x > q.to - 1;
      if (f.lamp >= 0) this.lanterns[f.lamp].on = t < 0.6 && f.x > q.to + 1;
    }
    for (const l of this.lanterns) { const fixed = !this.frames.some((f) => f.lamp >= 0 && this.lanterns[f.lamp] === l); if (fixed) l.on = l.lamp.x > q.edge + 3; l.hangs.visible = fixed ? l.lamp.x > q.to : l.on; l.hangs.rotation.z = q.begun ? 0.25 * Math.sin(now * 5.2 + l.lamp.x) * Math.max(0.15, 1 - near / 22) : 0; }

    // what is in the way
    way.blocks.forEach(({ at: [x1, y1, x2, y2] }, k) => {
      const { whole: left, hit } = mineBlock(w, k), parts = Math.ceil(left * MINE.parts - 1e-9), p = this.piles[k], shakes = hit < 0.25 ? (1 - hit / 0.25) * 0.09 : 0;
      if (parts !== this.parts[k]) {
        if (!jumped && parts < this.parts[k]) { jolt?.(parts ? 0.22 : 0.5); this.dust.cloud(now, (x1 + x2) / 2, [[y1, y2]], parts ? 0.7 : 1.3); }
        this.parts[k] = parts;
        p.at.forEach((m, i) => p.mesh.setMatrixAt(i, left > 0 && p.goes[i] < (parts + 0.6) / (MINE.parts + 0.6) ? m : NOWHERE)); p.mesh.instanceMatrix.needsUpdate = true;
      }
      p.mesh.position.x = shakes * Math.sin(now * 75); p.mesh.visible = left > 0;
    });
    const last = mineBlock(w, way.blocks.length - 1).whole, open = last > 0 ? 1 - Math.ceil(last * MINE.parts - 1e-9) / MINE.parts : 1;
    this.rays.forEach((r, k) => { const on = (k * 3) % 7 < open * 8; r.material.opacity = on ? (0.16 + 0.3 * open) * (0.9 + 0.1 * Math.sin(now * 1.7 + k)) : 0; r.visible = on; r.position.x = last > 0 ? way.blocks[way.blocks.length - 1].at[0] : this.railsEnd() + 0.5; });

    // the holes, and eyes in the dark
    this.holes.forEach((h, k) => { const s = mineStirs(w, k); h.glow.material.opacity = s * (0.85 + 0.15 * Math.sin(now * 17 + k)); h.eyes.visible = (s > 0.05 || !q.begun) && way.burrows[k][0] > q.edge + 2; });
    let n = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) {
      const [x, y] = at(i), f = b.face[i] * 2 * Math.PI, r = b.r[i] / 0.3, up = 1.05 * r;
      for (const s of [-1, 1]) { o.position.set(x - px + Math.cos(f) * 0.3 * r - Math.sin(f) * s * 0.11 * r, up, y - py + Math.sin(f) * 0.3 * r + Math.cos(f) * s * 0.11 * r); o.quaternion.identity(); o.scale.setScalar(Math.min(1.8, r)); o.updateMatrix(); this.eyes.setMatrixAt(n++, o.matrix); }
    }
    this.eyes.count = n; this.eyes.instanceMatrix.needsUpdate = true;

    // single stones
    n = 0;
    o.quaternion.identity();
    for (const s of mineStones(w)) {
      const x = s.x - px, y = s.y - py, wide = MINE.stones.wide;
      o.rotation.set(0, 0, 0); o.position.set(x, 0.05, y); o.scale.set(wide, 1, wide); o.updateMatrix(); this.rings.setMatrixAt(n, o.matrix);
      o.scale.set(wide * (0.3 + 0.7 * s.t), 1, wide * (0.3 + 0.7 * s.t)); o.position.y = 0.04; o.updateMatrix(); this.shades.setMatrixAt(n, o.matrix);
      const t = Math.max(0, (s.t - 0.45) / 0.55); o.position.set(x, 0.4 + 11 * (1 - t * t), y); o.rotation.set(s.k + now * 3, s.k * 2, now * 2); o.scale.setScalar(1.1); o.updateMatrix(); this.single.setMatrixAt(n, o.matrix); n++;
    }
    for (const m of [this.rings, this.shades, this.single]) { m.count = n; m.instanceMatrix.needsUpdate = true; }

    // grit from the roof all the while, more of it the nearer it is, and the ground that won't be still
    if (q.begun && !over && !jumped) {
      if (near < 15 && now > this.trembled) { jolt?.(0.05 + 0.07 * (1 - near / 15)); this.trembled = now + 0.35 + 0.5 * hash(now, 2); }
      this.dust.grit(now, dt, mine, view[1] - py, Math.max(0.25, 1 - near / 26), (x, y) => inRooms(this.fight.rooms!, x, y));
    }
    if (jumped) { this.trembled = 0; this.dust.clear(); }
    this.dust.frame(now);
  }
}

const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);
const rock = (color: string): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true });
/** Where the floor is along x, from north to south. */
function spans(f: Challenge, x: number): [number, number][] {
  const ys = [...new Set(f.rooms!.flatMap((r) => [r.from[1], r.to[1]]))].sort((a, b) => a - b), out: [number, number][] = [];
  for (let k = 0; k + 1 < ys.length; k++) if (inRooms(f.rooms!, x, (ys[k] + ys[k + 1]) / 2)) { const last = out[out.length - 1]; if (last && last[1] === ys[k]) last[1] = ys[k + 1]; else out.push([ys[k], ys[k + 1]]); }
  return out;
}
/** An opening with a round head, `half` u to each side, upright and facing down the screen. */
function arch(half: number, high: number): THREE.BufferGeometry { const s = new THREE.Shape(); s.moveTo(-half, 0); s.lineTo(half, 0); s.lineTo(half, high - half); s.absarc(0, high - half, half, 0, Math.PI, false); s.lineTo(-half, 0); return new THREE.ShapeGeometry(s, 10); }
function glowSheet(): THREE.CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 64;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
