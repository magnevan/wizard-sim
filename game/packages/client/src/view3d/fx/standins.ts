import { socketHeight, turretSpell } from './turret';
/**
 * Stand-ins for every spell (the port's decision 3: docs/explorations/2026-11-25-port-3d-plan.md): until a family gets
 * its real 3D effect, what the sim does is drawn as its own hit shape, in the element's colour, so the 3D game is
 * playable and readable. A family with its own 3D effect draws nothing here unless its entry in `standin` (FAMILIES)
 * asks for its stand-ins.
 *
 * Everything is read from the sim each frame and drawn with standins-batch.ts:
 *   - channels: a spray's cone on the floor (range and half-angle by its runes; cut at where it stops), a beam's ribbon
 *     to its end, a turret's channel; Earth's Force charging (a rock growing at the staff)
 *   - missiles: a ball (bolt), a rock, an ice shard or a healing stone at their spot, at staff height, with a trail and
 *     a mark on the floor under them
 *   - zones: delayed blasts and geysers (a disc filling to the moment it goes off), springs, steam, frost fog, rain,
 *     caltrops, sparks
 *   - the floor (w.surf): water and ice cells (fire is fire.ts's)
 *   - walls: cast stone and ice as faceted walls, barriers and curtains (coated fields) as standing sheets, lower when hurt
 *   - Sigil devices (turrets, glyphs, line glyphs,
 *     orbitals), wards, auras, motes, statuses on bodies
 *   - telegraphs: enemy wind-ups (the grabber's line, the shade where a brute's fists land), portals, the local
 *     seat's placement preview, and every seat's held imbued burst
 *   - events, kept a moment each: area bursts (rings at the sim's radius), imbued bursts (their cone or line), zaps
 *     (lightning arcs, strikes, chain heals), blinks, freezes, shatters, Self casts
 *
 * The events are the only thing remembered between frames (standins-notes.ts: records keyed by their tick, so a
 * replayed step doesn't add one twice); everything else is a function of the world and the clock, so rollback and
 * "freeze at t" stay right.
 */
import { shotKind } from './weapons';
import { prof } from '../../profiler';
import { WardFx, type Warded } from './ward';
import { aimedAt } from '../patients';
import { markDisc, markFan, markLane, markSpot, markTime } from './aim-mark';
import * as THREE from 'three';
import { charging, slamRolling, windupOf,
  AI, ARCHETYPES, ATTACK, BTN, CELL, DEVICE, EL, KIND, MAX_BODIES, MAX_DEVICES, MAX_MISSILES, MISSILE, MAX_PORTALS, MAX_SEATS, MAX_WALLS, MAX_ZONES,
  N_EL, PHASE, SHAPES, STRUCT, SURF, T, TERRAIN, WALL, WARD, ZONE, arcShape, chargeOf, compile, glyphRadiusOf, chargeTicks, heldSplash, imbueLine, burstLineHalf, imbueStretch, orbitAngle, palmHalf, palmReach, ringRadius, burstShape, onFixture, heldShare,
  aimSpot, heldPlace, holdsKing, heldQueue, placeRadius, possessed, queueOf, selfReaches, specOf, springFinds, type SpellSpec, type World,
  surfAt, thornsGone, wading, workAdd,
  isVidar,
  pieceWall,
  mineWall,
  challengeNow,
} from '@wizard-sim/sim';
import * as X from '../../art/px';
import { AirPaths } from './air-path';
import { beamLook } from './arcane';
import { drawJobs } from './goblin-jobs';
import type { SpellLights } from './lights';
import { StoneArmour } from './ward-stone';
import { solidSegment, wallDebris } from './solid-walls';
import { Batch, hourK, type RGB } from './standins-batch';
import { Blink } from './blink';
import { Hedges, isHedge } from './hedge';
import { Sigil, glyphProgress } from './sigil';
import { BodySigils } from './sigil-body';
import { SigilOrbit } from './sigil-orbit';
import { FAMILIES, StandinNotes, type Family, type Rec } from './standins-notes';
import { sprayDrop } from '../../spray-drop';
import { floorWindow, type FloorWindow, sprayKind, inFlight, isArrow, isEarthGeyser, plainRock, isLifeBeam, isLifeCharge, isLifeSeed, isLifeSpray, isLifeSpring } from './from-sim';
import { flames } from '../burning';


const TAU = Math.PI * 2;
/** Heights (u over the floor): a staff's tip, a missile's flight, a beam, a wizard's chest. */
const STAFF_H = 1.35, MISSILE_H = 1.25, BEAM_H = 1.35;
/** Wall heights (u) when whole: a wizard is 2.7. */
const WALL_H: Record<number, number> = { [WALL.rock]: 1.9, [WALL.ice]: 2.0, [WALL.barrier]: 4.5, [WALL.curtain]: 4.5 };

/** An element's colours: light (core, edges), mid (fills), deep (dark fills that read on bright stone). Linear RGB. */
export interface Pal { light: RGB; mid: RGB; deep: RGB }
const lin = (hex: string, k = 1): RGB => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };
/** A ramp's light end for cores, and two steps darker than its mid tones for fills and rims: pale fills vanish on the court's bright stone. */
const fromRamp = (r: readonly string[]): Pal => ({ light: lin(r[1]), mid: lin(r[Math.min(3, r.length - 1)]), deep: lin(r[Math.min(4, r.length - 1)]) });
const NAMES = ['', 'water', 'life', 'shield', 'cold', 'lightning', 'arcane', 'sigil', 'fire', 'earth', 'ice', 'steam'];
const PALS: Pal[] = NAMES.map((n, id) => (id === 0 ? fromRamp(['#ffffff', '#e8e4f0', '#b8b4c8', '#8a8498']) : id === EL.life ? fromRamp(X.LIFE) : fromRamp(X.EL[n] ?? X.EL.arcane)));
// Water's own card (docs/systems/spell-look.md): white foam, pale aqua, deep teal. The shared ramp's royal blue and navy
// drew every borrowed Water line as a hard blue stroke with a dark rim. why: code/2026-12-14-water-kit-palette
PALS[EL.water] = { light: lin('#e8fbff'), mid: lin('#7cc8dc'), deep: lin('#2f7f96') };
const STEAM = fromRamp(X.EL.steam);
const ENEMY: RGB = lin('#a83a24'), SLAM: RGB = lin('#cf4f12'), EARTH: RGB = lin('#7a5c40'), DUST: RGB = lin('#f3dcb0'), GRAB: RGB = lin('#4fe0d6'), PORTAL: RGB = lin('#ff4f9b');
const WHITE: RGB = [1, 1, 1];
const ROCK_COL: RGB = lin('#8a6a48'), ROCK_TOP: RGB = lin('#b8946a'), ICE_COL: RGB = lin('#a8dcef'), ICE_TOP: RGB = lin('#e8fbff');
/** A force field's preview: pale glass like the wall itself, so it shows on grass, stone and a warning's orange alike (Shield's gold vanished there). */
const GLASS_COL: RGB = [0.72, 0.95, 1];
/** A refused cast's colour (the HUD caps' red flash), and the preview's dashes (u). */
const REFUSED: RGB = lin('#ff3040'), BROKEN = { period: 0.6, dash: 0.55 };
/** An element id's colours (0: the bare staff's grey-white). */
export const palOf = (id: number): Pal => PALS[id] ?? PALS[EL.arcane];
const scale = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

/** The element with the most runes in counts `els` at slot `at`, skipping `skip` (0: none). */
function leadOf(els: Uint8Array, at: number, ...skip: number[]): number {
  let best = 0, n = 0;
  for (let e = 1; e <= N_EL; e++) { const c = els[at * N_EL + e - 1]; if (c > n && !skip.includes(e)) { best = e; n = c; } }
  return best;
}
const has = (els: Uint8Array, at: number, id: number): boolean => els[at * N_EL + id - 1] > 0;
/** A spell's colours: its look (a heal is Life's), steam for a scald. */
const specPal = (s: SpellSpec): Pal => (s.scald ? STEAM : s.heal ? palOf(EL.life) : palOf(s.look || s.form));
/** The element a spell's aim mark is made of: the same choice. */
const specEl = (s: SpellSpec): number => (s.scald ? EL.steam : s.heal ? EL.life : s.look || s.form);
/** How strong a friend's marks are beside your own. */
const FRIEND_MARK = 0.55;
/** Cheap deterministic noise in 0..1. */
const hash = (a: number, b = 0, c = 0): number => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };

/** What the host passes each frame. */
export interface StandinFrame {
  view?: FloorWindow;
  ice?: readonly number[];
  /** Sim time (s) of this frame and how far toward the next step (0..1). */
  t: number; alpha: number;
  /** The seat whose placement preview shows (-1: none). */
  localSeat: number;
  /** The camera the effects are drawn with (fx space). */
  cam: THREE.Camera;
  lights?: SpellLights | null;
  /** Body i's drawn mesh, for the layered ward skin to shell over. */
  wardMesh?: (i: number) => THREE.Mesh | null;
  /** Those warded who are no bodies of the sim's. */
  warded?: readonly Warded[];
  staffTip?: (i: number) => THREE.Vector3 | null;
  castAt?: (i: number) => [number, number, number] | null;
  /** Where body i is drawn (sim u), if the host interpolates; else its sim spot. */
  bodyAt?: (i: number) => [number, number];
}

export class Standins {
  readonly wards = new WardFx();
  private readonly blink = new Blink();
  private readonly sigil = new Sigil();
  private readonly bodySigils = new BodySigils();
  readonly fireAuras = this.bodySigils.fire;
  readonly orbit = new SigilOrbit();
  private readonly hedges = new Hedges();
  /** The living hedges' plants: they stand in the lit world and cast shadows. */
  get plants(): THREE.Object3D { return this.hedges.plant.mesh; }
  constructor() { this.group.add(this.sigil.group, this.wards.group, this.blink.group, this.bodySigils.echoes.group, this.hedges.fire.group); }
  readonly batch = new Batch();
  /** What's on the floor at sim (x, y) (u). */
  ground: (x: number, y: number) => number = () => 0;
  air = new AirPaths((x, y) => this.ground(x, y));
  /**
   * Which families draw as stand-ins (true) instead of their real effects (false, the default). The real effects are
   * Spells3D's: it hides a family's effects when this is set, and this file draws what they would have.
   */
  readonly standin: Record<Family, boolean> = Object.fromEntries(FAMILIES.map((f) => [f, false])) as Record<Family, boolean>;
  /** The events remembered between frames. */
  private readonly armour = new StoneArmour();
  private readonly notes = new StandinNotes(this.standin, () => !!this.streamChain?.());
  /** Set by the host: is missile j a Shard stream shard drawn by fx/ice-stream.ts? */
  iceShard: ((w: World, j: number) => boolean) | null = null;
  /** Whether ice-stream.ts draws the Shard stream's chain hops (zaps in the Ice look): stream-extra.ts. */
  streamChain: (() => boolean) | null = null;
  /** Whether missile j is an Earth rock carrying an element that a look draws (earth.ts carry, missile-look.ts). */
  carriedRock: ((w: World, j: number) => boolean) | null = null;
  /** Whether a charging spell's rock is drawn by such a look. */
  carriedCharge: ((spec: SpellSpec) => boolean) | null = null;

  get group(): THREE.Group { return this.batch.group; }

  /** After each sim step (shown or replayed): its events become records (standins-notes.ts). */
  afterStep(w: World, fx = w): void { this.notes.afterStep(fx); this.sigil.afterStep(w, palOf, STEAM); this.wards.afterStep(w); this.armour.afterStep(w); this.bodySigils.afterStep(w); this.hedges.afterStep(w); }

  /** standins-notes.ts selfAge. */
  selfAge(who: number, now: number, el: number): number { return this.notes.selfAge(who, now, el); }
  /** standins-notes.ts backGlow. */
  backGlow(who: number, now: number): number { return this.notes.backGlow(who, now); }

  /** A rewind dropped the steps after `tick`: their records go (the replay makes them again). */
  rewind(tick: number): void { this.notes.rewind(tick); this.sigil.rewind(tick); this.wards.rewind(tick); this.armour.rewind(tick); this.hedges.rewind(tick); }

  /** Forget every record (a lab drawing another world). */
  reset(): void { this.notes.reset(); this.sigil.rewind(-1); this.wards.reset(); this.armour.rewind(-1); this.bodySigils.reset(); this.hedges.reset(); }


  dispose(): void { this.sigil.rewind(-1); this.orbit.dispose(); this.blink.dispose(); this.batch.dispose(); this.wards.dispose(); this.hedges.dispose(); this.bodySigils.echoes.dispose(); }

  /** What is left where the wild thorns of a closed ring were burnt or cut down, until they grow again. */
  private goneThorns(w: World, t: number, lights?: SpellLights | null): void {
    thornsGone(w).forEach((s) => this.hedges.stubs(w, this.batch, s, t, lights));
  }

  /** Draws everything for this frame. */
  draw(w: World, f: StandinFrame): void {
    const B = this.batch;
    B.ground = this.ground;
    B.begin(f.cam);
    this.blink.begin();
    const at = (i: number): [number, number] => f.bodyAt?.(i) ?? [w.bodies.x[i], w.bodies.y[i]];
    prof.begin('surfaces'); this.surfaces(w, f); prof.end();
    prof.begin('structures');
    this.zones(w, f.t);
    this.hedges.begin(f.t);
    this.walls(w, f.t, f.lights);
    this.goneThorns(w, f.t, f.lights);
    this.hedges.finish();
    this.devices(w, f, at);
    prof.end();
    prof.begin('casts');
    this.orbit.draw(w, B, f.t, at, palOf, this.standin.orbit);
    this.sigil.group.visible = !this.standin.sigil;
    if (!this.standin.sigil) this.sigil.draw(w, B, f.t, at);
    this.channels(w, f, at);
    this.missiles(w, f);
    prof.end();
    prof.begin('wards and statuses');
    this.wards.group.visible = !this.standin.shield;
    if (!this.standin.shield) this.wards.draw(w, f, at, B);
    this.onBodies(w, f, at);
    this.bodySigils.draw(w, B, f.t, at, this.standin, palOf, f.wardMesh);
    if (!this.standin.shield) this.armour.draw(B, w, f.t, at);
    prof.end();
    prof.begin('telegraphs and previews');
    this.telegraphs(w, f.t);
    drawJobs(B, w, f, this.ground, at);
    this.previews(w, f, at);
    prof.end();
    prof.begin('events'); this.events(w, f); prof.end();
    B.end();
  }

  // ---- the floor ------------------------------------------------------------------------------------------------------
  private surfaces(w: World, f: StandinFrame): void {
    const { t, view = floorWindow(w) } = f;
    const s = w.surf, d = w.dims, B = this.batch;
    const water = palOf(EL.water), ice = palOf(EL.ice);
    // The shared grid has already gathered ice in draw order. Lab overrides also need fire or water.
    const cells = !this.standin.fire && !this.standin.water ? f.ice : undefined;
    const n = cells ? cells.length : view.width * view.height;
    workAdd('standin surface cells', n);
    for (let i = 0; i < n; i++) {
      const c = cells ? cells[i] : (view.z + Math.floor(i / view.width)) * d.gw + view.x + i % view.width;
      const k = s.kind[c];
      if (k === SURF.fire && this.standin.fire) {
        const x0 = -d.w / 2 + (c % d.gw) * CELL, y0 = -d.h / 2 + Math.floor(c / d.gw) * CELL, fire = palOf(EL.fire);
        B.cell(B.tintBuf, x0, y0, CELL, hash(c, Math.floor(t * 8)) < 0.5 ? fire.mid : fire.deep, 0.6 * Math.min(1, s.life[c] / 60));
        continue;
      }
      if (k !== SURF.water && k !== SURF.ice) continue;
      if (k === SURF.ice && !this.standin.cold) continue;   // wet-ground.ts
      const fade = Math.min(1, s.life[c] / 60), x0 = -d.w / 2 + (c % d.gw) * CELL, y0 = -d.h / 2 + Math.floor(c / d.gw) * CELL;
      if (k === SURF.water) { if (this.standin.water) B.cell(B.tintBuf, x0, y0, CELL, scale(water.deep, 0.9 + 0.1 * Math.sin(t * 2 + c)), 0.5 * fade); }   // puddles: wet-ground.ts
      else { B.cell(B.tintBuf, x0, y0, CELL, ice.mid, 0.55 * fade); if (hash(c) < 0.12) B.cell(B.glowBuf, x0 + 0.1, y0 + 0.1, CELL * 0.3, ice.light, 0.5 * fade); }
    }
  }

