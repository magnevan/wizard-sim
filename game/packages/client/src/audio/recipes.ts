/**
 * Sound is built the way spells are. Each element is a layer of sound (what it is made of) and each
 * cast shape is an envelope and a structure (a beam sustains, a nova bursts, a missile whooshes and
 * lands). Compose the two and you have the spell, so nine layers and nine shapes cover every
 * combination without a recording each, and a partner's spell is readable by ear: the shape tells
 * you what they did, the timbre what they did it with. This file is pure data and maths.
 *
 * A Plan is what the engine plays: a list of clip layers with their timing. Clip ids starting `y-`
 * are code-made (synth.ts); the others are tuned samples (the bank: content/audio/bank.json).
 */
import { COLD_KIT, LIFE_KIT, kitOf, kitPlan, type Kit } from './kits';
import { clamp, pick, runeMod, seeded, type Rand } from './variation';
import { deal, takeOf, type Family } from './vary';
import { CRIES, VOICES, take, type Takes, type Voice } from './enemy-voices';
import { castLayers, clipLayer, clipPlan, heldLayers, stopLayers } from './spell-clips';
import type { Underfoot } from '../world/kit-ground';
import { INF, realOf } from '../infusion-beats';

export interface Layer {
  clip: string;
  /** Linear gain. */
  gain: number;
  /** Playback rate at the start, and at the end if it glides. */
  rate: number;
  rateTo?: number;
  /** Preserve timing through per-cast pitch variation. */
  fixedRate?: boolean;
  /** A part that is only there now and then: how often it is left out, 0 to 1. */
  spare?: number;
  /** Seconds after the sound's start. */
  at: number;
  /** Seconds to fade in. */
  attack: number;
  /** Seconds at full level after the attack; 0 lets a one-shot clip play out whole. */
  hold: number;
  /** Seconds to fade out after the hold. */
  release: number;
  /** Loop the clip (a sustained layer: it plays until the sound is stopped). */
  loop?: boolean;
  /** A looped layer starts this far into its clip, as a fraction of it: a status loop doesn't open the same way every time. */
  offset?: number;
  /** A lowpass on this layer, Hz, and where it goes over the sound's length. */
  lowpass?: number;
  lowpassTo?: number;
}

export interface Plan {
  name: string;
  layers: Layer[];
  /** Added to the room's usual reverb send. */
  wet: number;
}

export const ELEMENT_NAMES = ['water', 'life', 'shield', 'cold', 'lightning', 'arcane', 'sigil', 'fire', 'earth', 'ice', 'steam'] as const;
export type ElementName = typeof ELEMENT_NAMES[number];

/** The sound of one element. */
export interface ElementVoice {
  /** What it's made of, sustained: looping material clips, with their gains. */
  body: readonly (readonly [string, number])[];
  /** Its attack: a transient that says what it is. */
  hit: readonly string[];
  /** The clips of its impact on something. */
  impact: readonly string[];
  /** Base playback rate and level, so each element sits in its own part of the spectrum. */
  rate: number;
  gain: number;
  /** Its attack's share of `gain`, when that clip is too long to stand as loud as the rest (default 1). */
  hitGain?: number;
  /** The pitch of a rune going into the queue, for one with no key of its own (Steam, Ice). */
  blip: number;
}

/** Something struck a field. The first take rings on one note, so it is only heard where a blade is turned aside. */
const SHIELD_HITS = ['shield-hit-2', 'shield-hit-3', 'shield-hit-4', 'shield-hit-5'];
const BURSTS = ['fire-burst-1', 'fire-burst-2', 'fire-burst-3', 'fire-burst-4', 'fire-burst-5', 'fire-burst-6'];

export const ELEMENTS: Readonly<Record<ElementName, ElementVoice>> = {
  // the elements sit on a pentatonic scale from Earth up to Cold, so any queue sounds right together
  earth: { body: [['earth-rumble', 1]], hit: ['earth-hit-1', 'earth-hit-2', 'earth-hit-3', 'earth-hit-4'], impact: ['earth-hit-1', 'earth-hit-3', 'debris'], rate: 0.9, gain: 1, blip: 0.5 },
  fire: { body: [['fire-roar', 0.9], ['fire-crackle', 0.75]], hit: BURSTS, impact: BURSTS, rate: 1, gain: 0.95, blip: 0.5625 },
  water: { body: [['water-rush', 0.85], ['water-gurgle', 0.6]], hit: ['water-splash-1', 'water-splash-2', 'water-splash-3', 'water-splash-4'], impact: ['water-splash-1', 'water-splash-2', 'water-splash-3'], rate: 1, gain: 0.72, blip: 0.6667 },
  // Life and Arcane are made of their kits' clips, for the casts the kits leave out. why: design/2026-12-22-picked-sounds-everywhere
  life: { body: [['y-canopy-flow', 0.55], ['y-life-breath', 0.3]], hit: ['y-grace-bow'], impact: ['y-life-touch'], hitGain: 0.5, rate: 1, gain: 0.8, blip: 0.75 },
  shield: { body: [['y-shield', 0.55], ['shield-field', 0.5]], hit: SHIELD_HITS, impact: SHIELD_HITS, rate: 1, gain: 0.85, blip: 0.8333 },
  arcane: { body: [['y-plasma-core', 0.45], ['y-plasma-edge', 0.5]], hit: ['y-plasma-break'], impact: ['y-plasma-break'], rate: 1, gain: 0.9, blip: 1 },
  sigil: { body: [['y-shimmer', 0.32], ['y-arcane', 0.22]], hit: ['y-sigil', 'sigil-gong'], impact: ['y-sigil'], rate: 1.1, gain: 0.85, blip: 1.125 },
  lightning: { body: [['y-arc-current', 0.94], ['y-arc-sparks', 0.47]], hit: ['y-arc-flash'], impact: ['y-arc-hop-1', 'y-arc-hop-2', 'y-arc-hop-3', 'arc-hop-1', 'arc-hop-2', 'arc-hop-3'], rate: 1, gain: 1, blip: 1.3333 },
  cold: { body: [['y-frost-wind', 0.58], ['y-frost-crackle', 0.52]], hit: ['y-frost-puff'], impact: ['y-frost-snap'], rate: 1.05, gain: 1, blip: 1.5 },
  // Steam (Water + Fire in one rune): a placeholder, the scald's hiss over Water's gurgle, pitched between the two
  steam: { body: [['y-steam', 0.8], ['water-gurgle', 0.3]], hit: ['y-hiss', 'water-splash-1', 'fire-burst-1'], impact: ['y-hiss', 'water-splash-2'], rate: 1.05, gain: 0.8, blip: 0.6111 },
  ice: { body: [['ice-creak', 0.85], ['y-shimmer', 0.25]], hit: ['ice-hit-2', 'ice-hit-3', 'ice-hit-4'], impact: ['ice-hit-3', 'ice-hit-4', 'debris'], rate: 0.9, gain: 1, blip: 1.6667 },
};

/** The nine cast shapes the ear tells apart. Every sim Shape falls into one. */
export const SHAPE_NAMES = ['force', 'spray', 'beam', 'missile', 'nova', 'place', 'wall', 'conjure', 'self'] as const;
export type ShapeName = typeof SHAPE_NAMES[number];

const SHAPE_OF: Readonly<Record<string, ShapeName>> = {
  beam: 'beam', arc: 'beam', spray: 'spray', shards: 'spray', missile: 'missile',
  nova: 'nova', quake: 'nova', discharge: 'nova', ring: 'nova', motes: 'nova', orbitals: 'nova',
  patch: 'place', blast: 'place', geyser: 'place', strike: 'place', spring: 'place', glyph: 'place', lineglyph: 'place', turret: 'place',
  wave: 'wall', arcwall: 'wall', drawnwall: 'wall',
  guard: 'conjure', weapon: 'conjure', wand: 'conjure', swing: 'force', palm: 'force', imbue: 'force', blink: 'force',
  self: 'self', ward: 'self', aura: 'self', double: 'self',
};
/** The sim's Shape name -> the shape the ear hears. */
export const shapeOf = (simShape: string): ShapeName => SHAPE_OF[simShape] ?? 'force';

/** Shapes that keep sounding after the cast, while the sim's channel lasts. */
export const SUSTAINS: ReadonlySet<ShapeName> = new Set(['spray', 'beam']);

interface ShapeEnvelope {
  /** When the element body comes in, and how it goes. */
  at: number; attack: number; hold: number; release: number;
  /** When the element's attack lands, and how loud. */
  hitAt: number; hit: number;
  /** How loud the body is. */
  body: number;
  /** The shape's own layers: the structure you hear whatever the element. */
  sig: readonly Omit<Layer, 'rate'>[];
  /** Extra reverb. */
  wet: number;
  /** How much of the sub thump it carries at full weight. */
  sub: number;
  /** The body's pitch glide (self: rising; nova: falling). */
  glide: number;
}

const L = (clip: string, gain: number, at = 0, attack = 0.003, hold = 0, release = 0.08): Omit<Layer, 'rate'> => ({ clip, gain, at, attack, hold, release });

const SHAPES: Readonly<Record<ShapeName, ShapeEnvelope>> = {
  // a shove: one quick punch of the element, gone at once
  force: { at: 0, attack: 0.008, hold: 0.09, release: 0.16, hitAt: 0, hit: 0.9, body: 0.7, sig: [L('y-whoosh-short', 0.5)], wet: 0, sub: 0.45, glide: 1 },
  // starts soft and fills out: the loop (composeSustain) takes over from here
  spray: { at: 0, attack: 0.05, hold: 0.16, release: 0.2, hitAt: 0, hit: 0.45, body: 0.8, sig: [L('y-whoosh-short', 0.3)], wet: 0, sub: 0.15, glide: 1 },
  // a hard strike-up, then the loop
  beam: { at: 0, attack: 0.02, hold: 0.2, release: 0.2, hitAt: 0, hit: 0.8, body: 0.7, sig: [L('y-rise', 0.3, 0, 0.003, 0.12, 0.05)], wet: 0.02, sub: 0.25, glide: 1 },
  // the launch is thin and airy; composeImpact is the other half of the sound
  missile: { at: 0, attack: 0.02, hold: 0.06, release: 0.2, hitAt: 0, hit: 0.5, body: 0.32, sig: [L('y-whoosh', 0.75)], wet: 0, sub: 0.3, glide: 0.92 },
  // everything at once, with a big falling tail
  nova: { at: 0, attack: 0.004, hold: 0.1, release: 0.75, hitAt: 0, hit: 1, body: 0.95, sig: [L('boom-1', 0.62), L('y-whoosh-short', 0.4, 0.01)], wet: 0.16, sub: 1, glide: 0.82 },
  // a rising breath, then it lands where you pointed and settles
  place: { at: 0.17, attack: 0.01, hold: 0.14, release: 0.5, hitAt: 0.17, hit: 0.9, body: 0.7, sig: [L('y-rise', 0.5, 0, 0.02, 0.15, 0.03)], wet: 0.05, sub: 0.55, glide: 1 },
  // grinds up out of the floor and thuds into place
  wall: { at: 0.05, attack: 0.05, hold: 0.2, release: 0.28, hitAt: 0.3, hit: 0.85, body: 0.4, sig: [L('y-grind', 0.8), L('earth-hit-2', 0.5, 0.3)], wet: 0.03, sub: 0.7, glide: 1 },
  // a blade drawn, and the weapon's elements on it (never Sigil's bell: composeSpell). why: design/2026-12-22-sword-sounds
  conjure: { at: 0.04, attack: 0.05, hold: 0.08, release: 0.32, hitAt: 0.09, hit: 0.5, body: 0.42, sig: [L('sword-draw', 0.95)], wet: 0.03, sub: 0, glide: 1.05 },
  // drawn in toward you, rising, and held for a moment
  self: { at: 0, attack: 0.22, hold: 0.04, release: 0.34, hitAt: 0.24, hit: 0.5, body: 0.6, sig: [L('y-suck', 0.62)], wet: 0.04, sub: 0.1, glide: 1.3 },
};

