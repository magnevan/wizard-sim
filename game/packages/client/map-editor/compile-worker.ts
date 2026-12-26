/**
 * The map editor's link to the Python compiler: one long-lived tools/kit/worker.py, so an edit compiles in tens of
 * milliseconds rather than paying Python's start-up. Requests go one per line and replies come back by id; if the
 * worker dies it is restarted on the next request, and what was in flight fails with its stderr.
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { join } from 'node:path';
import type { Scene } from './ops';

export type Finding = { code: string; severity: 'error' | 'warning'; msg: string; at: [number, number] | null; refs: string[] };
export type Inst = { p: string; x: number; y: number; x2?: number; y2?: number; h: number; low?: number; rot: number; len?: number; v?: string; src?: string; e?: [number, number]; o?: string; [k: string]: unknown };
export type Compiled = {
  G: number; size: [number, number]; floors: { t: string; id: string; h: number; mat: string; polys: number[][][][] }[];
  instances: Inst[]; findings: Finding[]; errors: string[]; warnings: string[]; pieces: Record<string, number>; ms?: number;
};

/** room.py's export of a scene's room: whether the file's text changed, the file (from the repo root) and its summary. */
export type RoomResult = { written: boolean; file: string; summary: Record<string, unknown>; ms?: number };

export class CompileWorker {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private next = 1;
  private waiting = new Map<number, { ok: (r: never) => void; fail: (e: Error) => void }>();
  private buf = '';
  private stderr = '';
  private stopped = false;

  constructor(private kitDir: string, private python = process.env.PYTHON ?? 'python') {}

  private start() {
    const p = spawn(this.python, ['-u', join(this.kitDir, 'worker.py')], { stdio: 'pipe', windowsHide: true });   // (hidden: the dev server has no console, so Windows would open a window for it)
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', (d: string) => {
      this.buf += d;
      let nl;
      while ((nl = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, nl); this.buf = this.buf.slice(nl + 1);
        if (!line.trim()) continue;
        const msg = JSON.parse(line) as { id: number; result?: Record<string, unknown>; error?: string; ms?: number };
        const w = this.waiting.get(msg.id); this.waiting.delete(msg.id);
        if (!w) continue;
        if (msg.result) w.ok({ ...msg.result, ms: msg.ms } as never); else w.fail(new Error(msg.error ?? 'compile failed'));
      }
    });
    this.stderr = '';
    p.stderr.on('data', (d) => { this.stderr = (this.stderr + d).slice(-4000); });
    p.on('exit', () => {
      if (this.proc === p) this.proc = null;
      // the last line is the cause (a Python without shapely: "ModuleNotFoundError: No module named 'shapely'"); the traceback follows
      const err = this.stderr.trim(), cause = err.split('\n').pop() || 'it printed nothing';
      const why = `the compile worker (${this.python} tools/kit/worker.py) stopped: ${cause}${err.includes('\n') ? `\n${err}` : ''}`;
      if (this.waiting.size) console.warn(`[map-editor] ${why.split('\n')[0]}`);
      for (const w of this.waiting.values()) w.fail(new Error(why));
      this.waiting.clear(); this.buf = '';
    });
    p.on('error', (e) => {
      if (this.proc === p) this.proc = null;
      const why = new Error(`can't start the compile worker with ${this.python} (set PYTHON to a Python with shapely, numpy and scipy): ${e.message}`);
      console.warn(`[map-editor] ${why.message}`);
      for (const w of this.waiting.values()) w.fail(why);
      this.waiting.clear();
    });
    this.proc = p;
  }

  private request<T>(req: Record<string, unknown>): Promise<T> {
    if (this.stopped) return Promise.reject(new Error('the map server has stopped'));
    if (!this.proc) this.start();
    const id = this.next++;
    return new Promise<T>((ok, fail) => {
      this.waiting.set(id, { ok: ok as (r: never) => void, fail });
      this.proc!.stdin.write(`${JSON.stringify({ id, ...req })}\n`);
    });
  }

  compile(scene: Scene): Promise<Compiled> { return this.request({ scene }); }

  /** Export the saved scene file's room (tools/kit/room.py); the file is written only when its text changes. */
  room(name: string): Promise<RoomResult> { return this.request({ room: name }); }

  /** End the worker for good: a later request fails rather than starting another. */
  stop() { this.stopped = true; this.proc?.kill(); this.proc = null; }
}
