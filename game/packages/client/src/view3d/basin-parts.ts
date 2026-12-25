/**
 * The dry basin's machinery, made in code because it lights and moves (basin.ts puts it where it stands): the Water source, three
 * bronze arms leaning in round a stream that hangs in the air (water-stream.ts) with the shaft it turns, and the chain of buckets that hangs from the chain house's arm down into
 * the gorge. Sizes in u; each stands on 0.
 * why: design/2026-12-23-the-basins-look, design/2026-12-25-five-sources-in-motion
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { modelLoader } from '../world/gltf';
import { TP_TIME } from '../world/kit-render';

const URLS = import.meta.glob<string>('../../../../content/assets/basin/*.glb', { eager: true, query: '?url', import: 'default' });
/** Gives `use` the basin's own model of that name (Meshy; its base on 0, a lion's face to +z) once it has come. */
export function basinModel(name: 'boat' | 'spout' | 'arm', use: (m: THREE.Object3D) => void): void {
  const url = Object.entries(URLS).find(([k]) => k.endsWith(`/${name}.glb`))![1];
  const get = (): Promise<THREE.Object3D> => modelLoader().loadAsync(url).then((g) => g.scene).catch((e) => { console.warn(`the basin's ${name} has no model yet`, e); return new Promise((r) => setTimeout(r, 5000)).then(get); });
  void get().then((m) => { m.traverse((o) => { o.castShadow = o.receiveShadow = true; }); use(m); });
}

export const WATER_VERTEX = 'varying vec2 vUv; varying vec3 vW; varying vec3 vN; void main() { vUv = uv; vN = normalize(normalMatrix * normal); vec4 p = modelMatrix * vec4(position, 1.0); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }';
export const NOISE = 'float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }';
/** Water running fast along uv.x, white where it breaks and where it nears the height `low`, under which it is gone. */
export const running = (low: { value: number }): THREE.ShaderMaterial => new THREE.ShaderMaterial({ uniforms: { uT: TP_TIME, uLow: low }, vertexShader: WATER_VERTEX, fragmentShader: `
  uniform float uT, uLow; varying vec2 vUv; varying vec3 vW, vN; ${NOISE}
  void main() {
    if (vW.y < uLow) discard;
    float s = n2(vec2(vUv.y * 9.0, vUv.x * 5.0 - uT * 3.4)) * 0.65 + n2(vec2(vUv.y * 17.0, vUv.x * 11.0 - uT * 5.0)) * 0.35;
    float white = smoothstep(0.42, 0.72, s + 0.35 * smoothstep(0.45, 0.0, vW.y - uLow));
    vec3 c = mix(vec3(0.02, 0.42, 0.5), vec3(0.12, 0.66, 0.68), 0.5 + 0.5 * vN.y);
    gl_FragColor = vec4(mix(c, vec3(0.86, 0.95, 0.93), white), 1.0);
  }  ` });

/**
 * The Water source over its round steps, u: how high its floor is over the ground (greybox.py `water-well-steps`), how far up
 * from it the stream's middle hangs, and its arms: how far out their feet stand, their scale to the model's, and where a foot's
 * middle is in the model.
 */
export const SOURCE = { floor: 1, hangs: 2.15, out: 2.08, size: 2.4, foot: [0.142, -0.952] } as const;
/** Each arm: where round the ring it stands (rad, east by south), and how it has sagged while the source is dead: inward (negative: out) and sideways, rad. */
const ARMS = [[Math.PI / 6, -0.3, 0.1], [(5 * Math.PI) / 6, 0.12, -0.2], [-Math.PI / 2, -0.17, 0.24]] as const;
/** The shaft that carries its turning to the chain house, counted from the source: from, to, u over the ground, how thick, and rad/s. */
const SHAFT = { from: [2.95, -1.31], to: [6.9, -3.07], up: 0.3, r: 0.13, pace: 1.9 } as const;

const brass = () => new THREE.MeshStandardMaterial({ color: 0xa88b4c, roughness: 0.42, metalness: 0.35 });
const lathe = (pts: readonly (readonly [number, number])[], sides: number) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), sides);
const mesh = (g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };

/** `g` all in one colour, for parts of several colours in one mesh. */
function dyed(g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  return g.setAttribute('color', new THREE.BufferAttribute(a, 3));
}

