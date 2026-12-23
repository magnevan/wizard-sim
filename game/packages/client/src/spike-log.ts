/**
 * The lag spikes of this visit, kept from boot whatever panel is open: every frame that kept the player waiting far
 * longer than the ones round it, with where they stood, the parts of the frame that grew (profiler.ts's marks, timed in
 * its light mode) and what else went on: shaders compiled, pictures and shapes sent to the graphics card, files that had
 * just arrived, scripts the browser ran between frames. F4 Stats lists them and copies them as text, and a report
 * (match-log.ts) carries the long ones. why: code/2026-12-23-spike-log
 */
import type { FrameRec, ScopeInfo } from './profiler';

/** A spike: over twice the usual frame, and at least this much longer than it (ms). */
const OVER_MS = 30;
/** The usual frame is the median of this many. */
const USUAL_FRAMES = 60;
/** Spikes kept, the latest. */
const KEEP = 60;
/** A file counts as just arrived for this long (ms): it is unpacked and first drawn a few frames later. */
const FRESH_MS = 1000;
/** Parts under this many ms more than usual aren't named. */
const PART_MS = 4;

/** What the page holds on the graphics card, once a frame (three's renderer.info); `program` is the newest shader program's number: a count would miss one made as another goes. */
export interface Held { program: number; textures: number; geometries: number; compiling?: number; early?: readonly string[] }

export interface Spike {
  /** ms the player waited from this frame's start to the next one's, and what a frame took round then. */
  ms: number;
  usual: number;
  /** ms of it the game's own frame worked; the rest passed between frames. */
  work: number;
  /** Seconds since the page opened. */
  at: number;
  tick: number;
  room: string;
  x: number;
  y: number;
  /** The parts that took longer than usual, the worst first. */
  parts: { path: string; ms: number }[];
  /** What was new on the graphics card in the frame. */
  shaders: string[];
  textures: number;
  geometries: number;
  /** New meshes whose shaders the driver was still at, and those shown before theirs were ready (newcomers.ts). */
  compiling: number;
  early: string[];
  steps: number;
  /** Files that had just arrived. */
  files: string[];
  /** Scripts the browser ran, and for how long (Chrome's long animation frames; reported a moment later). */
  scripts: string[];
}

export interface SpikeHost {
  held(): Held;
  /** Names of the shader programs made after number `after`. */
  shaders(after: number): string[];
  spot(): { room: string; x: number; y: number };
}

