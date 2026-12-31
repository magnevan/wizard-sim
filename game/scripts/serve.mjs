// Shared by the browser scripts: serve the built client (vite preview) and find Chrome.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const CLIENT = join(here, '../packages/client');
// PREVIEW_PORT lets two scripts (or agents) run side by side.
export const PORT = Number(process.env.PREVIEW_PORT) || 4187;
/** The preview's root: the game, in 3D (index.html, main3d.ts). */
export const ROOT = `http://localhost:${PORT}/`;

/** Where Playwright's Chromium may be (a cloud session has no other browser): the image's link, then each chromium-<rev>, newest first. */
function playwrightChromium() {
  const out = [];
  for (const dir of new Set([process.env.PLAYWRIGHT_BROWSERS_PATH, '/opt/pw-browsers', join(homedir(), '.cache/ms-playwright')].filter(Boolean))) {
    out.push(join(dir, 'chromium'));
    let revs = [];
    try { revs = readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => b.slice(9) - a.slice(9)); } catch { /* no such folder */ }
    for (const r of revs) out.push(join(dir, r, 'chrome-linux64/chrome'), join(dir, r, 'chrome-linux/chrome'));
  }
  return out;
}

/** The one place Chrome is looked for: $CHROME, the usual installs, then Playwright's Chromium. */
export function findChrome() {
  const candidates = [
    process.env.CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    ...playwrightChromium(),
  ].filter(Boolean);
  const hit = candidates.find((p) => existsSync(p));
  if (!hit) throw new Error(`Chrome not found; set CHROME=/path/to/chrome (looked in ${candidates.join(', ')})`);
  return hit;
}

/**
 * --no-sandbox where Chrome's sandbox can't start: as root on Linux (Chrome refuses to run; a cloud container) and on
 * CI's Ubuntu (it blocks the unprivileged namespaces the sandbox needs). why: code/2026-12-12-one-chrome-launcher
 */
export function sandboxArgs() {
  const root = process.platform === 'linux' && process.getuid?.() === 0;
  return root || process.env.CI ? ['--no-sandbox'] : [];
}

/**
 * puppeteer.launch(opts) with the Chrome found here and sandboxArgs(); every script and the map editor's hidden page
 * launch through it. Each launch first takes one of RENDER_SLOTS machine-wide render slots, shared by every worktree,
 * and waits while all are taken, so parallel sessions don't run the machine out of memory. `renderSlot: false` skips
 * that (a long-lived page). why: code/2026-12-16-disk-budget
 */
export async function launchChrome({ renderSlot = true, ...opts } = {}) {
  const { default: puppeteer } = await import('puppeteer-core');
  const release = renderSlot ? await takeRenderSlot() : () => {};
  try {
    const browser = await puppeteer.launch({ executablePath: findChrome(), ...opts, args: [...sandboxArgs(), ...(opts.args ?? [])] });
    browser.on('disconnected', release);
    return browser;
  } catch (e) { release(); throw e; }
}

const RENDER_SLOTS = process.env.CI ? 0 : Number(process.env.WIZARD_RENDER_SLOTS ?? 2);
const SLOT_DIR = join(tmpdir(), 'wizard-sim-render-slots');
const SLOT_WAIT_MS = 20 * 60e3;

/** Takes a free render slot (a file holding our pid), waiting while all are held by live processes. Returns its release. */
async function takeRenderSlot() {
  if (!(RENDER_SLOTS > 0)) return () => {};
  mkdirSync(SLOT_DIR, { recursive: true });
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
  const t0 = Date.now();
  let told = false;
  for (;;) {
    for (let i = 0; i < RENDER_SLOTS; i++) {
      const f = join(SLOT_DIR, `slot-${i}`);
      try {
        writeFileSync(f, String(process.pid), { flag: 'wx' });
        let done = false;
        const release = () => { if (done) return; done = true; try { if (readFileSync(f, 'utf8') === String(process.pid)) unlinkSync(f); } catch { /* gone */ } };
        process.on('exit', release);
        return release;
      } catch {
        // Held: free it if its process is gone, or it is older than a long render could be. (An empty file is one
        // being written this moment: give it a few seconds.)
        try { const pid = Number(readFileSync(f, 'utf8')); const age = Date.now() - statSync(f).mtimeMs; if ((pid > 0 ? !alive(pid) : age > 10e3) || age > 6 * 3600e3) unlinkSync(f); } catch { /* raced */ }
      }
    }
    if (Date.now() - t0 > SLOT_WAIT_MS) { console.log('render slots still taken after 20 min: going ahead anyway'); return () => {}; }
    if (!told) { console.log(`waiting for a render slot: ${RENDER_SLOTS} other headless Chrome(s) running (WIZARD_RENDER_SLOTS sets how many)`); told = true; }
    await new Promise((r) => setTimeout(r, 3000));
  }
}

const viteBin = join(dirname(createRequire(join(CLIENT, 'package.json')).resolve('vite/package.json')), 'bin/vite.js');

/**
 * Starts vite in the client package with these command-line arguments, as node itself: with a shell or npx in between,
 * kill() ends only that and leaves the server holding its port on Linux and macOS. Returns the child and a stop() that
 * ends only it; stop() also runs when this process exits, so a script that fails on the way doesn't leave it running.
 * why: code/2026-12-12-vite-without-a-shell
 */
export function spawnVite(args, stdio = 'ignore') {
  const child = spawn(process.execPath, [viteBin, ...args], { cwd: CLIENT, stdio });
  const stop = () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill();
  };
  process.on('exit', stop);
  return { child, stop };
}

/** Whether something holds the port at url: it answers, or takes the connection and says nothing for 3 s. */
export const portTaken = (url) => fetch(url, { signal: AbortSignal.timeout(3000) }).then(() => true, (e) => e.name === 'TimeoutError');

/** Starts vite preview on PORT and resolves once it answers. Returns a stop() that ends only that process. */
export async function startPreview(dist = join(CLIENT, 'dist')) {
  if (!existsSync(join(dist, 'index.html'))) throw new Error('No build: run npm run build first');
  const ours = async () => { try { const r = await fetch(ROOT, { signal: AbortSignal.timeout(5000) }); return r.ok && (await r.text()).includes('<title>Wizard Sim</title>'); } catch { return false; } };
  if (await portTaken(ROOT)) throw new Error(`Port ${PORT} is already in use by another server; stop it or set PREVIEW_PORT to a free port`);
  const { child, stop } = spawnVite(['preview', '--outDir', dist, '--port', String(PORT), '--strictPort']);
  // (vite exits at once if another server took the port after the check: then what answers isn't ours)
  for (let i = 0; i < 100 && child.exitCode === null; i++) {
    if (await ours() && child.exitCode === null) return stop;
    await new Promise((r) => setTimeout(r, 150));
  }
  stop();
  throw new Error(child.exitCode !== null ? `vite preview exited (code ${child.exitCode}); is port ${PORT} taken? Set PREVIEW_PORT to a free port` : `vite preview did not start on ${ROOT}`);
}

/** Runs headless Chrome with its own throwaway profile. WebGL goes through SwiftShader, so no GPU is needed. */
export function chrome(args) {
  const profile = mkdtempSync(join(tmpdir(), 'wizard-sim-chrome-'));
  const r = spawnSync(findChrome(), [
    '--headless=new', `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    ...sandboxArgs(), ...args,
  ], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome still holds a file: disk-tidy takes it later */ }
  return r.stdout;
}
