#!/usr/bin/env node
// A terminal view of the local game servers: which worktree, which port, who is connected. See README.md.
import {
  FIRST_PORT, buildRows, formatAge, formatBehind, killServer, openUrl, pruneRegistry, readLogTail, readNetstat,
  readProcesses, readWorktrees, startBuild, startServer, summarizeClients, urlFor,
} from './core.mjs';
import { canInvite, pairs, playWithFriend, toStop } from './friend.mjs';

const POLL_MS = 2000, SLOW_MS = 15000, START_TIMEOUT_MS = 60000;
const MODES = [
  { id: 'dev', label: 'dev', hint: 'hot reload' },
  { id: 'lan', label: 'dev + LAN', hint: 'hot reload, reachable from other machines' },
  { id: 'fresh', label: 'preview, rebuilt on save', hint: 'a build that follows your edits; refresh the page to see them' },
  { id: 'preview', label: 'preview', hint: 'serves the last build as it is' },
  { id: 'studio', label: 'VFX Studio', hint: 'dev with HMR off, as npm run studio; reload after a code change (5199 is fx-sheet\'s)' },
  { id: 'friend', label: 'play with a friend', hint: 'your dev server, and a built copy for a friend on your network (f does this for main)' },
];
const BUILT = new Set(['preview', 'fresh', 'friend']);
const out = process.stdout, input = process.stdin;
const c = {
  dim: (s) => `\x1b[2m${s}\x1b[22m`, bold: (s) => `\x1b[1m${s}\x1b[22m`, green: (s) => `\x1b[32m${s}\x1b[39m`,
  yellow: (s) => `\x1b[33m${s}\x1b[39m`, red: (s) => `\x1b[31m${s}\x1b[39m`, cyan: (s) => `\x1b[36m${s}\x1b[39m`,
  invert: (s) => `\x1b[7m${s}\x1b[27m`,
};
const fit = (s, n) => { const t = String(s); return t.length > n ? `${t.slice(0, Math.max(0, n - 1))}~` : t.padEnd(n); };

const state = {
  rows: [], worktrees: [], procs: new Map(), net: { listen: [], established: [] }, registry: [],
  sel: 0, showAll: false, msg: '', msgTone: 'dim', view: 'list', seen: new Map(), pending: [], ready: false,
  pick: 0, pickWorktree: null, pickMode: null, portText: '', confirm: null, procsAt: 0, loading: false,
  building: new Set(), friend: false,
};
const worktreeOf = (r) => state.worktrees.find((w) => w.name === r.worktree && !r.deleted);

/** What the BUILD column says: dev servers are always live; a built server says how far its build is behind. */
function buildCell(r) {
  if (!r.project) return '';
  if (!BUILT.has(r.kind)) return 'live';
  if (state.building.has(r.worktree)) return 'building';
  return formatBehind(worktreeOf(r)?.build);
}
const describeBuild = (b) => (b ? `${formatBehind(b)}, built ${formatAge(Date.now() - b.builtAt)} ago` : 'no build yet');
const say = (msg, tone = 'dim') => { state.msg = msg; state.msgTone = tone; };

async function refresh({ fresh = false } = {}) {
  if (state.loading) return;
  state.loading = true;
  try {
    const now = Date.now();
    state.net = await readNetstat();
    const missing = state.net.listen.some((l) => l.pid > 4 && !state.procs.has(l.pid));
    if (fresh || missing || state.pending.length || now - state.procsAt > SLOW_MS) {
      [state.procs, state.worktrees] = await Promise.all([readProcesses(), readWorktrees()]);
      state.procsAt = Date.now();
      state.registry = pruneRegistry(state.procs);
    }
    const keep = state.rows[state.sel]?.pid;
    state.rows = buildRows({ ...state.net, procs: state.procs, worktrees: state.worktrees, registry: state.registry, showAll: state.showAll });
    if (keep !== undefined) { const i = state.rows.findIndex((r) => r.pid === keep); if (i >= 0) state.sel = i; }
    state.sel = Math.max(0, Math.min(state.sel, state.rows.length - 1));
    for (const r of state.rows) if (r.clients.length) state.seen.set(r.pid, Date.now());
    checkPending();
    state.ready = true;
  } catch (e) {
    say(`Refresh failed: ${e.message}`, 'red');
  } finally {
    state.loading = false;
    draw();
  }
}

