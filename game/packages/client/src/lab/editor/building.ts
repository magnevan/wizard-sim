/**
 * The map editor's building mode (editor.html?building=<name>; tools/map-editor/README.md, "Buildings"): one building
 * on an empty floor, built from volumes (world/building/model.ts). The document is a file the dev server holds
 * (map-editor/buildings.ts); every change is saved at once, and a change to the file from outside (Claude's Edit)
 * comes back as building:update. ?viewer=1 hides the panels, ?cam=concept|game|top or ?yaw=&pitch= sets the camera,
 * (with ?zoom= and ?at=x,y,h for a close-up), ?clay=0|1 and ?ao=0|1 the look, ?sel=<volume name> (and ?moulding=1)
 * what is selected (scripts/building-shot.mjs takes its pictures that way). Dev only.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { setupStage } from '../../world/kit-render';
import { lanternGlass, lanternGlow, lanternIron } from '../../world/kit-lights';
import { contactShade } from '../../world/building/contact';
import { disposeGroup, M, volumeGroup } from '../../world/building/mesh';
import { newColonnade } from '../../world/building/columns';
import { arcadeBays, newArcade, newPassage, passageCuts } from '../../world/building/arcade';
import { emblems, gilt, paints, picture, plaque, glazing, lookMats, paving, surface, surfacesReady, trimStone, wallStone, EMBLEMS, PAINTS } from '../../world/building/surface';
import { newOpenings, placedOpenings, type Lost } from '../../world/building/openings';
import { alignCamera, facing, poseOf } from '../../world/building/align';
import type { V3 } from '../../world/building/model';
import { newDormers } from '../../world/building/roofs';
import { expand, newFeature, newTurret, ownerOf, valid, type Feature, type FeatureKind } from '../../world/building/features';
import { inLook, plainFor } from '../../world/building/looks';
import { lookOptions } from './looks-menu';
import { wingRects } from '../../world/building/wings';
import { courseRows, library, newCourse, newPiers, pierTiers, pierTop, roofLift, PRESETS, profileHeight, profileNames, profileOf, setLibrary, stoneOf, type Course, type Piers, type Profile, type Stone } from '../../world/building/trim';
import { blank, centroid, chamferAll, chamferAt, defaultRoof, edgeKinds, isConvex, leans, emblemPicture, newVolume, pushEdge, raiseTops, ridge, shell, wound, type Building, type Dormers, type Openings, type Passage, type Pt, type RoofKind, type Volume, PAINTABLE } from '../../world/building/model';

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
// the light: plain day for judging shape, or the low evening sun the concept pictures are painted in (coloured view only)
const hemi = world.children.find((o): o is THREE.HemisphereLight => o instanceof THREE.HemisphereLight)!;
const LIGHTS = {
  day: { sun: 0xfff0dc, power: 2.6, at: [34, 46, 30], sky: 0xdfe8ff, ground: 0x5a5048, fill: 0.9, floor: 0xa59c8e, env: 0.35 },
  sunset: { sun: 0xffd2a6, power: 4.2, at: [36, 64, 30], sky: 0x9488f4, ground: 0x8a74a0, fill: 0.66, floor: 0xbba692, env: 0.14 },
} as const;
let evening = q.get('light') != null ? q.get('light') === 'sunset' : localStorage.getItem('building.light') !== 'day';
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
/** the selected volumes' ids: one shows its handles, several move together */
let sel: string[] = [];
let selVertex: number | null = null, tool: Tool = 'select';
/** another look to see the building in, for this visit only (?look=, or the Style menu); never saved to the file */
let tryLook = q.get('look') ?? undefined;
let clay = q.get('clay') != null ? q.get('clay') !== '0' : !tryLook, ao = q.get('ao') !== '0', gridOn = true;
let conceptMode: 'off' | 'side' | 'over' = viewer ? 'off' : 'side';
// matching spots on the concept picture to spots on the building, to line the camera up; `spot` is a picture spot waiting for its place on the building
let matching = false, spot: [number, number] | null = null;
const U = () => doc.cell * M;                     // units per cell
const std = (c: number, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const MATS = { wall: std(0xdcc9a4), roof: std(0x5a6080, 0.7), clay: std(0xb4aea5, 0.9), glass: new THREE.MeshStandardMaterial({ color: 0xffd9a0, roughness: 0.15, transparent: true, opacity: 0.22, depthWrite: false, emissive: 0xffb04a, emissiveIntensity: 0.25 }), frame: std(0xc9a24a, 0.5), door: std(0x5b3d24, 0.8), iron: lanternIron(), lit: lanternGlass(), glow: lanternGlow(),
  room: new THREE.MeshStandardMaterial({ color: 0x6a4a22, roughness: 0.9, emissive: 0xffb860, emissiveIntensity: 0.95 }), shelf: new THREE.MeshStandardMaterial({ color: 0x4a2f18, roughness: 0.9, emissive: 0x8a4a14, emissiveIntensity: 0.35 }) };
// in clay the pane reads as a dark hole, the frame as the same clay
const CLAY = { wall: MATS.clay, roof: MATS.clay, iron: MATS.clay, lit: std(0x5d5952, 0.6), glass: std(0x5d5952, 0.6), frame: MATS.clay, door: std(0x8d8780, 0.9), room: std(0x5d5952, 0.6), shelf: std(0x5d5952, 0.6) };
// textured: the kit's painted stone, slate and timber with their relief (surface.ts); in clay the relief alone
let textured = q.get('tex') != null ? q.get('tex') !== '0' : localStorage.getItem('building.tex') !== 'off';
const TEX0 = { ...MATS, ...lookMats(), room: undefined, shelf: undefined, glass: glazing(), frame: gilt(), plaque: plaque(), keystone: plaque('keystone'), doorArt: picture('door-arched', { rough: 0.7, metal: 0, glow: 0.08, plain: 0x7a5234, tint: 0xd6c8b4 }), capital: picture('capital-band', { wrap: 'band', depth: 0.06 }), frieze: picture('frieze-scroll', { wrap: 'band', rough: 0.75, metal: 0, glow: 0.05, plain: 0xdcc9a4, tint: 0xf4ead8 }), art: emblems(), gold: gilt(), wall: wallStone(), trim: trimStone(), roof: surface('slate', { color: 0xdcdcf2, roughness: 0.7, mottle: 0.5 }), door: surface('deck', { color: 0x9a6a48, roughness: 0.8 }) };
const TEX = { ...TEX0, named: paints(TEX0) };
// the painted ornament with its relief (a normal map from a painted height) and without, to compare (the Ornament button in the top bar)
const TRIALS: { label: string; tip: string; mats: typeof TEX }[] = [{ label: 'relief', tip: 'lit by a normal map made from a painted height, so the light models it', mats: TEX }, { label: 'flat', tip: 'the painting alone', mats: { ...TEX, plaque: plaque('plaque-book', true), art: emblems(true), capital: picture('capital-band', { wrap: 'band', flat: true }) } }];
let trial = q.get('ornament') === 'flat' ? 1 : 0;
// the stonework as it was, its blocks painted into the texture, to compare with the drawn joints (the Stone button in the top bar)
const PAINTED = { wall: surface('sandstone', { color: 0xfff2e2 }), trim: surface('sandstone-trim', { color: 0xf8ecd8, mottle: 0.8 }) };
let paintedStone = q.get('stone') === 'painted';
const TEXCLAY = { ...CLAY, wall: wallStone({ paint: false, color: 0xb4aea5 }), trim: trimStone({ paint: false, color: 0xb4aea5 }), roof: surface('slate', { paint: false, color: 0xb4aea5 }) };
const vol = (id: string | null) => doc.volumes.find((v) => v.id === id);
const picked = () => doc.volumes.filter((v) => sel.includes(v.id));
/** The volume whose handles show: the only one selected. */
const one = () => (sel.length === 1 ? vol(sel[0]) : undefined);

const built = new THREE.Group(); world.add(built);
const matchMarks = new THREE.Group(); world.add(matchMarks);
const overlay = new THREE.Group(); world.add(overlay);     // the selection's outline and handles, and a shape being drawn
const handleGeo = new THREE.SphereGeometry(1, 16, 12), faceGeo = new THREE.BoxGeometry(1.7, 1.7, 1.7);
const HMAT = {
  f: new THREE.MeshBasicMaterial({ color: 0x3fbf8f, depthTest: false }),
  v: new THREE.MeshBasicMaterial({ color: 0xff8a3d, depthTest: false }), vsel: new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }),
  m: new THREE.MeshBasicMaterial({ color: 0xffd9b8, depthTest: false, transparent: true, opacity: 0.85 }),
  top: new THREE.MeshBasicMaterial({ color: 0x4aa3ff, depthTest: false }),
  stone: new THREE.MeshBasicMaterial({ color: 0xb36bff, depthTest: false }),
};
const lineMat = new THREE.LineBasicMaterial({ color: 0xff8a3d, depthTest: false, transparent: true });
/**
 * The volume's own handles (v, m, f, top) show while none of its features is selected; a selected feature shows its
 * own in their place. course: a course's height (row 0) or the gap between its rows (row 1); pier: where a pier set
 * stops; feat: one of a window set's, dormer set's or colonnade's (its Grip rides on the handle's mesh).
 */
type Handle = { type: 'v' | 'm' | 'f'; i: number } | { type: 'top' } | { type: 'course'; id: string; row: number } | { type: 'pier'; id: string } | { type: 'feat'; name: string; does: string };
/** the wall a stonework card's wall button is pointing at, drawn in the view */
let hotWall: number | null = null;

const ghostOf = (m: THREE.MeshStandardMaterial) => { const g = m.clone(); g.transparent = true; g.opacity = 0.5; return g; };
const GHOST = { wall: ghostOf(MATS.wall), roof: ghostOf(MATS.roof), clay: ghostOf(MATS.clay), glass: ghostOf(MATS.glass), frame: ghostOf(MATS.frame), door: ghostOf(MATS.door), room: ghostOf(MATS.room), shelf: ghostOf(MATS.shelf) };
const EDGE = {
  hot: new THREE.LineBasicMaterial({ color: 0xff8a3d, depthTest: false, transparent: true }),
  cold: new THREE.LineBasicMaterial({ color: 0x2b2f3a, depthTest: false, transparent: true, opacity: 0.55 }),
  centre: new THREE.LineBasicMaterial({ color: 0x00d5ff, depthTest: false, transparent: true }),
  edge: new THREE.LineBasicMaterial({ color: 0xfff04a, depthTest: false, transparent: true }),
};
/** A piece of stonework: its volume and its key ('c:<course id>' or 'p:<pier set id>', as trimParts names them). */
type StoneRef = { vol: string; key: string };
/** hoverStone: the piece under the pointer (or its card), drawn lit; focusStone: the selected feature (clicked on the selected volume, or its card), whose card is marked and whose handles show */
let hoverStone: StoneRef | null = null, focusStone: StoneRef | null = null;
const HOVER = new THREE.MeshStandardMaterial({ color: 0xffb35c, roughness: 0.8, emissive: 0x7a3a00, emissiveIntensity: 0.35 });
/** Light the hovered piece's mesh and put any other back. */
function applyHover() {
  for (const g of built.children) for (const o of g.children) {
    const m = o as THREE.Mesh, want = !!hoverStone && g.userData.vol === hoverStone.vol && m.userData.stone === hoverStone.key;
    if (want && !m.userData.base) { m.userData.base = m.material; m.material = HOVER; }
    else if (!want && m.userData.base) { m.material = m.userData.base as THREE.Material; delete m.userData.base; }
  }
}
function setHover(s: StoneRef | null) {
  if (s?.vol === hoverStone?.vol && s?.key === hoverStone?.key) return;
  hoverStone = s; applyHover();
}
const stoneCard = (s: StoneRef) => $('inspect').querySelector<HTMLElement>(['.stone', '.stairs', '.dormer', '.opening', '.colsec', '.arcsec'].map((c) => `${c}[data-${s.key[0]}="${s.key.slice(2)}"]`).join(', '));
/** true while a volume, wall or corner is being dragged: everything turns see-through, with its edges and centres drawn */
let aligning = false;
const PAVING = paving(800);
let pavingIn = false;
void surfacesReady().then(() => { pavingIn = true; applyLight(); });
function applyLight() {
  const l = LIGHTS[evening && !clay ? 'sunset' : 'day'];
  sun.color.set(l.sun); sun.intensity = l.power; SUN.set(l.at[0], l.at[1], l.at[2]);
  hemi.color.set(l.sky); hemi.groundColor.set(l.ground); hemi.intensity = l.fill; world.environmentIntensity = l.env;
  // the ground is paved in the coloured, textured view (once the picture is in), a plain tone otherwise
  const fm = floor.material as THREE.MeshStandardMaterial, paved = !clay && textured && pavingIn ? PAVING : null;
  if (fm.map !== paved) { fm.map = paved; fm.needsUpdate = true; }
  fm.color.set(paved ? (evening ? 0xc8b0b0 : 0xd8d0c4) : l.floor);
}
function rebuild() {
  applyLight();
  disposeGroup(built); built.clear();
  const set = aligning ? GHOST : MATS, mats = clay ? (aligning ? { wall: set.clay, roof: set.clay } : textured ? TEXCLAY : CLAY) : !aligning && textured ? (paintedStone ? { ...TRIALS[trial].mats, ...PAINTED } : TRIALS[trial].mats) : set;
  // a volume's features are drawn as volumes of their own, picked as the volume they grew from
  const full = expand(plainFor(inLook(doc, tryLook)));
  for (const v of full.volumes) if (v.poly.length >= 3) { const g = volumeGroup(v, full, mats); g.userData.vol = ownerOf(v); built.add(g); }
  const shade = aligning ? null : contactShade(full);
  if (shade) built.add(shade);
  fitShadow();
  applyHover(); rebuildOverlay();
}
// the sun's shadow box is fitted to the building, so the shadow map's detail goes to its sills and cornices
const shadowAt = new THREE.Vector3();
let shadowR = 80;
function fitShadow() {
  const box = new THREE.Box3().setFromObject(built);
  if (box.isEmpty()) { shadowAt.set(0, 0, 0); shadowR = 80; } else { const sp = box.getBoundingSphere(new THREE.Sphere()); shadowAt.copy(sp.center); shadowR = Math.max(12, sp.radius * 1.35); }
  Object.assign(sun.shadow.camera, { left: -shadowR, right: shadowR, top: shadowR, bottom: -shadowR, near: 1, far: shadowR * 4.2 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = Math.max(0.008, shadowR / 4096 * 0.9); sun.shadow.bias = -0.00004; sun.shadow.radius = 0.35;
}
const at = (p: Pt, h: number) => new THREE.Vector3(p[0] * U(), h * M, p[1] * U());
function outline(pts: Pt[], h: number, closed: boolean) {
  const g = new THREE.BufferGeometry().setFromPoints((closed ? [...pts, pts[0]] : pts).map((p) => at(p, h)));
  const l = new THREE.Line(g, lineMat); l.renderOrder = 11; l.frustumCulled = false;
  return l;
}
/** What each handle is and does, with the colour it is drawn in. */
function handleSays(h: Handle): { colour: string; name: string; does: string } {
  const v = one(), stone = v ? stoneOf(v, doc) : null;
  if (h.type === 'feat') return { colour: '#b36bff', name: h.name, does: h.does };
  if (h.type === 'v') return { colour: '#ff8a3d', name: 'Corner', does: 'Drag to move this corner. Click it, then Delete removes it.' };
  if (h.type === 'm') return { colour: '#ffd9b8', name: 'New corner', does: 'Drag to add a corner in the middle of this wall.' };
  if (h.type === 'f') return { colour: '#3fbf8f', name: 'Wall', does: 'Drag to push the whole wall in or out.' };
  if (h.type === 'top') return { colour: '#4aa3ff', name: 'Height', does: 'Drag up or down to set the wall top. Whatever stands on it rides along.' };
  if (h.type === 'course') { const c = stone?.courses?.find((x) => x.id === h.id); return { colour: '#b36bff', name: `${c?.name ?? 'Course'} (stonework)`, does: h.row ? 'Drag to set the gap between its rows.' : 'Drag up or down to move this course. Click to open its card.' }; }
  const p = stone?.piers?.find((x) => x.id === (h as { id: string }).id);
  return { colour: '#b36bff', name: `${p?.name ?? 'Piers'} (stonework)`, does: 'Drag up or down to set where these piers stop. Click to open their card.' };
}
const tipBox = document.createElement('div');
tipBox.id = 'htip';
document.body.append(tipBox);
/** Shows the label for the handle under the pointer, beside it; null hides it. */
function handleTip(h: Handle | null, ev?: { clientX: number; clientY: number }) {
  if (!h || !ev) { tipBox.style.display = 'none'; return; }
  const say = handleSays(h);
  tipBox.innerHTML = `<i style="background:${say.colour}"></i><b>${esc(say.name)}</b><span>${esc(say.does)}</span>`;
  tipBox.style.display = 'block';
  tipBox.style.left = `${Math.min(ev.clientX + 16, innerWidth - 280)}px`; tipBox.style.top = `${ev.clientY + 18}px`;
}
/** Folds the right panel away, or brings it back (N). */
function toggleSide(shut = !document.body.classList.contains('side-shut')) {
  document.body.classList.toggle('side-shut', shut);
  localStorage.setItem('building.side', shut ? 'shut' : 'open');
  sideBtn.textContent = shut ? '‹ Panel' : '›'; sideBtn.title = shut ? 'Show the panel (N)' : 'Fold the panel away (N)';
}
const sideBtn = document.createElement('button');
sideBtn.id = 'side-fold'; sideBtn.className = 'btn';
sideBtn.onclick = () => toggleSide();
document.body.append(sideBtn);
toggleSide(localStorage.getItem('building.side') === 'shut');
/**
 * A handle on the selected feature: where it sits, what its label says, the way it is dragged (up, or along a level
 * direction) and what a drag of d metres does to the feature.
 */
type Grip = { pos: THREE.Vector3; name: string; does: string; axis: 'up' | THREE.Vector3; apply: (d: number) => void; size?: number };
const step5 = (n: number) => Math.round(n * 20) / 20;
/**
 * The handles of one feature of a volume, by its key ('o:<id>' windows or doors, 'd:<id>' dormers, 'k:columns'), placed
 * on the one of them nearest the middle of the view, on a wall that faces the camera; null for a feature that has none
 * of this kind.
 */
function featureGrips(v: Volume, key: string): Grip[] | null {
  const w = wound(v.poly).map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell]), id = key.slice(2);
  const wallOf = (i: number) => {
    const a = w[i], b = w[(i + 1) % w.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n: Pt = [d[1], -d[0]];
    // a point t metres along the wall at height z, standing off metres out of it
    return { len, dir: new THREE.Vector3(d[0], 0, d[1]), into: new THREE.Vector3(-n[0], 0, -n[1]), on: (t: number, z: number, off = 0.25) => at([(a[0] + d[0] * t + n[0] * off) / doc.cell, (a[1] + d[1] * t + n[1] * off) / doc.cell], z) };
  };
  // how far from the middle of the view a point is drawn (and well out of the running when it is off it)
  const off = (p: THREE.Vector3) => { const q = p.clone().project(cam), r = Math.hypot(q.x, q.y); return r + (Math.abs(q.x) > 0.95 || Math.abs(q.y) > 0.9 ? 10 : 0); };
  const nearest = (walls: number[] | undefined, fits: (i: number) => boolean = () => true) => {
    let best = -1, bd = Infinity;
    w.forEach((_, i) => { if ((walls && !walls.includes(i)) || !fits(i)) return; const W = wallOf(i), dd = W.on(W.len / 2, v.base).distanceTo(cam.position); if (dd < bd) { bd = dd; best = i; } });
    return best;
  };
  if (key[0] === 'o') {
    const o = v.openings?.find((x) => x.id === id);
    if (!o || v.colonnade) return null;
    const found: { W: ReturnType<typeof wallOf>; x0: number; x1: number; z0: number; z1: number; far: number }[] = [];
    placedOpenings(v, doc, shell(v, doc.cell, doc.volumes, roofLift(v, doc)).walls).forEach((list, i) => {
      if (i >= w.length) return;
      const W = wallOf(i);
      for (const pl of list) if (pl.o === o) { const x0 = pl.shape[0][0], x1 = pl.shape[1][0], z0 = pl.shape[0][1], z1 = Math.max(...pl.shape.map((p) => p[1])), mid = W.on((x0 + x1) / 2, (z0 + z1) / 2); found.push({ W, x0, x1, z0, z1, far: off(mid) + (W.into.dot(cam.position.clone().sub(mid)) > 0 ? 100 : 0) }); }
    });
    const f = found.sort((p, q) => p.far - q.far)[0];
    if (!f) return null;
    const { W, x0, x1, z0, z1 } = f, tc = (x0 + x1) / 2, zm = (z0 + z1) / 2, was = { sill: o.sill, height: o.height, width: o.width, shift: o.shift ?? 0 }, what = o.kind === 'door' ? 'doors' : 'windows';
    return [
      { pos: W.on(tc, z0), name: 'Sill', does: `Drag up or down to move these ${what} up or down the wall.`, axis: 'up', apply: (d) => { o.sill = Math.max(0, step5(was.sill + d)); } },
      { pos: W.on(tc, z1), name: 'Height', does: `Drag up or down to make these ${what} taller or shorter.`, axis: 'up', apply: (d) => { o.height = Math.max(0.3, step5(was.height + d)); } },
      { pos: W.on(x1, zm), name: 'Width', does: `Drag along the wall to make these ${what} wider or narrower.`, axis: W.dir, apply: (d) => { o.width = Math.max(0.3, step5(was.width + 2 * d)); } },
      { pos: W.on(tc, zm), name: 'Place along the wall', does: 'Drag along the wall to slide the whole row.', axis: W.dir, size: 0.5, apply: (d) => { o.shift = step5(was.shift + d); } },
    ];
  }
  if (key[0] === 'd') {
    const dm = v.roof.dormers?.find((x) => x.id === id), kinds = edgeKinds(v.poly, v.roof, leans(v, doc.volumes)), i = dm ? nearest(dm.walls, (k) => kinds[k] === 'eave') : -1;
    if (!dm || i < 0) return null;
    const W = wallOf(i), n = Math.max(1, Math.round(dm.count)), tan = Math.tan((Math.max(1, Math.min(80, v.roof.pitch)) * Math.PI) / 180), z0 = v.top + roofLift(v, doc) + tan * dm.back;
    const t = Array.from({ length: n }, (_, k) => (W.len * (k + 0.5)) / n).sort((p, q) => off(W.on(p, z0, -dm.back)) - off(W.on(q, z0, -dm.back)))[0];
    const was = { height: dm.height, width: dm.width, back: dm.back };
    return [
      { pos: W.on(t, z0 + dm.height, 0.2 - dm.back), name: 'Side walls', does: 'Drag up or down to set how tall these dormers stand.', axis: 'up', apply: (d) => { dm.height = Math.max(0.2, step5(was.height + d)); } },
      { pos: W.on(t + dm.width / 2, z0 + dm.height / 2, 0.2 - dm.back), name: 'Width', does: 'Drag along the wall to make these dormers wider or narrower.', axis: W.dir, apply: (d) => { dm.width = Math.max(0.3, step5(was.width + 2 * d)); } },
      { pos: W.on(t, z0, 0.35 - dm.back), name: 'Set back', does: 'Drag toward the ridge or the eave to set how far in from the wall these dormers stand.', axis: W.into, size: 0.5, apply: (d) => { dm.back = Math.max(0, step5(was.back + d)); } },
    ];
  }
  if (key[0] === 'k') {
    const c = v.colonnade, i = c ? nearest(c.walls) : -1;
    if (!c || i < 0) return null;
    const W = wallOf(i), was = { beam: c.beam, width: c.width, spacing: c.spacing };
    return [
      { pos: W.on(W.len / 2, v.top - c.beam), name: 'Beam', does: 'Drag up or down to set how deep the beam over the columns is.', axis: 'up', apply: (d) => { c.beam = Math.max(0.1, step5(was.beam - d)); } },
      { pos: W.on(W.len * 0.3, (v.base + v.top - c.beam) / 2), name: 'Column width', does: 'Drag along the wall to make the columns thicker or thinner.', axis: W.dir, apply: (d) => { c.width = Math.max(0.2, step5(was.width + 2 * d)); } },
      { pos: W.on(W.len * 0.7, v.base + 0.4), name: 'Spacing', does: 'Drag along the wall to set how far apart the columns stand.', axis: W.dir, size: 0.5, apply: (d) => { c.spacing = Math.max(0, step5(was.spacing + d)); } },
    ];
  }
  return null;
}
function rebuildOverlay() {
  for (const o of overlay.children) if (!o.userData.h) (o as THREE.Line).geometry.dispose();   // the handles share their shapes
  overlay.clear();
  if (!viewer) for (const p of picked()) overlay.add(outline(p.poly, p.top, true), outline(p.poly, p.base, true));
  const v = one();
  if (v && !viewer) {
    const add = (pos: THREE.Vector3, mat: THREE.Material, h: Handle, size: number) => {
      const m = new THREE.Mesh(h.type === 'v' || h.type === 'm' || h.type === 'top' ? handleGeo : faceGeo, mat); m.position.copy(pos); m.renderOrder = 12; m.userData.h = h; m.userData.size = size;
      overlay.add(m);
      return m;
    };
    // a selected feature shows its own handles, and the volume's make way for them
    const focusKey = focusStone?.vol === v.id ? focusStone.key : null, grips = focusKey ? featureGrips(v, focusKey) : null, own = !grips && !(focusKey && (focusKey[0] === 'c' || focusKey[0] === 'p'));
    for (const g of grips ?? []) add(g.pos, HMAT.stone, { type: 'feat', name: g.name, does: g.does }, g.size ?? 0.65).userData.grip = g;
    if (own) v.poly.forEach((p, i) => {
      add(at(p, v.top), selVertex === i ? HMAT.vsel : HMAT.v, { type: 'v', i }, 1);
      const n = v.poly[(i + 1) % v.poly.length], mid: Pt = [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2];
      add(at(mid, v.top), HMAT.m, { type: 'm', i }, 0.6);
      // the wall's own handle, in the middle of its face and turned square to it
      add(at(mid, (v.base + v.top) / 2), HMAT.f, { type: 'f', i }, 0.8).rotation.y = -Math.atan2(n[1] - p[1], n[0] - p[0]);
    });
    if (own) add(at(centroid(v.poly), v.top).add(new THREE.Vector3(0, 0.01, 0)), HMAT.top, { type: 'top' }, 1.25);
    // the selected course's purple block (and one on its second row, for the gap) or pier set's, on the wall nearest the camera
    const w = wound(v.poly), stone = stoneOf(v, doc);
    const wallFor = (x: { walls?: number[] }) => {
      let best = -1, bd = Infinity;
      w.forEach((p, i) => {
        if (x.walls && !x.walls.includes(i)) return;
        const n = w[(i + 1) % w.length], d = at([(p[0] + n[0]) / 2, (p[1] + n[1]) / 2], v.base).distanceTo(cam.position);
        if (d < bd) { bd = d; best = i; }
      });
      return best;
    };
    const onWallAt = (i: number, t: number, z: number) => { const p = w[i], n = w[(i + 1) % w.length], l = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1, o = 0.4 / doc.cell; return at([p[0] + (n[0] - p[0]) * t + ((n[1] - p[1]) / l) * o, p[1] + (n[1] - p[1]) * t - ((n[0] - p[0]) / l) * o], z); };
    for (const c of stone.courses ?? []) {
      const i = wallFor(c), rows = courseRows(c, v, doc), h = profileHeight(profileOf(doc, c.profile)) * c.scale;
      if (c.hidden || i < 0 || focusKey !== `c:${c.id}`) continue;
      rows.slice(0, 2).forEach((z, row) => add(onWallAt(i, 0.3, z + h / 2), HMAT.stone, { type: 'course', id: c.id, row }, row ? 0.45 : 0.65));
    }
    for (const p of stone.piers ?? []) { const i = wallFor(p); if (!p.hidden && i >= 0 && focusKey === `p:${p.id}`) add(onWallAt(i, 0.7, pierTop(p, v)), HMAT.stone, { type: 'pier', id: p.id }, 0.65); }
    if (hotWall != null && w[hotWall]) {
      const a = w[hotWall], b = w[(hotWall + 1) % w.length];
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([at(a, v.base), at(b, v.base), at(b, v.top), at(a, v.top), at(a, v.base), at(b, v.top)]), EDGE.centre);
      l.renderOrder = 13; l.frustumCulled = false; overlay.add(l);
    }
  }
  if (drawing) {
    if (drawing.kind === 'box') { const [a, b] = [drawing.a, drawing.b]; overlay.add(outline([a, [b[0], a[1]], b, [a[0], b[1]]], 0.05, true)); }
    else overlay.add(outline([...drawing.pts, drawing.hover], 0.05, false));
  }
  if (aligning) alignGuides();
}
/** The middle of a volume's footprint (of its bounding box: what "centred on" means for a porch on a wall). */
function middle(v: { poly: Pt[] }): Pt {
  const xs = v.poly.map((p) => p[0]), ys = v.poly.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}
