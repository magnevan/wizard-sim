import { describe, expect, it } from 'vitest';
import {
  AI, ARCH, ARCHETYPES, BOAR, BTN, EL, EV, FOES_MODE, FOE_STAGE, KIND, LEANS, MAX_SEATS, MAX_WALLS, N_EL, NO_INPUT, PODS, SURF, T, WALL, WILD, boarThorns, buffers, charging, createWorld, createWorldWith, hashWorld,
  leansTo, podRipe, quantize, snapshot, restore, spawnAlly, spawnEnemy, startFoes, step, turning, withEnemyMagic, type Mode, type PlayerInput, type World,
} from '../src';
import { applyHit } from '../src/hit';
import { floorDisc } from '../src/surfaces';

const none = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const EMPTY: Mode = withEnemyMagic({ ...FOES_MODE, setup: () => {}, director: () => {} });
const room = (players = 1, mode = EMPTY): World => createWorldWith(mode, 7, players, { room: 'foes', dummies: false });
const place = (w: World, i: number, x: number, y: number) => { w.bodies.x[i] = x; w.bodies.y[i] = y; };
const run = (w: World, s: number, each?: () => void) => { for (let k = 0; k < T(s); k++) { step(w, none); each?.(); } };
const all = (w: World, arch: number) => [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === arch && w.bodies.hp[i] > 0);
const thorns = (w: World) => Array.from({ length: MAX_WALLS }, (_, k) => k).filter((k) => boarThorns(w, k));
const hurt = (w: World, i: number, el: number) => { const e = new Uint8Array(N_EL); e[el - 1] = 1; return applyHit(w, i, e, 0, { scale: 1, heal: false, scald: false, freeze: false, source: 0, dirX: 0, dirY: -1, push: 0, spell: true }); };
/** Seat s casts Life on themselves. */
function healSelf(w: World, s: number): void {
  const give = (o: Partial<PlayerInput>) => step(w, none.map((n, k) => (k === s ? quantize({ ...n, ...o }) : n)));
  give({ press0: EL.life }); give({}); give({ buttons: BTN.self }); give({});
}

describe('the rootwalker', () => {
  it('goes for whoever cast Life last, not for the nearest, and turns round to them first', () => {
    const w = room(2), b = w.bodies, i = spawnEnemy(w, ARCH.rootwalker, 0, 0);
    place(w, 0, 0, 14); place(w, 1, 0, -16);
    run(w, 1);
    expect(b.target[i]).toBe(0);
    healSelf(w, 1); run(w, 0.2);
    expect(leansTo(w, i)).toBe(1);
    expect(b.target[i]).toBe(1);
    const y = b.y[i]; expect(turning(w, i)).toBe(true);
    run(w, 0.2); expect(b.y[i]).toBe(y); // it stands while it turns
    run(w, LEANS.turns + 1);
    expect(b.y[i]).toBeLessThan(y - 0.5);
    healSelf(w, 0); run(w, 0.3);
    expect(leansTo(w, i)).toBe(0);
  });

  it('forgets whoever is down, and feels no Life from too far away', () => {
    const w = room(2), b = w.bodies, i = spawnEnemy(w, ARCH.rootwalker, 15, 0);
    place(w, 0, 12, 4); place(w, 1, 14 - LEANS.feels - 3, 0); expect(b.x[1]).toBeGreaterThan(-w.dims.w / 2);
    healSelf(w, 1); run(w, 0.2);
    expect(leansTo(w, i)).toBe(-1);
    healSelf(w, 0); run(w, 0.2);
    expect(leansTo(w, i)).toBe(0);
    b.downed[0] = 1; run(w, 0.1);
    expect(leansTo(w, i)).toBe(-1);
  });

  it('drops pods only where the encounter gave it some; one nobody hits gets up as a small one, which drops none', () => {
    const w = room(), b = w.bodies; place(w, 0, 0, 20);
    b.hp[spawnEnemy(w, ARCH.rootwalker, 6, 0)] = 0; run(w, 0.1);
    expect(all(w, ARCH.pod)).toHaveLength(0);
    b.hp[spawnEnemy(w, ARCH.rootwalker, 0, 0, { pods: PODS.each })] = 0; run(w, 0.1);
    const pods = all(w, ARCH.pod);
    expect(pods).toHaveLength(3);
    for (const p of pods) expect(Math.hypot(b.x[p], b.y[p])).toBeLessThan(2);
    hurt(w, pods[0], EL.earth); hurt(w, pods[1], EL.fire);
    run(w, PODS.sprouts - 0.5);
    expect(all(w, ARCH.pod)).toHaveLength(1); expect(all(w, ARCH.rootling)).toHaveLength(0);
    run(w, 0.6);
    expect(all(w, ARCH.pod)).toHaveLength(0); expect(all(w, ARCH.rootling)).toHaveLength(1);
    b.hp[all(w, ARCH.rootling)[0]] = 0; run(w, 0.1);
    expect(all(w, ARCH.pod)).toHaveLength(0);
  });

  it('has its pods sprout sooner in the wet and later in the cold', () => {
    const ripe = (el: number) => { const w = room(), i = spawnEnemy(w, ARCH.pod, 0, 0); place(w, 0, 0, 20); w.bodies.hp[i] = w.bodies.maxHp[i] = 500; if (el) hurt(w, i, el); run(w, 1.5); return podRipe(w, i); };
    expect(ripe(EL.water)).toBeGreaterThan(ripe(0) * 1.5);
    expect(ripe(EL.cold)).toBeLessThan(ripe(0) * 0.95);
  });

  it('burns better than it bruises', () => {
    const w = room(), i = spawnEnemy(w, ARCH.rootwalker, 0, 0), g = spawnEnemy(w, ARCH.cultist, 9, 0);
    expect(hurt(w, i, EL.fire)).toBeCloseTo(hurt(w, g, EL.fire) * ARCHETYPES[ARCH.rootwalker].fireMult!);
  });

  it('sent to a spot, runs there and tears at it, whoever hits it or heals beside it', () => {
    const w = room(1, withEnemyMagic({ ...FOES_MODE, setup: () => {}, director: () => {}, enemies: { holdAt: () => [0, -10], holdFace: () => 0.75 } })), b = w.bodies;
    const i = spawnEnemy(w, ARCH.rootwalker, 0, 6, { speed: 2 }); place(w, 0, 1.5, 0);
    let swings = 0, was = 0;
    healSelf(w, 0);
    run(w, 9, () => { if (b.ai[i] === AI.cooldown && was !== AI.cooldown) swings++; was = b.ai[i]; });
    expect(Math.hypot(b.x[i], b.y[i] + 10)).toBeLessThan(0.7);
    expect(swings).toBeGreaterThan(0);
    expect(b.hp[0]).toBe(b.maxHp[0]);
  });

  it('has farmers on your side cut the pods', () => {
    const w = room(), i = spawnEnemy(w, ARCH.pod, 0, 0); place(w, 0, 0, 20);
    spawnAlly(w, ARCH.soldier, 3, 0); run(w, 3);
    expect(w.bodies.hp[i] > 0 && w.bodies.arch[i] === ARCH.pod).toBe(false);
    expect(all(w, ARCH.rootling)).toHaveLength(0);
  });
});

