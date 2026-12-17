/**
 * The profile panel (F7, or the Profile button): where the last frames' time went, live. Open, it turns the profiler
 * on (profiler.ts; ?prof=1 keeps it on from boot): a graph of the last 300 frames stacked by part (STACK below)
 * against the 16.7 ms line, the GPU passes' time as a line over it, the parts' self time over the last 600 frames, and the worst frames with a guess
 * at why. Record keeps what you play as a benchmark file (bench.ts) to run again with npm run profile. The Census tab
 * says what is in the frame by category (census.ts): nodes and matrices, counted once a second between frames, and one
 * frame's draws in each second.
 */
import { DebugPanel, esc, h, panelSection } from './debug-panel';
import { prof } from './profiler';
import { summarize, summaryText } from './profile-stats';
import { downloadBench, type BenchFile } from './bench';
import type { PanelButton } from './panel-bar';
import { CATEGORIES, CATEGORY_LABEL, type Census, type DrawCategory, type DrawCount, type DrawRow } from './census';

/**
 * The graph's stacks: scope paths (inclusive time) each, and the rest. 'draw, rest' is the draw less the stacks inside
 * it (`inDraw`); 'other' is the frame less the sim and the draw. The world pass is split three ways (fx/stage.ts): the
 * scene's matrices, the sun's shadow map and the colour pass (walking, culling and issuing the draws).
 */
const WORLD = 'draw/render/world/';
const STACK: readonly { label: string; paths: string[]; color: string; inDraw?: boolean }[] = [
  { label: 'sim', paths: ['sim'], color: '#338ced' },
  { label: 'matrices', paths: [WORLD + 'matrices'], color: '#c9b11a', inDraw: true },
  { label: 'shadow map', paths: [WORLD + 'shadow map'], color: '#8a5a2b', inDraw: true },
  { label: 'colour pass', paths: [WORLD + 'colour pass'], color: '#e76624', inDraw: true },
  { label: 'effects', paths: ['draw/spells', 'draw/render/effects'], color: '#00a888', inDraw: true },
  { label: 'bodies', paths: ['draw/bodies'], color: '#d28e05', inDraw: true },
  { label: 'draw, rest', paths: ['draw'], color: '#e24d8b' },
  { label: 'other', paths: [], color: '#9887ef' },
];
const DRAW = STACK.findIndex((s) => s.label === 'draw, rest'), OTHER = STACK.length - 1;
const FRAMES = 300;
const BUDGET = 1000 / 60;

export interface ProfileHost {
  /** Start recording a benchmark now; stop returns it (null if nothing was recorded). */
  startRecording(): void;
  stopRecording(): BenchFile | null;
  recording(): number | null;
  /** The census tab's counts: the scenes' nodes now, and the draws counter. */
  census(): Census;
  draws(): DrawCount;
}

export class ProfilePanel extends DebugPanel {
  /** ?prof=1: keep the profiler on while the panel is shut. */
  always = false;
  private canvas: HTMLCanvasElement | null = null;
  private table: HTMLElement | null = null;
  private spikes: HTMLElement | null = null;
  private readout: HTMLElement | null = null;
  private recBtn: HTMLButtonElement | null = null;
  private nextRender = 0;
  private hoverX = -1;
  private tabs: { time: HTMLElement; census: HTMLElement } | null = null;
  private tabBtns: HTMLButtonElement[] = [];
  private censusOn = false;
  private censusEl: HTMLElement | null = null;
  private nextCensus = 0;
  private nodes: Census | null = null;
  private drawn: Record<DrawCategory, DrawRow> | null = null;

  constructor(button: PanelButton, private host: ProfileHost) {
    super(button);
  }

  override toggle(): void {
    super.toggle();
    prof.on = this.isOpen || this.always;
    if (!prof.on) prof.reset();
    if (!this.isOpen) this.stopDraws();
  }

  /** Stop a draw count left running (the panel shut or the tab left between its two frames). */
  private stopDraws(): void {
    if (!this.censusOn) return;
    const d = this.host.draws();
    if (d.counting) d.stop();
  }

