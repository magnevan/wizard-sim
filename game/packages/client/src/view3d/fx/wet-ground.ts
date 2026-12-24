/**
 * Standing water and ice on the floor: the sim's water and ice cells (w.surf, by way of SurfGrid) drawn as ground that
 * is wet or frozen (wet-look.ts), one sheet for all of it. The cells' own squares never show: their values are spread
 * over their neighbours and the edge is drawn where they pass a half, roughened.
 *
 * The sim says only what a cell is and how long it has left. The view notes the sim time it first saw a cell wet or
 * frozen and the time that ended, so water spreads as it falls, dries from its edge in at its end, freezes
 * and melts over a moment, frost creeps in over the ice, and the ground stays dark for a while after. As with the fire
 * floor (fire-floor.ts), a note later than the clock is dropped, so a rewind draws right.
 */
import * as THREE from 'three';
import { CELL, MAX_SEATS, SURF, workAdd, type World } from '@wizard-sim/sim';
import { GroundDecal, type HeightAt, type Rect } from './decal';
import type { SurfGrid } from './from-sim';
import { placeWetLook, WET_LOOK, WET_LOOK_U } from './wet-look';

/** Seconds: water spreading as it lands, water and ice giving way to one another, the damp left behind, frost creeping in; ticks a cell takes to dry at its end. */
const SPREAD = 0.55, TURN = 0.4, DAMP = 5, CREEP = 5, DRY = 75;
/** The rain falling at once that the rings are drawn for. */
const RAINS = 8;

const LOOK = /* glsl */ `
uniform sampler2D uCells; uniform vec4 uSurfDims, uRain[${RAINS}]; uniform vec2 uSurfSize; uniform float uClock;
${WET_LOOK}
vec4 cells(vec2 xz) { return texture(uCells, (xz - uSurfDims.xy) / (uSurfDims.z * uSurfSize)); }
vec4 decal(vec3 wp) {
  vec2 p = wp.xz; wlSetup(p);
  vec4 g = 0.28 * cells(p) + 0.18 * (cells(p + vec2(0.42, 0.18)) + cells(p + vec2(-0.18, 0.42)) + cells(p + vec2(-0.42, -0.18)) + cells(p + vec2(0.18, -0.42)));
  if (g.b < 0.01) return vec4(0.0);
  float rain = 0.0;
  for (int i = 0; i < ${RAINS}; i++) if (uRain[i].z > 0.0) rain = max(rain, uRain[i].w * (1.0 - smoothstep(uRain[i].z - 0.3, uRain[i].z + 0.2, distance(p, uRain[i].xy))));
  return groundLook(wp, g.r, g.g, g.b, g.a / max(g.g, 0.01), rain);
}`;

/** One cell: when it was wetted and when that ended (Infinity: not yet), how much was left of it when last seen; the same for ice; when the ground began to darken. */
interface Note { w0: number; w1: number; w: number; i0: number; i1: number; i: number; d0: number }
const clamp = (v: number): number => Math.max(0, Math.min(1, v));
/** How dark the ground is at time t: it darkens only while something lies there, then fades from as dark as it got. */
const damp = (n: Note, t: number): number => { const end = Math.max(n.w1, n.i1); return clamp((Math.min(t, end) - n.d0) / SPREAD) * (end === Infinity ? 1 : clamp(1 - (t - end) / DAMP)); };

/** How far from the party (u) the sheet reaches at least where the floor is wet, and the grid (u) its box is snapped out to. */
const REACH = 64, SNAP = 4;
/**
 * The sheet's box: round the wet cells and no further than REACH from the party, so it is never the
 * whole floor (a sheet over a 746 x 466 u map is 2.8 million triangles a frame); null while nothing near is wet.
 * Snapped out, so a puddle drying at its edge doesn't rebuild the sheet each frame (a rebuild asks the ground's height
 * at every vertex).
 * why: code/2026-12-16-frame-cost-by-map-size
 */
export function puddleSheet(w: World, wet: Rect | null): Rect | null {
  if (!wet) return null;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s]) continue;
    x0 = Math.min(x0, w.bodies.x[s]); x1 = Math.max(x1, w.bodies.x[s]); z0 = Math.min(z0, w.bodies.y[s]); z1 = Math.max(z1, w.bodies.y[s]);
  }
  if (x1 < x0) return null;
  // the reach moves in steps of half itself, so a party walking through a wide wet floor rebuilds the sheet rarely
  const q = SNAP, R = REACH, h = R / 2, r: Rect = {
    x0: Math.max(Math.floor(wet.x0 / q) * q, Math.floor((x0 - R) / h) * h), z0: Math.max(Math.floor(wet.z0 / q) * q, Math.floor((z0 - R) / h) * h),
    x1: Math.min(Math.ceil(wet.x1 / q) * q, Math.ceil((x1 + R) / h) * h), z1: Math.min(Math.ceil(wet.z1 / q) * q, Math.ceil((z1 + R) / h) * h),
  };
  return r.x1 > r.x0 && r.z1 > r.z0 ? r : null;
}

