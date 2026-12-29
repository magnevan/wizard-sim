// Has this workflow already checked this very code on the same branch? Run by .github/workflows/same-code.yml before a
// slow check: node tools/ci/same-code.mjs   (needs GH_TOKEN, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_OUTPUT)
// tools/pr-pictures/add.mjs pushes two commits that leave the files as they were, which starts every check again. So this
// looks back from the PR's head for a commit with the same tree whose own run of this workflow counts, waits for that
// run if it is still going, and writes `same=true` if it passed. If it failed, this fails too, with the link. With no
// such run, or one still going after 40 minutes, it writes `same=false` and the check runs in full, as it does when somebody re-runs this one by hand.
// why: code/2026-12-29-checks-in-parts
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const BACK = 24;               // commits looked back, two for each call of add.mjs
const FRESH_MS = 3 * 3600e3;   // a run checks the PR merged into main as main was then: an older one says too little
const WAIT_MS = 40 * 60e3, POLL_MS = 20e3;

/** The earlier commits, newest first, that hold the same files as `head`. `commits`: sha -> { tree, parent }. */
export function sameTree(head, commits) {
  const out = [], tree = commits.get(head)?.tree;
  for (let sha = commits.get(head)?.parent, i = 0; tree && sha && i < BACK; i++, sha = commits.get(sha)?.parent) if (commits.get(sha)?.tree === tree) out.push(sha);
  return out;
}

/** Whether a run checked anything itself: one that only took another's result has skipped all but the look back. */
export const checked = (jobs) => jobs.some((j) => !/^same\b/.test(j.name) && j.conclusion !== 'skipped');

/** What an earlier run says about this one: 'passed', 'failed', 'wait' or 'nothing' (cancelled, or too old). */
export function verdict(run, now = Date.now()) {
  if (now - Date.parse(run.created_at) > FRESH_MS) return 'nothing';
  if (run.status !== 'completed') return 'wait';
  if (run.conclusion === 'success') return 'passed';
  return ['failure', 'timed_out', 'startup_failure'].includes(run.conclusion) ? 'failed' : 'nothing';
}

async function main() {
  const { GH_TOKEN, GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: id, GITHUB_RUN_ATTEMPT: attempt, GITHUB_EVENT_NAME: event, GITHUB_OUTPUT } = process.env;
  const say = (same, why) => { console.log(why); appendFileSync(GITHUB_OUTPUT, `same=${same}\n`); };
  if (event !== 'pull_request') return say(false, `a ${event} run always checks in full`);
  if (Number(attempt) > 1) return say(false, 're-run by hand: checking in full');
  const api = async (path) => {
    const r = await fetch(`https://api.github.com/repos/${repo}/${path}`, { headers: { authorization: `Bearer ${GH_TOKEN}`, accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  };
  try {
    const me = await api(`actions/runs/${id}`);
    const commits = new Map((await api(`commits?sha=${me.head_sha}&per_page=100`)).map((c) => [c.sha, { tree: c.commit.tree.sha, parent: c.parents[0]?.sha }]));
    for (const sha of sameTree(me.head_sha, commits)) {
      const runs = (await api(`actions/workflows/${me.workflow_id}/runs?head_sha=${sha}&event=pull_request&per_page=20`)).workflow_runs;
      let run = runs.find((r) => r.head_branch === me.head_branch && r.id !== me.id);
      if (!run || !checked((await api(`actions/runs/${run.id}/jobs?per_page=100`)).jobs)) continue;
      let v = verdict(run);
      if (v === 'wait') console.log(`the same code is being checked in ${run.html_url}: waiting for it`);
      for (const end = Date.now() + WAIT_MS; v === 'wait' && Date.now() < end;) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        run = await api(`actions/runs/${run.id}`);
        v = verdict(run);
      }
      if (v === 'wait') break;
      if (v === 'passed') return say(true, `the same code passed in ${run.html_url}`);
      if (v === 'failed') { console.log(`::error::the same code failed in ${run.html_url} (re-running this check runs it in full)`); process.exitCode = 1; return; }
    }
    say(false, 'no earlier run says how this code does: checking in full');
  } catch (e) { say(false, `couldn't look for an earlier run (${e.message}): checking in full`); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
