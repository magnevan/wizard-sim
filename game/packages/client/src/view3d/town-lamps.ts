/**
 * The shadow town's lamps (sim trip.ts): an iron street lamp, dark or burning, and the pool of light no shade comes into. The pool is
 * drawn as wide as the rule is, with a clear edge, so where it ends is where they stop. A dark one keeps an ember in its glass, so
 * it looks like something that would take a flame; Fire on it spreads light at its foot as it catches, and it bursts alight.
 * Read from the world each frame. why: design/2026-12-27-the-dark-town-tells-you
 */
import * as THREE from 'three';
import { MAX_LAMPS, TRIP, townLamp, townLampHeat, townLampLit, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { groundSheet, layOver } from './ground-sheet';
import { LANTERN } from './kit-scene';
import { kitModel } from '../world/kit-render';

/** s a lamp takes to come up to its full light. */
const RISES = 0.7;
const WARM = 0xffb45a;
/** u wide the glow round a burning lantern is. */
const HALO = 3.4;
/** A dark lamp's ember: u wide, how bright at its least and by how much more, and rad/s of its breath. */
const EMBER = { wide: 0.9, dim: 0.2, more: 0.35, breath: 2.1 };
/** While Fire is on it: how much of the pool there is just before it catches, as a share of its width and of its light. As it catches: × the halo's size at most, and how fast that is over (per s). */
const CATCH = { wide: 0.45, light: 0.5, burst: 2.6, over: 3.2 };

function glow(stops: readonly (readonly [number, number])[]): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 63);   // (nothing in its outermost pixels, which go on past its edge)
  for (const [at, a] of stops) r.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

interface Lamp { stand: THREE.Group; pool: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; halo: THREE.Sprite; k: number; lit: boolean; burst: number }

export class TownLamps {
  private group = tag(new THREE.Group(), 'props');
  private lamps: Lamp[] = [];
  private t = 0;
  constructor(private parent: THREE.Object3D) { this.group.name = 'town-lamps'; }

  hide(): void { this.group.removeFromParent(); }

  private make(): Lamp | null {
    const model = kitModel('iron-street-lamp');
    if (!model) return null;
    const stand = new THREE.Group(), light = { color: WARM, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    stand.add(model);
    const pool = new THREE.Mesh(groundSheet(TRIP.town.light * 2), new THREE.MeshBasicMaterial({ ...light, map: glow([[0, 0.85], [0.35, 0.52], [0.7, 0.3], [0.88, 0.2], [0.94, 0.24], [0.985, 0.07], [1, 0]]) }));
    pool.position.y = 0.02; pool.material.map!.center.set(0.5, 0.5);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ ...light, map: glow([[0, 1], [0.22, 0.9], [0.5, 0.25], [1, 0]]) }));
    halo.position.set(...LANTERN['dress.iron-street-lamp']); 
    pool.raycast = halo.raycast = () => {};
    stand.add(pool, halo);
    this.group.add(stand);
    return { stand, pool, halo, k: 0, lit: true, burst: 0 };
  }

  sync(w: World, t: number, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.group.parent) this.parent.add(this.group);
    const dt = Math.min(0.1, Math.max(0, t - this.t));
    this.t = t;
    for (let n = 0; n < MAX_LAMPS; n++) {
      const m = townLamp(w, n);
      if (!m) { if (this.lamps[n]) this.lamps[n].stand.visible = false; continue; }
      const l = (this.lamps[n] ??= this.make()!);
      if (!l) return;
      // (each time: the next land's lamps stand elsewhere)
      l.stand.visible = true; l.stand.position.copy(ground(m.x, m.y)); layOver(l.pool.geometry, l.stand.position);
      const lit = townLampLit(w, n), heat = lit ? 0 : townLampHeat(w, n);
      if (lit && !l.lit) l.burst = 1;
      l.lit = lit; l.burst = Math.max(0, l.burst - dt * CATCH.over);
      l.k = Math.max(0, Math.min(1, l.k + (lit ? dt : -dt) / RISES));
      const flick = 0.94 + 0.06 * Math.sin(t * 9 + n * 2.1) * Math.sin(t * 5.3 + n), out = 1 - (1 - l.k) ** 3;
      // (the fights to rate stand in this street too, where no Fire lights them)
      const ember = !w.trip ? 0 : (1 - l.k) * (EMBER.dim + EMBER.more * (0.5 + 0.5 * Math.sin(t * EMBER.breath + n * 1.7)));
      const glows = Math.max(l.k, heat, ember);
      l.pool.visible = l.k > 0 || heat > 0; l.halo.visible = true;
      // (the sheet lies still on the ground and the light spreads over it)
      l.pool.material.map!.repeat.setScalar(63 / 64 / Math.max(0.02, out, CATCH.wide * heat));
      l.pool.material.opacity = 0.62 * Math.max(l.k, CATCH.light * heat) * flick;
      l.halo.scale.setScalar((EMBER.wide + (HALO - EMBER.wide) * Math.max(l.k, heat)) * (1 + (CATCH.burst - 1) * l.burst * l.burst));
      l.halo.material.opacity = glows * flick;
    }
  }
}
