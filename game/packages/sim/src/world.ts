/**
 * World state. Everything that affects gameplay lives here, in fixed-capacity typed arrays
 * (struct of arrays), so snapshot / restore is a few buffer copies and the state hash is one
 * pass over the bytes. No objects, Maps or closures hold gameplay state.
 *
 * Entities are slots in a pool: `alive[i]` (or `kind[i]`) marks a used slot, and iteration
 * always runs in slot order, so every peer visits entities in the same order.
 */
import type { Tally } from './tally';
import { ARCH, ARCHETYPES } from './archetypes';
import { PATIENTS } from './patients-roster';
import { ARENA, ARMS, BODY, CASTING, CELL, FRONT, NAV, PERKS, RUNES, T } from './config';
import { EL, KEYED_EL, N_EL, elementName, slotHolds } from './elements';
import { itemRegen, itemRunes, oiled } from './worn';
import { createRng, type RngState } from './rng';
import { type Pt, type RoomDef, type Seg } from './room';
import { terrainOf, type Terrain } from './terrain';
import { EAGER_DEFS, ROOM_META } from './rooms.gen';
import type { Challenge } from './challenges';
import type { Mode, WorldOpts } from './mode';
import { tiredRegen } from './tired';
import { liveCells, type LiveCells } from './surf-state';
import { newDirector, type Director } from './director';
import { newBlazes, type Blazes } from './blazes';
import { newLights, type Lights } from './lights';
import type { Carry } from './carry';
import type { LongFurrow } from './furrow-land';
import type { Doors } from './doors';
import type { Yoke } from './furrow-yard';
import type { Oath } from './oath-king';
import type { Bell } from './bell';
import type { Ox } from './ox';
import type { Stag } from './stag';
import type { Lake } from './lake';
import type { Landlord } from './landlord';
import type { Klass } from './class';
import type { Sledge } from './sledge';
import type { Sun } from './sun';
import type { Buckets } from './buckets';
import type { Carter } from './carter-state';
import { withCarter } from './carter-road';
import { withHunter } from './hunter-tree';
import { withEchoes } from './night-road';
import { withOpenGround } from './open-ground';
import type { RoadDeer } from './road-deer';
import type { Watch } from './watch-fires';
import type { Gang } from './gang';
import type { Hurls } from './hurl';
import type { Post } from './post';
import type { Straw } from './straw';
import type { Mine } from './mine';
import type { Piece } from './set-piece';
import type { Trades } from './trades';
import type { Shades } from './shades';
import type { Gear } from './gear';
import type { Twist } from './twists';
import { RIVAL, type Rivals } from './rival-tiers';
import type { Wolves } from './wolves';

export const SIM_HZ = 60;
export const DT = 1 / SIM_HZ;

export const MAX_SEATS = 4;
/** The most Bindings a seat can have (the array size; the count is bindMax). */
export const MAX_BIND = 8;
export const MAX_BODIES = 96;
/** How many sweeping blows (slams, charges) a body remembers having been hit by. */
export const SLAMS = 8;
export const MAX_MISSILES = 256;
export const MAX_ZONES = 64;
export const MAX_WALLS = 160; // the walls players cast: four at structures.wallsPerOwner (40) each. A room's terrain isn't here (world.terrain).
export const MAX_WAVES = 8;
export const MAX_DEVICES = 48;
export const QUEUE_MAX = 5;

export { ARENA };

/**
 * A world's play area: its size in world units (centred on the origin) and its surface / nav grid
 * in CELL-sized cells. Fixed by the room when the world is made, so it is not state: two worlds of
 * the same room always share it, and the grids' arrays (which are state) are sized from it.
 *
 * Rooms come from the LDtk maps in game/content/maps, compiled into rooms.gen.ts (plain data; see
 * room.ts). A level added there is a room here.
 */
export interface Dims { readonly w: number; readonly h: number; readonly gw: number; readonly gh: number }
const dimsOf = (w: number, h: number): Dims => ({ w, h, gw: Math.round(w / CELL), gh: Math.round(h / CELL) });
export type Room = keyof typeof ROOM_META;
const ROOM_IDS = Object.keys(ROOM_META).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)) as Room[];
const loaded: Partial<Record<Room, RoomDef>> = { ...EAGER_DEFS };
/**
 * Every room's layout, by id. A room's layout is its own module (rooms/<id>.gen.ts, 3 MB for the opening), so only
 * the Sanctum and Survive are here at load: reading any other room before `await loadRoom(id)` (rooms/load.ts) throws.
 * What needs no layout, a room's size and hash, is in ROOM_DIMS and ROOM_HASH from the start.
 */
export const ROOMS: Readonly<Record<Room, RoomDef>> = Object.defineProperties({}, Object.fromEntries(ROOM_IDS.map((id) => [id, {
  enumerable: true,
  get: (): RoomDef => { const def = loaded[id]; if (!def) throw new Error(`room "${id}" isn't loaded: await loadRoom('${id}') before making a world in it`); return def; },
}]))) as Record<Room, RoomDef>;
/** Puts a fetched layout in ROOMS (rooms/load.ts's loadRoom; nothing else calls it). */
export const registerRoom = (id: Room, from: RoomDef): RoomDef => {
  const def = loaded[id] ?? (id === 'challenge' ? withOpenGround(from) : withHunter(withEchoes(withCarter(from))));
  // (a dealt land isn't one of the build's rooms: it is known from here on. why: code/2026-12-26-lands-dealt-at-publish)
  if (!(id in ROOM_DIMS)) { (ROOM_DIMS as Record<string, Dims>)[id] = dimsOf(def.w, def.h); Object.defineProperty(ROOMS, id, { enumerable: false, get: () => def }); }
  return (loaded[id] ??= def);
};
/** True once `id`'s layout is here (createWorld and ROOMS[id] need it). */
export const roomLoaded = (id: Room): boolean => loaded[id] !== undefined;
/** Each room's hash (room.ts roomHash): what peers compare before a match. Computed by content:build; a test checks it. */
export const ROOM_HASH: Readonly<Record<Room, number>> = Object.fromEntries(ROOM_IDS.map((id) => [id, ROOM_META[id].hash])) as Record<Room, number>;
/** One hash for every room (FNV-1a over the rooms' hashes, by id): the lobby compares it. */
export const CONTENT_HASH: number = ROOM_IDS.reduce((h, id) => Math.imul(h ^ ROOM_HASH[id], 0x01000193), 0x811c9dc5) >>> 0;
/**
 * Survive's arena: over four times the Sanctum's floor, too big to fit on screen at any scale the
 * camera picks for a 1280 x 800 window or larger (at 2x such a window shows 40 x 31 u of play area;
 * the camera follows).
 */
export const SURVIVE_ARENA = { w: ROOM_META.survive.w, h: ROOM_META.survive.h } as const;
export const ROOM_DIMS: Readonly<Record<Room, Dims>> = Object.fromEntries(ROOM_IDS.map((id) => [id, dimsOf(ROOM_META[id].w, ROOM_META[id].h)])) as Record<Room, Dims>;
/**
 * A room's nav window in cells (config NAV): its width and height (at most the room's grid, at least 16 u a side) and
 * the step its corner snaps to (at most a quarter of a side, so the wizard stays well inside).
 */
export const navWindow = (d: Dims): [number, number, number] => {
  const ww = Math.min(d.gw, Math.max(32, Math.round(NAV.windowW / CELL))), wh = Math.min(d.gh, Math.max(32, Math.round(NAV.windowH / CELL)));
  return [ww, wh, Math.max(1, Math.min(Math.round(NAV.windowSnap / CELL), ww >> 2, wh >> 2))];
};

/** What a body is. An ally fights on the wizards' side (TEAM.players) with an enemy's archetype and AI (enemies.ts). */
export const KIND = { none: 0, wizard: 1, dummy: 2, enemy: 3, ally: 4 } as const;
/** `robbers` are enemies too, but of no goblin's: what either looses hurts the other. `strays`: enemies who are nobody's friends (lessons.ts). */
export const TEAM = { players: 1, enemies: 2, robbers: 3, strays: 4 } as const;

/** Wizards, dummies, enemies and allies: everything that can be hit. Seats 0-3 own bodies 0-3. */
export interface Bodies {
  kind: Uint8Array;
  team: Uint8Array;
  x: Float64Array; y: Float64Array;
  vx: Float64Array; vy: Float64Array;
  /** Knockback velocity, decays on its own. */
  kx: Float64Array; ky: Float64Array;
  r: Float64Array;
  hp: Float64Array; maxHp: Float64Array;
  /** Facing in turns. */
  face: Float64Array;
  // Statuses, in ticks left (chill is how full the frost pool is, 0..1; burnPool is the damage still to burn, burnRate what it spends a tick).
  burnPool: Float64Array; burnRate: Float64Array;
  /** 1 while the burn is only a scald (steam's): no flames, and Water doesn't put it out. */
  scald: Uint8Array;
  wet: Int32Array; burn: Int32Array; frozen: Int32Array; stun: Int32Array; down: Int32Array;
  /** A heal's lent resistance (guards.ts bless): r per resistance column (5 a body), and ticks left. */
  bless: Float64Array; blessT: Int32Array;
  chill: Float64Array;
  /** How soaked a wet body is, 0..1 (hit.ts addSoak). Wet's synergies scale with it; it counts only while wet > 0. */
  soak: Float64Array;
  /** s of ice still in its bones: grows while frozen, wears off after, and makes the next freeze shorter (STATUS.freezeTires). */
  iced: Float64Array;
  /** Tick of the last hit taken (dummies reset after a quiet spell). */
  lastHit: Int32Array;
  // ---- enemies ----
  /** ARCH id (archetypes.ts). */
  arch: Uint8Array;
  /** AI state (AI), ticks in it, the body it is after, and where its attack is locked. */
  ai: Uint8Array; aiT: Int32Array; target: Int16Array; lockX: Float64Array; lockY: Float64Array;
  /** Who an enemy last saw and where (veil.ts): steam hides a target, and it goes where it last saw them. seenT -1: nobody. */
  seenT: Int16Array; seenX: Float64Array; seenY: Float64Array;
  /** Grabber: who it holds, and its hp when it grabbed (enough damage breaks the hold); a horn blower's as he raised the horn. Whoever carries a guard: the damage it has stopped (jobs.ts wearGuard). Victims: who holds them. */
  holding: Int16Array; grabHp: Float64Array; heldBy: Int16Array;
  /** Brute: where its slam's shockwave starts (its fists). Horn blower, beekeeper: how often he has been heard (slamX). Bolt carrier: how far his bow is turned off the barrow, turns (slamX), and which way he heaves that round, -1, 0 or 1 (slamY). Bees: the tick they were let out and the hive (jobs.ts hiveOf). Victims: whose shockwaves and charges hit them last, and the tick each began (once each: swept). A boar's own first place: itself, and the tick it crashed. */
  slamX: Float64Array; slamY: Float64Array; slamBy: Int16Array; slamAt: Int32Array;
  /** Wave scaling. */
  dmgMult: Float64Array; speedMult: Float64Array;
  /** A wizard who went down in a wave: out until the wave ends. */
  downed: Uint8Array;
  /** Who set this body burning (-1: the world), so burn damage is credited. */
  burnSrc: Int16Array;
  /** The last damaging hit: its element (the form of the payload) and direction. Death effects read these. */
  lastEl: Uint8Array; lastDX: Float64Array; lastDY: Float64Array;
  /** The last damaging hit's mix: 1 scald (steam), 2 freeze, 0 none. */
  lastMix: Uint8Array;
  /** The director's group this body belongs to (director.ts; -1: none). */
  grp: Int8Array;
  /** How the last damaging hit was delivered (HIT_KIND in hit.ts): a boulder and an earthquake kill differently. */
  lastKind: Uint8Array;
  /** Pinned (the spear's javelin): ticks left it can't walk. It can still act. */
  root: Int32Array;
}

export const AI = { approach: 0, windup: 1, cooldown: 2, dash: 3, grab: 4 } as const;
/** Statuses at death, as bits. */
export const STATUS_BIT = { frozen: 1, wet: 2, burning: 4, stunned: 8, chilled: 16 } as const;

/** seats.blowK of a timed Sweep: one that has met nobody yet, and one that has. */
export const BLOW_SWEEP = 3, BLOW_SWEPT = 4;
export const PHASE = { idle: 0, windup: 1, charge: 2, channel: 3, recover: 4 } as const;
export const CAST_ID = { force: 1, area: 2, place: 3, self: 4, conjure: 5 } as const;

