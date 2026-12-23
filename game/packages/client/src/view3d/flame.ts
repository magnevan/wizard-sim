/**
 * The ward line's fight, drawn (sim flame.ts): the well under the first pylon, the log cart that sinks and chars
 * as it burns, tongues of flame while it is alight (lower while it is stamped on), a bar over it for how much has burned,
 * and a volley: the stretch it will land on tinted from the shout (each archer's share of it), the ground each pane
 * shelters marked safe, then its arrows, which stop at the glass, or burst on a pane right in front of the archers. The ditch gets a dark floor, so it reads as one. All of it is read from w.flame, so a
 * rollback needs nothing undone. The pylons and the ditch are the scene's.
 * In the opening (the same fight at its dark pylon) the ditch is the map's gully, and the cart rolls onto the road as the glass comes.
 */
import * as THREE from 'three';
import { modelLoader } from '../world/gltf';
import { CART, FLAME, FLAME_PHASE, cartComing, flameOn, guardSits, hauling, KIND, type FlameSite, flameSite, FTAG, FS, FW, MAX_WALLS, T, WALL, archerShare, arrowsOf, muzzled, shelter, stamping, trailFires, warnTicks, type World } from '@wizard-sim/sim';
import { arrowGeometry } from './fx/arrows';
import { BodyBurn } from './fx/body-burn';
import { model } from '../art/model-pose';
import { FLAME_MODELS } from './bodies-track';
import type { BodyFx } from './fx/infusion';
import { stoneMaterial } from './fx/rock-mesh';
import { MAX } from './fx/statuses';
import { glassTry } from './glass-try';
import { canvasTex } from '../world/kit-lights';
import { vesselAt, wellMeshes, WELL_AT } from './shield-line';

const BAR = 5;
/** Arrows drawn in a rank, how fast they fall (u a tick), how far they come from the north for each u they fall and at most from either side, and ticks they stay in the ground. */
const PER_RANK = 40, FALL = 0.45, LEAN = 1.1, SLANT = 0.5, STUCK = 40;
const UP = new THREE.Vector3(0, 1, 0);
/** u south of the line the tint and the arrows reach: the whole stretch. */
const DEPTH = 18;
const WOOD = new THREE.Color(0xffffff), CHAR = new THREE.Color(0x2c2623);
/** The ditch's two lengths, x from and to, either side of the causeway, and how far its floor lies below the lawn, u. */
const DITCH = [[-42, -34], [-22, 42]] as const, DITCH_DEEP = 3.2;
/** The ropes on the pylon: at most this many, how far out and how high on its lying arm they are tied, and how high a goblin holds them, u. */
const ROPES = 4, TIED = [2.5, 0.75] as const, HANDS = 1;
/** The well's lamp and vessels, lit; and how many vessels stand round it. */
const LAMP = 0xfff2d8, VESSELS = 6;
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

/** The cart's fire, by tongue in the order they catch: u along the cart from its middle, u up, u tall, u in radius. */
const FIRES = [[1.2, 1.9, 1.9, 0.8], [-0.4, 2.3, 2.3, 0.9], [2.6, 1.1, 1.5, 0.7], [-1.9, 2.3, 2, 0.8], [0.6, 0.6, 1.5, 0.8], [-3, 1.2, 1.8, 0.7]] as const;
/** How high on the logs a goblin stands to stamp, u; how far out from the line it starts to climb; how high it hops, and how often a second. */
const ON_LOGS = 2.1, CLIMB = 1.6, HOP = 0.55, HOPS = 2.2;
/** u the wreck falls away from the line, over which last share of the burning. */
const FALLS = 3.1, COLLAPSE = 0.15;
/** u south of the line somebody beside the cart is drawn, at least. */
const BESIDE = 1.9;
/** The guard sitting hurt, his sword out of his hand, held in his clip of getting up: s into it that he sits and that he is on one knee (live-pose.ts RISE takes over there), s it takes him to go down, and how far (clip s) and how often a second he breathes. */
const SIT = { at: 0.29, knee: 0.8, down: 0.9, sway: 0.02, breaths: 0.35 };
/** Arrows in the warning volley. */
const WARNING = 26;
const vec4s = (): THREE.Vector4[] => Array.from({ length: MAX }, () => new THREE.Vector4());

