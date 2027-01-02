/**
 * What you carry, left of your health on the HUD: the weapon in your hand, large, with the runes in it along its edge (grey while the next swing
 * can't pay for them), and small beside it the one you swap to and your off hand, each with its key. Pointed at, each says what it does: at once
 * while it is calm, in a fight once the pointer has rested there.
 * why: design/2027-01-02-weapons-you-carry
 */
import { elementName, type Loadout, type World } from '@wizard-sim/sim';
import { ARM_LOOK, OFF_LOOK, gearImg, gearNow, runesIn, type GearLook } from './gear-look';
import { el as mk, img } from './hud-style';
import { REST } from './worn-chips';

/** The block's size (base px), and its three squares in it: in hand, to swap to, the off hand. */
export const GEAR = { w: 184, h: 132 };
const MAIN = { x: 84, y: 16, s: 92 }, SIDE = 52, SPOTS = [[MAIN.x, MAIN.y, MAIN.s], [0, 0, SIDE], [0, 74, SIDE]] as const;

const CSS = `
.gc { position: absolute; z-index: 2; width: ${GEAR.w}px; height: ${GEAR.h}px; display: none; } .gc.on { display: block; }
.gc .sq { position: absolute; border-radius: 12px; background: radial-gradient(circle at 50% 35%, #4a2c3a, #1a0d18); box-shadow: 0 0 0 3px #c98b3c, 0 0 0 5px #3a1c10, 0 3px 7px #000c; }
.gc .sq > img { inset: 5px; width: calc(100% - 10px); height: calc(100% - 10px); object-fit: contain; filter: drop-shadow(0 2px 2px #000); }
.gc .sq.main { border-radius: 18px; box-shadow: 0 0 0 3px #ffe2a0, 0 0 0 6px #7c4312, 0 3px 9px #000c; } .gc .sq.main.hot { box-shadow: 0 0 0 3px #ffe2a0, 0 0 0 6px #7c4312, 0 0 18px 4px #ffb84a88; }
.gc .sq.away > img { opacity: .45; }
.gc .sq.held { box-shadow: 0 0 0 3px #ffe2a0, 0 0 0 5px #7c4312, 0 0 16px 4px #ffb84a; }
.gc .sq.new { animation: gc-new .25s ease-out; } @keyframes gc-new { from { transform: scale(1.25); filter: brightness(1.8); } }
.gc .sq:not(.main) > img { inset: 2px 2px 8px; width: calc(100% - 4px); height: calc(100% - 10px); }
.gc .key { position: absolute; right: -5px; bottom: -13px; min-width: 22px; padding: 0 5px; text-align: center; height: 20px; border-radius: 6px; background: #2a1420; box-shadow: 0 0 0 2px #c98b3c, 0 2px 3px #000a; color: #ffe2a0; font: 700 13px/20px Georgia, serif; }
.gc .inf { position: absolute; left: -10px; right: -10px; bottom: -15px; display: flex; justify-content: center; gap: 1px; }
.gc .inf span { position: relative; width: 31px; height: 31px; } .gc .inf.many span { width: 25px; height: 25px; } .gc .inf img { inset: 0; width: 100%; height: 100%; filter: drop-shadow(0 0 2px #000) drop-shadow(0 2px 2px #000); } .gc .inf .no img { filter: grayscale(1) brightness(.55); }
.gc .inf b { position: absolute; right: -3px; top: -7px; min-width: 17px; border-radius: 9px; background: #1a0d18; text-align: center; font: 700 15px/17px Georgia, serif; color: #fff; }
.gc-tip { position: absolute; z-index: 3; left: 0; bottom: ${GEAR.h + 22}px; width: 390px; box-sizing: border-box; padding: 12px 16px 13px; border-radius: 12px; background: #1d0f1ef2; box-shadow: 0 0 0 2px #c98b3c, 0 6px 18px #000c; font-size: 17px; line-height: 1.4; opacity: 0; transition: opacity .12s; pointer-events: none; }
.gc-tip.on { opacity: 1; } .gc-tip b.n { font-size: 21px; } .gc-tip .f { color: #e2bd84; } .gc-tip .but { color: #d9a88a; } .gc-tip hr { border: 0; border-top: 1px solid #a8743a88; margin: 9px 0 6px; }
.gc-tip .r { display: flex; gap: 8px; align-items: center; margin-top: 5px; } .gc-tip .r img { position: static; width: 26px; height: 26px; } .gc-tip .r.no { color: #a99a8c; } .gc-tip .r.no img { filter: grayscale(1) brightness(.6); }
`;
let styled = false;

export class GearChips {
  readonly root = mk('div', 'gc');
  private readonly squares = SPOTS.map(([x, y, s], k) => { const e = mk('div', `sq${k ? '' : ' main'}`); e.style.cssText = `left:${x}px;top:${y}px;width:${s}px;height:${s}px`; e.onanimationend = () => e.classList.remove('new'); this.root.append(e); return e; });
  private readonly tip = mk('div', 'gc-tip');
  private drawn: string[] = ['', '', ''];
  private said = ''; private over = -1; private from = 0;
  /** It is calm: the words come at once, and a click opens the choice. */
  free = false;
  /** Do you carry weapons you chose here? */
  on = false;

