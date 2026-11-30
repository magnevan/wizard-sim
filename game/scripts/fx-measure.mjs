// usage: imported by scripts/fx-sheet.mjs (npm run fx-sheet -- ... --metrics); not run on its own.
// Numbers measured from a spell effect's frames (docs/threads/vfx-tooling.md, step 3), for agents and the evaluation
// framework: each moment is drawn three ways on the frozen lab page (cast3d.html): the effect (ON), the same frame with
// every effect switched off (OFF: the floor and the bodies only), and the frame 1/30 s later (NEXT). The effect is where
// ON differs from OFF. Of that, ground marks (shadows, wet or scorched floor: darker than OFF with the floor's own hue)
// are counted apart as `marks`; every other number is about the effect's body (the rest: the mask). Motion is where NEXT
// differs from ON. The pixel work runs in the browser (a 2D canvas), so
// the scripts need no image library.
//
// Per moment (fields of `series[]`):
//   coverage     share of the frame the effect's body covers (its mask)
//   marks        share of the frame its ground marks cover (darker floor of the floor's own hue: shadows, wet, scorch)
//   bbox, cx, cy the mask's box (x0, y0, x1, y1) and middle, as shares of the frame
//   lum          luminance in the mask: p5, p50, p95 (0..1, sRGB-weighted)
//   contrast     the mask's mean luminance minus the ground's under it (OFF): + brighter than the ground, - darker
//   clipped      share of the mask near white (luminance > 0.95)
//   rgb, hue, sat the mask's mean colour, its dominant hue (degrees, saturation-weighted; a see-through effect mixes in
//                the floor's) and mean saturation
//   shift        the colour the effect adds: mean ON minus OFF in the mask, per channel (-255..255; e.g. [-60, 0, 40]
//                is bluer than the floor)
//   blobs, largest, compact, fill   the silhouette at a quarter size: how many parts, the largest one's share of the
//                mask, its compactness (4πA/P², 1 = a disc) and how much of its own box it fills
//   motion       share of the mask that changes within 1/30 s
//   inner        the same for the mask's interior only (the "alive middle"; edges always move)
//   calls, tris  the draw's cost (renderer.info)
// `summary`: peak coverage and when, the rise (first moment at half the peak), the last moment it's still visible (10 %
// of the peak), pops (spikes: a jump of over 10 % of the peak one way and straight back), mean motion and inner motion
// while visible, the cost at its worst, and in `atPeak` (a historic name) the value, silhouette and colour numbers as
// means over the visible moments (10 % of the peak and up; hue: the most common). The series is
// cut where the lab's demo casts again (the effect gone to under 2 % of its peak, then back over 10 %).

