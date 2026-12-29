/**
 * The painted HUD at the bottom of the view: health and
 * Concentration on the left, the rune keyboard in the middle, the Bindings on the right, the spell's banner above.
 * Astra's pieces (public/hud) laid out in a fixed box of base px that is scaled as a whole, so it keeps its shape from a
 * small window to 4K. It is DOM, not canvas: each piece is an image the browser keeps on the GPU, the HUD writes a
 * style only when its value changed (a bar moves in 1/200 steps), so a frame with nothing happening costs a handful of
 * comparisons and no layout.
 * why: code/2026-12-21-painted-hud-dom
 */
import type { Cover } from './edge-marks-core';
import { ARCHETYPES, FLAME_PHASE, FS, KEYED_EL, KIND, LEAD_PHASE, MAX_SEATS, N_EL, SINK, STRUCT, T, WEST_LEAD, bindMax, concMax, elementId, flameFought, flameOn, freeBindings, fullMask, jewelOf, leadPhase, normalHp, opened, poolCap, runeFeed, runeRate, runesOwed, sigilReady, sinkOf, wallShut, type World } from '@wizard-sim/sim';
import type { Element } from '@wizard-sim/rules';
import * as X from './art/px';
import { BarDelta } from './bar-delta';
import { BindingRings } from './binding-rings';
import { CapView, capClasses, pop, regenSigns } from './hud-cap';
import { ensureHudStyle, el as mk, img } from './hud-style';
import { KEY_ROWS, runeKeys } from './rune-keys';
import { WARD_ROOM, WardChips } from './ward-chips';
import { WornChips } from './worn-chips';
import type { HudCore, PaintInfo } from './hud-core';
import { THEN, word } from './prompt-panel';
import { styleCap } from './hud-core';

/** The box the HUD is laid out in (base px) and where its parts sit in it. */
const ROOT_W = 1130, ROOT_H = 243;
const LEFT = { x: 0, y: 74, w: 310, h: 165 }, MAIN = { x: 270, y: 51, w: 580, h: 192 }, RIGHT = { x: 810, y: 84, w: 320, h: 155 };
const BANNER = { x: 370, y: 0 };
/** The wards' row, over the health panel and under the line a prompt ends on (hud-core.ts promptAt). why: code/2026-12-24-a-held-press-is-a-walk */
const WARDS = { x: LEFT.x + 22, y: LEFT.y - 20 };
/** The sockets of what you wear and of what you carry to use once, on the right panel's top edge: they keep their places, whatever you have. */
const WORN = { x: RIGHT.x + 34, y: RIGHT.y - 26 }, BELT = { x: RIGHT.x + 176, y: RIGHT.y - 26 };
/** The Bindings' rings, in the right panel. */
const RINGS = { x: RIGHT.x, y: RIGHT.y + 46, w: RIGHT.w, h: 70 };
/** The guard's chip: its place alone, and beside the wards, which then have only the room before it. */
const GUARD = { x: LEFT.x + 26, y: LEFT.y - 22, beside: { x: LEFT.x + 136, y: LEFT.y - 10 } };
const CAP_W = 76, CAP_H = 72, GAP = 6, STAG = Math.round(CAP_W / 3);
/** The box's share of the window: at most this fraction of its height and width, never below MIN_SCALE. */
const SHARE_H = 0.25, SHARE_W = 0.94, MIN_SCALE = 0.5;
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

