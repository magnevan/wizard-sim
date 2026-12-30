/**
 * The lands played before, in this browser: what the page after a land (after-land.ts) measures "unusual" against. Only the little
 * it needs of each, and it stays in this browser. No sim and no DOM here.
 * why: design/2026-12-30-the-page-after-a-land
 */
const KEY = 'wizard-sim.lands-counted', MOST = 20;

export interface PastSeat { me: boolean; who: string; /** By a spell's name: its casts in fights, and the most it beat at once. Attacks only. */ spells: Record<string, [number, number]> }
export interface PastRun { v: 1; land: string; ticks: number; frozen: number; seats: PastSeat[] }

const isRun = (r: unknown): r is PastRun => {
  const p = r as Partial<PastRun> | null;
  return !!p && p.v === 1 && typeof p.frozen === 'number' && typeof p.ticks === 'number' && Array.isArray(p.seats)
    && p.seats.every((s) => !!s && typeof s.spells === 'object' && s.spells !== null && Object.values(s.spells).every((x) => Array.isArray(x) && x.length === 2 && x.every(Number.isFinite)));
};
/** Oldest first. */
export function pastRuns(): PastRun[] {
  try { const l = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown; return Array.isArray(l) ? l.filter(isRun) : []; } catch { return []; }
}
/** One entry a land: of two stretches on the same one (a reload, a restart) the longer stays. */
export function keepRun(run: PastRun): void {
  const all = pastRuns(), same = all.find((r) => r.land === run.land);
  if (same && same.ticks > run.ticks) return;
  try { localStorage.setItem(KEY, JSON.stringify([...all.filter((r) => r !== same), run].slice(-MOST))); } catch { /* storage blocked: the next page has less to compare with */ }
}