/** Measures one moment in the composer page; returns the numbers, and an overlay PNG (base64) if asked. */
export async function measureMoment(composer, on, off, next, overlay, cost) {
  return composer.evaluate(async (on, off, next, overlay, cost) => {
    const load = async (b64) => { const im = new Image(); im.src = `data:image/png;base64,${b64}`; await im.decode(); return im; };
    const [A, B, N] = await Promise.all([load(on), load(off), load(next)]);
    const W = A.width, H = A.height, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true });
    const px = (im) => { g.drawImage(im, 0, 0); return g.getImageData(0, 0, W, H).data; };
    const a = px(A), b = px(B), n = px(N), TH = 30;
    const lumOf = (d, i) => (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
    const mask = new Uint8Array(W * H), moved = new Uint8Array(W * H), markA = new Uint8Array(W * H);
    let dr = 0, dg = 0, db = 0, marks = 0, count = 0, x0 = W, y0 = H, x1 = -1, y1 = -1, sx = 0, sy = 0, sumOn = 0, sumOff = 0, clip = 0, mv = 0, r = 0, gg = 0, bb = 0, sat = 0;
    const lums = [], hues = new Float64Array(12);
    for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k++) {
      const i = k * 4;
      if (Math.abs(n[i] - a[i]) + Math.abs(n[i + 1] - a[i + 1]) + Math.abs(n[i + 2] - a[i + 2]) > TH) moved[k] = 1;
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) <= TH) continue;
      // a ground mark: darker than the floor, in the floor's own proportions of red, green and blue
      const sOn = a[i] + a[i + 1] + a[i + 2] + 1, sOff = b[i] + b[i + 1] + b[i + 2] + 1;
      const chroma = Math.abs(a[i] / sOn - b[i] / sOff) + Math.abs(a[i + 1] / sOn - b[i + 1] / sOff);
      if (lumOf(a, i) < lumOf(b, i) - 0.01 && chroma < 0.03) { markA[k] = 1; marks++; continue; }
      mask[k] = 1; count++;
      dr += a[i] - b[i]; dg += a[i + 1] - b[i + 1]; db += a[i + 2] - b[i + 2];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      sx += x; sy += y;
      const L = lumOf(a, i); lums.push(L); sumOn += L; sumOff += lumOf(b, i); if (L > 0.95) clip++;
      if (moved[k]) mv++;
      r += a[i]; gg += a[i + 1]; bb += a[i + 2];
      const R = a[i] / 255, G = a[i + 1] / 255, Bl = a[i + 2] / 255, mx = Math.max(R, G, Bl), mn = Math.min(R, G, Bl), s = mx ? (mx - mn) / mx : 0;
      sat += s;
      if (mx > mn) {
        let h = mx === R ? (G - Bl) / (mx - mn) : mx === G ? 2 + (Bl - R) / (mx - mn) : 4 + (R - G) / (mx - mn);
        h = ((h * 60) + 360) % 360; hues[Math.floor(h / 30) % 12] += s;
      }
    }
    const out = { coverage: count / (W * H), marks: +(marks / (W * H)).toFixed(5), calls: cost.calls, tris: cost.triangles };
    if (!count) return { m: { ...out, bbox: null, cx: null, cy: null, lum: null, contrast: 0, clipped: 0, rgb: null, hue: null, sat: 0, blobs: 0, largest: 0, compact: 0, fill: 0, motion: 0, inner: 0 }, overlay: null };
    lums.sort((p, q) => p - q);
    const pct = (p) => +lums[Math.min(lums.length - 1, Math.floor(p * lums.length))].toFixed(3);
    // the silhouette at a quarter size: a block is on when at least a quarter of its pixels are
    const S = 4, w4 = Math.ceil(W / S), h4 = Math.ceil(H / S), q4 = new Uint8Array(w4 * h4);
    for (let by = 0; by < h4; by++) for (let bx = 0; bx < w4; bx++) {
      let on = 0;
      for (let y = by * S; y < Math.min(H, by * S + S); y++) for (let x = bx * S; x < Math.min(W, bx * S + S); x++) on += mask[y * W + x];
      q4[by * w4 + bx] = on >= (S * S) / 4 ? 1 : 0;
    }
    const lab = new Int32Array(w4 * h4), sizes = [0];
    for (let k = 0; k < q4.length; k++) {
      if (!q4[k] || lab[k]) continue;
      const id = sizes.length, stack = [k]; lab[k] = id; let sz = 0;
      while (stack.length) {
        const j = stack.pop(), x = j % w4, y = (j - x) / w4; sz++;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + dx, Y = y + dy, m = Y * w4 + X;
          if (X >= 0 && Y >= 0 && X < w4 && Y < h4 && q4[m] && !lab[m]) { lab[m] = id; stack.push(m); }
        }
      }
      sizes.push(sz);
    }
    const total = sizes.reduce((s, v) => s + v, 0);
    let big = 0; for (let id = 1; id < sizes.length; id++) if (sizes[id] > sizes[big]) big = id;
    let per = 0, bx0 = w4, by0 = h4, bx1 = 0, by1 = 0, innerN = 0, innerMv = 0;
    for (let k = 0; k < lab.length; k++) {
      if (lab[k] !== big || !big) continue;
      const x = k % w4, y = (k - x) / w4;
      bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y);
      let edge = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w4 || Y >= h4 || lab[Y * w4 + X] !== big) { per++; edge = true; } }
      // the interior: blocks of the largest part whose four neighbours are in it too
      if (!edge) for (let yy = y * S; yy < Math.min(H, y * S + S); yy++) for (let xx = x * S; xx < Math.min(W, x * S + S); xx++) { const k2 = yy * W + xx; if (mask[k2]) { innerN++; innerMv += moved[k2]; } }
    }
    const A4 = big ? sizes[big] : 0;
    const hi = hues.indexOf(Math.max(...hues));
    const m = {
      coverage: +(count / (W * H)).toFixed(5), marks: out.marks,
      bbox: [x0 / W, y0 / H, x1 / W, y1 / H].map((v) => +v.toFixed(3)), cx: +(sx / count / W).toFixed(3), cy: +(sy / count / H).toFixed(3),
      lum: { p5: pct(0.05), p50: pct(0.5), p95: pct(0.95) },
      contrast: +((sumOn - sumOff) / count).toFixed(3), clipped: +(clip / count).toFixed(4),
      rgb: [r / count, gg / count, bb / count].map(Math.round), shift: [dr / count, dg / count, db / count].map(Math.round), hue: hues[hi] > 0 ? hi * 30 + 15 : null, sat: +(sat / count).toFixed(3),
      blobs: sizes.length - 1, largest: total ? +(A4 / total).toFixed(3) : 0,
      compact: per ? +((4 * Math.PI * A4) / (per * per)).toFixed(3) : 0, fill: A4 ? +(A4 / ((bx1 - bx0 + 1) * (by1 - by0 + 1))).toFixed(3) : 0,
      motion: +(mv / count).toFixed(3), inner: innerN ? +(innerMv / innerN).toFixed(3) : 0,
      calls: cost.calls, tris: cost.triangles,
    };
    let ov = null;
    if (overlay) {
      // the frame dimmed to grey, the body in orange, what of it moves in 1/30 s in cyan, ground marks in purple
      const o = g.createImageData(W, H);
      for (let k = 0; k < W * H; k++) {
        const i = k * 4, L = lumOf(a, i) * 255 * 0.45;
        const [R, G, Bl] = mask[k] ? (moved[k] ? [60, 230, 255] : [255, 150, 40]) : markA[k] ? [120, 70, 170] : [L, L, L];
        o.data[i] = R; o.data[i + 1] = G; o.data[i + 2] = Bl; o.data[i + 3] = 255;
      }
      g.putImageData(o, 0, 0);
      ov = c.toDataURL('image/png').split(',')[1];
    }
    return { m, overlay: ov };
  }, on, off, next, overlay, cost ?? { calls: 0, triangles: 0 });
}

