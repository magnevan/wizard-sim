/** The oath: King Sverre's hollow, his door and his march. */
import { OathLook, OathView } from '../oath';
import { oathBodyFx } from '../oath-people';
import type { Story } from './story';

export const oathStory: Story = (s) => {
  let hollow: OathView | null = null, look = new OathLook();
  const view = () => (hollow ??= new OathView(s.scene, s.fx, s.glow));
  const palm = (i: number, left?: boolean) => s.bodies.palm(i, left), held = (i: number, name: string) => s.bodies.held(i, name), bone = (i: number, name: string) => s.bodies.boneAt(i, name);
  return {
    bodyFx: (w, i, _alpha, more) => oathBodyFx(w, i, more),
    lean: (w, cx, cy, dt) => look.frame(w, cx, cy, dt),
    startOver: () => { look = new OathLook(); },
    afterStep(w) { if (w.oath) view().afterStep(w); },
    sync(w, f) { if (w.oath) view().sync(w, f.alpha, f.at, f.ground, palm, held, bone); else hollow?.hide(); },
  };
};
