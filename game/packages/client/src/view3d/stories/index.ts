/**
 * The land stories the 3D view draws (story.ts says what one is). A new story is a file here and a line in the list. The order counts
 * twice: the first to answer for a body has it (bodyFx), and the stag begins the list of lamps that light the ground (MOOD_U.mdGlows), so
 * a story that adds to those comes after it.
 */
import type { World } from '@wizard-sim/sim';
import type { BodyFx } from '../fx/infusion';
import { bellStory } from './bell';
import { classStory } from './class';
import { furrowStory } from './furrow';
import { lakeStory } from './lake';
import { oathStory } from './oath';
import { sledgeStory } from './sledge';
import { stagStory } from './stag';
import type { Lean, Story, StoryFrame, StoryStage, StoryView } from './story';
import { sunStory } from './sun';

export const STORIES: readonly Story[] = [classStory, sledgeStory, sunStory, bellStory, oathStory, lakeStory, stagStory, furrowStory];

/** All of them, as view3d.ts asks them. */
export class Stories {
  private readonly all: readonly StoryView[];
  constructor(stage: StoryStage, stories: readonly Story[] = STORIES) { this.all = stories.map((make) => make(stage)); }

  bodyFx(w: World, i: number, alpha: number, more: number, x: number, y: number): BodyFx | null {
    for (const s of this.all) { const fx = s.bodyFx?.(w, i, alpha, more, x, y); if (fx) return fx; }
    return null;
  }
  /** The leans added up, and the furthest of the pulls. */
  lean(w: World, cx: number, cy: number, dt: number): Lean {
    const sum = { x: 0, y: 0, pull: 1 };
    for (const s of this.all) { const l = s.lean?.(w, cx, cy, dt); if (l) { sum.x += l.x; sum.y += l.y; sum.pull = Math.max(sum.pull, l.pull); } }
    return sum;
  }
  afterStep(w: World): void { for (const s of this.all) s.afterStep?.(w); }
  sync(w: World, f: StoryFrame): void { for (const s of this.all) s.sync?.(w, f); }
  startOver(): void { for (const s of this.all) s.startOver?.(); }
}
