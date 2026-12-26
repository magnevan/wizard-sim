// The lobby's pictures (content/assets/lobby/*.webp), photographed in the game: the start court behind the wizards, with
// the lobby's own camera (packages/client/src/lobby-view.ts), and a card for each scenario that has one. Run it again
// when the start court or the camera changes. Usage: node scripts/lobby-art.mjs [name,name]   (about a minute each in the cloud)
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome } from './serve.mjs';
import { startLab } from './lab-page.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../content/assets/lobby');
/** Each picture: the shot page (shots.ts), and for a card the part of the frame it shows: its middle and width (0..1), twice as wide as high. */
const PICS = {
  court: { q: 'shot=opening-graduates' },
  opening: { q: 'shot=opening-court&cam=26', part: [0.5, 0.5, 0.6] },
  drum: { q: 'shot=drum-raise&cam=40', part: [0.51, 0.26, 0.5] },
  trip3: { q: 'shot=trip3&cam=24', part: [0.5, 0.5, 0.6] },
  trip4: { q: 'shot=trip4&cam=24', part: [0.5, 0.5, 0.6] },
  // (wide.webp, the wide land's card, is cut by hand from a still of a dealt one: they aren't in git)
  land: { q: 'shot=land&cam=26', part: [0.5, 0.45, 0.8] },
  practice: { q: 'shot=practice-fire&cam=24', part: [0.5, 0.32, 0.5] },
};
const names = process.argv[2]?.split(',') ?? Object.keys(PICS);
const lab = await startLab('index', 5392);
const browser = await launchChrome({ headless: true, protocolTimeout: 900_000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const name of names) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 900 });
    await page.goto(lab.url(PICS[name].q), { waitUntil: 'load', timeout: 180_000 });
    await page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 600_000, polling: 500 });
    const url = await page.evaluate(async (part) => {
      if (window.__error) throw new Error(window.__error);
      const { view } = window.wizardSim;
      const court = !part, png = court ? (await import('/src/lab/lobby-shot.ts')).lobbyShot(view) : (view.render(), view.renderer.domElement.toDataURL('image/png'));
      const img = new Image(); img.src = png; await img.decode();
      const c = document.createElement('canvas'), [cx, cy, k] = part ?? [0.5, 0.5, 1];
      [c.width, c.height] = court ? [img.width, img.height] : [480, 240];
      const w = img.width * k, h = court ? img.height : w / 2;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.drawImage(img, img.width * cx - w / 2, img.height * cy - h / 2, w, h, 0, 0, c.width, c.height);
      return c.toDataURL('image/webp', court ? 0.86 : 0.8);
    }, PICS[name].part ?? null);
    const bytes = Buffer.from(url.split(',')[1], 'base64');
    writeFileSync(join(OUT, `${name}.webp`), bytes);
    console.log(`${name}.webp ${(bytes.length / 1024).toFixed(0)} KB`);
    await page.close();
  }
} finally { await browser.close(); lab.stop(); }
