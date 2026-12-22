/** Downed on foot in the battery's fight (#433): a friend rallies you, a won step gets you up, and everyone down starts the step over. */
import { describe, expect, it } from 'vitest';
import { ARCH, BSTEP, BTN, EL, KIND, MAX_SEATS, NO_INPUT, PERKS, T, WELL, createWorld, runeMax, spawnEnemy, step, type Room, type World } from '../src';
import { BWAVES } from '../src/battery-waves';
import { siteOf } from '../src/battery';

const NONE = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const ticks = (w: World, n: number) => { for (let i = 0; i < n; i++) step(w, NONE); };
const idle = (w: World, s: number) => ticks(w, T(s));
const enemies = (w: World) => { const out: number[] = []; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && !w.yard?.tag[i] && !w.inf?.tag[i] && !w.battery?.raid[i]) out.push(i); return out; };
const clear = (w: World) => { for (const i of enemies(w)) w.bodies.kind[i] = KIND.none; };
const fall = (w: World, s: number) => { w.bodies.hp[s] = 0; };
function take(w: World, s: number, k: number) {
  const [x, y] = siteOf(w.def).circles[k];
  w.bodies.x[s] = x; w.bodies.y[s] = y;
  step(w, NONE.map((n, i) => (i === s ? { ...n, buttons: BTN.use } : n)));
  step(w, NONE);
}
/** Beat 7: on foot, the enemies coming for you. */
function hands(w: World) {
  w.enc.state[0] = 1; w.enc.state[1] = BSTEP.dry; w.battery!.flow[0] = 0; w.battery!.wellT[1] = T(WELL.surge) - 1;
  ticks(w, 3);
  expect(w.enc.state[1]).toBe(BSTEP.hands);
}
const WORLDS: [Room, string | undefined][] = [['battery', undefined], ['opening', 'battery']];

