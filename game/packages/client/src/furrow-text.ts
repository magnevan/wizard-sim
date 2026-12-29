/** What the room of the ox and his bell asks of a seat (sim furrow.ts): take the bell, that it can be put down, hang it up. */
import { FURROW_PHASE, OX_DOES, THING, byHook, carriedBy, furrowPhase, furrowT, inReach, oxNow, type World } from '@wizard-sim/sim';
import type { YardPrompt } from './yard-text';

const X = [{ key: 'x' }] as const;
const TAKE: YardPrompt = { head: 'Take the bell', keys: [...X] }, HANG: YardPrompt = { head: 'Hang up the bell', keys: [...X] }, DOWN: YardPrompt = { head: 'He follows the bell. Put it down', keys: [...X] };
const FAR: YardPrompt = { head: 'The ox can\'t hear the bell: go back for him', keys: [] }, HOME: YardPrompt = { head: 'The ox is home', keys: [] };
/** Ticks after the bell is first taken that the key to put it down is shown. */
const TOLD = 480;

export function furrowPrompt(w: World, i: number): YardPrompt | undefined {
  if (i < 0 || !w.seats.active[i] || w.mode.id !== 'furrow') return undefined;
  if (furrowPhase(w) === FURROW_PHASE.home) return HOME;
  if (byHook(w, i)) return HANG;
  if (carriedBy(w, i)?.kind === THING.bell) return oxNow(w)?.does === OX_DOES.bellows ? FAR : furrowPhase(w) === FURROW_PHASE.leads && furrowT(w) < TOLD ? DOWN : undefined;
  return inReach(w, i)?.kind === THING.bell ? TAKE : undefined;
}
