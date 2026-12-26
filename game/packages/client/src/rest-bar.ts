/**
 * How rested you are (sim tired.ts), a thin bar along the bottom of the view, under the painted HUD, on the roads where wizards
 * tire: a marker goes from rested, at the right, through the tired stretch into the exhausted sliver at the left. The stretch it
 * stands in is lit. Pointing at a stretch says what it does. In the painted HUD's pieces (public/hud) and at its scale.
 * why: design/2026-12-26-tiredness-on-the-road
 */
import { TIRED, TIRED_STATE, tiredState, tiredness, type World } from '@wizard-sim/sim';
import { ensureHudStyle, hudUrl } from './hud-style';

/** The bar's size in the painted HUD's base px (as wide as it), what its frame takes of each end, and its gap to the view's bottom. */
const W = 1130, H = 20, END = 13, GAP = 5;
/** What the HUD makes room for under itself (base px). */
export const REST_ROOM = H + GAP + 4;
/** How far over it (base px) the pointer still counts as on it. */
const SLACK = 4;

const pct = (x: number): string => `${Math.round(x * 100)}%`;
/** The stretches from left to right: their name and what they do, by the numbers in play. */
const SAYS = [
  { state: TIRED_STATE.exhausted, cls: 'ex', name: 'Exhausted', text: (): string => `Runes come back ${pct(1 - TIRED.exhaustedRegen)} slower, you walk ${pct(1 - TIRED.exhaustedWalk)} slower, and your attuned runes are gone.` },
  { state: TIRED_STATE.tired, cls: 'ti', name: 'Tired', text: (): string => `Runes come back ${pct(1 - TIRED.regen)} slower.` },
  { state: TIRED_STATE.rested, cls: 're', name: 'Rested', text: (): string => 'Travelling and casting in fights tire you.' },
] as const;

const CSS = `
.rest { position: absolute; left: 0; bottom: 0; width: ${W}px; height: ${H}px; transform-origin: 0 100%; z-index: 5; pointer-events: none; user-select: none; -webkit-user-select: none; }
.rest .frame { position: absolute; inset: 0; border: solid transparent; border-width: 0 24px; border-image: url(${hudUrl('banner')}) 0 110 fill / 0 24.5px stretch; filter: drop-shadow(0 1px 3px #000a); }
.rest .in { position: absolute; left: ${END}px; right: ${END}px; top: 3px; bottom: 3px; border-radius: 7px; overflow: hidden; background: #160a16; }
.rest .s { position: absolute; top: 0; bottom: 0; background-size: 160% 118%; background-position: 50% 50%; }
.rest .ex { background-image: url(${hudUrl('fill-red')}); filter: saturate(.8) brightness(.5); }
.rest .ti { background-image: url(${hudUrl('fill-gold')}); filter: hue-rotate(-20deg) saturate(.85) brightness(.44); }
.rest .re { background: linear-gradient(#53395c, #35203f 55%, #281733); }
.rest .s + .s { box-shadow: inset 1.5px 0 0 #1a0d18; }
.rest .ex.on { filter: brightness(.92); } .rest .ti.on { filter: hue-rotate(-6deg) saturate(.88) brightness(.84); } .rest .re.on { background: linear-gradient(#7a5880, #503659 55%, #3f284a); }
.rest .s.over { filter: brightness(1.05); }
.rest .in::after { content: ''; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px #160a16, inset 0 1px 2px #160a16aa; }
.rest .mark { position: absolute; top: ${H / 2}px; width: 17px; height: 32px; margin: -16px 0 0 -8.5px; filter: drop-shadow(0 0 1px #1a0d18) drop-shadow(0 0 3px #ffe9b8cc) drop-shadow(0 1px 2px #000); }
.rest .mark svg { display: block; width: 100%; height: 100%; }
.rest .rest-tip { position: absolute; bottom: ${H + 10}px; padding: 5px 14px 6px; border-radius: 9px; background: #1a0d18ee; border: 1px solid #c98b3c; font-size: 16px; line-height: 1.35; white-space: nowrap; display: none; }
.rest .rest-tip.on { display: block; } .rest .rest-tip b { color: #ffdf9a; margin-right: .6em; }
`;
/** The marker: the frame's own cut gem, stood on end. */
const GEM = `<svg viewBox="0 0 24 44"><path d="M12 1 22.5 22 12 43 1.5 22Z" fill="#5c2410"/><path d="M12 4 4 22 12 20Z" fill="#fffbe6"/><path d="M12 4 20 22 12 20Z" fill="#ffd98a"/><path d="M4 22 12 40V20Z" fill="#e08a30"/><path d="M20 22 12 40V20Z" fill="#a94f1c"/></svg>`;

