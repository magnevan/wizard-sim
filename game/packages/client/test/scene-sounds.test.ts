/** The spare sun, the evening class, and the moments in which all stands still, as they are heard (sun-, class- and scene-sounds.ts). */
import { beforeAll, describe, expect, it } from 'vitest';
import { EV, HOLDS, MAX_SEATS, MOMENTS, NO_INPUT, SUN, SUN_PHASE, T, classNow, createWorld, glowsNow, loadRoom, markerOf, moment, momentNow, newMoment, step, sunNow, type MomentName, type World } from '@wizard-sim/sim';
import { ClassSounds, toldByClass } from '../src/audio/class-sounds';
import { SceneSounds } from '../src/audio/scene-sounds';
import { SunSounds, toldBySun } from '../src/audio/sun-sounds';
import { STAG_AT } from '../src/scene-times';
import { seeded } from '../src/audio/variation';

beforeAll(async () => { await loadRoom('pit'); await loadRoom('class'); await loadRoom('oath'); await loadRoom('bell'); });
const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const count = (heard: string[], name: string): number => heard.filter((n) => n === name).length;
type Heard = { step: (w: World, dt: number) => { make: () => { name: string } }[] };
/** Plays on, unhurt, until `done` or for `secs`; what is heard, by name. */
function run(w: World, s: Heard, secs: number, done: (w: World) => boolean = () => false): string[] {
  const heard: string[] = [];
  for (let t = 0; t < T(secs); t++) { w.bodies.hp[0] = w.bodies.maxHp[0]; step(w, still); heard.push(...s.step(w, 1 / 60).map((q) => q.make().name)); if (done(w)) break; }
  return heard;
}

describe('the spare sun', () => {
  const at = (checkpoint: string): { w: World; s: SunSounds } => ({ w: createWorld(3, 1, { room: 'pit', checkpoint }), s: new SunSounds(seeded(3)) });
  it('has a mirror heard once as it breaks, and its flames add nothing', () => {
    const { w, s } = at('last'), pit = markerOf(w.def, 'pit')!;
    w.bodies.x[0] = 6; w.bodies.y[0] = pit.y + 12; run(w, s, 0.1);
    w.bodies.hp[sunNow(w)!.mirrors.find((m) => m.body >= 0)!.body] = 0;
    let told = 0;
    const heard = run(w, s, 0.2, (v) => { told += v.events.filter((e) => toldBySun(v, e)).length; return false; });
    expect(count(heard, 'mirror:breaks')).toBe(1); expect(told).toBe(1);
  });
  it('has every light he calls heard to gather and to come down, and the pit until its lid is on', () => {
    const { w, s } = at('last'), pit = markerOf(w.def, 'pit')!, l = { cx: pit.x, cy: pit.y } as Parameters<SunSounds['hums']>[1];
    w.bodies.x[0] = 6; w.bodies.y[0] = pit.y + 12;
    const heard = run(w, s, 14);
    expect(count(heard, 'sun:falls')).toBeGreaterThan(0);
    expect(count(heard, 'sun:mark') - count(heard, 'sun:falls')).toBeLessThanOrEqual(1);
    expect(s.hums(w, l).map((h) => h.id)).toEqual(['sun|pit']);
    expect(s.hums(w, { ...l, cx: pit.x + 100 })).toEqual([]);
  });
  it('has what he holds of the pit heard for as long as he does', () => {
    const { w, s } = at('edge'), pit = markerOf(w.def, 'pit')!, l = { cx: pit.x, cy: pit.y } as Parameters<SunSounds['hums']>[1];
    run(w, s, 40, (v) => sunNow(v)!.holds === HOLDS.on);
    expect(sunNow(w)!.phase).toBe(SUN_PHASE.edge);
    expect(s.hums(w, l).map((h) => h.id)).toContain('sun|held');
    run(w, s, 10, (v) => sunNow(v)!.holds !== HOLDS.on);
    expect(s.hums(w, l).map((h) => h.id)).not.toContain('sun|held');
  });
  it('says nothing on the evening class, whose notes have the same numbers', () => {
    const w = createWorld(3, 1, { room: 'class', checkpoint: 'all' });
    w.events.push({ tick: 0, kind: 'note', who: -1, x: 0, y: 0, ev: EV.sunFalls });
    expect(new SunSounds(seeded(3)).step(w)).toEqual([]);
  });
});

