/**
 * The heat map (F8, or the Heat button): what on the screen the graphics card spends its time on. The picture freezes and is cut into
 * squares; each is timed on the card many times over (view3d/heat-probe.ts) and tinted, yellow where it takes its fair share of a
 * 60 fps frame and red from three times that (later in a very slow picture: heat-grid.ts redFrom), and the dearest ones are named by leaving out one kind of thing after another. Two
 * more views of the same frame: how many times each pixel is painted, and each draw call in a colour of its own. The game stands
 * still meanwhile (a match goes on). F9 sends the picture as it is shown, with the numbers. why: code/2026-12-31-heat-map
 */
import { h, type PanelButton } from './panel-bar';
import { blame, fairShare, gridOf, median, redFrom, scattered, tint, took, worst, type Grid, type Part } from './heat-grid';
import { HeatProbe, perSquare, type ProbeView } from './view3d/heat-probe';

export interface HeatHost {
  view(): ProbeView;
  /** Why it can't open now (the land is loading), or null. */
  refuses(): string | null;
  /** The game goes on behind it: a match. */
  goesOn(): boolean;
  onToggle(open: boolean): void;
  note(text: string): void;
}

export type HeatView = 'time' | 'paints' | 'draws';
const VIEWS: readonly [HeatView, string][] = [['time', 'Time'], ['paints', 'Overdraw'], ['draws', 'Draw calls']];
/** Times each square is timed, and each kind of thing left out of a dear one. */
const ROUNDS = 7, TRIES = 9;
/** Squares that get a name. */
const NAMED = 5;
/** ms of a frame spent on asking, and timings left with the card at once: enough that it never idles and slows its clock. */
const ASK_MS = 30, MOST_WAITING = 40;
/** The red end of the overdraw view. */
const MOST_PAINTS = 10;

const CSS = `
.heat { position: fixed; inset: 0; z-index: 20; background: #000; }
.heat canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.heat-box { position: absolute; left: 12px; bottom: 12px; width: 340px; background: rgba(20, 18, 32, 0.93); border: 1px solid #3a3450; border-radius: 6px; padding: 10px 12px; color: #e8e4f0; font: 13px/1.45 system-ui, sans-serif; }
.heat-box .tune-btn { margin-right: 4px; }
.heat-box p { margin: 8px 0 0; } .heat-box .dim { color: #a9a3bb; font-size: 12px; }
.heat-box ol { margin: 6px 0 0; padding-left: 20px; }
.heat-scale { height: 8px; margin-top: 8px; border-radius: 4px; }
.heat-tip { position: absolute; pointer-events: none; background: rgba(10, 8, 16, 0.92); color: #fff; padding: 4px 8px; border-radius: 4px; font: 12px/1.4 system-ui, sans-serif; white-space: pre; display: none; }
`;

/** What one look at a frame found. */
interface Found {
  grid: Grid;
  /** Each round's ms of each square, what an empty square costs taken off. */
  tries: number[][];
  ms: number[];
  whole: number[]; none: number[];
  round: number;
  /** Which kinds paint how much of each square (times a pixel), and all of them together. */
  kinds: Map<string, number[]>; layers: number[];
  named: Map<number, { kind: string; saves: number | null }>;
  done: boolean;
}

export class HeatMap {
  open = false;
  look: HeatView = 'time';
  found: Found | null = null;
  private probe: HeatProbe | null = null;
  private job: Generator<'land' | undefined, void> | null = null;
  private landing = false;
  private timers = true;
  private root: HTMLDivElement | null = null;
  /** Every draw call of the frame, in order. */
  private drawList: HeatProbe['draws'] = [];
  private canvas = h('canvas');
  private box = h('div', 'heat-box');
  private body = h('div');
  private tip = h('div', 'heat-tip');
  private tabs: HTMLButtonElement[] = [];
  /** The frame as it froze, and the two pixel views laid over it. */
  private still = document.createElement('canvas');
  private over: Partial<Record<HeatView, HTMLCanvasElement>> = {};
  private owner: ReturnType<HeatProbe['owners']> | null = null;
  private painted: ReturnType<HeatProbe['paints']> | null = null;

  constructor(private button: PanelButton, private host: HeatHost) {
    addEventListener('resize', () => this.hide());
  }

  /** A key pressed while it is open (caught by lazy-panels.ts HeatSlot, before the menu and the game). */
  key(e: KeyboardEvent): void {
    if (e.key === 'Escape') { e.preventDefault(); this.hide(); return; }
    if (e.code === 'KeyH') this.box.style.display = this.box.style.display ? '' : 'none';
    const v = VIEWS[Number(e.key) - 1]; if (v) { e.preventDefault(); this.show(v[0]); }
  }

