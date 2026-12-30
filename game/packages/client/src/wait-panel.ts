/**
 * Over the game while a match waits for someone's page to load: who is ready, and the host's way to start without them.
 * Once it's under way without somebody who is still coming, a line at the top says so, and the game goes on below it.
 * The same line says whom the match waits for when it stops for a friend whose inputs are late.
 */
import type { NetPlay } from './net/netplay';

const CSS = `
.wp { position: fixed; left: 50%; top: 30%; transform: translateX(-50%); z-index: 35; min-width: 260px; padding: 16px 22px; border-radius: 10px;
  background: #1a1726ee; border: 1px solid #c98b3c; color: #f3e6cc; font: 16px/1.5 'Palatino Linotype', Palatino, Georgia, serif; display: none; }
.wp-late { position: fixed; left: 50%; top: 12px; transform: translateX(-50%); z-index: 29; pointer-events: none; text-align: center; width: max-content; max-width: 90vw;
  padding: 6px 16px; border-radius: 8px; background: #1a1726dd; border: 1px solid #c98b3c; color: #ffe2a0; font: 15px/1.5 'Palatino Linotype', Palatino, Georgia, serif; display: none; }
.wp b { display: block; font-size: 19px; color: #ffe2a0; margin-bottom: 6px; } .wp div { display: flex; justify-content: space-between; gap: 30px; }
.wp div span { color: #cdb9a0; } .wp button { margin-top: 12px; font: inherit; color: #ffe2a0; background: #351a3a; border: 1px solid #c98b3c; border-radius: 7px; padding: 5px 14px; cursor: pointer; }
`;

const listed = (names: string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

export class WaitPanel {
  private el = document.createElement('div');
  private was = '';
  private late = document.createElement('div');
  private lateWas = '';

  constructor(private net: NetPlay) {
    const css = document.createElement('style');
    css.textContent = CSS;
    this.el.className = 'wp';
    this.el.setAttribute('role', 'status');
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.late.className = 'wp-late';
    this.late.setAttribute('role', 'status');
    document.body.append(css, this.el, this.late);
  }

  /** Every frame. */
  frame(): void {
    this.sayLate();
    const v = this.net.waitView(), key = JSON.stringify(v);
    if (key === this.was) return;
    this.was = key;
    this.el.style.display = v ? 'block' : 'none';
    this.el.replaceChildren();
    if (!v) return;
    const head = document.createElement('b');
    head.textContent = v.title;
    this.el.append(head);
    v.people.forEach((p, i) => {
      const row = document.createElement('div'), st = document.createElement('span');
      st.textContent = p.ready ? 'ready' : 'not ready yet';
      row.append(p.name || `Player ${i + 1}`, st);
      this.el.append(row);
    });
    if (!v.canSkip) return;
    const skip = document.createElement('button');
    skip.type = 'button';
    skip.textContent = 'Start without them';
    skip.addEventListener('click', () => { skip.blur(); this.net.skipLoading(); });
    this.el.append(skip);
  }

  private sayLate(): void {
    const slow = this.net.waitingFor();
    const lines = this.net.absent().map((p) => (p.lost ? `${p.name} lost the connection. Their wizard stands still until they're back.`
      : `${p.name} is still loading. Their wizard stands still until they're in.`));
    if (slow) lines.unshift(slow.all ? 'Waiting for everyone else… Your connection may be down.' : `Waiting for ${listed(slow.names)}…`);
    const key = lines.join('\n');
    if (key === this.lateWas) return;
    this.lateWas = key;
    this.late.style.display = lines.length ? 'block' : 'none';
    this.late.replaceChildren(...lines.map((text) => { const line = document.createElement('div'); line.textContent = text; return line; }));
  }
}
