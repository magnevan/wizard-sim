/**
 * Laid stone floors painted live (docs/explorations/2026-11-24-road-stones.md): tools/kit/tess_layout.py lays a
 * scene's road and paving stone by stone (the settled pattern, version E) into content/generated/layouts/<scene>-stones.json,
 * and the floor shader draws each stone from that: exact outlines with rounded corners at any zoom, no repeat, no seam.
 *
 * The stones go to the GPU as two data textures:
 *  - the table, 8 texels a stone: its middle and row direction, its half-sizes, corner radius, corner count, material
 *    and wear, then up to 12 corners of its core (the stone drawn in by half a joint plus its corner radius);
 *  - the grid, 0.5 u cells over the scene, each listing up to 8 stones that reach into it.
 * A fragment looks up its cell, takes the stone it is deepest inside (distance to the core less the radius), and
 * paints it as tess_proof.py does: a tone from the palette varied per stone, painted grain from a Codex sheet laid
 * along the stone, mortar in the joints, and a bevel, here lit by the scene's own light through the normal.
 * Weathered materials (WEATHERED) add a third, small texture: how worn the ground is round each cell.
 */
import { unpackStones, type Packed } from './stones-pack';
import * as THREE from 'three';
import { groundGlsl, groundKindGlsl, setJointWeeds } from './kit-ground';
import { STONE_STYLES } from './stone-styles';

type Stone = { m: string; h: number; q: number[][]; r: number; c: number[]; t: number; a: number; b: number; w?: number; x?: number; k?: number };
/** How a material's stones are painted (tess_proof.py LAY). */
type MatPaint = { pal: number[][]; jointc: number[]; tone: number; bevel: number; joint: number; grain: number; sheet: string; look?: number[] };
type Layout = { v: number; mats: Record<string, MatPaint>; stones: Stone[] };
type Sheet = { cols: number; rows: number; n: number };

const layoutUrls = import.meta.glob<string>('../../../../content/generated/layouts/*-stones.json', { query: '?url', import: 'default', eager: true });
const sheetUrls = import.meta.glob<string>(['../../../../content/generated/textures/src/stones-sett.png', '../../../../content/generated/textures/src/stones-weathered.png'], { query: '?url', import: 'default', eager: true });
const SHEETS = Object.values(import.meta.glob<Record<string, Sheet>>('../../../../content/generated/textures/src/stones.json', { eager: true, import: 'default' }))[0] ?? {};

const PER = 8, ROW = 128, MAXV = 12, CELL = 0.5, CANDS = 8;
const MORTAR = 0.012;   // u: added to each joint, so it reads at the game camera
// inlays (tess_layout.py inlays(), #281): a stone's kind k packed into its table row's last value as k * INLAY_K, and the
// sRGB colours its kinds are painted: a band's lighter sandstone (a tone over the setts, not a painted line) and a medallion's warm boss
const INLAY_K = 32768, INLAY_BAND = [178, 152, 140], INLAY_BOSS = [170, 124, 88];
// a roundel's stones (tools/kit/roundels.py KINDS), by kind from 3: cream, honey, teal, slate, clay, lapis, gold, pale
const ROUNDEL = [[226, 212, 184], [172, 130, 84], [92, 120, 108], [96, 93, 102], [154, 96, 76], [46, 55, 98], [206, 156, 70], [180, 160, 128]];
const v3 = (c: number[]) => { const k = new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace); return `vec3(${k.r.toFixed(4)}, ${k.g.toFixed(4)}, ${k.b.toFixed(4)})`; };
/** GLSL: an inlay stone's colour by its kind (inl). */
const INLAY_COLOR = `(${[INLAY_BAND, INLAY_BOSS, ...ROUNDEL].map((c, i, a) => i < a.length - 1 ? `inl < ${i + 1}.5 ? ${v3(c)} : ` : v3(c)).join('')})`;
/** The materials laid stone by stone, in the order the shader numbers them. */
export const STONE_MATS = ['road', 'cobble', 'weathered', ...Object.keys(STONE_STYLES)];
/** Each laid material's sheet of painted stones (textures/src/stones-<sheet>.png; tess_proof.py LAY's `sheet`). */
const MAT_SHEET: Record<string, string> = { road: 'sett', cobble: 'sett', weathered: 'weathered', ...Object.fromEntries(Object.entries(STONE_STYLES).map(([m, s]) => [m, s.sheet])) };
/**
 * Weathered materials: old paving going back to the garden. Their stones are chipped and stained (more where the
 * layout's wear w is high), grass and moss grow in the joints and creep over the stones' rims, and where stones are
 * missing (tess_layout.py leaves them out: along the paving's edge onto lawn, in patches of trodden earth, a few
 * anywhere) the floor's own tile (packed earth) shows, going over to the lawn's own texture toward the lawn, so the
 * paving frays out into the grass with no seam.
 */
export const WEATHERED = new Set(['weathered', ...Object.keys(STONE_STYLES)]);
/**
 * Plain paving that frays where it meets lawn with nothing between (tools/kit/tess_layout.py FRAYING; why:
 * code/2026-12-16-fraying-cobble): drawn as before, but where the layout wore its stones (w) by a bare lawn edge the
 * weathered painting comes in over them and the ground between goes over to earth and lawn, fading back to the plain
 * stone and its own tile as the wear goes, so no seam shows where the fraying starts.
 */
export const FRAYING = new Set(['cobble']);
/** Every material painted with the weathered half, wholly (WEATHERED) or only where worn (FRAYING). */
export const WORN = new Set([...WEATHERED, ...FRAYING]);
/**
 * Joints by rule: every laid floor's joints are pale, warm lime-sand mortar a touch lighter than its stones (mortarOf),
 * with only a thin, soft shadow at the stones' rims, so the paving reads calm, as in the Astra repaints; why:
 * code/2026-12-17-light-joints. These keep their own `jointc` and the deeper rim: the drill yard's dark setts, the
 * battery's sandstone setts (owned with the battery court) and the overgrown ruin, whose joints are moss.
 */
export const OWN_JOINTS = new Set(['setts', 'sandsetts', 'ruin', 'oldroad']);
const lightJ = (matId: number) => !OWN_JOINTS.has(STONE_MATS[matId]);
const MORTAR_LIFT = 1.06;                  // the mortar's lightness over the stones' mean (linear luminance)
const MORTAR_SAND = [226, 210, 184];       // the lime sand it leans to (sRGB): its hue, not its value
const MORTAR_HUE = 0.65;                   // how far it leans from the stones' own hue to the sand's
/** A floor's mortar (linear) from its palette (sRGB, 0 to 255): the stones' mean hue leant to lime sand, a touch lighter. */
export function mortarOf(pal: number[][]): THREE.Vector3 {
  const Y = (v: THREE.Vector3) => v.x * 0.2126 + v.y * 0.7152 + v.z * 0.0722;
  const m = pal.map(lin).reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(pal.length), sand = lin(MORTAR_SAND);
  const y = Y(m);
  return m.clone().divideScalar(y).lerp(sand.divideScalar(Y(sand)), MORTAR_HUE).multiplyScalar(y * MORTAR_LIFT);
}
const sheetOf = (m: string): Sheet => SHEETS[MAT_SHEET[m]] ?? { cols: 6, rows: 4, n: 24 };

