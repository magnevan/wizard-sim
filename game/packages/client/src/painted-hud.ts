/**
 * The painted HUD at the bottom of the view: health and
 * Concentration on the left, the rune keyboard in the middle, the Bindings on the right, the spell's banner above.
 * Astra's pieces (public/hud) laid out in a fixed box of base px that is scaled as a whole, so it keeps its shape from a
 * small window to 4K. It is DOM, not canvas: each piece is an image the browser keeps on the GPU, the HUD writes a
 * style only when its value changed (a bar moves in 1/200 steps), so a frame with nothing happening costs a handful of
 * comparisons and no layout.
 * why: code/2026-12-21-painted-hud-dom
 */
import { BIND, CASTING, N_EL, STRUCT, T, bindMax, bindingSlots, concMax, elementId, freeBindings, type World } from '@wizard-sim/sim';
import type { Element } from '@wizard-sim/rules';
import * as X from './art/px';
import { CapView } from './hud-cap';
import { ensureHudStyle, el as mk, img } from './hud-style';
import { KEY_ROWS, runeKeys } from './rune-keys';
import type { HudCore, PaintInfo } from './hud-core';
import { styleCap } from './hud-core';

/** The box the HUD is laid out in (base px) and where its parts sit in it. */
const ROOT_W = 1130, ROOT_H = 243;
const LEFT = { x: 0, y: 74, w: 310, h: 165 }, MAIN = { x: 270, y: 51, w: 580, h: 192 }, RIGHT = { x: 810, y: 84, w: 320, h: 155 };
const BANNER = { x: 370, y: 0 };
const CAP_W = 76, CAP_H = 72, GAP = 6, STAG = Math.round(CAP_W / 3);
/** The box's share of the window: at most this fraction of its height and width, never below MIN_SCALE. */
const SHARE_H = 0.25, SHARE_W = 0.94, MIN_SCALE = 0.5;
const ELEMENT_BY_ID = (id: number): Element => ELS[id - 1];
const ELS: Element[] = ['water', 'life', 'shield', 'cold', 'lightning', 'arcane', 'sigil', 'fire', 'earth', 'ice', 'steam'];
/** What each kind of Binding holds, as its icon. */
const BIND_ICON: Record<number, string> = { [BIND.turret]: 'b-turret', [BIND.glyph]: 'b-glyph', [BIND.orbital]: 'b-orbital', [BIND.aura]: 'b-aura', [BIND.motes]: 'b-orbital', [BIND.weapon]: 'b-weapon', [BIND.wand]: 'b-weapon', [BIND.wall]: 'b-rockwall', [BIND.stone]: 'b-rockwall', [BIND.guard]: 'shield' };

const place = (e: HTMLElement, x: number, y: number, w?: number, h?: number): HTMLElement => {
  e.style.left = `${x}px`; e.style.top = `${y}px`;
  if (w) e.style.width = `${w}px`;
  if (h) e.style.height = `${h}px`;
  return e;
};

/** A bar of the left panel: its trough, its fill (clipped to the value), an optional tick. */
class Bar {
  readonly root = mk('div', 'bar');
  private readonly fill: HTMLImageElement;
  private q = -1;
  private low = false;
  tick: HTMLElement | null = null;
  constructor(fillName: string) {
    this.fill = img(fillName, 'fill');
    this.fill.style.objectFit = 'fill';
    this.root.append(img('trough'), this.fill);
    (this.root.firstChild as HTMLElement).style.cssText += 'left:0;top:0;width:206px;height:26px';
  }
  /** `k` 0..1. */
  set(k: number, low = false): void {
    const q = Math.round(Math.max(0, Math.min(1, k)) * 200);
    if (q !== this.q) { this.q = q; this.fill.style.clipPath = q >= 200 ? '' : `inset(0 ${100 - q / 2}% 0 0)`; }
    if (low !== this.low) { this.low = low; this.root.classList.toggle('low', low); }
  }
  /** The reserve tick at share k of the bar (moved, not re-made, when the bar's max changes). */
  addTick(k: number): void { if (!this.tick) { this.tick = mk('div', 'tick'); this.root.append(this.tick); } this.tick.style.left = `${4 + k * 198 - 1}px`; }
}

