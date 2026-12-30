/**
 * A lesson's prompt (hud-core.ts `prompt`), left of the rune keys: one line and under it the keys as pictures, in the painted
 * HUD's own frame, lettering and caps (hud-style.ts). DOM like the rest of it: laid out in the same base px, scaled as a whole,
 * and written to only when what it shows changed. The top of the view stays clear: enemies come from there.
 * why: design/2026-12-21-battery-prompt-and-camera, design/2026-12-24-a-power-is-named-at-once
 */
import type { Element } from '@wizard-sim/rules';
import type { Cover } from './edge-marks-core';
import { promptAt } from './hud-core';
import { el as mk, ensureHudStyle, hudUrl, iconOf, img } from './hud-style';
import { circleBeat, groupsOf, pressAt, type Key, type Token } from './key-caps';
import { runeKeys } from './rune-keys';
import type { YardPrompt } from './yard-text';


const CSS = (): string => `
.ask { position: absolute; left: 0; top: 0; transform-origin: 0 0; pointer-events: none; user-select: none; width: max-content; transition: opacity .15s; text-align: center; border: solid transparent; border-image: url(${hudUrl('banner')}) 30 62 fill / 20px 41px; border-width: 20px 41px; }
.ask[hidden] { display: none; }
.ask .say { margin: -10px 9px -9px; font-size: 20px; line-height: 40px; font-weight: 700; letter-spacing: 1px; white-space: nowrap; text-shadow: 0 1px 2px #000; }
.ask.keys { border-image: url(${hudUrl('frame')}) 60 84 fill / 27px 38px; border-width: 27px 38px; padding: 0 9px; min-width: 200px; }
.ask.keys .say { margin: -11px 0 2px; line-height: 26px; }
.ask .row { display: flex; align-items: flex-start; justify-content: center; gap: 7px; margin: 0 0 -12px; min-height: 62px; }
.ask.bare .row { margin-top: -10px; }
.ask .does { align-self: center; margin-bottom: 12px; font-size: 16px; opacity: .8; }
.ask .sep { width: 18px; height: 50px; flex: none; }
.ask .k { position: relative; flex: none; height: 62px; }
.ask .k .f { position: relative; height: 50px; }
.ask .k .f > img { left: 0; top: 0; width: 100%; height: 100%; }
.ask .k .dn, .ask .k.down .up { opacity: 0; }
.ask .k.down .dn { opacity: 1; }
.ask .k.down .f { transform: translateY(2px); }
.ask .rune { width: 53px; }
.ask .rune .f .i { left: 7px; top: 11px; width: 31px; height: 31px; filter: drop-shadow(0 2px 2px rgba(0,0,0,.55)); }
.ask .rune .c { position: absolute; right: -3px; top: -4px; width: 26px; height: 26px; border-radius: 6px; background: linear-gradient(#3a2418, #1c0f12); border: 1px solid #c98b3c; box-shadow: 0 1px 2px #000; font: 700 19px/24px 'Palatino Linotype', Georgia, serif; color: #ffe2a0; }
.ask .word .f { min-width: 53px; padding: 0 17px; font-size: 19px; line-height: 48px; font-weight: 700; letter-spacing: .6px; color: #ffe2a0; text-shadow: 0 1px 2px #000; }
.ask .word .up, .ask .word .dn { position: absolute; inset: 0; border: 16px solid transparent; }
.ask .word .up { border-image: url(${hudUrl('cap')}) 34 fill; }
.ask .word .dn { border-image: url(${hudUrl('cap-lit')}) 34 fill; }
.ask .word span { position: relative; }
.ask .pic svg { display: block; height: 50px; overflow: visible; }
.ask .hold { position: absolute; left: 50%; bottom: 0; width: 46px; margin-left: -23px; height: 8px; border-radius: 4px; background: #120a12; border: 1px solid #8a5a2c; overflow: hidden; }
.ask .hold s { display: block; height: 100%; width: 100%; transform-origin: 0 0; transform: scaleX(0); background: linear-gradient(#ffd76a, #e09a1c); }
`;