/**
 * While dragging: every volume's edges (the dragged ones orange), a cross at every volume's middle, and a bright line
 * wherever a dragged volume lines up with another: yellow along walls that fall in one line, blue between middles that
 * share an east–west or north–south line.
 */
function alignGuides() {
  const line = (pts: THREE.Vector3[], mat: THREE.Material) => {
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), mat); l.renderOrder = 11; l.frustumCulled = false;
    overlay.add(l);
  };
  for (const g of built.children) for (const m of g.children as THREE.Mesh[]) {
    const l = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 20), sel.includes(g.userData.vol as string) ? EDGE.hot : EDGE.cold);
    l.renderOrder = 10; l.frustumCulled = false; overlay.add(l);
  }
  const moving = picked(), rest = doc.volumes.filter((v) => !sel.includes(v.id)), near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  for (const v of doc.volumes) {
    const c = middle(v), hot = sel.includes(v.id), r = hot ? 0.75 : 0.4;
    line([at([c[0] - r, c[1]], v.top), at([c[0] + r, c[1]], v.top), at([c[0], c[1] - r], v.top), at([c[0], c[1] + r], v.top), at(c, v.base), at(c, v.top)], hot ? EDGE.hot : EDGE.cold);
  }
  for (const m of moving) for (const o of rest) {
    const cm = middle(m), co = middle(o);
    if (near(cm[0], co[0]) || near(cm[1], co[1])) {
      // the shared line, drawn on the floor and at both tops, with the two middles joined
      const far = 3, dx = near(cm[0], co[0]) ? 0 : 1, dy = 1 - dx, lo = Math.min(cm[0] * dx + cm[1] * dy, co[0] * dx + co[1] * dy) - far, hi = Math.max(cm[0] * dx + cm[1] * dy, co[0] * dx + co[1] * dy) + far;
      const along = (t: number): Pt => (dx ? [t, cm[1]] : [cm[0], t]);
      for (const h of [0.03, m.top, o.top]) line([at(along(lo), h), at(along(hi), h)], EDGE.centre);
    }
    for (let i = 0; i < m.poly.length; i++) for (let j = 0; j < o.poly.length; j++) {
      const a = m.poly[i], b = m.poly[(i + 1) % m.poly.length], c = o.poly[j], d = o.poly[(j + 1) % o.poly.length];
      const ux = b[0] - a[0], uy = b[1] - a[1], l = Math.hypot(ux, uy) || 1;
      if (Math.abs(ux * (d[1] - c[1]) - uy * (d[0] - c[0])) > 1e-6 || Math.abs(ux * (c[1] - a[1]) - uy * (c[0] - a[0])) > 1e-6) continue;
      const ts = [a, b, c, d].map((p) => ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / l), t0 = Math.min(...ts) - 1, t1 = Math.max(...ts) + 1;
      const pt = (t: number): Pt => [a[0] + (ux / l) * t, a[1] + (uy / l) * t];
      for (const h of [Math.max(m.base, 0.03), m.top]) line([at(pt(t0), h), at(pt(t1), h)], EDGE.edge);
    }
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
/** What this page committed lately: a save's echo that arrives after a newer change is one of these, and is not news. */
const mine: string[] = [];
/** After changing doc: one undo step, saved, drawn. */
function commit() {
  const now = JSON.stringify(doc);
  if (now === committed) { rebuild(); renderUI(); return; }
  undo.push(committed); if (undo.length > 200) undo.shift();
  redo.length = 0; committed = now; mine.push(now); if (mine.length > 30) mine.shift();
  scheduleSave(); rebuild(); renderUI();
}
function step(from: string[], to: string[]) {
  const s = from.pop(); if (!s) return;
  to.push(committed); committed = s; doc = JSON.parse(s);
  sel = sel.filter((id) => vol(id));
  selVertex = null; scheduleSave(); rebuild(); renderUI();
}
async function open(n: string) {
  const r = await call(`building?name=${n}`);
  if (!r) return;
  const shared = await call('building-mouldings');
  if (shared) setLibrary(shared.profiles);
  name = n; doc = r.doc; hasConcept = r.concept; committed = JSON.stringify(doc); undo.length = redo.length = 0; sel = []; selVertex = null;
  history.replaceState(null, '', `?building=${n}${viewer ? '&viewer=1' : ''}${tryLook ? `&look=${tryLook}` : ''}`);
  ($('bc-img') as HTMLImageElement).src = hasConcept ? `/__map/building-image?name=${n}&t=${Date.now()}` : '';
  rebuild(); renderUI(); renderConcept();
  view(q.get('cam') ?? (doc.concept?.cam ? 'concept' : 'game'));
}
hot.on('building:update', (d: { name: string; doc: Building }) => {
  if (d.name !== name || JSON.stringify(d.doc) === committed || mine.includes(JSON.stringify(d.doc))) return;
  undo.push(committed); committed = JSON.stringify(d.doc); doc = d.doc;
  sel = sel.filter((id) => vol(id));
  selVertex = null; rebuild(); renderUI(); toast('The building file changed: Ctrl+Z goes back');
});
hot.on('building:mouldings', (d: { profiles: Record<string, Profile> }) => { setLibrary(d.profiles); rebuild(); renderUI(); });

// ---- cameras ----
function bounds(): THREE.Box3 {
  const b = new THREE.Box3();
  for (const v of doc.volumes) { for (const p of v.poly) b.expandByPoint(at(p, v.base)); b.expandByPoint(at(centroid(v.poly), ridge(v, doc.cell, doc.volumes, roofLift(v, doc)))); }
  if (b.isEmpty()) b.set(new THREE.Vector3(-12, 0, -8), new THREE.Vector3(12, 10, 8));
  return b;
}
/** Look at the whole building from a bearing (degrees: 0 from the south, negative from the west) and elevation. */
function lookFrom(yaw: number, pitch: number, zoom = 1, at?: [number, number, number]) {
  const s = bounds().getBoundingSphere(new THREE.Sphere()), y = THREE.MathUtils.degToRad(yaw), p = THREE.MathUtils.degToRad(Math.min(pitch, 89.5));
  const dist = (s.radius * 0.95) / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2) * Math.min(1, cam.aspect)) / zoom;
  // `at`: a plan point (cells) and height (m) to look at instead of the building's middle, for a close-up
  if (at) s.center.set(at[0] * U(), at[2] * M, at[1] * U());
  controls.target.copy(s.center);
  cam.position.copy(s.center).add(new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).multiplyScalar(dist));
  controls.update();
}
function setFov(f: number) { cam.fov = f; cam.updateProjectionMatrix(); }
function view(kind: string) {
  const c = doc.concept?.cam;
  if (q.get('yaw') != null || q.get('pitch') != null) {
    const at = q.get('at')?.split(',').map(Number);
    lookFrom(Number(q.get('yaw') ?? 0), Number(q.get('pitch') ?? 46), Number(q.get('zoom') ?? 1), at?.length === 3 ? at as [number, number, number] : undefined);
    q.delete('yaw'); q.delete('pitch'); return;
  }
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

// ---- lining the camera up with the concept picture ----
const pairsOf = () => doc.concept?.pairs ?? [];
/** A numbered dot that keeps its size on screen and shows through the building. */
function matchDot(n: number): THREE.Sprite {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e8452c'; g.beginPath(); g.arc(32, 32, 26, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke();
  g.fillStyle = '#fff'; g.font = 'bold 32px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 32, 34);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, sizeAttenuation: false, toneMapped: false }));
  sp.scale.setScalar(0.02); sp.renderOrder = 50;
  return sp;
}
function renderMatch() {
  for (const o of [...matchMarks.children]) { const sp = o as THREE.Sprite; sp.material.map?.dispose(); sp.material.dispose(); matchMarks.remove(o); }
  const ps = matching ? pairsOf() : [], mark = (uv: [number, number], n: number, wait: boolean) => `<i style="left:${uv[0] * 100}%;top:${uv[1] * 100}%" class="${wait ? 'wait' : ''}">${n}</i>`;
  ps.forEach((p, i) => { const sp = matchDot(i + 1); sp.position.set(...p.at); matchMarks.add(sp); });
  $('bc-marks').innerHTML = ps.map((p, i) => mark(p.img, i + 1, false)).join('') + (matching && spot ? mark(spot, ps.length + 1, true) : '');
}
function setMatching(on: boolean) {
  matching = on; spot = null;
  if (on) { conceptMode = 'side'; toast('Click a spot on the picture, then the same spot on the building. Corners and peaks work best'); }
  renderConcept(); renderMatch(); renderUI();
}
/** Puts the camera where the matched points say the picture was seen from, and keeps it as the concept camera. */
function alignToPairs() {
  const img = $('bc-img') as HTMLImageElement, ps = pairsOf();
  if (ps.length < 4 || !img.naturalHeight) return toast('Match four points or more first', true);
  const got = alignCamera(ps, poseOf(cam.position.toArray() as V3, controls.target.toArray() as V3, cam.fov), img.naturalWidth / img.naturalHeight, innerWidth / innerHeight);
  if (!got) return;
  const f = facing(got.pose), p = got.pose.pos, far = Math.max(1, ps.reduce((sum, q) => sum + (q.at[0] - p[0]) * f[0] + (q.at[1] - p[1]) * f[1] + (q.at[2] - p[2]) * f[2], 0) / ps.length);
  setFov(+got.pose.fov.toFixed(2)); cam.position.set(...p); controls.target.set(p[0] + f[0] * far, p[1] + f[1] * far, p[2] + f[2] * far); controls.update();
  conceptMode = 'over'; keepConceptCamera(); renderConcept(); renderMatch();
  const px = Math.round((got.miss * innerHeight) / 2);
  const lens = got.flat ? ' The picture has almost no perspective, so a long lens from far off stands in for it.' : '';
  toast(px > 30 ? `Lined up, but the points are ${px} px off on average: a point is on the wrong spot, or the building's size differs from the picture's.${lens}` : `Camera lined up with the picture (points ${px} px off on average) and kept as the concept camera.${lens}`, px > 30);
}
$('bc-img').addEventListener('click', (e) => {
  if (!matching || conceptMode !== 'side') return;
  const r = (e.target as HTMLElement).getBoundingClientRect();
  spot = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  renderMatch(); toast(`Now click the same spot on the building (point ${pairsOf().length + 1})`);
});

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
type Drag = { kind: 'move'; from: THREE.Vector3; orig: Map<string, Pt[]>; y: number } | { kind: 'vertex'; i: number } | { kind: 'top'; plane: THREE.Plane }
  | { kind: 'stone'; plane: THREE.Plane; h: Extract<Handle, { type: 'course' | 'pier' }> }
  | { kind: 'feat'; plane: THREE.Plane; from: THREE.Vector3; axis: 'up' | THREE.Vector3; apply: (d: number) => void }
  | { kind: 'face'; i: number; from: THREE.Vector3; orig: Pt[]; out: Pt; y: number } | null;
let drag: Drag = null, lastGround: THREE.Vector3 | null = null;

function finishPoly() {
  if (drawing?.kind !== 'poly') return;
  const pts = drawing.pts; drawing = null;
  if (pts.length >= 3) { const v = newVolume(doc, pts); doc.volumes.push(v); sel = [v.id]; selVertex = null; setTool('select'); if (!isConvex(pts)) { const n = wingRects(pts)?.length; toast(n ? `That outline bends inward: it is drawn as ${n} wings, their roofs crossing where they meet` : 'That outline bends inward at an angle other than square: its roof will be wrong. Build it from two volumes instead', !n); } }
  commit();
}
const cv = renderer.domElement;
cv.addEventListener('pointerdown', (ev) => {
  if (ev.button !== 0 || viewer) return;
  if (matching) {
    if (!spot) return toast('Click a spot on the picture first');
    aim(ev);
    const hit = ray.intersectObjects(built.children, true)[0];
    if (!hit) return toast('Click on the building itself', true);
    doc.concept = { ...doc.concept, pairs: [...pairsOf(), { img: [+spot[0].toFixed(4), +spot[1].toFixed(4)], at: hit.point.toArray().map((n) => +n.toFixed(3)) as V3 }] };
    spot = null; commit(); renderMatch(); renderUI();
    return;
  }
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
  const v = one();
  const hit = v && !ev.shiftKey ? ray.intersectObjects(overlay.children.filter((o) => o.userData.h), false)[0] : undefined;
  if (v && hit) {
    const h = hit.object.userData.h as Handle;
    controls.enabled = false; cv.setPointerCapture(ev.pointerId);
    if (h.type === 'feat') {
      // dragged up an upright plane facing the camera, or along its direction on a level one, both through the handle
      const g = hit.object.userData.grip as Grip, n = g.axis === 'up' ? cam.position.clone().sub(hit.object.position).setY(0).normalize() : new THREE.Vector3(0, 1, 0);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, hit.object.position);
      drag = { kind: 'feat', plane, from: ray.ray.intersectPlane(plane, new THREE.Vector3()) ?? hit.object.position.clone(), axis: g.axis, apply: g.apply };
    } else if (h.type === 'course' || h.type === 'pier') {
      const n = cam.position.clone().sub(hit.object.position).setY(0).normalize();
      drag = { kind: 'stone', plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, hit.object.position), h };
    } else if (h.type === 'f') {
      // the whole wall, pushed in or pulled out along the way it faces
      const w = wound(v.poly), flip = w !== v.poly, a = v.poly[h.i], b = v.poly[(h.i + 1) % v.poly.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = flip ? -1 : 1;
      selVertex = null;
      drag = { kind: 'face', i: h.i, from: hit.object.position.clone(), orig: v.poly.map((p): Pt => [p[0], p[1]]), out: [(s * (b[1] - a[1])) / l, (-s * (b[0] - a[0])) / l], y: hit.object.position.y };
    } else if (h.type === 'top') {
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
    const id = o?.userData.vol as string | undefined;
    if (!id) return;
    selVertex = null;
    // a feature is selected by a click on it once its volume is the one selected: the first click picks the volume
    const held = sel.length === 1 && sel[0] === id;
    // Shift adds a volume to the selection or takes it out; a plain click on one of several keeps them, to drag them together
    // a click on a grouped volume means its whole group; Alt reaches the one volume, to edit it
    const ids = ev.altKey ? [id] : withGroup(id);
    if (ev.shiftKey) sel = ids.every((s) => sel.includes(s)) ? sel.filter((s) => !ids.includes(s)) : [...new Set([...sel, ...ids])];
    else if (ev.altKey || !sel.includes(id)) sel = ids;
    if (sel.includes(id)) {
      controls.enabled = false; cv.setPointerCapture(ev.pointerId);
      drag = { kind: 'move', from: body.point.clone(), orig: new Map(picked().map((p) => [p.id, p.poly.map((c): Pt => [c[0], c[1]])])), y: body.point.y };
    }
    // a click on a feature of the one selected volume selects it: its handles show and its card comes into view
    const key = body.object.userData.stone as string | undefined;
    focusStone = key && held && sel.length === 1 && sel[0] === id ? { vol: id, key } : null;
    rebuildOverlay(); renderUI();
    if (focusStone) stoneCard(focusStone)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return;
  }
  focusStone = null;
  if (sel.length && !ev.shiftKey) { sel = []; selVertex = null; rebuildOverlay(); renderUI(); }
}, true);
cv.addEventListener('pointerleave', () => setHover(null));
cv.addEventListener('dblclick', (ev) => {
  // inside a group: the one volume under the pointer, with its handles
  if (viewer || tool !== 'select') return;
  aim(ev);
  let o: THREE.Object3D | null = ray.intersectObjects(built.children, true)[0]?.object ?? null;
  while (o && !o.userData.vol) o = o.parent;
  if (o) { sel = [o.userData.vol as string]; selVertex = null; rebuildOverlay(); renderUI(); }
});
cv.addEventListener('pointermove', (ev) => {
  lastGround = onLevel(ev);
  if (drawing && lastGround) {
    const p = cellAt(lastGround);
    if (drawing.kind === 'box') { if (ev.buttons & 1) drawing.b = p; } else drawing.hover = p;
    rebuildOverlay(); return;
  }
  if (!drag) {
    // the piece of stonework under the pointer lights up, and a handle says what it does
    if (viewer || tool !== 'select' || ev.buttons) { handleTip(null, ev); return; }
    aim(ev);
    const grip = ray.intersectObjects(overlay.children.filter((o) => o.userData.h), false)[0]?.object.userData.h as Handle | undefined;
    handleTip(grip ?? null, ev);
    if (grip) { setHover(null); cv.style.cursor = 'grab'; return; }
    const hit = ray.intersectObjects(built.children, true)[0]?.object, key = hit?.userData.stone as string | undefined;
    setHover(key ? { vol: hit!.parent!.userData.vol as string, key } : null);
    cv.style.cursor = key ? 'pointer' : '';
    return;
  }
  aligning = drag.kind !== 'top' && drag.kind !== 'stone' && drag.kind !== 'feat';
  if (drag.kind === 'move') {
    const p = onLevel(ev, drag.y); if (!p) return;
    const dx = snap((p.x - drag.from.x) / U()), dy = snap((p.z - drag.from.z) / U());
    for (const m of picked()) { const o = drag.orig.get(m.id); if (o) m.poly = o.map((c): Pt => [c[0] + dx, c[1] + dy]); }
    rebuild(); renderInspect(); return;
  }
  const v = one();
  if (!v) return;
  if (drag.kind === 'face') {
    const p = onLevel(ev, drag.y); if (!p) return;
    // how far along the wall's facing, in steps that keep its corners on half cells (a 45-degree wall steps both ways at once)
    const d = ((p.x - drag.from.x) * drag.out[0] + (p.z - drag.from.z) * drag.out[1]) / U();
    const next = pushEdge(drag.orig, drag.i, [snap(d * drag.out[0]), snap(d * drag.out[1])]);
    if (next) v.poly = next;
  } else if (drag.kind === 'vertex') {
    const p = onLevel(ev, v.top * M); if (!p) return;
    v.poly[drag.i] = cellAt(p);
  } else if (drag.kind === 'feat') {
    aim(ev);
    const p = ray.ray.intersectPlane(drag.plane, new THREE.Vector3()); if (!p) return;
    drag.apply(drag.axis === 'up' ? (p.y - drag.from.y) / M : p.sub(drag.from).dot(drag.axis) / M);
  } else if (drag.kind === 'stone') {
    // the pointer's height on an upright plane through the handle, in 5 cm steps
    aim(ev);
    const p = ray.ray.intersectPlane(drag.plane, new THREE.Vector3()); if (!p) return;
    const z = p.y / M, s5 = (n: number) => Math.round(n * 20) / 20, stone = stoneOf(v, doc), h = drag.h;
    if (h.type === 'pier') {
      const pier = stone.piers?.find((o) => o.id === h.id); if (!pier) return;
      pier.to = Math.max(0, s5(pier.toFrom === 'base' ? z - v.base : v.top - z));
    } else {
      const c = stone.courses?.find((o) => o.id === h.id); if (!c) return;
      const ht = profileHeight(profileOf(doc, c.profile)) * c.scale, foot = z - ht / 2;
      if (h.row) c.every = Math.max(0.2, s5(c.from === 'top' ? v.top - c.at - ht - foot : foot - v.base - c.at));
      else c.at = Math.max(0, s5(c.from === 'top' ? v.top - foot - ht : foot - v.base));
    }
  } else {
    aim(ev);
    const p = ray.ray.intersectPlane(drag.plane, new THREE.Vector3()); if (!p) return;
    raiseTops(doc, [v.id], Math.max(v.base + 0.25, Math.round((p.y / M) * 4) / 4) - v.top);
  }
  rebuild(); renderInspect();
});
cv.addEventListener('pointerup', (ev) => {
  if (ev.button !== 0) return;
  controls.enabled = true;
  if (drawing?.kind === 'box') {
    const { a, b } = drawing; drawing = null;
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    if (x1 - x0 >= 0.5 && y1 - y0 >= 0.5) { const v = newVolume(doc, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]); doc.volumes.push(v); sel = [v.id]; selVertex = null; setTool('select'); }
    commit(); return;
  }
  if (drag) {
    const v = one();
    // a corner dropped on its neighbour, or in line with both, is one corner too many
    if (v && drag.kind === 'vertex' && v.poly.length > 3) {
      const i = drag.i, n = v.poly.length, p = v.poly[i];
      if ([v.poly[(i + 1) % n], v.poly[(i - 1 + n) % n]].some((o) => o[0] === p[0] && o[1] === p[1])) { v.poly.splice(i, 1); selVertex = null; }
    }
    drag = null; aligning = false; commit();
  }
});

