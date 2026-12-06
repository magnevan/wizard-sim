/**
 * The map editor's building mode (editor.html?building=<name>; tools/map-editor/README.md, "Buildings"): one building
 * on an empty floor, built from volumes (lab/building/model.ts). The document is a file the dev server holds
 * (map-editor/buildings.ts); every change is saved at once, and a change to the file from outside (Claude's Edit)
 * comes back as building:update. ?viewer=1 hides the panels, ?cam=concept|game|top or ?yaw=&pitch= sets the camera,
 * ?clay=0|1 and ?ao=0|1 the look (scripts/building-shot.mjs takes its pictures that way). Dev only.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { setupStage } from '../kit-render';
import { disposeGroup, M, volumeGroup } from '../building/mesh';
import { blank, centroid, chamferAll, chamferAt, defaultRoof, isConvex, newVolume, ridge, type Building, type Pt, type RoofKind } from '../building/model';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const hot = import.meta.hot!;
const q = new URLSearchParams(location.search);
let name = q.get('building') || 'library';
const viewer = !!q.get('viewer');
document.body.classList.add('building');
if (viewer) document.body.classList.add('viewer');
document.title = 'Building editor';

// ---- three ----
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);
const world = new THREE.Scene();
const sun = setupStage(renderer, world);
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, far: 400 });
sun.shadow.camera.updateProjectionMatrix();
/** where the sun stands from what the camera looks at: from the front right, as the concept pictures are lit */
const SUN = new THREE.Vector3(34, 46, 30);
const cam = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.5, 1200);
const controls = new OrbitControls(cam, renderer.domElement);
controls.screenSpacePanning = false;
controls.zoomToCursor = true;
controls.maxPolarAngle = Math.PI / 2 - 0.02;
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

const floor = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa59c8e, roughness: 1 }));
floor.receiveShadow = true; world.add(floor);
const grid = new THREE.GridHelper(160, 80, 0x6d655a, 0x9d9486);
grid.position.y = 0.02; (grid.material as THREE.Material).transparent = true; (grid.material as THREE.Material).opacity = 0.55; world.add(grid);

// ambient occlusion: the dark in corners and under overhangs that makes depth read
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { samples: 4, type: THREE.HalfFloatType }));
composer.addPass(new RenderPass(world, cam));
const gtao = new GTAOPass(world, cam, innerWidth, innerHeight);
gtao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.5, thickness: 1.2, scale: 1.25, samples: 16 });
composer.addPass(gtao);
composer.addPass(new OutputPass());

// ---- state ----
type Tool = 'select' | 'box' | 'poly';
let doc: Building = blank(name), committed = JSON.stringify(doc), hasConcept = false;
let names: string[] = [];
const undo: string[] = [], redo: string[] = [];
let sel: string | null = null, selVertex: number | null = null, tool: Tool = 'select';
let clay = q.get('clay') !== '0', ao = q.get('ao') !== '0', gridOn = true;
let conceptMode: 'off' | 'side' | 'over' = viewer ? 'off' : 'side';
const U = () => doc.cell * M;                     // units per cell
const std = (c: number, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const MATS = { wall: std(0xdcc9a4), roof: std(0x5a6080, 0.7), clay: std(0xb4aea5, 0.9) };
const vol = (id: string | null) => doc.volumes.find((v) => v.id === id);

const built = new THREE.Group(); world.add(built);
const overlay = new THREE.Group(); world.add(overlay);     // the selection's outline and handles, and a shape being drawn
const handleGeo = new THREE.SphereGeometry(1, 16, 12);
const HMAT = {
  v: new THREE.MeshBasicMaterial({ color: 0xff8a3d, depthTest: false }), vsel: new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }),
  m: new THREE.MeshBasicMaterial({ color: 0xffd9b8, depthTest: false, transparent: true, opacity: 0.85 }),
  top: new THREE.MeshBasicMaterial({ color: 0x4aa3ff, depthTest: false }),
};
const lineMat = new THREE.LineBasicMaterial({ color: 0xff8a3d, depthTest: false, transparent: true });
type Handle = { type: 'v' | 'm'; i: number } | { type: 'top' };

