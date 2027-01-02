/**
 * Two ways to light a place indoors, on trial in the barrow (?indoorlight=, and the room its checkpoint `light` opens: light-panel.ts). In both
 * the lamps' light lies on the floor plan (floor-light.ts), stopped by walls and shut doors. `lamps` works it out when a lamp or a door changes,
 * and spells and whatever moves light with the pool's point lights, through walls as well; `cascades` does all of it again each frame.
 * why: code/2027-01-02-light-on-the-floor-plan
 */
import * as THREE from 'three';
import { CELL, KIND, MAX_SEATS, inBarrow, inLightRoom, type World } from '@wizard-sim/sim';
import { opt } from '../dev-options';
import { MOOD, MOOD_U } from '../world/mood';
import type { BarrowView } from './barrow';
import { FloorLight, type FloorLamp } from './floor-light';
import type { FxStage } from './fx/stage';
import type { SpellLights } from './fx/lights';

export type IndoorWay = 'lamps' | 'cascades';
/** How this world is lit by the trial, if it is. */
export function indoorWay(w: World): IndoorWay | undefined {
  if (!inBarrow(w)) return undefined;
  const asked = opt('indoorlight'), way = asked === 'lamps' || asked === 'cascades' ? asked : undefined;
  return inLightRoom(w) ? TRIAL.way ?? way ?? 'lamps' : way;
}