  toggle(): void {
    if (this.open) { this.hide(); return; }
    const no = this.host.refuses(); if (no) { this.host.note(no); return; }
    if (!this.root) this.build();
    this.open = true; this.button.el.classList.add('on');
    this.found = null; this.over = {}; this.owner = null; this.painted = null; this.drawList = []; this.landing = false;
    this.probe = new HeatProbe(this.host.view()); this.timers = this.probe.timers;
    this.job = this.work(this.probe);
    this.host.onToggle(true);
  }

  hide(): void {
    if (!this.open) return;
    this.open = false; this.button.el.classList.remove('on');
    this.root!.style.display = 'none'; this.tip.style.display = 'none';
    this.job = null; this.probe?.dispose(); this.probe = null;
    this.found = null; this.over = {}; this.owner = null; this.painted = null; this.drawList = [];
    this.still.width = this.still.height = this.canvas.width = this.canvas.height = 1;   // (tens of MB at full size)
    this.host.onToggle(false);
  }

  show(v: HeatView): void { this.look = v; this.paint(); }

  /** Once a frame while open, in place of the game's own drawing. */
  frame(): void {
    const { probe } = this;
    if (!this.open || !probe || !this.job) return;
    // (a job that failed can't go on: the game comes back, and its loop tells of the error)
    try { this.step(probe); } catch (err) { this.hide(); throw err; }
  }

  private step(probe: HeatProbe): void {
    probe.poll();
    const t0 = performance.now();
    while (this.job && performance.now() - t0 < ASK_MS && probe.waiting < MOST_WAITING) {
      if (this.landing) { if (probe.waiting) return; this.landing = false; }
      const r = this.job.next();
      if (r.done) { this.job = null; probe.dispose(); this.probe = null; } else this.landing = r.value === 'land';
    }
  }

  /** The whole of it, a step at a time; 'land' waits for the timings asked for so far. */
  private *work(probe: HeatProbe): Generator<'land' | undefined, void> {
    const src = this.host.view().renderer.domElement;
    probe.show();
    this.still.width = this.canvas.width = src.width; this.still.height = this.canvas.height = src.height;
    this.still.getContext('2d')!.drawImage(src, 0, 0);   // (in the same task as the drawing: after it the canvas is empty)
    const grid = gridOf(src.width, src.height), n = grid.squares.length;
    const f: Found = this.found = { grid, tries: grid.squares.map(() => []), ms: grid.squares.map(() => NaN), whole: [], none: [], round: 0, kinds: new Map(), layers: [], named: new Map(), done: false };
    this.root!.style.display = ''; this.paint(); yield;
    this.owner = probe.owners(); this.drawList = probe.draws; yield;
    this.painted = probe.paints(); f.layers = perSquare(this.painted, grid.squares); this.paint(); yield;
    for (const kind of new Set(probe.draws.map((d) => d.kind))) { f.kinds.set(kind, perSquare(probe.paints(kind), grid.squares)); yield; }
    for (let i = 0; i < 10; i++) { probe.time('all', () => { /* the card gets up to speed */ }); yield; }
    for (let r = 0; r < ROUNDS; r++) {
      const got: number[] = [], none: number[] = [];
      for (const [i, k] of scattered(n).entries()) {
        if (i % 8 === 0) probe.time('none', (ms) => { if (ms >= 0) none.push(ms); });
        if (i % 24 === 0) probe.time('all', (ms) => { if (ms >= 0) f.whole.push(ms); });
        probe.time(grid.squares[k], (ms) => { got[k] = ms; });
        yield;
      }
      yield 'land';
      const base = median(none);   // (NaN when the card's clock was disturbed all through: the round is lost)
      f.none.push(...none);
      for (let k = 0; k < n; k++) if (got[k] - base > -Infinity) f.tries[k].push(got[k] - base);
      f.ms = f.tries.map((t) => median(t)); f.round = r + 1;
      this.paint(); yield;
    }
    // what a kind costs before its first pixel (its triangles) goes with it in every square: it is no part of the square's saving
    const dear = worst(f.ms, grid, NAMED), bare = new Map<string, number>();
    for (const kind of new Set(dear.flatMap((k) => this.parts(k).map((p) => p.kind)))) {
      const all: number[] = [], less: number[] = [];
      for (let i = 0; i < TRIES; i++) { probe.time('none', (ms) => { all[i] = ms; }); probe.time('none', (ms) => { less[i] = ms; }, new Set([kind])); yield; }
      yield 'land';
      bare.set(kind, median(all.map((ms, i) => ms - less[i]).filter((x) => !Number.isNaN(x))));
    }
    for (const k of dear) {
      const parts = this.parts(k), full: number[] = [], less = parts.map((): number[] => []);
      for (let i = 0; i < TRIES; i++) {
        probe.time(grid.squares[k], (ms) => { full[i] = ms; }); yield;
        for (const [j, p] of parts.entries()) { probe.time(grid.squares[k], (ms) => { less[j][i] = ms; }, new Set([p.kind])); yield; }
      }
      yield 'land';
      // (try by try, so that a card that slows down slows both)
      const b = blame(f.ms[k], parts.map((p, j) => ({ ...p, saves: took(less[j].map((ms, i) => full[i] - ms - (bare.get(p.kind) || 0)).filter((x) => !Number.isNaN(x))) })));
      if (b) f.named.set(k, b);
      this.paint(); yield;
    }
    f.done = true; this.paint();
  }

