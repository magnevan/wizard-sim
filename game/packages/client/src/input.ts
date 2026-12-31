/**
 * Keyboard and mouse -> PlayerInput, once per sim tick. Element presses are buffered in order
 * (no press is ever lost between ticks); held buttons are sampled. Gamepads are gamepad.ts.
 *
 * Bindings follow the skeleton and the Atlas: hold LMB to walk toward the cursor; RMB Force (hold to
 * channel or charge); Shift+LMB Place (drag to draw); Space Self; Shift+RMB Weapon (the burst on release, the ring aimed
 * at yourself); X Use; C make camp; 1 to 5 use what you carry to use once (belt.ts). A Place drag stays a Place until its button is released, whatever Shift does meanwhile, and pressing the
 * other button before letting go changes a Place to a Weapon cast or back;
 * element keys from rune-keys.ts (Q W E R / A S D F G by default, swappable in the menu); Esc clears the queue. With an empty queue Esc
 * opens the menu instead: menu.ts catches that press before it gets here (menu-nav.ts escAction).
 *
 * The aim is the body under the cursor, at its feet, or else the ground there (aimPoint). Walking, and casts whose shape is
 * drawn on the floor while you hold them (a burst, a wall, a turret), always go by the ground, but for one thing: a burst with
 * the cursor anywhere on your own wizard as drawn is on yourself, and so are a Place (never a wall) and a Self cast.
 * While you only walk or stand, nothing uses the aim but the way you face, and it is just that way (heading), which a friend's page can guess.
 */
import { aimWord, byArm, canPointAtTrap, carries, AIM_UNIT, BTN, CAST_ID, EL, CAMP_PRESS, CAMP_SAY, PHASE, POCKET_WORD, SHAPES, compile, elementId, possessed, quantize, queueOf, type PlayerInput, type World } from '@wizard-sim/sim';
import { belt, numberKey } from './belt';
import type { ViewCamera } from './game-view';
import { liftAtWorld } from './art/heights';
import { runeKeys } from './rune-keys';

/** ms a left press on the HUD may last and still be a click on it; held longer it is a walk. why: code/2026-12-24-a-held-press-is-a-walk */
const HUD_CLICK_MS = 300;
/** u past the edge of your own figure (and of the circle at your feet) that the cursor has to be before a burst held on yourself lets go of you. */
const GIVE = 0.15;
/** px the cursor may shift after a press and still count as held still: what slides under it is the view. */
const STILL = 4;

/** While you only walk or stand, the ways you can go and face: one every 2.8 degrees. */
const HEADINGS = 128;
/** How far out the aim is then, in aim units (4 u). */
const HEADING_AIM = 4 / AIM_UNIT;
/** Ticks after the last button was down that the aim still goes out as it is: the world this page sees is a few ticks behind its inputs (NetPlay.inputDelay, 8 at most), so a cast just let go of doesn't show in it yet. */
const AIM_LINGERS = 12;

/** The Flame sword trial's backpedal. Z too: Windows keeps Alt + Space (its window menu) and Alt + Shift (the keyboard layout) from a page. */
const BACK_KEYS = ['AltLeft', 'KeyZ'];

