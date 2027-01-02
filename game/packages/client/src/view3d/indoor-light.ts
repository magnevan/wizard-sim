/**
 * The light of every place indoors: the barrow, and the places that fights have of their own (places.ts). Lamps, spells, and the small light each
 * wizard gives off lie on the floor plan (floor-light.ts), worked out anew each frame: walls, shut doors and everybody stop it. Its strengths can be
 * tried with sliders in the barrow's room for it, and in the other places with ?lightpanel (light-panel.ts).
 * why: code/2027-01-02-light-on-the-floor-plan
 */
import * as THREE from 'three';
import { CELL, KIND, MAX_BODIES, MAX_SEATS, inBarrow, inLightRoom, type World } from '@wizard-sim/sim';
import { optOn } from '../dev-options';
import { MOOD, MOOD_U, levelOf, skyOf, type Mood } from '../world/mood';
import { lookOf } from './places';
import { FloorLight, type FloorLamp, type LitPlace, type Seen } from './floor-light';
import type { FxStage } from './fx/stage';
import type { SpellLights } from './fx/lights';

/** Is this world under a roof, and lit by this? */
export const underRoof = (w: World): boolean => inBarrow(w) || !!lookOf(w);
/** Are the panel's sliders for this world: in the light room, and in a fight's own place with ?lightpanel? */
export const hasPanel = (w: World): boolean => inLightRoom(w) || (!!lookOf(w) && optOn('lightpanel'));

/** The light a mood has over the whole place, as the sliders have it: what comes from above with its shadows, and what is everywhere. */
export function lightRoom(w: World, m: Mood, scene: THREE.Scene, sun: THREE.DirectionalLight): void {
  const mine = hasPanel(w), k = mine ? TUNE.k : AS_IT_IS, sky = skyOf(scene), level = levelOf(m);
  sun.intensity = m.sun * level * k.above; sun.shadow.intensity = mine && !TUNE.shadows ? 0 : 1 - (m.shadowLift ?? 0);
  if (sky) sky.intensity = m.hemi * level * k.even;
}

