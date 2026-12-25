/**
 * The harbor's second trouble, drawn (sim lighthouse.ts): the lighthouse on its rock throwing lightning, the ball of storm that is its source (storm-ball.ts)
 * between its two coils wild, going off, dark and mended, and the rocks that shut the haul road's foot (sim harbor.ts), which lie there under their snow,
 * whatever is cast at them, until at the end they stir and roll into the sea, one after another. When a bolt falls, where, and on whom is the sim's to say; only its shape is made
 * up here, from the bolt's number, so every screen shows the same one and a rollback needs nothing undone. Nothing is in the
 * scene while nobody is near. why: design/2026-12-23-the-lighthouse-rock, design/2026-12-23-wet-it-throws-you, design/2026-12-25-rocks-on-the-haul-road
 */
import * as THREE from 'three';
import { BAY, ICE_PHASE, LAMP, LAMP_PHASE, LS, MAX_SEATS, T, cellAt, floorAt, harborPhase, lampPhase, lampWild, markerOf, roadBreaks, roadShut, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { cloudify } from '../world/kit-ground';
import { kitModel, yOf, type Inst, type KitData } from '../world/kit-render';
import { BoltBatch, channel, fadeOf, segsFor, strikeStrands } from './fx/lightning';
import { hash, type V3 } from './fx/math';
import { COILS, StormBall } from './storm-ball';
import { simX, simY } from './scene-map';

/** u from the lighthouse to the nearest wizard within which it is drawn: from the quay's far end its bolts still come into view. */
const NEAR = 150;
/** Its lantern's height over its foot, u, and how far out from its middle a bolt leaves it. */
const LANTERN = 21.5, RIM = 3.1;
/** s a bolt is seen. */
const FADE = 0.85;
/** The bolts of the great flash, as Water reaches the ball: how many go out, how far, u, and s from the first to the last. Over the sea and the wet rock only: the dry rise is where none ever falls, and their glow turns to flat blue bands against its snow. */
const ALL = 11, OUT = [15, 30] as const, SPREAD = 0.55;
/** The rocks on the haul road: which model, u from their middle, east and south, u they lie over the ground, their size, and how each is turned. The big ones stand to the quay, where one sees them from. */
const ROCKS: readonly (readonly ['skerry-boulder' | 'dry-boulder' | 'skerry-tooth', number, number, number, number, number])[] = [
  ['skerry-boulder', -3.3, 2.5, -0.2, 1.45, 0.3], ['dry-boulder', 0.2, 2.9, -0.2, 1.5, 1.9], ['skerry-boulder', 3.5, 2.4, -0.2, 1.5, 3.4], ['skerry-tooth', -1.7, 0.3, 0.5, 1.5, 0.9],
  ['skerry-boulder', 1.9, 0.2, 0.8, 1.45, 5.1], ['dry-boulder', -3.9, -1.2, 0, 1.4, 4.2], ['dry-boulder', 4.2, -1.3, 0.1, 1.5, 0.6], ['skerry-tooth', 0.4, -2.2, 0.3, 1.5, 2.6],
  ['skerry-boulder', -2.2, -3.3, -0.2, 1.3, 1.2], ['skerry-boulder', 2.6, -3.4, -0.2, 1.35, 2.2], ['dry-boulder', 0.3, 1.3, 1.5, 0.95, 3.0], ['dry-boulder', -4.9, 0.9, -0.2, 0.8, 5.6],
];
/** u from their middle west to the sea's edge, puffs of snow thrown up as they go, and drops where they go in. */
const TO_SEA = 5.6, PUFFS = 14, SPLASH = 160;
/** What the coils' painted copper is multiplied by, since the storm's light turns it to brick; and u the pair stands up and out from the map's mark, on the arch's sill. */
const COPPER = [1.5, 1.75, 1.05] as const, SET = { up: 0.45, out: 1.1 } as const;

const ease = (k: number): number => { const e = Math.max(0, Math.min(1, k)); return e * e * (3 - 2 * e); };

/** Camera-facing puffs or drops over a box, each on its own beat: a quad an instance, moved in the shader; `r`, the way each one's length points on the screen, is up unless the vertex says; `uTint` is there for a fragment that asks. */
export function motes(n: number, size: readonly [number, number, number], vertex: string, fragment: string): { mesh: THREE.Mesh; u: { uTime: THREE.IUniform<number>; uK: THREE.IUniform<number>; uTint: THREE.IUniform<THREE.Color> } } {
  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1), u = { uTime: { value: 0 }, uK: { value: 0 }, uSize: { value: new THREE.Vector3(...size) }, uTint: { value: new THREE.Color(1, 1, 1) } };
  g.index = quad.index; g.setAttribute('position', quad.getAttribute('position')); g.setAttribute('uv', quad.getAttribute('uv'));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n * 3 }, (_, i) => hash(i * 2.3 + 1))), 3));
  g.instanceCount = n;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aSeed; uniform float uTime, uK; uniform vec3 uSize; varying vec2 vUv; varying float vA, vUp; void main() { vUv = uv; vec3 p; vec2 s, r = vec2(0., 1.); ${vertex} vec4 v = viewMatrix * (modelMatrix * vec4(p, 1.)); v.xy += position.x * s.x * vec2(r.y, -r.x) + position.y * s.y * r; vUp = p.y + position.y * s.y * viewMatrix[1][1]; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform vec3 uTint; varying vec2 vUv; varying float vA, vUp; void main() { float d = length(vUv - .5) * 2.; ${fragment} }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false;
  return { mesh, u };
}

