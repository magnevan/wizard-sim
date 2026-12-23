/**
 * The dry basin, drawn (sim basin.ts): the handcart burning against the well and its ash, the well's vessels lighting under
 * hands, the boat stranded in the mud, water running down the channel and out of the spout, and the basin filling. The boat and
 * the cart are plain stand-ins. All of it is read from w.basin, so a rollback needs nothing undone.
 *
 * The channel's water and the basin's are the kit's own (kit-water.ts), cut off past where they have come (creeping), so each
 * runs out from its source with an uneven, foaming edge; the basin's also rises.
 * why: code/2026-12-23-the-pond-is-a-rule
 */
import * as THREE from 'three';
import { BA, BASIN, BASIN_PHASE, BP, KIND, MAX_SEATS, SURF, T, basinLevel, basinPhase, basinSite, basinTicks, byWell, surfAt, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { TP_TIME } from '../world/kit-render';
import { waterMesh } from '../world/kit-water';
import { model } from '../art/model-pose';
import { BUCKET_MODEL } from './bodies-track';
import { BodyBurn } from './fx/body-burn';
import { TRAIL } from './flame';
import { MAX } from './fx/statuses';
import { WELL_AT, vesselAt, wellMeshes } from './shield-line';

/** u the water stands over the basin's floor once it is full (up to the dark line on its steps: kit-render.ts WATERLINE), and as the first of it creeps in. */
const FULL = 1.05, FIRST = 0.16;
/** u the sheet's outline is from the basin's middle: under the steps, which cover its edge. */
const SHEET = 16.9;
/** The well's lamp and vessels, and how many vessels stand round it; how high its stone foot stands, u. */
const LIGHT = 0x0f6cff, DEAD = 0x6d7075, VESSELS = 8;
/** Its light on the stone round it: u out over the floor of its ring, and u up the wall. */
const GLOW = 2.2, GLOW_UP = 1;
/** The cart's fire: u along it, u up, u tall, u in radius. */
const FIRES = [[0.6, 0.6, 1, 0.6], [-0.6, 0.6, 0.8, 0.55], [0, 0.9, 1.3, 0.55]] as const;
/** The channel from the chain house to the spout, counted from the well. */
const CHANNEL = [[8, -4], [-4, -4], [-8, 0]] as const;
/** How wide its water is to each side (past its banks, which cover the rest), how deep, and how long the way is, u. */
const BED = 2.6, DEEP = 0.2, LONG = 17;
/** The stream out of the spout: u up it starts, u/s out and u/s² down (as steep as reads well), u thick. It clears the steps. */
const POUR = { up: 0.75, out: 5.2, fall: 6, r: 0.25 };
/** s the cart takes to burn down once the well is steady. */
const DIES = 2.2;
/** u from the basin's middle to the nearest wizard within which it is drawn, and from one of the small fires, which lead a good way off. */
const NEAR = 70, FIRE_NEAR = 45;

const vec4s = (): THREE.Vector4[] => Array.from({ length: MAX }, () => new THREE.Vector4());
const ease = (k: number): number => { const e = Math.max(0, Math.min(1, k)); return e * e * (3 - 2 * e); };
type Ground = (x: number, y: number) => THREE.Vector3;

function box(m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, turn = 0): THREE.Mesh {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z); b.rotation.z = turn;
  b.castShadow = b.receiveShadow = true;
  return b;
}

/** A two-wheeled handcart with buckets, its shafts along +x, standing on 0. */
function handcart(wood: THREE.Material): THREE.Group {
  const g = new THREE.Group(), wheel = new THREE.TorusGeometry(0.42, 0.07, 6, 14), pail = new THREE.CylinderGeometry(0.24, 0.18, 0.4, 10);
  g.add(box(wood, 1.8, 0.1, 1.1, 0, 0.6, 0), box(wood, 1.8, 0.35, 0.08, 0, 0.8, 0.52), box(wood, 1.8, 0.35, 0.08, 0, 0.8, -0.52));
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(wheel, wood); w.position.set(-0.2, 0.44, s * 0.66); w.castShadow = true;
    w.add(box(wood, 0.8, 0.07, 0.05, 0, 0, 0, 0.5), box(wood, 0.8, 0.07, 0.05, 0, 0, 0, 0.5 + Math.PI / 2));
    g.add(w, box(wood, 1.3, 0.08, 0.08, 1.4, 0.45, s * 0.4, -0.25));
  }
  for (const [x, z] of [[-0.5, 0.2], [0.1, -0.2], [0.5, 0.25]]) { const p = new THREE.Mesh(pail, wood); p.position.set(x, 0.85, z); p.castShadow = true; g.add(p); }
  return g;
}

