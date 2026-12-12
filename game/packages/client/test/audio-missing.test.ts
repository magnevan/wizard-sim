/** The sound engine names the clips it was asked for and didn't have (engine.ts), once each. */
import { afterEach, expect, test, vi } from 'vitest';
import { AudioEngine, MISSING_IDS_MAX, missingText } from '../src/audio/engine';

/** Enough of an audio context for the engine to be made and to look clips up: nothing plays. */
function fakeContext(): BaseAudioContext {
  const param = () => ({ value: 0 });
  const node = () => ({ gain: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), buffer: null, connect: <T>(to: T) => to });
  return {
    sampleRate: 44100, currentTime: 0, destination: node(),
    createGain: node, createDynamicsCompressor: node, createConvolver: node,
    createBuffer: () => ({ copyToChannel: () => undefined }),
  } as unknown as BaseAudioContext;
}

afterEach(() => { vi.restoreAllMocks(); });

test('a missing clip is counted every time and named and warned of once', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const e = new AudioEngine(fakeContext());
  for (let i = 0; i < 5; i++) e.warm(['fire-nope-1', 'zzz-nope', 'y-nope']);
  expect(e.stats.missing).toBe(15);
  expect(e.missingIds).toEqual(['fire-nope-1', 'zzz-nope', 'y-nope']);
  expect(warn.mock.calls.map((c) => String(c[0]))).toEqual([
    'sound: clip "fire-nope-1" is missing (y-hiss plays instead)',
    'sound: clip "zzz-nope" is missing (nothing plays)',
    'sound: clip "y-nope" is missing (no such code-made clip: nothing plays)',
  ]);
});

test('the names and warnings stop at the cap; the count goes on', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const e = new AudioEngine(fakeContext());
  const n = MISSING_IDS_MAX + 10;
  e.warm(Array.from({ length: n }, (_, i) => `zzz-${i}`));
  expect(e.stats.missing).toBe(n);
  expect(e.missingIds.length).toBe(MISSING_IDS_MAX);
  expect(warn).toHaveBeenCalledTimes(MISSING_IDS_MAX);
  expect(missingText(e.stats.missing, e.missingIds)).toBe(`${MISSING_IDS_MAX}+ clips missing (asked for ${n} times): zzz-0, zzz-1, zzz-2, zzz-3, +${MISSING_IDS_MAX - 4} more`);
});

test('the Stats line lists a few ids in full', () => {
  expect(missingText(7, ['a', 'b'])).toBe('2 clips missing (asked for 7 times): a, b');
});
