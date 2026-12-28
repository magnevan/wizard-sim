/**
 * The waves that hit, where they are on land: the thin sheet of water that runs in over the floor and drains back, and the
 * spray thrown up where a wave meets the edge. The wave out at sea is part of the sea itself (storm-sea.ts, hitter).
 *
 * All of it follows from the sim's rule (sim storm.ts): each point of the sheet knows how far the water comes to reach it
 * (inlandAt), and the shader runs waveRun with the same numbers, so the water you see covers all that underWave says is wet,
 * and up to 0.9 u more. Nothing is remembered from frame to frame. why: code/2026-12-23-storm-waves
 */
import * as THREE from 'three';
import { IS, STORM, STORM_EDGES, WAVE, WAVE_GO, byStore, cellAt, edgeOn, iceSite, inlandAt, waveCrest, waveEvery, waveHurry, waveReach, type StormEdge, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { freeze } from './kit-batch';
import { sceneX, sceneZ } from './scene-map';

/** u between the sheet's points, and over the floor that it lies. */
const GRID = 0.25, OVER = 0.05;
/** Points over which it runs on past the map's floor, down into the sea; points before a step up from which it lies at the step's height, to ride over its lip; and how far it slopes down to that, points u a point, and the highest step that counts. */
const SKIRT = 6, LIP = 2, SLOPE = 7, FALL = 0.2, STEP = 2;
/** Pieces of spray to a u of edge. */
const SPRAY = 26;

/** The swells that stand up in front of the edges: which bit of an edge each belongs to (by its points), and whether that lies aslant to the waves, so that they meet one end of it well before the other. The quay's landing has the same one whichever edge it is part of. */
const SWELLS: readonly { edge: string; points?: number; aslant?: boolean }[] = [{ edge: 'quay' }, { edge: 'saddle' }, { edge: 'shore', points: 10, aslant: true }];
/** The waves' numbers, read by the sea too. wWave: the newest crest along wGo (u, in the scene), u between two, how many came before it, u they run in. wRun: s in, standing and out. wEdge: the swells' place along wGo and across it, half their length across (under 0: none now), and how much further along wGo they lie for each u across. */
export const waveUniforms = () => ({ wWave: { value: new THREE.Vector4(0, 30, 0, 0) }, wRun: { value: new THREE.Vector3(1, 1, 1) }, wPace: { value: WAVE.pace as number }, wEdge: { value: SWELLS.map(() => new THREE.Vector4()) } });
export const EDGES = SWELLS.length;
export const WAVE_GLSL = /* glsl */ `
uniform vec4 wWave; uniform vec3 wRun; uniform float wPace;`;

/** The baked noise, and the light that three's tone map (ACES filmic) turns into the colour c: all of the sea is painted as it should look. */
export const PAINT_GLSL = /* glsl */ `
uniform sampler2D wNoise;
float fb(vec2 p) { return texture2D(wNoise, p / 64.0).r; }
float tn(vec2 p) { return texture2D(wNoise, p / 64.0).g; }
vec2 tn2(vec2 p) { return texture2D(wNoise, p / 64.0).gb; }`;
export const UNFILM_GLSL = /* glsl */ `
uniform float wExposure; uniform mat3 wUnfilmA, wUnfilmB;
vec3 unfilm(vec3 c) {
  vec3 y = clamp(wUnfilmA * c, 0.0, 0.98), k = 1.0 - 0.983729 * y, b = 0.0245786 - 0.4329510 * y, e = 0.000090537 + 0.238081 * y;
  return max(wUnfilmB * ((-b + sqrt(max(b * b + 4.0 * k * e, 0.0))) / (2.0 * k)), 0.0) * 0.6 / wExposure;
}
vec3 painted(vec3 c) { return unfilm(pow(clamp(c, 0.0, 1.0), vec3(2.2))); }`;

const SHEET_VERT = /* glsl */ `
attribute vec3 aIn; uniform float wLevel; varying vec3 vIn; varying vec2 vP; varying float vUp;
void main() { vIn = aIn; vP = position.xz; vUp = position.y - wLevel; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const SHEET_FRAG = /* glsl */ `
varying vec3 vIn; varying vec2 vP; varying float vUp; uniform vec2 wGo; uniform sampler2D wFoam; uniform float wFoamLod;   // vIn: u the water comes to get here, where along wGo it came over the edge, and how many times wRun.x it takes to run in there
${PAINT_GLSL}${UNFILM_GLSL}${WAVE_GLSL}
void main() {
  float c = dot(vP, vec2(-wGo.y, wGo.x)), gone = wWave.x - vIn.y, back = max(0.0, ceil(-gone / wWave.y)), nth = wWave.z - back;
  if (nth < -0.5) discard;   // (that wave never was)
  float age = (gone + back * wWave.y) / wPace;                                  // s since the wave came over the edge here
  // the sim's waveRun; its edge is ragged by up to 0.9 u, always outward, so that nobody gets wet outside the drawn water
  float a = min(1.0, age / (wRun.x * vIn.z)), ebb = clamp((age - wRun.x * vIn.z - wRun.y) / wRun.z, 0.0, 1.0), run = 1.0 - (1.0 - a) * (1.0 - a);
  float R = wWave.w, front = R * run * (1.0 - ebb * ebb), inside = front - vIn.x;
  // how far that is on the ground, to the nearest side of the water as well as to its front: over its slope there
  vec2 px = dFdx(vP), py = dFdy(vP); float ix = dFdx(inside), iy = dFdy(inside), det = px.x * py.y - px.y * py.x;
  float slope = length(vec2(ix * py.y - iy * px.y, iy * px.x - ix * py.x)) / max(abs(det), 1e-9);
  float ragged = smoothstep(0.2, 0.8, tn(vP * 0.42 + nth * 3.7)) * 0.50 + smoothstep(0.25, 0.75, tn(vP * 1.1 + nth * 1.7)) * 0.40;
  inside = inside / clamp(slope, 0.3, 4.0) + ragged * smoothstep(0.0, 1.0, front);
  // it runs in as a front; it drains by thinning out where it lies, so its edge going back is soft (left: 0 as it runs in, 1 once it drains)
  float left = smoothstep(0.0, 0.2, ebb), on = smoothstep(0.0, mix(0.06, 1.5, left), inside), thick = smoothstep(0.0, mix(0.7, 2.8, left), inside);   // (it thins out to torn foam)
  // the foam rides in with the water, and stays where that leaves it but for a slow slide back, here more and there less, that draws it out into strings
  vec2 q = vP - wGo * R * (0.8 * run - 0.28 * ebb * ebb * (0.3 + 1.4 * tn(vP * 0.13)));
  float s = dot(q, wGo), t = dot(q, vec2(-wGo.y, wGo.x)), lump = tn(vec2(t * 0.8, s * 1.1) + nth * 2.3);
  vec2 bub = textureLod(wFoam, (vec2(t * 0.80, s * 1.15) + 0.9 * (tn2(q * 0.35) - 0.5)) / 8.0, wFoamLod).rg;
  // how much foam: a thick torn front, 0.5 to 1 u deep, milky water behind it that thins as it drains, and the burst where it came over
  float deep = mix(0.5, 1.0, lump), lead = (1.0 - smoothstep(0.35 * deep, deep, inside)) * (1.0 - left);
  float trail = exp(-max(inside - deep, 0.0) / 1.7) * (0.35 + 0.45 * lump), burst = (1.0 - smoothstep(0.0, 0.7, age)) * (1.0 - smoothstep(0.4, 2.8, vIn.x + 1.6 * tn(vP * 1.4)));
  float much = clamp(max(max(lead, burst), max(trail, 0.22 + 0.30 * lump) * (1.0 - 0.75 * ebb)), 0.0, 0.97) * mix(0.62, 1.0, thick), foam = smoothstep(0.93 - much, 1.13 - much, bub.x) * on;
  // what the draining water leaves behind: foam that lies still and goes out bubble by bubble, from when the edge has passed
  float since = age - wRun.x * vIn.z - wRun.y - wRun.z * sqrt(clamp(1.0 - vIn.x / max(R * run, 0.01), 0.0, 1.0)), rest = (0.24 + 0.32 * lump) * left * exp(-max(since, 0.0) / 0.8) * smoothstep(0.0, 0.5, R * run - vIn.x + ragged);
  foam = max(foam, smoothstep(0.93 - rest, 1.13 - rest, bub.x) * smoothstep(0.02, 0.12, rest));
  // where it has been, the stone stays dark and wet a while
  float dry = wWave.y / wPace, wet = smoothstep(0.0, 0.35, R * run - vIn.x) * (1.0 - smoothstep(min(3.4, dry - 1.0), dry, age));
  float body = 1.0 - smoothstep(0.0, max(R, 0.01), vIn.x), milk = clamp(lead + trail, 0.0, 1.0), alpha = on * thick * mix(mix(0.42, 0.80, body), 0.82, milk) * mix(1.0, 0.22, ebb);
  alpha *= 1.0 - 0.75 * left * (1.0 - smoothstep(0.3, 0.62, tn(vec2(t * 1.5, s * 0.22) + 5.0)));   // (the last of it runs off in strands)
  vec3 col = mix(mix(vec3(0.20, 0.52, 0.74), vec3(0.04, 0.36, 0.60), body), vec3(0.52, 0.72, 0.90), 0.75 * milk);
  float dark = 0.40 * wet * (1.0 - alpha);
  col = mix(col, vec3(0.05, 0.05, 0.12), dark / max(dark + alpha, 0.001)); alpha += dark;
  col = mix(col, mix(vec3(0.62, 0.76, 0.97), vec3(0.88, 0.92, 1.0), clamp(0.55 + 1.6 * (bub.y - 0.5) + 0.4 * lead, 0.0, 1.0)), foam); alpha = max(alpha, foam * 0.96);
  alpha *= smoothstep(-0.3, 0.3, vUp + 0.5 * (tn(vP * 1.7) - 0.5));               // at the sea's own height it's lost in the sea, also over a trough
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(painted(col), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SPRAY_VERT = /* glsl */ `
attribute vec4 aAt, aRnd;                              // x, z and height on the edge, and where that is along wGo
uniform vec2 wGo; uniform float wPx, wHigh; varying vec3 vA;
${WAVE_GLSL}
void main() {
  float big = step(0.55, aRnd.w), late = aRnd.x * mix(0.14, 0.28, big);         // big 1: a small drop, 0: a puff
  float gone = wWave.x - aAt.w + 0.9, back = max(0.0, ceil(-gone / wWave.y)), age = (gone + back * wWave.y) / wPace - late;
  float life = mix(0.85, 1.15, big) * (0.7 + 0.5 * aRnd.y), a = age / life;
  float up = mix(7.4, 12.0, big) * (0.22 + 0.95 * aRnd.z) * 1.25 * sqrt(wHigh), falls = mix(9.5, 15.0, big);
  vec3 p = vec3(aAt.x, aAt.z + up * age - 0.5 * falls * age * age, aAt.y);
  p.xz += (wGo * mix(1.3, 2.0, aRnd.y) + vec2(-wGo.y, wGo.x) * (aRnd.x - 0.5) * 1.6) * max(age, 0.0);
  float keep = step(0.0, a) * step(a, 1.0) * step(back, wWave.z + 0.5) * step(0.5, wWave.w);   // (none while the waves hold back)
  vA = vec3(a, big, aRnd.z * 31.0);
  vec4 m = viewMatrix * vec4(p, 1.0);
  gl_Position = keep > 0.5 ? projectionMatrix * m : vec4(0.0, 0.0, -2.0, 1.0);
  gl_PointSize = mix((0.75 + 1.35 * aRnd.y * aRnd.y) * (0.25 + 1.45 * sqrt(max(a, 0.0))), 0.08 + 0.15 * aRnd.y * aRnd.y, big) * wPx / -m.z;
}`;
const SPRAY_FRAG = /* glsl */ `
varying vec3 vA;   // its age (0 to 1), drop or puff, its own number
${PAINT_GLSL}${UNFILM_GLSL}
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p);
  if (r > 1.0) discard;
  vec4 c = vec4(0.88, 0.92, 1.0, 1.0 - smoothstep(0.7, 1.0, vA.x));
  if (vA.y < 0.5) {
    // torn water: streaks thrown upward, thin at the rim, all lit alike so that many read as one sheet of spray
    float n = fb(vec2(p.x * 2.7, p.y * 1.1 + vA.x * 1.6) + vA.z), m = tn(p * vec2(6.0, 2.6) + vA.z * 1.7), body = 1.0 - r * r * 1.05 - 1.55 * (1.0 - n) * (0.30 + 0.8 * vA.x) - 0.35 * (1.0 - m) - 0.45 * vA.x * vA.x;
    c = vec4(mix(vec3(0.55, 0.72, 0.92), vec3(0.88, 0.92, 1.0), smoothstep(0.0, 0.34, body + 0.22 * (n - 0.5))), smoothstep(0.0, 0.26, body) * 0.88);
    if (c.a < 0.02) discard;
  }
  gl_FragColor = vec4(painted(c.rgb), c.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

type Ground = (x: number, y: number) => THREE.Vector3;

export class StormWave {
  private group = tag(new THREE.Group(), 'water');
  private px = { value: 1 };
  private shift: number;
  /** Each swell's half length, and the edge that each of the group's meshes belongs to. */
  private half: number[] = []; private edges: StormEdge[] = [];

  /** `u`: the sea's uniforms, waveUniforms among them. */
  constructor(parent: THREE.Object3D, w: World, private u: ReturnType<typeof waveUniforms> & Record<string, THREE.IUniform>) {
    const [ox, oy] = byStore(w, [0, 0]);
    this.shift = sceneX(ox) * WAVE_GO[0] + sceneZ(oy) * WAVE_GO[1];
    SWELLS.forEach(({ edge, points, aslant }, k) => {
      const at = STORM_EDGES[edge].at.slice(0, points), s = at.map(([x, y]) => x * WAVE_GO[0] + y * WAVE_GO[1]), c = at.map(([x, y]) => (sceneZ(oy) + y) * WAVE_GO[0] - (sceneX(ox) + x) * WAVE_GO[1]);
      u.wEdge.value[k].set(this.shift + s.reduce((a, b) => a + b, 0) / s.length, (Math.min(...c) + Math.max(...c)) / 2, (Math.max(...c) - Math.min(...c)) / 2, aslant ? (s[s.length - 1] - s[0]) / (c[c.length - 1] - c[0]) : 0);
      this.half.push(u.wEdge.value[k].z);
    });
    this.group.visible = false;
    parent.add(this.group);
  }

  /** Laid over the floor as the kit has it, so again when that is loaded again. */
  place(w: World, ground: Ground, level: number): void {
    for (const m of this.group.children as THREE.Mesh[]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.group.clear(); this.edges = [];
    const [ox, oy] = byStore(w, [0, 0]), { bay } = iceSite(w), uniforms = { ...this.u, wPx: this.px, wLevel: { value: level } };
    let seed = 7;
    const random = (): number => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
    // a sheet of points for each edge, as far as its water can go: the wave's way, and less far aside and back
    for (const e of Object.values(STORM_EDGES)) {
      const pos: number[] = [], into: number[] = [], index: number[] = [], at: number[] = [], rnd: number[] = [];
      const xs = e.at.map((p) => p[0]), ys = e.at.map((p) => p[1]), back = WAVE.most / 2, x0 = Math.min(...xs) - back, y0 = Math.min(...ys) - back;
      const nx = Math.ceil((Math.max(...xs) + WAVE.most - x0) / GRID), ny = Math.ceil((Math.max(...ys) + WAVE.most - y0) / GRID), ids = new Int32Array((nx + 1) * (ny + 1)).fill(-1);
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const x = ox + x0 + i * GRID, y = oy + y0 + j * GRID, p = inlandAt(w, x, y, e);
        if (!p) continue;
        // (rubble and steps are drawn a little smaller than the map has them: past them it runs under the sea)
        const g = ground(x, y);
        ids[j * (nx + 1) + i] = pos.length / 3; pos.push(g.x, Math.max(g.y, level - 0.4) + OVER, g.z); into.push(p.in, p.edge + this.shift, e.takes);
      }
      const low = pos.slice();
      for (let k = 0; k < ids.length; k++) if (ids[k] >= 0) for (let dj = -SLOPE; dj <= SLOPE; dj++) for (let di = -SLOPE; di <= SLOPE; di++) {
        const i = (k % (nx + 1)) + di, j = Math.floor(k / (nx + 1)) + dj, by = i < 0 || j < 0 || i > nx || j > ny ? -1 : ids[j * (nx + 1) + i];
        if (by >= 0 && low[by * 3 + 1] < low[ids[k] * 3 + 1] + STEP) pos[ids[k] * 3 + 1] = Math.max(pos[ids[k] * 3 + 1], low[by * 3 + 1] - FALL * Math.max(0, Math.hypot(di, dj) - LIP));
      }
      // past the map's square cells it lies on as far as the floor is drawn, and from there runs down into the sea
      const off = new Set<number>();
      let rim: number[] = [];
      for (let k = 0; k < ids.length; k++) if (ids[k] >= 0) rim.push(k);
      for (let r = 1; r <= SKIRT; r++) {
        const next = new Map<number, number>();
        for (const k of rim) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          const i = (k % (nx + 1)) + di, j = Math.floor(k / (nx + 1)) + dj, at = j * (nx + 1) + i;
          if (i < 0 || j < 0 || i > nx || j > ny || ids[at] >= 0 || next.has(at)) continue;
          const c = cellAt(w, ox + x0 + i * GRID, oy + y0 + j * GRID);
          if (c >= 0 && bay[c]) next.set(at, ids[k]);
        }
        rim = [];
        for (const [at, from] of next) {
          const y = pos[from * 3 + 1], g = ground(ox + x0 + (at % (nx + 1)) * GRID, oy + y0 + Math.floor(at / (nx + 1)) * GRID).y, on = !off.has(from) && g > level + 0.1 && g < y + 0.3;
          ids[at] = pos.length / 3; rim.push(at);
          if (!on) off.add(ids[at]);
          pos.push(sceneX(ox + x0 + (at % (nx + 1)) * GRID), on ? g + OVER : off.has(from) || r === SKIRT ? y + (level - 0.4 - y) / (SKIRT + 1 - r) : y, sceneZ(oy + y0 + Math.floor(at / (nx + 1)) * GRID)); into.push(into[from * 3], into[from * 3 + 1], e.takes);
        }
      }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const a = ids[j * (nx + 1) + i], b = ids[(j + 1) * (nx + 1) + i], c = ids[j * (nx + 1) + i + 1], d = ids[(j + 1) * (nx + 1) + i + 1];
        if (Math.min(a, b, c, d) >= 0) index.push(a, b, c, c, b, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aIn', new THREE.Float32BufferAttribute(into, 3)); g.setIndex(index);
      const sheet = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'storm wash', uniforms, vertexShader: SHEET_VERT, fragmentShader: SHEET_FRAG, transparent: true, depthWrite: false }));
      sheet.renderOrder = 1;
      for (let k = 1; k < e.at.length; k++) {
        const [ax, ay] = e.at[k - 1], [bx, by] = e.at[k], long = Math.hypot(bx - ax, by - ay);
        for (let n = Math.round(long * SPRAY); n > 0; n--) {
          const t = random(), x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
          at.push(sceneX(ox + x), sceneZ(oy + y), level + 0.5, this.shift + x * WAVE_GO[0] + y * WAVE_GO[1]); rnd.push(random(), random(), random(), random());
        }
      }
      const s = new THREE.BufferGeometry();
      s.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((at.length / 4) * 3), 3)); s.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 4)); s.setAttribute('aRnd', new THREE.Float32BufferAttribute(rnd, 4));
      const spray = new THREE.Points(s, new THREE.ShaderMaterial({ name: 'storm spray', uniforms, vertexShader: SPRAY_VERT, fragmentShader: SPRAY_FRAG, transparent: true, depthWrite: false }));
      spray.frustumCulled = false; spray.renderOrder = 4;
      sheet.raycast = spray.raycast = () => undefined;
      this.group.add(sheet, spray); this.edges.push(e, e);
    }
    this.group.updateMatrixWorld(true); freeze(this.group);
  }

  /** The sim's numbers for this frame, for the sea as well. `tall`: the picture, px; `storm`: how hard it is drawn (?storm). */
  sync(w: World, alpha: number, cam: THREE.PerspectiveCamera, tall: number, storm: number): void {
    const k = waveHurry();
    this.u.wWave.value.set(this.shift + waveCrest(w, alpha), (WAVE.pace * waveEvery()) / 60, w.ice!.state[IS.waves], waveReach(w));
    this.u.wRun.value.set(WAVE.in * k, WAVE.stands * k, WAVE.out * k);
    this.u.wHigh.value = STORM.high;
    this.px.value = tall / (2 * Math.tan((cam.fov * Math.PI) / 360));
    this.group.visible = storm > 0 && waveReach(w) > 0;
    this.group.children.forEach((m, k) => { m.visible = edgeOn(w, this.edges[k]); });
    SWELLS.forEach(({ edge }, k) => { this.u.wEdge.value[k].z = edge !== 'shore' || edgeOn(w, STORM_EDGES[edge]) ? this.half[k] : -1; });
  }
  hide(): void { this.group.visible = false; }
}
