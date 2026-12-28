/**
 * Benchmarks: a stretch of play the profiler can run again and again, the same each time, to see what a change did to
 * the frame. Two kinds, one file format (BenchFile, JSON; the shared ones live in game/bench/):
 *
 * - Recorded: what someone played. The F7 panel's Record button keeps the world as it was (a snapshot) and every
 *   tick's inputs; anything that changed the world between steps (a Tools panel cheat, a spawn, a wave started) is kept
 *   as a keyframe snapshot at that tick, so the replay matches without the cheats being replayed. Snapshots are tied to
 *   one build's world layout: a recording stops loading when the sim's state changes shape. Its hash every 60 ticks
 *   says where a replay first played differently (a rule changed since).
 * - Scripted: a room, setup ops ('spawn swarmer 30 95 90 9') and per-tick ops ('keep swarmer 30 ...', 'god'), with
 *   bots playing the seats. They survive sim changes (no snapshot), so they are the long-lived ones.
 *
 * runBench plays one: a tick and a drawn frame per turn of the event loop, the view on the sim's clock (every run draws
 * the same frames), and with `sync` the GPU waited on at the end of each frame, so a frame's time includes the GPU's.
 * scripts/profile.mjs drives it in headless Chrome and writes the report.
 */
import {
  ARCH, KIND, MAX_SEATS, NO_INPUT, ReplayRecorder, botInput, devHeal, devRefillRunes, devSkipLull, devSpawnEnemy, devStage, devStartWave,
  hashWorld, inputsAt, newBotMemory, overrides, restore, snapshot, step,
  type PlayerInput, type Snapshot, type World,
} from '@wizard-sim/sim';
import { demoInput, parseDemo } from './demo';
import { prof, type ProfileDump } from './profiler';
import { summarize, type ProfileSummary } from './profile-stats';
import { replaceTuning } from './tune-io';
import { simX, simY } from './view3d/scene-map';
import type { View3D } from './view3d/view3d';

export interface BenchFile {
  kind: 'wizard-sim-bench';
  v: 1;
  name: string;
  note?: string;
  /** The scenario's room and checkpoint, and how many seats play. */
  room: string;
  checkpoint?: string;
  players: number;
  /** Rune pools in any room (?runes=1). */
  runes?: boolean;
  /** The Flame sword trial (?sword=1). */
  sword?: boolean;
  ticks: number;
  /** Tuning overrides in force (sim tuning ids). */
  tuning?: Record<string, number>;
  /** Camera distance (u of ground in view; ?cam=). */
  cam?: number;
  /** Scripted: ops run once before the first tick, and before every tick; seats bots play. */
  setup?: string[];
  each?: string[];
  bots?: number[];
  /**
   * Seats that cast a spell over and over (demo.ts's notation, `;` for a sequence), indexed by seat ('' or absent:
   * none); a target after @ is scene u, like the setup ops: "fire+fire+fire/force@95,88;cold+cold+cold/area".
   * Each seat runs the cycle 37 ticks after the one before. The bot (sim bot.ts) is made for the Sanctum's arena and
   * wanders off in other rooms, so the fights here are scripted.
   */
  casts?: string[];
  /** Recorded: when and in what build, the world at the start, every tick's inputs, keyframes, hashes. */
  made?: string;
  build?: string;
  snapshot?: string[];
  /** MAX_SEATS inputs a tick, INPUT_BYTES each, base64 (sim replay.ts's layout). */
  inputs?: string;
  seats?: number;
  keyframes?: { tick: number; snapshot: string[] }[];
  /** hashes[k]: the world's hash after tick (k + 1) * 60. */
  hashes?: number[];
}

export interface BenchResult {
  name: string;
  ticks: number;
  /** The tick a replay first played differently from its recording (null: it matched, or nothing to check). */
  diverged: number | null;
  /** What was on screen (BenchOptions.shots). */
  shots: { tick: number; url: string }[];
  dump: ProfileDump;
  summary: ProfileSummary;
}

// ---- base64 for snapshots and inputs ----

