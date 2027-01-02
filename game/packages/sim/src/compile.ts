/**
 * Rules descriptor -> mechanics. The rules (rules-c) say what a spell is: its form, its look,
 * what each extra element adds. This file decides what that means in the world: which shape
 * entity to spawn, whether it channels or charges, and whether it heals or harms.
 *
 * A spec is derived from the queue and cast alone, so it is never stored: the effect pools
 * keep the element counts and recompute what they need.
 */
import { rules, type Cast, type Element } from '@wizard-sim/rules';
import { EL, elementName, payloadCounts } from './elements';
import { FRONT, SHAPES, grown } from './config';

/** Is this imbued burst a line? Earth makes it one, leading it or lending it its shape (a Life burst with Earth). */
export const imbueLine = (spec: SpellSpec): boolean => spec.form === EL.earth || (spec.form === EL.life && spec.counts[EL.earth - 1] > 0);

/** How far the burst is stretched, 0..1, by the aim's distance (u) from the caster: 0 up close, 1 far out. */
export const imbueStretch = (aim: number): number =>
  Math.min(1, Math.max(0, (aim - SHAPES.imbueStretchFrom) / (SHAPES.imbueStretchTo - SHAPES.imbueStretchFrom)));

/** How far the imbued burst reaches, u: an Earth line always goes its full length; a cone, or Lightning's longer fork, is lengthened by `stretch` (imbueStretch). */
export function imbueReach(spec: SpellSpec, stretch = 0): number {
  if (imbueLine(spec)) return SHAPES.imbueLineRange + SHAPES.imbueLinePerRune * Math.max(0, spec.power - 1);
  const reach = grown(spec.form === EL.lightning ? SHAPES.forkRange : SHAPES.imbueRange, spec.power) * (1 + (SHAPES.imbueFarReach - 1) * stretch);
  return spec.heal ? reach : Math.min(SHAPES.imbueReachMax, reach);
}

/** The burst cone's half-angle (turns) at a stretch: aimed further out, it narrows. */
export const imbueHalf = (stretch = 0, runes = 1): number => Math.min(SHAPES.imbueHalf, grown(SHAPES.imbueHalf * (1 - (1 - SHAPES.imbueFarHalf) * stretch), runes));

/** An Earth line's half-width, u: wider with its runes. */
export const imbueLineHalf = (runes: number, one: number = SHAPES.imbueLineHalf): number => grown(one, runes);

/** How far the Healing burst (shape 'palm') reaches, u: SHAPES.palmRange, longer with its runes like the other bursts, and stretched by the aim. */
export const palmReach = (spec: SpellSpec, stretch = 0): number =>
  grown(SHAPES.palmRange, spec.power) * (1 + (SHAPES.imbueFarReach - 1) * stretch);

/** The Healing burst's half-angle (turns): narrow up close, and never wider than a stretched burst's. */
export const palmHalf = (stretch = 0, runes = 1): number => grown(Math.min(SHAPES.palmHalf, imbueHalf(stretch)), runes);

export type Shape =
  | 'beam' | 'spray' | 'arc' | 'missile' | 'stream' // Force
  | 'nova' | 'quake' | 'discharge'                        // Area
  | 'patch' | 'blast' | 'geyser' | 'strike' | 'spring'    // Place
  | 'swing' | 'palm' | 'imbue'                            // Weapon (swing: the bare staff; imbue: the imbued burst)
  | 'self' | 'blink'
  | 'wave' | 'ring' | 'arcwall' | 'drawnwall' | 'ward' | 'guard' // Shield
  | 'turret' | 'orbitals' | 'motes' | 'glyph' | 'lineglyph' | 'weapon' | 'aura' // Sigil
  | 'none'                                                // no spell: the cast does nothing (Sigil alone on Force)
  | 'todo';                                               // in the rules, not in the engine yet

/** The S2 shape change that bends a spell (only the leading one applies). */
export type Mod = 'push' | 'shatter' | 'chain' | 'burst' | null;

