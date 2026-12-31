/** The supper bell: the troll's yard, the pot and the arches. */
import * as THREE from 'three';
import { bellBodyFx } from '../bell-people';
import { BellView } from '../bell-place';
import { simX, simY } from '../scene-map';
import type { Story } from './story';

export const bellStory: Story = (s) => {
  let yard: BellView | null = null;
  const headAt = (i: number) => (s.bodies.boneAt(i, 'HatTop') ?? s.bodies.boneAt(i, 'head_end'))?.getWorldPosition(new THREE.Vector3()) ?? null;
  return {
    bodyFx: (w, i, _alpha, more) => bellBodyFx(w, i, more),
    sync(w, f) {
      const eye = s.camera.target;
      if (w.bell) (yard ??= new BellView(s.scene)).sync(w, f.alpha, f.at, f.ground, headAt, s.kit.occluders, { x: simX(eye.x), y: simY(eye.z) }); else yard?.hide();
    },
  };
};
