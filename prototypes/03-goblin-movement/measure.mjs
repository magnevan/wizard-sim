// Plays the same scenes in every style and prints the numbers, a line each: node prototypes/03-goblin-movement/measure.mjs [still|fro|ring]
import { STYLES, WALK, KIND, make, group, tick, quantize, NO_INPUT } from './dist/lab.js';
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
