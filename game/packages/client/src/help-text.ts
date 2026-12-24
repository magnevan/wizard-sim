/**
 * What the help panel (F1) says about each spell: one sentence that tells you what the cast is for, then what is worth
 * knowing before you use it, then what each added element does. The Spell Atlas has the long version (rules-d.js); this is
 * written for a glance in a lull, so it is its own text and not a cut of the Atlas's.
 * How to write it: docs/presentation/game-text.md. why: design/2026-12-24-help-panel-in-plain-words
 */
import { rules, type Cast, type Element, type SpellDescriptor } from '@wizard-sim/rules';
import { CASTING, OPENING, RHYTHM, SHAPES, STRUCT, SURFACE } from '@wizard-sim/sim';

/** What one added element does to the spell. */
export interface Add { el: Element; text: string }
export interface SpellText {
  /** In place of the rules' name, where that one misleads. */
  title?: string;
  /** One sentence: what happens, and to whom. It stands alone in the row. */
  line: string;
  /** What else is worth knowing, shown for the chosen row. */
  more: string;
  adds: Add[];
  /** The cast hurts whoever casts it. */
  hurts?: boolean;
}

const name = (e: Element): string => rules.ELEMENTS[e].name;
const low = (e: Element): string => name(e).toLowerCase();
const share = (k: number): string => (k === 0.75 ? 'three quarters' : k === 0.5 ? 'half' : k === 0.25 ? 'a quarter' : `${Math.round(k * 100)}%`);
const times = (n: number): string => ['', 'once', 'twice', 'three times', 'four times'][n] ?? `${n} times`;
const S = (n: number): string => `${n} seconds`;

type Say = readonly [line: string, more?: string];
const WET = 'Wet targets freeze under Cold and take more from Lightning.';
const AIM_FAR = 'Aim further away for a longer, narrower blast.';
const FRIENDS = 'It heals enemies too.';
const HOLD = `Free for the first ${S(RHYTHM.naturalChannel)}, then it uses up runes for as long as you hold.`;
const CHARGE = 'Letting go early is weaker, and gives back the runes you didn\'t charge.';

