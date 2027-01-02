/**
 * The lamps whose light something can't bear: the shadow town's (sim trip.ts), an iron street lamp, dark or burning, and the ones round
 * the old stones (sim stag.ts). Each has its pool of light, in which no shade is smoke. The pool is
 * drawn as wide as the rule is, and fades toward its end, past which they can be smoke again. A dark one keeps an ember in its glass, so
 * it looks like something that would take a flame; Fire on it spreads light at its foot as it catches, and it bursts alight.
 * Read from the world each frame. why: design/2026-12-27-the-dark-town-tells-you, code/2026-12-28-chalk-turf-and-lamplight
 */
import * as THREE from 'three';
import { MAX_LAMPS, TRIP, townLamp, townLampFails, townLampHeat, townLampLit, inLamps, isDark, taleEnded, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { groundSheet, layOver } from './ground-sheet';
import { LANTERN } from './lantern';
import { LampShade, type Cast } from './lamp-shade';
import { MOOD_U } from '../world/mood';
import { kitModel } from '../world/kit-render';

const UP = new THREE.Vector3(0, 1, 0);
/** From a flame to its burning glass, toward the camera. */
const BEFORE = new THREE.Vector3(0, 0.75, 0.6).normalize().multiplyScalar(0.7);
/** s a lamp takes to come up to its full light. */
const RISES = 0.7;
const WARM = 0xffb45a;
/**
 * The pool on the ground: paler than the glass, since by day an orange veil over pale ground reads as a brown stain. Strong and pale at the lamp's
 * foot, even further out, and then it fades over its last third, unevenly round, with no band or brighter rim, which would be a drawn circle.
 * gone: between which shares of the pool's radius the light ends; px across the picture.
 */
const POOL = { foot: [255, 220, 150], end: [255, 200, 118], px: 512, strong: 0.8, fall: 2.4, veil: 0.13, gone: [0.6, 1] };
/** u wide the glow round a burning lantern is. */
const HALO = 3.4;
/** A dark lamp's ember: u wide, how bright at its least and by how much more, and rad/s of its breath. */
const EMBER = { wide: 0.9, dim: 0.2, more: 0.35, breath: 2.1 };
/** How strong they light what stands round them; u from the camera's middle that they no longer do, and over how many u that fades. */
const SHINE = { power: 11, far: 26, fades: 6 };
/** While Fire is on it: how much of the pool there is just before it catches, as a share of its width and of its light. As it catches: × the halo's size at most, and how fast that is over (per s). */
const CATCH = { wide: 0.45, light: 0.5, burst: 2.6, over: 3.2 };

function glow(stops: readonly (readonly [number, number])[]): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 63);   // (nothing in its outermost pixels, which go on past its edge)
  for (const [at, a] of stops) r.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

let art: THREE.CanvasTexture | null = null;
/** The pool's picture, painted once; each lamp has a texture of its own on it, because its light spreads by itself. */
function poolArt(): THREE.Texture {
  if (art) { const own = art.clone(); own.needsUpdate = true; return own; }
  const n = POOL.px, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d')!, d = g.createImageData(n, n), [from, to] = POOL.gone;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / (n / 2) - 1, y = (j + 0.5) / (n / 2) - 1, a = Math.atan2(y, x), q = 4 * (j * n + i);
    const r = Math.hypot(x, y) * (1 + 0.03 * Math.sin(a * 3 + 1.3) + 0.018 * Math.sin(a * 7 + 4.1)), k0 = Math.min(1, Math.max(0, (r - from) / (to - from))), left = 1 - k0 * k0 * (3 - 2 * k0);
    const lit = POOL.strong * Math.max(0, 1 - r) ** POOL.fall + POOL.veil;
    const out = Math.min(1, Math.max(0, (r - 0.3) / 0.6));
    for (let k = 0; k < 3; k++) d.data[q + k] = POOL.foot[k] + (POOL.end[k] - POOL.foot[k]) * out;
    d.data[q + 3] = 255 * Math.min(1, lit * left);
  }
  g.putImageData(d, 0, 0);
  art = new THREE.CanvasTexture(c); art.colorSpace = THREE.SRGBColorSpace;
  return poolArt();
}

