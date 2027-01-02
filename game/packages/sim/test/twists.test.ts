import { beforeAll, describe, expect, it } from 'vitest';
import { ARCH, CHALLENGES, EL, KIND, MAX_BODIES, MAX_SEATS, NO_INPUT, N_EL, PLACES, SPOT, T, TWIST, challengeNow, createWorld, hashWorld, loadRoom, restore, snapshot, step, stoneCharged, type World } from '../src';
import { GANG_1 } from '../src/challenges/gang-1';
import { FOE_ARCH } from '../src/challenge-sizes';
import { applyHit } from '../src/hit';
import { N, PIECES, keepsPost, mightShare } from '../src/twists';

const idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const run = (w: World, until: () => boolean, most = 20): boolean => { for (let n = 0; n < T(most); n++) { step(w, idle); if (until()) return true; } return false; };
const of = (w: World, arch: number): number[] => Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === arch && w.bodies.hp[i] > 0);
const spots = (w: World, kind: number): number => w.twist!.kind.filter((k) => k === kind).length;
/** The fight, with the wizard as sturdy as it takes. */
function begun(id: string): World {
  const w = createWorld(3, 1, { room: 'challenge', checkpoint: id });
  w.bodies.hp[0] = w.bodies.maxHp[0] = 1e6;
  return w;
}
const won = (w: World): boolean => w.enc.state[3] > 0;

