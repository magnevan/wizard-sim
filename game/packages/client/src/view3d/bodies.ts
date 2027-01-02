/**
 * The characters in the 3D view (the port to 3D, decision 2: docs/explorations/2026-11-25-port-3d-plan.md): every live
 * body is a pooled copy of its model standing in the scene, lit by the scene's sun, with no pixel pass. Posed by
 * art/model-pose.ts from the pose art/live-pose.ts picks for the body's rig state (bodies-track.ts):
 * facing, walk and run by the distance walked, turn steps, blows on their move sets, casts,
 * blocking, attacks with their contact frame on the game's hit, a downed wizard lying in the knock-down. The seat's
 * colours, the status tint and the white hit flash are material settings (model-pose.ts litLook). A warband body that
 * dies plays a fall where it died (art/death-falls.ts picks it), its weapon dropped beside it, lies still, then sinks into the ground. A shade leaves none (shades.ts).
 *
 * Bodies with no model (the imp, the straw goblin, brambles, sacks, the yard's soldiers and students) and
 * bodies whose model is still loading stand as a neutral grey capsule of about their size.
 *
 * Use: `new Bodies3D(parent)`, then each frame `update(world, alpha, now, toScene)`. A loop that steps the sim calls
 * beforeStep and afterStep round each shown step (as the GameView interface does); without them, update notices each
 * new tick itself, taking it as one step. No Pixi.
 */
import * as THREE from 'three';
import { AI, ARCH, ARCHETYPES, EL, KIND, MAX_BODIES, isBellPlace, isOx, charging, guardUp, heaving, shadowless, windupOf, soakOf, type World } from '@wizard-sim/sim';
import { heaveLean } from './wagons';
import type { RigKind, RigState } from '../art/rig-state';
import { restFace } from '../art/face-look';
import { castPoint, fxTime, instance, litLook, liveMeta, liveNow, model, pose, scopedKey, stringOf, type Inst, type LivePose, type Model, modelReady } from '../art/model-pose';
import { legsUnder, DEATH_EASE, deathFrom, deathRising, livePose, statusTint } from '../art/live-pose';
import type { InlaySpec } from '../art/inlay';
import { shiverOf } from '../art/thaw';
import { FALLS, FALL_EASE, FALL_TURN, fallAt, type FallPlan } from '../art/death-falls';
import { BodyTrack, modelOf, type Fallen } from './bodies-track';
import { WARM_CODE } from './fx/added';
import { growthOf } from './fx/ward-arc';
import type { BodyFx } from './fx/infusion';
import type { Limb } from './body-pick';
import { isRootFoe } from './furrow-foes';
import { isStagFoe } from './stag-foes';
import { isYokePart } from './furrow-yard';
import { isDoor } from './oath';
import { dropStraw, strawDummy } from './straw-dummy';

/**
 * World units per model unit: the pixel game's proportions (17 art px a model unit against 16 a world unit), so a body
 * stands as tall against the sim's radii and ranges as it did there. A goblin is 2.1 u (1.26 m at the kit's 0.6 m a
 * unit), the wizard 2.7 u (1.6 m).
 */
export const BODY_SCALE = 17 / 16;
/** A fallen body lies still this long after its knock-down, then sinks out of sight over DEATH_SINK s. */
const DEATH_HOLD = 1.6, DEATH_SINK = 0.8;
/** The dead whose models are of the dead already. */
const LONG_DEAD: ReadonlySet<number> = new Set([ARCH.skeleton, ARCH.deadDrummer, ARCH.deadKnight,
  ARCH.oathSword, ARCH.oathSpear, ARCH.oathShield]);
/** statusTint's wet colour: the 3D bodies show wet as litLook's sheen instead of a tint. */
const WET_TINT = 0xa8c4ff;
/** What a shade is darkened by while its goblin's model still loads; from then on view3d/shades.ts draws it. */
const SHADE = 0x121216;
/** s a beaten shade takes to come apart. */
export const SHADE_GONE = 0.9;
/** A stand-in's height (u) by rig, for bodies with no model. */
const STAND_IN_H: Record<RigKind, number> = { wizard: 2.7, goblin: 1.8, archer: 2.1, brute: 3.8, dummy: 2.4, bramble: 1.6, sack: 1.4, soldier: 3.0 };

/** The models the wardrobe wears (Bodies3D.wardrobe), and whose face: every other model's programs are among theirs. (One face stands for all, and the war-lord's has no picture to fetch.) */
const WARDROBE = [['wizard'], ['raider-hooded'], ['raider-hooded', 'war-lord']] as const;

/** One body as drawn: its holder (placed on the ground at the body's spot), and either a posed model or a stand-in. */
interface Shown { holder: THREE.Group; slug: string | null; inst: Inst | null; stand: THREE.Mesh | null; /** How much bigger than itself it is drawn, and when that was last eased (s). */ grow?: number; grownAt?: number; /** How far an enemy has settled where it stands, 0 to 1 (STANDS), and when that was last eased (s). */ stood?: number; stoodAt?: number; /** How high a leap still has it off the ground, u (LEAPS), and when that was last eased (s). */ air?: number; airAt?: number; /** How far a shield goblin has his shield up before him, 0 to 1, and when that was last eased (s). */ guard?: number; guardAt?: number; /** How much of that shield is gone since it burst, 0 to 1. */ burst?: number }
/** s in which one killed as it climbs out of the ground comes up to lie on it. */
const LOW_EASE = 0.35;
/** (`low`: u below the ground that it died at, still climbing out: dead-rise.ts) */
interface Fall extends Fallen { slug: string; t0: number; from: number; rise?: number; low?: number; last: LivePose; shown: Shown }

/**
 * How white a hit flashes a body (bodies-track.ts sets the level): a fresh hit 16 then 9 over its first 0.1 s, a hit
 * landing again within 0.35 s (a beam or spray held on it) 4 for 0.08 s. Every one of them flashes, so
 * a held channel flickers its target.
 */
// a falling fade, not a solid white blink
// a held spray or beam re-hits every few ticks: those repeat hits (level 4) only glimmer, or the rim never goes out
// soft, since the recoil carries the hit
const flashLevel = (f: number): number => (f >= 16 ? 0.5 : f >= 9 ? 0.26 : f >= 4 ? 0.06 : 0);

