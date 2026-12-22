/**
 * How each spell, weapon, guard and enemy works, in the panel's own knobs: a few labelled lines at the head of its section
 * (tune-panel.ts), so a knob's own text (notes.ts) needn't explain the spell again.
 *
 * `{damage.fire}` stands for that knob: the panel shows its value now (with its name in a formula) and opens it on a click. Pure, and
 * tested with every subject of the catalogue: test/tune-notes.test.ts fails on a knob that is gone.
 */
import { findTunable } from '@wizard-sim/sim';
import type { Subject } from './reach';

/** One line: what it is about, and how it is worked out. */
export type HowLine = readonly [label: string, text: string];
type Spell = Extract<Subject, { kind: 'spell' }>;

const GROW = 'Each extra rune adds {combat.formScaling} of that';

/** What a full hit with one rune of `e` deals. */
const base = (e: string): string => (e === 'steam' ? '({damage.water} + {damage.fire}) × {status.steamDamage}' : `{damage.${e}}`);

/** The status an element brings. */
const STATUS: Readonly<Record<string, HowLine>> = {
  fire: ['Burn', 'Each hit adds {status.burnShareFire} × its damage, up to {status.burnCap}, dealt over {status.burn} s.'],
  steam: ['Burn', 'Like Fire\'s, × {status.steamBurn}.'],
  water: ['Soak', '{status.soakPerRune} per Water rune, whatever the damage. Soaked targets can freeze and take more Lightning damage.'],
  cold: ['Chill', '{status.chillPerRune} per Cold rune, whatever the damage. Slows, and freezes wet targets.'],
  ice: ['Chill', '{status.chillPerRune} × {status.iceChill} per Ice rune.'],
  lightning: ['Stun', 'Each hit rolls a chance set by {!status.shockRate}. Soaked targets take up to × {status.wetShockMult} damage.'],
  arcane: ['Disruption', 'Its damage also drains shields and wears down weapons, auras and devices.'],
  earth: ['Knockdown', 'Each hit rolls a chance set by {!status.knockRate}.'],
};
const status = (e: string): HowLine[] => (STATUS[e] ? [STATUS[e]] : []);

/** The one-hit multiplier of an element's rings, bursts and orbitals. */
const BLAST: Readonly<Record<string, string>> = { fire: ' × {shapes.fireBlast}', steam: ' × {shapes.fireBlast}', cold: ' × {shapes.coldBlast}', ice: ' × {shapes.iceBlast}', arcane: ' × {shapes.arcaneBlast}' };
/** Rings and bursts of these elements hit harder than the placed cast. */
const CLOSE = ' × {shapes.closePower}';
const HELD: HowLine = ['Cost', 'Free for {rhythm.naturalChannel} s, then {rhythm.upkeep} runes a second per rune.'];
const CHARGED: HowLine = ['Charge', '{charge.fullSec} s × √runes. A tap hits at half and spends {charge.minShare} of the runes.'];

const grows = (e: string): string => (e === 'water' ? 'Grows with runes ^ {combat.sprayExp}' : e === 'ice' ? 'Each extra rune adds at least {combat.formScaling} of that' : GROW);
/** An element's one hit all round, or in a burst. */
const blastHit = (e: string, more = ''): HowLine => ['Damage', `${base(e)}${BLAST[e] ?? ''}${e === 'earth' || e === 'arcane' ? CLOSE : ''}${more}. ${grows(e)}.`];