function checkPending() {
  state.pending = state.pending.filter((p) => {
    if (state.net.listen.some((l) => l.pid === p.pid && l.port === p.port)) { say(`Running at ${urlFor(p.mode, p.port)}`, 'green'); return false; }
    if (!state.procs.has(p.pid)) { say(`Server on ${p.port} exited: ${readLogTail(p.log, 1)[0] ?? 'no output'}`, 'red'); return false; }
    if (Date.now() - p.at > START_TIMEOUT_MS) { say(`Server on ${p.port} has not opened its port after 30s. Log: ${p.log}`, 'yellow'); return false; }
    return true;
  });
}

function freePort(mode) {
  const used = new Set(state.net.listen.map((l) => l.port));
  let port = FIRST_PORT[mode];
  while (used.has(port)) port++;
  return port;
}

function clientCell(r) {
  if (r.clients.length) return summarizeClients(r.clients);
  const seen = state.seen.get(r.pid);
  return seen ? `seen ${formatAge(Date.now() - seen)} ago` : '-';
}

function table(width, height) {
  const widths = { port: 7, worktree: Math.max(14, Math.min(28, width - 72)), kind: 9, build: 12, clients: 18, owner: 9, age: 7 };
  const head = `  ${fit('PORT', widths.port)}${fit('WORKTREE', widths.worktree)}${fit('KIND', widths.kind)}${fit('BUILD', widths.build)}${fit('CLIENTS', widths.clients)}${fit('OWNER', widths.owner)}${fit('AGE', widths.age)}PID`;
  const lines = [c.dim(fit(head, width))];
  if (!state.rows.length) lines.push(c.dim(state.ready ? '  No servers running. Press n to start one.' : '  Looking...'));
  const room = Math.max(1, height), first = Math.max(0, Math.min(state.sel - room + 1, state.rows.length - room));
  state.rows.slice(first, first + room).forEach((r, offset) => {
    const on = first + offset === state.sel;
    const name = `${r.worktree}${r.sub ? `/${r.sub}` : ''}${r.deleted ? ' (deleted)' : ''}`;
    const age = formatAge(Date.now() - Date.parse(r.created));
    const build = buildCell(r);
    const cells = [
      fit(r.ports.join(','), widths.port), fit(name, widths.worktree), fit(r.kind + (r.lan && r.kind !== 'friend' ? '+lan' : ''), widths.kind),
      fit(build, widths.build), fit(clientCell(r), widths.clients), fit(r.owner, widths.owner), fit(age, widths.age), String(r.pid),
    ];
    if (on) { lines.push(c.invert(fit(`> ${cells.join('')}`, width))); return; }
    if (build === 'current') cells[3] = c.green(cells[3]);
    else if (build === 'building') cells[3] = c.cyan(cells[3]);
    else if (BUILT.has(r.kind)) cells[3] = c.yellow(cells[3]);
    else cells[3] = c.dim(cells[3]);
    if (r.clients.length) cells[4] = c.green(cells[4]);
    if (r.orphan) cells[5] = c.yellow(cells[5]);
    if (r.deleted) cells[1] = c.yellow(cells[1]);
    if (!r.project) cells[1] = c.dim(cells[1]);
    lines.push(`  ${cells.join('')}`);
  });
  return lines;
}

function details(width) {
  const r = state.rows[state.sel];
  if (!r) return [];
  const lines = [
    `${c.dim('url    ')}${c.cyan(urlFor(r.kind, r.ports[0]))}   ${c.dim('branch')} ${r.branch}`,
    `${c.dim('kill   ')}pid ${r.rootPid}${r.rootPid === r.pid ? '' : ` (the npm launcher, and the server under it)`}`,
    `${c.dim('command')} ${fit(r.cmd, width - 9)}`,
  ];
  if (BUILT.has(r.kind)) {
    const b = worktreeOf(r)?.build;
    lines.push(`${c.dim('build  ')}${describeBuild(b)}${b?.commit ? c.dim(`  (from ${b.commit.slice(0, 7)})`) : ''}${r.kind === 'fresh' ? c.dim('  rebuilds on save') : c.dim('  b rebuilds')}`);
    if (!r.clients.length) lines.push(c.dim('A preview server holds no open connection, so an open tab shows as no client here.'));
  }
  if (r.log) { lines.push(`${c.dim('log    ')}${fit(r.log, width - 8)}`); for (const l of readLogTail(r.log)) lines.push(c.dim(`  ${fit(l, width - 3)}`)); }
  return lines;
}

