import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import {
  CASTING, STATUS, STRUCT, EL, N_EL,
  AI, ARCH, ARCHETYPES, BTN, KIND, WARD, NO_INPUT, PHASE_ENC, TEAM, WALL, createWorld, devWavesFromStart, elementId, hashWorld, quantize, spawnBody, step,
  type PlayerInput, type World,
} from '../src';
import { JOBS } from '../src/config';
import { guardUp } from '../src/jobs';
import { slamRolling } from '../src/enemies';
import { applyHit, slabBlock, type HitOpts } from '../src/hit';
import { weaponBlow } from '../src/blows';

class Driver {
  aim = { x: 1, y: 0 };
  constructor(readonly w: World) {}
  tick(over: Partial<PlayerInput> = {}, n = 1): this {
    const b = this.w.bodies;
    for (let k = 0; k < n; k++) step(this.w, [quantize({ ...NO_INPUT, aimX: (this.aim.x - b.x[0]) * 32, aimY: (this.aim.y - b.y[0]) * 32, ...over })]);
    return this;
  }
  aimAt(x: number, y: number): this { this.aim = { x, y }; return this; }
  queue(...els: Element[]): this { for (const e of els) this.tick({ press0: elementId(e) }); return this; }
  cast(btn: number, hold = 1, after = 40): this { this.tick({ buttons: btn }, hold); return this.tick({}, after); }
  /**
   * Aimed at yourself and released there (the ring merged into the burst, 2026-11-22): with `btn` Weapon an element's ring,
   * with Area (Place) Shield's ring or Sigil's orbitals and motes.
   */
  onMe(btn: number, hold = 1, after = 40): this {
    const a = this.aim, me = () => { this.aim = { x: this.w.bodies.x[0], y: this.w.bodies.y[0] }; };
    me(); this.tick({ buttons: btn }, hold); me(); this.tick({}, 1); this.aim = a;
    return this.tick({}, Math.max(0, after - 1));
  }
  /** An element's ring: the burst aimed at yourself. */
  ring(hold = 1, after = 40): this { return this.onMe(BTN.weapon, hold, after); }
}

/** A quiet arena (no wave director) with one wizard at the origin and the given enemy. */
function pit(arch: number, x: number, y = 0) {
  const w = createWorld(1, 1, { dummies: false });
  w.bodies.x[0] = 0; w.bodies.y[0] = 0;
  const a = ARCHETYPES[arch];
  const e = spawnBody(w, -1, KIND.enemy, TEAM.enemies, x, y, a.hp, a.radius);
  w.bodies.arch[e] = arch;
  return { w, d: new Driver(w), e };
}