/** What a spell is, to the ear. */
export interface SpellSound {
  /** Runes of each element in the spell, by name. */
  els: Partial<Record<ElementName, number>>;
  shape: ShapeName;
  /** The element that leads (the spell's look). */
  lead?: ElementName;
  /** The sim's own shape, finer than `shape`: a kit can give it a sound of its own. */
  form?: string;
}

export const runesOf = (els: SpellSound['els']): number => Object.values(els).reduce((a, b) => a + (b ?? 0), 0);

/** At most three elements, lead first then most runes, each with how loud it is in the mix. */
function mixOf(s: SpellSound): { el: ElementName; g: number }[] {
  const names = (Object.keys(s.els) as ElementName[]).filter((e) => (s.els[e] ?? 0) > 0);
  const lead = s.lead && names.includes(s.lead) ? s.lead : names.slice().sort((a, b) => (s.els[b] ?? 0) - (s.els[a] ?? 0))[0];
  if (!lead) return [];
  const rest = names.filter((e) => e !== lead).sort((a, b) => (s.els[b] ?? 0) - (s.els[a] ?? 0)).slice(0, 2);
  const top = s.els[lead] ?? 1;
  return [{ el: lead, g: 1 }, ...rest.map((el) => ({ el, g: 0.62 * Math.sqrt((s.els[el] ?? 1) / top) }))];
}

/** The kit of the element leading a spell, if it has one. */
const kitFor = (s: SpellSound): Kit | undefined => kitOf(mixOf(s)[0]?.el);

/** Shield or Sigil alone, cast on yourself. */
const ON_YOURSELF: Partial<Record<ElementName, readonly [Family, number]>> = { shield: ['spell-shield-self', 0.37], sigil: ['spell-sigil-self', 0.39] };

/** A spell's cast: the shape's structure with its elements poured in, or its element's kit if it has one for this shape. */
export function composeSpell(s: SpellSound, rand: Rand = Math.random): Plan {
  const sh = SHAPES[s.shape], m = runeMod(runesOf(s.els)), mix = mixOf(s), layers: Layer[] = [], kit = kitFor(s);
  // any element in the spell can own it: a Sigil aura may look like its water, and it's still Sigil's aura
  const els = Object.keys(s.els) as ElementName[], own = s.form ? els.flatMap((k) => { const sp = kitOf(k)?.spells; return sp ? [...els.map((e) => sp[`${s.form}+${e}`]), sp[s.form!]] : []; }).find(Boolean) : null;
  if (own) return kitPlan(`kit:${s.shape}`, own, rand, m.rate, m.gain, sh.wet + m.wet); // an empty one means silence
  const alone = s.shape === 'self' && !kit?.self && mix.length === 1 ? ON_YOURSELF[mix[0].el] : undefined;
  if (alone) return one(`self:${mix[0].el}:${runesOf(s.els)}`, takeOf(alone[0], rand), alone[1] * m.gain, 1, sh.wet + m.wet);
  // (a weapon's burst of Ice is a shove too, but it isn't the stream that the recording is)
  const recorded = s.shape === 'force' && s.form !== 'stream' ? null : castLayers(s.shape, mix, runesOf(s.els), rand, (el, g) => { const v = ELEMENTS[el]; return { clip: pick(v.hit, rand), gain: sh.hit * g * m.gain * v.gain * (v.hitGain ?? 1), rate: m.rate * v.rate, at: 0.012, attack: 0.002, hold: 0, release: 0.08 }; });
  if (recorded) return { name: `${s.shape}:${mix.map((x) => x.el).join('+')}:${runesOf(s.els)}`, layers: recorded, wet: m.wet };
  const ls = !kit ? null : s.shape === 'spray' ? kit.start : s.shape === 'beam' ? kit.beamStart ?? kit.start : s.shape === 'missile' ? kit.launch : s.shape === 'nova' ? kit.burst
    : s.shape === 'force' ? kit.force : s.shape === 'place' ? kit.place : s.shape === 'wall' ? kit.wall : s.shape === 'self' ? kit.self ?? kit.land : null;
  if (ls?.length) return kitPlan(`kit:${s.shape}`, ls, rand, m.rate, m.gain, sh.wet + m.wet);
  const baseRate = m.rate;
  for (const g of sh.sig) layers.push({ ...g, gain: g.gain * m.gain, rate: baseRate, hold: g.hold ? g.hold * m.length : 0, release: g.release * m.length });
  mix.forEach(({ el, g }, i) => {
    if (s.shape === 'conjure' && el === 'sigil') return; // the drawn blade is Sigil's part
    const v = ELEMENTS[el], rate = baseRate * v.rate;
    // the lead's attack carries the shape's punch; the rest come in just behind it, so the attack stays clean
    layers.push({ clip: pick(v.hit, rand), gain: sh.hit * g * m.gain * v.gain * (v.hitGain ?? 1), rate, at: sh.hitAt + i * 0.012, attack: 0.002, hold: 0, release: 0.08 });
    for (const [clip, cg] of v.body) {
      layers.push({
        clip, gain: sh.body * g * cg * m.gain * v.gain, rate, rateTo: rate * sh.glide, at: sh.at, attack: sh.attack, hold: sh.hold * m.length, release: sh.release * m.length, loop: true,
        lowpass: s.shape === 'nova' ? 9000 : undefined, lowpassTo: s.shape === 'nova' ? 900 : undefined,
      });
    }
  });
  if (m.weight > 0 && sh.sub > 0) layers.push({ clip: 'y-sub', gain: sh.sub * m.weight * 0.9, rate: 1, at: sh.hitAt, attack: 0.002, hold: 0, release: 0.1 });
  return { name: `${s.shape}:${mix.map((x) => x.el).join('+')}:${runesOf(s.els)}`, layers, wet: sh.wet + m.wet };
}

/** What a beam or spray sounds like while it's held: looping layers, played until stopped. */
export function composeSustain(s: SpellSound, rand: Rand = Math.random): Plan {
  const m = runeMod(runesOf(s.els)), mix = mixOf(s), layers: Layer[] = [], kit = kitFor(s);
  const body = (el: ElementName, g: number): Layer[] => { const v = ELEMENTS[el]; return v.body.map(([clip, cg]) => ({ clip, gain: 0.72 * g * cg * m.gain * v.gain, rate: m.rate * v.rate, at: 0, attack: 0.06, hold: 0, release: 0.1, loop: true })); };
  const recorded = heldLayers(s.shape, mix, runesOf(s.els), rand, body);
  if (recorded) return { name: `hold:${s.shape}:${mix.map((x) => x.el).join('+')}`, layers: recorded, wet: m.wet };
  const held = s.shape === 'beam' ? kit?.beam ?? kit?.hold : kit?.hold ?? (kit?.start && kit.beam); // a spray whose cast isn't the kit's own doesn't hold the kit's beam either
  if (held) return kitPlan(`kit:hold:${s.shape}`, held, rand, m.rate, m.gain, m.wet);
  for (const { el, g } of mix) layers.push(...body(el, g));
  layers.push(s.shape === 'beam'
    ? { clip: 'y-buzz', gain: 0.1, rate: 0.5 * m.rate, at: 0, attack: 0.06, hold: 0, release: 0.1, loop: true } // a beam has a thin line of tone in it
    : { clip: 'y-flow', gain: 0.32 * m.gain, rate: m.rate, at: 0, attack: 0.06, hold: 0, release: 0.1, loop: true });
  return { name: `hold:${s.shape}:${mix.map((x) => x.el).join('+')}`, layers, wet: m.wet };
}

/** A held spell's last breath as it's let go: its own recording's, or its kit's. Without either, the sound just fades. */
export function composeStop(s: SpellSound, rand: Rand = Math.random): Plan | null {
  const kit = kitFor(s), m = runeMod(runesOf(s.els)), recorded = stopLayers(s.shape, mixOf(s), runesOf(s.els), rand);
  if (recorded) return { name: `stop:${s.shape}`, layers: recorded, wet: m.wet };
  return kit?.stop?.length ? kitPlan('kit:stop', kit.stop, rand, m.rate, m.gain, m.wet) : null;
}

/** Charging a held spell: Fire and Earth gather as themselves, the rest as a rising tone in their element. */
export function composeCharge(lead: ElementName): Plan {
  const kit = kitOf(lead);
  if (kit?.charge) return kitPlan('kit:charge', kit.charge, Math.random);
  if (lead === 'fire' || lead === 'earth') return clipPlan(`charge:${lead}`, `charge-${lead}-loop`, Math.random);
  const [clip, g] = ELEMENTS[lead].body[0];
  return { name: `charge:${lead}`, layers: [{ clip, gain: 0.55 * g, rate: 0.8, rateTo: 1.5, at: 0, attack: 0.15, hold: 0, release: 0.1, loop: true }], wet: 0 };
}

/** A held charge is full now: `lead` picks its voice (the heal-stone's, the Rock's, else Arcane's). */
export function composeChargeFull(lead: 'arcane' | 'earth' | 'life', rand: Rand = Math.random): Plan {
  if (lead === 'earth') return clipPlan('full:rock', 'charge-full', rand);
  const clip = lead === 'life' ? 'y-full-life' : 'y-full-arcane';
  return { name: `full:${clip}`, layers: [{ clip, gain: 0.8, rate: 1, at: 0, attack: 0.003, hold: 0, release: 0.12 }], wet: 0 };
}

/** One element on its own: the bare layer, for the gallery. */
export function composeElement(el: ElementName, rand: Rand = seeded(3)): Plan {
  const v = ELEMENTS[el], layers: Layer[] = [{ clip: pick(v.hit, rand), gain: 0.85 * v.gain, rate: v.rate, at: 0, attack: 0.002, hold: 0, release: 0.08 }];
  for (const [clip, cg] of v.body) layers.push({ clip, gain: cg * 0.8 * v.gain, rate: v.rate, at: 0.05, attack: 0.1, hold: 1.1, release: 0.5, loop: true });
  return { name: `element:${el}`, layers, wet: 0 };
}

/** One shape on its own: only its structure, with no element poured in, for the gallery. */
export function composeShape(shape: ShapeName): Plan {
  const sh = SHAPES[shape], layers: Layer[] = sh.sig.map((g) => ({ ...g, rate: 1 }));
  if (sh.sub > 0) layers.push({ clip: 'y-sub', gain: sh.sub * 0.6, rate: 1, at: sh.hitAt, attack: 0.002, hold: 0, release: 0.1 });
  if (SUSTAINS.has(shape)) layers.push({ clip: shape === 'beam' ? 'y-buzz' : 'y-flow', gain: 0.35, rate: 1, at: 0.08, attack: 0.08, hold: 0.9, release: 0.25, loop: true });
  return { name: `shape:${shape}`, layers, wet: sh.wet };
}

/** An element landing: a missile's second half, a hit, a burst somewhere. `size` 0.3 is a tap, 1 a full blow, 2 a boulder. `own` false leaves the element's kit out. */
export function composeImpact(el: ElementName, size = 1, rand: Rand = Math.random, own = true): Plan {
  const v = ELEMENTS[el], k = clamp(size, 0.2, 2.2), rate = v.rate * (1.2 - 0.25 * Math.min(k, 1.6)), kit = own ? kitOf(el) : undefined;
  const landing = k >= 1.4 ? kit?.burst ?? kit?.land : kit?.land;
  if (landing) return kitPlan('kit:land', landing, rand, 1, Math.min(1, 0.45 + 0.45 * k), 0.02 * k);
  // a big one of Fire or Earth is the fireball's or the rock's landing; Ice breaks in small ones
  if (el === 'ice' && k < 1.4) return clipPlan('impact:ice', 'lands-ice', rand);
  if ((el === 'fire' || el === 'earth') && k >= 1.4) return clipPlan(`impact:${el}`, `missile-lands-${el}`, rand);
  const layers: Layer[] = [{ clip: pick(v.impact, rand), gain: v.gain * Math.min(1, 0.45 + 0.45 * k), rate, at: 0, attack: 0.002, hold: 0, release: 0.08 }];
  if (k >= 0.9) layers.push({ clip: 'y-sub', gain: 0.5 * Math.min(1, k - 0.3), rate: 1, at: 0, attack: 0.002, hold: 0, release: 0.08 });
  if (k >= 1.4) layers.push({ clip: pick(['boom-1', 'boom-2', 'boom-3'], rand), gain: 0.5, rate, at: 0, attack: 0.002, hold: 0, release: 0.1 });
  return { name: `impact:${el}`, layers, wet: 0.02 * k };
}

