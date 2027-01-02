/**
 * The painted HUD at the bottom of the view, a small block with no frame: the rune keyboard, over it what you keep up and what is on you
 * (the Bindings, the wards, the buffs), beside it what you wear, and on its other side your health and Concentration as numbers. Their
 * bars and the runes you have queued are at your wizard (self-marks.ts). Astra's pieces (public/hud) laid out in a fixed box of base px (a 1080p screen's) that is scaled as a
 * whole, so it keeps its shape from a small window to 4K. It is DOM, not canvas: each piece is an image the browser keeps on the GPU, the
 * HUD writes a style only when its value changed, so a frame with nothing happening costs a handful of comparisons and no layout.
 * why: code/2026-12-21-painted-hud-dom, design/2026-12-29-the-screen-round-your-wizard
 */
import type { Cover } from './edge-marks-core';
import { ARCHETYPES, FLAME_PHASE, FS, KEYED_EL, KIND, LEAD_PHASE, N_EL, CASTING, STRUCT, T, WEST_LEAD, bindMax, bindingBack, blinkLocked, elementId, flameFought, flameOn, freeBindings, fullMask, goesOff, jewelOf, leadPhase, opened, poolCap, runeFeed, runeRate, runesOwed, wallShut, type World, firstFoe } from '@wizard-sim/sim';
import type { Element } from '@wizard-sim/rules';
import { BindingRings } from './binding-rings';
import { CapView, capClasses, regenSigns } from './hud-cap';
import { ensureHudStyle, el as mk } from './hud-style';
import { KEY_ROWS, runeKeys } from './rune-keys';
import { NUMBERS, VitalNumbers } from './vital-numbers';
import { WardChips } from './ward-chips';
import { WornChips } from './worn-chips';
import type { HudCore, PaintInfo } from './hud-core';
import { styleCap } from './hud-core';
import { GEAR, GearChips } from './gear-chips';

/** A rune key's size (base px), the air between two, and how far the lower row is shifted. */
const CAP_W = 76, CAP_H = 72, GAP = 6, STAG = Math.round(CAP_W / 3);
/** The rune keyboard: its corner, what its caps are drawn at, and its size as drawn. */
const KEYS = { x: 14, y: 64, k: 0.95 }, KEYS_W = (5 * CAP_W + 4 * GAP + STAG) * KEYS.k, KEYS_H = (2 * CAP_H + GAP) * KEYS.k;
/** The box the HUD is laid out in (base px). */
const ROOT_W = 584, ROOT_H = Math.round(KEYS.y + KEYS_H + 16);
/** The row over the keys (its chips' top), and what it may take of the width. */
const ROW = { x: KEYS.x - 4, y: 8, w: ROOT_W - 2 * KEYS.x };
/** Right of the keys: the sockets of what you wear, and under them those of what you carry to use once. They keep their places, whatever you have. */
const WORN = { x: KEYS.x + KEYS_W + 36, y: KEYS.y + 6 }, BELT = { x: WORN.x, y: WORN.y + 72 };
/** Left of the keys: your health's number beside the upper row and Concentration's beside the lower. */
const NUMS = { x: KEYS.x - 14 - NUMBERS.w, y: KEYS.y + 20 };
/** Left of the numbers: the weapons and the off hand you chose, where you carry any. */
const ARMS = { x: NUMS.x - 12 - GEAR.w, y: NUMS.y - 8 };
/** The width of the HUD's wide pieces' own px (a prompt's, a device's bar) and what those are drawn at on a 1080p screen. */
const WIDE = 1130, KIT = 1080 * 0.25 / 243;
/** The box's share of the window: `KIT` px for each of a 1080p screen's, the wide pieces at most this share of its width, and never below the least. */
const SHARE_W = 0.94, MIN_SCALE = 0.5;
/** Where the one-time rebind tip is remembered, and how long it shows (seconds of game time). */
const TIP_KEY = 'wizard-sim.tip-rebind', TIP_SECONDS = 9;
/** s after the shield fight's wall stands shut before the tip: that moment is the wall's. */
const TIP_AFTER = 3;
const shieldStory = (w: World): boolean => flameOn(w) && (flameFought(w) || (w.flame!.state[FS.phase] === FLAME_PHASE.done && wallShut(w) < T(TIP_AFTER)));
/** A click that opens the rebind screen: let go within this (ms) and this near (CSS px) of where it went down. */
const CLICK_MS = 300, CLICK_PX = 8;
/** An enemy this near your wizard (u) is engaged: no click opens anything. */
const ENGAGED = 24;
/** s your wizard has to have stood still. */
const STILL = 0.2;
const ELEMENT_BY_ID = (id: number): Element => ELS[id - 1];
const ELS: Element[] = ['water', 'life', 'shield', 'cold', 'lightning', 'arcane', 'sigil', 'fire', 'earth', 'ice', 'steam'];

