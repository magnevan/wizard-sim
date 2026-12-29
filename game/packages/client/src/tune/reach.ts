/**
 * A tuning knob's reach: which spells, weapons, guards and enemies change with it. The notes (notes.ts) write it as
 * tokens; this file matches them, against the whole catalogue (how far a knob reaches, and the list the panel shows) and
 * against what a player has been doing lately (tune-context.ts). Pure: no DOM, tested in node.
 */
import { rules, type Cast, type Element } from '@wizard-sim/rules';
import { ARCHETYPES } from '@wizard-sim/sim';

/** One thing a knob can change. */
export type Subject =
  | { kind: 'spell'; name: string; form: string; cast: Cast; els: readonly Element[] }
  | { kind: 'weapon'; name: string; id: string; els: readonly Element[] }
  | { kind: 'guard'; name: string; id: string }
  | { kind: 'enemy'; name: string; id: string };

/** What is switched on in the running world: an `in:x` knob is only read while `x` is. */
export type Uses = Readonly<Record<'survive' | 'waves' | 'pools' | 'firepool' | 'ownstyle' | 'rally' | 'sink' | 'ownregen' | 'campregen' | 'openregen' | 'guns' | 'hardy' | 'storm' | 'hunts' | 'tired' | 'lengths', boolean>>;
/** What the panel says of a knob whose `in:` is off. */
export const NOT_IN_USE: Readonly<Record<keyof Uses, string>> = {
  survive: 'Only used in Survive', waves: 'Only used while waves are running', pools: 'This room gives runes out itself',
  firepool: 'This room gives runes out itself', ownstyle: 'In Survive another knob sets it', rally: 'Only used in Survive', sink: 'Only where friends heal you back up: the battery and the flame',
  ownregen: 'This room has its own regen', campregen: 'Only in the infirmary\'s and battery\'s own rooms', openregen: 'Only in the opening', guns: 'Only where the battery\'s defences are', hardy: 'Only in the infirmary\'s and battery\'s own rooms', storm: 'Only at the harbor',
  hunts: 'Only on the roads through the wilds', tired: 'Only on the roads through the wilds', lengths: 'Only in the room of three fight lengths',
};

export const WEAPON_NAMES: Readonly<Record<string, string>> = {
  staff: 'Bare staff', blade: 'Plain blade', water: 'Tide trident', life: 'Healing hands', cold: 'Frost spear', lightning: 'Lightning whip',
  arcane: 'Arcane wand', ice: 'Ice bow', fire: 'Flame sword', earth: 'Stone maul',
};
export const GUARD_NAMES: Readonly<Record<string, string>> = {
  mirror: 'Mirror buckler', bulwark: 'Bulwark', ember: 'Ember targe', rime: 'Rime guard', spark: 'Spark ring', tide: 'Tide shield', prism: 'Prism', leaf: 'Leaf', spike: 'Spike kite',
};
const CAST_NAMES: Readonly<Record<string, string>> = { force: 'Force', area: 'Area', place: 'Place', self: 'Self', conjure: 'burst' };
const elName = (e: string): string => (rules.ELEMENTS as Record<string, { name: string }>)[e]?.name ?? e[0].toUpperCase() + e.slice(1);

/** The spell a queue casts, as a subject; null when it makes a weapon or guard, or nothing. */
export function spellSubject(els: readonly Element[], cast: Cast): Extract<Subject, { kind: 'spell' }> | null {
  if (!els.length) return null;
  const d = rules.resolve(els, cast);
  if (d.id === 'none' || (cast === 'conjure' && (d.form === 'shield' || d.form === 'sigil'))) return null;
  return { kind: 'spell', name: d.title, form: d.form ?? 'elements', cast, els: [...new Set(els)] };
}

