/**
 * How each spell, weapon, guard and enemy works, in the panel's own knobs: a few labelled lines at the head of its section
 * (tune-panel.ts), so a knob's own text (notes.ts) needn't explain the spell again.
 *
 * `{damage.fire}` stands for that knob: the panel shows its value now (with its name in a formula) and opens it on a click. Pure, and
 * tested with every subject of the catalogue: test/tune-notes.test.ts fails on a knob that is gone.
 */
import { ARCHETYPES, CASTING, findTunable, LIGHTS } from '@wizard-sim/sim';
import { spellSubject, type Subject } from './reach';

/** One line: what it is about, and how it is worked out. */
export type HowLine = readonly [label: string, text: string];
type Spell = Extract<Subject, { kind: 'spell' }>;

const GROW = 'Each extra rune adds {combat.formScaling} of that';

/** What a full hit with one rune of `e` deals. */
const base = (e: string): string => (e === 'steam' ? '({damage.water} + {damage.fire})' : `{damage.${e}}`);
/** The same for what isn't a cast spell (a weapon, a spell turned on yourself). */
const gear = (e: string): string => (e === 'steam' ? '({gear.water} + {gear.fire}) × {status.steamDamage}' : `{gear.${e}}`);

/** The status an element brings. */
const STATUS: Readonly<Record<string, HowLine>> = {
  fire: ['Burn', 'Each hit adds {status.burnShareFire} × its damage, dealt over {status.burn} s. A weaker hit makes it last longer, never burn slower.'],
  steam: ['Scald', 'Like Fire\'s burn, × {status.scaldShare}, but Water doesn\'t put it out. Cold does.'],
  water: ['Soak', '{status.soakPerRune} per Water rune × the spell\'s power, whatever the Water damage. Soaked targets can freeze and take more Lightning damage.'],
  cold: ['Chill', '{status.chillPerRune} per Cold rune × the spell\'s power, whatever the Cold damage. Slows, and freezes wet targets.'],
  ice: ['Chill', '{status.chillPerRune} × {status.iceChill} per Ice rune × the spell\'s power, whatever the Ice damage.'],
  lightning: ['Stun', 'Each hit rolls a chance set by {!status.shockRate}. Soaked targets take up to × {status.wetShockMult} damage.'],
  arcane: ['Disruption', '{disrupt.perRune} per Arcane rune × the spell\'s power, whatever else is in it: drains shields and wears down weapons, auras and devices.'],
  earth: ['Knockdown', 'Each hit rolls a chance set by {!status.knockRate}.'],
};
const status = (e: string): HowLine[] => (STATUS[e] ? [STATUS[e]] : []);
/** A ring's or a burst's number; a charged Arcane one's is its own. */
const close = (e: string, burst: boolean): string => (e === 'arcane' ? ` × {shapes.arcaneFull}${burst ? ' × {shapes.arcaneBurst}' : ''}` : burst ? ' × {shapes.burstPower}' : ' × {shapes.ringPower}');
const HELD: HowLine = ['Cost', 'Free for {rhythm.naturalChannel} s (let go sooner and the unused share comes back, all but {rhythm.channelLeast}), then {rhythm.upkeep} runes a second per rune.'];
/** Ice and Steam are two runes each. */
const held = (s: Spell): HowLine => ((s.els as readonly string[]).some((e) => e === 'ice' || e === 'steam') ? [HELD[0], `${HELD[1].slice(0, -1)}; Ice and Steam count twice.`] : HELD);
const CHARGED: HowLine = ['Charge', '{charge.fullSec} s × √runes. A tap hits at × {shapes.rockTap} and spends {charge.minShare} of the runes.'];
const ARCANE_CHARGED: HowLine = ['Charge', '{charge.arcaneSec} s × √runes. A tap hits at × {shapes.arcaneTap} instead of × {shapes.arcaneFull}, and spends {charge.minShare} of the runes.'];

const grows = (e: string): string => (e === 'steam' ? 'Each extra Steam adds a little more than the first' : GROW);
/** An element's one hit all round, or in a burst. */
const closeHit = (e: string, burst = false): HowLine => ['Damage', `${base(e)}${close(e, burst)}. ${grows(e)}.`];

