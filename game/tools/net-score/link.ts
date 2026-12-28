/** A pretend connection between the pages of a match, timed in ms. Its luck is seeded: the same stretch meets the same weather in every version. */
import type { Transport } from '../../packages/net/src';

export interface Link {
  /** Round trip, ms, and up to this much more at random (both halved each way). */
  rtt: number; jitter: number;
  /** Share of packets lost, and how many in a row a loss tends to take. */
  loss: number; run: number;
  /** Nothing gets through for this long (ms), once a stretch, from a second after its first scored tick. */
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

export class Net {
  now = 0;
  private flying: { at: number; n: number; from: number; to: number; data: Uint8Array }[] = [];
  private sent = 0;
  /** Per direction: is a run of losses going? */
  private losing = new Map<string, boolean>();
  bytes = 0;

  constructor(private readonly link: Link, private readonly seats: number, private seed: number, private readonly outFrom: number) {}

  private rand(): number {
    let t = (this.seed = (this.seed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private lost(way: string): boolean {
    const { loss, run, out } = this.link, luck = this.rand();
    if (out && this.now >= this.outFrom && this.now < this.outFrom + out) return true;
    // a run ends with chance 1/run a packet, and starts as often as keeps the share lost at `loss`
    const now = this.losing.get(way) ? luck >= 1 / run : luck < loss / (run * (1 - loss));
    this.losing.set(way, now);
    return now;
  }

  page(self: number): Transport {
    const send = (to: number, data: Uint8Array) => {
      this.bytes += data.length;
      const late = this.link.rtt / 2 + this.rand() * (this.link.jitter / 2), lost = this.lost(`${self}-${to}`);
      if (!lost) this.flying.push({ at: this.now + late, n: this.sent++, from: self, to, data: data.slice() });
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
