/**
 * The browser half of motion-check: loads one model, steps one clip and gives back what moved (track) and two pictures
 * (strip, paths). check.mjs drives it; measure.mjs turns the track into findings.
 *
 * Models face +z with their feet on y = 0, and use Meshy's bone names (LeftHand, RightFoot...).
 */
import * as THREE from 'three';
import { GLTFLoader } from '/three/examples/jsm/loaders/GLTFLoader.js';

const V = () => new THREE.Vector3();
const JOINTS = ['Hips', 'Spine', 'Spine01', 'Spine02', 'neck', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];
/** How far past the wrist the palm lies, in forearm lengths (as in sprites-3d/props.py). */
const PALM = 0.42;
const COLOURS = { LeftHand: '#1769ff', RightHand: '#e0281a', LeftFoot: '#0c8f8f', RightFoot: '#b06a00', Head: '#666666' };

let model, mixer, clips, props, H, renderer, scene, action = null;

/** A point cloud's own axes: long, wide, thin, with its half sizes along them. */
function axesOf(pts) {
  const c = V(); pts.forEach((p) => c.add(p)); c.divideScalar(pts.length);
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of pts) { const d = [p.x - c.x, p.y - c.y, p.z - c.z]; for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) m[i][k] += d[i] * d[k]; }
  const power = (skip) => {
    let v = new THREE.Vector3(0.61, 0.53, 0.59);
    for (let n = 0; n < 200; n++) { for (const s of skip) v.addScaledVector(s, -v.dot(s)); v = new THREE.Vector3(...m.map((r) => r[0] * v.x + r[1] * v.y + r[2] * v.z)).normalize(); }
    return v;
  };
  const long = power([]), wide = power([long]), thin = V().crossVectors(long, wide).normalize();
  const half = [long, wide, thin].map((a) => { const s = pts.map((p) => p.clone().sub(c).dot(a)); return [Math.min(...s), Math.max(...s)]; });
  return { c, axes: [long, wide, thin], half };
}

