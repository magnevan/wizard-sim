/**
 * What keeps a sound you hear a hundred times from being the same sound a hundred times. Four things, all of them small:
 *
 * - Takes come off a shuffled deck: none comes back until the others have been heard, and never twice running.
 * - A sound is a few parts (the blade, the sleeve, the thud), each with its own deck, so three takes of three make 27.
 * - Each part moves a little on its own: pitch, level, brightness, and when it comes in.
 * - The more often one sound has been heard in the last seconds, the quieter it gets. A warning meant for you never does.
 *
 * why: design/2026-12-26-no-sound-twice-the-same
 */
import type { Plan } from './recipes';
import type { Rand } from './variation';

export const VARY = {
  /** Pitch, cents either way: of the whole sound, and of each part by itself. */
  whole: 70, part: 45,
  /** Level, dB either way: the same. */
  loud: 1, partLoud: 1.4,
  /** The latest a part after the first comes in, s: enough to change how they meet, too short to hear as two sounds. */
  late: 0.014,
  /** The dullest a part gets, Hz: from there to fully open, as if from another angle. */
  dull: 7000, open: 20000,
  /** A sound's weariness: it halves in `rest` s, starts to tell after `free` plays, and takes at most this many dB off, `yours` where the sound is about you. */
  rest: 2.5, free: 3, each: 0.7, most: 6, yours: 3,
} as const;