const place = (e: HTMLElement, x: number, y: number, w?: number, h?: number): HTMLElement => {
  e.style.left = `${x}px`; e.style.top = `${y}px`;
  if (w) e.style.width = `${w}px`;
  if (h) e.style.height = `${h}px`;
  return e;
};

/** Seat i's Sigils as a pool of runes: the free Bindings with the share of the next one's way back, and how many could be free with what is held now. */
export function sigilPool(w: World, i: number): { v: number; limit: number } {
  const free = freeBindings(w, i), back = bindingBack(w, i), coming = back < Infinity;
  return { v: free + (coming ? Math.max(0, Math.min(0.99, 1 - back / T(CASTING.bindCooldown))) : 0), limit: free + (coming ? 1 : 0) };
}
/** The Sigil key's classes (hud-cap.ts): a rune key's; one queued with none free glows while the next comes back. */
export function sigilClasses(w: World, i: number, { v, limit }: { v: number; limit: number }, queued: boolean): string {
  return capClasses(v, limit, bindMax(w, i), 0) + (queued && v < 1 && limit >= 1 ? ' want' : '');
}

/** Where the HUD lies on the view (CSS px), and what the wide pieces about it are drawn at. */
export interface HudBox { x: number; y: number; w: number; h: number; k: number }

export class PaintedHud {
  readonly root = mk('div', 'ph');
  private caps = new Map<string, CapView>();
  /** The wards you hold and wear and the buffs on you, over the keys. */
  readonly wards = new WardChips();
  /** The Bindings' rings, over the keys. */
  readonly bindings = new BindingRings();
  /** What you wear, beside the keys. */
  readonly worn = new WornChips();
  /** The weapons you carry, left of the numbers. */
  readonly gear = new GearChips();
  private readonly numbers = new VitalNumbers();
  private shown = false; private openOn = false;
  private keysVer = -1;
  /** Where the pointer lies on the view with no button down (CSS px in the window). */
  private pointer: [number, number] | null = null;
  /** The box on the window (CSS px), as last placed. */
  private box: HudBox = { x: 0, y: 0, w: 0, h: 0, k: 1 };
  /** Where the wards' row starts (base px): after the Bindings. */
  private wardsX = ROW.x;
  /** Cap centres by layout and key map (capCentre). */
  private centres = new Map<string, { x: number; y: number }>();
  /** The sim time of the last frame shown (-1 while hidden). */
  private lastT = -1;
  /** Opens the rebind screen (set by the page that owns the menu). */
  onRebind: (() => void) | null = null;
  /** Opens the choice of weapons. */
  onGear: (() => void) | null = null;
  /** The 3D view's canvas, which gets the pointer over the HUD unless a panel lies there. */
  field: HTMLElement | null = null;
  /** True while another screen (the Esc menu, the report) is up: the keyboard's click is theirs then. */
  blocked: (() => boolean) | null = null;
  private readonly hint = mk('div', 'hint', 'Click to rearrange runes');
  private readonly toast = mk('div', 'toast', 'Tip: click the rune keyboard to rearrange your runes');
  private tipLies: Cover | null = null;
  private hintOn = false; private toastUntil = 0; private mode: PaintInfo['mode'] = 'none';
  /** The world and seat last shown, for what a click may do and which runes are yours. */
  private world: World | null = null;
  private seat = 0;
  private at = { x: 0, y: 0, t: 0 };
  private readonly lacks = new Set<Element>();
  private press: { x: number; y: number; ms: number } | null = null;