  /** The kinds that paint in square k, what paints most there first. */
  private parts(k: number): Part[] {
    const f = this.found!, all = f.layers[k] || 1;
    return [...f.kinds].map(([kind, by]) => ({ kind, share: by[k] / all })).filter((p) => p.share > 0.03).sort((a, b) => b.share - a.share).slice(0, 5);
  }

  /** The squares the view shown names, dearest first, each with its words. */
  private listed(): { k: number; text: string }[] {
    const f = this.found!;
    if (this.look === 'time') return worst(f.ms, f.grid, NAMED).map((k) => {
      const b = f.named.get(k), ms = `${f.ms[k].toFixed(2)} ms`;
      return { k, text: !b ? ms : b.saves === null ? `${ms}, mostly ${b.kind}` : `${b.kind}: ${Math.min(b.saves, f.ms[k]).toFixed(2)} of ${ms}` };
    });
    if (this.look === 'paints') return worst(f.layers, f.grid, NAMED).filter((k) => f.layers[k] >= 2).map((k) => ({ k, text: `painted ${f.layers[k].toFixed(1)} times, most by ${this.parts(k)[0]?.kind ?? 'unknown'}` }));
    return [];
  }

  /** The numbers under the picture, as text: the panel's lines and a report's rows. */
  private lines(v: HeatView): string[] {
    const f = this.found; if (!f) return [];
    if (v === 'time') {
      if (!f.round) return ['Counting what is in the picture ...'];
      const whole = median(f.whole), none = median(f.none), sum = f.ms.reduce((a, b) => a + b, 0), off = Math.abs(sum - (whole - none)) > 0.25 * (whole - none);
      return [
        `The picture takes the graphics card ${whole.toFixed(1)} ms. ${none.toFixed(1)} of it has no place on the screen (triangles, smoothing edges, full-screen copies). The sun's shadows come on top.`,
        ...(this.timers ? [] : ['This browser has no clock on the graphics card, so the times are rough.']),
        ...(off ? [`The squares add up to ${sum.toFixed(1)} ms, not ${(whole - none).toFixed(1)}, so trust which is worse more than by how much.`] : []),
      ];
    }
    if (v === 'paints') return f.layers.length ? [`Each pixel is painted ${(f.layers.reduce((a, b) => a + b, 0) / f.layers.length).toFixed(1)} times on average. The see-through gaps in leaves and grass cost time too, but aren't counted.`] : [];
    const by = new Map<string, number>(); for (const d of this.drawList) by.set(d.kind, (by.get(d.kind) ?? 0) + 1);
    return [`${this.drawList.length} draw calls in the picture, without the shadows.`, [...by].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} ${n}`).join(', ')];
  }

  /** For a report's state: what each view found. */
  rows(): [string, string][] {
    if (!this.found) return [];
    const keep = this.look, out: [string, string][] = [['heat map', `shown: ${VIEWS.find(([v]) => v === keep)![1]}, ${this.found.grid.cols} x ${this.found.grid.rows} squares, ${this.found.round} of ${ROUNDS} rounds`]];
    for (const [v, label] of VIEWS) { this.look = v; out.push([`heat map, ${label.toLowerCase()}`, [...this.lines(v), ...this.listed().map((l) => l.text)].join(' | ')]); }
    this.look = keep;
    return out;
  }

  /** The picture as shown, at most 1280 px wide. */
  picture(): HTMLCanvasElement {
    const k = Math.min(1, 1280 / this.canvas.width), c = document.createElement('canvas');
    c.width = Math.round(this.canvas.width * k); c.height = Math.round(this.canvas.height * k);
    c.getContext('2d')!.drawImage(this.canvas, 0, 0, c.width, c.height);
    return c;
  }

  /** One of the two pixel views as a picture, made when first looked at. */
  private pixels(v: 'paints' | 'draws'): HTMLCanvasElement | null {
    const img = v === 'paints' ? this.painted : this.owner;
    if (!img) return null;
    if (this.over[v]) return this.over[v]!;
    const c = document.createElement('canvas'), g = c.getContext('2d')!, d = g.createImageData(c.width = img.width, c.height = img.height), to = new Uint32Array(d.data.buffer);
    const colour = (n: number): number => {
      const [r, gr, b, a] = !n ? [0, 0, 0, 0] : v === 'paints' ? [...ramp((n - 1) / (MOST_PAINTS - 1)), 215] : [...hue((n * 0.618034) % 1), 190];
      return (a << 24 | b << 16 | gr << 8 | r) >>> 0;
    };
    const known = new Map<number, number>();
    for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
      const n = img.n[y * img.width + x]; let q = known.get(n); if (q === undefined) known.set(n, (q = colour(n)));
      to[(img.height - 1 - y) * img.width + x] = q;
    }
    g.putImageData(d, 0, 0);
    return (this.over[v] = c);
  }

  private build(): void {
    const st = h('style'); st.textContent = CSS; document.head.append(st);
    this.root = h('div', 'heat'); this.root.style.display = 'none';
    const { box } = this, row = h('div');
    for (const [k, [v, label]] of VIEWS.entries()) {
      const b = h('button', 'tune-btn', `${k + 1} ${label}`); b.addEventListener('click', () => { b.blur(); this.show(v); });
      this.tabs.push(b); row.append(b);
    }
    box.append(row, this.body);
    this.root.append(this.canvas, box, this.tip);
    for (const e of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'wheel', 'contextmenu'] as const) this.root.addEventListener(e, (ev) => { ev.stopPropagation(); if (e === 'contextmenu') ev.preventDefault(); });
    this.canvas.addEventListener('pointermove', (e) => this.point(e));
    this.canvas.addEventListener('pointerleave', () => { this.tip.style.display = 'none'; });
    document.body.append(this.root);
  }

  /** What is under the cursor: its square's time, how often it is painted, and the draw that painted it last. */
  private point(e: PointerEvent): void {
    const f = this.found; if (!f) return;
    const u = e.clientX / innerWidth, v = 1 - e.clientY / innerHeight, { cols, rows } = f.grid, k = Math.min(rows - 1, Math.floor(v * rows)) * cols + Math.min(cols - 1, Math.floor(u * cols));
    const at = (i: { width: number; height: number; n: ArrayLike<number> } | null) => (i ? i.n[Math.min(i.height - 1, Math.floor(v * i.height)) * i.width + Math.min(i.width - 1, Math.floor(u * i.width))] : 0);
    const d = this.drawList[at(this.owner) - 1], out: string[] = [];
    if (d) out.push(`${d.kind}${d.name && !d.kind.includes(d.name) ? ` (${d.name})` : ''}, ${d.triangles < 1000 ? d.triangles : `${(d.triangles / 1000).toFixed(1)}k`} triangles in its draw call`);
    if (this.painted) out.push(`painted ${at(this.painted) === 1 ? 'once' : `${at(this.painted)} times`}`);
    if (f.round) { const t = took(f.tries[k]); out.push(`this square: ${t.ms.toFixed(2)} ms${Number.isFinite(t.pm) ? ` ± ${t.pm.toFixed(2)}` : ''}`); }
    this.tip.textContent = out.join('\n');
    Object.assign(this.tip.style, { display: out.length ? 'block' : 'none', left: '0', top: '0' });
    const { offsetWidth: tw, offsetHeight: th } = this.tip;   // (measured where nothing squeezes it)
    Object.assign(this.tip.style, { left: `${Math.max(0, Math.min(e.clientX + 14, innerWidth - tw - 4))}px`, top: `${Math.min(e.clientY + 14, innerHeight - th - 4)}px` });
  }

  private paint(): void {
    const f = this.found; if (!f || !this.open) return;
    const { canvas: c, look } = this, g = c.getContext('2d')!, { cols, rows, squares } = f.grid;
    g.globalAlpha = 1; g.drawImage(this.still, 0, 0);
    // (the picture half grey under the colours, so its own reds and yellows aren't read as heat)
    g.globalCompositeOperation = 'saturation'; g.globalAlpha = 0.75; g.fillStyle = '#808080'; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    const place = (k: number): [number, number, number, number] => { const x = Math.round((k % cols) * c.width / cols), y = Math.round((rows - 1 - Math.floor(k / cols)) * c.height / rows); return [x, y, Math.round((k % cols + 1) * c.width / cols) - x, Math.round((rows - Math.floor(k / cols)) * c.height / rows) - y]; };
    const red = redFrom(f.ms);
    if (look === 'time') { if (f.round) for (let k = 0; k < squares.length; k++) { const [r, gr, b, a] = tint(f.ms[k] / red); g.fillStyle = `rgba(${r},${gr},${b},${a / 255})`; g.fillRect(...place(k)); } }
    else { const over = this.pixels(look); if (over) { g.imageSmoothingEnabled = false; g.drawImage(over, 0, 0, c.width, c.height); g.imageSmoothingEnabled = true; } }
    const listed = this.listed(), px = Math.max(13, Math.round(c.width / 110));
    g.font = `600 ${px}px system-ui, sans-serif`; g.textBaseline = 'middle'; g.lineWidth = Math.max(2, c.width / 900);
    const words: [number, number, number][] = [];
    for (const [i, { k, text }] of listed.entries()) {
      const [x, y, w, hh] = place(k), t = `${i + 1}. ${text}`, tw = g.measureText(t).width + px, tx = Math.max(0, Math.min(c.width - tw, x + w / 2 - tw / 2)), th = px * 1.6;
      // (beside the square, further off while another square's words are there)
      let ty = y > px * 2 ? y - th - 2 : y + hh + 2;
      while (words.some((o) => tx < o[0] + o[2] && o[0] < tx + tw && ty < o[1] + th && o[1] < ty + th)) ty += th + 2;
      words.push([tx, ty, tw]);
      g.strokeStyle = '#fff'; g.strokeRect(x, y, w, hh);
      g.fillStyle = 'rgba(10,8,16,0.88)'; g.fillRect(tx, ty, tw, th);
      g.fillStyle = '#fff'; g.fillText(t, tx + px / 2, ty + px * 0.85);
    }
    // the panel
    for (const [i, [v]] of VIEWS.entries()) this.tabs[i].classList.toggle('on', v === look);
    const say = (text: string, cls = ''): HTMLElement => h('p', cls, text), scale = h('div', 'heat-scale');
    const stops = Array.from({ length: 7 }, (_, i) => i / 6);
    if (look === 'time') scale.style.background = `linear-gradient(90deg, ${stops.map((s) => { const [r, gr, b, a] = tint(s); return `rgba(${r},${gr},${b},${Math.min(1, a / 170)})`; }).join(',')})`;
    else if (look === 'paints') scale.style.background = `linear-gradient(90deg, ${stops.map((s) => `rgb(${ramp(s).join(',')})`).join(',')})`;
    else scale.style.display = 'none';
    const means = look === 'time' ? `Red: ${red.toFixed(2)} ms or more in one square, yellow a third of that. At 60 fps there is ${fairShare(squares.length).toFixed(2)} ms for each.` : look === 'paints' ? `Blue: painted once. Red: ${MOST_PAINTS} times or more.` : 'Each color is one draw call. Many small patches keep the processor busy, not the graphics card.';
    const busy = f.done ? 'Done.' : f.round < ROUNDS ? `Timing, round ${f.round + 1} of ${ROUNDS} ...` : `Finding out what is slow there: ${f.named.size} of ${NAMED} ...`;
    this.body.replaceChildren(scale, say(means, 'dim'), ...this.lines(look).filter(Boolean).map((l) => say(l)), say(`${busy} ${this.host.goesOn() ? 'The match goes on behind this. ' : ''}F9 sends it as a report. H hides this box. F8 or Esc closes it.`, 'dim'));
  }
}

/** Blue through green and yellow to red, 0 to 1. */
function ramp(t: number): [number, number, number] {
  const s = Math.max(0, Math.min(1, t)) * 3, at = [[40, 70, 160], [60, 170, 110], [250, 205, 50], [225, 30, 30]], i = Math.min(2, Math.floor(s)), k = s - i;
  return at[i].map((v, j) => Math.round(v + (at[i + 1][j] - v) * k)) as [number, number, number];
}
/** A strong colour of hue `t`, 0 to 1. */
function hue(t: number): [number, number, number] {
  const c = (o: number) => Math.round(255 * (0.15 + 0.8 * Math.max(0, Math.min(1, Math.abs(((t + o) % 1) * 6 - 3) - 1))));
  return [c(0), c(2 / 3), c(1 / 3)];
}
