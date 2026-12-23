/**
 * A stone layout by columns, for the download: whole thousandths, corners as steps from the last one, which gzips to
 * half of the stones written one by one. pack-art.ts packs it on the build; kit-stones.ts loadStones takes either form.
 * why: code/2026-12-23-smaller-download
 */
export interface Stone { m: string; h: number; q: number[][]; r: number; c: number[]; t: number; a: number; b: number; w?: number; x?: unknown; k?: number }

const NUMS = ['h', 'r', 't', 'a', 'b'] as const;
export interface Packed {
  mats: string[]; m: number[]; n: number[]; h: number[]; r: number[]; t: number[]; a: number[]; b: number[];
  /** Middles, each a step from the last stone's; then every corner, each a step from the one before (the first from its middle). */
  cx: number[]; cy: number[]; qx: number[]; qy: number[];
  /** The fields few stones have, as they were, by stone. */
  w: (number | null)[]; rest: Record<string, Partial<Stone>>;
}

const whole = (v: number): number => {
  const i = Math.round(v * 1000);
  if (i / 1000 !== v) throw new Error(`stones-pack: ${v} is finer than a thousandth; widen the format`);
  return i || 0;
};

export function packStones<L extends { stones: Stone[] }>(layout: L): Omit<L, 'stones'> & { packed: Packed } {
  const { stones, ...head } = layout;
  const p: Packed = { mats: [...new Set(stones.map((s) => s.m))], m: [], n: [], h: [], r: [], t: [], a: [], b: [], cx: [], cy: [], qx: [], qy: [], w: [], rest: {} };
  let x = 0, y = 0;
  stones.forEach((s, i) => {
    const { m, q, c, w, h, r, t, a, b, ...rest } = s, cx = whole(c[0]), cy = whole(c[1]);
    p.m.push(p.mats.indexOf(m)); p.n.push(q.length);
    const v = { h, r, t, a, b }; for (const k of NUMS) p[k].push(whole(v[k]));
    p.cx.push(cx - x); p.cy.push(cy - y); x = cx; y = cy;
    let px = cx, py = cy;
    for (const at of q) { const qx = whole(at[0]), qy = whole(at[1]); p.qx.push(qx - px); p.qy.push(qy - py); px = qx; py = qy; }
    p.w.push(w === undefined ? null : whole(w));
    if (Object.keys(rest).length) p.rest[i] = rest;
  });
  return { ...head, packed: p };
}

export function unpackStones(p: Packed): Stone[] {
  const out: Stone[] = [];
  let x = 0, y = 0, k = 0;
  for (let i = 0; i < p.m.length; i++) {
    x += p.cx[i]; y += p.cy[i];
    const q: number[][] = [];
    let qx = x, qy = y;
    for (let j = 0; j < p.n[i]; j++, k++) { qx += p.qx[k]; qy += p.qy[k]; q.push([qx / 1000, qy / 1000]); }
    const w = p.w[i];
    out.push({ m: p.mats[p.m[i]], h: p.h[i] / 1000, q, r: p.r[i] / 1000, c: [x / 1000, y / 1000], t: p.t[i] / 1000, a: p.a[i] / 1000, b: p.b[i] / 1000, ...(w === null ? {} : { w: w / 1000 }), ...p.rest[i] });
  }
  return out;
}
