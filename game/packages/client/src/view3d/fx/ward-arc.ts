/**
 * What an elemental ward shows besides the plain gold skin: a half arc of light over the head in its elements' colours,
 * and for Life, which has no colour here and no skin when alone, a wizard drawn a little bigger.
 * why: design/2026-12-23-ward-arc-over-the-head
 */
import * as THREE from 'three';
import { EL, MAX_SEATS, N_EL, normalHp, wornGlass, type World } from '@wizard-sim/sim';
import { glassCoats } from './force-field';
import type { Batch, RGB } from './standins-batch';

/** By coat id (force-field.ts), then physical resistance; 0 is the plain ward's gold. */
export const dyes: RGB[] = [
  [1, 0.52, 0.04],
  [1, 0.12, 0.005],
  [0.42, 0.82, 1],
  [0.01, 0.47, 0.83],
  [0.49, 0.08, 1],
  [0.13, 0.92, 0.19],
  [1, 0.026, 0.37],
  [0.96, 0.69, 0.55],
  [0.61, 0.31, 0.12],
];
const LIFE = 5, FIRE = 1;
/** An arc of Fire alone: its share of the others' strength, and its colour, since on the opening's warm stone it is the loudest of them. In a mix Fire keeps its own. */
const FIRE_ALONE = 0.6, SOFT_FIRE: RGB = [1, 0.2, 0.02];
/** The same in the arc, but for a deeper Cold, since the glass's pale one is lost on pale stone, and a deeper Water, to tell it from Cold. */
const light = dyes.map((c, id): RGB => (id === 2 ? [0.25, 0.62, 1] : id === 3 ? [0, 0.28, 0.85] : c));

/** The coat ids whose colours stand over body i's head, the strongest first, all the wards they wear taken together; none for plain or Life wards. */
export function arcOf(w: World, i: number): number[] {
  if (i >= MAX_SEATS) return [];
  return coloursOf(wornGlass(w, i).els);
}

/** The wards of body i that show a glass skin, taken together: all but those of Life alone, which block nothing. why: design/2026-12-29-life-ward-without-the-skin */
export function skinOf(w: World, i: number): ReturnType<typeof wornGlass> {
  const all = wornGlass(w, i), { wardEls, wardHp } = w.seats;
  const bare = (k: number): boolean => {
    let life = false;
    for (let e = 1; e <= N_EL; e++) if (e !== EL.shield && wardEls[k * N_EL + e - 1]) { if (e !== EL.life) return false; life = true; }
    return life;
  };
  const ks = all.ks.filter((k) => !bare(k));
  if (ks.length === all.ks.length) return all;
  const els = new Uint8Array(N_EL);
  for (const k of ks) for (let e = 0; e < N_EL; e++) els[e] = Math.max(els[e], wardEls[k * N_EL + e]);
  return { ks, els, hp: ks.reduce((n, k) => n + wardHp[k], 0) };
}

/** The same for a ward of these runes, by element. */
export function coloursOf(els: Parameters<typeof glassCoats>[0]): number[] {
  return glassCoats(els, 0).filter((id, j) => j % 2 === 0 && id > 0 && id !== LIFE);
}

/** How much bigger than itself body i is drawn: a Life ward's extra health, one rune 9 %, never past 20 %. */
export function growthOf(w: World, i: number): number {
  const extra = i < MAX_SEATS && w.bodies.hp[i] > 0 ? w.seats.lifeHp[i] : 0;
  return extra > 0 ? 1 + 0.2 * (1 - Math.exp((-1.2 * extra) / Math.max(1, normalHp(w, i)))) : 1;
}

