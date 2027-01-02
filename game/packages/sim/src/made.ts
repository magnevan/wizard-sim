/**
 * Fights that are in no list: the game master makes them while somebody plays (client gm/fights.ts). Such a fight travels as the checkpoint
 * its room begins at, whole, so that whatever can begin a listed fight can begin this one: a door, another go, a recording.
 * It may come from anywhere, so it is read field by field, and what is wrong with it is said in words its maker can act on.
 * why: code/2027-01-01-a-made-fight-is-its-checkpoint
 */
import { standsBy } from './archetypes';
import { ARCH } from './archetypes';
import { CHALLENGE, FOE_ARCH } from './challenge-sizes';
import { BOONS, CHALLENGES, FEELINGS, FLOORS, LAYOUTS, PLACES, SHAPES, WHOM, type Act, type Challenge, type Door, type Effect, type Foe, type Foes, type Group, type Guess, type Hall, type Part, type Spot, type Thing, type When } from './challenges';
import { len } from './geom';
import { PIECE, inRooms, layRooms, pieceWalls, timesOf, wonByAct } from './set-piece';
import { POST_DOORS } from './post';
import { THORNS } from './thorns';
import { cosTurns, sinTurns } from './trig';
import { TWISTS } from './twists';
import { wallAt } from './walls';
import { MAX_BODIES, MAX_SEATS, MAX_WALLS, type World } from './world';

const TAG = 'made:';
/** A fight's number in a world's state when it is a made one (World.made), past all that are listed. */
export const MADE = 254;
/** The longest a fight may be, as text. */
export const MADE_MOST = 12000;
/** What a made fight can't have: these need a field laid out by hand. */
const BY_HAND = ['push', 'outside', 'step', 'hedge', 'post', 'hatch', 'water', 'next', 'look', 'mine', 'past', 'straw'];

/** Thrown while a fight is read, and caught there. */
class Flaw extends Error {}
type Obj = Record<string, unknown>;
const no = (what: string): never => { throw new Flaw(what); };
const obj = (v: unknown, at: string): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : no(`${at} should be an object`));
const list = (v: unknown, at: string, least: number, most: number): unknown[] => (Array.isArray(v) && v.length >= least && v.length <= most ? v : no(`${at} should be a list of ${least} to ${most}`));
const num = (v: unknown, at: string, lo: number, hi: number, whole = false): number => (typeof v === 'number' && v >= lo && v <= hi && (!whole || Number.isInteger(v)) ? v + 0 : no(`${at} should be a ${whole ? 'whole ' : ''}number from ${lo} to ${hi}`));
const text = (v: unknown, at: string, most: number): string => (typeof v === 'string' && v.trim() && v.length <= most && !/\p{Cc}/u.test(v) ? v.trim() : no(`${at} should be text of 1 to ${most} characters on one line`));
const one = <K extends string>(v: unknown, at: string, of: readonly K[]): K => (of.includes(v as K) ? (v as K) : no(`${at} is ${JSON.stringify(v)}; it can be ${of.join(', ')}`));
const only = (v: Obj, at: string, known: readonly string[]): void => { for (const k of Object.keys(v)) if (!known.includes(k)) no(BY_HAND.includes(k) ? `${k}: only a fight in the list can have it` : `${at} has an unknown field ${JSON.stringify(k.slice(0, 40))}; known are ${known.join(', ')}`); };

const ELEMENTS = ['fire', 'cold', 'life', 'shield'] as const, RUNES = ['water', 'life', 'shield', 'cold', 'lightning', 'arcane', 'earth', 'fire', 'sigil'] as const;
const PRESSURES = ['close', 'far', 'room', 'escape', 'react', 'cover', 'helped', 'grows', 'habit'] as const;
const FOES = Object.keys(FOE_ARCH) as Foe[], FIELD = { x: 31, y: 21 };

function foes(v: unknown, at: string, least = 1): Foes[] {
  return list(v, at, least, 60).map((q, k): Foes => {
    const [who, x, y, el, ...more] = list(q, `${at}[${k}]`, 3, 4), here = `${at}[${k}]`;
    if (more.length) no(`${here} is [who, x, y, element]`);
    const spot = [one(who, `${here}: who`, FOES), num(x, `${here}: x`, -FIELD.x, FIELD.x), num(y, `${here}: y`, -FIELD.y, FIELD.y)] as const;
    return el === undefined ? spot : [...spot, one(el, `${here}: element`, ELEMENTS)];
  });
}
const lines = (v: unknown, at: string): [number, number, number, number][] => list(v, at, 1, MAX_WALLS / 4).map((q, k) => {
  const l = list(q, `${at}[${k}]`, 4, 4).map((n) => num(n, `${at}[${k}]`, -40, 40)) as [number, number, number, number];
  return len(l[2] - l[0], l[3] - l[1]) < 0.3 ? no(`${at}[${k}] has no length`) : l;
});
function group(v: unknown, k: number): Group {
  const g = obj(v, `groups[${k}]`), at = `groups[${k}]`;
  only(g, at, ['who', 'left', 'at']);
  if (!k && (g.left !== undefined || g.at !== undefined)) no('groups[0] is there from the start: it has neither left nor at');
  return { who: foes(g.who, `${at}.who`), ...(g.left === undefined ? {} : { left: num(g.left, `${at}.left`, 0, 60, true) }), ...(g.at === undefined ? {} : { at: num(g.at, `${at}.at`, 1, 600) }) };
}
function guess(v: unknown): Guess {
  const g = obj(v, 'guess'), five = (k: string): number => num(g[k], `guess.${k}`, 1, 5, true);
  only(g, 'guess', ['looks', 'hard', 'fun', 'choice', 'why']);
  return { looks: five('looks'), hard: five('hard'), fun: five('fun'), choice: text(g.choice, 'guess.choice', 400), why: text(g.why, 'guess.why', 800) };
}

