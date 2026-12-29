/**
 * What the wild animals wear (animals.ts): loose fur over the sculpted body, and the smoke a cursed one turns into after dark.
 * Both are thin layers of the animal's own body, drawn as instances of it and carried by its bones, so they fit every move.
 * A layer of fur is a slice through tufts that narrow toward their tips. The smoke has a black core, a little inside the body,
 * and layers that thin out outward and trail behind when it runs; only the eyes are sharp. Going from one to the other, the
 * smoke takes the body from the rump forward along a torn, darkening edge. Look only.
 * why: design/2026-12-28-animals-with-loose-fur
 */
import * as THREE from 'three';
import { moodLit } from '../world/mood';
import { NOISE_TEX } from './fx/glsl';
import { NOISE_U } from './fx/noise-tex';

/** A model's own numbers (glb extras, tools/kit/fit_wild.py): how much of a mane it has (0 to 1; the fur is short there, so its big sculpted clumps show), the bone of its skull, and its eyes there with their size. */
export interface PeltSpec { mane: number; skull: string; eyes: [number, number, number][]; eye: number }

/** How many layers each is drawn in. */
const HAIRS = 10, PUFFS = 14;
/** The shortest fur drawn, as a share of the animal's height. */
const BARE = 0.003;

/** What the moon gives a coat, and how much of it. */
const MOON = 0xc9d6ff, CATCHES = 0.34;

const smooth = (a: number, b: number, x: number): number => THREE.MathUtils.smoothstep(x, a, b);

/** For each point of a body (front toward +z): xyz which way the fur lies, w how long it is. Legs and face have next to none. */
function lie(geo: THREE.BufferGeometry, maned: number): THREE.BufferAttribute {
  const B = geo.boundingBox!, H = B.max.y - B.min.y, P = geo.attributes.position, N = geo.attributes.normal, out = new Float32Array(P.count * 4), n = new THREE.Vector3(), f = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    const y = (P.getY(i) - B.min.y) / H, z = (P.getZ(i) - B.min.z) / (B.max.z - B.min.z); n.fromBufferAttribute(N, i);
    const body = smooth(0.34, 0.46, y) * (0.1 + 0.9 * (1 - smooth(0.8, 0.88, z) * smooth(0.62, 0.72, y)) * (1 - smooth(0.8, 0.86, y)));
    const mane = maned * smooth(0.55, 0.7, z) * smooth(0.42, 0.55, y), tail = 1 - smooth(0.06, 0.13, z);
    f.set(0, -0.35 - 0.9 * mane - 0.6 * (1 - Math.abs(n.y)), -1 + 0.55 * mane);
    f.addScaledVector(n, -f.dot(n)).normalize().toArray(out, i * 4);
    out[i * 4 + 3] = (0.021 * (1 - 0.75 * mane) + 0.046 * tail) * H * body;
  }
  return new THREE.BufferAttribute(out, 4);
}