// ---- keys ----
function nudge(dx: number, dy: number) { if (!sel.length) return; for (const v of picked()) v.poly = v.poly.map((p): Pt => [p[0] + dx, p[1] + dy]); commit(); }
function remove() {
  const v = one();
  if (!sel.length) return;
  if (v && selVertex != null && v.poly.length > 3) { v.poly.splice(selVertex, 1); selVertex = null; }
  else { doc.volumes = doc.volumes.filter((o) => !sel.includes(o.id)); sel = []; }
  commit();
}
/** A volume's group mates and itself. */
function withGroup(id: string): string[] {
  const g = vol(id)?.group;
  return g ? doc.volumes.filter((v) => v.group === g).map((v) => v.id) : [id];
}
/** The group's name when the selection is exactly one whole group. */
function wholeGroup(): string | null {
  const g = picked()[0]?.group;
  return g && sel.length > 1 && picked().every((v) => v.group === g) && doc.volumes.filter((v) => v.group === g).length === sel.length ? g : null;
}
const freeGroupName = (base: string) => { let n = base, i = 2; while (doc.volumes.some((v) => v.group === n)) n = `${base} ${i++}`; return n; };
function group() {
  if (sel.length < 2) { toast('Select two or more volumes to group (Shift+click)'); return; }
  const name = freeGroupName('group');
  for (const v of picked()) v.group = name;
  commit(); toast('Grouped: a click on one selects them all. Alt+click reaches one. Ctrl+Shift+G ungroups');
}
function ungroup() {
  const gs = new Set(picked().map((v) => v.group).filter(Boolean));
  if (!gs.size) return;
  for (const v of doc.volumes) if (gs.has(v.group)) delete v.group;
  commit();
}
function duplicate() {
  const made: string[] = [], names = new Map<string, string>();
  for (const v of picked()) {
    const c = newVolume(doc, v.poly.map((p): Pt => [p[0] + 1, p[1] + 1]), `${v.name} copy`);
    Object.assign(c, { base: v.base, top: v.top, roof: { ...v.roof } });
    // copies of a group's volumes make a group of their own
    if (v.group) { if (!names.has(v.group)) names.set(v.group, freeGroupName(`${v.group} copy`)); c.group = names.get(v.group); }
    doc.volumes.push(c); made.push(c.id);
  }
  if (made.length) { sel = made; selVertex = null; commit(); }
}
function setTool(t: Tool) { tool = t; drawing = null; cv.style.cursor = t === 'select' ? '' : 'crosshair'; rebuildOverlay(); renderTools(); renderHelp(); }
addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement;
  if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (k === 'z') { e.preventDefault(); step(undo, redo); } else if (k === 'y') { e.preventDefault(); step(redo, undo); } else if (k === 'd') { e.preventDefault(); duplicate(); }
    else if (k === 'g') { e.preventDefault(); if (e.shiftKey) ungroup(); else group(); }
    else if (k === 'a') { e.preventDefault(); sel = doc.volumes.map((v) => v.id); selVertex = null; rebuildOverlay(); renderUI(); }
    return;
  }
  const arrows: Record<string, [number, number]> = { arrowleft: [-0.5, 0], arrowright: [0.5, 0], arrowup: [0, -0.5], arrowdown: [0, 0.5] };
  if (arrows[k]) { e.preventDefault(); nudge(...arrows[k]); return; }
  switch (k) {
    case 'v': setTool('select'); break; case 'b': setTool('box'); break; case 'p': setTool('poly'); break;
    case 'enter': finishPoly(); break;
    case 'escape': if (drawing) { drawing = null; rebuildOverlay(); } else if ($('keys').style.display === 'block') $('keys').style.display = 'none'; else if (focusStone) { focusStone = null; rebuildOverlay(); renderUI(); } else { sel = []; selVertex = null; rebuildOverlay(); renderUI(); } break;
    case 'delete': case 'backspace': remove(); break;
    case 'y': clay = !clay; rebuild(); renderTop(); break;
    case 'o': ao = !ao; renderTop(); break;
    case 'x': toggleTexture(); break;
    case 'u': toggleLight(); break;
    case 'l': gridOn = !gridOn; renderTop(); break;
    case 'k': conceptMode = conceptMode === 'off' ? 'side' : conceptMode === 'side' ? 'over' : 'off'; renderConcept(); renderTop(); break;
    case 'h': view('concept'); break; case 'g': setFov(28); view('game'); break; case 't': view('top'); break; case 'f': view('front'); break;
    case 'w': showFigure(!figure.visible, lastGround ?? undefined); break;
    case '?': $('keys').style.display = $('keys').style.display === 'block' ? 'none' : 'block'; break;
    case 'n': toggleSide(); break;
    case 'pageup': case 'pagedown': { raiseTops(doc, sel, k === 'pageup' ? 0.5 : -0.5); commit(); break; }
  }
});