const mk = (cls: string, ...kids: Node[]): HTMLElement => { const e = document.createElement('div'); e.className = cls; e.append(...kids); return e; };
let styled = false;

export class RestBar {
  /** The view's canvas (a panel over it takes the pointer), and whether something covers the view. */
  field: HTMLElement | null = null;
  blocked: (() => boolean) | null = null;
  private readonly root = mk('ph rest');
  private readonly parts = SAYS.map((s) => mk(`s ${s.cls}`));
  private readonly mark = mk('mark');
  private readonly tip = mk('rest-tip');
  private k = 1;
  /** Its top left corner on the view (CSS px). */
  private x = 0;
  private y = 0;
  private over = -1;
  private drawn = '-';

  constructor(host: HTMLElement) {
    ensureHudStyle();
    if (!styled) { styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }
    this.mark.innerHTML = GEM;
    this.root.append(mk('frame'), mk('in', ...this.parts), this.mark, this.tip);
    this.root.hidden = true;
    host.append(this.root);
    const point = (e: PointerEvent): void => { this.over = this.at(e); };
    addEventListener('pointermove', point, { passive: true });
    addEventListener('pointerdown', point, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { this.over = -1; });
  }

  /** `hud`: where the painted HUD lies on the view, this bar's room under it included (CSS px). */
  place(hud: { x: number; y: number; w: number; h: number }): void {
    this.x = hud.x; this.k = hud.w / W; this.y = hud.y + hud.h - (GAP + H) * this.k;
    this.root.style.transform = `translate(${this.x}px, ${-GAP * this.k}px) scale(${this.k})`;
  }

  /** The stretch under the pointer, or -1. */
  private at(e: PointerEvent): number {
    if (this.root.hidden || this.blocked?.() || e.target !== this.field || (e.pointerType === 'mouse' && e.buttons)) return -1;
    const box = this.field!.getBoundingClientRect(), x = (e.clientX - box.left - this.x) / this.k, y = (e.clientY - box.top - this.y) / this.k;
    if (y < -SLACK || y > H + GAP || x < 0 || x > W) return -1;
    const left = 1 - (x - END) / (W - 2 * END); // how tired that place is
    return left >= TIRED.exhausted ? 0 : left >= TIRED.from ? 1 : 2;
  }

  /** `shown`: whether the painted HUD is. */
  update(w: World, seat: number, shown: boolean): void {
    const k = Math.round(tiredness(w, seat) * 1000) / 1000, on = tiredState(w, seat);
    const key = w.tired && shown ? `${k}|${on}|${this.over}|${Object.values(TIRED).join()}` : '';
    if (key === this.drawn) return;
    this.drawn = key;
    this.root.hidden = !key;
    if (!key) return;
    const ends = [0, 1 - TIRED.exhausted, 1 - TIRED.from, 1], px = (share: number): number => END + share * (W - 2 * END);
    this.parts.forEach((p, i) => {
      p.style.left = `${ends[i] * 100}%`; p.style.width = `${Math.max(0, ends[i + 1] - ends[i]) * 100}%`;
      p.classList.toggle('on', SAYS[i].state === on); p.classList.toggle('over', i === this.over);
    });
    this.mark.style.left = `${px(1 - k)}px`;
    this.tip.classList.toggle('on', this.over >= 0);
    if (this.over >= 0) {
      const s = SAYS[this.over], b = document.createElement('b'); b.textContent = s.name;
      this.tip.replaceChildren(b, s.text());
      // (over its stretch, and kept within the bar)
      const at = px((ends[this.over] + ends[this.over + 1]) / 2), half = this.tip.offsetWidth / 2;
      this.tip.style.left = `${Math.max(0, Math.min(W - 2 * half, at - half))}px`;
    }
  }
}