const one = (name: string, clip: string, gain = 1, rate = 1, wet = 0): Plan => ({ name, layers: [{ clip, gain, rate, at: 0, attack: 0.002, hold: 0, release: 0.06 }], wet });
const many = (name: string, wet: number, ...ls: [string, number, number?, number?][]): Plan => ({ name, wet, layers: ls.map(([clip, gain, rate, at]) => ({ clip, gain, rate: rate ?? 1, at: at ?? 0, attack: 0.002, hold: 0, release: 0.06 })) });

/** The academy's horn, two blasts from the wall (the battery's well running dry); they wait for the well's own burst to die. */
/** A short, low blast of it: King Sverre calls the hands. */
export const composeHornBlast = (): Plan => ({ name: 'horn-blast', wet: 0.2, layers: [{ clip: 'horn', gain: 0.4, rate: 0.72, at: 0.02, attack: 0.02, hold: 0.55, release: 0.3 }] });
export const composeHorn = (): Plan => ({ name: 'horn', wet: 0, layers: [{ clip: 'horn', gain: 0.6, rate: 1, at: 0.8, attack: 0.002, hold: 0, release: 0.1 }] });

export const INTERACTIONS = ['cancel', 'douse', 'steam', 'freeze', 'shatter'] as const;
export type Interaction = typeof INTERACTIONS[number];

/** Elements meeting: what happens when they touch. */
export function composeInteraction(kind: Interaction, rand: Rand = Math.random): Plan {
  switch (kind) {
    case 'cancel': return many('cancel', 0, ['y-cancel', 0.7], ['y-hiss', 0.22, 1.5]);
    case 'douse': return many('douse', 0.03, ['y-hiss', 0.75], [pick(['water-splash-2', 'water-splash-3'], rand), 0.5, 1.2]);
    case 'steam': return said('steam', ['steam-puff', 4, 0.68], rand, 0.05);
    case 'freeze': return many('freeze', 0.04, ['y-frost-snap', 0.62, 0.78 + rand() * 0.2]);
    case 'shatter': return many('shatter', 0.06, [pick(['ice-hit-2', 'ice-hit-3', 'ice-hit-4'], rand), 1, 0.85], ['y-sub', 0.55], ['ice-hit-1', 0.6, 1.3, 0.04]);
  }
}

const said = (name: string, [clip, n, gain]: Takes, rand: Rand, wet = 0): Plan => one(name, take(clip, n, rand), gain, 1, wet);

/** An enemy's own voice. */
const voiceOf = (kind: EnemyKind | null): Voice | null => (kind ? VOICES[kind] : null);

/** The soft weight under a blow, and the grit off a heavy foot after one: parts of their own, so that a few takes make many blows. */
const thud = (rand: Rand): Layer => ({ clip: takeOf('thud', rand), gain: 0.15, rate: 1, at: 0, attack: 0.002, hold: 0, release: 0.05, spare: 0.3 });
const scuff = (rand: Rand): Layer => ({ clip: takeOf('scuff', rand), gain: 0.13, rate: 1, at: 0.09 + 0.08 * rand(), attack: 0.002, hold: 0, release: 0.05, spare: 0.4 });
/** The wizard's own sleeve, under whatever he swings. */
const sleeve = (rand: Rand): Layer => ({ clip: takeOf('sleeve', rand), gain: 0.1, rate: 1, at: 0.03 * rand(), attack: 0.002, hold: 0, release: 0.05, spare: 0.25 });

/** A body's blow: flesh, and the element on it if there is one. `blade`: a sword's cut, with no bell from its Sigil. `by`: the enemy whose blow it is, club or shield. */
export function composeHit(el: ElementName | null, amount: number, rand: Rand = Math.random, punched = true, blade = false, by: EnemyKind | null = null): Plan {
  const big = amount >= 12;
  if (blade) {
    const cut: Layer = { clip: takeOf('sword-hit', rand), gain: big ? 0.75 : 0.6, rate: big ? 0.88 : 1, at: 0, attack: 0.002, hold: 0, release: 0.05 };
    return { name: `hit:blade:${el ?? 'plain'}`, layers: [cut, thud(rand), ...(el && el !== 'sigil' ? composeHit(el, amount, rand, false).layers : [])], wet: 0 };
  }
  const club = !el && punched ? voiceOf(by) : null;
  if (club) {
    const p = said(`hit:plain:${by}`, club.hit, rand);
    p.layers.push(thud(rand), ...(club.step ? [scuff(rand)] : []));
    return p;
  }
  if (punched && (el === 'fire' || el === 'earth') && !kitOf(el)) return clipPlan(`hit:${el}`, `hit-${el}`, rand, big ? 1 : 0.7);
  const punch = takeOf(big ? 'punch-heavy' : 'punch', rand);
  const layers: Layer[] = punched ? [{ clip: punch, gain: big ? 0.8 : 0.55, rate: 1, at: 0, attack: 0.002, hold: 0, release: 0.05 }] : [];
  if (el) {
    const v = ELEMENTS[el], kit = kitOf(el);
    if (kit?.land) layers.push(...kitPlan('', kit.land, rand, 1, 0.42).layers);
    else layers.push({ clip: pick(v.impact, rand), gain: 0.42 * v.gain, rate: v.rate * 1.15, at: 0, attack: 0.002, hold: 0, release: 0.05 });
  }
  return { name: `hit:${el ?? 'plain'}`, layers, wet: 0 };
}

/** How high a hit sounds by its blow's place in a chain (sim FRONT.chain: cut, cut back, finisher), so that the same hit never comes twice running. */
const CHAINED_RATE = [1, 1.12, 0.86];

/** A heavier blow (sim FRONT.feel): the cut, a fist's weight under it, a low knock that grows with the harm, and more of both for a kill. why: design/2027-01-01-step-in-and-heavier-hits */
export function composeHeavyHit(el: ElementName | null, amount: number, kills: boolean, rand: Rand = Math.random, at = -1): Plan {
  const p = composeHit(el, amount, rand, false, true), k = Math.min(1, amount / 30), vary = (CHAINED_RATE[at] ?? 1) * (at < 0 ? 1 : 0.95 + 0.1 * rand());
  for (const l of p.layers) l.rate *= vary;
  if (at === 2) p.layers.push({ clip: 'chop-1', gain: 0.5, rate: 0.72, at: 0, attack: 0.002, hold: 0, release: 0.08 });
  p.layers.push({ clip: takeOf('punch-heavy', rand), gain: 0.5 + 0.25 * k, rate: (kills ? 0.78 : 0.92) * vary, at: 0, attack: 0.002, hold: 0, release: 0.06 }, { clip: 'y-sub', gain: 0.25 + 0.3 * k + (kills ? 0.2 : 0), rate: (kills ? 0.85 : 1) * vary, at: 0.01, attack: 0.002, hold: 0, release: 0.08 });
  return { ...p, name: `hit:heavy:${el ?? 'plain'}`, wet: kills ? 0.06 : 0.02 };
}

/** An archer's arrow landing: in a body, in soft ground, or against stone and timber. why: design/2026-12-22-arrows-sound-like-arrows */
export const composeArrow = (on: 'body' | 'ground' | 'wall', rand: Rand = Math.random): Plan => said(on === 'body' ? 'hit:arrow' : 'impact:arrow', ARROWS[on], rand);
const ARROWS = { body: ['arrow-body', 6, 0.56], ground: ['arrow-ground', 5, 0.22], wall: ['arrow-wall', 4, 0.37] } as const satisfies Record<string, Takes>;

/** A plant struck: a chop into a woody stem from a blow, and the element's own landing if it has one. why: design/2026-12-23-vines-sound-like-vines */
export function composeVineHit(el: ElementName | null, amount: number, chopped: boolean, rand: Rand = Math.random): Plan {
  const layers: Layer[] = chopped ? one('', pick(['vine-hit-1', 'vine-hit-2', 'vine-hit-3'], rand), 0.55, 0.96 + 0.08 * rand()).layers : [];
  if (el && el !== 'sigil') layers.push(...composeHit(el, amount, rand, false).layers);
  return { name: 'hit:vine', layers, wet: 0 };
}

/** A plant giving way: the stem cracks and its twigs fall. */
export const composeVineBreak = (rand: Rand = Math.random): Plan => one('death:vine', pick(['vine-break-1', 'vine-break-2'], rand), 0.6);

/** A heal's tick on a body: Life's kit, where it has one. */
export function composeHeal(rand: Rand = Math.random): Plan {
  const k = kitOf('life')?.tick;
  return kitPlan('kit:tick', k?.length ? k : LIFE_KIT.tick, rand);
}

/** A body dying: its voice and its fall, and the element that killed it (never Sigil's bell). */
export function composeDeath(kind: EnemyKind, el: ElementName | null, rand: Rand = Math.random): Plan {
  const p = said(`death:${kind}`, VOICES[kind].die, rand, 0.04);
  if (el && el !== 'sigil') p.layers.push({ clip: pick(ELEMENTS[el].impact, rand), gain: 0.5, rate: ELEMENTS[el].rate, at: 0, attack: 0.002, hold: 0, release: 0.06 });
  return p;
}

/** The n-th of graduation's lanterns catching: a little lighter for each seat (sim teaching.ts). why: design/2026-12-22-lanterns-catch */
export const composeBench = (n: number): Plan => one('bench', 'lantern-light', 0.55, 0.92 + 0.05 * n, 0);

export const composeDowned = (): Plan => many('downed', 0.1, ['y-lose', 0.5, 1.5], ['punch-heavy-1', 0.7]);

/** A wizard's steps on ground that isn't stone. why: design/2026-12-26-steps-by-the-ground */
const STEPS: Readonly<Record<Exclude<Underfoot, 'stone'>, Takes>> = {
  grass: ['foot-grass', 8, 0.18], dirt: ['foot-dirt', 8, 0.15], leaves: ['foot-leaves', 8, 0.16], snow: ['foot-snow', 8, 0.16], water: ['foot-water', 6, 0.17], planks: ['foot-planks', 8, 0.15],
};
export const composeFootstep = (rand: Rand = Math.random, by: EnemyKind | null = null, on: Underfoot = 'stone'): Plan => {
  const step = voiceOf(by)?.step;
  if (step) return said(`foot:${by}`, step, rand);
  if (on === 'stone') return one('foot', pick(['foot-1', 'foot-2', 'foot-3', 'foot-4', 'foot-5'], rand), 0.42, 1, 0);
  return said(`foot:${on}`, STEPS[on], rand);
};

export type EnemyKind = keyof typeof VOICES;
export const ENEMY_KINDS = Object.keys(VOICES) as EnemyKind[];

/** An enemy's telegraph: heard as the wind-up begins. */
export const composeTelegraph = (kind: EnemyKind, rand: Rand = Math.random): Plan => said(`tell:${kind}`, VOICES[kind].windup, rand);

