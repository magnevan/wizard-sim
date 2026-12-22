/**
 * The ring on the ground round a wizard below zero (sim sink.ts): violet as they sink, green while they are healed, gone
 * once they are out. It lies in the scene, so bodies cover it; the bar over them is hud-marks.ts's.
 */
import * as THREE from 'three';
import { KIND, MAX_SEATS, sinkOf, type World } from '@wizard-sim/sim';
import { tag } from '../census';

/** Health owed below zero, the violet of the panel's own debt bar (hud-style.ts); healing's green on the bar; and the ring's, deeper, as the scene's light washes it out. */
export const DEBT = '#a8389a', MENDED = '#c8fab0';
const RING_GREEN = '#4fdc55';
/** Ticks since the last healing that still count as being healed. */
export const healedNow = (w: World, d: number): boolean => { const k = sinkOf(w)!; return !k.out[d] && k.calm[d] < 12; };

/** u from the body's edge to the ring's, the widths of its colour and of its dark rim, and its height over the ground. */
const GAP = 0.75, WIDE = 0.09, RIM = 0.04, LIFT = 0.05;
const SEG = 48;
/** The most (u) the ring climbs or drops from the ground under its wizard: at a ledge it stays by them. */
const CLIMB = 0.5;
const DARK = new THREE.Color('#120e1a');

/** Two bands sharing no corners, the rim outside the colour, so each keeps its own flat colour. */
function band(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), idx: number[] = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEG * 4 * 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SEG * 4 * 3), 3));
  for (let j = 0; j < SEG; j++) {
    const n = (j + 1) % SEG;
    for (const o of [0, 2]) idx.push(j * 4 + o, n * 4 + o, j * 4 + o + 1, n * 4 + o, n * 4 + o + 1, j * 4 + o + 1);
  }
  g.setIndex(idx);
  return g;
}

interface Ring { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; x: number; y: number; loaded: number; green: boolean | null }

export class SunkRings {
  private rings: (Ring | null)[] = Array.from({ length: MAX_SEATS }, () => null);

  constructor(private parent: THREE.Object3D) {}

  hide(): void { for (const r of this.rings) r?.mesh.removeFromParent(); }

  /** Each frame: `at` is where a body is drawn, `ground` a sim point's place in the scene, `loaded` changes when the scene's ground does. */
  sync(w: World, now: number, at: (i: number) => readonly [number, number], ground: (x: number, y: number) => THREE.Vector3, loaded: number): void {
    const k = sinkOf(w), b = w.bodies;
    for (let d = 0; d < MAX_SEATS; d++) {
      // in the scene only while it shows, so it costs a frame nothing otherwise
      if (!k || b.kind[d] !== KIND.wizard || !b.downed[d] || k.out[d]) { this.rings[d]?.mesh.removeFromParent(); continue; }
      const r = (this.rings[d] ??= this.make()), [x, y] = at(d), green = healedNow(w, d);
      if (!r.mesh.parent) this.parent.add(r.mesh);
      if (loaded !== r.loaded || !(Math.hypot(x - r.x, y - r.y) < 0.005)) { r.loaded = loaded; this.lay(r, x, y, b.r[d] + GAP, ground); }
      if (green !== r.green) this.paint(r, green);
      r.mesh.material.opacity = 0.8 + 0.2 * Math.sin(now / 200);
    }
  }

  private make(): Ring {
    const mesh = new THREE.Mesh(band(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 1; // over water and contact shadows, whatever the order they sort in
    tag(mesh, 'effects');
    return { mesh, x: NaN, y: NaN, loaded: NaN, green: null };
  }

  /** On the ground all the way round, so the ring follows a slope. Heights come in steps, so each angle takes the highest of itself and its neighbours. */
  private lay(r: Ring, x: number, y: number, R: number, ground: (x: number, y: number) => THREE.Vector3): void {
    r.x = x; r.y = y;
    const p = r.mesh.geometry.attributes.position as THREE.BufferAttribute, mid = ground(x, y), radii = [R - WIDE, R, R, R + RIM];
    const rim = Array.from({ length: SEG }, (_, j) => { const a = (j / SEG) * Math.PI * 2; return ground(x + Math.cos(a) * R, y + Math.sin(a) * R); });
    const high = rim.map((g, j) => Math.min(mid.y + CLIMB, Math.max(mid.y - CLIMB, g.y, rim[(j + 1) % SEG].y, rim[(j + SEG - 1) % SEG].y)));
    rim.forEach((g, j) => radii.forEach((q, o) => p.setXYZ(j * 4 + o, mid.x + (g.x - mid.x) * q / R, high[j] + LIFT, mid.z + (g.z - mid.z) * q / R)));
    p.needsUpdate = true;
  }

  private paint(r: Ring, green: boolean): void {
    r.green = green;
    const c = r.mesh.geometry.attributes.color as THREE.BufferAttribute, col = new THREE.Color(green ? RING_GREEN : DEBT);
    for (let i = 0; i < c.count; i++) { const q = i % 4 < 2 ? col : DARK; c.setXYZ(i, q.r, q.g, q.b); }
    c.needsUpdate = true;
  }
}