window.load = async (url, propFilter) => {
  if (renderer) renderer.dispose(); action = null;
  const g = await new GLTFLoader().loadAsync(url);
  model = g.scene; clips = g.animations; props = [];
  const want = propFilter ? new RegExp(propFilter) : null;
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    o.frustumCulled = false;
    if (!o.isMesh || o.isSkinnedMesh) return;
    let b = o; while (b && !b.isBone && !JOINTS.includes(b.name)) b = b.parent;
    if (want && !want.test(o.name)) { o.visible = false; return; }
    const at = o.geometry.attributes.position, pts = [], step = Math.max(1, Math.floor(at.count / 600));
    for (let i = 0; i < at.count; i += step) pts.push(V().fromBufferAttribute(at, i));
    props.push({ name: o.name, bone: b?.name ?? null, o, pts });
  });
  const box = new THREE.Box3();
  model.traverse((o) => { if (o.isSkinnedMesh) { o.computeBoundingBox(); box.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
  H = box.max.y - box.min.y;
  // a prop's axes, measured in the world at rest and kept in the prop's own space
  for (const p of props) {
    const w = p.pts.map((x) => x.clone().applyMatrix4(p.o.matrixWorld)), a = axesOf(w), inv = p.o.matrixWorld.clone().invert(), hand = p.bone && model.getObjectByName(p.bone);
    const from = hand ? hand.getWorldPosition(V()) : a.c, s = [0, 1].map((k) => a.c.clone().addScaledVector(a.axes[0], a.half[0][k]));
    s.sort((x, y) => y.distanceTo(from) - x.distanceTo(from));
    p.tip = s[0].clone().applyMatrix4(inv); p.butt = s[1].clone().applyMatrix4(inv);
    // the blade is the outer half, and `thin` stands square to its flat side. (Not its wide axis: a hook's or a sickle's outer half is widest along the haft.)
    const mid = s[0].clone().lerp(s[1], 0.5), dir = s[0].clone().sub(s[1]).normalize();
    const outer = w.filter((x) => x.clone().sub(mid).dot(dir) > 0), b = outer.length > 12 ? axesOf(outer) : a, size = b.half.map(([x, y]) => y - x);
    p.size = a.half.map(([x, y]) => (y - x) / H); p.flat = size[1] / Math.max(size[2], 1e-6);
    p.thin = b.c.clone().add(b.axes[2]).applyMatrix4(inv); p.mid = b.c.clone().applyMatrix4(inv);
  }
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1);
  scene = new THREE.Scene(); scene.background = new THREE.Color('#aeb6a6');
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a8578', 2.6)); const sun = new THREE.DirectionalLight('#ffffff', 2.2); sun.position.set(3, 5, 4); scene.add(sun);
  const grid = new THREE.GridHelper(H * 8, 16, '#6d7466', '#959d8d'); scene.add(grid); scene.add(model);
  mixer = new THREE.AnimationMixer(model);
  return { height: H, clips: clips.map((c) => ({ name: c.name, duration: c.duration })), props: props.map(({ name, bone, size, flat }) => ({ name, bone, size, flat })) };
};

function pose(name, t) {
  if (action?.getClip().name !== name) { mixer.stopAllAction(); action = mixer.clipAction(clips.find((c) => c.name === name)); action.setLoop(THREE.LoopOnce); action.clampWhenFinished = true; action.play(); }
  action.paused = false; action.enabled = true; action.time = Math.min(t, action.getClip().duration - 1e-5); mixer.update(0); model.updateMatrixWorld(true);
}
const palmOf = (side) => { const h = model.getObjectByName(side + 'Hand'), f = model.getObjectByName(side + 'ForeArm'); if (!h || !f) return null; const a = h.getWorldPosition(V()), b = f.getWorldPosition(V()); return a.clone().addScaledVector(a.clone().sub(b), PALM); };

/** Everything that moved, `fps` times a second, in body heights. */
window.track = (name, fps) => {
  const D = clips.find((c) => c.name === name).duration, n = Math.round(D * fps), out = { name, duration: D, fps, height: H, joints: {}, turns: {}, palms: { Left: [], Right: [] }, props: props.map((p) => ({ name: p.name, bone: p.bone, size: p.size, flat: p.flat, tip: [], butt: [], thin: [], shown: [], near: { Left: [], Right: [], Head: [] } })), low: [] };
  const bones = JOINTS.map((j) => [j, model.getObjectByName(j)]).filter(([, b]) => b), skins = []; model.traverse((o) => o.isSkinnedMesh && skins.push(o));
  const arr = (v) => [v.x / H, v.y / H, v.z / H], q = new THREE.Quaternion(), v = V();
  for (let i = 0; i <= n; i++) {
    pose(name, i / fps);
    for (const [j, b] of bones) { (out.joints[j] ??= []).push(arr(b.getWorldPosition(v))); (out.turns[j] ??= []).push(b.getWorldQuaternion(q).toArray()); }
    const palms = { Left: palmOf('Left'), Right: palmOf('Right') }; for (const s of ['Left', 'Right']) if (palms[s]) out.palms[s].push(arr(palms[s]));
    const head = model.getObjectByName('Head'), end = model.getObjectByName('head_end') ?? model.getObjectByName('headfront'), face = head ? head.getWorldPosition(V()) : null; if (face && end) face.lerp(end.getWorldPosition(V()), 0.4);
    props.forEach((p, k) => {
      const o = out.props[k], M = p.o.matrixWorld, tip = p.tip.clone().applyMatrix4(M);
      o.tip.push(arr(tip)); o.butt.push(arr(p.butt.clone().applyMatrix4(M))); o.thin.push(arr(p.thin.clone().applyMatrix4(M).sub(p.mid.clone().applyMatrix4(M)).normalize().multiplyScalar(H)));
      const w = p.pts.map((x) => x.clone().applyMatrix4(M)); o.shown.push(w.some((x) => x.distanceTo(w[0]) > 0.02 * H));
      for (const [s, at] of [['Left', palms.Left], ['Right', palms.Right], ['Head', face]]) if (at) o.near[s].push(Math.min(...w.map((x) => x.distanceTo(at))) / H);
    });
    let low = Infinity;
    for (const m of skins) { m.skeleton.update(); const at = m.geometry.attributes.position, st = Math.max(1, Math.floor(at.count / 1200)); for (let k = 0; k < at.count; k += st) { m.getVertexPosition(k, v).applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; } }
    out.low.push(low / H);
  }
  return out;
};

const VIEWS = { side: { yaw: Math.PI / 2, pitch: 0.05 }, otherside: { yaw: -Math.PI / 2, pitch: 0.05 }, front: { yaw: 0, pitch: 0.05 }, game: { yaw: 0.6, pitch: 0.8 } };
/** A flat camera that holds the whole move, from one side. */
function camera(view, pts, aspect) {
  const { yaw, pitch } = VIEWS[view], dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, H * 40); cam.position.copy(dir).multiplyScalar(H * 15); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
  const b = new THREE.Box3(); for (const p of pts) b.expandByPoint(p.clone().applyMatrix4(cam.matrixWorldInverse));
  const c = b.getCenter(V()), w = Math.max((b.max.x - b.min.x) / 2, (b.max.y - b.min.y) / 2 * aspect) * 1.06;
  cam.left = c.x - w; cam.right = c.x + w; cam.top = c.y + w / aspect; cam.bottom = c.y - w / aspect; cam.updateProjectionMatrix(); return cam;
}
/** Where the body and its props reach at these moments (a few hundred points each); close: only the head and hands. */
function reach(name, times, close = false) {
  const pts = [], skins = []; model.traverse((o) => o.isSkinnedMesh && skins.push(o));
  for (const t of times) {
    pose(name, t);
    if (close) { for (const j of ['Head', 'LeftHand', 'RightHand']) { const b = model.getObjectByName(j); if (b) { const p = b.getWorldPosition(V()); for (const d of [-0.13, 0.13]) for (const e of [-0.13, 0.13]) pts.push(p.clone().add(new THREE.Vector3(d * H, e * H, d * H))); } } continue; }
    for (const m of skins) { m.skeleton.update(); const n = m.geometry.attributes.position.count, st = Math.max(1, Math.floor(n / 250)); for (let k = 0; k < n; k += st) pts.push(m.getVertexPosition(k, V()).applyMatrix4(m.matrixWorld)); }
    for (const p of props) for (let k = 0; k < p.pts.length; k += 6) pts.push(p.pts[k].clone().applyMatrix4(p.o.matrixWorld));
  }
  return pts;
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); return [c, x]; };
const span = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));

