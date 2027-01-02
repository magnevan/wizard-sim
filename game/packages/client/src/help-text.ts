/**
 * What the help panel (F1) says about each spell: one sentence that tells you what the cast is for, then what is worth
 * knowing before you use it, then what each added element does. The Spell Atlas has the long version (rules-d.js); this is
 * written for a glance in a lull, so it is its own text and not a cut of the Atlas's.
 * What is true of a whole kind (what a Binding is, how to block, that a charge can be let go early) is not repeated on each spell.
 * How to write it: docs/presentation/game-text.md. why: design/2026-12-24-help-panel-in-plain-words
 */
import { rules, type Cast, type Element, type SpellDescriptor } from '@wizard-sim/rules';
import { CASTING, OPENING, SHAPES, LIGHTS, STRUCT, SURFACE, WEATHER } from '@wizard-sim/sim';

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
const S = (n: number): string => `${n} seconds`;

type Say = readonly [line: string, more?: string];

/** The plain elements, by cast. (Self is SELF.) */
const PLAIN: Partial<Record<Element, Record<'force' | 'area' | 'place' | 'conjure', Say>>> = {
  water: {
    force: ['Sprays water that soaks enemies and pushes them back.', 'Puts out fires.'],
    area: ['A splash all around you that soaks everyone and throws them back.'],
    place: [`Rain falls at the cursor for ${S(SHAPES.rainLife)} and soaks everyone under it.`, `Puts out fires.`],
    conjure: ['A short blast of water that soaks everyone in front of you.'],
  },
  fire: {
    force: ['Sprays fire that sets everyone in it alight.', 'They keep burning after you stop.'],
    area: ['A ring of fire bursts out and sets everyone around you alight.'],
    place: [`Sets the ground at the cursor on fire for ${S(SURFACE.fire)}.`, 'It burns anyone who stands in it, you included.'],
    conjure: ['A short blast of fire that sets everyone in front of you alight.'],
  },
  cold: {
    force: ['Sprays frost that slows enemies more the longer it hits them.', 'Wet enemies freeze solid. It puts out fires.'],
    area: ['A ring of frost bursts out and slows everyone around you a lot.'],
    place: [`Freezing fog at the cursor slows whoever stands in it for ${S(SHAPES.patchLife)}.`, 'It turns puddles under it to ice and puts out fires.'],
    conjure: ['A short blast of frost that slows everyone in front of you.'],
  },
  lightning: {
    force: ['Lightning that hits one target and jumps on to others nearby.', 'It jumps to wet targets first.'],
    area: ['Lightning strikes everyone around you.'],
    place: ['A bolt strikes at the cursor.', 'On water it hits everyone standing in the same puddle.'],
    conjure: ['Forks to the three nearest targets in front of you, and jumps once from each.'],
  },
  arcane: {
    force: ['A steady beam that reaches right across the screen.', 'The best spell for wearing down shields and other magic.'],
    area: ['Hold to charge, then let go for a blast all around you.'],
    place: ['An explosion at the cursor, after a short delay.'],
    conjure: ['Hold to charge, then let go for a blast in front of you.'],
  },
  earth: {
    force: ['Hold to charge, then let go to throw a rock that hits hard.', 'It often knocks people down.'],
    area: ['A shockwave that hurts everyone around you and usually knocks them down.'],
    place: ['The ground at the cursor erupts after a short delay.', 'It often knocks people down.'],
    conjure: ['A tremor runs along the ground in a straight line in front of you.', 'It often knocks people down.'],
  },
  ice: {
    force: ['Hold to pour sharp ice at the cursor, even from far away.', 'More Ice fires faster. It puts out fires where it lands.'],
    area: ['A ring of ice spikes stabs everyone around you.'],
    place: [`Covers the ground at the cursor in ice spikes for ${S(SHAPES.caltropLife)}.`, 'They stab with every step. Standing still is safe.'],
    conjure: ['A short blast of ice that stabs everyone in front of you.'],
  },
  steam: {
    force: ['Sprays steam that scalds everyone in it.'],
    area: ['A ring of steam bursts out and scalds everyone around you.', 'It doesn\'t hide you.'],
    place: [`A cloud that hides everyone inside it for ${S(SHAPES.patchLife)}.`, 'Enemies outside can only aim at where they last saw you.'],
    conjure: ['A short blast of steam that scalds everyone in front of you.'],
  },
};