/** One kind: its model, where its flame is (scene u from its foot) and u of light round it. */
export interface LampKind { /** A kit model, or what makes one. */ model: string | (() => THREE.Object3D | null); flame: readonly [number, number, number]; light: number; /** How strong its pool on the ground is drawn: less where it lights the ground itself too. */ pool: number; /** u across of its burning glass, drawn in front of it, where the lantern hides its own flame. */ core?: number }
const TOWN: LampKind = { model: 'iron-street-lamp', flame: LANTERN['dress.iron-street-lamp'], light: TRIP.town.light, pool: 0.62 };
/** One lamp now: where (sim u), and how near a dark one is to catching, 0 to 1. `ember`: it keeps one while it is out. */
export interface LampNow { x: number; y: number; lit: boolean; heat: number; ember: boolean; /** The way it is turned (radians), where it isn't always the same; and the share of its light it gives. */ turn?: number; share?: number; /** How near a lit one is to going out, 0 to 1. */ fails?: number }
/** The town's; null where there is none. (The fights to rate stand in this street too, where no Fire lights them; and no Fire does in the lamps' town by day, or once its story is over.) */
export const townLamps = (w: World): (LampNow | null)[] => Array.from({ length: MAX_LAMPS }, (_, n) => { const m = townLamp(w, n), lit = !!m && townLampLit(w, n); return m ? { x: m.x, y: m.y, lit, heat: lit ? 0 : townLampHeat(w, n), fails: townLampFails(w, n), ember: !!w.trip && (!inLamps(w) || (isDark(w) && !taleEnded(w))) } : null; });

interface Lamp { stand: THREE.Group; model: THREE.Object3D; pool: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; halo: THREE.Sprite; core?: THREE.Sprite; shade?: LampShade; k: number; lit: boolean; burst: number; /** How much of its light it gives as it gutters. */ flick: number }

export class TownLamps {
  private group = tag(new THREE.Group(), 'props');
  private lamps: Lamp[] = [];
  private t = 0;
  constructor(private parent: THREE.Object3D, private readonly kind: LampKind = TOWN) { this.group.name = 'town-lamps'; }

  hide(): void { this.group.removeFromParent(); }
  /** The world was put to another moment: each lamp is as it is there, at once. */
  startOver(): void { for (const l of this.lamps) if (l) { l.k = -1; l.burst = 0; } }

