/**
 * A land from a friend: a journey may go on in one that the page no longer has, and then only those who were there have a copy (land-copies.ts).
 * A page that can't get a land asks the people in its room, the host first, and gets it in parts; a part that is lost on the way is asked for again.
 * Topic "land": want {to, id, at: which parts}, part {id, i, n, d: base64}, no {id}. why: code/2026-12-30-a-friend-sends-the-land
 */
import type { Land } from './lands';
import { fromB64, toB64, type Bus } from './net/bus';
import { isLand } from './scenario-list';
import { unzipped, zipped } from './zip';

/** Bytes in a part (in base64 it still goes in one message, webrtc.ts PART), parts asked for at once, and the most a land has. */
const PART = 8000, AT_ONCE = 12, MOST_PARTS = 1200;
/** What a land may unpack to, bytes. */
const CAP = 80 << 20;
/** ms without a part until those that haven't come are asked for again, and until before the next friend is asked. */
const AGAIN = 700, GIVES_UP = 8000;

interface Company { readonly bus: Bus; readonly host: string; readonly members: readonly { readonly id: string }[] }

const whole = (v: unknown, most: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < most;
export const isLandFile = (v: unknown, id: string): v is Land => { const l = v as { room?: { id?: unknown; markers?: unknown }; kit?: unknown } | null; return typeof l === 'object' && !!l?.room && l.room.id === id && Array.isArray(l.room.markers) && typeof l.kit === 'object' && !!l.kit; };

/** Hands lands out to the people in `room` from now on (`own`: this page's, or null), and gives back how to ask them for one. */
export function sharesLands(room: Company, own: (id: string) => Promise<Land | null>): (id: string) => Promise<Land | null> {
  const { bus } = room, zips = new Map<string, Promise<Uint8Array | null>>(), here = (id: string): boolean => room.members.some((m) => m.id === id);
  const tell = (to: string, m: object): void => { if (bus.tell) bus.tell(to, 'land', m); else bus.emit('land', m); };
  /** What is on its way here: from whom, and its parts. */
  let coming: { id: string; from: string; n: number; parts: Map<number, Uint8Array>; at: number; no: boolean; wake: () => void } | null = null;
  bus.on('land', (raw, from) => {
    const m = raw as { t?: unknown; to?: unknown; id?: unknown; at?: unknown; i?: unknown; n?: unknown; d?: unknown } | null;
    if (!m || typeof m !== 'object' || !here(from) || typeof m.id !== 'string' || !isLand(m.id)) return;
    const id = m.id;
    if (m.t === 'want' && m.to === bus.self && Array.isArray(m.at)) {
      const at = m.at.slice(0, AT_ONCE).filter((i) => whole(i, MOST_PARTS));
      let zip = zips.get(id);
      if (!zip) { zip = own(id).then((l) => l && zipped(l)).catch(() => null); zips.set(id, zip); void zip.then((z) => { if (!z) zips.delete(id); }); }
      void zip.then((z) => {
        if (!z) { tell(from, { t: 'no', id }); return; }
        const n = Math.ceil(z.length / PART);
        for (const i of at) if (i < n) tell(from, { t: 'part', id, i, n, d: toB64(z.subarray(i * PART, (i + 1) * PART)) });
      });
      return;
    }
    if (!coming || coming.id !== id || coming.from !== from) return;
    if (m.t === 'no') { coming.no = true; coming.wake(); return; }
    if (m.t !== 'part' || !whole(m.n, MOST_PARTS + 1) || !whole(m.i, m.n) || typeof m.d !== 'string' || m.d.length > PART * 2 || (coming.n && coming.n !== m.n)) return;
    let d: Uint8Array;
    try { d = fromB64(m.d); } catch { return; }
    coming.n = m.n; coming.at = performance.now();
    coming.parts.set(m.i, d); coming.wake();
  });
  const from = async (peer: string, id: string): Promise<Land | null> => {
    const c = coming = { id, from: peer, n: 0, parts: new Map<number, Uint8Array>(), at: performance.now(), no: false, wake: () => undefined as void };
    while (!c.no && here(peer) && performance.now() - c.at < GIVES_UP) {
      const want: number[] = [];
      for (let i = 0; i < (c.n || AT_ONCE) && want.length < AT_ONCE; i++) if (!c.parts.has(i)) want.push(i);
      if (c.n && !want.length) {
        const all = await new Blob(Array.from({ length: c.n }, (_, i) => c.parts.get(i)!) as BlobPart[]).arrayBuffer(), land = await unzipped(new Uint8Array(all), CAP).catch(() => null);
        return isLandFile(land, id) ? land : null;
      }
      tell(peer, { t: 'want', to: peer, id, at: want });
      // (on a slow line they come one by one: as long as they do, nothing is asked for twice)
      await new Promise<void>((done) => { let t = setTimeout(done, AGAIN); c.wake = () => { clearTimeout(t); if (c.no || (c.n && want.every((i) => i >= c.n || c.parts.has(i)))) done(); else t = setTimeout(done, AGAIN); }; });
    }
    return null;
  };
  let queue: Promise<unknown> = Promise.resolve();
  return (id) => {
    const got = queue.then(async () => {
      const others = room.members.map((m) => m.id).filter((p) => p !== bus.self).sort((a, b) => +(b === room.host) - +(a === room.host));
      for (const p of others) { const l = await from(p, id); if (l) return l; }
      return null;
    }).finally(() => { coming = null; });
    queue = got.catch(() => null);
    return got;
  };
}
