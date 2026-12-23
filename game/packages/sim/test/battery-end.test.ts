/** The battery's end as a whole: its Fire for whoever is there, wherever they stand; who says what; and somebody saved leading the party west to the dark pylon. */
import { describe, expect, it } from 'vitest';
import { applyHit } from '../src/hit';
import { floorDisc } from '../src/surfaces';
import {
  BSTEP, BTN, EL, EV, KIND, LEAD_PHASE, NO_INPUT, PATIENTS, T, WELL, WEST_LEAD, captionNow, createWorld, crystalState, hashWorld, inFight, infused, leadBody, leadPhase, leadRoutes, leadWho, lineWho,
  markerOf, restore, routePoint, runeMax, siteOf, snapshot, step, wellDry, type PlayerInput, type World,
} from '../src';

const NONE: PlayerInput[] = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const world = (n: number, checkpoint: string, saved: string[] = []): World => {
  const w = createWorld(5, n, { room: 'opening', checkpoint: `battery-${checkpoint}` });
  PATIENTS.forEach((p, k) => { w.party!.saved[k] = saved.includes(p.id) ? 1 : 0; });
  return w;
};
const until = (w: World, done: () => boolean, s: number, input: () => PlayerInput[] = () => NONE): void => {
  for (let t = 0; t < T(s) && !done(); t++) step(w, input());
  expect(done(), `within ${s} s`).toBe(true);
};
const sinking = PATIENTS.filter((p) => p.sinking).map((p) => p.id);

describe('the burst', () => {
  it('puts everybody at a lotus down side by side north of the crystal, and leaves a friend elsewhere where they stand', () => {
    const w = world(4, 'well-failing'), { circles, well } = siteOf(w.def), b = w.bodies, [wx, wy] = well!;
    [2, 0, 1].forEach((k, s) => { b.x[s] = circles[k][0]; b.y[s] = circles[k][1]; });
    b.x[3] = wx + 2; b.y[3] = wy + 40;
    step(w, NONE);
    step(w, NONE.map((o, s) => (s < 3 ? { ...o, buttons: BTN.use } : o)));
    expect([...w.battery!.drive]).toEqual([2, 0, 1, -1]);
    until(w, () => wellDry(w), 60, () => { if (w.clock[0] % 60 === 0) for (let i = 4; i < b.kind.length; i++) if (inFight(w, i)) b.kind[i] = KIND.none; return NONE; });
    for (let s = 0; s < 3; s++) { expect(b.y[s]).toBeLessThan(wy - 3); expect(Math.abs(b.x[s] - wx)).toBeGreaterThan(1.5); /* not hidden behind its frame */ expect(Math.cos(b.face[s] * Math.PI * 2) * (wx - b.x[s]) + Math.sin(b.face[s] * Math.PI * 2) * (wy - b.y[s])).toBeGreaterThan(5); }
    expect(b.x[1]).toBeLessThan(b.x[2] - 1); expect(b.x[2]).toBeLessThan(b.x[0] - 1); // as they stood, west to east
    expect(b.y[3]).toBeGreaterThan(wy + 30);
    until(w, () => infused(w), 8);
    expect(runeMax(w, 3, EL.fire)).toBe(WELL.own);
  });

  it('gets a downed wizard up, and gives whoever joins later the same Fire', () => {
    const w = world(2, 'burst');
    w.bodies.hp[1] = 0;
    step(w, NONE);
    expect(w.bodies.downed[1]).toBe(1);
    until(w, () => wellDry(w), 3);
    expect(w.bodies.downed[1]).toBe(0);
    until(w, () => infused(w), 8);
    step(w, NONE.map((o, s) => (s === 2 ? { ...o, buttons: BTN.join } : o)));
    step(w, NONE);
    expect(w.seats.active[2]).toBe(1);
    expect(infused(w)).toBe(true);
    expect(runeMax(w, 2, EL.fire)).toBe(WELL.own);
  });

  it('somebody joining while its Fire is on its way waits no longer than it takes to land', () => {
    const w = world(1, 'burst');
    until(w, () => wellDry(w), 3);
    for (let t = 0; t < T(WELL.surge + WELL.land) - 10; t++) step(w, NONE);
    step(w, NONE.map((o, s) => (s === 1 ? { ...o, buttons: BTN.join } : o)));
    until(w, () => infused(w), 2);
    expect(runeMax(w, 1, EL.fire)).toBe(WELL.own);
  });
});