/** `g` drawn in to a point over the first `rings` of the tube round `path`, so water starts as a lip and not a cut end. */
function thinned(g: THREE.TubeGeometry, path: THREE.Curve<THREE.Vector3>, rings: number): THREE.BufferGeometry {
  const a = g.attributes.position, { tubularSegments, radialSegments } = g.parameters, p = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < rings; i++) {
    path.getPointAt(i / tubularSegments, c);
    for (let j = 0; j <= radialSegments; j++) { const n = i * (radialSegments + 1) + j; p.fromBufferAttribute(a, n).sub(c).multiplyScalar(Math.sqrt(i / rings)).add(c); a.setXYZ(n, p.x, p.y, p.z); }
  }
  return g;
}

/** What the arms' painted bronze is multiplied by, and the shaft's own. */
const BRONZE = 0x949c97, SHAFT_BRONZE = 0x6e4f30;
/** What holds the Water source: its group stands on the ground, in the world's scene. */
export class WaterArms {
  readonly group = new THREE.Group();
  private readonly arms = ARMS.map(([a]) => {
    const stand = new THREE.Group(), lean = new THREE.Group();
    stand.position.set(Math.cos(a) * SOURCE.out, SOURCE.floor, Math.sin(a) * SOURCE.out);
    stand.rotation.y = -a;   // (the model's own lean is toward -x: in to the middle)
    stand.add(lean); this.group.add(stand);
    return lean;
  });
  private readonly shaft: THREE.Mesh;
  private last = 0;

  constructor() {
    basinModel('arm', (m) => {
      // darker and cooler than it was painted: beside warm stone in golden light it would sink into it
      m.traverse((o) => { ((o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined)?.color.setHex(BRONZE); });
      m.scale.setScalar(SOURCE.size); m.position.set(-SOURCE.foot[0] * SOURCE.size, -SOURCE.foot[1] * SOURCE.size - 0.03, 0);
      this.arms.forEach((arm, n) => arm.add(n ? m.clone() : m));
    });
    const { from, to, up, r } = SHAFT, dx = to[0] - from[0], dz = to[1] - from[1], long = Math.hypot(dx, dz), metal = new THREE.MeshStandardMaterial({ color: SHAFT_BRONZE, roughness: 0.5, metalness: 0.3 }), way = new THREE.Group();
    way.position.set(from[0], up, from[1]); way.rotation.y = -Math.atan2(dz, dx);
    // (six-sided, with square collars, so that it is seen to turn)
    const collar = (x: number, w: number, q: number) => new THREE.BoxGeometry(w, q, q).translate(x, 0, 0);
    this.shaft = mesh(mergeGeometries([new THREE.CylinderGeometry(r, r, long, 6).rotateZ(Math.PI / 2).translate(long / 2, 0, 0).toNonIndexed(), ...[collar(0.12, 0.24, 0.5), collar(long * 0.5, 0.16, 0.38), collar(long - 0.1, 0.2, 0.46)].map((g) => g.toNonIndexed())])!, metal);
    way.add(this.shaft, mesh(mergeGeometries([0.27, 0.76].map((k) => new THREE.BoxGeometry(0.34, 0.62, 0.62).translate(long * k, -0.1, 0)))!, metal));
    this.group.add(way);
  }

  /** `up`: how far the arms have come upright, 0 to 1; `turns`: does the shaft; t: s. */
  sync(up: number, turns: boolean, t: number): void {
    ARMS.forEach(([, inward, aside], n) => {
      const k = 1 - Math.max(0, Math.min(1, up * 1.5 - n * 0.25));   // (one after another)
      const e = k * k * (3 - 2 * k), l = this.arms[n];
      l.rotation.set(aside * e, 0, inward * e); l.position.y = -0.4 * (Math.abs(inward) + Math.abs(aside)) * e;   // (the foot's raised edge has gone into the broken paving as far as the other has come up)
    });
    if (turns) this.shaft.rotation.x = (this.shaft.rotation.x + Math.max(0, Math.min(0.1, t - this.last)) * SHAFT.pace) % (Math.PI * 2);
    this.last = t;
  }
}

/**
 * The chain of buckets over the gorge, from the wheel's axle: u over the ground, its radius, how far down the chain goes, how
 * many buckets hang on it, and u/s it runs. The arm: u back to where it comes out of the chain house's roof, and how high there.
 */
const CHAIN = { up: 7.2, r: 0.85, down: 17, buckets: 14, pace: 1.6 } as const, ARM = { long: 5.2, low: 5.35 } as const;
/** u the arm and its trough go on in under the roof. */
const IN = 0.8;

const AXLE = new THREE.Vector3(0, 0, 1), WHOLE = new THREE.Vector3(1, 1, 1), GONE = new THREE.Vector3(0, 0, 0);

/** The arm out of the chain house (which stands to its -x) with the trough on it, its wheel, and the chain over it with its buckets. */
export class BucketChain {
  readonly group = new THREE.Group();
  private wheel: THREE.Mesh;
  private pails: THREE.InstancedMesh;
  private full: THREE.InstancedMesh;
  private trough: THREE.Mesh;
  private run = 0;
  private last = -1;
  private turning = false;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private at = new THREE.Vector3();