/** The plain elements, by cast. (Self is SELF.) */
const PLAIN: Partial<Record<Element, Record<'force' | 'area' | 'place' | 'conjure', Say>>> = {
  water: {
    force: ['Sprays water that soaks enemies and pushes them back.', `Puts out fires. ${WET}`],
    area: ['A splash all around you that soaks everyone and throws them back.', WET],
    place: [`Rain falls at the cursor for ${S(SHAPES.rainLife)} and soaks everyone under it.`, `Puts out fires. ${WET}`],
    conjure: ['A short blast of water that soaks everyone in front of you.', AIM_FAR],
  },
  fire: {
    force: ['Sprays fire that sets everyone in it alight.', 'They keep burning after you stop. Fire dries the wet and thaws the frozen.'],
    area: ['A ring of fire bursts out and sets everyone around you alight.', 'Good when you are surrounded.'],
    place: [`Sets the ground at the cursor on fire for ${S(SURFACE.fire)}.`, 'It burns anyone who stands in it, you included.'],
    conjure: ['A short blast of fire that sets everyone in front of you alight.', AIM_FAR],
  },
  cold: {
    force: ['Sprays frost that slows enemies more the longer it hits them.', 'Wet enemies freeze solid.'],
    area: ['A ring of frost bursts out and slows everyone around you a lot.', 'Wet enemies freeze solid.'],
    place: [`Freezing fog at the cursor slows whoever stands in it for ${S(SHAPES.patchLife)}.`, 'It turns puddles under it to ice, and wet enemies freeze solid.'],
    conjure: ['A short blast of frost that slows everyone in front of you.', `Wet enemies freeze solid. ${AIM_FAR}`],
  },
  lightning: {
    force: ['Lightning that hits one target and jumps on to others nearby.', 'It can stun. Wet targets take more damage, and it jumps to them first. It doesn\'t pass walls.'],
    area: ['Lightning strikes everyone around you.', 'It can stun, and hits wet targets harder.'],
    place: ['A bolt strikes at the cursor.', 'It can stun. On water it hits everyone standing in the same puddle.'],
    conjure: ['Forks to the three nearest targets in front of you, and jumps once from each.', `It can stun, and hits wet targets harder. ${AIM_FAR}`],
  },
  arcane: {
    force: ['A steady beam that reaches right across the screen.', 'It is the best spell for wearing down shields and other magic.'],
    area: ['Hold to charge, then let go for a blast all around you.', `It weakens shields and other magic. ${CHARGE}`],
    place: ['An explosion at the cursor, after a short delay.', 'It weakens shields and other magic.'],
    conjure: ['Hold to charge, then let go for a blast in front of you.', `It weakens shields and other magic. ${CHARGE} ${AIM_FAR}`],
  },
  earth: {
    force: ['Hold to charge, then let go to throw a rock that hits hard.', `It often knocks people down, and shatters the frozen for extra damage. ${CHARGE}`],
    area: ['A shockwave that hurts everyone around you and usually knocks them down.', 'It shatters the frozen for extra damage.'],
    place: ['The ground at the cursor erupts after a short delay.', 'It often knocks people down, and shatters the frozen for extra damage.'],
    conjure: ['A tremor runs along the ground in a straight line in front of you.', 'It often knocks people down. Aim further away and it runs further.'],
  },
  ice: {
    force: ['Hold to pour sharp ice at the cursor, even from far away.', 'More Ice fires faster. It shatters the frozen for extra damage.'],
    area: ['A ring of ice spikes stabs everyone around you.', 'It slows them a little and freezes the wet.'],
    place: [`Covers the ground at the cursor in ice spikes for ${S(SHAPES.caltropLife)}.`, 'They stab whoever walks through them, with every step. Standing still is safe.'],
    conjure: ['A short blast of ice that stabs everyone in front of you.', `It slows them a little and freezes the wet. ${AIM_FAR}`],
  },
  steam: {
    force: ['Sprays steam that scalds everyone in it.', 'Scalding is a burn, but steam doesn\'t soak anyone.'],
    area: ['A ring of steam bursts out and scalds everyone around you.', 'To hide in steam, place it instead.'],
    place: [`A cloud that hides everyone inside it for ${S(SHAPES.patchLife)}.`, 'Enemies outside can\'t aim at you, only at where they last saw you. It hurts nobody.'],
    conjure: ['A short blast of steam that scalds everyone in front of you.', AIM_FAR],
  },
};

/** What an element does to whoever a spell hits, when it is added to another. */
const HIT: Record<Element, string> = {
  water: 'Soaks. Wet targets freeze under Cold and take more from Lightning.',
  fire: 'Sets them alight.',
  cold: 'Slows them, and freezes them if they were already wet.',
  lightning: 'Shocks, which can stun for a moment.',
  arcane: 'Weakens shields and other magic on them.',
  earth: 'Hits harder and often knocks down.',
  ice: 'Stabs, and slows them a little.',
  steam: 'Scalds them.',
  life: 'Heals them.', shield: '', sigil: '',
};
/** How the leading added element changes a Force spell (rules-d.js SHAPE). */
const BEND: Partial<Record<Element, string>> = {
  water: 'It also pushes them back.', lightning: 'It also jumps on to someone nearby.',
  arcane: 'It also explodes where it lands.',
};
/** The two that only change a thrown rock (sim effects.ts, case 'missile'). */
const BEND_ROCK: Partial<Record<Element, string>> = { cold: 'It bursts into frost where it lands.', ice: 'It flies as three ice shards.' };

