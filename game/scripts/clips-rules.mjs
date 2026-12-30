// What stays on the `clips` branch (clips.mjs), and for how long. why: code/2026-12-30-recordings-are-replays
export const DAYS = 30, MOST_MB = 200;

/** When a clip goes (ISO), or null for one that is kept. */
export const goes = (clip) => (clip.keep ? null : new Date(Date.parse(clip.made) + DAYS * 864e5).toISOString());

/** The link to `of` ([clip id, which of its fights from 1][]) on the clips page, after its #; all of a clip's fights are named by the clip alone. */
export function linkOf(of, clips) {
  const parts = [];
  for (let i = 0; i < of.length;) {
    const [id] = of[i], n = clips.find((c) => c.id === id).fights.length, whole = of.length >= i + n && Array.from({ length: n }, (_, k) => k).every((k) => of[i + k][0] === id && of[i + k][1] === k + 1);
    parts.push(whole ? id : `${id}.${of[i][1]}`); i += whole ? n : 1;
  }
  return parts.join(',');
}
/** The fights that `names` (<clip id> or <clip id>.<n>) stand for. A clip's page reads a link that picks fights since it says `links`; an older one shows all it has. */
export const fightsOf = (names, clips) => names.flatMap((name) => {
  const [id, n] = name.split('.'), clip = clips.find((c) => c.id === id);
  if (!clip) throw new Error(`no clip ${id}`);
  if (!clip.links && (names.length > 1 || n !== undefined)) throw new Error(`${id} is from before links could pick fights: share it alone and whole, or make it again`);
  if (n !== undefined && !clip.fights[n - 1]) throw new Error(`${id} has ${clip.fights.length} fights, so no ${n}`);
  return n === undefined ? clip.fights.map((_, i) => [id, i + 1]) : [[id, Number(n)]];
});
/** The picked lists that still have something to show once only `stay` are there, newest first. */
export const sharesLeft = (shares, stay) => shares.map((s) => ({ ...s, of: s.of.filter(([id]) => stay.some((c) => c.id === id)) })).filter((s) => s.of.length)
  .map((s) => ({ ...s, link: linkOf(s.of, stay) })).sort((a, b) => b.made.localeCompare(a.made));

/**
 * Which clips stay. `clips`: { id, made, keep?, files: { path: hash } }, `size(hash)`: bytes. Those past their day go, then the
 * oldest that aren't kept while the files they share take more than MOST_MB. The newest always stays.
 */
export function sorted(clips, size, now = Date.now()) {
  const stay = clips.filter((c) => c.keep || Date.parse(goes(c)) > now).sort((a, b) => b.made.localeCompare(a.made)), gone = clips.filter((c) => !stay.includes(c));
  const bytes = () => [...new Set(stay.flatMap((c) => Object.values(c.files)))].reduce((n, h) => n + size(h), 0);
  while (bytes() > MOST_MB * 1e6) {
    const k = stay.findLastIndex((c, i) => i > 0 && !c.keep);
    if (k < 0) break;
    gone.push(...stay.splice(k, 1));
  }
  return { stay, gone, bytes: bytes() };
}