function force(s: Spell): HowLine[] {
  const e = s.form, has = (x: string): boolean => (s.els as readonly string[]).includes(x);
  if (e === 'life') {
    if (has('earth')) return [['Healing', '{combat.healPerLife} per Life rune to everyone round the impact; 70% of that on a tap.'], ['Charge', '{charge.fullSec} s × √runes. A tap spends {charge.minShare} of the runes.']];
    if (has('ice')) return [['Healing', '{shapes.shardCount} shards, + 1 per Ice, each {combat.healPerLife} per Life rune × {shapes.healShardPower}.'], ['Homing', 'Shards turn toward hurt allies within {shapes.healSeekRange} u.']];
    if (has('lightning')) return [['Healing', 'Per zap: {combat.healPerLife} per Life rune × {shapes.chainHealPower}, every {shapes.arcInterval} s. Jumps heal 80%.'], HELD];
    const spray = has('fire') || has('water') || has('cold');
    return [['HPS', `{combat.healPerLife} per Life rune × {combat.channelRate}${spray ? '. Everyone behind the nearest target gets {combat.sprayFalloff} of it.' : ' × {shapes.lifeBeamPower}.'}`], HELD];
  }
  if (e === 'earth') {
    if (has('ice')) return [['Damage', '3 shards, each the whole rock\'s hit × {shapes.iceShardShare}.'], CHARGED, ...status('earth')];
    const lone = s.els.length === 1;
    const rock: HowLine[] = [['Damage', `{damage.earth} × Earth runes ^ {combat.rockExp} at full charge${lone ? '' : ', plus the other runes\' own'}.`], CHARGED];
    if (!lone) rock.push(['Splash', 'Full hit in the centre, {shapes.splashPower} of the other runes\' part in the second ring, only status in the outer ring.']);
    return [...rock, ...status('earth')];
  }
  if (e === 'lightning') return [['Damage', 'Per zap: {damage.lightning} × {shapes.arcPower}, every {shapes.arcInterval} s. Jumps deal 80%. ' + GROW + '.'], HELD, ...status(e)];
  if (e === 'ice') return [['DPS', '{damage.ice} × {shapes.streamPower} × {combat.channelRate}, split over {shapes.streamRate} shards a second. ' + GROW + '.'], HELD, ...status(e)];
  if (e === 'arcane') {
    const out: HowLine[] = [['DPS', '{damage.arcane} × {combat.channelRate}. ' + GROW + '.']];
    if (has('lightning')) out.push(['Jump', 'Every {shapes.beamModEvery} s to a second target, for {shapes.beamModPower} of a full hit.']);
    return [...out, HELD, ...status(e)];
  }
  return [
    ['DPS', `${base(e)} × {combat.channelRate}${e === 'steam' ? '' : ' × runes ^ {combat.sprayExp}'}. Everyone behind the nearest target takes {combat.sprayFalloff} of it.`],
    HELD, ...status(e),
  ];
}

function area(s: Spell): HowLine[] {
  const e = s.form;
  if (e === 'life') return [['Healing', '{combat.healPerLife} per Life rune × {shapes.healRingPower}, once, you included.']];
  if (e === 'lightning') return [['Damage', `{damage.lightning} × {shapes.dischargePower} to each enemy near you. ${GROW}.`], ...status(e)];
  const out: HowLine[] = [blastHit(e)];
  if (e === 'water') out.push(['Knockback', '{shapes.push} × {shapes.ringPush} per Water rune.']);
  if (e === 'arcane') out.push(['Charge', '{charge.fullSec} s × √runes. A tap hits at {charge.minShare} strength.']);
  return [...out, ...(e === 'cold' ? [['Chill', '{status.chillPerRune} × {shapes.ringChill} per Cold rune, whatever the damage.'] as const] : status(e))];
}

