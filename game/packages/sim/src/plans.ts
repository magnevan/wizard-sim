/**
 * How a band of enemies fights by one plan at a time, and lets you see it. Which plans there are, and what each of the band does in one, is the
 * band's own (gang.ts is the first).
 *
 *   SOMEBODY CALLS IT   The best plan for now is picked from what stands on the field. One of them stands still, points and shouts. Floor,
 *                       stun or freeze that one before it is out, and there is no plan.
 *   THE OTHERS HEAR IT  Each a moment later, the further off the later. Who is too far off goes on as before, until one beside them passes it on.
 *   IT CAN TURN         When the wizard does something it wasn't made for, whoever called it shouts another, or the same one the other way, on
 *                       the run: outwitted by where you go, they think again and lose little.
 *   IT CAN FAIL         Broken by force (the caller, or what the plan needs, is struck), it leaves them at a loss for a moment, and the next
 *                       isn't the same again.
 *
 * So what they do together can always be read, and always be broken. why: design/2027-01-02-highwaymen-who-fight-by-a-plan
 */
import { T } from './config';
import { len } from './geom';
import { KIND, MAX_BODIES, MAX_SEATS, type World } from './world';

/** `heard`: ticks until each acts on the plan (0: does, -1: knows of none); `again`: ticks until each plan may be picked again; `now`: see NOW. */
export interface Crew { heard: Int32Array; again: Int32Array; now: Int32Array }
/**
 * `plan`, 0: none; `told`: it is out; `t`: ticks since it was begun, or told; `caller`; `seat`: whom it is for; `gap`: ticks until they pick again;
 * `mark`: the plan's own; `said`, `saidT`, `sayer`, `says`: the last thing that was shouted (SAID), ticks since, by whom, and how many there have been. `quick`: it came of another plan, so it is called in half the time.
 */
export const NOW = { plan: 0, told: 1, t: 2, caller: 3, seat: 4, gap: 5, mark: 6, last: 7, said: 8, saidPlan: 9, saidT: 10, sayer: 11, says: 12, quick: 13 } as const;
/** A plan is called, or has failed, or goes on another way, or everybody is in place and it is time. */
export const SAID = { no: 0, calls: 1, fails: 2, turns: 3, now: 4 } as const;
/** How a plan goes: on, it has worked, it was broken, it is of no use any more, or it goes over into another (that one's number). */
export const GOES = { on: 0, done: -1, failed: -2, off: -3 } as const;

export interface Plan {
  /** s the caller stands and points; 0: shouted on the run, and it breaks into the wait for the next plan. */
  calls: number;
  /** s it lasts at most, s until it can be picked again, u it is heard. */
  lasts: number; again: number; hears: number;
  /** How good it is against wizard t just now; 0: not at all. */
  worth(w: World, t: number): number;
  /** Who calls it, or -1. */
  caller(w: World, t: number): number;
  /** It doesn't wait for another to be over. */
  cuts?: true;
  /** Each tick once it is out, `s` s after: GOES, or the plan that comes of it. */
  goes(w: World, t: number, s: number): number;
}
export interface Band {
  crew: Crew; plans: readonly (Plan | null)[];
  /** s before the next, after one that worked and after one that failed. */
  gaps: { done: number; failed: number };
  ours(w: World, i: number): boolean; able(w: World, i: number): boolean;
  /** Body i begins to act on the plan; the plan is begun (0), out (1), over (2) or has failed (3). */
  hears?(w: World, i: number, plan: number): void; tells?(w: World, what: number, plan: number): void;
}
/** `first`: s before the first plan of a fight. */
export const newCrew = (plans: number, first: number): Crew => { const now = new Int32Array(14); now[NOW.caller] = now[NOW.sayer] = -1; now[NOW.gap] = T(first); return { heard: new Int32Array(MAX_BODIES).fill(-1), again: new Int32Array(plans), now }; };

/** How long word takes, s: to react at all, for each u between them, and the most that one is slower than another. */
const REACTS = { least: 0.14, perU: 0.025, slower: 0.3 } as const;
/** Every so many ticks they look for a plan, and pass the one they have on to who stands within `near` u. */
const LOOKS = 12, PASSES = { every: 45, near: 7 } as const;

/** The plan body i acts on, or 0. */
export const actsOn = (c: Crew, i: number): number => (c.now[NOW.told] && c.heard[i] === 0 ? c.now[NOW.plan] : 0);

/** Body `who` shouts something about the plan that is on (SAID). */
export const shouts = (c: Crew, what: number, who: number): void => { const n = c.now; n[NOW.said] = what; n[NOW.saidPlan] = n[NOW.plan]; n[NOW.saidT] = 0; n[NOW.sayer] = who; n[NOW.says]++; };

function ends(w: World, band: Band, failed: boolean): void {
  const c = band.crew, n = c.now, p = n[NOW.plan];
  band.tells?.(w, failed ? 3 : 2, p);
  n[NOW.last] = p; n[NOW.plan] = n[NOW.told] = n[NOW.mark] = n[NOW.t] = n[NOW.quick] = 0; n[NOW.caller] = -1;
  n[NOW.gap] = T(failed ? band.gaps.failed : band.gaps.done);
  c.again[p] = T(band.plans[p]!.again);
  c.heard.fill(-1);
}

