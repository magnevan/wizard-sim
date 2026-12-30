/** The land of the oath (oath-land.ts, oath-tale.ts): each knight is won the way he asks for, goes up to the hill and is there in the last fight; doors kept from the king leave gaps; and it ends. On a land kept for good. */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  ARCH, DOOR_IS, EL, FORM, KIND, MAX_SEATS, N_EL, NO_INPUT, OATH_LAND, OATH_PHASE, bringsDoor, STOPS, STOP_PHASE, createWorld, devOath, doorsNow, doorsSaved, folkLine, goesUp, hashWorld, inHonour, inOath, knightsWon, landDrum, markerOf, oathNow, step, stopLine, stopPhase, stopsNow, strokes, swornBody, taleEnded, type Room, type World,
} from '../src';
import { crowdOf, isCrowded } from '../src/bystanders';
import { withDoors } from '../src/doors';
import { applyHit } from '../src/hit';
import { packHas } from '../src/pack';
import type { Mode } from '../src/mode';
import { onScreen } from '../src/wayside';
import { STOP_SLOTS } from '../src/trip-stops';
import { workCount, workTake } from '../src/work';
import { kept } from './kept-land';
import { playOath } from './oath-land-walk';

const ID = 'landb188c8d4' as Room;
beforeAll(() => kept(ID));
const land = (seats = 1): World => createWorld(3, seats, { room: ID, dummies: false });
/** The party stands by marker `id` for `secs`, and what it hears. */
function stand(w: World, id: string, dx: number, dy: number, secs: number, each: () => void = () => {}): string[] {
  const m = markerOf(w.def, id)!, said: string[] = [];
  for (let n = 0; n < secs * 60; n++) {
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { w.bodies.x[s] = m.x + dx + s; w.bodies.y[s] = m.y + dy; w.bodies.hp[s] = w.bodies.maxHp[s]; w.bodies.downed[s] = 0; }
    each(); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT));
    const l = stopLine(w, [0]) ?? folkLine(w, [0]); if (l && !said.includes(l.text)) said.push(l.text);
  }
  return said;
}
const last = (w: World, k: number): void => { const i = swornBody(w, k); if (i >= 0) w.bodies.hp[i] = 1; };
/** Wizard 0's spell of `n` arcane on body `to`; what it did. */
const does = (w: World, to: number, n: number): number => { const e = new Uint8Array(N_EL); e[EL.arcane - 1] = n; return applyHit(w, to, e, 0, { scale: 1, heal: false, scald: false, freeze: false, source: 0, dirX: 0, dirY: -1, push: 0, spell: true }); };

