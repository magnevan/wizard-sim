/**
 * The report box: F8, and F9 on a build with no pins (lazy-panels.ts ReportSlot), or the Esc menu's "Report a problem".
 * A box opens over the game with the frame as it was; the player writes a line and Enter sends it with the match log
 * (report-send.ts), which they can read first and leave the picture out of. "Save a copy" keeps the same file; "GitHub
 * issue" opens one pre-filled, with the picture on the clipboard, for whoever keeps the backlog (docs/tasks.md). With
 * nowhere to send to, Enter opens the issue.
 */
import { BUILD_COMMIT, SIM_BUILD } from './build-id';
import type { MatchLogFile } from './match-log';
import { gzip, makeReport, newReportId, reportText, reportUrl, sendReport, type About, type ReportFile } from './report-send';

const REPO = 'https://github.com/magnevan/wizard-sim';

export interface ReportHost {
  about(): About;
  /** The match log as it is now. */
  log(): Promise<MatchLogFile>;
  /** The 3D view as it is now, drawn onto a canvas of its own (no panels over it), or null if it can't be read. */
  shot(): HTMLCanvasElement | null;
  /** The box opened or closed (let go of held keys). */
  onToggle(open: boolean): void;
}

const css = {
  field: 'width:100%;box-sizing:border-box;resize:vertical;background:#0f0d18;color:#fff;border:1px solid #3c3552;padding:6px;font:inherit;',
  button: 'background:#2b2540;color:#e6e0ff;border:1px solid #4a4266;padding:4px 10px;font:inherit;cursor:pointer;',
  main: 'background:#ffd860;color:#1a1726;border:1px solid #ffd860;padding:4px 14px;font:inherit;font-weight:600;cursor:pointer;',
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, style: string, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.style.cssText = style; e.textContent = text;
  return e;
}

/** What was on when the box opened. */
interface Taken { id: string; about: About; log: Promise<MatchLogFile | null>; shot: HTMLCanvasElement | null; picture: string | null }

export class ReportBox {
  open = false;
  private root = el('div', 'position:fixed;left:50%;bottom:8%;transform:translateX(-50%);z-index:60;display:none;width:min(600px,92vw);max-height:84vh;overflow-y:auto;box-sizing:border-box;'
    + 'background:#1a1726;border:2px solid #3c3552;box-shadow:0 0 0 2px #0a0810;padding:12px 14px;font:14px system-ui,sans-serif;color:#cfc9e6;');
  private field = el('textarea', css.field);
  private status = el('div', 'margin-top:8px;color:#a9a3bb;font-size:13px;min-height:18px;');
  private img = el('img', 'width:150px;display:block;border:1px solid #3c3552;');
  private withPicture = el('input', 'margin:0 6px 0 0;');
  private pictureRow = el('label', 'display:block;cursor:pointer;font-size:12px;margin-top:4px;');
  private text = el('pre', 'display:none;margin:8px 0 0;max-height:32vh;overflow:auto;background:#0f0d18;padding:8px;font:11px/1.4 ui-monospace,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;');
  private sendButton = el('button', css.main);
  private issueButton = el('button', css.button, 'GitHub issue');
  private says = el('span', '');
  private taken: Taken | null = null;
  private busy = false;
  /** Sent: the timer that closes the box, a moment after it says so (0: none). */
  private leaving = 0;

  constructor(private host: ReportHost) {
    this.field.rows = 3;
    this.field.placeholder = 'One line is enough. Shift+Enter for more lines.';
    this.withPicture.type = 'checkbox';
    this.pictureRow.append(this.withPicture, 'Send this picture');
    const side = el('div', 'flex:none;');
    side.append(this.img, this.pictureRow);
    const words = el('div', 'flex:1;min-width:0;');
    const show = el('button', 'background:none;border:0;padding:0;color:#b9a8ff;font:inherit;text-decoration:underline;cursor:pointer;', 'Read all of it');
    show.addEventListener('click', () => { const on = this.text.style.display === 'none'; this.text.style.display = on ? 'block' : 'none'; if (on) void this.preview(); });
    const says = el('div', 'margin-top:6px;font-size:12px;color:#a9a3bb;');
    says.append(this.says, show);
    words.append(this.field, says);
    const row = el('div', 'display:flex;gap:12px;align-items:flex-start;');
    row.append(words, side);
    const save = el('button', css.button, 'Save a copy'), cancel = el('button', css.button, 'Cancel (Esc)');
    const buttons = el('div', 'display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;');
    buttons.append(this.sendButton, save, this.issueButton, cancel);
    this.root.append(el('div', 'color:#ffd860;margin-bottom:8px;font-weight:600;', 'Report a problem: what did you notice?'), row, this.text, buttons, this.status);
    this.sendButton.addEventListener('click', () => this.enter());
    save.addEventListener('click', () => void this.save());
    this.issueButton.addEventListener('click', () => this.issue());
    cancel.addEventListener('click', () => this.hide());
    this.field.addEventListener('input', () => { if (!this.busy && !this.leaving) this.status.textContent = ''; if (this.text.style.display !== 'none') void this.preview(); });
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.appendChild(this.root);
  }

  /**
   * A key pressed while the box is open, other than its own. The window listeners that call it, and catch F8, are
   * lazy-panels.ts ReportSlot's, registered at boot before the menu's.
   */
  key(e: KeyboardEvent): void {
    if (e.key === 'Escape') { e.preventDefault(); this.hide(); return; }
    if (e.ctrlKey && e.key.toLowerCase() === 'c' && String(getSelection())) return; // copying from the text shown
    // on one of the box's own controls (Tab reaches them), its keys work it
    const at = document.activeElement;
    if (e.key === 'Tab' || ((e.key === 'Enter' || e.key === ' ') && this.root.contains(at) && at !== this.field)) return;
    // the press's character goes to whatever has the focus once this returns: make that the field
    if (document.activeElement !== this.field) this.field.focus();
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!e.repeat) this.enter(); }
  }

  toggle(): void { if (this.open) this.hide(); else this.show(); }

  /** Opens the box holding `text` (what was typed while it loaded), the caret after it. */
  show(text = ''): void {
    if (this.open) return;
    this.open = true;
    clearTimeout(this.leaving);
    this.leaving = 0;
    // taken now: online the match goes on under the box
    const shot = this.host.shot();
    this.taken = {
      id: newReportId(), about: this.host.about(), shot, picture: shot?.toDataURL('image/jpeg', 0.82) ?? null,
      log: this.host.log().catch((err: unknown) => { console.error('no match log for the report', err); return null; }),
    };
    if (this.taken.picture) this.img.src = this.taken.picture;
    this.img.style.display = this.pictureRow.style.display = this.taken.picture ? 'block' : 'none';
    this.withPicture.checked = true;
    this.text.style.display = 'none';
    this.setBusy(false);
    this.sendButton.textContent = reportUrl() ? 'Send (Enter)' : 'Open a GitHub issue (Enter)';
    this.issueButton.style.display = reportUrl() ? '' : 'none';
    this.says.textContent = reportUrl()
      ? 'Goes with it: a recording of every player\'s moves for up to the last 30 minutes, the game version, and your browser and graphics card. No names, no room code. '
      : 'Enter opens a public GitHub issue with your note and where you are; you need an account there. Save a copy keeps a file with a recording of the match, to send yourself. ';
    this.status.textContent = '';
    this.root.style.display = 'block';
    this.field.value = text;
    this.field.setSelectionRange(text.length, text.length);
    this.host.onToggle(true);
    setTimeout(() => this.field.focus(), 0);
  }

  hide(): void {
    if (!this.open) return;
    this.open = false;
    clearTimeout(this.leaving);
    this.taken = null;
    this.root.style.display = 'none';
    this.field.blur();
    this.host.onToggle(false);
  }

  private setBusy(on: boolean): void { this.busy = on; this.sendButton.disabled = on; this.sendButton.style.opacity = on ? '0.5' : '1'; }

  private async report(): Promise<ReportFile> {
    const t = this.taken!;
    return makeReport(this.field.value.trim(), t.id, t.about, await t.log);
  }

  private async preview(): Promise<void> {
    const t = this.taken, r = await this.report();
    if (this.taken === t) this.text.textContent = reportText(r);
  }

  private enter(): void { if (reportUrl()) void this.send(); else this.issue(); }

  private wrote(): boolean {
    if (this.field.value.trim()) return true;
    this.status.textContent = 'Write something first (Esc to cancel).';
    return false;
  }

  private async send(): Promise<void> {
    if (this.busy || !this.wrote()) return;
    const t = this.taken!;
    this.setBusy(true);
    this.status.textContent = 'Sending…';
    let said: string, sent = false;
    try {
      await sendReport(await this.report(), this.withPicture.checked ? t.picture : null);
      said = `Sent, thank you. It is report ${t.id}.`; sent = true;
    } catch (err) { said = `Not sent: ${(err as Error).message}. Try again, or press Save a copy and send the file yourself.`; }
    if (this.taken !== t) return; // closed meanwhile (and perhaps opened again)
    this.status.textContent = said;
    if (sent) this.leaving = window.setTimeout(() => this.hide(), 2500); else this.setBusy(false);
  }

  /** The whole report as a file (scripts/read-report.mjs reads it), without the picture. */
  private async save(): Promise<void> {
    const t = this.taken!, r = await this.report();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([await gzip(JSON.stringify(r))] as BlobPart[], { type: 'application/gzip' }));
    a.download = `wizard-sim-${r.id}.json.gz`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    if (this.taken === t) this.status.textContent = `Saved as ${a.download}.`;
  }

  /** A new issue on the game's repo, pre-filled; the picture goes on the clipboard, for Ctrl+V on its page. */
  private issue(): void {
    if (!this.wrote()) return;
    const t = this.taken!, text = this.field.value.trim();
    if (t.shot && this.withPicture.checked) {
      const shot = t.shot;
      try {
        void navigator.clipboard.write([new ClipboardItem({ 'image/png': new Promise<Blob>((ok, no) => shot.toBlob((b) => (b ? ok(b) : no(new Error('no frame'))), 'image/png')) })])
          .catch(() => { /* no clipboard (an insecure page, or refused): file without it */ });
      } catch { /* ClipboardItem missing */ }
    }
    const [first, ...rest] = text.split('\n');
    const title = first.length > 120 ? `${first.slice(0, 117)}...` : first;
    const { where: w, checkpoint: cp, rows } = t.about;
    const page = `${location.origin}${location.pathname}${location.search}#${w.id}`;
    const body = [
      ...(rest.length ? [rest.join('\n').trim(), ''] : first.length > 120 ? [first, ''] : []),
      '---',
      `**Where:** ${w.name} (\`#${w.id}\`)${cp ? `, checkpoint \`${cp}\` (\`?at=${cp}\`)` : ''}`,
      `**Build:** commit \`${BUILD_COMMIT}\` · sim \`${SIM_BUILD}\` · ${page}`,
      `**Filed:** ${new Date().toISOString().slice(0, 10)}, from the game, as ${t.id}`,
      '',
      '<details><summary>State</summary>',
      '',
      ...rows.map(([k, v]) => `- ${k}: ${v}`),
      '',
      '</details>',
    ].join('\n');
    const q = (k: string, v: string) => `${k}=${encodeURIComponent(v)}`;
    const url = `${REPO}/issues/new?${[q('title', title), q('body', body), q('labels', 'inbox,from-game')].join('&')}`;
    window.open(url, '_blank', 'noopener');
    this.hide();
  }
}