/** The strip: rows of { label, view, times, marks } as pictures of the pose, each with its second under it. */
window.strip = (name, rows, tile, title) => {
  const cols = Math.max(...rows.map((r) => r.times.length)), [c, x] = canvas(cols * tile, 26 + rows.length * (tile + 22)); renderer.setSize(tile, tile, false);
  x.fillStyle = '#111'; x.font = 'bold 15px sans-serif'; x.fillText(title, 6, 18);
  rows.forEach((r, y) => {
    const cam = camera(r.view, reach(name, r.times, r.close), 1), top = 26 + y * (tile + 22);
    r.times.forEach((t, i) => {
      pose(name, t); renderer.render(scene, cam); x.drawImage(renderer.domElement, i * tile, top + 20, tile - 2, tile - 2);
      const hit = r.hit != null && Math.abs(t - r.hit) < 1e-3; if (hit) { x.strokeStyle = '#e0281a'; x.lineWidth = 4; x.strokeRect(i * tile + 2, top + 22, tile - 6, tile - 6); }
      x.fillStyle = hit ? '#e0281a' : '#111'; x.font = '13px sans-serif'; x.fillText(`${t.toFixed(2)} s${hit ? ' hit' : ''}`, i * tile + tile - (hit ? 66 : 44), top + 15); if (!i) { x.font = 'bold 13px sans-serif'; x.fillText(r.label, 6, top + 15); }
    });
  });
  return c.toDataURL('image/jpeg', 0.88);
};

/**
 * The paths: from the side and the front, three faint poses under the lines the hands, feet and the weapon's tip draw,
 * a dot every 1/30 s (dots far apart = fast, bunched = slow), the weapon itself drawn as a thin stroke each dot; then
 * the speeds over time. `from` and `to` cut the paths to a stretch.
 */