function force(s: Spell): HowLine[] {
  const e = s.form, has = (x: string): boolean => (s.els as readonly string[]).includes(x);
  if (e === 'life') {
    if (has('earth')) return [['Healing', '{combat.healPerLife} per Life rune to everyone round the impact; 70% of that on a tap.'], ['Charge', '{charge.fullSec} s × √runes. A tap spends {charge.minShare} of the runes.']];
    if (has('ice')) return [['HPS', '{combat.healPerLife} per Life rune × {shapes.healStreamPower} × {combat.channelRate}, split over {shapes.streamRate} shards a second. Each extra Ice: + {combat.formScaling} as many shards, each healing the same.'], held(s)];
    if (has('lightning')) return [['Healing', 'Per zap: {combat.healPerLife} per Life rune × {shapes.chainHealPower}, every {shapes.arcInterval} s. Jumps heal 80%.'], held(s)];
    const spray = has('fire') || has('water') || has('cold') || has('steam');
    return [['HPS', `{combat.healPerLife} per Life rune × {combat.channelRate}${spray ? '. Everyone behind the nearest target gets {combat.sprayFalloff} of it.' : ' × {shapes.lifeBeamPower}.'}`], held(s)];
  }
  if (e === 'earth') {
    if (has('ice')) return [['Damage', '3 shards, each the whole rock\'s hit × {shapes.iceShardShare}.'], CHARGED, ...status('earth')];
    const lone = s.els.length === 1;
    const rock: HowLine[] = [['Damage', `{damage.earth} × {shapes.rockFull} at full charge. ${GROW}.`], CHARGED];
    rock.push(['Splash', lone ? 'Fully charged, {shapes.splashPower} of the hit to everyone close by. Only the target can be knocked down.' : '{shapes.splashPower} of the hit in the centre, of the other runes\' part in the second ring, only status in the outer ring. Only the target can be knocked down.']);
    return [...rock, ...status('earth')];
  }
  if (e === 'lightning') return [['Damage', 'Per zap: {damage.lightning} × {shapes.arcPower}, every {shapes.arcInterval} s. Jumps deal 80%. ' + GROW + '.'], held(s), ...status(e)];
  if (e === 'ice') return [['DPS', '{damage.ice} × {shapes.streamPower} × {combat.channelRate}, split over {shapes.streamRate} shards a second. ' + GROW + '.'], ['Pierce', 'A shard goes through its target to one more, for {shapes.icePierce} of the hit.'], held(s), ...status(e)];
  if (e === 'arcane') {
    const out: HowLine[] = [['DPS', '{damage.arcane} × {shapes.beamPower} × {combat.channelRate}. ' + GROW + '.']];
    if (has('lightning')) out.push(['Jump', 'Every {shapes.beamModEvery} s to a second target, for {shapes.beamModPower} of a full hit.']);
    return [...out, held(s), ...status(e)];
  }
  return [
    ['DPS', `${base(e)} × {shapes.sprayPower} × {combat.channelRate}. ${grows(e)}. Everyone behind the nearest target takes {combat.sprayFalloff} of it.`],
    held(s), ...status(e),
  ];
}

function area(s: Spell): HowLine[] {
  const e = s.form;
  if (e === 'life') return [['Healing', '{combat.healPerLife} per Life rune × {shapes.healRingPower}, once, you included.']];
  if (e === 'lightning') return [['Damage', `{damage.lightning} × {shapes.ringPower} to each enemy near you. ${GROW}.`], ...status(e)];
  const out: HowLine[] = [closeHit(e)];
  if (e === 'water') out.push(['Knockback', '{shapes.push} × {shapes.ringPower} per Water rune.']);
  if (e === 'arcane') out.push(ARCANE_CHARGED);
  return [...out, ...status(e)];
}

function place(s: Spell): HowLine[] {
  const e = s.form;
  switch (e) {
    case 'fire': return [['Damage', '{damage.fire} × {shapes.patchHit} as it lands. ' + GROW + '.'], ['Fire floor', 'Per Fire rune: {status.burnFloorTouch} burn on entering, then {status.burnFloorRate} a second; each extra rune adds {combat.formScaling} of that. Fire damage doesn\'t change it.'], ['Duration', '{surface.fire} s.']];
    case 'water': return [['Damage', 'Half of {damage.water} as it lands, none after. ' + GROW + '.'], ['Rain', 'Soaks fully for {shapes.rainLife} s, then leaves a puddle for {surface.water} s.']];
    case 'cold': return [['Damage', `Half of ${base(e)} as it lands, then a quarter of it every 0.5 s. ${grows(e)}.`], ['Duration', '{shapes.patchLife} s.'], ...status(e)];
    case 'steam': return [['Damage', 'None. The cloud only hides.'], ['Duration', '{shapes.patchLife} s, + {shapes.lingerPerRune} of that per extra rune.']];
    case 'ice': return [['Damage', '{damage.ice} × {shapes.caltropPerU} per unit walked in it. ' + GROW + '.'], ['Duration', '{shapes.caltropLife} s, + {shapes.lingerPerRune} of that per extra Ice.'], ...status(e)];
    case 'lightning': return [['Damage', `{damage.lightning} × {shapes.strikePower}. ${GROW}.`], ...status(e)];
    case 'arcane': return [['Damage', `{damage.arcane} × {shapes.blastPower}, after {shapes.delayedBlast} s. ${GROW}.`], ...status(e)];
    case 'earth': return [['Damage', `{damage.earth} × {shapes.blastPower}, after {shapes.delayedBlast} s. ${GROW}.`], ...status(e)];
    case 'life': return (s.els as readonly string[]).includes('lightning') && !(s.els as readonly string[]).includes('earth') && !(s.els as readonly string[]).includes('ice') ? [['Healing', '{combat.healPerLife} per Life rune × {shapes.healStrikePower}, once, you included. It then leaps to {shapes.arcJumps} hurt allies, + 1 per Lightning, within {shapes.arcJump} u each, for 80%.']] : [['Healing', '35% of {combat.healPerLife} per Life rune every 0.5 s for {shapes.springLife} s, to whoever stands in it.']];
    default: return [];
  }
}

