/**
 * What holds the dead up (sim trip.ts bonds): a soft line of green light over the ground from whoever called them to each of them, with a
 * brighter stretch that runs out along it, and a light on him that grows with every one he holds, so that a player sees where they come from and what ends it.
 * A wound that one of them takes for him (Stop.warded) runs out along its line as a violet pulse and bursts there, so that it is seen why he isn't hurt.
 */
import * as THREE from 'three';
import { tag } from '../census';

/** Lines at once, and straight pieces in each. */
const MOST = 40, PIECES = 14;
/** u over the ground that a line lies, how far it strays to the sides, its half width (glow and all) with one of them up and at the most, and how many up are the most. */
const OVER = 0.2, STRAYS = 0.6, THIN = 0.2, THICK = 0.44, MANY = 16;
/** u from his middle that the lines begin, so that they don't pile up into one bright spot. */
const CLEAR = 1.3;
/** The light behind him: how high it stands with one of them up and for each more, and its half width; and the glow on the ground round his feet. */
const HIGH = 2.6, MORE = 0.34, WIDE = 1.35, POOL = 1.9;

/** s a wound takes along its line, and the line's half width meanwhile, u. */
const RUNS = 0.3, WOUND = 0.62;
const VERT = 'varying vec2 vUv; varying float vSeed; varying float vWound; attribute float seed; attribute float wound; void main() { vUv = uv; vSeed = seed; vWound = wound; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const COLOR = 'const vec3 DIM = vec3(0.04, 0.62, 0.33), BRIGHT = vec3(0.36, 1.0, 0.62);';
/** uv: along the line, and across it (-1 to 1). The light adds to what is under it (alpha 0); the violet covers it, since violet light added to sunlit straw comes out white. */
const LINE = `${COLOR} uniform float t, each; varying vec2 vUv; varying float vSeed; varying float vWound; void main() {
  float a = abs(vUv.y), core = exp(-a * a * 26.0), halo = (1.0 - a) * (1.0 - a);
  float run = 0.5 + 0.5 * cos((vUv.x * 0.8 - t * 0.55 - vSeed) * 6.2832); run *= run;
  float ends = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.93, vUv.x);
  gl_FragColor = vec4((DIM * halo * 0.5 + mix(DIM, BRIGHT, 0.35 + 0.65 * run) * core * (0.45 + 0.5 * run)) * ends * each, 1.0);
  float bead = vWound < 0.0 ? 0.0 : exp(-pow((vUv.x - min(vWound, 1.0)) * (vUv.x > vWound ? 14.0 : 4.0), 2.0)) * (1.0 - clamp(vWound - 1.0, 0.0, 1.0)), round = exp(-a * a * 4.0) * (1.0 - a);
  float cover = min(1.0, 1.7 * bead * round);
  gl_FragColor = vec4(gl_FragColor.rgb * (1.0 - cover) + (vec3(0.42, 0.06, 1.0) + vec3(0.5, 0.45, 0.2) * core * core) * cover, cover); }`;
/** uv: across (-1 to 1) and up (0 to 1). */
const TALL = `${COLOR} uniform float t, much; varying vec2 vUv; varying float vSeed; void main() {
  float a = abs(vUv.x), soft = exp(-a * a * 5.0) * (1.0 - a), up = pow(1.0 - vUv.y, 1.5) * smoothstep(0.0, 0.05, vUv.y);
  float streaks = 0.7 + 0.18 * sin(vUv.x * 23.0 + sin(vUv.y * 3.0 - t * 1.3) * 1.4) + 0.12 * sin(vUv.x * 41.0 - t * 0.9 + vUv.y * 5.0);
  gl_FragColor = vec4(mix(DIM, BRIGHT, soft * 0.4) * soft * up * streaks * much, 1.0); }`;
/** uv: from the middle of the glow (-1 to 1 both ways). */
const FLAT = `${COLOR} uniform float t, much; varying vec2 vUv; varying float vSeed; void main() {
  float r = max(0.0, 1.0 - length(vUv)); gl_FragColor = vec4(mix(DIM, BRIGHT, r * r) * r * r * (0.92 + 0.08 * sin(t * 3.0)) * much, 1.0); }`;

/** A square with uv from -1 to 1 across and `up` to 1 the other way. */
function square(up: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), y = up < 0 ? -1 : 0;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, y, 0, 1, y, 0, 1, 1, 0, -1, 1, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([-1, up, 1, up, 1, 1, -1, 1], 2)).setAttribute('seed', new THREE.Float32BufferAttribute([0, 0, 0, 0], 1));
  return g.setIndex([0, 1, 2, 0, 2, 3]);
}

