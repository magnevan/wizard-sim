/**
 * Steam where a Water spray puts burning floor out (sim surfaces.ts quenchDrop, EV.quench): the same puff as a torch that
 * Water beat (torchbearers.ts), one for each patch the sim tells of.
 */
import * as THREE from 'three';
import { EV, type World } from '@wizard-sim/sim';
import { PUFFS, PUFF_PLACES, STEAM_LOOK, STEAM_MOTION } from '../torchbearers';
import { ParticleBatch } from './particles';
import { TickList } from './tick-list';

/** s a puff is kept. */
const LIFE = 1.7;

interface Puff { tick: number; x: number; y: number }

export class QuenchFx {
  readonly group = new THREE.Group();
  private readonly list = new TickList<Puff>((p) => p, () => LIFE);
  private readonly at = Array.from({ length: PUFF_PLACES }, () => new THREE.Vector4());
  private readonly steam = new ParticleBatch({ motion: STEAM_MOTION, look: STEAM_LOOK, uniforms: { uPuff: { value: this.at }, uTime: { value: 0 } }, cap: PUFF_PLACES * PUFFS, soft: 0.25, order: 4 });

  constructor(private readonly heightAt: (x: number, y: number) => number) {
    this.steam.mesh.name = 'quench.steam';
    this.steam.count = 0;
    this.group.add(this.steam.mesh);
  }

  afterStep(w: World): void {
    const tick = w.clock[0];
    for (const e of w.events) if (e.kind === 'note' && e.ev === EV.quench && !this.list.some((p) => p.tick === tick && p.x === e.x && p.y === e.y)) this.list.push({ tick, x: e.x, y: e.y });
    if (this.list.length) this.list.prune(tick);
  }

  rewind(tick: number): void { this.list.rewind(tick); }
  reset(): void { this.list.reset(); this.steam.count = 0; }

  /** Draw at time t (s, the sim clock): the newest, as many as the shader holds. */
  update(t: number): void {
    const live = this.list.items.slice(-PUFF_PLACES);
    for (let i = 0; i < PUFF_PLACES; i++) {
      const p = live[i];
      if (p) this.at[i].set(p.x, this.heightAt(p.x, p.y), p.y, Math.max(0, t - p.tick / 60)); else this.at[i].w = 99;
    }
    this.steam.count = live.length ? PUFF_PLACES * PUFFS : 0;
    this.steam.u.uTime.value = t;
  }

  dispose(): void { this.steam.dispose(); }
}
