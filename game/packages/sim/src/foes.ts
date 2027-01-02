/**
 * The test room for new enemies (?room=foes): the dead and the sun cult, all six in a row to look at, then the cult, then the
 * dead; from its `horn` checkpoint on, the goblins with a job (jobs.ts), each with a few others, then all together; and, from
 * `line` on, whole packs, each fought from the middle, in full health and with the runes a wizard has on the roads; and, from
 * `ahead` on, the same enemies standing differently. In the row each keeps to its place until a wizard comes near or hurts it, and then fights to the end. The next stage comes when nobody is
 * left standing, and after the last it starts over. No encounter runs (enc.state[0] stays 0), so a wizard who falls gets
 * straight up.
 */
import { ARCH, standsBy } from './archetypes';
import { clearHands } from './battery';
import { clearBoarThorns } from './boars';
import { giveElement } from './casters';
import { T } from './config';
import { EL, elementName } from './elements';
import { withEnemyMagic } from './enemy-magic';
import { len } from './geom';
import type { Mode } from './mode';
import { getUp } from './rally';
import { PODS } from './roots';
import { ROUTE } from './route';
import { spawnEnemy } from './spawn';
import { cosTurns, sinTurns } from './trig';
import { KIND, MAX_SEATS, alive, fillSeat, fullRunes, type World } from './world';

export const FOE_ROOM = {
  /** Where they face: towards the party's start. */
  face: 0.25,
  /** The row's y, and how near a wizard comes before one of them leaves it, u. */
  row: -7, wakes: 5,
  /** s from the last one down to the next stage. */
  rest: 3,
  /** Where the wizards stand as a pack comes, side by side: near enough for a bow, with room behind them, u. */
  stand: 4, apart: 1.6,
} as const;
/** The stages, in enc.state[1]; [2] counts the rest between them, [3] has a bit for each of the row who has woken. */
export const FOE_STAGE = { row: 1, cult: 2, dead: 3, horn: 4, wheel: 5, pots: 6, drum: 7, bolt: 8, band: 9, rider: 10, bees: 11, line: 12, camp: 13, mender: 14, chase: 15, pincer: 16, ahead: 17, round: 18, bunch: 19, apart: 20, swarm: 21, roots: 22, boars: 23, wallow: 24 } as const;
/** Whether stage `s` is a whole pack (why: explorations/2026-12-28-what-each-role-brings). */
const isPack = (s: number): boolean => s >= FOE_STAGE.line;
/** Whether the wizards of the foes room have the roads' runes (a whole pack is on), and not the room's plenty. */
export const roadRunes = (w: World): boolean => isPack(w.enc.state[1]);
/** The checkpoint id of the whole pack that is on in the foes room, if one is, and the ticks since its last enemy fell (0: some still stand). */
export function packOn(w: World): { id: string; name: string; won: number } | null {
  if (w.mode.id !== 'foes' || !isPack(w.enc.state[1])) return null;
  const id = Object.entries(FOE_STAGE).find(([, s]) => s === w.enc.state[1])![0];
  return { id, name: FOES_MODE.checkpoints!.find((c) => c.id === id)!.name, won: w.enc.state[2] };
}
/** The stage after each: the dead and the cult go round among themselves, the goblins with a job among themselves, and so do the packs, and those that show what it does where the same enemies stand, and what the furrow woke. */
const after = (s: number): number => (s === FOE_STAGE.wallow ? FOE_STAGE.roots : s === FOE_STAGE.swarm ? FOE_STAGE.ahead : s === FOE_STAGE.pincer ? FOE_STAGE.line : s === FOE_STAGE.dead ? FOE_STAGE.row : s === FOE_STAGE.bolt ? FOE_STAGE.rider : s === FOE_STAGE.bees ? FOE_STAGE.band : s === FOE_STAGE.band ? FOE_STAGE.horn : s + 1);

