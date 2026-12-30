/**
 * The models and pictures of a recording come in one file (path -> base64, made by scripts/make-recording.mjs), which three's loaders
 * are given in place of the files' own addresses. The place recordings are shared at refuses a model as a file, and one file can say
 * how much of it has come. why: code/2026-12-30-recordings-are-replays
 */
import { DefaultLoadingManager } from 'three';

const pack = new Map<string, Blob>(), urls = new Map<string, string>();
/** An address as a pack has it. */
const pathOf = (url: string): string => { const u = new URL(url, location.href), dir = new URL('.', location.href); return u.href.startsWith(dir.href) ? decodeURIComponent(u.href.slice(dir.href.length)) : ''; };
const inside = (url: string): boolean => /^(blob|data):/.test(url);
let given = false;

/** Fetch a pack of `size` bytes and hand what is in it to the loaders from here on. `told`: MB come, share come. */
export async function unpack(file: string, size: number, told: (mb: string, k: number) => void): Promise<void> {
  const r = await fetch(file);
  if (!r.ok) throw new Error(`its models didn't come (${r.status})`);
  const parts: Uint8Array<ArrayBuffer>[] = []; let got = 0;
  for (const reader = r.body!.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    told(`${(got / 1e6).toFixed(1)} of ${(size / 1e6).toFixed(1)} MB`, Math.min(1, got / size));
  }
  for (const [path, b64] of Object.entries(JSON.parse(await new Blob(parts).text()) as Record<string, string>)) { pack.set(path, new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))])); urls.delete(path); }
  if (given) return;
  given = true;
  DefaultLoadingManager.setURLModifier((url) => {
    if (inside(url)) return url;
    const path = pathOf(url), b = pack.get(path);
    if (!b) return url;
    if (!urls.has(path)) urls.set(path, URL.createObjectURL(b));
    return urls.get(path)!;
  });
  // (a packed model's shared pictures are fetched ahead by their address: world/gltf.ts)
  const real = window.fetch.bind(window);
  window.fetch = (what, how) => { const b = typeof what === 'string' && !inside(what) ? pack.get(pathOf(what)) : undefined; return b ? Promise.resolve(new Response(b)) : real(what, how); };
}
