/**
 * The balance harness: measures what the current numbers actually do, and writes
 * tools/balance-report.json (read by the balance doc). Run: npm run balance
 *
 * 1. Spells: each common queue is cast at a sturdy dummy (Force from 3 u, Area beside it, Place
 *    on it), channels held for their natural duration. We record damage, healing, runes spent and
 *    seconds busy, and the same spell against a pack of 5 goblin-sized dummies (its crowd value).
 * 2. Time to kill each archetype, from the measured damage per second, both burst (pools full)
 *    and sustained (limited by rune regen).
 * 3. Enemies: how fast each archetype kills a wizard who just stands there.
 * 4. Waves: two bot pilots in waves on the Sanctum's open floor (no dummies) for 5 minutes under the current numbers and a few
 *    alternatives, to see which knobs move survival the most.
 * 5. Survive, solo: one bot (its spells are 1-2 runes) through Survive's first waves from 2-rune
 *    pools, over a few seeds. The bot doesn't path round the keep's walls, so it is set on its
 *    altar during the pick; it never goes round a Shieldbearer, so wave 3 is its usual wall.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ringBtn } from './ring';
import type { Element } from '@wizard-sim/rules';
import {
  ARCHETYPES, BTN, KIND, NO_INPUT, PHASE_ENC, RHYTHM, RUNES, applyOverrides, botInput, compile, createWorld, devWavesFromStart, elementId, fullMask, newBotMemory,
  poolCap, quantize, resetTuning, runeRate, step, type PlayerInput, type World,
} from '../packages/sim/src';

const QUEUES: [Element[], 'force' | 'area' | 'place'][] = [
  [['fire'], 'force'], [['fire', 'fire'], 'force'], [['arcane'], 'force'], [['arcane', 'arcane'], 'force'], [['arcane', 'fire'], 'force'],
  [['lightning'], 'force'], [['lightning', 'lightning'], 'force'], [['cold'], 'force'], [['cold', 'cold'], 'force'], [['water'], 'force'],
  [['earth'], 'force'], [['earth', 'earth'], 'force'], [['earth', 'fire'], 'force'], [['earth', 'earth', 'earth'], 'force'], [['water', 'cold'], 'force'],
  [['earth', 'arcane'], 'force'], [['earth', 'cold'], 'force'],
  [['fire'], 'area'], [['arcane'], 'area'], [['earth'], 'area'], [['lightning'], 'area'], [['cold', 'cold'], 'area'],
  [['fire'], 'place'], [['arcane'], 'place'], [['earth', 'arcane'], 'place'], [['lightning'], 'place'], [['water', 'fire'], 'place'],
  [['life'], 'force'], [['life', 'life'], 'area'], [['life', 'lightning'], 'force'],
];

const DUMMY_HP = 1e6;

/** The archetypes that are enemies to measure: not the empty one, nor the practice drum's fixtures, nor people no fight touches. */
const FOES = ARCHETYPES.filter((a) => a.id !== 'none' && a.id !== 'drum' && a.id !== 'hung' && a.id !== 'sergeant' && a.id !== 'bystander' && a.id !== 'ox' && !['yoke', 'yoke-root', 'fern', 'stag', 'herd', 'landlord', 'ice-wall', 'warlord', 'reader', 'bucketer', 'door', 'king', 'yrsa', 'oath-knight', 'sunpriest', 'mirror', 'runaway'].includes(a.id));

/** One wizard at the origin and `n` dummies around (dx, 0). Dummies don't reset in the harness. */
function range(dx: number, n = 1): World {
  const w = createWorld(1, 1, { dummies: false });
  w.bodies.x[0] = 0; w.bodies.y[0] = 0;
  for (let k = 0; k < n; k++) {
    const i = 8 + k, b = w.bodies;
    b.kind[i] = KIND.enemy; b.arch[i] = 0; b.team[i] = 2; // a standing target: archetype 0 has no AI that acts
    b.x[i] = dx + (k % 3) * 0.7 - (n > 1 ? 0.7 : 0); b.y[i] = Math.floor(k / 3) * 0.7 - (n > 3 ? 0.35 : 0);
    b.r[i] = n > 1 ? 0.3 : 0.5; b.hp[i] = b.maxHp[i] = DUMMY_HP;
  }
  return w;
}

interface Measure { title: string; queue: string; cast: string; runes: number; seconds: number; damage: number; heal: number; crowd: number; dps: number; perRune: number }

