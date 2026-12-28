/**
 * The ground trial's strip (?mapsynth=0 or 1; world/mapsynth.ts): which ground is on screen, a switch (F8), the frame
 * rate, and "Time both", which plays the two in turn while you walk and says what each cost.
 */
import { type Diff, meanPm, onInRun } from './cost-measure';
import { opt, setOpt } from './dev-options';
import { h } from './panel-bar';
import { type FrameRec, prof } from './profiler';
import { msHere, msShown } from './world/mapsynth';

/** One stretch: how long, and how much of its start is dropped (the switch bakes the ground anew). */
export const LEG_MS = 5000, DROP_MS = 1200;
export const LEGS = 8;

export interface Leg { on: boolean; wall: number[]; gpu: number[] }
export interface Side { fps: number; slow: number; gpu: number }
export interface Verdict { today: Side; grown: Side; /** the grown ground's extra ms a frame, by the graphics card's own clock where it has one, else by the time between frames */ extra: Diff; by: 'gpu' | 'frame' }

const mean = (xs: readonly number[]): number => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN);
/** The frame time that one frame in a hundred is slower than. */
const slowest = (xs: readonly number[]): number => (xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * 0.99))] : NaN);

/** What the stretches say; they pair up 0-1, 2-3, ..., one of each ground in a pair, so a slow drift (heat) cancels out. */
export function verdict(legs: readonly Leg[]): Verdict {
  const side = (on: boolean): Side => {
    const own = legs.filter((l) => l.on === on), wall = own.flatMap((l) => l.wall);
    return { fps: 1000 / mean(wall), slow: slowest(wall), gpu: mean(own.flatMap((l) => l.gpu)) };
  };
  const by = legs.every((l) => l.gpu.length > 0) ? 'gpu' : 'frame', ds: number[] = [];
  for (let k = 0; k + 1 < legs.length; k += 2) {
    const [a, b] = legs[k].on ? [legs[k], legs[k + 1]] : [legs[k + 1], legs[k]];
    ds.push(by === 'gpu' ? mean(a.gpu) - mean(b.gpu) : mean(a.wall) - mean(b.wall));
  }
  return { today: side(false), grown: side(true), extra: meanPm(ds), by };
}

