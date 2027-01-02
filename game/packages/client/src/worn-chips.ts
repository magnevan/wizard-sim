/**
 * What you wear, by day: two brass sockets beside the rune keys, on the roads where there are items (sim worn.ts).
 * One lights up while it helps you. They are only looked at: changing them is for a camp's fire (camp-panel.ts). Under them, square and with its
 * number key (belt.ts), what you carry to use once (sim pocket.ts), lit when now would be a good time. Pointed at, each says what it does: at once
 * while it is calm, and in a fight only once the pointer has rested there, so that aiming across them shows nothing. While it is calm, a number
 * pressed on a thing becomes its key.
 * why: design/2026-12-30-point-at-an-item-to-read-it
 */
import { EL, JEWELS, OWNS, POCKET, POCKETS, elementName, freeBindings, jarOf, jarOpen, pocketBit, WARD_CLICK, WEARS, WEAR_SLOTS, concMax, jewelOf, jewelled, lacks, carries, pocketWorks, rodAt, settledConc, wears, wornIn, type WearId, type World } from '@wizard-sim/sim';
import { belt } from './belt';
import { queueIds } from './hud-core';
import { el as mk, img } from './hud-style';
import { ensureItemStyle, itemImg, pocketImg, saysOf } from './items-look';
import { wardChips } from './ward-chips';

/** A socket's size and the gap between two (base px), and s one stays lit after the boots took you somewhere. */
export const SOCKET = 50, SOCKET_GAP = 14;
const FLASH = 0.9;
/** The flask calls for you when so much of your runes or Concentration is gone. */
const LOW = 0.6;
/** In a fight the pointer has to lie still this long (s) before it says anything. */
export const REST = 0.5;

const cap = (el: number): string => { const n = elementName(el) as string; return n[0].toUpperCase() + n.slice(1); };
/** What seat `i`'s place `n` for something worn says: a name, whether it is a perfect one, what it does, and how it stands now ('' where nothing changes). */
export function wornSays(w: World, i: number, n: number): { name: string; perfect: boolean; says: string; now: string } {
  const k = wornIn(w, i, n);
  if (k < 0) return { name: 'Room for one more', perfect: false, says: 'You choose what to wear at a camp', now: '' };
  const { id, name } = WEARS[k], level = wears(w, i, id);
  const now = id === 'rod' ? `Now it is ${cap(rodAt(w, i))}` : id === 'crown' ? JEWELS.map((el) => [el, jewelOf(w, i, el)] as const).filter(([, j]) => j).map(([el, j]) => `${cap(el)}: ${j === 'lit' ? 'whole' : j === 'dim' ? 'half left' : 'used up'}`).join(', ') : '';
  return { name, perfect: level === OWNS.perfect, says: saysOf(k, level), now };
}

/** Is now a good time for thing `k`, which would do something? The chalk's is when every Sigil you have is taken, and the bottle is lit while it is open. */
const calls = (w: World, i: number, k: number): boolean => k === POCKET.salts || (k === POCKET.bottle ? jarOpen(w, i) : k === POCKET.chalk ? !freeBindings(w, i) : lacks(w, i) > LOW);

/** Does item `id` do something for seat `i` right now? `blinked`: s since its last Blink. */
export function helping(w: World, i: number, id: WearId, blinked: number): boolean {
  const s = w.seats, b = w.bodies, up = !b.downed[i], mine = jarOpen(w, i) ? [] : queueIds(w, i), next = (el: number): boolean => mine.includes(el);
  switch (id) {
    case 'stone': return next(EL.life);
    case 'finger': return next(EL.water);
    case 'rod': return next(rodAt(w, i));
    case 'crown': return mine.some((el) => jewelled(w, i, el));
    case 'boots': return blinked < FLASH;
    case 'page': return w.items!.helper.some((h, d) => h === i + 1 && b.downed[d] === 1);
    case 'cushion': return up && s.conc[i] < concMax(w, i) && settledConc(w, i) > 1;
    case 'oil': return w.zones.type.some((t, k) => t !== 0 && w.zones.owner[k] === i);
    case 'mirror': return wardChips(w, i).some((c) => c.click === WARD_CLICK.held);
    default: return false;
  }
}

