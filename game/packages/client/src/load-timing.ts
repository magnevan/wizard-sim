/**
 * How long each stage of a load took, from the page's start (boot) or from the room switch to the first frame drawn
 * with nothing left to wait for. The code doing a stage reports it here; a finished load is printed as one console line
 * a stage, listed in F4 Stats, and read by scripts/loading-check.mjs. With no load open, reports are dropped (labs,
 * a change of mood). why: code/2026-12-20-load-timing
 */

/** The stages, in the order they're listed. `js` is boot only. */
export const STAGES = ['js', 'setup', 'fetch', 'build', 'batch', 'bake', 'ground', 'shaders', 'settle', 'rehearsal'] as const;
export type Stage = (typeof STAGES)[number];

/** What each stage covers, for the printed lines. */
const WHAT: Record<Stage, string> = {
  js: 'page start to the game code running',
  setup: 'spell textures, renderer and panels, before the scene',
  fetch: 'scene data, models, textures',
  build: 'scene construction, buildings',
  batch: 'static pieces into batches',
  bake: 'mood, contact shade, lamps',
  ground: 'ground colour baked round the camera',
  shaders: 'shader compile',
  settle: 'first frames drawn behind the screen',
  rehearsal: 'every spell cast once',
};

export interface LoadTimes {
  scene: string;
  /** The page's first load: its total counts from the page's start. */
  boot: boolean;
  stages: Partial<Record<Stage, number>>;
  /** More about a stage, after its time. */
  notes: Partial<Record<Stage, string>>;
  /** ms, start to ready. The stages don't add up to it: what's between them is `other`. */
  total: number;
}

export class LoadTiming {
  /** The load under way, or null. */
  private open: (LoadTimes & { at: number }) | null = null;
  private booted: { js: number; jsRun: number; at: number } | null = null;
  /** The finished loads, oldest first. */
  readonly loads: LoadTimes[] = [];

  constructor(private now: () => number = () => performance.now()) {}

  /** The game code started running `js` ms after the page did, `jsRun` of them after the last script had arrived. */
  boot(js: number, jsRun: number): void { this.booted = { js, jsRun, at: this.now() }; }

  /** A scene's load starts. One still open is dropped: its scene was never shown. */
  begin(scene: string): void {
    const boot = this.booted, at = this.now();
    this.booted = null;
    this.open = { scene, boot: !!boot, stages: {}, notes: {}, total: 0, at: boot ? 0 : at };
    if (boot) {
      this.open.stages = { js: boot.js, setup: at - boot.at };
      this.open.notes.js = `${ms(boot.jsRun)} of it after the last script arrived`;
    }
  }

  /** Add `took` ms to a stage of the open load. */
  add(stage: Stage, took: number, note?: string): void {
    if (!this.open) return;
    this.open.stages[stage] = (this.open.stages[stage] ?? 0) + took;
    if (note) this.open.notes[stage] = note;
  }

  /** The open load is ready: close it and return it (null if none is open). */
  finish(): LoadTimes | null {
    if (!this.open) return null;
    const { at, ...load } = this.open;
    load.total = this.now() - at;
    this.open = null;
    this.loads.push(load);
    if (this.loads.length > 20) this.loads.shift();
    return load;
  }
}

const ms = (v: number): string => `${Math.round(v)} ms`;

/** A load's rows, one a stage that ran, then what's between them and the total: [name, time, more]. */
export function loadRows(load: LoadTimes): [string, string, string][] {
  const rows: [string, string, string][] = [];
  let sum = 0;
  for (const s of STAGES) {
    const v = load.stages[s];
    if (v === undefined) continue;
    sum += v;
    rows.push([s, ms(v), load.notes[s] ? `${WHAT[s]}; ${load.notes[s]}` : WHAT[s]]);
  }
  rows.push(['other', ms(Math.max(0, load.total - sum)), 'between the stages']);
  rows.push(['total', ms(load.total), load.boot ? 'page start to ready' : 'room switch to ready']);
  return rows;
}

/** A load as printed: a heading, then one line a stage. */
export function loadLines(load: LoadTimes): string[] {
  const head = `[load] ${load.scene} (${load.boot ? 'boot' : 'room switch'})`;
  return [head, ...loadRows(load).map(([k, v, what]) => `[load]   ${k.padEnd(10)}${v.padStart(9)}  ${what}`)];
}

/** The page's own. */
export const loadTiming = new LoadTiming();
