/** A pretend connection between the pages of a match, timed in ms. Its luck is seeded: the same stretch meets the same weather in every version. */
import type { Transport } from '../../packages/net/src';

export interface Link {
  /** Round trip, ms, and up to this much more at random (both halved each way). */
  rtt: number; jitter: number;
  /** Share of the time (in slots of SLOT ms) in which packets are lost, and how many slots in a row a loss tends to take. */
  loss: number; run: number;
  /** Nothing gets through for this long (ms), once a stretch, from its first scored tick. */
  out?: number;
}

/** The first three are the pretend links of the game's own Network test section (linksim.ts), so what is scored can be felt there too. */
export const LINKS: Record<string, Link> = {
  far: { rtt: 100, jitter: 20, loss: 0.01, run: 1 },
  overseas: { rtt: 200, jitter: 30, loss: 0.01, run: 1 },
  wifi: { rtt: 120, jitter: 120, loss: 0.05, run: 3 },
  awful: { rtt: 400, jitter: 200, loss: 0.15, run: 3 },
  dropout: { rtt: 100, jitter: 20, loss: 0.01, run: 1, out: 2000 },
};

/** A page sends about this often (ms). The weather goes by time and not by packet, so that sending more often doesn't shorten a bad spell. */
const SLOT = 33;

/** Seeded luck (mulberry32). */
function luck(seed: number): () => number {
  return () => {
    let t = (seed = (seed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One direction between two pages: which slots are bad so far, and the luck of its delays. */
interface Way { bad: boolean[]; loss: () => number; delay: () => number }

export class Net {
  now = 0;
  private flying: { at: number; n: number; from: number; to: number; data: Uint8Array }[] = [];
  private sent = 0;
  private ways = new Map<number, Way>();
  bytes = 0;

  constructor(private readonly link: Link, private readonly seats: number, private readonly seed: number, private readonly outFrom: number) {}

  private lost(w: Way): boolean {
    const { loss, run, out } = this.link, slot = Math.floor(this.now / SLOT);
    // a bad spell ends with chance 1/run a slot, and starts as often as keeps the share lost at `loss`
    while (w.bad.length <= slot) w.bad.push(w.bad.at(-1) ? w.loss() >= 1 / run : w.loss() < loss / (run * (1 - loss)));
    return w.bad[slot] || (!!out && this.now >= this.outFrom && this.now < this.outFrom + out);
  }

  page(self: number): Transport {
    const send = (to: number, data: Uint8Array) => {
      this.bytes += data.length;
      const key = self * this.seats + to;
      let w = this.ways.get(key);
      if (!w) this.ways.set(key, (w = { bad: [], loss: luck(this.seed * 1000 + key * 2), delay: luck(this.seed * 1000 + key * 2 + 1) }));
      const late = this.link.rtt / 2 + w.delay() * (this.link.jitter / 2);
      if (!this.lost(w)) this.flying.push({ at: this.now + late, n: this.sent++, from: self, to, data: data.slice() });
    };
    return {
      self, send,
      broadcast: (data) => { for (let to = 0; to < this.seats; to++) if (to !== self) send(to, data); },
      receive: () => {
        const here = this.flying.filter((m) => m.to === self && m.at <= this.now).sort((a, b) => a.at - b.at || a.n - b.n);
        if (here.length) this.flying = this.flying.filter((m) => m.to !== self || m.at > this.now);
        return here;
      },
    };
  }
}
