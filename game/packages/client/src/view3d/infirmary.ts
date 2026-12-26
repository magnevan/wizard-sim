/**
 * The infirmary's fix, drawn (sim infirmary.ts): each frame the vines follow how many of their knots still stand
 * (setOvergrowth, so they draw back as you cut), the Life source in the middle of them comes up as they go (life-plant.ts), and the glyph lines
 * relight from the well outward. A vined line lights in its turn once the well is free (lineLit); a line
 * with no vines of its own (the fields, the tents' branches and leads) lights once a lit line meets it.
 */
import * as THREE from 'three';
import { infirmaryScenePrefix, campCall, knotHint, lineLit, wayOnHint, vineGroups, vineLevels, vineSceneId, infirmaryWell, MAX_SEATS, wellFree, type World } from '@wizard-sim/sim';
import { glyphIds, glyphPoints, setGlyphState } from '../world/kit-glyph';
import { tag } from '../census';
import { cloudify } from '../world/kit-ground';
import { yOf, type KitData } from '../world/kit-render';
import { overgrowthLevel, setOvergrowth } from '../world/overgrowth';
import { rng } from '../world/foliage';
import { BED_LOW, LifePlant, SIZE } from './life-plant';
import { simX, simY } from './scene-map';

/** s for a cut's vines to draw back, and a line to light. */
const CUT_FADE = 1.2, LIGHT_FADE = 1.6;
/** u: two lines meet where a point of one is this near a point of the other. */
const MEET = 0.6;

let lastWorld: World | null = null, lastIds = '';
const shown = new Map<string, number>();

/** Which glyph lines are lit: the vined ones by the sim, the rest spreading out along lines that meet. */
function litLines(w: World, ids: string[]): Set<string> {
  const vined = new Map(vineGroups(w.def).filter((g) => g !== 'well').map((g) => [vineSceneId(w.def, g), g] as const));
  const lit = new Set<string>();
  if (!wellFree(w)) return lit;
  for (const [id, g] of vined) if (ids.includes(id) && lineLit(w, g)) lit.add(id);
  const meets = (a: string, b: string) => {
    const pa = glyphPoints(a) ?? [], pb = glyphPoints(b) ?? [];
    return pa.some(([x, y]) => pb.some(([u, v]) => Math.hypot(x - u, y - v) < MEET));
  };
  for (let grew = true; grew;) {
    grew = false;
    for (const id of ids) if (!lit.has(id) && !vined.has(id) && [...lit].some((l) => meets(l, id))) { lit.add(id); grew = true; }
  }
  return lit;
}

/** Bring the infirmary's vines and lines up to the world (at once on a new world or scene, eased after). */
export function syncInfirmary(w: World): void {
  if (!w.inf) { lastWorld = null; return; }
  // in the one world only the infirmary's own lines are its to light and darken
  const prefix = infirmaryScenePrefix(w.def), ids = glyphIds().filter((id) => id.startsWith(prefix)), key = ids.join(',');
  const fresh = w !== lastWorld || key !== lastIds;
  if (fresh) { shown.clear(); lastWorld = w; lastIds = key; }
  const levels = vineLevels(w);
  for (const id in levels) {
    if (shown.get(id) === levels[id]) continue;
    setOvergrowth(id, levels[id], fresh ? 0 : CUT_FADE);
    shown.set(id, levels[id]);
  }
  const lit = litLines(w, ids);
  for (const id of ids) {
    const v = lit.has(id) ? 1 : 0, k = `glyph:${id}`;
    if (shown.get(k) === v) continue;
    setGlyphState(id, v ? 'lit' : 'dark', fresh ? 0 : LIGHT_FADE);
    shown.set(k, v);
  }
}

/** Where the arrow on the ground points seat i (ground-arrow.ts), or undefined: the nearest of the well's knots left, once the cutting has stopped a while; then whoever nobody is seeing to, for a wizard with nothing to do; then up the road, if nobody sets off. */
export function wellArrow(w: World, i: number): [number, number] | undefined {
  const k = knotHint(w, i);
  return k ? [k.x, k.y] : campCall(w, i) ?? wayOnHint(w, i);
}

/** u from the source to the nearest wizard within which it is drawn; and its bed: its top over the ground, and its radius, u. */
const NEAR = 45, BED = { top: 1.6, r: 1.62 } as const;

/** The bed the plant hangs over: a low mound of moss, bare earth in the middle. */
function mound(): THREE.Mesh {
  const r = rng(12), rings = 7, turns = 36, P: number[] = [], C: number[] = [], I: number[] = [], c = new THREE.Color(), moss = [new THREE.Color('#4d6420'), new THREE.Color('#7f9a34')], earth = new THREE.Color('#5a4128');
  for (let i = 0; i <= rings; i++) for (let j = 0; j < turns; j++) {
    const k = i / rings, a = (j / turns) * Math.PI * 2, lump = i && i < rings ? 0.14 * (r() - 0.35) : 0;
    P.push(Math.cos(a) * k * BED.r, 0.26 * (1 - k * k) + lump, Math.sin(a) * k * BED.r);
    c.copy(moss[0]).lerp(moss[1], r()).lerp(earth, Math.max(0, 0.85 - k * 1.9) + 0.25 * r()); C.push(c.r, c.g, c.b);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < turns; j++) { const a = i * turns + j, b = i * turns + ((j + 1) % turns); I.push(a, b, a + turns, b, b + turns, a + turns); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  m.receiveShadow = true;
  return m;
}

/** The Life source: its bed, and what hangs over it. Out of both scenes while nobody is near. */
export class LifeSource {
  private bed = tag(new THREE.Group(), 'foliage');
  private plant = new LifePlant();
  private placed: KitData | null = null; private id = '';

  /** `sky`: the effects' scene, which counts in sim u. */
  constructor(private parent: THREE.Object3D, private sky: THREE.Object3D) { this.bed.add(mound()); cloudify(this.bed); }

  sync(w: World, alpha: number, data: KitData | undefined): void {
    const b = w.bodies, at = infirmaryWell(w.def);
    let near = false;
    if (at) for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && Math.hypot(b.x[s] - at.x, b.y[s] - at.y) < NEAR) near = true;
    if (!near || !data) { this.hide(); return; }
    if (this.placed !== data) {
      const id = this.id = vineSceneId(w.def, 'well'), it = data.instances.find((i) => i.src === id);
      if (!it) { this.hide(); return; }
      this.bed.position.set(it.x, yOf(it.h) + BED.top, it.y - 0.1); this.plant.group.position.set(simX(it.x), this.bed.position.y + 0.2 + BED_LOW * SIZE, simY(it.y)); this.placed = data;
    }
    if (!this.bed.parent) { this.parent.add(this.bed); this.sky.add(this.plant.group); }
    this.plant.sync(1 - (overgrowthLevel(this.id) ?? 0), (w.clock[0] + alpha) / 60);
  }
  hide(): void { if (!this.bed.parent) return; this.bed.removeFromParent(); this.plant.group.removeFromParent(); this.plant.hide(); }
}
