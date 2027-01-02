import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HOUR } from '@wizard-sim/sim';
import { glowAt } from '../src/view3d/fireflies';
import { WILD, critter, lives, lives1, outAt, wild, type Around, type Critter, type WildKind } from '../src/view3d/wildlife-rules';

const LENGTHS = { stand: 4, nibble: 2, wash: 3, alert: 0.5, walk: 0.5, run: 0.4, lie: 4, peck: 1.5, fly: 0.25, curl: 0.5, sniff: 2, sit: 4, look: 3, graze: 4, leap: 0.8, bound: 0.34, worm: 4, sing: 3 };
/** About its own business, near home or on its way somewhere. */
const ABOUT = ['calm', 'travels', 'flits', 'departs'];
const roll = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const KINDS = Object.keys(WILD) as WildKind[];
/** Open ground all over, and a picture 20 u to each side of the middle and 13 up and down. */
const around = (o: Partial<Around> = {}, seed = 5): Around => ({ wizards: [], foes: [], scares: [], lures: [], free: () => true, seen: (x, y) => Math.abs(x) < 20 && Math.abs(y) < 13, lengths: LENGTHS, rnd: roll(seed), ...o });
/** The game's own camera over a flat land, looking at 0, 0. */
const CAM = new THREE.PerspectiveCamera(28, 16 / 9, 0.5, 300); CAM.position.set(0, 31.2, 30.1); CAM.lookAt(0, 0, 0); CAM.updateMatrixWorld();
const inside = (x: number, y: number, h: number, edge: number): boolean => { const p = new THREE.Vector3(x, h, y).project(CAM); return Math.abs(p.x) < edge && Math.abs(p.y) < edge && p.z < 1; };
const pictured = (x: number, y: number, h = 0): boolean => inside(x, y, h, 1);
/** In it or nearly, which is what they go by. */
const nearly = (x: number, y: number, h = 0): boolean => inside(x, y, h, 1.1);
const run = (a: Critter, s: number, w: Around, each?: () => void): void => { for (let i = 0; i < s * 60; i++) { lives1(a, 1 / 60, w); each?.(); } };
const wizard = (x: number, y: number, still = 0) => ({ x, y, still });

/** u from its first home that one may be found. */
const reach = (k: WildKind): number => wild(k).roam * 1.6 + (wild(k).goes?.far[1] ?? 0) + (wild(k).flies ? 45 : 0) + 3.5;