/** Sounds with many takes, each take's level against the others: made at different times, they would stand out otherwise. */
export const TAKES = {
  'archer-draw': [1.2, 0.84, 0.93, 0.99],
  'archer-loose': [1.06, 0.94, 0.69, 0.52],
  'brute-slam': [1.06, 0.94, 1.28, 1.34],
  'brute-swing': [1.02, 0.98, 1.4, 1.47],
  'brute-windup': [1.03, 0.97, 1.03, 0.9],
  'fire-burst': [1.09, 0.98, 0.93, 0.63, 0.73, 0.65],
  'goblin-hit': [0.89, 1.1, 1.02, 1.12, 1.22, 1.13],
  'goblin-swing': [0.97, 1.1, 0.94, 1.23, 1.19],
  'goblin-windup': [1.1, 0.85, 1.12, 0.95, 1.44, 1.29],
  'scuff': [0.83, 1.55, 0.84, 0.92],
  'shield-bash': [1.02, 0.98, 1.42, 1.27],
  'shield-windup': [0.98, 1.02, 0.93, 1.09],
  'sleeve': [1.22, 0.89, 1.17, 0.75, 1.04],
  'sp-blink': [1.09, 0.78, 1.13, 0.84, 0.8],
  'sp-charge-full': [0.99, 0.99, 1.02],
  'sp-hit-earth': [0.87, 1.26, 0.87, 0.83, 0.9, 0.85],
  'sp-hit-fire': [0.95, 1.02, 1.01, 1.03],
  'sp-lands-ice': [1.05, 1.01, 0.93],
  'sp-missile-lands-earth': [1.22, 1.18, 0.6, 1.23, 1.31, 0.97],
  'sp-missile-lands-fire': [0.94, 1.09, 0.97, 0.9, 0.83, 0.92],
  'sp-nova-arcane': [0.97, 1.03, 1.0],
  'sp-nova-cold': [0.98, 1.01, 1.01, 0.83, 1.0],
  'sp-nova-earth': [1.0, 1.06, 0.94, 1.04, 0.96],
  'sp-nova-fire': [0.95, 1.19, 0.98, 0.86],
  'sp-nova-fire-big': [0.86, 1.14],
  'sp-nova-ice': [1.13, 0.92, 1.12, 0.83],
  'sp-nova-ice-big': [1.13, 0.87],
  'sp-nova-lightning': [1.02, 1.1, 0.88, 0.85, 0.92],
  'sp-nova-shield': [0.94, 1.06],
  'sp-nova-sigil': [0.94, 1.06],
  'sp-nova-water': [0.96, 1.04, 1.0, 0.84, 0.85],
  'sp-place-earth': [0.92, 1.08],
  'sp-place-fire': [1.11, 0.89],
  'sp-place-water': [1.02, 0.98],
  'sp-self-earth': [1.0, 1.0],
  'sp-self-fire': [0.96, 1.04],
  'sp-self-water': [0.95, 1.05],
  'sp-throw-earth': [1.0, 1.06, 0.95, 1.1, 0.98],
  'sp-throw-fire': [1.04, 0.96, 1.0, 0.99, 0.96],
  'spell-shield-self': [1.03, 0.99, 0.99],
  'spell-sigil-self': [0.95, 0.99, 1.06],
  'sword-hit': [0.97, 1.05, 0.98, 1.2, 0.86, 1.3],
  'sword-sweep': [1.02, 0.94, 1.04],
  'sword-swing': [1.05, 0.98, 0.97, 1.16, 0.91, 0.94],
  'thud': [1.17, 1.1, 0.91, 0.86],
  'ballista-aim': [1.0, 0.94, 1.06],
  'ballista-hit': [0.96, 1.04, 0.98, 0.85],
  'ballista-loose': [1.02, 0.95, 1.02],
  'ballista-reload': [1.2, 0.8],
  'bees-die': [1.06, 0.94],
  'bees-sting': [1.12, 0.89, 0.99],
  'drum-beat': [1.01, 0.99, 0.93, 0.92, 1.03, 1.11],
  'drum-break': [0.92, 1.08],
  'hive-stir': [0.99, 1.01],
  'pot-burst': [1.07, 0.95, 1.05, 0.93],
  'pot-throw': [0.92, 1.29, 0.79],
  'pot-windup': [1.12, 0.99, 0.88],
  'guard-breaks': [1.15, 0.87],
  'rock-stops': [0.79, 1.4, 0.78],
  'shield-crack': [0.9, 1.11],
  'shield-knock': [1.2, 0.85, 1.16, 1.0, 0.83],
  'wheel-block': [1.06, 1.0, 0.86, 1.08],
  'wheel-shove': [1.04, 0.98, 0.99],
  'wheel-windup': [1.15, 1.09, 0.76],
  'buy': [0.97, 1.13, 0.9],
  'camp-made': [1.14, 0.86],
  'camp-rise': [0.98, 1.02],
  'camp-sit': [1.0, 0.89, 1.1],
  'coins': [0.89, 1.07, 1.02, 1.02],
  'horse': [0.97, 0.78, 1.06, 1.19],
  'trap-bells-ring': [0.96, 1.03, 1.01],
  'trap-bells-set': [0.93, 1.07],
  'trap-snare-set': [1.02, 0.98],
  'trap-snare-snap': [1.11, 0.89],
  'trap-take': [1.27, 0.73],
  'wagon-creak': [0.77, 1.19, 1.04],
  'foot-dirt': [1.06, 0.96, 0.87, 1.09, 0.99, 1.06, 1.05, 0.93],
  'foot-grass': [0.97, 1.04, 0.92, 0.91, 1.01, 1.03, 1.04, 1.08],
  'foot-leaves': [0.93, 1.12, 0.91, 0.9, 1.05, 0.98, 1.13, 0.97],
  'foot-snow': [0.97, 1.01, 0.99, 0.97, 1.09, 0.96, 1.07, 0.94],
  'foot-water': [0.98, 1.07, 0.98, 0.93, 1.06, 1.0],
  'steam-boil': [0.8, 1.2],
  'steam-puff': [1.01, 1.02, 0.92, 1.05],
  'arrow-body': [1.03, 1.11, 1.13, 1.1, 1.03, 0.6],
  'arrow-ground': [1.06, 1.16, 1.03, 0.79, 0.96],
  'arrow-wall': [1.08, 0.87, 1.07, 0.97],
  'foot-planks': [0.97, 0.92, 0.88, 1.3, 0.82, 1.21, 1.06, 0.85],
  'land-bough': [0.82, 1.03, 1.16],
  'land-cricket': [1.2, 1.07, 0.93, 0.81],
  'land-insect': [0.93, 1.01, 1.06],
  'land-leaves': [0.94, 1.22, 0.95, 0.9],
  'land-owl': [1.26, 0.99, 0.74, 1.01],
  'land-pigeon': [1.03, 0.97],
  'land-songbird': [0.74, 1.15, 1.16, 1.0, 0.96, 1.39, 0.96, 0.64],
  'land-woodpecker': [1.06, 1.01, 0.93],
  'brute-die': [1.0, 1.0, 0.79, 0.79],
  'fire-die': [1.0, 1.0, 0.81, 0.78],
  'grabber-swing': [1.0, 0.81, 0.72],
  'grabber-windup': [1.0, 1.0, 0.84],
  'imp-swing': [1.0, 1.0, 0.84, 0.82],
  'imp-windup': [1.0, 1.0, 0.86, 0.85],
  'sp-fire-spray-start': [1.0, 0.8, 0.98],
  'sp-fire-spray-stop': [1.0, 1.07, 0.85],
  'sp-ice-beam-start': [1.0, 0.75, 0.76],
  'sp-ice-beam-stop': [1.0, 0.89, 0.63],
  'sp-water-spray-start': [1.0, 0.86, 0.72],
  'sp-water-spray-stop': [1.0, 1.11, 0.86],
  'dead-rise': [0.99, 0.9, 0.94, 0.91, 1.27],
  'shade-come': [0.96, 1.16, 0.99, 0.9],
  'shade-die': [1.08, 0.99, 0.93, 1.07, 0.94],
  'shade-hit': [1.02, 0.93, 1.2, 0.86],
  'shade-swing': [1.08, 0.81, 0.87, 1.24],
  'shade-windup': [0.88, 0.93, 1.08, 1.05, 1.07],
  'town-lamp-catch': [0.88, 1.08, 1.03],
  'shore-lap': [0.7, 0.97, 0.77, 0.73, 1.73, 1.1],
  'shore-plop': [1.63, 0.86, 0.52, 0.99],
  'work-axe': [0.93, 1.4, 1.04, 0.93, 0.91, 0.93, 0.86],
  'work-club': [1.07, 1.01, 1.06, 0.86],
  'work-dig': [0.89, 1.2, 0.92, 0.74, 1.18, 1.08],
  'work-door': [0.94, 1.06, 1.1, 0.9],
  'work-jar': [0.93, 1.19, 1.18, 0.7],
  'work-pick': [0.83, 1.25, 0.71, 1.37, 0.84],
  'oldwood-bird': [0.69, 1.37, 0.91, 1.03],
  'oldwood-drop': [0.74, 0.9, 1.28, 0.96, 1.09, 1.02],
  'oldwood-small': [0.97, 1.18, 0.88, 0.97],
  'oldwood-trunk': [0.94, 0.8, 1.42, 0.84],
  'bones-idle': [1.05, 1.02, 0.72, 1.16, 1.05],
  'brute-idle': [0.59, 0.42, 1.61, 1.33, 1.05],
  'cult-idle': [0.89, 1.17, 1.0, 0.93],
  'goblin-idle': [0.89, 1.08, 1.02, 0.85, 1.17, 1.06, 0.78, 0.82, 0.72, 1.62],
  'pair-talk': [1.01, 0.81, 1.26, 0.93],
  'ice-body-break': [0.91, 1.07, 1.07, 0.94],
  'ice-body-set': [0.97, 1.41, 0.62],
  'lamp-on': [1.01, 0.73, 1.44, 0.89, 0.93],
  'trough-drip': [0.97, 1.07, 0.94, 1.27, 0.83, 0.92],
  'pass-gust': [0.91, 1.09],
  'pass-stone': [1.1, 0.92, 0.86, 1.34, 1.01, 0.77],
  'bone-crouch': [1.02, 0.87, 1.0, 1.11],
  'bone-land': [0.76, 0.82, 1.44, 0.98],
  'captive-free': [0.96, 1.04],
  'dead-fall': [1.08, 0.97, 0.95],
  'sledge-start': [1.12, 1.03, 0.85],
  'sledge-stop': [1.02, 0.92, 1.06],
  'coffer-open': [0.88, 1.18, 0.94],
  'seal-slips': [1.11, 0.91, 0.98],
  'seal-tick': [1.04, 0.94, 1.02, 0.85, 1.08, 1.06, 1.08, 0.94],
  'seal-wake': [1.03, 0.97],
  'stone-doors': [0.94, 1.06],
  'thorn-grow': [0.82, 0.95, 1.0, 0.88, 0.91, 1.07, 1.36],
  'thorn-shut': [0.99, 1.01],
  'thorn-wither': [0.94, 1.2, 0.87],
  'chore-barrel': [0.9, 1.23, 0.86],
  'chore-basket': [1.14, 0.99, 1.01, 0.86],
  'chore-bucket': [1.16, 0.71, 0.85, 0.84, 1.44],
  'chore-graves': [0.83, 1.15, 1.02],
  'farm-door': [1.02, 1.13, 0.85],
  'farm-door-shut': [1.2, 0.8],
  'folk-hush': [0.93, 1.28, 0.79],
  'captive-call': [1.03, 1.26, 1.04, 0.96, 0.86, 0.85],
  'folk-greet': [1.18, 0.97, 1.17, 0.87, 0.65, 1.15],
  'folk-talk': [0.77, 0.78, 1.27, 1.0, 1.08, 1.09],
  'bruiser-die': [1.0, 1.0, 0.9, 0.71],
  'bruiser-hit': [1.0, 1.0, 0.96, 0.92, 0.99],
  'bruiser-swing': [1.0, 1.0, 0.9, 0.73, 0.79],
  'cultist-hit': [1.0, 1.0, 1.0, 0.9, 0.92],
  'cultist-swing': [1.0, 1.0, 1.0, 0.86, 1.11],
  'knight-die': [1.0, 1.0, 0.95, 0.96],
  'knight-hit': [1.0, 1.0, 0.96, 0.92, 0.88],
  'knight-swing': [1.0, 1.0, 0.91, 1.05, 1.12],
  'punch': [1.0, 1.0, 1.0, 0.96, 0.92],
  'punch-heavy': [1.0, 1.0, 1.0, 0.9, 1.07],
  'shield-hit': [1.0, 0.71, 1.0, 0.8, 0.79],
  'skeleton-hit': [1.0, 1.0, 1.0, 1.04, 1.01, 0.95],
  'skeleton-swing': [1.0, 1.0, 1.0, 0.93, 0.87],
  'arc-hop': [0.89, 0.82, 0.94],
  'antlers-off': [1.28, 0.82],
  'chair-falls': [1.10, 0.78, 1.24],
  'ham-lands': [0.96, 0.80, 1.05, 1.34],
  'pod-drop': [1.26, 0.95, 0.86],
  'pod-sprout': [0.76, 1.15, 1.21],
  'pod-stir': [1.01, 0.99],
  'root-bite': [1.04, 0.98, 0.98],
  'root-snap': [1.18, 0.92, 0.93],
  'walker-die': [1.03, 1.22, 0.85, 0.97],
  'walker-strike': [0.99, 0.97, 0.92, 1.15],
  'walker-windup': [0.88, 0.94, 1.25],
  'door-hit': [1.21, 0.79, 1.09],
  'door-catches': [0.64, 2.28],
  'door-burnt': [1.10, 0.97, 0.94],
  'door-falls': [0.98, 1.00, 0.95, 1.07],
  'door-lifts': [1.11, 1.08, 0.85],
  'ring-breaks': [0.93, 1.08],
  'ring-shove': [1.26, 0.87, 0.94],
  'fork-jab': [0.86, 1.19],
  'king-windup': [0.91, 1.11],
  'king-swing': [0.74, 1.47, 1.46, 0.74, 1.07],
  'king-hit': [0.94, 1.07],
  'hands-up': [1.23, 0.79, 1.08],
  'gate-rammed': [1.10, 0.97, 0.95],
  'ice-cracks': [0.73, 1.14, 1.84, 0.82],
  'ice-side-falls': [0.94, 0.95, 1.13],
  'own-ice-cracks': [1.19, 1.28, 0.72],
  'bucket-freezes': [0.98, 1.02],
  'ram-swing': [0.72, 1.43, 1.08],
  'ox-step': [1.09, 1.07, 0.87],
  'deer-runs': [0.97, 0.86, 1.24],
  'wolf-lunge': [1.05, 0.96],
  'wolf-bite': [0.89, 1.03, 1.10],
  'boar-crash': [1.08, 0.98, 0.94],
  'chalk-lands': [0.91, 1.01, 1.23, 0.92],
  'arcane-lets-go': [1.01, 0.99],
  'shield-shuts': [0.99, 1.01],
  'fork-stamps': [0.87, 1.18],
  'stag-strikes': [0.88, 1.17],
  'mirror-breaks': [0.93, 1.29, 0.87],
  'church-bell': [1.00, 1.00],
  'wave-rolls': [1.04, 0.95, 1.01],
  'lane-shuts': [0.99, 1.01],
  'arm-stops': [1.36, 1.15, 0.72],
  'lord-climbs': [0.92, 0.95, 1.16],
  'ox-bell-walk': [0.96, 0.90, 1.18],
  'crossbow-looses': [0.89, 1.02, 1.12],
  'crossbow-reloads': [1.00, 1.00],
  'pike-slaps': [1.07, 0.94],
  'bed-drops': [0.85, 1.21],
  'rod-fills': [1.13, 0.89],
  'rods-dark': [1.03, 0.97],
  'caster-earth': [0.93, 1.08],
  'link-knock': [1.08, 0.90, 0.94, 0.94, 0.95, 1.27],
  'link-tap': [1.02, 1.09, 0.97, 0.94],
  'link-muffled': [0.80, 1.32],
  'troll-fists': [1.03, 0.84, 0.97, 1.24],
  'lid-off': [1.01, 1.17, 0.83, 1.05],
  'lids-shake': [0.98, 1.09, 0.94],
  'stew-throw': [1.02, 0.98],
  'stew-lands': [1.03, 1.00, 0.98],
  'leg-breaks': [1.11, 0.91],
  'gravestone-lands': [1.10, 0.84, 1.12],
  'stone-on-shield': [0.81, 0.86, 1.39, 1.13],
  'link-hilt': [1.11, 0.98, 1.12, 0.85],
  'goat-bleat': [0.79, 1.09, 1.35, 0.88, 1.06],
  'goats-loose': [1.00, 1.03, 0.97],
  'quilt-tug': [1.18, 0.81, 1.08, 1.01],
  'pot-drops': [0.94, 0.97, 1.11],
  'pot-set': [0.99, 1.02],
  'pot-pulled': [0.92, 0.83, 1.41],
  'watchman-falls': [1.03, 0.97, 1.00],
  'troll-eats': [1.17, 0.85, 1.00, 1.42, 1.20, 0.70],
  'blow-catch': [1, 1, 1, 1, 1],
  'blow-chips': [1, 1, 1, 1, 1],
  'blow-cleave': [1, 1, 1, 1, 1, 1],
  'blow-cross': [1, 1, 1, 1, 1, 1],
  'blow-crush': [1, 1, 1, 1, 1, 1],
  'blow-cut': [1, 1, 1, 1, 1, 1],
  'blow-return': [1, 1, 1, 1, 1, 1],
  'blow-scatter': [1, 1, 1, 1],
  'blow-smash': [1, 1, 1, 1, 1, 1],
  'blow-thrust': [1, 1, 1, 1, 1],
  'blow-jab': [1, 1, 1, 1, 1],
  'blow-lunge': [1, 1, 1, 1, 1],
  'blow-crack': [1, 1, 1, 1, 1],
  'blow-snap': [1, 1, 1, 1, 1],
  'blow-whipcrack': [1, 1, 1, 1, 1],
  'arm-swap': [1, 1, 1, 1, 1],
} as const satisfies Record<string, readonly number[]>;
export type Family = keyof typeof TAKES;
/** One of a family's takes, off its deck. */
export const takeOf = (f: Family, rand: Rand): string => `${f}-${deal(f, TAKES[f].length, rand) + 1}`;
const EVEN = new Map<string, number>(Object.entries(TAKES).flatMap(([f, all]) => all.map((v, k) => [`${f}-${k + 1}`, v] as const)));