/** The party's camp for the night, the roads' fires, the merchant and the coins (camp-sounds.ts). */
export const composeCampMade = (rand: Rand = Math.random): Plan => said('camp:made', ['camp-made', 2, 0.35], rand);
export const composeFireLit = (): Plan => one('camp:lit', 'camp-fire-lit', 0.49);
export const composeFireOut = (): Plan => one('camp:out', 'camp-fire-out', 0.43);
/** Two turns of it at different speeds, so that they don't come round together. */
export const composeCampFire = (rand: Rand = Math.random): Plan => held('camp:fire', ['camp-fire-loop', 0.22, 1, rand()], ['camp-fire-loop', 0.12, 0.87, rand()]);
export const composeSit = (rand: Rand = Math.random): Plan => said('camp:sit', ['camp-sit', 3, 0.17], rand);
export const composeRise = (rand: Rand = Math.random): Plan => said('camp:rise', ['camp-rise', 2, 0.16], rand);
export const composeCook = (): Plan => one('camp:cook', 'camp-cook', 0.3);
export const composeBellsSet = (rand: Rand = Math.random): Plan => said('trap:bells-set', ['trap-bells-set', 2, 0.23], rand);
export const composeBellsRing = (rand: Rand = Math.random): Plan => said('trap:bells-ring', ['trap-bells-ring', 3, 0.42], rand);
export const composeSnareSet = (rand: Rand = Math.random): Plan => said('trap:snare-set', ['trap-snare-set', 2, 0.26], rand);
export const composeSnareSnap = (rand: Rand = Math.random): Plan => said('trap:snare-snap', ['trap-snare-snap', 2, 0.44], rand);
/** One thing out in the quiet land (land-life.ts), under your own steps. */
const LAND_SOUNDS = {
  songbird: ['land-songbird', 8, 0.08], insect: ['land-insect', 3, 0.08], woodpecker: ['land-woodpecker', 3, 0.13], pigeon: ['land-pigeon', 2, 0.05], jay: ['land-jay', 1, 0.07],
  bough: ['land-bough', 3, 0.07], leaves: ['land-leaves', 4, 0.08], owl: ['land-owl', 4, 0.04], cricket: ['land-cricket', 4, 0.05], fox: ['land-fox', 1, 0.05],
  oldTrunk: ['oldwood-trunk', 4, 0.11], oldDrop: ['oldwood-drop', 6, 0.1], oldBird: ['oldwood-bird', 4, 0.04], passStone: ['pass-stone', 6, 0.13], passBird: ['pass-bird', 1, 0.06], passGust: ['pass-gust', 2, 0.07], oldSmall: ['oldwood-small', 4, 0.09],
} as const satisfies Record<string, Takes>;
export type LandSound = keyof typeof LAND_SOUNDS;
export const composeLand = (what: LandSound, rand: Rand = Math.random): Plan => said(`land:${what}`, LAND_SOUNDS[what], rand);
/** What people and goblins on the roads are at before they have seen you, one blow of it. */
const WORK_SOUNDS = { axe: ['work-axe', 7, 0.39], dig: ['work-dig', 6, 0.34], pick: ['work-pick', 5, 0.52], door: ['work-door', 4, 0.41], club: ['work-club', 4, 0.27], jar: ['work-jar', 4, 0.36] } as const satisfies Record<string, Takes>;
export type WorkSound = keyof typeof WORK_SOUNDS;
export const composeWork = (what: WorkSound, rand: Rand = Math.random): Plan => said(`work:${what}`, WORK_SOUNDS[what], rand);
export const composeLampCatch = (rand: Rand = Math.random): Plan => said('town:lamp', ['town-lamp-catch', 3, 0.28], rand);
export const composeShadesCome = (rand: Rand = Math.random): Plan => said('shades:come', ['shade-come', 4, 0.31], rand);
export const composeDeadRise = (rand: Rand = Math.random): Plan => said('dead:rise', ['dead-rise', 5, 0.35], rand);
export const composeRelief = (rand: Rand = Math.random): Plan => said('folk:relief', ['folk-relief', 1, 0.26], rand);
/** Those who wait on the roads and think they are alone: a sniff, a mutter, a bone settling; `pair` is two goblins, one answering the other. */
const IDLE_SOUNDS = { goblin: ['goblin-idle', 10, 0.12], pair: ['pair-talk', 4, 0.1], brute: ['brute-idle', 5, 0.22], bones: ['bones-idle', 5, 0.22], cult: ['cult-idle', 4, 0.1] } as const satisfies Record<string, Takes>;
export type IdleVoice = keyof typeof IDLE_SOUNDS;
export const composeIdle = (who: IdleVoice, rand: Rand = Math.random): Plan => said(`idle:${who}`, IDLE_SOUNDS[who], rand);
/** The leaking trough above the opening's quarry. */
export const composeTroughDrip = (rand: Rand = Math.random): Plan => said('trough:drip', ['trough-drip', 6, 0.15], rand);
/** A brute, or anybody else as heavy, freezing through and breaking. */
export const composeIceBody = (what: 'set' | 'break', rand: Rand = Math.random): Plan => said(`ice-body:${what}`, what === 'set' ? ['ice-body-set', 3, 0.55] : ['ice-body-break', 4, 0.78], rand);
/** A lamp of the west road coming back on. */
export const composeLampOn = (rand: Rand = Math.random): Plan => said('lamp:on', ['lamp-on', 5, 0.22], rand);
/** A lake's edge: a small wave on the stones, or something going in further out. */
export const composeShore = (what: 'lap' | 'plop', rand: Rand = Math.random): Plan => said(`shore:${what}`, what === 'lap' ? ['shore-lap', 6, 0.13] : ['shore-plop', 4, 0.16], rand);
/** Somebody dragged off on a sledge: the rope drawn tight, and let go. */
export const composeSledge = (what: 'start' | 'stop', rand: Rand = Math.random): Plan => said(`sledge:${what}`, what === 'start' ? ['sledge-start', 3, 0.31] : ['sledge-stop', 3, 0.33], rand);
/** Its runners on the road, from anywhere in one of two recordings. */
export const composeSledgeDrag = (rand: Rand = Math.random): Plan => held('sledge', [`sledge-loop-${rand() < 0.5 ? 1 : 2}`, 0.2, 0.97 + 0.06 * rand(), rand()]);
/** Whoever lies on it, calling through a gag, and freed. */
export const composeCaptive = (what: 'call' | 'free', rand: Rand = Math.random): Plan => said(`captive:${what}`, what === 'call' ? ['captive-call', 6, 0.18] : ['captive-free', 2, 0.18], rand);
/** The dead a necromancer held up, all falling apart with him. */
export const composeDeadFall = (rand: Rand = Math.random): Plan => said('dead:fall', ['dead-fall', 3, 0.72], rand);
/** A skeleton that leaps: drawing itself together, and coming down. */
export const composeLeap = (what: 'crouch' | 'land', rand: Rand = Math.random): Plan => said(`leap:${what}`, what === 'crouch' ? ['bone-crouch', 4, 0.6] : ['bone-land', 4, 0.49], rand);
/** The thorns between a ring of stones: a stretch growing, the last one closing it, and all of them withering. */
export const composeThorns = (what: 'grow' | 'shut' | 'wither', rand: Rand = Math.random): Plan => said(`thorns:${what}`, what === 'grow' ? ['thorn-grow', 7, 0.4] : what === 'shut' ? ['thorn-shut', 2, 0.57] : ['thorn-wither', 3, 0.61], rand);
/** An old gate's stone as its light goes round: waking, one carving after another lighting, and running back. */
export const composeSeal = (what: 'wake' | 'tick' | 'slips', rand: Rand = Math.random): Plan => said(`seal:${what}`, what === 'wake' ? ['seal-wake', 2, 0.82] : what === 'tick' ? ['seal-tick', 8, 0.48] : ['seal-slips', 3, 0.53], rand);
export const composeStoneDoors = (rand: Rand = Math.random): Plan => said('gate:doors', ['stone-doors', 2, 0.66], rand);
export const composeCoffer = (rand: Rand = Math.random): Plan => said('gate:coffer', ['coffer-open', 3, 0.43], rand);
/** The long furrow: the roots that hold the ox, the yoke as it splits, and pods. */
export const composeRoot = (what: 'bite' | 'taut' | 'snap', rand: Rand = Math.random): Plan => said(`root:${what}`, ({ bite: ['root-bite', 3, 0.76], taut: ['root-taut', 1, 1.06], snap: ['root-snap', 3, 0.85] } as const)[what], rand);
export const composeYokeBreaks = (rand: Rand = Math.random): Plan => said('yoke:breaks', ['yoke-breaks', 1, 0.97], rand);
export const composePod = (what: 'drop' | 'stir' | 'sprout', rand: Rand = Math.random): Plan => said(`pod:${what}`, ({ drop: ['pod-drop', 3, 0.43], stir: ['pod-stir', 2, 0.82], sprout: ['pod-sprout', 3, 0.94] } as const)[what], rand);
/** The bell he follows, as it is carried along, and as it is taken or put down. */
export const composeOxBell = (what: 'walks' | 'set', rand: Rand = Math.random): Plan => what === 'walks' ? one('ox:bell-walks', take('ox-bell-walk', 3, rand), 0.31, 0.95 + 0.1 * rand()) : one('ox:bell-set', 'ox-bell-set-1', 0.35);
/** A footfall of the ox, a log fence he walks through, and a boar run into rock. */
export const composeOxStep = (rand: Rand = Math.random): Plan => said('ox:step', ['ox-step', 3, 0.44], rand);
export const composeFenceBreaks = (rand: Rand = Math.random): Plan => said('fence:breaks', ['ring-breaks', 2, 0.55], rand);
export const composeBoarCrash = (rand: Rand = Math.random): Plan => said('boar:crash', ['boar-crash', 3, 1.01], rand);
/** The lamps: a pack calling, and deer that start, run, or are shot down. */
export const composeWolfHowl = (rand: Rand = Math.random): Plan => one('wolf:howl', 'wolf-howl-1', 0.22, 0.95 + 0.1 * rand());
export const composeDeer = (what: 'starts' | 'runs' | 'falls', rand: Rand = Math.random): Plan => said(`deer:${what}`, ({ starts: ['deer-starts', 1, 0.53], runs: ['deer-runs', 3, 0.55], falls: ['thud', 4, 0.4] } as const)[what], rand);
/** The gang: the chief's chair coming down and heaved up, his hams landing, and him sitting down to sulk; and the antlers falling off the shaman (the lamps). */
export const composeChair = (what: 'falls' | 'up' | 'sulks', rand: Rand = Math.random): Plan => said(`chair:${what}`, ({ falls: ['chair-falls', 3, 0.83], up: ['chair-up', 1, 0.69], sulks: ['chief-sulks', 1, 0.51] } as const)[what], rand);
export const composeHamLands = (rand: Rand = Math.random): Plan => said('ham:lands', ['ham-lands', 4, 0.54], rand);
export const composeAntlersFall = (rand: Rand = Math.random): Plan => said('antlers:fall', ['antlers-off', 2, 0.65], rand);
/** The oath: doors the dead carry, their forks, the ring they make round King Sverre, and them walking. */
export const composeDoor = (what: 'hit' | 'catches' | 'burnt' | 'falls' | 'lifts', rand: Rand = Math.random): Plan => said(`door:${what}`, ({ hit: ['door-hit', 3, 0.69], catches: ['door-catches', 2, 0.86], burnt: ['door-burnt', 3, 0.84], falls: ['door-falls', 4, 0.65], lifts: ['door-lifts', 3, 0.54] } as const)[what], rand);
export const composeForks = (rand: Rand = Math.random): Plan => said('forks', ['fork-jab', 2, 0.36], rand);
export const composeRing = (what: 'breaks' | 'shoved', rand: Rand = Math.random): Plan => said(`ring:${what}`, ({ breaks: ['ring-breaks', 2, 0.69], shoved: ['ring-shove', 3, 0.7] } as const)[what], rand);
export const composeDoorsWalk = (rand: Rand = Math.random): Plan => held('doors:walk', ['doors-walk', 0.45, 0.97 + 0.06 * rand(), rand()]);
/** Bony hands come up out of the ground. */
export const composeHandsUp = (rand: Rand = Math.random): Plan => said('hands:up', ['hands-up', 3, 1.04], rand);
/** The war: the wagon of ice, the gate it rams, its walls, and the warlord's ram. */
export const composeWarWagon = (what: 'slides' | 'apart', rand: Rand = Math.random): Plan => what === 'slides'
  ? said('war:slides', ['sledge-start', 3, 0.6], rand)
  : many('war:apart', 0, ['gate-breaks-1', 0.6, 0.94 + 0.06 * rand()], [take('ice-side-falls', 3, rand), 0.9, 0.95, 0.05]);
