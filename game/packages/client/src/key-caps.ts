/**
 * Keys drawn as pictures, for prompts you take in at a glance in the middle of a fight
 * (why: design/2026-11-12-key-prompts-as-pictures): a Fire rune's key is a cap with the Fire symbol and a big F
 * on it, Shift a wide cap, the mouse a mouse with the button to press lit. Between them an arrow (then) or a plus
 * (together). The presses play in order, over and over: each cap dips and lights as it's pressed; one to hold stays
 * down while a bar under it fills.
 */
import * as X from './art/px';
import type { Ctx } from './art/px';
import { runeKeys } from './rune-keys';

export type Key = 'fire' | 'water' | 'cold' | 'lightning' | 'earth' | 'life' | 'shield' | 'sigil' | 'arcane' | 'shift' | 'space' | 'rmb' | 'lmb' | 'x' | 'circle' | 'you';
export type Token = { key: Key; hold?: boolean } | 'then' | 'plus';

const CAP_H = 16, GAP = 3;
const CAP_W: Record<Key, number> = { fire: 17, water: 17, cold: 17, lightning: 17, earth: 17, life: 17, shield: 17, sigil: 17, arcane: 17, shift: 33, space: 34, rmb: 14, lmb: 14, x: 15, circle: 22, you: 17 };
const SEP_W = 9;
/** Seconds each press is shown for: a tap, and a hold. And a rest before it starts over. */
const TAP = 0.42, HOLD = 1.1, REST = 0.7;

const widthOf = (t: Token): number => (t === 'then' || t === 'plus' ? SEP_W : CAP_W[t.key]);
/** How wide a row of tokens is, art px. */
export const rowWidth = (row: readonly Token[]): number => row.reduce((s, t) => s + widthOf(t) + GAP, -GAP);

/** Each key's press: keys joined by a plus are one press (together); every other key is a press of its own, in order. */
function groupsOf(row: readonly Token[]): number[] {
  const g: number[] = [];
  let n = -1, joined = false;
  for (const tok of row) {
    if (tok === 'plus') { joined = true; continue; }
    if (tok === 'then') { joined = false; continue; }
    if (!joined || n < 0) n++;
    g.push(n); joined = false;
  }
  return g;
}

/** Which press is showing at time t, and how far into it (0..1); a press with a key to hold lasts longer. */
function pressAt(row: readonly Token[], t: number): { group: number; k: number } {
  const keys = row.filter((tok): tok is { key: Key; hold?: boolean } => typeof tok === 'object'), gs = groupsOf(row);
  const len: number[] = [];
  keys.forEach((k, i) => { len[gs[i]] = Math.max(len[gs[i]] ?? 0, k.hold ? HOLD : TAP); });
  const total = len.reduce((a, b) => a + b, 0) + REST;
  let u = ((t % total) + total) % total;
  for (let i = 0; i < len.length; i++) { if (u < len[i]) return { group: i, k: u / len[i] }; u -= len[i]; }
  return { group: -1, k: 0 };
}

/** Draws a row of tokens with its left edge at x, its caps' tops at y. `press`: all up and still (soon), or its first press down and lit (now), rather than playing in order. Returns its width. */
export function drawKeys(c: Ctx, row: readonly Token[], x: number, y: number, t: number, press?: 'soon' | 'now'): number {
  const at = press ? { group: press === 'now' ? 0 : -1, k: 0 } : pressAt(row, t), gs = groupsOf(row);
  let n = 0, px = x;
  for (const tok of row) {
    if (tok === 'then') { arrow(c, px, y + CAP_H / 2); px += SEP_W + GAP; continue; }
    if (tok === 'plus') { plus(c, px, y + CAP_H / 2); px += SEP_W + GAP; continue; }
    const down = at.group === gs[n++];
    cap(c, tok, px, y, down, down && tok.hold ? at.k : down ? 1 : 0, t);
    px += CAP_W[tok.key] + GAP;
  }
  return px - x - GAP;
}

/** How brightly a possession circle beats at t (s), 0..1: a quick swell and a slow fall. The prompt's and the ground's are the same. */
export const circleBeat = (t: number): number => { const u = (((t / 1.3) % 1) + 1) % 1; return u < 0.25 ? Math.sin((u / 0.25) * Math.PI / 2) : (1 - (u - 0.25) / 0.75) ** 1.6; };

