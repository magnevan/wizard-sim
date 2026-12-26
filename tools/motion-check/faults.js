/** Plants one known fault in a move, for the self test (faults.test.mjs): the measurements and a reader should find it. */
const M = window.motion, T = M.THREE, bone = (n) => M.model.getObjectByName(n);
const ARM = /^(Left|Right)(Shoulder|Arm|ForeArm|Hand)/, dup = (t) => { const c = t.clone(); c.times = t.times.slice(); c.values = t.values.slice(); return c; };
/** Moves the hips by f(second) = [x, y, z] body heights in the world. */
function shift(clip, f) {
  const t = clip.tracks.find((x) => x.name === 'Hips.position'), up = bone('Hips').parent.matrixWorld.clone().invert(), o = new T.Vector3().applyMatrix4(up), n = 60, times = [], values = [], at = t.createInterpolant();
  for (let i = 0; i <= n; i++) { const s = clip.duration * i / n, v = at.evaluate(s), d = new T.Vector3(...f(s, clip.duration)).multiplyScalar(M.height).applyMatrix4(up).sub(o); times.push(s); values.push(v[0] + d.x, v[1] + d.y, v[2] + d.z); }
  clip.tracks[clip.tracks.indexOf(t)] = new T.VectorKeyframeTrack('Hips.position', times, values);
}
/** Turns or moves the held tool (the longest) about its own long axis or across it. */
function tool(f) { const p = [...M.props].filter((x) => /Hand$/.test(x.bone ?? '')).sort((a, b) => b.size[0] - a.size[0])[0], o = p.o, w = o.matrixWorld.clone(); f(w, p.tip.clone().applyMatrix4(w), p.butt.clone().applyMatrix4(w), bone(p.bone).getWorldPosition(new T.Vector3())); const l = o.parent.matrixWorld.clone().invert().multiply(w); l.decompose(o.position, o.quaternion, o.scale); o.updateMatrix(); M.model.updateMatrixWorld(true); }
const about = (w, at, axis, a) => { const m = new T.Matrix4().makeTranslation(at).multiply(new T.Matrix4().makeRotationAxis(axis.normalize(), a)).multiply(new T.Matrix4().makeTranslation(at.clone().negate())); w.premultiply(m); };

const FAULTS = {
  /** the blade turned a quarter about its length */
  flat: () => tool((w, tip, butt) => about(w, butt, tip.clone().sub(butt), Math.PI / 2)),
  /** the tool pointing the other way out of the fist */
  backwards: () => tool((w, tip, butt, hand) => { const d = tip.clone().sub(butt), x = new T.Vector3(0, 1, 0).cross(d); about(w, hand, x.lengthSq() < 1e-6 ? new T.Vector3(1, 0, 0) : x, Math.PI); }),
  /** the tool floating beside the hand */
  slip: () => tool((w) => w.premultiply(new T.Matrix4().makeTranslation(0, -0.2 * M.height, 0.06 * M.height))),
  /** the whole move at under half its pace */
  slow: (c) => { c.tracks.forEach((t) => { t.times = t.times.map((s) => s * 2.2); }); c.resetDuration(); },
  /** the arms stand still for a moment, then jump to where they should be */
  snap: (c, at) => { const a = at - 0.16, b = at; for (const t of c.tracks.filter((x) => ARM.test(x.name) && x.name.endsWith('.quaternion'))) { const ip = t.createInterpolant(), k = [...ip.evaluate(a)]; for (let i = 0; i < t.times.length; i++) if (t.times[i] > a && t.times[i] < b) t.values.set(k, i * 4); } },
  /** a loop cut short, so it starts over from the wrong pose */
  seam: (c) => { c.duration *= 0.72; },
  /** the feet drift over the ground */
  slide: (c) => shift(c, (s, d) => [0.35 * Math.sin(Math.PI * s / d), 0, 0]),
  sink: (c) => shift(c, () => [0, -0.13, 0]),
  float: (c) => shift(c, () => [0, 0.1, 0]),
  /** only the arms move */
  stiff: (c) => { c.tracks = c.tracks.map((t) => { if (ARM.test(t.name) || t.times.length < 2) return t; const n = t.values.length / t.times.length, v = t.values.slice(0, n); for (let i = 0; i < t.times.length; i++) t.values.set(v, i * n); return t; }); },
};
window.plant = (name, { kind, at }) => { const c = M.clips.find((x) => x.name === name); c.tracks = c.tracks.map(dup); FAULTS[kind](c, at); M.forget(); };
