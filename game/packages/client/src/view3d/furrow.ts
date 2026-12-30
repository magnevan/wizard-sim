/**
 * The ox who follows a bell, drawn (sim ox.ts, carry.ts, furrow.ts): him, the furrow behind him, the bell on whoever has it, on the
 * ground or on its hook, and the log fences whole and broken. All of it is read from the world, so a rollback and a late joiner see the same.
 */
import * as THREE from 'three';
import { KIND, MAX_BODIES, MAX_SEATS, THING, bellTaken, isFurrowLand, isOx, moment, oxHomeAt, logFences, markerOf, oxNow, thingOf, YOKE_PHASE, yokeNow, type World } from '@wizard-sim/sim';
import bellUrl from '../../../../content/assets/ox/bell.glb?url';
import { tag } from '../census';
import { modelLoader } from '../world/gltf';
import { moodLit } from '../world/mood';
import type { Camera3D } from './camera3d';
import { FernsView, smooth } from './furrow-ferns';
import { FurrowBirds } from './furrow-birds';
import { OldFurrow } from './old-furrow';
import { FurrowThings } from './furrow-things';
import type { Glow } from './fx/lights';
import { hash } from './fx/math';
import { OxModel } from './ox-model';

type Ground = (x: number, y: number) => THREE.Vector3;
/** u over the ground that the bell hangs on a wizard's back and on its hook, u behind a wizard's middle and to their left, and its size there. */
const BELT = 1.0, HOOK = 2.5, BEHIND = 0.45, ASIDE = 0.5, CARRIED = 0.7;
/** u from the bell's rim up to where it hangs, and how much it shines of itself, so that it is found in the grass. */
const RIM = 0.88, SHINES = 0.35;
/** A goblin has it at the end of a pole over his shoulder, clear of the ferns, so that he is told from the others: u up to the pole's end, and u from his middle back to it. */
const POLE = { up: 3.1, back: 0.75, hand: 1.0, ahead: 0.45 } as const;
/** How thick he is to a line of sight, how high over the ground a wizard is looked for (waist and hat: while either shows he stays solid), and his back's middle, u. */
const THICK = 1.7, SEEN = [1.2, 2.6] as const, HIS_BACK = 3.2;
/** s a broken fence takes to fall. */
const FALLS = 0.5;
/** s that all the ferns of a land take to go brown and sink once the ox is home. */
const SINK = 14;
/** How high his own ferns get, u, once the yoke is fought: those that creep after his legs are to be told from them, and with the yoke gone they are done. And their most on the road. */
const TRODDEN = 0.25, GROWN = 5;

interface Fence { rails: THREE.Mesh[]; posts: THREE.Mesh[] }

export class FurrowView {
  private readonly group = tag(new THREE.Group(), 'props');
  readonly ox = new OxModel();
  private readonly ferns = new FernsView();
  /** The furrow from before the party came, on a land that has one. */
  private old: OldFurrow | null = null;
  private birds: FurrowBirds | null = null;
  private things: FurrowThings | null = null;
  private most = GROWN;
  private readonly bell = new THREE.Group();
  private readonly pole = new THREE.Group();
  private readonly hook = new THREE.Group();
  private readonly fences: Fence[] = [];
  private readonly wood = new THREE.MeshStandardMaterial({ color: 0x8b6a45, roughness: 1 });
  private readonly line = new THREE.Line3();

