/** Over the game while a match waits for someone's page to load: who is ready, and the host's way to start without them. */
import type { NetPlay } from './net/netplay';

const CSS = `
.wp { position: fixed; left: 50%; top: 30%; transform: translateX(-50%); z-index: 35; min-width: 260px; padding: 16px 22px; border-radius: 10px;
  background: #1a1726ee; border: 1px solid #c98b3c; color: #f3e6cc; font: 16px/1.5 'Palatino Linotype', Palatino, Georgia, serif; display: none; }
.wp b { display: block; font-size: 19px; color: #ffe2a0; margin-bottom: 6px; } .wp div { display: flex; justify-content: space-between; gap: 30px; }
.wp div span { color: #cdb9a0; } .wp button { margin-top: 12px; font: inherit; color: #ffe2a0; background: #351a3a; border: 1px solid #c98b3c; border-radius: 7px; padding: 5px 14px; cursor: pointer; }
`;

export class WaitPanel {
  private el = document.createElement('div');
  private was = '';

  constructor(private net: NetPlay) {
    const css = document.createElement('style');
    css.textContent = CSS;
    this.el.className = 'wp';
    this.el.setAttribute('role', 'status');
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.append(css, this.el);
  }

  /** Every frame. */
  frame(): void {
    const v = this.net.waitView(), key = JSON.stringify(v);
    if (key === this.was) return;
    this.was = key;
    this.el.style.display = v ? 'block' : 'none';
    this.el.replaceChildren();
    if (!v) return;
    const head = document.createElement('b');
    head.textContent = v.rejoining ? 'Joining the match' : 'Waiting for everyone';
    this.el.append(head);
    if (v.rejoining) return;
    v.people.forEach((p, i) => {
      const row = document.createElement('div'), st = document.createElement('span');
      st.textContent = p.ready ? 'ready' : 'loading';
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
}
