/**
 * Gamepads -> PlayerInput (standard mapping), ported from the skeleton. The pure part (padStep)
 * turns two pad snapshots into one tick of input, so it is tested without a browser.
 *
 *   Left stick walk, right stick aim (the reticle sits in the stick's direction, further with more
 *   tilt; the last aim is kept when the stick is centred).
 *   A B X Y = Water Life Shield Cold. Hold LB for Lightning Arcane Sigil Fire (the keys' second row).
 *   Earth: LB + RB, or D-pad down.
 *   RT Force (hold to channel or charge). LT Place. RB Self. LB + RT Weapon. LB + LT, held, the weather. The ring (the burst aimed at yourself) has no
 *   pad gesture yet: the reticle never comes closer than AIM_MIN. Planned: the burst with the right stick centred.
 *   Pressing the left stick: Use. Pressing the right stick: make camp. D-pad up: the other weapon, where you carry two.
 *   Back clears the queue. Start (Options) opens the Esc menu (menu.ts).
 *   Any button but Start, freshly pressed on an unseated pad, joins the next free seat.
 */
import { toX, toY } from './iso-world';
import { AIM_UNIT, BTN, CAMP_PRESS, SAY_SWAP, elementId, quantize, type PlayerInput } from '@wizard-sim/sim';
import type { Element } from '@wizard-sim/rules';

export interface PadState { buttons: boolean[]; axes: number[] }

export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13 } as const;

const LAYER_1: Element[] = ['water', 'life', 'shield', 'cold'];
const LAYER_2: Element[] = ['lightning', 'arcane', 'sigil', 'fire'];
const MOVE_DEADZONE = 0.22, AIM_DEADZONE = 0.3;
/** Aim reticle distance: 2.5 u at a light tilt, about to the view's edge at full tilt. */
const AIM_MIN = 2.5, AIM_MAX = 14;

/** A stick pushed up means up on the screen, which is diagonal in the world. */
function screenStick([u, v]: [number, number]): [number, number] { return [toX(u, v), toY(u, v)]; }
function stick(axes: number[], i: number, dead: number): [number, number] {
  const x = axes[i] ?? 0, y = axes[i + 1] ?? 0, l = Math.hypot(x, y);
  if (l < dead) return [0, 0];
  const k = Math.min(1, (l - dead) / (1 - dead)) / l;
  return [x * k, y * k];
}

export interface PadMemory {
  prev: PadState;
  /** Aim offset from the wizard in world units, kept when the right stick is centred. */
  aimX: number; aimY: number;
  /** The cast LT began (BTN.area, or BTN.world with LB), kept until LT comes up, whatever LB does meanwhile; 0 while it is up. */
  lt?: number;
}

/** Pure: one tick of input from the previous and current pad snapshots. */
export function padStep(mem: PadMemory, cur: PadState): PlayerInput {
  const down = (b: number) => !!cur.buttons[b];
  const pressed = (b: number) => down(b) && !mem.prev.buttons[b];
  const layer = down(PAD.LB);
  const presses: number[] = [];
  [PAD.A, PAD.B, PAD.X, PAD.Y].forEach((b, i) => { if (pressed(b)) presses.push(elementId((layer ? LAYER_2 : LAYER_1)[i])); });
  if ((layer && pressed(PAD.RB)) || pressed(PAD.DOWN)) presses.push(elementId('earth'));

  let buttons = 0;
  if (down(PAD.RT)) buttons |= layer ? BTN.weapon : BTN.force;
  mem.lt = down(PAD.LT) ? mem.lt || (layer ? BTN.world : BTN.area) : 0;
  buttons |= mem.lt;
  if (down(PAD.RB) && !layer) buttons |= BTN.self;
  if (down(PAD.BACK)) buttons |= BTN.clear;
  if (down(10)) buttons |= BTN.use; // pressing the left stick

  const [rx, ry] = screenStick(stick(cur.axes, 2, AIM_DEADZONE));
  const tilt = Math.hypot(rx, ry);
  if (tilt > 0) { const d = AIM_MIN + (AIM_MAX - AIM_MIN) * Math.min(1, tilt) ** 2; mem.aimX = (rx / tilt) * d; mem.aimY = (ry / tilt) * d; }
  const [mx, my] = screenStick(stick(cur.axes, 0, MOVE_DEADZONE));
  const camp = pressed(11), swap = !camp && pressed(PAD.UP); // pressing the right stick, the D-pad up
  mem.prev = cur;
  return quantize({ buttons, ...(camp ? { press0: CAMP_PRESS, press1: 0 } : swap ? { press0: SAY_SWAP[0], press1: SAY_SWAP[1] + 1 } : { press0: presses[0] ?? 0, press1: presses[1] ?? 0 }), moveX: mx * 127, moveY: my * 127, aimX: mem.aimX / AIM_UNIT, aimY: mem.aimY / AIM_UNIT });
}