  /** `host`: the element the 3D view lives in (it must be positioned). */
  constructor(host: HTMLElement) {
    ensureHudStyle();
    const r = this.root;
    r.style.cssText = `position:absolute;left:0;bottom:0;width:${ROOT_W}px;height:${ROOT_H}px;transform-origin:0 100%;pointer-events:none;user-select:none;z-index:4;display:none;`;
    const board = place(mk('div', 'a'), KEYS.x, KEYS.y); board.style.cssText += `;transform:scale(${KEYS.k});transform-origin:0 0`; r.append(board);
    // the rune keyboard: Q W E R T over A S D F G, the lower row shifted a third of a key right
    KEY_ROWS.forEach((keys, rowN) => {
      keys.forEach((letter, col) => {
        const c = new CapView();
        place(c.root, col * (CAP_W + GAP) + (rowN ? STAG : 0), rowN * (CAP_H + GAP));
        this.caps.set(letter, c);
        board.append(c.root);
      });
    });
    place(this.bindings.root, ROW.x, ROW.y); place(this.wards.root, ROW.x, ROW.y); place(this.worn.root, WORN.x, WORN.y); place(this.worn.belt, BELT.x, BELT.y); place(this.numbers.root, NUMS.x, NUMS.y); place(this.gear.root, ARMS.x, ARMS.y);
    r.append(this.bindings.root, this.wards.root, this.worn.root, this.worn.belt, this.numbers.root, this.gear.root);
    r.append(this.hint, this.toast);
    for (const e of [this.hint, this.toast]) { place(e, KEYS.x + KEYS_W / 2, ROW.y - 40); e.style.transform = 'translateX(-50%)'; }
    host.append(r);
    addEventListener('pointermove', (e) => this.hover(e), { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { this.pointer = null; this.worn.hover(0); this.gear.hover(-1); });
    // the press goes on to the game (it walks): only its quick release opens the screen
    addEventListener('pointerdown', (e) => this.down(e), true);
    addEventListener('pointerup', (e) => this.up(e), true);
    // a key or a second button during the press: it was not a click on the keyboard
    addEventListener('keydown', () => { this.press = null; }, true);
    addEventListener('pointermove', (e) => { if (e.buttons & ~1) this.press = null; }, true);
    addEventListener('contextmenu', (e) => { if (this.overKeys(e)) e.preventDefault(); }, true);
  }

  /** The pointer in base px from the box's corner. */
  private base(e: MouseEvent): [number, number] { const { x, y, w } = this.box, k = w / ROOT_W; return [(e.clientX - x) / k, (e.clientY - y) / k]; }

  /** Whether the pointer is over the rune keyboard. */
  private overKeys(e: MouseEvent): boolean {
    if (!this.shown || !this.onRebind || this.blocked?.()) return false;
    const [px, py] = this.base(e);
    return px >= KEYS.x && px <= KEYS.x + KEYS_W && py >= KEYS.y && py <= KEYS.y + KEYS_H;
  }

  private overGear(e: MouseEvent): boolean { return this.shown && !!this.onGear && !this.blocked?.() && this.gear.at(e.clientX, e.clientY) >= 0; }

  /** Whether nothing is cast or queued and no enemy is engaged (straw and vine knots are not). */
  private calm(): boolean {
    const w = this.world;
    if (!w || this.mode !== 'none') return false;
    const b = w.bodies, x = b.x[this.seat], y = b.y[this.seat];
    for (let i = firstFoe(w); i < b.kind.length; i++) {
      if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && !ARCHETYPES[b.arch[i]].passive && !w.battery?.raid[i] && !goesOff(w, i) && Math.hypot(b.x[i] - x, b.y[i] - y) < ENGAGED) return false;
    }
    return true;
  }

  /** Whether a click may rearrange runes now: calm, and your wizard standing still. */
  private quiet(): boolean { return this.lastT - this.at.t >= STILL && this.calm(); }

