/**
 * The dry basin, drawn (sim basin.ts): the handcart burning against the well and its ash, the well's vessels lighting under
 * hands, the boat stranded in the mud, water running down the channel, and the basin filling. The boat, the cart and the
 * channel's water are plain stand-ins. All of it is read from w.basin, so a rollback needs nothing undone.
 *
 * The channel's water and the basin's are the kit's own (kit-water.ts), cut off past where they have come (creeping), so each
 * runs out from its source with an uneven, foaming edge; the basin's also rises.
 * why: code/2026-12-23-the-pond-is-a-rule
 */
import * as THREE from 'three';
import { BA, BASIN, BASIN_PHASE, BP, KIND, MAX_SEATS, T, basinLevel, basinPhase, basinSite, basinTicks, byWell, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { TP_TIME } from '../world/kit-render';
import { waterMesh } from '../world/kit-water';
import { model } from '../art/model-pose';
import { BUCKET_MODEL } from './bodies-track';
import { BodyBurn } from './fx/body-burn';
import { MAX } from './fx/statuses';
import { WELL_AT, vesselAt, wellMeshes } from './shield-line';

/** u the water stands over the basin's floor once it is full (up to the dark line on its steps: kit-render.ts WATERLINE), and as the first of it creeps in. */
const FULL = 1.05, FIRST = 0.16;
/** u the sheet's outline is from the basin's middle: under the steps, which cover its edge. */
const SHEET = 16.9;
/** The well's lamp and vessels, and how many vessels stand round it; how high its stone foot stands, u. */
const LIGHT = 0x3fa9ff, VESSELS = 8;
/** The cart's fire: u along it, u up, u tall, u in radius. */
const FIRES = [[0.6, 0.6, 1, 0.6], [-0.6, 0.6, 0.8, 0.55], [0, 0.9, 1.3, 0.55]] as const;
/** The channel from the chain house to the spout, counted from the well. */
const CHANNEL = [[5, -4], [-4, -4], [-8, 0]] as const;
/** How wide its water is to each side, how deep, and how long the way is, u. */
const BED = 0.65, DEEP = 0.22, LONG = 14;
/** s the cart takes to burn down once the well is steady. */
const DIES = 2.2;
/** u from the basin's middle within which it is drawn. */
const NEAR = 70;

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
  g.add(shell, rim, box(wood, 0.35, 0.07, 1.85, 0.5, -0.2, 0), box(wood, 0.35, 0.07, 1.7, -0.9, -0.2, 0), box(wood, 3, 0.16, 0.12, 0, -0.95, 0));
  g.add(box(wood, 3.4, 0.06, 1.3, 0, -0.45, 0));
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
  private core = new THREE.MeshBasicMaterial({ color: LIGHT });
  private vessels: THREE.MeshBasicMaterial[] = [];
  private gas = { uP: { value: vec4s() }, uS: { value: vec4s() }, uS2: { value: vec4s() }, uClock: { value: 0 } };
  private burn = new BodyBurn(MAX, this.gas);
  private sheet: Creep | null = null;
  private run: Creep | null = null;

  constructor(parent: THREE.Object3D, fx: THREE.Object3D) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(WELL_AT.lampR, 16, 12), this.core), bead = new THREE.SphereGeometry(WELL_AT.lightR, 10, 8);
    lamp.position.y = WELL_AT.lamp;
    this.well.add(...wellMeshes(VESSELS, 1.9), lamp);
    for (let n = 0; n < VESSELS; n++) {
      const m = new THREE.Mesh(bead, new THREE.MeshBasicMaterial()), [x, z] = vesselAt(n, VESSELS);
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
    let near = false;
    for (let s = 0; s < MAX_SEATS; s++) near ||= b.kind[s] === KIND.wizard && Math.hypot(b.x[s] - o.mid[0], b.y[s] - o.mid[1]) < NEAR;
    this.group.visible = near;
    this.burn.count = 0;
    if (!near) return;
    for (const slug of BUCKET_MODEL) model(slug);   // (asked for before they are in the picture)
    // the water rights the boat and lifts it
    const hull = this.boat.children[0], full = ease(basinLevel(w)), floats = ease(full * 1.6 - 0.6);
    this.boat.position.copy(ground(...byWell(w, BASIN.boat)));
    hull.rotation.x = LIES * (1 - floats) + 0.04 * floats * Math.sin(t * 1.1);
    hull.position.y = 0.62 + (FULL + 0.95 - DRAFT - 0.62) * floats + 0.03 * floats * Math.sin(t * 1.5);
    this.well.position.copy(ground(...o.well));
    this.fire(w, t, ground);
    const steady = p > BASIN_PHASE.well, hands = Math.min(1, st[BA.hands] / T(BASIN.hands));
    this.core.color.setHex(LIGHT).multiplyScalar(steady ? 1.35 : 0.06);
    this.vessels.forEach((m, n) => m.color.setHex(LIGHT).multiplyScalar(steady ? 1.15 : 0.1 + 1.05 * Math.max(0, Math.min(1, hands * VESSELS - n))));
    this.water(w, ground);
  }

  /** The cart alight, and what is left of it: before anybody comes it stands there burning already. */
  private fire(w: World, t: number, ground: Ground): void {
    const [cx, cy] = byWell(w, BASIN.cart), p = basinPhase(w), at = ground(cx, cy);
    const left = p <= BASIN_PHASE.well ? 1 : p === BASIN_PHASE.calm ? 1 - ease(basinTicks(w) / T(DIES)) : 0;
    this.cart.position.copy(at);
    this.cart.scale.y = 0.18 + 0.82 * left;
    this.wood.color.setRGB(0.05 + 0.1 * left, 0.045 + 0.05 * left, 0.04 + 0.02 * left);
    this.wood.emissiveIntensity = 0.12 * left;
    if (left <= 0.02) return;
    const { uP, uS, uS2, uClock } = this.gas;
    uClock.value = t;
    FIRES.forEach(([x, y, h, r], n) => {
      uP.value[n].set(cx + x, at.y + y * this.cart.scale.y, cy, h * (0.3 + 0.7 * left));
      uS.value[n].set(Math.max(0.1, left), 0, 0, 0);
      uS2.value[n].set(0, r, n * 2.7 + 11, 0);
    });
    this.burn.count = FIRES.length;
  }

  /** The channel's water and the basin's, each made the first time it runs. */
  private water(w: World, ground: Ground): void {
    const o = basinSite(w.def)!, p = basinPhase(w), front = w.basin!.at[BP.front], runs = p >= BASIN_PHASE.lesson;
    if (runs && !this.sheet) {
      const m = ground(...o.mid), s = ground(...o.spout), at = CHANNEL.map(([x, y]) => ground(o.well[0] + x, o.well[1] + y));
      const ring = Array.from({ length: 64 }, (_, i): [number, number] => { const a = (i / 64) * Math.PI * 2; return [m.x + Math.cos(a) * SHEET, m.z + Math.sin(a) * SHEET]; });
      this.sheet = creeping(waterMesh([ring], 0, [1e4, 1e4], TP_TIME), s, m.y);
      this.run = creeping(waterMesh([ribbon(at.map((q): Pt => [q.x, q.z]), BED)], 0, [1e4, 1e4], TP_TIME, 8, undefined, [-1, 0.2]), at[0], Math.min(...at.map((q) => q.y)) + DEEP);
      this.group.add(this.sheet.group, this.run.group);
    }
    if (!this.sheet || !this.run) return;
    this.sheet.group.visible = front > 0;
    this.sheet.front.value = front;
    this.sheet.group.position.y = this.sheet.y + FIRST + (FULL - FIRST) * ease(basinLevel(w));
    this.run.group.visible = runs;
    this.run.front.value = p === BASIN_PHASE.lesson ? (LONG * basinTicks(w)) / T(BASIN.channel) : 3 * LONG;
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
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float bnFront;\nuniform vec2 bnFrom;')
      .replace('diffuseColor.rgb = c;', `
        float bnD = bnFront * (0.86 + 0.28 * valueNoise(normalize(vWPos.xz - bnFrom + 1e-4) * 2.6 + 7.0)) + 0.5 * valueNoise(vWPos.xz * 1.7 + t * 0.25) - distance(vWPos.xz, bnFrom);
        if (bnD < 0.0) discard;
        c = mix(c, wFoamC, 0.85 * (1.0 - smoothstep(0.1, 0.45, bnD - 0.35 * valueNoise(vWPos.xz * 5.0 - t * 0.4))));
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
