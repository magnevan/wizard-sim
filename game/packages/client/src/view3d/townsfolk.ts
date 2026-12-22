/**
 * The scene's people: scenery characters (the infirmary's wounded, nurses, guard and groundskeeper, the guards' yard's soldiers), drawn by the client
 * only. The sim knows no more of them than where those who speak stand (speakers.ts): they block nothing, take no hits, and go by the clock. Each stands, sits or lies by a named piece of the room's kit scene (its `src`), in that
 * piece's frame, and loops one clip of its live model (tools/sprites-3d/export.sh) from its own start, so a ward doesn't
 * breathe in step.
 *
 * The guards' yard's soldiers do something else once the drum breaks loose, and rest when it is over (folkBeat): read
 * from w.drum each frame, never kept, so a late joiner sees them right and a rollback puts them back. Whoever is speaking
 * turns to the nearest wizard.
 *
 * ?folk=0 leaves them out.
 */
import * as THREE from 'three';
import { instance, litLook, model, pose, type Inst } from '../art/model-pose';
import { yOf, type KitData } from '../world/kit-render';
import { BODY_SCALE } from './bodies';
import { optOn } from '../dev-options';
import { sceneX, sceneZ } from './scene-map';
import { standAt, type Beat, type RoomDef, type SpeakerKey } from '@wizard-sim/sim';

/**
 * One person: by piece `at` (its src in the compiled scene), `along` u toward the piece's front and `side` u to its
 * right, `up` u over the ground (a cot's canvas), turned `turn` radians from the piece's front (clockwise on screen).
 * `move` is a clip of the model's; `hold` stops it at that time (a still pose), `from` starts its loop that far in, `sway` goes back and forth between two times of it, `rest`
 * waits that long (s) on its last pose before it goes again. `props` are the held things shown (all of them if not given).
 * `who` is their name among the speakers: they stand where the sim says, and `at` gives only the way they face and the
 * height; `says` is their clip while they speak.
 * `tent` is the healing tent they lie in: they sit up once it has its light.
 * `leap` gets them there in one startled jump.
 * `loose` and `over` are what changes while the yard's drum is loose and after it: they step or walk there.
 */
interface Person { slug: string; at: string; move: string; who?: SpeakerKey; says?: string; tent?: 'n1'; along?: number; side?: number; up?: number; turn?: number; hold?: number; sway?: readonly [number, number]; from?: number; rest?: number; props?: string[]; leap?: boolean; loose?: Change; over?: Change }
type Change = Partial<Pick<Person, 'at' | 'move' | 'along' | 'side' | 'up' | 'turn' | 'hold' | 'rest' | 'props' | 'leap'>>;

/**
 * Lying on a cot (meshy/kit/cot.glb: the blanket's top 1.2 u up, the pillow's 1.5 u, its head end toward the piece's
 * back). COT_HIPS is how far toward the foot from the cot's middle a lying body's hips go, so its head rests on the
 * pillow and its feet stay on the cot; COT_TOP is how high its back is there, and COT_TILT (rad) how much its head end is
 * raised: from the blanket at the feet to a little into the pillow. why: code/2026-12-22-lying-on-a-cot
 */
export const COT_TOP = yOf(0.78), COT_HIPS = 0.2, COT_TILT = 0.09;

/** Raises the head end of a body lying on a cot whose front is turned `rot` (rad, in scene x and z). */
export function tiltOnCot(holder: THREE.Object3D, rot: number): void {
  holder.quaternion.setFromAxisAngle(new THREE.Vector3(Math.sin(rot), 0, -Math.cos(rot)), COT_TILT);
}

const lying = (slug: string, at: string, move: string, from = 0, turn = 0): Person =>
  ({ slug, at, move, along: COT_HIPS, up: COT_TOP, turn, from });

