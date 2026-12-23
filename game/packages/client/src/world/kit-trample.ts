/**
 * What feet that ran through a flower bed left behind, for the kit renderer (kit-render.ts): the compiler's
 * `ground.trample` (tools/kit/compile.py tramples, from a scene's `trample` object). Crushed blooms, loose petals, stalks and clods
 * lie scattered about its line, on a bed's dark earth if it has `soil`, and `prints` lines of small bare feet run along it to its last point, all of it thinning out on the way.
 * Flat shapes in one mesh a run, with a tone each, drawn in one shared material; seeded by the object's id, so a run lies the same every time.
 */
import * as THREE from 'three';

/** A ground.trample as compiled: pts [x u, y u, floor m], how wide it lies (u), its lines of prints, how much lies per u, and whether it lies on turned earth. */
export type TrampleRun = { pts: number[][]; w: number; prints: number; thick: number; soil?: boolean; src?: string };

const PETALS = [0xf2c230, 0xf6d95c, 0xe886a8, 0xf3b2c6, 0x9a63c9, 0xb98ae0, 0xf4ead6].map((h) => new THREE.Color(h));
const STALKS = [0x5d8a2c, 0x47701f, 0x7da03a].map((h) => new THREE.Color(h)), EARTH = [0x4a2f1c, 0x5b3b22, 0x3b2516].map((h) => new THREE.Color(h)), MUD = new THREE.Color(0x36220f);
/** u: a foot's length, how far apart its steps fall and its left from its right. The feet are drawn larger than a goblin's, or the game's camera loses them. */
const FOOT = 0.52, STEP = 0.95, APART = 0.2;

let shared: THREE.Material | null = null;
const material = (): THREE.Material => (shared ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }));