/** How far the ice shakes either way before it breaks, u, on a goblin. */
const SHIVER = 0.06;
/**
 * An enemy who stands: the models have no clip for it but the walk's first frame, so the back breathes (radians, radians a second)
 * and, with nobody to go for, the head turns another way every `looks` s, at most `turns` radians. s it takes to settle, and to leave it, and
 * the half-life of the gap between the standing pose and the walk.
 */
const STANDS = { breath: 0.05, often: 2.3, looks: 2.7, turns: 0.6, eases: 0.5, leaves: 0.2, blends: 0.08 } as const;
const NO_LEAP = { crouch: 0, up: 0 } as const;
/** A small one that leaps (archetypes.ts `leaps`): how far its back bends as it gets ready, radians; how high it goes, u; and how fast it comes down when it has hit somebody on its way, u/s. */
const LEAPS = { crouch: 0.5, high: 1, falls: 5 } as const;
/** The gang's chief before he runs: how far he leans into it, radians, and s of the run in which he straightens. */
const BRACES = { crouch: 0.42, straightens: 0.25 } as const;
/** How far body i is bent for its leap or its run now, and how high it is in it. */
export function leaping(w: World, i: number, alpha: number): { crouch: number; up: number } {
  const b = w.bodies, c = b.kind[i] === KIND.enemy ? ARCHETYPES[b.arch[i]].charge : undefined;
  if (!c || (!c.leaps && b.arch[i] !== ARCH.chief)) return NO_LEAP;
  const age = (b.aiT[i] + alpha) / 60;
  if (!c.leaps) return charging(w, i) ? { crouch: BRACES.crouch * Math.min(1, age / (windupOf(w, i) * 0.6)), up: 0 } : b.ai[i] === AI.dash ? { crouch: BRACES.crouch * Math.max(0, 1 - age / BRACES.straightens), up: 0 } : NO_LEAP;
  if (charging(w, i)) return { crouch: LEAPS.crouch * Math.min(1, age / (windupOf(w, i) * 0.7)), up: 0 };
  if (b.ai[i] !== AI.dash) return NO_LEAP;
  const k = Math.min(1, (age * b.speedMult[i]) / c.time);
  return { crouch: LEAPS.crouch * (1 - k), up: LEAPS.high * 4 * k * (1 - k) };
}
/** Which way body i looks now, from straight ahead: it holds each look, and turns to the next in half a second. */
function lookAbout(now: number, i: number): number {
  const at = now / STANDS.looks + i * 0.37, n = Math.floor(at), k = Math.min(1, ((at - n) * STANDS.looks) / 0.5);
  const way = (m: number): number => { const v = Math.sin(m * 12.9898 + i * 78.233) * 43758.5453; return (2 * (v - Math.floor(v)) - 1) * STANDS.turns; };
  return way(n - 1) + (way(n) - way(n - 1)) * k * k * (3 - 2 * k);
}

const UP = new THREE.Vector3(0, 1, 0), AXIS = new THREE.Vector3(), LIMB_A = new THREE.Vector3(), LIMB_B = new THREE.Vector3();

/** Has a copy of a model throw a shadow, or none (sim lamps.ts: those whose shadows were taken). A copy may have been somebody else's before. */
function throws(inst: Inst, yes: boolean): void {
  const own = inst.root.userData;
  if ((own.throwsNone ?? false) === !yes) return;
  own.throwsNone = !yes;
  inst.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = yes; });
}

export class Bodies3D {
  /** Everything this draws, under the parent the view gave. */
  readonly group = new THREE.Group();
  private track = new BodyTrack();
  /** The timed blows' hit-stops (hitstop.ts), for the camera's kick. */
  get stops() { return this.track.stops; }
  private shown: (Shown | null)[] = new Array(MAX_BODIES).fill(null);
  /** Spare copies of each model, by slug, to give the next body that needs one. */
  private spare = new Map<string, Inst[]>();
  private falls: Fall[] = [];
  /** The pose each frozen body froze in: ice is still, so it holds that pose until it thaws. */
  private frozenPose = new Map<number, LivePose>();
  /** What another effect held each body to as it was last drawn: a torchbearer falls out of that. */
  private lastFx: (BodyFx | null)[] = [];
  private standGeo = new THREE.CapsuleGeometry(0.5, 1, 4, 12);
  private standMats = new Set<THREE.MeshStandardMaterial>();
  private scale: number;
  /**
   * A body of each kind of look, every part showing: a wizard with each weapon and guard, which one carries hidden until
   * it is conjured, a goblin, and one with a face that moves. Drawn behind the loading screen, so their shaders are built there and not in the frame
   * of the first conjure or the first enemy. Never worn: disposing its materials would free the programs.
   * why: code/2026-12-21-wardrobe-warmup, code/2026-12-22-fight-programs
   */
  private wardrobe: Inst[] = [];

  constructor(parent: THREE.Object3D, opts: { scale?: number } = {}) {
    this.scale = opts.scale ?? BODY_SCALE;
    this.group.name = 'bodies';
    parent.add(this.group);
    this.track.onFall = (f) => this.onFall(f);
  }

  /** Makes the wardrobe, once its models have loaded. */
  async loadWardrobe(): Promise<void> {
    const ready = await Promise.all(WARDROBE.map(([slug]) => modelReady(slug)));
    if (this.wardrobe.length) return;
    this.wardrobe = WARDROBE.flatMap(([slug, face], k) => (ready[k] ? (face ? this.dressed(slug, ready[k]!, face) : this.copyOf(slug)) ?? [] : []));
    for (const inst of this.wardrobe) {
      // a bow's string, shaft and head hang outside the model's tree until a bow is drawn
      if (inst.bow) inst.root.add(...inst.bow.parts);
      inst.root.traverse((o) => { o.visible = true; });
    }
  }

  /** Puts the wardrobe in the scene (while the loading screen covers it) or takes it out. */
  showWardrobe(on: boolean): void {
    for (const { root } of this.wardrobe) if (on) this.group.add(root); else root.removeFromParent();
  }

