/**
 * A recording's sound: the game's own, from the same director (audio/director.ts), with only the clips it plays, which
 * scripts/make-recording.mjs notes beforehand with `listener`. Browsers play nothing before the first tap on the page.
 */
import type { World } from '@wizard-sim/sim';
import { BANK } from '../audio/bank.gen';
import { SoundDirector, type SoundSink } from '../audio/director';
import { DEFAULT_VOLUMES, GameAudio } from '../audio/game-audio';
import { TAKES } from '../audio/vary';
import type { Plan } from '../audio/recipes';

const ear = (x: number, y: number) => ({ cx: x, cy: y, halfW: 16, earX: x, earY: y });

export class Sound {
  on = true;
  private readonly audio: GameAudio;
  constructor(clips: readonly string[] | null) { this.audio = new GameAudio({ ...DEFAULT_VOLUMES }, true, './audio/', clips && new Set(clips)); }
  step(w: World, seat: number): void { this.audio.director.afterStep(w, (i) => i === seat); }
  frame(w: World, seat: number, now: number): void { this.audio.director.frame(w, ear(w.bodies.x[seat], w.bodies.y[seat]), now); }
  hush(quiet: boolean): void { this.audio.mute(quiet || !this.on); }
}

/** A pair of ears that only notes which clips it would have played, every take of each: feed it the steps, then read `heard`. */
export function listener(seat: number): { step(w: World): void; heard(): string[] } {
  const got = new Set<string>(), note = (p: Plan): void => { for (const l of p.layers) got.add(l.clip); }, none = (): void => {};
  const sink: SoundSink = { ready: true, play: note, loop: (_k, p) => note(p), place: none, stop: none, dip: none, setEnv: none, ambience: none, mute: none };
  const d = new SoundDirector(sink); let now = 0;
  return {
    step(w) { d.afterStep(w, (i) => i === seat); d.frame(w, ear(w.bodies.x[seat], w.bodies.y[seat]), now += 1 / 15); },   // (as slowly as the page can play it, when the most sounds get their turn)
    heard() {
      const all = new Set(got), stem = (id: string): string => id.replace(/-\d+$/, '');
      const stems = new Set([...got].map(stem).filter((s) => s in TAKES));
      for (const c of BANK) if (stems.has(stem(c.id))) all.add(c.id);
      return [...all];
    },
  };
}