/** Shared by every laid floor's material: set by loadStones, read by the shader. */
export const STONE_U = {
  stOn: { value: 0 }, stTab: { value: null as THREE.Texture | null }, stGrid: { value: null as THREE.Texture | null },
  stGridO: { value: new THREE.Vector2() }, stGridN: { value: new THREE.Vector2() },
  /** How weathered the ground is round each grid cell (0 to 1, filtered): the stones' wear, spread over the gaps. */
  stWear: { value: null as THREE.Texture | null },
  /** The lawn's tile and its size in u (kit-render sets them), for weathered floors fraying into grass. */
  stLawn: { value: null as THREE.Texture | null }, stLawnS: { value: 4 },
  /** 1 when the lawn is the meadow, which varies over the ground (groundGlsl). */
  stLawnV: { value: 0 },
  /** The sand's tile and its size in u, for styles that fray into the shore (stone-styles.ts fray). */
  stSand: { value: null as THREE.Texture | null }, stSandS: { value: 4 },
};
/** Per material: its place in STONE_MATS (mat), whether its joints are light (light: lightJ), its palette (linear), joint colour, tone, bevel and grain, and its sheet of painted stones with each cell's mean. */
export const STONE_PAINT: Record<string, { pal: { value: THREE.Vector3[] }; joint: { value: THREE.Vector3 }; k: { value: THREE.Vector4 }; sheet: { value: THREE.Texture | null }; mean: { value: THREE.Vector3[] }; lk: { value: THREE.Vector4 }; lk2: { value: THREE.Vector4 }; lk3: { value: THREE.Vector4 }; mat: { value: number }; light: { value: number } }> = {};
for (const m of STONE_MATS) {
  STONE_PAINT[m] = { pal: { value: Array.from({ length: 6 }, () => new THREE.Vector3(1, 1, 1)) }, joint: { value: new THREE.Vector3(0.3, 0.3, 0.3) }, k: { value: new THREE.Vector4(0.06, 0.035, 0.7, 0) },
    sheet: { value: null }, mean: { value: Array.from({ length: sheetOf(m).n }, () => new THREE.Vector3(1, 1, 1)) },
    lk: { value: new THREE.Vector4(1, 1, 1, 1) }, lk2: { value: new THREE.Vector4(1, 0, 0, 0) }, lk3: { value: new THREE.Vector4(0, 0, 0, 0) },
    mat: { value: STONE_MATS.indexOf(m) }, light: { value: lightJ(STONE_MATS.indexOf(m)) ? 1 : 0 } };
}
const SHEET_TEX: Record<string, Promise<{ tex: THREE.Texture; mean: THREE.Vector3[] }>> = {};

const lin = (c: number[]) => { const k = new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace); return new THREE.Vector3(k.r, k.g, k.b); };

/** Each sheet cell's mean colour (as the proof divides by it), from the picture itself. */
async function sheetMeans(tex: THREE.Texture, SHEET: Sheet): Promise<THREE.Vector3[]> {
  const img = tex.image as HTMLImageElement, cv = document.createElement('canvas');
  cv.width = img.width; cv.height = img.height;
  const cx = cv.getContext('2d')!; cx.drawImage(img, 0, 0);
  const px = cx.getImageData(0, 0, cv.width, cv.height).data, cw = cv.width / SHEET.cols, ch = cv.height / SHEET.rows, out: THREE.Vector3[] = [];
  for (let k = 0; k < SHEET.n; k++) {
    const x0 = (k % SHEET.cols) * cw, y0 = Math.floor(k / SHEET.cols) * ch; let r = 0, g = 0, b = 0, n = 0;
    for (let y = Math.floor(y0); y < y0 + ch; y += 2) for (let x = Math.floor(x0); x < x0 + cw; x += 2) { const i = (y * cv.width + x) * 4; r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; }
    out.push(lin([r / n, g / n, b / n]));
  }
  return out;
}

/** How far (px, py) lies from the outline q (0 inside it). */
function outlineDist(q: number[][], px: number, py: number): number {
  let d = Infinity, inside = false;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
    const [ax, ay] = q[j], [bx, by] = q[i], ex = bx - ax, ey = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, Math.hypot(ax + ex * t - px, ay + ey * t - py));
    if ((ay > py) !== (by > py) && px < ax + (ex * (py - ay)) / ey) inside = !inside;
  }
  return inside ? 0 : d;
}

/** Whether the outline q comes within pad of the grid's cell at (x, y): looked at from the middles of its nine ninths. */
function cellNear(q: number[][], x: number, y: number, pad: number): boolean {
  const sub = CELL / 3, reach = pad + sub * Math.SQRT1_2;
  for (let i = 0; i < 9; i++) if (outlineDist(q, x + ((i % 3) + 0.5) * sub, y + (Math.floor(i / 3) + 0.5) * sub) <= reach) return true;
  return false;
}

/**
 * Load a scene's laid stones (none: its floors keep their tiles): from the map editor's server when given (it lays
 * them again after each edit), else as built with the page; `given`: a dealt land's own (lands.ts).
 */