describe('the land of the oath', () => {
  it('is on no other road', () => { const w = createWorld(3, 1, { room: 'trip' as Room, dummies: false }); expect(w.oath).toBeNull(); expect(inOath(w)).toBe(false); });
  it('has the knight in the cutting kneel, thank you, and go up the hill with his stone', () => {
    const w = land(); stand(w, 'cutting-0', -10, 0, 1);
    expect(stopPhase(w, 'cutting')).not.toBe(STOP_PHASE.won);
    const said = stand(w, 'cutting-0', -3, 0, 4, () => last(w, 0));
    expect(knightsWon(w)).toBe(1); expect(said).toContain("Well struck. Now I may go up. I'm not to say to whom.");
    const up = goesUp(w)[0]; expect(w.bodies.kind[up.i]).toBe(KIND.ally); expect(swornBody(w, 0)).toBe(-1);
    stand(w, 'cutting-0', -3, 0, 3); expect(goesUp(w)[0].carries).toBe(true); expect(stopPhase(w, 'cutting')).toBe(STOP_PHASE.won);
    // nobody sees him go
    stand(w, 'cutting-0', -60, 0, 2); expect(goesUp(w)).toHaveLength(0);
  });
  it('has him get up once more for a friend, and feel little from far off', () => {
    const w = land(2); stand(w, 'cutting-0', -10, 0, 2);
    const i = swornBody(w, 0), far = does(w, i, 3); w.bodies.x[0] = w.bodies.x[i] - 2; w.bodies.y[0] = w.bodies.y[i]; const close = does(w, i, 3);
    expect(far).toBeLessThan(close / 4);
    let n = 0; const said = stand(w, 'cutting-0', -3, 0, 7, () => { if (n++ < 60 || (n > 200 && n < 260)) last(w, 0); });
    expect(said).toContain('Once more. There are more of you.'); expect(knightsWon(w)).toBe(1);
  });
  it('has one brother cover the other, and both kneel at once', () => {
    const w = land(); stand(w, 'sheepfold-0', 0, 7, 6);
    const spear = swornBody(w, 1), shield = swornBody(w, 2), b = w.bodies;
    expect(does(w, shield, 3)).toBe(0);
    const dx = b.x[shield] - b.x[spear], dy = b.y[shield] - b.y[spear];
    b.x[0] = b.x[spear] + dx * 2; b.y[0] = b.y[spear] + dy * 2; expect(does(w, spear, 3)).toBe(0);
    b.x[0] = b.x[spear] - dx * 2; b.y[0] = b.y[spear] - dy * 2; expect(does(w, spear, 3)).toBeGreaterThan(0);
    stand(w, 'sheepfold-0', 0, 5, 2, () => last(w, 1)); expect(knightsWon(w)).toBe(2);
  });
  it("counts strokes at Steinar's once the levy are gone, and begins again when he has nine", () => {
    const w = land(), b = w.bodies; stand(w, 'steinar-home', 1, 2, 2);
    const him = swornBody(w, 4); expect(strokes(w)).toBeNull(); expect(does(w, him, 3)).toBe(0);
    const clear = (): void => { for (let i = MAX_SEATS; i < b.kind.length; i++) if (i !== swornBody(w, 4) && b.kind[i] === KIND.enemy && b.arch[i] === ARCH.skeleton) b.hp[i] = 0; };
    stand(w, 'steinar-home', 1, 2, 4, clear); expect(strokes(w)).not.toBeNull();
    let n = 0; const said = stand(w, 'steinar-0', -9, 0, 9, () => { clear(); if (n++ % 45 === 0) { const i = swornBody(w, 4); if (i >= 0) does(w, i, 1); } });
    expect(said.some((l) => /^Two to /.test(l))).toBe(true); expect(said.some((l) => l.endsWith("I'm beaten."))).toBe(true); expect(knightsWon(w)).toBe(1);
  });
  it('has the row on the bridge drop its doors for whoever gets behind it', () => {
    const w = land(); if (!markerOf(w.def, 'doorbridge')) return;
    stand(w, 'doorbridge-end-0', 0, 0, 1.5); const doors = (): number => doorsNow(w).filter((d) => d.form === FORM.row && d.is === DOOR_IS.up).length;
    expect(doors()).toBe(OATH_LAND.row.n);
    stand(w, 'doorbridge-end-1', 0, 0, OATH_LAND.row.breaks + 0.8); expect(doors()).toBe(0);
  });
  it('has those you have beaten beside Yrsa in the last fight, and not the others', () => {
    for (const [won, n] of [[0, 0], [0b10001, 2], [0b11111, 5]] as const) { const w = land(); devOath(w, won, false); stand(w, 'hollow', 0, 40, 1); expect(oathNow(w)!.allies.length - 1).toBe(n); }
  });
  it('lets a wizard walk in between Yrsa and all five, and a second one after the fight has begun', () => {
    for (const x of [-2, 0, 2]) {
      const w = land(2); devOath(w, 0b11111, false); stand(w, 'hollow', x, 40, 1);
      const m = markerOf(w.def, 'hollow')!, b = w.bodies, north = Array.from({ length: MAX_SEATS }, () => ({ ...NO_INPUT, moveY: -127 }));
      b.x[1] = m.x + x + 1; b.y[1] = m.y + 44; b.x[0] = m.x + x; b.y[0] = m.y + 32;
      let first = 0; for (let k = 0; k < 600 && b.y[1] - m.y > 17; k++) { step(w, north); if (!first && oathNow(w)!.phase !== 0) first = k; b.hp[0] = b.maxHp[0]; b.hp[1] = b.maxHp[1]; }
      expect(first, `${x}: ${b.y[0] - m.y} ${b.y[1] - m.y}`).toBeGreaterThan(0); expect(b.y[1] - m.y).toBeLessThan(17.1);
    }
  });
  it('leaves gaps in his ring for the doors that never got there', () => {
    const doors = (saved: boolean): number => { const w = land(); if (saved) for (const id of ['whitepath', 'besieged']) w.trip!.stops[STOPS.findIndex((s) => s.id === id) * STOP_SLOTS] = STOP_PHASE.won; expect(doorsSaved(w)).toBe(saved ? 2 : 0); stand(w, 'hollow', 0, 14, 7); return doorsNow(w).filter((d) => d.form === FORM.ring).length; };
    expect(doors(false) - doors(true)).toBe(2);
  });
  it('sends the rest of them to a village where the party fell after beating the first', () => {
    const w = land(), b = w.bodies, stop = STOPS.findIndex((q) => q.id === 'besieged') + 1; stand(w, 'besieged', 0, 40, 1);
    // (all who are there from the start are beaten, and then the party goes down)
    stand(w, 'besieged', 0, 6, 1); for (let i = MAX_SEATS; i < b.kind.length; i++) if (w.trip!.stop[i] === stop && b.kind[i] === KIND.enemy) b.hp[i] = 0;
    const m = markerOf(w.def, 'besieged')!; for (let n = 0; n < 400 && stopPhase(w, 'besieged') !== STOP_PHASE.laid; n++) { b.x[0] = m.x; b.y[0] = m.y + 6; b.hp[0] = 0; b.downed[0] = 1; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); }
    expect(stopPhase(w, 'besieged')).toBe(STOP_PHASE.laid);
    stand(w, 'besieged', 0, 4, 12, () => { for (let i = MAX_SEATS; i < b.kind.length; i++) if (w.trip!.stop[i] === stop && b.kind[i] === KIND.enemy) b.hp[i] = 0; }); expect(stopPhase(w, 'besieged')).toBe(STOP_PHASE.won);
  });
  it('has somebody waiting at every fight the map shows', () => {
    const at = stopsNow(land()).filter((q) => !q.id.startsWith('calm') && q.phase !== STOP_PHASE.won); expect(at.length).toBeGreaterThan(8);
    for (const q of at) {
      const w = land(), b = w.bodies; let n = 0;
      stand(w, STOPS[q.k].at, 0, 30, 1); stand(w, STOPS[q.k].at, 0, 9, 1, () => { for (let i = MAX_SEATS; i < b.kind.length; i++) if ((b.kind[i] === KIND.enemy || b.arch[i] === ARCH.yrsa) && Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < 45) n = Math.max(n, 1); });
      expect(n, q.id).toBe(1);
    }
  });
  it('sends the levy home at the end, and leaves the drummer to it', () => {
    const w = land(); devOath(w, 0b1); stand(w, 'smallbarrows', 0, 20, 2); expect(landDrum(w)?.on).toBe(true);
    const after = land(); devOath(after, 0b1); stand(after, 'wedding', 2, 40, 1); stand(after, 'wedding', 3, 1, 3);
    expect([...after.bodies.kind].filter((k, i) => k && inHonour(after, i))).toHaveLength(2); expect(after.bodies.kind.some((k, i) => k === KIND.enemy && after.bodies.arch[i] === ARCH.skeleton)).toBe(false);
  });
  it("leaves the knight at Steinar's alone with his count once the levy are sent home", () => {
    const w = land(), b = w.bodies; devOath(w, 0); stand(w, 'steinar-0', 0, 45, 1); const said = stand(w, 'steinar-0', -3, 0, 6);
    expect(b.kind.some((k, i) => k === KIND.enemy && b.arch[i] === ARCH.skeleton)).toBe(false); expect(stopPhase(w, 'steinar')).toBe(STOP_PHASE.fight); expect(strokes(w)).not.toBeNull(); expect(said.some((l) => /^\w+ to \w+\.$/.test(l) || l.startsWith('Nine.'))).toBe(true);
  });
  it('takes the king up when everybody leaves, with the wounds he has, and ends once he is dead', () => {
    const w = land(); stand(w, 'hollow', 0, 14, 5); const k = oathNow(w)!.king; expect(k).toBeGreaterThan(0);
    stand(w, 'ingrid', 0, 0, 1); expect(oathNow(w)!.king).toBe(-1); expect(w.bodies.kind[k] === KIND.enemy && w.bodies.arch[k] === ARCH.king).toBe(false); expect(taleEnded(w)).toBe(false);
    devOath(w, 0b1); stand(w, 'hollow', 0, 40, 1); expect(taleEnded(w)).toBe(true); expect(stopPhase(w, 'whitepath')).toBe(STOP_PHASE.won); expect(stopPhase(w, 'smallbarrows')).not.toBe(STOP_PHASE.won); expect(stopPhase(w, 'sheepfold')).not.toBe(STOP_PHASE.won);
  });
  it('is won at its first knight by two who really fight him', () => { const got = playOath(ID, 2, { only: ['cutting'] }); expect(got.places.map((p) => [p.id, p.won])).toEqual([['cutting', true]]); expect(got.knights).toBe(1); }, 60000);
  it.each([[0, 'cutting-0', -3, 0], [1, 'sheepfold-0', 0, 5], [3, 'stonecamp-0', 0, 5], [4, 'steinar-0', -3, 0]] as const)('lets nobody who has been won vanish in sight, however long a party stays to watch (%i, %s)', (k, id, dx, dy) => {
    const w = land(), b = w.bodies; stand(w, id, dx, dy + 30, 1);
    stand(w, id, dx, dy, 14, () => { for (let i = MAX_SEATS; i < b.kind.length; i++) if (w.trip!.stop[i] && b.kind[i] === KIND.enemy && ![0, 1, 2, 3, 4].some((q) => swornBody(w, q) === i)) b.hp[i] = 0; last(w, k); if (k === 4 && swornBody(w, 4) >= 0) w.oath!.land[16] = 9; });
    expect(goesUp(w).length, id).toBe(k === 1 ? 2 : 1);
    let was = goesUp(w), seen = 0, most = 0; workCount(true); workTake(); stand(w, id, dx, dy, 110, () => { most = Math.max(most, workTake().ways ?? 0); const now = goesUp(w); for (const g of was) if (!now.some((q) => q.k === g.k)) { expect(onScreen(w, b.x[g.i], b.y[g.i]), `${g.id} at ${b.x[g.i]}, ${b.y[g.i]}`).toBe(false); seen++; } was = now; });
    // (his way is laid: no search over the land inside a tick, only of a small square by a rock)
    workCount(false); expect(most, id).toBeLessThan(33000); expect(goesUp(w), id).toHaveLength(0); expect(seen, id).toBeGreaterThan(0);
  });
  it('has no door over the head of one of the levy who is dead', () => {
    const w = land(), b = w.bodies; stand(w, 'whitepath', 0, 40, 1);
    const with_ = (): number[] => [...b.kind.keys()].filter((i) => bringsDoor(w, i)); const had = with_(); expect(had.length).toBeGreaterThan(0);
    for (const i of had) b.kind[i] = KIND.none; expect(with_()).toHaveLength(0);
  });
  it.each([['whitepath', 0, 36, 3], ['besieged', -14, -62, 4]] as const)('has the levy at %s walk in file up towards the hill with doors over their heads, and throw them down a second or two into the fight', (id, dx, dy, most) => {
    const w = land(), b = w.bodies, hill = markerOf(w.def, 'hollow')!, all = (): number[] => [...b.kind.keys()].filter((i) => bringsDoor(w, i)), k = STOPS.findIndex((s) => s.id === id) * STOP_SLOTS;
    stand(w, id, dx, dy, 2); expect(all().length).toBeGreaterThanOrEqual(most);
    // (somebody just off their screen sees them on their way)
    const file = (): number[] => all().filter((i) => w.trip!.place[i] < 6 && (id === 'whitepath' || w.trip!.place[i] < 4)), one = file()[0]; let first: number[] = [];
    stand(w, id, dx, dy, 4); first = file().map((i) => Math.hypot(b.x[i] - hill.x, b.y[i] - hill.y));
    stand(w, id, dx, dy, 5); expect(w.trip!.stops[k]).toBe(STOP_PHASE.laid);
    file().forEach((i, n) => expect(first[n] - Math.hypot(b.x[i] - hill.x, b.y[i] - hill.y), `${i}`).toBeGreaterThan(1.5));
    const m = markerOf(w.def, id)!; let up = -1, still = 0, gone = -1;
    stand(w, id, b.x[one] - m.x + 6, b.y[one] - m.y, 6, () => { if (w.trip!.stops[k] !== STOP_PHASE.fight) return; if (up < 0) up = w.clock[0]; if (file().length) still = w.clock[0] - up; else if (gone < 0) gone = w.clock[0] - up; });
    expect(up).toBeGreaterThan(0); expect(still).toBeGreaterThan(50); expect(gone).toBeGreaterThan(0); expect(gone).toBeLessThan(180);
  });
  it('has the knight in the camp and the goblins at his table really fight, and none of them get him to his knee', () => {
    const w = land(), b = w.bodies; stand(w, 'stonecamp-0', 0, 30, 1); let his = 0, theirs = 0;
    stand(w, 'stonecamp-0', 0, 9, 45, () => { const h = swornBody(w, 3); for (const e of w.events) if (e.kind === 'hit' && h >= 0) { const by = e.by ?? e.src ?? -1; if (by === h && e.who >= MAX_SEATS) his++; if (e.who === h && by >= MAX_SEATS) theirs++; } });
    const h = swornBody(w, 3); expect(his).toBeGreaterThan(0); expect(theirs).toBeGreaterThan(0); expect(h).toBeGreaterThan(0); expect(b.hp[h]).toBeGreaterThanOrEqual(b.maxHp[h] * OATH_LAND.camp.keeps - 0.01); expect(knightsWon(w)).toBe(0);
    stand(w, 'stonecamp-0', 0, 9, 2, () => last(w, 3)); expect(knightsWon(w)).toBe(1);
  });
  it('has no goblin give the knight in the camp any of his health back, however near his end he is', () => {
    const w = land(), b = w.bodies; stand(w, 'stonecamp-0', 0, 30, 1); let blows = 0, h = -1;
    stand(w, 'stonecamp-0', 0, 9, 6); h = swornBody(w, 3); expect(h).toBeGreaterThan(0); b.hp[h] = 3;
    stand(w, 'stonecamp-0', 0, 9, 40, () => { for (const e of w.events) if (e.kind === 'hit' && e.who === h && (e.by ?? e.src ?? -1) >= MAX_SEATS) blows++; expect(b.hp[h]).toBeLessThanOrEqual(3); });
    expect(blows).toBeGreaterThan(0); expect(swornBody(w, 3)).toBe(h); expect(b.hp[h]).toBeGreaterThan(2.9); expect(knightsWon(w)).toBe(0);
  }, 60000);
  it('has a knight say his thanks when he is beaten after the king is dead', () => {
    const w = land(); devOath(w, 0); stand(w, 'cutting-0', -10, 0, 1); const said = stand(w, 'cutting-0', -3, 0, 8, () => { if (w.clock[0] > 240) last(w, 0); });
    expect(said.filter((l) => l === 'Dead, is he? Then I only need to lose.')).toHaveLength(1); expect(said.at(-1)).toMatch(/^Well struck/);
  });
  it('has a beaten knight look where he goes, whichever way he stood', () => {
    for (const face of [0, 0.5]) {
      const w = land(), b = w.bodies; stand(w, 'cutting-0', -10, 0, 1); stand(w, 'cutting-0', -3, 0, 10, () => { const i = swornBody(w, 0); if (i >= 0) { b.face[i] = face; b.hp[i] = 1; } });
      const g = goesUp(w)[0], x = b.x[g.i], y = b.y[g.i]; stand(w, 'cutting-0', -3, 0, 0.5);
      const way = Math.atan2(b.y[g.i] - y, b.x[g.i] - x) / (2 * Math.PI), off = Math.abs(way - b.face[g.i] - Math.round(way - b.face[g.i])); expect(Math.hypot(b.x[g.i] - x, b.y[g.i] - y)).toBeGreaterThan(0.5); expect(off, `${face}`).toBeLessThan(0.05);
    }
  });
  it('has the brother with the door get between the other and whoever comes, on whichever side that is', () => {
    const w = land(), b = w.bodies; stand(w, 'sheepfold-0', 0, 6, 4);
    for (const side of [0.5, 0.25]) {
      stand(w, 'sheepfold-0', 0, 6, 5, () => { const s = swornBody(w, 1), a = side * 2 * Math.PI; b.x[0] = b.x[s] + Math.cos(a) * 5; b.y[0] = b.y[s] + Math.sin(a) * 5; b.stun[s] = 2; b.hp[s] = b.maxHp[s]; });
      const s = swornBody(w, 1), h = swornBody(w, 2), to = (i: number): number => Math.atan2(b.y[i] - b.y[s], b.x[i] - b.x[s]); expect(Math.abs(Math.atan2(Math.sin(to(h) - to(0)), Math.cos(to(h) - to(0)))), `${side}`).toBeLessThan(0.6);
    }
  });
  it('has Yrsa in the gateway say who is missing before he comes out, and where the wedding is once he is dead', () => {
    for (const [won, line] of [[0, 'Only me so far. Five more of us are out on the roads.'], [0b10011, 'Four of us so far, with two more out on the roads.'], [0b11111, "That's all of us."]] as const) {
      const w = land(); devOath(w, won, false); stand(w, 'hollow', 0, 50, 1); const said = stand(w, 'hollow', 0, 28, 9);
      expect(said).toContain(line); expect(said).toContain('Go in there, and he comes out.'); expect(oathNow(w)!.phase).toBe(OATH_PHASE.waits);
    }
  });
  it('has Ingrid say so when he is out of her road', () => {
    const w = land(); stand(w, 'ingrid-0', 0, 40, 3); stand(w, 'ingrid-0', 2, 3, 14); devOath(w, 1, false); w.trip!.stops[STOPS.findIndex((s) => s.id === 'cutting') * STOP_SLOTS] = STOP_PHASE.won;
    const said = stand(w, 'ingrid-0', 2, 3, 14); expect(said).toContain('He moved! And he said good morning to the cake.'); expect(said.some((l) => /^I'll come when the bridge is clear\. It's (south-)?east of here/.test(l)), said.join('|')).toBe(true);
  });
  it('leaves the dead of other places alone as the king loses a round', () => {
    const w = land(), b = w.bodies; stand(w, 'hollow', 0, 14, 6); const near = b.kind.findIndex((k, i) => i >= MAX_SEATS && k === KIND.none);
    b.kind[near] = KIND.enemy; b.arch[near] = ARCH.skeleton; b.hp[near] = b.maxHp[near] = 40; b.x[near] = b.x[0] + 45; b.y[near] = b.y[0]; w.trip!.stop[near] = STOPS.findIndex((s) => s.id === 'smallbarrows') + 1;
    stand(w, 'hollow', 0, 14, 4, () => { b.hp[oathNow(w)!.king] = 1; }); expect(oathNow(w)!.phase).toBeGreaterThanOrEqual(OATH_PHASE.won); expect(b.hp[near]).toBeGreaterThan(0);
  });
  it('pays nothing for a bridge nobody met', () => {
    const w = land(), k = STOPS.findIndex((s) => s.id === 'doorbridge') * STOP_SLOTS, before = packHas(w, 'coin'); devOath(w, 0); stand(w, 'ingrid', 0, 20, 1);
    expect(w.trip!.stops[k]).toBe(STOP_PHASE.won); expect(w.trip!.stops[k + 7]).toBe(0); expect(packHas(w, 'coin')).toBe(before);
  });
  it('hands all that a hit is on to the mode under the doors', () => {
    const got: unknown[][] = [], m = withDoors({ share: (_w: World, ...a: unknown[]) => { got.push(a); return 1; } } as unknown as Mode, () => false), els = new Uint8Array(N_EL);
    m.share!(land(), 0, 1, els, 2, 0.5, true); expect(got).toEqual([[0, 1, els, 2, 0.5, true]]);
  });
  it('has two rows with their swords up at the wedding, and other words where nobody was won', () => {
    for (const [won, n] of [[0b11111, 6], [0, 1]] as const) {
      const w = land(), b = w.bodies; devOath(w, won); stand(w, 'wedding', 0, 45, 4); const there = (): number => [...b.kind.keys()].filter((i) => b.kind[i] && inHonour(w, i)).length; expect(there()).toBe(n);
      const said = stand(w, 'wedding', 0, 5, 24); expect(said.includes('They came to the wedding. I never even asked them.')).toBe(won > 0); expect(said.includes('She came to the wedding. I never even asked her.')).toBe(!won);
      expect(said.some((l) => l.startsWith('There goes Ingrid'))).toBe(true); expect(said.some((l) => l.includes('swords up'))).toBe(won > 0);
    }
  });
  it.each([0, 0b11111])('keeps the way of the two at the wedding clear of everybody else (%i won)', (won) => {
    const w = land(), b = w.bodies; devOath(w, won); stand(w, 'wedding', 0, 45, 4);
    const p = markerOf(w.def, 'wedding-aisle-0')!, q = markerOf(w.def, 'wedding-aisle-1')!, l = Math.hypot(q.x - p.x, q.y - p.y), ux = (q.x - p.x) / l, uy = (q.y - p.y) / l, still = new Map<number, number>(); let worst = 0;
    stand(w, 'wedding', 9, 12, 60, () => { for (let i = MAX_SEATS; i < b.kind.length; i++) {
      if (!isCrowded(w, i) || inHonour(w, i) || crowdOf(w, i) === 'calm-wedding') continue;
      const u = (b.x[i] - p.x) * ux + (b.y[i] - p.y) * uy, off = Math.abs((b.y[i] - p.y) * ux - (b.x[i] - p.x) * uy), on = u > 0 && u < l && off < 3.4;
      const n = on ? (still.get(i) ?? 0) + 1 : 0; still.set(i, n); worst = Math.max(worst, n);
    } });
    expect(worst / 60).toBeLessThan(4);
  }, 60000);
  it('is the same twice', () => { const run = (): number => { const w = land(2); stand(w, 'sheepfold-0', 0, 5, 6); stand(w, 'hollow', 0, 14, 8); return hashWorld(w); }; expect(run()).toBe(run()); });
});
