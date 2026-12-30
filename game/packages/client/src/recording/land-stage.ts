/**
 * What a recording is watched on once its landscape has been asked for: the game's whole view (view3d/view3d.ts) of the room the
 * fight was in, in place of the plain field (stage.ts). why: code/2026-12-30-recordings-are-replays
 */
import type { World } from '@wizard-sim/sim';
import { sceneOf } from '../view3d/kit-scene';
import { VIEW_H } from '../view3d/camera3d';
import { View3D } from '../view3d/view3d';
import { across, ZOOM, type Watched } from './stage';

export class LandStage implements Watched {
  private zoom = 1;
  /** The view's own clock (ms) runs with the fight's, so that slow motion slows all of it, and never back. */
  private at = 0;
  private last = 0;
  /** The scene that is up. */
  private up = '';
  private readonly view: View3D;

  constructor(private readonly host: HTMLElement) { this.view = new View3D(host, { art: true, hold: true }); this.view.hud.paint.watched = true; }

  /** Builds the room of `w` if it isn't up, and draws `w` a `frame` at a time until all that can be drawn there has compiled. */
  async load(w: World, frame: () => Promise<void>): Promise<void> {
    const scene = sceneOf(w.def.id) ?? 'court';
    if (scene === this.up) return;
    this.resize();
    await this.view.load(scene);
    this.up = scene;
    this.view.startOver(w);
    do { this.view.draw(w, 0); await frame(); } while (this.view.busy);
  }

  get renderer(): View3D['renderer'] { return this.view.renderer; }
  resize(): void { this.view.resize(Math.max(1, this.host.clientWidth), Math.max(1, this.host.clientHeight)); }
  begin(w: World, seat: number): void { this.view.setLocalSeat(seat); this.jumped(w); }
  jumped(w: World): void { this.view.startOver(w); this.view.bodies.startOver(); this.at = Math.max(performance.now(), this.at + 1000 / 60); this.last = w.clock[0]; }
  beforeStep(w: World): void { this.view.beforeStep(w); }
  afterStep(w: World): void { this.view.afterStep(w); }
  pass(): void { /* a fall that is passed over starts when it is first drawn */ }
  draw(w: World, alpha: number): void {
    this.view.camera.viewH = Math.max(VIEW_H, across(this.host.clientWidth / this.host.clientHeight)) / this.zoom;
    const now = w.clock[0] + alpha;
    this.at += Math.max(0, now - this.last) * (1000 / 60); this.last = now;
    this.view.draw(w, alpha, this.at);
  }
  zoomBy(k: number): void { this.zoom = Math.max(ZOOM[0], Math.min(ZOOM[1], this.zoom * k)); }
}
