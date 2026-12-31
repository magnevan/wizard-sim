/**
 * The wards that concern you and the buffs friends gave you, as a row of chips on the HUD with no words (pointing at one says what it is): first the
 * wards you keep up (each costs you Concentration), on yourself and on friends, then, past a divider, what friends keep up on you. A ward
 * is always a shield; a buff is always round, with a ring that empties with its time. One on a friend or from one is in that friend's
 * colour, one on a soldier in steel with a small helmet at its foot. (A buff of your own is among your Bindings, binding-rings.ts.) A click ends that ward or buff.
 * why: design/2026-12-29-the-screen-round-your-wizard
 */
import { ARCHETYPES, BUFF_CLICK, EL, MAX_SEATS, N_EL, STRUCT, T, TIDE, TIDE_CLICK, WARD, WARD_CLICK, allyClick, auraHolder, aurasOn, compile, elementName, holdsKing, isHaste, queueFromCounts, tideHere, tideOn, tideTurning, wardClickOn, wardsOn, type World } from '@wizard-sim/sim';
import * as X from './art/px';
import { CLICK_REST, el as mk, img } from './hud-style';

/** One ward on the row: which click ends it, the other wizard (yourself for your own ward) or a soldier's place (world.ts wearPlace) and what to call him, and its elements, most runes first. */
export interface WardChip { click: number; seat: number; stone: boolean; els: number[]; soldier?: string }

/**
 * One buff you wear: which of them it is (its place on you, as BUFF_CLICK counts), whose, its spell's name, its elements (none:
 * Haste), and the share of its time left.
 */
export interface BuffChip { click: typeof BUFF_CLICK; seat: number; n: number; title: string; els: number[]; left: number; /** Your tide stone, which a click turns: on or off. */ tide?: 'on' | 'off' }
type Chip = WardChip | BuffChip;
const isBuff = (c: Chip): c is BuffChip => c.click === BUFF_CLICK;
/** The last seconds of a buff, when its chip pulses. */
const LAST = 3;

/** A chip's size and the room each takes (base px), and between your own and your friends'. */
export const CHIP = 44, PITCH = 54;
const APART = 30;

/** What the HUD calls a body that wears your ward or buff: a wizard's colour, "the soldier", or Yrsa. */
export const wearerName = (w: World, i: number): string => (i < MAX_SEATS ? team(i).name : holdsKing(w, i) ? ARCHETYPES[w.bodies.arch[i]].name : `the ${ARCHETYPES[w.bodies.arch[i]].name.toLowerCase()}`);
/** The line round what stands on wizard `i`, in their colour; from MAX_SEATS on it is a soldier's, in steel. */
export const wearerLight = (i: number): string => (i < MAX_SEATS ? team(i).light : '#aebccb');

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
/** The elements of the aura at index `k`, most runes first. */
export const auraEls = (w: World, k: number): number[] => elsAt(w.seats.auraEls, k);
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

/** Seat i's tide stone (sim tide.ts), while the match has one: its ring fills until it turns. */
const tideChip = (w: World, i: number): BuffChip[] => {
  if (!tideHere()) return [];
  const on = tideOn(w, i), turning = tideTurning(w, i);
  return [{ click: BUFF_CLICK, seat: i, n: TIDE_CLICK, title: 'Tide stone', els: [EL.water, EL.cold], left: turning ? 1 - turning : 1, tide: on ? 'on' : 'off' }];
};
/** What the row shows of seat i's: its tide stone, its wards, and the buffs friends gave it. */
export const rowChips = (w: World, i: number): Chip[] => [...tideChip(w, i), ...wardChips(w, i), ...buffChips(w, i).filter((c) => c.seat !== i)];

/** What the chip says under the pointer. */
export function wardTip(c: Chip, you: number): string {
  if (isBuff(c) && c.tide) return c.left < 1 ? `Tide stone turning ${c.tide === 'on' ? 'off' : 'on'} · click to stop it` : c.tide === 'on' ? `Tide stone on: ${Math.round(TIDE.harm * 100)} % damage, Water and Cold control ${Math.round((TIDE.more - 1) * 100)} % more · click to turn it off` : `Tide stone off · click to be the support: ${Math.round(TIDE.harm * 100)} % damage, Water and Cold control ${Math.round((TIDE.more - 1) * 100)} % more`;
  if (isBuff(c)) return `${c.title} on you${c.seat === you ? '' : ` from ${team(c.seat).name}`} · click to end it`;
  const n = named(c);
  if (c.click === WARD_CLICK.worn) return `${n} on you from ${team(c.seat).name} · click to end it`;
  return `Your ${c.stone ? n[0].toLowerCase() + n.slice(1) : n} on ${c.soldier ?? (c.seat === you ? 'yourself' : team(c.seat).name)} · click to end it`;
}