const svg = (w: number, body: string): string => `<svg viewBox="0 0 ${w} 50" width="${w}" height="50">${body}</svg>`;
const BRONZE = '#c98b3c', DARK = '#1a0d18', PLUM = '#33203a';
/** A mouse seen from above, the button to press in orange, bright while pressed. */
export const mouse = (left: boolean): string => {
  const right = 'M19 5 h1 a13 13 0 0 1 13 13 v4 h-14 z', half = left ? '<g transform="matrix(-1 0 0 1 36 0)">' : '<g>';
  return svg(36, `<path d="M18 5 V-1" stroke="${BRONZE}" stroke-width="2.5" fill="none"/><rect x="2" y="4" width="32" height="44" rx="15" fill="${PLUM}" stroke="${DARK}" stroke-width="5"/>
<rect x="2" y="4" width="32" height="44" rx="15" fill="${PLUM}" stroke="${BRONZE}" stroke-width="2.4"/>${half}<path class="up" d="${right}" fill="#d0701c"/><path class="dn" d="${right}" fill="#ffc04a" style="filter:drop-shadow(0 0 4px #ff9a2a)"/></g>
<path d="M3 23 H33 M18 5 V23" stroke="${BRONZE}" stroke-width="1.8" fill="none"/>`);
};
export const THEN = '<svg viewBox="0 0 18 50" width="18" height="50"><path d="M2 25 H14 M9 19 L15 25 L9 31" stroke="#e0b06a" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PLUS = '<svg viewBox="0 0 18 50" width="18" height="50"><path d="M9 18 V32 M2 25 H16" stroke="#e0b06a" stroke-width="3" fill="none" stroke-linecap="round"/></svg>';
/** The circle you stand in to possess a defence, as it lies on the ground (view3d/battery.ts), beating with it. */
const CIRCLE = svg(66, '<g fill="none"><ellipse cx="33" cy="27" rx="30" ry="17" stroke="#7a2410" stroke-width="7"/><ellipse class="beat" cx="33" cy="27" rx="30" ry="17" stroke="#ffa040" stroke-width="4"/></g><path d="M33 34 V24 M33 27 q-9 0 -10 -7 q9 0 10 7 q1 -7 10 -7 q-1 7 -10 7" stroke="#ffe6b0" stroke-width="2" fill="#ffe6b0"/>');
/** Your own wizard, seen small, with the mouse's cursor on them: where to point. */
export const YOU = svg(44, `<g stroke="${DARK}" stroke-width="1.5" stroke-linejoin="round"><path d="M10 29 h18 l6 19 h-30 z" fill="#d8483a"/><circle cx="19" cy="25" r="7" fill="#f0c8a0"/><path d="M2 21 q17 -7 34 0 q-17 7 -34 0" fill="#d8483a"/><path d="M9 18 q4 -12 1 -16 q12 1 19 16 q-10 -4 -20 0" fill="#d8483a"/><path d="M9 18 q10 -4 20 0 l1 3 q-11 -4 -22 0 z" fill="#ffd860"/></g><path d="M24 22 v19 l5 -4 l4 8 l4 -2 l-4 -8 h7 z" fill="#fff" stroke="#000" stroke-width="1.5"/>`);
const SHIFT = '<svg viewBox="0 0 16 18" width="16" height="18" style="vertical-align:-2px;margin-right:6px"><path d="M8 1 L15 9 H11 V16 H5 V9 H1 Z" fill="none" stroke="#ffe2a0" stroke-width="2" stroke-linejoin="round"/></svg>';

const markup = (html: string, cls: string): HTMLElement => { const e = mk('div', cls); e.innerHTML = html; return e; };
/** A key whose cap carries a word. */
export const word = (text: string, before = ''): HTMLElement => { const s = markup(before, ''), w = mk('span'); w.append(...s.childNodes, text); return mk('div', 'k word', mk('div', 'f', mk('i', 'up'), mk('i', 'dn'), w)); };
const pic = (html: string): HTMLElement => mk('div', 'k pic', markup(html, 'f'));

function keyOf(key: Key): HTMLElement {
  switch (key) {
    case 'shift': return word('Shift', SHIFT);
    case 'space': return word('Space');
    case 'x': return word('X');
    case 'c': return word('C');
    case 'rmb': return pic(mouse(false));
    case 'lmb': return pic(mouse(true));
    case 'circle': return pic(CIRCLE);
    case 'you': return pic(YOU);
    default: return mk('div', 'k rune', mk('div', 'f', img('cap', 'up'), img('cap-lit', 'dn'), img(iconOf(key as Element), 'i')), mk('div', 'c', runeKeys.keyOf(key)));
  }
}

let styled = false;

