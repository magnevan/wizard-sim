/** The goblins' war wagon on the snow. */
import { warBodyFx } from '../war-people';
import { WarWagonView } from '../war-wagon';
import type { Story } from './story';

export const sledgeStory: Story = (s) => {
  let war: WarWagonView | null = null;
  return {
    bodyFx: (w, i, _alpha, more) => warBodyFx(w, i, more),
    sync(w, f) { if (w.sledge) (war ??= new WarWagonView(s.scene)).sync(w, f.alpha, f.at, f.ground, s.bodies, s.camera.target); else war?.hide(); },
  };
};