export const composeGateRammed = (how: 'holds' | 'bumps' | 'breaks', rand: Rand = Math.random): Plan => said(`gate:${how}`, ({ holds: ['gate-rammed', 3, 0.84], bumps: ['gate-rammed', 3, 0.35], breaks: ['gate-breaks', 1, 0.85] } as const)[how], rand);
export const composeIceWall = (what: 'cracks' | 'falls' | 'coat', rand: Rand = Math.random): Plan => said(`ice:${what}`, ({ cracks: ['ice-cracks', 4, 0.91], falls: ['ice-side-falls', 3, 1.18], coat: ['own-ice-cracks', 3, 1.01] } as const)[what], rand);
export const composeBucketFreezes = (rand: Rand = Math.random): Plan => said('bucket:freezes', ['bucket-freezes', 2, 0.56], rand);
export const composeRamSwing = (rand: Rand = Math.random): Plan => said('ram:swing', ['ram-swing', 3, 0.52], rand);
export const composeHauled = (rand: Rand = Math.random): Plan => held('war:hauled', [`sledge-loop-${rand() < 0.5 ? 1 : 2}`, 0.35, 0.85 + 0.05 * rand(), rand()]);
export const composeIceMelts = (rand: Rand = Math.random): Plan => held('ice:melts', ['ice-melts', 0.3, 1, rand()]);
export const composeShieldsMarch = (rand: Rand = Math.random): Plan => held('war:march', ['ranks-march', 0.4, 0.97 + 0.06 * rand(), rand()]);
/** The spare sun: the brass mirrors, light that gathers and comes down, the pit's fire and what the priest holds of it, and the lid. The flames are the players' own Fire. */
export const composeMirror = (what: 'breaks' | 'up', rand: Rand = Math.random): Plan => said(`mirror:${what}`, ({ breaks: ['mirror-breaks', 3, 0.76], up: ['mirror-up', 1, 0.39] } as const)[what], rand);
export const composeSunMark = (rand: Rand = Math.random): Plan => said('sun:mark', ['sp-place-fire', 2, 0.33], rand);
export const composeSunFalls = (rand: Rand = Math.random): Plan => said('sun:falls', ['sp-missile-lands-fire', 6, 0.55], rand);
export const composeSunBlind = (rand: Rand = Math.random): Plan => said('sun:blind', ['fire-die', 4, 0.42], rand);
export const composeLidCloses = (rand: Rand = Math.random): Plan => said('lid:closes', ['stone-doors', 2, 0.75], rand);
export const composeSunHeld = (rand: Rand = Math.random): Plan => held('sun:held', ['sp-fire-spray-loop', 0.3, 0.97 + 0.06 * rand(), rand()]);
export const composePitFire = (rand: Rand = Math.random): Plan => held('sun:pit', ['camp-fire-loop', 0.24, 0.94, rand()], ['camp-fire-loop', 0.16, 0.85, rand()]);
/** A pupil's rod being filled at its crystal, and all of a class's going dark. */
export const composeRodFills = (rand: Rand = Math.random): Plan => said('rod:fills', ['rod-fills', 2, 0.55], rand);
export const composeRodsDark = (rand: Rand = Math.random): Plan => said('rods:dark', ['rods-dark', 2, 0.7], rand);
/** The evening class: the bell, the Shield of glass, chalk, his Arcane, the hill, and his staff. */
export const composeSchoolBell = (rand: Rand = Math.random): Plan => said('class:bell', ['trap-bells-ring', 3, 0.5], rand);
export const composeGlassDome = (what: 'shuts' | 'breaks', rand: Rand = Math.random): Plan => said(`dome:${what}`, ({ shuts: ['shield-shuts', 2, 0.44], breaks: ['shield-breaks', 1, 1.33] } as const)[what], rand);
export const composeChalkLands = (rand: Rand = Math.random): Plan => said('chalk:lands', ['chalk-lands', 4, 1.13], rand);
export const composeArcaneGathers = (rand: Rand = Math.random): Plan => said('vidar:gathers', ['arcane-gathers', 1, 0.55], rand);
export const composeArcaneLetsGo = (rand: Rand = Math.random): Plan => said('vidar:lets-go', ['arcane-lets-go', 2, 1.09], rand);
export const composeHillSlides = (rand: Rand = Math.random): Plan => said('hill:slides', ['hill-slides', 1, 0.68], rand);
export const composeStaffBreaks = (rand: Rand = Math.random): Plan => said('staff:breaks', ['staff-breaks', 1, 0.54], rand);
/** The lake: water torn open and falling together, its walls beside you (`walls`), a brass arm turning in its stand (as the court's ring does) and knocking home. */
export const composeLane = (what: 'opens' | 'shuts', rand: Rand = Math.random): Plan => said(`lane:${what}`, ({ opens: ['sp-nova-water', 5, 0.5], shuts: ['lane-shuts', 2, 0.73] } as const)[what], rand);
export const composeWaterWalls = (rand: Rand = Math.random): Plan => held('lake:walls', ['brook-loop-2', 0.07, 1, rand()], ['fall-loop-1', 0.07, 0.95, rand()]);
export const composeArmTurns = (rand: Rand = Math.random): Plan => held('arm:turns', ['ring-grind', 0.1, 1.15, rand()]);
export const composeArmStops = (rand: Rand = Math.random): Plan => said('arm:stops', ['arm-stops', 3, 0.52], rand);
/** Its Landlord: the church's bell, the wave it warns of, and the whole lake falling in. */
export const composeChurchBell = (rand: Rand = Math.random): Plan => said('church:bell', ['church-bell', 2, 0.42], rand);
export const composeLordWave = (what: 'piles' | 'rolls', rand: Rand = Math.random): Plan => said(`wave:${what}`, ({ piles: ['wave-piles', 1, 0.65], rolls: ['wave-rolls', 3, 0.64] } as const)[what], rand);
export const composeLakeFloods = (rand: Rand = Math.random): Plan => many('lake:floods', 0, [take('wave-rolls', 3, rand), 0.83, 0.9], [take('lane-shuts', 2, rand), 0.88, 0.85, 0.12], [take('wave-rolls', 3, rand), 0.51, 1, 0.5]);
/** The arm as he heaves at it, as it comes out of the ground, and as he drops it. */
export const composeArmTorn = (what: 'heaves' | 'loose' | 'drops', rand: Rand = Math.random): Plan => said(`arm:${what}`, ({ heaves: ['arm-stops', 3, 0.42], loose: ['stone-torn', 1, 1.04], drops: ['arm-drops', 1, 0.96] } as const)[what], rand);
/** He climbs out, dives back, and sits down hard at the end; and the bubbles that say where he comes up. */
export const composeLord = (what: 'climbs' | 'dives', rand: Rand = Math.random): Plan => said(`landlord:${what}`, ({ climbs: ['lord-climbs', 3, 0.6], dives: ['lord-dives', 1, 0.57] } as const)[what], rand);
export const composeLordSits = (rand: Rand = Math.random): Plan => many('landlord:sits', 0, [take('brute-die', 4, rand), 0.5, 1, 0.55]);
/** On the lake's land: the pike's swirl before a leap, the leap, the water it goes back into, the road it comes down on and slaps; and a bed set down. */
export const composePike = (what: 'coils' | 'leaps' | 'dives' | 'lands' | 'slaps', rand: Rand = Math.random): Plan => {
  // (it goes on slapping for seconds: those come from two sets of takes, so that they don't repeat)
  const [clip, n, gain] = ({ coils: ['pike-coils', 1, 0.28], leaps: ['pike-leaps', 1, 0.53], dives: ['lord-dives', 1, 0.45], lands: ['pike-slaps', 2, 0.6], slaps: rand() < 0.35 ? ['pike-slaps', 2, 0.42] : ['ham-lands', 4, 0.42] } as const satisfies Record<string, Takes>)[what];
  return one(`pike:${what}`, take(clip, n, rand), gain, 0.94 + 0.12 * rand());
};
export const composeBedDrops = (rand: Rand = Math.random): Plan => said('bed:drops', ['bed-drops', 2, 0.63], rand);
export const composeBubbles = (rand: Rand = Math.random): Plan => held('landlord:bubbles', ['water-gurgle', 0.4, 1.1, rand()]);
/** The supper bell: a log on a link of the old chain, and the straw it is wrapped in coming off. */
export const composeChainKnock = (how: 'slow' | 'quick' | 'wrapped' | 'sword', rand: Rand = Math.random): Plan => said(`chain:${how}`, ({ slow: ['link-knock', 6, 0.9], quick: ['link-tap', 4, 0.55], wrapped: ['link-muffled', 2, 0.45], sword: ['link-hilt', 4, 0.71] } as const)[how], rand);
export const composeBellRags = (rand: Rand = Math.random): Plan => said('chain:rags', ['land-leaves', 4, 0.5], rand);
/** Four slow knocks on a chain that isn't in this land: the same iron, with the air between taking its edge off. */
export const composeFarKnocks = (rand: Rand = Math.random): Plan => { const p = many('chain:far', 0, ...[0, 1.25, 2.5, 3.75].map((at): [string, number, number, number] => [take('link-knock', 6, rand), 0.5, 0.94, at])); for (const l of p.layers) l.lowpass = 1100; return p; };
/** On its land: Kaja's quilt wrenched at, and off; the goats on their sledge, and off it; the pot let go of, set down, and tugged at by whoever wants it back; a dead watchman going down. */
export const composeQuilt = (what: 'tug' | 'off', rand: Rand = Math.random): Plan => said(`quilt:${what}`, ({ tug: ['quilt-tug', 4, 0.4], off: ['quilt-off', 1, 0.44] } as const)[what], rand);
export const composeGoats = (what: 'bleat' | 'loose', rand: Rand = Math.random): Plan => said(`goats:${what}`, ({ bleat: ['goat-bleat', 5, 0.21], loose: ['goats-loose', 3, 0.35] } as const)[what], rand);
export const composeSupperPot = (what: 'drops' | 'set' | 'pulled', rand: Rand = Math.random): Plan => said(`pot:${what}`, ({ drops: ['pot-drops', 3, 0.58], set: ['pot-set', 2, 0.49], pulled: ['pot-pulled', 3, 0.43] } as const)[what], rand);
export const composeWatchmanFalls = (rand: Rand = Math.random): Plan => said('watchman:falls', ['watchman-falls', 3, 0.48], rand);
/** Its troll, lower than a brute: it hears a knock, draws back, brings its fists down, eats, goes off to sulk, and sits down hard. */
export const composeTroll = (what: 'hears' | 'draws' | 'fists' | 'eats' | 'sulks' | 'sits', rand: Rand = Math.random): Plan => {
  // (a bite, and a slower chew after it)
  if (what === 'eats') return many('troll:eats', 0, [take('troll-eats', 6, rand), 0.55], [take('troll-eats', 6, rand), 0.28, 0.9, 0.9 + 0.3 * rand()]);
  const [clip, n, gain, rate] = ({ hears: ['brute-idle', 5, 0.55, 0.84], draws: ['brute-windup', 4, 0.75, 0.86], fists: ['troll-fists', 4, 0.75, 1], sits: ['troll-fists', 4, 0.45, 0.9], sulks: ['chief-sulks', 1, 0.6, 0.86] } as const)[what];
  return one(`troll:${what}`, take(clip, n, rand), gain, rate);
};
/** The Cook's tower, his stew, him sitting down hard, his ladle swung at somebody, and pot lids: rattled before a run, struck off, and all in a heap. */
export const composeTower = (what: 'leg' | 'falls', rand: Rand = Math.random): Plan => (what === 'leg' ? said('tower:leg', ['leg-breaks', 2, 0.49], rand)
  : many('tower:falls', 0, [take('leg-breaks', 2, rand), 0.5], [take('ring-breaks', 2, rand), 0.65, 0.95, 0.28], [take('lid-off', 4, rand), 0.25, 1, 0.75]));
export const composeStew = (what: 'thrown' | 'lands', rand: Rand = Math.random): Plan => said(`stew:${what}`, ({ thrown: ['stew-throw', 2, 0.33], lands: ['stew-lands', 3, 0.53] } as const)[what], rand);
export const composeCookDrops = (rand: Rand = Math.random): Plan => said('cook:drops', ['thud', 4, 0.5], rand);
export const composeCookSwings = (rand: Rand = Math.random): Plan => many('cook:swings', 0, [take('goblin-windup', 6, rand), 0.13], [take('bruiser-swing', 5, rand), 0.27, 1, 0.4]);
export const composeLids = (what: 'shake' | 'off' | 'crash', rand: Rand = Math.random): Plan => (what === 'crash'
  ? many('lids:crash', 0, [take('lid-off', 4, rand), 0.42], [take('thud', 4, rand), 0.45, 1, 0.08], [take('lid-off', 4, rand), 0.36, 0.95, 0.17])
  : said(`lids:${what}`, ({ shake: ['lids-shake', 3, 0.34], off: ['lid-off', 4, 0.42] } as const)[what], rand));