describe('the hedge boar', () => {
  /** A boar at (0, -8) with the wizard 8 u south of it, about to paw; `then` sees every tick until it has run. */
  function charge(w: World, o: { arch?: number; to?: [number, number]; then?: (i: number, phase: number) => PlayerInput | void } = {}): number {
    const b = w.bodies, i = spawnEnemy(w, o.arch ?? ARCH.boar, 0, -8, { face: 0.25 });
    place(w, 0, ...(o.to ?? [0, 0])); b.aiT[i] = T(ARCHETYPES[ARCH.greatBoar].charge!.rest) + 1;
    let ran = false;
    for (let k = 0; k < T(5); k++) {
      const p = b.ai[i] === AI.dash ? 2 : charging(w, i) ? 1 : 0, inp = o.then?.(i, p);
      step(w, inp ? [inp, ...none.slice(1)] : none);
      if (b.ai[i] === AI.dash) ran = true; else if (ran) break;
    }
    expect(ran).toBe(true);
    return i;
  }
  const aside = quantize({ ...NO_INPUT, moveX: 127 });

  it('paws, runs its line to the end, throws whoever is on it aside, and leaves thorns nobody walks through', () => {
    const w = room(), b = w.bodies, i = charge(w);
    expect(b.maxHp[0] - b.hp[0]).toBe(ARCHETYPES[ARCH.boar].charge!.damage);
    expect(b.y[i]).toBeGreaterThan(3); // on past where the wizard stood
    const t = thorns(w); expect(t.length).toBeGreaterThan(2);
    for (const k of t) expect(w.walls.owner[k]).toBe(WILD);
    b.kind[i] = KIND.none;
    const at = w.walls.y1[t[0]] + 1; place(w, 0, -2, at); b.kx[0] = b.ky[0] = 0;
    for (let k = 0; k < T(1.5); k++) step(w, [aside, ...none.slice(1)]);
    expect(b.x[0]).toBeLessThan(0);
    run(w, BOAR.stands);
    expect(thorns(w)).toHaveLength(0);
  });

  it('runs past whoever steps off its line', () => {
    const w = room(); charge(w, { then: (i, p) => (p === 2 || (p === 1 && w.bodies.aiT[i] > T(0.6)) ? aside : undefined) });
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]);
  });

  it('is dazed and hurt by a wall that somebody raised, but not by a hedge, which it tears open', () => {
    const wall = (w: World, life: boolean) => { const wl = w.walls; wl.type[0] = WALL.rock; wl.owner[0] = life ? WILD : 0; wl.x1[0] = -3; wl.x2[0] = 3; wl.y1[0] = wl.y2[0] = 3; wl.hp[0] = wl.maxHp[0] = 400; wl.born[0] = w.clock[0]; wl.bit[0] = -60; wl.els.fill(0, 0, N_EL); wl.els[EL.earth - 1] = 1; if (life) wl.els[EL.life - 1] = 1; };
    for (const hedge of [false, true]) {
      const w = room(), b = w.bodies; wall(w, hedge);
      let crashed = false;
      const i = charge(w, { then: (_i, p) => { crashed ||= w.events.some((e) => e.ev === EV.crash); return p === 2 ? aside : undefined; } });
      crashed ||= w.events.some((e) => e.ev === EV.crash);
      expect(crashed).toBe(!hedge);
      expect(b.hp[i] < b.maxHp[i]).toBe(!hedge);
      expect(b.stun[i] > T(1)).toBe(!hedge);
      expect(w.walls.type[0] === WALL.rock && !boarThorns(w, 0)).toBe(!hedge); // (its own thorns may have the slot by now)
      if (!hedge) expect(w.walls.hp[0]).toBeLessThan(400);
    }
  });

  it('leaves no thorns in water, nor while it burns', () => {
    const wet = room(); floorDisc(wet, 0, -4, 5, EL.water); expect(wet.surf.kind.some((k) => k === SURF.water)).toBe(true);
    charge(wet); const dry = room(); charge(dry);
    expect(thorns(wet).length).toBeLessThan(thorns(dry).length - 1);
    const lit = room(); charge(lit, { then: (i) => { lit.bodies.burn[i] = 60; lit.bodies.burnPool[i] = 1; lit.bodies.burnRate[i] = 0.001; } });
    expect(thorns(lit)).toHaveLength(0);
  });

  it('one rune of Fire opens the thorns, one of Lightning does not', () => {
    for (const [el, opens] of [[EL.fire, true], [EL.lightning, false]] as const) {
      const w = room(), b = w.bodies, i = charge(w); b.kind[i] = KIND.none;
      const n = thorns(w).length, k = thorns(w)[0], y = (w.walls.y1[k] + w.walls.y2[k]) / 2; place(w, 0, 3, y); b.kx[0] = b.ky[0] = 0;
      const aim = { aimX: -90, aimY: 0 }, go = (o: Partial<PlayerInput>) => step(w, [quantize({ ...NO_INPUT, ...aim, ...o }), ...none.slice(1)]);
      go({ press0: el }); go({}); for (let t = 0; t < T(2.5); t++) go({ buttons: BTN.force });
      expect(thorns(w).length < n).toBe(opens);
    }
  });

  it('keeps no more thorns than there is room for, and a big one runs further', () => {
    const w = room(), b = w.bodies; startFoes(w, FOE_STAGE.wallow); let most = 0;
    run(w, 30, () => { b.hp[0] = b.maxHp[0]; most = Math.max(most, thorns(w).length); });
    expect(most).toBeGreaterThan(5); expect(most).toBeLessThanOrEqual(BOAR.most);
    const small = ARCHETYPES[ARCH.boar].charge!, big = ARCHETYPES[ARCH.greatBoar].charge!;
    expect(big.speed * big.time).toBeGreaterThan(small.speed * small.time);
  });
});

