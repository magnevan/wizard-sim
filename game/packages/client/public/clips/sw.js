/**
 * The clips page's worker: shows a clip (clips/<id>/…) from files kept on the device, each fetched once from the repository's
 * `clips` branch and named there by its hash, so whatever two clips share is downloaded once. A clip is a page of its own, build and
 * all (game/scripts/make-recording.mjs --clip). why: code/2026-12-30-recordings-are-replays
 */
const SCOPE = new URL('./', self.location).pathname;
/** Where the clips lie. */
const FROM = 'https://raw.githubusercontent.com/magnevan/wizard-sim/clips/';
const FILES = 'clip-files', LISTS = 'clip-lists', SHELL = 'clips-shell', PAGE = ['./', 'app.webmanifest', 'icon-180.png'];
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg' };

self.addEventListener('install', (e) => e.waitUntil(caches.open(SHELL).then((c) => c.addAll(PAGE)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/** (A full disk keeps nothing, and what came is shown all the same.) */
const keep = (c, url, r) => c.put(url, r.clone()).catch(() => {});

/** The newest there is, or what was kept if nothing comes. */
async function fresh(kept, url, how, came) {
  const c = await caches.open(kept);
  try {
    const r = await fetch(url, { ...how, signal: AbortSignal.timeout(6000) });
    if (r.ok) { await keep(c, url, r); came?.(r.clone()); return r; }
    return (await c.match(url)) ?? r;
  } catch (err) { const was = await c.match(url); if (was) return was; throw err; }
}
/** What never changes: kept once it has come. */
async function once(kept, url) {
  const c = await caches.open(kept), was = await c.match(url);
  if (was) return was;
  const r = await fetch(url);
  if (r.ok) await keep(c, url, r);
  return r;
}
/** Let go of what no clip on the list needs any more. */
async function tidy(list) {
  const lists = await caches.open(LISTS), files = await caches.open(FILES), live = new Set(list.map((c) => `${FROM}clips/${c.id}.json`)), used = new Set();
  for (const q of await lists.keys()) {
    if (!q.url.startsWith(`${FROM}clips/`)) continue;
    if (!live.has(q.url)) await lists.delete(q); else for (const hash of Object.values((await (await lists.match(q)).json()).files)) used.add(`${FROM}files/${hash}`);
  }
  for (const q of await files.keys()) if (!used.has(q.url)) await files.delete(q);
}
const told = (status, text) => new Response(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

async function answer(path, request, after) {
  if (path === 'shares.json') return fresh(LISTS, `${FROM}shares.json`, { cache: 'no-cache' });
  if (path === 'clips.json') return fresh(LISTS, `${FROM}clips.json`, { cache: 'no-cache' }, (r) => after(r.json().then(tidy)));
  const m = /^([a-z0-9-]+)\/(.*)$/.exec(path);
  if (!m) return fresh(SHELL, request.url);
  const list = await once(LISTS, `${FROM}clips/${m[1]}.json`);
  if (!list.ok) return told(list.status, 'This clip is not there.');
  if (m[2] === 'clip.json') return list;   // (what the clip is, for another's page that offers its fights)
  const file = m[2] || 'index.html', hash = (await list.json()).files[file];
  if (!hash) return told(404, 'Not in this clip.');
  const r = await once(FILES, `${FROM}files/${hash}`);
  return r.ok ? new Response(r.body, { headers: { 'content-type': TYPES[file.split('.').pop()] ?? 'application/octet-stream' } }) : told(r.status, 'This part of the clip did not come.');
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;
  e.respondWith(answer(decodeURIComponent(url.pathname.slice(SCOPE.length)), e.request, (p) => e.waitUntil(p.catch(() => {}))).catch(() => told(503, 'No connection, and this is not on your device yet.')));
});
