/** The drowned village: the lake and its Landlord, and his den. */
import { moment } from '@wizard-sim/sim';
import { DenView, denInView } from '../den';
import { LakeView, lakeInView } from '../lake';
import { LakeLook, lordBodyFx } from '../lord-moves';
import type { Story } from './story';

export const lakeStory: Story = (s) => {
  let lake: LakeView | null = null, den: DenView | null = null, look = new LakeLook();
  const held = (i: number, name: string) => s.bodies.held(i, name);
  return {
    // (while everybody stands still for him, he does what that moment has him do: moment-view.ts)
    bodyFx: (w, i, alpha, _more, x, y) => (moment(w)?.by === i ? null : lordBodyFx(w, i, alpha, x, y)),
    lean: (w, cx, cy, dt) => look.frame(w, cx, cy, dt),
    startOver: () => { look = new LakeLook(); },
    sync(w, f) {
      const eye = s.camera.target, { wade } = f;
      if (w.lake && wade && denInView(w, eye)) (den ??= new DenView(s.scene)).sync(w, f.alpha, f.ground, (x, y) => wade.faceAt(w, x, y)); else den?.hide();
      if (w.lake && lakeInView(w, eye)) (lake ??= new LakeView(s.scene, s.through)).sync(w, f.alpha, f.ground, s.renderer.toneMappingExposure, s.renderer.domElement.height, held); else lake?.hide();
    },
  };
};
