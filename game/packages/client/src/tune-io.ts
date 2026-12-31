/**
 * Saving and sharing a tuning: the overrides map as JSON, in localStorage and in the panel's
 * import box. Pure apart from the storage it is handed, so the parsing is testable in node.
 */
import { applyOverrides, findTunable, overrides, resetTuning } from '@wizard-sim/sim';
import { withoutTrial } from './trial-rules';

export const STORE_KEY = 'magicka.tuning.v1';

export type Parsed = { ok: true; map: Record<string, number> } | { ok: false; error: string };

/** Reads an overrides map: a JSON object of id -> finite number. Empty text means the defaults. */
export function parseOverrides(text: string): Parsed {
  const src = text.trim();
  if (!src) return { ok: true, map: {} };
  let v: unknown;
  try { v = JSON.parse(src); } catch (err) { return { ok: false, error: `not JSON: ${(err as Error).message}` }; }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { ok: false, error: 'expected an object like {"runes.regen": 0.5}' };
  const map: Record<string, number> = {};
  for (const [id, x] of Object.entries(v as Record<string, unknown>)) {
    if (typeof x !== 'number' || !Number.isFinite(x)) return { ok: false, error: `"${id}" is not a number` };
    map[id] = x;
  }
  return { ok: true, map };
}

/** Replaces the live tuning with `map` (so a pasted tuning means exactly that). Returns unknown ids. */
export function replaceTuning(map: Record<string, number>): string[] {
  resetTuning();
  return applyOverrides(map);
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The page's localStorage, or null where it is blocked (private windows, sandboxed frames). */
export function storage(): Store | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

/** Knobs the live game master has set (gm/link.ts): what each had before, and what it was set to. The player's own saved tuning never has them. */
const lent = new Map<string, { was: number; now: number }>();

/** The game master sets knob `id`, now at `was`, to `now`. */
export function lend(id: string, was: number, now: number): void {
  const l = lent.get(id), own = l && l.now === was ? l.was : was; // (a player who has turned it since has made it theirs)
  if (own === now) lent.delete(id); else lent.set(id, { was: own, now });
}
/** What the game master did to knob `id`, while it still stands. */
export function lentOf(id: string): { was: number; now: number } | undefined {
  const l = lent.get(id);
  return l && findTunable(id)?.get() === l.now ? l : undefined;
}
export const anyLent = (): boolean => lent.size > 0;
/** The tuning without the game master's part in it, or a trial's in the fights room. `map`: all of it. */
export function ownTuning(map: Record<string, number> = overrides()): Record<string, number> {
  const out = withoutTrial(map);
  for (const [id, l] of lent) {
    const def = findTunable(id)?.def;
    if ((map[id] ?? def) !== l.now) continue;
    if (l.was === def) delete out[id]; else out[id] = l.was;
  }
  return out;
}
export function forgetLent(): void { lent.clear(); }

/** Applies the saved tuning, if any. Call before createWorld so spawn-time numbers use it. */
export function loadSaved(store: Store | null = storage()): string[] {
  try {
    const raw = store?.getItem(STORE_KEY);
    if (!raw) return [];
    const p = parseOverrides(raw);
    return p.ok ? replaceTuning(p.map) : [];
  } catch { return []; }
}

export function saveTuning(store: Store | null = storage()): void {
  try {
    const o = ownTuning();
    if (Object.keys(o).length) store?.setItem(STORE_KEY, JSON.stringify(o));
    else store?.removeItem(STORE_KEY);
  } catch { /* the game works without storage */ }
}

/** Pretty JSON for the export box, one id per line and sorted, so two tunings diff cleanly. */
export function exportText(o: Record<string, number> = overrides()): string {
  const ids = Object.keys(o).sort();
  if (!ids.length) return '{}';
  return '{\n' + ids.map((id) => `  ${JSON.stringify(id)}: ${o[id]}`).join(',\n') + '\n}';
}
