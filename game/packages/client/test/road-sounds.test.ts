import { AI, ARCH, KIND, MAX_MISSILES, MAX_SEATS, MISSILE, NIGHT_PHASE, SIT, T, type World } from '@wizard-sim/sim';
import { describe, expect, it } from 'vitest';
import { BANK } from '../src/audio/bank.gen';
import { CampSounds } from '../src/audio/camp-sounds';
import { CRY, Cries } from '../src/audio/cries';
import { JobSounds } from '../src/audio/job-sounds';
import * as recipes from '../src/audio/recipes';
import { seeded, type Listener } from '../src/audio/variation';

const N = MAX_SEATS + 20, DT = 1 / 60, A = MAX_SEATS, B = MAX_SEATS + 1;
const EAR = { cx: 0, cy: 0, earX: 0, earY: 0 } as Listener;
/** As much of a world as these sounds read. */
function world(): World {
  const f = (): Float64Array => new Float64Array(N), u = (): Uint8Array => new Uint8Array(N);
  return {
    def: { markers: [] }, trip: { fires: [] },
    bodies: { kind: u(), arch: u(), ai: u(), aiT: f(), hp: f(), x: f(), y: f(), r: f(), stun: f(), frozen: f(), down: f(), root: f(), grabHp: f(), slamY: f(), slamX: f(), target: new Int16Array(N).fill(-1) },
    missiles: { alive: new Uint8Array(MAX_MISSILES), type: new Uint8Array(MAX_MISSILES), owner: new Int16Array(MAX_MISSILES), x: new Float64Array(MAX_MISSILES), y: new Float64Array(MAX_MISSILES) },
  } as unknown as World;
}
const put = (w: World, i: number, arch: number): void => { w.bodies.kind[i] = KIND.enemy; w.bodies.arch[i] = arch; w.bodies.hp[i] = 10; };

describe('the goblins with a job', () => {
  it('a war drum sounds with each blow of whoever beats it', () => {
    const w = world(), b = w.bodies, s = new JobSounds(seeded(1));
    put(w, A, ARCH.wardrum); put(w, B, ARCH.swarmer); b.slamY[A] = B;
    s.step(w);
    b.ai[A] = AI.windup;
    let n = 0;
    const beat = (): void => { b.ai[B] = AI.windup; for (let t = 0; t < 30; t++) { b.aiT[B] = t; n += s.step(w).length; } b.ai[B] = AI.cooldown; for (let t = 0; t < 50; t++) { b.aiT[B] = t; n += s.step(w).length; } };
    beat(); beat(); beat();
    expect(n).toBe(3);
    b.x[B] = 9; beat(); // (knocked away from it)
    expect(n).toBe(3);
  });
  it('the crossbow is winched once after a shot, and the rider\'s arrow is loosed once', () => {
    const w = world(), b = w.bodies, s = new JobSounds(seeded(1));
    put(w, A, ARCH.boltcart); put(w, B, ARCH.carrier); s.step(w);
    b.ai[A] = AI.cooldown;
    let n = 0;
    for (let t = 1; t < T(3); t++) { b.aiT[A] = t; n += s.step(w).length; }
    expect(n).toBe(1);
    w.missiles.alive[0] = 1; w.missiles.type[0] = MISSILE.arrow; w.missiles.owner[0] = B;
    expect([s.step(w).length, s.step(w).length]).toEqual([1, 0]);
  });
  it('the two nearest swarms are heard', () => {
    const w = world(), s = new JobSounds(seeded(1));
    [30, 3, 9, 6].forEach((x, k) => { put(w, A + k, ARCH.bees); w.bodies.x[A + k] = x; });
    expect(s.hums(w, EAR).map((h) => h.x)).toEqual([3, 6]);
    w.bodies.x[A + 2] = 5.5; // (hardly nearer than one already heard)
    expect(s.hums(w, EAR).map((h) => h.x).sort()).toEqual([3, 6]);
  });
});

