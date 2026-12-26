import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Just enough of a page for boot-fail.ts: the texts it puts up, a reload count and a tab's storage. */
function fakePage(store: Map<string, string> | null, search = '') {
  const texts: string[] = [], reload = vi.fn();
  vi.stubGlobal('window', {});
  const el = () => ({
    className: '', type: '', set textContent(t: string) { texts.push(t); },
    setAttribute() {}, append() {}, addEventListener() {},
  });
  vi.stubGlobal('document', { createElement: el, head: el(), body: el() });
  vi.stubGlobal('location', { reload, search });
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => { if (!store) throw new Error('blocked'); return store.get(k) ?? null; },
    setItem: (k: string, v: string) => store?.set(k, v),
    removeItem: (k: string) => store?.delete(k),
  });
  return { texts, reload };
}

/** A page load: the module afresh, as after a reload. */
async function load() { vi.resetModules(); return import('../src/boot-fail'); }

describe('a load that fails', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('reloads once, then says so with a button', async () => {
    const store = new Map<string, string>();
    const first = fakePage(store);
    (await load()).loadFailed(new TypeError('Failed to fetch'));
    vi.runAllTimers();
    expect(first.reload).toHaveBeenCalledOnce();
    const second = fakePage(store);
    (await load()).loadFailed(new TypeError('Failed to fetch'));
    vi.runAllTimers();
    expect(second.reload).not.toHaveBeenCalled();
    expect(second.texts).toContain('Try again');
  });

  it('reloads by itself again after a load that got through', async () => {
    const store = new Map<string, string>();
    fakePage(store);
    (await load()).loadFailed('x');
    vi.runAllTimers();
    (await load()).loaded();
    const next = fakePage(store);
    (await load()).loadFailed('x');
    vi.runAllTimers();
    expect(next.reload).toHaveBeenCalledOnce();
  });

  it('never reloads in the middle of a game, nor without storage', async () => {
    const game = fakePage(new Map());
    (await load()).loadFailed('x', true);
    const bare = fakePage(null);
    (await load()).loadFailed('x');
    vi.runAllTimers();
    expect(game.reload).not.toHaveBeenCalled();
    expect(bare.reload).not.toHaveBeenCalled();
    expect(bare.texts).toContain('Try again');
    expect(game.texts).toContain('Close');
  });

  it("leaves a script's page unreloaded, and tells the script", async () => {
    const shot = fakePage(new Map(), '?shot=yard');
    (await load()).loadFailed('x');
    vi.runAllTimers();
    expect(shot.reload).not.toHaveBeenCalled();
    expect((window as unknown as { __error: string }).__error).toBe('x');
  });
});