// ---- panels ----
let toastT = 0;
function toast(msg: string, bad = false) {
  const t = $('toast'); t.textContent = msg; t.style.background = bad ? 'var(--red)' : 'var(--slate)'; t.style.opacity = '1';
  clearTimeout(toastT); toastT = window.setTimeout(() => { t.style.opacity = '0'; }, bad ? 5000 : 2200);
}
const ICON = import.meta.glob<string>('./icons/building/*.png', { eager: true, query: '?url', import: 'default' });
/** A building-mode icon as an <img>, or the fallback where there is no picture of that name. */
const ico = (n: string, size = 20, fallback = '') => { const u = ICON[`./icons/building/${n}.png`]; return u ? `<img class="ico" src="${u}" width="${size}" height="${size}" alt="">` : fallback; };
const tog = (id: string, active: boolean, icon: string, label: string, tip: string) => `<button id="${id}" class="btn tog ${active ? 'on' : ''}" title="${tip}">${ico(icon, 22)}<span>${label}</span></button>`;
function toggleLight() { evening = !evening; localStorage.setItem('building.light', evening ? 'sunset' : 'day'); applyLight(); renderTop(); }
function toggleTexture() { textured = !textured; localStorage.setItem('building.tex', textured ? 'on' : 'off'); rebuild(); renderTop(); }
function renderTop() {
  grid.visible = gridOn && !viewer;
  $('top').innerHTML = `<b>Building</b>
    <select id="b-name">${names.map((n) => `<option ${n === name ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    <button id="b-new" title="A new, empty building">+ New</button>
    <span class="chip ${saveState === 'saved' ? 'ok' : 'warn'}">${saveState === 'saved' ? 'saved' : 'saving…'}</span>
    <span class="grow"></span>
    <span class="cap">Show</span>
    ${tog('b-clay', clay, 'clay', 'Clay', 'One plain grey for everything: judge the shape, not the colour (Y)')}
    ${tog('b-tex', textured, 'course', 'Texture', 'Painted stone, slate and timber with their relief; in clay, the relief alone (X)')}
    <button id="b-trial" class="${trial ? 'on' : ''}" title="The painted ornament (the book emblem, the plaques, the capitals), now: ${TRIALS[trial].tip}. Click to switch">Ornament: ${TRIALS[trial].label}</button>
    <button id="b-stone" class="${paintedStone ? 'on' : ''}" title="The stonework's joints: drawn by the shader in regular courses over a jointless stone, or painted into the texture as they were. Click to switch">Stone: ${paintedStone ? 'painted' : 'drawn'}</button>
    ${tog('b-light', evening, 'shade', 'Evening', 'The low evening sun the concept pictures are painted in; off for plain daylight. Clay is always in daylight (U)')}
    ${tog('b-ao', ao, 'shade', 'Shade', 'Shade in corners and under overhangs (O)')}
    ${tog('b-grid', gridOn, 'grid', 'Grid', `The grid: one cell is ${doc.cell} m (L)`)}
    ${tog('b-fig', figure.visible, 'wizard', 'Wizard', 'A wizard, 1.74 m, at the cursor (W)')}
    ${tog('b-concept', conceptMode !== 'off', 'concept', `Concept${conceptMode === 'over' ? ': over' : ''}`, 'The concept picture: beside the view, over it, hidden (K)')}
    <span class="cap">Camera</span>
    <span class="seg"><button data-v="concept" title="The concept picture's camera (H)">Concept</button><button data-v="game" title="The game's camera (G)">Game</button><button data-v="top" title="Straight down (T)">Top</button><button data-v="front" title="Low, from the front (F)">Front</button></span>
    <a class="btn" href="?scene=patch-b" title="Back to the maps">Maps</a><button id="b-keys" title="Keys">?</button>`;
  $('b-name').onchange = (e) => void open((e.target as HTMLSelectElement).value);
  $('b-new').onclick = async () => {
    const n = prompt('Name (lower-case letters, digits, dashes):')?.trim(); if (!n) return;
    if (await call('building-new', { name: n })) { names = [...names, n].sort(); await open(n); }
  };
  $('b-clay').onclick = () => { clay = !clay; rebuild(); renderTop(); };
  $('b-tex').onclick = toggleTexture;
  $('b-stone').onclick = () => { paintedStone = !paintedStone; if (!textured || clay) toast('Turn Texture on (and Clay off) to see the stone'); rebuild(); renderTop(); };
  $('b-trial').onclick = (e) => { trial = (trial + (e.shiftKey ? TRIALS.length - 1 : 1)) % TRIALS.length; if (!textured || clay) toast('Turn Texture on (and Clay off) to see the ornament'); rebuild(); renderTop(); };
  $('b-light').onclick = toggleLight;
  $('b-ao').onclick = () => { ao = !ao; renderTop(); };
  $('b-grid').onclick = () => { gridOn = !gridOn; renderTop(); };
  $('b-fig').onclick = () => showFigure(!figure.visible, figure.position.lengthSq() ? undefined : new THREE.Vector3(0, 0, bounds().max.z + 3));
  $('b-concept').onclick = () => { conceptMode = conceptMode === 'off' ? 'side' : conceptMode === 'side' ? 'over' : 'off'; renderConcept(); renderTop(); };
  $('b-keys').onclick = () => { $('keys').style.display = $('keys').style.display === 'block' ? 'none' : 'block'; };
  $('top').querySelectorAll<HTMLElement>('[data-v]').forEach((b) => { b.onclick = () => { if (b.dataset.v === 'game') setFov(28); view(b.dataset.v!); }; });
}
const TOOLS: [Tool, string, string, string, string][] = [['select', 'V', '➤', 'select', 'Select: click a volume (Shift+click for several), drag it, its walls, its corners and its top'], ['box', 'B', '▭', 'box', 'Box: drag a rectangle on the floor'], ['poly', 'P', '⬠', 'outline', 'Outline: click corner by corner; click the first again (or Enter) to close']];
function renderTools() {
  $('tools').innerHTML = TOOLS.map(([t, k, g, icon, tip]) => `<button data-t="${t}" class="${t === tool ? 'on' : ''}" title="${tip}">${ico(icon, 36, `<span>${g}</span>`)}<kbd>${k}</kbd></button>`).join('');
  $('tools').querySelectorAll<HTMLElement>('button').forEach((b) => { b.onclick = () => setTool(b.dataset.t as Tool); });
}
function renderHelp() {
  $('help').textContent = tool === 'box' ? 'Drag a rectangle on the floor. It snaps to half cells.'
    : tool === 'poly' ? 'Click each corner; click the first corner again or press Enter to close. Esc cancels. Keep it convex (no inward bends).'
    : sel.length ? 'Drag it to move it · its dots and blocks reshape it (green: a wall, orange: a corner, blue: the height) · click a feature on it (a course, windows, dormers, columns) for its own purple handles, Esc to go back · ? for keys'
      : 'Click a volume to select it (Shift+click for several) · right-drag orbits · ? for keys';
}
/** One labelled field: the label above, the control below, an optional unit inside the box's right end. */
const fld = (label: string, inner: string, unit = '', tip = '') => `<label class="f" title="${tip}"><span>${label}</span><span class="in">${inner}${unit ? `<i>${unit}</i>` : ''}</span></label>`;
const num = (label: string, k: string, val: number, stepBy: number, unit = 'm', tip = '') => fld(label, `<input type="number" data-k="${k}" value="${+val.toFixed(2)}" step="${stepBy}">`, unit, tip);
function renderInspect() { drawInspect(); foldInspect(); tabInspect(); }
/** The tabs a single volume's panel is split into, and the one showing (kept between visits). */
const TABS = [['shape', 'Shape'], ['roof', 'Roof'], ['open', 'Openings'], ['stone', 'Stone'], ['paint', 'Paint']] as const;
type Tab = (typeof TABS)[number][0];
let tab: Tab = (TABS.find((t) => t[0] === localStorage.getItem('building.tab'))?.[0] ?? 'shape'), tabFocus = '';
/** Which tab a section of the volume panel belongs under. */
function tabOf(s: HTMLElement): Tab {
  const h = s.querySelector<HTMLElement>(':scope > h4'), title = (h?.querySelector('span:nth-child(2)')?.textContent ?? h?.textContent ?? '').trim();
  return s.classList.contains('roofsec') ? 'roof' : s.classList.contains('colsec') || s.classList.contains('stairs') || title === 'Walls' ? 'shape' : title === 'Windows and doors' || title === 'Arches' ? 'open' : title === 'Paint' ? 'paint' : 'stone';
}
/**
 * Splits one volume's panel into tabs: a bar under its name, and only the showing tab's sections drawn. A piece
 * clicked in the view brings its tab forward. localStorage building.fold = 'off' leaves everything in one list (the
 * interaction check).
 */
function tabInspect() {
  const box = $('inspect'), v = one();
  if (!v || sel.length > 1 || localStorage.getItem('building.fold') === 'off') return;
  const secs = [...box.querySelectorAll<HTMLElement>(':scope > .sec')], focus = focusStone ? `${focusStone.vol}:${focusStone.key}` : '';
  if (focusStone && focus !== tabFocus) { const sec = stoneCard(focusStone)?.closest<HTMLElement>('.sec'); if (sec) tab = tabOf(sec); }
  tabFocus = focus;
  const count: Record<Tab, number> = { shape: 0, roof: (v.roof.dormers?.length ?? 0) + (v.features?.length ?? 0), open: v.openings?.length ?? 0, stone: secs.filter((x) => tabOf(x) === 'stone').reduce((n, x) => n + x.querySelectorAll(':scope > .stone').length, 0), paint: Object.keys(v.paint ?? {}).length };
  // a tab with one section needs no second title, and that section cannot be folded away; its open all / fold all stays
  for (const [k] of TABS) {
    const mine = secs.filter((x) => tabOf(x) === k);
    if (k === 'shape' || mine.length !== 1) continue;
    const h = mine[0].querySelector<HTMLElement>(':scope > h4');
    mine[0].classList.add('solo'); mine[0].classList.remove('shut');
    if (h) { h.onclick = null; h.title = ''; }
  }
  // the two heights stand above the tabs: they are changed from every one of them
  const hs = ['base', 'top'].map((k) => box.querySelector<HTMLElement>(`:scope > .sec input[data-k="${k}"]`)?.closest<HTMLElement>('label.f'));
  const heights = document.createElement('div');
  heights.className = 'fields two heights';
  for (const h of hs) if (h) heights.append(h);
  const bar = document.createElement('div');
  bar.className = 'tabs';
  bar.innerHTML = TABS.map(([k, label]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${label}${count[k] ? `<span class="n">${count[k]}</span>` : ''}</button>`).join('');
  (box.querySelector(':scope > p.meta') ?? box.querySelector(':scope > .head'))?.after(heights, bar);
  const show = () => { for (const x of secs) x.classList.toggle('offtab', tabOf(x) !== tab); bar.querySelectorAll<HTMLElement>('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab)); };
  bar.querySelectorAll<HTMLElement>('button').forEach((b) => { b.onclick = () => { tab = b.dataset.tab as Tab; localStorage.setItem('building.tab', tab); show(); box.scrollTop = 0; }; });
  show();
}
/** The cards open in the panel (by selection and card), the sections folded shut (by title, kept between visits), and what the last drawing showed. */
const openCards = new Set<string>(), shutSecs = new Set<string>(JSON.parse(localStorage.getItem('building.shut') ?? '[]') as string[]);
let seenCards: { sel: string; keys: Set<string> } | null = null, seenFocus = '';
/** One line that says what a shut card holds. */
function cardSummary(c: HTMLElement): string {
  const vs = picked(), v = one(), homes = stoneHomes(vs), m = (n: number) => `${+n.toFixed(2)} m`;
  const on = (x: { walls?: number[]; hidden?: boolean }) => `${x.hidden ? 'hidden · ' : ''}${!x.walls ? 'all walls' : v ? x.walls.map((i) => wallNames(v)[i]).join(' ') || 'no wall' : 'some walls'}`;
  const course = homes[0]?.courses?.find((x) => x.id === c.dataset.c), pier = homes[0]?.piers?.find((x) => x.id === c.dataset.p);
  const dorm = v?.roof.dormers?.find((x) => x.id === c.dataset.d), open = v?.openings?.find((x) => x.id === c.dataset.o);
  if (course) return `${course.profile}${course.dash ? ' blocks' : ''} · ${Math.abs(course.at) < 0.005 ? (course.from === 'top' ? 'at the top' : 'at the base') : `${m(course.at)} ${course.from === 'top' ? 'below the top' : 'above the base'}`}${(course.repeat ?? 1) > 1 ? ` · ${course.repeat} rows` : ''} · ${on(course)}`;
  if (pier) return `${pier.place === 'corners' ? 'at corners' : pier.place === 'both' ? 'corners and along walls' : 'along walls'} · ${m(pier.width)} wide, ${m(pier.depth)} out${pier.pinnacle ? ' · pinnacles' : ''} · ${on(pier)}`;
  if (dorm) return `${dorm.count} a wall · ${m(dorm.width)} wide · ${on(dorm)}`;
  if (open) return `${open.count} ${open.place === 'bays' ? 'a bay' : 'a wall'} · ${+open.width.toFixed(2)} × ${m(open.height)} · ${open.head}${(open.rows ?? 1) > 1 ? ` · ${open.rows} rows` : ''} · ${on(open)}`;
  return '';
}
/**
 * Folds the drawn panel: each card shuts to its header and a line of summary, each section to its title. A card opens
 * when it is new (added or pasted), when its piece is clicked in the view, and by its arrow; localStorage
 * building.fold = 'off' leaves everything open (the interaction check).
 */
function foldInspect() {
  const box = $('inspect'), folding = localStorage.getItem('building.fold') !== 'off', selKey = sel.join('+');
  const cards = [...box.querySelectorAll<HTMLElement>('.stone')], keyOf = (c: HTMLElement) => `${selKey}:${(['c', 'p', 'd', 'o'] as const).map((k) => (c.dataset[k] ? k + c.dataset[k] : '')).join('')}`;
  const keys = new Set(cards.map(keyOf));
  if (seenCards?.sel === selKey) for (const k of keys) if (!seenCards.keys.has(k)) openCards.add(k);
  seenCards = { sel: selKey, keys };
  const focus = focusStone ? `${focusStone.vol}:${focusStone.key}` : '';
  if (focusStone && focus !== seenFocus) { const c = stoneCard(focusStone); if (c?.classList.contains('stone')) openCards.add(keyOf(c)); }
  seenFocus = focus;
  const setCard = (c: HTMLElement, open: boolean) => { c.classList.toggle('shut', !open); const t = c.querySelector<HTMLElement>('.twist')!; t.textContent = open ? '▾' : '▸'; t.title = open ? 'Fold this card' : 'Open this card'; };
  const keep = (c: HTMLElement, open: boolean) => { if (open) openCards.add(keyOf(c)); else openCards.delete(keyOf(c)); setCard(c, open); };
  for (const c of cards) {
    const hd = c.querySelector<HTMLElement>('.hd'); if (!hd) continue;
    const body = document.createElement('div'), sum = document.createElement('div'), tw = document.createElement('button');
    body.className = 'body'; while (hd.nextSibling) body.append(hd.nextSibling);
    sum.className = 'sum'; sum.textContent = cardSummary(c); sum.title = 'Open this card';
    tw.className = 'btn icon quiet twist';
    hd.prepend(tw); c.append(sum, body);
    setCard(c, !folding || openCards.has(keyOf(c)));
    tw.onclick = sum.onclick = () => keep(c, c.classList.contains('shut'));
  }
  for (const s of box.querySelectorAll<HTMLElement>('.sec')) {
    const h = s.querySelector<HTMLElement>(':scope > h4'); if (!h) continue;
    const title = h.textContent ?? '', mine = [...s.querySelectorAll<HTMLElement>(':scope > .stone')];
    const badge = mine.length ? String(mine.length) : s.classList.contains('colsec') && one()?.colonnade ? 'on' : s.classList.contains('stairs') && one()?.steps ? 'on' : '';
    h.classList.add('fold'); h.title = 'Fold or open this section';
    h.innerHTML = `<span class="tw"></span><span>${esc(title)}</span>${badge ? `<span class="n">${badge}</span>` : ''}<span style="flex:1"></span>${mine.length > 1 ? '<a href="#" class="all"></a>' : ''}`;
    const all = h.querySelector<HTMLElement>('.all'), label = () => { if (all) all.textContent = mine.some((c) => c.classList.contains('shut')) ? 'open all' : 'fold all'; };
    label();
    for (const c of mine) for (const b of [c.querySelector<HTMLElement>('.twist'), c.querySelector<HTMLElement>('.sum')]) b?.addEventListener('click', label);
    if (all) all.onclick = (e) => { e.preventDefault(); e.stopPropagation(); const open = mine.some((c) => c.classList.contains('shut')); for (const c of mine) keep(c, open); label(); };
    s.classList.toggle('shut', folding && shutSecs.has(title));
    h.onclick = () => { const shut = !s.classList.contains('shut'); s.classList.toggle('shut', shut); if (shut) shutSecs.add(title); else shutSecs.delete(title); localStorage.setItem('building.shut', JSON.stringify([...shutSecs])); };
  }
}
/** A small drawn picture for a card with no moulding or kit icon of its own: a dormer, a window by its head, a door. */
function glyph(what: 'dormer' | 'door' | `window-${Openings['head']}`): string {
  const line = 'fill="none" stroke="#4a5a7a" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"';
  const arch = { pointed: 'M9 26V13Q9 7 15 3.5Q21 7 21 13V26Z', round: 'M9 26V12A6 6 0 0 1 21 12V26Z', low: 'M9 26V12Q9.6 7.6 15 6Q20.4 7.6 21 12V26Z', flat: 'M9 26V5H21V26Z' };
  const inner = what === 'dormer' ? `<path d="M3 26L12 17" ${line}/><path d="M8 26V16L15 9L22 16V26Z" fill="#efe6d4" stroke="#4a5a7a" stroke-width="1.6" stroke-linejoin="round"/><path d="M5.5 17.5L15 8L24.5 17.5" ${line} stroke-width="2.2" stroke="#5a6080"/><rect x="12.5" y="17" width="5" height="6" fill="#f3cf8a" stroke="#4a5a7a" stroke-width="1.2"/>`
    : what === 'door' ? `<path d="${arch.pointed}" fill="#a67c52" stroke="#4a5a7a" stroke-width="1.6" stroke-linejoin="round"/><path d="M15 4.5V26" ${line} stroke-width="1.1"/><circle cx="17.6" cy="17" r="1.1" fill="#f3cf8a"/>`
      : `<path d="${arch[what.slice(7) as Openings['head']]}" fill="#f3cf8a" stroke="#4a5a7a" stroke-width="1.6" stroke-linejoin="round"/><path d="M15 ${what === 'window-flat' ? 5 : 4.5}V26M9 15.5H21" ${line} stroke-width="1.1"/>`;
  return `<svg class="thumb" viewBox="0 0 30 30" width="30" height="30">${inner}</svg>`;
}
function drawInspect() {
  const v = one(), box = $('inspect');
  if (sel.length > 1) {
    const g = wholeGroup(), anyGroup = picked().some((p) => p.group);
    box.innerHTML = `<h3>${g ? 'Group' : `${sel.length} volumes`}</h3>
      ${g ? `<div class="head">${ico('group', 28)}<input class="title" id="g-name" value="${esc(g)}" title="The group's name"></div>` : ''}
      <p class="meta">${picked().map((p) => esc(p.name)).join(', ')}</p>
      <p class="meta">${g ? 'A click on any of them selects the group. Alt+click (or double-click) reaches one volume, to change its shape.' : 'Drag any of them to move them together; the arrows nudge them. Shift+click adds or takes one out.'}</p>
      <div class="sec"><h4>Height</h4><div class="row"><label>Tops</label><button class="btn" id="g-down" title="Lower every top by this much (Page Down lowers by half a metre)">Lower</button><input type="number" id="g-by" value="0.5" step="0.25" min="0.05" style="width:64px"> <span class="meta">m</span><button class="btn" id="g-up" title="Raise every top by this much (Page Up raises by half a metre)">Raise</button></div>
      <p class="meta">Whatever stands on one of them rides up with it: a lantern on its tower, a porch on its landing.</p></div>
      ${stoneHTML(picked())}
      <div class="foot">${g ? '' : '<button class="btn" id="g-make" title="Ctrl+G">Group</button>'}${anyGroup ? '<button class="btn" id="g-break" title="Ctrl+Shift+G">Ungroup</button>' : ''}<button class="btn" id="v-dup" title="Ctrl+D">Duplicate</button><span style="flex:1"></span><button class="btn danger" id="v-del">Delete</button></div>`;
    wireStone(picked());
    $('v-dup').onclick = duplicate; $('v-del').onclick = remove;
    for (const [id, way] of [['g-up', 1], ['g-down', -1]] as const) $(id).onclick = () => { const by = Number(($('g-by') as HTMLInputElement).value); if (!Number.isFinite(by) || by <= 0) return; raiseTops(doc, sel, by * way); commit(); };
    if ($('g-make')) $('g-make').onclick = group;
    if ($('g-break')) $('g-break').onclick = ungroup;
    if ($('g-name')) $('g-name').onchange = (e) => {
      const n = (e.target as HTMLInputElement).value.trim();
      if (!n || n === g) return;
      if (doc.volumes.some((v) => v.group === n)) { toast(`There is already a group called ${n}`, true); renderInspect(); return; }
      for (const v of picked()) v.group = n;
      commit();
    };
    return;
  }
  if (!v) {
    box.innerHTML = `<h3>Building</h3>
      <div class="head"><span class="title" style="padding:3px 0">${esc(name)}</span></div>
      <textarea id="b-notes" placeholder="Notes">${esc(doc.notes)}</textarea>
      <div class="row"><label>Style</label><select id="b-look">${lookOptions(tryLook, doc.look)}</select></div>
      <div class="meta">Shows it as another people would make it. Not saved here: a style is chosen where the building stands on a map.</div>
      <div class="sec"><h4>Concept picture</h4>
        <div class="row"><label>Lens</label><input type="range" id="b-fov" min="6" max="50" step="1" value="${cam.fov}" style="flex:1;width:auto"> <span class="meta" id="b-fovn">${cam.fov}°</span></div>
        <div class="row"><button class="btn" id="b-keep" title="Line the view up with the concept picture (Concept: over helps), then keep it">Keep this view as its camera</button><button class="btn" id="b-pic">${hasConcept ? 'Replace picture' : 'Add a picture'}</button><input type="file" id="b-file" accept="image/*" hidden></div>
        ${hasConcept ? `<div class="row"><button class="btn ${matching ? 'on' : ''}" id="b-match" title="Line the camera up with the picture from matched spots: click a spot on the picture, then the same spot on the building, four times or more">Match points</button>${matching ? `<span class="meta">${pairsOf().length} matched</span><button class="btn" id="b-match-undo" ${pairsOf().length ? '' : 'disabled'} title="Take the last pair away">Undo</button><button class="btn" id="b-match-clear" ${pairsOf().length ? '' : 'disabled'}>Clear</button>` : ''}</div>
        ${matching ? `<div class="row"><button class="btn" id="b-match-go" ${pairsOf().length >= 4 ? '' : 'disabled'} title="Moves the camera and its lens so each matched spot on the building sits on its spot in the picture, then keeps it as the concept camera">Line up camera</button></div><p class="meta">Pick spots you can find exactly in both: wall corners at the ground and at the eaves, roof peaks, the porch's corners. Spread them over the whole picture, some near and some far, some low and some high. Start from a view that faces the same side as the picture.</p>` : ''}` : ''}
      </div>
      <p class="meta">One cell is ${doc.cell} m. Volumes overlap freely; nothing is cut. Select a volume to shape it and dress it in stonework.</p>`;
    $('b-look').onchange = (e) => {
      (e.target as HTMLSelectElement).blur();   // (or the keys would go on changing the style)
      tryLook = (e.target as HTMLSelectElement).value || undefined;
      const u = new URL(location.href); if (tryLook) u.searchParams.set('look', tryLook); else u.searchParams.delete('look'); history.replaceState(history.state, '', u);
      if (tryLook) clay = false, textured = true;   // (a style is its colours as much as its shape)
      rebuild(); renderTop();
    };
    $('b-notes').onchange = (e) => { doc.notes = (e.target as HTMLTextAreaElement).value; commit(); };
    $('b-fov').oninput = (e) => { setFov(Number((e.target as HTMLInputElement).value)); $('b-fovn').textContent = `${cam.fov}°`; };
    $('b-keep').onclick = keepConceptCamera;
    if ($('b-match')) $('b-match').onclick = () => setMatching(!matching);
    if ($('b-match-undo')) $('b-match-undo').onclick = () => { doc.concept = { ...doc.concept, pairs: pairsOf().slice(0, -1) }; commit(); renderMatch(); renderUI(); };
    if ($('b-match-clear')) $('b-match-clear').onclick = () => { doc.concept = { ...doc.concept, pairs: [] }; spot = null; commit(); renderMatch(); renderUI(); };
    if ($('b-match-go')) $('b-match-go').onclick = alignToPairs;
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
    <div class="head">${ico(`roof-${r.kind}`, 28)}<input class="title" data-k="name" value="${esc(v.name)}" title="The volume's name"></div>
    <p class="meta">${w.toFixed(1)} × ${d.toFixed(1)} m · ${v.poly.length} corners · walls ${(v.top - v.base).toFixed(2)} m · peak ${ridge(v, doc.cell, doc.volumes, roofLift(v, doc)).toFixed(2)} m${v.group ? ` · in <a href="#" id="v-group" title="Select the whole group">${esc(v.group)}</a>` : ''}${isConvex(v.poly) ? '' : wingRects(v.poly) ? `<br>Bends inward: drawn as ${wingRects(v.poly)!.length} wings, each roofed along its length${(v.features ?? []).some((f) => f.kind === 'crossGable' || f.kind === 'raise' || (f.kind === 'chimneys' && f.place === 'slope')) ? '; its cross gables, raised ridge and chimneys on a slope are left out' : ''}.` : '<br><b style="color:var(--red)">Bends inward at an angle other than square: the roof will be wrong. Split it into two volumes.</b>'}</p>
    <div class="sec"><h4>Walls</h4>
      <div class="fields">${num('Base', 'base', v.base, 0.25, 'm', 'Where the walls start: above 0 it floats, as a pediment on columns does')}${num('Top', 'top', v.top, 0.25, 'm', 'Where the walls end and the roof starts')}
      ${fld('Cut back', '<input type="number" id="v-cutn" value="1" min="0.5" step="0.5">', 'cells', 'How far a cut corner is taken back along each wall')}</div>
      <div class="row"><button class="btn" id="v-cut" title="Cut ${selVertex != null ? 'this corner' : 'every corner'} back at 45°">Cut ${selVertex != null ? 'this corner' : 'all corners'} at 45°</button></div>
    </div>
    <div class="sec roofsec"><h4>Roof</h4>
      <div class="tiles four">${kinds.map((k) => `<button data-roof="${k}" class="${k === r.kind ? 'on' : ''}">${ico(`roof-${k}`, 30)}<span>${k}</span></button>`).join('')}</div>
      ${r.kind === 'gable' ? `<div class="row"><label>Ridge</label><span class="seg"><button data-axis="x" class="${r.axis !== 'y' ? 'on' : ''}">east–west</button><button data-axis="y" class="${r.axis === 'y' ? 'on' : ''}">north–south</button></span></div>` : ''}
      ${r.kind === 'shed' ? `<div class="row"><label>Low side</label><button class="btn" id="v-edge">next wall (${((r.edge ?? 0) % v.poly.length) + 1} of ${v.poly.length})</button></div>` : ''}
      <div class="fields ${r.kind === 'gable' || r.kind === 'shed' ? 'four' : ''}">${r.kind !== 'flat' ? num('Pitch', 'roof.pitch', r.pitch, 1, '°') : ''}
      ${num('Eave', 'roof.eave', r.eave, 0.05, 'm', 'How far the roof reaches past the wall at its low edges')}
      ${r.kind === 'gable' || r.kind === 'shed' ? num('Verge', 'roof.verge', r.verge, 0.05, 'm', 'How far it reaches past a gable wall') : ''}
      ${num('Slab', 'roof.thick', r.thick, 0.05, 'm', 'The thickness of the roof')}</div>
      ${r.kind === 'flat' ? '' : `<label class="chk" title="Where a wall stands against a taller volume, the roof runs into that volume in place of sloping up from the wall: a bay's roof against the wall behind it"><input type="checkbox" id="v-lean" ${r.lean === false ? '' : 'checked'}> Leans on taller volumes beside it</label>`}
      ${r.kind === 'flat' ? '' : `<label class="chk" title="With a cornice at the wall top, the roof is raised to rest on it, so the cornice shows whole under the eave. Unticked the roof starts at the wall top"><input type="checkbox" id="v-sit" ${r.sit === false ? '' : 'checked'}> Sits on the cornice</label>`}${r.thick > 0.1 ? `<label class="chk" title="A carved frieze: a sunk panel with gilt scrollwork, repeated along each side. On a pitched roof it runs along the slab's edge under the slates; on a flat top it is a parapet round the edge. Thicken the slab to make it taller"><input type="checkbox" id="v-frieze" ${r.frieze ? 'checked' : ''}> Carved frieze</label>` : ''}
      ${r.kind === 'flat' ? '' : `<div class="cap2">Edges and points</div>
      <div class="fields">${fld('Ridge capping', `<input type="number" data-k="roof.cap" value="${r.cap ?? 0}" step="0.02" min="0">`, 'm', 'A capping strip this wide along the ridges and hips; 0 for none')}${fld('Raking cornice', `<input type="number" data-k="roof.rake" value="${r.rake ?? 0}" step="0.05" min="0">`, 'm', 'A moulding this deep under the roof edge up each gable, closing a pediment; 0 for none')}${fld('Finials', `<input type="number" data-k="roof.finial" value="${r.finial ?? 0}" step="0.1" min="0">`, 'm', 'A finial this tall on each peak and gable end (and on dormers); 0 for none')}</div>
      <div class="cap2">Gable emblem</div>
      <div class="fields">${fld('Size', `<input type="number" data-k="roof.emblem" value="${r.emblem ?? 0}" step="0.1" min="0">`, 'm', 'An emblem this wide in the middle of each gable, where it fits; 0 for none')}${!r.emblem ? '' : fld('Picture', `<select id="v-emblem-art"><option value="">round boss</option>${EMBLEMS.map((n) => `<option value="${n}" ${emblemPicture(r) === n ? 'selected' : ''}>${esc(n.slice(7).replace(/-/g, ' '))}</option>`).join('')}</select>`, '', 'What stands in the gable: a plain round boss, or one of the emblem paintings (a cut-out twice as wide as tall; a new emblem-<name>.png in textures/decor joins this list)')}${fld('Height up', `<input type="number" data-k="roof.emblemAt" value="${r.emblemAt ?? 0.35}" step="0.02" min="0" max="0.9">`, '', 'How far up the gable the emblem sits: 0 at its foot, 1 at the peak')}</div>
      ${(r.dormers ?? []).map((d) => `<div class="stone dormer ${d.hidden ? 'hid' : ''}" data-d="${d.id}">
        <div class="hd">${glyph('dormer')}<input data-df="name" value="${esc(d.name)}" title="This set's name">${eye(d)}${copyBtn}<button class="btn icon quiet" data-act="del" title="Remove">✕</button></div>
        <div class="fields">${fld('On each wall', `<input type="number" data-df="count" value="${d.count}" step="1" min="1">`, '', 'How many, evenly along each wall')}${fld('Width', `<input type="number" data-df="width" value="${d.width}" step="0.1">`, 'm', 'Across its front')}
          ${fld('Side walls', `<input type="number" data-df="height" value="${d.height}" step="0.1">`, 'm', 'How tall its front stands above the slope, to its own eaves')}${fld('Set back', `<input type="number" data-df="back" value="${d.back}" step="0.1" min="0">`, 'm', 'How far in from the wall its front stands; 0 puts it flush with the wall')}
          ${fld('Pitch', `<input type="number" data-df="pitch" value="${d.pitch}" step="1">`, '°', 'Of its own little roof')}</div>
        <label class="chk" title="A glazed window under a round head with a keystone in each front"><input type="checkbox" data-dw ${d.window === false ? '' : 'checked'}> Window</label>
        ${wallChips(d, v)}</div>`).join('')}
      <div class="row"><button class="btn" id="v-dormer" title="A row of gable dormers on the roof's slopes">Add dormers</button>${pasteBtn(['dormers'])}</div>`}
      <div class="row"><button class="btn" id="v-rcopy" title="Copy this roof: its kind, pitch, overhangs, capping, finials and dormers">Copy roof</button>${pasteBtn(['roof'])}</div>
    </div>
    ${featuresHTML(v)}
    ${openingsHTML(v)}
    ${archesHTML(v)}
    ${columnsHTML(v)}
    ${stairsHTML(v)}
    ${paintHTML(v)}
    ${stoneHTML([v])}
    <div class="foot"><button class="btn" id="v-dup" title="Ctrl+D">Duplicate</button><span style="flex:1"></span><button class="btn danger" id="v-del">${selVertex != null && v.poly.length > 3 ? 'Remove corner' : 'Delete'}</button></div>`;
  box.querySelectorAll<HTMLInputElement>('input[data-k]').forEach((i) => {
    i.onchange = () => {
      const k = i.dataset.k!;
      if (k === 'name') v.name = i.value;
      else { const n = Number(i.value); if (!Number.isFinite(n)) return; if (k === 'top') raiseTops(doc, [v.id], n - v.top); else if (k.startsWith('roof.')) (v.roof as unknown as Record<string, number>)[k.slice(5)] = Math.max(0, n); else (v as unknown as Record<string, number>)[k] = n; }
      if (v.top < v.base + 0.25) v.top = v.base + 0.25;
      commit();
    };
  });
  box.querySelectorAll<HTMLSelectElement>('select[data-paint]').forEach((sl) => {
    sl.onchange = () => { const k = sl.dataset.paint!; if (sl.value) (v.paint ??= {})[k] = sl.value; else if (v.paint) { delete v.paint[k]; if (!Object.keys(v.paint).length) delete v.paint; } commit(); };
  });
  box.querySelectorAll<HTMLElement>('[data-roof]').forEach((b) => { b.onclick = () => { v.roof = { ...defaultRoof(), ...v.roof, kind: b.dataset.roof as RoofKind }; commit(); }; });
  box.querySelectorAll<HTMLElement>('[data-axis]').forEach((b) => { b.onclick = () => { v.roof.axis = b.dataset.axis as 'x' | 'y'; commit(); }; });
  if ($('v-lean')) $('v-lean').onchange = (e) => { if ((e.target as HTMLInputElement).checked) delete v.roof.lean; else v.roof.lean = false; commit(); };
  box.querySelectorAll<HTMLElement>('[data-addo]').forEach((b) => { b.onclick = () => { (v.openings ??= []).push(newOpenings(v, b.dataset.addo as Openings['kind'])); commit(); }; });
  box.querySelectorAll<HTMLElement>('.opening').forEach((row) => {
    const os = v.openings ?? [], o = os.find((x) => x.id === row.dataset.o);
    if (!o) return;
    const ref: StoneRef = { vol: v.id, key: `o:${o.id}` };
    row.onmouseenter = () => setHover(ref); row.onmouseleave = () => setHover(null);
    if (focusStone?.vol === ref.vol && focusStone.key === ref.key) row.classList.add('focus');
    row.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-of]').forEach((i) => {
      i.onchange = () => {
        const k = i.dataset.of!, rec = o as unknown as Record<string, unknown>;
        if (i instanceof HTMLInputElement && i.type === 'checkbox') rec[k] = i.checked;
        else if (i instanceof HTMLInputElement && i.type === 'number') { const x = Number(i.value); if (!Number.isFinite(x)) return; rec[k] = ['count', 'rows'].includes(k) ? Math.max(1, Math.round(x)) : k === 'mullions' ? Math.max(0, Math.round(x)) : ['width', 'height'].includes(k) ? Math.max(0.3, x) : k === 'shift' ? x : Math.max(0, x); }
        else rec[k] = i.value;
        commit();
      };
    });
    row.querySelectorAll<HTMLElement>('[data-wall]').forEach((b) => {
      const k = b.dataset.wall!;
      b.onclick = () => {
        hotWall = null;
        if (k === 'all') delete o.walls;
        else { const i = Number(k), next = !o.walls ? [i] : o.walls.includes(i) ? o.walls.filter((w) => w !== i) : [...o.walls, i].sort((a, c) => a - c); if (next.length === v.poly.length) delete o.walls; else o.walls = next; }
        commit();
      };
      if (k !== 'all') { b.onmouseenter = () => { hotWall = Number(k); rebuildOverlay(); }; b.onmouseleave = () => { hotWall = null; rebuildOverlay(); }; }
    });
    row.querySelectorAll<HTMLElement>('[data-act]').forEach((b) => {
      b.onclick = () => { if (b.dataset.act === 'copy') { setClip({ kind: 'openings', name: o.name, data: o }); return; } if (b.dataset.act === 'hide') { if (o.hidden) delete o.hidden; else o.hidden = true; } else if (b.dataset.act === 'del') v.openings = os.filter((x) => x !== o); commit(); };
    });
  });
  $('v-col').onchange = (e) => { if ((e.target as HTMLInputElement).checked) v.colonnade = newColonnade(); else delete v.colonnade; commit(); };
  box.querySelectorAll<HTMLInputElement | HTMLSelectElement>('.colsec [data-cf]').forEach((i) => {
    i.onchange = () => {
      const c = v.colonnade; if (!c) return;
      plainCluster(c);
      if (i.dataset.cf === 'round') c.round = i.value === 'round';
      else { const x = Number(i.value); if (!Number.isFinite(x)) return; c[i.dataset.cf as 'spacing' | 'width' | 'beam'] = i.dataset.cf === 'spacing' ? Math.max(0, x) : Math.max(0.1, x); }
      commit();
    };
  });
  box.querySelectorAll<HTMLInputElement>('.colsec [data-cl]').forEach((i) => { i.onchange = () => { const c = v.colonnade, x = Math.round(Number(i.value)); if (!c || !Number.isFinite(x)) return; plainCluster(c); if (x > 1) c.cluster = Math.min(4, x); else delete c.cluster; commit(); }; });
  box.querySelectorAll<HTMLInputElement>('.colsec [data-cb]').forEach((i) => { i.onchange = () => { const c = v.colonnade; if (!c) return; const k = i.dataset.cb as 'paired' | 'capitals'; if (i.checked) c[k] = true; else delete c[k]; commit(); }; });
  box.querySelectorAll<HTMLInputElement>('.colsec [data-cp]').forEach((i) => { i.onchange = () => { const c = v.colonnade, x = Number(i.value); if (!c || !Number.isFinite(x)) return; if (x > 0) c.pedestal = x; else delete c.pedestal; commit(); }; });
  box.querySelectorAll<HTMLElement>('.colsec [data-wall]').forEach((b) => {
    const k = b.dataset.wall!, c = v.colonnade!;
    b.onclick = () => {
      hotWall = null;
      if (k === 'all') delete c.walls;
      else { const i = Number(k), next = !c.walls ? [i] : c.walls.includes(i) ? c.walls.filter((w) => w !== i) : [...c.walls, i].sort((a, d) => a - d); if (next.length === v.poly.length) delete c.walls; else c.walls = next; }
      commit();
    };
    if (k !== 'all') { b.onmouseenter = () => { hotWall = Number(k); rebuildOverlay(); }; b.onmouseleave = () => { hotWall = null; rebuildOverlay(); }; }
  });
  // arches: the arcade's fields and each gate passage's card
  if ($('v-arc')) $('v-arc').onchange = (e) => { if ((e.target as HTMLInputElement).checked) v.arcade = newArcade(); else delete v.arcade; commit(); };
  box.querySelectorAll<HTMLInputElement | HTMLSelectElement>('.arcsec [data-af]').forEach((i) => {
    i.onchange = () => {
      const a = v.arcade; if (!a) return;
      const k = i.dataset.af!, rec = a as unknown as Record<string, unknown>;
      if (i instanceof HTMLInputElement && i.type === 'checkbox') { if (i.checked) rec[k] = true; else delete rec[k]; }
      else if (k === 'head') a.head = i.value as typeof a.head;
      else { const x = Number(i.value); if (!Number.isFinite(x)) return; rec[k] = Math.max(k === 'bay' ? 0.5 : 0.1, x); }
      commit();
    };
  });
  box.querySelectorAll<HTMLElement>('.arcsec > .walls [data-wall]').forEach((b) => {
    const k = b.dataset.wall!, a = v.arcade!;
    b.onclick = () => {
      hotWall = null;
      if (k === 'all') delete a.walls;
      else { const i = Number(k), next = !a.walls ? [i] : a.walls.includes(i) ? a.walls.filter((w) => w !== i) : [...a.walls, i].sort((x, y) => x - y); if (next.length === v.poly.length) delete a.walls; else a.walls = next; }
      commit();
    };
    if (k !== 'all') { b.onmouseenter = () => { hotWall = Number(k); rebuildOverlay(); }; b.onmouseleave = () => { hotWall = null; rebuildOverlay(); }; }
  });
  if ($('v-addg')) $('v-addg').onclick = () => { (v.passages ??= []).push(newPassage(v)); commit(); };
  box.querySelectorAll<HTMLElement>('.passage').forEach((row) => {
    const ps = v.passages ?? [], g = ps.find((x) => x.id === row.dataset.g);
    if (!g) return;
    const ref: StoneRef = { vol: v.id, key: `g:${g.id}` };
    row.onmouseenter = () => setHover(ref); row.onmouseleave = () => setHover(null);
    if (focusStone?.vol === ref.vol && focusStone.key === ref.key) row.classList.add('focus');
    row.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-gf]').forEach((i) => {
      i.onchange = () => {
        const k = i.dataset.gf!, rec = g as unknown as Record<string, unknown>;
        if (i instanceof HTMLInputElement && i.type === 'checkbox') { if (i.checked) rec[k] = true; else delete rec[k]; }
        else if (k === 'name') g.name = i.value;
        else if (k === 'head') g.head = i.value as Passage['head'];
        else if (k === 'wall') g.wall = Number(i.value);
        else if (k === 'orders' || k === 'ribs') { const x = Number(i.value); if (!Number.isFinite(x)) return; if (x > 0) rec[k] = k === 'orders' ? Math.min(4, Math.round(x)) : Math.max(1, x); else delete rec[k]; }
        else { const x = Number(i.value); if (!Number.isFinite(x)) return; rec[k] = k === 'shift' ? x : Math.max(0.6, x); }
        commit();
      };
    });
    row.querySelectorAll<HTMLElement>('[data-act]').forEach((b) => {
      b.onclick = () => { if (b.dataset.act === 'hide') { if (g.hidden) delete g.hidden; else g.hidden = true; } else if (b.dataset.act === 'del') { v.passages = ps.filter((x) => x !== g); if (!v.passages.length) delete v.passages; } commit(); };
    });
  });
  $('v-rcopy').onclick = () => setClip({ kind: 'roof', name: `${v.name}'s roof`, data: v.roof });
  if ($('v-dormer')) $('v-dormer').onclick = () => { (v.roof.dormers ??= []).push(newDormers(v)); commit(); };
  box.querySelectorAll<HTMLElement>('.dormer').forEach((row) => {
    const ds = v.roof.dormers ?? [], d = ds.find((x) => x.id === row.dataset.d);
    if (!d) return;
    const ref: StoneRef = { vol: v.id, key: `d:${d.id}` };
    row.onmouseenter = () => setHover(ref); row.onmouseleave = () => setHover(null);
    if (focusStone?.vol === ref.vol && focusStone.key === ref.key) row.classList.add('focus');
    row.querySelectorAll<HTMLInputElement>('[data-df]').forEach((i) => {
      i.onchange = () => {
        const k = i.dataset.df as 'name' | 'count' | 'width' | 'height' | 'back' | 'pitch';
        if (k === 'name') d.name = i.value;
        else { const x = Number(i.value); if (!Number.isFinite(x)) return; d[k] = k === 'count' ? Math.max(1, Math.round(x)) : k === 'back' ? Math.max(0, x) : Math.max(0.2, x); }
        commit();
      };
    });
    row.querySelectorAll<HTMLElement>('[data-wall]').forEach((b) => {
      const k = b.dataset.wall!;
      b.onclick = () => {
        hotWall = null;
        if (k === 'all') delete d.walls;
        else { const i = Number(k), next = !d.walls ? [i] : d.walls.includes(i) ? d.walls.filter((o) => o !== i) : [...d.walls, i].sort((a, c) => a - c); if (next.length === v.poly.length) delete d.walls; else d.walls = next; }
        commit();
      };
      if (k !== 'all') { b.onmouseenter = () => { hotWall = Number(k); rebuildOverlay(); }; b.onmouseleave = () => { hotWall = null; rebuildOverlay(); }; }
    });
    row.querySelectorAll<HTMLInputElement>('[data-dw]').forEach((i) => { i.onchange = () => { if (i.checked) delete d.window; else d.window = false; commit(); }; });
    row.querySelectorAll<HTMLElement>('[data-act]').forEach((b) => {
      b.onclick = () => { if (b.dataset.act === 'copy') { setClip({ kind: 'dormers', name: d.name, data: d }); return; } if (b.dataset.act === 'hide') { if (d.hidden) delete d.hidden; else d.hidden = true; } else if (b.dataset.act === 'del') v.roof.dormers = ds.filter((x) => x !== d); commit(); };
    });
  });
  wireFeatures(v, box);
  if ($('v-emblem-art')) $('v-emblem-art').onchange = (e) => { const n = (e.target as HTMLSelectElement).value; if (n) v.roof.emblemArt = n; else delete v.roof.emblemArt; commit(); };
  if ($('v-frieze')) $('v-frieze').onchange = (e) => { if ((e.target as HTMLInputElement).checked) v.roof.frieze = true; else delete v.roof.frieze; commit(); };
  if ($('v-sit')) $('v-sit').onchange = (e) => { if ((e.target as HTMLInputElement).checked) delete v.roof.sit; else v.roof.sit = false; commit(); };
  box.querySelectorAll<HTMLElement>('[data-swall]').forEach((b) => {
    const i = Number(b.dataset.swall);
    b.onclick = () => {
      hotWall = null;
      const s = (v.steps ??= { walls: [], tread: 0.3, rise: 0.17 });
      s.walls = s.walls.includes(i) ? s.walls.filter((o) => o !== i) : [...s.walls, i].sort((a, c) => a - c);
      if (!s.walls.length) delete v.steps;
      commit();
    };
    b.onmouseenter = () => { hotWall = i; rebuildOverlay(); }; b.onmouseleave = () => { hotWall = null; rebuildOverlay(); };
  });
  box.querySelectorAll<HTMLInputElement>('[data-sf]').forEach((i) => {
    i.onchange = () => { const x = Number(i.value); if (!Number.isFinite(x) || !v.steps) return; v.steps[i.dataset.sf as 'tread' | 'rise'] = Math.max(0.05, x); commit(); };
  });
  if ($('v-edge')) $('v-edge').onclick = () => { v.roof.edge = ((v.roof.edge ?? 0) + 1) % v.poly.length; commit(); };
  $('v-cut').onclick = () => {
    const n = Number(($('v-cutn') as HTMLInputElement).value) || 1, before = v.poly.length;
    v.poly = selVertex != null ? chamferAt(v.poly, selVertex, n) : chamferAll(v.poly, n);
    if (v.poly.length === before) toast('The edges are too short to cut that far', true);
    selVertex = null; commit();
  };
  $('v-dup').onclick = duplicate; $('v-del').onclick = remove;
  if ($('v-group')) $('v-group').onclick = (e) => { e.preventDefault(); sel = withGroup(v.id); selVertex = null; rebuildOverlay(); renderUI(); };
  wireStone([v]);
}

// ---- stonework: courses (a moulding swept round the walls) and piers (pilasters, buttresses) ----
const COURSES: [string, string][] = [['plinth', 'Plinth'], ['band', 'Band'], ['sill', 'Sill'], ['cornice', 'Cornice'], ['modillion', 'Brackets']];
const opt = (v: string, cur: string, label = v) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(label)}</option>`;
const sn = (label: string, f: string, val: number, stepBy: number, unit: string, tip: string) => fld(label, `<input type="number" data-f="${f}" value="${+val.toFixed(3)}" step="${stepBy}">`, unit, tip);
/** A moulding's cross-section as a small picture: the wall at the left, the shape standing out to the right. */
function thumb(profile: string, size = 30): string {
  // each way to its own scale, but never stretched past about 2:1, so a tall plinth still reads as tall
  const pts = profileOf(doc, profile).pts, out = Math.max(0.05, ...pts.map((p) => p[0])), up = Math.max(0.05, ...pts.map((p) => p[1])), ex = Math.max(out, up / 2.2), ey = Math.max(up, out / 2.2);
  return `<svg class="thumb" width="${size}" height="${size}" viewBox="0 0 1 1"><rect width="0.14" height="1" fill="#d6cbb9"/><polygon points="${pts.map((p) => `${0.14 + (p[0] / ex) * 0.76},${0.92 - (p[1] / ey) * 0.84}`).join(' ')}" fill="#c9b99a" stroke="#4a5a7a" stroke-width="0.045" stroke-linejoin="round"/></svg>`;
}
/** Where these volumes' stonework is kept: each one's style, or the volume itself; each place once. */
const stoneHomes = (vs: Volume[]): Stone[] => [...new Set(vs.map((v) => stoneOf(v, doc)))];
const wearers = (style: string) => doc.volumes.filter((v) => v.style === style);
const copyStone = (s: Stone): Stone => JSON.parse(JSON.stringify({ courses: s.courses ?? [], piers: s.piers ?? [] }));
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
/** A volume's walls named by the way each faces (N, E, a second north wall N2). */
function wallNames(v: Volume): string[] {
  const w = wound(v.poly), seen = new Map<string, number>();
  return w.map((p, i) => { const n = w[(i + 1) % w.length], c = COMPASS[((Math.round(Math.atan2(n[1] - p[1], n[0] - p[0]) / (Math.PI / 4)) % 8) + 8) % 8], k = (seen.get(c) ?? 0) + 1; seen.set(c, k); return k > 1 ? `${c}${k}` : c; });
}
/** Each feature kind's numbers in its card: key, label, step, unit, tip. */
const FEATURE_FIELDS: Record<FeatureKind, [string, string, number, string, string][]> = {
  tower: [['width', 'Across', 0.1, 'm', 'Across its flats'], ['out', 'Out', 0.1, 'm', 'How far it stands out: its centre from the corner, or its face from the wall'], ['from', 'Starts at', 0.25, 'm', 'Above the volume\'s base; from 2.4 m up it is corbelled out of the wall (a turret), lower it stands on the ground'], ['rise', 'Above walls', 0.25, 'm', 'How far its walls stand above the volume\'s wall top'], ['spire', 'Spire pitch', 1, '°', 'Of its spire; 0 for a flat top'], ['stage', 'Belfry', 0.1, 'm', 'A square tower carries an octagonal belfry this tall, under the spire; 0 for none'], ['along', 'Along', 0.05, '', 'On a wall: where along it, 0 one end to 1 the other']],
  chimneys: [['count', 'Each line', 1, '', 'How many along each ridge or eave wall'], ['width', 'Width', 0.1, 'm', 'Along the roof line'], ['depth', 'Depth', 0.1, 'm', 'Across it'], ['rise', 'Above roof', 0.1, 'm', 'How far the stack stands above the roof where it comes out'], ['back', 'Set back', 0.1, 'm', 'On a slope: how far in from the wall']],
  crossGable: [['count', 'On each wall', 1, '', 'How many, evenly along each wall'], ['width', 'Width', 0.1, 'm', 'Across its gable'], ['out', 'Out', 0.1, 'm', '0: a gable rising from the wall top; above 0 a pavilion standing this far out from the ground up'], ['pitch', 'Pitch', 1, '°', 'Of its roof; kept under the main ridge']],
  raise: [['at', 'Middle at', 0.05, '', 'Where along the ridge, 0 one end to 1 the other'], ['width', 'Length', 0.1, 'm', 'How long the raised stretch is'], ['by', 'Raised by', 0.1, 'm', 'How far its walls and ridge stand above the rest']],
  porch: [['at', 'Along', 0.05, '', 'Where along the wall, 0 one end to 1 the other'], ['width', 'Width', 0.1, 'm', 'Across its front'], ['depth', 'Depth', 0.1, 'm', 'How far it reaches out'], ['height', 'Height', 0.1, 'm', 'From the landing to the beam\'s top'], ['landing', 'Landing', 0.05, 'm', 'How tall its landing is (steps down its front)'], ['pitch', 'Pitch', 1, '°', 'Of its pediment roof']],
};
const FEATURE_ADD: [string, string, string][] = [['tower', 'Tower', 'A tower against a wall, with a belfry and a spire'], ['turret', 'Turrets', 'Turrets corbelled out of the corners under steep spires'], ['chimneys', 'Chimneys', 'Chimney stacks along the ridge, at the gables or on a slope'], ['crossGable', 'Cross gable', 'A gable across the roof, over a pavilion standing out of the wall'], ['raise', 'Raised ridge', 'A stretch of the volume raised, so the roofline steps'], ['porch', 'Porch', 'An entrance porch on columns, with a landing, steps and a door']];
/** The silhouette section: the volume's towers, chimneys, cross gables, raised ridge and porch (features.ts), a card each. */
function featuresHTML(v: Volume): string {
  const fs = v.features ?? [], ws = wallNames(v);
  const card = (f: Feature) => {
    // a kind this editor doesn't know, or one missing a number, isn't drawn: its card says so and can only remove it
    if (!FEATURE_FIELDS[f.kind] || !valid(f)) return `<div class="stone feature hid" data-f="${esc(String(f.id))}">
      <div class="hd"><span title="Not drawn: ${FEATURE_FIELDS[f.kind] ? 'a number it needs is missing' : 'a kind this editor does not know'}">${esc(String(f.name ?? f.kind))} (not drawn)</span><button class="btn icon quiet" data-act="del" title="Remove">✕</button></div></div>`;
    const val = (k: string) => (f as unknown as Record<string, number | undefined>)[k];
    const nums = FEATURE_FIELDS[f.kind].filter(([k]) => !(f.kind === 'tower' && ((k === 'along' && f.at !== 'wall') || (k === 'stage' && f.shape !== 'square'))) && !(f.kind === 'chimneys' && k === 'back' && f.place !== 'slope'));
    const choice = f.kind === 'tower' ? `${fld('On', `<select data-fc="at">${opt('wall', f.at, 'a wall')}${opt('corner', f.at, 'corners')}</select>`)}${fld('Shape', `<select data-fc="shape">${opt('square', f.shape)}${opt('octagon', f.shape)}${opt('round', f.shape)}</select>`)}`
      : f.kind === 'chimneys' ? fld('Where', `<select data-fc="place">${opt('ridge', f.place, 'along the ridge')}${opt('gables', f.place, 'at the gables')}${opt('slope', f.place, 'on a slope')}</select>`)
      : f.kind === 'porch' ? fld('Wall', `<select data-fc="wall">${ws.map((n, i) => opt(String(i), String(f.wall), n)).join('')}</select>`) : '';
    const sel = f.kind === 'tower' && f.at === 'corner' ? { list: f.corners, all: 'corners', names: wound(v.poly).map((_, i) => `${ws[(i - 1 + ws.length) % ws.length]}/${ws[i]}`) } : f.kind === 'porch' || f.kind === 'raise' ? null : { list: (f as { walls?: number[] }).walls, all: 'walls', names: ws };
    const chips = sel ? `<div class="walls" title="Where it stands. Point at a wall to see it."><span>${sel.all === 'corners' ? 'Corners' : 'Walls'}</span><button data-fw="all" class="${sel.list ? '' : 'on'}">All</button>${sel.names.map((n, i) => `<button data-fw="${i}" class="${sel.list?.includes(i) ? 'on' : ''}">${n}</button>`).join('')}</div>` : '';
    return `<div class="stone feature ${f.hidden ? 'hid' : ''}" data-f="${f.id}">
      <div class="hd"><input data-ff="name" value="${esc(f.name)}" title="Its name">${eye(f)}<button class="btn icon quiet" data-act="del" title="Remove">✕</button></div>
      <div class="fields">${choice}${nums.map(([k, label, st, unit, tip]) => fld(label, `<input type="number" data-fn="${k}" value="${+(val(k) ?? (k === 'pitch' ? v.roof.pitch : k === 'along' ? 0.5 : k === 'back' ? 1 : 0)).toFixed(2)}" step="${st}">`, unit, tip)).join('')}</div>
      ${f.kind === 'tower' ? `<label class="chk" title="A narrow window on its outward faces, a row per storey, like the volume's own"><input type="checkbox" data-fwin ${f.windows === false ? '' : 'checked'}> Windows</label>` : ''}${chips}</div>`;
  };
  return `<div class="sec roofsec silsec"><h4>Silhouette</h4>
    <p class="meta">Towers, turrets, chimneys, cross gables, a raised ridge and a porch, laid out from this volume's walls and roof, so they follow it as it changes.</p>
    ${fs.map(card).join('')}
    <div class="row wrap">${FEATURE_ADD.filter(([k]) => k !== 'porch' || !fs.some((f) => f.kind === 'porch')).map(([k, label, tip]) => `<button class="btn" data-fadd="${k}" title="${tip}">${label}</button>`).join('')}</div></div>`;
}
/** The silhouette section's buttons and fields. */
function wireFeatures(v: Volume, box: HTMLElement) {
  box.querySelectorAll<HTMLElement>('[data-fadd]').forEach((b) => { b.onclick = () => { const k = b.dataset.fadd!; (v.features ??= []).push(k === 'turret' ? newTurret(v, doc.cell) : newFeature(v, k as FeatureKind, doc.cell)); commit(); }; });
  box.querySelectorAll<HTMLElement>('.feature').forEach((row) => {
    const fs = v.features ?? [], f = fs.find((x) => x.id === row.dataset.f);
    if (!f) return;
    const rec = f as unknown as Record<string, unknown>;
    row.querySelectorAll<HTMLInputElement>('[data-ff="name"]').forEach((i) => { i.onchange = () => { f.name = i.value; commit(); }; });
    row.querySelectorAll<HTMLInputElement>('[data-fn]').forEach((i) => {
      i.onchange = () => {
        const k = i.dataset.fn!, x = Number(i.value);
        if (!Number.isFinite(x)) return;
        rec[k] = k === 'count' ? Math.max(1, Math.round(x)) : k === 'at' || k === 'along' ? Math.min(1, Math.max(0, x)) : k === 'spire' || k === 'pitch' ? Math.min(80, Math.max(0, x)) : k === 'from' || k === 'stage' || k === 'out' ? Math.max(0, x) : Math.max(0.1, x);
        commit();
      };
    });
    row.querySelectorAll<HTMLSelectElement>('[data-fc]').forEach((i) => { i.onchange = () => { const k = i.dataset.fc!; rec[k] = k === 'wall' ? Number(i.value) : i.value; commit(); }; });
    row.querySelectorAll<HTMLInputElement>('[data-fwin]').forEach((i) => { i.onchange = () => { if (i.checked) delete rec.windows; else rec.windows = false; commit(); }; });
    row.querySelectorAll<HTMLElement>('[data-fw]').forEach((b) => {
      const key = f.kind === 'tower' && f.at === 'corner' ? 'corners' : 'walls', n = v.poly.length;
      b.onclick = () => {
        const k = b.dataset.fw!, cur = rec[key] as number[] | undefined;
        if (k === 'all') delete rec[key];
        else { const i = Number(k), next = !cur ? [i] : cur.includes(i) ? cur.filter((o) => o !== i) : [...cur, i].sort((a, c) => a - c); if (next.length === n) delete rec[key]; else rec[key] = next; }
        commit();
      };
      if (key === 'walls' && b.dataset.fw !== 'all') { b.onmouseenter = () => { hotWall = Number(b.dataset.fw); rebuildOverlay(); }; b.onmouseleave = () => { hotWall = null; rebuildOverlay(); }; }
    });
    row.querySelectorAll<HTMLElement>('[data-act]').forEach((b) => {
      b.onclick = () => { if (b.dataset.act === 'hide') { if (f.hidden) delete f.hidden; else f.hidden = true; } else if (b.dataset.act === 'del') v.features = fs.filter((x) => x !== f); if (!v.features?.length) delete v.features; commit(); };
    });
  });
}
/** Says an old 'paired' colonnade the plain way: two together, stops at the ends only. */
function plainCluster(c: NonNullable<Volume['colonnade']>) { if (!c.paired) return; if (c.cluster == null) { c.cluster = 2; c.spacing = 0; } delete c.paired; }
/**
 * The arches section: an open arcade (the volume hollow, its chosen walls opening in arches on piers) and gate
 * passages (arched ways straight through the volume), each a card. why: code/2026-12-15-building-arcades
 */
function archesHTML(v: Volume): string {
  const a = v.arcade, af = (label: string, k: string, val: number, stepBy: number, tip: string) => fld(label, `<input type="number" data-af="${k}" value="${+val.toFixed(3)}" step="${stepBy}">`, 'm', tip);
  const heads = (cur: string, flat: boolean) => ['round', 'pointed', 'low', ...(flat ? ['flat'] : [])].map((h) => opt(h, cur)).join('');
  const chk = (attr: string, k: string, on: boolean | undefined, label: string, tip: string) => `<label class="chk" title="${tip}"><input type="checkbox" ${attr}="${k}" ${on ? 'checked' : ''}> ${label}</label>`;
  const bays = a ? arcadeBays(v, doc).length : 0, cuts = passageCuts(v, doc), names = wallNames(v);
  return `<div class="sec arcsec" data-a="arcade"><h4>Arches</h4>
    ${v.colonnade ? '<p class="meta">A volume on columns takes no arches.</p>' : `<label class="chk" title="A cloister walk or loggia: the volume is hollow, its walls this thick, and the chosen walls open in arches on piers down to the ground. Walked through in the game: only the piers and the shut walls stand in the way"><input type="checkbox" id="v-arc" ${a ? 'checked' : ''}> Open arcade</label>
    ${a ? `<div class="fields">${af('About every', 'bay', a.bay, 0.1, 'About this far from one pier to the next along a wall')}${af('Piers', 'pier', a.pier, 0.05, 'How wide each pier between two arches is (the end ones are at least the wall\'s thickness)')}
      ${af('Walls', 'thick', a.thick, 0.05, 'How thick the walls are: the arches\' depth, and how far in the inner walls stand')}${af('Springs at', 'spring', a.spring, 0.1, 'How high above the base each arch springs; lowered when its crown would come within 0.2 m of the wall top')}
      ${fld('Head', `<select data-af="head">${heads(a.head, false)}</select>`, '', 'The shape of each arch')}<span></span></div>
      ${chk('data-af', 'hood', a.hood, 'Hood moulding', 'A moulding round each arch\'s head on the outside')}${chk('data-af', 'impost', a.impost, 'Imposts', 'A block on each pier where its arch springs')}${chk('data-af', 'keystone', a.keystone, 'Gilt keystone', 'A gilt keystone at each arch\'s crown')}
      ${wallChips(a, v)}<p class="meta">${bays ? `${bays} arch${bays > 1 ? 'es' : ''}.` : 'No arch fits: the walls are too short or too low.'} Its arcaded walls take no windows or doors; give a lean-to (shed) roof whose low edge is the arcaded wall.</p>` : ''}
    ${a ? '' : `${(v.passages ?? []).map((g) => `<div class="stone passage ${g.hidden ? 'hid' : ''}" data-g="${g.id}">
      <div class="hd">${glyph('door')}<input data-gf="name" value="${esc(g.name)}" title="This passage's name">${eye(g)}<button class="btn icon quiet" data-act="del" title="Remove">✕</button></div>
      ${g.hidden || cuts.some((c) => c.p === g) ? '' : '<p class="meta lost" style="color:#b3541e" title="A passage must stay 0.3 m clear of its wall\'s ends and 0.2 m under the wall top, and spring at least 0.8 m up">Left out: it does not fit the wall</p>'}
      <div class="fields">${fld('Enters by', `<select data-gf="wall">${names.map((n, i) => `<option value="${i}" ${i === g.wall ? 'selected' : ''}>${n} wall</option>`).join('')}</select>`, '', 'The wall it enters by; it runs straight through and out of the wall on the far side')}${fld('Head', `<select data-gf="head">${heads(g.head, true)}</select>`, '', 'The shape of its arch')}
        ${fld('Width', `<input type="number" data-gf="width" value="${g.width}" step="0.1">`, 'm', 'How wide the way is')}${fld('Height', `<input type="number" data-gf="height" value="${g.height}" step="0.1">`, 'm', 'From the ground to the crown')}
        ${fld('Moved along', `<input type="number" data-gf="shift" value="${g.shift ?? 0}" step="0.1">`, 'm', 'Moved this far along its wall from the middle')}<span></span>
        ${fld('Orders', `<input type="number" data-gf="orders" value="${g.orders ?? 0}" step="1" min="0" max="4">`, '', 'A grand entrance: rings of archivolt round its head on both faces, each on a jamb shaft with a gilt capital (0: none)')}${fld('Ribs every', `<input type="number" data-gf="ribs" value="${g.ribs ?? 0}" step="0.1" min="0">`, 'm', 'A rib under its vault about this often (0: none)')}</div>
      ${chk('data-gf', 'hood', g.hood, 'Hood moulding', 'A moulding round its head on both faces')}${chk('data-gf', 'impost', g.impost, 'Imposts', 'A block either side where the arch springs')}${chk('data-gf', 'keystone', g.keystone, 'Gilt keystone', 'A gilt keystone at its crown on both faces')}${chk('data-gf', 'lamps', g.lamps, 'Lamps', 'A warm lamp on each side wall between the ribs (needs ribs)')}
    </div>`).join('')}
    <div class="row"><button class="btn" id="v-addg" title="An arched way straight through the volume, walked through in the game">Add a gate passage</button></div>`}`}
  </div>`;
}
/** The columns section: whether the volume stands on columns, and how. */
function columnsHTML(v: Volume): string {
  const c = v.colonnade, cf = (label: string, k: string, val: number, stepBy: number, tip: string) => fld(label, `<input type="number" data-cf="${k}" value="${val}" step="${stepBy}">`, 'm', tip);
  return `<div class="sec colsec" data-k="columns"><h4>Columns</h4>
    <label class="chk" title="A porch or loggia: the walls are left open below a beam at the top, and columns stand along them. With a gable roof and a cornice the top reads as a pediment. A volume on columns has no windows or doors"><input type="checkbox" id="v-col" ${c ? 'checked' : ''}> Stands on columns</label>
    ${c ? `<div class="fields">${cf('About every', 'spacing', c.paired && c.cluster == null ? 0 : c.spacing, 0.1, 'From one stop to the next along a wall; 0 for stops at the ends of each wall only')}${cf('Across', 'width', c.width, 0.05, 'How thick each column is')}
      ${cf('Beam', 'beam', c.beam, 0.05, 'How deep the beam across their tops is')}${fld('Shape', `<select data-cf="round">${opt('round', c.round ? 'round' : 'square')}${opt('square', c.round ? 'round' : 'square')}</select>`)}
      ${fld('Together', `<input type="number" data-cl="cluster" value="${c.cluster ?? (c.paired ? 2 : 1)}" step="1" min="1" max="4">`, '', 'How many columns stand side by side at each stop: 2 for pairs. A wall too short for that keeps single columns')}${fld('Pedestal', `<input type="number" data-cp="pedestal" value="${c.pedestal ?? 0}" step="0.05" min="0">`, 'm', 'Each column stands on a square block this tall; 0 for none')}</div>
    <label class="chk" title="Each round column is crowned by a carved gilt capital of leaves and scrolls, in place of its plain ring and slab"><input type="checkbox" data-cb="capitals" ${c.capitals ? 'checked' : ''}> Carved gilt capitals</label>
    ${wallChips(c, v)}<p class="meta">None stand where another volume is, so a porch against a wall keeps its back clear.</p>` : ''}
  </div>`;
}
/** The openings section: a card per set of windows or doors. */
const WHY: Record<Lost['why'], string> = { fit: 'do not fit the wall', pier: 'stand across a pier', volume: 'face into another volume', overlap: 'overlap another opening' };
/** What to say of a set's openings that were left out, or '' when all of them stand. */
function lostNote(v: Volume, id: string): string {
  const lost: Lost[] = [];
  placedOpenings(v, doc, shell(v, doc.cell, doc.volumes, roofLift(v, doc)).walls, lost);
  const mine = lost.filter((l) => l.o.id === id); if (!mine.length) return '';
  const by = (Object.keys(WHY) as Lost['why'][]).map((w) => [mine.filter((l) => l.why === w).length, WHY[w]] as const).filter(([n]) => n);
  return `<p class="meta lost" style="color:#b3541e" title="An opening that cannot stand where its set puts it is left out. Move it with Shift, change its width or count, spread it in each bay between piers, or move the pier">${mine.length} left out: ${by.map(([n, t]) => `${n} ${t}`).join(', ')}</p>`;
}
function openingsHTML(v: Volume): string {
  const of = (label: string, k: string, val: number, stepBy: number, unit: string, tip: string) => fld(label, `<input type="number" data-of="${k}" value="${+val.toFixed(3)}" step="${stepBy}">`, unit, tip);
  return `<div class="sec"><h4>Windows and doors</h4>
    ${(v.openings ?? []).map((o) => `<div class="stone opening ${o.hidden ? 'hid' : ''}" data-o="${o.id}">
      <div class="hd">${glyph(o.kind === 'door' ? 'door' : `window-${o.head}`)}<input data-of="name" value="${esc(o.name)}" title="This set's name">${eye(o)}${copyBtn}<button class="btn icon quiet" data-act="del" title="Remove">✕</button></div>
      ${o.hidden ? '' : lostNote(v, o.id)}
      <div class="fields">${fld('Kind', `<select data-of="kind">${opt('window', o.kind)}${opt('door', o.kind)}</select>`, '', 'A window has a pane and a sill; a door has a leaf')}${fld('Head', `<select data-of="head">${opt('pointed', o.head)}${opt('low', o.head)}${opt('round', o.head)}${opt('flat', o.head)}</select>`, '', 'The shape of its top')}
        ${fld('Spread', `<select data-of="place">${opt('wall', o.place ?? 'wall', 'along each wall')}${opt('bays', o.place ?? 'wall', 'in each bay between piers')}</select>`, '', 'Evenly along the whole wall, or within each bay between the wall\'s pilasters and buttresses')}<span></span>
        ${of(o.place === 'bays' ? 'In each bay' : 'On each wall', 'count', o.count, 1, '', 'How many, evenly spread')}${of('Foot', 'sill', o.sill, 0.1, 'm', 'How far above the volume\'s base it starts')}
        ${of('Width', 'width', o.width, 0.1, 'm', 'Across the opening')}${of('Height', 'height', o.height, 0.1, 'm', 'From its foot to the top of its head')}
        ${of('Set back', 'depth', o.depth, 0.02, 'm', 'How deep the pane sits in the wall')}${of('Frame', 'frame', o.frame, 0.01, 'm', 'The width of the frame round the pane')}
        ${of('Mullions', 'mullions', o.mullions, 1, '', 'Upright bars dividing it')}${of('Transom at', 'transom', o.transom ?? 0, 0.1, 'm', 'A cross bar this far above its foot; 0 for none')}
        ${of('Rows', 'rows', o.rows ?? 1, 1, '', 'Repeated up the wall: a row on every storey')}${(o.rows ?? 1) > 1 ? of('Every', 'every', o.every ?? 3, 0.05, 'm', 'From one row to the next') : '<span></span>'}
        ${of('Moved along', 'shift', o.shift ?? 0, 0.1, 'm', 'The whole row moved this far along the wall, to line a door up with a porch')}${o.kind === 'window' ? of('Panel under', 'panel', o.panel ?? 0, 0.1, 'm', 'A gilt plaque this tall under each window, sunk into a block of stone that hangs from the sill; 0 for none') + of('Panel wider', 'panelWide', o.panelWide ?? 0, 0.1, 'm', 'How far the plaque reaches past the window on each side; the picture is twice as wide as tall') : '<span></span>'}</div>
      ${wallChips(o, v)}
      <label class="chk" title="A moulding standing out of the wall over the head, and a sill under a window. Where a course tops out at the window's foot, that course is the sill and the window adds none"><input type="checkbox" data-of="hood" ${o.hood ? 'checked' : ''}> Hood moulding and sill</label>
      <label class="chk" title="The hood moulding in two stepped orders, running on down both sides of the opening to its foot. Needs the hood moulding"><input type="checkbox" data-of="shafts" ${o.shafts ? 'checked' : ''}> Moulded surround</label>
      <label class="chk" title="A gilt keystone at the point of the arch. Needs the hood moulding"><input type="checkbox" data-of="keystone" ${o.keystone ? 'checked' : ''}> Gilt keystone</label>
      <label class="chk" title="Under a pointed or round head, each light gets its own arch in round bars, with a pointed almond between two lights. Needs at least one mullion"><input type="checkbox" data-of="tracery" ${o.tracery ? 'checked' : ''}> Tracery in the head</label>
      ${o.kind === 'window' ? `<label class="chk" title="A lit room set back behind the pane, seen through the glass in the coloured view"><input type="checkbox" data-of="room" ${o.room ? 'checked' : ''}> Lit room behind the glass</label>` : ''}</div>`).join('')}
    <div class="row"><button class="btn" data-addo="window" title="A row of windows on the walls">Add windows</button><button class="btn" data-addo="door" title="A door">Add a door</button>${pasteBtn(['openings'])}</div>
    <p class="meta">One that does not fit its wall, stands across a pilaster or buttress, overlaps another or faces into another volume is left out.</p>
  </div>`;
}
/** The stairs section: the walls the steps go down from, and their size. */
/** The Paint section: a paint for each part of the volume that has one to give; none is what the part is built with. */
function paintHTML(v: Volume): string {
  const flat = v.roof.kind === 'flat', has: Record<string, boolean> = { 'w:gable': !flat, 'r:roof': true, 'k:columns': !!v.colonnade, 'k:capitals': !!v.colonnade?.capitals, 'r:rake': !flat && !!v.roof.rake, 'r:cap': !flat && !!v.roof.cap, 'r:finial': !flat && !!v.roof.finial };
  const rows = PAINTABLE.filter(([k]) => has[k] ?? true).map(([k, label]) => fld(label, `<select data-paint="${k}">${opt('', v.paint?.[k] ?? '', 'as built')}${PAINTS.map((p) => opt(p, v.paint?.[k] ?? '')).join('')}</select>`, '', 'What this part is painted in; as built leaves it in its own material'));
  return `<div class="sec"><h4>Paint</h4><div class="fields">${rows.join('')}</div></div>`;
}
function stairsHTML(v: Volume): string {
  const s = v.steps, h = v.top - v.base, n = s ? Math.max(1, Math.round(h / Math.max(0.05, s.rise))) : 0;
  return `<div class="sec stairs" data-s="steps"><h4>Stairs</h4>
    <div class="walls" title="Steps lead down from this volume's top to its base on the walls picked here, and turn the corner between two of them. Point at one to see it."><span>Down from</span>${wallNames(v).map((nm, i) => `<button data-swall="${i}" class="${s?.walls.includes(i) ? 'on' : ''}">${nm}</button>`).join('')}</div>
    ${s ? `<div class="fields">${fld('Tread', `<input type="number" data-sf="tread" value="${s.tread}" step="0.02">`, 'm', 'How deep each step is')}${fld('Rise', `<input type="number" data-sf="rise" value="${s.rise}" step="0.01">`, 'm', 'About how high each step is; evened out over the height')}</div>
    <p class="meta">${n} steps of ${(h / n * 100).toFixed(1)} cm, reaching ${((n - 1) * s.tread).toFixed(2)} m out.</p>` : '<p class="meta">Pick a wall to put steps on it: for a landing or a porch floor.</p>'}
  </div>`;
}
/** The buttons that say which walls a course or pier set is on, named by the way each wall faces. */
function wallChips(x: { walls?: number[] }, v: Volume): string {
  const names = wallNames(v);
  return `<div class="walls" title="The walls it is on, by the way each faces (north is up in the Top view). Point at one to see it."><span>Walls</span><button data-wall="all" class="${x.walls ? '' : 'on'}">All</button>${names.map((n, i) => `<button data-wall="${i}" class="${x.walls?.includes(i) ? 'on' : ''}">${n}</button>`).join('')}</div>`;
}
/** A buttress's sections, one row each: where it ends (metres above the buttress's foot; the last runs to the top) and how far it stands out. */
function tiersHTML(p: Piers, v: Volume): string {
  const ts = pierTiers(p, pierTop(p, v) - v.base - p.from);
  return `<div class="fields tiers">${ts.map((t, k) => `${k < ts.length - 1
    ? fld(`Section ${k + 1} ends at`, `<input type="number" data-tier="${k}" data-tf="top" value="${+t.top.toFixed(2)}" step="0.1">`, 'm', 'Metres above the buttress\'s foot')
    : fld(`Section ${k + 1} ends at`, '<input value="the top" disabled>', '', 'The last section runs to where the buttress stops')}${fld('stands out', `<input type="number" data-tier="${k}" data-tf="depth" value="${+t.depth.toFixed(2)}" step="0.02">`, 'm', 'How far this section stands out from the wall')}`).join('')}</div>`;
}
// ---- copy and paste: one feature (a course, a pier set, dormers), a volume's whole stonework, or its roof ----
// kept in the browser's storage, so it carries to another building and another tab
type Shape = ReturnType<typeof profileOf>;
type Clip = { kind: 'course' | 'piers' | 'dormers' | 'stone' | 'roof' | 'openings'; name: string; data: unknown; profiles?: Record<string, Shape> };
const CLIP = 'building.clip';
function clip(): Clip | null { try { return JSON.parse(localStorage.getItem(CLIP) ?? 'null') as Clip | null; } catch { return null; } }
/** The shapes of the mouldings these courses use, as this building draws them. */
const shapesOf = (cs: Course[]): Record<string, Shape> => Object.fromEntries(cs.map((c) => [c.profile, profileOf(doc, c.profile)]));
function setClip(c: Clip) { localStorage.setItem(CLIP, JSON.stringify(c)); toast(`Copied ${c.name}. Paste it on any volume, in this building or another.`); renderInspect(); }
/** The name under which this building draws a copied moulding: its own name where the shape is the same here, else a copy kept in the building. */
function bringProfile(name: string, shape?: Shape): string {
  const same = (n: string) => JSON.stringify(profileOf(doc, n).pts) === JSON.stringify(shape?.pts);
  if (!shape || (profileNames(doc).includes(name) && same(name))) return name;
  let n = profileNames(doc).includes(name) ? `${name} (copied)` : name, k = 2;
  while (profileNames(doc).includes(n) && !same(n)) n = `${name} (copied ${k++})`;
  if (!profileNames(doc).includes(n)) (doc.profiles ??= {})[n] = JSON.parse(JSON.stringify(shape)) as Shape;
  return n;
}
/** A copied feature's walls, kept only where every volume it lands on has them. */
const fitWalls = <T extends { walls?: number[] }>(x: T, vs: Volume[]): T => { if (x.walls && Math.max(...x.walls) >= Math.min(...vs.map((v) => v.poly.length))) delete x.walls; return x; };
/** Paste what was copied onto these volumes; false when it is not something they take. */
function pasteClip(vs: Volume[]): boolean {
  const c = clip(); if (!c) return false;
  const fresh = <T>(x: unknown): T => JSON.parse(JSON.stringify(x)) as T, homes = stoneHomes(vs);
  const course = (o: Stone, x: Course) => (o.courses ??= []).push(fitWalls({ ...fresh<Course>(x), id: newCourse(o, 'band').id, profile: bringProfile(x.profile, c.profiles?.[x.profile]) }, vs));
  const piers = (o: Stone, x: Piers) => (o.piers ??= []).push(fitWalls({ ...fresh<Piers>(x), id: newPiers(o, x.kind).id }, vs));
  if (c.kind === 'course') for (const o of homes) course(o, c.data as Course);
  else if (c.kind === 'piers') for (const o of homes) piers(o, c.data as Piers);
  else if (c.kind === 'stone') for (const o of homes) { const s = c.data as Stone; for (const x of s.courses ?? []) course(o, x); for (const x of s.piers ?? []) piers(o, x); }
  else if (c.kind === 'dormers') for (const v of vs) { if (v.roof.kind !== 'flat') (v.roof.dormers ??= []).push(fitWalls({ ...fresh<Dormers>(c.data), id: newDormers(v).id }, [v])); }
  else if (c.kind === 'openings') for (const v of vs) (v.openings ??= []).push(fitWalls({ ...fresh<Openings>(c.data), id: newOpenings(v, 'window').id }, [v]));
  else if (c.kind === 'roof') for (const v of vs) { const r = fresh<Volume['roof']>(c.data); for (const d of r.dormers ?? []) fitWalls(d, [v]); v.roof = r; }
  commit();
  toast(`Pasted ${c.name}`);
  return true;
}
const copyBtn = '<button class="btn icon quiet" data-act="copy" title="Copy it, to paste on another volume or in another building">⧉</button>';
const pasteBtn = (kinds: Clip['kind'][]) => { const c = clip(); return c && kinds.includes(c.kind) ? `<button class="btn" data-paste="1" title="Paste what was copied">Paste ${esc(c.name)}</button>` : ''; };
const eye = (x: { hidden?: boolean }) => `<button class="btn icon quiet eye ${x.hidden ? 'off' : ''}" data-act="hide" title="${x.hidden ? 'Hidden: show it again' : 'Hide it (it stays in the list)'}"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M1.5 8Q8 1.5 14.5 8Q8 14.5 1.5 8Z"/><circle cx="8" cy="8" r="1.9" ${x.hidden ? '' : 'fill="currentColor"'}/>${x.hidden ? '<path d="M3 13L13 3"/>' : ''}</svg></button>`;
function stoneHTML(vs: Volume[]): string {
  const homes = stoneHomes(vs), home = homes.length === 1 ? homes[0] : null, styles = Object.keys(doc.styles ?? {});
  const worn = vs.every((v) => v.style === vs[0].style) ? (vs[0].style ?? '') : null;
  const courses = home?.courses ?? [], piers = home?.piers ?? [];
  const shared = worn ? wearers(worn).length : 0;
  return `<div class="sec"><h4>Stonework</h4>
    <div class="row"><label title="A style is a set of stonework with a name. Every volume wearing it changes together.">Style</label><select id="st-style" style="flex:1;width:auto">
      ${worn == null ? '<option selected disabled>(they differ)</option>' : ''}${opt('', worn ?? '-', vs.length > 1 ? 'Each its own' : 'Its own')}${styles.map((s) => opt(s, worn ?? '-')).join('')}<option value="+">Save as a new style…</option></select>
      ${worn ? '<button class="btn icon" id="st-rename" title="Rename this style">✎</button>' : ''}</div>
    ${worn ? `<p class="note">${ico('style', 18)}<span>${shared === 1 ? 'Only this volume wears' : `${shared} volumes wear`} “${esc(worn)}”. A change here changes ${shared === 1 ? 'the style' : 'them all'}.</span></p>` : ''}
    ${home ? '' : '<p class="meta">These volumes keep different stonework. Add to all of them below, or give them one style above.</p>'}
    ${courses.map((c) => `<div class="stone ${c.hidden ? 'hid' : ''}" data-c="${c.id}">
      <div class="hd"><button class="btn icon" data-act="edit" title="Shape this moulding">${thumb(c.profile)}</button><input data-f="name" value="${esc(c.name)}" title="This course's name">${eye(c)}${copyBtn}<button class="btn icon quiet" data-act="del" title="Remove">✕</button></div>
      <div class="fields">${fld('Moulding', `<select data-f="profile">${profileNames(doc).map((p) => opt(p, c.profile)).join('')}</select>`, '', 'The shape that runs round the walls')}
        ${fld('Measured', `<select data-f="from">${opt('base', c.from, 'up from base')}${opt('top', c.from, 'down from top')}</select>`)}
        ${sn('Sits at', 'at', c.at, 0.05, 'm', 'How far from the base (or below the wall top) it sits')}${sn('Size', 'scale', c.scale, 0.1, '×', '1 is the moulding as drawn')}
        ${sn('Rows', 'repeat', c.repeat ?? 1, 1, '', 'How many times it repeats up (or down) the wall: a band on every floor')}${(c.repeat ?? 1) > 1 ? sn('Every', 'every', c.every ?? 3, 0.05, 'm', 'From one row to the next') : ''}</div>
      ${vs.length === 1 ? wallChips(c, vs[0]) : ''}
      <label class="chk" title="Drawn as separate blocks in a row: brackets under a cornice, or dentils"><input type="checkbox" data-dash="on" ${c.dash ? 'checked' : ''}> In blocks</label>
      ${c.dash ? `<div class="fields">${fld('Block', `<input type="number" data-dash="width" value="${c.dash.width}" step="0.02">`, 'm', 'How long each block is along the wall')}${fld('One every', `<input type="number" data-dash="every" value="${c.dash.every}" step="0.05">`, 'm', 'From one block to the next; they are centred on each stretch of wall')}</div>` : ''}
      <label class="chk" title="Unticked, it stops either side of a window or door in its way, clear of the opening and its hood moulding"><input type="checkbox" data-f="cross" ${c.cross ? 'checked' : ''}> Runs across windows and doors</label>
      <label class="chk" title="Follow the pilasters and buttresses out and back, or run straight behind them"><input type="checkbox" data-f="wrap" ${c.wrap ? 'checked' : ''}> Wraps round pilasters and buttresses</label></div>`).join('')}
    ${piers.map((p) => `<div class="stone ${p.hidden ? 'hid' : ''}" data-p="${p.id}">
      <div class="hd">${ico(p.kind, 30, '<span class="thumb"></span>')}<input data-f="name" value="${esc(p.name)}" title="This set's name">${eye(p)}${copyBtn}<button class="btn icon quiet" data-act="del" title="Remove">✕</button></div>
      <div class="fields">${fld('Kind', `<select data-f="kind">${opt('pilaster', p.kind)}${opt('buttress', p.kind)}</select>`)}
        ${fld('Where', `<select data-f="place">${opt('corners', p.place)}${opt('spaced', p.place, 'along walls')}${opt('both', p.place)}</select>`, '', 'Where on each wall they stand')}
        ${p.place === 'spaced' ? '' : fld('At a corner', `<select data-f="corner">${opt('wrap', p.corner ?? 'wrap', 'wrapped round')}${opt('square', p.corner ?? 'wrap', 'on each wall')}${opt('diagonal', p.corner ?? 'wrap', 'on the diagonal')}</select>`, '', 'How they stand at a corner')}${p.place === 'spaced' ? '' : '<span></span>'}
        ${sn('Width', 'width', p.width, 0.05, 'm', 'Along the wall')}${sn('Stands out', 'depth', p.depth, 0.02, 'm', 'How far it stands out from the wall')}
        ${p.place === 'corners' ? '' : `${fld('Along a wall', `<select data-f="by">${opt('spacing', p.by ?? 'spacing', 'by spacing')}${opt('count', p.by ?? 'spacing', 'a set number')}</select>`)}${p.by === 'count' ? sn('How many', 'count', p.count ?? 1, 1, '', 'On each wall, evenly spread (1 is one in the middle)') : sn('Spacing', 'spacing', p.spacing, 0.1, 'm', 'About one every this many metres')}`}
        ${sn('Starts', 'from', p.from, 0.1, 'm', 'This far above the base')}${sn('Stops', 'to', p.to, 0.1, 'm', 'Where they end')}
        ${fld('Stops, measured', `<select data-f="toFrom">${opt('top', p.toFrom ?? 'top', 'below the top')}${opt('base', p.toFrom ?? 'top', 'above the base')}</select>`, '', 'How Stops is measured. Below the wall top, or a fixed height above the base (one storey, say)')}${sn('Pinnacle', 'pinnacle', p.pinnacle ?? 0, 0.1, 'm', 'A capped block with a finial standing on the cornice above each one, this tall above the wall top; 0 for none. Only on piers that reach the wall top')}
        ${p.kind !== 'buttress' ? '' : `${sn('Stages', 'steps', p.tiers?.length ?? p.steps ?? 2, 1, '', 'How many sections it rises in, each standing out less (1 to 4). Changing it sets the sections out afresh')}${sn('Cap slope', 'slope', p.slope ?? Math.min(0.45, p.depth * 0.8), 0.05, 'm', 'How far each stage\'s sloped top drops to its face')}`}</div>
      ${(p.pinnacle ?? 0) > 0 && vs.length === 1 && pierTop(p, vs[0]) < vs[0].top - 0.01 ? '<p class="meta">These stop short of the wall top, so they carry no pinnacle. Set Stops to 0 below the top.</p>' : ''}
      ${p.kind === 'buttress' && vs.length === 1 ? tiersHTML(p, vs[0]) : ''}
      ${p.kind === 'pilaster' ? `<label class="chk" title="A raised strip down each pilaster's face"><input type="checkbox" data-f="strip" ${p.strip ? 'checked' : ''}> Raised strip down its face</label>` : ''}
      ${p.kind === 'buttress' ? `<label class="chk" title="For a buttress that stops short of the roof: its top section ends in a slope like the others. Unticked it ends flat, to meet the eave"><input type="checkbox" data-f="topSlope" ${p.topSlope ? 'checked' : ''}> Top section ends in a slope</label>` : ''}
      ${vs.length === 1 ? wallChips(p, vs[0]) : ''}</div>`).join('')}
    <div class="row">${home && (courses.length || piers.length) ? '<button class="btn" id="st-copy" title="Copy all of this stonework, to paste on another volume or in another building">Copy all</button>' : ''}${pasteBtn(['course', 'piers', 'stone'])}</div>
    <div class="cap2">Add a course</div>
    <div class="tiles five">${COURSES.map(([k, l]) => `<button data-addc="${k}" title="A ${l.toLowerCase()} course round the walls">${ico(k, 30, thumb(k, 26))}<span>${l}</span></button>`).join('')}</div>
    <div class="cap2">Add piers</div>
    <div class="tiles two"><button data-addp="pilaster" title="Flat pillars standing a little out of the wall">${ico('pilaster', 30)}<span>Pilasters</span></button><button data-addp="buttress" title="Deep stepped supports">${ico('buttress', 30)}<span>Buttresses</span></button></div>
  </div>`;
}
/** The stonework panel's controls, acting on these volumes: the add buttons on each one's stonework, the rest on the one set they share. */
function wireStone(vs: Volume[]) {
  const box = $('inspect'), homes = stoneHomes(vs), home = homes.length === 1 ? homes[0] : null;
  box.querySelectorAll<HTMLElement>('[data-addc]').forEach((b) => { b.onclick = () => { for (const o of homes) (o.courses ??= []).push(newCourse(o, b.dataset.addc!)); commit(); }; });
  box.querySelectorAll<HTMLElement>('[data-addp]').forEach((b) => { b.onclick = () => { for (const o of homes) (o.piers ??= []).push(newPiers(o, b.dataset.addp as Piers['kind'])); commit(); }; });
  if ($('st-copy') && home) $('st-copy').onclick = () => setClip({ kind: 'stone', name: `${vs[0].style ?? vs[0].name}'s stonework`, data: copyStone(home), profiles: shapesOf(home.courses ?? []) });
  box.querySelectorAll<HTMLElement>('[data-paste]').forEach((b) => { b.onclick = () => void pasteClip(vs); });
  const pick = $<HTMLSelectElement>('st-style');
  pick.onchange = () => {
    const to = pick.value;
    if (to === '+') {
      const n = prompt('A name for the style (other volumes can then wear it):', vs[0].style ? `${vs[0].style} 2` : vs[0].name)?.trim();
      if (!n) { renderInspect(); return; }
      if (doc.styles?.[n]) { toast(`There is already a style called ${n}`, true); renderInspect(); return; }
      (doc.styles ??= {})[n] = copyStone(stoneOf(vs[0], doc));
      for (const o of vs) { o.style = n; delete o.courses; delete o.piers; }
    } else if (to) for (const o of vs) { o.style = to; delete o.courses; delete o.piers; }
    // back to its own: each keeps a copy of what it wore
    else for (const o of vs) { if (!o.style) continue; Object.assign(o, copyStone(stoneOf(o, doc))); delete o.style; }
    commit();
  };
  if ($('st-rename')) $('st-rename').onclick = () => {
    const old = vs[0].style!, n = prompt('Rename the style:', old)?.trim();
    if (!n || n === old) return;
    if (doc.styles?.[n]) { toast(`There is already a style called ${n}`, true); return; }
    doc.styles![n] = doc.styles![old]; delete doc.styles![old];
    for (const o of wearers(old)) o.style = n;
    commit();
  };
  if (!home) return;
  box.querySelectorAll<HTMLElement>('.stone:not(.dormer):not(.opening)').forEach((row) => {
    const ref: StoneRef = { vol: vs[0].id, key: row.dataset.c ? `c:${row.dataset.c}` : `p:${row.dataset.p}` };
    row.onmouseenter = () => setHover(ref); row.onmouseleave = () => setHover(null);
    if (focusStone?.vol === ref.vol && focusStone.key === ref.key) row.classList.add('focus');
    const list = ((row.dataset.c ? home.courses : home.piers) ?? []) as { id: string }[], item = list.find((x) => x.id === (row.dataset.c ?? row.dataset.p)) as unknown as Record<string, unknown>;
    if (!item) return;
    row.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-f]').forEach((i) => {
      i.onchange = () => {
        const f = i.dataset.f!;
        if (i instanceof HTMLInputElement && i.type === 'checkbox') item[f] = i.checked;
        else if (i instanceof HTMLInputElement && i.type === 'number') { const x = Number(i.value); if (!Number.isFinite(x)) return; item[f] = f === 'scale' ? Math.max(0.1, x) : f === 'repeat' ? Math.max(1, Math.round(x)) : f === 'steps' ? Math.max(1, Math.min(4, Math.round(x))) : f === 'taper' ? Math.max(0.1, Math.min(1, x)) : f === 'count' ? Math.max(0, Math.round(x)) : Math.max(0, x); }
        else if (f === 'toFrom' && i.value !== (item.toFrom ?? 'top')) {
          // the same height, measured the other way
          const wall = vs[0].top - vs[0].base; item.to = Math.max(0, +(wall - (item.to as number)).toFixed(2)); item.toFrom = i.value;
        }
        else item[f] = i.value;
        // a new count of sections sets them out afresh
        if (f === 'steps') delete item.tiers;
        commit();
      };
    });
    row.querySelectorAll<HTMLInputElement>('[data-dash]').forEach((i) => {
      i.onchange = () => {
        const c = item as unknown as Course, k = i.dataset.dash!;
        if (k === 'on') { if (i.checked) c.dash = { width: 0.18, every: 0.6 }; else delete c.dash; }
        else { const x = Number(i.value); if (!Number.isFinite(x) || !c.dash) return; c.dash[k as 'width' | 'every'] = Math.max(0.02, x); }
        commit();
      };
    });
    row.querySelectorAll<HTMLInputElement>('[data-tier]').forEach((i) => {
      i.onchange = () => {
        const x = Number(i.value); if (!Number.isFinite(x)) return;
        // the sections as they stand become the buttress's own, with this one number changed
        const p = item as unknown as Piers, ts = pierTiers(p, pierTop(p, vs[0]) - vs[0].base - p.from), k = Number(i.dataset.tier);
        ts[k] = { ...ts[k], [i.dataset.tf as 'top' | 'depth']: Math.max(0.02, x) };
        p.tiers = ts; if (k === 0 && i.dataset.tf === 'depth') p.depth = ts[0].depth;
        commit();
      };
    });
    row.querySelectorAll<HTMLElement>('[data-wall]').forEach((b) => {
      const k = b.dataset.wall!, n = vs[0].poly.length;
      b.onclick = () => {
        hotWall = null;
        if (k === 'all') delete item.walls;
        else {
          // from "all", a click on one wall means that wall alone; after that each click adds or takes one
          const cur = item.walls as number[] | undefined, i = Number(k), next = !cur ? [i] : cur.includes(i) ? cur.filter((o) => o !== i) : [...cur, i].sort((a, c) => a - c);
          if (next.length === n) delete item.walls; else item.walls = next;
        }
        commit();
      };
      if (k !== 'all') { b.onmouseenter = () => { hotWall = Number(k); rebuildOverlay(); }; b.onmouseleave = () => { hotWall = null; rebuildOverlay(); }; }
    });
    row.querySelectorAll<HTMLElement>('[data-act]').forEach((b) => {
      b.onclick = () => {
        if (b.dataset.act === 'del') { list.splice(list.indexOf(item as { id: string }), 1); commit(); }
        else if (b.dataset.act === 'copy') setClip(row.dataset.c ? { kind: 'course', name: String(item.name), data: item, profiles: shapesOf([item as unknown as Course]) } : { kind: 'piers', name: String(item.name), data: item });
        else if (b.dataset.act === 'hide') { if (item.hidden) delete item.hidden; else item.hidden = true; commit(); }
        else openProfile(item as unknown as Course);
      };
    });
  });
}