describe('enemies', () => {
  it('a brute held in a force field batters one piece of it, and never the wizard far beyond', () => {
    const { w, d, e } = pit(ARCH.brute, 40);
    d.queue('shield').onMe(BTN.area, 4, 20);
    w.bodies.x[e] = 1.5; w.bodies.y[e] = 0; w.bodies.x[0] = 9;
    let most = 0, blows = 0;
    for (let t = 0; t < 400; t++) {
      const c = w.seats.conc[0];
      d.tick(); w.bodies.x[0] = 9; w.bodies.y[0] = 0;
      if (c - w.seats.conc[0] > 1) { blows++; most = Math.max(most, c - w.seats.conc[0]); }
    }
    expect(blows).toBeGreaterThan(0);
    expect(most).toBeLessThan(ARCHETYPES[ARCH.brute].damage * CASTING.barrierBlow + 1); // one segment's worth a slam
    expect(w.bodies.hp[0]).toBe(100);
  });

  it('a brute walled in with stone slams the wall, not a wizard far beyond it', () => {
    const { w, d, e } = pit(ARCH.brute, 40);
    d.queue('shield', 'earth').onMe(BTN.area, 4, 20);
    const stone = () => Array.from(w.walls.type).filter((t) => t === WALL.rock).length, all = stone();
    expect(all).toBe(STRUCT.ringSegs);
    w.bodies.x[e] = 0; w.bodies.y[e] = 0; w.bodies.x[0] = 9;
    for (let t = 0; t < 900 && stone() === all; t++) { d.tick(); w.bodies.x[0] = 9; w.bodies.y[0] = 0; if (w.bodies.ai[e] === AI.windup) expect(Math.hypot(w.bodies.lockX[e], w.bodies.lockY[e])).toBeLessThan(STRUCT.ringRadius + 0.1); }
    expect(stone()).toBeLessThan(all); // it breaks out
    expect(w.bodies.hp[0]).toBe(100);
  });

  it('stone armour keeps goblins out at its slabs, and its slabs stop their bites whole', () => {
    const { w, d, e } = pit(ARCH.swarmer, 5);
    d.queue('shield', 'earth').cast(BTN.self, 1, 20);
    expect(w.seats.ward[0]).toBe(WARD.stone);
    const full = w.seats.wardHp[0];
    let closest = Infinity;
    for (let t = 0; t < 300; t++) { d.tick(); closest = Math.min(closest, Math.hypot(w.bodies.x[e] - w.bodies.x[0], w.bodies.y[e] - w.bodies.y[0])); }
    expect(closest).toBeGreaterThan(STRUCT.slabRing + w.bodies.r[e] - 0.05);
    expect(w.bodies.hp[0]).toBe(100); // every bite met a slab
    expect(w.seats.wardHp[0]).toBeLessThan(full);
  });

  it("a stone slab stops a blow up to the allowance whole; a bigger one breaks it and the rest lands", () => {
    const { w, d } = pit(ARCH.swarmer, 30);
    d.queue('shield', 'earth').cast(BTN.self, 1, 20);
    const slab = w.seats.wardMax[0] / STRUCT.slabs;
    expect(slabBlock(w, 0, slab * 1.2)).toBe(0); // within the allowance: stopped, one slab gone
    expect(w.seats.wardHp[0]).toBeCloseTo(slab * (STRUCT.slabs - 1));
    expect(slabBlock(w, 0, slab * 0.5)).toBe(0); // a small blow wears the next slab by half
    expect(slabBlock(w, 0, slab * 2)).toBeCloseTo(slab * 2 - slab * 0.5 * STRUCT.slabAllowance); // past what's left of it
    expect(w.seats.wardHp[0]).toBeCloseTo(slab); // and it never wears more than that one slab
    slabBlock(w, 0, slab);
    expect(w.seats.ward[0]).toBe(WARD.none);
  });

  it('a steam hit wears a stone slab by its scald-cut damage, not its full damage', () => {
    const worn = (scald: boolean) => {
      const { w, d } = pit(ARCH.swarmer, 30);
      d.queue('shield', 'earth').cast(BTN.self, 1, 20);
      const full = w.seats.wardHp[0];
      const els = new Uint8Array(N_EL); els[EL.water - 1] = 1; els[EL.fire - 1] = 1;
      const o: HitOpts = { scale: 1, heal: false, scald, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0 };
      expect(applyHit(w, 0, els, 0, o)).toBe(0); // within the allowance: the slab stops it whole
      return full - w.seats.wardHp[0];
    };
    const plain = worn(false);
    expect(plain).toBeGreaterThan(0);
    expect(worn(true)).toBeCloseTo(plain * STATUS.steamDamage);
  });

  it('a weapon blow wears one stone slab: its elements and its physical damage meet the same one', () => {
    const { w, d, e } = pit(ARCH.swarmer, 30);
    d.queue('shield', 'earth').cast(BTN.self, 1, 20);
    const slab = w.seats.wardMax[0] / STRUCT.slabs;
    slabBlock(w, 0, slab * 0.9); // the first slab is nearly worn through
    const counts = new Uint8Array(N_EL); counts[EL.fire - 1] = 2;
    const p = { counts, at: 0, heal: false, scald: false, freeze: false, mod: null, look: EL.fire, formN: 1 };
    // the elements alone break what is left of the first slab, and the physical damage alone would wear the next
    weaponBlow(w, e, 0, { half: 0.2, reach: 2, dmg: slab * 0.5, knock: 0, scale: 1, look: EL.fire, p, move: 'strike', ox: -1, oy: 0 });
    expect(w.seats.ward[0]).toBe(WARD.stone);
    expect(w.seats.wardHp[0]).toBeCloseTo(slab * (STRUCT.slabs - 1)); // only the first slab is gone
    expect(w.bodies.hp[0]).toBeLessThan(100); // and what got past it landed
  });

  it('a weapon blow stopped whole by stone armour pushes nothing; one that breaks through still does', () => {
    const push = (dmgFrac: number, fire: boolean) => {
      const { w, d, e } = pit(ARCH.swarmer, 30);
      d.queue('shield', 'earth').cast(BTN.self, 1, 20);
      const slab = w.seats.wardMax[0] / STRUCT.slabs, b = w.bodies;
      b.vx[0] = 0; b.vy[0] = 0; b.kx[0] = 0; b.ky[0] = 0;
      const counts = new Uint8Array(N_EL); if (fire) counts[EL.fire - 1] = 1;
      const p = fire ? { counts, at: 0, heal: false, scald: false, freeze: false, mod: null, look: EL.fire, formN: 1 } : null;
      weaponBlow(w, e, 0, { half: 0.2, reach: 2, dmg: slab * dmgFrac, knock: 5, scale: 1, look: EL.earth, p, move: 'strike', ox: -1, oy: 0 });
      return Math.hypot(b.kx[0], b.ky[0], b.vx[0], b.vy[0]);
    };
    expect(push(0.3, false)).toBe(0);
    expect(push(0.3, true)).toBe(0);
    expect(push(5, false)).toBeGreaterThan(0);
  });

  it('a blow that breaks a stone slab lands its physical share as it is, whatever the elements do to theirs', () => {
    const land = (frozen: boolean) => {
      const { w, d } = pit(ARCH.swarmer, 30);
      d.queue('shield', 'earth').cast(BTN.self, 1, 20);
      const slab = w.seats.wardMax[0] / STRUCT.slabs;
      if (frozen) w.bodies.frozen[0] = 60; // Earth shatters a frozen body: the elements' share, never the weapon's
      const els = new Uint8Array(N_EL); els[EL.earth - 1] = 1;
      // noDamage: the payload's own damage is cut, its physical blow isn't
      const o: HitOpts = { scale: 1, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0, noDamage: true, blow: { dmg: slab * 3, met: false } };
      const hp = w.bodies.hp[0], dealt = applyHit(w, 0, els, 0, o);
      expect(o.blow!.met).toBe(true);
      expect(hp - w.bodies.hp[0]).toBeCloseTo(dealt);
      return dealt;
    };
    const plain = land(false);
    expect(plain).toBeGreaterThan(0);
    expect(land(true)).toBeCloseTo(plain);
  });

  it('a goblin walks up and bites, after a visible wind-up', () => {
    const { w, d, e } = pit(ARCH.swarmer, 5);
    let sawWindup = false;
    for (let t = 0; t < 240; t++) { d.tick(); if (w.bodies.ai[e] === AI.windup) sawWindup = true; }
    expect(sawWindup).toBe(true);
    expect(w.bodies.hp[0]).toBeLessThan(100);
  });

  it('a flamethrower kills goblins', () => {
    const { w, d, e } = pit(ARCH.swarmer, 3);
    d.aimAt(3, 0).queue('fire', 'fire').cast(BTN.force, 200, 60);
    expect(w.bodies.kind[e]).toBe(KIND.none);
  });

  it("the shieldbearer's guard stops most of a beam from the front, and none of a nova", () => {
    const full = ARCHETYPES[ARCH.shieldbearer].hp, lost = (face: number) => {
      const a = pit(ARCH.shieldbearer, 4);
      a.w.bodies.face[a.e] = face;
      const o: HitOpts = { scale: 1, heal: false, scald: false, freeze: false, spell: true, source: 0, dirX: 1, dirY: 0, push: 0, frontal: true }, els = new Uint8Array(N_EL);
      els[EL.arcane - 1] = 1;
      applyHit(a.w, a.e, els, 0, o);
      return full - a.w.bodies.hp[a.e];
    };
    expect(lost(0)).toBeGreaterThan(0);
    expect(lost(0.5)).toBeCloseTo(lost(0) * JOBS.guardLeaks);
    const b = pit(ARCH.shieldbearer, 2);
    b.w.bodies.face[b.e] = 0.5;
    b.d.queue('arcane').ring(2, 20);
    expect(b.w.bodies.hp[b.e]).toBeLessThan(ARCHETYPES[ARCH.shieldbearer].hp);
  });

  it('a wizard alone wears a shieldbearer\'s guard down from the front: he goes over, open, and it starts afresh', () => {
    const { w, d, e } = pit(ARCH.shieldbearer, 5), b = w.bodies;
    b.face[e] = 0.5; b.hp[0] = b.maxHp[0] = 5000;
    d.aimAt(5, 0).queue('fire', 'fire', 'fire', 'fire');
    let k = 0;
    for (; k < 600 && !b.down[e]; k++) { d.aimAt(b.x[e], b.y[e]).tick({ buttons: k % 130 < 90 ? BTN.force : 0 }); if (k % 130 === 129) { w.seats.runes.fill(4); d.queue('fire', 'fire', 'fire', 'fire'); } }
    expect(b.down[e]).toBeGreaterThan(0);
    expect(guardUp(w, e)).toBe(false);
    expect(b.grabHp[e]).toBe(0);
    expect(b.hp[e]).toBeGreaterThan(0);
  });

  it('fire does nothing to an imp, and getting wet hurts it', () => {
    const a = pit(ARCH.imp, 3);
    a.d.aimAt(3, 0).queue('fire').cast(BTN.force, 30, 0);
    expect(a.w.bodies.hp[a.e]).toBe(ARCHETYPES[ARCH.imp].hp);
    expect(a.w.bodies.burn[a.e]).toBe(0);
    const b = pit(ARCH.imp, 3);
    b.d.aimAt(3, 0).queue('water').cast(BTN.force, 20, 0);
    expect(b.w.bodies.hp[b.e]).toBeLessThanOrEqual(ARCHETYPES[ARCH.imp].hp - 14);
  });

  it('the brute locks a slam on your spot; walking out of the circle dodges it', () => {
    const { w, d, e } = pit(ARCH.brute, 3);
    for (let t = 0; t < 120 && w.bodies.ai[e] !== AI.windup; t++) d.tick();
    expect(w.bodies.ai[e]).toBe(AI.windup);
    d.tick({ moveX: -127 }, 70); // run while it winds up (1.1 s)
    expect(w.bodies.hp[0]).toBe(100);
  });

  it('its circle stays till the shockwave has crossed it, so no hit lands on ground already clear', () => {
    const { w, d, e } = pit(ARCH.brute, 3);
    for (let t = 0; t < 120 && w.bodies.ai[e] !== AI.windup; t++) d.tick();
    expect(slamRolling(w, e)).toBe(-1); // (the wind-up draws its own)
    let shown = 0, hit = 0;
    for (let t = 0; t < 120 && !hit; t++) {
      const k = slamRolling(w, e), hp = w.bodies.hp[0];
      d.tick();
      if (w.bodies.hp[0] < hp) { hit = 1; expect(Math.max(k, slamRolling(w, e))).toBeGreaterThanOrEqual(0); }
      if (slamRolling(w, e) >= 0) shown++;
    }
    expect(hit).toBe(1);
    expect(shown).toBeGreaterThan(0);
  });

  it('a grabber holds you; enough damage breaks the hold', () => {
    const { w, d, e } = pit(ARCH.grabber, 4);
    for (let t = 0; t < 200 && w.bodies.heldBy[0] < 0; t++) d.tick();
    expect(w.bodies.heldBy[0]).toBe(e);
    d.aimAt(w.bodies.x[e], w.bodies.y[e]).queue('earth', 'earth').cast(BTN.force, 20, 10);
    expect(w.bodies.heldBy[0]).toBe(-1);
  });

  it.each([['shield'], ['shield', 'fire']] as Element[][])('a Blink out of a grabber\'s claws (%s) stays out: he lets go, and does not drag you back', (...runes) => {
    const { w, d, e } = pit(ARCH.grabber, 4), b = w.bodies;
    for (let t = 0; t < 200 && b.heldBy[0] < 0; t++) d.tick();
    expect(b.heldBy[0]).toBe(e);
    const at = [b.x[0] - 5, b.y[0]];
    d.aimAt(at[0], at[1]).queue(...runes).cast(BTN.force, 2, 0);
    expect(b.heldBy[0]).toBe(-1);
    for (let t = 0; t < 30; t++) d.tick();
    expect(b.holding[e]).toBe(-1);
    expect(b.ai[e]).toBe(AI.cooldown);
    expect(Math.hypot(b.x[0] - at[0], b.y[0] - at[1])).toBeLessThan(0.5);
  });

  it('the Spark guard\'s step back takes you out of a grabber\'s claws too', () => {
    const { w, d, e } = pit(ARCH.grabber, 8), b = w.bodies;
    d.queue('shield', 'lightning').cast(BTN.weapon, 1, 20);
    for (let t = 0; t < 300 && b.heldBy[0] < 0; t++) d.tick();
    expect(b.heldBy[0]).toBe(e);
    d.cast(BTN.weapon, 1, 0);
    expect(b.heldBy[0]).toBe(-1);
    for (let t = 0; t < 30; t++) d.tick();
    expect(b.holding[e]).toBe(-1);
  });

  it('Bulldoze (Sigil + Earth on yourself): a grabber who dashes at you falls over, and one who has you lets go', () => {
    const worn = pit(ARCH.grabber, 4), b = worn.w.bodies;
    const bull = (w: World): void => { w.seats.aura[0] = 6000; w.seats.auraBy[0] = 0; w.seats.auraEls[EL.earth - 1] = 1; };
    bull(worn.w);
    let fell = false;
    for (let t = 0; t < 300 && !fell; t++) { worn.d.tick(); fell = b.down[worn.e] > 0; expect(b.heldBy[0]).toBe(-1); }
    expect(fell).toBe(true);
    const { w, d, e } = pit(ARCH.grabber, 4);
    for (let t = 0; t < 200 && w.bodies.heldBy[0] < 0; t++) d.tick();
    expect(w.bodies.heldBy[0]).toBe(e);
    bull(w); d.tick();
    expect(w.bodies.heldBy[0]).toBe(-1);
  });

  it('Bulldoze: no Earth hit knocks you down, while a freeze and a stun still land', () => {
    const { w } = pit(ARCH.straw, 6), b = w.bodies, seen = { bare: 0, worn: 0, stun: 0 };
    const hits = (el: number): Uint8Array => { const c = new Uint8Array(N_EL); c[el - 1] = 3; return c; };
    const o = { scale: 2, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0, spell: true };
    for (const worn of [false, true]) {
      if (worn) { w.seats.aura[0] = 6000; w.seats.auraBy[0] = 0; w.seats.auraEls[EL.earth - 1] = 1; }
      for (let n = 0; n < 40; n++) {
        b.hp[0] = 1e6; b.down[0] = b.stun[0] = 0; applyHit(w, 0, hits(EL.earth), 0, o); if (b.down[0]) seen[worn ? 'worn' : 'bare']++;
        b.down[0] = 0; if (worn) { applyHit(w, 0, hits(EL.lightning), 0, o); if (b.stun[0]) seen.stun++; }
      }
    }
    expect(seen.bare).toBeGreaterThan(0);
    expect(seen.worn).toBe(0);
    expect(seen.stun).toBeGreaterThan(0);
    b.stun[0] = b.down[0] = 0; b.wet[0] = 600; b.chill[0] = 0.9;
    for (let n = 0; n < 10 && !b.frozen[0]; n++) { b.wet[0] = 600; applyHit(w, 0, hits(EL.cold), 0, o); }
    expect(b.frozen[0]).toBeGreaterThan(0);
  });

  it('a grabber who lost you does not free you from the one who has you now', () => {
    const { w, d, e } = pit(ARCH.grabber, 4), b = w.bodies;
    b.ai[e] = AI.grab; b.holding[e] = 0; b.grabHp[e] = b.hp[e]; b.heldBy[0] = e + 1;
    d.tick();
    expect(b.holding[e]).toBe(-1);
    expect(b.heldBy[0]).toBe(e + 1);
  });

  it('a grabber dragging you to the north or south edge throws you straight at it, not off to the side', () => {
    const { w, d, e } = pit(ARCH.grabber, 0, 5); // nearer the south edge (y = 8) than the east one
    const b = w.bodies, g = ARCHETYPES[ARCH.grabber].grab!;
    b.ai[e] = AI.grab; b.holding[e] = 0; b.heldBy[0] = e; b.grabHp[e] = b.hp[e];
    b.aiT[e] = Math.round(g.hold * 60) - 1; // the throw lands this tick
    d.tick();
    expect(b.heldBy[0]).toBe(-1);
    expect(b.ky[0]).toBeGreaterThan(0);
    expect(b.kx[0]).toBe(0);
  });

  it('enemies walk around a rock wall to reach you', () => {
    const { w, d, e } = pit(ARCH.swarmer, 6);
    d.aimAt(6, 0).queue('shield', 'earth').cast(BTN.area, 20, 20); // a stone arc between us
    expect(Array.from(w.walls.type).filter((t) => t === WALL.rock).length).toBeGreaterThan(0);
    for (let t = 0; t < 600 && w.bodies.hp[0] === 100; t++) d.tick();
    expect(w.bodies.hp[0]).toBeLessThan(100);
    expect(w.bodies.kind[e]).toBe(KIND.enemy);
  });

  it('walled in completely, you are not safe: enemies break through the rock', () => {
    const { w, d, e } = pit(ARCH.swarmer, 6);
    d.aimAt(6, 0).queue('shield', 'earth').onMe(BTN.area, 1, 20); // a closed stone ring around you: Place on yourself
    const ring = () => Array.from(w.walls.type).filter((t) => t === WALL.rock).length;
    expect(ring()).toBe(STRUCT.ringSegs);
    const x0 = w.bodies.x[e], hp0 = Array.from(w.walls.hp).reduce((a, b) => a + b, 0);
    d.tick({}, 60 * 10);
    expect(w.bodies.x[e]).toBeLessThan(x0 - 1); // it came to the wall instead of standing still
    expect(Array.from(w.walls.hp).reduce((a, b) => a + b, 0)).toBeLessThan(hp0 - 20); // and is breaking it
  });
});

