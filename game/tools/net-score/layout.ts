import { buffers, type World } from '../../packages/sim/src/world';

/** Every buffer of a world, in snapshot order: its place in the world (`bodies.x`) and its size in bytes. */
export function layout(w: World): [string, number][] {
  const at = new Map<unknown, string>();
  const walk = (o: object, path: string, deep: number) => {
    for (const [k, v] of Object.entries(o)) {
      if (!v || typeof v !== 'object' || (!deep && (k === 'mode' || k === 'def' || k === 'terrain' || k === 'events'))) continue;
      const p = path ? `${path}.${k}` : k;
      if (ArrayBuffer.isView(v)) { if (!at.has(v)) at.set(v, p); } else if (deep < 3 && !Array.isArray(v)) walk(v, p, deep + 1);
    }
  };
  walk(w, '', 0);
  return buffers(w).map((v, i) => [at.get(v) ?? `buffer ${i}`, v.byteLength]);
}