export class KeyboardMouse {
  private presses: number[] = [];
  private held = 0;
  /** Esc went down since the last sample: a tap shorter than a tick still clears the queue. */
  private tapClear = false;
  private walking = false;
  private backing = false;
  /** The Flame sword trial is on, as of the last sample. */
  private trial = false;
  /** Mouse buttons down that started on the game (PointerEvent.buttons bits: 1 LMB, 2 RMB). */
  private mouse = 0;
  /** Runes were queued as of the last sample. */
  private queued = false;
  /** What on the HUD takes a left press for itself, such as a ward's chip or a Binding's ring: `press` says whether it does, and then `release` is its too. */
  hud: { press(e: PointerEvent): boolean; release(e: PointerEvent): void } | null = null;
  private onHud = false;
  /** When the HUD took that press (event time, ms). */
  private hudSince = 0;
  /** A number key while the pointer is on something you carry: it goes on that key, and nothing is used. */
  number: ((n: number) => boolean) | null = null;
  /** The thing to use once whose key was pressed since the last tick (0: none). Said only by who carries it: the word takes the aim's place, which rooms without items don't know. */
  private thing = 0;
  /** Clicks on the HUD not sent yet: [WARD_CLICK kind, the other wizard's seat], [BUFF_CLICK, its place on you], [BIND_CLICK, its place among what you hold] or [MERCHANT_CLICK, the ware]; and the camp key, [CAMP_PRESS, -1]. A third number is 32 bits that go in the aim's place (sim night-camp.ts aimWord). */
  private hudClicks: [number, number, number?][] = [];
  private sx = 0;
  private sy = 0;
  /** Where the cursor was when a button last went down or up, until the next sample: a cast is aimed there, not where a quick hand has got to by the tick. */
  private clicked: [number, number] | null = null;
  /** They hold something to put down at a camp: a click puts it down, and the other button lets it go. */
  private placing = false;
  /** The buttons that are down went down for that. */
  private placed = false;
  /** They sit by a camp's fire: the cast button is a pad's way to say they are ready, never the mouse's. */
  private sitting = false;
  /** Use was tapped since the last tick: a tap between two ticks still counts. */
  private tapUse = false;
  /** Ticks since a button was last down. */
  private idle = 0;

  constructor(target: HTMLElement, private camera: ViewCamera) {
    addEventListener('keydown', (e) => {
      if (BACK_KEYS.includes(e.code)) this.backing = true;
      if (e.repeat) return;
      // the rune on this key (rune-keys.ts: the player may have swapped them)
      const el = /^Key[A-Z]$/.test(e.code) ? runeKeys.elementAt(e.code.slice(3)) : undefined;
      if (el) this.presses.push(elementId(el));
      if (el && this.trial && e.altKey) e.preventDefault(); // Alt + D and Alt + F are the browser's address bar and menu
      if (e.code === 'Escape') { this.held |= BTN.clear; this.tapClear = true; }
      if (e.code === 'Space') this.held |= e.shiftKey && this.queued ? BTN.world : BTN.self;
      if (e.code === 'KeyX') { this.held |= BTN.use; this.tapUse = true; }
      if (e.code === 'KeyC') this.hudClicks.push([CAMP_PRESS, -1]);
      // (a number typed into a panel's box, or a browser's own shortcut, uses nothing)
      const typed = e.ctrlKey || e.metaKey || e.altKey || !!(e.target as Partial<HTMLElement> | null)?.matches?.('input, textarea, select'), n = typed ? 0 : numberKey(e.code);
      if (n && !this.number?.(n)) this.thing = belt.at(n);
    });
    addEventListener('keyup', (e) => {
      if (BACK_KEYS.includes(e.code)) this.backing = false;
      if (e.code === 'Escape') this.held &= ~BTN.clear;
      if (e.code === 'Space') this.held &= ~(BTN.self | BTN.world);
      if (e.code === 'KeyX') this.held &= ~BTN.use;
    });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    target.addEventListener('pointermove', (e) => { this.sx = e.clientX; this.sy = e.clientY; });
    // A second button pressed while one is held fires no pointerdown, only a pointermove with new
    // buttons (a chord), so walking and casting at once go through the buttons mask.
    target.addEventListener('pointerdown', (e) => { this.sx = e.clientX; this.sy = e.clientY; this.sync(e); });
    addEventListener('pointermove', (e) => { if (this.mouse || this.deaf || this.onOver(e)) this.sync(e); });
    addEventListener('pointerup', (e) => this.sync(e));
    // (a cord half drawn is let go of, not set)
    addEventListener('blur', () => { this.backing = false; if (this.placing && this.mouse) this.tapClear = true; this.walking = false; this.held = 0; this.mouse = 0; this.onHud = false; });
  }

