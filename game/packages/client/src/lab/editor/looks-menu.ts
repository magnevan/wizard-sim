/** The Style menu the map editor and its building mode share: every look (tools/kit/looks) by name, over what a building wears without one. */
import { lookNames } from '../../world/building/looks';

const ATTR: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ATTR[c]);
/** A look's name as people say it: old-wood is "old wood". */
export const lookTitle = (n: string): string => n.replace(/-/g, ' ');

/**
 * The menu's <option>s, `now` chosen. `own`: the look the building's file carries itself, which stands when none is
 * chosen here. A chosen look with no file stays in the list and says so, rather than the menu showing another.
 */
export function lookOptions(now?: string, own?: string): string {
  const names = lookNames(), all = now && !names.includes(now) ? [...names, now] : names;
  return `<option value="">${own ? `its own (${esc(lookTitle(own))})` : 'the academy'}</option>${all.map((n) => `<option value="${esc(n)}"${n === now ? ' selected' : ''}>${esc(lookTitle(n))}${names.includes(n) ? '' : ' (no such style)'}</option>`).join('')}`;
}