type Spot = readonly [arch: number, x: number, y: number, el?: number];
/** `n` ordinary goblins side by side, in front. */
const goblins = (n: number): Spot[] => Array.from({ length: n }, (_, k) => [ARCH.swarmer, (k - (n - 1) / 2) * 1.6, -6]);
/** `who` on an arc round the middle, the first of the wizards' places, `far` u off and `turn` of a full turn from one to the next. */
const ring = (who: readonly number[], far: number, turn: number): Spot[] => who.map((a, k) => { const at = (k - (who.length - 1) / 2) * turn; return [a, sinTurns(at) * far, FOE_ROOM.stand - cosTurns(at) * far]; });
const STAGES: Readonly<Record<number, readonly Spot[]>> = {
  [FOE_STAGE.row]: [ARCH.cultist, ARCH.cultBruiser, ARCH.cultPriest, ARCH.necromancer, ARCH.deadKnight, ARCH.skeleton].map((a, k) => [a, (k - 2.5) * 3, FOE_ROOM.row]),
  [FOE_STAGE.cult]: [[ARCH.cultPriest, 0, -12], [ARCH.cultBruiser, 0, -8], [ARCH.cultist, -4, -8], [ARCH.cultist, -2, -9], [ARCH.cultist, 2, -9], [ARCH.cultist, 4, -8]],
  [FOE_STAGE.dead]: [[ARCH.necromancer, 0, -12], [ARCH.deadKnight, 0, -8], [ARCH.skeleton, -5, -7], [ARCH.skeleton, -3.5, -8.5], [ARCH.skeleton, -2, -7], [ARCH.skeleton, 2, -7], [ARCH.skeleton, 3.5, -8.5], [ARCH.skeleton, 5, -7]],
  [FOE_STAGE.horn]: [[ARCH.wardrum, 0, -13], ...goblins(5)],
  [FOE_STAGE.wheel]: [[ARCH.wheeler, 0, -8], [ARCH.caster, -1, -11], [ARCH.caster, 1, -11], ...goblins(2)],
  [FOE_STAGE.pots]: [[ARCH.firepot, -4, -11], [ARCH.firepot, 4, -11], ...goblins(3)],
  [FOE_STAGE.drum]: [[ARCH.drummer, 0, -12], ...goblins(6)],
  [FOE_STAGE.bolt]: [[ARCH.boltcart, 0, -12], ...goblins(3)],
  [FOE_STAGE.rider]: [[ARCH.carrier, 0, -9], ...goblins(2)],
  [FOE_STAGE.bees]: [[ARCH.beekeeper, 0, -11], ...goblins(3)],
  // the packs. Those who hurt you, and those who buy them the time to
  [FOE_STAGE.line]: [[ARCH.caster, -4.5, -13], [ARCH.caster, -1.5, -13], [ARCH.caster, 1.5, -13], [ARCH.caster, 4.5, -13], [ARCH.wheeler, -2, -8], [ARCH.wheeler, 2, -8], [ARCH.swarmer, -5, -7], [ARCH.swarmer, 5, -7]],
  // one of nearly everything, as camps on the roads are: to hold the others against
  [FOE_STAGE.camp]: [[ARCH.shieldbearer, 0, -8], [ARCH.grabber, -3, -8], [ARCH.grabber, 3, -8], [ARCH.shaman, 0, -13], [ARCH.caster, 3, -13], ...goblins(3)],
  [FOE_STAGE.mender]: [[ARCH.brute, 0, -8], [ARCH.shaman, 0, -14, EL.life], [ARCH.caster, -4, -12], [ARCH.caster, 4, -12], ...goblins(2)],
  [FOE_STAGE.chase]: [[ARCH.drummer, 0, -13], [ARCH.grabber, -4, -8], [ARCH.grabber, 0, -9], [ARCH.grabber, 4, -8], ...goblins(4)],
  [FOE_STAGE.pincer]: [[ARCH.caster, -4.5, -12], [ARCH.caster, -1.5, -13], [ARCH.caster, 1.5, -13], [ARCH.caster, 4.5, -12], ...goblins(2), [ARCH.grabber, -3, 14], [ARCH.grabber, 3, 14]],
  // where they stand: the same ten from one side and from all round, the same six archers together and apart, and a crowd to drop at a stroke
  [FOE_STAGE.ahead]: [...ring([ARCH.caster, ARCH.caster, ARCH.caster, ARCH.caster], 12, 0.02), ...goblins(6)],
  [FOE_STAGE.round]: ring([ARCH.caster, ARCH.swarmer, ARCH.swarmer, ARCH.caster, ARCH.swarmer, ARCH.caster, ARCH.swarmer, ARCH.swarmer, ARCH.caster, ARCH.swarmer], 10, 0.1),
  [FOE_STAGE.bunch]: [-1, 0, 1].flatMap((x) => [[ARCH.caster, x, -7], [ARCH.caster, x, -8]] as Spot[]),
  [FOE_STAGE.apart]: ring(Array<number>(6).fill(ARCH.caster), 11, 0.065),
  [FOE_STAGE.swarm]: [-1, 1].flatMap((side) => Array.from({ length: 12 }, (_, k): Spot => [ARCH.swarmer, side * (10 + Math.floor(k / 4) * 1.3), FOE_ROOM.stand + ((k % 4) - 1.5) * 1.3])),
  // what the furrow woke
  [FOE_STAGE.roots]: [[ARCH.rootwalker, -4.5, -9], [ARCH.rootwalker, -1.5, -10], [ARCH.rootwalker, 1.5, -10], [ARCH.rootwalker, 4.5, -9]],
  [FOE_STAGE.boars]: [[ARCH.boar, -5, -8], [ARCH.boar, 0, -10], [ARCH.boar, 5, -8]],
  [FOE_STAGE.wallow]: [[ARCH.greatBoar, 0, -11], [ARCH.boar, -5, -8], [ARCH.boar, 5, -8], [ARCH.boar, 0, -7]],
  [FOE_STAGE.band]: [[ARCH.wheeler, 0, -8], [ARCH.boltcart, 0, -12], [ARCH.wardrum, -4, -13], [ARCH.drummer, 4, -13], [ARCH.firepot, 7, -11], ...goblins(4)],
};

