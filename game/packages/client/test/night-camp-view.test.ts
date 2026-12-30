// The likeness of a camp under the cursor of whoever picks a place for it (view3d/night-camp.ts).
import { expect, it } from 'vitest';
import * as THREE from 'three';
import { CAMP_PRESS, HOLD, MAX_SEATS, NIGHT_PHASE, NO_INPUT, campAhead, createWorld, loadRoom, step } from '@wizard-sim/sim';
import { NightCampView } from '../src/view3d/night-camp';

it('shows from the camp key on, before any fire burns, to nobody but the one who holds it, and goes with the key', async () => {
  await loadRoom('trip4');
  const w = createWorld(3, 2, { room: 'trip4' }), scene = new THREE.Scene(), camp = new NightCampView(scene), ground = (x: number, y: number) => new THREE.Vector3(x, 0, y);
  const key = (): void => { step(w, Array.from({ length: MAX_SEATS }, (_, s) => ({ ...NO_INPUT, aimX: 1, press0: s ? 0 : CAMP_PRESS }))); };
  const seen = (seat: number): boolean => { camp.draw(w, w.clock[0] / 60, 1 / 60, (s) => s === seat, ground); let n = 0; scene.traverseVisible((o) => { if (o instanceof THREE.Mesh) n++; }); return n > 0; };
  expect(seen(0)).toBe(false);
  key();
  expect([w.night!.hold[0], campAhead(w) !== undefined]).toEqual([HOLD.camp, true]);
  expect([seen(0), seen(1), seen(0)]).toEqual([true, false, true]);
  camp.hide(); expect(scene.children.some((o) => o.visible)).toBe(false);
  key(); expect(seen(0)).toBe(false);
});

it('shows one post of a cord of bells until it is drawn out, and lights up what the use button would take', async () => {
  await loadRoom('trip4');
  const w = createWorld(3, 1, { room: 'trip4' }), n = w.night!, b = w.bodies, scene = new THREE.Scene(), camp = new NightCampView(scene), ground = (x: number, y: number) => new THREE.Vector3(x, 0, y);
  n.state[0] = NIGHT_PHASE.lit; n.at[0] = b.x[0]; n.at[1] = b.y[0] - 6;
  /** Meshes of the pale likeness, by their material: nothing else is see-through here. */
  const pale = (): number => { camp.draw(w, w.clock[0] / 60, 1 / 60, () => true, ground); let k = 0; scene.traverseVisible((o) => { if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshBasicMaterial && o.material.transparent && o.renderOrder === 4) k++; }); return k; };
  expect(pale()).toBe(0);
  n.hold[0] = HOLD.bell; n.aim[1] = 3;
  expect(pale()).toBe(1);
  n.drag[0] = 1; n.from[0] = b.x[0] - 3; n.from[1] = b.y[0] + 3;
  expect(pale()).toBeGreaterThan(4); // (two posts, the cord and its bells)
  n.hold[0] = n.drag[0] = HOLD.none; n.trap[0] = HOLD.snare; n.trapAt[0] = b.x[0]; n.trapAt[1] = b.y[0] + 1;
  expect(pale()).toBeGreaterThan(1);
  n.trapAt[1] = b.y[0] + 30;
  expect(pale()).toBe(0);
});
