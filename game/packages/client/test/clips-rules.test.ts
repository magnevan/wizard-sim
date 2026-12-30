/** Which clips stay on the clips branch (scripts/clips-rules.mjs). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fightsOf, goes, linkOf, sharesLeft, sorted } from '../../../scripts/clips-rules.mjs';
import { picked, readLink } from '../src/recording/picked';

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

describe('a link that picks fights', () => {
  const clips = [{ id: '1-a', links: 1, fights: ['A1', 'A2'] }, { id: '2-b', links: 1, fights: ['B1', 'B2', 'B3'] }], own = ['A1', 'A2'].map((title, i) => ({ title, file: `${i + 1}.json` }));
  const open = async (hash: string, came = true): Promise<string> => {
    vi.stubGlobal('fetch', async () => ({ ok: came, json: async () => clips[1] }));
    return (await picked(own, { pathname: '/clips/1-a/', hash } as Location)).map((p) => `${p.on ? '*' : ''}${p.title}${p.here ? '' : '>'}`).join(' ');
  };
  afterEach(() => { vi.unstubAllGlobals(); });

  it('names a whole clip by the clip alone and reads back as it was made', () => {
    const link = linkOf(fightsOf(['2-b.3', '1-a', '2-b.1'], clips), clips);
    expect(link).toBe('2-b.3,1-a,2-b.1');
    expect(readLink(`#${link}@1-a.2`)).toEqual({ of: [{ clip: '2-b', n: 3 }, { clip: '1-a', n: 0 }, { clip: '2-b', n: 1 }], at: '1-a.2' });
    expect(() => fightsOf(['1-a.3'], clips)).toThrow('has 2 fights');
    const old = [clips[0], { id: '0-old', fights: ['O1', 'O2'] }];
    expect(() => fightsOf(['0-old.2'], old)).toThrow('make it again');
    expect(linkOf(fightsOf(['0-old'], old), old)).toBe('0-old');
    expect(readLink('#<b>')).toBe(null);
  });
  it('offers those fights, of another clip too, and begins with one of this page', async () => {
    expect(await open('#1-a.2,2-b.3')).toBe('*A2 B3>');
    expect(await open('#2-b,1-a@1-a.2')).toBe('B1> B2> B3> A1 *A2');
    expect(await open('#1-a.2,2-b.3', false)).toBe('*A2');
  });
  it('without a link, or with one to elsewhere, offers all of this page', async () => {
    expect(await open('')).toBe('A1 A2');
    expect(await open('#2-b')).toBe('A1 A2');
  });
  it('leaves a shared list what is still there, and goes with its last clip', () => {
    const shares = [{ id: 's-1', title: 'both', made: '2027-01-01', of: [['1-a', 1], ['2-b', 2]] }, { id: 's-2', title: 'one', made: '2027-01-02', of: [['1-a', 1]] }];
    expect(sharesLeft(shares, [clips[1]]).map((s) => [s.id, s.link])).toEqual([['s-1', '2-b.2']]);
    expect(sharesLeft(shares, clips).map((s) => s.id)).toEqual(['s-2', 's-1']);
  });
});
