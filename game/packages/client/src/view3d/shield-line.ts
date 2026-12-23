/**
 * What the academy's shield rises from in the opening: a stone channel along its whole line, from the battery's east end
 * to the last pylon its crystal feeds and on past the next one, which stays dark, with pylons standing in it. Asleep, the channel is dark and each
 * pylon's two bronze arms lie flat beside a steel ball. As the glass reaches a pylon its arms rise and close round the
 * ball, which climbs between them and lights; as the glass goes, they fall open again.
 *
 * The channel follows the ground (stretchesOf): it stops at a gorge's lip and at a wall's face, and the glass alone
 * crosses. Each stretch is a few meshes, made once; the arms and lights are written again only while something changes.
 * why: code/2026-12-22-shield-line
 */
import * as T from 'three';
import type { BatterySite } from '@wizard-sim/sim';
import { clearEdgeGrass, tuftCards } from '../world/kit-ground';
import { canvasTex } from '../world/kit-lights';
import { PITCH } from './camera3d';
import { freeze } from './kit-batch';

/** Scene height at sim (x, y). */
type HeightAt = (x: number, y: number) => number;

/** u: ground under this is a gorge, which only the glass crosses; ground that changes this much is a wall. */
const GORGE = -4, STOREY = 1.5;
/** u the channel keeps from a gorge's lip, and from the edge of a wall it stands on top of (it ends inside the parapet). */
const LIP = 1.6, PARAPET = 0.1;
/** u the channel runs on past the pylon on a ravine's brink, under the pylon's own foot. */
const PAST = 1.5;
/** u: about how far apart the pylons stand, and the straps across the channel. */
const APART = 9.75, STRAP = 3.25;
/** u past the glass's end, where the last lit pylon stands, that the channel runs on, dark, in a room without the shield fight: to the next pylon. */
const BEYOND = 12;
/** Seconds a pylon takes to wake, and to fall asleep. */
const WAKE = 0.75, SLEEP = 1;
/** Seconds an arm let go by the goblins hauling on it takes to spring up and settle, and how far up that is. */
const SPRING = 0.9, HALF_UP = 0.42;
const sprung = (k: number): number => (k <= 0 ? 0 : HALF_UP * (1 - (1 - k) ** 2 * Math.cos(k * 14)));
/** The channel's half widths (u): the light's bed, the bronze lip, the stone; and the tops of the stone and the lip. */
const BED = 0.25, RIM = 0.34, EDGE = 0.72, STONE_H = 0.2, RIM_H = 0.23;

const col = (hex: number, k = 1) => { const c = new T.Color(hex); return [c.r * k, c.g * k, c.b * k] as const; };
type Rgb = readonly [number, number, number];
const GOLD = col(0xf4d68a, 1.15), BRONZE = col(0x4a4c34), DARK = col(0x14201f), STEEL = col(0x9a9ea0);
const STONES = [0xcbb28a, 0xc2a67d, 0xd3bd97, 0xb99d76].map((h) => col(h)), JOINT = col(0x6b5a44);
const ASLEEP = col(0x1a3c16), LIT: Rgb = [3.2, 3.1, 2.8];

/** Dark green enamel with its gilt line: painted (metalTex's lower half), so its colour here is white. */
const ENAMEL: Rgb = [1, 1, 1];

