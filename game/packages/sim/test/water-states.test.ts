import { describe, expect, it } from 'vitest';
import { ARCH, EL, EV, N_EL, NO_INPUT, SURF, SURFACE, WARD, ZONE, createWorld, lostInSteam, spawnEnemy, steamAbout, step, type World } from '../src';
import { applyHit } from '../src/hit';
import { compile, WALL } from '../src/compile';
import { payloadOf } from '../src/payload';
import { floorDisc } from '../src/surfaces';
import { coolSteam, spawnZone } from '../src/zones';
import { damageWall } from '../src/walls';

/** Water's states (code/2026-12-21-water-states): Ice's impact is matter, steam hides from aims, states change across casts. */
const room = (): World => {
  const w = createWorld(1, 1, { dummies: false });
  w.bodies.x[0] = 0; w.bodies.y[0] = 0;
  return w;
};
const idle = (w: World, n: number) => { for (let k = 0; k < n; k++) step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); };
const els = (...ids: number[]) => { const c = new Uint8Array(N_EL); for (const id of ids) c[id - 1]++; return c; };
const hitOf = (w: World, t: number, c: Uint8Array) => { const hp = w.bodies.hp[t], ch = w.bodies.chill[t]; applyHit(w, t, c, 0, { scale: 1, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0 }); return [hp - w.bodies.hp[t], w.bodies.chill[t] - ch]; };
const wardWith = (w: World, ...ids: number[]) => { const s = w.seats; s.ward[0] = WARD.ward; s.wardHp[0] = s.wardMax[0] = 1e6; s.wardBy[0] = -1; for (const id of ids) s.wardEls[id - 1] = 2; };
const steamCloud = (w: World, x: number, y: number, r: number) => spawnZone(w, ZONE.steam, 0, payloadOf(compile(['water', 'fire'], 'place')), x, y, r, 600, 0);

describe('Ice is matter', () => {
  it('a Cold ward refuses the chill of an ice hit and takes the impact in full', () => {
    const a = room(), b = room();
    wardWith(b, EL.shield, EL.cold);
    const [dmgA, chillA] = hitOf(a, 0, els(EL.ice));
    const [dmgB, chillB] = hitOf(b, 0, els(EL.ice));
    expect(dmgB).toBeCloseTo(dmgA, 6);
    expect(chillB).toBeLessThan(chillA);
    // the same ward still halves Cold's damage
    const [cA] = hitOf(room(), 0, els(EL.cold)), [cB] = hitOf(b, 0, els(EL.cold));
    expect(cB).toBeLessThan(cA);
  });
  it('an Ice coat does meet an ice hit', () => {
    const a = room(), b = room();
    wardWith(b, EL.shield, EL.ice);
    expect(hitOf(b, 0, els(EL.ice))[0]).toBeLessThan(hitOf(a, 0, els(EL.ice))[0]);
  });
});