/** Per player: runes, queue and the cast state machine. */
export interface Seats {
  active: Uint8Array;
  /** Rune pools: MAX_SEATS x 9 (floats; whole runes are what you can queue). */
  runes: Float64Array;
  /** Runes reserved by the queue: paid on cast, refunded on clear or cancel. */
  queue: Uint8Array; queueLen: Uint8Array;
  prevButtons: Uint16Array;
  /** Last aim point, relative to the body. */
  aimX: Float64Array; aimY: Float64Array;
  phase: Uint8Array; timer: Int32Array;
  /** The spell being cast: its cast id and queue, copied when the cast starts. */
  castId: Uint8Array; castQueue: Uint8Array; castLen: Uint8Array;
  /** Area button: ticks held, and where the press started (world). */
  areaHeld: Int32Array; holdX: Float64Array; holdY: Float64Array; dragged: Uint8Array;
  /** The Weapon button went down with runes queued: the burst goes off when it's released (held, the view previews it). */
  weaponArm: Uint8Array;
  /** Channel ticks so far (natural duration, then upkeep); charge ticks for Earth Force. */
  chanTicks: Int32Array; chanTimer: Int32Array;
  /** Where the beam (or spray tip) reached this tick, for the view. */
  chanEndX: Float64Array; chanEndY: Float64Array;
  /** Ticks the Arcane burst or nova has been charged (the Weapon button held with it queued); 0 when not charging. */
  chargeT: Int32Array;
  /** How full the cast now in flight was charged when released, 0..1 (the view reads it for the release), and the ticks the buffered cast was charged. */
  castCharge: Float64Array; bufCharge: Float64Array;
  /** A cast pressed while busy, waiting to start (CAST_ID), and ticks it keeps waiting; 0 while a held Force waits for runes. */
  bufCast: Uint8Array; bufTicks: Int32Array;
  /** Where the waiting cast (`bufAim`) and the one winding up (`castAim`) were aimed when their button was let go: AIM_AT numbers a seat, the way from you, the spot, then whom a Self cast is for (-1: nobody else). cast.ts lockAim */
  bufAim: Float64Array; castAim: Float64Array;
  /** The waiting press was a weapon gesture (no runes queued when pressed): it stays one even if runes are queued after. */
  bufHand: Uint8Array;
  /** A weapon blow's recovery: once this few ticks are left, a spell or a Retreat may cut it short (0: it can't). */
  cancelAt: Int32Array;
  // ---- Shield and Sigil on yourself ----
  /** Wards, WARD_SLOTS a seat (wards.ts has the order): WARD kind, what it resists (9 counts each), how much it can still absorb. */
  ward: Uint8Array; wardEls: Uint8Array; wardHp: Float64Array;
  /** The bodies of the allied fighters who wear wards or buffs, by place (ALLY_WEARERS; -1: free). Their part of the ward, aura and lifeHp arrays comes after the seats'. */
  wearer: Int16Array;
  /** Stone armour's HP when cast: STRUCT.slabs slabs of a third of it each. */
  wardMax: Float64Array;
  /** Who keeps that ward up (it drains their Concentration; a ward cast on an ally is still yours), -1 nobody. */
  wardBy: Int16Array;
  /** The health Life runes in your wards add, already counted in the body's maxHp (walls.ts settleWardLife). */
  lifeHp: Float64Array;
  /** Sigil auras and Hastes, AURA_SLOTS a seat (auras.ts has the order): what each carries (9 counts) and ticks left. */
  auraEls: Uint8Array; aura: Int32Array;
  /** The seat whose Binding holds that aura: its caster's; -1 for the wearer's own. */
  auraBy: Int16Array;
  /** 1 on a plain blade conjured with spell shaping unlocked (shapes): your harm spares allies and your heals spare enemies. */
  wand: Uint8Array;
  /** A conjured weapon: its leading element (0 none), payload (9 per seat) and swings left. */
  weapon: Uint8Array; weaponEls: Uint8Array; weaponUses: Int32Array;
  /** Rune motes circling you. */
  motes: Uint8Array;
  /** The tick (+1; 0 none) of your last Sigil press with no free Binding, whether it failed or queued: a second within RHYTHM.dryTap is a dry double-tap. */
  drySigil: Int32Array;
  /** Concentration now (the max is concMax; structures.ts and hit.ts drain it, cast.ts regains it). */
  conc: Float64Array;
  /** Bindings cooling down: ticks left per slot (MAX_BIND per seat; 0 = none), and how many things the seat held last tick (structures.ts tickBindings). */
  /** The tide stone (tide.ts): 1 turned on, and the ticks until it turns. */
  tide: Uint8Array; tideT: Int32Array;
  bindCool: Int32Array; bindHeld: Uint8Array;
  /** Disruption landed on a wielder not yet taken as a weapon use (held.ts disruptSeat): beams land a little a tick. */
  useDebt: Float64Array;
  /** Ghost runes: per queue slot, what it still owes (bit 1 its element, or Ice's Water; bit 2 Ice's Cold). cast.ts. */
  owe: Uint8Array;
  /** The tick (+1; 0 never) the seat's wizard and an enemy last hit each other (fighting.ts). */
  fought: Int32Array;
  /** The tick from which the seat can Blink again after one that hit enemies as it landed (CASTING.blinkLock). */
  noBlink: Int32Array;
  /** A conjured shield: GUARD kind, what it can still take, and ticks the Weapon button has been held (0 = not blocking). */
  guard: Uint8Array; guardHp: Float64Array; guardT: Int32Array; guardCharge: Float64Array;
  /** Ticks RMB has been held for a Strike or Heavy with no runes queued (0: not held). */
  handT: Int32Array;
  /** A timed blow on its way to contact (ARMS.strikeStartup): ticks until it lands (0: none), which (1 Strike, 2 Heavy, BLOW_SWEEP, BLOW_SWEPT), and the Heavy's charge. */
  blowT: Int32Array; blowK: Uint8Array; blowQ: Float64Array;
  /** The tick after the seat's last bow shot (0: none): the bow stays drawn ARMS.bowLinger after it (hands.ts bowDrawn). */
  bowShot: Int32Array;
  /** A guard's elements other than Shield and Sigil (9 per seat): the lead picks the guard, the others mix in (guards.ts). */
  guardEls: Uint8Array;
  /** Ticks left of the fixed recovery after a Retreat (no Retreat or Defend), and of the Prism's Phase (through bodies). */
  guardCd: Int32Array; retreatT: Int32Array;
  /** Ticks left of the spear's impaling dash (you pass through bodies). */
  dashT: Int32Array;
  /** The guardless hop (hands.ts): ticks it still ignores walking, and ticks until a hop protects again (hopSafe). */
  hopT: Int32Array; hopCd: Int32Array;
  /** The casts this wizard has used, as used.ts's USED bits. */
  used: Uint8Array;
  /** The Healing link: the ally it holds (-1 none) and ticks it has held (it costs a use a second). */
  linkTo: Int16Array; linkT: Int32Array;
  /** Ticks a held weapon Special has channelled (the wand's Siphon, the hands' Mend); 0 when not. */
  specT: Int32Array;
  /** When the wand or conjured weapon was made (for recalling the oldest). */
  wandBorn: Int32Array;
}

/**
 * Conjured guards, one per lead element (Shield + it), and Shield alone = the Mirror buckler
 * (docs/explorations/2026-11-05-guards.md). `buckler` is the Mirror's old name.
 */
export const GUARD = { none: 0, bulwark: 1, mirror: 2, buckler: 2, ember: 3, rime: 4, spark: 5, tide: 6, prism: 7, leaf: 8, spike: 9 } as const;
/** Guard id -> its name in ARMS.hp (and the view). */
export const GUARD_NAME: readonly string[] = ['none', 'bulwark', 'mirror', 'ember', 'rime', 'spark', 'tide', 'prism', 'leaf', 'spike'];

export const WARD = { none: 0, ward: 1, stone: 2 } as const;
/** Wards a wizard can wear: a glass one and stone armour from each caster. */
export const WARD_SLOTS = 2 * MAX_SEATS;
/** Auras a wizard can wear at once: one for every Binding there can be (auras.ts). */
export const AURA_SLOTS = MAX_SEATS * MAX_BIND;
/** Allied fighters who can wear wards and buffs at once, each in a place of its own after the seats' (Seats.wearer). why: code/2026-12-29-allies-wear-wards-in-places */
export const ALLY_WEARERS = 7;
/** Everybody who can wear a ward or a buff at once: the seats, then the allied fighters' places. */
export const WEARERS = MAX_SEATS + ALLY_WEARERS;

/** What a missile is: `rock` is Earth's (charged), `healStone` bursts where it lands, `arrow` is an archer's, whoever a Mirror makes its owner; `pot` bursts where it lands (tx, ty) and `great` is the great crossbow's (jobs.ts). */
export const MISSILE = { bolt: 0, rock: 1, shard: 2, healStone: 3, arrow: 4, pot: 5, great: 6, ham: 7, shot: 8 } as const;

export interface Missiles {
  alive: Uint8Array;
  x: Float64Array; y: Float64Array; vx: Float64Array; vy: Float64Array;
  life: Int32Array;
  owner: Int16Array;
  /** Element counts, 9 per missile. */
  els: Uint8Array;
  scale: Float64Array;
  r: Float64Array;
  /** MISSILE: what flies. */
  type: Uint8Array;
  pierce: Uint8Array;
  look: Uint8Array;
  /** Last body hit, so a piercing rock hits each body once. */
  lastHit: Int16Array;
  /** Payload flags (PF) and shape modifier (MOD_ID). */
  flags: Uint16Array; mod: Uint8Array;
  /** Ticks before it leaves (a staggered volley): till then it waits at its caster's staff, harmless and unseen. */
  wait: Uint8Array;
  /**
   * An arcing shard (PF.arc, the Shard stream's arc): the cursor when it left (tx, ty); the radius it turns on, u (arcR);
   * and the straight float still to go before it turns (arcL, u), or -1 once it faces the cursor and races.
   */
  tx: Float64Array; ty: Float64Array; arcR: Float64Array; arcL: Float64Array;
}

/** Things that sit in the world for a while: delayed blasts, geysers, healing springs, steam clouds, rain. */
export interface Zones {
  type: Uint8Array; // ZONE
  x: Float64Array; y: Float64Array; r: Float64Array;
  life: Int32Array; timer: Int32Array;
  owner: Int16Array;
  els: Uint8Array;
  scale: Float64Array;
  flags: Uint16Array; mod: Uint8Array; look: Uint8Array;
}
/** Payload flags. `arm`: a conjured weapon's payload, whose damage grows by ARMS.deepRune and wideShare; `spell`: a spell's, or what one made (Payload.spell); `charged`: a fully charged rock, which splashes; `shot`: an enemy's arrow or bolt (Payload.shot). */
export const PF = { heal: 1, scald: 2, freeze: 4, arm: 8, pin: 16, coated: 32, arc: 64, land: 128, spell: 256, charged: 512, shot: 1024 } as const;
export const MOD_ID = { none: 0, push: 1, shatter: 2, chain: 3, burst: 4 } as const;
export const ZONE = { none: 0, blast: 1, geyser: 2, spring: 3, steam: 4, spark: 5, rain: 6, frost: 7, caltrops: 8, hail: 9 } as const;

/** The floor: one byte of surface per cell, plus ticks left. `floe` and `hole` are the bay's alone (ice.ts): your own ice on open water, and open water in a frozen bay. */
export const SURF = { none: 0, water: 1, ice: 2, fire: 3, floe: 4, hole: 5 } as const;
export interface Surfaces {
  kind: Uint8Array;
  life: Int32Array;
  /** A fire floor's heat: the Fire runes in what lit it (its touch and its burn while you stand in it scale by it). On wadable water's ice: how thick it was laid, 16 for one rune's. 0 elsewhere. */
  heat: Uint8Array;
  /** How far a river has worn its ice (rafts.ts); empty where no water is waded. */
  wear: Uint16Array;
}

/** River ice adrift (rafts.ts): each piece's middle, pace, turn (in turns, and how fast), its breadth when new (u from the middle, and to its farthest corner), ticks gone and ticks it lasts (0: none here), and its corners. */
export interface Rafts { x: Float64Array; y: Float64Array; vx: Float64Array; vy: Float64Array; a: Float64Array; spin: Float64Array; size: Float64Array; reach: Float64Array; t: Int32Array; lasts: Int32Array; n: Uint8Array; hull: Int8Array }

/** What happened this tick, for the view (VFX, sound). Not state: cleared every step. */
/**
 * What an event means, apart from how it looks: the view, the sound and the modes read this, never `text`, which is a
 * label for the screen and can be reworded freely. Most events need none (their kind says it all).
 */