/** The colour at p (turns, any number) of a loop through the elements, each melting into the next. */
export function flow(ids: number[], p: number): RGB {
  const at = (((p % 1) + 1) % 1) * ids.length, n = Math.floor(at), e = Math.max(0, Math.min(1, (at - n - 0.1) / 0.8)), k = e * e * (3 - 2 * e);
  const a = light[ids[n % ids.length]], b = light[ids[(n + 1) % ids.length]];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

/** Its pieces, half its angle (rad), its radius and half width (u), and how high its middle sits (u). */
const N = 32, HALF = 1.2, RADIUS = 1.2, WIDTH = 0.15, MIDDLE = 1.55;
/** Across it: place (-1..1), the wide glow's strength there, the core's. */
const ACROSS = [[-1, 0, 0], [-0.3, 0.42, 0.95], [0, 0.5, 1], [0.3, 0.42, 0.95], [1, 0, 0]] as const;
const toEye = new THREE.Vector3();

/**
 * The arc over a wizard whose feet are at (x, g, z), facing the camera. `age` s since the ward went up (it opens from
 * the middle), `hold` how well its caster holds it (0..1), `hit` 0..1 as a blow lands on it, `grow` growthOf.
 */
export function arcOver(B: Batch, x: number, g: number, z: number, t: number, age: number, hold: number, hit: number, grow: number, ids: number[]): void {
  const R = B.right, U = B.up, open = 1 - (1 - Math.min(1, age / 0.35)) ** 3;
  const live = open * (0.35 + 0.65 * Math.sqrt(hold)) * (0.9 + 0.1 * Math.sin(2.2 * t));
  // a step nearer the camera, or a goblin right behind the wizard covers half of it
  toEye.set(B.eye.x - x, B.eye.y - g - 2.5, B.eye.z - z).normalize().multiplyScalar(1.2);
  const cx = x + toEye.x, cy = g + MIDDLE * grow + toEye.y, cz = z + toEye.z;
  const on = (a: number, r: number): [number, number, number] => {
    const q = RADIUS * grow + r, c = q * Math.sin(a), s = q * Math.cos(a);
    return [cx + R.x * c + U.x * s, cy + R.y * c + U.y * s, cz + R.z * c + U.z * s];
  };
  const fire = ids.length === 1 && ids[0] === FIRE, loud = fire ? FIRE_ALONE : 1;
  const thick = (f: number): number => Math.sin(Math.PI * f) ** 0.8;
  const glint = -0.2 + 1.4 * ((t * 0.4) % 1);   // a light that runs along it now and then
  for (let j = 0; j < N; j++) {
    const f0 = j / N, f1 = (j + 1) / N, m = (f0 + f1) / 2, k0 = thick(f0), k1 = thick(f1), a = live * loud * Math.min(1, 1.3 * thick(m));
    const h = Math.min(1, Math.exp(-(((m - glint) / 0.09) ** 2)) * 0.6 + 0.5 * hit), dye = fire ? SOFT_FIRE : flow(ids, m - 0.16 * t);
    const p0 = HALF * open * (2 * f0 - 1), p1 = HALF * open * (2 * f1 - 1);
    const strip = (buf: Batch['glowBuf'], wide: number, col: RGB, gain: number, c: 1 | 2): void => {
      for (let n = 0; n + 1 < ACROSS.length; n++) {
        const u = ACROSS[n], v = ACROSS[n + 1], w = WIDTH * wide;
        B.quad(buf, on(p0, u[0] * w * k0), on(p1, u[0] * w * k1), on(p1, v[0] * w * k1), on(p0, v[0] * w * k0), col, a * gain * u[c], col, a * gain * v[c]);
      }
    };
    strip(B.tintBuf, 2.1, [0.55 * dye[0] ** 2.5, 0.55 * dye[1] ** 2.5, 0.55 * dye[2] ** 2.5], 1, 1);   // a deeper edge, so the pale ones stand out on pale stone
    strip(B.glowBuf, 2.6, dye, 0.55, 1);
    strip(B.tintBuf, 1, dye, 1, 2);
    strip(B.glowBuf, 0.55, [0.6 * dye[0] + 1.1 * h, 0.6 * dye[1] + 1.05 * h, 0.6 * dye[2] + 0.95 * h], 0.4 + 0.6 * h, 2);
  }
}
