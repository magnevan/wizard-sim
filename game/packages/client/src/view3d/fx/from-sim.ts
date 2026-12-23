import { turretChannels } from './turret';
/**
 * What the effects read from the sim, in three's space: every effect and the stand-ins (standins.ts) read the sim through
 * here rather than deciding for themselves what a cast is. The sim's ground point (x, y) is three's (x, z), height is y
 * (world/kit-render.ts's convention, which the kit scene and the sim share once the scene feeds the sim).
 *
 * - `sprays()`: every channelling spray, with the sim's own shape (effects.ts channelTick: range and half-angle both grow
 *   per extra rune of its size; the channel's far end, cut short by a wall).
 * - `SurfGrid`: the sim's floor grid (w.surf) as textures: the visible grid for decals, and a list of the burning cells
 *   for the flames standing on them.
 * - The classifiers: which effect draws a cast, a burst, a zone or a missile (`isFireNova`, `isLifeSeed`, `rockKey`, ...),
 *   and what a mix carries (`selfDraws`, `burstLead`, `stoneExtra`, `placeExtra`, `carriedOf`, `streamExtraOf`, `specExtraOf`).
 *   why: code/2026-12-05-fx-sim-reads
 * - The shared walks: `inFlight` (a missile slot drawn this step), `liveZone` (a zone slot of a type with life left),
 *   `zoneKey` (a zone slot's key that changes when the slot is reused).
 */
import * as THREE from 'three';
import { CELL, EL, MAX_MISSILES, MAX_SEATS, MISSILE, MOD_ID, N_EL, PF, PHASE, SURF, ZONE, alive, compile, queueFromCounts, specOf, workAdd, type SimEvent, type SpellSpec, type World } from '@wizard-sim/sim';
import type { HeightAt } from './decal';
import { inDropXY, sprayDrop } from '../../spray-drop';


// The seat still holds Shield Force. Mirror effects.ts by compiling the remaining
// runes only for a matching blink on this step. Life carries the Area to the landing.
export function blinkArea(w: World, who: number, cast: SpellSpec | null) {
  if (cast?.shape !== 'blink' || cast.form !== EL.shield) return;
  const jump = w.events.find(e => e.kind === 'blink' && e.who === who);
  if (!jump) return;
  const rest = cast.counts.slice();
  rest[EL.shield - 1] = 0;
  if (!rest.some(Boolean)) return;
  const lands = rest[EL.life - 1] > 0;
  return { spec: compile(queueFromCounts(rest), 'area'), x: lands ? jump.x2 ?? jump.x : jump.x, y: lands ? jump.y2 ?? jump.y : jump.y };
}

/** Resolve only the burst at the Area centre, leaving other bursts on this tick alone. */
export function burstSpec(w: World, e: SimEvent, cast: SpellSpec): SpellSpec {
  const area = blinkArea(w, e.who, cast);
  return area && area.x === e.x && area.y === e.y && area.spec.look === e.look ? area.spec : cast;
}

/** Ticks a floor takes to fade at the end of its life (the last second). */
export const FLOOR_FADE = 60;

export type SprayKind = 'fire' | 'water' | 'cold' | 'scald';

export interface SprayIn {
  seat: number; kind: SprayKind;
  /** Seconds the channel has run. */
  age: number;
  /** Runes setting its size, 1..5. */
  n: number;
  /** The sim's raindrop (spray-drop.ts): its edges' half-angle (rad), range and bulb radius (u); reach: to where it
   * stops (a wall cuts it short). */
  half: number; range: number; rb: number; reach: number;
  /** The caster's middle (three's x, z) and the aim's angle (rad, from +x toward +z). */
  x: number; z: number; ang: number;
  /**
   * What the water hits, for its splash: SPLASH_SLOTS slots of [x, z, radius, distance from the caster] (three's x, z;
   * distance 0: empty). A body keeps the slot of its index (so a splash doesn't jump between bodies as others come and
   * go); the last slot is the wall that cuts the stream short, if one does.
   */
  hits: Float32Array;
  /** Fire's share of the Fire and Water runes (0..1): the Scalding spray's mix, hotter toward 1; 1 for Fire, 0 otherwise. */
  heat: number;
  /** How well it is fed, 0..1 (none: fully): a faltering lotus's flame thins and draws in with it (view3d/battery.ts). It is only the look. */
  fed?: number;
}

/** Slots in SprayIn.hits: bodies share all but the last by index, the last is the wall. */
export const SPLASH_SLOTS = 8;

export function sprayKind(spec: SpellSpec): SprayKind {
  const look = spec.look || spec.form;
  return spec.scald ? 'scald' : look === EL.fire ? 'fire' : look === EL.cold || look === EL.ice ? 'cold' : 'water';
}

/** Device slots follow seats and doubles, so simultaneous casts have distinct trails. */
export function sprays(w: World, devices = true): SprayIn[] {
  const s = w.seats, b = w.bodies, out: SprayIn[] = [];
  function add(seat: number, owner: number, spec: SpellSpec, age: number, x: number, y: number, ex: number, ey: number, ang: number) {
    if (spec.shape !== 'spray' || spec.heal) return;
    const kind = sprayKind(spec);
    const n = Math.max(1, Math.min(5, spec.sizeN || 1));
    const drop = sprayDrop(n), reach = Math.hypot(ex - x, ey - y);
    const fi = spec.counts[EL.fire - 1], wa = spec.counts[EL.water - 1];
    const heat = kind === 'scald' ? fi / Math.max(1, fi + wa) : kind === 'fire' ? 1 : 0;
    out.push({ seat, kind, age, n, ...drop, reach, x, z: y, ang, hits: sprayHits(w, owner, x, y, ang, drop.range, drop.rb, reach), heat });
  }
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!s.active[i] || s.phase[i] !== PHASE.channel) continue;
    add(i, i, specOf(w, i), s.chanTicks[i] / 60, b.x[i], b.y[i], s.chanEndX[i], s.chanEndY[i], Math.atan2(s.aimY[i], s.aimX[i]));
  }
  if (devices) for (const { slot, owner, spec, age, x, y, ex, ey } of turretChannels(w))
    add(slot, owner, spec, age, x, y, ex, ey, Math.atan2(ey - y, ex - x));
  return out;
}

/** SprayIn.hits for the spray of body `src` at (x, y) aimed at `ang`: the bodies inside its drop short of the wall, and the wall. */
function sprayHits(w: World, src: number, x: number, y: number, ang: number, range: number, rb: number, reach: number): Float32Array {
  const b = w.bodies, out = new Float32Array(SPLASH_SLOTS * 4), dx = Math.cos(ang), dy = Math.sin(ang);
  const walled = reach > 0.5 && reach < range - 0.25, near = new Float32Array(SPLASH_SLOTS - 1).fill(Infinity);
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i) || i === src) continue;
    const d = Math.hypot(b.x[i] - x, b.y[i] - y);
    if (d - b.r[i] > (walled ? reach : range) || !inDropXY(x, y, dx, dy, range, rb, b.x[i], b.y[i], b.r[i])) continue;
    // a body keeps the slot of its index; two in one slot: the nearer splashes
    const k = i % (SPLASH_SLOTS - 1);
    if (d >= near[k]) continue;
    near[k] = d; out.set([b.x[i], b.y[i], b.r[i], Math.max(0.05, d)], k * 4);
  }
  if (walled) out.set([x + dx * reach, y + dy * reach, 0.15, reach], (SPLASH_SLOTS - 1) * 4);
  return out;
}

/** Cells the burning-cell list holds at most (a 64 × 64 texture): about four five-rune Fire patches. */
export const MAX_BURNING = 4096;

export interface FloorWindow { x: number; z: number; width: number; height: number }

/** Project the corners onto the local floor. Pad for slopes, camera shake, decal edges and firelight.
 * Snap the centre, not the edges, so panning doesn't keep resizing the textures. */
export function floorWindow(w: World, cam?: THREE.PerspectiveCamera, ground = 0): FloorWindow {
  const d = w.dims;
  if (!cam) return { x: 0, z: 0, width: d.gw, height: d.gh }; // offline lab
  const p = new THREE.Vector3(), eye = cam.position;
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const u of [-1, 1]) for (const v of [-1, 1]) {
    p.set(u, v, 1).unproject(cam).sub(eye);
    const t = p.y < 0 ? Math.min(1, Math.max(0, (ground - eye.y) / p.y)) : 1;
    const x = eye.x + p.x * t, z = eye.z + p.z * t;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, z); bottom = Math.max(bottom, z);
  }
  const snap = 8, pad = 10 / CELL;
  const size = (span: number) => Math.ceil((span / CELL + 2 * pad) / snap) * snap;
  const width = Math.min(d.gw, size(right - left)), height = Math.min(d.gh, size(bottom - top));
  const start = (centre: number, n: number, limit: number) =>
    Math.max(0, Math.min(limit - n, Math.round((centre / CELL - n / 2) / snap) * snap));
  return { x: start((left + right + d.w) / 2, width, d.gw), z: start((top + bottom + d.h) / 2, height, d.gh), width, height };
}

