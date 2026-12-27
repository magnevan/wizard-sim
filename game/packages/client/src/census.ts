/**
 * What is in the frame, by category: the F7 panel's census tab (profile-panel.ts) and scripts/frame-cost.mjs count with
 * this code, so the game and the check agree. Each thing drawn gets a category where it is built (`tag` on its root
 * group, or `tagKit` for a kit scene's pieces); a node takes the category of its nearest tagged ancestor, and an
 * untagged one is 'other'.
 *
 * Two counts. `censusOf` walks the scenes (no drawing): the nodes three walks every pass and the matrices it recomputes
 * every frame, by category. `DrawCount` listens to one frame's draws: the calls and triangles by category (the shadow
 * pass included) and the objects drawn in the colour passes (what passed the frustum test; a batch counts once).
 * why: code/2026-12-17-profiler-categories
 */
import * as THREE from 'three';

export const CATEGORIES = ['foliage', 'buildings', 'walls', 'ground', 'water', 'props', 'lamps', 'glyphs', 'bodies', 'effects', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];
/** A draw that no scene of the game's own makes: the effects stage's screen passes (post, grade, haze, upscale). */
export type DrawCategory = Category | 'passes';
export const CATEGORY_LABEL: Record<DrawCategory, string> = {
  foliage: 'foliage', buildings: 'buildings', walls: 'walls & masonry', ground: 'ground & paths', water: 'water & puddles',
  props: 'props & dressing', lamps: 'lamps & lights', glyphs: 'glyphs & HUD', bodies: 'bodies', effects: 'spell effects',
  other: 'other', passes: 'screen passes',
};

/** Give `o` (and so whatever under it has no category of its own) category `cat`; returns `o`. */
export function tag<T extends THREE.Object3D>(o: T, cat: Category): T {
  o.userData.cat = cat;
  return o;
}

/** A kit piece's category from its piece name (tools/kit/kit.json: `edge.wall.straight`, `setpiece.tree-oak`, ...). */
export function pieceCategory(p: string): Category {
  if (/^(vine\.|setpiece\.(tree|bush|lavender|meadow-(?!ruin)|flowerbed|topiary|grass))/.test(p)) return 'foliage';
  if (/^(dress\.(lamp|lantern-post|cap-lantern|hook-lamp|lamp-post)$|vignette\.lamp)/.test(p)) return 'lamps';
  if (/^(building\.|setpiece\.(library|workshops|great-hall|hall-half|greenhouse|stills|boiler-house|infirmary-tent|[a-z-]*tower$)|dress\.(farmhouse|barn|inn|townhouse|woodland-hut)$)/.test(p)) return 'buildings';
  if (/^(edge|sweep)\.kerb|^(connector|cliff|ground)\./.test(p)) return 'ground';
  if (/^(edge|sweep|joint|arch|fence)\./.test(p)) return 'walls';
  if (p.startsWith('fall.')) return 'water';
  if (p.startsWith('glyph.')) return 'glyphs';
  return 'props';
}

/** The names of the kit scene's own meshes that aren't pieces: kit-ground.ts's grass, kit-contact.ts's films. */
const KIT_NAMED: [RegExp, Category][] = [[/^(margin-grass|foot-grass|wild-plants)/, 'foliage'], [/contact$/, 'ground']];

/**
 * Tag the top-level children of a built kit scene (world/kit-render.ts buildKit) that its builders didn't: pieces by their
 * piece name (`userData.inst` into `instances`), floors by their material, steps runs as ground, the rest by name. Run
 * before batching, which keeps categories apart (view3d/kit-batch.ts).
 */
export function tagKit(kit: THREE.Object3D, instances: readonly { p: string }[]): void {
  for (const o of kit.children) {
    if (o.userData.cat) continue;
    const inst = typeof o.userData.inst === 'number' ? instances[o.userData.inst] : undefined;
    const floor = o.userData.floor as { mat?: string } | undefined;
    if (inst) tag(o, pieceCategory(inst.p));
    else if (floor) tag(o, floor.mat === 'water' ? 'water' : 'ground');
    else if (o.userData.walk) tag(o, 'ground');
    else for (const [re, cat] of KIT_NAMED) if (re.test(o.name)) { tag(o, cat); break; }
  }
}

