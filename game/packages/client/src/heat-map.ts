/**
 * The heat map (F8, or the Heat button): what on the screen the graphics card spends its time on. The picture freezes and is cut into
 * squares; each is timed on the card many times over (view3d/heat-probe.ts) and tinted, yellow where it takes its fair share of a
 * 60 fps frame and red from three times that (later in a very slow picture: heat-grid.ts redFrom), and the dearest ones are named by leaving out one kind of thing after another. Two
 * more views of the same frame: how many times each pixel is painted, and each draw call in a shade of its own, the colour telling
 * what kind of thing it draws. A fourth, made when first looked at, draws every triangle's edges, red where they are a few pixels large. Times that don't add up are not shown (heat-grid.ts holds). The game stands
 * still meanwhile (a match goes on). F9 sends the picture as it is shown, with the numbers. why: code/2026-12-31-heat-map
 */
import { h, type PanelButton } from './panel-bar';
import { blame, blurred, enough, fairShare, gridOf, holds, intricate, median, pixels, redFrom, scattered, tint, took, triangleSize, worst, type Grid, type Holds, type Part } from './heat-grid';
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

export type HeatView = 'time' | 'paints' | 'draws' | 'tris';
const VIEWS: readonly [HeatView, string][] = [['time', 'Time'], ['paints', 'Overdraw'], ['draws', 'Draw calls'], ['tris', 'Triangles']];
/** Times each square is timed, and each kind of thing left out of a dear one. */
const ROUNDS = 7, TRIES = 9;
/** Squares that get a name. */
const NAMED = 5;
/** A picture that takes the card less than this is no reason for a slow frame (60 fps has 16.7). */
const CHEAP_MS = 10;
/** ms of a frame spent on asking, and timings left with the card at once: enough that it never idles, which would be timed too. */
const ASK_MS = 60, MOST_WAITING = 24;
/** ... but no more of them than about so many ms of the card's work, or the whole computer answers late. */
const WAITING_MS = 250;
/** The useless work before each timing: this many times what sending a frame off takes, between these ms, drawn at most so often. */
const WEIGH = 1.5, WEIGH_MS: readonly [number, number] = [6, 40], MOST_WEIGHT = 400;
/** The red end of the overdraw view. */
const MOST_PAINTS = 10;

