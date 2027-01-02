/**
 * The effects' rehearsal behind the loading screen: a throwaway world (never the game's: its own World, stepped here,
 * so the sim and its hash are untouched) where four wizards cast every spell with a real effect once, and Spells3D
 * draws it before the first real frame. The effects' code then runs, fills its buffers and draws for the first time
 * here rather than at the first cast in a fight. why: code/2026-12-14-effects-rehearsal
 */
import { ARCH, ARCHETYPES, KEYED_EL, MAX_SEATS, QUEUE_MAX, createWorld, devHeal, devRefillRunes, devSpawnEnemy, devStage, looseArrow, step, type World } from '@wizard-sim/sim';
import { PERIOD, demoInput, parseDemo, type Demo } from '../../demo';

/**
 * Each seat's casts in turn (demo.ts's notation), one per demo cycle: rings (area), bursts (weapon), sprays, beams,
 * rocks and carried missiles (force), zones, the barrier and the rock wall (place, drag), the blink, and the self casts.
 */
export const REHEARSAL: readonly string[] = [
  'fire+fire/area;cold+cold/force;arcane+arcane/force;earth+fire/force;life/place;water/self;ice/force;shield+earth/drag',
  'cold+cold/area;fire+fire/force;lightning+lightning/force;earth+cold/force;shield/place;fire/self;fire+fire/weapon;shield/force',
  'water+water/area;water+water/force;life+life/force;earth/force;cold/place;life/self;arcane/area',
  'steam/area;steam/force;life+life/area;ice/area;steam/place;arcane/place;earth+water/force;sigil/force',
];

/** The tick the rehearsal's arrows are loosed. */
const ARROWS_AT = 30;

/** Sim ticks stepped between two drawn frames of the rehearsal. */
const TICKS_PER_FRAME = 12;

export class Rehearsal {
  readonly world: World;
  private readonly demos: Demo[];
  private tick = 0;
  /** Ticks until every seat's last cast has played out (its cycle and the 37-tick lag of each seat after the first). */
  readonly ticks: number;

  constructor() {
    const w = (this.world = createWorld(7, MAX_SEATS, { room: 'sanctum', dummies: false }));
    // every pool full, Ice (no pool) left at 0, as the tests' worlds
    w.mode = { ...w.mode, runeMax: (_w, _i, id) => (id > KEYED_EL ? 0 : QUEUE_MAX) };
    for (let s = 0; s < MAX_SEATS; s++) { w.bodies.x[s] = -3 + 2 * s; w.bodies.y[s] = 1; }
    // a few goblins held still where the casts land, so hits, statuses and impacts draw too
    for (const [x, y] of [[-1, -5], [1, -5], [-6, -4], [0, -6]]) devSpawnEnemy(w, ARCH.swarmer, x, y);
    devStage(w, { hold: true, puppet: -1, goal: null, aim: 0 });
    this.demos = REHEARSAL.map((s) => parseDemo(s)!);
    this.ticks = Math.max(...this.demos.map((d) => (d.seq?.length ?? 1) * PERIOD)) + (MAX_SEATS - 1) * 37;
  }

  /** How far it is, in ticks. */
  get at(): number { return this.tick; }

  /** What the seats are casting now (demo.ts's notation), for the loading screen. */
  get casting(): string {
    return REHEARSAL.map((s, k) => s.split(';')[Math.floor((this.tick - k * 37) / PERIOD)]).filter(Boolean).join(', ');
  }

  /** Every cast has played out: the next advance() ends it. */
  get done(): boolean { return this.tick >= this.ticks; }

  /** Step the world on to the next frame to draw, `each` seeing every step; false once the rehearsal is over. */
  advance(each: (w: World) => void): boolean {
    if (this.done) return false;
    const w = this.world;
    for (let k = 0; k < TICKS_PER_FRAME && this.tick < this.ticks; k++, this.tick++) {
      for (let s = 0; s < MAX_SEATS; s++) { devHeal(w, s); devRefillRunes(w, s); }
      // an archer's arrow at a wizard, and one into the open: both of its ends draw (the goblins stand still, so nobody shoots)
      if (this.tick === ARROWS_AT) { looseArrow(w, MAX_SEATS, 0, 1, ARCHETYPES[ARCH.caster].damage); looseArrow(w, MAX_SEATS, 0, -1, ARCHETYPES[ARCH.caster].damage); }
      step(w, this.demos.map((d, s) => demoInput(w, this.tick, s, d)));
      each(w);
    }
    return true;
  }
}
