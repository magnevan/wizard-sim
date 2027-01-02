/**
 * The flooded cistern as it is drawn (sim cistern.ts; places.ts): its stone (cistern-hall.ts), the water under the walkways with what runs into it, the lamps,
 * and the gate the wizards came in by. why: design/2027-01-02-a-flooded-cistern
 */
import * as THREE from 'three';
import { gateSlot, type Challenge, type World } from '@wizard-sim/sim';
import { ironLantern } from '../../world/kit-lights';
import { flame } from '../indoor-walls';
import { waterNoise } from '../lake-water';
import { Masonry } from '../masonry';
import type { Place, PlaceFrame, PlaceLamp } from '../places';
import { BOAT, PIPE, PIPES, THICK, WATER, cisternStuffs, layCistern, solids, walkways } from './cistern-hall';

/** Its lamps (the fight's u), and what each hangs on or stands on. */
const LIGHT = { color: 0xffac66, strength: 8 } as const;
const LAMPS: readonly (PlaceLamp & { readonly on: 'wall' | 'top' })[] = ([
  [-12.3, -8.5, 2.5, 'wall'], [-2.5, -8.3, 2.55, 'wall'], [10, -8.3, 2.55, 'wall'], [-11.5, 4.5, 1.75, 'top'], [3.75, -5.5, 1.75, 'top'], [-5.6, 9.6, 0.74, 'top'], [4.5, 9.6, 0.74, 'top'], [14, 9.6, 0.74, 'top'],
] as const).map(([x, y, up, on]) => ({ x, y, up, on, ...LIGHT }));
/** How many glints and rings the water has room for; how many spots a u its picture of the shore has. */
const GLINTS = 8, RINGS = 8, SPOTS = 8;
/** s the gate takes to sink; bars in a u; its height. */
const SINKS = 0.9, BARS = 2.4, GATE = 2.5;

const WATER_PARS = /* glsl */ `
uniform sampler2D wNoise, wShore; uniform vec4 wBox; uniform float wT; uniform vec3 wFrom; uniform vec4 wLamp[${GLINTS}]; uniform vec4 wRing[${RINGS}]; varying vec3 vAt;
vec3 wNet; float wEdge; vec3 wN;
vec3 wz(vec2 p) { return texture2D(wNoise, p / 16.0).rgb; }
// light bent together by moving water: a net of thin bright lines that wanders, each line wavering on its own
const mat2 wA = mat2(0.80, 0.60, -0.60, 0.80), wB = mat2(0.47, -0.88, 0.88, 0.47);
float net(vec2 p) { vec2 b = (wz(p * 0.55 + wT * vec2(0.05, 0.03)).rg - 0.5) * 1.3; float a = wz(wA * p * 1.15 + b + wT * vec2(0.10, -0.06)).b, c = wz(wB * p * 0.95 - b * 0.8 + 5.0 + wT * vec2(-0.07, 0.08)).b; return a * (0.35 + 0.9 * c) + 0.35 * a * a * c; }
float swell(vec2 p) {
  float h = 0.6 * wz(wA * p * 0.5 + wT * vec2(0.11, 0.07)).r + 0.4 * wz(wB * p * 1.1 - wT * vec2(0.13, 0.17)).g;
  for (int i = 0; i < ${RINGS}; i++) { float d = distance(p, wRing[i].xy) - wRing[i].z; if (wRing[i].w > 0.0 && d > -0.3 && d < 4.0) h += wRing[i].w * 0.16 * sin(d * 7.0 - wT * 5.0) * exp(-max(d, 0.0) * 1.1); }
  return h;
}`;
const WATER_COLOR = /* glsl */ `
{
  vec2 p = vAt.xz; wEdge = texture2D(wShore, (p - wBox.xy) * wBox.zw).r * 4.0;   // u from stone
  float broad = wz(p * 0.23 + wT * 0.01).r, far = smoothstep(0.1, 2.6, wEdge + (broad - 0.5) * 1.2), n = net(p);
  wNet = vec3(0.10, 0.95, 0.70) * n * mix(0.55, 1.0, broad) * (0.55 + 0.45 * far);
  diffuseColor.rgb = mix(vec3(0.024, 0.205, 0.175), vec3(0.006, 0.088, 0.100), far) * (0.62 + 0.45 * broad);
  diffuseColor.rgb *= 0.6 + 0.4 * smoothstep(0.0, 2.6, p.x - wBox.x + 0.8 * (broad - 0.5));   // the tall wall beside it takes the light
  // the dark under the walkways' lip, and lime and froth where it laps at the stone
  float lap = wz(p * 1.9 + wT * vec2(0.05, -0.04)).g, rim = 1.0 - smoothstep(0.03, 0.16 + 0.14 * lap, wEdge);
  diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.45 * exp(-wEdge * 2.5)), vec3(0.34, 0.62, 0.55), rim * 0.28);
}`;
const WATER_NORMAL = /* glsl */ `
{ vec2 p = vAt.xz; float e = 0.07, h = swell(p); wN = normalize(vec3(-(swell(p + vec2(e, 0.0)) - h) / e * 0.2, 1.0, -(swell(p + vec2(0.0, e)) - h) / e * 0.2)); normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz); }`;
const WATER_GLOW = /* glsl */ `
{
  vec3 V = normalize(vAt + wFrom - cameraPosition), R = reflect(V, wN); float lit = 0.0; vec3 glint = vec3(0.0);
  // each lamp in the water: a long broken streak toward the eye, and the net brighter round it
  for (int i = 0; i < ${GLINTS}; i++) { vec3 d = wLamp[i].xyz - vAt; float r = length(d); lit += wLamp[i].w * exp(-r * 0.22); float s = max(0.0, dot(R, d / r)); glint += wLamp[i].w * vec3(1.0, 0.50, 0.15) * (0.55 * pow(s, 110.0) + 0.13 * pow(s, 14.0)) * (1.0 - smoothstep(6.0, 15.0, r)); }
  totalEmissiveRadiance += wNet * (0.05 + 0.15 * min(lit, 1.4)) + glint + vec3(0.0, 0.014, 0.015);
}`;
/** Water that runs out of a pipe: streaks that fall, torn into drops lower down. */
const FALL = { vertex: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragment: `uniform float uT; uniform sampler2D uNoise; varying vec2 vUv;
void main() {
  float y = vUv.y - uT * 0.9, a = texture2D(uNoise, vec2(vUv.x * 0.34, y * 0.10)).g, b = texture2D(uNoise, vec2(vUv.x * 0.8 + 0.4, y * 0.22)).r, side = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
  float k = smoothstep(0.30 + 0.16 * vUv.y, 0.62, 0.55 * a + 0.45 * b) * side; vec3 c = mix(vec3(0.05, 0.42, 0.42), vec3(0.72, 1.0, 0.93), smoothstep(0.35, 0.75, b * 0.5 + a * 0.5));
  gl_FragColor = vec4(c, (0.30 * side + 0.62 * k) * smoothstep(0.0, 0.16, vUv.y)); #include <colorspace_fragment>
}`.replace('; #include', ';\n  #include') } as const;

/** What years of damp have left on the floor: dark along the walls and round what stands on it, stains, puddles and moss, and wet stone by the water. `f`: whose walkways; 4 u of the stairs' foot lie before them. */
function wornPicture(f: Challenge): HTMLCanvasElement {
  const px = 30, [x0, y0, x1, y1] = f.water!.in, left = x0 - 4, c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = (x1 - left) * px; c.height = (y1 - y0) * px;
  let seed = 11; const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647, X = (x: number): number => (x - left) * px, Y = (y: number): number => (y - y0) * px;
  g.beginPath(); for (const [a, b, d, e] of f.water!.dry) g.rect(X(a - 0.08), Y(b - 0.08), (d - a + 0.16) * px, (e - b + 0.16) * px); g.rect(0, Y(f.water!.gate[1]), 4 * px, (f.water!.gate[3] - f.water!.gate[1]) * px); g.clip();
  const spot = (x: number, y: number, r: number, color: string, by: number, flat = 1): void => { g.save(); g.translate(X(x), Y(y)); g.rotate(rnd() * 3); g.scale(1, flat); const q = g.createRadialGradient(0, 0, 0, 0, 0, r * px); q.addColorStop(0, `rgba(${color},${by})`); q.addColorStop(0.6, `rgba(${color},${by * 0.7})`); q.addColorStop(1, `rgba(${color},0)`); g.fillStyle = q; g.fillRect(-r * px, -r * px, 2 * r * px, 2 * r * px); g.restore(); };
  const on = (): [number, number] => { const all = f.water!.dry, [a, b, d, e] = all[Math.floor(rnd() * all.length)]; return [a + rnd() * (d - a), b + rnd() * (e - b)]; };
  for (let k = 0; k < 70; k++) spot(...on(), 0.6 + 1.5 * rnd(), rnd() < 0.5 ? '24,22,34' : '40,34,30', 0.1 + 0.16 * rnd(), 0.5 + 0.4 * rnd());
  // moss and wet stone at the edges over the water
  for (const e of walkways(f.water!.dry, f.water!.in).edges) { const long = Math.hypot(e.x2 - e.x1, e.y2 - e.y1), n = Math.ceil(long * 2.2); for (let k = 0; k < n; k++) { const t = rnd(), x = e.x1 + (e.x2 - e.x1) * t, y = e.y1 + (e.y2 - e.y1) * t, green = rnd() < 0.4; spot(x, y, green ? 0.25 + 0.4 * rnd() : 0.5 + 0.5 * rnd(), green ? '58,74,34' : '20,30,38', green ? 0.5 : 0.22); } }
  // puddles
  g.filter = 'blur(2.5px)';
  for (let k = 0; k < 9; k++) { const [x, y] = on(), r = 0.5 + 0.7 * rnd(), n = 14, at = Array.from({ length: n }, (_, i) => r * (0.7 + 0.4 * rnd()) * (i % 2 ? 1 : 0.95)); g.beginPath(); for (let i = 0; i <= n; i++) { const a = (i / n) * 6.283, b = ((i + 0.5) / n) * 6.283, p = at[i % n], q = at[(i + 1) % n]; const m = (p + q) / 2; if (!i) g.moveTo(X(x) + Math.cos(a) * p * px, Y(y) + Math.sin(a) * p * 0.62 * px); g.quadraticCurveTo(X(x) + Math.cos(a) * p * px, Y(y) + Math.sin(a) * p * 0.62 * px, X(x) + Math.cos(b) * m * px, Y(y) + Math.sin(b) * m * 0.62 * px); } g.closePath(); g.fillStyle = 'rgba(14,24,36,0.38)'; g.fill(); }
  g.filter = 'none';
  // the dark along the walls
  for (const [a, b, d, e, by] of [[0, 0, 0, 1.5, 0.6], [0, y1 - y0, 0, y1 - y0 - 0.9, 0.45], [x1 - left, 0, x1 - left - 1.3, 0, 0.5]] as const) { const q = g.createLinearGradient(a * px, b * px, d * px, e * px); q.addColorStop(0, `rgba(14,10,22,${by})`); q.addColorStop(1, 'rgba(14,10,22,0)'); g.fillStyle = q; g.fillRect(0, 0, c.width, c.height); }
  return c;
}

