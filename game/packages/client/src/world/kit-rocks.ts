import * as THREE from 'three';
import type { Scree } from './kit-ground';
import { inLandRock, landName } from './land-look';
import { cliffStretches } from './kit-cliff';

/**
 * Painted rock on the pass, the chalk hills and, as cliffs and loose stones, the green country: along their low steps (kit-meadow-bank.ts outcrops and chalkSteps say where), as their cliffs and at their feet, and standing alone. Each stone is one of a few light models from Astra's
 * sheets (tools/kit/fit_rocks.py), the small ones laid into one mesh a tile. why: docs/decisions/code/2026-12-27-painted-rocks.md
 */
interface Rock { pos: number[]; nor: number[]; uv: number[]; idx: number[] }
/** A pebble is a light block, for the small stones that lie by the thousand; a land without any lays its blocks. */
export type RockKind = 'ledge' | 'broken' | 'crag' | 'pebble';
/** Each land's own rock: its shapes and its sheet. Chalk has no ledges; `river` is the green country's loose stones and `wood` what its cliffs are made of. */
const ROCKS: Record<string, { sets: Partial<Record<RockKind, Rock[]>>; mat: THREE.MeshStandardMaterial }> = {};
const here = () => ROCKS[landName()];
/** Fetch the shapes, once their picture is in (kit-render.ts loadKitArt). */
export async function loadRocks(land: 'pass' | 'chalk' | 'river' | 'wood', sheet?: THREE.Texture): Promise<void> {
  if (!sheet || ROCKS[land]) return;
  const { default: sets } = await (land === 'pass' ? import('../../../../content/generated/rocks.json') : land === 'chalk' ? import('../../../../content/generated/rocks-chalk.json') : land === 'wood' ? import('../../../../content/generated/rocks-wood.json') : import('../../../../content/generated/rocks-river.json'));
  ROCKS[land] = { sets, mat: inLandRock(new THREE.MeshStandardMaterial({ name: 'rocks', map: sheet, roughness: 0.92, metalness: 0, vertexColors: land === 'river' }), false, false, 'paint') };
}
/** The painted rock of the land being drawn; null on one that has none. */
export const rockMat = (): THREE.MeshStandardMaterial | null => here()?.mat ?? null;
/** What lies loose on its shores and under its earth steps: the land's own rock, or the green country's river stones. */
let country = false;
/** Whether the scene being built is open country with no rock of its own (kit-render.ts). The stones stay fetched from land to land, and the opening keeps its own. */
export const setCountry = (on: boolean): void => { country = on; };
const loose = () => here() ?? (country ? ROCKS.river : undefined);
/** What its cliffs are made of: the land's own rock, or the green country's mossy crags; null on any other, which keeps the cliff kit's run. */
const cliffs = () => here() ?? (country ? ROCKS.wood : undefined);
export const cliffMat = (): THREE.MeshStandardMaterial | null => cliffs()?.mat ?? null;
/** Whether the turf rolls out over the cliffs' tops here (kit-lip.ts LIP_OVER): the green country's. */
export const turfOver = (): boolean => !here() && !!cliffs();
export const looseMat = (): THREE.MeshStandardMaterial | null => loose()?.mat ?? null;

/** A stone's length against its radius, how far it may tip (rad), how much of its height is in the ground (a ledge: deep), how much taller a ledge and a block are made (a river's stone is round and lies low; what broke off a crag lies flat, and `half` of it in the ground), how much of a ledge's depth is left (it stands in a step, where nobody walks, and not out on the way), and the way broken rock lies (rad, and how far either side): split along one bedding, a hillside's blocks all lean alike. */
const LAY = { long: [2.1, 2.7], tip: 0.2, sink: 0.15, deep: 0.3, tall: 1.35, block: 1.3, round: 0.95, flat: 0.72, half: 0.42, thin: 0.62, grain: [0.38, 0.16] };
/** The way the pass's beds run on the ground (tools/wilds/finds.mjs FOLD, the slate ribs). */
export const BEDS = [Math.cos(LAY.grain[0]), -Math.sin(LAY.grain[0])] as const;
/** A stone in the water: how high its wet band stands over it and fades (u), and how dark that is; the moss on a round stone's top, as a tint. */
const WET = { up: 0.12, fade: 0.06, dark: 0.55, moss: [0.74, 0.86, 0.52] };
const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