function place(s: Spell): HowLine[] {
  const e = s.form;
  switch (e) {
    case 'fire': return [['Damage', 'Half of {!damage.fire} as it lands.'], ['Fire floor', 'Per Fire rune: {status.burnFloorTouch} burn on entering, then {status.burnFloorRate} a second. Fire damage doesn\'t change it.'], ['Duration', '{surface.fire} s, + {shapes.lingerPerRune} of that per extra Fire.']];
    case 'water': return [['Damage', 'Half of {!damage.water} as it lands, none after.'], ['Rain', 'Soaks fully for {shapes.rainLife} s, then leaves a puddle for {surface.water} s.']];
    case 'cold': case 'steam': return [['Damage', e === 'cold' ? 'Half of {!damage.cold} as it lands, then a quarter of it every 0.5 s.' : `A quarter of ${base(e)} every 0.5 s.`], ['Duration', '{shapes.patchLife} s, + {shapes.lingerPerRune} of that per extra rune.'], ...status(e)];
    case 'ice': return [['Damage', '{damage.ice} × {shapes.caltropPerU} per unit walked in it. ' + GROW + '.'], ['Duration', '{shapes.caltropLife} s, + {shapes.lingerPerRune} of that per extra Ice.'], ...status(e)];
    case 'lightning': return [['Damage', `{damage.lightning} × {shapes.strikePower}. ${GROW}.`], ...status(e)];
    case 'arcane': return [['Damage', `{damage.arcane} × {shapes.arcaneBlast}, after {shapes.delayedBlast} s. ${GROW}.`], ...status(e)];
    case 'earth': return [['Damage', `{damage.earth} × {shapes.geyserPower}, after {shapes.delayedBlast} s. ${GROW}.`], ...status(e)];
    case 'life': return [['Healing', '35% of {combat.healPerLife} per Life rune every 0.5 s to whoever stands in it.']];
    default: return [];
  }
}

function burst(s: Spell): HowLine[] {
  const e = s.form;
  if (e === 'life') return (s.els as readonly string[]).includes('earth') ? [] : [['Healing', '{combat.healPerLife} per Life rune × {shapes.palmPower}, once.']];
  const stretch: HowLine = ['Shape', 'Aimed further out it gets narrower, and its range grows up to × {shapes.imbueFarReach}.'];
  if (e === 'lightning') return [['Damage', `{damage.lightning} × {shapes.forkPower} to the nearest {shapes.forkTargets} targets; each bolt jumps once for {damage.lightning} × {shapes.forkJump}. ${GROW}.`], stretch, ...status(e)];
  const out: HowLine[] = [blastHit(e, ' × {shapes.imbuePower}')];
  if (e === 'arcane') out.push(['Charge', '{charge.fullSec} s × √runes. A tap hits at {charge.minShare} strength.']);
  return [...out, stretch, ...status(e)];
}

const DRAIN = '{casting.barrierBlow} Concentration per point of damage it takes';
function shield(s: Spell): HowLine[] {
  const els = s.els.filter((e) => e !== 'shield'), has = (x: string): boolean => (els as readonly string[]).includes(x);
  const ring = s.cast === 'area', pieces = ring ? '{structures.ringSegs}' : '{structures.arcSegs}';
  if (s.cast === 'force') return [['Cost', '{casting.blinkCost} Concentration at any distance.']];
  if (s.cast === 'self') {
    if (has('earth')) return [['HP', '{structures.wardHp}, + {structures.wardHpPerRune} per rune besides Shield, split over {structures.slabs} slabs.'], ['Block', 'Each hit wears one slab, which stops up to {structures.slabAllowance} × the HP it has left.'], ['Cost', 'A Binding, no Concentration.']];
    const upkeep = '{structures.idleDrain} × {structures.wardDrainMult} Concentration a second';
    if (!els.length) return [['Block', '{structures.wardSoftens} of all damage but Arcane.'], ['Cost', `${upkeep}, + {casting.wardGeneral} per point blocked.`]];
    return [['Block', has('arcane') ? 'Resists disruption, not Arcane damage: {structures.wardPerRune} resistance per rune.' : 'Only its own elements: {structures.wardPerRune} resistance per rune. Physical hits pass.'], ['Cost', `${upkeep}, + {casting.wardSpecific} per point blocked.`]];
  }
  if (has('earth')) {
    const out: HowLine[] = [['HP', '{structures.rockHp} per piece, + {structures.rockHpPerRune} per extra Earth. ' + `${pieces} pieces.`], ['Duration', '{structures.rockLife} s, + {structures.rockLifePerEarth} s per extra Earth.'], ['Cost', 'A Binding, no Concentration.']];
    if (has('arcane')) out.push(['Burst', 'Stores up to {structures.chargePerArcane} magic damage per Arcane rune in each piece, and bursts for it when it breaks.']);
    if (has('life')) out.push(['Hedge', 'Regrows {structures.hedgeRegen} HP a second per Life rune. Fire hits deal × {structures.hedgeBurn}.']);
    return out;
  }
  if (has('ice')) return [['HP', '{structures.iceHp} per piece, + {structures.iceHpPerRune} per extra Ice. ' + `${pieces} pieces. Fire hits deal × {structures.iceMelt}.`], ['Damage', '{damage.ice} × {structures.spikeScale} every 0.5 s to whoever presses on it. ' + GROW + '.'], ['Duration', '{structures.iceLife} s, + {structures.iceLifePerRune} s per extra Ice.'], ['Cost', 'A Binding, no Concentration.']];
  const out: HowLine[] = [['Cost', `{casting.barrierLump} Concentration to raise, then {structures.idleDrain} a second for each of its ${pieces} pieces.`], ['Damage taken', `No HP of its own: ${DRAIN}.`]];
  if (has('life')) out.push(['Healing', 'Heals allies who touch it every 0.5 s.']);
  else if (has('arcane')) out.push(['Coat', 'Resists disruption. Never bites.']);
  else if (els.length) out.push(['Bite', 'Every 0.5 s, {structures.fieldBite} of a full hit to enemies on it. Uses {structures.coatBite} of its coat, which starts at {structures.coatPerRune} per rune.']);
  return out;
}

