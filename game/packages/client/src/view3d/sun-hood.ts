/** A hood of the sun's cult that somebody has thrown off: it lies on the grass on its side, its opening to +z, fallen in and creased. */
import * as THREE from 'three';

/** Points round and from the opening to the tip; and the line from one to the other: how wide, how far back, u. */
const ROUND = 26, LINE = [[0.47, 0.34], [0.52, 0.3], [0.5, 0.2], [0.47, 0.04], [0.45, -0.16], [0.36, -0.36], [0.22, -0.5], [0.09, -0.62], [0.01, -0.66]] as const;
/** How high it still stands against how wide it is; how deep its creases go; how much darker it is inside; how thick the cloth, u; and the size of it all. */
const FALLEN = 0.62, CREASE = 0.13, INSIDE = 0.2, CLOTH = 0.035, SIZE = 0.82;

export function hoodCloth(): THREE.BufferGeometry {
  const at: number[] = [], col: number[] = [], index: number[] = [];
  for (const side of [0, 1]) LINE.forEach(([r, z], k) => {
    const v = k / (LINE.length - 1), q = side ? r - CLOTH : r;
    for (let n = 0; n < ROUND; n++) {
      const a = (n / ROUND) * Math.PI * 2, up = Math.sin(a);
      // creases run back from the opening and turn as they go; the top has sunk in behind the rim, and the tip has fallen to one side
      const crease = CREASE * Math.sin(v * 2) * (Math.sin(a * 5 + v * 5) + 0.6 * Math.sin(a * 9 - v * 8 + 1)), sunk = up > 0 ? 0.3 * up * up * Math.sin(Math.min(1, v * 1.6) * Math.PI) : 0;
      const w = Math.max(0, q) * (1 + crease), y = w * up * FALLEN * (1 - sunk);
      at.push(Math.cos(a) * w * 1.12 + 0.3 * v * v, Math.max(0.02 + 0.03 * side, y + 0.2 * (1 - 0.55 * v)), z + 0.05 * Math.sin(a * 3 + 1) * (1 - v));
      const c = side ? INSIDE : 0.86 + 1.5 * crease; col.push(c, c, c);
      if (k) { const m = (n + 1) % ROUND, base = side * LINE.length * ROUND + (k - 1) * ROUND, p = base + n, o = base + m; index.push(p, p + ROUND, o, o, p + ROUND, o + ROUND); }
    }
  });
  // the edge of the cloth, between its outside and its inside
  for (let n = 0; n < ROUND; n++) { const m = (n + 1) % ROUND, i = LINE.length * ROUND; index.push(n, m, i + n, m, i + m, i + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index); g.scale(SIZE, SIZE, SIZE); g.computeVertexNormals();
  return g;
}