it('both roll back to the same world', () => {
  for (const s of [FOE_STAGE.roots, FOE_STAGE.boars]) {
    const w = createWorld(3, 2, { room: 'foes' }); startFoes(w, s);
    if (s === FOE_STAGE.roots) w.bodies.hp[all(w, ARCH.rootwalker)[0]] = 0;
    healSelf(w, 1); run(w, 3);
    const snap = snapshot(w); run(w, 5); const once = hashWorld(w);
    restore(w, snap); run(w, 5);
    expect(hashWorld(w)).toBe(once);
    expect(buffers(w).length).toBeGreaterThan(0);
  }
});

it('blows that sweep over somebody together hit once each, whoever they come from', () => {
  for (const arch of [ARCH.brute, ARCH.rootwalker, ARCH.boar]) {
    const w = room(), b = w.bodies; place(w, 0, 0, 0);
    const far = arch === ARCH.boar ? 7 : ARCHETYPES[arch].reach * 0.6, them = [spawnEnemy(w, arch, -far, 0), spawnEnemy(w, arch, far, 0)];
    const hits = new Map<number, number>();
    run(w, 4, () => {
      for (const e of w.events) if (e.kind === 'hit' && e.who === 0 && (e.amount ?? 0) > 0) { const k = w.clock[0]; hits.set(k, (hits.get(k) ?? 0) + 1); }
      place(w, 0, 0, 0); b.kx[0] = b.ky[0] = b.down[0] = 0; b.hp[0] = b.maxHp[0] = 1e6;
    });
    expect(them.every((i) => i >= 0)).toBe(true);
    expect([...hits.values()].reduce((a, n) => a + n, 0)).toBeGreaterThan(0);
    expect([arch, [...hits.values()].reduce((a, n) => a + n, 0) <= 6]).toEqual([arch, true]); // (each strikes at most three times in 4 s)
  }
});