/** The summary of a series of moments (sorted by t, evenly spaced for the envelope numbers to mean much). */
export function summarize(all) {
  // cut where the demo casts again: gone to under 2 % of the peak so far, then back over 10 %
  let series = all, top = 0, low = false;
  for (let i = 0; i < all.length; i++) {
    top = Math.max(top, all[i].coverage);
    if (top > 0 && all[i].coverage < top * 0.02) low = true;
    else if (low && all[i].coverage > top * 0.1) { series = all.slice(0, i); break; }
  }
  const vis = series.filter((s) => s.coverage > 0);
  if (!vis.length) return { visible: false };
  const peak = vis.reduce((p, s) => (s.coverage > p.coverage ? s : p));
  const rise = series.find((s) => s.coverage >= peak.coverage / 2);
  const last = [...series].reverse().find((s) => s.coverage >= peak.coverage / 10);
  let pops = 0;
  for (let i = 1; i + 1 < series.length; i++) {
    const d0 = series[i].coverage - series[i - 1].coverage, d1 = series[i + 1].coverage - series[i].coverage, big = 0.1 * peak.coverage;
    if (Math.abs(d0) > big && Math.abs(d1) > big && Math.sign(d0) !== Math.sign(d1)) pops++;
  }
  const on = series.filter((s) => s.coverage >= peak.coverage / 10);
  const mean = (f) => +(on.reduce((s, x) => s + f(x), 0) / on.length).toFixed(3);
  return {
    visible: true, measuredTo: series[series.length - 1].t, peakCoverage: peak.coverage, tPeak: peak.t, peakMarks: Math.max(...series.map((s) => s.marks ?? 0)), rise: rise?.t ?? null, lastVisible: last?.t ?? null, pops,
    motion: mean((s) => s.motion), inner: mean((s) => s.inner),
    maxCalls: Math.max(...series.map((s) => s.calls)), maxTris: Math.max(...series.map((s) => s.tris)),
    // value, colour and silhouette as means over the visible moments (the peak's moment alone jumps about between builds),
    // the hue the most common one
    atPeak: {
      lum: { p5: mean((s) => s.lum?.p5 ?? 0), p50: mean((s) => s.lum?.p50 ?? 0), p95: mean((s) => s.lum?.p95 ?? 0) },
      contrast: mean((s) => s.contrast), clipped: mean((s) => s.clipped), blobs: mean((s) => s.blobs), largest: mean((s) => s.largest),
      compact: mean((s) => s.compact), fill: mean((s) => s.fill), sat: mean((s) => s.sat), rgb: peak.rgb,
      shift: [0, 1, 2].map((c) => Math.round(mean((s) => s.shift?.[c] ?? 0))),
      hue: (() => { const c = new Map(); for (const s of on) if (s.hue !== null) c.set(s.hue, (c.get(s.hue) ?? 0) + 1); return [...c].sort((p, q) => q[1] - p[1])[0]?.[0] ?? null; })(),
    },
  };
}

