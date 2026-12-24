/**
 * Raw magic in the paving from the west road's end to the armillary: thin violet cracks along the way the three goblins run (sim runners.ts),
 * a few faint ones on the terrace, more and brighter towards the court, with a slow light running through them that way. They are there
 * while the ring hangs off its track, and go as it is mended. Read from the world each frame. why: design/2026-12-24-the-runners
 */
import * as THREE from 'three';
import { BEND_PHASE, MAX_SEATS, RING_PHASE, RS, RUN_LONG, bendPhase, ringPhase, runAlong, runAt, type World } from '@wizard-sim/sim';
import { tag } from '../census';

type Ground = (x: number, y: number) => THREE.Vector3;
/** u from the way to the nearest wizard within which they are drawn; how far apart two are at its start and at its end, u; how wide a crack is with its glow, u, and how high over the ground. */
const NEAR = 45, APART = [5, 2.2] as const, WIDE = [0.75, 1.35] as const, UP = 0.06;
/** How much the ground may rise or fall under one, m-scale scene units: on a stair or over a kerb there is none. */
const FLAT = 0.12;
/** u short of the way's end where the round steps begin: the last crack starts before them. */
const STEPS = 16;
/** s they take to go as the ring is mended. */
const FADES = 2.5;
const hash = (n: number): number => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** One crack's lines (sim points): a jagged one the way the road goes, and forks off it. */
function crack(w: World, s: number, side: number, long: number, seed: number): [number, number][][] {
  const [x0, y0] = runAt(w, s, side), [x1, y1] = runAt(w, s + 1, side), way = Math.atan2(y1 - y0, x1 - x0), lines: [number, number][][] = [];
  const line = (x: number, y: number, a: number, l: number, k: number): [number, number][] => {
    const pts: [number, number][] = [[x, y]];
    for (let d = 0, n = 0; d < l; n++) {
      const step = 0.35 + 0.5 * hash(k + n * 3.1), t = a + (hash(k + n * 7.7) - 0.5) * 1.7;
      x += Math.cos(t) * step; y += Math.sin(t) * step; d += step; pts.push([x, y]);
    }
    return pts;
  };
  const main = line(x0, y0, way + (hash(seed + 2) - 0.5) * 0.9, long, seed);
  lines.push(main);
  for (let f = 0; f < 3; f++) { const [x, y] = main[1 + Math.floor(hash(seed + f * 11) * (main.length - 2))]; lines.push(line(x, y, way + (f % 2 ? 1 : -1) * (0.6 + 0.6 * hash(seed + f)), long * (0.25 + 0.3 * hash(seed + f * 5)), seed + 40 + f * 17)); }
  return lines;
}

function build(w: World, ground: Ground): THREE.BufferGeometry {
  const pos: number[] = [], at: number[] = [], index: number[] = [];
  for (let s = 1, n = 0; s < RUN_LONG - STEPS; n++) {
    const k = s / RUN_LONG, lines = crack(w, s, (hash(n * 5.3) - 0.5) * 5, 2 + 2.6 * k, n * 101 + 7), up = lines.map((l) => l.map(([x, y]) => ground(x, y).clone())), all = up.flat().map((p) => p.y);
    s += APART[0] + (APART[1] - APART[0]) * k;
    if (Math.max(...all) - Math.min(...all) > FLAT) continue;
    up.forEach((l, j) => {
      const wide = (WIDE[0] + (WIDE[1] - WIDE[0]) * k) * (j ? 0.7 : 1);
      l.forEach((p, i) => {
        // (the joint between two pieces lies on their bisector, so the glow has no notch in it)
        const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, end = i / (l.length - 1), o = pos.length / 3;
        for (const e of [-1, 1]) {
          pos.push(p.x - (dz / d) * e * wide / 2, p.y + UP, p.z + (dx / d) * e * wide / 2);
          at.push(e, s, k, j ? 1 - end : Math.min(1, 4 * Math.min(end, 1 - end)));
        }
        if (i) index.push(o - 2, o, o - 1, o - 1, o, o + 1);
      });
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 4)); g.setIndex(index);
  return g;
}

export class WayCracks {
  private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private def: World['def'] | null = null;
  constructor(private parent: THREE.Object3D) {
    this.mesh = tag(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uK: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      // across the crack, u along the way, the share of the way, and how open it is here
      vertexShader: 'attribute vec4 aAt; varying vec4 vAt; void main() { vAt = aAt; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uTime, uK; varying vec4 vAt; void main() {
        float c = abs(vAt.x), open = vAt.w, run = pow(.5 + .5 * sin(vAt.y * .22 - uTime * 2.4), 3.), k = mix(.65, 1., vAt.z);
        float slit = .16 * open + .02, gap = smoothstep(slit + .1, slit, c), lit = smoothstep(slit, slit * .25, c), glow = pow(max(0., 1. - c), 2.) * open;
        vec3 col = mix(vec3(.42, .1, .95), vec3(.2, .04, .34), gap); col = mix(col, mix(vec3(.62, .25, 1.), vec3(.93, .8, 1.), run * k), lit);
        gl_FragColor = vec4(col, uK * k * max(gap * step(.02, open), glow * (.3 + .4 * run))); }`,
    })), 'ground');
    this.mesh.name = 'way-cracks'; this.mesh.raycast = () => {};
  }

  /** `ready`: the map's ground is there to lay them on. */
  sync(w: World, alpha: number, ready: boolean, ground: Ground): void {
    const p = ringPhase(w), mended = p === RING_PHASE.mended ? (w.ring!.state[RS.t] + alpha) / 60 : 0, b = w.bodies;
    let near = false;
    if (ready && w.runners && p !== RING_PHASE.whole && mended < FADES && bendPhase(w) === BEND_PHASE.won) for (let s = 0; s < MAX_SEATS; s++) {
      if (!w.seats.active[s]) continue;
      const [x, y] = runAt(w, runAlong(w, b.x[s], b.y[s]));
      if (Math.hypot(b.x[s] - x, b.y[s] - y) < NEAR) near = true;
    }
    if (!near) { this.hide(); return; }
    if (this.def !== w.def) { this.def = w.def; this.mesh.geometry.dispose(); this.mesh.geometry = build(w, ground); }
    if (!this.mesh.parent) this.parent.add(this.mesh);
    this.mesh.material.uniforms.uTime.value = (w.clock[0] + alpha) / 60; this.mesh.material.uniforms.uK.value = 1 - mended / FADES;
  }

  hide(): void { this.mesh.removeFromParent(); }
}
