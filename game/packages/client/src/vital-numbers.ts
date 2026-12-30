/**
 * Your health and Concentration as numbers, left of the rune keys, there also while all is full: what you have over the most you can have.
 * That most is gold while a Life ward or a cooked meal adds to it, and when it goes up what it went up by shows over it for a few seconds.
 * why: design/2026-12-30-health-and-concentration-numbers
 */
import { STRUCT, concMax, normalHp, type World } from '@wizard-sim/sim';
import { ensureHudStyle, el as mk, img } from './hud-style';
import { healthClass } from './self-marks';

/** The size of both rows together (base px), and how far each lies under the one before. */
export const NUMBERS = { w: 112, h: 104 };
const ROW_H = 74;
/** s the gain shows, and how dark a night's screen may be (0 to 1) for it to be seen. */
const SHOWS = 4, SEEN = 0.3;
/** A jump of the time by more than this (s) is another match or room: its maximum is no gain. */
const JUMP = 1;

const CSS = `
.vn-nums { position: absolute; width: ${NUMBERS.w}px; height: ${NUMBERS.h}px; font-variant-numeric: lining-nums tabular-nums; }
.vn-row { position: absolute; left: 0; right: 0; height: 30px; display: flex; justify-content: flex-end; align-items: baseline; white-space: nowrap; font-weight: 700; font-size: 28px; line-height: 30px; color: #fff0d2; -webkit-text-stroke: 3.5px #1a0d18; paint-order: stroke fill; text-shadow: 0 1px 3px #000; }
.vn-nums .vn-row img { position: static; flex: none; align-self: center; width: 26px; height: 26px; margin-right: 6px; filter: drop-shadow(0 1px 2px #000); }
.vn-health { color: #c8ffb4; } .vn-health.vn-half { color: #ffae42; } .vn-health.vn-low { color: #ff7a62; } .vn-conc.vn-low { color: #b9ab94; }
.vn-most { font-size: 20px; color: #fff0d2; } .vn-more .vn-most { color: #ffe066; }
.vn-gain { position: absolute; right: 0; bottom: 30px; font-size: 24px; line-height: 26px; color: #ffe066; opacity: 0; transition: opacity .5s; }
.vn-gain.vn-on { opacity: 1; transition: none; animation: vn-gain .35s ease-out; }
@keyframes vn-gain { from { transform: translateY(12px) scale(1.5); } }
`;
let styled = false;

/** Health as shown: 1 while any is left, 0 while you are down. */
export const shownHp = (hp: number): number => Math.max(0, Math.ceil(hp - 1e-6));

/** What the most of something last went up by, and how long that still shows. */
export class Gain {
  by = 0;
  private most = -1; private left = 0;
  /** Forgets the most: the next one seen is no gain, as is the first above 0 (a rune given says so itself). */
  forget(): void { this.most = -1; this.left = 0; }
  /** `dt` s went by, unseen while `dark`. Returns whether the gain shows. */
  step(most: number, dt: number, dark = false): boolean {
    if (!dark) this.left -= dt;
    const up = Math.round(most) - Math.round(this.most);
    if (this.most > 0 && up > 0) { this.by = up; this.left = SHOWS; } else if (up < 0) this.left = 0;
    this.most = most;
    return this.left > 0;
  }
}

/** One of the two: its sign, what you have, the most, and the gain over it. */
class Row {
  readonly root: HTMLElement;
  private readonly now = mk('span'); private readonly most = mk('span', 'vn-most'); private readonly gain = mk('div', 'vn-gain');
  private readonly gains = new Gain();
  private drawn = ''; private cls = ''; private on = false;
  constructor(sign: string, private readonly base: string) { this.root = mk('div', base, img(sign), this.now, this.most, this.gain); }
  forget(): void { this.gains.forget(); }
  set(now: number, most: number, cls: string, dt: number, dark: boolean): void {
    const text = `${now}/${Math.round(most)}`;
    if (text !== this.drawn) { this.drawn = text; this.now.textContent = `${now}`; this.most.textContent = `/${Math.round(most)}`; this.root.style.display = most > 0 ? '' : 'none'; }
    if (cls !== this.cls) { this.cls = cls; this.root.className = `${this.base} ${cls}`; }
    const on = this.gains.step(most, dt, dark), said = `+${this.gains.by}`;
    if (on && this.gain.textContent !== said) this.gain.textContent = said;
    if (on !== this.on) { this.on = on; this.gain.classList.toggle('vn-on', on); }
  }
}

export class VitalNumbers {
  readonly root: HTMLElement;
  private readonly health = new Row('health', 'vn-row vn-health'); private readonly conc = new Row('shield', 'vn-row vn-conc');
  private lastT = -1; private seat = -1;
  constructor() {
    ensureHudStyle();
    if (!styled) { styled = true; document.head.append(mk('style', '', CSS)); }
    this.conc.root.style.top = `${ROW_H}px`;
    this.root = mk('div', 'vn-nums', this.health.root, this.conc.root);
  }
  /** The HUD was away: what changed meanwhile is no gain. */
  forget(): void { this.lastT = -1; }
  /** One frame at `t` (sim s). */
  update(w: World, i: number, t: number): void {
    if (this.lastT < 0 || t < this.lastT || t - this.lastT > JUMP || i !== this.seat) { this.seat = i; this.lastT = t; this.health.forget(); this.conc.forget(); }
    const b = w.bodies, own = normalHp(w, i), hp = b.hp[i], dt = t - this.lastT, dark = (w.night?.dark[0] ?? 0) > SEEN, kind = healthClass(own > 0 ? hp / own : 0);
    this.lastT = t;
    this.health.set(shownHp(hp), b.maxHp[i], `${b.maxHp[i] > own + 0.5 ? 'vn-more ' : ''}${kind && `vn-${kind}`}`, dt, dark);
    const max = concMax(w, i), c = Math.max(0, Math.min(max, w.seats.conc[i]));
    this.conc.set(Math.floor(c + 1e-6), max, c <= STRUCT.reserve ? 'vn-low' : '', dt, dark);
  }
}