/** A patch's opacity over it: fading out toward its west and east side and its two ends, over that share of its size. */
function softEdges(west: number, east: number, ends: number): THREE.DataTexture {
  const n = 32, px = new Uint8Array(n * n * 4), ease = (k: number, by: number): number => { const e = by ? Math.min(1, k / by) : 1; return e * e * (3 - 2 * e); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) px.fill(Math.round(255 * ease((i + 0.5) / n, west) * ease(1 - (i + 0.5) / n, east) * ease((j + 0.5) / n, ends) * ease(1 - (j + 0.5) / n, ends)), (j * n + i) * 4, (j * n + i) * 4 + 4);
  const t = new THREE.DataTexture(px, n, n);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** The goblins' log cart (10 u long, standing on 0), fetched once and tried again until it comes. */
const URLS = import.meta.glob<string>('../../../../content/assets/ward/log-cart.glb', { eager: true, query: '?url', import: 'default' });
type CartMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
let cartModel: Promise<CartMesh> | null = null;
function loadCart(use: (m: CartMesh) => void): void {
  const get = (): Promise<CartMesh> => modelLoader().loadAsync(Object.values(URLS)[0]).then((g) => g.scene.getObjectByName('log-cart') as CartMesh)
    .catch((e) => { console.warn('the log cart has no model yet', e); return new Promise((r) => setTimeout(r, 5000)).then(get); });
  void (cartModel ??= get()).then(use);
}

/** How much of the cart still stands: 1, and down to 0 as it falls in over its last share of burning. */
const standing = (w: World): number => Math.min(1, (1 - w.flame!.wedge[FW.burned]) / COLLAPSE);

/** A goblin at the cart climbs onto its logs and stamps there, and the soldier fights them from beside it: drawn only, the sim has both on the ground where it stands. */
export function flameBodyFx(w: World, i: number, x: number, y: number, now: number): BodyFx | null {
  const f = w.flame;
  if (!f || !flameOn(w)) return null;
  const drawn = beside(w, i, x, y, now);
  if (guardSits(w, i) && (f.state[FS.rising] > 0 || f.state[FS.sat] > T(SIT.down))) {
    const up = f.state[FS.rising] > 0 ? 1 - f.state[FS.rising] / T(FLAME.rises) : 0;
    return { lift: 0, lean: 0, away: [1, 0], flash: 0, ...drawn, props: [], move: 'rise', t: SIT.at + (SIT.knee - SIT.at) * up + (1 - up) * SIT.sway * Math.sin((now / 1000) * Math.PI * 2 * SIT.breaths) };
  }
  return drawn;
}
/** How high the cart's logs are, sinking as they burn. */
const logs = (w: World): number => ON_LOGS * (1 - 0.6 * w.flame!.wedge[FW.burned]) * standing(w);
/** Where the small ones sit on them: how high, in shares of that, and how far south of the line, u, so the flames don't hide them; and on the wreck: how high, u, and how much less far than it they fall back with it. */
const PERCH = { up: 1.15, south: 0.7, wreck: 1.2, edge: 0.3 };
/** The leap off it as it gives way: how high, u, and from where to where, u south of the line. */
const LEAP = { up: 1.5, from: -0.8, to: 4.5 };
/** The flames standing on each small fire that a cinder has dropped (here and in basin.ts), as on the yard's burning straw: u along, u toward the camera, how tall and how big round. */
export const TRAIL = [[-0.36, 0.1, 1.15, 0.42], [0.34, 0.2, 1.05, 0.4], [0.02, -0.2, 1.45, 0.46]] as const;
/** The small burning creatures that ran to the cart sit up on its burning logs, and leap off them at the end: how high, and how far south of where the sim has them. */
export function onCart(w: World, i: number, y: number): [number, number] {
  const leaps = w.flame?.tag[i] === FTAG.slipped;
  if ((w.flame?.tag[i] !== FTAG.late && !leaps) || !flameOn(w)) return [0, 0];
  const north = flameSite(w.def)!.y + FLAME.lineY - y, k = Math.max(0, Math.min(1, 1 - (Math.abs(north) - 1.6) / CLIMB));
  const up = standing(w), fallen = PERCH.wreck * (1 - up);
  const over = leaps ? Math.max(0, Math.min(1, (-north - LEAP.from) / (LEAP.to - LEAP.from))) : 0;
  return [k * (logs(w) * PERCH.up + fallen) + LEAP.up * Math.sin(Math.PI * over), k * (north + PERCH.south - (FALLS - PERCH.edge) * (1 - up))];
}
/** Where a body at the cart is drawn. */
function beside(w: World, i: number, x: number, y: number, now: number): BodyFx | null {
  const f = w.flame!;
  if (cartComing(w) === undefined) return null;
  if (w.bodies.kind[i] === KIND.ally) {
    const o = flameSite(w.def)!, past = Math.max(CART[0] - (x - o.x), x - o.x - CART[1], 0), dy = y - o.y - FLAME.lineY;
    // (nothing at BESIDE to either side of the line, so nobody jumps on their way past or through)
    const out = (dy > 0 ? BESIDE - dy : BESIDE + 2 * dy) * Math.max(0, 1 - past / 2) * standing(w);
    return out > 0 ? { lift: 0, lean: 0, away: [1, 0], flash: 0, off: [0, out] } : null;
  }
  if (f.tag[i] !== FTAG.stamper && f.tag[i] !== FTAG.angry) return null;
  const up = Math.max(0, Math.min(1, 1 - (Math.abs(y - flameSite(w.def)!.y - FLAME.lineY) - 0.5) / CLIMB));
  if (!up) return null;
  return { lift: up * logs(w) + (stamping(w, i) ? HOP * Math.abs(Math.sin((now / 1000 + i * 0.17) * Math.PI * HOPS)) : 0), lean: 0, away: [1, 0], flash: 0 };
}

/** u the wall's light jolts the cart as it breaks against it, and how wide its flash is. */
const JOLT = 0.22, FLASH = 6.5;
/** The burst's picture: a hot core, a soft halo and uneven rays. */
const burstTex = canvasTex(128, 128, (x) => {
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of [[0, 1], [0.14, 0.95], [0.26, 0.42], [0.45, 0.13], [0.6, 0.05], [0.75, 0.015], [0.88, 0.003], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  for (let n = 0; n < 11; n++) {
    const a = n * 0.571 + 0.2 * Math.sin(n * 5), long = 38 + 24 * Math.abs(Math.sin(n * 2.3)), wide = 3.6;
    const ray = x.createRadialGradient(64, 64, 6, 64, 64, long);
    ray.addColorStop(0, 'rgba(255,255,255,0.9)'); ray.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = ray; x.beginPath();
    x.moveTo(64 - Math.sin(a) * wide, 64 + Math.cos(a) * wide); x.lineTo(64 + Math.cos(a) * long, 64 + Math.sin(a) * long); x.lineTo(64 + Math.sin(a) * wide, 64 - Math.cos(a) * wide); x.fill();
  }
});

export class FlameView {
  private group = new THREE.Group();
  private cart = new THREE.Group();
  private trunks = new THREE.Group();
  private bar = new THREE.Group();
  private gas = { uP: { value: vec4s() }, uS: { value: vec4s() }, uS2: { value: vec4s() }, uClock: { value: 0 } };
  private burn: BodyBurn;
  private wood = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.95, emissive: 0xff5a10, emissiveIntensity: 0 });
  private fill: THREE.Mesh;
  /** Where the wall's light breaks against the cart (glass-try.ts). */
  private flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: burstTex, color: new THREE.Color(0xffd58a).multiplyScalar(2.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
  private light = new THREE.PointLight(0xff7a20, 0, 16, 1.4);
  private well = new THREE.Group();
  private core = new THREE.MeshBasicMaterial({ color: LAMP });
  private vessels: THREE.MeshBasicMaterial[] = [];
  private zone: THREE.Mesh[] = [];
  /** The archers' shares of the ground, west to east: the outer two fade out at the stretch's ends. */
  private tints = [[0.6, 0], [0, 0], [0, 0.6]].map(([west, east]) => new THREE.MeshBasicMaterial({ color: 0xff3a20, transparent: true, opacity: 0, depthWrite: false, alphaMap: softEdges(west, east, 0.3) }));
  /** The ground the warning volley lands on. */
  private warned: THREE.Mesh;
  /** Its arrows are out of sight in the mesh. */
  private warnedHid = false;
  private safe: THREE.InstancedMesh;
  private ditch: THREE.Mesh[] = [];
  private feed: THREE.Mesh;
  private arrows: THREE.InstancedMesh;
  private ropes: THREE.Mesh[] = [];

  constructor(parent: THREE.Object3D, fx: THREE.Object3D, readonly site: FlameSite) {
    for (const slug of FLAME_MODELS) model(slug); // on their way before anybody can mend the well
    const w = CART[1] - CART[0];
    loadCart((m) => {
      const cart = new THREE.Mesh(m.geometry, this.wood);
      this.wood.map = m.material.map;
      this.wood.needsUpdate = true;
      const long = w + 0.4;
      // turned so its spilled logs lie to the east; narrower than it was modelled, so nobody at it stands in a wheel
      cart.scale.set(long / 10, long / 10, (long / 10) * 0.75);
      cart.rotation.y = Math.PI;
      cart.castShadow = cart.receiveShadow = true;
      this.trunks.add(cart);
    });
    this.burn = new BodyBurn(MAX, this.gas);
    const back = new THREE.Mesh(new THREE.BoxGeometry(BAR + 0.14, 0.34, 0.1), new THREE.MeshBasicMaterial({ color: 0x14100e }));
    this.fill = new THREE.Mesh(new THREE.BoxGeometry(1, 0.22, 0.12).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: 0xff5a1a }));
    this.fill.position.set(-BAR / 2, 0, 0.02);
    // a flame beside it: what the bar counts is how much has burned
    const mark = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 8), new THREE.MeshBasicMaterial({ color: 0xff8a2a }));
    mark.position.set(-BAR / 2 - 0.55, 0.15, 0);
    this.bar.add(back, this.fill, mark);
    this.bar.position.set(0, 5.4, 0);
    this.light.position.y = 2;
    this.cart.add(this.trunks, this.bar, this.light);

    // no water in it: a dead lamp in the pylon's own metalwork, and round it small vessels that light one after another
    const dx = site.pylon - site.well[0], dy = FLAME.lineY + 1 - site.well[1], long = Math.hypot(dx, dy) - 0.4;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(WELL_AT.lampR, 16, 12), this.core), bead = new THREE.SphereGeometry(WELL_AT.lightR, 10, 8);
    lamp.position.y = WELL_AT.lamp;
    this.well.add(...wellMeshes(VESSELS, long), lamp);
    for (let n = 0; n < VESSELS; n++) {
      const m = new THREE.Mesh(bead, new THREE.MeshBasicMaterial()), [x, z] = vesselAt(n, VESSELS);
      m.position.set(x, WELL_AT.light, z);
      this.vessels.push(m.material);
      this.well.add(m);
    }
    // its channel to the pylon, lit once it is steady
    this.feed = new THREE.Mesh(new THREE.PlaneGeometry(long - 1.15, 0.2).rotateX(-Math.PI / 2).translate((long + 1.15) / 2, 0.07, 0), this.core);
    this.well.rotation.y = -Math.atan2(dy, dx);
    this.well.add(this.feed);

    const [a, b] = FLAME.stretch;
    const share = new THREE.PlaneGeometry((b - a) / FLAME.archers.length, DEPTH).rotateX(-Math.PI / 2);
    this.zone = FLAME.archers.map(() => new THREE.Mesh(share, this.tints[1]));
    this.arrows = new THREE.InstancedMesh(arrowGeometry().rotateZ(-Math.PI / 2).translate(0, 0.55, 0), stoneMaterial(0.25), PER_RANK * FLAME.ranks + WARNING);
    this.arrows.frustumCulled = false;
    this.arrows.castShadow = true;
    const share0 = (n: number): number => archerShare(n)[0], outer = this.zone.map((_, n) => n).sort((p, r) => share0(p) - share0(r));
    this.zone[outer[0]].material = this.tints[0];
    this.zone[outer[outer.length - 1]].material = this.tints[2];
    const [w0, w1] = FLAME.warnOn, own = new THREE.MeshBasicMaterial({ color: 0xff3a20, transparent: true, opacity: 0, depthWrite: false, alphaMap: softEdges(0.3, 0.3, 0.3) });
    this.warned = new THREE.Mesh(new THREE.PlaneGeometry(w1 - w0 + 2, FLAME.warnDeep + 2).rotateX(-Math.PI / 2), own);
    const rope = new THREE.CylinderGeometry(0.07, 0.07, 1, 6).rotateZ(Math.PI / 2).translate(0.5, 0, 0), hemp = new THREE.MeshStandardMaterial({ color: 0xa8843f, roughness: 1 });
    if (!site.grey) for (let n = 0; n < ROPES; n++) { const m = new THREE.Mesh(rope, hemp); m.castShadow = true; this.ropes.push(m); }
    const shade = new THREE.MeshBasicMaterial({ color: 0xbff4ff, transparent: true, opacity: 0.5, depthWrite: false, alphaMap: softEdges(0, 0, 0.35) });
    this.safe = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shade, MAX_WALLS);
    this.safe.frustumCulled = false;
    const dark = new THREE.MeshBasicMaterial({ color: 0x10181c });
    if (site.grey) for (const [x0, x1] of DITCH) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 6).rotateX(-Math.PI / 2), dark);
      m.userData.x = (x0 + x1) / 2;
      this.ditch.push(m);
    }
    this.group.add(this.cart, this.well, ...this.zone, this.warned, this.arrows, this.safe, ...this.ditch, ...this.ropes);
    parent.add(this.group);
    fx.add(this.burn.mesh, this.flash);
  }

  hide(): void { this.group.visible = this.flash.visible = false; this.burn.count = 0; }

  dispose(): void { this.group.removeFromParent(); this.burn.mesh.removeFromParent(); this.burn.dispose(); this.flash.removeFromParent(); this.flash.material.dispose(); this.group.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose(); }); for (const m of [...this.tints, this.warned.material as THREE.MeshBasicMaterial, this.safe.material as THREE.MeshBasicMaterial]) { m.alphaMap?.dispose(); m.dispose(); } }

  sync(w: World, now: number, world: (x: number, y: number) => THREE.Vector3): void {
    const f = w.flame, t = now / 1000, o = this.site;
    this.group.visible = flameOn(w);
    this.burn.count = 0;
    this.flash.visible = false;
    if (!f || !flameOn(w)) return;
    // every place here is counted from the fight's origin, as in FLAME
    const ground = (x: number, y: number): THREE.Vector3 => world(o.x + x, o.y + y);
    const coming = cartComing(w);
    const burned = f.wedge[FW.burned], lit = !!f.wedge[FW.lit];
    this.cart.visible = coming !== undefined;
    this.cart.position.copy(ground((CART[0] + CART[1]) / 2, FLAME.lineY - (coming ?? 0)));
    // the wall's light breaks against it, and it shudders
    const met = glassTry(w)?.met ?? -1, blow = met < 0 ? 0 : Math.exp(-met * 3.2);
    this.cart.position.x -= JOLT * blow * Math.cos(met * 34);
    this.flash.visible = blow > 0.03;
    this.flash.position.set(o.x + CART[1] + 0.3, this.cart.position.y + 1.4, o.y + FLAME.lineY + 0.4);
    this.flash.scale.setScalar(FLASH * (0.6 + 0.4 * blow));
    this.flash.material.opacity = blow;
    // burned through, it falls in over the causeway: the glass shuts clear of what is left
    this.trunks.position.z = -FALLS * (1 - standing(w));
    let stamped = false;
    if (lit) for (let i = 0; i < w.bodies.kind.length; i++) if (f.tag[i] && stamping(w, i)) stamped = true;
    // ash: what is left lies flat and black
    this.trunks.scale.y = 1 - 0.35 * burned - 0.3 * (1 - standing(w));
    this.wood.color.copy(WOOD).lerp(CHAR, Math.min(1, burned * 1.4));
    this.wood.emissiveIntensity = lit ? (stamped ? 0.03 : 0.08 + 0.03 * Math.sin(t * 9)) : 0;
    if (lit) {
      // the same burning gas as on a burning body, a tongue at each FIRES spot, spreading as the cart burns; stamped, it shrinks to its roots
      const { uP, uS, uS2, uClock } = this.gas, up = this.cart.position.y;
      uClock.value = t;
      FIRES.forEach(([x, y, h, r], n) => {
        const k = Math.min(1, 0.35 + burned * 3 - n * 0.12);
        uP.value[n].set(o.x + (CART[0] + CART[1]) / 2 + x, up + y * this.trunks.scale.y, o.y + FLAME.lineY + this.trunks.position.z, h * (stamped ? 0.4 : 0.6 + 0.4 * k));
        uS.value[n].set(k <= 0 ? 0 : stamped ? 0.3 : Math.max(0.3, k), 0, 0, 0);
        uS2.value[n].set(0, r, n * 2.7, 0);
      });
      this.burn.count = FIRES.length;
    }
    else this.trail(w, t, world);
    this.light.position.z = this.trunks.position.z;
    this.light.intensity = lit ? (stamped ? 5 : 16 + 3 * Math.sin(t * 13)) : 0;
    this.bar.visible = burned > 0 && burned < 1;
    this.fill.scale.x = Math.max(0.001, BAR * burned);

    this.well.position.copy(ground(o.well[0], o.well[1]));
    for (const m of this.ditch) m.position.copy(ground(m.userData.x as number, 3)).add(new THREE.Vector3(0, -DITCH_DEEP, -6));
    const steady = f.state[FS.phase] !== FLAME_PHASE.well, hands = Math.min(1, f.state[FS.hands] / T(FLAME.hands));
    // hands on it light its vessels one after another; the lamp only flickers until all are lit
    this.core.color.setHex(LAMP).multiplyScalar(steady ? 1.8 : Math.sin(t * 17) * Math.sin(t * 5.3) > 0.4 ? 0.4 : 0.12);
    this.vessels.forEach((m, n) => m.color.setHex(LAMP).multiplyScalar(steady ? 1.5 : 0.14 + 1.36 * Math.max(0, Math.min(1, hands * VESSELS - n))));
    this.haul(w, t, ground);
    this.feed.visible = steady;
    this.volley(w, ground);
  }

  /** The flames on the small fires that lead down from here (sim slipped.ts). */
  private trail(w: World, t: number, world: (x: number, y: number) => THREE.Vector3): void {
    const { uP, uS, uS2, uClock } = this.gas;
    let n = 0;
    uClock.value = t;
    for (const [x, y] of trailFires(w)) {
      const up = world(x, y).y;
      for (const [dx, dy, h, r] of TRAIL) {
        if (n === MAX) break;
        uP.value[n].set(x + dx, up + 0.15, y + dy, h); uS.value[n].set(1, 0, 0, 0); uS2.value[n].set(0, r, x * 1.3 + n * 2.7, 0);
        n++;
      }
    }
    this.burn.count = n;
  }

  /** The ropes from the pylon's lying arms to the goblins hauling on them, jerking as they pull. */
  private haul(w: World, t: number, ground: (x: number, y: number) => THREE.Vector3): void {
    let n = 0;
    const b = w.bodies, o = this.site, x = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i < b.kind.length && n < this.ropes.length; i++) {
      if (!hauling(w, i)) continue;
      const side = b.x[i] - o.x < o.pylon ? -1 : 1, m = this.ropes[n++], a = ground(o.pylon + side * TIED[0], FLAME.lineY), to = ground(b.x[i] - o.x, b.y[i] - o.y);
      a.y += TIED[1] + 0.06 * Math.sin(t * 9 + n * 2); to.y += HANDS + 0.09 * Math.sin(t * 9 + n * 2);
      to.sub(a);
      m.position.copy(a); m.scale.set(to.length(), 1, 1); m.quaternion.setFromUnitVectors(x, to.normalize());
    }
    this.ropes.forEach((m, k) => { m.visible = k < n; });
  }

  /** The ground behind every piece of a pane out on the stretch (not one over at the archers), marked while a volley is on its way. */
  private markSafe(w: World, ground: (x: number, y: number) => THREE.Vector3, on: boolean): void {
    const wl = w.walls, m = new THREE.Matrix4(), q = new THREE.Quaternion(), size = new THREE.Vector3();
    this.safe.visible = on;
    if (!on) return;
    let n = 0;
    for (let k = 0; k < MAX_WALLS; k++) {
      if (wl.owner[k] < 0 || (wl.type[k] !== WALL.barrier && wl.type[k] !== WALL.curtain)) continue;
      const x = (wl.x1[k] + wl.x2[k]) / 2 - this.site.x, y1 = wl.y1[k] - this.site.y, y2 = wl.y2[k] - this.site.y, wide = Math.abs(wl.x2[k] - wl.x1[k]);
      if (wide < 0.01 || x < FLAME.stretch[0] || x > FLAME.stretch[1] || Math.max(y1, y2) + FLAME.shade < FLAME.lineY) continue;
      const p = ground(x, (y1 + y2) / 2 + FLAME.shade / 2);
      p.y += 0.09;
      this.safe.setMatrixAt(n++, m.compose(p, q, size.set(wide, 1, FLAME.shade)));
    }
    this.safe.count = n;
    this.safe.instanceMatrix.needsUpdate = true;
  }

  /** Arrow n of archer `by`'s, loosed flat at the pane right in front of them; gone once it has struck. */
  private close(w: World, by: number, n: number, since: number, ground: (x: number, y: number) => THREE.Vector3): THREE.Matrix4 {
    const pane = muzzled(w, by), [x, y] = FLAME.archers[by];
    if (pane < 0 || since > 0) return HIDE;
    const at = (w.walls.y1[pane] + w.walls.y2[pane]) / 2 - this.site.y + since * FALL;
    if (at < y) return HIDE;
    const p = ground(x + (((n * 7) % 5) / 4 - 0.5) * 1.1, y);
    p.y += 1 + ((n * 3) % 4) * 0.15; p.z += at - y;
    return new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), new THREE.Vector3(1, 1, 1));
  }

  /** The warning volley: its patch of ground from the shout, and its arrows after the common ones in the mesh. Is any of it to be seen? */
  private warning(w: World, ground: (x: number, y: number) => THREE.Vector3): boolean {
    const t = w.flame!.state[FS.warning], land = t - T(FLAME.firstWarn), span = T(FLAME.warnSpan), [a, b] = FLAME.warnOn, on = t > 0 && land < span + STUCK;
    const tint = this.warned.material as THREE.MeshBasicMaterial;
    this.warned.visible = t > 0 && land <= span;
    tint.opacity = land >= 0 ? 0.24 : 0.08 + 0.14 * Math.max(0, 1 + land / T(FLAME.warn));
    this.warned.position.copy(ground((a + b) / 2, FLAME.warnDeep / 2)).y += 0.05;
    if (!on && this.warnedHid) return false;
    this.warnedHid = !on;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), from = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (let n = 0; n < WARNING; n++) {
      const since = land - (span * ((n * 5) % WARNING)) / WARNING, up = Math.max(0, -since * FALL), k = PER_RANK * FLAME.ranks + n;
      if (!on || up > 24 || since > STUCK) { this.arrows.setMatrixAt(k, HIDE); continue; }
      const across = SLANT * Math.sin(n * 2.4), p = ground(a + ((n + 0.5) / WARNING) * (b - a), 0.6 + (((n * 37) % 100) / 100) * (FLAME.warnDeep - 0.6));
      p.y += up; p.z -= up * LEAN; p.x -= up * across;
      this.arrows.setMatrixAt(k, m.compose(p, q.setFromUnitVectors(UP, from.set(-across, 1, -LEAN).normalize()), one));
    }
    this.arrows.instanceMatrix.needsUpdate = true;
    return on;
  }

  private volley(w: World, ground: (x: number, y: number) => THREE.Vector3): void {
    const v = w.flame!.state[FS.volley], [a, b] = FLAME.stretch, land = v - warnTicks(w), span = T(FLAME.rankSpan);
    const glow = !v || land > span ? 0 : land >= 0 ? 0.24 : 0.08 + 0.14 * Math.max(0, 1 + land / T(FLAME.warn));
    const due = glow > 0;
    for (const m of this.tints) m.opacity = glow;
    this.zone.forEach((m, n) => {
      const [x0, x1] = archerShare(n);
      m.position.copy(ground((x0 + x1) / 2, DEPTH / 2)).y += 0.05;
      m.visible = due && arrowsOf(w, n, FLAME.ranks - 1) === 'land';
    });
    this.markSafe(w, ground, due);
    const warning = this.warning(w, ground);
    this.arrows.visible = v > 0 || warning;
    if (!v) { if (warning) for (let k = 0; k < PER_RANK * FLAME.ranks; k++) this.arrows.setMatrixAt(k, HIDE); return; }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), from = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (let r = 0; r < FLAME.ranks; r++) {
      const since = land - (span * r) / (FLAME.ranks - 1);
      for (let n = 0; n < PER_RANK; n++) {
        const k = r * PER_RANK + n, x = a + ((n + ((r * 7 + n * 3) % 5) / 5) / PER_RANK) * (b - a), y = 0.6 + ((n * 37 + r * 53) % 100) / 100 * (DEPTH - 1);
        const by = Math.min(FLAME.archers.length - 1, Math.floor(((x - a) / (b - a)) * FLAME.archers.length)), how = arrowsOf(w, by, r);
        if (how !== 'land') { this.arrows.setMatrixAt(k, how === 'burst' ? this.close(w, by, n, since, ground) : HIDE); continue; }
        const up = Math.max(0, -since * FALL);
        // the arrow comes down from the north on a slant: one bound for sheltered ground stops at the glass
        const pane = shelter(w, x + this.site.x, y + this.site.y);
        if (since > STUCK || up > 24 || (pane >= 0 && y - up * LEAN > w.walls.y1[pane] - this.site.y - 0.6)) { this.arrows.setMatrixAt(k, HIDE); continue; }
        // each from its own archer's side, so they lean across one another
        const across = SLANT * Math.sin(n * 2.4 + r * 1.3), p = ground(x, y);
        p.y += up; p.z -= up * LEAN; p.x -= up * across;
        this.arrows.setMatrixAt(k, m.compose(p, q.setFromUnitVectors(UP, from.set(-across, 1, -LEAN).normalize()), one));
      }
    }
    this.arrows.instanceMatrix.needsUpdate = true;
  }
}
