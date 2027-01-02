/**
 * A leg of a match log (match-log.ts) as something to watch: played through once as it loads, which takes well under a second for a
 * fight, to learn what happens when and to keep a snapshot every KEEP ticks, so that any moment of it can be gone to. No view, so it
 * runs in node too (test/recording-tape.test.ts).
 * why: code/2026-12-30-recordings-are-replays
 */
import { KIND, MAX_BODIES, MAX_SEATS, hashWorld, restore, snapshot, step, tickOf, type PlayerInput, type Snapshot, type World, firstFoe, isRival } from '@wizard-sim/sim';
import { legInputs, type LegFile } from '../match-log';
import { checkLeg, legWorld } from '../match-replay';
import { unpackSnap } from '../net/peer-msg';

/** Ticks between two kept snapshots. */
const KEEP = 60;
/** The world is stepped this long (ticks) up to a moment that is gone to, seen by the view, so that what was in the air then is there. */
export const RUN_UP = 90;
/** ms of stepping before the page gets a turn. */
const SLICE_MS = 24;

/** Something on the timeline. `who`: the seat it happened to. `el`: a cast's leading element. `share`: of a full health bar. */
export type Mark = { tick: number } & ({ who: number } & ({ kind: 'cast'; text: string; el: number } | { kind: 'hurt'; share: number } | { kind: 'down' }) | { kind: 'kill' });

export class Tape {
  /** Everybody's. */
  readonly all: Mark[] = [];
  /** The seats a wizard has stood in. */
  readonly players: number[] = [];
  /** Ticks whose hash wasn't the recorded world's: this build plays the fight out otherwise from there. */
  readonly wrong: number[] = [];
  compared = 0;
  /** The tick after the last. */
  readonly end: number;
  private readonly kept: { tick: number; snap: Snapshot }[] = [];
  /** Snapshots the match itself took that the inputs don't lead to (a cheat, or this build playing it otherwise), put in place at their ticks. */
  private readonly put = new Map<number, Snapshot>();
  /** The seat that is followed and told about: whose recording it is, until another is picked. */
  seat: number;
  private readonly inputs: (tick: number) => PlayerInput[];

  private constructor(readonly leg: LegFile, readonly world: World, private readonly tuneTo: (tick: number, anyway?: boolean) => void) {
    this.inputs = legInputs(leg);
    this.end = leg.first + leg.ticks;
    this.seat = leg.seat ?? 0;
  }

  /** `seen` looks at the world once a second of it, and `told` hears how far it is, 0 to 1. */
  static async load(leg: LegFile, seen: (w: World) => void = () => {}, told: (k: number) => void = () => {}): Promise<Tape> {
    checkLeg(leg);
    const { world, tuneTo } = await legWorld(leg), tape = new Tape(leg, world, tuneTo);
    await tape.playThrough(seen, told);
    return tape;
  }

  /** What happened to the followed seat, and the enemies that fell. */
  get marks(): Mark[] { return this.all.filter((m) => m.kind === 'kill' || m.who === this.seat); }
  get tick(): number { return tickOf(this.world); }
  get over(): boolean { return this.tick >= this.end; }
  /** What `seat` plays in the coming tick. */
  get next(): PlayerInput { return this.inputs(Math.min(this.tick, this.end - 1))[this.seat]; }

  /** One tick on. */
  step(): void { const t = this.tick; this.tuneTo(t); step(this.world, this.inputs(t)); const to = this.put.get(t + 1); if (to) restore(this.world, to); }

  /** Put the world to the last kept moment that is at least RUN_UP before `tick` (or the first). */
  rewindFor(tick: number): void {
    const from = this.kept.filter((k) => k.tick <= tick - RUN_UP).at(-1) ?? this.kept[0];
    this.tuneTo(from.tick, true);   // (the tuning is everybody's: another recording may have been on)
    restore(this.world, from.snap);
  }

  /** Snapshots go in before the tick they stand at is looked at, as match-replay.ts does it. */
  private async playThrough(seen: (w: World) => void, told: (k: number) => void): Promise<void> {
    const { leg, world: w } = this, b = w.bodies, us = Array.from({ length: MAX_SEATS }, (_, i) => i), was = us.map(() => ({ hp: 0, down: false })), hashes = new Map(leg.hashes), keys = new Map(leg.keyframes.map((k) => [k.tick, k]));
    if (!keys.has(leg.first)) throw new Error('the recording has no world to begin from');
    const note = (): void => { for (const i of us) was[i] = { hp: b.hp[i], down: b.downed[i] > 0 }; };
    let from = performance.now(), lost = true;
    for (let t = leg.first; ; t++) {
      const want = hashes.get(t), key = keys.get(t);
      if (want !== undefined && !lost) { this.compared++; if (hashWorld(w) !== want) { this.wrong.push(t); lost = true; } }
      if (key && (lost || key.edited)) { const snap = await unpackSnap(key.snap); restore(w, snap); if (t > leg.first) this.put.set(t, snap); lost = false; note(); }
      if ((t - leg.first) % KEEP === 0) { this.kept.push({ tick: t, snap: snapshot(w) }); seen(w); }
      if (t >= this.end) break;
      const foes: number[] = [];
      for (let i = firstFoe(w); i < MAX_BODIES; i++) if (b.kind[i] && b.team[i] !== b.team[this.seat] && b.hp[i] > 0) foes.push(i);
      this.step();
      for (const e of w.events) if (e.kind === 'cast' && e.who >= 0 && e.who < MAX_SEATS && !isRival(w, e.who) && e.text) this.all.push({ tick: t, who: e.who, kind: 'cast', text: e.text, el: e.look ?? 0 });
      for (const i of us) {
        if (b.kind[i] !== KIND.wizard) continue;
        if (!this.players.includes(i)) this.players.push(i);
        if (b.hp[i] < was[i].hp - 0.01) this.all.push({ tick: t, who: i, kind: 'hurt', share: (was[i].hp - b.hp[i]) / b.maxHp[i] });
        if (b.downed[i] > 0 && !was[i].down) this.all.push({ tick: t, who: i, kind: 'down' });
      }
      note();
      for (const i of foes) if (!b.kind[i] || b.hp[i] <= 0) this.all.push({ tick: t, kind: 'kill' });
      if (performance.now() - from > SLICE_MS) { told((t - leg.first) / leg.ticks); await new Promise((r) => setTimeout(r)); from = performance.now(); }
    }
    this.players.sort((x, y) => x - y);
    told(1);
    this.rewindFor(leg.first);
  }
}
