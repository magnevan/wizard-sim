/**
 * The weather of the world spells (sim weather.ts), each in its own element's stuff: rain that rings and pools on the ground, the
 * Stillness's hanging crystals and creeping rime, a drought's cracking ground and embers, a storm's driving clouds, bolts and torn
 * leaves, rocks that come down with their shade before them, a bloom's falling gold and flowers, hail that gathers white, banks of
 * fog, and a clear sky's curtains of light. While one is called its element runs out over the ground from the caster.
 *
 * What lies on the ground is one sheet over the whole view that reads the depth, so it follows hills and bodies; what falls is one
 * draw a weather; both in weather-glsl.ts. Nothing of it is in the scene while there is no weather. Everything follows the sim's
 * time, so under the Stillness the rain itself hangs. why: code/2026-12-30-weather-is-one-sheet
 */
import * as THREE from 'three';
import { EL, EV, FALL, MAX_FALLS, MAX_SEATS, MAX_SKIES, N_EL, WEATHER, fallOf, fogSight, skyCalled, skyReach, skyRunes, countsOf, queueOf, type World } from '@wizard-sim/sim';
import { EarthImpacts } from './earth-impact';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import { BoltBatch, strikeStrands } from './lightning';
import { NOISE_U } from './noise-tex';
import { premulMaterial } from './particles';
import { rockGeometry, stoneMaterial } from './rock-mesh';
import { FX_U } from './stage';
import { FALL_FRAG, FALL_VERT, MARK_FRAG, MARK_VERT, PUFF_FRAG, PUFF_VERT, SHEET_FRAG, SHEET_VERT } from './weather-glsl';

/** The elements as the shaders count them. */
const ORDER = [EL.water, EL.life, EL.cold, EL.lightning, EL.arcane, EL.earth, EL.fire, EL.ice, EL.steam] as const;
const KINDS = ORDER.length, at = (el: number): number => ORDER.indexOf(el as (typeof ORDER)[number]);
/** What a rock of each element lights round it. */
const LIGHT: Record<number, number> = { [EL.fire]: 0xff7a22, [EL.lightning]: 0x8a7bff, [EL.life]: 0xffc94d, [EL.cold]: 0x9fdcff, [EL.ice]: 0xcdefff, [EL.water]: 0x5fa8ff, [EL.steam]: 0xfff0dd };

/** What fills the air in each weather: which look (weather-glsl.ts), how many at one rune and at four, half sizes, speed, how much it sways, and how unlike each other their speeds are. */
interface Air { kind: number; few: number; many: number; size: [number, number]; vel: [number, number, number]; swirl: number; spread: number; box?: number }
const AIR: Record<number, readonly Air[]> = {
  [EL.water]: [{ kind: 0, few: 700, many: 2200, size: [0.022, 0.62], vel: [-3.4, -21, 1.2], swirl: 0, spread: 0.25 }],
  [EL.cold]: [{ kind: 2, few: 150, many: 380, size: [0.2, 0.2], vel: [0.05, -0.10, 0.04], swirl: 0.12, spread: 0.8, box: 9 }],
  [EL.fire]: [{ kind: 3, few: 160, many: 460, size: [0.1, 0.1], vel: [0.5, 1.15, -0.2], swirl: 0.7, spread: 0.9, box: 8 }],
  [EL.lightning]: [{ kind: 7, few: 60, many: 170, size: [0.1, 0.17], vel: [11, -1.5, 3.4], swirl: 0.8, spread: 0.7, box: 8 }, { kind: 0, few: 200, many: 500, size: [0.02, 0.5], vel: [9, -17, 3], swirl: 0, spread: 0.25 }],
  [EL.earth]: [{ kind: 4, few: 130, many: 380, size: [0.055, 0.055], vel: [0.5, -7, 0.2], swirl: 0.2, spread: 0.9 }],
  [EL.life]: [{ kind: 5, few: 170, many: 460, size: [0.11, 0.16], vel: [0.45, -0.75, 0.25], swirl: 0.9, spread: 0.7, box: 9 }],
  [EL.ice]: [{ kind: 1, few: 420, many: 1300, size: [0.085, 0.34], vel: [-1.6, -17, 0.8], swirl: 0, spread: 0.3 }],
  [EL.arcane]: [{ kind: 6, few: 110, many: 300, size: [0.34, 0.34], vel: [0.06, 0.32, 0.03], swirl: 0.5, spread: 0.9, box: 9 }],
};
/** The air's box: as wide as the view with room to spare, and as high as what falls is seen from, u. */
const BOX = { x: 52, y: 15, z: 44 };
/** s a rock is seen coming, how far to the side it comes from a u of height, and u/s it falls. */
const COMES = { s: 0.62, aside: 0.32, speed: 27 };
/** Bolts keep this long, s: the light itself, then the scorch. */
const BOLT = { s: 0.34, scorch: 3.2 };
/** Cells each way in the picture of the ground's height, and u a cell. */
const LAND = 40, LAND_STEP = 1.7;
const MARKS = MAX_FALLS + 24, PUFFS = 420;

interface Struck { t: number; x: number; z: number; seed: number; rock: boolean; el: number }

const quads = (cap: number, names: readonly string[]): THREE.InstancedBufferGeometry => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const n of names) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
  return g;
};
const material = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial =>
  premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms: { uSeed: { value: 7 }, uT: { value: 0 }, ...FX_U, ...NOISE_U, ...uniforms } }));

/** Rows of instances written anew each frame. */
class Rows {
  private n = 0;
  constructor(readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>, private cap: number, private a: string, private b: string) { mesh.frustumCulled = false; }
  begin(): void { this.n = 0; }
  add(p: readonly [number, number, number, number], q: readonly [number, number, number, number]): void {
    if (this.n >= this.cap) return;
    (this.mesh.geometry.attributes[this.a].array as Float32Array).set(p, this.n * 4); (this.mesh.geometry.attributes[this.b].array as Float32Array).set(q, this.n++ * 4);
  }
  end(): void {
    const g = this.mesh.geometry; g.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) for (const k of [this.a, this.b]) { const x = g.attributes[k] as THREE.InstancedBufferAttribute; x.clearUpdateRanges(); x.addUpdateRange(0, this.n * 4); x.needsUpdate = true; }
  }
}

export class WeatherFx {
  /** In the effects' scene; `meshes`, the rocks, in the world's. */
  readonly group = new THREE.Group();
  readonly meshes = new THREE.Group();
  private readonly impacts: EarthImpacts;
  private readonly bolts = new BoltBatch();
  private readonly sheet: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly airs: { el: number; o: Air; mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> }[] = [];
  private readonly rocks: THREE.InstancedMesh;
  private readonly marks: Rows;
  private readonly puffs: Rows;
  /** How strong each weather is drawn, 0 to 1, where, and since when (s): eased, so they come and go. */
  private readonly k = new Float32Array(KINDS);
  private readonly zone = Array.from({ length: KINDS }, () => new THREE.Vector3(0, 0, 1));
  private readonly since = new Float32Array(KINDS);
  private struck: Struck[] = [];
  private last = -1;
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly e = new THREE.Euler(); private readonly v = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly c = new THREE.Color();

  /** The ground's height round the view (LAND cells of LAND_STEP u each way), which tells the ground from what stands on it. */
  private readonly land = new THREE.DataTexture(new Uint16Array(LAND * LAND), LAND, LAND, THREE.RedFormat, THREE.HalfFloatType);
  /** The next reading of it: its middle, and the rows it has yet to read. */
  private readonly next = new THREE.Vector3(); private row = LAND;
  /** Read the ground anew once the view has moved on, a few rows a frame (all of it the first time). */
  private survey(x: number, z: number): void {
    const at = this.sheet.material.uniforms.uLandAt.value as THREE.Vector4, first = at.x > 1e8, n = this.next;
    if (this.row >= LAND && (first || Math.max(Math.abs(at.x - x), Math.abs(at.z - z)) > 6)) { n.set(x, this.h(x, z) || 0, z); this.row = 0; }
    if (this.row >= LAND) return;
    for (const end = first ? LAND : this.row + 4; this.row < end; this.row++) for (let i = 0; i < LAND; i++)
      this.read[this.row * LAND + i] = THREE.DataUtils.toHalfFloat(Math.max(-500, Math.min(500, (this.h(n.x + (i + 0.5 - LAND / 2) * LAND_STEP, n.z + (this.row + 0.5 - LAND / 2) * LAND_STEP) || 0) - n.y)));
    if (this.row < LAND) return;
    (this.land.image.data as Uint16Array).set(this.read); this.land.needsUpdate = true; at.set(n.x, n.y, n.z, LAND * LAND_STEP);
  }
  private readonly read = new Uint16Array(LAND * LAND);