/** A markdown table of summaries, each row's numbers beside the first row's (the baseline). */
export function compareTable(rows) {
  const F = [
    ['peak coverage', (s) => s.peakCoverage], ['peak marks', (s) => s.peakMarks], ['t peak', (s) => s.tPeak], ['rise', (s) => s.rise], ['last visible', (s) => s.lastVisible], ['pops', (s) => s.pops],
    ['motion', (s) => s.motion], ['inner motion', (s) => s.inner], ['contrast', (s) => s.atPeak?.contrast], ['clipped', (s) => s.atPeak?.clipped],
    ['lum p50', (s) => s.atPeak?.lum?.p50], ['blobs', (s) => s.atPeak?.blobs], ['largest', (s) => s.atPeak?.largest], ['compact', (s) => s.atPeak?.compact],
    ['shift R', (s) => s.atPeak?.shift?.[0]], ['shift G', (s) => s.atPeak?.shift?.[1]], ['shift B', (s) => s.atPeak?.shift?.[2]], ['sat', (s) => s.atPeak?.sat], ['draw calls', (s) => s.maxCalls],
  ];
  const fmt = (v) => (v === null || v === undefined ? '–' : typeof v === 'number' ? String(+v.toFixed(4)) : String(v));
  const head = `| | ${rows.map((r) => r.name).join(' | ')} |\n|---|${rows.map(() => '---').join('|')}|`;
  const lines = F.map(([label, f]) => {
    const base = f(rows[0].summary);
    return `| ${label} | ${rows.map((r, i) => { const v = f(r.summary); if (!i || typeof v !== 'number' || typeof base !== 'number') return fmt(v); const d = v - base; return `${fmt(v)} (${d >= 0 ? '+' : ''}${fmt(d)})`; }).join(' | ')} |`;
  });
  return [head, ...lines].join('\n');
}
