/**
 * A place of a fight's own (a Challenge's `look`), drawn instead of the land the fight is at: its walls, floors and furniture, a light of its own,
 * and lamps whose light the walls and shut doors stop (floor-light.ts). Each place is a file in places/ that comes only when its fight does.
 * How to add one: PLACES_OF below, its art in places/art.ts, its light in world/mood.ts. why: code/2027-01-02-places-of-their-own
 */
import * as THREE from 'three';
import { PLACES, challengeNow, type Challenge, type OwnPlace, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { MOOD, MOOD_U, moodLit } from '../world/mood';
import { kitModel, kitSheet, loadKitArt, useKitArt } from '../world/kit-render';
import { FloorLight, type FloorLamp, type LitPlace } from './floor-light';
import { BodyBurn } from './fx/body-burn';
import { MAX } from './fx/statuses';
import type { FxStage } from './fx/stage';
import { PLACE_ART } from './places/art';
import { lostPlaces } from './lost-places';
import { sceneX, sceneZ } from './scene-map';

/** Something that gives light: where (the fight's u), how high, its colour and how strong (a wall lamp some 40, a great fire 120), and how wide it is, u. */
export interface PlaceLamp { readonly x: number; readonly y: number; readonly up: number; readonly color: number; readonly strength: number; readonly r?: number }
/** What a place may read each frame. `now`: s of the world, `dt`: since the last frame (0 after a jump), `at`: where a body is drawn, in the world's u. */
export interface PlaceFrame { readonly w: World; readonly now: number; readonly dt: number; readonly at: (i: number) => readonly [number, number]; /** Where its middle is in the world, and the height of its floor in the scene: for what is drawn with the effects. */ readonly from: readonly [x: number, y: number, up: number]; /** Shake the view once, so many u. */ readonly jolt?: (size: number) => void; /** What the picture is centred on, in the world's u. */ readonly view: readonly [x: number, y: number] }
export interface Place {
  /** All that is drawn of it, in the fight's own u: x east, z south, y up from its floor. */
  readonly group: THREE.Object3D;
  /** What burns now. Which ones there are and where they stand are best left alone from frame to frame: their light is worked out anew when one changes. */
  lamps(w: World): readonly PlaceLamp[];
  /** What stops light for good, where that isn't the fight's `rocks`: lines, as those are. */
  readonly walls?: readonly (readonly [number, number, number, number])[];
  /** What stops light now besides: doors that are shut. */
  shut?(w: World): readonly (readonly [number, number, number, number])[];
  /** How high its ground is at a spot, u over its floor (0 without): bodies, rings and aim marks stand on it. */
  ground?(x: number, y: number): number;
  frame?(f: PlaceFrame): void;
  dispose?(): void;
}
/** `effects`: where fires are drawn (fx/body-burn.ts), in the scene's own u. */
export interface PlaceModule { make(fight: Challenge, effects: THREE.Object3D): Place }

/** Every place there is: its light (world/mood.ts), and its file. */
export const PLACES_OF: Readonly<Partial<Record<OwnPlace, { readonly mood: string; readonly load: () => Promise<PlaceModule> }>>> = {
  mine: { mood: 'mine', load: () => import('./places/mine') },
  barn: { mood: 'barn', load: () => import('./places/barn') },
  post: { mood: 'post', load: () => import('./places/post') },
  cistern: { mood: 'sunken', load: () => import('./places/cistern') },
};
/** The place this world's fight has of its own, if it is one that can be drawn. */
export const lookOf = (w: World): OwnPlace | undefined => { const l = challengeNow(w)?.fight.look; return l && PLACES_OF[l] ? l : undefined; };
export const moodOf = (l: OwnPlace): string => PLACES_OF[l]!.mood;

/** u of ground round the walls that their light reaches, and half of how thick a wall is to light. */
const ROUND = 8, HALF = 0.28;

export class PlaceView {
  private fight: Challenge | null = null;
  private place: Place | null = null;
  private coming: Promise<void> = Promise.resolve();
  private floor: FloorLight | null = null;
  /** The corner of what the light lies on, the fight's u. */
  private corner: [number, number] = [0, 0];
  private key = ''; private due = 0; private drawn = false; private last = -1; private on = false;
  private asked: { lamps: readonly PlaceLamp[]; shut: readonly (readonly [number, number, number, number])[] } = { lamps: [], shut: [] };
  private readonly home = tag(new THREE.Group(), 'buildings');

  /** `came`: a place has been made, and its materials are still to be compiled. */
  constructor(private readonly scene: THREE.Object3D, private readonly stage: FxStage, private readonly came = (): void => {}) { this.home.name = 'place'; stage.before.add(this.light); }

  /** Is a place still on its way? */
  waits = false;

  /** Have this world's place made, if it has one; settles when it can be drawn. A place that can't be had leaves its fight on a bare floor. */
  prepare(w: World): Promise<void> {
    const look = lookOf(w), fight = look ? challengeNow(w)!.fight : null;
    if (fight === this.fight) return this.coming;
    this.clear(); this.fight = fight;
    if (!fight) return (this.coming = Promise.resolve());
    this.waits = true;
    return (this.coming = Promise.all([PLACES_OF[look!]!.load(), placeArt(look!)]).then(([m]) => {
      if (this.fight !== fight) return;
      lostPlaces.delete(look!); const p = (this.place = m.make(fight, this.stage.scene));
      litByLamps(p.group); this.home.add(p.group); this.layLight(p.walls ?? fight.rocks ?? []);
      this.came();
    }).catch((err) => { lostPlaces.add(look!); console.error(`the place ${look} didn't load`, err); }).finally(() => { if (this.fight === fight) this.waits = false; }));
  }

  /** How high the ground is at a spot of the world, u over the place's floor. */
  ground(x: number, y: number): number { const f = this.fight; return f && this.place?.ground ? this.place.ground(x - PLACES[f.place][0], y - PLACES[f.place][1]) : 0; }

  /** `base`: the height its floor lies at in the scene. */
  sync(w: World, now: number, base: number, at: PlaceFrame['at'], view: PlaceFrame['view'], jolt?: PlaceFrame['jolt']): void {
    void this.prepare(w);
    const p = this.place, f = this.fight;
    if (!p || !f) { this.on = false; return; }
    const [px, py] = PLACES[f.place], gap = now - this.last, dt = this.last < 0 || gap < 0 || gap > 1 ? 0 : gap;
    this.last = now; this.on = true;
    this.home.position.set(sceneX(px), base, sceneZ(py));
    if (!this.home.parent) this.scene.add(this.home);
    p.frame?.({ w, now, dt, at, from: [px, py, base], jolt, view });
    this.asked = { lamps: p.lamps(w), shut: p.shut?.(w) ?? [] };
  }

  /** The floor plan light falls on: the walls, and ROUND u about them. */
  private plan: Pick<LitPlace, 'size' | 'solid'> = { size: [1, 1], solid: () => false };
  /** Its light is worked out elsewhere now (indoor-light.ts, on trial). */
  aside = false;
  /** What that needs; none until the place stands. */
  lit(): LitPlace | undefined {
    if (!this.on || !this.place) return undefined;
    const [x0, y0] = this.corner, [px, py] = PLACES[this.fight!.place];
    return { of: this.place, ...this.plan, from: [px + x0, py + y0], corner: [this.home.position.x + x0, this.home.position.z + y0], lamps: () => this.burning(), shut: () => this.closed() };
  }
  private burning(): FloorLamp[] { const [x0, y0] = this.corner; return this.asked.lamps.map((l) => ({ x: l.x - x0, y: l.y - y0, r: l.r ?? 0.3, color: new THREE.Color(l.color).multiplyScalar(l.strength) })); }
  private closed(): [number, number, number, number][] { const [x0, y0] = this.corner; return this.asked.shut.map(([a, b, c, d]) => [(a + c) / 2 - x0, (b + d) / 2 - y0, Math.max(HALF, Math.abs(c - a) / 2), Math.max(HALF, Math.abs(d - b) / 2)]); }
  private layLight(rocks: readonly (readonly [number, number, number, number])[]): void {
    const xs = rocks.flatMap((r) => [r[0], r[2]]), ys = rocks.flatMap((r) => [r[1], r[3]]);
    const x0 = Math.min(-10, ...xs) - ROUND, y0 = Math.min(-10, ...ys) - ROUND, w = Math.max(10, ...xs) + ROUND - x0, h = Math.max(10, ...ys) + ROUND - y0;
    this.corner = [x0, y0]; this.key = ''; this.drawn = false; this.floor?.dispose();
    // (its edge is dark: past it the same would go on for ever)
    this.plan = { size: [w, h], solid: (x, y) => x < 0.4 || y < 0.4 || x > w - 0.8 || y > h - 0.8 || rocks.some((r) => nearLine(x + x0, y + y0, r) < HALF) };
    this.floor = new FloorLight(w, h, this.plan.solid);
  }

  private readonly light = (r: THREE.WebGLRenderer): void => {
    const f = this.floor, { lamps, shut } = this.asked, [x0, y0] = this.corner;
    if (!this.on || this.aside || !f || !MOOD.local) return;
    const key = JSON.stringify([lamps, shut]);
    if (key !== this.key) {
      this.key = key;
      const all = this.burning(), doors = this.closed();
      // (the light that walls throw back is the last picture's, so it takes a few rounds: at once the first time, and then one a frame)
      this.due = ROUNDS;
      if (!this.drawn) for (this.drawn = true; this.due > 1; this.due--) f.render(r, all, doors);
    }
    if (this.due > 0) { this.due--; f.render(r, this.burning(), this.closed()); }
    MOOD_U.mdLamp.value = f.map; f.box(this.home.position.x + x0, this.home.position.z + y0, MOOD_U.mdLampBox.value);
  };

  private clear(): void {
    this.on = false; this.last = -1; this.home.removeFromParent(); this.home.clear();
    if (this.place) { this.place.dispose?.(); disposeAll(this.place.group); this.place = null; }
    this.floor?.dispose(); this.floor = null; this.fight = null; this.waits = false; this.asked = { lamps: [], shut: [] };
  }
  hide(): void { if (this.fight) this.clear(); }
  dispose(): void { this.clear(); this.stage.before.delete(this.light); }
}

/** How many times over a place's light is worked out when a lamp changes. */
const ROUNDS = 4;
/** u from a point to a line. */
function nearLine(x: number, y: number, [x1, y1, x2, y2]: readonly [number, number, number, number]): number {
  const dx = x2 - x1, dy = y2 - y1, u = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - x1 - u * dx, y - y1 - u * dy);
}

