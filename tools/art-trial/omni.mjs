// usage: node tools/art-trial/omni.mjs --image in.jpg --prompt "..." --out name [--model gemini-omni-1.2-flash] [--seconds 3..15] [--res 360p|720p|1080p] [--aspect 16:9|9:16]
//
// Image-to-video with a Gemini Omni model (the Interactions API, POST /v1beta/interactions) on the paid Gemini key, the same
// key and log as gemini.mjs. Every call is logged to out/gemini-calls.jsonl, and a run refuses past MAX_PER_DAY video
// calls (shared with veo.mjs). Saves every video or image part it gets back, and prints any text. The key comes from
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
  for (const r of [ROOT, resolve(ROOT, '../../..')]) {
    const f = join(r, '.secrets', 'gemini.key');
    if (existsSync(f)) return readFileSync(f, 'utf8').trim();
  }
  console.error('No key: put it in .secrets/gemini.key (one line), or set GEMINI_API_KEY.'); process.exit(2);
}

const image = arg('image'), prompt = arg('prompt'), out = arg('out');
if (!image || !prompt || !out) { console.error('need --image, --prompt and --out'); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const today = new Date().toISOString().slice(0, 10);
const used = existsSync(LOG) ? readFileSync(LOG, 'utf8').split('\n').filter((l) => l.includes(today) && l.includes('"kind":"video"')).length : 0;
if (used >= MAX_PER_DAY) { console.error(`refusing: ${used} video calls today (MAX_PER_DAY ${MAX_PER_DAY})`); process.exit(3); }

const model = arg('model') ?? 'gemini-omni-1.2-flash';
const mime = extname(image).toLowerCase() === '.png' ? 'image/png' : 'image/jpeg';
const body = {
  model,
  input: [{ type: 'image', data: readFileSync(image).toString('base64'), mime_type: mime }, { type: 'text', text: prompt }],
  response_format: { type: 'video', aspect_ratio: arg('aspect') ?? '16:9', resolution: arg('res') ?? '720p', duration: (arg('seconds') ?? '4') + 's' },
  store: false,
};
appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), kind: 'video', model, out, prompt, format: body.response_format }) + '\n');
const res = await fetch(`${API}/interactions`, { method: 'POST', headers: { 'x-goog-api-key': key(), 'content-type': 'application/json' }, body: JSON.stringify(body) });
const text = await res.text();
if (!res.ok) { console.error(`HTTP ${res.status}: ${text.slice(0, 1200)}`); process.exit(1); }
const j = JSON.parse(text);
appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), kind: 'video-usage', model, out, usage: j.usage ?? j.usageMetadata }) + '\n');
// REST returns the video inline in steps[].content[] (type video, base64 data)
const parts = (j.steps ?? []).flatMap((st) => st.content ?? []);
let n = 0;
for (const p of parts) {
  if (p.text) console.log('text:', p.text.slice(0, 600));
  const d = p.data ? { data: p.data, mimeType: p.mime_type ?? '' } : null;
  if (d?.data) {
    const ext = /video\/mp4/.test(d.mimeType) ? '.mp4' : /webm/.test(d.mimeType) ? '.webm' : /png/.test(d.mimeType) ? '.png' : /jpe?g/.test(d.mimeType) ? '.jpg' : '.bin';
    const f = join(OUT, `${out}${n ? '-' + n : ''}${ext}`);
    writeFileSync(f, Buffer.from(d.data, 'base64')); console.log('->', f, d.mimeType); n++;
  }
}
console.log('usage:', JSON.stringify(j.usage ?? j.usageMetadata));
if (!n) console.error('no media in the response:', text.slice(0, 800));
