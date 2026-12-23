import { describe, expect, it } from 'vitest';
import { ARCH, BATTERY, BODY, BSTEP, BTN, CAMPAIGN, crystalGivesOut, faltering, EL, EV, KIND, MAX_SEATS, NO_INPUT, T, WALL, WELL, createWorld, crystalState, drained, infused, pedestalNear, regenOf, runeMax, step, wellDry } from '../src';
import { N_EL } from '../src/elements';
import { BWAVES } from '../src/battery-waves';
import { driveSpray, siteOf } from '../src/battery';

const NO_INPUTS = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
type W = ReturnType<typeof createWorld>;
const idle = (w: W, s: number) => { for (let i = 0; i < Math.round(s * 60); i++) step(w, NO_INPUTS); };
const enemies = (w: W) => {
  const out: number[] = [];
  for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) out.push(i);
  return out;
};
const clear = (w: W) => { for (const i of enemies(w)) w.bodies.kind[i] = KIND.none; };
const towers = (w: W) => w.def.props.filter((p) => p.asset === 'defence-tower');
/** Seat 0 takes defence 1 (the second tower from the west). */
function take(w: W) {
  const pad = w.def.props.filter((p) => p.asset === 'possession-circle')[1];
  w.bodies.x[0] = pad.x + 1.2; w.bodies.y[0] = pad.y;
  step(w, [{ ...NO_INPUT, buttons: BTN.use }, NO_INPUT, NO_INPUT, NO_INPUT]);
  step(w, NO_INPUTS);
}

describe('the battery\'s lesson', () => {
  it('has goblins hacking at the stakes in front of every defence as you arrive, harmlessly, and they stay there', () => {
    const w = createWorld(1, 1, { room: 'battery' }), hp = w.bodies.hp[0], stakes = w.def.props.filter((p) => p.asset === 'stakes');
    idle(w, 12);
    const es = enemies(w);
    expect(es).toHaveLength(towers(w).length * BWAVES.arrivals);
    for (const i of es) {
      const near = Math.min(...stakes.map((p) => Math.hypot(w.bodies.x[i] - p.x, w.bodies.y[i] - p.y)));
      expect(near).toBeLessThan(3);
      expect(w.bodies.y[i]).toBeLessThan(BATTERY.wallY - 8); // out in the open, where you see them over the wall
    }
    expect(w.bodies.hp[0]).toBe(hp);
    expect(w.enc.state[1]).toBe(BSTEP.arrive);
  });

  it('stops them a little way off the wall, not pressed against it', () => {
    const w = createWorld(1, 1, { room: 'battery' });
    idle(w, 1);
    take(w);
    idle(w, 16);
    for (const i of enemies(w)) expect(BATTERY.wallY - w.bodies.y[i]).toBeGreaterThan(BWAVES.wallStand - 0.8);
  });

  it('once a defence is taken, teaches the ring: the other walls\' goblins come along to it', () => {
    const w = createWorld(1, 1, { room: 'battery' });
    idle(w, 1);
    take(w);
    expect(w.enc.state[1]).toBe(BSTEP.ring);
    idle(w, 14);
    for (const i of enemies(w)) expect(Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0])).toBeLessThan(5.2); // two ranks, well inside a nova
  });

  it('then the flamethrower, Place and the brute, each once the last is cleared, from the gap nearest the defence', () => {
    const w = createWorld(1, 1, { room: 'battery' });
    idle(w, 1);
    take(w);
    const want = [[BSTEP.spray, ARCH.swarmer], [BSTEP.place, ARCH.caster], [BSTEP.brute, ARCH.brute]];
    for (const [s, arch] of want) {
      clear(w);
      idle(w, BWAVES.pause + 4);
      expect(w.enc.state[1]).toBe(s);
      const es = enemies(w);
      expect(es.length).toBeGreaterThan(0);
      for (const i of es) { expect(w.bodies.arch[i]).toBe(arch); expect(w.battery!.lane[i]).toBe(1); expect(Math.abs(w.bodies.x[i] - towers(w)[1].x)).toBeLessThan(12); }
    }
    clear(w);
    idle(w, BWAVES.pause + 1);
    expect(w.enc.state[1]).toBe(BSTEP.free);
  });

  it('archers stand off past the flamethrower, inside Place\'s reach', () => {
    const w = createWorld(1, 1, { room: 'battery' });
    idle(w, 1);
    take(w);
    clear(w);
    w.enc.state[1] = BSTEP.spray; // the next group is the archers'
    idle(w, BWAVES.pause + 18);
    const es = enemies(w).filter((i) => w.bodies.arch[i] === ARCH.caster);
    expect(es.length).toBeGreaterThan(0);
    for (const i of es) {
      const d = Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0]);
      expect(d).toBeGreaterThan(BATTERY.sprayMax - 1.5);
      expect(d).toBeLessThan(BATTERY.placeRange);
    }
  });
});

