/**
 * The rebind screen: the game paused, the rune keyboard large, and a rune cap you drag onto another key; the
 * two swap on release, and one dropped on the empty key moves there. The layout is saved by rune-keys.ts. It is opened from the Esc menu (Controls > Rebind runes), which
 * owns the pause and the keys: Esc here goes back to the menu.
 * why: code/2026-12-21-painted-hud-dom
 */
import { rules, type Element } from '@wizard-sim/rules';
import { CapView } from './hud-cap';
import { ensureHudStyle, el as mk, img } from './hud-style';
import { KEY_ROWS, runeKeys } from './rune-keys';

/** The stage's size (px, before it is scaled to the window), the caps' scale on it, and where the keyboard sits. */
const STAGE_W = 900, STAGE_H = 520, Z = 1.42, CAP_W = 76 * Z, CAP_H = 72 * Z, GAP = 12, STAG = Math.round(CAP_W / 3);
const KB_TOP = 96 + 36;

const name = (el: Element): string => rules.ELEMENTS[el].name;

export class RebindScreen {
  private readonly root = mk('div', 'rb ph');
  private readonly stage = mk('div', 'stage');
  private readonly msg = mk('div', 'msg');
  private readonly reset = mk('button', '', 'Reset to default');
  private readonly caps = new Map<string, CapView>();
  private drag: { from: string; clone: CapView; target: string | null; id: number } | null = null;
  private scale = 1;
  private onClose: () => void = () => {};
  /** Which runes the player has; the rest are dimmed and empty, as on the HUD. */
  private has: (el: Element) => boolean = () => true;

  /** @param sound the stone-cap sounds: picking a cap up, hovering a key to swap with, dropping, and Reset to default */
  constructor(private readonly sound: (kind: 'rebind-pick' | 'rebind-hover' | 'rebind-swap' | 'rebind-reset') => void = () => {}) {
    ensureHudStyle();
    const r = this.root;
    r.style.display = 'none';
    r.style.setProperty('--z', String(Z));
    const frame = img('frame', 'ph-frame');
    const done = mk('button', '', 'Done');
    done.addEventListener('click', () => this.close());
    this.reset.addEventListener('click', () => { runeKeys.reset(); this.refresh(); this.sound('rebind-reset'); });
    this.stage.append(
      mk('div', 'pause', 'PAUSED'), mk('h1', '', 'Rebind Runes'), frame, this.msg,
      mk('div', 'btns', this.reset, done),
    );
    // the keyboard, as the HUD has it: Q W E R over A S D F G, the lower row a third of a key to the right
    const rowW = 5 * CAP_W + 4 * GAP + STAG, x0 = Math.round((STAGE_W - rowW) / 2);
    KEY_ROWS.forEach((keys, rowN) => keys.forEach((letter, col) => {
      const c = new CapView();
      c.root.style.left = `${x0 + col * (CAP_W + GAP) + (rowN ? STAG : 0)}px`;
      c.root.style.top = `${KB_TOP + rowN * (CAP_H + GAP)}px`;
      c.root.addEventListener('pointerdown', (e) => this.down(e, letter));
      this.caps.set(letter, c);
      this.stage.append(c.root);
    }));
    r.append(this.stage);
    r.addEventListener('pointermove', (e) => this.move(e));
    r.addEventListener('pointerup', (e) => this.up(e));
    r.addEventListener('pointercancel', () => this.cancel());
    r.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('resize', () => this.fit());
    document.body.append(r);
  }

  get isOpen(): boolean { return this.root.style.display !== 'none'; }

  /** Shows the screen; `onClose` runs when it is closed (the menu comes back). */
  open(onClose: () => void, has: (el: Element) => boolean): void {
    this.onClose = onClose;
    this.has = has;
    this.root.style.display = 'block';
    this.refresh();
    this.fit();
  }

  close(): void {
    if (!this.isOpen) return;
    this.cancel();
    this.root.style.display = 'none';
    this.onClose();
  }

  /** Hides the screen without telling the menu (the menu itself is closing). */
  dismiss(): void { this.cancel(); this.root.style.display = 'none'; }

  /** A held rune is let go where it was (Esc, a cancelled touch). Returns whether one was held. */
  cancel(): boolean {
    const d = this.drag;
    if (!d) return false;
    this.endDrag();
    return true;
  }

  private fit(): void {
    this.scale = Math.min(innerWidth * 0.94 / STAGE_W, innerHeight * 0.94 / STAGE_H, 1.5);
    this.stage.style.transform = `translate(-50%, -50%) scale(${this.scale})`;
  }