  /** Call right before each shown sim step (interpolation runs from these positions). */
  /** Forget everybody: the world was put to another moment, which can be an earlier one (recording/stage.ts). */
  startOver(): void {
    for (const d of this.falls) this.free(d.shown);
    this.falls.length = 0; this.frozenPose.clear(); this.lastFx = []; this.risenAt.fill(-1e6);
    for (let i = 0; i < MAX_BODIES; i++) this.release(i);
    this.track = new BodyTrack();
    this.track.onFall = (f) => this.onFall(f);
  }

  beforeStep(real: World): void { this.track.beforeStep(real); }
  /** What another effect does to body i, drawn at sim (x, y), this frame (the infusion: fx/infusion.ts bodyFx). */
  fx: ((i: number, x: number, y: number) => BodyFx | null) | null = null;
  /** The height body i is drawn at where it stands in water (view3d/wade.ts), from the height of the ground there. */
  sinks: ((i: number, x: number, y: number, h: number) => number) | null = null;
  /** Where body i is drawn instead of where it is, false inside a lotus, or null for normal movement. */
  standAt: ((i: number) => readonly [number, number] | false | null) | null = null;

  /** A rim of light on a body, over whatever else holds it (0..1, as BodyFx's flash). */
  glow: ((i: number) => number) | null = null;

  /** Whether body i is dead and somebody holds it up (sim trip.ts bonds): the green burns in its chest, and one that was no skeleton goes grey. */
  risen: ((i: number) => boolean) | null = null;
  /** The sim tick at which each body was last held up. */
  private readonly risenAt = new Float64Array(MAX_BODIES).fill(-1e6);
  /** What a risen body shows (BodyUniforms.risen), with the green out once it has fallen again. */
  private showRisen(inst: Inst, who: number, arch: number, tick: number, burns: number): void {
    const since = tick - this.risenAt[who];   // (they fall a little after whoever held them)
    inst.risen.value.set(since >= 0 && since < 30 && !LONG_DEAD.has(arch) ? 1 : 0, burns);
  }

  /** Call right after each shown sim step: its hits, blows, casts and deaths. */
  afterStep(real: World): void { this.track.afterStep(real); }
  /** Call after each step played again by a rollback: a death it brings that wasn't shown gets its fall (onFall leaves out the ones that were). */
  replayStep(real: World): void { this.track.replayStep(real); }

