/** The oath as it is heard: doors, forks, the ring and King Sverre (oath-sounds.ts). */
import { describe, expect, it } from 'vitest';
import { ARCH, DOORS, EL, EV, FORM, HANDS, KIND, MAX_SEATS, NO_INPUT, OATH, OATH_PHASE, T, createWorld, doorsNow, kingNow, marchNow, oathNow, oathSite, step, type World } from '@wizard-sim/sim';
import { hitsDoor } from '../../sim/src/doors';
import { OathSounds, toldByDoors } from '../src/audio/oath-sounds';
import { seeded } from '../src/audio/variation';

const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const ring = (w: World) => doorsNow(w).filter((d) => d.form === FORM.ring);
const half = (w: World, k: number): number => { const d = ring(w).find((q) => q.k === k)!, b = w.bodies; return [...b.kind.keys()].find((i) => b.kind[i] === KIND.enemy && b.arch[i] === ARCH.door && Math.hypot(b.x[i] - d.x, b.y[i] - d.y) < DOORS.half + 0.1)!; };

/** The ring walks, with the wizard far behind it. */
function walking() {
  const w = createWorld(11, 1, { room: 'oath', checkpoint: 'king' }), s = new OathSounds(seeded(3)), b = w.bodies, mid = oathSite(w).mid;
  const run = (secs: number): string[] => {
    const heard: string[] = [];
    for (let t = 0; t < T(secs); t++) { b.x[0] = mid.x; b.y[0] = mid.y + 20; b.hp[0] = b.maxHp[0]; step(w, still); heard.push(...s.step(w, 1 / 60).map((q) => q.make().name)); }
    return heard;
  };
  const begins = run(OATH.forms + 0.1);
  expect(oathNow(w)!.phase).toBe(OATH_PHASE.walks);
  return { w, s, run, begins };
}
const count = (heard: string[], name: string): number => heard.filter((n) => n === name).length;