/** By room: who is there. */
const FOLK: Record<string, Person[]> = {
  infirmary: [
    // the west tents: most cots taken, a few empty. Their looks are the ward's own (tools/sprites-3d/looks.py
    // `cot-…` and the two bodies as they are), none of them twice under one tent or worn by anybody at the well
    lying('wounded', 'cot-w1-1', 'sleep', 0.4),
    lying('wounded2', 'cot-w1-2', 'groan', 1.1),
    lying('wounded~cot-a', 'cot-w1-3', 'toss', 3, Math.PI),   // the toss lies the other way round (sprites-3d README)
    lying('wounded2~cot-c', 'cot-w2-1', 'sleep', 0.9),
    lying('wounded~cot-b', 'cot-w2-2', 'groan', 0.3),   // not sitlie: it lies down with both arms flung out past the cot
    lying('wounded2~cot-d', 'cot-w2-4', 'toss', 7, Math.PI),
    // the north-west one's sit up when the well's line reaches them
    { ...lying('wounded2~cot-d', 'cot-n1-1', 'sleep', 0.2), tent: 'n1' },
    { ...lying('wounded', 'cot-n1-2', 'groan', 0.6), tent: 'n1' },
    { ...lying('wounded~cot-b', 'cot-n1-4', 'sleep', 1.3), tent: 'n1' },
    lying('wounded2~cot-c', 'cot-e1-2', 'sleep', 0.7),
    lying('wounded~cot-a', 'cot-e1-3', 'groan', 1.7),
    lying('wounded', 'cot-e2-1', 'toss', 11, Math.PI),
    lying('wounded2', 'cot-e2-3', 'sleep', 1.5),
    // nurses: one kneels at a cot's side, one fetches by the triage stool, one stands looking over the east ward
    { slug: 'nurse', at: 'cot-w1-2', move: 'kneel', side: 1.9, turn: -Math.PI / 2, hold: 0.25 },
    { slug: 'nurse', at: 'triage-stool-n1', move: 'fetch', from: 2, who: 'nurse', says: 'idle' },
    { slug: 'nurse', at: 'cot-e1-2', move: 'look', along: 3, turn: Math.PI, from: 4 },
    // the groundskeeper weeding the near field
    { slug: 'groundskeeper', at: 'field-5', move: 'weed', along: 4.2, turn: Math.PI },
    // the guard at the road out, on the paving's edge by the last lamp, facing back along the road at whoever comes; once
    // the well is free he turns from you to look up the road as he sends you on (sim talk.ts roadGuardLooks).
    // At ease is the end of his `wave`, the hand down again: `idle` keeps turning to look behind him
    { slug: 'guard', at: 'road-lamp-4', who: 'roadGuard', move: 'wave', sway: [3.5, 4.9], turn: Math.PI / 2 },
  ],
};
// the one world has the infirmary's scene set into it, its pieces named `infirmary.<src>` (tools/kit/compose.py)
FOLK.opening = FOLK.infirmary.map((p) => ({ ...p, at: `infirmary.${p.at}` }));
// two of the guards' yard's soldiers, by the wall across from the orderly, well off the drum's ring and north of the
// sergeant's place: the young one at his sword cut by the weapon rack (as near the wall as his swing clears it), the one
// with his arm in a sling watching from the bench. As the drum breaks loose they leap up and away from it.
// The old one is thrown down by it (old-soldier.ts)
FOLK.opening.push(
  { slug: 'sling-soldier', at: 'guards-bench-3', who: 'slingSoldier', move: 'sit', up: 0.1,
    loose: { move: 'tense', up: 0, leap: true }, over: { move: 'tense', up: 0, turn: -0.7 } },
  { slug: 'young-soldier', at: 'guards-rack-1', move: 'practise', along: 2.6, side: 0, turn: 0.9, rest: 1.3,
    loose: { move: 'scared', leap: true, along: 1, side: -0.6, turn: 0.3, rest: 0 },
    over: { at: 'guards-bench-3', move: 'rest', along: 0.4, side: 0.55, up: 0.1, turn: 0, rest: 0, props: [] } },
);

/** How far from what the camera looks at people are drawn, in heights of the view (Camera3D.viewH): past the screen's corners, and their shadows. */
const REACH = 2;