  constructor() {
    if (!styled) { styled = true; document.head.append(mk('style', '', CSS)); }
    this.root.append(this.tip);
  }

  /** Which square lies at (x, y), px of the window; -1 for none. */
  at(x: number, y: number): number {
    if (!this.on) return -1;
    return this.squares.findIndex((e) => { const r = e.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
  }
  hover(k: number, t = 0): void { if (k !== this.over) { this.over = k; this.from = t; } }
  get pointed(): boolean { return this.over >= 0; }

  update(w: World, i: number, t: number): void {
    const l = gearNow(w, i);
    if (!!l !== this.on) { this.on = !!l; this.root.classList.toggle('on', this.on); this.over = -1; }
    if (!l) return;
    const runes = runesIn(w, i), away = w.seats.guard[i] > 0 && !!ARM_LOOK[l.arm].but, held = w.seats.guardT[i] > 0 || w.gear!.still[i] > 0;
    this.draw(0, `${l.arm}|${runes.map((r) => `${r.el}.${r.n}.${r.paid}`)}`, String(l.arm), () => {
      const row = mk('div', `inf${runes.length > 3 ? ' many' : ''}`, ...runes.map((r) => mk('span', r.paid ? '' : 'no', img(elementName(r.el) as string), ...(r.n > 1 ? [mk('b', '', String(r.n))] : []))));
      return [gearImg(ARM_LOOK[l.arm]), row];
    });
    this.squares[0].classList.toggle('hot', runes.some((r) => r.paid));
    this.draw(1, String(l.other), String(l.other), () => [gearImg(ARM_LOOK[l.other]), mk('div', 'key', 'Tab')]);
    this.draw(2, String(l.off), String(l.off), () => (l.off ? [gearImg(OFF_LOOK[l.off]), mk('div', 'key', 'Space')] : []));
    this.squares[2].classList.toggle('away', away); this.squares[2].classList.toggle('held', held);
    this.words(w, i, l, away, t);
  }

  /** Fills square k if what it shows changed (`key`); `what` is the thing itself, which comes in with a flash. */
  private draw(k: number, key: string, what: string, parts: () => HTMLElement[]): void {
    const was = this.drawn[k];
    if (was === key) return;
    this.drawn[k] = key;
    this.squares[k].replaceChildren(...parts());
    if (was && was.split('|')[0] !== what) this.squares[k].classList.add('new');
  }

  private words(w: World, i: number, l: Loadout, away: boolean, t: number): void {
    if (t < this.from) this.from = t;
    const k = this.over >= 0 && (this.free || t - this.from >= REST) ? this.over : -1, runes = k === 0 ? runesIn(w, i) : [];
    const said = k < 0 ? '' : `${k}|${l.arm}|${l.other}|${l.off}|${away}|${this.free}|${runes.map((r) => `${r.el}.${r.n}.${r.paid}`)}`;
    if (said === this.said) return;
    this.said = said; this.tip.classList.toggle('on', k >= 0);
    if (k < 0) return;
    const look = [ARM_LOOK[l.arm], ARM_LOOK[l.other], OFF_LOOK[l.off]][k];
    this.tip.replaceChildren(...gearWords(look, ['in your hand', 'Tab swaps to it', 'in your other hand'][k]),
      ...(k === 0 ? [mk('hr'), ...(runes.length ? [mk('div', 'f', 'Infused with'), ...runes.map((r) => mk('div', `r${r.paid ? '' : ' no'}`, img(elementName(r.el) as string), mk('span', '', mk('b', '', r.name), r.paid ? ` ${r.does}` : ` ${r.does}. Too few runes left, so hits go without it`)))] : [mk('div', 'f', 'Plain steel, no runes in it')]),
        mk('hr'), mk('div', '', mk('span', 'f', `To ${runes.length ? 'change them' : 'infuse it'}: `), 'queue Sigil and any runes but Life, then Shift + right click')] : []),
      ...(k === 1 ? [mk('hr'), mk('div', 'f', 'The runes in the one you put away are gone')] : []),
      ...(k === 2 && away ? [mk('hr'), mk('div', 'f', `On your back while you hold the ${ARM_LOOK[l.arm].name.toLowerCase()}`)] : []),
      ...(this.free ? [mk('div', 'f', 'Click to choose your weapons')] : []));
  }
}

/** A thing's name, `where` it is, and what it does. */
export function gearWords(look: GearLook, where = ''): HTMLElement[] {
  return [mk('div', '', mk('b', 'n', look.name), ...(where ? [mk('span', 'f', ` ${where}`)] : [])), mk('div', '', look.says), ...(look.but ? [mk('div', 'but', look.but)] : [])];
}
