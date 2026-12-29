/**
 * What the long furrow's enemies (sim roots.ts, boars.ts) are drawn with beside the body pipeline: the rootwalker, its pods and the
 * small walkers that come out of them, and the earth that hooves and roots throw up. The walker's model has no bones: its legs swing
 * and its crown bends in the vertex shader, by where a vertex sits on the model, and all of them are a single draw. Read from the
 * world each frame; only strides and the fallen run on the view's clock. The boars themselves are bodies like any other (boar-moves.ts).
 *
 * A walker says whom it goes for with its whole crown: it bends over towards them, far as it turns, and golden motes, the colour of Life, fly to it
 * from them. why: design/2026-12-29-rootwalkers-lean-to-life, code/2026-12-29-rootwalkers-bent-in-the-shader
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { AI, ARCH, KIND, MAX_BODIES, MAX_SEATS, PODS, charging, leansFor, leansTo, podRipe, slamRolling, windupOf, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import walkerUrl from '../../../../content/assets/furrow/rootwalker.glb?url';
import { modelLoader } from '../world/gltf';
import { moodLit } from '../world/mood';
import { PAWS, crashedFor, isBoar, pawAt } from './boar-moves';

/** Of a kind drawn at once, clods, roots; and s the fallen lie before they sink (soon: their crowns would hide the pods). */
const MOST = MAX_BODIES, CLODS = 240, ROOTS = 48, LIES = 1.1, SINKS = 0.9;
/** Drawn size: u to a model's metre. */
const SIZE: Readonly<Record<number, number>> = { [ARCH.rootwalker]: 1.4, [ARCH.rootling]: 0.6 };
/** u it covers in one whole stride, at size 1. */
const STRIDE = 1.15;

const TAU = Math.PI * 2;
const hash = (n: number): number => { const x = Math.sin(n * 12.9898 + 3.7) * 43758.5453; return x - Math.floor(x); };
const clamp = (x: number): number => Math.max(0, Math.min(1, x));
const smooth = (x: number): number => { const c = clamp(x); return c * c * (3 - 2 * c); };

/** aA: stride (rad), how far the legs swing, crouch 0..1. aB: lean over the ground (model space x, z), a lifted leg -1..1, sway (rad). aT: a colour over it and how much. */
const PARS = /* glsl */ `attribute vec4 aA; attribute vec4 aB; attribute vec4 aT; varying vec4 vOver;\n`;
const BEND = /* glsl */ `
    { vOver = aT; vec3 p = transformed; float far = length(p.xz);
      float leg = smoothstep(0.35, 0.9, far) * (1.0 - smoothstep(0.75, 1.05, p.y));
      float ph = aA.x + (p.x * p.z > 0.0 ? 0.0 : 3.14159);
      p.z += sin(ph) * 0.3 * aA.y * leg; p.y += max(0.0, cos(ph)) * 0.26 * aA.y * leg;
      float one = leg * step(0.0, p.x) * step(0.0, p.z);
      p.y += one * aB.z * (aB.z > 0.0 ? 0.75 : 0.12); p.z += one * aB.z * 0.25;
      float up = clamp((p.y - 0.55) / 1.25, 0.0, 1.4); up *= up;
      vec2 over = aB.xy + 0.05 * vec2(sin(aB.w), cos(aB.w * 0.8));
      p.xz += over * up; p.y -= dot(over, over) * 0.35 * up;
      float leaf = smoothstep(1.15, 1.3, p.y) * smoothstep(0.3, 1.0, far); p.y += leaf * 0.06 * sin(aB.w * 1.7 + p.x * 3.0 + p.z * 2.0);
      p.y *= 1.0 - 0.62 * aA.z * smoothstep(0.1, 0.9, p.y); p.xz *= 1.0 + 0.16 * aA.z;
      transformed = p; }`;