/** The stones in one geometry (x and z in u, y by yOf); null while the shapes aren't in. */
export function rockGeometry(stones: readonly Scree[], kind: RockKind, yOf: (m: number) => number): THREE.BufferGeometry | null {
  const tip = kind === 'ledge' ? 0.05 : LAY.tip;
  const sets = (kind === 'broken' || kind === 'pebble' ? loose() : kind === 'crag' ? cliffs() : here())?.sets;
  if (!sets || !stones.length) return null;
  const all = kind === 'crag' ? sets.crag!.filter((r) => r.pos.every((v, k) => k % 3 !== 1 || v < 1)) : sets[kind] ?? sets.broken!, picks = stones.map((s) => all[Math.floor(hash(s.seed * 57.3, s.x * 0.17 + s.y * 0.31) * all.length)]);
  const n = picks.reduce((k, r) => k + r.pos.length / 3, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3).fill(1), idx: number[] = [];
  const m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), at = new THREE.Vector3(), v = new THREE.Vector3(), by = new THREE.Vector3();
  const block = kind === 'crag' ? LAY.flat : here() ? LAY.block : LAY.round, sink = kind === 'crag' ? LAY.half : LAY.sink;
  const each: number[] = [];   // (relief.ts moves a stone whole: where the next one's corners begin, and the spot it lies on)
  let o = 0;
  stones.forEach((s, i) => {
    const r = picks[i], h = (k: number) => hash(s.seed * 91.7 + k * 1.618, s.x * 0.13 + s.y * 0.07 + k * 1.3), size = s.r * (LAY.long[0] + (LAY.long[1] - LAY.long[0]) * h(0));
    let top = 0;
    for (let k = 1; k < r.pos.length; k += 3) top = Math.max(top, r.pos[k]);
    q.setFromEuler(e.set((h(1) - 0.5) * 2 * tip, kind === 'ledge' ? LAY.grain[0] + (h(2) - 0.5) * 2 * LAY.grain[1] : h(2) * Math.PI * 2, (h(3) - 0.5) * 2 * tip));
    m.compose(at.set(s.x, yOf(s.h) - (kind === 'ledge' ? LAY.deep : sink) * top * size * (kind === 'ledge' ? LAY.tall : block), s.y), q, kind === 'ledge' ? by.set(size, size * LAY.tall, size * LAY.thin) : by.set(size, size * block, size));
    for (const k of r.idx) idx.push(o + k);
    for (let k = 0; k < r.pos.length; k += 3, o++) {
      v.fromArray(r.pos, k).applyMatrix4(m).toArray(pos, o * 3);
      v.fromArray(r.nor, k).divide(by).normalize().applyQuaternion(q).toArray(nor, o * 3);
      if (!here()) {
        const mossy = Math.max(0, Math.min(1, (v.y - 0.45) * 2.5)) * Math.max(0, Math.min(1, 3 * hash(s.seed * 13.7, 5) - 1.2)), wet = s.wet === undefined ? 0 : 1 - Math.max(0, Math.min(1, (pos[o * 3 + 1] - yOf(s.wet) - WET.up) / WET.fade));
        for (let c = 0; c < 3; c++) col[o * 3 + c] = (1 + (WET.moss[c] - 1) * mossy) * (1 - WET.dark * wet);
      }
      uv[o * 2] = r.uv[(k / 3) * 2]; uv[o * 2 + 1] = r.uv[(k / 3) * 2 + 1];
    }
    each.push(o, s.x, yOf(s.h), s.y);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (!here()) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx); g.userData.each = each;
  g.computeBoundingSphere();
  return g;
}

