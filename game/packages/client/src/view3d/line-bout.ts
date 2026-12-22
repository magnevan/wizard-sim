/**
 * The ground and the old soldier of the sergeant's exercise at the line (sim line-bout.ts): a chalk line across the foot of
 * the steps, and the old soldier who shows it with her. The practice room has no steps, so they are drawn flat there, in grey.
 *   - the line warms to gold as a Heavy throws her back, and to red while her foot is on it
 *   - he is no body, so he is posed here from w.bout, with a wooden practice sword in his hand;
 *     the drum knocks him down, and he sits there till he is brought down to the infirmary's well (patients.ts draws him there)
 */
import * as THREE from 'three';
import { BOUT_PHASE, BRAM, BRAM_AT, BS, LINE, ORDERLY, lineAt, practiceDrum, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { instance, litLook, model, pose, type Inst } from '../art/model-pose';
import { BODY_SCALE } from './bodies';

const CHALK = 0xf4efe2, GOLD = 0xffd23a, RED = 0xff5a2a, STEP = 0x8d8a84, WALL = 0x6d6a66;
/** u: the line's width; the steps' depth and how many; the walls' ends either side of them. */
const WIDE = 0.5, TREAD = 0.85, TREADS = 3, WALL_W = 1.1;
const SLUG = 'old-soldier', SWORD = ['practice-sword'];
/** s into his clips: his blow meets her, his foot is down from the hop, and his feet leave the ground as he is knocked over. s he turns in as he is knocked aside and his fall takes, and the share of the clip's throw it keeps (LivePose.knock). */
const MEETS = 0.6, LANDS = 0.5, THROWN = 0.2, TURN = 0.1, FALL = 1.1, THROW = 0.4;
/** The stretch (s) of his get-up's clip that BRAM_AT.rise plays: from flat on his back to standing. */
const UP = [0.1, 1.45];
/** s into his `standup` clip: flat on his back, and sat up; s a breath takes there, each way. */
const FLAT = 0.6, SAT = 3.2, BREATH = 2.4;

/** How much chalk lies at each point of the line, poured by hand: thick along the middle, ragged and grainy at its edges, a dusting beside it, worn thin at its ends. */
function chalkMap(): THREE.DataTexture {
  const W = 1024, H = 64, px = new Uint8Array(W * H * 4).fill(255), run = [4, 13, 41, 120];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const beds = run.map((n) => Array.from({ length: n + 2 }, rnd));
  /** A slow wander along the line, about 0 to 1; `k`: which way round, so its two edges differ. */
  const wander = (u: number, k: number) => beds.reduce((sum, bed, j) => {
    const at = (k ? 1 - u : u) * run[j], i = Math.floor(at), f = at - i;
    return sum + (bed[i] * (1 - f) + bed[i + 1] * f) * [0.35, 0.3, 0.2, 0.15][j];
  }, 0);
  for (let x = 0; x < W; x++) {
    const u = x / (W - 1), end = Math.min(1, Math.min(u, 1 - u) * 14), half = [0.2 + 0.4 * wander(u, 0), 0.2 + 0.4 * wander(u, 1)], thin = 0.78 + 0.3 * wander(u, 1);
    for (let y = 0; y < H; y++) {
      const v = (y + 0.5) / H * 2 - 1, past = (Math.abs(v) - half[v < 0 ? 0 : 1] * (0.5 + 0.5 * end)) / 0.22, grain = rnd();
      const bed = Math.max(0, Math.min(1, 0.5 - past * 2 + (grain - 0.5) * 0.9)) * thin * (0.8 + 0.2 * grain);
      const dust = grain > 0.93 ? 0.5 * (1 - Math.abs(v)) : 0;
      px[(y * W + x) * 4 + 3] = 255 * Math.min(1, Math.max(bed, dust) * (0.35 + 0.65 * end));
    }
  }
  const map = new THREE.DataTexture(px, W, H);
  map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true; map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}

export class LineView {
  private group = new THREE.Group();
  private parent: THREE.Object3D;
  private chalk: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  /** The practice room's steps. */
  private steps = new THREE.Group();
  private holder = tag(new THREE.Group(), 'bodies');
  private inst: Inst | null = null;
  private was = { x: 0, y: 0, gone: 0, face: 0, does: BRAM.stand as number, hopped: false };
  private hue = new THREE.Color();

  constructor(parent: THREE.Object3D) {
    const paint = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    const flat = (w: number, d: number, color: number, x: number, y: number, z: number, opacity: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), paint(color, opacity));
      m.position.set(x, y, z);
      this.steps.add(m);
    };
    const w = LINE.half * 2, z0 = WIDE / 2 + 0.25;
    for (let k = 0; k < TREADS; k++) flat(w, TREAD - 0.1, STEP, 0, 0.05, z0 + TREAD * (k + 0.5), 0.75 - 0.17 * k);
    for (const s of [-1, 1]) flat(WALL_W, TREAD * TREADS + 0.6, WALL, s * (LINE.half + WALL_W / 2 + 0.1), 0.05, z0 + (TREAD * TREADS) / 2 - 0.3, 0.8);
    this.chalk = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.9, WIDE * 1.7).rotateX(-Math.PI / 2), paint(CHALK, 0.95)); // its ends lie thin at the walls' feet
    this.chalk.material.map = chalkMap();
    this.chalk.position.y = 0.07;
    this.group.add(this.chalk);
    this.holder.scale.setScalar(BODY_SCALE);
    this.parent = parent;
  }

  hide(): void { this.group.removeFromParent(); }

  /** `ground` turns a sim point into the scene position of the ground there; `alpha` is the way to the next step. `gone`: the old soldier is at the well by now. */
  sync(w: World, alpha: number, ground: (x: number, y: number) => THREE.Vector3, gone: boolean): void {
    if (!this.group.parent) this.parent.add(this.group);
    if (practiceDrum(w)) { if (!this.steps.parent) this.group.add(this.steps); } else this.steps.removeFromParent();
    const bt = w.bout!, st = bt.state, p = st[BS.phase], at = ground(...lineAt(w));
    this.group.position.copy(at);
    this.chalk.material.color.set(p === BOUT_PHASE.tap ? RED : CHALK);
    if (p === BOUT_PHASE.thrown || p === BOUT_PHASE.recover) this.chalk.material.color.lerp(this.hue.set(GOLD), p === BOUT_PHASE.thrown ? 1 : 1 - st[BS.t] / Math.max(1, st[BS.dur]));
    if (gone) this.holder.removeFromParent();
    else { if (!this.holder.parent) this.group.add(this.holder); this.bram(w, alpha, ground(bt.at[0], bt.at[1]).sub(at)); }
  }

  private bram(w: World, alpha: number, at: THREE.Vector3): void {
    const m = model(SLUG);
    if (!m) return;
    if (!this.inst) {
      this.inst = instance(SLUG, m, litLook);
      this.inst.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.holder.add(this.inst.root);
    }
    const st = w.bout!.state, [x, y] = w.bout!.at, was = this.was, does = st[BS.bram], t = (st[BS.bramT] + alpha) / 60, clips = m.meta.clips;
    const b = w.bodies, her = st[BS.her], step = Math.hypot(x - was.x, y - was.y);
    was.gone += step < 1 ? step : 0;
    // he faces her, or the way he walks; knocked aside, his back turns halfway to where he lands, so he lies clear of her maul and side-on to the camera
    if (does === BRAM.walk && step > 1e-4) was.face = Math.atan2(y - was.y, x - was.x);
    else if (does !== BRAM.walk && does !== BRAM.down && does !== BRAM.rise && does !== BRAM.sit) was.face = Math.atan2(b.y[her] - y, b.x[her] - x);
    else if (does === BRAM.down && step > 1e-4 && step < 1) {
      const hx = b.x[her] - x, hy = b.y[her] - y, d = Math.hypot(hx, hy) || 1;
      const to = Math.atan2(hy / d + (was.y - y) / step, hx / d + (was.x - x) / step);
      was.face += Math.atan2(Math.sin(to - was.face), Math.cos(to - was.face)) * Math.min(1, t / TURN);
    }
    was.x = x; was.y = y;
    // the end of the hop's clip, his knees taking the landing, plays on as he stands
    if (does !== was.does) was.hopped = was.does === BRAM.hop && does === BRAM.stand;
    was.does = does;
    this.holder.position.copy(at);
    let move = 'idle', s = (w.clock[0] / 60) % clips.idle.duration;
    if (does === BRAM.walk) { move = 'walk'; s = ((was.gone / ((clips.walk.stride ?? 1) * BODY_SCALE)) % 1) * clips.walk.duration; }
    if (does === BRAM.hop) { move = 'hop'; s = Math.min(1, t / BRAM_AT.hop) * LANDS; }
    if (was.hopped && LANDS + t < clips.hop.duration) { move = 'hop'; s = LANDS + t; }
    if (does === BRAM.strike) { move = 'strike'; s = Math.min(clips.strike.duration - 1e-3, (t / BRAM_AT.strike) * MEETS); }
    if (does === BRAM.down) { move = 'fall'; s = THROWN + Math.min(1, t / FALL) * (clips.fall.duration - THROWN - 1e-3); }
    if (does === BRAM.rise) { move = 'rise'; s = UP[0] + Math.min(1, t / BRAM_AT.rise) * (UP[1] - UP[0]); }
    if (does === BRAM.sit) {
      // sitting up he turns to whoever comes to kneel by him (sim orderly.ts)
      const to = Math.atan2(ORDERLY.besideY, ORDERLY.besideX);
      was.face += Math.atan2(Math.sin(to - was.face), Math.cos(to - was.face)) * Math.min(1, (t / BRAM_AT.sit) ** 2);
      const u = Math.min(1, t / BRAM_AT.sit), still = w.clock[0] / 60 / BREATH;
      move = 'standup'; s = FLAT + (SAT - FLAT) * u * u * (3 - 2 * u) + (u < 1 ? 0 : 0.2 * (0.5 - 0.5 * Math.cos(still * Math.PI)));
    }
    this.holder.updateMatrixWorld(true);
    pose(this.inst, m, { move, t: s, face: was.face, flash: false, props: does === BRAM.sit ? [] : SWORD, knock: does === BRAM.down ? THROW : undefined, hl: 0.07, now: w.clock[0] / 60 }, 'line bram');
  }
}
