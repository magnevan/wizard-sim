/**
 * Spell light: a fixed pool of real point lights in the world scene, handed out each frame to the brightest requests.
 * The pool never grows or shrinks (unused lights sit at intensity 0), so three never recompiles the world's materials
 * when a spell starts or stops. Effects ask with `add()` between `begin()` and `end()`; past the budget the dimmest
 * requests are dropped (a crowd of spells lights the room by its strongest few).
 *
 * Nothing else in the game's scene may bring a point light of its own (test/one-light-pool.test.ts): every lit material's
 * program is compiled for the number of lights, so one more makes all of them again, in play. The world's own things ask
 * with `glow` instead. why: code/2026-12-26-one-light-pool
 */
import * as THREE from 'three';

/** Lights in the pool: a lit one costs most within its reach and a little everywhere, so keep it small. */
export const LIGHT_BUDGET = 8;

/**
 * What the dark of night does to a spell's light: how many times as strong, how many times as far it reaches, u it hangs higher, how evenly it
 * spreads (`decay`; by day 2) and how much of its colour goes white, since leaves and grass send back hardly any red or violet. By day each
 * is small beside the sun, and as they are then they light nothing at night. why: design/2027-01-02-spells-light-the-night
 */
export const NIGHT_LIGHT = { strength: 7, reach: 2.6, lift: 1, decay: 1.3, pale: 0.08 };
/** The light a wizard carries by night: u over the ground, its strength and reach, how near to a friend (u) the two count as one, and its rank among the spells' (first: one that went out for a spell would blink). */
export const CARRIED = { up: 8, strength: 30, range: 22, decay: 1.3, color: 0xffcf9a, near: 8, rank: 1e3 };
const WHITE = new THREE.Color(1, 1, 1);
/** Most lights along one beam by night, besides those at its ends. */
const ALONG = 3;

interface Req { x: number; y: number; z: number; color: THREE.Color; intensity: number; range: number; decay: number; /** Who gets a light first when more ask than there are: the strength by day, so that the night changes nothing in it. */ rank: number }

/** A light at a point of the drawn scene, asked for each frame it is wanted: what the views of the world's own things (a burning cart, a lantern) light with. */
export type Glow = (at: THREE.Vector3, color: THREE.ColorRepresentation, intensity: number, range: number, decay: number) => void;

export class SpellLights {
  readonly group = new THREE.Group();
  private pool: THREE.PointLight[] = [];
  private reqs: Req[] = [];
  /** Asked by the world's things, which are drawn after the effects: lit with the next frame's. */
  private later: Req[] = [];
  /** How dark the hour is, 0 by day to 1 at night (world/mood.ts nightK): the spells' light is stronger and reaches further by it. What the world's own things ask for (`glow`, `still`) is set for their hour already. */
  dark = 0;
  /** All that is asked for this frame, and the share of it that the lights give themselves (view3d/indoor-light.ts gives the rest). */
  get asked(): readonly Req[] { return this.reqs; }
  share = 1;
  /** A multiple of what the spells ask for, and of nothing else (the slider of the light room, view3d/indoor-light.ts). */
  spells = 1;
  /** Requests last frame, and how many of them got a light. */
  readonly stats = { asked: 0, lit: 0 };

  constructor(budget = LIGHT_BUDGET) {
    for (let i = 0; i < budget; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 1, 2);
      this.pool.push(l); this.group.add(l);
    }
  }

  begin(): void { [this.reqs, this.later] = [this.later, this.reqs]; this.later.length = 0; }

  /** A light at (x, y, z) (three's space, u) of this colour; intensity in candela (three's units), reaching `range` u. */
  add(x: number, y: number, z: number, color: THREE.ColorRepresentation, intensity: number, range: number): void {
    if (!(intensity > 0)) return;
    const k = this.dark, N = NIGHT_LIGHT, by = (n: number): number => 1 + (n - 1) * k;
    this.reqs.push({ x, y: y + N.lift * k, z, color: new THREE.Color(color).lerp(WHITE, N.pale * k), intensity: intensity * this.spells * by(N.strength), range: range * by(N.reach), decay: 2 + (N.decay - 2) * k, rank: intensity });
  }
  /** The same for one of the world's own things, as strong by night as by day. */
  still(x: number, y: number, z: number, color: THREE.ColorRepresentation, intensity: number, range: number): void {
    if (intensity > 0) this.reqs.push({ x, y, z, color: new THREE.Color(color), intensity, range, decay: 2, rank: intensity });
  }

  /**
   * The lights the wizards carry by night, where each stands on the drawn scene's ground (`on`), `k` times as strong as tuned: high over them, so that
   * the ground round them is lit and not the tops of their hats. Those who stand together light little more than one does.
   */
  carried(on: readonly THREE.Vector3[], k: number): void {
    const N = CARRIED, o = this.group.parent?.position;
    for (const p of on) {
      const crowd = on.reduce((n, q) => n + Math.exp(-(((p.x - q.x) ** 2 + (p.z - q.z) ** 2) / N.near ** 2)), 0);
      this.later.push({ x: p.x - (o?.x ?? 0), y: p.y - (o?.y ?? 0) + N.up, z: p.z - (o?.z ?? 0), color: new THREE.Color(N.color), intensity: (N.strength * k * this.dark) / crowd ** 0.8, range: N.range, decay: N.decay, rank: N.rank });
    }
  }

  /** The light of a beam between its two ends, from `a` to `b`: by day those at its ends are enough, and there is none. `lift(x, z)`: how much higher it runs there than the line from `a` to `b`. */
  along(a: THREE.Vector3, b: THREE.Vector3, color: THREE.ColorRepresentation, intensity: number, range: number, lift: (x: number, z: number) => number = () => 0): void {
    if (this.dark <= 0) return;
    const n = Math.min(ALONG, Math.ceil(a.distanceTo(b) / (range * NIGHT_LIGHT.reach)) - 1);
    for (let k = 1; k <= n; k++) {
      const t = k / (n + 1), x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      this.add(x, a.y + (b.y - a.y) * t + lift(x, z), z, color, intensity * this.dark, range);
      this.reqs[this.reqs.length - 1].rank /= 4;   // (the first to go without)
    }
  }

  /** The same for one of the world's things, at a point of the drawn scene (`group` hangs in it, moved but not turned); it shows with the next frame. */
  readonly glow: Glow = (at, color, intensity, range, decay) => {
    if (intensity <= 0) return;
    const o = this.group.parent?.position;
    this.later.push({ x: at.x - (o?.x ?? 0), y: at.y - (o?.y ?? 0), z: at.z - (o?.z ?? 0), color: new THREE.Color(color), intensity, range, decay, rank: intensity });
  };

  end(): void {
    const r = this.reqs.sort((a, b) => b.rank - a.rank);
    this.stats.asked = r.length; this.stats.lit = Math.min(r.length, this.pool.length);
    this.pool.forEach((l, i) => {
      const q = r[i];
      if (!q) { l.intensity = 0; return; }
      l.position.set(q.x, q.y, q.z); l.color.copy(q.color); l.intensity = q.intensity * this.share; l.distance = q.range; l.decay = q.decay;
    });
  }
}
