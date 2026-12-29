/**
 * What you wear, by day: two brass sockets on the top edge of the HUD's right panel, on the roads where there are items (sim worn.ts).
 * One lights up while it helps you. They are only looked at: changing them is for a camp's fire (camp-panel.ts). Beside them, square and with its
 * number key (belt.ts), what you carry to use once (sim pocket.ts), lit when now would be a good time. Pointed at, one says what it does, and a
 * number pressed then becomes its key.
 */
import { EL, POCKET, POCKETS, WARD_CLICK, WEARS, WEAR_SLOTS, concMax, jewelled, lacks, carries, pocketWorks, rodAt, settledConc, wears, wornIn, type WearId, type World } from '@wizard-sim/sim';
import { belt } from './belt';
import { queueIds } from './hud-core';
import { el as mk } from './hud-style';
import { ensureItemStyle, itemImg, pocketImg } from './items-look';
import { wardChips } from './ward-chips';

/** A socket's size and the gap between two (base px), and s one stays lit after the boots took you somewhere. */
export const SOCKET = 50, SOCKET_GAP = 14;
const FLASH = 0.9;
/** The flask calls for you when so much of your runes or Concentration is gone. */
const LOW = 0.6;

/** Does item `id` do something for seat `i` right now? `blinked`: s since its last Blink. */
export function helping(w: World, i: number, id: WearId, blinked: number): boolean {
  const s = w.seats, b = w.bodies, up = !b.downed[i], next = (el: number): boolean => queueIds(w, i).includes(el);
  switch (id) {
    case 'stone': return next(EL.life);
    case 'finger': return next(EL.water);
    case 'rod': return next(rodAt(w, i));
    case 'crown': return queueIds(w, i).some((el) => jewelled(w, i, el));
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
.sk.once { border-radius: 12px; } .sk .key { position: absolute; right: -9px; bottom: -8px; min-width: 22px; height: 22px; border-radius: 6px; background: #2a1420; box-shadow: 0 0 0 2px #c98b3c, 0 2px 3px #000a; color: #ffe2a0; font: 700 15px/22px Georgia, serif; text-align: center; }
.sk.hot .key { color: #fff; box-shadow: 0 0 0 2px #ffe2a0; }
.sk ~ .tip { left: auto; right: -270px; bottom: 16px; width: max-content; line-height: 1.4; font-size: 15px; text-align: right; }
.sk.hot { box-shadow: 0 0 0 3px #ffe2a0, 0 0 0 5px #7c4312, 0 0 20px 6px #ffb84a; }
.sk.new { animation: sk-new .7s ease-out; } @keyframes sk-new { from { transform: scale(1.9); filter: brightness(2.4); } }
`;
let styled = false;

export class WornChips {
  readonly root = mk('div');
  private readonly at = Array.from({ length: WEAR_SLOTS }, (_, n) => { const e = mk('div', 'sk none'); e.style.left = `${n * (SOCKET + SOCKET_GAP)}px`; e.onanimationend = () => e.classList.remove('new'); this.root.append(e); return e; });
  private readonly things = POCKETS.slice(1).map(() => { const e = mk('div', 'sk once'); e.style.display = 'none'; e.onanimationend = () => e.classList.remove('new'); this.root.append(e); return e; });
  private readonly tip = mk('div', 'tip');
  private carried = 0;
  /** The thing the pointer is on; 0: none. */
  private over = 0;
  private readonly shown = this.at.map(() => '');
  private on = false;
  private blinkAt = -9;

  constructor() {
    if (!styled) { styled = true; ensureItemStyle(); document.head.append(mk('style', '', CSS)); }
    this.root.style.cssText = 'position:absolute;display:none';
    this.root.append(this.tip);
  }

  /** One of the step's events was your own Blink. */
  blinked(t: number): void { this.blinkAt = t; }

  update(w: World, i: number, t: number): void {
    const worn = this.at.map((_, n) => wornIn(w, i, n)), has = POCKETS.reduce((all, x, k) => (x && carries(w, i, k) ? all | k : all), 0), on = has > 0 || worn.some((k) => k >= 0);
    if (on !== this.on) { this.on = on; this.root.style.display = on ? '' : 'none'; if (!on) this.shown.fill(''); }
    if (has !== this.carried) { const was = this.carried; this.carried = has; this.lay(has & ~was); }
    if (!on) return;
    if (has) this.things.forEach((e, n) => e.classList.toggle('hot', pocketWorks(w, i, n + 1) && (n + 1 === POCKET.salts || lacks(w, i) > LOW)));
    this.at.forEach((e, n) => {
      const k = worn[n], level = k < 0 ? 0 : wears(w, i, WEARS[k].id), key = `${k}.${level}`;
      if (key !== this.shown[n]) {
        this.shown[n] = key;
        e.className = `sk${k < 0 ? ' none' : ' new'}${level > 1 ? ' pf' : ''}`;
        e.replaceChildren(...(k < 0 ? [] : [itemImg(k, level)]));
      }
      e.classList.toggle('hot', k >= 0 && helping(w, i, WEARS[k].id, t - this.blinkAt));
    });
  }

  /** The things carried stand in their keys' order, `fresh` ones popping in; all of the row stays in the middle. */
  private lay(fresh: number): void {
    const shown = this.things.map((_, n) => n + 1).filter((k) => this.carried & k).sort((a, b) => belt.keyOf(a) - belt.keyOf(b)), x0 = WEAR_SLOTS * (SOCKET + SOCKET_GAP) + SOCKET_GAP;
    this.things.forEach((e, n) => {
      const k = n + 1, at = shown.indexOf(k);
      e.style.display = at < 0 ? 'none' : '';
      if (at < 0) return;
      e.style.left = `${x0 + at * (SOCKET + SOCKET_GAP)}px`; e.classList.toggle('new', !!(fresh & k));
      e.replaceChildren(pocketImg(k), mk('div', 'key', String(belt.keyOf(k))));
    });
    this.root.style.marginLeft = shown.length ? `${-(SOCKET_GAP + shown.length * (SOCKET + SOCKET_GAP)) / 2}px` : '';
    this.hover(this.carried & this.over ? this.over : 0);
  }

  /** The thing under the pointer (CSS px in the window), 0 for none. */
  thingAt(x: number, y: number): number {
    return this.on ? this.things.findIndex((e, n) => { if (!(this.carried & (n + 1))) return false; const r = e.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }) + 1 : 0;
  }

  hover(k: number): void {
    this.over = k; this.tip.classList.toggle('on', k > 0);
    if (!k) return;
    this.tip.replaceChildren(mk('b', '', POCKETS[k]!.name), mk('br'), POCKETS[k]!.says, mk('br'), 'Press 1 to 5 now to change its key');
  }

  /** A number key with the pointer on a thing: that is its key from now on. */
  number(n: number): boolean { if (!this.over) return false; belt.bind(this.over, n); this.lay(0); return true; }
}
