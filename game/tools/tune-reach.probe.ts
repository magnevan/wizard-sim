/**
 * Checks the Tune panel's reach notes against the sim (npm run probe -- tools/tune-reach.probe.ts, about five minutes; SHARD=0/4 ...
 * SHARD=3/4 in four terminals splits it).
 *
 * Every spell, weapon and guard in the panel's catalogue is played for a few seconds against the same small crowd. The
 * config tables note which knobs were read; each of those the notes say does NOT reach it is then changed by half and
 * the scene played again. A scene that comes out different is a reach the note leaves out. Last, it lists the knobs no
 * scene read: dead ones, or ones this crowd never triggers (enemies, waves, Survive, stamped at load).
 */
import { it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import {
  ARCH, BTN, KIND, MAX_SEATS, NO_INPUT, TEAM, createWorld, devRefillRunes, devSpawnEnemy, elementId, hashWorld, quantize, spawnBody, step, tunables,
  type PlayerInput, type Tunable, type World,
} from '../packages/sim/src';
import * as config from '../packages/sim/src/config';
import { noteOf } from '../packages/client/src/tune/notes';
import { CATALOGUE, reaches, type Subject } from '../packages/client/src/tune/reach';

const reads = new Set<string>();
/** Makes each number of a table report being read. */
function watch(prefix: string, obj: Record<string, unknown>): void {
  for (const k of Object.keys(obj)) {
    let v = obj[k];
    if (typeof v === 'number') Object.defineProperty(obj, k, { enumerable: true, configurable: true, get: () => { reads.add(`${prefix}.${k}`); return v; }, set: (x) => { v = x; } });
    else if (v && typeof v === 'object' && !Array.isArray(v)) watch(`${prefix}.${k}`, v as Record<string, unknown>);
  }
}
const TABLES: Record<string, object> = {
  runes: config.RUNES, rhythm: config.RHYTHM, charge: config.CHARGE, damage: config.DAMAGE, combat: config.COMBAT, status: config.STATUS, shapes: config.SHAPES,
  casting: config.CASTING, structures: config.STRUCT, dispel: config.DISPEL, opening: config.OPENING, disrupt: config.DISRUPT, siphon: config.SIPHON, arms: config.ARMS,
  body: config.BODY, surface: config.SURFACE,
};

const GUARD_ELS: Record<string, Element[]> = { mirror: [], bulwark: ['earth'], ember: ['fire'], rime: ['cold'], spark: ['lightning'], tide: ['water'], prism: ['arcane'], leaf: ['life'], spike: ['ice'] };
/** The runes you press for an element: Ice and Steam are pairs. */
const KEYS: Partial<Record<Element, Element[]>> = { ice: ['water', 'cold'], steam: ['water', 'fire'] };
const ON_YOU: Partial<PlayerInput> = { aimX: 8, aimY: 0 };
const DIFFERS = Symbol('differs');

/** The scene for one subject: a trail of state hashes. Given the trail of the untouched run, it stops (and throws DIFFERS) at the first that differs. */
function play(s: Subject, against?: readonly number[]): number[] {
  const w: World = createWorld(3, 2, { room: 'sanctum', dummies: false });
  const b = w.bodies, trail: number[] = [];
  b.x[0] = 0; b.y[0] = 0; b.x[1] = 1.4; b.y[1] = 1.2; b.hp[0] = b.hp[1] = 40;
  const put = (x: number, y: number): number => spawnBody(w, -1, KIND.dummy, TEAM.enemies, x, y, 400, 0.5);
  put(2.4, 0); const wet = put(4, 0.9), cold = put(3.4, -1.1); put(6.5, 0.2);
  b.wet[wet] = 1; b.soak[wet] = 1; b.chill[cold] = 0.9; b.wet[cold] = 1; b.soak[cold] = 1;
  // something to hold a guard, ward, wall or device against
  const foes = (): void => { b.hp[0] = b.maxHp[0]; devSpawnEnemy(w, ARCH.swarmer, 1.3, 0.2); devSpawnEnemy(w, ARCH.imp, -1.6, 0.3); devSpawnEnemy(w, ARCH.caster, 7, 1); };
  const tick = (over: Partial<PlayerInput>, n = 1): void => {
    for (let k = 0; k < n; k++) {
      const all: PlayerInput[] = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
      all[0] = quantize({ ...NO_INPUT, aimX: 3 * 32, aimY: 0, ...over });
      step(w, all);
      if (w.clock[0] % 12) continue;
      const h = hashWorld(w);
      if (against && against[trail.length] !== h) throw DIFFERS;
      trail.push(h);
    }
  };
  const queue = (els: readonly Element[]): void => { devRefillRunes(w, 0); for (const e of els.flatMap((x) => KEYS[x] ?? [x])) { tick({ press0: elementId(e) }); tick({}); } };
  const press = (btn: number, hold: number, after: number, over: Partial<PlayerInput> = {}): void => { tick({ buttons: btn, ...over }, hold); tick(over, after); };
  if (s.kind === 'spell') {
    const device = s.els.some((e) => e === 'shield' || e === 'sigil');
    const [btn, over] = s.cast === 'force' ? [BTN.force, {}] : s.cast === 'self' ? [BTN.self, {}] : s.cast === 'place' ? [BTN.area, {}]
      : s.cast === 'conjure' ? [BTN.weapon, {}] : [device ? BTN.area : BTN.weapon, ON_YOU];
    if (device) foes();
    // a second rune of the lead where there is room, so the per-rune knobs show; a tap and a hold, so do the charged ones
    for (const [els, hold] of [[s.els, 2], [[...s.els, s.els[s.els.length - 1]], s.cast === 'force' ? 190 : 50]] as [Element[], number][]) { queue(els); press(btn, hold, 60, over); }
    if (s.cast === 'conjure') { queue(s.els); press(btn, 20, 40, { aimX: 8 * 32 }); }
    tick({}, device ? 200 : 100);
  } else if (s.kind === 'weapon') {
    if (s.id === 'blade') { queue(['sigil']); press(BTN.weapon, 2, 30); }
    else if (s.id !== 'staff') { queue(['sigil', ...s.els, ...s.els]); press(BTN.weapon, 2, 30); }
    for (const hold of [3, 50, 90]) press(BTN.force, hold, 70, { aimX: 60, aimY: s.id === 'life' ? 48 : 0 });
    press(BTN.area, 3, 80); press(BTN.area, 80, 60);
  } else if (s.kind === 'guard') {
    const els = GUARD_ELS[s.id];
    queue(['shield', ...els, ...els]); press(BTN.weapon, 2, 20); foes();
    for (let k = 0; k < 9; k++) press(BTN.self, 8, 9);
    press(BTN.self, 90, 20); press(BTN.weapon, 2, 60); press(BTN.self, 60, 20); tick({}, 60);
  }
  return trail;
}

it('probe', () => {
  for (const [k, t] of Object.entries(TABLES)) watch(k, t as Record<string, unknown>);
  const all = tunables(), seen = new Set<string>(), missing = new Map<string, string[]>(), moved = new Set<string>();
  const nudge = (t: Tunable, s: Subject, base: readonly number[]): boolean => {
    t.set(t.def === 0 ? 1 : Number.isInteger(t.def) && t.def < 6 ? t.def + 1 : t.def * 1.5);
    try { play(s, base); return false; } catch (e) { if (e !== DIFFERS) throw e; return true; } finally { t.set(t.def); }
  };
  const [shard, shards] = (process.env.SHARD ?? '0/1').split('/').map(Number);
  const scenes = CATALOGUE.filter((s) => s.kind !== 'enemy').filter((_, i) => i % shards === shard);
  for (const s of scenes) {
    reads.clear();
    const base = play(s), read = all.filter((t) => reads.has(t.id));
    for (const t of read) {
      seen.add(t.id);
      const reach = noteOf(t.id)!.reach;
      if (reach.split(' ').includes('you')) continue;
      const said = reaches(reach, s);
      if (said && moved.has(t.id)) continue;
      if (!nudge(t, s, base)) continue;
      moved.add(t.id);
      if (!said) missing.set(t.id, [...(missing.get(t.id) ?? []), s.name]);
    }
  }
  console.log(`\nREACH LEFT OUT (${missing.size} knobs)`);
  for (const [id, names] of missing) console.log(`  ${id}  [${noteOf(id)!.reach.slice(0, 70)}]  also: ${names.slice(0, 7).join(', ')}${names.length > 7 ? ` and ${names.length - 7} more` : ''}`);
  const still = all.filter((t) => TABLES[t.id.split('.')[0]] && !moved.has(t.id) && !noteOf(t.id)!.reach.split(' ').includes('you'));
  console.log(`\nMOVED NOTHING HERE (${still.length})\n  ${still.map((t) => t.id + (seen.has(t.id) ? '' : ' (never read)')).join('\n  ')}`);
});
