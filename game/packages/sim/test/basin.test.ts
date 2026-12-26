// The dry basin and its dead well (basin.ts), in the opening's own map.
import { describe, expect, it } from 'vitest';
import {
  ARCH, BA, BASIN, BASIN_PHASE, BP, BTAG, BTN, EL, KIND, NO_INPUT, N_EL, T, WARD, basinRunner, basinSite, basinWellClear, bucketHand, byWell, createWorld, floorDisc, hashWorld, inPond, kindle, lineId,
  restore, runeMax, snapshot, spawnEnemy, step, SURF, YF_PHASE, yardFireCalled, yardFirePhase, type LineKey, type PlayerInput, type World,
} from '../src';
import { surfAt } from '../src/surfaces';
import { atBasin, torchbearers, phase, play } from './basin-play';
import { inputs, put } from './flame-play';
import { playYard, yard } from './yard-fire-play';

const at = (w: World, p: readonly [number, number]): void => put(w, 0, ...byWell(w, p));
const idle = (w: World, s: number): void => { for (let t = 0; t < T(s); t++) step(w, inputs({})); };
const clear = (w: World): void => { for (const i of torchbearers(w)) w.bodies.kind[i] = KIND.none; };
/** The basin with its well just steadied. */
function mended(): World {
  const w = atBasin();
  step(w, inputs({}));
  clear(w);
  at(w, [-1, -3]);
  for (let t = 0; t < T(BASIN.hands) + 2; t++) step(w, inputs({ 0: { buttons: BTN.use } }));
  return w;
}

