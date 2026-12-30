// What stays on the `clips` branch (clips.mjs), and for how long. why: code/2026-12-30-recordings-are-replays
export const DAYS = 30, MOST_MB = 200;

/** When a clip goes (ISO), or null for one that is kept. */
export const goes = (clip) => (clip.keep ? null : new Date(Date.parse(clip.made) + DAYS * 864e5).toISOString());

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
