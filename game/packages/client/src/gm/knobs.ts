/**
 * The game's numbers (sim tuning.ts) as the game master reads and sets them: what differs from the game's own, a search with the
 * Tune panel's own words for each (tune/notes.ts), and `set` read into a value. Who sets it, and for whom, is link.ts's.
 */
import { findTunable, tunables, type Tunable } from '@wizard-sim/sim';
import { lentOf } from '../tune-io';
import { noteOf } from '../tune/notes';
import { NOT_IN_USE, idle, type Uses } from '../tune/reach';

type Tuning = Readonly<Record<string, number>>;
export interface KnobMove { id: string; value: number; says: string }

/** Lines a list has at most. */
const MOST = 25;
const num = (v: number): string => `${Math.round(v * 1e4) / 1e4}`;
/** The group and the label, as the Tune panel has them. */
export const knobName = (t: Tunable): string => `${t.group}, ${t.label}`;
/** The value `map` gives knob t. */
const valueIn = (map: Tuning, t: Tunable): number => map[t.id] ?? t.def;
const list = (lines: string[], more: string): string => [...lines.slice(0, MOST), ...(lines.length > MOST ? [`and ${lines.length - MOST} more${more}`] : [])].join('\n');

function line(t: Tunable, uses: Uses): string {
  const note = noteOf(t.id), off = note && idle(note.reach, uses), lent = lentOf(t.id), v = t.get();
  const by = lent ? `, set by you, they had ${num(lent.was)}` : v !== t.def ? ', set by the players' : '';
  const when = note?.when === 'spawn' ? ' For those who come from then on.' : note?.when === 'room' ? ' From the next land on.' : '';
  return `- ${t.id} ${num(v)} (${v === t.def ? '' : `usually ${num(t.def)}, `}${num(t.min)} to ${num(t.max)}${by}): ${note?.text ?? knobName(t)}${when}${off ? ` Does nothing here: ${NOT_IN_USE[off]}.` : ''}`;
}

/** What is not as the game has it, for the look. */
export function changedText(uses: Uses): string {
  const all = tunables().filter((t) => t.get() !== t.def);
  return all.length ? `Values that are not the game's own:\n${list(all.map((t) => line(t, uses)), ': knobs lists them by name')}` : 'Values: all the game\'s own';
}

/** The knobs all of `words` are about; one knob's own id brings those it works with. Without words: what is changed, and the groups there are. */
export function knobsText(words: readonly string[], uses: Uses): string {
  const asked = words.join(' ').toLowerCase().split(/\s+/).filter(Boolean), one = asked.length === 1 ? findTunable(words.join('').trim()) : undefined;
  if (!asked.length) {
    const changed = tunables().filter((t) => t.get() !== t.def).map((t) => `- ${t.id} ${num(t.get())} (usually ${num(t.def)})`);
    return `${changed.length ? `Changed:\n${changed.join('\n')}` : 'Nothing is changed.'}\nGroups (knobs <words> searches names and what they do): ${[...new Set(tunables().map((t) => t.group))].join('; ')}`;
  }
  if (one) return [line(one, uses), ...(noteOf(one.id)?.works.length ? ['Works with:', ...noteOf(one.id)!.works.flatMap((id) => { const t = findTunable(id); return t ? [line(t, uses)] : []; })] : [])].join('\n');
  const found = tunables().filter((t) => { const s = `${t.id} ${t.group} ${t.label} ${noteOf(t.id)?.text ?? ''}`.toLowerCase(); return asked.every((x) => s.includes(x)); });
  // (those named so before those that only mention it)
  const named = (t: Tunable): number => (asked.every((x) => `${t.id} ${t.group}`.toLowerCase().includes(x)) ? 0 : 1);
  return found.length ? list(found.sort((a, b) => named(a) - named(b)).map((t) => line(t, uses)), ': use more words') : `No knob is about "${asked.join(' ')}". Try fewer words, or knobs alone for the groups.`;
}

export const SET_HELP = 'set <knob> <value, usual or back>   one of the game\'s own numbers, at once and for every player; usual: the game\'s own; back: what the players had. knobs <words> finds them';

/** `set`'s words against the tuning `map`, or what is wrong with them. */
export function readKnob([id = '', to = '']: readonly string[], map: Tuning, uses: Uses): KnobMove | string {
  const t = findTunable(id);
  if (!t) return `No knob called ${id || '(nothing)'}. ${SET_HELP}`;
  const note = noteOf(id), off = note && idle(note.reach, uses), was = valueIn(map, t), lent = lentOf(id);
  if (to === 'back' && !lent) return 'You have not changed that one.';
  const value = to === 'usual' ? t.def : to === 'back' ? lent!.was : /^(\d+\.?\d*|\.\d+)$/.test(to) ? Number(to) : NaN;
  // (what the players set in F2 may be outside the slider's range, and back must reach it)
  if (Number.isNaN(value) || (to !== 'back' && (value < t.min || value > t.max))) return `set ${id} <value>: ${num(t.min)} to ${num(t.max)}, usual or back. It is ${num(was)}.`;
  if (off && to !== 'back') return `${id} does nothing here: ${NOT_IN_USE[off]}.`;
  if (value === was) return `${id} is ${num(was)} already.`;
  return { id, value, says: `${knobName(t)}: ${num(was)} to ${num(value)}` };
}

/** `map` with knob `id` at `value`. */
export function withKnob(map: Tuning, id: string, value: number): Record<string, number> {
  const out = { ...map };
  if (value === findTunable(id)?.def) delete out[id]; else out[id] = value;
  return out;
}

/** What changed from one tuning to another, in words, or null. */
export function changesText(from: Tuning, to: Tuning): string | null {
  const all = tunables().filter((t) => valueIn(from, t) !== valueIn(to, t)).map((t) => `${knobName(t)}: ${num(valueIn(from, t))} to ${num(valueIn(to, t))}`);
  return all.length ? all.slice(0, 8).join('; ') + (all.length > 8 ? `; and ${all.length - 8} more` : '') : null;
}
