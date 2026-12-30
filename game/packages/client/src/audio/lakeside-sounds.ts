/**
 * The lake's land as it is heard, away from the Landlord's square (sim pike.ts, knoll.ts, trip.ts): the pike that turns, leaps and
 * thrashes on the road, the bell for the knoll and the water that comes in after it, and a bed set down by the four who carried it. Pure, like the
 * set pieces: it reads the sim's state against the last shown step. why: design/2026-12-29-the-land-stories-are-heard
 */
import { KNOLL, KNOLL_DOES, PIKE, PIKE_DOES, knollNow, lakeX, lakeY, loadNow, markerOf, pikeNow, type PikeNow, type World } from '@wizard-sim/sim';
import { composeBedDrops, composeChurchBell, composeLordWave, composePike } from './recipes';
import type { Beat } from './set-pieces';
import type { Rand } from './variation';

export const LAKESIDE_SOUNDS = {
  /** s between two tolls for the knoll, and u from its foot, toward the church, that they are heard to come from. */
  tolls: 1.15, bell: 12,
  /** s that a bed takes to the ground. */
  falls: 0.35,
} as const;
const O = LAKESIDE_SOUNDS;
interface Seen { pike: PikeNow | null; knoll: { does: number; t: number }; bed: { x: number; y: number } | undefined }

export class LakesideSounds {
  private was: Seen | null = null;
  /** The bed that is on its way down, and s until it is there. */
  private drop: { x: number; y: number; left: number } | null = null;

  constructor(private rand: Rand) {}

  reset(): void { this.was = this.drop = null; }

  /** After each shown step, `dt` s after the last one. */
  step(w: World, dt: number): Beat[] {
    if (!w.lake || !w.trip) { this.reset(); return []; }
    const r = this.rand, was = this.was, out: Beat[] = [], now: Seen = { pike: pikeNow(w), knoll: knollNow(w), bed: loadNow(w, 'bedbearers') };
    if (was) {
      if (now.pike && was.pike) this.pike(now.pike, was.pike, out);
      this.knoll(w, now.knoll, was.knoll, out);
      if (was.bed && !now.bed) this.drop = { ...was.bed, left: O.falls };
    }
    if (this.drop && (this.drop.left -= dt) <= 0) { const { x, y } = this.drop; this.drop = null; out.push({ x, y, make: () => composeBedDrops(r) }); }
    this.was = now;
    return out;
  }

  private pike(now: PikeNow, was: PikeNow, out: Beat[]): void {
    const r = this.rand, { x, y } = now, says = (what: Parameters<typeof composePike>[0]): void => { out.push({ x, y, group: 'attack', make: () => composePike(what, r) }); };
    if (now.does === was.does) { if (now.does === PIKE_DOES.thrashes && Math.floor(now.t / PIKE.slaps) > Math.floor(was.t / PIKE.slaps)) says('slaps'); return; }
    if (now.does === PIKE_DOES.coils) says('coils');
    else if (now.does === PIKE_DOES.leaps) says('leaps');
    else if (now.does === PIKE_DOES.thrashes) says('lands');
    else if (now.does === PIKE_DOES.swims && (was.does === PIKE_DOES.leaps || was.does === PIKE_DOES.crawls)) says('dives');
  }

  private knoll(w: World, now: Seen['knoll'], was: Seen['knoll'], out: Beat[]): void {
    const r = this.rand, x = lakeX(w, KNOLL.foot.x), y = lakeY(w, KNOLL.foot.y);
    if (now.does === KNOLL_DOES.rings && (was.does !== now.does || Math.floor(now.t / O.tolls) > Math.floor(was.t / O.tolls))) {
      const to = markerOf(w.def, 'reidar-0') ?? { x, y: y - 1 }, d = Math.hypot(to.x - x, to.y - y) || 1, near = Math.min(1, O.bell / d);
      out.push({ x: x + (to.x - x) * near, y: y + (to.y - y) * near, make: () => composeChurchBell(r) });
    }
    if (now.does === KNOLL_DOES.in && was.does !== now.does) out.push({ x, y, make: () => composeLordWave('rolls', r) });
  }
}
