/**
 * Kerb stones a step out from the walls of a dark town's houses, round their corners, with grass in the gutter between:
 * where they lie, and nothing else (kit-render.ts cuts each from the mountain's rock). Old, so some are gone, some have
 * sunk and none lies quite in line, and they leave the door and every trodden way open. Only to look at.
 * why: design/2026-12-28-the-dark-towns-street
 */
type P = readonly number[];
/** One stone: its middle (u), how it is turned (rad, along the wall), its half length and half width, and how far it stands out of the ground (u). */
export interface Kerb { x: number; y: number; turn: number; long: number; wide: number; up: number; seed: number }
/** u: from the wall to the stones' middle, a stone's least and most length, its width and height over the grass, the gap between two, and how far to each side of a door none lies. */
export const KERB = { out: 0.95, long: [0.62, 1.05], wide: 0.46, up: 0.2, gap: 0.05, door: 1.5 };

const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const off = (x: number, y: number, a: P, b: P): number => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };

const within = (x: number, y: number, pl: readonly P[]): boolean => pl.reduce((is, a, i) => { const b = pl[(i + 1) % pl.length]; return a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] ? !is : is; }, false);

/** The line `out` u round a wall's outline, its corners turned in an arc. */
function round(pl: readonly P[], out: number): [number, number][] {
  const n = pl.length, side = Math.sign(pl.reduce((s, a, i) => s + a[0] * pl[(i + 1) % n][1] - pl[(i + 1) % n][0] * a[1], 0)) || 1, line: [number, number][] = [];
  const way = (i: number): number => { const a = pl[(i + n) % n], b = pl[(i + 1) % n]; return Math.atan2(-(b[0] - a[0]) * side, (b[1] - a[1]) * side); };
  for (let i = 0; i < n; i++) {
    const from = way(i - 1 + n), turn = Math.atan2(Math.sin(way(i) - from), Math.cos(way(i) - from)), steps = turn * side > 0 ? 4 : 0;
    for (let k = 0; k <= steps; k++) { const w = from + (steps ? (turn * k) / steps : turn / 2), r = steps ? out : out / Math.cos(turn / 2); line.push([pl[i][0] + Math.cos(w) * r, pl[i][1] + Math.sin(w) * r]); }
  }
  line.push(line[0]);
  return line;
}

/** The kerb of one house: its volumes' outlines on the ground, its door's wall if it has one, and whether the ground at a point is free for a stone. */
export function kerbs(polys: readonly (readonly P[])[], front: readonly [P, P] | undefined, free: (x: number, y: number) => boolean): Kerb[] {
  const all: Kerb[] = [], door = front && [(front[0][0] + front[1][0]) / 2, (front[0][1] + front[1][1]) / 2];
  for (const [w, pl] of polys.entries()) {
    const line = round(pl, KERB.out);
    let i = 0, into = 0;
    /** Goes `by` u on along the line. */
    const on = (by: number): [number, number] | null => {
      for (into += by; i + 1 < line.length; i++) { const a = line[i], b = line[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (into <= L) return [a[0] + ((b[0] - a[0]) * into) / (L || 1), a[1] + ((b[1] - a[1]) * into) / (L || 1)]; into -= L; }
      return null;
    };
    for (let n = 0, a = on(0); a; n++) {
      const h = (k: number): number => hash(pl[0][0] + n * 3.7 + k * 1.3, pl[0][1] + w * 5.1 + k * 7.9), L = KERB.long[0] + (KERB.long[1] - KERB.long[0]) * h(1), b = on(L);
      if (!b) break;
      const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, far = Math.hypot(b[0] - a[0], b[1] - a[1]), wall = Math.atan2(b[1] - a[1], b[0] - a[0]);
      a = on(KERB.gap);
      // (gone in runs of two or three, seldom one by itself; none before the door, against another part of the house or on ground that isn't free)
      if (0.62 * hash(Math.floor(n / 3) + pl[0][0], pl[0][1] + 11) + 0.38 * h(2) > 0.78) continue;
      if (door && Math.hypot(x - door[0], y - door[1]) < KERB.door + KERB.out * 0.6) continue;
      if (polys.some((o, k) => k !== w && (within(x, y, o) || o.some((c, m) => off(x, y, c, o[(m + 1) % o.length]) < KERB.out * 0.8)))) continue;
      const nx = -Math.sin(wall), ny = Math.cos(wall), slip = (h(3) - 0.5) * 0.12;
      if (![[x, y], [x + nx * 0.25, y + ny * 0.25], [x - nx * 0.25, y - ny * 0.25]].every(([u, v]) => free(u, v))) continue;
      all.push({ x: x + nx * slip, y: y + ny * slip, turn: wall + (h(4) - 0.5) * 0.14, long: far / 2, wide: (KERB.wide / 2) * (0.85 + 0.3 * h(5)), up: KERB.up * (0.45 + 0.7 * h(6)), seed: h(7) });
    }
  }
  return all;
}
