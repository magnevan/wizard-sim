/**
 * Crisp pixel primitives, ported from the pixel game. Everything is drawn into
 * low-res canvases in whole art pixels (fillRect on integers, own scanline fills, no
 * anti-aliasing), so everything sits on the same grid. Translucency is
 * ordered dither, never alpha blending, so it stays pixel art at any integer scale.
 */

/** A 2D context that remembers its last fillStyle: parsing it is the hot path for tiny rects. */
export type Ctx = CanvasRenderingContext2D & { _fs?: string | CanvasPattern | null };
export type Ramp = readonly string[];

const R = Math.round;
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const bay = (x: number, y: number): number => BAYER[(x & 3) + ((y & 3) << 2)];

/** A CPU-side canvas (getImageData and drawImage between canvases stay off the GPU). */
export function canvas(w: number, h: number): { c: HTMLCanvasElement; x: Ctx } {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }) as Ctx;
  x.imageSmoothingEnabled = false;
  return { c, x };
}

const ok = (...v: number[]) => { for (const n of v) if (!Number.isFinite(n) || Math.abs(n) > 1e5) return false; return true; };

/** Anything that sets fillStyle directly must go through fs() too (or reset c._fs = null). */
export function fs(c: Ctx, col: string): void { if (c._fs !== col) { c.fillStyle = col; c._fs = col; } }
export function rect(c: Ctx, x: number, y: number, w: number, h: number, col: string): void { fs(c, col); c.fillRect(R(x), R(y), R(w), R(h)); }

/**
 * Ordered dither as a fill style: the 4x4 Bayer tile in `col`, lit where `a > bay(x, y)`. Patterns sit on the
 * context's coordinate origin, as bay() does, so filling a span with one lights exactly the pixels a loop of 1x1
 * fills would, in one call (thousands of tiny fills were the effects' main cost). False when it lights nothing;
 * at full strength it's the plain colour.
 */
const ditherPats = new Map<string, CanvasPattern>();
let patCtx: CanvasRenderingContext2D | null = null;
function tilePattern(key: string, col: string, on: (i: number, j: number) => boolean): CanvasPattern {
  let p = ditherPats.get(key);
  if (!p) {
    // a CPU canvas, like the ones it fills (a GPU-backed tile is read back at every fill)
    const { c: t, x } = canvas(4, 4);
    x.fillStyle = col;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (on(i, j)) x.fillRect(i, j, 1, 1);
    patCtx ??= x;
    p = patCtx.createPattern(t, 'repeat')!;
    ditherPats.set(key, p);
  }
  return p;
}
/**
 * A pattern fill costs more to set up than a 1x1 fill but no more for a long span, so an ellipse narrower than this
 * (rx, px) keeps the 1x1 fills: the crossover measured in Chrome's software canvas.
 */
const PATTERN_FROM = 8;
export function dither(c: Ctx, col: string, a: number): boolean {
  let level = 0;
  for (let i = 0; i < 16; i++) if (a > BAYER[i]) level++;
  if (level === 0) return false;
  if (level === 16) { fs(c, col); return true; }
  const p = tilePattern(col + '/' + level, col, (i, j) => a > BAYER[i + (j << 2)]);
  if (c._fs !== p) { c.fillStyle = p; c._fs = p; }
  return true;
}

/** Filled ellipse by rows; with a < 1 it is ordered-dithered. */
export function ellipse(c: Ctx, cx: number, cy: number, rx: number, ry: number, col: string, a = 1): void {
  if (!ok(cx, cy, rx, ry) || ry > 2000) return;
  const y0 = R(cy), iry = Math.max(0, R(ry)), irx = Math.max(0, rx);
  // dithered: a pattern per row when wide, else pixel by pixel (the same pixels either way)
  const byPx = a < 1 && irx < PATTERN_FROM;
  if (a >= 1 || byPx) fs(c, col);
  else if (!dither(c, col, a)) return;
  for (let dy = -iry; dy <= iry; dy++) {
    const k = iry ? dy / (ry + 0.5) : 0, hw = irx * Math.sqrt(Math.max(0, 1 - k * k));
    const xa = R(cx - hw), xb = R(cx + hw);
    if (!byPx) { c.fillRect(xa, y0 + dy, Math.max(1, xb - xa), 1); continue; }
    for (let x = xa; x < Math.max(xa + 1, xb); x++) if (a > bay(x, y0 + dy)) c.fillRect(x, y0 + dy, 1, 1);
  }
}

/** 1 px ellipse outline, optionally dithered and partial (from..to in radians). */
export function ring(c: Ctx, cx: number, cy: number, rx: number, ry: number, col: string, a = 1, from = 0, to = Math.PI * 2): void {
  if (a <= 0 || !ok(cx, cy, rx, ry, from, to)) return;
  fs(c, col);
  const n = Math.max(12, Math.ceil((rx + ry) * 3));
  let lx = 1e9, ly = 1e9;
  for (let i = 0; i <= n; i++) {
    const th = from + (to - from) * (i / n), x = R(cx + Math.cos(th) * rx), y = R(cy + Math.sin(th) * ry);
    if (x === lx && y === ly) continue;
    lx = x; ly = y;
    if (a >= 1 || a > bay(x, y)) c.fillRect(x, y, 1, 1);
  }
}