function stream(seed: string): () => number {
  let a = 2166136261;
  for (let i = 0; i < seed.length; i++) a = Math.imul(a ^ seed.charCodeAt(i), 16777619);
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function trampleMesh(run: TrampleRun, yOf: (m: number) => number): THREE.Mesh {
  const rnd = stream(run.src ?? 'trample'), P: number[] = [], C: number[] = [], pick = <T,>(of: readonly T[]): T => of[Math.floor(rnd() * of.length)];
  const legs = run.pts.slice(1).map((b, i) => ({ a: run.pts[i], b, l: Math.hypot(b[0] - run.pts[i][0], b[1] - run.pts[i][1]) })), total = legs.reduce((s, l) => s + l.l, 0);
  /** The point s u along and c u to the right of the line, the floor there and the way it runs. */
  const at = (s: number, c: number): { x: number; y: number; z: number; a: number } => {
    let k = 0;
    while (k < legs.length - 1 && s > legs[k].l) s -= legs[k++].l;
    const { a, b, l } = legs[k], u = Math.min(1, s / l), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    return { x: a[0] + (b[0] - a[0]) * u - dz * c, z: a[1] + (b[1] - a[1]) * u + dx * c, y: yOf(u < 0.5 ? a[2] : b[2]), a: Math.atan2(dz, dx) };
  };
  /** A flat shape: an oval of n corners, hl by hw, turned a, its middle raised by `dome`. */
  const oval = (x: number, y: number, z: number, hl: number, hw: number, a: number, n: number, col: THREE.Color, dome = 0, tilt = 0, vary = 0.28) => {
    const c = Math.cos(a), s = Math.sin(a), tone = 1 + (rnd() - 0.5) * vary;
    const rim = (k: number) => { const t = (k / n) * Math.PI * 2, p = Math.cos(t) * hl, q = Math.sin(t) * hw; return [x + p * c - q * s, y + tilt * (1 + Math.cos(t)) * 0.5, z + p * s + q * c]; };
    for (let k = 0; k < n; k++) {
      P.push(x, y + dome + tilt * 0.5, z, ...rim(k + 1), ...rim(k));
      for (let j = 0; j < 3; j++) { const m = tone * (j ? (dome ? 1 - vary : 0.9) : 1.05); C.push(col.r * m, col.g * m, col.b * m); }
    }
  };
  const bloom = (x: number, y: number, z: number, r: number) => {
    const col = pick(PETALS), a0 = rnd() * 7, whole = rnd() < 0.55 ? 5 : 3;
    for (let k = 0; k < whole; k++) { const a = a0 + (k * Math.PI * 2) / 5; oval(x + Math.cos(a) * r * 0.6, y, z + Math.sin(a) * r * 0.6, r * 0.55, r * 0.4, a, 6, col, 0.02, 0.05 * rnd()); }
    oval(x, y + 0.03, z, r * 0.24, r * 0.24, 0, 6, col.clone().lerp(EARTH[1], 0.45), 0.03);
  };
  // a dug bed's dark earth: patches lying over one another, closest together along the middle, so its edge comes out ragged
  if (run.soil) for (let k = 0, m = Math.round(total * run.w * 6); k < m; k++) {
    const { x, y, z } = at((-0.04 + 1.08 * rnd()) * total, (rnd() + rnd() - 1) * run.w * 0.42), r = 0.28 + rnd() * 0.34;
    oval(x, y + 0.012 + 0.012 * (k / m), z, r, r * (0.6 + rnd() * 0.3), rnd() * 7, 9, MUD.clone().lerp(EARTH[0], 0.3 + rnd() * 0.7), 0.02 + rnd() * 0.05, 0, 0.12);
  }
  const n = Math.round(total * run.thick);
  for (let k = 0; k < n; k++) {
    const u = rnd();
    if (run.prints && rnd() < u * 0.8) continue;   // along a way it thins out
    const { x, y, z } = at(u * total, (rnd() + rnd() + rnd() - 1.5) * run.w * 0.62), lift = y + 0.03 + rnd() * 0.02, a = rnd() * 7, what = rnd();
    if (what < 0.16) bloom(x, lift, z, 0.17 + rnd() * 0.12);
    else if (what < 0.52) oval(x, lift, z, 0.07 + rnd() * 0.06, 0.05 + rnd() * 0.03, a, 6, pick(PETALS), 0.01, 0.05 * rnd());
    else if (what < 0.72) { oval(x, lift, z, 0.22 + rnd() * 0.2, 0.025, a, 4, pick(STALKS)); oval(x + Math.cos(a) * 0.12, lift + 0.01, z + Math.sin(a) * 0.12, 0.15, 0.06, a + 0.7, 5, pick(STALKS), 0.02); }
    else { const r = 0.06 + rnd() * rnd() * 0.16; oval(x, y + 0.015, z, r * 1.2, r, a, 7, pick(EARTH), r * 0.75); }
  }
  for (let line = 0; line < run.prints; line++) {
    const mid = (line - (run.prints - 1) / 2) * (run.w * 0.6 / Math.max(1, run.prints - 1)), wander = rnd() * 7;
    for (let s = 0.6 + rnd() * STEP, k = 0; s < total; s += STEP * (0.85 + rnd() * 0.3), k++) {
      const dry = s / total, side = k % 2 ? 1 : -1;
      if (rnd() < 0.12 + dry * 0.55) continue;
      const q = at(s, mid + Math.sin(s * 0.7 + wander) * 0.3 + side * APART), a = q.a + side * 0.18 + (rnd() - 0.5) * 0.3, y = q.y + 0.025, c = Math.cos(a), d = Math.sin(a);
      const col = MUD.clone().lerp(EARTH[1], dry * 0.7);
      oval(q.x - c * FOOT * 0.12, y, q.z - d * FOOT * 0.12, FOOT * 0.36, FOOT * 0.15, a, 8, col);   // heel to ball, smeared a little back
      oval(q.x + c * FOOT * 0.16, y + 0.004, q.z + d * FOOT * 0.16, FOOT * 0.2, FOOT * 0.21, a, 8, col);
      for (let t = -1; t <= 1; t++) { const b = a + t * 0.42; oval(q.x + c * FOOT * 0.18 + Math.cos(b) * FOOT * 0.3, y + 0.004, q.z + d * FOOT * 0.18 + Math.sin(b) * FOOT * 0.3, FOOT * 0.17, FOOT * 0.055, b, 5, col); }   // long toes
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const m = new THREE.Mesh(g, material());
  m.name = 'trample'; m.receiveShadow = true;
  return m;
}
