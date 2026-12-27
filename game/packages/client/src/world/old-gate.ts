/**
 * The old gate that opens for whoever holds its stone (sim hold.ts), in squared blocks of the mountain's own rock: a round arch standing by itself,
 * with a groove all the way up one side, over and down the other, and the stone it is run from. kit-render.ts stands both in the land;
 * view3d/old-gate.ts hangs the doors and draws the light. Sizes in u, from the middle of the foot; its front is +z.
 */
import * as THREE from 'three';

/** Half the way through, how wide the inner blocks, the groove and the outer blocks are, where the arch springs from, and half how deep it is. */
export const OLD_GATE = { half: 1.9, inner: 0.5, groove: 0.4, outer: 0.72, spring: 2.1, deep: 0.62, sunk: 0.24 } as const;
/** The middle of the groove, from the arch's middle. */
export const GROOVE = OLD_GATE.half + OLD_GATE.inner + OLD_GATE.groove / 2;
/** The stone: how high, and the radius of its top. */
export const LIGHT_STONE = { high: 1.0, top: 0.78 } as const;

type Block = (h: () => number, x: number, y: number, z: number, cut?: number) => THREE.BufferGeometry;

/** The arch's blocks. `h` gives a number from 0 to 1 at each call. */
export function gateBlocks(h: () => number, block: Block): THREE.BufferGeometry[] {
  const G = OLD_GATE, out: THREE.BufferGeometry[] = [], m = new THREE.Matrix4();
  const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, turn = 0): void => { out.push(g.applyMatrix4(m.makeRotationZ(turn + (h() - 0.5) * 0.03)).translate(x, y, z)); };
  /** One course from r0 to r1: up one side, over, and down the other. */
  const course = (r0: number, r1: number, deep: number, tall: number, over: number, cut: number): void => {
    const r = (r0 + r1) / 2, wide = (r1 - r0) / 2;
    const rows = Math.round(G.spring / tall), each = G.spring / rows;
    for (const s of [-1, 1]) for (let k = 0; k < rows; k++) put(block(h, wide * (0.97 + 0.08 * h()), each / 2 - 0.015, deep * (0.95 + 0.09 * h()), cut), s * r, (k + 0.5) * each, 0);
    for (let k = 0; k < over; k++) { const a = ((k + 0.5) / over) * Math.PI, long = (Math.PI * r) / over / 2; put(block(h, long * 1.02, wide * (0.97 + 0.08 * h()), deep * (0.95 + 0.09 * h()), cut), Math.cos(a) * r, G.spring + Math.sin(a) * r, 0, a - Math.PI / 2); }
  };
  const a = G.half + G.inner, b = a + G.groove, c = b + G.outer;
  course(G.half, a, G.deep, 0.62, 9, 0.22);
  course(a - 0.06, b + 0.06, G.deep - G.sunk, 0.7, 11, 0.02);   // (the bottom of the groove)
  course(b, c, G.deep + 0.06, 0.7, 9, 0.24);
  put(block(h, 0.42, 0.62, G.deep + 0.16, 0.2), 0, G.spring + b + 0.6, 0);   // (the keystone, clear of the groove)
  for (const s of [-1, 1]) { put(block(h, 0.42, 0.2, G.deep + 0.2, 0.3), s * (b + G.outer / 2 + 0.09), 0.2, 0); put(block(h, 0.24, 0.16, G.deep + 0.1, 0.3), s * (G.half + G.inner / 2), 0.16, 0); }
  return out;
}

/** The stone: a drum of blocks under one round slab, on a wider foot. */
export function stoneBlocks(h: () => number, block: Block): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [], S = LIGHT_STONE;
  const round = (r: number, y0: number, y1: number, n: number, deep: number, off: number): void => { for (let k = 0; k < n; k++) { const a = ((k + off) / n) * Math.PI * 2; out.push(block(h, (Math.PI * r) / n - 0.012, (y1 - y0) / 2 - 0.01, deep, 0.24).translate(0, (y0 + y1) / 2, r - deep + (h() - 0.5) * 0.04).rotateY(a)); } };
  round(0.98, 0, 0.2, 9, 0.3, 0); round(0.8, 0.2, 0.52, 7, 0.26, 0.5); round(0.79, 0.52, 0.82, 7, 0.26, 0);
  const slab = (r: number, y0: number, y1: number): THREE.BufferGeometry => { const g = new THREE.CylinderGeometry(r - 0.05, r, y1 - y0, 20, 1).toNonIndexed(); g.deleteAttribute('uv'); return g.translate(0, (y0 + y1) / 2, 0); };
  out.push(slab(0.62, 0.1, 0.84), slab(S.top + 0.1, 0.8, S.high));
  return out;
}

/** The coffer: half its length and width, how high its walls are, and the thickness of its lid. */
export const COFFER = { long: 0.92, wide: 0.56, high: 0.62, lid: 0.2 } as const;
/** The coffer's four walls on a foot, and its floor. */
export function cofferBlocks(h: () => number, block: Block): THREE.BufferGeometry[] {
  const C = COFFER, t = 0.12, y = 0.12 + (C.high - 0.12) / 2, up = (C.high - 0.12) / 2;
  const out = [-1, 1].flatMap((s) => [block(h, C.long, up, t, 0.2).translate(0, y, s * (C.wide - t)), block(h, t, up, C.wide - 2 * t + 0.02, 0.2).translate(s * (C.long - t), y, 0)]);
  out.push(block(h, C.long + 0.1, 0.08, C.wide + 0.1, 0.3).translate(0, 0.08, 0));
  return out;
}
/** Its lid, lying on the walls' height with its middle at 0: a slab with sloped edges. */
export function cofferLid(): THREE.BufferGeometry {
  const C = COFFER, s = new THREE.Shape(), a = C.long + 0.02, b = C.wide + 0.02;
  s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: C.lid - 0.1, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 }).translate(0, 0, 0.05).rotateX(-Math.PI / 2);
  g.deleteAttribute('uv');
  return g;
}

/** One door leaf, from its hinge at x = 0 to the middle: `side` -1 is the left one. A worn line runs round it, and a ring is cut where the two meet. */
export function doorLeaf(side: number): THREE.BufferGeometry {
  const r = OLD_GATE.half + 0.04, wide = r - 0.03, s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(wide, 0); s.lineTo(wide, OLD_GATE.spring + r);
  for (let k = 1; k <= 10; k++) { const a = Math.PI / 2 + (k / 10) * (Math.PI / 2); s.lineTo(r + Math.cos(a) * r, OLD_GATE.spring + Math.sin(a) * r); }
  s.closePath();
  const ring = new THREE.Path(); ring.absarc(wide, 1.9, 0.62, Math.PI / 2, Math.PI * 1.5, false); ring.lineTo(wide, 1.9 - 0.44); ring.absarc(wide, 1.9, 0.44, Math.PI * 1.5, Math.PI / 2, true); ring.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 6 });
  const cut = new THREE.ExtrudeGeometry(new THREE.Shape(ring.getPoints(10)), { depth: 0.07, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, 0.2);
  const all = [g, cut].map((q) => { q.deleteAttribute('uv'); return q; }), pos = all.flatMap((q) => [...q.attributes.position.array]), leaf = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (side > 0) { leaf.scale(-1, 1, 1); const p = leaf.attributes.position; for (let k = 0; k < p.count; k += 3) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); p.setXYZ(k, p.getX(k + 1), p.getY(k + 1), p.getZ(k + 1)); p.setXYZ(k + 1, x, y, z); } }
  leaf.computeVertexNormals();
  return leaf;
}
