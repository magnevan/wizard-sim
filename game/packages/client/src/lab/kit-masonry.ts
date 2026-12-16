/**
 * Terrace retaining walls and parapets, built by rule for every plain section at once (kit-render.ts's edge pieces):
 * coursed limestone (the painted texture's courses, about 0.3 m, world-mapped so they run on across sections), a
 * battered plinth at the foot that grows with the wall, piers at intervals and at every turn, a dressed coping with a
 * drip under the balustrade, and weathering baked into the vertex colours: darker and mossy toward the foot in
 * wandering patches, rain streaks under the coping. Nothing repeats by the section (no plaques, no fixed models), so a
 * long run reads as one wall.
 *
 * Frame as kit-render's edgeFrame: x along the section (0..L, u), z out toward the lower side, y up (u); the face at
 * z = 0, the body behind it to z = -0.45.
 * why: code/2026-12-15-masonry-walls-by-rule
 */
import * as THREE from 'three';

const M = 1 / 0.6;   // u per metre
const yOf = (m: number) => m * M;

/**
 * What an end of a section is: 0 the run goes straight on, no pier; 1 straight on, a pier (half of it this side); 2 a
 * turn, a pier clasping it; 3 the run's end, a pier, the wall's end faces shown.
 */
export type PierEnd = 0 | 1 | 2 | 3;
/** body: the coursed face; dressed: copings and piers; foot: the plinth's darker, older blocks. */
export type MasonMats = { body: THREE.Material; dressed: THREE.Material; foot: THREE.Material };
/** The section in the world: its start (u) and direction, for the weathering's noise to run on across sections. */
export type Placed = { x: number; y: number; dx: number; dy: number };

/** Sizes, in metres unless named u. */
export const MASON = {
  pierHalf: 0.6,      // u: half a pier's width along the wall
  pierOut: 0.55,      // u: how far a pier stands out of the face, above its set-off
  pierFoot: 0.85,     // u: and at its foot
  plinthOut: 0.4,     // u: the plinth's foot out of the face
  copOut: 0.22,       // u: the coping's overhang
  cop: 0.32,          // m: the coping's height, from its underside to the floor's level
  proud: 0.05,        // m: how far the coping stands above the floor it caps
  every: 8,           // u: a pier on a straight run where the run's coordinate is a whole multiple of this
  minDrop: 1.0,       // m: lower walls get no piers
};

function vnoise(x: number, z: number): number {
  const h = (i: number, j: number) => { const t = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return t - Math.floor(t); };
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}
const MOSS = new THREE.Color(0x8aa058), DAMP = new THREE.Color(0x77756a);
/** A stable random number (0..1) for a block, from where it stands in the world and which block it is. */
const hash = (a: number, b: number, c = 0) => { const t = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return t - Math.floor(t); };
/** A block's own tone: a little lighter or darker, warmer or cooler than its neighbours. */
const blockTone = (r1: number, r2: number) => new THREE.Color(1, 1, 1).multiplyScalar(0.8 + 0.26 * r1).multiply(new THREE.Color(1 + 0.04 * (r2 - 0.5), 1, 1 - 0.06 * (r2 - 0.5)));