/** What an element does to whoever a spell hits, when it is added to another. */
const HIT: Record<Element, string> = {
  water: 'Soaks them.',
  fire: 'Sets them alight.',
  cold: 'Slows them, and freezes the wet.',
  lightning: 'Shocks them, and can stun.',
  arcane: 'Weakens shields and other magic.',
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
    plain: ['A beam that heals the first friend in its way.', 'It passes through enemies without healing them.'],
    lightning: ['A heal that jumps from one hurt friend to the next.'],
    ice: ['Hold to pour healing shards at the cursor, even from far away.', 'More Ice sends more of them.'],
    cold: ['A cool mist that heals everyone in front of you.', 'Puts out burning friends.'],
    water: ['A healing spray that also pushes enemies back.', 'Puts out burning friends.'],
    earth: ['Hold to charge, then let go to throw a stone that heals everyone where it lands.', 'It flies over walls.'],
    steam: ['A warm mist that heals everyone in front of you.'],
    fire: ['A warm light that heals everyone in front of you.', 'It dries the wet and thaws the frozen.'],
  },
  area: { plain: ['Heals you and everyone around you, enemies too.'] },
  place: {
    plain: [`A healing circle at the cursor that lasts ${S(SHAPES.springLife)}.`, 'It heals whoever stands in it, enemies too.'],
    lightning: ['A bolt heals whoever is at the cursor, then jumps on to hurt friends.'],
  },
  conjure: {
    plain: ['A quick burst of healing in front of you.', 'It doesn\'t heal you.'],
    earth: ['Healing runs along the ground in a straight line in front of you.'],
  },
};
/** What a heal with this element protects against for a few seconds (rules-d.js LIFE_RESIST). */
const KEEPS: Partial<Record<Element, string>> = { earth: 'blows, and a little against fire and cold', fire: 'fire and cold', cold: 'cold, and a little against blows', ice: 'cold, and a little against blows', lightning: 'lightning', water: 'fire', steam: 'fire' };

/** An element cast on yourself with no Shield, Sigil or Life. */
const SELF: Partial<Record<Element, { line: string; more?: string; hurts?: true }>> = {
  water: { line: 'Puts out the fire on you, or soaks you if you weren\'t burning.', hurts: true },
  cold: { line: 'Puts out the fire on you, but chills and slows you.', hurts: true },
  lightning: { line: 'You shock yourself.', hurts: true },
  arcane: { line: 'Removes the magic on you, good and bad.', more: 'That includes your own wards, auras and Haste.' },
  steam: { line: 'You scald yourself.', more: 'It doesn\'t hide you.', hurts: true },
  earth: { line: 'You hit yourself with a rock.', hurts: true },
  fire: { line: 'You set yourself alight, or dry off completely if you are wet.', hurts: true },
  ice: { line: 'You stab yourself with ice.', more: 'If you are wet it freezes you solid.', hurts: true },
};

