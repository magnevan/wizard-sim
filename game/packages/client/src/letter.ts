/**
 * The letter that opens once a wizard's lantern has lit (sim homecoming.ts; its paper in the world is view3d/homecoming.ts's):
 * the posting they were to have that morning, and the quiet way out of the opening. A screen has one, for whichever of its
 * wizards stands at their lantern. It holds nobody, and folds away on "Stay a while" or as they walk off, to open again when they come back to their lantern.
 */
import { MAX_SEATS, atLantern, lanternAt, lanternFor, type World } from '@wizard-sim/sim';
import { LETTER } from './view3d/homecoming';

/** The letter's words, picked by the user. why: design/2026-12-24-the-way-back */
export const LETTER_TEXT = { head: 'Your posting', line: 'Wherever the wells are failing.' } as const;
const STAY = 'Stay a while', LEAVE = 'Back to the start page';

/** u from their lantern past which it folds, and within which it opens again, as it does anywhere at the bench. */
const FOLDS = 8, OPENS = 3;
/** ms after it opens before its buttons take a click. */
const SETTLES = 600;

const CSS = `
.letter { position: absolute; right: 5%; top: 40%; z-index: 5; width: min(19em, 40%); box-sizing: border-box; padding: 1.9em 1.8em 1.5em; text-align: center; user-select: none;
  font: 400 clamp(15px, 2.1vh, 30px)/1.35 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif; color: #3a2413;
  background: linear-gradient(#f7ecd0, #ecdcb2); border: .09em solid #b48a4a; border-radius: .2em; box-shadow: 0 .3em 1.2em #000a, inset 0 0 2.4em #c79a5555;
  opacity: 0; transform: translateY(-46%) scale(.94); pointer-events: none; visibility: hidden; transition: opacity .45s, transform .45s, visibility 0s .45s; }
.letter.on { opacity: 1; transform: translateY(-50%); pointer-events: auto; visibility: visible; transition: opacity .45s, transform .45s; }
.letter i { position: absolute; left: 50%; top: -.75em; width: 1.7em; height: 1.7em; margin-left: -.85em; border-radius: 50%; background: radial-gradient(circle at 38% 34%, #d8453a, #8c1614); box-shadow: 0 .1em .3em #0007;
  clip-path: polygon(0 0, 44% 0, 56% 38%, 42% 62%, 54% 100%, 0 100%); transform: rotate(-9deg); }
.letter i + i { clip-path: polygon(50% 0, 100% 0, 100% 100%, 60% 100%, 48% 62%, 62% 38%); transform: translate(.22em, .06em) rotate(8deg); }
.letter b { display: block; font-size: .8em; letter-spacing: .16em; text-transform: uppercase; color: #8a5a22; margin-bottom: .7em; }
.letter p { margin: 0 0 1.4em; font-size: 1.35em; line-height: 1.25; text-wrap: balance; }
.letter button { display: block; width: 100%; margin: .45em 0 0; padding: .42em .8em .5em; font: inherit; font-size: .92em; cursor: pointer; color: #3a2413; background: #fff7e055; border: .08em solid #b48a4a; border-radius: .3em; }
.letter button:hover, .letter button:focus-visible { background: #fffaeb; outline: none; border-color: #7d5520; }
.letter button.stay { color: #f9ecd0; background: #6d3f1a; border-color: #4c2a0f; }
.letter button.stay:hover, .letter button.stay:focus-visible { background: #87501f; }
`;

/** Is seat i's letter to be read: open, and the wizard at their lantern? `was`: it is up already, and stays up a little further off. */
export function letterOpen(w: World, i: number, was: boolean): boolean {
  if (i < 0 || !w.seats.active[i] || lanternFor(w, i) < LETTER.opens) return false;
  const at = lanternAt(w, i);
  return !!at && (atLantern(w, i) || Math.hypot(w.bodies.x[i] - at[0], w.bodies.y[i] - at[1]) < (was ? FOLDS : OPENS));
}

export class LetterPanel {
  private readonly root = document.createElement('section');
  private on = false;
  /** Per seat: its letter is up. And folded by its reader: it stays so until they have been away from their lantern. */
  private readonly up = Array.from({ length: MAX_SEATS }, () => false);
  private readonly folded = Array.from({ length: MAX_SEATS }, () => false);
  /** When it opened (ms). */
  private since = 0;

  /** `leave`: what goes back to the start page. */
  constructor(host: HTMLElement, leave: () => void) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    this.root.className = 'letter';
    const add = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.textContent = text; e.className = cls; this.root.append(e); return e; };
    add('i'); add('i'); add('b', LETTER_TEXT.head); add('p', LETTER_TEXT.line);
    // (a button that keeps the focus would take Space and Enter from the game)
    this.root.onpointerdown = this.root.onmousedown = (e) => e.preventDefault();
    // (it comes up by itself, maybe under a click meant for the ground)
    const ready = (): boolean => this.on && performance.now() - this.since > SETTLES;
    add('button', STAY, 'stay').onclick = () => { if (!ready()) return; this.up.forEach((u, s) => { if (u) this.folded[s] = true; }); this.show(false); };
    add('button', LEAVE).onclick = () => { if (ready()) leave(); };
    host.append(this.root);
  }

  /** Has its reader folded seat s's letter? The paper in their wizard's hands goes with it. */
  isFolded(s: number): boolean { return this.folded[s]; }

  /** `local`: is that seat's wizard this screen's? */
  update(w: World, local: (seat: number) => boolean): void {
    for (let s = 0; s < MAX_SEATS; s++) {
      const open = local(s) && letterOpen(w, s, this.up[s] || this.folded[s]);
      if (!open) this.folded[s] = false;
      this.up[s] = open && !this.folded[s];
    }
    this.show(this.up.includes(true));
  }

  private show(on: boolean): void {
    if (on === this.on) return;
    this.on = on; if (on) this.since = performance.now();
    this.root.classList.toggle('on', on);
  }
}