/** Life with another element: the other shapes the heal. */
const HEAL: Record<'force' | 'area' | 'place' | 'conjure', Partial<Record<Element | 'plain', Say>>> = {
  force: {
    plain: ['A beam that heals whoever it touches, for as long as you hold.', `${FRIENDS} ${HOLD}`],
    lightning: ['A heal that jumps from one hurt friend to the next.'],
    ice: ['Hold to pour healing shards at the cursor, even from far away.', `More Ice sends more of them. ${FRIENDS}`],
    cold: ['A cool mist that heals everyone in front of you.', `Puts out burning friends. ${FRIENDS}`],
    water: ['A healing spray that also pushes enemies back.', `Puts out burning friends. ${FRIENDS}`],
    earth: ['Hold to charge, then let go to throw a stone that heals everyone where it lands.', `It flies over walls. ${FRIENDS}`],
    steam: ['A warm mist that heals everyone in front of you.', FRIENDS],
    fire: ['A warm light that heals everyone in front of you.', `It dries the wet and thaws the frozen. ${FRIENDS}`],
  },
  area: { plain: ['Heals you and everyone around you.', FRIENDS] },
  place: {
    plain: [`A healing circle at the cursor that lasts ${S(SHAPES.springLife)}.`, `It heals whoever stands in it. More Life heals more and makes it wider. ${FRIENDS}`],
    lightning: ['A bolt heals whoever is at the cursor, then jumps on to hurt friends.', 'Each extra Lightning adds a jump.'],
  },
  conjure: {
    plain: ['A quick burst of healing in front of you.', `It doesn't heal you. Aim further away for a longer, narrower burst. ${FRIENDS}`],
    earth: ['Healing runs along the ground in a straight line in front of you.', `Aim further away and it runs further. ${FRIENDS}`],
  },
};
/** What a heal with this element protects against for a few seconds (rules-d.js LIFE_RESIST). */
const KEEPS: Partial<Record<Element, string>> = { earth: 'blows, and a little against fire and cold', fire: 'fire and cold', cold: 'cold, and a little against blows', ice: 'cold, and a little against blows', lightning: 'lightning', water: 'fire', steam: 'fire' };

/** An element cast on yourself with no Shield, Sigil or Life. */
const SELF: Partial<Record<Element, { line: string; more?: string; hurts?: true }>> = {
  water: { line: 'Puts out the fire on you, or soaks you if you weren\'t burning.', more: 'While wet you take more from Lightning and can be frozen.', hurts: true },
  cold: { line: 'Puts out the fire on you, but chills and slows you.', hurts: true },
  lightning: { line: 'You shock yourself.', hurts: true },
  arcane: { line: 'Removes the magic on you, good and bad.', more: 'That is wards, auras and Haste as well as anything enemies put on you. More Arcane removes more. It doesn\'t dry you or put out fire.' },
  steam: { line: 'You scald yourself.', more: 'To hide in steam, place it on the ground instead.', hurts: true },
  earth: { line: 'You hit yourself with a rock.', hurts: true },
  fire: { line: 'You set yourself alight. It does dry you off.', hurts: true },
  ice: { line: 'You stab yourself with ice.', more: 'It puts out fire, but freezes you solid if you are wet.', hurts: true },
};

