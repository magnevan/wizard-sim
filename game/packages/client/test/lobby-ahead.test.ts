import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Ahead } from '../src/lobby-ahead';

const LIST = { all: ['a1', 'a2', 'a3'], rooms: { opening: ['o1', 'o2', 'o3'], crossing: ['c1'] } };

describe('downloads while the lobby waits', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  /** Files asked for, in order, and a way to let the ones on their way arrive. */
  const rig = (list: typeof LIST | null = LIST) => {
    const asked: string[] = [], waiting: (() => void)[] = [];
    const ahead = new Ahead((f) => { asked.push(f); return new Promise<void>((ok) => { waiting.push(ok); }); }, async () => list);
    const arrive = async () => { waiting.splice(0).forEach((ok) => ok()); await vi.advanceTimersByTimeAsync(0); };
    return { ahead, asked, arrive };
  };

  it('asks for nothing before the lobby is up, then four at a time, what every room needs first', async () => {
    const { ahead, asked, arrive } = rig();
    ahead.want('opening');
    expect(asked).toEqual([]);
    await ahead.begin();
    expect(asked).toEqual(['a1', 'a2', 'a3', 'o1']);
    await arrive();
    expect(asked).toEqual(['a1', 'a2', 'a3', 'o1', 'o2', 'o3']);
  });

  it('changes place once the pick has stood a while, and fetches no file twice', async () => {
    const { ahead, asked, arrive } = rig();
    ahead.want('opening'); await ahead.begin();
    ahead.want('crossing');
    await arrive();
    expect(asked).toHaveLength(4);   // (the opening's rest is dropped at once)
    await vi.advanceTimersByTimeAsync(3000);
    expect(asked).toEqual(['a1', 'a2', 'a3', 'o1', 'c1']);
  });

  it('stops when the game starts, and does without a list', async () => {
    const a = rig(); a.ahead.want('opening'); await a.ahead.begin(); a.ahead.stop(); await a.arrive();
    expect(a.asked).toHaveLength(4);
    const b = rig(null); b.ahead.want('opening'); await b.ahead.begin();
    expect(b.asked).toEqual([]);
  });
});
