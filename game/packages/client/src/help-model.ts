/**
 * The help panel's data model (F1, help-panel.ts): what the queued runes will do, one row per cast
 * gesture, or with nothing queued, what your hands do with the weapon and guard you hold.
 *
 * Pure: the rules, the sim's compile() and its config numbers in, plain rows out. No DOM and no
 * Pixi, so it is tested in node (test/help-model.test.ts). The spell text is the rules' own
 * (tools/spell-atlas/rules-c.js), shortened to a line or two; the hands' moves are written here from
 * the sim's tables (hands.ts, guards.ts), because the rules don't describe them.
 */
import { rules, type Cast, type Element, type SpellDescriptor } from '@wizard-sim/rules';
import {
  ARMS, CASTING, COMBAT, DAMAGE, GUARD_NAME, QUEUE_MAX, RHYTHM, RUNES, SHAPES, STATUS, STRUCT, SURFACE,
  CHARGE, WALL, compile, oneShotBlast, elementName, formCurve, imbueReach, palmReach, sprayShape, twoHanded, type SpellSpec, blowKey, EL, deepest, weaponRunes,
} from '@wizard-sim/sim';
import type { Demo } from './demo';

/** How a row is cast: the mouse button, Shift, tap or hold, or Space; and the gamepad's buttons. */
export interface KeyGlyph { mouse: 'L' | 'R' | null; shift: boolean; note: '' | 'TAP' | 'HOLD' | 'ON YOU'; space: boolean; pad: string }
/** A coloured word after the description: an extra element's trait (Chill, Burn) or a mix (Scald). */
export interface Tag { text: string; el: Element | null }

export interface HelpRow {
  /** The gesture: a spell's cast, or a hands move. */
  slot: Cast | 'strike' | 'heavy' | 'special' | 'defend' | 'retreat';
  keys: KeyGlyph;
  title: string;
  /** One or two sentences: the rules' text, shortened. */
  text: string;
  tags: Tag[];
  /** Compact numbers, shown only with stats on. */
  stats: string[];
  /** What one more rune would change (scaleLine), shown with the stats; '' for none. */
  scale: string;
  /** The element the row is drawn in (the spell's look), or null for plain. */
  look: Element | null;
  /** What the row's preview wizard does over and over (demo.ts). */
  demo: Demo;
  /** Nothing to show (a Defend with no guard): the preview stays idle. */
  idle?: boolean;
}

export interface HandsState {
  /** Element id of the conjured weapon (0: none, the bare staff). */
  weapon: number;
  /** Uses left on it. */
  uses: number;
  /** Guard index (GUARD in the sim; 0: none). */
  guard: number;
  /** Holding the plain blade with spell shaping unlocked: your spells spare allies. */
  wand: boolean;
}

export interface HelpModel {
  mode: 'spell' | 'hands';
  queue: Element[];
  /** A line under the title: what the rows are for. */
  header: string;
  rows: HelpRow[];
  /** Changes whenever anything shown changes: the panel redraws and the previews restart on it. */
  key: string;
}

const K = (mouse: KeyGlyph['mouse'], shift: boolean, note: KeyGlyph['note'], pad: string, space = false): KeyGlyph => ({ mouse, shift, note, space, pad });

/**
 * The five casts, in the order the rows show them, with their keys. The ring ('area') is no button of its own: it's the
 * Weapon cast aimed at yourself, or for Shield and Sigil a Place there (RING_MADE). The pad can't aim at yourself yet (its reticle starts 2.5 u out); its glyph is the gesture it will be.
 */
export const CAST_ROWS: { cast: Cast; keys: KeyGlyph; demo: string }[] = [
  { cast: 'force', keys: K('R', false, '', 'RT'), demo: 'force' },
  { cast: 'area', keys: K('R', true, 'ON YOU', 'LB+RT'), demo: 'area' },
  { cast: 'place', keys: K('L', true, '', 'LT'), demo: 'place' },
  { cast: 'self', keys: K(null, false, '', 'RB', true), demo: 'self' },
  { cast: 'conjure', keys: K('R', true, '', 'LB+RT'), demo: 'weapon' },
];

/** Shield's ring and Sigil's orbitals and motes: Place released on yourself. */
const RING_MADE = K('L', true, 'ON YOU', 'LT');