const CSS = `
.heat { position: fixed; inset: 0; z-index: 20; background: #000; }
.heat canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.heat-box { position: absolute; left: 12px; bottom: 12px; width: 384px; background: rgba(20, 18, 32, 0.93); border: 1px solid #3a3450; border-radius: 6px; padding: 10px 12px; color: #e8e4f0; font: 13px/1.45 system-ui, sans-serif; }
.heat-box .tune-btn { margin-right: 4px; }
.heat-box p { margin: 8px 0 0; } .heat-box .dim { color: #a9a3bb; font-size: 12px; }
.heat-box ol { margin: 6px 0 0; padding-left: 20px; }
.heat-scale { height: 8px; margin-top: 8px; border-radius: 4px; }
.heat-kinds { display: flex; flex-wrap: wrap; gap: 2px 12px; margin-top: 6px; } .heat-kinds:empty { display: none; }
.heat-kinds i { display: inline-block; width: 10px; height: 10px; margin-right: 5px; border-radius: 2px; }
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
  /** ms a frame takes to send off, and the useless work before each timing. */
  sending: number; weighs: number;
  done: boolean;
}

export class HeatMap {
  open = false;
  look: HeatView = 'time';
  /** Off to see what the useless work before each timing is good for (scripts/heat-map.mjs --unweighted). */
  weighed = true;
  found: Found | null = null;
  private probe: HeatProbe | null = null;
  private job: Generator<'land' | undefined, void> | null = null;
  private landing = false;
  private most = MOST_WAITING;
  /** When the first round began (performance.now). */
  private began = 0;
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
  /** Edges through each pixel; what they are round it on average, and in each square. */
  private edges: ReturnType<HeatProbe['edges']> | null = null;
  private dense: Float32Array | null = null;
  private perEdge: number[] = [];
  /** Whether it is the see-through things whose edges are the denser in a square. */
  private through: boolean[] = [];
  /** The view whose frame stands (asking the host for it again would tell it that the land is the same). */
  private frozen: ProbeView | null = null;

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
    this.found = null; this.over = {}; this.owner = null; this.painted = null; this.edges = null; this.dense = null; this.drawList = []; this.landing = false; this.most = MOST_WAITING;
    this.probe = new HeatProbe((this.frozen = this.host.view())); this.timers = this.probe.timers;
    this.job = this.work(this.probe);
    this.host.onToggle(true);
  }

  hide(): void {
    if (!this.open) return;
    this.open = false; this.button.el.classList.remove('on');
    this.root!.style.display = 'none'; this.tip.style.display = 'none';
    this.job = null; this.probe?.dispose(); this.probe = null;
    this.found = null; this.over = {}; this.owner = null; this.painted = null; this.edges = null; this.dense = null; this.drawList = [];
    this.still.width = this.still.height = this.canvas.width = this.canvas.height = 1;   // (tens of MB at full size)
    this.host.onToggle(false);
  }

  show(v: HeatView): void {
    this.look = v; this.paint();
    // (after the panel has said so: a land's lines take a moment the first time)
    if (v === 'tris' && !this.edges) setTimeout(() => { if (this.open && this.look === 'tris' && !this.edges && this.owner) this.drawEdges(); }, 50);
  }

  private drawEdges(): void {
    const f = this.found!, own = this.probe ? null : new HeatProbe(this.frozen!);
    try {
      const probe = this.probe ?? own!, solid = probe.edges(false), clear = probe.edges(true), { width, height } = solid, r = Math.max(4, Math.round(width / 160));
      // (the denser of the two, not their sum: water over a bed is no finer than either)
      const most = <T extends Uint8Array | Float32Array>(a: T, b: T): T => { for (let i = 0; i < a.length; i++) if (b[i] > a[i]) a[i] = b[i]; return a; };
      const each = [solid, clear].map((e) => perSquare(e, f.grid.squares));
      this.dense = most(blurred(solid.n, width, height, r), blurred(clear.n, width, height, r));
      this.perEdge = each[0].map((n, k) => Math.max(n, each[1][k])); this.through = each[0].map((n, k) => each[1][k] > n);
      this.edges = { width, height, n: most(solid.n, clear.n) };
    } catch (err) { this.hide(); throw err; } finally { own?.dispose(); }
    this.paint();
  }

  /** What draws most of the edges in square k. */
  private edgy(k: number): string {
    const { x, y, w, h: hh } = pixels(this.found!.grid.squares[k], this.edges!.width, this.edges!.height), by = new Map<string, number>();
    // (a pixel's owner is what painted it last, so what shows through mist isn't the mist's)
    for (let j = y; j < y + hh; j++) for (let i = x; i < x + w; i++) {
      const p = j * this.edges!.width + i, d = this.edges!.n[p] && this.drawList[this.owner!.n[p] - 1];
      if (d && d.clear === this.through[k]) by.set(nameOf(d), (by.get(nameOf(d)) ?? 0) + this.edges!.n[p]);
    }
    return [...by].sort((a, b) => b[1] - a[1])[0]?.[0] ?? (this.through[k] ? 'something see-through' : 'something under see-through things');
  }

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
    while (this.job && performance.now() - t0 < ASK_MS && probe.waiting < this.most) {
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
    const f: Found = this.found = { grid, tries: grid.squares.map(() => []), ms: grid.squares.map(() => NaN), whole: [], none: [], round: 0, kinds: new Map(), layers: [], named: new Map(), sending: 0, weighs: 0, done: false };
    this.root!.style.display = ''; this.paint(); yield;
    this.owner = probe.owners(); this.drawList = probe.draws; yield;
    this.painted = probe.paints(); f.layers = perSquare(this.painted, grid.squares); this.paint(); yield;
    if (this.look === 'tris') this.show('tris');   // (asked for before there was a picture, or left on from last time)
    for (const kind of new Set(probe.draws.map((d) => d.kind))) { f.kinds.set(kind, perSquare(probe.paints(kind), grid.squares)); yield; }
    for (let i = 0; i < 10; i++) { probe.time('all', () => { /* the card gets up to speed */ }); yield; }
    if (this.weighed && probe.timers) yield* this.weigh(probe, f);
    this.began = performance.now();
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
    if (!this.sound().ok) { f.done = true; this.paint(); return; }   // (no use in naming noise)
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

  /** Find how much useless work keeps the card busy while a frame is sent off. */
  private *weigh(probe: HeatProbe, f: Found): Generator<'land' | undefined, void> {
    // (the card starts on an empty frame while it is still being sent, so its clock tells how long the sending takes, also in the browser's own process)
    const here: number[] = [], card: number[] = [];
    for (let i = 0; i < 9; i++) { const t0 = performance.now(); probe.time('none', (ms) => { if (ms >= 0) card.push(ms); }); here.push(performance.now() - t0); yield; }
    yield 'land';
    f.sending = Math.max(median(here), median(card) || 0);
    const want = Math.max(WEIGH_MS[0], Math.min(WEIGH_MS[1], WEIGH * f.sending));
    let times = 1;
    for (let i = 0; i < 7; i++) {
      const got: number[] = [];
      for (let j = 0; j < 5; j++) { probe.weigh(times, (ms) => { if (ms >= 0) got.push(ms); }); yield; }
      yield 'land';
      f.weighs = median(got);
      if (Number.isNaN(f.weighs)) continue;   // (the card's clock was disturbed: once more)
      if (f.weighs >= want || times >= MOST_WEIGHT) break;
      // (little work is timed badly: no more than eight times as much at once, and a tenth over)
      times = Math.min(times * 8, enough(times, f.weighs, want * 1.1, MOST_WEIGHT));
    }
    probe.weight = times;
    this.most = Math.max(6, Math.min(MOST_WAITING, Math.round(WAITING_MS / (f.weighs + f.sending || 1))));
  }

  /** What the whole picture costs beyond an empty one, and whether the squares add up to it. */
  private sound(): Holds & { rest: number } {
    const f = this.found!, rest = median(f.whole) - median(f.none);
    return { ...holds(f.tries, rest), rest };
  }

  /** The kinds that paint in square k, what paints most there first. */
  private parts(k: number): Part[] {
    const f = this.found!, all = f.layers[k] || 1;
    return [...f.kinds].map(([kind, by]) => ({ kind, share: by[k] / all })).filter((p) => p.share > 0.03).sort((a, b) => b.share - a.share).slice(0, 5);
  }

  /** The squares the view shown names, dearest first, each with its words. */
  private listed(): { k: number; text: string }[] {
    const f = this.found!;
    if (this.look === 'time') return !this.sound().ok ? [] : worst(f.ms, f.grid, NAMED).map((k) => {
      const b = f.named.get(k), ms = `${f.ms[k].toFixed(2)} ms`;
      return { k, text: !b ? ms : b.saves === null ? `${ms}, mostly ${b.kind}` : `${b.kind}: ${Math.min(b.saves, f.ms[k]).toFixed(2)} of ${ms}` };
    });
    if (this.look === 'paints') return worst(f.layers, f.grid, NAMED).filter((k) => f.layers[k] >= 2).map((k) => ({ k, text: `painted ${f.layers[k].toFixed(1)} times, most by ${this.parts(k)[0]?.kind ?? 'unknown'}` }));
    if (this.look === 'tris' && this.edges) return worst(this.perEdge, f.grid, NAMED).map((k) => ({ k, text: `${sizeText(triangleSize(this.perEdge[k]))}, ${this.edgy(k)}` }));
    return [];
  }

  /** The numbers under the picture, as text: the panel's lines and a report's rows. */
  private lines(v: HeatView): string[] {
    const f = this.found; if (!f) return [];
    if (v === 'time') {
      if (!f.round) return ['Counting what is in the picture ...'];
      const whole = median(f.whole), none = median(f.none), { why, sum, doubt, rest } = this.sound();
      // (each square costs the card a little of its own, seen on the laptop: in a cheap picture that is as much as what is in the square)
      if (why === 'sum' && sum > rest && whole < CHEAP_MS) return f.round < ROUNDS ? [] : [
        `The picture takes the graphics card only ${whole.toFixed(1)} ms of the 16.7 a frame has at 60 fps, without the sun's shadows. If it is slow here, look at F7 first.`,
        `No square is tinted: cutting up so cheap a picture costs the card about as much as the picture does (the squares add up to ${sum.toFixed(1)} ms, not ${rest.toFixed(1)}).`,
      ];
      if (why) return f.round < ROUNDS ? [] : [
        `No square is tinted, because the times can't be trusted: ${why === 'lost' ? 'too few of them came back from the graphics card.' : why === 'sum' ? `the squares add up to ${sum.toFixed(1)} ms, but the picture takes ${rest.toFixed(1)}.` : `each is off by about ${doubt.toFixed(2)} ms, more than most squares take.`}`,
        !this.timers ? 'This browser has no clock on the graphics card, so F8 can only time it roughly.'
          : f.weighs < f.sending ? 'The processor is too slow at sending this picture off for single squares to be timed.' : 'Another program using the graphics card can cause it: close F8 and try once more.',
        'Overdraw and Draw calls are counted, not timed, so you can still use them.',
      ];
      return [
        `The picture takes the graphics card ${whole.toFixed(1)} ms. ${none.toFixed(1)} of it has no place on the screen (triangles, smoothing edges, full-screen copies). The sun's shadows come on top.`,
        ...(this.timers ? [] : ['This browser has no clock on the graphics card, so the times are rough.']),
        ...(Math.abs(sum - rest) > 0.25 * rest ? [`The squares add up to ${sum.toFixed(1)} ms, not ${rest.toFixed(1)}, so trust which is worse more than by how much.`] : []),
      ];
    }
    if (v === 'paints') return f.layers.length ? [
      `Each pixel is painted ${(f.layers.reduce((a, b) => a + b, 0) / f.layers.length).toFixed(1)} times on average. The see-through gaps in leaves and grass cost time too, but aren\'t counted.`,
      'Mist, foam and other see-through things are painted on top of all that lies behind them. That is a suspect, not proof: many cheap layers can cost less than one dear one, and Time shows which.',
    ] : [];
    if (v === 'tris') {
      if (!this.edges) return ['Drawing the edges of every triangle ...'];
      const by = new Map<string, number>(); let all = 0;
      for (const d of this.drawList) { by.set(d.kind, (by.get(d.kind) ?? 0) + d.triangles); all += d.triangles; }
      return [
        `${count(all)} triangles sent to the card, without the shadows, those outside the picture among them. Most: ${[...by].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => `${k} ${count(n)}`).join(', ')}.`,
        'A solid shape that is red all over has more detail than can be seen from here. Leaves and grass come out too blue: edges in their see-through parts aren\'t drawn. Layers of water or mist over each other come out too red.',
      ];
    }
    return [`${this.drawList.length} draw calls, without the shadows. A quiet road has about 150, a big waterfall about 300. From about 1000 they are likely to slow the processor.`];
  }

  /** How many draw calls each kind of thing takes, most first. */
  private byKind(): [string, number][] {
    const by = new Map<string, number>(); for (const d of this.drawList) by.set(d.kind, (by.get(d.kind) ?? 0) + 1);
    return [...by].sort((a, b) => b[1] - a[1]);
  }

  /** For a report's state: what each view found. */
  rows(): [string, string][] {
    if (!this.found) return [];
    const keep = this.look, out: [string, string][] = [['heat map', `shown: ${VIEWS.find(([v]) => v === keep)![1]}, ${this.found.grid.cols} x ${this.found.grid.rows} squares, ${this.found.round} of ${ROUNDS} rounds`]];
    for (const [v, label] of VIEWS) { if (v === 'tris' && !this.edges) continue; this.look = v; out.push([`heat map, ${label.toLowerCase()}`, [...this.lines(v), ...(v === 'draws' ? [this.byKind().map(([k, n]) => `${k} ${n}`).join(', ')] : this.listed().map((l) => l.text))].join(' | ')]); }
    this.look = keep;
    const s = this.sound(), n = (x: number) => x.toFixed(2);
    out.push(['heat map, clock', `whole ${n(median(this.found.whole))}, empty ${n(median(this.found.none))}, squares together ${n(s.sum)}, one square ± ${n(s.doubt)}, the cheapest tenth up to ${n([...this.found.ms].sort((a, b) => a - b)[Math.floor(this.found.ms.length / 10)] ?? NaN)}, sending a frame ${n(this.found.sending)}, work before each timing ${n(this.found.weighs)} ms`]);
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
  private pixels(v: 'paints' | 'draws' | 'tris'): HTMLCanvasElement | null {
    const img = v === 'paints' ? this.painted : v === 'draws' ? this.owner : this.edges;
    if (!img) return null;
    if (this.over[v]) return this.over[v]!;
    const c = document.createElement('canvas'), g = c.getContext('2d')!, d = g.createImageData(c.width = img.width, c.height = img.height), to = new Uint32Array(d.data.buffer);
    const kinds = new Map(this.byKind().map(([k], i) => [k, i]));
    const colour = (n: number): number => {
      const [r, gr, b, a] = !n ? [0, 0, 0, 0] : v === 'paints' ? [...ramp((n - 1) / (MOST_PAINTS - 1)), 215] : [...shade(kinds.get(this.drawList[n - 1]?.kind) ?? 0, n), 205];
      return (a << 24 | b << 16 | gr << 8 | r) >>> 0;
    };
    if (v === 'tris') for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
      const p = y * img.width + x, [r, gr, b] = STEPS[Math.round(255 * intricate(triangleSize(this.dense![p])))];
      to[(img.height - 1 - y) * img.width + x] = ((img.n[p] ? 240 : 130) << 24 | b << 16 | gr << 8 | r) >>> 0;
    }
    const known = new Map<number, number>();
    if (v !== 'tris') for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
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
    if (d) out.push(`${nameOf(d)}, ${count(d.triangles)} triangles in its draw call`);
    if (this.painted) out.push(`painted ${at(this.painted) === 1 ? 'once' : `${at(this.painted)} times`}`);
    if (this.edges && this.look === 'tris') out.push(`triangles here: ${sizeText(triangleSize(this.dense![Math.min(this.edges.height - 1, Math.floor(v * this.edges.height)) * this.edges.width + Math.min(this.edges.width - 1, Math.floor(u * this.edges.width))]))}`);
    if (f.round && this.sound().ok) { const t = took(f.tries[k]); out.push(`this square: ${t.ms.toFixed(2)} ms${Number.isFinite(t.pm) ? ` ± ${t.pm.toFixed(2)}` : ''}`); }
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
    if (look === 'time') { if (f.round && this.sound().ok) for (let k = 0; k < squares.length; k++) { const [r, gr, b, a] = tint(f.ms[k] / red); g.fillStyle = `rgba(${r},${gr},${b},${a / 255})`; g.fillRect(...place(k)); } }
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
    else if (look === 'paints' || look === 'tris') scale.style.background = `linear-gradient(90deg, ${stops.map((s) => `rgb(${ramp(s).join(',')})`).join(',')})`;
    if (look === 'draws' || look === 'time' && !this.sound().ok) scale.style.display = 'none';
    const means = look === 'time' ? !this.sound().ok ? 'How long the graphics card works on each square of the picture.' : `How long the graphics card works on each square. Clear: cheap. Yellow: ${(red / 3).toFixed(2)} ms. Red: ${red.toFixed(2)} ms or more. For 60 fps they may take ${fairShare(squares.length).toFixed(2)} ms each on average.` : look === 'paints' ? `How many times each pixel is painted. Blue: once. Red: ${MOST_PAINTS} times or more.` : look === 'tris' ? 'How large the triangles are on the screen, with their edges drawn. Blue: 400 pixels or more each. Yellow: about 20. Red: 4 or fewer.' : 'A draw call is one order from the processor to the graphics card. The color tells what is drawn, and each shade of it is one order. A few big patches are good; confetti keeps the processor busy.';
    const busy = f.done ? 'Done.' : f.round < ROUNDS ? `Timing, round ${f.round + 1} of ${ROUNDS}${f.round ? `, about ${Math.ceil((performance.now() - this.began) / f.round * (ROUNDS - f.round) / 1000)} s left` : ''} ...` : `Finding out what is slow there: ${f.named.size} of ${NAMED} ...`;
    const legend = h('div', 'heat-kinds');
    if (look === 'draws') for (const [i, [kind, n]] of legendOf(this.byKind()).entries()) { const dot = h('i'), row = h('span', '', `${kind} ${n}`); dot.style.background = `rgb(${shade(i, 0).join(',')})`; row.prepend(dot); legend.append(row); }
    this.body.replaceChildren(scale, say(means, 'dim'), ...this.lines(look).filter(Boolean).map((l) => say(l)), legend, say(`${busy} ${this.host.goesOn() ? 'The match goes on behind this. ' : ''}F9 sends it as a report. H hides this box. F8 or Esc closes it.`, 'dim'));
  }
}