function rebuild() {
  disposeGroup(built); built.clear();
  const mats = clay ? { wall: MATS.clay, roof: MATS.clay } : MATS;
  for (const v of doc.volumes) if (v.poly.length >= 3) built.add(volumeGroup(v, doc.cell, mats));
  rebuildOverlay();
}
const at = (p: Pt, h: number) => new THREE.Vector3(p[0] * U(), h * M, p[1] * U());
function outline(pts: Pt[], h: number, closed: boolean) {
  const g = new THREE.BufferGeometry().setFromPoints((closed ? [...pts, pts[0]] : pts).map((p) => at(p, h)));
  const l = new THREE.Line(g, lineMat); l.renderOrder = 11; l.frustumCulled = false;
  return l;
}
function rebuildOverlay() {
  disposeGroup(overlay); overlay.clear();
  const v = vol(sel);
  if (v && !viewer) {
    overlay.add(outline(v.poly, v.top, true), outline(v.poly, v.base, true));
    const add = (pos: THREE.Vector3, mat: THREE.Material, h: Handle, size: number) => {
      const m = new THREE.Mesh(handleGeo, mat); m.position.copy(pos); m.renderOrder = 12; m.userData.h = h; m.userData.size = size;
      overlay.add(m);
    };
    v.poly.forEach((p, i) => {
      add(at(p, v.top), selVertex === i ? HMAT.vsel : HMAT.v, { type: 'v', i }, 1);
      const n = v.poly[(i + 1) % v.poly.length];
      add(at([(p[0] + n[0]) / 2, (p[1] + n[1]) / 2], v.top), HMAT.m, { type: 'm', i }, 0.6);
    });
    add(at(centroid(v.poly), v.top).add(new THREE.Vector3(0, 0.01, 0)), HMAT.top, { type: 'top' }, 1.25);
  }
  if (drawing) {
    if (drawing.kind === 'box') { const [a, b] = [drawing.a, drawing.b]; overlay.add(outline([a, [b[0], a[1]], b, [a[0], b[1]]], 0.05, true)); }
    else overlay.add(outline([...drawing.pts, drawing.hover], 0.05, false));
  }
}