  private make(): Lamp | null {
    const model = typeof this.kind.model === 'string' ? kitModel(this.kind.model) : this.kind.model();
    if (!model) return null;
    const stand = new THREE.Group(), light = { color: WARM, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    stand.add(model);
    const pool = new THREE.Mesh(groundSheet(this.kind.light * 2), new THREE.MeshBasicMaterial({ ...light, color: 0xffffff, map: poolArt() }));
    pool.position.y = 0.02; pool.material.map!.center.set(0.5, 0.5);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ ...light, map: glow([[0, 1], [0.2, 0.85], [0.35, 0.45], [0.5, 0.2], [0.65, 0.08], [0.8, 0.025], [1, 0]]) }));
    halo.position.set(...this.kind.flame);
    pool.raycast = halo.raycast = () => {};
    stand.add(pool, halo);
    const core = this.kind.core ? new THREE.Sprite(new THREE.SpriteMaterial({ ...light, map: glow([[0, 1], [0.35, 0.8], [0.7, 0.2], [1, 0]]) })) : undefined;
    // (toward the camera, which always looks the same way)
    if (core) { core.position.set(...this.kind.flame).add(BEFORE); core.scale.setScalar(this.kind.core!); core.raycast = () => {}; stand.add(core); }
    this.group.add(stand);
    return { stand, model, pool, halo, core, k: -1, lit: true, burst: 0, flick: 1 };
  }

  /** `pools`: how much of the pools to draw, 0 to 1; `casts`: who throws a shadow in their light, where that is told. */
  sync(all: readonly (LampNow | null)[], t: number, ground: (x: number, y: number) => THREE.Vector3, pools = 1, casts?: readonly Cast[]): void {
    if (!this.group.parent) this.parent.add(this.group);
    const dt = Math.min(1, Math.max(0, t - this.t));
    this.t = t;
    for (let n = 0; n < all.length; n++) {
      const m = all[n];
      if (!m) { if (this.lamps[n]) this.lamps[n].stand.visible = false; continue; }
      const l = this.lamps[n] ?? this.make();
      if (!l) return;
      this.lamps[n] = l;
      // (each time: the next land's lamps stand elsewhere)
      l.stand.visible = true; l.stand.position.copy(ground(m.x, m.y)); layOver(l.pool.geometry, l.stand.position);
      const { lit, heat, share = 1, fails = 0 } = m;
      if (m.turn !== undefined) {
        l.model.rotation.y = m.turn;
        const flame = l.halo.position.set(...this.kind.flame).applyAxisAngle(UP, m.turn);
        l.core?.position.copy(flame).add(BEFORE);
      }
      if (l.k < 0) { l.k = +lit; l.lit = lit; }
      if (lit && !l.lit) l.burst = 1;
      l.lit = lit; l.burst = Math.max(0, l.burst - dt * CATCH.over);
      l.k = Math.max(0, Math.min(1, l.k + (lit ? dt : -dt) / RISES));
      // (drained, it gutters: dimmer, and with deeper and longer dips the nearer it is to going out. Its light ends where it did)
      const dips = Math.max(0, Math.sin(t * 13 + n) * Math.sin(t * 7.7 + n * 1.3) + 0.5 * Math.sin(t * 29)) * Math.min(1, fails * 1.6);
      const flick = (0.94 + 0.06 * Math.sin(t * 9 + n * 2.1) * Math.sin(t * 5.3 + n)) * (1 - 0.45 * fails) * (1 - 0.6 * dips), out = 1 - (1 - l.k) ** 3;
      l.flick = flick;
      const ember = !m.ember ? 0 : (1 - l.k) * (EMBER.dim + EMBER.more * (0.5 + 0.5 * Math.sin(t * EMBER.breath + n * 1.7)));
      const glows = Math.max(l.k, heat, ember);
      l.pool.visible = l.k > 0 || heat > 0; l.halo.visible = true;
      // (the sheet lies still on the ground and the light spreads over it)
      l.pool.material.map!.repeat.setScalar(1 / Math.max(0.02, out * share, CATCH.wide * heat));
      l.pool.material.opacity = pools * this.kind.pool * Math.max(l.k, CATCH.light * heat) * flick;
      l.halo.scale.setScalar((EMBER.wide + (HALO - EMBER.wide) * Math.max(l.k, heat)) * (1 + (CATCH.burst - 1) * l.burst * l.burst));
      l.halo.material.opacity = glows * flick;
      if (casts?.length && !l.shade) { l.shade = new LampShade(this.kind.light); l.stand.add(l.shade.mesh); }
      l.shade?.sync(l.stand.position, l.halo.position, l.k, casts ?? []);
      if (l.core) { l.core.material.opacity = glows * flick; l.core.visible = glows > 0; }
    }
  }

  /** Let those near `eye` light what stands round them, the nearest first, as far as there is room among the lamps every material knows (world/mood.ts). */
  shine(eye: THREE.Vector3): void {
    if (!this.group.parent) return;
    const near = this.lamps.filter((l) => l?.stand.visible && l.k > 0).map((l) => ({ l, d: Math.hypot(l.stand.position.x - eye.x, l.stand.position.z - eye.z) })).filter((o) => o.d < SHINE.far).sort((a, b) => a.d - b.d);
    for (const { l, d } of near) {
      if (MOOD_U.mdGlows.value >= MOOD_U.mdGlow.value.length) return;
      const p = l.stand.position, f = l.halo.position;
      MOOD_U.mdGlow.value[MOOD_U.mdGlows.value++].set(p.x + f.x, p.y + f.y, p.z + f.z, SHINE.power * l.k * l.flick * Math.min(1, (SHINE.far - d) / SHINE.fades));
    }
  }
}
