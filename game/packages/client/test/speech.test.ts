// Where the box with somebody's words goes (speech-place.ts), and that the people who speak stand by their pieces of the scene.
import { describe, expect, it } from 'vitest';
import { createWorld, loadRoom, standAt, type Beat, type SpeakerKey } from '@wizard-sim/sim';
import { placeSpeech, type Rect, type SpeechAsk } from '../src/speech-place';
import opening from '../src/world/kit-opening.json';

const view: Rect = { x0: 10, y0: 10, x1: 1270, y1: 560 };
const ask = (x: number, y: number, more: Partial<SpeechAsk> = {}): SpeechAsk => ({ w: 300, h: 70, tail: 12, arrow: 20, view, head: { x, y }, feet: { x, y: y + 70 }, keep: [], ...more });
const box = (q: SpeechAsk) => { const p = placeSpeech(q); return { ...p, x1: p.x + q.w, y1: p.y + q.h }; };
const clear = (b: { x: number; y: number; x1: number; y1: number }, r: Rect) => b.x >= r.x1 || b.x1 <= r.x0 || b.y >= r.y1 || b.y1 <= r.y0;

describe('the box with the words', () => {
  it('sits over the head with its tail to it', () => {
    const p = box(ask(600, 300));
    expect(p.side).toBe('over');
    expect([p.y1, p.tail.x, p.tail.y, p.tail.angle]).toEqual([288, 600, 288, Math.PI / 2]);
  });

  it('never covers the speaker, a wizard or a prompt, and stays in view, wherever the speaker is on it', () => {
    const bad: string[] = [], wizard: Rect = { x0: 610, y0: 230, x1: 650, y1: 310 }, prompt: Rect = { x0: 200, y0: 500, x1: 420, y1: 560 };
    for (let x = 30; x <= 1250; x += 35) for (let y = 12; y <= 540; y += 24) {
      const p = box(ask(x, y, { keep: [wizard, prompt] })), me: Rect = { x0: x - 20, y0: y, x1: x + 20, y1: y + 70 };
      if (p.side === 'edge' || !clear(p, me) || !clear(p, wizard) || !clear(p, prompt) || p.x < view.x0 || p.x1 > view.x1 || p.y < view.y0 || p.y1 > view.y1) bad.push(`${x},${y} ${p.side}`);
    }
    expect(bad).toEqual([]);
  });

  it('stays on its side till another has room to spare', () => {
    const under = ask(600, 90), last = placeSpeech(under).side;   // 90: no room over it by 2 px
    expect(last).not.toBe('over');
    expect(placeSpeech(ask(600, 96, { last })).side).toBe(last);
    expect(placeSpeech(ask(600, 96)).side).toBe('over');
    expect(placeSpeech(ask(600, 130, { last })).side).toBe('over');
  });

  it('slides along the edge until its arrow points at nobody else', () => {
    const q = ask(600, 700), straight = box(q), tip = (p: typeof straight) => ({ x: p.tail.x + Math.cos(p.tail.angle) * q.arrow, y: p.tail.y + Math.sin(p.tail.angle) * q.arrow });
    const there = tip(straight), past = [{ x0: there.x - 40, y0: there.y - 30, x1: there.x + 40, y1: there.y + 40 }];
    const t = tip(box({ ...q, past }));
    expect(t.x > past[0].x0 && t.x < past[0].x1 && t.y > past[0].y0 && t.y < past[0].y1).toBe(false);
  });

  it("points down and out of the view to a speaker below it, never across the player's own wizard, wherever the two are", () => {
    const bad: string[] = [];
    for (let mx = 500; mx <= 780; mx += 20) for (const my of [280, 360, 440]) for (let x = 100; x <= 1200; x += 50) for (const y of [600, 900]) {
      const me: Rect = { x0: mx - 20, y0: my, x1: mx + 20, y1: my + 75 }, p = box(ask(x, y, { me, keep: [me] }));
      let over = !clear(p, me) || p.tail.angle < Math.PI / 4 - 1e-6 || p.tail.angle > (3 * Math.PI) / 4 + 1e-6;
      for (let r = 0; r < 700; r += 5) { const ax = p.tail.x + Math.cos(p.tail.angle) * r, ay = p.tail.y + Math.sin(p.tail.angle) * r; over ||= ax > me.x0 && ax < me.x1 && ay > me.y0 && ay < me.y1; }
      if (over) bad.push(`me ${mx},${my} speaker ${x},${y}`);
    }
    expect(bad).toEqual([]);
  });

  it('waits at the edge on the side of a speaker off the view, its arrow to them', () => {
    const at = (x: number, y: number) => { const p = box(ask(x, y)); return { ...p, ax: Math.cos(p.tail.angle), ay: Math.sin(p.tail.angle) }; };
    const west = at(-400, 300), east = at(2000, 300), north = at(640, -500), south = at(640, 900), far = at(-900, -500);
    expect([west, east, north, south, far].map((p) => p.side)).toEqual(Array(5).fill('edge'));
    expect(west.x).toBeLessThan(40); expect(west.ax).toBeLessThan(-0.9); expect(west.tail.x).toBeCloseTo(west.x);
    expect(east.x1).toBeGreaterThan(1240); expect(east.ax).toBeGreaterThan(0.9); expect(east.tail.x).toBeCloseTo(east.x1);
    expect(north.y).toBeLessThan(40); expect(north.ay).toBeLessThan(-0.9);
    expect(south.y1).toBeGreaterThan(530); expect(south.ay).toBeGreaterThan(0.9);
    expect(far.x).toBeLessThan(40); expect(far.y).toBeLessThan(40); expect(far.ax).toBeLessThan(0); expect(far.ay).toBeLessThan(0);
  });
});

it('the people who speak stand where the scene has the piece they stand or sit by', async () => {
  await loadRoom('opening');
  const def = createWorld(1, 1, { room: 'opening' }).def, pieces = opening.instances as { src?: string; x: number; y: number; rot: number }[];
  /** u from where they are to a point `along` the piece's front and `side` to its right. */
  const off = (who: SpeakerKey, beat: Beat, src: string, along: number, side: number): number => {
    const p = pieces.find((i) => i.src === src)!, [x, y] = standAt(def, who, beat)!, c = Math.cos(p.rot), s = Math.sin(p.rot);
    return Math.hypot(p.x + c * along - s * side - def.w / 2 - x, p.y + s * along + c * side - def.h / 2 - y);
  };
  expect(off('slingSoldier', 'calm', 'guards-bench-3', 0.36, 0)).toBeLessThan(0.05);   // on the bench's seat
  for (const [who, cot] of [['nurse', 'infirmary.cot-w1-4'], ['farNurse', 'infirmary.cot-e2-1']] as const) { // by their row, clear of the cot
    expect(off(who, 'calm', cot, 0, 0)).toBeLessThan(7); expect(off(who, 'calm', cot, 0, 0)).toBeGreaterThan(2.5);
  }
});