window.paths = (name, tr, { side = 'side', from = 0, to = tr.duration, hit = null, striker = null, title }) => {
  const W = 760, HH = 600, G = 280, TOP = 48, [c, x] = canvas(W * 2, TOP + HH + G), at = (a) => new THREE.Vector3(...a).multiplyScalar(H);
  x.fillStyle = '#111'; x.font = 'bold 15px sans-serif'; x.fillText(title, 6, 18);
  const i0 = Math.round(from * tr.fps), i1 = Math.min(tr.low.length - 1, Math.round(to * tr.fps)), dot = Math.max(1, Math.round(tr.fps / 30));
  const ghosts = hit != null ? [from, (from + hit) / 2, hit, to] : span(from, to, 4);
  const lines = { ...Object.fromEntries(['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'Head'].filter((j) => tr.joints[j]).map((j) => [j, { p: tr.joints[j], col: COLOURS[j] }])) };
  const tool = tr.props.find((p) => p.name === striker); if (tool) lines[tool.name + ' tip'] = { p: tool.tip, col: '#8a1fc7' };
  renderer.setSize(W, HH, false);
  [side, 'front'].forEach((view, k) => {
    const cam = camera(view, reach(name, span(from, to, 9)), W / HH), ox = k * W;
    scene.background.set('#ffffff');
    ghosts.forEach((t, i) => { pose(name, t); renderer.render(scene, cam); x.globalAlpha = i === (hit != null ? 2 : 3) ? 0.6 : 0.28; x.globalCompositeOperation = 'multiply'; x.drawImage(renderer.domElement, ox, TOP, W, HH); });
    scene.background.set('#aeb6a6'); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    x.save(); x.beginPath(); x.rect(ox, TOP, W, HH); x.clip();
    const px = (a) => { const v = at(a).project(cam); return [ox + (v.x + 1) / 2 * W, TOP + (1 - v.y) / 2 * HH]; };
    if (tool) for (let i = i0; i <= i1; i += dot) { x.strokeStyle = `hsla(${280 - 100 * (i - i0) / (i1 - i0)},70%,45%,.35)`; x.lineWidth = 2; x.beginPath(); x.moveTo(...px(tool.butt[i])); x.lineTo(...px(tool.tip[i])); x.stroke(); }
    for (const [n, l] of Object.entries(lines)) {
      x.strokeStyle = x.fillStyle = l.col; x.lineWidth = 2; x.beginPath(); for (let i = i0; i <= i1; i++) { const p = px(l.p[i]); i === i0 ? x.moveTo(...p) : x.lineTo(...p); } x.stroke();
      for (let i = i0; i <= i1; i += dot) { x.beginPath(); x.arc(...px(l.p[i]), 3.2, 0, 7); x.fill(); }
      const s = px(l.p[i0]); x.lineWidth = 3; x.beginPath(); x.arc(...s, 8, 0, 7); x.stroke(); if (hit != null) { const h = px(l.p[Math.min(i1, Math.round(hit * tr.fps))]); x.fillRect(h[0] - 6, h[1] - 6, 12, 12); }
    }
    x.restore(); x.fillStyle = '#111'; x.font = 'bold 13px sans-serif'; x.fillText(view === 'front' ? 'from the front' : 'from the side', ox + 8, TOP + 18); x.strokeStyle = '#999'; x.lineWidth = 1; x.strokeRect(ox, TOP, W, HH);
  });
  let lx = 6; x.font = 'bold 13px sans-serif'; for (const [n, l] of Object.entries(lines)) { x.fillStyle = l.col; x.fillText(n, lx, 38); lx += x.measureText(n).width + 16; }
  x.fillStyle = '#444'; x.font = '13px sans-serif'; x.fillText(`ring = start${hit != null ? ', square = hit' : ''}, a dot every 1/30 s: far apart is fast, bunched is slow`, lx + 4, 38);
  // speeds, body heights a second
  const T = TOP + HH + 26, B = TOP + HH + G - 28, spd = (p, i) => i < 1 ? 0 : Math.hypot(...p[i].map((a, d) => a - p[i - 1][d])) * tr.fps, X = (i) => 50 + (W * 2 - 70) * i / (tr.low.length - 1);
  const all = Object.entries(lines).map(([n, l]) => [n, l.col, tr.low.map((_, i) => spd(l.p, i))]), top = Math.max(1, ...all.flatMap(([, , s]) => s));
  x.strokeStyle = '#999'; x.strokeRect(50, T, W * 2 - 70, B - T); x.fillStyle = '#444'; x.fillText(`speed, body heights a second (top ${top.toFixed(1)})`, 56, T - 7);
  for (let s = 0; s <= tr.duration + 1e-6; s += tr.duration > 4 ? 1 : 0.1) { const i = s * tr.fps; x.fillText(s.toFixed(1), X(i) - 9, B + 17); x.strokeStyle = '#e4e4e4'; x.beginPath(); x.moveTo(X(i), T); x.lineTo(X(i), B); x.stroke(); }
  if (hit != null) { x.strokeStyle = '#e0281a'; x.lineWidth = 2; x.beginPath(); x.moveTo(X(hit * tr.fps), T); x.lineTo(X(hit * tr.fps), B); x.stroke(); }
  for (const [, col, s] of all) { x.strokeStyle = col; x.lineWidth = 2; x.beginPath(); s.forEach((v, i) => { const y = B - (B - T) * v / top; i ? x.lineTo(X(i), y) : x.moveTo(X(i), y); }); x.stroke(); }
  return c.toDataURL('image/jpeg', 0.88);
};
/** For the self test, which plants faults in good moves (faults.js). */
window.motion = { THREE, get model() { return model; }, get clips() { return clips; }, get props() { return props; }, get height() { return H; }, forget() { mixer.stopAllAction(); mixer.uncacheRoot(model); mixer = new THREE.AnimationMixer(model); action = null; } };
window.ready = 1;