  /** Left presses on a ward's or buff's chip or a Binding's ring, for the game's own mouse (KeyboardMouse.hud): the wizard doesn't walk there. */
  readonly chipPress = {
    press: (e: PointerEvent): boolean => { const [chip, ring] = this.overChips(e), a = this.wards.press(chip), b = this.bindings.press(ring); return a || b; },
    release: (e: PointerEvent): void => { const [chip, ring] = this.overChips(e); this.wards.release(chip); this.bindings.release(ring); },
  };

  /** The ward or buff chip and the Binding's ring under the pointer, -1 for none; also -1 where a panel lies over the view. */
  private overChips(e: MouseEvent): [number, number] {
    if (!this.shown || this.blocked?.() || e.target !== this.field) return [-1, -1];
    const [px, py] = this.base(e);
    return [this.wards.at(px - this.wardsX, py - ROW.y), this.bindings.at(px - ROW.x, py - ROW.y)];
  }

  /** What of the worn and the carried lies under the pointer, which then says what it is (WornChips.over). */
  private overThing(): void { const p = this.pointer, k = p && this.shown && !this.blocked?.() ? this.worn.at(p[0], p[1]) : 0; this.worn.hover(k, this.lastT); if (k) this.worn.free = this.calm(); const g = p && this.shown && !this.blocked?.() ? this.gear.at(p[0], p[1]) : -1; this.gear.hover(g, this.lastT); if (g >= 0) this.gear.free = this.calm(); }
  /** A number key: a thing under the pointer is on it from now on, while it is calm. Otherwise the key uses what is on it, wherever you aim. */
  number(n: number): boolean { this.stillOver(); const moved = this.worn.number(n); if (moved) this.overThing(); return moved; }
  /** With the pointer lying still: whether a panel has come over the view, and whether it is calm. (No hit test, so no layout in a frame.) */
  private stillOver(): void {
    if (this.gear.pointed) { if (this.blocked?.()) this.gear.hover(-1); else this.gear.free = this.calm(); }
    if (!this.worn.pointed) return; if (this.blocked?.()) this.worn.hover(0); else this.worn.free = this.calm();
  }

  private hover(e: PointerEvent): void {
    const [chip, ring] = e.buttons === 0 ? this.overChips(e) : [-1, -1];
    this.wards.hover(chip); this.bindings.hover(ring);
    this.pointer = e.buttons === 0 && e.target === this.field ? [e.clientX, e.clientY] : null; this.overThing();
    const on = e.buttons === 0 && this.overKeys(e) && this.quiet();
    if (on !== this.hintOn) { this.hintOn = on; this.hint.classList.toggle('on', on); }
  }

  private down(e: PointerEvent): void {
    this.pointer = null; this.overThing();
    this.press = e.button === 0 && e.buttons === 1 && !e.shiftKey && (this.overKeys(e) || this.overGear(e)) && this.quiet() ? { x: e.clientX, y: e.clientY, ms: e.timeStamp } : null;
  }

  private up(e: PointerEvent): void {
    const p = this.press;
    this.press = null;
    if (e.buttons === 0 && e.target === this.field) { this.pointer = [e.clientX, e.clientY]; this.overThing(); }
    if (!p || e.button !== 0 || e.timeStamp - p.ms > CLICK_MS || Math.hypot(e.clientX - p.x, e.clientY - p.y) > CLICK_PX || !this.calm()) return;
    if (this.overGear(e)) { this.gear.hover(-1); this.onGear!(); return; }
    if (!this.overKeys(e)) return;
    this.hintOn = false; this.hint.classList.remove('on');
    this.onRebind!();
  }

  /** Whether your wizard had this rune when last shown (true before any has been). */
  has(element: Element): boolean { return !this.lacks.has(element); }