/** What somebody has done with the panel: lamps put down (sim u), and whether one goes round the light room's pillars. */
export const TUNE = {
  lamps: [] as { x: number; y: number; color: number }[], roams: false,
  /** What the light on the floor plan last cost the graphics card, ms (NaN: not known yet), and whether this browser can say. */
  ms: NaN, tells: true,
  /** Multiples of each light (1: as it is). */
  k: { lamps: 1, put: 1, wizards: 1, spells: 1, back: 1, above: 1, even: 1 },
  /** Does the light from above throw shadows? */
  shadows: true,
  /** Is the floor plan worked out in two halves, a new one every other frame? */
  halves: false,
};
export type RoomLight = keyof typeof TUNE.k;
const AS_IT_IS: Readonly<Record<RoomLight, number>> = { ...TUNE.k };
/** As many as the floor plan has room for beside the place's own and the spells. */
export const MOST_LAMPS = 8;
/** Does rock stand at (x, y), u? */
const rockAt = (w: World, x: number, y: number): boolean => (w.def.terrain[Math.floor((y + w.def.h / 2) / CELL)]?.[Math.floor((x + w.def.w / 2) / CELL)] ?? '#') === '#';
/** The place that is lit now, when it isn't the barrow. */
let own: LitPlace | undefined;
/** A free spot for a lamp beside (x, y), clear of rock and of the other lamps: a spot of the floor plan takes the light of one alone. */
export function lampSpot(w: World, x: number, y: number): [number, number] | undefined {
  const rock = (X: number, Y: number): boolean => (own ? own.solid(X - own.from[0], Y - own.from[1]) : rockAt(w, X, Y));
  for (const d of [1, 1.8, 2.6]) for (let k = 0; k < 12; k++) {
    const a = (k / 12) * 2 * Math.PI, X = x + d * Math.cos(a), Y = y + d * Math.sin(a);
    if ([[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].some(([dx, dy]) => rock(X + dx, Y + dy)) || TUNE.lamps.some((l) => Math.hypot(l.x - X, l.y - Y) < 0.95)) continue;
    return [X, Y];
  }
  return undefined;
}
/** The lamp that goes round: its path's middle and half width, u, s for a round, and its light. */
const ROAM = { x: 6, y: -8.5, rx: 9.5, ry: 4.5, round: 14, color: 0xffe2b0, up: 1.5 };
/** What a lamp somebody puts there gives to the floor plan: more than the barrow's own, which stand against a wall that throws their light back. */
const PUT = 50;
/** How fast lamplight on a wall fades away from the height its lamps hang at (mood.ts mdLampUp). */
const FADES = 0.25;
/** What is carried and cast gives to the floor plan, and the share of a spell's light that its own point light keeps then. */
const CARRIED = 5, SPELL = 1.1, KEPT = 0.35;
/** A body stops light with this share of its radius, and at most so much, u: what it's drawn with looks the light up 0.4 u off its middle (mood.ts), which has to lie outside. */
const TALL = 3, STOPS = 0.8, STOPS_MOST = 0.34;

export class IndoorLight {
  private floor: FloorLight | null = null;
  private lamps: FloorLamp[] = []; private doors: [number, number, number, number][] = [];
  private bodies: [number, number, number][] = [];
  private seen: Seen | undefined; private corner: readonly [number, number] = [0, 0];
  private of: unknown = null; private on = false; private mine = false;
  private readonly shown = new THREE.Group();
  private readonly timer = new PassTimer();
  /** Does the light stay as it is, none of it worked out (scripts/indoor-light-cost.mjs times a picture so)? */
  held = false;

  /** `halves`: half of the work in each picture, for cards that may be weak. */
  constructor(private readonly scene: THREE.Object3D, private readonly stage: FxStage, private readonly lights: SpellLights, private readonly halves = false) {
    stage.before.add(this.before);
  }

  private readonly before = (r: THREE.WebGLRenderer): void => {
    if (!this.on || !this.floor) return;
    if (!this.held) {
      if (this.mine) this.timer.begin(r);
      this.floor.render(r, this.lamps, this.doors, this.bodies, this.seen, this.k.back, this.halves || (this.mine && TUNE.halves));
      if (this.mine) { this.timer.end(); TUNE.ms = this.timer.ms; TUNE.tells = this.timer.tells; }
    }
    MOOD_U.mdLamp.value = this.floor.map; this.floor.box(...this.corner, MOOD_U.mdLampBox.value);
  };

  private k: Readonly<Record<RoomLight, number>> = AS_IT_IS;
  /** Every frame, once the place stands. `at`: where a body is drawn; `seen`: the floor in view, in the scene. */
  sync(w: World, t: number, place: LitPlace, ground: (x: number, y: number) => THREE.Vector3, at: (i: number) => readonly [number, number], seen: Seen | undefined): void {
    const mine = (this.mine = hasPanel(w)), k = (this.k = mine ? TUNE.k : AS_IT_IS);
    if (!MOOD.local) { this.off(); return; }
    const gain = place.gain ?? 1;
    this.on = true; this.lights.share = KEPT; this.lights.spells = k.spells;
    if (this.of !== place.of) {
      // (what was put down in the last place stands in the walls of this one)
      if (this.of) TUNE.lamps.length = 0;
      this.floor?.dispose(); this.floor = new FloorLight(...place.size, place.solid); this.of = place.of;
    }
    MOOD_U.mdLampUp.value.set(ground(w.starts[0][0], w.starts[0][1]).y + (place.hang ?? 0), place.hang ? FADES : 0);
    own = inBarrow(w) ? undefined : place;
    const [ox, oz] = (this.corner = place.corner), [fx, fy] = place.from; this.seen = seen && { ...seen, x: seen.x - ox, top: seen.top - oz, bottom: seen.bottom - oz + TALL };
    const put = (x: number, y: number, color: THREE.Color, r = 0.3): void => { this.lamps.push({ x: x - fx, y: y - fy, r, color }); };
    this.lamps = k.lamps > 0 ? place.lamps() : []; for (const l of this.lamps) l.color.multiplyScalar(k.lamps); this.doors = place.shut();

    const stand: { x: number; y: number; up: number; color: number }[] = [];
    if (mine) for (const l of TUNE.lamps) { put(l.x, l.y, new THREE.Color(l.color).multiplyScalar(PUT * k.put)); stand.push({ ...l, up: 0 }); }
    if (inLightRoom(w) && TUNE.roams) {
      const a = (t / ROAM.round) * 2 * Math.PI, x = ROAM.x + ROAM.rx * Math.cos(a), y = ROAM.y + ROAM.ry * Math.sin(a);
      stand.push({ x, y, up: ROAM.up, color: ROAM.color });
      put(x, y, new THREE.Color(ROAM.color).multiplyScalar(PUT * k.put));
    }
    this.show(stand, ground);
    const held = this.lamps.length;
    for (let s = 0; s < MAX_SEATS; s++) if (w.bodies.kind[s] === KIND.wizard && w.seats.active[s]) { const [x, y] = at(s); put(x, y, new THREE.Color(0xffc890).multiplyScalar(CARRIED * gain * k.wizards * MOOD.carryK)); }
    // (a wizard's own light stands for them, and stops the others' as well)
    const b = w.bodies; this.bodies = [];
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] && b.hp[i] > 0) { const [x, y] = at(i); this.bodies.push([x - fx, y - fy, Math.min(STOPS_MOST, b.r[i] * STOPS)]); }
    const o = this.lights.group.parent?.position ?? this.lights.group.position;
    // (a spot takes the light of one alone: the many of one spell, and a wizard's own with what they cast on themselves, go there as one)
    const cast = this.lamps.slice(held);
    for (const q of this.lights.asked) {
      const x = q.x + o.x - ox, y = q.z + o.z - oz, color = q.color.clone().multiplyScalar(q.intensity * SPELL * gain), by = cast.find((l) => Math.hypot(l.x - x, l.y - y) < l.r);
      if (by) by.color.add(color); else cast.push({ x, y, r: 0.35, color });
    }
    this.lamps.splice(held, Infinity, ...cast);
  }

  /** The lamps somebody put there: a small post with a bright head. */
  private show(stand: readonly { x: number; y: number; up: number; color: number }[], ground: (x: number, y: number) => THREE.Vector3): void {
    const g = this.shown;
    if (!g.parent) { g.name = 'panel-lamps'; this.scene.add(g); }
    while (g.children.length < stand.length) {
      const head = new THREE.Mesh(HEAD, new THREE.MeshBasicMaterial()), post = new THREE.Mesh(POST, IRON);
      for (const m of [head, post]) m.raycast = () => {};
      g.add(new THREE.Group().add(head, post));
    }
    g.children.forEach((o, k) => {
      const l = stand[k]; o.visible = !!l;
      if (!l) return;
      o.position.copy(ground(l.x, l.y)).y += l.up; (o.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.color.setHex(l.color).multiplyScalar(1.15); o.children[1].visible = !l.up;
    });
  }

  dispose(): void { this.off(); this.stage.before.delete(this.before); this.floor?.dispose(); this.floor = null; }
  off(): void {
    if (!this.on) return;
    this.on = false; this.lights.share = this.lights.spells = 1; this.shown.removeFromParent();
  }
}
const HEAD = new THREE.BoxGeometry(0.34, 0.34, 0.34).translate(0, 1.05, 0), POST = new THREE.CylinderGeometry(0.07, 0.16, 0.9, 6).translate(0, 0.45, 0), IRON = new THREE.MeshBasicMaterial({ color: 0x15131a });

