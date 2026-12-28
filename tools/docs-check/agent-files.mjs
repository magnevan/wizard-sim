// Keeps one set of rules for every agent: CLAUDE.md files and .claude/ hold them, and the root AGENTS.md (which Codex loads)
// only points there. Fails when a second copy is committed. Usage: node tools/docs-check/agent-files.mjs [repo root]
// why: code/2026-12-28-one-set-of-agent-rules
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] ?? '.';
const MOST = 3000;   // characters: room for pointers, not for a copy of the rules
const git = spawnSync('git', ['ls-files'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
if (git.status !== 0) { console.error(git.stderr || 'git ls-files failed'); process.exit(1); }
const files = git.stdout.split('\n');

const wrong = files.filter((f) => /(^|\/)AGENTS(\.override)?\.md$/i.test(f) && f !== 'AGENTS.md')
  .map((f) => `${f}: put the rule in that folder's CLAUDE.md; only the root has an AGENTS.md`);
if (files.some((f) => f.startsWith('.agents/'))) wrong.push('.agents/: skills live in .claude/skills/ only');
if (!files.includes('AGENTS.md')) wrong.push('AGENTS.md: missing, so Codex would start without any rules');
else {
  const text = readFileSync(join(root, 'AGENTS.md'), 'utf8');
  if (text.length > MOST) wrong.push(`AGENTS.md: ${text.length} characters, at most ${MOST}; it points to CLAUDE.md, so put rules there`);
  if (!text.includes('read all of `CLAUDE.md`')) wrong.push('AGENTS.md: no longer tells the agent to "read all of `CLAUDE.md`"');
}
for (const w of wrong) console.error(w);
console.log(wrong.length ? `${wrong.length} problem(s) with the agent files` : 'agent files: one set of rules');
process.exit(wrong.length ? 1 : 0);