export class SurfGrid {
  /** The camera window, one texel a cell, linear filtered: r fire, g its life left (0..1 over its last second), b its heat (Fire runes / 5), a water (its puddle, 0..1 over its last second: water.ts). */
  grid: THREE.DataTexture | null = null;
  /** The burning cells, packed from texel 0: (cell index, life 0..1, heat 0..1, floor height). */
  readonly burning = new THREE.DataTexture(new Float32Array(MAX_BURNING * 4), 64, 64, THREE.RGBAFormat, THREE.FloatType);
  /** How many burning cells, and the box round them (three's x, z) or null. */
  count = 0;
  box: { x0: number; z0: number; x1: number; z1: number } | null = null;
  /** The box round the wet cells (puddles), or null while the floor is dry. */
  wet: { x0: number; z0: number; x1: number; z1: number } | null = null;
  /** The grid's shape: x, z of its corner, cell size, cells across and down. */
  readonly dims = new THREE.Vector4();
  readonly gridSize = new THREE.Vector2();
  /** Texture origin in sim cells and the sim stride. Particle seeds and fire ages stay in world space. */
  readonly origin = new THREE.Vector3();
  readonly ice: number[] = [];

  constructor(public heightAt: HeightAt) {}

  worldCell(i: number): number {
    return (this.origin.y + Math.floor(i / this.gridSize.x)) * this.origin.z + this.origin.x + i % this.gridSize.x;
  }

  localCell(c: number): number {
    const x = c % this.origin.z - this.origin.x, z = Math.floor(c / this.origin.z) - this.origin.y;
    return x < 0 || z < 0 || x >= this.gridSize.x || z >= this.gridSize.y ? -1 : z * this.gridSize.x + x;
  }

  update(w: World, view = floorWindow(w)): void {
    const s = w.surf, d = w.dims, { width, height } = view;
    if (!this.grid || this.grid.image.width !== width || this.grid.image.height !== height) {
      this.grid?.dispose();
      this.grid = new THREE.DataTexture(new Uint8Array(width * height * 4), width, height, THREE.RGBAFormat);
      this.grid.magFilter = this.grid.minFilter = THREE.LinearFilter;
      this.grid.needsUpdate = true;
    }
    this.origin.set(view.x, view.z, d.gw);
    this.dims.set(-d.w / 2 + view.x * CELL, -d.h / 2 + view.z * CELL, CELL, 0);
    this.gridSize.set(width, height);
    this.ice.length = 0;
    const px = this.grid.image.data as Uint8Array, L = this.burning.image.data as Float32Array;
    let changed = false, m = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    let wx0 = Infinity, wz0 = Infinity, wx1 = -Infinity, wz1 = -Infinity;
    workAdd('surface grid cells', width * height);
    // Read each visible cell once for fire, puddles and ice. Never search beyond a row's right edge.
    for (let row = 0, i = 0; row < height; row++) {
      const start = (view.z + row) * d.gw + view.x;
      for (let c = start; c < start + width; c++, i++) {
        if (s.kind[c] === SURF.ice) this.ice.push(c);
        if (s.kind[c] === SURF.none && (px[i * 4] | px[i * 4 + 3]) === 0) continue;
        const fire = s.kind[c] === SURF.fire, life = fire ? Math.min(1, s.life[c] / FLOOR_FADE) : 0, heat = fire ? Math.min(1, s.heat[c] / 5) : 0;
        const r = fire ? 255 : 0, g = Math.round(life * 255), b = Math.round(heat * 255);
        const a = s.kind[c] === SURF.water ? Math.round(Math.min(1, s.life[c] / FLOOR_FADE) * 255) : 0;
        if (px[i * 4] !== r || px[i * 4 + 1] !== g || px[i * 4 + 2] !== b || px[i * 4 + 3] !== a) {
          px[i * 4] = r; px[i * 4 + 1] = g; px[i * 4 + 2] = b; px[i * 4 + 3] = a;
          changed = true;
        }
        if (a) { const cx = c % d.gw, cz = Math.floor(c / d.gw); wx0 = Math.min(wx0, cx); wx1 = Math.max(wx1, cx); wz0 = Math.min(wz0, cz); wz1 = Math.max(wz1, cz); }
        if (!fire || m >= MAX_BURNING) continue;
        const x = -d.w / 2 + ((c % d.gw) + 0.5) * CELL, z = -d.h / 2 + (Math.floor(c / d.gw) + 0.5) * CELL;
        L[m * 4] = i; L[m * 4 + 1] = life; L[m * 4 + 2] = heat; L[m * 4 + 3] = this.heightAt(x, z);
        m++;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
      }
    }
    if (changed) this.grid.needsUpdate = true;
    if (m || this.count) this.burning.needsUpdate = true;
    this.count = m;
    this.box = m ? { x0: x0 - 1.5, z0: z0 - 1.5, x1: x1 + 1.5, z1: z1 + 1.5 } : null;
    // a cell and a half round the wet cells: the puddle's ragged edge reaches past its cell
    this.wet = wx1 >= wx0 ? { x0: -d.w / 2 + (wx0 - 1.5) * CELL, z0: -d.h / 2 + (wz0 - 1.5) * CELL, x1: -d.w / 2 + (wx1 + 2.5) * CELL, z1: -d.h / 2 + (wz1 + 2.5) * CELL } : null;
  }

