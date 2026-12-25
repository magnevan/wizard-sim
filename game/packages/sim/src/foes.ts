/**
 * The test room for the dead and the sun cult (?room=foes): the six of them in a row to look at, then the cult, then the
 * dead. In the row each keeps to its place until a wizard comes near or hurts it, and then fights to the end. The next stage comes when nobody is
 * left standing, and after the last it starts over. No encounter runs (enc.state[0] stays 0), so a wizard who falls gets
 * straight up.
 */
import { ARCH } from './archetypes';
import { T } from './config';
import { len } from './geom';
import type { Mode } from './mode';
import { spawnEnemy } from './spawn';
import { KIND, MAX_SEATS, alive, type World } from './world';

export const FOE_ROOM = {
  /** Where they face: towards the party's start. */
  face: 0.25,
  /** The row's y, and how near a wizard comes before one of them leaves it, u. */
  row: -7, wakes: 5,
  /** s from the last one down to the next stage. */
  rest: 3,
} as const;
/** The stages, in enc.state[1]; [2] counts the rest between them, [3] has a bit for each of the row who has woken. */
export const FOE_STAGE = { row: 1, cult: 2, dead: 3 } as const;

type Spot = readonly [arch: number, x: number, y: number];
const STAGES: Readonly<Record<number, readonly Spot[]>> = {
  [FOE_STAGE.row]: [ARCH.cultist, ARCH.cultBruiser, ARCH.cultPriest, ARCH.necromancer, ARCH.deadKnight, ARCH.skeleton].map((a, k) => [a, (k - 2.5) * 3, FOE_ROOM.row]),
  [FOE_STAGE.cult]: [[ARCH.cultPriest, 0, -12], [ARCH.cultBruiser, 0, -8], [ARCH.cultist, -4, -8], [ARCH.cultist, -2, -9], [ARCH.cultist, 2, -9], [ARCH.cultist, 4, -8]],
  [FOE_STAGE.dead]: [[ARCH.necromancer, 0, -12], [ARCH.deadKnight, 0, -8], [ARCH.skeleton, -5, -7], [ARCH.skeleton, -3.5, -8.5], [ARCH.skeleton, -2, -7], [ARCH.skeleton, 2, -7], [ARCH.skeleton, 3.5, -8.5], [ARCH.skeleton, 5, -7]],
};

/** Sets out stage `s`, over whatever stood there. */
export function startFoes(w: World, s: number): void {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.kind[i] = KIND.none;
  w.enc.state[1] = s; w.enc.state[2] = 0; w.enc.state[3] = 0;
  for (const [arch, x, y] of STAGES[s]) spawnEnemy(w, arch, x, y, { face: FOE_ROOM.face });
}

/** In the row, its own place for whoever hasn't woken. */
function inRow(w: World, i: number): [number, number] | undefined {
  if (w.enc.state[1] !== FOE_STAGE.row) return undefined;
  const k = STAGES[FOE_STAGE.row].findIndex((s) => s[0] === w.bodies.arch[i]);
  return k < 0 || w.enc.state[3] & (1 << k) ? undefined : [STAGES[FOE_STAGE.row][k][1], STAGES[FOE_STAGE.row][k][2]];
}

/** Wakes whoever of the row a wizard is near, or has hurt. */
function wakeRow(w: World): void {
  const b = w.bodies;
  STAGES[FOE_STAGE.row].forEach((spot, k) => {
    for (let i = MAX_SEATS; i < b.kind.length; i++) {
      if (b.kind[i] !== KIND.enemy || b.arch[i] !== spot[0]) continue;
      let near = b.hp[i] < b.maxHp[i];
      for (let s = 0; s < MAX_SEATS; s++) near ||= !!w.seats.active[s] && alive(w, s) && len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < FOE_ROOM.wakes;
      if (near) w.enc.state[3] |= 1 << k;
    }
  });
}

function tickFoes(w: World): void {
  const b = w.bodies, st = w.enc.state;
  if (st[1] === FOE_STAGE.row) wakeRow(w);
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) { st[2] = 0; return; }
  if (++st[2] >= T(FOE_ROOM.rest)) startFoes(w, (st[1] % FOE_STAGE.dead) + 1);
}

export const FOES_MODE: Mode = {
  id: 'foes',
  shaping: true,
  navRoom: true,
  setup: (w) => startFoes(w, FOE_STAGE.row),
  director: tickFoes,
  enemies: { restAt: inRow },
  checkpoints: [
    { id: 'row', name: 'All six in a row', apply: () => {} },
    { id: 'cult', name: 'The sun cult', apply: (w) => startFoes(w, FOE_STAGE.cult) },
    { id: 'dead', name: 'The dead', apply: (w) => startFoes(w, FOE_STAGE.dead) },
  ],
};