/** Quads with flat normals and a colour per corner, in the section's frame; one mesh per material. */
class Quads {
  p: number[] = []; n: number[] = []; c: number[] = [];
  /** Multiplied into the colour of every face added from now on (a block's own tone). */
  k = new THREE.Color(1, 1, 1);
  constructor(readonly tone: (x: number, y: number, z: number) => THREE.Color) {}
  /** a, b, c, d anticlockwise seen from outside. */
  quad(a: number[], b: number[], c: number[], d: number[]) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), C = new THREE.Vector3(...c), D = new THREE.Vector3(...d);
    const nrm = new THREE.Vector3().subVectors(C, A).cross(new THREE.Vector3().subVectors(D, B));
    if (nrm.lengthSq() < 1e-12) return;
    nrm.normalize();
    for (const v of [A, B, C, A, C, D]) {
      this.p.push(v.x, v.y, v.z); this.n.push(nrm.x, nrm.y, nrm.z);
      const t = this.tone(v.x, v.y, v.z).multiply(this.k); this.c.push(t.r, t.g, t.b);
    }
  }
  /** An extruded profile: points [z, y] round it (either way round; it is convex), from x0 to x1, its ends capped if asked. */
  prism(prof: number[][], x0: number, x1: number, cap0 = true, cap1 = true) {
    const cz = prof.reduce((t, p) => t + p[0], 0) / prof.length, cy = prof.reduce((t, p) => t + p[1], 0) / prof.length;
    const centre = new THREE.Vector3((x0 + x1) / 2, cy, cz);
    // each face wound so that its normal points away from the middle
    const out = (q: number[][]) => {
      const [A, B, C, D] = q.map((v) => new THREE.Vector3(v[0], v[1], v[2]));
      const n = new THREE.Vector3().subVectors(C, A).cross(new THREE.Vector3().subVectors(D, B));
      const mid = new THREE.Vector3().add(A).add(B).add(C).add(D).multiplyScalar(0.25).sub(centre);
      if (n.dot(mid) >= 0) this.quad(q[0], q[1], q[2], q[3]); else this.quad(q[3], q[2], q[1], q[0]);
    };
    for (let i = 0; i < prof.length; i++) {
      const [z0, y0] = prof[i], [z1, y1] = prof[(i + 1) % prof.length];
      out([[x0, y0, z0], [x0, y1, z1], [x1, y1, z1], [x1, y0, z0]]);
    }
    const fan = (x: number) => {
      const pts = prof.map(([z, y]) => [x, y, z]);
      for (let i = 1; i + 1 < pts.length; i++) {
        const q = [pts[0], pts[i], pts[i + 1]], [A, B, C] = q.map((v) => new THREE.Vector3(v[0], v[1], v[2]));
        const n = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A));
        if (n.x * (x - centre.x) >= 0) this.quad(q[0], q[1], q[2], q[2]); else this.quad(q[0], q[2], q[1], q[1]);
      }
    };
    if (cap0) fan(x0);
    if (cap1) fan(x1);
  }
  /** A box, x0..x1, y0..y1, z0..z1, its faces split every `step` u along x and at `rows` up the front (z1) face. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, rows: number[] = [], step = 0, end0 = true, end1 = true) {
    const ys = [y0, ...rows.filter((y) => y > y0 + 1e-3 && y < y1 - 1e-3), y1];
    const n = step > 0 ? Math.max(1, Math.ceil((x1 - x0) / step)) : 1, xs = Array.from({ length: n + 1 }, (_, k) => x0 + ((x1 - x0) * k) / n);
    for (let i = 0; i < n; i++) for (let j = 0; j + 1 < ys.length; j++) this.quad([xs[i], ys[j], z1], [xs[i + 1], ys[j], z1], [xs[i + 1], ys[j + 1], z1], [xs[i], ys[j + 1], z1]);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);   // top
    this.quad([x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z0]);   // back
    if (end0) this.quad([x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]);   // ends
    if (end1) this.quad([x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [x1, y0, z0]);
  }
  mesh(mat: THREE.Material): THREE.Mesh | null {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

/**
 * One section of a retaining wall (or a parapet's wall under its balustrade): from the lower floor `low` (m, footings
 * 0.4 u under it) up to the upper floor `h` (m). ends: a pier at the start and end vertex (PierEnd); free: the section
 * is a run's last, so its end faces show.
 */
