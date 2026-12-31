/** The white stag: its glade and herd, its three moments, and on the road what the night echoes and the marks it leaves. */
import { sceneOf } from '../kit-scene';
import { NightEchoes } from '../night-echoes';
import { simX, simY } from '../scene-map';
import { StagView } from '../stag';
import { StagMarks } from '../stag-marks';
import { StagMagic } from '../stag-moments';
import type { Story } from './story';

export const stagStory: Story = (s) => {
  let glade: StagView | null = null, echoes: NightEchoes | null = null, marks: StagMarks | null = null, magic: StagMagic | null = null;
  return {
    sync(w, f) {
      const eye = s.camera.target;
      if (w.stag) (glade ??= new StagView(s.scene)).sync(w, f.alpha, f.at, f.ground, eye, f.more); else glade?.hide();
      if (w.stag && w.trip) (echoes ??= new NightEchoes(s.scene)).sync(w, f.alpha, f.ground, { x: simX(eye.x), y: simY(eye.z) }); else echoes?.hide();
      if (w.stag && w.trip && s.kit.name === sceneOf(w.def.id)) (marks ??= new StagMarks(s.scene)).sync(w, s.kit.data, f.ground); else marks?.hide();
      if (w.stag && f.onRoad) magic ??= new StagMagic(s.fx, s.later);
      magic?.sync(w, f.dt, f.more, f.ground, s.glow);   // (also once its land is left: what is over dies away by itself)
    },
  };
};