  dispose(): void { this.grid?.dispose(); this.burning.dispose(); }
}

/** GLSL for a burning cell's middle, from its index: `vec3 cellAt(float c, float groundY)` (needs uSurfDims, uSurfSize). */
export const CELL_GLSL = /* glsl */ `
uniform vec4 uSurfDims; uniform vec2 uSurfSize;
uniform vec3 uOrigin;
float worldCell(float c) {
  return (uOrigin.y + floor(c / uSurfSize.x)) * uOrigin.z + uOrigin.x + mod(c, uSurfSize.x);
}
vec3 cellAt(float c, float gy) {
  float cx = mod(c, uSurfSize.x), cz = floor(c / uSurfSize.x);
  return vec3(uSurfDims.x + (cx + 0.5) * uSurfDims.z, gy, uSurfDims.y + (cz + 0.5) * uSurfDims.z);
}
// the grid at a ground point, linear filtered: (fire, life, heat, 1)
uniform sampler2D uSurf;
vec4 surfAt(vec2 xz) { return texture(uSurf, (xz - uSurfDims.xy) / (uSurfDims.z * uSurfSize)); }
`;

// ---- which effect draws a cast: the classifiers every effect and the stand-ins share --------------------------------

/**
 * Which element's own Self a self cast draws. A mixed Self is each element's Self at once (Burn + Shock is Burn's flare
 * and Shock's bolts together), following the sim's selfHit (effects.ts):
 * - with Life in it, it's a heal and the other elements only ward the target, so Heal alone draws;
 * - Fire with Water is Scald (steam.ts), which takes Douse's place; Burn's flare stays, as it was when Scald was kept;
 * - Arcane is the dispel on top of whatever else lands.
 */
export function selfDraws(s: SpellSpec | null | undefined, el: number): boolean {
  if (!s || s.shape !== 'self' || !(s.counts[el - 1] > 0)) return false;
  if (s.counts[EL.life - 1] > 0) return el === EL.life;
  if (el === EL.water && s.scald) return false;
  return true;
}

/**
 * Is this ring a nova or an Earthquake? Each element's ring predicate checks its own look on top, so a quake carrying
 * an element (the Fire, Frost, Water, Steam, Arcane and Ice quakes) plays Earth's heave (earth-ground.ts) with the
 * element's own ring riding out over it. why: code/2026-12-04-carried-quakes
 */
export const novaOrQuake = (s: SpellSpec): boolean => s.shape === 'nova' || (s.shape === 'quake' && s.form === EL.earth);

/**
 * The element leading a burst with this element mask (the burst event's `els`, a bit per element id), in the order the
 * sim's compile picks a burst's form: Life, Earth, Ice, Arcane, Lightning, Water, Fire, Cold (Ice outranks Arcane, unlike
 * rules-c.js FORMS; Water with Fire is Steam's, drawn apart). A burst keeps its leader's look whatever else it holds;
 * the extras change what the hit does. why: code/2026-12-05-burst-leaders
 */
const BURST_LEADS = [EL.life, EL.earth, EL.ice, EL.arcane, EL.lightning, EL.water, EL.fire, EL.cold];

export const burstLead = (els: number): number => BURST_LEADS.find((e) => (els & (1 << e)) !== 0) ?? 0;

