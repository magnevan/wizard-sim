/**
 * What a load is doing now and how long each of its stages took, from the page's start (boot) or from the room switch
 * to the first frame drawn with nothing left to wait for. The code doing the work names its stage here as it starts it
 * (`enter`) and what it is on (`detail`, `count`); a stage runs until the next is entered, so the stages add up to the
 * total. The page's freezes (load-watch.ts) are put down to what was named while they lasted. The loading screen draws
 * the open load; a finished one is printed in the console, listed in F4 Stats, and read by scripts/loading-check.mjs.
 * With no load open, reports are dropped (labs, a change of mood). why: code/2026-12-20-load-timing, code/2026-12-22-loading-detail
 */

/** The stages, in the order they run. `js`, `setup` and `start` are boot only, `rehearsal` once a page. */
export const STAGES = ['js', 'setup', 'fetch', 'build', 'batch', 'bake', 'start', 'shaders', 'ground', 'settle', 'rehearsal'] as const;
export type Stage = (typeof STAGES)[number];

/** What each stage covers, in words. */
export const STAGE_TEXT: Record<Stage, string> = {
  js: 'Game code',
  setup: 'Spell textures and renderer',
  fetch: 'Scene, models and textures',
  build: 'Building the map',
  batch: 'Grouping the map\'s pieces',
  bake: 'Light and shade',
  start: 'Rules, sound and panels',
  shaders: 'Compiling shaders',
  ground: 'Painting the ground',
  settle: 'First frames',
  rehearsal: 'Casting every spell once',
};

/** A page freeze at least this long is listed (ms). */
const FREEZE_MIN = 250;
/** How many of a load's freezes are kept, the longest. */
const FREEZES = 12;

/** A stretch in which the page couldn't answer: when it began (ms from the load's start), how long, and what was being done. */
export interface Freeze { at: number; ms: number; stage: Stage; text: string }

export interface LoadTimes {
  scene: string;
  /** The page's first load: its total counts from the page's start. */
  boot: boolean;
  stages: Partial<Record<Stage, number>>;
  /** More about a stage, after its time. */
  notes: Partial<Record<Stage, string>>;
  /** The longest freezes, longest first. */
  freezes: Freeze[];
  /** Files that arrived during the load, those of them the browser already had, and the bytes that came over the network. */
  files: number;
  cached: number;
  bytes: number;
  /** ms of the load the page spent in a hidden tab. */
  hidden: number;
  /** ms, start to ready. */
  total: number;
}

/** What the open load is on: `done` of `total` `unit`s (total 0: not counted), and in words. */
export interface LoadNow { stage: Stage; since: number; text: string; done: number; total: number; unit: string }

type Open = LoadTimes & { at: number; now: LoadNow; marks: { at: number; stage: Stage; text: string }[] };

export class LoadTiming {
  /** The load under way, or null. `at` is its start (performance.now). */
  open: Open | null = null;
  /** The finished loads, oldest first. */
  readonly loads: LoadTimes[] = [];
  /** The last load finished, whose last freeze is only reported after its last frame. */
  private last: Open | null = null;

  constructor(private now: () => number = () => performance.now()) {}

  /** The page's own load, open from the page's start with its code still coming. */
  page(): void { this.open ??= this.fresh('', true, 0, 'js'); }

  /** The game code runs, `run` ms after its last script arrived. */
  boot(run: number): void {
    this.page();
    this.note('js', `${secs(run)} of it after the last script arrived`);
    this.enter('setup');
  }

  /** A scene's load starts: the page's own goes on with it; any other still open is dropped (its scene was never shown). */
  begin(scene: string): void {
    if (this.open?.boot && !this.open.scene) { this.open.scene = scene; this.enter('fetch'); return; }
    this.open = this.fresh(scene, false, this.now(), 'fetch');
  }

  private fresh(scene: string, boot: boolean, at: number, stage: Stage): Open {
    return {
      scene, boot, at, stages: {}, notes: {}, freezes: [], files: 0, cached: 0, bytes: 0, hidden: 0, total: 0,
      now: { stage, since: at, text: '', done: 0, total: 0, unit: '' }, marks: [{ at, stage, text: '' }],
    };
  }

  /** A stage starts, ending the one before. Entered again, a stage goes on adding to its time. */
  enter(stage: Stage, text = ''): void {
    const o = this.open;
    if (!o) return;
    if (o.now.stage !== stage) { this.close(o); o.now = { stage, since: this.now(), text: '', done: 0, total: 0, unit: '' }; }
    this.detail(text);
  }

  /** What the stage is on now, in words, with nothing to count. */
  detail(text: string): void {
    if (this.open) this.open.now.total = 0;
    this.say(text);
  }

  private say(text: string): void {
    const o = this.open;
    if (!o) return;
    o.now.text = text;
    o.marks.push({ at: this.now(), stage: o.now.stage, text });
  }

  /** How far the stage is: `done` of `total` `unit`s, and what it is on now if that's known. */
  count(done: number, total: number, unit: string, text?: string): void {
    const o = this.open;
    if (!o) return;
    o.now.done = done; o.now.total = total; o.now.unit = unit;
    if (text !== undefined) this.say(text);
  }

  /** More about a stage, for its row. */
  note(stage: Stage, text: string): void { if (this.open) this.open.notes[stage] = text; }

