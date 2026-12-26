/**
 * What a track (page.js) says about a move, in two lists: `flags`, things that are nearly always wrong (`value` grows with how bad it is), and `facts`,
 * what happens when, for whoever compares the move with what it was meant to be. Lengths are body heights (h).
 * The limits come from moves the user turned down and passed (README.md, "What it was tried on"); change one only with
 * faults.test.mjs and `check.mjs --all` re-run.
 */
export const LIMITS = {
  start: 9,          // h/s gained in 1/30 s by a hand or a tool's tip that was nearly still: a snap (blows may stop dead, nothing starts dead)
  dead: 0.6,         // h/s: standing still, as the chest sees it; from there `kick` h/s gained in 1/30 s is already a snap
  kick: 5,
  still: 4,          // h/s: nearly still, for `start`
  seam: 0.06,        // h a hand, foot, head or tip jumps where a loop starts over, beyond its own pace there
  wave: 45,          // degrees a tool longer than `pole` swings about in a walk or run (every one-handed run swings a sword 64, and that passes)
  pole: 0.9,         // h from which a tool is a pole
  flat: 40,          // degrees between a blade's edge and the way it travels as it hits
  blade: 1.35,       // wide / thin from which a thing counts as a blade, unless its name says it has no edge
  strike: 0.3,       // s from the top of the wind-up to the hit: slower reads as sluggish
  speed: 5,          // h/s the striking end must reach in a blow
  slide: 0.2,        // h a standing foot drifts in a move made on the spot
  sink: 0.08,        // h of body under the ground (soles and hems dip 0.07 in moves the user passed)
  buried: 0.25,      // the same in a fall or getting up, where an arm or a hem goes under
  float: 0.05,       // h between the lowest point and the ground, in a walk or a blow
  carry: 0.13,       // h from the palm to the thing it carries
};
const EDGELESS = /spear|pike|fork|staff|pole|maul|club|hammer|mace|torch|shield|wrench|stick|pot|horn/i;
const sub = (a, b) => a.map((v, i) => v - b[i]), len = (a) => Math.hypot(...a), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const deg = (r) => r * 180 / Math.PI, unit = (a) => { const l = len(a) || 1; return a.map((v) => v / l); };
const angle = (a, b) => deg(Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b))))));
const r2 = (v) => v.toFixed(2);
const speeds = (p, fps) => p.map((v, i) => i ? len(sub(v, p[i - 1])) * fps : len(sub(p[1] ?? v, v)) * fps);
const smooth = (s, k = 1) => s.map((_, i) => { const w = s.slice(Math.max(0, i - k), i + k + 1); return w.reduce((a, b) => a + b, 0) / w.length; });
const argmax = (s, a = 0, b = s.length - 1) => { let m = a; for (let i = a; i <= b; i++) if (s[i] > s[m]) m = i; return m; };

export const isGait = (n) => /walk|run|march|push|stride|limp|hobble|lug|haul|carry|skip|\bhop/i.test(n);
export const isLoop = (n) => /walk|run|march/i.test(n) || /idle|look|aim|stir|drum/i.test(n);
export const isFall = (n) => /death|fall|rise|knock|standup|sitlie/i.test(n);

/** A path as the chest sees it, so that an arm standing still shows up in a body that moves. */
function fromChest(tr, path) {
  const neck = tr.joints.neck?.[0], far = (j) => len(sub(tr.joints[j][0], neck));
  const chest = neck && ['Spine', 'Spine01', 'Spine02'].filter((j) => tr.joints[j] && tr.turns[j]).sort((a, b) => far(a) - far(b))[0];
  if (!chest) return path;
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return path.map((p, i) => {
    const [x, y, z, w] = tr.turns[chest][i], v = sub(p, tr.joints[chest][i]), back = [-x, -y, -z], t = cross(back, v).map((q) => q * 2), u = cross(back, t);
    return v.map((q, k) => q + w * t[k] + u[k]);
  });
}

/** The end that does the work in a blow: the fastest tool's tip, or a bare hand when it outruns every tool. */
export function striker(tr) {
  const tools = tr.props.filter((p) => /Hand$/.test(p.bone ?? '') && p.size[0] > 0.15);
  const c = [...tools.map((p) => ({ name: p.name, tool: p, path: p.tip })), ...['LeftHand', 'RightHand'].filter((h) => tr.joints[h]).map((h) => ({ name: h, tool: null, path: tr.joints[h] }))]
    .map((x) => ({ ...x, speed: smooth(speeds(x.path, tr.fps)) })).map((x) => ({ ...x, top: Math.max(...x.speed) }));
  c.sort((a, b) => b.top - a.top);
  return c[0] ?? null;
}
/** When a blow lands, if nobody says: the hardest stop after the fastest moment. */
export function guessHit(tr, s) {
  const top = argmax(s.speed), stop = s.speed.findIndex((v, i) => i > top && v < s.speed[top] * 0.45);
  return (stop < 0 ? top : stop) / tr.fps;
}