/** A sworn knight on the oath's land: a spell on the gravestone he holds before him, that stone as it goes on his back, and his steps up to the hill. */
export const composeSworn = (what: 'guards' | 'takes' | 'steps', rand: Rand = Math.random): Plan => said(`sworn:${what}`, ({ guards: ['stone-on-shield', 4, 0.4], takes: ['stone-torn', 1, 0.5], steps: ['knight-step', 4, 0.15] } as const)[what], rand);
/** The spare sun's people: a hood thrown off, and the few on the hill as the sun comes up. */
export const composeHoodOff = (rand: Rand = Math.random): Plan => said('sun:hood', ['sleeve', 5, 0.3], rand);
export const composeSunrise = (): Plan => one('sun:rises', 'cheer-small', 0.3);
/** King Sverre's last two rounds: a gravestone wrenched up and thrown, and landing; his leap; the stone door on Yrsa's line, and the line as it breaks; and between them the horn he throws away, and the door torn off his barrow and set down. */
export const composeKing = (what: 'heaves' | 'stone' | 'lands' | 'hammers' | 'breaks' | 'horn' | 'door' | 'sets', rand: Rand = Math.random): Plan => (what === 'lands'
  ? many('king:lands', 0, [take('troll-fists', 4, rand), 0.7], [take('knight-step', 4, rand), 0.35, 0.9])
  : said(`king:${what}`, ({ heaves: ['stone-torn', 1, 0.8], stone: ['gravestone-lands', 3, 0.7], hammers: ['stone-on-shield', 4, 0.61], breaks: ['line-breaks', 1, 0.61], horn: ['horn-thrown', 1, 0.39], door: ['stone-torn', 1, 1.04], sets: ['troll-fists', 4, 0.45] } as const)[what], rand));
/** What is heard as the world stands still for the stag, and for the chief (scene-sounds.ts). */
export const composeStagStrikes = (rand: Rand = Math.random): Plan => said('stag:strikes', ['stag-strikes', 2, 1.07], rand);
export const composePoleDrops = (rand: Rand = Math.random): Plan => said('pole:drops', ['pole-drops', 1, 0.67], rand);
export const composeForksStamp = (how: 'one' | 'all', rand: Rand = Math.random): Plan => how === 'one'
  ? said('forks:one', ['fork-stamps', 2, 0.61], rand)
  : many('forks:all', 0, ...[0, 0.03, 0.055, 0.09].map((at, k): [string, number, number, number] => [`fork-stamps-${1 + (k % 2)}`, 0.5, 0.92 + 0.16 * rand(), at]));
/** The necromancer in the pauses of his fight, `t` s in: each clip begins with its first sound, which comes that long after the pause does. */
export const composeMoment = (alone: boolean, t: number): Plan => {
  const [clip, gain, first] = alone ? ['grave-alone', 0.44, 0.516] as const : ['grave-call', 0.7, 0.785] as const;
  return { name: `moment:${alone ? 'alone' : 'call'}`, wet: 0, layers: [{ clip, gain, rate: 1, at: Math.max(0, first - t), attack: 0.002, hold: 0, release: 0.06 }] };
};
/** His wave alone, when the call is cut short. */
export const composeGraveWave = (): Plan => one('moment:wave', 'grave-wave', 0.3);
/** People about their day: what their hands are at, two who talk, a word to you, a breath held, and their doors. */
const FOLK_SOUNDS = {
  bucket: ['chore-bucket', 5, 0.19], basket: ['chore-basket', 4, 0.17], barrel: ['chore-barrel', 3, 0.15], graves: ['chore-graves', 3, 0.3], talk: ['folk-talk', 6, 0.08], greet: ['folk-greet', 6, 0.14],
  hush: ['folk-hush', 3, 0.19], 'door-open': ['farm-door', 3, 0.24], 'door-shut': ['farm-door-shut', 2, 0.28],
} as const satisfies Record<string, Takes>;
export type FolkSound = keyof typeof FOLK_SOUNDS;
export const composeFolk = (what: FolkSound, rand: Rand = Math.random): Plan => said(`folk:${what}`, FOLK_SOUNDS[what], rand);
/** A river running past, from anywhere in one of its two recordings. */
export const composeBrook = (rand: Rand = Math.random): Plan => held('brook', [`brook-loop-${rand() < 0.5 ? 1 : 2}`, 0.09, 0.97 + 0.06 * rand(), rand()]);
/** A waterfall: a deep pool under a high one, with the splash at its lip; a small cascade for a low one. */
export const composeFall = (high: boolean, rand: Rand = Math.random): Plan => high
  ? held('fall:high', ['fall-loop-2', 0.3, 0.93 + 0.04 * rand(), rand()], ['fall-loop-3', 0.13, 0.97 + 0.06 * rand(), rand()])
  : held('fall:low', ['fall-loop-1', 0.17, 0.97 + 0.06 * rand(), rand()]);
export const composeTrapTaken = (rand: Rand = Math.random): Plan => said('trap:taken', ['trap-take', 2, 0.2], rand);
export const composeCoins = (rand: Rand = Math.random): Plan => said('coins', ['coins', 4, 0.31], rand);
export const composeBuy = (rand: Rand = Math.random): Plan => said('buy', ['buy', 3, 0.36], rand);
export const composeHorse = (rand: Rand = Math.random): Plan => said('merchant:horse', ['horse', 4, 0.29], rand);
export const composeWagonCreaks = (rand: Rand = Math.random): Plan => said('merchant:wagon', ['wagon-creak', 3, 0.19], rand);

/** What the goblins with a job do beside their blows. */
export const composeDrumBeat = (rand: Rand = Math.random): Plan => said('drum:beat', ['drum-beat', 6, 0.5], rand);
export const composeDrumBreak = (rand: Rand = Math.random): Plan => said('drum:break', ['drum-break', 2, 0.55], rand);
export const composePotBurst = (rand: Rand = Math.random): Plan => said('pot:burst', ['pot-burst', 4, 0.64], rand, 0.03);
export const composeReload = (rand: Rand = Math.random): Plan => said('ballista:reload', ['ballista-reload', 2, 0.31], rand);
export const composeCrossbowReload = (rand: Rand = Math.random): Plan => said('crossbow:reload', ['crossbow-reloads', 2, 0.33], rand);
export const composeBoltLands = (rand: Rand = Math.random): Plan => said('ballista:lands', ['ballista-hit', 4, 0.75], rand);
export const composeWheelBlock = (rand: Rand = Math.random): Plan => said('wheel:block', ['wheel-block', 4, 0.44], rand);
/** A shot on a goblin's shield: a knock on its boards, `worn` with a split in it. */
export const composeShieldKnock = (how: 'wood' | 'worn', rand: Rand = Math.random): Plan => said(`shield:${how}`, how === 'wood' ? ['shield-knock', 5, 0.62] : ['shield-crack', 2, 0.62], rand);
/** His shield gives way, and he goes down behind it. */
export const composeShieldBreaks = (rand: Rand = Math.random): Plan => said('shield:breaks', ['guard-breaks', 2, 0.75], rand, 0.05);
/** A shot broken on rock. */
export const composeRockStops = (rand: Rand = Math.random): Plan => said('rock:stops', ['rock-stops', 3, 0.7], rand, 0.05);
export const composeSting = (rand: Rand = Math.random): Plan => said('bees:sting', ['bees-sting', 3, 0.47], rand);
export const composeBeesGone = (rand: Rand = Math.random): Plan => said('bees:gone', ['bees-die', 2, 0.2], rand);
/** A swarm in the air: each at its own pitch, from anywhere in the recording. */
export const composeBees = (rand: Rand = Math.random): Plan => held('bees', ['bees-loop', 0.3, 0.94 + 0.14 * rand(), rand()]);

/** An enemy's blow leaving it: the strike or release. What it hits has its own sound. */
export const composeStrike = (kind: EnemyKind, rand: Rand = Math.random): Plan => said(`strike:${kind}`, VOICES[kind].swing, rand);

/** Who shouts with a small goblin's throat. */
const SHOUTS: ReadonlySet<EnemyKind> = new Set(['swarmer', 'wheeler', 'firepot', 'boltcart', 'beekeeper']);
/** Who charges out of a portal with a cry of his own. */
export const cryOf = (kind: EnemyKind | undefined): keyof typeof CRIES | null => (kind === 'brute' ? 'brute' : kind && SHOUTS.has(kind) ? 'goblin' : null);
/** A cry (cries.ts picks the take, its pitch and when): `wait` s from now; `far`: over the water, duller. */
export function composeCry(who: keyof typeof CRIES, n: number, rate = 1, wait = 0, far = false): Plan {
  const { clip, gains } = CRIES[who], p = one(`cry:${who}`, `${clip}-${n + 1}`, gains[n], rate, 0.03);
  p.layers[0].at = wait;
  if (far) p.layers[0].lowpass = 3200;
  return p;
}

export const WEAPON_MOVES = ['strike', 'sweep', 'heavy', 'block', 'parry', 'retreat', 'dash', 'miss', 'knock'] as const;
export type WeaponMove = typeof WEAPON_MOVES[number];

/** A weapon move in the hands, tinted by what the weapon is made of. An element with a `tick` tints with that: its `hit` is too long to hear every swing. */
export function composeMove(move: WeaponMove, el: ElementName | null, rand: Rand = Math.random, at = 0): Plan {
  const tick = kitOf(el ?? undefined)?.tick;
  const tint = el && el !== 'sigil' && !tick?.length ? [[pick(ELEMENTS[el].hit, rand), 0.3 * ELEMENTS[el].gain, ELEMENTS[el].rate * 1.1] as [string, number, number]] : [];
  const plan = moveOf(move, tint, rand, at);
  if (SWUNG.has(move)) plan.layers.push(sleeve(rand));
  if (tick?.length && TINTED.has(move)) plan.layers.push(...kitPlan('', tick, rand, 1, TICK_TINT).layers);
  return plan;
}
/** How much louder a `tick` is as a weapon's tint than on a healed body: it has a whoosh over it. */
const TICK_TINT = 2.5;
/** The moves whose blade is heard going through the air. */
const SWUNG: ReadonlySet<WeaponMove> = new Set(['strike', 'sweep', 'heavy', 'retreat', 'miss']);
const TINTED: ReadonlySet<WeaponMove> = new Set(['strike', 'sweep', 'heavy', 'retreat', 'dash']);
function moveOf(move: WeaponMove, tint: [string, number, number][], rand: Rand, at: number): Plan {
  switch (move) {
    case 'strike': if (at === 2) return many('move:strike:last', 0, [takeOf('sword-sweep', rand), 0.36, 0.84], ['y-whoosh', 0.3, 0.8], ...tint);
      if (at === 1) return many('move:strike:back', 0, [takeOf('sword-swing', rand), 0.27, 1.14], ...tint);
      return many('move:strike', 0, [takeOf('sword-swing', rand), 0.27], ...tint);
    case 'sweep': return many('move:sweep', 0, [takeOf('sword-sweep', rand), 0.27], ...tint);
    case 'heavy': return many('move:heavy', 0.02, [takeOf('sword-sweep', rand), 0.34, 0.86], ['chop-1', 0.55, 0.85, 0.03], ['y-sub', 0.42], ...tint);
    case 'block': return many('move:block', 0, ['shield-hit-3', 0.5, 0.9], ['punch-1', 0.4]);
    case 'parry': return many('move:parry', 0.1, ['shield-hit-1', 0.85, 1.25], ['y-sigil', 0.4, 1.4]);
    case 'retreat': return many('move:retreat', 0, [takeOf('sword-swing', rand), 0.24, 0.92], ...tint);
    case 'dash': return many('move:dash', 0, ['y-whoosh', 0.55, 1.2], ...tint);
    // a swing that meets nobody: the air alone. One that meets somebody and does them no harm: a dull thud on top of the swing
    case 'miss': return many('move:miss', 0, [takeOf('sword-swing', rand), 0.24, 0.9]);
    case 'knock': return many('move:knock', 0, ['punch-1', 0.6, 0.8], ['chop-1', 0.35, 0.7]);
  }
}