function measure(queue: Element[], cast: 'force' | 'area' | 'place', pack: number): { damage: number; heal: number; seconds: number; runes: number } {
  const dx = cast === 'force' ? 3 : cast === 'area' ? 1.6 : 4;
  const w = range(dx, pack);
  const allyHurt = queue.includes('life');
  if (allyHurt) { // a hurt ally to heal, standing in front
    w.bodies.kind[20] = KIND.wizard; w.bodies.team[20] = 1; w.bodies.x[20] = dx; w.bodies.y[20] = 0.9; w.bodies.r[20] = 0.45; w.bodies.hp[20] = 1; w.bodies.maxHp[20] = DUMMY_HP;
  }
  const spec = compile(queue, cast);
  const aim = (o: Partial<PlayerInput> = {}) => [quantize({ ...NO_INPUT, aimX: cast === 'area' ? 0 : dx * 32, aimY: 0, ...o })]; // the ring: aimed at yourself
  let runes = 0;
  const go = (inp: PlayerInput[]) => {
    // what each pool would hold with nothing spent: regen lands in the same tick as a channel's upkeep
    const ids = Array.from({ length: 9 }, (_, k) => k + 1), full = fullMask(w, 0);
    const would = ids.map((id) => Math.min(poolCap(w, 0, id), w.seats.runes[id - 1] + runeRate(w, 0, id, full) / 60));
    step(w, inp);
    ids.forEach((id) => { runes += Math.max(0, would[id - 1] - w.seats.runes[id - 1]); });
  };
  for (const e of queue) go(aim({ press0: elementId(e) }));
  const start = w.clock[0];
  const btn = cast === 'force' ? BTN.force : cast === 'area' ? ringBtn(queue) : BTN.area;
  const hold = cast === 'place' ? 30 : spec.channel ? Math.round(RHYTHM.naturalChannel * 60 * (spec.shape === 'beam' ? spec.formN : 1)) + 12 : spec.charge ? 70 : 2;
  for (let t = 0; t < hold; t++) go(aim({ buttons: btn }));
  let busyEnd = w.clock[0];
  for (let t = 0; t < 240; t++) { go(aim()); if (w.seats.phase[0] !== 0 && busyEnd < w.clock[0]) busyEnd = w.clock[0]; }
  let damage = 0, heal = 0;
  for (let i = 8; i < 8 + pack; i++) damage += DUMMY_HP - w.bodies.hp[i];
  if (allyHurt) heal = w.bodies.hp[20] - 1;
  return { damage, heal, seconds: (busyEnd - start + queue.length) / 60, runes };
}

function spells(): Measure[] {
  return QUEUES.map(([q, cast]) => {
    const one = measure(q, cast, 1), crowd = q.includes('life') ? { damage: 0 } : measure(q, cast, 5);
    const title = compile(q, cast).title;
    return {
      title, queue: q.join('+'), cast, runes: Math.round(one.runes * 100) / 100, seconds: Math.round(one.seconds * 100) / 100,
      damage: Math.round(one.damage), heal: Math.round(one.heal), crowd: Math.round(crowd.damage),
      dps: Math.round(one.damage / Math.max(0.1, one.seconds)), perRune: Math.round(one.damage / Math.max(0.5, one.runes)),
    };
  });
}

/** Two bots in waves on the Sanctum's open floor for `seconds`, under `tuning` (the old Arena room, bit for bit). */
function wavesOnce(tuning: Record<string, number>, shift: number, seconds: number) {
  resetTuning(); applyOverrides(tuning);
  const w = createWorld(5, 2, { room: 'sanctum', dummies: false });
  devWavesFromStart(w);
  w.bodies.x[0] += shift; w.bodies.x[1] -= shift * 0.7; w.bodies.y[1] += shift * 0.5;
  const mem = [newBotMemory(), newBotMemory()];
  let kills = 0, downs = 0, wipes = 0, dmgTaken = 0;
  const clears: number[] = [];
  let waveStart = 0;
  for (let t = 0; t < seconds * 60; t++) {
    const hp0 = w.bodies.hp[0] + w.bodies.hp[1];
    step(w, [botInput(w, 0, mem[0]), botInput(w, 1, mem[1])]);
    dmgTaken += Math.max(0, hp0 - (w.bodies.hp[0] + w.bodies.hp[1]));
    for (const e of w.events) {
      if (e.text === 'dies') kills++;
      if (e.text === 'downed') downs++;
      if (e.text === 'Wiped') wipes++;
      if (e.who === -1 && e.text?.startsWith('Wave')) waveStart = t;
      if (e.text === 'Cleared') clears.push(Math.round((t - waveStart) / 6) / 10);
    }
  }
  resetTuning();
  return { cleared: w.enc.state[3], kills, downs, wipes, damageTaken: Math.round(dmgTaken), clearSeconds: clears };
}

