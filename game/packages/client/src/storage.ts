/** What is kept in this browser between visits, for the modules that read it as they load: a throw there and the game never starts. */
export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The page's localStorage, or null where it is blocked (private windows, sandboxed frames). */
export function storage(): Store | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}