describe('the dry basin', () => {
  it('lies dormant until the shield fight is won and somebody comes down the ramp', () => {
    const w = createWorld(3, 1, { room: 'opening', checkpoint: 'shield' });
    at(w, [-10, -8]);
    idle(w, 0.5);
    expect(phase(w)).toBe(BASIN_PHASE.dormant);
    expect(torchbearers(w)).toEqual([]);
    const past = atBasin();
    step(past, inputs({}));
    expect(phase(past)).toBe(BASIN_PHASE.well);
    expect(torchbearers(past)).toHaveLength(BASIN.pack);
    expect([bucketHand(past, 0), bucketHand(past, 1)].every((i) => i >= 0)).toBe(true);
  });

  it.each([[1, 'blade'], [1, 'lure'], [2, 'blade'], [4, 'lure']] as const)('a scripted party of %i finishes it by %s, with nobody down', (n, how) => {
    const w = atBasin(n);
    let fell = false;
    expect(play(w, T(120), (x) => { for (let i = 0; i < n; i++) fell ||= !!x.bodies.downed[i]; return phase(x) === BASIN_PHASE.done; }, { clear: how })).toBeGreaterThan(0);
    expect(fell).toBe(false);
    for (let i = 0; i < n; i++) expect(runeMax(w, i, EL.water)).toBe(1);
    for (const key of [...(how === 'blade' ? ['offMyWell'] as const : []), 'itsComing', 'gotAway'] as const) expect(w.talk!.told[lineId(key)]).toBeGreaterThan(0);
  }, 60000);

  it('a newer flame draws the pack off the well; with that one out they come back', () => {
    const w = atBasin(), [x, y] = byWell(w, [-13, 5]);
    at(w, [-2, -8]);
    idle(w, 1);
    expect(basinWellClear(w)).toBe(false);
    kindle(w, x, y, 1.5, 5);
    idle(w, 4);
    expect(basinWellClear(w)).toBe(true);
    idle(w, 5);
    expect(basinWellClear(w)).toBe(false);
  });

  it('the last two leave the burning cart for the nearest wizard, and a newer flame still draws them', () => {
    const w = atBasin(), [cx, cy] = byWell(w, BASIN.cart), b = w.bodies;
    const atCart = (): number => torchbearers(w).filter((i) => Math.hypot(b.x[i] - cx, b.y[i] - cy) < BASIN.flame + 1.6).length;
    at(w, [2, 12]);
    idle(w, 1);
    expect(atCart()).toBe(BASIN.pack);
    torchbearers(w).slice(BASIN.few + 1).forEach((i) => { b.kind[i] = KIND.none; });
    idle(w, 2);
    expect(atCart()).toBe(BASIN.few + 1);
    b.kind[torchbearers(w)[0]] = KIND.none;
    idle(w, 2);
    expect(atCart()).toBe(0);
    for (const i of torchbearers(w)) expect(Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0])).toBeLessThan(3);
    const [x, y] = byWell(w, [12, 12]);
    kindle(w, x, y, 1.5, 5);
    idle(w, 3);
    for (const i of torchbearers(w)) expect(Math.hypot(b.x[i] - x, b.y[i] - y)).toBeLessThan(3.2);
  });

  it('hands steady the well only once no torchbearer is by it', () => {
    const w = atBasin();
    step(w, inputs({}));
    at(w, [-1, -3]);
    for (let t = 0; t < T(BASIN.hands) + 5; t++) { step(w, inputs({ 0: { buttons: BTN.use } })); at(w, [-1, -3]); }
    expect(phase(w)).toBe(BASIN_PHASE.well);
    expect(phase(mended())).toBe(BASIN_PHASE.calm);
  });

  it('steadied, nothing burns by it, and what was left of the pack is gone before the water comes', () => {
    const w = atBasin();
    step(w, inputs({}));
    clear(w);
    for (let k = 0; k < 3; k++) w.basin!.tag[spawnEnemy(w, ARCH.torchbearer, ...byWell(w, [-24 - k, 18]))] = BTAG.pack;
    const fire = byWell(w, [-4, 2]);
    floorDisc(w, ...fire, 1, EL.fire);
    at(w, [-1, -3]);
    for (let t = 0; t < T(BASIN.hands) + 2; t++) { step(w, inputs({ 0: { buttons: BTN.use } })); at(w, [-1, -3]); }
    expect(phase(w)).toBe(BASIN_PHASE.calm);
    expect(surfAt(w, ...fire)).not.toBe(SURF.fire);
    idle(w, BASIN.calm + 0.1);
    expect(phase(w)).toBe(BASIN_PHASE.lesson);
    expect(torchbearers(w)).toHaveLength(BASIN.last.length);
  });

  it('the water waits for one to be put out by Water, or for half a minute', () => {
    const w = mended();
    at(w, [-2, -8]);
    idle(w, BASIN.calm + BASIN.channel + BASIN.holds / BASIN.creep + 4);
    expect(phase(w)).toBe(BASIN_PHASE.lesson);
    expect(w.basin!.at[BP.front]).toBeCloseTo(BASIN.holds, 5);
    expect(torchbearers(w)).toHaveLength(2);
    const i = torchbearers(w)[0];
    w.bodies.wet[i] = w.bodies.soak[i] = 1;
    idle(w, 0.1);
    expect(w.basin!.state[BA.learned]).toBe(1);
    expect(phase(w)).toBe(BASIN_PHASE.fill);
    expect(yardFireCalled(w)).toBe(true); // the way it leads to burns from now on
    const late = mended();
    expect(yardFireCalled(late)).toBe(false);
    at(late, [-2, -8]);
    idle(late, BASIN.calm + BASIN.waits + 0.2);
    expect(phase(late)).toBe(BASIN_PHASE.fill);
  });

  it('full, it puts out torchbearers and fires in it, and does a wizard no harm', () => {
    const w = mended();
    at(w, [-22, 12]);
    w.basin!.state[BA.phase] = BASIN_PHASE.fill;
    idle(w, BASIN.fill + 0.1);
    const o = basinSite(w.def)!, hp = w.bodies.hp[0];
    expect(inPond(w, ...o.mid)).toBe(true);
    expect(inPond(w, ...o.well)).toBe(false);
    const i = spawnEnemy(w, ARCH.torchbearer, o.mid[0] + 5, o.mid[1]);
    floorDisc(w, o.mid[0] - 6, o.mid[1], 1, EL.fire);
    idle(w, 0.2);
    expect(w.bodies.kind[i]).toBe(KIND.none);
    expect(surfAt(w, o.mid[0] - 6, o.mid[1])).not.toBe(SURF.fire);
    expect(w.bodies.hp[0]).toBe(hp);
  });

  it('the last one keeps in sight of whoever follows, waits for them, and drops fires', () => {
    const w = mended();
    at(w, [1, 10]);
    w.basin!.state[BA.phase] = BASIN_PHASE.fill;
    idle(w, BASIN.fill);
    expect(w.surf.kind.some((k) => k === SURF.fire)).toBe(true);
    idle(w, 12);
    const r = basinRunner(w), b = w.bodies;
    expect(r).toBeGreaterThan(0);
    const [x, y] = [b.x[r], b.y[r]], far = Math.hypot(x - b.x[0], y - b.y[0]);
    expect(far).toBeGreaterThan(BASIN.far);
    idle(w, 5);
    expect(Math.hypot(b.x[r] - x, b.y[r] - y)).toBeLessThan(1); // it stands and waits
    for (let t = 0; t < T(60) && phase(w) !== BASIN_PHASE.done; t++) {
      const j = basinRunner(w), dx = b.x[j] - b.x[0], dy = b.y[j] - b.y[0], d = Math.hypot(dx, dy);
      step(w, inputs({ 0: { ...NO_INPUT, moveX: Math.round((dx / d) * 127), moveY: Math.round((dy / d) * 127) } }));
    }
    expect(phase(w)).toBe(BASIN_PHASE.done);
    expect(b.kind[r]).toBe(KIND.none);
  });

  it('the fires it drops burn on until the last wizard is past, or somebody puts one out', () => {
    const w = mended(), st = w.basin!.state, drop = (n: number): [number, number] => [w.basin!.at[BP.drops + 2 * n], w.basin!.at[BP.drops + 2 * n + 1]];
    at(w, BASIN.way[0]);
    st[BA.phase] = BASIN_PHASE.fill;
    idle(w, BASIN.fill + 30);
    expect(st[BA.drops]).toBeGreaterThan(1);
    expect(st[BA.lit]).toBe((1 << st[BA.drops]) - 1);
    for (let n = 0; n < st[BA.drops]; n++) expect(surfAt(w, ...drop(n))).toBe(SURF.fire);
    floorDisc(w, ...drop(1), 1, EL.water);
    idle(w, 2);
    expect(st[BA.lit] & 2).toBe(0);
    expect(surfAt(w, ...drop(1))).not.toBe(SURF.fire);
    at(w, BASIN.way[BASIN.way.length - 1]);
    idle(w, 14);
    expect(surfAt(w, ...drop(0))).not.toBe(SURF.fire);
  });

  it('a Water ring puts out the fire it dropped, and where it reaches only half of one that half stays out', () => {
    const w = mended(), st = w.basin!.state, b = w.bodies;
    at(w, BASIN.way[0]);
    st[BA.phase] = BASIN_PHASE.fill;
    idle(w, BASIN.fill + 30);
    const drop = (n: number): [number, number] => [w.basin!.at[BP.drops + 2 * n], w.basin!.at[BP.drops + 2 * n + 1]];
    const ring = (n: number, off: number): void => {
      const [x, y] = drop(n);
      put(w, 0, x + off, y);
      b.vx[0] = b.vy[0] = 0;
      for (let t = 0; t < 20; t++) step(w, inputs({ 0: { press0: t === 0 ? EL.water : 0, buttons: t === 4 ? BTN.weapon : 0 } }));
    };
    ring(0, 2);
    idle(w, 2);
    expect(surfAt(w, ...drop(0))).toBe(SURF.none);
    const [x, y] = drop(1);
    ring(1, 4.5);
    idle(w, 2);
    expect(surfAt(w, x + 0.6, y)).toBe(SURF.none);
    expect(surfAt(w, x - 0.2, y)).toBe(SURF.fire);
  });

  /** One wizard, or more, walk in to `to` and hold X there: the health the first has lost once it has all burnt down, and whether the well is steady. */
  const mending = (to: readonly [number, number], from: readonly [number, number], ward?: number, n = 1): { lost: number; steady: boolean } => {
    const w = atBasin(n), b = w.bodies;
    step(w, inputs({}));
    clear(w);
    for (let i = 0; i < n; i++) {
      put(w, i, ...byWell(w, [from[0] + i * 0.9, from[1]]));
      if (ward) { w.seats.ward[i] = WARD.ward; w.seats.wardBy[i] = i; w.seats.wardEls[i * N_EL + ward - 1] = 1; }
    }
    const hp = b.hp[0];
    let low = hp;
    for (let t = 0; t < T(16); t++) {
      const each: Record<number, Partial<PlayerInput>> = {};
      for (let i = 0; i < n; i++) {
        const [x, y] = byWell(w, [to[0] + i * 0.5, to[1]]), dx = x - b.x[i], dy = y - b.y[i], d = Math.hypot(dx, dy);
        each[i] = phase(w) > BASIN_PHASE.well ? {} : d > 0.25 && !w.basin!.state[BA.hands] ? { moveX: Math.round((dx / d) * 127), moveY: Math.round((dy / d) * 127) } : { buttons: BTN.use };
      }
      step(w, inputs(each));
      low = Math.min(low, b.hp[0]);
    }
    return { lost: hp - low, steady: phase(w) > BASIN_PHASE.well };
  };

  it('mending in the fire costs a good third of your health bare, a tenth in a Fire ward, and next to nothing from the stone', () => {
    const south: [readonly [number, number], readonly [number, number]] = [[0, 3.8], [0, 8.5]], bare = mending(...south), ward = mending(...south, EL.fire), shield = mending(...south, EL.shield), stone = mending([5, 5.6], [5, 9]);
    expect([bare.steady, ward.steady, shield.steady, stone.steady]).toEqual([true, true, true, true]);
    expect(bare.lost).toBeGreaterThan(30);
    expect(bare.lost).toBeLessThan(45);
    expect(ward.lost).toBeLessThan(12);
    expect(shield.lost).toBeGreaterThan(2 * ward.lost);
    expect(stone.lost).toBeLessThan(5);
    expect(mending(...south, undefined, 4).lost).toBeLessThan(bare.lost);
  });

  it('all round the well, wherever X reaches it burns, but not on the stone or in front of it', () => {
    const w = atBasin();
    idle(w, 0.1);
    for (let a = 0; a < 32; a++) for (const r of [3.3, 3.8, BASIN.reach]) {
      const p: [number, number] = [r * Math.cos((a * Math.PI) / 16), r * Math.sin((a * Math.PI) / 16)];
      if (p[0] > 5 - 2.4 && p[1] > 5.1 - 2) continue; // (by the stone's corner)
      expect(surfAt(w, ...byWell(w, p)), `${p}`).toBe(SURF.fire);
    }
    for (const p of [[5, 5.1], [3.4, 4], [6.6, 6.4], [5, 7.6], [4, 8.5], [6, 7.6], [-6, -6], [-7, -4]] as const) expect(surfAt(w, ...byWell(w, p)), `${p}`).toBe(0);
  });

  it('whoever has mended it with little health left burns down, but not to the ground', () => {
    const w = atBasin();
    step(w, inputs({}));
    clear(w);
    w.bodies.hp[0] = 20;
    for (let t = 0; t < T(BASIN.hands) + 2; t++) { at(w, [0, 3.8]); step(w, inputs({ 0: { buttons: BTN.use } })); }
    expect(phase(w)).toBe(BASIN_PHASE.calm);
    expect(w.bodies.burnPool[0]).toBeGreaterThan(0);
    idle(w, 6);
    expect(w.bodies.downed[0]).toBe(0);
    expect(w.bodies.hp[0]).toBeGreaterThan(0);
  });

  it('the keeper calls for the well once it has been clear a while and nobody has gone to it', () => {
    const w = atBasin(), told = (key: LineKey) => w.talk!.told[lineId(key)] > 0;
    step(w, inputs({}));
    at(w, [0, 8]);
    idle(w, BASIN.calls + 1);
    expect([told('offMyWell'), told('nowTheWell')]).toEqual([true, false]);
    clear(w);
    idle(w, BASIN.calls - 0.5);
    expect(told('nowTheWell')).toBe(false);
    idle(w, 1);
    expect(told('nowTheWell')).toBe(true);
    // somebody who tried X, was burnt and backed off is called too
    const shy = atBasin();
    step(shy, inputs({}));
    clear(shy);
    at(shy, [0, 3.8]);
    step(shy, inputs({ 0: { buttons: BTN.use } }));
    at(shy, [0, 9]);
    idle(shy, BASIN.calls + 0.5);
    expect(shy.talk!.told[lineId('nowTheWell')]).toBeGreaterThan(0);
    const sure = atBasin();
    step(sure, inputs({}));
    clear(sure);
    at(sure, [5, 5.6]);
    for (let t = 0; t < T(8); t++) step(sure, inputs({ 0: { buttons: BTN.use } }));
    expect(sure.talk!.told[lineId('nowTheWell')]).toBe(0);
  });

  it('a party that all goes down gets up to the same fight', () => {
    const w = atBasin(2);
    idle(w, 0.5);
    const n = torchbearers(w).length;
    for (const s of [0, 1]) { put(w, s, ...byWell(w, [-20, -10 - s])); w.bodies.hp[s] = -5; w.bodies.downed[s] = 1; }
    idle(w, 5);
    expect([w.bodies.downed[0], w.bodies.downed[1]]).toEqual([0, 0]);
    expect(torchbearers(w)).toHaveLength(n);
    expect(phase(w)).toBe(BASIN_PHASE.well);
  });

  it('one torchbearer left anywhere in the cart keeps the well shut, and the cart draws them however many flames there have been', () => {
    const w = atBasin();
    idle(w, 0.1);
    clear(w);
    const [cx, cy] = byWell(w, BASIN.cart), [ox, oy] = basinSite(w.def)!.well, l = Math.hypot(cx - ox, cy - oy);
    w.basin!.tag[spawnEnemy(w, ARCH.torchbearer, cx + ((cx - ox) / l) * 1.8, cy + ((cy - oy) / l) * 1.8)] = BTAG.pack;
    expect(basinWellClear(w)).toBe(false);
    for (let k = 0; k < 14; k++) kindle(w, ...byWell(w, [-60 - k, -30]), 1, 5);
    idle(w, 0.1);
    expect([...w.blazes.x.keys()].some((k) => w.blazes.until[k] > w.clock[0] && Math.hypot(w.blazes.x[k] - cx, w.blazes.y[k] - cy) < 0.1)).toBe(true);
  });

  it('the trail waits for a friend who has fallen behind, and the last one does not wait for a party ahead of it', () => {
    const w = mended(), st = w.basin!.state;
    at(w, BASIN.way[0]);
    st[BA.phase] = BASIN_PHASE.fill;
    idle(w, BASIN.fill + 6);
    const lit = st[BA.lit];
    expect(lit).toBeGreaterThan(0);
    w.bodies.hp[0] = -5; w.bodies.downed[0] = 1;
    idle(w, 1.5);
    expect(st[BA.lit] & lit).toBe(lit);
    w.bodies.hp[0] = 100; w.bodies.downed[0] = 0;
    at(w, BASIN.way[BASIN.way.length - 1]);
    idle(w, 30);
    expect(phase(w)).toBe(BASIN_PHASE.done);
  });

  it('a rollback replays it the same', () => {
    const w = atBasin(2);
    play(w, T(8), () => false);
    const snap = snapshot(w);
    play(w, T(5), () => false);
    const h = hashWorld(w);
    restore(w, snap);
    play(w, T(5), () => false);
    expect(hashWorld(w)).toBe(h);
    const run = mended();
    at(run, BASIN.way[0]);
    run.basin!.state[BA.phase] = BASIN_PHASE.fill;
    idle(run, BASIN.fill - 1);
    const mid = snapshot(run);
    idle(run, 6);
    const after = hashWorld(run);
    restore(run, mid);
    idle(run, 6);
    expect(hashWorld(run)).toBe(after);
  });

  it('leads on: down the runner\'s road the guards\' yard is burning, and it can be won from there', () => {
    const w = atBasin(1), up = yard(1).bodies;
    play(w, T(120), (v) => phase(v) === BASIN_PHASE.fill);
    // its road, and then the yard's steps
    const way = [...BASIN.way.slice(2).map((q) => byWell(w, q)), [up.x[0], up.y[0]] as [number, number]];
    let leg = 0;
    for (let t = 0; t < T(60) && (leg < way.length || phase(w) !== BASIN_PHASE.done); t++) {
      const [x, y] = way[Math.min(leg, way.length - 1)], dx = x - w.bodies.x[0], dy = y - w.bodies.y[0], d = Math.hypot(dx, dy);
      if (d < 2) leg++;
      step(w, [{ ...NO_INPUT, moveX: Math.round((dx / (d || 1)) * 127), moveY: Math.round((dy / (d || 1)) * 127) }, NO_INPUT, NO_INPUT, NO_INPUT]);
    }
    expect([leg >= way.length, phase(w), yardFirePhase(w) !== YF_PHASE.cold]).toEqual([true, BASIN_PHASE.done, true]);
    expect(playYard(w, 'spray').s).toBeLessThan(60);
    expect(yardFirePhase(w)).toBe(YF_PHASE.out);
  });
});
