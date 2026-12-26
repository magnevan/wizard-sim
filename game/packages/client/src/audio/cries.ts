/**
 * Who cries out as they charge: each kind of enemy has its own voice, and calls it out as it comes through a portal. A crowd
 * doesn't all shout: the first one out always does, then only now and then, never the same cry twice running, each at its own
 * pitch, and sometimes a second voice answers. Pure, like the set pieces: it reads the sim's state against the last shown step.
 */
import { KIND, MAX_SEATS, type World } from '@wizard-sim/sim';
import type { Rand } from './variation';

export const CRY = {
  /** s of quiet after a cry before another may come, from and to: uneven, so it never becomes a beat. */
  rest: [1, 2.8],
  /** s without anybody coming through after which the next one out is a fresh charge, and always cries. */
  lull: 5,
  /** A big one waits only this long, s: his cry is news. */
  big: 0.6,
  /** u from the portal's middle at which somebody is through it: the brute stands in it for a while first. */
  through: 0.5,
  /** s between two coming through that makes it a rush, in which this often a second voice answers, so much later (s) and quieter. */
  rush: 0.6, answers: 0.5, after: [0.18, 0.4], quieter: 0.55,
  /** Pitch, either way of the voice's own. */
  pitch: 0.09,
} as const;

/** One cry: whose voice, which of its takes, how high, how loud, how long from now (s). */
export interface Cry { x: number; y: number; arch: number; take: number; rate: number; gain: number; wait: number }

export class Cries {
  /** What the last shown step saw of each body: did it come through a portal? Null before the first. */
  private was: Uint8Array | null = null;
  private quiet = 0;
  private since = Infinity;
  /** s since the last cry. */
  private silent = Infinity;
  private last = new Map<number, number>();

  /** `takes`: how many cries a kind of enemy has; none, and it keeps quiet. `big`: is it one of the big ones? */
  constructor(private rand: Rand, private takes: (arch: number) => number, private big: (arch: number) => boolean) {}

  reset(): void { this.was = null; this.quiet = 0; this.since = Infinity; this.silent = Infinity; this.last.clear(); }

  /** After each shown step, `dt` s after the last one. */
  step(w: World, dt: number): Cry[] {
    const from = w.magic?.from, b = w.bodies, was = this.was, out: Cry[] = [];
    this.quiet -= dt; this.since += dt; this.silent += dt;
    if (!from) { this.was = null; return out; }
    const now = this.was = was ?? new Uint8Array(b.kind.length), first = !was;
    let came = -1;
    for (let i = MAX_SEATS; i < b.kind.length; i++) {
      const k = from[i] - 1, m = w.magic!;
      // (once through, he is through)
      const here = b.kind[i] === KIND.enemy && b.hp[i] > 0 && k >= 0 && (now[i] || Math.hypot(b.x[i] - m.x[k], b.y[i] - m.y[k]) > CRY.through) ? 1 : 0;
      // (of several at once the big one is heard)
      if (here && !now[i] && !first && this.takes(b.arch[i]) && (came < 0 || (this.big(b.arch[i]) && !this.big(b.arch[came])))) came = i;
      now[i] = here;
    }
    if (came < 0) return out;
    const arch = b.arch[came], fresh = this.since > CRY.lull, rush = this.since < CRY.rush;
    this.since = 0;
    if (!fresh && (this.big(arch) ? this.silent < CRY.big : this.quiet > 0)) return out;
    out.push(this.cry(b.x[came], b.y[came], arch, 1, 0));
    if (rush && this.takes(arch) > 1 && this.rand() < CRY.answers) out.push(this.cry(b.x[came], b.y[came], arch, CRY.quieter, this.between(CRY.after)));
    this.silent = 0; this.quiet = this.between(CRY.rest);
    return out;
  }

  private between([a, z]: readonly [number, number]): number { return a + (z - a) * this.rand(); }

  private cry(x: number, y: number, arch: number, gain: number, wait: number): Cry {
    const n = this.takes(arch), before = this.last.get(arch) ?? -1;
    // any but the one just heard
    const take = n < 2 || before < 0 ? Math.floor(this.rand() * n) : (before + 1 + Math.floor(this.rand() * (n - 1))) % n;
    this.last.set(arch, take);
    return { x, y, arch, take, gain, wait, rate: 1 + CRY.pitch * (this.rand() * 2 - 1) };
  }
}
