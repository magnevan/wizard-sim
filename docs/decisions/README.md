# Decisions

One file per decision, in two folders split by **who has the last word**. The [old log](log.md) holds every decision up to 2026-11-30 and is closed.

| | `design/` | `code/` |
|---|---|---|
| Test | Would a player or co-op partner notice if it were reversed? | Could it be reversed with nobody who plays noticing? |
| Written by | Claude, after the user decides (or as `proposed`, waiting for them) | Agents, as they build |
| Status when written | `accepted` when the user decided; `proposed` when Claude suggests | `accepted` at once; the user can veto any |

When one decision has both halves (a look the user chose and how the code gets it), write two records and link them. Process decisions (how the repo and its sessions work) are the user's, so they're design records.

**Writing one.** Copy [`_template-design.md`](_template-design.md) or [`_template-code.md`](_template-code.md) to `design/` or `code/` as `YYYY-MM-DD-short-slug.md`, fill it in, and run `node tools/docs-check/decisions.mjs` to check it. A later record that replaces one sets `supersedes:`, and the old one gets `status: superseded` and `superseded-by:`. Records aren't otherwise rewritten. A veto sets a code record to `rejected` with one line saying why.

**Pointers from code.** A comment that would tell the history of a choice (who asked, when, a quote, what lost) moves into a record, and the code keeps one line: `// why: code/2026-11-30-default-wave-portals`. Comments that state what the code must keep true stay in the code. `node tools/docs-check/check-links.mjs` checks the records and every `why:` pointer.

**Finding one.** `node tools/docs-check/decisions.mjs` writes `docs/decisions/index.md`, a list of every record by topic, with those waiting for the user first. The list stays on your machine: it isn't committed, because two branches that each add a record would clash on it. On GitHub, use the `design/` and `code/` folders (sorted by date) or search.
