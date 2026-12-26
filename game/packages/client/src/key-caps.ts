/**
 * A prompt's keys, taken in at a glance in the middle of a fight (why: design/2026-11-12-key-prompts-as-pictures): which there
 * are, and when each is shown pressed. The presses play in order, over and over; one to hold stays down while a bar under it
 * fills. prompt-panel.ts draws them.
 */
export type Key = 'fire' | 'water' | 'cold' | 'lightning' | 'earth' | 'life' | 'shield' | 'sigil' | 'arcane' | 'shift' | 'space' | 'rmb' | 'lmb' | 'x' | 'c' | 'circle' | 'you';
export type Token = { key: Key; hold?: boolean } | 'then' | 'plus';

/** Seconds each press is shown for: a tap, and a hold. And a rest before it starts over. */
const TAP = 0.42, HOLD = 1.1, REST = 0.7;

/** Each key's press: keys joined by a plus are one press (together); every other key is a press of its own, in order. */
export function groupsOf(row: readonly Token[]): number[] {
  const g: number[] = [];
  let n = -1, joined = false;
  for (const tok of row) {
    if (tok === 'plus') { joined = true; continue; }
    if (tok === 'then') { joined = false; continue; }
    if (!joined || n < 0) n++;
    g.push(n); joined = false;
  }
  return g;
}

/** Which press is showing at time t, and how far into it (0..1); a press with a key to hold lasts longer. */
export function pressAt(row: readonly Token[], t: number): { group: number; k: number } {
  const keys = row.filter((tok): tok is { key: Key; hold?: boolean } => typeof tok === 'object'), gs = groupsOf(row);
  const len: number[] = [];
  keys.forEach((k, i) => { len[gs[i]] = Math.max(len[gs[i]] ?? 0, k.hold ? HOLD : TAP); });
  const total = len.reduce((a, b) => a + b, 0) + REST;
  let u = ((t % total) + total) % total;
  for (let i = 0; i < len.length; i++) { if (u < len[i]) return { group: i, k: u / len[i] }; u -= len[i]; }
  return { group: -1, k: 0 };
}

/** How brightly a possession circle beats at t (s), 0..1: a quick swell and a slow fall. The prompt's and the ground's are the same. */
export const circleBeat = (t: number): number => { const u = (((t / 1.3) % 1) + 1) % 1; return u < 0.25 ? Math.sin((u / 0.25) * Math.PI / 2) : (1 - (u - 0.25) / 0.75) ** 1.6; };
