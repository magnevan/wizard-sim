/**
 * The infusion's generated takes (recipes.ts composeInfusion), dev server only, as the local baseline (baseline.ts): they
 * sit in the gitignored .reference folder (tools/sfx/elevenlabs.mjs writes them to .reference/audio/generated), because
 * the free plan's clips aren't cleared for the public game. A build never has them, and the infusion is then silent.
 */
import type { GameAudio } from './game-audio';
import { INFUSION_CLIPS } from './recipes';

let loading: Promise<number> | null = null;

async function load(audio: GameAudio): Promise<number> {
  for (let tries = 0; !audio.engine && tries < 300; tries++) await new Promise((f) => setTimeout(f, 100));
  const e = audio.engine;
  if (!e) return 0;
  let n = 0;
  for (const [beat, takes] of INFUSION_CLIPS) {
    await Promise.all(Array.from({ length: takes }, async (_, k) => {
      const id = `gen-inf-${beat}-${k + 1}`, f = await fetch(`/__ref/generated/${id}.wav`);
      if (f.ok) { e.addClip(id, await e.ctx.decodeAudioData(await f.arrayBuffer())); n++; }
    }));
  }
  return n;
}

/** Loads the takes once; how many this machine has (0 without them). */
export function loadInfusionClips(audio: GameAudio): Promise<number> {
  return (loading ??= load(audio).catch(() => 0));
}