/** A bar of the left panel: its trough, the damage chunk and heal lead behind its fill, a flash, an optional tick. */
class Bar {
  readonly root = mk('div', 'bar');
  private readonly fill: HTMLImageElement;
  private readonly chunk: HTMLImageElement;
  private readonly lead: HTMLImageElement;
  private readonly glow = mk('div', 'glow');
  private readonly d = new BarDelta();
  private q = [-1, -1, -1]; private fq = 0; private fs = 0;
  private low = false;
  tick: HTMLElement | null = null;
  private want: HTMLElement | null = null;
  /** `over`: laid over another bar, with no trough of its own. `debt`: such a bar, that grows from its right end to the left. */
  constructor(fillName: string, private readonly debt = false, over = debt) {
    this.fill = img(fillName, 'fill');
    this.chunk = img(fillName, 'fill chunk');
    this.lead = img(fillName, 'fill lead');
    for (const f of [this.fill, this.chunk, this.lead]) f.style.objectFit = 'fill';
    if (debt) this.root.classList.add('debt');
    this.root.append(over ? mk('div') : img('trough'), this.chunk, this.lead, this.fill, this.glow);
    (this.root.firstChild as HTMLElement).style.cssText += 'left:0;top:0;width:206px;height:26px';
  }
  /** Back to no animation (the HUD was hidden): the next `set` snaps. */
  reset(): void { this.d.forget(); this.q = [-1, -1, -1]; this.want?.classList.remove('on'); }
  /** `k` 0..1 now, `dt` seconds since the last call. */
  set(k: number, low: boolean, dt: number): void {
    const d = this.d;
    d.step(Math.max(0, Math.min(1, k)), dt);
    // Every frame: each write is skipped when what it draws hasn't changed. A slow gain lands on its target inside the step,
    // so "still moving?" can't say whether the bar on screen is out of date.
    this.clip(0, this.fill, d.fill); this.clip(1, this.chunk, d.chunk); this.clip(2, this.lead, d.lead);
    const f = Math.round(d.flash * 10), top = Math.max(d.chunk, d.lead, d.fill);
    if (f !== this.fq || (f > 0 && d.flashSign !== this.fs)) {
      this.fq = f; this.fs = d.flashSign;
      this.glow.style.opacity = String(f * 0.05);
      this.glow.style.background = (d.flashSign < 0) === this.debt ? '#ffffff' : '#ff6a5a'; // (less debt is the good news)
      this.glow.style.clipPath = this.cut(Math.round(top * 200));
    }
    if (low !== this.low) { this.low = low; this.root.classList.toggle('low', low); }
  }
  /** The clip that leaves q half-percents of the bar, from its own end. */
  private cut(q: number): string { const off = 100 - q / 2; return this.debt ? `inset(0 0 0 ${off}%)` : `inset(0 ${off}% 0 0)`; }
  private clip(n: number, e: HTMLElement, k: number): void {
    const q = Math.round(k * 200);
    if (q !== this.q[n]) { this.q[n] = q; e.style.clipPath = q >= 200 ? '' : this.cut(q); }
  }
  /** One flash over the stretch from share `from` to share `to`: what a refused cast was short of. */
  lack(from: number, to: number): void {
    if (!this.want) {
      const made = this.want = mk('div', 'want');
      made.addEventListener('animationend', () => made.classList.remove('on')); // or a HUD shown again would replay it
      this.root.append(made);
    }
    const e = this.want;
    e.style.left = `${4 + from * 198}px`; e.style.width = `${Math.max(2, (to - from) * 198)}px`;
    e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); // restarts the animation on a second refusal
  }
  /** The reserve tick at share k of the bar (moved, not re-made, when the bar's max changes). */
  addTick(k: number): void { if (!this.tick) { this.tick = mk('div', 'tick'); this.root.append(this.tick); } this.tick.style.left = `${4 + k * 198 - 1}px`; }
}

export class PaintedHud {
  readonly root = mk('div', 'ph');
  private caps = new Map<string, CapView>();
  private health = new Bar('fill-red');
  /** Health below zero (sim sink.ts), over the health bar's trough. */
  private debt = new Bar('fill-red', true); private out = false;
  /** The health a Life ward adds: a thick gold rim round the health bar while the ward is worn (faded once the extra is spent), and gold laid over the red as it fills. */
  private more = new Bar('fill-life', false, true); private rim = img('rim-life', 'rim-life'); private moreOn = false; private spent = false; private openOn = false;
  private conc = new Bar('fill-gold');
  private hpNum = mk('div', 'num'); private concNum = mk('div', 'num'); private tag = mk('div', 'lab');
  private banner = mk('div', 'banner');
  private refused = -1;
  private bannerTitle = mk('div', 'ttl'); private chan = mk('div', 'chan'); private chanFill = mk('s');
  /** The wards you hold and wear and the buffs on you, over the left panel. */
  readonly wards = new WardChips();
  /** The Bindings' rings, on the right panel. */
  readonly bindings = new BindingRings(RINGS.w, RINGS.h);
  /** What you wear, over the right panel. */
  readonly worn = new WornChips();
  /** Where the pointer lies on the view with no button down (CSS px in the window). */
  private pointer: [number, number] | null = null;
  private chip = mk('div', 'chip'); private chipFill = mk('s'); private chipIcon = img('shield');
  private shown = false; private bannerKey = ''; private ghosts: number[] = []; private chipQ = -1; private chipOn = false; private chipBeside = false; private bannerOn = false; private chanQ = -1;
  private keysVer = -1; private hpQ = ''; private concQ = ''; private seatTag = '';
  /** The box on the window (CSS px), as last placed. */
  private box = { x: 0, y: 0, w: 0, h: 0 };
  /** Cap centres by layout and key map (capCentre). */
  private centres = new Map<string, { x: number; y: number }>();
  /** The Concentration max the reserve tick was placed for. */
  private tickMax = 0;
  /** The sim time of the last frame shown (-1 while hidden), for the bars' time step. */
  private lastT = -1;
  /** Opens the rebind screen (set by the page that owns the menu). */
  onRebind: (() => void) | null = null;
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
  /** Where the wards' row starts (base px). */
  private readonly lacks = new Set<Element>();
  private press: { x: number; y: number; ms: number } | null = null;

