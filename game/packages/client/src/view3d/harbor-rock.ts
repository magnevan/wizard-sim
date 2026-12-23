/**
 * The harbor's second trouble, drawn (sim harbor.ts): the lighthouse on its rock throwing lightning at the sea and at the low
 * end of its own rock, its crystal, and the ice over the cliff road's foot, which steams under Fire, drips once the store is
 * calm and sinks away when it melts. Bolts and ice are worked out from the sim's clock and state, so every screen
 * shows the same ones and a rollback needs nothing undone. Nobody is hurt by them yet. Nothing is in the scene while nobody is near.
 * why: design/2026-12-23-the-lighthouse-rock
 */
import * as THREE from 'three';
import { BAY, ICE_PHASE, IS, MAX_SEATS, T, byStore, harborPhase, markerOf, roadIced, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { kitModel, yOf, type Inst, type KitData } from '../world/kit-render';
import { BoltBatch, channel, fadeOf, segsFor, strikeStrands } from './fx/lightning';
import { hash, type V3 } from './fx/math';
import { simX, simY } from './scene-map';

/** u from the lighthouse to the nearest wizard within which it is drawn: from the quay's far end its bolts still come into view. */
const NEAR = 150;
/** Its lantern's height over its foot, u, and how far out from its middle a bolt leaves it. */
const LANTERN = 21.5, RIM = 3.1;
/** s between bolts, and how long one is seen. */
const EVERY = 1.7, FADE = 0.85;
/** Where they come down, u from the store's crystal: in the sea between the quay and the rock, north and south of the gap's own line, and on the low wet end of the rock. Never on the ice, and never on the dry rise. */
export const STRUCK: readonly (readonly [number, number])[] = [[-25, 38], [-50, 49], [-34, 42], [-28, 66], [-56, 50], [-44, 35], [-24, 43], [-60, 30], [-38, 63], [-47, 50], [-30, 36], [-86, 72]];
/** Puffs of steam at once over the ice, and drops that fall from it. */
const PUFFS = 14, DROPS = 26;
/** The crystal's glass and its glow, far bluer than they are to look: the golden light warms both to violet. */
const GLASS = new THREE.Color(0x4a3cff), VIOLET = new THREE.Color(0x3d1cff);

const ease = (k: number): number => { const e = Math.max(0, Math.min(1, k)); return e * e * (3 - 2 * e); };

/** The nth bolt: when it falls, s on the sim's clock, and where, as a number in STRUCK. */
export function bolt(n: number): { at: number; spot: number } {
  return { at: (n + 0.7 * hash(n * 1.7)) * EVERY, spot: Math.floor(hash(n * 3.1 + 0.4) * STRUCK.length) % STRUCK.length };
}

/** Camera-facing puffs or drops over a box, each on its own beat: a quad an instance, moved in the shader. */
function motes(n: number, size: readonly [number, number, number], vertex: string, fragment: string): { mesh: THREE.Mesh; u: { uTime: THREE.IUniform<number>; uK: THREE.IUniform<number> } } {
  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1), u = { uTime: { value: 0 }, uK: { value: 0 }, uSize: { value: new THREE.Vector3(...size) } };
  g.index = quad.index; g.setAttribute('position', quad.getAttribute('position')); g.setAttribute('uv', quad.getAttribute('uv'));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n * 3 }, (_, i) => hash(i * 2.3 + 1))), 3));
  g.instanceCount = n;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aSeed; uniform float uTime, uK; uniform vec3 uSize; varying vec2 vUv; varying float vA; void main() { vUv = uv; vec3 p; vec2 s; ${vertex} vec4 v = viewMatrix * (modelMatrix * vec4(p, 1.)); v.xy += position.xy * s; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec2 vUv; varying float vA; void main() { float d = length(vUv - .5) * 2.; ${fragment} }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false;
  return { mesh, u };
}