  private zones(w: World, t: number): void {
    const z = w.zones, B = this.batch;
    for (let k = 0; k < MAX_ZONES; k++) {
      const ty = z.type[k];
      if (!ty) continue;
      const x = z.x[k], y = z.y[k], r = z.r[k], P = palOf(z.look[k] || leadOf(z.els, k)), fadeOut = Math.min(1, z.life[k] / 30);
      switch (ty) {
        case ZONE.hail: break;   // the bow's Hail draws itself (fx/weapons.ts hail)
        case ZONE.blast: case ZONE.geyser: {
          if (ty === ZONE.blast && !this.standin.arcane) break;   // zone-sigil.ts, whatever it carries
          if (ty === ZONE.geyser && isEarthGeyser(w, k) && !this.standin.earth) break;   // earth-ground.ts
          // the fuse: the disc fills toward its rim until it goes off
          const f = 1 - z.timer[k] / Math.max(1, T(SHAPES.delayedBlast)), Q = ty === ZONE.geyser ? palOf(has(z.els, k, EL.water) ? EL.water : EL.earth) : P;
          B.ring(B.tintBuf, x, y, 0, r * f, Q.deep, 0.15, Q.mid, 0.45);
          B.circle(B.tintBuf, x, y, r, 0.14, Q.deep, 0.9);
          B.circle(B.glowBuf, x, y, r * f, 0.12, Q.light, 0.9);
          break;
        }
        case ZONE.rain: {
          if (!this.standin.water && !Array.from({ length: N_EL }, (_, e) => e + 1).some((e) => e !== EL.water && z.els[k * N_EL + e - 1] > 0)) break;   // water.ts
          // (the wet floor under a mixed rain is the real one: wet-ground.ts)
          if (this.standin.water) { B.ring(B.tintBuf, x, y, 0, r, P.deep, 0.12, P.deep, 0.3); B.circle(B.tintBuf, x, y, r, 0.1, P.mid, 0.8 * fadeOut); }
          // streaks falling from a cloud 6 u up
          const g = this.ground(x, y);
          for (let i = 0; i < 26; i++) {
            const a = hash(i, k) * TAU, rr = Math.sqrt(hash(i, k, 1)) * r, px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
            const ph = (t * 1.6 + hash(i, k, 2)) % 1, top = g + 6 * (1 - ph), gy = this.ground(px, py);
            if (top - 0.9 < gy) continue;
            B.ribbon(B.glowBuf, [[px, top, py], [px, top - 0.9, py]], 0.05, P.light, 0.7 * fadeOut, P.light, 0);
          }
          B.blob(B.tintBuf, x, g + 6, y, r * 1.1, STEAM.deep, 0.45 * fadeOut, 0.2);
          break;
        }
        case ZONE.caltrops: {
          if (!this.standin.ice) break;   // ice-spikes.ts
          B.ring(B.tintBuf, x, y, 0, r, palOf(EL.ice).deep, 0.18 * fadeOut);
          B.circle(B.tintBuf, x, y, r, 0.08, palOf(EL.ice).deep, 0.7 * fadeOut);
          for (let i = 0; i < Math.round(r * r * 6); i++) {
            const a = hash(i, k) * TAU, rr = Math.sqrt(hash(i, k, 1)) * r, px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr, g = this.ground(px, py);
            B.tri(B.solidBuf, [px - 0.08, g, py], [px + 0.08, g, py + 0.04], [px, g + 0.28, py], ICE_COL, 1);
          }
          break;
        }
        case ZONE.steam: case ZONE.frost: case ZONE.spring: case ZONE.spark: default: {
          if (ty === ZONE.frost && !this.standin.cold) break;   // Freezing fog (zone-fog.ts)
          if (ty === ZONE.steam && !this.standin.steam) break;   // the Steam cloud (zone-fog.ts, steam)
          if (ty === ZONE.spring && isLifeSpring(w, k) && !this.standin.life) break;   // the Healing spring (life.ts)
          if (ty === ZONE.spark && !this.standin.guards) break;   // the Spark guard's charged ground (guards.ts sparkGround)
          const Q = ty === ZONE.steam ? STEAM : ty === ZONE.frost ? palOf(EL.cold) : ty === ZONE.spring ? palOf(EL.life) : ty === ZONE.spark ? palOf(EL.lightning) : P;
          const pulse = 0.85 + 0.15 * Math.sin(t * 3 + k);
          B.ring(B.tintBuf, x, y, 0, r, Q.deep, 0.15 * fadeOut, Q.mid, 0.35 * fadeOut * pulse);
          B.circle(B.tintBuf, x, y, r, 0.1, Q.deep, 0.85 * fadeOut);
          if (ty === ZONE.steam || ty === ZONE.frost) {
            // a low cloud: puffs drifting over the disc
            for (let i = 0; i < 10; i++) {
              const a = hash(i, k) * TAU + t * 0.3, rr = Math.sqrt(hash(i, k, 1)) * r * 0.8, px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
              B.blob(B.tintBuf, px, this.ground(px, py) + 0.5 + 0.3 * Math.sin(t + i), py, 0.9, Q.light, 0.35 * fadeOut, 0);
            }
          } else if (ty === ZONE.spring) {
            for (let i = 0; i < 6; i++) { const ph = (t * 0.7 + hash(i, k)) % 1, a = hash(i, k, 3) * TAU, px = x + Math.cos(a) * r * 0.6, py = y + Math.sin(a) * r * 0.6; B.blob(B.glowBuf, px, this.ground(px, py) + ph * 2, py, 0.15, Q.light, (1 - ph) * fadeOut); }
          } else if (ty === ZONE.spark && Math.floor(t * 12) % 2) {
            const a = hash(Math.floor(t * 12), k) * TAU, g = this.ground(x, y);
            B.ribbon(B.glowBuf, zig([x, g + 0.3, y], [x + Math.cos(a) * r, g + 0.3, y + Math.sin(a) * r], Math.floor(t * 12) + k, 0.25), 0.07, Q.light, 1);
          }
        }
      }
    }
  }

  // ---- walls, waves, devices ----------------------------------------------------------------------------------------
  private walls(w: World, t: number, lights?: SpellLights | null): void {
    const wl = w.walls, B = this.batch, own = challengeNow(w)?.fight.look;
    for (let k = 0; k < MAX_WALLS; k++) {
      const ty = wl.type[k];
      if (!ty) continue;
      const hpK = wl.maxHp[k] > 0 ? Math.max(0, Math.min(1, wl.hp[k] / wl.maxHp[k])) : 1, h = (WALL_H[ty] ?? 2) * (0.45 + 0.55 * hpK);
      const ax = wl.x1[k], ay = wl.y1[k], bx = wl.x2[k], by = wl.y2[k];
      if (w.post && !w.piece && ty === WALL.rock && wl.owner[k] === TERRAIN) continue; // (a guard post's walls and doors: view3d/post.ts)
      if (own && ty === WALL.rock && wl.owner[k] === TERRAIN) continue; // (a place of a fight's own draws what is in the way there: view3d/places.ts)
      if (w.klass && ty === WALL.rock && (isVidar(w, wl.owner[k]) || (wl.owner[k] === TERRAIN && w.mode.id !== 'challenge'))) continue; // (the crystal, his walls and the chalk: class-view.ts)
      if (pieceWall(w, k) || mineWall(w, k)) continue; // (a made room's, and what blocks a mine: view3d/set-piece.ts, mine.ts)
      // a charged rock wall glows Arcane as it fills with the magic that hit it (it bursts with it when it goes)
      const fill = ty === WALL.rock ? chargeOf(w, k) : 0;
      if ((ty === WALL.rock || ty === WALL.ice) && (wl.owner[k] !== TERRAIN || w.mode.id === 'challenge') && !this.standin.shield) {
        const ice = ty === WALL.ice;
        const extra = leadOf(wl.els, k, EL.shield, ice ? EL.ice : EL.earth);
        const steam = has(wl.els, k, EL.water) && has(wl.els, k, EL.fire);
        const tint = steam ? STEAM.mid : fill > 0 ? palOf(EL.arcane).mid : extra ? palOf(extra).mid : undefined;
        if (isHedge(w, k)) this.hedges.draw(w, B, k, t, hpK, lights);   // a plant all through: no stone
        else solidSegment(B, ax, ay, bx, by, ice, hpK, t - wl.born[k] / 60, k * 311 + wl.born[k], tint, fill);
        continue;
      }
      if (ty === WALL.rock && (w.trip || ((w.mode.indoors || w.stag || w.sledge || w.bell) && wl.owner[k] === TERRAIN))) continue; // (the old gate's doors, the barrow's, the old stones and the fort's: view3d/old-gate.ts, barrow.ts, stag.ts, war-wagon.ts)
      if (ty === WALL.rock) { B.slab(ax, ay, bx, by, 0.55, h, scale(ROCK_COL, 0.7 + 0.3 * hpK), ROCK_TOP); continue; }
      if (ty === WALL.ice) { B.slab(ax, ay, bx, by, 0.45, h, ICE_COL, ICE_TOP); B.sheet(B.glowBuf, ax, ay, bx, by, h, palOf(EL.ice).light, 0.0, palOf(EL.ice).light, 0.25); continue; }
      if ((ty === WALL.barrier || (ty === WALL.curtain && wl.owner[k] >= 0)) && !this.standin.shield) continue;   // force-field.ts
      // a barrier (Shield alone) or a curtain (a coated field), thinning as it weakens
      const lead = ty === WALL.barrier ? EL.shield : leadOf(wl.els, k, EL.shield) || EL.shield, P = palOf(lead);
      const shim = 0.8 + 0.2 * Math.sin(t * 6 + k);
      B.sheet(B.tintBuf, ax, ay, bx, by, h, P.mid, 0.6 * shim * (0.5 + 0.5 * hpK), P.light, 0.25);
      B.strip(B.tintBuf, ax, ay, bx, by, 0.35, P.deep, 0.9);
      const g0 = this.ground(ax, ay), g1 = this.ground(bx, by);
      B.ribbon(B.tintBuf, [[ax, g0 + h, ay], [bx, g1 + h, by]], 0.16, P.deep, 0.9);
      B.ribbon(B.glowBuf, [[ax, g0 + h, ay], [bx, g1 + h, by]], 0.07, P.light, 1);
      // a post at each end, so the field reads as standing
      for (const [px, py, pg] of [[ax, ay, g0], [bx, by, g1]]) B.ribbon(B.tintBuf, [[px, pg, py], [px, pg + h, py]], 0.12, P.deep, 0.8);
    }
  }

  private devices(w: World, f: StandinFrame, at: (i: number) => [number, number]): void {
    const dv = w.devices, B = this.batch, t = f.t, SG = palOf(EL.sigil);
    for (let k = 0; k < MAX_DEVICES; k++) {
      const ty = dv.type[k];
      if (!ty) continue;
      const x = dv.x[k], y = dv.y[k], look = dv.look[k], P = palOf(look || EL.sigil), g = this.ground(x, y);
      if (ty === DEVICE.turret) {
        if (!this.standin.sigil) {
          if (!dv.chan[k]) continue;
          const spec = turretSpell(w, k);
          if (spec.shape === 'arc' || spec.shape === 'stream') continue; // zap events and shard missiles
          if (beamLook(spec) >= 0 && !this.standin.arcane) continue;
          if ((isLifeBeam(spec) || isLifeSpray(spec)) && !this.standin.life) continue;
          if (spec.shape === 'spray' && !spec.heal) {
            const kind = sprayKind(spec);
            if (!this.standin[kind === 'scald' ? 'steam' : kind]) continue;
          }
          this.beam(x, g + socketHeight(x, y, t), y, dv.x2[k], dv.y2[k], specPal(spec), .22, t);
          continue;
        }
        // a post on a rune ring, its orb in the spell's colour; its channel from the orb
        B.circle(B.tintBuf, x, y, 0.65, 0.1, SG.deep, 0.9);
        B.ring(B.tintBuf, x, y, 0, 0.65, SG.mid, 0.25);
        B.slab(x - 0.12, y, x + 0.12, y, 0.24, 1.1, lin('#6a5478'), lin('#9a80b0'));
        const top = g + 1.35, pulse = 0.8 + 0.2 * Math.sin(t * 8 + k);
        B.ball(x, top, y, 0.2, scale(P.light, 1.2));
        B.blob(B.glowBuf, x, top, y, 0.5, P.mid, 0.8 * pulse);
        if (dv.chan[k] > 0) this.beam(x, top, y, dv.x2[k], dv.y2[k], P, 0.22, t, look === EL.lightning);
        f.lights?.add(x, top, y, new THREE.Color(...P.mid), 1.5, 5);
      } else if (ty === DEVICE.glyph || ty === DEVICE.lineglyph) {
        if (!this.standin.sigil) continue;
        const draw = glyphProgress(w, k), armed = dv.timer[k] <= 0, pulse = armed ? 0.75 + 0.25 * Math.sin(t * 5 + k) : 1;
        if (ty === DEVICE.glyph) {
          const r = glyphRadiusOf(w, dv.owner[k]);
          B.circle(B.tintBuf, x, y, r, 0.12, armed ? P.deep : SG.deep, 0.95, -Math.PI / 2, -Math.PI / 2 + TAU * draw);
          B.circle(B.tintBuf, x, y, r * 0.62, 0.07, SG.deep, 0.8 * draw);
          if (armed) { B.ring(B.tintBuf, x, y, 0, r, P.mid, 0.4 * pulse); B.ring(B.glowBuf, x, y, r * 0.55, r * 0.7, P.light, 0.5 * pulse); }
          else B.circle(B.tintBuf, x, y, r * (1.6 - draw * 0.6), 0.06, SG.mid, 0.4 + 0.4 * draw);
        } else {
          const x2 = dv.x2[k], y2 = dv.y2[k];
          B.strip(B.tintBuf, x, y, x + (x2 - x) * draw, y + (y2 - y) * draw, 0.55, armed ? P.mid : SG.mid, armed ? 0.55 * pulse : 0.4);
          B.strip(B.tintBuf, x, y, x + (x2 - x) * draw, y + (y2 - y) * draw, 0.12, armed ? P.deep : SG.deep, 0.95);
        }
      } else if (ty === DEVICE.orbital) {
        if (!this.standin.orbit) continue;
        const o = dv.owner[k];
        if (o < 0 || !w.bodies.kind[o]) continue;
        const [ox, oy] = at(o), R = STRUCT.orbitRadius, og = this.ground(ox, oy);
        for (let p = 0; p < dv.charges[k]; p++) {
          const a = orbitAngle(w, k, p) * TAU, px = ox + Math.cos(a) * R, py = oy + Math.sin(a) * R, h = og + 1.4 + 0.08 * Math.sin(t * 4 + p);
          B.ball(px, h, py, 0.26, scale(P.light, 1.1), look === EL.earth);
          B.blob(B.glowBuf, px, h, py, 0.5, P.mid, 0.6);
          B.ring(B.tintBuf, px, py, 0, 0.3, P.deep, 0.55);
        }
      }
    }
  }

  // ---- channels and missiles ---------------------------------------------------------------------------------------
  /**
   * A beam's ribbon from (x, h, y) level to the floor point (ex, ey), a strip on the floor under it, a glow at the end.
   * Level, as the sim is flat: a beam stopped by a terrace's wall ends on the wall's face, not up on the terrace.
   */
  private beam(x: number, h: number, y: number, ex: number, ey: number, P: Pal, wd: number, t: number, crackle = false): void {
    const B = this.batch, eh = h, flick = 0.85 + 0.15 * Math.sin(t * 40);
    const pts: [number, number, number][] = crackle ? zig([x, h, y], [ex, eh, ey], Math.floor(t * 30), 0.25) : [[x, h, y], [ex, eh, ey]];
    B.strip(B.tintBuf, x, y, ex, ey, wd * 2.2, P.deep, 0.35);
    B.ribbon(B.tintBuf, pts, wd * 1.8, P.deep, 0.6);
    B.ribbon(B.glowBuf, pts, wd, P.light, 1.0 * flick);
    B.ribbon(B.glowBuf, pts, wd * 0.35, WHITE, 0.8 * flick);
    B.blob(B.glowBuf, ex, eh, ey, wd * 3, P.mid, 0.9 * flick);
    B.ring(B.tintBuf, ex, ey, 0, wd * 2.4, P.deep, 0.5);
  }

