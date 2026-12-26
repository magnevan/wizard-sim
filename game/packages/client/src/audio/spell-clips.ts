/**
 * The spells' own recordings, where an element has one for a shape: a ring of fire flares, one of water folds over, and none
 * shares an explosion with the rest. A spell led by an element or cast in a shape that isn't here keeps its layers
 * (recipes.ts) or its kit (kits.ts). Astra made them by ear on films of the game; the levels are the ones heard there.
 * why: design/2026-12-26-spells-without-the-explosions
 */
import { TAKES, takeOf, type Family } from './vary';
import { kitOf, isBuiltIn } from './kits';
import { clamp, runeMod, type Rand } from './variation';
import type { ElementName, Layer, Plan, ShapeName } from './recipes';

/** Each sound's level. The clip is `sp-<sound>`, or `sp-<sound>-1` and on where it has takes (vary.ts); one ending `-loop` loops. */
const LEVEL = {
  'fire-spray-loop': 0.225, 'water-spray-loop': 0.189, 'ice-beam-loop': 0.152, 'flame-arc-loop': 0.229, 'burning-body-loop': 0.16, 'burning-ground-loop': 0.215,
  'rain-place-loop': 0.149, 'charge-fire-loop': 0.196, 'charge-earth-loop': 0.24, 'flight-fire-loop': 0.181, 'flight-earth-loop': 0.091, 'nova-fire': 0.971,
  'nova-fire-big': 0.957, 'nova-earth': 0.87, 'nova-water': 0.511, 'nova-shield': 0.863, 'nova-sigil': 1.249, 'nova-cold': 0.931,
  'nova-lightning': 0.838, 'nova-arcane': 0.767, 'nova-ice': 0.807, 'nova-ice-big': 0.809, 'throw-fire': 0.416, 'throw-earth': 0.811, 'missile-lands-fire': 1.428, 'missile-lands-earth': 0.942,
  'lands-ice': 0.21, 'hit-fire': 0.228, 'hit-earth': 0.257, 'charge-full': 0.401, 'self-fire': 0.463, 'self-earth': 0.535,
  'self-water': 0.419, 'place-fire': 0.458, 'place-earth': 0.503, 'place-water': 0.438, 'blink': 0.607, 'fire-spray-start': 0.443,
  'fire-spray-stop': 0.129, 'water-spray-start': 0.422, 'water-spray-stop': 0.187, 'ice-beam-start': 0.487, 'ice-beam-stop': 0.223, 'flame-arc-start': 0.496,
  'flame-arc-stop': 0.12, 'rain-place-stop': 0.057,
} as const;
export type SpellClip = keyof typeof LEVEL;

/** What is played for a cast, by shape and leading element: a held one's start, with its `-loop` and `-stop`. */
const CAST: Partial<Record<ShapeName, Partial<Record<ElementName, SpellClip>>>> = {
  nova: { fire: 'nova-fire', earth: 'nova-earth', water: 'nova-water', shield: 'nova-shield', sigil: 'nova-sigil', cold: 'nova-cold', lightning: 'nova-lightning', arcane: 'nova-arcane', ice: 'nova-ice' },
  missile: { fire: 'throw-fire', earth: 'throw-earth' },
  self: { fire: 'self-fire', earth: 'self-earth', water: 'self-water' },
  place: { fire: 'place-fire', earth: 'place-earth', water: 'place-water' },
  spray: { fire: 'fire-spray-start', water: 'water-spray-start' },
  force: { ice: 'ice-beam-start' },
};
const HELD: Partial<Record<ShapeName, Partial<Record<ElementName, 'fire-spray' | 'water-spray' | 'ice-beam'>>>> = {
  spray: { fire: 'fire-spray', water: 'water-spray' },
  beam: { ice: 'ice-beam' },
};
/** Rings with a fuller recording from two runes. */
const BIG: Partial<Record<SpellClip, SpellClip>> = { 'nova-fire': 'nova-fire-big', 'nova-ice': 'nova-ice-big' };
/** Each rune past the first lowers a sound by this much of its pitch: less than the made sounds take (runeMod), as a recording soon turns to mud. */
const DEEPER = 0.95;
/** Another element in the spell is at most this loud beside the lead's recording: some rings were made louder than others. */
const UNDER = 0.7;
/** No sound louder than this, however many runes. */
const MOST = 1.6;

type Mix = readonly { el: ElementName; g: number }[];

