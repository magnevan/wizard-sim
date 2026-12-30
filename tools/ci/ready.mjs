// Are all of a pull request's checks green? Run by .github/workflows/ready.yml each time one of them ends:
//   HEAD_SHA=<sha> node tools/ci/ready.mjs   (needs GH_TOKEN, GITHUB_REPOSITORY; RUN_ID is the run that just ended; DRY=1 only prints)
// Writes one commit status, `ready to merge`, which is the only thing GitHub waits for before it merges a PR by itself.
// It can't wait for the checks themselves: some only run for some files, and some skip their slow jobs (same-code.mjs),
// and GitHub waits for ever on a required check that never reports.
// why: code/2026-12-30-one-status-for-all-checks
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const CONTEXT = 'ready to merge';
/** The user's veto (docs/tasks.md): a PR that carries this label is never ready. */
export const HOLD = 'agent:hold';
/** The workflows that run on every PR, by name: until each has a run, nothing is ready. The others count when they have one. */
export const ALWAYS = ['Check', 'Net check', 'Browser check', 'Frame cost', 'Pictures'];

/** What a commit's runs say together. Of each workflow only the newest run counts. `labels`: those of its open PRs. */
export function ready(runs, labels = []) {
  if (labels.includes(HOLD)) return { state: 'pending', description: `on hold: the label ${HOLD}` };
  const newest = new Map();
  for (const r of runs) if (!newest.has(r.name) || r.id > newest.get(r.name).id) newest.set(r.name, r);
  const all = [...newest.values()], names = (l) => l.map((r) => r.name).sort().join(', ');
  const red = all.filter((r) => r.status === 'completed' && !['success', 'skipped', 'neutral'].includes(r.conclusion));
  if (red.length) return { state: 'failure', description: `not green: ${names(red)}`, url: red[0].html_url };
  const waiting = [...all.filter((r) => r.status !== 'completed'), ...ALWAYS.filter((n) => !newest.has(n)).map((name) => ({ name }))];
  if (waiting.length) return { state: 'pending', description: `waiting for ${names(waiting)}` };
  return { state: 'success', description: `${all.length} checks green` };
}

async function main() {
  const { GH_TOKEN, GITHUB_REPOSITORY: repo, HEAD_SHA: sha, RUN_ID, DRY, GITHUB_STEP_SUMMARY } = process.env;
  const api = async (path, body) => {
    const r = await fetch(`https://api.github.com/repos/${repo}/${path}`, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { authorization: `Bearer ${GH_TOKEN}`, accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
    return r.json();
  };
  const look = async () => (await api(`actions/runs?head_sha=${sha}&event=pull_request&per_page=100`)).workflow_runs;
  let runs = await look();
  // the list can lag behind the run whose end started this, and after the last one nothing would look again
  for (let i = 0; RUN_ID && i < 6 && runs.find((r) => r.id === Number(RUN_ID))?.status !== 'completed'; i++) {
    await new Promise((r) => setTimeout(r, 10e3));
    runs = await look();
  }
  const labels = (await api(`commits/${sha}/pulls`)).filter((p) => p.state === 'open').flatMap((p) => p.labels.map((l) => l.name));
  const { state, description, url } = ready(runs, labels);
  const line = `${sha.slice(0, 8)} ${state}: ${description}`;
  console.log(line);
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `${line}\n`);
  if (!DRY) await api(`statuses/${sha}`, { state, context: CONTEXT, description: description.slice(0, 140), ...(url && { target_url: url }) });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
