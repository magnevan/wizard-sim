/** The long furrow: the ox and what he draws, and the yard where the yoke is fought over. (Its goblins on the load: furrow-fx.ts, still in view3d.ts's own list, after everybody who comes first there.) */
import { FurrowView } from '../furrow';
import { FurrowYardView, YardLook } from '../furrow-yard';
import type { Story } from './story';

export const furrowStory: Story = (s) => {
  let land: FurrowView | null = null, yard: FurrowYardView | null = null, look = new YardLook();
  return {
    lean: (w, cx, cy, dt) => look.frame(w, cx, cy, dt),
    startOver: () => { look = new YardLook(); },
    sync(w, f) {
      if (w.ox) (land ??= new FurrowView(s.scene, s.glow)).sync(w, f.alpha, f.dt, f.at, f.ground, s.camera); else land?.hide();
      if (w.yoke && land) (yard ??= new FurrowYardView(s.scene, land.ox, s.glow)).sync(w, f.alpha, f.dt, f.at, f.ground); else yard?.hide();
    },
  };
};
