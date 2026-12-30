/**
 * What the king puts down and takes up, drawn: the stone door of his barrow, which leans beside its doorway until he tears it off
 * and goes before him in the third round (sim oath-door.ts); his sword, stood up while his hands are full; and his horn, thrown away and
 * picked up by Yrsa in the end. why: design/2026-12-29-nobody-comes-out
 */
import * as THREE from 'three';
import { DOOR_AT, OATH_PHASE, oathNow, oathSite, slabNow, type World } from '@wizard-sim/sim';
import { moodLit } from '../world/mood';
import type { Thuds } from './oath-dust';
import { PERCH } from './oath-army';
import { tearsAt } from './oath-people';
import { HORN_LIES, TEARS } from '../scene-times';
import { SLAB_SIZE, doorShape } from './oath-props';

type Ground = (x: number, y: number) => THREE.Vector3;
type Held = (i: number, name: string) => THREE.Object3D | null;
const TAU = Math.PI * 2, clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x)), smooth = (x: number): number => { const k = clamp(x); return k * k * (3 - 2 * k); };
const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
/** How the door leans beside the doorway: u from where he stands to tear it off, u its middle is up, and radians it leans (tools/sprites-3d/oath_moves.py LEANS, at his size). */
const LEANS = { off: 1.84, up: 1.84, by: 0.157 } as const;
/** s in which it comes from there into his hands, and s in which it falls as he does; u from him that it lies then. */
const COMES = 0.14, DROPS = 0.55, LIES = 5.3;
/** Where the horn lies: u from the middle of the way out; s it flies there, and u up it goes. */
const HORN = { ...HORN_LIES, flies: TEARS.horn - TEARS.flung, arc: 7 } as const;
/** u up that the grip of his sword is as it stands in the ground. */
const GRIP = 2.35;
/** How the horn lies in Yrsa's fist: along her sword's grip, its bell away from her. */
const KEPT = { at: new THREE.Vector3(0, 0.02, 0), turn: new THREE.Euler(0, Math.PI / 2, 0) } as const;

export class OathSlab {
  readonly group = new THREE.Group();
  private readonly door: THREE.Mesh;
  private sword: THREE.Object3D | null = null;
  private horn: THREE.Object3D | null = null;
  /** Where the door was as he last held it, and the horn as he let it go. */
  private readonly from = { at: new THREE.Vector3(), q: new THREE.Quaternion(), known: false };
  private readonly thrown = { at: new THREE.Vector3(), known: false };
  private readonly at = new THREE.Vector3(); private readonly q = new THREE.Quaternion(); private readonly s = new THREE.Vector3();
  /** What has made its dust: the last blow, and s when the run's was last made. */
  private blow = { move: 0, t: 0 }; private ran = 0; private torn = 9; private fell = 9; private picked = false;