/** A steady pseudo-random number for the painting below. */
const dice = () => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
/** Soft spots of `ink` over a w x h patch from (0, y0), at up to `most` strength; they wrap from side to side. */
function blotch(x: CanvasRenderingContext2D, r: () => number, w: number, y0: number, h: number, n: number, size: number, ink: string, most: number): void {
  x.save(); x.beginPath(); x.rect(0, y0, w, h); x.clip();
  for (let i = 0; i < n; i++) {
    const cx = r() * w, cy = y0 + r() * h, q = size * (0.3 + r()), a = most * r();
    for (const d of [-w, 0, w]) {
      const g = x.createRadialGradient(cx + d, cy, 0, cx + d, cy, q);
      g.addColorStop(0, `rgba(${ink},${a})`); g.addColorStop(1, `rgba(${ink},0)`);
      x.fillStyle = g; x.fillRect(cx + d - q, cy - q, 2 * q, 2 * q);
    }
  }
  x.restore();
}
/** Old bronze, worn and greened (the upper half, tints the vertex colour), and the enamel with a thin gilt plait let into it (the lower). */
const metalTex = canvasTex(256, 512, (x) => {
  const r = dice();
  x.fillStyle = '#e8e0d4'; x.fillRect(0, 0, 512, 128);
  blotch(x, r, 512, 0, 128, 90, 26, '26,32,24', 0.5); blotch(x, r, 512, 0, 128, 40, 14, '86,116,84', 0.5); blotch(x, r, 512, 0, 128, 70, 9, '255,246,222', 0.4);
  const g = x.createLinearGradient(0, 128, 0, 256);
  g.addColorStop(0, '#16382a'); g.addColorStop(0.5, '#3c7a56'); g.addColorStop(1, '#16382a');
  x.fillStyle = g; x.fillRect(0, 128, 512, 128);
  blotch(x, r, 512, 128, 128, 60, 22, '6,18,18', 0.55); blotch(x, r, 512, 128, 128, 40, 12, '96,150,120', 0.3);
  x.strokeStyle = x.fillStyle = 'rgba(176,160,104,0.55)'; x.lineWidth = 2.5;
  for (const side of [-1, 1]) { x.beginPath(); for (let i = 0; i <= 256; i++) x.lineTo(i * 2, 192 + side * Math.sin((i / 32) * Math.PI * 2) * 15); x.stroke(); }
  for (let k = 0; k < 16; k++) { x.beginPath(); x.arc(16 + k * 32, 192, 3.4, 0, 7); x.fill(); }
  blotch(x, r, 512, 128, 128, 50, 10, '12,30,28', 0.8);
});
/** A halo that thins away to nothing, with no edge to it. */
const haloTex = canvasTex(64, 64, (x) => {
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 10; i++) g.addColorStop(i / 10, `rgba(255,255,255,${(Math.exp(-((i / 10) ** 2) * 5) - Math.exp(-5)) / (1 - Math.exp(-5))})`);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
});
/** The kerb stones' grain: speckle, pits and weather. */
const stoneTex = canvasTex(256, 256, (x) => {
  const r = dice();
  x.fillStyle = '#efe6d8'; x.fillRect(0, 0, 256, 256);
  blotch(x, r, 256, 0, 256, 60, 46, '120,92,62', 0.32); blotch(x, r, 256, 0, 256, 60, 20, '255,250,236', 0.5);
  for (let i = 0; i < 900; i++) { x.fillStyle = r() < 0.6 ? `rgba(84,62,40,${0.35 * r()})` : `rgba(255,252,240,${0.5 * r()})`; const q = 0.6 + r() * 2.2; x.fillRect(r() * 256, r() * 256, q, q); }
});
for (const t of [metalTex, stoneTex]) if (t) { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; }

const STONE = new T.MeshStandardMaterial({ vertexColors: true, map: stoneTex, roughness: 0.92 });
const METAL = new T.MeshStandardMaterial({ vertexColors: true, map: metalTex, metalness: 0.5, roughness: 0.42 });
/** The shade the stone throws on the ground at its foot. */
const SHADE = new T.MeshBasicMaterial({ color: 0x1a2410, map: haloTex, transparent: true, opacity: 0.75, depthWrite: false });
const LIGHT = new T.MeshBasicMaterial({ vertexColors: true });
/** The same in the effects' scene, where writing depth would cost every frame a copy of it (fx/stage.ts writesDepth). */
const BURN = new T.MeshBasicMaterial({ vertexColors: true, depthWrite: false });
const GLOW = new T.MeshBasicMaterial({ vertexColors: true, map: haloTex, transparent: true, blending: T.AdditiveBlending, depthWrite: false });

type V3 = readonly [number, number, number];

