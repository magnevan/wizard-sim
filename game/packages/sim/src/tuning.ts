/**
 * Every tunable gameplay number, as one flat list the debug panel and the balance harness use.
 * Entries point into the config tables (config.ts, the archetype table, the wave timings), so
 * setting one changes the game on the next tick, and `overrides()` lists what differs from the
 * defaults as a JSON-able map you can paste back into config.ts.
 *
 * Determinism: the tables are part of the rules. Two peers (or a replay) agree only if they run
 * the same overrides, so `tuningHash()` names a tuning; a replay or a lockstep session should
 * carry it. Tuning live is a local, dev-only thing until then.
 *
 * What each one does and what changes with it is written in the client (client/src/tune/notes.ts), which loads with the panel.
 */
import { ARCHETYPES } from './archetypes';
import { ARMS, BODY, CAMPAIGN, CAMPING, CASTERS, CASTING, CHARGE, COMBAT, DAMAGE, DISPEL, DISRUPT, FAN, FRIENDLY, FRONT, GEAR, GUARD_STOPS, HUNT, JOBS, LENGTHS, NAV, OPENING, PARTY, PERKS, RHYTHM, RUNES, SHAPES, SHIELD, SINK, SIPHON, STATUS, STORM, STRUCT, SURFACE, TIDE, TIRED, WEAR, WEATHER } from './config';
import { WAVE_TIMES } from './waves';

export interface Tunable {
  id: string;
  group: string;
  label: string;
  def: number;
  min: number;
  max: number;
  step: number;
  get(): number;
  set(v: number): void;
}

const list: Tunable[] = [];
let revision = 0;

/** Goes up whenever a tunable is set: a cheap way to see that the tuning may have changed. */
export function tuningRevision(): number { return revision; }

function range(def: number): [number, number, number] {
  if (def === 0) return [0, 20, 0.5];
  if (Number.isInteger(def) && def >= 2) return [0, Math.max(10, def * 4), 1];
  if (def < 0.1) return [0, def * 5, 0.001];
  if (def < 1) return [0, Math.max(1, def * 4), 0.01];
  return [0, def * 4, 0.05];
}

function add(id: string, group: string, obj: Record<string, unknown>, key: string, span?: [number, number, number]): void {
  const def = obj[key] as number;
  const [min, max, step] = span ?? range(def);
  list.push({
    id, group, label: id.split('.').slice(1).join(' '), def, min, max, step,
    get: () => obj[key] as number,
    set: (v: number) => { obj[key] = v; revision++; },
  });
}

/**
 * Numbers with nothing to tune. Shield and Sigil have no rune pool (CASTING), Ice and Steam are made of other runes, and
 * these four deal no damage of their own; no spell sends Shield's rolling wave or a loose volley of ice shards any more; no
 * weapon falls back on the default swing or the wand's reach; every shot that hits sets its own radius; a barrier holds as
 * long as its caster's Concentration, not by its health; the Mirror buckler never wears; the Healing hands' Strike heals;
 * the archer's arrow doesn't throw, nor a pot; the horn blower and the drummer strike nobody; and the two Refs only repeat their Rates.
 */
const UNUSED: readonly string[] = ['shapes.shardRange', 'shapes.swingHalfAngle', 'structures.reach.arcane', 'structures.waveRange', 'structures.waveHalf', 'structures.waveHalfPerRune', 'structures.shove', 'structures.energyHp', 'structures.energyHpPerRune', 'shapes.missileRadius',
  'arms.hp.mirror', 'arms.blowDmg.life', 'arms.blowKnock.life', 'status.shockRef', 'status.knockRef', 'enemy.caster.knockback', ...['damage', 'knockback', 'calls.arch'].map((k) => `enemy.hornblower.${k}`), ...['damage', 'knockback', 'calls.arch', 'calls.most'].map((k) => `enemy.beekeeper.${k}`), 'enemy.firepot.knockback', ...['windup', 'cooldown', 'damage', 'knockback', 'reach'].map((k) => `enemy.drummer.${k}`), ...['shield', 'sigil', 'ice', 'steam'].map((e) => `runes.max.${e}`), ...['life', 'shield', 'sigil', 'steam'].flatMap((e) => [`damage.${e}`, `gear.${e}`])];