/** The auras: Sigil and an element on yourself. */
const AURA: Partial<Record<Element, Say>> = {
  fire: ['Burns enemies who come close to you.', 'It also burns friends standing right beside you.'],
  cold: ['Chills and slows enemies who come close to you.', 'Wet ones freeze solid.'],
  water: ['Soaks enemies who come close to you.', `Puts out burning friends. ${WET}`],
  life: ['Your health slowly comes back.', 'It heals only whoever wears it.'],
  earth: ['You shove enemies aside as you walk into them.'],
  lightning: ['Lightning keeps striking the nearest enemy.', 'It goes for wet ones first. It also strikes a friend standing right beside you.'],
  arcane: [`Your runes come back ${share(OPENING.regen - 1)} again as fast, but hits cost you more.`, `Every hit takes ${share(OPENING.share)} of its damage from you on top, and no ward stops that part. On a friend, they get the runes and you pay the extra.`],
  steam: ['Steam around you scalds enemies who come close and hides you.', 'Enemies further off can\'t aim at you.'],
  ice: ['Ice spikes stab enemies who come close to you.', 'They also stab friends standing right beside you, and freeze the wet.'],
};
/** What a Sigil device does to whoever sets it off, by its leading element: [turret, glyph]; the orbs' is ORB. */
const DOES: Partial<Record<Element, readonly [turret: string, glyph: string]>> = {
  water: ['soaks the nearest enemy and pushes them back', 'starts a rain shower'], fire: ['burns the nearest enemy', 'sets the ground alight'],
  cold: ['slows the nearest enemy', 'lets out freezing fog'], lightning: ['shocks the nearest enemy', 'calls down a lightning bolt'],
  arcane: ['fires a beam at the nearest enemy', 'explodes'], earth: ['throws rocks at the nearest enemy', 'erupts'],
  ice: ['fires ice shards at the nearest enemy', 'covers the ground in ice spikes'], steam: ['scalds the nearest enemy', 'lets out a cloud to hide in'],
  life: ['heals the nearest hurt friend, or you', 'starts a healing circle'],
};
const ORB: Partial<Record<Element, string>> = {
  water: 'soaks', fire: 'burns', cold: 'slows', lightning: 'shocks', arcane: 'blasts', earth: 'hits', ice: 'stabs', steam: 'scalds',
};
const FEEL: Partial<Record<Element, string>> = { water: 'soaked', fire: 'burned', cold: 'slowed', lightning: 'shocked', ice: 'stabbed', steam: 'scalded' };

const WEAPON: Partial<Record<Element | 'none', Say>> = {
  none: ['A plain sword.', 'It has no element. A Strike that hits nobody doesn\'t wear it down.'],
  earth: ['A slow, heavy hammer that often knocks down what it hits.', 'Its Heavy splits the ground in a line.'],
  arcane: ['A wand that shoots magic bolts.', 'Its Heavy is a charged bolt that goes through people. Its Special brings your runes back faster, or strips the magic off whoever you point at.'],
  life: ['Your hands heal whoever is in front of you.', 'Hold to keep healing the friend under the cursor. The Special heals every friend around you.'],
  lightning: ['A long whip that shocks.', 'Its Heavy jumps from the first target to up to three more.'],
  water: ['A long trident that shoves enemies away.', 'Its Heavy sends out a wave that shoves and soaks.'],
  fire: ['A sword that sets what it hits alight.', 'Its Heavy sends a wave of flame rolling forward.'],
  cold: ['A long spear that slows what it hits.', 'Its Heavy dashes forward and shatters the frozen. Its Special throws a copy of the spear.'],
  ice: ['A bow with very quick arrows of ice.', 'Its Heavy is one big arrow that goes through everyone in line. Its Special rains ice at the cursor, on friends too.'],
  steam: ['A long trident that scalds.', 'Its Heavy sends out a wave of steam.'],
};
const GUARD: Partial<Record<Element | 'none', Say>> = {
  none: ['A light shield you can hold up without slowing down.', 'It blocks a narrow arc. Parrying a shot sends it back.'],
  earth: ['A tower shield that blocks a wide arc.', 'A parry knocks the attacker down. Nothing pushes you back while you carry it, but you walk slower.'],
  fire: ['A shield that sets whoever hits you up close alight.', 'A parry sends out a burst of flame. You can\'t be chilled, frozen or set alight while you carry it.'],
  cold: ['A shield that chills whoever hits it up close.', 'A parry freezes them.'],
  ice: ['A shield that stabs whoever hits it up close.', 'A parry sends out spikes and leaves more on the ground.'],
  lightning: ['The weakest block, but its parry shocks every enemy near you.', 'Its Retreat is a short teleport.'],
  water: ['A shield that shoves and soaks whoever hits it up close.', 'A parry sends out a wave. You can\'t burn while you carry it.'],
  arcane: ['The only shield that also blocks beams and sprays.', 'It stores the force of what it blocks. Lower it to fire that back.'],
  life: ['Heals the friends around you while you hold it up.', 'A parry heals them a lot. You heal slowly while you carry it.'],
  steam: ['A shield that shoves whoever hits it up close.', 'A parry sends out a wave that soaks. You can\'t burn while you carry it.'],
};
/** What the ring a blink leaves behind is (the elements' own ring). */
const LEFT: Partial<Record<Element, string>> = {
  water: 'a splash', fire: 'a ring of fire', cold: 'a ring of frost', lightning: 'a burst of lightning', arcane: 'an explosion', earth: 'an earthquake', ice: 'a ring of ice spikes', steam: 'a burst of steam',
};