/** Triangles being gathered into one mesh. */
class Build {
  readonly p: number[] = []; readonly n: number[] = []; readonly c: number[] = []; readonly uv: number[] = [];
  vert(p: V3, n: V3, c: Rgb, u = 0, v = 0): void { this.p.push(...p); this.n.push(...n); this.c.push(...c); this.uv.push(u, v); }
  /** `metal`: painted from metalTex's halves; otherwise from the stone's grain. */
  constructor(private readonly metal = false) {}
  /** A flat quad, its corners counter-clockwise seen from outside; it runs from a to d, and across from a to b. */
  quad(a: V3, b: V3, c: V3, d: V3, color: Rgb): void {
    // (from its diagonals, so one with two corners together has a normal too)
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]) || 1;
    const m: V3 = [n[0] / l, n[1] / l, n[2] / l];
    const long = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]), wide = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const u0 = (a[0] + a[2]) * 0.3, u1 = u0 + long * 0.3, v0 = this.metal ? (color === ENAMEL ? 0.02 : 0.53) : (a[1] + a[2]) * 0.37 + a[0] * 0.713, v1 = v0 + (color === ENAMEL ? 0.46 : Math.min(this.metal ? 0.44 : 9, wide * 0.4));
    this.vert(a, m, color, u0, v0); this.vert(b, m, color, u0, v1); this.vert(c, m, color, u1, v1);
    this.vert(a, m, color, u0, v0); this.vert(c, m, color, u1, v1); this.vert(d, m, color, u1, v0);
  }
  /** A cross-section (z, height), from the north side over the top to the south, run from x0 to x1 and closed at both ends. */
  run(x0: number, x1: number, g: number, z: number, line: readonly (readonly [number, number])[], colors: readonly Rgb[]): void {
    for (let i = 0; i + 1 < line.length; i++) {
      const [z0, h0] = line[i], [z1, h1] = line[i + 1];
      this.quad([x0, g + h0, z + z0], [x0, g + h1, z + z1], [x1, g + h1, z + z1], [x1, g + h0, z + z0], colors[i % colors.length]);
    }
    for (let i = 1; i + 1 < line.length; i++) {
      const at = (x: number, k: number): V3 => [x, g + line[k][1], z + line[k][0]];
      this.quad(at(x0, 0), at(x0, i + 1), at(x0, i), at(x0, 0), colors[0]);
      this.quad(at(x1, 0), at(x1, i), at(x1, i + 1), at(x1, 0), colors[0]);
    }
  }
  /** A turned ring: (radius, height) from the outside in, `n` sides, coloured per band and side. */
  turn(x: number, g: number, z: number, line: readonly (readonly [number, number])[], n: number, color: (band: number, side: number) => Rgb): void {
    for (let b = 0; b + 1 < line.length; b++) for (let s = 0; s < n; s++) {
      const a0 = (s / n) * Math.PI * 2, a1 = ((s + 1) / n) * Math.PI * 2, [r0, h0] = line[b], [r1, h1] = line[b + 1];
      const at = (a: number, r: number, h: number): V3 => [x + Math.cos(a) * r, g + h, z + Math.sin(a) * r];
      this.quad(at(a0, r0, h0), at(a0, r1, h1), at(a1, r1, h1), at(a1, r0, h0), color(b, s));
    }
  }
  mesh(m: T.Material): T.Mesh {
    const g = new T.BufferGeometry(), f = (a: number[], k: number) => new T.BufferAttribute(new Float32Array(a), k);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('uv', f(this.uv, 2));
    return new T.Mesh(g, m);
  }
}

/** One storey of ground the channel runs along, between sim x a and b (a < b), and whether each end is free (not in a wall). */
interface Stretch { a: number; b: number; g: number; endA: boolean; endB: boolean }

/** The line from `x0` to `x1` cut where the ground steps: at gorges, and at walls. */
export function stretchesOf(x0: number, x1: number, y: number, heightAt: HeightAt): Stretch[] {
  const h = (x: number) => { const v = heightAt(x, y); return Number.isNaN(v) ? -Infinity : v; };
  const out: Stretch[] = [], cuts: number[] = [];
  const same = (p: number, q: number) => p === q || Math.abs(p - q) < STOREY;
  for (let x = x0; x < x1; x++) {
    let a = x, b = Math.min(x1, x + 1);
    const ga = h(a);
    if (same(ga, h(b))) continue;
    for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (same(ga, h(m))) a = m; else b = m; }
    cuts.push((a + b) / 2);
  }
  const ends = [x0, ...cuts, x1];
  for (let i = 0; i + 1 < ends.length; i++) {
    const g = h((ends[i] + ends[i + 1]) / 2);
    if (g <= GORGE) continue;
    /** How far back this end stops from the step beyond it; at the foot of a wall it runs into the face. */
    const inset = (k: number, beyond: number) => (k === 0 || k === ends.length - 1 ? 0 : beyond <= GORGE ? LIP : beyond < g ? PARAPET : 0);
    const west = i > 0 ? h(ends[i] - 0.5) : 0, east = i + 2 < ends.length ? h(ends[i + 1] + 0.5) : 0;
    const a = ends[i] + inset(i, west), b = ends[i + 1] - inset(i + 1, east);
    if (b - a > 1) out.push({ a, b, g, endA: i === 0 || west <= GORGE, endB: i + 2 === ends.length || east <= GORGE });
  }
  return out;
}

/** Where the pylons stand on a stretch: evenly, half a gap in from its ends. */
const evenly = (s: Stretch): number[] => { const n = Math.max(1, Math.round((s.b - s.a) / APART)), d = (s.b - s.a) / n; return Array.from({ length: n }, (_, i) => s.a + (i + 0.5) * d); };

const SIDES = 8, RINGS = 14;
/** The arm's section, as shares of its half width (in the shield's plane) and half depth: gilt edges round a dark panel. */
const SECTION: readonly (readonly [number, number])[] = [[-1, 0], [-0.76, 0.8], [0.76, 0.8], [1, 0], [0.76, -0.8], [-0.76, -0.8]];
const PANEL = [GOLD, ENAMEL, GOLD, GOLD, ENAMEL, GOLD];
/** A quad's corners as two triangles, for the east arm and, mirrored, the west one. */
const ARM_QUAD = [0, 1, 2, 0, 2, 3], ARM_QUAD_W = [0, 2, 1, 0, 3, 2];
const smooth = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

