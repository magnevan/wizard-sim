/**
 * Keyboard and mouse -> PlayerInput, once per sim tick. Element presses are buffered in order
 * (no press is ever lost between ticks); held buttons are sampled. Gamepads are gamepad.ts.
 *
 * Bindings follow the skeleton and the Atlas: hold LMB to walk toward the cursor; RMB Force (hold to
 * channel or charge); Shift+LMB Place (drag to draw); Space Self; Shift+RMB Weapon (the burst on release, the ring aimed
 * at yourself); X Use. A Place drag stays a Place until its button is released, whatever Shift does meanwhile;
 * element keys from rune-keys.ts (Q W E R / A S D F G by default, swappable in the menu); Esc clears the queue. With an empty queue Esc
 * opens the menu instead: menu.ts catches that press before it gets here (menu-nav.ts escAction).
 */
import { AIM_UNIT, BTN, elementId, quantize, type PlayerInput, type World } from '@wizard-sim/sim';
import type { ViewCamera } from './game-view';
import { liftAtWorld } from './art/heights';
import { runeKeys } from './rune-keys';

export class KeyboardMouse {
  private presses: number[] = [];
  private held = 0;
  /** Esc went down since the last sample: a tap shorter than a tick still clears the queue. */
  private tapClear = false;
  private walking = false;
  /** Mouse buttons down that started on the game (PointerEvent.buttons bits: 1 LMB, 2 RMB). */
  private mouse = 0;
  private sx = 0;
  private sy = 0;
  /** Use was tapped since the last tick: a tap between two ticks still counts. */
  private tapUse = false;

  constructor(target: HTMLElement, private camera: ViewCamera) {
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      // the rune on this key (rune-keys.ts: the player may have swapped them)
      const el = /^Key[A-Z]$/.test(e.code) ? runeKeys.elementAt(e.code.slice(3)) : undefined;
      if (el) this.presses.push(elementId(el));
      if (e.code === 'Escape') { this.held |= BTN.clear; this.tapClear = true; }
      if (e.code === 'Space') this.held |= BTN.self;
      if (e.code === 'KeyX') { this.held |= BTN.use; this.tapUse = true; }
    });
    addEventListener('keyup', (e) => {
      if (e.code === 'Escape') this.held &= ~BTN.clear;
      if (e.code === 'Space') this.held &= ~BTN.self;
      if (e.code === 'KeyX') this.held &= ~BTN.use;
    });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    target.addEventListener('pointermove', (e) => { this.sx = e.clientX; this.sy = e.clientY; });
    // A second button pressed while one is held fires no pointerdown, only a pointermove with new
    // buttons (a chord), so walking and casting at once go through the buttons mask.
    target.addEventListener('pointerdown', (e) => { this.sx = e.clientX; this.sy = e.clientY; this.sync(e); });
    addEventListener('pointermove', (e) => { if (this.mouse) this.sync(e); });
    addEventListener('pointerup', (e) => this.sync(e));
    addEventListener('blur', () => { this.walking = false; this.held = 0; this.mouse = 0; });
  }

  /** Let go of everything (the menu opened over the game): no button stays held, no walk, no queued press. */
  release(): void { this.walking = false; this.held = 0; this.mouse = 0; this.presses.length = 0; this.tapClear = false; this.tapUse = false; }

  /** Mouse buttons that went down or up since the last event. */
  private sync(e: PointerEvent): void {
    const now = e.buttons & 3, down = now & ~this.mouse, up = this.mouse & ~now;
    this.mouse = now;
    if (down & 1) { if (e.shiftKey) this.held |= BTN.area; else this.walking = true; }
    if (down & 2) this.held |= e.shiftKey ? BTN.weapon : BTN.force;
    if (up & 1) { this.walking = false; this.held &= ~BTN.area; }
    if (up & 2) this.held &= ~(BTN.force | BTN.weapon);
  }

  /** The input for the next tick for the wizard in `seat`. */
  sample(w: World, seat: number): PlayerInput {
    // the cursor is read at the height the wizard stands on, so aim and walking go where it points on the screen
    const p = this.camera.screenToWorld(this.sx, this.sy, liftAtWorld(w.def, w.bodies.x[seat], w.bodies.y[seat]));
    const dx = p.x - w.bodies.x[seat], dy = p.y - w.bodies.y[seat];
    const len = Math.hypot(dx, dy);
    const walk = this.walking && len > 0.3;
    const input = quantize({
      buttons: this.held | (this.tapClear ? BTN.clear : 0) | (this.tapUse ? BTN.use : 0),
      press0: this.presses.shift() ?? 0,
      press1: this.presses.shift() ?? 0,
      moveX: walk ? (dx / len) * 127 : 0,
      moveY: walk ? (dy / len) * 127 : 0,
      aimX: dx / AIM_UNIT,
      aimY: dy / AIM_UNIT,
    });
    this.tapClear = false; this.tapUse = false;
    return input;
  }
}