function picker(title, items, width) {
  return [c.bold(title), ...items.map((it, i) => {
    const text = fit(`${i === state.pick ? '> ' : '  '}${it.label}${it.hint ? `   ${it.hint}` : ''}`, width);
    if (i === state.pick) return c.invert(text);
    return it.disabled ? c.dim(text) : text;
  })];
}

const worktreeItems = () => state.worktrees.filter((w) => w.isGame).map((w) => {
  const running = state.rows.filter((r) => r.project && r.worktree === w.name).map((r) => r.ports[0]);
  return {
    label: w.name.padEnd(26), worktree: w, disabled: !w.hasVite,
    hint: `${w.branch}${w.hasVite ? '' : '  (needs npm install in game/)'}${running.length ? `  running on ${running.join(', ')}` : ''}`,
  };
});
const modeItems = () => MODES.map((m) => {
  if (m.id === 'studio' && !state.pickWorktree.hasStudio) return { ...m, label: m.label.padEnd(26), disabled: true, hint: 'this worktree has no VFX Studio (cast3d.html)' };
  const missing = m.id === 'preview' && !state.pickWorktree.hasBuild;
  const hint = m.id === 'preview' ?(missing ? 'no build yet: pick "rebuilt on save", or b on a server here' : `${m.hint} (${describeBuild(state.pickWorktree.build)})`) : m.hint;
  return { ...m, label: m.label.padEnd(26), disabled: missing, hint };
});

/** The lines above the table while a pair for playing with a friend runs. */
function friendLines() {
  if (state.friend) return [];
  return pairs(state.rows, state.worktrees).flatMap((p) => {
    if (!p.host || !p.friend) return [c.yellow(`Playing with a friend (${p.name}): ${p.host ? 'your friend\'s copy' : 'your own server'} is not running. Press f to start both again.`), ''];
    if (p.behind) return [c.yellow(`Your friend's copy may not be the same version as yours (${p.name}: ${p.behind}), so you may not get into the same game. Press f to update both.`), ''];
    return [
      `${c.bold(`Playing with a friend (${p.name})`)}  Open ${c.cyan(urlFor('host', p.host.ports[0]))}, press "Copy invite link" and send it.`,
      c.green('Your friend\'s copy is the same version as yours.'),
      '',
    ];
  });
}