/** Snapshot navigator.getGamepads()[i] (null when unplugged). */
export function readPad(i: number): PadState | null {
  const g = navigator.getGamepads?.()[i];
  if (!g || !g.connected) return null;
  return { buttons: g.buttons.map((b) => b.pressed || b.value > 0.5), axes: [...g.axes] };
}

/**
 * Local co-op seats for gamepads. Keyboard and mouse is seat 0; pads take seats 1-3 in the order
 * they press a button. A pad's first tick in a seat sends BTN.join, which is what makes the sim
 * spawn its wizard (on the same tick for every peer, once this goes online).
 */
export class PadSeats {
  /** seat -> pad index */
  private padOf = new Map<number, number>();
  private mem = new Map<number, PadMemory>();
  private joining = new Set<number>();
  /** Unseated pads' last seen state: a join takes a fresh press, not a button still held from the menu. */
  private seen: (PadState | null)[] = [null, null, null, null];

  constructor(private readonly read: (i: number) => PadState | null = readPad) {}

  /** Call once per tick: seats a pad that pressed something (not Start: that's the menu), if a seat is free. */
  poll(activeSeats: (seat: number) => boolean): void {
    for (let pad = 0; pad < 4; pad++) {
      if ([...this.padOf.values()].includes(pad)) continue;
      const st = this.read(pad), prev = this.seen[pad];
      this.seen[pad] = st;
      if (!st || !st.buttons.some((on, b) => on && b !== PAD.START && !prev?.buttons[b])) continue;
      for (let seat = 1; seat < 4; seat++) {
        if (activeSeats(seat) || this.padOf.has(seat)) continue;
        this.padOf.set(seat, pad);
        this.mem.set(seat, { prev: st!, aimX: 3, aimY: 0 }); // the joining press doesn't also cast
        this.joining.add(seat);
        break;
      }
    }
  }

  has(seat: number): boolean { return this.padOf.has(seat); }

  /** Take every pad's current state as already seen (after the menu: its A press doesn't also cast, or join). */
  resync(): void {
    for (const [seat, pad] of this.padOf) { const m = this.mem.get(seat); if (m) m.prev = this.read(pad) ?? { buttons: [], axes: [] }; }
    for (let pad = 0; pad < 4; pad++) this.seen[pad] = this.read(pad);
  }
  /** The seat pad index `pad` plays, or -1 (the help panel opens for that seat). */
  seatOfPad(pad: number): number {
    for (const [seat, p] of this.padOf) if (p === pad) return seat;
    return -1;
  }

  sample(seat: number): PlayerInput | null {
    const pad = this.padOf.get(seat);
    if (pad === undefined) return null;
    const cur = this.read(pad) ?? { buttons: [], axes: [] };
    const input = padStep(this.mem.get(seat)!, cur);
    if (this.joining.delete(seat)) return { ...input, buttons: input.buttons | BTN.join };
    return input;
  }
}