/** Steam, as a Stone burst's extra (Fire with Water), the geysers' ROCK_STEAM (geyser.ts). */
export const STONE_STEAM = -1;

/**
 * The element a Stone burst (Earth's line, a `move` event with text `imbue`) carries, from the event's element mask
 * (the caster's queue is spent by then): the first in the order below, STONE_STEAM for Fire with Water, or 0 for plain
 * Earth or any other burst. Its own burst plays along the line, as a geyser's extra bursts out of the bulge.
 * why: code/2026-12-05-stone-burst-extras
 */
export function stoneExtra(e: { text?: string; els?: number }): number {
  const els = e.els ?? 0, has = (el: number): boolean => (els & (1 << el)) !== 0;
  if (e.text !== 'imbue' || burstLead(els) !== EL.earth) return 0;
  if (has(EL.fire) && has(EL.water)) return STONE_STEAM;
  return [EL.ice, EL.arcane, EL.fire, EL.cold, EL.water].find(has) ?? 0;
}

/** What a geyser or blast bursts with: an element id, GEYSER_STEAM for Fire with Water, or 0 for its carrier alone. */
export const GEYSER_STEAM = -1;

export function placeExtra(w: World, k: number, carrier: number): number {
  const z = w.zones, c = (e: number): number => z.els[k * N_EL + e - 1];
  if (c(EL.fire) > 0 && c(EL.water) > 0) return GEYSER_STEAM;
  let best = 0, n = 0;
  for (let e = 1; e <= N_EL; e++) if (e !== carrier && c(e) > n) { best = e; n = c(e); }
  return best;
}

export const geyserExtra = (w: World, k: number): number => placeExtra(w, k, EL.earth);

/** Plain Water's ring (the Splash ring). */
export const isWaterNova = (s: SpellSpec | null | undefined): boolean =>
  !!s && novaOrQuake(s) && (s.look || s.form) === EL.water && !s.heal && !s.scald && !s.freeze;

/** Is this spell Rain (Water's Place)? water.ts draws it; the stand-ins skip its landing ring. */
export const isWaterRain = (s: SpellSpec | null | undefined): boolean =>
  !!s && s.cast === 'place' && s.shape !== 'blast' && s.shape !== 'geyser' && (s.look || s.form) === EL.water && !s.heal && !s.scald && !s.freeze;

/** Lightning's burst (the fork), plain or carrying Fire or Cold (the flame and frost forks): lightning.ts and the
 * carried arcs draw it; the stand-ins skip its wedge. */
const FORK_ELS = (1 << EL.lightning) | (1 << EL.fire) | (1 << EL.cold) | (1 << EL.arcane);
export const isShockBurst = (e: { text?: string; els?: number }): boolean =>
  e.text === 'imbue' && ((e.els ?? 0) & (1 << EL.lightning)) !== 0 && ((e.els ?? 0) & ~FORK_ELS) === 0;
/** Plain Water's burst. */
export const isWaterBurst = (e: { text?: string; els?: number }): boolean => e.text === 'imbue' && ((e.els ?? 0) & ~(1 << EL.arcane)) === 1 << EL.water;
/** A self cast with Water in it draws Douse (unless it's a heal or Scald: selfDraws). */
export const isDouse = (s: SpellSpec): boolean => selfDraws(s, EL.water);

/** Is this spell the Frost ring (drawn here; the stand-ins skip its burst)? Ice's ring and the mixed rings aren't, yet. */
export const isColdNova = (s: SpellSpec | null | undefined): boolean =>
  !!s && novaOrQuake(s) && (s.look || s.form) === EL.cold && !s.heal && !s.scald && !s.freeze;

/** Is this spell Freezing fog (Cold's Place)? zone-fog.ts draws it; the stand-ins skip its landing ring. */
export const isColdFog = (s: SpellSpec | null | undefined): boolean =>
  !!s && s.cast === 'place' && s.shape !== 'blast' && s.shape !== 'geyser' && (s.look || s.form) === EL.cold && !s.heal && !s.scald && !s.freeze;

/** Is this imbue event (a `move` with text 'imbue') a pure Frost burst? Its element mask holds Cold alone. */
export const isColdBurst = (e: { text?: string; els?: number }): boolean => e.text === 'imbue' && ((e.els ?? 0) & ~(1 << EL.arcane)) === 1 << EL.cold;

/** Steam's ring (Fire + Water, Area). */
export const isSteamNova = (s: SpellSpec | null | undefined): boolean => !!s && novaOrQuake(s) && s.scald && !s.heal;