/** Blue through green and yellow to red, 0 to 1. */
function ramp(t: number): [number, number, number] {
  const s = Math.max(0, Math.min(1, t)) * 3, at = [[40, 70, 160], [60, 170, 110], [250, 205, 50], [225, 30, 30]], i = Math.min(2, Math.floor(s)), k = s - i;
  return at[i].map((v, j) => Math.round(v + (at[i + 1][j] - v) * k)) as [number, number, number];
}
/** The ramp in 256 steps. */
const STEPS = Array.from({ length: 256 }, (_, i) => ramp(i / 255));
const count = (n: number): string => (n < 1000 ? String(n) : n < 1e6 ? `${(n / 1000).toFixed(n < 1e4 ? 1 : 0)}k` : `${(n / 1e6).toFixed(1)}M`);
/** (a batch of many models carries only its place on the map as a name) */
const nameOf = (d: { kind: string; name: string }): string => `${d.kind}${d.name && !d.name.startsWith('kit-square') && !d.kind.includes(d.name) ? ` (${d.name})` : ''}`;
const sizeText = (px: number): string => (px < 1.5 ? 'a pixel or less each' : px > 1000 ? 'over 1000 pixels each' : `about ${px < 20 ? Math.round(px) : Math.round(px / 10) * 10} pixels each`);
/** The colour of the `kind`-th kind of thing, light to dark by which draw call it is (0: as in the legend). */
function shade(kind: number, draw: number): [number, number, number] {
  const [r, g, b] = KINDS[Math.min(kind, KINDS.length - 1)], k = draw ? 0.45 + 0.85 * ((draw * 0.618034) % 1) : 1, c = (v: number) => Math.round(k <= 1 ? v * k : v + (255 - v) * (k - 1) * 1.6);
  return [c(r), c(g), c(b)];
}
/** The kinds with a colour of their own, and the rest as one. */
function legendOf(kinds: [string, number][]): [string, number][] {
  const own = KINDS.length - 1, rest = kinds.slice(own);
  return rest.length < 2 ? kinds : [...kinds.slice(0, own), ['the rest', rest.reduce((a, [, n]) => a + n, 0)]];
}
/** Colours that stay apart, for what has most draw calls first; the last is all the rest's. */
const KINDS: readonly [number, number, number][] = [[230, 150, 40], [70, 130, 230], [60, 180, 90], [225, 70, 70], [170, 90, 220], [60, 200, 210], [240, 220, 80], [240, 120, 190], [140, 100, 60], [165, 170, 180]];