interface Slot { root: HTMLElement; what: HTMLImageElement; lit: HTMLImageElement; uses: HTMLElement; key: string; whatName: string }

export class PaintedHud {
  readonly root = mk('div', 'ph');
  private caps = new Map<string, CapView>();
  private health = new Bar('fill-red');
  private conc = new Bar('fill-gold');
  private hpNum = mk('div', 'num'); private concNum = mk('div', 'num'); private tag = mk('div', 'lab');
  private banner = mk('div', 'banner');
  private bannerTitle = mk('div', 'ttl'); private chan = mk('div', 'chan'); private chanFill = mk('s');
  private slotsBox = mk('div', 'a');
  private slots: Slot[] = [];
  private chip = mk('div', 'chip'); private chipFill = mk('s'); private chipIcon = img('shield');
  private shown = false; private bannerKey = ''; private chipQ = -1; private chipOn = false; private bannerOn = false; private chanQ = -1;
  private keysVer = -1; private hpQ = ''; private concQ = ''; private seatTag = ''; private bindN = -1;
  /** The box on the window (CSS px), as last placed. */
  private box = { x: 0, y: 0, w: 0, h: 0 };
  /** Cap centres by layout and key map (capCentre). */
  private centres = new Map<string, { x: number; y: number }>();
  /** The Concentration max the reserve tick was placed for. */
  private tickMax = 0;

  /** `host`: the element the 3D view lives in (it must be positioned). */
  constructor(host: HTMLElement) {
    ensureHudStyle();
    const r = this.root;
    r.style.cssText = `position:absolute;left:50%;bottom:0;width:${ROOT_W}px;height:${ROOT_H}px;transform-origin:50% 100%;pointer-events:none;user-select:none;z-index:4;display:none;`;
    // the frames
    const panel = (name: string, p: { x: number; y: number; w: number; h: number }) => { const i = img(name); place(i, p.x, p.y, p.w, p.h); r.append(i); };
    panel('panel-left', LEFT); panel('panel-right', RIGHT); panel('frame', MAIN);
    // left: health and Concentration
    const row = (icon: string, label: string, top: number, bar: Bar, num: HTMLElement) => {
      const ic = img(icon); place(ic, LEFT.x + 30, LEFT.y + top + 4, 32, 32);
      const lab = mk('div', 'lab', label); place(lab, LEFT.x + 70, LEFT.y + top - 2);
      place(num, LEFT.x + 176, LEFT.y + top - 2, 100); num.style.textAlign = 'right';
      place(bar.root, LEFT.x + 70, LEFT.y + top + 20);
      r.append(ic, lab, num, bar.root);
    };
    row('health', 'HEALTH', 26, this.health, this.hpNum);
    row('shield', 'CONCENTRATION', 92, this.conc, this.concNum);
    this.tag.style.cssText += ';left:262px;top:96px;font-size:13px;letter-spacing:1px;display:none';
    // the rune keyboard: Q W E R over A S D F G, the lower row shifted a third of a key right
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
    const title = mk('div', 'lab', 'BINDINGS'); place(title, RIGHT.x + 112, RIGHT.y + 22); title.style.fontSize = '16px';
    const sig = img('sigil'); place(sig, RIGHT.x + 80, RIGHT.y + 17, 28, 28);
    place(this.slotsBox, RIGHT.x, RIGHT.y + 54, RIGHT.w, 70);
    r.append(sig, title, this.slotsBox);
    // the banner over the keyboard
    const bn = this.banner;
    place(bn, BANNER.x, BANNER.y); bn.style.opacity = '0';
    this.chan.append(this.chanFill);
    bn.append(img('banner', 'bg'), this.bannerTitle, this.chan);
    (bn.firstChild as HTMLElement).style.cssText += 'left:0;top:0;width:380px;height:61px';
    r.append(bn);
    // the guard's chip, over the left panel
    place(this.chip, LEFT.x + 26, LEFT.y - 22); this.chip.style.display = 'none';
    this.chan.style.display = 'none';
    this.chip.append(this.chipIcon, mk('div', 'g', this.chipFill));
    r.append(this.chip, this.tag);
    host.append(r);
  }