/** The rocks of one model, drawn as one, moved by `roll`. */
interface Pile { mesh: THREE.InstancedMesh; own: THREE.Matrix4; rocks: (typeof ROCKS)[number][] }

/**
 * Where a rock is `go` s after they began to go (under 0: where it lies): it shakes, then those nearest the sea roll off west,
 * over the edge and under, and the rest after them.
 */
function roll([, x, z, y, size, turn]: (typeof ROCKS)[number], go: number, own: THREE.Matrix4, out: THREE.Matrix4): void {
  const n = hash(x * 3.1 + z * 7.7), edge = x + TO_SEA, t = Math.max(0, go - (0.3 + 0.06 * edge + 0.2 * n)), west = 4.2 * t * t, over = Math.max(0, west - edge), shake = go > 0 && !t ? 0.06 : 0;
  // (a rock this size, rolling, turns once in about five times its height)
  const a = Math.min(west, edge + 2.5) / (0.8 * size);
  TURN.setFromAxisAngle(AXIS, a); LIE.setFromAxisAngle(UP, turn);
  AT.set(x - west / (1 + 0.12 * over), y + (t ? 0.25 * size * Math.abs(Math.sin(a)) : 0) - 0.9 * over * over + shake * Math.abs(Math.sin(go * 53 + n * 17)), z + shake * Math.sin(go * 71 + n * 40) + (n - 0.5) * 1.2 * t);
  // it turns about its middle, which is half its height over where it stands
  const half = 0.8 * size;
  MID.set(0, half, 0).applyQuaternion(TURN); AT.x -= MID.x; AT.y += half - MID.y;
  out.compose(AT, TURN.multiply(LIE), SIZE.setScalar(size)).multiply(own);
}
const AT = new THREE.Vector3(), MID = new THREE.Vector3(), SIZE = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), AXIS = new THREE.Vector3(0, 0, 1), TURN = new THREE.Quaternion(), LIE = new THREE.Quaternion(), M = new THREE.Matrix4();