/** A Leaf aegis has no coat to bite with (guards.ts coatOf), only what the Ember's and the Spike's own passives do. */
const LEAF_BITE: Partial<Record<Element, string>> = { fire: 'Whoever hits you up close catches fire. ', steam: 'Whoever hits you up close catches fire. ', ice: 'Whoever hits you up close is stabbed. ' };

/** Only the Bulwark and the Spike kite stop a melee blow outright (guards.ts guardMelee). */
export const blocksBlows = (lead: Element | null): boolean => lead === 'earth' || lead === 'ice';

const list = (a: string[]): string => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const uniq = (q: readonly Element[]): Element[] => [...new Set(q)];
const dominant = (q: readonly Element[]): Element | null => rules.dominant(q);
const adds = (els: readonly Element[], text: (e: Element) => string): Add[] => els.map((el) => ({ el, text: text(el) })).filter((a) => a.text);

/** How a held or made thing is paid for, in a sentence (rules-d.js COST); '' when it is only runes. */
export function costText(d: SpellDescriptor, queue: readonly Element[]): string {
  const binding = 'Takes one of your Bindings until it ends. They are the rings at the bottom right, and they set how many made things you can keep.';
  const conc = 'the gold bar at the bottom left';
  switch (d.cost?.kind) {
    case 'binding': return binding + (d.id === 'shield/self' && queue.includes('life') ? ` The Life in it drains Concentration, ${conc}.` : '');
    case 'lump': return `Costs ${CASTING.blinkCost} Concentration, ${conc}.`;
    case 'concentration': return d.id === 'shield/self'
      ? `Drains Concentration, ${conc}. The ward ends when it runs out.`
      : `Costs ${CASTING.barrierLump} Concentration, ${conc}. It then drains slowly, and faster with every hit. The shield breaks when it runs out.`;
    default: return '';
  }
}
/** The same in a word or two, for the row; '' when it is only runes. */
export const costTag = (d: SpellDescriptor): '' | 'Binding' | 'Concentration' => (d.cost?.kind === 'binding' ? 'Binding' : d.cost?.kind === 'lump' || d.cost?.kind === 'concentration' ? 'Concentration' : '');

/** What the panel says for a queue and a cast. */
export function spellText(queue: readonly Element[], cast: Cast, d: SpellDescriptor): SpellText {
  if (d.id === 'none') return { line: queue[0] === 'sigil' ? 'Nothing happens with Sigil alone. Add an element to make a turret.' : d.text, more: '', adds: [] };
  if (cast === 'self') return selfText(queue);
  const form = d.form as Element, rest = uniq(queue.filter((e) => e !== form)), geo = cast as 'force' | 'area' | 'place' | 'conjure';
  if (form === 'shield') return shieldText(queue.filter((e) => e !== 'shield'), rest, geo);
  if (form === 'sigil') return sigilText(queue.filter((e) => e !== 'sigil'), rest, geo);
  if (form === 'life') {
    const [line, more = ''] = HEAL[geo][lendOf(queue)] ?? HEAL[geo].plain!;
    return { line, more, adds: adds(rest, (e) => (KEEPS[e] ? `For a few seconds, whoever you heal is protected against ${KEEPS[e]}.` : '')) };
  }
  // Water and Fire side by side are steam, whichever leads
  const steamy = rest.length > 0 && ['water', 'fire'].every((e) => queue.includes(e as Element)) && (form === 'water' || form === 'fire');
  const [line, more = ''] = PLAIN[steamy ? 'steam' : form]![geo];
  const extra = steamy ? rest.filter((e) => e !== 'water' && e !== 'fire') : rest;
  const quiet = geo === 'place' && (steamy || form === 'steam'); // a steam cloud hurts nobody, whatever is in it
  const bend = (e: Element): string | undefined => (geo === 'force' && e === d.shape ? BEND[e] ?? (form === 'earth' ? BEND_ROCK[e] : undefined) : undefined);
  return { line, more, adds: quiet ? [] : adds(extra, (e) => HIT[e] + (bend(e) ? ` ${bend(e)}` : '')) };
}

