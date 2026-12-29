/**
 * The Bindings on the HUD, a ring each: what it holds (an aura's ring empties with its time), its cooldown sweeping round, or
 * nothing. A click on one that holds something ends that thing, wherever it is.
 * why: design/2026-12-26-buffs-and-bindings-on-the-hud
 */
import { AURA_SLOTS, BIND, CASTING, STRUCT, T, WARD_SLOTS, bindingSlots, bindingsHeld, isHaste, wearerAt, type Held, type World } from '@wizard-sim/sim';
import { CLICK_REST, el as mk, hudUrl, img } from './hud-style';
import { orderSlots } from './slot-order';
import { auraTitle, wearerName } from './ward-chips';

/** What each kind of Binding holds, as its icon. */
const ICON: Record<number, string> = { [BIND.turret]: 'b-turret', [BIND.glyph]: 'b-glyph', [BIND.orbital]: 'b-orbital', [BIND.aura]: 'b-aura', [BIND.motes]: 'b-orbital', [BIND.weapon]: 'b-weapon', [BIND.wand]: 'b-weapon', [BIND.wall]: 'b-rockwall', [BIND.stone]: 'b-rockwall', [BIND.guard]: 'shield' };
const NAME: Record<number, string> = { [BIND.turret]: 'turret', [BIND.glyph]: 'glyph', [BIND.orbital]: 'orbitals', [BIND.motes]: 'rune motes', [BIND.weapon]: 'conjured weapon', [BIND.wand]: 'conjured blade', [BIND.wall]: 'wall', [BIND.stone]: 'stone armour', [BIND.guard]: 'guard' };

/** What the ring of `h` says under the pointer; `you`: whose Bindings they are. */
export function bindingTip(w: World, h: Held, you: number): string {
  const on = h.kind === BIND.aura ? wearerAt(w, h.at, AURA_SLOTS) : h.kind === BIND.stone ? wearerAt(w, h.at, WARD_SLOTS) : you;
  const name = h.kind === BIND.aura ? auraTitle(w, h.at) : NAME[h.kind];
  return `Your ${name}${on === you ? '' : ` on ${wearerName(w, on)}`} · click to end ${h.kind === BIND.orbital || h.kind === BIND.motes ? 'them' : 'it'}`;
}

/** What tells one held thing from another between a press and its release: an aura's index moves when an older one ends, so its place and words do. */
const same = (w: World, h: Held, you: number): string => `${h.kind}:${h.kind === BIND.aura ? `${wearerAt(w, h.at, AURA_SLOTS)}:${auraTitle(w, h.at)}` : h.kind === BIND.turret || h.kind === BIND.glyph ? `${h.at}:${w.devices.born[h.at]}` : h.at}:${you}`;

const GAP = 8, SIDES = 56, LARGEST = 62;
interface Slot { root: HTMLElement; what: HTMLImageElement; uses: HTMLElement; key: string; icon: string }

export class BindingRings {
  readonly root = mk('div', 'a');
  /** A ring was clicked: its place among the things the Bindings hold (BIND_CLICK). */
  onDrop: ((p: number) => void) | null = null;
  private readonly tip = mk('div', 'tip');
  private slots: Slot[] = [];
  private count = -1;
  private size = 0;
  private x0 = 0;
  private held: Held[] = [];
  private world: World | null = null;
  private you = 0;
  private over = -1;
  private said = '';
  private pressed = '';
  /** When a ring was last clicked (ms). */
  private clicked = -Infinity;

  /** `w`, `h`: the box the rings are centred in (base px). */
  constructor(private readonly w: number, private readonly h: number) {}