export class HarborRockView {
  private group = tag(new THREE.Group(), 'ground');
  private bolts = new BoltBatch();
  /** The source: the ball, and the coils it leaps to. */
  private ball = new StormBall();
  private coils: THREE.Object3D | null = null;
  private heap: THREE.Group | null = null;
  private piles: Pile[] = [];
  /** The snow they shake off as they go. */
  private powder = motes(PUFFS, [9, 5, 8], 'float t = fract(uTime * (.35 + .2 * aSeed.y) + aSeed.x); p = vec3((aSeed.y - .5) * uSize.x, aSeed.z * 1.2 + t * uSize.y, (.25 + .5 * aSeed.z) * uSize.z); s = vec2(2.2 + 3.6 * t); vA = uK * (1. - t) * min(1., t * 6.);',
    'gl_FragColor = vec4(.36, .58, 1., .7 * vA * smoothstep(1., .1, d));');
  /** The spray of a wave from the rock's west side, over the source: a throw of drops that land on it, uTime 0 to 1 through it. */
  private spray = motes(60, [12, 4.2, 3], 'float t = clamp(uTime * 1.5 - .5 * aSeed.x, 0., 1.); p = vec3(-uSize.x * (1. - t) + (aSeed.y - .5) * 2.6, uSize.y * 4. * t * (1. - t) * (.5 + .5 * aSeed.z) + (1. - t) * -2. + .3, (aSeed.z - .5) * uSize.z * (1.6 - t)); s = vec2(.16 + .3 * aSeed.z * aSeed.z); vA = uK * step(.001, t) * step(t, .999);',
    'gl_FragColor = vec4(.8, .92, 1., .8 * vA * smoothstep(1., .3, d));');
  /** The sea thrown up where the rocks go in: uTime is s since they began to go. */
  private splash = motes(SPLASH, [1.6, 3.4, 9], 'float t = (uTime - .75 - 2. * aSeed.x) / (.55 + .35 * aSeed.y); p = vec3(-uSize.x * (.4 + 2. * aSeed.z * t), uSize.y * 4. * t * (1. - t) * (.4 + .6 * aSeed.y) - 1.4, (fract(aSeed.z * 7.3) - .5) * uSize.z); s = vec2(.14 + .3 * aSeed.y); vA = step(0., t) * step(t, 1.);',
    'gl_FragColor = vec4(.8, .92, 1.05, .9 * vA * smoothstep(1., .3, d));');
  /** What `roll` was last asked, so that rocks which lie still cost nothing. */
  private went = NaN;
  /** The map it was placed on, and where its lantern and the ball's middle are there: the effects' scene counts in sim u, so these do. */
  private placed: KitData | null = null;
  private lamp: V3 = [0, 0, 0]; private well: V3 = [0, 0, 0];

  /** `sky`: the effects' scene, which the bolts are drawn in. */
  constructor(private parent: THREE.Object3D, private sky: THREE.Object3D) {
    this.bolts.mesh.name = 'lighthouse.bolts';   // ?fxoff= (view3d/fx-off.ts)
    (this.bolts.mesh.material as THREE.ShaderMaterial).uniforms.uGlow.value.multiplyScalar(0.55);   // (a spell's glow is for sand; on snow it saturates)
    this.group.add(this.powder.mesh, this.spray.mesh, this.splash.mesh);
    this.sky.add(this.ball.card);   // (there from the start, unseen, so that its shader is compiled behind the loading screen)
  }

  /** The two pieces the map leaves to it, once their models are there. */
  private place(data: KitData): void {
    const by = (src: string): Inst | undefined => data.instances.find((i) => i.src === src), foot = by('rock-lighthouse');
    if (foot) this.lamp = [simX(foot.x), yOf(foot.h) + LANTERN, simY(foot.y)];
    this.coils ??= this.pair(by('rock-crystal')); this.heap ??= this.pile(by('rock-road-fall'));
    if (!this.coils || !this.heap) return;   // (asked again next frame)
    const c = this.coils.position, i = this.heap.position;
    this.well = [simX(c.x), c.y + COILS.foot, simY(c.z)];
    this.powder.mesh.position.copy(i); this.splash.mesh.position.copy(i); this.splash.mesh.position.x -= TO_SEA; this.spray.mesh.position.copy(c).setY(c.y + 0.85);
    this.placed = data;
  }

  /** The coil the map stands in the arch, twice: one on each side of the ball. */
  private pair(it: Inst | undefined): THREE.Group | null {
    const coil = it && kitModel(it.p.slice(it.p.indexOf('.') + 1));
    if (!it || !coil) return null;
    const g = new THREE.Group();
    g.position.set(it.x, yOf(it.h) + SET.up, it.y + SET.out);
    coil.traverse((c) => {
      const m = c as THREE.Mesh;
      m.castShadow = m.receiveShadow = true;
      if (m.isMesh) { m.material = (m.material as THREE.MeshStandardMaterial).clone(); const own = m.material as THREE.MeshStandardMaterial; own.color.setRGB(...COPPER); own.metalness = 0.15; own.roughness = 0.28; }
    });
    const other = coil.clone();
    coil.position.x = -COILS.out; other.position.x = COILS.out; other.rotation.y = 2.4;   // (so that no one sees they are the same)
    g.add(coil, other); this.group.add(g);
    return g;
  }

