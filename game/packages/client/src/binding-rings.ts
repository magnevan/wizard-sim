/**
 * The Bindings on the HUD, a ring each, at the start of the row over the keys: what it holds (an aura's ring empties with its time).
 * One on a friend is ringed in their colour, one on a soldier in steel. One that is free or coming back has no ring: the Sigil key says that, as a rune's key does; stone armour is a shield among the wards (ward-chips.ts). A click on one that holds something ends that thing, wherever it is.
 * why: design/2026-12-26-buffs-and-bindings-on-the-hud
 */
import { AURA_SLOTS, BIND, EL, STRUCT, T, WEATHER, bindingsHeld, elementName, isHaste, leadOf, wearerAt, type Held, type World } from '@wizard-sim/sim';
import { CLICK_REST, el as mk, hudUrl, img } from './hud-style';
import { CHIP, PITCH, auraEls, auraTitle, wearerLight, wearerName } from './ward-chips';

/** What each kind of Binding holds, as its icon. */
const ICON: Record<number, string> = { [BIND.turret]: 'b-turret', [BIND.glyph]: 'b-glyph', [BIND.orbital]: 'b-orbital', [BIND.aura]: 'b-aura', [BIND.motes]: 'b-orbital', [BIND.weapon]: 'b-weapon', [BIND.wand]: 'b-weapon', [BIND.wall]: 'b-rockwall', [BIND.guard]: 'shield', [BIND.weather]: 'b-aura' };
const NAME: Record<number, string> = { [BIND.turret]: 'turret', [BIND.glyph]: 'glyph', [BIND.orbital]: 'orbitals', [BIND.motes]: 'rune motes', [BIND.weapon]: 'conjured weapon', [BIND.wand]: 'conjured blade', [BIND.wall]: 'wall', [BIND.guard]: 'guard' };
/** Each weather's name, by the element it shows first. */
export const SKY_NAME: Record<number, string> = { [EL.water]: 'rain', [EL.cold]: 'stillness', [EL.fire]: 'drought', [EL.lightning]: 'storm', [EL.earth]: 'rockfall', [EL.life]: 'bloom', [EL.ice]: 'hail', [EL.steam]: 'fog', [EL.arcane]: 'clear sky' };

/** What the ring of `h` says under the pointer; `you`: whose Bindings they are. */
export function bindingTip(w: World, h: Held, you: number): string {
  const on = h.kind === BIND.aura ? wearerAt(w, h.at, AURA_SLOTS) : you;
  const name = h.kind === BIND.aura ? auraTitle(w, h.at) : h.kind === BIND.weather ? SKY_NAME[leadOf(w, h.at)] : NAME[h.kind];
  return `Your ${name}${on === you ? '' : ` on ${wearerName(w, on)}`} · click to end ${h.kind === BIND.orbital || h.kind === BIND.motes ? 'them' : 'it'}`;
}

/** What tells one held thing from another between a press and its release: an aura's index moves when an older one ends, so its place and words do. */
const same = (w: World, h: Held, you: number): string => `${h.kind}:${h.kind === BIND.aura ? `${wearerAt(w, h.at, AURA_SLOTS)}:${auraTitle(w, h.at)}` : h.kind === BIND.turret || h.kind === BIND.glyph ? `${h.at}:${w.devices.born[h.at]}` : h.kind === BIND.weather ? `${h.at}:${leadOf(w, h.at)}` : h.at}:${you}`;

/** What gets a ring of what seat i's Bindings hold, each with its place among all of it (BIND_CLICK). */
export const ringsHeld = (w: World, i: number): { h: Held; place: number }[] => bindingsHeld(w, i).map((h, place) => ({ h, place })).filter((r) => r.h.kind !== BIND.stone);

/** A ring's size (base px): its painted rim stands a little past a chip's. */
const RING = 47;
interface Slot { root: HTMLElement; tint: string; what: HTMLImageElement; uses: HTMLElement; key: string; icon: string }

