/**
 * Copies of the lands that saved journeys are in (journeys.ts), in this browser: a dealt land's file is gone from the page once a later batch
 * replaces it, and at up to 1.3 MB zipped it is too big for localStorage. Every failure means only that there is no copy.
 */
const DB = 'wizard-sim-lands', STORE = 'lands';

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
  });
}
async function run<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((ok, no) => {
      const t = db.transaction(STORE, mode), r = act(t.objectStore(STORE));
      t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error);
    });
  } finally { db.close(); }
}
/** The copy of land `id`, or null. */
export async function landCopy(id: string): Promise<unknown> {
  try { return (await run<unknown>('readonly', (s) => s.get(id))) ?? null; } catch { return null; }
}
/** Keeps `land` as `id`, and lets go of every copy that isn't one of `wanted`. Says whether it is kept. */
export async function copyLand(id: string, land: unknown, wanted: readonly string[]): Promise<boolean> {
  try {
    for (const k of await run('readonly', (s) => s.getAllKeys())) if (k !== id && !wanted.includes(String(k))) await run('readwrite', (s) => s.delete(k));
    await run('readwrite', (s) => s.put(land, id));
    return true;
  } catch { return false; }
}
