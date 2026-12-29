/**
 * What you wear, by day: two brass sockets beside the rune keys, on the roads where there are items (sim worn.ts).
 * One lights up while it helps you. They are only looked at: changing them is for a camp's fire (camp-panel.ts).
 */
import { EL, WARD_CLICK, WEARS, WEAR_SLOTS, concMax, jewelled, rodAt, settledConc, wears, wornIn, type WearId, type World } from '@wizard-sim/sim';
import { queueIds } from './hud-core';
import { el as mk } from './hud-style';
import { ensureItemStyle, itemImg } from './items-look';
import { wardChips } from './ward-chips';

/** A socket's size and the gap between two (base px), and s one stays lit after the boots took you somewhere. */
export const SOCKET = 50, SOCKET_GAP = 14;
const FLASH = 0.9;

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
.sk.hot { box-shadow: 0 0 0 3px #ffe2a0, 0 0 0 5px #7c4312, 0 0 20px 6px #ffb84a; }
.sk.new { animation: sk-new .7s ease-out; } @keyframes sk-new { from { transform: scale(1.9); filter: brightness(2.4); } }
`;
let styled = false;

export class WornChips {
  readonly root = mk('div');
  private readonly at = Array.from({ length: WEAR_SLOTS }, (_, n) => { const e = mk('div', 'sk none'); e.style.left = `${n * (SOCKET + SOCKET_GAP)}px`; e.onanimationend = () => e.classList.remove('new'); this.root.append(e); return e; });
  private readonly shown = this.at.map(() => '');
  /** Whether anything is worn, and so shown. */
  on = false;
  private blinkAt = -9;

  constructor() {
    if (!styled) { styled = true; ensureItemStyle(); document.head.append(mk('style', '', CSS)); }
    this.root.style.cssText = 'position:absolute;display:none';
  }

  /** One of the step's events was your own Blink. */
  blinked(t: number): void { this.blinkAt = t; }

  update(w: World, i: number, t: number): void {
    const worn = this.at.map((_, n) => wornIn(w, i, n)), on = worn.some((k) => k >= 0);
    if (on !== this.on) { this.on = on; this.root.style.display = on ? '' : 'none'; if (!on) this.shown.fill(''); }
    if (!on) return;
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
}
