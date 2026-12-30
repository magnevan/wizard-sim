/** What the ox's bell asks of a seat, in its room (sim furrow.ts) and on its land (furrow-land.ts): take the bell, lead him home by it, hang it up. */
import { FURROW_PHASE, OX_DOES, THING, bellTakenAt, byHook, carriedBy, byMerchant, furrowPhase, furrowT, hooks, inReach, isFurrowLand, oxNow, type World } from '@wizard-sim/sim';
import type { YardPrompt } from './yard-text';

const X = [{ key: 'x' }] as const;
const TAKE: YardPrompt = { head: 'Take the bell', keys: [...X] }, HANG: YardPrompt = { head: 'Hang up the bell', keys: [...X] }, LEAD: YardPrompt = { head: 'He follows the bell: lead him home to the farm', keys: [...X], after: 'puts it down' };
const FAR: YardPrompt = { head: 'The ox can\'t hear the bell: go back for him', keys: [] }, HOME: YardPrompt = { head: 'The ox is home', keys: [] };
const ALONE: YardPrompt = { head: 'The hook is for his bell: bring the ox here first', keys: [] };
/** Ticks after the bell is first taken that what it is for is shown, with the key to put it down. */
const TOLD = 480;

export function furrowPrompt(w: World, i: number): YardPrompt | undefined {
  if (i < 0 || !w.seats.active[i] || w.mode.id !== 'furrow') return undefined;
  if (furrowPhase(w) === FURROW_PHASE.home) return HOME;
  if (byHook(w, i)) return HANG;
  if (carriedBy(w, i)?.kind === THING.bell) return oxNow(w)?.does === OX_DOES.bellows ? FAR : furrowPhase(w) === FURROW_PHASE.leads && furrowT(w) < TOLD ? LEAD : undefined;
  return inReach(w, i)?.kind === THING.bell ? TAKE : undefined;
}

/** On the land of the long furrow: the same bell. */
export function furrowLandPrompt(w: World, i: number): YardPrompt | undefined {
  if (i < 0 || !w.furrow || !w.seats.active[i] || !isFurrowLand(w)) return undefined;
  const does = hooks(w, i);
  if (does) return does === 'hangs' ? HANG : ALONE;
  if (carriedBy(w, i)?.kind === THING.bell) return byMerchant(w, i) ? undefined : oxNow(w)?.does === OX_DOES.bellows ? FAR : w.clock[0] - bellTakenAt(w) < TOLD ? LEAD : undefined;
  return inReach(w, i)?.kind === THING.bell ? TAKE : undefined;
}
