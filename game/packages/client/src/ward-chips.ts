/**
 * The wards that concern you, as a row of chips on the HUD: first the ones you keep up (each costs you Concentration), on
 * yourself and on friends, then the ones friends keep up on you, round and filled in the giver's colour. A chip shows the ward's elements; one you
 * keep on a friend has their hat at its foot, one a friend gave you wears theirs. A click ends that ward.
 */
import { EL, MAX_SEATS, N_EL, WARD, WARD_CLICK, elementName, wardsOn, type World } from '@wizard-sim/sim';
import * as X from './art/px';
import { el as mk, img } from './hud-style';

/** One ward on the row: which click ends it, the other wizard (yourself for your own ward), and its elements, most runes first. */
export interface WardChip { click: number; seat: number; stone: boolean; els: number[] }

const SIZE = 44, GAP = 8, APART = 14;
/** The widest the row grows (base px, up to the rune keyboard's frame): more chips than fit are drawn smaller. */
export const WARD_ROOM = 262;

/** The wards seat i holds (its own first), then those it wears from friends. */
export function wardChips(w: World, i: number): WardChip[] {
  const s = w.seats, held: WardChip[] = [], worn: WardChip[] = [];
  for (let n = 0; n < MAX_SEATS; n++) {
    const on = (i + n) % MAX_SEATS;
    if (!s.active[on]) continue;
    for (const k of wardsOn(w, on)) {
      const by = s.wardBy[k];
      if (by !== i && (on !== i || by < 0)) continue;
      const runes = s.wardEls.subarray(k * N_EL, (k + 1) * N_EL);
      const els = [...runes.keys()].filter((e) => runes[e]).sort((a, b) => runes[b] - runes[a] || a - b).map((e) => e + 1);
      (by === i ? held : worn).push({ click: by === i ? WARD_CLICK.held : WARD_CLICK.worn, seat: by === i ? on : by, stone: s.ward[k] === WARD.stone, els });
    }
  }
  return [...held, ...worn];
}

const named = (c: WardChip): string => {
  const names = c.els.filter((id) => !c.stone || id !== EL.earth).map((id) => { const n = elementName(id); return n[0].toUpperCase() + n.slice(1); });
  return c.stone ? `Stone armour${names.length ? ` with ${names.join(' and ')}` : ''}` : `${names.join(' and ') || 'Plain'} ward`;
};
const team = (seat: number): X.TeamPal => X.TEAMS[seat % X.TEAMS.length];

/** What the chip says under the pointer. */
export function wardTip(c: WardChip, you: number): string {
  const n = named(c);
  if (c.click === WARD_CLICK.worn) return `${n} on you from ${team(c.seat).name} · click to end it`;
  return `Your ${c.stone ? n[0].toLowerCase() + n.slice(1) : n} on ${c.seat === you ? 'yourself' : team(c.seat).name} · click to end it`;
}

/** A small wizard's hat in a team's colour. */
function hat(seat: number): HTMLElement {
  const { main, trim, deep } = team(seat), e = mk('div', 'hat');
  e.innerHTML = `<svg viewBox="0 0 20 20" width="20" height="20"><path d="M12 1 L15.5 13 L5 13 Z" fill="${main}" stroke="${deep}"/><path d="M5.6 11 L15 11 L15.5 13.6 L5 13.6 Z" fill="${trim}"/><ellipse cx="10.2" cy="15" rx="8.6" ry="2.8" fill="${main}" stroke="${deep}"/></svg>`;
  return e;
}

export class WardChips {
  readonly root = mk('div', 'wards');
  /** A chip was clicked: the WARD_CLICK and the other wizard's seat. */
  onDrop: ((kind: number, seat: number) => void) | null = null;
  private readonly tip = mk('div', 'tip');
  private chips: { c: WardChip; x: number; e: HTMLElement }[] = [];
  private key = '';
  private over = -1;
  /** The ward the button went down on. */
  private pressed: WardChip | null = null;
  private you = 0;
  /** What the row is drawn at. */
  private scale = 1;

  /** `room`: how wide the row may be just now. */
  update(w: World, i: number, room = WARD_ROOM): void {
    const list = wardChips(w, i), key = `${i}|${room}|${list.map((c) => `${c.click}:${c.seat}:${Number(c.stone)}:${c.els.join('+')}`).join('|')}`;
    if (key === this.key) return;
    this.key = key; this.you = i; this.over = -1; this.tip.classList.remove('on');
    let x = 0;
    this.chips = list.map((c, n) => {
      if (c.click === WARD_CLICK.worn && list[n - 1]?.click !== c.click) x += APART;
      const e = mk('div', `wchip${c.click === WARD_CLICK.worn ? ' worn' : ''}${c.els.length > 1 ? ' two' : ''}`, mk('div', 'face'));
      for (const id of c.els.length ? c.els.slice(0, 2) : [EL.shield]) e.append(img(elementName(id)));
      if (c.seat !== i) { e.style.setProperty('--team', team(c.seat).light); e.style.setProperty('--fill', team(c.seat).dark); e.append(hat(c.seat)); }
      e.append(mk('div', 'x', '✕'));
      e.style.left = `${x}px`;
      const at = { c, x, e };
      x += SIZE + GAP;
      return at;
    });
    this.scale = Math.min(1, room / Math.max(1, x - GAP));
    this.root.style.transform = this.scale < 1 ? `scale(${this.scale})` : '';
    this.tip.style.transform = this.scale < 1 ? `scale(${1 / this.scale})` : ''; // its words stay readable
    this.root.replaceChildren(...this.chips.map((c) => c.e), this.tip);
  }

  /** Whether any chip shows. */
  get shown(): boolean { return this.chips.length > 0; }

  /** The chip at (x, y) base px from the row's corner, or -1. */
  at(x: number, y: number): number {
    const u = x / this.scale, v = (y - SIZE) / this.scale + SIZE; // (it shrinks toward its lower left corner)
    return v < 0 || v > SIZE ? -1 : this.chips.findIndex((c) => u >= c.x && u <= c.x + SIZE);
  }

  hover(n: number): void {
    if (n === this.over) return;
    this.chips[this.over]?.e.classList.remove('over');
    this.over = n;
    this.tip.classList.toggle('on', n >= 0);
    if (n < 0) return;
    this.chips[n].e.classList.add('over');
    this.tip.textContent = wardTip(this.chips[n].c, this.you);
  }

  /** The button went down over chip n (-1: none). True when the press is the row's. */
  press(n: number): boolean { this.pressed = n >= 0 && this.onDrop ? this.chips[n].c : null; return !!this.pressed; }

  /** The button came up over chip n: the ward it went down on ends, if it is still the one there. */
  release(n: number): void {
    const p = this.pressed;
    this.pressed = null;
    const c = this.chips[n]?.c;
    if (p && c && c.click === p.click && c.seat === p.seat) this.onDrop?.(c.click, c.seat);
  }
}
