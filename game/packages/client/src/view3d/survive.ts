/**
 * Survive's own things in the world, read from w.run and w.enc: the three altars of a pick (a low stone dais to stand on,
 * gilt set in its top, light in its power-up's colour rising from the middle to the picture and name that float over it,
 * a ring that fills in a wizard's colour while they stand there, and a bead for each wizard who took it) and the portals
 * the next wave comes out of (strands of violet fire twisting up from a burning pool). A dais stays low because a wizard
 * stands on its middle to take it. why: code/2026-12-23-survive-altars-low
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAX_PORTALS, MAX_SEATS, N_ALTARS, PHASE_ENC, PU, SURVIVE_TIMES, T, elementName, type World } from '@wizard-sim/sim';
import { TEAMS } from '../art/px';
import { perkOf } from '../art/perks';
import { hudUrl } from '../hud-style';

type Ground = (x: number, y: number) => THREE.Vector3;

/** u: the step's radius (the sim takes a wizard within 0.85 u) and height, and how high the picture's middle floats. */
const STEP_R = 1.15, STEP_H = 0.14, FLOAT = 3.1;
/** u: the wider step under it, and the light over it: how wide at the top and how tall. */
const FOOT_R = 1.6, FOOT_H = 0.07, SHAFT_TOP = 1.15, SHAFT_H = 3.3;
const PICTURE = 1.9, NAME_W = 4.6, NAME_H = 0.77;
/** Seconds an altar takes to rise or sink, and a portal to open or shut. */
const RISE = 0.5;
const PORTAL_W = 3.4, PORTAL_H = 5.2;
/** Sparks over a portal, motes over an altar; the seconds one lives. */
const SPARKS = 16, MOTES = 9, SPARK_LIFE = 1.9;
const RING_SEG = 48;

/** The painted HUD picture that stands for each power-up; Deep takes its element's. */
const ART: Record<number, string> = {
  [PU.three]: 'ring-lit', [PU.wellspring]: 'water', [PU.shieldSigil]: 'sigil', [PU.bedrock]: 'b-rockwall', [PU.pyre]: 'fire', [PU.charm]: 'shield',
  [PU.clockwork]: 'b-turret', [PU.echo]: 'arcane', [PU.lingering]: 'b-glyph', [PU.quickstep]: 'b-haste', [PU.glass]: 'health',
};

const pictures = new Map<string, THREE.Texture>();
function picture(name: string): THREE.Texture {
  let t = pictures.get(name);
  if (!t) { t = new THREE.TextureLoader().load(hudUrl(name)); t.colorSpace = THREE.SRGBColorSpace; pictures.set(name, t); }
  return t;
}

const sprite = (w: number, h: number): THREE.Sprite => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
  s.scale.set(w, h, 1);
  return s;
};

let dotTex: THREE.CanvasTexture | undefined;
/** A soft round dot: a spark, a mote, the glow behind a picture. */
function dot(): THREE.Texture {
  if (dotTex) return dotTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (dotTex = new THREE.CanvasTexture(c));
}

const hash = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
/** Motes rising out of a circle and fading, by the time alone. */
class Rising {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private pos: Float32Array; private col: Float32Array;
  constructor(private n: number, private r: number, private h: number, size: number, private twist: number) {
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size, map: dot(), transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending }));
    this.points.frustumCulled = false;
  }
  sync(t: number, k: number): void {
    for (let i = 0; i < this.n; i++) {
      const at = t / SPARK_LIFE + hash(i + 0.3), life = at - Math.floor(at), seed = Math.floor(at) * 7.3 + i;
      const a = hash(seed) * Math.PI * 2 + life * this.twist, r = this.r * (0.25 + 0.75 * hash(seed + 0.7)) * (1 - 0.45 * life), b = k * Math.sin(Math.PI * life);
      this.pos[i * 3] = Math.cos(a) * r; this.pos[i * 3 + 1] = 0.2 + life * this.h * (0.6 + 0.4 * hash(seed + 0.2)); this.pos[i * 3 + 2] = Math.sin(a) * r;
      this.col[i * 3] = this.col[i * 3 + 1] = this.col[i * 3 + 2] = b;
    }
    this.points.geometry.attributes.position.needsUpdate = this.points.geometry.attributes.color.needsUpdate = true;
  }
}

/** The dark where the step meets the ground, fading outward. */
function shade(): THREE.Mesh {
  const g = new THREE.RingGeometry(FOOT_R, FOOT_R + 0.5, RING_SEG, 1).rotateX(-Math.PI / 2).translate(0, 0.04, 0), n = g.attributes.position.count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 === 3 && i < n * 2 ? 0.5 : 0)), 4));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
}

/** The light over an altar: strongest at its foot, gone at its top, slow streaks drifting round it. */
const SHAFT_FRAG = `
varying vec2 vUv; uniform vec3 uCol; uniform float uK, uT;
void main() {
  float streak = .6 + .25 * sin(vUv.x * 37.7 + uT * .7) + .15 * sin(vUv.x * 81.7 - uT * 1.1);
  gl_FragColor = vec4(uCol, uK * .62 * streak * pow(1. - vUv.y, 1.7));
  #include <colorspace_fragment>
}`;

/** A power-up's colour, strong enough to read over pale paving in the sun (light laid over it washes out to white). */
function rich(of: string): THREE.Color {
  const c = new THREE.Color(of), h = { h: 0, s: 0, l: 0 }; c.getHSL(h);
  return c.setHSL(h.h, Math.min(1, h.s * 1.25), Math.min(h.l, 0.42));
}

class Altar {
  readonly group = new THREE.Group();
  private pic = sprite(PICTURE, PICTURE);
  private name = sprite(NAME_W, NAME_H);
  private words = document.createElement('canvas');
  private wordsTex = new THREE.CanvasTexture(this.words);
  private glow = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false });
  private fill: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private beads: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private shown = '';
  private halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot(), transparent: true, depthWrite: false }));
  private shaft = new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color() }, uK: { value: 0 }, uT: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: SHAFT_FRAG,
  });
  private motes = new Rising(MOTES, STEP_R * 0.7, 2.6, 0.22, 0.8);
  up = 0;

  constructor(stone: THREE.Material, gilt: THREE.Material) {
    const slab = (r: number, y0: number, y1: number) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.08, y1 - y0, 8).rotateY(Math.PI / 8).translate(0, (y0 + y1) / 2, 0), stone);
      m.receiveShadow = m.castShadow = true; return m;
    };
    const foot = slab(FOOT_R, -0.3, FOOT_H), step = slab(STEP_R, 0, STEP_H);
    // gilt let into the top: a ring round the light, and a stud at each corner of the wider step
    const band = new THREE.Mesh(new THREE.RingGeometry(STEP_R * 0.64, STEP_R * 0.71, RING_SEG).rotateX(-Math.PI / 2).translate(0, STEP_H + 0.012, 0), gilt);
    band.receiveShadow = true;
    const studs = new THREE.Mesh(mergeGeometries([0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.OctahedronGeometry(0.11).scale(1, 0.7, 1).translate(Math.cos((i * Math.PI) / 4) * 1.38, FOOT_H, Math.sin((i * Math.PI) / 4) * 1.38)))!, gilt);
    const light = new THREE.Mesh(new THREE.CylinderGeometry(SHAFT_TOP, STEP_R * 0.55, SHAFT_H, 24, 1, true).translate(0, STEP_H + SHAFT_H / 2, 0), this.shaft);
    this.halo.scale.set(3.1, 3.1, 1); this.halo.renderOrder = -1;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(STEP_R * 0.62, 32).rotateX(-Math.PI / 2).translate(0, STEP_H + 0.02, 0), this.glow);
    const ring = new THREE.RingGeometry(STEP_R * 0.74, STEP_R * 0.92, RING_SEG, 1, Math.PI / 2, -2 * Math.PI).rotateX(-Math.PI / 2).translate(0, STEP_H + 0.03, 0);
    this.fill = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    for (let s = 0; s < MAX_SEATS; s++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8).translate(Math.cos(Math.PI * (0.2 + s * 0.2)) * STEP_R, STEP_H + 0.1, Math.sin(Math.PI * (0.2 + s * 0.2)) * STEP_R), new THREE.MeshBasicMaterial({ color: TEAMS[s].main }));
      this.beads.push(m);
    }
    this.group.add(shade());
    this.words.width = 512; this.words.height = 86;
    this.wordsTex.colorSpace = THREE.SRGBColorSpace;
    this.name.material.map = this.wordsTex;
    this.group.add(foot, step, band, studs, disc, light, this.halo, this.motes.points, this.fill, this.pic, this.name, ...this.beads);
  }

  sync(w: World, a: number, t: number, ground: Ground): void {
    const r = w.run!, pu = r.offer[a], el = r.offerEl[a];
    if (pu) this.dress(pu, el);
    this.group.position.copy(ground(r.ax[a], r.ay[a]));
    const k = this.up * this.up * (3 - 2 * this.up);
    this.group.position.y -= (1 - k) * STEP_H * 1.5;
    const bob = Math.sin(t * 1.7 + a * 2.1) * 0.1;
    this.pic.position.y = STEP_H + (FLOAT + bob) * (0.4 + 0.6 * k); this.name.position.y = this.pic.position.y - 1.5;
    this.pic.material.opacity = this.name.material.opacity = k; this.glow.opacity = 0.8 * k;
    this.halo.position.copy(this.pic.position); this.halo.material.opacity = 0.5 * k;
    this.shaft.uniforms.uK.value = k; this.shaft.uniforms.uT.value = t + a * 3; this.motes.sync(t + a * 0.6, k);
    let by = -1, long = 0;
    for (let s = 0; s < MAX_SEATS; s++) {
      if (r.picked[s] < 0 && r.standOn[s] === a && r.stand[s] > long) { by = s; long = r.stand[s]; }
      this.beads[s].visible = pu > 0 && r.picked[s] === a;
    }
    this.fill.visible = by >= 0 && pu > 0;
    if (by < 0) return;
    this.fill.material.color.set(TEAMS[by].light);
    this.fill.geometry.setDrawRange(0, Math.round(RING_SEG * Math.min(1, long / T(SURVIVE_TIMES.stand))) * 6);
  }

  private dress(pu: number, el: number): void {
    const key = `${pu}/${el}`;
    if (key === this.shown) return;
    this.shown = key;
    const p = perkOf(pu, el), x = this.words.getContext('2d')!;
    this.pic.material.map = picture(pu === PU.deepEl ? elementName(el) : ART[pu] ?? 'sigil'); this.pic.material.needsUpdate = true;
    const lit = rich(p.ramp[1]);
    this.glow.color.copy(lit); this.halo.material.color.copy(lit); (this.shaft.uniforms.uCol.value as THREE.Color).copy(lit); this.motes.points.material.color.set(p.ramp[1]);
    x.clearRect(0, 0, 512, 86);
    x.font = '600 52px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.lineWidth = 12; x.strokeStyle = '#1a1226'; x.fillStyle = '#fff6dc';
    x.strokeText(p.name, 256, 43); x.fillText(p.name, 256, 43);
    this.wordsTex.needsUpdate = true;
  }
}

/** Violet fire: three strands twisting round each other as they climb and thin, licks breaking off, hot where they rise from the pool. */
const PORTAL_FRAG = `
varying vec2 vUv; uniform float uT; uniform float uOpen;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float y = vUv.y, x = (vUv.x - .5) * 2.;
  x += (n(vec2(x * 2., y * 4. - uT * 1.6)) - .5) * .34 * (.3 + y);
  float a = 0.; vec3 col = vec3(0.);
  for (int i = 0; i < 3; i++) {
    float ph = float(i) * 2.094 + y * 6.5 - uT * 1.7, reach = .40 * sqrt(max(0., 1. - y)) * (.55 + .45 * smoothstep(0., .25, y));
    float at = sin(ph) * reach, near = cos(ph) * .5 + .5, wide = (.30 - .24 * y) * (.75 + .5 * n(vec2(float(i) * 7., y * 5. - uT * 2.2)));
    float d = abs(x - at) / max(wide, .001), body = 1. - smoothstep(.55, 1., d), heart = 1. - smoothstep(0., .5, d);
    float top = 1. - smoothstep(.62 + .3 * n(vec2(uT * .9 + float(i) * 5., 1.)), 1., y);
    vec3 c = mix(vec3(.13, .01, .34), vec3(.50, .10, .95), near) + heart * mix(vec3(.25, .05, .4), vec3(.75, .45, .9), near) * (1.15 - .6 * y);
    float k = body * top; col = mix(col, c, k * mix(.55, 1., near)); a = max(a, k);
  }
  float base = (1. - smoothstep(0., .16, y)) * (1. - smoothstep(.35, .8, abs(x)));
  col += base * vec3(.55, .25, .8);
  a = max(a, base * .8) * smoothstep(0., .035, y);
  gl_FragColor = vec4(col, a * uOpen);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/** The pool it burns out of: a swirl drawn in to the middle, its rim ragged, laid on the ground. */
const POOL_FRAG = `
varying vec2 vUv; uniform float uT; uniform float uOpen;
void main() {
  vec2 p = (vUv - .5) * 2.; float r = length(p), a = atan(p.y, p.x), edge = .86 + .06 * sin(a * 5. + uT * 1.3) + .04 * sin(a * 11. - uT * 2.1);
  float arms = .5 + .5 * sin(a * 3. + 7. * r + uT * 2.6), rim = smoothstep(edge - .22, edge - .06, r);
  vec3 col = mix(vec3(.10, .01, .28), vec3(.55, .14, 1.), arms * (1. - .4 * r)) + rim * vec3(.35, .2, .5);
  gl_FragColor = vec4(col, uOpen * .92 * (1. - smoothstep(edge - .08, edge, r)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const fire = (fragmentShader: string) => new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uOpen: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader,
});

class Portal {
  readonly group = new THREE.Group();
  private flame = fire(PORTAL_FRAG);
  private pool = fire(POOL_FRAG);
  private light = new THREE.MeshBasicMaterial({ color: 0x8a35ff, map: dot(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  private sparks = new Rising(SPARKS, 1.3, 4.6, 0.3, 2.6);
  private door = new THREE.Mesh(new THREE.PlaneGeometry(PORTAL_W, PORTAL_H).translate(0, PORTAL_H / 2, 0), this.flame);
  up = 0;

  constructor() {
    const flat = (r: number, y: number, m: THREE.Material) => new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2).translate(0, y, 0), m);
    this.sparks.points.material.color.set(0xb878ff); this.door.renderOrder = 1;
    this.group.add(flat(3.6, 0.05, this.light), flat(1.7, 0.07, this.pool), this.door, this.sparks.points);
  }

  sync(w: World, p: number, t: number, ground: Ground): void {
    if (w.enc.total[p]) this.group.position.copy(ground(w.enc.px[p], w.enc.py[p]));
    for (const m of [this.flame, this.pool]) { m.uniforms.uT.value = t + p * 1.7; m.uniforms.uOpen.value = Math.min(1, this.up * 2); }
    this.door.scale.set(this.up, 0.3 + 0.7 * this.up, 1);
    this.light.opacity = 0.55 * this.up; this.sparks.sync(t + p, this.up);
  }
}

export class SurviveView {
  private root = new THREE.Group();
  private altars: Altar[] = [];
  private portals: Portal[] = [];
  private last = 0;

  constructor(parent: THREE.Object3D) {
    const stone = new THREE.MeshStandardMaterial({ color: 0x8d8272, roughness: 0.9, flatShading: true }), gilt = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.35, metalness: 0.6 });
    for (let a = 0; a < N_ALTARS; a++) this.altars.push(new Altar(stone, gilt));
    for (let p = 0; p < MAX_PORTALS; p++) this.portals.push(new Portal());
    this.root.add(...this.altars.map((a) => a.group), ...this.portals.map((p) => p.group));
    parent.add(this.root);
  }

  hide(): void { this.root.visible = false; }

  sync(w: World, now: number, ground: Ground): void {
    const t = now / 1000, step = Math.min(0.1, Math.max(0, t - this.last)) / RISE;
    this.last = t;
    this.root.visible = true;
    const to = (up: number, on: boolean) => (on ? Math.min(1, up + step) : Math.max(0, up - step));
    this.altars.forEach((a, k) => {
      a.up = to(a.up, w.run!.offer[k] > 0);
      a.group.visible = a.up > 0;
      if (a.group.visible) a.sync(w, k, t, ground);
    });
    this.portals.forEach((p, k) => {
      p.up = to(p.up, w.enc.total[k] > 0 && w.enc.left[k] > 0 && w.enc.state[0] !== PHASE_ENC.over);
      p.group.visible = p.up > 0;
      if (p.group.visible) p.sync(w, k, t, ground);
    });
  }
}
