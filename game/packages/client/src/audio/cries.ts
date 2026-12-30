/**
 * Who cries out as they charge: each kind of enemy has its own voice, and calls it out as it comes through a portal. A crowd
 * doesn't all shout: the first one out always does, then only now and then, never the same cry twice running, each at its own
 * pitch, and sometimes a second voice answers. Those on the harbor's ice floes shout over the water while they wait their turn, softer,
 * and cry as they jump. Pure, like the set pieces: it reads the sim's state against the last shown step.
 */
import { AI, ARCH, HURLED, KIND, MAX_SEATS, floesComing, hurlNow, rides, type World } from '@wizard-sim/sim';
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
  /** Over the water: s from one shout to the next, and that much longer once there have been `soon` of them; how loud; u from you past which nobody shouts. */
  shouts: [1.6, 4], longer: 2.4, soon: 6, over: 0.5, hears: 40,
  /** On a road: s without anybody to go for after which seeing somebody is news again. */
  forgets: 4,
  /** Off a floe: how loud the first who jumps cries, the second, and how much later (s); s until others who jump cry again. */
  jumps: [0.5, 0.4], next: 0.35, hop: 1.2,
} as const;

/** One cry: whose voice, which of its takes, how high, how loud, how long from now (s). */
export interface Cry { x: number; y: number; arch: number; take: number; rate: number; gain: number; wait: number; /** Out on the water. */ far?: boolean }

export class Cries {
  /** What the last shown step saw of each body: did it come through a portal? Null before the first. */
  private was: Uint8Array | null = null;
  private quiet = 0;
  private since = Infinity;
  /** s since the last cry. */
  private silent = Infinity;
  private last = new Map<number, number>();
  /** On the floes: who was in the air at the last shown step, null while no floes come; s until the next shout, how many there have been, and s until a jump is cried again. */
  private air: Uint8Array | null = null;
  private call = 0;
  private called = 0;
  private hop = 0;
  /** On a road: s that each body has had nobody to go for; null before the first step. */
  private idle: Float64Array | null = null;
  /** Which bodies a brute had thrown and were in the air at the last shown step. */
  private thrown: Uint8Array | null = null;

  /** `takes`: how many cries a kind of enemy has; none, and it keeps quiet. `big`: is it one of the big ones? */
  constructor(private rand: Rand, private takes: (arch: number) => number, private big: (arch: number) => boolean) {}

  reset(): void { this.was = null; this.quiet = 0; this.since = Infinity; this.silent = Infinity; this.last.clear(); this.air = this.idle = this.thrown = null; }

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
    return came < 0 ? out : this.charge(w, came);
  }

  /** Goblins on a road through the wilds (and in the test rooms for enemies, for lengths of fight and for fights to rate) shout as they see somebody to go for, those that a drum calls in too; heard from (x, y). After `step`. */
  onRoad(w: World, dt: number, x: number, y: number): Cry[] {
    if (!w.trip && w.mode?.id !== 'foes' && w.mode?.id !== 'challenge' && !w.lengths) { this.idle = null; return []; }
    const b = w.bodies, first = !this.idle, idle = this.idle ??= new Float64Array(b.kind.length).fill(CRY.forgets);
    // (whoever beats a drum is after nobody just then, but he hasn't forgotten)
    for (let d = MAX_SEATS; d < b.kind.length; d++) if (b.kind[d] === KIND.enemy && b.arch[d] === ARCH.wardrum && b.ai[d] === AI.windup) idle[b.slamY[d]] = 0;
    let came = -1;
    for (let i = MAX_SEATS; i < b.kind.length; i++) {
      if (b.kind[i] !== KIND.enemy || b.hp[i] <= 0) { idle[i] = CRY.forgets; continue; }
      if (b.target[i] < 0) { idle[i] += dt; continue; }
      const news = idle[i] >= CRY.forgets && !first;
      idle[i] = 0;
      if (news && this.takes(b.arch[i]) && Math.hypot(b.x[i] - x, b.y[i] - y) < CRY.hears && (came < 0 || (this.big(b.arch[i]) && !this.big(b.arch[came])))) came = i;
    }
    return [...this.flung(w), ...(came < 0 ? [] : this.charge(w, came))];
  }

  /** A goblin that a brute throws cries as it leaves his hand, whoever else is shouting. */
  private flung(w: World): Cry[] {
    if (!w.hurls) { this.thrown = null; return []; }
    const b = w.bodies, was = this.thrown, now = this.thrown = was ?? new Uint8Array(b.kind.length), out: Cry[] = [];
    for (let i = MAX_SEATS; i < b.kind.length; i++) {
      const up = hurlNow(w, i)?.does === HURLED.flies ? 1 : 0;
      if (up && !now[i] && was && this.takes(b.arch[i])) out.push(this.cry(b.x[i], b.y[i], b.arch[i], 1, 0));
      now[i] = up;
    }
    return out;
  }

  /** Body `came` charges: does he cry out, and does somebody answer? */
  private charge(w: World, came: number): Cry[] {
    const b = w.bodies, out: Cry[] = [];
    const arch = b.arch[came], fresh = this.since > CRY.lull, rush = this.since < CRY.rush;
    this.since = 0;
    if (!fresh && (this.big(arch) ? this.silent < CRY.big : this.quiet > 0)) return out;
    out.push(this.cry(b.x[came], b.y[came], arch, 1, 0));
    if (rush && this.takes(arch) > 1 && this.rand() < CRY.answers) out.push(this.cry(b.x[came], b.y[came], arch, CRY.quieter, this.between(CRY.after)));
    this.silent = 0; this.quiet = this.between(CRY.rest);
    return out;
  }

  /** The same for the goblins on the harbor's floes, heard from (x, y). */
  afloat(w: World, dt: number, x: number, y: number): Cry[] {
    if (!floesComing(w)) { this.air = null; return []; }
    const f = w.floes!, b = w.bodies, first = !this.air, air = this.air ??= new Uint8Array(b.kind.length), out: Cry[] = [], aboard: number[] = [], leaps: number[] = [];
    if (first) { this.call = 0.5; this.called = this.hop = 0; }
    this.call -= dt; this.hop -= dt;
    for (let i = MAX_SEATS; i < b.kind.length; i++) {
      const theirs = b.kind[i] === KIND.enemy && b.hp[i] > 0 && rides(w, i) && this.takes(b.arch[i]) > 0, up = theirs && f.air[i] > 0;
      if (up && !air[i] && !first) leaps.push(i);
      air[i] = up ? 1 : 0;
      if (theirs && !up && f.on[i] && !b.stun[i] && !b.frozen[i] && !b.down[i] && Math.hypot(b.x[i] - x, b.y[i] - y) < CRY.hears) aboard.push(i);
    }
    if (leaps.length && this.hop <= 0) {
      leaps.slice(0, 2).forEach((i, n) => out.push(this.cry(b.x[i], b.y[i], b.arch[i], CRY.jumps[n], n * CRY.next)));
      this.hop = CRY.hop; this.call = Math.max(this.call, this.between(CRY.shouts));
    }
    if (this.call <= 0 && aboard.length) {
      const i = aboard[Math.floor(this.rand() * aboard.length)];
      out.push({ ...this.cry(b.x[i], b.y[i], b.arch[i], CRY.over, 0), far: true });
      this.call = this.between(CRY.shouts) * (++this.called >= CRY.soon ? CRY.longer : 1);
    }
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