// ---- the moulding editor: a profile's points, dragged on a small drawing ----
const profBox = document.createElement('div');
profBox.id = 'profed'; profBox.className = 'panel'; document.body.append(profBox);
/** drag: the point being dragged; edge: the stretch (point i to the next) being dragged; start: where the dragged points were when it began */
let prof: { name: string; course: Course | null; extent: number; drag: number | null; edge?: number | null; from?: Pt; start?: Pt[] } | null = null;
const PW = 300, PAD = 28;
const extentOf = (pts: Pt[]) => Math.max(0.5, ...pts.map((p) => p[0] * 1.35), ...pts.map((p) => p[1] * 1.15));
function openProfile(c: Course) {
  prof = { name: c.profile, course: c, extent: extentOf(profileOf(doc, c.profile).pts), drag: null };
  renderProfile();
}
const cm = (m: number) => `${Math.round(m * 100)} cm`;
function renderProfile() {
  if (!prof) { profBox.style.display = 'none'; return; }
  const pts = profileOf(doc, prof.name).pts, k = (PW - 2 * PAD) / prof.extent, X = (o: number) => PAD + o * k, Y = (u: number) => PW - PAD - u * k;
  const lines: string[] = [];
  for (let g = 0; g <= prof.extent + 1e-6; g += 0.1) lines.push(`<line x1="${X(g)}" y1="${Y(0)}" x2="${X(g)}" y2="${Y(prof.extent)}"/><line x1="${X(0)}" y1="${Y(g)}" x2="${X(prof.extent)}" y2="${Y(g)}"/>`);
  const mine = !!doc.profiles?.[prof.name], base = !!(library()[prof.name] ?? PRESETS[prof.name]);
  const origin = mine ? (base ? ['warn', 'changed in this building'] : ['', 'this building only']) : library()[prof.name] ? ['ok', 'shared library'] : ['', 'built in'];
  const users = doc.volumes.reduce((s, v) => s + (stoneOf(v, doc).courses ?? []).filter((c) => c.profile === prof!.name).length, 0);
  const d = prof.drag != null ? pts[prof.drag] : null;
  profBox.style.display = 'block';
  profBox.innerHTML = `<div class="hd">${ico('shape', 24)}<b>${esc(prof.name)}</b><span class="chip ${origin[0]}">${origin[1]}</span><span style="flex:1"></span><button class="btn icon quiet" id="pf-x" title="Close">✕</button></div>
    <div class="strip">${profileNames(doc).map((p) => `<button data-pick="${esc(p)}" class="${p === prof!.name ? 'on' : ''}" title="${esc(p)}">${thumb(p, 34)}<span>${esc(p)}</span></button>`).join('')}</div>
    <svg id="pf-svg" width="${PW}" height="${PW}">
      <g stroke="#e9e1d4" stroke-width="1">${lines.join('')}</g>
      <rect x="0" y="0" width="${X(0)}" height="${PW}" fill="#d6cbb9"/><text x="14" y="${PW / 2}" font-size="10" fill="#7a6f62" text-anchor="middle" transform="rotate(-90 14 ${PW / 2})">WALL</text>
      <polygon points="${pts.map((p) => `${X(p[0])},${Y(p[1])}`).join(' ')}" fill="#c9b99a" stroke="#4a5a7a" stroke-width="2" stroke-linejoin="round"/>
      ${pts.slice(0, -1).map((p, i) => `<line data-e="${i}" x1="${X(p[0])}" y1="${Y(p[1])}" x2="${X(pts[i + 1][0])}" y2="${Y(pts[i + 1][1])}" stroke="${prof!.edge === i ? '#ff8a3d' : 'transparent'}" stroke-width="${prof!.edge === i ? 4 : 12}" stroke-linecap="round" style="cursor:move"/>`).join('')}
      ${pts.map((p, i) => `<circle data-i="${i}" cx="${X(p[0])}" cy="${Y(p[1])}" r="6" fill="${prof!.drag === i ? '#fff' : '#ff8a3d'}" stroke="#4a5a7a" stroke-width="1.5" style="cursor:grab"/>`).join('')}
      ${d ? `<text x="${Math.min(PW - 70, X(d[0]) + 10)}" y="${Math.max(12, Y(d[1]) - 10)}" font-size="11" font-weight="600" fill="#2f2a25">${cm(d[0])} out, ${cm(d[1])} up</text>` : ''}
    </svg>
    <div class="dims"><span>Stands out <b>${cm(Math.max(...pts.map((p) => p[0])))}</b></span><span>Tall <b>${cm(Math.max(...pts.map((p) => p[1])))}</b></span><span>Used by <b>${users}</b> course${users === 1 ? '' : 's'} here</span></div>
    <p class="meta">10 cm grid. Drag a point, or an edge to move both its points · hold Shift to keep the drag straight · double-click the outline to add a point · right-click a point to remove it.</p>
    <div class="foot"><button class="btn" id="pf-new" title="A copy under a new name, used by this course only">Duplicate…</button>
      ${mine || !base ? `<button class="btn" id="pf-lib" title="Keep this shape in the library every building shares, under this name">${ico('style', 16)} Save to library</button>` : ''}
      ${mine && base ? '<button class="btn" id="pf-reset" title="Drop this building\'s changes and follow the shared shape again">Reset</button>' : ''}</div>`;
  const svg = profBox.querySelector<SVGSVGElement>('#pf-svg')!;
  const here = (e: MouseEvent): Pt => { const r = svg.getBoundingClientRect(); return [Math.max(0, Math.round(((e.clientX - r.left - PAD) / k) * 100) / 100), Math.max(0, Math.round(((PW - PAD - (e.clientY - r.top)) / k) * 100) / 100)]; };
  /** The building's own copy of the profile, made the first time it is changed. */
  const own = () => ((doc.profiles ??= {})[prof!.name] ??= { pts: pts.map((p): Pt => [p[0], p[1]]) }).pts;
  svg.onpointerdown = (e) => {
    const t = (e.target as SVGElement).dataset;
    if (e.button !== 0 || (t?.i == null && t?.e == null)) return;
    if (t.i != null) { prof!.drag = Number(t.i); prof!.start = [[pts[prof!.drag][0], pts[prof!.drag][1]]]; }
    else { const k = Number(t.e); prof!.edge = k; prof!.start = [[pts[k][0], pts[k][1]], [pts[k + 1][0], pts[k + 1][1]]]; }
    prof!.from = here(e); svg.setPointerCapture(e.pointerId);
  };
  svg.onpointermove = (e) => {
    if (!prof || (prof.drag == null && prof.edge == null)) return;
    // how far the pointer has gone; with Shift only along the way it has gone furthest
    const h = here(e), d: Pt = [h[0] - prof.from![0], h[1] - prof.from![1]];
    if (e.shiftKey) { if (Math.abs(d[0]) >= Math.abs(d[1])) d[1] = 0; else d[0] = 0; }
    const moved = (p: Pt): Pt => [Math.max(0, Math.round((p[0] + d[0]) * 100) / 100), Math.max(0, Math.round((p[1] + d[1]) * 100) / 100)];
    const o = own(), k = prof.drag ?? prof.edge!;
    prof.start!.forEach((p, j) => { o[k + j] = moved(p); });
    rebuild(); renderProfile();
  };
  svg.onpointerup = () => { if (!prof || (prof.drag == null && prof.edge == null)) return; prof.drag = prof.edge = null; commit(); renderProfile(); };
  svg.oncontextmenu = (e) => {
    e.preventDefault();
    const i = (e.target as SVGElement).dataset?.i;
    if (i != null && pts.length > 3) { own().splice(Number(i), 1); commit(); renderProfile(); }
  };
  svg.ondblclick = (e) => {
    if ((e.target as SVGElement).dataset?.i != null) return;
    // the new point goes into the outline's nearest stretch
    const p = here(e), o = own();
    let best = 0, bd = Infinity;
    for (let i = 0; i + 1 < o.length; i++) {
      const a = o[i], b = o[i + 1], l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1e-9, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2));
      const dist = Math.hypot(p[0] - a[0] - (b[0] - a[0]) * t, p[1] - a[1] - (b[1] - a[1]) * t);
      if (dist < bd) { bd = dist; best = i; }
    }
    o.splice(best + 1, 0, p); commit(); renderProfile();
  };
  $('pf-x').onclick = () => { prof = null; renderProfile(); };
  // another moulding from the strip: this course takes it, and it is the one being shaped
  profBox.querySelectorAll<HTMLElement>('[data-pick]').forEach((b) => {
    b.onclick = () => {
      const to = b.dataset.pick!;
      if (prof!.course) prof!.course.profile = to;
      prof!.name = to; prof!.extent = extentOf(profileOf(doc, to).pts); commit(); renderProfile();
    };
  });
  $('pf-new').onclick = () => {
    let free = `${prof!.name} 2`, i = 3;
    while (profileNames(doc).includes(free)) free = `${prof!.name} ${i++}`;
    const n = prompt('A name for the new moulding:', free)?.trim();
    if (!n) return;
    if (profileNames(doc).includes(n)) { toast(`There is already a moulding called ${n}`, true); return; }
    (doc.profiles ??= {})[n] = { pts: pts.map((p): Pt => [p[0], p[1]]) };
    if (prof!.course) prof!.course.profile = n;
    prof!.name = n; commit(); renderProfile();
  };
  if ($('pf-lib')) $('pf-lib').onclick = async () => {
    const n = prof!.name, r = await call('building-mouldings', { profile_name: n, profile: { pts } });
    if (!r) return;
    // the building follows the shared shape from here on
    setLibrary(r.profiles); if (doc.profiles) delete doc.profiles[n];
    commit(); renderProfile(); toast(`“${n}” is in the library: every building can use it`);
  };
  if ($('pf-reset')) $('pf-reset').onclick = () => { delete doc.profiles![prof!.name]; commit(); renderProfile(); };
}