const median = (xs: readonly number[]): number => [...xs].sort((a, b) => a - b)[xs.length >> 1] ?? 0;
/** A file's name without its folders, build hash or query. */
export const fileName = (url: string): string => (url.split('/').pop() ?? url).replace(/[?#].*$/, '').replace(/-[\w-]{8}(?=\.\w+$)/, '');

export class SpikeLog {
  readonly spikes: Spike[] = [];
  /** How many there have been, those let go included. */
  count = 0;
  onSpike: (s: Spike) => void = () => { /* nobody listens */ };
  private walls: number[] = [];
  /** Each part's own ms, usually (a running mean of the quiet frames), by scope id. */
  private usual = new Float32Array(0);
  private self = new Float32Array(0);
  private began = 0;
  private work = 0;
  private tick = 0;
  private steps = 0;
  private was: Held = { program: -1, textures: 0, geometries: 0 };
  private now: Held = this.was;
  private files: { name: string; at: number }[] = [];

  constructor(private host: SpikeHost) {}

  /** The last frame doesn't count: the tab was hidden, or a room is loading (its own report covers it). */
  skip(): void { this.began = 0; }

  /** A frame starts at `t`: the one before it has now taken all the time the player saw. */
  start(t: number, tick: number): void {
    if (this.began) this.close(t);
    this.began = t; this.tick = tick; this.steps = 0;
  }

  step(): void { this.steps++; }

  /** The frame's own work is done: `f` holds its parts. */
  end(f: FrameRec, scopes: readonly ScopeInfo[]): void {
    this.work = f.cpu;
    if (this.self.length < f.ms.length) { this.self = new Float32Array(f.ms.length); this.usual = new Float32Array(f.ms.length).fill(NaN); }
    for (const s of scopes) this.self[s.id] = f.ms[s.id];
    for (const s of scopes) if (s.parent >= 0) this.self[s.parent] -= f.ms[s.id];
    this.scopes = scopes;
    this.was = this.now; this.now = this.host.held();
  }
  private scopes: readonly ScopeInfo[] = [];

  private close(t: number): void {
    const ms = t - this.began, usual = median(this.walls), { self, usual: mean } = this;
    const spike = this.walls.length >= USUAL_FRAMES / 2 && ms > 2 * usual && ms - usual > OVER_MS;
    if (spike) {
      const { room, x, y } = this.host.spot();
      const s: Spike = {
        ms, usual, work: this.work, at: this.began / 1000, tick: this.tick, room, x, y, steps: this.steps,
        parts: this.scopes.map((p) => ({ path: p.path, ms: self[p.id] - (mean[p.id] || 0) })).filter((p) => p.ms >= PART_MS).sort((a, b) => b.ms - a.ms).slice(0, 4),
        shaders: this.now.program > this.was.program ? this.host.shaders(this.was.program) : [],
        textures: Math.max(0, this.now.textures - this.was.textures), geometries: Math.max(0, this.now.geometries - this.was.geometries),
        compiling: this.now.compiling ?? 0, early: [...(this.now.early ?? [])],
        files: this.files.filter((f) => f.at > this.began - FRESH_MS && f.at < t).map((f) => f.name),
        scripts: [],
      };
      this.spikes.push(s); this.count++;
      if (this.spikes.length > KEEP) this.spikes.shift();
      this.onSpike(s);
    } else for (const p of this.scopes) mean[p.id] = Number.isNaN(mean[p.id]) ? self[p.id] : mean[p.id] * 0.95 + self[p.id] * 0.05;
    // (a machine that turns slow for good becomes the usual within a second)
    this.walls.push(ms);
    if (this.walls.length > USUAL_FRAMES) this.walls.shift();
  }

  file(url: string, at: number): void {
    this.files.push({ name: fileName(url), at });
    if (this.files.length > 40) this.files.shift();
  }

  /** The browser says what ran in a long frame of its own counting: put on the spike it overlaps most. */
  ran(at: number, ms: number, scripts: string[]): void {
    const over = (s: Spike) => Math.min(at + ms, s.at * 1000 + s.ms) - Math.max(at, s.at * 1000);
    const s = this.spikes.reduce<Spike | null>((best, x) => (over(x) > (best ? over(best) : 0) ? x : best), null);
    if (s) s.scripts.push(...scripts);
  }

  text(about: readonly string[] = []): string {
    const head = `${this.count} lag spike${this.count === 1 ? '' : 's'} since the page opened${this.count > this.spikes.length ? `, the last ${this.spikes.length} below` : ''}`;
    return [...about, head, ...this.spikes.map((s) => `${line(s)}\n    ${detail(s)}`)].join('\n');
  }
}

/** The likely cause, in a few words. */
export function cause(s: Spike): string {
  if (s.shaders.length) return `${s.shaders.length} shader${s.shaders.length > 1 ? 's' : ''} compiled`;
  if (s.early.length) return 'shown before its shaders were ready';
  const extra = s.ms - s.usual, top = s.parts[0], gap = s.ms - s.work;
  if (gap > extra / 2) {
    const ran = s.scripts.length ? 'a script between frames' : 'the graphics card or the browser, not the game\'s own work';
    return s.files.length ? `${ran}, as files arrived` : ran;
  }
  if (s.textures + s.geometries > 3 && top?.path.startsWith('draw')) return 'new things sent to the graphics card';
  if (s.steps > 3 && top?.path.startsWith('sim')) return 'the game catching up after a slow frame';
  return top ? top.path : 'nothing marked';
}

export const line = (s: Spike): string => `${s.at.toFixed(1)} s: ${s.ms.toFixed(0)} ms (usually ${s.usual.toFixed(0)}) at ${s.room} ${s.x.toFixed(0)}, ${s.y.toFixed(0)}: ${cause(s)}`;

function detail(s: Spike): string {
  const list = (xs: readonly string[], n = 6) => [...new Set(xs)].slice(0, n).join(', ');
  return [
    `tick ${s.tick}, ${s.steps} steps, own work ${s.work.toFixed(0)} ms`,
    ...s.parts.map((p) => `${p.path} +${p.ms.toFixed(0)}`),
    ...(s.textures ? [`${s.textures} new textures`] : []), ...(s.geometries ? [`${s.geometries} new shapes`] : []),
    ...(s.shaders.length ? [`shaders: ${list(s.shaders)}`] : []),
    ...(s.compiling ? [`${s.compiling} still compiling`] : []), ...(s.early.length ? [`not ready: ${list(s.early)}`] : []),
    ...(s.files.length ? [`just arrived: ${list(s.files)}`] : []),
    ...(s.scripts.length ? [`ran: ${list(s.scripts)}`] : []),
  ].join('; ');
}

type LongFrame = PerformanceEntry & { scripts?: { duration: number; invoker: string; sourceURL: string; sourceFunctionName: string }[] };

/** Tell the log what the browser itself knows: files as they arrive, and what ran in its long frames but the game's frame itself (`own`, by its invoker). */
export function watchSpikes(log: SpikeLog, own: RegExp): void {
  const observe = (type: string, each: (e: PerformanceEntry) => void) => {
    if (PerformanceObserver.supportedEntryTypes?.includes(type)) new PerformanceObserver((l) => l.getEntries().forEach(each)).observe({ type });
  };
  observe('resource', (e) => log.file(e.name, (e as PerformanceResourceTiming).responseEnd));
  observe('long-animation-frame', (e) => log.ran(e.startTime, e.duration, ((e as LongFrame).scripts ?? [])
    .filter((s) => s.duration >= 10 && !own.test(s.invoker))
    .map((s) => `${s.sourceFunctionName || s.invoker} in ${fileName(s.sourceURL)} ${s.duration.toFixed(0)} ms`)));
  document.addEventListener('visibilitychange', () => log.skip());
}