  /** The rocks on the haul road, one draw a model, whitened by the snow as everything there is. */
  private pile(it: Inst | undefined): THREE.Group | null {
    const names = [...new Set(ROCKS.map((k) => k[0]))], from = names.map((n) => kitModel(n));
    if (!it || from.some((o) => !o)) return null;
    const g = new THREE.Group();
    g.position.set(it.x, yOf(it.h), it.y);
    names.forEach((name, k) => {
      const rocks = ROCKS.filter((q) => q[0] === name);
      from[k]!.updateMatrixWorld(true);
      from[k]!.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const mesh = new THREE.InstancedMesh(m.geometry, (m.material as THREE.Material).clone(), rocks.length);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(-TO_SEA / 2, 0, 0), 14);   // (wherever they roll)
        this.piles.push({ mesh, own: m.matrixWorld.clone(), rocks }); g.add(mesh);
      });
    });
    cloudify(g);
    this.group.add(g);
    return g;
  }

  sync(w: World, alpha: number, data: KitData | undefined): void {
    const b = w.bodies, tower = markerOf(w.def, 'lighthouse');
    let near = false;
    if (tower) for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && Math.hypot(b.x[s] - tower.x, b.y[s] - tower.y) < NEAR) near = true;
    if (!near || !data) { this.hide(); return; }
    if (this.placed !== data) this.place(data);
    if (!this.group.parent) { this.parent.add(this.group); this.sky.add(this.bolts.mesh); }
    const t = (w.clock[0] + alpha) / 60;
    this.strike(w, t, alpha);
    if (this.coils) {
      const st = w.lamp!.state, falter = st[LS.falter] ? 1 - st[LS.falter] / T(LAMP.falters) : 0;
      this.spray.mesh.visible = falter > 0 && falter < 0.8; this.spray.u.uK.value = 1; this.spray.u.uTime.value = falter / 0.8;
    }
    if (!this.heap) return;
    const go = Math.max(-0.01, roadBreaks(w, alpha)), puff = go > 0 ? Math.min(1, go * 3) * (1 - ease((go - BAY.melts + 0.4) / 2)) : 0;
    this.heap.visible = roadShut(w);
    if (this.heap.visible && go !== this.went) {
      this.went = go;
      for (const { mesh, own, rocks } of this.piles) { rocks.forEach((k, n) => { roll(k, go, own, M); mesh.setMatrixAt(n, M); }); mesh.instanceMatrix.needsUpdate = true; }
    }
    this.powder.mesh.visible = puff > 0.01; this.powder.u.uK.value = puff; this.powder.u.uTime.value = t;
    this.splash.mesh.visible = go > 0 && go < BAY.melts + 1; this.splash.u.uTime.value = go;
  }

  /** One bolt from the lantern to `foot`, `k` of its brightness left; `n` gives it its shape, `big` its size. */
  private bolt(foot: V3, k: number, n: number, big: number): void {
    const B = this.bolts, [lx, ly, lz] = this.lamp, d = Math.hypot(foot[0] - lx, foot[2] - lz) || 1, top: V3 = [lx + ((foot[0] - lx) / d) * RIM, ly, lz + ((foot[2] - lz) / d) * RIM];
    for (const s of strikeStrands(top, foot, 2, n * 1.37)) if (s.kind !== 'fork' || hash(n + s.half) > 0.3) B.line(s.pts, s.half * 1.25 * big, s.i * k);
    // where it comes down it runs out over the water, or over the wet stone
    for (let j = 0; j < 7; j++) {
      const a = (j + hash(n * 2.9 + j)) * 0.9, r = (1.6 + 2.6 * hash(n * 4.1 + j)) * big, end: V3 = [foot[0] + Math.cos(a) * r, foot[1] + 0.08, foot[2] + Math.sin(a) * r];
      B.line(channel([foot[0], foot[1] + 0.1, foot[2]], end, n + j * 3.3, segsFor(r, 4, 8), 0.2), 0.05, 0.9 * k);
    }
    B.dot([foot[0], foot[1] + 0.4, foot[2]], -4.2 * big, 1.5 * k);
    B.dot(top, -3.4, 1.4 * k);
  }

  /** The bolts in the air now, and the source with its arcs. */
  private strike(w: World, t: number, alpha: number): void {
    const B = this.bolts, [lx, ly, lz] = this.lamp, st = w.lamp!.state, b = w.bodies, phase = lampPhase(w), still = harborPhase(w) === ICE_PHASE.still;
    let newest = 0, size = 0, wild = 0, coils = 0;
    B.begin();
    if (this.placed) {
      const [x, y] = w.lamp!.at, age = (st[LS.age] - 1 + alpha) / 60, n = st[LS.bolts];
      if (st[LS.age] && age < FADE) {
        newest = fadeOf(age, FADE);
        // on somebody dry it is a thin one
        if (newest > 0) this.bolt([x, this.floor(w, x, y), y], newest, n, !st[LS.struck] || st[LS.threw] ? 1 : 0.6);
      }
      if (lampWild(w)) {
        // whom the next one is for: sparks run over the ground to their feet, and the lantern draws breath
        const i = st[LS.aim] - 1, near = i >= 0 && st[LS.next] <= T(LAMP.picks) ? 1 - (st[LS.next] - alpha) / T(LAMP.picks) : 0;
        if (near > 0) {
          const gx = b.x[i], gz = b.y[i], gy = this.floor(w, gx, gz), beat = Math.floor(t * 18);
          for (let j = 0; j < 6; j++) {
            const a = j * 1.047 + hash(beat + j * 1.3), r = 1.9 - 1.1 * near + 0.5 * hash(beat * 1.7 + j);
            B.line(channel([gx + Math.cos(a) * r, gy + 0.06, gz + Math.sin(a) * r], [gx + Math.cos(a + 0.5) * 0.3, gy + 0.15 + 0.9 * near * hash(beat + j), gz + Math.sin(a + 0.5) * 0.3], beat + j * 4.7, 6, 0.22), 0.045, 0.5 + 0.8 * near);
          }
          B.dot([lx, ly, lz], -4.2, 1.1 * near);
        }
        // what is loose in the lantern between two bolts, and what the ball does: a wave over it all but puts it out, Fire swells it
        const flare = st[LS.flare] ? Math.sin((Math.PI * (st[LS.flare] - alpha)) / T(LAMP.flares)) : 0, falter = st[LS.falter] ? 1 - st[LS.falter] / T(LAMP.falters) : 0;
        const calm = falter > 0.55 ? 1 - ease((falter - 0.55) / 0.12) * (1 - ease((falter - 0.8) / 0.2)) : 1;
        B.dot([lx, ly, lz], -4.4, 0.5 + 0.12 * Math.sin(t * 11) + 0.7 * newest);
        size = (0.35 + 0.65 * calm) * (1.12 + 0.06 * Math.sin(t * 9) + 0.12 * newest + 0.35 * flare); wild = calm * (1 + 2 * flare);
      } else if (phase === LAMP_PHASE.flash) {
        // everything in it at once
        const at = (st[LS.t] + alpha) / 60;
        for (let j = 0; j < ALL; j++) {
          const k = fadeOf(at - (SPREAD * j) / ALL, FADE);
          if (k <= 0) continue;
          newest = Math.max(newest, k);
          const a = Math.PI - 0.1 + ((j * 4) % ALL) * ((Math.PI + 0.45) / (ALL - 1)), r = OUT[0] + (OUT[1] - OUT[0]) * hash(j * 3.7), fx = lx + Math.cos(a) * r, fz = lz + Math.sin(a) * r;
          this.bolt([fx, this.floor(w, fx, fz), fz], k, 900 + j, 1.15);
        }
        const k = 1 - ease(at / LAMP.flash);
        B.dot([lx, ly, lz], -7, 1.8 * k);
        size = 1.12 + 0.5 * ease(at / 0.25) - 1.7 * ease((at / LAMP.flash - 0.3) / 0.5); wild = 3;
      } else if (phase === LAMP_PHASE.dark && st[LS.hands]) {
        const k = Math.min(1, st[LS.hands] / T(LAMP.hands));
        size = 0.75 * k * k * (0.7 + 0.3 * hash(Math.floor(t * 14))); wild = k; coils = 0.25 + 0.75 * k;
      } else if (phase === LAMP_PHASE.mended || still) {
        const k = still ? 1 : 1 + 1.2 * Math.max(0, 1 - (st[LS.t] + alpha) / T(0.7)) ** 2;
        B.dot([lx, ly, lz], -4.8, (0.8 + 0.03 * Math.sin(t * 1.6)) * k);
        size = 0.6 + 0.4 * k;
      }
    }
    if (this.placed) { this.ball.sync(size, wild, coils, this.well, t); this.ball.draw(B, this.well); }
    B.end();
  }
  /** The height a bolt comes down at: the floor's, or the sea's. (Steps count as the wet rock they rise from.) */
  private floor(w: World, x: number, y: number): number { const c = cellAt(w, x, y), h = c < 0 ? -13 : floorAt(w, c); return yOf(h === -Infinity ? -12 : Math.max(h, -13)) + 0.06; }

  hide(): void { this.group.removeFromParent(); this.bolts.mesh.removeFromParent(); this.ball.hide(); }
}
