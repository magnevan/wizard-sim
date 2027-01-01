// What extra runes do, after the rune-scaling audit (docs/explorations/2026-11-07-rune-scaling.md).
import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { ARCH, BTN, COMBAT, KIND, NO_INPUT, RHYTHM, RUNES, SHAPES, STATUS, STRUCT, USED, compile, createWorld, elementId, normalHp, quantize, spawnEnemy, step, type PlayerInput, type World } from '../src';
import { energyLoad } from '../src/walls';
import { friendlyFire } from './friendly-fire';

/** Seat 0 at the origin aiming along +x; seat 1 (another wizard, idle) at (dx, 0); a dummy behind it when asked. */
function scene(dx: number, dummy = false) {
  const w = createWorld(1, 2, { dummies: false });
  const b = w.bodies;
  b.x[0] = 0; b.y[0] = 0; b.x[1] = dx; b.y[1] = 0;
  if (dummy) { b.x[1] = -20; b.kind[4] = KIND.dummy; b.team[4] = 2; b.x[4] = dx; b.y[4] = 0; b.r[4] = 0.5; b.hp[4] = b.maxHp[4] = 1e5; }
  const go = (o: Partial<PlayerInput> = {}, n = 1) => { for (let k = 0; k < n; k++) step(w, [quantize({ ...NO_INPUT, aimX: dx * 32, ...o }), NO_INPUT]); };
  const queue = (els: Element[]) => { for (const e of els) go({ press0: elementId(e) }); };
  return { w, go, queue };
}

