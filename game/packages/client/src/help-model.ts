/**
 * The help panel's data model (F1, help-panel.ts): what the queued runes will do, one row per cast
 * gesture, or with nothing queued, what your hands do with the weapon and guard you hold.
 *
 * Pure: the rules, the sim's compile() and its config numbers in, plain rows out. No DOM and no
 * Pixi, so it is tested in node (test/help-model.test.ts). The names are the rules' own; what each
 * spell says is written in help-text.ts, and the hands' moves here, from the sim's tables (hands.ts, guards.ts).
 */
import { rules, type Cast, type Element } from '@wizard-sim/rules';
import {
  ARMS, COMBAT, DAMAGE, GEAR, GUARD_NAME, GUARD_STOPS, QUEUE_MAX, RHYTHM, RUNES, SHAPES, STATUS, STRUCT, SURFACE,
  WALL, chillSlowOf, compile, chargeSec, closePower, elementName, formCurve, grown, imbueReach, palmReach, placeReach, ringReach, sprayShape, twoHanded, type SpellSpec, blowKey, EL, deepest, weaponRunes,
  spreadOver, WEATHER,
} from '@wizard-sim/sim';
import type { Demo } from './demo';
import { costNow, costTag, skyText, spellText, type Add } from './help-text';

/** How a row is cast: the mouse button, Shift, tap or hold, or Space; and the gamepad's buttons. */
export interface KeyGlyph { mouse: 'L' | 'R' | null; shift: boolean; note: '' | 'TAP' | 'HOLD' | 'ON YOU'; space: boolean; pad: string }
/** A number and what it is of: ['Reach', '6 m']. */
export type Stat = [label: string, value: string];