/** A category's census row. walked: nodes three walks every pass (the batches of the map squares in sight, and everything unbatched on the whole map); updated: matrices it recomputes every frame. */
export interface CensusRow { walked: number; updated: number }
export interface Census { walked: number; updated: number; by: Record<Category, CensusRow> }

const emptyBy = <T>(make: () => T, cats: readonly string[] = CATEGORIES): Record<string, T> => Object.fromEntries(cats.map((c) => [c, make()]));

/**
 * Count the scenes' nodes, by category. walked: every node reachable through visible parents (each scene's visible
 * children down; an invisible node counts, its children don't), which three walks in the colour pass and again in the
 * shadow pass. updated: every node whose matrix three recomputes every frame (each scene and down, stopping under a
 * frozen node: view3d/kit-batch.ts freeze). The scenes themselves count as 'other'.
 */
export function censusOf(scenes: readonly THREE.Object3D[]): Census {
  const by = emptyBy<CensusRow>(() => ({ walked: 0, updated: 0 })) as Record<Category, CensusRow>;
  let walked = 0, updated = 0;
  const walk = (o: THREE.Object3D, cat: Category) => {
    cat = o.userData.cat ?? cat;
    walked++; by[cat].walked++;
    if (o.visible) for (const c of o.children) walk(c, cat);
  };
  const upd = (o: THREE.Object3D, cat: Category) => {
    cat = o.userData.cat ?? cat;
    updated++; by[cat].updated++;
    if (!o.userData.frozen) for (const c of o.children) upd(c, cat);
  };
  for (const s of scenes) {
    const cat: Category = s.userData.cat ?? 'other';
    for (const c of s.children) if (c.visible) walk(c, cat);
    upd(s, cat);
  }
  return { walked, updated, by };
}

/** A category's draws over one frame: calls and triangles (colour and shadow passes), and objects drawn in a colour pass. */
export interface DrawRow { calls: number; tris: number; inView: number }

/**
 * Counts draws by category over the frames between `start` and `stop`, by listening to renderer.renderBufferDirect
 * (which every pass, the shadow map's included, draws through) and reading renderer.info round each call. Installed on
 * first use; while not counting, the hook only passes the call on. `scenes`: the game's scenes, so that a draw from
 * anything else (a screen pass's quad) counts as 'passes'.
 */
export class DrawCount {
  private on = false;
  private by = emptyBy<DrawRow>(() => ({ calls: 0, tris: 0, inView: 0 }), [...CATEGORIES, 'passes']) as Record<DrawCategory, DrawRow>;
  private seen = new Set<THREE.Object3D>();
  private cats = new Map<THREE.Object3D, DrawCategory>();

  constructor(renderer: THREE.WebGLRenderer, private scenes: readonly THREE.Object3D[]) {
    const r = renderer as THREE.WebGLRenderer & { __drawCount?: DrawCount };
    if (r.__drawCount) throw new Error('one DrawCount a renderer');
    r.__drawCount = this;
    const inner = renderer.renderBufferDirect.bind(renderer), info = renderer.info.render;
    renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
      if (!this.on) return inner(camera, scene, geometry, material, object, group);
      const c0 = info.calls, t0 = info.triangles;
      inner(camera, scene, geometry, material, object, group);
      const row = this.by[this.categoryOf(object)];
      row.calls += info.calls - c0; row.tris += info.triangles - t0;
      // the shadow map draws with no scene (WebGLShadowMap.renderObject): what is drawn with one passed the colour pass's culling
      if (scene && info.calls > c0 && !this.seen.has(object)) { this.seen.add(object); row.inView++; }
    };
  }

  /** Start counting (from zero). */
  start(): void {
    for (const r of Object.values(this.by)) { r.calls = 0; r.tris = 0; r.inView = 0; }
    this.seen.clear(); this.cats.clear();
    this.on = true;
  }

  /** Stop counting; the counts since start. */
  stop(): Record<DrawCategory, DrawRow> {
    this.on = false;
    this.seen.clear(); this.cats.clear();
    return structuredClone(this.by);
  }

  get counting(): boolean { return this.on; }

  private categoryOf(o: THREE.Object3D): DrawCategory {
    let c = this.cats.get(o);
    if (c) return c;
    let p: THREE.Object3D | null = o, top = o;
    while (p && !p.userData.cat) { top = p; p = p.parent; }
    c = p ? p.userData.cat as Category : this.scenes.includes(top) ? 'other' : 'passes';
    this.cats.set(o, c);
    return c;
  }
}