const spot = (v: unknown, at: string): Spot => { const [x, y] = list(v, at, 2, 2); return [num(x, `${at}: x`, -FIELD.x, FIELD.x), num(y, `${at}: y`, -FIELD.y, FIELD.y)]; };
const three = (v: unknown, at: string, lo: number, hi: number): readonly [number, number, number] => { const q = list(v, at, 3, 3).map((n) => num(n, at, lo, hi)); return [q[0], q[1], q[2]]; };
/** A field where it is given. */
const maybe = <K extends string, V>(o: Obj, k: K, read: (v: unknown) => V): { [Q in K]?: V } => (o[k] === undefined ? {} : { [k]: read(o[k]) } as { [Q in K]?: V });
const yes = <K extends string>(o: Obj, k: K, at: string): { [Q in K]?: true } => (o[k] === undefined || o[k] === false ? {} : o[k] === true ? { [k]: true } as { [Q in K]?: true } : no(`${at}.${k} is true or left out`));
const name = (v: unknown, at: string): string => { const t = text(v, at, 30); return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(t) ? t : no(`${at} should be lower-case words with dashes`); };
const twice = (ids: readonly (string | undefined)[], at: string): void => { const q = ids.find((d, k) => d !== undefined && ids.indexOf(d) !== k); if (q) no(`${at} has two with the id ${q}`); };