export interface SpellSpec {
  title: string;
  cast: Cast;
  shape: Shape;
  /** Element counts, index = id - 1. */
  counts: Uint8Array;
  form: number; // element id, 0 for none
  formN: number; // runes of the form element
  /** Runes that set the shape's size: the form's, or for a Life spell the element lending its shape (more Fire, a wider healing cone; more Life, stronger healing). */
  sizeN: number;
  power: number; // queue length
  look: number; // element id the spell looks like
  mod: Mod;
  /** A Life spell: it heals and never harms (direction L3). */
  heal: boolean;
  /** Water + fire in one spell (scald); Ice in the spell (freeze: it douses but never soaks, so it can't set up its own freeze). */
  scald: boolean;
  freeze: boolean;
  channel: boolean;
  charge: boolean;
  /** Shield: 1 rock (Earth), 2 barrier (Shield alone), 3 curtain (other elements). */
  wall: number;
  /** Sigil: the leading other element (picks the device's spell), 0 for none (a conjured weapon with none is the plain blade: EL.sigil). */
  sub: number;
}

/** What a Shield structure is made of. */
export const WALL = { none: 0, rock: 1, barrier: 2, curtain: 3, ice: 4 } as const;
/** Rock and ice walls are solid: they stop bodies and shots, and are paid once (stuff), not drained. */
export const solidWall = (type: number): boolean => type === WALL.rock || type === WALL.ice;

const MOD: Record<string, Mod> = { water: 'push', cold: 'shatter', ice: 'shatter', lightning: 'chain', arcane: 'burst' };

/** The element lending its shape to a Life spell: most runes, ties in the rules' LIFE_LEND_ORDER. */
const LEND_ORDER: Element[] = ['earth', 'ice', 'lightning', 'cold', 'fire', 'water'];
function lendOf(counts: Uint8Array): Element | null {
  let best: Element | null = null, n = 0;
  for (const e of LEND_ORDER) { const c = counts[EL[e] - 1]; if (c > n) { best = e; n = c; } }
  return best;
}

/** The weapon that runes make. While weapons spend the runes they are made with (FRONT.infuse), the runes say what a hit does and not which weapon it is: Earth without Fire makes the maul, Life its hands, anything else the sword. */
const madeInto = (has: (e: Element) => boolean, sub: number): number => (!FRONT.arms || !FRONT.infuse || has('life') ? sub : has('earth') && !has('fire') ? EL.earth : EL.fire);