const OUT = '#0a0810', FACE = '#2a2638', FACE_DOWN = '#4a3020', TOP = '#4a4460', SIDE = '#16131f', LIT = '#ffb040', INK = '#e8e4f0';

function cap(c: Ctx, tok: { key: Key; hold?: boolean }, x: number, y: number, down: boolean, fill: number, t: number): void {
  const w = CAP_W[tok.key], dy = down ? 1 : 0;
  if (tok.key === 'rmb' || tok.key === 'lmb') { mouse(c, x, y, down, fill, !!tok.hold, tok.key === 'lmb'); return; }
  if (tok.key === 'circle') { circle(c, x, y, t); return; }
  if (tok.key === 'you') { onYou(c, x, y, down); return; }
  // the cap: an outline, its side showing under it (less when pressed), a bevelled face
  X.rect(c, x, y + dy, w, CAP_H - dy, OUT);
  X.rect(c, x + 1, y + CAP_H - 3, w - 2, 2, SIDE);
  X.rect(c, x + 1, y + 1 + dy, w - 2, CAP_H - 5, down ? FACE_DOWN : FACE);
  X.rect(c, x + 1, y + 1 + dy, w - 2, 1, down ? LIT : TOP);
  const fy = y + 1 + dy;
  if (tok.key === 'fire' || tok.key === 'water' || tok.key === 'cold' || tok.key === 'lightning' || tok.key === 'earth' || tok.key === 'sigil' || tok.key === 'life' || tok.key === 'shield' || tok.key === 'arcane') {
    const ch = runeKeys.keyOf(tok.key), fire = tok.key === 'fire', col = X.EL[tok.key];
    // its symbol, under a big letter; a wide letter would let only a blot of it through
    if (X.keyLetterW(ch) <= 3) X.icon(c, tok.key, x + Math.round(w / 2) - (fire ? 5 : 4), fy + (fire ? 1 : 2), down ? col[1] : col[2]);
    X.keyLetter(c, ch, x + Math.round(w / 2) - X.keyLetterW(ch), fy + 2, '#ffffff', OUT, 2);
  } else if (tok.key === 'space') {
    X.text(c, 'SPACE', x + 7, fy + 4, down ? LIT : INK);
  } else if (tok.key === 'shift') {
    // an outlined up arrow and SHIFT
    const ax = x + 5, ay = fy + 2;
    X.px(c, ax + 2, ay, INK); X.rect(c, ax + 1, ay + 1, 3, 1, INK); X.rect(c, ax, ay + 2, 5, 1, INK); X.rect(c, ax + 1, ay + 3, 3, 3, INK);
    X.text(c, 'SHIFT', x + 11, fy + 4, down ? LIT : INK);
  } else if (tok.key === 'x') {
    X.text(c, 'X', x + Math.round(w / 2) - 3, fy + 2, down ? LIT : '#ffffff', OUT, 2);
  }
  if (tok.hold) holdBar(c, x, y + CAP_H + 1, w, fill);
}

/** A mouse seen from above: a rounded body, its cord, one button dull and the one to press lit (brighter while pressed). */
function mouse(c: Ctx, x: number, y: number, down: boolean, fill: number, hold: boolean, left = false): void {
  const w = CAP_W.rmb, mid = x + Math.floor(w / 2), body = '#cfc9e6', shade = '#9a94b2';
  X.rect(c, mid, y - 2, 1, 3, '#8a8498'); // the cord
  // a rounded body, wider at the bottom
  X.rect(c, x + 2, y + 1, w - 4, 1, OUT); X.rect(c, x + 1, y + 2, w - 2, 1, OUT); X.rect(c, x, y + 3, w, CAP_H - 5, OUT);
  X.rect(c, x + 1, y + CAP_H - 2, w - 2, 1, OUT); X.rect(c, x + 2, y + CAP_H - 1, w - 4, 1, OUT);
  X.rect(c, x + 2, y + 2, w - 4, 1, body); X.rect(c, x + 1, y + 3, w - 2, CAP_H - 5, body); X.rect(c, x + 2, y + CAP_H - 2, w - 4, 1, shade);
  X.rect(c, x + 1, y + 9, w - 2, CAP_H - 11, shade);
  X.rect(c, mid, y + 2, 1, 7, OUT); X.rect(c, x + 1, y + 9, w - 2, 1, OUT); // the buttons' seams
  // the button to press: always orange, so it reads as the one; brighter and dipped while pressed
  const bx = left ? x + 1 : mid + 1, bw = left ? mid - x - 1 : Math.ceil(w / 2) - 2;
  X.rect(c, bx, y + 3 + (down ? 1 : 0), bw, 5 - (down ? 1 : 0), down ? LIT : '#c06a24');
  X.px(c, left ? mid - 1 : mid + 1, y + 2, down ? '#fff2c0' : '#e0903a');
  if (hold) holdBar(c, x, y + CAP_H + 1, w, fill);
}