/** Steam's burst: an imbue carrying both Fire and Water. */
const STEAM_ELS = (1 << EL.fire) | (1 << EL.water);

export const isSteamBurst = (e: { text?: string; els?: number }): boolean => e.text === 'imbue' && ((e.els ?? 0) & STEAM_ELS) === STEAM_ELS;

/** Fire + Water cast on yourself (it scalds you). */
export const isScaldSelf = (s: SpellSpec): boolean => s.shape === 'self' && s.scald && !s.heal;

/** Is this spell the Fire ring (drawn here; the stand-ins skip it)? Mixed rings (steam, a healing ring) aren't, yet. */
export const isFireNova = (s: SpellSpec | null | undefined): boolean =>
  !!s && novaOrQuake(s) && (s.look || s.form) === EL.fire && !s.heal && !s.scald && !s.freeze;

/** Is this spell the Fire patch (a Place)? fire-floor.ts draws it, ignition included; the stand-ins skip its burst. */
export const isFirePatch = (s: SpellSpec | null | undefined): boolean =>
  !!s && s.shape === 'patch' && (s.look || s.form) === EL.fire && !s.heal && !s.scald && !s.freeze;

/** Is this imbue event (a `move` with text 'imbue') a pure Fire burst? Its element mask holds Fire alone. */
export const isFireBurst = (e: { text?: string; els?: number }): boolean => e.text === 'imbue' && ((e.els ?? 0) & ~(1 << EL.arcane)) === 1 << EL.fire;

/** Is this burst event a placed blast going off (away from its caster), not the caster's own ring? */
export const isZoneBlast = (w: World, e: { who: number; x: number; y: number }): boolean =>
  e.who < 0 || e.who >= MAX_SEATS || Math.hypot(e.x - w.bodies.x[e.who], e.y - w.bodies.y[e.who]) > 0.8;

/** The Arcane ring and burst: the same wave in Arcane's colours (FireWaves with element EL.arcane). */
export const isArcaneNova = (s: SpellSpec | null | undefined): boolean =>
  !!s && novaOrQuake(s) && (s.look || s.form) === EL.arcane && !s.heal && !s.scald && !s.freeze;

export const isArcaneBurst = (e: { text?: string; els?: number }): boolean => e.text === 'imbue' && e.els === 1 << EL.arcane;

/** Plain Ice's ring (any Ice-led nova that doesn't heal). */
export const isIceNova = (s: SpellSpec | null | undefined): boolean =>
  !!s && novaOrQuake(s) && (s.look || s.form) === EL.ice && !s.heal;

/** Ice's burst, whatever extras it holds: a burst keeps its leader's look (ring-shape.ts burstLead). */
export const isIceBurst = (e: { text?: string; els?: number }): boolean => e.text === 'imbue' && burstLead(e.els ?? 0) === EL.ice;

/** Ice's Place (Caltrops): its cast's ring stand-in steps aside; the field itself follows the sim's caltrops zones. */
export const isIcePatch = (s: SpellSpec | null | undefined): boolean => !!s && s.shape === 'patch' && (s.look || s.form) === EL.ice;

/** Impale: a self cast with Ice in it (from-sim.ts selfDraws). */
export const isImpale = (s: SpellSpec | null | undefined): boolean => selfDraws(s, EL.ice);

/**
 * Earth's ring (the Earthquake), whatever it carries: a carried element's own ring rides out over the heave (ring-shape.ts
 * novaOrQuake). why: code/2026-12-04-carried-quakes
 */
export const isEarthQuake = (s: SpellSpec | null | undefined): boolean => !!s && s.shape === 'quake' && s.form === EL.earth && !s.heal;

/** Earth's burst (the Stone burst's line), whatever extras it holds: a burst keeps its leader's look (ring-shape.ts burstLead). */
export const isEarthLine = (e: { text?: string; els?: number }): boolean => e.text === 'imbue' && burstLead(e.els ?? 0) === EL.earth;

/**
 * Zone k is a geyser this draws: every one, whatever it carries. Its warning is Earth's; when it goes off, an extra's
 * own effect bursts out of it instead of the dust column (geyser.ts).
 */
export const isEarthGeyser = (w: World, k: number): boolean => w.zones.type[k] === ZONE.geyser;

/**
 * Whether missile j is a plain Earth rock (Earth alone: no carried element, no coat, not a heal-stone or an ice
 * shard), which earth.ts draws. A rock carrying something (a meteor, a frost comet, a charged stone) is still a stand-in.
 */
