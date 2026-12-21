/**
 * Display settings: the Esc menu's picture-quality rows (Settings), each a cut that buys frame time at a cost you can
 * see, so a player picks by eye. They persist in localStorage, and a URL option each (dev-options.ts) wins over it,
 * as the volumes do. A frame-rate counter rides along to judge them by.
 * why: code/2026-12-03-display-settings
 */
import { FOLIAGE_DENSITY } from '../world/foliage';
import { opt, optNum, setOpt } from '../dev-options';
import type { View3D } from './view3d';

const KEY = 'wizard-sim.display';

export const SCALES = [1, 0.85, 0.7, 0.5] as const;
export const SMOOTHING = [4, 2, 0] as const;
export const SHADOWS = { high: 4096, medium: 2048, low: 1024 } as const;
export const FOLIAGE = [1, 0.75, 0.5] as const;

export interface Display {
  /** The 3D picture's resolution, a share of the screen's (stretched to fit). */
  scale: number;
  /** MSAA samples on the world's picture. */
  msaa: number;
  shadows: keyof typeof SHADOWS;
  /** The share of the bushes' leaf cards drawn. */
  foliage: number;
  fps: boolean;
}

export const DEFAULT_DISPLAY: Display = { scale: 1, msaa: 4, shadows: 'high', foliage: 1, fps: false };

const oneOf = <T>(xs: readonly T[], v: unknown, d: T): T => (xs.includes(v as T) ? (v as T) : d);

/** What's saved, under what the URL says. */
export function loadDisplay(): Display {
  let s: Partial<Display> = {};
  try { s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Display>; } catch { /* blocked, or nothing saved */ }
  const d = DEFAULT_DISPLAY;
  return {
    scale: oneOf(SCALES, optNum('scale', s.scale ?? d.scale), d.scale),
    msaa: oneOf(SMOOTHING, optNum('msaa', s.msaa ?? d.msaa), d.msaa),
    shadows: oneOf(Object.keys(SHADOWS) as Display['shadows'][], opt('shadows') ?? s.shadows, d.shadows),
    foliage: oneOf(FOLIAGE, optNum('foliage', s.foliage ?? d.foliage), d.foliage),
    fps: opt('fps') !== null ? opt('fps') === '1' : !!s.fps,
  };
}

/** Put `d` in force on `view`. */
export function applyDisplay(view: View3D, d: Display): void {
  view.setRenderScale(d.scale);
  view.spells.stage.samples = d.msaa;
  view.setShadowSize(SHADOWS[d.shadows]);
  FOLIAGE_DENSITY.value = d.foliage;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
/** Step `v` through `xs` by `by`, round at the ends. */
const step = <T>(xs: readonly T[], v: T, by: number): T => xs[(xs.indexOf(v) + by + xs.length) % xs.length];

/** The Esc menu's display rows; each change applies at once, saves, and writes its URL option. */
export function displaySettings(view: View3D, d: Display, onFps: (on: boolean) => void) {
  const commit = (k: 'scale' | 'msaa' | 'shadows' | 'foliage' | 'fps', v: string | null) => {
    applyDisplay(view, d);
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* sandboxed: it lasts until a reload */ }
    setOpt(k, v);
  };
  const row = (label: string, blurb: string, value: () => string, adjust: (by: -1 | 1) => void) => ({ label, blurb, value, adjust });
  // the lists run best first, so the right arrow (+1) goes down in quality: flip it, so right means more
  return [
    row('Resolution', 'How sharp the 3D picture is drawn, as a share of the screen. Lower is softer and faster.', () => pct(d.scale),
      (by) => { d.scale = step(SCALES, d.scale as typeof SCALES[number], -by); commit('scale', d.scale === DEFAULT_DISPLAY.scale ? null : String(d.scale)); }),
    row('Edge smoothing', 'Smooths jagged edges (MSAA). Off is fastest; grass and leaf edges turn harder.', () => (d.msaa ? `${d.msaa}x` : 'OFF'),
      (by) => { d.msaa = step(SMOOTHING, d.msaa as typeof SMOOTHING[number], -by); commit('msaa', d.msaa === DEFAULT_DISPLAY.msaa ? null : String(d.msaa)); }),
    row('Shadows', 'Shadow detail. Lower is softer and blurrier at the edges.', () => d.shadows.toUpperCase(),
      (by) => { const ks = Object.keys(SHADOWS) as Display['shadows'][]; d.shadows = step(ks, d.shadows, -by); commit('shadows', d.shadows === DEFAULT_DISPLAY.shadows ? null : d.shadows); }),
    row('Foliage', 'How full the bushes and vines are drawn. Lower thins their leaves and flowers.', () => pct(d.foliage),
      (by) => { d.foliage = step(FOLIAGE, d.foliage as typeof FOLIAGE[number], -by); commit('foliage', d.foliage === DEFAULT_DISPLAY.foliage ? null : String(d.foliage)); }),
    row('Frame rate', 'Shows frames a second and the time a frame takes, top right, to judge the settings above by.', () => (d.fps ? 'SHOWN' : 'HIDDEN'),
      () => { d.fps = !d.fps; onFps(d.fps); commit('fps', d.fps ? '1' : null); }),
  ];
}

/** The frame-rate counter: a small box top right, updated twice a second. */
export class FpsMeter {
  private el = document.createElement('div');
  private n = 0;
  private t0 = 0;
  private busy = 0;
  constructor(host: HTMLElement) {
    this.el.style.cssText = 'position:absolute;top:40px;right:8px;z-index:5;font:12px monospace;color:#cfc9e6;background:#0a0810c0;padding:2px 6px;pointer-events:none;display:none';
    host.append(this.el);
  }
  set shown(on: boolean) { this.el.style.display = on ? '' : 'none'; }
  /** Once a frame: `now` its start, `cpu` the ms the frame's work took on the page. */
  frame(now: number, cpu: number): void {
    if (!this.t0) this.t0 = now;
    this.n++; this.busy += cpu;
    const dt = now - this.t0;
    if (dt < 500) return;
    this.el.textContent = `${Math.round((this.n * 1000) / dt)} fps  ${(dt / this.n).toFixed(1)} ms  (page ${(this.busy / this.n).toFixed(1)})`;
    this.n = 0; this.t0 = now; this.busy = 0;
  }
}
