/**
 * The party's pack (I) and the merchant's wares (X beside them, sim merchant.ts), in the painted HUD's frame and caps, on the right of
 * the view; and the line that says what a beaten fight left. The game goes on behind them. DOM like the rest of the HUD: laid out in
 * base px, scaled as a whole, and written to only when what it shows changed. A click on a panel is the panel's: it lies over the view, so
 * the wizard neither walks nor casts.
 * why: design/2026-12-26-one-pack-for-the-party
 */
import { ITEMS, WARES, byMerchant, folkLine, packHas, wareStop, type ItemId, type World } from '@wizard-sim/sim';
import { el as mk, ensureHudStyle, hudUrl } from './hud-style';

/** What each thing is called and does. */
const TEXT: Record<ItemId, { one: string; many: string; line: string }> = {
  coin: { one: 'Coin', many: 'Coins', line: '' },
  provisions: { one: 'Provisions', many: 'Provisions', line: 'One lights a fire for the night. One more cooks a meal.' },
  bell: { one: 'Bell', many: 'Bells', line: 'Stretch it between two points round your camp. It rings when something crosses it at night.' },
  snare: { one: 'Snare', many: 'Snares', line: 'Put it anywhere round your camp. It holds the first two to step in it.' },
};
const STOP = { none: 'Not for sale', full: 'Your pack is full', coin: 'Not enough coins' } as const;
/** s the line about new coins stays. */
const GAIN_S = 4;
/** Empty places for what you may find later. */
const EMPTY = 3;

export const ICONS: Record<ItemId, string> = {
  coin: '<ellipse cx="32" cy="34" rx="25" ry="25" fill="#6d3b0e"/><circle cx="32" cy="31" r="25" fill="url(#pk-gold)" stroke="#6d3b0e" stroke-width="2.5"/><circle cx="32" cy="31" r="18" fill="none" stroke="#a8661b" stroke-width="2.5"/><path d="M32 17l3.6 10.4L46 31l-10.4 3.6L32 45l-3.6-10.4L18 31l10.4-3.6z" fill="#fff3c4" stroke="#a8661b" stroke-width="1.5"/>',
  provisions: '<path d="M12 40c0-14 8-22 20-22s20 8 20 22c0 12-7 17-20 17S12 52 12 40z" fill="url(#pk-sack)" stroke="#442410" stroke-width="2.5"/><path d="M23 19c-4-6-3-10 1-13 4 3 12 3 16 0 4 3 5 7 1 13-5 3-13 3-18 0z" fill="#e9caa0" stroke="#442410" stroke-width="2.5"/><path d="M21 20c6 3 16 3 22 0" stroke="#c2342c" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M20 36c2-6 5-8 9-9" stroke="#f7dfb8" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M38 44a9 9 0 1 0 12 9 9 9 0 0 0-12-9z" fill="#d8402f" stroke="#54130d" stroke-width="2.5"/><path d="M42 44c0-4 2-6 5-7" stroke="#3c5a1f" stroke-width="3" fill="none"/>',
  bell: '<path d="M22 12c0-9 20-9 20 0" fill="none" stroke="#8d5a2c" stroke-width="4"/><path d="M32 11c11 0 14 9 15 20 .8 9 3 12 7 17H10c4-5 6.2-8 7-17 1-11 4-20 15-20z" fill="url(#pk-gold)" stroke="#5c300c" stroke-width="2.5"/><path d="M10 48h44" stroke="#5c300c" stroke-width="6" stroke-linecap="round"/><path d="M11 47h42" stroke="#f6c050" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="55" r="5.5" fill="#b06a1d" stroke="#5c300c" stroke-width="2.5"/><path d="M24 20c-3 6-3 12-4 17" stroke="#fff5cf" stroke-width="4" fill="none" stroke-linecap="round"/>',
  snare: '<g fill="none" stroke-linecap="round"><circle cx="25" cy="38" r="17" stroke="#3d2412" stroke-width="10"/><path d="M38 27L56 9" stroke="#3d2412" stroke-width="10"/><circle cx="25" cy="38" r="17" stroke="#dcae6e" stroke-width="6"/><path d="M38 27L56 9" stroke="#dcae6e" stroke-width="6"/><circle cx="25" cy="38" r="17" stroke="#8f5f2e" stroke-width="6" stroke-dasharray="1.6 5" stroke-linecap="butt"/><path d="M38 27L56 9" stroke="#8f5f2e" stroke-width="6" stroke-dasharray="1.6 5" stroke-linecap="butt"/></g><rect x="31" y="18" width="15" height="17" rx="5" transform="rotate(45 38.5 26.5)" fill="#c78a45" stroke="#3d2412" stroke-width="2.5"/><path d="M35 22l8 8M33 26l7 7" stroke="#f3d6a4" stroke-width="2.4"/>',
};
export const DEFS = '<svg width="0" height="0" style="position:absolute"><defs><linearGradient id="pk-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9a0"/><stop offset=".5" stop-color="#f0ab36"/><stop offset="1" stop-color="#a55d14"/></linearGradient><linearGradient id="pk-sack" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e0b98a"/><stop offset="1" stop-color="#7c4a26"/></linearGradient></defs></svg>';

