/**
 * The flooded cistern as it is drawn (sim cistern.ts): its stone (cistern-hall.ts), the water under the walkways with what runs into it, the lamps, and the gate
 * the wizards came in by. It stands for the land where the fight is, whose own ground isn't drawn there. Made once; the rest is read from the world each frame.
 * why: design/2027-01-02-a-flooded-cistern
 */
import * as THREE from 'three';
import { PLACES, challengeNow, gateSlot, type Challenge, type World } from '@wizard-sim/sim';
import { tag } from '../../census';
import { ironLantern } from '../../world/kit-lights';
import { LAMP_COLOR, MOOD_U, moodLit, moodLitAll } from '../../world/mood';
import { flame } from '../indoor-walls';
import { waterNoise } from '../lake-water';
import { Masonry } from '../lobby-hall';
import { PIPE, PIPES, WATER, cisternStuffs, layCistern, solids, walkways } from './cistern-hall';

type Ground = (x: number, y: number) => THREE.Vector3;
/** Its lamps: where (the fight's u), how high, what each hangs on, and how strongly it lights. */
export const CISTERN_LAMPS = [
  { x: -12.3, y: -8.62, up: 2.5, on: 'wall', lit: 0.9 }, { x: -2.5, y: -8.32, up: 2.55, on: 'wall', lit: 1 }, { x: 10, y: -8.32, up: 2.55, on: 'wall', lit: 1.1 },
  { x: -11.5, y: 4.5, up: 1.75, on: 'top', lit: 1 }, { x: 3.75, y: -5.5, up: 1.75, on: 'top', lit: 0.9 }, { x: 4.5, y: 9.6, up: 0.74, on: 'top', lit: 1 }, { x: 14, y: 9.6, up: 0.74, on: 'top', lit: 0 }, { x: -5.6, y: 9.6, up: 0.74, on: 'top', lit: 0 },
] as const;
/** How strong a lamp's light is in the materials (mood.ts mdGlow); how many glints and rings the water has room for; how many spots a u its picture of the shore has. */
const POWER = 7.5, GLINTS = 8, RINGS = 8, SPOTS = 8;
/** s the gate takes to sink; bars in a u; its height. */
const SINKS = 0.9, BARS = 2.4, GATE = 2.5;