export class PromptPanel {
  private readonly root = mk('div', 'ph ask');
  private keys: HTMLElement[] = [];
  private bars: (HTMLElement | null)[] = [];
  private beat: SVGElement | null = null;
  /** What each key was last drawn at: down, how full its hold is; and the circle's beat. */
  private drawn: number[] = [];
  private beatQ = -1;
  private glass = false;
  private showing = '';
  private paint = { x: 0, y: 0, w: 1, h: 1, k: 1 };
  /** Where the prompt now showing lies on the view (CSS px), or undefined for none. */
  lies: Cover | undefined;

  constructor(host: HTMLElement) {
    ensureHudStyle();
    if (!styled) { styled = true; document.head.append(mk('style', '', CSS())); }
    this.root.hidden = true;
    host.append(this.root);
  }

  /** `paint`: where the painted HUD lies, shown or not (CSS px). */
  resize(paint: { x: number; y: number; w: number; h: number; k: number }): void { this.paint = paint; if (this.showing) this.put(); }

  /** One frame, at t (sim s). */
  update(p: YardPrompt | undefined, t: number): void {
    const what = p ? `${p.head ?? ''}|${p.after ?? ''}|${JSON.stringify(p.keys)}|${runeKeys.version}` : '';
    if (what !== this.showing) {
      this.showing = what;
      this.root.hidden = !p;
      if (!p) { this.lies = undefined; this.root.replaceChildren(); this.keys = []; return; }
      this.fill(p.head, p.keys, p.after);
      this.put();
    }
    if (!p) return;
    const at = p.press ? { group: p.press === 'now' ? 0 : -1, k: 0 } : pressAt(p.keys, t), gs = groupsOf(p.keys);
    this.keys.forEach((e, n) => {
      // (a key that is pressed: 1; with a bar, 1 and up by how full it is. Where the work itself is told, the bar is that, pressed or not.)
      const down = at.group === gs[n], bar = this.bars[n], told = bar && p.done !== undefined;
      const full = told ? Math.round(p.done! * 40) : down && bar ? Math.round(at.k * 40) : 0, q = (down ? 1 : 0) + full * 2;
      if (q === this.drawn[n]) return;
      if (down !== (this.drawn[n] > 0 && this.drawn[n] % 2 === 1)) e.classList.toggle('down', down);
      if (bar) bar.style.transform = `scaleX(${full / 40})`;
      this.drawn[n] = q;
    });
    const b = this.beat ? Math.round(circleBeat(t) * 10) : -1;
    if (b !== this.beatQ) { this.beatQ = b; if (this.beat) this.beat.style.opacity = String(0.25 + b * 0.075); }
  }

  /** It turns to glass while whoever speaks stands behind it (`who`, CSS px). */
  makeRoom(who: Cover | undefined): void {
    const p = this.lies, over = !!p && !!who && p.x0 < who.x1 && p.x1 > who.x0 && p.y0 < who.y1 && p.y1 > who.y0;
    if (over !== this.glass) { this.glass = over; this.root.style.opacity = over ? '0.35' : ''; }
  }

  private fill(head: string | undefined, row: readonly Token[], after?: string): void {
    this.keys = []; this.bars = []; this.drawn = []; this.beatQ = -1;
    this.root.className = `ph ask${row.length ? ' keys' : ''}${head ? '' : ' bare'}`;
    const line = mk('div', 'row');
    for (const tok of row) {
      if (tok === 'then' || tok === 'plus') { line.append(markup(tok === 'then' ? THEN : PLUS, 'sep')); continue; }
      const e = keyOf(tok.key), bar = tok.hold ? mk('s') : null;
      if (bar) e.append(mk('div', 'hold', bar));
      line.append(e); this.keys.push(e); this.bars.push(bar); this.drawn.push(-1);
    }
    if (after) line.append(mk('span', 'does', after));
    this.root.replaceChildren(...(head ? [mk('div', 'say', head)] : []), ...(row.length ? [line] : []));
    this.beat = this.root.querySelector<SVGElement>('.beat');
  }

  /** Puts it in its place: measured only here, as it changes. */
  private put(): void {
    const k = this.paint.k, w = this.root.offsetWidth * k, h = this.root.offsetHeight * k, at = promptAt(this.paint, w, h);
    this.root.style.transform = `translate(${at.x}px, ${at.y}px) scale(${k})`;
    this.lies = { x0: at.x, y0: at.y, x1: at.x + w, y1: at.y + h };
  }
}
