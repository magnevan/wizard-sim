import { expect, it } from 'vitest';
import { breakLoose, createWorld, endDrum, folkBeat, loadRoom } from '@wizard-sim/sim';

it("the yard's soldiers go by the drum: at work, scared while it is loose, resting after", async () => {
  await loadRoom('drum');
  const w = createWorld(7, 1, { room: 'drum' });
  expect(folkBeat(w)).toBe('calm');
  breakLoose(w);
  expect(folkBeat(w)).toBe('loose');
  endDrum(w);
  expect(folkBeat(w)).toBe('over');
});
