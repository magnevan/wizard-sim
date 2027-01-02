/** The people of a village somebody has taken, and the cult's captives (bystanders.ts): from the square they crouch in to their day after it. */
import { describe, expect, it } from 'vitest';
import { applyCheat, ARCH, clearWay, crowdLooks, crowdThings, CROWDS, FOLK, FOLK_DOES, folkDoes, folkLine, hashWorld, KIND, markerOf, MAX_SEATS, NO_INPUT, packHas, restore, snapshot, step, STOP_PHASE, stopPhase, STOPS, toldOf, type Room, type World } from '../src';
import { placesIn } from '../src/folk';
import { TALES } from '../src/land-tales';
import { spawnEnemy } from '../src/spawn';
import { weaponBlow } from '../src/blows';
import { registerRoom, ROOMS } from '../src/world';
import { room } from './trip-walk';

const D = FOLK_DOES;
const LANDS: Room[] = ['trip', 'trip2', 'trip3', 'trip4', 'trip5', 'trip6'];
const people = (w: World): number[] => Array.from(w.bodies.kind.keys()).filter((i) => w.bodies.kind[i] === KIND.ally && w.bodies.arch[i] === ARCH.bystander);
const doing = (w: World): number[] => people(w).map((i) => folkDoes(w, i)!.does);
const midOf = (w: World, id: string) => markerOf(w.def, STOPS.find((s) => s.id === id)!.at)!;
/** A wizard who can't be hurt stands at a spot for so many s. */
function hold(w: World, at: { x: number; y: number }, secs: number, each = (): void => {}): void {
  for (let t = 0; t < secs * 60; t++) { w.bodies.hp[0] = w.bodies.maxHp[0]; w.bodies.x[0] = at.x; w.bodies.y[0] = at.y; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); each(); }
}
/** A land with this stop in it, the party at its middle, and nobody of theirs beaten yet. */
function reached(id: string): World | undefined {
  for (const seed of LANDS) {
    const w = room(1, undefined, 3, seed);
    if (!markerOf(w.def, STOPS.find((s) => s.id === id)!.at)) continue;
    hold(w, midOf(w, id), 3);
    if (stopPhase(w, id) !== STOP_PHASE.dormant) return w;
  }
  return undefined;
}
const beat = (w: World, id: string, within = 45): void => { const m = midOf(w, id); for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && Math.hypot(w.bodies.x[i] - m.x, w.bodies.y[i] - m.y) < within) w.bodies.hp[i] = 0; };