  private channels(w: World, f: StandinFrame, at: (i: number) => [number, number]): void {
    const s = w.seats, b = w.bodies, B = this.batch, t = f.t;
    for (let i = 0; i < MAX_SEATS; i++) {
      if (!s.active[i] || !b.kind[i]) continue;
      if (s.phase[i] === PHASE.charge) {
        // Earth's Force charging: a rock growing at the staff (plain Earth's is fx/earth.ts's)
        const cs = specOf(w, i);
        if (!this.standin.earth && cs.form === EL.earth && cs.shape === 'missile' && !cs.heal && (!cs.look || cs.look === EL.earth) && !Array.from(cs.counts).some((c, e) => c > 0 && e !== EL.earth - 1)) continue;
        if (!this.standin.earth && this.carriedCharge?.(cs)) continue;
        if (!this.standin.life && isLifeCharge(cs)) continue;   // the healing missile's seed (life.ts)
        const [x, y] = at(i), a = Math.atan2(s.aimY[i], s.aimX[i]), k = Math.min(1, s.chanTicks[i] / 60), px = x + Math.cos(a) * 0.7, py = y + Math.sin(a) * 0.7;
        B.ball(px, this.ground(x, y) + STAFF_H, py, 0.15 + 0.3 * k, ROCK_COL, true, undefined, 1, t * 3);
        B.ring(B.tintBuf, px, py, 0, 0.3 + 0.4 * k, palOf(EL.earth).deep, 0.4);
        continue;
      }
      if (s.phase[i] !== PHASE.channel) continue;
      const spec = specOf(w, i);
      const from: [number, number][] = [at(i)], ends: [number, number][] = [[s.chanEndX[i], s.chanEndY[i]]];
      for (let q = 0; q < from.length; q++) {
        const [x, y] = from[q], [ex, ey] = ends[q], P = specPal(spec), g = this.ground(x, y), ang = Math.atan2(ey - y, ex - x);
        if (spec.shape === 'spray') {
          const look = spec.look || spec.form;
          if (look === EL.fire && !spec.scald && !spec.heal && !this.standin.fire) continue;   // fire.ts
          if (look === EL.cold && !spec.scald && !spec.heal && !this.standin.cold) continue;   // the Frost spray (fire.ts, element 'cold')
          if (look === EL.water && !spec.scald && !spec.heal && !spec.freeze && !this.standin.water) continue;   // the Water spray (fire.ts, element 'water')
          if (spec.scald && !spec.heal && !this.standin.steam) continue;   // the Scalding spray (fire.ts, element 'steam')
          if (isLifeSpray(spec) && !this.standin.life) continue;   // the Healing spray (life.ts)
          const n = Math.max(1, Math.min(5, spec.sizeN || 1)), { half, range } = sprayDrop(n);
          const face = Math.atan2(s.aimY[i], s.aimX[i]), reach = Math.min(range, Math.hypot(ex - x, ey - y));
          B.ring(B.tintBuf, x, y, 0.3, reach, P.mid, 0.55, P.deep, 0.35, face - half, face + half);
          B.circle(B.tintBuf, x, y, range, 0.07, P.deep, 0.6, face - half, face + half);
          B.strip(B.tintBuf, x + Math.cos(face - half) * 0.3, y + Math.sin(face - half) * 0.3, x + Math.cos(face - half) * range, y + Math.sin(face - half) * range, 0.07, P.deep, 0.6);
          B.strip(B.tintBuf, x + Math.cos(face + half) * 0.3, y + Math.sin(face + half) * 0.3, x + Math.cos(face + half) * range, y + Math.sin(face + half) * range, 0.07, P.deep, 0.6);
          // the stream in the air: streaks flowing out along the cone
          for (let p = 0; p < 18; p++) {
            const ph = (t * 2.2 + hash(p, i)) % 1, a = face + (hash(p, i, 1) * 2 - 1) * half * 0.85, r0 = 0.5 + ph * (reach - 0.5), r1 = Math.min(reach, r0 + 0.6);
            const h0 = g + STAFF_H - ph * 0.9, h1 = h0 - 0.15;
            B.ribbon(B.glowBuf, [[x + Math.cos(a) * r0, h0, y + Math.sin(a) * r0], [x + Math.cos(a) * r1, h1, y + Math.sin(a) * r1]], 0.12 + 0.2 * ph, P.light, 0.8 * (1 - ph * 0.6));
          }
          f.lights?.add(x + Math.cos(face) * reach * 0.5, g + 1, y + Math.sin(face) * reach * 0.5, new THREE.Color(...P.mid), 3, 6);
        } else if (spec.shape === 'beam') {
          if (beamLook(spec) >= 0 && !this.standin.arcane) continue;   // arcane.ts (Arcane's beam, and the elements it carries)
          if (isLifeBeam(spec) && !this.standin.life) continue;   // life.ts
          const sx = x + Math.cos(ang) * 0.6, sy = y + Math.sin(ang) * 0.6;
          this.beam(sx, g + BEAM_H, sy, ex, ey, P, SHAPES.beamWidth * (0.8 + 0.1 * spec.power), t);
          f.lights?.add(ex, this.ground(ex, ey) + 1, ey, new THREE.Color(...P.mid), 4, 6);
        } else if (spec.shape === 'arc') {
          // the arcs themselves come as zaps (events); a crackle at the staff while it's held
          B.blob(B.glowBuf, x + Math.cos(ang) * 0.6, g + STAFF_H, y + Math.sin(ang) * 0.6, 0.45 + 0.1 * Math.sin(t * 50), P.light, 0.9);
        }
      }
    }
  }

  private missiles(w: World, f: StandinFrame): void {
    const m = w.missiles, B = this.batch, t = f.t;
    for (let j = 0; j < MAX_MISSILES; j++) {
      if (!inFlight(w, j)) continue;
      if (shotKind(w, j) || isArrow(w, j) || m.type[j] === MISSILE.pot || m.type[j] === MISSILE.ham) continue;   // fx/weapons.ts, fx/arrows.ts, fx/goblin-jobs.ts
      if (!this.standin.earth && plainRock(w, j)) continue;   // fx/earth.ts
      if (!this.standin.ice && this.iceShard?.(w, j)) continue;   // fx/ice-stream.ts
      if (!this.standin.earth && this.carriedRock?.(w, j)) continue;   // a carried look (missile-look.ts)
      if (!this.standin.life && isLifeSeed(w, j)) continue;   // the healing missiles and shards (life.ts)
      const x = m.x[j] + m.vx[j] * f.alpha / 60, y = m.y[j] + m.vy[j] * f.alpha / 60, ty = m.type[j], r = m.r[j], h = this.air.slot(w, j, f.alpha / 60) + MISSILE_H;
      const sp = Math.hypot(m.vx[j], m.vy[j]) || 1, ux = m.vx[j] / sp, uy = m.vy[j] / sp;
      const lead = m.look[j] || leadOf(m.els, j), coat = leadOf(m.els, j, EL.earth, ty === 2 ? EL.ice : 0, ty === 2 ? EL.water : 0, ty === 2 ? EL.cold : 0);
      const P = m.flags[j] & 1 ? palOf(EL.life) : palOf(lead), C = coat ? palOf(coat) : P;
      // its mark on the floor: where it is
      B.ring(B.tintBuf, x, y, 0, r * 1.1, C.deep, 0.45);
      const tl = Math.min(2.6, sp * 0.12), tx = x - ux * tl, ty2 = y - uy * tl;
      if (ty === 1) {
        // a rock: shaded, tumbling, a dust (or coat) trail
        B.ball(x, h, y, r * 1.15, ROCK_COL, true, undefined, 1, t * 9 + j);
        B.ribbon(B.tintBuf, [[x, h, y], [tx, h, ty2]], r * 1.6, coat ? C.mid : lin('#8a7a68'), 0.55, coat ? C.mid : lin('#8a7a68'), 0, r * 0.4);
        if (coat) B.blob(B.glowBuf, x, h, y, r * 2.4, C.mid, 0.6);
      } else if (ty === 2) {
        // an ice shard: long along its flight
        B.ball(x, h, y, r * 0.75, ICE_COL, false, [ux, uy], 2.8);
        B.ribbon(B.glowBuf, [[x, h, y], [tx, h, ty2]], r * 0.9, palOf(EL.ice).light, 0.7, palOf(EL.ice).light, 0, 0);
      } else {
        // a bolt (or a healing stone): a glowing ball in its colour
        const Q = ty === 3 ? palOf(EL.life) : P;
        B.ribbon(B.tintBuf, [[x, h, y], [tx, h, ty2]], r * 1.7, Q.deep, 0.6, Q.deep, 0, r * 0.2);
        B.ribbon(B.glowBuf, [[x, h, y], [tx, h, ty2]], r * 1.3, Q.light, 0.9, Q.mid, 0, r * 0.2);
        B.blob(B.tintBuf, x, h, y, r * 1.5, Q.deep, 0.6, 0.2);
        B.blob(B.glowBuf, x, h, y, r * 2.2, Q.mid, 1.0);
        B.blob(B.glowBuf, x, h, y, r * 0.8, scale(Q.light, 1.6), 1.0, 0.6);
        f.lights?.add(x, h, y, new THREE.Color(...Q.mid), 3, 5);
      }
    }
  }