export function masonWall(g: THREE.Group, L: number, h: number, low: number, ends: [PierEnd, PierEnd], mats: MasonMats, at: Placed) {
  const drop = h - low, base = yOf(low) - 0.4, top = yOf(h + MASON.proud), copBot = yOf(h + MASON.proud - MASON.cop);
  // the plinth: a battered foot, taller on a taller wall (a fifth of it, 0.45 to 1.2 m)
  const footM = Math.max(0.45, Math.min(1.2, drop * 0.2)), foot = yOf(low + footM);
  const W = (x: number, z: number) => [at.x + at.dx * x - at.dy * z, at.y + at.dy * x + at.dx * z];
  const tone = (x: number, y: number, z: number) => {
    const [wx, wz] = W(x, z), up = (y - yOf(low)) / M, below = (copBot - y) / M;
    const c = new THREE.Color(1, 1, 1).multiplyScalar(0.93 + 0.1 * vnoise(wx * 0.35 + wz * 0.35, y * 0.3));
    // toward the foot: darker, then damp and moss in patches that wander along the wall
    const k = Math.max(0, Math.min(1, up / 2.2)), f = 1 - k * k * (3 - 2 * k);
    const patch = vnoise(wx * 0.55 + wz * 0.55, y * 0.8);
    c.multiplyScalar(1 - 0.3 * f).lerp(DAMP, 0.35 * f).multiply(new THREE.Color(1, 1, 1).lerp(MOSS, Math.min(1, f * Math.max(0, patch * 2.2 - 0.2))));
    // rain streaks down from the coping's drip
    const s = Math.max(0, Math.min(1, (vnoise(wx * 0.9 + wz * 0.9, 7.3) - 0.55) / 0.25)) * Math.max(0, 1 - below / 2.2);
    if (below > 0) c.multiplyScalar(1 - 0.22 * s);
    return c;
  };
  const body = new Quads(tone), dressed = new Quads(tone), plinth = new Quads(tone);
  // rows up the face: close near the foot (the moss), then wider
  const rows: number[] = [];
  for (let y = foot; y < copBot; y += y - yOf(low) < yOf(2) ? 0.4 : 1.4) rows.push(y);
  const turn0 = ends[0] === 2, turn1 = ends[1] === 2, open0 = ends[0] === 3, open1 = ends[1] === 3;
  // the body, with its face gridded for the weathering (its ends hidden in its neighbours unless the run ends)
  body.box(0, L, base, copBot, -0.45, 0, rows, 0.5, open0, open1);
  // the plinth: battered from plinthOut at the ground to the face at its top, run past a turn so the corner closes
  const pO = MASON.plinthOut, px0 = turn0 ? -pO : 0, px1 = turn1 ? L + pO : L;
  // laid as two blocks a section, each its own tone, standing a hair in or out, its top arris chipped by its own amount
  const [sx, sz] = W(0, 0), split = L * (0.35 + 0.3 * hash(sx, sz, 1)), GAP = 0.012;
  for (const [b0, b1, i] of [[px0, split, 0], [split, px1, 1]] as number[][]) {
    const r = (c: number) => hash(sx, sz, 10 + i * 7 + c), pj = (r(0) - 0.5) * 0.07, ch = r(1) > 0.5 ? 0.03 + 0.1 * r(2) : 0.012;
    plinth.k = blockTone(r(3), r(4));
    plinth.prism([[-0.45, base], [pO + pj, base], [pO + pj, yOf(low) + 0.05], [0.06 + pj * 0.5, foot - 0.1 - ch], [-ch * 0.5, foot], [-0.45, foot]],
      b0 + (i === 1 || !open0 ? GAP : 0), b1 - (i === 0 || !open1 ? GAP : 0), true, true);
  }
  plinth.k = new THREE.Color(1, 1, 1);
  // the coping, with a drip, run past a turn
  const cO = MASON.copOut, cx0 = turn0 ? -cO : 0, cx1 = turn1 ? L + cO : L;
  dressed.prism([[-0.5, copBot], [0.04, copBot], [0.04, copBot + 0.07], [cO, copBot + 0.1], [cO, top - 0.04], [cO - 0.04, top], [-0.5, top]], cx0, cx1, open0, open1);
  // the piers: a stage with a battered foot, a sloped set-off, the shaft, a cap under the coping
  if (drop >= MASON.minDrop) for (const [kind, x] of [[ends[0], 0], [ends[1], L]] as [PierEnd, number][]) {
    if (!kind) continue;
    const hw = MASON.pierHalf, out = MASON.pierOut, fo = MASON.pierFoot, setY = Math.min(copBot - 0.6, foot + yOf(Math.min(1.4, drop * 0.3)));
    // this section's share of it: half on a straight run, past the vertex by its depth at a turn (so it clasps the corner)
    const a = x === 0 ? (kind >= 2 ? -fo - 0.02 : 0) : L - hw, b = x === 0 ? hw : (kind >= 2 ? L + fo + 0.02 : L);
    // laid in courses of dressed blocks, each a hair wider or narrower and its own tone, a hair proud or shy of the
    // face and its top arris chipped by its own amount; the set-off one sloped stone. A block's draw is keyed to the pier's
    // place in the world, so the halves either side of a straight run's pier agree.
    const [vx, vz] = W(x, 0), cap0 = x !== 0 || kind >= 2, cap1 = x === 0 || kind >= 2, GAP = 0.012;
    const courses: [number, number, boolean][] = [];
    const lay = (y0: number, y1: number) => { const n = Math.max(1, Math.round((y1 - y0) / 0.5)); for (let k = 0; k < n; k++) courses.push([y0 + ((y1 - y0) * k) / n, y0 + ((y1 - y0) * (k + 1)) / n, false]); };
    lay(base, setY); courses.push([setY, setY + 0.35, true]); lay(setY + 0.35, copBot);
    courses.forEach(([y0, y1, slope], k) => {
      const r = (c: number) => hash(vx, vz, 30 + k * 5 + c), pj = (r(0) - 0.5) * 0.05, ch = r(1) > 0.35 ? 0.04 + 0.12 * r(2) : 0.015;
      const longer = (r(5) - 0.5) * 0.05, ya = y0, yb = y1 - (k === courses.length - 1 ? 0 : GAP);
      const p = (y1 <= setY + 1e-6 ? fo : out) + pj;
      dressed.k = blockTone(r(3), r(4));
      const prof = slope ? [[-0.2, ya], [fo + pj, ya], [fo + pj, ya + 0.06], [out + pj, yb], [-0.2, yb]]
        : [[-0.2, ya], [p, ya], [p, yb - ch], [p - ch, yb], [-0.2, yb]];
      dressed.prism(prof, x === 0 ? a : a - longer, x === 0 ? b + longer : b, cap0, cap1);
    });
    // the coping steps out over the pier: one cap stone, its corners knocked
    const r = (c: number) => hash(vx, vz, 90 + c), ch = 0.03 + 0.06 * r(0);
    dressed.k = blockTone(r(1), r(2));
    dressed.prism([[0, copBot - 0.02], [out + 0.06, copBot - 0.02], [out + 0.1, copBot + 0.08], [out + 0.1, top - 0.04 - ch], [out + 0.06 - ch, top], [0, top]], a - 0.06, b + 0.06);
    dressed.k = new THREE.Color(1, 1, 1);
  }
  for (const [q, m] of [[body, mats.body], [dressed, mats.dressed], [plinth, mats.foot]] as [Quads, THREE.Material][]) { const mesh = q.mesh(m); if (mesh) { mesh.name = 'masonry'; g.add(mesh); } }
}