export interface HelpRow {
  /** The gesture: a spell's cast, or a hands move. */
  slot: Cast | 'world' | 'strike' | 'heavy' | 'special' | 'defend' | 'retreat';
  keys: KeyGlyph;
  title: string;
  /** One sentence: what it does (help-text.ts). */
  text: string;
  /** What else is worth knowing, and what each added element does: shown for the chosen row. */
  more: string;
  adds: Add[];
  /** What it is paid with besides runes, in a word; '' for runes alone. */
  costTag: string;
  /** It hurts whoever casts it. */
  hurts?: boolean;
  /** The numbers, each with its label; shown only with stats on. */
  stats: Stat[];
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
  /** Its runes by element (none given: one of the weapon's own). */
  els?: ArrayLike<number>;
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
 * The five casts, in the order the rows show them, with their keys. The ring stands between Weapon and Place: whichever
 * of them makes it, the two rows that differ only in where you aim are neighbours. The ring ('area') is no button of its own: it's the
 * Weapon cast aimed at yourself, or for Shield and Sigil a Place there (RING_MADE). The pad can't aim at yourself yet (its reticle starts 2.5 u out); its glyph is the gesture it will be.
 */
export const CAST_ROWS: { cast: Cast; keys: KeyGlyph; demo: string }[] = [
  { cast: 'force', keys: K('R', false, '', 'RT'), demo: 'force' },
  { cast: 'conjure', keys: K('R', true, '', 'LB+RT'), demo: 'weapon' },
  { cast: 'area', keys: K('R', true, 'ON YOU', 'LB+RT'), demo: 'area' },
  { cast: 'place', keys: K('L', true, '', 'LT'), demo: 'place' },
  { cast: 'self', keys: K(null, false, '', 'RB', true), demo: 'self' },
];

/** Shield's ring and Sigil's orbitals and motes: Place released on yourself. */
const RING_MADE = K('L', true, 'ON YOU', 'LT');

const ELS = rules.ALL as readonly Element[]; // the nine keyed elements, then Ice
const EL_ID = (e: Element): number => ELS.indexOf(e) + 1;
const name = (e: Element): string => rules.ELEMENTS[e].name;
const n1 = (v: number): string => (Math.round(v * 10) / 10).toString();
const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`;
/** Runes a queue costs: an Ice is a Water and a Cold. */
const runeCount = (q: readonly Element[]): number => q.reduce((n, e) => n + rules.runesOf(e).length, 0);

// ---- spell stats --------------------------------------------------------------------------

/**
 * How hard one hit of a spell lands against the per-rune table: the scales in fireSpell, channelTick and the zones
 * (help-numbers.test.ts casts the spells and compares). Channels are per second: beams and sprays hit every tick at channelRate,
 * an arc zaps every arcInterval, a spring heals every half second. A charged cast counts as fully charged.
 */
function hitScale(spec: SpellSpec): number {
  const S = SHAPES, h = spec.heal;
  switch (spec.shape) {
    case 'beam': return COMBAT.channelRate * (h ? S.lifeBeamPower : S.beamPower);
    case 'spray': return COMBAT.channelRate * (h ? 1 : S.sprayPower);
    case 'arc': return ((h ? S.chainHealPower : S.arcPower) / S.arcInterval);
    // a healing stream's rate grows by the Ice lent to it, each shard healing the same
    case 'stream': return COMBAT.channelRate * (h ? S.healStreamPower * formCurve(EL.ice, spec.sizeN, COMBAT.formScaling) : S.streamPower);
    case 'missile': return h ? 1 : (spec.freeze ? 3 * S.iceShardShare : 1) * S.rockFull;
    case 'nova': case 'quake': return h ? S.healRingPower : closePower(spec, false, 1);
    case 'imbue': return h ? 1 : closePower(spec, true, 1);
    case 'palm': return S.palmPower;
    case 'discharge': return S.ringPower;
    case 'strike': return (h ? S.healStrikePower : S.strikePower);
    case 'patch': return 0.5;
    case 'blast': return S.blastPower;
    case 'geyser': return S.blastPower;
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
 * or its healing. `gear`: hit by GEAR's numbers, not a spell's (a weapon: `arm`).
 */
function payload(spec: SpellSpec, k: number, unit: string, out: Metric[], gear = false, arm = false): void {
  if (spec.heal) { out.push({ key: 'heal', label: 'Heals', v: COMBAT.healPerLife * count(spec, 'life') * k, unit }); return; }
  const deep = arm ? deepest(spec.counts, 0, spec.form) : 0;
  const per = gear ? GEAR : DAMAGE;
  for (const e of ELS) {
    const c = count(spec, e);
    if (!c || !per[e]) continue;
    const id = EL_ID(e), mult = arm ? weaponRunes(c, id === deep) : id === spec.form && c > 1 ? formCurve(id, c, COMBAT.formScaling) : c;
    out.push({ key: 'dmg:' + e, label: name(e), v: per[e] * mult * k, unit });
  }
}

/** The chance, in %, that one hit of so many Lightning runes stuns a wizard-sized body (shockRef): x / (1 + x). */
const stunChance = (runes: number): number => { const x = STATUS.shockRate * runes; return Math.round((100 * x) / (1 + x)); };

/** How much, in %, this much frost slows a wizard-sized body (hit.ts addChill). */
const slowBy = (frost: number): number => Math.round(100 * chillSlowOf(Math.min(1, frost / (STATUS.chillPool * Math.sqrt(STATUS.knockRef)))));

/** The statuses one hit leaves, after its payload: Burn is a share of its Fire damage; Chill grows with each Cold rune; Stun and Knockdown are chances. */
function statuses(spec: SpellSpec, out: Metric[]): void {
  if (spec.heal) return;
  const fire = out.find((m) => m.key === 'dmg:fire');
  if (fire) out.push({ key: 'burn', label: spec.scald ? 'Then scalding' : 'Then burning', v: fire.v * STATUS.burnShareFire * (spec.scald ? STATUS.scaldShare : 1), unit: fire.unit });
  const frost = STATUS.chillPerRune * (count(spec, 'cold') + STATUS.iceChill * count(spec, 'ice')); // by rune (hit.ts)
  if (frost) out.push({ key: 'chill', label: 'Slows by', v: slowBy(frost), unit: '%', hidden: spec.channel });
  if (count(spec, 'lightning')) out.push({ key: 'stun', label: 'Chance to stun', v: stunChance(count(spec, 'lightning')), unit: '%', hidden: spec.channel });
  // and the chance one Earth hit floors one
  const weight = knockWeight(spec);
  if (weight) out.push({ key: 'knock', label: 'Chance to knock down', v: knockChance(weight), unit: '%', hidden: spec.channel });
}

/** The weight of one full hit (hit.ts): its Earth runes x its scale; an ice-shard rock's is one shard's. */
const knockWeight = (spec: SpellSpec): number =>
  count(spec, 'earth') * hitScale(spec) / (spec.shape === 'missile' && spec.freeze ? 3 : 1);
/** The chance, in %, that a hit of this weight floors a wizard-sized body (knockRef). */
function knockChance(weight: number): number {
  if (weight < STATUS.knockMin) return 0;
  const x = STATUS.knockRate * weight;
  return Math.round((100 * x) / (1 + x));
}

/** The share of its elements one Strike of this weapon carries (hands.ts): the wand and the bow shoot them, the rest add them to a blow. */
const strikeScale = (weapon: number): number => (weapon === EL.arcane ? ARMS.boltScale : weapon === EL.ice ? ARMS.arrowScale : ARMS.blowPayload);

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
  if (caltrops) payload(spec, SHAPES.caltropPerU, ' for each metre walked', m);
  // A steam cloud only hides whoever is in it
  if (HITS.has(sh) && !caltrops && !(sh === 'patch' && spec.scald)) {
    const unit = PER_SECOND.has(sh) ? ' a second' : '';
    if (sh === 'missile') note = spec.freeze && !spec.heal ? 'fully charged, all 3 shards' : 'fully charged';
    payload(spec, hitScale(spec), unit, m);
    statuses(spec, m);
    if (spec.mod === 'push') m.push({ key: 'push', label: 'Push', v: SHAPES.push * count(spec, 'water') * (spec.channel ? COMBAT.channelStatus : 1), unit: spec.channel ? ' m/s' : ' m/s' });
  }
  const reach = (label: string, v: number, hidden = false) => m.push({ key: 'reach', label, v, unit: ' m', hidden });
  const lasts = (v: number, label = 'Lasts') => m.push({ key: 'lasts', label, v, unit: ' s' });
  const longer = 1 + SHAPES.lingerPerRune * (n - 1);
  switch (sh) {
    case 'beam': reach('Reach', SHAPES.beamRange); break;
    case 'stream': reach('Reach', SHAPES.streamRange); break;
    case 'spray':
      reach('Reach', sprayShape(spec.sizeN || 1).range);
      m.push({ key: 'cone', label: 'Width', v: Math.round(100 * sprayShape(spec.sizeN || 1).rb / sprayShape(1).rb), unit: '%', hidden: true });
      break;
    case 'arc':
      reach('Reach', SHAPES.arcRange);
      m.push({ key: 'jumps', label: 'Jumps', v: SHAPES.arcJumps + Math.max(0, count(spec, 'lightning') - 1) + (spec.mod === 'chain' ? 1 : 0), unit: '' });
      break;
    case 'missile': m.push({ key: 'size', label: 'Size', v: 0.22 + 0.08 * n, unit: ' m', hidden: true }); break;
    case 'nova': case 'quake': case 'discharge': reach('Radius', ringReach(spec)); break;
    case 'patch': {
      reach('Radius', placeReach(spec));
      // the same branches as the sim's (effects.ts, case 'patch'): caltrops, steam, freezing fog, rain, then a floor
      const water = spec.form === EL_ID('water') && !spec.freeze;
      const fog = !spec.scald && !spec.freeze && count(spec, 'cold') > 0;
      lasts(caltrops ? SHAPES.caltropLife * longer : spec.scald ? SHAPES.patchLife * longer : fog ? SHAPES.patchLife : water ? SHAPES.rainLife + SHAPES.rainPerRune * (n - 1) : SURFACE.fire);
      break;
    }
    case 'blast': reach('Radius', placeReach(spec)); m.push({ key: 'fuse', label: 'Goes off after', v: SHAPES.delayedBlast, unit: ' s' }); break;
    case 'geyser': reach('Radius', placeReach(spec)); m.push({ key: 'fuse', label: 'Goes off after', v: SHAPES.delayedBlast, unit: ' s' }); break;
    case 'spring': reach('Radius', placeReach(spec)); lasts(SHAPES.springLife); break;
    case 'strike': reach('Radius', placeReach(spec)); if (spec.heal) m.push({ key: 'jumps', label: 'Jumps', v: SHAPES.arcJumps + count(spec, 'lightning'), unit: '' }); break;
    case 'imbue': reach('Reach', imbueReach(spec)); break;
    case 'palm': reach('Reach', palmReach(spec)); break;
    case 'wave': m.push({ key: 'width', label: 'Width', v: 2 * (STRUCT.waveHalf + STRUCT.waveHalfPerRune * (spec.formN - 1)), unit: ' m' }); break;
    case 'arcwall': case 'drawnwall': case 'ring': {
      // as the sim's wallHp (structures.ts) and wall lives; a force field has no strength of its own, its caster's Concentration holds it
      const earth = count(spec, 'earth'), ice = count(spec, 'ice');
      const hp = spec.wall === WALL.rock ? STRUCT.rockHp + STRUCT.rockHpPerRune * (earth - 1) : spec.wall === WALL.ice ? STRUCT.iceHp + STRUCT.iceHpPerRune * (ice - 1) : 0;
      if (hp) m.push({ key: 'hp', label: 'Strength', v: Math.round(hp * (spec.shape === 'ring' ? spreadOver(STRUCT.ringSegs) : 1)), unit: ' a piece' });
      if (spec.wall === WALL.rock) lasts(STRUCT.rockLife + STRUCT.rockLifePerEarth * (earth - 1), 'Stands for');
      if (spec.wall === WALL.ice) lasts(STRUCT.iceLife + STRUCT.iceLifePerRune * Math.max(0, ice - 1), 'Stands for');
      break;
    }
    case 'ward': {
      if (count(spec, 'life')) m.push({ key: 'heal', label: 'Heals', v: STRUCT.wardLifeHeal * count(spec, 'life'), unit: '' }, { key: 'life', label: 'Extra health', v: Math.round(100 * STRUCT.wardLife * count(spec, 'life')), unit: '%' });
      if (queue.every((e) => e === 'shield')) { m.push({ key: 'resist', label: 'Blocks', v: Math.round(100 * STRUCT.wardSoftens), unit: '%' }); break; }
      if (count(spec, 'earth')) { m.push({ key: 'hp', label: 'Strength', v: STRUCT.armourHp + STRUCT.armourHpPerRune * (spec.power - 1), unit: '' }); break; }
      // (no ward answers Arcane: wards.ts answerTo)
      const most = Math.max(0, ...ELS.filter((e) => e !== 'life' && e !== 'shield' && e !== 'arcane').map((e) => count(spec, e)));
      if (most) m.push({ key: 'resist', label: 'Blocks', v: Math.round(100 * (1 - (1 - STRUCT.wardSoftens) / most)), unit: '%' });
      break;
    }
    case 'guard': m.push({ key: 'size', label: 'Strength and Retreat', v: 100 * (1 + ARMS.runeSize * (Math.max(1, spec.power - 1) - 1)), unit: '%' }); break;
    case 'turret': case 'glyph': case 'lineglyph': {
      // the device casts its elements' own spell: a turret their Force (a tap: uncharged), a glyph their Place
      const inner = rest(queue);
      if (inner.length) {
        const ic: Cast = sh === 'turret' ? 'force' : 'place', is = compile(inner, ic);
        const sub = spellNumbers(inner, ic, sh === 'turret' ? { ...is, charge: false } : is);
        const lies = is.shape === 'spring' || (is.shape === 'patch' && is.form === EL_ID('ice')); // a spring and caltrops keep their strength in a glyph, and only last shorter
        const k = sh !== 'turret' ? (lies ? 1 : STRUCT.glyphPower) : is.shape === 'missile' ? 0.5 : 1; // each time a glyph goes off; a tap: half a charged rock
        for (const x of sub.metrics) if (x.key !== 'windup' && !(sh === 'turret' && (x.key === 'reach' || x.key === 'jumps'))) m.push({ ...x, v: x.key.startsWith('dmg:') || x.key === 'heal' || x.key === 'burn' || (sh !== 'turret' && x.key === 'chill') ? x.v * k : x.key === 'knock' ? knockChance(k * knockWeight(is)) : x.key === 'stun' && sh !== 'turret' ? stunChance(k * count(is, 'lightning')) : x.v });
        note = sub.note === 'fully charged' ? '' : sub.note;
        if (sh !== 'turret') {
          m.push({ key: 'charges', label: 'Works', v: STRUCT.glyphCharges, unit: ' times' });
          for (const x of m) if (x.key === 'lasts') x.v *= STRUCT.glyphLasts;
        }
      }
      if (sh === 'turret') {
        m.push({ key: 'range', label: 'Range', v: STRUCT.turretRange, unit: ' m' });
        m.push({ key: 'shot', label: 'Runes a shot', v: STRUCT.turretShotCost * runeCount(inner), unit: '' });
      }
      break;
    }
    case 'orbitals': {
      const inner = rest(queue), orbs = Math.min(STRUCT.orbitMax, Math.max(1, spec.counts.reduce((t, c, k) => t + (k === EL.sigil - 1 ? 0 : c), 0))); // (a Steam is two)
      if (inner.length) { const shot = compile(inner, 'force'); payload({ ...shot, shape: 'orbitals' }, (STRUCT.orbitPower * (shot.heal ? 1 : STRUCT.orbPower)) / spec.counts.reduce((t, c, k) => t + (k === EL.sigil - 1 ? 0 : c), 0), '', m); }
      m.push({ key: 'orbs', label: 'Orbs', v: orbs, unit: '' });
      note = 'each orb';
      break;
    }
    case 'weapon': {
      const inner = rest(queue);
      const own = leadOf(queue, spec);
      if (inner.length && !spec.counts[EL.life - 1]) payload(compile(inner, 'force'), strikeScale(own ? EL_ID(own) : 0), '', m, true, true);
      if (own === 'life') m.push({ key: 'heal', label: 'Heals', v: strikeHeal(count(spec, 'life')), unit: '' });
      else { const plain = blowDamage(own ? EL_ID(own) : 0); if (plain) m.push({ key: 'dmg:plain', label: 'Plain', v: plain, unit: '' }); }
      note = 'a Strike';
      m.push({ key: 'uses', label: 'Uses', v: STRUCT.weaponUses, unit: '' });
      break;
    }
    case 'aura': {
      // every half second (structures.ts): Life regenerates the wearer, Cold chills, Earth shoves; every one that works on others reaches further
      const life = count(spec, 'life'), cold = count(spec, 'cold'), earth = count(spec, 'earth'), ice = count(spec, 'ice');
      const water = count(spec, 'water'), fire = count(spec, 'fire'), zap = count(spec, 'lightning'), steam = Math.min(water, fire);
      const pulse = (el: number, n: number): number => 2 * STRUCT.auraPower * formCurve(el, n, COMBAT.formScaling); // two beats a second
      if (fire > steam) m.push({ key: 'dmg:fire', label: 'Fire', v: pulse(EL.fire, fire - steam) * DAMAGE.fire * (1 + STATUS.burnShareFire), unit: ' a second' });
      if (steam) m.push({ key: 'dmg:steam', label: 'Steam', v: pulse(EL.fire, steam) * (DAMAGE.water + DAMAGE.fire * (1 + STATUS.burnShareFire * STATUS.steamBurn)), unit: ' a second' });
      if (zap) m.push({ key: 'dmg:lightning', label: 'Lightning', v: 2 * STRUCT.shockAura * formCurve(EL.lightning, zap, COMBAT.formScaling) * DAMAGE.lightning, unit: ' a second' });
      if (ice) m.push({ key: 'dmg:ice', label: 'Ice', v: 2 * DAMAGE.ice * STRUCT.auraPower * formCurve(EL.ice, ice, COMBAT.formScaling), unit: ' a second' }); // the Spike aura stabs twice a second
      if (life) m.push({ key: 'regen', label: 'Heals', v: 2 * STRUCT.regenAura * life, unit: ' a second' });
      if (cold) m.push({ key: 'chill', label: 'Slows by', v: slowBy(5 * cold), unit: '% after a second' });
      if (earth) m.push({ key: 'shove', label: 'Push', v: 6 * earth, unit: ' m/s' });
      lasts(STRUCT.auraTime);
      if (queue.some((e) => e !== 'sigil' && e !== 'life' && e !== 'arcane')) reach('Radius', grown(STRUCT.auraRadius, spec.counts.reduce((t, c, k) => t + (k === EL.sigil - 1 ? 0 : c), 0))); // Haste, Regeneration and Opening are the wearer's alone
      break;
    }
    case 'blink': {
      // what it leaves behind: the elements' own ring, a little weaker, and an Arcane one uncharged
      const left = queue.filter((e) => e !== 'shield'), ring = compile(left, 'area');
      const k = STRUCT.partingPower * closePower(ring, false) / closePower(ring, false, 1);
      if (left.length) for (const x of spellNumbers(left, 'area').metrics) if (x.key !== 'windup') m.push({ ...x, v: x.key.startsWith('dmg:') || x.key === 'heal' || x.key === 'burn' ? x.v * k : x.v, hidden: x.hidden || x.key === 'chill' || x.key === 'stun' || x.key === 'knock' });
      break;
    }
    default: break;
  }
  // every channel is free this long, then each of its runes costs upkeep (cast.ts)
  if (spec.channel) m.push({ key: 'free', label: 'Free for', v: RHYTHM.naturalChannel, unit: ' s', hidden: true });
  if (sh !== 'blink') m.push({ key: 'windup', label: 'Wind-up', v: RHYTHM.windup + RHYTHM.windupPerRune * queue.length, unit: ' s', hidden: true });
  return { metrics: m, note };
}

const isDmg = (x: Metric) => x.key.startsWith('dmg:');
const val = (x: Metric) => `${n1(x.v)}${x.unit}`;

/** The numbers worth a glance: damage (or healing) by element, statuses, reach, how long it lasts, charging. */
export function spellStats(queue: readonly Element[], cast: Cast, spec: SpellSpec): Stat[] {
  const out: Stat[] = [];
  if (spec.shape === 'self') { // no metrics: a heal is the one worth a number (effects.ts selfHit)
    return count(spec, 'life') ? [['Heals', n1(1.5 * COMBAT.healPerLife * count(spec, 'life'))]] : [];
  }
  const { metrics, note } = spellNumbers(queue, cast, spec);
  const dmg = metrics.filter(isDmg), said = note ? `, ${note}` : '';
  if (dmg.length === 1) out.push([`${dmg[0].label} damage`, val(dmg[0]) + said]);
  else if (dmg.length) out.push(['Damage', dmg.map((x) => `${n1(x.v)} ${x.key === 'dmg:plain' ? 'plain' : x.label}`).join(' + ') + dmg[0].unit + said]);
  const heal = metrics.find((x) => x.key === 'heal');
  if (heal) out.push([heal.label, val(heal) + (dmg.length ? '' : said)]);
  for (const x of metrics) if (!isDmg(x) && x.key !== 'heal' && !x.hidden) out.push([x.label, x.key === 'burn' && PER_SECOND.has(spec.shape) ? `${n1(x.v)} for each second it is hit` : val(x)]);
  if (spec.channel) out.push(['Holding it', `free for ${n1(RHYTHM.naturalChannel)} s, then ${n1(RHYTHM.upkeep * runeCount(queue))} runes a second`], ['Let go early', 'unused runes come back']);
  if (spec.charge || (spec.form === EL.arcane && (spec.shape === 'nova' || spec.shape === 'imbue'))) out.push(['Full charge', `${n1(chargeSec(spec) * Math.sqrt(spec.power))} s`]);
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
    // the sim counts Steam as its parts, so count it by its larger part (Ice has a count of its own)
    const runes = (e: Element): number => { const of = (rules.ELEMENTS[e] as { of?: Element[] }).of; return Math.max(count(spec, e), ...(of ?? []).map((x) => count(spec, x))); };
    for (const e of queue) { const c = runes(e); if (e !== form && c > bn) { best = e; bn = c; } }
    return best ?? form;
  }
  return form ?? queue[0];
}

/**
 * What one more rune of the lead element would change: damage ×1.4, reach +0.5 m, jumps +1, ... Damage and
 * healing as a ratio (the whole spell's, before statuses), the rest as differences. Says so when the
 * queue is full, when the rune would cancel, or when it makes another spell.
 */
export function scaleLine(queue: readonly Element[], cast: Cast): string {
  const spec = compile(queue, cast), lead = leadOf(queue, spec);
  if (!lead || spec.shape === 'self') return '';
  const L = name(lead), more = `One more ${L}`;
  if (queue.length >= QUEUE_MAX) return `Your queue is full. ${QUEUE_MAX} runes is the most.`;
  const next = rules.addElement(queue, lead);
  if (next.kind === 'cancel') return lead === 'shield' || lead === 'sigil' ? `A second ${L} cancels the first. Add elements to make it stronger.` : `${more} would cancel a rune.`;
  const spec2 = compile(next.queue, cast);
  if (spec2.shape !== spec.shape || spec2.title !== spec.title) return `${more} makes it ${/^[aeiou]/i.test(spec2.title) ? 'an' : 'a'} ${spec2.title}.`;
  const a = spellNumbers(queue, cast, spec).metrics, b = spellNumbers(next.queue, cast, spec2).metrics;
  const parts: string[] = [];
  const total = (ms: Metric[], f: (x: Metric) => boolean) => ms.filter(f).reduce((s, x) => s + x.v, 0);
  for (const [f, label] of [[isDmg, 'damage'], [(x: Metric) => x.key === 'heal', 'healing']] as const) {
    const t0 = total(a, f), t1 = total(b, f);
    if (t0 > 0 && Math.abs(t1 / t0 - 1) > 0.005) parts.push(`${label} ×${(Math.round((t1 / t0) * 100) / 100).toString()}`);
  }
  for (const y of b) {
    // burning grows with the damage, and the wind-up by a hair whatever the spell
    if (isDmg(y) || y.key === 'heal' || y.key === 'burn' || y.key === 'windup') continue;
    const x = a.find((z) => z.key === y.key), label = y.label.charAt(0).toLowerCase() + y.label.slice(1);
    if (!x) { parts.push(`${label} ${val(y)}`); continue; }
    const dv = y.v - x.v;
    if (Math.abs(dv) < 1e-6) continue;
    const v = Math.abs(dv) < 0.1 ? (Math.round(dv * 100) / 100).toString() : n1(dv);
    parts.push(`${label} ${dv > 0 ? '+' : ''}${v}${y.unit}`);
  }
  const pool = RUNES.max[lead], have = next.queue.filter((e) => e === lead).length;
  // a combined rune (Ice, Steam) has no pool of its own: it draws on its parts'
  if (!rules.ELEMENTS[lead]?.combined && have > pool) return `${pool} is the most ${L} you can hold.`;
  return `${more}: ${parts.join(', ') || 'no change'}.`;
}

// ---- spell rows ---------------------------------------------------------------------------

/** One row per cast for this queue. */
export function spellRows(queue: readonly Element[]): HelpRow[] {
  const els = queue.map(EL_ID);
  const sky = skyText(queue), rows = CAST_ROWS.map(({ cast, keys, demo }): HelpRow => {
    const d = rules.resolve(queue, cast);
    const spec = compile(queue, cast);
    if (cast === 'area' && (spec.form === EL_ID('shield') || spec.form === EL_ID('sigil'))) keys = RING_MADE;
    // the preview: conjured weapons get used on the next cycle, guards held up to block
    let dm: Demo = { els, cast: demo };
    if (cast === 'conjure' && spec.shape === 'weapon') dm = { els, cast: 'weapon', seq: [{ els, cast: 'weapon' }, { els: [], cast: 'strike' }] };
    if (cast === 'conjure' && spec.shape === 'guard') dm = { els, cast: 'weapon', seq: [{ els, cast: 'weapon' }, { els: [], cast: 'block' }] };
    const look = (spec.look ? elementName(spec.look) : queue[0] ?? null) as Element | null;
    const t = spellText(queue, cast, d);
    return { slot: cast, keys, title: t.title ?? d.title.replace(/ \(.*\)$/, ''), text: t.line, more: t.more, adds: t.adds, costTag: costTag(d), hurts: t.hurts, stats: d.id === 'none' ? [] : [...spellStats(queue, cast, spec), ...(costNow(d) ? [['Concentration', `${costNow(d)}`] as Stat] : [])], scale: scaleLine(queue, cast), look, demo: dm };
  });
  // (the weather, last: only a queue with a Sigil and no Shield makes one)
  if (sky) rows.push({ slot: 'world', keys: K(null, true, 'HOLD', 'LB+LT HOLD', true), title: sky.title, text: sky.line, more: sky.more, adds: sky.adds, costTag: 'Binding', stats: [['Lasts', `${WEATHER.lasts} s`], ['Reach', !queue.some((e) => e !== 'cold' && e !== 'arcane' && e !== 'sigil') && queue.includes('cold') ? 'everyone' : `${WEATHER.reach * (queue.includes('arcane') && queue.some((e) => e !== 'arcane' && e !== 'sigil') ? WEATHER.gather : 1)} m`]], scale: '', look: sky.look, demo: { els, cast: 'world' } });
  return rows;
}

// ---- your hands ---------------------------------------------------------------------------

interface WeaponInfo { name: string; strike: string; heavy: string; special: string; specialName: string; held?: boolean }
const SWEEP = 'Swings all the way round you, and hits friends too.';
/** By the weapon's element (hands.ts); 'staff' when you hold none. */
export const WEAPONS: Record<string, WeaponInfo> = {
  staff: { name: 'Bare staff', strike: 'A light shove with your staff.', heavy: 'A big shove. Hold it longer to shove harder.', specialName: 'Sweep', special: SWEEP },
  water: { name: 'Tide trident', strike: 'A long, narrow thrust that shoves hard.', heavy: 'Sends out a wave that shoves and soaks.', specialName: 'Sweep', special: SWEEP },
  life: { name: 'Healing hands', strike: 'Heals whoever is in front of you.', heavy: 'Heals the friend under the cursor for as long as you hold.', specialName: 'Mend', special: 'Heals every friend around you while you walk slowly.', held: true },
  cold: { name: 'Frost spear', strike: 'A long, narrow thrust that slows.', heavy: 'You dash forward and stab. Frozen enemies in the way shatter.', specialName: 'Javelin', special: 'Throws a copy of the spear that pins and slows what it hits.' },
  lightning: { name: 'Lightning whip', strike: 'A long lash that shocks.', heavy: 'Hits one target and jumps on to up to 3 more.', specialName: 'Sweep', special: SWEEP },
  arcane: { name: 'Arcane wand', strike: 'Shoots a light magic bolt.', heavy: 'A stronger bolt. Charge it at least halfway and it goes through people.', specialName: 'Siphon', special: 'Point at someone to strip their magic and get runes back faster. Point at nothing to do it standing still.', held: true },
  sigil: { name: 'Plain blade', strike: 'A plain slash.', heavy: 'A much harder, longer slash.', specialName: 'Sweep', special: SWEEP },
  fire: { name: 'Flame sword', strike: 'A slash that sets the target alight.', heavy: 'Sends a wave of flame rolling forward.', specialName: 'Sweep', special: SWEEP },
  earth: { name: 'Stone maul', strike: 'A slow, heavy blow that often knocks down.', heavy: 'Splits the ground in a line and often knocks down whoever is on it.', specialName: 'Sweep', special: SWEEP },
  ice: { name: 'Ice bow', strike: 'A very quick arrow of ice.', heavy: 'One big arrow that goes through everyone in line. Draw longer for a bigger one.', specialName: 'Hail', special: 'Rains ice at the cursor. It hits friends too.' },
};

interface GuardInfo { name: string; el: Element; defend: string; retreatName: string; retreat: string; dist: number }
/** By GUARD_NAME (guards.ts). */
export const GUARDS: Record<string, GuardInfo> = {
  mirror: { name: 'Mirror buckler', el: 'shield', defend: 'Blocks shots in a narrow arc. A parry sends one back.', retreatName: 'Backstep', retreat: 'A quick step back.', dist: ARMS.backstep },
  bulwark: { name: 'Bulwark', el: 'earth', defend: 'Blocks shots and blows in a wide arc. A parry knocks the attacker down.', retreatName: 'Shove step', retreat: 'A short step back that shoves and stuns whoever is in front.', dist: ARMS.shoveStep },
  ember: { name: 'Ember targe', el: 'fire', defend: 'Blocks shots, and sets alight whoever hits you up close. A parry sends out flame.', retreatName: 'Flame step', retreat: 'You step back and leave a line of fire.', dist: ARMS.flameStep },
  spike: { name: 'Spike kite', el: 'ice', defend: 'Blocks shots and blows, and stabs the attacker. A parry sends out spikes and leaves more on the ground.', retreatName: 'Spike step', retreat: 'You step back and leave ice spikes where you stood.', dist: ARMS.spikeStep },
  rime: { name: 'Rime kite', el: 'cold', defend: 'Blocks shots, and chills whoever hits you up close. A parry freezes them.', retreatName: 'Ice slide', retreat: 'You slide back on a strip of ice.', dist: ARMS.iceSlide },
  spark: { name: 'Spark ring', el: 'lightning', defend: 'The weakest block, but a parry shocks every enemy near you.', retreatName: 'Blink', retreat: 'You vanish backwards and leave a spark where you stood.', dist: ARMS.blink },
  tide: { name: 'Tide shield', el: 'water', defend: 'Blocks shots, and shoves and soaks whoever hits you up close. A parry sends out a wave.', retreatName: 'Surge', retreat: 'You step back behind a wave that shoves.', dist: ARMS.surge },
  prism: { name: 'Prism', el: 'arcane', defend: 'Blocks shots, beams and sprays, and stores their force. Lower it to fire that back.', retreatName: 'Phase', retreat: 'You slip back, straight through anyone behind you.', dist: ARMS.phase },
  leaf: { name: 'Leaf aegis', el: 'life', defend: 'Blocks shots, and heals the friends around you while you hold it up. A parry heals them a lot.', retreatName: 'Seed step', retreat: 'You step back and heal yourself and friends where you land.', dist: ARMS.seedStep },
};

/** What a guard does about blows and shots just by being carried. */
function carried(g: string): Stat[] {
  const stops = (GUARD_STOPS as Record<string, { physical?: number }>)[g]?.physical;
  return stops ? [['Blows while carried', `${stops > 0 ? '−' : '+'}${Math.round(Math.abs(stops) * 100)}%`]] : [];
}

const ARMS_KEY = (weapon: number): string => (weapon ? elementName(weapon) : 'staff');

/** What a Strike's blow does before its elements; the wand and the bow only shoot (hands.ts strike). */
function blowDamage(weapon: number): number {
  if (weapon === EL.arcane || weapon === EL.ice) return 0;
  return (ARMS.blowDmg as Record<string, number>)[weapon ? blowKey(weapon) : 'staff'] ?? ARMS.blowDmg.staff;
}

/** What a Strike of the Healing hands heals, for so many Life runes (blows.ts, hit.ts). */
export const strikeHeal = (life: number): number => COMBAT.healPerLife * life * ARMS.blowPayload;

/** What a Strike does to a wizard-sized body with nothing on: the weapon's own blow, and the share of its elements it carries. */
export function strikeDamage(weapon: number, counts: ArrayLike<number> | undefined): number {
  let sum = blowDamage(weapon);
  if (!weapon) return sum;
  const c = counts ?? ELS.map((_, k) => (k === weapon - 1 ? 1 : 0)), deep = deepest(c as Uint8Array, 0, weapon);
  ELS.forEach((e, k) => { if (c[k] && GEAR[e]) sum += GEAR[e] * weaponRunes(c[k], k + 1 === deep) * strikeScale(weapon); });
  return sum;
}

const hand = (r: Pick<HelpRow, 'slot' | 'keys' | 'title' | 'text' | 'look' | 'stats' | 'demo'> & Partial<HelpRow>): HelpRow => ({ more: '', adds: [], costTag: '', scale: '', ...r });

/** Your hands' five moves for what you hold. */
export function handsRows(h: HandsState): HelpRow[] {
  const wk = ARMS_KEY(h.weapon), W = WEAPONS[wk] ?? WEAPONS.staff, look = (h.weapon ? elementName(h.weapon) : null) as Element | null;
  const gName = GUARD_NAME[h.guard] ?? 'none', G = h.guard ? GUARDS[gName] : null, heals = h.weapon === EL.life;
  const row = h.weapon ? blowKey(h.weapon) : 'staff';
  const rec = (ARMS.strikeRecovery as Record<string, number>)[row] ?? ARMS.strikeRecovery.staff;
  const uses = (u: number): Stat[] => (h.weapon ? [['Wears the weapon', plural(u, 'use')]] : []);
  const no: Demo = { els: [], cast: 'wait' };
  const heavyStats: Stat[] = heals ? [['Heals', `${n1(ARMS.linkHeal)} a second`], ['Wears the weapon', `${plural(ARMS.linkUses, 'use')} a second`]]
    : [...(h.weapon === EL.sigil || !h.weapon ? [['Full charge', `×${h.weapon ? ARMS.bladeHeavy : ARMS.heavyScale} a Strike`] as Stat] : []), ['Charges in', `${RHYTHM.chargeMax} s`], ...uses(2)];
  return [
    hand({ slot: 'strike', keys: K('R', false, 'TAP', 'RT'), title: 'Strike', text: W.strike, more: h.weapon === EL.sigil ? 'A miss doesn\'t wear it down.' : '', look,
      stats: [...(heals ? [['Heals', n1(strikeHeal(h.els?.[EL.life - 1] || 1))] as Stat] : [['Damage', n1(strikeDamage(h.weapon, h.els))] as Stat]), ['Next one after', `${rec} s`], ...uses(1)], demo: { els: [], cast: 'strike' } }),
    hand({ slot: 'heavy', keys: K('R', false, 'HOLD', 'RT HOLD'), title: 'Heavy', text: W.heavy, look,
      stats: heavyStats, demo: { els: [], cast: 'heavy' } }),
    hand({ slot: 'special', keys: K('L', true, W.held ? 'HOLD' : '', W.held ? 'LT HOLD' : 'LT'), title: W.specialName, text: W.special, look,
      stats: W.held ? (h.weapon ? [['Wears the weapon', `${plural(1, 'use')} a second`]] : []) : [...(W.specialName === 'Sweep' ? [['Damage', `×${ARMS.sweepScale} a Strike`] as Stat] : []), ...uses(2)], demo: { els: [], cast: W.held ? 'channel' : 'special' } }),
    G && twoHanded(h.weapon)
      ? hand({ slot: 'defend', keys: K(null, false, '', 'RB', true), title: 'Defend', text: `You can't block. The ${W.name.toLowerCase()} takes both hands.`, more: `The ${G.name.toLowerCase()} is on your back. You keep its Retreat.`, look: G.el, stats: carried(gName), demo: no, idle: true })
      : G
      ? hand({ slot: 'defend', keys: K(null, false, 'HOLD', 'RB', true), title: 'Defend', text: G.defend, more: `Hold to block. Tap just as a hit lands to parry.${gName === 'bulwark' || gName === 'spike' ? '' : ' A blow up close gets through a block, but not a parry.'}`, look: G.el,
        stats: [['Time to parry', `${gName === 'mirror' ? ARMS.parryMirror : ARMS.parry} s`], ...carried(gName)], demo: { els: [], cast: 'block' } })
      : hand({ slot: 'defend', keys: K(null, false, '', 'RB', true), title: 'Defend', text: 'You have no shield to block with.', more: 'To make one, queue Shield, alone or with an element, and press Shift + right click.', look: null, stats: [], demo: no, idle: true }),
    G
      ? hand({ slot: 'retreat', keys: K('R', true, '', 'LB+RT'), title: G.retreatName, text: G.retreat, look: G.el,
        stats: [['Distance', `${G.dist} m`], ['Next move after', `${ARMS.retreatRecovery} s`]], demo: { els: [], cast: 'retreat' } })
      : hand({ slot: 'retreat', keys: K('R', true, '', 'LB+RT'), title: 'Hop back', text: 'A quick hop back that dodges hits.', more: 'A second hop straight after doesn\'t dodge.', look: null, stats: [], demo: { els: [], cast: 'retreat' } }),
  ];
}

/** The whole panel for a queue, or for your hands when it is empty. */
export function helpModel(queue: readonly Element[], hands: HandsState): HelpModel {
  if (queue.length) {
    const rows = spellRows(queue);
    return { mode: 'spell', queue: [...queue], header: '', rows, key: 'q:' + queue.join('+') };
  }
  const wk = ARMS_KEY(hands.weapon), gName = GUARD_NAME[hands.guard] ?? 'none';
  const weapon = hands.wand ? 'Shaping blade' : (WEAPONS[wk] ?? WEAPONS.staff).name + (hands.weapon ? ` (${plural(hands.uses, 'use')} left)` : '');
  const holding = weapon + (hands.guard ? ' and ' + GUARDS[gName].name : '');
  return { mode: 'hands', queue: [], header: holding, rows: handsRows(hands), key: `h:${hands.weapon}:${hands.guard}:${hands.wand ? 1 : 0}:${hands.els ? Array.from(hands.els).join('') : ''}` };
}