/** What people stood up in open country and wedged with stones: the pieces, how many stones to a u of their foot's outline, and the stones' least and most size (u). */
export const PACKED = { what: /^dress\.(standing-stone|stone-doorway|wayside-shrine)$/, per: 1.3, r: [0.24, 0.72] };
/** The foot of a thing stood up there: its middle, its half sizes along and across, and how it is turned (u, kit.json's footprint); `open`: people walk through it. */
export interface Stood { x: number; y: number; h: number; a: number; b: number; rot: number; open?: boolean }

/** The stones it was wedged with, in twos and threes round its foot with bare stretches between, half under it. */
export function packing(feet: readonly Stood[]): Scree[] {
  const out: Scree[] = [];
  for (const f of feet) {
    const round = Math.PI * (f.a + f.b), n = Math.max(4, Math.round(round * PACKED.per)), c = Math.cos(f.rot), s = Math.sin(f.rot), from = hash(f.x, f.y) * 6.28;
    for (let i = 0; i < n; i++) {
      const q = hash(f.x + i * 3.1, f.y), heap = Math.floor((i / n) * 3), t = from + ((heap + 0.75 * hash(f.y + i, f.x + 2)) / 3) * 6.28, big = q * q, r = PACKED.r[0] + (PACKED.r[1] - PACKED.r[0]) * big * Math.min(1, f.a / 1.8), far = 1.08 + 0.3 * hash(i, f.x) * (1 - 0.6 * big);
      const u = Math.cos(t) * (f.a * far + r * 0.3), v = Math.sin(t) * (f.b * far + r * 0.3);
      if (f.open && Math.abs(u) - r * 1.3 < f.a * 0.6) continue;   // (nothing in a doorway)
      out.push({ x: f.x + u * c - v * s, y: f.y + u * s + v * c, h: f.h, r, seed: q });
    }
  }
  return out;
}