  // ---- on bodies ------------------------------------------------------------------------------------------------------
  private onBodies(w: World, f: StandinFrame, at: (i: number) => [number, number]): void {
    const s = w.seats, b = w.bodies, B = this.batch, t = f.t;
    for (let i = 0; i < MAX_SEATS; i++) {
      if (!s.active[i] || !b.kind[i]) continue;
      const [x, y] = at(i), g = this.ground(x, y), r = b.r[i];
      if (s.ward[i] && this.standin.shield) {
        const kind = s.ward[i], P = kind === WARD.stone ? palOf(EL.earth) : palOf(leadOf(s.wardEls, i, EL.shield) || EL.shield);
        const sh = 0.85 + 0.15 * Math.sin(t * 5 + i);
        B.band(B.tintBuf, x, g, y, r + 0.35, g + 2.6, P.mid, 0.5 * sh, 0.12, r + 0.15);
        B.circle(B.tintBuf, x, y, r + 0.35, 0.1, P.deep, 0.9);
        B.band(B.glowBuf, x, g + 0.02, y, r + 0.36, g + 0.25, P.light, 0.6 * sh, 0);
      }
      if (this.standin.aura && s.aura[i] > 0) {
        const P = palOf(leadOf(s.auraEls, i, EL.sigil) || EL.sigil), pulse = 0.75 + 0.25 * Math.sin(t * 4 + i);
        B.ring(B.tintBuf, x, y, 0.55, 1.05, P.mid, 0.0, P.mid, 0.45 * pulse);
        B.circle(B.tintBuf, x, y, 1.05, 0.08, P.deep, 0.9);
        for (let p = 0; p < 6; p++) { const ph = (t * 0.8 + hash(p, i)) % 1, a = hash(p, i, 2) * TAU + t; B.blob(B.glowBuf, x + Math.cos(a) * 0.8, g + ph * 2.4, y + Math.sin(a) * 0.8, 0.12, P.light, 1 - ph); }
      }
      if (this.standin.orbit) for (let p = 0; p < s.motes[i]; p++) {
        const a = t * 1.8 + (p / Math.max(1, s.motes[i])) * TAU, SG = palOf(EL.sigil);
        const mx = x + Math.cos(a) * 0.8, my = g + 1.9 + 0.1 * Math.sin(t * 3 + p), mz = y + Math.sin(a) * 0.8;
        B.ball(mx, my, mz, 0.14, scale(SG.light, 1.1));
        B.blob(B.tintBuf, mx, my, mz, 0.3, SG.mid, 0.5, 0);
      }
      // a guard raised: an arc in front
      if (this.standin.guards && s.guard[i] && s.guardT[i] > 0) {
        const a = Math.atan2(s.aimY[i], s.aimX[i]), P = palOf(EL.shield);
        B.ring(B.tintBuf, x, y, r + 0.3, r + 0.55, P.mid, 0.7, P.deep, 0.7, a - 0.9, a + 0.9);
      }
    }
    // statuses, on every body
    for (let i = 0; i < MAX_BODIES; i++) {
      if (!b.kind[i]) continue;
      const frost = this.standin.cold && (b.frozen[i] > 0 || b.chill[i] > 0.05);
      if (!frost && !b.burn[i] && !b.wet[i] && !b.stun[i]) continue;
      const [x, y] = at(i), g = this.ground(x, y), r = b.r[i], h = b.kind[i] === KIND.wizard ? 2.7 : Math.max(1.6, Math.min(3.8, r * 6));
      if (frost && b.frozen[i] > 0) { const P = palOf(EL.ice); B.band(B.tintBuf, x, g, y, r + 0.25, g + h * 0.95, P.mid, 0.55, 0.4, r + 0.15); B.band(B.glowBuf, x, g, y, r + 0.26, g + h * 0.95, P.light, 0.15, 0.35, r + 0.16); }
      else if (frost) B.circle(B.tintBuf, x, y, r + 0.2, 0.1, palOf(EL.cold).mid, 0.4 + 0.5 * Math.min(1, b.chill[i]));
      if (flames(w, i)) {
        const P = palOf(EL.fire);
        for (let p = 0; p < 5; p++) { const ph = (t * 1.6 + hash(p, i)) % 1, a = hash(p, i, 1) * TAU; B.blob(B.glowBuf, x + Math.cos(a) * r * 0.7, g + h * (0.3 + 0.7 * ph), y + Math.sin(a) * r * 0.7, 0.22 * (1 - ph) + 0.06, ph < 0.4 ? P.light : P.mid, 1 - ph); }
      }
      if (b.wet[i] > 0) { const P = palOf(EL.water); if (!wading(w, i) && surfAt(w, b.x[i], b.y[i]) !== SURF.water) B.ring(B.tintBuf, x, y, 0, r + 0.25, P.deep, 0.35 * Math.max(0.4, b.soak[i])); for (let p = 0; p < 3; p++) { const ph = (t * 1.2 + hash(p, i)) % 1, a = hash(p, i, 4) * TAU; B.blob(B.tintBuf, x + Math.cos(a) * r, g + h * 0.8 * (1 - ph), y + Math.sin(a) * r, 0.07, P.mid, 0.8); } }
      if (b.stun[i] > 0) { const P = palOf(EL.shield); for (let p = 0; p < 3; p++) { const a = t * 4 + (p / 3) * TAU; B.blob(B.glowBuf, x + Math.cos(a) * 0.45, g + h + 0.2, y + Math.sin(a) * 0.45, 0.13, P.light, 1); } }
    }
  }