const CSS = (): string => `
.pk { position: absolute; right: 0; top: 0; transform-origin: 100% 0; z-index: 5; user-select: none; -webkit-user-select: none; touch-action: none; cursor: default; pointer-events: auto; border: 34px solid transparent; border-left-width: 56px; border-right-width: 56px; border-image: url(${hudUrl('frame')}) 60 100 fill / 34px 56px; padding: 4px 30px 8px; }
.pk[hidden], .pk-gain[hidden] { display: none; }
.pk h1 { font-size: 26px; letter-spacing: 2px; margin: 0; font-weight: 700; text-shadow: 0 1px 2px #000; }
.pk h2 { font-size: 17px; letter-spacing: 1.6px; color: #e2bd84; margin: 16px 0 8px; font-weight: 700; }
.pk .top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.pk .coin, .pk .price, .pk-gain, .pk-gain .coin { display: flex; align-items: center; gap: 8px; font-size: 24px; font-weight: 700; color: #ffe2a0; text-shadow: 0 1px 2px #000; }
.pk .coin svg, .pk-gain svg { width: 32px; height: 32px; }
.pk .line { display: flex; gap: 14px; }
.pk .it { width: 128px; text-align: center; }
.pk .pic { position: relative; width: 112px; height: 106px; margin: 0 auto; background: url(${hudUrl('cap')}) 0 0 / 100% 100%; }
.pk .none .pic { background-image: url(${hudUrl('cap-down')}); opacity: .6; }
.pk .on .pic { background-image: url(${hudUrl('cap-lit')}); }
.pk .pic svg { position: absolute; left: 18px; top: 11px; width: 66px; height: 66px; filter: drop-shadow(0 3px 3px #000a); }
.pk .out .pic svg { filter: grayscale(.8) brightness(.6); }
.pk .cnt { position: absolute; right: 14px; bottom: 10px; font-weight: 700; font-size: 21px; text-shadow: 0 1px 3px #000, 0 0 5px #000; }
.pk .cnt small { font-size: 15px; color: #cdb893; }
.pk .nm { font-size: 18px; font-weight: 700; margin-top: 5px; }
.pk .about { margin-top: 12px; padding-top: 10px; border-top: 1px solid #a8743a88; font-size: 18px; line-height: 1.35; min-height: 58px; color: #e9d9bd; }
.pk .foot { min-height: 0; }
.pk .ware { display: grid; grid-template-columns: 84px 1fr auto; gap: 14px; align-items: center; padding: 7px 10px 7px 4px; border-radius: 12px; cursor: pointer; }
.pk .ware:hover { background: #ffb85222; box-shadow: inset 0 0 0 1px #e09a4a88; }
.pk .ware.no { cursor: default; background: none; box-shadow: none; }
.pk .ware.no .pic, .pk .ware.no .price { opacity: .55; }
.pk .ware .pic { width: 80px; height: 76px; }
.pk .ware:hover:not(.no) .pic { background-image: url(${hudUrl('cap-lit')}); }
.pk .ware:active:not(.no) .pic { background-image: url(${hudUrl('cap-down')}); }
.pk .ware .pic svg { left: 15px; top: 10px; width: 50px; height: 50px; }
.pk .ware b { font-size: 20px; }
.pk .ware p { margin: 1px 0 0; font-size: 16.5px; color: #d9c7a6; line-height: 1.25; }
.pk .have { color: #cdb893; font-size: 15.5px; }
.pk .price { gap: 6px; font-size: 22px; min-width: 78px; justify-content: flex-end; }
.pk .price svg { width: 26px; height: 26px; }
.pk-gain { position: absolute; right: 0; top: 0; transform-origin: 100% 0; z-index: 5; pointer-events: none; padding: 8px 18px 8px 12px; border-radius: 12px; background: #1a0d18ee; border: 2px solid #c98b3c; white-space: nowrap; }
.pk-gain small { font-size: 15px; font-weight: 400; color: #e9d9bd; }
`;

