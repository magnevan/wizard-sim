/**
 * The west road's lamps, which go out one after another towards the court (sim bend.ts lampOut): each flares violet, throws that light on
 * the ground round it, gutters and is dark; the academy's other street lamps go with the last of them. From then on violet light from the
 * court wavers over the west gate's stair, until the ring there hangs right again. Read from the world each frame, as the infirmary road's are (road-out.ts). why: design/2026-12-24-the-wagons-and-the-bend
 */
import * as THREE from 'three';
import { BS_BEND, MAX_SEATS, RING_PHASE, RS, lampOut, markerOf, ringPhase, westLamps, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { INFIRMARY_LAMPS, ROAD_GLASS, ROAD_HALO, softPuff } from '../world/kit-lights';

const DARK = 0.03, WARM = new THREE.Color(0xffb45a), VIOLET = new THREE.Color(0xa050ff), WHITE = new THREE.Color(0xffffff);
/** s it takes to turn, to flare, and to be gone. */
const TURNS = 0.18, GONE = 1.15;

/** How bright a lamp is `s` seconds after it went, and how violet, both 0 to 1 and over; negative: it burns. */
export function guttering(s: number): { level: number; violet: number } {
  if (s < 0) return { level: 1, violet: 0 };
  if (s >= GONE) return { level: DARK, violet: 1 };
  const k = s / GONE;
  return { level: DARK + (1 - k) * (1 + 1.5 * Math.sin(Math.PI * Math.min(1, k * 1.8))) * (s > 0.5 && Math.sin(s * 52) > 0.2 ? 0.3 : 1), violet: Math.min(1, s / TURNS) };
}

/** Is the whole west road dark, and every street lamp with it? */
export const lampsOut = (w: World): boolean => !!w.bend && w.bend.state[BS_BEND.out] > 0 && lampOut(w, westLamps(w.def).length - 1) > 0.5;

type Ground = (x: number, y: number) => THREE.Vector3;
/** u to the nearest wizard within which the violet light is drawn, and how high a lantern hangs. */
const NEAR = 40, LANTERN = 3.9;
/** The light from the court, from the marker west-gate at the foot of the stair: u across and down, u over the ground there (`by`: over that point's), u wide, how strong; `flat` lies on the floor and goes up and down with it. */
const GATE: readonly { at: readonly [number, number]; by?: readonly [number, number]; up: number; wide: number; most: number; flat?: boolean }[] = [
  { at: [9.5, 5], up: 0.14, wide: 24, most: 0.46, flat: true }, { at: [1, -16], up: 0.14, wide: 13, most: 0.34, flat: true },
  { at: [0, -7], by: [0, -7], up: 0.6, wide: 8, most: 0.22 },
  { at: [7.5, 2], up: 1.2, wide: 5, most: 0.34 }, { at: [12, 5], up: 1, wide: 8, most: 0.3 },

];
const LIGHT = 0x7d35ea;

export class WestLamps {
  private group = tag(new THREE.Group(), 'ground');
  private flare: THREE.Sprite[] = [];
  private pool: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private gate: (THREE.Sprite | THREE.Mesh)[] = [];
  /** The lamps' places and the gate's, looked up once for a map. */
  private map: { def: World['def']; l: ReturnType<typeof westLamps>; g: ReturnType<typeof markerOf> } | null = null;
  constructor(private parent: THREE.Object3D) { this.group.name = 'west-lamps'; }

  // (blended over what is behind it, not added to it: added to snow in the sun it would not show)
  private sprite(): THREE.Sprite { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softPuff(), color: LIGHT, transparent: true, depthWrite: false })); s.raycast = () => {}; this.group.add(s); return s; }
  private disc(): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softPuff(), color: LIGHT, transparent: true, depthWrite: false }));
    m.raycast = () => {}; this.group.add(m); return m;
  }

  /** A disc `wide` u across round (x, y) that follows the ground: a flat one is cut off where a step or the next paving begins. */
  private draped(ground: Ground, x: number, y: number, wide: number): THREE.Mesh {
    const m = this.disc(), geo = new THREE.PlaneGeometry(1, 1, 32, 32).rotateX(-Math.PI / 2), pos = geo.attributes.position, mid = ground(x, y);
    const [xx, xy] = [ground(x + 1, y), ground(x, y + 1)];   // (one u each way in the picture's own measure)
    for (let i = 0; i < pos.count; i++) pos.setY(i, (ground(x + (pos.getX(i) * wide) / (xx.x - mid.x), y + (pos.getZ(i) * wide) / (xy.z - mid.z)).y - mid.y) / wide);
    m.geometry.dispose(); m.geometry = geo;
    return m;
  }

  sync(w: World, alpha: number, ground: Ground): void {
    if (this.map?.def !== w.def) this.map = { def: w.def, l: westLamps(w.def), g: markerOf(w.def, 'west-gate') };
    const { l, g } = this.map, at = l.map((_, k) => lampOut(w, k)), b = w.bodies;
    at.forEach((s, k) => {
      const { level, violet } = guttering(s), m = ROAD_GLASS[INFIRMARY_LAMPS + k], h = ROAD_HALO[INFIRMARY_LAMPS + k];
      m.emissiveIntensity = level * 1.5; m.emissive.copy(WHITE).lerp(VIOLET, violet);
      h.color.copy(WARM).lerp(VIOLET, violet); h.opacity = level > DARK ? Math.min(1, level * 0.6) : 0; h.visible = h.opacity > 0;
    });
    const near = (x: number, y: number): boolean => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && Math.hypot(b.x[s] - x, b.y[s] - y) < NEAR) return true; return false; };
    const k = at.findIndex((s) => s >= 0 && s < GONE), lit = !!g && at.length > 0 && at[at.length - 1] >= 0 && near(g.x, g.y);
    if (k < 0 && !lit) { this.hide(); return; }
    if (!this.group.parent) this.parent.add(this.group);
    if (!this.flare.length) { this.flare.push(this.sprite()); this.pool.push(this.disc()); }
    const now = (w.clock[0] + alpha) / 60, f = this.flare[0], p = this.pool[0];
    f.visible = p.visible = k >= 0;
    if (k >= 0) {
      const { level } = guttering(at[k]), o = ground(l[k][0], l[k][1]);
      f.position.set(o.x, o.y + LANTERN, o.z + 0.1); f.scale.setScalar(4 + level * 1.6); f.material.opacity = Math.min(0.8, level * 0.36);
      p.position.set(o.x, o.y + 0.08, o.z); p.scale.setScalar(10); p.material.opacity = Math.min(0.6, level * 0.28);
    }
    if (lit && !this.gate.length) for (const q of GATE) { const [ux, uy] = q.by ?? q.at, o = ground(g!.x + q.at[0], g!.y + q.at[1]), s = q.flat ? this.draped(ground, g!.x + q.at[0], g!.y + q.at[1], q.wide) : this.sprite(); s.position.set(o.x, ground(g!.x + ux, g!.y + uy).y + q.up, o.z); s.scale.setScalar(q.wide); this.gate.push(s); }
    const mended = w.ring && ringPhase(w) === RING_PHASE.mended ? w.ring.state[RS.t] / 60 : 0, come = lit ? Math.min(1, at[at.length - 1] / 1.5) * Math.max(0, 1 - mended / 1.5) : 0;
    this.gate.forEach((s, j) => { s.visible = lit; (s.material as THREE.SpriteMaterial).opacity = GATE[j].most * come * (0.72 + 0.2 * Math.sin(now * 2.1 + j) + 0.12 * Math.sin(now * 7.3 + j * 2.6)); });
  }

  hide(): void { this.group.removeFromParent(); }
}