describe('the people of a place somebody has taken', () => {
  it('leave nothing open in what they say but the names of villages', () => {
    const w = room(1, undefined, 3, 'trip3'), at = STOPS.find((s) => s.id === 'village')!, texts: string[] = [], find = (v: unknown): void => { if (typeof v === 'string') texts.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(find); };
    find(CROWDS); find(TALES);
    expect(texts.filter((t) => t.includes('{')).map((t) => placesIn(w, t.replace(/\{way(:[\w-]+)?\}/g, 'east'), 'calm', at)).filter((t) => /\{(?!village:(calm|village|taken)\})/.test(t))).toEqual([]);
    expect(placesIn(w, 'Look out for {place}.', 'calm', STOPS.find((s) => s.id === 'besieged'))).toBe('Look out for {village:besieged} and the dead.');
    expect(placesIn(w, 'She lives {there}.', 'taken', undefined)).toBe('She lives down the road.');
  });
  it('captives find their way round what stands about, from wherever they were left', () => {
    const lost: string[] = [];
    for (const seed of LANDS) {
      const w = room(1, undefined, 3, seed);
      if (!markerOf(w.def, STOPS.find((s) => s.id === 'captives')!.at)) continue;
      const m = midOf(w, 'captives'); hold(w, m, 3);
      hold(w, { x: m.x + 4.5, y: m.y + 1.5 }, 50, () => { if (stopPhase(w, 'captives') !== STOP_PHASE.won) beat(w, 'captives'); });
      const start = snapshot(w);
      for (let q = 0; q < 9; q++) {
        restore(w, start);
        people(w).forEach((i, n) => { const c = q * 3 + n, x = m.x - 6 + (c % 5) * 3, y = m.y - 4 + Math.floor(c / 5) * 2.5; if (clearWay(w, m.x, m.y, x, y)) { w.bodies.x[i] = x; w.bodies.y[i] = y; } });
        hold(w, { x: m.x + 4.5, y: m.y + 1.5 }, 25);
        for (const i of people(w)) { const d = Math.hypot(w.bodies.x[i] - m.x, w.bodies.y[i] - m.y); if (d < 14) lost.push(`${seed} ${q}: ${i} is ${d.toFixed(1)} u off`); }
      }
    }
    expect(lost).toEqual([]);
  });

  it('a land has nobody twice, and whoever is caught in it has a face for that', () => {
    const wrong: string[] = [], met = new Set<number>();
    for (const seed of LANDS) {
      const w = room(1, undefined, 3, seed), all = crowdLooks(w);
      all.forEach((q) => met.add(q));
      if (new Set(all).size !== all.length) wrong.push(`${seed}: ${all}`);
    }
    for (const { id } of CROWDS) { const w = reached(id); for (const i of w ? people(w) : []) if (FOLK.glad.some((q) => q === folkDoes(w!, i)!.who)) wrong.push(`${id}: ${folkDoes(w!, i)!.who} is caught`); }
    expect(wrong).toEqual([]);
    expect(met.size).toBeGreaterThan(8);
  });

  for (const { id, first } of CROWDS.filter((c) => !c.calm && !c.cast)) {
    const w = reached(id);
    it(`${id}: stands in a land to be tested in`, () => expect(w).toBeDefined());
    if (!w) continue;
    const start = snapshot(w), at = midOf(w, id);
    const win = (each = (): void => {}, secs = 60): void => { restore(w, start); hold(w, at, secs, () => { if (stopPhase(w, id) !== STOP_PHASE.won) beat(w, id); each(); }); };

    it(`${id}: they keep down while it lasts, and nobody touches them`, () => {
      restore(w, start);
      const n = people(w).length;
      expect(n).toBeGreaterThan(2);
      expect(doing(w).every((d) => d === D.cowers || d === D.tied)).toBe(true);
      hold(w, at, 6);
      expect(people(w).length).toBe(n);
      expect(people(w).every((i) => w.bodies.hp[i] === w.bodies.maxHp[i])).toBe(true);
    });

    it(`${id}: beaten, two say what it was and give what they have, once`, () => {
      const said: string[] = [], coins = ((): number => { restore(w, start); return packHas(w, 'provisions'); })();
      win(() => { const l = folkLine(w, [0]); if (l && l.text !== said[said.length - 1] && !l.key.includes('/word/')) said.push(l.text); });
      expect(first.some((lines) => lines.every((q) => said.includes(q.text)))).toBe(true);
      expect(said.every((t) => !/[{}]/.test(t) && !/  /.test(t))).toBe(true);
      expect(new Set(said).size).toBe(said.length);
      if (id === 'village') expect(packHas(w, 'provisions')).toBe(coins + 2);
      for (const k of toldOf(w)) expect(STOPS[k].id).not.toBe(id);
    });

    it(`${id}: then go on with their day, and say the same to everybody`, () => {
      win();
      const a = snapshot(w);
      if (id === 'captives') { const mid = people(w).map((i) => [w.bodies.x[i], w.bodies.y[i]]); hold(w, at, 60); const now = people(w); expect(now.length === 0 || now.some((i, n) => Math.hypot(w.bodies.x[i] - (mid[n]?.[0] ?? 0), w.bodies.y[i] - (mid[n]?.[1] ?? 0)) > 4)).toBe(true); return; }
      const did = new Set<number>(); let still = 0, most = 0;
      const was = new Map<number, string>();
      hold(w, at, 60, () => { doing(w).forEach((d) => did.add(d)); const key = people(w).map((i) => `${Math.round(w.bodies.x[i] * 2)},${folkDoes(w, i)!.does}`).join(); still = was.get(0) === key ? still + 1 : 0; was.set(0, key); most = Math.max(most, still); });
      for (const d of [D.goes, D.tends, D.looks, D.fetches]) expect(did.has(d)).toBe(true);
      expect(most).toBeLessThan(60 * 12);
      const h = hashWorld(w); restore(w, a); hold(w, at, 60); expect(hashWorld(w)).toBe(h);
    });

    it(`${id}: whoever is tied has a post at their back, and whoever bends down has a basket to bend over`, () => {
      restore(w, start);
      const off: string[] = [], things = crowdThings(w), by = (i: number, what: string): [number, number] => things.filter((q) => q.what === what).map((q): [number, number] => [q.x - w.bodies.x[i], q.y - w.bodies.y[i]]).sort((p, q) => Math.hypot(...p) - Math.hypot(...q))[0] ?? [Infinity, Infinity];
      for (const i of people(w)) if (folkDoes(w, i)!.does === D.tied && Math.hypot(...by(i, 'post')) > 0.1) off.push(`tied ${i}`);
      win(() => { for (const i of people(w)) { const f = folkDoes(w, i)!, [x, y] = by(i, 'basket'), a = w.bodies.face[i] * Math.PI * 2; if (f.does === D.tends && f.t > 60 && (Math.hypot(x, y) > 1.6 || Math.cos(a) * x + Math.sin(a) * y < 0.3)) off.push(`bent ${i} ${x.toFixed(1)},${y.toFixed(1)}`); } }, 90);
      expect([...new Set(off)]).toEqual([]);
    });

    it(`${id}: get down when an enemy comes, and up when it is gone`, () => {
      win(undefined, 25); // (the captives are still about then)
      const i = people(w)[0], e = spawnEnemy(w, ARCH.swarmer, w.bodies.x[i] + 5, w.bodies.y[i]);
      hold(w, at, 1);
      expect(doing(w)).toContain(D.cowers);
      w.bodies.kind[e] = KIND.none;
      hold(w, at, 8);
      expect(doing(w)).not.toContain(D.cowers);
    });

    it(`${id}: a party that was far off when it ended hears it all when it comes`, () => {
      restore(w, start);
      const bread = packHas(w, 'provisions') + packHas(w, 'coin'), i = people(w)[0], away = { x: w.bodies.x[i] + 45, y: w.bodies.y[i] };
      hold(w, away, 40, () => { if (stopPhase(w, id) !== STOP_PHASE.won) beat(w, id, 150); });
      expect(stopPhase(w, id)).toBe(STOP_PHASE.won);
      const paid = packHas(w, 'provisions') + packHas(w, 'coin');
      expect(toldOf(w)).toEqual([]); // (nothing is on the map that nobody spoke of)
      if (id === 'captives') return; // (they had gone home)
      hold(w, at, 60);
      expect(packHas(w, 'provisions') + packHas(w, 'coin')).toBeGreaterThan(paid);
      expect(paid).toBeGreaterThanOrEqual(bread);
    });

    it(`${id}: no blade meets them`, () => {
      restore(w, start);
      for (const i of people(w)) weaponBlow(w, 0, 0, { dmg: 30, scale: 1, reach: 60, half: 0.5, knock: 4, look: 0, move: 'sweep' } as never);
      expect(people(w).every((i) => w.bodies.hp[i] === w.bodies.maxHp[i])).toBe(true);
    });

    if (id !== 'captives') it(`${id}: walk round a wizard who stands in their way`, () => {
      win();
      const near = new Map<number, number>(); let most = 0;
      hold(w, at, 90, () => { for (const i of people(w)) { const n = folkDoes(w, i)!.does === D.goes && Math.hypot(w.bodies.x[i] - at.x, w.bodies.y[i] - at.y) < 1.6 ? (near.get(i) ?? 0) + 1 : 0; near.set(i, n); most = Math.max(most, n); } });
      expect(most).toBeLessThan(60 * 5);
    });

    it(`${id}: a game master who lays it again finds them where they were`, () => {
      win();
      const k = STOPS.findIndex((s) => s.id === id);
      if (!applyCheat(w, { do: 'gmReset', arg: k })) return;
      hold(w, at, 3);
      if (stopPhase(w, id) !== STOP_PHASE.won) expect(doing(w).every((d) => d === D.cowers || d === D.tied)).toBe(true);
    });
  }

  it('a skipped place has told nobody of anything', () => {
    const w = room(1, undefined, 3, 'trip3');
    for (const { id } of CROWDS) applyCheat(w, { do: 'gmSkip', arg: STOPS.findIndex((s) => s.id === id) });
    hold(w, midOf(w, 'taken'), 5);
    expect(toldOf(w)).toEqual([]);
  });

  it('a village at peace has its people about, who say once where the trouble is, and nothing to fight', () => {
    const one = ROOMS.trip, hub = markerOf(one, 'village')!;
    const markers = one.markers.filter((m) => !/^raid-/.test(m.id)).map((m) => (m.id === 'village' ? { ...m, id: 'calm' } : m.id.startsWith('villager-') ? { ...m, id: `calm-${m.id}` } : /^(before|behind)-village$/.test(m.id) ? { ...m, id: m.id.replace('village', 'calm') } : m));
    registerRoom('landb1000003' as Room, { ...one, id: 'landb1000003', markers } as never);
    const w = room(1, undefined, 3, 'landb1000003' as Room), had = packHas(w, 'provisions'), said: string[] = [], coins = packHas(w, 'coin');
    hold(w, { x: hub.x - 60, y: hub.y }, 3);
    expect(stopPhase(w, 'calm')).toBe(STOP_PHASE.won);
    expect(people(w).length).toBeGreaterThan(3);
    hold(w, hub, 60, () => { const l = folkLine(w, [0]); if (l && l.text !== said[said.length - 1] && !l.key.includes('/word/')) said.push(l.text); });
    expect(said.length).toBe(4);
    expect(said[2]).toMatch(/lamps went out, (north|south|east|west)/);
    expect(toldOf(w).map((k) => STOPS[k].id)).toEqual(['town']);
    expect([packHas(w, 'provisions') - had, packHas(w, 'coin') - coins]).toEqual([1, 0]);
    expect(w.bodies.kind.some((k, i) => k === KIND.enemy && Math.hypot(w.bodies.x[i] - hub.x, w.bodies.y[i] - hub.y) < 50)).toBe(false);
    hold(w, { x: hub.x - 60, y: hub.y }, 8); said.length = 0;
    hold(w, hub, 30, () => { const l = folkLine(w, [0]); if (l && !l.key.includes('/word/')) said.push(l.text); });
    expect(said).toEqual([]);
  });

  it('two villages in one land each have their own people', () => {
    const one = ROOMS.trip, hub = markerOf(one, 'village')!, by = markerOf(one, 'cutters')!, at = { x: by.x, y: by.y };
    const people2 = one.markers.filter((m) => /^(raid|villager)-/.test(m.id));
    const markers = [...one.markers.filter((m) => !people2.includes(m)), ...people2.map((m) => ({ ...m, id: `village-${m.id}` })), { ...hub, id: 'taken', ...at }, ...people2.map((m) => ({ ...m, id: `taken-${m.id}`, x: at.x + m.x - hub.x, y: at.y + m.y - hub.y }))];
    registerRoom('landb1000002' as Room, { ...one, id: 'landb1000002', markers } as never);
    const w = room(1, undefined, 3, 'landb1000002' as Room);
    // (and nobody lives in both as long as there are others)
    const all = crowdLooks(w);
    expect([all.length, new Set(all).size]).toEqual([12, 11]);
    for (const id of ['taken', 'village']) {
      const m = midOf(w, id);
      hold(w, m, 3);
      expect(people(w).filter((i) => Math.hypot(w.bodies.x[i] - m.x, w.bodies.y[i] - m.y) < 40).length, id).toBe(3);
    }
  });
});