/** Everything there is to change: each spell of one element, the common pairs, every weapon, guard and enemy that fights. */
export const CATALOGUE: readonly Subject[] = build();
function build(): Subject[] {
  const out: Subject[] = [], plain: Element[] = ['fire', 'water', 'cold', 'ice', 'steam', 'lightning', 'arcane', 'earth', 'life'];
  const seen = new Set<string>();
  const spell = (els: Element[], cast: Cast): void => {
    const s = spellSubject(els, cast);
    if (!s) return;
    if (seen.has(s.name)) s.name += ` (${els.map(elName).join(' + ')})`;
    seen.add(s.name);
    out.push(s);
  };
  const casts: Cast[] = ['force', 'area', 'place', 'self', 'conjure'];
  for (const e of plain) for (const c of casts) spell([e], c);
  for (const e of plain) if (e !== 'earth' && e !== 'life') spell(['earth', e], 'force');
  for (const e of plain) if (e !== 'life') spell(['life', e], 'force');
  spell(['arcane', 'lightning'], 'force');
  for (const c of casts) { spell(['shield'], c); spell(['sigil'], c); }
  for (const e of plain) for (const c of casts) { spell(['shield', e], c); spell(['sigil', e], c); }
  for (const [id, name] of Object.entries(WEAPON_NAMES)) out.push({ kind: 'weapon', name, id, els: id === 'staff' || id === 'blade' ? [] : [id as Element] });
  for (const [id, name] of Object.entries(GUARD_NAMES)) out.push({ kind: 'guard', name, id });
  for (const a of ARCHETYPES) if (a.id !== 'none' && a.hp < 999) out.push({ kind: 'enemy', name: a.name, id: a.id });
  return out;
}

/** Steam is a Water and a Fire in the hit, so it answers to both. */
const carries = (els: readonly Element[], e: string): boolean => (els as readonly string[]).includes(e) || ((e === 'water' || e === 'fire') && els.includes('steam'));

/** The cell a device or a parting blink casts by itself, with its elements but not its Shield or Sigil. */
const UNDER: Readonly<Record<string, Cast>> = { 'sigil/force': 'force', 'sigil/place': 'place', 'shield/force': 'area' };
function under(s: Extract<Subject, { kind: 'spell' }>): Extract<Subject, { kind: 'spell' }> | null {
  const cast = UNDER[`${s.form}/${s.cast}`];
  return cast ? spellSubject(s.els.filter((e) => e !== 'shield' && e !== 'sigil'), cast) : null;
}

function hits(token: string, s: Subject): boolean {
  if (token.startsWith('in:')) return false;
  if (token === 'you') return false; // everyone, not any one thing
  const [head, ...els] = token.split('+');
  if (s.kind === 'enemy' || s.kind === 'guard') return !els.length && (head === s.kind || head === `${s.kind}:${s.id}`);
  if (!els.every((e) => carries(s.els, e))) return false;
  if (!head) return true;
  if (s.kind === 'weapon') return head === 'weapon' || head === `weapon:${s.id}`;
  if (head === 'spell') return true;
  if (head === 'channel') return s.cast === 'force' && s.form !== 'earth' && s.form !== 'shield' && s.form !== 'sigil';
  const [form, cast] = head.split('/');
  return cast !== undefined && (form === '*' || form === s.form) && (cast === '*' || cast === s.cast);
}

const tokens = (reach: string): string[] => reach.split(' ').filter(Boolean);

/** Does a knob with this reach change `s`? */
export function reaches(reach: string, s: Subject): boolean {
  const ts = tokens(reach);
  if (ts.some((t) => hits(t, s))) return true;
  const u = s.kind === 'spell' ? under(s) : null;
  return u !== null && ts.some((t) => hits(t, u));
}

/** Everything in the catalogue this reach changes. */
export const reachList = (reach: string): Subject[] => CATALOGUE.filter((s) => reaches(reach, s));

/** Which `in:` keeps this knob from being read now, or null when it is in use. */
export function idle(reach: string, uses: Uses): keyof Uses | null {
  for (const t of tokens(reach)) if (t.startsWith('in:') && !uses[t.slice(3) as keyof Uses]) return t.slice(3) as keyof Uses;
  return null;
}

/** How big the blast radius is: one thing, a few, or much of the game. */
export type Size = 'one' | 'some' | 'wide';
export interface Blast { size: Size; label: string; things: Subject[] }