/** What an aura with this element in it sounds like while it lasts, if Sigil's kit has that. */
export function composeAuraLoop(el: ElementName, rand: Rand = Math.random): Plan | null {
  const l = kitOf('sigil')?.spells?.[`hold:aura+${el}`];
  return l?.length ? kitPlan(`kit:aura:${el}`, l, rand) : null;
}

/** A thrown missile (a boulder, or with Fire leading, a fireball) landing: its kit's own if it has one, else an impact. */
export function composeMissileLand(el: ElementName, size: number, rand: Rand = Math.random): Plan {
  const l = kitOf(el)?.spells?.['land:missile'];
  if (l?.length) return kitPlan('kit:land', l, rand);
  return (el === 'earth' || el === 'fire') && !kitOf(el)?.land ? clipPlan(`impact:${el}`, `missile-lands-${el}`, rand, Math.min(1, 0.45 + 0.45 * size))
    // a rock with something else leading it lands as that element's kit has it, or as the rock with a splash of the element
    : kitOf(el) ? composeImpact(el, size, rand) : { name: `impact:${el}`, wet: 0, layers: [clipLayer('missile-lands-earth', rand), ...composeImpact(el, 0.8, rand).layers] };
}

/** Orbitals circling their caster, and one of them striking: Sigil's kit, where it has them. */
export function composeOrbStrike(rand: Rand = Math.random): Plan | null {
  const l = kitOf('sigil')?.spells?.['strike:orbitals'];
  return l?.length ? kitPlan('kit:orbstrike', l, rand) : null;
}

/** The ring of Shield's and Sigil's things being taken back: heard often, so it's brief, dull and quiet. */
const DISMISS: Partial<Record<ElementName, readonly [clip: string, gain: number, lowpass: number]>> = { shield: ['shield-hit-1', 0.5, 2400], sigil: ['y-sigil', 0.3, 1800] };
/** Something of yours taken back: its element's kit's sound for that (an empty one means silence), else a soft touch of it. why: design/2026-12-23-playtest-sounds */
export function composeDismiss(el: ElementName, rand: Rand = Math.random): Plan {
  const d = kitOf(el)?.dismiss, soft = DISMISS[el];
  if (d) return kitPlan('kit:dismiss', d, rand);
  if (soft) return { name: `dismiss:${el}`, wet: 0, layers: [{ clip: soft[0], gain: soft[1], rate: 1, at: 0, attack: 0.012, hold: 0.06, release: 0.24, lowpass: soft[2] }] };
  const p = composeImpact(el, 0.4, rand);
  return { ...p, name: `dismiss:${el}`, layers: p.layers.map((l) => ({ ...l, gain: l.gain * 0.45 })) };
}
/** A Blink: Shield's kit's `force`, where it has one. */
export function composeBlink(rand: Rand = Math.random): Plan {
  const k = kitOf('shield')?.force;
  return k?.length ? kitPlan('kit:blink', k, rand) : clipPlan('blink', 'blink', rand);
}
export const composeRockBreak = (rand: Rand = Math.random): Plan => many('wall:break', 0.04, [pick(['earth-hit-3', 'earth-hit-4'], rand), 0.8, 0.8], ['debris', 0.7], ['y-sub', 0.4]);
/** A blow turned aside by a barrier or ward: Shield's kit's `land`, where it has one. Heard often, so it's soft. */
export function composeBlocked(rand: Rand = Math.random): Plan {
  const k = kitOf('shield')?.land;
  return k?.length ? kitPlan('kit:blocked', k, rand) : one('blocked', pick(SHIELD_HITS, rand), 0.5, 1.1);
}

export const UI_SOUNDS = ['move', 'select', 'open', 'close', 'adjust', 'error', 'rebind-pick', 'rebind-hover', 'rebind-swap', 'rebind-reset'] as const;
export type UiSound = typeof UI_SOUNDS[number];

export function composeUi(kind: UiSound): Plan {
  switch (kind) {
    case 'move': return one('ui:move', 'y-tick', 0.5);
    case 'select': return one('ui:select', 'ui-confirm', 0.42);
    case 'open': return one('ui:open', 'ui-open', 0.45);
    case 'close': return one('ui:close', 'ui-close', 0.45);
    case 'adjust': return one('ui:adjust', 'ui-tick', 0.6);
    case 'error': return one('ui:error', 'ui-error', 0.42);
    case 'rebind-pick': return one('ui:rebind-pick', 'd-ui-pickup', 0.6);
    case 'rebind-hover': return one('ui:rebind-hover', 'd-ui-hover', 0.5);
    case 'rebind-swap': return one('ui:rebind-swap', 'd-ui-swap', 0.6);
    case 'rebind-reset': return one('ui:rebind-reset', 'd-ui-reset', 0.6);
  }
}

/** A rune's key pressed: how loud each of its element's takes is, `rune-press-<element>-1` and on. They sit under everything, as they're heard most. */
const KEYS: Partial<Record<ElementName, readonly number[]>> = {
  earth: [0.0304, 0.0248, 0.023],
  water: [0.0373, 0.0289, 0.0308],
  fire: [0.0262, 0.0227, 0.0267],
  cold: [0.0321, 0.0365, 0.0404],
  lightning: [0.035, 0.0292, 0.0332],
  life: [0.0283, 0.0246, 0.029],
  shield: [0.0251, 0.0212, 0.0247],
  sigil: [0.0288, 0.0258, 0.0287],
  arcane: [0.0307, 0.0259, 0.0296],
};
/** A rune going into the queue: its element's own key. One without (Steam, Ice) drops, at its own pitch. */
export function composeQueue(el: ElementName, rand: Rand = Math.random): Plan {
  const tick = kitOf('sigil')?.spells?.queue, own = KEYS[el];
  if (tick?.length) return kitPlan(`queue:${el}`, tick, rand, ELEMENTS[el].blip);
  if (!own) return one(`queue:${el}`, 'rune-blop', 0.063, ELEMENTS[el].blip);
  const k = deal(`rune-press-${el}`, own.length, rand);
  return one(`queue:${el}`, `rune-press-${el}-${k + 1}`, own[k]);
}
export const composeDry = (): Plan => one('dry', 'y-dry', 0.5);

/**
 * Spell rules D's cues (rules-d: Bindings and Concentration), each one clip. A Binding coming back; a Sigil cast with no
 * free Binding; a Shield cast under the reserve; the low-Concentration hum a caster holding fields hears (a loop, its gain set
 * by how strained they are); an Arcane dispel; a coat running out; a charged wall bursting; a puddle boiling.
 */
export const composeBindingBack = (): Plan => one('bind:back', 'd-binding-ready', 0.5, 1, 0.05);
export const composeSigilBlocked = (): Plan => one('cast:sigil-blocked', 'd-sigil-blocked', 0.7);
export const composeShieldBlocked = (): Plan => one('cast:shield-blocked', 'd-shield-blocked', 0.5);
export const composeConcLow = (): Plan => ({ name: 'conc:low', wet: 0, layers: [{ clip: 'd-concentration-low', gain: 0.5, rate: 1, at: 0, attack: 0.4, hold: 0, release: 0.5, loop: true }] });
export const composeDispel = (): Plan => one('cast:dispel', 'd-dispel-unravel', 0.7, 1, 0.1);
export const composeCoatSpent = (): Plan => one('field:coat-spent', 'd-coat-fizzle', 0.7);
export const composeChargeBurst = (): Plan => many('wall:charge-burst', 0.1, ['d-charged-burst', 0.8], ['y-sub', 0.35]);
export const composeBoil = (rand: Rand = Math.random): Plan => said('zone:boil', ['steam-boil', 2, 0.85], rand, 0.05);

/** The director reads a text event's banner into one of these. */
export const composeStinger = (kind: 'wave' | 'clear' | 'lose'): Plan => one(`stinger:${kind}`, `y-${kind}`, 0.5, 1, 0.1);

/** Water left falling on the ground, and its last drops. */
export const composeRain = (): Plan => clipPlan('zone:rain', 'rain-place-loop', Math.random);
export const composeRainStop = (): Plan => clipPlan('stop:rain', 'rain-place-stop', Math.random);
export const composeSteamCloud = (): Plan => ({ name: 'zone:steam', wet: 0, layers: [{ clip: 'steam-cloud-loop', gain: 0.3, rate: 1, at: 0, attack: 0.2, hold: 0, release: 0.3, loop: true }] });
/** Each new patch gets its own starting point, even when several appear together. */
export function composeFrostFog(rand: Rand = Math.random): Plan {
  const ground = kitOf('cold')?.ground;
  return kitPlan('kit:fog', ground?.length ? ground : COLD_KIT.ground, rand);
}
/** A healing spring, while it wells. */
export const composeSpring = (): Plan => { const k = kitOf('life')?.ground; return kitPlan('kit:spring', k?.length ? k : LIFE_KIT.ground, Math.random); };
export const composeSparkField = (): Plan => ({ name: 'zone:spark', wet: 0, layers: [{ clip: 'y-arc-sparks', gain: 0.42, rate: 0.8, at: 0, attack: 0.04, hold: 0, release: 0.2, loop: true }] });

/**
 * The battery's well overloading, heard as it builds before the burst. A drone that
 * climbs a step at each `stage` 0..3 of the overload: an electric buzz over a low rushing hum, a crackle joining from
 * stage 2. Each stage is its own loop, so moving up a stage crossfades into a higher, louder one.
 */
export const composeWellOverload = (stage: number): Plan => ({
  name: `well:overload${stage}`, wet: 0.05,
  layers: [
    { clip: 'y-buzz', gain: 0.16 + 0.08 * stage, rate: 0.6 + 0.16 * stage, at: 0, attack: 0.5, hold: 0, release: 0.5, loop: true },
    { clip: 'y-flow', gain: 0.1 + 0.05 * stage, rate: 0.45 + 0.12 * stage, at: 0, attack: 0.5, hold: 0, release: 0.5, loop: true },
    ...(stage >= 2 ? [{ clip: 'fire-crackle', gain: 0.18 * (stage - 1), rate: 1.4, at: 0, attack: 0.4, hold: 0, release: 0.4, loop: true }] : []),
  ],
});

/**
 * The infusion's generated takes, beat by number of takes (dev server only: audio/infusion-clips.ts loads them from
 * .reference). The frills are tools/sfx/infusion-1.json; `core` (tools/sfx/infusion-2.json) is one sound from
 * the catch to the level-up and its ring-out (docs/explorations/2026-11-30-infusion-moment.md).
 */
export const INFUSION_CLIPS: readonly (readonly [string, number])[] = [['rise', 3], ['spiral', 3], ['core', 6], ['land', 2], ['rune', 3]];

/** Where each core take's climax is (s into the clip, tools/sfx/hit-time.py's peak): it's placed on the release. */
const CORE_PEAK = [1.39, 1.08, 0.52, 0.45, 1.53, 1.36];

/** The settled takes (docs/explorations/2026-11-30-infusion-moment.md); the hold is fitted to core take 2's burst (infusion-beats.ts). */
const INFUSION_SETTLED: Readonly<Record<string, number>> = { rise: 1, spiral: 3, core: 2, land: 2, rune: 3 };

/**
 * The infusion, beat by beat (infusion-beats.ts), `delay` s after the event (the local wizard's turn in the stagger): the
 * ball rising out of the source, its spiral in, the core from the catch to the release (its climax on the release), the
 * landing, and the rune reaching its socket.
 */