/** The circle you stand in to possess a defence, as it lies on the ground (view3d/battery.ts): a broad ring of fire, beating, round a sprout. */
function circle(c: Ctx, x: number, y: number, t: number): void {
  const cx = x + 11, cy = y + 9, k = circleBeat(t), hot = k > 0.6 ? '#ffb060' : k > 0.25 ? '#ff7a2a' : '#e8481a', seed = '#ffe6b0';
  X.ring(c, cx, cy, 10, 5.5, hot); X.ring(c, cx, cy, 9, 4.8, '#ff5a1e'); X.ring(c, cx, cy, 8, 4.1, '#7a2410');
  X.rect(c, cx, cy - 1, 1, 4, seed); X.rect(c, cx - 4, cy - 2, 3, 1, seed); X.rect(c, cx - 3, cy - 1, 3, 1, seed); X.rect(c, cx + 2, cy - 2, 3, 1, seed); X.rect(c, cx + 1, cy - 1, 3, 1, seed);
}

/** Your own wizard, seen small, with the mouse's cursor on them: where to point. */
function onYou(c: Ctx, x: number, y: number, down: boolean): void {
  const robe = down ? '#ff6a50' : '#d8483a', gold = '#ffd860', skin = '#f0c8a0';
  // a pointed hat with its tip flopped over, a gold band and a wide brim
  X.rect(c, x + 3, y, 3, 1, robe); X.rect(c, x + 5, y + 1, 3, 2, robe); X.rect(c, x + 4, y + 3, 5, 1, robe);
  X.rect(c, x + 4, y + 4, 5, 1, gold); X.rect(c, x, y + 5, 13, 2, robe);
  // the face under it, and the robe flaring out
  X.rect(c, x + 3, y + 7, 7, 3, skin); X.px(c, x + 5, y + 8, OUT); X.px(c, x + 7, y + 8, OUT);
  X.rect(c, x + 3, y + 10, 7, 2, robe); X.rect(c, x + 2, y + 12, 9, 2, robe); X.rect(c, x + 1, y + 14, 11, 2, robe);
  // the cursor, over their middle
  for (let k = 0; k < 8; k++) X.rect(c, x + 8, y + 7 + k, k < 6 ? k + 2 : 5, 1, OUT);
  for (let k = 0; k < 5; k++) X.rect(c, x + 9, y + 9 + k, k + 1, 1, '#ffffff');
  X.rect(c, x + 11, y + 14, 3, 3, OUT); X.rect(c, x + 12, y + 14, 1, 2, '#ffffff');
}

function holdBar(c: Ctx, x: number, y: number, w: number, k: number): void {
  X.rect(c, x, y, w, 3, OUT);
  if (k > 0) X.rect(c, x + 1, y + 1, Math.max(1, Math.round((w - 2) * Math.min(1, k))), 1, LIT);
}

function arrow(c: Ctx, x: number, y: number): void {
  X.rect(c, x + 1, y - 1, 5, 2, '#8a8498'); X.rect(c, x + 5, y - 3, 1, 6, '#8a8498'); X.rect(c, x + 6, y - 2, 1, 4, '#8a8498'); X.rect(c, x + 7, y - 1, 1, 2, '#8a8498');
}

function plus(c: Ctx, x: number, y: number): void {
  X.rect(c, x + 2, y - 1, 5, 2, '#8a8498'); X.rect(c, x + 3.5, y - 2.5, 2, 5, '#8a8498');
}