/** Numbers written in turn over a mesh's position (and normal, colour) as it moves. */
class Pen {
  private i: number;
  constructor(private readonly mesh: T.Mesh, at: number) { this.i = at; }
  put(x: number, y: number, z: number, nx = 0, ny = 0, nz = 0): void {
    const g = this.mesh.geometry.attributes;
    g.position.setXYZ(this.i, x, y, z); g.normal.setXYZ(this.i, nx, ny, nz); this.i++;
  }
}

interface Pylon { x: number; g: number; metal: T.Mesh; metalAt: number; light: T.Mesh; lightAt: number; glow: T.Mesh; glowAt: number; k: number; drawn: number; /** How far its west and east arm have sprung up since they were let go. */ spring: [number, number] }

/** Unit sphere's triangles, for the balls. */
const BALL = new T.SphereGeometry(1, 14, 8).toNonIndexed().attributes.position as T.BufferAttribute;
const BEAM = 6, BALL_R = 0.36, HINGE = 0.46;
/** Vertices of a pylon's lights: the lit ball, its beam and the cup's. */
const LIGHT_VERTS = BALL.count + BEAM * 6 + SIDES * 3;

/** The arm's middle line at wakefulness k: its lean from upright runs along it, so between flat and closed it unfurls. */
function spine(k: number): { x: number; y: number; lean: number }[] {
  const out = [], long = 2.45 + 1.75 * Math.min(1, Math.max(0, k)), d = long / RINGS;
  let x = HINGE, y = 0.42;
  for (let i = 0; i <= RINGS; i++) {
    const s = i / RINGS, lean = (1 - k) * (1.12 + 0.72 * s) + k * (0.6 - 1.28 * s);
    out.push({ x, y, lean });
    x += Math.sin(lean) * d; y += Math.cos(lean) * d;
  }
  return out;
}

/** Writes pylon p as it is at wakefulness `arms` (which overshoots a little) and light `lit`; `sprung`: how far its west and east arm stand up by themselves. */
function pose(p: Pylon, z: number, arms: number, lit: number, sprung: readonly [number, number] = [0, 0]): void {
  const m = new Pen(p.metal, p.metalAt);
  for (const side of [-1, 1]) {
    const line = spine(Math.max(arms, sprung[side < 0 ? 0 : 1]));
    const at = (i: number, j: number) => {
      const { x, y, lean } = line[i], s = i / RINGS, [u, v] = SECTION[j % SECTION.length];
      const wide = (0.11 + 0.4 * s * (1 - s)) * Math.min(1, (1 - s) * 1.9 + 0.02), deep = wide * 0.8;
      return { p: [p.x + side * (x + Math.cos(lean) * u * wide), p.g + y - Math.sin(lean) * u * wide, z + v * deep] as V3, lean };
    };
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SECTION.length; j++) {
      const [u0, v0] = SECTION[j], [u1, v1] = SECTION[(j + 1) % SECTION.length], nu = v1 - v0, nv = -(u1 - u0), l = Math.hypot(nu, nv);
      const q = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
      for (const t of side > 0 ? ARM_QUAD : ARM_QUAD_W) {
        const { p: c, lean } = q[t], out = -nu / l;
        m.put(c[0], c[1], c[2], side * Math.cos(lean) * out, -Math.sin(lean) * out, -nv / l);
      }
    }
  }
  const up = smooth(arms), by = p.g + 0.72 + 3.2 * up;
  for (let i = 0; i < BALL.count; i++) {
    const a = BALL.getX(i), b = BALL.getY(i), c = BALL.getZ(i), r = BALL_R * 0.97;
    m.put(p.x + a * r, by + b * r, z + c * r, a, b, c);
  }
  const l = new Pen(p.light, p.lightAt), r = BALL_R * 1.03 * smooth(lit * 1.4);
  for (let i = 0; i < BALL.count; i++) l.put(p.x + BALL.getX(i) * r, by + BALL.getY(i) * r, z + BALL.getZ(i) * r);
  // the beam from the cup up to the ball
  const w0 = 0.05 * lit, w1 = w0;
  for (let i = 0; i < BEAM; i++) {
    const a0 = (i / BEAM) * Math.PI * 2, a1 = ((i + 1) / BEAM) * Math.PI * 2, y0 = p.g + 0.5, y1 = by;
    const q = (a: number, w: number, y: number) => l.put(p.x + Math.cos(a) * w, y, z + Math.sin(a) * w);
    q(a0, w0, y0); q(a0, w1, y1); q(a1, w1, y1); q(a0, w0, y0); q(a1, w1, y1); q(a1, w0, y0);
  }
  for (let i = 0; i < SIDES; i++) {
    const a0 = (i / SIDES) * Math.PI * 2, a1 = ((i + 1) / SIDES) * Math.PI * 2, c = 0.33 * lit;
    l.put(p.x, p.g + 0.53, z); l.put(p.x + Math.cos(a1) * c, p.g + 0.53, z + Math.sin(a1) * c); l.put(p.x + Math.cos(a0) * c, p.g + 0.53, z + Math.sin(a0) * c);
  }
  // the halo faces the camera, which never turns
  const h = new Pen(p.glow, p.glowAt), s = 1.7 * lit, sy = Math.cos(PITCH) * s, sz = -Math.sin(PITCH) * s, near = 0.5;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) h.put(p.x + a * s, by + b * sy + Math.sin(PITCH) * near, z + b * sz + Math.cos(PITCH) * near);
}

