/**
 * The people of a story give the party an item (sim story-gift.ts): a card on the right with its picture, its name and what it does, and the
 * thing itself over the hands of whoever takes it, while the view is in on them (view3d/moment-view.ts). A perfect one shines. It stays a
 * little longer than the moment, so that there is time to read it. DOM in the painted HUD's frame, laid out for a view of 1920 x 1080.
 * why: design/2026-12-29-items-from-stories
 */
import { GOT, OWNS, POCKETS, PRIZE, WEAR, WEARS, WEAR_SLOTS, moment, seatHas, wearNo, wears, wornIn, type World } from '@wizard-sim/sim';
import { belt } from './belt';
import { el as mk, ensureHudStyle, hudUrl } from './hud-style';
import { ensureItemStyle, itemImg, pocketImg, saysOf } from './items-look';

/** Ticks into a new land that it is there to be seen; how many at once mean that a match's own world has come in place of the one this page showed; s into the moment that it shows; s it stays after it, and with no moment at all; and u over their feet that the thing hangs. */
const SETTLED = 60, JUMP = 300, COMES = 0.7, STAYS = 3.5, ALONE = 7, OVER = 4.1;

const CSS = `
.gift { position: absolute; right: 0; top: 0; width: 690px; transform-origin: 100% 0; pointer-events: none; z-index: 6; text-align: center; border: 34px solid transparent; border-left-width: 56px; border-right-width: 56px; border-image: url(${hudUrl('frame')}) 60 100 fill / 34px 56px; padding: 4px 24px 14px; opacity: 0; transition: opacity .35s; }
.gift.on, .gift-up.on { opacity: 1; }
.gift .from { font-size: 23px; color: #d9c7a6; }
.gift .big { position: relative; width: 260px; height: 250px; margin: 8px auto 4px; } .gift .big img { position: absolute; inset: 8px; width: 244px; height: 234px; object-fit: contain; filter: drop-shadow(0 8px 10px #000a); }
.gift .nm { font-size: 42px; font-weight: 700; letter-spacing: 1px; text-shadow: 0 2px 4px #000; line-height: 1.15; } .gift .do { font-size: 25px; margin-top: 6px; line-height: 1.3; }
.gift .slots { display: flex; justify-content: center; align-items: center; gap: 16px; margin-top: 18px; padding-top: 16px; border-top: 1px solid #a8743a88; font-size: 21px; text-align: left; line-height: 1.3; } .gift .slots .wi { width: 78px; height: 74px; }
.gift .slots .mid { text-align: center; }
.gift .plus { margin: 12px auto 0; display: none; font-size: 24px; font-weight: 700; color: #ffe2a0; padding: 7px 20px; border-radius: 12px; background: #ffb8522a; box-shadow: inset 0 0 0 2px #ffc865; }
.gift.perfect .plus { display: inline-block; }
.gift.perfect .from { color: #ffdf8a; text-shadow: 0 0 14px #ffb52a; font-size: 30px; font-weight: 700; letter-spacing: 5px; }
.gift.perfect .nm { background: linear-gradient(#fff3c4, #f0ab36); -webkit-background-clip: text; background-clip: text; color: transparent; text-shadow: none; filter: drop-shadow(0 2px 2px #000); }
.gift .ray, .gift-up .ray { display: none; position: absolute; inset: -30%; background: repeating-conic-gradient(transparent 0, #ffd97a88 6deg 8deg, transparent 14deg 20deg); -webkit-mask-image: radial-gradient(circle, #000 25%, transparent 66%); mask-image: radial-gradient(circle, #000 25%, transparent 66%); animation: gift-turn 40s linear infinite; }
/* (the warm light behind it) */
.gift.perfect .big::before { content: ''; position: absolute; inset: -14%; border-radius: 50%; background: radial-gradient(circle, #ffd06a88, #ffb8402e 48%, transparent 70%); }
.gift.perfect .ray, .gift-up.perfect .ray { display: block; }
@keyframes gift-turn { to { transform: rotate(360deg); } }
.gift-up { position: absolute; left: 0; top: 0; width: 132px; height: 132px; margin: -66px 0 0 -66px; pointer-events: none; z-index: 4; opacity: 0; transition: opacity .3s; }
.gift-up::before { content: ''; position: absolute; inset: -34%; border-radius: 50%; background: radial-gradient(circle, #ffe9a866, transparent 66%); }
.gift-up img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; filter: drop-shadow(0 6px 6px #0009); }
`;
let styled = false;