  constructor(private readonly thuds: Thuds) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }); moodLit(m);
    this.door = new THREE.Mesh(doorShape(), m); this.door.castShadow = this.door.receiveShadow = true; this.door.raycast = () => {}; this.group.add(this.door);
  }
  /** A copy of what he holds, to stand or lie by itself. */
  private own(o: THREE.Object3D | null): THREE.Object3D | null {
    if (!o) return null;
    const c = o.clone(true); c.position.set(0, 0, 0); c.quaternion.identity(); o.getWorldScale(c.scale); c.visible = true;
    const holder = new THREE.Group(); holder.add(c); holder.visible = false; holder.traverse((x) => { x.raycast = () => {}; x.castShadow = true; x.visible = x === holder ? x.visible : true; }); this.group.add(holder);
    return holder;
  }

  sync(w: World, alpha: number, drawnAt: (i: number) => readonly [number, number], ground: Ground, held: Held): void {
    const now = oathNow(w)!, { barrow, out } = oathSite(w), t = (w.clock[0] + alpha) / 60, king = now.king, b = w.bodies, P = OATH_PHASE;
    this.sword ??= king >= 0 ? this.own(held(king, 'king-sword')) : null; this.horn ??= king >= 0 ? this.own(held(king, 'horn')) : null;
    const tears = now.phase === P.tears ? tearsAt(w, alpha) : -1, ended = now.phase === P.ended, has = now.phase === P.door || now.phase === P.goes || now.phase === P.graves, foot = ground(barrow.x + DOOR_AT.x, barrow.y + DOOR_AT.y).clone();
    // ---- the door ----
    const hand = king >= 0 && (has || tears >= TEARS.torn) ? held(king, 'slab') : null, d = this.door;
    d.position.set(foot.x, foot.y + LEANS.up, foot.z - LEANS.off); d.quaternion.setFromEuler(new THREE.Euler(0, Math.PI, 0)).multiply(this.q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), LEANS.by));
    if (hand) {
      hand.matrixWorld.decompose(this.at, this.q, this.s);
      const k = has ? 1 : smooth((tears - TEARS.torn) / COMES);
      d.position.lerp(this.at, k); d.quaternion.slerp(this.q, k);
      this.from.at.copy(d.position); this.from.q.copy(d.quaternion); this.from.known = true;
    } else if (ended && king >= 0) {
      // out of his hands, down on its face before him
      const [x, y] = drawnAt(king), a = b.face[king] * TAU, g = ground(x + Math.cos(a) * LIES, y + Math.sin(a) * LIES), k = now.stage > 0 ? 1 : clamp((now.t + alpha) / 60 / DROPS), flat = this.q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0)).premultiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2 - a));
      if (!this.from.known) { this.from.at.set(x + Math.cos(a) * 1.5, g.y + 2.4, y + Math.sin(a) * 1.5); this.from.q.setFromAxisAngle(UP, Math.PI / 2 - a); }
      d.position.lerpVectors(this.from.at, this.at.set(g.x, g.y + SLAB_SIZE.thick / 2 + 0.05, g.z), k); d.position.y = this.from.at.y + (this.at.y - this.from.at.y) * k * k; d.quaternion.slerpQuaternions(this.from.q, flat, k * k);
      if (k >= 1 && this.fell < 1) this.thuds.add(this.at.clone(), t, 1.7);
      this.fell = k;
    } else this.from.known = false;
    if (!ended) this.fell = has ? 0 : 9;
    // the dust: as it breaks loose, as its foot comes down, as it strikes, and behind him as he runs with it
    for (const [s, x, big] of [[TEARS.torn, -LEANS.off, 1.5], [TEARS.down, 1.6, 1.3]] as const) if (tears >= s && this.torn < s) this.thuds.add(this.at.set(foot.x, foot.y, foot.z + x).clone(), t, big, true);
    this.torn = tears >= 0 ? tears : 9;
    const does = slabNow(w);
    if (does && king >= 0) {
      const [x, y] = drawnAt(king), a = b.face[king] * TAU, c = Math.cos(a), s = Math.sin(a);
      if (does.how && does.move === this.blow.move && this.blow.t < does.how.winds && does.t >= does.how.winds) this.thuds.add(ground(x + c * 2.7, y + s * 2.7).clone(), t, does.move === 1 ? 1.35 : 1, does.move === 1);
      this.blow = { move: does.move, t: does.t };
      if (does.rushes && t - this.ran > 0.13) { this.ran = t; this.thuds.add(ground(x - c * 0.4, y - s * 0.4).clone(), t, 0.75); }
    }
    if (t < this.ran) this.ran = 0;
    // ---- his sword, stood up beside him on the barrow, or before it ----
    const up = now.phase === P.march, left = now.round === 3 && (tears < 0 || tears >= TEARS.sword) && now.phase !== P.waits;
    if (this.sword) {
      this.sword.visible = up || left;
      const g = ground(barrow.x + (up ? 2 : DOOR_AT.x - 1.9), barrow.y + (up ? -1.4 : DOOR_AT.y + 0.7)), age = up ? now.t / 60 : left && tears >= 0 ? tears - TEARS.sword : 1, high = up ? PERCH : 0;
      this.sword.position.set(g.x, g.y + high + GRIP + 0.9 * (1 - smooth(age / 0.12)), g.z); this.sword.rotation.set(Math.PI + 0.06, 0.5, 0.1);
    }
    // ---- his horn ----
    if (!this.horn) return;
    const yrsa = now.yrsa, lies = ground(out.x + HORN.x, out.y + HORN.y), flying = tears - TEARS.flung;
    if (tears >= 0 && flying < 0 && king >= 0) { const o = held(king, 'horn'); if (o) { o.getWorldPosition(this.thrown.at); this.thrown.known = true; } }
    if (!ended) this.picked = false; else if (yrsa >= 0 && (now.stage > 0 || Math.hypot(b.x[yrsa] - out.x - HORN.x, b.y[yrsa] - out.y - HORN.y) < 1.8)) this.picked = true;
    this.horn.visible = now.round === 3 && now.phase !== P.waits && (tears < 0 || flying >= 0);
    if (!this.horn.visible) return;
    const fist = ended && this.picked && yrsa >= 0 ? held(yrsa, 'yrsa-sword') : null;
    if (fist) { fist.matrixWorld.decompose(this.horn.position, this.horn.quaternion, this.s); this.horn.position.add(KEPT.at); this.horn.quaternion.multiply(this.q.setFromEuler(KEPT.turn)); this.horn.scale.copy(ONE); return; }
    const k = tears >= 0 && this.thrown.known ? clamp(flying / HORN.flies) : 1;
    this.horn.position.lerpVectors(this.thrown.at, this.at.set(lies.x, lies.y + 0.22, lies.z), k); this.horn.position.y += 4 * HORN.arc * k * (1 - k); this.horn.rotation.set(Math.PI / 2 * 0.95 - (1 - k) * 14, 0.7, (1 - k) * 3);
  }
}
