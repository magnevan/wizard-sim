/**
 * The last fight of the spare sun as it is heard (sim sun.ts): brass mirrors that break and are set up again, light that gathers over the
 * grass and comes down, the pit's fire, held in the priest's hands and taken from him, and the lid; and on its land the spade taken, a hood
 * thrown off, and the cheer as the sun comes up. Pure, like the set
 * pieces: it reads the sim's state and the step's events. why: design/2026-12-29-the-land-stories-are-heard
 */
import { DAWN, EV, HOLDS, SUN_LAND, hasSpade, inSun, landSun, TERRAIN, markerOf, sunNow, type SimEvent, type World } from '@wizard-sim/sim';
import { composeHoodOff, composeLidCloses, composeMirror, composePitFire, composeSunBlind, composeSunFalls, composeSunHeld, composeSunMark, composeSunrise, composeTrapTaken } from './recipes';
import type { Beat, Hum } from './set-pieces';
import type { Listener, Rand } from './variation';

/** u from you that the pit's fire is heard. */
const PIT = 25;

/** What the flames of a breaking mirror say has a sound of its own here. */
export const toldBySun = (w: World, e: SimEvent): boolean => !!w.sun && e.kind === 'burst' && e.who === TERRAIN && w.events.some((q) => q.kind === 'note' && q.ev === EV.mirrorBreaks && q.x === e.x && q.y === e.y);

export class SunSounds {
  /** What the land remembered at the last shown step. */
  private was: { spade: boolean; dawn: number } | null = null;

  constructor(private rand: Rand) {}

  reset(): void { this.was = null; }

  /** After each shown step. */
  step(w: World): Beat[] {
    // (the numbers of these notes are other stories' too)
    if (!w.sun) return [];
    const r = this.rand, out: Beat[] = [];
    let marked = false, fell = false, hood = false;
    for (const e of w.events) {
      if (e.kind !== 'note') continue;
      const { x, y } = e;
      if (e.ev === EV.mirrorBreaks) out.push({ x, y, make: () => composeMirror('breaks', r) });
      else if (e.ev === EV.mirrorUp) out.push({ x, y, make: () => composeMirror('up', r) });
      // (a row of them comes down as one, and one that he reaches for the pit's light with is heard as well)
      else if (e.ev === EV.sunMark && !marked) { marked = true; out.push({ x, y, group: 'attack', make: () => composeSunMark(r) }); }
      else if (e.ev === EV.sunFalls && !fell) { fell = true; out.push({ x, y, group: 'attack', make: () => composeSunFalls(r) }); }
      else if (e.ev === EV.sunBlind) out.push({ x, y, make: () => composeSunBlind(r) });
      // (at the end they all throw them off at once)
      else if (e.ev === EV.hoodOff && !hood) { hood = true; out.push({ x, y, make: () => composeHoodOff(r) }); }
      else if (e.ev === EV.lidCloses) out.push({ x, y, make: () => composeLidCloses(r) });
    }
    if (inSun(w)) this.land(w, out);
    return out;
  }

  private land(w: World, out: Beat[]): void {
    const was = this.was, now = this.was = { spade: hasSpade(w), dawn: w.sun!.land[SUN_LAND.dawn] }, b = w.bodies;
    if (!was) return;
    if (now.spade && !was.spade) {
      // (it changes hands beside the one who held it out, whoever of the party took it)
      const from = w.sun!.land[SUN_LAND.who];
      out.push({ x: b.x[from], y: b.y[from], make: () => composeTrapTaken(this.rand) });
    }
    // (after a night's sleep it has come up without them)
    const { home } = landSun(w);
    if (home && was.dawn === DAWN.comes && now.dawn === DAWN.up) out.push({ x: home.x, y: home.y, make: () => composeSunrise() });
  }

  /** The pit's fire until the lid is on it, and what he holds of it. */
  hums(w: World, l: Listener): Hum[] {
    const q = sunNow(w), pit = q && markerOf(w.def, 'pit'), out: Hum[] = [];
    if (!q || !pit) return out;
    if (q.lid < 1 && Math.hypot(pit.x - l.cx, pit.y - l.cy) < PIT) out.push({ id: 'sun|pit', x: pit.x, y: pit.y, gain: 1 - q.lid, plan: () => composePitFire(this.rand) });
    if (q.holds === HOLDS.on && q.priest >= 0) out.push({ id: 'sun|held', x: w.bodies.x[q.priest], y: w.bodies.y[q.priest], gain: 1, plan: () => composeSunHeld(this.rand) });
    return out;
  }
}