export async function loadStones(scene: string, server = false, given?: unknown): Promise<boolean> {
  const url = server ? `/__map/stones?name=${scene}` : Object.entries(layoutUrls).find(([p]) => p.endsWith(`/${scene}-stones.json`))?.[1];
  const res = given ? null : url ? await fetch(url).catch(() => null) : null;
  setJointWeeds([]);
  if (!given && !res?.ok) { STONE_U.stOn.value = 0; return false; }
  const got = (given ?? await res!.json()) as Layout | (Omit<Layout, 'stones'> & { packed: Packed });
  const L: Layout = 'packed' in got ? { ...got, stones: unpackStones(got.packed) as Stone[] } : got;   // (packed in a build: pack-art.ts)
  const st = L.stones.filter((s) => STONE_MATS.includes(s.m) && s.q.length >= 3 && s.q.length <= MAXV);
  // the table
  const rows = Math.ceil(st.length / ROW), tab = new Float32Array(ROW * PER * rows * 4);
  st.forEach((s, i) => {
    const o = ((Math.floor(i / ROW) * ROW * PER) + (i % ROW) * PER) * 4;
    // (the last value packs the corner count, the material * 32, the wear, in 32 steps, * 1024 and an inlay's kind * 32768)
    tab.set([s.c[0], s.c[1], Math.cos(s.t), Math.sin(s.t), s.a, s.b, s.r, s.q.length + 32 * STONE_MATS.indexOf(s.m) + 1024 * Math.round((s.w ?? 0) * 31) + INLAY_K * (s.k ?? 0)], o);
    s.q.forEach((p, k) => { tab[o + 8 + k * 2] = p[0]; tab[o + 9 + k * 2] = p[1]; });
  });
  const tabT = new THREE.DataTexture(tab, ROW * PER, rows, THREE.RGBAFormat, THREE.FloatType);
  // the grid: every stone listed in each cell its outline (and its joint) reaches
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of st) for (const p of s.q) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  x0 -= 1; y0 -= 1;
  const nx = Math.ceil((x1 + 1 - x0) / CELL), ny = Math.ceil((y1 + 1 - y0) / CELL);
  const lists: number[][] = Array.from({ length: nx * ny }, () => []);
  st.forEach((s, i) => {
    const pad = s.r + 0.06;
    const xs = s.q.map((p) => p[0]), ys = s.q.map((p) => p[1]);
    const cx0 = Math.floor((Math.min(...xs) - pad - x0) / CELL), cx1 = Math.floor((Math.max(...xs) + pad - x0) / CELL);
    const cy0 = Math.floor((Math.min(...ys) - pad - y0) / CELL), cy1 = Math.floor((Math.max(...ys) + pad - y0) / CELL);
    // (a roundel's stones are long and pointed, so many boxes meet in a cell: list one only where its outline comes near)
    for (let y = cy0; y <= cy1; y++) for (let x = cx0; x <= cx1; x++) if ((s.k ?? 0) <= 2 || cellNear(s.q, x0 + x * CELL, y0 + y * CELL, pad)) lists[y * nx + x].push(i);
  });
  const grid = new Float32Array(nx * 2 * ny * 4);
  let over = 0;
  lists.forEach((l, k) => {
    if (l.length > CANDS) {   // too many: keep those whose middles are nearest the cell's
      over++;
      const mx = x0 + ((k % nx) + 0.5) * CELL, my = y0 + (Math.floor(k / nx) + 0.5) * CELL;
      l.sort((a, b) => Math.hypot(st[a].c[0] - mx, st[a].c[1] - my) - Math.hypot(st[b].c[0] - mx, st[b].c[1] - my));
    }
    const x = k % nx, y = Math.floor(k / nx);
    for (let j = 0; j < Math.min(l.length, CANDS); j++) grid[((y * nx * 2) + x * 2 + (j >> 2)) * 4 + (j & 3)] = l[j] + 1;
  });
  if (over) console.warn(`[stones] ${scene}: ${over} cells hold more than ${CANDS} stones`);
  const gridT = new THREE.DataTexture(grid, nx * 2, ny, THREE.RGBAFormat, THREE.FloatType);
  for (const t of [tabT, gridT]) { t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; }
  const wearT = wearField(st, L.stones.filter((s) => s.x && WORN.has(s.m)), lists, new THREE.Vector2(x0, y0), nx, ny);
  // the painted grain: each sheet loaded once
  for (const m of STONE_MATS) {
    const name = MAT_SHEET[m], sheetUrl = Object.entries(sheetUrls).find(([p]) => p.endsWith(`/stones-${name}.png`))?.[1];
    if (!sheetUrl || STONE_PAINT[m].sheet.value) continue;
    SHEET_TEX[name] ??= new THREE.TextureLoader().loadAsync(sheetUrl).then(async (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      return { tex, mean: await sheetMeans(tex, sheetOf(m)) };
    });
    const S = await SHEET_TEX[name];
    STONE_PAINT[m].sheet.value = S.tex; STONE_PAINT[m].mean.value = S.mean;
  }
  for (const m of STONE_MATS) {
    const P = L.mats[m]; if (!P) continue;
    STONE_PAINT[m].pal.value = P.pal.map(lin); STONE_PAINT[m].joint.value = OWN_JOINTS.has(m) ? lin(P.jointc) : mortarOf(P.pal);
    STONE_PAINT[m].k.value.set(P.tone, P.bevel, P.grain, STONE_STYLES[m]?.damp ? 1 : 0);
    const lk = lookOf(P);   // (a weathered style's look: tools/kit/stone_styles.py)
    STONE_PAINT[m].lk.value.set(lk[0], lk[1], lk[2], lk[3]); STONE_PAINT[m].lk2.value.set(lk[4], lk[5], lk[6], lk[7]); STONE_PAINT[m].lk3.value.set(lk[8], lk[9], lk[10], lk[11]);
  }
  setJointWeeds(jointWeeds(L));
  // (the editor loads them again after each edit: the old ones are let go)
  STONE_U.stTab.value?.dispose(); STONE_U.stGrid.value?.dispose(); STONE_U.stWear.value?.dispose();
  STONE_U.stTab.value = tabT; STONE_U.stGrid.value = gridT; STONE_U.stWear.value = wearT;
  STONE_U.stGridO.value.set(x0, y0); STONE_U.stGridN.value.set(nx, ny);
  STONE_U.stOn.value = 1;
  return true;
}

/** A weathered material's look (stone_styles.py): twelve numbers, weathered's own when the layout gives none. */
const lookOf = (P: MatPaint): number[] => { const d = [0.3, 0.6, 0.5, 0.8, 1.0, 0.6, 0.5, 0.05, 0.45, 0.25, 0.25, 0.3];   // (tess_layout.py LOOK's weathered)
  return d.map((v, i) => P.look?.[i] ?? v); };

/**
 * Weeds in a worn style's joints (look[9]: how many): small grass fans (kit-ground.ts marginGrass) at stones' corners,
 * more on worn stones, and bigger clumps where a stone is missing. Placed by each stone's own position, so they come
 * back the same.
 */
