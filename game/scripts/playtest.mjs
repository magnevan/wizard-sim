// usage: node scripts/playtest.mjs serve --dir <player-dir> --log <private-dir> [--query "at=infirmary"] [--hash opening] [--setup <file.js>] [--gpu]
//        node scripts/playtest.mjs stop
//        node scripts/playtest.mjs move "<what you think>" "<moves>"      (the player's side, through <player-dir>/play)
// A playtest by an agent that plays with its eyes: it sends real mouse and key events and gets back pictures of the
// game's page, nothing else. The world stands still between its moves: the page's clock is ours, so a slow software
// renderer neither slows the game nor hurries the player. Needs a build (npm run build).
//
// --setup runs a file's code in the page once the game stands still, with `game` as window.wizardSim: a start halfway into a
// story, for a stretch that no checkpoint begins (a stop beaten, the wizard somewhere else).
//
// The player's folder gets `play` (its only command), turn-NNN.jpg (the view after a move, with moments from during it
// underneath) and journal.md (its own words). Pictures are joined with python3 and Pillow (PYTHON names another python). The private folder gets moves.jsonl: where the wizard really was, health,
// the words shown and each picture's name, for whoever compares the account with the design. How to run one, and what
// its findings are worth: .claude/skills/playtest/SKILL.md. why: code/2026-12-22-playtest-clock
import { createServer } from 'node:http';
import { appendFileSync, chmodSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, ROOT, startPreview } from './serve.mjs';
import { takeOpt } from './lab-page.mjs';

const W = 1280, H = 720, FRAME = 1 / 30, MAX_S = 8,
  /** A move ends early once it has cost this share of the player's health (%), after the time a person takes to react (s). */
  HURT = 12, REACT = 0.35, PORT = Number(process.env.PLAYTEST_PORT) || 5480;
const args = process.argv.slice(2), mode = args.shift();
if (mode === 'move') await sendMove(); else if (mode === 'stop') console.log(await (await fetch(`http://127.0.0.1:${PORT}/stop`)).text()); else if (mode === 'serve') await serve(); else { console.log('serve, move or stop: see the head of this file'); process.exit(1); }

async function sendMove() {
  const r = await fetch(`http://127.0.0.1:${PORT}/move`, { method: 'POST', body: JSON.stringify({ say: args[0] ?? '', moves: args[1] ?? '' }) });
  console.log(await r.text());
}

/** The keys the player may press: the game's own, and Esc and F1. Not the dev panels, the room switches or the map's teleport. */
const KEYS = { ...Object.fromEntries([...'QWERASDFGXCMI'].map((k) => [k, `Key${k}`])), SPACE: 'Space', ESC: 'Escape', F1: 'F1', ENTER: 'Enter' };

/** "walk 640 200 2; press D; shift+right 700 300" -> steps. Throws with a line the player can act on. */
function parse(text) {
  const steps = [];
  let total = 0;
  for (const raw of text.split(';').map((s) => s.trim()).filter(Boolean)) {
    const t = raw.split(/\s+/), verb = t[0].toLowerCase(), nums = t.slice(1).map(Number);
    const bad = () => new Error(`I don't understand "${raw}"`);
    const at = () => { if (!(nums[0] >= 0 && nums[0] <= W && nums[1] >= 0 && nums[1] <= H)) throw bad(); return nums.slice(0, 2); };
    const secs = (k, d) => { const s = nums[k] ?? d; if (!(s >= 0)) throw bad(); total += s; return s; };
    if (verb === 'walk') steps.push({ kind: 'walk', at: at(), s: secs(2, 1) });
    else if (verb === 'both') steps.push({ kind: 'both', at: at(), s: secs(2, 1) });
    else if (/^(shift\+)?(left|right)$/.test(verb)) steps.push({ kind: 'button', shift: verb.startsWith('shift'), button: verb.endsWith('left') ? 'left' : 'right', at: at(), s: secs(2, 0.07) });
    else if (/^(shift\+)?drag$/.test(verb)) { const p = at(); if (!(nums[2] >= 0 && nums[2] <= W && nums[3] >= 0 && nums[3] <= H)) throw bad(); steps.push({ kind: 'drag', shift: verb.startsWith('shift'), at: p, to: nums.slice(2, 4), s: 0.5 }); total += 0.5; }
    else if (verb === 'press' || verb === 'hold') {
      const keys = t.slice(1).filter((k) => !/^[\d.]+$/.test(k)).map((k) => k.toUpperCase()), s = Number(t.at(-1));
      if (!keys.length || keys.some((k) => !KEYS[k])) throw new Error(`"${raw}": the keys are ${Object.keys(KEYS).join(' ')}`);
      if (verb === 'hold') { if (!(s > 0) || keys.length > 1) throw bad(); total += s; steps.push({ kind: 'key', key: KEYS[keys[0]], s }); }
      else for (const k of keys) { total += 0.1; steps.push({ kind: 'key', key: KEYS[k], s: 0.07 }); }
    } else if (verb === 'mouse') steps.push({ kind: 'mouse', at: at() });
    else if (verb === 'wait') steps.push({ kind: 'wait', s: secs(0, 1) });
    else throw bad();
  }
  if (total > MAX_S) throw new Error(`that is ${total.toFixed(1)} s; at most ${MAX_S} s a move`);
  return steps;
}