function begins(w: World, band: Band, p: number, t: number, who: number, quick = false): void {
  const c = band.crew, n = c.now;
  n[NOW.plan] = p; n[NOW.told] = n[NOW.t] = n[NOW.mark] = 0; n[NOW.caller] = who; n[NOW.seat] = t; n[NOW.quick] = quick ? 1 : 0;
  shouts(c, SAID.calls, who);
  band.tells?.(w, 0, p);
  if (!band.plans[p]!.calls) tell(w, band);
}

/** It is out: whoever is near enough will act on it, each in their own time. */
function tell(w: World, band: Band): void {
  const c = band.crew, n = c.now, b = w.bodies, p = band.plans[n[NOW.plan]]!, from = n[NOW.caller];
  n[NOW.told] = 1; n[NOW.t] = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    c.heard[i] = -1;
    if (!band.ours(w, i)) continue;
    const d = len(b.x[i] - b.x[from], b.y[i] - b.y[from]);
    if (d <= p.hears) c.heard[i] = i === from ? 1 : T(REACTS.least + d * REACTS.perU + ((i * 0.618034 + n[NOW.says] * 0.37) % 1) * REACTS.slower);
  }
  band.tells?.(w, 1, n[NOW.plan]);
}

/** The plans, before anybody moves. */
export function tickPlans(w: World, band: Band): void {
  const c = band.crew, n = c.now, b = w.bodies;
  for (let k = 1; k < c.again.length; k++) if (c.again[k] > 0) c.again[k]--;
  n[NOW.saidT]++;
  if (n[NOW.gap] > 0) n[NOW.gap]--;
  if (n[NOW.plan]) {
    const p = band.plans[n[NOW.plan]]!, who = n[NOW.caller]; let t = n[NOW.seat];
    n[NOW.t]++;
    if (b.kind[t] !== KIND.wizard || b.downed[t]) { // it goes on against a friend of theirs who still stands, the one nearest to where they fell
      let to = -1, near = Infinity;
      for (let s = 0; s < MAX_SEATS; s++) { const d = w.seats.active[s] && b.kind[s] === KIND.wizard && !b.downed[s] ? len(b.x[s] - b.x[t], b.y[s] - b.y[t]) : Infinity; if (d < near) { near = d; to = s; } }
      if (to < 0) return ends(w, band, false);
      n[NOW.seat] = t = to;
    }
    if (!n[NOW.told]) {
      if (!band.ours(w, who) || !band.able(w, who)) { shouts(c, SAID.no, -1); return ends(w, band, true); }
      if (n[NOW.t] >= T(p.calls) * (n[NOW.quick] ? 0.5 : 1)) tell(w, band);
      return;
    }
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      if (c.heard[i] >= 0 && !band.ours(w, i)) c.heard[i] = -1;
      if (c.heard[i] > 0 && --c.heard[i] === 0) band.hears?.(w, i, n[NOW.plan]);
    }
    if (n[NOW.t] % PASSES.every === 0) for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      if (c.heard[i] !== -1 || !band.ours(w, i)) continue;
      for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (c.heard[j] === 0 && len(b.x[j] - b.x[i], b.y[j] - b.y[i]) < PASSES.near) { c.heard[i] = T(REACTS.least); break; }
    }
    for (let k = 1; k < band.plans.length && w.clock[0] % LOOKS === 0; k++) {
      const q = band.plans[k]!, by = q.cuts && k !== n[NOW.plan] && !c.again[k] && q.worth(w, t) > 0 ? q.caller(w, t) : -1;
      if (by >= 0) { ends(w, band, false); begins(w, band, k, t, by); return; }
    }
    const goes = p.goes(w, t, n[NOW.t] / T(1));
    if (goes > 0) { const from = band.plans[goes]!.caller(w, t); ends(w, band, false); if (from >= 0) begins(w, band, goes, t, from, true); return; }
    if (goes === GOES.failed || goes === GOES.off) {
      let by = -1, d = Infinity; // (whoever is nearest to the wizard says so)
      for (let i = MAX_SEATS; i < MAX_BODIES; i++) { const e = c.heard[i] === 0 && band.able(w, i) ? len(b.x[i] - b.x[t], b.y[i] - b.y[t]) : Infinity; if (e < d) { d = e; by = i; } }
      if (by >= 0) shouts(c, SAID.fails, by);
      return ends(w, band, goes === GOES.failed);
    }
    if (goes === GOES.done || n[NOW.t] >= T(p.lasts)) ends(w, band, false);
    return;
  }
  if (w.clock[0] % LOOKS) return;
  let best = 0, much = 0, whom = -1, who = -1;
  for (let t = 0; t < MAX_SEATS; t++) {
    if (!w.seats.active[t] || b.kind[t] !== KIND.wizard || b.downed[t]) continue;
    for (let k = 1; k < band.plans.length; k++) {
      const p = band.plans[k]!;
      if (c.again[k] > 0 || (n[NOW.gap] > 0 && p.calls)) continue;
      const v = p.worth(w, t) * (k === n[NOW.last] && p.calls ? 0.6 : 1); // (not the same again, where another would do)
      const by = v > much ? p.caller(w, t) : -1; // (one that nobody can call just now leaves the next best its chance)
      if (by >= 0) { much = v; best = k; whom = t; who = by; }
    }
  }
  if (best) begins(w, band, best, whom, who);
}
