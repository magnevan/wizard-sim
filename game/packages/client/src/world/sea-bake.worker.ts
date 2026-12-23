/** Bakes the stormy sea (sea-bake.ts) off the page's own thread. */
import { bakeSea } from './sea-bake';

const s = bakeSea();
(self as unknown as { postMessage(m: unknown, move: Transferable[]): void }).postMessage(s, [s.a.move.buffer, s.a.skin.buffer, s.b.move.buffer, s.b.skin.buffer, s.foam.buffer, s.noise.buffer] as Transferable[]);
