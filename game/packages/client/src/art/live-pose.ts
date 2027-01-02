/**
 * What a live 3D model shows for a body's rig state (art/rig-state.ts RigState): the move, its clip time, the second clip
 * blended in, the legs under it, the props shown and how they are held. The wizard's move sets (a blow's path through
 * its clip, the ready stance, the maul's arcs), one-shots squeezed onto the game's release, blocking, the Force cast; an
 * enemy's attack with its contact frame on the game's hit. The 3D view (view3d/bodies.ts) poses through here.
 */
import type { RigState } from './rig-state';
import { liveMeta, type LivePose } from './model-pose';
import * as X from './px';
import { ARMS, CHAIN, EL, GUARD, GUARD_NAME, N_EL, elementName, sweepFling, sweepTurn, twoHanded } from '@wizard-sim/sim';

const TAU = Math.PI * 2;

/**
 * An attack variant, picked afresh for each swing: a hash of the body and the swing's hit tick, so it holds through one
 * attack, differs between neighbours, and survives a rollback re-simulation. Purely cosmetic; enemies whose attacks
 * differ in what they do should have the sim choose instead.
 */
export function variantOf(who: number, swing: number, n: number): number {
  if (n < 2) return 0;
  let h = Math.imul(who + 1, 0x9e3779b1) ^ Math.imul(swing, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 12;
  return (h >>> 0) % n;
}

/**
 * A flinch (the ally soldier's Hit_Reaction, output/guard/attack-clips.glb): the clip's recoil, from the hands flung up
 * (0.45 s) to the body back and settling (1.3), played HURT.rate times fast, blended in and out over the half-life
 * HURT.hl (s). Its whole length on the game's clock is HURT_S.
 */
const HURT = { from: 0.45, to: 1.3, rate: 1.6, hl: 0.05 };
export const HURT_S = (HURT.to - HURT.from) / HURT.rate;
/** After an attack's hit: its follow-through plays this long before a moving body's legs take over, over BLEND (s). */
const FOLLOW = 0.25, BLEND = 0.3;
/** A wizard's one-shot starts this long (s) before its release, so the game's instant cast gets a moment's wind-up. */
export const SHOT_LEAD = 0.2;
/** A one-shot's wind-up kept before its release (s of clip): a longer one (the lash, the bow's draw) starts this far back. */
const SHOT_WIND = 0.5;
/** Moves with their own timing: the bow's draw keeps a second of clip and has its release this long after the game's. */
const SHOT_TIMING: Record<string, { wind: number; lead: number; after: number }> = {
  // the lash keeps its whole wind-up (from 0.125 s: the hand drawn back behind the shoulder by 0.63, raised overhead
  // by 1.0, cracked forward at 1.125; clip-paths.mjs), so the strand is seen going out behind first (#6)
  // the sword is a timed blow (TIMED): its clip reaches contact on the game's blow, then follows through over the rest
  // of the Strike's recovery (0.8 - 0.14 s)
  attack0: { wind: 0, lead: 0, after: (1.33 - 0.56) / 0.66 },
  // the whip and the wand are timed (TIMED): their clips arrive at contact (the crack, the release) on the game's blow
  // and follow through over the rest of the recovery
  shoot: { wind: 1, lead: 0.35, after: 2 }, thrust: { wind: SHOT_WIND, lead: SHOT_LEAD, after: 3 }, lash: { wind: 0, lead: 0, after: (2.9 - 1.125) / 0.65 },
  bolt: { wind: 0, lead: 0, after: (1.9 - 0.6) / 0.54 },
};
const SHOT_DEFAULT = { wind: SHOT_WIND, lead: SHOT_LEAD, after: 1 };
/** How much faster than the clip's own pace a move plays once released (the thrust's long pause and return are sped up). */
const shotRate = (move: string): number => (SHOT_TIMING[move] ?? SHOT_DEFAULT).after;
/** A one-shot's first moments ease in from the standing pose over this many seconds, so the body doesn't snap into the clip. */
const SHOT_EASE = 0.1;
/**
 * The clip a conjured weapon's blow plays: the sword swings, the maul smashes, the whip lashes, the bow draws and looses,
 * the Arcane wand (the focus) flicks its bolt out, the staff, spear and trident jab (the staff's overhead swing goes
 * through the hat).
 */
const blowOf = (prop: string | undefined): string => prop === 'earthmaul' ? 'smash' : prop === 'sword' ? 'attack0' : prop === 'focus' ? 'bolt' : prop === 'whip' ? 'lash' : prop === 'icebow' ? 'shoot' : 'jab';
/**
 * A maul's swing: a haft along the arms would only turn as far as they do, at their pace, but a heavy head lags: it
 * drops behind the back as the hands go up, then whips over far faster than they move and slams down. So the haft
 * follows keys on the clip's time, [clip s, elevation degrees (0 level ahead, 90 straight up, past 90 back over the
 * shoulders), sideways degrees (to the wielder's right)], both measured from the facing (the strike's line after `turn`).
 * The smash (attack-maul.glb: the hands top out at 0.7 s and strike at 0.9): raised, cocked 205° (the head behind the
 * back), whipped over in 0.1 clip s to 38° below level, the head on the ground ahead, and it rests there.
 */
const SMASH_ARC = [[0.1, 70, 0], [0.4, 120, 10], [0.6, 170, -35], [0.72, 200, -40], [0.8, 135, -15], [0.86, 40, 0], [0.9, -38, 0], [1.75, -38, 0]] as const;
/** The sword's chop, the last of its chain: along the arms the blade would hide behind the hat, so it stands up over it, leaning to the right, until it comes down. */
const CHOP_ARC = [[0.45, 80, 25], [0.6, 105, 30], [0.7, 125, 30], [0.8, 85, 12], [0.89, -12, 0], [1.05, -25, 0], [1.7, 30, 15]] as const;
/** The sword's two cuts with a guard on the other arm: up on its free side, past the guard's edge at whoever is ahead, and up over the rim. */
const RIM_ARC = [[0.2, 55, 50], [0.36, 80, 60], [0.5, 40, 30], [0.6, 4, 12], [0.62, 50, 15], [0.645, 80, 5], [0.7, 75, -30]] as const;
/** The Sweep's haft: the smash's raise, then struck out level instead of down, held there through the spin. */
const SWEEP_ARC = [[0.1, 70, 0], [0.4, 120, 10], [0.6, 170, -35], [0.72, 200, -40], [0.8, 135, -15], [0.86, 6, 0], [0.88, 0, 0], [1.1, -38, 0], [1.75, -38, 0]] as const;
/** The timed Sweeps' spins (s, sim ARMS.sweepSpin). */
const MAUL_SPIN = ARMS.sweepSpin.earth ?? 0.36, SWORD_SPIN = ARMS.sweepSpin.fire ?? 0.28, WHIP_SPIN = ARMS.sweepSpin.lightning ?? 0.3;
/** The whip's Sweep: the body's coil (degrees) that lays the cracked-out lash along the game's blade. */
const WHIP_TURN = 0;
/**
 * The whip's Sweep wind-up: the body turns this far back (degrees) against the spin, then swings through to the
 * facing by contact at the speed the spin starts at (sim ARMS.sweepFling), so the wind-up, crack and spin are one turn.
 */
export const WHIP_WIND = 80;
/** A `wind` wind-up's turn at share x of it (0..1 of the facing's offset): back over the first WIND_BACK, then flung through. */
const WIND_BACK = 0.45;
export const windSwing = (x: number): number => (x < WIND_BACK ? smooth01(x / WIND_BACK) : 1 - ((Math.min(1, x) - WIND_BACK) / (1 - WIND_BACK)) ** 2);
/**
 * The flat swing (attack-maul-swing.glb: the hands right at 0.3 s, across the front at 0.5, left by 0.7, the chest
 * following through 110°): the head held out right, lagging back behind as the hands start across, then whipped
 * round through the front (the hit) and on round to the left, settling down ahead.
 */
const SWING_ARC = [[0.15, 15, 90], [0.32, 5, 150], [0.45, 0, 70], [0.52, -5, 0], [0.62, -10, -80], [0.8, -20, -125], [1.1, -32, -80], [1.6, -38, 10]] as const;
/**
 * Movesets: a blow played as a cut-down path through its clip, then a held ready pose, so repeated jabs stay low and
 * forward. `path` is [s after the game's blow, clip s] keys, played straight between (the jab clip's own hold,
 * 0.75 to 1.1 s, is skipped); `ready` is the clip time held for `linger` s after, so the next jab starts from it and a
 * cast or the standing pose is eased into from it (model-pose blendPose). `hl` is the half-life of the ease back to standing.
 */
const MOVESETS: Record<string, { path: readonly (readonly [number, number])[]; ready: number; linger: number; hl: number; turn?: number; spin?: number; slide?: readonly (readonly [number, number])[]; free?: boolean; haft?: number; arc?: readonly (readonly [number, number, number])[]; raise?: boolean; coil?: number; clip?: string; timedFrom?: number }> = {
  // the maul, two-handed (attack-maul.glb: raised over the right shoulder by 0.7 s, then struck out with the arms
  // extended at waist height at 0.9, the back kept straight, 55° left of the facing, so turned by that). The Strike winds up from the carry, the blow landing 0.3 s in; a
  // held Heavy keeps it raised (`coil`, the clip time held while charging), its release a bigger smash; the Sweep holds
  // the swing's mid-point out level while the body turns once. Strikes in quick succession go on through a combo.
  // The haft swings on its own arc (`arc`, SMASH_ARC), the head lagging and then whipping over.
  // The maul is a timed blow (TIMED): the wind-up plays from the press, so these paths start at the contact frame on
  // the game's blow and follow through over the rest of the Strike's recovery (1.4 - 0.38 s): the head stays down a
  // moment, then the clip plays back to the raise (smash 0.45 s, the swing's 0.3), so between quick Strikes the maul
  // rests up on the shoulder and the next one winds up from there (TIMED.earthmaul's Strike starts at 0.4).
  smash: { path: [[0, 0.9], [0.15, 1.0], [0.3, 1.0], [0.75, 0.45]], ready: 0.45, linger: 0.3, hl: 0.1, turn: 55, free: true, coil: 0.7, arc: SMASH_ARC },
  // the combo's second blow: a flat swing across from right to left (attack-maul-swing.glb, the hands crossing the
  // front at 0.5 s), then the next Strike smashes again
  smashCombo1: { path: [[0, 0.52], [0.15, 0.78], [0.35, 0.85], [0.3501, 0.32], [0.75, 0.32]], ready: 0.32, linger: 0.3, hl: 0.1, turn: 0, free: true, arc: SWING_ARC, clip: 'swing' },
  smashHeavy: { path: [[0, 0.92], [0.33, 1.05], [0.68, 1.75]], ready: 1.75, linger: 0, hl: 0.12, turn: 55, free: true, arc: SMASH_ARC },
  smashCombo2: { path: [[0, 0.92], [0.33, 1.05], [0.68, 1.75]], ready: 1.75, linger: 0, hl: 0.12, turn: 55, free: true, arc: SMASH_ARC },
  // the Sweep: struck out level (SWEEP_ARC) on the spin's start, held out while the body turns once with the game's
  // blade (sim sweepTurn), then back over the rest of the recovery
  smashSweep: { path: [[0, 0.86], [MAUL_SPIN, 0.88], [MAUL_SPIN + 0.3, 1.6]], ready: 1.75, linger: 0, hl: 0.12, turn: 55, free: true, arc: SWEEP_ARC, spin: MAUL_SPIN },
  // the bow (Archery Shot, release at 3.25 s): a shot from the drawn pose, the string hand following through (3.45),
  // back to the string (2.85: the clip's hand at the nock, a jump the pose blend carries) and drawn again by 0.38 s,
  // so each of a run of quick shots draws and looses; then held drawn for `linger`, and drawn
  // whenever the aim is on an enemy in range (`raise`, RigState.aimed), so the instant shot finishes a short release
  // instead of firing before the bow is up. `free`: the bow keeps its own hold (no shaft aim).
  // The clip's 90° side-on turn is on the hips (`turn`), so it eases in and out instead of snapping (export --yaw).
  shoot: { path: [[0, 3.1], [0.05, 3.3], [0.14, 3.45], [0.1401, 2.85], [0.38, 3.15]], ready: 3.15, linger: 1, hl: 0.1, turn: 90, free: true, raise: true, timedFrom: 0.0375 },
  // the Heavy (RigState.blow 1): held, the ready stance coiling
  // (COIL); released, the jab lunges and holds its full reach, then straight back to standing (no ready hold)
  jabHeavy: { path: [[0, 0.25], [0.08, 0.75], [0.35, 0.95], [0.6, 1.55]], ready: 0.25, linger: 0, hl: 0.12, turn: 49, timedFrom: 0.08 },
  // the Sweep (blow 2): the jab's reach held while the whole body turns once (`spin` s, as the Sweep's ring turns),
  // so the ring is the trident's own path
  jabSweep: { path: [[0, 0.25], [0.06, 0.7], [0.3, 0.75], [0.5, 1.55]], ready: 0.25, linger: 0, hl: 0.12, turn: 49, spin: 0.42 * 0.7, timedFrom: 0.06 },
  // the jab (Meshy text-to-motion): a right-handed thrust, the right shoulder driving through, the
  // hand 1.5 units out at 0.75 s, 49° left of the body's facing (scripts/clip-paths.mjs). `turn` squares it to the facing,
  // which also makes the ready stance (0.25 s, drawn back) left shoulder forward, as a spearman stands
  jab: { path: [[0, 0.25], [0.1, 0.7], [0.16, 0.95], [0.4, 1.55]], ready: 0.25, linger: 0.8, hl: 0.09, turn: 49, timedFrom: 0.11 },
  // the spear's chain (sim FRONT.chain): a short thrust out of the last one, the body square to it, then the long lunge that pushes them back
  jabCombo1: { path: [[0, 0.25], [0.1, 0.7], [0.15, 0.85], [0.34, 0.25]], ready: 0.25, linger: 0.8, hl: 0.09, turn: 5, timedFrom: 0.11, clip: 'jab' },
  jabCombo2: { path: [[0, 0.25], [0.1, 0.75], [0.42, 0.97], [0.75, 1.55]], ready: 0.25, linger: 0.6, hl: 0.12, turn: 62, timedFrom: 0.1, clip: 'jab' },
};
/**
 * Timed blows (ARMS.strikeStartup, every conjured weapon): the clip's wind-up (`start` to `cocked`) plays from the press
 * over the startup less the snap, holds cocked while RMB is held (a Heavy's charge pose is `charge`), and the snap from
 * cocked to `contact` ends exactly on the game's blow, where the moveset's path (or SHOT_TIMING) takes over. Keys are
 * clip seconds (scripts/clip-paths.mjs). why: design/2026-12-15-weapon-blow-timeline
 */
export const TIMED: Record<string, { key: string; strike: readonly TimedClip[]; /** The three of a chain (sim FRONT.chain). */ chain?: readonly TimedClip[]; heavy: TimedClip; sweep: TimedClip }> = {
  // the sword's charge holds the blade low across the body (0.2), where the camera sees it. why: code/2026-12-15-timed-blow-drawing
  sword: { key: 'fire', strike: [{ clip: 'attack0', start: 0, cocked: 0.36, contact: 0.56 }],
    // the cut from right to left stays wound up at the left (0.7), the same way back cuts from there and ends high at the right (0.36), and from
    // there the blade goes up for the chop (smash, 55° left of the facing, so turned by that)
    chain: [
      { clip: 'attack0', start: 0.2, cocked: 0.36, contact: 0.6, behind: RIM_ARC, path: [[0, 0.6], [0.1, 0.69], [0.42, 0.7]] },
      { clip: 'attack0', start: 0.69, cocked: 0.72, contact: 0.59, behind: RIM_ARC, path: [[0, 0.59], [0.1, 0.42], [0.42, 0.36]] },
      { clip: 'smash', start: 0.45, cocked: 0.7, contact: 0.89, side: 55, arc: CHOP_ARC, path: [[0, 0.89], [0.14, 1], [0.3, 1.05], [0.57, 1.7]] },
    ],
    heavy: { clip: 'attack0', start: 0, cocked: 0.2, contact: 0.56 },
    // the Sweep: the Strike's wind-up, the body coiling `turn` degrees so the blade at contact (61° off the facing,
    // measured) lies along the game's blade; held out at contact while the body turns once (`path`, s after the spin's
    // start: clip time), then the follow-through over the rest of the recovery
    sweep: { clip: 'attack0', start: 0, cocked: 0.36, contact: 0.56, turn: -61, path: [[0, 0.56], [SWORD_SPIN, 0.56], [SWORD_SPIN + 0.38, 1.33]] } },
  earthmaul: {
    key: 'earth',
    strike: [{ clip: 'smash', start: 0.4, cocked: 0.7, contact: 0.9, set: 'smash' }, { clip: 'swing', start: 0.15, cocked: 0.32, contact: 0.52, set: 'smashCombo1' }],
    chain: [{ clip: 'smash', start: 0.4, cocked: 0.7, contact: 0.9, set: 'smash' }, { clip: 'swing', start: 0.15, cocked: 0.32, contact: 0.52, set: 'smashCombo1' }, { clip: 'smash', start: 0.1, cocked: 0.7, contact: 0.92, set: 'smashCombo2' }],
    heavy: { clip: 'smash', start: 0.1, cocked: 0.7, contact: 0.92, set: 'smashHeavy' },
    sweep: { clip: 'smash', start: 0.1, cocked: 0.7, contact: 0.86, set: 'smashSweep' },
  },
  // the whip (lash: the hand back over the shoulder by 0.63, overhead at 1.0, cracked forward at 1.125); a Heavy's
  // charge holds the hand back (0.63) while the lash coils round the wizard (fx/weapons.ts); its Sweep cracks out and
  // holds the hand out while the body turns
  whip: {
    key: 'lightning', strike: [{ clip: 'lash', start: 0.125, cocked: 1.0, contact: 1.125 }], heavy: { clip: 'lash', start: 0.125, cocked: 0.63, contact: 1.125 },
    // one overhead, one thrown from the side, the last from far back over the shoulder
    chain: [{ clip: 'lash', start: 0.125, cocked: 1.0, contact: 1.125 }, { clip: 'lash', start: 0.4, cocked: 0.9, contact: 1.125, side: -38 }, { clip: 'lash', start: 0.125, cocked: 0.63, contact: 1.125, side: 24 }],
    sweep: { clip: 'lash', start: 0.125, cocked: 1.0, contact: 1.125, turn: WHIP_TURN, wind: WHIP_WIND, path: [[0, 1.125], [WHIP_SPIN, 1.125], [WHIP_SPIN + 0.3, 2.2]] },
  },
  // the spear and the trident (jab: the hand 1.5 u out at 0.75 s): drawn back from the ready stance, then thrust
  frostspear: { key: 'cold', strike: [{ clip: 'jab', start: 0.25, cocked: 0.45, contact: 0.75, set: 'jab' }],
    chain: [{ clip: 'jab', start: 0.25, cocked: 0.45, contact: 0.75, set: 'jab' }, { clip: 'jab', start: 0.25, cocked: 0.4, contact: 0.75, set: 'jabCombo1' }, { clip: 'jab', start: 0.25, cocked: 0.2, contact: 0.77, set: 'jabCombo2' }],
    heavy: { clip: 'jab', start: 0.25, cocked: 0.25, contact: 0.75, set: 'jabHeavy' }, sweep: { clip: 'jab', start: 0.25, cocked: 0.45, contact: 0.7, set: 'jabSweep' } },
  trident: { key: 'water', strike: [{ clip: 'jab', start: 0.25, cocked: 0.45, contact: 0.75, set: 'jab' }], heavy: { clip: 'jab', start: 0.25, cocked: 0.25, contact: 0.75, set: 'jabHeavy' }, sweep: { clip: 'jab', start: 0.25, cocked: 0.45, contact: 0.7, set: 'jabSweep' } },
  // the wand flicks its bolt out (bolt: released at 0.6 s)
  focus: { key: 'arcane', strike: [{ clip: 'bolt', start: 0.2, cocked: 0.5, contact: 0.6 }], heavy: { clip: 'bolt', start: 0.2, cocked: 0.45, contact: 0.6 }, sweep: { clip: 'bolt', start: 0.2, cocked: 0.5, contact: 0.6 } },
  // the bow (shoot: drawn at 3.15 s, loosed at 3.25): raised first unless already drawn (sim bowDrawn, RigState.aimed),
  // when it looses from the drawn pose; the draw is the Heavy's charge
  icebow: { key: 'ice', strike: [{ clip: 'shoot', start: 2.0, cocked: 3.15, contact: 3.25, set: 'shoot' }], heavy: { clip: 'shoot', start: 2.0, cocked: 3.15, contact: 3.25, set: 'shoot' }, sweep: { clip: 'shoot', start: 2.0, cocked: 3.15, contact: 3.25, set: 'shoot' } },
  // the healing hands push both palms out (the cast's push, out at 0.917 s) and draw them back; only the Strike is timed
  hands: {
    key: 'life', strike: [{ clip: 'cast', start: 0.667, cocked: 0.8, contact: 0.917, path: [[0, 0.917], [0.1, 1.05], [0.29, 1.5]] }],
    heavy: { clip: 'cast', start: 0.667, cocked: 0.8, contact: 0.917 }, sweep: { clip: 'cast', start: 0.667, cocked: 0.8, contact: 0.917 },
  },
};
interface TimedClip { clip: string; start: number; cocked: number; contact: number; set?: string; turn?: number; /** Degrees the body is turned by throughout. */ side?: number; /** The blade's own keys (as SMASH_ARC). */ arc?: readonly (readonly [number, number, number])[]; /** Those keys with a guard on the other arm, which keeps the chest from turning all the way (LivePose.guardSquare). */ behind?: readonly (readonly [number, number, number])[]; wind?: number; path?: readonly (readonly [number, number])[] }
/** Where a timed blow's clip is: `since` s after the press, `to` s before contact (NaN while held), wind-up `wind` s, snap `snap` s. */
export function timedClipTime(c: TimedClip, since: number, to: number, wind: number, snap: number): number {
  if (to === to && to <= snap) return c.contact - (c.contact - c.cocked) * (snap > 0 ? to / snap : 0);
  return c.start + (c.cocked - c.start) * smooth01(wind > 0 ? since / wind : 1);
}
/** A Strike within COMBO_GAP s of the end of the last one's recovery (ARMS.strikeRecovery) moves its combo on, through COMBO_LEN blows (MOVESETS `Combo`n). */
export const COMBO_GAP = 0.5, COMBO_LEN = 2;
/** A Strike's place in its combo (RigState.combo), from the last one's place, the seconds since it and its weapon's Strike recovery (view3d/bodies-track.ts uses this). */
export const comboNext = (last: number, since: number, recovery: number): number => (since < recovery + COMBO_GAP ? (last + 1) % COMBO_LEN : 0);
/** A maul's haft at clip time `t` on its arc's keys (SMASH_ARC): [elevation, sideways] degrees, straight between keys, held past the ends. */
export function arcAt(arc: readonly (readonly [number, number, number])[], t: number): [number, number] {
  if (t <= arc[0][0]) return [arc[0][1], arc[0][2]];
  for (let k = 1; k < arc.length; k++) {
    const b = arc[k];
    if (t <= b[0]) { const a = arc[k - 1], u = (t - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; }
  }
  const z = arc[arc.length - 1];
  return [z[1], z[2]];
}
/** Clip time on a moveset's path `s` seconds after the blow (clamped to its ends). */
export function pathTime(path: readonly (readonly [number, number])[], s: number): number {
  if (s <= path[0][0]) return path[0][1];
  for (let k = 1; k < path.length; k++) {
    const [s1, t1] = path[k];
    if (s <= s1) { const [s0, t0] = path[k - 1]; return t0 + ((s - s0) / (s1 - s0)) * (t1 - t0); }
  }
  return path[path.length - 1][1];
}
/** A Heavy held: the body turns this many degrees further side-on than the ready stance, by half charge. */
const COIL = 25;
/** After a moveset's ready stance, its shaft is lifted back to the carry over this many seconds. */
const SHAFT_LIFT = 0.6;
/** The half-life (s) of the wizard's blended transitions (model-pose blendPose); a moveset's settle sets its own. */
const BLEND_HL = 0.05;
/**
 * Where a one-shot's clip is `shotT` seconds after the game's release: the wind-up (from `first`, or SHOT_WIND before the
 * release) runs sped up to meet the release SHOT_LEAD later, then the clip plays on at its own pace.
 */
export function shotClipTime(o: { first: number; hit: number }, shotT: number, move = ''): number {
  const { wind, lead, after } = SHOT_TIMING[move] ?? SHOT_DEFAULT;
  const start = Math.max(o.first, o.hit - wind);
  return shotT >= lead ? o.hit + (shotT - lead) * after : start + (o.hit - start) * (shotT / lead);
}
/**
 * The bow's limbs on a quick shot (a Heavy's draw is its charge): bent as the string comes back on the shoot clip (drawn
 * at 3.15 s), then sprung back on the loose (3.25 s, TIMED.icebow) with a quick wobble through straight.
 */
function bowFlex(p: LivePose): number {
  if (p.move !== 'shoot') return 0;
  const DRAW = 1, loose = TIMED.icebow.strike[0].contact;
  if (p.t < loose) return DRAW * smooth01((p.t - 2.75) / 0.4);
  const s = p.t - loose;
  return DRAW * Math.exp(-s * 12) * Math.cos(s * 45);
}
/** The staff's blow takes the staff firmly over GRIP_IN (s) and lets it settle upright over GRIP_OUT as the blow ends. */
const GRIP_IN = 0.12, GRIP_OUT = 0.35;
/** How far a blow leaves a carried guard where the body faces (LivePose.guardSquare): carried along all the way with the shoulders it would go through hat and robe. */
const GUARD_STEADY = 0.65;
/** Blocking (livePose): the guard clip eases in over BLOCK_IN s and plays GUARD_RATE times fast to GUARD_HOLD of its length, held there. */
const BLOCK_IN = 0.12, GUARD_HOLD = 0.75, GUARD_RATE = 2.5;
const smooth01 = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

/**
 * A knockdown, for any length the sim gives it (b.down): thrown onto the back over FALL.land s (`path`, [s, death clip s]),
 * lying there, then up on the `rise` clip (flat, a hand, a knee, standing). The body reaches its knee (`knee`, clip s) as
 * the sim lets it act again and finishes standing over `tail` s after, into its legs if it walks, so the short knockdowns
 * (0.6 s) still show a whole get-up without holding the player any longer. `before` is the longest it takes to the knee.
 * Under `stumble` s in all there is no time to fall: the body drops to its knee and comes back up.
 * why: code/2026-12-22-knockdown-get-up
 */
const FALL = { land: 0.3, path: [[0, 0.2], [0.3, 1.0], [0.75, 1.75]], stumble: 0.4 } as const;
export const RISE = { from: 0.1, knee: 0.8, up: 1.35, before: 0.55, tail: 0.35, revive: 0.7, hl: 0.06 } as const;
/** How much of the clip's throw above standing a knocked-down body keeps (LivePose.knock): the brute is heavy. */
const THROW = { brute: 0.15, other: 0.4 };
/** Seconds before it can act again that a body knocked down for `total` s starts getting up. */
export const riseLead = (total: number): number => (total < FALL.stumble ? total : Math.min(RISE.before, total - FALL.land));
/** s into the death clip that one sinks back from, `t` s into the get-up. */
const sinksFrom = (t: number): number => FALL.path[1][1] + (FALL.path[0][1] - FALL.path[1][1]) * Math.min(1, Math.max(0, (t - RISE.from) / (RISE.up - RISE.from)));
/** Where the death starts (deathFrom) of one who is shown getting up by something else (view3d/dead-rise.ts), `t` s into the clip. */
export const deathRising = (t: number, face: number): { from: number; face: number; rise: number } => ({ from: sinksFrom(t), face, rise: t });
/**
 * Where the death of a body killed in a knockdown starts: `from` s into the death clip, facing `face`. Lying, it stays
 * down as it lies. Getting up (`rise`, its clip s then), it sinks back from there: the further up it was, the more of the
 * fall it plays (from FALL.path's start when standing). Null when it isn't in a knockdown.
 */
export function deathFrom(slug: string, s: RigState, who: number): { from: number; face: number; rise?: number } | null {
  if (s.fell !== s.fell) return null;
  const p = livePose(slug, s, who);
  if (p.move === 'death') return { from: p.t, face: p.face };
  if (p.move !== 'rise') return null;
  return deathRising(p.t, p.face);
}
/** How long (s) a body killed getting up takes to ease from that pose into its fall. */
export const DEATH_EASE = 0.15;
/** Art px a model unit is drawn at (view3d/bodies.ts BODY_SCALE, at 16 px a world unit), for a clip's stride. */
const STRIDE_PX = 17;
/** Seconds a get-up runs on after the body can act again (RigState.fell ends with it). */
export const riseTail = (revived: boolean): number => (revived ? RISE.revive : RISE.tail);

/** Each conjured weapon's carrier, by element. Life uses the bare hands. */
export const WEAPON_PROP: Record<string, string> ={ sigil: 'sword', fire: 'sword', earth: 'earthmaul', arcane: 'focus', ice: 'icebow', cold: 'frostspear', lightning: 'whip', water: 'trident' };
/**
 * The wizard's props to show: its conjured weapon's in place of the staff (none for bare hands), and its guard's on the forearm (GUARD_NAME is the prop's name).
 */
function wizardProps(s: RigState): string[] {
  const wp = s.weapon >= 1 && s.weapon <= N_EL ? WEAPON_PROP[elementName(s.weapon)] : undefined, gp = s.guard ? GUARD_NAME[s.guard] : undefined;
  return [...(wp ? [wp] : s.bare ? [] : ['staff']), ...(gp ? [gp] : [])];
}
/** The legs of a body on the move, by the way it has gone: the clip and s into it, to go under a move of its upper body. */
export function legsUnder(slug: string, s: RigState): { legs: string; tl: number } {
  const legs = s.spd >= 1 ? 'run' : 'walk', c = liveMeta(slug)!.clips[legs], u = s.dist / ((c?.stride ?? 1) * STRIDE_PX);
  return { legs, tl: (((u % 1) + 1) % 1) * (c?.duration ?? 1) };
}
/**
 * What a live model shows for a rig state, as a clip time. An attack runs on the game's clock with its hit on the game's
 * hit; a cut hold is skipped.
 */
export function livePose(slug: string, s: RigState, who: number): LivePose {
  const meta = liveMeta(slug)!, face = s.faceT, flash = s.flash >= 9;
  const dur = (m: string) => meta.clips[m]?.duration ?? 1;
  // walk and run go by the distance walked over the clip's stride (STRIDE_PX: art px),
  // so the feet stay planted whatever the body's speed
  const step = (m: string) => {
    const c = meta.clips[m], stride = (c?.stride ?? 1) * STRIDE_PX;
    return (((s.dist / stride) % 1) + 1) % 1 * (c?.duration ?? 1);
  };
  const legs = s.spd >= 1 ? 'run' : 'walk';
  // a moving body's legs under a move that drives its upper body (the wizard casts while walking)
  const under = s.spd > 0 ? legsUnder(slug, s) : {};
  // standing and turning on the spot: the walk's legs at the turn steps' phase under the standing body (#3)
  const turnSteps = s.spd === 0 && s.turnPh > 0 ? { legs: 'walk', tl: s.turnPh * dur('walk') } : {};
  // after a one-shot's last frame its pose eases into the legs (or the standing pose) over BLEND
  const after = (move: string, last: number, over: number, extra: Partial<LivePose> = {}): LivePose | null => {
    if (over < 0 || over >= BLEND) return null;
    const k = over / BLEND;
    return { move, t: last, face, flash, ...extra, move2: s.spd > 0 ? legs : 'walk', t2: s.spd > 0 ? step(legs) : 0, w2: k * k * (3 - 2 * k) };
  };
  const inlays = { weaponInlay: s.weaponInlay, guardInlay: s.guardInlay };   // on a wizard's gear, whatever he does with it
  const knocked = knockPose();
  if (knocked) return knocked;
  if (s.dead > 0) return { move: 'death', t: dur('death') * Math.min(1, s.dead), face, flash, ...(s.kind === 'wizard' ? { props: wizardProps(s), ...inlays } : {}) };
  // the wizard's changes of move blend from the pose on screen (model-pose blendPose); `settle` (a moveset's ready pose let go) eases slower
  let settle = 0, lift: number | undefined;
  if (s.kind === 'wizard') {
    const p = wizardPose(), raised = s.block > 0 && s.guard && p.guardUp === undefined, sweeps = s.tb ? s.tb === 3 : s.blow === 2;
    // a two-handed weapon (the bow, the maul) carries the guard on its back
    return { ...p, drawBow: s.charge || bowFlex(p), ...inlays, hl: settle || BLEND_HL, ...(lift !== undefined && p.aim === undefined ? { aim: lift } : {}), ...(s.guard && twoHanded(s.weapon) ? { sling: 1 } : {}),
      // a blow from behind a raised guard (sim FRONT.swing): the guard stays where it stops blows; a carried one goes along with a blow only in part (a Sweep turns the whole body, guard and all)
      ...(raised ? { guardUp: smooth01(Math.min(1, s.block / 60 / BLOCK_IN)), ...(sweeps ? {} : { guardSquare: 1 }), ...(sweeps || p.legs || !meta.clips.brace ? {} : { legs: 'brace', tl: dur('brace') * GUARD_HOLD, turn: 0 }) } : p.grip && s.guard && !twoHanded(s.weapon) && !sweeps ? { guardSquare: GUARD_STEADY * p.grip } : {}) };
  }
  /** Down from a knock, or getting up from one (FALL, RISE); null once it is up, or it acts before it is. */
  function knockPose(): LivePose | null {
    if (s.fell !== s.fell || !meta.clips.rise || !meta.clips.death) return null;
    const wiz = s.kind === 'wizard', gear: Partial<LivePose> = wiz ? { props: wizardProps(s), seat: X.TEAMS[s.pal % X.TEAMS.length], grip: 1, ...inlays } : {};
    // out of health: thrown down the same way, but the staff drops and the body lies until it is raised
    if (s.toUp === Infinity) return { move: 'death', t: pathTime(FALL.path, s.fell) + Math.min(0.6, Math.max(0, s.fell - 0.75)), face: turned(s.fell / 0.1), flash, ...gear };
    const total = s.fell + s.toUp, lead = s.revived ? 0 : riseLead(total), short = !s.revived && total < FALL.stumble;
    if (s.toUp > lead) return { move: 'death', t: pathTime(FALL.path, s.fell), knock: s.kind === 'brute' ? THROW.brute : THROW.other, hl: RISE.hl, face: turned(s.fell / 0.1), flash, ...gear };
    const tail = riseTail(!!s.revived), after = Math.max(0, -s.toUp);
    // a blow, a cast or a block takes over as soon as the sim allows it (an enemy's hitT runs on after its last blow: only a newer one)
    if (s.toUp <= 0 && (wiz ? s.tb > 0 || s.cast > 0 || s.block > 0 || s.charge > 0 || (s.shot > 0 && s.shotT < after) : s.hitT < after || s.hold > 0)) return null;
    const start = short ? RISE.knee - 0.15 : RISE.from, knee = s.revived ? start : RISE.knee;
    const t = s.toUp > 0 ? start + (knee - start) * (1 - s.toUp / lead) : knee + (RISE.up - knee) * (after / tail);
    const over = smooth01(s.revived ? (after / tail - 0.5) * 2 : after / tail);
    return { move: 'rise', t, move2: s.spd > 0 ? legs : 'walk', t2: s.spd > 0 ? step(legs) : 0, w2: over, hl: RISE.hl, flash, ...gear, grip: 1 - over,
      face: short ? face : turned(1 - (lead - s.toUp) / (lead + tail)) };
  }
  /** The facing between the body's own (k 0) and the one it fell with (k 1), the short way round. */
  function turned(k: number): number {
    const d = s.fallFace - face;
    return face + Math.atan2(Math.sin(d), Math.cos(d)) * smooth01(k);
  }
  /** The Strike this one is: its place in the sim's chain, or in the combo the view counts. */
  function strikeOf(tw: (typeof TIMED)[string]): TimedClip {
    const all = (s.chain && tw.chain) || tw.strike, c = all[s.combo % all.length];
    return s.guard && c.behind ? { ...c, arc: c.behind } : c;
  }
  function wizardPose(): LivePose {
    const seat = X.TEAMS[s.pal % X.TEAMS.length], c = meta.casts?.cast, props = wizardProps(s);
    // a moveset's blow (the jab): its path through the clip, then the ready pose held for its linger unless a cast or a
    // block takes over; the shaft points along the facing throughout
    const base = blowOf(props[0]), own = MOVESETS[base] && meta.clips[base];
    // `free`: the weapon keeps the hand's own hold (no shaft aim); `arc`: a maul's haft on its swing's keys at clip time
    // `t` (LivePose.arc); `haft`: a two-hander's haft out along the arms, leaned down by it (LivePose.haft)
    const free = (m: { free?: boolean; haft?: number; arc?: readonly (readonly [number, number, number])[] }, t: number) =>
      (m.arc ? { arc: arcAt(m.arc, t) } : m.haft !== undefined ? { haft: m.haft } : m.free ? {} : { aim: 1 });
    const busy = s.cast > 0 || s.block > 0;
    // a timed weapon's blow, from the press to the contact (TIMED)
    const tw = TIMED[props[0] ?? (s.weapon === EL.life ? 'hands' : '')];
    if (tw && s.tb && meta.clips[tw.strike[0].clip]) {
      const heavyBlow = s.tb === 2, c0 = heavyBlow ? tw.heavy : s.tb === 3 ? tw.sweep : strikeOf(tw), set = c0.set ? MOVESETS[c0.set] : undefined;
      // the bow already drawn (sim bowDrawn) looses from the drawn pose; otherwise it is raised first (ARMS.bowRaise)
      const bow = tw.key === 'ice' && !heavyBlow, c = bow && s.aimed > 0 ? { ...c0, start: c0.cocked } : c0;
      const st = bow && !s.aimed ? ARMS.bowRaise : (ARMS.strikeStartup[tw.key] ?? 0) * (s.chain && s.tb === 1 ? CHAIN.startup[s.combo] : 1), snap = (heavyBlow ? ARMS.heavySnap : ARMS.strikeSnap)[tw.key] ?? 0;
      const clip = meta.clips[c.clip] ? c.clip : tw.strike[0].clip;
      const t = timedClipTime(c, s.tbSince, s.tbTo, Math.max(0.01, st - snap), snap);
      // a Heavy held: the maul coils further round as it charges, stage by stage (the sinking is bodies.ts's)
      const coil = heavyBlow && s.tbTo !== s.tbTo && props[0] === 'earthmaul' ? COIL * smooth01(s.stage / 3) : 0;
      // a Sweep's own turn (the sword's) coils in over the wind-up
      const own = (c.turn ?? 0) * smooth01(s.tbSince / Math.max(0.01, st));
      // the whip's Sweep winds back against its spin and swings through into it (WHIP_WIND)
      const wound = c.wind ? c.wind * windSwing(s.tbTo === s.tbTo ? s.tbSince / Math.max(0.01, s.tbSince + s.tbTo) : s.tbSince / Math.max(0.01, st)) : 0;
      return { move: clip, t, face, flash, seat, grip: 1, ...(set ? free(set, t) : c.arc ? { arc: arcAt(c.arc, t) } : {}), props, turn: (set?.turn ?? c.side ?? 0) + coil + own + wound, ...under };
    }
    // a timed Sweep: from the facing its spin started on, the body turns once with the game's blade (sim sweepTurn)
    const f0 = s.spinFace === s.spinFace ? s.spinFace : face;
    const spunBy = (len: number) => (s.shotT < len ? f0 - TAU * sweepTurn(s.shotT / len, tw ? sweepFling(tw.key) : 0) : f0);
    // a timed blow with its own path through the clip from contact (the sword's and the whip's Sweeps, the hands' push)
    const sw = !tw || s.shot !== 1 ? undefined : s.blow === 2 ? tw.sweep : s.blow === 1 ? tw.heavy : strikeOf(tw);
    const swordSweep = !!sw?.path && (s.blow !== 2 || s.spin > 0) && !!meta.clips[sw.clip];
    if (sw?.path && swordSweep && s.shotT >= 0) {
      const end = sw.path[sw.path.length - 1], spin = s.blow === 2 ? s.spin : 0;
      // a Sweep's coil (the blade along the game's) eases back to the facing over the follow-through, a `side` over its last 0.25 s
      const turn = spin ? (sw.turn ?? 0) * (1 - smooth01((s.shotT - spin) / (end[0] - spin))) : (sw.side ?? 0) * (1 - smooth01((s.shotT - end[0] + 0.25) / 0.25));
      if (s.shotT < end[0]) return { move: sw.clip, t: pathTime(sw.path, s.shotT), face: spin ? spunBy(spin) : face, flash, seat, grip: 1, ...(sw.arc ? { arc: arcAt(sw.arc, pathTime(sw.path, s.shotT)) } : {}), props, turn, ...under };
      const out = after(sw.clip, end[1], s.shotT - end[0], { seat, grip: 1, props, ...under });
      if (out) return out;
    }
    // a Heavy held: the ready stance, the body coiling further round as it charges
    if (own && s.charge > 0 && !busy) {
      const r = MOVESETS[base];
      return { move: base, t: r.coil ?? r.ready, face, flash, seat, grip: 1, ...free(r, r.coil ?? r.ready), props, turn: (r.turn ?? 0) + COIL * smooth01(s.charge * 2), ...under };
    }
    const kind = s.blow === 1 ? 'Heavy' : s.blow === 2 ? 'Sweep' : s.combo ? 'Combo' + s.combo : '';
    const pick = s.shot === 1 ? MOVESETS[base + kind] : undefined;
    const set = s.shot === 1 && !swordSweep ? (pick && meta.clips[pick.clip ?? base] ? pick : MOVESETS[base]) : undefined;
    let settling = false;
    if (set && s.shotT >= 0 && own) {
      // a timed weapon enters its path at the contact frame (`timedFrom`, path s)
      const move = set.clip ?? base, end = set.path[set.path.length - 1][0], pt = s.shotT + (tw ? set.timedFrom ?? 0 : 0);
      // a Sweep turns the body once round, the way the ring goes (against the clock on screen)
      const spun = s.blow === 2 && s.spin > 0 ? spunBy(s.spin) : set.spin && s.shotT < set.spin ? face - TAU * smooth01(s.shotT / set.spin) : face;
      if (pt < end) return { move, t: pathTime(set.path, pt), face: spun, flash, seat, grip: 1, ...free(set, pathTime(set.path, pt)), props, turn: set.turn, ...under, ...(set.slide ? { slide: pathTime(set.slide, pt) } : {}) };
      if (pt < end + set.linger && !busy) return { move, t: set.ready, face, flash, seat, grip: 1, ...free(set, set.ready), props, turn: set.turn, ...under };
      if (pt < end + set.linger + 1 && !busy) {
        settle = set.hl; settling = true;
        // the body settles fast, but the shaft is lifted back to the carry over SHAFT_LIFT: at the blend's pace a long
        // shaft swings up through the air like a second blow
        if (!set.free) lift = 1 - smooth01((pt - end - set.linger) / SHAFT_LIFT);
      }
    }
    // the bow held drawn while the aim is on an enemy in range (RigState.aimed)
    if (own && MOVESETS[base].raise && s.aimed && !busy) {
      const r = MOVESETS[base];
      return { move: base, t: r.ready, face, flash, seat, grip: 1, ...free(r, r.ready), props, turn: r.turn, ...under };
    }
    if (own && MOVESETS[base].raise && !settling && !busy) settle = MOVESETS[base].hl;   // lowered at the stance's pace too
    // a one-shot (a weapon's blow, an Area or Self cast) plays its whole wind-up, squeezed into the SHOT_LEAD between the
    // game's release and the body's (shotClipTime), easing in from the standing pose, over the legs if the wizard walks
    // on, then eases back
    if (s.shot && !set && !swordSweep) {
      const move = s.shot === 1 ? blowOf(props[0]) : s.shot === 2 ? 'area' : 'self';
      // a timed blow's clip arrives at its contact frame on the game's blow
      const a = meta.attacks[0], cast = meta.casts?.[move], hit = tw && s.shot === 1 && tw.strike[0].clip === move ? tw.strike[0].contact : undefined;
      const o = move === 'attack0' ? (a ? { first: a.first, hit: TIMED.sword.strike[0].contact, last: a.last } : undefined) : cast && hit !== undefined ? { ...cast, hit } : cast;
      if (o && s.shotT >= 0) {
        const t = shotClipTime(o, s.shotT, move), standing = s.spd > 0 ? legs : 'walk';
        // the staff's blow grips the staff firmly (it swings with the hand) and lets it settle upright again after
        // a timed blow (the sword) arrives here at its contact frame, already gripped and out of the standing pose
        const timed = !!tw && s.shot === 1;
        const grip = s.shot === 1 ? (timed ? 1 : smooth01(s.shotT / GRIP_IN)) * smooth01((o.last + BLEND - t) / GRIP_OUT) : undefined;
        const into = timed ? 0 : 1 - smooth01(s.shotT / SHOT_EASE);
        const aim = move === 'thrust' ? grip : undefined;   // the shaft thrusts along the facing, not along the hand's tilt
        if (t <= o.last) return { move, t, face, flash, seat, grip, aim, props, ...under, ...(into > 0 ? { move2: standing, t2: s.spd > 0 ? step(legs) : 0, w2: into } : {}) };
        const out = after(move, o.last, (t - o.last) / shotRate(move), { seat, grip, aim, props, ...under });
        if (out) return out;
      }
    }
    // Blocking: the guard raised. The tower guards (Bulwark, Spike kite) brace behind theirs in a crouch; the rest hold
    // theirs across the chest (Meshy text-to-motion clips: the library's boxing guards hold it up under the hat brim). Each plays fast to its held pose and
    // stays there, easing in over BLOCK_IN, over the legs if the wizard walks while blocking.
    if (s.block > 0 && s.guard && meta.clips.block) {
      const tower = (s.guard === GUARD.bulwark || s.guard === GUARD.spike) && !!meta.clips.brace, mv = tower ? 'brace' : 'block', d = dur(mv), sec = s.block / 60;
      const t = Math.min(d * GUARD_HOLD, sec * GUARD_RATE), k = Math.min(1, sec / BLOCK_IN);   // up fast, then held
      const e = k * k * (3 - 2 * k);
      return { move: mv, t, face, flash, seat, props, ...under, move2: s.spd > 0 ? legs : 'walk', t2: s.spd > 0 ? step(legs) : 0, w2: 1 - e, guardUp: e, ...(tower && s.spd > 0 ? { guardSquare: e } : {}) };
    }
    // a Force cast: the push clip into its full stretch (halfway from the release to the clip's end), held while the
    // spell flows. Queuing runes plays nothing: the body only casts when the spell goes off.
    if (c && s.cast > 0) { const held = c.hit + (c.last - c.hit) / 2; return { move: 'cast', t: c.first + (held - c.first) * Math.min(1, s.cast), face, flash, seat, props, ...under }; }
    if (s.spd > 0) return { move: legs, t: step(legs), face, flash, seat, props };
    return { move: 'walk', t: 0, face, flash, seat, props, ...turnSteps };
  }
  // a model with a flinch or a get-up blends between its moves (model-pose blendPose), so the flinch neither pops in over a swing
  // nor snaps back out of it
  const body = bodyPose();
  const all = s.rider ? { ...body, rider: s.rider } : body;
  return meta.clips.hurt || meta.clips.rise ? { ...all, hl: HURT.hl } : all;
  function bodyPose(): LivePose {
    // a flinch: on a model that has one, from a full hit taken after its own blow's contact (bodies-track starts none in
    // a wind-up, and a new wind-up takes over from it); the legs keep walking under it
    if (s.hurtT === s.hurtT && meta.clips.hurt && !(s.hitT < s.hurtT)) return { move: 'hurt', t: HURT.from + s.hurtT * HURT.rate, face, flash, ...under };
    if (s.own && meta.clips[s.own.move]) return { move: s.own.move, t: s.own.t, loop: s.own.loop, mix: s.own.mix, face, flash };
    if ((s.hitT === s.hitT || s.hold > 0) && meta.attacks.length) {
      const a = meta.attacks[variantOf(who, s.swing, meta.attacks.length)];
      const cut = a.cut, gap = cut ? cut[1] - cut[0] + 1 / meta.fps : 0;
      // time on the clip with the cut hold taken out, then back to clip time
      const kept = (t: number) => (cut && t > cut[1] ? t - gap : t);
      const u = kept(a.hit) + (s.hold > 0 ? 1 / meta.fps : s.hitT);
      const t = Math.max(a.first, cut && u >= cut[0] ? u + gap : u);
      // the game creeps a goblin forward through its recovery: once the follow-through is done and it moves, its legs
      // take over (a crossfade into the walk), so it doesn't slide on the attack's planted feet
      const k = s.spd > 0 && s.hitT > FOLLOW ? Math.min(1, (s.hitT - FOLLOW) / BLEND) : 0;
      const w2 = k * k * (3 - 2 * k);
      // one that runs after you while it winds up (sim hunt.ts) runs under its swing
      const chases = s.chases ? under : {};
      if (t <= a.last && w2 < 1) return { move: a.clip, t, face, flash, ...chases, ...(w2 > 0 ? { move2: legs, t2: step(legs), w2 } : {}) };
      // past its last frame (a clip cut short, like the shieldbearer's thrust): ease into the legs instead of snapping
      const out = w2 < 1 ? after(a.clip, a.last, t - a.last) : null;
      if (out) return out;
    }
    if (s.spd > 0) return { move: legs, t: step(legs), face, flash };
    return { move: 'walk', t: 0, face, flash, ...turnSteps };
  }
}

/** A multiply tint for a model's statuses (the code rigs paint them on the body): on a Pixi sprite, or into the 3D materials. */
export function statusTint(s: RigState): number {
  if (s.frozen > 0) return 0x8fd0ff;
  if (s.shock) return 0xfff2a0;
  if (s.burn > 0) return s.burnF & 1 ? 0xffb070 : 0xff9a60;
  if (s.wet > 0) return 0xa8c4ff;
  if (s.chill > 0) return 0xd0e6ff;
  return 0xffffff;
}