describe('the crystal giving out (beats 5 to 7)', () => {
  /** Seat 0 at defence 1, with the lesson done and the first of the last three groups next. */
  function failing(): W {
    const w = createWorld(1, 1, { room: 'battery' });
    idle(w, 1);
    take(w);
    clear(w);
    w.enc.state[1] = BSTEP.brute; w.enc.state[2] = 0;
    return w;
  }
  const fire = (w: W) => w.seats.runes[EL.fire - 1];
  const gateFire = (w: W) => w.walls.type[0] === WALL.curtain;
  /** Clears the field as each group comes, till `done`. */
  function through(w: W, done: () => boolean, each: () => void = () => {}): void {
    for (let t = 0; t < T(60) && !done(); t++) { if (t % 60 === 0) clear(w); step(w, NO_INPUTS); each(); }
    expect(done()).toBe(true);
  }

  it('loses a step with each of three groups beaten, and never so much that its fire is gone while goblins stand', () => {
    const w = failing(), steps: number[] = [], seen = new Set<string>(), was: number[] = [];
    const refill = (): number => { const flow = w.battery!.flow[0]; w.seats.runes[EL.fire - 1] = 0; const a = fire(w); step(w, NO_INPUTS); return flow && fire(w) - a; };
    through(w, () => w.enc.state[1] === BSTEP.breath, () => {
      const k = Math.round(drained(w) * 100) / 100;
      seen.add(crystalState(w).is);
      if (w.enc.state[1] === BSTEP.free && k !== steps.at(-1) && [0, 0.33, 0.67].includes(k)) { steps.push(k); was.push(refill()); }
      if (enemies(w).length) expect(w.battery!.flow[0]).toBeGreaterThan(1 - 3 * WELL.step - 1e-9);
    });
    expect(steps).toEqual([0, 0.33, 0.67]);
    expect(was[0]).toBeGreaterThan(was[1]); expect(was[1]).toBeGreaterThan(was[2]); expect(was[2]).toBeGreaterThan(0);
    idle(w, WELL.breath - 0.1);
    expect(crystalState(w)).toEqual({ is: 'failing', k: 1, strain: expect.closeTo(1, 1) });
    expect([...seen]).toEqual(['failing']);
  });

  it('bursts a breath after the last goblin falls: you are put down north of it, facing it, nothing left to take, the gate\'s fire gutters', () => {
    const w = failing();
    through(w, () => w.enc.state[1] === BSTEP.breath);
    const from = w.clock[0], [wx, wy] = siteOf(w.def).well!;
    expect(enemies(w)).toHaveLength(0);
    expect(gateFire(w)).toBe(true);
    for (let t = 0; t < T(3) && !wellDry(w); t++) step(w, NO_INPUTS);
    expect((w.clock[0] - from) / 60).toBeCloseTo(WELL.breath, 1);
    expect(crystalState(w).is).toBe('burst');
    expect(w.battery!.drive[0]).toBe(-1);
    expect(Math.hypot(w.bodies.x[0] - wx, w.bodies.y[0] - wy)).toBeCloseTo(BWAVES.arc, 1);
    expect(w.bodies.y[0]).toBeLessThan(wy - 4);
    expect(Math.abs(w.bodies.x[0] - wx)).toBeGreaterThan(1.5); // alone, you aren't hidden behind its frame
    expect(w.bodies.face[0]).toBeCloseTo(Math.atan2(wy - w.bodies.y[0], wx - w.bodies.x[0]) / (2 * Math.PI), 2);
    expect(pedestalNear(w, 0)).toBe(-1);
    expect(runeMax(w, 0, EL.fire)).toBe(0); // dark, until its Fire lands
    idle(w, WELL.gutter);
    expect(gateFire(w)).toBe(false);
    expect(crystalState(w)).toEqual({ is: 'dead', k: 0 });
  });

  it('falters only in the last wave; then the defence shuts, casts nothing more and lets go, and you walk while the crystal strains', () => {
    const w = failing(), wrong: string[] = [];
    through(w, () => w.enc.state[1] === BSTEP.breath, () => { if (faltering(w) !== (w.enc.state[1] === BSTEP.free && w.enc.state[3] === 2)) wrong.push(`${w.enc.state[1]}/${w.enc.state[3]}`); });
    expect(wrong).toEqual([]);
    const cast = { ...NO_INPUT, press0: EL.fire, buttons: BTN.force }, from = w.clock[0];
    for (let t = 0; t < T(WELL.shut) - 3; t++) { step(w, [cast, NO_INPUT, NO_INPUT, NO_INPUT]); if (w.seats.phase[0]) wrong.push(`casts at ${t}`); }
    expect(w.battery!.drive[0]).toBe(1);
    while (w.battery!.drive[0] >= 0 && w.clock[0] - from < T(WELL.breath)) step(w, NO_INPUTS);
    expect((w.clock[0] - from) / 60).toBeCloseTo(WELL.shut, 1);
    const x = w.bodies.x[0];
    let strain = 0;
    while (!wellDry(w)) {
      step(w, [{ ...NO_INPUT, moveX: 127 }, NO_INPUT, NO_INPUT, NO_INPUT]);
      const now = crystalState(w).strain ?? 1;
      if (now < strain || !crystalGivesOut(w)) wrong.push(`strain ${now} after ${strain}`);
      strain = now;
    }
    expect(wrong).toEqual([]);
    expect(w.bodies.x[0]).toBeGreaterThan(x + 4);
    idle(w, WELL.burst + 0.1);
    expect(crystalGivesOut(w)).toBe(false);
  });

  it('its Fire lands on each in turn, and nothing hurts anybody till the last has it; then they reach you', () => {
    const w = createWorld(1, 3, { room: 'battery', checkpoint: 'burst' }), b = w.bodies, hp = b.hp.slice(0, 3);
    for (let t = 0; t < T(3) && !wellDry(w); t++) step(w, NO_INPUTS);
    let sent = 0, reached = 0;
    const from = w.clock[0], foes = () => enemies(w).filter((i) => b.kind[i] === KIND.enemy);
    b.burn[1] = 300;
    while (!infused(w) && w.clock[0] - from < T(12)) {
      step(w, NO_INPUTS);
      sent += w.events.filter((e) => e.ev === EV.infuse).length;
      for (const i of foes()) if (w.clock[0] - from > T(3)) { b.x[i] = b.x[0] + 1; b.y[i] = b.y[0]; } // on you already
    }
    expect(sent).toBe(1);
    expect((w.clock[0] - from) / 60).toBeCloseTo(WELL.surge + WELL.land + 2 * WELL.stagger, 1);
    expect([...b.hp.slice(0, 3)]).toEqual([...hp]);
    for (let s = 0; s < 3; s++) { expect(runeMax(w, s, EL.fire)).toBe(WELL.own); expect(w.seats.runes[s * N_EL + EL.fire - 1]).toBe(WELL.own); }
    for (let t = 0; t < T(4) && !reached; t++) { step(w, NO_INPUTS); if (b.hp[0] < hp[0]) reached = t; }
    expect(reached).toBeGreaterThan(0);
  });

  it('on foot they come for you, from the burst on; won, the crystal waits for Fire, and any touch of it lights it', () => {
    const w = createWorld(1, 1, { room: 'battery', checkpoint: 'burst' });
    for (let t = 0; t < T(3) && !wellDry(w); t++) step(w, NO_INPUTS);
    idle(w, 1);
    expect(enemies(w).length).toBeGreaterThan(0);
    for (const i of enemies(w)) expect(w.battery!.lane[i]).toBe(-1); // nobody's lane: they hunt wizards
    through(w, () => w.enc.state[1] === BSTEP.after && infused(w));
    idle(w, 0.1);
    const [wx, wy] = siteOf(w.def).well!, b = w.bodies;
    b.x[0] = wx + 5; b.y[0] = wy;
    const cast = (id: number, s = 1) => { for (let t = 0; t < T(s); t++) step(w, [{ ...NO_INPUT, aimX: -160, press0: t === 0 ? id : 0, buttons: t > 3 && t < 50 ? BTN.force : 0 }, NO_INPUT, NO_INPUT, NO_INPUT]); };
    step(w, [{ ...NO_INPUT, buttons: BTN.use }, NO_INPUT, NO_INPUT, NO_INPUT]);
    cast(EL.life);
    expect(w.enc.state[1]).toBe(BSTEP.after);
    cast(EL.fire);
    expect(w.enc.state[1]).toBe(BSTEP.repair);
    expect(crystalState(w).is).toBe('relit');
    expect(enemies(w)).toHaveLength(0); // what took the Fire has gone
    // the defences stay dead till its light has reached them; then one can be possessed again, and stepping away leaves your own rune
    expect(w.battery!.flow[0]).toBe(0);
    idle(w, WELL.relit);
    expect(w.battery!.flow[0]).toBe(1);
    take(w);
    expect(w.battery!.drive[0]).toBe(1);
    step(w, [{ ...NO_INPUT, buttons: BTN.use }, NO_INPUT, NO_INPUT, NO_INPUT]); step(w, NO_INPUTS);
    expect(w.battery!.drive[0]).toBe(-1);
    expect(fire(w)).toBe(WELL.own);
  });
});

