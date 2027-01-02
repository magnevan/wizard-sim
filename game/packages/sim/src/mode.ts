/**
 * A mode is the set of rules a world runs under besides the core game: how it starts, what drives its encounters,
 * what its seats can hold, and what extra state it keeps. The core step calls these hooks and never asks which
 * mode it is in, so a new mode (a campaign chapter's rules, an arcade mode) is a new Mode, not a branch in step.ts,
 * createWorld or runeMax. The registry is modes.ts; a world holds its mode as `w.mode` (code, not state: it is fixed
 * by the room, like `def`, and never in buffers()).
 */
import type { Deeds } from './deeds';
import type { Blow } from './blows';
import type { OwnCasts } from './casters';
import type { IceSite } from './ice';
import type { PlayerInput } from './input';
import type { YokeSite } from './furrow-yard';
import type { OxRules } from './ox';
import type { RoomDef } from './room';
import type { CheatState, PartyState, Room, World } from './world';

export type ModeId = 'sandbox' | 'survive' | 'battery' | 'yard' | 'court' | 'infirmary' | 'drum' | 'flame' | 'ice' | 'portals' | 'foes' | 'lengths' | 'challenge' | 'lobby' | 'barrow' | 'furrow' | 'stag' | 'lake' | 'sledge' | 'class' | 'pit' | 'oath' | 'bell' | 'wilds' | 'trip' | 'road' | 'opening';

export interface WorldOpts {
  /** False: no practice dummies in a room that would have them. */
  dummies?: boolean;
  room?: Room;
  /**
   * Start at this checkpoint of the mode (Mode.checkpoints), or come in by a gate (`arrive:<marker id>`, arrive.ts);
   * unknown ids and markers start at the beginning, at the room's starts.
   */
  checkpoint?: string;
  /** A campaign area: what the party brings from the last one (world.ts PartyState); none, the campaign's start. */
  party?: PartyState;
  /** The cheats that carry over from the last room (world.ts cheatsOf). */
  cheats?: CheatState;
}

/**
 * Where a party walking out of a room goes: the room, and the marker there it comes in by (the far side of the gate it
 * walked through; arrive.ts), or a checkpoint of that room, to begin there with nothing brought along; or none for the room's starts.
 */
export interface Leave { readonly room: string; readonly arrive?: string; readonly checkpoint?: string }

/**
 * A named place to start a chapter from part-way: for the chapter jump while testing, and for saves. Applied by
 * createWorld after the mode's setup, so every peer of a match builds the same world from the same id.
 */
export interface Checkpoint {
  readonly id: string;
  readonly name: string;
  readonly apply: (w: World) => void;
}

/**
 * Possessing a fixture (possess.ts): a wizard steps into something built (the battery's defences; later others) and
 * casts from it. While possessing, the core holds them still, nothing can hurt them, and their hands are put away;
 * this says how the fixture they're in aims and what its casts do.
 */
export interface Possession {
  /** The fixture seat i possesses (an index the mode knows), or -1. */
  of(w: World, i: number): number;
  /** What the seat's buttons do in it (the battery: spells only). */
  buttons(w: World, i: number, held: number): number;
  /** The way its casts face, in turns. */
  face(w: World, i: number): number;
  /** Where its placed spells land. */
  target(w: World, i: number): [number, number];
  /** Its spray: the way it goes and how far. */
  spray(w: World, i: number): { face: number; range: number };
  /** The spray also catches what's this near where it lands (0: nothing more). */
  readonly splash: number;
  /** Its one close blast: Area, and the Weapon's imbued burst too, make a ring this wide on the side it faces. */
  readonly ring: number;
  /** What each rune past the first adds: to the ring's reach and a placed spell's radius (u), and to the spray's width (sprayShape). */
  readonly perRune: { readonly ring: number; readonly place: number; readonly spray: number };
  /**
   * It stands in the open: its ring is a whole one, made with the cursor on it (`at`), and aimed anywhere else the Weapon's
   * burst is a fan `reach` u long (`perRune` longer a rune) and `half` turns to either side.
   */
  readonly open?: { readonly at: number; readonly reach: number; readonly perRune: number; readonly half: number; /** half an Earth line's width at one rune, u */ readonly line: number };
  /** Stepping away gives the seat's pools back full, in a campaign area too. */
  readonly refill?: boolean;
}

/** A spot to stand, and the seat whose wizard it is beside. */
export type Post = [x: number, y: number, seat?: number];
/** A spot to wait at, the share of its own pace it goes there at, and which way it looks once there (turns), if it is in no hurry and turns round before it goes. */
export type Rest = [x: number, y: number, pace?: number, face?: number];