function part(v: unknown, at: string): Part {
  const p = obj(v, at); only(p, at, ['shape', 'size', 'at', 'color', 'turn', 'glows']);
  return { shape: one(p.shape, `${at}.shape`, SHAPES), size: three(p.size, `${at}.size`, 0.02, 12), ...maybe(p, 'at', (q) => three(q, `${at}.at`, -8, 8)), color: typeof p.color === 'string' && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : no(`${at}.color should be as #d84a2e`), ...maybe(p, 'turn', (q) => three(q, `${at}.turn`, -360, 360)), ...yes(p, 'glows', at) };
}
function thing(v: unknown, k: number): Thing {
  const at = `things[${k}]`, t = obj(v, at); only(t, at, ['id', 'parts', 'at', 'label', 'near', 'lies', 'again', 'solid', 'moves']);
  if (t.solid !== undefined && t.at === undefined) no(`${at} is solid, so it needs at`);
  return {
    id: name(t.id, `${at}.id`), parts: list(t.parts, `${at}.parts`, 1, 12).map((p, q) => part(p, `${at}.parts[${q}]`)), ...maybe(t, 'at', (q) => list(q, `${at}.at, a list of places`, 1, 24).map((s, n) => spot(s, `${at}.at[${n}]`))), ...maybe(t, 'label', (q) => text(q, `${at}.label`, 40)),
    ...maybe(t, 'near', (q) => num(q, `${at}.near`, 0.5, 8)), ...maybe(t, 'lies', (q) => num(q, `${at}.lies`, 1, PIECE.longest)), ...maybe(t, 'again', (q) => num(q, `${at}.again`, 1, PIECE.longest)), ...maybe(t, 'solid', (q) => num(q, `${at}.solid`, 0.8, 4)), ...maybe(t, 'moves', (q) => one(q, `${at}.moves`, ['spins', 'bobs', 'floats'] as const)),
  };
}
function when(v: unknown, at: string): When {
  const q = obj(v, at), keys = ['at', 'take', 'stand', 'falls', 'left', 'hurt', 'after'] as const, by = keys.filter((k) => q[k] !== undefined), secs = (lo: number): number => num(q.secs, `${at}.secs`, lo, PIECE.longest);
  if (by.length !== 1) no(`${at} should have one of ${keys.join(', ')}`);
  only(q, at, [by[0], ...({ at: ['every'], stand: ['secs'], falls: ['nth'], after: ['secs'] } as Record<string, string[]>)[by[0]] ?? []]);
  switch (by[0]) {
    case 'at': return { at: num(q.at, `${at}.at`, 0, PIECE.longest), ...maybe(q, 'every', (n) => num(n, `${at}.every`, 1, PIECE.longest)) };
    case 'take': return { take: name(q.take, `${at}.take`) };
    case 'stand': return { stand: name(q.stand, `${at}.stand`), secs: secs(0) };
    case 'falls': return { falls: one(q.falls, `${at}.falls`, ['any', ...FOES]), ...maybe(q, 'nth', (n) => num(n, `${at}.nth`, 1, 60, true)) };
    case 'left': return { left: num(q.left, `${at}.left`, 0, 60, true) };
    case 'hurt': return { hurt: num(q.hurt, `${at}.hurt`, 0.05, 1) };
    default: return { after: name(q.after, `${at}.after`), secs: secs(0) };
  }
}
function effect(v: unknown, at: string): Effect {
  const e = obj(v, at), to = (): { to?: (typeof WHOM)[number] } => maybe(e, 'to', (q) => one(q, `${at}.to`, WHOM)), known = (...k: string[]): void => only(e, at, ['do', ...k]), here = (): { at?: Spot } => maybe(e, 'at', (q) => spot(q, `${at}.at`)), warn = (): { warn?: number } => maybe(e, 'warn', (n) => num(n, `${at}.warn`, 0.5, 30));
  const does = one(e.do, `${at}.do`, ['heal', 'refill', 'boon', 'bring', 'blast', 'put', 'clear', 'open', 'shut', 'say', 'win']);
  switch (does) {
    case 'heal': known('health', 'to'); return { do: does, health: num(e.health, `${at}.health`, 1, 1000), ...to() };
    case 'refill': known('runes', 'to'); return { do: does, ...maybe(e, 'runes', (r) => list(r, `${at}.runes`, 1, RUNES.length).map((q) => one(q, `${at}.runes`, RUNES))), ...to() };
    case 'boon': { known('kind', 'by', 'secs', 'to'); const kind = one(e.kind, `${at}.kind`, BOONS); return { do: does, kind, by: kind === 'mend' ? num(e.by, `${at}.by (health a second)`, -30, 100) : kind === 'pace' ? num(e.by, `${at}.by (a factor)`, 0.4, 2) : num(e.by, `${at}.by (a factor)`, 0, PIECE.most), secs: num(e.secs, `${at}.secs`, 1, PIECE.longest), ...to() }; }
    case 'bring': known('who', 'warn', 'here'); return { do: does, who: foes(e.who, `${at}.who`), ...warn(), ...yes(e, 'here', at) };
    case 'blast': known('harm', 'wide', 'at', 'warn'); return { do: does, harm: num(e.harm, `${at}.harm`, 1, 500), wide: num(e.wide, `${at}.wide`, 0.5, 10), ...here(), ...warn() };
    case 'put': known('thing', 'at'); return { do: does, thing: name(e.thing, `${at}.thing`), ...here() };
    case 'clear': known('thing'); return { do: does, thing: name(e.thing, `${at}.thing`) };
    case 'open': case 'shut': known('door'); return { do: does, door: name(e.door, `${at}.door`) };
    case 'say': known('text'); return { do: does, text: text(e.text, `${at}.text`, 120) };
    case 'win': known(); return { do: does };
  }
}
function act(v: unknown, k: number): Act {
  const at = `acts[${k}]`, a = obj(v, at); only(a, at, ['id', 'when', 'times', 'does']);
  return { ...maybe(a, 'id', (q) => name(q, `${at}.id`)), when: when(a.when, `${at}.when`), ...maybe(a, 'times', (n) => num(n, `${at}.times`, 1, 999, true)), does: list(a.does, `${at}.does`, 1, 8).map((e, q) => effect(e, `${at}.does[${q}]`)) };
}
function hall(v: unknown, k: number): Hall {
  const at = `rooms[${k}]`, r = obj(v, at); only(r, at, ['from', 'to', 'floor']);
  const from = spot(r.from, `${at}.from`), to = spot(r.to, `${at}.to`);
  if (to[0] - from[0] < 3 || to[1] - from[1] < 3) no(`${at} goes from its upper left corner to its lower right one, 3 u or more each way`);
  return { from, to, ...maybe(r, 'floor', (q) => one(q, `${at}.floor`, FLOORS)) };
}
function door(v: unknown, k: number): Door {
  const at = `doors[${k}]`, d = obj(v, at); only(d, at, ['at', 'wide', 'id', 'shut', 'bar']);
  const q = { at: spot(d.at, `${at}.at`), ...maybe(d, 'wide', (n) => num(n, `${at}.wide`, 1.6, 12)), ...maybe(d, 'id', (i) => name(i, `${at}.id`)), ...yes(d, 'shut', at), ...maybe(d, 'bar', (b) => spot(b, `${at}.bar`)) };
  if (q.bar) { const far = len(q.bar[0] - q.at[0], q.bar[1] - q.at[1]); if (far < 1 || far > (q.wide ?? 3) / 2 + 2.5) no(`${at}.bar should be a step or two from the door, on the side it is barred from`); }
  return q;
}
/** Its rooms, things and acts, and that each names what there is. */
function setPiece(f: Obj, has: (k: string) => boolean): Pick<Challenge, 'rooms' | 'doors' | 'dark' | 'things' | 'acts'> {
  const rooms = has('rooms') ? list(f.rooms, 'rooms', 1, 12).map(hall) : undefined, doors = has('doors') ? list(f.doors, 'doors', 1, PIECE.doors).map(door) : undefined, things = has('things') ? list(f.things, 'things', 1, PIECE.kinds).map(thing) : undefined, acts = has('acts') ? list(f.acts, 'acts', 1, PIECE.acts).map(act) : undefined;
  twice(things?.map((t) => t.id) ?? [], 'things'); twice(acts?.map((a) => a.id) ?? [], 'acts'); twice(doors?.map((d) => d.id) ?? [], 'doors');
  const a = things?.reduce((n, t) => n + (t.at?.length ?? 0), 0) ?? 0;
  if (a > PIECE.things - 16) no(`${a} things on the ground at once are too many: ${PIECE.things - 16} at most`);
  if ((doors ?? []).filter((d) => d.bar).length > POST_DOORS) no(`only ${POST_DOORS} doors can have a bar`);
  if (rooms && doors) layRooms(rooms, doors).doors.forEach((l, k) => { if (!l) no(`doors[${k}] at ${doors[k].at.join(', ')} is in no wall, or is too wide for it: its middle has to be on a side of a room`); });
  const thingOf = (id: string, at: string): Thing => things?.find((t) => t.id === id) ?? no(`${at}: there is no thing ${id}`);
  (acts ?? []).forEach((q, k) => {
    const at = `acts[${k}]`, w = q.when;
    if ('take' in w && thingOf(w.take, at).solid) no(`${at}: ${w.take} is solid, so nobody can walk onto it: stand by it instead`);
    if ('stand' in w) { const t = thingOf(w.stand, at); if (t.solid && (t.near ?? PIECE.near) < t.solid / 2 + 0.8) no(`${at}: ${w.stand} is solid and ${t.solid} wide, so its near has to be ${t.solid / 2 + 0.8} or more`); }
    if ('after' in w && !acts!.some((a) => a.id === w.after)) no(`${at}: there is no act ${w.after}`);
    q.does.forEach((e, n) => {
      const here = `${at}.does[${n}]`;
      if (e.do === 'put' || e.do === 'clear') { if (thingOf(e.thing, here).solid) no(`${here}: ${e.thing} is solid, so it stays where it is`); }
      if ((e.do === 'open' || e.do === 'shut') && !doors?.some((d) => d.id === e.door)) no(`${here}: there is no door with the id ${e.door}`);
    });
  });
  return { ...(rooms ? { rooms } : {}), ...(doors ? { doors } : {}), ...(has('dark') ? yes(f, 'dark', 'the fight') : {}), ...(things ? { things } : {}), ...(acts ? { acts } : {}) };
}