/** Runs in the page before its scripts: once __hold is on, frames and the clock come only from __tick. */
function ownClock() {
  const real = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window);
  let held = false, now = 0, due = [], id = 1e6;
  window.__realNow = real;
  performance.now = () => (held ? now : real());
  window.requestAnimationFrame = (f) => { if (!held) return raf((t) => (held ? due.push(f) : f(t))); due.push(f); return id++; };
  window.__hold = () => { now = real(); held = true; };
  window.__tick = (s) => { now += s * 1000; const run = due; due = []; for (const f of run) f(now); };
}

async function serve() {
  const dir = resolve(takeOpt(args, 'dir', 'shots/playtest/player')), priv = resolve(takeOpt(args, 'log', 'shots/playtest/log'));
  const query = takeOpt(args, 'query', ''), hash = takeOpt(args, 'hash', 'opening'), setup = takeOpt(args, 'setup', ''), gpu = args.includes('--gpu');
  const stop = await startPreview();   // first: it refuses while another game holds the port, whose folders these may be
  mkdirSync(dir, { recursive: true }); mkdirSync(priv, { recursive: true });
  writeFileSync(join(dir, 'play'), `#!/bin/sh\nPLAYTEST_PORT=${PORT} exec "${process.execPath}" "${fileURLToPath(import.meta.url)}" move "$1" "$2"\n`);
  chmodSync(join(dir, 'play'), 0o755);
  for (const d of [dir, priv]) for (const f of readdirSync(d)) if (/^(turn|full|part)-[\d-]+\.jpg$/.test(f)) unlinkSync(join(d, f));   // the last run's pictures
  writeFileSync(join(dir, 'journal.md'), ''); writeFileSync(join(priv, 'moves.jsonl'), '');
  const browser = await launchChrome({ headless: true, protocolTimeout: 900000, renderSlot: false, defaultViewport: { width: W, height: H },
    args: gpu ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.evaluateOnNewDocument(ownClock);
  await page.goto(`${ROOT}?sound=0${query ? `&${query}` : ''}#${hash}`, { waitUntil: 'load', timeout: 300000 });
  await page.waitForFunction('window.__error || (window.wizardSim && !window.wizardSim.view.busy && window.wizardSim.world.clock[0] > 3)', { timeout: 1200000, polling: 1000 });
  const failed = await page.evaluate(() => window.__error);
  if (failed) { await browser.close(); stop(); throw new Error(`the game failed to start: ${failed}`); }
  await new Promise((r) => setTimeout(r, 3000));   // the loading screen fades
  await page.evaluate(() => {
    const { view } = window.wizardSim;
    window.__hold();
    // the words shown: the spoken caption from the page, the prompt the HUD asks for
    const asked = () => { const p = view.hud.core.prompt; return p ? `${p.head ?? ''} [${p.keys.map((k) => (typeof k === 'string' ? k : (k.hold ? 'hold ' : '') + k.key)).join(' ')}]` : ''; };
    view.camera.reset();
    view.ground.budget = 1e9;   // a picture seconds after the last one: the ground's cache fills in one go
    window.__step = (s, picture) => { view.opts.noRender = !picture; window.__tick(s); view.opts.noRender = false; };
    window.__words = () => {
      const captions = [...document.querySelectorAll('.speech.on')].map((c) => `${c.querySelector('b').textContent}: "${c.querySelector('span').textContent}"`);
      const b = window.wizardSim.world.bodies;
      return { hp: (100 * b.hp[0]) / b.maxHp[0], captions, prompt: asked() };
    };
    window.__truth = () => {
      const { world: w } = window.wizardSim, b = w.bodies;
      let foes = 0;
      for (let i = 4; i < b.kind.length; i++) if (b.kind[i] && Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < 30) foes++;
      return { tick: w.clock[0], x: +b.x[0].toFixed(1), y: +b.y[0].toFixed(1), hp: Math.round((100 * b.hp[0]) / b.maxHp[0]), downed: b.downed[0], near: foes, enc: [...w.enc.state.slice(0, 3)], battery: w.battery ? [...w.battery.wellT] : [], patients: w.inf ? [...w.inf.phase] : [] };
    };
  });

  if (setup) {
    await page.evaluate(`(() => { const game = window.wizardSim; ${readFileSync(setup, 'utf8')}\n for (let k = 0; k < 90; k++) window.__step(1 / 30, false); game.view.camera.reset(); })()`);
  }

  let turn = 0, clock = 0;
  const words = { captions: [], prompt: '' };
  const picture = async () => {
    // a second draw at a standstill, or a wall that has just opened is drawn half gone
    for (let k = 0; k < 200 && await page.evaluate(() => window.wizardSim.view.busy); k++) { await page.evaluate(() => window.__step(0, true)); await new Promise((r) => setTimeout(r, 100)); }
    await page.evaluate(() => window.__step(0, true));
    return Buffer.from(await page.screenshot({ type: 'jpeg', quality: 88 }));
  };
  /** Runs the moves; returns the moments worth a picture and the words that came up. */
  const run = async (steps) => {
    const moments = [], said = [], every = Math.max(1, steps.reduce((a, s) => a + (s.s ?? 0), 0) / 4);
    let t = 0, lastPic = 0, top = 0, cut = Infinity;
    const advance = async (s) => {
      for (let left = s; left > 1e-6 && t < cut; left -= FRAME) {
        const now = await page.evaluate((dt) => { window.__step(dt, false); return window.__words(); }, FRAME);
        t += FRAME;
        top = Math.max(top, now.hp);
        if (top - now.hp >= HURT) cut = Math.min(cut, t + REACT);
        let fresh = false;
        for (const c of now.captions) if (!words.captions.includes(c)) { said.push(`${t.toFixed(1)}s caption: ${c}`); fresh = true; }
        if (now.prompt && now.prompt !== words.prompt) said.push(`${t.toFixed(1)}s prompt: ${now.prompt}`);
        Object.assign(words, { captions: now.captions, prompt: now.prompt });
        if ((fresh || t - lastPic >= every) && moments.length < 6) { await advanceTiny(); moments.push({ t, jpg: await picture() }); lastPic = t; }
      }
    };
    const advanceTiny = async () => { await new Promise((r) => setTimeout(r, 180)); };   // a caption fades in on the page's own clock
    const { mouse, keyboard } = page;
    for (const st of steps) {
      if (t >= cut) break;
      if (st.at) await mouse.move(...st.at);
      if (st.kind === 'wait') await advance(st.s);
      else if (st.kind === 'mouse') await advance(FRAME);
      else if (st.kind === 'key') { await keyboard.down(st.key); await advance(st.s); await keyboard.up(st.key); await advance(FRAME); }
      else if (st.kind === 'walk') { await advance(FRAME); await mouse.down({ button: 'left' }); await advance(st.s); await mouse.up({ button: 'left' }); await advance(FRAME); }
      else if (st.kind === 'both') { await advance(FRAME); await mouse.down({ button: 'left' }); await mouse.down({ button: 'right' }); await advance(st.s); await mouse.up({ button: 'right' }); await mouse.up({ button: 'left' }); await advance(FRAME); }
      else {
        await advance(FRAME);   // the cursor lands before the button goes down
        if (st.shift) await keyboard.down('ShiftLeft');
        const button = st.button ?? 'left';
        await mouse.down({ button });
        if (st.to) for (let k = 1; k <= 6; k++) { await mouse.move(st.at[0] + (st.to[0] - st.at[0]) * k / 6, st.at[1] + (st.to[1] - st.at[1]) * k / 6); await advance(st.s / 6); }
        else await advance(st.s);
        await mouse.up({ button });
        await advance(FRAME);
        if (st.shift) await keyboard.up('ShiftLeft');
      }
    }
    clock += t;
    return { moments, said, t, cut: t >= cut };
  };
  /** The view now, large, with the moments under it: one picture a move keeps the player's memory small. */
  const sheet = (file, big, moments) => {
    const tmp = [big, ...moments.map((m) => m.jpg)].map((b, i) => { const f = join(priv, `part-${i}.jpg`); writeFileSync(f, b); return f; });
    const py = `
import sys
from PIL import Image, ImageDraw
out, labels, parts = sys.argv[1], sys.argv[2].split('|') if sys.argv[2] else [], sys.argv[3:]
rows = (len(parts) - 1 + 2) // 3
im = Image.new('RGB', (${W}, ${H} + rows * 244), (0, 0, 0))
im.paste(Image.open(parts[0]), (0, 0))
d = ImageDraw.Draw(im)
for k, p in enumerate(parts[1:]):
    x, y = (k % 3) * 428, ${H} + 4 + (k // 3) * 244
    im.paste(Image.open(p).resize((424, 238), Image.LANCZOS), (x, y))
    d.rectangle([x, y, x + 60, y + 13], fill=(0, 0, 0)); d.text((x + 3, y + 1), labels[k], fill=(255, 255, 255))
im.save(out, quality=86)`;
    const r = spawnSync(process.env.PYTHON || 'python3', ['-c', py, file, moments.map((m) => `at ${m.t.toFixed(1)}s`).join('|'), ...tmp], { encoding: 'utf8' });
    if (r.error || r.status !== 0) throw new Error(`the picture could not be made (python3 with Pillow?): ${r.error?.message ?? r.stderr}`);
  };
  /** After a move that broke off: no button or key stays down for the next one. */
  const letGo = async () => {
    for (const button of ['left', 'right']) await page.mouse.up({ button }).catch(() => {});
    for (const k of ['ShiftLeft', ...Object.values(KEYS)]) await page.keyboard.up(k).catch(() => {});
  };
  const move = async (say, text) => {
    const steps = parse(text), t0 = Date.now(), n = ++turn, name = `turn-${String(n).padStart(3, '0')}.jpg`;
    const r = await run(steps).catch(async (e) => { await letGo(); throw e; }), big = await picture();
    sheet(join(dir, name), big, r.moments);
    writeFileSync(join(priv, `full-${String(n).padStart(3, '0')}.jpg`), big);
    r.moments.forEach((m, k) => writeFileSync(join(priv, `full-${String(n).padStart(3, '0')}-${k}.jpg`), m.jpg));
    appendFileSync(join(dir, 'journal.md'), `**${n}** (${clock.toFixed(0)} s played) ${say}\n`);
    appendFileSync(join(priv, 'moves.jsonl'), JSON.stringify({ n, clock: +clock.toFixed(1), say, text, said: r.said, truth: await page.evaluate(() => window.__truth()), ms: Date.now() - t0 }) + '\n');
    return [`Picture: ${join(dir, name)}`, `(${r.t.toFixed(1)} s passed; ${clock.toFixed(0)} s played in all; the game now waits for you)${r.cut ? '\nYour move was cut short: you were being hurt.' : ''}`,
      r.said.length ? `Words that came up on screen:\n${r.said.map((s) => `  ${s}`).join('\n')}` : 'No new words on screen.'].join('\n');
  };
  let busy = Promise.resolve();
  createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      if (req.url === '/stop') { res.end('stopping'); void browser.close().finally(() => { stop(); process.exit(0); }); return; }
      busy = busy.then(async () => {
        const m = JSON.parse(body);
        if (!m.say.trim()) throw new Error('say what you think first: play "<what you think>" "<moves>"');
        res.end(await move(m.say, m.moves));
      }).catch((e) => res.end(`Not done: ${e.message}`));
    });
  }).listen(PORT, '127.0.0.1', () => console.log(`ready: ${join(dir, 'play')}`));
}
