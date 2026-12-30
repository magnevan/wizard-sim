/** Which clips stay on the clips branch (scripts/clips-rules.mjs). */
import { describe, expect, it } from 'vitest';
import { goes, sorted } from '../../../scripts/clips-rules.mjs';

const now = Date.parse('2027-03-01T00:00:00Z'), ago = (days: number): string => new Date(now - days * 864e5).toISOString();
const clip = (id: string, days: number, files: string[], keep = false) => ({ id, made: ago(days), files: Object.fromEntries(files.map((f) => [f, f])), ...(keep ? { keep } : {}) });
const ids = (clips: { id: string }[]): string => clips.map((c) => c.id).join(' ');

describe('the clips branch', () => {
  it('lets a clip go after 30 days unless it is kept, newest first', () => {
    const { stay, gone } = sorted([clip('old', 31, ['a']), clip('kept', 90, ['b'], true), clip('week', 7, ['a']), clip('new', 0, ['c'])], () => 1e6, now);
    expect([ids(stay), ids(gone)]).toEqual(['new week kept', 'old']);
    expect(goes(clip('kept', 90, [], true))).toBe(null);
  });
  it('over its size lets the oldest go that is not kept, counting a shared file once', () => {
    const all = [clip('a', 5, ['shared', 'a']), clip('b', 4, ['shared', 'b']), clip('c', 3, ['shared', 'c']), clip('k', 20, ['shared', 'k'], true)];
    expect(ids(sorted(all, () => 40e6, now).stay)).toBe('c b a k');
    expect(ids(sorted(all, () => 45e6, now).stay)).toBe('c b k');
  });
  it('keeps the newest whatever its size', () => {
    expect(ids(sorted([clip('big', 0, ['x']), clip('small', 1, ['y'])], (h: string) => (h === 'x' ? 300e6 : 1), now).stay)).toBe('big');
  });
});