  /**
   * Poses and places every body for this frame. `alpha` is how far toward the next step, `now` real time (ms),
   * `toScene` turns a sim ground point into the scene position of the ground there. `nudge` is an offset per body
   * (sim u) added to where it stands: the view's eased rollback correction, so the models move with the camera,
   * the HUD and the effects.
   */
  update(real: World, alpha: number, now: number, toScene: (x: number, y: number) => THREE.Vector3, nudge?: { x: Float64Array; y: Float64Array }): void {
    this.track.observe(real);
    const b = real.bodies, t = this.track.simTime(real, alpha), ct = now / 1000;
    fxTime.value = liveNow();
    this.dropGuests();
    for (let i = 0; i < MAX_BODIES; i++) {
      this.lastFx[i] = null;
      // the infirmary's vine knots have no body: the vines over the well and its lines are what you see (and cut).
      // (rootwalkers and their pods: view3d/furrow-foes.ts; the yoke, its roots and its ferns: view3d/furrow-yard.ts)
      // The practice drum and its straw are drawn by view3d/drum.ts, a heap by view3d/flame.ts, the battery's crystal by its well, the road's thorns by view3d/road.ts, straw bales by view3d/yard-fire.ts, a portal by view3d/enemy-magic.ts, the armillary's loose ring by view3d/court-ring.ts, bees by view3d/fx/goblin-jobs.ts, a war drum by view3d/war-drums.ts, the ox by view3d/ox.ts, the white stag and the wolves by view3d/stag.ts, the wagon's ice by view3d/war-wagon.ts, the cult's mirrors by view3d/sun.ts.
      if (!b.kind[i] || isOx(real, i) || isStagFoe(b.arch[i]) || (b.kind[i] === KIND.enemy && (b.arch[i] === ARCH.vine || b.arch[i] === ARCH.drum || b.arch[i] === ARCH.hung || b.arch[i] === ARCH.heap || b.arch[i] === ARCH.crystal || b.arch[i] === ARCH.thorns || b.arch[i] === ARCH.bale || b.arch[i] === ARCH.tear || b.arch[i] === ARCH.ring || b.arch[i] === ARCH.lamp || b.arch[i] === ARCH.bees || b.arch[i] === ARCH.wardrum || b.arch[i] === ARCH.iceWall || b.arch[i] === ARCH.mirror || isRootFoe(b.arch[i]) || isDoor(b.arch[i]) || isBellPlace(real, i) || isYokePart(b.arch[i])))) { this.release(i); continue; }
      const s = this.track.rigState(real, i, t, ct);
      const slug = modelOf(s), m = slug ? model(slug) : null;
      const sh = this.take(i, m ? slug : null, s.kind, b.r[i]);
      const home = this.standAt?.(i) ?? null;
      sh.holder.visible = home !== false;
      if (sh.inst) throws(sh.inst, !shadowless(real, i));
      const x = home ? home[0] : this.track.prevX[i] + (b.x[i] - this.track.prevX[i]) * alpha + (nudge ? nudge.x[i] : 0);
      const y = home ? home[1] : this.track.prevY[i] + (b.y[i] - this.track.prevY[i]) * alpha + (nudge ? nudge.y[i] : 0);
      sh.holder.position.copy(toScene(x, y));
      // another effect's hold on the body this frame (the infusion: a lift, a lean back, its own clip, a flash)
      const fx = this.lastFx[i] = this.fx?.(i, x, y) ?? null;
      if (fx?.off) sh.holder.position.copy(toScene(x + fx.off[0], y + fx.off[1]));
      if (fx) sh.holder.position.y += fx.lift;
      if (this.sinks) sh.holder.position.y = this.sinks(i, x, y, sh.holder.position.y);
      const leap = leaping(real, i, alpha);
      if (leap.up || sh.air) {
        sh.air = Math.max(leap.up, (sh.air ?? 0) - LEAPS.falls * Math.min(0.1, Math.abs(ct - (sh.airAt ?? ct))));
        sh.holder.position.y += sh.air;
      }
      sh.airAt = ct;
      // a maul's or a spear's Heavy held: the wizard sinks into it, stage by stage (the spear crouches lower: live-pose.ts TIMED)
      if (s.tb === 2 && s.tbTo !== s.tbTo && (s.weapon === EL.earth || s.weapon === EL.cold)) sh.holder.position.y -= (s.weapon === EL.cold ? 0.11 : 0.07) * s.stage / 3;
      // a hit-stop holds the victim's pose (hitstop.ts) and shakes it along the blow's line
      const stopped = this.track.stops.victimIn(i, t);
      if (stopped) { const q = toScene(x + stopped.s.dx, y + stopped.s.dy).sub(toScene(x, y)); q.y = 0; q.normalize(); sh.holder.position.addScaledVector(q, 0.04 + 0.035 * Math.sin(stopped.k * 47 + i * 3)); }
      // the ice about to break shakes with whoever is in it (art/thaw.ts), across the screen
      const shiver = s.thaw > 0 ? shiverOf(s.thaw, t + i * 0.029) : 0;
      if (shiver) sh.holder.position.x += shiver * SHIVER * Math.sqrt(s.size * (s.kind === 'brute' ? 2 : 1));
      // a hit tips the body back from its feet, away from the blow (bodies-track.ts recoil)
      const rc = this.track.recoil(real, i, t) ?? (fx?.lean ? { dx: fx.away[0], dy: fx.away[1], lean: fx.lean } : heaving(real, i) >= 0 ? { dx: 1, dy: 0, lean: heaveLean(real, heaving(real, i), alpha) } : null);
      if (rc) { const q = toScene(x + rc.dx, y + rc.dy).sub(toScene(x, y)); q.y = 0; q.normalize(); AXIS.crossVectors(UP, q).normalize(); sh.holder.quaternion.setFromAxisAngle(AXIS, rc.lean); }
      else sh.holder.quaternion.identity();
      sh.holder.updateMatrixWorld(true);
      const tint = real.bodies.kind[i] === KIND.enemy && real.bodies.arch[i] === ARCH.shade ? SHADE : 0xffffff;
      if (sh.inst && m && slug) {
        let p = livePose(slug, s, i);
        if (fx?.move && m.clips.has(fx.move) && !(fx.walk === 'whole' && s.spd > 0)) {
          const under = fx.walk === 'legs' && s.spd > 0 ? legsUnder(slug, s) : {};
          p = { move: fx.move, t: fx.t ?? 0, face: p.face + (fx.turn ?? 0), flash: p.flash, seat: p.seat, hl: fx.soft ?? p.hl ?? 0.12, loop: fx.loop, ...under };
        } else if (fx?.move) p.hl ??= 0.12;   // out of the clip as softly as into it
        if (fx?.sidles && s.spd > 0) p.sidle = this.track.side[i];
        if (fx?.glance) p.glance = fx.glance;
        if (fx?.stoop) p.stoop = fx.stoop;
        if (fx?.reach) p.reach = fx.reach;
        if (fx?.hold) p.hold = fx.hold;
        if (fx?.cloak) p.cloak = fx.cloak;
        if (fx?.twist) p.turn = fx.twist;
        if (fx?.seated) p.seated = fx.seated;
        if (fx?.ears) p.ears = fx.ears;
        if (fx?.props) p.props = fx.props;
        if (fx?.asleep) p.asleep = true;
        if (sh.inst.talker) sh.inst.talker.body = i;
        if (real.bodies.kind[i] === KIND.enemy) {
          const stands = !fx?.move && !s.own && s.spd === 0 && p.move === 'walk' && p.t === 0, dt = Math.min(0.1, Math.abs(ct - (sh.stoodAt ?? ct)));
          sh.stood = stands ? Math.min(1, (sh.stood ?? 0) + dt / STANDS.eases) : Math.max(0, (sh.stood ?? 0) - dt / STANDS.leaves);
          sh.stoodAt = ct;
          if (real.bodies.target[i] < 0 || p.move === 'walk' || p.move === 'run') { p.hl ??= STANDS.blends; p.still = stands; } // (they stop and start softly)
          if (leap.crouch) p.stoop = (p.stoop ?? 0) + leap.crouch;
          if (sh.stood && !fx?.stoop && !fx?.glance) {
            p.stoop = (p.stoop ?? 0) + sh.stood * STANDS.breath * (1 + Math.sin(ct * STANDS.often + i * 2.4));
            if (real.bodies.target[i] < 0) p.glance = (p.glance ?? 0) + sh.stood * lookAbout(ct, i);
          }
        }
        // a shield goblin has his shield up for just as long as it stops anything
        if (real.bodies.arch[i] === ARCH.shieldbearer && real.bodies.kind[i] === KIND.enemy) {
          const to = guardUp(real, i) && !/^death|^fall|^rise/.test(p.move) ? 1 : 0;
          sh.guard = sh.guard === undefined ? to : to + (sh.guard - to) * Math.exp(-14 * Math.min(0.1, Math.abs(ct - (sh.guardAt ?? ct))));
          // (burst, it is gone until he is up again and brings out another)
          sh.burst = this.track.shieldBurst(i) ? 1 : (sh.burst ?? 0) * Math.exp(-14 * Math.min(0.1, Math.abs(ct - (sh.guardAt ?? ct))));
          sh.guardAt = ct;
          p.shieldArm = sh.guard; p.shieldGone = sh.burst < 0.02 ? 0 : sh.burst;
        }
        if (s.frozen > 0 || stopped) { const held = this.frozenPose.get(i); if (held) p = { ...held, flash: p.flash, shieldArm: p.shieldArm, shieldGone: p.shieldGone }; else this.frozenPose.set(i, p); }
        else this.frozenPose.delete(i);
        // a Life ward's extra health: they stand a little taller while it lasts (the picture only: they are as easy to hit as before)
        const big = growthOf(real, i);
        sh.grow = sh.grownAt === undefined ? big : big + (sh.grow! - big) * Math.exp(-6 * Math.min(0.1, Math.abs(ct - sh.grownAt)));
        sh.grownAt = ct;
        if (s.guard) p.guardTime = real.clock[0] / 60;
        const up = this.risen?.(i) ?? false; if (up) this.risenAt[i] = real.clock[0]; this.showRisen(sh.inst, i, b.arch[i], real.clock[0], up ? 1 : 0);
        this.poseInst(sh, m, p, scopedKey('3d|' + slug + '|' + i), statusTint(s), tint, s.flash, s.frozen > 0 ? 0 : s.wet, s.frozen > 0 ? 1 : 0, s.size, s.thaw);
        sh.inst.root.visible = tint !== SHADE;   // (view3d/shades.ts draws it, from these bones)
        sh.inst.flash.value = Math.max(sh.inst.flash.value, fx?.flash ?? 0, this.glow?.(i) ?? 0);
      }
      else this.poseStand(sh, s, statusTint(s), tint);
    }
    this.drawFalls(ct, toScene);
  }