function draw() {
  const width = Math.max(40, (out.columns || 110) - 1), height = out.rows || 30;
  const tone = c[state.msgTone] ?? ((s) => s);
  const count = state.rows.filter((r) => r.project).length;
  const orphans = state.rows.filter((r) => r.orphan && r.project && !r.clients.length).length;
  const top = [`${c.bold('Wizard Sim servers')}  ${c.dim(`${count} running${orphans ? `, ` : ''}`)}${orphans ? c.yellow(`${orphans} idle orphan${orphans > 1 ? 's' : ''}`) : ''}${state.showAll ? c.dim('  (showing every local runtime)') : ''}`, '', ...friendLines()];
  let body, keys;
  if (state.view === 'pick-worktree') {
    body = picker('Start a server: which worktree?', worktreeItems(), width);
    keys = 'up/down choose   enter next   esc cancel';
  } else if (state.view === 'pick-mode') {
    body = picker(`Start a server in ${state.pickWorktree.name}: which kind?`, modeItems(), width);
    keys = 'up/down choose   enter next   esc back';
  } else if (state.view === 'port') {
    body = [c.bold(`Start ${state.pickMode} in ${state.pickWorktree.name}: which port?`), '', `  ${state.portText}${c.invert(' ')}`];
    keys = 'type a port   enter start   esc back';
  } else {
    const below = details(width), panel = state.view === 'confirm' ? state.confirm.lines : [];
    body = [...table(width, height - top.length - below.length - panel.length - 5), '', ...below];
    if (panel.length) body.push('', ...panel);
    keys = state.view === 'confirm' ? 'y confirm   any other key cancels' : 'f play with a friend   n new   b build   x kill   X kill idle orphans   o open   a all   r refresh   q quit';
  }
  const lines = [...top, ...body];
  while (lines.length < height - 2) lines.push('');
  lines.length = Math.min(lines.length, height - 2);
  lines.push(state.msg ? tone(fit(state.msg, width)) : '', c.dim(fit(keys, width)));
  out.write(`\x1b[H${lines.map((l) => `${l}\x1b[K`).join('\r\n')}\x1b[J`);
}

function askKill(targets, lines) {
  state.confirm = { run: () => { say('Killing...'); performKill(targets); }, lines };
  state.view = 'confirm';
}

function requestKill() {
  const r = state.rows[state.sel];
  if (!r) return;
  const who = r.clients.length ? c.red(`  ${r.clients.length} client connection(s): ${summarizeClients(r.clients)}.`) : '';
  askKill([r], [c.bold(`Kill port ${r.ports.join(',')} on ${r.worktree}?`) + who]);
}

function requestKillOrphans() {
  const targets = state.rows.filter((r) => r.project && r.orphan && !r.clients.length);
  if (!targets.length) { say('No idle orphans.'); return; }
  askKill(targets, [c.bold(`Kill ${targets.length} idle orphan${targets.length > 1 ? 's' : ''}?`), ...targets.map((r) => `  ${r.ports.join(',')}  ${r.worktree}  pid ${r.pid}`)]);
}

async function performKill(targets) {
  const procs = await readProcesses(); // Fresh, so a reused pid is never the one killed.
  const failed = [];
  for (const r of targets) { const res = killServer(r, procs); if (!res.ok) failed.push(`${r.ports[0]}: ${res.error}`); }
  say(failed.length ? `Could not kill ${failed.join('; ')}` : `Killed ${targets.length} server${targets.length > 1 ? 's' : ''}.`, failed.length ? 'red' : 'green');
  await refresh({ fresh: true });
}

function start() {
  const port = Number(state.portText);
  if (!Number.isInteger(port) || port < 1 || port > 65535) { say('That is not a port number.', 'red'); return; }
  if (state.net.listen.some((l) => l.port === port)) { say(`Port ${port} is already in use.`, 'red'); return; }
  try {
    const { pid, log } = startServer(state.pickWorktree, state.pickMode, port);
    state.pending.push({ pid, port, log, mode: state.pickMode, at: Date.now() });
    say(`Starting ${state.pickMode} for ${state.pickWorktree.name} on ${port}...`);
    state.view = 'list';
    refresh({ fresh: true });
  } catch (e) {
    say(`Could not start: ${e.message}`, 'red');
  }
}

/** b: one build of the selected server's worktree. A preview server on it serves the new build on the next refresh. */
function rebuild() {
  const r = state.rows[state.sel], w = r && worktreeOf(r);
  if (!w) { say('Select a server in a worktree that still exists.', 'yellow'); return; }
  if (r.kind === 'fresh') { say(`${w.name} already rebuilds on every save.`); return; }
  if (!w.hasVite) { say(`${w.name} needs npm install in game/ first.`, 'yellow'); return; }
  if (state.building.has(w.name)) { say(`${w.name} is already building.`); return; }
  state.building.add(w.name);
  const at = Date.now();
  say(`Building ${w.name}...`, 'cyan');
  startBuild(w, (code, log) => {
    state.building.delete(w.name);
    if (code === 0) say(`Built ${w.name} in ${((Date.now() - at) / 1000).toFixed(1)}s. Refresh the page to see it.`, 'green');
    else say(`Build of ${w.name} failed: ${readLogTail(log, 1)[0] ?? 'no output'}  Log: ${log}`, 'red');
    refresh({ fresh: true });
  });
}

/** Where f plays from: the worktree whose pair runs already, else main. */
const friendWorktree = () => { const on = pairs(state.rows, state.worktrees)[0]?.path; return state.worktrees.find((w) => (on ? w.path === on : w.name === 'main')); };

/** Your dev server and a built copy for a friend, from one worktree; asks first when a server has to restart for it. */
function friend(w) {
  state.view = 'list';
  if (state.friend) { say('Already getting it ready.'); return; }
  if (!w) { say('Still looking for the worktrees; try again in a moment.', 'yellow'); return; }
  if (!w.hasVite) { say(`${w.name} needs npm install in game/ first.`, 'yellow'); return; }
  if (!canInvite(w.path)) { say(`${w.name} is too old for this: bring it up to date with main first.`, 'yellow'); return; }
  if (state.building.has(w.name)) { say(`${w.name} is building; try again when it's done.`, 'yellow'); return; }
  const stop = toStop(state.rows, w.path);
  const run = async () => {
    state.friend = true; state.building.add(w.name);
    try {
      const { lobby, warning } = await playWithFriend(w, stop, (text) => { say(text, 'cyan'); draw(); });
      openUrl(lobby);
      say(warning ?? 'Ready: the lobby is open in your browser. Copy the invite link there and send it to your friend.', warning ? 'yellow' : 'green');
    } catch (e) { say(`Could not get it ready: ${e.message}`, 'red'); }
    state.friend = false; state.building.delete(w.name); state.procsAt = 0;
    refresh({ fresh: true });
  };
  if (!stop.length) { run(); return; }
  state.confirm = { run, lines: [c.bold(`Play with a friend from ${w.name}? These restart, and a game being played on them ends:`), ...stop.map((r) => `  ${r.ports.join(',')}  ${r.kind}${r.clients.length ? `  ${summarizeClients(r.clients)}` : ''}`)] };
  state.view = 'confirm';
}

function move(delta, length) {
  if (state.view === 'list') state.sel = Math.max(0, Math.min(state.rows.length - 1, state.sel + delta));
  else state.pick = Math.max(0, Math.min(length - 1, state.pick + delta));
}

function onKey(k) {
  if (k === '\x03') quit();
  if (state.view === 'confirm') {
    const { run } = state.confirm;
    state.view = 'list'; state.confirm = null;
    if (k === 'y' || k === 'Y') run(); else say('Cancelled.');
    return;
  }
  if (state.view === 'port') {
    if (k === '\x1b') { state.view = 'pick-mode'; state.pick = 0; }
    else if (k === '\r' || k === '\n') start();
    else if (k === '\x7f' || k === '\b') state.portText = state.portText.slice(0, -1);
    else if (/^\d$/.test(k) && state.portText.length < 5) state.portText += k;
    return;
  }
  if (state.view === 'pick-worktree' || state.view === 'pick-mode') {
    const items = state.view === 'pick-worktree' ? worktreeItems() : modeItems();
    if (k === '\x1b[A' || k === 'k') move(-1, items.length);
    else if (k === '\x1b[B' || k === 'j') move(1, items.length);
    else if (k === '\x1b') { state.view = state.view === 'pick-mode' ? 'pick-worktree' : 'list'; state.pick = 0; }
    else if (k === '\r' || k === '\n') {
      const item = items[state.pick];
      if (!item) return;
      if (item.disabled) { say(item.hint, 'yellow'); return; }
      if (state.view === 'pick-worktree') { state.pickWorktree = item.worktree; state.view = 'pick-mode'; state.pick = 0; }
      else if (item.id === 'friend') friend(state.pickWorktree);
      else { state.pickMode = item.id; state.portText = String(freePort(item.id)); state.view = 'port'; }
    }
    return;
  }
  const r = state.rows[state.sel];
  if ((k === 'q' || k === '\x1b') && state.friend) say('Still getting your game ready; q works again when it is.', 'yellow');
  else if (k === 'q' || k === '\x1b') quit();
  else if (k === '\x1b[A' || k === 'k') move(-1);
  else if (k === '\x1b[B' || k === 'j') move(1);
  else if (k === 'n') { state.view = 'pick-worktree'; state.pick = 0; say(''); }
  else if (k === 'f') friend(friendWorktree());
  else if (k === 'b') rebuild();
  else if (k === 'x') requestKill();
  else if (k === 'X') requestKillOrphans();
  else if (k === 'o' && r) { openUrl(urlFor(r.kind, r.ports[0])); say(`Opened ${urlFor(r.kind, r.ports[0])}`); }
  else if (k === 'a') { state.showAll = !state.showAll; refresh(); }
  else if (k === 'r') refresh({ fresh: true });
}

function restoreScreen() { out.write('\x1b[?25h\x1b[?1049l'); }
function quit() { restoreScreen(); process.exit(0); }

async function printJson() {
  const [net, procs, worktrees] = await Promise.all([readNetstat(), readProcesses(), readWorktrees()]);
  const rows = buildRows({ ...net, procs, worktrees, registry: pruneRegistry(procs), showAll: process.argv.includes('--all') });
  console.log(JSON.stringify(rows, null, 2));
}

if (process.argv.includes('--json')) await printJson();
else {
  process.on('exit', restoreScreen);
  out.write('\x1b[?1049h\x1b[?25l');
  if (input.isTTY) input.setRawMode(true);
  input.setEncoding('utf8');
  input.on('data', (chunk) => {
    for (const k of chunk.match(/\x1b\[[0-9;]*[A-Za-z~]|[\s\S]/g) ?? []) onKey(k);
    draw();
  });
  input.on('end', quit); // With its input gone nothing can press q, and this tool would become an orphan itself.
  input.resume();
  out.on('resize', draw);
  draw();
  await refresh({ fresh: true });
  setInterval(refresh, POLL_MS);
}
