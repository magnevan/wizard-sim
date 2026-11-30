/**
 * A body's drawing state: what view3d/bodies-track.ts fills each frame from the sim and view3d/bodies.ts poses its
 * model from. It began as the pixel rigs' state (the pixel game is gone, see git history), so a few fields only the
 * pixel rigs read are still here.
 */
export type RigKind = 'wizard' | 'goblin' | 'archer' | 'brute' | 'dummy' | 'bramble' | 'sack' | 'soldier';

/** Everything a rig needs to draw one frame. art/actors.ts fills it with quantized values. */
export interface RigState {
  kind: RigKind;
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
  // statuses, 0..1, and the animation frame of the ones that flicker
  burn: number; burnF: number;
  wet: number; wetF: number;
  frozen: number;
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
  /**
   * Sprites only (art/sprites.ts plays the clip in real time, so the frame cache key leaves it out): seconds from the
   * enemy's hit, negative in the wind-up; NaN when it isn't attacking.
   */
  hitT: number;
  /** Sprites only: the body's swing count (view.ts), so each attack picks its own variant. */
  swing: number;
  /**
   * Live 3D only (art/live3d.ts), unrounded so a model turns and steps smoothly (face and ph are rounded for the rigs'
   * frame cache): the facing in radians, and the art px walked, which drives the walk and run clips by their stride.
   */
  faceT: number; dist: number;
  /**
   * Live 3D only: a standing body's turn steps, in walk cycles (view.ts `turnPh`): while it turns on the spot its legs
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
  /** Live 3D only: a Strike's place in a combo (0 the first; each Strike soon after the last moves it on, view.ts COMBO_GAP). */
  combo: number;
  /** Live 3D only: 1 while a seat's aim is on an enemy within its weapon's range (the bow is held drawn). */
  aimed: number;
  /** Live 3D only: a seat's conjured weapon (its element id, 0 none) and guard (GUARD id, 0 none), shown as 3D props. */
  weapon: number; guard: number;
  /** Live 3D only: the conjured weapon's infusion material (art/infuse.ts MAT), 0 none. */
  infuse: number;
  /** Live 3D only: ticks a seat's guard has been held up (blocking), 0 when lowered: the wizard plays its guard clip. */
  block: number;
  // Deaths only (art/deaths.ts paints these states uncached each frame; the view's cached states
  // never set them, so the frame cache key leaves them out):
  /** Tint every colour toward `tint` by tintK (a char, a scald flush). */
  tint: string | null; tintK: number;
  /** Outline colour (embers round a charred body); null = the usual dark outline. */
  outline: string | null;
  /** Eye colour (null = the usual), or eyes shut (a blink). */
  eyeCol: string | null; eyesShut: number;
  /** Which way a fall topples on screen: -1 / 1, or 0 to go by the seed. */
  fallSide: number;
  /** Hit flash colour (null = white). */
  flashCol: string | null;
  /** The weapon has left its hands (a dropped bow or shield), so it isn't drawn. On a wizard: a conjured weapon replaces the staff. */
  bare: number;
  /** The imp's crown flame, 1 = burning, 0 = out. */
  crown: number;
  /** Opacity, ordered-dithered (1 = solid). */
  alpha: number;
  /** The wizard's detailed drawing (the art test): 1 on. */
  hd: number;
}