/** How fast a soldier walks to where the next beat has them (u/s): a brisk walk for their clip. */
const WALK = 1.9;
/** How fast a startled jump carries them (u/s), and how high (u). */
const LEAP = 5.5, LEAP_UP = 0.8;
/** When it is nearer than this (u) they step there without turning, as the young one backs to the wall. */
const SIDESTEP = 2;
/** A long walk to a seat ends this far (u) in front of it, and a step back from there sits them down. */
const SEAT_FRONT = 1.3;
/** Half-life (s) of the blend from one move into the next. */
const BLEND = 0.09;
/** The time (s) in a wounded one's `standup` clip at which they are sitting up. */
const SAT_UP = 3.2;

/** A person at one beat: what they do, and where. */
interface Spot { p: Person; x: number; y: number; z: number; face: number }
type Spots = Record<Beat, Spot>;
/** `to` is the spot they are at or on the way to; for that way, `step` keeps them facing as they will stand, `back` walks it backwards and `seat` is how far in front of the spot they turn first. */
interface Shown { spots: Spots; inst: Inst; holder: THREE.Group; key: string | undefined; face: number; to: Spot; gone: number; way: number; step: boolean; back: boolean; seat: number; props?: string[] }

export class Townsfolk {
  readonly group = new THREE.Group();
  private shown: Shown[] = [];
  private waiting: Spots[] = [];
  private last = 0;
  private built: KitData | null = null;

  constructor(parent: THREE.Object3D) {
    this.group.name = 'townsfolk';
    parent.add(this.group);
  }

  /** Place the people of the scene built now (once per built scene). `ground` is the floor's height at a scene point. */
  sync(def: RoomDef, room: string, data: KitData | undefined, ground: (x: number, z: number) => number): void {
    if (!data || data === this.built) return;
    this.clear();
    this.built = data;
    if (!optOn('folk')) return;
    const bySrc = new Map(data.instances.filter((i) => i.src).map((i) => [i.src!, i]));
    const spot = (p: Person, beat: Beat): Spot | null => {
      const it = bySrc.get(p.at);
      if (!it) { console.warn('townsfolk: no piece', p.at, 'in', room); return null; }
      const fx = Math.cos(it.rot), fz = Math.sin(it.rot);   // the piece's front, in scene x and z
      const stand = p.who && standAt(def, p.who, beat);
      const x = stand ? sceneX(stand[0]) : it.x + fx * (p.along ?? 0) - fz * (p.side ?? 0), z = stand ? sceneZ(stand[1]) : it.y + fz * (p.along ?? 0) + fx * (p.side ?? 0);
      const g = ground(x, z);
      return { p, x, y: (Number.isNaN(g) ? yOf(it.h) : g) + (p.up ?? 0), z, face: it.rot + (p.turn ?? 0) };
    };
    for (const p of FOLK[room] ?? []) {
      const calm = spot(p, 'calm');
      if (calm) this.waiting.push({ calm, loose: (p.loose && spot({ ...p, ...p.loose }, 'loose')) || calm, over: (p.over && spot({ ...p, ...p.over }, 'over')) || calm });
    }
  }