/** A small rowing boat lying over on its side in the mud, its bow along +x. */
function boat(): THREE.Group {
  const wood = new THREE.MeshStandardMaterial({ color: 0xa88458, roughness: 0.95, side: THREE.DoubleSide });
  // half an egg, hollow, pinched at both ends
  const hull = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const shell = new THREE.Mesh(hull.scale(2.4, 0.95, 1), wood), rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 6, 28).rotateX(Math.PI / 2).scale(2.4, 1, 1), wood);
  shell.castShadow = shell.receiveShadow = rim.castShadow = true;
  const g = new THREE.Group();
  g.add(shell, rim, box(wood, 0.35, 0.07, 1.74, 0.5, -0.1, 0), box(wood, 0.35, 0.07, 1.6, -0.9, -0.1, 0));
  // its floor boards, over the water it floats in, and its keel along the hull's curve
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(0.93, 0.9, 0.05, 28).scale(2.4, 1, 1), new THREE.MeshStandardMaterial({ color: 0x7d5f3c, roughness: 0.95 })); floor.position.y = -0.27; floor.receiveShadow = true;
  const keel = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 24, Math.PI).rotateZ(Math.PI).scale(2.42, 0.98, 1), wood);
  g.add(floor, keel);
  const out = new THREE.Group();
  out.add(g);
  return out;
}
/** Which way the boat lies in the mud (its bottom to the camera) and how deep it floats, u. */
const LIES = -1.1, DRAFT = 0.42;

export class BasinView {
  private group = tag(new THREE.Group(), 'bodies');
  private wood = new THREE.MeshStandardMaterial({ color: 0x8a6440, roughness: 0.95, emissive: 0xff5a10, emissiveIntensity: 0 });
  private cart = handcart(this.wood);
  private boat = boat();
  private well = new THREE.Group();
  private core = glass();
  private vessels: THREE.MeshStandardMaterial[] = [];
  private glow = glowing();
  private pour: Pour | null = null;
  private gas = { uP: { value: vec4s() }, uS: { value: vec4s() }, uS2: { value: vec4s() }, uClock: { value: 0 } };
  private burn = new BodyBurn(MAX, this.gas);
  private sheet: Creep | null = null;
  private run: Creep | null = null;

  constructor(parent: THREE.Object3D, fx: THREE.Object3D) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(WELL_AT.lampR, 16, 12), this.core), bead = new THREE.SphereGeometry(WELL_AT.lightR, 10, 8);
    lamp.position.y = WELL_AT.lamp;
    this.well.add(...wellMeshes(VESSELS, 1.9), lamp, this.glow);
    for (let n = 0; n < VESSELS; n++) {
      const m = new THREE.Mesh(bead, glass()), [x, z] = vesselAt(n, VESSELS);
      m.position.set(x, WELL_AT.light, z);
      this.vessels.push(m.material);
      this.well.add(m);
    }
    this.well.rotation.y = Math.PI / 2;   // its own channel to the north, where the chain house's runs
    this.cart.rotation.y = -0.6;
    this.boat.rotation.y = 0.5;
    this.group.add(this.cart, this.boat, this.well);
    parent.add(this.group);
    fx.add(this.burn.mesh);
  }

  hide(): void { this.group.visible = false; this.burn.count = 0; }

  sync(w: World, now: number, ground: Ground): void {
    const o = basinSite(w.def)!, b = w.bodies, t = now / 1000, st = w.basin!.state, p = basinPhase(w);
    const within = (x: number, y: number, d: number): boolean => { for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && Math.hypot(b.x[s] - x, b.y[s] - y) < d) return true; return false; };
    const near = within(o.mid[0], o.mid[1], NEAR);
    this.water(w, ground);
    this.group.visible = near;
    this.fire(w, t, ground, near, (x, y) => within(x, y, FIRE_NEAR));
    if (!near) return;
    for (const slug of BUCKET_MODEL) model(slug);   // (asked for before they are in the picture)
    // the water rights the boat and lifts it
    const hull = this.boat.children[0], full = ease(basinLevel(w)), floats = ease(full * 1.6 - 0.6);
    this.boat.position.copy(ground(...byWell(w, BASIN.boat)));
    hull.rotation.x = LIES * (1 - floats) + 0.04 * floats * Math.sin(t * 1.1);
    hull.position.y = 0.62 + (FULL + 0.95 - DRAFT - 0.62) * floats + 0.03 * floats * Math.sin(t * 1.5);
    this.well.position.copy(ground(...o.well));
    const steady = p > BASIN_PHASE.well, hands = Math.min(1, st[BA.hands] / T(BASIN.hands));
    const lit = (m: THREE.MeshStandardMaterial, k: number) => { m.emissiveIntensity = 1.1 * k; m.color.setHex(DEAD).multiplyScalar(1 - 0.9 * k); };
    lit(this.core, steady ? 1 : 0);
    this.vessels.forEach((m, n) => lit(m, steady ? 1 : Math.max(0, Math.min(1, hands * VESSELS - n))));
    const k = steady ? 1 : 0.5 * hands;
    this.glow.visible = k > 0;
    for (const m of this.glow.children) ((m as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uK.value = k * (0.92 + 0.08 * Math.sin(t * 1.7));
  }

  /** The cart alight, and what is left of it: before anybody comes it stands there burning already. */
  private fire(w: World, t: number, ground: Ground, near: boolean, seen: (x: number, y: number) => boolean): void {
    const [cx, cy] = byWell(w, BASIN.cart), p = basinPhase(w), at = ground(cx, cy);
    const left = p <= BASIN_PHASE.well ? 1 : p === BASIN_PHASE.calm ? 1 - ease(basinTicks(w) / T(DIES)) : 0;
    this.cart.position.copy(at);
    this.cart.scale.y = 0.62 + 0.38 * left;   // (burnt through, it sags and stays there)
    this.wood.color.setRGB(0.05 + 0.1 * left, 0.045 + 0.05 * left, 0.04 + 0.02 * left);
    this.wood.emissiveIntensity = 0.12 * left;
    const { uP, uS, uS2, uClock } = this.gas, st = w.basin!.state;
    uClock.value = t;
    let count = 0;
    // the small fires that lead there, and the ones the last cinder dropped
    const small = (x: number, y: number, seed: number) => {
      if (!seen(x, y)) return;
      const up = ground(x, y).y;
      for (const [dx, dy, h, r] of TRAIL) {
        if (count === MAX) return;
        const n = count++;
        uP.value[n].set(x + dx, up + 0.15, y + dy, h);
        uS.value[n].set(1, 0, 0, 0);
        uS2.value[n].set(0, r, seed * 3.1 + 40 + n * 2.7, 0);
      }
    };
    if (p === BASIN_PHASE.well) BASIN.fires.forEach((f, n) => { const [x, y] = byWell(w, f); if (surfAt(w, x, y) === SURF.fire) small(x, y, n); });
    for (let n = 0; n < st[BA.drops]; n++) if (st[BA.lit] & (1 << n)) small(w.basin!.at[BP.drops + 2 * n], w.basin!.at[BP.drops + 2 * n + 1], n + 5);
    if (near && left > 0.02) FIRES.forEach(([x, y, h, r], k) => {
      const n = count++;
      uP.value[n].set(cx + x, at.y + y * this.cart.scale.y, cy, h * (0.3 + 0.7 * left));
      uS.value[n].set(Math.max(0.1, left), 0, 0, 0);
      uS2.value[n].set(0, r, k * 2.7 + 11, 0);
    });
    this.burn.count = count;
  }

  /** The channel's water, the stream and the basin's: made with the room, unseen, so their shaders are ready by the time they run. */
  private water(w: World, ground: Ground): void {
    const o = basinSite(w.def)!, p = basinPhase(w), front = w.basin!.at[BP.front], runs = p >= BASIN_PHASE.lesson;
    if (!this.sheet) {
      const m = ground(...o.mid), s = ground(...o.spout), at = CHANNEL.map(([x, y]) => ground(o.well[0] + x, o.well[1] + y));
      const ring = Array.from({ length: 64 }, (_, i): [number, number] => { const a = (i / 64) * Math.PI * 2; return [m.x + Math.cos(a) * SHEET, m.z + Math.sin(a) * SHEET]; });
      this.sheet = creeping(waterMesh([ring], 0, [1e4, 1e4], TP_TIME), ground(...o.lands), m.y);
      this.run = creeping(waterMesh([ribbon(at.map((q): Pt => [q.x, q.z]), BED)], 0, [1e4, 1e4], TP_TIME, 8, undefined, [-1, 0.2]), at[0], Math.min(...at.map((q) => q.y)) + DEEP);
      this.pour = new Pour(s, m);
      this.group.add(this.sheet.group, this.run.group, this.pour.group);
    }
    if (!this.sheet || !this.run || !this.pour) return;
    this.sheet.group.visible = front > 0;
    this.sheet.front.value = front;
    this.sheet.group.position.y = this.sheet.y + FIRST + (FULL - FIRST) * ease(basinLevel(w));
    this.pour.sync(front > 0, front > 0 ? this.sheet.group.position.y : this.sheet.y);
    this.run.group.visible = runs;
    this.run.front.value = p === BASIN_PHASE.lesson ? (LONG * basinTicks(w)) / T(BASIN.channel) : 3 * LONG;
  }
}

/** A vessel's glass: dull with no light in it, or glowing. */
const glass = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: DEAD, roughness: 0.35, emissive: LIGHT, emissiveIntensity: 0 });

/** The steady well's light on the stone about it: a soft disc over its floor and a band up the inside of the wall. */
function glowing(): THREE.Group {
  const mat = (fade: string) => new THREE.ShaderMaterial({
    uniforms: { uK: { value: 0 }, uC: { value: new THREE.Color(LIGHT) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uK; uniform vec3 uC; varying vec2 vUv; void main() { float a = ${fade}; gl_FragColor = vec4(uC * a * a * uK, 1.0); }`,
  });
  const g = new THREE.Group(), floor = new THREE.Mesh(new THREE.CircleGeometry(GLOW, 32).rotateX(-Math.PI / 2), mat('0.62 * smoothstep(0.5, 0.0, length(vUv - 0.5))'));
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(GLOW * 0.86, GLOW * 0.86, GLOW_UP, 32, 1, true), mat('0.5 * (1.0 - vUv.y)'));
  floor.position.y = 0.34; wall.position.y = 0.34 + GLOW_UP / 2;
  g.add(floor, wall);
  return g;
}

/** The stream that falls from the spout to the water under it, with foam where it lands. */
class Pour {
  readonly group = new THREE.Group();
  private low = { value: 0 };
  private foam: THREE.Mesh;
  private readonly out: THREE.Vector2;
  private readonly top: number;

  constructor(private from: THREE.Vector3, mid: THREE.Vector3) {
    this.out = new THREE.Vector2(mid.x - from.x, mid.z - from.z).normalize();
    this.top = from.y + POUR.up;
    const arc = Array.from({ length: 14 }, (_, k) => { const t = (k / 13) * 0.9; return new THREE.Vector3(from.x + this.out.x * POUR.out * t, this.top - 0.5 * POUR.fall * t * t, from.z + this.out.y * POUR.out * t); });
    const uniforms = { uT: TP_TIME, uLow: this.low };
    const vertexShader = 'varying vec2 vUv; varying vec3 vW; varying vec3 vN; void main() { vUv = uv; vN = normalize(normalMatrix * normal); vec4 p = modelMatrix * vec4(position, 1.0); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }';
    const noise = 'float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }';
    const stream = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc), 26, POUR.r, 10), new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: `
      uniform float uT, uLow; varying vec2 vUv; varying vec3 vW, vN; ${noise}
      void main() {
        if (vW.y < uLow) discard;
        float s = n2(vec2(vUv.y * 9.0, vUv.x * 5.0 - uT * 3.4)) * 0.65 + n2(vec2(vUv.y * 17.0, vUv.x * 11.0 - uT * 5.0)) * 0.35;
        float white = smoothstep(0.42, 0.72, s + 0.35 * smoothstep(0.45, 0.0, vW.y - uLow));
        vec3 c = mix(vec3(0.02, 0.42, 0.5), vec3(0.12, 0.66, 0.68), 0.5 + 0.5 * vN.y);
        gl_FragColor = vec4(mix(c, vec3(0.86, 0.95, 0.93), white), 1.0);
      }` }));
    this.foam = new THREE.Mesh(new THREE.CircleGeometry(1.6, 32).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms, vertexShader, transparent: true, depthWrite: false, fragmentShader: `
      uniform float uT; varying vec2 vUv; varying vec3 vW, vN; ${noise}
      void main() {
        vec2 q = vUv - 0.5; float d = length(q) * 2.0, a = atan(q.y, q.x);
        float s = mod(uT, 200.0); vec2 w = q / max(d, 0.08);   // (noise drifting outward, with no seam round the back)
        float puff = n2(w * 5.0 + vec2(d * 4.0 - s * 1.6, 3.0)) * 0.55 + n2(w * 9.0 + vec2(7.0, d * 8.0 - s * 2.4)) * 0.45;
        float core = smoothstep(0.55, 0.1, d + 0.6 * (puff - 0.5)), lace = smoothstep(0.5, 0.8, puff) * smoothstep(1.0, 0.5, d);
        gl_FragColor = vec4(vec3(0.86, 0.95, 0.93), min(0.92, core + 0.6 * lace));
      }` }));
    this.foam.renderOrder = 3;
    this.group.add(stream, this.foam);
  }

  /** `low`: the height of the water it lands in. */
  sync(on: boolean, low: number): void {
    this.group.visible = on;
    this.low.value = low;
    const u = POUR.out * Math.sqrt((2 * Math.max(0.05, this.top - low)) / POUR.fall);
    this.foam.position.set(this.from.x + this.out.x * u, low + 0.12, this.from.z + this.out.y * u);
  }
}

type Pt = [number, number];
/** Water that has come `front` u from its source so far; `y` is its bed's height. */
interface Creep { group: THREE.Object3D; front: { value: number }; y: number }

/** Cuts the water of `body` off past `front` u from `from`: tongues of it run ahead, with foam along the edge. */
function creeping(body: THREE.Object3D, from: THREE.Vector3, y: number): Creep {
  const front = { value: 0 }, mat = (body.children[0] as THREE.Mesh).material as THREE.Material, made = mat.onBeforeCompile.bind(mat), key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    made(sh, r);
    Object.assign(sh.uniforms, { bnFront: front, bnFrom: { value: new THREE.Vector2(from.x, from.z) } });
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float bnFront;\nuniform vec2 bnFrom;\nfloat bnWet = 0.0;')
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n        if (bnWet > 0.0) diffuseColor.a = 0.5 * bnWet;')
      .replace('diffuseColor.rgb = c;', `
        float bnD = bnFront * (0.86 + 0.28 * valueNoise(normalize(vWPos.xz - bnFrom + 1e-4) * 2.6 + 7.0)) + 0.5 * valueNoise(vWPos.xz * 1.7 + t * 0.25) - distance(vWPos.xz, bnFrom);
        if (bnD < -0.7) discard;
        float bnLace = valueNoise(vWPos.xz * 5.0 - t * 0.4);
        c = mix(c, wFoamC, 0.85 * (1.0 - smoothstep(0.05, 0.6, bnD - 0.5 * bnLace)) * mix(0.6, 1.0, bnLace));
        if (bnD < 0.0) { bnWet = 1.0 + bnD / 0.7; c = vec3(0.05, 0.035, 0.03); }   // the mud it has just wetted
        diffuseColor.rgb = c;`);
  };
  mat.customProgramCacheKey = () => `${key()}|creeps`;
  body.position.y = y;
  return { group: body, front, y };
}

/** The outline of a strip `half` u to each side of the line through `at`, square at both ends. */
function ribbon(at: readonly Pt[], half: number): Pt[] {
  const side = (e: number): Pt[] => at.map(([x, y], n) => {
    const [ax, ay] = at[Math.max(0, n - 1)], [bx, by] = at[Math.min(at.length - 1, n + 1)], l = Math.hypot(bx - ax, by - ay);
    return [x - (e * half * (by - ay)) / l, y + (e * half * (bx - ax)) / l];
  });
  return [...side(1), ...side(-1).reverse()];
}