function burst(s: Spell): HowLine[] {
  const e = s.form;
  const line = e === 'earth' || (e === 'life' && (s.els as readonly string[]).includes('earth'));
  const stretch: HowLine = ['Shape', line ? 'A line {shapes.imbueLineRange} u long, wherever you aim, and {shapes.imbueLinePerRune} u longer per extra rune.'
    : `Aimed further out its range grows up to × {shapes.imbueFarReach}${e === 'life' ? '' : ', at most {shapes.imbueReachMax} u'}, and it gets narrower.`];
  if (e === 'life') return line ? [['Healing', '{combat.healPerLife} per Life rune to everyone along the line.'], stretch] : [['Healing', '{combat.healPerLife} per Life rune × {shapes.palmPower}, once.'], stretch];
  if (e === 'lightning') return [['Damage', `{damage.lightning} × {shapes.burstPower} to the nearest {shapes.forkTargets} targets; each bolt jumps once for {damage.lightning} × {shapes.forkJump}. ${GROW}.`], stretch, ...status(e)];
  const out: HowLine[] = [closeHit(e, true)];
  if (e === 'arcane') out.push(ARCANE_CHARGED);
  return [...out, stretch, ...status(e)];
}

const DRAIN = '{casting.barrierBlow} Concentration per point of damage it takes';
function shield(s: Spell): HowLine[] {
  const els = s.els.filter((e) => e !== 'shield'), has = (x: string): boolean => (els as readonly string[]).includes(x);
  const ring = s.cast === 'area', pieces = ring ? '{structures.ringSegs}' : '{structures.arcSegs}';
  const thin = ring ? ' A ring spreads a quick wall\'s total over its pieces.' : '';
  if (s.cast === 'force') return [['Cost', CASTING.blinkPerU > 0 ? '{casting.blinkCost} Concentration up to {casting.blinkNear} u, + {casting.blinkPerU} per u beyond.' : '{casting.blinkCost} Concentration at any distance.']];
  if (s.cast === 'self') {
    const more: HowLine[] = has('life') ? [['Max health', '+ {structures.wardLife} of the normal max per Life rune. The cast heals {structures.wardLifeHeal} per Life rune, any healing fills the rest, going down ends it.']] : [];
    if (has('earth')) return [...more, ['HP', '{structures.armourHp}, + {structures.armourHpPerRune} per rune past the first, split over {structures.slabs} slabs.'], ['Block', 'Each hit wears one slab, which stops up to {structures.slabAllowance} × the HP it has left.'], ['Cost', has('life') ? 'A Binding, and {structures.idleDrain} × {structures.wardDrainMult} Concentration a second per Life rune.' : 'A Binding, no Concentration.'], ['Weakness', 'Hits with Arcane in them pass through, archers\' arrows too.']];
    const upkeep = `{structures.idleDrain} × {structures.wardDrainMult} Concentration a second${has('life') ? ' per Life rune' : ''}`;
    if (!els.length) return [['Block', '{structures.wardSoftens} of all damage and effects but Arcane.'], ['Cost', `${upkeep}, + {casting.wardGeneral} per point blocked. Cold and Water runes count as {casting.wardRune} damage.`]];
    if (els.every((e) => e === 'life')) return [...more, ['Cost', `${upkeep}.`]];
    return [...more, ['Block', has('arcane') ? '{structures.wardSoftens} of disruption, not Arcane damage. Two runes let through half as much as one, three a third.' : '{structures.wardSoftens} of its own elements, damage and effects. Two runes let through half as much as one, three a third. Physical hits pass.'], ['Cost', `${upkeep}, + {casting.wardSpecific} per point of its elements that gets through. Cold and Water runes count as {casting.wardRune} damage. {casting.wardClears} more if raising it dries, douses or thaws the wearer.`]];
  }
  if (has('earth')) {
    const out: HowLine[] = [['HP', '{structures.rockHp} per piece, + {structures.rockHpPerRune} per extra Earth. ' + `${pieces} pieces.` + thin], ['Duration', '{structures.rockLife} s, + {structures.rockLifePerEarth} s per extra Earth.'], ['Cost', 'A Binding, no Concentration.']];
    if (has('arcane')) out.push(['Burst', 'Stores up to {structures.chargePerArcane} magic damage per Arcane rune in each piece, and bursts for it when it breaks.']);
    if (has('life')) out.push(['Hedge', 'Regrows {structures.hedgeRegen} HP a second per Life rune. Fire hits deal × {structures.hedgeBurn}.']);
    return out;
  }
  if (has('ice')) return [['HP', '{structures.iceHp} per piece, + {structures.iceHpPerRune} per extra Ice. ' + `${pieces} pieces. Fire hits deal × {structures.iceMelt}.` + thin], ['Damage', '{damage.ice} × {structures.touchPower} every 0.5 s to whoever presses on it, and the piece loses {structures.iceStab} HP. ' + GROW + '.'], ['Duration', '{structures.iceLife} s, + {structures.iceLifePerRune} s per extra Ice.'], ['Cost', 'A Binding, no Concentration.']];
  const out: HowLine[] = [['Cost', `{casting.barrierLump} Concentration to raise, then {structures.idleDrain} a second for each of its ${pieces} pieces.`], ['Damage taken', `No HP of its own: ${DRAIN}.`]];
  if (has('life')) out.push(['Healing', 'Heals allies who touch it every 0.5 s.']);
  if (has('arcane')) out.push(['Coat', 'Its Arcane resists disruption and doesn\'t bite.']);
  if (els.some((e) => e !== 'life' && e !== 'arcane')) out.push(['Bite', 'Every 0.5 s, {structures.fieldBite} of a full hit to enemies on it. Uses {structures.coatBite} of its coat, which starts at {structures.coat}.' + thin]);
  return out;
}

