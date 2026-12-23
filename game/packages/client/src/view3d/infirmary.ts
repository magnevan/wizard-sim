/**
 * The infirmary's fix, drawn (sim infirmary.ts): each frame the vines follow how many of their knots still stand
 * (setOvergrowth, so they draw back as you cut and the well's crystal lights at the last cuts), and the glyph lines
 * relight from the well outward. A vined line lights in its turn once the well is free (lineLit); a line
 * with no vines of its own (the fields, the tents' branches and leads) lights once a lit line meets it.
 */
import { infirmaryScenePrefix, campCall, knotHint, lineLit, wayOnHint, vineGroups, vineLevels, vineSceneId, wellFree, type World } from '@wizard-sim/sim';
import { glyphIds, glyphPoints, setGlyphState } from '../world/kit-glyph';
import { setOvergrowth } from '../world/overgrowth';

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