describe('charge cries on a road', () => {
  const cries = (): Cries => new Cries(seeded(1), (a) => (a === ARCH.swarmer ? 4 : 0), () => false);
  it('whoever sees you first shouts, the rest of the group don\'t all, and those already after you are silent', () => {
    const w = world(), c = cries(), b = w.bodies;
    for (let k = 0; k < 6; k++) put(w, A + k, ARCH.swarmer);
    b.target[A] = 0;
    expect(c.onRoad(w, DT, 0, 0)).toEqual([]);
    b.target.fill(0, B, A + 6);
    expect(c.onRoad(w, DT, 0, 0).length).toBeGreaterThan(0);
    b.target[B] = -1; c.step(w, DT); c.onRoad(w, DT, 0, 0); b.target[B] = 0; c.step(w, DT);
    expect(c.onRoad(w, DT, 0, 0)).toEqual([]); // (it only lost you for a moment)
  });
  it('one that has forgotten you shouts again; far off or on no road, nobody does', () => {
    const w = world(), c = cries(), b = w.bodies, sees = (): number => { for (let t = 0; t < CRY.forgets + 2; t += DT) { c.step(w, DT); c.onRoad(w, DT, 0, 0); } b.target[A] = 0; const n = c.onRoad(w, DT, 0, 0).length; b.target[A] = -1; return n; };
    put(w, A, ARCH.swarmer);
    expect(sees()).toBeGreaterThan(0);
    expect(sees()).toBeGreaterThan(0);
    b.x[A] = CRY.hears + 5;
    expect(sees()).toBe(0);
    b.x[A] = 0; w.trip = null as never;
    expect(sees()).toBe(0);
  });
});

describe('the party\'s camp', () => {
  const night = (): World => {
    const w = world();
    w.night = { state: new Int32Array(9), act: new Uint8Array(MAX_SEATS), sit: new Uint8Array(MAX_SEATS), trap: new Uint8Array(6), trapAt: new Float64Array(12), sprung: new Uint8Array(6), at: new Float64Array(20) } as never;
    return w;
  };
  it('is heard as it goes up, as you sit down and rise, and as its bells ring', () => {
    const w = night(), n = w.night!, c = new CampSounds(seeded(1)), names = (): string[] => c.step(w, DT, 0).map((o) => o.make().name);
    expect(names()).toEqual([]);
    n.state[0] = NIGHT_PHASE.made; expect(names()).toEqual(['camp:made']);
    n.state[0] = NIGHT_PHASE.lit; expect(names()).toEqual(['camp:lit']);
    n.sit[0] = SIT.goes; expect(names()).toEqual([]);
    n.sit[0] = SIT.sits; expect(names()).toEqual(['camp:sit']);
    n.sit[0] = SIT.up; expect(names()).toEqual(['camp:rise']);
    n.trap[0] = 2; expect(names()).toEqual(['trap:bells-set']);
    n.trap[1] = 3; expect(names()).toEqual(['trap:snare-set']);
    n.state[0] = NIGHT_PHASE.falls; expect(names()).toEqual([]);
    n.state[0] = NIGHT_PHASE.fight; n.sprung[0] = 1; expect(names()).toEqual(['trap:bells-ring']);
    n.sprung[1] = 1; expect(names()).toEqual(['trap:snare-snap']);
    n.state[0] = NIGHT_PHASE.morning; n.trap.fill(0); n.sprung.fill(0); expect(names()).toEqual(['camp:out']);
  });
  it('its fire burns until morning', () => {
    const w = night(), c = new CampSounds(seeded(1));
    w.night!.state[0] = NIGHT_PHASE.lit; expect(c.hums(w, EAR)).toHaveLength(1);
    w.night!.state[0] = NIGHT_PHASE.morning; expect(c.hums(w, EAR)).toHaveLength(0);
  });
});

it('every clip these sounds name is in the bank', () => {
  const have = new Set(BANK.map((c) => c.id)), missing = new Set<string>();
  const made = Object.entries(recipes).filter(([k]) => /^compose(Drum|Pot|Reload|Bolt(Lands)|Wheel|Sting$|Bees|Camp|Fire(Lit|Out)|Sit|Rise|Cook|Bells|Snare|Trap|Coins|Buy|Horse|WagonCreaks)/.test(k));
  expect(made.length).toBeGreaterThan(20);
  for (const [, make] of made) for (let n = 0; n < 24; n++) for (const l of (make as () => recipes.Plan)().layers) if (!have.has(l.clip)) missing.add(l.clip);
  expect([...missing]).toEqual([]);
});