  /** Seat i's Bindings, `n` of them. */
  update(w: World, i: number, n: number): void {
    this.world = w; this.you = i;
    if (n !== this.count) this.lay(n);
    this.held = bindingsHeld(w, i);
    const list = orderSlots(bindingSlots(w, i)); // (held ones first, in bindingsHeld's order)
    this.slots.forEach((sl, p) => {
      const [kind, left] = list[p] ?? [BIND.free, 0], h = this.held[p];
      const held = kind !== BIND.free && kind !== BIND.cooling;
      const share = kind === BIND.cooling ? 1 - left / T(CASTING.bindCooldown) : kind === BIND.aura ? Math.min(1, w.seats.aura[h.at] / T(STRUCT.auraTime)) : -1;
      const prog = share < 0 ? -1 : Math.round(share * 100);
      const uses = kind === BIND.weapon ? w.seats.weaponUses[i] : 0;
      const icon = !held ? '' : kind === BIND.aura && isHaste(w, h.at) ? 'b-haste' : ICON[kind] ?? 'b-glyph';
      const key = `${kind}:${prog}:${uses}:${icon}`;
      if (key === sl.key) return;
      sl.key = key;
      for (const [cls, on] of [['held', held], ['cool', kind === BIND.cooling], ['timed', kind === BIND.aura]] as const) sl.root.classList.toggle(cls, on);
      if (prog >= 0) sl.root.style.setProperty('--p', `${prog}%`);
      if (icon && icon !== sl.icon) { sl.icon = icon; sl.what.src = hudUrl(icon); }
      sl.uses.textContent = uses > 0 ? String(uses) : '';
    });
    if (this.over >= 0) this.say(this.over); // (what it points at may have ended or changed)
  }

  /** Makes `n` rings, side by side. */
  private lay(n: number): void {
    this.count = n; this.over = -1; this.said = ''; this.tip.classList.remove('on');
    this.size = Math.min(LARGEST, Math.floor((this.w - SIDES - (n - 1) * GAP) / Math.max(1, n)));
    this.x0 = Math.round((this.w - (n * this.size + (n - 1) * GAP)) / 2);
    this.slots = Array.from({ length: n }, (_, p) => {
      const what = img('b-weapon', 'what'), uses = mk('div', 'uses'), root = mk('div', 'slot', img('ring', 'base'), img('ring-lit', 'lit'), what, uses, mk('div', 'x', '✕'));
      root.style.cssText = `left:${this.x0 + p * (this.size + GAP)}px;top:${this.top}px;width:${this.size}px;height:${this.size}px;`;
      return { root, what, uses, key: '', icon: 'b-weapon' };
    });
    this.root.replaceChildren(...this.slots.map((s) => s.root), this.tip);
  }

  private get top(): number { return Math.round((this.h - this.size) / 2); }

  /** The ring at (x, y) base px from the box's corner that holds something, or -1. */
  at(x: number, y: number): number {
    if (y < this.top || y > this.top + this.size) return -1;
    const p = Math.floor((x - this.x0) / (this.size + GAP));
    return p >= 0 && p < Math.min(this.count, this.held.length) && x - this.x0 - p * (this.size + GAP) <= this.size ? p : -1;
  }

  hover(p: number): void {
    if (p === this.over) return;
    this.slots[this.over]?.root.classList.remove('over');
    this.over = p;
    this.say(p);
  }

  private say(p: number): void {
    const h = p < this.count ? this.held[p] : undefined, text = h ? bindingTip(this.world!, h, this.you) : '';
    this.slots[p]?.root.classList.toggle('over', !!text);
    if (text === this.said) return;
    this.said = text;
    this.tip.classList.toggle('on', !!text);
    if (text) this.tip.textContent = text;
  }

  /** The button went down over ring p (-1: none). True when the press is the rings'. */
  press(p: number): boolean {
    const mine = p >= 0 && !!this.onDrop;
    this.pressed = mine && performance.now() - this.clicked > CLICK_REST ? same(this.world!, this.held[p], this.you) : '';
    return mine;
  }

  /** The button came up over ring p: what it went down on ends, if it is still the one there. */
  release(p: number): void {
    const was = this.pressed;
    this.pressed = '';
    if (!was || p < 0 || same(this.world!, this.held[p], this.you) !== was) return;
    this.clicked = performance.now();
    this.onDrop?.(p);
  }
}
