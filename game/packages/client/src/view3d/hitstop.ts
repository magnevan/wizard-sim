/**
 * Hit-stop, drawn only: when a timed weapon's blow (ARMS.strikeStartup) hits something, the attacker's swing, the victim's pose and the blow's trace hold for a moment, then catch up. The sim never pauses; only
 * the drawn clocks are warped (stopWarp). why: design/2026-12-15-weapon-blow-timeline
 */
import { chainAt, ARMS, EL, FRONT, HIT_KIND, MAX_BODIES, MAX_SEATS, trialArm, weaponKey, type SimEvent, type World } from '@wizard-sim/sim';

/**
 * The stop's length (s) of each weapon's Strike, by its look; a Heavy holds HEAVY_ADD longer. The healing hands have
 * none. The wand's and the bow's shots stop only the body they hit (SHOT_ONLY), the spear's dash each body it passes
 * (DASH_STOP).
 */
const STOP: Record<string, number> = { fire: 0.06, earth: 0.11, lightning: 0.05, cold: 0.06, water: 0.07, arcane: 0.04, ice: 0.04 };
const HEAVY_ADD = 0.04, DASH_STOP = 0.04;
const SHOT_ONLY = new Set(['arcane', 'ice']);
/** A Heavy's wave hits after its release: a hit by it within this long (s) of the blow still stops the swing. */
const HEAVY_WINDOW = 0.25;
const HEAVY_TEXT = new Set(['firewave', 'fissure', 'tideslash', 'lash']);

/**
 * A clock `s` seconds after a stop began, warped by a stop of `d` s: unchanged before it, held through it, then
 * catching up over the next 3d (the drawn clock runs at 4/3 speed) until it is back on time.
 */
export function stopWarp(s: number, d: number): number {
  if (!(d > 0) || s < 0) return s;
  if (s < d) return 0;
  return s - d * Math.max(0, 1 - (s - d) / (3 * d));
}
/** How far (s) a clock warped by a stop is behind the real one, `s` s after the stop began. */
export const stopLag = (s: number, d: number): number => s - stopWarp(s, d);

/** A timed weapon's Strike's stop (s) for its look (an element id), 0 for any other weapon. */
export const strikeStopOf = (el: number): number => STOP[timedKey(el)] ?? 0;

/** Is this a blow of a weapon whose hits are drawn and heard heavier (sim FRONT.feel)? why: design/2027-01-01-step-in-and-heavier-hits */
export const hefty = (w: World, who: number): boolean => FRONT.feel > 0 && who >= 0 && who < MAX_SEATS && trialArm(w, who);
/** Did this step's hit end body j? */
export const felled = (w: World, j: number): boolean => w.bodies.hp[j] <= 0;
/** Whom seat `who`'s blow harmed this step, those its spell leapt on to as well. */
export function harmedBy(w: World, who: number): number[] {
  const out: number[] = [];
  for (const h of w.events) if (h.kind === 'hit' && h.src === who && h.who >= 0 && h.who !== who && (h.amount ?? 0) > 0 && !h.dot && !out.includes(h.who)) out.push(h.who);
  return out;
}
/** A Strike's stop (s): longer, in a heavy weapon's hands, for a kill and for three or more at once. */
export function blowStop(w: World, e: SimEvent, victims: readonly number[]): number {
  const d = strikeStopOf(e.look ?? 0);
  if (!d || !hefty(w, e.who)) return d;
  return Math.min(0.16, d * (chainAt(w, e.who) === 2 ? 1.8 : 1.35) + (victims.some((j) => felled(w, j)) ? 0.035 : 0) + (victims.length > 2 ? 0.02 : 0));
}
/** How far (u) such a Strike knocks the view: nothing for steel that kills nobody, unless it ends a chain (sim FRONT.chain), or the eye tires of it. */
function blowKick(w: World, e: SimEvent, victims: readonly number[]): number {
  if (!hefty(w, e.who)) return 0;
  const k = (chainAt(w, e.who) === 2 ? 0.13 : e.el ? 0.07 : 0) + (victims.some((j) => felled(w, j)) ? 0.07 : 0);
  return e.look === EL.earth ? k * 1.5 : k;
}

/** One stop: who swung, who was hit, when (sim s), how long, the blow's line (a unit sim x, y) and whether it was heavy. */
export interface Stop { who: number; at: number; d: number; dx: number; dy: number; heavy: boolean; victims: number[]; /** How far (u) it knocks the view, for a heavier blow (blowKick). */ kick?: number }

/** A timed weapon's key ('fire', 'earth', ...) for a seat's look, or '' for one without a stop (the healing hands, the staff). */
const timedKey = (el: number): string => {
  const k = el ? weaponKey(el) : '';
  return k && ARMS.strikeStartup[k] && STOP[k] ? k : '';
};

/** The stops each step starts, kept per seat (the latest) and per body hit (the latest), for the drawing to read. */
export class HitStops {
  readonly bySeat: (Stop | null)[] = Array.from({ length: MAX_SEATS }, () => null);
  readonly byVictim: (Stop | null)[] = Array.from({ length: MAX_BODIES }, () => null);
  private heavyAt = new Float64Array(MAX_SEATS).fill(-9);
  private heavyEl = new Uint8Array(MAX_SEATS);
  /** A timed Sweep's spin (sim s at its start, its length, its look) and whether its first contact has stopped the swing. */
  private spinAt = new Float64Array(MAX_SEATS).fill(-9);
  private spinLen = new Float64Array(MAX_SEATS);
  private spinEl = new Uint8Array(MAX_SEATS);
  private spinHit = new Uint8Array(MAX_SEATS);
  /** Called with each stop as it starts (the camera's kick). */
  onStop: ((s: Stop) => void) | null = null;