const n1 = (x: number): string => (Number.isFinite(x) ? x.toFixed(1) : '?');
export function verdictText(v: Verdict): string {
  const row = (name: string, s: Side) => `${name}: ${Math.round(s.fps)} fps, slowest 1% of frames ${n1(s.slow)} ms${Number.isFinite(s.gpu) ? `, graphics card ${n1(s.gpu)} ms a frame` : ''}`;
  const { mean: d, pm } = v.extra, what = v.by === 'gpu' ? 'on the graphics card' : 'between frames';
  const end = Math.abs(d) <= pm ? `No difference that shows over the noise (${d.toFixed(2)} ± ${pm.toFixed(2)} ms ${what}).`
    : `Mapsynth is ${Math.abs(d).toFixed(2)} ± ${pm.toFixed(2)} ms ${d > 0 ? 'slower' : 'faster'} a frame ${what}.`;
  return `${row('Today', v.today)}\n${row('Mapsynth', v.grown)}\n${end}`;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** All timed passes of a frame (NaN: none landed). */
const gpuOf = (f: FrameRec): number => { let s = 0, any = false; for (const v of f.gpu) if (!Number.isNaN(v)) { s += v; any = true; } return any ? s : NaN; };

export class MapsynthStrip {
  private readonly names = { off: h('button', 'tune-btn', 'Today'), on: h('button', 'tune-btn', 'Mapsynth') };
  private readonly rate = h('span', 'ms-rate');
  private readonly time = h('button', 'tune-btn', 'Time both');
  private readonly said = h('div', 'ms-said');
  private frames: number[] = [];
  private timing = false;

  constructor() {
    const css = h('style'), root = h('div', 'ms-strip'), row = h('div', 'ms-row');
    css.textContent = `
.ms-strip { position: fixed; top: 8px; left: 50%; transform: translateX(-50%); z-index: 21; font: 12px/1.45 ui-monospace, Consolas, monospace; color: #e8e4f0; background: rgba(20, 18, 32, 0.85); border: 1px solid #3a3450; border-radius: 6px; padding: 6px 8px; }
.ms-row { display: flex; gap: 6px; align-items: center; white-space: nowrap; }
.ms-rate { min-width: 52px; text-align: right; }
.ms-said { white-space: pre-line; max-width: 520px; }
.ms-said:not(:empty) { margin-top: 6px; }`;
    row.append('Ground (F8)', this.names.off, this.names.on, this.rate, this.time);
    root.append(row, this.said);
    document.head.append(css); document.body.append(root);
    // (a press here is not a cast)
    for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup'] as const) root.addEventListener(t, (e) => e.stopPropagation());
    const press = (b: HTMLButtonElement, f: () => void) => b.addEventListener('click', () => { b.blur(); if (!this.timing) f(); });
    press(this.names.off, () => this.show(false)); press(this.names.on, () => this.show(true));
    press(this.time, () => void this.run());
    addEventListener('keydown', (e) => { if (e.code === 'F8') { e.preventDefault(); if (!e.repeat && !this.timing) this.show(opt('mapsynth') !== '1'); } }, true);
    const tick = (now: number) => {
      requestAnimationFrame(tick);
      this.frames.push(now);
      while (this.frames[0] < now - 1000) this.frames.shift();
    };
    requestAnimationFrame(tick);
    setInterval(() => this.paint(), 250);
    this.paint();
  }

  private show(on: boolean): void { setOpt('mapsynth', on ? '1' : '0'); this.paint(); }

  private paint(): void {
    const on = msShown(), f = this.frames;
    this.names.on.classList.toggle('on', on); this.names.off.classList.toggle('on', !on);
    const span = f.length > 1 ? f[f.length - 1] - f[0] : 0;
    this.rate.textContent = !msHere() ? 'no wood here' : opt('mapsynth') === '1' && !on ? 'loading' : span ? `${Math.round(((f.length - 1) * 1000) / span)} fps` : '';
    this.time.disabled = this.timing || !msHere();
  }

  /** Both grounds in turn (today, Mapsynth, Mapsynth, today, ...), then the verdict; the switch is left as it was. */
  private async run(): Promise<void> {
    this.timing = true;
    const was = { side: opt('mapsynth') === '1', on: prof.on, keep: prof.keep }, legs: Leg[] = [];
    try {
      // the picture has to be in before the first stretch
      this.said.textContent = 'Loading the ground...';
      this.show(true);
      for (let i = 0; i < 100 && !msShown(); i++) await wait(100);
      if (!msShown()) { this.said.textContent = 'The Mapsynth ground did not load.'; return; }
      prof.keep = Infinity; prof.on = true;
      const seqs: { on: boolean; frames: FrameRec[] }[] = [];
      for (let k = 0; k < LEGS; k++) {
        const on = !onInRun(k);
        this.show(on);
        this.said.textContent = `Keep walking about. ${Math.round(((LEGS - k) * LEG_MS) / 1000)} s left.`;
        await wait(DROP_MS);
        const from = performance.now();
        await wait(LEG_MS - DROP_MS);
        if (document.hidden || !prof.on) { this.said.textContent = 'Stopped: the page was left, or the profiler was closed. Try once more.'; return; }
        seqs.push({ on, frames: prof.frames.filter((f) => f.t >= from) });
      }
      await wait(300);   // (the graphics card's times land a few frames late)
      for (const { on, frames } of seqs) legs.push({ on, wall: frames.map((f) => f.wall).filter((x) => !Number.isNaN(x)), gpu: frames.map(gpuOf).filter((x) => !Number.isNaN(x)) });
      this.said.textContent = verdictText(verdict(legs));
    } finally {
      prof.on = was.on; prof.keep = was.keep;
      if (!prof.on) prof.reset();
      this.show(was.side);
      this.timing = false; this.paint();
    }
  }
}
