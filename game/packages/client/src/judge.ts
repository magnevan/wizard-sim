/**
 * How hard a pack of the foes room looks to a player, and how hard they say it was: what to ask, and when. The first question
 * comes as the pack stands before them, the second once it is beaten. Each answer pair is one line in the match log, with what the
 * fight cost, so an F9 report brings them along. It only reads the world; judge-panel.ts draws it and stops the world meanwhile.
 * why: explorations/2026-12-28-where-they-stand
 */
import { EV, T, packOn, type World } from '@wizard-sim/sim';

/** 1 to 5, the same words before and after. */
export const HARD = ['Trivial', 'Easy', 'Fair', 'Hard', 'Deadly'] as const;
export interface Judged { pack: string; looked: number; was: number; /** s from the pack's coming to its last one down. */ secs: number; /** Health lost, over the whole fight, falls and all. */ lost: number; falls: number }

/** s after a pack appears, and after its last one falls, until the question. */
const LOOK = 0.4, WON = 0.8;

export class Judge {
  /** The question that is up, or null. */
  ask: 'looks' | 'was' | null = null;
  private on: { id: string; name: string; from: number; looked: number; lost: number; falls: number; hp: number; asked: boolean; done: boolean } | null = null;
  private clock = -1;

  /** After every step. */
  step(w: World): void {
    const p = packOn(w), t = w.clock[0], hp = w.bodies.hp[0];
    if (!p) { this.on = null; this.ask = null; this.clock = t; return; }
    // (a world that began again, or was put in this one's place, has a clock that jumped)
    if (!this.on || this.on.id !== p.id || t !== this.clock + 1) { this.on = { id: p.id, name: p.name, from: t, looked: 0, lost: 0, falls: 0, hp, asked: false, done: false }; this.ask = null; }
    this.clock = t;
    const on = this.on;
    // (whoever falls here is up again, whole, within the same step: what they had left is lost all the same)
    const fell = w.events.some((e) => e.ev === EV.downed && e.who === 0);
    if (fell) on.falls++;
    on.lost += Math.max(0, on.hp - (fell ? 0 : Math.max(0, hp)));
    on.hp = Math.max(0, hp);
    if (!on.asked && !p.won && t - on.from >= T(LOOK)) { on.asked = true; this.ask = 'looks'; }
    else if (on.looked && !on.done && p.won >= T(WON)) { on.done = true; this.ask = 'was'; }
  }

  /** A pack is on. */
  get packed(): boolean { return this.on !== null; }

  /** Drops a question about a world that has been put aside, or moved on without `step`. */
  check(w: World): void { if (this.ask && (w.clock[0] !== this.clock || packOn(w)?.id !== this.on?.id)) { this.ask = null; this.on = null; } }

  /** `n`: 1 to 5, or 0 to skip this pack. The pair, once both are in. */
  answer(n: number): Judged | null {
    const on = this.on, was = this.ask;
    this.ask = null;
    if (!on || !was || !n) return null;
    if (was === 'looks') { on.looked = n; return null; }
    return { pack: on.name, looked: on.looked, was: n, secs: Math.round((this.clock - on.from) / 60 - WON), lost: Math.round(on.lost), falls: on.falls };
  }
}