describe("the crystal's state", () => {
  it('fails worse as the flow falls, bursts for WELL.burst, lies dead, and is relit by the mending', () => {
    const w = createWorld(1, 1, { room: 'battery' }), d = w.battery!;
    const arrive = crystalState(w);
    expect(arrive.is).toBe('failing'); expect(arrive.k).toBeGreaterThan(0.2);
    d.flow[0] = 0.5;
    expect(crystalState(w).k).toBeGreaterThan(arrive.k);
    d.flow[0] = 0;
    expect(crystalState(w)).toEqual({ is: 'failing', k: 1 });
    d.wellT[1] = 1;
    expect(crystalState(w).is).toBe('burst'); expect(crystalState(w).k).toBeLessThan(0.05);
    d.wellT[1] = T(WELL.burst);
    expect(crystalState(w)).toEqual({ is: 'burst', k: 1 });
    d.wellT[1]++;
    expect(crystalState(w)).toEqual({ is: 'dead', k: 0 });
    d.wellT[2] = 1;
    expect(crystalState(w).is).toBe('relit'); expect(crystalState(w).k).toBeLessThan(0.05);
    d.wellT[2] = T(WELL.relit) + 100;
    expect(crystalState(w)).toEqual({ is: 'relit', k: 1 });
  });

  it('is healthy where no battery is in play', () => {
    expect(crystalState(createWorld(1, 1, { room: 'court' }))).toEqual({ is: 'healthy', k: 0 });
  });
});

