// The likeness of a camp under the cursor of whoever picks a place for it (view3d/night-camp.ts).
import { expect, it } from 'vitest';
import * as THREE from 'three';
import { CAMP_PRESS, HOLD, MAX_SEATS, NO_INPUT, campAhead, createWorld, loadRoom, step } from '@wizard-sim/sim';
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