describe('rune scaling', () => {
  it('a doubled rune adds formScaling of the first, in Fire and Cold sprays and rings as in every other form', () => {
    const dealt = (q: Element[], btn: number) => {
      const { w, go, queue } = scene(1.6, true);
      const share = STATUS.burnShareFire; STATUS.burnShareFire = 0; // the hits alone
      try { queue(q); go({ buttons: btn, aimX: btn === BTN.weapon ? 0 : 1.6 * 32 }, btn === BTN.weapon ? 2 : 120); go({ aimX: btn === BTN.weapon ? 0 : 1.6 * 32 }, 40); }
      finally { STATUS.burnShareFire = share; }
      return 1e5 - w.bodies.hp[4];
    };
    for (const e of ['fire', 'cold'] as Element[]) {
      expect(dealt([e, e, e], BTN.weapon) / dealt([e], BTN.weapon), e).toBeCloseTo(1 + 2 * COMBAT.formScaling, 1);
      expect(dealt([e, e, e], BTN.force) / dealt([e], BTN.force), e).toBeCloseTo((1 + 2 * COMBAT.formScaling) * (1 - 0.08 / 2), 1);
    }
  });

  it("Water's own spray and splash push, harder with more Water; Rain and steam don't", () => { friendlyFire();
    const pushed = (q: Element[], btn: number, hold: number) => {
      const { w, go, queue } = scene(2.2);
      queue(q);
      // Area: the ring, the burst aimed at yourself (the ring merged into the burst, 2026-11-22)
      if (btn === BTN.area) { go({ buttons: BTN.weapon, aimX: 0 }, hold); go({ aimX: 0 }, 30); } else { go({ buttons: btn }, hold); go({}, 30); }
      return w.bodies.x[1] - 2.2;
    };
    expect(pushed(['water'], BTN.force, 60)).toBeGreaterThan(0.3);
    expect(pushed(['water', 'water'], BTN.force, 60)).toBeGreaterThan(pushed(['water'], BTN.force, 60));
    expect(pushed(['water'], BTN.area, 2)).toBeGreaterThan(0.3);
    expect(compile(['water'], 'place').mod).toBeNull();
    expect(compile(['water', 'fire'], 'force').mod).toBeNull();
  });

  it('an Arcane nova and an Arcane beam both grow by formScaling a rune', () => {
    const dealt = (q: Element[], btn: number, hold: number) => {
      const { w, go, queue } = scene(1.6, true);
      queue(q);
      if (btn === BTN.area) { go({ buttons: BTN.weapon, aimX: 0 }, hold); go({ aimX: 0 }, 40); } else { go({ buttons: btn }, hold); go({}, 40); }
      return 1e5 - w.bodies.hp[4];
    };
    expect(dealt(['arcane', 'arcane'], BTN.area, 2) / dealt(['arcane'], BTN.area, 2)).toBeCloseTo(1 + COMBAT.formScaling, 1);
    // over the same 2 s (less the second rune's 0.04 s of wind-up): a channel's runes buy power, its upkeep pays for time
    expect(dealt(['arcane', 'arcane'], BTN.force, 120) / dealt(['arcane'], BTN.force, 120)).toBeCloseTo((1 + COMBAT.formScaling) * (1 - 0.04 / 2), 1);
  });

  it('an Ice ring hits, and chills, by its runes once: formScaling damage a rune, chill in step with the runes', () => {
    const ring = (n: number) => {
      const { w, go, queue } = scene(1.6, true);
      w.bodies.hp[4] = w.bodies.maxHp[4] = 4000; // a pool five Ice don't fill, and one Ice's chill outlasts a tick's decay
      queue(Array.from({ length: n }, () => ['water', 'cold'] as Element[]).flat());
      go({ buttons: BTN.weapon, aimX: 0 }, 2);
      let chill = 0;
      for (let t = 0; t < 40; t++) { go({ aimX: 0 }); chill = Math.max(chill, w.bodies.chill[4]); }
      return { dmg: 4000 - w.bodies.hp[4], chill };
    };
    const one = ring(1);
    expect(one.dmg).toBeGreaterThan(0);
    for (const n of [2, 3, 5]) {
      const deep = ring(n);
      expect(deep.dmg / one.dmg).toBeCloseTo(1 + COMBAT.formScaling * (n - 1), 1);
      expect(deep.chill / one.chill).toBeCloseTo(n, 0);
    }
  });

  it('Steam mixed into an Earth burst adds only its own two runes', () => {
    const dealt = (q: Element[], btn: number) => {
      const { w, go, queue } = scene(1.6, true);
      w.bodies.hp[4] = w.bodies.maxHp[4] = 4000;
      queue(q);
      go({ buttons: btn, aimX: btn === BTN.weapon ? 0 : 1.6 * 32 }, 2);
      // the hit itself, before any burn it lights ticks
      for (let t = 0; t < 40; t++) { go({ aimX: btn === BTN.weapon ? 0 : 1.6 * 32 }); if (w.bodies.hp[4] < 4000) break; }
      return 4000 - w.bodies.hp[4];
    };
    for (const earth of [1, 2]) {
      const q: Element[] = Array(earth).fill('earth');
      const own = earth === 1 ? 10 : 22;
      expect(dealt([...q, 'water', 'fire'], BTN.weapon) / dealt(q, BTN.weapon)).toBeCloseTo((own + 10) / own, 1);
    }
  });

  describe('a ward with Life in it', () => {
    /** Seat 0 casts `q` on seat 1, both at full health, and time passes for the cast to land. */
    const warded = (q: Element[]) => {
      const { w, go, queue } = scene(3);
      queue(q); go({ buttons: BTN.self }, 2); go({}, 60);
      return { w, go, queue, b: w.bodies, s: w.seats };
    };

    it('raises max health by wardLife a Life rune, heals a little as it is cast and is filled by healing, in a mix and in stone armour too', () => {
      for (const q of [['shield', 'life'], ['shield', 'life', 'life', 'life', 'life'], ['shield', 'fire', 'life'], ['shield', 'earth', 'life']] as Element[][]) {
        const { w, go, queue, b } = warded(q), n = q.filter((e) => e === 'life').length;
        expect(b.maxHp[1], q.join()).toBeCloseTo(100 * (1 + STRUCT.wardLife * n));
        expect(b.hp[1], q.join()).toBeCloseTo(100 + STRUCT.wardLifeHeal * n);
        expect(normalHp(w, 1)).toBeCloseTo(100);
        queue(['life']); go({ buttons: BTN.force }, 150); // a beam at a friend who would otherwise be full
        expect(b.hp[1], q.join()).toBeGreaterThan(110 + STRUCT.wardLifeHeal * n);
      }
    });

    it('mends the hurt first as it is cast', () => {
      const cast = (hp: number) => {
        const { w, go, queue } = scene(3);
        w.bodies.hp[1] = hp;
        queue(['shield', 'life']); go({ buttons: BTN.self }, 2); go({}, 60);
        expect(w.seats.ward[1]).toBeGreaterThan(0);
        return w.bodies.hp[1];
      };
      expect(cast(40)).toBeCloseTo(40 + STRUCT.wardLifeHeal);
    });

    it('does not count as having healed yourself, on yourself', () => {
      const { w, go, queue } = scene(-6);
      w.bodies.hp[0] = 40;
      queue(['shield', 'life']); go({ aimX: 32, buttons: BTN.self }, 2); go({ aimX: 32 }, 60);
      expect(w.bodies.hp[0]).toBeGreaterThanOrEqual(40 + STRUCT.wardLifeHeal);
      expect(w.seats.used[0] & USED.healSelf).toBe(0);
    });

    it('takes only what is above the new max when another ward replaces it', () => {
      const { go, queue, b, s } = warded(['shield', 'life', 'life']);
      b.hp[1] = 180;
      queue(['shield']); go({ buttons: BTN.self }, 2); go({}, 60);
      expect([s.ward[1], b.maxHp[1], b.hp[1]]).toEqual([1, 100, 100]);
    });

    it('costs its caster upkeep for every Life rune', () => {
      const upkeep = (q: Element[]) => { const { w } = warded(q); return energyLoad(w, 0) * STRUCT.idleDrain; };
      const one = STRUCT.idleDrain * STRUCT.wardDrainMult;
      expect(upkeep(['shield'])).toBeCloseTo(one);
      expect(upkeep(['shield', 'life'])).toBeCloseTo(one);
      expect(upkeep(['shield', 'fire', 'life'])).toBeCloseTo(one);
      expect(upkeep(['shield', 'life', 'life', 'life', 'life'])).toBeCloseTo(4 * one);
      expect(upkeep(['shield', 'earth'])).toBe(0);
      expect(upkeep(['shield', 'earth', 'life'])).toBeCloseTo(one);
    });

    it('in stone armour never heals whoever hits it', () => {
      const { w, go, b } = warded(['shield', 'earth', 'life']);
      const g = spawnEnemy(w, ARCH.swarmer, b.x[1] + 1.6, b.y[1]);
      b.hp[g] = 5;
      const slabs = w.seats.wardHp[1];
      for (let k = 0; k < 600 && w.seats.wardHp[1] === slabs; k++) go();
      expect(w.seats.wardHp[1]).toBeLessThan(slabs); // it did hit
      expect(b.hp[g]).toBe(5);
    });

    it('out of Concentration, a Life ward breaks and stone armour only loses its Life', () => {
      for (const [q, left] of [[['shield', 'life'], 0], [['shield', 'earth', 'life'], 2]] as [Element[], number][]) {
        const { w, go, b, s } = warded(q);
        s.conc[0] = 0; go({}, 2);
        expect([s.ward[1], b.maxHp[1]], q.join()).toEqual([left, 100]);
        expect(energyLoad(w, 0)).toBe(0);
      }
    });
  });

  it("a Life beam heals as fast as it has Life runes", () => {
    const healed = (q: Element[]) => {
      const { w, go, queue } = scene(3);
      w.bodies.hp[1] = 1; w.bodies.maxHp[1] = 1e5;
      queue(q); go({ buttons: BTN.force }, 120);
      return w.bodies.hp[1] - 1;
    };
    expect(healed(['life'])).toBeGreaterThan(10);
    // 3x, less the two extra runes' 0.08 s of wind-up out of the 2 s
    expect(healed(['life', 'life', 'life']) / healed(['life'])).toBeCloseTo(3 * (1 - 0.08 / 2), 1);
  });

  it('past its free time a channel costs upkeep for every rune in it, each from its own element', () => {
    // with regen off, so the drain over one second is the upkeep alone
    const drain = (q: Element[], el: Element) => {
      const { w, go, queue } = scene(3);
      const k = elementId(el) - 1; // seat 0's pool of el
      queue(q); go({ buttons: BTN.force }, 175);
      const before = w.seats.runes[k], regen = RUNES.regen;
      RUNES.regen = 0;
      try { go({ buttons: BTN.force }, 60); } finally { RUNES.regen = regen; }
      return before - w.seats.runes[k];
    };
    expect(drain(['arcane'], 'arcane')).toBeCloseTo(RHYTHM.upkeep, 1);
    expect(drain(['arcane', 'arcane'], 'arcane')).toBeCloseTo(2 * RHYTHM.upkeep, 1);
    // a Fire rune in the beam is paid from Fire
    expect(drain(['arcane', 'fire'], 'fire')).toBeCloseTo(RHYTHM.upkeep, 1);
    // an Ice rune (Water + Cold in one slot) has no pool of its own: it is paid from Water and from Cold, and the beam goes on
    expect(compile(['arcane', 'ice'], 'force').channel).toBe(true);
    expect(drain(['arcane', 'water', 'cold'], 'water')).toBeCloseTo(RHYTHM.upkeep, 1);
    expect(drain(['arcane', 'water', 'cold'], 'cold')).toBeCloseTo(RHYTHM.upkeep, 1);
  });

  it('the Shard stream: every extra Ice fires faster, each shard lighter to match, the damage a second on the Ice curve', () => {
    const volley = (n: number) => {
      const { w, go, queue } = scene(6);
      queue(Array.from({ length: n }, () => ['water', 'cold'] as Element[]).flat());
      const scales = new Set<number>(), seen = new Set<string>();
      let shots = 0;
      for (let t = 0; t < 120; t++) {
        go({ buttons: BTN.force });
        for (let j = 0; j < w.missiles.alive.length; j++) {
          if (!w.missiles.alive[j] || w.missiles.type[j] !== 2) continue;
          if (w.missiles.pierce[j]) scales.add(w.missiles.scale[j]); // one that has gone through a body hits less
          const k = `${j}:${w.missiles.life[j] + t}`; // a shard's slot and its death tick name it
          if (!seen.has(k)) { seen.add(k); shots++; }
        }
      }
      return { shots, scales: [...scales] };
    };
    const one = volley(1), two = volley(2);
    expect(one.scales).toHaveLength(1);
    expect(one.scales[0]).toBeCloseTo((COMBAT.channelRate * SHAPES.streamPower) / SHAPES.streamRate, 5);
    const grow = 1 + COMBAT.formScaling;
    expect(two.scales[0]).toBeCloseTo(one.scales[0] / grow, 5);
    expect(two.shots / one.shots).toBeGreaterThan(grow * 0.85);
    expect(two.shots / one.shots).toBeLessThan(grow * 1.15);
  });

  it('Earth + Water + Cold flies as three fast ice shards, each a third of the rock', () => {
    const { w, go, queue } = scene(8);
    queue(['earth', 'water', 'cold']);
    let ice: number[] = [];
    for (let t = 0; t < 200 && !ice.length; t++) {
      go({ buttons: t < 100 ? BTN.force : 0 });
      ice = [...w.missiles.alive.keys()].filter((j) => w.missiles.alive[j] && w.missiles.type[j] === 1);
    }
    expect(ice.length).toBe(3);
    for (const j of ice) expect(Math.hypot(w.missiles.vx[j], w.missiles.vy[j])).toBeGreaterThan(SHAPES.missileSpeed);
    // launched one after another, and together worth one rock
    expect(ice.map((j) => w.missiles.wait[j]).sort((a, c) => a - c)).toEqual([0, SHAPES.iceShardGap, 2 * SHAPES.iceShardGap].map((v) => Math.max(0, v - 1)));
    expect(new Set(ice.map((j) => w.missiles.scale[j])).size).toBe(1);
    expect(3 * SHAPES.iceShardShare).toBeCloseTo(1, 1);
  });

  it('an Earth + Cold rock ends in a frost puff that chills what stands near, and throws no shards', () => { friendlyFire();
    const { w, go, queue } = scene(3);
    const b = w.bodies;
    // a dummy on the rock's line takes it; the other wizard stands beside the dummy, off the line: only the puff reaches them
    b.kind[4] = KIND.dummy; b.team[4] = 2; b.x[4] = 3; b.y[4] = 0; b.r[4] = 0.5; b.hp[4] = b.maxHp[4] = 1e5;
    b.x[1] = 3.4; b.y[1] = 1.1;
    queue(['earth', 'cold']);
    let shards = 0, chill = 0;
    for (let t = 0; t < 200; t++) {
      go({ buttons: t < 30 ? BTN.force : 0 }); // a quick throw: a full charge would pierce and fly on past
      shards += [...w.missiles.alive.keys()].filter((j) => w.missiles.alive[j] && w.missiles.type[j] === 2).length;
      chill = Math.max(chill, b.chill[1]);
    }
    expect(shards).toBe(0);
    expect(chill).toBeGreaterThan(0);
  });
});