  /** Shows the one-time tip about rearranging runes (the first session; remembered in this browser). */
  private tip(t: number): void {
    if (this.toastUntil === 0) {
      let seen = true;
      try { seen = localStorage.getItem(TIP_KEY) !== null; localStorage.setItem(TIP_KEY, '1'); } catch { /* storage blocked: no tip */ }
      this.toastUntil = seen ? -1 : t + TIP_SECONDS;
      if (!seen) this.toast.classList.add('on');
    } else if (this.toastUntil > 0 && t > this.toastUntil) { this.toastUntil = -1; this.toast.classList.remove('on'); }
    if (this.toastUntil > 0) this.toast.classList.toggle('on', !this.gear.pointed); // (the weapon's words come up there)
  }

  /** Where the tip lies while it shows, CSS px in the view (measured once a size). */
  tipBox(): Cover | null {
    if (this.toastUntil <= 0) return null;
    if (!this.tipLies) { const r = this.toast.getBoundingClientRect(), o = this.root.parentElement!.getBoundingClientRect(); this.tipLies = { x0: r.left - o.left, y0: r.top - o.top, x1: r.right - o.left, y1: r.bottom - o.top }; }
    return this.tipLies;
  }

  /** Scales the box to the window; returns where it lies with the numbers left of it (CSS px), and `k`, what the wide pieces about it (a prompt, a device's bar) are drawn at. */
  resize(sw: number, sh: number): HudBox {
    const left = this.armed ? ARMS.x : NUMS.x, all = ROOT_W - left, upright = this.watched && sw < sh;
    const k = upright ? (sw * SHARE_W * KIT) / all : Math.max(MIN_SCALE, Math.min((sw * SHARE_W) / WIDE, (sh / 1080) * KIT)), s = k / KIT;
    const w = ROOT_W * s, h = (ROOT_H + this.under) * s, x = Math.round(sw / 2 - (upright ? left + all / 2 : KEYS.x + KEYS_W / 2) * s); // (the keyboard is what stands in the middle)
    this.root.style.transform = `translate(${x}px, ${-this.under * s}px) scale(${s})`;
    this.tipLies = null;
    this.box = { x, y: sh - h, w, h, k };
    return { ...this.box, x: x + left * s, w: w - left * s };
  }

  /** It is only watched, in a recording (src/recording/): no tip about rearranging runes, and on a screen held upright it takes the whole width. */
  watched = false;
  /** Base px kept free under the HUD for the bar of how rested you are (rest-bar.ts); it counts as part of the HUD's box. */
  under = 0;
  /** You carry weapons you chose: they count as part of the HUD's box. */
  armed = false;

  /** Where the HUD lies on the window (CSS px) and whether it shows. */
  get rect(): HudBox & { shown: boolean } { return { ...this.box, shown: this.shown }; }

  /** What the HUD covers now (CSS px): the numbers and the keys, and the row over them and what you wear and carry while there are any. */
  get covers(): Cover {
    const { x, y, w, h } = this.box, k = w / ROOT_W, row = this.bindings.width + this.wards.width;
    return { x0: x + (this.armed ? ARMS.x : NUMS.x) * k, y0: y + (row ? 0 : KEYS.y - ROW.y) * k, x1: x + (this.worn.any ? ROOT_W : Math.max(KEYS.x + KEYS_W, ROW.x + row) + KEYS.x) * k, y1: y + h };
  }

  /** The middle of element `id`'s cap on the window (CSS px), or null while the HUD is hidden. */
  capCentre(id: number): { x: number; y: number } | null {
    if (!this.shown) return null;
    const c = this.caps.get(runeKeys.keyOf(ELEMENT_BY_ID(id)));
    if (!c) return null;
    // cached per layout (resize or a rebind): reading the rect every frame would force a layout after the frame's style writes
    const key = `${this.box.x},${this.box.y},${this.box.w},${runeKeys.version}:${id}`;
    let p = this.centres.get(key);
    if (!p) { const b = c.root.getBoundingClientRect(); p = { x: b.left + b.width / 2, y: b.top + b.height / 2 }; if (this.centres.size > 64) this.centres.clear(); this.centres.set(key, p); }
    return p;
  }