  constructor() {
    const wood = new THREE.MeshStandardMaterial({ color: 0x66503c, roughness: 0.9 }), iron = new THREE.MeshStandardMaterial({ color: 0x4a4440, roughness: 0.7, metalness: 0.3 }), metal = brass();
    const slope = Math.atan2(CHAIN.up - ARM.low, ARM.long), long = Math.hypot(ARM.long, CHAIN.up - ARM.low), head = CHAIN.r + 0.45;
    // (laid along the arm from the wheel's axle back to the roof, then tilted)
    const beam = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const arm = (g: THREE.BufferGeometry) => g.rotateZ(slope).translate(0, CHAIN.up, 0);
    const sides = [-1, 1].map((s) => arm(beam(long + 0.5 + IN, 0.5, 0.16, (-long - IN) / 2 + 0.2, 0, s * 0.55))), floor = arm(beam(long - head + IN, 0.1, 1, -(long + head + IN) / 2, -0.12, 0));
    const braces = [-1, 1].map((s) => new THREE.BoxGeometry(3.1, 0.2, 0.16).rotateZ(0.85).translate(-ARM.long + 1.95, ARM.low - 0.85, s * 0.4));
    const straps = [-1, 1].flatMap((s) => [0.1, 0.42, 0.72].map((k) => arm(beam(0.26, 0.6, 0.06, -head - k * (long - head), 0, s * 0.65)))
      .concat(arm(beam(long + 0.5 + IN, 0.07, 0.2, (-long - IN) / 2 + 0.2, 0.28, s * 0.55)), new THREE.CylinderGeometry(0.42, 0.42, 0.12, 16).rotateX(Math.PI / 2).translate(0, CHAIN.up, s * 0.68), new THREE.CylinderGeometry(0.5, 0.5, 0.12, 16).rotateX(Math.PI / 2).translate(-ARM.long + 1.35, ARM.low + 0.5, s * 0.68)));
    this.group.add(mesh(mergeGeometries([...sides, floor, ...braces])!, wood), mesh(mergeGeometries(straps)!, metal));
    const rim = [new THREE.TorusGeometry(CHAIN.r - 0.1, 0.12, 8, 26), new THREE.CylinderGeometry(0.18, 0.18, 1.2, 12).rotateX(Math.PI / 2), ...[0, 1, 2].map((k) => beam(2 * CHAIN.r - 0.2, 0.12, 0.12, 0, 0, 0).rotateZ((k * Math.PI) / 3))];
    this.wheel = mesh(mergeGeometries(rim)!, metal);
    this.wheel.position.y = CHAIN.up;
    // the windlass on the chain house's floor, its rope wound on
    const hub = -ARM.long - 1.1, house = [new THREE.CylinderGeometry(0.42, 0.42, 1.5, 14).rotateX(Math.PI / 2).translate(hub, 1.35, 0), ...[-1, 1].flatMap((s) => [new THREE.BoxGeometry(0.2, 1.7, 0.2).translate(hub, 0.85, s * 0.95), new THREE.CylinderGeometry(0.6, 0.6, 0.12, 14).rotateX(Math.PI / 2).translate(hub, 1.35, s * 0.72)])];
    this.group.add(mesh(mergeGeometries(house)!, wood));
    const links = [-1, 1].flatMap((s) => [-1, 1].map((z) => new THREE.BoxGeometry(0.06, CHAIN.down, 0.06).translate(s * CHAIN.r, CHAIN.up - CHAIN.down / 2, z * 0.24)));
    this.group.add(this.wheel, mesh(mergeGeometries(links)!, iron));
    // what the buckets tip out: down onto the trough's head, and along it into the house
    const path = new THREE.CatmullRomCurve3([new THREE.Vector3(-CHAIN.r * 0.7, CHAIN.up + 0.95, 0), new THREE.Vector3(-head - 0.1, CHAIN.up + 0.45, 0), ...[0.25, 0.6, 1.2].map((k) => { const x = head + k * (long - head); return new THREE.Vector3(-x * Math.cos(slope), CHAIN.up - x * Math.sin(slope) + 0.08, 0); })]);
    this.trough = new THREE.Mesh(thinned(new THREE.TubeGeometry(path, 30, 0.34, 8), path, 6).scale(1, 1, 1.25).translate(0, -0.3, 0), running({ value: -1e4 }));
    this.group.add(this.trough);
    const pail = mergeGeometries([dyed(lathe([[0, -0.75], [0.27, -0.75], [0.37, -0.1], [0.31, -0.1], [0.23, -0.6], [0, -0.6]], 10), 0x7d6248), ...[[0.305, -0.6], [0.36, -0.22]].map(([r, y]) => dyed(new THREE.CylinderGeometry(r + 0.012, r - 0.004, 0.08, 10, 1, true).translate(0, y, 0), 0x3c3835)), dyed(new THREE.TorusGeometry(0.34, 0.03, 4, 10, Math.PI).translate(0, -0.12, 0), 0x3c3835)])!;
    this.pails = new THREE.InstancedMesh(pail, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), CHAIN.buckets);
    this.pails.castShadow = this.pails.receiveShadow = true;
    this.full = new THREE.InstancedMesh(new THREE.CircleGeometry(0.31, 10).rotateX(-Math.PI / 2).translate(0, -0.17, 0), new THREE.MeshStandardMaterial({ color: 0x2ab6bd, roughness: 0.2, emissive: 0x0b5a66, emissiveIntensity: 0.6 }), CHAIN.buckets);
    // (its bounds are the whole chain's, not one bucket's)
    for (const m of [this.pails, this.full]) { m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, CHAIN.up - CHAIN.down / 2, 0), CHAIN.down / 2 + 2); this.group.add(m); }
    this.place(false);
  }

  /** `turns`: the well turns it. t: s. */
  sync(turns: boolean, t: number): void {
    const dt = this.last < 0 ? 0 : Math.max(0, Math.min(0.1, t - this.last));
    this.last = t;
    this.trough.visible = turns;
    if (!turns && !this.turning) return;
    this.turning = turns;   // (stopped, as after going back to before the well was mended, its buckets hang empty)
    if (turns) this.run += dt * CHAIN.pace;
    this.place(turns);
  }

  private place(full: boolean): void {
    const over = Math.PI * CHAIN.r, loop = 2 * CHAIN.down + over, { m, q, at } = this;
    for (let n = 0; n < CHAIN.buckets; n++) {
      // up on the gorge's side, over the wheel, tipping out toward the house, and down empty
      const s = (this.run + (n * loop) / CHAIN.buckets) % loop, a = Math.max(0, Math.min(1, (s - CHAIN.down) / over)) * Math.PI;
      if (s < CHAIN.down) at.set(CHAIN.r, CHAIN.up - CHAIN.down + s, 0);
      else if (s < CHAIN.down + over) at.set(CHAIN.r * Math.cos(a), CHAIN.up + CHAIN.r * Math.sin(a), 0);
      else at.set(-CHAIN.r, CHAIN.up - (s - CHAIN.down - over), 0);
      q.setFromAxisAngle(AXLE, 2.2 * Math.sin(a) ** 2);
      this.pails.setMatrixAt(n, m.compose(at, q, WHOLE));
      this.full.setMatrixAt(n, m.compose(at, q, full && a < 0.7 ? WHOLE : GONE));
    }
    this.pails.instanceMatrix.needsUpdate = this.full.instanceMatrix.needsUpdate = true;
    this.wheel.rotation.z = this.run / CHAIN.r;
  }
}