/** One kind's model: what it is drawn with, and how many of them this frame. */
class Herd {
  mesh: THREE.InstancedMesh | null = null;
  n = 0;
  private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private readonly t = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  constructor(url: string, add: (m: THREE.InstancedMesh) => void) {
    void modelLoader().loadAsync(url).then(({ scene }) => {
      scene.updateMatrixWorld(true);
      scene.traverse((o) => {
        if (this.mesh || !(o instanceof THREE.Mesh)) return;
        const geo = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld);
        for (const [name, at] of [['aA', this.a], ['aB', this.b], ['aT', this.t]] as const) { at.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, at); }
        const mat = (o.material as THREE.MeshStandardMaterial).clone(), depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
        mat.side = THREE.FrontSide;
        const bend = (m: THREE.Material, over: boolean): void => {
          m.onBeforeCompile = (sh) => {
            sh.vertexShader = PARS + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${BEND}`);
            if (over) sh.fragmentShader = `varying vec4 vOver;\n${sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vOver.rgb * (0.35 + 1.3 * dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), vOver.a);')}`;
          };
          m.customProgramCacheKey = () => `rootwalker-${over ? 'lit' : 'depth'}`;
        };
        bend(mat, true); bend(depth, false); moodLit(mat);
        this.mesh = new THREE.InstancedMesh(geo, mat, MOST); this.mesh.customDepthMaterial = depth;
        add(this.mesh);
      });
    }).catch((e) => console.warn('no rootwalkers to draw', e));
  }
  put(m: THREE.Matrix4, p: Pose): void {
    if (!this.mesh || this.n >= MOST) return;
    this.a.setXYZW(this.n, p.stride, p.swing, p.head, 0); this.b.setXYZW(this.n, p.leanX, p.leanZ, p.lift, p.sway); this.t.setXYZW(this.n, ...p.over);
    this.mesh.setMatrixAt(this.n++, m);
  }
  done(): void { if (this.mesh) { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = this.a.needsUpdate = this.b.needsUpdate = this.t.needsUpdate = true; } this.n = 0; }
}

type Over = [number, number, number, number];
interface Pose { stride: number; swing: number; head: number; leanX: number; leanZ: number; lift: number; sway: number; over: Over }
/** What is remembered of a body between frames. */
interface Seen { arch: number; x: number; y: number; face: number; stride: number; swing: number; lx: number; lz: number; hp: number; hurt: number; set?: boolean; pose: Pose }
interface Fallen extends Seen { at: number; seed: number }

const ICE: Over = [0.55, 0.85, 1.15, 0.75], HURT: Over = [1.6, 1.35, 1.1, 0], CHAR: Over = [0.12, 0.08, 0.06, 0.5];
const SOIL = new THREE.Color('#5b3d26'), DUST = new THREE.Color('#cfa877'), HUSK = new THREE.Color('#a8763c'), MOTE = new THREE.Color(1.7, 1.3, 0.3);

/** A seed pod as big as a cabbage: a ribbed husk on three stub roots, a pale tip. */
function podGeometry(): THREE.BufferGeometry {
  const husk = mergeVertices(new THREE.SphereGeometry(0.42, 20, 12)), p = husk.getAttribute('position'), col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rib = Math.abs(Math.cos(Math.atan2(z, x) * 2.5)), k = 0.86 + 0.18 * rib, h = y / 0.42;
    p.setXYZ(i, x * k, (h > 0.55 ? y + (h - 0.55) * 0.42 : y) * 1.02 + 0.4, z * k);
    c.set(h > 0.6 ? '#c4d94a' : '#b5793a').lerp(new THREE.Color('#5d3a1c'), h > 0.6 ? 0 : 0.75 * (1 - rib)); c.toArray(col, i * 3);
  }
  husk.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const parts: THREE.BufferGeometry[] = [husk];
  for (let k = 0; k < 3; k++) {
    const r = new THREE.ConeGeometry(0.1, 0.5, 6), a = (k / 3) * TAU, n = r.getAttribute('position').count;
    r.rotateX(Math.PI / 2 + 0.5); r.translate(0, 0.1, 0.45); r.rotateY(a);
    r.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [0.18, 0.08, 0.03][i % 3]), 3)); parts.push(r);
  }
  const g = mergeGeometries(parts)!; g.computeVertexNormals();
  return g;
}

export class FurrowFoes {
  private readonly group = tag(new THREE.Group(), 'bodies');
  private readonly walkers: Herd;
  private readonly pods: THREE.InstancedMesh;
  private readonly clods: THREE.InstancedMesh;
  private readonly roots: THREE.InstancedMesh;
  private readonly motes: THREE.InstancedMesh;
  private nPods = 0; private nClods = 0; private nRoots = 0; private nMotes = 0;
  private readonly seen = new Map<number, Seen>();
  private fallen: Fallen[] = [];
  private readonly o = new THREE.Object3D();
  private last = 0;