  /** Scales the box to the window; returns where it lies (CSS px). */
  resize(sw: number, sh: number): { x: number; y: number; w: number; h: number } {
    const s = Math.max(MIN_SCALE, Math.min((sw * SHARE_W) / ROOT_W, (sh * SHARE_H) / ROOT_H));
    this.root.style.transform = `translateX(-50%) scale(${s})`;
    const w = ROOT_W * s, h = ROOT_H * s;
    this.box = { x: (sw - w) / 2, y: sh - h, w, h };
    return this.box;
  }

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

  /** One frame: shows what the seat's world says. Writes only what changed. */
  update(w: World, t: number, core: HudCore): void {
    const info = core.info, i = core.seat;
    if (info.show !== this.shown) { this.shown = info.show; this.root.style.display = info.show ? '' : 'none'; }
    if (!info.show) return;
    const s = w.seats, b = w.bodies;
    // left
    const hp = b.hp[i], mhp = b.maxHp[i], hq = `${Math.ceil(hp)}/${Math.round(mhp)}`;
    this.health.set(mhp > 0 ? hp / mhp : 0, false);
    if (hq !== this.hpQ) { this.hpQ = hq; this.hpNum.textContent = hq; }
    const cmax = concMax(w, i), cv = Math.max(0, Math.min(cmax, s.conc[i]));
    if (cmax > 0 && cmax !== this.tickMax) { this.tickMax = cmax; this.conc.addTick(STRUCT.reserve / cmax); }
    const above = cv > STRUCT.reserve;
    this.conc.set(cmax > 0 ? cv / cmax : 0, !above);
    const cq = String(Math.round(cv));
    if (cq !== this.concQ) { this.concQ = cq; this.concNum.textContent = cq; }
    const team = `P${i + 1}`;
    if (team !== this.seatTag) { this.seatTag = team; this.tag.textContent = team; this.tag.style.color = X.TEAMS[i % 4].light; }
    // the caps
    if (runeKeys.version !== this.keysVer) this.keysVer = runeKeys.version;
    const freeB = freeBindings(w, i), bm = bindMax(w, i);
    for (const [letter, cap] of this.caps) {
      const element = runeKeys.elementAt(letter) as Element, id = elementId(element);
      cap.set(element, letter);
      const max = styleCap(w, i, id), locked = max <= 0;
      let cls = '';
      if (locked) cls = 'locked';
      else {
        if (element === 'shield' ? above : element === 'sigil' && freeB > 0) cls += ' lit';
        if (info.queue.includes(id)) cls += ' down';
        const dryK = t - core.dryAt[id] < 0.5;
        if (dryK && Math.floor(t * 8) % 2 === 0) cls += ' dry';
        if (t - core.spentAt[id] < 0.25) cls += ' spent';
        if (info.upkeep === id) cls += ' drain';
        const fresh = core.unlockAge(w, id, t);
        if (fresh >= 0 && fresh < 1.2) cls += ' fresh';
      }
      cap.state(cls.trim());
      if (locked) continue;
      if (element === 'shield') { cap.noPool(); cap.setFree(''); }
      else if (element === 'sigil') { cap.noPool(); cap.setFree(`${freeB}/${bm}`); }
      else cap.pool(Math.round(max), s.runes[i * N_EL + id - 1]);
    }
    this.slotsOf(w, i, bm);
    this.bannerOf(info, t);
    // the guard in your hands
    const g = info.guard, on = !!g;
    if (on !== this.chipOn) { this.chipOn = on; this.chip.style.display = on ? '' : 'none'; }
    if (g) {
      const q = Math.round(g.k * 100);
      if (q !== this.chipQ) { this.chipQ = q; this.chipFill.style.width = `${q}%`; this.chipFill.style.background = X.EL[g.el][2]; }
    }
  }