/** The auras: Sigil and an element on yourself. */
const AURA: Partial<Record<Element, Say>> = {
  fire: ['Burns enemies who come close to you.'],
  cold: ['Chills and slows enemies who come close to you.'],
  water: ['Soaks enemies who come close to you.', 'Puts out burning friends.'],
  life: ['Your health slowly comes back.'],
  earth: ['You shove enemies aside as you walk into them.'],
  lightning: ['Lightning keeps striking the nearest enemy.'],
  arcane: [`Your runes come back ${share(OPENING.regen - 1)} again as fast, but hits cost you more.`, `Every hit costs you ${share(OPENING.share)} more, and no ward stops the extra. On a friend, they get the runes and you take the extra.`],
  steam: ['Steam around you scalds enemies who come close and hides you.'],
  ice: ['Ice spikes stab enemies who come close to you.'],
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
  none: ['A plain sword.', 'A miss doesn\'t wear it down.'],
  earth: ['A slow, heavy hammer that often knocks down what it hits.', 'Its Heavy splits the ground in a line.'],
  arcane: ['A wand that shoots magic bolts.', 'Its Heavy is a charged bolt that goes through people. Its Special brings your runes back faster, or strips the magic off whoever you point at.'],
  life: ['Your hands heal whoever is in front of you.', 'Hold to keep healing the friend under the cursor. The Special heals every friend around you.'],
  lightning: ['A long whip that shocks.', 'Its Heavy jumps from the first target to up to three more.'],
  water: ['A long trident that shoves enemies away.', 'Its Heavy sends out a wave that shoves and soaks.'],
  fire: ['A sword that sets what it hits alight.', 'Its Heavy sends a wave of flame rolling forward.'],
  cold: ['A long spear that slows what it hits.', 'Its Heavy dashes forward and shatters the frozen. Its Special throws a copy of the spear.'],
  ice: ['A bow with very quick arrows of ice.', 'Its Heavy is one big arrow that goes through everyone in line. Its Special rains ice at the cursor.'],
  steam: ['A long trident that scalds.', 'Its Heavy sends out a wave of steam.'],
};
const GUARD: Partial<Record<Element | 'none', Say>> = {
  none: ['A light shield you can hold up without slowing down.', 'It blocks a narrow arc. Parrying a shot sends it back.'],
  earth: ['A tower shield that blocks a wide arc and stops melee hits too.', 'A parry knocks the attacker down. Nothing pushes you back while you carry it, but you walk slower.'],
  fire: ['A shield that sets whoever hits you up close alight.', 'A parry sends out a burst of flame. You can\'t be chilled, frozen or set alight while you carry it.'],
  cold: ['A shield that chills whoever hits it up close.', 'A parry freezes them.'],
  ice: ['A shield that stops melee hits too, and stabs the attacker.', 'A parry sends out spikes and leaves more on the ground.'],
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

const list = (a: string[]): string => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const uniq = (q: readonly Element[]): Element[] => [...new Set(q)];
const dominant = (q: readonly Element[]): Element | null => rules.dominant(q);
const adds = (els: readonly Element[], text: (e: Element) => string): Add[] => els.map((el) => ({ el, text: text(el) })).filter((a) => a.text);

/** What a held or made thing is paid with besides runes (rules-d.js COST), for the row; '' for runes alone. What the word means isn't said on every spell. */
export const costTag = (d: SpellDescriptor): '' | 'Binding' | 'Concentration' => (d.cost?.kind === 'binding' ? 'Binding' : d.cost?.kind === 'lump' || d.cost?.kind === 'concentration' ? 'Concentration' : '');
/** How much Concentration it takes at once: a blink or a barrier. 0 for the rest. */
export const costNow = (d: SpellDescriptor): number => (d.cost?.kind === 'lump' ? CASTING.blinkCost : d.cost?.kind === 'concentration' && d.id !== 'shield/self' ? CASTING.barrierLump : 0);

/** What the panel says for a queue and a cast. */
export function spellText(queue: readonly Element[], cast: Cast, d: SpellDescriptor): SpellText {
  if (d.id === 'none') return { line: d.text, more: '', adds: [] };
  if (cast === 'self') return selfText(queue);
  const form = d.form as Element, rest = uniq(queue.filter((e) => e !== form)), geo = cast as 'force' | 'area' | 'place' | 'conjure';
  if (form === 'shield') return shieldText(queue.filter((e) => e !== 'shield'), rest, geo);
  if (form === 'sigil') return sigilText(queue.filter((e) => e !== 'sigil'), rest, geo);
  if (form === 'life') {
    const [line, more = ''] = HEAL[geo][lendOf(queue)] ?? HEAL[geo].plain!;
    return { line, more, adds: adds(rest, (e) => (KEEPS[e] ? `Protects them against ${KEEPS[e]} for a few seconds.` : '')) };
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
    const vigour = `Raises your maximum health by ${share(STRUCT.wardLife)} for each Life. Heal to fill it.`;
    if (rest.includes('earth')) {
      return { line: 'Slabs of stone circle you and stop every kind of hit except Arcane.', more: '',
        adds: adds(rest.filter((e) => e !== 'earth'), (e) => (e === 'life' ? vigour : e === 'arcane' ? 'Whoever hits you up close takes a small blast.' : `Whoever hits you up close is ${FEEL[e]}.`)) };
    }
    if (!rest.length) return { title: 'Ward', line: `Blocks ${share(STRUCT.wardSoftens)} of all damage except Arcane.`, more: 'The more it blocks, the faster your Concentration drains. Point at a friend to put it on them.', adds: [] };
    const res = rest.filter((e) => e !== 'life');
    // (a plain "Ward" says nothing about which: name it)
    const title = res.length ? `${list(res.map(name))}${life ? ' and Life' : ''} ward` : 'Life ward';
    if (!res.length) return { title, line: vigour.split('. ')[0] + '.', more: 'Heal to fill it. It blocks nothing by itself.', adds: [] };
    // what each rune answers (sim guards.ts wardPoints): Ice answers Cold too, a Steam is a Water and a Fire, and no ward answers Arcane, whose rune only saves the ward itself from it
    const stops = uniq(res.flatMap((e): Element[] => (e === 'arcane' ? [] : e === 'ice' ? ['ice', 'cold'] : e === 'steam' ? ['water', 'fire'] : [e])));
    const clears = [stops.includes('water') && 'dries', stops.includes('fire') && 'douses', stops.includes('cold') && 'thaws'].filter((x) => x !== false);
    const sparing = 'Arcane hits wear the ward down much less.', extra = adds(rest, (e) => (e === 'life' ? vigour : e === 'arcane' && stops.length ? sparing : ''));
    if (!stops.length) return { title, line: 'Blocks nothing by itself. Mix in the elements you want to block.', more: sparing, adds: extra };
    return { title, line: `Blocks at least ${share(STRUCT.wardSoftens)} of all ${list(stops.map(low))} damage, and nothing else.`, more: clears.length ? `Also ${list(clears)} you as it goes up.` : '', adds: extra };
  }
  if (els.includes('sigil')) {
    const rest = els.filter((e) => e !== 'sigil');
    if (!rest.length) return { line: `You walk and cast ${STRUCT.hasteMult === 2 ? 'twice' : `${STRUCT.hasteMult} times`} as fast for ${S(STRUCT.auraTime)}.`, more: 'Cast it again to add time. Point at a friend to put it on them.', adds: [] };
    if (rest.includes('earth')) return { line: AURA.earth![0], more: '', adds: adds(rest.filter((e) => e !== 'earth'), (e) => AURA[e]![0]) }; // (the others work as their own auras: structures.ts pulseAura)
    if (rest.length === 1) return { line: AURA[rest[0]]![0], more: AURA[rest[0]]![1] ?? '', adds: [] };
    return { line: 'Each element gives you its own aura.', more: '', adds: adds(rest, (e) => AURA[e]![0]) };
  }
  if (els.includes('life')) {
    const rest = els.filter((e) => e !== 'life');
    return { title: rest.length ? 'Heal and protect' : 'Heal', line: rest.length ? 'Heals you at once and protects you for a few seconds.' : 'Heals you at once.', more: 'Only you, even with the cursor on a friend.',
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
    if (lead === 'life') return { line: 'You jump to the cursor and heal everyone where you land.', more: '', adds: [] };
    return { line: `You jump to the cursor and leave ${LEFT[steamy ? 'steam' : lead]} where you stood.`, more: '', adds: adds(added.filter((e) => !(steamy && (e === 'water' || e === 'fire'))), (e) => HIT[e]) };
  }
  if (geo === 'conjure') {
    const [line, more = ''] = GUARD[lead ?? 'none']!;
    return { line, more,
      adds: adds(added, (e) => (e === 'arcane' ? 'Also protects you against Arcane.' : `${lead === 'life' ? LEAF_BITE[e] ?? '' : `Whoever hits it is also ${FEEL[e] ?? 'knocked back'}. `}Protects you against ${KEEPS[e]}.`)) };
  }
  const ring = geo === 'area';
  const where = ring ? 'all around you' : 'at the cursor';
  if (rest.includes('earth')) {
    const what = rest.includes('life') ? 'A thick hedge' : 'A rock wall';
    return { line: `${what} ${where} that stops everyone and every shot, your team's too.`, more: '',
      adds: adds(rest.filter((e) => e !== 'earth'), (e) => (e === 'life' ? 'It grows back when damaged, but fire burns it fast.' : e === 'arcane' ? 'It stores the magic that hits it, and bursts with it when it breaks.' : `Enemies who touch it are ${FEEL[e]}.`)) };
  }
  if (rest.includes('ice')) {
    const life = rest.includes('life'); // (a wall with Life in it heals whoever touches it, and stabs nobody)
    return { line: `A wall of ice ${where} that stops everyone and ${life ? 'heals whoever touches' : 'stabs enemies who touch'} it.`, more: 'Weaker than rock, and fire melts it.',
      adds: life ? [] : adds(rest.filter((e) => e !== 'ice'), (e) => (FEEL[e] ? `Enemies who touch it are also ${FEEL[e]}.` : HIT[e])) };
  }
  if (!lead) return { line: `A shield ${where} that stops enemies and their shots, but not your team.`, more: ring ? '' : 'Drag to draw a straight one.', adds: [] };
  const bites = rest.filter((e) => FEEL[e]), wear = 'The coating wears off with use.';
  const parts = [bites.length && `enemies who push against it are ${list(bites.map((e) => FEEL[e]!))}`, rest.includes('life') && 'it heals your team as they pass'].filter(Boolean) as string[];
  const line = parts.length && !bites.length ? `A shield ${where} that heals your team as they pass through it.` : parts.length ? `A shield ${where} for your team, and ${parts.join(', and ')}.` : `A shield ${where} for your team that holds up better against Arcane.`;
  return { line, more: bites.length ? wear : '',
    adds: adds(rest, (e) => (e === 'life' || !parts.length ? '' : e === 'arcane' ? 'Holds up better against Arcane.' : `Your team's shots through it carry ${name(e)}.`)) };
}

function sigilText(others: readonly Element[], rest: readonly Element[], geo: 'force' | 'area' | 'place' | 'conjure'): SpellText {
  const lead = dominant(others), added = rest.filter((e) => e !== lead), life = lead === 'life';
  // Water and Fire in one device are steam
  const as = lead && rest.includes('water') && rest.includes('fire') && (lead === 'water' || lead === 'fire') ? 'steam' : lead;
  const extra = adds(added.filter((e) => !(as === 'steam' && (e === 'water' || e === 'fire'))), (e) => (life ? '' : HIT[e]));
  if (geo === 'conjure') {
    const [line, more = ''] = WEAPON[lead ?? 'none']!;
    return { line, more, adds: extra };
  }
  if (geo === 'area') {
    if (!lead) return { line: `Your next ${STRUCT.motes === 3 ? 'three' : STRUCT.motes} casts each give back ${share(STRUCT.moteRefund)} a rune.`, more: '', adds: [] };
    return { line: life ? 'Orbs circle you, and each heals one hurt friend who comes close.' : `Orbs circle you, and each ${ORB[as!]} one enemy who comes close.`, more: '', adds: extra };
  }
  if (geo === 'place') {
    if (!lead) return { line: 'A trap that holds the first enemy to step on it for a moment.', more: '', adds: [] };
    const by = life ? 'a friend steps' : 'an enemy steps';
    if (life && lendOf(others) === 'lightning') return { line: 'A trap that calls down a healing bolt when a friend steps on it.', more: 'The bolt jumps on to hurt friends.', adds: extra };
    const line = lead === 'arcane' ? 'A trap that explodes under enemies who carry magic.' : `A trap that ${DOES[as!]![1]} when ${by} on it.`;
    return { line, more: lead === 'arcane' ? 'Others walk over it safely.' : '', adds: extra };
  }
  if (!lead) return { line: `A light that floats to the cursor and stays. You keep ${LIGHTS.each}.`, more: 'Spells that pass through it give it their colour. It holds no Binding.', adds: [] };
  return { line: `Plants a turret at the cursor that ${DOES[as!]![0]}.`, more: '', adds: extra };
}

/** What each weather does (sim weather.ts), by its element: its name, the line, and what else is worth knowing. */
const SKY: Partial<Record<Element, [title: string, line: string, more: string]>> = {
  water: ['Rain', 'Keeps everyone in the fight wet.', 'It puts out fires too.'],
  cold: ['The Stillness', 'Slows time for everyone, so you can think.', 'Runes, burns and timers slow just as much. Arcane in it brings your runes back faster.'],
  fire: ['Drought', 'Whoever burns sets alight whoever they touch.', 'It dries everyone.'],
  lightning: ['Storm', 'Lightning strikes all over the fight.', 'It likes the wet and the tall, and doesn\'t hurt your friends.'],
  earth: ['Rockfall', 'Rocks fall all over the fight.', 'They usually knock down whoever they hit, but not your friends.'],
  life: ['Bloom', 'Everyone in the fight heals slowly.', 'Enemies too, and friends who are down.'],
  ice: ['Hail', 'Hurts every enemy in the fight, little by little.', 'Nobody can dodge it, and it hurts you as well. Wards work.'],
  steam: ['Fog', "Enemies can't see anyone more than a few steps away.", 'Nor can you see them.'],
  arcane: ['Clear sky', 'Weakens every weather and wears down held magic.', 'Your own wards and turrets too.'],
};
/** The weather that a queue makes on Shift + Space held; null for a queue that makes none (weather.ts makesSky). */
export function skyText(queue: readonly Element[]): (SpellText & { title: string; look: Element }) | null {
  const els = uniq(queue).filter((e) => e !== 'sigil');
  if (!els.length || els.includes('shield') || !queue.includes('sigil')) return null;
  const rocks = els.includes('earth'), rest = els.filter((e) => e !== 'earth' && e !== 'arcane'), look: Element = rocks ? 'earth' : rest.length ? dominant(rest) ?? rest[0] : 'arcane';
  const [name, line, more] = SKY[look]!, title = rocks && rest.includes('fire') ? 'Meteors' : name;
  return { title, look, line, more: `${more} It lasts ${S(WEATHER.lasts)}, and you are in it too.`,
    adds: adds(els.filter((e) => e !== look), (e) => (e === 'arcane' ? (look === 'cold' ? 'Your runes come back faster in it.' : 'Half as wide, but stronger.') : rocks ? `The rocks carry ${low(e)}.` : `${SKY[e]![0]} too: ${SKY[e]![1][0].toLowerCase()}${SKY[e]![1].slice(1)}`)) };
}
