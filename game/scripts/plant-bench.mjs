// Usage: node scripts/plant-bench.mjs --cluster bank --modes cards,nearest --shots still,close,wind --time
import { parseArgs } from 'node:util';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { launchChrome, spawnVite, portTaken, CLIENT } from './serve.mjs';

const str = { type: 'string' }, flag = { type: 'boolean' };
const { values: { cluster = 'all', modes = 'cards,nearest', shade = 'full', size = '1920x1200', time, gpu,
  shots = 'still,close', out = 'shots/bench/' + new Date().toISOString().replaceAll(':', '-') } } =
  parseArgs({ options: { cluster: str, modes: str, shade: str, size: str, shots: str, out: str, time: flag, gpu: flag } });
const names = modes.split(','), [width, height] = size.split('x').map(Number);
await mkdir(out, { recursive: true });
/** Whether the dev server at u serves this checkout's client, not another worktree's (as fx-sheet.mjs does). */
const ours = async (u) => { try { return resolve(await (await fetch(`${u}/__lab/root`, { signal: AbortSignal.timeout(3000) })).text()) === resolve(CLIENT); } catch { return false; } };
let server, browser, url;
try {
  for (let port = 5197; ; port++) {
    url = 'http://127.0.0.1:' + port;
    if (!await portTaken(url)) {
      server = spawnVite(['--host', '127.0.0.1', '--port', String(port), '--strictPort'], 'inherit');
      for (let i = 0; i < 150 && !await portTaken(url); i++) {
        if (server.child.exitCode !== null) throw Error('Vite stopped');
        await delay(200);
      }
      break;
    }
    if (await ours(url)) break;
  }
  browser = await launchChrome({ headless: true, protocolTimeout: 0, args: gpu || process.platform === 'win32' ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  page.on('pageerror', console.error);
  page.on('console', m => { if (m.type() === 'error') console.error(m.text()); });
  await page.setViewport({ width, height });
  async function load(mode, shot) {
    const params = new URLSearchParams({ cluster, mode, shade, size, capture: '1', t: '0', motion: shot });
    if (shot === 'walk') params.set('walk', '1');
    if (shot === 'close') {
      params.set('view', '8'); params.set('focus', cluster === 'all' ? 'bank' : cluster);
    }
    await page.goto(url + '/plants.html?' + params, { timeout: 120000 });
    await page.waitForFunction('window.__ready', { timeout: 180000 });
  }
  for (const shot of shots.split(',').filter(Boolean)) {
    const clip = !['still','close'].includes(shot), frames = clip ? (shot === 'sun' ? 180 : 120) : 1;
    const pictures = [];
    for (const mode of names) {
      await load(mode, shot);
      const base = join(out, shot + '-' + mode);
      for (let i = 0; i < frames; i++) {
        const data = await page.evaluate(t => {
          window.plantBench.show(t);
          return document.querySelector('canvas').toDataURL('image/jpeg', 0.98);
        }, i / 30);
        if (i === Math.floor(frames / 2)) pictures.push(data);
        await writeFile(base + (clip ? '-' + String(i).padStart(3, '0') : '') + '.jpg', Buffer.from(data.split(',')[1], 'base64'));
      }
      if (clip) {
        const ff = spawnSync('ffmpeg', ['-loglevel','error','-y','-framerate','30','-i',base+'-%03d.jpg','-frames:v',String(frames),'-pix_fmt','yuv420p',base+'.mp4'], { stdio: 'inherit' });
        if (ff.status !== 0) throw ff.error ?? Error('ffmpeg failed');
      }
    }
    const sheet = await page.evaluate(async (pics, labels, w, h) => {
      const canvas = document.createElement('canvas'); canvas.width = w * pics.length; canvas.height = h;
      const ctx = canvas.getContext('2d'); ctx.font = 'bold 22px sans-serif';
      for (const [i, src] of pics.entries()) {
        const img = new Image(); img.src = src; await img.decode();
        ctx.drawImage(img, i*w, 0); ctx.fillStyle = '#111'; ctx.fillRect(i*w, 0, 280, 36);
        ctx.fillStyle = 'white'; ctx.fillText(labels[i], i*w+8, 26);
      }
      return canvas.toDataURL('image/jpeg', 0.97);
    }, pictures, names.map(n => ['sprite','hybrid'].includes(n) ? n+' (not built yet)' : n), width, height);
    await writeFile(join(out, shot + '.jpg'), Buffer.from(sheet.split(',')[1], 'base64'));
    console.log(shot, out);
  }
  if (time) {
    await load(names[0], 'still');
    const device = await page.evaluate(() => window.plantBench.gpuName);
    console.log(device);
    if (/swiftshader/i.test(device)) console.warn('SwiftShader is slow. GPU timing unavailable. Real numbers need a real GPU.');
    const result = await page.evaluate(modes => window.plantBench.measure({ modes }), names);
    await writeFile(join(out, 'timing.json'), JSON.stringify(result, null, 2));
    console.table(result.results.map(({ a,b,cpu,gpu,calls,tris }) => ({ a,b,cpu: cpu.mean,gpu: gpu?.mean ?? null,calls,tris })));
  }
} finally { await browser?.close(); server?.stop(); }