describe('Steam hides from anything that aims', () => {
  it('an enemy that never saw you in the cloud stands still; one that did walks to the last spot', () => {
    const w = room();
    const g = spawnEnemy(w, ARCH.swarmer, 9, 0);
    steamCloud(w, 0, 0, 2);
    idle(w, 120);
    expect(w.bodies.x[g]).toBeCloseTo(9, 3);
    expect(w.bodies.target[g]).toBe(-1);
    // it sees the wizard step out, then the wizard hides in a cloud further off
    w.bodies.x[0] = 6; w.bodies.y[0] = 0; idle(w, 5);
    expect(w.bodies.seenT[g]).toBe(0);
    steamCloud(w, -6, 0, 2); w.bodies.x[0] = -6; w.bodies.y[0] = 0;
    idle(w, 40);
    expect(w.bodies.x[g]).toBeLessThan(9); // heading for the spot it last saw: about x = 6
    idle(w, 400);
    expect(Math.abs(w.bodies.x[g] - 6)).toBeLessThan(2); // it stops at the spot, not at the wizard
  });
  it('an enemy that has lost you says so: standing blind, or walking to the last spot, not once it sees you', () => {
    const w = room(), g = spawnEnemy(w, ARCH.swarmer, 9, 0);
    idle(w, 5);
    expect([steamAbout(w), lostInSteam(w, g)]).toEqual([false, false]);
    steamCloud(w, 0, 0, 2);
    idle(w, 5);
    expect([steamAbout(w), lostInSteam(w, g), w.bodies.target[g]]).toEqual([true, true, 0]); // it saw you, and makes for the spot
    w.bodies.seenT[g] = -1;
    idle(w, 5);
    expect([lostInSteam(w, g), w.bodies.target[g]]).toEqual([true, -1]);
    // not while it can't act, is dead, or is held at a spot by the mode: it isn't looking for anyone
    w.bodies.frozen[g] = 60; expect(lostInSteam(w, g)).toBe(false); w.bodies.frozen[g] = 0;
    const hp = w.bodies.hp[g]; w.bodies.hp[g] = 0; expect(lostInSteam(w, g)).toBe(false); w.bodies.hp[g] = hp;
    const mode = w.mode;
    w.mode = { ...mode, enemies: { ...mode.enemies, restAt: () => [9, 0] } }; expect(lostInSteam(w, g)).toBe(false); w.mode = mode;
    expect(lostInSteam(w, g)).toBe(true);
    w.bodies.x[0] = 5; idle(w, 5);
    expect(lostInSteam(w, g)).toBe(false);
  });
  it('the wearer of the Steam veil is hidden from enemies outside the aura, not from those inside', () => {
    const w = room();
    w.seats.aura[0] = 600; w.seats.auraEls[EL.water - 1] = 1; w.seats.auraEls[EL.fire - 1] = 1;
    const far = spawnEnemy(w, ARCH.swarmer, 8, 0), near = spawnEnemy(w, ARCH.swarmer, 1.5, 0);
    idle(w, 3);
    expect(w.bodies.target[far]).toBe(-1);
    expect(w.bodies.target[near]).toBe(0);
  });
  it('the veil scalds instead of soaking', () => {
    const w = room();
    w.seats.active[0] = 1; w.seats.aura[0] = 600; w.seats.auraEls[EL.water - 1] = 1; w.seats.auraEls[EL.fire - 1] = 1;
    const g = spawnEnemy(w, ARCH.swarmer, 1.5, 0);
    const hp = w.bodies.hp[g];
    idle(w, 70);
    expect(w.bodies.hp[g]).toBeLessThan(hp);
    expect(w.bodies.wet[g]).toBe(0);
  });
});

describe('Water changes state across casts', () => {
  it('fire on an ice floor leaves a puddle, fire on the puddle makes a steam cloud', () => {
    const w = room();
    floorDisc(w, 5, 5, 1, EL.cold); floorDisc(w, 5, 5, 1, EL.water);
    floorDisc(w, 5, 5, 1, EL.cold);
    expect(w.surf.kind.some((k) => k === SURF.ice)).toBe(true);
    floorDisc(w, 5, 5, 1, EL.fire);
    expect(w.surf.kind.some((k) => k === SURF.water)).toBe(true);
    expect(w.zones.type.some((t) => t === ZONE.steam)).toBe(false);
    floorDisc(w, 5, 5, 1, EL.fire);
    expect(w.zones.type.filter((t) => t === ZONE.steam).length).toBe(1);
    const boil = () => w.events.filter((e) => e.kind === 'burst' && e.ev === EV.boil);
    expect(boil().length).toBe(1); // the view hears of it once, with the water that went
    const { x2 = 0, y2 = 0, r2 = 0 } = boil()[0];
    expect(Math.hypot(x2 - 5, y2 - 5)).toBeLessThan(0.5); // within a cell
    expect(Math.abs(r2 - 1)).toBeLessThan(0.4);
    floorDisc(w, 5, 5, 1, EL.water); floorDisc(w, 5, 5, 1, EL.fire); // boiling again keeps the one cloud
    expect(boil().length).toBe(1);
    expect(w.zones.type.filter((t) => t === ZONE.steam).length).toBe(1);
  });
  it('fire on an ice wall leaves a puddle', () => {
    const w = room();
    w.walls.type[0] = WALL.ice; w.walls.x1[0] = 4; w.walls.y1[0] = 4; w.walls.x2[0] = 6; w.walls.y2[0] = 4; w.walls.hp[0] = w.walls.maxHp[0] = 70; w.walls.owner[0] = 0;
    damageWall(w, 0, 1, 1, 5, 4);
    expect(w.surf.kind.some((k) => k === SURF.water)).toBe(true);
  });
  it('cold through steam makes a drizzle', () => {
    const w = room();
    const k = steamCloud(w, 3, 3, 2);
    coolSteam(w, 8, 8, 0.5);
    expect(w.zones.type[k]).toBe(ZONE.steam); // cold elsewhere changes nothing
    coolSteam(w, 3, 3, 0.5);
    expect(w.zones.type[k]).toBe(ZONE.rain);
    expect(w.zones.life[k]).toBe(Math.round(SURFACE.drizzleLife * 60));
  });
});