const AURAS: Readonly<Record<string, string>> = {
  fire: '{status.burnAura} burn every 0.5 s per Fire rune. Fire damage doesn\'t change it.',
  water: 'Soaks enemies by {status.soakPerRune} a second per Water rune, and puts out burning allies.',
  cold: 'Chills enemies at a fixed rate per Cold rune. Chill per rune doesn\'t change it.',
  ice: '{damage.ice} × {structures.spikeAura} every 0.5 s per Ice rune.',
  steam: '({damage.water} + {damage.fire}) × {status.steamDamage} × {structures.steamAura} every 0.5 s per Steam rune. Hides you.',
  lightning: '{damage.lightning} × {structures.shockAura} every 0.5 s per Lightning rune, to one target.',
  earth: 'Shoves enemies you walk into.',
  life: 'Heals you {structures.regenAura} every 0.5 s per Life rune.',
  arcane: 'Rune regen × {opening.regen}, but spells and arrows deal × {opening.taken} to you, and wards don\'t hold.',
};
function sigil(s: Spell): HowLine[] {
  const e = s.els.find((x) => x !== 'sigil');
  if (s.cast === 'self') return [e ? ['Effect', AURAS[e] ?? ''] : ['Effect', 'Walking, casting and recovering × {structures.hasteMult}.'], ['Duration', '{structures.auraTime} s.']];
  if (s.cast === 'area') {
    if (!e) return [['Effect', '{structures.motes} motes. Each spell you cast uses one and refunds {structures.moteRefund} of a rune.']];
    const n = e === 'life' ? '{combat.healPerLife}' : `${base(e)}${BLAST[e] ?? ''}`;
    return [[e === 'life' ? 'Healing' : 'Damage', `${n} × {structures.orbitPower}, split over one orbital per element rune. Each hits once.`], ...status(e)];
  }
  if (!e) return [['Effect', 'Snares whoever steps on it for {structures.snareTime} s.']];
  if (s.cast === 'force') return [['Fire rate', 'Your turrets spend at most {structures.turretShare} of your {!runes.regen}. A shot costs {structures.turretShotCost} of the spell\'s runes.' + (e === 'earth' ? ' It fires uncharged, at half strength.' : '')]];
  return [['Glyph', 'Casts the spell below at × {structures.glyphPower} damage, once per element rune, {structures.glyphRearm} s apart.']];
}

function self(s: Spell): HowLine[] {
  const els = s.els as readonly string[];
  if (els.includes('life')) return [['Healing', '{combat.healPerLife} per Life rune × 1.5.'], ...(els.length > 1 ? [['Resistance', '{arms.blessRate} per rune of each other element, fading.'] as const] : [])];
  if (els.includes('arcane')) return [['Strips', '{dispel.perRune} magic per Arcane rune. No damage.']];
  return [['Damage', `Hits you for 60% of ${els.map((e) => base(e).replace(/^\{/, '{!')).join(' + ')}.`]];
}