  /** What lies over the game and lets you walk all the same (the map). */
  private over: HTMLElement | null = null;
  /** Buttons pressed over it that aren't taken: they do nothing until let go, wherever the cursor is by then. */
  private deaf = 0;

  /** Over `el`, which covers the game, a held left button walks as it does on the game itself; no other press there is taken. */
  walkOver(el: HTMLElement): void {
    this.over = el;
    el.addEventListener('pointermove', (e) => { this.sx = e.clientX; this.sy = e.clientY; });
    el.addEventListener('pointerdown', (e) => { this.sx = e.clientX; this.sy = e.clientY; this.sync(e); });
  }
  private onOver(e: PointerEvent): boolean { return !!this.over?.contains(e.target as Node); }

  /** Let go of everything (the menu opened over the game): no button stays held, no walk, no queued press. */
  release(): void { this.clicked = null; this.backing = false; this.walking = false; this.held = 0; this.mouse = 0; this.onHud = false; this.presses.length = 0; this.hudClicks.length = 0; this.thing = 0; this.tapClear = false; this.tapUse = false; }

  /** A ward, a buff, a Binding or a merchant's ware on the HUD was clicked: it goes out with the next tick, ahead of any runes pressed. */
  clickHud(kind: number, n: number, word?: number): void { this.hudClicks.push([kind, n, word]); }

  /** Mouse buttons that went down or up since the last event. */
  private sync(e: PointerEvent): void {
    const over = this.onOver(e), all = e.buttons & 3;
    if (over) this.deaf |= all & ~this.mouse & (e.shiftKey || this.placing ? 3 : 2);
    this.deaf &= all;
    const now = all & ~this.deaf, down = now & ~this.mouse, up = this.mouse & ~now;
    this.mouse = now;
    if (down || up) this.clicked = [e.clientX, e.clientY];
    if (down) { this.pressX = e.clientX; this.pressY = e.clientY; }
    // With runes queued and one of Shift's two casts still held, pressing the other button changes to its cast. The first
    // one's button then does nothing when it goes up.
    if (down & 1) { this.onHud = !over && !!this.hud?.press(e); this.hudSince = e.timeStamp; }
    if (this.placing) { this.placed ||= !!down; if (down & 1 && !this.onHud) this.held |= BTN.force; if (down & 2) this.held |= BTN.clear; }
    else if (down & 1 && !this.onHud) {
      const swap = this.queued && (this.held & BTN.weapon) !== 0;
      if (e.shiftKey) { if (swap) this.held &= ~BTN.weapon; this.held |= BTN.area; this.placeFrom = null; } else this.walking = true;
    }
    if (down & 2 && !this.placing && !this.sitting) {
      this.onFloor = 0; this.onMe = null;   // a new press aims for itself, though the last cast is still winding up
      const swap = this.queued && (this.held & BTN.area) !== 0;
      if (swap) this.held &= ~BTN.area;
      this.held |= e.shiftKey || swap ? BTN.weapon : BTN.force;
    }
    if (up & 1 && this.onHud) { this.onHud = false; if (e.timeStamp - this.hudSince <= HUD_CLICK_MS) this.hud?.release(e); }
    else if (up & 1) { this.walking = false; this.held &= ~(this.placed ? BTN.area | BTN.force : BTN.area); }
    if (up & 2) this.held &= ~(BTN.force | BTN.weapon | (this.placed ? BTN.clear : 0));
    if (!now) this.placed = false;
  }

  /**
   * What the mouse is on now, on the map (sim u): the body under it at its feet, else the ground. For the ruler, each frame
   * it is on: it moves while the game stands still, and the input itself keeps only a heading once you stop casting.
   */
  pointAt(w: World, seat: number): [number, number] {
    const b = w.bodies, p = this.camera.screenToWorld(this.sx, this.sy, liftAtWorld(w.def, b.x[seat], b.y[seat]));
    const i = this.camera.bodyUnder(w, this.sx, this.sy, seat, false);
    return i >= 0 ? [b.x[i], b.y[i]] : [p.x, p.y];
  }