export class BindingRings {
  readonly root = mk('div', 'a');
  /** A ring was clicked: its place among the things the Bindings hold (BIND_CLICK). */
  onDrop: ((p: number) => void) | null = null;
  /** That place, for each ring that holds something. */
  private places: number[] = [];
  private readonly tip = mk('div', 'tip');
  private slots: Slot[] = [];
  private count = -1;
  private held: Held[] = [];
  private world: World | null = null;
  private you = 0;
  private over = -1;
  private said = '';
  private pressed = '';
  /** When a ring was last clicked (ms). */
  private clicked = -Infinity;

  /** Seat i's Bindings. */
  update(w: World, i: number): void {
    this.world = w; this.you = i;
    const rings = ringsHeld(w, i);
    this.held = rings.map((r) => r.h); this.places = rings.map((r) => r.place);
    if (this.held.length !== this.count) this.lay(this.held.length);
    this.slots.forEach((sl, p) => {
      const h = this.held[p], kind = h.kind;
      const share = kind === BIND.aura ? Math.min(1, w.seats.aura[h.at] / T(STRUCT.auraTime)) : kind === BIND.weather ? w.weather.left[h.at] / T(WEATHER.lasts) : -1;
      const prog = share < 0 ? -1 : Math.round(share * 100);
      const uses = kind === BIND.weapon ? w.seats.weaponUses[i] : 0;
      const el = kind === BIND.aura ? auraEls(w, h.at)[0] : kind === BIND.weather ? leadOf(w, h.at) : 0;
      const icon = kind === BIND.aura && isHaste(w, h.at) ? 'b-haste' : el ? elementName(el) : ICON[kind] ?? 'b-glyph';
      const on = kind === BIND.aura ? wearerAt(w, h.at, AURA_SLOTS) : i, tint = on === i ? '' : wearerLight(on);
      const key = `${kind}:${prog}:${uses}:${icon}:${tint}`;
      if (key === sl.key) return;
      sl.key = key;
      sl.root.classList.toggle('timed', kind === BIND.aura || kind === BIND.weather);
      if (tint !== sl.tint) { sl.tint = tint; sl.root.classList.toggle('friend', !!tint); sl.root.style.setProperty('--team', tint); }
      if (prog >= 0) sl.root.style.setProperty('--p', `${prog}%`);
      if (icon && icon !== sl.icon) { sl.icon = icon; sl.what.src = hudUrl(icon); }
      sl.uses.textContent = uses > 0 ? String(uses) : '';
    });
    if (this.over >= 0) this.say(this.over); // (what it points at may have ended or changed)
  }

  /** Makes `n` rings, side by side. */
  private lay(n: number): void {
    this.count = n; this.over = -1; this.said = ''; this.tip.classList.remove('on');
    this.slots = Array.from({ length: n }, (_, p) => {
      const what = img('b-weapon', 'what'), uses = mk('div', 'uses'), root = mk('div', 'slot held', img('ring', 'base'), img('ring-lit', 'lit'), what, uses, mk('div', 'x', '✕'));
      root.style.cssText = `left:${p * PITCH + (PITCH - RING) / 2}px;top:${(CHIP - RING) / 2}px;width:${RING}px;height:${RING}px;`;
      return { root, what, uses, key: '', icon: 'b-weapon', tint: '' };
    });
    this.root.replaceChildren(...this.slots.map((s) => s.root), this.tip);
  }

  /** How wide they are together (base px). */
  get width(): number { return Math.max(0, this.count) * PITCH; }

  /** The ring at (x, y) base px from the box's corner that holds something, or -1. */
  at(x: number, y: number): number {
    const p = Math.floor(x / PITCH);
    return y >= 0 && y <= CHIP && p >= 0 && p < Math.min(this.count, this.held.length) ? p : -1;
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
    this.onDrop?.(this.places[p]);
  }
}
