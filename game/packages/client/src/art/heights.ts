/**
 * Height in the drawing (docs/threads/height.md): the lift of the cursor's point above the flat ground, for a tiered
 * room (liftAtWorld, read by input.ts). The 3D view draws the heights itself.
 *
 * A room's tiers come from RoomDef.height (content/README.md, Height). A flat room has none, and nothing here changes it.
 */
import { CELL, type RoomDef } from '@wizard-sim/sim';

/** Art px per metre of height (a 1.8 m person is a 26 px wizard). */
const PX_PER_M = 14.5;

/** The characters of tiers 0 to 61 in the rows (packages/content/src/compile.mjs TIER_CHARS). */
export const TIER_CHARS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const STAIR = '/';

interface HeightMap {
  /** Cells across and down, and the room's size in world units. */
  gw: number; gh: number; w: number; h: number;
  /** Metres per cell, row by row. */
  m: Float32Array;
}

const maps = new WeakMap<object, HeightMap>();

/**
 * The room's heights per cell, or null for a flat room. A stair cell ('/') takes the height its neighbours settle it at
 * (relaxed until still), so a painted flight ramps from the tier below to the tier above.
 */
function heightMap(def: RoomDef): HeightMap | null {
  const hd = def.height;
  if (!hd) return null;
  let hm = maps.get(hd);
  if (hm) return hm;
  const gh = hd.rows.length, gw = hd.rows[0].length, m = new Float32Array(gw * gh);
  const stairs: number[] = [];
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const ch = hd.rows[y][x], k = y * gw + x;
    if (ch === STAIR) { stairs.push(k); continue; }
    m[k] = hd.metres[TIER_CHARS.indexOf(ch)] ?? 0;
  }
  // stairs: start each at the mean of the tiers about, then relax
  for (let it = 0; it < 400 && stairs.length; it++) {
    let moved = 0;
    for (const k of stairs) {
      const x = k % gw, y = (k - x) / gw;
      let s = 0, n = 0;
      if (x > 0) { s += m[k - 1]; n++; } if (x < gw - 1) { s += m[k + 1]; n++; }
      if (y > 0) { s += m[k - gw]; n++; } if (y < gh - 1) { s += m[k + gw]; n++; }
      const v = n ? s / n : 0;
      moved = Math.max(moved, Math.abs(v - m[k])); m[k] = v;
    }
    if (moved < 0.001) break;
  }
  hm = { gw, gh, w: def.w, h: def.h, m };
  maps.set(hd, hm);
  return hm;
}

/** Metres at a real world point (0 in a flat room or off the map). */
function zAt(def: RoomDef, x: number, y: number): number {
  const hm = heightMap(def);
  if (!hm) return 0;
  const cx = Math.floor((x + hm.w / 2) / CELL), cy = Math.floor((y + hm.h / 2) / CELL);
  if (cx < 0 || cy < 0 || cx >= hm.gw || cy >= hm.gh) return 0;
  return hm.m[cy * hm.gw + cx];
}

/** How many art px something standing at real world point (x, y) is drawn above the flat ground. */
export const liftAtWorld = (def: RoomDef, x: number, y: number): number => (def.height ? Math.round(zAt(def, x, y) * PX_PER_M) : 0);
