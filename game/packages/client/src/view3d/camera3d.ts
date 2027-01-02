/**
 * The 3D game camera (the port's decision 5): the kit's game camera, perspective with a narrow 28 degree lens, 46
 * degrees down, from the south, never turning, so north is up the screen and W walks north. It follows the local seats'
 * middle: one local wizard is followed, several on one screen (couch co-op) share
 * it aimed at their middle, easing toward the spot.
 *
 * Its distance is `viewH`: the u of ground the view shows top to bottom at the target (the ground's depth, as the lab
 * pages count it: dist = viewH sin(pitch) / (2 tan(fov / 2))).
 *
 * Sim <-> scene: scene-map.ts. Heights come from the scene's own ground (kit-scene.ts), since the sim has none yet.
 */
import * as THREE from 'three';
import { rayTag, type World } from '@wizard-sim/sim';
import type { ViewCamera } from '../game-view';
import type { KitScene } from './kit-scene';
import { sceneX, sceneZ, simX, simY } from './scene-map';

export const FOV = 28;
export const PITCH = THREE.MathUtils.degToRad(46);
/**
 * The default ground height in view (u); `?cam=` overrides it.
 */
export const VIEW_H = 30;

/** The camera kick's rise (s). */
const KICK_IN = 0.035;

export class Camera3D implements ViewCamera {
  readonly cam = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.5, 600);
  viewH = VIEW_H;
  /** A multiple of viewH for a moment (a lookout's pull-out, lookout.ts); 1 at rest. */
  pull = 1;
  /** How steeply it looks down (radians), about the same target from the same distance: PITCH but by a camp's fire (camp-look.ts). */
  pitch = PITCH;
  /** The scene point aimed at (x, z, u) and its ground height (y). */
  readonly target = new THREE.Vector3();
  /** The height (u) the cursor falls back to when its ray meets no walkable ground: the local wizard's. */
  fallbackY = 0;
  private sw = 1;
  private sh = 1;
  private placed = false;
  private ndc = new THREE.Vector2();
  private rc = new THREE.Raycaster();
  private v = new THREE.Vector3();

  constructor(private kit: Pick<KitScene, 'heightAt' | 'hitGround' | 'loadedAt'>) {}

  resize(w: number, h: number): void {
    this.sw = Math.max(1, w); this.sh = Math.max(1, h);
    this.cam.aspect = this.sw / this.sh; this.cam.updateProjectionMatrix();
  }

  /** A kick along a heavy blow's line (hitstop.ts): its direction (scene x, z), size (u) and age (real s). */
  private kickX = 0; private kickZ = 0; private kickAge = 9;
  /** A small jolt of the view along a blow's direction (scene x, z, a unit vector), `size` u at its peak. */
  kick(dx: number, dz: number, size: number): void { this.kickX = dx * size; this.kickZ = dz * size; this.kickAge = 0; }
  private jolts = 0;
  /** A shake with no direction of its own; a smaller one doesn't cut short what still goes on. */
  jolt(size: number): void {
    if (Math.abs(this.kickK()) * Math.hypot(this.kickX, this.kickZ) > size) return;
    const a = ++this.jolts * 2.4; this.kick(Math.cos(a), Math.sin(a), size);
  }
  /** The kick's offset now: out in KICK_IN s, then back over about 0.25 s with a small rebound. */
  private kickK(): number {
    const a = this.kickAge;
    if (a >= 0.35) return 0;
    return a < KICK_IN ? Math.sin((a / KICK_IN) * Math.PI / 2) : Math.exp(-(a - KICK_IN) * 14) * Math.cos((a - KICK_IN) * 18);
  }

  /** Forget where it was: the next follow() jumps. */
  reset(): void { this.placed = false; }

  /** Once a frame: aim at the middle of `spots` (sim points), easing; dt in real seconds. */
  follow(spots: readonly { x: number; y: number }[], dt: number): void {
    if (!spots.length) return;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of spots) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const tx = sceneX((x0 + x1) / 2), tz = sceneZ((y0 + y1) / 2);
    const g = this.kit.heightAt(tx, tz), ty = Number.isNaN(g) ? this.target.y : g;
    const k = this.placed ? 1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * 5) : 1;
    this.target.x += (tx - this.target.x) * k; this.target.z += (tz - this.target.z) * k;
    // height eases slower, so a step onto a flight doesn't bob the view
    this.target.y += (ty - this.target.y) * (this.placed ? k * 0.6 : 1);
    this.placed = true;
    this.kickAge += Math.max(0, dt);
    this.place();
  }

  /** Put the camera at its distance from the target (after follow, or after viewH changed). */
  place(): void {
    const dist = (this.span() * Math.sin(PITCH)) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    const k = this.kickK(), kx = this.kickX * k, kz = this.kickZ * k;
    this.cam.position.set(this.target.x + kx, this.target.y + Math.sin(this.pitch) * dist, this.target.z + Math.cos(this.pitch) * dist + kz);
    this.cam.lookAt(this.v.set(this.target.x + kx, this.target.y, this.target.z + kz));
    this.cam.updateMatrixWorld();
  }

  /** The u of ground shown top to bottom now: viewH, pulled out. */
  span(): number { return this.viewH * this.pull; }

  /** The cursor's ray dropped onto the walkable ground; with nothing walkable under it, onto the local wizard's level. */
  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    // the same cursor through the same view lands on the same ground: a frame's catch-up steps ask again and again
    const c = this.cam.position, k0 = this.kickK(), kx = this.kickX * k0, kz = this.kickZ * k0, key = this.aimKey;
    if (key[0] === sx && key[1] === sy && key[2] === c.x && key[3] === c.y && key[4] === c.z && key[5] === kx && key[6] === kz && key[7] === this.sw && key[8] === this.sh && key[9] === this.fallbackY && key[10] === this.kit.loadedAt) return { x: this.aimAt.x, y: this.aimAt.y };
    key[0] = sx; key[1] = sy; key[2] = c.x; key[3] = c.y; key[4] = c.z; key[5] = kx; key[6] = kz; key[7] = this.sw; key[8] = this.sh; key[9] = this.fallbackY; key[10] = this.kit.loadedAt;
    const p = this.groundUnder(sx, sy);
    this.aimAt.x = p.x; this.aimAt.y = p.y;
    return p;
  }
  /** screenToWorld's last question (cursor, camera, kick, size, fallback, scene) and answer. */
  private aimKey = new Float64Array(11).fill(NaN);
  private aimAt = { x: 0, y: 0 };

  /** How far along the cursor's ray (u) screenToWorld's last answer is. */
  private aimDist = Infinity;

  /** Which body a ray from the camera is on, `groundAt` u from the ground under it (view3d.ts, which knows how they are drawn). */
  pickBody: ((w: World, ray: THREE.Ray, groundAt: number, but: number, square: boolean) => number) | null = null;
  /** How far (u) a ray from the camera passes from wizard i as drawn, or the lotus they are in (view3d.ts). */
  missBody: ((w: World, i: number, ray: THREE.Ray) => number) | null = null;

  /** The body under the cursor as drawn, never `but` (the asker's own); -1 for the bare ground. `square`: near misses don't count. */
  bodyUnder(w: World, sx: number, sy: number, but: number, square = false): number {
    if (!this.pickBody) return -1;
    this.screenToWorld(sx, sy);
    return this.pickBody(w, this.rayThrough(sx, sy), this.aimDist, but, square);
  }

  /** How far (u) the cursor is off wizard i as drawn. */
  offBody(w: World, sx: number, sy: number, i: number): number { return this.missBody?.(w, i, this.rayThrough(sx, sy)) ?? Infinity; }

  /** The cursor's ray. The kick only translates the drawn view: it is cast from the unkicked camera, so a kick never moves the aim. */
  private rayThrough(sx: number, sy: number): THREE.Ray {
    this.ndc.set((sx / this.sw) * 2 - 1, 1 - (sy / this.sh) * 2);
    this.rc.setFromCamera(this.ndc, this.cam);
    const k = this.kickK();
    this.rc.ray.origin.x -= this.kickX * k; this.rc.ray.origin.z -= this.kickZ * k;
    return this.rc.ray;
  }

  private groundUnder(sx: number, sy: number): { x: number; y: number } {
    const r = this.rayThrough(sx, sy), was = rayTag('aim');
    let hit: THREE.Vector3 | null;
    try { hit = this.kit.hitGround(r); } finally { rayTag(was); }
    if (hit) { this.aimDist = hit.distanceTo(r.origin); return { x: simX(hit.x), y: simY(hit.z) }; }
    const t = Math.abs(r.direction.y) > 1e-6 ? (this.fallbackY - r.origin.y) / r.direction.y : 0;
    this.aimDist = Infinity;   // nothing there to hide a body
    r.at(Math.max(0, t), this.v);
    return { x: simX(this.v.x), y: simY(this.v.z) };
  }

  /** A sim point on the ground (at the scene's ground height there) -> CSS px on the canvas. */
  worldToScreen(x: number, y: number): { x: number; y: number } {
    const X = sceneX(x), Z = sceneZ(y), g = this.kit.heightAt(X, Z);
    return this.project(X, Number.isNaN(g) ? this.fallbackY : g, Z);
  }

  /** A scene point (u) -> CSS px on the canvas. */
  project(x: number, y: number, z: number): { x: number; y: number } {
    this.v.set(x, y, z).project(this.cam);
    return { x: (this.v.x + 1) / 2 * this.sw, y: (1 - this.v.y) / 2 * this.sh };
  }

  /** The level floor the local wizard stands on, as far as it is in view (scene x and z): its middle, and how far it goes to each side at the top and at the bottom of the screen. None when the horizon is in view. */
  floorSeen(): { x: number; top: number; bottom: number; halfTop: number; halfBottom: number } | undefined {
    const c = this.cam.position, at = [1, -1].map((ny) => {
      const d = this.v.set(1, ny, 0.5).unproject(this.cam).sub(c); if (d.y > -0.05 * d.length()) return undefined;
      const k = (this.target.y - c.y) / d.y; return [c.z + d.z * k, d.x * k] as const;
    });
    return at[0] && at[1] && { x: c.x, top: at[0][0], bottom: at[1][0], halfTop: at[0][1], halfBottom: at[1][1] };
  }

  /** Half the view's width at the target, in u (for the sound's pan). */
  halfWidth(): number {
    const dist = this.cam.position.distanceTo(this.target);
    return Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * dist * this.cam.aspect;
  }
}
