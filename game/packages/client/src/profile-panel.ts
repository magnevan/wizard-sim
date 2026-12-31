/**
 * The profile panel (F7, or the Profile button): where the last frames' time went, live. Open, it turns the profiler
 * on (profiler.ts; ?prof=1 keeps it on from boot): a graph of the last 300 frames stacked by part (STACK below)
 * against the 16.7 ms line, the GPU passes' time as a line over it, the parts' self time over the last 600 frames, and the worst frames with a guess
 * at why. Record keeps what you play as a benchmark file (bench.ts) to run again with npm run profile. The Census tab
 * says what is in the frame by category (census.ts): nodes and matrices, counted once a second between frames, and one
 * frame's draws in each second. Under it, the cost switches: hide a category or turn a pass off (cost-switches.ts), and
 * Measure its cost at the spot by switching it off and on (cost-measure.ts).
 */
import { DebugPanel, esc, h, panelSection } from './debug-panel';
import { prof } from './profiler';
import { summarize, summaryText } from './profile-stats';
import { downloadBench, type BenchFile } from './bench';
import type { PanelButton } from './panel-bar';
import { CATEGORIES, CATEGORY_LABEL, type Category, type Census, type DrawCategory, type DrawCount, type DrawRow } from './census';
import { PASSES, PASS_HELP, PASS_LABEL, type CostSwitches, type Pass } from './cost-switches';
import { CostRun, RUNS, targetKey, type CostResult, type CostTarget } from './cost-measure';
import { bars, batchState, COST_CSS, dearestFirst, scaleOf, shareCell, type Batch } from './cost-view';
import { cellText, compareRows, loadSpots, makeSpot, MAX_SPOTS, saveSpots, type Spot } from './spot-pins';
import type { FrameRec } from './profiler';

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