  constructor(private readonly parent: THREE.Object3D) {
    this.group.name = 'furrow-foes';
    const add = (m: THREE.InstancedMesh, shadow = true): THREE.InstancedMesh => { m.castShadow = m.receiveShadow = shadow; m.frustumCulled = false; m.count = 0; m.raycast = () => {}; this.group.add(m); return m; };
    this.walkers = new Herd(walkerUrl, add);
    const plain = (p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ roughness: 0.9, ...p }); moodLit(m); return m; };
    this.pods = add(new THREE.InstancedMesh(podGeometry(), plain({ vertexColors: true }), MOST));
    this.clods = add(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.12, 0), plain({ flatShading: true }), CLODS));
    this.clods.setColorAt(0, SOIL);
    const root = new THREE.ConeGeometry(0.15, 1.3, 7, 6), p = root.getAttribute('position');
    root.translate(0, 0.55, 0);
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + 0.32 * y * y); }
    root.computeVertexNormals();
    this.roots = add(new THREE.InstancedMesh(root, plain({ color: '#6b4428' }), ROOTS));
    this.motes = add(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.1, 1), new THREE.MeshBasicMaterial({ color: MOTE }), 64), false);
  }

  /** A clod of earth or husk at (x, y), h over the ground. */
  private clod(at: THREE.Vector3, h: number, size: number, turn: number, c: THREE.Color): void {
    if (this.nClods >= CLODS || size <= 0.01) return;
    const o = this.o; o.position.set(at.x, at.y + h, at.z); o.rotation.set(turn, turn * 1.7, 0); o.scale.setScalar(size); o.updateMatrix();
    this.clods.setColorAt(this.nClods, c); this.clods.setMatrixAt(this.nClods++, o.matrix);
  }
  /** Something bursting out of the ground at (x, y), `u` 0..1 of the way through it. */
  private burst(ground: Ground, x: number, y: number, u: number, n: number, far: number, seed: number, c: THREE.Color): void {
    if (u < 0 || u >= 1) return;
    for (let k = 0; k < n; k++) {
      const a = hash(seed + k) * TAU, d = far * (0.35 + 0.65 * hash(seed + k + 50)) * u * (2 - u);
      this.clod(ground(x + Math.cos(a) * d, y + Math.sin(a) * d), 4 * u * (1 - u) * (0.5 + 0.8 * hash(seed + k + 90)), (0.7 + 0.9 * hash(seed + k + 20)) * (1 - u * u), u * 7 + k, c);
    }
  }

  sync(w: World, alpha: number, at: (i: number) => [number, number], ground: Ground): void {
    if (!this.group.parent) this.parent.add(this.group);
    const b = w.bodies, t = (w.clock[0] + alpha) / 60, dt = t > this.last && t - this.last < 0.25 ? t - this.last : 0;
    this.last = t;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      const arch = b.arch[i], ours = b.kind[i] === KIND.enemy && isRootFoe(arch), was = this.seen.get(i);
      if (was && (!ours || b.hp[i] <= 0 || was.arch !== arch)) {
        this.seen.delete(i);
        // (a felled one's place may be taken in the same tick, by a pod of the next to fall; a pod that got up leaves its health, and no husk)
        if (b.hp[i] <= 0 || (ours && was.arch !== ARCH.pod && was.arch !== arch)) this.fallen.push({ ...was, pose: { ...was.pose }, at: t, seed: i * 7 + Math.floor(t * 60) });
      }
      if (b.kind[i] !== KIND.enemy || b.hp[i] <= 0) continue;
      if (isBoar(arch)) { const [x, y] = at(i); this.boar(w, i, x, y, t, alpha, ground); }
      if (!ours) continue;
      const [x, y] = at(i), s = this.seen.get(i) ?? { arch, x, y, face: b.face[i] * TAU, stride: hash(i) * TAU, swing: 0, lx: 0, lz: 0, hp: b.hp[i], hurt: -9, pose: null! };
      if (!s.pose) { s.pose = { stride: 0, swing: 0, head: 0, leanX: 0, leanZ: 0, lift: 0, sway: 0, over: [0, 0, 0, 0] }; this.seen.set(i, s); }
      if (b.hp[i] < s.hp - 2) s.hurt = t;
      s.hp = b.hp[i];
      if (arch === ARCH.pod) this.pod(w, i, x, y, t, ground); else this.walker(w, i, s, x, y, t, dt, at, ground);
      s.x = x; s.y = y;
    }
    this.lie(t, ground);
    this.walkers.done();
    for (const [m, n] of [[this.pods, this.nPods], [this.clods, this.nClods], [this.roots, this.nRoots], [this.motes, this.nMotes]] as const) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    this.nPods = this.nClods = this.nRoots = this.nMotes = 0;
  }

  /** Its strides from how far it came, eased; facing eased too. Returns u/s. */
  private stride(w: World, i: number, s: Seen, x: number, y: number, dt: number, len: number): number {
    const d = Math.hypot(x - s.x, y - s.y), v = dt > 0 && d < 2 ? d / dt : 0, still = w.bodies.frozen[i] > 0;
    if (dt > 0 && !still) {
      s.stride += d < 2 ? (d / len) * TAU : 0;
      s.swing += (clamp(v / 1.6) - s.swing) * Math.min(1, dt * 9);
      let turn = w.bodies.face[i] * TAU - s.face; turn -= Math.round(turn / TAU) * TAU;
      s.face += turn * Math.min(1, dt * 14);
    }
    return v;
  }
  /** The colour over it: ice, a blow's flash, or its own charring. */
  private over(w: World, i: number, s: Seen, t: number): Over {
    const b = w.bodies, flash = 1 - (t - s.hurt) / 0.14;
    if (b.frozen[i]) return ICE;
    if (flash > 0 && flash <= 1) return [HURT[0], HURT[1], HURT[2], 0.6 * flash];
    return b.burn[i] ? CHAR : [0, 0, 0, 0];
  }
  private place(p: THREE.Vector3, face: number, size: number, pose: Pose, up = 0, squash = 1): void {
    const o = this.o; o.position.set(p.x, p.y + up, p.z); o.rotation.set(0, Math.PI / 2 - face, 0); o.scale.set(size, size * squash, size); o.updateMatrix(); this.walkers.put(o.matrix, pose);
  }

  private walker(w: World, i: number, s: Seen, x: number, y: number, t: number, dt: number, at: (i: number) => [number, number], ground: Ground): void {
    const b = w.bodies, size = SIZE[s.arch], small = s.arch === ARCH.rootling, p = s.pose, still = b.frozen[i] > 0;
    this.stride(w, i, s, x, y, dt, STRIDE * size);
    const f = b.ai[i] === AI.windup ? clamp(b.aiT[i] / (windupOf(w, i) * 60)) : 0, struck = b.ai[i] === AI.cooldown ? b.aiT[i] / 60 : 9;
    // the crown bends to whoever it leans to: far over as it turns, then a steady stoop; else a little the way it goes
    const to = leansTo(w, i), since = to >= 0 ? leansFor(w, i) / 60 : 9, bend = to >= 0 ? 0.62 + 0.6 * Math.exp(-since * 1.6) : 0.12 * s.swing;
    let ang = s.face;
    if (to >= 0) { const [tx, ty] = at(to); ang = Math.atan2(ty - y, tx - x); }
    // (over the ground, then into the model's own x and z, as place() turns it)
    const wx = Math.cos(ang) * bend, wz = Math.sin(ang) * bend, k = s.set ? Math.min(1, dt * 7) : 1;
    s.set = true;
    s.lx += (wx - s.lx) * k; s.lz += (wz - s.lz) * k;
    const c = Math.cos(s.face), n = Math.sin(s.face);
    p.stride = s.stride; p.swing = s.swing * (1 + 0.25 * (small ? 1 : 0));
    p.leanX = s.lx * n - s.lz * c; p.leanZ = s.lx * c + s.lz * n;
    p.lift = f > 0 ? smooth(f / 0.55) : struck < 0.7 ? -Math.cos((struck / 0.7) * Math.PI / 2) : 0;
    p.head = f > 0 ? 0.16 * smooth(f) : struck < 0.5 ? 0.3 * (1 - struck / 0.5) : b.stun[i] ? 0.25 : 0;
    if (!still) p.sway = t * 1.7 + i;
    p.over = this.over(w, i, s, t);
    const g = ground(x, y);
    this.place(g, s.face, size, p, Math.abs(Math.sin(s.stride)) * 0.08 * size * s.swing);
    if (small) return;
    // the root it drives in: earth humping up along its way, then the roots themselves
    const rolls = slamRolling(w, i), lx = b.lockX[i], ly = b.lockY[i];
    if (f > 0.45 || rolls >= 0) {
      const go = rolls >= 0 ? 1 : (f - 0.45) / 0.55, d = Math.hypot(lx - x, ly - y), q = Math.max(4, Math.min(24, Math.round(d * 4)));
      for (let j = 0; j < q; j++) { const u = (j + 0.5) / q; if (u > go) break; const a = hash(i * 31 + j) - 0.5; this.clod(ground(x + (lx - x) * u - (ly - y) * a * 0.09, y + (ly - y) * u + (lx - x) * a * 0.09), 0.02, (0.8 + a) * smooth((go - u) * 6), j * 1.3, SOIL); }
    }
    if (b.ai[i] === AI.cooldown && b.slamX[i] < 1e6) {
      const run = Math.hypot(lx - b.slamX[i], ly - b.slamY[i]) / 13, e = struck - run * 0.8;
      if (e >= 0 && e < 0.9) {
        const h = Math.sin(Math.min(1, e / 0.12) * Math.PI / 2) * (1 - smooth((e - 0.45) / 0.45));
        for (let j = 0; j < 6 && this.nRoots < ROOTS; j++) {
          const a = (j / 6) * TAU + i, d = j ? 0.5 + 0.35 * hash(j + i) : 0, o = this.o, r = ground(lx + Math.cos(a) * d, ly + Math.sin(a) * d);
          o.position.copy(r); o.position.y -= 0.1; o.rotation.set(0, -a, 0); o.scale.set(1.2, Math.max(0.01, h * (0.8 + 0.5 * hash(j * 3 + i))), 1.2); o.updateMatrix(); this.roots.setMatrixAt(this.nRoots++, o.matrix);
        }
        this.burst(ground, lx, ly, e / 0.6, 10, 1.5, i * 13, SOIL);
      }
    }
    // motes from whoever drew it
    if (to >= 0 && since < 1) { const [tx, ty] = at(to); for (let j = 0; j < 10 && this.nMotes < 64; j++) {
      const u = since * 1.5 - j * 0.05; if (u <= 0 || u >= 1) continue;
      const m = smooth(u), g2 = ground(tx + (x - tx) * m, ty + (y - ty) * m), o = this.o, a = u * 9 + j * 2.4;
      o.position.set(g2.x + Math.cos(a) * 0.25, g2.y + 1.4 + m * 0.9 + 0.8 * Math.sin(u * Math.PI) + Math.sin(a) * 0.25, g2.z); o.rotation.set(0, 0, 0); o.scale.setScalar(1.7 * Math.sin(u * Math.PI)); o.updateMatrix(); this.motes.setMatrixAt(this.nMotes++, o.matrix);
    } }
  }

  /** The earth a boar throws up (bodies.ts draws the boar): two puffs as its hoof paws, clods from under it as it runs, and a burst where it crashes. */
  private boar(w: World, i: number, x: number, y: number, t: number, alpha: number, ground: Ground): void {
    const b = w.bodies, size = b.r[i] / 0.6, dash = b.ai[i] === AI.dash, a = b.face[i] * TAU, cx = Math.cos(a), cy = Math.sin(a);
    if (b.frozen[i]) return;
    if (b.ai[i] === AI.windup && charging(w, i)) {
      const at = pawAt(w, i, alpha);
      PAWS.forEach((from, k) => {
        const u = (at - from) / 0.45, side = (k ? -0.35 : 0.35) * size;
        if (u <= 0 || u >= 1) return;
        for (let j = 0; j < 14; j++) {
          const id = i * 41 + k * 17 + j, back = 0.55 * size - (0.4 + 2 * hash(id)) * size * u * (2 - u), out = side * 1.6 + (hash(id + 60) - 0.5) * 3 * size * u;
          this.clod(ground(x + cx * back - cy * out, y + cy * back + cx * out), 0.05 + 4 * u * (1 - u) * (0.35 + 0.7 * hash(id + 30)) * size, (0.8 + 1.1 * hash(id + 9)) * (1 - u * u) * size, u * 8 + j, j % 3 ? DUST : SOIL);
        }
      });
    }
    if (dash) for (let j = 0; j < 10; j++) {
      const c = t * 3.4 + j * 0.1, id = Math.floor(c), u = c - id, sd = hash(id * 17 + j * 5 + i) - 0.5, back = -(0.8 + u * 1.7) * size, out = sd * (0.5 + u) * size;
      this.clod(ground(x + cx * back - cy * out, y + cy * back + cx * out), 0.1 + 2.6 * u * (1 - u) * (0.4 + hash(id + j)), (0.5 + 0.8 * hash(id + j * 3)) * (1 - u) * size, u * 8 + j, SOIL);
    }
    if (crashedFor(w, i, alpha) < 0.6) this.burst(ground, x + cx * size, y + cy * size, crashedFor(w, i, alpha) / 0.6, 14, 1.9 * size, i * 5, SOIL);
  }

  private pod(w: World, i: number, x: number, y: number, t: number, ground: Ground): void {
    if (this.nPods >= MOST) return;
    const b = w.bodies, ripe = podRipe(w, i), out = clamp(b.aiT[i] / 27), fx = b.lockX[i], fy = b.lockY[i], stir = b.ai[i] === AI.windup && !b.frozen[i] ? clamp((ripe - 1 + PODS.stirs / PODS.sprouts) / (PODS.stirs / PODS.sprouts)) : 0;
    const g = ground(fx + (x - fx) * out, fy + (y - fy) * out), o = this.o, shake = stir * 0.28, size = 1 + 0.12 * ripe + 0.4 * stir * stir + 0.06 * stir * Math.sin(t * 22);
    o.position.set(g.x, g.y + 4 * out * (1 - out) * 1.5 + 0.9 * (1 - out), g.z);
    o.rotation.set((1 - out) * 5 + shake * Math.sin(t * 31 + i), i * 1.9, shake * Math.sin(t * 27 + i * 2)); o.scale.set(size, size * (1 + 0.25 * stir), size); o.updateMatrix();
    const c = b.frozen[i] ? COLD : TINT.setRGB(1 + 0.5 * stir, 1 + 1.1 * stir, 1);
    this.pods.setColorAt(this.nPods, c); this.pods.setMatrixAt(this.nPods++, o.matrix);
    if (stir > 0) for (let j = 0; j < 4; j++) { const u = (t * 2 + j / 4) % 1, a = j * 1.7 + Math.floor(t * 2 + j / 4) * 2.1; this.clod(ground(x + Math.cos(a) * (0.4 + 0.4 * u), y + Math.sin(a) * (0.4 + 0.4 * u)), 1.6 * u * (1 - u), 0.8 * stir * (1 - u), u * 5, SOIL); }
  }

  /** The fallen: a walker's knot comes undone and settles, a pod is only its husk flying. */
  private lie(t: number, ground: Ground): void {
    this.fallen = this.fallen.filter((d) => t >= d.at && t - d.at < LIES + SINKS).slice(-MOST);
    for (const d of this.fallen) {
      const s = t - d.at, sink = smooth((s - LIES) / SINKS), g = ground(d.x, d.y);
      if (d.arch === ARCH.pod) { this.burst(ground, d.x, d.y, s / 0.55, 9, 1.4, d.seed, HUSK); continue; }
      const size = SIZE[d.arch], p = d.pose, u = clamp(s / 0.55), fell = u * u;
      p.swing = 0; p.lift = 0; p.over = p.over[3] > 0.7 ? ICE : [0.3, 0.25, 0.2, 0.35 * fell];
      p.head = fell; this.place(g, d.face, size, p, -sink * size * 0.8, 1 - 0.5 * fell);
      this.burst(ground, d.x, d.y, (s - 0.35) / 0.5, 7, size, d.seed, SOIL);
    }
  }

  hide(): void { this.group.removeFromParent(); this.seen.clear(); this.fallen = []; }
}

type Ground = (x: number, y: number) => THREE.Vector3;
const COLD = new THREE.Color(0.7, 1.3, 2), TINT = new THREE.Color();
const ROOTS_FOES: ReadonlySet<number> = new Set([ARCH.rootwalker, ARCH.pod, ARCH.rootling]);
/** Is this kind of enemy drawn here? (view3d/bodies.ts has no model for it.) */
export const isRootFoe = (arch: number): boolean => ROOTS_FOES.has(arch);
/** Is there a walker, a pod or a boar in this world? */
export const hasFurrowFoe = (w: World): boolean => { const b = w.bodies; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && (ROOTS_FOES.has(b.arch[i]) || isBoar(b.arch[i]))) return true; return false; };
