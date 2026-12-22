/**
 * What the local player has been doing, for the Tune panel's Now page: the spells they cast, the weapons and guards they
 * used and the enemies they traded blows with, each with when. It only notes this step's events, so it is cheap enough
 * to run from boot, whether or not the panel ever opens (as the meters do); the panel turns it into knobs (tune/now.ts).
 */
import { CASTS, GUARD_NAME, KIND, MAX_BODIES, N_EL, QUEUE_MAX, blowKey, type World } from '@wizard-sim/sim';
import type { Cast } from '@wizard-sim/rules';

export interface RecentCast { ids: number[]; cast: Cast; at: number }

/** Spells remembered; an older one drops off. */
const KEEP = 24;
/** Steps between looks at who is in the room. */
const LOOK = 30;

export class TuneContext {
  /** Steps counted since boot (the world's own clock starts over with each room). */
  now = 0;
  /** Newest first, one entry per different spell. */
  readonly casts: RecentCast[] = [];
  /** Weapon (blowKey, or 'staff'), guard (GUARD_NAME) and archetype index -> the step it was last used or fought. */
  readonly weapons = new Map<string, number>();
  readonly guards = new Map<string, number>();
  readonly foes = new Map<number, number>();
  /** Archetypes that have been in this room, near or far. */
  readonly seen = new Set<number>();
  /** The room `seen` is about: a new room comes into the same world object, with another `def`. */
  private room: unknown = null;

  /** After a sim step, with the local player's seat. */
  step(w: World, seat: number): void {
    this.now++;
    const s = w.seats, b = w.bodies;
    const fresh = w.def !== this.room;
    if (fresh) { this.room = w.def; this.seen.clear(); }
    if (fresh || this.now % LOOK === 0) for (let i = 0; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) this.seen.add(b.arch[i]);
    for (const e of w.events) {
      if (e.kind === 'cast' && e.who === seat) {
        const ids = Array.from(s.castQueue.subarray(seat * QUEUE_MAX, seat * QUEUE_MAX + s.castLen[seat])), cast = CASTS[s.castId[seat]];
        if (!ids.length || !cast) continue;
        const key = `${cast} ${ids}`, k = this.casts.findIndex((c) => `${c.cast} ${c.ids}` === key);
        if (k >= 0) this.casts.splice(k, 1);
        this.casts.unshift({ ids, cast, at: this.now });
        if (this.casts.length > KEEP) this.casts.pop();
      } else if (e.kind === 'hit' && e.src !== undefined) {
        const foe = e.who === seat ? e.src : e.src === seat ? e.who : -1;
        if (foe >= 0 && foe < MAX_BODIES && b.kind[foe] === KIND.enemy) this.foes.set(b.arch[foe], this.now);
      } else if (e.kind === 'move' && e.who === seat) {
        if (e.text === 'strike' || e.text === 'sweep') this.weapons.set(s.weapon[seat] ? blowKey(s.weapon[seat]) : 'staff', this.now);
      }
    }
    if (s.weapon[seat] && s.weaponUses[seat] > 0) this.weapons.set(blowKey(s.weapon[seat]), this.now);
    if (s.guard[seat]) this.guards.set(GUARD_NAME[s.guard[seat]], this.now);
  }

  /** The elements in the weapon the player holds, as ids. */
  static heldEls(w: World, seat: number): number[] {
    const out: number[] = [];
    if (w.seats.weapon[seat]) for (let e = 0; e < N_EL; e++) if (w.seats.weaponEls[seat * N_EL + e]) out.push(e + 1);
    return out;
  }
}
