/**
 * The effects' painted textures, loading. Each effect file starts its loads as it is imported and hands them in here;
 * the game (main3d.ts boot) and the cast lab wait for them all before making the effects, which read the textures
 * when they're made. They used to be awaited at each file's top level, which made the page's module graph wait for
 * each file's downloads in turn, before any game code ran: a slow connection showed a blank page for minutes, the
 * downloads one after another. why: code/2026-12-21-fx-textures-in-parallel
 */
const pending: Promise<unknown>[] = [];

/** An effect file's texture loads, started. */
export function fxTexLoad(p: Promise<unknown>): void { pending.push(p); }

/** Every texture load handed in so far, done (failures are each file's own: drawn without it). */
export function fxTexReady(): Promise<void> { return Promise.all(pending).then(() => {}); }