  /** The input for the next tick for the wizard in `seat`. */
  sample(w: World, seat: number): PlayerInput {
    this.queued = w.seats.queueLen[seat] > 0; this.trial = !!w.mode.swordTrial;
    const hold = !!w.night?.hold[seat];
    if (hold && !this.placing) this.walking = false;
    this.placing = hold; this.sitting = !!w.night?.sit[seat];
    if (this.onHud && performance.now() - this.hudSince > HUD_CLICK_MS) { this.onHud = false; this.walking = true; }
    const sx = this.sx, sy = this.sy;
    if (this.clicked) [this.sx, this.sy] = this.clicked;
    this.clicked = null;
    // the cursor is read at the height the wizard stands on, so aim and walking go where it points on the screen
    const p = this.camera.screenToWorld(this.sx, this.sy, liftAtWorld(w.def, w.bodies.x[seat], w.bodies.y[seat]));
    const dx = p.x - w.bodies.x[seat], dy = p.y - w.bodies.y[seat];
    const len = Math.hypot(dx, dy);
    const stride = w.mode.swordTrial && this.backing ? -102 : this.walking ? 127 : 0;
    const walk = stride && len > 0.3, aim = this.aimPoint(w, seat, p);
    if (this.thing && carries(w, seat, this.thing)) this.clickHud(CAMP_PRESS, CAMP_SAY.wear - 1, POCKET_WORD + this.thing);
    this.thing = 0;
    const click = this.hudClicks.shift();
    const buttons = this.held | (this.tapClear ? BTN.clear : 0) | (this.tapUse ? BTN.use : 0);
    // (a click may take something in hand to place, which shows in the world as late as a cast does)
    this.idle = buttons || click ? 0 : this.idle + 1;
    const press0 = click ? click[0] : this.presses.shift() ?? 0, press1 = click ? click[1] + 1 : this.presses.shift() ?? 0;
    // (a second press of Sigil or Shield dismisses what the cursor is on)
    const only = len > 0.3 && stride >= 0 && !press0 && this.idle > AIM_LINGERS && !this.placing && !aimInUse(w, seat);
    const go = only ? heading(dx, dy) : walk ? { x: dx / len, y: dy / len } : { x: 0, y: 0 };
    // you face the body the cursor is on, as with the exact aim; one you all but stand in gives no direction, the ground does
    const ax = aim.x - w.bodies.x[seat], ay = aim.y - w.bodies.y[seat], look = only && Math.hypot(ax, ay) > 0.3 ? heading(ax, ay) : go;
    const input = quantize({
      buttons, press0, press1,
      moveX: walk ? go.x * stride : 0,
      moveY: walk ? go.y * stride : 0,
      aimX: only ? look.x * HEADING_AIM : ax / AIM_UNIT,
      aimY: only ? look.y * HEADING_AIM : ay / AIM_UNIT,
      ...(click?.[2] === undefined ? {} : aimWord(click[2])),
    });
    this.tapClear = false; this.tapUse = false; this.sx = sx; this.sy = sy;
    return input;
  }

  /** From the ground under the cursor to the feet of the body a Place was pressed on (0, 0 on bare ground); null with no Place going. */
  private placeFrom: { x: number; y: number } | null = null;

  /** From your feet to where a Place pressed on yourself aims, and whether it is a wall; null for one pressed elsewhere. */
  private placeOnMe: { x: number; y: number; wall: boolean } | null = null;

  /** Is the held burst on yourself? null until its first aim settles that. */
  private onMe: boolean | null = null;
  /** The Self cast now being made was pressed on yourself. */
  private selfOnMe = false;
  /** Where the cursor was at the last press (px). */
  private pressX = 0;
  private pressY = 0;