const picture = (id: ItemId): HTMLElement => { const e = mk('div', 'pic'); e.innerHTML = `<svg viewBox="0 0 64 64">${ICONS[id]}</svg>`; return e; };
const coins = (cls: string, text: string, id: ItemId = 'coin'): HTMLElement => { const e = mk('div', cls); e.innerHTML = `<svg viewBox="0 0 64 64">${ICONS[id]}</svg>`; e.append(text); return e; };
const gainOf = (id: ItemId, text: string): HTMLElement => coins('coin', text, id);
/** What the pack's picture shows: everything but the purse. */
const KEPT = ITEMS.filter((it) => it.id !== 'coin');

let styled = false;

export class PackPanel {
  /** Which of the two is open. */
  open: '' | 'pack' | 'shop' = '';
  /** Ware k was clicked. */
  onBuy: ((k: number) => void) | null = null;
  private readonly root = mk('div', 'ph pk');
  private readonly gain = mk('div', 'ph pk-gain');
  private drawn = '';
  /** The item whose line the pack shows. */
  private told: ItemId = KEPT[0].id;
  private world: World | null = null;
  private seat = 0;
  /** The room and the sim time last shown: a new room, or time gone back further than a rollback does, is a new game. */
  private def: World['def'] | null = null;
  private seen = 0;
  private purse: number[] = [];
  private gained: number[] = [];
  private gainT = -1;

  constructor(host: HTMLElement) {
    ensureHudStyle();
    if (!styled) { styled = true; document.head.append(mk('style', '', CSS())); const d = mk('div'); d.innerHTML = DEFS; document.body.append(d.firstChild!); }
    this.root.hidden = this.gain.hidden = true;
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    host.append(this.root, this.gain);
  }

  resize(sw: number, sh: number): void {
    const k = Math.min(sw / 1920, sh / 1080);
    this.root.style.transform = `translate(${-40 * k}px, ${150 * k}px) scale(${k})`;
    this.gain.style.transform = `translate(${-40 * k}px, ${60 * k}px) scale(${k})`;
  }

  /** The pack's key: opens it, or shuts whatever is open. */
  toggle(): void { this.open = this.open || !this.world?.pack ? '' : 'pack'; }

  /** The key for talking to somebody: the merchant's wares, open or shut again. True when it was for them. */
  talk(): boolean {
    if (!this.world || !byMerchant(this.world, this.seat)) return false;
    this.open = this.open === 'shop' ? '' : 'shop';
    return true;
  }

  /** Shuts whatever is open. True when something was. */
  shut(): boolean { const was = this.open !== ''; this.open = ''; return was; }