const layered = (geo: THREE.BufferGeometry, layers: number): THREE.InstancedBufferGeometry => {
  const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.instanceCount = layers;
  for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  return g;
};
/** The body with every corner drawn to the first one in its cube of space, 1 / `cells` of its height wide: about a fifth of the triangles, for what is only seen through smoke. */
function rough(geo: THREE.BufferGeometry, high: number, cells: number): number[] {
  const P = geo.attributes.position, idx = geo.index!, first = new Map<string, number>(), out: number[] = [], had = new Set<string>();
  const to = (v: number): number => { const k = [P.getX(v), P.getY(v), P.getZ(v)].map((c) => Math.round((c / high) * cells)).join(); if (!first.has(k)) first.set(k, v); return first.get(k)!; };
  for (let i = 0; i < idx.count; i += 3) {
    const t = [to(idx.getX(i)), to(idx.getX(i + 1)), to(idx.getX(i + 2))], key = [...t].sort((a, b) => a - b).join();
    if (t[0] !== t[1] && t[1] !== t[2] && t[2] !== t[0] && !had.has(key)) { had.add(key); out.push(...t); }
  }
  return out;
}
interface Shapes { hair: THREE.InstancedBufferGeometry; puffs: THREE.InstancedBufferGeometry; high: number }
const shapes = new WeakMap<THREE.BufferGeometry, Shapes>();
/** The layers' geometry, made once a model: the fur's leaves out every triangle that grows none. */
function shapesOf(geo: THREE.BufferGeometry, mane: number): Shapes {
  let s = shapes.get(geo);
  if (!s) {
    geo.computeBoundingBox();
    const high = geo.boundingBox!.max.y - geo.boundingBox!.min.y, hair = layered(geo, HAIRS), fur = lie(geo, mane), idx = geo.index!, keep: number[] = [];
    for (let i = 0; i < idx.count; i += 3) { const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]; if (t.some((v) => fur.getW(v) > BARE * high)) keep.push(...t); }
    hair.setAttribute('fur', fur); hair.setIndex(keep);
    const puffs = layered(geo, PUFFS); puffs.setIndex(rough(geo, high, 22));
    shapes.set(geo, s = { hair, puffs, high });
  }
  return s;
}

/** A narrow eye with a hard middle and a faint glow round it. */
let dot: THREE.CanvasTexture | null = null;
function eyeDot(): THREE.CanvasTexture {
  if (dot) return dot;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const x = cv.getContext('2d')!, g = x.createRadialGradient(32, 32, 1, 32, 32, 31);
  for (const [at, a] of [[0, 1], [0.42, 1], [0.52, 0.3], [1, 0]]) g.addColorStop(at, `rgba(255,250,225,${a})`);
  x.setTransform(1, 0, 0, 0.5, 0, 16); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (dot = new THREE.CanvasTexture(cv));
}

/** How far the smoke's edge has still to go to a point `r` of the body as sculpted: under 0 it has been taken. */
const TO_GO = 'float toGo(vec3 r) { return 0.55 * clamp(r.z + 0.5, 0.0, 1.0) + 0.3 * vnoise3(r * 8.0) + 0.15 * vnoise3(r * 23.0) + 0.02 - uSmoke * 1.04; }';
/** What the smoke has left of the fur, darker toward its edge. */
const KEPT = 'if (uSmoke > 0.0) { float go = toGo(vRest); if (go < 0.0) discard; diffuseColor.rgb *= smoothstep(0.0, 0.16, go); }';
/** The noise's sampler wants a precision in a standard material's shader. */
const NOISE = `precision highp sampler3D;\n${NOISE_TEX}\n${TO_GO}`;

type Uniforms = Record<'uT' | 'uGo' | 'uSmoke' | 'uHigh', { value: number }>;

