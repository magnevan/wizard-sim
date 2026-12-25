/**
 * The game master's panel (F10, on a trip from the dev server): write to it, read its answers, and judge the changes it has
 * made, each shown only once the players have come to it. The game runs on beside it.
 */
import { DebugPanel, h } from '../debug-panel';
import type { PanelButton } from '../panel-bar';
import type { GmBoard, MoveRow } from './wire';

export interface GmActions { message: (text: string) => void; verdict: (id: string, good: boolean, note: string) => void }

const IS = { listening: 'The game master is watching.', thinking: 'The game master is thinking.', away: 'No game master here. What you write waits for it.' } as const;

export class GmPanel extends DebugPanel {
  private board: GmBoard = { gm: 'away', moves: [], talk: [] };
  private el: { is: HTMLElement; talk: HTMLElement; moves: HTMLElement; ahead: HTMLElement; field: HTMLInputElement } | null = null;
  private rows = new Map<string, { row: HTMLElement; good: HTMLButtonElement; bad: HTMLButtonElement; note: HTMLInputElement }>();

  constructor(button: PanelButton, private act: GmActions) { super(button); }

  protected fill(root: HTMLDivElement): void {
    this.titleEl!.textContent = 'Game master';
    const is = h('div', 'tune-hint gm-is'), talk = h('div', 'gm-talk'), line = h('div', 'tune-line'), field = h('input', 'gm-field'), send = h('button', '', 'Send');
    const moves = h('div', 'gm-moves'), ahead = h('div', 'tune-hint');
    field.placeholder = 'That camp was too easy...'; field.maxLength = 600;
    const go = (): void => { const text = field.value.trim(); if (text) this.act.message(text); field.value = ''; };
    field.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    send.addEventListener('click', go);
    line.append(field, send);
    root.append(style(), is, talk, line, h('div', 'gm-head', 'What it changed'), moves, ahead);
    this.el = { is, talk, moves, ahead, field };
    this.draw();
  }
  // (F10 itself is still going down: the field takes the keys after it)
  protected override onOpen(): void { this.draw(); setTimeout(() => this.el?.field.focus(), 0); }

  show(b: GmBoard): void { this.board = b; if (this.isOpen) this.draw(); }

  private draw(): void {
    const e = this.el, b = this.board;
    if (!e) return;
    e.is.textContent = IS[b.gm];
    if (e.talk.childElementCount !== b.talk.length) {
      e.talk.replaceChildren(...b.talk.map((t) => { const p = h('div'); p.append(h('b', '', `${t.who}: `), document.createTextNode(t.text)); return p; }));
      e.talk.scrollTop = e.talk.scrollHeight;
    }
    for (const m of b.moves) if (m.met) this.row(m);
    const wait = b.moves.filter((m) => !m.met).length;
    e.ahead.textContent = wait ? `${wait === 1 ? 'One change is' : `${wait} changes are`} still ahead of you.` : this.rows.size ? '' : 'Nothing yet.';
  }

  /** A move's row, made once, so a note being typed stays while the board changes. */
  private row(m: MoveRow): void {
    let r = this.rows.get(m.id);
    if (!r) {
      const row = h('div', 'gm-move'), line = h('div', 'tune-line'), good = h('button', '', 'Good'), bad = h('button', '', 'Bad'), note = h('input', 'gm-field');
      note.placeholder = 'Why? (optional)'; note.maxLength = 600;
      let judged: boolean | undefined = m.good;
      const say = (v: boolean): void => { judged = v; this.act.verdict(m.id, v, note.value); };
      good.addEventListener('click', () => say(true)); bad.addEventListener('click', () => say(false));
      note.addEventListener('change', () => { if (judged !== undefined) say(judged); });
      line.append(good, bad, note);
      row.append(h('div', '', m.says), h('div', 'tune-hint', m.why), line);
      this.el!.moves.prepend(row);
      this.rows.set(m.id, r = { row, good, bad, note });
    }
    r.good.classList.toggle('on', m.good === true); r.bad.classList.toggle('on', m.good === false);
    if (m.note && document.activeElement !== r.note && !r.note.value) r.note.value = m.note;
  }
}

function style(): HTMLStyleElement {
  const st = h('style');
  st.textContent = `
.gm-is { margin-top: 10px; }
.gm-talk { max-height: 34vh; overflow-y: auto; margin: 8px 0; font-size: 13px; }
.gm-talk > div { margin: 4px 0; overflow-wrap: anywhere; }
.gm-field { flex: 1; min-width: 0; background: #0a0810; border: 1px solid #3e3854; border-radius: 3px; padding: 4px 6px; }
.gm-head { margin: 16px 0 4px; color: #ffd860; }
.gm-move { margin: 6px 0 10px; font-size: 13px; }
.gm-move .tune-line { margin-top: 4px; }
`;
  return st;
}