describe('the evening class', () => {
  const at = (checkpoint: string): { w: World; s: ClassSounds } => { const w = createWorld(3, 1, { room: 'class', checkpoint }); w.bodies.x[0] = -9; w.bodies.y[0] = 0; return { w, s: new ClassSounds(seeded(3)) }; };
  it('has the bell heard as it calls', () => { const { w, s } = at('place'); expect(count(run(w, s, 25), 'class:bell')).toBeGreaterThan(0); });
  it('has chalk, and his Arcane drawn in and let go, heard once each', () => {
    const { w, s } = at('all'), heard = run(w, s, 14, (v) => v.events.some((e) => e.kind === 'note' && e.ev === EV.vidarBlast));
    expect(count(heard, 'vidar:gathers')).toBe(1); expect(count(heard, 'vidar:lets-go')).toBe(1); expect(count(heard, 'chalk:lands')).toBeGreaterThan(1);
  });
  it('has a row that winds up heard once', () => {
    const { w, s } = at('start'), heard = run(w, s, 20, (v) => v.events.some((e) => e.kind === 'note' && e.ev === EV.pupilCasts));
    expect(heard.filter((n) => n.startsWith('tell:caster'))).toHaveLength(1);
  });
  it('has the broken Shield as one sound', () => {
    const { w, s } = at('place'), i = classNow(w)!.vidar;
    w.events.length = 0;
    w.events.push({ tick: 0, kind: 'burst', who: i, x: 1, y: 0, ev: EV.wallBreak }, { tick: 0, kind: 'burst', who: i, x: 0, y: 1, ev: EV.wallBreak }, { tick: 0, kind: 'note', who: i, x: 0, y: 0, ev: EV.vidarOpens, amount: 1 });
    expect(s.step(w).map((q) => q.make().name)).toEqual(['dome:breaks']);
    expect(w.events.filter((e) => toldByClass(w, e))).toHaveLength(2);
  });
});

describe('as everything stands still', () => {
  function scene(room: string, name: MomentName, cutAt = Infinity, checkpoint = 'start'): { w: World; heard: { name: string; s: number }[] } {
    const w = createWorld(7, 1, { room, checkpoint }), s = new SceneSounds(seeded(3)), heard: { name: string; s: number }[] = [];
    w.moment ??= newMoment(MAX_SEATS); step(w, still); s.step(w);
    expect(momentNow(w, name, 0)).toBe(true);
    for (let t = 0; t < T(MOMENTS[name].s) + 30; t++) {
      const at = moment(w)?.t ?? -1;
      if (at > cutAt) w.moment!.n[1] = 0;
      for (const q of s.step(w)) heard.push({ name: q.make().name, s: at });
      step(w, still);
    }
    return { w, heard };
  }
  it('the stag strikes the ground once', () => {
    expect(scene('stag', 'strikes').heard.map((h) => h.name)).toEqual(['stag:strikes']);
  });
  it('the lamps catch one after another, once the light has left the stag', () => {
    const { w, heard } = scene('stag', 'whole'), lit = STAG_AT.whole.light;
    expect(heard).toHaveLength(glowsNow(w).length); expect(heard.every((l) => l.name === 'town:lamp' && l.s >= lit)).toBe(true);
    expect(new Set(heard.map((l) => l.s)).size).toBeGreaterThan(1);
  });
  it('cut short, the lamps are heard as one', () => expect(scene('stag', 'whole', 1).heard.map((h) => h.name)).toEqual(['town:lamp']));
  it('one that is cut short is heard no further', () => expect(scene('stag', 'strikes', 1).heard).toEqual([]));
  it('the lid closes once on the pit, also cut short', () => {
    const { heard } = scene('pit', 'sunLid'); expect(heard.map((h) => h.name)).toEqual(['lid:closes']); expect(heard[0].s).toBeCloseTo(SUN.lid.from + SUN.lid.takes, 1);
    expect(scene('pit', 'sunLid', 1).heard.map((h) => h.name)).toEqual(['lid:closes']);
  });
  it('the hill slides, and his staff breaks', () => {
    expect(scene('class', 'slides').heard.map((h) => h.name)).toEqual(['hill:slides']);
    expect(scene('class', 'staffBreaks').heard.map((h) => h.name)).toEqual(['staff:breaks']);
  });
  it('the king throws his horn away, and tears the door off his barrow and sets it down', () => {
    expect(scene('oath', 'tears').heard.map((h) => h.name)).toEqual(['king:door', 'king:horn', 'king:sets']);
  });
  it('the troll reaches for the ladle and sits down with it, and the Cook drops to the ground', () => {
    expect((['takesLadle', 'sitsDown', 'kitchenShut'] as const).map((name) => scene('bell', name, Infinity, 'gate').heard.map((h) => h.name))).toEqual([['troll:hears'], ['troll:sits'], ['cook:drops']]);
  });
});
