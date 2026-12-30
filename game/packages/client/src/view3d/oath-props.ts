/** The things the king's people carry, shaped in code (view3d/oath.ts, oath-army.ts, oath-slab.ts): a fork, a gravestone, the stone door of his barrow, and what the levy wears. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash } from './fx/math';

/** A fork: u long. */
export const LONG = 3.5;
/** A fork along +x, its butt in the origin. */
export function forkShape(): THREE.BufferGeometry {
  const pole = new THREE.CylinderGeometry(0.05, 0.06, LONG - 0.7, 6).rotateZ(-Math.PI / 2).translate((LONG - 0.7) / 2, 0, 0).toNonIndexed(), parts: THREE.BufferGeometry[] = [pole];
  parts.push(new THREE.BoxGeometry(0.09, 0.09, 0.62).translate(LONG - 0.7, 0, 0).toNonIndexed());
  for (const z of [-0.27, 0, 0.27]) parts.push(new THREE.ConeGeometry(0.05, 0.8, 5).rotateZ(-Math.PI / 2).translate(LONG - 0.3, 0, z).toNonIndexed());
  const wood = new THREE.Color('#7a5a3a'), iron = new THREE.Color('#5c6068');
  parts.forEach((g, i) => { const c = i ? iron : wood; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, q) => [c.r, c.g, c.b][q % 3]), 3)); });
  return mergeGeometries(parts)!;
}
/** The stone door: u wide, high and thick. The king's hands close round its edges (tools/sprites-3d/oath_moves.py `slab`). */
export const SLAB_SIZE = { wide: 2.94, high: 3.6, thick: 0.38 } as const;
/** A flat outline as a slab of stone from z0 to z1, its corners broken a little. */
function cut(points: readonly (readonly [number, number])[], z0: number, z1: number, bevel: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth: z1 - z0 - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1 }).translate(0, 0, z0 + bevel);
  return g.index ? g.toNonIndexed() : g;
}
interface Part { g: THREE.BufferGeometry; lit: number }
/** One old stone of these: each face a little lighter or darker than the next, and moss that thickens over `deep` u below `from`. */
function weathered(parts: readonly Part[], from: number, deep: number): THREE.BufferGeometry {
  const stone = new THREE.Color('#968c7b'), moss = new THREE.Color('#5c6b3d'), c = new THREE.Color();
  return mergeGeometries(parts.map(({ g, lit }) => {
    const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); q.computeVertexNormals();
    const at = q.attributes.position as THREE.BufferAttribute, rgb = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i) + at.getZ(i), y = at.getY(i), low = Math.max(0, Math.min(1, (from - y + 0.35 * Math.sin(x * 5.1) + 0.2 * hash(Math.floor(i / 3))) / deep));
      c.copy(stone).multiplyScalar(lit * (0.88 + 0.16 * hash(Math.floor(i / 3) * 1.3))).lerp(moss, low * 0.65); rgb[i * 3] = c.r; rgb[i * 3 + 1] = c.g; rgb[i * 3 + 2] = c.b;
    }
    q.setAttribute('color', new THREE.BufferAttribute(rgb, 3)); return q;
  }))!;
}
/** A gravestone, round at the top, its foot in the origin and its face to +x: a raised rim and a sword cut on either side, in vertex colours. */
export function stoneShape(): THREE.BufferGeometry {
  const w = 0.76, h = 1.7, z = 0.15, edge = (r: number, foot: number): [number, number][] => [[-r, foot], [r, foot], ...Array.from({ length: 9 }, (_, k): [number, number] => [Math.cos((k / 8) * Math.PI) * r, h + Math.sin((k / 8) * Math.PI) * r])];
  const rim = new THREE.Shape(edge(w - 0.06, 0.16).map(([x, y]) => new THREE.Vector2(x, y))); rim.holes.push(new THREE.Path(edge(w - 0.17, 0.27).reverse().map(([x, y]) => new THREE.Vector2(x, y))));
  const parts: Part[] = [{ g: cut(edge(w, 0), -z, z, 0.05), lit: 1 }, { g: new THREE.ExtrudeGeometry(rim, { depth: 0.05, bevelEnabled: false }).translate(0, 0, z - 0.01), lit: 1.15 },
    { g: cut([[0, 0.6], [0.09, 0.75], [0.09, 1.5], [0.3, 1.5], [0.3, 1.62], [0.07, 1.62], [0.07, 1.95], [-0.07, 1.95], [-0.07, 1.62], [-0.3, 1.62], [-0.3, 1.5], [-0.09, 1.5], [-0.09, 0.75]], z - 0.01, z + 0.05, 0.012), lit: 1.2 }];
  for (const { g, lit } of parts.slice(1)) parts.push({ g: g.clone().rotateY(Math.PI), lit });
  return weathered(parts, 0.55, 0.9).rotateY(Math.PI / 2);
}
/**
 * The door of his barrow, its middle in the origin: one weathered slab, with on either side a crown cut in it and his captains'
 * seven swords round that, their points inwards. In vertex colours: pale where it stands out, dark in the cuts, green and damp at its foot.
 */
