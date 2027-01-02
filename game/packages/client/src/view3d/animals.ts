/**
 * The animals of the yards behind the villages' houses (kit.json `animal`; tools/kit/fit_yards.py): hens peck, scratch, bathe in the dust
 * and scatter from a wizard who walks in among them, a cock crows, a goat grazes and hops away. Only the look: each player's own
 * picture moves them, nothing stops at them and no spell hurts them. Nothing is made or moved while nobody is near.
 * Wild deer (tools/kit/fit_wild.py) keep further off and wear loose fur (pelt.ts); a cursed one (kit.json `cursed`) is smoke from dusk to sunrise.
 * why: design/2026-12-28-yards-tell-who-lives-there, design/2026-12-28-animals-with-loose-fur
 */
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { HOUR, MAX_SEATS, canStand, workAdd, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { kitPiece, type KitData } from '../world/kit-render';
import { modelLoader } from '../world/gltf';
import { moodLit } from '../world/mood';
import { mount } from './goat-rider';
import { Pelt, type PeltSpec } from './pelt';
import cockUrl from '../../../../content/assets/animals/cock.glb?url';
import whiteUrl from '../../../../content/assets/animals/white-hen.glb?url';
import brownUrl from '../../../../content/assets/animals/brown-hen.glb?url';
import goatUrl from '../../../../content/assets/animals/goat.glb?url';
import doeUrl from '../../../../content/assets/animals/doe.glb?url';
import stagUrl from '../../../../content/assets/animals/brown-stag.glb?url';

/** `idles`: what it does where it stands, how often against the others, and s it keeps at it; `roam`: u it goes from where it was set; `shy`: u from a wizard at which it runs, and s for; `start`: the leap it runs off with, and how often; `flees`: its gait then. `turns`: rad a s it turns, over twice that in flight; `step`: u of ground under one round of a gait, at its own size (m). `far`: u it makes for when it runs; `apart`: u between the middles of two of them, at its own size. */
interface Kind { url: string; idles: readonly (readonly [string, number, number, number])[]; roam: number; shy: number; runs: number; start: readonly [string, number]; flees: string; step: Record<string, number>; turns: number; far?: number; apart?: number }
const HEN = { roam: 3.2, shy: 2.6, runs: 1.3, start: ['flutter', 0.6], flees: 'run', turns: 7 } as const;
const HEN_IDLES = [['peck', 5, 3, 9], ['stand', 2, 2, 5], ['scratch', 2, 2.5, 5], ['bathe', 0.7, 10, 20]] as const;
const DEER = { roam: 9, shy: 8, runs: 1.6, start: ['leap', 0.35], flees: 'run', turns: 3.2, far: 11, apart: 1.3 } as const;
const DEER_IDLES = [['graze', 6, 8, 16], ['stand', 3, 5, 10], ['alert', 1, 2.4, 4.2]] as const;
/** Moves that are played once and held. */
const HELD = new Set(['alert']);
const KINDS: Record<string, Kind> = {
  'white-hen': { ...HEN, url: whiteUrl, idles: HEN_IDLES, step: { walk: 0.225, run: 0.326 } },
  'brown-hen': { ...HEN, url: brownUrl, idles: HEN_IDLES, step: { walk: 0.221, run: 0.32 } },
  cock: { ...HEN, url: cockUrl, idles: [['stand', 4, 3, 7], ['peck', 3, 3, 6], ['scratch', 1, 2.5, 5], ['crow', 0.8, 2.2, 2.2]], step: { walk: 0.162, run: 0.235 } },
  goat: { url: goatUrl, idles: [['graze', 5, 6, 14], ['chew', 3, 4, 9], ['stand', 2, 4, 6]], roam: 2.6, shy: 2.2, runs: 1.1, start: ['hop', 0.4], flees: 'trot', step: { walk: 0.318, trot: 0.474 }, turns: 4 },
  // (one of the gang's has taken it: it goes where it likes)
  'goat-ridden': { url: goatUrl, idles: [['stand', 4, 2, 4], ['chew', 2, 2, 4]], roam: 8, shy: 6.5, runs: 2.4, start: ['hop', 0.7], flees: 'trot', step: { walk: 0.318, trot: 0.474 }, turns: 4, far: 9, apart: 1 },
  doe: { url: doeUrl, idles: DEER_IDLES, ...DEER, step: { walk: 1.51, run: 3.565 } },
  'brown-stag': { url: stagUrl, idles: DEER_IDLES, ...DEER, step: { walk: 1.835, run: 4.332 } },
};
/** u from what the camera looks at within which they are drawn, and s one move takes to go over into the next. */
const NEAR = 34, BLEND = 0.18;
/** The hours over which a cursed one turns to smoke, and back. */
const SMOKES = [HOUR.sunset, HOUR.dusk] as const, CLEARS = [HOUR.sunrise - 0.4, HOUR.sunrise + 0.1] as const;
const { smoothstep } = THREE.MathUtils;
export const smokeAt = (hour: number): number => (hour < HOUR.gold ? 1 - smoothstep(hour, ...CLEARS) : smoothstep(hour, ...SMOKES));
/** u between the middles of two of them, by the larger one's size as drawn. */
const APART = 0.32;
/** How much of its time it spends walking to somewhere else, and how close is there (u). */
const WANDERS = 0.45, THERE = 0.25;

/** `step`: m of ground under one round of a gait, in those whose file tells it. */
interface Model { scene: THREE.Object3D; clips: Record<string, THREE.AnimationClip>; lengths: Record<string, number>; scale: number; pelt?: PeltSpec; step?: Record<string, number> }
const models = new Map<string, Model | null>();
const loader = modelLoader();
function modelOf(kind: string, url = KINDS[kind].url): Model | null {
  if (!models.has(kind)) {
    models.set(kind, null);
    loader.load(url, (g) => {
      g.scene.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true; moodLit(m.material as THREE.Material); } });
      models.set(kind, { scene: g.scene, clips: Object.fromEntries(g.animations.map((c) => [c.name, c])), lengths: Object.fromEntries(g.animations.map((c) => [c.name, c.duration])), ...(g.asset.extras as { scale: number; pelt?: PeltSpec }) });
    }, undefined, (err) => console.warn(`no ${kind}`, err));
  }
  return models.get(kind) ?? null;
}

