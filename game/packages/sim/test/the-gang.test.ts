/** The gang's story (land-tales.ts `chief`): Morten's gate, the three with names, what changes once one of them is beaten, and how it ends. On the first road, with the story's markers put on it. */
import { describe, expect, it } from 'vitest';
import { ARCH, folkLine, KIND, markerOf, MAX_SEATS, NO_INPUT, opensNow, packHas, step, stopLine, STOP_PHASE, stopPhase, STOPS, TALES, toldOf, type Room, type World } from '../src';
import { registerRoom, ROOMS } from '../src/world';
import { STOP_SLOTS } from '../src/trip-stops';
import { packGive } from '../src/pack';
import { spawnEnemy } from '../src/spawn';
import { room } from './trip-walk';

const ID = 'landb1000007' as Room, T = TALES.chief;
let made = false;
const land = (): World => {
  room(1, undefined, 3, 'trip');
  if (!made) { made = true;
    const def = ROOMS['trip' as Room], at = (id: string) => def.markers.find((m) => m.id === id)!, way = at('way-1'), v = at('village');
    const put = (id: string, m: { x: number; y: number }, x = 0, y = 0) => ({ id, x: m.x + x, y: m.y + y });
    registerRoom(ID, { ...def, id: ID, markers: [...def.markers, put('tale-chief', at('fire')), put('morten', way), put('morten-0', way, 0, -3), put('morten-1', way, 2, -3.4), put('morten-2', way, -2, -3.4), put('sissel', way, 24), put('sissel-0', way, 24, -3), put('sissel-home', v, 0, 6), put('sissel-home-0', v, -1, 6), put('sissel-home-1', v, 1, 6)] } as never);
  }
  return room(1, undefined, 3, ID);
};
const mid = (w: World, id: string) => markerOf(w.def, STOPS.find((s) => s.id === id)!.at)!, k = (id: string) => STOPS.findIndex((s) => s.id === id);
const win = (w: World, id: string): void => { w.trip!.stops[k(id) * STOP_SLOTS] = STOP_PHASE.won; };
function hold(w: World, at: { x: number; y: number }, secs: number, each = (): void => {}): string[] {
  const said: string[] = [];
  for (let t = 0; t < secs * 60; t++) {
    w.bodies.hp[0] = w.bodies.maxHp[0]; w.bodies.x[0] = at.x; w.bodies.y[0] = at.y; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); each();
    const l = folkLine(w, [0]) ?? stopLine(w, [0]), text = l && `${l.who}: ${l.text}`; if (text && !said.includes(text)) said.push(text);
  }
  return said;
}
/** The party comes along to a place from out of its people's sight. */
const comes = (w: World, m: { x: number; y: number }, secs: number): string[] => { hold(w, { x: m.x, y: m.y - 42 }, 2.5); return hold(w, m, secs); };
const gate = (w: World, secs = 20): string[] => comes(w, mid(w, 'calm-gate'), secs);

