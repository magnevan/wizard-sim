/**
 * The oath as it is heard (sim doors.ts, oath-king.ts): the dead walking behind their doors, a door struck, catching fire,
 * burnt through, knocked flat and lifted again, their forks, the ring as it breaks and as it is shoved back, King Sverre's horn
 * and the hands it calls, and his army on the march and as he shoves it on. His sword is with the other enemies' blows (enemy-voices.ts).
 * Pure, like the set pieces: it reads the sim's state against the last shown step. why: design/2026-12-29-the-land-stories-are-heard
 */
import { ARCH, DOOR_IS, EL, EV, FORM, HANDS, MAX_DOORS, TERRAIN, doorNow, formNow, kingNow, marchNow, type SimEvent, type World } from '@wizard-sim/sim';
import { composeDoor, composeDoorsWalk, composeForks, composeHandsUp, composeHornBlast, composeRing } from './recipes';
import type { Beat, Hum } from './set-pieces';
import type { Listener, Rand } from './variation';

export const OATH_SOUNDS = {
  /** s at least between two of the same: doors struck, forks thrust, doors falling. */
  struck: 0.14, forks: 0.2, falls: 0.12,
  /** u/s from which a formation is heard walking, and u from you that it is. */
  walks: 0.3, near: 40,
} as const;
const O = OATH_SOUNDS, FORMS = [FORM.row, FORM.ring] as const;

/** Has a door stopped a blow? */
const stopped = (w: World, e: SimEvent): boolean => e.kind === 'fizzle' && e.ev === EV.blocked && e.who >= 0 && w.bodies.arch[e.who] === ARCH.door;
/** What the dust and flames of these say has a sound of its own here. */
const TOLD: ReadonlySet<number> = new Set([EV.doorCatches, EV.doorAsh, EV.doorFalls, EV.ringOpens]);
/** Have these hands burst up within the last `dt` s? */
const cameUp = (q: { t: number }, dt: number): boolean => q.t > HANDS.bursts - 1e-3 && q.t - dt < HANDS.bursts - 1e-3;
export const toldByDoors = (w: World, e: SimEvent): boolean => !!w.doors && (stopped(w, e)
  || e.kind === 'burst' && e.who === TERRAIN && e.look === EL.earth && !!kingNow(w)?.hands.some((q) => cameUp(q, 1 / 60) && Math.hypot(q.x - e.x, q.y - e.y) < HANDS.r * 2)
  || e.kind === 'burst' && e.who === TERRAIN && w.events.some((q) => q.kind === 'note' && TOLD.has(q.ev ?? 0) && q.x === e.x && q.y === e.y));

export class OathSounds {
  private was: { is: Uint8Array } | null = null;
  private rest = { struck: 0, forks: 0, falls: 0 };
  /** Where each formation was, and how fast it has gone lately, u/s. */
  private at = FORMS.map(() => ({ x: NaN, y: NaN, pace: 0 }));

  constructor(private rand: Rand) {}

  reset(): void { this.was = null; this.rest = { struck: 0, forks: 0, falls: 0 }; for (const q of this.at) { q.x = q.y = NaN; q.pace = 0; } }

  /** After each shown step, `dt` s after the last one. */
  step(w: World, dt: number): Beat[] {
    if (!w.doors) { this.was = null; return []; }
    const r = this.rand, was = this.was, rest = this.rest, out: Beat[] = [], is = new Uint8Array(MAX_DOORS);
    rest.struck -= dt; rest.forks -= dt; rest.falls -= dt;
    const breaks = w.events.some((e) => e.ev === EV.ringOpens);
    for (const e of w.events) {
      const { x, y } = e;
      if (stopped(w, e) && rest.struck <= 0) { rest.struck = O.struck; out.push({ x, y, group: 'attack', make: () => composeDoor('hit', r) }); }
      if (e.kind !== 'note') continue;
      if (e.ev === EV.ringOpens) out.push({ x, y, make: () => composeRing('breaks', r) });
      else if (e.ev === EV.shoved || e.ev === EV.ranksShoved) out.push({ x, y, make: () => composeRing('shoved', r) });
      else if (e.ev === EV.kingHorn) out.push({ x, y, make: () => composeHornBlast() });
      else if (e.ev === EV.doorCatches) out.push({ x, y, make: () => composeDoor('catches', r) });
      else if (e.ev === EV.doorAsh) out.push({ x, y, make: () => composeDoor('burnt', r) });
      // (as the ring breaks they all come down: that is one sound)
      else if (e.ev === EV.doorFalls && !breaks && rest.falls <= 0) { rest.falls = O.falls; out.push({ x, y, make: () => composeDoor('falls', r) }); }
      else if (e.ev === EV.forks && rest.forks <= 0) { rest.forks = O.forks; out.push({ x, y, group: 'attack', make: () => composeForks(r) }); }
    }
    for (let k = 0; k < MAX_DOORS; k++) {
      const d = doorNow(w, k);
      is[k] = d?.is ?? DOOR_IS.gone;
      if (d && was && is[k] === DOOR_IS.up && was.is[k] === DOOR_IS.flat) out.push({ x: d.x, y: d.y, make: () => composeDoor('lifts', r) });
    }
    for (const q of kingNow(w)?.hands ?? []) if (cameUp(q, dt)) out.push({ x: q.x, y: q.y, group: 'attack', make: () => composeHandsUp(r) });
    this.was = { is };
    FORMS.forEach((f, n) => {
      const q = this.at[n], now = formNow(w, f);
      if (!now) { q.x = q.y = NaN; q.pace = 0; return; }
      // (a jump is a formation laid anew)
      const far = Math.hypot(now.x - q.x, now.y - q.y), goes = now.up && far < 1 ? far / dt : 0;
      q.pace += (goes - q.pace) * 0.1; q.x = now.x; q.y = now.y;
    });
    return out;
  }

  /** The dead on the march behind their doors. */
  hums(w: World, l: Listener): Hum[] {
    if (!w.doors) return [];
    const army = (marchNow(w)?.blocks ?? []).flatMap((q, k): Hum[] => (q.on && q.members.length && Math.hypot(q.x - l.cx, q.y - l.cy) < O.near ? [{ id: `army:${k}|walk`, x: q.x, y: q.y, gain: 1, plan: () => composeDoorsWalk(this.rand) }] : []));
    return [...army, ...FORMS.flatMap((f, n): Hum[] => {
      const q = this.at[n];
      return q.pace > O.walks && Math.hypot(q.x - l.cx, q.y - l.cy) < O.near ? [{ id: `doors:${f}|walk`, x: q.x, y: q.y, gain: 1, plan: () => composeDoorsWalk(this.rand) }] : [];
    })];
  }
}
