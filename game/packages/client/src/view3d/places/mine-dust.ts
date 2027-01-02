/** Dust and grit in the falling mine (places/mine.ts): soft puffs that roll out where something comes down, and grains that fall from the roof. Only to look at: made from the clock and its own luck, and let go on a jump. */
import * as THREE from 'three';

const MOST = 420;
/** Kinds: a puff swells and fades, a grain falls. */
interface Speck { t: number; life: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; grain: boolean; strong: number }

export class MineDust {
  private readonly specks: Speck[] = []; private next = 0; private seed = 1;
  private readonly pos = new Float32Array(MOST * 3); private readonly look = new Float32Array(MOST * 3);
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor() {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(this.pos, 3)).setAttribute('look', new THREE.BufferAttribute(this.look, 3));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { high: { value: 1000 } },
      vertexShader: 'attribute vec3 look; uniform float high; varying vec2 vLook; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = look.x * projectionMatrix[1][1] * high * 0.5 / -p.z; vLook = look.yz; }',
      fragmentShader: 'varying vec2 vLook; void main() { float d = length(gl_PointCoord - 0.5) * 2.0, a = vLook.y > 0.5 ? step(d, 0.9) : pow(max(0.0, 1.0 - d), 1.4); if (a * vLook.x < 0.004) discard; gl_FragColor = vec4(mix(vec3(0.16, 0.15, 0.17), vec3(0.4, 0.37, 0.36), vLook.y), a * vLook.x); }',
    }));
    this.points.frustumCulled = false; this.points.raycast = () => {}; this.points.renderOrder = 6;
    this.points.onBeforeRender = (r) => { this.points.material.uniforms.high.value = r.getDrawingBufferSize(SIZE).y; };
  }
  private rnd(): number { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  private put(s: Speck): void { this.specks[this.next] = s; this.next = (this.next + 1) % MOST; }

  /** Something came down at x, between these y: `big` 1 for a lump of the roof. It rolls on to the right. */
  cloud(now: number, x: number, over: readonly (readonly [number, number])[], big: number): void {
    for (const [a, b] of over) for (let k = 0, n = Math.ceil((4 + 2.4 * (b - a)) * Math.min(1, big + 0.15)); k < n; k++) {
      this.put({ t: now + 0.25 * this.rnd(), life: 1.3 + 1.5 * this.rnd() * big, x: x + (this.rnd() - 0.5) * 1.6, y: 0.3 + 1.2 * this.rnd() * big, z: a + (b - a) * this.rnd(), vx: (0.6 + 3.2 * this.rnd()) * big, vy: 0.3 + 0.5 * this.rnd(), vz: (this.rnd() - 0.5) * 0.9, size: (1.6 + 2 * this.rnd()) * (0.55 + 0.45 * big), grain: false, strong: 0.55 });
    }
  }
  /** Grains all about (x, y), `much` 0 to 1. */
  grit(now: number, dt: number, x: number, y: number, much: number, inside: (x: number, y: number) => boolean): void {
    for (let n = Math.floor(dt * 60 * much + this.rnd()); n > 0; n--) {
      const gx = x + (this.rnd() - 0.62) * 30, gy = y + (this.rnd() - 0.55) * 18;
      if (inside(gx, gy)) for (let k = 0; k < 3; k++) this.put({ t: now + 0.12 * k, life: 0.75, x: gx + 0.25 * this.rnd(), y: 4.4, z: gy + 0.25 * this.rnd(), vx: 0, vy: -1, vz: 0, size: 0.07 + 0.09 * this.rnd(), grain: true, strong: 0.9 });
    }
  }
  clear(): void { this.specks.length = 0; this.next = 0; }
  frame(now: number): void {
    let n = 0;
    for (const s of this.specks) {
      const t = now - s.t, u = t / s.life; if (t < 0 || u >= 1) continue;
      const slow = s.grain ? t : (1 - Math.exp(-1.6 * t)) / 1.6;
      this.pos.set([s.x + s.vx * slow, s.grain ? Math.max(0.05, s.y + s.vy * t - 6.5 * t * t) : s.y + s.vy * slow, s.z + s.vz * slow], n * 3);
      this.look.set([s.grain ? s.size : s.size * (0.6 + 1.3 * Math.sqrt(u)), s.strong * (s.grain ? 1 : Math.min(1, u * 8) * (1 - u) * (1 - u)), s.grain ? 1 : 0], n * 3); n++;
    }
    const g = this.points.geometry; g.setDrawRange(0, n); g.attributes.position.needsUpdate = g.attributes.look.needsUpdate = true; this.points.visible = n > 0;
  }
}
const SIZE = new THREE.Vector2();