/** The spell a device or an elemental Blink casts by itself, under its own line. */
const CASTS: Readonly<Record<string, (s: Spell) => HowLine[]>> = { 'sigil/force': force, 'sigil/place': place, 'shield/force': area };
function under(s: Spell): HowLine[] {
  const of = CASTS[`${s.form}/${s.cast}`], els = s.els.filter((e) => e !== 'shield' && e !== 'sigil');
  if (!of || !els.length) return [];
  // Earth and Life lead whatever they are mixed with; otherwise the first rune does, near enough for a summary
  const form = els.find((e) => e === 'life') ?? els.find((e) => e === 'earth') ?? els[0];
  const lines = of({ ...s, form, els }).filter((l) => l !== HELD && l !== CHARGED && l[0] !== 'Charge');
  if (s.form !== 'shield') return lines;
  // the ring's sum ends at its first stop, comma or "to each"
  return lines.map(([l, t]): HowLine => (l === 'Damage' || l === 'Healing' ? [`Ring ${l.toLowerCase()}`, t.replace(/(?=[.,] | to each )/, ' × {structures.partingPower}')] : [l, t]));
}

function spellHow(s: Spell): HowLine[] {
  if (s.form === 'shield') return [...shield(s), ...under(s)];
  if (s.form === 'sigil') return [...sigil(s), ...under(s)];
  const own = s.cast === 'self' ? self(s) : s.cast === 'force' ? force(s) : s.cast === 'area' ? area(s) : s.cast === 'place' ? place(s) : burst(s);
  const plain = s.cast !== 'self' && s.form !== 'life' && s.form !== 'earth' && s.els.length > 1;
  return plain && own.length ? [...own, ['Other runes', 'Each adds its own base damage and status.']] : own;
}

// ---- weapons, guards, enemies ----

const blow = (id: string): HowLine => ['Strike', `{arms.blowDmg.${id}} + {damage.${id}} × {arms.blowPayload}, every {arms.strikeRecovery.${id}} s.`];
const SWEEP: HowLine = ['Sweep', 'All round you, × {arms.sweepScale} of a Strike.'];
const RUNES: HowLine = ['More runes', 'Each extra rune of the main element counts as {arms.deepRune} in damage, other elements\' as {arms.wideShare}.'];
const wave = (id: string): HowLine => ['Heavy', `A rolling wave: {damage.${id}} × {arms.waveScale} at full charge, 60% uncharged.`];
const WEAPON_HOW: Readonly<Record<string, readonly HowLine[]>> = {
  staff: [['Strike', '{arms.blowDmg.staff}, every {arms.strikeRecovery.staff} s.'], ['Heavy', '× {arms.heavyScale} of a Strike at full charge, 60% uncharged.'], SWEEP],
  blade: [['Strike', '{arms.blowDmg.blade}, every {arms.strikeRecovery.blade} s.'], ['Heavy', '× {arms.bladeHeavy} of a Strike at full charge, 60% uncharged.'], SWEEP],
  water: [blow('water'), wave('water'), SWEEP, RUNES],
  fire: [blow('fire'), wave('fire'), SWEEP, RUNES],
  earth: [blow('earth'), wave('earth'), SWEEP, RUNES],
  lightning: [blow('lightning'), ['Heavy', '80% of {damage.lightning} × {arms.heavyScale} at full charge, then {arms.lashJumps} jumps at 75%.'], SWEEP, RUNES],
  cold: [blow('cold'), ['Heavy', 'A dash: {damage.cold} × {arms.heavyScale} at full charge.'], ['Special', 'A javelin that pins for {arms.pin} s and leaves ice.'], RUNES],
  life: [['Strike', 'Heals {combat.healPerLife} × {arms.blowPayload}, every {arms.strikeRecovery.life} s.'], ['Heavy', 'Healing link: {arms.linkHeal} HPS to one ally.'], ['Special', 'Mend: {arms.auraHeal} HPS to each ally near you.']],
  arcane: [['Strike', 'A bolt: {damage.arcane} × {arms.boltScale}, every {arms.strikeRecovery.arcane} s.'], ['Heavy', '{damage.arcane} × {arms.chargedBolt} at full charge. Pierces.'], ['Special', 'Siphon: strips {siphon.perSec} magic a second and gives you runes.'], RUNES],
  ice: [['Strike', 'An icicle: {damage.ice} × {arms.arrowScale}, every {arms.strikeRecovery.ice} s.'], ['Heavy', '{damage.ice} × {arms.lanceScale} at full draw. Pierces.'], ['Special', 'Hail: {damage.ice} × {arms.hailScale} in all, over {arms.hailFall} s.'], RUNES],
};

const MORE: HowLine = ['More runes', 'Each adds {arms.runeSize} of its HP and Retreat distance.'];
const GUARD_HOW: Readonly<Record<string, readonly HowLine[]>> = {
  mirror: [['Block', 'Stops shots from the front.'], ['Parry', 'Within {arms.parryMirror} s: sends shots back.'], ['Retreat', '{arms.backstep} u.']],
  bulwark: [['Block', '{arms.hp.bulwark} HP, melee included.'], ['Parry', 'Within {arms.parry} s: floors attackers within {arms.bashRange} u.'], ['Retreat', '{arms.shoveStep} u, stunning enemies for {arms.shoveStun} s.'], MORE],
  ember: [['Block', '{arms.hp.ember} HP, shots only.'], ['Passive', 'Melee attackers take {status.burnContact} burn.'], ['Parry', 'Within {arms.parry} s: flames that hit like one Fire rune.'], ['Retreat', '{arms.flameStep} u, leaving fire for {arms.flameLine} s.'], MORE],
  rime: [['Block', '{arms.hp.rime} HP, shots only. Chills melee attackers by {arms.rimeChill}.'], ['Parry', 'Within {arms.parry} s: freezes a melee attacker for {arms.rimeFreeze} s.'], ['Retreat', 'An ice slide of {arms.iceSlide} u.'], MORE],
  spark: [['Block', '{arms.hp.spark} HP, shots only, worn × {arms.sparkBlock} as fast.'], ['Parry', 'Within {arms.parry} s: zaps {arms.dischargeJumps} enemies for {damage.lightning} × {arms.dischargePower}.'], ['Retreat', 'A {arms.blink} u blink, leaving a spark for {arms.spark} s.'], MORE],
  tide: [['Block', '{arms.hp.tide} HP, shots only. Shoves melee attackers.'], ['Parry', 'Within {arms.parry} s: a wave that shoves everyone in front.'], ['Retreat', '{arms.surge} u, with a wave.'], MORE],
  prism: [['Block', '{arms.hp.prism} HP: shots, beams and sprays, and {arms.prismBlock} of Arcane from any side.'], ['Lance', 'Lowering it deals {arms.lanceBase} + what it blocked, up to {arms.chargeMax}.'], ['Retreat', '{arms.phase} u, passing through bodies.'], MORE],
  leaf: [['Block', '{arms.hp.leaf} HP, shots only. Heals nearby allies {arms.leafBlockHeal} HPS.'], ['Passive', 'Heals you {arms.regrowth} HPS.'], ['Parry', 'Within {arms.parry} s: heals {arms.leafParryHeal}.'], ['Retreat', '{arms.seedStep} u, healing {arms.seedHeal} where you land.'], MORE],
  spike: [['Block', '{arms.hp.spike} HP, melee included.'], ['Passive', 'Melee attackers take {damage.ice} × {arms.spikeTouch}, + {arms.spikeStab} when blocked.'], ['Parry', 'Within {arms.parry} s: a burst of {damage.ice} × {arms.spikeBurstScale}, and caltrops.'], ['Retreat', '{arms.spikeStep} u, leaving caltrops.'], MORE],
};