const CSS = `
.sk { position: absolute; top: 0; width: ${SOCKET}px; height: ${SOCKET}px; border-radius: 50%; background: radial-gradient(circle at 50% 35%, #4a2c3a, #1a0d18); box-shadow: 0 0 0 3px #c98b3c, 0 0 0 5px #3a1c10, 0 3px 7px #000c; transition: box-shadow .18s; }
.sk.none { opacity: .45; } .sk.pf { --star: 15px; }
.sk img { position: absolute; inset: 6px; width: ${SOCKET - 12}px; height: ${SOCKET - 12}px; object-fit: contain; filter: drop-shadow(0 2px 2px #000); }
.sk.once { border-radius: 12px; } .sk .key { position: absolute; right: -3px; bottom: -8px; min-width: 22px; height: 22px; border-radius: 6px; background: #2a1420; box-shadow: 0 0 0 2px #c98b3c, 0 2px 3px #000a; color: #ffe2a0; font: 700 15px/22px Georgia, serif; text-align: center; }
.sk .in { position: absolute; left: -8px; right: -8px; top: -11px; display: flex; justify-content: center; } .sk .in img { position: static; width: 17px; height: 17px; margin: 0 -1px; }
.sk.hot .key { color: #fff; box-shadow: 0 0 0 2px #ffe2a0; }
.ph .sk ~ .tip { left: -6px; right: auto; bottom: 16px; width: 320px; box-sizing: border-box; white-space: normal; line-height: 1.4; font-size: 15px; }
.ph .sk ~ .tip i { color: #ffd97a; } .ph .sk ~ .tip .now { color: #cdb8a0; }
.sk.hot { box-shadow: 0 0 0 3px #ffe2a0, 0 0 0 5px #7c4312, 0 0 20px 6px #ffb84a; }
.sk.new { animation: sk-new .7s ease-out; } @keyframes sk-new { from { transform: scale(1.9); filter: brightness(2.4); } }
`;
let styled = false;

export class WornChips {
  readonly root = mk('div');
  /** What you carry to use once, with a place of its own. */
  readonly belt = mk('div');
  private readonly places = Array.from({ length: WEAR_SLOTS }, (_, n) => { const e = mk('div', 'sk none'); e.style.left = `${n * (SOCKET + SOCKET_GAP)}px`; e.onanimationend = () => e.classList.remove('new'); this.root.append(e); return e; });
  private readonly things = POCKETS.slice(1).map(() => { const e = mk('div', 'sk once'); e.style.display = 'none'; e.onanimationend = () => e.classList.remove('new'); this.belt.append(e); return e; });
  private readonly tip = mk('div', 'tip');
  private readonly wornTip = mk('div', 'tip');
  private carried = 0;
  /** What the bottle shows: nothing while it is open, for then it is all in the queue. */
  private jar = '';
  /** What the pointer is on: k, a thing to use once; -1 - n, the worn place n; 0: neither. */
  private over = 0;
  /** When (game s) the pointer last moved there, and the words shown ('' for none). */
  private from = 0; private said = '';
  /** No enemy is near and nothing is cast or queued: it says what it is at once, and a number gives a thing its key. */
  free = false;
  private readonly shown = this.places.map(() => '');
  private on = false;
  private blinkAt = -9;

  constructor() {
    if (!styled) { styled = true; ensureItemStyle(); document.head.append(mk('style', '', CSS)); }
    this.root.style.cssText = this.belt.style.cssText = 'position:absolute;display:none';
    this.belt.append(this.tip); this.root.append(this.wornTip);
  }

  /** Whether you wear or carry anything, and so it shows. */
  get any(): boolean { return this.on || this.carried > 0; }

  /** One of the step's events was your own Blink. */
  blinked(t: number): void { this.blinkAt = t; }

