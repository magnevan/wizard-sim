/**
 * Which of the kit's art a compiled scene draws with, worked out from its instances and floors by the same choices
 * world/kit-render.ts makes: the models and tiling textures loadKitArt loads up front (by name), and the pictures it
 * fetches when a piece asks (a decal, a banner's emblem, a vine), by path under content/generated/. No globs here, so
 * the build (vite.config.ts kitGameArt) can run it too and ship only these files.
 *
 * It may name a little more than is drawn (harmless: a few more kB); a name it misses would draw as a placeholder,
 * which ?kitall=1 (every original) shows up by comparison (scripts/perf3d.mjs counts both).
 */
import type { KitData, KitPiece } from '../world/kit-render';
import { AFTERWARDS } from './story-pairs';
import { STONE_STYLES } from '../world/stone-styles';
import { oldWood } from '../world/wood-ground';
import { woodTree } from '../world/wood-trees';

export interface KitArt { models: string[]; textures: string[]; files: string[] }

/** `has(path)`: whether that file exists under content/generated/ (e.g. 'textures/ashlar.png'). */
export function kitArtFor(data: KitData, pieces: Record<string, KitPiece>, has: (path: string) => boolean): KitArt {
  const models = new Set<string>(), textures = new Set<string>(), files = new Set<string>();
  const tex = (n: string) => has(`textures/${n}.png`);
  // textures kit-render dresses walls, kerbs, treads, floors' rock sides, quays and soil with
  for (const t of ['ashlar', 'smooth-stone', 'tread', 'kerb', 'rock', 'deck', 'dirt']) textures.add(t);
  for (const f of data.floors) textures.add(f.mat);
  if (data.floors.some((f) => f.mat === 'weathered' || f.mat in STONE_STYLES)) textures.add('lawn');
  for (const f of data.floors) if (f.mat in STONE_STYLES) { textures.add(STONE_STYLES[f.mat].ground); if (STONE_STYLES[f.mat].fray) textures.add(STONE_STYLES[f.mat].fray!); }   // a style of old paving's gaps (stone-styles.ts)   // weathered paving frays out into the lawn's texture (kit-stones.ts)
  if (data.land?.startsWith('chalk')) { textures.add('rocks-chalk'); textures.add('bank-chalk'); textures.add('gravel-chalk'); }
  if (data.land?.startsWith('pass')) for (const t of ['rocks', 'gravel-pass']) textures.add(t);   // the blocks fallen from its steps (world/kit-rocks.ts)
  // a meadow is natural ground (kit-ground.ts): its painted tufts (and the margin grass made of them), its wild flowers
  // and the earth its worn paths show; without them it falls back to flat paint
  if (data.land) for (const t of ['', 'rock-']) textures.add(`land-${t}${data.land.split('-')[0]}`);
  if (data.floors.some((f) => f.mat === 'meadow')) for (const t of ['foliage-tufts', 'foliage-blossoms', 'weathered']) textures.add(t);
  const country = data.instances.some((i) => i.p === 'ground.rut' && (i as { lawn?: number }).lawn && i.pts), green = country && !data.land;
  // open country (kit-ground.ts grCountry): the earth of its steps (kit-meadow-bank.ts) and its bridges' boards (kit-planks.ts)
  if (country) for (const t of ['bank-earth', 'deck-weathered']) textures.add(t);
  if (green) for (const t of ['rocks-river', 'river-gravel', 'rocks-wood']) textures.add(t);   // its loose stones, and what its cliffs are made of (world/kit-rocks.ts)
  if (!data.land && oldWood(data.instances)) textures.add('land-wood');   // its leaves and stones (world/wood-ground.ts)
  if (!data.land && data.floors.some((f) => (f as { id?: string }).id?.startsWith('t-stone-bridge'))) for (const t of ['bridge-side', 'country-paving']) textures.add(t);   // a stone bridge (world/kit-bridge.ts)
  // a fight ground is drawn from the sand's tile, with tufts creeping in at its margins (kit-ground.ts groundArena)
  if (data.floors.some((f) => f.mat === 'arena')) for (const t of ['sand', 'foliage-tufts']) textures.add(t);
  // a quarry's ground and its cut faces are drawn from the sand's tile and the dressed stone's (kit-ground.ts groundQuarry, kit-cut.ts)
  if (data.floors.some((f) => f.mat.startsWith('quarry')) || data.instances.some((i) => i.cut)) for (const t of ['sand', 'dressed-stone']) textures.add(t);
  // a dry basin is drawn from the paving's tile (kit-ground.ts groundBasin)
  if (data.floors.some((f) => f.mat === 'basin')) textures.add('paving');
  // (a thing that a story's end changes into another: view3d/story-things.ts)
  for (const it of [...data.instances, ...data.instances.flatMap((q) => (q.live && AFTERWARDS[q.p]?.p ? [{ ...q, p: AFTERWARDS[q.p].p! }] : []))]) {
    const [cls, kind] = it.p.split('.');
    const k = pieces[it.p] as (KitPiece & { texture?: string; sheet?: string; atlas?: string; channels?: { texture?: string } }) | undefined;
    if (k?.class === 'inlay') { textures.add(k.channels?.texture ?? 'magic-flow'); textures.add('plaza'); }
    if (k?.texture) files.add(has(k.texture) ? k.texture : k.texture.replace(/^textures\/([^/]+)$/, 'textures/src/tex-$1'));   // a decal (or its stand-in picture) or a vine strip
    if (k?.atlas) textures.add(k.atlas);                                                                                        // the sheet its colours are on (tools/kit/fit_finds.py)
    if (k?.sheet) files.add(k.sheet);                                                                                         // a grown vine's stamps
    if (kind && !(cls === 'joint' && (kind === 'pier' || kind === 'newel')) && !woodTree(it.p)) models.add(kind);   // (a wall's posts are drawn with its railing, world/kit-rail.ts; the woods' trees are grown)
    for (const part of Object.values(it.parts ?? {})) models.add(String(part));
    if (kind === 'banner') { models.add(String(it.parts?.cloth ?? 'banner-cloth')); files.add(`textures/banner-${it.parts?.emblem ?? ''}.png`); }
    if (cls === 'cliff' && !green && !/^(pass|chalk)/.test(data.land ?? '')) models.add('cliff-run');   // (theirs are crags, world/kit-rocks.ts)
    if (it.p === 'setpiece.defence-tower') { models.add('battery-flame-head'); models.add('spiked-barricade'); }   // drawn by view3d/battery.ts
    if (it.p === 'dress.vein-well') models.add('fern');   // the ferns of the ox's furrow, on the one land that has this well (view3d/old-furrow.ts)
    if (it.p === 'dress.lantern-post') { models.add('cart'); models.add('dead-snag'); models.add('kerb-chipped'); textures.add('finds'); }   // the old stones' lamp: Bo's cart goes to it (view3d/carter-cart.ts), and Egil's tree stands on the way (hunter-tree.ts), and the slab with the stag on it lies there (stag-marks.ts)
    if (it.p === 'setpiece.armillary') models.add('hanging-ring');   // drawn by view3d/court-ring.ts
    if (it.p === 'setpiece.battery-tower') textures.add('pipe-band');   // battery-tower.ts
    if (cls === 'glyph') { textures.add('glyph-runes'); textures.add('glyph-medallion'); }   // kit-glyph.ts
    if (cls === 'fence') for (const t of ['rock', 'limestone', 'dressed-stone', 'deck']) textures.add(t);   // kit-fence.ts
    if (cls === 'arch') { textures.add('limestone'); textures.add('dressed-stone'); }   // bridges in the walls' stone
    if (cls === 'pipe') for (const t of ['brass', 'pipe-band', 'pipe-collar', 'smooth-stone']) textures.add(t);   // kit-pipe.ts
    if (cls === 'edge' || cls === 'sweep' || cls === 'connector') {
      if (it.v === 'niche') models.add('niche');
      if (kind === 'retain' || kind === 'parapet' || cls === 'connector') { textures.add('limestone'); textures.add('dressed-stone'); }   // the shaped walls' stone (blind arches, bridges, cheeks)
      // a made piece stands in only where its texture is missing (kit-render: retain courses under ashlar, treads, kerbs)
      if (!tex('ashlar')) { models.add('retain-top'); models.add('retain-course'); }
      if (!tex('tread') && !tex('smooth-stone')) { models.add('tread'); models.add('kerb'); }
    }
  }
  // a painted texture's compressed twin (scripts/textures-ktx2.mjs), loaded in its place where there is one (world/tex-ktx2.ts)
  for (const t of textures) for (const k of [t, `${t}-grey`]) if (has(`textures/${k}.ktx2`)) files.add(`textures/${k}.ktx2`);   // (-grey: the fence's rock and deck, baked greyed, kit-render.ts loadGreys)
  return {
    models: [...models].filter((n) => has(`meshy/kit/${n}.glb`)).sort(),
    textures: [...textures].filter(tex).sort(),
    files: [...files].filter(has).sort(),
  };
}

/** Every path under content/generated/ the scene's art comes from (what a build ships). */
export const kitArtPaths = (a: KitArt): string[] => [...a.models.map((n) => `meshy/kit/${n}.glb`), ...a.textures.map((n) => `textures/${n}.png`), ...a.files];
