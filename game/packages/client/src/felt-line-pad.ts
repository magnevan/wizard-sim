/**
 * Draws the pressure a player felt while their fight is shown again: the mouse's height on the whole screen is how pressed they were, so their
 * eyes stay on the fight. A scale at the side says what the heights mean, and the line grows on a strip over the replay. A click stops the
 * fight and the line: only then are there buttons, since reaching for one is no pressure.
 */
import { FeltDrawing, type FeltLine } from './felt-line';
import { h } from './panel-bar';

/** What the heights mean, from the bottom up. */
const WORDS = ['None', 'Some', 'A lot', 'Too much'] as const;
/** Parts of the screen's height left free over the scale and under it. */
const OVER = 0.2, UNDER = 0.14;
const GOLD = '#ffd860';

export const LINE_CSS = `
/* (in the corner beside the runes: enemies come down from the top) */
.cf-pad { display: none; width: min(300px, 24vw); height: 46px; cursor: pointer; pointer-events: auto; touch-action: none; border-radius: 5px; background: #0f0d1899; }
.cf-sign .back, .cf-sign .pause, .cf-sign.drawing .skip, .cf-sign.drawing .bar, .cf-sign.waits .pause { display: none; } .cf-sign.drawing .cf-pad { display: block; } .cf-sign.waits .back, .cf-sign.drawing:not(.waits) .pause { display: inline-block; }
.cf-sign.drawing:not(.waits) :is(.cf-pad, button) { pointer-events: none; } .cf-sign.drawing:not(.waits) > button { display: none; } .cf-sign .pause { color: #cdb9a0; }
.cf-sign.drawing { left: auto; right: 10px; top: auto; bottom: 12px; transform: none; max-width: 36vw; flex-wrap: wrap; justify-content: flex-end; gap: 6px 10px; padding: 6px 10px; } .cf-sign.drawing .cf-replay { flex-wrap: wrap; justify-content: flex-end; }
.cf-sign.drawing .named { display: none; } .cf-sign.waits .named { display: flex; align-items: center; position: fixed; left: 50%; top: 24vh; transform: translateX(-50%); box-sizing: border-box; width: max-content; max-width: 76vw; padding: 8px 18px; border-radius: 8px; background: #1a1726e6; text-align: center; } .cf-sign.waits .told { font-size: 18px; }
@media (max-width: 1100px) { .cf-sign.drawing { bottom: 150px; max-width: 60vw; } }
.cf-felt { position: fixed; left: 2.5vw; top: ${100 * OVER}vh; bottom: ${100 * UNDER}vh; width: 6px; z-index: 20; border-radius: 3px; background: linear-gradient(#ff7a3c, #ffd860 50%, #6fae7c); pointer-events: none; font: 15px/1 'Palatino Linotype', Palatino, Georgia, serif; color: #f3e6cc; text-shadow: 0 0 4px #000, 0 1px 2px #000; }
.cf-felt[hidden] { display: none; }
.cf-felt span { position: absolute; left: 18px; transform: translateY(50%); white-space: nowrap; padding: 3px 7px; border-radius: 5px; background: #1a172699; }
.cf-felt i { position: absolute; left: -7px; width: 20px; height: 20px; box-sizing: border-box; border-radius: 50%; transform: translateY(50%); background: #1a1726; border: 4px solid #fff; }
.cf .draws { margin: 8px 0 14px; } .cf .drawn { display: flex; gap: 8px; justify-content: center; margin-top: 6px; } .cf .drawn canvas { width: min(360px, 60vw); height: 54px; border-radius: 5px; background: #0f0d18; }
.cf .drawn div { display: flex; flex-direction: column; justify-content: space-between; text-align: right; font-size: 12px; color: #cdb9a0; }
`;