/** A crag's height against its painted shape's (least and most), how much of it is in the ground, how much of its ground's depth it fills at least, and up to where (of its height) what hangs over is brought down into the ground, or it hovers. */
const CRAG = { tall: [0.8, 1.2], sink: 0.1, fill: 1, foot: 0.4 };
/** A crag that stands alone, `w` by `d` u and about `H` tall, on its own middle, its beds lying as all the pass's do; null while the shapes aren't in. */
export function cragGeometry(seed: number, w: number, d: number, H: number): THREE.BufferGeometry | null {
  const all = here()?.sets.crag;
  if (!all?.length) return null;
  // (the last, a stack, is the narrow one)
  const r = all[w < d ? all.length - 1 - Math.floor(hash(seed, 3) * 2) : Math.floor(hash(seed, 3) * (all.length - 1))], g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(r.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(r.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(r.uv, 2));
  g.setIndex(r.idx); g.computeBoundingBox();
  const at = g.getAttribute('position'), way = g.getAttribute('normal'), under = new Set<string>(), key = (i: number) => `${at.getX(i)},${at.getY(i)},${at.getZ(i)}`, over = CRAG.foot * g.boundingBox!.max.y;
  for (let i = 0; i < at.count; i++) if (way.getY(i) < -0.25 && at.getY(i) < over) under.add(key(i));   // (by place: a corner is there once for each of its faces' ways)
  for (let i = 0; i < at.count; i++) if (under.has(key(i))) { at.setY(i, -over); way.setY(i, Math.max(0, way.getY(i))); }
  const long = Math.max(w, d * 0.8), tall = Math.min(CRAG.tall[1], Math.max(CRAG.tall[0], (H * (0.75 + 0.3 * hash(seed, 7))) / (g.boundingBox!.max.y * long)));
  // (as deep as the ground it takes up: a body is stopped by all of that, and in front of a thin stone it met nothing)
  g.scale(long, long * tall, Math.max(long, (CRAG.fill * d) / (g.boundingBox!.max.z - g.boundingBox!.min.z))); g.translate(0, -CRAG.sink * g.boundingBox!.max.y, 0);   // (its box is scaled with it)
  return g.rotateY(LAY.grain[0] + (hash(seed, 11) - 0.5) * 2 * LAY.grain[1]);
}

/** A cliff of crags: how far a stone is in the ground (u), how much its top goes over the turf's (share of the drop), how tall it is drawn against its shape (the usual, least and most), how much of a stone is clear of the next, how far it may stand out past the face's own front, and how much a stone varies in that (u), how far its back goes in under the turf, and how deep (u), how far it is turned (rad), how high one tier may be (u), and how far a run goes on past a bend, past the face's end (an inset one, beside stairs and ramps, less), and stops short of a deeper face (u). */
export const WALL = { sink: 0.6, top: [0.1, 0.26], tall: [1.15, 0.95, 1.6], step: 0.56, front: [0.15, 0.5], back: 1, under: 0.15, turn: 0.16, tier: 7, bend: 1.2, past: [1.6, 1.2], stop: 0.5 };
/** The green country's: their tops about as high as the turf that rolls over them (kit-lip.ts LIP_OVER), more of each stone clear of the next, and what is less than `brow` u out held under the turf, or thin shards of it stick up through the grass. */
export const WOOD_CLIFF = { ...WALL, top: [-0.02, 0.14], step: 0.62, front: [0.45, 0.5], brow: 0.7, stop: -0.4 };
/**
 * A cliff face: crags shoulder to shoulder along the line's straights (kit-cliff.ts cliffStretches), each whole and closed, so a bend is one
 * stone beside another and nothing is cut, squeezed or folded. `h`, `low`: its top and foot (u); `face`: how far its front is from the line (u); `lay`: how its stones lie, as WALL says. why: docs/decisions/code/2026-12-27-cliff-in-beds.md
 */
export function cragWall(pts: number[][], h: number, low: number, inset: boolean, face: number, stop: readonly [boolean, boolean] = [false, false], lay: { top: readonly number[]; tall: readonly number[]; step: number; front: readonly number[]; brow?: number; stop?: number; /** out in the open on a slope: a second row stands in the gaps of the first, and a stone past each open end, where the ground falls from the brink to the foot within a step or two */ open?: boolean } = WALL): THREE.BufferGeometry | null {
  const all = cliffs()?.sets.crag;
  if (!all?.length) return null;
  const tops = all.map((r) => r.pos.reduce((a, v, i) => (i % 3 === 1 ? Math.max(a, v) : a), 0)), deeps = all.map((r) => 2 * r.pos.reduce((a, v, i) => (i % 3 === 2 ? Math.max(a, v) : a), 0));
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], m = new THREE.Matrix4(), way = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const short = lay.stop ?? WALL.stop, slim = tops.indexOf(Math.max(...tops)), broad = tops.reduce((a, t, i) => (i !== slim && (a < 0 || t > tops[a]) ? i : a), -1);   // (the two that take the least room)
  const tiers = Math.max(1, Math.round((h - low) / WALL.tier)), rise = (h - low) / tiers, runs = cliffStretches(pts, inset);
  if (!runs.length && lay.open && pts.length > 3) runs.push(...cliffStretches(pts.slice(0, -1), inset));   // (a ring)
  for (const [i, [a, b]] of runs.entries()) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L;
    const from = i ? -WALL.bend : stop[0] ? short : -WALL.past[inset ? 1 : 0], to = L + (i < runs.length - 1 ? WALL.bend : stop[1] ? -short : WALL.past[inset ? 1 : 0]);
    const put = (k: number, w: number, H: number, mid: number, front: number, tier: number, turn: number): void => {
      // (the straight cuts the line's corners: where one sticks out, the floor's own side would show in front of the stone)
      if (lay.open) { let poke = 0; for (const [x, y] of pts) { const u = (x - a[0]) * dx + (y - a[1]) * dy, d = (y - a[1]) * dx - (x - a[0]) * dy; if (Math.abs(u - mid) < w / 2 + 0.6 && u > -1 && u < L + 1 && d < 1.5) poke = Math.max(poke, d); } front += poke; }
      const deep = front + WALL.back + 0.35 * tier, out = front - deep / 2;
      way.makeBasis(v.set(dx, 0, dy).clone(), up, new THREE.Vector3(-dy, 0, dx)).setPosition(a[0] + dx * mid - dy * out, low + tier * rise - WALL.sink, a[1] + dy * mid + dx * out);
      m.compose(v.set(0, 0, 0), q.setFromAxisAngle(up, (turn - 0.5) * 2 * WALL.turn), new THREE.Vector3(w, H / tops[k], deep / deeps[k])).premultiply(way);
      nm.getNormalMatrix(m);
      const o = pos.length / 3, s = all[k];
      for (const c of s.idx) idx.push(o + c);
      for (let c = 0; c < s.pos.length; c += 3) { v.fromArray(s.pos, c).applyMatrix4(m); pos.push(v.x, (v.z - a[1]) * dx - (v.x - a[0]) * dy < (lay.brow ?? 0) ? Math.min(v.y, h - WALL.under) : v.y, v.z); v.fromArray(s.nor, c).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); }
      for (const c of s.uv) uv.push(c);
    };
    for (let tier = 0; tier < tiers; tier++) {
      // (where the cliff goes over into a bank its last stone stands upright, a little past the line's end: a lying one runs out to nothing and leaves the bare side of the floor behind it)
      for (const [end, open] of [[0, !i && !stop[0]], [L, i === runs.length - 1 && !stop[1]]] as const) if (open && inset) {
        const r = (k: number) => hash(a[0] * 2.3 + end * 5.7 + k * 3.1 + tier * 13, a[1] * 1.9 - end - k), H = rise * (1.06 + 0.14 * r(1)) + WALL.sink;
        put(slim, H / (tops[slim] * lay.tall[1]), H, end + (end ? 0.55 : -0.55), face + lay.front[0] - 0.35 * tier, tier, r(2));
        if (lay.open) put(broad, H / (tops[broad] * lay.tall[1]), H * 0.9, end + (end ? 1.7 : -1.7), face + 0.2, tier, r(6));
      }
      // (at a bend, and where another face goes on, of another height: a stone over the joint)
      if (lay.open) for (const [end, on] of [[0, !i && stop[0]], [L, i < runs.length - 1 || stop[1]]] as const) if (on) put(broad, (rise + WALL.sink) / (tops[broad] * lay.tall[1]), (rise + WALL.sink) * 1.02, end, face + 0.3, tier, hash(a[0] + end, a[1] - tier));
      for (let t = from, n = 0, had = -1, done = -Infinity; !n || (done < to - 0.4 && n < 200); n++) {
        const r = (k: number) => hash(a[0] * 1.3 + n * 7.1 + k * 3.3 + tier * 17, a[1] * 1.7 + n * 2.9 - k), H = rise * (1 + lay.top[0] + (lay.top[1] - lay.top[0]) * r(1)) + WALL.sink, left = to - t;
        // (a shape that fits what is left of the straight, or the slimmest)
        const wide = tops.map((top) => H / (top * lay.tall[0])), fits = wide.map((_, k) => k).filter((k) => wide[k] * 0.62 <= left && tops[k] < 1 && k !== had), k = fits.length ? fits[Math.floor(r(2) * fits.length)] : had === slim ? broad : slim;
        const w = Math.min(H / (tops[k] * lay.tall[1]), Math.max(H / (tops[k] * lay.tall[2]), Math.min(wide[k], left))), front = face + lay.front[0] - lay.front[1] * r(3) - 0.35 * tier;
        const mid = w > to - from ? (from + to) / 2 : Math.min(t + w / 2, to - w / 2);
        put(k, w, H, mid, front, tier, r(4));
        if (lay.open && mid + w * lay.step / 2 < to) put(broad, H / (tops[broad] * lay.tall[1]), H * 0.98, mid + w * lay.step / 2, face + 0.12, tier, r(5));
        had = k; done = Math.max(done, mid + w / 2); t += w * lay.step;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}