  /**
   * Draws a body the sim no longer has (torchbearers.ts: the beaten ones on their way off) until the next update(), which
   * drops whoever isn't asked for again. After update(); `who` tells them apart, `at` is where it stands (scene u).
   */
  guest(who: number, slug: string, at: THREE.Vector3, p: LivePose, size = 1, wet = 0): Inst | null {
    const m = model(slug);
    let g = this.guests.get(who);
    if (!g && m) {
      const taken = new Set([...this.guests.values()].map((q) => q.slot));
      let slot = 0;
      while (taken.has(slot)) slot++;
      g = { holder: new THREE.Group(), slug, inst: this.copyOf(slug), stand: null, asked: true, slot };
      if (g.inst!.talker) g.inst!.talker.body = -1;
      g.holder.add(g.inst!.root); this.group.add(g.holder);
      this.guests.set(who, g);
    }
    if (!g || !m) return null;
    g.asked = true;
    g.holder.position.copy(at);
    this.poseInst(g, m, p, scopedKey('3d|guest|' + g.slot), 0xffffff, 0xffffff, 0, wet, 0, size);
    return g.inst;
  }
  private guests = new Map<number, Shown & { asked: boolean; slot: number }>();
  private dropGuests(): void {
    for (const [who, g] of this.guests) { if (g.asked) g.asked = false; else { this.free(g); this.guests.delete(who); } }
  }

  /** Every body of kind `arch` as posed this frame, and the dead of it still lying: whose it is, its model copy, how wet (0..1) and which way it faces, and s since it died (-1 alive). */
  *drawn(w: World, arch: number): Generator<{ who: number; inst: Inst; wet: number; face: number; dead: number }> {
    const b = w.bodies;
    for (let i = 0; i < MAX_BODIES; i++) {
      const sh = this.shown[i];
      if (sh?.inst && sh.holder.visible && b.kind[i] === KIND.enemy && b.arch[i] === arch) yield { who: i, inst: sh.inst, wet: b.frozen[i] ? 0 : soakOf(w, i), face: b.face[i] * Math.PI * 2, dead: -1 };
    }
    for (const d of this.falls) if (d.arch === arch && d.shown.inst) yield { who: d.who, inst: d.shown.inst, wet: 0, face: d.face, dead: this.lastCt - d.t0 };
  }
  private lastCt = 0;