const PLURAL: Readonly<Record<Subject['kind'], [string, string]>> = { spell: ['spell', 'spells'], weapon: ['weapon', 'weapons'], guard: ['guard', 'guards'], enemy: ['enemy', 'enemies'] };
/** "31 spells, 2 weapons". */
export function countOf(things: readonly Subject[]): string {
  const n = new Map<Subject['kind'], number>();
  for (const s of things) n.set(s.kind, (n.get(s.kind) ?? 0) + 1);
  return [...n].map(([k, v]) => `${v} ${PLURAL[k][v === 1 ? 0 : 1]}`).join(', ');
}

const CELL_NAMES: Readonly<Record<string, string>> = {
  'shield/force': 'Blink', 'shield/area': 'Shield ring', 'shield/place': 'Shield walls', 'shield/self': 'Wards', 'shield/*': 'Everything Shield',
  'sigil/force': 'Turrets', 'sigil/area': 'Orbitals & motes', 'sigil/place': 'Glyphs', 'sigil/self': 'Auras', 'sigil/*': 'Everything Sigil', 'elements/self': 'Self casts',
};
/** A token in words. */
function say(token: string): string {
  const [head, ...els] = token.split('+'), withEls = els.map(elName).join(' + ');
  if (token === 'you') return 'Every wizard';
  if (!head) return `Anything with ${withEls}`;
  if (head === 'spell') return 'Every spell';
  if (head === 'channel') return 'Every held spell';
  if (head === 'enemy') return 'Every enemy';
  if (head === 'enemy:dummy') return 'Practice dummies';
  const [kind, id] = head.split(':');
  if (kind === 'weapon') return id ? WEAPON_NAMES[id] : `Every weapon${withEls ? ` with ${withEls}` : ''}`;
  if (kind === 'guard') return id ? GUARD_NAMES[id] : 'Every guard';
  if (kind === 'enemy') return ARCHETYPES.find((a) => a.id === id)?.name ?? id;
  const [form, cast] = head.split('/');
  if (form === '*' && cast === '*') return `Every spell with ${withEls}`;
  if (form === '*') return `Every ${CAST_NAMES[cast]}${cast === 'conjure' ? '' : ' cast'}${withEls ? ` with ${withEls}` : ''}`;
  if (cast !== '*' && form !== 'elements') {
    const base = form === 'shield' || form === 'sigil' ? (els.length ? spellSubject([form, ...els] as Element[], cast as Cast)?.name : undefined) : spellSubject([form, ...els] as Element[], cast as Cast)?.name;
    if (base) return base;
  }
  return CELL_NAMES[head] ? `${CELL_NAMES[head]}${withEls ? ` with ${withEls}` : ''}` : `${elName(form)} spells${withEls ? ` with ${withEls}` : ''}`;
}

/** More things than this is wide: past what any one element touches (Fire and Water, with Steam, about 30). */
const WIDE = 40;

/** The blast radius of a reach: its size, what it touches, and that in words ('' when no short phrase covers it). */
export function blast(reach: string): Blast {
  const ts = tokens(reach).filter((t) => !t.startsWith('in:')), things = reachList(reach);
  const words = [...new Set(ts.map(say))];
  const everyone = ts.includes('you'), size: Size = everyone || things.length > WIDE ? 'wide' : things.length > 3 ? 'some' : 'one';
  return { size, label: words.length > 2 ? '' : words.join(/^(Any|Every)/.test(words[0]) ? ', plus ' : ' and '), things };
}

/** Is every token of this reach one the matcher knows (and, but for the exceptions, does it match something)? For the test. */
export function badTokens(reach: string): string[] {
  return tokens(reach).filter((t) => (t.startsWith('in:') ? !(t.slice(3) in NOT_IN_USE) : t !== 'you' && t !== 'enemy:dummy' && !CATALOGUE.some((s) => reaches(t, s)) && !extraMatch(t)));
}
/** A token for a bigger mix than the catalogue lists (a hedge: Shield, Earth and Life). */
function extraMatch(t: string): boolean {
  const [head, ...els] = t.split('+'), [form, cast] = head.split('/');
  if (!els.length || !cast || form === '*') return false;
  const c = (cast === '*' ? 'area' : cast) as Cast, s = spellSubject([form, ...els] as Element[], c);
  return s !== null && reaches(t, s);
}
