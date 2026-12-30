/**
 * The one way an enemy (or an ally) enters the world. Every director (waves, Survive, the battery, the yard, dev tools) calls
 * this, so a new per-enemy column or setup rule is written once, here, and can't be missed in one of them.
 */
import { ARCH, ARCHETYPES, ATTACK } from './archetypes';
import { T, WAR_DRUM } from './config';
import { KIND, TEAM, spawnBody, type World } from './world';

export interface EnemyOpts {
  /** Hit points: the archetype's times this (a wave's scaling), unless `hp` sets them outright. */
  hpMult?: number;
  hp?: number;
  /** Radius; the archetype's by default. */
  r?: number;
  /** Damage and speed multipliers (1: the archetype's own). */
  dmg?: number;
  speed?: number;
  /** A rootwalker's: pods it drops when it falls (roots.ts; 0 by default). */
  pods?: number;
  /** Facing in turns (0: east). */
  face?: number;
}

/** Spawns an enemy of archetype `arch` at (x, y) in the first free slot. Returns the slot, or -1 when full or `arch` is no enemy. */
export function spawnEnemy(w: World, arch: number, x: number, y: number, o: EnemyOpts = {}): number {
  return spawnFighter(w, KIND.enemy, arch === ARCH.highwayman ? TEAM.robbers : TEAM.enemies, arch, x, y, o);
}

/**
 * Spawns an ally of archetype `arch` (one with a `sight`, the soldier) at (x, y): on the wizards' side, so enemies go
 * for it as for a wizard, and your heals and your friendly fire reach it as they reach your partner. It fights with its
 * archetype's attack (enemies.ts) and dies like an enemy. Returns the slot, or -1.
 */
export function spawnAlly(w: World, arch: number, x: number, y: number, o: EnemyOpts = {}): number {
  if (!ARCHETYPES[arch]?.sight) return -1;
  return spawnFighter(w, KIND.ally, TEAM.players, arch, x, y, o);
}

function spawnFighter(w: World, kind: number, team: number, arch: number, x: number, y: number, o: EnemyOpts): number {
  const a = ARCHETYPES[arch];
  if (!a || arch === 0) return -1;
  const i = spawnBody(w, -1, kind, team, x, y, o.hp ?? a.hp * (o.hpMult ?? 1), o.r ?? a.radius);
  if (i < 0) return -1;
  const b = w.bodies;
  b.arch[i] = arch;
  b.dmgMult[i] = o.dmg ?? 1;
  b.speedMult[i] = o.speed ?? 1;
  b.face[i] = o.face ?? 0;
  if (a.calls) b.slamX[i] = 0;
  if (o.pods && arch === ARCH.rootwalker) b.grabHp[i] = o.pods;
  if (a.attack === ATTACK.great) b.slamX[i] = b.slamY[i] = 0;
  if (arch === ARCH.bees) b.slamY[i] = 0;
  if (arch === ARCH.wardrum) b.aiT[i] = T(WAR_DRUM.first);
  return i;
}