describe('what must not stop it', () => {
  it('bursts though the last goblin falls with nobody at a lotus', () => {
    const w = world(1, 'well-failing'), { circles } = siteOf(w.def), b = w.bodies;
    [b.x[0], b.y[0]] = circles[1];
    step(w, NONE); step(w, [{ ...NO_INPUT, buttons: BTN.use }, NO_INPUT, NO_INPUT, NO_INPUT]);
    until(w, () => w.enc.state[3] === 2, 30, () => { if (w.clock[0] % 60 === 0) for (let i = 4; i < b.kind.length; i++) if (inFight(w, i)) b.kind[i] = KIND.none; return NONE; });
    for (let t = 0; t < T(6); t++) step(w, NONE); // the last group is out
    step(w, [{ ...NO_INPUT, buttons: BTN.use }, NO_INPUT, NO_INPUT, NO_INPUT]);
    expect(w.battery!.drive[0]).toBe(-1);
    for (let i = 4; i < b.kind.length; i++) if (inFight(w, i)) b.kind[i] = KIND.none;
    until(w, () => wellDry(w), 4);
  });

  it('lets healing through while nothing can hurt you', () => {
    const w = world(1, 'burst');
    until(w, () => wellDry(w), 3);
    w.bodies.hp[0] = 50;
    applyHit(w, 0, Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0, 0].map((_, k) => (k === EL.fire - 1 ? 1 : 0))), 0, { scale: 1, source: -1, dirX: 0, dirY: 0, push: 0 } as never);
    expect(w.bodies.hp[0]).toBe(50);
    applyHit(w, 0, Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0, 0].map((_, k) => (k === EL.life - 1 ? 1 : 0))), 0, { scale: 1, source: 0, dirX: 0, dirY: 0, push: 0, heal: true } as never);
    expect(w.bodies.hp[0]).toBeGreaterThan(50);
  });

  it('is not lit by what the fight left burning, but by the next Fire', () => {
    const w = world(1, 'repair'), [wx, wy] = siteOf(w.def).well!;
    w.bodies.x[0] = wx; w.bodies.y[0] = wy - 8;
    until(w, () => { if (w.battery!.mend[2]) return true; floorDisc(w, wx, wy, 1.5, EL.fire, 4); return false; }, WELL.wait + 1);
    for (let t = 0; t < T(2); t++) step(w, NONE);
    expect(crystalState(w).is).toBe('dead');
    floorDisc(w, wx, wy, 1.5, EL.fire);
    until(w, () => crystalState(w).is === 'relit', 1);
  });

  it('leads those who are there to the end while a friend is still far down the road', () => {
    const w = world(2, 'repair'), b = w.bodies, [wx, wy] = siteOf(w.def).well!;
    b.x[0] = wx; b.y[0] = wy - 6; b.x[1] = wx; b.y[1] = wy + 150;
    until(w, () => w.battery!.mend[2] > 0, WELL.wait + 1);
    b.burn[w.battery!.mend[2] - 1] = 60;
    until(w, () => leadPhase(w, WEST_LEAD) === LEAD_PHASE.there, 60, () => {
      const g = leadBody(w, WEST_LEAD), dx = g < 0 ? 0 : b.x[g] - b.x[0], dy = g < 0 ? 0 : b.y[g] - b.y[0], d = Math.hypot(dx, dy) || 1, go = d > 2.5 ? 127 : 0;
      const back = w.clock[0] % 120 < 60 ? 60 : -60;
      return [{ ...NO_INPUT, moveX: Math.round(dx / d * go), moveY: Math.round(dy / d * go) }, { ...NO_INPUT, moveX: back }, NO_INPUT, NO_INPUT];
    });
  });

  it('has whoever was saved lead though everybody had run off too far for them to be at the gate', () => {
    const w = world(1, 'repair', [sinking[0]]), [wx, wy] = siteOf(w.def).well!, k = PATIENTS.findIndex((p) => p.id === sinking[0]);
    until(w, () => w.battery!.mend[2] > 0, WELL.wait + 1);
    w.bodies.burn[w.battery!.mend[2] - 1] = 60;
    w.bodies.x[0] = wx - 110; w.bodies.y[0] = wy + 5;
    until(w, () => leadBody(w, WEST_LEAD) >= 0, 20);
    expect(leadWho(w)).toBe(k);
  });
});