export function plainRock(w: World, j: number): boolean {
  const m = w.missiles;
  if (j < 0 || j >= MAX_MISSILES || !m.alive[j] || m.type[j] !== 1 || m.flags[j] & (PF.heal | PF.freeze | PF.coated)) return false;
  if (m.look[j] && m.look[j] !== EL.earth) return false;
  for (let e = 1; e <= N_EL; e++) if (e !== EL.earth && m.els[j * N_EL + e - 1]) return false;
  return true;
}

/** What a carried rock is made of: an EL id, or ROCK_STEAM for Fire and Water together. */
export const ROCK_STEAM = 100;

/** The Ice volley's look key: Earth's missile with Ice in it, three shards instead of one rock (effects.ts p.freeze). */
export const ICE_VOLLEY = 101;

/** The look key of missile j (an Earth rock carrying something, or a shard of the Ice volley), or 0 for a plain rock or a heal-stone. */
export function rockKey(w: World, j: number): number {
  const m = w.missiles;
  if (m.type[j] !== 1 || m.flags[j] & (PF.heal | PF.coated)) return 0;
  if (m.flags[j] & PF.freeze) return ICE_VOLLEY;
  if (m.flags[j] & PF.scald) return ROCK_STEAM;
  const look = m.look[j];
  return look && look !== EL.earth ? look : 0;
}

/** The look key of a spell being charged, as rockKey gives it for the rock it will throw. */
export function specKey(spec: SpellSpec): number {
  if (spec.form !== EL.earth || spec.shape !== 'missile' || spec.heal) return 0;
  if (spec.freeze) return ICE_VOLLEY;
  if (spec.scald) return ROCK_STEAM;
  return spec.look && spec.look !== EL.earth ? spec.look : 0;
}

/**
 * The extra element behind each shape change an Ice-led spell can carry (compile.ts MOD, by MOD_ID). The view reads the
 * mod the sim compiled and never ranks the runes itself: the rules pick the extra with the most runes, and a ring or
 * burst carries no Chain or Burst.
 */
const MOD_EXTRA: Record<number, number> = { [MOD_ID.push]: EL.water, [MOD_ID.shatter]: EL.cold, [MOD_ID.chain]: EL.lightning, [MOD_ID.burst]: EL.arcane };

/** The extra element a Shard stream shard carries (an EL id), with its runes, or [0, 0] for plain Ice or a healing shard. */
export function streamExtraOf(w: World, j: number): [number, number] {
  const m = w.missiles;
  if (m.type[j] !== 2 || m.flags[j] & (PF.heal | PF.coated)) return [0, 0];
  const el = MOD_EXTRA[m.mod[j]] ?? 0, n = el ? m.els[j * N_EL + el - 1] : 0;
  return n > 0 ? [el, n] : [0, 0];
}

/** The same for a compiled spell (an Ice ring or burst): the extra whose shape change it carries, with its runes, or [0, 0]. */
export function specExtraOf(spec: SpellSpec): [number, number] {
  const el = spec.mod && !spec.heal ? MOD_EXTRA[MOD_ID[spec.mod]] ?? 0 : 0, n = el ? spec.counts[el - 1] : 0;
  return n > 0 ? [el, n] : [0, 0];
}

/** A heal of Life alone (no other element lending its shape or payload). */
const pureLife = (s: SpellSpec | null | undefined): boolean => !!s && !!s.heal && s.counts[EL.life - 1] > 0 && Array.from(s.counts).every((c, i) => c === 0 || i === EL.life - 1);

/** Plain Life's beam (the Life beam). */
export const isLifeBeam = (s: SpellSpec | null | undefined): boolean => !!s && s.shape === 'beam' && pureLife(s);

/** A heal Life leads, whatever extras it carries (their colours on some of its leaves and motes: EXTRAS). */
const lifeLed = (s: SpellSpec | null | undefined): boolean => !!s && !!s.heal && s.form === EL.life;

/** Life's ring (the Healing ring), with or without extras. */
export const isLifeNova = (s: SpellSpec | null | undefined): boolean => !!s && s.shape === 'nova' && lifeLed(s);

/** Life's burst (the Healing palm, with or without extras: shape 'palm', a narrow cone; the sim marks it with a burst event half its reach ahead, carrying that and its half-angle). */
export const isLifePalm = (s: SpellSpec | null | undefined): boolean => !!s && s.shape === 'palm' && lifeLed(s);

