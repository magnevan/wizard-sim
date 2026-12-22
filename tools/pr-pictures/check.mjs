// CI's side of the rule in rule.mjs: reads the pull request as it is now and fails when it has neither a picture
// nor a good "No pictures:" line. Run by .github/workflows/pictures.yml; by hand (needs gh):
//   node tools/pr-pictures/check.mjs <pr number>
import { execFileSync } from 'node:child_process';
import { judge } from './rule.mjs';

const pr = Number(process.argv[2]);
if (!Number.isInteger(pr) || pr < 1) { console.error('usage: node tools/pr-pictures/check.mjs <pr number>'); process.exit(2); }
const repo = process.env.GITHUB_REPOSITORY || 'magnevan/wizard-sim';
const api = (path) => JSON.parse(execFileSync('gh', ['api', `repos/${repo}/${path}`], { encoding: 'utf8', maxBuffer: 1 << 28 }));

const { body } = api(`pulls/${pr}`);
const files = [];
for (let page = 1; ; page++) {
  const got = api(`pulls/${pr}/files?per_page=100&page=${page}`);
  files.push(...got.map((f) => f.filename));
  if (got.length < 100) break;
}
const { ok, message } = judge({ body, files });
console.log(process.env.GITHUB_ACTIONS && !ok ? `::error title=Pictures::${message}` : message);
process.exit(ok ? 0 : 1);