  private showTab(census: boolean): void {
    if (!this.tabs) return;
    if (!census) this.stopDraws();
    this.censusOn = census;
    this.tabs.time.style.display = census ? 'none' : '';
    this.tabs.census.style.display = census ? '' : 'none';
    this.tabBtns.forEach((b, i) => { b.style.opacity = (i === 1) === census ? '1' : '0.55'; });
    this.nextCensus = 0;
  }

  /** Once per drawn frame (after the profiler closed it): redraw a few times a second, only while open. */
  frame(now: number): void {
    if (!this.isOpen) return;
    if (this.recBtn) {
      const r = this.host.recording();
      this.recBtn.textContent = r === null ? '● Record' : `■ Stop and save (${(r / 60).toFixed(0)} s)`;
    }
    if (this.censusOn) { this.censusFrame(now); return; }
    if (now < this.nextRender) return;
    this.nextRender = now + 250;
    this.draw();
  }

  /**
   * The census tab, once a drawn frame: the draws counted over the frame just drawn are read, and once a second the
   * scenes' nodes are counted (here, between frames) and the next frame's draws counted.
   */
  private censusFrame(now: number): void {
    const d = this.host.draws();
    if (d.counting) { this.drawn = d.stop(); this.drawCensus(); }
    if (now < this.nextCensus) return;
    this.nextCensus = now + 1000;
    this.nodes = this.host.census();
    d.start();
  }

