/**
 * What has happened to the ground round the camera, kept as a picture and drawn as a thin layer over the ground, only on the
 * squares (1 u) where something has: tracks in the snow (snow-tracks.ts), what spells leave (spell-marks.ts).
 * The picture wraps round, so a square walked a whole picture on takes over the texels of the one it hides behind.
 */
import * as THREE from 'three';

export const wrap = (n: number, m: number): number => ((n % m) + m) % m;

/** A square whose corners differ by this much (u) lies over a step, and isn't drawn: it would hang there as a ramp. */
const STEEP = 1;
/** Quads along a square's side, and its points. */
const Q = 2, V = (Q + 1) * (Q + 1);

export class GroundPicture {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  protected readonly px: Uint8Array;
  /** Texels along the picture's side. */
  protected readonly tn: number;
  protected readonly tex: THREE.DataTexture;
  /** Which square of the land each square of the picture holds, x and z; NaN: none yet. */
  protected readonly holds: Float64Array;
  /** The ground's height (u) under each square; -1000 where the layer isn't drawn. */
  protected readonly low: THREE.DataTexture;
  private readonly pos: THREE.BufferAttribute;
  private readonly idx: THREE.BufferAttribute;
  private count = 0;
  /** Squares of the picture changed since the graphics card last got them. */
  private readonly changed = new Set<number>();
  private readonly from: THREE.DataTexture;
  private readonly box = new THREE.Box2();
  private readonly at0 = new THREE.Vector2();
  private frame = 0;