export class HarborRockView {
  private group = tag(new THREE.Group(), 'ground');
  private bolts = new BoltBatch();
  private crystal: THREE.Object3D | null = null;
  private glass: THREE.MeshStandardMaterial[] = [];
  private ice: THREE.Object3D | null = null;
  private steam = motes(PUFFS, [9, 5, 8], 'float t = fract(uTime * (.35 + .2 * aSeed.y) + aSeed.x); p = vec3((aSeed.y - .5) * uSize.x, aSeed.z * 1.2 + t * uSize.y, (.25 + .5 * aSeed.z) * uSize.z); s = vec2(2.2 + 3.6 * t); vA = uK * (1. - t) * min(1., t * 6.);',
    'gl_FragColor = vec4(.93, .96, 1., .85 * vA * smoothstep(1., .1, d));');
  private drops = motes(DROPS, [8.4, 3, 7], 'float t = fract(uTime * (.8 + .5 * aSeed.y) + aSeed.x); p = vec3((aSeed.y - .5) * uSize.x, max(.1, (.35 + .65 * aSeed.x) * uSize.y * (1. - t * t)), (.5 - .35 * aSeed.z * aSeed.z) * uSize.z); s = vec2(.16, .2 + .6 * t); vA = uK * min(1., t * 5.);',
    'gl_FragColor = vec4(.7, .88, 1., .85 * vA * smoothstep(1., .3, d));');
  /** The map it was placed on, and where its lantern and its crystal are there: the effects' scene counts in sim u, so these do. */
  private placed: KitData | null = null;
  private lamp: V3 = [0, 0, 0]; private well: V3 = [0, 0, 0];
  private iceY = 0;

  /** `sky`: the effects' scene, which the bolts are drawn in. */
  constructor(private parent: THREE.Object3D, private sky: THREE.Object3D) {
    this.bolts.mesh.name = 'lighthouse.bolts';   // ?fxoff= (view3d/fx-off.ts)
    this.group.add(this.steam.mesh, this.drops.mesh);
  }

