// Stops a Meshy model of a building before it is asked for, since every model costs credits. Claude Code runs this before
// each shell, browser and Meshy tool call (.claude/settings.json); it exits 2, with the reason, to refuse one.
// Whoever hands Meshy a picture says what it shows, "Shows: <what>.", and a building is refused:
// - in Chrome, both in the script that attaches the picture and in the message that asks for the model;
// - for the hosted Meshy tools, by `node tools/meshy/guard.mjs --shows "<what>"` just before (good for one call, 10 minutes);
// - straight calls to Meshy's API that make a model are refused: meshy.py asks for the same thing with --of.
// why: design/2026-12-26-buildings-from-the-building-system
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORDS = fileURLToPath(new URL('../kit/big_models.py', import.meta.url));
const SAID = join(tmpdir(), 'meshy-shows.txt');
export const HOW = 'Buildings are made with the building system, not Meshy: tools/map-editor/README.md, "Buildings". Nothing was sent and nothing was spent.';

/** The first building among these names and descriptions, or null. */
export function building(texts) {
  for (const py of ['python3', 'python']) {
    const r = spawnSync(py, [WORDS, '--word', ...texts], { encoding: 'utf8' });
    const lines = r.status === 0 ? r.stdout.trim().split(/\r?\n/) : [];
    if (lines.length === texts.length) return lines.find((l) => l !== '-') ?? null;
  }
  return 'unknown: Python did not run, so this could not be checked';
}

const strings = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
const shown = (text) => [...text.matchAll(/\bshows:\s*([^.\n"'`]+)/gi)].map((m) => m[1].trim()).filter(Boolean);
const pictures = (text) => [...text.matchAll(/([\w-]+)\.(?:png|jpe?g|webp)\b/gi)].map((m) => m[1]);
const ATTACHES = /DataTransfer|\.files\s*=/;
const ASKS = /\b(image|text|picture)[- ]to[- ]3d\b|\b3d[- ]model|\bmeshy[- ]?\d/i;
const VERB = /\b(make|makes|run|create|generate|build|turn|do)\b/i;

/** Why this tool call is refused, or null. `said` is what --shows was last given. */
export function refuse(tool, input, said = null, isBuilding = building) {
  const no = (texts) => { const w = texts.length ? isBuilding(texts) : null; return w && `"${w}" is a building. ${HOW}`; };
  if (tool === 'Bash' || tool === 'PowerShell') {
    const c = input.command ?? '';
    if (/api\.meshy\.ai/.test(c) && /(image|text)-to-3d/.test(c) && /\bPOST\b|--data|--json|\s-d\s/i.test(c))
      return 'Make models with tools/meshy/meshy.py image <picture> <out-dir> --of "<what it is>", not with a call of your own: it refuses buildings and records what was spent.';
    return null;
  }
  if (/^mcp__[^_]*meshy/i.test(tool)) {
    if (!/3d|generat|creat/i.test(tool) || /anim|rig|remesh|retexture/i.test(tool)) return null;
    if (!said) return `Say what the picture shows first: node tools/meshy/guard.mjs --shows "a goblin's drum", then ask again. ${HOW}`;
    return no([said, ...strings(input).flatMap(pictures)]);
  }
  // the browser: a call by itself, or a batch of them
  for (const one of input.actions ?? [{ name: tool, input }]) {
    const typed = /javascript/.test(one.name) || /form_input|form_fill|file_upload|upload_image/.test(one.name) || one.input?.action === 'type';
    if (!typed) continue;
    const text = strings(one.input).join('\n');
    const attaches = ATTACHES.test(text) || /upload/.test(one.name);
    const asks = !/javascript|upload/.test(one.name) && ASKS.test(text) && VERB.test(text);
    if (!attaches && !asks) continue;
    const bad = no([...shown(text), ...pictures(text)]);
    if (bad) return bad;
    // an upload tool has no room for words, so there the message that follows says it
    if (!/upload/.test(one.name) && !shown(text).length)
      return `If this is for Meshy, say what each picture shows, in ${asks ? 'the message' : 'a comment in the script'}: "Shows: a drum, a cart and a lamp." (If it isn't for Meshy, say that there: "Shows: not for Meshy.") ${HOW}`;
  }
  return null;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv[2] === '--shows') {
    const what = process.argv.slice(3).join(' ');
    const w = what && building([what]);
    if (!what || w) { console.error(what ? `"${w}" is a building. ${HOW}` : 'say what it shows'); process.exit(1); }
    writeFileSync(SAID, what);
    console.log(`noted for the next Meshy call: ${what}`);
  } else {
    let call;
    try { call = JSON.parse(readFileSync(0, 'utf8')); } catch { process.exit(0); }
    const fresh = existsSync(SAID) && Date.now() - statSync(SAID).mtimeMs < 600_000;
    const why = refuse(call.tool_name ?? '', call.tool_input ?? {}, fresh ? readFileSync(SAID, 'utf8') : null);
    if (why) { console.error(why); process.exit(2); }
    if (fresh && /^mcp__[^_]*meshy/i.test(call.tool_name) && /3d|generat|creat/i.test(call.tool_name)) rmSync(SAID, { force: true });
  }
}