/** The kit's models a place stands in itself, for kitModel() in its make(). */
async function placeArt(look: OwnPlace): Promise<void> {
  const art = PLACE_ART[look];
  if (!art) return;
  const { KIT_URLS } = await import('./kit-assets');
  useKitArt({ urls: KIT_URLS, models: [...art.models], textures: [...art.textures] });
  await loadKitArt();
}

/** Fires that burn in a place, drawn with the effects: each where its foot is (the place's u), and `size` times one some 1.7 u high. Ten at most: the rest aren't drawn. */
export class PlaceFires {
  private readonly u = { uP: { value: many() }, uS: { value: many() }, uS2: { value: many() }, uClock: { value: 0 } };
  private readonly burn = new BodyBurn(MAX, this.u);
  constructor(private readonly effects: THREE.Object3D, private readonly at: readonly { readonly x: number; readonly y: number; readonly up: number; readonly size: number }[]) { effects.add(this.burn.mesh); }
  frame({ now, from: [px, py, base] }: PlaceFrame): void {
    this.u.uClock.value = now;
    this.at.slice(0, Math.floor(MAX / TONGUES.length)).forEach((f, b) => TONGUES.forEach(([dx, dy, high, r], k) => {
      const n = b * TONGUES.length + k;
      this.u.uP.value[n].set(px + f.x + dx * f.size, base + f.up, py + f.y + dy * f.size, high * f.size); this.u.uS.value[n].set(1, 0, 0, 0); this.u.uS2.value[n].set(0, r * f.size, n * 2.7, 0);
    }));
    this.burn.count = Math.min(MAX, this.at.length * TONGUES.length);
  }
  dispose(): void { this.burn.count = 0; this.effects.remove(this.burn.mesh); this.burn.dispose(); }
}
/** A fire's tongues: u along x and toward the camera, height, radius. */
const TONGUES = [[0, 0, 1.7, 0.5], [0.36, 0.1, 0.95, 0.32], [-0.36, 0.12, 1.1, 0.34], [0.05, 0.3, 0.8, 0.34]] as const;
const many = (): THREE.Vector4[] => Array.from({ length: MAX }, () => new THREE.Vector4());

