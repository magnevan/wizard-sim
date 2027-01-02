// Where a river that one can wade ends for whoever wades it: where the open ground beside it does. Past that one would
// walk on and on between two banks with no way out. Its water from there on is drawn and runs on, and is rock to everybody.
// why: code/2027-01-02-what-stops-a-wizard-is-seen

/** u from open ground that a river is waded at the least, past its own width. */
const SPARE = 5;

/** Half the width of the water round every corner, u, from the middle out to its edges. */
export function widthOf(bankD, row) {
  const wide = Float32Array.from(bankD), N = bankD.length;
  for (let pass = 0; pass < 8; pass++) { const was = wide.slice(); for (let k = row; k < N - row; k++) if (bankD[k]) wide[k] = Math.max(was[k], was[k - 1], was[k + 1], was[k - row], was[k + row]); }
  return wide;
}

/**
 * 1 for each corner whose water nobody gets to. Of the scene, by corners (`row` to a row): which are `walk`ed on, which are `water`, which of that is
 * `still` (a lake is waded all over), how far off open ground (`openD`, u) and dry land (`bankD`) lie, and the compiler's order of grounds (`rank`:
 * whole numbers; shut water comes just before the same water open).
 */
export function shutWater({ row, walk, water, still, openD, bankD, rank }) {
  const N = water.length, shut = new Uint8Array(N), by = [-1, 1, -row, row], wide = widthOf(bankD, row), waded = (k) => water[k] && !shut[k];
  for (let k = 0; k < N; k++) if (water[k] && !still(k) && openD[k] > 2 * wide[k] + SPARE) shut[k] = 1;
  // (more is only ever shut, so this comes to an end)
  for (let again = true; again;) {
    again = false;
    // water that open ground no longer leads to
    const seen = new Uint8Array(N), to = [];
    for (let k = 0; k < N; k++) if (walk[k]) to.push(k);
    while (to.length) { const k = to.pop(); for (const o of by) if (waded(k + o) && !seen[k + o] && Math.abs(((k + o) % row) - (k % row)) < 2) { seen[k + o] = 1; to.push(k + o); } }
    for (let k = 0; k < N; k++) if (waded(k) && !seen[k]) { shut[k] = 1; again = true; }
    // a cell whose higher two corners lie across from each other, which the compiler can't draw
    const at = (k) => rank[k] - 0.5 * shut[k];
    for (let k = 0; k + row < N; k++) if (k % row < row - 1) {
      const q = [k, k + 1, k + row + 1, k + row], [a, b, c, d] = q.map(at);
      if (Math.min(a, c) > Math.max(b, d) || Math.min(b, d) > Math.max(a, c)) for (const o of q) if (waded(o)) { shut[o] = 1; again = true; }
    }
  }
  return shut;
}
