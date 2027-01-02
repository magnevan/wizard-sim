import { expect, it } from 'vitest';
import { ARCH, CHALLENGES, FOE_ARCH, KIND, MAX_SEATS, createWorld, spawnEnemy } from '@wizard-sim/sim';
import { BodyTrack, foeModels, modelOf } from '../src/view3d/bodies-track';
import { foesAhead, foesOf } from '../src/view3d/foes-ahead';

it('whoever a fight can send is drawn with a model that was fetched ahead', () => {
  const w = createWorld(3, 1, { room: 'challenge' }), track = new BodyTrack(), missed = new Set<string>();
  for (const [name, arch] of Object.entries(FOE_ARCH)) for (let k = 0; k < 4; k++) {
    const i = spawnEnemy(w, arch, k * 3, 6), slug = modelOf(track.rigState(w, i, 0, 0));
    if (arch !== ARCH.wardrum && slug && !foeModels(arch).includes(slug)) missed.add(`${name}: ${slug}`);
  }
  expect([...missed]).toEqual([]);
});

it("a fight's enemies are known from its start, also those who come later", () => {
  const f = CHALLENGES.find((c) => c.groups.length > 1)!, w = createWorld(3, 1, { room: 'challenge', checkpoint: f.id }), ahead = new Set(foesAhead(w));
  for (const g of f.groups) for (const [who] of g.who) expect(ahead.has(FOE_ARCH[who])).toBe(true);
  expect(CHALLENGES.filter((c) => !foesOf(c).size).map((c) => c.id)).toEqual([]);
  for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) expect(ahead.has(w.bodies.arch[i])).toBe(true);
});

it('elsewhere the warband is fetched, and nobody where nobody comes', () => {
  expect([...foesAhead(createWorld(3, 1, { room: 'practice' }))]).toContain(ARCH.swarmer);
  expect([...foesAhead(createWorld(3, 1, { room: 'lobby' }))]).toEqual([]);
});