  /** The two pieces the map leaves to it, once their models are there. */
  private place(data: KitData): void {
    const by = (src: string): Inst | undefined => data.instances.find((i) => i.src === src), foot = by('rock-lighthouse');
    const put = (it: Inst | undefined): THREE.Object3D | null => {
      const o = it && kitModel(it.p.slice(it.p.indexOf('.') + 1));
      if (!it || !o) return null;
      const g = new THREE.Group();
      g.add(o); g.position.set(it.x, yOf(it.h), it.y); g.rotation.y = Math.atan2(Math.cos(it.rot), Math.sin(it.rot)); g.scale.setScalar(it.scale ?? 1);
      o.traverse((c) => { c.castShadow = c.receiveShadow = true; });
      this.group.add(g);
      return g;
    };
    if (foot) this.lamp = [simX(foot.x), yOf(foot.h) + LANTERN, simY(foot.y)];
    this.crystal ??= put(by('rock-crystal')); this.ice ??= put(by('rock-road-ice'));
    if (!this.crystal || !this.ice) return;   // (asked again next frame)
    this.crystal.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const own = (m.material as THREE.MeshStandardMaterial).clone();
      own.color.copy(GLASS); own.emissive.copy(VIOLET); m.material = own; this.glass.push(own);
    });
    const c = this.crystal.position, i = this.ice.position;
    this.well = [simX(c.x), c.y + 1.4, simY(c.z)]; this.iceY = i.y;
    this.steam.mesh.position.copy(i); this.drops.mesh.position.copy(i);
    this.placed = data;
  }

  sync(w: World, alpha: number, data: KitData | undefined): void {
    const b = w.bodies, tower = markerOf(w.def, 'lighthouse');
    let near = false;
    if (tower) for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && Math.hypot(b.x[s] - tower.x, b.y[s] - tower.y) < NEAR) near = true;
    if (!near || !data) { this.hide(); return; }
    if (this.placed !== data) this.place(data);
    if (!this.group.parent) { this.parent.add(this.group); this.sky.add(this.bolts.mesh); }
    const t = (w.clock[0] + alpha) / 60, p = harborPhase(w), wild = p !== ICE_PHASE.still, flash = this.strike(w, t, wild);
    if (this.crystal) {
      this.crystal.rotation.y = t * 0.5; this.crystal.scale.setScalar(0.72 * (1 + 0.05 * Math.sin(t * 9) + 0.16 * flash));
      for (const m of this.glass) m.emissiveIntensity = wild ? 0.7 + 0.25 * Math.sin(t * 13) + 1.6 * flash : 0.15;
    }
    if (!this.ice) return;
    const st = w.ice!.state, gone = ease((st[IS.road] ? st[IS.road] + alpha : 0) / T(BAY.melts)), calm = p >= ICE_PHASE.store;
    this.ice.visible = roadIced(w);
    this.ice.scale.set(1 - 0.12 * gone, 1 - 0.94 * gone, 1 - 0.12 * gone); this.ice.position.y = this.iceY - 0.3 * gone;
    const puff = !this.ice.visible ? 0 : Math.max(Math.min(1, (st[IS.steam] - alpha) / T(BAY.steams) * 1.6), 4 * gone * (1 - gone));
    this.steam.mesh.visible = puff > 0.01; this.steam.u.uK.value = puff; this.steam.u.uTime.value = t;
    this.drops.mesh.visible = this.ice.visible && calm; this.drops.u.uK.value = 1 - gone; this.drops.u.uTime.value = t;
  }

  /** The bolts in the air at t; how bright the newest is, 0..1. */
  private strike(w: World, t: number, wild: boolean): number {
    const B = this.bolts, [lx, ly, lz] = this.lamp;
    let newest = 0;
    B.begin();
    if (wild && this.placed) {
      for (let n = Math.floor((t - FADE) / EVERY) - 1; n <= Math.floor(t / EVERY); n++) {
        const { at, spot } = bolt(n), k = fadeOf(t - at, FADE);
        if (k <= 0) continue;
        newest = Math.max(newest, k);
        const [sx, sy] = byStore(w, [STRUCK[spot][0] + 2.4 * (hash(n * 5.3) - 0.5), STRUCK[spot][1] + 2.4 * (hash(n * 7.9) - 0.5)]);
        const foot: V3 = [sx, this.sea(spot), sy], d = Math.hypot(foot[0] - lx, foot[2] - lz) || 1;
        const top: V3 = [lx + ((foot[0] - lx) / d) * RIM, ly, lz + ((foot[2] - lz) / d) * RIM];
        for (const s of strikeStrands(top, foot, 2, n * 1.37)) if (s.kind !== 'fork' || hash(n + s.half) > 0.3) B.line(s.pts, s.half * 1.25, s.i * k);
        // where it comes down it runs out over the water, or over the wet stone
        for (let j = 0; j < 7; j++) {
          const a = (j + hash(n * 2.9 + j)) * 0.9, r = 1.6 + 2.6 * hash(n * 4.1 + j), end: V3 = [foot[0] + Math.cos(a) * r, foot[1] + 0.08, foot[2] + Math.sin(a) * r];
          B.line(channel([foot[0], foot[1] + 0.1, foot[2]], end, n + j * 3.3, segsFor(r, 4, 8), 0.2), 0.05, 0.9 * k);
        }
        B.dot([foot[0], foot[1] + 0.4, foot[2]], -4.2, 1.5 * k);
        B.dot(top, -3.4, 1.4 * k);
      }
      // what is loose in the lantern and in the arch between two bolts
      B.dot([lx, ly, lz], -4.4, 0.5 + 0.12 * Math.sin(t * 11) + 0.7 * newest);
      B.dot(this.well, -3.6, 0.55 + 0.1 * Math.sin(t * 9 + 1) + 0.6 * newest);
      const beat = Math.floor(t * 5);
      for (let j = 0; j < 3; j++) {
        if (hash(beat * 1.9 + j) < 0.35) continue;
        const a = hash(beat + j * 7.7) * 6.28, c = this.well, k = 1 - (t * 5 - beat);
        B.line(channel(c, [c[0] + Math.cos(a) * 1.7, c[1] - 0.9 + 1.8 * hash(beat + j), c[2] + Math.sin(a) * 1.3], beat + j * 5.1, 6, 0.16), 0.035, 0.9 * k);
      }
    }
    B.end();
    return newest;
  }
  /** The height a bolt comes down at: the sea's, or the wet rock's. */
  private sea(spot: number): number { const [x, y] = STRUCK[spot]; return yOf(x < -43 && x > -66 && y > 40 && y < 56 ? -12 : -13) + 0.06; }

  hide(): void { this.group.removeFromParent(); this.bolts.mesh.removeFromParent(); }
}