function jointWeeds(L: Layout): { x: number; y: number; h: number; s: number; long: boolean }[] {
  const out: { x: number; y: number; h: number; s: number; long: boolean }[] = [];
  const rnd = (a: number, b: number, k: number) => { const v = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
  for (const s of L.stones) {
    const P = L.mats[s.m]; if (!P || !WORN.has(s.m) || (s.k ?? 0) > 2) continue;   // (a roundel is kept weeded)
    const n = lookOf(P)[9], w = s.w ?? 0; if (n <= 0 || (FRAYING.has(s.m) && w < 0.15)) continue;   // (a plain paving's weeds only where it frays)
    const [cx, cy] = s.c;
    if (s.x) {   // a missing stone: a clump in its hole
      if (rnd(cx, cy, 1) < n * 0.7) out.push({ x: cx + (rnd(cx, cy, 2) - 0.5) * s.a, y: cy + (rnd(cx, cy, 3) - 0.5) * s.b, h: s.h, s: 0.4 + 0.35 * rnd(cx, cy, 4), long: rnd(cx, cy, 5) < 0.5 });
      continue;
    }
    if (!s.q.length || rnd(cx, cy, 6) > n * (0.06 + 0.5 * w)) continue;
    const v = s.q[Math.floor(rnd(cx, cy, 7) * s.q.length)], dx = v[0] - cx, dy = v[1] - cy, d = Math.hypot(dx, dy) || 1, out_ = s.r + 0.03;
    out.push({ x: v[0] + (dx / d) * out_, y: v[1] + (dy / d) * out_, h: s.h, s: 0.2 + 0.25 * rnd(cx, cy, 8) + 0.2 * w, long: false });
  }
  return out;
}

/**
 * How weathered the ground is round each grid cell, for weathered floors: the mean wear of the weathered stones listed
 * in it, spread into the cells that have none (gaps, and past the paving's edge, climbing toward 1 as it goes), then
 * softened once. A small byte texture, filtered, so it varies smoothly under the shader.
 */
function wearField(st: Stone[], holes: Stone[], lists: number[][], o: THREE.Vector2, nx: number, ny: number): THREE.DataTexture {
  // each cell's mean wear over the stones of a set of materials, -1 where it has none
  const mean = (mats: Set<string>) => {
    const f = new Float32Array(nx * ny).fill(-1), sum = new Float32Array(nx * ny), cnt = new Float32Array(nx * ny);
    lists.forEach((l, k) => { for (const i of l) if (mats.has(st[i].m)) { sum[k] += st[i].w ?? 0; cnt[k]++; } });
    for (const s of holes) {   // a missing stone counts in every cell it would have covered
      if (!mats.has(s.m)) continue;
      const R = Math.max(s.a, s.b);
      for (let y = Math.floor((s.c[1] - R - o.y) / CELL); y <= Math.floor((s.c[1] + R - o.y) / CELL); y++) {
        for (let x = Math.floor((s.c[0] - R - o.x) / CELL); x <= Math.floor((s.c[0] + R - o.x) / CELL); x++) {
          if (x >= 0 && y >= 0 && x < nx && y < ny) { sum[y * nx + x] += s.w ?? 0; cnt[y * nx + x]++; }
        }
      }
    }
    for (let k = 0; k < nx * ny; k++) if (cnt[k]) f[k] = sum[k] / cnt[k];
    return f;
  };
  // (R: every worn material's wear, the gaps climbing toward 1 past the paving, as weathered frays out; G: only the
  // fraying plain pavings' own (FRAYING), the gaps carrying their neighbours' wear on, so such paving wears only by its
  // bare edge: not under a building it was cut round, by a kerbed edge, or beside worn weathered paving)
  const spread = (f: Float32Array, climb: number, empty: number, ch: number) => {
    for (let it = 0; it < 8; it++) {
      const g = f.slice();
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        if (f[y * nx + x] >= 0) continue;
        let s = 0, n = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + dx, Y = y + dy;
          if (X >= 0 && Y >= 0 && X < nx && Y < ny && f[Y * nx + X] >= 0) { s += f[Y * nx + X]; n++; }
        }
        if (n) g[y * nx + x] = Math.min(1, s / n + climb);
      }
      f = g;
    }
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy;
        if (X >= 0 && Y >= 0 && X < nx && Y < ny) { const v = f[Y * nx + X]; s += v < 0 ? empty : v; n++; }
      }
      out[(y * nx + x) * 4 + ch] = Math.round((s / n) * 255);
    }
  };
  const out = new Uint8Array(nx * ny * 4);
  spread(mean(WORN), 0.15, 1, 0); spread(mean(FRAYING), 0, 0, 1);
  const t = new THREE.DataTexture(out, nx, ny, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}

/** The fragment shader's declarations for a laid floor (matId: its place in STONE_MATS), with the meadow's (lawnVary, groundLawn: kit-ground.ts) for weathered floors, which fray into it with no seam. */
export const stoneDecl = (matId: number) => `${WORN.has(STONE_MATS[matId]) ? groundGlsl() : ''}
uniform float stOn; uniform sampler2D stTab, stGrid, stSheet${WORN.has(STONE_MATS[matId]) ? ', stWear, stLawn, stSand; uniform float stLawnS, stLawnV, stSandS' : ''}; uniform vec2 stGridO, stGridN;
uniform vec3 stMean[${sheetOf(STONE_MATS[matId]).n}]; uniform vec3 stPal[6]; uniform vec3 stJoint; uniform vec4 stK; uniform float stMat;${WORN.has(STONE_MATS[matId]) ? ' uniform vec4 stLk, stLk2, stLk3; uniform float stLJ;' : ''}
vec3 stNrm = vec3(0.0, 1.0, 0.0); float stLaid = 0.0;
// the floor point's screen derivatives, set by the host at its top, outside any branch (as grDx in kit-ground.ts)
vec2 stDx = vec2(0.0), stDy = vec2(0.0);
float stHash(float n) { return fract(sin(n * 12.9898 + 78.233) * 43758.5453); }
// soft value noise for broad change over the ground (as the proof's patches)
float stNoise(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  float a = stHash(i.x + i.y * 57.0), b = stHash(i.x + 1.0 + i.y * 57.0), c = stHash(i.x + (i.y + 1.0) * 57.0), d = stHash(i.x + 1.0 + (i.y + 1.0) * 57.0);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
vec4 stTx(float i, int k) { int ii = int(i); return texelFetch(stTab, ivec2((ii % ${ROW}) * ${PER} + k, ii / ${ROW}), 0); }
// signed distance from p to stone i's core (negative inside), and the outward direction from its nearest edge
float stSd(vec2 p, float i, int n, out vec2 dir) {
  float d = 1e9, s = 1.0; vec2 best = vec2(0.0);
  vec4 t = stTx(i, 2 + (n - 1) / 2); vec2 vj = ((n - 1) & 1) == 0 ? t.xy : t.zw;
  for (int k = 0; k < ${MAXV}; k++) {
    if (k >= n) break;
    vec4 tk = stTx(i, 2 + k / 2); vec2 vi = (k & 1) == 0 ? tk.xy : tk.zw;
    vec2 e = vj - vi, w = p - vi, b = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    float bb = dot(b, b); if (bb < d) { d = bb; best = b; }
    bvec3 c = bvec3(p.y >= vi.y, p.y < vj.y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s = -s;
    vj = vi;
  }
  dir = s * best / max(sqrt(d), 1e-6);
  return s * sqrt(d);
}
`;

/**
 * The fragment code, after the tile's colour is in diffuseColor: paints a laid floor's stones over it (matId: its place in
 * STONE_MATS). A fraying plain paving (FRAYING) runs the weathered half only where it is worn (the wear field over 0.2 or
 * the stone's own wear over 0.08, where both blends start), so unworn paving costs what it did.
 */
export const stoneFrag = (matId: number) => {
  const SHEET = sheetOf(STONE_MATS[matId]), weath = WORN.has(STONE_MATS[matId]), fray = FRAYING.has(STONE_MATS[matId]);
  // (a fraying plain paving: fz how far the ground between has gone over to the weathered, fs the stone's own painting;
  // both 0 where nothing is worn, so it draws exactly as the plain paving there)
  const FZ = fray ? 'fz' : '1.0', FS = fray ? 'fs' : '1.0';
  // the stone itself: the weathered painting (w) or the plain one
  const paint = (w: boolean) => `
    if (bestI >= 0.0 && bestE < 0.12) {
__PAINT__
    }`.replace('__PAINT__', w ? PAINT_W(matId, SHEET, fray, FS) : PAINT_P(matId, SHEET));
  const ground = `
    // the ground between and round the stones: the tile's trodden earth, going over to the lawn where the paving frays out
${fray ? `    vec3 stTile = diffuseColor.rgb;
    float fz = smoothstep(0.2, 0.45, wf);
` : ''}    float gN = stNoise(p * 1.1) * 0.45 + stNoise(p * 3.7 + 11.0) * 0.35 + stNoise(p * 9.0 + 5.0) * 0.2;
    ${STONE_STYLES[STONE_MATS[matId]]?.fray === 'sand' ? 'vec3 lawnC = groundSand(stSand, stSandS, p);   // (a coast style frays into the shore)' : 'vec3 lawnC = stLawnV > 0.5 ? groundLawn(stLawn, stLawnS, p) : textureGrad(stLawn, vec2(p.x, -p.y) / stLawnS, vec2(stDx.x, -stDx.y) / stLawnS, vec2(stDy.x, -stDy.y) / stLawnS).rgb;   // (painted blades up the image: its top away from the camera)'}
    // the trodden earth with its relief (kit-ground.ts groundEarthT: swells, pebbles, grit), damper where the lawn creeps in
    vec3 earth = grEarthOn > 0.5 ? groundEarthT(grEarth, grEarthS, p, 0.0, 0.15 + 0.25 * wf) * 0.96
                                 : mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.75) * vec3(0.9, 0.86, 0.82);
    // the bare earth in holes and joints duller and a little darker: soft brown ground, not bright orange (why: code/2026-12-16-calmer-roads)
    earth = mix(vec3(dot(earth, vec3(0.3, 0.59, 0.11))), earth, 0.62) * 0.9;
${STONE_STYLES[STONE_MATS[matId]]?.fray === 'sand' ? `    earth = lawnC * mix(vec3(0.9, 0.88, 0.84), vec3(1.0), gN);   // (on the shore the gaps fill with the beach's own sand, not earth)
` : ''}    if (stK.w > 0.5) earth = mix(earth * vec3(0.5, 0.46, 0.4), lawnC, 0.2 + 0.5 * smoothstep(0.4, 0.7, gN));   // (under old trees: dark, damp soil with moss over it)
    vec3 ground = mix(earth, lawnC, smoothstep(0.35, 0.65, wf + (gN - 0.5) * 0.8));
    // half buried (look: bury): drifts of soil and turf washed over the paving, across stones and joints alike, more
    // where it's worn; grass grows in the drift's middle, bare soil at its thinning edge
    float bn = stNoise(p * 0.9 + 21.0) * 0.55 + stNoise(p * 2.3 + 5.0) * 0.3 + stNoise(p * 7.0 + 9.0) * 0.15;
    float bury = mix(-0.2, stLk3.x * (bn - 0.66 + 0.45 * wf), ${FZ});
    ground = mix(ground, mix(earth * 0.92, lawnC, smoothstep(0.05, 0.25, bury)), smoothstep(0.0, 0.08, bury));
${fray ? `    ground = mix(stTile, ground, fz);
` : ''}    diffuseColor.rgb = ground;
    float sw = 0.0, fs = 0.0;
    if (bestI >= 0.0) {
      sw = mod(floor(stTx(bestI, 1).w / 1024.0), 32.0) / 31.0;
      fs = max(smoothstep(0.08, 0.35, sw), ${FZ});
      float ch = (stNoise(p * 9.0 + bestI) - 0.4) * (0.025 + 0.09 * sw) * stLk.w;          // chipped, uneven rims: more on worn stones
      ch += smoothstep(0.7, 1.05, wf + (gN - 0.5) * 0.7) * 0.3 * stLk2.x;                  // grass growing over them toward the lawn
      ch += max(bury, 0.0) * 1.2;                                                           // under the drift
      // broken corners: bites out of the rim, bigger on worn stones (look: chip)
      ch += stLk.w * smoothstep(0.5, 0.8, stNoise(p * 4.2 + bestI * 7.1)) * (0.03 + 0.11 * sw);
      // (a roundel's stones, tools/kit/roundels.py, are small and pointed: only a trace of wear and drift, or its figure melts)
      if (stTx(bestI, 1).w >= ${(INLAY_K * 3).toFixed(1)}) ch *= 0.2;
      bestE += ch * ${FS};
    }`;
  return `
  if (stOn > 0.5 && tpW.y > 0.6) {
    vec2 p = vTpPos.xz;
    ivec2 cell = ivec2(floor((p - stGridO) / ${CELL.toFixed(2)}));
    float bestE = 1e9, bestI = -1.0; vec2 bestDir = vec2(0.0);
    if (cell.x >= 0 && cell.y >= 0 && float(cell.x) < stGridN.x && float(cell.y) < stGridN.y) {
      for (int j = 0; j < 2; j++) {
        vec4 ids = texelFetch(stGrid, ivec2(cell.x * 2 + j, cell.y), 0);
        for (int c = 0; c < 4; c++) {
          float id = ids[c] - 1.0; if (id < 0.0) continue;
          vec4 h1 = stTx(id, 1); float meta = h1.w;
          if (mod(floor(meta / 32.0), 32.0) != stMat) continue;
          vec2 dir; float e = stSd(p, id, int(mod(meta, 32.0)), dir) - h1.z;
          if (e < bestE) { bestE = e; bestI = id; bestDir = dir; }
        }
      }
    }${!weath ? paint(false) : fray ? `
    // worn here? (the field's G channel: only the fraying paving's own wear)
    float wf = textureLod(stWear, (p - stGridO) / (${CELL.toFixed(2)} * stGridN), 0.0).g;
    if (wf > 0.2 || (bestI >= 0.0 && mod(floor(stTx(bestI, 1).w / 1024.0), 32.0) / 31.0 > 0.08)) {${ground}${paint(true)}
    } else {${paint(false)}
    }` : `
    float wf = textureLod(stWear, (p - stGridO) / (${CELL.toFixed(2)} * stGridN), 0.0).r;${ground}${paint(true)}`}
  }
`;
};

/** The weathered painting of a stone (stoneFrag), for a weathered or fraying floor. */
const PAINT_W = (matId: number, SHEET: Sheet, fray: boolean, FS: string) => { const weath = true; return `      stLaid = 1.0;
      vec4 h0 = stTx(bestI, 0), h1 = stTx(bestI, 1);
      // its tone: a palette colour, lighter or darker and a little warmer or cooler, as in the proof
      float r1 = stHash(bestI), r2 = stHash(bestI + 17.0), r3 = stHash(bestI + 31.0), r4 = stHash(bestI + 47.0);
      vec3 pal = stPal[int(r1 * 5.999)];
      float lum = 1.0 + (r2 * 2.0 - 1.0) * stK.x, warm = (r3 * 2.0 - 1.0) * stK.x * 0.5;
      vec3 col = pal * lum * vec3(1.0 + warm, 1.0, 1.0 - warm);
      // painted grain: one cell of the sheet laid along the stone, as a multiplier round 1
      vec2 d = p - h0.xy;
      vec2 uv = clamp(vec2(dot(d, h0.zw) / h1.x, dot(d, vec2(-h0.w, h0.z)) / h1.y) * 0.42 + 0.5, 0.04, 0.96);
      float fl = floor(r4 * 4.0);
      if (mod(fl, 2.0) > 0.5) uv.x = 1.0 - uv.x;
      if (fl > 1.5) uv.y = 1.0 - uv.y;
      int cellN = int(stHash(bestI + 61.0) * ${SHEET.n}.0 - 0.001);
      vec2 suv = (vec2(float(cellN % ${SHEET.cols}), float(cellN / ${SHEET.cols})) + uv) / vec2(${SHEET.cols}.0, ${SHEET.rows}.0);
      vec2 sg = 0.42 / vec2(${SHEET.cols}.0, ${SHEET.rows}.0);
      vec2 sgx = vec2(dot(stDx, h0.zw) / h1.x, dot(stDx, vec2(-h0.w, h0.z)) / h1.y) * sg, sgy = vec2(dot(stDy, h0.zw) / h1.x, dot(stDy, vec2(-h0.w, h0.z)) / h1.y) * sg;
      vec3 tex = textureGrad(stSheet, vec2(suv.x, 1.0 - suv.y), sgx, sgy).rgb;
      vec3 gr = tex / max(stMean[cellN], vec3(0.01));${weath && !fray ? `
      gr = mix(vec3(dot(gr, vec3(0.3, 0.59, 0.11))), gr, 0.35);   // (the sheet's grain mostly in value, not hue: no teal cast; why: code/2026-12-16-calmer-roads)` : ''}
      col *= 1.0 + (gr - 1.0) * stK.z;
      // an inlay's stone (tess_layout.py inlays(): k 1 a band's lighter stone, k 2 a medallion's warm boss), its grain kept faint
      float inl = floor(h1.w / ${INLAY_K.toFixed(1)});
      if (inl > 0.5) col = ${INLAY_COLOR} * (1.0 + (lum - 1.0) * 0.5) * (1.0 + (gr - 1.0) * 0.3);
      col *= 1.0 + 0.07 * (stNoise(p / 1.6) * 2.0 - 1.0);   // broad, soft change over the ground
      // the joint, and the bevel: depth into the stone, rounded over across stK.y
      // (the joint a little wider than the cut's, so it reads at the game camera as the proof's does)
      float depth = -bestE - ${MORTAR.toFixed(3)}, aa = (abs(dot(bestDir, stDx)) + abs(dot(bestDir, stDy))) * 1.2 + 0.002, wb = stK.y * 1.8;
      float k = smoothstep(-aa, aa, depth);
      float ao = mix(1.0, clamp(depth / (wb * (stLJ > 0.5 ? 1.2 : 1.6)), 0.0, 1.0), stLJ > 0.5 ? 0.11 : 0.16);   // (light joints: a thin, soft rim shadow)${weath ? `${fray ? `
      vec3 colP = col;` : ''}
      // variation over the road: broad drifts of tone and warmth, and now and then an odd stone, a repair in other stone (look: drift, odd)
      col *= (1.0 + stLk2.z * 0.45 * (stNoise(p * 0.21 + 40.0) - 0.5)) * mix(vec3(1.0), vec3(1.07, 1.0, 0.9), stLk2.z * stNoise(p * 0.13 + 70.0));
      if (inl < 2.5 && stHash(bestI + 101.0) < stLk2.w) col *= mix(vec3(0.74, 0.72, 0.72), vec3(1.16, 1.0, 0.84), stHash(bestI + 103.0));
      // a crack across some stones, one side sunk a little (look: crack)
      float crk = 0.0, cr = stHash(bestI + 83.0);
      float rdl = inl > 2.5 ? 0.2 : 1.0;   // (a roundel: no cracks, and a trace of the dust and drifts)
      if (rdl > 0.5 && cr < stLk3.z * (0.12 + 0.6 * sw)) {
        vec2 cn = vec2(cos(cr * 400.0), sin(cr * 400.0));
        float cd = dot(d, cn) - (stHash(bestI + 91.0) - 0.5) * min(h1.x, h1.y) * 0.9 + (stNoise(p * 13.0 + bestI) - 0.5) * 0.06;
        float cw = 0.006 + 0.012 * sw;
        crk = (1.0 - smoothstep(cw, cw + aa, abs(cd))) * k;
        col *= cd > 0.0 ? 0.9 : 1.0;
      }
      col *= 1.0 - 0.3 * smoothstep(-0.12, 0.0, bury);   // soil-stained where the drift is about to cover it
      // stains, then moss creeping in over the rim in patches (more on worn stones and toward the lawn)
      float mn = stNoise(p * 5.0 + 3.0) * 0.6 + stNoise(p * 1.6) * 0.4;
      col *= 1.0 - min(0.85, 0.2 * stLk.z * smoothstep(0.45, 0.9, stNoise(p * 2.7 + 7.0)) * (0.4 + 0.6 * sw));
      // dust: earth carried onto the stones by feet, in patches, most toward the lawn (docs/reference/dirt/d5-joints.jpg)
      col = mix(col, earth * 1.08, rdl * min(0.9, 0.5 * stLk.y) * smoothstep(0.25, 0.75, wf + (stNoise(p * 0.9 + 4.0) - 0.5) * 0.7) * smoothstep(0.35, 0.65, stNoise(p * 3.1 + 9.0)));
      vec3 moss = mix(lawnC, vec3(dot(lawnC, vec3(0.3, 0.59, 0.11))), 0.35) * vec3(0.66, 0.76, 0.5);
      float rim = 1.0 - clamp(depth / 0.1, 0.0, 1.0);
      col = mix(col, moss, rdl * min(0.95, 0.85 * stLk.x) * smoothstep(0.5, 0.8, mn + 0.4 * max(sw, wf) + 0.25 * max(stLk.x - 1.0, 0.0)) * rim);
${STONE_STYLES[STONE_MATS[matId]]?.fray === 'sand' ? `      // windblown sand lying thin over the stones in drifts that cross them, feathered at its edges, streaked along the wind
      vec2 sW = vec2(0.93, 0.37); float sq = dot(p, sW), sr = dot(p, vec2(-sW.y, sW.x));
      float sd = stNoise(vec2(sq * 0.55, sr * 1.3) + 17.0) * 0.6 + stNoise(p * 2.6 + 3.0) * 0.25 + stNoise(vec2(sq * 3.0, sr * 9.0)) * 0.15;
      col = mix(col, lawnC * 1.02, rdl * 0.9 * smoothstep(0.5, 0.72, sd + 0.25 * wf));
` : ''}      // the joint: dark earth, or grass and moss in patches, fading out into the ground past the stone
      vec3 jointC = mix(ground * 0.6, moss * 0.85, smoothstep(0.48, 0.72, mn + wf * 0.4));   // (mostly warm earth: the joints read too green)
      if (stLJ > 0.5) jointC = mix(jointC, stJoint * (0.88 + 0.16 * stNoise(p * 2.3 + 13.0)), 0.92 * (1.0 - 0.85 * smoothstep(0.4, 0.85, wf)));   // (pale mortar, a little uneven, going to earth and moss where worn toward the lawn)
      else jointC = mix(jointC, stJoint * (0.9 + 0.2 * mn), stLk2.y);   // (a style's mortar or sand: stone_styles.py)
      jointC = mix(jointC, ground, smoothstep(0.03, 0.12, bestE));${fray ? `
      col = mix(colP, col, fs); jointC = mix(stJoint * (stLJ > 0.5 ? 0.88 + 0.16 * stNoise(p * 2.3 + 13.0) : 1.0), jointC, fs); crk *= fs;   // (the plain painting's own mortar where unworn: no seam where the worn half starts)` : ''}
      diffuseColor.rgb = mix(jointC, col * ao, k);
      diffuseColor.rgb = mix(diffuseColor.rgb, jointC * 0.8, crk);` : `
      diffuseColor.rgb = mix(stJoint, col * ao, k);`}
      float bev = clamp(depth / wb, 0.0, 1.0);
      float slope = k * (1.0 - bev) * (1.0 - bev) * (stLJ > 0.5 ? 1.8 : 2.2);   // steepest at the stone's edge, flat on its face
      stNrm = normalize(vec3(bestDir.x * slope, 1.0, bestDir.y * slope));${weath ? `
      // worn stones sit unevenly, each tipped its own way (look: tilt)
      stNrm = normalize(stNrm + vec3(stHash(bestI + 5.0) - 0.5, 0.0, stHash(bestI + 9.0) - 0.5) * stLk3.w * (0.1 + 0.3 * sw) * ${FS});` : ''}`; };
