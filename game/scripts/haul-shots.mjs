#!/usr/bin/env node
// usage: node scripts/haul-shots.mjs <out-dir> <wagons|wreck|bend|lamps|way> <ticks,ticks,...> [--port 5293] [--cam 30] [--size 1920x1080] [--query k=v]
// The opening's haul road, and the way from it to the court, played (shots.ts stageHaul): a still at each of those ticks from the start of that shot (`haul-wagons` and so on), as
// <what>-<tick>.png in out-dir. One page load for all of them.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { launchChrome } from './serve.mjs';
import { startLab, takeOpt } from './lab-page.mjs';

const args = process.argv.slice(2), cam = takeOpt(args, 'cam', '30'), size = takeOpt(args, 'size', '1920x1080'), more = takeOpt(args, 'query', ''), port = Number(takeOpt(args, 'port', '5293'));
const [dir, what, at] = args, [width, height] = size.split('x').map(Number), out = resolve(dir);
mkdirSync(out, { recursive: true });
const ticks = at.split(',').map(Number).sort((a, b) => a - b);
const lab = await startLab('index', port), browser = await launchChrome({ headless: true, protocolTimeout: 900000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.setViewport({ width, height });
  await page.goto(lab.url(`shot=haul-${what}&cam=${cam}&mood=golden&local=0${more ? `&${more}` : ''}`), { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 600000, polling: 1000 });
  const err = await page.evaluate(() => window.__error);
  if (err) throw new Error(err);
  let k = 0;
  for (const t of ticks) {
    await page.evaluate((n) => window.__advance(n), t - k);
    k = t;
    await new Promise((r) => setTimeout(r, 400));
    const file = `${out}/${what}-${t}.png`;
    await page.screenshot({ path: file });
    console.log(file);
  }
} finally { await browser.close(); lab.stop(); }
