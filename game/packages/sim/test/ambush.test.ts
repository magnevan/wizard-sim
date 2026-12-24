import { describe, expect, it } from 'vitest';
import {
  AMBUSH, AMBUSH_PHASE, AS, LINES, infirmaryWell, soldierFallen, soldierOff, ATAG, BTN, DIRECTOR, EL, KIND, MAX_SEATS, NO_INPUT, ORDER, ROOMS, ROUTE, T, ambushAt, ambushSoldier, ambushThanks, createWorld,
  groupSize, runeMax, step, type PlayerInput, type World,
} from '../src';
import { lateAmbush } from '../src/ambush';
import { remaining } from '../src/encounter';
import { applyHit, type HitOpts } from '../src/hit';

const NONE: PlayerInput[] = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const phase = (w: World): number => w.ambush!.state[AS.phase];
const goblins = (w: World): number[] => Array.from(w.bodies.kind.keys()).filter((i) => w.bodies.kind[i] === KIND.enemy && w.ambush!.tag[i] === ATAG.goblin);
const idle = (w: World, s: number): void => { for (let t = 0; t < T(s); t++) step(w, NONE); };
/** An opening with n wizards from the ambush's checkpoint, put `dx, dy` from the soldier's spot. */
function lawn(n: number, dx: number, dy: number): World {
  const w = createWorld(1, n, { room: 'opening', checkpoint: 'ambush' }), [x, y] = ambushAt(w.def);
  for (let s = 0; s < n; s++) { w.bodies.x[s] = x + dx + s; w.bodies.y[s] = y + dy; }
  return w;
}
/** A plain player: walks to the soldier's spot, then to the nearest goblin and strikes it. */
function fighter(w: World, s: number, t: number): PlayerInput {
  const b = w.bodies;
  let [x, y] = ambushAt(w.def), bd = 16;
  for (const i of goblins(w)) { const d = Math.hypot(b.x[i] - b.x[s], b.y[i] - b.y[s]); if (d < bd) { bd = d; x = b.x[i]; y = b.y[i]; } }
  const dx = x - b.x[s], dy = y - b.y[s], d = Math.hypot(dx, dy) || 1, go = d > 1.3 ? 127 / d : 0;
  return { ...NO_INPUT, moveX: Math.round(dx * go), moveY: Math.round(dy * go), aimX: Math.round(dx * 32), aimY: Math.round(dy * 32), buttons: bd < 1.9 && t % 24 < 3 ? BTN.force : 0 };
}

