/** What counts as a quiet stretch, and when a returning player stands where they had walked. why: design/2026-12-28-dropped-in-a-quiet-stretch */
import { describe, expect, it } from 'vitest';
import { ARCH, MAX_SEATS, NO_INPUT, PHASE_ENC, QUIET, T, applyCheat, cheatInput, createWorld, gateShut, keepsGround, mainGateAt, quiet, spawnEnemy, step, type World } from '../src';
import { onFoot } from '../src/nav';
import { comeBack } from '../src/quiet';

const court = (room: 'sanctum' | 'opening' = 'sanctum'): World => createWorld(3, 2, { room });
const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
/** Seat 1's page asks for the place (dx, dy) from where its wizard was left. Says whether they stand there. */
function back(w: World, dx: number, dy: number): boolean {
  const b = w.bodies, x = b.x[1] + dx, y = b.y[1] + dy;
  const ins = still.slice();
  ins[1] = cheatInput(w, 1, NO_INPUT, { do: 'back', who: 1, x, y });
  step(w, ins);
  return Math.hypot(b.x[1] - x, b.y[1] - y) < 0.1;
}

describe('a quiet stretch', () => {
  it('is over with an enemy within 30 u of any wizard, a hit in the last 3 s, somebody down, or a wave under way', () => {
    const w = court(), b = w.bodies;
    expect(quiet(w)).toBe(true); // (practice dummies fight nobody)
    const foe = spawnEnemy(w, ARCH.swarmer, b.x[1] + QUIET.near - 1, b.y[1]);
    expect(quiet(w)).toBe(false);
    b.x[foe] = b.x[1] + QUIET.near + 1; b.x[0] = b.x[1] - 1;
    expect(quiet(w)).toBe(true);
    w.clock[0] = T(10); b.lastHit[0] = T(10) - T(QUIET.unhurt) + 1;
    expect(quiet(w)).toBe(false);
    b.lastHit[0] = T(10) - T(QUIET.unhurt);
    expect(quiet(w)).toBe(true);
    b.downed[1] = 1;
    expect(quiet(w)).toBe(false);
    b.downed[1] = 0;
    w.enc.state[0] = PHASE_ENC.wave;
    expect(quiet(w)).toBe(false);
  });

  it('is what every room starts as, but for one whose fight begins at once', () => {
    for (const room of ['opening', 'survive', 'sanctum'] as const) expect([room, quiet(createWorld(3, 1, { room }))]).toEqual([room, true]);
  });
});

describe('back after a drop', () => {
  it('stands where they had walked, seen by all as an event, and nothing else of theirs changes', () => {
    const w = court(), runes = [...w.seats.runes], hp = w.bodies.hp[1];
    expect(keepsGround(w, 1)).toBe(true);
    expect(back(w, 4, 0)).toBe(true);
    expect(w.events.filter((e) => e.kind === 'blink').map((e) => e.who)).toEqual([1]);
    expect([[...w.seats.runes], w.bodies.hp[1]]).toEqual([runes, hp]);
  });

  it('stays where they were left with an enemy near either place, while held or down, or with no way on foot', () => {
    let w = court();
    spawnEnemy(w, ARCH.swarmer, w.bodies.x[1] + QUIET.near + 2, w.bodies.y[1]);
    expect(quiet(w)).toBe(true);
    expect(back(w, 4, 0)).toBe(false); // near the place they had walked to only
    w = court(); w.bodies.down[1] = 30;
    expect(keepsGround(w, 1)).toBe(false);
    expect(back(w, 4, 0)).toBe(false);
    w = court();
    expect(back(w, w.dims.w, 0)).toBe(false);
  });

  it('a cheat of nobody\'s, or for a place a step away, moves nobody', () => {
    const w = court(), x = w.bodies.x[1];
    expect(applyCheat(w, { do: 'back', x: x + 4, y: 0 })).toBe(false);
    expect(applyCheat(w, { do: 'back', who: 1, x: x + 1, y: w.bodies.y[1] })).toBe(false);
    expect(w.bodies.x[1]).toBe(x);
  });

  it('beside somebody who stands there by now', () => {
    const w = court(), b = w.bodies;
    b.x[0] = b.x[1] + 5; b.y[0] = b.y[1];
    expect(back(w, 5, 0)).toBe(false);
    expect(Math.hypot(b.x[1] - b.x[0], b.y[1] - b.y[0])).toBeLessThan(QUIET.beside * 1.5);
  });

  it('a wall across the only way stops it', () => {
    const w = court(), b = w.bodies, x = b.x[1], y = b.y[1];
    expect(onFoot(w, x, y, x + 4, y)).toBe(true);
    // a closed ring of rock round them
    const s = w.walls, r = 2.5;
    [[-r, -r, r, -r], [r, -r, r, r], [r, r, -r, r], [-r, r, -r, -r]].forEach(([ax, ay, bx, by], k) => { s.type[k] = 1; s.x1[k] = x + ax; s.y1[k] = y + ay; s.x2[k] = x + bx; s.y2[k] = y + by; });
    expect(onFoot(w, x, y, x + 5, y)).toBe(false);
  });

  it('not past the opening\'s main gate while it is shut, whose leaves are no wall', async () => {
    const w = court('opening'), b = w.bodies, m = mainGateAt(w.def);
    // (there is a long way round by the north, which counts like any other: closed here)
    w.walls.type[0] = 1; w.walls.x1[0] = w.walls.x2[0] = m[0]; w.walls.y1[0] = -w.dims.h / 2; w.walls.y2[0] = 10;
    const put = () => { for (const s of [0, 1]) { b.x[s] = m[0] + 4; b.y[s] = m[1] + s * 1.2; } };
    put(); gateShut(w);
    expect([quiet(w), keepsGround(w, 1)]).toEqual([true, true]);
    const other = b.x[1] - 12;
    expect(onFoot(w, b.x[1], b.y[1], other, b.y[1])).toBe(true); // (by the walls alone)
    expect(comeBack(w, 1, other, b.y[1])).toBe(false);
    put(); w.mainGate!.at.fill(1);
    expect(comeBack(w, 1, other, b.y[1])).toBe(true);
  });
});