  /** `host`: the element the 3D view lives in (it must be positioned). */
  constructor(host: HTMLElement) {
    ensureHudStyle();
    const r = this.root;
    r.style.cssText = `position:absolute;left:50%;bottom:0;width:${ROOT_W}px;height:${ROOT_H}px;transform-origin:50% 100%;pointer-events:none;user-select:none;z-index:4;display:none;`;
    // the frames
    const panel = (name: string, p: { x: number; y: number; w: number; h: number }) => { const i = img(name); place(i, p.x, p.y, p.w, p.h); r.append(i); };
    panel('panel-left', LEFT); panel('panel-right', RIGHT); panel('frame', MAIN);
    // left: health and Concentration
    // no labels: the icons and context say what each is. why: code/2026-12-21-painted-hud-dom
    const row = (icon: string, top: number, bar: Bar, num: HTMLElement) => {
      const ic = img(icon); place(ic, LEFT.x + 30, LEFT.y + top + 4, 32, 32);
      place(num, LEFT.x + 176, LEFT.y + top - 8, 100); num.style.textAlign = 'right';
      place(bar.root, LEFT.x + 70, LEFT.y + top + 10);
      r.append(ic, num, bar.root);
    };
    row('health', 36, this.health, this.hpNum);
    place(this.debt.root, LEFT.x + 70, LEFT.y + 46); r.append(this.debt.root);
    place(this.more.root, LEFT.x + 70, LEFT.y + 46); place(this.rim, LEFT.x + 60, LEFT.y + 42, 228, 34); r.append(this.more.root, this.rim);
    this.more.root.style.display = this.rim.style.display = 'none';
    this.rim.onanimationend = () => this.rim.classList.remove('new'); // (or a HUD shown again would replay it)
    row('shield', 92, this.conc, this.concNum);
    this.tag.style.cssText += ';left:262px;top:96px;font-size:13px;letter-spacing:1px;display:none';
    // the rune keyboard: Q W E R T over A S D F G, the lower row shifted a third of a key right
    KEY_ROWS.forEach((keys, rowN) => {
      keys.forEach((letter, col) => {
        const c = new CapView();
        const rowW = 5 * CAP_W + 4 * GAP + STAG, x0 = MAIN.x + Math.round((MAIN.w - rowW) / 2);
        place(c.root, x0 + col * (CAP_W + GAP) + (rowN ? STAG : 0), MAIN.y + 21 + rowN * (CAP_H + GAP));
        this.caps.set(letter, c);
        r.append(c.root);
      });
    });
    // right: the Bindings
    place(this.bindings.root, RINGS.x, RINGS.y, RINGS.w, RINGS.h); // no title: the rings say what they are
    r.append(this.bindings.root);
    // the banner over the keyboard
    const bn = this.banner;
    place(bn, BANNER.x, BANNER.y); bn.style.opacity = '0';
    this.chan.append(this.chanFill);
    this.bannerTitle.onanimationend = (e) => { if (e.animationName === 'ph-no') this.bannerTitle.classList.remove('no'); }; // (or a HUD shown again would replay it)
    bn.append(img('banner', 'bg'), this.bannerTitle, this.chan);
    (bn.firstChild as HTMLElement).style.cssText += 'left:0;top:0;width:380px;height:61px';
    r.append(bn);
    // the guard's chip, over the left panel
    place(this.chip, GUARD.x, GUARD.y); this.chip.style.display = 'none';
    this.chan.style.display = 'none';
    this.chip.append(this.chipIcon, mk('div', 'g', this.chipFill));
    place(this.wards.root, WARDS.x, WARDS.y);
    place(this.worn.root, WORN.x, WORN.y); place(this.worn.belt, BELT.x, BELT.y);
    r.append(this.chip, this.tag, this.wards.root, this.worn.root, this.worn.belt);
    r.append(this.hint, this.toast);
    place(this.hint, MAIN.x + 150, MAIN.y - 24); place(this.toast, MAIN.x + 90, -34);
    host.append(r);
    addEventListener('pointermove', (e) => this.hover(e), { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { this.pointer = null; this.worn.hover(0); });
    // the press goes on to the game (it walks): only its quick release opens the screen
    addEventListener('pointerdown', (e) => this.down(e), true);
    addEventListener('pointerup', (e) => this.up(e), true);
    // a key or a second button during the press: it was not a click on the keyboard
    addEventListener('keydown', () => { this.press = null; }, true);
    addEventListener('pointermove', (e) => { if (e.buttons & ~1) this.press = null; }, true);
    addEventListener('contextmenu', (e) => { if (this.overKeys(e)) e.preventDefault(); }, true);
  }

  /** Whether the pointer is over the rune keyboard. */
  private overKeys(e: MouseEvent): boolean {
    if (!this.shown || !this.onRebind || this.blocked?.()) return false;
    const { x, y, w } = this.box, k = w / ROOT_W, px = (e.clientX - x) / k, py = (e.clientY - y) / k;
    return px >= MAIN.x + 24 && px <= MAIN.x + MAIN.w - 24 && py >= MAIN.y + 21 && py <= MAIN.y + 21 + 2 * CAP_H + GAP;
  }

  /** Whether nothing is cast or queued and no enemy is engaged (straw and vine knots are not). */
  private calm(): boolean {
    const w = this.world;
    if (!w || this.mode !== 'none') return false;
    const b = w.bodies, x = b.x[this.seat], y = b.y[this.seat];
    for (let i = MAX_SEATS; i < b.kind.length; i++) {
      if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && !ARCHETYPES[b.arch[i]].passive && !w.battery?.raid[i] && Math.hypot(b.x[i] - x, b.y[i] - y) < ENGAGED) return false;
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
    const { x, y, w } = this.box, k = w / ROOT_W, px = (e.clientX - x) / k, py = (e.clientY - y) / k;
    return [this.wards.at(px - WARDS.x, py - WARDS.y), this.bindings.at(px - RINGS.x, py - RINGS.y)];
  }

  /** Shows and gives the thing to use once under the pointer, 0 for none. */
  private overThing(): number { const p = this.pointer, k = p && this.shown && !this.blocked?.() ? this.worn.thingAt(p[0], p[1]) : 0; this.worn.hover(k); return k; }
  /** A number key: a thing under the pointer is on it from now on. */
  number(n: number): boolean { return this.overThing() > 0 && this.worn.number(n); }

  private hover(e: PointerEvent): void {
    const [chip, ring] = e.buttons === 0 ? this.overChips(e) : [-1, -1];
    this.wards.hover(chip); this.bindings.hover(ring);
    this.pointer = e.buttons === 0 && e.target === this.field ? [e.clientX, e.clientY] : null; this.overThing();
    const on = e.buttons === 0 && this.overKeys(e) && this.quiet();
    if (on !== this.hintOn) { this.hintOn = on; this.hint.classList.toggle('on', on); }
  }

  private down(e: PointerEvent): void {
    this.press = e.button === 0 && e.buttons === 1 && !e.shiftKey && this.overKeys(e) && this.quiet() ? { x: e.clientX, y: e.clientY, ms: e.timeStamp } : null;
  }

  private up(e: PointerEvent): void {
    const p = this.press;
    this.press = null;
    if (!p || e.button !== 0 || e.timeStamp - p.ms > CLICK_MS || Math.hypot(e.clientX - p.x, e.clientY - p.y) > CLICK_PX || !this.overKeys(e) || !this.calm()) return;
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
  }

  /** Where the tip lies while it shows, CSS px in the view (measured once a size). */
  tipBox(): Cover | null {
    if (this.toastUntil <= 0) return null;
    if (!this.tipLies) { const r = this.toast.getBoundingClientRect(), o = this.root.parentElement!.getBoundingClientRect(); this.tipLies = { x0: r.left - o.left, y0: r.top - o.top, x1: r.right - o.left, y1: r.bottom - o.top }; }
    return this.tipLies;
  }

  /** Scales the box to the window; returns where it lies (CSS px). */
  resize(sw: number, sh: number): { x: number; y: number; w: number; h: number } {
    const s = Math.max(MIN_SCALE, Math.min((sw * SHARE_W) / ROOT_W, (sh * SHARE_H) / ROOT_H));
    const lift = this.under * s;
    this.root.style.transform = `translate(-50%, ${-lift}px) scale(${s})`;
    this.tipLies = null;
    const w = ROOT_W * s, h = ROOT_H * s + lift;
    this.box = { x: (sw - w) / 2, y: sh - h, w, h };
    return this.box;
  }

  /** Base px kept free under the HUD for the bar of how rested you are (rest-bar.ts); it counts as part of the HUD's box. */
  under = 0;

  /** Where the HUD lies on the window (CSS px) and whether it shows. */
  get rect(): { x: number; y: number; w: number; h: number; shown: boolean } { return { ...this.box, shown: this.shown }; }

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

  /** A Shield cast of seat i was refused for Concentration: one flash on the bar over the stretch it was short of. */
  shieldShort(w: World, i: number, need: number): void {
    const max = concMax(w, i);
    if (max > 0) this.conc.lack(Math.max(0, w.seats.conc[i]) / max, Math.min(1, need / max));
  }

  /** One frame: shows what the seat's world says. Writes only what changed. */
  update(w: World, t: number, core: HudCore): void {
    const info = core.info, i = core.seat;
    if (info.show !== this.shown) { this.shown = info.show; this.root.style.display = info.show ? '' : 'none'; }
    if (!info.show) { if (this.lastT >= 0) { this.lastT = -1; this.health.reset(); this.debt.reset(); this.more.reset(); this.rim.classList.remove('new'); this.conc.reset(); for (const c of this.caps.values()) c.forget(); } return; }
    const s = w.seats, b = w.bodies;
    this.world = w; this.seat = i;
    if (Math.hypot(b.x[i] - this.at.x, b.y[i] - this.at.y) > 0.01 || t < this.at.t) this.at = { x: b.x[i], y: b.y[i], t };
    // left
    const hp = b.hp[i], mhp = b.maxHp[i], hq = hp < 0 ? `${Math.ceil(hp)}` : `${Math.ceil(hp)}/${Math.round(mhp)}`;
    const dt = this.lastT < 0 ? 0 : t - this.lastT;
    this.lastT = t;
    const own = normalHp(w, i), extra = mhp - own;
    this.health.set(own > 0 ? hp / own : 0, false, dt);
    const worn = extra > 0;
    if (worn !== this.moreOn) {
      this.moreOn = worn; this.more.reset();
      if (worn && dt > 0) { this.more.set(0, false, 0); this.rim.classList.add('new'); } // (what the cast heals is seen filling in)
      this.more.root.style.display = this.rim.style.display = worn ? '' : 'none';
      for (const bar of [this.health, this.more]) bar.root.classList.toggle('rimmed', worn);
    }
    const spent = worn && hp <= own + 0.5;
    if (spent !== this.spent) { this.spent = spent; this.rim.classList.toggle('spent', spent); }
    if (worn) this.more.set((hp - own) / extra, false, dt);
    this.debt.set(mhp > 0 ? -hp / (SINK.floor * mhp) : 0, false, dt);
    const out = sinkOf(w)?.out[i] === 1;
    if (out !== this.out) { this.out = out; this.debt.root.classList.toggle('out', out); }
    if (hq !== this.hpQ) { this.hpQ = hq; this.hpNum.textContent = hq; }
    const cmax = concMax(w, i), cv = Math.max(0, Math.min(cmax, s.conc[i]));
    if (cmax > 0 && cmax !== this.tickMax) { this.tickMax = cmax; this.conc.addTick(STRUCT.reserve / cmax); }
    const above = cv > STRUCT.reserve;
    this.conc.set(cmax > 0 ? cv / cmax : 0, !above, dt);
    const cq = String(Math.round(cv));
    if (cq !== this.concQ) { this.concQ = cq; this.concNum.textContent = cq; }
    const team = `P${i + 1}`;
    if (team !== this.seatTag) { this.seatTag = team; this.tag.textContent = team; this.tag.style.color = X.TEAMS[i % 4].light; }
    // the caps
    if (runeKeys.version !== this.keysVer) this.keysVer = runeKeys.version;
    const freeB = freeBindings(w, i), bm = bindMax(w, i);
    const full = fullMask(w, i), open = opened(w, i);
    if (open !== this.openOn) { this.openOn = open; this.root.classList.toggle('open', open); }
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
        if (element === 'shield' ? above : element === 'sigil' && sigilReady(w, i)) cls += ' lit';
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
        }
      }
      cap.state(cls.trim());
      cap.jewel(jewelOf(w, i, id));
      if (locked) this.lacks.add(element); else this.lacks.delete(element);
      if (locked) continue;
      runes++;
      if (element === 'shield') { cap.noPool(); cap.setFree(''); }
      else if (element === 'sigil') { cap.noPool(); cap.setFree(`${freeB}/${bm}`); }
      else cap.pool(Math.round(max), have, limit);
    }
    this.bindings.update(w, i, bm); this.worn.update(w, i, t);
    this.wards.update(w, i, info.guard ? GUARD.beside.x - WARDS.x - 8 : WARD_ROOM);
    this.bannerOf(info, t);
    this.mode = info.mode;
    if (this.hintOn && !this.quiet()) { this.hintOn = false; this.hint.classList.remove('on'); }
    if (runes > 2 && !shieldStory(w) && !(w.def.id === 'opening' && leadPhase(w, WEST_LEAD) !== LEAD_PHASE.there)) this.tip(t);   // with one or two there is nothing to rearrange yet; the flame room keeps its screen to the fire, and the opening to its story until its end
    // the guard in your hands
    const g = info.guard, on = !!g;
    if (on !== this.chipOn) { this.chipOn = on; this.chip.style.display = on ? '' : 'none'; }
    const beside = on && this.wards.shown;
    if (beside !== this.chipBeside) { this.chipBeside = beside; const at = beside ? GUARD.beside : GUARD; this.chip.style.left = `${at.x}px`; this.chip.style.top = `${at.y}px`; }
    if (g) {
      const q = Math.round(g.k * 100);
      if (q !== this.chipQ) { this.chipQ = q; this.chipFill.style.width = `${q}%`; this.chipFill.style.background = X.EL[g.el][2]; }
    }
  }

  /** The banner over the keys: the spell being cast (name, runes, the channel's time), or the queue being built. */
  private bannerOf(info: PaintInfo, t: number): void {
    const on = info.mode !== 'none';
    const refused = info.refused !== this.refused;
    if (refused) {
      if (on && this.refused >= 0) { const c = this.bannerTitle.classList; c.remove('no'); void this.bannerTitle.offsetWidth; c.add('no'); } // (again on a second one)
      this.refused = info.refused;
    }
    if (on !== this.bannerOn) { this.bannerOn = on; this.banner.style.opacity = on ? '1' : '0'; }
    if (!on) { this.ghosts = []; this.bannerKey = ''; return; }
    const key = `${info.mode}|${info.title}|${info.els.join(',')}|${info.ghosts.join(',')}|${info.space}`;
    if (key !== this.bannerKey) {
      this.bannerKey = key;
      if (!refused) this.bannerTitle.classList.remove('no'); // (what is new in it would start the shake again)
      const was = this.ghosts;
      this.ghosts = info.mode === 'queue' ? info.els.map((id, k) => (info.ghosts[k] ? id : 0)) : [];
      const kids: Node[] = info.els.map((id, k) => {
        const e = mk('i', info.ghosts[k] ? 'ghost' : ''), pic = img(ELEMENT_BY_ID(id));
        e.append(pic);
        if (was[k] === id && !info.ghosts[k]) pop(pic, 1.5); // (the rune it waited for has come)
        return e;
      });
      const ttl = mk('b', '', info.mode === 'queue' ? '' : info.title); // a queue shows its runes alone; a cast names its spell
      ttl.style.fontSize = info.title.length > 26 ? '14px' : info.title.length > 20 ? '17px' : '20px';
      ttl.style.opacity = info.mode === 'fade' ? '.7' : '1';
      if (info.space) { const then = mk('em'); then.innerHTML = THEN; kids.push(then, word('Space')); }
      this.bannerTitle.replaceChildren(...kids, ttl);
    }
    const q = info.channel ? Math.round(info.chanLeft * 20) : -1;
    if (q !== this.chanQ) { this.chanQ = q; this.chan.style.display = q >= 0 ? '' : 'none'; if (q >= 0) { this.chanFill.style.width = `${q * 5}%`; } }
  }
}

export type { PaintInfo };