/** A pylon's foot: a stone ring, and in it a bronze collar with its cup. */
function collar(stone: Build, metal: Build, x: number, g: number, z: number, seed: number): void {
  stone.turn(x, g, z, [[1.2, -0.3], [1.2, 0.24], [1.12, 0.31], [0.86, 0.31]], 32, (_, k) => STONES[(Math.floor(k / 4) * 7 + seed) % 4]);
  metal.turn(x, g, z, [[0.92, 0.2], [0.92, 0.37], [0.86, 0.41]], 28, () => GOLD);
  metal.turn(x, g, z, [[0.86, 0.41], [0.68, 0.5]], 28, (_, k) => (k % 7 === 3 ? GOLD : ENAMEL));
  metal.turn(x, g, z, [[0.68, 0.5], [0.66, 0.56], [0.57, 0.56], [0.55, 0.5]], 28, () => GOLD);
  metal.turn(x, g, z, [[0.55, 0.5], [0.36, 0.46]], 28, () => BRONZE);
  metal.turn(x, g, z, [[0.4, 0.46], [0.4, 0.57], [0.34, 0.57], [0.32, 0.5], [0, 0.48]], 20, (band) => (band === 3 ? DARK : GOLD));
}

/** A pylon's well, a small cousin of its foot: the same ring and collar with a lamp in the cup, `vessels` little cups standing round it, and a gilt channel `long` u along +x to the pylon. Its lights are the caller's (WELL_AT). */
export function wellMeshes(vessels: number, long: number): T.Mesh[] {
  const stone = new Build(), metal = new Build(true);
  collar(stone, metal, 0, 0, 0, 3);
  for (let n = 0; n < vessels; n++) {
    const [x, z] = vesselAt(n, vessels);
    metal.turn(x, 0.38, z, [[0.1, 0], [0.1, 0.12], [0.19, 0.24], [0.2, 0.36], [0.14, 0.36], [0.12, 0.26], [0, 0.24]], 12, (band) => (band === 1 || band === 2 ? ENAMEL : band > 4 ? DARK : GOLD));
  }
  for (const e of [-1, 1]) {
    const lip: [number, number][] = [[0.1, 0], [0.12, 0.13], [0.22, 0.13], [0.24, 0]];
    metal.run(1.15, long, 0, 0, e > 0 ? lip : lip.map(([p, q]) => [-p, q] as [number, number]).reverse(), [GOLD]);
  }
  return [stone.mesh(STONE), metal.mesh(METAL)].map((m) => { m.castShadow = m.receiveShadow = true; return m; });
}
/** The lamp's height and size in the well's cup, and the light's in each vessel, u. */
export const WELL_AT = { lamp: 0.72, lampR: 0.3, light: 0.74, lightR: 0.15 };
export const vesselAt = (n: number, of: number): [number, number] => { const a = ((n + 0.5) / of) * Math.PI * 2; return [Math.cos(a) * 0.99, Math.sin(a) * 0.99]; };