const WATER_PARS = /* glsl */ `
uniform sampler2D wNoise, wShore; uniform vec4 wBox; uniform float wT; uniform vec4 wLamp[${GLINTS}]; uniform vec4 wRing[${RINGS}]; varying vec3 vAt;
vec3 wNet; float wEdge; vec3 wN;
vec3 wz(vec2 p) { return texture2D(wNoise, p / 16.0).rgb; }
// light bent together by moving water: a net of thin bright lines that wanders, each line wavering on its own
float net(vec2 p) { vec2 b = (wz(p * 0.55 + wT * vec2(0.05, 0.03)).rg - 0.5) * 2.2; float a = wz(p * 1.15 + b + wT * vec2(0.10, -0.06)).b, c = wz(p.yx * 0.95 - b * 0.8 + 5.0 + wT * vec2(-0.07, 0.08)).b; return a * (0.35 + 0.9 * c) + 0.35 * a * a * c; }
float swell(vec2 p) {
  float h = 0.6 * wz(p * 0.5 + wT * vec2(0.11, 0.07)).r + 0.4 * wz(p * 1.3 - wT * vec2(0.13, 0.17)).g;
  for (int i = 0; i < ${RINGS}; i++) { float d = distance(p, wRing[i].xy) - wRing[i].z; if (wRing[i].w > 0.0 && d > -0.3 && d < 4.0) h += wRing[i].w * 0.16 * sin(d * 7.0 - wT * 5.0) * exp(-max(d, 0.0) * 1.1); }
  return h;
}`;
const WATER_COLOR = /* glsl */ `
{
  vec2 p = vAt.xz; wEdge = texture2D(wShore, (p - wBox.xy) * wBox.zw).r * 4.0;   // u from stone
  float broad = wz(p * 0.23 + wT * 0.01).r, far = smoothstep(0.1, 2.6, wEdge + (broad - 0.5) * 1.2), n = net(p);
  wNet = vec3(0.10, 0.95, 0.78) * n * mix(0.55, 1.0, broad) * (0.55 + 0.45 * far);
  diffuseColor.rgb = mix(vec3(0.030, 0.235, 0.220), vec3(0.008, 0.105, 0.135), far) * (0.75 + 0.5 * broad);
  // the dark under the walkways' lip, and lime and froth where it laps at the stone
  float lap = wz(p * 1.9 + wT * vec2(0.05, -0.04)).g, rim = 1.0 - smoothstep(0.03, 0.16 + 0.14 * lap, wEdge);
  diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.45 * exp(-wEdge * 2.5)), vec3(0.34, 0.62, 0.55), rim * 0.5);
}`;
const WATER_NORMAL = /* glsl */ `
{ vec2 p = vAt.xz; float e = 0.07, h = swell(p); wN = normalize(vec3(-(swell(p + vec2(e, 0.0)) - h) / e * 0.34, 1.0, -(swell(p + vec2(0.0, e)) - h) / e * 0.34)); normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz); }`;
const WATER_GLOW = /* glsl */ `
{
  vec3 V = normalize(vAt - cameraPosition), R = reflect(V, wN); float lit = 0.0; vec3 glint = vec3(0.0);
  // each lamp in the water: a long broken streak toward the eye, and the net brighter round it
  for (int i = 0; i < ${GLINTS}; i++) { vec3 d = wLamp[i].xyz - vAt; float r = length(d); lit += wLamp[i].w * exp(-r * 0.22); float s = max(0.0, dot(R, d / r)); glint += wLamp[i].w * vec3(1.0, 0.50, 0.15) * (0.9 * pow(s, 90.0) + 0.16 * pow(s, 12.0)) * (1.0 - smoothstep(6.0, 15.0, r)); }
  totalEmissiveRadiance += wNet * (0.16 + 0.34 * min(lit, 1.6)) + glint + vec3(0.0, 0.020, 0.024);
}`;
/** Water that runs out of a pipe: streaks that fall, torn into drops lower down. */
const FALL = { vertex: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragment: `uniform float uT; uniform sampler2D uNoise; varying vec2 vUv;
void main() {
  float y = vUv.y - uT * 0.9, a = texture2D(uNoise, vec2(vUv.x * 0.34, y * 0.10)).g, b = texture2D(uNoise, vec2(vUv.x * 0.8 + 0.4, y * 0.22)).r, side = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
  float k = smoothstep(0.30 + 0.16 * vUv.y, 0.62, 0.55 * a + 0.45 * b) * side; vec3 c = mix(vec3(0.05, 0.42, 0.42), vec3(0.72, 1.0, 0.93), smoothstep(0.35, 0.75, b * 0.5 + a * 0.5));
  gl_FragColor = vec4(c, (0.30 * side + 0.62 * k) * smoothstep(0.0, 0.05, vUv.y)); #include <colorspace_fragment>
}`.replace('; #include', ';\n  #include') } as const;

export class CisternView {
  private readonly group = tag(new THREE.Group(), 'walls');
  private readonly time = { value: 0 };
  private readonly noise = waterNoise();
  private readonly soft = flame();
  private gate: THREE.Group | null = null; private sunk = -1;
  private halos: THREE.SpriteMaterial | null = null;
  private made = ''; private last = -1;
  private fight: Challenge | null = null; private at: readonly [number, number] = [0, 0]; private level = 0;
  private isDry: (x: number, y: number) => boolean = () => false;
  private lights: THREE.Vector4[] = [];

  constructor(private readonly parent: THREE.Object3D) { this.group.name = 'cistern'; }