  update(w: World, i: number, t: number): void {
    const worn = this.places.map((_, n) => wornIn(w, i, n)), has = POCKETS.reduce((all, x, k) => (x && carries(w, i, k) ? all | pocketBit(k) : all), 0), on = worn.some((k) => k >= 0);
    if (on !== this.on) { this.on = on; this.root.style.display = on ? '' : 'none'; if (!on) this.shown.fill(''); }
    const jar = has & pocketBit(POCKET.bottle) && !jarOpen(w, i) ? jarOf(w, i).map((id) => elementName(id)).join() : '';
    if (jar !== this.jar) { this.jar = jar; this.lay(0); }
    if (has !== this.carried) { const was = this.carried; this.carried = has; this.lay(has & ~was); }
    if (has) this.things.forEach((e, n) => e.classList.toggle('hot', pocketWorks(w, i, n + 1) && calls(w, i, n + 1)));
    this.places.forEach((e, n) => {
      const k = worn[n], level = k < 0 ? 0 : wears(w, i, WEARS[k].id), key = `${k}.${level}`;
      if (key !== this.shown[n]) {
        this.shown[n] = key;
        e.className = `sk${k < 0 ? ' none' : ' new'}${level > 1 ? ' pf' : ''}`;
        e.replaceChildren(...(k < 0 ? [] : [itemImg(k, level)]));
      }
      e.classList.toggle('hot', k >= 0 && helping(w, i, WEARS[k].id, t - this.blinkAt));
    });
    if (this.over || this.said) this.tell(w, i, t);
  }

  /** The things carried stand in their keys' order, `fresh` ones popping in; one that is used leaves its place empty, so that nothing moves in a fight. */
  private lay(fresh: number): void {
    const row = this.things.map((_, n) => n + 1).sort((a, b) => belt.keyOf(a) - belt.keyOf(b));
    this.belt.style.display = this.carried ? '' : 'none';
    this.things.forEach((e, n) => {
      const k = n + 1;
      e.style.display = this.carried & pocketBit(k) ? '' : 'none';
      e.style.left = `${row.indexOf(k) * (SOCKET + SOCKET_GAP)}px`; e.classList.toggle('new', !!(fresh & pocketBit(k)));
      const full = k === POCKET.bottle && this.jar;
      e.replaceChildren(pocketImg(k, !!full), mk('div', 'key', String(belt.keyOf(k))), ...(full ? [mk('div', 'in', ...this.jar.split(',').map((x) => img(x)))] : []));
    });
    if (this.over > 0 && !(this.carried & pocketBit(this.over))) this.over = 0;
  }

  /** What lies under the pointer (CSS px in the window), as `over` counts them. */
  at(x: number, y: number): number {
    const on = (e: HTMLElement): boolean => { const r = e.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; };
    return this.carried && this.things.findIndex((e, n) => !!(this.carried & pocketBit(n + 1)) && on(e)) + 1 || (this.on ? -1 - this.places.findIndex(on) || 0 : 0);
  }

  /** The pointer came to lie on `over` at `t`. */
  hover(over: number, t = 0): void { this.over = over; this.from = t; }
  get pointed(): boolean { return this.over !== 0; }

  private tell(w: World, i: number, t: number): void {
    const o = this.free || t >= this.from + REST ? this.over : 0, x = o < 0 ? wornSays(w, i, -1 - o) : null, said = !o ? '' : x ? Object.values(x).join() : `${o}.${this.free}`;
    if (said === this.said) return;
    this.said = said; this.tip.classList.toggle('on', o > 0); this.wornTip.classList.toggle('on', o < 0);
    if (x) this.wornTip.replaceChildren(mk('b', '', x.name), ...(x.perfect ? [mk('i', '', ' Perfect')] : []), mk('br'), x.says, ...(x.now ? [mk('div', 'now', x.now)] : []));
    else if (o) this.tip.replaceChildren(mk('b', '', POCKETS[o]!.name), mk('br'), POCKETS[o]!.says, ...(this.free ? [mk('div', 'now', 'Press 1 to 5 now to change its key')] : []));
  }

  /** A number key with the pointer on a thing while it is calm: that is its key from now on. */
  number(n: number): boolean { if (this.over <= 0 || !this.free) return false; belt.bind(this.over, n); this.lay(0); return true; }
}
