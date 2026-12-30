// The rule for pictures on a pull request, as plain functions (check.mjs runs it in CI, add.mjs writes to fit it).
// A description passes with a picture that shows, or with a line `No pictures: <why>`. When the PR changes files
// that draw the game, that line must also end with `Reviewer agreed.`, so somebody else has said yes to it.
// why: design/2026-12-22-pictures-on-prs

// what a player sees: the client, its assets and the maps. Tests never draw anything.
const DRAWS = [/^game\/packages\/client\//, /^game\/content\/(assets|maps|generated)\//];
const NEVER = [/(^|\/)tests?\//, /\.(test|spec)\.\w+$/, /\.md$/, /(^|\/)(package(-lock)?|tsconfig)\.json$/];

export const drawsTheGame = (path) => DRAWS.some((r) => r.test(path)) && !NEVER.some((r) => r.test(path));

// Whichever starts first wins, as on GitHub: a comment, a fenced block (in a list or a quote too), <pre>/<code>, a code span.
const HIDDEN = /<!--[\s\S]*?(?:-->|$)|^[ \t>]*(?:[-*+][ \t]+|\d+[.)][ \t]+)?(`{3,}|~{3,})[^\n]*(?:\n(?![ \t>]*\1)[^\n]*)*(?:\n[^\n]*)?|<(pre|code)\b[^>]*>[\s\S]*?(?:<\/\2>|$)|(?<!`)(`+)(?!`)(?:(?!\n[ \t]*\n)[\s\S])*?(?<!`)\3(?!`)/gim;

/** The description as GitHub shows it: no comments, no code. */
export const shown = (body) => (body ?? '').replace(/\r/g, '').replace(HIDDEN, (m) => (m.startsWith('<!--') ? '' : 'code'));

const BADGE = /shields\.io|\/badge(s)?[./]/i;

/** The pictures and videos in a description. */
export function pictures(body) {
  const text = shown(body);
  const urls = [
    ...[...text.matchAll(/!\[[^\]]*\]\(\s*<?(https:\/\/[^\s)>]+)/g)].map((m) => m[1]),
    ...[...text.matchAll(/<(?:img|video)\b[^>]*?\bsrc\s*=\s*["']?(https:\/\/[^\s"'>]+)/gi)].map((m) => m[1]),
    // a video dropped on GitHub is a bare address on its own line
    ...[...text.matchAll(/^\s*(https:\/\/github\.com\/user-attachments\/assets\/\S+)\s*$/gm)].map((m) => m[1]),
  ];
  return urls.filter((u) => !BADGE.test(u));
}

/** A picture whose markdown was turned into a code span or a plain link on its way to GitHub, so it doesn't show. */
export const brokenPicture = (body) =>
  /\]\(\s*`+\s*https:\/\/\S+\.(png|jpe?g|webp|gif)\b/i.test(body ?? '')
  || /(^|[^!])\[[^\]]*\]\(https:\/\/raw\.githubusercontent\.com\/\S+\.(png|jpe?g|webp|gif)\)/im.test(body ?? '');

const NO_PICTURES = /^[\s>*_-]*no pictures[*_]*[ \t]*:[*_]*[ \t]*(.*)$/im;
// its own sentence or bracket, so that "not yet reviewer agreed" isn't a yes
const AGREED = /[.;(][\s*_]*reviewer agreed\b[.)\s*_]*$/i;

/** The `No pictures:` line: its reason and whether the reviewer agreed, or null. */
export function noPictures(body) {
  const m = NO_PICTURES.exec(shown(body));
  if (!m) return null;
  const why = m[1].trim();
  return { why: why.replace(AGREED, '').trim(), agreed: AGREED.test(why) };
}

const HOW = 'Add them with: node tools/pr-pictures/add.mjs --before <still> --after <still>';

/** Judge a pull request: `{ ok, message }`. */
export function judge({ body, files }) {
  const n = pictures(body).length;
  if (n) return { ok: true, message: `${n} picture${n > 1 ? 's' : ''} in the description.` };
  if (brokenPicture(body)) return { ok: false, message: `The description has a picture that doesn't show: its markdown was broken on the way to GitHub. ${HOW}` };
  const none = noPictures(body);
  const drawn = files.filter(drawsTheGame);
  const touched = `This PR changes files that draw the game (${drawn.slice(0, 3).join(', ')}${drawn.length > 3 ? `, and ${drawn.length - 3} more` : ''})`;
  if (!none) return { ok: false, message: `No picture in the description. ${HOW}. If there is nothing to show, write a line "No pictures: <why>" instead${drawn.length ? '. ' + touched + ', so that line also needs "Reviewer agreed." at its end' : ''}.` };
  if (none.why.replace(/[^\p{L}\p{N}]/gu, '').length < 8) return { ok: false, message: 'The "No pictures:" line needs a reason, such as "No pictures: only changes tests".' };
  if (drawn.length && !none.agreed) return { ok: false, message: `${touched}. Add a picture, or have the reviewer agree there is nothing to show and end the line with "Reviewer agreed.": "No pictures: ${none.why.replace(/\.$/, '')}. Reviewer agreed."` };
  return { ok: true, message: `No pictures: ${none.why}` };
}