/** The takes of one sound, dealt like cards. */
interface Deck { left: number[]; last: number }
const decks = new Map<string, Deck>();

/** Deals one of `n` takes of `key`: none again until the rest have been heard, and never the same one twice running. */
export function deal(key: string, n: number, rand: Rand): number {
  if (n < 2) return 0;
  let d = decks.get(key);
  if (!d) { d = { left: [], last: -1 }; decks.set(key, d); }
  if (!d.left.length) for (let k = 0; k < n; k++) d.left.push(k);
  let at = Math.floor(rand() * d.left.length) % d.left.length;
  // (a new deck may open with the card the old one closed on)
  if (d.left[at] === d.last) at = (at + 1) % d.left.length;
  d.last = d.left.splice(at, 1)[0];
  return d.last;
}
/** Every deck shuffled anew. */
export const reshuffle = (): void => { decks.clear(); };

const db = (v: number): number => Math.pow(10, v / 20), cents = (v: number): number => Math.pow(2, v / 1200);

/** Moves the plan's parts a little, each by itself, and leaves out those that are only there now and then. Changes `p`, which is fresh from its recipe. */
export function vary(p: Plan, rand: Rand): Plan {
  const about = (v: number): number => (rand() * 2 - 1) * v;
  const whole = cents(about(VARY.whole)), loud = db(about(VARY.loud));
  p.layers = p.layers.filter((l) => !l.spare || rand() >= l.spare);
  p.layers.forEach((l, i) => {
    l.gain *= loud * (EVEN.get(l.clip) ?? 1) * (i ? db(about(VARY.partLoud)) : 1);
    if (l.fixedRate) return;
    const rate = whole * (i ? cents(about(VARY.part)) : 1);
    l.rate *= rate;
    if (l.rateTo) l.rateTo *= rate;
    if (l.loop) return;
    if (i) l.at += rand() * VARY.late;
    l.lowpass ??= VARY.open * Math.pow(VARY.dull / VARY.open, rand());
  });
  return p;
}

/** How weary the ear is of each sound. */
export class Weary {
  private heard = new Map<string, { n: number; at: number }>();

  /** The gain for `name` at `now` (s), counting this play. */
  play(name: string, now: number, yours: boolean): number {
    let h = this.heard.get(name);
    if (!h) { h = { n: 0, at: now }; this.heard.set(name, h); }
    h.n = h.n * Math.pow(0.5, Math.max(0, now - h.at) / VARY.rest) + 1; h.at = now;
    return db(-Math.min(yours ? VARY.yours : VARY.most, Math.max(0, h.n - VARY.free) * VARY.each));
  }

  reset(): void { this.heard.clear(); }
}

/** Whether fights play the new recordings of the spear, the whip and changing weapons (`blow-thrust-*` to `arm-swap-*`): off until the user has heard them and said yes. The sound gallery plays them either way. */
export const NEW_ARM_SOUNDS: boolean = false;