  private drawCensus(): void {
    const el = this.censusEl, c = this.nodes, d = this.drawn;
    if (!el || !c) return;
    const n = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `${Math.round(v / 1e3)}k` : String(v));
    const rows: { label: string; walked: number; updated: number; draw: DrawRow }[] = [...CATEGORIES, 'passes' as const].map((k) => ({
      label: CATEGORY_LABEL[k], walked: k === 'passes' ? 0 : c.by[k].walked, updated: k === 'passes' ? 0 : c.by[k].updated,
      draw: d?.[k] ?? { calls: 0, tris: 0, inView: 0 },
    })).filter((r) => r.walked || r.updated || r.draw.calls).sort((a, b) => b.walked - a.walked || b.draw.calls - a.draw.calls);
    const sum = (f: (r: typeof rows[number]) => number) => rows.reduce((s, r) => s + f(r), 0);
    const tr = (r: { label: string; walked: number; updated: number; draw: DrawRow }, b = false) => {
      const td = (v: string) => `<td>${b ? `<b>${v}</b>` : v}</td>`;
      return `<tr><td>${b ? `<b>${esc(r.label)}</b>` : esc(r.label)}</td>${td(n(r.walked))}${td(n(r.updated))}${td(n(r.draw.inView))}${td(n(r.draw.calls))}${td(n(r.draw.tris))}</tr>`;
    };
    el.innerHTML = '<table class="tune-tab census"><tr><th>Category</th><th title="scene nodes walked every pass: the whole map, in view or not">nodes</th>' +
      '<th title="matrices: nodes whose matrix is recomputed every frame (not frozen)">mat</th><th title="in view: objects drawn in the colour pass, so past the frustum test (a batch counts once)">view</th>' +
      '<th title="draw calls, colour and shadow passes">calls</th><th title="triangles drawn, colour and shadow passes">tris</th></tr>' +
      rows.map((r) => tr(r)).join('') +
      tr({ label: 'total', walked: c.walked, updated: c.updated, draw: { inView: sum((r) => r.draw.inView), calls: sum((r) => r.draw.calls), tris: sum((r) => r.draw.tris) } }, true) +
      '</table>';
  }

  protected fill(root: HTMLDivElement): void {
    const bar = h('div', 'tune-chips'), time = h('div'), census = h('div');
    this.tabBtns = [h('button', '', 'Time'), h('button', '', 'Census')];
    this.tabBtns.forEach((b, i) => b.addEventListener('click', () => this.showTab(i === 1)));
    bar.append(...this.tabBtns);
    root.append(bar, time, census);
    this.tabs = { time, census };
    this.fillCensus(census);
    this.fillTime(time);
    this.showTab(false);
  }

  private fillCensus(root: HTMLElement): void {
    this.censusEl = h('div', 'tune-hint', 'Counting...');
    const sec = panelSection('What is in the frame, by category', true, root);
    sec.append(this.censusEl, h('div', 'tune-hint',
      'Once a second. nodes: scene nodes walked; mat: matrices recomputed. Both cost processor time for the whole map, in view or not. ' +
      'view: objects drawn (past the frustum test); calls and tris: one frame\'s, shadow pass included. Hover a heading for more. ' +
      'scripts/frame-cost.mjs counts nodes and matrices the same way.'));
  }

  private fillTime(root: HTMLElement): void {
    const cv = this.canvas = h('canvas');
    cv.width = 600; cv.height = 260;
    cv.style.cssText = 'width:300px;height:130px;display:block;background:#191919;border-radius:4px';
    cv.addEventListener('mousemove', (e) => { this.hoverX = (e.offsetX / cv.clientWidth) * FRAMES; this.draw(); });
    cv.addEventListener('mouseleave', () => { this.hoverX = -1; this.draw(); });
    const legend = h('div', 'tune-chips');
    legend.innerHTML = STACK.map((s) => `<span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${s.color};margin-right:4px"></i>${s.label}</span>`).join('')
      + '<span><i style="display:inline-block;width:10px;height:2px;background:#efefef;margin:0 4px 3px 0"></i>GPU</span>';
    this.readout = h('div', 'tune-hint');
    const graph = panelSection('Last 300 frames (ms)', true, root);
    graph.append(cv, legend, this.readout);
    this.table = h('div');
    panelSection('Parts (self ms, the last 600 frames)', true, root).appendChild(this.table);
    this.spikes = h('div');
    panelSection('Worst frames', true, root).appendChild(this.spikes);
    const acts = panelSection('Record and copy', true, root);
    const rec = this.recBtn = h('button', '', '● Record');
    rec.title = 'Keep what you play from now as a benchmark (bench-<room>.json, a download), to run again with npm run profile';
    rec.addEventListener('click', () => {
      if (this.host.recording() === null) this.host.startRecording();
      else { const f = this.host.stopRecording(); if (f) downloadBench(f); }
    });
    const copy = h('button', '', 'Copy summary');
    copy.addEventListener('click', () => { void navigator.clipboard?.writeText(summaryText(summarize(prof.dump()), 'Live profile')); });
    const clear = h('button', '', 'Clear');
    clear.addEventListener('click', () => { prof.reset(); this.draw(); });
    acts.append(rec, copy, clear, h('div', 'tune-hint', 'Run a saved recording: put it in game/bench/ and run npm run profile -- bench/<file>.json (game/README.md, Profiling).'));
  }

  private draw(): void {
    const cv = this.canvas;
    if (!cv || !this.table || !this.spikes || !this.readout) return;
    const fr = prof.frames.slice(-FRAMES), g = cv.getContext('2d')!;
    const ids = STACK.map((s) => s.paths.map((p) => prof.scopeId(p)));
    const W = cv.width, H = cv.height, top = 40, y = (ms: number) => H - (Math.min(ms, top) / top) * H, bw = W / FRAMES;
    g.clearRect(0, 0, W, H);
    // the budget lines: one and two frames at 60 fps
    g.strokeStyle = '#555'; g.lineWidth = 1; g.setLineDash([6, 6]);
    for (const ms of [BUDGET, 2 * BUDGET]) { g.beginPath(); g.moveTo(0, y(ms)); g.lineTo(W, y(ms)); g.stroke(); }
    g.setLineDash([]);
    const parts = (f: typeof fr[number]): number[] => {
      const inc = (k: number) => ids[k].reduce((s, id) => s + (id >= 0 ? f.ms[id] : 0), 0);
      const out = STACK.map((_, k) => inc(k)), draw = out[DRAW];
      out[DRAW] = Math.max(0, draw - STACK.reduce((s, st, k) => s + (st.inDraw ? out[k] : 0), 0));
      out[OTHER] = Math.max(0, f.cpu - out[0] - draw);
      return out;
    };
    fr.forEach((f, i) => {
      let acc = 0;
      parts(f).forEach((ms, k) => {
        if (ms <= 0) return;
        g.fillStyle = STACK[k].color;
        // a 1 px surface gap between segments
        g.fillRect(i * bw, y(acc + ms), Math.max(1, bw - 1), Math.max(0, y(acc) - y(acc + ms) - 1));
        acc += ms;
      });
    });
    // the GPU passes' sum, where timer queries exist
    if (prof.gpuTimer) {
      g.strokeStyle = '#efefef'; g.lineWidth = 2; g.beginPath();
      let pen = false;
      fr.forEach((f, i) => {
        let s = 0, any = false;
        for (const v of f.gpu) if (!Number.isNaN(v)) { s += v; any = true; }
        if (!any) { pen = false; return; }
        if (pen) g.lineTo(i * bw + bw / 2, y(s)); else g.moveTo(i * bw + bw / 2, y(s));
        pen = true;
      });
      g.stroke();
    }
    const hi = Math.floor(this.hoverX), hf = hi >= 0 ? fr[hi] : undefined;
    if (hf) {
      g.fillStyle = '#efefef40'; g.fillRect(hi * bw, 0, bw, H);
      const p = parts(hf);
      let gs = 0; for (const v of hf.gpu) if (!Number.isNaN(v)) gs += v;
      this.readout.textContent = `tick ${hf.tick}: ${hf.cpu.toFixed(1)} ms work, ${Number.isNaN(hf.wall) ? '-' : hf.wall.toFixed(1)} ms since the last frame` +
        (prof.gpuTimer ? `, GPU ${gs.toFixed(1)}` : '') + '. ' + STACK.map((s, k) => `${s.label} ${p[k].toFixed(1)}`).join(', ');
    } else {
      const last = fr.slice(-60), mean = last.reduce((s, f) => s + f.cpu, 0) / Math.max(1, last.length);
      const wall = last.filter((f) => !Number.isNaN(f.wall)), wm = wall.reduce((s, f) => s + f.wall, 0) / Math.max(1, wall.length);
      this.readout.textContent = `last second: ${mean.toFixed(1)} ms of work a frame, ${wm ? (1000 / wm).toFixed(0) : '-'} fps${prof.gpuTimer ? '' : ' (no GPU timer queries in this browser)'}. Hover a frame for its parts.`;
    }
    // the table and the spikes, over the last five seconds
    const d = prof.dump(), s = summarize(d, 6);
    const rows = [...s.scopes].sort((a, b) => b.self - a.self).filter((x) => x.self >= 0.01).slice(0, 16);
    const n = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : '-');
    this.table.innerHTML = '<table class="tune-tab"><tr><th>Part</th><th>self</th><th>p95</th><th>max</th></tr>' +
      rows.map((r) => `<tr><td title="${esc(r.path)}">${esc(r.path)}</td><td>${n(r.self)}</td><td>${n(r.selfP95)}</td><td>${n(r.max)}</td></tr>`).join('') +
      '</table>' + (s.gpuPasses.length ? `<div class="tune-chips">${s.gpuPasses.map((p) => `<span>GPU ${esc(p.name)} <b>${n(p.mean)}</b></span>`).join('')}</div>` : '');
    this.spikes.innerHTML = s.spikes.length
      ? s.spikes.map((k) => `<div class="tune-hint"><b>tick ${k.tick}: ${k.cpu.toFixed(1)} ms</b> ${esc([...k.over.map((o) => `${o.path} ${o.ms.toFixed(1)} (usually ${o.usual.toFixed(1)})`), ...k.hints].join('; '))}</div>`).join('')
      : '<div class="tune-hint">No frame over the budget.</div>';
  }
}