/** A frame's ms by stack (STACK's order); `ids` are each stack's scope ids (prof.scopeId, -1: never seen). */
function partsOf(f: FrameRec, ids: readonly number[][]): number[] {
  const inc = (k: number) => ids[k].reduce((s, id) => s + (id >= 0 ? f.ms[id] : 0), 0);
  const out = STACK.map((_, k) => inc(k)), draw = out[DRAW];
  out[DRAW] = Math.max(0, draw - STACK.reduce((s, st, k) => s + (st.inDraw ? out[k] : 0), 0));
  out[OTHER] = Math.max(0, f.cpu - out[0] - draw);
  return out;
}
/** The frames a spot pin's split is averaged over (about two seconds). */
const SPOT_FRAMES = 120;
/** How far (sim u) from where a cost was measured a pin may stand and still keep it. */
const SPOT_NEAR = 4;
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
  /** The work counters of the last frame drawn (the sim's added per step run in it; sim/src/work.ts). */
  work(): Record<string, number>;
  /** The hide and off switches. */
  switches(): CostSwitches;
  /** Where the party stands, for a spot pin: the room and the party's middle (sim u). */
  spot(): { room: string; at: [number, number] };
  /** The build, for a spot pin (commit and sim build). */
  build: string;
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
  private tabs: HTMLElement[] = [];
  private tabBtns: HTMLButtonElement[] = [];
  /** The tab shown: 0 Time, 1 Census, 2 Spots. */
  private tab = 0;
  private censusOn = false;
  private spotsEl: HTMLElement | null = null;
  private spotNote: HTMLElement | null = null;
  private spotLabel: HTMLInputElement | null = null;
  private spots: Spot[] = loadSpots();
  /** The baseline pin's id (null: the first). */
  private baseSpot: number | null = null;
  /** A pin asked for, waiting for one frame's draws to be counted. */
  private pending: { label: string; counting: boolean } | null = null;
  private censusEl: HTMLElement | null = null;
  private nextCensus = 0;
  private nodes: Census | null = null;
  private drawn: Record<DrawCategory, DrawRow> | null = null;
  private costEl: HTMLElement | null = null;
  /** The measurement running, and those waiting (Measure all). */
  private run: CostRun | null = null;
  /** A cost is being measured: the picture must go on as it is. */
  get measuring(): boolean { return !!this.run; }
  private queue: CostTarget[] = [];
  /** The last press of Measure or Measure all, and when it was (performance.now). */
  private batch: Batch | null = null;
  private began = 0;
  private stateEl: HTMLElement | null = null;
  private allBtn: HTMLButtonElement | null = null;
  /** The rows' order when nothing was being measured: it holds still meanwhile. */
  private order: string[] = [];
  /** Each target's last measurement, or why it failed. */
  private costs = new Map<string, CostResult | string>();
  /** Where each cost was measured, so a pin takes only those measured where it stands. */
  private costAt = new Map<string, { room: string; at: [number, number] }>();

  constructor(button: PanelButton, private host: ProfileHost) {
    super(button);
  }

  override toggle(): void {
    super.toggle();
    prof.on = this.isOpen || this.always;
    if (!prof.on) prof.reset();
    // the switches are the panel's: shut, everything is shown and on again
    if (!this.isOpen) { this.stopMeasuring('the panel was shut'); this.dropPin(); this.stopDraws(); this.host.switches().clear(); }
  }

  /** Stop a draw count left running (the panel shut or the tab left between its two frames). A waiting pin keeps its count. */
  private stopDraws(): void {
    if (!this.censusOn || this.run || this.pending) return;
    const d = this.host.draws();
    if (d.counting) d.stop();
  }

  private showTab(tab: number): void {
    if (!this.tabs.length) return;
    if (tab !== 1) this.stopDraws();
    this.tab = tab;
    this.censusOn = tab === 1;
    this.tabs.forEach((el, i) => { el.style.display = i === tab ? '' : 'none'; });
    this.tabBtns.forEach((b, i) => { b.style.opacity = i === tab ? '1' : '0.55'; });
    this.nextCensus = 0;
    if (tab === 2) this.drawSpots();
  }

  /** Once per drawn frame (after the profiler closed it): redraw a few times a second, only while open. */
  frame(now: number): void {
    if (!this.isOpen) return;
    if (this.recBtn) {
      const r = this.host.recording();
      this.recBtn.textContent = r === null ? '● Record' : `■ Stop and save (${(r / 60).toFixed(0)} s)`;
    }
    if (this.run) this.stepRun();
    if (this.pending) this.pinFrame();
    if (this.censusOn) { this.censusFrame(now); return; }
    if (this.tab === 2) return;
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
    // a measurement or a pin counts draws with the same counter, so the tab's own count waits for them
    if (this.pending) return;
    if (d.counting && !this.run) { this.drawn = d.stop(); this.drawCensus(); }
    if (now < this.nextCensus) return;
    this.nextCensus = now + 1000;
    this.nodes = this.host.census();
    if (this.run) this.drawCensus(); else d.start();
    this.drawCost();
  }

  /** Start measuring `ts` in turn (a click: between frames, so the first switch is in force from the next frame). */
  private measure(ts: CostTarget[]): void {
    this.stopMeasuring('stopped');
    if (!ts.length) return;
    this.queue = ts.slice(1); this.began = performance.now();
    this.batch = { total: ts.length, done: 0, failed: 0, runs: 0, label: '', secs: 0, ended: null };
    this.begin(ts[0]);
  }

  private begin(t: CostTarget): void {
    if (this.host.draws().counting) this.host.draws().stop();
    this.run = new CostRun(t, { switches: this.host.switches(), draws: this.host.draws(), lastFrame: () => prof.frames[prof.frames.length - 1] ?? null, frame: (seq) => prof.frames.find((f) => f.seq === seq) });
    Object.assign(this.batch!, { label: 'cat' in t ? CATEGORY_LABEL[t.cat] : PASS_LABEL[t.pass], runs: 0 });
    this.drawCost();
  }

  /** Step the measurement running; when it ends, keep its result and start the next waiting. */
  private stepRun(): void {
    const r = this.run!, b = this.batch!;
    const at = r.progress;
    if (!r.step()) { if (r.progress !== at) { b.runs = r.progress; this.drawCost(); } return; }
    this.costs.set(targetKey(r.target), r.result ?? r.failed ?? '?');
    if (r.result) this.costAt.set(targetKey(r.target), this.host.spot());
    this.run = null; b.done++; if (!r.result) b.failed++; b.runs = 0;
    const next = this.queue.shift();
    if (next) this.begin(next); else { b.ended = 'done'; this.drawCost(); }
  }

  /** Stop the measurement running (its target keeps an earlier result, if it has one) and drop those waiting. */
  private stopMeasuring(why: string): void {
    if (this.run) { const key = targetKey(this.run.target); this.run.stop(why); if (typeof this.costs.get(key) !== 'object') this.costs.set(key, why); this.batch!.ended = 'stopped'; }
    this.run = null; this.queue = [];
    this.drawState();
  }

  /** How far the measuring has come: a bar and a line over the table, and on the tab, so it shows from the other tabs too. */
  private drawState(): void {
    const b = this.batch, el = this.stateEl;
    if (this.tabBtns[1]) this.tabBtns[1].textContent = !b ? 'Census' : b.ended === 'done' && !b.failed ? 'Census ✓' : b.ended ? 'Census' : `Census ${Math.round(100 * batchState(b).part)}%`;
    if (this.allBtn) { this.allBtn.disabled = !!this.run; this.allBtn.textContent = this.run ? 'Measuring ...' : 'Measure all'; }
    if (!el) return;
    if (!b) { el.replaceChildren(); return; }
    if (!b.ended) b.secs = (performance.now() - this.began) / 1000;
    const { part, text } = batchState(b), track = h('div', 'track'), fill = h('i');
    fill.style.width = `${(100 * part).toFixed(1)}%`; track.append(fill);
    el.className = `cost-state ${b.failed && b.ended ? 'stopped' : b.ended ?? ''}`;
    el.replaceChildren(track, h('div', '', text));
  }

  /** The cost table: each category and pass with its last measurement as bars, its switch and a Measure button. */
  private drawCost(): void {
    this.drawState();
    const el = this.costEl;
    if (!el) return;
    const sw = this.host.switches(), c = this.nodes;
    const resultOf = (t: CostTarget): CostResult | null => { const r = this.costs.get(targetKey(t)); return typeof r === 'object' ? r : null; };
    const scale = scaleOf([...this.costs.values()].filter((r) => typeof r === 'object'));
    const row = (t: CostTarget, label: string, help: string, off: boolean) => {
      const key = targetKey(t), r = this.costs.get(key), going = this.run && targetKey(this.run.target) === key;
      const res = typeof r === 'object' ? r : null;
      const title = going ? `measuring: run ${Math.min(this.run!.progress + 1, RUNS)} of ${RUNS}` : res
        ? `${label} on costs ${res.cpu.mean.toFixed(2)} ms of CPU work a frame (±${res.cpu.pm.toFixed(2)})` + (res.gpu ? `, ${res.gpu.mean.toFixed(2)} ms GPU (±${res.gpu.pm.toFixed(2)})` : ', GPU n/a') +
          `, ${res.calls} draw calls, ${res.tris} triangles; over ${res.frames} frames` : typeof r === 'string' ? `not measured: ${r}` : help;
      return `<tr title="${esc(title)}"><td class="cost-cell">${esc(label)}` +
        (going ? '<div class="cost-none">measuring ...</div>' : res ? bars(res, scale) : typeof r === 'string' ? '<div class="cost-none">not measured</div>' : '') +
        `</td><td><input type="checkbox" data-key="${key}" ${off ? 'checked' : ''}></td><td><button data-measure="${key}" ${this.run ? 'disabled' : ''} title="Measure: off and on 30 frames at a time, ${RUNS} times (about 6 s); stand still">▶</button></td></tr>`;
    };
    const inOrder = <T>(ks: readonly T[], of: (k: T) => CostTarget): T[] => {
      const place = (k: T) => { const i = this.order.indexOf(targetKey(of(k))); return i < 0 ? this.order.length : i; };
      return this.run ? [...ks].sort((a, b) => place(a) - place(b)) : dearestFirst(ks, (k) => resultOf(of(k)));
    };
    const cats = inOrder(CATEGORIES.filter((k) => !c || c.by[k].walked > 0), (cat) => ({ cat })), passes = inOrder(PASSES, (pass) => ({ pass }));
    if (!this.run) this.order = [...cats.map((cat) => targetKey({ cat })), ...passes.map((pass) => targetKey({ pass }))];
    const heads = (what: string) => `<tr><th>${what}</th><th title="hide it (or turn the pass off)">off</th><th></th></tr>`;
    el.innerHTML = '<div class="cost-key"><i style="background:#338ced"></i>processor<i style="background:#e76624"></i>graphics card<i style="background:#e7662466"></i>may be</div>' +
      `<div class="cost-key">ms a frame; a full bar is ${scale.toFixed(1)}</div><table class="tune-tab census">${heads('Category')}` +
      cats.map((k) => row({ cat: k }, CATEGORY_LABEL[k], `hide ${CATEGORY_LABEL[k]}: out of every pass, so no nodes, matrices, shadow or draws`, sw.isHidden(k))).join('') +
      heads('Pass') +
      passes.map((p) => row({ pass: p }, PASS_LABEL[p], PASS_HELP[p], sw.isOff(p))).join('') +
      '</table>';
  }

  /** A click in the cost table: a switch flipped, or a Measure button. */
  private costClick(e: Event): void {
    const t = e.target as HTMLElement;
    const key = t.dataset.key ?? t.dataset.measure;
    if (!key) return;
    const [kind, name] = key.split(':');
    const target: CostTarget = kind === 'cat' ? { cat: name as Category } : { pass: name as Pass };
    if (t.dataset.measure) { this.measure([target]); return; }
    if (this.run) { this.drawCost(); return; }   // the switches are the measurement's while it runs
    const on = (t as HTMLInputElement).checked, sw = this.host.switches();
    if ('cat' in target) sw.hide(target.cat, on); else sw.setOff(target.pass, on);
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
    const cols: ((r: { walked: number; updated: number; draw: DrawRow }) => number)[] = [(r) => r.walked, (r) => r.updated, (r) => r.draw.inView, (r) => r.draw.calls, (r) => r.draw.tris];
    const most = cols.map((f) => Math.max(0, ...rows.map(f)));
    const tr = (r: { label: string; walked: number; updated: number; draw: DrawRow }, b = false) =>
      `<tr><td>${b ? `<b>${esc(r.label)}</b>` : esc(r.label)}</td>${cols.map((f, i) => (b ? `<td><b>${n(f(r))}</b></td>` : shareCell(n(f(r)), f(r), most[i]))).join('')}</tr>`;
    el.innerHTML = '<table class="tune-tab census frame"><tr><th>Category</th><th title="scene nodes walked every pass: the batches near the view, and everything unbatched on the whole map">nodes</th>' +
      '<th title="matrices: nodes whose matrix is recomputed every frame (not frozen)">mat</th><th title="in view: objects drawn in the colour pass, so past the frustum test (a batch counts once)">view</th>' +
      '<th title="draw calls, colour and shadow passes">calls</th><th title="triangles drawn, colour and shadow passes">tris</th></tr>' +
      rows.map((r) => tr(r)).join('') +
      tr({ label: 'total', walked: c.walked, updated: c.updated, draw: { inView: sum((r) => r.draw.inView), calls: sum((r) => r.draw.calls), tris: sum((r) => r.draw.tris) } }, true) +
      '</table>' + this.workTable();
  }

  /** The work counters of the last frame (sim passes add per step run in it), biggest first: what a pass touched, not how long it took. */
  private workTable(): string {
    const w = Object.entries(this.host.work()).sort((a, b) => b[1] - a[1]);
    if (!w.length) return '';
    return '<table class="tune-tab census"><tr><th title="what passes touched in the last frame (not times): a count that grows with the map is a pass over the whole map">work</th><th>count</th></tr>' +
      w.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v}</td></tr>`).join('') + '</table>';
  }

  protected fill(root: HTMLDivElement): void {
    const bar = h('div', 'tune-chips'), time = h('div'), census = h('div'), spots = h('div');
    this.tabBtns = [h('button', '', 'Time'), h('button', '', 'Census'), h('button', '', 'Spots')];
    this.tabBtns.forEach((b, i) => b.addEventListener('click', () => this.showTab(i)));
    bar.append(...this.tabBtns);
    root.append(bar, time, census, spots);
    this.tabs = [time, census, spots];
    this.fillCensus(census);
    this.fillTime(time);
    this.fillSpots(spots);
    this.showTab(0);
  }

  private fillSpots(root: HTMLElement): void {
    const sec = panelSection('Spots: pin what this place costs, compare', true, root);
    const label = this.spotLabel = h('input');
    label.placeholder = 'label (e.g. walk, main)';
    label.style.cssText = 'width:150px;margin-right:6px';
    // keys typed here are the box's, not the game's
    label.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') this.pin(); });
    const pin = h('button', '', 'Pin this spot');
    pin.title = 'Keep the time split (the last 2 s), the census by category and the costs measured here';
    pin.addEventListener('click', () => this.pin());
    const exp = h('button', '', 'Export JSON');
    exp.addEventListener('click', () => this.exportSpots());
    const clear = h('button', '', 'Clear');
    clear.addEventListener('click', () => { this.spots = []; this.baseSpot = null; saveSpots(this.spots); this.drawSpots(); });
    const acts = h('div', 'tune-chips');
    acts.append(label, pin, exp, clear);
    this.spotNote = h('div', 'tune-hint');
    this.spotsEl = h('div');
    this.spotsEl.style.cssText = 'overflow-x:auto';
    this.spotsEl.addEventListener('click', (e) => this.spotsClick(e));
    sec.append(acts, this.spotNote, this.spotsEl, h('div', 'tune-hint',
      'Stand still a moment before pinning: the split is the last 2 s. Measure costs on the Census tab first, in the same place, to pin them too. ' +
      'Pins stay in this browser across reloads, so you can pin, switch branch, reload and pin the same place again. ' +
      'Click a pin\'s name to make it the baseline: the others show their difference from it. ✕ drops a pin.'));
  }

  /** Pin where you stand: the draws are counted over the next frame (pinFrame), then the pin is made. */
  private pin(): void {
    if (this.run) { this.setSpotNote('A measurement is running: pin when it ends.'); return; }
    if (!prof.frames.length) { this.setSpotNote('No frames profiled yet.'); return; }
    this.pending = { label: this.spotLabel?.value.trim() ?? '', counting: false };
    this.setSpotNote('Pinning...');
  }

  /** Once a drawn frame while a pin waits: start the draw count, and a frame later make the pin. */
  private pinFrame(): void {
    const p = this.pending!, d = this.host.draws();
    // a measurement took the counter: count again once it ends
    if (this.run) { p.counting = false; return; }
    if (!p.counting) { if (d.counting) d.stop(); d.start(); p.counting = true; return; }
    const draws = d.counting ? d.stop() : null;
    this.pending = null;
    const fr = prof.frames.slice(-SPOT_FRAMES), ids = STACK.map((s) => s.paths.map((q) => prof.scopeId(q)));
    const split: Record<string, number> = { frame: fr.reduce((s, f) => s + f.cpu, 0) / fr.length };
    STACK.forEach((st, k) => { split[st.label] = fr.reduce((s, f) => s + partsOf(f, ids)[k], 0) / fr.length; });
    const gpu: Record<string, number> = {};
    prof.gpuPasses.forEach((name, i) => {
      const v = fr.map((f) => f.gpu[i]).filter((x) => x !== undefined && !Number.isNaN(x));
      if (v.length) gpu[name] = v.reduce((s, x) => s + x, 0) / v.length;
    });
    const { room, at } = this.host.spot();
    const near = (k: string) => { const m = this.costAt.get(k); return !!m && m.room === room && Math.hypot(m.at[0] - at[0], m.at[1] - at[1]) <= SPOT_NEAR; };
    const costs = new Map([...this.costs].filter(([k]) => near(k)));
    const id = this.spots.reduce((m, s) => Math.max(m, s.id), 0) + 1;
    this.spots.push(makeSpot(id, { label: p.label, build: this.host.build, room, at, frames: fr.length, split, gpu, nodes: this.host.census(), draws, costs }));
    this.spots = this.spots.slice(-MAX_SPOTS);
    saveSpots(this.spots);
    if (this.spotLabel) this.spotLabel.value = '';
    this.setSpotNote(`Pinned ${this.spots[this.spots.length - 1].label}.`);
    this.drawSpots();
  }

  /** Drop a pin waiting on its draw count (the panel shut). */
  private dropPin(): void {
    if (!this.pending) return;
    if (this.pending.counting && this.host.draws().counting) this.host.draws().stop();
    this.pending = null;
    this.setSpotNote('Not pinned: the panel was shut.');
  }

  private setSpotNote(text: string): void { if (this.spotNote) this.spotNote.textContent = text; }

  /** The pins side by side: a column each, the baseline's values and the others' differences from it. */
  private drawSpots(): void {
    const el = this.spotsEl;
    if (!el) return;
    const sp = this.spots;
    if (!sp.length) { el.innerHTML = '<div class="tune-hint">No pins yet.</div>'; return; }
    const bi = Math.max(0, sp.findIndex((s) => s.id === this.baseSpot));
    const head = sp.map((s, i) => `<th title="${esc(`${s.room} at ${s.at.join(', ')}; ${s.build}; ${s.made}; over ${s.frames} frames`)}">` +
      `<span data-base="${s.id}" style="cursor:pointer;${i === bi ? 'text-decoration:underline' : ''}">${esc(s.label)}</span> <span data-drop="${s.id}" style="cursor:pointer;opacity:.6">✕</span></th>`).join('');
    let group = '';
    const body = compareRows(sp).map((r) => {
      const g = r.group !== group ? `<tr><th colspan="${sp.length + 1}" style="text-align:left">${esc(r.group)}</th></tr>` : '';
      group = r.group;
      return g + `<tr><td>${esc(r.label)}</td>${r.values.map((v, i) => `<td>${cellText(v, r.values[bi], r.unit, i === bi)}</td>`).join('')}</tr>`;
    }).join('');
    el.innerHTML = `<table class="tune-tab census"><tr><th></th>${head}</tr>${body}</table>`;
  }

  private spotsClick(e: Event): void {
    const t = e.target as HTMLElement;
    if (t.dataset.base) { this.baseSpot = Number(t.dataset.base); this.drawSpots(); }
    else if (t.dataset.drop) {
      const id = Number(t.dataset.drop);
      this.spots = this.spots.filter((s) => s.id !== id);
      saveSpots(this.spots);
      this.drawSpots();
    }
  }

  /** The pins as a JSON download. */
  private exportSpots(): void {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ spots: this.spots }, null, 2)], { type: 'application/json' }));
    const a = h('a');
    a.href = url; a.download = `spots-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private fillCensus(root: HTMLElement): void {
    const cost = panelSection('Cost: hide it, or measure it', true, root);
    this.costEl = h('div');
    this.costEl.addEventListener('click', (e) => this.costClick(e));
    this.stateEl = h('div', 'cost-state');
    const style = h('style'); style.textContent = COST_CSS;
    const all = this.allBtn = h('button', '', 'Measure all');
    all.title = 'Measure every category in turn (about 6 s each); stand still';
    all.addEventListener('click', () => this.measure(CATEGORIES.filter((k) => !this.nodes || this.nodes.by[k].walked > 0).map((cat) => ({ cat }))));
    const stop = h('button', '', 'Stop');
    stop.addEventListener('click', () => { this.stopMeasuring('stopped'); this.drawCost(); });
    const show = h('button', '', 'Show all');
    show.title = 'Every category shown and every pass on again';
    show.addEventListener('click', () => { if (!this.run) { this.host.switches().clear(); this.drawCost(); } });
    const acts = h('div', 'tune-chips');
    acts.append(all, stop, show);
    cost.append(style, acts, this.stateEl, this.costEl, h('div', 'tune-hint',
      'off: hide a category (gone from every pass: no nodes, matrices, shadow or draws) or turn a pass off. ' +
      '▶ measures what it costs where you stand: off and on, 30 frames at a time, for about 6 s. Stand still while it runs. ' +
      'A bar is solid as far as the cost is about 95% sure and faint as far as it may be; "about 0" can\'t be told from nothing. Bars don\'t add up to a frame: what lies behind a hidden thing gets drawn instead. Hover a row for the numbers, draw calls included. A hidden category draws nothing, so its calls below read 0.'));
    this.censusEl = h('div', 'tune-hint', 'Counting...');
    const sec = panelSection('What is in the frame, by category', true, root);
    sec.append(this.censusEl, h('div', 'tune-hint',
      'Once a second. nodes: scene nodes walked; mat: matrices recomputed. Both cost processor time, in view or not. ' +
      'view: objects drawn (past the frustum test); calls and tris: one frame\'s, shadow pass included. The more orange a number, the nearer it is to the largest in its column. Hover a heading for more. ' +
      'scripts/frame-cost.mjs counts nodes and matrices the same way.'));
    this.drawCost();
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
    acts.append(rec, copy, clear, h('div', 'tune-hint', 'Run a saved recording: put it in game/bench/ and run npm run profile -- bench/<file>.json (game/docs/profiling.md).'));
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
    const parts = (f: FrameRec): number[] => partsOf(f, ids);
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