  constructor(private readonly parent: THREE.Object3D, private readonly glow: Glow) {
    this.group.name = 'furrow';
    tag(this.ox.group, 'bodies'); tag(this.ferns.group, 'foliage');
    void modelLoader().loadAsync(bellUrl).then(({ scene, asset }) => {
      scene.scale.setScalar((asset.extras as { scale: number }).scale); scene.position.y = -RIM;
      scene.traverse((m) => { const x = m as THREE.Mesh; x.castShadow = x.receiveShadow = true; x.raycast = () => {}; if (x.isMesh) { const mat = x.material as THREE.MeshStandardMaterial; mat.emissive.set(0xffffff); mat.emissiveMap = mat.map; mat.emissiveIntensity = SHINES; moodLit(mat); } });
      this.bell.add(scene);
    }).catch((e) => console.warn('no bell to draw', e));
    const beam = (l: number, r: number, x: number, y: number, lies = false): void => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, l, 8), this.wood); m.position.set(x, y, 0); if (lies) m.rotation.z = Math.PI / 2; this.hook.add(m); };
    beam(3.4, 0.17, 1.3, 1.7); beam(1.7, 0.12, 0.6, 3.1, true); beam(0.5, 0.05, 0, 2.85);
    this.hook.traverse((m) => { m.castShadow = m.receiveShadow = true; m.raycast = () => {}; });
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1, 6).translate(0, 0.5, 0), this.wood);
    stick.castShadow = true; stick.raycast = () => {}; stick.scale.y = Math.hypot(POLE.up - POLE.hand, POLE.back + POLE.ahead) + 0.1;
    stick.rotation.z = Math.atan2(POLE.back + POLE.ahead, POLE.up - POLE.hand); this.pole.add(stick);
    this.group.add(this.ox.group, this.ferns.group, this.bell, this.pole, this.hook);
  }

  sync(w: World, alpha: number, dt: number, drawnAt: (i: number) => readonly [number, number], ground: Ground, camera: Camera3D): void {
    const o = oxNow(w);
    if (!o) { this.hide(); return; }
    if (!this.group.parent) this.parent.add(this.group);
    const b = w.bodies, t = (w.clock[0] + alpha) / 60, back = o.bodies.map((i) => (i >= 0 ? drawnAt(i) : o.chest)), at = back.map(([x, y]) => ground(x, y).clone());
    const keep: [number, number, number][] = [];
    let hidden = false;
    for (let i = 0; i < MAX_BODIES; i++) {
      if (!b.kind[i] || isOx(w, i)) continue;
      const [x, y] = drawnAt(i); keep.push([x, y, b.r[i]]);
      if (b.kind[i] === KIND.wizard) hidden ||= this.hides(at, ground(x, y).clone(), camera.cam.position);
    }
    const acts = moment(w);
    this.ox.pose(o, at, alpha, t, dt, hidden, acts && acts.by === o.bodies[0] ? acts.t : undefined);
    const bell = thingOf(w, THING.bell);
    this.bell.visible = !!bell; this.pole.visible = false;
    if (bell) this.hang(w, bell, t, drawnAt, ground);
    if (bell && bell.by < 0) keep.push([bell.x, bell.y, 0.4]);
    this.most += Math.max(-dt * 2.5, ((yokeNow(w)?.phase ?? YOKE_PHASE.waits) === YOKE_PHASE.waits ? GROWN : TRODDEN) - this.most);
    // (and nothing grows through him)
    for (const [x, y] of back) keep.push([x, y, 1.2]);
    const mid = [camera.target.x - at[0].x + back[0][0], camera.target.z - at[0].z + back[0][1]] as const, home = oxHomeAt(w), sunk = home < 0 ? 0 : smooth(0, SINK, t - home / 60);
    this.ferns.sync(w, alpha, dt, mid, keep, ground, this.most, sunk);
    if (isFurrowLand(w)) { if (this.old?.def !== w.def) { this.old?.dispose(); this.old = new OldFurrow(w, this.group, ground); } this.old.sync(w, dt, mid, keep, sunk); (this.birds ??= new FurrowBirds(this.group)).sync(t, camera.target, at[0], !bellTaken(w)); } else if (this.old) { this.old.dispose(); this.birds?.dispose(); this.old = this.birds = null; }
    if (isFurrowLand(w)) (this.things ??= new FurrowThings(this.group, this.glow)).sync(w, t, camera.target, ground, sunk); else this.things?.hide();
    this.fence(w, t, ground);
    const h = markerOf(w.def, 'hook-0');
    this.hook.visible = !!h;
    if (h) this.hook.position.copy(ground(h.x, h.y));
  }

  /** Does he stand between the camera and all of a wizard? */
  private hides(at: readonly THREE.Vector3[], feet: THREE.Vector3, eye: THREE.Vector3): boolean {
    this.line.end.copy(eye);
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    return SEEN.every((up) => { this.line.start.copy(feet); this.line.start.y += up; return at.some((c, k) => { p.copy(c).lerp(at[Math.min(k + 1, at.length - 1)], 0.5); return [c, p].some((s) => { q.copy(s); q.y += HIS_BACK; const u = this.line.closestPointToPointParameter(q, true); return u > 0 && this.line.at(u, new THREE.Vector3()).distanceTo(q) < THICK; }); }); });
  }

  private hang(w: World, bell: { x: number; y: number; by: number; fixed: boolean }, t: number, drawnAt: (i: number) => readonly [number, number], ground: Ground): void {
    const falls = bell.by >= MAX_SEATS && w.bodies.down[bell.by] > 0, goblin = bell.by >= MAX_SEATS && !falls;
    this.pole.visible = goblin;
    this.bell.scale.setScalar(bell.by >= 0 && bell.by < MAX_SEATS ? CARRIED : 1);
    if (goblin) {
      const [x, y] = drawnAt(bell.by), a = w.bodies.face[bell.by] * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), walks = Math.hypot(w.bodies.vx[bell.by], w.bodies.vy[bell.by]) > 0.5, side = 0.28;
      const foot = ground(x, y).y;
      this.pole.position.set(0, 0, 0).copy(ground(x + c * POLE.ahead + s * side, y + s * POLE.ahead - c * side)).setY(foot + POLE.hand); this.pole.rotation.y = -a;
      this.bell.position.copy(ground(x - c * POLE.back + s * side, y - s * POLE.back - c * side)).setY(foot + POLE.up);
      this.bell.rotation.set(0, -a, Math.sin(t * (walks ? 9 : 2)) * (walks ? 0.35 : 0.06), 'YXZ');
    } else if (bell.by >= 0 && !falls) {
      const [x, y] = drawnAt(bell.by), a = w.bodies.face[bell.by] * Math.PI * 2, walks = Math.hypot(w.bodies.vx[bell.by], w.bodies.vy[bell.by]) > 0.5;
      this.bell.position.copy(ground(x - Math.cos(a) * BEHIND + Math.sin(a) * ASIDE, y - Math.sin(a) * BEHIND - Math.cos(a) * ASIDE)); this.bell.position.y += BELT + 0.6;
      this.bell.rotation.set(0, -a, Math.sin(t * (walks ? 11 : 2)) * (walks ? 0.3 : 0.05), 'YXZ');
    } else if (bell.fixed) { this.bell.position.copy(ground(bell.x, bell.y)); this.bell.position.y += HOOK; this.bell.rotation.set(0, 0, Math.sin(t * 3) * 0.12); }
    // (on the ground it stands on its rim, a little askew)
    else { this.bell.position.copy(ground(bell.x, bell.y)); this.bell.position.y += RIM + 0.03; this.bell.rotation.set(0, 0.6, 0.13); }
  }

  /** Three rails between posts; broken, they lie about where he went through. */
  private fence(w: World, t: number, ground: Ground): void {
    logFences(w).forEach((f, k) => {
      const long = Math.hypot(f.x2 - f.x1, f.y2 - f.y1), n = Math.max(1, Math.round(long / 4)), turn = Math.atan2(-(f.y2 - f.y1), f.x2 - f.x1);
      let have = this.fences[k];
      if (!have) {
        const piece = (g: THREE.BufferGeometry): THREE.Mesh => { const m = new THREE.Mesh(g, this.wood); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; this.group.add(m); return m; };
        have = this.fences[k] = { rails: Array.from({ length: n * 3 }, () => piece(new THREE.CylinderGeometry(0.17, 0.2, long / n + 0.3, 8).rotateZ(Math.PI / 2))), posts: Array.from({ length: n + 1 }, () => piece(new THREE.CylinderGeometry(0.2, 0.24, 2.3, 8))) };
      }
      const down = f.broke ? Math.max(0, Math.min(1, (t - f.broke / 60) / FALLS)) : 0, fall = down * down;
      have.posts.forEach((p, q) => { const u = q / n, end = q === 0 || q === n; p.position.copy(ground(f.x1 + (f.x2 - f.x1) * u, f.y1 + (f.y2 - f.y1) * u)); p.position.y += 1.15 - (end ? 0 : 0.8 * fall); p.rotation.set(0, turn, end ? 0 : 0, 'YXZ'); if (!end) p.rotation.x = 1.35 * fall; });
      have.rails.forEach((r, q) => {
        const u = (Math.floor(q / 3) + 0.5) / n, high = 0.6 + (q % 3) * 0.62, s = q * 3.7 + k, out = (0.4 + 2.2 * hash(s)) * down, x = f.x1 + (f.x2 - f.x1) * u, y = f.y1 + (f.y2 - f.y1) * u;
        // (they fall the way he walks: east)
        r.position.copy(ground(x + out, y + (hash(s + 1) - 0.5) * 2 * down)); r.position.y += high * (1 - fall) + 0.2 * fall;
        r.rotation.set(0, turn + (hash(s + 2) - 0.5) * 2.2 * down, (hash(s + 4) - 0.5) * 0.12 * down, 'YXZ');
      });
    });
  }

  /** Off the ox's room: what a land of his has of its own goes too. */
  hide(): void { this.group.removeFromParent(); this.old?.dispose(); this.birds?.dispose(); this.old = this.birds = null; }
}
