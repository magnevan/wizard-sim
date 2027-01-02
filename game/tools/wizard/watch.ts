/** What a wizard does in a fight, counted the same way for a person's replayed fight and for a scripted wizard's, so the two can be set side by side. */
import type { Tally } from '../../packages/sim/src/tally';
import { firstFoe, isRival, ARCHETYPES, KIND, MAX_SEATS, PHASE, challengeNow, type PlayerInput, type World } from '../../packages/sim/src';

export interface Seen {
  /** Seconds since the enemies noticed the wizard; health bars lost; falls; who took them. */
  secs: number; over?: 'won' | 'lost'; lost: number; falls: number; by: Record<string, number>;
  /** Each spell: s (below 0: made ready before the fight), its name, health left, u to the nearest enemy. */
  casts: [at: number, name: string, hp: number, near: number][];
  /** Shares of the fight: standing still, casting, somebody within 4 u. Mean u to the nearest enemy, u walked a second, and turns of the feet a second. */
  still: number; casting: number; close: number; near: number; speed: number; turns: number;
  /** Mean u between where it points while casting and the nearest enemy to that point. */
  aim: number;
  /** Health bars a guard and a ward kept off, the share of the fight a guard was raised, and how often one fell or broke. */
  guard: number; ward: number; raised: number; fell: number;
}

/** `fight`: how the fight stands, for one that isn't a made one (s since it began, 0 before). */
export function watcher(w: World, seat = 0, fight: () => { secs: number; over?: 'won' | 'lost' } | undefined = () => challengeNow(w)) {
  const b = w.bodies, by: Record<string, number> = {}, casts: Seen['casts'] = [];
  let began = -1, lost = 0, falls = 0, was = b.hp[seat], still = 0, casting = 0, close = 0, near = 0, walked = 0, turns = 0, n = 0, aim = 0, aims = 0, px = b.x[seat], py = b.y[seat], dir = 9;
  const early: Seen['casts'] = [], kept = { guard: 0, ward: 0, raised: 0, fell: 0 }, nothing = (): void => {};
  w.tally ??= { cast: nothing, runes: nothing, harm: nothing, heal: nothing, moved: nothing, held: (q, on, _by, amount, how) => { if (on === seat) kept[how === 'guard' || how === 'parry' ? 'guard' : 'ward'] += amount / q.bodies.maxHp[seat]; } } satisfies Tally;
  return {
    /** After each step, with the input that went into it. */
    tick(input: PlayerInput): void {
      const now = fight(), t = w.clock[0], on = !!now && now.secs > 0 && !now.over;
      if (on && began < 0) { began = t; for (const c of early) c[0] = (c[0] - t) / 60; casts.push(...early); }
      const hp = Math.max(0, b.hp[seat]), foes: number[] = [];
      for (let i = firstFoe(w); i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) foes.push(i);
      const to = (x: number, y: number) => foes.reduce((a, i) => Math.min(a, Math.hypot(b.x[i] - x, b.y[i] - y)), 99), d = to(b.x[seat], b.y[seat]);
      for (const e of w.events) {
        if (e.who === seat && e.text === 'downed') falls++;
        if (on && e.who === seat && e.text === 'guardbreak') kept.fell++;
        if (e.kind === 'cast' && e.who === seat && e.text && !now?.over) (began < 0 ? early : casts).push([began < 0 ? t : (t - began) / 60, e.text, Math.round(hp), +d.toFixed(1)]);
        const from = e.by ?? e.src ?? -1;
        if (on && e.kind === 'hit' && e.who === seat && e.amount && (from >= MAX_SEATS || isRival(w, from))) { const k = ARCHETYPES[b.arch[from]].name; by[k] = +((by[k] ?? 0) + e.amount / b.maxHp[seat]).toFixed(3); }
      }
      if (on) {
        n++; if (w.seats.guardT[seat] > 0) kept.raised++; lost += Math.max(0, was - hp) / b.maxHp[seat]; near += Math.min(d, 30); if (d < 4) close++;
        const v = Math.hypot(b.x[seat] - px, b.y[seat] - py); if (v < 0.01) still++; if (v < 1) walked += v;
        const m = Math.abs(input.moveX) + Math.abs(input.moveY) < 12 ? 8 : Math.round(Math.atan2(input.moveY, input.moveX) / Math.PI * 4 + 8) % 8; if (m !== dir) turns++; dir = m;
        if (w.seats.phase[seat] !== PHASE.idle) { casting++; const a = to(b.x[seat] + input.aimX / 32, b.y[seat] + input.aimY / 32); if (a < 6) { aim += a; aims++; } }
      }
      was = hp; px = b.x[seat]; py = b.y[seat];
    },
    end(): Seen {
      const now = fight(), k = Math.max(1, n), r = (v: number) => +v.toFixed(3);
      return { secs: r(n / 60), over: now?.over, lost: r(lost), falls, by, casts: casts.map(([t, ...q]) => [+t.toFixed(1), ...q]), still: r(still / k), casting: r(casting / k), close: r(close / k), near: r(near / k), speed: r(walked / k * 60), turns: r(turns / k * 60), aim: r(aim / Math.max(1, aims)), guard: r(kept.guard), ward: r(kept.ward), raised: r(kept.raised / k), fell: kept.fell };
    },
  };
}
