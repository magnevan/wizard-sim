/**
 * The frame profiler: where a frame's milliseconds go. Code marks its parts with `prof.begin('name')` / `prof.end()`
 * (they nest: 'draw' › 'spells' › 'fire spray'), sets per-frame counters with `prof.count`, and wraps GPU passes in
 * `prof.gpuBegin` / `prof.gpuEnd` (WebGL2 timer queries; their results arrive a few frames late and are filed under the
 * frame that issued them). The game loop brackets each frame with `frameStart` / `frameEnd`.
 *
 * Off (`on` and `light` false) every call returns at once, so the marks stay in the code for good. `light` times the scopes
 * of the running frame into one record used over and over, and nothing else: cheap enough to leave on, for the spike log
 * (spike-log.ts). On, it keeps the last `keep`
 * frames: the F7 panel (profile-panel.ts) draws them live, and a benchmark run (bench.ts, scripts/profile.mjs) keeps
 * them all and hands them to the report. `trace` also writes each scope as a performance.measure, so the scopes show
 * in a Chrome DevTools Performance recording beside the browser's own work (GC, compiles, GPU).
 *
 * Scopes and counters live in registries (a number per name, per parent), so a frame's record is a few typed arrays
 * and marking a scope builds no strings: the profiler mustn't make the garbage it is meant to find.
 */

/** The most scopes, counters and GPU passes a run can name (the rest are dropped, with one warning). */
const MAX_SCOPES = 160;
const MAX_COUNTERS = 32;
const MAX_GPU = 16;

export interface FrameRec {
  /** Sequence number (frames since reset). */
  seq: number;
  /** The sim tick when the frame was drawn. */
  tick: number;
  /** Start of the frame (performance.now()). */
  t: number;
  /** ms since the previous frame started (what the player sees: 16.7 at 60 fps). */
  wall: number;
  /** ms of the page's own work in the frame: frameStart to frameEnd. */
  cpu: number;
  /** ms per scope (inclusive of its children), indexed by scope id. */
  ms: Float32Array;
  /** ms per GPU pass, NaN until its query lands (or when there are no timer queries). */
  gpu: Float32Array;
  /** Counter values, indexed by counter id (NaN: not set this frame). */
  n: Float32Array;
}

export interface ScopeInfo { id: number; name: string; path: string; parent: number; depth: number }

/** A run's frames, columnar, for JSON (the report, the bench script). */
export interface ProfileDump {
  scopes: ScopeInfo[];
  counters: string[];
  gpuPasses: string[];
  gpuTimer: boolean;
  frames: { tick: number[]; wall: number[]; cpu: number[]; ms: number[][]; gpu: number[][]; n: number[][] };
}

type TimerExt = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };

export class Profiler {
  on = false;
  /** Time the scopes even while off, for `lightFrame`. */
  light = false;
  /** Mirror scopes into performance.measure (DevTools' Timings track). */
  trace = false;
  /** Frames kept (a ring); Infinity during a benchmark. */
  keep = 600;
  readonly frames: FrameRec[] = [];
  readonly scopes: ScopeInfo[] = [];
  readonly counters: string[] = [];
  readonly gpuPasses: string[] = [];
  private kids: Map<string, number>[] = [new Map()];   // kids[parent + 1]: name -> scope id (parent -1 is the root)
  private counterIds = new Map<string, number>();
  private gpuIds = new Map<string, number>();
  private stack: number[] = [];
  private starts: number[] = [];
  private cur: FrameRec | null = null;
  /** The record light frames share. */
  private readonly shared: FrameRec = { seq: -1, tick: 0, t: 0, wall: NaN, cpu: 0, ms: new Float32Array(MAX_SCOPES), gpu: new Float32Array(0), n: new Float32Array(0) };
  private seq = 0;
  private lastStart = 0;
  private warned = false;
  private gl: WebGL2RenderingContext | null = null;
  private ext: TimerExt | null = null;
  private gpuOpen: { q: WebGLQuery; id: number } | null = null;
  private pending: { q: WebGLQuery; id: number; seq: number }[] = [];
  private pool: WebGLQuery[] = [];

  /** Use this WebGL2 context's timer queries for gpuBegin / gpuEnd (none: the GPU columns stay NaN). */
  attachGl(gl: WebGL2RenderingContext | WebGLRenderingContext): void {
    if (!('createQuery' in gl)) return;
    this.gl = gl as WebGL2RenderingContext;
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null;
  }