describe.each(WORLDS)('downed in the battery\'s fight, in %s', (room, checkpoint) => {
  const world = (n: number) => createWorld(1, n, { room, checkpoint });

  it.each(['battery', 'battery-well-failing', 'battery-repair'])('alone, from checkpoint %s, you are never stuck', (id) => {
    const w = createWorld(1, 1, { room, checkpoint: room === 'opening' ? id : id.replace(/^battery-?/, '') || 'start' });
    idle(w, 5);
    fall(w, 0);
    idle(w, BWAVES.restartAfter + 0.5);
    expect(w.bodies.downed[0]).toBe(0);
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]);
  });

  it('everyone down on foot: the attackers go, you get up refilled, and the step comes again from its first group', () => {
    const w = world(2);
    idle(w, 1); hands(w);
    idle(w, WELL.through + 3);
    expect(enemies(w).length).toBeGreaterThan(0);
    w.seats.runes.fill(0);
    fall(w, 0); fall(w, 1);
    idle(w, BWAVES.restartAfter - 0.2);
    expect(w.bodies.downed[0] && w.bodies.downed[1]).toBe(1);
    idle(w, 0.3);
    for (const s of [0, 1]) {
      expect(w.bodies.downed[s]).toBe(0);
      expect(w.bodies.hp[s]).toBe(w.bodies.maxHp[s]);
      expect(w.seats.runes[s * w.seats.runes.length / MAX_SEATS + EL.fire - 1]).toBeCloseTo(runeMax(w, s, EL.fire), 6);
    }
    expect(enemies(w)).toHaveLength(0);
    idle(w, WELL.through + 3);
    expect(w.enc.state[1]).toBe(BSTEP.hands);
    expect(w.enc.state[3]).toBe(0);
    expect(enemies(w).length).toBeGreaterThan(0);
    // and it can still be won
    for (let k = 0; k < 40 && w.enc.state[1] === BSTEP.hands; k++) { clear(w); w.bodies.hp[0] = w.bodies.maxHp[0]; w.bodies.hp[1] = w.bodies.maxHp[1]; idle(w, 0.5); }
    expect(w.enc.state[1]).toBe(BSTEP.after);
  });

  it.each([['spray', ARCH.swarmer], ['place', ARCH.caster], ['brute', ARCH.brute], ['free', ARCH.swarmer]] as const)('everyone down during %s: its group comes again once a defence is taken', (name, arch) => {
    const w = world(1), s = BSTEP[name];
    idle(w, 1); take(w, 0, 1);
    clear(w); w.enc.state[1] = s - 1;
    idle(w, BWAVES.pause + 1.5 + (name === 'free' ? BWAVES.breath : 0));
    expect(w.enc.state[1]).toBe(s);
    const place = w.enc.state[3];
    expect(enemies(w).length + w.enc.left[1]).toBeGreaterThan(0);
    step(w, [{ ...NO_INPUT, buttons: BTN.use }, NO_INPUT, NO_INPUT, NO_INPUT]); // step away
    fall(w, 0);
    idle(w, BWAVES.restartAfter + 0.2);
    // twice over, with nothing sent in between, changes nothing
    fall(w, 0);
    idle(w, BWAVES.restartAfter + 0.2);
    expect(enemies(w)).toHaveLength(0);
    take(w, 0, 1);
    expect(w.enc.state[1]).toBe(s); // at once, so its own prompt shows, not the last lesson's
    idle(w, 1.5);
    expect(w.enc.state[1]).toBe(s);
    expect(w.enc.state[3]).toBe(place);
    expect(enemies(w).map((i) => w.bodies.arch[i])).toContain(arch);
  });

  it('a friend standing by gets you up at Rally\'s health, and nothing starts over', () => {
    const w = world(2);
    idle(w, 1); hands(w); clear(w);
    w.bodies.x[1] = w.bodies.x[0] + 30;
    fall(w, 0);
    idle(w, BWAVES.restartAfter + 1);
    expect(w.bodies.downed[0]).toBe(1); // out of reach: down, but the fight goes on
    clear(w); w.enc.left.fill(0); w.enc.state[2] = T(30);
    w.bodies.x[1] = w.bodies.x[0] + 1; w.bodies.y[1] = w.bodies.y[0];
    idle(w, PERKS.rallyTime + 0.1);
    expect(w.bodies.downed[0]).toBe(0);
    expect(w.bodies.hp[0]).toBeCloseTo(w.bodies.maxHp[0] * PERKS.rallyHp, 6);
  });

  it('a friend who never comes: you get up by yourself after a while', () => {
    const w = world(2);
    idle(w, 1); take(w, 1, 1); // the partner is safe at a defence, and gone from the game
    w.bodies.x[0] += 6;
    fall(w, 0);
    idle(w, BWAVES.aloneAfter - 0.5);
    expect(w.bodies.downed[0]).toBe(1);
    idle(w, 1);
    expect(w.bodies.downed[0]).toBe(0);
  });

  it('downed in a possession circle, you can\'t take its defence', () => {
    const w = world(2);
    idle(w, 1);
    const [x, y] = siteOf(w.def).circles[1];
    w.bodies.x[0] = x; w.bodies.y[0] = y; w.enc.state[0] = 1;
    fall(w, 0); step(w, NONE);
    expect(w.bodies.downed[0]).toBe(1);
    step(w, [{ ...NO_INPUT, buttons: BTN.use }, NO_INPUT, NO_INPUT, NO_INPUT]);
    expect(w.battery!.drive[0]).toBe(-1);
  });

  it('a won step gets the downed up at half health', () => {
    const w = world(2);
    idle(w, 1); take(w, 1, 1);
    w.bodies.x[0] += 6;
    fall(w, 0);
    idle(w, BWAVES.restartAfter + 1);
    expect(w.bodies.downed[0]).toBe(1); // the driver is up, so nothing starts over
    clear(w);
    idle(w, BWAVES.pause + 0.3);
    expect(w.enc.state[1]).toBe(BSTEP.spray);
    expect(w.bodies.downed[0]).toBe(0);
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0] * BWAVES.wonHp);
  });

  it('once the fight is won, nobody stays down', () => {
    const w = world(2);
    idle(w, 1); w.enc.state[0] = 1; w.enc.state[1] = BSTEP.after; clear(w);
    fall(w, 0); idle(w, 0.1);
    expect(w.bodies.downed[0]).toBe(0);
  });
});

it('a restart leaves the drill\'s and the infirmary\'s own bodies alone', () => {
  const w = createWorld(1, 1, { room: 'opening', checkpoint: 'battery' });
  idle(w, 1);
  const a = spawnEnemy(w, ARCH.sergeant, w.bodies.x[0] + 40, w.bodies.y[0], {}), b = spawnEnemy(w, ARCH.swarmer, w.bodies.x[0] + 44, w.bodies.y[0], {});
  w.inf!.tag[b] = 1;
  const kinds = () => [w.bodies.kind[a], w.bodies.kind[b]];
  fall(w, 0);
  idle(w, BWAVES.restartAfter + 0.2);
  expect(w.bodies.downed[0]).toBe(0);
  expect(kinds()).toEqual([KIND.enemy, KIND.enemy]);
});