export function compile(queue: readonly Element[], cast: Cast, opts: { drag?: boolean } = {}): SpellSpec {
  const d = rules.resolve(queue, cast, opts);
  // A Steam rune is a Water and a Fire in the payload: its spells are the scald spells (the spray, burst, cloud, coats).
  const counts = payloadCounts(queue);
  const steam = (e: string | null): number => (e === 'steam' ? (counts[EL.fire - 1] > counts[EL.water - 1] ? EL.fire : EL.water) : e ? EL[e as Element] : 0);
  const form = steam(d.form);
  const has = (e: Element) => counts[EL[e] - 1] > 0;
  const heal = d.form === 'life';
  // A support spell carries no harmful mixes.
  const scald = !heal && has('water') && has('fire');
  const freeze = !heal && has('ice');
  const spec: SpellSpec = {
    title: d.title, cast, shape: 'todo', counts, form, formN: form ? counts[form - 1] : 0, sizeN: form ? counts[form - 1] : 0, power: queue.length,
    look: d.look === 'steam' ? EL.water : d.look ? (EL as Record<string, number>)[d.look] ?? form : form,
    mod: d.shape ? MOD[d.shape as string] ?? null : null,
    heal, scald, freeze, channel: false, charge: false, wall: 0, sub: steam(d.sub),
  };
  if (!queue.length) { if (cast === 'conjure') spec.shape = 'swing'; return spec; } // an empty Weapon cast: a plain staff swing
  if (d.id === 'none') { spec.shape = 'none'; return spec; } // a queue whose cast is no spell (Sigil alone on Force)
  const lookName = d.look as string | null;
  if (lookName === 'scald') spec.look = EL.water;

  if (has('shield')) spec.wall = has('earth') ? WALL.rock : has('ice') ? WALL.ice : queue.some((e) => e !== 'shield') ? WALL.curtain : WALL.barrier;
  if (cast === 'self') {
    spec.shape = d.id === 'elements/self' ? 'self' : d.id === 'shield/self' ? 'ward' : 'aura'; // Sigil alone on yourself: Haste (an aura with no elements)
    return spec;
  }
  switch ((d.form === 'steam' ? elementName(form) : d.form) as Element) {
    case 'life': {
      const L = lendOf(counts);
      if (L) spec.sizeN = counts[EL[L] - 1];
      if (cast === 'force') {
        spec.shape = L === 'lightning' ? 'arc' : L === 'ice' ? 'stream' : L === 'water' || L === 'fire' || L === 'cold' ? 'spray' : L === 'earth' ? 'missile' : 'beam';
        spec.channel = spec.shape !== 'missile';
        spec.charge = L === 'earth';
        spec.mod = L === 'water' ? 'push' : null;
      } else spec.shape = cast === 'area' ? 'nova' : cast === 'place' ? (L === 'lightning' ? 'strike' : 'spring') : L === 'earth' ? 'imbue' : 'palm'; // Earth lends the burst its line: a healing tremor
      return spec;
    }
    case 'earth':
      spec.shape = cast === 'force' ? 'missile' : cast === 'area' ? 'quake' : cast === 'place' ? 'geyser' : 'imbue';
      spec.charge = cast === 'force';
      return spec;
    case 'arcane':
      spec.shape = cast === 'force' ? 'beam' : cast === 'area' ? 'nova' : cast === 'place' ? 'blast' : 'imbue';
      spec.channel = cast === 'force';
      return spec;
    case 'lightning':
      spec.shape = cast === 'force' ? 'arc' : cast === 'area' ? 'discharge' : cast === 'place' ? 'strike' : 'imbue';
      spec.channel = cast === 'force';
      return spec;
    case 'ice':
      // The Shard stream (a channel, #9: a one-shot volley mostly misses), the Ice ring, Caltrops, the Ice burst.
      spec.shape = cast === 'force' ? 'stream' : cast === 'area' ? 'nova' : cast === 'place' ? 'patch' : 'imbue';
      spec.channel = cast === 'force';
      return spec;
    case 'water': case 'fire': case 'cold':
      if (cast === 'force') {
        spec.shape = 'spray';
        spec.channel = true;
      } else spec.shape = cast === 'area' ? 'nova' : cast === 'place' ? 'patch' : 'imbue';
      // Water's own spray and splash push, as the rules say (SHAPES.push a Water rune); steam doesn't
      if (d.form === 'water' && !scald && (cast === 'force' || cast === 'area' || cast === 'conjure')) spec.mod = 'push'; // the Water burst pushes too
      return spec;
    case 'sigil':
      if (cast === 'force') spec.shape = 'turret'; // Sigil alone has no Force spell (resolved as 'none' above)
      else if (cast === 'area') spec.shape = d.sub ? 'orbitals' : 'motes';
      else if (cast === 'place') spec.shape = d.drag ? 'lineglyph' : 'glyph'; // Sigil alone: the snare glyph
      else if (FRONT.arms && FRONT.gear >= 3) { if (has('life')) spec.shape = 'none'; else { spec.shape = 'weapon'; spec.sub = EL.fire; spec.title = d.sub ? 'Infused weapon' : 'Plain weapon'; } } // the runes go into the weapon you carry (structures.ts)
      else { spec.shape = 'weapon'; spec.sub = d.sub ? madeInto(has, spec.sub) : EL.sigil; if (FRONT.arms && FRONT.infuse && (spec.sub === EL.fire || spec.sub === EL.earth)) spec.title = spec.sub === EL.fire ? 'Runed sword' : 'Runed maul'; } // Sigil alone: the plain blade
      return spec;
    case 'shield':
      // Shield on Force is Blink (it's defensive, and every Sigil spell binds a rune); with elements
      // it leaves their Area spell where you stood, a little weaker (effects.ts)
      if (cast === 'force') spec.shape = 'blink';
      else if (cast === 'area') spec.shape = 'ring';
      else if (cast === 'place') spec.shape = d.drag ? 'drawnwall' : 'arcwall';
      else if (cast === 'conjure') spec.shape = FRONT.arms && FRONT.gear >= 3 ? 'none' : 'guard'; // (a shield you carry is none you conjure) Bulwark (with Earth) or Buckler
      return spec;
    default:
      return spec;
  }
}
