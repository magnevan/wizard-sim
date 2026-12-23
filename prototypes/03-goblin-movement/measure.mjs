// Plays the same scenes in all three styles and prints the numbers, a line each: node prototypes/03-goblin-movement/measure.mjs [still|fro|ring]
import { STYLES, WALK, KIND, ARCH, make, group, fell, tick, quantize, NO_INPUT } from './dist/lab.js';
const walk = (x, y) => quantize({ ...NO_INPUT, moveX: x * 127, moveY: y * 127, aimX: 64 });
const scenes = {
  'stand still': () => walk(0, 0),
  'walk to and fro': (t) => walk(Math.floor(t / 90) % 2 ? 0.7 : -0.7, 0),
  'run a wide ring': (t) => { const a = t / 60 * WALK / 7; return walk(Math.cos(a), Math.sin(a)); }, // 7 u circle
};
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const out = [];
for (const [scene, drive] of Object.entries(scenes).filter((e) => !process.argv[2] || e[0].includes(process.argv[2]))) for (const n of [4, 10]) for (const s of STYLES) {
  const r = [];
  for (let ang = 0; ang < 8; ang++) {
    const l = make(s), b = l.w.bodies; group(l, n, 13, ang * Math.PI / 4 + 0.2);
    const ids = []; for (let i = 4; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) ids.push(i);
    const start = ids.map((i) => [b.x[i], b.y[i]]), len = ids.map(() => 0), reach = ids.map(() => 0);
    let arcAt = 0, catchAt = 0, five = 0, samples = 0;
    for (let t = 0; t < 1200; t++) {
      const px = ids.map((i) => [b.x[i], b.y[i]]);
      tick(l, drive(t));
      ids.forEach((i, k) => { if (!reach[k]) { len[k] += Math.hypot(b.x[i] - px[k][0], b.y[i] - px[k][1]); if (Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < 1.3) reach[k] = t; } });
      if (t >= 180 && t < 600 && t % 10 === 0) { // the fight's first seconds
        const near = ids.filter((i) => Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < 9);
        const as = near.map((i) => Math.atan2(b.y[i] - b.y[0], b.x[i] - b.x[0])).sort((p, q) => p - q);
        let gap = as.length < 2 ? 2 * Math.PI : 0; as.forEach((a, k) => { gap = Math.max(gap, k ? a - as[k - 1] : a - as[as.length - 1] + 2 * Math.PI); });
        arcAt += 360 - gap * 180 / Math.PI;
        let best = 0; for (const i of ids) best = Math.max(best, ids.filter((j) => Math.hypot(b.x[i] - b.x[j], b.y[i] - b.y[j]) < 2).length);
        catchAt += best / n; samples++;
      }
      if (t === 599) five = l.bites;
    }
    const got = reach.map((t, k) => t ? len[k] / Math.max(1, Math.hypot(start[k][0], start[k][1]) - 1.3) : 0).filter(Boolean);
    r.push({ first: l.first < 0 ? 20 : l.first / 60, all: mean(reach.map((t) => (t || 1200) / 60)), never: reach.filter((t) => !t).length / n, extra: scene === 'stand still' ? mean(got) : NaN, arc: arcAt / samples, blast: catchAt / samples, hits: l.bites });
  }
  const m = (k) => mean(r.map((q) => q[k]));
  out.push({ scene, goblins: n, style: s, 'first hit s': +m('first').toFixed(1), 'reach s': +m('all').toFixed(1), 'never %': Math.round(m('never') * 100), 'path x': +m('extra').toFixed(2), 'arc deg': Math.round(m('arc')), 'in one blast %': Math.round(m('blast') * 100), 'hits in 20 s': +m('hits').toFixed(1) });
}
for (const o of out) console.log(JSON.stringify(o));

// a brute sent in behind ten goblins on a wizard who stands still: how long until it swings, how far it is knocked off its line, and what it wades through
for (const s of STYLES) {
  const swing = [], off = [];
  for (let ang = 0; ang < 8; ang++) {
    const a = ang * Math.PI / 4 + 0.2, l = make(s), b = l.w.bodies; group(l, 10, 9, a); group(l, 1, 13, a, ARCH.brute);
    let me = -1; for (let i = 4; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.brute) me = i;
    let t = 0, wide = 0; const ux = Math.cos(a), uy = Math.sin(a), side = b.x[me] * uy - b.y[me] * ux;
    for (; t < 1200 && b.ai[me] !== 1; t++) { tick(l, walk(0, 0)); wide = Math.max(wide, Math.abs(b.x[me] * uy - b.y[me] * ux - side)); }
    swing.push(t / 60); off.push(wide);
  }
  console.log(JSON.stringify({ scene: 'brute behind ten', style: s, 'swings after s': +mean(swing).toFixed(1), 'pushed aside u': +mean(off).toFixed(2) }));
}
// one falls every 1.5 s and another comes: the widest side left open round you
for (const s of STYLES) {
  const gaps = [];
  const l = make(s), b = l.w.bodies; group(l, 8, 10, 0);
  for (let t = 0; t < 2400; t++) {
    tick(l, walk(0, 0));
    if (t > 300 && t % 90 === 0) { fell(l); group(l, 1, 10, 0.4 * Math.sin(t)); }
    if (t > 300 && t % 10 === 0) { const as = []; for (let i = 4; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < 3) as.push(Math.atan2(b.y[i] - b.y[0], b.x[i] - b.x[0])); as.sort((p, q) => p - q); gaps.push(as.length < 2 ? 360 : Math.max(...as.map((a, k) => (k ? a - as[k - 1] : a - as[as.length - 1] + 2 * Math.PI) * 180 / Math.PI))); }
  }
  console.log(JSON.stringify({ scene: 'one falls, one comes', style: s, 'open side deg': Math.round(mean(gaps)) }));
}

// twelve on two wizards 6 u apart, standing still: how many are in reach of each, and the blows they land
for (const s of STYLES) {
  const l = make(s, false, 1, 2), b = l.w.bodies; group(l, 12, 9, Math.PI);
  let in0 = 0, in1 = 0, n = 0, blows = 0;
  for (let t = 0; t < 1800; t++) {
    tick(l, NO_INPUT, NO_INPUT); for (const e of l.w.events) if (e.kind === 'hit' && e.who < 2) blows++;
    if (t > 600) { n++; for (let i = 4; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) { if (Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < 1.8) in0++; if (Math.hypot(b.x[i] - b.x[1], b.y[i] - b.y[1]) < 1.8) in1++; } }
  }
  console.log(JSON.stringify({ scene: 'twelve on two friends', style: s, 'close to one': +(in0 / n).toFixed(1), 'to the other': +(in1 / n).toFixed(1), blows }));
}