  /**
   * The same reports, dropped once another load has opened: for work that can outlive the load that asked for it (a room
   * switch while a room still loads).
   */
  mine(): Pick<LoadTiming, 'enter' | 'detail' | 'count' | 'note'> {
    const o = this.open;
    const own = <A extends unknown[]>(f: (...a: A) => void) => (...a: A): void => { if (this.open === o) f.apply(this, a); };
    return { enter: own(this.enter), detail: own(this.detail), count: own(this.count), note: own(this.note) };
  }

  /** The page was frozen for `took` ms from `start` (performance.now): put down to what was named the longest meanwhile. */
  freeze(start: number, took: number): void {
    if (took < FREEZE_MIN) return;
    const o = this.last && start < this.last.at + this.last.total ? this.last : this.open;
    if (!o || start + took <= o.at) return;
    const end = start + took;
    let best = o.marks[0], most = -1;
    o.marks.forEach((m, i) => {
      const over = Math.min(end, o.marks[i + 1]?.at ?? Infinity) - Math.max(start, m.at);
      if (over > most) { most = over; best = m; }
    });
    o.freezes.push({ at: Math.max(0, start - o.at), ms: took, stage: best.stage, text: best.text });
    o.freezes.sort((a, b) => b.ms - a.ms);
    if (o.freezes.length > FREEZES) o.freezes.length = FREEZES;
  }

  /** A file arrived, its download begun at `start`: `bytes` over the network, none if the browser had it. */
  file(start: number, bytes: number): void {
    const o = this.open;
    if (!o || start < o.at) return;
    o.files++; o.bytes += bytes;
    if (!bytes) o.cached++;
  }

  /** The tab was hidden from `start` until now. */
  hidden(start: number): void { if (this.open) this.open.hidden += this.now() - Math.max(start, this.open.at); }

  private close(o: Open): void { o.stages[o.now.stage] = (o.stages[o.now.stage] ?? 0) + this.now() - o.now.since; }

  /** The open load is ready: close it and return it (null if none is open). */
  finish(): LoadTimes | null {
    const o = this.open;
    if (!o) return null;
    this.close(o);
    o.total = this.now() - o.at;
    this.open = null; this.last = o;
    this.loads.push(o);
    if (this.loads.length > 20) this.loads.shift();
    return o;
  }

  /** The last load's marks are no longer needed: every freeze in it has been reported. */
  settle(): void { this.last = null; for (const l of this.loads) (l as Partial<Open>).marks = []; }
}

/** A time in seconds, as the screen and the report show it. */
export const secs = (v: number): string => `${(v / 1000).toFixed(v < 9950 ? 1 : 0)} s`;

/** What the open load is on, in one line: its count and its words. */
export function nowText(n: LoadNow): string {
  return [n.total ? `${n.done} of ${n.total} ${n.unit}` : '', n.text].filter(Boolean).join(' · ');
}

export const filesText = (l: LoadTimes): string => `${l.files} files, ${(l.bytes / 1e6).toFixed(1)} MB downloaded${l.cached ? `, ${l.cached} already in the browser's cache` : ''}`;
export const freezeText = (f: Freeze): string => `${secs(f.ms)} in "${STAGE_TEXT[f.stage]}"${f.text ? ` (${f.text})` : ''}`;

/** A load's rows, one a stage that ran, then the total, the longest freeze, the files and any time hidden: [name, time, more]. */
export function loadRows(load: LoadTimes): [string, string, string][] {
  const rows: [string, string, string][] = [];
  for (const s of STAGES) {
    const v = load.stages[s];
    if (v !== undefined) rows.push([s, secs(v), [STAGE_TEXT[s], load.notes[s]].filter(Boolean).join('; ')]);
  }
  rows.push(['total', secs(load.total), load.boot ? 'page start to ready' : 'room switch to ready']);
  if (load.freezes.length) rows.push(['longest freeze', secs(load.freezes[0].ms), freezeText(load.freezes[0])]);
  rows.push(['files', String(load.files), filesText(load)]);
  if (load.hidden > 0) rows.push(['tab hidden', secs(load.hidden), 'part of the times above']);
  return rows;
}

/** A load as printed and copied: a heading, a line a stage, then every freeze listed. */
export function loadLines(load: LoadTimes): string[] {
  const head = `[load] ${load.scene} (${load.boot ? 'boot' : 'room switch'})`;
  return [
    head, ...loadRows(load).map(([k, v, what]) => `[load]   ${k.padEnd(15)}${v.padStart(8)}  ${what}`),
    ...load.freezes.map((f) => `[load]   frozen at ${secs(f.at).padStart(7)} for ${freezeText(f)}`),
  ];
}

/** The page's own. */
export const loadTiming = new LoadTiming();

/** The load to copy: the one under way as far as it is, else the last finished; the browser and graphics card on top. */
export function loadReport(about: string[]): string {
  const o = loadTiming.open;
  const load = o ? { ...o, stages: { ...o.stages, [o.now.stage]: (o.stages[o.now.stage] ?? 0) + performance.now() - o.now.since }, total: performance.now() - o.at } : loadTiming.loads.at(-1);
  return [...about, ...(o ? [`Still loading, on: ${STAGE_TEXT[o.now.stage]} · ${nowText(o.now)}`] : []), ...(load ? loadLines(load).map((l) => l.replace('[load] ', '')) : ['No load yet'])].join('\n');
}