export const EV = {
  none: 0,
  /** A body died (fizzle); a wizard went down (fizzle). */
  death: 1, downed: 2,
  /** Banners (who -1): a wave starts, is cleared, everyone fell (waves outside Survive), a Survive run ends or starts again. */
  waveStart: 3, waveClear: 4, wiped: 5, runOver: 6, newRun: 7,
  /** A Sigil device, ward or weapon was let go (burst). */
  dismiss: 8,
  /** A downed wizard is rallied (burst, src = the rallier), or the rally is broken (fizzle). */
  rally: 9, rallyBroken: 10,
  /** A soaking enemy is doused (hit); a guard parries (hit); a grabber takes someone (hit); a blow or status is blocked (fizzle). */
  doused: 11, parry: 12, grabbed: 13, blocked: 14,
  /** A turret's orbital strike (zap). */
  orbital: 15,
  /** The battery: the well runs dry (burst, who -1), a defence gutters out (burst), the crystal's Fire sets out for every wizard (burst, who -1). */
  wellDry: 16, gutter: 17, infuse: 18,
  /** A note (kind 'note', never drawn): an enemy's slam finished (amount 1: it hit someone). */
  slamDone: 20,
  /** A note for the view: wall `who` (a slot) took `amount` damage at (x, y), on the segment; `src` is 0 (nothing is turned back). */
  wallHit: 21,
  /**
   * A wall gone (burst at its middle): `wallBreak` when its hp ran out or its force field gave way, `wallExpired` when a
   * rock or ice wall's life ran out (it crumbled or melted away).
   */
  wallBreak: 22, wallExpired: 23,
  /** A charged rock wall bursts with what it stored (burst at its middle, amount the burst's radius), and a coated field's coat runs out (burst at its middle). */
  chargeBurst: 24, coatSpent: 25,
  /** A note for the view: seat `who` has a Binding back from its cooldown, at (x, y). */
  bindingBack: 26,
  /**
   * A note for the view: a dispel landed on seat `who`, cast by `src` from (x2, y2). `amount`: DISPELLED (they held
   * nothing, it stripped some of what they held, it broke their ward); `el`: the element leading what they held.
   */
  dispel: 27,
  /** A puddle boils into a steam cloud (burst, amount the cloud's radius): the water that went is a disc of radius `r2` round (x2, y2). */
  boil: 28,
  /** A note for the view: seat `who`'s charge is full, at (x, y); `el` its element, `amount` its runes for one thrown from the hand (the Rock, the heal-stone), 0 for a nova or burst. */
  chargeFull: 29,
  /**
   * Notes from the practice drum (drum.ts): a blow rang off the brass, a Heavy cracked it (amount: cracks so far), it
   * burst, an arm folded (who: the arm), a straw goblin was knocked down, it broke loose, it stopped.
   */
  drumRing: 30, drumCrack: 31, drumBurst: 32, drumFold: 33, strawDown: 34, drumLoose: 35, drumStop: 36,
  /** A straw goblin flew off the drum as it broke loose. */
  drumFling: 37,
  /** A note from the sergeant's lesson (bout.ts): a blow glanced off her (who: the seat). */
  boutRing: 38,
  /** Notes from the teaching court (teaching.ts): a lantern lit (who: the seat, -1 the first graduate's), the bench failing, and its burst. */
  benchChime: 39, benchDie: 40, benchBurst: 41,
  /** Notes as the battery's glass comes back: a pane has risen at (x, y), and it has reached its last pylon (battery-glass.ts). */
  glassPane: 43, glassEnd: 44,
  /** A note as the academy's horn sounds, amount blasts (talk.ts). */
  horn: 45,
  /** A note as Fire touches the battery's dead crystal (battery-waves.ts). */
  wellLit: 46,
  /** A note for the view: a blow by `src` met body `who` and did it no harm (it rang off, or only nudged them). */
  knock: 47,
  /** What a hit on somebody opened cost whoever opened them (hit, on the opener): nothing struck them (auras.ts openPrice). */
  openPrice: 48,
  /** Notes from a portal (enemy-magic.ts; who: the rift, amount: half its width): hauled open, shut by Arcane; and a goblin through it (who: the body). */
  riftOpen: 49, riftShut: 50, riftOut: 51,
  /** A Water spray put out burning floor there (note, who = the sprayer). */
  quench: 52,
  /** Notes from a goblin caster (casters.ts; who: the body, look: his element): he begins a spell at (x2, y2), out in `amount` s; and Arcane has undone him, goblins within `amount` u with him. */
  castBegins: 53, castUndone: 54,
  /** Notes from the court's wide portal (court-fight.ts; who: the rift): Arcane snapped it on two fists; and the brute tears it open. */
  riftCaught: 55, riftTorn: 56,
  /** A note as the hands on a machine are done with it at (x, y) (mending.ts; look: its element). */
  mended: 57,
  /** A blink that no spell made: seat `who` is back after a dropped connection and stands where they had walked, at (x2, y2) (quiet.ts). */
  back: 58,
  /** A note: the ox at (x, y) has lost his bell and calls for it (ox.ts). */
  bellow: 59,
  /** Notes from what the furrow woke: walker `who` turns to seat `src`, who cast Life; a pod got up as `who` (roots.ts); boar `who` ran into rock at (x, y) (boars.ts). */
  leans: 60, sprouts: 61, crash: 62,
  /** Notes from the fight for the yoke (furrow-yard.ts), at (x, y): a root goes into the ground, one snaps, the yoke cracks. */
  rootHolds: 63, rootSnaps: 64, yokeCracks: 65,
  /** Notes from the old stones (stag.ts): the lamp at (x, y) caught (`amount` 1) or went out (0); the stag got up from (x, y) for round `amount`. */
  glow: 66, stagRound: 67,
  /** Notes from the lake (lake.ts): shape `amount` (DRY) opens or closes, from (x, y) to (x2, y2); an arm at (x, y) begins to turn (`amount` 1) or stops (0). */
  lakeOpens: 92, lakeCloses: 93, lakeArm: 94,
  /** Notes from the Landlord (landlord.ts), at (x, y): the bell before a wave, the wave piles up, an arm lays him bare; he takes the arm, the square floods; bubbles, he climbs out, sweeps, drops in; the arm slips from him, lies there; he is beaten. */
  lakeBell: 95, lakeWave: 96, lakeBares: 97, lakeArmTorn: 98, lakeFloods: 99, lakeBubbles: 100, lakeClimbs: 101, lakeSweep: 102, lakeDrops: 103, lakeArmSlips: 104, lakeArmFalls: 105, lakeBeaten: 106,
  /** Notes from the pike (pike.ts): it lies still in the water before a leap from (x, y) to (x2, y2), leaps, and comes down on the road. */
  pikeCoils: 107, pikeLeaps: 108, pikeLands: 109, knollBell: 110,
  /**
   * Notes from the war (sledge.ts, buckets.ts), at (x, y): a bucket is thrown, or poured out (`amount` 1); side `amount` of the ice cracks, is
   * gone, stands again; the wagon starts down; the gate is rammed (`amount`: what it still stands, -1: too slow to count); the wagon falls to pieces; the warlord swings.
   */
  bucket: 76, iceCracks: 77, iceOpens: 78, iceCloses: 79, sledgeGoes: 80, gateRammed: 81, sledgeBreaks: 82, lordSwings: 83,
  // doors.ts: one catches fire, burns out, falls; forks thrust. oath-king.ts: the ring opens, is shoved back, and the king's horn; oath-sword.ts: he blows it for the hands
  doorCatches: 68, doorAsh: 69, doorFalls: 70, forks: 71, ringOpens: 72, shoved: 73, kingHorn: 74, kingCalls: 75,
  /**
   * Notes from the evening class (class.ts): `who` of the class casts at (x2, y2) (look: its element); Vidar lets go of his Shield (`amount` 1: it was broken), and has it up again;
   * the bell calls the late ones; he wards himself (look: against what), draws in his Arcane for `amount` s, lets go of it `amount` u wide; chalk lands, `amount` u wide; and he has lost.
   */
  pupilCasts: 111, vidarOpens: 112, vidarShuts: 113, classBell: 114, vidarWards: 115, vidarGlows: 116, vidarBlast: 117, chalkLands: 118, vidarBroken: 119,
  /**
   * Notes from the spare sun (sun.ts), at (x, y): mirror `amount` breaks, is set up again; light is about to come down, or, with `amount` 1, he reaches for
   * the pit's; it comes down; he holds the pit's light; it is taken from him; body `who` throws off his hood (`amount`: what he was); the lid lies shut.
   */
  mirrorBreaks: 84, mirrorUp: 85, sunMark: 86, sunFalls: 87, sunHeld: 88, sunBlind: 89, hoodOff: 90, lidCloses: 91,
  // oath-march.ts: a drummer falls, the king throws a gravestone, and it lands; oath-king.ts: he lands before his barrow, shoves the ranks on, his door comes down on Yrsa's line, and he breaks through it
  drumFalls: 120, kingThrows: 121, stoneLands: 122, kingLands: 123, ranksShoved: 124, doorHammers: 125, lineBreaks: 126,
  /**
   * Notes from the supper bell (bell*.ts), at (x, y): a knock on the link of arch `amount`, one on a link still wrapped, the wrapping gone; the gate is hit, and falls; the smell
   * is washed off `who`; the troll's fists land, it goes off to sulk, it is in the larder; glass is gone from leg `amount`, the leg breaks, the tower comes down; stew
   * is on its way and lands (`amount`: u round it); a lid flies off `who`; the ladle is taken; a pot of fire drops; they run; they run into something (1: the troll).
   */
  bellKnock: 127, bellThud: 128, bellStrip: 129, bellGateHit: 130, bellGateFalls: 131, bellWashed: 132, trollHits: 133, trollSulks: 134, trollEats: 135, bellGlass: 136, legBreaks: 137, towerFalls: 138, stewThrown: 139, stewLands: 140, lidsOff: 141, ladleGone: 142, potDrops: 143, lidsRush: 144, lidsCrash: 145,
  // oath-land.ts: a sworn knight, `who`, is beaten and goes down on one knee
  knightYields: 160,
  /**
   * bell-land.ts: a dead watchman, `who`, falls, and gets up again at four knocks; the pot is back by the troll's bowls; it begins to eat, is robbed of the rest, and has
   * had all of it.
   */
  watchmanFalls: 170, watchmanWakes: 171, potBack: 172, supperOn: 173, supperOff: 174, supperOver: 175,
  /** Notes for the view: a guard has stopped all it holds and throws its bearer `who` on his back (jobs.ts); a shot of `look` flying toward (x2, y2) broke on rock at (x, y). */
  guardGone: 176, shotStopped: 177,
  /** Notes from the weather (weather.ts): seat `who` calls one (look: its first element, amount: its runes), or it ends; a bolt, or a rock, comes down at (x, y), `amount` u wide; fire jumps to `who` from (x2, y2). */
  weather: 178, weatherEnds: 179, skyBolt: 180, skyRock: 181, fireJumps: 182,
  /** Notes from the shades (shades.ts), of `who` at (x, y): one stands up, a follower sinks into the ground, a tall one's arm begins its sweep. */
  shadeRises: 183, shadeSinks: 184, shadeSweeps: 185,
  /**
   * Notes from the highwaymen (gang.ts): a rope is pulled taut by `who`; it is let fall; it caught seat `who` (`amount` 1: floored); a coach door is set down (`amount` 0), falls
   * flat (1) or is broken (2), from end to end (x2, y2); the fencer `who` steps aside; the captain whistles: begins (`amount` 0), it is out (1), it is cut short (2); they lose heart;
   * and any other plan of theirs, `amount` ten times its number (gang.ts PLAN): it is called, + 1 it is out, + 2 it is over, + 3 it has failed.
   */
  ropePulls: 190, ropeDrops: 191, ropeTrips: 192, coachDoor: 193, sidestep: 194, whistle: 195, loseHeart: 196, gangPlan: 197,
} as const;

/** What a dispel found (EV.dispel's `amount`). */
export const DISPELLED = { nothing: 0, stripped: 1, wardBroken: 2 } as const;

export interface SimEvent {
  tick: number;
  kind: 'queue' | 'cancel' | 'dry' | 'cast' | 'hit' | 'heal' | 'fizzle' | 'burst' | 'zap' | 'surge' | 'blink' | 'shatter' | 'freeze' | 'todo'
    /** A weapon or guard move (hands.ts, guards.ts): `text` names it (dash, link, retreat kinds, block, parry...).
     * Also `imbue` (a burst's sweep) and `pop` (an Ice ring or burst carrying an extra striking the body `src`). */
    | 'move'
    /** Facts for the modes and the view (EV.slamDone, wallHit, bindingBack): no sound, no words. */
    | 'note';
  /** What it means (EV), when the kind alone doesn't say. */
  ev?: number;
  who: number;
  /** hit / heal: the body that dealt it (-1 for the world: burning, surfaces). */
  src?: number;
  /** hit: the enemy whose plain blow it was. Not `src`: the view rocks whoever a `src` hits. EV.blocked by an enemy's guard: whose guard. */
  by?: number;
  /** hit: damage over time (a burn's tick), not a blow. The sound leaves it to the burning loop. */
  dot?: 1;
  /** hit: only what an enemy's guard let through. */
  blunted?: 1;
  /** A blow of a weapon with runes of its own (Blow.lead): the lead one in it, 0 for none, and in `half` its cone. Deaths: the killing element, and the body's statuses then (STATUS_BIT). Direction of the blow in x2/y2. */
  el?: number;
  status?: number;
  /** Deaths: the killing hit's mix (1 scald, 2 freeze, 0 none). */
  mix?: number;
  /** Deaths: how the killing hit was delivered (HIT_KIND: missile, burst, channel, arc, melee, wave). */
  shape?: number;
  x: number; y: number;
  /** EV.blocked by an enemy's guard: where on it the hit was met. */
  x2?: number; y2?: number;
  /** EV.boil: the radius of the water that boiled, round (x2, y2). */
  r2?: number;
  text?: string;
  look?: number;
  amount?: number;
  /** dry: a cast with runes loaded that did nothing; they stay loaded. */
  refused?: 1;
  /** A blow's move (blows.ts): how many bodies it met, whatever it did to them; 0 is a miss. Not on a timed Sweep, which goes out before it has met any. */
  met?: number;
  /** The imbued burst's move: which elements it carried (bit 1 << element id). */
  els?: number;
  /** EV.mended: whose hands were on it, a bit a seat. */
  hands?: number;
  /** The imbued burst's move: its cone's half-angle (turns), narrower the further out it was aimed. */
  half?: number;
}

/**
 * The walls that come and go: what players cast (rock, barriers, curtains) and the room's own (the battery gate's curtain).
 * Segments x1,y1 -> x2,y2. A room's own rock lives in world.terrain, read by the same rules (walls.ts).
 */
export interface Walls {
  type: Uint8Array; // WALL (compile.ts): 0 none, 1 rock, 2 barrier, 3 curtain, 4 ice
  x1: Float64Array; y1: Float64Array; x2: Float64Array; y2: Float64Array;
  hp: Float64Array; maxHp: Float64Array;
  owner: Int16Array;
  els: Uint8Array;
  /** Tick it was raised (the oldest breaks first). */
  born: Int32Array;
  /** A charged rock wall segment's stored magic (walls.ts chargeOf); on a slot that is no longer a wall, magic waiting to burst (structures.ts). */
  charge: Float64Array;
  /** Tick a coated force field segment last bit someone for battering it (so a beam bites at the pulse's pace). */
  bit: Int32Array;
}

/** Shield + Force: a front that sweeps forward and hits each body once. */
export const FRONT_KIND = { ordinary: 1, crescent: 2, fissure: 3 } as const;
export interface Waves {
  alive: Uint8Array;
  x: Float64Array; y: Float64Array; dx: Float64Array; dy: Float64Array;
  half: Float64Array; travelled: Float64Array;
  owner: Int16Array; els: Uint8Array;
  /** One flag per body: already hit. MAX_WAVES x MAX_BODIES. */
  hit: Uint8Array;
  /** Power and how far it rolls: Shield waves 1 and STRUCT.waveRange; weapon waves (trident, fire wave, fissure) their own. */
  scale: Float64Array; range: Float64Array;
}

/** Sigil devices. Each binds one of its owner's Sigil runes while it stands. */
export interface Devices {
  type: Uint8Array; // DEVICE
  x: Float64Array; y: Float64Array; x2: Float64Array; y2: Float64Array;
  owner: Int16Array;
  /** The device's payload: the spell minus its Sigil (9 per device). */
  els: Uint8Array;
  /** `life`: a turret's HP (DISRUPT.turretHp; only Arcane's disruption harms a device), 0 for the rest. */
  timer: Int32Array; life: Int32Array;
  /** Orbitals: charges left and orbit phase (turns). */
  charges: Uint8Array; phase: Float64Array;
  heal: Uint8Array;
  look: Uint8Array;
  /** Tick it was made (the oldest is recalled first). */
  born: Int32Array;
  /** Turrets: ticks left of the spray, beam or arc they're channelling (0 = none). Its far end is x2, y2. */
  chan: Int32Array;
}
export const DEVICE = { none: 0, turret: 1, glyph: 2, lineglyph: 3, orbital: 4 } as const;

/** The arena's wave director. Survive adds the altar pick between waves and the run's end. */
export const PHASE_ENC = { off: 0, lull: 1, wave: 2, breather: 3, pick: 4, over: 5 } as const;
export const MAX_PORTALS = 4;
export interface Encounter {
  /** [0] phase (PHASE_ENC), [1] wave number, [2] ticks left in the lull or breather (or ticks into the wave), [3] waves cleared. */
  state: Int32Array;
  px: Float64Array; py: Float64Array;
  arch: Uint8Array;
  /** Enemies still to come out, and ticks to the next. */
  left: Int32Array; next: Int32Array; total: Int32Array;
}

