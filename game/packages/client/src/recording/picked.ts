/**
 * The fights a link has picked. On the clips page (public/clips/) a link may name fights of several clips, `#<clip>.<n>,<clip>` (the
 * n-th fight of one, all of another; `@<clip>.<n>` after it says which to begin with), and each clip's page then offers just those. Each clip is a page of its own with its own build,
 * so going to another's fight opens that page, with the same link. why: code/2026-12-30-recordings-are-replays
 */
import type { Listed } from './main';

/** One fight of the dropdown. `here`: it is this page's. `on`: the one to begin with. */
export interface Pick { title: string; clip: string; n: number; here?: Listed; on?: boolean }

/** `<clip>.<n>` or `<clip>`, comma separated: n from 1, 0 for all of it; and which of them to begin with. Anything else is no link (null). */
export function readLink(hash: string): { of: { clip: string; n: number }[]; at: string } | null {
  const [what, at = ''] = hash.replace(/^#/, '').split('@'), parts = what.split(',').map((p) => /^([a-z0-9-]+)(?:\.([1-9]\d?))?$/.exec(p));
  return parts.every((m) => m) ? { of: parts.map((m) => ({ clip: m![1], n: Number(m![2] ?? 0) })), at } : null;
}

/** The page of `p`, one of what this link picked. */
export const linkTo = (p: Pick): string => `../${p.clip}/${location.hash.split('@')[0]}@${p.clip}.${p.n}`;

/** What to offer on this page, whose own fights are `own`: they, unless it was opened by a link that picked some. */
export async function picked(own: Listed[], { pathname, hash } = location): Promise<Pick[]> {
  const me = pathname.split('/').at(-2) ?? '', all = own.map((here, i) => ({ title: here.title, clip: me, n: i + 1, here })), link = readLink(hash);
  if (!link?.of.some((l) => l.clip === me)) return all;
  // (a clip that has gone, or doesn't come, is left out)
  const names = new Map(await Promise.all([...new Set(link.of.map((l) => l.clip))].filter((c) => c !== me).map(async (c): Promise<[string, string[]]> => {
    try { const r = await fetch(`../${c}/clip.json`); return [c, r.ok ? ((await r.json()) as { fights: string[] }).fights : []]; } catch { return [c, []]; }
  })));
  const from = (clip: string): Pick[] => (clip === me ? all : (names.get(clip) ?? []).map((title, i) => ({ title, clip, n: i + 1 })));
  const out = link.of.flatMap(({ clip, n }) => from(clip).filter((p) => !n || p.n === n)).map((p) => ({ ...p }));
  const on = out.find((p) => p.here && `${p.clip}.${p.n}` === link.at) ?? out.find((p) => p.here);
  if (!on) return all;
  on.on = true;
  return out;
}
