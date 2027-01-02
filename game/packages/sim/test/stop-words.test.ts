/** What is said where a stop begins and ends (stop-words.ts), the last of them who runs, and a village whose land has no story of its own once its trouble is over. */
import { describe, expect, it } from 'vitest';
import { ARCH, HAUL_PHASE, KIND, MAX_SEATS, NO_INPUT, STOPS, STOP_PHASE, createWorld, folkLine, goesOff, loadRooms, packHas, plainOver, registerRoom, ROOMS, step, stopLine, stopPhase, type Room, type World } from '../src';
import { FIGHT_COINS } from '../src/pack';
import { TALES } from '../src/land-tales';
import { SPEAKS, STOP_WORDS } from '../src/stop-words';
import { at, foes, room } from './trip-walk';

await loadRooms(['trip', 'trip2']);
const K = (id: string): number => STOPS.findIndex((s) => s.id === id);
const go = (w: World, ticks: number, each?: () => void): void => { const b = w.bodies, x = b.x[0], y = b.y[0]; for (let t = 0; t < ticks; t++) { b.hp[0] = b.maxHp[0]; b.x[0] = x; b.y[0] = y; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); each?.(); } };
const of = (w: World, id: string): number[] => foes(w).filter((i) => w.trip!.stop[i] === K(id) + 1 && w.bodies.hp[i] > 0);
const lines = (w: World, ticks: number): string[] => { const out: string[] = []; go(w, ticks, () => { const l = stopLine(w, [0]); if (l && out.at(-1) !== l.text) out.push(l.text); }); return out; };
/** All of a stop but one fall, the ones who can't run first, until nobody else is coming. */
function toTheLast(w: World, id: string): void { for (let n = 0; n < 200 && stopPhase(w, id) !== STOP_PHASE.won; n++) { const all = of(w, id).sort((p, q) => +(w.bodies.arch[p] === ARCH.swarmer) - +(w.bodies.arch[q] === ARCH.swarmer)); if (all.length > 1) w.bodies.hp[all[0]] = 0; go(w, 20); } }

describe('the words where a stop begins and ends', () => {
  it('belong to stops there are, and somebody at the stop can say them', () => {
    for (const [id, { starts, ends, after }] of Object.entries(STOP_WORDS)) {
      const s = STOPS[K(id)]; expect(s, id).toBeTruthy();
      const casts = [s.who.map((p) => p[1]), ...(s.or ?? []).map((o) => s.who.map((p, n) => o.find((x) => x[0] === n)?.[1] ?? p[1]))];
      if (starts) for (const who of casts) expect([...who, ...(s.with ?? []).map((p) => p[1])].some((a) => starts.some(([, arch]) => (arch === undefined ? !!SPEAKS[a] : arch === a))), `${id}: ${who}`).toBe(true);
      if (ends) for (const who of casts) expect(who.some((a) => SPEAKS[a]), id).toBe(true);
      if (after) expect(s.with?.length || id === 'carried', id).toBeTruthy();
    }
  });
  it('are there for every fight along the roads that no story has words for', () => {
    const silent = STOPS.filter((s) => s.who.length && !STOP_WORDS[s.id]?.starts && !s.warded && !Object.values(TALES).some((t) => t.leads?.[s.id])).map((s) => s.id);
    // (the besieged village and the hut have people who call, the ring of stones shuts without a word, and the others belong to a story's own code)
    expect(silent).toEqual(['besieged', 'hut', 'stones', ...silent.slice(3)]);
    expect(silent.filter((id) => ['cutters', 'vigil', 'march', 'bridge', 'hold', 'patrol'].includes(id))).toEqual([]);
  });
  it('have somebody at the grave say why he is in the way, whichever of them it is', () => {
    const { starts } = STOP_WORDS.vigil, s = STOPS[K('vigil')];
    for (const arch of [s.who[0][1], ...s.or!.map((o) => o[0][1])]) expect(starts!.some((q) => q[1] === arch), String(arch)).toBe(true);
    expect(s.name).not.toMatch(/knight/); // (the map names it before anybody knows who stands there)
  });
  it('the last of them gives up and runs: the stop is won, he is out of the fight, and gone once nobody is near', () => {
    const w = room(); [w.bodies.x[0], w.bodies.y[0]] = at(w, 'cutters');
    expect(lines(w, 120)).toContain(STOP_WORDS.cutters.starts![0][0]);
    const coins = packHas(w, 'coin'); toTheLast(w, 'cutters');
    expect(stopPhase(w, 'cutters')).toBe(STOP_PHASE.won); expect(packHas(w, 'coin')).toBe(coins + FIGHT_COINS);
    const off = foes(w).filter((i) => goesOff(w, i)); expect(off.length).toBe(1); expect(w.bodies.hp[off[0]]).toBeGreaterThan(0);
    expect(lines(w, 30)).toContain(STOP_WORDS.cutters.ends!);
    const hp = w.bodies.maxHp[0]; w.bodies.hp[0] = hp; go(w, 60 * 12); expect(w.bodies.hp[0]).toBe(hp);
    expect(foes(w).filter((i) => goesOff(w, i))).toEqual([]);
  });
});

