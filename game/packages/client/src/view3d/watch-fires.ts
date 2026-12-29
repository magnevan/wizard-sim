/**
 * The ring of fires round the goblins' camp on the lamps' land (sim watch-fires.ts): the camp fire's logs, a little smaller, cold by day and
 * wherever one has been put out, and after dark burning in one light with the camp's own, which
 * no shade comes into. That light has the look of a lamp's pool (town-lamps.ts), but one edge round all of it: six rings across each other say nothing.
 */
import * as THREE from 'three';
import { WATCH, doused, isDark, markerOf, taleEnded, watchFires, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { moodLitAll } from '../world/mood';
import { TONGUES, pyre } from './campfire';
import { BodyBurn } from './fx/body-burn';
import { MAX } from './fx/statuses';
import { groundSheet, layOver } from './ground-sheet';

/** × the camp fire's size; u from the picture's middle to the camp's fire at which they are drawn; s one takes to flare up or die down. */
const SIZE = 0.74, SEEN = 62, RISES = 0.8;
const FIRES = WATCH.fires + 1, WIDE = 2 * (Math.max(...WATCH.ring) + WATCH.light) + 1;
const LIGHT_VERT = 'varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
/** uFire: each fire's place from the middle, how far its light goes, and how strong it is. */
const LIGHT_FRAG = /* glsl */ `
uniform vec4 uFire[${FIRES}]; varying vec2 vAt;
void main() {
  float foot = 0.0, off = 1e3, way = 0.0;
  for (int i = 0; i < ${FIRES}; i++) {
    vec4 f = uFire[i]; if (f.z < 0.2) continue;
    vec2 d = vAt - f.xy; float r = length(d);
    foot += f.w * pow(max(0.0, 1.0 - r / f.z), 2.4);
    if (r - f.z < off) { off = r - f.z; way = atan(d.y, d.x); }
  }
  if (off > 0.4) discard;
  off += 0.27 + 0.05 * sin(way * 7.0) + 0.03 * sin(way * 17.0 + 2.0);
  float uneven = 0.55 + 0.25 * sin(way * 5.0 + 1.3) + 0.2 * sin(way * 11.0 + 4.1);
  float edge = uneven * exp(-off * off / 0.0103) + 0.13 * exp(-off * off / 0.15), fills = 0.1 * smoothstep(0.0, -0.1, off);
  vec3 c = mix(vec3(1.0, 0.72, 0.31), vec3(1.0, 0.39, 0.043), smoothstep(-1.1, -0.4, off));
  gl_FragColor = vec4(c, 0.5 * min(1.0, 0.8 * foot + fills + edge));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
interface Fire { group: THREE.Group; mats: THREE.MeshStandardMaterial[]; spread: THREE.Mesh<THREE.PlaneGeometry>; k: number }

export class WatchFiresView {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly gas = { uP: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uS: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uS2: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uClock: { value: 0 } };
  private readonly burn = new BodyBurn(MAX, this.gas);
  private readonly fires: Fire[] = [];
  private readonly lit = Array.from({ length: FIRES }, () => new THREE.Vector4());
  private readonly light = new THREE.Mesh(groundSheet(WIDE), new THREE.ShaderMaterial({ uniforms: { uFire: { value: this.lit } }, vertexShader: LIGHT_VERT, fragmentShader: LIGHT_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  /** How much of its light the camp's own fire gives, 0 to 1. */
  private own = -1;
  private t = 0;

  constructor(private readonly parent: THREE.Object3D, fx: THREE.Object3D) {
    this.light.raycast = () => {}; this.group.add(this.light);
    fx.add(this.burn.mesh);
  }

  hide(): void { this.group.removeFromParent(); this.burn.count = 0; }

  /** The logs of all of them: one heap painted once, each with its own glow. */
  private lay(n: number): void {
    const { group, mats, spread } = pyre(), at = group.children.indexOf(spread);
    while (this.fires.length < n) {
      const g = group.clone(), own = mats.map((m) => m.clone()), ash = g.children[at] as THREE.Mesh<THREE.PlaneGeometry>;
      g.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const k = mats.indexOf(m.material as THREE.MeshStandardMaterial); m.material = k < 0 ? (m.material as THREE.Material).clone() : own[k]; m.raycast = () => {}; });
      ash.geometry = ash.geometry.clone(); moodLitAll(g); g.scale.setScalar(SIZE); g.rotation.y = this.fires.length * 1.3;
      this.group.add(g); this.fires.push({ group: g, mats: own, spread: ash, k: -1 });
    }
  }

  sync(w: World, t: number, ground: (x: number, y: number) => THREE.Vector3, mid: THREE.Vector3): void {
    const home = markerOf(w.def, 'fire'), all = watchFires(w), dt = Math.min(1, Math.max(0, t - this.t));
    this.t = t;
    if (!home || !all.length || ground(home.x, home.y).distanceTo(mid) > SEEN) { this.hide(); return; }
    if (!this.group.parent) this.parent.add(this.group);
    if (this.fires.length < all.length) this.lay(all.length);
    this.gas.uClock.value = t;
    let n = 0;
    all.forEach((m, q) => {
      const f = this.fires[q], at = ground(m.x, m.y);
      f.group.position.copy(at); layOver(f.spread.geometry, at);
      f.k = f.k < 0 ? +m.lit : Math.max(0, Math.min(1, f.k + (m.lit ? dt : -dt) / RISES));
      const [log, bed] = f.mats;
      log.emissiveIntensity = f.k * (1.5 + 0.35 * Math.sin(t * 5.3 + q) + 0.2 * Math.sin(t * 13.1 + 2 * q)); bed.emissiveIntensity = f.k * (1.9 + 0.4 * Math.sin(t * 3.7 + 1 + q));
      if (f.k > 0.05) TONGUES.forEach(([dx, dy, dz, high, r], j) => {
        // (the effects are drawn in sim u)
        this.gas.uP.value[n].set(m.x + dx * SIZE, at.y + dy * SIZE, m.y + dz * SIZE, high * SIZE * f.k); this.gas.uS.value[n].set(1, 0, 0, 0); this.gas.uS2.value[n].set(0, r * SIZE, j * 2.7 + q * 1.7, 0); n++;
      });
    });
    this.burn.count = n;
    // (its edge is the rule's: how far the shades stay off)
    const own = +(isDark(w) && !taleEnded(w) && !doused(w, -1)), at = ground(home.x, home.y), flick = (q: number): number => 0.94 + 0.06 * Math.sin(t * 9 + q * 2.1) * Math.sin(t * 5.3 + q);
    this.own = this.own < 0 ? own : Math.max(0, Math.min(1, this.own + (own ? dt : -dt) / RISES));
    this.lit.forEach((v, q) => {
      const m = all[q - 1], k = q ? this.fires[q - 1]?.k ?? 0 : this.own;
      if (!q) v.set(0, 0, WATCH.own * k, k * flick(q)); else if (m) v.set(m.x - home.x, m.y - home.y, WATCH.light * k, k * flick(q)); else v.set(0, 0, 0, 0);
    });
    this.light.visible = this.lit.some((v) => v.z > 0);
    this.light.position.copy(at); layOver(this.light.geometry, at); this.light.position.y += 0.02;
  }
}