/** Enemy steering: per wizard, a window of the grid round them (nav.ts): its blocked cells and a distance field. */
export interface Nav {
  /** [0], [1]: the window's size in cells; [2]: the step its corner snaps to. Fixed when the world is made (navWindow). */
  win: Int32Array;
  /** Each seat's window corner, in grid cells (x, y). */
  origin: Int32Array;
  blocked: Uint8Array; // MAX_SEATS x nav.win cells
  field: Int32Array; // MAX_SEATS x nav.win cells
  /** [0] ticks until the next rebuild. */
  timer: Int32Array;
}

/**
 * Survive's power-ups (docs/explorations/2026-11-05-survive-mode.md): per-seat modifiers the sim
 * applies. `cap` is how many of one a seat can hold.
 */
export const PU = {
  none: 0,
  /** +1 to three: +1 max rune of three different elements the wizard picks by tapping their keys (not Shield or Sigil). */
  three: 1,
  /** +2 max runes of one element (the altar names it). */
  deepEl: 2,
  /** +PERKS.wellspring total rune regen R. */
  wellspring: 3,
  /** +1 Shield and +1 Sigil max rune. */
  shieldSigil: 4,
  /** Your rock walls stand twice as long, with half again the hit points. */
  bedrock: 5,
  /** Enemies you set burning explode in fire when they die. */
  pyre: 6,
  /** Charm's ward comes back on you 12 s after you last wore one (stone armour doesn't count). */
  charm: 7,
  /** Clockwork: your turrets bind no Sigil rune (they still cost their runes, and their shots still fit the regen budget). */
  clockwork: 8,
  /** Echo: until the next wave is cleared, every spell you cast goes off again PERKS.echoDelay s later, free (one-shot: it can be picked again). */
  echo: 9,
  /** Glass heart: PERKS.glassDmg more damage dealt and PERKS.glassHp less max health, per stack. */
  glass: 10,
  /** Lingering: your placed and lingering areas (patches, floors, rain, steam, springs, glyphs, rock walls) last PERKS.lingerLife times as long and are PERKS.lingerSize times as big. */
  lingering: 11,
  /** Quickstep: a permanent, weaker haste (PERKS.quickstep a stack): faster walking, wind-up and recovery. */
  quickstep: 12,
} as const;
export const N_PU = 13;
export const PU_CAP: readonly number[] = [0, 6, 4, 3, 3, 1, 1, 1, 1, 9, 2, 1, 2];
/** Echo: spells waiting to go off again, per seat; and how many ticks of aim a channel's echo trails by. */
export const ECHO_Q = 4, ECHO_LAG = 24;
export const N_ALTARS = 3;
/** Picks remembered per seat, in order, for the HUD and the results. */
export const PICK_LOG = 32;

/** The battery: which defence each seat is driving, and where it stood to step up (battery.ts). Only a battery world has one. */
/** The practice drum (drum.ts): its clock, its arms, the eight straw goblins and what each seat has done. */
export interface Drum {
  /** DS slots. */
  state: Int32Array;
  /** DA slots: the arms' angle and speed (turns, turns a tick), the wild turn's period and the shudder's length (s), and the angle a goblin flew off at. */
  arm: Float64Array;
  /** Each straw's body slot (-1: down), ticks until it swings up, when it was last knocked down (tick + 1) and by whom. */
  slot: Int16Array; downT: Int32Array; downAt: Int32Array; by: Int8Array;
  /** Ticks each arm stays folded (both its straw down). */
  foldT: Int32Array;
  /** Per seat and arm: ticks before that arm's straw can hit them again. */
  hitT: Int32Array;
  /** Per seat: what they have done (DID bits), and ticks a burst's shove still carries them past the straw. */
  did: Uint8Array; shoveT: Int32Array;
  /** Per seat: ticks before the orderly gets a fainted wizard up, and ticks her line to them still shows (orderly.ts). */
  faintT: Int32Array; raiseT: Int32Array;
}

/** Guarding a flame (flame.ts): its step, the cart, and what each body is there. */
export interface Flame extends Sinks {
  /** FS slots. */
  state: Int32Array;
  /** The cart: FW slots. */
  wedge: Float64Array;
  /** Per body: FTAG, and its spot (a stamper's place on the cart, an archer's stand, the guard's start). */
  tag: Uint8Array; spotX: Float64Array; spotY: Float64Array;
  /** Per wall slot: the share of a pane broken by blows, and the born tick + 1 it was counted against. */
  cracks: Float64Array;
  crackBorn: Float64Array;
}

/** The harbor's ice in grey (ice.ts). */
export interface Ice {
  /** IS slots. */
  state: Int32Array;
  /** Per body: ticks in the water; and for a wizard there, how many it will be, and where they come out. */
  wetT: Int32Array; outT: Int32Array; outX: Float64Array; outY: Float64Array;
  /** Per seat: the last solid place they stood on (Infinity: none yet). */
  dryX: Float64Array; dryY: Float64Array;
  /** Per seat: ticks before they can be frozen again. */
  thaw: Int32Array;
  /** Per body: the gust under way has gone over it. */
  blown: Uint8Array;
  /** Per body: one of the harbor's goblins (harbor.ts): 1 stands at its place still, 2 one of the crowd the ice goes under, 3 any other. */
  ours: Uint8Array;
  /** Per body: which of the quay's places is its own (BAY.spots, counted from 1), 0 for none. */
  spot: Uint8Array;
}

/** The harbor's lighthouse (lighthouse.ts): LS slots; where its last bolt came down; and per body the last wave that has soaked it, and the tick its lightning last struck it. */
export interface Lamp { state: Int32Array; at: Float64Array; waved: Int32Array; hitT: Int32Array }

/** The quarry's hammer and its fight (quarry.ts): QS slots, and per body what it is there (QTAG). */
export interface Quarry { state: Int32Array; tag: Uint8Array }
/** The armillary's ring off its track (court-ring.ts): RS slots, and where something last glanced off it. */
export interface CourtRing { state: Int32Array; at: Float64Array }
/** The opening's last fight (court-fight.ts): CF slots, and ticks each body still stares at a portal that has shut. */
export interface CourtFight { state: Int32Array; stares: Int32Array }
/** The way back to the graduation court (homecoming.ts): HS slots; what each who walks back with the party is at (WALK); how far along it everybody is; and the tick of its clock each group of lamps, and each seat's lantern, lit at. */
export interface Home { state: Int32Array; walk: Uint8Array; pos: Float64Array; lamps: Int32Array; seat: Int32Array }
/** A trip (trip.ts): SS slots per stop, the added ones after the road's own; per added one its spot, plus one, and its crew; steps each kind of enemy is tuned by (FOES x FOE_STATS); how many of a game master's moves have been made (cheats.ts); which of the town's lamps burn; ticks with everybody down; how far along the road anybody has been, 0 to 1; and per body its stop, plus one, and its place in that stop's list. */
/** (`onward`: ticks the party has stood at a way out, and 1 if it came from another land. `fires`: 1 for each of the room's fires on the ground that Water or Cold has put out) */
export interface Trip { stops: Int32Array; added: Int32Array; foes: Int8Array; made: Int32Array; onward: Int32Array; lamps: Uint8Array; heat: Int32Array; fires: Uint8Array; haul: Float64Array; chair: Float64Array; barn: Int32Array; stand: Float64Array; rick: Int32Array; thorns: Int32Array; hold: Int32Array; here: Uint8Array; sells: Int32Array; down: Int32Array; far: Float64Array; stop: Uint16Array; place: Uint8Array }
/**
 * A night camp (night-camp.ts): NS slots; per seat what they do with the evening (CAMP_ACT), the element they attune to, whether they sit by the fire (SIT), are ready to sleep, and have stood still since they sat down (on their way there: the ticks it has taken);
 * per seat what they are about to put down (HOLD), where they point, an x and a y from them each, the buttons of their last tick, and whether their buttons are kept from their wizard until they let go of them;
 * per trap what it is, where, and how many it has caught, or that it has rung; per seat whether last night's meal still holds, and the runes of each element that nights have given them; how dark the screen is, 0 to 1;
 * per seat, a yes to the camp that is asked for; where everything of the camp lies, an x and a y each; and whose day it is (DS).
 */
export interface Night {
  state: Int32Array; act: Uint8Array; el: Uint8Array; sit: Uint8Array; ready: Uint8Array; still: Uint8Array; hold: Uint8Array; aim: Float64Array; was: Uint16Array; mute: Uint8Array; drag: Uint8Array; from: Float64Array;
  trap: Uint8Array; trapAt: Float64Array; trapHalf: Float64Array; sprung: Uint8Array; fed: Uint8Array; gift: Uint8Array; had: Uint8Array; dark: Float64Array; yes: Uint8Array; at: Float64Array; since: Float64Array;
}
/** The people of the road's houses (villagers.ts): per home how far it has got and what is being said, per person their body and what they do, what the dark town's people are saying (townsfolk.ts), and the people of a village or a cage, alike (bystanders.ts). */
export interface Folk { state: Int32Array; one: Int32Array; cues: Int32Array; crowd: Int32Array }
/** How tired each wizard is (tired.ts), 0 to 1; where the ring each drags along is; who was here last tick; and whether a fight is on, and the runes cast in it since the last tick. */
export interface Tired { k: Float64Array; at: Float64Array; here: Uint8Array; fight: Uint8Array; spent: Float64Array }
/** A moment in a fight (moment.ts): MS slots; for how many steps each seat has held Self to go on; and the buttons it pressed meanwhile, which do nothing until they are let go. */
export interface Moment { n: Int32Array; pass: Uint8Array; mute: Uint16Array }
/**
 * The weather over the fight (weather.ts). Per weather (MAX_SKIES): its caster's seat, or -1; the ticks it has left; the runes of each element that are left in it; whether it is a clear sky.
 * Per seat, the ticks it has held a world spell. Per thing on its way down (MAX_FALLS): what it is (FALL, 0 for none), where, the ticks it takes yet, whose, and its runes.
 * Per body, whether the fire on it jumped there. `due`: bolts and rocks owed, a share of the next. `slow`: the share of a step the world is owed under the Stillness;
 * `held` the steps it has stood still for that in all, and `still`, whether the last one was. `was`: per seat the buttons pressed in those, and presses waiting for the next that runs (MAX_WAITS, four numbers each).
 */
export interface Weather {
  owner: Int8Array; left: Int32Array; runes: Float64Array; clear: Uint8Array; hold: Int32Array;
  fall: Uint8Array; fallX: Float64Array; fallY: Float64Array; fallT: Int32Array; fallBy: Int8Array; fallEls: Uint8Array;
  jumped: Uint8Array; due: Float64Array; slow: Float64Array; held: Int32Array; still: Uint8Array; was: Uint16Array; waits: Int32Array; waitN: Uint8Array;
}
export const MAX_SKIES = 8, MAX_FALLS = 48, MAX_WAITS = 8, WAIT = 4;
/** What comes down in it. */
export const FALL = { none: 0, bolt: 1, rock: 2 } as const;
/** Its slot for the steps the world has stood still in all. */
export const HELD = 0;
/**
 * What the wizards wear (worn.ts). Per seat: how good a one it owns of each of WEARS (OWNS), the numbers + 1 of those it wears, what its rod is turned to, how often each of its
 * crown's jewels has been used up, and whether its player has said what they own; the jewels a cast now under way has spent (a bit each), the ticks it hasn't walked for, who healed
 * it last while it was down, + 1, what it carries to use once, whether the chalk is on it, what its bottle holds (JAR elements), whether that is open, and whether the last cast's runes were the
 * bottle's; and what the story's end brought it (PRIZE). For all: whose supper is on the fire by the ladle, + 1; and GOT slots.
 */
export interface Items { own: Uint8Array; worn: Uint8Array; rod: Uint8Array; spent: Uint8Array; told: Uint8Array; owing: Uint8Array; still: Int32Array; helper: Uint8Array; pot: Uint8Array; once: Uint8Array; chalked: Uint8Array; jar: Uint8Array; open: Uint8Array; jarred: Uint8Array; prize: Uint8Array; got: Int32Array }
/** What the party carries (pack.ts): how many of each of ITEMS. */
export interface Pack { n: Uint16Array }
/** The hour (day.ts): DP slots. */
export interface Day { pos: Float64Array }
/** The goblins' ice floes (floes.ts): FL slots; the share of the Fire that melts each floe that it has had, and how far it has melted (0 to 1); where each floe was, from the crystal; and per body the floe it is on plus one, ticks left of its jump ashore, and where that ends. */
export interface Floes { state: Int32Array; heat: Float64Array; melt: Float64Array; at: Float64Array; on: Uint8Array; air: Int32Array; toX: Float64Array; toY: Float64Array }

/** The haul road's wagons (wagons.ts): WS and WA slots; per body the wagon it pushes, + 1; and per body a bit for each wagon that has run it over. */
export interface Wagons { state: Int32Array; at: Float64Array; tag: Uint8Array; hit: Uint8Array }
/** The bend above the quarry and the west road's lamps (bend.ts): BS_BEND slots, and who is one of the bend's. */
export interface Bend { state: Int32Array; tag: Uint8Array }
/** The three who run ahead from the west road to the court (runners.ts): RN slots, and who is one of them. */
export interface Runners { state: Int32Array; tag: Uint8Array }

/** The dry basin (basin.ts): BA and BP slots, and what each body is there (BTAG). */
export interface Basin { state: Int32Array; at: Float64Array; tag: Uint8Array }
/** The guards' yard on fire (yard-fire.ts). */
export interface YardFire {
  /** YF slots. */
  state: Int32Array;
  /** Per bale: its body, the tick it was lit plus one (0: not burning), whether it is out for good, the share of its fire beaten down and ticks before that comes back, and ticks since one last set off from it. */
  slot: Int16Array; lit: Int32Array; out: Uint8Array; beat: Float64Array; beatT: Int32Array; carryT: Int32Array;
  /** Per body, for its torchbearers: the bale it keeps to and the one it takes burning straw to, plus one (0: none), and the tick it came, plus one. */
  home: Uint8Array; bring: Uint8Array; came: Int32Array;
}

/** The sergeant's lesson (bout.ts, yard-lesson.ts): her phase and clocks, what each seat has shown, and how long since they were at it. */
export interface Bout {
  /** BS slots. */
  state: Int32Array;
  /** Per seat: BOUT_SEAT bits, and ticks since any input and since they were on the yard's floor. */
  seat: Uint8Array; idleT: Int32Array; offT: Int32Array;
  /** Where the old soldier is. */
  at: Float64Array;
}

/** Rally (rally.ts; everyone can), per downed seat: ticks of revive so far, the seat reviving them (-1: nobody), and ticks till a hit can drain it again. */
export interface Rally { rally: Int32Array; rallyBy: Int8Array; rallyCd: Int32Array }

/**
 * Wizards below zero health (sink.ts), per seat: ticks lain (0: up), falls this fight, 1 once sunk to the floor, the
 * health they lie at, ticks since they were last healed, and ticks without any input.
 */
export interface Sinks { lain: Int32Array; falls: Uint8Array; out: Uint8Array; depth: Float64Array; calm: Int32Array; idle: Int32Array }

export interface Battery extends Sinks {
  /** The defence each seat drives (its index among the room's towers), or -1. */
  drive: Int8Array;
  homeX: Float64Array; homeY: Float64Array;
  /** Fire runes each defence is short of full: kept while nobody drives it, and refilled there as fast as when somebody does. */
  spent: Float64Array;
  /** Each body's lane: the defence it was sent at (battery-waves.ts), or -1. */
  lane: Int8Array;
  /** How much the well still gives, 1 to 0: a defence's pool refills at this share of R. It falls a step with each group beaten (battery-waves.ts). */
  flow: Float64Array;
  /** [0] 1 once everyone has a Fire pool of their own, [1] ticks since the crystal burst, [2] ticks since it was lit again (0: not yet). */
  wellT: Int32Array;
  /** The dead crystal: [0] ticks since the fight was won, [1] 1 once Fire can light it, [2] the body that waits for the Fire, plus one. */
  mend: Int32Array;
  /** [0] ticks since everyone was down: at BWAVES.restartAfter this part of the fight starts over. */
  outT: Int32Array;
  /** Each body: a raider by the west gate as the glass comes back, and what it is doing (battery-glass.ts); 0: none. */
  raid: Uint8Array;
  /** Each body: who of the south gate's people it is (battery-guard.ts POST); 0: nobody. And what the sergeant is doing there (GS). */
  post: Uint8Array;
  guard: Int32Array;
}

/** Has the battery's crystal burst? From then on the defences are dead and your runes are your own. */
export const wellDry = (w: World): boolean => !!w.battery && w.battery.wellT[1] > 0;
/** Has the last of the crystal's Fire landed? Then every wizard has a Fire pool of its own. */
export const infused = (w: World): boolean => !!w.battery && w.battery.wellT[0] > 0;

/** The drill yard (yard.ts): its stations' progress and what each body is to it. Only a world with a yard has one. */
export interface Yard {
  /** yard.ts YS: the stations done, their counters and timers. */
  state: Int32Array;
  /** What each body is to the yard (yard.ts YTAG). */
  tag: Uint8Array;
}

/** Survive's run: the altar pick and every seat's power-ups. Only a survive world has one. */
export interface Run extends Rally {
  /** [0] ticks into the pick, [1] waves survived when the run ended, [2] restarts, [3] ticks since the run ended, [4] the wave the run ended on. */
  state: Int32Array;
  /** Power-up stacks, N_PU per seat. */
  stacks: Uint8Array;
  /** Extra max runes, N_EL per seat (from three, deepEl and shieldSigil). */
  maxBonus: Float64Array;
  /** +1 to three, per seat: picks still to make (0: not choosing). While choosing, element keys pick instead of queueing. */
  choose: Uint8Array;
  /** +1 to three: the elements picked so far, 3 per seat (0: not yet). */
  chosen: Uint8Array;
  /** The altars of this pick: their power-up, its element (deepEl) and where they stand. */
  offer: Uint8Array; offerEl: Uint8Array; ax: Float64Array; ay: Float64Array;
  /** The altar each seat took this pick (-1: none yet), and ticks it has stood on one. */
  picked: Int8Array; stand: Int32Array; standOn: Int8Array;
  /** Every pick so far, per seat (power-up, element). */
  log: Uint8Array; logEl: Uint8Array; logN: Uint8Array;
  /** Charm: ticks until its ward comes back. */
  charm: Int32Array;
  /** Echo: 1 while the seat's spells echo (from the pick until the next wave is cleared). */
  echoOn: Uint8Array;
  /** Echo's pending repeats, ECHO_Q per seat: the tick each goes off (0: an empty slot), its runes (QUEUE_MAX each) and their count, its cast (CAST_ID), whether it was dragged, its charge. */
  echoAt: Int32Array; echoQ: Uint8Array; echoLen: Uint8Array; echoCast: Uint8Array; echoDrag: Uint8Array; echoCharge: Float64Array;
  /** Echo of a channel: the seat's aim over the last ECHO_LAG ticks (a ring, by tick), and where the trailing channel ends. */
  echoFace: Float64Array; echoEndX: Float64Array; echoEndY: Float64Array;
}

/**
 * What the party carries from one campaign area to the next (and what a save keeps): for now, the elements unlocked
 * and how many runes each holds, the same for every wizard (the battery's infusion gives everyone Fire). Only a
 * campaign world has one (null elsewhere, so the other rooms' layout and hashes are untouched). Outside the world it
 * is a PartyState (partyOf, WorldOpts.party): plain data for the next area's start message and for the save.
 */
export interface Party {
  /** Max runes per keyed element (index id - 1): 0 is locked. */
  pools: Uint8Array;
  /** [0]: 1 in free play (route.ts grantEverything), whose pools the route's sizes don't bind. */
  free: Uint8Array;
  /** Per patient (patients-roster.ts): 1 once the party has mended them at the infirmary (patients.ts savedPatients). */
  saved: Uint8Array;
}

/** The things on the way to cut (road.ts): which of its groups are laid, a bit each, then per seat the tick the thorns can scratch again. */
export interface Road {
  state: Int32Array;
}

/** Walk B's ambush (ambush.ts): its progress, and which bodies are its own. */
export interface Ambush {
  /** ambush.ts AS: the phase, and the tick of the soldier's thanks. */
  state: Int32Array;
  /** Per body: ambush.ts ATAG. */
  tag: Uint8Array;
}

/**
 * The infirmary (infirmary.ts): its progress, and which vine group each body (a knot) is in. Only an infirmary world has one.
 */
export interface Infirmary {
  /** infirmary.ts IS: laid out, the well free. */
  state: Int32Array;
  /** Per body: its vine group (infirmary.ts vineGroups) + 1, or 0. */
  tag: Uint8Array;
  /** The patients (patients.ts): CARE slots, then per patient (patients-roster.ts) their body or -1, PT, the point of their way, clocks, health and who healed them last (a seat, or -1). */
  care: Int32Array;
  slot: Int16Array; phase: Uint8Array; leg: Uint8Array;
  legT: Int32Array; phaseT: Int32Array; sink: Int32Array; heldT: Int32Array;
  health: Float64Array; by: Int8Array;
  /** The camp (camp.ts newCamp), per sleeper: their body or -1, CP, clocks, health, who healed them last; the seat the crowd are round, or -1; per seat, the casts it has used and the ticks since it healed somebody. */
  campSlot: Int16Array; campPhase: Uint8Array; campT: Int32Array; campHeldT: Int32Array; campHealth: Float64Array; campBy: Int8Array;
  crowdOf: Int8Array; taught: Uint8Array; idleT: Int32Array;
  /** The hurt on the road up (wayside.ts), per person: their body or -1, health, ticks since they were mended (0: hurt), who healed them last, how far down the road they are. */
  waySlot: Int16Array; wayHealth: Float64Array; wayT: Int32Array; wayBy: Int8Array; wayLeg: Uint8Array; wayLegT: Int32Array;
  /** Per seat: has it healed one of the hurt yet, here or in the camp (wayside.ts)? */
  hasHealed: Uint8Array;
}

/** A party as plain data: what crosses between areas, over the network and into a save. */
export interface PartyState {
  v: 1;
  /** Max runes per keyed element, by element name (fire: 1); a missing element is locked. */
  pools: Partial<Record<string, number>>;
  /** Free play: everything was given at once. */
  free?: boolean;
  /** Who was mended at the infirmary, by id (patients-roster.ts); missing, nobody. */
  saved?: string[];
  /** From one generated land into the next (onward.ts): lists of whole numbers, 0 to 65535. */
  road?: number[][];
}

/** The party, as data (undefined for a world that isn't a campaign area). */
export function partyOf(w: World): PartyState | undefined {
  if (!w.party) return undefined;
  const pools: Partial<Record<string, number>> = {};
  for (let id = 1; id <= KEYED_EL; id++) if (w.party.pools[id - 1]) pools[elementName(id)] = w.party.pools[id - 1];
  const out: PartyState = w.party.free[0] ? { v: 1, pools, free: true } : { v: 1, pools };
  const saved = PATIENTS.filter((_, k) => w.party!.saved[k]).map((p) => p.id);
  if (saved.length) out.saved = saved;
  return out;
}

/** A campaign world's party, from what the last area handed over (or nothing: the campaign's start, all locked). */
export function newParty(from?: PartyState): Party {
  const p: Party = { pools: u8(N_EL), free: u8(1), saved: u8(PATIENTS.length) };
  if (from?.v === 1 && from.saved) PATIENTS.forEach((q, k) => { p.saved[k] = from.saved!.includes(q.id) ? 1 : 0; });
  if (from?.v === 1 && from.free) p.free[0] = 1;
  if (from?.v === 1) for (let id = 1; id <= KEYED_EL; id++) p.pools[id - 1] = Math.max(0, Math.min(255, Math.floor(from.pools[elementName(id)] ?? 0)));
  return p;
}

/** The party learns element `id` with at least `max` runes (the battery's infusion: Fire, WELL.own). */
export function unlock(w: World, id: number, max: number): void {
  if (!w.party || id < 1 || id > KEYED_EL) return;
  const pools = w.party.pools, had = pools[id - 1], c = w.cheats.runes;
  pools[id - 1] = Math.max(had, max);
  // runes a cheat took come back with the lesson that gives them; runes it gave ahead of the lesson are not added on top
  for (let k = id - 1; k < c.length; k += N_EL) c[k] = Math.max(0, had + c[k] - pools[id - 1]);
}

/** What the Tools panel has changed and keeps changed (cheats.ts): per seat CHEAT bits, and per element how many runes it added to (or took from) what the game gives. */
export interface Cheats { flags: Uint8Array; runes: Int8Array }
export const CHEAT = { infinite: 1, god: 2 } as const;
/** Cheats as plain data: what crosses to the next room. A save never holds them. */
export interface CheatState { flags: number[]; runes: number[] }
/** The cheats on now, or undefined for none. */
export const cheatsOf = (w: World): CheatState | undefined =>
  (w.cheats.flags.some((v) => v) || w.cheats.runes.some((v) => v) ? { flags: [...w.cheats.flags], runes: [...w.cheats.runes] } : undefined);

/**
 * Magic that enemies hold (enemy-magic.ts). Per rift: what it is (RIFT), ticks as that, where it is, which way it opens, half its
 * width, who holds each end (two a rift, -1 nobody), ticks to the next goblin through it and the most out at once. Per body:
 * the rift it is a stretch of and the one it came through, plus one (0: none), and ticks before a shaman can raise glass again.
 */
export interface EnemyMagic {
  st: Uint8Array; t: Int32Array; x: Float64Array; y: Float64Array; face: Float64Array; half: Float64Array; by: Int16Array; next: Int32Array; cap: Uint8Array;
  /** Ticks for which Arcane doesn't shut it yet, only bites; and the tick it last did. */
  firm: Int32Array; bit: Int32Array;
  tear: Uint8Array; from: Uint8Array; glassT: Int32Array;
  /**
   * Casters (casters.ts), per body: element (0: none), ticks into a cast + 1 (0: none), ticks to the next, whom it is for, health as it
   * began, the way he faces in it, where it lands (Fire's ground, a spray's or beam's far end), ticks his ground still burns, which way
   * he steps next, and ticks before Arcane can floor him again.
   */
  el: Uint8Array; cast: Int32Array; rest: Int32Array; onto: Int16Array; was: Float64Array; face0: Float64Array; cx: Float64Array; cy: Float64Array; laid: Int32Array; side: Uint8Array; undone: Int32Array;
  /** Where Fire's ground lies that still burns, and whom it was laid for: his next cast has its own (cx, cy, onto). */
  lx: Float64Array; ly: Float64Array; lonto: Int16Array;
}

/** People who lead the way (guide.ts): per leader ints and places along their route, and per seat ticks without input. */
export interface Guide { state: Int32Array; pos: Float64Array; idle: Int32Array }
/** The fight at the main gate (gate-fight.ts): its bodies, how far it has got, and its clocks. */
export interface GateFight { state: Int32Array }
/** The main gate (main-gate.ts): MG slots, and how far each leaf is open, 0 to 1 (north, south). */
export interface MainGate { state: Int32Array; at: Float64Array }
/** The harbor's people (harbor-folk.ts): per person how far they have got, their body or -1, u along their way, whether they are thawed or well, and ticks without getting on; and the dock worker's second part (dock-worker.ts). */
export interface HarborFolk { phase: Uint8Array; slot: Int16Array; s: Float64Array; warm: Uint8Array; stuck: Int32Array; dock: Int32Array }
/** The goblins who chase the harbor's people (court-chase.ts): whether each lot has been laid; and per body its place in its lot, what it is at, and where it last got on and for how many ticks it hasn't. */
export interface CourtChase { state: Int32Array; tag: Uint8Array; does: Uint8Array; x: Float64Array; y: Float64Array; held: Int32Array }
/** The goblin with the lantern (garden.ts): its body, how far it has got, and where it ran. */
export interface Garden { state: Int32Array }
/** The opening's spoken lines (talk.ts): per place the one being said and those waiting, and when each was last asked for. */
export interface Talk { state: Int32Array; queue: Int32Array; by: Int32Array; told: Int32Array }

/** The teaching court's bench (teaching.ts): its phase, and what each seat has done there. */
export interface Teach { state: Int32Array; seat: Uint8Array; lit: Int32Array }

export interface World {
  /** Who listens to what happens (not state: the sim never reads it; tally.ts). */
  tally?: Tally;
  /** The play area (not state: fixed by the room, see Dims). */
  dims: Dims;
  /** The room's layout (not state either: fixed by the room, from the maps; room.ts). */
  def: RoomDef;
  /** The room's static rock and blocking props, with a spatial lookup (not state: read-only, derived from def; terrain.ts). */
  terrain: Terrain;
  /** The rules this world runs under besides the core game (not state: fixed by the room; mode.ts, modes.ts). */
  mode: Mode;
  /** Where seat i's wizard appears as it joins (not state: fixed as the world is made): the room's starts, or round the gate the party came in by (arrive.ts). */
  starts: readonly Pt[];
  /** [0] = tick, [1] = seed. */
  clock: Uint32Array;
  rng: RngState;
  bodies: Bodies;
  seats: Seats;
  missiles: Missiles;
  zones: Zones;
  surf: Surfaces;
  /** The cells of `surf` holding something (surf-state.ts); with `surf` it is saved as sparse bytes, not through buffers(). */
  live: LiveCells;
  walls: Walls;
  waves: Waves;
  devices: Devices;
  enc: Encounter;
  /** The encounter director's groups and orders (director.ts). */
  dir: Director;
  /** The newest flames (blazes.ts). */
  blazes: Blazes;
  /** The floating lights the wizards conjured (lights.ts). */
  lights: Lights;
  nav: Nav;
  /** Survive only (null elsewhere, so the other rooms' state, and the golden hash, are untouched). */
  run: Run | null;
  battery: Battery | null;
  /** A world with a drill yard only (yard.ts). */
  yard: Yard | null;
  /** The infirmary only (infirmary.ts). */
  inf: Infirmary | null;
  /** Walk B's ambush (ambush.ts): the opening's one world only. */
  ambush: Ambush | null;
  /** The thorns on the road to the infirmary (road.ts): a world whose room has their markers. */
  road: Road | null;
  /** People who lead the way (guide.ts): a world whose room has their routes. */
  guide: Guide | null;
  /** The fight at the main gate (gate-fight.ts): a world whose room has that gate's marker. */
  gate: GateFight | null;
  /** The goblin with the lantern (garden.ts): a world whose room has the marker under the tower's hook. */
  garden: Garden | null;
  /** The practice drum's state (drum.ts). Only a drum world has one. */
  drum: Drum | null;
  /** The sergeant's lesson (yard-lesson.ts), in a drum world. */
  bout: Bout | null;
  /** Guarding a flame (flame.ts). Only a flame world has one. */
  flame: Flame | null;
  /** Who is down in the wilds, and how deep (wilds.ts, trip.ts, sink.ts). Only those rooms have one. */
  wilds: Sinks | null;
  /** Who throws whom, in a rated fight with a brute who throws (hurl.ts). */
  hurls: Hurls | null;
  /** What the highwaymen are at, in a rated fight with some of them (gang.ts). */
  gang: Gang | null;
  /** What a rated fight with a rule of its own keeps (twists.ts). */
  twist: Twist | null;
  /** The enemy wizards of a fight that has some, each in a seat nobody plays (rivals.ts), else null. */
  rivals: Rivals | null;
  /** The fight that is in no list (made.ts): the one that is on, or in the lobby the one the great door can be turned to. Fixed while it is on, so no part of a snapshot. */
  made: Challenge | null;
  /** A guard post's doors, hatch and time (post.ts): rated fights that have one only, else null. */
  post: Post | null;
  /** The stacks of straw in a barn, and how far each has burnt (straw.ts): rated fights that have some only, else null. */
  straw: Straw | null;
  /** The roof, the blocked ways and who still sleeps in a mine that falls in (mine.ts): rated fights that have one only, else null. */
  mine: Mine | null;
  /** What a rated fight's own things, acts and rooms keep (set-piece.ts): fights that have some only, else null. */
  piece: Piece | null;
  /** The toll gate as three fights (lengths.ts). Only that test room has it. */
  lengths: Lengths | null;
  /** The trip through generated land (trip.ts). Only that room has one. */
  trip: Trip | null;
  /** Those who live in the houses by its road (villagers.ts). */
  folk: Folk | null;
  /** What the party carries (pack.ts). Only the roads through generated land have one. */
  pack: Pack | null;
  /** What the wizards wear (worn.ts). */
  items: Items | null;
  /** The camp the party can make for the night (night-camp.ts). Only the roads through generated land have one. */
  night: Night | null;
  /** How tired the wizards are (tired.ts). Only the roads through generated land tire anybody. */
  tired: Tired | null;
  /** The moments in which the world stands still while one body acts (moment.ts). */
  moment: Moment | null;
  /** The harbor's ice in grey (ice.ts): its own test room only. */
  ice: Ice | null;
  /** The harbor's lighthouse (lighthouse.ts): the opening's one world only. */
  lamp: Lamp | null;
  /** The quarry's hammer (quarry.ts): the opening's one world only. */
  quarry: Quarry | null;
  floes: Floes | null;
  /** The pieces of river ice adrift (rafts.ts). Only a land whose rivers can be waded has them. */
  rafts: Rafts | null;
  /** The dry basin and its well (basin.ts): the opening's one world only. */
  basin: Basin | null;
  /** The guards' yard on fire (yard-fire.ts): the opening's one world only. */
  yardFire: YardFire | null;
  /** Things to carry (carry.ts), and the ox who follows a bell (ox.ts): only worlds of a mode with them. */
  carry: Carry | null;
  ox: Ox | null;
  /** The stag and its herd (stag.ts). */
  stag: Stag | null;
  /** How far the long furrow's story has got (furrow-land.ts): only its own land has it. */
  furrow: LongFurrow | null;
  /** The lake that brass arms hold open (lake.ts), and the Landlord in it (landlord.ts): only worlds with them. */
  lake: Lake | null;
  landlord: Landlord | null;
  /** The warlord's wagon of ice (sledge.ts), and goblins with buckets (buckets.ts). */
  sledge: Sledge | null;
  /** The wizard who teaches goblins, and his class (class.ts). */
  klass: Klass | null;
  /** The high priest, his mirrors and his pit (sun.ts). */
  sun: Sun | null;
  buckets: Buckets | null;
  /** The deer beside the roads of the lamps' land (road-deer.ts). */
  deer: RoadDeer | null;
  /** The wolves on its open roads (wolves.ts). */
  wolves: Wolves | null;
  /** The fires round its goblins' camp after dark (watch-fires.ts). */
  watch: Watch | null;
  /** Bo and his cart on that land (carter.ts). */
  carter: Carter | null;
  /** The fight for the yoke on his neck (furrow-yard.ts): only worlds with that fight. */
  yoke: Yoke | null;
  /** Doors the dead carry (doors.ts), and the king's fight behind them (oath-king.ts): only worlds with them. */
  doors: Doors | null;
  oath: Oath | null;
  /** The Cook, his tower and the troll who comes to a knock (bell.ts). */
  bell: Bell | null;
  /** The haul road's wagons, and the bend above the quarry. */
  wagons: Wagons | null;
  bend: Bend | null;
  /** The three who run ahead from there to the court. */
  runners: Runners | null;
  /** The main gate (main-gate.ts) and the harbor's people (harbor-folk.ts): a world with the burning yard and that gate. */
  mainGate: MainGate | null;
  harbor: HarborFolk | null;
  /** The goblins after them (court-chase.ts). */
  chase: CourtChase | null;
  /** Spoken lines (talk.ts): the opening's one world only. */
  talk: Talk | null;
  /** Glass and portals that enemies hold (enemy-magic.ts): a mode wrapped in withEnemyMagic. */
  magic: EnemyMagic | null;
  /** What those who cast have about by their trades (trades.ts): there wherever `magic` is. */
  trades: Trades | null;
  /** The wizards' footsteps and who walks in them (shades.ts): the modes that have such shades. */
  shades: Shades | null;
  /** What each wizard carries by choice (gear.ts): the fights room and its lobby only. */
  gear: Gear | null;
  /** The armillary's ring off its track (court-ring.ts): the opening's one world only. */
  ring: CourtRing | null;
  /** The last fight, at that court's portals (court-fight.ts). */
  court: CourtFight | null;
  /** The way back once the last fight is won (homecoming.ts): the opening's one world only. */
  home: Home | null;
  /** The hour, as the party comes on (day.ts): the opening's one world only. */
  day: Day | null;
  /** The teaching court (teaching.ts): the opening's one world only. */
  teach: Teach | null;
  /** A campaign area only: what the party has unlocked, carried between areas (Party). */
  party: Party | null;
  cheats: Cheats;
  /** The weather over the fight, and who is calling one (weather.ts). */
  weather: Weather;
  events: SimEvent[];
  /** Each pool's field names in order, as buffers() last walked them (not state: found again from the pools). */
  order: { pool: object; names: string[] }[];
}

const f64 = (n: number) => new Float64Array(n), i32 = (n: number) => new Int32Array(n), u8 = (n: number) => new Uint8Array(n), u16 = (n: number) => new Uint16Array(n);

function bodies(n: number): Bodies {
  return {
    kind: u8(n), team: u8(n), x: f64(n), y: f64(n), vx: f64(n), vy: f64(n), kx: f64(n), ky: f64(n), r: f64(n),
    hp: f64(n), maxHp: f64(n), face: f64(n),
    burnPool: f64(n), burnRate: f64(n), scald: u8(n), wet: i32(n), burn: i32(n), frozen: i32(n), stun: i32(n), down: i32(n), bless: f64(n * 5), blessT: i32(n), chill: f64(n), soak: f64(n), iced: f64(n), lastHit: i32(n),
    arch: u8(n), ai: u8(n), aiT: i32(n), target: new Int16Array(n), lockX: f64(n), lockY: f64(n), seenT: new Int16Array(n).fill(-1), seenX: f64(n), seenY: f64(n),
    holding: new Int16Array(n).fill(-1), grabHp: f64(n), heldBy: new Int16Array(n).fill(-1),
    slamX: f64(n), slamY: f64(n), slamBy: new Int16Array(n * SLAMS).fill(-1), slamAt: i32(n * SLAMS),
    dmgMult: f64(n).fill(1), speedMult: f64(n).fill(1), downed: u8(n), burnSrc: new Int16Array(n).fill(-1), lastEl: u8(n), lastDX: f64(n), lastDY: f64(n), lastMix: u8(n), lastKind: u8(n), grp: new Int8Array(n).fill(-1),
    root: i32(n),
  };
}
/** Numbers a kept aim takes (Seats.bufAim): dx, dy, x, y, body. */
export const AIM_AT = 5;
function seats(n: number): Seats {
  return {
    active: u8(n), runes: f64(n * N_EL), queue: u8(n * QUEUE_MAX), queueLen: u8(n), prevButtons: new Uint16Array(n),
    aimX: f64(n), aimY: f64(n), phase: u8(n), timer: i32(n), castId: u8(n), castQueue: u8(n * QUEUE_MAX), castLen: u8(n),
    areaHeld: i32(n), holdX: f64(n), holdY: f64(n), dragged: u8(n), weaponArm: u8(n), chanTicks: i32(n), chanTimer: i32(n), chanEndX: f64(n), chanEndY: f64(n), chargeT: i32(n), castCharge: f64(n), bufCharge: f64(n), bufAim: f64(n * AIM_AT), castAim: f64(n * AIM_AT), bufCast: u8(n), bufTicks: i32(n), bufHand: u8(n), cancelAt: i32(n),
    ward: u8(WEARERS * WARD_SLOTS), wardEls: u8(WEARERS * WARD_SLOTS * N_EL), wardHp: f64(WEARERS * WARD_SLOTS), wardMax: f64(WEARERS * WARD_SLOTS), wardBy: new Int16Array(WEARERS * WARD_SLOTS).fill(-1), lifeHp: f64(WEARERS), wearer: new Int16Array(ALLY_WEARERS).fill(-1), auraEls: u8(WEARERS * AURA_SLOTS * N_EL), aura: i32(WEARERS * AURA_SLOTS), auraBy: new Int16Array(WEARERS * AURA_SLOTS).fill(-1), wand: u8(n),
    weapon: u8(n), weaponEls: u8(n * N_EL), weaponUses: i32(n), motes: u8(n), drySigil: i32(n), conc: f64(n), bindCool: i32(n * MAX_BIND), bindHeld: u8(n), useDebt: f64(n), owe: u8(n * QUEUE_MAX), fought: i32(n), noBlink: i32(n),
    guard: u8(n), guardHp: f64(n), guardT: i32(n), guardCharge: f64(n), handT: i32(n), blowT: i32(n), blowK: u8(n), blowQ: f64(n), bowShot: i32(n), wandBorn: i32(n),
    guardEls: u8(n * N_EL), guardCd: i32(n), retreatT: i32(n), dashT: i32(n), linkTo: new Int16Array(n).fill(-1), linkT: i32(n),
    specT: i32(n), hopT: i32(n), hopCd: i32(n), used: u8(n), tide: u8(n), tideT: i32(n),
  };
}
function missiles(n: number): Missiles {
  return {
    alive: u8(n), x: f64(n), y: f64(n), vx: f64(n), vy: f64(n), life: i32(n), owner: new Int16Array(n), els: u8(n * N_EL),
    scale: f64(n), r: f64(n), type: u8(n), pierce: u8(n), look: u8(n), lastHit: new Int16Array(n),
    flags: u16(n), mod: u8(n), wait: u8(n), tx: f64(n), ty: f64(n), arcR: f64(n), arcL: f64(n),
  };
}
function zones(n: number): Zones {
  return {
    type: u8(n), x: f64(n), y: f64(n), r: f64(n), life: i32(n), timer: i32(n), owner: new Int16Array(n), els: u8(n * N_EL), scale: f64(n),
    flags: u16(n), mod: u8(n), look: u8(n),
  };
}

export const newRally = (): Rally => ({ rally: i32(MAX_SEATS), rallyBy: new Int8Array(MAX_SEATS).fill(-1), rallyCd: i32(MAX_SEATS) });
/** Survive's Rally state, or null anywhere else. */
export const rallyOf = (w: World): Rally | null => w.run;
/** The three fights at the toll gate (lengths.ts): where the one now stands, the one before (its number and ticks), and each seat's count. */
export interface Lengths { state: Int32Array; last: Int32Array; seats: Float64Array }
export const newSinks = (): Sinks => ({
  lain: i32(MAX_SEATS), falls: u8(MAX_SEATS), out: u8(MAX_SEATS), depth: f64(MAX_SEATS), calm: i32(MAX_SEATS), idle: i32(MAX_SEATS),
});
/** The state of the downed where healing gets them up (sink.ts), or null anywhere else. */
export const sinkOf = (w: World): Sinks | null => w.battery ?? w.flame ?? w.wilds;
/** Is wizard i below zero, and can still be healed back up? */
export const sinking = (w: World, i: number): boolean => w.bodies.downed[i] === 1 && sinkOf(w)?.out[i] === 0;
/** May healing pick wizard i: up, or sinking? */
export const mendable = (w: World, i: number): boolean => !w.bodies.downed[i] || sinking(w, i);

/** Body i's max health without what a Life ward adds: what stuns, chill and "badly hurt" are measured against. */
export const normalHp = (w: World, i: number): number => w.bodies.maxHp[i] - lifeHpOf(w, i);
/** The health the Life in body i's wards adds to its max. */
export const lifeHpOf = (w: World, i: number): number => { const at = wearPlace(w, i); return at < 0 ? 0 : w.seats.lifeHp[at]; };

/** Where body i's wards and buffs are kept: its seat, or MAX_SEATS on for an allied fighter who wears any; -1 for everybody else. */
export function wearPlace(w: World, i: number): number {
  if (i < MAX_SEATS) return i;
  const at = w.seats.wearer; // (asked for every enemy, too, many times a tick)
  for (let n = 0; n < ALLY_WEARERS; n++) if (at[n] === i) return MAX_SEATS + n;
  return -1;
}
/** The index of the `p`th of `per` things worn at a place: a seat's at `place + p * MAX_SEATS`, and all the allies' after all the seats'. */
export const wornAt = (place: number, p: number, per: number): number =>
  place < MAX_SEATS ? place + p * MAX_SEATS : MAX_SEATS * per + place - MAX_SEATS + p * ALLY_WEARERS;
/** The body that wears the thing at index `k` (-1: an ally's place that is free). */
export const wearerAt = (w: World, k: number, per: number): number =>
  k < MAX_SEATS * per ? k % MAX_SEATS : w.seats.wearer[(k - MAX_SEATS * per) % ALLY_WEARERS];
/** The bodies that may wear something: every seat, then the allied fighters who do. */
export function wearers(w: World): number[] {
  const out: number[] = [];
  for (let i = 0; i < MAX_SEATS; i++) out.push(i);
  for (const i of w.seats.wearer) if (i >= 0) out.push(i);
  return out;
}
/** Those of them who are in the match just now, for whoever draws or sounds what they wear. */
export const wearersAbout = (w: World): number[] => wearers(w).filter((i) => w.bodies.kind[i] && (i >= MAX_SEATS || inSeat(w, i)));
/** Is body i an allied fighter, who can be warded and buffed: one who strikes, and can be hurt? Whoever only stands, lies or walks along is not. why: design/2026-12-29-ward-the-soldiers-beside-you */
export function fightsBeside(w: World, i: number): boolean {
  if (w.bodies.kind[i] !== KIND.ally || w.bodies.hp[i] <= 0) return false;
  const a = ARCHETYPES[w.bodies.arch[i]];
  return a.damage > 0 && !a.passive && !a.apart && !a.shrugs;
}
/** Is body i Yrsa, who holds the king at the way out? Nothing hurts her, yet a ward and Haste help her at it (oath-king.ts); no other buff does. why: design/2026-12-29-ward-the-captain-who-holds-him */
export const holdsKing = (w: World, i: number): boolean => !!w.oath && w.bodies.kind[i] === KIND.ally && w.bodies.arch[i] === ARCH.yrsa;
/** Gives an allied fighter a place for what it wears; its own if it has one. False: they are all taken. */
export function takePlace(w: World, i: number): boolean {
  if (wearPlace(w, i) >= 0) return true;
  const at = w.seats.wearer.indexOf(-1);
  if (at >= 0) w.seats.wearer[at] = i;
  return at >= 0;
}
/** Frees an ally's place and ends all that is worn there. */
export function leavePlace(w: World, i: number): void {
  const s = w.seats, at = i < MAX_SEATS ? -1 : wearPlace(w, i);
  if (at < 0) return;
  for (let p = 0; p < WARD_SLOTS; p++) s.ward[wornAt(at, p, WARD_SLOTS)] = WARD.none;
  for (let p = 0; p < AURA_SLOTS; p++) s.aura[wornAt(at, p, AURA_SLOTS)] = 0;
  w.bodies.maxHp[i] -= s.lifeHp[at]; s.lifeHp[at] = 0;
  w.bodies.hp[i] = Math.min(w.bodies.hp[i], w.bodies.maxHp[i]);
  s.wearer[at - MAX_SEATS] = -1;
}

/** Survive's state for a new world (modes.ts). */
export function newRun(): Run {
  const n = MAX_SEATS;
  return {
    state: i32(6), stacks: u8(n * N_PU), maxBonus: f64(n * N_EL), choose: u8(n), chosen: u8(n * 3),
    offer: u8(N_ALTARS), offerEl: u8(N_ALTARS), ax: f64(N_ALTARS), ay: f64(N_ALTARS),
    picked: new Int8Array(n).fill(-1), stand: i32(n), standOn: new Int8Array(n).fill(-1),
    log: u8(n * PICK_LOG), logEl: u8(n * PICK_LOG), logN: u8(n),
    charm: i32(n),
    ...newRally(),
    echoOn: u8(n), echoAt: i32(n * ECHO_Q), echoQ: u8(n * ECHO_Q * QUEUE_MAX), echoLen: u8(n * ECHO_Q), echoCast: u8(n * ECHO_Q), echoDrag: u8(n * ECHO_Q), echoCharge: f64(n * ECHO_Q),
    echoFace: f64(n * ECHO_LAG), echoEndX: f64(n), echoEndY: f64(n),
  };
}

/** The owner of rock in the wall pool that belongs to no one (the battery gate's fire curtain): it never times out or breaks. */
export const TERRAIN = -2;
/** The owner of a hedge that nobody cast (thorns.ts). It doesn't time out, but it breaks and burns. */
export const WILD = -3;

/**
 * The survive arena's static rock (48 x 34 u), as segments, in zones from the middle out (the map is
 * game/content/maps/world/Survive.ldtkl; these are its free Rock entities):
 *
 *   the keep     a walled courtyard (17 x 12 u) round the altar plaza, its corners cut, with a
 *                3.6 u door on each axis: the place to hold, and four doors to watch or wall shut.
 *                Two pillars inside screen the plaza from the west and east doors.
 *   causeways    west and east, a 4.4 u wide walled lane, 7 u long, from the gate to the keep's door:
 *                a long, narrow approach to fight down (a wave spray or a rock fills it).
 *   gates        six V-shaped funnels at the far edges (west, east, and two each north and south),
 *                each with its portal at the back: enemies leave them by a 2.8-3 u mouth, 12-15 u
 *                from the keep, so a wave arrives over several seconds.
 *   the field    the ring of open ground between the keep and the gates: screens in front of the
 *                north and south doors and an L of cover in each corner (archer cover, ricochet angles).
 *
 * It is the room's terrain (world.terrain), so however much of it there is, the players' walls have their own pool.
 */
export const SURVIVE_ROCK: readonly Seg[] = ROOMS.survive.rock;
/** Where survive's portals open: at the back of each gate funnel. */
export const SURVIVE_GATES: readonly (readonly [number, number])[] = ROOMS.survive.portals;

/** Element `id` at its usual full size: runes, or for Shield old rune units (concMax converts), or for Sigil Bindings. */
export const fullRunes = (id: number): number =>
  id === EL.shield ? CASTING.concMax / CASTING.concPerRune : id === EL.sigil ? CASTING.bindings : RUNES.max[elementName(id)];
/**
 * What seat `i` has of element `id` (1..KEYED_EL; in fullRunes' units, 0 = locked): the mode's (Survive's weak start and
 * power-ups, a defence's Fire), else the party's, else the config's; then what a cheat gave or took, up to runeCap, and what an item worn adds.
 * `usual`: without the cheat.
 */
export function runesOf(w: World, i: number, id: number, usual = false): number {
  if (isRival(w, i)) return RIVAL[w.rivals!.tier[i]].pools[id - 1];
  const base = w.mode.runeMax ? w.mode.runeMax(w, i, id) : w.party ? w.party.pools[id - 1] : fullRunes(id);
  const driving = !!w.battery && w.battery.drive[i] >= 0; // a driver holds the defence's runes, not their own
  const cheat = w.cheats.runes[i * N_EL + id - 1], more = (w.mode.runeGift?.(w, i, id) ?? 0) + (driving ? 0 : itemRunes(w, i, id));
  if (!cheat || usual || driving) return base + more;
  return Math.max(0, Math.min(Math.max(base, fullRunes(id)), base + cheat)) + more;
}
/** The most a cheat can give seat `i` of element `id`: its full size and what an item adds, or what the game gives when that is more. */
export const runeCap = (w: World, i: number, id: number): number => Math.max(fullRunes(id) + itemRunes(w, i, id), runesOf(w, i, id, true));
/** Max runes of element `id` for seat `i`. */
export const runeMax = (w: World, i: number, id: number): number =>
  id > KEYED_EL || id === EL.shield || id === EL.sigil ? 0 : runesOf(w, i, id); // Ice has no pool (made from Water's and Cold's); Shield and Sigil are styles (concMax, bindMax)
/** The most Concentration seat `i` can hold (0: Shield is locked). */
export const concMax = (w: World, i: number): number => runesOf(w, i, EL.shield) * CASTING.concPerRune;
/** How many Bindings seat `i` has (0: Sigil is locked). */
export const bindMax = (w: World, i: number): number => Math.max(0, Math.min(MAX_BIND, Math.floor(runesOf(w, i, EL.sigil))));
/** A seat's power-up stacks (0 outside survive). */
export const stackOf = (w: World, i: number, pu: number): number => (w.run && i >= 0 && i < MAX_SEATS ? w.run.stacks[i * N_PU + pu] : 0);
/** True when device `k` binds no Sigil rune: a turret of a seat with Clockwork. Dismissing or recalling it gives none back. */
export const freeDevice = (w: World, k: number): boolean =>
  !!w.run && w.devices.type[k] === DEVICE.turret && stackOf(w, w.devices.owner[k], PU.clockwork) > 0;
/** Lingering: how many times as long what `src` places or leaves lingering lasts (1 without it; an enemy's spells never). */
export const lingerLife = (w: World, src: number): number => (stackOf(w, src, PU.lingering) ? PERKS.lingerLife : 1) * oiled(w, src);
/** Lingering: how many times as wide what `src` places or leaves lingering is. */
export const lingerSize = (w: World, src: number): number => (stackOf(w, src, PU.lingering) ? PERKS.lingerSize : 1);
/** Seat `i`'s total regen R, runes per second shared among its pools: the mode's (Survive's Wellspring, a defence's well), else the config's, less for whoever is tired. */
export const regenOf = (w: World, i: number): number => isRival(w, i) ? RIVAL[w.rivals!.tier[i]].regen : (w.mode.regen?.(w, i) ?? RUNES.regen) * tiredRegen(w, i);

/**
 * The shared regen budget: seat `i`'s runes per second into element `id`, given `full`, a bitmask (1 << id) of the pools
 * that are full. R is shared equally among the pools that aren't full, and an empty one (under a whole rune: nothing to
 * cast with) takes RUNES.emptyShare shares. A small pool refills as fast as a big one (a 1-rune pool never waits on an
 * empty 5-rune one), and none of R is lost to full pools. Opening and Siphon multiply the result.
 */
export function regenRate(w: World, i: number, id: number, full: number): number {
  if (full & (1 << id) || runeMax(w, i, id) <= 0) return 0;
  const wt = (e: number): number => (full & (1 << e) || runeMax(w, i, e) <= 0 ? 0 : w.seats.runes[i * N_EL + e - 1] < 1 ? RUNES.emptyShare : 1);
  let total = 0;
  for (let e = 1; e <= KEYED_EL; e++) total += wt(e);
  return total > 0 ? (regenOf(w, i) * wt(id)) / total : 0;
}

/** How many runes of `id` seat i's queue still waits for (ghost runes: queued, not paid). While any is owed, all of the regen goes there (runeRate). */
export function runesOwed(w: World, i: number, id: number): number {
  const s = w.seats;
  let n = 0;
  for (let k = 0; k < s.queueLen[i]; k++) {
    const q = s.queue[i * QUEUE_MAX + k], o = s.owe[i * QUEUE_MAX + k];
    if (o) n += slotHolds(q, o, id, false);
  }
  return n;
}

/** What the place seat i stands in adds to its regen of `id` (runes a second, before Opening): 0 nearly everywhere. */
export const runeFeed = (w: World, i: number, id: number): number => (runeMax(w, i, id) <= 0 ? 0 : w.mode.feeds?.(w, i, id) ?? 0);

/**
 * Seat i's regen into element `id` this tick (runes a second, before Opening): while a queued ghost rune is owed, all of R
 * goes to what's owed, shared by what each owes; otherwise the shared budget (regenRate).
 */
export function runeRate(w: World, i: number, id: number, full: number): number {
  let total = 0;
  for (let e = 1; e <= KEYED_EL; e++) total += runesOwed(w, i, e);
  const fed = full & (1 << id) ? 0 : runeFeed(w, i, id);
  if (!total) return regenRate(w, i, id, full) * itemRegen(w, i, id) + fed;
  return (id <= KEYED_EL ? (regenOf(w, i) * runesOwed(w, i, id) * itemRegen(w, i, id)) / total : 0) + fed;
}

/**
 * A new world of `opts.room` under `mode`: the core pools, then the mode's own, the seats, then the mode's layout.
 * Callers use createWorld (create.ts), which picks the room's mode; this half lives here because the pools do.
 */