export function doorShape(): THREE.BufferGeometry {
  const { wide, high, thick } = SLAB_SIZE, w = wide / 2, h = high / 2, z = thick / 2, parts: Part[] = [];
  const rough = (t: number, k: number): number => (hash(t * 7.3 + k) - 0.5) * 0.09, edge: [number, number][] = [];
  for (let k = 0; k < 7; k++) edge.push([w - 0.02 + rough(k, 1), -h + (high - 0.5) * (k / 6)]);
  for (let k = 0; k <= 6; k++) { const a = (k / 6) * Math.PI; edge.push([Math.cos(a) * (w - 0.3), h - 0.28 + Math.sin(a) * 0.26 + rough(k, 2)]); }
  for (let k = 6; k >= 0; k--) edge.push([-w + 0.02 + rough(k, 3), -h + (high - 0.5) * (k / 6)]);
  parts.push({ g: cut(edge, -z, z, 0.07), lit: 1 });
  // a raised rim round the picture, the crown in its middle, and the swords
  const ring = new THREE.Shape(); ring.absarc(0, 0, 1.2, 0, Math.PI * 2, false); const hole = new THREE.Path(); hole.absarc(0, 0, 1.08, 0, Math.PI * 2, true); ring.holes.push(hole);
  parts.push({ g: new THREE.ExtrudeGeometry(ring, { depth: 0.07, bevelEnabled: false, curveSegments: 20 }).translate(0, 0.2, z - 0.01), lit: 1.16 });
  parts.push({ g: cut([[-0.36, 0.02], [0.36, 0.02], [0.42, 0.46], [0.21, 0.26], [0, 0.54], [-0.21, 0.26], [-0.42, 0.46]], z - 0.01, z + 0.09, 0.02).translate(0, -0.06, 0), lit: 1.22 });
  for (let k = 0; k < 7; k++) {
    const a = Math.PI / 2 + ((k + 0.5) / 7) * Math.PI * 2, sword = cut([[0, 0.44], [0.055, 0.56], [0.055, 0.86], [0.16, 0.86], [0.16, 0.92], [0.04, 0.92], [0.04, 1.05], [-0.04, 1.05], [-0.04, 0.92], [-0.16, 0.92], [-0.16, 0.86], [-0.055, 0.86], [-0.055, 0.56]], z - 0.01, z + 0.07, 0.012);
    parts.push({ g: sword.rotateZ(a - Math.PI / 2).translate(0, 0.2, 0), lit: 1.18 });
  }
  for (const y of [-1.24, -1.42]) parts.push({ g: cut([[-w + 0.25, y - 0.045], [w - 0.25, y - 0.045], [w - 0.25, y + 0.045], [-w + 0.25, y + 0.045]], z - 0.01, z + 0.045, 0.01), lit: 1.08 });
  // (and the same on the inside, which is what the hollow sees while it leans there)
  for (const { g, lit } of parts.slice(1)) parts.push({ g: g.clone().rotateY(Math.PI), lit });
  return weathered(parts, -h * 0.35, 1.1);
}

/** A lathe of [radius, height] pairs in one colour, some of it lighter and some darker, its foot torn by `torn` u. */
function turned(points: readonly (readonly [number, number])[], colour: string, torn = 0, n = 14): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), n), at = g.attributes.position as THREE.BufferAttribute;
  for (let k = 0; k <= n; k++) at.setY(k * points.length, points[0][1] - torn * hash((k % n) * 2.7));
  return painted(g.toNonIndexed(), colour, 18);
}
/** In one colour, each `every` numbers of it a little lighter or darker than the next. */
function painted(q: THREE.BufferGeometry, colour: string, every: number): THREE.BufferGeometry {
  q.deleteAttribute('uv'); q.computeVertexNormals();
  const c = new THREE.Color(colour), rgb = new Float32Array(q.attributes.position.count * 3);
  for (let i = 0; i < rgb.length; i += 3) { const l = 0.8 + 0.35 * hash(Math.floor(i / every)); rgb[i] = c.r * l; rgb[i + 1] = c.g * l; rgb[i + 2] = c.b * l; }
  q.setAttribute('color', new THREE.BufferAttribute(rgb, 3)); return q;
}
/** An iron hat with a broad brim, on the head of a skeleton that stands in the origin and looks to +z. */
export const helmShape = (): THREE.BufferGeometry => turned([[0.44, 1.95], [0.44, 1.98], [0.33, 2.04], [0.33, 2.13], [0.27, 2.25], [0.14, 2.32], [0, 2.35]], '#4a4a50').scale(1, 1, 1.05).translate(0, 0, -0.07);
/** The crest on a drummer's hat, from its brow to down behind: red horsehair. */
export function crestShape(): THREE.BufferGeometry {
  const side = new THREE.Shape([[0.26, 2.2], [0.3, 2.42], [0.1, 2.68], [-0.2, 2.68], [-0.46, 2.46], [-0.66, 2.04], [-0.5, 2.06], [-0.3, 2.26], [0, 2.32]].map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(side, { depth: 0.11, bevelEnabled: false }).translate(0, 0, -0.055).rotateY(-Math.PI / 2);
  return painted(g.index ? g.toNonIndexed() : g, '#a8301f', 9);
}
/** A torn rag round the shoulders of that skeleton: white, for its wearer's own colour. */
export const ragShape = (): THREE.BufferGeometry => turned([[0.5, 1.12], [0.47, 1.3], [0.38, 1.46], [0.2, 1.56], [0.17, 1.62]], '#ffffff', 0.22).scale(1, 1, 0.62).translate(0, 0, -0.06);