export function composeInfusion(delay = 0): Plan {
  // a pinned or settled take for a beat, else the beat cycles its takes play by play (the core: 1, 2, ... 6)
  const played: string[] = [];
  const take = (beat: string): number => {
    const n = INFUSION_CLIPS.find(([b]) => b === beat)?.[1] ?? 1, k = Math.min(n, infusionPick[beat] ?? (infusionPlays % n) + 1);
    played.push(`${beat} ${k}`);
    return k;
  };
  const at = (beat: number) => delay + realOf(beat);
  const L = (beat: string, gain: number, when: number, k = take(beat)): Layer => ({ clip: `gen-inf-${beat}-${k}`, gain, rate: 1, at: Math.max(0, when), attack: 0.005, hold: 0, release: 0.08 });
  const core = take('core');
  const plan: Plan = {
    name: 'infusion', wet: 0.3,
    layers: [L('rise', 0.75, at(0)), L('spiral', 0.8, at(INF.hang)), L('core', 1, at(INF.release) - (CORE_PEAK[core - 1] ?? 1), core), L('land', 0.7, at(INF.land)), L('rune', 0.7, at(INF.rune + INF.runeFly))],
  };
  infusionPlays++;
  const order = INFUSION_CLIPS.map(([b]) => b);
  lastInfusion = played.sort((x, y) => order.indexOf(x.split(' ')[0]) - order.indexOf(y.split(' ')[0])).join(' · ');
  return plan;
}

/** Which take (1-based) each beat plays: the settled ones, and any pinned (setInfusionTakes); the rest cycle. */
const infusionPick: Record<string, number> = { ...INFUSION_SETTLED };
let infusionPlays = 0;
let lastInfusion = '';

/**
 * Pins the infusion's takes (Tune › URL options › Infusion takes, ?infusionTakes=; the Sound Lab's Infusion tab): a number
 * for every beat (`2`), or beat by beat (`rise=1,core=3`); the beats it leaves out keep their settled take, or cycle.
 */
export function setInfusionTakes(spec: string | null): void {
  for (const k of Object.keys(infusionPick)) delete infusionPick[k];
  Object.assign(infusionPick, INFUSION_SETTLED);
  if (!spec) return;
  if (/^\d+$/.test(spec.trim())) { for (const [b] of INFUSION_CLIPS) infusionPick[b] = Math.max(1, Number(spec)); return; }
  for (const part of spec.split(',')) {
    const [b, v] = part.split('=').map((s) => s.trim());
    if (INFUSION_CLIPS.some(([x]) => x === b) && Number(v) >= 1) infusionPick[b] = Number(v);
  }
}

/** The takes the last infusion played ("rise 2 · spiral 2 · ..."), for the caption on screen. */
export const lastInfusionTakes = (): string => lastInfusion;

/** The well bursting as it gives out: a deep boom, a thunder crack and arcs snapping off. */
export const composeWellBurst = (): Plan => many('well:burst', 0.25, ['boom-2', 1, 0.8], ['y-sub', 0.9], ['thunder-crack', 0.7, 1, 0.02], ['y-zap-1', 0.6, 0.8, 0.05], ['y-zap-3', 0.5, 0.7, 0.14]);
export const composeBurning = (): Plan => { const k = kitOf('fire')?.status; return k ? kitPlan('kit:burn', k, Math.random) : flames('burn', 'burning-body-loop'); };
/** Flames that start anywhere in their recording. */
const flames = (name: string, c: 'burning-body-loop' | 'burning-ground-loop'): Plan => { const p = clipPlan(name, c, Math.random); p.layers[0].offset = Math.random(); p.layers[0].attack = 0.15; p.layers[0].release = 0.3; return p; };
export const composeFloorFire = (): Plan => { const k = kitOf('fire')?.ground; return k ? kitPlan('kit:ground', k, Math.random) : flames('floorfire', 'burning-ground-loop'); };
export function composeFlight(el: ElementName): Plan {
  const kit = kitOf(el);
  if (kit?.flight) return kitPlan('kit:flight', kit.flight, Math.random);
  if (el === 'fire' || el === 'earth') return clipPlan(`flight:${el}`, `flight-${el}-loop`, Math.random);
  const v = ELEMENTS[el], [clip, g] = v.body[0];
  return { name: `flight:${el}`, wet: 0, layers: [{ clip, gain: 0.3 * g * v.gain, rate: 1.2 * v.rate, at: 0, attack: 0.05, hold: 0, release: 0.1, loop: true }] };
}

// ---- the opening's second half (set-pieces.ts). why: design/2026-12-24-sounds-of-the-second-half
const held = (name: string, ...ls: [string, number, number, number][]): Plan => ({ name, wet: 0, layers: ls.map(([clip, gain, rate, offset]) => ({ clip, gain, rate, at: 0, attack: 0.15, hold: 0, release: 0.25, loop: true, offset })) });

/** The quarry's hammer: its beam creaking up, stopped short if the hammer is; and the block coming down. */
export const composeHammerRise = (): Plan => one('hammer:rise', 'hammer-rise', 0.6);
export const composeHammerBlow = (rand: Rand = Math.random): Plan => one('hammer:blow', 'hammer-blow', 0.8, 0.95 + 0.1 * rand());
/** The lighthouse: a crackle that stops dead just before the bolt; the bolt on somebody wet, somebody dry, or the sea; and the source's buzz, which chokes as water reaches it. */
export const composeBoltWarning = (): Plan => one('bolt:warn', 'lightning-warn', 0.6);
export function composeBolt(on: 'wet' | 'dry' | 'sea', rand: Rand = Math.random): Plan {
  const l = (clip: string, gain: number, rate: number, at: number, hold: number, release: number, lowpass?: number): Layer => ({ clip, gain, rate, at, attack: 0.002, hold, release, lowpass });
  if (on !== 'wet') return { name: `bolt:${on}`, wet: 0, layers: [l('thunder-crack', on === 'dry' ? 0.5 : 0.25, 1.5 + 0.2 * rand(), 0, 0.3, 0.55)] };
  return { name: 'bolt:wet', wet: 0, layers: [l('thunder-crack', 0.55, 1, 0, 1.4, 1), l('boom-1', 0.38, 1, 0, 0, 0.06), l('thunder-crack', 0.28, 0.6, 0.35, 1.4, 1, 500)] };
}
export const composeCrystalWild = (rand: Rand = Math.random): Plan => held('crystal:wild', ['crystal-wild', 0.28, 1, rand()]);
export const composeCrystalFalter = (): Plan => one('crystal:falter', 'crystal-falter', 0.6);
/** The haul road's wagons: goblins putting their backs into it, no two heaves alike; the wheels; and the load going everywhere. */
export function composeWagonHeave(rand: Rand = Math.random): Plan {
  const growls = ['growl-1', 'growl-2', 'growl-3', 'growl-4'], first = pick(growls, rand), second = pick(growls, rand, first), last = pick(growls, rand, second);
  return many('wagon:heave', 0, [first, 0.3, 1.05 + 0.2 * rand()], [second, 0.32, 0.95 + 0.2 * rand(), 0.06 + 0.1 * rand()], [last, 0.5, 1.1 + 0.15 * rand(), 0.36 + 0.1 * rand()]);
}
export const composeWagonRoll = (k: number, rand: Rand = Math.random): Plan => held('wagon:roll', ['wagon-roll', 0.95, k ? 1.12 : 0.94, rand()]);
export const composeWagonCrash = (rand: Rand = Math.random): Plan => many('wagon:crash', 0, [pick(['boom-1', 'boom-2'], rand), 0.3], ['chop-1', 0.27, 0.55 + 0.1 * rand(), 0.02], ['chop-1', 0.2, 0.7 + 0.15 * rand(), 0.16 + 0.08 * rand()],
  ['debris', 0.3, 0.85 + 0.1 * rand(), 0.05], [pick(['earth-hit-1', 'earth-hit-2'], rand), 0.19, 1, 0.28 + 0.1 * rand()], [pick(['earth-hit-3', 'earth-hit-4'], rand), 0.13, 1, 0.5 + 0.15 * rand()]);
/** The court's ring: a low grind, two turns of it at different speeds, so that together they don't come round again for minutes; and its way up to its track, where it lands. */
export const composeRingGrind = (rand: Rand = Math.random): Plan => held('ring:grind', ['ring-grind', 0.11, 1, rand()], ['ring-grind', 0.11, 0.87, rand()]);
/** Its landing is timed to the ring's rise, so nothing may stretch it. */
export const composeRingLand = (): Plan => { const p = one('ring:land', 'ring-land', 1.1); p.layers[0].fixedRate = true; return p; };
/** A portal hauled wide: heavy cloth ripping, timed to the hauling; and one snapping shut on Arcane, no two alike. */
export const composePortalRip = (): Plan => { const p = one('portal:rip', 'portal-rip', 0.8); p.layers[0].fixedRate = true; return p; };
export const composePortalSnap = (rand: Rand = Math.random): Plan => one('portal:snap', 'portal-snap', 0.95, 0.96 + 0.08 * rand());
/** Your letter: lifted from the bench; and its seal cracking, and the paper unfolding. */
export const composeLetterLift = (): Plan => one('letter:lift', 'letter-lift', 0.3);
export const composeLetterOpen = (): Plan => one('letter:open', 'letter-open', 0.9);
/** Your lantern catching, as you come home to it; a friend's is quieter (director.ts). */
/** The lighthouse's source goes dark: its buzz climbs, blows and falls away as glass. */
export const composeCrystalFlash = (): Plan => { const p = one('crystal:flash', 'crystal-flash', 1.35); p.layers[0].fixedRate = true; return p; };
/** Earth knocks the court's ring a step further round: rock on heavy bronze, `n` from 1. The last knock is lower in the mix: the landing is the sound. */
export const composeRingClang = (n: number, final = false): Plan => one('ring:clang', `ring-clang-${clamp(n, 1, 3)}`, final ? 0.8 : 1.6);
/** The main gate pushed open on the snow, and the first gust through it. */
export const composeGateOpen = (): Plan => many('gate:open', 0, ['gate-open', 1.2], ['gust', 0.6, 1, 0.5]);
/** The store's two frozen doors swing to; they meet 0.75 s in. */
export const composeDoorsShut = (): Plan => { const p = one('doors:shut', 'doors-shut', 1.12); p.layers[0].fixedRate = true; return p; };
/** A wave washing in over the quay's stones, and draining. */
export const composeWave = (rand: Rand = Math.random): Plan => one('sea:wave', take('wave', 3, rand), 0.62);
/** A goblins' ice floe: its edge along the quay's stones, and going under once they have left it. */
export const composeFloeGrind = (): Plan => one('floe:grind', 'floe-grind', 0.5);
export const composeFloeSinks = (): Plan => one('floe:sinks', 'floe-sinks', 0.5);
/** The rocks and ice that shut the haul road give way. */
export const composeRoadOpens = (): Plan => { const p = one('road:opens', 'road-opens', 0.55); p.layers[0].fixedRate = true; return p; };
/** Home again: the evening's few birds, the graduates' cheer for the first lantern, and the older hands' tired one after it. */
export const composeEvening = (rand: Rand = Math.random): Plan => held('home:evening', ['evening-birds', 0.72, 1, rand()]);
export const composeCheer = (): Plan => one('home:cheer', 'cheer-two', 0.42);
export const composeCheerAfter = (): Plan => one('home:cheer-after', 'cheer-small', 0.22);
/** One of the west road's lamps goes out. */
export const composeLampOut = (rand: Rand = Math.random): Plan => one('lamp:out', take('lamp-out', 3, rand), 0.7);
/** The soldiers you helped come running. */
export const composeSoldiers = (): Plan => one('soldiers', 'soldiers-come', 1.3);
/** An enemy's pane of glass: struck, burst, and raised. */
export const composePaneHit = (rand: Rand = Math.random): Plan => one('pane:hit', take('glass-hit', 3, rand), 1);
export const composePaneBurst = (): Plan => one('pane:burst', 'glass-burst', 1.17);
export const composePaneUp = (): Plan => one('pane:up', 'glass-up', 0.8);
/** A goblin caster begins: what he is about to cast, before it comes. */
export const composeCaster = (el: 'fire' | 'cold' | 'life' | 'shield' | 'water' | 'earth', rand: Rand = Math.random): Plan => {
  const name = `tell:caster:${el}`;
  return el === 'water' ? said(name, ['caster-water', 1, 1.3], rand) : el === 'earth' ? said(name, ['caster-earth', 2, 1.3], rand) : one(name, `caster-${el}`, { fire: 1.23, cold: 1.1, life: 0.9, shield: 0.95 }[el]);
};

export const composeLanternHome = (): Plan => one('lantern:home', 'lantern-home', 1);

/** Every clip a plan can name, so the tests can hold the bank to it. */
export function clipsOf(p: Plan): string[] { return p.layers.map((l) => l.clip); }