/** `layout` (one of LAYOUTS, moved by `shift`) may stand for `rocks` and `indoors`. */
function build(v: unknown): Challenge {
  const f = obj(v, 'the fight'), has = (k: string): boolean => f[k] !== undefined && f[k] !== false, flag = <K extends string>(k: K): { [Q in K]?: true } => (has(k) ? (f[k] === true ? { [k]: true } as { [Q in K]?: true } : no(`${k} is true or left out`)) : {});
  only(f, 'the fight', ['id', 'name', 'made', 'place', 'start', 'layout', 'shift', 'rocks', 'indoors', 'thorns', 'sees', 'sudden', 'ready', 'spent', 'hurls', 'twist', 'rule', 'roams', 'again', 'sends', 'stone', 'might', 'tough', 'rooms', 'doors', 'dark', 'night', 'things', 'acts', 'groups', 'aim', 'players', 'guess']);
  const id = text(f.id, 'id', 50), ground = has('layout') ? LAYOUTS[one(f.layout, 'layout', Object.keys(LAYOUTS))] : undefined;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) no('id should be lower-case words with dashes');
  if (!id.startsWith('gm-') && id.length > 47) no('id should be 47 characters at most: gm- comes before it');
  if (ground && (has('rocks') || has('indoors'))) no('layout brings its own rocks: leave out rocks and indoors');
  if (has('rooms') && (ground || has('indoors'))) no('rooms have walls of their own, which stop spells: leave out layout and indoors');
  if (has('rooms') && has('roams')) no('roams brings later groups from wherever the wizards are, which may be outside the rooms: give them places, or bring them by an act');
  if (!has('rooms') && (has('doors') || has('dark'))) no('doors and dark belong to rooms');
  const set = setPiece(f, has);
  const [dx, dy] = has('shift') ? list(f.shift, 'shift', 2, 2).map((n) => num(n, 'shift', -20, 20)) : [0, 0];
  const rocks = ground?.rocks?.map(([a, b, c, d]): [number, number, number, number] => [a + dx, b + dy, c + dx, d + dy]) ?? (has('rocks') ? lines(f.rocks, 'rocks') : undefined);
  const start = has('start') ? list(f.start, 'start', 2, 2).map((n, k) => num(n, 'start', k ? -FIELD.y : -FIELD.x, k ? FIELD.y : FIELD.x)) : ground ? [dx, 4 + dy] : undefined;
  const twist = has('twist') ? list([f.twist].flat(), 'twist', 1, 3).map((t) => one(t, 'twist', TWISTS.filter((k) => !BY_HAND.includes(k)))) : undefined;
  if (has('sudden') && f.ready !== undefined) no('sudden sends them at once and ready gives time first: only one of them');
  if ((twist || ground?.indoors || has('indoors') || set.rooms || set.acts || f.ready !== undefined) && !has('rule')) no('rule is missing: the player has to be told of a twist, of walls that stop spells, of what things and acts do, and of time to make ready');
  const groups = list(f.groups, 'groups', 1, 20).map(group);
  let stone: Challenge['stone'];
  if (has('stone')) {
    const s = obj(f.stone, 'stone'); only(s, 'stone', ['needs', 'runes']);
    if (!twist?.includes('stone') || groups.length < 4) no('stone belongs to the twist stone, with at least four groups: the last three come again and again');
    stone = { needs: num(s.needs, 'stone.needs', 5, 300), runes: num(s.runes, 'stone.runes', 0.5, 5) };
  } else if (twist?.includes('stone') && groups.length < 2) no('the twist stone needs a second group: those after the first come again and again');
  let might: Challenge['might'];
  if (has('might')) {
    const m = obj(f.might, 'might'); only(m, 'might', ['at', 'stays']);
    if (!twist?.includes('might')) no('might belongs to the twist might');
    const at = list(m.at, 'might.at', 1, 8).map((q, k): readonly [number, number] => { const [x, y] = list(q, `might.at[${k}]`, 2, 2); return [num(x, `might.at[${k}]: x`, -FIELD.x, FIELD.x), num(y, `might.at[${k}]: y`, -FIELD.y, FIELD.y)]; });
    if (m.stays !== undefined && at.length < 2) no('might.stays is how long the ring stays before it goes on: that needs a second place');
    might = { at, ...(m.stays === undefined ? {} : { stays: num(m.stays, 'might.stays', 5, 120) }) };
  } else if (twist?.includes('might')) no('the twist might needs might: { at: [[x, y], ...] }, where its ring is');
  let spent: Challenge['spent'], again: Challenge['again'], aim: Challenge['aim'];
  if (has('spent')) { const s = obj(f.spent, 'spent'); only(s, 'spent', ['conc', 'runes']); spent = { conc: num(s.conc, 'spent.conc', 0, 1000), runes: list(s.runes, 'spent.runes', 0, RUNES.length).map((e) => one(e, 'spent.runes', RUNES)) as NonNullable<Challenge['spent']>['runes'] }; }
  if (has('again')) { const a = obj(f.again, 'again'); only(a, 'again', ['every', 'who']); if (!groups.some((g) => g.who.some(([who]) => who === 'necromancer'))) no('again lasts as long as a necromancer stands, and there is none'); if (!twist) no('again needs a twist'); again = { every: num(a.every, 'again.every', 3, 120), who: foes(a.who, 'again.who') }; }
  let sends: Challenge['sends'];
  if (has('sends')) {
    const q = obj(f.sends, 'sends'); only(q, 'sends', ['while', 'every', 'most', 'groups']);
    const by = one(q.while, 'sends.while', Object.keys(FOE_ARCH) as Foe[]), more = list(q.groups, 'sends.groups', 1, 8).map((g, k) => foes(g, `sends.groups[${k}]`));
    if (!groups.some((g) => g.who.some(([who]) => who === by))) no(`sends lasts as long as a ${by} stands, and there is none`);
    if (standsBy(FOE_ARCH[by])) no(`a ${by} doesn't have to be beaten, so it can't be the one of sends.while`);
    const like = groups.flatMap((g) => g.who).find(([who]) => who !== by && FOE_ARCH[who] === FOE_ARCH[by]);
    if (like) no(`${like[0]} and ${by} count as one kind for sends: leave one of them out`);
    if (more.some((g) => g.some(([who]) => FOE_ARCH[who] === FOE_ARCH[by]))) no(`whoever sends.groups brings can't be a ${by}: it would never end`);
    if (!has('rule')) no('rule is missing: the player has to be told that more come for as long as they stand');
    sends = { while: by, every: num(q.every, 'sends.every', 3, 120), most: num(q.most, 'sends.most', 1, 40, true), groups: more };
  }
  if (has('aim')) { const a = obj(f.aim, 'aim'); only(a, 'aim', ['feel', 'most', 'beside']); aim = { feel: one(a.feel, 'aim.feel', FEELINGS), most: one(a.most, 'aim.most', PRESSURES), ...(a.beside === undefined ? {} : { beside: one(a.beside, 'aim.beside', PRESSURES) }) }; }
  return {
    id: id.startsWith('gm-') ? id : `gm-${id}`, name: text(f.name, 'name', 40), ...(has('made') ? { made: /^\d{4}-\d\d-\d\d$/.test(String(f.made)) ? String(f.made) : no('made is a day, as 2027-01-31') } : {}), place: one(f.place, 'place', Object.keys(PLACES) as (keyof typeof PLACES)[]),
    ...(start ? { start: [start[0], start[1]] as const } : {}), ...(rocks ? { rocks } : {}), ...(ground?.indoors ? { indoors: true as const } : flag('indoors')), ...flag('night'), ...(has('thorns') ? { thorns: lines(f.thorns, 'thorns') } : {}),
    ...(f.sees === undefined ? {} : { sees: num(f.sees, 'sees', 1, 30) }), ...flag('sudden'), ...(f.ready === undefined ? {} : { ready: num(f.ready, 'ready', 1, 120) }), ...(spent ? { spent } : {}), ...flag('hurls'), ...(twist ? { twist } : {}), ...(has('rule') ? { rule: text(f.rule, 'rule', 400) } : {}),
    ...flag('roams'), ...(again ? { again } : {}), ...(sends ? { sends } : {}), ...(stone ? { stone } : {}), ...(might ? { might } : {}), ...set, ...(f.tough === undefined ? {} : { tough: num(f.tough, 'tough', 0.25, 4) }), groups, ...(aim ? { aim } : {}), ...(has('players') && num(f.players, 'players', 1, 2, true) === 2 ? { players: 2 as const } : {}), guess: guess(f.guess),
  };
}