describe('its Fire', () => {
  it('makes a Fire blade at once, over the plain one you hold', () => {
    const w = world(1, 'burst');
    const tap = (p: Partial<PlayerInput>, n = 1): void => { for (let t = 0; t < n; t++) step(w, [{ ...NO_INPUT, ...p }, NO_INPUT, NO_INPUT, NO_INPUT]); step(w, NONE); };
    until(w, () => wellDry(w), 3);
    tap({ press0: EL.sigil }); tap({ buttons: BTN.weapon }, 2);
    until(w, () => infused(w), 8);
    expect(w.seats.weapon[0]).toBe(EL.sigil);
    tap({ press0: EL.fire }); tap({ press0: EL.sigil }); tap({ buttons: BTN.weapon }, 2);
    until(w, () => w.seats.weapon[0] === EL.fire, 1);
  });
});

describe('lighting it, and the way west', () => {
  /** Fire on the crystal as soon as it takes any; the wizards then stay on whoever leads. What was said, and by whom. */
  function west(w: World, s = 60): string[] {
    const b = w.bodies, [wx, wy] = siteOf(w.def).well!, said: string[] = [];
    b.x[0] = wx; b.y[0] = wy - 6;
    until(w, () => {
      const c = captionNow(w, [0]);
      if (c && said.at(-1) !== `${lineWho(c, w)}: ${c.key}`) said.push(`${lineWho(c, w)}: ${c.key}`);
      if (w.battery!.mend[2] && c?.key === 'getItLit') b.burn[w.battery!.mend[2] - 1] = 60;
      return leadPhase(w, WEST_LEAD) === LEAD_PHASE.there && said.at(-1)!.includes('itsDead');
    }, s, () => {
      const g = leadBody(w, WEST_LEAD);
      return NONE.map((o, i) => {
        if (g < 0 || !w.seats.active[i]) return o;
        const dx = b.x[g] - b.x[i], dy = b.y[g] - b.y[i], d = Math.hypot(dx, dy);
        return d < 3 ? o : { ...o, moveX: Math.round(127 * dx / d), moveY: Math.round(127 * dy / d) };
      });
    });
    return said;
  }

  it.each([[sinking, sinking[0]], [sinking.slice(1), sinking[1]], [sinking.slice(2), sinking[2]], [[], undefined]] as const)('with %j saved, %s leads (or a guard), past the end of the glass to the dark pylon', (saved, who) => {
    const w = world(1, 'repair', [...saved]), name = PATIENTS.find((p) => p.id === who)?.name ?? 'Guard';
    expect(west(w)).toEqual(['Sergeant: getItLit', 'Sergeant: goWest', `${name}: alongWall`, `${name}: itsDead`]);
    expect(PATIENTS[leadWho(w)]?.id).toBe(who);
    const end = markerOf(w.def, 'glass-end')!, g = leadBody(w, WEST_LEAD);
    expect(w.bodies.x[g]).toBeLessThan(end.x - 5);
    expect(crystalState(w)).toEqual({ is: 'relit', k: 1 });
  });

  it('whoever leads west comes into sight, waits there to be seen, and says where it goes as they set off', () => {
    const w = world(1, 'repair', ['archer']), b = w.bodies, [wx, wy] = siteOf(w.def).well!;
    b.x[0] = wx; b.y[0] = wy - 6;
    until(w, () => w.battery!.mend[2] > 0, WELL.wait + 1);
    b.burn[w.battery!.mend[2] - 1] = 60;
    until(w, () => captionNow(w, [0])?.key === 'goWest', 20);
    b.x[0] = wx + 60; // off to the east: nobody to see them
    for (let t = 0; t < T(12); t++) { step(w, NONE); expect(captionNow(w, [0])?.key).not.toBe('alongWall'); }
    b.x[0] = wx; b.y[0] = wy - 6;
    until(w, () => captionNow(w, [0])?.key === 'alongWall', 5);
    const g = leadBody(w, WEST_LEAD), x = b.x[g];
    expect(Math.abs(x - wx)).toBeLessThan(18);
    for (let t = 0; t < T(1); t++) step(w, NONE);
    expect(b.x[g]).toBeLessThan(x - 2);
  });

  it('comes back for somebody who never had them in view', () => {
    const w = world(1, 'repair'), b = w.bodies, { well, circles } = siteOf(w.def), [wx, wy] = well!;
    b.x[0] = wx; b.y[0] = wy - 6;
    until(w, () => w.battery!.mend[2] > 0, WELL.wait + 1);
    b.burn[w.battery!.mend[2] - 1] = 60;
    until(w, () => captionNow(w, [0])?.key === 'goWest', 20);
    for (const [x, y] of [circles[3], [wx, wy + 20]]) {
      const v = createWorld(5, 1, { room: 'opening', checkpoint: 'battery-repair' }); restore(v, snapshot(w));
      v.bodies.x[0] = x; v.bodies.y[0] = y;
      until(v, () => { const g = leadBody(v, WEST_LEAD); return g >= 0 && v.bodies.x[g] > wx - 6; }, 40);
    }
  });

  it('waits for the hindmost of four, and calls when nobody comes', () => {
    const w = world(2, 'repair'), b = w.bodies, [wx, wy] = siteOf(w.def).well!;
    b.x[0] = b.x[1] = wx; b.y[0] = b.y[1] = wy - 6;
    until(w, () => w.battery!.mend[2] > 0, WELL.wait + 1);
    b.burn[w.battery!.mend[2] - 1] = 60;
    until(w, () => leadBody(w, WEST_LEAD) >= 0, 15);
    const [x, y] = routePoint(leadRoutes(w.def)[WEST_LEAD]!, 60);
    b.x[0] = x; b.y[0] = y; // one runs on ahead, the other stays
    let called = false;
    for (let t = 0; t < T(18); t++) { step(w, NONE.map((o, s) => (s === 1 && t % 60 === 0 ? { ...o, moveX: 1 } : o))); called ||= captionNow(w, [1])?.key === 'comeOnWest'; }
    expect(b.x[leadBody(w, WEST_LEAD)]).toBeGreaterThan(wx - 30);
    expect(called).toBe(true);
  });

  it('takes no Fire before the sergeant asks, only once after, and rolls back the same', () => {
    const w = world(1, 'repair'), b = w.bodies, [wx, wy] = siteOf(w.def).well!;
    b.x[0] = wx; b.y[0] = wy - 6;
    const cast = (t: number): PlayerInput[] => [{ ...NO_INPUT, aimY: 192, press0: t % 60 === 0 ? EL.fire : 0, buttons: t % 60 > 3 && t % 60 < 45 ? BTN.force : 0 }, NO_INPUT, NO_INPUT, NO_INPUT];
    let lit = 0, asked = -1;
    const other = world(1, 'repair');
    for (let t = 0; t < T(6); t++) {
      if (t === T(0.8)) restore(other, snapshot(w));
      step(w, cast(t));
      if (t >= T(0.8)) step(other, cast(t));
      if (asked < 0 && captionNow(w, [0])?.key === 'getItLit') asked = t;
      if (w.events.some((e) => e.ev === EV.wellLit)) { lit++; expect(asked).toBeGreaterThanOrEqual(0); }
    }
    expect(lit).toBe(1);
    expect(w.enc.state[1]).toBe(BSTEP.repair);
    expect(hashWorld(other)).toBe(hashWorld(w));
  });
});