export class GiftCard {
  private readonly card = mk('div', 'ph gift world');
  private readonly up = mk('div', 'gift-up world');
  private count = 0;
  private land = '';
  private seat = -1;
  private tick = 0;
  /** Which one is shown, and when it goes (s of `now`); -1: none. */
  private until = -1;
  private carried = false;
  private k = 1;

  constructor(host: HTMLElement) {
    ensureHudStyle(); ensureItemStyle();
    if (!styled) { styled = true; document.head.append(mk('style', '', CSS)); }
    host.append(this.up, this.card);
  }

  resize(sw: number, sh: number): void { this.k = Math.min(sw / 1920, sh / 1080); this.card.style.transform = `translate(${-120 * this.k}px, ${150 * this.k}px) scale(${this.k})`; }

  /** One frame. `now` in s; `at`: a body's place on the view, `h` u over its feet (CSS px). */
  update(w: World, seat: number, now: number, at: (i: number, h: number) => { x: number; y: number }): void {
    const it = w.items, n = it?.got[GOT.count] ?? 0;
    // (a page that comes in later, or back, isn't shown what was given before)
    // (one that came as they left goes on in the next land, once that is there to be seen)
    if (w.def.id !== this.land) { this.land = w.def.id; this.count = n; this.carried = this.until >= 0; }
    // (a page that joins or comes back has shown its own copy of the land till now)
    else if (seat !== this.seat || Math.abs(w.clock[0] - this.tick) > JUMP) this.count = n;
    this.seat = seat; this.tick = w.clock[0];
    if (this.carried) { this.until = now + ALONE; if (w.clock[0] > SETTLED) this.carried = false; }
    if (n < this.count) this.until = -1;
    if (n > this.count && it && seat >= 0 && it.prize[seat]) { this.fill(w, seat); this.until = now + ALONE; }
    this.count = n;
    const m = moment(w), mine = m?.name === 'gift' && this.until >= 0;
    if (mine) this.until = now + STAYS;
    if (now >= this.until) this.until = -1;
    this.card.classList.toggle('on', this.until >= 0 && (!mine || m.t >= COMES));
    this.up.classList.toggle('on', mine && m.t >= COMES && m.t < m.s - 0.4);
    if (mine) { const p = at(m.by, OVER); if (!Number.isNaN(p.x)) this.up.style.transform = `translate(${p.x}px, ${p.y - Math.sin(now * 2.2) * 4 * this.k}px) scale(${this.k})`; }
  }

  private fill(w: World, seat: number): void {
    const it = w.items!, k = it.got[GOT.item], item = WEARS[k], prize = it.prize[seat], thing = prize >= PRIZE.flask ? prize - PRIZE.flask + 1 : 0, once = POCKETS[thing], other = prize === PRIZE.other || !!once, all = k === wearNo('ladle');
    const level = prize === PRIZE.perfect || (other && seatHas(w, seat, k) === OWNS.perfect) ? OWNS.perfect : OWNS.plain, shines = prize === PRIZE.perfect;
    const slot = Array.from({ length: WEAR_SLOTS }, (_, n) => wornIn(w, seat, n)).indexOf(k), from = `From ${item.from}`;
    for (const e of [this.card, this.up]) e.classList.toggle('perfect', shines);
    const small = Array.from({ length: WEAR_SLOTS }, (_, n) => { const q = wornIn(w, seat, n), e = mk('div', `wi${n === slot ? ' lit' : ''}${q < 0 ? ' dn' : ''}`); if (q >= 0) { const l = wears(w, seat, WEARS[q].id); if (l > 1) e.classList.add('pf'); e.append(itemImg(q, l)); } return e; });
    const said = once ? [`You have ${item.name.replace(/^The /, 'the ')} already, so you get this instead`, `Press ${belt.keyOf(thing)} to use it`] : other ? ['You own this already', `So the pack gets ${WEAR.coins} coins`] : all ? ['You don’t need to wear it', 'It works for whoever cooks'] : slot >= 0 ? ['You put it on', 'Change it at camp'] : ['Both your places are taken', 'Change what you wear at camp'];
    const look = (): HTMLImageElement => (once ? pocketImg(thing) : itemImg(k, level));
    this.card.replaceChildren(
      mk('div', 'from', shines ? 'Perfect' : from), mk('div', 'big', mk('div', 'ray'), look()), mk('div', 'nm', once ? once.name : item.name),
      mk('div', 'do', once ? once.says : shines ? item.says[0] : saysOf(k, level)), mk('div', 'plus', `✦ ${item.plus}`),
      mk('div', 'slots', ...(all || other ? [] : small), mk('div', once ? 'mid' : '', mk('b', '', said[0]), mk('br'), said[1])));
    this.up.replaceChildren(mk('div', 'ray'), look());
  }
}