  /** Every cap shows the rune on its key now. */
  private refresh(): void {
    for (const [letter, c] of this.caps) {
      c.root.classList.remove('from', 'target');
      this.show(c, runeKeys.elementAt(letter), letter);
    }
    this.reset.disabled = runeKeys.isDefault();
    this.say(null);
  }

  /** Rune `el` on cap `c`, with a full pool if you have it; with no rune, the empty key. */
  private show(c: CapView, el: Element | undefined, letter: string): void {
    if (!el) { c.empty(letter); return; }
    c.set(el, letter);
    c.root.classList.toggle('locked', !this.has(el));
    if (el === 'shield' || el === 'sigil') { c.noPool(); c.setFree(''); } else c.pool(5, 5);
  }

  private say(drop: { el: Element; onto: Element | undefined; key: string } | null): void {
    if (!drop) { this.msg.textContent = 'Drag a rune onto another key to swap, or onto the empty key to move it.'; return; }
    if (!drop.onto) this.msg.replaceChildren('Release to move ', mk('b', '', name(drop.el)), ' to ', mk('b', '', drop.key));
    else this.msg.replaceChildren('Release to swap ', mk('b', '', name(drop.el)), ' \u2194 ', mk('b', '', name(drop.onto)));
  }

  private down(e: PointerEvent, letter: string): void {
    const el = runeKeys.elementAt(letter);
    if (e.button !== 0 || this.drag || !el) return;
    const clone = new CapView();
    this.show(clone, el, letter);
    clone.root.classList.add('fly');
    clone.root.style.width = '76px'; clone.root.style.height = '72px';
    this.root.append(clone.root);
    this.drag = { from: letter, clone, target: null, id: e.pointerId };
    this.sound('rebind-pick');
    this.caps.get(letter)!.root.classList.add('from');
    this.root.setPointerCapture(e.pointerId);
    this.place(e);
  }

  private place(e: PointerEvent): void {
    const d = this.drag!, k = this.scale * Z * 1.12;
    d.clone.root.style.left = `${e.clientX - 38}px`; d.clone.root.style.top = `${e.clientY - 36}px`;
    d.clone.root.style.transform = `rotate(7deg) scale(${k})`;
  }

  private move(e: PointerEvent): void {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.place(e);
    let over: string | null = null;
    // hit-test the keys' home slots (not where a previewing cap has slid to), or the preview would flicker
    const st = this.stage.getBoundingClientRect(), k = this.scale;
    for (const [letter, c] of this.caps) {
      if (letter === d.from) continue;
      const l = st.left + parseFloat(c.root.style.left) * k, t = st.top + parseFloat(c.root.style.top) * k;
      if (e.clientX >= l && e.clientX <= l + CAP_W * k && e.clientY >= t && e.clientY <= t + CAP_H * k) { over = letter; break; }
    }
    if (over === d.target) return;
    if (d.target) { const c = this.caps.get(d.target)!; c.root.classList.remove('target', 'onto'); this.show(c, runeKeys.elementAt(d.target), d.target); }
    d.target = over;
    if (over) this.sound('rebind-hover');
    // the letters show the swap too: the dragged rune answers the key it's over, the slid one the dragged rune's key
    d.clone.set(runeKeys.elementAt(d.from) as Element, over ?? d.from);
    const held = runeKeys.elementAt(d.from) as Element, there = over ? runeKeys.elementAt(over) : undefined;
    // the empty key has nothing to slide back, so it only lights up
    if (over && !there) this.caps.get(over)!.root.classList.add('onto');
    else if (over) {
      // the target slides to the dragged cap's home key: a preview of the swap, and it snaps back when the drag leaves
      const t = this.caps.get(over)!.root, f = this.caps.get(d.from)!.root;
      t.style.setProperty('--dx', `${parseFloat(f.style.left) - parseFloat(t.style.left)}px`);
      t.style.setProperty('--dy', `${parseFloat(f.style.top) - parseFloat(t.style.top)}px`);
      t.classList.add('target');
      this.show(this.caps.get(over)!, there, d.from);
    }
    this.say(over ? { el: held, onto: there, key: over } : null);
  }

  private up(e: PointerEvent): void {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const to = d.target, from = d.from;
    this.endDrag();
    if (to) { runeKeys.swap(from, to); this.refresh(); this.sound('rebind-swap'); }
  }

  private endDrag(): void {
    const d = this.drag!;
    this.drag = null;
    d.clone.root.remove();
    for (const [letter, c] of this.caps) { this.show(c, runeKeys.elementAt(letter), letter); c.root.classList.remove('from', 'target', 'onto'); c.root.style.removeProperty('--dx'); c.root.style.removeProperty('--dy'); }
    try { this.root.releasePointerCapture(d.id); } catch { /* already released */ }
    this.say(null);
  }
}
