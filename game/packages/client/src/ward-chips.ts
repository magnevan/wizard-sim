/**
 * The wards that concern you and the buffs on you, as a row of chips on the HUD: first the wards you keep up (each costs you
 * Concentration), on yourself and on friends, then the ones friends keep up on you, round and filled in the giver's colour, then
 * the buffs you wear. A chip shows its elements; a ward you keep on a friend has their hat at its foot, and what a friend gave you
 * wears theirs. Round a buff runs a ring that empties with its time. A click ends that ward or buff.
 */
import { ARCHETYPES, BUFF_CLICK, EL, MAX_SEATS, N_EL, STRUCT, T, WARD, WARD_CLICK, allyClick, auraHolder, aurasOn, compile, elementName, isHaste, queueFromCounts, wardClickOn, wardsOn, type World } from '@wizard-sim/sim';
import * as X from './art/px';
import { CLICK_REST, el as mk, img } from './hud-style';

/** One ward on the row: which click ends it, the other wizard (yourself for your own ward) or a soldier's place (world.ts wearPlace) and what to call him, and its elements, most runes first. */
export interface WardChip { click: number; seat: number; stone: boolean; els: number[]; soldier?: string }

/**
 * One buff you wear: which of them it is (its place on you, as BUFF_CLICK counts), whose, its spell's name, its elements (none:
 * Haste), and the share of its time left.
 */
export interface BuffChip { click: typeof BUFF_CLICK; seat: number; n: number; title: string; els: number[]; left: number }
type Chip = WardChip | BuffChip;
const isBuff = (c: Chip): c is BuffChip => c.click === BUFF_CLICK;
/** The last seconds of a buff, when its chip pulses. */
const LAST = 3;

const SIZE = 44, GAP = 8, APART = 14;
/** The widest the row grows (base px, up to the rune keyboard's frame): more chips than fit are drawn smaller. */
export const WARD_ROOM = 262;

/** What the HUD calls a body that wears your ward or buff: a wizard's colour, or "the soldier". */
export const wearerName = (w: World, i: number): string => (i < MAX_SEATS ? team(i).name : `the ${ARCHETYPES[w.bodies.arch[i]].name.toLowerCase()}`);

/** The wards seat i holds (its own first, those on soldiers last), then those it wears from friends. */
export function wardChips(w: World, i: number): WardChip[] {
  const s = w.seats, held: WardChip[] = [], worn: WardChip[] = [];
  for (let n = 0; n < MAX_SEATS; n++) {
    const on = (i + n) % MAX_SEATS;
    if (!s.active[on]) continue;
    for (const k of wardsOn(w, on)) {
      const by = s.wardBy[k];
      if (by !== i && (on !== i || by < 0)) continue;
      (by === i ? held : worn).push({ click: by === i ? WARD_CLICK.held : WARD_CLICK.worn, seat: by === i ? on : by, stone: s.ward[k] === WARD.stone, els: elsAt(s.wardEls, k) });
    }
  }
  s.wearer.forEach((on, n) => {
    for (const k of wardsOn(w, on)) if (s.wardBy[k] === i) held.push({ click: WARD_CLICK.held, seat: MAX_SEATS + n, stone: s.ward[k] === WARD.stone, els: elsAt(s.wardEls, k), soldier: wearerName(w, on) });
  });
  return [...held, ...worn];
}

const titles = new Map<string, string>();
/** The name of the aura at index `k` (auras.ts): its spell's, looked up once for each mix of runes, since the HUD asks every frame. */
export function auraTitle(w: World, k: number): string {
  const els = queueFromCounts(w.seats.auraEls, k), key = els.join();
  let t = titles.get(key);
  if (!t) titles.set(key, t = compile(['sigil', ...els], 'self').title);
  return t;
}
/** The elements of the counts at slot `k`, most runes first. */
const elsAt = (counts: Uint8Array, k: number): number[] => {
  const runes = counts.subarray(k * N_EL, (k + 1) * N_EL);
  return [...runes.keys()].filter((e) => runes[e] && e + 1 !== EL.sigil).sort((a, b) => runes[b] - runes[a] || a - b).map((e) => e + 1);
};

/** The buffs seat i wears, its own and friends', oldest first. */
export function buffChips(w: World, i: number): BuffChip[] {
  return aurasOn(w, i).map((k, n) => ({
    click: BUFF_CLICK, seat: auraHolder(w, k), n, title: auraTitle(w, k), els: isHaste(w, k) ? [] : elsAt(w.seats.auraEls, k),
    left: Math.min(1, w.seats.aura[k] / T(STRUCT.auraTime)),
  }));
}

const named = (c: WardChip): string => {
  const names = c.els.filter((id) => !c.stone || id !== EL.earth).map((id) => { const n = elementName(id); return n[0].toUpperCase() + n.slice(1); });
  return c.stone ? `Stone armour${names.length ? ` with ${names.join(' and ')}` : ''}` : `${names.join(' and ') || 'Plain'} ward`;
};
const team = (seat: number): X.TeamPal => X.TEAMS[seat % X.TEAMS.length];

