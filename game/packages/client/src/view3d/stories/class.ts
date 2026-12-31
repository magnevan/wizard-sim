/** Vidar's evening class at the mine. */
import { classBodyFx } from '../class-people';
import { ClassLook, ClassView } from '../class-view';
import type { Story } from './story';

export const classStory: Story = (s) => {
  let view: ClassView | null = null, look = new ClassLook();
  return {
    bodyFx: (w, i, _alpha, more) => classBodyFx(w, i, more),
    lean: (w, cx, cy, dt) => look.frame(w, cx, cy, dt),
    startOver: () => { look = new ClassLook(); },
    sync(w, f) { if (w.klass) (view ??= new ClassView(s.scene, s.glow)).sync(w, f.alpha, f.at, f.ground, s.bodies, s.camera.target); else view?.hide(); },
  };
};