/** A mode's say in what enemies do (enemies.ts); each is asked first, and undefined leaves it to the core. */
export interface EnemyRules {
  /** Enemy i holds a spot instead of fighting, battering what's there (the battery's lanes). */
  holdAt?(w: World, i: number): [number, number] | undefined;
  /** Which way enemy i faces while it holds its spot (turns; default 0.25, south: the wall). The dev stage aims a puppet's swing with it. */
  holdFace?(w: World, i: number): number | undefined;
  /** Enemy i walks to a spot and stands there, doing nothing (the yard's sparring soldiers, waiting their turn). */
  restAt?(w: World, i: number): Rest | undefined;
  /** Where ally i stands while no enemy is in its sight (a guard's post); undefined: it stands where it is. A third number is the seat it is by, and then it walks round what is in the way (nav.ts). */
  allyPost?(w: World, i: number): Post | undefined;
  /** May ally i go for enemy t (a guard keeps near its post)? Without the hook, for any in its sight. */
  allyMinds?(w: World, i: number, t: number): boolean;
  /** Who enemy i goes for, before the nearest wizard or ally (-1: nobody in particular). */
  target?(w: World, i: number): number;
  /** Does enemy i, of another team than enemy t, go for it as for a wizard? */
  feuds?(w: World, i: number, t: number): boolean;
  /** What enemy src loosed has hurt enemy t of another team. */
  strayed?(w: World, src: number, t: number): void;
  /** Does the flame in slot k of w.blazes draw lured enemy i (a torchbearer)? Without the hook, any does. */
  draws?(w: World, i: number, k: number): boolean;
  /** How far along the ring round its flame lured enemy i runs on from where it is (turns, either way), instead of standing there; 0 or no hook: it stands. */
  circles?(w: World, i: number): number;
  /** Where an archer stands against target t. */
  standoff?(w: World, i: number, t: number): [number, number] | undefined;
  /** The spot enemy i keeps to in a fight, whatever it casts and whoever comes: it goes back there when it has been moved. */
  staysAt?(w: World, i: number): [number, number] | undefined;
  /** Enemy i, no shaman, casts the element it was given by these numbers (casters.ts). */
  casts?(w: World, i: number): OwnCasts | undefined;
  /** Horn blower i has been heard: one of `arch` comes in at (x, y), and its slot, or -1. Without the hook, spawnEnemy. */
  fetch?(w: World, i: number, arch: number, x: number, y: number): number;
  /** How near an archer comes before it shoots. */
  shotRange?(w: World, i: number): number | undefined;
}