/** The small wild ones' models (wildlife.ts), and the doe's. */
const WILD_URLS: Record<string, string> = Object.fromEntries(Object.entries(import.meta.glob<string>('../../../../content/assets/wildlife/*.glb', { query: '?url', import: 'default', eager: true })).map(([p, url]) => [p.replace(/^.*\/|\.glb$/g, ''), url]));
/** A wild one's model once it has loaded, or null; `ask`: only whether there is one, and it starts loading. */
export function beastModel(kind: string, ask: true): boolean;
export function beastModel(kind: string): Model | null;
export function beastModel(kind: string, ask?: true): Model | null | boolean {
  const url = WILD_URLS[kind] ?? KINDS[kind]?.url; if (!url) return ask ? false : null;
  const m = modelOf(kind, url); if (m && !m.step) m.step = KINDS[kind]?.step;
  return ask ? true : m;
}

/** One for whoever moves it by a story of its own: its body, its moves and s of each. Null until it has loaded. */
export function beast(kind: string): { body: THREE.Object3D; mixer: THREE.AnimationMixer; clips: Record<string, THREE.AnimationClip> } | null {
  const m = modelOf(kind);
  if (!m) return null;
  const body = SkeletonUtils.clone(m.scene); body.scale.setScalar(m.scale); body.traverse((o) => { o.raycast = () => {}; });
  return { body, mixer: new THREE.AnimationMixer(body), clips: m.clips };
}

/** One of them. Where it is and what it does goes on from one frame to the next; `home`, x and y in the sim's u, `face` in rad (0 east, clockwise on screen). */
export interface Animal { kind: string; home: [number, number]; x: number; y: number; face: number; move: string; left: number; to: [number, number] | null; fled: number }
export const animal = (kind: string, x: number, y: number, face: number): Animal => ({ kind, home: [x, y], x, y, face, move: KINDS[kind].idles[0][0], left: Math.random() * 3, to: null, fled: 0 });

/** Whether `a` can go to a point without treading on another; one that stands too close already may only move apart. */
export const clearOf = (a: Animal, others: readonly Animal[], apart: number) => (x: number, y: number): boolean =>
  others.every((o) => { if (o === a) return true; const d = Math.hypot(x - o.x, y - o.y); return d >= apart || d > Math.hypot(a.x - o.x, a.y - o.y); });