/** The plain painting of a stone (stoneFrag). */
const PAINT_P = (mat: number, SHEET: Sheet) => { const weath = false, fray = false, FS = '1.0', matId = -1, L = lightJ(mat); return `      stLaid = 1.0;
      vec4 h0 = stTx(bestI, 0), h1 = stTx(bestI, 1);
      // its tone: a palette colour, lighter or darker and a little warmer or cooler, as in the proof
      float r1 = stHash(bestI), r2 = stHash(bestI + 17.0), r3 = stHash(bestI + 31.0), r4 = stHash(bestI + 47.0);
      vec3 pal = stPal[int(r1 * 5.999)];
      float lum = 1.0 + (r2 * 2.0 - 1.0) * stK.x, warm = (r3 * 2.0 - 1.0) * stK.x * 0.5;
      vec3 col = pal * lum * vec3(1.0 + warm, 1.0, 1.0 - warm);
      // painted grain: one cell of the sheet laid along the stone, as a multiplier round 1
      vec2 d = p - h0.xy;
      vec2 uv = clamp(vec2(dot(d, h0.zw) / h1.x, dot(d, vec2(-h0.w, h0.z)) / h1.y) * 0.42 + 0.5, 0.04, 0.96);
      float fl = floor(r4 * 4.0);
      if (mod(fl, 2.0) > 0.5) uv.x = 1.0 - uv.x;
      if (fl > 1.5) uv.y = 1.0 - uv.y;
      int cellN = int(stHash(bestI + 61.0) * ${SHEET.n}.0 - 0.001);
      vec2 suv = (vec2(float(cellN % ${SHEET.cols}), float(cellN / ${SHEET.cols})) + uv) / vec2(${SHEET.cols}.0, ${SHEET.rows}.0);
      vec2 sg = 0.42 / vec2(${SHEET.cols}.0, ${SHEET.rows}.0);
      vec2 sgx = vec2(dot(stDx, h0.zw) / h1.x, dot(stDx, vec2(-h0.w, h0.z)) / h1.y) * sg, sgy = vec2(dot(stDy, h0.zw) / h1.x, dot(stDy, vec2(-h0.w, h0.z)) / h1.y) * sg;
      vec3 tex = textureGrad(stSheet, vec2(suv.x, 1.0 - suv.y), sgx, sgy).rgb;
      vec3 gr = tex / max(stMean[cellN], vec3(0.01));${weath && !fray ? `
      gr = mix(vec3(dot(gr, vec3(0.3, 0.59, 0.11))), gr, 0.35);   // (the sheet's grain mostly in value, not hue: no teal cast; why: code/2026-12-16-calmer-roads)` : ''}
      col *= 1.0 + (gr - 1.0) * stK.z;
      // an inlay's stone (tess_layout.py inlays(): k 1 a band's lighter stone, k 2 a medallion's warm boss), its grain kept faint
      float inl = floor(h1.w / ${INLAY_K.toFixed(1)});
      if (inl > 0.5) col = ${INLAY_COLOR} * (1.0 + (lum - 1.0) * 0.5) * (1.0 + (gr - 1.0) * 0.3);
      col *= 1.0 + 0.07 * (stNoise(p / 1.6) * 2.0 - 1.0);   // broad, soft change over the ground
      // the joint, and the bevel: depth into the stone, rounded over across stK.y
      // (the joint a little wider than the cut's, so it reads at the game camera as the proof's does)
      float depth = -bestE - ${MORTAR.toFixed(3)}, aa = (abs(dot(bestDir, stDx)) + abs(dot(bestDir, stDy))) * 1.2 + 0.002, wb = stK.y * 1.8;
      float k = smoothstep(-aa, aa, depth);
      float ao = ${L ? '0.89 + 0.11' : '0.84 + 0.16'} * clamp(depth / (wb * ${L ? '1.2' : '1.6'}), 0.0, 1.0);   // (light joints: a thin, soft rim shadow)${weath ? `${fray ? `
      vec3 colP = col;` : ''}
      // variation over the road: broad drifts of tone and warmth, and now and then an odd stone, a repair in other stone (look: drift, odd)
      col *= (1.0 + stLk2.z * 0.45 * (stNoise(p * 0.21 + 40.0) - 0.5)) * mix(vec3(1.0), vec3(1.07, 1.0, 0.9), stLk2.z * stNoise(p * 0.13 + 70.0));
      if (inl < 2.5 && stHash(bestI + 101.0) < stLk2.w) col *= mix(vec3(0.74, 0.72, 0.72), vec3(1.16, 1.0, 0.84), stHash(bestI + 103.0));
      // a crack across some stones, one side sunk a little (look: crack)
      float crk = 0.0, cr = stHash(bestI + 83.0);
      float rdl = inl > 2.5 ? 0.2 : 1.0;   // (a roundel: no cracks, and a trace of the dust and drifts)
      if (rdl > 0.5 && cr < stLk3.z * (0.12 + 0.6 * sw)) {
        vec2 cn = vec2(cos(cr * 400.0), sin(cr * 400.0));
        float cd = dot(d, cn) - (stHash(bestI + 91.0) - 0.5) * min(h1.x, h1.y) * 0.9 + (stNoise(p * 13.0 + bestI) - 0.5) * 0.06;
        float cw = 0.006 + 0.012 * sw;
        crk = (1.0 - smoothstep(cw, cw + aa, abs(cd))) * k;
        col *= cd > 0.0 ? 0.9 : 1.0;
      }
      col *= 1.0 - 0.3 * smoothstep(-0.12, 0.0, bury);   // soil-stained where the drift is about to cover it
      // stains, then moss creeping in over the rim in patches (more on worn stones and toward the lawn)
      float mn = stNoise(p * 5.0 + 3.0) * 0.6 + stNoise(p * 1.6) * 0.4;
      col *= 1.0 - min(0.85, 0.2 * stLk.z * smoothstep(0.45, 0.9, stNoise(p * 2.7 + 7.0)) * (0.4 + 0.6 * sw));
      // dust: earth carried onto the stones by feet, in patches, most toward the lawn (docs/reference/dirt/d5-joints.jpg)
      col = mix(col, earth * 1.08, rdl * min(0.9, 0.5 * stLk.y) * smoothstep(0.25, 0.75, wf + (stNoise(p * 0.9 + 4.0) - 0.5) * 0.7) * smoothstep(0.35, 0.65, stNoise(p * 3.1 + 9.0)));
      vec3 moss = mix(lawnC, vec3(dot(lawnC, vec3(0.3, 0.59, 0.11))), 0.35) * vec3(0.66, 0.76, 0.5);
      float rim = 1.0 - clamp(depth / 0.1, 0.0, 1.0);
      col = mix(col, moss, rdl * min(0.95, 0.85 * stLk.x) * smoothstep(0.5, 0.8, mn + 0.4 * max(sw, wf) + 0.25 * max(stLk.x - 1.0, 0.0)) * rim);
${STONE_STYLES[STONE_MATS[matId]]?.fray === 'sand' ? `      // windblown sand lying thin over the stones in drifts that cross them, feathered at its edges, streaked along the wind
      vec2 sW = vec2(0.93, 0.37); float sq = dot(p, sW), sr = dot(p, vec2(-sW.y, sW.x));
      float sd = stNoise(vec2(sq * 0.55, sr * 1.3) + 17.0) * 0.6 + stNoise(p * 2.6 + 3.0) * 0.25 + stNoise(vec2(sq * 3.0, sr * 9.0)) * 0.15;
      col = mix(col, lawnC * 1.02, rdl * 0.9 * smoothstep(0.5, 0.72, sd + 0.25 * wf));
` : ''}      // the joint: dark earth, or grass and moss in patches, fading out into the ground past the stone
      vec3 jointC = mix(ground * 0.6, moss * 0.85, smoothstep(0.48, 0.72, mn + wf * 0.4));   // (mostly warm earth: the joints read too green)
      ${L ? `jointC = mix(jointC, stJoint * (0.88 + 0.16 * stNoise(p * 2.3 + 13.0)), 0.92 * (1.0 - 0.85 * smoothstep(0.4, 0.85, wf)));   // (pale mortar, a little uneven, going to earth and moss where worn toward the lawn)` : `jointC = mix(jointC, stJoint * (0.9 + 0.2 * mn), stLk2.y);   // (a style's mortar or sand: stone_styles.py)`}
      jointC = mix(jointC, ground, smoothstep(0.03, 0.12, bestE));${fray ? `
      col = mix(colP, col, fs); jointC = mix(${L ? 'stJoint * (0.88 + 0.16 * stNoise(p * 2.3 + 13.0))' : 'stJoint'}, jointC, fs); crk *= fs;   // (the plain painting's own mortar where unworn: no seam where the worn half starts)` : ''}
      diffuseColor.rgb = mix(jointC, col * ao, k);
      diffuseColor.rgb = mix(diffuseColor.rgb, jointC * 0.8, crk);` : `
      diffuseColor.rgb = mix(stJoint${L ? ' * (0.88 + 0.16 * stNoise(p * 2.3 + 13.0))' : ''}, col * ao, k);`}
      float bev = clamp(depth / wb, 0.0, 1.0);
      float slope = k * (1.0 - bev) * (1.0 - bev) * ${L ? '1.8' : '2.2'};   // steepest at the stone's edge, flat on its face
      stNrm = normalize(vec3(bestDir.x * slope, 1.0, bestDir.y * slope));${weath ? `
      // worn stones sit unevenly, each tipped its own way (look: tilt)
      stNrm = normalize(stNrm + vec3(stHash(bestI + 5.0) - 0.5, 0.0, stHash(bestI + 9.0) - 0.5) * stLk3.w * (0.1 + 0.3 * sw) * ${FS});` : ''}`; };

/**
 * The program key of a laid floor's code: its text, hashed, so floors whose code is the same share a program (five of the
 * weathered ones differ only in uniforms) and one whose code differs never does. Without the map's
 * kind of ground (groundKey has it): this is taken once, as the floor's material is made. why: code/2026-12-22-ground-programs
 */
export const stoneKey = (matId: number, declOnly = false): string => {
  let h = 0; const s = stoneDecl(matId).replace(groundKindGlsl(), '') + (declOnly ? '' : stoneFrag(matId));
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};
