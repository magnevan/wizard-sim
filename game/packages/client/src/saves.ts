/**
 * The campaign save: which chapter (a campaign scenario) and the last checkpoint passed in it, written as you pass
 * one and read by the Esc menu's Continue. One slot for now, in this browser (localStorage; Steam's cloud saves later).
 *
 * A save names a checkpoint, never a snapshot: snapshots are tied to one build's layout and are large, while a
 * checkpoint id rebuilds the same place in any build that still has it (an unknown one starts the chapter over).
 * `party` is what carries between areas (the elements unlocked: the battery gives Fire), so Continue starts with it.
 */
import { SAVE_KEY as KEY } from './journeys';
import { ROUTE, type PartyState } from '@wizard-sim/sim';
import { SCENARIOS, checkpointsOf, scenarioById, type Scenario } from './scenarios';

export interface Save {
  v: 1;
  scenario: string;
  checkpoint: string;
  /** When it was written (ISO). */
  at: string;
  /** What the party had there (sim PartyState); null for none. */
  party: PartyState | null;
}

/** The save, if there is one and it still names a campaign chapter. Storage can be missing (private windows): then none. */
export function loadSave(): Save | null {
  try { return saveOf(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return null; }
}
function saveOf(v: unknown): Save | null {
  const s = v as Save | null, sc = scenarioById(s?.scenario);
  if (s?.v !== 1 || sc?.kind !== 'campaign' || typeof s.checkpoint !== 'string') return null;
  onRoute(s.party);
  return s;
}
/** A save from a file, if it is further along than the one that is here. */
export function addSave(v: unknown): boolean {
  const s = saveOf(v), sc = s && scenarioById(s.scenario);
  return !!s && !!sc && writeSave(sc, s.checkpoint, s.party ?? undefined);
}

/**
 * A save from a build whose route gave more Sigil or Life: down to what it gives now, since a later grant only ever
 * raises a pool. A party in free play keeps what it has.
 */
function onRoute(p: PartyState | null): void {
  if (!p?.pools || p.free) return;
  for (const [el, max] of [['sigil', ROUTE.sigil], ['life', ROUTE.life]] as const) if (p.pools[el]) p.pools[el] = Math.min(p.pools[el]!, max);
}

/** How far along the campaign (chapter, then checkpoint) a place is, for comparing: -1 if it isn't one. */
export function progressOf(scenario: string, checkpoint: string): number {
  const chapters = SCENARIOS.filter((s) => s.kind === 'campaign'), c = chapters.findIndex((s) => s.id === scenario);
  if (c < 0) return -1;
  const k = checkpointsOf(chapters[c]).findIndex((p) => p.id === checkpoint);
  return c * 1000 + Math.max(0, k);
}

/** The last checkpoint of a chapter that isn't free play. */
const lastOf = (s: Scenario): string | undefined => checkpointsOf(s).filter((c) => c.id !== 'freeplay').at(-1)?.id;

/**
 * Records that `checkpoint` of chapter `s` was reached, if it is further along than the save (replaying an earlier
 * chapter, or a chapter from its start, never loses your place), or if whoever sets out `anew` had come to the chapter's end. Only campaign chapters are saved; storage errors are ignored.
 */
export function writeSave(s: Scenario, checkpoint: string, party?: PartyState, anew = false): boolean {
  if (s.kind !== 'campaign') return false;
  const old = loadSave();
  const ended = anew && old?.scenario === s.id && old.checkpoint !== checkpoint && old.checkpoint === lastOf(s);
  if (old && !ended && progressOf(old.scenario, old.checkpoint) >= progressOf(s.id, checkpoint)) return false;
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, scenario: s.id, checkpoint, at: new Date().toISOString(), party: party ?? null } satisfies Save)); return true; } catch { return false; }
}

/**
 * Watches the world for a newly passed checkpoint and saves it. `update` is called after each shown step with the
 * checkpoint the world says it has passed (Mode.reached); only a change is written.
 */
export class SaveWatch {
  private last: string | undefined;
  constructor(private scenario: () => Scenario) {}
  /** A new chapter (or the same one again) began: the next shown step writes where it stands (if that's further along). */
  reset(): void { this.last = undefined; }
  update(reached: string | undefined, party?: PartyState): void {
    if (!reached || reached === this.last) return;
    const first = !this.last;
    this.last = reached;
    writeSave(this.scenario(), reached, party, first);
  }
}
