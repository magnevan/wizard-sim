/**
 * The moments of the land stories in which everything stands still (sim moment.ts), as they are heard: each a few sounds, at the times the
 * picture has them (view3d). One that is cut short is heard no further, but for what is there to be seen all the same. The necromancer's are one recording each (moment-sounds.ts).
 * Pure, like the set pieces. why: design/2026-12-29-the-land-stories-are-heard
 */
import { MAX_SEATS, SUN, deerNow, chairNow, glowsNow, markerOf, moment, neighbourAt, oathSite, type MomentName, type World } from '@wizard-sim/sim';
import { ARM_LANDS, ARM_TORN, HANGS, HORN_LIES, LADLE, POLE_LANDS, SLIDES, SNAPS, STAG_AT, TEARS, VILLAGE } from '../scene-times';
import { composeArmTorn, composeChair, composeCookDrops, composeForksStamp, composeHillSlides, composeKing, composeLampCatch, composeLidCloses, composePoleDrops, composeStaffBreaks, composeStagStrikes, composeTroll, type Plan } from './recipes';
import type { Beat } from './set-pieces';
import type { Rand } from './variation';

interface Cue extends Beat { /** s into the moment. */ s: number }

function cues(w: World, name: MomentName, by: number, r: Rand): Cue[] {
  const at = (s: number, x: number, y: number, make: () => Plan): Cue => ({ s, x, y, make }), b = w.bodies;
  if (name === 'strikes' || name === 'whole') {
    if (!w.stag) return [];
    const { x, y } = deerNow(w, 0);
    if (name === 'strikes') return [at(STAG_AT.strikes.lands, x, y, () => composeStagStrikes(r))];
    const { light, runs } = STAG_AT.whole;
    // (the lamps catch as the light comes by)
    return glowsNow(w).map((l) => at(light + Math.hypot(l.x - x, l.y - y) / runs, l.x, l.y, () => composeLampCatch(r)));
  }
  if (name === 'hangs' || name === 'village') {
    const c = chairNow(w);
    if (!c) return [];
    if (name === 'hangs') return [at(POLE_LANDS, c.x, c.y, () => composePoleDrops(r)), at(HANGS.falls, c.x, c.y, () => composeChair('falls', r))];
    const forks = Array.from({ length: b.kind.length - MAX_SEATS }, (_, k) => k + MAX_SEATS).filter((i) => neighbourAt(w, i) >= 0);
    return [...forks.map((i) => at(VILLAGE.first + neighbourAt(w, i) * VILLAGE.each, b.x[i], b.y[i], () => composeForksStamp('one', r))), ...(forks.length ? [at(VILLAGE.all, c.x, c.y, () => composeForksStamp('all', r))] : [])];
  }
  if (name === 'slides') { const p = markerOf(w.def, 'saws') ?? { x: b.x[by], y: b.y[by] }; return [at(SLIDES[0], p.x, p.y, () => composeHillSlides(r))]; }
  // (he has hold of it in the middle of the square, a step before him)
  if (name === 'armTorn') return [...ARM_TORN.heaves.map((s) => at(s, b.x[by], b.y[by], () => composeArmTorn('heaves', r))), at(ARM_TORN.loose, b.x[by], b.y[by], () => composeArmTorn('loose', r))];
  if (name === 'armSlips') return [at(ARM_LANDS, b.x[by], b.y[by], () => composeArmTorn('drops', r))];
  if (name === 'staffBreaks') return [at(SNAPS, b.x[by], b.y[by], () => composeStaffBreaks(r))];
  // (the stone is heard to give before it is seen to come loose)
  if (name === 'tears') return [at(TEARS.horn, oathSite(w).out.x + HORN_LIES.x, oathSite(w).out.y + HORN_LIES.y, () => composeKing('horn', r)), at(TEARS.torn - 0.5, b.x[by], b.y[by], () => composeKing('door', r)), at(TEARS.down, b.x[by], b.y[by], () => composeKing('sets', r))];
  if (name === 'larderEmpty') return [at(LADLE.out, b.x[by], b.y[by], () => composeTroll('hears', r))];
  if (name === 'takesLadle') return [at(LADLE.reaches, b.x[by], b.y[by], () => composeTroll('hears', r))];
  if (name === 'sitsDown') return [at(LADLE.sits, b.x[by], b.y[by], () => composeTroll('sits', r))];
  if (name === 'sunLid') { const p = markerOf(w.def, 'pit') ?? { x: b.x[by], y: b.y[by] }; return [at(SUN.lid.from + SUN.lid.takes, p.x, p.y, () => composeLidCloses(r))]; }
  if (name === 'kitchenShut') return [at(LADLE.drops, b.x[by], b.y[by], () => composeCookDrops(r))];
  return [];
}

export class SceneSounds {
  /** The one that is on, and what is still to be heard of it. */
  private on: { name: MomentName; left: Cue[] } | null = null;

  constructor(private rand: Rand) {}

  reset(): void { this.on = null; }

  /** After each shown step. */
  step(w: World): Beat[] {
    const m = moment(w);
    if (!m) {
      const cut = this.on;
      this.on = null;
      // (what is seen all the same: the light that heals the stag runs out, its lamps heard as one, the Landlord's arm is out of the ground, or lies on it, and the lid is on the pit)
      return !cut ? [] : (cut.name === 'whole' && w.stag) || cut.name === 'sunLid' ? cut.left.slice(0, 1) : w.landlord && (cut.name === 'armTorn' || cut.name === 'armSlips') ? cut.left.slice(-1) : [];
    }
    // (whoever comes into the middle of it hears what is still to come)
    if (this.on?.name !== m.name) this.on = { name: m.name, left: cues(w, m.name, m.by, this.rand).filter((c) => c.s >= m.t) };
    const on = this.on, due = on.left.filter((c) => c.s <= m.t);
    if (due.length) on.left = on.left.filter((c) => c.s > m.t);
    return due;
  }
}