/** The 3x5 font (upper case, digits, a few signs). */
export const FONT: Record<string, string> = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
  P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
  4: '101101111001001', 5: '111100110001110', 6: '011100110101010', 7: '111001010010010', 8: '010101010101010',
  9: '010101011001110', '+': '000010111010000', '-': '000000111000000', '.': '000000000000010', ' ': '000000000000000',
  '/': '001001010100100', '!': '010010010000010', '×': '000101010101000', ':': '000010000010000', '_': '000000000000111', '(': '001010010010001', ')': '100010010010100', ',': '000000000010100', '%': '101001010100101',
  '?': '110001010000010', "'": '010010000000000', '`': '100010000000000', '>': '100010001010100', '<': '001010100010001',
  ';': '000010000010100', '=': '000111000111000', '#': '101111101111101', '"': '101101000000000', '·': '000000010000000',
};
/** Upper-cases text for the 3x5 font: curly quotes and dashes to plain ones, an ellipsis to three dots, anything else it lacks to a space. */
export const fontText = (s: string): string =>
  [...s.toUpperCase().replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/…/g, '...')].map((ch) => (FONT[ch] ? ch : ' ')).join('');
/** Draws text in the 3x5 font; returns its width. shadow draws a 1 px outline round it. */
export function text(c: Ctx, str: string, x: number, y: number, col: string, shadowCol?: string, k = 1): number {
  const s = str.toUpperCase();
  const draw = (ox: number, oy: number, cc: string) => {
    fs(c, cc);
    for (let j = 0; j < s.length; j++) {
      const g = FONT[s[j]] ?? FONT[' '];
      for (let i = 0; i < 15; i++) if (g[i] === '1') c.fillRect(R(x) + (j * 4 + (i % 3)) * k + ox, R(y) + ((i / 3) | 0) * k + oy, k, k);
    }
  };
  if (shadowCol) for (const [ox, oy] of [[1, 1], [0, 1], [1, 0], [-1, 0], [0, -1]]) draw(ox, oy, shadowCol);
  draw(0, 0, col);
  return (s.length * 4 - 1) * k;
}

/** Element ramps, brightest first (the Battlefield's). */
export const EL: Record<string, Ramp> = {
  fire: ['#fff4c0', '#ffd860', '#ff9a30', '#ff5a20', '#c8302a', '#6a1a20'],
  arcane: ['#ffffff', '#ffc0e0', '#ff6ab0', '#ff2d8a', '#a01e6a', '#4a1450'],
  water: ['#e0f6ff', '#8ad0ff', '#3a98ff', '#1a5ec0', '#163a7a'],
  cold: ['#ffffff', '#e0ffff', '#9ff4ff', '#4ad0f4', '#2080c8', '#163e7a'],
  lightning: ['#ffffff', '#efe4ff', '#c4a4ff', '#8a5af0', '#4a2aa0'],
  shield: ['#fffbe0', '#ffe68a', '#ffc83a', '#c8901a', '#6a4a10'],
  earth: ['#e0c8a0', '#b8946a', '#8a6a48', '#5a4430', '#33261c'],
  life: ['#e8ffd8', '#9af07a', '#46c450', '#1e7a34', '#0e3a1e'],
  steam: ['#ffffff', '#e4e8f0', '#b8c0d0', '#8a90a8', '#5c6278'],
  sigil: ['#fbe0ff', '#ec8cff', '#d400ff', '#9a00c4', '#5c0080', '#30004a'],
  // Ice: glassier than Cold's frost, white to a deep glacial teal-blue (the rune's own look; its effects can key on it)
  ice: ['#ffffff', '#eefcff', '#c2ecf6', '#80c8e4', '#4890c0', '#22507c'],
};
export const LIFE: Ramp = ['#ffffff', '#f2ffe8', '#c8fab0', '#8ef07e', '#46c450', '#1e7a34'];
export const FROST: Ramp = ['#ffffff', '#e8ffff', '#a8f2ff', '#5ad4f4', '#2a8ccc'];

export interface TeamPal { main: string; light: string; dark: string; deep: string; trim: string; name: string }
/** Robes per seat: Red, Blue, Gold, Violet. */
export const TEAMS: TeamPal[] = [
  { main: '#d23440', light: '#f2666a', dark: '#7e1a2a', deep: '#4a1020', trim: '#f4c44a', name: 'Red' },
  { main: '#2f6ad6', light: '#64a0f6', dark: '#1a3a86', deep: '#10204a', trim: '#d8ecfa', name: 'Blue' },
  { main: '#dca22a', light: '#f8d26a', dark: '#8a5c14', deep: '#4a300c', trim: '#fff4cc', name: 'Gold' },
  { main: '#8048d0', light: '#ac80f0', dark: '#46267e', deep: '#28143e', trim: '#e6d8ff', name: 'Violet' },
];

/** An enemy wizard's robe, which no player has: soot with a red band. */
export const RIVAL_ROBE: TeamPal = { main: '#3b3f4c', light: '#78808f', dark: '#1d2029', deep: '#101219', trim: '#d8402c', name: 'Soot' };
/** The robe of a wizard's palette number: a seat's, or from TEAMS.length on an enemy's. */
export const robeOf = (pal: number): TeamPal => TEAMS[pal] ?? RIVAL_ROBE;

