// The rule for changes that fights feel, as plain functions (check.mjs runs it in CI). A pull request that rewrites part of the
// rules every fight is played by must tag a decision record with what it touches (`fights:`, docs/decisions/README.md), which puts it
// in the log of each rated fight, or say in its description `No fights changed: <why>`.
// why: code/2026-12-30-a-check-for-untagged-fight-changes
import { shown } from '../pr-pictures/rule.mjs';

// what a made fight is played by: the numbers, spells, statuses, walls and the enemies' ways. The stories and lands have files of their own.
const RULES = ['archetypes', 'auras', 'blows', 'body-ticks', 'cast', 'casters', 'challenge', 'compile', 'config', 'effects', 'elements', 'enemies', 'enemy-magic', 'guards', 'hands', 'held', 'hit', 'hold', 'hunt',
  'hurl', 'jobs', 'missiles', 'open-ground', 'sink', 'step', 'structures', 'surfaces', 'thorns', 'wallblow', 'walls', 'war-drum', 'wards', 'zones'];
const FELT = new RegExp(`^game/packages/(sim/src/(${RULES.join('|')})\\.ts|rules/src/.+)$`);
/** Fewer lines than this taken out or rewritten pass: a new enemy or story hooks into these files with a line or two. */
export const FEW = 3;
/** But one line of the numbers is a rebalance. */
const NUMBERS = 'game/packages/sim/src/config.ts';

/** `files`: as GitHub lists them, { filename, deletions, patch, status }. */
export const rewritten = (files) => files.filter((f) => FELT.test(f.filename) && f.deletions > 0);
// (a new one: the log dates a record by the commit that brought it)
export const tagged = (files) => files.some((f) => /^docs\/decisions\/(design|code)\/[^_].*\.md$/.test(f.filename) && f.status === 'added' && /^\+fights:\s*\S/m.test(f.patch ?? ''));

const NONE = /^[\s>*_-]*no fights changed[*_]*[ \t]*:[*_]*[ \t]*(.*)$/im;

/** Judge a pull request: `{ ok, message }`. */
export function judge({ body, files }) {
  const felt = rewritten(files), lines = felt.reduce((n, f) => n + f.deletions, 0);
  if (lines < FEW && !felt.some((f) => f.filename === NUMBERS)) return { ok: true, message: 'The rules that fights are played by are as they were.' };
  if (tagged(files)) return { ok: true, message: 'A decision record is tagged with what this changes in fights.' };
  const why = NONE.exec(shown(body))?.[1].trim() ?? null;
  if (why !== null && why.replace(/[^\p{L}\p{N}]/gu, '').length >= 8) return { ok: true, message: `No fights changed: ${why}` };
  const names = felt.map((f) => f.filename.replace(/^.*\/src\//, ''));
  return { ok: false, message: `This PR rewrites rules that fights are played by (${names.slice(0, 4).join(', ')}${names.length > 4 ? `, and ${names.length - 4} more` : ''}). If fights go differently, add "fights: [what it touches]" to the head of a new decision record (docs/decisions/README.md, "Changes that a fight feels"). If not, write a line "No fights changed: <why>" in the description${why === null ? '' : ', with a reason'}.` };
}