/** Draws a line over `secs`. `at`: how far the replay is; what lies ahead of it is fainter. */
function paint(c: HTMLCanvasElement, line: FeltLine, secs: number, at?: number): void {
  const s = devicePixelRatio, w = c.clientWidth, H = c.clientHeight, g = c.getContext('2d')!;
  if (!w || !H) return;
  if (c.width !== Math.round(w * s) || c.height !== Math.round(H * s)) { c.width = Math.round(w * s); c.height = Math.round(H * s); }
  const x = (t: number): number => (t / secs) * w, y = (v: number): number => H - 4 - (v / 100) * (H - 8);
  g.setTransform(s, 0, 0, s, 0, 0); g.clearRect(0, 0, w, H);
  g.fillStyle = '#4a4266'; for (let k = 0; k < WORDS.length; k++) g.fillRect(0, Math.round(y((100 * k) / (WORDS.length - 1))), w, 1);
  const stretch = (from: number, to: number, alpha: number): void => {
    g.save(); g.beginPath(); g.rect(x(from), 0, x(to) - x(from), H); g.clip(); g.globalAlpha = alpha; g.strokeStyle = g.fillStyle = GOLD; g.lineWidth = 2; g.lineJoin = 'round';
    for (let k = 0; k < line.v.length; k++) {
      if (line.v[k] === null) continue;
      const begin = k, p = new Path2D();
      for (; k < line.v.length && line.v[k] !== null; k++) p.lineTo(x(k * line.every), y(line.v[k]!));
      g.stroke(p);
      p.lineTo(x((k - 1) * line.every), H); p.lineTo(x(begin * line.every), H); g.globalAlpha = alpha * 0.22; g.fill(p); g.globalAlpha = alpha;
    }
    g.restore();
  };
  if (at === undefined) { stretch(0, secs, 1); return; }
  stretch(0, at, 1); stretch(at, secs, 0.35);
  g.fillStyle = '#fff'; g.fillRect(x(at) - 1, 0, 2, H);
}

/** A drawn line as a small picture on a card. */
export function linePicture(line: FeltLine, secs: number): HTMLElement {
  const c = h('canvas'), all = h('div', 'drawn'), ends = h('div');
  ends.append(h('span', '', WORDS.at(-1)), h('span', '', WORDS[0])); all.append(ends, c);
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'The pressure you drew');
  requestAnimationFrame(() => paint(c, line, secs));
  return all;
}

export class LinePad {
  /** Goes where the replay's bar is. */
  readonly strip = h('canvas', 'cf-pad');
  /** Stands over the game. */
  readonly scale = h('div', 'cf-felt');
  private mark = h('i');
  private drawing: FeltDrawing | null = null;
  /** The fight waits for a press before it plays. */
  private held = false;
  /** They stopped it themselves, rather than that it hasn't begun. */
  private begun = false;
  /** 0 to 1, as the mouse is. */
  private level = 0;

  /** `covered`: something lies over the game, and a press is meant for that. */
  constructor(covered: () => boolean) {
    this.scale.hidden = true;
    this.scale.append(...WORDS.map((w, k) => { const s = h('span', '', w); s.style.bottom = `${(100 * k) / (WORDS.length - 1)}%`; return s; }), this.mark);
    for (const kind of ['pointermove', 'pointerdown'] as const) addEventListener(kind, (e) => {
      this.level = Math.min(1, Math.max(0, (1 - UNDER - e.clientY / innerHeight) / (1 - UNDER - OVER)));
      if (kind === 'pointermove' || !this.on || covered() || !(e.target instanceof HTMLCanvasElement) || e.target === this.strip) return;
      e.preventDefault(); e.stopImmediatePropagation(); this.press();
    }, true);
  }

  get on(): boolean { return !!this.drawing; }
  get waits(): boolean { return this.on && this.held; }
  /** What they are told while they draw. */
  get says(): string { return this.begun ? 'Click anywhere to go on. Going back draws that stretch again.' : 'The fight plays again. Show how much pressure you felt at each moment: mouse up is more, mouse down is less. Click anywhere to begin.'; }

  /** `from`: the tick at which the replay begins; `old`: a line to draw over. */
  begin(from: number, old: FeltLine | null): void { this.drawing = new FeltDrawing(from, old); this.held = true; this.begun = false; this.scale.hidden = false; }
  /** Goes on, or stops. */
  press(): void { this.held = !this.held; this.begun = true; }
  /** After a step of the replay. */
  step(tick: number): void { if (!this.held) this.drawing?.put(tick, this.level); }
  /** Every frame: `at` of `secs` of the replay. */
  frame(at: number, secs: number): void { if (!this.drawing) return; this.mark.style.bottom = `${100 * this.level}%`; paint(this.strip, this.drawing.line, secs, at); }
  /** Done: the line, or null where hardly anything was drawn. */
  end(): FeltLine | null { const l = this.drawing?.done() ?? null; this.drawing = null; this.scale.hidden = true; return l; }
}