/** The graphics card's time for one pass, ms, smoothed; its answers come some frames late. Only one thing can be timed at once, so it stands back while the profiler or the heat map times the frame. */
class PassTimer {
  ms = NaN; tells = true;
  private q: WebGLQuery | null = null; private open = false;
  /** Which of two passes in a row is timed next: when the work is done in halves they cost unlike, and each has to count. */
  private turn = 0; private passes = 0;
  begin(r: THREE.WebGLRenderer): void {
    const gl = (this.gl ??= r.getContext() as WebGL2RenderingContext), ext = (this.ext ??= gl.getExtension('EXT_disjoint_timer_query_webgl2') as Ext | null);
    this.tells = !!ext; this.passes++;
    if (!ext || gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) return;
    if (this.q) {
      if (!gl.getQueryParameter(this.q, gl.QUERY_RESULT_AVAILABLE)) return;
      const ms = (gl.getQueryParameter(this.q, gl.QUERY_RESULT) as number) / 1e6;
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) this.ms = Number.isNaN(this.ms) ? ms : this.ms + (ms - this.ms) * 0.08;
    }
    if (this.passes % 2 !== this.turn) return;
    this.turn = 1 - this.turn; this.q ??= gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, this.q!); this.open = true;
  }
  end(): void { if (this.open) { this.gl!.endQuery(this.ext!.TIME_ELAPSED_EXT); this.open = false; } }
  private gl: WebGL2RenderingContext | null = null; private ext: Ext | null = null;
}
interface Ext { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }
