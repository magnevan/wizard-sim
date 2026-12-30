/**
 * Reports on their way out: the box (report.ts) closes on Enter and hands its report over, and play goes on while it is
 * sent. Each has a small notice at the top right, under the panels' buttons (the top's middle has the wave, captions and warnings): going, then sent (it leaves by itself), or not sent, which
 * stays with the report until the player tries again, saves a copy or closes it. The inbox can take most of a minute
 * over a small report, so nobody waits for it. why: code/2026-12-22-reports-inbox
 */
import { el, css, saveReport } from './report-parts';
import { sendReport, type ReportFile } from './report-send';

/** How long "Report sent" stays (ms). */
const SENT_MS = 5000;

export class Outbox {
  /** Over the game and its panels; only a notice's buttons take the pointer, so a click beside them is the game's. */
  private root = el('div', 'position:fixed;right:12px;top:64px;z-index:59;pointer-events:none;'
    + 'display:flex;flex-direction:column;gap:6px;align-items:flex-end;max-width:min(400px,92vw);font:13px system-ui,sans-serif;color:#cfc9e6;');

  constructor() { document.body.appendChild(this.root); }

  /** Sends a report; never rejects, the notice says how it went. `making` holds the match log, so it may take a moment. `what`: the notice's word for it. */
  async send(making: Promise<ReportFile>, picture: string | null, what: 'report' | 'rating' | 'note' = 'report', onSent: () => void = () => {}): Promise<void> {
    const row = el('div', 'background:rgba(26,23,38,.94);border:1px solid #3c3552;padding:6px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;');
    row.className = 'report-notice'; // lazy-panels.ts and report-check.mjs know it by this
    row.setAttribute('role', 'status');
    this.root.append(row);
    const What = what[0].toUpperCase() + what.slice(1);
    const go = async (): Promise<void> => {
      row.replaceChildren(`Sending your ${what}…`);
      try {
        const r = await making;
        await sendReport(r, picture);
        onSent();
        row.replaceChildren(what !== 'report' ? `${What} sent, thank you.` : `Report sent, thank you. It is ${r.id}.`);
        setTimeout(() => row.remove(), SENT_MS);
      } catch (err) {
        console.error('report not sent', err);
        row.replaceChildren(`${What} not sent: ${(err as Error).message}.`,
          this.button('Try again', () => void go()),
          this.button('Save a copy', () => void making.then(saveReport)),
          this.button('Close', () => row.remove()));
      }
    };
    await go();
  }

  private button(text: string, act: () => void): HTMLButtonElement {
    const b = el('button', `${css.button}pointer-events:auto;`, text);
    // the press is not the game's, and the button never takes the focus: Space and Enter stay the game's keys
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); });
    b.addEventListener('click', act);
    return b;
  }
}