/** Body, fur or core: a lit or plain material whose points move by `move`, with the change to smoke. */
function patch<M extends THREE.Material>(m: M, u: Uniforms, key: string, vert: string, move: string, frag: string, map: string): M {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, NOISE_U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uT, uGo, uHigh; varying vec3 vRest;\n${vert}`).replace('#include <begin_vertex>', `vRest = position / uHigh;\n${move}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uSmoke; varying vec3 vRest;\n${NOISE}\n${frag}`).replace('#include <map_fragment>', `#include <map_fragment>\n${map}`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

const HAIR_VERT = 'attribute vec4 fur; varying vec4 vFur; varying float vH;';
const HAIR_MOVE = /* glsl */ `
  float h = (float(gl_InstanceID) + 1.0) / ${HAIRS}.0; vH = h; vFur = vec4(fur.xyz, fur.w / uHigh);
  float wave = sin(uT * 3.0 + position.z * 5.0 + position.y * 3.0) + 0.5 * sin(uT * 5.3 + position.x * 9.0 - position.z * 8.0);
  vec3 sway = vec3(0.25 * wave, 0.3 * wave * uGo, -1.1 * uGo) * (0.25 + 0.75 * uGo) + vec3(0.2 * wave, 0.0, 0.0);
  vec3 transformed = position + fur.w * (normal * (h * 0.75 - 0.3 * h * h) + (fur.xyz * 1.3 + sway) * h * h);`;
const HAIR_FRAG = 'varying vec4 vFur; varying float vH; vec3 hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }';
// the nearest tuft, measured shorter along the way the fur lies, so that tufts are long that way
const HAIR_MAP = /* glsl */ `
  if (vFur.w < ${BARE.toFixed(4)}) discard;
  ${KEPT}
  vec3 q = vRest * 34.0, c = floor(q - 0.5), on = normalize(vFur.xyz), own = vec3(0.0); float best = 1e3;
  for (int i = 0; i < 8; i++) {
    vec3 k = c + vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1), r = hash3(k + 50.0), d = q - (k + 0.15 + 0.7 * r);
    d -= on * dot(d, on) * 0.55; float D = dot(d, d);
    if (D < best) { best = D; own = r; }
  }
  if (sqrt(best) > 0.65 * (1.0 - vH / (0.55 + 0.45 * own.x))) discard;
  diffuseColor.rgb *= mix(0.82, 1.2, vH) * (0.94 + 0.14 * own.y);`;

const SMOKE_VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
uniform float uT, uGo, uHigh; varying float vH, vEdge; varying vec3 vP, vRest;
precision highp sampler3D;
${NOISE_TEX}
void main() {
  float h = float(gl_InstanceID) / ${PUFFS - 1}.0; vH = h;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  vec3 q = position / uHigh; vRest = q; float n = vnoise3(q * 6.0 + vec3(0.0, -uT * 0.9, uT * 0.5));
  vec3 transformed = position + normal * uHigh * (-0.012 + h * 0.10 * (0.5 + n));
  #include <skinning_vertex>
  transformed += uHigh * vec3(0.05 * h * sin(uT * 2.0 + q.z * 7.0 + q.y * 5.0), h * h * (0.05 + 0.12 * n * (1.0 - uGo)), -h * h * (0.06 + 0.62 * uGo) * (0.25 + 1.3 * n));
  vP = transformed / uHigh + vec3(0.0, -uT * 0.25, 0.0);
  vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
  vEdge = clamp(dot(normalize(normalMatrix * objectNormal), normalize(-mv.xyz)), 0.0, 1.0);
  gl_Position = projectionMatrix * mv;
}`;
const SMOKE_FRAG = /* glsl */ `
uniform float uSmoke, uPale; varying float vH, vEdge; varying vec3 vP, vRest;
${NOISE}
void main() {
  float n = 0.65 * vnoise3(vP * 7.0) + 0.35 * vnoise3(vP * 17.0), thin = mix(0.12, 0.62, vH);
  float a = smoothstep(0.12, -0.06, toGo(vRest)) * smoothstep(thin, thin + 0.3, n) * mix(0.62, 0.19, sqrt(vH)) * smoothstep(0.0, 0.55, vEdge);
  gl_FragColor = vec4(mix(vec3(0.0009, 0.0008, 0.0016), vec3(0.015, 0.013, 0.027), vH * vH * vH) + uPale * vec3(0.42, 0.46, 0.6) * (0.35 + 0.65 * vH) * smoothstep(0.2, 0.85, n), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`;

/** One animal's fur and smoke. `body`: its skinned mesh, already in a scene of its own (a clone), whose picture and material it takes over. */
export class Pelt {
  private readonly u: Uniforms;
  private readonly hair: THREE.SkinnedMesh;
  private readonly puffs: THREE.SkinnedMesh;
  private readonly core: THREE.SkinnedMesh;
  private readonly eyes: THREE.Sprite[] = [];
  private readonly made: THREE.Material[] = [];

  private readonly coat: THREE.MeshStandardMaterial[] = [];
  private shine = 0;

  /** `pale`: how silver the outside of its smoke is, 0 (all black) to 1. `moon`: its coat can catch the moon (`update`). */
  constructor(private readonly body: THREE.SkinnedMesh, spec: PeltSpec, pale = 0, moon = false) {
    const { hair, puffs, high } = shapesOf(body.geometry, spec.mane), map = (body.material as THREE.MeshStandardMaterial).map;
    const u = this.u = { uT: { value: Math.random() * 50 }, uGo: { value: 0 }, uSmoke: { value: 0 }, uHigh: { value: high } };
    const round = new THREE.Sphere(new THREE.Vector3(0, high / 2, 0), high * 1.4);   // (holds every move and the smoke's tail)
    const over = (g: THREE.BufferGeometry, m: THREE.Material): THREE.SkinnedMesh => {
      const o = new THREE.SkinnedMesh(g, m); o.bind(body.skeleton, body.bindMatrix); o.boundingSphere = round; o.raycast = () => {}; body.parent!.add(o); this.made.push(m); return o;
    };
    const skin = patch(new THREE.MeshStandardMaterial({ map, roughness: 0.95 }), u, 'pelt-skin', '', 'vec3 transformed = position;', '', KEPT);
    moodLit(skin); body.material = skin; this.made.push(skin); body.boundingSphere = round;
    const loose = patch(new THREE.MeshStandardMaterial({ map, roughness: 0.95 }), u, 'pelt-hair', HAIR_VERT, HAIR_MOVE, HAIR_FRAG, HAIR_MAP);
    if (moon) for (const m of [skin, loose]) { m.emissive.setHex(MOON); m.emissiveMap = map; m.emissiveIntensity = 0; this.coat.push(m); }
    moodLit(loose); this.hair = over(hair, loose); this.hair.receiveShadow = true;
    this.core = over(body.geometry, patch(new THREE.MeshBasicMaterial({ color: 0x010103 }), u, 'pelt-core', '', 'vec3 transformed = position - normal * uHigh * 0.012;', '', 'if (toGo(vRest) > 0.0) discard;'));
    this.puffs = over(puffs, new THREE.ShaderMaterial({ uniforms: { ...u, ...NOISE_U, uPale: { value: pale } }, vertexShader: SMOKE_VERT, fragmentShader: SMOKE_FRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.puffs.renderOrder = 2;
    const skull = body.skeleton.bones.find((b) => b.name === spec.skull), light = new THREE.SpriteMaterial({ map: eyeDot(), color: 0xfff3cf, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.made.push(light);
    for (const at of spec.eyes) { const e = new THREE.Sprite(light); e.position.fromArray(at); e.scale.setScalar(spec.eye * 0.8); e.renderOrder = 3; e.raycast = () => {}; skull?.add(e); this.eyes.push(e); }
    this.set(0);
  }

  private set(smoke: number): void {
    this.u.uSmoke.value = smoke;
    this.body.visible = this.hair.visible = smoke < 1; this.core.visible = this.puffs.visible = smoke > 0;
    this.body.castShadow = smoke < 0.5;   // (smoke throws no shadow)
    for (const e of this.eyes) { e.visible = smoke > 0.6 || this.shine > 0; e.material.opacity = Math.max(smooth(0.6, 1, smoke), this.shine); }
  }

  /** Its next `dt` s. `go`: how fast it goes, 0 to 1 at a full run; `smoke`: how much of it is smoke; `shine`: how far its eyes and coat catch the light in the dark. */
  update(dt: number, go: number, smoke: number, shine = 0): void {
    this.u.uT.value += dt; this.u.uGo.value += (go - this.u.uGo.value) * Math.min(1, dt * 6);
    for (const m of this.coat) m.emissiveIntensity = shine * CATCHES;
    if (smoke !== this.u.uSmoke.value || shine !== this.shine) { this.shine = shine; this.set(smoke); }
  }

  dispose(): void { for (const m of this.made) m.dispose(); }
}