describe('doors the dead carry', () => {
  it('are heard to catch fire and to be burnt through, and their own dust adds nothing', () => {
    const { w, run } = walking();
    hitsDoor(w, half(w, ring(w)[0].k), 0, 1, 0, 0, 0, 0, 0);
    expect(count(run(0.1), 'door:catches')).toBe(1);
    let told = 0, untold = 0;
    for (let t = 0; t < T(DOORS.burns); t++) { step(w, still); for (const e of w.events) if (e.kind === 'burst' && e.look === EL.fire) { if (toldByDoors(w, e)) told++; else untold++; } }
    expect(told).toBeGreaterThan(0); expect(untold).toBe(0);
  });
  it('are heard once for a flurry of blows on them', () => {
    const { w, s } = walking(), [d] = ring(w), who = half(w, d.k), blow = { tick: w.clock[0], kind: 'fizzle' as const, who, x: d.x, y: d.y, ev: EV.blocked };
    w.events.length = 0; w.events.push(blow, { ...blow });
    expect(s.step(w, 1 / 60).map((q) => q.make().name)).toEqual(['door:hit']);
    expect(toldByDoors(w, blow)).toBe(true);
  });
  it('are heard to fall, and to be lifted again', () => {
    const { w, run } = walking();
    hitsDoor(w, half(w, ring(w)[0].k), 0, 0, 0, 1, 0, 0, 0);
    expect(count(run(0.2), 'door:falls')).toBe(1);
    expect(count(run(DOORS.flat), 'door:lifts')).toBe(1);
  });
  it('are heard as one sound when the ring breaks', () => {
    const { w, run } = walking();
    for (const d of ring(w).slice(0, 3)) hitsDoor(w, half(w, d.k), 0, 1, 0, 0, 0, 0, 0);
    const heard = run(DOORS.burns + 0.2);
    expect(oathNow(w)!.phase).toBe(OATH_PHASE.open);
    expect(count(heard, 'ring:breaks')).toBe(1);
  });
  it('march while the ring walks, for whoever is near', () => {
    const { w, s, run } = walking();
    run(1);
    const [d] = ring(w), l = { cx: d.x, cy: d.y } as Parameters<OathSounds['hums']>[1];
    expect(s.hums(w, l).map((h) => h.plan().name)).toEqual(['doors:walk']);
    expect(s.hums(w, { ...l, cx: d.x + 200 })).toEqual([]);
  });
  it('the hands he calls are heard once as they burst up, and their dust adds nothing', () => {
    const { w, s } = walking(), b = w.bodies, mid = oathSite(w).mid, heard: string[] = [];
    let told = 0;
    for (let t = 0; t < T(HANDS.first + 8) && !told; t++) {
      b.x[0] = mid.x; b.y[0] = mid.y + 20; b.hp[0] = b.maxHp[0];
      step(w, still); heard.push(...s.step(w, 1 / 60).map((q) => q.make().name));
      if (kingNow(w)?.hands.length) told += w.events.filter((e) => e.kind === 'burst' && e.look === EL.earth && toldByDoors(w, e)).length;
    }
    expect(told).toBe(1);
    expect(count(heard, 'hands:up')).toBe(1);
  });
  it('his army is heard on the march, stands silent once its drummers are down, and he is heard as he shoves it on', () => {
    const w = createWorld(11, 1, { room: 'oath', checkpoint: 'king-2' }), s = new OathSounds(seeded(3)), b = w.bodies, mid = oathSite(w).mid, heard: string[] = [];
    const hums = (): string[] => { const [q] = marchNow(w)!.blocks; return s.hums(w, { cx: q.x, cy: q.y } as Parameters<OathSounds['hums']>[1]).map((h) => h.id); };
    let trod = 0, silent = 0;
    for (let t = 0; t < T(20) && !heard.includes('ring:shoved'); t++) {
      b.x[0] = mid.x; b.y[0] = mid.y + 22; b.hp[0] = b.maxHp[0];
      if (t > T(6)) for (const q of marchNow(w)?.blocks ?? []) if (q.drummer >= 0) b.hp[q.drummer] = 0;
      step(w, still); heard.push(...s.step(w, 1 / 60).map((q) => q.make().name));
      const now = marchNow(w); if (!now) continue;
      if (now.blocks.some((q) => q.on)) trod = Math.max(trod, hums().length); if (now.blocks.every((q) => q.halted) && !hums().length) silent++;
    }
    expect(trod).toBeGreaterThan(0); expect(silent).toBeGreaterThan(0); expect(count(heard, 'ring:shoved')).toBe(1);
  });
  it('a gravestone is heard torn up as a warning to whoever it is for, and as it lands, and its own dust adds nothing', () => {
    const w = createWorld(11, 1, { room: 'oath', checkpoint: 'king-2' }), s = new OathSounds(seeded(3)), b = w.bodies, mid = oathSite(w).mid, heard: { name: string; aimed?: number }[] = [];
    let told = 0, lands = 0;
    for (let t = 0; t < T(20) && !lands; t++) {
      b.x[0] = mid.x; b.y[0] = mid.y + 12; b.hp[0] = b.maxHp[0];
      step(w, still); heard.push(...s.step(w, 1 / 60).map((q) => ({ name: q.make().name, aimed: q.aimed })));
      for (const e of w.events) if (e.ev === EV.stoneLands) { lands++; if (toldByDoors(w, e)) told++; }
    }
    expect(heard.find((q) => q.name === 'king:heaves')?.aimed).toBe(0);
    expect(count(heard.map((q) => q.name), 'king:stone')).toBe(1); expect(told).toBe(1);
  });
  it('his stone door is heard on her line, and the blow that breaks it as one sound', () => {
    const w = createWorld(11, 1, { room: 'oath', checkpoint: 'king-3' }), s = new OathSounds(seeded(3)), b = w.bodies, heard: string[] = [];
    let broke: string[] | null = null;
    for (let t = 0; t < T(80) && !broke; t++) {
      const k = oathNow(w)?.king ?? -1;
      if (k >= 0) { b.x[0] = b.x[k] + 5; b.y[0] = b.y[k] + 5; } b.hp[0] = b.maxHp[0];
      step(w, still); const now = s.step(w, 1 / 60).map((q) => q.make().name); heard.push(...now);
      if (w.events.some((e) => e.ev === EV.lineBreaks)) broke = now;
    }
    expect(count(heard, 'king:hammers')).toBeGreaterThan(3); expect(broke).toEqual(['king:breaks']);
  });
});