/**
 * `kind`: blow (a strike that must land hard), push (a slow shove), throw, shot, or act (everything else); only a blow is
 * held to the limits on force, timing and the blade. `hit`: the second it lands.
 */
export function measure(tr, { hit = null, loop = isLoop(tr.name), kind = 'act', limits = LIMITS } = {}) {
  const attack = kind !== 'act' && kind !== 'shot', blow = kind === 'blow';
  const L = limits, F = tr.fps, n = tr.low.length - 1, flags = [], facts = [], flag = (id, text, value) => flags.push({ id, text, value }), T = (i) => `${(i / F).toFixed(2)} s`;
  // a walk that travels in its own clip is measured as if it stayed
  const gait = isGait(tr.name), fall = isFall(tr.name), s = striker(tr);
  const points = { ...Object.fromEntries(['LeftHand', 'RightHand', 'Head'].filter((j) => tr.joints[j]).map((j) => [j, tr.joints[j]])) };
  // a tool that is scaled away (let go of) has no path then
  const tools = tr.props.filter((p) => p.bone && p.size[0] > 0.08);
  for (const p of tools) points[p.name + ' tip'] = p.tip;

  // snaps: a start from nearly nothing to fast inside 1/30 s
  for (const [name, p] of Object.entries(points)) {
    const v = speeds(p, F), own = speeds(fromChest(tr, p), F), tool = tools.find((t) => name === t.name + ' tip'), step = Math.max(1, Math.round(F / 30)); let last = -99;
    for (let i = 1; i + step <= n; i++) {
      if (tool && !tool.shown.slice(Math.max(0, i - 2), i + step + 2).every(Boolean)) continue;
      const gain = v[i + step] - v[i], stood = i > 4 && Math.max(...own.slice(i - 4, i + 1)) < L.dead && own[i + step] - own[i] > L.kick, q = stood ? own : v;
      if (((v[i] < L.still && gain > L.start) || stood) && i - last > F / 6) { last = i; flag('snap', `${name} goes from ${q[i].toFixed(1)} to ${q[i + step].toFixed(1)} h/s inside ${(step / F).toFixed(2)} s at ${T(i)}: it snaps.`, q[i + step] - q[i]); }
    }
  }
  // the seam of a loop
  const h0 = tr.joints.Hips, d0 = h0 ? sub(h0[n], h0[0]) : [0, 0, 0], trip = isGait(tr.name) && Math.hypot(d0[0], d0[2]) > 0.2 ? [d0[0], 0, d0[2]] : [0, 0, 0];
  if (loop && n > 0) for (const [name, p] of Object.entries({ ...points, LeftFoot: tr.joints.LeftFoot, RightFoot: tr.joints.RightFoot })) {
    if (!p) continue; const gap = len(sub(sub(p[n], p[0]), trip)), pace = Math.max(len(sub(p[1], p[0])), len(sub(p[n], p[n - 1])));
    if (gap - pace * 2 > L.seam) flag('seam', `${name} jumps ${r2(gap)} h where the loop starts over.`, gap);
  } else if (!fall) { const far = Object.entries(points).map(([k, p]) => [k, len(sub(p[n], p[0]))]).sort((a, b) => b[1] - a[1])[0]; facts.push(`It ends ${far[1] < 0.05 ? 'in the pose it starts in' : `with ${far[0]} ${r2(far[1])} h from where it starts`}.`); }

  // long tools: do they wave about in a walk or run, and does each hand really hold them
  for (const p of tools.filter((t) => /Hand$/.test(t.bone))) {
    const dirs = p.tip.map((t, i) => sub(t, p.butt[i])), mean = unit(dirs.reduce((a, d) => a.map((v, k) => v + unit(d)[k]), [0, 0, 0])), off = Math.max(...dirs.map((d) => angle(d, mean)));
    if (gait && p.size[0] > L.pole && off > L.wave) flag('wave', `${p.name} swings ${off.toFixed(0)}° either way of its middle direction while he goes: a loose stick, not a held tool.`, off);
    for (const side of ['Left', 'Right']) {
      const g = p.near[side].filter((_, i) => p.shown[i]); if (!g.length) continue; const lo = Math.min(...g), hi = Math.max(...g), own = p.bone === side + 'Hand';
      if (own && lo > L.carry) flag('grip', `${p.name} hangs ${r2(lo)} h from the palm that carries it.`, lo);
      if (!own) { const on = g.filter((v) => v < 0.06).length / g.length; facts.push(on > 0.8 ? `The ${side.toLowerCase()} hand holds ${p.name} too.` : on > 0.05 ? `The ${side.toLowerCase()} hand is on ${p.name} ${(on * 100).toFixed(0)}% of the time (nearest ${r2(lo)} h, farthest ${r2(hi)} h).` : `The ${side.toLowerCase()} hand never touches ${p.name} (nearest ${r2(lo)} h).`); }
    }
    const face = p.near.Head.map((v, i) => p.shown[i] ? v : 9), k = argmax(face.map((v) => -v)); if (face.length && !gait && !fall) facts.push(`${p.name} comes nearest the face at ${T(k)}, ${r2(face[k])} h away.`);
  }

  // the blow
  if (attack && s) {
    const t = hit ?? guessHit(tr, s), h = Math.min(n, Math.round(t * F)), a = Math.max(0, h - Math.round(0.5 * F)), top = argmax(s.speed, a, Math.min(n, h + 2));
    // the wind-up's top: the last time before the fastest moment that the end is slow
    let w = top; while (w > 0 && s.speed[w] > s.speed[top] * 0.3) w--;
    facts.push(`${s.name} does the work: wound up at ${T(w)}, fastest at ${T(top)} (${s.speed[top].toFixed(1)} h/s), hit ${hit == null ? 'guessed ' : ''}at ${T(h)}, over at ${T(n)}.`);
    if (!s.tool) facts.push(`The hand that strikes holds no separate tool (one could be part of the body): it has to read as a fist or a throw, not as a swing with something invisible.`);
    if (blow && s.speed[top] < L.speed) flag('slow', `The blow tops out at ${s.speed[top].toFixed(1)} h/s: no force in it.`, 1 / s.speed[top]);
    if (blow && (h - w) / F > L.strike) flag('slow', `${((h - w) / F).toFixed(2)} s from the top of the wind-up to the hit: sluggish.`, (h - w) / F);
    if (blow && s.tool && s.tool.flat > L.blade && !EDGELESS.test(s.tool.name)) {
      const i = Math.max(1, Math.min(top, h)), dir = unit(sub(s.tool.tip[i], s.tool.butt[i])); let v = sub(s.path[i], s.path[i - 1]); const all = len(v); v = sub(v, dir.map((d) => d * dot(v, dir)));
      const e = angle(v, s.tool.edge[i]), off = len(v) < all / 2 ? 0 : Math.min(e, 180 - e); /* a stab goes along the blade */ if (off) facts.push(`${s.tool.name}'s edge is ${off.toFixed(0)}° off the way it travels at its fastest.`);
      if (off > L.flat) flag('flat', `${s.tool.name} hits with its flat side: the edge is ${off.toFixed(0)}° off the way it travels.`, off);
    }
  }

  // feet and ground
  const low = Math.min(...tr.low), high = Math.max(...tr.low);
  if (low < -(fall ? L.buried : L.sink)) flag('sink', `The body goes ${r2(-low)} h under the ground at ${T(tr.low.indexOf(low))}.`, -low);
  if ((blow || /walk/i.test(tr.name)) && high > L.float) flag('float', `Nothing touches the ground at ${T(tr.low.indexOf(high))}: the lowest point is ${r2(high)} h up.`, high);
  if (!gait && !fall) for (const f of ['LeftFoot', 'RightFoot']) {
    const p = tr.joints[f]; if (!p) continue; const lo = Math.min(...p.map((v) => v[1])); let from = null, worst = 0, at = 0;
    p.forEach((v, i) => { if (v[1] - lo > 0.025) { from = null; return; } from ??= v; const d = Math.hypot(v[0] - from[0], v[2] - from[2]); if (d > worst) { worst = d; at = i; } });
    if (worst > L.slide) flag('slide', `${f} slides ${r2(worst)} h along the ground without lifting (by ${T(at)}).`, worst);
  }
  return { flags, facts, striker: s && { name: s.name, tool: !!s.tool }, hit: hit ?? (attack && s ? guessHit(tr, s) : null) };
}