/** The element that shapes a heal, in the rules' order (rules-d.js LIFE_LEND_ORDER). */
function lendOf(queue: readonly Element[]): Element | 'plain' {
  let best: Element | 'plain' = 'plain', n = 0;
  for (const e of ['earth', 'ice', 'lightning', 'steam', 'cold', 'fire', 'water'] as Element[]) { const c = queue.filter((x) => x === e).length; if (c > n) { best = e; n = c; } }
  return best;
}

function selfText(queue: readonly Element[]): SpellText {
  const els = uniq(queue);
  if (els.includes('shield')) {
    const rest = els.filter((e) => e !== 'shield'), life = rest.includes('life');
    const vigour = `Raises your maximum health by ${share(STRUCT.wardLife)} for each Life. Most of the new health starts empty, so heal to fill it.`;
    const on = 'Point at a friend to put it on them.';
    if (rest.includes('earth')) {
      return { line: 'Slabs of stone circle you and stop every kind of hit except Arcane.', more: `They break as they take damage. ${on}`,
        adds: adds(rest.filter((e) => e !== 'earth'), (e) => (e === 'life' ? vigour : e === 'arcane' ? 'Whoever hits you up close takes a small blast.' : `Whoever hits you up close is ${FEEL[e]}.`)) };
    }
    if (!rest.length) return { title: 'Ward', line: `Blocks ${share(STRUCT.wardSoftens)} of all damage except Arcane.`, more: `Everything it blocks drains your Concentration, so add an element when you know what is coming. ${on}`, adds: [] };
    const res = rest.filter((e) => e !== 'life');
    // (a plain "Ward" says nothing about which: name it)
    const title = res.length ? `${list(res.map(name))}${life ? ' and Life' : ''} ward` : 'Life ward';
    if (!res.length) return { title, line: vigour.split('. ')[0] + '.', more: `Most of the new health starts empty, so heal to fill it. It blocks nothing by itself. ${on}`, adds: [] };
    // what each rune answers (sim guards.ts wardPoints): Ice answers Cold too, a Steam is a Water and a Fire, and no ward answers Arcane, whose rune only saves the ward itself from it
    const stops = uniq(res.flatMap((e): Element[] => (e === 'arcane' ? [] : e === 'ice' ? ['ice', 'cold'] : e === 'steam' ? ['water', 'fire'] : [e])));
    const sparing = 'Arcane hits drain your Concentration much less.', extra = adds(rest, (e) => (e === 'life' ? vigour : e === 'arcane' && stops.length ? sparing : ''));
    if (!stops.length) return { title, line: 'Blocks nothing by itself. Mix in the elements you want to block.', more: `${sparing} ${on}`, adds: extra };
    return { title, line: `Blocks at least ${share(STRUCT.wardSoftens)} of all ${list(stops.map(low))} damage.`, more: `Blows, arrows and other elements go straight through. It costs less Concentration than a plain ward, and more runes of an element block more. ${on}`, adds: extra };
  }
  if (els.includes('sigil')) {
    const rest = els.filter((e) => e !== 'sigil'), on = 'Point at a friend to put it on them.', last = `Lasts ${S(STRUCT.auraTime)}.`;
    if (!rest.length) return { line: `You walk and cast ${STRUCT.hasteMult === 2 ? 'twice' : `${STRUCT.hasteMult} times`} as fast for ${S(STRUCT.auraTime)}.`, more: `Cast it again to add time. ${on}`, adds: [] };
    if (rest.includes('earth')) return { line: AURA.earth![0], more: `${last} ${on}`, adds: adds(rest.filter((e) => e !== 'earth'), (e) => AURA[e]![0]) }; // (the others work as their own auras: structures.ts pulseAura)
    if (rest.length === 1) return { line: AURA[rest[0]]![0], more: `${AURA[rest[0]]![1]} ${last} ${on}`, adds: [] };
    return { line: 'Each element gives you its own aura.', more: `${last} ${on}`, adds: adds(rest, (e) => AURA[e]![0]) };
  }
  if (els.includes('life')) {
    const rest = els.filter((e) => e !== 'life');
    return { title: rest.length ? 'Heal and protect' : 'Heal', line: rest.length ? 'Heals you at once and protects you for a few seconds.' : 'Heals you at once.', more: 'More Life heals more. It works on you alone, even with the cursor on a friend.',
      adds: adds(rest, (e) => (KEEPS[e] ? `Protects you against ${KEEPS[e]}.` : '')) };
  }
  if (els.length === 1) { const s = SELF[els[0]]!; return { line: s.line, more: s.more ?? '', adds: [], hurts: s.hurts }; }
  const hurts = els.some((e) => SELF[e]?.hurts);
  return { title: 'Hit yourself', line: 'Every element in the queue hits you.', more: '', adds: adds(els, (e) => SELF[e]?.line ?? ''), hurts };
}

