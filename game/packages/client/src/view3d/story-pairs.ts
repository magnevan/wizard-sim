/** What becomes of the things of a story's people once it is over, by piece; only those a scene marks `live` change. No imports: the build reads it too (kit-art-for.ts). */
export const AFTERWARDS: Readonly<Record<string, string>> = {
  'dress.name-book': 'dress.name-book-burnt',
  ...Object.fromEntries(['tent', 'tent-hides', 'tent-branch', 'tent-boat', 'tent-boot', 'awning'].map((q) => [`dress.goblin-${q}`, 'dress.tent-half-down'])),
  'dress.loot-cart': 'dress.cart-piled', 'dress.weapon-rack': 'dress.hook-rack', 'dress.barrel': 'dress.hide-rolls', 'dress.straw-bales': 'dress.coin-chest',
  'dress.grave-burst': 'dress.grave-weighted',
};
/** The ones that change before your eyes; the rest are seen to while nobody looks. */
export const AT_ONCE: readonly string[] = ['dress.name-book'];