/** What somebody has put in the light room: lamps (sim u), and whether one goes round the pillars. */
export const TRIAL = {
  /** The way chosen there (none yet: ?indoorlight=, or lamps); the barrow's fights don't ask for it. */
  way: undefined as IndoorWay | undefined,
  lamps: [] as { x: number; y: number; color: number }[], roams: false,
  /** What the light on the floor plan last cost the graphics card, ms (NaN: not known yet), and whether this browser can say. */
  ms: NaN, tells: true,
};
/** As many as the floor plan has room for beside the barrow's own and the spells. */
export const MOST_LAMPS = 8;
/** Does rock stand at (x, y), u? */
const rockAt = (w: World, x: number, y: number): boolean => (w.def.terrain[Math.floor((y + w.def.h / 2) / CELL)]?.[Math.floor((x + w.def.w / 2) / CELL)] ?? '#') === '#';
/** A free spot for a lamp beside (x, y), clear of rock and of the other lamps: a spot of the floor plan takes the light of one alone. */
export function lampSpot(w: World, x: number, y: number): [number, number] | undefined {
  for (const d of [1, 1.8, 2.6]) for (let k = 0; k < 12; k++) {
    const a = (k / 12) * 2 * Math.PI, X = x + d * Math.cos(a), Y = y + d * Math.sin(a);
    if ([[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].some(([dx, dy]) => rockAt(w, X + dx, Y + dy)) || TRIAL.lamps.some((l) => Math.hypot(l.x - X, l.y - Y) < 0.95)) continue;
    return [X, Y];
  }
  return undefined;
}
/** The lamp that goes round: its path's middle and half width, u, s for a round, and its light. */
const ROAM = { x: 6, y: -8.5, rx: 9.5, ry: 4.5, round: 14, color: 0xffe2b0, up: 1.5 };
/** What a lamp somebody puts there gives to the floor plan: more than the barrow's own, which stand against a wall that throws their light back. */
const PUT = 50;
/** What is carried and cast gives to the floor plan, and the share of a spell's light that its own point light keeps then. */
const CARRIED = 6, SPELL = 1.7, KEPT = 0.35;
/** A moving lamp as a point light, where the floor plan isn't worked out each frame. */
const AS_POINT = { k: 30, range: 13, decay: 1.3 };

export class IndoorLight {
  private floor: FloorLight | null = null;
  private lamps: FloorLamp[] = []; private doors: [number, number, number, number][] = [];
  private live = false; private on = false; private key = '';
  private readonly shown = new THREE.Group();
  private readonly timer = new PassTimer();

  constructor(private readonly scene: THREE.Object3D, stage: FxStage, private readonly lights: SpellLights) {
    stage.before.add(this.before);
  }

  private readonly before = (r: THREE.WebGLRenderer): void => {
    if (!this.on || !this.floor) return;
    const key = this.live ? '' : JSON.stringify([this.lamps.map((l) => [l.x, l.y, l.color.r, l.color.b]), this.doors]);
    if (this.live || key !== this.key) {
      this.key = key;
      // (the light walls throw back is the last picture's, so one that is worked out once takes a few rounds)
      if (this.live) { this.timer.begin(r); this.floor.render(r, this.lamps, this.doors); this.timer.end(); } else for (let k = 0; k < 4; k++) this.floor.render(r, this.lamps, this.doors);
    }
    TRIAL.ms = this.live ? this.timer.ms : 0; TRIAL.tells = this.timer.tells;
    MOOD_U.mdLamp.value = this.floor.map;
  };

  /** Every frame, once the barrow stands. `at`: where a seat's wizard is drawn. */
  sync(w: World, t: number, barrow: BarrowView, ground: (x: number, y: number) => THREE.Vector3, at: (s: number) => readonly [number, number]): void {
    const way = indoorWay(w), { def } = w;
    if (!way || !MOOD.local) { this.off(); return; }
    this.on = true; this.live = way === 'cascades'; this.lights.share = this.live ? KEPT : 1;
    this.floor ??= new FloorLight(def.w, def.h, (x, y) => rockAt(w, x - def.w / 2, y - def.h / 2));
    const [ox, oz] = barrow.corner(w); this.floor.box(ox, oz, MOOD_U.mdLampBox.value);
    const put = (x: number, y: number, color: THREE.Color, r = 0.3): void => { this.lamps.push({ x: x + def.w / 2, y: y + def.h / 2, r, color }); };
    this.lamps = barrow.lamps(w); this.doors = barrow.shutDoors(w);

    const mine = inLightRoom(w), stand: { x: number; y: number; up: number; color: number }[] = [];
    if (mine) for (const l of TRIAL.lamps) { put(l.x, l.y, new THREE.Color(l.color).multiplyScalar(PUT)); stand.push({ ...l, up: 0 }); }
    if (mine && TRIAL.roams) {
      const a = (t / ROAM.round) * 2 * Math.PI, x = ROAM.x + ROAM.rx * Math.cos(a), y = ROAM.y + ROAM.ry * Math.sin(a);
      stand.push({ x, y, up: ROAM.up, color: ROAM.color });
      if (this.live) put(x, y, new THREE.Color(ROAM.color).multiplyScalar(PUT)); else { const p = ground(x, y); p.y += ROAM.up + 0.3; this.lights.glow(p, ROAM.color, AS_POINT.k, AS_POINT.range, AS_POINT.decay); }
    }
    this.show(stand, ground);
    if (!this.live) return;
    for (let s = 0; s < MAX_SEATS; s++) if (w.bodies.kind[s] === KIND.wizard && w.seats.active[s]) { const [x, y] = at(s); put(x, y, new THREE.Color(0xffc890).multiplyScalar(CARRIED)); }
    const o = this.lights.group.parent?.position ?? this.lights.group.position;
    for (const q of this.lights.asked) this.lamps.push({ x: q.x + o.x - ox, y: q.z + o.z - oz, r: 0.35, color: q.color.clone().multiplyScalar(q.intensity * SPELL) });
  }

  /** The lamps somebody put there: a small post with a bright head. */
  private show(stand: readonly { x: number; y: number; up: number; color: number }[], ground: (x: number, y: number) => THREE.Vector3): void {
    const g = this.shown;
    if (!g.parent) { g.name = 'trial-lamps'; this.scene.add(g); }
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

  off(): void {
    if (!this.on) return;
    this.on = false; this.key = ''; this.lights.share = 1; this.shown.removeFromParent();
  }
}
const HEAD = new THREE.BoxGeometry(0.34, 0.34, 0.34).translate(0, 1.05, 0), POST = new THREE.CylinderGeometry(0.07, 0.16, 0.9, 6).translate(0, 0.45, 0), IRON = new THREE.MeshBasicMaterial({ color: 0x15131a });

/** The graphics card's time for one pass, ms, smoothed; its answers come some frames late. Only one thing can be timed at once, so it stands back while the profiler or the heat map times the frame. */
class PassTimer {
  ms = NaN; tells = true;
  private q: WebGLQuery | null = null; private open = false;
  begin(r: THREE.WebGLRenderer): void {
    const gl = (this.gl ??= r.getContext() as WebGL2RenderingContext), ext = (this.ext ??= gl.getExtension('EXT_disjoint_timer_query_webgl2') as Ext | null);
    this.tells = !!ext;
    if (!ext || gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) return;
    if (this.q) {
      if (!gl.getQueryParameter(this.q, gl.QUERY_RESULT_AVAILABLE)) return;
      const ms = (gl.getQueryParameter(this.q, gl.QUERY_RESULT) as number) / 1e6;
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) this.ms = Number.isNaN(this.ms) ? ms : this.ms + (ms - this.ms) * 0.08;
    }
    this.q ??= gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, this.q!); this.open = true;
  }
  end(): void { if (this.open) { this.gl!.endQuery(this.ext!.TIME_ELAPSED_EXT); this.open = false; } }
  private gl: WebGL2RenderingContext | null = null; private ext: Ext | null = null;
}
interface Ext { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }
