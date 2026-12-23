/**
 * Survive's own things in the world, read from w.run and w.enc: the three altars of a pick (a low round step to stand on,
 * its power-up's picture and name floating over it, a ring that fills in a wizard's colour while they stand there, and a
 * bead for each wizard who took it) and the portals the next wave comes out of. A first draft of both.
 */
import * as THREE from 'three';
import { MAX_PORTALS, MAX_SEATS, N_ALTARS, PHASE_ENC, PU, SURVIVE_TIMES, T, elementName, type World } from '@wizard-sim/sim';
import { TEAMS } from '../art/px';
import { perkOf } from '../art/perks';
import { hudUrl } from '../hud-style';

type Ground = (x: number, y: number) => THREE.Vector3;

/** u: the step's radius (the sim takes a wizard within 0.85 u) and height, and how high the picture's middle floats. */
const STEP_R = 1.15, STEP_H = 0.14, FLOAT = 3.1;
const PICTURE = 1.5, NAME_W = 4.2, NAME_H = 0.7;
/** Seconds an altar takes to rise or sink, and a portal to open or shut. */
const RISE = 0.5;
const PORTAL_W = 2.2, PORTAL_H = 3.4;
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

/** The dark where the step meets the ground, fading outward. */
function shade(): THREE.Mesh {
  const g = new THREE.RingGeometry(STEP_R, STEP_R + 0.55, RING_SEG, 1).rotateX(-Math.PI / 2).translate(0, 0.04, 0), n = g.attributes.position.count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 === 3 && i < n * 2 ? 0.5 : 0)), 4));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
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
  up = 0;

  constructor(stone: THREE.Material) {
    const step = new THREE.Mesh(new THREE.CylinderGeometry(STEP_R, STEP_R + 0.12, STEP_H, 8).translate(0, STEP_H / 2, 0), stone);
    step.receiveShadow = true;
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
    this.group.add(step, disc, this.fill, this.pic, this.name, ...this.beads);
  }

  sync(w: World, a: number, t: number, ground: Ground): void {
    const r = w.run!, pu = r.offer[a], el = r.offerEl[a];
    if (pu) this.dress(pu, el);
    this.group.position.copy(ground(r.ax[a], r.ay[a]));
    const k = this.up * this.up * (3 - 2 * this.up);
    this.group.position.y -= (1 - k) * STEP_H * 1.5;
    const bob = Math.sin(t * 1.7 + a * 2.1) * 0.1;
    this.pic.position.y = STEP_H + (FLOAT + bob) * (0.4 + 0.6 * k); this.name.position.y = this.pic.position.y - 1.35;
    this.pic.material.opacity = this.name.material.opacity = k; this.glow.opacity = 0.8 * k;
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
    this.glow.color.set(p.ramp[1]);
    x.clearRect(0, 0, 512, 86);
    x.font = '600 52px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.lineWidth = 12; x.strokeStyle = '#1a1226'; x.fillStyle = '#fff6dc';
    x.strokeText(p.name, 256, 43); x.fillText(p.name, 256, 43);
    this.wordsTex.needsUpdate = true;
  }
}

const PORTAL_FRAG = `
varying vec2 vUv; uniform float uT; uniform float uOpen;
void main() {
  vec2 p = (vUv - .5) * 2.; float r = length(p), a = atan(p.y, p.x);
  float edge = 1. + .05 * sin(a * 5. + uT * 3.1) + .04 * sin(a * 9. - uT * 4.3);
  float swirl = sin(a * 3. + 9. * r - uT * 4.) * .5 + .5, fine = sin(a * 7. - 15. * r + uT * 5.) * .5 + .5;
  float rim = smoothstep(.62, .84, r) * (1. - smoothstep(.86, .98, r * (2. - edge)));
  vec3 col = mix(vec3(.05, .0, .14), vec3(.36, .06, .75), swirl * .7 * r + fine * .2);
  col += rim * vec3(.8, .25, 1.3);
  float on = 1. - smoothstep(.88, .98, r * (2. - edge));
  gl_FragColor = vec4(col, on * uOpen);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

class Portal {
  readonly group = new THREE.Group();
  private mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uOpen: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: PORTAL_FRAG,
  });
  private pool = new THREE.MeshBasicMaterial({ color: 0x7a2be0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  private door = new THREE.Mesh(new THREE.PlaneGeometry(PORTAL_W, PORTAL_H).translate(0, PORTAL_H / 2, 0), this.mat);
  up = 0;

  constructor() { this.group.add(this.door, new THREE.Mesh(new THREE.CircleGeometry(PORTAL_W * 0.75, 32).rotateX(-Math.PI / 2).translate(0, 0.05, 0), this.pool)); }

  sync(w: World, p: number, t: number, ground: Ground): void {
    if (w.enc.total[p]) this.group.position.copy(ground(w.enc.px[p], w.enc.py[p]));
    this.mat.uniforms.uT.value = t + p * 1.7; this.mat.uniforms.uOpen.value = Math.min(1, this.up * 2);
    this.door.scale.set(this.up, 0.3 + 0.7 * this.up, 1);
    this.pool.opacity = 0.35 * this.up;
  }
}

export class SurviveView {
  private root = new THREE.Group();
  private altars: Altar[] = [];
  private portals: Portal[] = [];
  private last = 0;

  constructor(parent: THREE.Object3D) {
    const stone = new THREE.MeshStandardMaterial({ color: 0x8f806a, roughness: 0.9, flatShading: true });
    for (let a = 0; a < N_ALTARS; a++) this.altars.push(new Altar(stone));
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