describe('the campaign\'s early going in the battery', () => {
  it('is hardier, regenerates slowly, and you bring your own Life from the infirmary', () => {
    const w = createWorld(1, 1, { room: 'battery' });
    expect(w.bodies.maxHp[0]).toBe(BODY.wizardHp * CAMPAIGN.hardy);
    expect(regenOf(w, 0)).toBeCloseTo(CAMPAIGN.regen, 6);
    // your own pool: Life from the start (stop 1 came first), no Fire till the well infuses you
    expect(runeMax(w, 0, EL.life)).toBe(CAMPAIGN.life);
    expect(runeMax(w, 0, EL.fire)).toBe(0);
    idle(w, 12);
    expect(w.seats.runes[EL.life - 1]).toBe(CAMPAIGN.life);
  });
});

describe('the defence\'s stream', () => {
  it('lands where you aim, but never short of the wall\'s foot and never past its reach', () => {
    const w = createWorld(1, 1, { room: 'battery' });
    take(w);
    const reach = (aimY: number) => { step(w, [{ ...NO_INPUT, aimX: 0, aimY: 32 * aimY }, NO_INPUT, NO_INPUT, NO_INPUT]); return driveSpray(w, 0).range; };
    const near = reach(0.5), mid = reach(-5), far = reach(-40);
    expect(w.bodies.y[0] - near).toBeCloseTo(BATTERY.wallY - BATTERY.landClear, 5); // aimed inside the wall: at its foot
    expect(w.bodies.y[0] - mid).toBeCloseTo(w.bodies.y[0] - 5, 5); // aimed out there: there
    expect(mid).toBeGreaterThan(near);
    expect(far).toBeGreaterThan(mid);
    expect(far).toBeLessThanOrEqual(BATTERY.sprayMax + 5);
  });
});