  /** The scopes are being timed. */
  get timing(): boolean { return this.on || this.light; }

  /** The frame that just ended (frameEnd), kept or light; good until the next one starts. */
  lastFrame: FrameRec | null = null;

  get gpuTimer(): boolean { return !!this.ext; }

  /** Forget every frame (the registries stay, so ids keep their meaning). */
  reset(): void { this.frames.length = 0; this.cur = null; this.stack.length = 0; this.starts.length = 0; this.lastStart = 0; this.pending.length = 0; }

  frameStart(now: number, tick: number): void {
    this.lastFrame = null;
    if (!this.on) {
      this.cur = null;
      if (!this.light) return;
      this.cur = this.shared;
      this.cur.ms.fill(0); this.cur.t = now; this.cur.tick = tick;
      this.stack.length = 0; this.starts.length = 0;
      return;
    }
    this.pollGpu();
    const f: FrameRec = {
      seq: this.seq++, tick, t: now, wall: this.lastStart ? now - this.lastStart : NaN, cpu: 0,
      ms: new Float32Array(MAX_SCOPES), gpu: new Float32Array(MAX_GPU).fill(NaN), n: new Float32Array(MAX_COUNTERS).fill(NaN),
    };
    this.lastStart = now;
    this.cur = f;
    this.stack.length = 0; this.starts.length = 0;
  }

  frameEnd(now = performance.now()): void {
    const f = this.cur;
    if (!this.timing || !f) return;
    while (this.stack.length) this.end(now);   // a scope left open (an exception) closes with the frame
    f.cpu = now - f.t;
    this.lastFrame = f;
    if (f === this.shared) { this.cur = null; return; }
    this.frames.push(f);
    if (this.frames.length > this.keep) this.frames.splice(0, this.frames.length - this.keep);
    this.cur = null;
  }

  /** Run `fn` as if there were no profiler: no scopes, no GPU queries (heat-probe.ts, whose own queries can't nest in them). */
  quietly(fn: () => void): void {
    const { cur, on, light } = this;
    this.cur = null; this.on = false; this.light = false;
    try { fn(); } finally { this.cur = cur; this.on = on; this.light = light; }
  }

  begin(name: string): void {
    if (!this.cur) return;
    const parent = this.stack.length ? this.stack[this.stack.length - 1] : -1;
    let id = this.kids[parent + 1].get(name);
    if (id === undefined) id = this.register(name, parent);
    this.stack.push(id);
    this.starts.push(performance.now());
  }

  end(now = performance.now()): void {
    if (!this.cur || !this.stack.length) return;
    const id = this.stack.pop()!, t0 = this.starts.pop()!;
    if (id >= 0) this.cur.ms[id] += now - t0;
    if (this.trace && id >= 0) performance.measure(this.scopes[id].path, { start: t0, end: now });
  }

  /** `fn` as a scope (for one-liners; begin/end is cheaper in hot code, as it makes no closure). */
  time<T>(name: string, fn: () => T): T {
    if (!this.cur) return fn();
    this.begin(name);
    try { return fn(); } finally { this.end(); }
  }

  /**
   * Run `fn` as a sibling of the innermost scope, with its own GPU query: for work a library does in the middle of one
   * call that we time as a scope (three renders the shadow map inside renderer.render). The innermost scope and the open
   * GPU query close before `fn` and reopen after, adding to the same rows, so neither counts `fn`'s time.
   */
  aside<T>(name: string, fn: () => T): T {
    if (!this.cur || !this.stack.length || this.stack[this.stack.length - 1] < 0) return fn();
    const top = this.scopes[this.stack[this.stack.length - 1]].name;
    const gpu = this.gpuOpen ? this.gpuPasses[this.gpuOpen.id] : null;
    this.gpuEnd(); this.end();
    this.begin(name); this.gpuBegin(name);
    try { return fn(); } finally {
      this.gpuEnd(); this.end();
      this.begin(top); if (gpu) this.gpuBegin(gpu);
    }
  }

  /** Set a counter for this frame (`add`: add to it instead). */
  count(name: string, v: number, add = false): void {
    if (!this.on || !this.cur || this.cur === this.shared) return;
    let id = this.counterIds.get(name);
    if (id === undefined) {
      if (this.counters.length >= MAX_COUNTERS) return this.warnFull();
      id = this.counters.length; this.counters.push(name); this.counterIds.set(name, id);
    }
    const n = this.cur.n;
    n[id] = add && !Number.isNaN(n[id]) ? n[id] + v : v;
  }

