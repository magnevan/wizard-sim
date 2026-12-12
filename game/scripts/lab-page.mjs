// Shared by the lab scripts (lab-shot, lab-fps, the *3d shots and clips; not run on its own): takes `--page <name>` and
// `--query "..."` off the arguments and serves the client's <name>.html lab page (default kit3d) from the Vite dev
// server, since lab pages aren't in the build. Starts its own server on DEV_PORT (else the script's own port) and stops
// only that process; refuses if the port is already taken.
import { portTaken, spawnVite } from './serve.mjs';

/** Removes `--name value` from args and returns the value (or the fallback). */
export function takeOpt(args, name, fallback) {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args.splice(i, 2)[1] : fallback;
}

/**
 * Starts `vite` on DEV_PORT (else defaultPort) and waits until <page>.html answers; returns its url maker and stop().
 * `reuse` is the caller's own way to use a running server instead ('--url' or 'DEV_URL'), named when the port is taken.
 */
export async function startLab(page, defaultPort, reuse = '') {
  const port = Number(process.env.DEV_PORT) || defaultPort;
  const there = `http://localhost:${port}`;
  const busy = () => new Error(`port ${port} is already in use (another worktree's dev server?); set DEV_PORT to a free port${reuse ? `, or ${reuse.startsWith('--') ? `pass ${reuse} ` : `set ${reuse}=`}${there} to use that server on purpose` : ''}`);
  // Something already on the port is another worktree's server (vite's --strictPort would exit, and we'd photograph
  // theirs). Refuse; never kill it. One that takes the connection and then says nothing holds the port as well.
  if (await portTaken(`${there}/`)) throw busy();
  const { child: dev, stop } = spawnVite(['--port', String(port), '--strictPort'], ['ignore', 'pipe', 'pipe']);
  // vite prints its address once it holds the port, and exits if another server took the port after the check above:
  // only once that line is out is whatever answers on the port ours
  let exited = false, listening = false, out = '', err = '';
  dev.on('exit', () => { exited = true; });
  // (it colours the port, piped or not on Windows: match without the colour codes)
  dev.stdout.on('data', (d) => { if (!listening) { out += d; listening = out.replace(/\x1b\[[\d;]*m/g, '').includes(`:${port}/`); } });
  dev.stderr.on('data', (d) => { err = (err + d).slice(-2000); });
  const url = (qs = '') => `${there}/${page}.html${qs ? '?' + qs : ''}`;
  try {
    let up = false;
    for (let i = 0; i < 60 && !up; i++) {
      if (listening) try { up = (await fetch(url(), { signal: AbortSignal.timeout(10000) })).ok; } catch { /* not answering yet */ }
      if (exited) throw /in use/.test(err) ? busy() : new Error(`vite exited on port ${port}: ${err.trim().split('\n').pop() || 'it printed nothing'}`);
      if (!up) await new Promise((r) => setTimeout(r, 500));
    }
    if (!up) throw new Error(listening ? `${url()} didn't answer (is there a packages/client/${page}.html?)` : `vite didn't start on port ${port} in 30 s`);
  } catch (e) { stop(); throw e; }
  return { url, stop };
}