/** Sets out stage `s`, over whatever stood there. */
export function startFoes(w: World, s: number): void {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.kind[i] = KIND.none;
  clearBoarThorns(w);
  w.enc.state[1] = s; w.enc.state[2] = 0; w.enc.state[3] = 0;
  for (const [arch, x, y, el] of STAGES[s]) {
    const i = spawnEnemy(w, arch, x, y, { face: y > 0 ? FOE_ROOM.face + 0.5 : FOE_ROOM.face, pods: PODS.each });
    if (el) giveElement(w, i, el);
  }
  if (isPack(s)) whole(w);
}

/** Every wizard back at the middle, up, with all their health and runes and nothing queued: so each pack begins alike. */
function whole(w: World): void {
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || w.bodies.kind[i] !== KIND.wizard) continue;
    getUp(w, i, 1);
    clearHands(w, i);
    fillSeat(w, i);
    w.bodies.x[i] = (i ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) : 0) * FOE_ROOM.apart; w.bodies.y[i] = FOE_ROOM.stand;
  }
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
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && !standsBy(b.arch[i])) { st[2] = 0; return; }
  if (++st[2] >= T(FOE_ROOM.rest)) startFoes(w, after(st[1]));
}

export const FOES_MODE: Mode = withEnemyMagic({
  id: 'foes',
  shaping: true,
  hunts: true,
  shades: true,
  navRoom: true,
  setup: (w) => startFoes(w, FOE_STAGE.row),
  director: tickFoes,
  /** (In a pack, what the roads give; elsewhere the room's plenty.) */
  runeMax: (w, _i, id) => (roadRunes(w) ? ROUTE[elementName(id) as keyof typeof ROUTE] : w.party?.pools[id - 1] ?? fullRunes(id)),
  enemies: { restAt: inRow },
  checkpoints: [
    { id: 'row', name: 'All six in a row', apply: () => {} },
    { id: 'cult', name: 'The sun cult', apply: (w) => startFoes(w, FOE_STAGE.cult) },
    { id: 'dead', name: 'The dead', apply: (w) => startFoes(w, FOE_STAGE.dead) },
    { id: 'horn', name: 'Goblins: the war drum', apply: (w) => startFoes(w, FOE_STAGE.horn) },
    { id: 'wheel', name: 'Goblins: the wheel bearer', apply: (w) => startFoes(w, FOE_STAGE.wheel) },
    { id: 'pots', name: 'Goblins: the fire pots', apply: (w) => startFoes(w, FOE_STAGE.pots) },
    { id: 'drum', name: 'Goblins: the drummer', apply: (w) => startFoes(w, FOE_STAGE.drum) },
    { id: 'bolt', name: 'Goblins: the bolt carrier', apply: (w) => startFoes(w, FOE_STAGE.bolt) },
    { id: 'rider', name: 'Goblins: the brute with a rider', apply: (w) => startFoes(w, FOE_STAGE.rider) },
    { id: 'bees', name: 'Goblins: the beekeeper', apply: (w) => startFoes(w, FOE_STAGE.bees) },
    { id: 'band', name: 'Goblins: all of them together', apply: (w) => startFoes(w, FOE_STAGE.band) },
    { id: 'line', name: 'A pack: archers behind wheels', apply: (w) => startFoes(w, FOE_STAGE.line) },
    { id: 'camp', name: 'A pack: a camp as on the roads', apply: (w) => startFoes(w, FOE_STAGE.camp) },
    { id: 'mender', name: 'A pack: the brute they keep on his feet', apply: (w) => startFoes(w, FOE_STAGE.mender) },
    { id: 'chase', name: 'A pack: the drummer and the grabbers', apply: (w) => startFoes(w, FOE_STAGE.chase) },
    { id: 'pincer', name: 'A pack: archers ahead, grabbers behind', apply: (w) => startFoes(w, FOE_STAGE.pincer) },
    { id: 'ahead', name: 'Ten enemies, all from one side', apply: (w) => startFoes(w, FOE_STAGE.ahead) },
    { id: 'round', name: 'The same ten, all round you', apply: (w) => startFoes(w, FOE_STAGE.round) },
    { id: 'bunch', name: 'Six archers, close together', apply: (w) => startFoes(w, FOE_STAGE.bunch) },
    { id: 'apart', name: 'The same six, spread out', apply: (w) => startFoes(w, FOE_STAGE.apart) },
    { id: 'swarm', name: 'Two dozen goblins, half from each side', apply: (w) => startFoes(w, FOE_STAGE.swarm) },
    { id: 'roots', name: 'Four rootwalkers with pods', apply: (w) => startFoes(w, FOE_STAGE.roots) },
    { id: 'boars', name: 'Three hedge boars', apply: (w) => startFoes(w, FOE_STAGE.boars) },
    { id: 'wallow', name: 'The big boar and three more', apply: (w) => startFoes(w, FOE_STAGE.wallow) },
  ],
});