/** A fight from text or parsed JSON, in its one written form; or what is wrong with it. */
export function readMade(v: unknown): Challenge | string {
  try {
    if (typeof v === 'string') { if (v.length > MADE_MOST) return `longer than ${MADE_MOST} characters`; v = JSON.parse(v); }
    const f = build(v), whole = JSON.stringify({ made: '2000-01-01', ...f });
    if (whole.length > MADE_MOST) return `longer than ${MADE_MOST} characters as it is kept`;
    // (what a layout and its shift came to has to pass as well: a fight is read again from its checkpoint)
    build(JSON.parse(whole));
    return f;
  } catch (e) { if (e instanceof Flaw) return e.message; if (e instanceof SyntaxError) return `not JSON: ${e.message}`; throw e; }
}

/** The last few made fights and their checkpoints, so that every go at one finds the same object. It only saves reading them again: no step depends on what is in it. */
const kept: { checkpoint: string; fight: Challenge }[] = [];
const KEEP = 24;
const keep = (checkpoint: string, fight: Challenge): void => { if (kept.length >= KEEP) kept.shift(); kept.push({ checkpoint, fight }); };
/** The fight a checkpoint holds whole, or none. */
export function madeFight(checkpoint?: string): Challenge | undefined {
  if (!checkpoint?.startsWith(TAG)) return undefined;
  const had = kept.find((q) => q.checkpoint === checkpoint);
  if (had) return had.fight;
  const f = readMade(checkpoint.slice(TAG.length));
  if (typeof f === 'string') return undefined;
  keep(checkpoint, f);
  return f;
}
export const isMade = (f: Challenge): boolean => !CHALLENGES.includes(f);
/** Where the fights' room begins this fight: a listed one by its id, a made one whole. (Asked for every tick by what keeps a save and a log.) */
export function checkpointOf(f: Challenge): string {
  if (!isMade(f)) return f.id;
  const had = kept.find((q) => q.fight === f);
  if (had) return had.checkpoint;
  const text = TAG + JSON.stringify(f);
  keep(text, f);
  return text;
}

