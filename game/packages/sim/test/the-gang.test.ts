/** The gang's story (land-tales.ts `chief`): Morten's gate, the three with names, what changes once one of them is beaten, and how it ends. On the first road, with the story's markers put on it. */
import { describe, expect, it } from 'vitest';
import { ARCH, folkLine, KIND, markerOf, MAX_SEATS, NO_INPUT, packHas, step, stopLine, STOP_PHASE, stopPhase, STOPS, TALES, type Room, type World } from '../src';
import { registerRoom, ROOMS } from '../src/world';
import { STOP_SLOTS } from '../src/trip-stops';
import { packGive } from '../src/pack';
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
  it('has Morten own up once one of the three is beaten, once, and take no more coins', () => {
    const w = land(); packGive(w, 'coin', 9); gate(w); const had = packHas(w, 'coin'); expect(gate(w, 30).join('\n')).not.toMatch(/It was me/);
    win(w, 'village'); const said = gate(w, 30);
    expect(said).toContain("Morten: It was me. I told them where people hid things. They said they'd leave me alone.");
    expect(said.join('\n')).toMatch(/He's in the camp, [a-z-]+ of here/); expect(packHas(w, 'coin')).toBe(had);
    expect(gate(w, 30).join('\n')).not.toMatch(/It was me/);
  });
  it('ends with the camp: the roads are empty, the two are home, and one goblin still keeps the gate', () => {
    const w = land(), v = mid(w, 'village'); gate(w); win(w, 'camp');
    hold(w, { x: v.x, y: v.y + 45 }, 3); expect(stopPhase(w, 'village')).toBe(STOP_PHASE.won);
    const had = packHas(w, 'coin'), said = hold(w, { x: v.x, y: v.y + 3 }, 60);
    expect(said.join('\n')).toMatch(/Sissel: She walked home by herself/); expect(said.join('\n')).toMatch(/Morten: That's your kettle/); expect(said.join('\n')).toMatch(/That one's broken/);
    expect(packHas(w, 'coin')).toBeGreaterThanOrEqual(had + 4);
    const m = mid(w, 'calm-gate'), after = comes(w, { x: m.x, y: m.y - 1.2 }, 40);
    expect(after.join('\n')).not.toMatch(/Morten/); expect(after.some((s) => /^Goblin: /.test(s))).toBe(true);
  });
});