function shieldText(others: readonly Element[], rest: readonly Element[], geo: 'force' | 'area' | 'place' | 'conjure'): SpellText {
  const lead = dominant(others), added = rest.filter((e) => e !== lead);
  if (geo === 'force') {
    if (!lead) return { line: 'You jump to the cursor at once, however far.', more: '', adds: [] };
    const steamy = rest.includes('water') && rest.includes('fire');
    if (lead === 'life') return { line: 'You jump to the cursor and heal everyone where you land.', more: FRIENDS, adds: [] };
    return { line: `You jump to the cursor and leave ${LEFT[steamy ? 'steam' : lead]} where you stood.`, more: 'It hits whoever was next to you. It is a little weaker than casting it.', adds: adds(added.filter((e) => !(steamy && (e === 'water' || e === 'fire'))), (e) => HIT[e]) };
  }
  if (geo === 'conjure') {
    const [line, more = ''] = GUARD[lead ?? 'none']!;
    return { line, more: `Hold Space to block, or tap it just as a hit lands to parry. ${blocksBlows(lead) ? 'It stops blows as well as shots.' : 'It stops shots, but a blow up close gets through unless you parry it.'} ${more}`,
      adds: adds(added, (e) => (e === 'arcane' ? 'Also protects you against Arcane.' : `${lead === 'life' ? LEAF_BITE[e] ?? '' : `Whoever hits it is also ${FEEL[e] ?? 'knocked back'}. `}Protects you against ${KEEPS[e]}.`)) };
  }
  const ring = geo === 'area', drag = ring ? '' : ' Drag to draw a straight one.';
  const where = ring ? 'all around you' : 'at the cursor';
  if (rest.includes('earth')) {
    const what = rest.includes('life') ? 'A thick hedge' : 'A rock wall';
    return { line: `${what} ${where} that stops everyone, and every shot.`, more: `Your team can't pass or shoot through it either.${drag}`,
      adds: adds(rest.filter((e) => e !== 'earth'), (e) => (e === 'life' ? 'It grows back when damaged, but fire burns it fast.' : e === 'arcane' ? 'It stores the magic that hits it, and bursts with it when it breaks.' : `Whoever touches it is ${FEEL[e]}, friends and you too.`)) };
  }
  if (rest.includes('ice')) {
    const life = rest.includes('life'); // (a wall with Life in it heals whoever touches it, and stabs nobody)
    return { line: `A wall of ice ${where} that stops everyone and ${life ? 'heals' : 'stabs'} whoever touches it.`, more: `It is weaker than rock, and fire melts it.${drag}`,
      adds: life ? [] : adds(rest.filter((e) => e !== 'ice'), (e) => (FEEL[e] ? `Whoever touches it is also ${FEEL[e]}, friends and you too.` : HIT[e])) };
  }
  const team = 'Your team can walk and shoot through it.';
  if (!lead) return { line: `A shield ${where} that stops enemies and their shots, but not your team.`, more: drag.trim() || team, adds: [] };
  const bites = rest.filter((e) => FEEL[e]), wear = 'The coating wears off with use, and leaves a plain shield.';
  const parts = [bites.length && `enemies who push against it are ${list(bites.map((e) => FEEL[e]!))}`, rest.includes('life') && 'it heals your team as they pass'].filter(Boolean) as string[];
  const line = parts.length ? `A shield ${where} for your team, and ${parts.join(', and ')}.` : `A shield ${where} for your team that holds up better against Arcane.`;
  return { line, more: `Enemies and their shots can't pass. ${team}${bites.length ? ` ${wear}` : ''}${drag}`,
    adds: adds(rest, (e) => (e === 'life' || !parts.length ? '' : e === 'arcane' ? 'Holds up better against Arcane.' : `Your team's shots through it carry ${name(e)}. Hits of ${low(e)} drain it less.`)) };
}

