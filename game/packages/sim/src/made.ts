/**
 * Fights that are in no list: the game master makes them while somebody plays (client gm/fights.ts). Such a fight travels as the checkpoint
 * its room begins at, whole, so that whatever can begin a listed fight can begin this one: a door, another go, a recording.
 * It may come from anywhere, so it is read field by field, and what is wrong with it is said in words its maker can act on.
 * why: code/2027-01-01-a-made-fight-is-its-checkpoint
 */
import { standsBy } from './archetypes';
import { CHALLENGE, FOE_ARCH } from './challenge-sizes';
import { CHALLENGES, FEELINGS, LAYOUTS, PLACES, type Challenge, type Foe, type Foes, type Group, type Guess } from './challenges';
import { len } from './geom';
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
const BY_HAND = ['push', 'outside', 'step', 'hedge', 'post', 'hatch'];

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

/** `layout` (one of LAYOUTS, moved by `shift`) may stand for `rocks` and `indoors`. */
function build(v: unknown): Challenge {
  const f = obj(v, 'the fight'), has = (k: string): boolean => f[k] !== undefined && f[k] !== false, flag = <K extends string>(k: K): { [Q in K]?: true } => (has(k) ? (f[k] === true ? { [k]: true } as { [Q in K]?: true } : no(`${k} is true or left out`)) : {});
  only(f, 'the fight', ['id', 'name', 'made', 'place', 'start', 'layout', 'shift', 'rocks', 'indoors', 'thorns', 'sees', 'sudden', 'ready', 'spent', 'hurls', 'twist', 'rule', 'roams', 'again', 'stone', 'might', 'tough', 'groups', 'aim', 'guess']);
  const id = text(f.id, 'id', 50), ground = has('layout') ? LAYOUTS[one(f.layout, 'layout', Object.keys(LAYOUTS))] : undefined;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) no('id should be lower-case words with dashes');
  if (!id.startsWith('gm-') && id.length > 47) no('id should be 47 characters at most: gm- comes before it');
  if (ground && (has('rocks') || has('indoors'))) no('layout brings its own rocks: leave out rocks and indoors');
  const [dx, dy] = has('shift') ? list(f.shift, 'shift', 2, 2).map((n) => num(n, 'shift', -20, 20)) : [0, 0];
  const rocks = ground?.rocks?.map(([a, b, c, d]): [number, number, number, number] => [a + dx, b + dy, c + dx, d + dy]) ?? (has('rocks') ? lines(f.rocks, 'rocks') : undefined);
  const start = has('start') ? list(f.start, 'start', 2, 2).map((n, k) => num(n, 'start', k ? -FIELD.y : -FIELD.x, k ? FIELD.y : FIELD.x)) : ground ? [dx, 4 + dy] : undefined;
  const twist = has('twist') ? list([f.twist].flat(), 'twist', 1, 3).map((t) => one(t, 'twist', TWISTS.filter((k) => !BY_HAND.includes(k)))) : undefined;
  if (has('sudden') && f.ready !== undefined) no('sudden sends them at once and ready gives time first: only one of them');
  if ((twist || ground?.indoors || has('indoors') || f.ready !== undefined) && !has('rule')) no('rule is missing: the player has to be told of a twist, of walls that stop spells, and of time to make ready');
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
  if (has('aim')) { const a = obj(f.aim, 'aim'); only(a, 'aim', ['feel', 'most', 'beside']); aim = { feel: one(a.feel, 'aim.feel', FEELINGS), most: one(a.most, 'aim.most', PRESSURES), ...(a.beside === undefined ? {} : { beside: one(a.beside, 'aim.beside', PRESSURES) }) }; }
  return {
    id: id.startsWith('gm-') ? id : `gm-${id}`, name: text(f.name, 'name', 40), ...(has('made') ? { made: /^\d{4}-\d\d-\d\d$/.test(String(f.made)) ? String(f.made) : no('made is a day, as 2027-01-31') } : {}), place: one(f.place, 'place', Object.keys(PLACES) as (keyof typeof PLACES)[]),
    ...(start ? { start: [start[0], start[1]] as const } : {}), ...(rocks ? { rocks } : {}), ...(ground?.indoors ? { indoors: true as const } : flag('indoors')), ...(has('thorns') ? { thorns: lines(f.thorns, 'thorns') } : {}),
    ...(f.sees === undefined ? {} : { sees: num(f.sees, 'sees', 1, 30) }), ...flag('sudden'), ...(f.ready === undefined ? {} : { ready: num(f.ready, 'ready', 1, 120) }), ...(spent ? { spent } : {}), ...flag('hurls'), ...(twist ? { twist } : {}), ...(has('rule') ? { rule: text(f.rule, 'rule', 400) } : {}),
    ...flag('roams'), ...(again ? { again } : {}), ...(stone ? { stone } : {}), ...(might ? { might } : {}), ...(f.tough === undefined ? {} : { tough: num(f.tough, 'tough', 0.25, 4) }), groups, ...(aim ? { aim } : {}), guess: guess(f.guess),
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
/** A checkpoint that can go to friends: a made fight's is too long for the message that starts a match, which would be refused whole. */
export const forFriends = (checkpoint?: string): string | undefined => (checkpoint?.startsWith(TAG) ? undefined : checkpoint);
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
/**
 * What is wrong with where a fight has everybody: in rock, in a tree, out of sight at the start, in sight as they come, or too many. `w`: the fights' room with no fight on.
 * The listed fights are held to the same (made.test.ts).
 */
export function fightFlaws(f: Challenge, w: World): string[] {
  const out: string[] = [], [px, py] = PLACES[f.place], [sx, sy] = f.start ?? [0, 0], all = f.groups.flatMap((g) => g.who), { rows } = w.def.height!, sees = CHALLENGE.sees;
  const level = (x: number, y: number): string | undefined => rows[Math.floor((y + w.def.h / 2) * 2)]?.[Math.floor((x + w.def.w / 2) * 2)];
  const walls = [...f.rocks ?? [], ...f.thorns ?? []], pieces = (f.rocks?.length ?? 0) + (f.thorns ?? []).reduce((n, [x1, y1, x2, y2]) => n + Math.ceil(len(x2 - x1, y2 - y1) / THORNS.piece), 0);
  if (pieces > MAX_WALLS / 4) out.push(`${pieces} pieces of wall leave too little room for the wizards' own: ${MAX_WALLS / 4} at most (a thorn is a piece every ${THORNS.piece} u)`);
  if (all.length > ((MAX_BODIES - MAX_SEATS) * 2) / 3) out.push(`${all.length} enemies are too many: ${Math.floor(((MAX_BODIES - MAX_SEATS) * 2) / 3)} at most`);
  if (!f.groups[0].who.some(([who]) => !standsBy(FOE_ARCH[who]))) out.push('the first group has nobody to beat');
  const wrong = (who: string, x: number, y: number): string | undefined =>
    walls.some((l) => offLine(x, y, l) < 0.9) ? 'stands in a wall of the fight' : wallAt(w, px + x, py + y, who === 'ballista' ? 1.2 : 0.7, -1, true) >= 0 ? `stands in something at the ${f.place}` : level(px + x, py + y) !== level(px, py) ? `is on other ground than the ${f.place}` : undefined;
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
  for (const [x, y] of f.might?.at ?? []) { const what = wrong('the ring of might', x, y); if (what) out.push(`the ring of might at ${x}, ${y} ${what}`); }
  // (these come from either side in turn: challenge.ts)
  const again = (f.again?.who ?? []).flatMap(([who, x, y]) => [[who, x, y], [who, 2 * sx - x, y]] as const);
  for (const [who, x, y] of again) { const what = wrong(who, x, y); if (what) out.push(`${who} at ${x}, ${y} of again ${what}: they come from both sides of the start, so both have to be free`); }
  for (const [who, x, y] of f.groups[0].who) {
    if (Math.abs(x - sx) > 21 || y - sy < -19 || y - sy > 10) out.push(`${who} at ${x}, ${y} is off the screen at the start: within 21 u to the sides of the start (${sx}, ${sy}), 19 above and 10 below`);
    if (!f.sudden && f.ready === undefined && len(x - sx, y - sy) <= (f.sees ?? CHALLENGE.near)) out.push(`${who} at ${x}, ${y} notices the wizards at once: farther than ${f.sees ?? CHALLENGE.near} u from the start, or sudden`);
  }
  if (!f.roams) for (const [who, x, y] of [...f.groups.slice(1).flatMap((g) => (g.hatch ? [] : g.who)), ...again]) if (Math.abs(x - sx) < sees.side && y - sy > -sees.up) out.push(`${who} at ${x}, ${y} comes later and would appear in sight: ${sees.side} u or more to a side of the start, or ${sees.up} above it, or roams`);
  return out;
}
