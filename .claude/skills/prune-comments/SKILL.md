---
name: prune-comments
description: Prune the comments in one slice of the game code (a folder or a few files). Sorts every comment into keep, delete or move; moves history into decision records with why pointers, turns excuses into hack notes with issues, and proves no code changed. Use when the user asks for a comment pass, or to repeat the clean-up on an area that has grown history comments.
---

# Prune comments

The rule this enforces (`game/CLAUDE.md`, Comments): **a comment says what holds, not how it came to be.** History goes in a decision record (`docs/decisions/`, see its README), and the code keeps a one-line `why:` pointer where it needs one. The ratchet (`npm run check:comments`) stops history comments growing back.

## 0. Scope

One slice per run: a folder or a few files, roughly 300 to 1,500 comment lines. Start from a clean tree and note the base commit (`git rev-parse HEAD`). See where history sits: `node scripts/comments.mjs list history <path>` (from `game/`). That lists only dated or "the user" lines; you still read every comment in the slice.

**How to cover a big slice.** History: `list history`, plus a grep for round ids, "used to", "was", "now" and deleted file names. Tautologies and stale contracts need reading. On a slice too big to read whole, take it one file at a time and say in the report which files were read in full. The first pass (2026-11-30) cleared history everywhere but didn't sweep tautologies.

**Outside `game/`** (for example `tools/spell-atlas/rules-c.js`): the counter and `same-code` only cover `game/`. Prove such a change through its generated copy inside `game/`, or with `git diff --word-diff`.

**Shader comments count.** `//` and `/* */` comments inside GLSL template strings follow the same rules. The counter sees them, and `same-code` ignores them, while still catching any change to the shader code itself.

**Deleted files.** Before sorting, grep the slice for paths and names that no longer exist (the pixel game took `view.ts`, `view-structures.ts`, `art/vfx.ts`, `art/kit.ts`, `camera.ts`, `main.ts`, `fx3d.html` and others with it). A comment that points there is stale.

**Generated files** (`*.gen.ts`, `*.gen.js`, anything whose header says it's generated) are never edited. Fix their comments at the source and regenerate. For example, `packages/rules/src/rules-c.gen.js` comes from `tools/spell-atlas/rules-c.js` through `npm run sync-rules`, so that source is its own slice. The counter skips generated files.

## 1. Sort every comment

| Kind | What it looks like | Action |
|---|---|---|
| **Rule** | What the code must keep true: invariants, units, order, determinism, purity, why it isn't the obvious code, what breaks if changed | **Keep.** Trim any history out of it. |
| **Contract** | A docblock on an export, a config field or a type: what it is, its unit, its range | **Keep**, trimmed. Don't repeat numbers that live in `config.ts`. |
| **Tautology** | Says what the name or the line already says | **Delete.** |
| **Stale** | Names a file, function or behaviour that no longer exists or no longer works that way | **Check first** (grep, read the code). Then delete it, or correct it if what it should say is a rule. |
| **Design history** | The user's words or design calls: a date, "the user", a quote, a round, a look that was rejected | **Move to a design record** (below). |
| **Code history** | Engineering history: a perf number, what was tried, the bug that caused it | **Move to a code record** if it's still informative, meaning someone could plausibly undo it. Otherwise **delete.** |
| **Pointer** | A link or path to a dated exploration, thread or decision (`docs/explorations/2026-11-04-….md`) | **Keep** if it points to the reason this code is the way it is. It is a `why:` in other words. Delete it only if it points nowhere useful any more. The counter ignores dates inside docs paths. |
| **Plan** | A roadmap note: "part of milestone 1", "step 2b brings this to 0", "later: …" | A plan that has passed or changed is **stale**. A live one belongs in its thread's Next list or an issue: **move it there** (or check it's already there) and delete it from the code. |
| **Excuse** | Explains away a shortcut, a known-wrong behaviour or a hack | **Keep one line, `// hack: #<n> <what's wrong>`, and file an issue** for it (the `file` skill's rules, one issue per distinct problem). Don't fix the code. |

## 2. Moving history

- **The usual case is a rule with a history tag** ("(spell audit, 2026-11-11)", "the user: …" tacked onto a rule): strip the tag and keep the rule. Most dated facts are already in `docs/decisions/log.md`.
- **Code often paraphrases the user.** If the original quote is recorded, deleting the paraphrase is enough; don't copy a paraphrase into a record as if it were a quote.
- **Check before writing.** Grep `docs/decisions/` (`log.md`, `design/`, `code/`) and `docs/explorations/` for the quote or the fact. If it's already recorded, word for word for quotes, just delete it from the code.
- **Recorded counts wherever the docs point.** A quote whose only home is a data file the docs point to (`content/audio/lab-notes.json`, an artifact db recorded in a tool's README) is recorded.
- **Per-item logs** ("settled 2026-11-14: take 2", one per line) collapse into one pointer to the dated exploration that lists them.
- **Group.** One record per feature or subject, not one per comment. Add to an existing record on the same subject before making a new one.
- **A backfilled record** is named and dated by when the decision was made (the comment's date), not today. Its status is `accepted`, its topic comes from `TOPICS` in `tools/docs-check/decisions.mjs`, and its **Record** line (both templates have one) ends with "Backfilled 2026-MM-DD from `path/file.ts`." Use the templates in `docs/decisions/`.
- **The user's words are copied exactly**, with where they said it. Never paraphrase a quote, and never drop one: if no record fits, put it in the dated exploration it came from.
- **Pointers.** Add `why: design/…` or `why: code/…` (inside the remaining comment, or as its own line) only where the reason protects the code from a plausible "simplification". Most moved comments need no pointer.

## 3. Never change code

Only comments change, plus new or edited docs. Don't reflow code, rename anything or fix a bug you spot; file it instead. Keep `/** */` blocks on the declaration they describe, and never two in a row. Moving a docblock that was left above the wrong declaration, or merging two stacked ones, is a comment-only change and is allowed.

Kept comments: short, present tense, what holds. No dates, no "the user", no "now" or "used to".

**Method that works:** write the edits as one JSON list (Write tool, never PowerShell `Set-Content`, which adds a BOM), apply it with `npm run edit-replace -- <file.json>`, and run `same-code`. Repeat until clean. Use Edit for files with mixed line endings. For an excuse comment, run the issue duplicate check as its own command before filing.

## 4. Verify

From `game/`:
- `node scripts/comments.mjs same-code <base>`: must report that every changed code file differs only in comments.
- `npx tsc -p packages/<pkg>` for each package touched.
- `node scripts/comments.mjs check`, then `node scripts/comments.mjs baseline` to lock in the lower counts. Commit the baseline with the slice.

Also from `game/`, because the worktree guard refuses `cd`, so these take the repo root as `..`:
- `node ../tools/docs-check/decisions.mjs ..`, to rebuild the index. Only needed when records changed.
- `node ../tools/docs-check/check-links.mjs ..`: 0 broken links, 0 decision problems.

The full `npm run check` runs once a batch of slices is done.

## 5. Commit and report

One commit per slice. The message gives the slice, the comment lines and history lines before and after (`node scripts/comments.mjs count`; rewording keeps the line count, so the history count is the one to watch), the records created or extended, and the issues filed. Write the message to a file and run `git commit -F <file>`: an inline multi-line message breaks on apostrophes in PowerShell.

Report back with:
- the counts;
- a table of every user quote moved (file → record), for the user to skim;
- the issues filed;
- anything you weren't sure how to sort. Leave unsure comments in place and list them.