export class WetGround {
  readonly decal: GroundDecal;
  private readonly notes = new Map<number, Note>();
  /** Per cell of the camera's window: r water, g ice, b damp, a frost over the ice (times g). */
  private cells: THREE.DataTexture | null = null;
  private blank = false;
  private lastT = -Infinity;
  private readonly rains = Array.from({ length: RAINS }, () => new THREE.Vector4());
  private readonly U: { uCells: THREE.IUniform<THREE.Texture | null> } & Record<string, THREE.IUniform>;

  /** `others`: ice cells that another effect draws (a weapon's frost). */
  constructor(private readonly grid: SurfGrid, heightAt: HeightAt, private readonly others: ReadonlySet<number> = new Set()) {
    this.U = { uCells: { value: null }, uSurfDims: { value: grid.dims }, uSurfSize: { value: grid.gridSize }, uClock: { value: 0 }, uRain: { value: this.rains }, ...WET_LOOK_U };
    this.decal = new GroundDecal({ look: LOOK, uniforms: this.U, order: -2, step: 0.5 }, heightAt);
  }

  /** Forget every cell (a lab drawing another world). */
  reset(): void { this.notes.clear(); this.blank = false; this.lastT = -Infinity; }

  /** Note what the floor's cells have become by sim time t (s); the grid must have been updated from the sim. */
  watch(w: World, t: number): void {
    // a cell the view finds after a gap (its first frame, a frozen shot, a jump) has lain there a while
    const from = t >= this.lastT && t - this.lastT <= 0.25 ? t : -1e9, s = w.surf;
    this.lastT = t;
    for (const [list, kind] of [[this.grid.water, SURF.water], [this.grid.ice, SURF.ice]] as const) for (const c of list) {
      if (kind === SURF.ice && this.others.has(c)) continue;
      let n = this.notes.get(c);
      if (!n) this.notes.set(c, n = { w0: Infinity, w1: -Infinity, w: 0, i0: Infinity, i1: -Infinity, i: 0, d0: from });
      else if (n.d0 > t || Math.max(n.w1, n.i1) !== Infinity) n.d0 = Math.min(t, t - damp(n, t) * SPREAD);   // wetted again: on from what is left
      const left = clamp(s.life[c] / DRY);
      if (kind === SURF.water) { if (n.w1 !== Infinity || n.w0 > t) { n.w0 = from; n.w1 = Infinity; } n.w = left; }
      else { if (n.i1 !== Infinity || n.i0 > t) { n.i0 = from; n.i1 = Infinity; } n.i = left; }
    }
    workAdd('wet ground cells', this.notes.size);
    for (const [c, n] of this.notes) {
      if (n.w0 === Infinity && this.others.has(c)) { this.notes.delete(c); continue; }
      if (n.w1 === Infinity && s.kind[c] !== SURF.water) n.w1 = t;
      if (n.i1 === Infinity && (s.kind[c] !== SURF.ice || this.others.has(c))) n.i1 = t;
      const end = Math.max(n.w1, n.i1);
      if (end !== Infinity && (t - end > DAMP || end > t + 0.5)) this.notes.delete(c);
    }
  }

  /** One frame at sim time t (s); `rain` the rain falling, as (x, z, radius, how hard 0..1). */
  update(w: World, t: number, rain: readonly (readonly [number, number, number, number])[]): void {
    this.watch(w, t);
    placeWetLook();
    this.rains.forEach((v, k) => (rain[k] ? v.set(...rain[k]) : v.set(0, 0, 0, 0)));
    const g = this.grid, gw = g.gridSize.x, gh = g.gridSize.y;
    this.U.uClock.value = t;
    if (!this.cells || this.cells.image.width !== gw || this.cells.image.height !== gh) {
      this.cells?.dispose();
      this.cells = new THREE.DataTexture(new Uint8Array(gw * gh * 4), gw, gh, THREE.RGBAFormat);
      this.cells.magFilter = this.cells.minFilter = THREE.LinearFilter;
      this.U.uCells.value = this.cells; this.blank = false;
    }
    if (!this.notes.size) { if (this.blank) { this.decal.cover(null); return; } this.blank = true; } else this.blank = false;
    const px = this.cells.image.data as Uint8Array;
    px.fill(0);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [world, n] of this.notes) {
      const c = g.localCell(world);
      if (c < 0) continue;
      const water = n.w * clamp((t - n.w0) / SPREAD) * (n.w1 === Infinity ? 1 : clamp(1 - (t - n.w1) / TURN));
      const ice = n.i * clamp((t - n.i0) / TURN) * (n.i1 === Infinity ? 1 : clamp(1 - (t - n.i1) / TURN));
      px[c * 4] = water * 255; px[c * 4 + 1] = ice * 255; px[c * 4 + 2] = damp(n, t) * 255; px[c * 4 + 3] = ice * clamp((t - n.i0) / CREEP) * 255;
      const x = c % gw, z = Math.floor(c / gw);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    }
    this.cells.needsUpdate = true;
    // two cells round them: the damp reaches past its cell
    const at = (o: number, k: number): number => o + k * CELL;
    this.decal.cover(puddleSheet(w, x1 < x0 ? null : { x0: at(g.dims.x, x0 - 2), z0: at(g.dims.y, z0 - 2), x1: at(g.dims.x, x1 + 3), z1: at(g.dims.y, z1 + 3) }));
  }

  dispose(): void { this.decal.dispose(); this.cells?.dispose(); }
}