describe('a villager carried off', () => {
  const land = (): World => { const d = ROOMS.trip2, by = (n: number) => d.markers.find((m) => m.id === `way-${n}`)!; registerRoom('tied' as Room, { ...d, id: 'tied' as Room, markers: [...d.markers, { ...by(5), id: 'carried' }, { ...by(4), id: 'before-carried' }, ...[0, 1, 2, 3, 4, 5, 6].map((n) => ({ ...by(5), id: `carried-${n}`, x: by(5).x + n * 0.9 })), ...[0, 1, 2, 3, 4].flatMap((n) => [{ ...by(6 + n), id: `haul-1-${n}` }, { ...by(4 - n), id: `haul-0-${n}` }])] }); return createWorld(3, 1, { room: 'tied' as Room, dummies: false }); };
  it('thanks whoever freed him, and pays; one they got away with pays nothing, and they say so', () => {
    for (const away of [false, true]) {
      const w = land(); [w.bodies.x[0], w.bodies.y[0]] = at(w, 'carried'); w.bodies.y[0] += 4; go(w, 30);
      expect(stopPhase(w, 'carried')).toBe(STOP_PHASE.fight);
      const coins = packHas(w, 'coin');
      if (away) { w.trip!.haul.fill(0); w.trip!.haul[0] = HAUL_PHASE.gone; expect(lines(w, 60)).toContain('Too slow! That one is ours now!'); }
      toTheLast(w, 'carried'); expect(stopPhase(w, 'carried')).toBe(STOP_PHASE.won);
      expect(packHas(w, 'coin') - coins, away ? 'got away' : 'freed').toBe(away ? 0 : FIGHT_COINS + 8);
      if (!away) expect(lines(w, 60 * 9)).toContain(STOP_WORDS.carried.after!);
    }
  });
});

describe('a land whose trouble has no story', () => {
  const land = (): World => { const d = ROOMS.trip, by = d.markers.find((m) => m.id === 'way-1')!; registerRoom('plain' as Room, { ...d, id: 'plain' as Room, markers: [...d.markers.filter((m) => m.id !== 'merchant'), { ...by, id: 'calm' }, { ...d.markers.find((m) => m.id === 'way-9')!, id: 'camp' }, ...[0, 1, 2, 3].map((n) => ({ ...by, id: `calm-villager-${n}`, x: by.x - n * 2.5 }))] }); const w = createWorld(3, 1, { room: 'plain' as Room, dummies: false }); [w.bodies.x[0], w.bodies.y[0]] = at(w, 'way-2'); go(w, 150); return w; };
  const heard = (w: World, secs: number): string[] => { const out: string[] = []; go(w, secs * 60, () => { const l = folkLine(w, [0]); if (l && out.at(-1) !== l.text) out.push(l.text); }); return out; };
  it('has its village say so once the place it came from is beaten, and give what they put together', () => {
    const w = land(); [w.bodies.x[0], w.bodies.y[0]] = at(w, 'calm'); w.bodies.y[0] += 3; expect(plainOver(w)).toBe(false);
    const before = heard(w, 30).join(' '); expect(before).toMatch(/Wizards/); expect(before).not.toMatch(/kettle/);
    const slots = w.trip!.stops, S = 14; slots[K('camp') * S] = STOP_PHASE.won; slots[K('camp') * S + 7] = 1; expect(plainOver(w)).toBe(true);
    const coins = packHas(w, 'coin'), after = heard(w, 30).join(' '); expect(after).toMatch(/Their camp's empty/); expect(packHas(w, 'coin')).toBe(coins + 10);
    expect(heard(w, 60).join(' ')).not.toMatch(/We all put something in/); // (once)
  });
  it('has its people speak of what has been beaten along the roads', () => {
    const w = land(); [w.bodies.x[0], w.bodies.y[0]] = at(w, 'calm'); w.bodies.y[0] += 3; heard(w, 30);
    w.trip!.stops[K('cutters') * 14] = STOP_PHASE.won; w.trip!.stops[K('cutters') * 14 + 7] = 1;
    let said = ''; for (let n = 0; n < 4; n++) { const i = [...w.bodies.kind].findIndex((k, j) => k === KIND.ally && w.bodies.arch[j] === ARCH.bystander && w.trip!.place[j] === (n % 2) * 2); [w.bodies.x[0], w.bodies.y[0]] = [w.bodies.x[i] + 1, w.bodies.y[i] + 1]; said += heard(w, 30).join(' '); }
    expect(said).toContain(STOP_WORDS.cutters.news!);
  });
});