class Cistern implements Place {
  readonly group = new THREE.Group();
  /** What light goes over stays out: the low wall at the near side, the two piers lamps stand on, and the boat. */
  readonly walls: readonly (readonly [number, number, number, number])[];
  private readonly time = { value: 0 };
  private readonly noise = waterNoise();
  private readonly soft = flame();
  /** Where the place lies in the scene: the water reckons in the fight's u. */
  private readonly from = { value: new THREE.Vector3() };
  private readonly gate = new THREE.Group(); private sunk = -1;
  private readonly halos: THREE.SpriteMaterial;
  private readonly isDry: (x: number, y: number) => boolean;

  constructor(private readonly f: Challenge) {
    const q = new Masonry(), mats = cisternStuffs(), [x0, y0, x1, y1] = f.water!.in, low = solids(f).filter((b) => b[2] - b[0] > 1.55);
    this.isDry = walkways(f.water!.dry, f.water!.in).isDry;
    this.walls = f.rocks!.filter((r) => !(r[1] === r[3] && r[1] >= y1 - 0.6) && !low.some((b) => r[0] >= b[0] && r[2] <= b[2] && r[1] >= b[1] && r[3] <= b[3]));
    layCistern(q, f);
    for (const m of q.meshes(mats)) this.group.add(m);
    const still = (m: THREE.Mesh): THREE.Mesh => { this.group.add(m); return m; };
    // (the dark all round, under everything)
    const dark = still(new THREE.Mesh(new THREE.PlaneGeometry(160, 120), new THREE.MeshBasicMaterial({ color: 0x07070b, fog: false }))); dark.rotation.x = -Math.PI / 2; dark.position.y = -2.7;
    // (and the wall's outside goes down into it)
    const shade = document.createElement('canvas'), sg = shade.getContext('2d')!, fall = sg.createLinearGradient(0, 0, 0, 64); shade.width = 4; shade.height = 64;
    fall.addColorStop(0, 'rgba(7,7,11,0)'); fall.addColorStop(0.75, 'rgba(7,7,11,1)'); fall.addColorStop(1, 'rgba(7,7,11,1)'); sg.fillStyle = fall; sg.fillRect(0, 0, 4, 64);
    const foot = still(new THREE.Mesh(new THREE.PlaneGeometry(60, 3), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shade), color: 0x000000, transparent: true, depthWrite: false, fog: false }))); foot.position.set(0, -1.15, y1 + THICK + 0.06); foot.renderOrder = 4;
    still(this.water(f));
    const worn = new THREE.CanvasTexture(wornPicture(f)); worn.colorSpace = THREE.SRGBColorSpace; worn.anisotropy = 4;
    const [wx0, wy0, wx1, wy1] = [x0 - 4, y0, x1, y1], over = still(new THREE.Mesh(new THREE.PlaneGeometry(wx1 - wx0, wy1 - wy0), new THREE.MeshBasicMaterial({ map: worn, transparent: true, depthWrite: false }))); over.rotation.x = -Math.PI / 2; over.position.set((wx0 + wx1) / 2, 0.042, (wy0 + wy1) / 2); over.renderOrder = -2;
    const pool = new THREE.MeshBasicMaterial({ map: this.soft, color: 0xff8a38, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending });

    const foam = new THREE.MeshBasicMaterial({ map: this.soft, color: 0x9fe8dc, transparent: true, opacity: 0.7, depthWrite: false });
    for (const x of PIPES) {
      const w = 0.62, y = y0, n = 20, geo = new THREE.PlaneGeometry(1, 1, 6, n), pos = geo.attributes.position, from = PIPE.up - PIPE.r + 0.16;
      // (out over the lip, and down in an arc)
      for (let k = 0; k < pos.count; k++) { const u = geo.attributes.uv.getX(k), t = 1 - geo.attributes.uv.getY(k), s = (u - 0.5) * 2, falls = Math.max(0, (t - 0.45) / 0.55); pos.setXYZ(k, x + s * w * (1 - 0.14 * t), from - (from - WATER) * Math.pow(falls, 1.7) + (1 - falls) * s * s * 0.16, y - 0.6 + Math.min(t, 0.45) * 2.3 + falls * 0.42 + (1 - s * s) * 0.12); geo.attributes.uv.setY(k, t); }
      const m = still(new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uT: this.time, uNoise: { value: this.noise } }, vertexShader: FALL.vertex, fragmentShader: FALL.fragment, transparent: true, depthWrite: false, side: THREE.DoubleSide }))); m.renderOrder = 2;
      const froth = still(new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.5), foam)); froth.rotation.x = -Math.PI / 2; froth.position.set(x, WATER + 0.03, y + 0.86); froth.renderOrder = 3;
    }

    // the lamps, each with the light it throws on what it hangs by
    this.halos = new THREE.SpriteMaterial({ map: this.soft, color: 0xff9a45, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending });
    for (const l of LAMPS) {
      const o = new THREE.Group(); o.position.set(l.x, l.up, l.y); o.userData.kit = true; ironLantern(o, 0); this.group.add(o);
      const h = new THREE.Sprite(this.halos); h.position.set(l.x, l.up + 0.62, l.y); h.scale.setScalar(2.1); h.renderOrder = 3; this.group.add(h);
      if (l.on === 'wall') {
        const p = still(new THREE.Mesh(new THREE.PlaneGeometry(5.2, 4.6), pool)); p.position.set(l.x, l.up + 0.2, y0 + 0.02); p.renderOrder = 2;
        const arm = still(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.5), mats.iron)); arm.position.set(l.x, l.up - 0.08, l.y - 0.16);
        const plate = still(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.72, 0.06), mats.iron)), strut = still(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.62), mats.iron)), back = l.y - 0.38; plate.position.set(l.x, l.up - 0.25, back); strut.position.set(l.x, l.up - 0.3, l.y - 0.16); strut.rotation.x = -0.75;
      } else if (l.y > y1) { const p = still(new THREE.Mesh(new THREE.PlaneGeometry(5.4, 3.4), pool)); p.rotation.x = -Math.PI / 2; p.position.set(l.x, 0.05, y1 - 0.6); p.renderOrder = 2; }
    }

    // the gate: iron bars that sink into the floor, since over it they would hang in the picture
    const [x, a, , b] = f.water!.gate, n = Math.round((b - a) * BARS), iron = new THREE.MeshStandardMaterial({ color: 0x5a5662, roughness: 0.5, metalness: 0.4 });
    const bar = (wide: number, high: number, deep: number, up: number, z: number): void => { const m = new THREE.Mesh(new THREE.BoxGeometry(wide, high, deep), iron); m.position.set(x, up, z); m.castShadow = true; this.gate.add(m); };
    for (let k = 0; k <= n; k++) bar(0.13, GATE + (k % 2 ? 0.14 : 0), 0.13, GATE / 2, a + 0.06 + (k / n) * (b - a - 0.12));
    for (const up of [0.5, 1.4, 2.2]) bar(0.19, 0.13, b - a, up, (a + b) / 2);
    this.group.add(this.gate);
    this.group.traverse((o) => { o.raycast = () => {}; });
  }

  /** The water's face: one sheet under all of it, which knows how far each spot is from stone. */
  private water(f: Challenge): THREE.Mesh {
    const [x0, y0, x1, y1] = f.water!.in, W = Math.round((x1 - x0) * SPOTS), H = Math.round((y1 - y0) * SPOTS), px = new Uint8Array(W * H), all = solids(f), boat = all.find((b) => BOAT.x > b[0] && BOAT.x < b[2] && BOAT.y > b[1] && BOAT.y < b[3]), round = all.filter((b) => b !== boat && b[2] - b[0] < 1.6);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = x0 + (i + 0.5) / SPOTS, y = y0 + (j + 0.5) / SPOTS; let d = Math.min(x - x0, x1 - x, y - y0, y1 - y);
      for (const [a, b, c, e] of f.water!.dry) d = Math.min(d, Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - y, 0, y - e)));
      for (const b of all) d = Math.min(d, b === boat ? (Math.hypot((x - BOAT.x) / (BOAT.wide * 0.8), (y - BOAT.y) / BOAT.long) - 1) * BOAT.wide : round.includes(b) ? Math.hypot(x - (b[0] + b[2]) / 2, y - (b[1] + b[3]) / 2) - 0.86 : Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3])));
      px[j * W + i] = Math.max(0, Math.min(255, (d / 4) * 255));
    }
    const shore = new THREE.DataTexture(px, W, H, THREE.RedFormat); shore.magFilter = shore.minFilter = THREE.LinearFilter; shore.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0 });
    const rings = [...round.map((b) => new THREE.Vector4((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0.86, 0.5)), ...PIPES.map((x) => new THREE.Vector4(x, y0 + 0.9, 0.2, 1.5))]; while (rings.length < RINGS) rings.push(new THREE.Vector4());
    const lamps = LAMPS.map((l) => new THREE.Vector4(l.x, l.up + 0.6, l.y, 1));
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { wNoise: { value: this.noise }, wShore: { value: shore }, wBox: { value: new THREE.Vector4(x0, y0, 1 / (x1 - x0), 1 / (y1 - y0)) }, wT: this.time, wFrom: this.from, wLamp: { value: lamps }, wRing: { value: rings } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform vec3 wFrom;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz - wFrom;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${WATER_PARS}`).replace('#include <map_fragment>', WATER_COLOR).replace('#include <normal_fragment_maps>', WATER_NORMAL).replace('#include <emissivemap_fragment>', WATER_GLOW);
    };
    m.customProgramCacheKey = () => 'cistern-water-3'; m.addEventListener('dispose', () => shore.dispose());
    const o = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0).rotateX(-Math.PI / 2), m); o.position.set((x0 + x1) / 2, WATER, (y0 + y1) / 2); // (no sun's shadow on it: the tall wall's would cut it along a straight line)
    return o;
  }

  lamps(): readonly PlaceLamp[] { return LAMPS; }
  shut(w: World): readonly (readonly [number, number, number, number])[] { return gateSlot(w, this.f) < 0 ? [] : [this.f.water!.gate]; }
  /** A walkway's floor, or the water's face. */
  ground(x: number, y: number): number { const [a, b, c, d] = this.f.water!.in; return x > a && x < c && y > b && y < d && !this.isDry(x, y) ? WATER : 0; }

  frame({ w, now, dt }: PlaceFrame): void {
    this.time.value = now; this.group.getWorldPosition(this.from.value);
    const open = gateSlot(w, this.f) < 0 ? 1 : 0;
    // (before the first frame, and after a jump, it stands where it is)
    this.sunk = this.sunk < 0 || !dt ? open : Math.max(0, Math.min(1, this.sunk + (open ? dt : -dt) / SINKS));
    this.gate.position.y = -this.sunk * (GATE + 0.3); this.gate.visible = this.sunk < 1;
    // (a lamp's flame is never quite still)
    this.halos.opacity = 0.38 + 0.05 * Math.sin(now * 7) * Math.sin(now * 4.1);
  }
  dispose(): void { this.noise.dispose(); this.soft.dispose(); this.halos.dispose(); }
}
export const make = (fight: Challenge): Place => new Cistern(fight);
