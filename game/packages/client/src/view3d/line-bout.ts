/**
 * The ground and the old soldier of the sergeant's exercise at the line (sim line-bout.ts), in grey, for the practice
 * room: a chalk line with the opening of the steps behind it, drawn flat, and the old soldier who shows it with her.
 *   - the line warms to gold as a Heavy throws her back, and to red while her foot is on it
 *   - he is no body, so he is posed here from w.bout, with a wooden practice sword in his hand
 */
import * as THREE from 'three';
import { BOUT_PHASE, BRAM, BRAM_AT, BS, LINE, lineAt, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { instance, litLook, model, pose, type Inst } from '../art/model-pose';
import { BODY_SCALE } from './bodies';

const CHALK = 0xf4efe2, GOLD = 0xffd23a, RED = 0xff5a2a, STEP = 0x8d8a84, WALL = 0x6d6a66;
/** u: the line's width; the steps' depth and how many; the walls' ends either side of them. */
const WIDE = 0.35, TREAD = 0.85, TREADS = 3, WALL_W = 1.1;
const SLUG = 'old-soldier', SWORD = ['practice-sword'];
/** s into his clips: his blow meets her, his foot is down from the hop, and his feet leave the ground as he is knocked over. s he turns in as he is knocked aside and his fall takes, and the share of the clip's throw it keeps (LivePose.knock). */
const MEETS = 0.6, LANDS = 0.5, THROWN = 0.2, TURN = 0.1, FALL = 1.1, THROW = 0.4;
/** The stretch (s) of his get-up's clip that BRAM_AT.rise plays: from flat on his back to standing. */
const UP = [0.1, 1.45];

export class LineView {
  private group = new THREE.Group();
  private parent: THREE.Object3D;
  private chalk: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private holder = tag(new THREE.Group(), 'bodies');
  private inst: Inst | null = null;
  private was = { x: 0, y: 0, gone: 0, face: 0, does: BRAM.stand as number, hopped: false };
  private hue = new THREE.Color();

  constructor(parent: THREE.Object3D) {
    const flat = (w: number, d: number, color: number, x: number, y: number, z: number, opacity = 1) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
      m.position.set(x, y, z);
      this.group.add(m);
      return m;
    };
    const w = LINE.half * 2, z0 = WIDE / 2 + 0.25;
    for (let k = 0; k < TREADS; k++) flat(w, TREAD - 0.1, STEP, 0, 0.05, z0 + TREAD * (k + 0.5), 0.75 - 0.17 * k);
    for (const s of [-1, 1]) flat(WALL_W, TREAD * TREADS + 0.6, WALL, s * (LINE.half + WALL_W / 2 + 0.1), 0.05, z0 + (TREAD * TREADS) / 2 - 0.3, 0.8);
    this.chalk = flat(w, WIDE, CHALK, 0, 0.07, 0, 0.95);
    this.holder.scale.setScalar(BODY_SCALE);
    this.group.add(this.holder);
    this.parent = parent;
  }

  hide(): void { this.group.removeFromParent(); }

  /** `ground` turns a sim point into the scene position of the ground there; `alpha` is the way to the next step. */
  sync(w: World, alpha: number, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.group.parent) this.parent.add(this.group);
    const bt = w.bout!, st = bt.state, p = st[BS.phase], at = ground(...lineAt(w));
    this.group.position.copy(at);
    this.chalk.material.color.set(p === BOUT_PHASE.tap ? RED : CHALK);
    if (p === BOUT_PHASE.thrown || p === BOUT_PHASE.recover) this.chalk.material.color.lerp(this.hue.set(GOLD), p === BOUT_PHASE.thrown ? 1 : 1 - st[BS.t] / Math.max(1, st[BS.dur]));
    this.bram(w, alpha, ground(bt.at[0], bt.at[1]).sub(at));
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
    else if (does !== BRAM.walk && does !== BRAM.down && does !== BRAM.rise) was.face = Math.atan2(b.y[her] - y, b.x[her] - x);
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
    this.holder.updateMatrixWorld(true);
    pose(this.inst, m, { move, t: s, face: was.face, flash: false, props: SWORD, knock: does === BRAM.down ? THROW : undefined, hl: 0.07, now: w.clock[0] / 60 }, 'line bram');
  }
}
