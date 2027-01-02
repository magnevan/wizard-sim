/**
 * Earth moving the ground itself: the Earthquake (the Area on yourself), the Stone burst (Shift+RMB: a tremor in a
 * straight line), the Geyser (the Place: the ground warns, then erupts) and Bruise (Earth on yourself: it hits you like a
 * thrown rock). Built to Codex's sheets (docs/reference/spell-concepts/earth/
 * earth-quake-1.jpg, earth-geyser-1.jpg, earth-line-bruise-1.jpg): the quake's rolling heave (1), the geyser's bulge and
 * column (1 and 3), the burst's rising spines (2), Bruise's stone fist (4). Every sheet broke the floor as floor-coloured paving with dark earth in
 * its seams and sandy dust, so that's what this draws; the stone that's conjured (spines, the fist, thrown rocks) is the
 * Rock's own toon stone.
 *
 * - **Earthquake**: the paving rolls: a crest runs out from you under the floor, each tile in its way lifting and tipping
 *   as it passes (up its leading edge, then its trailing one) and dropping back flat behind it; dark earth shows in the
 *   seams under the crest; grit jumps; a ring of sandy dust rolls out with it; the view shakes.
 * - **Stone burst**: blunt stone spines punch up out of the floor one after another down the line, each crumbling into
 *   chips as the next rises; a ribbon of dust behind them; a thin crack where they stood.
 * - **Geyser**: the warning: the patch's paving bulges into a dome, trembling, cracks spreading over it, pebbles dancing,
 *   a haze of dust round its rim. The eruption: the tiles flung off outward, a column of dirt and rocks blasting up, a
 *   dark crater, a shake.
 * - **Bruise**: a lump of stone forms in the air in front of you and slams into you, breaking into chips; a puff of dust.
 *
 * Sizes and timing are the sim's (the quake's radius from its burst event, the line's reach from its move event, the
 * geyser's radius and fuse from its zone). Each record is a pure function of the time since it began and its seed, so
 * a frozen moment and a rollback draw the same; records seen after a rewind's tick are dropped and seen again.
 */
import * as THREE from 'three';
import { EL, MAX_SEATS, N_EL, SHAPES, T, burstLineHalf, specOf, type World, inSeat } from '@wizard-sim/sim';
import { GroundDecal, type HeightAt } from './decal';
import { leanTo, rise, slopeRound } from './lean';
import { DustMesh, paramGrid } from './dust-mesh';
import { EARTH_TEX } from './earth-sheets';
import { SIGIL_GLSL } from './zone-sigil';
import { rockGeometry, stoneMaterial } from './rock-mesh';
import { burstSpec, selfDraws, geyserExtra, isEarthQuake, isEarthLine, isEarthGeyser } from './from-sim';

/** Each pool's next free slot this frame. */
type Slots = Record<'tile' | 'spine' | 'chip' | 'fist' | 'ring' | 'rib' | 'col' | 'mark' | 'jet' | 'glyph' | 'veil', number>;
type Kind = 'quake' | 'line' | 'geyser' | 'bruise';
interface Rec {
  kind: Kind; key: string;
  /** When it began (s): the quake's and line's cast, the geyser's placing, the bruise's cast. */
  t: number;
  x: number; z: number; r: number; n: number; seed: number;
  /** The line's direction and length; the bruise's facing; the geyser's eruption time. */
  ux: number; uz: number; len: number; go: number;
  /** A geyser's extra (from-sim.ts placeExtra: an element, GEYSER_STEAM, or 0 for Earth alone). */
  extra?: number;
}

/** Timing (s) and sizes (u). */
const Q = { front: 0.45, drag: 5, crest: 0.6, dustLife: 1.7, crackLife: 3.2, line: 0.4, spine: 0.5, row: 0.62, tile: 0.6 };
const GRAV = 20, LIFE = 4;
const TILE_CAP = 1100, SPINE_CAP = 400, CHIP_CAP = 520, FIST_CAP = 4;
const h01 = (a: number, b: number, c = 0): number => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
/** The quake's crest at `a` s: thrown out fast, slowing under drag, at the reach r at Q.front and running a little past. */
const crestAt = (r: number, a: number): number => r * (1 - Math.exp(-Q.drag * a)) / (1 - Math.exp(-Q.drag * Q.front));

/** The crack sheet's cell for the geyser's mark (earth-quake.png: 0 shattered plate, 1 rings, 2 spiderweb, 3 faults). */
const GEYSER_CELL = 2;
/** One cell of a 2 × 2 crack sheet at q (-1..1 across the cell): its crack value (1 a crack, 0 untouched). */
const CRACK_GLSL = /* glsl */ `
float crackCell(sampler2D t, vec2 q, float cell) {
  if (max(abs(q.x), abs(q.y)) >= 1.0) return 0.0;
  float cx = mod(cell, 2.0), cy = floor(cell / 2.0);
  vec2 u = q * 0.5 + 0.5;
  return texture(t, vec2((cx + u.x) / 2.0, 1.0 - (cy + 1.0 - u.y) / 2.0)).r;
}`;

/** Sandy dust (the sheets' colour): lighter than dust-mesh.ts's dark ochre, still darker than the court's floor. */
function sandy(d: DustMesh): DustMesh {
  (d.u.uLit.value as THREE.Color).setRGB(0.42, 0.27, 0.13); (d.u.uMid.value as THREE.Color).setRGB(0.27, 0.16, 0.07); (d.u.uShade.value as THREE.Color).setRGB(0.12, 0.068, 0.03);
  return d;
}

/** The quake's dust: a torus rolling out with the crest, its tube growing and eroding with age. */
const RING = /* glsl */ `
uniform vec3 uC; uniform float uFront, uT, uLife, uTube;
void shape(vec2 q, out vec3 wp, out vec3 nrm, out float age) {
  float th = q.x * 6.2832, ph = q.y * 6.2832;
  vec3 rd = vec3(cos(th), 0.0, sin(th)), up = vec3(0.0, 1.0, 0.0);
  float tube = uTube * (0.55 + 0.6 * clamp(uT / 0.6, 0.0, 1.0)) * (0.6 + 0.8 * vnoise3(vec3(rd.xz * 2.4, uSeed * 0.01)));
  vec3 c = uC + rd * uFront + up * tube * 0.7;
  nrm = rd * cos(ph) + up * sin(ph);
  wp = c + vec3(nrm.x, nrm.y * 1.3, nrm.z) * tube;
  age = clamp(uT / uLife, 0.0, 1.0);
}`;

/** The line's dust: a ribbon along the tremor from the caster to its front, each point aging from when the front passed. */
const RIBBON = /* glsl */ `
uniform vec3 uC; uniform vec2 uU; uniform float uLen, uFront, uT, uLife, uTube, uLineT;
void shape(vec2 q, out vec3 wp, out vec3 nrm, out float age) {
  float s = q.x * uFront, ph = q.y * 6.2832, since = uT - (s / max(uLen, 1e-3)) * uLineT;
  vec3 fw = vec3(uU.x, 0.0, uU.y), side = vec3(-uU.y, 0.0, uU.x), up = vec3(0.0, 1.0, 0.0);
  float tube = uTube * (0.5 + 0.7 * clamp(since / 0.6, 0.0, 1.0)) * (0.6 + 0.8 * vnoise3(vec3(s * 1.3, 0.0, uSeed * 0.01)));
  vec3 c = uC + fw * s + up * tube * 0.7;
  nrm = side * cos(ph) + up * sin(ph);
  wp = c + vec3(nrm.x, nrm.y * 1.3, nrm.z) * tube;
  age = clamp(since / uLife, 0.0, 1.0);
}`;

/**
 * The quake's kicked-up dust: a low veil over
 * the broken ground, each point billowing up from the floor as the crest passes it (the crest's own timing, frontAt
 * inverted), lumpy with noise, thinning into wisps and settling as it ages.
 */
const VEIL = /* glsl */ `
uniform vec3 uC; uniform float uR, uT, uDrag, uFront, uH;
void shape(vec2 q, out vec3 wp, out vec3 nrm, out float age) {
  float th = q.x * 6.2832, rho = 0.35 + q.y * (uR + 0.2);
  float reach = -log(1.0 - min(0.999, rho / uR) * (1.0 - exp(-uDrag * uFront))) / uDrag;
  float since = uT - reach;
  vec3 rd = vec3(cos(th), 0.0, sin(th));
  float lump = 0.45 + 0.9 * vnoise3(vec3(rd.xz * rho * 1.3, uSeed * 0.01));
  float rise = since > 0.0 ? 1.0 - exp(-since * 3.5) : 0.0;
  float h = uH * rise * lump * (1.0 - 0.4 * q.y);
  nrm = normalize(vec3(rd.x * 0.3, 1.0, rd.z * 0.3));
  wp = uC + rd * rho + vec3(0.0, 0.05 + h, 0.0);
  age = since > 0.0 ? clamp(0.25 + since / 1.8, 0.0, 1.0) : 1.0;
}`;

/** The geyser's last warning: jets of sandy dust puffing up out of the seams round its rim (uK 0..1, how hard). */
const JETS = /* glsl */ `
uniform vec3 uC; uniform float uR, uK;
void shape(vec2 q, out vec3 wp, out vec3 nrm, out float age) {
  float th = q.x * 6.2832, ph = q.y * 6.2832;
  float lobe = pow(max(0.0, cos(th * 7.0 + uSeed)), 6.0);
  vec3 rd = vec3(cos(th), 0.0, sin(th)), up = vec3(0.0, 1.0, 0.0);
  float tube = 0.04 + 0.2 * lobe * uK;
  vec3 c = uC + rd * uR + up * (tube + lobe * uK * 0.5);
  nrm = rd * cos(ph) + up * sin(ph);
  wp = c + vec3(nrm.x, nrm.y * 2.2, nrm.z) * tube;
  age = mix(0.95, 0.35, lobe * uK);
}`;

/**
 * The geyser's eruption: a billow of dust, not a see-through funnel. A lumpy ball, its surface pushed out in cauliflower lobes by noise,
 * thrown up (and out by uOff) fast and slowing, swelling as it goes, sinking a little at the end, eroding into wisps;
 * three of them per eruption, a tall one in the middle and two lower to the sides.
 */
const BILLOW = /* glsl */ `
uniform vec3 uC; uniform vec2 uOff; uniform float uT, uLife, uH, uB;
void shape(vec2 q, out vec3 wp, out vec3 nrm, out float age) {
  float th = q.x * 6.2832, ph = (q.y - 0.5) * 3.14159, go = 1.0 - exp(-uT * 4.5);
  vec3 n = vec3(cos(ph) * cos(th), sin(ph), cos(ph) * sin(th));
  float lump = 0.4 + 0.85 * vnoise3(n * 1.6 + uSeed * 0.013) + 0.4 * vnoise3(n * 3.6 + uSeed * 0.07);
  float rad = uB * (0.3 + 0.8 * sqrt(go)) * lump;
  vec3 c = uC + vec3(uOff.x, 0.0, uOff.y) * go + vec3(0.0, uH * go + uB * 0.5 * go - 0.12 * uT * uT, 0.0);
  nrm = n;
  wp = c + vec3(n.x, n.y * 0.9, n.z) * rad;
  wp.y = max(wp.y, uC.y + 0.02);
  age = clamp(uT / uLife, 0.0, 1.0);
}`;

/** Arcane's sigil on the tiles an Arcane quake's crest lifts: radius R, strength k (0..1), clock in s. */
const QUAKE_SIGIL = /* glsl */ `
float quakeSigil(vec2 d, float R, float k, float clock) {
  float r = length(d) / R, th = atan(d.y, d.x);
  if (r > 1.15) return 0.0;
  float aa = 0.02;
  // the outer ring and its glyph ticks, turning; the inner ring turning back
  float ring1 = smoothstep(aa, 0.0, abs(r - 0.96) - 0.015);
  float ticks = step(0.5, fract((th + clock * 1.2) * 24.0 / 6.2831853)) * smoothstep(aa, 0.0, abs(r - 0.88) - 0.035);
  float ring2 = smoothstep(aa, 0.0, abs(r - 0.62) - 0.012);
  float glyph = step(0.72, fract((th - clock * 1.8) * 8.0 / 6.2831853)) * smoothstep(aa, 0.0, abs(r - 0.7) - 0.05);
  // the fill: light from the rim inward as it charges
  float fill = smoothstep(1.0 - k * 1.05, 1.0 - k * 1.05 + 0.12, r) * (1.0 - smoothstep(0.98, 1.02, r));
  float lines = (ring1 + ticks * 0.8 + ring2 + glyph * 0.8) * smoothstep(0.0, 0.15, k);
  return min(0.95, min(lines, 1.0) * 0.85 + fill * 0.25 * k);
}`;

/**
 * The ground's marks (one decal per record), drawn dark: uK.x the kind (0 quake: the earth showing in the seams under the
 * crest, and faint cracks it leaves; 1 line: thin cracks with branches, side by side over its width; 2 geyser: a star growing over the fuse, a
 * crater after), uK.y how far (the crest's radius, the line's front, the star's reach), uK.z age (s), uK.w the seed.
 */
const MARKS = /* glsl */ `
uniform vec2 uC, uU; uniform vec4 uK; uniform float uN, uR, uCrest, uHasQuake; uniform sampler2D uQuake;
${CRACK_GLSL}
float hash1(float x) { return fract(sin(x * 91.3 + uK.w) * 43758.5); }
vec4 decal(vec3 wp) {
  vec2 d = wp.xz - uC; float rr = length(d), t = uK.z, run = uK.y;
  float fade = 1.0 - smoothstep(${(Q.crackLife * 0.55).toFixed(2)}, ${Q.crackLife.toFixed(2)}, t);
  float c = 0.0, earth = 0.0, lip = 0.0;
  if (uK.x < 0.5) {
    if (rr > run + 0.8) return vec4(0.0);
    // the earth under the crest, seen through the lifted tiles' seams (a grid of seams, darkest where the crest is highest)
    vec2 g = abs(fract(wp.xz / ${Q.tile.toFixed(2)}) - 0.5);
    float seam = smoothstep(0.38, 0.47, max(g.x, g.y));
    earth = exp(-pow((rr - run) / 0.45, 2.0)) * uCrest * (0.35 + 0.6 * seam);
    // the cracks it leaves: one cell of the painted sheet (earth-quake.png), turned by the seed, sized to the reach,
    // revealed as the crest passes
    if (uHasQuake > 0.5) {
      float turn = uK.w * 2.399, cs = cos(turn), sn = sin(turn);
      vec2 q = vec2(cs * d.x - sn * d.y, sn * d.x + cs * d.y) / (uR * 1.05);
      // painted as a darkening (grime halos, hairlines, fragments: earth-quake.png, inverted so 1 is darkest), and a lit lip
      // on each crack's far side from the sun, where the floor beyond it catches the light, for depth
      float cell = mod(uK.w, 4.0), cv = crackCell(uQuake, q, cell);
      vec2 sun = vec2(cs * -0.8 + sn * -0.6, sn * -0.8 - cs * -0.6) * 0.012;
      lip = max(0.0, crackCell(uQuake, q + sun, cell) - cv) * step(rr, run);
      c = cv * step(rr, run);
    }
  } else if (uK.x < 1.5) {
    float along = dot(d, uU), across = dot(d, vec2(-uU.y, uU.x));
    if (along < -0.3 || along > run + 0.1 || abs(across) > uR + 0.2) return vec4(0.0);
    // side by side cracks, each wandering its own way and starting and ending raggedly
    float lanes = max(1.0, floor(uR * 1.3)), wide = 2.0 * uR / lanes, lane = floor(across / wide + 0.5 * mod(lanes, 2.0)) + 0.5 - 0.5 * mod(lanes, 2.0);
    if (abs(lane) * wide > uR) return vec4(0.0);
    float rag = hash1(lane + 21.0);
    if (lanes > 1.5 && (along < rag * 1.5 || along > run - (1.0 - rag) * 1.5)) return vec4(0.0);
    across -= lane * wide + (vnoise3(vec3(along * 0.7, uK.w, lane * 5.0)) - 0.5) * wide * 0.8;
    along += lane * 7.3;
    float wob = (vnoise3(vec3(along * 1.6, uK.w, 0.0)) - 0.5) * 0.25 + (vnoise3(vec3(along * 5.0, uK.w, 1.0)) - 0.5) * 0.08;
    c = 1.0 - smoothstep(0.025, 0.05, abs(across - wob));
    float seg = floor(along / 0.7), sf = along / 0.7 - seg, sd = hash1(seg) > 0.5 ? 1.0 : -1.0;
    float bx = across - wob - sd * sf * 0.4 * (0.6 + hash1(seg + 3.0));
    c = max(c, (1.0 - smoothstep(0.015, 0.035, abs(bx))) * step(sf, 0.6) * step(0.5, hash1(seg + 9.0)));
    earth = (1.0 - smoothstep(0.1, 0.4, abs(across))) * 0.18;
  } else {
    // the geyser: the sheet's spiderweb spreading over the patch as the fuse runs (the same cracks the bulging tiles
    // carry, so the seams between them match), a dark crater once it's gone off
    if (rr > uR + 0.4) return vec4(0.0);
    if (uHasQuake > 0.5) c = crackCell(uQuake, d / uR, ${GEYSER_CELL.toFixed(1)}) * step(rr, run);
    earth = uU.x > 0.5 ? (1.0 - smoothstep(uR * 0.6, uR * 0.9, rr)) * 0.7 : 0.0;
  }
  float a = max(c * 0.85, earth) * fade * smoothstep(0.0, 0.04, t);
  vec3 col = c > earth ? vec3(0.012, 0.008, 0.006) : vec3(0.06, 0.035, 0.016);
  // the lit lip adds light over the floor (premultiplied, no cover)
  return vec4(col * a + vec3(0.32, 0.24, 0.15) * lip * fade, a);
}`;

export class EarthGround {
  /** Tiles, spines, chips and the fist: in the world scene (lit by the sun and the spell lights, casting shadows). */
  readonly meshes = new THREE.Group();
  /** Dust and the ground's marks: in the effects scene. */
  readonly group = new THREE.Group();
  private recs: Rec[] = [];
  private tiles: THREE.InstancedMesh;
  private spines: THREE.InstancedMesh;
  private chips: THREE.InstancedMesh;
  private fists: THREE.InstancedMesh;
  private rings: DustMesh[] = [];
  private ribbons: DustMesh[] = [];
  private columns: DustMesh[] = [];
  private jets: DustMesh[] = [];
  private veils: DustMesh[] = [];
  private marks: GroundDecal[] = [];
  /** The dust's shapes, each shared by several DustMeshes. */
  private grids: THREE.BufferGeometry[];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private s = new THREE.Vector3();
  private ax = new THREE.Vector3(); private q2 = new THREE.Quaternion();

  /** How the ground slopes round the spell whose tiles are being laid (one for all its tiles: asking the ground under each would cost its height five times over). */
  private slope: [gx: number, gz: number] = [0, 0];

  constructor(private heightAt: HeightAt) {
    // a paving tile: the court's own pale warm stone, a square slab lit by the scene
    this.tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.tileMaterial(), TILE_CAP);
    this.spines = new THREE.InstancedMesh(rockGeometry(431, 1, [0.6, 1.5, 0.55], 4), stoneMaterial(0.6), SPINE_CAP);
    this.chips = new THREE.InstancedMesh(rockGeometry(57, 0, [1, 0.8, 0.9], 2), stoneMaterial(0.5), CHIP_CAP);
    this.fists = new THREE.InstancedMesh(rockGeometry(1003, 1), stoneMaterial(0.6), FIST_CAP);
    for (const im of [this.tiles, this.spines, this.chips, this.fists]) { im.castShadow = true; im.frustumCulled = false; im.count = 0; this.meshes.add(im); }
    const [torus, tube, col, veil] = this.grids = [paramGrid(48, 10), paramGrid(48, 10), paramGrid(32, 20), paramGrid(64, 16)];
    for (let i = 0; i < 4; i++) {
      const r = sandy(new DustMesh(RING, torus, { uC: { value: new THREE.Vector3() }, uFront: { value: 1 }, uT: { value: 0 }, uLife: { value: 1 }, uTube: { value: 0.3 } }, { freq: 2.1, body: 0.06, order: 2 }));
      const b = sandy(new DustMesh(RIBBON, tube, { uC: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector2(1, 0) }, uLen: { value: 1 }, uFront: { value: 1 }, uT: { value: 0 }, uLife: { value: 1 }, uTube: { value: 0.3 }, uLineT: { value: Q.line } }, { freq: 2.2, body: 0.06, order: 2 }));
      for (let b = 0; b < 3; b++) this.columns.push(sandy(new DustMesh(BILLOW, col, { uC: { value: new THREE.Vector3() }, uOff: { value: new THREE.Vector2() }, uT: { value: 0 }, uLife: { value: 1 }, uH: { value: 2 }, uB: { value: 0.5 } }, { freq: 2.0, body: 0.05, order: 3 })));
      const j = sandy(new DustMesh(JETS, torus, { uC: { value: new THREE.Vector3() }, uR: { value: 1 }, uK: { value: 0 } }, { freq: 2.4, body: 0.05, order: 3 }));
      const v = sandy(new DustMesh(VEIL, veil, { uC: { value: new THREE.Vector3() }, uR: { value: 1 }, uT: { value: 0 }, uDrag: { value: Q.drag }, uFront: { value: Q.front }, uH: { value: 0.5 } }, { freq: 2.0, body: 0.02, order: 2, side: THREE.DoubleSide }));
      this.rings.push(r); this.ribbons.push(b); this.jets.push(j); this.veils.push(v);
      this.group.add(r.mesh, b.mesh, j.mesh, v.mesh, ...this.columns.slice(-3).map((c) => c.mesh));
    }
    for (let i = 0; i < 8; i++) {
      const d = new GroundDecal({ look: MARKS, step: 0.25, order: -1, uniforms: { uC: { value: new THREE.Vector2() }, uU: { value: new THREE.Vector2(1, 0) }, uK: { value: new THREE.Vector4() }, uN: { value: 1 }, uR: { value: 1 }, uCrest: { value: 0 }, uQuake: { value: EARTH_TEX.quake }, uHasQuake: { value: EARTH_TEX.quake ? 1 : 0 } } }, heightAt);
      this.marks.push(d); this.group.add(d.mesh);
    }
  }

  /** The geysers warning now, for the tiles' cracks: (x, z, radius, how far the cracks have spread); radius 0 unused. */
  private glyphs = Array.from({ length: 4 }, () => new THREE.Vector4());
  /** The Arcane geysers warning now, for the sigil on the tiles: (x, z, radius, charge 0..1); radius 0 unused. */
  private sigils = Array.from({ length: 4 }, () => new THREE.Vector4());   // w below 0: a quake's
  private sigClock = { value: 0 };

  /**
   * The paving tiles: the court's pale warm stone (Lambert, lit by the scene), carrying a warning geyser's cracks where
   * they lie over it (the same sheet cell as the floor's decal, in world space), so the bulge breaks up as one surface.
   */
  private tileMaterial(): THREE.MeshLambertMaterial {
    const m = new THREE.MeshLambertMaterial({ color: 0xd9a46a });
    const u = { uGlyph: { value: this.glyphs }, uSig: { value: this.sigils }, uSigClock: this.sigClock, uQuake: { value: EARTH_TEX.quake }, uHasQuake: { value: EARTH_TEX.quake ? 1 : 0 } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'varying vec3 vGW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vGW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = `varying vec3 vGW;\nuniform vec4 uGlyph[4]; uniform vec4 uSig[4]; uniform float uSigClock; uniform sampler2D uQuake; uniform float uHasQuake;\n${CRACK_GLSL}\n${SIGIL_GLSL}\n${QUAKE_SIGIL}\n` + sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
  for (int i = 0; i < 4; i++) {
    vec4 g = uGlyph[i];
    if (g.z <= 0.0 || uHasQuake < 0.5) continue;
    vec2 d = vGW.xz - g.xy;
    float c = crackCell(uQuake, d / g.z, ${GEYSER_CELL.toFixed(1)}) * step(length(d), g.w);
    diffuseColor.rgb *= 1.0 - 0.92 * c;
  }`).replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
  // the line round an Arcane geyser on the bulge, as zone-sigil.ts draws it on the floor
  for (int i = 0; i < 4; i++) {
    vec4 s = uSig[i];
    if (s.z <= 0.0) continue;
    bool quake = s.w < 0.0;
    float cov = quake ? quakeSigil(vGW.xz - s.xy, s.z, -s.w, uSigClock) : sigilCover(vGW.xz - s.xy, s.z, s.w);
    diffuseColor.rgb *= 1.0 - 0.6 * cov;
    totalEmissiveRadiance += (quake ? vec3(0.95, 0.06, 0.85) * (1.0 - 0.5 * s.w) : vec3(0.62, 0.07, 0.68)) * cov;
  }`);
    };
    m.customProgramCacheKey = () => 'earth-tile-glyph';
    return m;
  }

  private add(r: Rec): void { if (!this.recs.some((o) => o.key === r.key)) this.recs.push(r); }

  /** After each sim step, shown or replayed: quakes, lines and bruises cast, geysers placed. */
  afterStep(w: World): void {
    const tick = w.clock[0], t = tick / 60;
    for (const e of w.events) {
      const seat = e.who >= 0 && e.who < MAX_SEATS && inSeat(w, e.who);
      const sp = e.kind === 'burst' && seat ? burstSpec(w, e, specOf(w, e.who)) : null;
      if (sp && isEarthQuake(sp)) {
        this.add({ kind: 'quake', key: `q${tick}:${e.who}`, t, x: e.x, z: e.y, r: e.amount ?? 3, n: Math.max(1, Math.min(5, sp.sizeN || sp.formN || 1)), seed: (tick * 13 + e.who * 7) % 9973, ux: 0, uz: 0, len: 0, go: 0, extra: sp.look !== EL.earth ? sp.look : 0 });
      }
      if (e.kind === 'move' && seat && isEarthLine(e)) {
        const dx = (e.x2 ?? e.x) - e.x, dz = (e.y2 ?? e.y) - e.y, L = Math.hypot(dx, dz) || 1;
        const n = Math.max(1, Math.min(5, specOf(w, e.who).formN || 1));
        this.add({ kind: 'line', key: `l${tick}:${e.who}`, t, x: e.x, z: e.y, r: burstLineHalf(w, e.who, specOf(w, e.who)), n, seed: (tick * 17 + e.who * 3) % 9973, ux: dx / L, uz: dz / L, len: e.amount ?? L, go: 0 });
      }
      if (e.kind === 'cast' && seat) {
        const sp = specOf(w, e.who);
        const f = w.bodies.face[e.who] * Math.PI * 2;
        if (selfDraws(sp, EL.earth)) this.add({ kind: 'bruise', key: `b${tick}:${e.who}`, t, x: w.bodies.x[e.who], z: w.bodies.y[e.who], r: 0.8, n: sp.counts[EL.earth - 1], seed: (tick * 19 + e.who) % 9973, ux: Math.cos(f), uz: Math.sin(f), len: 0, go: 0 });
      }
    }
    // a geyser seen in the world: when it was placed (its fuse counts down from the full delay) and when it goes off
    const z = w.zones, full = T(SHAPES.delayedBlast) / 60;
    for (let k = 0; k < z.type.length; k++) {
      if (!isEarthGeyser(w, k) || z.timer[k] <= 0) continue;
      const t0 = Math.round((t - (full - z.timer[k] / 60)) * 60) / 60;
      const n = Math.max(1, Math.min(5, z.els[k * N_EL + EL.earth - 1] || 1));
      this.add({ kind: 'geyser', key: `g${k}:${Math.round(t0 * 60)}`, t: t0, x: z.x[k], z: z.y[k], r: z.r[k], n, seed: (Math.round(t0 * 60) * 23 + k) % 9973, ux: 0, uz: 0, len: 0, go: t0 + full, extra: geyserExtra(w, k) });
    }
  }

  /** A rewind to tick time t (s): what began after it goes (the replay sees it again). */
  rewind(t: number): void { this.recs = t < 0 ? [] : this.recs.filter((r) => r.t <= t + 1e-6); }

  /** The view's jolt at time t: the quake as its crest runs, the geyser as it goes off, the line, the fist. */
  shake(t: number): THREE.Vector3 {
    const o = new THREE.Vector3();
    for (const r of this.recs) {
      const a = t - (r.kind === 'geyser' ? r.go : r.kind === 'bruise' ? r.t + 0.07 : r.t);
      const len = r.kind === 'quake' ? 0.55 : r.kind === 'geyser' ? 0.35 : r.kind === 'line' ? 0.3 : 0.15;
      if (a < 0 || a > len) continue;
      const amp = (r.kind === 'quake' ? 0.03 : r.kind === 'bruise' ? 0.012 : 0.022) * Math.pow(r.n, 1.1) * Math.pow(1 - a / len, 2);
      o.x += amp * Math.sin(a * 80 + r.seed); o.y += amp * 0.5 * Math.sin(a * 110 + r.seed * 2.1); o.z += amp * Math.cos(a * 70 + r.seed * 0.7);
    }
    return o;
  }

  /** Draw at effect time t (s). */
  update(t: number): void {
    this.recs = this.recs.filter((r) => t - (r.kind === 'geyser' ? r.go : r.t) < LIFE && r.t <= t + 1e-6);
    const k = { tile: 0, spine: 0, chip: 0, fist: 0, ring: 0, rib: 0, col: 0, mark: 0, jet: 0, glyph: 0, veil: 0 };
    for (const g of this.glyphs) g.set(0, 0, 0, 0);
    for (const g of this.sigils) g.set(0, 0, 0, 0);
    this.sigClock.value = t;
    for (const r of this.recs) {
      const a = t - r.t, g = this.heightAt(r.x, r.z);
      if (r.kind === 'quake') this.quake(r, a, g, k);
      else if (r.kind === 'line') this.line(r, a, g, k);
      else if (r.kind === 'geyser') this.geyser(r, t, g, k);
      else this.bruise(r, a, g, k);
    }
    for (let i = k.ring; i < this.rings.length; i++) this.rings[i].mesh.visible = false;
    for (let i = k.rib; i < this.ribbons.length; i++) this.ribbons[i].mesh.visible = false;
    for (let i = k.col; i < this.columns.length; i++) this.columns[i].mesh.visible = false;
    for (let i = k.jet; i < this.jets.length; i++) this.jets[i].mesh.visible = false;
    for (let i = k.veil; i < this.veils.length; i++) this.veils[i].mesh.visible = false;
    for (let i = k.mark; i < this.marks.length; i++) this.marks[i].mesh.visible = false;
    this.tiles.count = k.tile; this.spines.count = k.spine; this.chips.count = k.chip; this.fists.count = k.fist;
    for (const im of [this.tiles, this.spines, this.chips, this.fists]) im.instanceMatrix.needsUpdate = true;
    this.group.visible = this.meshes.visible = this.recs.length > 0;
  }

  /** Point a marks decal at record r. */
  private mark(k: { mark: number }, r: Rec, kind: number, run: number, age: number, o: { crest?: number; crater?: boolean } = {}): void {
    if (k.mark >= this.marks.length) return;
    const dc = this.marks[k.mark++];
    dc.mesh.visible = true;
    (dc.u.uC.value as THREE.Vector2).set(r.x, r.z);
    (dc.u.uU.value as THREE.Vector2).set(kind === 1 ? r.ux : o.crater ? 1 : 0, kind === 1 ? r.uz : 0);
    (dc.u.uK.value as THREE.Vector4).set(kind, run, age, r.seed % 97);
    dc.u.uN.value = r.n; dc.u.uR.value = r.r; dc.u.uCrest.value = o.crest ?? 0;
    const p = kind === 1 ? r.len + 1 : r.r + 1.4;
    dc.cover({ x0: r.x - p, z0: r.z - p, x1: r.x + p, z1: r.z + p });
  }

  /** A dust mesh from `list` at slot k[key], its common uniforms set; null when the pool is used up. */
  private dust(list: DustMesh[], k: Slots, key: keyof Slots, r: Rec, a: number, y: number): DustMesh | null {
    if (k[key] >= list.length) return null;
    const d = list[k[key]++], u = d.u;
    d.mesh.visible = true;
    (u.uC.value as THREE.Vector3).set(r.x, y, r.z);
    d.hill.lay(this.heightAt, r.x, r.z, r.r);
    u.uSeed.value = r.seed % 997; u.uSalt.value = (r.seed % 61) * 1.7; u.uClock.value = a;
    return d;
  }

  /** One paving tile at (x, z) floor height g, lifted `lift` u, tipped `tip` rad about the axis across `dir` (rad). */
  private tile(k: { tile: number }, x: number, z: number, g: number, lift: number, tip: number, dir: number, size: number, spin = 0): void {
    if (k.tile >= TILE_CAP) return;
    // tipped about the horizontal axis square to its motion: its leading edge rises first
    this.ax.set(-Math.sin(dir), 0, Math.cos(dir));
    this.q.setFromAxisAngle(this.ax, tip);
    if (spin) this.q.multiply(this.q2.setFromAxisAngle(this.v.set(0, 1, 0), spin));
    this.s.set(size * 0.96, 0.08, size * 0.96);
    this.m.compose(this.v.set(x, g + lift - 0.035, z), this.q, this.s);
    // it lies as the ground does round the spell: sheared up and down along the slope
    const e = this.m.elements;
    for (const c of [0, 4, 8]) e[c + 1] += this.slope[0] * e[c] + this.slope[1] * e[c + 2];
    this.tiles.setMatrixAt(k.tile++, this.m);
  }

  /** A chip thrown from (x, y, z) at (vx, vy, vz), `a` s after: flying, landing, lying a moment, sinking. */
  private chip(k: { chip: number }, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, a: number, sd: number): void {
    if (a < 0 || k.chip >= CHIP_CAP) return;
    const fall = (to: number): number => (vy + Math.sqrt(Math.max(0, vy * vy + 2 * GRAV * (y - to - size)))) / GRAV;
    // where it lands on a slope: looked for from where it would on the level
    const from = this.heightAt(x, z), low = Math.min(0, y - size - from);
    let land = fall(from + low);
    for (let i = 0; i < 2; i++) land = fall(this.heightAt(x + vx * land, z + vz * land) + low);
    const tf = Math.min(a, land), life = land + 0.8 + 0.5 * h01(sd, 7);
    if (a > life + 0.4) return;
    const shrink = 1 - Math.min(1, Math.max(0, (a - life) / 0.4));
    const px = x + vx * tf, pz = z + vz * tf, py = a < land ? y + vy * tf - 0.5 * GRAV * tf * tf : this.heightAt(px, pz) + size * 0.5;
    this.e.set(h01(sd, 8) * 6.28 + tf * 9, h01(sd, 9) * 6.28, tf * 6);
    this.q.setFromEuler(this.e);
    this.s.setScalar(size * shrink);
    this.m.compose(this.v.set(px, py, pz), this.q, this.s);
    this.chips.setMatrixAt(k.chip++, this.m);
  }

  /**
   * The Earthquake: the paving rolling. Every tile on a grid round the caster lifts and tips as the crest passes under
   * it (a bump in height, its slope for the tip), then lies flat again (and is hidden: it's the floor). The crest fades
   * as it runs past the reach.
   */
  private quake(r: Rec, a: number, g: number, k: Slots): void {
    this.slope = slopeRound(this.heightAt, r.x, r.z, r.r);
    // the crest dies out as it slows past the reach, by distance and by time, so no ring of tiles is left standing
    const crest = crestAt(r.r, a), amp = Math.exp(-Math.max(0, crest - r.r) / 0.45) * Math.max(0, 1 - Math.max(0, a - Q.front) / 0.3) * (a < 0 ? 0 : 1);
    const H = (0.2 + 0.05 * r.n) * amp, W = Q.crest, reach = r.r + 1.2, S = Q.tile;
    // the Arcane quake: Arcane's sigil burning on the tiles the crest lifts
    if (r.extra === EL.arcane && amp > 0.02 && k.glyph < this.sigils.length) this.sigils[k.glyph++].set(r.x, r.z, r.r, -Math.min(1, a / 0.2) * amp);
    if (amp > 0.02) {
      const i0 = Math.floor((r.x - reach) / S), i1 = Math.ceil((r.x + reach) / S), j0 = Math.floor((r.z - reach) / S), j1 = Math.ceil((r.z + reach) / S);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        // on the world's own grid, so the tiles sit where paving would
        const cx = (i + 0.5) * S, cz = (j + 0.5) * S, dx = cx - r.x, dz = cz - r.z, d = Math.hypot(dx, dz);
        if (d < 0.45 || d > reach) continue;
        const u = (d - crest) / W, bump = Math.exp(-u * u);
        if (bump < 0.04) continue;
        const sd = r.seed + i * 131 + j * 17, jit = 0.75 + 0.5 * h01(sd, 1);
        // the slope of the bump tips the tile: leading edge up as the crest comes, trailing edge up as it goes
        const tip = -2 * u * bump * H * jit * 1.6 / W;
        this.tile(k, cx, cz, this.heightAt(cx, cz), H * bump * jit, tip, Math.atan2(dz, dx), S);
        // grit jumping off the crest
        if (h01(sd, 2) < 0.18) {
          const ts = a - (d / Math.max(r.r, 0.1)) * Q.front * 0.6;
          this.chip(k, cx, this.heightAt(cx, cz) + 0.1, cz, dx / d * 0.8, 2.5 + 2 * h01(sd, 3), dz / d * 0.8, 0.04 + 0.04 * h01(sd, 4), ts, sd);
        }
      }
    }
    const rd = this.dust(this.rings, k, 'ring', r, a, g);
    if (rd && a < Q.dustLife) { rd.u.uFront.value = Math.min(crest, r.r + 0.3); rd.u.uT.value = a; rd.u.uLife.value = Q.dustLife; rd.u.uTube.value = 0.2 + 0.05 * r.n; }
    else if (rd) rd.mesh.visible = false;
    this.mark(k, r, 0, Math.min(crest, r.r + 0.6), a, { crest: amp });
    // the dust kicked up off the broken ground behind the crest
    const vl = a < 2.6 ? this.dust(this.veils, k, 'veil', r, a, g) : null;
    if (vl) { vl.u.uR.value = r.r; vl.u.uT.value = a; vl.u.uH.value = 0.45 + 0.08 * r.n; }
  }

  /** The Stone burst: rows of spines over its whole width punching up one after another down the line, each crumbling as the next rises. */
  private line(r: Rec, a: number, g: number, k: Slots): void {
    const count = Math.max(3, Math.round(r.len / Q.spine)), front = r.len * Math.min(1, a / Q.line);
    const rows = Math.max(1, Math.round((2 * r.r) / Q.row)), gap = (2 * r.r) / rows;
    for (let i = 0; i < count * rows; i++) {
      const step = Math.floor(i / rows), row = i % rows, side = (row + 0.5) * gap - r.r;   // the outer rows a little behind and lower: a blunt wedge
      const sd = r.seed + i * 13, outer = Math.abs(side) / r.r, along = Math.max(0.3, 0.45 + (step + (rows > 1 ? 1.3 : 0.3) * h01(sd, 1)) * (r.len - 1.1) / count - 0.35 * outer * Math.min(1, step));
      if (outer > 0.4 && h01(sd, 14) < 0.35) continue;   // ragged sides
      const off = rows > 1 ? side + (h01(sd, 2) - 0.5) * gap * 1.1 : (step % 2 ? 1 : -1) * (0.08 + 0.1 * h01(sd, 2));
      const x = r.x + r.ux * along - r.uz * off, z = r.z + r.uz * along + r.ux * off, gg = this.heightAt(x, z);
      const s = a - Q.line * (along / r.len);
      if (s < 0) continue;
      // up in a blink, standing a moment, then crumbling: sinking and shrinking as its chips fly
      const up = Math.min(1, s / 0.06), crumble = Math.max(0, Math.min(1, (s - 0.2) / 0.32));
      const Hs = (0.5 + 0.08 * r.n + (0.25 + 0.15 * (1 - outer)) * h01(sd, 3)) * (1 - 0.35 * outer) * (1 - 0.6 * crumble);
      if (crumble < 1 && k.spine < SPINE_CAP) {
        const lean = 0.18 + 0.15 * h01(sd, 4);
        this.e.set((h01(sd, 5) - 0.5) * 0.4, h01(sd, 6) * 6.28, 0);
        this.q.setFromEuler(this.e);
        this.ax.set(-r.uz, 0, r.ux); this.q.premultiply(this.q2.setFromAxisAngle(this.ax, -lean * up));
        const w = 0.22 + 0.04 * r.n + (rows > 1 ? 0.14 : 0.06) * h01(sd, 7);
        // the spine's mesh is about 3 u tall at scale 1 (squashed 1.5 up): scaled to stand about 2 Hs, its foot below the floor
        this.s.set(w * (1 - 0.4 * crumble), Hs * up * 0.67, w * (1 - 0.4 * crumble));
        this.m.compose(this.v.set(x, gg - 0.1 + Hs * up * 0.4 - crumble * Hs * 0.6, z), this.q, this.s);
        this.spines.setMatrixAt(k.spine++, this.m);
      }
      // its chips: a couple thrown as it punches up, more as it crumbles
      for (let c = row === step % rows ? 0 : 3; c < 4; c++) {
        const cd = sd + c * 7, ang = h01(cd, 8) * 6.28, sp = 0.6 + 1.4 * h01(cd, 9), t0 = c < 1 ? 0 : 0.2 + 0.1 * h01(cd, 10);
        this.chip(k, x, gg + 0.25 + 0.3 * h01(cd, 11), z, Math.cos(ang) * sp + r.ux * 0.4, 2 + 2.5 * h01(cd, 12), Math.sin(ang) * sp + r.uz * 0.4, 0.05 + 0.05 * h01(cd, 13), s - t0, cd);
      }
    }
    const d = this.dust(this.ribbons, k, 'rib', r, a, g);
    if (d && a < Q.dustLife + Q.line) {
      (d.u.uU.value as THREE.Vector2).set(r.ux, r.uz);
      const up = rise(this.heightAt, r.x, r.z, r.ux, r.uz, r.len);
      leanTo(d.hill.lean.value, up * r.ux, up * r.uz, r.x, r.z);
      d.u.uLen.value = r.len; d.u.uFront.value = Math.max(0.05, front); d.u.uT.value = a; d.u.uLife.value = Q.dustLife; d.u.uTube.value = 0.16 + 0.04 * r.n;
    } else if (d) d.mesh.visible = false;
    this.mark(k, r, 1, front, a);
  }

  /** The Geyser: its paving bulging and trembling over the fuse, pebbles dancing; then flung off, a column of dirt. */
  private geyser(r: Rec, t: number, g: number, k: Slots): void {
    this.slope = slopeRound(this.heightAt, r.x, r.z, r.r);
    const a = t - r.t, fuse = r.go - r.t, f = Math.min(1, Math.max(0, a / fuse)), since = t - r.go, S = Q.tile;
    const i0 = Math.floor((r.x - r.r) / S), i1 = Math.ceil((r.x + r.r) / S), j0 = Math.floor((r.z - r.r) / S), j1 = Math.ceil((r.z + r.r) / S);
    const Hb = (0.28 + 0.05 * r.n) * Math.pow(f, 1.5);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const cx = (i + 0.5) * S, cz = (j + 0.5) * S, dx = cx - r.x, dz = cz - r.z, d = Math.hypot(dx, dz);
      if (d > r.r * 0.95) continue;
      const sd = r.seed + i * 131 + j * 17, gg = this.heightAt(cx, cz), dir = Math.atan2(dz, dx), q = d / r.r;
      if (since < 0) {
        // the bulge: a dome rising over the fuse, each tile tipped along its slope, trembling harder as it nears
        const shake = 0.012 * f * f * Math.sin(t * 70 + sd);
        this.tile(k, cx, cz, gg, Hb * (1 - q * q) + Math.abs(shake), Math.atan(Hb * 2 * q / r.r) + shake * 3, dir, S);
      } else {
        // flung off outward, tumbling, landing and sinking away
        const sp = (1.2 + 2.2 * h01(sd, 1)) * (0.4 + q), vy = 4 + 4 * h01(sd, 2) * (1.2 - q), s = since;
        const land = (vy + Math.sqrt(vy * vy + 2 * GRAV * Hb)) / GRAV, tf = Math.min(s, land), life = land + 0.9;
        if (s > life + 0.4) continue;
        const px = cx + Math.cos(dir) * sp * tf, pz = cz + Math.sin(dir) * sp * tf;
        const py = s < land ? Hb * (1 - q * q) + vy * tf - 0.5 * GRAV * tf * tf : 0.02 - Math.max(0, s - life) * 0.2;
        this.tile(k, px, pz, this.heightAt(px, pz), py, (4 + 5 * h01(sd, 3)) * tf, dir, S * (0.7 + 0.3 * h01(sd, 4)), h01(sd, 5) * 3 * tf);
      }
    }
    // the rumble: pebbles dancing on the bulge, more and higher as it nears
    for (let i = 0; i < 26 && since < 0; i++) {
      const sd = r.seed + i * 11, period = 0.42 - 0.22 * f, at = a - h01(sd, 40) * period, cyc = Math.floor(at / period);
      if (at < 0) continue;
      const ph = at - cyc * period, ang = h01(sd + cyc, 41) * 6.28, rr = r.r * Math.sqrt(h01(sd + cyc, 42)) * 0.85;
      this.chip(k, r.x + Math.cos(ang) * rr, this.heightAt(r.x + Math.cos(ang) * rr, r.z + Math.sin(ang) * rr) + Hb * (1 - (rr / r.r) ** 2) + 0.05, r.z + Math.sin(ang) * rr, 0, 1 + 2 * f, 0, 0.04 + 0.03 * h01(sd, 43), ph, sd + cyc * 7);
    }
    // the eruption: rocks blasting up out of the middle and raining round
    for (let i = 0; i < 12 + 8 * r.n && since >= 0; i++) {
      const sd = r.seed + i * 17, ang = h01(sd, 44) * 6.28, rr = r.r * 0.45 * Math.sqrt(h01(sd, 45)), sp = 0.8 + 2.2 * h01(sd, 46);
      this.chip(k, r.x + Math.cos(ang) * rr, this.heightAt(r.x + Math.cos(ang) * rr, r.z + Math.sin(ang) * rr) + 0.2, r.z + Math.sin(ang) * rr, Math.cos(ang) * sp, (8 + 5 * h01(sd, 47)) * (0.92 + 0.08 * r.n), Math.sin(ang) * sp, 0.08 + 0.1 * h01(sd, 48) + 0.02 * r.n, since - 0.05 * h01(sd, 49), sd);
    }
    // its cracks on the bulging tiles (tileMaterial), spreading as the fuse runs; the line round an
    // Arcane geyser lies on them too, on the same fuse (zone-sigil.ts draws it on the floor, and the stones)
    if (since < 0 && k.glyph < this.glyphs.length) {
      if (r.extra === EL.arcane) this.sigils[k.glyph].set(r.x, r.z, r.r, f);
      this.glyphs[k.glyph++].set(r.x, r.z, r.r, r.r * (0.15 + 0.85 * f));
    }
    // carrying an element, the element's own burst is the eruption (geyser.ts): no dust column or dust ring
    const plain = !r.extra;
    // the last moments: jets of dust puffing out of the seams round the rim
    const jet = since < 0 && f > 0.5 ? this.dust(this.jets, k, 'jet', r, a, g) : null;
    if (jet) { jet.u.uR.value = r.r * 0.92; jet.u.uK.value = (f - 0.5) / 0.5; }
    // the haze round the rim while it warns; the column when it goes
    const rd = this.dust(this.rings, k, 'ring', r, a, g);
    // the haze round the rim while it warns; once it goes, a ring of dust rolling out over the floor from the patch
    if (rd && since < 0) { rd.u.uFront.value = r.r * 0.95; rd.u.uT.value = 0.2 + 0.4 * f; rd.u.uLife.value = 1.2; rd.u.uTube.value = 0.06 + 0.12 * f; }
    else if (rd && plain && since < 1.5) { rd.u.uFront.value = r.r * (0.8 + 0.9 * (1 - Math.exp(-since * 4))); rd.u.uT.value = since; rd.u.uLife.value = 1.5; rd.u.uTube.value = 0.22 + 0.04 * r.n; }
    else if (rd) rd.mesh.visible = false;
    // the eruption: three billows of dust thrown up, one tall in the middle and two lower to the sides
    for (let b = 0; b < 3 && plain && since >= 0 && since < 2; b++) {
      const c = this.dust(this.columns, k, 'col', r, since, g);
      if (!c) break;
      const side = b === 0 ? 0 : b === 1 ? 1 : -1, ang = h01(r.seed, 70 + b) * 6.28;
      const sideAng = b === 2 ? ang + 2.6 : ang;
      (c.u.uOff.value as THREE.Vector2).set(Math.cos(sideAng) * r.r * 0.7 * Math.abs(side), Math.sin(sideAng) * r.r * 0.7 * Math.abs(side));
      c.u.uT.value = Math.max(0, since - 0.04 * b); c.u.uLife.value = b === 0 ? 1.7 : 1.4;
      c.u.uH.value = b === 0 ? 1.1 + 0.55 * r.n : 0.5 + 0.1 * r.n; c.u.uB.value = r.r * (b === 0 ? 0.4 : 0.3);
      c.u.uSeed.value = (r.seed + b * 31) % 997;
    }
    this.mark(k, r, 2, since >= 0 ? r.r : r.r * (0.15 + 0.85 * f), since >= 0 ? since : 0.5, { crater: since >= 0 });
  }

  /** Bruise: a lump of stone forming in front of the caster and slamming into them, breaking into chips. */
  private bruise(r: Rec, a: number, g: number, k: Slots): void {
    const form = 0.035, hit = 0.075;
    if (a < hit && k.fist < FIST_CAP) {
      const p = Math.max(0, (a - form) / (hit - form)), sc = Math.min(1, a / form) * (0.24 + 0.03 * r.n);
      const d = 0.75 * (1 - p * p), x = r.x + r.ux * d, z = r.z + r.uz * d, y = g + 1.1 - 0.15 * p;
      this.q.setFromEuler(this.e.set(a * 20, h01(r.seed, 1) * 6.28, a * 14));
      this.s.setScalar(sc);
      this.m.compose(this.v.set(x, y, z), this.q, this.s);
      this.fists.setMatrixAt(k.fist++, this.m);
    }
    const s = a - hit;
    for (let i = 0; i < 9 + 3 * r.n; i++) {
      const sd = r.seed + i * 5, ang = Math.atan2(-r.uz, -r.ux) + (h01(sd, 60) - 0.5) * 2.6, sp = 1.2 + 2 * h01(sd, 61);
      this.chip(k, r.x + r.ux * 0.2, g + 0.9 + 0.3 * h01(sd, 62), r.z + r.uz * 0.2, Math.cos(ang) * sp - r.ux * 0.6, 1 + 2.5 * h01(sd, 63), Math.sin(ang) * sp - r.uz * 0.6, 0.05 + 0.06 * h01(sd, 64), s, sd);
    }
    const rd = this.dust(this.rings, k, 'ring', r, a, g);
    if (rd && s >= 0 && s < 0.9) { rd.u.uFront.value = 0.3 + 0.6 * Math.min(1, s / 0.3); rd.u.uT.value = s; rd.u.uLife.value = 0.9; rd.u.uTube.value = 0.14; }
    else if (rd) rd.mesh.visible = false;
  }

  dispose(): void {
    for (const im of [this.tiles, this.spines, this.chips, this.fists]) { im.geometry.dispose(); (im.material as THREE.Material).dispose(); }
    for (const d of [...this.rings, ...this.ribbons, ...this.columns, ...this.jets, ...this.veils]) d.dispose();
    for (const d of this.marks) d.dispose();
    for (const g of this.grids) g.dispose();
  }
}
