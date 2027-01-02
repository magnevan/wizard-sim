/**
 * The quiet land itself: now and then one thing out in it is heard, and then it is still again. A bird over a meadow, a woodpecker
 * among trees, an owl once it is dark. Never a bed of sound under everything. Pure: the sim's state, and the ground the picture
 * shows. why: design/2026-12-26-the-land-is-heard
 */
import { HOUR, KIND, MAX_SEATS, dayHour, type World } from '@wizard-sim/sim';
import type { Underfoot } from '../world/kit-ground';
import { composeLand, type LandSound } from './recipes';
import type { Beat } from './set-pieces';
import type { Rand } from './variation';

export const LAND = {
  /** s from one to the next. */
  rest: [4, 11],
  /** s to the next try after one that found no place. */
  retry: 1,
  /** u from you that they sound. */
  off: [8, 14],
  /** The land holds its breath with an enemy this near, u, and this long after, s. */
  hush: 20, after: 6,
  /** s from one song of a bird in the picture to the next, and s the land then keeps still. */
  songs: 3.2, listens: 2.5,
  /** The hours that are night to a bird: before the first, from the last. */
  dark: [HOUR.sunrise - 0.4, HOUR.dusk - 0.4],
} as const;

/** A country with sounds of its own, over what its ground gives. */
export type Country = 'old wood' | 'pass';
/** Whose song each bird of the picture has. */
const SONGS: Partial<Record<string, LandSound>> = { robin: 'robinSong', tit: 'titSong', finch: 'finchSong' };
/** What may be heard, and how often against the others. */
const HEARD: Record<'meadow' | 'wood' | 'old' | 'snow' | 'night' | 'oldNight' | 'pass', readonly (readonly [LandSound, number])[]> = {
  meadow: [['songbird', 6], ['insect', 2], ['leaves', 1]],
  wood: [['songbird', 3], ['leaves', 3], ['woodpecker', 2], ['pigeon', 1.5], ['bough', 1.5], ['jay', 1]],
  old: [['oldTrunk', 3], ['oldDrop', 4], ['woodpecker', 1], ['pigeon', 2], ['oldSmall', 1.5], ['leaves', 1]],
  snow: [['bough', 2], ['jay', 1], ['songbird', 1]],
  night: [['cricket', 4], ['owl', 3], ['leaves', 2], ['fox', 0.5]],
  pass: [['passStone', 5], ['passGust', 3], ['passBird', 1.5]],
  oldNight: [['oldTrunk', 3], ['oldDrop', 3], ['oldBird', 3], ['oldSmall', 1.5]],
};

export class LandLife {
  private wait = 3;
  /** s since a bird in the picture sang. */
  private sung: number = LAND.songs;
  private last: LandSound | null = null;

  constructor(private rand: Rand) {}

  reset(): void { this.wait = 3; this.sung = LAND.songs; this.last = null; }

  /** After each shown step, `dt` s after the last one. `me`: the seat it is heard by, or -1; `ground`: what lies at a place; `country`: whether it is in one with sounds of its own; `sings`: the bird in the picture that opens its bill now, if any. */
  step(w: World, dt: number, me: number, ground: ((x: number, y: number) => Underfoot) | null, country: ((x: number, y: number) => Country | undefined) | null = null, sings: (() => { x: number; y: number; kind: string } | null) | null = null): Beat[] {
    const bird = sings?.(); this.sung += dt;
    if (!w.trip || me < 0 || !ground) return [];
    const b = w.bodies, x = b.x[me], y = b.y[me];
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && Math.hypot(b.x[i] - x, b.y[i] - y) < LAND.hush) { this.wait = Math.max(this.wait, LAND.after); return []; }
    // (a bird you can see is heard from where it sits, one at a time)
    const song = bird && SONGS[bird.kind];
    if (song && this.sung >= LAND.songs) { this.sung = 0; this.wait = Math.max(this.wait, LAND.listens + this.between(LAND.rest)); this.last = 'songbird'; return [{ x: bird.x, y: bird.y, make: () => composeLand(song, this.rand) }]; }
    if ((this.wait -= dt) > 0) return [];
    this.wait = this.between(LAND.rest);
    const a = this.rand() * Math.PI * 2, d = this.between(LAND.off), at = { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d };
    const lies = ground(at.x, at.y), h = dayHour(w) ?? HOUR.gold, dark = h < LAND.dark[0] || h >= LAND.dark[1];
    // (nothing sings out on the water, a town's paving or past the edge of the land: soon another try, elsewhere)
    if (lies === 'water' || lies === 'stone' || lies === 'planks') { this.wait = LAND.retry; return []; }
    const where = country?.(at.x, at.y);
    const what = this.last = this.pick(HEARD[where === 'pass' ? 'pass' : where ? (dark ? 'oldNight' : 'old') : dark ? 'night' : lies === 'leaves' ? 'wood' : lies === 'snow' ? 'snow' : 'meadow']);
    return [{ ...at, make: () => composeLand(what, this.rand) }];
  }

  /** One of them by its share, never the kind that was heard last. */
  private pick(from: readonly (readonly [LandSound, number])[]): LandSound {
    const left = from.filter(([what]) => what !== this.last);
    let k = this.rand() * left.reduce((sum, [, n]) => sum + n, 0);
    for (const [what, n] of left) if ((k -= n) <= 0) return what;
    return left[left.length - 1][0];
  }

  private between([a, z]: readonly [number, number]): number { return a + (z - a) * this.rand(); }
}