describe('fights with a rule of their own', () => {
  beforeAll(async () => { await loadRoom('challenge'); });

  it('tell their rule, as those between walls and those where somebody sends for more, a mine and the highwaymen do, and no other fight has one', () => {
    const gang = new Set(GANG_1.fights.map((f) => f.id));
    for (const f of CHALLENGES) expect(gang.has(f.id) || !!f.twist || !!f.indoors || f.ready !== undefined || !!f.sends || !!f.mine, f.id).toBe(!!f.rule);
    expect(createWorld(1, 1, { room: 'challenge', checkpoint: 'two-stones' }).twist).toBeNull();
  });

  it('go on the same from a snapshot', () => {
    for (const f of CHALLENGES.filter((q) => q.twist)) {
      const w = createWorld(5, 1, { room: 'challenge', checkpoint: f.id });
      for (let n = 0; n < T(6); n++) step(w, idle);
      const at = snapshot(w);
      for (let n = 0; n < T(4); n++) step(w, idle);
      const then = hashWorld(w);
      restore(w, at);
      for (let n = 0; n < T(4); n++) step(w, idle);
      expect(hashWorld(w), f.id).toBe(then);
    }
  });

  it('a keg goes off on the goblins beside it when its bearer falls, and the others are as they were', () => {
    const w = begun('powder-runners'), b = w.bodies, keg = w.twist!.has.indexOf(1), near = of(w, ARCH.swarmer).filter((i) => i !== keg && !w.twist!.has[i]);
    step(w, idle);
    for (const i of near) { b.x[i] = b.x[keg] + 1; b.y[i] = b.y[keg]; }
    b.hp[keg] = 0;
    const hp = b.hp[near[0]];
    expect(run(w, () => b.hp[near[0]] < hp, 1)).toBe(true);
    expect(w.twist!.has[keg]).toBe(0);
  });

  it('the dead get up where they fell, and all drop with the last caller', () => {
    const w = begun('bone-callers'), b = w.bodies;
    step(w, idle);
    const dead = of(w, ARCH.skeleton); for (const i of dead) b.hp[i] = 0;
    expect(run(w, () => spots(w, SPOT.bones) === dead.length, 1)).toBe(true);
    expect(run(w, () => of(w, ARCH.skeleton).some((i) => b.down[i] > 0), 8)).toBe(true);
    for (const i of of(w, ARCH.necromancer)) b.hp[i] = 0;
    expect(run(w, () => !of(w, ARCH.skeleton).length, 1)).toBe(true);
  });

  it('a ring of might makes a wizard within it hit harder, and goes round its places', () => {
    const w = begun('the-ring-moves-on'), b = w.bodies, q = w.twist!, [x, y] = q.mid, foe = of(w, ARCH.swarmer)[0];
    b.x[0] = x; b.y[0] = y;
    expect([mightShare(w, foe, 0), mightShare(w, 0, 0), mightShare(w, 0, foe)]).toEqual([TWIST.might.harm, 1, 1]);
    b.x[0] = x + TWIST.might.near + 0.1;
    expect(mightShare(w, foe, 0)).toBe(1);
    // (through a shield too, where what leaks is hit for once more)
    const through = (at: number, face = 0.25): number => {
      const v = begun('the-ring-moves-on'), j = of(v, ARCH.shieldbearer)[0], els = new Uint8Array(N_EL); els[EL.earth - 1] = 1;
      v.bodies.x[0] = at; v.bodies.y[0] = y; v.bodies.face[j] = face;
      return applyHit(v, j, els, 0, { scale: 1, heal: false, scald: false, freeze: false, source: 0, dirX: 0, dirY: -1, push: 0, frontal: true });
    };
    expect(through(x + 9)).toBeLessThan(through(x + 9, 0.75));
    expect(through(x) / through(x + 9)).toBeCloseTo(TWIST.might.harm);
    b.x[0] = x + 9;
    const been = [[x, y]];
    for (let n = 0; n < T(40); n++) { step(w, idle); if (q.mid[0] !== been.at(-1)![0]) been.push([...q.mid]); }
    expect(been.length).toBe(4);
    expect(been[3]).toEqual([x, y]);
  });

  it('the stone is won by standing there, whoever is left', () => {
    const w = begun('hold-the-stone'), b = w.bodies, [x, y] = w.twist!.mid;
    b.x[0] = x + 20; for (let n = 0; n < T(2); n++) step(w, idle);
    const away = stoneCharged(w);
    expect(run(w, () => { b.x[0] = x + 1.5; b.y[0] = y + 1; return won(w); }, TWIST.stone.needs + 2)).toBe(true);
    expect(away).toBeLessThan(0.02);
    expect(of(w, ARCH.swarmer).length).toBe(0);
  });

  it('the hedge comes in until its shaman falls', () => {
    const w = begun('closing-hedge'), from = w.twist!.n[N.ring], standing = (): number => w.walls.type.filter((t, k) => t && k <= w.twist!.n[N.slot] && k > w.twist!.n[N.slot] - PIECES).length;
    expect(standing()).toBe(PIECES);
    expect(run(w, () => w.twist!.n[N.ring] < from, 4)).toBe(true);
    for (const i of of(w, ARCH.shaman)) w.bodies.hp[i] = 0;
    expect(run(w, () => standing() === 0, 1)).toBe(true);
  });

  it('the hedge holds against the blows of those inside it', () => {
    const w = begun('closing-hedge'), b = w.bodies, [x, y] = w.twist!.mid;
    b.hp[0] = b.maxHp[0] = 1e6;
    expect(run(w, () => b.kind.some((k, i) => k !== KIND.none && Math.hypot(b.x[i] - x, b.y[i] - y) > w.twist!.n[N.ring] / 100 + 0.5), 40)).toBe(false);
  });

  it('whoever falls leaves a rune, which the wizard has back by going there', () => {
    const w = begun('runes-on-the-ground'), b = w.bodies, r = w.seats.runes, q = w.twist!;
    step(w, idle); r[EL.fire - 1] = 0;
    const [i] = of(w, ARCH.swarmer); b.hp[i] = 0;
    expect(run(w, () => spots(w, SPOT.mote) === 1, 1)).toBe(true);
    const k = q.kind.indexOf(SPOT.mote);
    expect(q.what[k]).toBe(EL.fire);
    b.x[0] = q.x[k] + 1; b.y[0] = q.y[k];
    expect(run(w, () => !q.kind[k], 1)).toBe(true);
    expect(r[EL.fire - 1]).toBeGreaterThanOrEqual(1);
    expect(r.length).toBe(MAX_SEATS * N_EL);
  });

  it('a volley falls on its marks and nowhere else', () => {
    const w = begun('volleys'), b = w.bodies, q = w.twist!;
    for (const i of of(w, ARCH.swarmer)) b.hp[i] = 0;
    expect(run(w, () => spots(w, SPOT.mark) > 0, 4)).toBe(true);
    for (let k = 0; k < q.kind.length; k++) if (q.kind[k] === SPOT.mark) { q.x[k] = b.x[0] + 8; q.y[k] = b.y[0]; }
    const k = q.kind.indexOf(SPOT.mark);
    b.hp[0] = b.maxHp[0];
    expect(run(w, () => q.st[k] > T(TWIST.volleys.falls), 2)).toBe(true);
    const safe = b.hp[0];
    expect(run(w, () => q.kind[k] === SPOT.mark && q.st[k] < 5, 4)).toBe(true);
    q.x[k] = b.x[0]; q.y[k] = b.y[0];
    expect(run(w, () => b.hp[0] <= safe - TWIST.volleys.damage * 0.5, 2)).toBe(true);
  });

  it('who comes later where the fight follows the wizards begins out of their sight, wherever they have gone', () => {
    for (const f of CHALLENGES.filter((q) => q.roams && !q.push)) for (const [ox, oy] of [[0, 0], [14, 6], [-16, -8]]) {
      const w = begun(f.id), b = w.bodies, came = (): number[] => b.kind.reduce<number[]>((a, k, i) => (k === KIND.enemy ? [...a, i] : a), []);
      b.x[0] += ox; b.y[0] += oy; step(w, idle);
      const first = new Set(came());
      const more = f.sends, lots = more ? Array.from({ length: f.groups[0].who.filter(([who]) => who === more.while).length }, (_, k) => more.groups[k % more.groups.length].length) : [f.groups[1].who.length];
      if (more) for (const i of first) if (b.arch[i] !== FOE_ARCH[more.while]) b.hp[i] = 0; // (none come while many are about)
      const next = f.groups[1];
      if (!more && next.at === undefined) for (const i of [...first].slice(next.left ?? 0)) b.hp[i] = 0; // (they come once few are left)
      w.enc.state[2] = T(more ? more.every : next.at ?? 5) - 1; step(w, idle);
      const late = came().filter((i) => !first.has(i));
      expect(late.length, f.id).toBe(lots.reduce((a, n) => a + n, 0));
      for (const i of late) { const dx = Math.abs(b.x[i] - b.x[0]), dy = b.y[i] - b.y[0]; expect(dx > 21 || dy < -19 || dy > 11, `${f.id} from ${ox}, ${oy}: ${dx}, ${dy}`).toBe(true); }
    }
  });

  it('and so for two wizards far apart, and when the only one is down for the moment', () => {
    for (const [far, down] of [[50, false], [0, true]] as const) {
      const w = createWorld(3, far ? 2 : 1, { room: 'challenge', checkpoint: 'kegs-while-they-call' }), b = w.bodies;
      for (let s = 0; s < (far ? 2 : 1); s++) b.hp[s] = b.maxHp[s] = 1e6;
      if (far) b.x[1] = b.x[0] + far;
      if (down) { b.hp[0] = -5; b.downed[0] = 1; }
      step(w, idle); w.enc.state[2] = T(8) - 1; step(w, idle);
      const kegs = [...w.twist!.has.keys()].filter((i) => w.twist!.has[i]);
      expect(kegs.length).toBe(2);
      for (const i of kegs) for (let s = 0; s < (far ? 2 : 1); s++) expect(Math.abs(b.x[i] - b.x[s])).toBeGreaterThan(21);
    }
  });

  it('a shaman outside his hedge stays there with his guards until a wizard is near, and with him down nobody more comes', () => {
    const start = () => { const w = createWorld(3, 1, { room: 'challenge', checkpoint: 'sung-from-outside' }), b = w.bodies; b.hp[0] = b.maxHp[0] = 1e6; step(w, idle); return w; };
    const w = start(), b = w.bodies, mid = w.twist!.mid, from = (i: number) => Math.hypot(b.x[i] - mid[0], b.y[i] - mid[1]);
    const out = Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => b.kind[i] === KIND.enemy && from(i) > TWIST.hedge.from + 1), shaman = out.find((i) => b.arch[i] === ARCH.shaman)!, at = out.map((i) => [b.x[i], b.y[i]]);
    expect(out.length).toBe(4);
    for (let t = 0; t < T(11); t++) step(w, idle);
    out.forEach((i, k) => expect(Math.hypot(b.x[i] - at[k][0], b.y[i] - at[k][1])).toBeLessThan(0.5));
    // (those of the second group crawled out of the thorns, inside them)
    expect(b.kind.filter((k, i) => k === KIND.enemy && b.hp[i] > 0 && !out.includes(i) && from(i) < TWIST.hedge.from).length).toBeGreaterThan(6);
    b.x[0] = b.x[shaman]; b.y[0] = b.y[shaman] + 6;
    for (let t = 0; t < T(1); t++) step(w, idle);
    expect(out.every((i) => !keepsPost(w, i))).toBe(true);
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy) b.hp[i] = 0;
    for (let t = 0; t < T(3) && !challengeNow(w)!.over; t++) step(w, idle);
    expect(challengeNow(w)!.over).toBe('won');
    // (with him and his guards roused and left standing, the thorns still wither once nobody is left in them)
    const v = start(), c = v.bodies; c.y[0] = v.twist!.mid[1] - 10.5; step(v, idle); c.y[0] = v.twist!.mid[1];
    expect(out.every((i) => !keepsPost(v, i))).toBe(true);
    for (let t = 0; t < T(100); t++) { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (c.kind[i] === KIND.enemy && !out.includes(i)) c.hp[i] = 0; step(v, idle); }
    expect(v.twist!.n[N.open]).toBe(1);
  });

  it('along a push runes come back slowly but for a light, the guards of one stay with it, and groups come ahead as you get on', () => {
    const w = begun('light-to-light'), b = w.bodies, f = CHALLENGES.find((q) => q.id === 'light-to-light')!, r = w.seats.runes, [px, py] = PLACES[f.place], push = f.push!;
    const foes = (): number => b.kind.reduce((n, k) => n + +(k === KIND.enemy), 0), gains = (): number => { r.fill(0, 0, N_EL); const t = T(1); for (let n = 0; n < t; n++) step(w, idle); return r.slice(0, N_EL).reduce((a, c) => a + c, 0); };
    step(w, idle);
    const first = foes(), posts = Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => keepsPost(w, i)), at = posts.map((i) => [b.x[i], b.y[i]]), slow = gains();
    expect(first).toBe(f.groups[0].who.length); expect(posts.length).toBeGreaterThan(10);
    const [lx, ly] = push.lights[0]; b.x[0] = px + lx; b.y[0] = py + ly; step(w, idle);
    expect(w.twist!.lit[0]).toBeGreaterThan(0);
    expect(gains()).toBeGreaterThan(slow * 2);
    posts.forEach((i, k) => expect(Math.hypot(b.x[i] - at[k][0], b.y[i] - at[k][1])).toBeLessThan(0.5));
    const before = foes(); b.x[0] = px + f.groups[1].past! + 1; step(w, idle);
    expect(foes()).toBeGreaterThanOrEqual(before + f.groups[1].who.length);
    w.twist!.glow[0] = 2; w.twist!.lit[0] = 99; b.x[0] = px + push.lights[1][0]; b.y[0] = py + push.lights[1][1]; const lie = (): number => spots(w, SPOT.light), n = lie(); step(w, idle); expect(lie()).toBe(n);
    w.twist!.lit[0] = 0; step(w, idle); expect(lie()).toBe(n - 1);
    const stay = (): void => { b.x[0] = px + push.stone[0]; b.y[0] = py + push.stone[1] + 2; b.hp[0] = 1e6; };
    stay(); expect(run(w, () => { stay(); return challengeNow(w)!.over === 'won'; }, f.stone!.needs + 1)).toBe(true);
  });

  it('kegs are sent for as long as a necromancer stands, one for each', () => {
    const w = begun('kegs-while-they-call'), b = w.bodies, kegs = (): number => w.twist!.has.reduce((n, k) => n + k, 0);
    const clear = (): void => { for (const i of of(w, ARCH.swarmer)) { w.twist!.has[i] = 0; b.hp[i] = 0; } };
    w.enc.state[1] |= 6 << 8; // (both later groups have come)
    step(w, idle); expect(kegs()).toBe(0);
    expect(run(w, () => kegs() > 0, 14)).toBe(true); expect(kegs()).toBe(2);
    clear(); b.hp[of(w, ARCH.necromancer)[0]] = 0;
    expect(run(w, () => kegs() > 0, 14)).toBe(true); expect(kegs()).toBe(1);
    clear(); for (const i of of(w, ARCH.necromancer)) b.hp[i] = 0;
    expect(run(w, () => won(w), 2)).toBe(true);
  });

  it('a stone takes as long and gives as much as its fight says', () => {
    const at = (id: string): [number, number] => { const w = begun(id), q = w.twist!; step(w, idle); w.bodies.x[0] = q.mid[0] + 1.5; w.bodies.y[0] = q.mid[1] + 1; return [w.twist!.n[N.needs] / T(1), w.mode.regen!(w, 0)!]; };
    const [s, usual] = at('hold-the-stone'), [long, rich] = at('the-long-stone'), [bare, plain] = at('the-bare-stone');
    expect([s, long, bare]).toEqual([TWIST.stone.needs, 60, 45]);
    expect(rich).toBeCloseTo(usual); expect(plain).toBeCloseTo(usual / TWIST.stone.runes);
  });
});
