/**
 * The F7 panel's Spots tab: "Pin this spot" keeps what the profiler says where you stand (the time split, the census
 * by category, and any costs measured there), so spots compare side by side: two places on the route, or one place
 * before and after a change (pin on main, switch branch, reload, stand in the same place, pin again). Pins are kept in
 * the browser (localStorage) so they survive a reload, and export as JSON. One column a pin; one pin is the baseline,
 * and the others show their difference from it. why: code/2026-12-17-profiler-spots-and-budgets
 */
import { CATEGORIES, type Category, type DrawCategory, type DrawRow, type Census } from './census';
import type { CostResult } from './cost-measure';

/** One pinned spot. */
export interface Spot {
  id: number;
  label: string;
  /** When pinned (ISO) and the build it was pinned on. */
  made: string;
  build: string;
  room: string;
  /** Where the party stood (sim u). */
  at: [number, number];
  /** The frames the split was averaged over. */
  frames: number;
  /** Mean CPU ms a frame by part (the F7 graph's stacks), and the frame's work. */
  split: Record<string, number>;
  /** Mean GPU ms a frame by timed pass (empty: no timer queries). */
  gpu: Record<string, number>;
  /** The census by category: nodes walked, matrices, and one frame's draws. */
  census: Partial<Record<DrawCategory, { walked: number; updated: number; calls: number; tris: number }>>;
  /** Costs measured at the spot (Measure cost), by target key (cost-measure.ts targetKey): ms on minus off. */
  costs: Record<string, { cpu: number; cpuPm: number; gpu: number | null; calls: number; tris: number }>;
}

export const STORE_KEY = 'wizardSim.spots';
/** The most pins kept; the oldest go first. */
export const MAX_SPOTS = 40;

/** What a pin is made of: the panel gathers it, `makeSpot` shapes it. */
export interface SpotInput {
  label: string; build: string; room: string; at: [number, number];
  frames: number; split: Record<string, number>; gpu: Record<string, number>;
  nodes: Census; draws: Record<DrawCategory, DrawRow> | null;
  costs: ReadonlyMap<string, CostResult | string>;
}

const r2 = (v: number) => Math.round(v * 100) / 100;

export function makeSpot(id: number, s: SpotInput, now = new Date()): Spot {
  const census: Spot['census'] = {};
  for (const k of [...CATEGORIES, 'passes'] as DrawCategory[]) {
    const n = k === 'passes' ? { walked: 0, updated: 0 } : s.nodes.by[k as Category];
    const d = s.draws?.[k] ?? { calls: 0, tris: 0 };
    if (n.walked || n.updated || d.calls) census[k] = { walked: n.walked, updated: n.updated, calls: d.calls, tris: d.tris };
  }
  const costs: Spot['costs'] = {};
  for (const [key, r] of s.costs) if (typeof r === 'object') costs[key] = { cpu: r2(r.cpu.mean), cpuPm: r2(r.cpu.pm), gpu: r.gpu ? r2(r.gpu.mean) : null, calls: r.calls, tris: r.tris };
  const round = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, r2(v)]));
  return {
    id, label: s.label || `spot ${id}`, made: now.toISOString(), build: s.build, room: s.room,
    at: [Math.round(s.at[0] * 10) / 10, Math.round(s.at[1] * 10) / 10], frames: s.frames, split: round(s.split), gpu: round(s.gpu), census, costs,
  };
}

/** The pins kept in the browser (none if there is no storage or it holds nonsense). */
export function loadSpots(store: Pick<Storage, 'getItem'> | null = globalThis.localStorage ?? null): Spot[] {
  try {
    const v = JSON.parse(store?.getItem(STORE_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((s) => s && typeof s.id === 'number' && s.split && s.census) : [];
  } catch { return []; }
}

export function saveSpots(spots: readonly Spot[], store: Pick<Storage, 'setItem'> | null = globalThis.localStorage ?? null): void {
  try { store?.setItem(STORE_KEY, JSON.stringify(spots.slice(-MAX_SPOTS))); } catch { /* full or private: kept for this page only */ }
}

/** A row of the comparison: a label and one value a pin (null: the pin has none). */
export interface CompareRow { group: string; label: string; values: (number | null)[]; unit: 'ms' | 'n' }

/**
 * The rows to compare: the frame and each part, the GPU passes, each category's census (nodes, calls, tris) and each
 * cost measured at any of the pins. Rows all zero or missing in every pin are left out.
 */
export function compareRows(spots: readonly Spot[]): CompareRow[] {
  const rows: CompareRow[] = [];
  const keys = (f: (s: Spot) => Record<string, unknown>) => [...new Set(spots.flatMap((s) => Object.keys(f(s))))];
  const add = (group: string, label: string, unit: CompareRow['unit'], get: (s: Spot) => number | null | undefined) => {
    const values = spots.map((s) => { const v = get(s); return v === undefined || v === null || Number.isNaN(v) ? null : v; });
    if (values.some((v) => v)) rows.push({ group, label, values, unit });
  };
  for (const k of keys((s) => s.split)) add('CPU ms', k, 'ms', (s) => s.split[k]);
  for (const k of keys((s) => s.gpu)) add('GPU ms', k, 'ms', (s) => s.gpu[k]);
  const cats = keys((s) => s.census);
  for (const [field, group] of [['walked', 'nodes'], ['calls', 'calls'], ['tris', 'tris']] as const)
    for (const k of cats) add(group, k, 'n', (s) => s.census[k as DrawCategory]?.[field] ?? 0);
  for (const k of keys((s) => s.costs)) {
    add('cost CPU ms', k.replace(/^(cat|pass):/, ''), 'ms', (s) => s.costs[k]?.cpu);
    add('cost GPU ms', k.replace(/^(cat|pass):/, ''), 'ms', (s) => s.costs[k]?.gpu);
  }
  return rows;
}

/** A value against the baseline's, as the table shows it: the value, or its difference from the baseline's. */
export function cellText(v: number | null, base: number | null, unit: CompareRow['unit'], isBase: boolean): string {
  if (v === null) return '-';
  const f = (x: number) => (unit === 'ms' ? x.toFixed(2) : Math.abs(x) >= 1e6 ? `${(x / 1e6).toFixed(2)}M` : Math.abs(x) >= 1e4 ? `${(x / 1e3).toFixed(1)}k` : String(Math.round(x)));
  if (isBase || base === null) return f(v);
  const d = v - base;
  return d === 0 ? '=' : `${d > 0 ? '+' : '−'}${f(Math.abs(d))}`;
}