  /** `tk` texels to a u, `side` squares across, `ch` bytes a texel (2 or 4); `height`: the drawn ground's height at a scene point; `lift` u the layer is held off it. */
  constructor(name: string, private readonly tk: number, readonly side: number, private readonly ch: 2 | 4, private readonly lift: number, private readonly height: (x: number, z: number) => number, material: (tex: THREE.Texture) => THREE.Material) {
    const n = this.tn = tk * side, squares = side * side, format = ch === 2 ? THREE.RGFormat : THREE.RGBAFormat;
    this.px = new Uint8Array(n * n * ch);
    this.tex = new THREE.DataTexture(this.px, n, n, format); this.from = new THREE.DataTexture(this.px, n, n, format);
    this.holds = new Float64Array(squares * 2).fill(NaN);
    this.low = new THREE.DataTexture(new Float32Array(squares).fill(-1000), side, side, THREE.RedFormat, THREE.FloatType);
    Object.assign(this.low, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, needsUpdate: true });
    this.pos = new THREE.BufferAttribute(new Float32Array(squares * V * 3), 3);
    this.idx = new THREE.BufferAttribute(squares * V > 65535 ? new Uint32Array(squares * Q * Q * 6) : new Uint16Array(squares * Q * Q * 6), 1);
    Object.assign(this.tex, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: ch, needsUpdate: true });
    this.from.unpackAlignment = ch;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.pos); g.setIndex(this.idx); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, material(this.tex));
    Object.assign(this.mesh, { frustumCulled: false, name, raycast: () => undefined });
  }

  /** Forget everything (another land). */
  clear(): void {
    this.px.fill(0); this.holds.fill(NaN); this.count = 0; this.mesh.geometry.setDrawRange(0, 0); this.changed.clear(); this.tex.needsUpdate = true;
    (this.low.image.data as unknown as Float32Array).fill(-1000); this.low.needsUpdate = true;
  }

  /** The number of the picture's square under a scene point. */
  private square(x: number, z: number): number { return wrap(Math.floor(z), this.side) * this.side + wrap(Math.floor(x), this.side); }
  /** Whether the layer covers the ground at a scene point. */
  covers(x: number, z: number): boolean { const s = this.square(x, z) * 2; return this.holds[s] === Math.floor(x) && this.holds[s + 1] === Math.floor(z); }
  /** Byte `c` of the picture at a scene point, 0 to 1. */
  protected read(x: number, z: number, c: number): number {
    return this.covers(x, z) ? this.px[(wrap(Math.floor(z * this.tk), this.tn) * this.tn + wrap(Math.floor(x * this.tk), this.tn)) * this.ch + c] / 255 : 0;
  }
  /** Squares drawn. */
  get squares(): number { return this.count; }

  protected blank(n: number): void {
    const tk = this.tk, X = (n % this.side) * tk, Z = Math.floor(n / this.side) * tk;
    for (let j = 0; j < tk; j++) this.px.fill(0, ((Z + j) * this.tn + X) * this.ch, ((Z + j) * this.tn + X + tk) * this.ch);
  }

  /** Have the picture hold the land's square (cx, cz), blank if it held another. */
  protected take(cx: number, cz: number): void {
    const n = wrap(cz, this.side) * this.side + wrap(cx, this.side), was = this.holds[n * 2];
    this.changed.add(n);
    if (was === cx && this.holds[n * 2 + 1] === cz) return;
    this.blank(n);
    this.holds[n * 2] = cx; this.holds[n * 2 + 1] = cz;
    const h: number[] = [];
    for (let j = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) h.push(this.height(cx + i / Q, cz + j / Q));
    const flat = Math.max(...h) - Math.min(...h) < STEEP;   // (false with a NaN in it: off the ground)
    for (let k = 0; k < V; k++) this.pos.setXYZ(n * V + k, cx + (k % (Q + 1)) / Q, flat ? h[k] + this.lift : -1000, cz + Math.floor(k / (Q + 1)) / Q);
    this.pos.addUpdateRange(n * V * 3, V * 3); this.pos.needsUpdate = true;
    (this.low.image.data as unknown as Float32Array)[n] = flat ? h[V >> 1] : -1000; this.low.needsUpdate = true;
    if (was === was) return;
    let k = this.count * Q * Q * 6;
    this.idx.addUpdateRange(k, Q * Q * 6); this.idx.needsUpdate = true;
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) {
      const a = n * V + j * (Q + 1) + i, b = a + Q + 1;
      for (const v of [a, b, a + 1, a + 1, b, b + 1]) this.idx.setX(k++, v);
    }
    this.count++; this.mesh.geometry.setDrawRange(0, k);
  }

  /** Square `n` of the picture has changed. */
  protected touch(n: number): void { this.changed.add(n); }

  /** Blank the squares further than `far` u from (x, z), along either way: what else reads the picture (a bush, at its own place) would find them a whole picture on. */
  protected drop(x: number, z: number, far: number): void {
    for (let n = 0; n < this.side * this.side; n++) {
      const cx = this.holds[n * 2];
      if (cx !== cx || cx === Infinity || (Math.abs(cx + 0.5 - x) <= far && Math.abs(this.holds[n * 2 + 1] + 0.5 - z) <= far)) continue;
      this.blank(n); this.changed.add(n);
      this.holds[n * 2] = this.holds[n * 2 + 1] = Infinity;   // (its points stay in the list, out of sight, for the next square that lies here)
      for (let k = 0; k < V; k++) this.pos.setY(n * V + k, -1000);
      this.pos.addUpdateRange(n * V * 3, V * 3); this.pos.needsUpdate = true;
    }
  }

  /** Hand the graphics card what has changed, every third frame: the newest bit of a track is still under whoever makes it, a mark's under its spell. Only the squares changed, till they are so many that the whole picture is the shorter way. */
  upload(renderer: THREE.WebGLRenderer): void {
    if (!this.changed.size || ++this.frame % 3) return;
    const tk = this.tk;
    if (this.changed.size > 96) this.tex.needsUpdate = true;
    else for (const n of this.changed) {
      this.at0.set((n % this.side) * tk, Math.floor(n / this.side) * tk); this.box.min.copy(this.at0); this.box.max.copy(this.at0).addScalar(tk);
      renderer.copyTextureToTexture(this.from, this.tex, this.box, this.at0);
    }
    this.changed.clear();
  }
}
