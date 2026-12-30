// CI's side of the rule in rule.mjs: reads the pull request as it is now. Run by .github/workflows/fights.yml; by hand (needs gh):
//   node tools/fight-changes/check.mjs <pr number>
import { execFileSync } from 'node:child_process';
import { judge } from './rule.mjs';

const pr = Number(process.argv[2]);
if (!Number.isInteger(pr) || pr < 1) { console.error('usage: node tools/fight-changes/check.mjs <pr number>'); process.exit(2); }
const repo = process.env.GITHUB_REPOSITORY || 'magnevan/wizard-sim';
const api = (path) => JSON.parse(execFileSync('gh', ['api', `repos/${repo}/${path}`], { encoding: 'utf8', maxBuffer: 1 << 28 }));

const { body } = api(`pulls/${pr}`), files = [];
for (let page = 1; ; page++) {
  const got = api(`pulls/${pr}/files?per_page=100&page=${page}`);
  files.push(...got);
  if (got.length < 100) break;
}
const { ok, message } = judge({ body, files });
console.log(process.env.GITHUB_ACTIONS && !ok ? `::error title=Fights::${message}` : message);
process.exit(ok ? 0 : 1);