/** Four runs from slightly different start spots: mean and range of waves cleared. */
function waveRuns(tuning: Record<string, number>, seconds = 300) {
  const runs = [0, 0.37, 0.81, 1.23].map((sh) => wavesOnce(tuning, sh, seconds));
  const mean = (f: (r: (typeof runs)[0]) => number) => Math.round((runs.reduce((a, r) => a + f(r), 0) / runs.length) * 10) / 10;
  return {
    cleared: mean((r) => r.cleared), clearedMin: Math.min(...runs.map((r) => r.cleared)), clearedMax: Math.max(...runs.map((r) => r.cleared)),
    downs: mean((r) => r.downs), wipes: mean((r) => r.wipes), kills: mean((r) => r.kills), damageTaken: mean((r) => r.damageTaken),
    clearSeconds: runs[0].clearSeconds,
  };
}

/** One solo bot through Survive until it falls or clears `upTo` waves: waves cleared, each clear's seconds, and its lowest health. */
function surviveSolo(seed: number, upTo = 4) {
  const w = createWorld(seed, 1, { room: 'survive' }), mem = newBotMemory(), clears: number[] = [];
  let start = 0, minHp = 100;
  for (let t = 0; t < 60 * 60 * 5 && w.enc.state[0] !== PHASE_ENC.over && w.enc.state[3] < upTo; t++) {
    const r = w.run!;
    if (w.enc.state[0] === PHASE_ENC.pick && r.picked[0] < 0) { const a = w.enc.state[1] % 3; w.bodies.x[0] = r.ax[a]; w.bodies.y[0] = r.ay[a]; }
    step(w, [botInput(w, 0, mem)]);
    for (const e of w.events) {
      if (e.who === -1 && e.text?.startsWith('Wave')) start = t;
      if (e.who === -1 && e.text === 'Cleared') clears.push(Math.round((t - start) / 6) / 10);
    }
    if (w.enc.state[0] === PHASE_ENC.wave) minHp = Math.min(minHp, Math.max(0, Math.round(w.bodies.hp[0])));
  }
  return { seed, cleared: w.enc.state[3], fell: w.enc.state[0] === PHASE_ENC.over, clearSeconds: clears.join(' '), minHp };
}

it('balance report', () => {
  const spellRows = spells();
  // Time to kill: burst uses the spell's own dps; sustained divides by how long the runes take to come back.
  const ttk = FOES.map((a) => ({
    archetype: a.name, hp: a.hp,
    spells: spellRows.filter((s) => s.damage > 0 && s.cast === 'force').map((s) => {
      const castsToKill = a.hp / Math.max(1, s.damage);
      // with only this spell's pools draining, they share the whole budget (world.ts regenRate)
      const regenSeconds = s.runes / RUNES.regen;
      return { spell: s.title, burst: Math.round((castsToKill * s.seconds) * 10) / 10, sustained: Math.round(castsToKill * Math.max(s.seconds, regenSeconds) * 10) / 10 };
    }),
  }));
  const threat = FOES.map((a) => {
    const cycle = a.windup + a.cooldown;
    return { archetype: a.name, damage: a.damage, cycle: Math.round(cycle * 100) / 100, dps: Math.round((a.damage / cycle) * 10) / 10, secondsToKillWizard: Math.round((100 / (a.damage / cycle)) * 10) / 10, speed: a.speed };
  });
  const variants: [string, Record<string, number>][] = [
    ['current', {}],
    ['slower regen (R 0.35)', { 'runes.regen': 0.35 }],
    ['faster regen (R 0.8)', { 'runes.regen': 0.8 }],
    ['enemies hit 1.5x harder', Object.fromEntries(FOES.map((a) => [`enemy.${a.id}.damage`, a.damage * 1.5]))],
    ['enemies 1.5x tougher', Object.fromEntries(FOES.map((a) => [`enemy.${a.id}.hp`, a.hp * 1.5]))],
    ['heavier casts (windup x2)', { 'rhythm.windup': RHYTHM.windup * 2, 'rhythm.windupPerRune': RHYTHM.windupPerRune * 2 }],
  ];
  const waves = variants.map(([name, t]) => ({ name, ...waveRuns(t) }));
  resetTuning();
  const survive = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => surviveSolo(seed));
  const report = { generated: 'npm run balance', runes: RUNES, spells: spellRows, ttk, threat, waves, survive };
  writeFileSync(join(__dirname, 'balance-report.json'), JSON.stringify(report, null, 1));
  console.table(spellRows.map((s) => ({ spell: s.title, cast: s.cast, runes: s.runes, sec: s.seconds, dmg: s.damage, crowd: s.crowd, dps: s.dps, perRune: s.perRune, heal: s.heal })));
  console.table(waves);
  console.table(survive);
  expect(spellRows.length).toBe(QUEUES.length);
}, 600_000);
