/**
 * The west road's lamps, which go out one after another towards the court (sim bend.ts lampOut): each flares violet, throws that light on
 * the ground round it, gutters and is dark; the academy's other street lamps go with the last of them. What shows the way on from there is
 * way-cracks.ts. Read from the world each frame, as the infirmary road's are (road-out.ts). why: design/2026-12-24-the-wagons-and-the-bend
 */
import * as THREE from 'three';
import { BS_BEND, lampOut, westLamps, type World } from '@wizard-sim/sim';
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
/** How high a lantern hangs, u. */
const LANTERN = 3.9;
const LIGHT = 0x7d35ea;

export class WestLamps {
  private group = tag(new THREE.Group(), 'ground');
  private flare: THREE.Sprite[] = [];
  private pool: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  /** The lamps' places, looked up once for a map. */
  private map: { def: World['def']; l: ReturnType<typeof westLamps> } | null = null;
  constructor(private parent: THREE.Object3D) { this.group.name = 'west-lamps'; }

  // (blended over what is behind it, not added to it: added to snow in the sun it would not show)
  private sprite(): THREE.Sprite { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softPuff(), color: LIGHT, transparent: true, depthWrite: false })); s.raycast = () => {}; this.group.add(s); return s; }
  private disc(): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softPuff(), color: LIGHT, transparent: true, depthWrite: false }));
    m.raycast = () => {}; this.group.add(m); return m;
  }

  sync(w: World, alpha: number, ground: Ground): void {
    if (this.map?.def !== w.def) this.map = { def: w.def, l: westLamps(w.def) };
    const { l } = this.map, at = l.map((_, k) => lampOut(w, k));
    at.forEach((s, k) => {
      const { level, violet } = guttering(s), m = ROAD_GLASS[INFIRMARY_LAMPS + k], h = ROAD_HALO[INFIRMARY_LAMPS + k];
      m.emissiveIntensity = level * 1.5; m.emissive.copy(WHITE).lerp(VIOLET, violet);
      h.color.copy(WARM).lerp(VIOLET, violet); h.opacity = level > DARK ? Math.min(1, level * 0.6) : 0; h.visible = h.opacity > 0;
    });
    const k = at.findIndex((s) => s >= 0 && s < GONE);
    if (k < 0) { this.hide(); return; }
    if (!this.group.parent) this.parent.add(this.group);
    if (!this.flare.length) { this.flare.push(this.sprite()); this.pool.push(this.disc()); }
    const f = this.flare[0], p = this.pool[0], { level } = guttering(at[k]), o = ground(l[k][0], l[k][1]);
    f.position.set(o.x, o.y + LANTERN, o.z + 0.1); f.scale.setScalar(4 + level * 1.6); f.material.opacity = Math.min(0.8, level * 0.36);
    p.position.set(o.x, o.y + 0.08, o.z); p.scale.setScalar(10); p.material.opacity = Math.min(0.6, level * 0.28);
  }

  hide(): void { this.group.removeFromParent(); }
}