/** The element a device's or a Blink's own spell leads with; undefined for Shield or Sigil alone. */
function lead(s: Spell): string | undefined {
  const els = s.els.filter((e) => e !== 'shield' && e !== 'sigil');
  return els.length ? spellSubject(els, s.cast === 'self' || s.cast === 'conjure' ? 'force' : s.cast)?.form : undefined;
}

const NAME: Readonly<Record<string, string>> = { fire: 'Fire', water: 'Water', cold: 'Cold', ice: 'Ice', steam: 'Steam', lightning: 'Lightning', arcane: 'Arcane', earth: 'Earth', life: 'Life' };
/** What multiplies every element's damage in a spell led by `e`, and what one such hit is. */
function powerOf(e: string, cast: Spell['cast'], els: readonly string[]): readonly [power: string, per: string] {
  if (cast === 'area') return [close(e, false), ''];
  if (cast === 'conjure') return [close(e, true), ''];
  if (cast === 'place') return e === 'ice' ? [' × {shapes.caltropPerU}', ' per unit walked'] : [e === 'earth' || e === 'arcane' ? ' × {shapes.blastPower}' : e === 'lightning' ? ' × {shapes.strikePower}' : ' × 0.5', ''];
  if (e === 'earth') return [` × {shapes.rockFull}${els.includes('ice') ? ' × {shapes.iceShardShare}' : ''}`, els.includes('ice') ? ' per shard' : ''];
  if (e === 'lightning') return [' × {shapes.arcPower}', ' per zap'];
  return [` × {shapes.${e === 'ice' ? 'streamPower' : e === 'arcane' ? 'beamPower' : 'sprayPower'}} × {combat.channelRate}`, ' a second'];
}
/** What each element brings besides damage when another leads. */
const BRINGS: Readonly<Record<string, string>> = {
  fire: 'Burns for {status.burnShareFire} × that.',
  water: 'Soaks and shoves.',
  cold: 'Chills, and freezes wet targets.',
  ice: 'Chills a little.',
  steam: 'Scalds.',
  lightning: 'Can stun, and hits soaked targets harder.',
  arcane: 'Disrupts magic.',
};
/** What each element lends a heal. Its resistance is the guard's of that element (the sim's guards.ts bless). */
const LENDS: Readonly<Record<string, readonly [does: string, resists: string]>> = {
  fire: ['Dries and thaws', 'fire and cold'],
  water: ['Puts out burning', 'fire'],
  cold: ['Puts out burning', 'cold'],
  ice: ['', 'cold'],
  steam: ['Puts out burning, dries and thaws', 'fire'],
  lightning: ['', 'lightning'],
  earth: ['', 'physical hits'],
};
/** A mixed spell's other elements, a line each. `tail`: what else multiplies the hit (a device's or a Blink's own power). */
function mixed(e: string, cast: Spell['cast'], all: readonly string[], tail = '', power?: string): HowLine[] {
  const rest = all.filter((x) => x !== e);
  if (!rest.length) return [];
  const out: HowLine[] = [['Lead', `${NAME[e]} sets the shape${e === 'life' ? ', and nothing here deals damage' : ''}. Life leads over Earth, then Ice, Arcane, Lightning, Steam.`]];
  if (e === 'life') return [...out, ...rest.map((x): HowLine => {
    const shoves = x === 'water' && cast === 'force' && rest.length === 1 ? ', and shoves enemies' : '';
    return [`+ ${NAME[x]}`, `${LENDS[x]?.[0] ? `${LENDS[x][0]}${shoves}. ` : ''}Each rune adds ${x === 'steam' ? '2 × ' : ''}{!arms.blessRate} × the heal's multiplier to the target's resistance, mostly to ${LENDS[x]?.[1]}, fading.`];
  })];
  const [own, per] = powerOf(e, cast, all), pow = (power ?? own) + tail;
  for (const x of rest) {
    // Steam holds a Fire and a Water itself: more of either grows on that element's curve
    if (e === 'steam') { out.push([`+ ${NAME[x]}`, `Counts together with the ${NAME[x]} in Steam: each rune adds about {combat.formScaling} of one.`]); continue; }
    let does = BRINGS[x] ?? '';
    // Water shoves only as the leading shape element (the rules' leadShape), and frozen into Ice it doesn't soak
    if (x === 'water') {
      const over = ['arcane', 'ice', 'cold'].find((y) => rest.includes(y)), iced = all.includes('ice');
      if (e === 'ice' && cast === 'place') does = 'Also rains on the spot.';
      else if (iced || over) does = `${iced ? 'Puts out burning, but doesn\'t soak.' : 'Soaks.'}${over ? ` Shoves only with more Water than ${NAME[over]}.` : ' Shoves.'}`;
    }
    if (e === 'ice' && x === 'cold' && cast === 'place') does = 'Also lays a freezing fog: a quarter of {damage.cold} every 0.5 s for {shapes.patchLife} s.';
    if (e === 'ice' && cast === 'force' && x === 'arcane') does += ' Each shard bursts for 40% within {shapes.burstRadius} u.';
    if (e === 'ice' && cast === 'force' && x === 'lightning') does += rest.includes('arcane') ? ' Shards jump instead of bursting only with more Lightning than Arcane.' : ' Each shard jumps to a second target for 40%.';
    out.push([`+ ${NAME[x]}`, `${pow ? base(x) : base(x).replace('{', '{!')}${pow} ${per} for each ${NAME[x]} rune. ${does}`]);
  }
  return out;
}

const AURAS: Readonly<Record<string, string>> = {
  fire: `{damage.fire} × (1 + {status.burnShareFire}) × {structures.auraPower} every 0.5 s, all of it burn. ${GROW}.`,
  water: 'Soaks enemies by {status.soakPerRune} a second per Water rune, and puts out burning allies.',
  cold: 'Chills enemies at a fixed rate per Cold rune. Chill per rune doesn\'t change it.',
  ice: `{damage.ice} × {structures.auraPower} every 0.5 s. ${GROW}.`,
  steam: `({damage.water} + {damage.fire}) × {structures.auraPower} every 0.5 s, and scalds. ${GROW}. Hides you.`,
  lightning: `{damage.lightning} × {structures.shockAura} every 0.5 s, to one target. ${GROW}.`,
  earth: 'Shoves enemies you walk into.',
  life: 'Heals you {structures.regenAura} every 0.5 s per Life rune.',
  arcane: 'Rune regen × {opening.regen}. {opening.share} of every hit, from before any ward, also lands on whoever cast it. It holds within {opening.range} u of them.',
};
function sigil(s: Spell): HowLine[] {
  const els = s.els.filter((x) => x !== 'sigil'), e = lead(s);
  if (s.cast === 'self') return [...(e ? els.map((x): HowLine => ['Effect', AURAS[x] ?? '']) : [['Effect', 'Walking, casting and recovering × {structures.hasteMult}.'] as const]), ['Duration', '{structures.auraTime} s.']];
  if (s.cast === 'area') {
    if (!e) return [['Effect', '{structures.motes} motes. Each spell you cast uses one and refunds {structures.moteRefund} of a rune.']];
    const split = `split over ${els.includes('steam') || els.includes('ice') ? 'the orbitals' : 'one orbital per element rune'}. Each hits once`;
    if (e === 'life') return [['Healing', `{combat.healPerLife} per Life rune × {structures.orbitPower}, ${split}.`]];
    return [['Damage', `${base(e)} × {structures.orbPower} × {structures.orbitPower}, ${split}. ${grows(e)}.`], ...status(e), ...mixed(e, 'area', els, ' × {structures.orbitPower}', ' × {structures.orbPower}')];
  }
  if (!e && s.cast === 'force') return [['Kept', `${LIGHTS.each} at a time. Another puts out your oldest.`]];
  if (!e) return [['Effect', 'Snares whoever steps on it for {structures.snareTime} s.']];
  if (s.cast === 'force') return [
    ['Fire rate', 'Your turrets spend at most {structures.turretShare} of your {!runes.regen}. A shot costs {structures.turretShotCost} of the spell\'s runes.'],
    ['Shots', e === 'earth' || (e === 'life' && els.includes('earth')) ? 'Uncharged, as a tap.' : 'Holds the spell for {rhythm.naturalChannel} s, then rests. Its DPS below is while it fires.'],
  ];
  // what lingers keeps its own strength
  const power = `${e === 'ice' || (e === 'life' && !els.includes('lightning')) ? '' : ' Each hits at × {structures.glyphPower}.'}${e === 'lightning' || e === 'arcane' || e === 'earth' ? '' : ' What it leaves behind lasts × {structures.glyphLasts}.'}`;
  return [['Glyph', `Casts the spell below {structures.glyphCharges} times, {structures.glyphRearm} s apart at the least, whatever its runes.${power}`], ...(els.includes('arcane') ? [['Trigger', els.length > 1 ? 'Led by Arcane, only targets holding magic set it off, or anybody while {structures.glyphWake} is above 0.' : 'Only targets holding magic set it off.'] as const] : [])];
}

const hurts = (els: readonly string[]): HowLine[] => (els.length ? [['Damage', `Hits you for 60% of ${els.map((e) => gear(e).replace(/^\{/, '{!')).join(' + ')}.`]] : []);
function self(s: Spell): HowLine[] {
  const els = s.els as readonly string[];
  if (els.includes('life')) return [['Healing', '{combat.healPerLife} per Life rune × 1.5.'], ...(els.length > 1 ? [['Resistance', '{arms.blessRate} × 1.5 per rune of each other element, fading.'] as const] : [])];
  if (els.includes('arcane')) return [['Strips', '{dispel.perRune} magic per Arcane rune. No damage from the Arcane.'], ...hurts(els.filter((e) => e !== 'arcane'))];
  return hurts(els);
}

/** The spell a device or an elemental Blink casts by itself, under its own line. */
const CASTS: Readonly<Record<string, (s: Spell) => HowLine[]>> = { 'sigil/force': force, 'sigil/place': place, 'shield/force': area };
function under(s: Spell): HowLine[] {
  const of = CASTS[`${s.form}/${s.cast}`], els = s.els.filter((e) => e !== 'shield' && e !== 'sigil');
  if (!of || !els.length) return [];
  const lines = of({ ...s, form: lead(s)!, els }).filter(([l]) => l !== 'Cost' && l !== 'Charge').map(([l, t]): HowLine => [l, s.form === 'sigil' && s.cast === 'force' ? t.replace(/ Jumps (deal|heal) 80%\./, ' Turrets never jump.') : t]);
  if (s.form !== 'shield') return [...lines, ...mixed(lead(s)!, s.cast, els)];
  // the ring's sum ends at its first stop, comma or "to each"
  const charge: HowLine[] = CASTING.blinkCharge > 0 ? [['Charge', 'Goes off where you land. Past {casting.blinkChargeNear} u the × {structures.partingPower} grows, to × {casting.blinkCharge} at {casting.blinkChargeFar} u.']] : [];
  if (CASTING.blinkBack > 0) charge.push(['Pays back', '{casting.blinkBack} Concentration per enemy hit, up to what the Blink cost.']);
  if (CASTING.blinkLock > 0) charge.push(['Lock', 'No other Blink for {casting.blinkLock} s per enemy hit, {casting.blinkLockMax} s at most.']);
  if (CASTING.blinkLock > 0 && CASTING.blinkLockPace < 1) charge.push(['Slow', 'You walk at {casting.blinkLockPace} × your speed while the lock lasts, Haste or not.']);
  return [...lines.map(([l, t]): HowLine => (l === 'Damage' || l === 'Healing' ? [`Ring ${l.toLowerCase()}`, t.replace(/(?=[.,] | to each )/, ' × {structures.partingPower}')] : [l, t])), ...mixed(lead(s)!, 'area', els, ' × {structures.partingPower}'), ...charge];
}

function spellHow(s: Spell): HowLine[] {
  if (s.form === 'shield') return [...shield(s), ...under(s)];
  if (s.form === 'sigil') return [...sigil(s), ...under(s)];
  const own = s.cast === 'self' ? self(s) : s.cast === 'force' ? force(s) : s.cast === 'area' ? area(s) : s.cast === 'place' ? place(s) : burst(s);
  return s.cast === 'self' || !own.length ? own : [...own, ...mixed(s.form, s.cast, s.els)];
}

// ---- weapons, guards, enemies ----

const blow = (id: string): HowLine => ['Strike', `{arms.blowDmg.${id}} + {gear.${id}} × {arms.blowPayload}, every {arms.strikeRecovery.${id}} s.`];
const SWEEP: HowLine = ['Sweep', 'All round you, × {arms.sweepScale} of a Strike.'];
const RUNES: HowLine = ['More runes', 'Each extra rune of the main element counts as {arms.deepRune} in damage, other elements\' as {arms.wideShare}.'];
const wave = (id: string): HowLine => ['Heavy', `A rolling wave: {gear.${id}} × {arms.waveScale} at full charge, 60% uncharged.`];
const WEAPON_HOW: Readonly<Record<string, readonly HowLine[]>> = {
  staff: [['Strike', '{arms.blowDmg.staff}, every {arms.strikeRecovery.staff} s.'], ['Heavy', '× {arms.heavyScale} of a Strike at full charge, 60% uncharged.'], SWEEP],
  blade: [['Strike', '{arms.blowDmg.blade}, every {arms.strikeRecovery.blade} s.'], ['Heavy', '× {arms.bladeHeavy} of a Strike at full charge, 60% uncharged.'], SWEEP],
  water: [blow('water'), wave('water'), SWEEP, RUNES],
  fire: [blow('fire'), wave('fire'), SWEEP, RUNES],
  earth: [blow('earth'), wave('earth'), SWEEP, RUNES],
  lightning: [blow('lightning'), ['Heavy', '80% of {gear.lightning} × {arms.heavyScale} at full charge, then {arms.lashJumps} jumps at 75%.'], SWEEP, RUNES],
  cold: [blow('cold'), ['Heavy', 'A dash: {gear.cold} × {arms.heavyScale} at full charge.'], ['Special', 'A javelin that deals {!gear.cold}, pins for {arms.pin} s and leaves ice.'], RUNES],
  life: [['Strike', 'Heals {combat.healPerLife} × {arms.blowPayload}, every {arms.strikeRecovery.life} s.'], ['Heavy', 'Healing link: {arms.linkHeal} HPS to one ally.'], ['Special', 'Mend: {arms.auraHeal} HPS to each ally near you.']],
  arcane: [['Strike', 'A bolt: {gear.arcane} × {arms.boltScale}, every {arms.strikeRecovery.arcane} s.'], ['Heavy', '{gear.arcane} × {arms.chargedBolt} at full charge. Pierces.'], ['Special', 'Siphon: strips {siphon.perSec} magic a second and gives you runes.'], RUNES],
  ice: [['Strike', 'An icicle: {gear.ice} × {arms.arrowScale}, every {arms.strikeRecovery.ice} s.'], ['Heavy', '{gear.ice} × {arms.lanceScale} at full draw. Pierces.'], ['Special', 'Hail: {gear.ice} × {arms.hailScale} in all, over {arms.hailFall} s.'], RUNES],
};

const MORE: HowLine = ['More runes', 'Each adds {arms.runeSize} of its HP and Retreat distance.'];
const GUARD_HOW: Readonly<Record<string, readonly HowLine[]>> = {
  mirror: [['Block', 'Stops shots from the front.'], ['Carried', 'Stops {guardStops.mirror.physical} of blows and shots on its own.'], ['Parry', 'Within {arms.parryMirror} s: sends shots back and stops melee.'], ['Retreat', '{arms.backstep} u.']],
  bulwark: [['Block', '{arms.hp.bulwark} HP, melee included.'], ['Carried', 'Stops {guardStops.bulwark.physical} of blows and shots on its own.'], ['Parry', 'Within {arms.parry} s: stops the hit and floors attackers within {arms.bashRange} u.'], ['Retreat', '{arms.shoveStep} u, stunning enemies for {arms.shoveStun} s.'], MORE],
  ember: [['Block', '{arms.hp.ember} HP, shots only.'], ['Carried', 'Stops {guardStops.ember.fire} of Fire and {guardStops.ember.cold} of Cold, raised or not.'], ['Passive', 'Melee attackers take {status.burnContact} burn.'], ['Parry', 'Within {arms.parry} s: stops the hit, with flames that hit like one Fire rune.'], ['Retreat', '{arms.flameStep} u, leaving fire for {arms.flameLine} s.'], MORE],
  rime: [['Block', '{arms.hp.rime} HP, shots only. Chills melee attackers by {arms.rimeChill}.'], ['Carried', 'Stops {guardStops.rime.cold} of Cold and {guardStops.rime.physical} of blows and shots on its own. Weak to Fire ({guardStops.rime.fire}).'], ['Parry', 'Within {arms.parry} s: stops the hit and freezes a melee attacker for {arms.rimeFreeze} s.'], ['Retreat', 'An ice slide of {arms.iceSlide} u.'], MORE],
  spark: [['Block', '{arms.hp.spark} HP, shots only, worn × {arms.sparkBlock} as fast.'], ['Carried', 'Stops {guardStops.spark.lightning} of Lightning, raised or not. Weak to blows and shots ({guardStops.spark.physical}).'], ['Parry', 'Within {arms.parry} s: stops the hit and zaps {arms.dischargeJumps} enemies for {gear.lightning} × {arms.dischargePower}.'], ['Retreat', 'A {arms.blink} u blink, leaving a spark for {arms.spark} s.'], MORE],
  tide: [['Block', '{arms.hp.tide} HP, shots only. Shoves melee attackers.'], ['Carried', 'Stops {guardStops.tide.fire} of Fire, raised or not. Weak to Cold ({guardStops.tide.cold}) and Lightning ({guardStops.tide.lightning}).'], ['Parry', 'Within {arms.parry} s: stops the hit, with a wave that shoves everyone in front.'], ['Retreat', '{arms.surge} u, with a wave.'], MORE],
  prism: [['Block', '{arms.hp.prism} HP: shots, beams and sprays, and {arms.prismBlock} of Arcane from any side.'], ['Carried', 'Stops {guardStops.prism.arcane} of Arcane, raised or not.'], ['Parry', 'Within {arms.parry} s: sends shots, beams and sprays back, and stops melee.'], ['Lance', 'Lowering it with {arms.lanceMin} or more stored deals {arms.lanceBase} + what is stored, up to {arms.chargeMax}. Melee hits on it add to the store.'], ['Retreat', '{arms.phase} u, passing through bodies.'], MORE],
  leaf: [['Block', '{arms.hp.leaf} HP, shots only. Heals nearby allies {arms.leafBlockHeal} HPS.'], ['Carried', 'Stops {guardStops.leaf.arcane} of Arcane, raised or not. Weak to Fire ({guardStops.leaf.fire}).'], ['Passive', 'Heals you {arms.regrowth} HPS.'], ['Parry', 'Within {arms.parry} s: stops the hit and heals {arms.leafParryHeal}.'], ['Retreat', '{arms.seedStep} u, healing {arms.seedHeal} where you land.'], MORE],
  spike: [['Block', '{arms.hp.spike} HP, melee included.'], ['Carried', 'Stops {guardStops.spike.cold} of Cold and {guardStops.spike.physical} of blows and shots on its own. Weak to Fire ({guardStops.spike.fire}).'], ['Passive', 'Melee attackers take {gear.ice} × {arms.spikeTouch}, + {gear.ice} × {arms.spikeStab} when blocked.'], ['Parry', 'Within {arms.parry} s: stops the hit, with a burst of {gear.ice} × {arms.spikeBurstScale}, and caltrops.'], ['Retreat', '{arms.spikeStep} u, leaving caltrops.'], MORE],
};

function enemyHow(id: string): HowLine[] {
  const k = (key: string): string => `enemy.${id}.${key}`;
  if (!['damage', 'windup', 'cooldown'].every((x) => findTunable(k(x))) || !findTunable(k('damage'))!.def) return [];
  const burns = ARCHETYPES.find((a) => a.id === id)?.hitBurn;
  const every = `every {${k('windup')}} + {${k('cooldown')}} s`;
  if (id === 'caster') return [['Attack', `An arrow for {${k('damage')}} × {gear.arcane} ÷ 14, every {${k('windup')}} + {${k('cooldown')}} + 0.4 s. Chill stretches the first two.`]];
  if (id === 'grabber') return [['Attack', `Grabs you, holds for {${k('grab.hold')}} s, then throws you for {${k('damage')}}.`]];
  return [['Attack', `{${k('damage')}} damage${burns ? ` and ${burns[0]} burn` : ''}, ${every}. Chill stretches both.`]];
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
  Runes: [['Regen', '{runes.regen} runes a second in total ({campaign.openingRegen} in the opening), split between the pools that aren\'t full. An empty pool takes {runes.emptyShare} shares.'], ['Queued runes', 'Come back before you cast them only in a fight: for {runes.fightFor} s after you and an enemy last hit each other.']],
  'Cast rhythm': [['Cast time', '{rhythm.windup} + {rhythm.windupPerRune} per rune, then {rhythm.recovery} s before the next.'], ['Held spells', 'Free for {rhythm.naturalChannel} s (let go sooner and the unused share comes back, all but {rhythm.channelLeast}), then {rhythm.upkeep} runes a second per rune; Ice and Steam count twice.'], ['Charged casts', '{charge.fullSec} s × √runes to fill a rock, {charge.arcaneSec} s for an Arcane ring or burst.']],
  'Damage & healing': [
    ['Full hit', 'What a spell\'s runes deal at base strength. Every spell multiplies it by its own power; held spells deal it per second.'],
    ['Extra runes', 'More of the lead element: + {combat.formScaling} each. A mixed-in element: a whole rune each.'],
    ['Held spells', '× {combat.channelRate}. The Lightning arc has its own power and interval.'],
  ],
  'Friendly fire': [
    ['Who', 'Wizards and allied soldiers hitting each other. What you do to yourself is not friendly fire.'],
    ['In the way', 'With {friendly.through} at 1, shots and beams go through friends while the other knobs here are 0.'],
    ['Always the same', 'Healing, Fire thawing a friend, Water putting one out. So is the ground anyone can stand in: fire, ice, puddles and rain.'],
    ['Barriers', "A friend's hits on your barriers are not changed."],
  ],
  'Playing together': [
    ['Who comes', 'With {party.crowd} at 0.5, a stop where eight enemies wait for one wizard has four more for each friend. Easy fights and lost ones still make the next ones bigger and smaller.'],
    ['Sturdier', 'With {party.health} above 0 the big ones and the leaders have that much more health for each friend.'],
    ['Not changed', 'Their damage, the health of the small ones, the shadow town, chiefs and other fights with a number of their own for a friend, and Survive.'],
  ],
  'Tide stone': [
    ['What it is', 'A thing to try: turned on, you deal {tide.harm} × your damage to enemies, and your Water and Cold control them {tide.more} × as much. Every wizard has one while it is in the game, and chooses alone.'],
    ['Not changed', 'Wards, healing, Lightning\'s stuns, Earth\'s knockdowns, Arcane against magic, and what you do to friends or yourself.'],
  ],
  Statuses: [
    ['Burn', 'A hit adds {status.burnShareFire} × its Fire damage, dealt over {status.burn} s. A weaker hit makes it last longer, never burn slower.'],
    ['Soak and chill', 'Fill by rune, not by damage. Targets with more HP need more. An enemy holds up to {status.chillMax} × a full chill: what is over full only makes it last longer.'],
    ['Freeze', 'A wet target freezes from {status.freezeMin} chill, for {status.freezeShort} to {status.freeze} s, a wizard for {status.freezeOwnShort} to {status.freezeOwn} s. Each second frozen shortens the next freeze.'],
    ['Stun and knockdown', 'A chance per hit. More runes, stronger hits and smaller targets raise it.'],
  ],
  'Concentration & Bindings': [['Concentration', 'Pays for barriers, wards and Blink. {casting.concMax} max, + {casting.concRegen} a second, {casting.concQuiet} out of combat.'], ['Bindings', 'Each weapon, guard, aura, device and stone or ice wall holds one, back {casting.bindCooldown} s after it ends.']],
  'Arcane on magic': [['Disruption', 'Arcane damage also counts against the magic a target holds: Concentration, weapon uses, aura time, device charges.']],
  'Weapons & guards': [['Strike', 'Physical damage + the elements\' × {arms.blowPayload}. Shorter recovery = more DPS, same damage per hit.'], ['Heavy', 'Full after {rhythm.chargeMax} s of holding; most jump in power at {arms.chargeStage2} s.'], ['Guards', 'Raising one parries for {arms.parry} s, which stops any hit from the front; then it only blocks.']],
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