/** One of the kit's models (places/art.ts) at x, y of a place, turned `turn` rad and `size` times its own; null without its file. */
export function placeProp(name: string, x: number, y: number, turn = 0, size = 1, up = 0): THREE.Object3D | null {
  const o = kitModel(name);
  if (!o) return null;
  o.traverse((c) => { c.userData.kit = true; c.raycast = () => {}; c.castShadow = c.receiveShadow = true; });
  const g = new THREE.Group(); g.position.set(x, up, y); g.rotation.y = turn; g.scale.setScalar(size); g.add(o);
  return g;
}

/** Let everything in `o` take the lamps' light, but materials marked `userData.night`; for what a place adds after it was made. */
export function litByLamps(o: THREE.Object3D): void {
  o.traverse((c) => { for (const m of [(c as THREE.Mesh).material ?? []].flat()) if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial && !m.userData.night) moodLit(m); });
}

/** One of the kit's painted sheets named in places/art.ts, for a place's own shapes; null without its file. */
export function placeSheet(name: string): THREE.Texture | null { const t = kitSheet(name); if (t) t.userData.kit = true; return t; }

/** Of what a place draws, all but the kit's own models and sheets, which the kit keeps (marked `userData.kit`: placeProp, placeSheet). */
function disposeAll(root: THREE.Object3D): void {
  const go = (o: THREE.Object3D): void => {
    if (o.userData.kit) return;
    const m = o as THREE.Mesh;
    if (m.isMesh || (o as THREE.Object3D as THREE.Points).isPoints) { (m as Partial<THREE.InstancedMesh>).dispose?.(); m.geometry.dispose(); if (!o.userData.shared) for (const q of [m.material].flat()) { const t = (q as THREE.MeshStandardMaterial).map; if (t && !t.userData.kit) t.dispose(); q.dispose(); } }
    o.children.forEach(go);
  };
  go(root);
}
