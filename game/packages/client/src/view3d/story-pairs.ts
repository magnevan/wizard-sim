/** The way that faces the camera. */
const SOUTH = Math.PI / 2;
/** What becomes of the things of a story's people once it is over, by piece; only those a scene marks `live` change. Without a `p` it is gone; `rot` turns one that has a front to the camera. No imports: the build reads it too (kit-art-for.ts). */
export const AFTERWARDS: Readonly<Record<string, { readonly p?: string; readonly rot?: number }>> = {
  'dress.name-book': { p: 'dress.name-book-burnt' },
  ...Object.fromEntries(['tent', 'tent-hides', 'tent-branch', 'tent-boat', 'tent-boot', 'awning'].map((q) => [`dress.goblin-${q}`, { p: 'dress.tent-half-down', rot: SOUTH }])),
  'dress.loot-cart': { p: 'dress.cart-piled' }, 'dress.weapon-rack': { p: 'dress.hook-rack' }, 'dress.barrel': { p: 'dress.hide-rolls' }, 'dress.straw-bales': { p: 'dress.coin-chest', rot: SOUTH },
  'dress.grave-burst': { p: 'dress.grave-weighted' }, 'dress.coffin-lid': {},
  // (the lake's: the ferry leaves the shore, and is set down in the street where goblins had put a bed)
  'dress.fishing-boat': {}, 'dress.fallen-bed': { p: 'dress.fishing-boat', rot: SOUTH + 0.5 },
};
/** The ones that change before your eyes; the rest are seen to while nobody looks. */
export const AT_ONCE: readonly string[] = ['dress.name-book'];
/** u from the picture's middle past which nobody sees one change, on a wide screen too. */
export const UNSEEN = 42;
/** Is thing `p`, `d` u from the picture's middle, the later one of its pair now? Back at once when the story is told again (a new match, a rewind). */
export const changed = (was: boolean, ended: boolean, d: number, p: string): boolean => ended && (was || d > UNSEEN || AT_ONCE.includes(p));