function enemyHow(id: string): HowLine[] {
  const k = (key: string): string => `enemy.${id}.${key}`;
  if (!['damage', 'windup', 'cooldown'].every((x) => findTunable(k(x)))) return [];
  const every = `every {${k('windup')}} + {${k('cooldown')}} s`;
  if (id === 'caster') return [['Attack', `An arrow for {${k('damage')}} × {damage.arcane} ÷ 14, ${every}.`]];
  if (id === 'grabber') return [['Attack', `Grabs you, holds for {${k('grab.hold')}} s, then throws you for {${k('damage')}}.`]];
  return [['Attack', `{${k('damage')}} damage, ${every}. Chill stretches both.`]];
}

/** How it works, a line each; none where the knobs say it all. */
export function howOf(s: Subject): readonly HowLine[] {
  switch (s.kind) {
    case 'spell': return spellHow(s);
    case 'weapon': return WEAPON_HOW[s.id] ?? [];
    case 'guard': return GUARD_HOW[s.id] ?? [];
    case 'enemy': return enemyHow(s.id);
  }
}

/** The same for a page of knobs (a tuning group). */
export const GROUP_HOW: Readonly<Record<string, readonly HowLine[]>> = {
  Runes: [['Regen', '{runes.regen} runes a second in total, split between the pools that aren\'t full. An empty pool takes {runes.emptyShare} shares.']],
  'Cast rhythm': [['Cast time', '{rhythm.windup} + {rhythm.windupPerRune} per rune, then {rhythm.recovery} s before the next.'], ['Held spells', 'Free for {rhythm.naturalChannel} s, then {rhythm.upkeep} runes a second per rune.'], ['Charged casts', '{charge.fullSec} s × √runes to fill.']],
  'Damage & healing': [
    ['Full hit', 'What a spell\'s runes deal at base strength. Every spell multiplies it by its own power; held spells deal it per second.'],
    ['Extra runes', 'Fire, Cold and Water sprays: runes ^ {combat.sprayExp}. Rock: runes ^ {combat.rockExp}. The rest: + {combat.formScaling} each.'],
    ['Held spells', '× {combat.channelRate}. The Lightning arc has its own power and interval.'],
  ],
  Statuses: [
    ['Burn', 'A hit adds {status.burnShareFire} × its Fire damage, up to {status.burnCap}, dealt over {status.burn} s.'],
    ['Soak and chill', 'Fill by rune, not by damage. Targets with more HP need more.'],
    ['Freeze', 'A wet target freezes from {status.freezeMin} chill, for {status.freezeShort} to {status.freeze} s.'],
    ['Stun and knockdown', 'A chance per hit. More runes, stronger hits and smaller targets raise it.'],
  ],
  'Concentration & Bindings': [['Concentration', 'Pays for barriers, wards and Blink. {casting.concMax} max, + {casting.concRegen} a second.'], ['Bindings', 'Each weapon, guard, aura, device and stone or ice wall holds one, back {casting.bindCooldown} s after it ends.']],
  'Arcane on magic': [['Disruption', 'Arcane damage also counts against the magic a target holds: Concentration, weapon uses, aura time, device charges.']],
  'Weapons & guards': [['Strike', 'Physical damage + the elements\' × {arms.blowPayload}. Shorter recovery = more DPS, same damage per hit.'], ['Heavy', 'Full after {rhythm.chargeMax} s of holding; most jump in power at {arms.chargeStage2} s.'], ['Guards', 'Raising one parries for {arms.parry} s, then it only blocks.']],
};

/** A piece of a line: words, or a knob. `named`: shown by its name and value; otherwise the value alone, as the words around it say what it is. */
export type Piece = string | { id: string; named: boolean };
/** A line's text in pieces. A knob in a sum or product is named, and so is one written `{!id}`. */
export function piecesOf(text: string): Piece[] {
  const out: Piece[] = [], re = /\{(!?)([^}]+)\}/g;
  let at = 0;
  for (const m of text.matchAll(re)) {
    const before = text.slice(0, m.index), after = text.slice(m.index + m[0].length);
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push({ id: m[2], named: m[1] === '!' || /[×^÷]\s*$|\} \+ $/.test(before) || /^\)?\s*[×^÷]|^ \+ \{/.test(after) });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