  /** One frame, at t (sim s). */
  update(w: World, seat: number, t: number): void {
    if (w !== this.world || w.def !== this.def || t < this.seen - 1) { this.purse = []; this.gainT = -1; this.gained = []; this.open = ''; }
    this.world = w; this.def = w.def; this.seat = seat; this.seen = t;
    if (!w.pack || (this.open === 'shop' && !byMerchant(w, seat))) this.open = '';
    this.purseLine(w, t);
    const has = w.pack && this.open ? ITEMS.map((it) => packHas(w, it.id)).join() : '', key = this.open && `${this.open}|${has}|${this.told}`;
    if (key === this.drawn) return;
    this.drawn = key;
    this.root.hidden = !this.open;
    if (this.open === 'pack') this.fillPack(w); else if (this.open === 'shop') this.fillShop(w);
  }

  /** What came in shows for a moment: coins, with how many you have now, and what people here hand you as they say so. */
  private purseLine(w: World, t: number): void {
    const n = ITEMS.map((it) => (w.pack ? packHas(w, it.id) : 0));
    const more = w.pack && this.purse.length ? n.map((k, q) => (ITEMS[q].id !== 'coin' && (this.open || !folkLine(w, [this.seat])) ? 0 : Math.max(0, k - this.purse[q]))) : [];
    if (more.some((k) => k > 0)) {
      this.gained = ITEMS.map((_, q) => (this.gainT >= 0 ? this.gained[q] ?? 0 : 0) + more[q]); this.gainT = t;
      const got = ITEMS.flatMap((it, q) => (this.gained[q] ? [gainOf(it.id, `+${this.gained[q]}`)] : [])), purse = this.gained[ITEMS.findIndex((it) => it.id === 'coin')];
      this.gain.replaceChildren(...got, mk('small', '', purse && got.length === 1 ? `${packHas(w, 'coin')} in your pack · I opens it` : 'In your pack · I opens it'));
      this.gain.hidden = false;
    }
    this.purse = w.pack ? n : [];
    if (this.gainT >= 0 && (t - this.gainT > GAIN_S || t < this.gainT - 1)) { this.gainT = -1; this.gain.hidden = true; }
  }

  private head(w: World, title: string): HTMLElement { return mk('div', 'top', mk('h1', '', title), coins('coin', String(packHas(w, 'coin')))); }

  private fillPack(w: World): void {
    this.root.style.width = '556px';
    const line = mk('div', 'line', ...KEPT.map((it) => {
      const n = packHas(w, it.id), p = picture(it.id), e = mk('div', `it${it.id === this.told ? ' on' : ''}${n ? '' : ' out'}`, p, mk('div', 'nm', TEXT[it.id].many));
      p.append(mk('div', 'cnt', String(n), mk('small', '', ` / ${it.cap}`)));
      e.onpointerenter = () => { this.told = it.id; };
      return e;
    }));
    const tell = TEXT[this.told];
    this.root.replaceChildren(this.head(w, 'Your party’s pack'), line, mk('h2', '', 'Found on the way'),
      mk('div', 'line', ...Array.from({ length: EMPTY }, () => mk('div', 'it none', mk('div', 'pic')))),
      mk('div', 'about', mk('b', '', `${tell.one}. `), tell.line));
  }

  private fillShop(w: World): void {
    this.root.style.width = '660px';
    this.root.replaceChildren(this.head(w, 'The merchant’s wares'), ...WARES.map((ware, k) => {
      const it = ITEMS.find((x) => x.id === ware.item)!, stop = wareStop(w, k), name = mk('div', '', mk('b', '', TEXT[it.id].one), mk('span', 'have', ` you have ${packHas(w, it.id)} of ${it.cap}`));
      const e = mk('div', `ware${stop ? ' no' : ''}`, picture(it.id), mk('div', '', name, mk('p', '', stop ? STOP[stop] : TEXT[it.id].line)), coins('price', String(ware.price)));
      if (!stop) e.onclick = () => this.onBuy?.(k);
      return e;
    }), mk('div', 'tip foot', 'Click to buy. Walk away to leave.'));
  }
}