describe('wild animals', () => {
  it('keep to their own country and do several things when left alone', () => {
    const wrong: string[] = [];
    for (const kind of KINDS) {
      const a = critter(kind, 3, 2, 1, roll(3)), did = new Set<string>(); let far = 0;
      run(a, 150, around(), () => { did.add(a.move); far = Math.max(far, Math.hypot(a.x - 3, a.y - 2)); });
      if (far > reach(kind)) wrong.push(`${kind} went ${far}`);
      if (did.size < 2) wrong.push(`${kind} only did ${[...did]}`);
      if (!ABOUT.includes(a.doing) && !wild(kind).visits) wrong.push(`${kind} is ${a.doing}`);
    }
    expect(wrong).toEqual([]);
  });
  it('are out of the picture soon after a spell falls beside them, and back after a while of quiet, never in sight when they come or go', () => {
    const wrong: string[] = [];
    for (const kind of KINDS) for (const [n, [x, y]] of [[2, 1], [-9, 6], [14, -5], [1, 9]].entries()) {
      const a = critter(kind, x, y, 1, roll(4 + n)), w = around({ seen: nearly }, 9 + n); let was = a.doing, h = 0, hidden = false;
      const watch = (): void => { if (was !== a.doing && (was === 'gone' || a.doing === 'gone') && pictured(a.x, a.y, Math.max(a.h, h))) hidden = true; was = a.doing; h = a.h; };
      run(a, 2, w);
      run(a, 0.5, { ...w, scares: [{ x: x - 1, y: y - 1, r: 12 }] }, watch); run(a, 9, w, watch);
      // (a hedgehog is too slow to leave the picture)
      if (a.doing !== 'gone' && kind !== 'hedgehog') wrong.push(`${kind} is still there: ${a.doing} at ${a.x}, ${a.y}`);
      run(a, 60, w, watch);
      if (a.doing === 'flees' || (a.doing === 'gone' && !wild(kind).visits) || Math.hypot(a.x - x, a.y - y) > reach(kind)) wrong.push(`${kind} did not come home: ${a.doing} at ${a.x}, ${a.y}`);
      if (hidden) wrong.push(`${kind} came or went in sight`);
    }
    expect(wrong).toEqual([]);
  });
  it('run from a wizard who walks up, and bear one who stands still at half the way', () => {
    const near = (still: number): Critter => { const a = critter('rabbit', 0, 0, 1, roll(2)); run(a, 1.2, around({ wizards: [wizard(4, 0, still)] })); return a; };
    expect(near(0).doing).toBe('flees'); expect(near(0).x).toBeLessThan(0);
    expect(near(10).doing).not.toBe('flees');
  });
  it('sit up and look at a wizard who passes further off', () => {
    const a = critter('rabbit', 0, 0, 1, roll(2)), w = around(); run(a, 4, w);
    run(a, 1, { ...w, wizards: [wizard(a.x + 8, a.y)] });
    expect(a.doing).toBe('looks'); expect(a.move).toBe('alert'); expect(Math.cos(a.face)).toBeGreaterThan(0.9);
  });
  it('gather where somebody heals, also those that had run off, and mind no wizard there', () => {
    const wrong: string[] = [];
    for (const kind of KINDS.filter((k) => !wild(k).perches)) for (const gone of [false, true]) {
      const a = critter(kind, 9, 3, 1, roll(6)); if (gone) { a.doing = 'gone'; a.away = 20; }
      const w = around({ lures: [{ x: 0, y: 0 }], wizards: [wizard(0, 0, 1)] }, 8);
      run(a, 20, w);
      if (a.doing !== 'drawn' || Math.hypot(a.x, a.y) > 3.4) wrong.push(`${kind} (${gone ? 'gone' : 'about'}) is ${a.doing} at ${a.x}, ${a.y}`);
      run(a, 90, around({ wizards: [] }, 8));
      if (a.doing === 'drawn') wrong.push(`${kind} stayed on: ${a.doing}`);
    }
    expect(wrong).toEqual([]);
  });
  it('stay a while round a healer who stands, and go when the healer walks at them', () => {
    const a = critter('rabbit', 5, 0, 1, roll(6)), me = [wizard(0, 0, 1)], lures = [{ x: 1.5, y: 0 }]; run(a, 8, around({ lures, wizards: me }));
    run(a, 15, around({ wizards: me })); expect(a.doing).not.toBe('flees'); expect(Math.hypot(a.x, a.y)).toBeLessThan(wild('rabbit').shy * 1.5);
    run(a, 1, around({ wizards: [wizard(a.x + 1, a.y)] })); expect(a.doing).toBe('flees');
  });
  it('run from a spell also where somebody heals, and do not come while foes are about', () => {
    const a = critter('rabbit', 1.5, 0, 1, roll(6)), lures = [{ x: 0, y: 0 }]; run(a, 2, around({ lures }));
    run(a, 0.6, around({ lures, scares: [{ x: 3, y: 0, r: 12 }] })); expect(a.doing).toBe('flees');
    const b = critter('tit', 0, 0); b.doing = 'gone'; b.away = 1;
    run(b, 40, around({ lures, foes: [[8, 0]] })); expect(b.doing).toBe('gone');
  });
  it('come down clear of every other animal, also of another group', () => {
    const sits = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => critter('robin', (n % 4) * 3 - 4, n < 4 ? -2 : 2)); let landed = 0, close = 9;
    for (let seed = 1; seed < 30; seed++) {
      const a = critter('tit', 0, 0, 1, roll(seed)); a.doing = 'gone'; a.away = 0.5; let was = '';
      run(a, 12, around({ all: [...sits, a] }, seed), () => { if (was === 'comes' && a.doing === 'calm') { landed++; close = Math.min(close, ...sits.map((o) => Math.hypot(o.x - a.x, o.y - a.y))); } was = a.doing; });
    }
    expect(landed).toBeGreaterThan(20); expect(close).toBeGreaterThan(1);
  });
  it('never stand where there is no ground for them', () => {
    const free = (x: number, y: number): boolean => Math.abs(x) < 6 && Math.abs(y) < 6 && Math.hypot(x - 3, y) > 1; let out = 0;
    for (let seed = 1; seed < 12; seed++) {
      const a = critter('rabbit', 0, 0, 1, roll(seed)), w = around({ free }, seed);
      for (let k = 0; k < 6; k++) { run(a, 2, w, () => { if (a.doing !== 'gone' && !free(a.x, a.y)) out++; }); run(a, 2, { ...w, scares: [{ x: 1, y: 1, r: 12 }] }, () => { if (a.doing !== 'gone' && !free(a.x, a.y)) out++; }); }
    }
    expect(out).toBe(0);
  });
  it('cross the picture on journeys of their own, a group together, and come home again', () => {
    for (const kind of ['rabbit', 'hare', 'squirrel', 'fox', 'doe'] as const) {
      const band = [0, 1, 2].map((n) => critter(kind, 1 + n, 2 - n, 1, roll(5 + n))), w = around({ band, seen: nearly }, 3), a = band[0]; let long = 0, with_ = 0, apart = 0, x = 0, y = 0, was = '', home = 0;
      for (let i = 0; i < 240 * 60; i++) {
        for (const o of band) lives1(o, 1 / 60, w);
        if (was !== 'travels' && a.doing === 'travels') { x = a.x; y = a.y; }
        if (a.doing === 'travels' && band.every((o) => o.doing === 'travels')) with_++;
        if (was === 'travels' && a.doing === 'calm') { const d = Math.hypot(a.x - x, a.y - y); long = Math.max(long, d); if (long > 9 && Math.hypot(a.x - a.den[0], a.y - a.den[1]) < 6) home++; }
        if (band.some((o) => Math.hypot(o.x - a.x, o.y - a.y) > 14)) apart++;
        was = a.doing;
      }
      expect(long, kind).toBeGreaterThan(9); expect(with_, `${kind} together`).toBeGreaterThan(60); expect(home, `${kind} home`).toBeGreaterThan(0);
      expect(apart / (240 * 60), `${kind} apart`).toBeLessThan(0.25);
    }
  });
  it('give a wizard a wide berth on a journey', () => {
    for (let seed = 1; seed < 9; seed++) {
      const a = critter('rabbit', -12, 0, 1, roll(seed)), w = around({ wizards: [wizard(0, 0, 0)], seen: nearly }, seed); let fled = 0, went = 0;
      run(a, 120, w, () => { if (a.doing === 'flees') fled++; if (a.doing === 'travels') went++; }); expect(fled, `${seed}`).toBe(0); expect(went, `${seed}`).toBeGreaterThan(60);
    }
  });
  it('set out for no place behind water, and end no journey or flight on a road', () => {
    const wrong: string[] = [], free = (x: number): boolean => x < 3 || x > 7, off = (_x: number, y: number): boolean => Math.abs(y - 6) > 1.5;
    for (const kind of ['rabbit', 'robin'] as const) for (let seed = 1; seed < 6; seed++) {
      const a = critter(kind, -3, 0, 1, roll(seed)), w = around({ free, wild: off, seen: nearly }, seed + 20); let was: string = a.doing, trips = 0;
      run(a, 120, w, () => { if (was !== a.doing && ['travels', 'flits', 'comes'].includes(a.doing)) { trips++; if (!off(...a.home)) wrong.push(`${kind} to the road`); if (kind === 'rabbit' && a.home[0] > 3) wrong.push('over the water'); } was = a.doing; });
      if (!trips) wrong.push(`${kind} stayed`);
    }
    expect(wrong).toEqual([]);
  });
  it('as birds fly in, hunt for worms, sing, also on a stone, and fly off again, never there or gone in sight', () => {
    for (const kind of ['robin', 'tit', 'finch'] as const) {
      const stones = [[4, 3, 1.2], [-5, 2, 0.9]] as const, a = critter(kind, 0, 1, 1, roll(7)), did = new Set<string>(), on = new Set<string>(), w = around({ stones, seen: nearly }, 11); let was = a.doing, h = 0, hidden = 0, jump = 0, x = a.x, y = a.y;
      run(a, 400, w, () => {
        did.add(a.move); did.add(a.doing); if (a.doing === 'calm' && a.floor > 0) { on.add(a.move); if (Math.abs(a.h - a.floor) > 0.06 || !stones.some((s) => Math.hypot(s[0] - a.x, s[1] - a.y) < 0.3)) on.add('off the stone'); }
        if (a.doing === 'calm' && a.floor === 0 && a.h > 0.06) on.add('in the air');
        if (was !== a.doing && (was === 'gone' || a.doing === 'gone') && pictured(a.x, a.y, Math.max(h, a.h))) hidden++;
        if (was !== 'gone' && a.doing !== 'gone') jump = Math.max(jump, Math.hypot(a.x - x, a.y - y), Math.abs(a.h - h));
        was = a.doing; h = a.h; x = a.x; y = a.y;
      });
      for (const m of ['worm', 'sing', 'flits', 'departs', 'comes', 'gone']) expect([...did], kind).toContain(m);
      expect(on.has('sing') && !on.has('worm') && !on.has('walk') && !on.has('off the stone') && !on.has('in the air'), `${kind} ${[...on]}`).toBe(true);
      expect(hidden).toBe(0); expect(jump).toBeLessThan(0.4);
    }
  });
  it('change with the hour: birds by day, hedgehogs at night, rabbits most at both ends of the day', () => {
    for (const k of ['robin', 'tit', 'squirrel'] as const) { expect(outAt(wild(k), HOUR.gold)).toBeGreaterThan(0.5); for (const h of [HOUR.night, HOUR.dark, HOUR.dusk, HOUR.late]) expect(outAt(wild(k), h)).toBe(0); }
    for (const k of ['hedgehog', 'fox', 'owl'] as const) { expect(outAt(wild(k), HOUR.dusk)).toBeGreaterThan(0.4); for (const h of [HOUR.sunrise, HOUR.gold, HOUR.storm, HOUR.clear, HOUR.sunset]) expect(outAt(wild(k), h)).toBe(0); }
    expect(outAt(wild('rabbit'), HOUR.sunset)).toBeGreaterThan(outAt(wild('rabbit'), HOUR.gold));
    expect([HOUR.sunrise, HOUR.gold, HOUR.clear, HOUR.sunset].map(glowAt)).toEqual([0, 0, 0, 0]); expect([HOUR.dark, HOUR.dusk, HOUR.late].map(glowAt)).toEqual([1, 1, 1]);
  });
  it('live in about a third to a half of the squares, each land with its own', () => {
    for (const [land, hour, not] of [['', HOUR.gold, ['hare', 'finch', 'hedgehog']], ['pass', HOUR.gold, ['rabbit', 'robin', 'tit', 'squirrel']], ['', HOUR.dusk, ['robin', 'tit']]] as const) {
      const who: Record<string, number> = {}; let n = 0;
      for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) { const k = lives(i, j, hour, land, 0.2, false); if (k) { n++; who[k] = (who[k] ?? 0) + 1; } }
      expect(n / 1600, `${land} ${hour} ${JSON.stringify(who)}`).toBeGreaterThan(0.28); expect(n / 1600, JSON.stringify(who)).toBeLessThan(0.75);
      for (const k of not) expect(who[k]).toBeUndefined();
      expect(Object.keys(who).length).toBeGreaterThan(1);
    }
  });
});