  /** Reads one step's events at sim time `t` (s). */
  afterStep(w: World, t: number): void {
    const b = w.bodies;
    for (const e of w.events) {
      if (e.kind !== 'move' || e.who < 0 || e.who >= MAX_SEATS) continue;
      const k = timedKey(e.look ?? 0);
      if (!k) continue;
      if (e.text === 'dash') {
        const victims: number[] = [];
        for (const h of w.events) if (h.kind === 'hit' && h.src === e.who && h.who >= 0 && h.who !== e.who && (h.amount ?? 0) > 0 && !h.dot && !victims.includes(h.who)) victims.push(h.who);
        if (victims.length) this.start(w, e.who, t, DASH_STOP, false, victims, e.x2 !== undefined ? [e.x2 - e.x, (e.y2 ?? e.y) - e.y] : null, false);
        continue;
      }
      if (HEAVY_TEXT.has(e.text ?? '')) { this.heavyAt[e.who] = t; this.heavyEl[e.who] = e.look ?? 0; continue; }
      if (e.text === 'sweep') { this.spinAt[e.who] = t; this.spinLen[e.who] = ARMS.sweepSpin[k] ?? 0; this.spinEl[e.who] = e.look ?? 0; this.spinHit[e.who] = 0; continue; }
      if (e.text !== 'strike') continue;
      const victims = harmedBy(w, e.who);
      if (victims.length) {
        this.start(w, e.who, t, blowStop(w, e, victims), false, victims, e.x2 !== undefined ? [e.x2 - e.x, (e.y2 ?? e.y) - e.y] : null, true, blowKick(w, e, victims));
      }
    }
    // the wand's bolts and the bow's arrows stop only the body they hit, as they hit it
    for (const h of w.events) {
      if (h.kind !== 'hit' || h.src === undefined || h.src < 0 || h.src >= MAX_SEATS || h.who < 0 || h.who === h.src || !((h.amount ?? 0) > 0) || h.dot || b.lastKind[h.who] !== HIT_KIND.missile) continue;
      const k = timedKey(w.seats.weapon[h.src]);
      if (SHOT_ONLY.has(k)) this.start(w, h.src, t, STOP[k], false, [h.who], null, false);
    }
    // a Sweep's blade passing bodies as it turns: the first contact stops the swing (not the whip's: its lash keeps
    // flying round, one motion); later ones only stop their victims
    for (let i = 0; i < MAX_SEATS; i++) {
      if (!(t - this.spinAt[i] <= this.spinLen[i] + 1 / 60)) continue;
      const victims: number[] = [];
      for (const h of w.events) if (h.kind === 'hit' && h.src === i && h.who >= 0 && h.who !== i && (h.amount ?? 0) > 0 && !h.dot && b.lastKind[h.who] === HIT_KIND.melee && !victims.includes(h.who)) victims.push(h.who);
      if (!victims.length) continue;
      const key = timedKey(this.spinEl[i]);
      this.start(w, i, t, STOP[key], false, victims, null, !this.spinHit[i] && key !== 'lightning');
      this.spinHit[i] = 1;
    }
    // a Heavy's wave reaching its first body soon after the blow
    for (let i = 0; i < MAX_SEATS; i++) {
      if (t - this.heavyAt[i] > HEAVY_WINDOW) continue;
      const victims: number[] = [];
      for (const h of w.events) if (h.kind === 'hit' && h.src === i && h.who >= 0 && h.who !== i && (h.amount ?? 0) > 0 && !h.dot && (b.lastKind[h.who] === HIT_KIND.wave || b.lastKind[h.who] === HIT_KIND.arc) && !victims.includes(h.who)) victims.push(h.who);
      if (!victims.length) continue;
      this.heavyAt[i] = -9;
      this.start(w, i, t, STOP[timedKey(this.heavyEl[i])] + HEAVY_ADD, true, victims, null);
    }
  }

  /** Starts a stop; `seat` false: only its victims stop (a Sweep's later contacts), the swing and the camera go on. */
  private start(w: World, who: number, at: number, d: number, heavy: boolean, victims: number[], line: [number, number] | null, seat = true, kick = 0): void {
    const b = w.bodies, v = victims[0];
    let [dx, dy] = line ?? [b.x[v] - b.x[who], b.y[v] - b.y[who]];
    const n = Math.hypot(dx, dy);
    if (n > 1e-6) { dx /= n; dy /= n; } else { dx = 1; dy = 0; }
    const s: Stop = { who, at, d, dx, dy, heavy, victims, ...(kick ? { kick } : {}) };
    for (const j of victims) this.byVictim[j] = s;
    if (!seat) return;
    this.bySeat[who] = s;
    this.onStop?.(s);
  }

  /** How far (s) seat `who`'s drawn swing is behind sim time `t`. */
  seatLag(who: number, t: number): number { const s = this.bySeat[who]; return s ? stopLag(t - s.at, s.d) : 0; }
  /** Body `j`'s stop as a victim, if it is in one at sim time `t`: how far into it (s, 0..d) and the stop. */
  victimIn(j: number, t: number): { k: number; s: Stop } | null {
    const s = this.byVictim[j];
    if (!s || !(t - s.at >= 0 && t - s.at < s.d)) return null;
    return { k: (t - s.at) / s.d, s };
  }
  /** How far (s) body `j`'s drawn reaction is behind sim time `t`, after a stop it took. */
  victimLag(j: number, t: number): number { const s = this.byVictim[j]; return s ? stopLag(t - s.at, s.d) : 0; }
  reset(): void { this.bySeat.fill(null); this.byVictim.fill(null); this.heavyAt.fill(-9); this.spinAt.fill(-9); }
}