/** What the chip says under the pointer. */
export function wardTip(c: Chip, you: number): string {
  if (isBuff(c)) return `${c.title} on you${c.seat === you ? '' : ` from ${team(c.seat).name}`} · click to end it`;
  const n = named(c);
  if (c.click === WARD_CLICK.worn) return `${n} on you from ${team(c.seat).name} · click to end it`;
  return `Your ${c.stone ? n[0].toLowerCase() + n.slice(1) : n} on ${c.soldier ?? (c.seat === you ? 'yourself' : team(c.seat).name)} · click to end it`;
}

/** A small wizard's hat in a team's colour. */
function hat(seat: number): HTMLElement {
  const { main, trim, deep } = team(seat), e = mk('div', 'hat');
  e.innerHTML = `<svg viewBox="0 0 20 20" width="20" height="20"><path d="M12 1 L15.5 13 L5 13 Z" fill="${main}" stroke="${deep}"/><path d="M5.6 11 L15 11 L15.5 13.6 L5 13.6 Z" fill="${trim}"/><ellipse cx="10.2" cy="15" rx="8.6" ry="2.8" fill="${main}" stroke="${deep}"/></svg>`;
  return e;
}

/** A small steel helmet, for a soldier. */
function helmet(): HTMLElement {
  const e = mk('div', 'hat helmet');
  e.innerHTML = '<svg viewBox="0 0 20 20" width="20" height="20"><path d="M4 12 C4 5 7 2.5 10 2.5 C13 2.5 16 5 16 12 Z" fill="#c6d0dc" stroke="#14181f" stroke-width="1.6"/><path d="M10 2.5 L10 12" stroke="#e4ebf2" stroke-width="1.6"/><rect x="2" y="11.5" width="16" height="3.4" rx="1.6" fill="#8893a1" stroke="#14181f" stroke-width="1.6"/></svg>';
  return e;
}

/** What a chip shows, but for a buff's time: two chips alike in this are the same one. */
const same = (c: Chip): string => `${c.click}:${c.seat}:${isBuff(c) ? c.title : Number(c.stone)}:${c.els.join('+')}`;

export class WardChips {
  readonly root = mk('div', 'wards');
  /** A chip was clicked: the WARD_CLICK and which ward it is (wardClickOn), or BUFF_CLICK and the buff's place on you. */
  onDrop: ((kind: number, seat: number) => void) | null = null;
  private readonly tip = mk('div', 'tip');
  private chips: { c: Chip; x: number; e: HTMLElement }[] = [];
  /** Each chip's ring as last drawn (percent). */
  private left: number[] = [];
  private key = '';
  private over = -1;
  /** What the button went down on. */
  private pressed: Chip | null = null;
  private you = 0;
  /** When a chip was last clicked (ms). */
  private clicked = -Infinity;
  /** What the row is drawn at. */
  private scale = 1;

  /** `room`: how wide the row may be just now. */
  update(w: World, i: number, room = WARD_ROOM): void {
    const list: Chip[] = [...wardChips(w, i), ...buffChips(w, i)], key = `${i}|${room}|${list.map(same).join('|')}`;
    if (key === this.key) { this.times(list); return; }
    this.key = key; this.you = i; this.over = -1; this.tip.classList.remove('on');
    let x = 0;
    this.chips = list.map((c, n) => {
      if (n && c.click !== WARD_CLICK.held && list[n - 1].click !== c.click) x += APART;
      const e = mk('div', `wchip${isBuff(c) ? ' buff' : c.click === WARD_CLICK.worn ? ' worn' : ''}${c.els.length > 1 ? ' two' : ''}`, mk('div', 'face'));
      if (isBuff(c)) e.append(mk('div', 'time'));
      for (const icon of c.els.length ? c.els.slice(0, 2).map(elementName) : [isBuff(c) ? 'b-haste' : 'shield']) e.append(img(icon));
      if (c.seat >= MAX_SEATS) e.append(helmet());
      else if (c.seat !== i) { e.style.setProperty('--team', team(c.seat).light); e.style.setProperty('--fill', team(c.seat).dark); e.append(hat(c.seat)); }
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
    this.left = [];
    this.times(list);
  }

  /** The buffs' rings, as far round as their time goes. Writes only what changed. */
  private times(list: readonly Chip[]): void {
    list.forEach((c, n) => {
      if (!isBuff(c)) return;
      const q = Math.ceil(c.left * 100), e = this.chips[n].e;
      this.chips[n].c = c;
      if (q === this.left[n]) return;
      this.left[n] = q;
      e.style.setProperty('--p', `${q}%`);
      e.classList.toggle('last', c.left * STRUCT.auraTime <= LAST);
    });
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
  press(n: number): boolean {
    const mine = n >= 0 && !!this.onDrop;
    this.pressed = mine && performance.now() - this.clicked > CLICK_REST ? this.chips[n].c : null;
    return mine;
  }

  /** The button came up over chip n: what it went down on ends, if it is still the one there. */
  release(n: number): void {
    const p = this.pressed;
    this.pressed = null;
    const c = this.chips[n]?.c;
    if (!p || !c || same(p) !== same(c)) return;
    this.clicked = performance.now();
    if (!isBuff(c) && c.seat >= MAX_SEATS) this.onDrop?.(...allyClick(c.seat, c.stone));
    else this.onDrop?.(c.click, isBuff(c) ? c.n : wardClickOn(c.seat, c.stone));
  }
}