/**
 * Its next `dt` s. `wizards`: where they are; `free`: whether a point is open ground; `lengths`: s of each move; `scale`: how much larger it is
 * drawn than its own size. It never steps where it can't stand, so a fence keeps it in.
 */
export function live(a: Animal, dt: number, wizards: readonly (readonly [number, number])[], free: (x: number, y: number) => boolean, lengths: Record<string, number>, scale: number, rnd: () => number = Math.random): void {
  const K = KINDS[a.kind], far = K.far ?? 2.6, open = (x: number, y: number): boolean => free(x, y) && Math.hypot(x - a.home[0], y - a.home[1]) < K.roam * 1.6;
  let from: readonly [number, number] | null = null, near = K.shy;
  for (const w of wizards) { const d = Math.hypot(w[0] - a.x, w[1] - a.y); if (d < near) { near = d; from = w; } }
  a.left -= dt;
  if (from && a.fled <= 0) {
    // off to the side that has most room, away from the wizard if it can
    const away = Math.atan2(a.y - from[1], a.x - from[0]);
    let best = -1, way = away;
    for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) { let r = 0; while (r < far - 0.2 && open(a.x + Math.cos(away + off) * (r + 0.3), a.y + Math.sin(away + off) * (r + 0.3))) r += 0.3; const good = r * (1 - 0.2 * Math.abs(off)); if (good > best) { best = good; way = away + off; } }
    if (best > 0.4) { a.to = [a.x + Math.cos(way) * far, a.y + Math.sin(way) * far]; a.fled = K.runs; a.move = rnd() < K.start[1] ? K.start[0] : K.flees; a.left = a.move === K.start[0] ? lengths[a.move] : K.runs; } else { a.to = null; a.fled = 0.6; if (a.move === 'walk' || K.idles.some(([m]) => m === a.move)) { a.move = 'stand'; a.left = 1; } }
  } else if (a.fled > 0) {
    a.fled -= dt;
    if (a.move === K.start[0] && a.left <= 0) { a.move = K.flees; a.fled = K.runs; }
    if (a.fled <= 0) { a.to = null; a.move = 'stand'; a.left = 0.6 + rnd(); }
  } else if (a.left <= 0) {
    a.to = null;
    if (rnd() < WANDERS) for (let n = 0; n < 6 && !a.to; n++) { const t = rnd() * Math.PI * 2, r = K.roam * Math.sqrt(rnd()), x = a.home[0] + Math.cos(t) * r, y = a.home[1] + Math.sin(t) * r; if (free(x, y)) { a.to = [x, y]; a.move = 'walk'; a.left = 6; } }
    if (!a.to) {
      let k = rnd() * K.idles.reduce((s, [, n]) => s + n, 0), i = 0; while (i < K.idles.length - 1 && (k -= K.idles[i][1]) > 0) i++;
      const [move, , least, most] = K.idles[i], whole = lengths[move] || 1; a.move = move; a.left = Math.max(1, Math.round((least + (most - least) * rnd()) / whole)) * whole;
    }
  }
  if (!a.to) return;
  const dx = a.to[0] - a.x, dy = a.to[1] - a.y, d = Math.hypot(dx, dy);
  if (d < THERE * (K.far ? 2 : 1) && (a.fled <= 0 || K.far)) { a.to = null; a.left = a.fled > 0 ? 1.5 + rnd() * 2 : 0; if (a.fled > 0) { a.fled = 0; a.move = 'stand'; } return; }
  const off = Math.atan2(Math.sin(Math.atan2(dy, dx) - a.face), Math.cos(Math.atan2(dy, dx) - a.face)), turn = K.turns * (a.fled > 0 ? 2.2 : 1) * dt;
  if (d > THERE) a.face += Math.max(-turn, Math.min(turn, off));
  // (a leap covers ground as the run it goes over into does; a sharp turn is made nearly on the spot)
  const gait = K.step[a.move] ? a.move : K.flees, go = ((K.step[gait] * scale) / (lengths[gait] || 1)) * dt * Math.max(0.15, Math.cos(Math.min(1.5, Math.abs(off))));
  const x = a.x + Math.cos(a.face) * go, y = a.y + Math.sin(a.face) * go;
  if (free(x, y)) { a.x = x; a.y = y; } else { a.to = null; if (a.fled > 0) { a.fled = Math.min(a.fled, 0.01); } else a.left = 0; }
}