  /** Frees what this made (its materials, the stand-ins) and takes it out of the scene. */
  dispose(): void {
    // (in the group, so what it made is freed below with the rest)
    this.showWardrobe(true);
    this.group.removeFromParent();
    const done = new Set<THREE.Material>();
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (!done.has(mat)) { done.add(mat); mat.dispose(); }
    });
    for (const pool of this.spare.values()) for (const inst of pool) inst.root.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.isMesh) (mesh.material as THREE.Material).dispose(); });
    // each copy's skeleton has its own bone texture (SkeletonUtils.clone); the materials don't own it
    const skins = (root: THREE.Object3D) => root.traverse((o) => { const sk = (o as THREE.SkinnedMesh).isSkinnedMesh ? (o as THREE.SkinnedMesh).skeleton : null; if (sk) sk.dispose(); });
    skins(this.group);
    for (const pool of this.spare.values()) for (const inst of pool) skins(inst.root);
    // a bow's string, shaft and head are made for each copy (model-pose.ts instance) and hang outside its tree
    const insts = [...this.shown.map((s) => s?.inst), ...this.falls.map((f) => f.shown.inst), ...[...this.guests.values()].map((g) => g.inst), ...[...this.spare.values()].flat(), ...this.wardrobe];
    for (const inst of new Set(insts)) for (const p of inst?.bow?.parts ?? []) { p.geometry.dispose(); if (!done.has(p.material as THREE.Material)) { done.add(p.material as THREE.Material); (p.material as THREE.Material).dispose(); } }
    for (const mat of this.standMats) mat.dispose();
    this.standGeo.dispose();
    this.shown.fill(null); this.spare.clear(); this.guests.clear(); this.falls = [];
  }

  /** The posed carrier and its picture-up marker, after update(). */
  guardAt(i: number) {
    const sh = this.shown[i], inst = sh?.inst;
    if (!inst || !sh.holder.visible) return null;
    const c = inst.carriers.find(p => p.face && p.node.visible);
    const axis = c && inst.soft.find(s => s.node === c.node)?.axis;
    return c && axis ? { c, axis } : null;
  }

  /** The parts of wizard i's weapon and guard that bear added elements, as posed and drawn, and which elements (art/inlay.ts packInlay). */
  *bearersOf(i: number): Generator<{ mesh: THREE.Mesh; spec: InlaySpec; code: number }> {
    const sh = this.shown[i], inst = sh?.inst;
    if (!inst || !sh.holder.visible) return;
    for (const { mesh, spec } of inst.bearers) {
      const code = (spec.guard ? inst.guardInlay : inst.weaponInlay).value;
      let on = code > 0;
      for (let o: THREE.Object3D | null = mesh; on && o && o !== inst.root; o = o.parent) on = o.visible;
      if (on) yield { mesh, spec, code };
    }
  }

  /** Every part that can bear them, on the wardrobe's wizard: what fx/added.ts gets ready behind the loading screen. */
  *wardrobeBearers(): Generator<{ mesh: THREE.Mesh; spec: InlaySpec; code: number }> {
    for (const { bearers } of this.wardrobe) for (const { mesh, spec } of bearers) yield { mesh, spec, code: WARM_CODE };
  }

  /** Posed socket in scene space. Spell casts keep their independent palm origin. */
  weaponAt(i: number): THREE.Vector3 | null {
    const sh = this.shown[i], inst = sh?.inst;
    if (!inst || !sh.holder.visible) return null;
    const held = inst.carriers.find(c => c.held && c.node.visible);
    if (!held || held.name === 'staff') return null;
    const marker = held.name === 'focus' ? inst.core : held.name === 'whip' ? inst.socket : undefined;
    if (marker) return marker.getWorldPosition(new THREE.Vector3());
    if (held.name === 'icebow') return held.node.getWorldPosition(new THREE.Vector3());
    return held.tip ? held.node.localToWorld(held.tip.clone()) : null;
  }

  /** The held weapon's grip (its prop's origin) in scene space: the sword's hilt, the maul's haft end. */
  weaponBase(i: number): THREE.Vector3 | null {
    const sh = this.shown[i], held = sh?.inst?.carriers.find(c => c.held && c.node.visible);
    return held && sh?.holder.visible && held.name !== 'staff' ? held.node.getWorldPosition(new THREE.Vector3()) : null;
  }

  /** Body i as drawn, limb by limb, for the cursor (body-pick.ts): its bones, or the stand-in's middle line. False if it isn't drawn here. */
  limbs(i: number, r: number, limb: Limb): boolean {
    const sh = this.shown[i];
    if (!sh || !sh.holder.visible) return false;
    if (!sh.inst) {
      const s = sh.stand!, half = s.scale.x / 2;
      s.updateWorldMatrix(true, false);
      limb(LIMB_A.set(0, -0.75, 0).applyMatrix4(s.matrixWorld), LIMB_B.set(0, 0.75, 0).applyMatrix4(s.matrixWorld), half);
      return true;
    }
    // a frame that wasn't rendered has posed the bones but not placed them
    sh.inst.root.updateWorldMatrix(false, true);
    const thick = Math.max(0.24, r * 0.55), bones = sh.inst.blendNodes;
    for (let k = 0; k < sh.inst.nBones; k++) {
      const b = bones[k], up = b.parent as THREE.Bone | null;
      if (!up?.isBone || b.name === 'headfront') continue;   // (a marker ahead of the face)
      limb(LIMB_A.setFromMatrixPosition(up.matrixWorld), LIMB_B.setFromMatrixPosition(b.matrixWorld), b.name === 'head_end' ? Math.max(0.36, thick) : thick);
    }
    return true;
  }
  /** The middles of body i's left and right fists (scene u), as posed this frame, or null if it isn't drawn as a model. */
  fists(i: number): [THREE.Vector3, THREE.Vector3] | null {
    const sh = this.shown[i], hands = sh?.inst?.hands;
    if (!hands || !sh.holder.visible) return null;
    sh.inst!.root.updateWorldMatrix(true, true);
    const [l, r] = hands.map((h) => { const end = h.children.find((o) => /Hand_End$/.test(o.name)); return h.getWorldPosition(new THREE.Vector3()).lerp((end ?? h).getWorldPosition(new THREE.Vector3()), 0.6); });
    return [l, r];
  }
  /** The middle of body i's right palm (scene u), of one whose hands have fingers, as posed this frame, or null if it isn't drawn as a model. */
  palm(i: number, left = false): THREE.Vector3 | null {
    const sh = this.shown[i], hand = sh?.inst?.hands?.[left ? 0 : 1], knuckle = hand?.children.find((o) => /Middle1$/.test(o.name));
    if (!hand || !knuckle || !sh!.holder.visible) return null;
    sh!.inst!.root.updateWorldMatrix(true, true);
    return hand.getWorldPosition(new THREE.Vector3()).lerp(knuckle.getWorldPosition(new THREE.Vector3()), 0.8);
  }
  /** The thing `name` that body i holds, as posed this frame, or null if it isn't drawn as a model or has none. */
  held(i: number, name: string): THREE.Object3D | null {
    const sh = this.shown[i], o = sh?.holder.visible ? sh.inst?.root.getObjectByName(name) : undefined;
    if (!o) return null;
    sh!.inst!.root.updateWorldMatrix(true, true);
    return o;
  }
  /** The middle of the thing `name` that body i holds (scene u), as posed this frame, or null if it isn't drawn as a model or has none. */
  heldAt(i: number, name: string): THREE.Vector3 | null {
    const sh = this.shown[i], o = sh?.holder.visible ? sh.inst?.root.getObjectByName(name) : undefined;
    if (!sh || !o) return null;
    sh.inst!.root.updateWorldMatrix(true, true);
    return new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
  }
  /** The bone `name` of body i as posed this frame, or null if it isn't drawn as a model or has none. */
  boneAt(i: number, name: string): THREE.Object3D | null {
    const sh = this.shown[i], o = sh?.holder.visible ? sh.inst?.root.getObjectByName(name) : undefined;
    o?.updateWorldMatrix(true, false);
    return o ?? null;
  }
  /** Where the skin that hangs on the bones of a name is (scene u), of body i as posed this frame, or null if it isn't drawn as a model. Every vertex is posed here: for once, not for each frame. */
  skinAt(i: number, bones: RegExp): THREE.Vector3[] | null {
    const sh = this.shown[i], out: THREE.Vector3[] = [];
    if (!sh?.inst || !sh.holder.visible) return null;
    sh.inst.root.updateWorldMatrix(true, true);
    sh.inst.root.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh) || !o.visible) return;
      const { position, skinIndex, skinWeight } = o.geometry.attributes, on = o.skeleton.bones.map((b) => bones.test(b.name));
      for (let v = 0; v < position.count; v++) {
        let most = 0;
        for (let k = 1; k < 4; k++) if (skinWeight.getComponent(v, k) > skinWeight.getComponent(v, most)) most = k;
        if (on[skinIndex.getComponent(v, most)]) out.push(o.localToWorld(o.getVertexPosition(v, new THREE.Vector3())));
      }
    });
    return out;
  }
  /** Where body i's holder stands (scene u), or null if it isn't drawn here. */
  stoodAt(i: number): THREE.Vector3 | null { return this.shown[i]?.holder.position ?? null; }

  staffTip(i: number): THREE.Vector3 | null {
    const sh = this.shown[i], prop = sh?.inst?.carriers.find(c => c.name === 'staff' && c.node.visible);
    return sh?.holder.visible && prop?.tip ? prop.node.localToWorld(prop.tip.clone()) : null;
  }

  /**
   * Where body i's spells leave its hands as drawn this frame (art/model-pose.ts castPoint, between the palms:
   * spells leave the hands, not the staff's tip), in world space; null when it isn't drawn as a model.
   * Call after update().
   */
  castAt(i: number, out = new THREE.Vector3()): THREE.Vector3 | null {
    const sh = this.shown[i], m = sh?.slug ? model(sh.slug) : null;
    if (!sh?.inst?.hands || !m || !sh.holder.visible) return null;
    return out.copy(castPoint(sh.inst, m));
  }

  /** The wizard is one skinned surface. Rigid attachments (staff, spell props) stay bare. */
  wardMesh(i: number): THREE.Mesh | null {
    const sh = this.shown[i];
    return sh?.inst?.root.getObjectByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh | undefined ?? sh?.stand ?? null;
  }

  /** Body i's holder, with a model copy of `slug` (null: a stand-in), reusing what it had if it still fits. */
  private take(i: number, slug: string | null, kind: RigKind, r: number): Shown {
    let sh = this.shown[i];
    if (sh && sh.slug !== slug) { this.release(i); sh = null; }
    if (!sh) {
      sh = { holder: new THREE.Group(), slug, inst: null, stand: null };
      if (slug) sh.inst = this.copyOf(slug);
      if (sh.inst) sh.holder.add(sh.inst.root);
      else sh.stand = this.standIn(kind, r);
      if (sh.stand) sh.holder.add(sh.stand);
      this.group.add(sh.holder);
      this.shown[i] = sh;
    }
    return sh;
  }

  /** Body i is gone: its model copy goes back to the spares. */
  private release(i: number): void {
    const sh = this.shown[i];
    this.frozenPose.delete(i);
    if (!sh) return;
    this.free(sh);
    this.shown[i] = null;
  }
  private free(sh: Shown): void {
    sh.holder.removeFromParent();
    if (sh.inst && sh.slug) {
      sh.inst.root.removeFromParent();
      for (const p of sh.inst.bow?.parts ?? []) p.removeFromParent();
      let pool = this.spare.get(sh.slug);
      if (!pool) this.spare.set(sh.slug, (pool = []));
      pool.push(sh.inst);
    }
    if (sh.stand) {
      const mat = sh.stand.material as THREE.MeshStandardMaterial;
      mat.dispose(); this.standMats.delete(mat); dropStraw(sh.stand);
    }
  }

  /** A posable copy of a model, lit by the scene: a spare one, or a new one. */
  private copyOf(slug: string): Inst | null {
    const pool = this.spare.get(slug);
    if (pool?.length) { const inst = pool.pop()!; restFace(inst.talker); return inst; }
    const m = model(slug);
    return m && this.dressed(slug, m);
  }
  private dressed(slug: string, m: Model, face?: string): Inst {
    const inst = instance(slug, m, litLook, face);
    inst.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    for (const p of inst.bow?.parts ?? []) { p.castShadow = true; p.receiveShadow = true; }
    return inst;
  }

  /** A neutral grey capsule of about the body's size (its sim radius across, its rig's height), feet on the ground. */
  private standIn(kind: RigKind, r: number): THREE.Mesh {
    const mat = new THREE.MeshStandardMaterial({ color: 0x9a968e, roughness: 0.85 });
    this.standMats.add(mat);
    const mesh = new THREE.Mesh(this.standGeo, mat);
    const h = STAND_IN_H[kind], w = Math.max(0.3, Math.min(r * 2, h * 0.6));
    mesh.scale.set(w, h / 2, w);   // the capsule is 1 wide and 2 tall (radius 0.5, length 1)
    mesh.position.y = h / 2;
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.standIn = kind;
    return mesh;
  }

  private poseInst(sh: Shown, m: Model, p: LivePose, key: string, status: number, tint: number, flash = 0, wet = 0, frozen = 0, size = 1, thaw = 0): void {
    const inst = sh.inst!;
    sh.holder.scale.setScalar(this.scale * size * (sh.grow ?? 1));
    sh.holder.updateMatrixWorld(true);
    inst.root.visible = true;
    pose(inst, m, p, key);
    inst.flash.value = flashLevel(flash);
    // wet and frozen show in the body's own shader (litLook) instead of a tint
    inst.tint.value.setHex(status === WET_TINT || frozen > 0 ? 0xffffff : status).multiply(new THREE.Color(tint));
    inst.wet.value = wet; inst.frozen.value = frozen; inst.thaw.value = thaw;
    if (inst.bow) stringOf(inst, m, p, sh.holder);
  }

  /** How much lighter than their model the practice dummies are, where the floor is dark. */
  dummyLight = 1;
  private poseStand(sh: Shown, s: RigState, status: number, tint: number): void {
    const mat = sh.stand!.material as THREE.MeshStandardMaterial;
    mat.color.setHex(0x9a968e).multiply(new THREE.Color(status)).multiply(new THREE.Color(tint));
    mat.emissive.setScalar(flashLevel(s.flash));
    if (sh.stand!.userData.standIn === 'dummy') strawDummy(sh.stand!, new THREE.Color(status).multiply(new THREE.Color(tint)), flashLevel(s.flash), this.dummyLight);
    sh.stand!.rotation.z = s.dead ? Math.PI / 2 * Math.min(1, s.dead) : 0;
    sh.stand!.position.y = s.dead ? sh.stand!.scale.x / 2 : sh.stand!.scale.y;
  }

  /** A warband body died: it plays its fall where it died, if it has a model (a stand-in just goes). */
  private onFall(f: Fallen): void {
    const slug = modelOf(f.s);
    if (!slug || !model(slug)) return;
    // rollback: a tick shown twice (or a corrected one) must not play the same death again
    if (this.falls.some((d) => d.who === f.who && Math.abs(d.tick - f.tick) < 90)) return;
    const inst = this.copyOf(slug);
    if (!inst) return;
    if (inst.talker) inst.talker.body = -1;
    this.showRisen(inst, f.who, f.arch, f.tick, 0);
    const holder = new THREE.Group(); holder.add(inst.root); this.group.add(holder);
    // killed in a knockdown: it stays down, or sinks back from the get-up
    const climbs = this.lastFx[f.who]?.climbs ? this.lastFx[f.who]! : null, k = climbs ? { ...deathRising(this.frozenPose.get(f.who)?.t ?? climbs.t ?? 0, f.s.faceT), low: climbs.lift } : deathFrom(slug, f.s, f.who);
    const fx = f.arch === ARCH.torchbearer ? this.lastFx[f.who] : null, held = fx ? { stoop: fx.stoop, reach: fx.reach && [...fx.reach] as [number, number, number, number?], ears: fx.ears, props: fx.props } : {};
    const last = this.frozenPose.get(f.who) ?? { ...livePose(slug, f.s, f.who), ...held };   // (a frozen body dies in the pose it froze in)
    this.falls.push({ ...f, ...(k ?? { from: 0 }), slug, t0: NaN, last, shown: { holder, slug, inst, stand: null } });
  }

  private drawFalls(ct: number, toScene: (x: number, y: number) => THREE.Vector3): void {
    this.lastCt = ct;
    for (const d of this.falls.slice()) {
      if (d.arch === ARCH.shade) { this.drawGone(d, ct, toScene); continue; }
      if (Number.isNaN(d.t0)) d.t0 = ct - d.from;
      if (d.plan) { this.drawPlanned(d, d.plan, ct - d.t0, toScene); continue; }
      const td = ct - d.t0, m = model(d.slug)!, play = liveMeta(d.slug)?.clips.death?.duration ?? 2;
      if (td > play + DEATH_HOLD + DEATH_SINK || td < 0) { this.free(d.shown); this.falls.splice(this.falls.indexOf(d), 1); continue; }
      const sink = Math.max(0, td - play - DEATH_HOLD) / DEATH_SINK;
      const w2 = d.rise === undefined ? 0 : 1 - (td - d.from) / DEATH_EASE, ease = w2 > 0 ? { move2: 'rise', t2: d.rise, w2 } : {};
      const at = toScene(d.x, d.y);
      const low = d.low ? d.low * Math.max(0, 1 - (td - d.from) / LOW_EASE) ** 2 : 0;
      d.shown.holder.position.set(at.x, at.y + low - sink * sink * 1.2 * this.scale, at.z);
      d.shown.holder.updateMatrixWorld(true);
      this.poseInst(d.shown, m, { move: 'death', t: Math.min(td, play), face: d.face, flash: false, props: d.last.props, ...ease }, scopedKey('3d|fall|' + d.who), statusTint(d.s), 0xffffff, 0, d.s.frozen > 0 ? 0 : d.s.wet, d.s.frozen > 0 ? 1 : 0, d.s.size, d.s.thaw);
    }
  }

  /** A shade leaves no body: it comes apart where it stood, still in the pose it died in (view3d/shades.ts). */
  private drawGone(d: Fall, ct: number, toScene: (x: number, y: number) => THREE.Vector3): void {
    if (Number.isNaN(d.t0)) d.t0 = ct;
    const s = ct - d.t0;
    if (s < 0 || s > SHADE_GONE) { this.free(d.shown); this.falls.splice(this.falls.indexOf(d), 1); return; }
    d.shown.holder.position.copy(toScene(d.x, d.y));
    this.poseInst(d.shown, model(d.slug)!, { ...d.last, flash: false }, scopedKey('3d|fall|' + d.who), 0xffffff, 0xffffff, 0, 0, d.s.frozen > 0 ? 1 : 0, d.s.size, d.s.thaw);
    d.shown.inst!.root.visible = false;
  }

  /** A planned fall (art/death-falls.ts) `s` seconds after the death: still in the pose it died in, then thrown and falling, then lying, then sinking. */
  private drawPlanned(d: Fall, plan: FallPlan, s: number, toScene: (x: number, y: number) => THREE.Vector3): void {
    const at = fallAt(plan, s), sink = at ? Math.max(0, at.over - DEATH_HOLD - plan.linger) / DEATH_SINK : 0;
    if (s < 0 || sink > 1) { this.free(d.shown); this.falls.splice(this.falls.indexOf(d), 1); return; }
    const high = 0.22 * Math.hypot(plan.dx, plan.dy), down = sink * sink * 1.2 * this.scale, pos = d.shown.holder.position;
    const spot = (gone: number) => toScene(d.x + plan.dx * gone, d.y + plan.dy * gone);
    pos.copy(spot(at?.gone ?? 0));
    pos.y += high * (at?.up ?? 0) - down;
    let p: LivePose = { ...d.last, flash: false };
    if (at) {
      const run = s - plan.delay, w2 = Math.max(0, 1 - run / FALL_EASE), turn = plan.face - d.last.face;
      const facing = (r: number) => { const k = Math.min(1, r / FALL_TURN); return d.last.face + Math.atan2(Math.sin(turn), Math.cos(turn)) * k * (2 - k); };
      p = { move: plan.clip, t: at.t, props: d.last.props, face: facing(run), flash: false, drop: FALLS[plan.clip].from + FALL_EASE * plan.rate };
      if (run >= FALL_EASE) {   // what it held stays where it let go
        const then = fallAt(plan, plan.delay + FALL_EASE)!, q = spot(then.gone);
        p.left = { x: q.x - pos.x, y: q.y - down - pos.y, z: q.z - pos.z, face: facing(FALL_EASE), up: (high * then.up) / this.scale };
      }
      Object.assign(p, w2 > 0 ? { move2: d.last.move, t2: d.last.t, w2 } : {});
      if (w2 > 0 && d.last.stoop) p.stoop = d.last.stoop * w2;
      if (w2 > 0 && d.last.reach) p.reach = [d.last.reach[0] * w2, d.last.reach[1] * w2, d.last.reach[2]];
      if (w2 > 0 && d.last.ears) p.ears = [d.last.ears[0] * w2, d.last.ears[1] * w2];
    }
    this.poseInst(d.shown, model(d.slug)!, p, scopedKey('3d|fall|' + d.who), statusTint(d.s), 0xffffff, 0, d.s.frozen > 0 ? 0 : d.s.wet, d.s.frozen > 0 ? 1 : 0, d.s.size, d.s.thaw);
  }
}
