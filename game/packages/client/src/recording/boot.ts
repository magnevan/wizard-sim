/**
 * A recording's way in: its models and pictures come in one file, pack.json (path -> base64, made by scripts/make-recording.mjs), which
 * three's loaders are given in place of the files' own addresses. The place recordings are shared at refuses a model as a file, and one
 * file can say how much of it has come. Without `data-pack` (its size) on the page, each file is asked for by itself.
 * why: code/2026-12-30-recordings-are-replays
 */
import { DefaultLoadingManager } from 'three';

const size = Number(document.documentElement.dataset.pack), wait = document.getElementById('wait')!, told = document.getElementById('told')!;
/** An address as pack.json has it. */
const pathOf = (url: string): string => { const u = new URL(url, location.href), dir = new URL('.', location.href); return u.href.startsWith(dir.href) ? decodeURIComponent(u.href.slice(dir.href.length)) : ''; };

async function unpack(): Promise<void> {
  const r = await fetch('pack.json');
  if (!r.ok) throw new Error(`its models didn't come (${r.status})`);
  const parts: Uint8Array<ArrayBuffer>[] = []; let got = 0;
  for (const reader = r.body!.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    told.textContent = `Loading ${(got / 1e6).toFixed(1)} of ${(size / 1e6).toFixed(1)} MB`; wait.style.setProperty('--k', String(Math.min(1, got / size) * 0.4));
  }
  const pack = new Map<string, Blob>();
  for (const [path, b64] of Object.entries(JSON.parse(await new Blob(parts).text()) as Record<string, string>)) pack.set(path, new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]));
  const urls = new Map<string, string>(), real = window.fetch.bind(window);
  DefaultLoadingManager.setURLModifier((url) => {
    if (/^(blob|data):/.test(url)) return url;
    const path = pathOf(url), b = pack.get(path);
    if (!b) return url;
    if (!urls.has(path)) urls.set(path, URL.createObjectURL(b));
    return urls.get(path)!;
  });
  // (a packed model's shared pictures are fetched ahead by their address: world/gltf.ts)
  window.fetch = (what, how) => { const b = typeof what === 'string' && !/^(blob|data):/.test(what) ? pack.get(pathOf(what)) : undefined; return b ? Promise.resolve(new Response(b)) : real(what, how); };
}

(size ? unpack() : Promise.resolve()).then(() => import('./main')).catch((e: unknown) => { console.error(e); told.textContent = `This recording couldn't be shown: ${e instanceof Error ? e.message : String(e)}`; });