/** How far x, y is from a line, u. */
function offLine(x: number, y: number, [x1, y1, x2, y2]: readonly [number, number, number, number]): number {
  const dx = x2 - x1, dy = y2 - y1, k = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return len(x - x1 - k * dx, y - y1 - k * dy);
}
type Flat = readonly [number, number, number, number];
/** The ground of a fight that the wizards can get to, by these walls: a step of 1 u at a time from the start. */
function ways(f: Challenge, walls: readonly Flat[]): (x: number, y: number) => boolean {
  const [sx, sy] = f.start ?? [0, 0], W = FIELD.x * 2 + 5, H = FIELD.y * 2 + 5, X = (k: number): number => k - FIELD.x - 2, Y = (k: number): number => k - FIELD.y - 2;
  const seen = new Uint8Array(W * H), at = (x: number, y: number): number => Math.round(x + FIELD.x + 2) + W * Math.round(y + FIELD.y + 2), crosses = (ax: number, ay: number, bx: number, by: number): boolean => walls.some(([x1, y1, x2, y2]) => (ax === bx ? y1 === y2 && ax >= Math.min(x1, x2) && ax <= Math.max(x1, x2) && (y1 - ay) * (y1 - by) <= 0 : x1 === x2 && ay >= Math.min(y1, y2) && ay <= Math.max(y1, y2) && (x1 - ax) * (x1 - bx) <= 0));
  const next = [at(sx, sy)]; seen[next[0]] = 1;
  while (next.length) {
    const k = next.pop()!, cx = k % W, cy = Math.floor(k / W);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy, q = nx + ny * W; if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[q] || crosses(X(cx) + 0.01, Y(cy) + 0.01, X(nx) + 0.01, Y(ny) + 0.01)) continue; seen[q] = 1; next.push(q); }
  }
  return (x, y) => seen[at(x, y)] === 1;
}
/** What in a fight can ever happen, and where the wizards can get to once all of it has: an act may open the gate to the thing that another waits for. */
function within(f: Challenge): { acts: boolean[]; reach: (x: number, y: number) => boolean } {
  const acts = f.acts ?? [], can = acts.map(() => false), doors = f.doors ?? [], laid = f.rooms ? layRooms(f.rooms, doors).doors : [], opens = (id?: string): boolean => !!id && acts.some((a, k) => can[k] && a.does.some((e) => e.do === 'open' && e.door === id));
  let reach: (x: number, y: number) => boolean = () => true;
  for (let more = true; more;) {
    more = false;
    // (a door with a bar can be opened from its side, and brutes break it)
    if (f.rooms) reach = ways(f, [...pieceWalls(f), ...doors.flatMap((d, k) => (d.shut && !d.bar && !opens(d.id) ? [laid[k]!] : []))]);
    // (a solid thing is stood by from outside its sides)
    const by = (t: Thing, [x, y]: Spot): boolean => { if (!t.solid) return reach(x, y); const d = Math.max(t.solid / 2 + 0.6, (t.near ?? PIECE.near) - 0.3); return [[d, 0], [-d, 0], [0, d], [0, -d]].some(([a, b]) => reach(x + a, y + b)); };
    const there = (id: string): boolean => !!f.things?.some((t) => t.id === id && t.at?.some((at) => by(t, at))) || acts.some((a, k) => can[k] && a.does.some((e) => e.do === 'put' && e.thing === id && (!e.at || reach(...e.at))));
    const who = [...f.groups.flatMap((g) => g.who), ...acts.flatMap((a, k) => (can[k] ? a.does.flatMap((e) => (e.do === 'bring' ? e.who : [])) : []))];
    // (and those who come again and again are as many as it takes)
    const ever = [...f.again?.who ?? [], ...f.sends?.groups.flat() ?? [], ...(f.twist?.includes('stone') ? f.groups.slice(1).flatMap((g) => g.who) : []), ...acts.flatMap((a, k) => (can[k] && timesOf(a) > 1 ? a.does.flatMap((e) => (e.do === 'bring' ? e.who : [])) : []))];
    acts.forEach((a, k) => {
      if (can[k]) return;
      const q = a.when;
      if ('take' in q ? !there(q.take) : 'stand' in q ? !there(q.stand) : 'after' in q ? !acts.some((o, j) => can[j] && o.id === q.after) : 'falls' in q ? !ever.some(([w]) => fallsFor(q.falls, w)) && who.filter(([w]) => fallsFor(q.falls, w)).length < (q.nth ?? 1) : false) return;
      can[k] = more = true;
    });
  }
  return { acts: can, reach };
}
const fallsFor = (falls: string, who: string): boolean => (falls === 'any' ? !standsBy(FOE_ARCH[who as keyof typeof FOE_ARCH]) : FOE_ARCH[who as keyof typeof FOE_ARCH] === FOE_ARCH[falls as keyof typeof FOE_ARCH] && (who === falls || FOE_ARCH[who as keyof typeof FOE_ARCH] !== ARCH.rival));
/** Does somebody who falls bring as many more as it takes to bring them again, with no end to it? */
const endless = (f: Challenge): boolean => !wonByAct(f) && !!f.acts?.some(({ when: q, times, does }) => times === undefined && 'falls' in q && does.reduce((n, e) => n + (e.do === 'bring' ? e.who.filter(([w]) => fallsFor(q.falls, w)).length : 0), 0) >= (q.nth ?? 1));
/** What is wrong with where a fight's rooms are: something of the place stands in one, or a part of them has no way in. */
function pieceGround(f: Challenge, w: World, out: string[], reach: (x: number, y: number) => boolean): void {
  const [px, py] = PLACES[f.place], rooms = f.rooms!;
  rooms.forEach((r, n) => {
    for (let y = r.from[1] + 1; y < r.to[1]; y++) for (let x = r.from[0] + 1; x < r.to[0]; x++) if (wallAt(w, px + x, py + y, 0.5, -1, true) >= 0) { out.push(`something of the ${f.place} stands in rooms[${n}], at ${Math.round(x)}, ${Math.round(y)}: move or shrink the room`); return; }
  });
  const shut = (who: string, x: number, y: number): void => { if (!reach(x, y)) out.push(`${who} at ${x}, ${y} has no way to the wizards: a door is missing, or a shut one that no act can open`); };
  for (const [who, x, y] of f.groups.flatMap((g) => g.who)) shut(who, x, y);
  for (const e of (f.acts ?? []).flatMap((a) => a.does)) if (e.do === 'bring' && !e.here) for (const [who, x, y] of e.who) shut(who, x, y);
  for (const t of f.things ?? []) if (!t.solid && f.acts?.some((a) => ('take' in a.when && a.when.take === t.id) || ('stand' in a.when && a.when.stand === t.id))) for (const [x, y] of t.at ?? []) shut(t.id, x, y);
}
/**
 * What is wrong with where a fight has everybody: in rock, in a tree, out of sight at the start, in sight as they come, or too many. `w`: the fights' room with no fight on.
 * The listed fights are held to the same (made.test.ts).
 */