const ELS = rules.ALL as readonly Element[]; // the nine keyed elements, then Ice
const EL_ID = (e: Element): number => ELS.indexOf(e) + 1;
const name = (e: Element): string => rules.ELEMENTS[e].name;
const n1 = (v: number): string => (Math.round(v * 10) / 10).toString();
const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 'S'}`;
/** Runes a queue costs: an Ice is a Water and a Cold. */
const runeCount = (q: readonly Element[]): number => q.reduce((n, e) => n + rules.runesOf(e).length, 0);

// ---- text ---------------------------------------------------------------------------------

/** Sentences of a text (a full stop, ! or ? followed by a space). */
const sentences = (t: string): string[] => t.split(/(?<=[.!?])\s+/).filter(Boolean);

/**
 * A spell's text, one or two sentences: the first, and the second too while both stay short. The
 * rules' own text otherwise (the water mixes' Area and Place, the imbued burst and the conjured
 * weapons and guards are described there); only Self on yourself is put together here.
 */
export function shortText(d: SpellDescriptor): string {
  if (d.id === 'elements/self') {
    // the elements simply hit you: each trait says what it does to you
    return each(d) || sentences(d.text)[0];
  }
  // an aura is described by what each of its elements does
  if (d.id === 'sigil/self' && d.payload.length) return each(d);
  const s = sentences(d.text);
  let out = s[0] ?? '';
  if (s[1] && out.length + s[1].length < 150) out += ' ' + s[1];
  return out;
}
/** What each element of a Self cast does, named when there are more than one. */
const each = (d: SpellDescriptor): string => (d.payload.length === 1 ? d.payload[0].text : d.payload.map((p) => `${p.trait}: ${lower1(p.text)}`).join(' '));
const lower1 = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);

/** Splits text into lines of at most `cols` characters, at spaces (a longer word is cut). */
export function wrap(text: string, cols: number): string[] {
  cols = Math.max(1, Math.floor(cols));
  const out: string[] = [];
  let line = '';
  for (let word of text.split(/\s+/).filter(Boolean)) {
    while (word.length > cols) { if (line) { out.push(line); line = ''; } out.push(word.slice(0, cols)); word = word.slice(cols); }
    if (!line) line = word;
    else if (line.length + 1 + word.length <= cols) line += ' ' + word;
    else { out.push(line); line = word; }
  }
  if (line) out.push(line);
  return out;
}

/** At most `max` lines; a cut last line ends with an ellipsis. */
export function clip(lines: string[], max: number, cols: number): string[] {
  if (lines.length <= max) return lines;
  const out = lines.slice(0, Math.max(0, max));
  if (out.length) out[out.length - 1] = out[out.length - 1].slice(0, cols - 3).replace(/[ ,.:;]+$/, '') + '...';
  return out;
}

// ---- spell stats --------------------------------------------------------------------------

/**
 * How hard one hit of a spell lands against the per-rune table: the scales in fireSpell, channelTick and the zones
 * (help-numbers.test.ts casts the spells and compares). Channels are per second: beams and sprays hit every tick at channelRate,
 * an arc zaps every arcInterval, a spring heals every half second. A charged cast counts as fully charged.
 */
function hitScale(spec: SpellSpec): number {
  const S = SHAPES, h = spec.heal, blast = oneShotBlast(spec), close = !h && (spec.form === EL.earth || spec.form === EL.arcane) ? S.closePower : 1;
  const steam = spec.scald ? STATUS.steamDamage : 1;
  switch (spec.shape) {
    case 'beam': return COMBAT.channelRate * (h ? S.lifeBeamPower : 1) * steam;
    case 'spray': return COMBAT.channelRate * steam;
    case 'arc': return ((h ? S.chainHealPower : S.arcPower) / S.arcInterval) * steam;
    // a healing stream's rate grows by the Ice lent to it, each shard healing the same
    case 'stream': return COMBAT.channelRate * (h ? S.healStreamPower * formCurve(EL.ice, spec.sizeN, COMBAT.rockExp, COMBAT.formScaling) : S.streamPower) * steam;
    case 'missile': return (spec.freeze && !h ? 3 * S.iceShardShare : 1) * steam;
    case 'nova': case 'quake': return (h ? S.healRingPower : blast * close) * steam;
    case 'imbue': return (spec.form === EL.lightning ? S.forkPower : blast * close * S.imbuePower) * steam;
    case 'palm': return S.palmPower;
    case 'discharge': return S.dischargePower * steam;
    case 'strike': return (h ? S.healStrikePower : S.strikePower) * steam;
    case 'patch': return 0.5 * steam;
    case 'blast': return blast * steam;
    case 'geyser': return blast * S.geyserPower * steam;
    case 'spring': return 0.7;
    default: return 1;
  }
}
const PER_SECOND = new Set<SpellSpec['shape']>(['beam', 'spray', 'arc', 'stream', 'spring']);
/** Shapes that hit with their own payload when cast. Devices and structures are handled one by one. */
const HITS = new Set<SpellSpec['shape']>(['beam', 'spray', 'arc', 'missile', 'stream', 'nova', 'quake', 'discharge', 'patch', 'blast', 'geyser', 'strike', 'spring', 'palm', 'imbue', 'wave']);

/** One number about a spell: shown in the stats line (unless hidden) and compared by the +1 rune line. */
export interface Metric {
  key: string;
  label: string;
  v: number;
  unit: string;
  /** Not in the stats line (the +1 line still compares it). */
  hidden?: boolean;
}

/** Everything the panel knows about a spell's numbers. */
export interface SpellNumbers {
  /** Damage by element (key dmg:<el>) or healing (key heal), then the rest. */
  metrics: Metric[];
  /** Said after the damage: CHARGED, ALL SHARDS. */
  note: string;
}

const count = (spec: SpellSpec, e: Element): number => spec.counts[EL_ID(e) - 1];

/**
 * The payload's damage by element at scale k (hit.ts: the form element on its curve, the rest linear),
 * or its healing.
 */
function payload(spec: SpellSpec, k: number, unit: string, out: Metric[], arm = false): void {
  if (spec.heal) { out.push({ key: 'heal', label: 'HEALS', v: COMBAT.healPerLife * count(spec, 'life') * k, unit }); return; }
  const deep = arm ? deepest(spec.counts, 0, spec.form) : 0;
  const curve = spec.form === EL.earth && spec.shape !== 'missile' ? 0 : spec.form; // only a Rock itself steepens (hit.ts)
  for (const e of ELS) {
    const c = count(spec, e);
    if (!c || !DAMAGE[e]) continue;
    const id = EL_ID(e), mult = arm ? weaponRunes(c, id === deep) : id === spec.form && c > 1 ? (formCurve(curve, c, COMBAT.rockExp, COMBAT.formScaling)) : c;
    out.push({ key: 'dmg:' + e, label: name(e).toUpperCase(), v: DAMAGE[e] * mult * k, unit });
  }
}

/** The chance, in %, that one hit of so many Lightning runes stuns a wizard-sized body (shockRef): x / (1 + x). */
const stunChance = (runes: number): number => { const x = STATUS.shockRate * runes; return Math.round((100 * x) / (1 + x)); };

/** The statuses one hit leaves, after its payload: Burn is a share of its Fire damage; Chill grows with each Cold rune; Stun and Knockdown are chances. */
function statuses(spec: SpellSpec, out: Metric[]): void {
  if (spec.heal) return;
  const fire = out.find((m) => m.key === 'dmg:fire');
  if (fire && !spec.scald) out.push({ key: 'burn', label: 'BURN', v: fire.v * STATUS.burnShareFire, unit: fire.unit });
  const frost = STATUS.chillPerRune * (count(spec, 'cold') + STATUS.iceChill * count(spec, 'ice')); // by rune (hit.ts)
  if (frost) out.push({ key: 'chill', label: 'FROST', v: frost, unit: '', hidden: spec.channel });
  if (count(spec, 'lightning')) out.push({ key: 'stun', label: 'STUN CHANCE', v: stunChance(count(spec, 'lightning')), unit: '%', hidden: spec.channel });
  // and the chance one Earth hit floors one
  const weight = knockWeight(spec);
  if (weight) out.push({ key: 'knock', label: 'KNOCKDOWN CHANCE', v: knockChance(weight), unit: '%', hidden: spec.channel });
}

/** How hard one hit of each Earth shape lands, for its knockdown (effects.ts). */
const KNOCK_SCALE: Partial<Record<SpellSpec['shape'], number>> = { quake: SHAPES.closePower, geyser: SHAPES.geyserPower, imbue: SHAPES.imbuePower };
/** The weight of one full hit (hit.ts): its Earth runes x its scale; an ice-shard rock's is one shard's. */
const knockWeight = (spec: SpellSpec): number =>
  count(spec, 'earth') * (spec.shape === 'missile' && spec.freeze ? SHAPES.iceShardShare : KNOCK_SCALE[spec.shape] ?? 1);
/** The chance, in %, that a hit of this weight floors a wizard-sized body (knockRef). */
function knockChance(weight: number): number {
  if (weight < STATUS.knockMin) return 0;
  const x = STATUS.knockRate * weight;
  return Math.round((100 * x) / (1 + x));
}

/** The queue without its Sigil runes (what a device or a conjured weapon carries). */
const rest = (queue: readonly Element[]): Element[] => queue.filter((e) => e !== 'sigil');

/**
 * A spell's numbers, from the same formulas the sim uses (effects.ts, structures.ts, cast.ts). The
 * stats line prints them; scaleLine compares them with one more rune. Statuses and floors that tick
 * later (burn, a burning floor) aren't in the damage.
 */
export function spellNumbers(queue: readonly Element[], cast: Cast, spec: SpellSpec = compile(queue, cast)): SpellNumbers {
  const m: Metric[] = [];
  const n = spec.formN, sh = spec.shape;
  let note = '';
  // Ice Place is caltrops, which don't hit when they land (effects.ts, case 'patch')
  const caltrops = sh === 'patch' && spec.form === EL_ID('ice');
  if (caltrops) payload(spec, SHAPES.caltropPerU, ' A UNIT WALKED', m);
  // A steam cloud only hides whoever is in it
  if (HITS.has(sh) && !caltrops && !(sh === 'patch' && spec.scald)) {
    const unit = PER_SECOND.has(sh) ? '/S' : '';
    if (sh === 'missile') note = spec.freeze && !spec.heal ? 'CHARGED, ALL 3 SHARDS' : 'CHARGED';
    payload(spec, hitScale(spec), unit, m);
    statuses(spec, m);
    if (spec.mod === 'push') m.push({ key: 'push', label: 'PUSH', v: SHAPES.push * count(spec, 'water') * (spec.channel ? COMBAT.channelStatus : 1), unit: spec.channel ? 'U/S A SECOND' : 'U/S' });
  }
  const reach = (label: string, v: number, hidden = false) => m.push({ key: 'reach', label, v, unit: 'U', hidden });
  const lasts = (v: number, label = 'LASTS') => m.push({ key: 'lasts', label, v, unit: 'S' });
  const longer = 1 + SHAPES.lingerPerRune * (n - 1);
  switch (sh) {
    case 'beam': reach('RANGE', SHAPES.beamRange); break;
    case 'stream': reach('RANGE', SHAPES.streamRange); break;
    case 'spray':
      reach('RANGE', sprayShape(spec.sizeN || 1).range);
      m.push({ key: 'cone', label: 'WIDTH', v: Math.round(100 * sprayShape(spec.sizeN || 1).rb / sprayShape(1).rb), unit: '%', hidden: true });
      break;
    case 'arc':
      reach('RANGE', SHAPES.arcRange);
      m.push({ key: 'jumps', label: 'JUMPS', v: SHAPES.arcJumps + Math.max(0, count(spec, 'lightning') - 1) + (spec.mod === 'chain' ? 1 : 0), unit: '' });
      break;
    case 'missile': m.push({ key: 'size', label: 'SIZE', v: 0.22 + 0.08 * n, unit: 'U', hidden: true }); break;
    case 'nova': reach('RADIUS', SHAPES.novaRadius + SHAPES.novaPerRune * (n - 1)); break;
    case 'quake': reach('RADIUS', SHAPES.novaRadius + 1 + SHAPES.novaPerRune * (n - 1)); break;
    case 'discharge': reach('RADIUS', 4 + n); break;
    case 'patch': {
      reach('RADIUS', SHAPES.patchRadius + 0.4 * (n - 1));
      // the same branches as the sim's (effects.ts, case 'patch'): caltrops, steam, freezing fog, rain, then a floor
      const water = spec.form === EL_ID('water') && !spec.freeze;
      const fog = !spec.scald && !spec.freeze && count(spec, 'cold') > 0;
      lasts(caltrops ? SHAPES.caltropLife * longer : spec.scald ? SHAPES.patchLife * longer : fog ? SHAPES.patchLife : water ? SHAPES.rainLife + SHAPES.rainPerRune * (n - 1) : SURFACE.fire);
      break;
    }
    case 'blast': reach('RADIUS', 2 + 0.4 * n); m.push({ key: 'fuse', label: 'FUSE', v: SHAPES.delayedBlast, unit: 'S' }); break;
    case 'geyser': reach('RADIUS', 0.9 + 0.4 * n); m.push({ key: 'fuse', label: 'FUSE', v: SHAPES.delayedBlast, unit: 'S' }); break;
    case 'spring': reach('RADIUS', 1.8 + 0.4 * n); lasts(SHAPES.springLife); break;
    case 'strike': reach('RADIUS', 0.9); if (spec.heal) m.push({ key: 'jumps', label: 'LEAPS', v: SHAPES.arcJumps + count(spec, 'lightning'), unit: '' }); break;
    case 'imbue': reach('REACH', imbueReach(spec)); break;
    case 'palm': reach('REACH', palmReach(spec)); break;
    case 'wave': m.push({ key: 'width', label: 'WIDTH', v: 2 * (STRUCT.waveHalf + STRUCT.waveHalfPerRune * (spec.formN - 1)), unit: 'U' }); break;
    case 'arcwall': case 'drawnwall': case 'ring': {
      // as the sim's wallHp (structures.ts) and wall lives
      const earth = count(spec, 'earth'), ice = count(spec, 'ice');
      const hp = spec.wall === WALL.rock ? STRUCT.rockHp + STRUCT.rockHpPerRune * (earth - 1) : spec.wall === WALL.ice ? STRUCT.iceHp + STRUCT.iceHpPerRune * (ice - 1) : STRUCT.energyHp + STRUCT.energyHpPerRune * (spec.power - 1);
      m.push({ key: 'hp', label: 'HP', v: hp, unit: ' A PIECE' });
      if (spec.wall === WALL.rock) lasts(STRUCT.rockLife + STRUCT.rockLifePerEarth * (earth - 1), 'STANDS');
      if (spec.wall === WALL.ice) lasts(STRUCT.iceLife + STRUCT.iceLifePerRune * Math.max(0, ice - 1), 'STANDS');
      break;
    }
    case 'ward': {
      if (queue.every((e) => e === 'shield')) { m.push({ key: 'resist', label: 'BLOCKS', v: Math.round(100 * STRUCT.wardSoftens), unit: '%' }); break; }
      if (count(spec, 'earth')) { m.push({ key: 'hp', label: 'ARMOUR HP', v: STRUCT.wardHp + STRUCT.wardHpPerRune * (spec.power - 1), unit: '' }); break; }
      const most = Math.max(0, ...ELS.filter((e) => e !== 'life' && e !== 'shield').map((e) => count(spec, e)));
      if (most) m.push({ key: 'resist', label: 'RESIST', v: Math.round(100 * (1 - (1 - STRUCT.wardSoftens) / most)), unit: '%' });
      break;
    }
    case 'guard': m.push({ key: 'size', label: 'GUARD HP AND RETREAT', v: 100 * (1 + ARMS.runeSize * (Math.max(1, spec.power - 1) - 1)), unit: '%' }); break;
    case 'turret': case 'glyph': case 'lineglyph': {
      // the device casts its elements' own spell: a turret their Force (a tap: uncharged), a glyph their Place
      const inner = rest(queue);
      if (inner.length) {
        const ic: Cast = sh === 'turret' ? 'force' : 'place', is = compile(inner, ic);
        const sub = spellNumbers(inner, ic, sh === 'turret' ? { ...is, charge: false } : is);
        const lies = is.shape === 'spring' || (is.shape === 'patch' && is.form === EL_ID('ice')); // a spring and caltrops keep their strength in a glyph, and only last shorter
        const k = sh !== 'turret' ? (lies ? 1 : STRUCT.glyphPower) : is.shape === 'missile' ? 0.5 : 1; // each time a glyph goes off; a tap: half a charged rock
        for (const x of sub.metrics) if (x.key !== 'windup' && !(sh === 'turret' && x.key === 'reach')) m.push({ ...x, v: x.key.startsWith('dmg:') || x.key === 'heal' || x.key === 'burn' || (sh !== 'turret' && x.key === 'chill') ? x.v * k : x.key === 'knock' ? knockChance(k * knockWeight(is)) : x.key === 'stun' && sh !== 'turret' ? stunChance(k * count(is, 'lightning')) : x.v });
        note = sub.note === 'CHARGED' ? '' : sub.note;
        if (sh !== 'turret') {
          m.push({ key: 'charges', label: 'GOES OFF', v: STRUCT.glyphCharges, unit: ' TIMES' });
          for (const x of m) if (x.key === 'lasts') x.v *= STRUCT.glyphLasts;
        }
      }
      if (sh === 'turret') {
        m.push({ key: 'range', label: 'TURRET RANGE', v: STRUCT.turretRange, unit: 'U' });
        m.push({ key: 'shot', label: 'A SHOT COSTS', v: STRUCT.turretShotCost * runeCount(inner), unit: STRUCT.turretShotCost * runeCount(inner) === 1 ? ' RUNE' : ' RUNES' });
      }
      break;
    }
    case 'orbitals': {
      const inner = rest(queue), orbs = Math.max(1, inner.length);
      if (inner.length) { const shot = compile(inner, 'force'); payload({ ...shot, shape: 'orbitals' }, (STRUCT.orbitPower * oneShotBlast(shot) * (shot.scald ? STATUS.steamDamage : 1)) / spec.counts.reduce((t, c, k) => t + (k === EL.sigil - 1 ? 0 : c), 0), '', m); }
      m.push({ key: 'orbs', label: 'ORBS', v: orbs, unit: '' });
      note = 'AN ORB';
      break;
    }
    case 'weapon': {
      const inner = rest(queue);
      if (inner.length) payload(compile(inner, 'force'), ARMS.blowPayload, '', m, true);
      note = 'A BLOW';
      m.push({ key: 'uses', label: 'USES', v: STRUCT.weaponUses, unit: '' });
      break;
    }
    case 'aura': {
      // every half second (structures.ts): Life regenerates the wearer, Cold chills, Earth shoves; Fire, Haste and Glass don't grow
      const life = count(spec, 'life'), cold = count(spec, 'cold'), earth = count(spec, 'earth'), ice = count(spec, 'ice');
      if (ice) m.push({ key: 'spike', label: 'SPIKES', v: 2 * DAMAGE.ice * STRUCT.spikeAura * ice, unit: '/S' }); // the Spike aura stabs twice a second
      if (life) m.push({ key: 'regen', label: 'REGEN', v: 2 * STRUCT.regenAura * life, unit: '/S' });
      if (cold) m.push({ key: 'chill', label: 'FROST', v: 5 * cold, unit: '/S' });
      if (earth) m.push({ key: 'shove', label: 'SHOVE', v: 6 * earth, unit: 'U/S' });
      lasts(STRUCT.auraTime);
      if (queue.some((e) => e !== 'sigil' && e !== 'life' && e !== 'arcane')) reach('RADIUS', STRUCT.auraRadius); // Haste, Regeneration and Opening are the wearer's alone
      break;
    }
    default: break;
  }
  // every channel is free this long, then each of its runes costs upkeep (cast.ts)
  if (spec.channel) m.push({ key: 'free', label: 'FREE FOR', v: RHYTHM.naturalChannel, unit: 'S', hidden: true });
  if (sh !== 'blink') m.push({ key: 'windup', label: 'WIND-UP', v: RHYTHM.windup + RHYTHM.windupPerRune * queue.length, unit: 'S', hidden: true });
  return { metrics: m, note };
}

const isDmg = (x: Metric) => x.key.startsWith('dmg:');
const fmt = (x: Metric) => `${x.label} ${n1(x.v)}${x.unit}`;

/** The numbers worth a glance: cost, damage (or healing) by element, statuses, reach, how long it lasts, hold. */
export function spellStats(queue: readonly Element[], cast: Cast, d: SpellDescriptor, spec: SpellSpec): string[] {
  const out: string[] = [];
  // D's costs (docs/current-state/shield-sigil.md): a made thing holds a Binding, a held ward or barrier drains Concentration.
  const kind = d.cost?.kind;
  const costTag = kind === 'binding' ? ', HOLDS A BINDING' : kind === 'concentration' ? ', DRAINS CONCENTRATION' : kind === 'lump' ? `, ${CASTING.blinkCost} CONCENTRATION` : '';
  out.push(plural(runeCount(queue), 'RUNE') + costTag);
  const { metrics, note } = spellNumbers(queue, cast, spec);
  const dmg = metrics.filter(isDmg);
  if (dmg.length) out.push(dmg.map(fmt).join(' ') + (note ? ' ' + note : ''));
  const heal = metrics.find((x) => x.key === 'heal');
  if (heal) out.push(fmt(heal) + (note && !dmg.length ? ' ' + note : ''));
  for (const x of metrics) if (!isDmg(x) && x.key !== 'heal' && !x.hidden) out.push(fmt(x));
  const free = metrics.find((x) => x.key === 'free');
  if (spec.channel && free) out.push(`HOLD: CHANNEL, FREE ${n1(free.v)}S THEN ${RHYTHM.upkeep}/S`);
  if (spec.charge || (spec.form === EL.arcane && (spec.shape === 'nova' || spec.shape === 'imbue'))) out.push(`HOLD: CHARGE UP TO ${n1(CHARGE.fullSec * Math.sqrt(spec.power))}S`);
  return out;
}

/**
 * The element a +1 rune adds: the form's, or for Shield and Sigil spells the element they carry (most
 * runes, the earliest on a tie), since another Shield or Sigil only changes the spell's kind.
 */
export function leadOf(queue: readonly Element[], spec: SpellSpec): Element | null {
  if (!queue.length) return null;
  const form = spec.form ? (elementName(spec.form) as Element) : null;
  if (form === 'shield' || form === 'sigil') {
    let best: Element | null = null, bn = 0;
    // the sim counts a combined rune (Steam) as its parts, so count it by its larger part
    const runes = (e: Element): number => { const of = (rules.ELEMENTS[e] as { of?: Element[] }).of; return of ? Math.max(...of.map((x) => count(spec, x))) : count(spec, e); };
    for (const e of queue) { const c = runes(e); if (e !== form && c > bn) { best = e; bn = c; } }
    return best ?? form;
  }
  return form ?? queue[0];
}

/**
 * What one more rune of the lead element would change: DMG X1.4, RANGE +0.5U, JUMPS +1, ... Damage and
 * healing as a ratio (the whole spell's, before statuses), the rest as differences. Says so when the
 * queue is full, when the rune would cancel, or when it makes another spell.
 */
export function scaleLine(queue: readonly Element[], cast: Cast): string {
  const spec = compile(queue, cast), lead = leadOf(queue, spec);
  if (!lead || spec.shape === 'self') return '';
  const L = name(lead).toUpperCase();
  if (queue.length >= QUEUE_MAX) return `QUEUE FULL: ${QUEUE_MAX} RUNES IS THE MOST`;
  const next = rules.addElement(queue, lead);
  if (next.event) return `+1 ${L}: ${next.event.toUpperCase()}`;
  const spec2 = compile(next.queue, cast);
  if (spec2.shape !== spec.shape || spec2.title !== spec.title) return `+1 ${L}: BECOMES ${spec2.title.toUpperCase()}`;
  const a = spellNumbers(queue, cast, spec).metrics, b = spellNumbers(next.queue, cast, spec2).metrics;
  const parts: string[] = [];
  const total = (ms: Metric[], f: (x: Metric) => boolean) => ms.filter(f).reduce((s, x) => s + x.v, 0);
  for (const [f, label] of [[isDmg, 'DMG'], [(x: Metric) => x.key === 'heal', 'HEAL']] as const) {
    const t0 = total(a, f), t1 = total(b, f);
    if (t0 > 0 && Math.abs(t1 / t0 - 1) > 0.005) parts.push(`${label} ×${(Math.round((t1 / t0) * 100) / 100).toString()}`);
  }
  for (const y of b) {
    if (isDmg(y) || y.key === 'heal') continue;
    const x = a.find((z) => z.key === y.key);
    if (!x) { parts.push(fmt(y)); continue; }
    if (y.key === 'burn') continue; // it grows with the damage
    const dv = y.v - x.v;
    if (Math.abs(dv) < 1e-6) continue;
    const v = Math.abs(dv) < 0.1 ? (Math.round(dv * 100) / 100).toString() : n1(dv);
    parts.push(`${y.label} ${dv > 0 ? '+' : ''}${v}${y.unit === '%' ? '%' : y.unit.startsWith('/') && y.unit !== '/S' ? '' : y.unit}`);
  }
  const pool = RUNES.max[lead], have = next.queue.filter((e) => e === lead).length;
  // a combined rune (Ice, Steam) has no pool of its own: it draws on its parts'
  const full = !rules.ELEMENTS[lead]?.combined && have > pool ? ` (${/^[AEIOU]/.test(L) ? 'AN' : 'A'} ${L} POOL HOLDS ${pool})` : '';
  const only = parts.length === 1 && parts[0].startsWith('WIND-UP') ? `NOTHING MORE, ${parts[0]}` : parts.join(', ') || 'NO CHANGE';
  return `+1 ${L}: ${only}${full}`;
}

// ---- spell rows ---------------------------------------------------------------------------

/** One row per cast for this queue. */
export function spellRows(queue: readonly Element[]): HelpRow[] {
  const els = queue.map(EL_ID);
  return CAST_ROWS.map(({ cast, keys, demo }) => {
    const d = rules.resolve(queue, cast);
    const spec = compile(queue, cast);
    if (cast === 'area' && (spec.form === EL_ID('shield') || spec.form === EL_ID('sigil'))) keys = RING_MADE;
    const tags: Tag[] = [];
    if (d.id !== 'elements/self') for (const p of d.payload) tags.push({ text: p.trait, el: p.el });
    for (const m of (d.mix as { trait: string; els: Element[] }[] | undefined) ?? []) tags.push({ text: m.trait, el: m.els[0] ?? null });
    // the preview: conjured weapons get used on the next cycle, guards held up to block
    let dm: Demo = { els, cast: demo };
    if (cast === 'conjure' && spec.shape === 'weapon') dm = { els, cast: 'weapon', seq: [{ els, cast: 'weapon' }, { els: [], cast: 'strike' }] };
    if (cast === 'conjure' && spec.shape === 'guard') dm = { els, cast: 'weapon', seq: [{ els, cast: 'weapon' }, { els: [], cast: 'block' }] };
    const look = (spec.look ? elementName(spec.look) : queue[0] ?? null) as Element | null;
    return { slot: cast, keys, title: d.title, text: shortText(d), tags, stats: spellStats(queue, cast, d, spec), scale: scaleLine(queue, cast), look, demo: dm };
  });
}

// ---- your hands ---------------------------------------------------------------------------

interface WeaponInfo { name: string; strike: string; heavy: string; special: string; specialName: string; held?: boolean }
/** By the weapon's element (hands.ts); 'staff' when you hold none. */
export const WEAPONS: Record<string, WeaponInfo> = {
  staff: { name: 'Bare staff', strike: 'A light shove with your staff.', heavy: 'Hold, then let go, for a big shove.', specialName: 'Sweep', special: 'Swings all the way round you.' },
  water: { name: 'Tide trident', strike: 'A long, narrow thrust that shoves hard.', heavy: 'Sends a wave rolling along the floor that shoves and soaks.', specialName: 'Sweep', special: 'Swings all the way round you.' },
  life: { name: 'Healing hands', strike: 'Heals whoever is in front of you.', heavy: 'Hold to heal the ally under the cursor through the Healing link.', specialName: 'Mend', special: 'Hold to heal the allies around you while you walk slowly.', held: true },
  cold: { name: 'Frost spear', strike: 'A long, narrow thrust that chills.', heavy: 'A dash that impales, and frozen targets in the way shatter.', specialName: 'Javelin', special: 'Throws the spear, which pins and chills what it hits.' },
  lightning: { name: 'Lightning whip', strike: 'A long lash that shocks.', heavy: 'Lashes one target and chains on to up to 3 more.', specialName: 'Sweep', special: 'Swings all the way round you.' },
  arcane: { name: 'Arcane wand', strike: 'Shoots a light arcane bolt.', heavy: 'Hold to charge a bolt that pierces.', specialName: 'Siphon', special: 'Hold on someone holding magic to strip it into your runes; on nothing, stand rooted while your runes come back faster.', held: true },
  sigil: { name: 'Plain blade', strike: 'A plain slash: physical only.', heavy: 'Hold, then let go, for a harder, wider blow.', specialName: 'Sweep', special: 'Swings all the way round you.' },
  fire: { name: 'Flame sword', strike: 'A slash that sets the target alight.', heavy: 'Sends a crescent of flame rolling forward, setting alight what it hits.', specialName: 'Sweep', special: 'Swings all the way round you.' },
  earth: { name: 'Stone maul', strike: 'A slow, heavy blow that knocks back.', heavy: 'Splits the ground down one lane, often knocking down whoever is in it.', specialName: 'Sweep', special: 'Swings all the way round you.' },
  ice: { name: 'Ice bow', strike: 'One quick icicle, the quickest shot of any weapon.', heavy: 'Hold to draw a lance, one big icicle that pierces its whole line and grows as you draw.', specialName: 'Hail', special: 'Lobs an arrow at the cursor, and icicles rain down on the spot.' },
};

interface GuardInfo { name: string; el: Element; defend: string; retreatName: string; retreat: string; dist: number }
/** By GUARD_NAME (guards.ts). */
export const GUARDS: Record<string, GuardInfo> = {
  mirror: { name: 'Mirror buckler', el: 'shield', defend: 'A narrow block that shots glance off. A parry sends one back.', retreatName: 'Backstep', retreat: 'A quick step back.', dist: ARMS.backstep },
  bulwark: { name: 'Bulwark', el: 'earth', defend: 'A wide block that stops melee too. A parry bashes the attacker down.', retreatName: 'Shove step', retreat: 'A short step that shoves and stuns whoever is in front.', dist: ARMS.shoveStep },
  ember: { name: 'Ember targe', el: 'fire', defend: 'Melee attackers who hit your block catch fire. A parry sends out a burst of flame.', retreatName: 'Flame step', retreat: 'Step back, leaving a line of fire.', dist: ARMS.flameStep },
  spike: { name: 'Spike kite', el: 'ice', defend: 'A block that stops melee and stabs the attacker. A parry bursts spikes and leaves caltrops.', retreatName: 'Spike step', retreat: 'Step back, leaving caltrops where you stood.', dist: ARMS.spikeStep },
  rime: { name: 'Rime kite', el: 'cold', defend: 'Blocking chills melee attackers, and a parry freezes them.', retreatName: 'Ice slide', retreat: 'Slide back on a strip of ice.', dist: ARMS.iceSlide },
  spark: { name: 'Spark ring', el: 'lightning', defend: 'The weakest block, but a parry discharges into nearby enemies.', retreatName: 'Blink', retreat: 'Blink back, leaving a spark where you stood.', dist: ARMS.blink },
  tide: { name: 'Tide shield', el: 'water', defend: 'Blocking shoves and soaks attackers, and a parry sends out a shoving wave.', retreatName: 'Surge', retreat: 'Step back behind a wave that shoves.', dist: ARMS.surge },
  prism: { name: 'Prism', el: 'arcane', defend: 'Stops even beams and stores what it blocks. Lower it charged to fire the Lance.', retreatName: 'Phase', retreat: 'Phase back through bodies.', dist: ARMS.phase },
  leaf: { name: 'Leaf aegis', el: 'life', defend: 'Blocking heals the allies around you, and a parry is a burst heal.', retreatName: 'Seed step', retreat: 'Step back, leaving a healing bloom.', dist: ARMS.seedStep },
};

const ARMS_KEY = (weapon: number): string => (weapon ? elementName(weapon) : 'staff');

/** Your hands' five moves for what you hold. */
export function handsRows(h: HandsState): HelpRow[] {
  const wk = ARMS_KEY(h.weapon), W = WEAPONS[wk] ?? WEAPONS.staff, look = (h.weapon ? elementName(h.weapon) : null) as Element | null;
  const gName = GUARD_NAME[h.guard] ?? 'none', G = h.guard ? GUARDS[gName] : null;
  const row = h.weapon ? blowKey(h.weapon) : 'staff';
  const dmg = (ARMS.blowDmg as Record<string, number>)[row] ?? ARMS.blowDmg.staff;
  const rec = (ARMS.strikeRecovery as Record<string, number>)[row] ?? ARMS.strikeRecovery.staff;
  const els = h.weapon ? ' + ELEMENTS AT HALF POWER' : '';
  const uses = (u: number) => (h.weapon ? `, ${plural(u, 'USE')}` : '');
  const no: Demo = { els: [], cast: 'wait' };
  return [
    { slot: 'strike', keys: K('R', false, 'TAP', 'RT'), title: 'Strike', text: W.strike, tags: [], look,
      scale: '', stats: [`HIT ${dmg}${els}`, `RECOVERY ${rec}S${uses(1)}`], demo: { els: [], cast: 'strike' } },
    { slot: 'heavy', keys: K('R', false, 'HOLD', 'RT HOLD'), title: 'Heavy', text: W.heavy, tags: [], look,
      scale: '', stats: [`${h.weapon === EL.sigil ? ARMS.bladeHeavy : ARMS.heavyScale}X A STRIKE`, `CHARGE UP TO ${RHYTHM.chargeMax}S${uses(2)}`], demo: { els: [], cast: 'heavy' } },
    { slot: 'special', keys: K('L', true, W.held ? 'HOLD' : '', W.held ? 'LT HOLD' : 'LT'), title: W.specialName, text: W.special, tags: [], look,
      scale: '', stats: [W.held ? `HOLD${h.weapon ? ', 1 USE/S' : ''}` : `${ARMS.sweepScale}X A STRIKE${uses(2)}`], demo: { els: [], cast: W.held ? 'channel' : 'special' } },
    G && twoHanded(h.weapon)
      ? { slot: 'defend', keys: K(null, false, '', 'RB', true), title: 'Defend', text: `The ${W.name.toLowerCase()} takes both hands, so the ${G.name.toLowerCase()} rides on your back. You keep its Retreat and its other effects, but can't block.`, tags: [], look: G.el, scale: '', stats: [], demo: no, idle: true }
      : G
      ? { slot: 'defend', keys: K(null, false, 'HOLD', 'RB', true), title: 'Defend', text: 'Hold to block; tap as a hit lands to parry. ' + G.defend, tags: [], look: G.el,
        scale: '', stats: [`PARRY WINDOW ${gName === 'mirror' ? ARMS.parryMirror : ARMS.parry}S`], demo: { els: [], cast: 'block' } }
      : { slot: 'defend', keys: K(null, false, '', 'RB', true), title: 'Defend', text: 'No guard. Queue Shield and an element, then Shift+RMB, to conjure one.', tags: [], look: null, scale: '', stats: [], demo: no, idle: true },
    G
      ? { slot: 'retreat', keys: K('R', true, '', 'LB+RT'), title: G.retreatName, text: G.retreat, tags: [], look: G.el,
        scale: '', stats: [`${G.dist}U`, `RECOVERY ${ARMS.retreatRecovery}S, FREE`], demo: { els: [], cast: 'retreat' } }
      : { slot: 'retreat', keys: K('R', true, '', 'LB+RT'), title: 'Hop back', text: 'A quick hop back. Conjure a guard for a better Retreat.', tags: [], look: null, scale: '', stats: ['FREE'], demo: { els: [], cast: 'retreat' } },
  ];
}

/** The whole panel for a queue, or for your hands when it is empty. */
export function helpModel(queue: readonly Element[], hands: HandsState): HelpModel {
  if (queue.length) {
    const rows = spellRows(queue);
    return { mode: 'spell', queue: [...queue], header: 'ONE SPELL PER GESTURE', rows, key: 'q:' + queue.join('+') };
  }
  const wk = ARMS_KEY(hands.weapon), gName = GUARD_NAME[hands.guard] ?? 'none';
  const weapon = hands.wand ? 'Shaping blade' : (WEAPONS[wk] ?? WEAPONS.staff).name + (hands.weapon ? ` (${hands.uses})` : '');
  const holding = weapon + (hands.guard ? ' + ' + GUARDS[gName].name : '');
  return { mode: 'hands', queue: [], header: holding, rows: handsRows(hands), key: `h:${hands.weapon}:${hands.guard}:${hands.wand ? 1 : 0}` };
}