function renderLists() {
  const row = (v: Volume, inGroup: boolean) => `<div class="item vrow ${sel.includes(v.id) ? 'pin' : ''}" data-id="${v.id}" style="${inGroup ? 'margin-left:16px' : ''}">${ico(`roof-${v.roof.kind}`, 22)}<b>${esc(v.name)}</b><span class="meta">${v.base ? `${v.base}–` : ''}${v.top} m</span>${v.style ? `<span class="chip" title="Wears this stonework style">${esc(v.style)}</span>` : ''}</div>`;
  // loose volumes in their order, each group as a headed block where its first volume stands
  const seen = new Set<string>();
  const rows = doc.volumes.map((v) => {
    if (!v.group) return row(v, false);
    if (seen.has(v.group)) return '';
    seen.add(v.group);
    const mates = doc.volumes.filter((o) => o.group === v.group);
    return `<div class="item vrow ${mates.every((m) => sel.includes(m.id)) ? 'pin' : ''}" data-group="${esc(v.group)}">${ico('group', 22, '▾')}<b>${esc(v.group)}</b><span class="meta">group of ${mates.length}</span></div>${mates.map((m) => row(m, true)).join('')}`;
  });
  $('lists').innerHTML = `<h3 class="vhead" title="Fold or open the list"><span class="tw"></span>Volumes (${doc.volumes.length})</h3><div class="item vrow world ${sel.length ? '' : 'pin'}" data-world="1" title="The building itself: its notes and concept picture (the panel when no volume is selected)">${ico('style', 22, '⌂')}<b>${esc(name)}</b><span class="meta">building</span></div>${rows.join('') || '<p class="meta">None yet. Press B and drag a rectangle on the floor.</p>'}`;
  $('lists').querySelector<HTMLElement>('.vhead')!.onclick = () => { const shut = !document.body.classList.contains('vols-shut'); document.body.classList.toggle('vols-shut', shut); localStorage.setItem('building.vols', shut ? 'shut' : 'open'); };
  $('lists').querySelectorAll<HTMLElement>('.item').forEach((el) => {
    el.onclick = (e) => {
      // a group's heading means the group; a volume's own row means that volume alone
      if (el.dataset.world) { sel = []; selVertex = null; rebuildOverlay(); renderUI(); return; }
      const ids = el.dataset.group != null ? doc.volumes.filter((v) => v.group === el.dataset.group).map((v) => v.id) : [el.dataset.id!];
      sel = e.shiftKey ? (ids.every((s) => sel.includes(s)) ? sel.filter((s) => !ids.includes(s)) : [...new Set([...sel, ...ids])]) : ids;
      selVertex = null; rebuildOverlay(); renderUI();
    };
  });
}
function renderConcept() {
  const c = $('bconcept');
  c.className = hasConcept ? conceptMode + (matching ? ' match' : '') : 'off';
}
document.body.classList.toggle('vols-shut', localStorage.getItem('building.vols') === 'shut');
function renderUI() { renderTop(); renderTools(); renderInspect(); renderLists(); renderHelp(); if (prof && prof.drag == null && prof.edge == null) renderProfile(); }

