// Stops a Meshy model of a building before it is asked for, since every model costs credits. Claude Code runs this before
// each shell, browser and Meshy tool call (.claude/settings.json); it exits 2, with the reason, to refuse one.
// Whoever hands Meshy a picture says what it shows, "Shows: <what>.", and a building is refused:
// - in Chrome, in a tab that was sent to meshy.ai, both in the script that attaches the picture and in what is typed;
// - for the hosted Meshy tools, by `node tools/meshy/guard.mjs --shows "<what>"` just before (good for one call, 10 minutes);
// - a call of one's own to Meshy's API that makes a model is refused: meshy.py asks for the same thing with --of.
// why: design/2026-12-26-buildings-from-the-building-system
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORDS = fileURLToPath(new URL('../kit/big_models.py', import.meta.url));
const SAID = join(tmpdir(), 'meshy-shows.txt');
export const HOW = 'Buildings are made with the building system, not Meshy: tools/map-editor/README.md, "Buildings". Nothing was sent and nothing was spent. If the building system really can\'t make this one, first write why under "exceptions" in tools/kit/big_models.json, by its name, then call it exactly that ("a sea lighthouse").';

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
const pictures = (text) => [...text.matchAll(/([\w-]+)\.(?:png|jpe?g|webp)\b/gi)].map((m) => m[1]);
/** What a text says it shows: to the end of the sentence, or of the line in a script. */
const shown = (text, script) => [...text.matchAll(script ? /\bshows:[ \t]*(.+)/gi : /\bshows:\s*([\s\S]+?)(?=\.\s*$|\.\s+[A-Z]|\n\s*\n|$)/gi)].map((m) => m[1].replace(/\s+/g, ' ').replace(/\.$/, '').trim()).filter(Boolean);
const CALLS = /\bcurl\b|\bwget\b|requests\.|urlopen|fetch\(|Invoke-(RestMethod|WebRequest)/;
const SENDS = /\bPOST\b|--data|--json|--form|\s-[dF]|-Body\b/;
const ATTACHES = /DataTransfer|\.files\s*=(?!=)|insertText|\.(value|textContent|innerText)\s*=(?!=)/;
const NO_MODEL = /^\s*(stop|cancel|download)\b|\b(remesh|rig|rigs|rigged|animat\w*)\b/i;   // asks for something that makes no new model
const makes = (tool) => /meshy/i.test(tool.split('__')[1] ?? '') && /3d|generat|creat/i.test(tool.split('__')[2] ?? '') && !/anim|rig|remesh|retexture|list|get|check/i.test(tool.split('__')[2]);

/** Why this tool call is refused, or null. `state.said` is what --shows was last given; `state.tabs` the browser tabs on
 *  meshy.ai, kept up to date here. */
export function refuse(tool, input, state = {}) {
  const no = (texts) => { const w = texts.length ? building(texts) : null; return w && `"${w}" is a building. ${HOW}`; };
  if (tool === 'Bash' || tool === 'PowerShell') {
    const c = input.command ?? '';
    if (/api\.meshy\.ai/.test(c) && /(image|text)-to-3d/.test(c) && CALLS.test(c) && SENDS.test(c) && !/\s(-G|--get)\b/.test(c) && !/^\s*(git|grep|rg)\s/.test(c))
      return 'Make models with tools/meshy/meshy.py image <picture> <out-dir> --of "<what it is>", not with a call of your own: it refuses buildings and records what was spent.';
    return null;
  }
  if (makes(tool)) {
    if (!state.said) return `Say what the picture shows first: node tools/meshy/guard.mjs --shows "a goblin's drum", then ask again. ${HOW}`;
    return no([state.said, ...strings(input).flatMap(pictures), ...[input.prompt, input.name].filter((t) => typeof t === 'string' && t)]);
  }
  // the browser: a call by itself, or a batch of them
  const tabs = (state.tabs ??= []);
  for (const { name, input: i = {} } of input.actions ?? [{ name: tool, input }]) {
    const tab = i.tabId ?? 'any';
    if (/navigate/.test(name) && i.url) {
      const at = tabs.indexOf(tab);
      if (/^(https?:\/\/)?([\w-]+\.)*meshy\.ai\b/i.test(i.url)) { if (at < 0) tabs.push(tab); } else if (at >= 0 && !/^(back|forward)$/.test(i.url)) tabs.splice(at, 1);
    }
    if (!tabs.includes(tab) && !tabs.includes('any')) continue;
    const script = /javascript/.test(name), upload = /upload/.test(name);
    const text = script ? i.text ?? '' : upload ? strings(i).join('\n') : i.action === 'type' ? i.text ?? '' : /form/.test(name) ? String(i.value ?? '') : '';
    if (script ? !ATTACHES.test(text) : !upload && (text.trim().split(/\s+/).length < 3 || NO_MODEL.test(text))) continue;
    const bad = no([...shown(text, script), ...pictures(text)]);
    if (bad) return bad;
    if (!upload && !shown(text, script).length)   // an upload tool has no room for words, so there what is typed next says it
      return `Say what each picture shows, in ${script ? 'a comment in the script' : 'the message'}: "Shows: a drum, a cart and a lamp." tools/meshy/hand-over.mjs writes both for you. ${HOW}`;
  }
  return null;
}

const real = (p) => { try { return realpathSync.native(p).toLowerCase(); } catch { return ''; } };
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  if (process.argv[2] === '--shows') {
    const what = process.argv.slice(3).join(' ');
    const w = what && building([what]);
    if (!what || w) { console.error(what ? `"${w}" is a building. ${HOW}` : 'say what it shows'); process.exit(1); }
    writeFileSync(SAID, what);
    console.log(`noted for the next Meshy call: ${what}`);
  } else {
    let call;
    try { call = JSON.parse(readFileSync(0, 'utf8')); } catch { /* not a hook's call */ }
    if (!call?.tool_name) process.exit(0);
    const kept = join(tmpdir(), `meshy-tabs-${String(call.session_id ?? '').replace(/\W/g, '')}.json`);
    const before = existsSync(kept) ? readFileSync(kept, 'utf8') : '[]';
    const state = { said: existsSync(SAID) && Date.now() - statSync(SAID).mtimeMs < 600_000 ? readFileSync(SAID, 'utf8') : null, tabs: JSON.parse(before) };
    const why = refuse(call.tool_name, call.tool_input ?? {}, state);
    if (JSON.stringify(state.tabs) !== before) writeFileSync(kept, JSON.stringify(state.tabs));
    if (why) { console.error(why); process.exit(2); }
    if (makes(call.tool_name)) rmSync(SAID, { force: true });
  }
}
