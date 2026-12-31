import { MAX_SEATS, WARD } from './world';

/**
 * One player's input for one tick. This record is the only thing that reaches the sim from
 * outside, and the only thing lockstep netcode will send. Every field is an integer, so it
 * encodes into a fixed 9 bytes and two peers can never read it differently.
 */
export interface PlayerInput {
  /** Held buttons, a BTN bitmask. Casts fire on the press edge (see step.ts). */
  buttons: number;
  /** Up to two element presses this tick, in order: element ids 1–9 (rules BASE order + 1), 0 = none; or a WARD_CLICK, BIND_CLICK, BUFF_CLICK, MERCHANT_CLICK or CAMP_PRESS. */
  press0: number;
  press1: number;
  /** Walk direction, -127..127 per axis (length is clamped to 127 in the sim). */
  moveX: number;
  moveY: number;
  /** Aim point relative to the wizard, in 1/32 world units. */
  aimX: number;
  aimY: number;
}

export const BTN = {
  force: 1 << 0,
  area: 1 << 1,
  self: 1 << 2,
  weapon: 1 << 3,
  clear: 1 << 4,
  /** A new player joins this seat (local co-op: any gamepad button). Part of the input so every peer joins on the same tick. */
  join: 1 << 5,
  /** Use what's in front of you: step up to a defence, or step away from it. */
  use: 1 << 6,
  /** This tick carries a cheat (cheats.ts): the high byte says which and for whom, the presses and the aim its details. */
  cheat: 1 << 7,
  /** Shift + Space with runes queued: held, the weather turns (weather.ts); tapped, it is Self. It has the cheats' high byte, so a tick with a cheat can't carry it: it is held on as it was (cheats.ts). */
  world: 1 << 8,
} as const;
/**
 * A click on one of your wards on the HUD, in place of two runes: press0 is one of these and press1 the other wizard's seat + 1,
 * and MAX_SEATS more for stone armour (wardClickOn).
 * `held`: the ward you keep up on them (or on yourself); `worn`: the one they keep up on you.
 * Past both, press1 is a soldier's place (world.ts wearPlace), and the click ends what you keep on him: `held` the ward, `worn` the stone armour (allyClick).
 */
export const WARD_CLICK = { held: 14, worn: 15 } as const;
/** What a WARD_CLICK's press1 - 1 says: the other wizard's seat, and whether it is their stone armour. */
export const wardClickOn = (seat: number, stone: boolean): number => seat + (stone ? MAX_SEATS : 0);
/** The WARD_CLICK, and its press1 - 1, that ends what you keep on the allied fighter at this place. The four bits of press1 are what holds ALLY_WEARERS to 7. */
export const allyClick = (place: number, stone: boolean): [kind: number, on: number] => [stone ? WARD_CLICK.worn : WARD_CLICK.held, MAX_SEATS + place];
/** The kind of ward a WARD_CLICK on a wizard means. */
export const wardClickKind = (i: PlayerInput): number => (i.press1 > MAX_SEATS ? WARD.stone : WARD.ward);
/** A click on one of your Bindings' rings on the HUD: press0 is this and press1 its place among the things they hold + 1 (structures.ts bindingsHeld). */
export const BIND_CLICK = 10;
/** A click on a buff you wear, yours or a friend's: press0 is this and press1 its place on you + 1 (auras.ts aurasOn). */
export const BUFF_CLICK = 11;
/** Among the BUFF_CLICKs, a click on the tide stone (tide.ts): past every buff a wizard can wear. */
export const TIDE_CLICK = 14;
/** The camp key, or a click on the camp's panel, in place of two runes: press0 is this and press1 what it says (night-camp.ts CAMP_SAY). */
export const CAMP_PRESS = 12;
/** A click on one of the merchant's wares (merchant.ts), in place of two runes: press0 is this and press1 the ware's number + 1. */
export const MERCHANT_CLICK = 13;
/** The buttons a player holds, without a cheat and its byte: what a guess at their next input may repeat. */
export const heldButtons = (buttons: number): number => buttons & (buttons & BTN.cheat ? BTN.cheat - 1 : BTN.cheat - 1 | BTN.world);

export const INPUT_BYTES = 9;
export const AIM_UNIT = 1 / 32;

export const NO_INPUT: PlayerInput = Object.freeze({ buttons: 0, press0: 0, press1: 0, moveX: 0, moveY: 0, aimX: 0, aimY: 0 });

const clampInt = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));

/** Rounds and clamps every field into its encoded range. Controllers call this before handing input over. */
export function quantize(i: PlayerInput): PlayerInput {
  return {
    buttons: clampInt(i.buttons, 0, 0xffff),
    press0: clampInt(i.press0, 0, 15),
    press1: clampInt(i.press1, 0, 15),
    moveX: clampInt(i.moveX, -127, 127),
    moveY: clampInt(i.moveY, -127, 127),
    aimX: clampInt(i.aimX, -32768, 32767),
    aimY: clampInt(i.aimY, -32768, 32767),
  };
}

export function encodeInput(i: PlayerInput, view: DataView, offset: number): void {
  view.setUint16(offset, i.buttons, true);
  view.setUint8(offset + 2, (i.press0 & 15) | ((i.press1 & 15) << 4));
  view.setInt8(offset + 3, i.moveX);
  view.setInt8(offset + 4, i.moveY);
  view.setInt16(offset + 5, i.aimX, true);
  view.setInt16(offset + 7, i.aimY, true);
}

export function decodeInput(view: DataView, offset: number): PlayerInput {
  const presses = view.getUint8(offset + 2);
  return {
    buttons: view.getUint16(offset, true),
    press0: presses & 15,
    press1: presses >>> 4,
    moveX: view.getInt8(offset + 3),
    moveY: view.getInt8(offset + 4),
    aimX: view.getInt16(offset + 5, true),
    aimY: view.getInt16(offset + 7, true),
  };
}