  private build(f: Challenge, ground: Ground): void {
    const [px, py] = PLACES[f.place], g = ground(px, py), q = new Masonry(), mats = cisternStuffs();
    this.group.position.copy(g); this.level = g.y; this.isDry = walkways(f.water!.dry, f.water!.in).isDry;
    layCistern(q, f);
    for (const m of q.meshes(mats)) this.group.add(m);
    for (const m of Object.values(mats)) if (m instanceof THREE.MeshStandardMaterial) moodLit(m);
    const still = (m: THREE.Mesh): THREE.Mesh => { m.raycast = () => {}; this.group.add(m); return m; };
    // (the dark all round, under everything)
    const dark = still(new THREE.Mesh(new THREE.PlaneGeometry(160, 120), new THREE.MeshBasicMaterial({ color: 0x07070b, fog: false }))); dark.rotation.x = -Math.PI / 2; dark.position.y = -2.7;
    still(this.water(f, g));

    for (const x of PIPES) {
      const w = 0.62, y = f.water!.in[1], n = 10, geo = new THREE.PlaneGeometry(1, 1, 4, n), pos = geo.attributes.position, from = PIPE.up - PIPE.r + 0.16;
      // (out over the lip, and down in an arc)
      for (let k = 0; k < pos.count; k++) { const u = geo.attributes.uv.getX(k), t = 1 - geo.attributes.uv.getY(k), out = t * 0.95, s = (u - 0.5) * 2; pos.setXYZ(k, x + s * w * (1 - 0.12 * t), t < 0.2 ? from : from - (from - WATER) * Math.pow((t - 0.2) / 0.8, 1.7), y - 0.5 + out * 1.5 + (1 - s * s) * 0.14); geo.attributes.uv.setY(k, t); }
      const m = still(new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uT: this.time, uNoise: { value: this.noise } }, vertexShader: FALL.vertex, fragmentShader: FALL.fragment, transparent: true, depthWrite: false, side: THREE.DoubleSide }))); m.renderOrder = 2;
    }

    // the lamps, each with the light it throws on what it hangs by
    this.halos = new THREE.SpriteMaterial({ map: this.soft, color: 0xff9a45, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
    const glow = new THREE.MeshBasicMaterial({ map: this.soft, color: 0xff8c38, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
    for (const l of CISTERN_LAMPS) {
      const o = new THREE.Group(); o.position.set(l.x, l.up, l.y); ironLantern(o, 0); this.group.add(o);
      const h = new THREE.Sprite(this.halos); h.position.y = 0.62; h.scale.setScalar(2.3); h.renderOrder = 3; o.add(h);
      if (l.on !== 'wall') continue;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.5), mats.iron); arm.position.set(0, -0.08, -0.16); o.add(arm);
      const p = still(new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.2), glow)); p.position.set(l.x, l.up + 0.4, f.water!.in[1] + 0.03); p.renderOrder = 2;
    }

    // the gate: iron bars that sink into the floor, since over it they would hang in the picture
    const [x, y1, , y2] = f.water!.gate, n = Math.round((y2 - y1) * BARS), gate = (this.gate = new THREE.Group()), iron = new THREE.MeshStandardMaterial({ color: 0x4a4650, roughness: 0.5, metalness: 0.5, emissive: 0x4a4650, emissiveIntensity: 0.12 });
    const bar = (wide: number, high: number, deep: number, up: number, z: number): void => { const m = new THREE.Mesh(new THREE.BoxGeometry(wide, high, deep), iron); m.position.set(x, up, z); m.castShadow = true; gate.add(m); };
    for (let k = 0; k <= n; k++) bar(0.13, GATE + (k % 2 ? 0.14 : 0), 0.13, GATE / 2, y1 + 0.06 + (k / n) * (y2 - y1 - 0.12));
    for (const up of [0.5, 1.4, 2.2]) bar(0.19, 0.13, y2 - y1, up, (y1 + y2) / 2);
    this.group.add(gate);
    moodLitAll(this.group);
    this.group.traverse((o) => { o.raycast = () => {}; });
    this.lights = CISTERN_LAMPS.filter((l) => l.lit > 0).map((l) => new THREE.Vector4(g.x + l.x, g.y + l.up + 0.9, g.z + l.y + (l.on === 'wall' ? 0.5 : 0), l.lit * POWER));
  }

  /** The water's face: one sheet under all of it, which knows how far each spot is from stone. */
  private water(f: Challenge, g: THREE.Vector3): THREE.Mesh {
    const [x0, y0, x1, y1] = f.water!.in, W = Math.round((x1 - x0) * SPOTS), H = Math.round((y1 - y0) * SPOTS), px = new Uint8Array(W * H), all = solids(f), round = all.filter((b) => b[2] - b[0] < 1.6);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = x0 + (i + 0.5) / SPOTS, y = y0 + (j + 0.5) / SPOTS; let d = Math.min(x - x0, x1 - x, y - y0, y1 - y);
      for (const [a, b, c, e] of f.water!.dry) d = Math.min(d, Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - y, 0, y - e)));
      for (const b of all) d = Math.min(d, round.includes(b) ? Math.hypot(x - (b[0] + b[2]) / 2, y - (b[1] + b[3]) / 2) - 0.86 : Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3])));
      px[j * W + i] = Math.max(0, Math.min(255, (d / 4) * 255));
    }
    const shore = new THREE.DataTexture(px, W, H, THREE.RedFormat); shore.magFilter = shore.minFilter = THREE.LinearFilter; shore.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0 });
    const rings = [...round.map((b) => new THREE.Vector4(g.x + (b[0] + b[2]) / 2, g.z + (b[1] + b[3]) / 2, 0.86, 0.5)), ...PIPES.map((x) => new THREE.Vector4(g.x + x, g.z + y0 + 0.9, 0.2, 1.5))]; while (rings.length < RINGS) rings.push(new THREE.Vector4());
    const lamps = CISTERN_LAMPS.map((l) => new THREE.Vector4(g.x + l.x, g.y + l.up + 0.6, g.z + l.y, Math.max(0.6, l.lit)));
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { wNoise: { value: this.noise }, wShore: { value: shore }, wBox: { value: new THREE.Vector4(g.x + x0, g.z + y0, 1 / (x1 - x0), 1 / (y1 - y0)) }, wT: this.time, wLamp: { value: lamps }, wRing: { value: rings } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${WATER_PARS}`).replace('#include <map_fragment>', WATER_COLOR).replace('#include <normal_fragment_maps>', WATER_NORMAL).replace('#include <emissivemap_fragment>', WATER_GLOW);
    };
    m.customProgramCacheKey = () => 'cistern-water-1'; m.addEventListener('dispose', () => shore.dispose());
    const o = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0).rotateX(-Math.PI / 2), m); o.position.set((x0 + x1) / 2, WATER, (y0 + y1) / 2); o.receiveShadow = true;
    return o;
  }

  /** How high it is at a spot of the sim, where it stands: a walkway, or the water's face. Undefined where the land has it. */
  ground(x: number, y: number): number | undefined {
    const f = this.fight; if (!f) return undefined;
    const [a, b, c, d] = f.water!.in, X = x - this.at[0], Y = y - this.at[1];
    return X > a && X < c && Y > b && Y < d && !this.isDry(X, Y) ? this.level + WATER : this.level;
  }

  /** `now`: s of the world. `loadedAt`: of the land it stands on (kit-scene.ts). */
  sync(w: World, now: number, ground: Ground, loadedAt: number): void {
    const f = challengeNow(w)?.fight;
    if (!f?.water) return this.hide();
    const made = `${f.id} ${loadedAt}`;
    if (this.made !== made) { this.clear(); this.fight = null; this.build(f, ground); this.made = made; this.fight = f; this.at = PLACES[f.place]; }
    if (!this.group.parent) this.parent.add(this.group);
    const gap = now - this.last, dt = this.last < 0 || gap < -0.5 || gap > 1 ? 1e3 : Math.max(0, gap); this.last = now; this.time.value = now;
    const open = gateSlot(w, f) < 0 ? 1 : 0;
    this.sunk = this.sunk < 0 ? open : Math.max(0, Math.min(1, this.sunk + (open ? dt : -dt) / SINKS));
    this.gate!.position.y = -this.sunk * (GATE + 0.3); this.gate!.visible = this.sunk < 1;
    // (a lamp's flame is never quite still)
    this.lights.forEach((l, n) => { const k = 0.95 + 0.05 * Math.sin(now * 9 + n * 2.1) * Math.sin(now * 5.3 + n); MOOD_U.mdGlow.value[n].set(l.x, l.y, l.z, l.w * k); }); MOOD_U.mdGlows.value = this.lights.length;
    this.halos!.opacity = 0.5 + 0.05 * Math.sin(now * 7) * Math.sin(now * 4.1);
  }

  private clear(): void {
    this.group.traverse((m) => { if (m instanceof THREE.Mesh) { const own = m.parent === this.group || m.parent === this.gate; if (own) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } } });
    this.halos?.dispose(); this.group.clear(); this.gate = this.halos = null; this.sunk = -1;
  }
  hide(): void { if (!this.made) return; if (this.group.parent) MOOD_U.mdGlows.value = 0; this.group.removeFromParent(); this.clear(); this.made = ''; this.fight = null; }
  dispose(): void { this.hide(); this.noise.dispose(); this.soft.dispose(); }
}
/** The colour of the lamps' light where they are listed for another way of lighting. */
export const CISTERN_LIGHT = LAMP_COLOR;