  /**
   * Pose everyone near the view for this moment (s, the page's clock); people whose model hasn't loaded yet join when it
   * has. Those out of reach leave the scene, so a place across the map costs nothing, and
   * are where they belong when they come back into it. `at` is what the camera looks at, `gone` the models of those who are elsewhere now,
   * `looks` where a speaker looks: whom they speak to, or what they turn to (undefined: as they stand).
   */
  update(now: number, at: { x: number; z: number }, viewH: number, beat: Beat, watch?: { x: number; z: number }, gone: readonly string[] = [], tentLit = false, looks?: (who: SpeakerKey) => { x: number; z: number; speaks: boolean } | undefined): void {
    const dt = Math.min(0.1, Math.max(0, now - this.last));
    this.last = now;
    const reach2 = (REACH * viewH) ** 2, near = (x: number, z: number) => (x - at.x) ** 2 + (z - at.z) ** 2 < reach2;
    for (let k = this.waiting.length - 1; k >= 0; k--) {
      const spots = this.waiting[k], { x, z, p } = spots[beat];
      if (!near(x, z) || gone.includes(p.slug)) continue;
      const m = model(p.slug);
      if (!m) continue;
      const inst = instance(p.slug, m, litLook);
      inst.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      const holder = new THREE.Group();
      holder.scale.setScalar(BODY_SCALE);
      holder.add(inst.root);
      this.shown.push({ spots, inst, holder, key: spots.loose !== spots.calm ? `folk ${p.slug}` : p.tent || p.who ? `folk ${p.at}` : undefined, face: 0, to: spots[beat], gone: 0, way: 0, step: false, back: false, seat: 0 });
      this.waiting.splice(k, 1);
    }
    for (const s of this.shown) {
      const to = s.spots[beat], p = to.p, at = s.holder.position;
      if (!near(to.x, to.z) || gone.includes(p.slug)) { s.holder.removeFromParent(); continue; }
      if (!s.holder.parent) { this.group.add(s.holder); at.set(to.x, to.y, to.z); s.face = to.face; s.to = to; s.seat = 0; s.props = p.props; }
      const m = model(p.slug)!, fx = Math.cos(to.face), fz = Math.sin(to.face);
      let dx = to.x - at.x, dz = to.z - at.z, left = Math.hypot(dx, dz);
      if (s.to !== to) {
        s.to = to; s.gone = 0; s.way = left; s.step = left < SIDESTEP;
        s.back = s.step && dx * fx + dz * fz < 0;
        s.seat = !s.step && p.up ? SEAT_FRONT : 0;
      }
      if (s.seat) {
        const sx = dx + fx * s.seat, sz = dz + fz * s.seat, d = Math.hypot(sx, sz);
        if (d > 0.02) { dx = sx; dz = sz; left = d; } else { s.seat = 0; s.step = s.back = true; }
      }
      const up = tentLit && !!p.tent, eyes = p.who && looks?.(p.who);
      let move = up ? 'standup' : (eyes?.speaks && p.says) || p.move, t: number, face = to.face;
      if (left > 0.02) {   // on the way there, with what they held
        const go = Math.min(left, (p.leap ? LEAP : WALK) * dt), c = m.meta.clips.walk;
        at.x += (dx / left) * go; at.z += (dz / left) * go;
        if (!s.seat) at.y += (to.y - at.y) * (go / left);
        s.gone += go;
        if (!s.step) face = Math.atan2(dz, dx);
        move = 'walk'; t = (s.gone / ((c.stride ?? 1) * BODY_SCALE) % 1) * c.duration;
        if (s.back) t = c.duration - t;
        if (p.leap) { at.y = to.y + LEAP_UP * Math.sin(Math.PI * Math.min(1, s.gone / s.way)); move = p.move; t = 0; }
      } else {
        at.set(to.x, to.y, to.z); s.props = p.props;
        const dur = m.meta.clips[move]?.duration ?? 1;
        t = up ? SAT_UP : p.sway ? p.sway[0] + (p.sway[1] - p.sway[0]) * (0.5 - 0.5 * Math.cos(now * Math.PI / (p.sway[1] - p.sway[0]))) : p.hold ?? Math.min((now + (p.from ?? 0)) % (dur + (p.rest ?? 0)), dur - 1e-3);
      }
      // the soldiers (they have other beats) turn to look at `watch` once they are standing or sat
      if (watch && s.spots.loose !== s.spots.calm && left <= 0.02) face = Math.atan2(watch.z - at.z, watch.x - at.x);
      if (eyes && left <= 0.02) face = Math.atan2(eyes.z - at.z, eyes.x - at.x);
      s.face += Math.atan2(Math.sin(face - s.face), Math.cos(face - s.face)) * (1 - Math.exp(-dt * 10));
      if (p.up === COT_TOP) tiltOnCot(s.holder, to.face - (p.turn ?? 0));
      s.holder.updateMatrixWorld(true);
      pose(s.inst, m, { move, t, face: s.face, flash: false, props: s.props, hl: p.tent ? 0.6 : s.key ? BLEND : undefined, now }, s.key);
    }
  }

  private clear(): void {
    for (const s of this.shown) s.inst.root.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.isMesh) for (const mat of [mesh.material].flat()) mat.dispose(); });
    this.group.clear();
    this.shown = []; this.waiting = []; this.built = null;
  }
}