/** Adds every numeric leaf of `obj` (one level of nesting) under `prefix`, or only its `keys`; `span` is their min, max and step. */
function table(prefix: string, group: string, obj: Record<string, unknown>, keys = Object.keys(obj), span?: [number, number, number]): void {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'number' && !UNUSED.includes(`${prefix}.${k}`)) add(`${prefix}.${k}`, group, obj, k, span);
    else if (v && typeof v === 'object' && !Array.isArray(v)) {
      const sub = v as Record<string, unknown>;
      for (const k2 of Object.keys(sub)) if (typeof sub[k2] === 'number' && !UNUSED.includes(`${prefix}.${k}.${k2}`)) add(`${prefix}.${k}.${k2}`, group, sub, k2, span);
    }
  }
}

const T = (o: object): Record<string, unknown> => o as Record<string, unknown>;
table('runes', 'Runes', T(RUNES));
table('campaign', 'Runes', T(CAMPAIGN), ['regen', 'openingRegen', 'guns', 'hardy', 'sigil']);
table('rhythm', 'Cast rhythm', T(RHYTHM));
table('charge', 'Cast rhythm', T(CHARGE));
table('damage', 'Damage & healing', T(DAMAGE));
table('gear', 'Damage & healing', T(GEAR));
table('combat', 'Damage & healing', T(COMBAT));
table('friendly', 'Friendly fire', T(FRIENDLY), ['damage', 'push', 'control'], [0, 2, 0.05]);
table('friendly', 'Friendly fire', T(FRIENDLY), ['through'], [0, 1, 1]);
table('party', 'Playing together', T(PARTY), undefined, [0, 2, 0.05]);
table('tide', 'Tide stone', T(TIDE), ['on'], [0, 1, 1]);
table('tide', 'Tide stone', T(TIDE), ['harm'], [0, 1, 0.05]);
table('tide', 'Tide stone', T(TIDE), ['more'], [1, 4, 0.1]);
table('tide', 'Tide stone', T(TIDE), ['turns'], [0, 10, 0.5]);
table('status', 'Statuses', T(STATUS));
table('shapes', 'Spell shapes', T(SHAPES));
table('casting', 'Concentration & Bindings', T(CASTING));
table('structures', 'Shield & Sigil', T(STRUCT));
table('dispel', 'Arcane on magic', T(DISPEL));
table('opening', 'Arcane on magic', T(OPENING));
table('disrupt', 'Arcane on magic', T(DISRUPT));
table('weather', 'World spells', T(WEATHER));
table('siphon', 'Weapons & guards', T(SIPHON));
table('arms', 'Weapons & guards', T(ARMS));
table('guardStops', 'Weapons & guards', T(GUARD_STOPS), undefined, [-1, 0.9, 0.05]);
table('front', 'Fighting up close', T(FRONT), ['arms', 'swing'], [0, 1, 1]);
table('front', 'Fighting up close', T(FRONT), ['any'], [0, 2, 1]);
table('front', 'Fighting up close', T(FRONT), ['infuse'], [0, 1, 0.05]);
table('front', 'Fighting up close', T(FRONT), ['floors', 'back', 'mend', 'step', 'leapBack', 'leapRest'], [0, 20, 0.5]);
table('front', 'Fighting up close', T(FRONT), ['feel', 'chain'], [0, 1, 1]);
table('front', 'Fighting up close', T(FRONT), ['pays'], [0, 2, 0.05]);
table('front', 'Fighting up close', T(FRONT), ['gear'], [0, 2, 1]);
table('shield', 'Fighting up close', T(SHIELD), ['blows', 'shots', 'walk'], [0, 1, 0.05]);
table('shield', 'Fighting up close', T(SHIELD), ['half'], [0.05, 0.5, 0.01]);
table('shield', 'Fighting up close', T(SHIELD), ['gives', 'falls', 'rises'], [0, 100, 0.5]);
table('body', 'Bodies', T(BODY), ['pace'], [0.3, 1.5, 0.05]);
table('body', 'Bodies', T(BODY), Object.keys(BODY).filter((k) => k !== 'pace'));
table('sink', 'Going down', T(SINK), Object.keys(SINK).filter((k) => k !== 'rate'));
table('sink', 'Going down', T(SINK), ['rate'], [0, 0.2, 0.005]);
table('tired', 'Tiredness', T(TIRED));
table('camp', 'Making camp', T(CAMPING), undefined, [0, 4, 1]);
table('wear', 'Items', T(WEAR), ['regen', 'blink', 'blinkPerfect', 'rise', 'risePerfect', 'sits', 'sitsPerfect', 'conc', 'lasts', 'lastsPerfect', 'blows', 'salts', 'saltsReach']);
table('wear', 'Items', T(WEAR), ['jewelUses'], [1, 3, 1]);
table('wear', 'Items', T(WEAR), ['chance', 'again'], [0, 1, 0.05]);
table('surface', 'Surfaces', T(SURFACE));
table('nav', 'Enemy nav', T(NAV));
table('fan', 'Enemy nav', T(FAN));
table('hunt', 'Running from enemies', T(HUNT), Object.keys(HUNT).filter((k) => !['round', 'ring', 'shut', 'bend'].includes(k)));
table('hunt', 'Running from enemies', T(HUNT), ['round', 'ring', 'shut'], [0, 1, 0.05]);
table('hunt', 'Running from enemies', T(HUNT), ['bend'], [0, 180, 5]);
table('casters', 'Enemy casters', T(CASTERS), undefined, [0, 1, 1]);
table('jobs', 'Goblins with a job', T(JOBS));
table('lengths', 'Toll gate in three lengths', T(LENGTHS), ['regen', 'few', 'perFriend']);
table('waves', 'Waves', T(WAVE_TIMES));
table('perks', 'Survive power-ups', T(PERKS));
table('storm', 'Harbor storm', T(STORM));
/** An archetype's numbers. One that never fights or walks (a bramble, straw) has only its health; the ones a mode moves itself (hp 999) have none. */
const ENEMY_KEYS = ['hp', 'speed', 'damage', 'windup', 'cooldown', 'reach', 'knockback', 'slamRadius', 'slamSpeed', 'bolt', 'grab', 'charge', 'guard', 'plants', 'keeps', 'turn', 'lob', 'calls', 'rider', 'fireMult', 'coldMult', 'soakDamage', 'sight'];
for (const a of ARCHETYPES) {
  if (a.id === 'none' || a.hp >= 999) continue;
  table(`enemy.${a.id}`, `Enemy: ${a.name}`, T(a), a.passive ? ['hp'] : a.id === 'patient' ? ['hp', 'speed'] : ENEMY_KEYS);
}

export function tunables(): readonly Tunable[] { return list; }

export function findTunable(id: string): Tunable | undefined { return list.find((t) => t.id === id); }

/** Values that differ from the defaults, by id. */
export function overrides(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of list) if (t.get() !== t.def) out[t.id] = t.get();
  return out;
}

/** Applies a map of id -> value (unknown ids are ignored, and returned). */
export function applyOverrides(o: Record<string, number>): string[] {
  const unknown: string[] = [];
  for (const id of Object.keys(o)) {
    const t = findTunable(id);
    if (t && typeof o[id] === 'number' && Number.isFinite(o[id])) t.set(o[id]); else unknown.push(id);
  }
  return unknown;
}

export function resetTuning(): void { for (const t of list) t.set(t.def); }

/** FNV-1a over the sorted overrides: 0 for the defaults. Two runs agree only if this matches. */
export function tuningHash(): number {
  const o = overrides(), ids = Object.keys(o).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (!ids.length) return 0;
  let h = 0x811c9dc5;
  for (const ch of ids.map((id) => `${id}=${o[id]}`).join(';')) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  return h >>> 0;
}