$('keys').innerHTML = `<h3 style="margin:0 0 8px">Building keys <span class="meta" style="font-weight:normal">(? or Esc to close)</span></h3><table>
  <tr><td>V B P</td><td>Select, box, outline</td></tr>
  <tr><td>N</td><td>Fold the right panel away, or bring it back</td></tr>
  <tr><td>Hover a handle</td><td>A label says what it is and what dragging it does</td></tr>
  <tr><td>Click a feature of the selected volume, or its card</td><td>Its own handles show in place of the volume's (a course, piers, windows, dormers, columns); Esc or a click on a wall brings the volume's back</td></tr>
  <tr><td>X</td><td>Textures on or off: painted stone, slate and timber with their relief</td></tr>
  <tr><td>U</td><td>Evening sun or plain daylight (coloured view)</td></tr>
  <tr><td>Drag (Select)</td><td>A volume: move · green block: a whole wall, in or out · orange dot: a corner · pale dot: a new corner · blue dot: the height · purple block: a course up or down (its smaller block: the gap between rows), or where piers stop</td></tr>
  <tr><td>Ctrl+G · Ctrl+Shift+G</td><td>Group the selected volumes, so a click on one selects them all · ungroup. Alt+click or double-click reaches one volume of a group</td></tr>
  <tr><td>Shift+click · Ctrl+A</td><td>Add a volume to the selection or take it out, then drag any to move them together · select all</td></tr>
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
  sun.position.copy(shadowAt).addScaledVector(SUN, (shadowR * 3) / SUN.length()); sun.target.position.copy(shadowAt);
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
// ?sel=<volume name> starts with that volume selected, and ?moulding=1 with its first course's moulding open
if (q.get('sel')) {
  const v = doc.volumes.find((o) => o.name === q.get('sel'));
  if (v) { sel = [v.id]; rebuildOverlay(); renderUI(); const c = stoneOf(v, doc).courses?.[0]; if (c && q.get('moulding')) openProfile(c); }
}
loop();
(window as unknown as { __building: unknown }).__building = {
  /** How many different materials with a normal map are drawn: 0 with textures off. */
  /** The sun, for looking at its shadow settings. */
  sun,
  surfaces: () => { const seen = new Set<THREE.Material>(); built.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.normalMap) seen.add(m); }); return seen.size; },
  /** Folding of the panel's cards and sections on or off (kept in localStorage). */
  fold: (on: boolean) => { if (on && localStorage.getItem('building.fold') === 'off') openCards.clear(); if (on) localStorage.removeItem('building.fold'); else localStorage.setItem('building.fold', 'off'); renderInspect(); },
  state: () => ({ name, tool, sel, volumes: doc.volumes.length, clay, textured, evening, ao, aligning, undo: undo.length, hover: hoverStone, focus: focusStone }), view, lookFrom, doc: () => doc,
  /** Where plan point (x, y) cells at height h (m) is on screen, and the selected volume's handles. */
  screen: (x: number, y: number, h = 0) => { const v = at([x, y], h).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; },
  handles: () => overlay.children.filter((o) => o.userData.h).map((o) => { const v = o.position.clone().project(cam); return { h: o.userData.h as Handle, s: [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight] }; }),
};
void surfacesReady().then(() => setTimeout(() => { (window as unknown as { __ready: boolean }).__ready = true; }, 600));

cv.addEventListener('pointerdown', () => handleTip(null));
// a press on a feature's card selects the feature, so its handles show in the view
$('inspect').addEventListener('pointerdown', (ev) => {
  const v = one(), card = (ev.target as HTMLElement).closest<HTMLElement>('.stone, .colsec, .arcsec'), k = card ? (['c', 'p', 'd', 'o', 'k', 'g', 'a'] as const).find((x) => card.dataset[x] != null) : undefined;
  if (!v || !card || !k) return;
  const key = `${k}:${card.dataset[k]}`;
  if (focusStone?.vol === v.id && focusStone.key === key) return;
  focusStone = { vol: v.id, key };
  $('inspect').querySelectorAll('.focus').forEach((e) => e.classList.remove('focus'));
  card.classList.add('focus');
  rebuildOverlay();
}, true);
cv.addEventListener('pointerleave', () => handleTip(null));