function sigilText(others: readonly Element[], rest: readonly Element[], geo: 'force' | 'area' | 'place' | 'conjure'): SpellText {
  const lead = dominant(others), added = rest.filter((e) => e !== lead), life = lead === 'life';
  // Water and Fire in one device are steam
  const as = lead && rest.includes('water') && rest.includes('fire') && (lead === 'water' || lead === 'fire') ? 'steam' : lead;
  const extra = adds(added.filter((e) => !(as === 'steam' && (e === 'water' || e === 'fire'))), (e) => (life ? '' : HIT[e]));
  if (geo === 'conjure') {
    const [line, more = ''] = WEAPON[lead ?? 'none']!;
    return { line, more: `${more} Use it with no runes queued.`, adds: extra };
  }
  if (geo === 'area') {
    if (!lead) return { line: `Your next ${STRUCT.motes === 3 ? 'three' : STRUCT.motes} casts each give back ${share(STRUCT.moteRefund)} a rune.`, more: '', adds: [] };
    return { line: life ? 'Orbs circle you, and each heals one hurt friend who comes close.' : `Orbs circle you, and each ${ORB[as!]} one enemy who comes close.`,
      more: `You get one for each rune besides Sigil, up to ${STRUCT.orbitMax}. Cast it again to add more.`, adds: extra };
  }
  if (geo === 'place') {
    if (!lead) return { line: 'A trap that holds the first enemy to step on it for a moment.', more: '', adds: [] };
    const by = life ? 'a friend steps' : 'an enemy steps';
    // a spring, caltrops and a cloud are as strong as the cast's, and only shorter (help-model.ts spellNumbers)
    const each = life || as === 'ice' || as === 'steam' ? `and lasts ${share(STRUCT.glyphLasts)} as long as the cast` : `each at ${share(STRUCT.glyphPower)} strength`;
    if (life && lendOf(others) === 'lightning') return { line: 'A trap that calls down a healing bolt when a friend steps on it.', more: `The bolt jumps on to hurt friends. It works ${times(STRUCT.glyphCharges)}, each at ${share(STRUCT.glyphPower)} strength. Drag to draw a line instead.`, adds: extra };
    const line = lead === 'arcane' ? 'A trap that explodes under enemies who carry magic.' : `A trap that ${DOES[as!]![1]} when ${by} on it.`;
    return { line, more: `${lead === 'arcane' ? 'Others walk over it safely. ' : ''}It works ${times(STRUCT.glyphCharges)}, ${each}. Drag to draw a line instead.`, adds: extra };
  }
  return { line: `Plants a turret at the cursor that ${DOES[as!]![0]}.`, more: 'Hold to aim, let go to plant it. Every shot uses some of your runes, so it stops when you run out.', adds: extra };
}
