/**
 * The waves' part of the painted HUD, at the top of the view: the banner (wave-text.ts), each wizard's power-ups at the
 * top left, and the card at the end of a Survive run. DOM in the painted HUD's dress (hud-style.ts), sized by the view's
 * height; it writes to the page only when what it says changed.
 */
import { MAX_SEATS, PHASE_ENC, PICK_LOG, PU, SURVIVE_TIMES, T, type World } from '@wizard-sim/sim';
import { TEAMS } from './art/px';
import { perkOf } from './art/perks';
import type { Cover } from './edge-marks-core';
import { el, ensureHudStyle, img } from './hud-style';
import { waveLines } from './wave-text';

const CSS = `
.wv { position: absolute; inset: 0; pointer-events: none; user-select: none; font-family: 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif; color: #f3e6cc; }
.wv [hidden] { display: none !important; }
.wv .plate { background: linear-gradient(#2c1a2af2, #180c17f2); border: .12em solid #c98b3c; box-shadow: 0 .15em .5em #000a, inset 0 0 0 .1em #0a050a, inset 0 .1em .5em #ffcf8a22; }
.wv .top { position: absolute; left: 50%; top: .7em; transform: translateX(-50%); padding: .4em 1.7em .45em; border-radius: .7em; text-align: center; white-space: nowrap; max-width: 60vw; }
.wv .top b { display: block; font-size: 1.32em; line-height: 1.2; letter-spacing: .04em; color: #ffdf9a; text-shadow: 0 .06em .12em #000; }
.wv .top span { display: block; font-size: .9em; line-height: 1.3; color: #d8c6b4; text-shadow: 0 .06em .12em #000; overflow: hidden; text-overflow: ellipsis; }
.wv .top.hot b { color: #fff; animation: wv-hot .5s ease-in-out infinite alternate; }
@keyframes wv-hot { to { color: #ffb347; } }
.wv .own { position: absolute; left: .7em; top: .7em; display: flex; flex-direction: column; gap: .35em; align-items: flex-start; }
.wv .own .row { max-width: 19vw; flex-wrap: wrap; }
.wv .row { display: flex; align-items: center; gap: .3em; padding: .2em .55em .2em .25em; border-radius: .6em; }
.wv .who { flex: none; display: inline-block; min-width: 1.75em; padding: .12em .3em; box-sizing: border-box; border-radius: .4em; text-align: center; font-weight: 700; font-size: .82em; color: #fff3d8; text-shadow: 0 .06em .1em #000; }
.wv .pk { display: inline-flex; align-items: center; gap: .1em; }
.wv .pk img { position: static; width: 1.6em; height: 1.6em; filter: drop-shadow(0 .08em .1em #000); }
.wv .pk.deep img { box-sizing: border-box; padding: .16em; border: .1em solid #ffcf7a; border-radius: 50%; background: #0006; }
.wv .own .pk + .pk { margin-left: .25em; }
.wv .pk i { margin-left: -.05em; font: 700 .8em Georgia, serif; }
.wv .over { position: absolute; left: 50%; top: 42%; transform: translate(-50%, -50%); width: 34em; max-width: 88vw; box-sizing: border-box; padding: 1.3em 1.8em 1.2em; border-radius: 1em; text-align: center; background: linear-gradient(#2c1a2a, #180c17); border-width: .16em; box-shadow: 0 .4em 1.4em #000b, inset 0 0 0 .12em #0a050a, inset 0 0 0 .2em #ffcf7a55, inset 0 .1em 1.2em #ffcf8a1c; }
.wv .over h2 { margin: 0; font-size: 2.1em; line-height: 1.15; color: #ff9b85; text-shadow: 0 .06em .2em #000; }
.wv .over .n { font-size: 1.3em; color: #ffdf9a; margin-top: .3em; }
.wv .over .at { color: #cdbba9; margin-bottom: .8em; }
.wv .over .rows { width: fit-content; margin: 0 auto; }
.wv .over .row { flex-wrap: wrap; gap: .3em .8em; padding: .25em 0; }
.wv .over .pk { gap: .3em; }
.wv .over .go { margin-top: .9em; color: #fff3d8; }
.wv .over .go.on { animation: wv-hot 1s ease-in-out infinite alternate; }
`;

/** px of text at a view 1080 high, and the least and most it may be. */
const TEXT = 19, TEXT_MIN = 12, TEXT_MAX = 38;

/** One wizard's picks, stacked: [power-up, element, count] in the order first taken. */
export function picksOf(w: World, s: number): [number, number, number][] {
  const r = w.run!, out: [number, number, number][] = [];
  for (let k = 0; k < r.logN[s]; k++) {
    const pu = r.log[s * PICK_LOG + k], e = r.logEl[s * PICK_LOG + k], same = out.find((q) => q[0] === pu && q[1] === e);
    if (same) same[2]++; else out.push([pu, e, 1]);
  }
  return out;
}