export function toB64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(s: string): Uint8Array {
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const packSnap = (s: Snapshot): string[] => s.map(toB64);
const unpackSnap = (s: string[]): Snapshot => s.map(fromB64);

// ---- recording ----

export class BenchRecorder {
  readonly startSnap: string[];
  private rec = new ReplayRecorder(7, MAX_SEATS);
  private keyframes: { tick: number; snapshot: string[] }[] = [];
  private hashes: number[] = [];
  private last: number;
  private tuning = overrides();
  ticks = 0;

  constructor(world: World, private meta: { name: string; room: string; checkpoint?: string; players: number; runes: boolean; sword: boolean; build: string; cam?: number }) {
    this.startSnap = packSnap(snapshot(world));
    this.last = hashWorld(world);
  }

  /** Before a step, with its inputs: a world changed since the last step (a cheat) is kept as a keyframe. */
  beforeStep(w: World, inputs: readonly PlayerInput[]): void {
    const h = hashWorld(w);
    if (h !== this.last && this.ticks > 0) this.keyframes.push({ tick: this.ticks, snapshot: packSnap(snapshot(w)) });
    this.rec.record(inputs);
  }

  afterStep(w: World): void {
    this.ticks++;
    this.last = hashWorld(w);
    if (this.ticks % 60 === 0) this.hashes.push(this.last);
  }

  finish(): BenchFile {
    const r = this.rec.finish(), m = this.meta;
    return {
      kind: 'wizard-sim-bench', v: 1, name: m.name, room: m.room, checkpoint: m.checkpoint, players: m.players, runes: m.runes || undefined, sword: m.sword || undefined,
      ticks: r.ticks, tuning: Object.keys(this.tuning).length ? this.tuning : undefined, cam: m.cam,
      made: new Date().toISOString(), build: m.build,
      snapshot: this.startSnap, inputs: toB64(r.inputs), seats: r.players, keyframes: this.keyframes, hashes: this.hashes,
    };
  }
}

/** Save a bench file as a download (bench-<name>.json). */
export function downloadBench(f: BenchFile): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(f)], { type: 'application/json' }));
  a.download = `bench-${f.name}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---- scripted ops ----

const archOf = (name: string): number => {
  const id = (ARCH as Record<string, number>)[name];
  if (!id) throw new Error(`bench: no archetype "${name}" (${Object.keys(ARCH).filter((k) => k !== 'none').join(', ')})`);
  return id;
};
const enemiesOf = (w: World, arch: number): number => {
  let n = 0;
  for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === arch) n++;
  return n;
};

/**
 * One op on the world. Places are scene u (as main3d's SHOTS are), radii u.
 *   god                      heal every seat and fill its runes
 *   wave N                   start wave N (rooms with waves)
 *   lull                     skip the lull before the next wave
 *   hold                     enemies stand where they are put
 *   place SEAT X Y           move a wizard
 *   spawn ARCH N X Y R       N enemies on a ring of radius R round X, Y
 *   keep ARCH N X Y R        top that archetype up to N alive, on the same ring (an op for `each`)
 */
export function benchOp(w: World, op: string, tick: number): void {
  const [cmd, ...a] = op.trim().split(/\s+/), num = (i: number) => Number(a[i]);
  const ring = (arch: number, n: number, k0: number) => {
    const cx = simX(num(2)), cy = simY(num(3)), r = num(4);
    for (let k = 0; k < n; k++) {
      const ang = ((k0 + k) * 2.39996) % (2 * Math.PI);   // the golden angle: spread round the ring, never stacked
      devSpawnEnemy(w, arch, cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
    }
  };
  switch (cmd) {
    case 'god': for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { devHeal(w, s); devRefillRunes(w, s); } return;
    case 'wave': devStartWave(w, num(0), 1); return;
    case 'lull': devSkipLull(w); return;
    case 'hold': devStage(w, { hold: true, puppet: -1, goal: null, aim: 0 }); return;
    case 'place': w.bodies.x[num(0)] = simX(num(1)); w.bodies.y[num(0)] = simY(num(2)); return;
    case 'spawn': ring(archOf(a[0]), num(1), 0); return;
    case 'keep': { const arch = archOf(a[0]), have = enemiesOf(w, arch); if (have < num(1)) ring(arch, num(1) - have, tick); return; }
    default: throw new Error(`bench: unknown op "${op}"`);
  }
}

// ---- playing ----

export interface BenchHost {
  world: World;
  view: View3D;
  /** A fresh world for the bench's room (and its scene loaded), ready for the snapshot or the setup ops. */
  load(f: BenchFile): Promise<void>;
}

/** Yield to the event loop without setTimeout's 4 ms clamp. */
const turn = (): Promise<void> => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });

export interface BenchOptions {
  /** Wait for the GPU at the end of each frame ('gpu wait'), so frames don't queue up and each one's time is whole. */
  sync?: boolean;
  /** Run it once untimed first (shaders compiled, caches warm), then again for the numbers. */
  warm?: boolean;
  /** Mirror scopes into performance.measure, for a DevTools trace. */
  trace?: boolean;
  /** Only the first N ticks. */
  ticks?: number;
  /** Thumbnails (JPEG data URLs, 480 wide) of this many moments spread over the run, taken outside the timed frame. */
  shots?: number;
}

export async function runBench(host: BenchHost, f: BenchFile, o: BenchOptions = {}): Promise<BenchResult> {
  if (f.kind !== 'wizard-sim-bench' || f.v !== 1) throw new Error('not a wizard-sim bench file (v1)');
  if (o.warm) await playOnce(host, f, { ...o, warm: false }, false);
  return playOnce(host, f, o, true);
}

/**
 * What drives a bench's world, with no view: sets the world up (the recording's snapshot, or the setup ops), and gives
 * each tick's inputs, restoring a keyframe first where the recording has one and running the per-tick ops. `w` must be
 * a fresh world of the bench's room.
 */
export function benchDriver(w: World, f: BenchFile): (k: number) => PlayerInput[] {
  const recorded = !!f.inputs;
  if (recorded) {
    try { restore(w, unpackSnap(f.snapshot!)); } catch (err) { throw new Error(`this recording was made by a build whose world differs from this one (${(err as Error).message}); record it again`); }
  } else for (const op of f.setup ?? []) benchOp(w, op, 0);
  const replay = recorded ? { format: 1 as const, seed: 7, players: f.seats ?? MAX_SEATS, ticks: f.ticks, inputs: fromB64(f.inputs!) } : null;
  const keyAt = new Map((f.keyframes ?? []).map((k) => [k.tick, k.snapshot]));
  const bots = Array.from({ length: MAX_SEATS }, () => newBotMemory());
  const botSeats = new Set(f.bots ?? []);
  const toSim = (s: string) => s.replace(/@(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => `@${simX(Number(x))},${simY(Number(y))}`);
  const demos = (f.casts ?? []).map((c) => (c ? parseDemo(toSim(c)) : null));
  return (k) => {
    const kf = keyAt.get(k);
    if (kf) restore(w, unpackSnap(kf));
    if (replay) return inputsAt(replay, k);
    const inputs: PlayerInput[] = [];
    for (let p = 0; p < MAX_SEATS; p++) {
      const d = demos[p];
      inputs.push(d ? demoInput(w, k + p * 37, p, d) : botSeats.has(p) ? botInput(w, p, bots[p]) : NO_INPUT);
    }
    for (const op of f.each ?? []) benchOp(w, op, k);
    return inputs;
  };
}

/** The tick (a multiple of 60) where a world first differs from a recording's hashes; null while it matches. */
export function checkHash(f: BenchFile, w: World, ticksDone: number): number | null {
  if (!f.hashes || ticksDone % 60) return null;
  const want = f.hashes[ticksDone / 60 - 1];
  return want !== undefined && hashWorld(w) !== want ? ticksDone : null;
}

async function playOnce(host: BenchHost, f: BenchFile, o: BenchOptions, measure: boolean): Promise<BenchResult> {
  replaceTuning(f.tuning ?? {});
  await host.load(f);
  const w = host.world, view = host.view;
  const ticks = Math.min(f.ticks, o.ticks ?? Infinity);
  const drive = benchDriver(w, f);
  const gl = view.renderer.getContext(), px = new Uint8Array(4);
  const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  let diverged: number | null = null;
  const shots: BenchResult['shots'] = [];
  const shotAt = new Set(Array.from({ length: o.shots ?? 0 }, (_, i) => Math.floor(((i + 1) * ticks) / ((o.shots ?? 0) + 1))));

  prof.reset();
  prof.keep = Infinity;
  prof.trace = !!o.trace && measure;
  prof.on = measure;
  const t0 = performance.now(), start = w.clock[0];
  for (let k = 0; k < ticks; k++) {
    await turn();
    prof.frameStart(performance.now(), w.clock[0]);
    prof.begin('sim');
    prof.begin('input'); const inputs = drive(k); prof.end();
    view.beforeStep(w);
    prof.begin('step'); step(w, inputs); prof.end();
    prof.begin('view'); view.afterStep(w); prof.end();
    prof.end();
    prof.count('sim steps', 1);
    prof.count('events', w.events.length);
    if (prof.on) {
      let bodies = 0, enemies = 0;
      for (let i = 0; i < w.bodies.kind.length; i++) if (w.bodies.kind[i]) { bodies++; if (w.bodies.kind[i] === KIND.enemy) enemies++; }
      prof.count('bodies', bodies); prof.count('enemies', enemies);
    }
    prof.begin('draw');
    view.draw(w, 0, t0 + ((w.clock[0] - start) * 1000) / 60);
    prof.end();
    if (o.sync) { prof.begin('gpu wait'); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); prof.end(); }
    if (mem) prof.count('heap MB', mem.usedJSHeapSize / 1048576);
    prof.frameEnd();
    // a thumbnail, in the same task as the draw (the drawing buffer is still there), after the frame's time is taken
    if (measure && o.shots && shotAt.has(k)) {
      const c = document.createElement('canvas'), src = view.canvas;
      c.width = 480; c.height = Math.round((480 * src.height) / src.width);
      c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
      shots.push({ tick: w.clock[0], url: c.toDataURL('image/jpeg', 0.75) });
    }
    if (diverged === null) diverged = checkHash(f, w, k + 1);
  }
  await prof.flushGpu();
  prof.on = false; prof.trace = false; prof.keep = 600;
  const dump = prof.dump();
  return { name: f.name, ticks, diverged, shots, dump, summary: summarize(dump) };
}
