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

export type Key = 'fire' | 'life' | 'shield' | 'sigil' | 'shift' | 'space' | 'rmb' | 'lmb' | 'x' | 'circle';
export type Token = { key: Key; hold?: boolean } | 'then' | 'plus';

const CAP_H = 16, GAP = 3;
const CAP_W: Record<Key, number> = { fire: 17, life: 17, shield: 17, sigil: 17, shift: 33, space: 34, rmb: 14, lmb: 14, x: 15, circle: 22 };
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

/** Draws a row of tokens with its left edge at x, its caps' tops at y. `press`: all up and dimmed (soon), or its first press down and lit (now), rather than playing in order. Returns its width. */
export function drawKeys(c: Ctx, row: readonly Token[], x: number, y: number, t: number, press?: 'soon' | 'now'): number {
  if (press === 'soon') c.globalAlpha = 0.6;
  const at = press ? { group: press === 'now' ? 0 : -1, k: 0 } : pressAt(row, t), gs = groupsOf(row);
  let n = 0, px = x;
  for (const tok of row) {
    if (tok === 'then') { arrow(c, px, y + CAP_H / 2); px += SEP_W + GAP; continue; }
    if (tok === 'plus') { plus(c, px, y + CAP_H / 2); px += SEP_W + GAP; continue; }
    const down = at.group === gs[n++];
    cap(c, tok, px, y, down, down && tok.hold ? at.k : down ? 1 : 0, t);
    px += CAP_W[tok.key] + GAP;
  }
  if (press === 'soon') c.globalAlpha = 1;
  return px - x - GAP;
}

const OUT = '#0a0810', FACE = '#2a2638', FACE_DOWN = '#4a3020', TOP = '#4a4460', SIDE = '#16131f', LIT = '#ffb040', INK = '#e8e4f0';

function cap(c: Ctx, tok: { key: Key; hold?: boolean }, x: number, y: number, down: boolean, fill: number, t: number): void {
  const w = CAP_W[tok.key], dy = down ? 1 : 0;
  if (tok.key === 'rmb' || tok.key === 'lmb') { mouse(c, x, y, down, fill, !!tok.hold, tok.key === 'lmb'); return; }
  if (tok.key === 'circle') { circle(c, x, y, t, false); return; }
  // the cap: an outline, its side showing under it (less when pressed), a bevelled face
  X.rect(c, x, y + dy, w, CAP_H - dy, OUT);
  X.rect(c, x + 1, y + CAP_H - 3, w - 2, 2, SIDE);
  X.rect(c, x + 1, y + 1 + dy, w - 2, CAP_H - 5, down ? FACE_DOWN : FACE);
  X.rect(c, x + 1, y + 1 + dy, w - 2, 1, down ? LIT : TOP);
  const fy = y + 1 + dy;
  if (tok.key === 'fire') {
    X.icon(c, 'fire', x + Math.round(w / 2) - 5, fy + 1, down ? X.EL.fire[1] : X.EL.fire[2]);
    letter(c, runeKeys.keyOf('fire'), x + w / 2, fy + 2); // a big F over the symbol
  } else if (tok.key === 'sigil') {
    X.icon(c, 'sigil', x + Math.round(w / 2) - 4, fy + 2, down ? X.EL.sigil[1] : X.EL.sigil[2]);
    letter(c, runeKeys.keyOf('sigil'), x + w / 2, fy + 2); // a big D over the symbol
  } else if (tok.key === 'life') {
    X.icon(c, 'life', x + Math.round(w / 2) - 4, fy + 2, down ? X.EL.life[1] : X.EL.life[2]);
    letter(c, runeKeys.keyOf('life'), x + w / 2, fy + 2); // a big W over the symbol
  } else if (tok.key === 'shield') {
    X.icon(c, 'shield', x + Math.round(w / 2) - 4, fy + 2, down ? X.EL.shield[1] : X.EL.shield[2]);
    letter(c, runeKeys.keyOf('shield'), x + w / 2, fy + 2);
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

/** A key's big letter, centred on x. */
const letter = (c: Ctx, ch: string, x: number, y: number): void => { X.keyLetter(c, ch, Math.round(x) - X.keyLetterW(ch), y, '#ffffff', OUT, 2); };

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

/** A glyph circle on the ground, softly pulsing: where you stand to possess a defence, or (green) to channel Life. */
function circle(c: Ctx, x: number, y: number, t: number, life = false): void {
  const cx = x + 11, cy = y + 9, k = 0.6 + 0.4 * Math.sin(t * 4);
  const [hot, mid, dark, rune] = life ? ['#8af08e', '#3fae5a', '#1e5a30', '#eaffd8'] : [LIT, '#e0701c', '#8a3c14', '#ffd860'];
  X.ring(c, cx, cy, 10, 5, OUT); X.ring(c, cx, cy, 9, 4.5, k > 0.8 ? hot : mid); X.ring(c, cx, cy, 6, 3, dark);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + t * 0.8; X.px(c, cx + Math.cos(a) * 7.5, cy + Math.sin(a) * 3.8, rune); }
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