/** One of the sounds, as a layer. */
export function clipLayer(c: SpellClip, rand: Rand, gain = 1, rate = 1): Layer {
  const loop = c.endsWith('-loop'), id = `sp-${c}`;
  return { clip: id in TAKES ? takeOf(id as Family, rand) : id, gain: Math.min(MOST, LEVEL[c] * gain), rate, at: 0, attack: loop ? 0.02 : 0.002, hold: 0, release: loop ? 0.12 : 0.08, ...(loop ? { loop } : {}) };
}
/** One of the sounds by itself. */
export const clipPlan = (name: string, c: SpellClip, rand: Rand, gain = 1): Plan => ({ name, wet: 0, layers: [clipLayer(c, rand, gain)] });

/** A kit under trial (the Sound Lab's) plays instead of these. */
const ours = (el: ElementName): boolean => !kitOf(el) || isBuiltIn(el);

/** Fire with Lightning in it, held: the one beam of two elements with a recording of its own. */
const isFlameArc = (shape: ShapeName, mix: Mix): boolean => shape === 'beam' && mix.length === 2 && mix[0].el === 'fire' && mix[1].el === 'lightning' && ours('fire');

/** How many runes a sound was made for: it is as it was heard on the film at that many. */
const scaled = (runes: number, from: number): readonly [gain: number, rate: number] => {
  const n = clamp(runes, from, 5);
  return [runeMod(n).gain / runeMod(from).gain, Math.pow(DEEPER, n - from)];
};

/** The lead's sound, and under it, quieter, the other elements': their own recording, or `other` where there is none. Null if the lead has none. */
export function castLayers(shape: ShapeName, mix: Mix, runes: number, rand: Rand, other: (el: ElementName, g: number) => Layer | null): Layer[] | null {
  const lead = mix[0]?.el;
  if (!lead) return null;
  if (isFlameArc(shape, mix)) return [clipLayer('flame-arc-start', rand, ...scaled(runes, 2))];
  // whatever else is in it, a thrown rock is a rock; with Fire leading, a fireball
  const rock = shape === 'missile' && lead !== 'fire' && mix.some((m) => m.el === 'earth');
  const c = rock ? 'throw-earth' : CAST[shape]?.[lead];
  if (!c || !ours(rock ? 'earth' : lead)) return null;
  const big = runes > 1 ? BIG[c] : undefined, [gain, rate] = scaled(runes, big ? 2 : 1), own = clipLayer(big ?? c, rand, gain, rate);
  const rest = shape === 'missile' ? mix.filter((m) => m.el !== 'earth' && (rock || m.el !== lead)) : mix.slice(1);
  return [own, ...rest.flatMap(({ el, g }): Layer[] => {
    const under = ours(el) && !rock ? CAST[shape]?.[el] : undefined, l = under ? clipLayer(under, rand, gain * Math.min(g, 0.62), rate) : other(el, Math.min(g, 0.62));
    return l ? [{ ...l, gain: Math.min(l.gain, UNDER * own.gain) }] : [];
  })];
}

/** A held spell, the same way. */
export function heldLayers(shape: ShapeName, mix: Mix, runes: number, rand: Rand, other: (el: ElementName, g: number) => Layer[]): Layer[] | null {
  if (isFlameArc(shape, mix)) return [clipLayer('flame-arc-loop', rand, ...scaled(runes, 2))];
  const lead = mix[0]?.el, c = lead && ours(lead) ? HELD[shape]?.[lead] : undefined;
  if (!c) return null;
  const [gain, rate] = scaled(runes, 1);
  return [clipLayer(`${c}-loop`, rand, gain, rate), ...mix.slice(1).flatMap(({ el, g }) => { const u = ours(el) ? HELD[shape]?.[el] : undefined; return u ? [clipLayer(`${u}-loop`, rand, gain * g, rate)] : other(el, g); })];
}

/** A held spell let go: the flame folding, the hose dripping, loose ice. */
export function stopLayers(shape: ShapeName, mix: Mix, runes: number, rand: Rand): Layer[] | null {
  if (isFlameArc(shape, mix)) return [clipLayer('flame-arc-stop', rand, ...scaled(runes, 2))];
  const lead = mix[0]?.el, c = lead && ours(lead) ? HELD[shape]?.[lead] : undefined;
  return c ? [clipLayer(`${c}-stop`, rand, ...scaled(runes, 1))] : null;
}