  /** One frame: shows what the seat's world says. Writes only what changed. */
  update(w: World, t: number, core: HudCore): void {
    const info = core.info, i = core.seat;
    if (info.show !== this.shown) { this.shown = info.show; this.root.style.display = info.show ? '' : 'none'; }
    if (!info.show) { if (this.lastT >= 0) { this.lastT = -1; this.numbers.forget(); for (const c of this.caps.values()) c.forget(); } return; }
    const s = w.seats, b = w.bodies;
    this.world = w; this.seat = i;
    if (Math.hypot(b.x[i] - this.at.x, b.y[i] - this.at.y) > 0.01 || t < this.at.t) this.at = { x: b.x[i], y: b.y[i], t };
    this.lastT = t;
    const above = s.conc[i] > STRUCT.reserve;
    // the caps
    if (runeKeys.version !== this.keysVer) this.keysVer = runeKeys.version;
    const sigils = sigilPool(w, i);
    const full = fullMask(w, i), open = opened(w, i);
    if (open !== this.openOn) { this.openOn = open; this.root.classList.toggle('open', open); }
    const barred = blinkLocked(w, i);
    let runes = 0, waits = false;
    for (let e = 1; e <= KEYED_EL && !waits; e++) waits = runesOwed(w, i, e) > 0;
    for (const [letter, cap] of this.caps) {
      const element = runeKeys.elementAt(letter);
      if (!element) { cap.empty(letter); continue; }
      const id = elementId(element);
      cap.set(element, letter);
      const max = styleCap(w, i, id), locked = max <= 0, pool = element !== 'shield' && element !== 'sigil';
      const have = pool ? s.runes[i * N_EL + id - 1] : 0, limit = pool ? poolCap(w, i, id) : 0;
      let cls = '';
      if (locked) cls = 'locked';
      else {
        if (element === 'shield' && barred > 0) cls += ' barred';
        if (element === 'shield' ? above : element === 'sigil' && sigils.v >= 1) cls += ' lit';
        if (info.queue.includes(id)) cls += ' down';
        const dryK = t - core.dryAt[id] < 0.5;
        if (dryK && Math.floor(t * 8) % 2 === 0) cls += ' dry';
        if (t - core.spentAt[id] < 0.25) cls += ' spent';
        if (info.upkeep === id) cls += ' drain';
        const fresh = core.unlockAge(w, id, t);
        if (fresh >= 0 && fresh < 1.2) cls += ' fresh';
        if (pool) {
          const rate = runeRate(w, i, id, full);
          cls += capClasses(have, limit, Math.round(max), rate) + regenSigns(waits, runesOwed(w, i, id) > 0, rate, runeFeed(w, i, id));
        } else if (element === 'sigil') cls += sigilClasses(w, i, sigils, info.queue.includes(id));
      }
      cap.state(cls.trim());
      cap.jewel(jewelOf(w, i, id));
      if (locked) this.lacks.add(element); else this.lacks.delete(element);
      if (locked) continue;
      runes++;
      if (element === 'shield') { cap.noPool(); cap.bar(barred / T(Math.max(0.1, CASTING.blinkLockMax)), barred > 0 ? `No Blink ${Math.ceil(barred / 60)}` : ''); }
      else if (element === 'sigil') { cap.pool(max, sigils.v, sigils.limit); }
      else cap.pool(Math.round(max), have, limit);
    }
    this.stillOver(); this.bindings.update(w, i); this.worn.update(w, i, t); this.numbers.update(w, i, t); this.gear.update(w, i, t);
    const from = ROW.x + this.bindings.width;
    if (from !== this.wardsX) { this.wardsX = from; this.wards.root.style.left = `${from}px`; }
    this.wards.update(w, i, ROW.x + ROW.w - from, this.bindings.width > 0);
    this.mode = info.mode;
    if (this.hintOn && !this.quiet()) { this.hintOn = false; this.hint.classList.remove('on'); }
    if (!this.watched && runes > 2 && !shieldStory(w) && !(w.def.id === 'opening' && leadPhase(w, WEST_LEAD) !== LEAD_PHASE.there)) this.tip(t);   // with one or two there is nothing to rearrange yet; the flame room keeps its screen to the fire, and the opening to its story until its end
  }
}

export type { PaintInfo };