describe('the gang', () => {
  it('names somebody at each of the three, who has the health of a leader and says who he is', () => {
    for (const [id, l] of Object.entries(T.leads!)) expect(STOPS[k(id)].who[l.n], id).toBeDefined();
    expect(Object.keys(T.leads!).sort()).toEqual([...T.turns!.on].sort());
    const w = land(), v = mid(w, 'village');
    hold(w, { x: v.x, y: v.y + 45 }, 2);
    const bees = w.bodies.arch.findIndex((a, i) => i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && a === ARCH.beekeeper);
    expect(w.trip!.stop[bees]).toBe(k('village') + 1); expect(w.bodies.maxHp[bees]).toBeCloseTo(55 * 2.5, 5);
    expect(hold(w, v, 3)).toContain(`Bees: ${T.leads!.village.says[0]}`);
  });
  it('has the map point to Morten until he has begun, and to nobody a crowd has said nothing about', () => {
    const w = land(), m = mid(w, 'calm-gate'); expect(opensNow(w)).toBe(k('calm-gate'));
    hold(w, { x: m.x - 42, y: m.y }, 3); expect(toldOf(w)).toEqual([]); expect(opensNow(w)).toBe(k('calm-gate'));
    gate(w); expect(opensNow(w)).toBe(-1);
    const { def } = w, id = 'landb1000010' as Room, by = markerOf(def, 'morten')!; registerRoom(id, { ...def, id, markers: [...def.markers!, { id: 'silver', x: by.x - 40, y: by.y }, { id: 'silver-0', x: by.x - 40, y: by.y - 3 }, { id: 'silver-door', x: by.x - 40, y: by.y - 6 }] });
    const u = room(1, undefined, 3, id); hold(u, { x: by.x - 60, y: by.y }, 3); expect(u.bodies.kind.some((q, i) => i >= MAX_SEATS && q === KIND.ally)).toBe(true); expect(toldOf(u)).toEqual([]);
    // (and again once one of the three is beaten, as he has something to own up to)
    win(w, 'village'); hold(w, { x: m.x, y: m.y - 42 }, 1); expect(opensNow(w)).toBe(k('calm-gate')); gate(w, 30); expect(opensNow(w)).toBe(-1);
    win(w, 'camp'); expect(opensNow(w)).toBe(-1);
  });
  it('has Morten take two coins at his gate, if you have them, with two goblins who do nothing', () => {
    const w = land(); packGive(w, 'coin', 5); const had = packHas(w, 'coin');
    expect(gate(w)[0]).toBe('Morten: Good morning! Two coins. One for the road, and one so nothing happens to you.');
    expect(packHas(w, 'coin')).toBe(had - 2);
    // (and once he has said it they are each at their own post, not in one clump)
    const m = mid(w, 'calm-gate'); hold(w, { x: m.x, y: m.y + 20 }, 12);
    for (const n of [0, 1, 2]) { const q = markerOf(w.def, `morten-${n}`)!; expect([...w.bodies.kind.keys()].some((i) => i >= MAX_SEATS && w.bodies.kind[i] === KIND.ally && Math.hypot(w.bodies.x[i] - q.x, w.bodies.y[i] - q.y) < 0.7), `post ${n}`).toBe(true); }
    const u = land(), none = packHas(u, 'coin'); gate(u); expect(packHas(u, 'coin')).toBe(none >= 2 ? none - 2 : none);
  });
  it('has Sissel by her cart a little further on', () => {
    const w = land(), s = mid(w, 'calm-leaving'); expect(comes(w, s, 12)).toContain("Sissel: They took the goat. There's nothing left to take, so I'm going too.");
  });
  it('has her speak to a party that walked past Morten without stopping, and his goblins keep to words of their own', () => {
    const w = land(), m = mid(w, 'calm-gate'), s = mid(w, 'calm-leaving'); hold(w, { x: m.x - 42, y: m.y }, 2.5);
    const said: string[] = []; for (let x = m.x - 42; x < s.x; x += 0.5) said.push(...hold(w, { x, y: m.y }, 0.09));
    expect(said.some((q) => /^Morten/.test(q))).toBe(true); expect(hold(w, s, 6).join('\n')).toMatch(/They took the goat/);
    const his = T.turns!.told['calm-gate'].words!, g = markerOf(w.def, 'morten-1')!, u = land(); gate(u, 25);
    const theirs = hold(u, { x: g.x + 0.5, y: g.y + 0.8 }, 40).filter((q) => /^Goblin/.test(q)); expect(theirs.length).toBeGreaterThan(0);
    for (const q of theirs) { expect(q).not.toMatch(/hand on me|under the hay|telling them/); expect(his).not.toContain(q.slice(8)); }
  });
  it('has Morten take his coins once, also when a fight comes by as he does', () => {
    const w = land(); packGive(w, 'coin', 9); const had = packHas(w, 'coin'), m = mid(w, 'calm-gate'); hold(w, { x: m.x, y: m.y - 42 }, 2.5);
    let foe = -1; hold(w, m, 30, () => { if (foe < 0 && packHas(w, 'coin') < had) { foe = w.bodies.kind.findIndex((q, i) => i >= MAX_SEATS && q === 0); spawnEnemy(w, ARCH.swarmer, m.x + 6, m.y); } else if (foe >= 0 && w.clock[0] % 90 === 0) w.bodies.kind[foe] = 0; });
    expect(foe).toBeGreaterThan(0); expect(packHas(w, 'coin')).toBe(had - 2);
  });
  it('gives the coins back only to a party that paid', () => {
    const w = land(); win(w, 'camp'); const v = mid(w, 'village'); hold(w, { x: v.x, y: v.y + 45 }, 3);
    const had = packHas(w, 'coin'), said = hold(w, { x: v.x, y: v.y + 3 }, 60).join('\n');
    expect(said).toMatch(/You're not on it/); expect(said).not.toMatch(/your two coins/);
    // (and the village's own thanks are not lost if the story moves on before the party has come close enough to hear them)
    const u = land(); win(u, 'village'); u.trip!.stops[k('village') * STOP_SLOTS + 7] = 1; /* (it was fought over: trip.ts SS.met) */ hold(u, { x: v.x, y: v.y + 45 }, 3); win(u, 'camp'); hold(u, { x: v.x, y: v.y + 45 }, 3);
    const then = packHas(u, 'coin'); hold(u, { x: v.x, y: v.y + 3 }, 60); expect(packHas(u, 'coin') - then).toBe(packHas(w, 'coin') - had);
  });
  it('has Morten own up once one of the three is beaten, once, and take no more coins', () => {
    const w = land(); packGive(w, 'coin', 9); gate(w); const had = packHas(w, 'coin'); expect(gate(w, 30).join('\n')).not.toMatch(/It was me/);
    win(w, 'village'); const said = gate(w, 30);
    expect(said).toContain("Morten: It was me. I told them where people hid things. They said they'd leave me alone.");
    expect(said.join('\n')).toMatch(/chief's in the camp, [a-z-]+ of here/); expect(packHas(w, 'coin')).toBe(had);
    expect(gate(w, 30).join('\n')).not.toMatch(/It was me/);
  });
  it('has Morten speak to a wizard close by, also with a post of his gate between them', () => {
    const { def } = land(), m = markerOf(def, 'morten-0')!, id = 'landb1000009' as Room;
    registerRoom(id, { ...def, id, propRock: [...def.propRock, [m.x + 2, m.y - 0.6, m.x + 2, m.y + 0.6]] });
    const w = room(1, undefined, 3, id); gate(w); win(w, 'village'); hold(w, { x: m.x, y: m.y - 42 }, 3);
    expect(hold(w, { x: m.x + 4, y: m.y }, 20).join('\n')).toMatch(/It was me/);
  });
  it('ends with the camp: the roads are empty, the two are home, and one goblin still keeps the gate', () => {
    const w = land(), v = mid(w, 'village'); gate(w); win(w, 'camp');
    hold(w, { x: v.x, y: v.y + 45 }, 3); expect(stopPhase(w, 'village')).toBe(STOP_PHASE.won);
    const had = packHas(w, 'coin'), said = hold(w, { x: v.x, y: v.y + 3 }, 60);
    expect(said.join('\n')).toMatch(/Sissel: She walked home by herself/); expect(said.join('\n')).toMatch(/Morten: That's your kettle/); expect(said.join('\n')).toMatch(/That one's broken/);
    expect(packHas(w, 'coin')).toBeGreaterThanOrEqual(had + 4);
    const m = mid(w, 'calm-gate'), after = comes(w, { x: m.x, y: m.y - 1.2 }, 40);
    expect(after.join("\n")).not.toMatch(/Morten:/); expect(after.join("\n")).toMatch(/Goblin: He's gone [a-z-]+, with a sack/);
  });
});