  // ---- telegraphs and previews -----------------------------------------------------------------------------------------
  private telegraphs(w: World, t: number): void {
    const b = w.bodies, B = this.batch, enc = w.enc;
    // (Survive's portals have their own look: view3d/survive.ts)
    if (enc.state[0] && !w.run) for (let p = 0; p < MAX_PORTALS; p++) {
      if (!enc.total[p]) continue;
      B.ring(B.tintBuf, enc.px[p], enc.py[p], 0, 1.2, lin('#2a0d33'), 0.6);
      B.circle(B.glowBuf, enc.px[p], enc.py[p], 1.2, 0.12, PORTAL, 0.6 + 0.3 * Math.sin(t * 6 + p));
    }
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      if (b.kind[i] !== KIND.enemy) continue;
      const rolling = slamRolling(w, i);
      if (rolling >= 0) {
        // the circle stays till the shockwave has crossed it, dying away behind it. why: code/2026-12-25-circle-till-the-wave-has-passed
        const r = ARCHETYPES[b.arch[i]].slamRadius ?? 2, k = 1 - 0.7 * rolling;
        B.shade(B.tintBuf, b.lockX[i], b.lockY[i], r, SLAM, k);
      }
      if (b.ai[i] === AI.dash && ARCHETYPES[b.arch[i]].charge && !ARCHETYPES[b.arch[i]].charge!.leaps && !ARCHETYPES[b.arch[i]].charge!.thorns) B.strip(B.tintBuf, b.x[i], b.y[i], b.lockX[i], b.lockY[i], b.r[i] * 2, SLAM, 0.2); // what is left of a charge
      if (b.ai[i] !== AI.windup) continue;
      const a = ARCHETYPES[b.arch[i]], f = Math.min(1, b.aiT[i] / Math.max(1, windupOf(w, i) * 60));
      if (charging(w, i)) {
        if (a.charge!.leaps) continue; // (small: the crouch says it)
        const x = b.x[i], y = b.y[i], ex = b.lockX[i], ey = b.lockY[i];
        if (a.charge!.thorns) { B.scuff(B.tintBuf, x, y, ex, ey, b.r[i] * 1.9, EARTH, (0.06 + 0.07 * f) * hourK()); continue; } // (a boar's: earth that begins to stir. Its pawing says the rest. A middling brown: in the evening the picture's dark end is steep, and a dark one came out black)
        B.strip(B.tintBuf, x, y, ex, ey, b.r[i] * 2, SLAM, 0.12); // as wide as who comes down it, filling as he gets ready
        B.strip(B.tintBuf, x, y, x + (ex - x) * f, y + (ey - y) * f, b.r[i] * 2, SLAM, 0.16);
      } else if (a.attack === ATTACK.slam) {
        B.shade(B.tintBuf, b.lockX[i], b.lockY[i], a.slamRadius ?? 2, SLAM, 0.65 + 0.35 * f);
      } else if (a.attack === ATTACK.grab) {
        B.strip(B.tintBuf, b.x[i], b.y[i], b.lockX[i], b.lockY[i], 0.18, GRAB, 0.25 + 0.25 * f);
      } else if (a.attack === ATTACK.melee && a.heavy) {
        // (anyone smaller shows his blow by how he moves. why: design/2026-12-26-quiet-warnings)
        const reach = a.reach + b.r[i] + 0.5, face = b.face[i] * TAU;
        B.ring(B.tintBuf, b.x[i], b.y[i], 0, reach, ENEMY, 0.05, ENEMY, 0.1 + 0.25 * f, face - 0.6, face + 0.6);
      }
    }
  }

  /** Dashes from a to b, faint: a wall that would be refused. */
  private brokenLine(a: [number, number], b: [number, number]): void {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / BROKEN.period));
    for (let q = 0; q < n; q++) {
      const k = q / n, m = (q + BROKEN.dash) / n;
      const x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, ex = a[0] + (b[0] - a[0]) * m, ey = a[1] + (b[1] - a[1]) * m;
      this.batch.strip(this.batch.aimBuf, x, y, ex, ey, 0.3, REFUSED, 0.9);
      this.batch.sheet(this.batch.aimBuf, x, y, ex, ey, 0.7, REFUSED, 0.4, REFUSED, 0.05); // a stump of a wall, so it shows on any floor
    }
  }

  /**
   * Where a rock held charging would splash: its true size, on whoever or whatever it would strike. The part the hit reaches is
   * marked in full, and past it a fainter edge round what only gets the status. Everyone sees it, so that a friend knows what is about to be hit.
   */
  private splashMark(w: World, i: number, own: boolean): void {
    const spec = specOf(w, i), m = heldSplash(w, i, spec, Math.min(1, w.seats.chanTicks[i] / chargeTicks(spec)));
    if (!m) return;
    const B = this.batch, el = specEl(spec), a = own ? 1 : FRIEND_MARK, [r1, r2, r3] = m.rings;
    markDisc(B, m.x, m.y, r1, el, a);
    for (const r of [r2, r3]) if (r > r1 + 0.01) markDisc(B, m.x + m.dx * r * SHAPES.splashAhead, m.y + m.dy * r * SHAPES.splashAhead, r, el, 0.4 * a);
  }

  /**
   * Whom a queued ward or buff will land on when that is not yourself: the spell's element round the feet of the friend or the
   * soldier. No mark: it lands on you. why: design/2026-12-29-ward-the-soldiers-beside-you
   */
  private wearerMark(w: World, i: number, at: (i: number) => [number, number]): void {
    const s = w.seats;
    if (i < 0 || i >= MAX_SEATS || !s.active[i] || s.phase[i] !== PHASE.idle || s.prevButtons[i] & (BTN.area | BTN.force | BTN.weapon)) return;
    const to = selfReaches(w, i);
    if (!to) return;
    // (a ward or a buff shows what it is made with, not only that it is one; Yrsa's cloak hangs wide of her feet)
    const [x, y] = at(to.on), form = to.spec.form, holds = holdsKing(w, to.on);
    markDisc(this.batch, x, y, w.bodies.r[to.on] + (holds ? 1.15 : 0.6), leadOf(Uint8Array.from(to.spec.counts), 0, form) || form, holds ? 1.8 : 1);
  }

  private previews(w: World, f: StandinFrame, at: (i: number) => [number, number]): void {
    const s = w.seats, B = this.batch;
    markTime(f.t, hourK(0.4));
    // every seat's held imbued burst (Shift+RMB held): its ring on yourself, else its cone or line toward the aim
    for (let i = 0; i < MAX_SEATS; i++) {
      if (!s.active[i] || !s.weaponArm[i] || !(s.prevButtons[i] & BTN.weapon) || !s.queueLen[i] || s.phase[i] !== PHASE.idle) continue;
      // (a fixture in a wall: its half-ring over the field, wherever you aim)
      const walled = possessed(w, i) && !w.mode.possession!.open;
      const d = Math.hypot(s.aimX[i], s.aimY[i]), onMe = walled || (possessed(w, i) ? onFixture(w, i) : d <= SHAPES.selfBurst);
      let spec: SpellSpec;
      try { const cast = onMe ? 'area' : 'conjure'; spec = compile(heldQueue(w, i, cast), cast); } catch { continue; }
      if (spec.shape === 'todo') continue;
      const el = specEl(spec), [x, y] = at(i), a = i === f.localSeat ? 1 : FRIEND_MARK;
      const share = heldShare(w, i);
      if (onMe) {
        const r = ringRadius(w, i, spec, share);
        if (walled) markFan(B, x, y, r, -Math.PI / 2, Math.PI / 2, el, a); else markDisc(B, x, y, r, el, a);
        continue;
      }
      const st = imbueStretch(d), palm = spec.shape === 'palm', fan = burstShape(w, i, spec, share), reach = palm ? palmReach(spec, st) : fan.reach, face = Math.atan2(s.aimY[i], s.aimX[i]);
      if (imbueLine(spec)) {
        markLane(B, [[x, y], [x + Math.cos(face) * reach, y + Math.sin(face) * reach]], burstLineHalf(w, i, spec), el, a, true);
        continue;
      }
      const half = (palm ? palmHalf(st, spec.power) : fan.half) * TAU;
      markFan(B, x, y, reach, face, half, el, a);
    }
    for (let i = 0; i < MAX_SEATS; i++) if (s.active[i] && s.phase[i] === PHASE.charge) this.splashMark(w, i, i === f.localSeat);
    aimedAt.clear();
    this.wearerMark(w, f.localSeat, at);
    // the local seat's Place (Area held) or turret (Force held) preview
    const i = f.localSeat;
    if (i < 0 || i >= MAX_SEATS || !s.active[i] || !s.queueLen[i] || s.phase[i] !== PHASE.idle) return;
    const held = !!(s.prevButtons[i] & BTN.area), aiming = !held && !!(s.prevButtons[i] & BTN.force);
    if (!held && !aiming) return;
    const [bx, by] = at(i), dd = Math.hypot(s.aimX[i], s.aimY[i]);
    const [cx, cy] = aimSpot(w, i);
    if (aiming) {
      let spec: SpellSpec;
      try { spec = compile(queueOf(w, i), 'force'); } catch { return; }
      if (spec.shape !== 'turret') return;
      markDisc(B, cx, cy, 0.75, EL.sigil); markSpot(B, cx, cy, specEl(spec));
      return;
    }
    let placing: ReturnType<typeof heldPlace>;
    try { placing = heldPlace(w, i); } catch { return; }
    if (!placing || placing.spec.shape === 'todo') return;
    const { spec, short } = placing;
    const mat = spec.wall === WALL.rock ? ROCK_COL : spec.wall === WALL.ice ? ICE_COL : spec.wall === WALL.barrier ? GLASS_COL : specPal(spec).mid;
    const el = spec.wall === WALL.rock ? EL.earth : spec.wall === WALL.ice ? EL.ice : spec.wall === WALL.barrier ? EL.shield : specEl(spec);
    // A wall you couldn't pay for is drawn faint and broken, in the HUD's colour for a refused cast, until enough is back.
    const ghostWall = (pts: [number, number][]) => {
      if (!short) {
        // (an element carried by a glass wall lies along its foot)
        const carried = el === EL.shield ? spec.counts.findIndex((n, q) => n > 0 && q + 1 !== EL.shield && q + 1 !== EL.sigil) + 1 : 0;
        if (carried) markLane(B, pts, 0.42, carried, 0.7);
        markLane(B, pts, el === EL.shield ? 0.2 : 0.35, el);
      }
      for (let k = 0; k + 1 < pts.length; k++) {
        if (short) this.brokenLine(pts[k], pts[k + 1]);
        else B.sheet(B.aimBuf, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], 1.5, mat, 0.16, mat, 0);   // (a hint of its height)
      }
    };
    if (spec.shape === 'orbitals' || spec.shape === 'motes') {
      markDisc(B, bx, by, 0.85, el);
      return;
    }
    if (spec.shape === 'ring') {
      const r = STRUCT.ringRadius;
      if (short) { ghostWall(Array.from({ length: STRUCT.ringSegs + 1 }, (_, q): [number, number] => [bx + Math.cos((q * TAU) / STRUCT.ringSegs) * r, by + Math.sin((q * TAU) / STRUCT.ringSegs) * r])); return; }
      markDisc(B, bx, by, r, el);
      return;
    }
    if (spec.shape === 'arcwall') {
      const face = Math.atan2(s.aimY[i], s.aimX[i]), arc = arcShape(dd), half = arc.half * TAU, pts: [number, number][] = [];
      for (let q = 0; q <= 16; q++) { const a = face - half + (2 * half * q) / 16; pts.push([w.bodies.x[i] + Math.cos(a) * arc.r, w.bodies.y[i] + Math.sin(a) * arc.r]); }
      ghostWall(pts);
      return;
    }
    if (spec.shape === 'drawnwall') { ghostWall([[s.holdX[i], s.holdY[i]], [cx, cy]]); markSpot(B, cx, cy, el); return; }
    if (spec.shape === 'lineglyph') { markLane(B, [[s.holdX[i], s.holdY[i]], [cx, cy]], 0.4, EL.sigil); markSpot(B, cx, cy, el); return; }
    if (spec.shape === 'glyph') { markDisc(B, cx, cy, glyphRadiusOf(w, i), EL.sigil); markSpot(B, cx, cy, el); return; }
    const r = placeRadius(w, i, spec);
    // whoever a healing spring here would reach, at the infirmary: a ring round each, and they light up
    if (spec.shape === 'spring' && w.inf) for (const j of springFinds(w, cx, cy, r)) {
      const [hx, hy] = at(j);
      aimedAt.add(j);
      markDisc(B, hx, hy, 0.95, el);
    }
    markDisc(B, cx, cy, r, el); markSpot(B, cx, cy, el);
  }

  /** Whether a record's real effect draws it (one of its families isn't a stand-in). */
  private drawnElsewhere(r: Rec): boolean { return !!r.real?.some((f) => !this.standin[f]); }

  // ---- events ---------------------------------------------------------------------------------------------------------
  private events(w: World, f: StandinFrame): void {
    const B = this.batch, now = f.t;
    for (const r of this.notes.recs) {
      const age = now - r.tick / 60;
      if (age < 0 || age > r.life) continue;
      const k = age / r.life, fade = 1 - k, P = r.heal ? palOf(EL.life) : palOf(r.look);
      switch (r.kind) {
        case 'wallBreak': wallDebris(B, r.x, r.y, r.look === EL.ice, age); break;
        case 'slam': {
          if (this.drawnElsewhere(r)) break;
          // the shockwave: dust rolling out over the floor
          const grow = Math.min(1, age / 0.22);
          B.wave(B.tintBuf, r.x, r.y, r.r * (0.3 + 0.7 * grow), 0.7, DUST, 0.5 * fade * fade);
          break;
        }
        case 'burst': {
          if (this.drawnElsewhere(r)) break;
          // the sim hits the whole disc at once: its rim stands at the full radius from the first frame, a wave runs out to it
          const grow = Math.min(1, age / 0.22), rr = r.r * (0.3 + 0.7 * grow);
          B.ring(B.tintBuf, r.x, r.y, 0, r.r, P.mid, 0.2 * fade, P.deep, 0.4 * fade);
          B.circle(B.tintBuf, r.x, r.y, r.r, 0.22, P.deep, 0.95 * fade);
          B.circle(B.glowBuf, r.x, r.y, r.r, 0.08, P.light, fade);
          if (grow < 1) B.circle(B.glowBuf, r.x, r.y, rr, 0.18, P.light, 0.8);
          // a short wall of light rising off the rim
          const g = this.ground(r.x, r.y);
          if (grow < 1 || k < 0.5) B.band(B.glowBuf, r.x, g, r.y, rr, g + 0.9 * (1 - k), P.light, 0.5 * fade, 0);
          break;
        }
        case 'imbue': {
          if (this.drawnElsewhere(r)) break;
          const grow = Math.min(1, age / 0.15), reach = r.r * grow, face = Math.atan2(r.y2 - r.y, r.x2 - r.x);
          if (r.line) {
            const ex = r.x + Math.cos(face) * reach, ey = r.y + Math.sin(face) * reach, nx = -Math.sin(face) * SHAPES.imbueLineHalf, ny = Math.cos(face) * SHAPES.imbueLineHalf;
            B.strip(B.tintBuf, r.x, r.y, ex, ey, SHAPES.imbueLineHalf * 2, P.mid, 0.6 * fade, P.deep, 0.45 * fade);
            B.strip(B.tintBuf, r.x + nx, r.y + ny, ex + nx, ey + ny, 0.12, P.deep, fade);
            B.strip(B.tintBuf, r.x - nx, r.y - ny, ex - nx, ey - ny, 0.12, P.deep, fade);
            B.strip(B.glowBuf, r.x, r.y, ex, ey, 0.15, P.light, fade);
          } else {
            B.ring(B.tintBuf, r.x, r.y, 0.3, reach, P.mid, 0.55 * fade, P.deep, 0.4 * fade, face - r.half, face + r.half);
            B.circle(B.tintBuf, r.x, r.y, reach, 0.18, P.deep, 0.95 * fade, face - r.half, face + r.half);
            B.circle(B.glowBuf, r.x, r.y, reach, 0.08, P.light, fade, face - r.half, face + r.half);
          }
          break;
        }
        case 'zap': {
          if (!r.heal && (r.look || EL.lightning) === EL.lightning && !this.standin.lightning) break;   // lightning.ts
          const Q = r.heal ? palOf(EL.life) : r.look === EL.fire ? palOf(EL.fire) : palOf(EL.lightning);
          const ga = this.ground(r.x, r.y), gb = this.ground(r.x2, r.y2);
          const pts = zig([r.x, ga + STAFF_H, r.y], [r.x2, gb + 1.1, r.y2], r.tick + r.who * 7, 0.35);
          B.ribbon(B.tintBuf, pts, 0.34, Q.deep, 0.75 * fade);
          B.ribbon(B.glowBuf, pts, 0.16, Q.light, fade);
          B.ribbon(B.glowBuf, pts, 0.06, WHITE, fade);
          B.blob(B.glowBuf, r.x2, gb + 1.1, r.y2, 0.6, Q.mid, fade);
          B.ring(B.tintBuf, r.x2, r.y2, 0, 0.5, Q.deep, 0.5 * fade);
          f.lights?.add(r.x2, gb + 1.2, r.y2, new THREE.Color(...Q.mid), 6 * fade, 6);
          break;
        }
        case 'strike': {
          if (!this.standin.lightning) break;   // lightning.ts
          const Q = palOf(EL.lightning), g = this.ground(r.x, r.y), pts = zig([r.x + 0.6, g + 14, r.y - 0.3], [r.x, g, r.y], r.tick, 0.6);
          if (k < 0.5) { B.ribbon(B.glowBuf, pts, 0.25, Q.light, 1 - k * 2); B.ribbon(B.glowBuf, pts, 0.08, WHITE, 1 - k * 2); }
          B.ring(B.tintBuf, r.x, r.y, 0, 1.2, Q.deep, 0.5 * fade);
          B.circle(B.glowBuf, r.x, r.y, 1.2 * (0.5 + k), 0.1, Q.light, fade);
          f.lights?.add(r.x, g + 2, r.y, new THREE.Color(...Q.mid), 10 * fade, 10);
          break;
        }
        case 'back': this.blink.back(B, r, age); break;
        case 'ghost': this.blink.ghost(B, r, age); break;
        case 'blink': {
          if (this.drawnElsewhere(r)) break;   // the Spark guard's Retreat (guards.ts sparkGround)
          if (!this.standin.shield) { this.blink.draw(B, r, age); break; }
          const Q = palOf(EL.shield);
          B.strip(B.tintBuf, r.x, r.y, r.x2, r.y2, 0.5, Q.mid, 0.1 * fade, Q.mid, 0.5 * fade);
          B.circle(B.tintBuf, r.x, r.y, 0.6, 0.1, Q.deep, fade); B.circle(B.tintBuf, r.x2, r.y2, 0.6 + 0.6 * k, 0.12, Q.deep, fade);
          break;
        }
        case 'freeze': case 'shatter': {
          if (r.kind === 'shatter' && !this.standin.ice) break;   // ice-bodies.ts
          const Q = palOf(EL.ice), rr = r.kind === 'shatter' ? 0.4 + 1.4 * k : 0.9;
          B.circle(B.tintBuf, r.x, r.y, rr, 0.15, Q.deep, fade);
          B.ring(B.tintBuf, r.x, r.y, 0, rr, Q.mid, 0.35 * fade);
          if (r.kind === 'shatter') for (let p = 0; p < 8; p++) { const a = (p / 8) * TAU + hash(p, r.tick), g = this.ground(r.x, r.y); B.ball(r.x + Math.cos(a) * rr, g + 0.8 + 1.2 * k - 2 * k * k, r.y + Math.sin(a) * rr, 0.12 * fade + 0.02, ICE_COL, true, undefined, 1, a); }
          break;
        }
        case 'self': {
          // drawn by their own effects; the stand-in shows only while one of its parts is switched off
          const s = r.selfs ?? 0, on = (el: number): boolean => (s & (1 << el)) !== 0;
          const missing = (on(EL.cold) && this.standin.cold)   // Chill: the caster's frost bursts out (body-frost.ts); Burn always on the body
            || (on(EL.lightning) && this.standin.lightning)   // Shock (lightning.ts)
            || (on(EL.life) && this.standin.life)   // Heal (life.ts)
            || (on(EL.arcane) && this.standin.arcane)   // the dispel (arcane-nova.ts)
            || (on(EL.earth) && this.standin.earth)   // Bruise (earth-ground.ts)
            || (on(EL.water) && this.standin.water)   // Douse (water.ts)
            || ((s & 1) !== 0 && this.standin.steam)   // Scald (steam.ts)
            || (on(EL.ice) && this.standin.ice);   // Impale (ice-spikes.ts)
          if (!missing && s) break;
          const g = this.ground(r.x, r.y);
          B.band(B.glowBuf, r.x, g + 2.4 * k, r.y, 0.8, g + 2.4 * k + 0.5, P.light, 0.8 * fade, 0);
          B.circle(B.tintBuf, r.x, r.y, 0.9, 0.12, P.deep, fade);
          break;
        }
        case 'blow': {
          const face = Math.atan2(r.y2 - r.y, r.x2 - r.x), reach = Math.max(1, Math.hypot(r.x2 - r.x, r.y2 - r.y));
          B.ring(B.tintBuf, r.x, r.y, reach * 0.5, reach, P.mid, 0.0, P.deep, 0.45 * fade, face - 0.7, face + 0.7);
          break;
        }
        default:
      }
    }
  }
}

/** A zig-zag from a to b (3D points), jittered by `amp` u across, re-rolled by `seed`. */
export function zig(a: [number, number, number], b: [number, number, number], seed: number, amp: number): [number, number, number][] {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2], b[1] - a[1]), n = Math.max(3, Math.round(L / 0.6)), out: [number, number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n, j = i === 0 || i === n ? 0 : 1;
    out.push([a[0] + (b[0] - a[0]) * f + (hash(i, seed) - 0.5) * 2 * amp * j, a[1] + (b[1] - a[1]) * f + (hash(i, seed, 1) - 0.5) * 2 * amp * j, a[2] + (b[2] - a[2]) * f + (hash(i, seed, 2) - 0.5) * 2 * amp * j]);
  }
  return out;
}