let styled = false;

export class WavePanel {
  private readonly line = el('b'); private readonly sub = el('span');
  private readonly top = el('div', 'top plate', this.line, this.sub);
  private readonly own = el('div', 'own');
  private readonly over = el('div', 'over plate');
  private readonly root = el('div', 'wv', this.own, this.top, this.over);
  private lie: Cover[] = []; private stale = true;
  private said = { top: '', own: '', over: '' };

  constructor(parent: HTMLElement) {
    ensureHudStyle();
    if (!styled) { styled = true; document.head.append(el('style', '', CSS)); }
    this.top.hidden = this.own.hidden = this.over.hidden = true;
    parent.appendChild(this.root);
  }

  /** The banner and the power-ups as they lie on the page; measured only after a change (measuring lays the page out). */
  covers(): readonly Cover[] {
    if (this.stale) {
      this.stale = false;
      this.lie = [this.top, this.own].filter((e) => !e.hidden).map((e) => { const r = e.getBoundingClientRect(), o = this.root.getBoundingClientRect(); return { x0: r.left - o.left, y0: r.top - o.top, x1: r.right - o.left, y1: r.bottom - o.top }; });
    }
    return this.lie;
  }

  resize(sh: number): void { this.stale = true; this.root.style.fontSize = `${Math.max(TEXT_MIN, Math.min(TEXT_MAX, (sh / 1080) * TEXT))}px`; }

  /** `lesson`: the room says its own piece in place of the waves' (room-views.ts). */
  update(w: World, seat: number, lesson: boolean): void {
    const said = lesson ? null : waveLines(w, seat), key = said ? `${said.line}|${said.sub}|${said.hot}` : '';
    if (key !== this.said.top) {
      this.said.top = key; this.stale = true; this.top.hidden = !said;
      if (said) { this.line.textContent = said.line; this.sub.textContent = said.sub; this.sub.hidden = !said.sub; this.top.classList.toggle('hot', said.hot); }
    }
    const r = w.run, ended = !!r && w.enc.state[0] === PHASE_ENC.over;
    let key2 = '';
    if (r) for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) key2 += `${s}:${r.log.subarray(s * PICK_LOG, s * PICK_LOG + r.logN[s]).join()}/${r.logEl.subarray(s * PICK_LOG, s * PICK_LOG + r.logN[s]).join()};`;
    if (ended) { this.stale ||= !this.own.hidden; this.own.hidden = true; }   // (the card lists them)
    else if (key2 !== this.said.own) { this.said.own = key2; this.rows(w); }
    const ready = ended && r!.state[3] >= T(SURVIVE_TIMES.restartAfter), key3 = ended ? `${key2}|${r!.state[1]}|${r!.state[4]}|${ready}` : '';
    if (key3 !== this.said.over) { this.said.over = key3; this.over.hidden = !ended; if (ended) { this.card(w, ready); this.said.own = ' '; } }
  }

  /** Each wizard who has any: their colour and number, and their power-ups. */
  private rows(w: World): void {
    const rows = w.run ? Array.from({ length: MAX_SEATS }, (_, s) => s).filter((s) => w.seats.active[s] && w.run!.logN[s] > 0) : [];
    this.own.hidden = !rows.length; this.stale = true;
    this.own.replaceChildren(...rows.map((s) => el('div', 'row plate', this.who(s), ...picksOf(w, s).map((p) => this.pick(p, false)))));
  }

  private card(w: World, ready: boolean): void {
    const r = w.run!, n = r.state[1], go = el('div', ready ? 'go on' : 'go', ready ? 'Space: new run' : '…');
    const rows = Array.from({ length: MAX_SEATS }, (_, s) => s).filter((s) => w.seats.active[s]).map((s) => { const p = picksOf(w, s); return el('div', 'row', this.who(s), ...(p.length ? p.map((q) => this.pick(q, true)) : ['No power-ups'])); });
    this.over.replaceChildren(el('h2', '', 'The wizards fell'), el('div', 'n', `Waves survived: ${n}`), el('div', 'at', `Fell on wave ${r.state[4]}`), el('div', 'rows', ...rows), go);
  }

  private who(s: number): HTMLElement {
    const t = TEAMS[s % TEAMS.length], e = el('span', 'who', `P${s + 1}`);
    e.style.background = t.dark;
    return e;
  }

  private pick([pu, e, n]: [number, number, number], named: boolean): HTMLElement {
    const p = perkOf(pu, e), out = el('span', pu === PU.deepEl ? 'pk deep' : 'pk', img(p.picture));
    if (named) out.append(p.name);
    if (n > 1) out.append(el('i', '', `×${n}`));
    return out;
  }
}