/** `scene` puts a sim point in the kit's scene; `heightAt` is the kit's ground under a sim point, NaN where there is none. */
/** `past`: the pylons beyond the glass's end that stay dark till the shield fight mends them, west to east (flamePylons), and where their channel ends. */
export function shieldLine(site: BatterySite, past: { at: readonly number[]; from: number } | undefined, scene: (x: number, y: number) => T.Vector3, heightAt: HeightAt) {
  const [left, right] = site.gate, y = site.wallY, end = site.end?.[0] ?? left;
  const o = scene(right, y), dx = o.x - right, z = o.z;
  // the effects' scene is in sim space, the kit's is moved
  const group = new T.Group(), fires = new T.Group(), pylons: Pylon[] = [];
  fires.name = 'shield-line.fires'; fires.position.set(-dx, 0, y - z);
  /** The channel's light: each vertex's sim x and full colour, dark west of the glass. */
  const beds: { a: number; b: number; mesh: T.Mesh; from: number; to: number; dark: Rgb; lit: Rgb }[] = [];
  const spans = Math.round((right - left) / APART), west = past?.from ?? end - BEYOND, dark = past?.at ?? [end - BEYOND + 1];
  const brink = site.brink;
  for (const whole of stretchesOf(west, right + 1, y, heightAt)) {
    // at a ravine the channel ends with the glass, just past the pylon on its brink
    const s = !brink ? whole : whole.b > brink[1] ? { ...whole, a: Math.max(whole.a, brink[1] - PAST) } : { ...whole, b: Math.min(whole.b, brink[0] + PAST) };
    const stone = new Build(), metal = new Build(true), bed = new Build(), light = new Build(), glow = new Build(), shade = new Build(), roots: number[] = [], fans: number[] = [], g = s.g;
    const main = s.b > right;
    // evenly from p to q, both ends included
    const upto = (p: number, q: number) => { const n = Math.max(1, Math.round((q - p) / APART)); return Array.from({ length: n + 1 }, (_, i) => p + (q - p) * i / n); };
    // (at a ravine a pylon stands on each brink, and the glass ends at it: battery-glass.ts)
    const at = main ? [...(brink && brink[1] > s.a ? upto(brink[1], left).slice(0, -1) : []), ...Array.from({ length: spans + 1 }, (_, i) => left + (right - left) * i / spans)]
      : s.a < end ? [...dark.filter((x) => x > s.a && x < s.b), ...(brink && brink[0] < s.b ? upto(end, brink[0]) : s.b >= end ? [end] : [])] : evenly(s);
    const rand = (i: number) => { const v = Math.sin(i * 127.1 + s.a * 3.7) * 43758.5; return v - Math.floor(v); };
    const { a, b } = s;
    // the kerbs, stone by stone, over a dark joint
    for (const side of [-1, 1]) {
      const sec = (gap: number): [number, number][] => { const l: [number, number][] = [[-EDGE + gap, -0.3], [-EDGE + gap, STONE_H - 0.06 - gap], [-EDGE + 0.07 + gap, STONE_H - gap], [-RIM, STONE_H - gap], [-RIM, 0]]; return side < 0 ? l : l.map(([p, q]) => [-p, q] as [number, number]).reverse(); };
      stone.run(a + dx, b + dx, g, z, sec(0.03), [JOINT]);
      for (let x = a, i = side * 50; x < b - 0.01; i++) {
        const long = 1.35 + rand(i) * 0.7, e = b - x - long < 0.7 ? b : x + long;
        stone.run(x + dx + 0.018, e + dx - 0.018, g + (rand(i + 9) - 0.5) * 0.02, z, sec(0), [STONES[Math.floor(rand(i + 5) * 4)]]);
        x = e;
      }
      const lip: [number, number][] = [[-RIM - 0.02, STONE_H - 0.05], [-RIM - 0.01, RIM_H], [-BED - 0.02, RIM_H], [-BED, 0.02]];
      metal.run(a + dx, b + dx, g, z, side < 0 ? lip : lip.map(([p, q]) => [-p, q] as [number, number]).reverse(), [GOLD, GOLD, BRONZE]);
    }
    // the ground at its foot: a soft shade, and grass standing up over the stone's edge in runs with gaps
    const foot = (x: number, zz: number, k: number) => {
      const v = rand(k), w = 0.5 + 0.45 * rand(k + 0.3);
      if (v < 0.2 || Math.sin(x * 0.9 + s.a) + Math.sin(x * 0.37 + zz) < -0.7) return;
      const row = rand(k + 0.6) < 0.4 ? 2 : Math.floor(rand(k + 0.7) * 2), sp = row * 4 + Math.floor(rand(k + 0.8) * 4);
      roots.push(x + dx, g, zz); fans.push(w, w * (0.6 + 0.45 * rand(k + 0.4)), rand(k + 0.9) > 0.5 ? sp : -sp - 0.0001);
    };
    for (const e of [-1, 1]) {
      const near = z + e * (EDGE - 0.08), far = z + e * (EDGE + 0.42), up: V3 = [0, 1, 0];
      for (const [x, q, v] of [[a, near, 0.5], [a, far, 0], [b, far, 0], [a, near, 0.5], [b, far, 0], [b, near, 0.5]] as const) shade.vert([x + dx, g + 0.03, q], up, ASLEEP, 0.5, v);
      for (let x = a + 0.2, k = e * 900; x < b - 0.2; x += 0.42, k++) if (at.every((p) => Math.abs(p - x) > 1.25)) foot(x + rand(k + 0.1) * 0.3, z + e * (EDGE + (e > 0 ? 0.14 : 0.02) + 0.14 * rand(k + 0.2)), k);
    }
    // straps across it, and a block at a free end
    const clear = (x: number) => at.every((p) => Math.abs(p - x) > 1.6);
    const strap = (x: number, w: number) => {
      const sec = (r: number, t: number): [number, number][] => [[-r, -0.1], [-r, t - 0.05], [-r + 0.06, t], [r - 0.06, t], [r, t - 0.05], [r, -0.1]];
      metal.run(x - w + dx, x + w + dx, g, z, sec(EDGE + 0.05, 0.27), [BRONZE]);
      for (const e of [-1, 1]) metal.run(x + e * w - 0.035 + dx, x + e * w + 0.035 + dx, g, z, sec(EDGE + 0.07, 0.3), [GOLD]);
      for (const e of [-1, 1]) metal.turn(x + dx, g + 0.25, z + e * 0.53, [[0.13, 0], [0.1, 0.07], [0, 0.09]], 8, () => GOLD);
    };
    const posts = [...(s.endA && a < at[0] - 2.2 ? [a] : []), ...at, ...(s.endB && b > at[at.length - 1] + 2.2 ? [b] : [])];
    for (let i = 0; i + 1 < posts.length; i++) { const n = Math.max(1, Math.round((posts[i + 1] - posts[i]) / STRAP)); for (let k = 1; k < n; k++) { const x = posts[i] + (posts[i + 1] - posts[i]) * k / n; if (clear(x)) strap(x, 0.15); } }
    if (s.endA && clear(a)) strap(a + 0.3, 0.3);
    if (s.endB && clear(b)) strap(b - 0.3, 0.3);
    // the light's bed, and its spill over the stone
    const step = 0.5, n = Math.ceil((b - a) / step);
    for (let i = 0; i < n; i++) {
      const x0 = a + (b - a) * i / n + dx, x1 = a + (b - a) * (i + 1) / n + dx, up: V3 = [0, 1, 0];
      const flat = (to: Build, r: number, hh: number, u: boolean) => { for (const [x, e] of [[x0, -1], [x0, 1], [x1, 1], [x0, -1], [x1, 1], [x1, -1]] as const) to.vert([x, g + hh, z + e * r], up, ASLEEP, 0.5, u ? 0.5 + e * 0.5 : 0); };
      flat(bed, BED, 0.09, false); flat(glow, 1.3, 0.31, true);
    }
    const glowBed = glow.p.length / 3;
    // the pylons: a stone ring, a bronze collar, and room for what moves
    const own: Omit<Pylon, 'spring' | 'metal' | 'light' | 'glow' | 'k' | 'drawn'>[] = [];
    for (const px of at) {
      const X = px + dx;
      for (let k = 0; k < 24; k++) {
        const a0 = (k / 24) * Math.PI * 2, a1 = ((k + 1) / 24) * Math.PI * 2, p = (q: number, t: number): V3 => [X + Math.cos(q) * t, g + 0.035, z + Math.sin(q) * t];
        for (const [q, v] of [[p(a0, 1.12), 0.5], [p(a1, 1.62), 0], [p(a0, 1.62), 0], [p(a0, 1.12), 0.5], [p(a1, 1.12), 0.5], [p(a1, 1.62), 0]] as const) shade.vert(q, [0, 1, 0], ASLEEP, 0.5, v);
        if (Math.abs(Math.sin(a0)) > 0.55) foot(px + Math.cos(a0) * 1.24, z + Math.sin(a0) * 1.32, px * 7 + k);
      }
      collar(stone, metal, X, g, z, Math.floor(px));
      for (const e of [-1, 1]) metal.run(X + e * HINGE - 0.13, X + e * HINGE + 0.13, g, z, [[-0.2, 0.4], [-0.2, 0.58], [-0.1, 0.68], [0.1, 0.68], [0.2, 0.58], [0.2, 0.4]], [BRONZE, GOLD]);
      own.push({ x: X, g, metalAt: metal.p.length / 3, lightAt: light.p.length / 3, glowAt: glow.p.length / 3 });
      for (let e = 0; e < 2; e++) for (let i = 0; i < RINGS; i++) for (let j = 0; j < SECTION.length; j++) {
        const c = i === 0 ? GOLD : PANEL[j], v = c === ENAMEL ? 0.02 : 0.55, w = c === ENAMEL ? 0.46 : 0.12;
        for (const q of e ? ARM_QUAD : ARM_QUAD_W) metal.vert([X, g, z], [0, 1, 0], c, ((i + (q > 1 ? 1 : 0)) / RINGS) * 0.75 + e * 0.31, v + (q === 1 || q === 2 ? w : 0));
      }
      for (let k = 0; k < BALL.count; k++) metal.vert([X, g, z], [0, 1, 0], STEEL, 0.5, 0.75);
      for (let k = 0; k < LIGHT_VERTS; k++) light.vert([X, g, z], [0, 1, 0], LIT);
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) glow.vert([X, g, z], [0, 1, 0], col(0xffd998, 1.7), u, v);
    }
    const ms = stone.mesh(STONE), mm = metal.mesh(METAL), mb = bed.mesh(LIGHT), ml = light.mesh(BURN), mg = glow.mesh(GLOW), md = shade.mesh(SHADE);
    // the stone lies too low to throw more than the shade painted at its foot
    mm.castShadow = ms.receiveShadow = mm.receiveShadow = true;
    for (const q of own) pylons.push({ ...q, metal: mm, light: ml, glow: mg, k: 0, drawn: -1, spring: [0, 0] });
    beds.push({ a, b, mesh: mb, from: 0, to: bed.p.length / 3, dark: ASLEEP, lit: LIT }, { a, b, mesh: mg, from: 0, to: glowBed, dark: [0, 0, 0], lit: col(0xffc870, 0.45) });
    // what moves stays inside these, so they are never measured again
    md.renderOrder = 2;
    mm.name = 'metal'; ml.name = 'burn';
    for (const m of [ms, mm, mb, md, ml, mg]) {
      m.geometry.boundingSphere = new T.Sphere(new T.Vector3((a + b) / 2 + dx, g + 2.3, z), (b - a) / 2 + 5);
      (m === ml || m === mg ? fires : group).add(m);
    }
    if (typeof document !== 'undefined' && roots.length) group.add(tuftCards(roots, fans));
  }
  // the map's own tufts would stand through the stone, and through the glass's foot at the gorge's lips
  clearEdgeGrass(west + dx, right + 1 + dx, z, EDGE + 0.3);
  group.updateMatrixWorld(true);
  freeze(group);
  fires.updateMatrixWorld(true);
  freeze(fires);

  let front = NaN, last = NaN;
  return {
    group,
    /** The orbs, beams and glow, for the effects' scene: there the colour grade leaves their white alone. */
    fires,
    /** The glass, or its light as the stopped wall tries for the cart (glass-try.ts), stands east of sim x `from` (Infinity: nowhere); `t` is the sim's clock (s); `freed`: the pylon by sim x whose arms goblins haul down, and which of them (west, east) have been let go. */
    update(from: number, t: number, freed?: { x: number; arms: readonly [boolean, boolean] }): void {
      const dt = t - last, jump = !(dt >= 0 && dt < 0.5);
      last = t;
      if (from !== front) for (const b of beds) {
        // (a stretch the front hasn't moved over keeps its colours)
        if (b.b < Math.min(from, front) || b.a > Math.max(from, front) + 1.6) continue;
        const x = b.mesh.geometry.attributes.position, c = b.mesh.geometry.attributes.color;
        for (let i = b.from; i < b.to; i++) {
          const past = x.getX(i) - dx - from, k = past <= 0 ? 0 : smooth(past / 1.6);
          c.setXYZ(i, b.dark[0] + (b.lit[0] - b.dark[0]) * k, b.dark[1] + (b.lit[1] - b.dark[1]) * k, b.dark[2] + (b.lit[2] - b.dark[2]) * k);
        }
        c.needsUpdate = true;
      }
      const touched = new Set<T.Mesh>();
      for (const p of pylons) {
        const on = p.x - dx >= from - 0.01;
        p.k = jump ? (on ? 1 : 0) : Math.max(0, Math.min(1, p.k + (on ? dt / WAKE : -dt / SLEEP)));
        const own = freed && Math.abs(p.x - dx - freed.x) < 1 ? freed.arms : undefined, was = p.spring[0] + p.spring[1];
        for (const e of [0, 1]) p.spring[e] = !own?.[e] ? 0 : jump ? 1 : Math.min(1, p.spring[e] + dt / SPRING);
        if (p.k === p.drawn && was === p.spring[0] + p.spring[1]) continue;
        p.drawn = p.k;
        // rising they swing a little past closed and settle; falling they drop
        const k = p.k, arms = on ? 1 - (1 - k) ** 3 * Math.cos(k * 4.4) : k * k;
        pose(p, z, arms, smooth((k - 0.25) / 0.6), [sprung(p.spring[0]), sprung(p.spring[1])]);
        touched.add(p.metal).add(p.light).add(p.glow);
      }
      for (const m of touched) { m.geometry.attributes.position.needsUpdate = true; m.geometry.attributes.normal.needsUpdate = true; }
      const lit = new Set<T.Object3D>();
      for (const p of pylons) if (p.k > 0) lit.add(p.light).add(p.glow);
      for (const b of beds) if (b.b > from) lit.add(b.mesh);
      for (const m of fires.children) m.visible = lit.has(m);
      front = from;
    },
    dispose(): void { for (const g of [group, fires]) { g.removeFromParent(); g.traverse((m) => { if (m instanceof T.Mesh) m.geometry.dispose(); }); } },
  };
}