export class BondsView {
  private readonly time = { value: 0 }; private readonly much = { value: 0 }; private readonly each = { value: 1 };
  private readonly lines: THREE.Mesh; private readonly tall: THREE.Mesh; private readonly pool: THREE.Mesh;
  private readonly pos = new Float32Array(MOST * (PIECES + 1) * 6); private readonly wound = new Float32Array(MOST * (PIECES + 1) * 2);

  constructor(private readonly parent: THREE.Object3D) {
    const light = (fragmentShader: string): THREE.ShaderMaterial => new THREE.ShaderMaterial({ uniforms: { t: this.time, much: this.much, each: this.each }, vertexShader: VERT, fragmentShader, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const g = new THREE.BufferGeometry(), uv: number[] = [], seed: number[] = [], index: number[] = [];
    for (let i = 0; i < MOST; i++) for (let k = 0; k <= PIECES; k++) {
      const v = (i * (PIECES + 1) + k) * 2;
      uv.push(k / PIECES, -1, k / PIECES, 1); seed.push((i * 0.618) % 1, (i * 0.618) % 1);
      if (k < PIECES) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1)).setAttribute('wound', new THREE.BufferAttribute(this.wound, 1).setUsage(THREE.DynamicDrawUsage)); g.setIndex(index);
    const m = light(LINE); m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
    this.lines = tag(new THREE.Mesh(g, m), 'effects'); this.lines.name = 'bonds';
    this.tall = new THREE.Mesh(square(0), light(TALL)); this.pool = new THREE.Mesh(square(-1), light(FLAT)); this.pool.rotation.x = -Math.PI / 2;
    this.lines.add(this.tall, this.pool);
    for (const m of [this.lines, this.tall, this.pool]) { m.frustumCulled = false; m.raycast = () => {}; }
  }

  /** `pairs`: who holds whom, all by the same one; `hurt`: s since that one last took a wound for him. */
  sync(pairs: readonly (readonly [number, number])[], t: number, at: (i: number) => readonly [number, number], ground: (x: number, y: number) => THREE.Vector3, hurt: (i: number) => number = () => Infinity): void {
    if (!this.lines.parent) this.parent.add(this.lines);
    this.time.value = t;
    const grown = Math.min(1, pairs.length / MANY), thin = THIN + (THICK - THIN) * grown * 0.4, shown = pairs.slice(0, MOST);
    let n = 0;
    shown.forEach(([by, to], line) => {
      const s = hurt(to), run = s < RUNS * 2 ? s / RUNS : -1, half = run < 0 ? thin : Math.max(thin, WOUND);
      this.wound.fill(run, line * (PIECES + 1) * 2, (line + 1) * (PIECES + 1) * 2);
      const c = at(by), q = at(to), d = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1, clear = Math.min(CLEAR, d / 2) / d, p = [c[0] + (q[0] - c[0]) * clear, c[1] + (q[1] - c[1]) * clear], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, seed = (to * 0.618) % 1;
      for (let k = 0; k <= PIECES; k++) {
        const u = k / PIECES, off = STRAYS * Math.sin(u * Math.PI) * Math.sin(u * 5 + t * 0.9 + seed * 9);
        for (const s of [off - half, off + half]) { const g = ground(p[0] + dx * u - (dy / l) * s, p[1] + dy * u + (dx / l) * s); this.pos[n++] = g.x; this.pos[n++] = g.y + OVER; this.pos[n++] = g.z; }
      }
    });
    this.lines.geometry.setDrawRange(0, shown.length * PIECES * 6); this.lines.geometry.attributes.position.needsUpdate = this.lines.geometry.attributes.wound.needsUpdate = true;
    const him = ground(...at(pairs[0][0]));
    this.each.value = 1 / (1 + pairs.length / 5); // (many lie over each other where the dead crowd together)
    this.much.value = 0.45 + 0.95 * grown;
    // (behind him, as the camera sees it, so that he stands dark before it)
    this.tall.position.set(him.x, him.y, him.z - 0.45); this.tall.scale.set(WIDE * (0.7 + 0.5 * grown), HIGH + MORE * pairs.length, 1);
    this.pool.position.set(him.x, him.y + OVER, him.z); this.pool.scale.setScalar(POOL * (0.6 + 0.6 * grown));
  }

  hide(): void { this.lines.removeFromParent(); }
}