  /** The button (BTN.weapon or BTN.force) of a burst or a turret aimed by the floor, from its press until it is cast; else 0. */
  private onFloor = 0;

  /**
   * Where the seat aims with `ground` under the cursor: at the feet of the body it is on, never its own. Otherwise the cursor would
   * mean the ground behind whoever it points at. why: design/2026-12-22-aim-at-the-body-under-the-cursor
   * A cast you size by its shape on the floor keeps to the ground, or the shape would jump as the cursor crosses somebody.
   * why: design/2026-12-23-floor-shapes-follow-the-floor
   * Your own figure, or the lotus you are in, is the exception: on any part of it a burst, a Place or a Self cast is on yourself. why: design/2026-12-24-on-yourself-is-your-whole-figure
   */
  private aimPoint(w: World, seat: number, ground: { x: number; y: number }): { x: number; y: number } {
    if (this.placing) return ground; // (a cord drawn past somebody doesn't jump to them)
    const s = w.seats, b = w.bodies, runes = s.queueLen[seat] > 0, me = { x: b.x[seat], y: b.y[seat] }, mine = !possessed(w, seat);
    /** u round where you stand that the sim counts as on yourself for a burst; none in a wall's defence, which has one blast. */
    const round = mine ? SHAPES.selfBurst : w.mode.possession?.open?.at;
    const shaping = !runes ? 0 : this.held & BTN.weapon ? BTN.weapon : this.held & BTN.force && compile(queueOf(w, seat), 'force').shape === 'turret' ? BTN.force : 0;
    if (shaping) this.onFloor = shaping;
    else if (this.onFloor && !castGoing(w, seat, this.onFloor)) this.onFloor = 0;
    if (this.onFloor !== BTN.weapon) this.onMe = null;
    /** The view may slide under a cursor nobody moves: what it was on at the press counts. */
    const still = Math.hypot(this.sx - this.pressX, this.sy - this.pressY) <= STILL, off = Math.hypot(ground.x - me.x, ground.y - me.y);
    // a Place with the cursor at your own feet is the ring round you, whoever is drawn in front of them
    const atFeet = runes && off <= SHAPES.selfAim;
    // a Place is settled where it is pressed: from there to where it lands it moves as the cursor does, so a wall drawn past a body doesn't jump to it
    const placing = ((this.held & BTN.area) !== 0 && (runes || this.placeFrom !== null)) || (this.placeFrom !== null && castGoing(w, seat, BTN.area));
    if (!placing) this.placeFrom = this.placeOnMe = null;
    else if (this.placeFrom) {
      const on = this.placeOnMe;
      if (on && still) {
        this.placeFrom = { x: me.x + on.x - ground.x, y: me.y + on.y - ground.y };
        return { x: me.x + on.x, y: me.y + on.y };
      }
      // one pressed on yourself stays there while the cursor is anywhere on you, and goes on from where it leaves you
      if (on && !on.wall && (off <= SHAPES.selfAim || this.camera.offBody(w, this.sx, this.sy, seat) <= 0)) {
        this.placeFrom = { x: me.x - ground.x, y: me.y - ground.y };
        return me;
      }
      return { x: ground.x + this.placeFrom.x, y: ground.y + this.placeFrom.y };
    }
    if (this.onFloor === BTN.weapon && round !== undefined) {
      const give = this.onMe ? GIVE : 0;
      if (this.onMe === null || !still) this.onMe = off <= round + give || this.camera.offBody(w, this.sx, this.sy, seat) <= give;
      // within the circle the sim counts as on yourself, the way the cursor is, so you go on facing it
      if (this.onMe && off > round) return { x: me.x + ((ground.x - me.x) / off) * round * 0.5, y: me.y + ((ground.y - me.y) / off) * round * 0.5 };
    }
    const wall = placing && runes && compile(queueOf(w, seat), 'place').form === EL.shield, floor = placing ? atFeet || wall : this.onFloor !== 0;
    // a Place and a Self cast are on yourself anywhere on your figure, but for whoever stands in front of it there
    const selfing = runes && (this.held & (BTN.self | BTN.world)) !== 0;
    // (the sim looks who a Self cast is for as its wind-up ends, with the queue long empty)
    if (!selfing && this.selfOnMe) {
      if (mine && (castComing(w, seat, BTN.self) || w.seats.prevButtons[seat] & BTN.world)) return me;   // (a tap of Shift + Space is Self only once it is let go)
      this.selfOnMe = false;
    }
    const own = runes && mine && !floor && (placing || selfing) && this.camera.offBody(w, this.sx, this.sy, seat) <= 0;
    const i = floor ? -1 : this.camera.bodyUnder(w, this.sx, this.sy, own ? -1 : seat, own);
    const at = i >= 0 && i !== seat ? { x: b.x[i], y: b.y[i] } : own ? me : ground;
    if (selfing) this.selfOnMe = at === me;
    if (placing) {
      this.placeFrom = { x: at.x - ground.x, y: at.y - ground.y };
      this.placeOnMe = mine && (at === me || atFeet) ? { x: at.x - me.x, y: at.y - me.y, wall } : null;
    }
    return at;
  }
}