describe('walk B\'s ambush, in the one world', () => {
  it('waits for the party, then sets 1 + 2n goblins on the lawn, out of its sight, one soldier among them', () => {
    const far = createWorld(1, 1, { room: 'opening', checkpoint: 'infirmary' });
    idle(far, 1);
    expect(phase(far)).toBe(AMBUSH_PHASE.waiting);
    for (const n of [1, 2, 4]) {
      const w = lawn(n, 0, AMBUSH.startH);
      step(w, NONE);
      expect(phase(w)).toBe(AMBUSH_PHASE.fight);
      expect(goblins(w)).toHaveLength(1 + 2 * n);
      expect(groupSize(w, 0)).toBe(n + 1);
      const s = ambushSoldier(w);
      expect(w.bodies.kind[s]).toBe(KIND.ally);
      for (const i of [s, ...goblins(w)]) expect(w.bodies.y[0] - w.bodies.y[i]).toBeGreaterThan(DIRECTOR.viewHalfH);
      expect(remaining(w)).toBe(0); // none of them count for the battery's fight
    }
  });

  it('starts from the ramp with the Life the infirmary gave, and is reached on foot', () => {
    const w = createWorld(1, 1, { room: 'opening', checkpoint: 'ambush' });
    expect(runeMax(w, 0, EL.life)).toBe(ROUTE.life);
    step(w, NONE);
    expect(phase(w)).toBe(AMBUSH_PHASE.waiting);
    for (let t = 0; t < T(12) && w.dir.fired[0] !== 3; t++) step(w, [{ ...NO_INPUT, ...walkTo(w) }, NO_INPUT, NO_INPUT, NO_INPUT]);
    expect(w.dir.fired[0]).toBe(3); // both rules: some peeled off him, the busy ones turned
  });

  it('peels one goblin per wizard off the soldier once they come close, and leaves one on him', () => {
    const w = lawn(2, 14, 12);
    idle(w, 1);
    expect(groupSize(w, 2)).toBe(0);
    const [x, y] = ambushAt(w.def);
    for (const s of [0, 1]) { w.bodies.x[s] = x + 2 + s; w.bodies.y[s] = y + 3; }
    step(w, NONE);
    expect(groupSize(w, 2)).toBe(2);
    expect(groupSize(w, 0)).toBe(1);
  });

  it('turns the busy goblins on the party after a few seconds in view', () => {
    const w = lawn(1, 6, 12);
    step(w, NONE); step(w, NONE);
    expect(w.dir.order[1]).toBe(ORDER.busy);
    idle(w, AMBUSH.seenFor - 0.5);
    expect(w.dir.order[1]).toBe(ORDER.busy);
    idle(w, 0.6);
    expect(w.dir.order[1]).toBe(ORDER.party);
  });

  it.each([1, 2])('is won by %i wizards who fight, and the soldier says thanks', (n) => {
    const w = createWorld(1, n, { room: 'opening', checkpoint: 'ambush' });
    for (let t = 0; t < T(60) && phase(w) !== AMBUSH_PHASE.over; t++) step(w, NONE.map((none, s) => (s < n ? fighter(w, s, t) : none)));
    expect(phase(w)).toBe(AMBUSH_PHASE.over);
    expect(ambushSoldier(w)).toBeGreaterThan(-1);
    expect(ambushThanks(w, 5)).toBe(true);
    idle(w, 6);
    expect(ambushThanks(w, 5)).toBe(false);
    expect(goblins(w)).toHaveLength(0);
  });

  /** The goblins gone, with the soldier at `hp` of his full health, and wizard 0 having healed him or not. */
  function saved(hp: number, heal: boolean): World {
    const w = lawn(1, 6, 5);
    idle(w, 0.5);
    const i = ambushSoldier(w), b = w.bodies;
    if (heal) { w.events.length = 0; w.events.push({ tick: w.clock[0], kind: 'heal', who: i, src: 0, x: b.x[i], y: b.y[i], amount: 5 }); lateAmbush(w); }
    for (const g of goblins(w)) b.kind[g] = KIND.none;
    b.hp[i] = b.maxHp[i] * hp;
    return w;
  }
  const said = (w: World, key: string): boolean => w.talk!.told[LINES.findIndex((l) => l.key === key)] > 0;

  it('healed, he says so once, turns to his healer, says where to, and runs down to the infirmary\'s camp', () => {
    const w = saved(1, true), b = w.bodies, i = ambushSoldier(w), at = infirmaryWell(w.def)!;
    idle(w, 1);
    expect(said(w, 'startled')).toBe(true);
    expect(Math.cos(b.face[i] * Math.PI * 2 - Math.atan2(b.y[0] - b.y[i], b.x[0] - b.x[i]))).toBeGreaterThan(0.95);
    idle(w, AMBUSH.off - 1.2);
    expect([said(w, 'thanks'), said(w, 'toCamp'), soldierOff(w)]).toEqual([true, true, false]);
    // a wizard who runs after him sees him all the way
    let t = 0;
    for (; t < T(80) && Math.hypot(b.x[i] - at.x - 22, b.y[i] - at.y - 26) > 3; t++) {
      step(w, NONE);
      expect(ambushSoldier(w)).toBe(i);
      b.x[0] = b.x[i] + 5; b.y[0] = b.y[i];
    }
    expect(t).toBeLessThan(T(80));
    b.x[0] = at.x - 60;
    step(w, NONE); step(w, NONE);
    expect(ambushSoldier(w)).toBe(-1);
  });

  it('still hurt, he waits to be healed before he goes; whole without help, he goes too', () => {
    const w = saved(0.4, false), i = ambushSoldier(w);
    idle(w, 10);
    expect([ambushSoldier(w), said(w, 'thanks'), said(w, 'toCamp'), soldierOff(w)]).toEqual([i, true, false, false]);
    w.bodies.hp[i] = w.bodies.maxHp[i];
    idle(w, AMBUSH.off + 0.1);
    expect([said(w, 'startled'), said(w, 'toCamp'), soldierOff(w)]).toEqual([false, true, true]);
    const u = saved(1, false);
    idle(u, AMBUSH.off + 0.1);
    expect(soldierOff(u)).toBe(true);
  });

  it('starts them west of him, off the road, and they jab in one at a time and hop back', () => {
    const w = lawn(1, 14, 12), b = w.bodies;
    step(w, NONE);
    const i = ambushSoldier(w), [x, y] = ambushAt(w.def);
    for (const g of goblins(w)) expect(b.x[g]).toBeLessThan(b.x[i] - DIRECTOR.jabOff);
    let close = 0, two = 0, hits = 0;
    for (let t = 0; t < T(20); t++) {
      step(w, NONE);
      const near = goblins(w).filter((g) => w.dir.order[b.grp[g]] === ORDER.jab).map((g) => Math.hypot(b.x[g] - b.x[i], b.y[g] - b.y[i]));
      if (near.some((d) => d < 1.5)) close++;
      if (near.filter((d) => d < 1.5).length > 1) two++;
      hits += w.events.filter((e) => e.kind === 'hit' && e.who === i).length;
      expect(Math.hypot(b.x[i] - x, b.y[i] - y)).toBeLessThan(1.2);
    }
    expect(hits).toBeGreaterThan(8);
    expect(close).toBeLessThan(T(20) * 0.6);
    expect(two).toBeLessThan(T(20) * 0.05);
  });

  /** A lawn left to itself till the soldier is down, the wizard well off. */
  function fallen(): World {
    const w = lawn(1, 14, 12);
    for (let t = 0; t < T(60) && !soldierFallen(w); t++) step(w, NONE);
    expect(soldierFallen(w)).toBe(true);
    return w;
  }

  it('goes down if nobody helps and stays there, calling, while the goblins turn on the party for good', () => {
    const w = fallen(), b = w.bodies, i = ambushSoldier(w);
    idle(w, 20);
    expect([ambushSoldier(w), soldierFallen(w), said(w, 'lawnDown')]).toEqual([i, true, true]);
    expect(goblins(w).length).toBeGreaterThan(0);
    for (const g of goblins(w)) if (w.dir.order[b.grp[g]] !== ORDER.busy) expect(b.target[g]).toBe(0);
    expect(w.dir.order[0]).toBe(ORDER.party);
    for (const g of goblins(w)) b.kind[g] = KIND.none;
    idle(w, 1);
    expect(phase(w)).toBe(AMBUSH_PHASE.over);
    expect(ambushThanks(w, 5)).toBe(false); // not from the ground
    b.x[0] -= 2 * AMBUSH.leaveAt;
    step(w, NONE);
    expect(ambushSoldier(w)).toBe(i); // left lying, not gone
  });

  it('gets up when healed, takes no harm till then, and says thanks once up', () => {
    const w = fallen(), b = w.bodies, i = ambushSoldier(w);
    for (const g of goblins(w)) b.kind[g] = KIND.none;
    idle(w, 1);
    expect(applyHit(w, i, Uint8Array.of(EL.fire), 0.5, { src: 0 } as HitOpts)).toBe(0);
    expect(b.hp[i]).toBeGreaterThan(0);
    b.burn[i] = 30; b.burnPool[i] = 30;
    idle(w, 0.1);
    expect([b.burn[i], b.burnPool[i]]).toEqual([0, 0]);
    b.hp[i] = b.maxHp[i] * AMBUSH.mended;
    idle(w, 0.1);
    expect(ambushThanks(w, 5)).toBe(false);
    idle(w, AMBUSH.rises);
    expect(soldierFallen(w)).toBe(false);
    expect(ambushThanks(w, 5)).toBe(true);
  });

  it('is gone once the party has walked away from it', () => {
    const w = lawn(1, 14, 12);
    idle(w, 1);
    expect(goblins(w).length).toBeGreaterThan(0);
    w.bodies.x[0] -= 2 * AMBUSH.leaveAt;
    step(w, NONE);
    expect(goblins(w)).toHaveLength(0);
    expect(ambushSoldier(w)).toBe(-1);
    expect(phase(w)).toBe(AMBUSH_PHASE.over);
    expect(w.bodies.kind.slice(MAX_SEATS).every((k) => k !== KIND.ally)).toBe(true);
  });

  it('does not follow a party that walks on to the battery', () => {
    const w = lawn(1, 8, 8), [x, y] = ambushAt(w.def), b = w.bodies;
    idle(w, 5);
    expect(goblins(w).length).toBeGreaterThan(0);
    let furthest = 0;
    // at the goblins' own pace, so they are at the wizard's heels until they turn back
    for (let t = 0; t < T(34); t++) {
      b.x[0] -= 3.2 / 60 * 0.6; b.y[0] -= 3.2 / 60 * 0.8; b.hp[0] = b.maxHp[0];
      step(w, NONE);
      for (const i of goblins(w)) furthest = Math.max(furthest, Math.hypot(b.x[i] - x, b.y[i] - y));
    }
    expect(furthest).toBeGreaterThan(AMBUSH.leash - 2);
    expect(furthest).toBeLessThan(AMBUSH.leash + 2);
    expect(Math.hypot(b.x[0] - x, b.y[0] - y)).toBeGreaterThan(70);
    expect(goblins(w)).toHaveLength(0);
    expect(phase(w)).toBe(AMBUSH_PHASE.over);
  });

  it('leaves nobody lying there, even with the battery\'s fight begun', () => {
    const w = lawn(1, 5, 5);
    w.enc.state[0] = 1;
    step(w, NONE);
    w.bodies.hp[0] = 0;
    step(w, NONE);
    expect(w.bodies.downed[0]).toBe(0);
    expect(w.bodies.hp[0]).toBeGreaterThan(0);
  });

  it('is only in the one world', () => {
    expect(ROOMS.battery.markers.some((m) => m.id === 'ambush-b')).toBe(false);
    expect(createWorld(1, 1, { room: 'battery' }).ambush).toBeNull();
  });
});

/** Up the ramp's head to the soldier's spot. */
function walkTo(w: World): { moveX: number; moveY: number } {
  const [x, y] = ambushAt(w.def), dx = x - w.bodies.x[0], dy = y - w.bodies.y[0], d = Math.hypot(dx, dy) || 1;
  return { moveX: Math.round((127 * dx) / d), moveY: Math.round((127 * dy) / d) };
}
