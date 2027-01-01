/**
 * A body's drawing state: what view3d/bodies-track.ts fills each frame from the sim and view3d/bodies.ts poses its
 * model from.
 */
export type RigKind = 'wizard' | 'goblin' | 'archer' | 'brute' | 'dummy' | 'bramble' | 'sack' | 'soldier';

/** Clips played together: each one's name, its share of the whole, and where on it, s. */
export type Mix = readonly (readonly [string, number, number])[];

/** Everything a rig needs to draw one frame. */
export interface RigState {
  kind: RigKind;
  /** The live model they are drawn with whatever their kind: a patient's own (view3d/patients.ts). */
  slug?: string;
  /** Wizard: seat (robe). Goblin: palette 0..2. */
  pal: number;
  variant: number;
  seed: number;
  /** Facing in radians on the un-squashed ground: 0 = east, PI/2 = toward the camera. */
  face: number;
  /** Walk amount 0..1.2 and phase (radians, one stride per PI). */
  spd: number; ph: number;
  /** Idle breathing phase, radians. */
  idle: number;
  /** Screen velocity (art px/s): robe sway and hat lag. */
  vx: number; vy: number;
  /** Poses 0..1: prep = staff raised (gathering, Area, Place); cast = staff held out level (Force). */
  prep: number; cast: number;
  sq: number;
  /** Knocked down: 0 standing .. 1 lying. */
  dead: number;
  /**
   * Live 3D only, a model with a `rise` clip (live-pose.ts knockPose): seconds since the body was knocked down (NaN when it
   * isn't, or once it is back on its feet), seconds until it can act again (negative after, Infinity while out of
   * health), the facing it falls with (rad: its back along the knock), and 1 if it got up from being out of health.
   */
  fell: number; toUp: number; fallFace: number; revived: number;
  // statuses, 0..1, and the animation frame of the ones that flicker
  burn: number; burnF: number;
  wet: number; wetF: number;
  frozen: number;
  /** How far the ice on it has given, 0..1 in the freeze's last second (thaw.ts). */
  thaw: number;
  chill: number;
  shock: number;
  /** Hit flash level 0..16 (dithered white silhouette). */
  flash: number;
  /** Brute arm poses (-1 = none) and the archer's draw. */
  punch: number; smash: number; draw: number;
  /**
   * An enemy's attack (art/enemy-attacks.ts): -1 none; 0..0.5 the wind-up (the telegraph pose builds
   * to 0.5), 0.5..0.6 the blow landing, 0.6 the strike held, 0.6..1 the recovery back to rest.
   * The grabber's dash is 0.6. hold: the grabber has a wizard in its claws (1 / 2: the squeeze frames).
   */
  atk: number; hold: number;
  /** It runs after somebody while it winds up (sim hunt.ts): its legs run under the swing. */
  chases?: boolean;
  /**
   * Seconds from the enemy's hit (live-pose.ts plays the attack clip against it), negative in the wind-up; NaN when it
   * isn't attacking.
   */
  hitT: number;
  /** A move of its own that it is in, by its model's clip (a drummer drumming): where on the clip, s, and whether it goes round. It goes before the attack's own timing. mix: clips laid over it, as [clip, share of the whole, s]. */
  own?: { move: string; t: number; loop: boolean; mix?: Mix } | null;
  /** What the one on its back does meanwhile: a clip of the same model that moves only him, and where on it, s. */
  rider?: { move: string; t: number } | null;
  /** Seconds since the body last took a full hit (a model with a `hurt` clip flinches through it: live-pose.ts HURT); NaN for none. */
  hurtT: number;
  /** The body's swing count, so each attack picks its own variant (live-pose.ts variantOf). */
  swing: number;
  /**
   * Live 3D only, unrounded so a model turns and steps smoothly: the facing in radians, and the art px walked, which drives the walk and run clips by their stride.
   */
  faceT: number; dist: number;
  /**
   * Live 3D only: a standing body's turn steps, in walk cycles (bodies-track.ts `turnPh`): while it turns on the spot its legs
   * play the walk at this phase, so the feet step round with it (#3); a whole number is standing.
   */
  turnPh: number;
  /**
   * Live 3D only: a wizard's latest one-shot move and the seconds since it went off: 1 a weapon blow (Strike or
   * Sweep), 2 an Area cast, 3 a Self cast; 0 none.
   */
  shot: number; shotT: number;
  /** Live 3D only: which weapon blow `shot` 1 is (0 a Strike, 1 a Heavy, 2 a Sweep), and a Heavy held now, its charge 0..1 (0 none). */
  blow: number; charge: number;
  /**
   * Live 3D only: a timed weapon's blow before its contact (ARMS.strikeStartup: the sword, the maul): 0 none, 1 a
   * Strike (pressed, or released and on its way), 2 a Heavy (charging, or released), 3 a Sweep (to its spin's start);
   * the seconds since the press; the seconds to contact once the sim knows it (NaN while RMB is held); the charge stage
   * (sim chargeStage: 1..3).
   */
  tb: number; tbSince: number; tbTo: number; stage: number;
  /** Live 3D only: a timed weapon's Sweep (sim ARMS.sweepSpin): the facing its spin started on (rad, NaN none) and the spin's length (s, 0 none). */
  spinFace: number; spin: number;
  /** Live 3D only: a Strike's place in a combo (0 the first; each Strike soon after the last moves it on, live-pose.ts COMBO_GAP). `chain`: 1 where the sim keeps that place, in a chain of three (sim FRONT.chain). */
  combo: number; chain: number;
  /** Live 3D only: 1 while a seat's aim is on an enemy within its weapon's range (the bow is held drawn). */
  aimed: number;
  /** Live 3D only: a seat's conjured weapon (its element id, 0 none) and guard (GUARD id, 0 none), shown as 3D props. */
  weapon: number; guard: number;
  /** Live 3D only: the elements added to the conjured weapon and to the guard (art/inlay.ts packInlay), 0 none. */
  weaponInlay: number; guardInlay: number;
  /** Live 3D only: ticks a seat's guard has been held up (blocking), 0 when lowered: the wizard plays its guard clip. */
  block: number;
  /** The weapon has left its hands (a dropped bow or shield), so it isn't drawn. On a wizard: a conjured weapon replaces the staff. */
  bare: number;
  /** Drawn this many times the size of the others of its model. */
  size: number;
}