/** Life placed as a bolt (Lightning lends it the strike). */
export const isLifeStrike = (s: SpellSpec | null | undefined): boolean => !!s && s.shape === 'strike' && lifeLed(s);

/** A burst Life leads (the Healing tremor: Earth lends it the line; life.ts draws it as Healing rings sprouting along it). */
export const isLifeBurst = (e: { text?: string; els?: number }): boolean => e.text === 'imbue' && burstLead(e.els ?? 0) === EL.life;

/** A self cast with Life in it: Heal, alone, whatever else it holds (from-sim.ts selfDraws). The sim compiles Life alone without
 * the heal flag (form 0, look 0), so this reads the counts. */
export const isLifeSelf = (s: SpellSpec | null | undefined): boolean => selfDraws(s, EL.life);

/** A spring zone with Life in it (the Healing spring, alone or carrying extras: their colours on some of its blades,
 * flowers and motes, drawSprings). */
export const isLifeSpring = (w: World, k: number): boolean => w.zones.type[k] === ZONE.spring && w.zones.els[k * N_EL + EL.life - 1] > 0;

/** Missile slot j is a missile in flight: alive and not waiting to be thrown (the slots every missile effect draws from). */
export const inFlight = (w: World, j: number): boolean => !!w.missiles.alive[j] && !w.missiles.wait[j];

/** Missile slot j holds an archer's arrow (in flight, or one that has just ended: a dead slot keeps what it held). */
export const isArrow = (w: World, j: number): boolean => w.missiles.type[j] === MISSILE.arrow;

/** Zone slot k is a zone of type `type` with life left. */
export const liveZone = (w: World, k: number, type: number): boolean => w.zones.type[k] === type && w.zones.life[k] > 0;

/** A key for the zone in slot k that changes when the slot is reused for another zone (another spot). */
export const zoneKey = (w: World, k: number): string => `${k}:${w.zones.x[k]}:${w.zones.y[k]}`;

/** Life-led sprays (the stand-ins step aside for them). */
export const isLifeSpray = (s: SpellSpec | null | undefined): boolean => !!s && s.shape === 'spray' && !!s.heal && s.form === EL.life;

/** A missile carrying Life's heal (PF.heal: the healing missile, the healing stream's shards). */
export const isLifeSeed = (w: World, j: number): boolean => inFlight(w, j) && (w.missiles.flags[j] & 1) !== 0 && w.missiles.els[j * N_EL + EL.life - 1] > 0;

/** A Life heal Earth throws (its burst on landing is the Healing ring's, drawn here). */
export const isLifeThrown = (s: SpellSpec | null | undefined): boolean => !!s && !!s.heal && s.form === EL.life && s.shape === 'missile';

/** A healing missile being wound up (Earth lends Life its charged throw). */
export const isLifeCharge = (s: SpellSpec | null | undefined): boolean => !!s && !!s.heal && s.form === EL.life && s.shape === 'missile';

export type Carried = 'fire' | 'cold' | 'water' | 'steam' | 'lightning';

/** The element a spell's Arcane carries, if it is an Arcane nova carrying one (Steam: Fire and Water together). */
export function carriedOf(counts: ArrayLike<number>): Carried | null {
  const n = (e: number): number => counts[e - 1] ?? 0;
  if (!n(EL.arcane)) return null;
  if (n(EL.fire) && n(EL.water)) return 'steam';
  return n(EL.fire) ? 'fire' : n(EL.cold) ? 'cold' : n(EL.water) ? 'water' : n(EL.lightning) ? 'lightning' : null;
}

/** Is this an Arcane ring carrying an element (the Fire, Frost, Water, Steam or Lightning nova)? why: code/2026-12-04-arcane-carried-glyphs */
export const isArcaneCarried = (s: SpellSpec | null | undefined): boolean =>
  !!s && (s.shape === 'nova' || s.shape === 'discharge') && !s.heal && !s.freeze && carriedOf(s.counts) !== null && (s.look || s.form) !== EL.arcane;

/**
 * Is zone k an Arcane blast on its fuse (whatever it carries: its extra bursts out as it goes off, geyser.ts), or an
 * Arcane geyser (its fuse the same, under Earth's bulge)?
 */
export function isArcaneBlast(w: World, k: number): boolean {
  const ty = w.zones.type[k];
  return ty === ZONE.blast || (ty === ZONE.geyser && geyserExtra(w, k) === EL.arcane);
}