  constructor(private h: HeightAt) {
    this.land.minFilter = this.land.magFilter = THREE.LinearFilter;
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.sheet = new THREE.Mesh(tri, material(SHEET_VERT, SHEET_FRAG, { uS: { value: this.k }, uAt: { value: this.zone }, uCast: { value: Array.from({ length: MAX_SEATS }, () => new THREE.Vector4()) }, uCastEl: { value: new Array<number>(MAX_SEATS).fill(0) }, uMe: { value: new THREE.Vector4() }, uFlash: { value: 0 }, uAge: { value: 0 }, uLand: { value: this.land }, uLandAt: { value: new THREE.Vector4(1e9, 0, 1e9, LAND * LAND_STEP) } }));
    this.sheet.material.depthTest = false; this.sheet.frustumCulled = false; this.sheet.renderOrder = -6;
    this.group.add(this.sheet); this.sheet.name = 'weather.sheet';
    for (const [el, list] of Object.entries(AIR)) for (const o of list) {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('aSlot', new THREE.InstancedBufferAttribute(Float32Array.from({ length: o.many }, (_, i) => i), 1));
      const mesh = new THREE.Mesh(g, material(FALL_VERT, FALL_FRAG, { uKind: { value: o.kind }, uBox: { value: new THREE.Vector3(BOX.x, o.box ?? BOX.y, BOX.z) }, uMid: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3(...o.vel) }, uZone: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector2(...o.size) }, uSwirl: { value: o.swirl }, uSpread: { value: o.spread }, uK: { value: 0 } }));
      mesh.material.uniforms.uSeed.value = Number(el) * 31 + o.kind; mesh.frustumCulled = false; mesh.renderOrder = 7; mesh.name = 'weather.air';
      this.airs.push({ el: Number(el), o, mesh }); this.group.add(mesh);
    }
    const box = new THREE.InstancedBufferGeometry(), cube = new THREE.BoxGeometry(2, 2, 2);
    box.setAttribute('position', cube.getAttribute('position')); box.setIndex(cube.index);
    for (const n of ['aM', 'aN']) box.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(MARKS * 4), 4).setUsage(THREE.DynamicDrawUsage));
    const mark = material(MARK_VERT, MARK_FRAG, {}); mark.depthTest = false; mark.side = THREE.BackSide;
    this.marks = new Rows(new THREE.Mesh(box, mark), MARKS, 'aM', 'aN'); this.marks.mesh.renderOrder = -5; this.marks.mesh.name = 'weather.marks';
    this.puffs = new Rows(new THREE.Mesh(quads(PUFFS, ['aP', 'aQ']), material(PUFF_VERT, PUFF_FRAG, {})), PUFFS, 'aP', 'aQ'); this.puffs.mesh.renderOrder = 5; this.puffs.mesh.name = 'weather.puffs';
    this.rocks = new THREE.InstancedMesh(rockGeometry(37, 1), stoneMaterial(0.55), MAX_FALLS);
    this.rocks.setColorAt(0, new THREE.Color(1, 1, 1)); this.rocks.count = 0; this.rocks.castShadow = true; this.rocks.frustumCulled = false;
    this.impacts = new EarthImpacts(h);
    this.group.add(this.marks.mesh, this.puffs.mesh, this.bolts.mesh, this.impacts.group);
    this.meshes.add(this.rocks, this.impacts.meshes);
  }

  afterStep(w: World): void {
    const y = w.weather;
    for (const e of w.events) {
      if (e.ev !== EV.skyBolt && e.ev !== EV.skyRock) continue;
      const t = w.clock[0] / 60, seed = (e.x * 91.7 + e.y * 47.3 + t * 13.1) % 997, rock = e.ev === EV.skyRock;
      if (this.struck.some((s) => s.t === t && s.x === e.x && s.z === e.y)) continue;
      const q = rock ? y.fallX.findIndex((x, i) => x === e.x && y.fallY[i] === e.y) : -1, el = q >= 0 ? this.carries(w, q) : -1;
      this.struck.push({ t, x: e.x, z: e.y, seed, rock, el });
      if (rock) this.impacts.add({ t, x: e.x, z: e.y, y: this.h(e.x, e.y) + 0.3, ux: -0.95, uz: 0.3, n: 2, r: 0.62, seed, key: `${t}:${e.x}:${e.y}` });
    }
  }
  rewind(tick: number): void { this.struck = this.struck.filter((s) => s.t <= tick / 60 + 1e-6); this.impacts.rewind(tick / 60); }
  reset(): void { this.struck = []; this.impacts.rewind(-1); this.k.fill(0); this.last = -1; }

  dispose(): void {
    for (const m of [this.sheet, ...this.airs.map((a) => a.mesh), this.marks.mesh, this.puffs.mesh, this.rocks]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.land.dispose(); this.rocks.dispose(); this.bolts.dispose(); this.impacts.dispose();
  }

  /** The element the rock in slot q carries most of, or -1 for bare stone. */
  private carries(w: World, q: number): number {
    let el = -1, most = 0;
    for (let id = 1; id <= N_EL; id++) { const n = w.weather.fallEls[q * N_EL + id - 1]; if (id !== EL.earth && n > most) { most = n; el = id; } }
    return el;
  }

  /** Is there anything to draw? */
  get on(): boolean { return this.struck.length > 0 || this.k.some((k) => k > 0.004); }

  /** At effect time t (s), `alpha` of a step on; `cam` the effects' camera, `me` where the wizard at this screen stands. */
  update(w: World, t: number, alpha: number, cam: THREE.PerspectiveCamera, lights: SpellLights, bodyAt: (i: number) => [number, number], me: number): boolean {
    const y = w.weather, now = t, dt = this.last < 0 ? 1 : Math.max(0, now - this.last);
    this.last = now;
    // how strong each is and where: the one with the most runes gives its middle
    let calling = false;
    ORDER.forEach((el, j) => {
      let n = 0, best = -1, most = 0, ran = 0;
      for (let k = 0; k < MAX_SKIES; k++) { const r = skyRunes(w, k, el); n += r; if (r > 0) ran = Math.max(ran, WEATHER.lasts - y.left[k] / 60); if (r > most) { most = r; best = k; } }
      if (best >= 0) { const [x, z] = bodyAt(y.owner[best]); this.since[j] = this.k[j] <= 0.004 ? now - ran : Math.min(this.since[j], now - ran); this.zone[j].set(x, z, skyReach(w, best)); }
      const to = n > 0 ? Math.min(1, 0.5 + 0.17 * (n - 1)) : 0;
      this.k[j] += (to - this.k[j]) * (1 - Math.exp(-dt * (to > this.k[j] ? 1.6 : 1.1)));
      if (to === 0 && this.k[j] < 0.004) this.k[j] = 0;
    });
    const u = this.sheet.material.uniforms, cast = u.uCast.value as THREE.Vector4[];
    for (let s = 0; s < MAX_SEATS; s++) {
      const c = w.seats.active[s] ? skyCalled(w, s) : 0;
      if (c <= 0) { cast[s].set(0, 0, 0, 0); continue; }
      calling = true;
      const [x, z] = bodyAt(s), els = countsOf(queueOf(w, s)), el = els[EL.earth - 1] ? EL.earth : els.reduce((b, n, e) => (n > (els[b - 1] ?? 0) ? e + 1 : b), 1);
      cast[s].set(x, z, 1.2 + 11.5 * c * c * (3 - 2 * c), Math.min(1, c * 6)); (u.uCastEl.value as number[])[s] = Math.max(0, at(el));
    }
    this.struck = this.struck.filter((s) => now - s.t < BOLT.scorch);
    if (!this.on && !calling) { this.rocks.count = 0; return false; }

    // the middle of the view, on the ground
    const f = this.v.set(0, 0, -1).applyQuaternion(cam.quaternion);
    let gy = 0, mx = cam.position.x, mz = cam.position.z;
    for (let i = 0; i < 2; i++) { const d = (cam.position.y - gy) / Math.max(0.05, -f.y); mx = cam.position.x + f.x * d; mz = cam.position.z + f.z * d; gy = this.h(mx, mz); }
    this.survey(mx, mz);
    const [px, pz] = bodyAt(Math.max(0, me)), sight = fogSight(w, Math.max(0, me));
    (u.uMe.value as THREE.Vector4).set(px, this.h(px, pz), pz, Number.isFinite(sight) ? sight : 6);
    let flash = 0;
    for (const s of this.struck) if (!s.rock) { const a = now - s.t; if (a >= 0 && a < 0.5) flash = Math.max(flash, Math.exp(-a * 9) * (0.7 + 0.3 * Math.cos(a * 70))); }
    u.uFlash.value = flash; u.uT.value = now % 3600; u.uAge.value = now - Math.min(...ORDER.map((_, j) => (this.k[j] > 0 ? this.since[j] : now)));

    for (const a of this.airs) {
      const j = at(a.el), k = this.k[j], x = a.mesh.material.uniforms;
      a.mesh.visible = k > 0.01;
      if (!a.mesh.visible) continue;
      a.mesh.geometry.instanceCount = Math.round(a.o.few + (a.o.many - a.o.few) * Math.max(0, (k - 0.5) * 2));
      x.uT.value = now % 3600; x.uK.value = Math.min(1, k * 2); (x.uMid.value as THREE.Vector3).set(mx, gy - 1, mz); (x.uZone.value as THREE.Vector3).copy(this.zone[j]);
    }

    // what is on its way down
    this.marks.begin(); this.puffs.begin(); this.bolts.begin();
    let n = 0;
    for (let q = 0; q < MAX_FALLS; q++) {
      if (!y.fall[q]) continue;
      const rock = y.fall[q] === FALL.rock, { r, t: along } = fallOf(w, q), ahead = rock ? WEATHER.rock.ahead : WEATHER.bolt.ahead, left = Math.max(0, (1 - along) * ahead - alpha / 60);
      const x = y.fallX[q], z = y.fallY[q], g = this.h(x, z), seed = (x * 91.7 + z * 47.3) % 97, el = rock ? this.carries(w, q) : EL.lightning;
      this.marks.add([x, g, z, r * (rock ? 1.15 : 1.35)], [rock ? 0 : 1, 1 - left / ahead, el < 0 ? -1 : at(el), seed]);
      if (!rock || left > COMES.s) continue;
      const up = left * COMES.speed + 0.3, X = x + up * COMES.aside, Z = z - up * COMES.aside * 0.3, size = 0.62 + 0.1 * Math.sin(seed);
      this.e.set(seed + left * 7, seed * 2, left * 5); this.q.setFromEuler(this.e);
      this.rocks.setMatrixAt(n, this.m.compose(this.v.set(X, g + up, Z), this.q, this.s.setScalar(size)));
      this.rocks.setColorAt(n++, el < 0 ? this.c.set(1, 1, 1) : this.c.set(LIGHT[el] ?? 0xffffff).lerp(WHITE, el === EL.fire ? 0.25 : 0.45));
      if (el >= 0) {
        for (let k = 0; k < 11; k++) { const b = k / 11, back = up + b * 4.6; this.puffs.add([x + back * COMES.aside + Math.sin(seed + k * 2.4) * 0.16 * k * 0.3, g + back, z - back * COMES.aside * 0.3 + Math.cos(seed + k * 1.9) * 0.05 * k, size * (1.45 - 0.75 * b)], [at(el), 0.15 + b * 0.8, seed + k, 0.95]); }
        lights.add(X, g + up, Z, LIGHT[el] ?? 0xffffff, 26, 9);
      }
    }
    this.rocks.count = n; this.rocks.instanceMatrix.needsUpdate = true; if (this.rocks.instanceColor) this.rocks.instanceColor.needsUpdate = true;
    // what has come down
    for (const s of this.struck) {
      const a = now - s.t, g = this.h(s.x, s.z);
      if (a < 0) continue;
      if (!s.rock) {
        this.marks.add([s.x, g, s.z, 1.25], [2, a / BOLT.scorch, 3, s.seed]);
        if (a < BOLT.s) {
          // it strikes, dies down, and strikes once more along the same way
          const i = a < 0.07 ? 1 : a < 0.1 ? 0.3 : 0.85 * (1 - (a - 0.1) / (BOLT.s - 0.1)), again = a < 0.1 ? 0 : 1;
          const top: [number, number, number] = [s.x + 3 * Math.sin(s.seed), g + 17, s.z + 1.5 * Math.cos(s.seed)];
          for (const st of strikeStrands(top, [s.x, g + 0.05, s.z], 3, s.seed + again * 0.7)) this.bolts.line(st.pts, st.half * 1.35, st.i * i * 1.3);
          this.bolts.dot([s.x, g + 0.2, s.z], 0.5, i * 0.8);
          lights.add(s.x, g + 1.6, s.z, 0x9d90ff, 90 * i, 15);
        }
      } else if (s.el >= 0 && a < 0.9) {
        for (let k = 0; k < 9; k++) { const an = k * 0.7 + s.seed, out = (0.25 + 1.25 * (1 - Math.exp(-a * 6))) * (0.55 + 0.45 * Math.sin(k * 2.7 + s.seed)); this.puffs.add([s.x + Math.cos(an) * out, g + 0.35 + a * (0.5 + 0.12 * k), s.z + Math.sin(an) * out, 0.62 + 0.5 * a], [at(s.el), 0.1 + a, s.seed + k * 3, 1]); }
        lights.add(s.x, g + 0.8, s.z, LIGHT[s.el] ?? 0xffffff, 40 * (1 - a / 0.9), 9);
      }
    }
    this.marks.end(); this.puffs.end(); this.bolts.end(); this.impacts.update(now);
    this.marks.mesh.material.uniforms.uT.value = this.puffs.mesh.material.uniforms.uT.value = now % 3600;
    return true;
  }
}
const WHITE = new THREE.Color(1, 1, 1);