/** Waves on the Sanctum's open floor (no dummies), wave 1's lull first. */
const waves = (seed: number, players: number): World => { const w = createWorld(seed, players, { room: 'sanctum', dummies: false }); devWavesFromStart(w); return w; };

describe('the wave director', () => {
  it('opens portals in the lull, sends the wave, and moves on when it is cleared', () => {
    const w = waves(1, 1);
    const d = new Driver(w);
    expect(w.enc.state[0]).toBe(PHASE_ENC.lull);
    d.tick({}, 2);
    expect(w.enc.total[0]).toBe(6); // wave 1: six goblins
    d.tick({}, 8 * 60);
    expect(w.enc.state[0]).toBe(PHASE_ENC.wave);
    d.tick({}, 60 * 4);
    const enemies = Array.from(w.bodies.kind).filter((k) => k === KIND.enemy).length;
    expect(enemies).toBeGreaterThan(0);
    // Clear them by hand.
    for (let i = 4; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.hp[i] = 0;
    d.tick({}, 3);
    expect(w.enc.state[0]).toBe(PHASE_ENC.breather);
    expect(w.enc.state[1]).toBe(2);
  });

  it('a downed wizard is out until the wave ends, then gets back up', () => {
    const w = waves(1, 2);
    const d = new Driver(w);
    d.tick({}, 8 * 60 + 5);
    w.bodies.hp[1] = -5;
    d.tick({}, 2);
    expect(w.bodies.downed[1]).toBe(1);
    for (let i = 4; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.hp[i] = 0;
    w.enc.left.fill(0);
    d.tick({}, 5);
    expect(w.bodies.downed[1]).toBe(0);
    expect(w.bodies.hp[1]).toBeGreaterThan(0);
  });

  it('a wave run is deterministic', () => {
    const run = () => { const w = waves(9, 2); const d = new Driver(w).aimAt(5, 3); d.queue('fire'); d.tick({ buttons: BTN.force }, 60 * 20); return hashWorld(w); };
    expect(run()).toBe(run());
  });
});