export function fightFlaws(f: Challenge, w: World): string[] {
  const out: string[] = [], [px, py] = PLACES[f.place], [sx, sy] = f.start ?? [0, 0], brought = (f.acts ?? []).flatMap((a) => a.does.flatMap((e) => (e.do === 'bring' ? [e] : []))), all = [...f.groups.flatMap((g) => g.who), ...brought.flatMap((e) => e.who)], { rows } = w.def.height!, sees = CHALLENGE.sees;
  const level = (x: number, y: number): string | undefined => rows[Math.floor((y + w.def.h / 2) * 2)]?.[Math.floor((x + w.def.w / 2) * 2)];
  const own = pieceWalls(f), closed = f.rooms ? layRooms(f.rooms, f.doors ?? []).doors.flatMap((l, k) => (l && f.doors![k].shut ? [l] : [])) : [], walls = [...f.rocks ?? [], ...own, ...closed, ...f.thorns ?? []], pieces = (f.rocks?.length ?? 0) + own.length + (f.doors?.length ?? 0) + (f.thorns ?? []).reduce((n, [x1, y1, x2, y2]) => n + Math.ceil(len(x2 - x1, y2 - y1) / THORNS.piece), 0);
  if (pieces > MAX_WALLS / 4) out.push(`${pieces} pieces of wall leave too little room for the wizards' own: ${MAX_WALLS / 4} at most (a thorn is a piece every ${THORNS.piece} u)`);
  if (all.length > ((MAX_BODIES - MAX_SEATS) * 2) / 3) out.push(`${all.length} enemies are too many: ${Math.floor(((MAX_BODIES - MAX_SEATS) * 2) / 3)} at most`);
  if (!f.groups[0].who.some(([who]) => !standsBy(FOE_ARCH[who]))) out.push('the first group has nobody to beat');
  const wrong = (who: string, x: number, y: number): string | undefined =>
    walls.some((l) => offLine(x, y, l) < 0.9) || f.things?.some((t) => t.solid && t.at?.some(([a, b]) => Math.abs(x - a) < t.solid! / 2 && Math.abs(y - b) < t.solid! / 2)) ? 'stands in a wall of the fight' : f.dark && !inRooms(f.rooms!, x, y) ? 'is outside the rooms, where all is dark' : wallAt(w, px + x, py + y, who === 'ballista' ? 1.2 : 0.7, -1, true) >= 0 ? `stands in something at the ${f.place}` : level(px + x, py + y) !== level(px, py) ? `is on other ground than the ${f.place}` : undefined;
  const can = within(f);
  if (f.rooms) pieceGround(f, w, out, can.reach);
  f.acts?.forEach((a, k) => { if (!can.acts[k]) out.push(`acts[${k}] can never happen: what it waits for is never there, never falls that often, or lies behind a door that stays shut`); });
  if (wonByAct(f) && !f.acts!.some((a, k) => can.acts[k] && a.does.some((e) => e.do === 'win'))) out.push('nobody can win it: no act that wins can ever happen');
  if (endless(f)) out.push('nobody can win it: whoever falls brings more, for ever. Give that act times, or the fight an act that wins');
  const taken = all.map(([, x, y]) => [x, y] as const);
  /** The nearest free spot, for whoever can't see the place; who comes later isn't moved nearer the wizards. */
  const free = (who: string, x: number, y: number, later: boolean): string => {
    for (let r = 1; r <= 8; r++) for (let k = 0; k < 16; k++) {
      const qx = Math.round(x + r * cosTurns(k / 16)), qy = Math.round(y + r * sinTurns(k / 16));
      if (Math.abs(qx) > FIELD.x || Math.abs(qy) > FIELD.y || (later && len(qx - sx, qy - sy) < len(x - sx, y - sy)) || wrong(who, qx, qy) || taken.some(([a, b]) => len(a - qx, b - qy) < 1)) continue;
      taken.push([qx, qy]);
      return `: ${qx}, ${qy} is free`;
    }
    return ', and nothing is free near it';
  };
  for (const [x, y] of CHALLENGE.seats) { const what = wrong('a wizard', sx + x, sy + y); if (what) out.push(`a wizard at ${sx + x}, ${sy + y} ${what}: move the start`); }
  f.groups.forEach((g, n) => { for (const [who, x, y] of g.who) { const what = wrong(who, x, y); if (what) out.push(`${who} at ${x}, ${y} ${what}${free(who, x, y, n > 0)}`); } });
  for (const e of brought) if (!e.here) for (const [who, x, y] of e.who) { const what = wrong(who, x, y); if (what) out.push(`${who} at ${x}, ${y} of an act ${what}${free(who, x, y, false)}`); }
  for (const t of f.things ?? []) if (!t.solid) for (const [x, y] of t.at ?? []) { const what = wrong(t.id, x, y); if (what) out.push(`${t.id} at ${x}, ${y} ${what}`); }
  for (const a of f.acts ?? []) for (const e of a.does) if (e.do === 'put' && e.at) { const what = wrong(e.thing, ...e.at); if (what) out.push(`${e.thing} at ${e.at.join(', ')} of an act ${what}`); }
  for (const [x, y] of f.might?.at ?? []) { const what = wrong('the ring of might', x, y); if (what) out.push(`the ring of might at ${x}, ${y} ${what}`); }
  // (these come from either side in turn: challenge.ts)
  const again = [...f.again?.who ?? [], ...(f.water ? [] : f.sends?.groups.flat() ?? [])].flatMap(([who, x, y]) => [[who, x, y], [who, 2 * sx - x, y]] as const);
  for (const [who, x, y] of again) { const what = wrong(who, x, y); if (what) out.push(`${who} at ${x}, ${y} of ${f.sends ? 'sends' : 'again'} ${what}: they come from both sides of the start, so both have to be free`); }
  for (const [who, x, y] of f.groups[0].who) {
    if (!f.rooms && (Math.abs(x - sx) > 21 || y - sy < -19 || y - sy > 10)) out.push(`${who} at ${x}, ${y} is off the screen at the start: within 21 u to the sides of the start (${sx}, ${sy}), 19 above and 10 below`);
    if (!f.sudden && f.ready === undefined && Math.min(...CHALLENGE.seats.slice(0, f.players ?? 1).map(([a, b]) => len(x - sx - a, y - sy - b))) <= (f.sees ?? CHALLENGE.near)) out.push(`${who} at ${x}, ${y} notices the wizards at once: farther than ${f.sees ?? CHALLENGE.near} u from the start${f.players ? ' and from 1.6 u to its right, where the second wizard stands' : ''}, or sudden`);
  }
  if (!f.roams && !f.water) for (const [who, x, y] of [...f.groups.slice(1).flatMap((g) => (g.hatch ? [] : g.who)), ...again]) if (Math.abs(x - sx) < sees.side && y - sy > -sees.up) out.push(`${who} at ${x}, ${y} comes later and would appear in sight: ${sees.side} u or more to a side of the start, or ${sees.up} above it, ${f.rooms ? '' : 'or roams, '}or an act that brings them up out of the ground`);
  return out;
}