interface Drawn { a: Animal; rider?: boolean; cursed: boolean; pelt: Pelt | null; at: THREE.Vector3; body: THREE.Object3D | null; mixer: THREE.AnimationMixer | null; on: THREE.AnimationAction | null; playing: string }

export class AnimalsView {
  private group = tag(new THREE.Group(), 'props');
  private all: Drawn[] = [];
  private of: KitData | null = null;
  constructor(private parent: THREE.Object3D) { this.group.name = 'animals'; }
  hide(): void { this.group.removeFromParent(); }

  sync(w: World, data: KitData, dt: number, eye: THREE.Vector3, hour: number, ground: (x: number, y: number) => THREE.Vector3): void {
    dt = Math.min(dt, 0.1);   // (a longer step, after a hitch, could carry one over the fence)
    if (this.of !== data) {
      for (const d of this.all) { d.pelt?.dispose(); d.body?.traverse((o) => { (o as THREE.SkinnedMesh).skeleton?.dispose(); }); }
      this.of = data; this.group.clear();
      this.all = data.instances.flatMap((it) => { const kind = kitPiece(it.p)?.animal; return kind && KINDS[kind] ? [{ cursed: !!kitPiece(it.p)?.cursed, pelt: null, a: animal(kind, it.x - w.dims.w / 2, it.y - w.dims.h / 2, it.rot), at: ground(it.x - w.dims.w / 2, it.y - w.dims.h / 2).clone(), body: null, mixer: null, on: null, playing: '' }] : []; });
    }
    if (!this.all.length) return;
    if (!this.group.parent) this.parent.add(this.group);
    const b = w.bodies, wizards: [number, number][] = [];
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.hp[s] > 0) wizards.push([b.x[s], b.y[s]]);
    const free = (x: number, y: number): boolean => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && canStand(w, x, y, s)) return true; return false; };
    const about: Animal[] = [];
    for (const d of this.all) { const p = d.body?.position ?? d.at, near = Math.hypot(p.x - eye.x, p.z - eye.z) < NEAR; if (d.body) d.body.visible = near; if (near) about.push(d.a); }
    if (!about.length) return;
    workAdd('animals', about.length);
    for (const d of this.all) {
      const m = about.includes(d.a) ? modelOf(d.a.kind) : null;
      if (!m) continue;
      if (!d.body) { d.body = SkeletonUtils.clone(m.scene); d.body.scale.setScalar(m.scale * (0.92 + 0.16 * Math.random())); d.body.traverse((o) => { o.raycast = () => {}; }); d.mixer = new THREE.AnimationMixer(d.body); this.group.add(d.body); if (m.pelt) d.pelt = new Pelt(d.body.getObjectByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh, m.pelt); }
      if (d.a.kind === 'goat-ridden' && !d.rider) d.rider = mount(d.body);
      const clear = clearOf(d.a, about, (KINDS[d.a.kind].apart ?? APART) * d.body.scale.x);
      live(d.a, dt, wizards, (x, y) => clear(x, y) && free(x, y), m.lengths, d.body.scale.x);
      if (d.playing !== d.a.move) {
        const next = d.mixer!.clipAction(m.clips[d.a.move]).reset();
        if (d.on) next.crossFadeFrom(d.on, BLEND, false); else next.time = Math.random() * next.getClip().duration;
        if (HELD.has(d.a.move)) { next.setLoop(THREE.LoopOnce, 1); next.clampWhenFinished = true; }
        d.on = next.play(); d.playing = d.a.move;
      }
      d.mixer!.update(dt);
      d.pelt?.update(dt, d.a.fled > 0 && d.a.to ? 1 : d.a.to ? 0.15 : 0, d.cursed ? smokeAt(hour) : 0);
      const g = ground(d.a.x, d.a.y); d.body.position.set(g.x, g.y, g.z); d.body.rotation.y = Math.PI / 2 - d.a.face;
    }
  }
}
