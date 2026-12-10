// usage: node tools/art-trial/veo.mjs --models
//        node tools/art-trial/veo.mjs --image in.png --prompt "..." --out name [--model id] [--seconds 4..8] [--aspect 16:9]
//
// Image-to-video with a Veo model on the paid Gemini key (the same key and log as gemini.mjs). Every generation is
// logged to out/gemini-calls.jsonl; a run refuses past MAX_PER_DAY video calls. --models is free. The key comes from
// GEMINI_API_KEY or .secrets/gemini.key (the main checkout's, also from a worktree); it is never printed or logged.
import { readFileSync, writeFileSync, mkdirSync, appendFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const OUT = join(HERE, 'out');
const LOG = join(OUT, 'gemini-calls.jsonl');
const MAX_PER_DAY = 3;
const API = 'https://generativelanguage.googleapis.com/v1beta';

const arg = (name) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : undefined; };

function key() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  // a worktree lives at <main>/.claude/worktrees/<name>: fall back to the main checkout's .secrets
  for (const r of [ROOT, resolve(ROOT, '../../..')]) {
    const f = join(r, '.secrets', 'gemini.key');
    if (existsSync(f)) return readFileSync(f, 'utf8').trim();
  }
  console.error('No key: put it in .secrets/gemini.key (one line), or set GEMINI_API_KEY.'); process.exit(2);
}

async function call(path, body) {
  const res = await fetch(`${API}/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-goog-api-key': key(), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 800)}`);
  return JSON.parse(text);
}

if (process.argv.includes('--models')) {
  let page = '', n = 0;
  do {
    const r = await call('models?pageSize=1000' + (page ? '&pageToken=' + page : ''));
    for (const m of r.models ?? []) { n++; if (/veo|video/i.test(m.name)) console.log(m.name, (m.supportedGenerationMethods ?? []).join(',')); }
    page = r.nextPageToken;
  } while (page);
  console.log(`(${n} models in all)`);
  process.exit(0);
}

const image = arg('image'), prompt = arg('prompt'), out = arg('out');
if (!image || !prompt || !out) { console.error('need --image, --prompt and --out'); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const today = new Date().toISOString().slice(0, 10);
const used = existsSync(LOG) ? readFileSync(LOG, 'utf8').split('\n').filter((l) => l.includes(today) && l.includes('"kind":"video"')).length : 0;
if (used >= MAX_PER_DAY) { console.error(`refusing: ${used} video calls today (MAX_PER_DAY ${MAX_PER_DAY})`); process.exit(3); }

const model = arg('model') ?? 'veo-3.0-fast-generate-001';
const mime = extname(image).toLowerCase() === '.png' ? 'image/png' : 'image/jpeg';
const params = { aspectRatio: arg('aspect') ?? '16:9' };
if (arg('seconds')) params.durationSeconds = Number(arg('seconds'));
const body = { instances: [{ prompt, image: { bytesBase64Encoded: readFileSync(image).toString('base64'), mimeType: mime } }], parameters: params };
appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), kind: 'video', model, out, prompt, params }) + '\n');
let op = await call(`models/${model}:predictLongRunning`, body);
console.log('started', op.name);
while (!op.done) { await new Promise((r) => setTimeout(r, 10000)); op = await call(op.name); process.stdout.write('.'); }
console.log();
if (op.error) { console.error('failed:', JSON.stringify(op.error)); process.exit(1); }
const samples = op.response?.generateVideoResponse?.generatedSamples ?? op.response?.generatedVideos ?? [];
let n = 0;
for (const s of samples) {
  const uri = s.video?.uri;
  if (!uri) continue;
  const res = await fetch(uri, { headers: { 'x-goog-api-key': key() }, redirect: 'follow' });
  if (!res.ok) { console.error('download failed', res.status); continue; }
  const f = join(OUT, `${out}${n ? '-' + n : ''}.mp4`);
  writeFileSync(f, Buffer.from(await res.arrayBuffer()));
  console.log('->', f); n++;
}
if (!n) { console.error('no video in the response:', JSON.stringify(op.response).slice(0, 600)); process.exit(1); }