export interface Mode {
  /** Offline Flame sword playtest (?sword=1). */
  readonly swordTrial?: boolean;
  readonly id: ModeId;
  /** A wizard can possess fixtures here (possess.ts). */
  readonly possession?: Possession;
  /**
   * A weapon blow by body src reaches body t. 'skip': it did no harm, nothing lands. 'took': nothing lands either, but the blow did
   * what it was for (straw felled, the brass cracked) and the mode shows it. 'nudge': no damage, a small push. Undefined: the blow lands as usual.
   */
  struck?(w: World, src: number, t: number, o: Blow): 'skip' | 'took' | 'nudge' | undefined;
  /** Water, Cold or Fire (EL) has gone over the ground in a spray, a ring or a burst, wherever `reaches` says. */
  swept?(w: World, el: number, reaches: (x: number, y: number) => boolean): void;
  /** u past its reach that a blow still meets body t (the drum's straw). */
  slack?(w: World, t: number, o: Blow): number;
  /** Does something body t holds up stop what reaches it going (dirX, dirY)? */
  blocks?(w: World, t: number, dirX: number, dirY: number): boolean;
  /** Nothing takes body i's last health: it stays at 1 instead of dying (the infirmary's patients). */
  spares?(w: World, i: number): boolean;
  /** Nobody walking into body i moves it, though blows do (a patient sitting on the ground). */
  planted?(w: World, i: number): boolean;
  /** Does body i never hold a wizard up? One who walks into it shoves it aside, and passes through it where it can't move. */
  givesWay?(w: World, i: number): boolean;
  /** Does body i run past everybody, bumping into nobody? Blows still find it. */
  passes?(w: World, i: number): boolean;
  /** Does body i stand up on something solid, whose edges don't push it off? */
  overWalls?(w: World, i: number): boolean;
  /** Does the lingering zone in slot z reach body i past its own circle (a healing spring in a tent whose beds are joined)? */
  zoneReaches?(w: World, z: number, i: number): boolean;
  /** Enemies find their way over the whole room, not just the window round each wizard (config NAV): they come from its edges. */
  readonly navRoom?: boolean;
  /** Under a roof: the place's walls and shut doors stop all magic, a blink too (indoors.ts). */
  readonly indoors?: boolean | ((w: World) => boolean);
  /** The mode's rules for enemies. */
  readonly enemies?: EnemyRules;
  /** What a fight about the ox tells him (ox.ts). */
  readonly ox?: OxRules;
  /** Where the fight for the yoke is (furrow-yard.ts). */
  readonly yokeAt?: (w: World) => YokeSite;
  /** May a boar's thorns come up between these two points? Undefined: wherever they can grow (boars.ts). */
  readonly thornsMay?: (w: World, x1: number, y1: number, x2: number, y2: number) => boolean;
  /** Enemies here run after whoever gets away, cut them off and stand their ground (hunt.ts). */
  readonly hunts?: boolean;
  /** Its shades go as smoke, and followers and tall ones come with them (shades.ts). */
  readonly shades?: boolean;
  /** Is this spot in a light that no shade can be smoke in? */
  lamplit?(w: World, x: number, y: number): boolean;
  /** Is body i, a shade, one who stays out of the light and is never smoke (trip.ts)? */
  staysOut?(w: World, i: number): boolean;
  /** Does body i stand on something that floats, so that the water is nothing to it? */
  aboard?(w: World, i: number): boolean;
  /** Its low water can be walked into and frozen over (wade.ts). */
  readonly wades?: boolean;
  /** Does a rock break the ice on this cell of its water? (By itself only Fire opens ice.) */
  brittle?(w: World, cell: number): boolean;
  /** A campaign area: its world has a party (world.ts Party), carried in from the last area and out to the next. */
  readonly campaign?: boolean;
  /**
   * Spell shaping is unlocked here: a plain blade (Sigil alone, conjured) makes your harm spare allies and your heals spare enemies.
   * Locked by default; the practice rooms and Survive offer it, and a campaign grants it later. why: code/2026-12-21-spell-pass-d
   */
  readonly shaping?: boolean;
  /** Makes the mode's state pools on a new world, before any seat joins (a joining seat reads runeMax). */
  state?(w: World, opts: WorldOpts): void;
  /** Lays the room out once the seats are in: the encounter's first phase, dummies, fixtures. */
  setup(w: World, opts: WorldOpts): void;
  /** What the party has with it, put on a world whose wizards all stand there: the last thing done to a new one. */
  bring?(w: World, party: PartyState): void;
  /** First in a step, before the seats act: the mode's own buttons. */
  press?(w: World, inputs: readonly PlayerInput[]): void;
  /** The encounter: after the seats, before nav and the enemies. */
  director(w: World): void;
  /** Last in a step, so it sees every event of the tick. */
  late?(w: World): void;
  /** Nothing hurts, moves or seizes wizard i now (the battery's crystal bursting, till everyone has landed). */
  unhurt?(w: World, i: number): boolean;
  /** The share of a spell or blow by body `src` that body i takes (King Sverre behind his doors, by where the caster stands; Vidar, by what is in it: `els` at `at`, `scale`). Default: all of it. */
  share?(w: World, i: number, src: number, els?: Uint8Array, at?: number, scale?: number, spell?: boolean): number;
  /** Wizard i can't stay down here even while an encounter runs, and gets straight back up (the yard, in the one world; the battery between its fight and the glass coming back). */
  sheltered?(w: World, i: number): boolean;
  /** Seat i's most runes of element id (never Ice, which has no pool). Default: the config's. */
  runeMax?(w: World, i: number, id: number): number;
  /** The share of seat i's own health that something of the mode adds to it (a camp's meal), shown as a Life ward's is. */
  extraLife?(w: World, i: number): number;
  /** Runes of element id that seat i has been given beyond their own: on top of everything, with no most. */
  runeGift?(w: World, i: number, id: number): number;
  /** What reaches seat i's wizard of their player's input: a mode that has them at something else keeps it. After `press`. */
  hands?(w: World, i: number, inp: PlayerInput): PlayerInput;
  /** Seat i's regen R in runes per second, or undefined for the config's. */
  regen?(w: World, i: number): number | undefined;
  /** Runes a second that the place itself adds to seat i's element id while that pool isn't full, on top of its share of R. */
  feeds?(w: World, i: number, id: number): number;
  /** Body i can't be frozen solid now. */
  noFreeze?(w: World, i: number): boolean;
  /** A wizard's hp as it joins, or undefined for the config's (a campaign area's are hardier: CAMPAIGN.hardy). */
  wizardHp?(w: World, i: number): number | undefined;
  /** Where this room's bay is, for a mode with ice (ice.ts). Undefined: the grey room's. */
  iceSite?(def: RoomDef): IceSite;
  /** The mode's own state pools, appended to buffers() in this order. */
  pools?(w: World): readonly object[];
  /** What of the mode's own a save keeps, in the order it is put back (deeds.ts). */
  deeds?(w: World): readonly Deeds[];
  /** A body slot was (re)used: clear the mode's per-body columns. */
  onSpawn?(w: World, i: number): void;
  /** Where the party is leaving for now (a gate walked into), or undefined. The client switches to it. */
  leaveTo?(w: World): Leave | undefined;
  /** Where a chapter can be started from, in order (the first is its beginning). */
  readonly checkpoints?: readonly Checkpoint[];
  /** The last checkpoint this world has passed (what a save records), or undefined for none. */
  reached?(w: World): string | undefined;
}