/**
 * Walking (`stride` 127) or standing (0) towards (dx, dy) and nothing else: the nearest of HEADINGS ways, and the aim along
 * it. The exact cursor would shift a little every tick as the view catches up with you, and each shift is a wrong guess on
 * a friend's page. Everyone, this page too, plays the rounded one. why: code/2026-12-28-a-walk-is-a-heading
 */
function heading(dx: number, dy: number): { x: number; y: number } {
  const a = (Math.round((Math.atan2(dy, dx) / (2 * Math.PI)) * HEADINGS) / HEADINGS) * 2 * Math.PI;
  return { x: Math.cos(a), y: Math.sin(a) };
}

/** Does something the seat has under way go by its aim: a cast waiting, winding up or held, a hand or weapon move, a block, a Survive echo to come; or what they could take up by pointing at it (sim night-camp.ts), or a lake's arm that turns with it (lake.ts)? */
function aimInUse(w: World, seat: number): boolean {
  const s = w.seats, echoes = w.run?.echoAt, each = echoes ? echoes.length / s.active.length : 0;
  return s.phase[seat] !== PHASE.idle || !!s.bufCast[seat] || !!s.handT[seat] || !!s.blowT[seat] || !!s.guardT[seat] || !!s.specT[seat] || !!s.prevButtons[seat] || possessed(w, seat) || canPointAtTrap(w, seat) || byArm(w, seat)
    || (!!echoes && echoes.subarray(seat * each, (seat + 1) * each).some((t) => t > 0));
}

/** The casts each button's release can become: a Place or a burst on yourself is the ring. */
const CASTS: Record<number, readonly number[]> = {
  [BTN.area]: [CAST_ID.place, CAST_ID.area],
  [BTN.weapon]: [CAST_ID.conjure, CAST_ID.area],
  [BTN.force]: [CAST_ID.force],
  [BTN.self]: [CAST_ID.self],
  [BTN.world]: [CAST_ID.self],
};

/** Is `button`'s cast let go but not yet made: the button still down as the sim last saw it, waiting its turn, or winding up? */
function castGoing(w: World, seat: number, button: number): boolean {
  return (w.seats.prevButtons[seat] & button) !== 0 || castComing(w, seat, button);
}

/** Is `button`'s cast waiting its turn or winding up? */
function castComing(w: World, seat: number, button: number): boolean {
  const s = w.seats, casts = CASTS[button];
  return casts.includes(s.bufCast[seat]) || (s.phase[seat] === PHASE.windup && casts.includes(s.castId[seat]));
}