/** A small steel helmet, for a soldier. */
function helmet(): HTMLElement {
  const e = mk('div', 'helmet');
  e.innerHTML = '<svg viewBox="0 0 20 20" width="20" height="20"><path d="M4 12 C4 5 7 2.5 10 2.5 C13 2.5 16 5 16 12 Z" fill="#c6d0dc" stroke="#14181f" stroke-width="1.6"/><path d="M10 2.5 L10 12" stroke="#e4ebf2" stroke-width="1.6"/><rect x="2" y="11.5" width="16" height="3.4" rx="1.6" fill="#8893a1" stroke="#14181f" stroke-width="1.6"/></svg>';
  return e;
}

/** What a chip shows, but for a buff's time: two chips alike in this are the same one. */
const same = (c: Chip): string => `${c.click}:${c.seat}:${isBuff(c) ? c.title + (c.tide ?? '') : Number(c.stone)}:${c.els.join('+')}`;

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
  /** What the row is drawn at, and how wide it is then (base px). */
  private scale = 1;
  width = 0;

  /** `room`: how wide the row may be: more chips than fit are drawn smaller. `after`: something of yours stands before it. */
  update(w: World, i: number, room: number, after: boolean): void {
    const list: Chip[] = rowChips(w, i), key = `${i}|${room}|${after}|${list.map(same).join('|')}`;
    if (key === this.key) { this.times(list); return; }
    this.key = key; this.you = i; this.over = -1; this.tip.classList.remove('on');
    let x = 0, theirs = false, line = -1;
    this.chips = list.map((c, n) => {
      if (!theirs && c.click !== WARD_CLICK.held && !(isBuff(c) && c.tide)) { theirs = true; if (after || n) { x += APART; line = x - APART / 2; } }
      const face = mk('div', 'face');
      if (!isBuff(c)) face.innerHTML = `<svg viewBox="0 0 42 49"><path d="M21 2 39.5 7.500V24C39.500 36 31 43 21 47 11 43 2.500 36 2.500 24V7.500Z" fill="#2b1622" stroke="${c.seat === i ? '#d8c8bc' : wearerLight(c.seat)}" stroke-width="3"/></svg>`;
      const e = mk('div', `wchip${isBuff(c) ? ` buff${c.tide ? ` tide ${c.tide}` : ''}` : c.click === WARD_CLICK.worn ? ' worn' : ''}${c.els.length > 1 ? ' two' : ''}`, face);
      if (isBuff(c)) e.append(mk('div', 'time'));
      for (const icon of c.els.length ? c.els.slice(0, 2).map(elementName) : [isBuff(c) ? 'b-haste' : 'shield']) e.append(img(icon));
      if (c.seat !== i) e.style.setProperty('--team', wearerLight(c.seat));
      if (c.seat >= MAX_SEATS) e.append(helmet());
      e.append(mk('div', 'x', isBuff(c) && c.tide ? '' : '✕'));
      e.style.left = `${x + (PITCH - CHIP) / 2}px`;
      const at = { c, x, e };
      x += PITCH;
      return at;
    });
    this.scale = Math.min(1, room / Math.max(1, x));
    this.width = x * this.scale;
    this.root.style.transform = this.scale < 1 ? `scale(${this.scale})` : '';
    this.tip.style.transform = this.scale < 1 ? `scale(${1 / this.scale})` : ''; // its words stay readable
    const extra: HTMLElement[] = [];
    if (line >= 0) { const l = mk('div', 'wline'); l.style.left = `${line}px`; extra.push(l); }
    this.root.replaceChildren(...extra, ...this.chips.map((c) => c.e), this.tip);
    this.left = [];
    this.times(list);
  }

  /** The buffs' rings, as far round as their time goes. Writes only what changed. */
  private times(list: readonly Chip[]): void {
    list.forEach((c, n) => {
      if (!isBuff(c)) return;
      const q = Math.ceil(c.left * 100), e = this.chips[n].e;
      this.chips[n].c = c;
      if (c.tide && n === this.over) { const says = wardTip(c, this.you); if (says !== this.tip.textContent) this.tip.textContent = says; } // (a click changes what the next one does)
      if (q === this.left[n]) return;
      this.left[n] = q;
      e.style.setProperty('--p', `${q}%`);
      e.classList.toggle('last', !c.tide && c.left * STRUCT.auraTime <= LAST);
      if (c.tide) { e.classList.toggle('turning', c.left < 1); e.lastElementChild!.textContent = c.left < 1 ? `${Math.ceil((1 - c.left) * TIDE.turns)}` : ''; } // (the seconds until it turns)
    });
  }

  /** The chip at (x, y) base px from the row's corner, or -1. */
  at(x: number, y: number): number {
    const u = x / this.scale, v = (y - CHIP) / this.scale + CHIP; // (it shrinks toward its lower left corner)
    return v < 0 || v > CHIP ? -1 : this.chips.findIndex((c) => u >= c.x && u < c.x + PITCH);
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