  /** The Bindings' rings: what each holds, or its cooldown sweeping round. */
  private slotsOf(w: World, i: number, n: number): void {
    if (n !== this.bindN) {
      this.bindN = n;
      this.slots = [];
      this.slotsBox.replaceChildren();
      const size = Math.min(62, Math.floor((RIGHT.w - 56 - (n - 1) * 8) / Math.max(1, n))), total = n * size + (n - 1) * 8;
      for (let p = 0; p < n; p++) {
        const root = mk('div', 'slot'), what = img('b-weapon', 'what'), lit = img('ring-lit', 'lit'), uses = mk('div', 'uses');
        root.append(img('ring', 'base'), lit, what, uses);
        place(root, Math.round((RIGHT.w - total) / 2) + p * (size + 8), Math.round((70 - size) / 2), size, size);
        this.slotsBox.append(root);
        this.slots.push({ root, what, lit, uses, key: '', whatName: '' });
      }
    }
    const list = bindingSlots(w, i);
    this.slots.forEach((sl, p) => {
      const [kind, left] = list[p] ?? [BIND.free, 0];
      const held = kind !== BIND.free && kind !== BIND.cooling;
      const prog = kind === BIND.cooling ? Math.round((1 - left / T(CASTING.bindCooldown)) * 100) : 0;
      const uses = kind === BIND.weapon ? w.seats.weaponUses[i] : 0;
      const key = `${kind}:${prog}:${uses}`;
      if (key === sl.key) return;
      sl.key = key;
      sl.root.className = `slot${held ? ' held' : kind === BIND.cooling ? ' cool' : ''}`;
      if (kind === BIND.cooling) sl.root.style.setProperty('--p', `${prog}%`);
      if (held) {
        const name = BIND_ICON[kind] ?? 'b-glyph';
        if (name !== sl.whatName) { sl.whatName = name; sl.what.src = sl.what.src.replace(/[^/]*$/, `${name}.webp`); }
      }
      sl.uses.textContent = uses > 0 ? String(uses) : '';
    });
  }

  /** The banner over the keys: the spell being cast (name, runes, the channel's time), or the queue being built. */
  private bannerOf(info: PaintInfo, t: number): void {
    const on = info.mode !== 'none';
    if (on !== this.bannerOn) { this.bannerOn = on; this.banner.style.opacity = on ? '1' : '0'; }
    if (!on) return;
    const blink = info.ghosts.some(Boolean) && Math.floor(t * 4) % 2 ? 1 : 0;
    const key = `${info.mode}|${info.title}|${info.els.join(',')}|${info.ghosts.join(',')}|${blink}`;
    if (key !== this.bannerKey) {
      this.bannerKey = key;
      const kids: Node[] = info.els.map((id, k) => { const e = mk('i', info.ghosts[k] && blink ? 'ghost' : ''); e.append(img(ELEMENT_BY_ID(id))); return e; });
      const ttl = mk('b', '', info.title);
      ttl.style.fontSize = info.title.length > 26 ? '14px' : info.title.length > 20 ? '17px' : '20px';
      ttl.style.opacity = info.mode === 'fade' ? '.7' : '1';
      this.bannerTitle.replaceChildren(...kids, ttl);
    }
    const q = info.channel ? Math.round(info.chanLeft * 20) : -1;
    if (q !== this.chanQ) { this.chanQ = q; this.chan.style.display = q >= 0 ? '' : 'none'; if (q >= 0) { this.chanFill.style.width = `${q * 5}%`; } }
  }
}

export type { PaintInfo };