export function createWorldWith(mode: Mode, seed: number, players: number, opts: WorldOpts = {}): World {
  const room = opts.room ?? 'sanctum', def = ROOMS[room], dims = ROOM_DIMS[room], cells = dims.gw * dims.gh;
  const [ww, wh, snap] = navWindow(dims), win = mode.navRoom ? [dims.gw, dims.gh, snap] : [ww, wh, snap], winCells = win[0] * win[1];
  const w: World = {
    dims, def, terrain: terrainOf(def, mode.wades), mode, starts: def.starts,
    clock: new Uint32Array([0, seed >>> 0]), rng: createRng(seed),
    bodies: bodies(MAX_BODIES), seats: seats(MAX_SEATS), missiles: missiles(MAX_MISSILES), zones: zones(MAX_ZONES),
    surf: { kind: u8(cells), life: i32(cells), heat: u8(cells), wear: u16(mode.wades ? cells : 0) }, live: liveCells(cells),
    walls: {
      type: u8(MAX_WALLS), x1: f64(MAX_WALLS), y1: f64(MAX_WALLS), x2: f64(MAX_WALLS), y2: f64(MAX_WALLS), hp: f64(MAX_WALLS), maxHp: f64(MAX_WALLS),
      owner: new Int16Array(MAX_WALLS), els: u8(MAX_WALLS * N_EL), born: i32(MAX_WALLS), charge: f64(MAX_WALLS), bit: i32(MAX_WALLS),
    },
    waves: {
      alive: u8(MAX_WAVES), x: f64(MAX_WAVES), y: f64(MAX_WAVES), dx: f64(MAX_WAVES), dy: f64(MAX_WAVES), half: f64(MAX_WAVES), travelled: f64(MAX_WAVES),
      owner: new Int16Array(MAX_WAVES), els: u8(MAX_WAVES * N_EL), hit: u8(MAX_WAVES * MAX_BODIES),
      scale: f64(MAX_WAVES), range: f64(MAX_WAVES),
    },
    enc: {
      state: i32(4), px: f64(MAX_PORTALS), py: f64(MAX_PORTALS), arch: u8(MAX_PORTALS),
      left: i32(MAX_PORTALS), next: i32(MAX_PORTALS), total: i32(MAX_PORTALS),
    },
    dir: newDirector(), blazes: newBlazes(), lights: newLights(),
    nav: { win: Int32Array.from(win), origin: i32(MAX_SEATS * 2), blocked: u8(MAX_SEATS * winCells), field: i32(MAX_SEATS * winCells), timer: i32(1) },
    devices: {
      type: u8(MAX_DEVICES), x: f64(MAX_DEVICES), y: f64(MAX_DEVICES), x2: f64(MAX_DEVICES), y2: f64(MAX_DEVICES), owner: new Int16Array(MAX_DEVICES),
      els: u8(MAX_DEVICES * N_EL), timer: i32(MAX_DEVICES), life: i32(MAX_DEVICES), charges: u8(MAX_DEVICES), phase: f64(MAX_DEVICES),
      heal: u8(MAX_DEVICES), look: u8(MAX_DEVICES), born: i32(MAX_DEVICES), chan: i32(MAX_DEVICES),
    },
    run: null, battery: null, yard: null, inf: null, ambush: null, road: null, guide: null, gate: null, garden: null, drum: null, bout: null, flame: null, wilds: null, hurls: null, shades: null, gang: null, twist: null, rivals: null, made: null, post: null, straw: null, mine: null, piece: null, lengths: null, trip: null, folk: null, pack: null, items: null, night: null, tired: null, moment: null, ice: null, lamp: null, floes: null, rafts: null, quarry: null, basin: null, yardFire: null, carry: null, ox: null, furrow: null, yoke: null, stag: null, lake: null, landlord: null, sledge: null, klass: null, sun: null, buckets: null, deer: null, wolves: null, watch: null, carter: null, doors: null, oath: null, bell: null, wagons: null, bend: null, runners: null, mainGate: null, harbor: null, chase: null, talk: null, magic: null, trades: null, gear: null, ring: null, court: null, home: null, day: null, teach: null, party: mode.campaign ? newParty(opts.party) : null,
    cheats: { flags: u8(MAX_SEATS), runes: new Int8Array(MAX_SEATS * N_EL) },
    weather: newWeather(),
    events: [], order: [],
  };
  mode.state?.(w, opts);
  for (let i = 0; i < Math.min(players, MAX_SEATS); i++) joinSeat(w, i);
  mode.setup(w, opts);
  if (opts.checkpoint) mode.checkpoints?.find((c) => c.id === opts.checkpoint)?.apply(w);
  if (opts.cheats) {
    // last: what the room itself unlocks as it is made would undo runes taken away
    w.cheats.flags.set(opts.cheats.flags); w.cheats.runes.set(opts.cheats.runes);
    for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) fillSeat(w, i);
  }
  if (opts.party) mode.bring?.(w, opts.party);
  return w;
}

const newWeather = (): Weather => ({
  owner: new Int8Array(MAX_SKIES).fill(-1), left: i32(MAX_SKIES), runes: f64(MAX_SKIES * N_EL), clear: u8(MAX_SKIES), hold: i32(MAX_SEATS),
  fall: u8(MAX_FALLS), fallX: f64(MAX_FALLS), fallY: f64(MAX_FALLS), fallT: i32(MAX_FALLS), fallBy: new Int8Array(MAX_FALLS), fallEls: u8(MAX_FALLS * N_EL),
  jumped: u8(MAX_BODIES), due: f64(2), slow: f64(1), held: i32(1), still: u8(1), was: u16(MAX_SEATS), waits: i32(MAX_SEATS * MAX_WAITS * WAIT), waitN: u8(MAX_SEATS),
});

/** A player takes seat `i`: its wizard appears at the seat's start spot (w.starts) with full rune pools. */
export function joinSeat(w: World, i: number): void {
  if (w.seats.active[i]) return;
  w.seats.active[i] = 1;
  w.seats.fought[i] = 0;
  w.seats.used[i] = 0; // whoever takes the seat is new to every cast
  spawnBody(w, i, KIND.wizard, TEAM.players, w.starts[i][0], w.starts[i][1], w.mode.wizardHp?.(w, i) ?? BODY.wizardHp, BODY.wizardRadius);
  fillSeat(w, i);
}

/** Seat `i`'s runes and Concentration, all full. */
export function fillSeat(w: World, i: number): void {
  for (let e = 1; e <= N_EL; e++) w.seats.runes[i * N_EL + e - 1] = runeMax(w, i, e);
  w.seats.conc[i] = concMax(w, i); w.seats.noBlink[i] = 0;
}

/** Puts a body in `slot` (or the first free slot from MAX_SEATS on, if slot < 0). Returns the slot or -1. */
export function spawnBody(w: World, slot: number, kind: number, team: number, x: number, y: number, hp: number, r: number): number {
  const b = w.bodies;
  let i = slot;
  if (i < 0) { for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (b.kind[j] === KIND.none) { i = j; break; } }
  if (i < 0) return -1;
  leavePlace(w, i); // (whoever had the slot before)
  b.kind[i] = kind; b.team[i] = team; b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
  b.r[i] = r; b.hp[i] = b.maxHp[i] = hp; b.face[i] = 0;
  if (i < MAX_SEATS) w.seats.lifeHp[i] = 0; // (a ward still on them adds its share again at the next tick)
  b.wet[i] = b.burn[i] = b.frozen[i] = b.stun[i] = b.down[i] = b.blessT[i] = 0; b.bless.fill(0, i * 5, i * 5 + 5); b.chill[i] = b.iced[i] = 0; b.lastHit[i] = 0;
  b.arch[i] = 0; b.ai[i] = 0; b.aiT[i] = 0; b.target[i] = -1; b.seenT[i] = -1; b.holding[i] = -1; b.heldBy[i] = -1; b.grabHp[i] = 0; b.slamBy.fill(-1, i * SLAMS, (i + 1) * SLAMS); b.slamAt.fill(0, i * SLAMS, (i + 1) * SLAMS);
  b.dmgMult[i] = 1; b.speedMult[i] = 1; b.downed[i] = 0; b.root[i] = 0; b.grp[i] = -1;
  for (let g = 0; g < w.dir.body.length; g++) if (w.dir.body[g] === i) w.dir.body[g] = -1; // a director's order named the slot's last body
  w.mode.onSpawn?.(w, i); // a reused slot drops what the mode knew of its last body (a yard tag, a battery lane)
  return i;
}

/** Has body `by`'s sweeping blow that began at tick `at` hit body t yet? */
export function sweptBy(w: World, t: number, by: number, at: number): boolean {
  const b = w.bodies;
  for (let k = t * SLAMS; k < (t + 1) * SLAMS; k++) if (b.slamBy[k] === by && b.slamAt[k] === at) return true;
  return false;
}
/** It hits it now, and won't again. Several can sweep over one body at once, so the oldest gives way. */
export function sweep(w: World, t: number, by: number, at: number): void {
  const b = w.bodies;
  let k = t * SLAMS;
  for (let j = k; j < (t + 1) * SLAMS; j++) if (b.slamBy[j] < 0 || (b.slamBy[k] >= 0 && b.slamAt[j] < b.slamAt[k])) k = j;
  b.slamBy[k] = by; b.slamAt[k] = at;
}

/** Is terrain segment k a blocking prop's footprint? The client draws the prop there, not a wall. */
export const isPropWall = (w: World, k: number): boolean => k >= w.def.rock.length && k < w.terrain.n;

/** The step the world is at, for whoever counts steps (the netcode): its own time, w.clock[0], stands still in a moment (moment.ts), and in part of the steps under the Stillness (weather.ts). */
export const tickOf = (w: World): number => w.clock[0] + (w.moment ? w.moment.n[HELD] : 0) + w.weather.held[0];
/** Is body i an enemy wizard, who casts from a seat that nobody plays (rivals.ts)? */
export const isRival = (w: World, i: number): boolean => !!w.rivals && i >= 0 && i < MAX_SEATS && w.bodies.kind[i] === KIND.enemy;
/** Does somebody cast from seat i: a player, or an enemy wizard? */
export const inSeat = (w: World, i: number): boolean => w.seats.active[i] === 1 || isRival(w, i);
/** The first body slot an enemy can be in: in a fight with enemy wizards, the seats' too. */
export const firstFoe = (w: World): number => (w.rivals ? 0 : MAX_SEATS);
/** Is body i no part of any fight (Archetype.apart)? */
export const isApart = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.ally && !!ARCHETYPES[w.bodies.arch[i]].apart;
/** Is body i a wizard inside a hop's safe window: no blow, bolt or shove can hit them. */
export const hopSafe = (w: World, i: number): boolean => i < MAX_SEATS && w.seats.hopCd[i] > T(ARMS.hopGap);

/** Is body slot i somebody a spell, a floor or an aura can meet: a wizard, a dummy, an enemy, an ally? Whoever is apart isn't; what is in the way counts them too (inWay). */
export const alive = (w: World, i: number): boolean => w.bodies.kind[i] !== KIND.none && !isApart(w, i);
/** Is body slot i in use at all: what bodies bump into and a blade meets. */
export const inWay = (w: World, i: number): boolean => w.bodies.kind[i] !== KIND.none;

/** Is a weapon led by `el` one that takes runes through the blade: the Flame sword and the maul while FRONT.arms is on (and the spear, the bow and the whip with FRONT.gear 3), the sword alone with ?sword=1? */
export const takesRunes = (w: World, el: number): boolean => (el === EL.fire && !!w.mode.swordTrial) || (!!FRONT.arms && (el === EL.fire || el === EL.earth || (FRONT.gear >= 3 && (el === EL.cold || el === EL.ice || el === EL.lightning))));
/** FRONT.any while its weapons are on (FRONT.arms): do any runes go through them (1), and shape the blow (2)? */
export const anyRunes = (): number => (FRONT.arms ? FRONT.any : 0);
/** Does seat i hold one? */
export const trialArm = (w: World, i: number): boolean => w.seats.weapon[i] > 0 && w.seats.weaponUses[i] > 0 && takesRunes(w, w.seats.weapon[i]);

/** With FRONT.gear the sword and the Bulwark are things you carry, which hold no Binding and no spell wears away or sends off: is the weapon seat i holds one, and the guard? */
export const carriedArm = (w: World, i: number): boolean => FRONT.gear > 0 && trialArm(w, i);
export const carriedGuard = (w: World, i: number): boolean => FRONT.gear > 1 && (w.seats.guard[i] === GUARD.bulwark || (FRONT.gear >= 3 && w.seats.guard[i] === GUARD.prism));

/** Does seat i shape its spells: it holds the plain blade conjured with spell shaping unlocked (Mode.shaping)? */
export const shapes = (w: World, i: number): boolean => w.seats.wand[i] === 1 && w.seats.weapon[i] === EL.sigil && w.seats.weaponUses[i] > 0;

/** Seat i's conjured weapon is gone (spent or disrupted): drop the blade and its wand mark together, so no Binding is left holding it. */
export function loseWeapon(w: World, i: number): void {
  w.seats.weapon[i] = 0; w.seats.wand[i] = 0; w.seats.linkTo[i] = -1;
}

/** Every typed array in the world, in a fixed order. Snapshot, restore and hash all walk this list (and the floor, which they add sparsely: surf-state.ts). */
export function buffers(w: World): ArrayBufferView[] {
  const out: ArrayBufferView[] = [w.clock, w.rng];
  const pools: object[] = [w.bodies, w.seats, w.missiles, w.zones, w.walls, w.waves, w.devices, w.enc, w.dir, w.blazes, w.lights, w.nav];
  const own = w.mode.pools?.(w); // only a world of that mode has them, so the other rooms keep their layout (and hash) exactly
  if (own) pools.push(...own);
  if (w.party) pools.push(w.party); // a campaign area only, likewise
  pools.push(w.cheats, w.weather);
  for (let i = 0; i < pools.length; i++) for (const k of fieldsOf(w, i, pools[i])) out.push((pools[i] as Record<string, ArrayBufferView>)[k]);
  return out;
}
/** Sorted by name, so the order never depends on how a pool object was built. Kept, because sorting for every snapshot was about a tenth of the time of a page online: a pool gets no fields once it is made, though its arrays may be swapped. */
function fieldsOf(w: World, i: number, pool: object): string[] {
  if (w.order[i]?.pool !== pool) w.order[i] = { pool, names: Object.keys(pool).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)) };
  return w.order[i].names;
}