// ---- the document ----
const call = async (path: string, body?: unknown) => {
  const r = await fetch(`/__map/${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { toast(j.error ?? `${path} failed`, true); return null; }
  return j;
};
let saveTimer = 0, saveState: 'saved' | 'saving' = 'saved';
function scheduleSave() {
  saveState = 'saving'; clearTimeout(saveTimer);
  saveTimer = window.setTimeout(async () => { await call('building', { name, doc }); saveState = 'saved'; renderTop(); }, 250);
}
/** After changing doc: one undo step, saved, drawn. */
function commit() {
  const now = JSON.stringify(doc);
  if (now === committed) { rebuild(); renderUI(); return; }
  undo.push(committed); if (undo.length > 200) undo.shift();
  redo.length = 0; committed = now;
  scheduleSave(); rebuild(); renderUI();
}
function step(from: string[], to: string[]) {
  const s = from.pop(); if (!s) return;
  to.push(committed); committed = s; doc = JSON.parse(s);
  if (!vol(sel)) sel = null;
  selVertex = null; scheduleSave(); rebuild(); renderUI();
}
async function open(n: string) {
  const r = await call(`building?name=${n}`);
  if (!r) return;
  name = n; doc = r.doc; hasConcept = r.concept; committed = JSON.stringify(doc); undo.length = redo.length = 0; sel = null; selVertex = null;
  history.replaceState(null, '', `?building=${n}${viewer ? '&viewer=1' : ''}`);
  ($('bc-img') as HTMLImageElement).src = hasConcept ? `/__map/building-image?name=${n}&t=${Date.now()}` : '';
  rebuild(); renderUI(); renderConcept();
  view(q.get('cam') ?? (doc.concept?.cam ? 'concept' : 'game'));
}
hot.on('building:update', (d: { name: string; doc: Building }) => {
  if (d.name !== name || JSON.stringify(d.doc) === committed) return;
  undo.push(committed); committed = JSON.stringify(d.doc); doc = d.doc;
  if (!vol(sel)) sel = null;
  selVertex = null; rebuild(); renderUI(); toast('The building file changed: Ctrl+Z goes back');
});

// ---- cameras ----
function bounds(): THREE.Box3 {
  const b = new THREE.Box3();
  for (const v of doc.volumes) { for (const p of v.poly) b.expandByPoint(at(p, v.base)); b.expandByPoint(at(centroid(v.poly), ridge(v, doc.cell))); }
  if (b.isEmpty()) b.set(new THREE.Vector3(-12, 0, -8), new THREE.Vector3(12, 10, 8));
  return b;
}
/** Look at the whole building from a bearing (degrees: 0 from the south, negative from the west) and elevation. */
function lookFrom(yaw: number, pitch: number) {
  const s = bounds().getBoundingSphere(new THREE.Sphere()), y = THREE.MathUtils.degToRad(yaw), p = THREE.MathUtils.degToRad(Math.min(pitch, 89.5));
  const dist = (s.radius * 0.95) / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2) * Math.min(1, cam.aspect));
  controls.target.copy(s.center);
  cam.position.copy(s.center).add(new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).multiplyScalar(dist));
  controls.update();
}
function setFov(f: number) { cam.fov = f; cam.updateProjectionMatrix(); }
function view(kind: string) {
  const c = doc.concept?.cam;
  if (q.get('yaw') != null || q.get('pitch') != null) { lookFrom(Number(q.get('yaw') ?? 0), Number(q.get('pitch') ?? 46)); q.delete('yaw'); q.delete('pitch'); return; }
  if (kind === 'concept' && c) { setFov(c.fov); cam.position.set(...c.pos); controls.target.set(...c.target); controls.update(); return; }
  if (kind === 'concept') return lookFrom(-22, 36);
  if (kind === 'top') return lookFrom(0, 89.5);
  if (kind === 'front') return lookFrom(0, 8);
  lookFrom(0, 46);
}
function keepConceptCamera() {
  doc.concept = { ...doc.concept, cam: { pos: cam.position.toArray().map((n) => +n.toFixed(2)) as [number, number, number], target: controls.target.toArray().map((n) => +n.toFixed(2)) as [number, number, number], fov: cam.fov } };
  commit(); toast('This view is now the concept camera (H returns to it)');
}

// ---- a figure for scale: the game's wizard, 1.74 m ----
const wizUrl = Object.values(import.meta.glob<string>('../../../../../content/assets/models/wizard.glb', { eager: true, query: '?url', import: 'default' }))[0];
const figure = new THREE.Group(); figure.visible = false; world.add(figure);
let figureLoad: Promise<void> | null = null;
function showFigure(on: boolean, where?: THREE.Vector3) {
  figure.visible = on;
  if (where) figure.position.copy(where);
  if (on) figureLoad ??= (async () => {
    if (!wizUrl) return;
    const [{ GLTFLoader }, meta] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('../../../../../content/assets/models/wizard.json')]);
    const o = (await new GLTFLoader().loadAsync(wizUrl)).scene;
    o.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = true; });
    const m = meta.default as { show?: string[]; props?: { node: string; name?: string }[] };
    const show = new Set(m.show ?? []), norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const hide = new Set((m.props ?? []).filter((p) => !show.has(p.name ?? '')).map((p) => norm(p.node)));
    o.traverse((c) => { if (hide.has(norm(c.name))) c.visible = false; });
    const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), k = (1.74 * M) / s.y;
    o.scale.setScalar(k); o.position.y = -b.min.y * k; o.rotation.y = 0.4;
    figure.add(o);
  })();
  renderTop();
}

// ---- pointer: drawing, selecting, dragging ----
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function aim(ev: { clientX: number; clientY: number }) {
  ndc.set((ev.clientX / innerWidth) * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, cam);
}
/** Where the pointer's ray meets the level plane at height y (units). */
function onLevel(ev: PointerEvent, y = 0): THREE.Vector3 | null {
  aim(ev);
  return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), new THREE.Vector3());
}
const snap = (n: number) => Math.round(n * 2) / 2;      // half a cell
const cellAt = (p: THREE.Vector3): Pt => [snap(p.x / U()), snap(p.z / U())];
type Drawing = { kind: 'box'; a: Pt; b: Pt } | { kind: 'poly'; pts: Pt[]; hover: Pt };
let drawing: Drawing | null = null;
type Drag = { kind: 'move'; from: THREE.Vector3; orig: Pt[]; y: number } | { kind: 'vertex'; i: number } | { kind: 'top'; plane: THREE.Plane } | null;
let drag: Drag = null, lastGround: THREE.Vector3 | null = null;

function finishPoly() {
  if (drawing?.kind !== 'poly') return;
  const pts = drawing.pts; drawing = null;
  if (pts.length >= 3) { const v = newVolume(doc, pts); doc.volumes.push(v); sel = v.id; selVertex = null; setTool('select'); if (!isConvex(pts)) toast('That outline bends inward: its roof will be wrong. Build it from two volumes instead', true); }
  commit();
}
const cv = renderer.domElement;
cv.addEventListener('pointerdown', (ev) => {
  if (ev.button !== 0 || viewer) return;
  const g = onLevel(ev);
  if (tool === 'box' && g) { controls.enabled = false; cv.setPointerCapture(ev.pointerId); const a = cellAt(g); drawing = { kind: 'box', a, b: a }; rebuildOverlay(); return; }
  if (tool === 'poly' && g) {
    controls.enabled = false;
    const p = cellAt(g);
    if (drawing?.kind !== 'poly') drawing = { kind: 'poly', pts: [p], hover: p };
    else if (drawing.pts.length >= 3 && p[0] === drawing.pts[0][0] && p[1] === drawing.pts[0][1]) return finishPoly();
    else if (!drawing.pts.some((o) => o[0] === p[0] && o[1] === p[1])) drawing.pts.push(p);
    rebuildOverlay(); return;
  }
  aim(ev);
  const v = vol(sel);
  const hit = v ? ray.intersectObjects(overlay.children.filter((o) => o.userData.h), false)[0] : undefined;
  if (v && hit) {
    const h = hit.object.userData.h as Handle;
    controls.enabled = false; cv.setPointerCapture(ev.pointerId);
    if (h.type === 'top') {
      // a plane through the handle, upright and facing the camera: the pointer's height on it is the new top
      const n = cam.position.clone().sub(hit.object.position).setY(0).normalize();
      drag = { kind: 'top', plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, hit.object.position) };
    } else if (h.type === 'm') {
      const a = v.poly[h.i], b = v.poly[(h.i + 1) % v.poly.length];
      v.poly.splice(h.i + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      selVertex = h.i + 1; drag = { kind: 'vertex', i: h.i + 1 }; rebuild();
    } else { selVertex = h.i; drag = { kind: 'vertex', i: h.i }; rebuildOverlay(); renderInspect(); }
    return;
  }
  const body = ray.intersectObjects(built.children, true)[0];
  if (body) {
    let o: THREE.Object3D | null = body.object;
    while (o && !o.userData.vol) o = o.parent;
    sel = (o?.userData.vol as string) ?? null; selVertex = null;
    const sv = vol(sel);
    if (sv) { controls.enabled = false; cv.setPointerCapture(ev.pointerId); drag = { kind: 'move', from: body.point.clone(), orig: sv.poly.map((p): Pt => [p[0], p[1]]), y: body.point.y }; }
    rebuildOverlay(); renderUI(); return;
  }
  if (sel) { sel = null; selVertex = null; rebuildOverlay(); renderUI(); }
}, true);
cv.addEventListener('pointermove', (ev) => {
  lastGround = onLevel(ev);
  if (drawing && lastGround) {
    const p = cellAt(lastGround);
    if (drawing.kind === 'box') { if (ev.buttons & 1) drawing.b = p; } else drawing.hover = p;
    rebuildOverlay(); return;
  }
  const v = vol(sel);
  if (!drag || !v) return;
  if (drag.kind === 'move') {
    const p = onLevel(ev, drag.y); if (!p) return;
    const dx = snap((p.x - drag.from.x) / U()), dy = snap((p.z - drag.from.z) / U());
    v.poly = drag.orig.map((o): Pt => [o[0] + dx, o[1] + dy]);
  } else if (drag.kind === 'vertex') {
    const p = onLevel(ev, v.top * M); if (!p) return;
    v.poly[drag.i] = cellAt(p);
  } else {
    aim(ev);
    const p = ray.ray.intersectPlane(drag.plane, new THREE.Vector3()); if (!p) return;
    v.top = Math.max(v.base + 0.25, Math.round((p.y / M) * 4) / 4);
  }
  rebuild(); renderInspect();
});
cv.addEventListener('pointerup', (ev) => {
  if (ev.button !== 0) return;
  controls.enabled = true;
  if (drawing?.kind === 'box') {
    const { a, b } = drawing; drawing = null;
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    if (x1 - x0 >= 0.5 && y1 - y0 >= 0.5) { const v = newVolume(doc, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]); doc.volumes.push(v); sel = v.id; selVertex = null; setTool('select'); }
    commit(); return;
  }
  if (drag) {
    const v = vol(sel);
    // a corner dropped on its neighbour, or in line with both, is one corner too many
    if (v && drag.kind === 'vertex' && v.poly.length > 3) {
      const i = drag.i, n = v.poly.length, p = v.poly[i];
      if ([v.poly[(i + 1) % n], v.poly[(i - 1 + n) % n]].some((o) => o[0] === p[0] && o[1] === p[1])) { v.poly.splice(i, 1); selVertex = null; }
    }
    drag = null; commit();
  }
});

// ---- keys ----
function nudge(dx: number, dy: number) { const v = vol(sel); if (!v) return; v.poly = v.poly.map((p): Pt => [p[0] + dx, p[1] + dy]); commit(); }
function remove() {
  const v = vol(sel); if (!v) return;
  if (selVertex != null && v.poly.length > 3) { v.poly.splice(selVertex, 1); selVertex = null; }
  else { doc.volumes = doc.volumes.filter((o) => o !== v); sel = null; }
  commit();
}
function duplicate() {
  const v = vol(sel); if (!v) return;
  const c = newVolume(doc, v.poly.map((p): Pt => [p[0] + 1, p[1] + 1]), `${v.name} copy`);
  Object.assign(c, { base: v.base, top: v.top, roof: { ...v.roof } });
  doc.volumes.push(c); sel = c.id; selVertex = null; commit();
}
function setTool(t: Tool) { tool = t; drawing = null; cv.style.cursor = t === 'select' ? '' : 'crosshair'; rebuildOverlay(); renderTools(); renderHelp(); }
addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement;
  if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (k === 'z') { e.preventDefault(); step(undo, redo); } else if (k === 'y') { e.preventDefault(); step(redo, undo); } else if (k === 'd') { e.preventDefault(); duplicate(); }
    return;
  }
  const arrows: Record<string, [number, number]> = { arrowleft: [-0.5, 0], arrowright: [0.5, 0], arrowup: [0, -0.5], arrowdown: [0, 0.5] };
  if (arrows[k]) { e.preventDefault(); nudge(...arrows[k]); return; }
  switch (k) {
    case 'v': setTool('select'); break; case 'b': setTool('box'); break; case 'p': setTool('poly'); break;
    case 'enter': finishPoly(); break;
    case 'escape': if (drawing) { drawing = null; rebuildOverlay(); } else if ($('keys').style.display === 'block') $('keys').style.display = 'none'; else { sel = null; selVertex = null; rebuildOverlay(); renderUI(); } break;
    case 'delete': case 'backspace': remove(); break;
    case 'y': clay = !clay; rebuild(); renderTop(); break;
    case 'o': ao = !ao; renderTop(); break;
    case 'l': gridOn = !gridOn; renderTop(); break;
    case 'k': conceptMode = conceptMode === 'off' ? 'side' : conceptMode === 'side' ? 'over' : 'off'; renderConcept(); renderTop(); break;
    case 'h': view('concept'); break; case 'g': setFov(28); view('game'); break; case 't': view('top'); break; case 'f': view('front'); break;
    case 'w': showFigure(!figure.visible, lastGround ?? undefined); break;
    case '?': $('keys').style.display = $('keys').style.display === 'block' ? 'none' : 'block'; break;
    case 'pageup': case 'pagedown': { const v = vol(sel); if (v) { v.top = Math.max(v.base + 0.25, v.top + (k === 'pageup' ? 0.5 : -0.5)); commit(); } break; }
  }
});

// ---- panels ----
let toastT = 0;
function toast(msg: string, bad = false) {
  const t = $('toast'); t.textContent = msg; t.style.background = bad ? 'var(--red)' : 'var(--slate)'; t.style.opacity = '1';
  clearTimeout(toastT); toastT = window.setTimeout(() => { t.style.opacity = '0'; }, bad ? 5000 : 2200);
}
const on = (b: boolean) => (b ? 'class="btn on"' : 'class="btn"');
function renderTop() {
  grid.visible = gridOn && !viewer;
  $('top').innerHTML = `<b>Building</b>
    <select id="b-name">${names.map((n) => `<option ${n === name ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    <button id="b-new" title="A new, empty building">+ new</button>
    <span class="chip ${saveState === 'saved' ? 'ok' : 'warn'}">${saveState === 'saved' ? 'saved' : 'saving…'}</span>
    <span class="grow"></span>
    <button id="b-clay" ${on(clay)} title="One plain grey for everything: judge the shape, not the colour (Y)">Clay</button>
    <button id="b-ao" ${on(ao)} title="Shade in corners and under overhangs (O)">Shade</button>
    <button id="b-grid" ${on(gridOn)} title="The grid: one cell is ${doc.cell} m (L)">Grid</button>
    <button id="b-fig" ${on(figure.visible)} title="A wizard, 1.74 m, at the cursor (W)">Wizard</button>
    <button id="b-concept" ${on(conceptMode !== 'off')} title="The concept picture: beside the view, over it, hidden (K)">Concept${conceptMode === 'over' ? ': over' : ''}</button>
    <span class="seg"><button data-v="concept" title="The concept picture's camera (H)">Concept cam</button><button data-v="game" title="The game's camera (G)">Game</button><button data-v="top" title="Straight down (T)">Top</button><button data-v="front" title="Low, from the front (F)">Front</button></span>
    <a class="btn" href="?scene=patch-b" title="Back to the maps">Maps</a><button id="b-keys">?</button>`;
  $('b-name').onchange = (e) => void open((e.target as HTMLSelectElement).value);
  $('b-new').onclick = async () => {
    const n = prompt('Name (lower-case letters, digits, dashes):')?.trim(); if (!n) return;
    if (await call('building-new', { name: n })) { names = [...names, n].sort(); await open(n); }
  };
  $('b-clay').onclick = () => { clay = !clay; rebuild(); renderTop(); };
  $('b-ao').onclick = () => { ao = !ao; renderTop(); };
  $('b-grid').onclick = () => { gridOn = !gridOn; renderTop(); };
  $('b-fig').onclick = () => showFigure(!figure.visible, figure.position.lengthSq() ? undefined : new THREE.Vector3(0, 0, bounds().max.z + 3));
  $('b-concept').onclick = () => { conceptMode = conceptMode === 'off' ? 'side' : conceptMode === 'side' ? 'over' : 'off'; renderConcept(); renderTop(); };
  $('b-keys').onclick = () => { $('keys').style.display = $('keys').style.display === 'block' ? 'none' : 'block'; };
  $('top').querySelectorAll<HTMLElement>('[data-v]').forEach((b) => { b.onclick = () => { if (b.dataset.v === 'game') setFov(28); view(b.dataset.v!); }; });
}
const TOOLS: [Tool, string, string, string][] = [['select', 'V', '➤', 'Select: click a volume, drag it, drag its corners and its top'], ['box', 'B', '▭', 'Box: drag a rectangle on the floor'], ['poly', 'P', '⬠', 'Outline: click corner by corner; click the first again (or Enter) to close']];
function renderTools() {
  $('tools').innerHTML = TOOLS.map(([t, k, g, tip]) => `<button data-t="${t}" class="${t === tool ? 'on' : ''}" title="${tip}"><span>${g}</span><kbd>${k}</kbd></button>`).join('');
  $('tools').querySelectorAll<HTMLElement>('button').forEach((b) => { b.onclick = () => setTool(b.dataset.t as Tool); });
}
function renderHelp() {
  $('help').textContent = tool === 'box' ? 'Drag a rectangle on the floor. It snaps to half cells.'
    : tool === 'poly' ? 'Click each corner; click the first corner again or press Enter to close. Esc cancels. Keep it convex (no inward bends).'
    : 'Click a volume. Drag it to move · orange dots: corners · pale dots: add a corner · blue dot: height. Right-drag orbits, middle-drag pans, wheel zooms. ? for keys.';
}
const num = (label: string, k: string, val: number, stepBy: number, unit = 'm', tip = '') => `<div class="row" title="${tip}"><label>${label}</label><input type="number" data-k="${k}" value="${+val.toFixed(2)}" step="${stepBy}" style="width:70px"> <span class="meta">${unit}</span></div>`;
function renderInspect() {
  const v = vol(sel), box = $('inspect');
  if (!v) {
    box.innerHTML = `<h3>${esc(name)}</h3>
      <div class="row"><textarea id="b-notes" placeholder="Notes" style="width:100%;height:54px;font:inherit;border:1px solid var(--line);border-radius:6px;padding:5px;box-sizing:border-box">${esc(doc.notes)}</textarea></div>
      <div class="row"><label>Lens</label><input type="range" id="b-fov" min="6" max="50" step="1" value="${cam.fov}" style="width:120px"> <span class="meta" id="b-fovn">${cam.fov}°</span></div>
      <div class="row"><button class="btn" id="b-keep" title="Line the view up with the concept picture (Concept: over helps), then keep it">Keep this view as the concept camera</button></div>
      <div class="row"><label>Concept</label><button class="btn" id="b-pic">${hasConcept ? 'Replace the picture' : 'Add a picture'}</button><input type="file" id="b-file" accept="image/*" hidden></div>
      <p class="meta">One cell is ${doc.cell} m. Volumes overlap freely; nothing is cut.</p>`;
    $('b-notes').onchange = (e) => { doc.notes = (e.target as HTMLTextAreaElement).value; commit(); };
    $('b-fov').oninput = (e) => { setFov(Number((e.target as HTMLInputElement).value)); $('b-fovn').textContent = `${cam.fov}°`; };
    $('b-keep').onclick = keepConceptCamera;
    $('b-pic').onclick = () => $('b-file').click();
    $('b-file').onchange = (e) => {
      const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
      const r = new FileReader();
      r.onload = async () => { if (await call('building-image', { name, data: r.result })) { hasConcept = true; ($('bc-img') as HTMLImageElement).src = `/__map/building-image?name=${name}&t=${Date.now()}`; conceptMode = 'side'; renderConcept(); renderUI(); } };
      r.readAsDataURL(f);
    };
    return;
  }
  const xs = v.poly.map((p) => p[0]), ys = v.poly.map((p) => p[1]), r = v.roof;
  const w = (Math.max(...xs) - Math.min(...xs)) * doc.cell, d = (Math.max(...ys) - Math.min(...ys)) * doc.cell;
  const kinds: RoofKind[] = ['flat', 'gable', 'hip', 'shed'];
  box.innerHTML = `<h3>Volume</h3>
    <div class="row"><label>Name</label><input data-k="name" value="${esc(v.name)}"></div>
    <p class="meta">${w.toFixed(1)} × ${d.toFixed(1)} m, ${v.poly.length} corners, walls ${(v.top - v.base).toFixed(2)} m, peak at ${ridge(v, doc.cell).toFixed(2)} m${isConvex(v.poly) ? '' : '<br><b style="color:var(--red)">Bends inward: the roof will be wrong. Split it into two volumes.</b>'}</p>
    ${num('Base', 'base', v.base, 0.25, 'm', 'Where the walls start: above 0 it floats, as a pediment on columns does')}
    ${num('Top', 'top', v.top, 0.25, 'm', 'Where the walls end and the roof starts')}
    <div class="row"><label>Roof</label><span class="seg">${kinds.map((k) => `<button data-roof="${k}" class="${k === r.kind ? 'on' : ''}">${k}</button>`).join('')}</span></div>
    ${r.kind === 'gable' ? `<div class="row"><label>Ridge</label><span class="seg"><button data-axis="x" class="${r.axis !== 'y' ? 'on' : ''}">east–west</button><button data-axis="y" class="${r.axis === 'y' ? 'on' : ''}">north–south</button></span></div>` : ''}
    ${r.kind === 'shed' ? `<div class="row"><label>Low side</label><button class="btn" id="v-edge">next edge (${((r.edge ?? 0) % v.poly.length) + 1} of ${v.poly.length})</button></div>` : ''}
    ${r.kind !== 'flat' ? num('Pitch', 'roof.pitch', r.pitch, 1, '°') : ''}
    ${num('Eave', 'roof.eave', r.eave, 0.05, 'm', 'How far the roof reaches past the wall at its low edges')}
    ${r.kind === 'gable' || r.kind === 'shed' ? num('Verge', 'roof.verge', r.verge, 0.05, 'm', 'How far it reaches past a gable wall') : ''}
    ${num('Slab', 'roof.thick', r.thick, 0.05, 'm', 'The thickness of the roof')}
    <div class="row" style="margin-top:8px"><button class="btn" id="v-cut" title="Cut ${selVertex != null ? 'this corner' : 'every corner'} back at 45°">Cut ${selVertex != null ? 'this corner' : 'corners'}</button><input type="number" id="v-cutn" value="1" min="0.5" step="0.5" style="width:52px"> <span class="meta">cells</span></div>
    <div class="row"><button class="btn" id="v-dup" title="Ctrl+D">Duplicate</button><button class="btn danger" id="v-del">${selVertex != null && v.poly.length > 3 ? 'Remove corner' : 'Delete'}</button></div>`;
  box.querySelectorAll<HTMLInputElement>('input[data-k]').forEach((i) => {
    i.onchange = () => {
      const k = i.dataset.k!;
      if (k === 'name') v.name = i.value;
      else { const n = Number(i.value); if (!Number.isFinite(n)) return; if (k.startsWith('roof.')) (v.roof as unknown as Record<string, number>)[k.slice(5)] = Math.max(0, n); else (v as unknown as Record<string, number>)[k] = n; }
      if (v.top < v.base + 0.25) v.top = v.base + 0.25;
      commit();
    };
  });
  box.querySelectorAll<HTMLElement>('[data-roof]').forEach((b) => { b.onclick = () => { v.roof = { ...defaultRoof(), ...v.roof, kind: b.dataset.roof as RoofKind }; commit(); }; });
  box.querySelectorAll<HTMLElement>('[data-axis]').forEach((b) => { b.onclick = () => { v.roof.axis = b.dataset.axis as 'x' | 'y'; commit(); }; });
  if ($('v-edge')) $('v-edge').onclick = () => { v.roof.edge = ((v.roof.edge ?? 0) + 1) % v.poly.length; commit(); };
  $('v-cut').onclick = () => {
    const n = Number(($('v-cutn') as HTMLInputElement).value) || 1, before = v.poly.length;
    v.poly = selVertex != null ? chamferAt(v.poly, selVertex, n) : chamferAll(v.poly, n);
    if (v.poly.length === before) toast('The edges are too short to cut that far', true);
    selVertex = null; commit();
  };
  $('v-dup').onclick = duplicate; $('v-del').onclick = remove;
}
function renderLists() {
  $('lists').innerHTML = `<h3>Volumes (${doc.volumes.length})</h3>${doc.volumes.map((v) => `<div class="item ${v.id === sel ? 'pin' : ''}" data-id="${v.id}"><b>${esc(v.name)}</b> <span class="meta">${v.base ? `${v.base}–` : ''}${v.top} m · ${v.roof.kind}</span></div>`).join('') || '<p class="meta">None yet. Press B and drag a rectangle on the floor.</p>'}`;
  $('lists').querySelectorAll<HTMLElement>('.item').forEach((el) => { el.onclick = () => { sel = el.dataset.id!; selVertex = null; rebuildOverlay(); renderUI(); }; });
}
function renderConcept() {
  const c = $('bconcept');
  c.className = hasConcept ? conceptMode : 'off';
}
function renderUI() { renderTop(); renderTools(); renderInspect(); renderLists(); renderHelp(); }

$('keys').innerHTML = `<h3 style="margin:0 0 8px">Building keys <span class="meta" style="font-weight:normal">(? or Esc to close)</span></h3><table>
  <tr><td>V B P</td><td>Select, box, outline</td></tr>
  <tr><td>Drag (Select)</td><td>A volume: move · orange dot: a corner · pale dot: a new corner · blue dot: the height</td></tr>
  <tr><td>Arrows · PgUp/PgDn</td><td>Nudge half a cell · raise or lower the top half a metre</td></tr>
  <tr><td>Delete · Ctrl+D</td><td>Remove the selected corner or volume · duplicate</td></tr>
  <tr><td>Ctrl+Z · Ctrl+Y</td><td>Undo · redo</td></tr>
  <tr><td>Y · O · L</td><td>Clay · shade in corners · the grid</td></tr>
  <tr><td>K · H</td><td>The concept picture (beside, over, hidden) · the concept camera</td></tr>
  <tr><td>G · T · F</td><td>The game's camera · straight down · low from the front</td></tr>
  <tr><td>W</td><td>A wizard (1.74 m) at the cursor, for scale</td></tr>
  <tr><td>Right-drag · middle-drag · wheel</td><td>Orbit · pan · zoom</td></tr>
</table>`;
$('bc-op').oninput = (e) => { $('bc-img').style.opacity = (e.target as HTMLInputElement).value; };

// ---- go ----
function resize() {
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); gtao.setSize(innerWidth, innerHeight);
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
function draw() {
  sun.position.copy(controls.target).add(SUN); sun.target.position.copy(controls.target);
  for (const o of overlay.children) if (o.userData.h) o.scale.setScalar(o.position.distanceTo(cam.position) * 0.0048 * (o.userData.size as number));
  gtao.enabled = ao;
  // the outline and handles are drawn after, so they take no shade and never darken the picture
  overlay.visible = false; composer.render();
  overlay.visible = true;
  const auto = renderer.autoClear; renderer.autoClear = false;
  const fl = floor.visible, bl = built.visible, gl = grid.visible, fg = figure.visible;
  floor.visible = built.visible = grid.visible = figure.visible = false;
  const bg = world.background; world.background = null;   // a colour background would clear the picture
  renderer.clearDepth(); renderer.render(world, cam);
  world.background = bg; floor.visible = fl; built.visible = bl; grid.visible = gl; figure.visible = fg; renderer.autoClear = auto;
}
const loop = () => { draw(); if (viewer) setTimeout(loop, 400); else requestAnimationFrame(loop); };
names = ((await call('buildings')) as { name: string }[] | null ?? []).map((b) => b.name);
if (!names.includes(name) && names.length) name = names[0];
if (!names.length) { await call('building-new', { name }); names = [name]; }
setTool('select');
await open(name);
loop();
(window as unknown as { __building: unknown }).__building = {
  state: () => ({ name, tool, sel, volumes: doc.volumes.length, clay, ao, undo: undo.length }), view, lookFrom, doc: () => doc,
  /** Where plan point (x, y) cells at height h (m) is on screen, and the selected volume's handles. */
  screen: (x: number, y: number, h = 0) => { const v = at([x, y], h).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; },
  handles: () => overlay.children.filter((o) => o.userData.h).map((o) => { const v = o.position.clone().project(cam); return { h: o.userData.h as Handle, s: [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight] }; }),
};
setTimeout(() => { (window as unknown as { __ready: boolean }).__ready = true; }, 600);