  /** Time a GPU pass. Timer queries can't nest: a gpuBegin while one is open is ignored (and so is its gpuEnd). */
  gpuBegin(name: string): void {
    if (!this.on || !this.cur || this.cur === this.shared || !this.ext || !this.gl || this.gpuOpen) return;
    let id = this.gpuIds.get(name);
    if (id === undefined) {
      if (this.gpuPasses.length >= MAX_GPU) return this.warnFull();
      id = this.gpuPasses.length; this.gpuPasses.push(name); this.gpuIds.set(name, id);
    }
    const q = this.pool.pop() ?? this.gl.createQuery();
    if (!q) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.gpuOpen = { q, id };
  }

  gpuEnd(): void {
    if (!this.gpuOpen || !this.gl || !this.ext || !this.cur) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.pending.push({ ...this.gpuOpen, seq: this.cur.seq });
    this.gpuOpen = null;
  }

  /** Collect the GPU timings that have landed (each frame, and once more at the end of a run: flushGpu). */
  pollGpu(): void {
    const gl = this.gl, ext = this.ext;
    if (!gl || !ext || !this.pending.length) return;
    const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT) as boolean;
    let k = 0;
    for (; k < this.pending.length; k++) {
      const p = this.pending[k];
      if (!gl.getQueryParameter(p.q, gl.QUERY_RESULT_AVAILABLE)) break;
      const ns = gl.getQueryParameter(p.q, gl.QUERY_RESULT) as number;
      const f = this.frameBySeq(p.seq);
      if (f && !disjoint) f.gpu[p.id] = (Number.isNaN(f.gpu[p.id]) ? 0 : f.gpu[p.id]) + ns / 1e6;
      this.pool.push(p.q);
    }
    if (k) this.pending.splice(0, k);
  }

  /** Wait (a few frames' worth of polling) for the last GPU timings of a run. */
  async flushGpu(): Promise<void> {
    for (let i = 0; i < 30 && this.pending.length; i++) { await new Promise((r) => setTimeout(r, 16)); this.pollGpu(); }
  }

  /** Every frame kept, columnar, for JSON. */
  dump(): ProfileDump {
    const fr = this.frames, ns = this.scopes.length, nc = this.counters.length, ng = this.gpuPasses.length;
    const col = (len: number, get: (f: FrameRec, i: number) => number) => Array.from({ length: len }, (_, i) => fr.map((f) => round(get(f, i))));
    return {
      scopes: this.scopes.slice(), counters: this.counters.slice(), gpuPasses: this.gpuPasses.slice(), gpuTimer: this.gpuTimer,
      frames: {
        tick: fr.map((f) => f.tick), wall: fr.map((f) => round(f.wall)), cpu: fr.map((f) => round(f.cpu)),
        ms: col(ns, (f, i) => f.ms[i]), gpu: col(ng, (f, i) => f.gpu[i]), n: col(nc, (f, i) => f.n[i]),
      },
    };
  }

  scopeId(path: string): number { return this.scopes.findIndex((s) => s.path === path); }
  counterId(name: string): number { return this.counterIds.get(name) ?? -1; }

  private frameBySeq(seq: number): FrameRec | undefined {
    const fr = this.frames, k = fr.length - 1 - (fr.length ? fr[fr.length - 1].seq - seq : 0);
    return fr[k]?.seq === seq ? fr[k] : this.cur?.seq === seq ? this.cur : undefined;
  }

  private register(name: string, parent: number): number {
    if (this.scopes.length >= MAX_SCOPES) { this.warnFull(); return -1; }
    const id = this.scopes.length, p = parent >= 0 ? this.scopes[parent] : null;
    this.scopes.push({ id, name, path: p ? `${p.path}/${name}` : name, parent, depth: p ? p.depth + 1 : 0 });
    this.kids[parent + 1].set(name, id);
    this.kids[id + 1] = new Map();
    return id;
  }

  private warnFull(): void {
    if (!this.warned) console.warn('profiler: too many scopes, counters or GPU passes; the rest are not recorded');
    this.warned = true;
  }
}

/** NaN and Infinity aren't JSON: they go out as null. Three decimals is a microsecond. */
const round = (v: number): number => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : (null as unknown as number));

/** The one profiler the game's code marks. */
export const prof = new Profiler();
