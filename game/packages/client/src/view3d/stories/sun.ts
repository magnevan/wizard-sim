/** The spare sun in its pit, and its priest. */
import { SunView } from '../sun';
import { sunBodyFx } from '../sun-people';
import type { Story } from './story';

export const sunStory: Story = (s) => {
  let pit: SunView | null = null;
  return {
    bodyFx: (w, i, _alpha, more) => sunBodyFx(w, i, more),
    sync(w, f) { if (w.sun) (pit ??= new SunView(s.scene)).sync(w, f.alpha, f.at, f.ground, s.camera.target, s.glow); else pit?.hide(); },
  };
};
