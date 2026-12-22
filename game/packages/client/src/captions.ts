/**
 * The spoken line on screen (sim talk.ts says which): the speaker's name over the words, near the top of the view, for
 * every player near enough to hear it (talk.ts hears). Its look follows the painted HUD (hud-style.ts). It takes no input.
 */
import { captionNow, hears, type World } from '@wizard-sim/sim';

const CSS = `
.cap-line { position: absolute; left: 50%; top: 1.85vh; transform: translateX(-50%); z-index: 4; pointer-events: none; user-select: none;
  width: max-content; max-width: min(65vh, 90%); padding: .4em 1.1em .5em; text-align: center; border-radius: .5em;
  background: #1a0d18b3; border: .09em solid #c98b3c; box-shadow: 0 .15em .6em #000a, inset 0 0 0 .09em #3a2418;
  text-wrap: balance; font: 400 clamp(13px, 1.85vh, 26px)/1.35 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif; color: #f3e6cc; text-shadow: 0 1px 2px #000;
  opacity: 0; transition: opacity .15s; }
.cap-line.on { opacity: 1; }
.cap-line b { display: block; font-size: .72em; font-weight: 700; letter-spacing: .18em; text-transform: uppercase; color: #ffe2a0; }
`;

export class Captions {
  private readonly root = document.createElement('div');
  private readonly who = document.createElement('b');
  private readonly words = document.createElement('span');
  private shown = '';

  /** `host`: the element the 3D view lives in (it must be positioned). */
  constructor(host: HTMLElement) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    this.root.className = 'cap-line';
    this.root.append(this.who, this.words);
    host.append(this.root);
  }

  /** One frame, for the player in `seat` (below 0: a watcher, who hears all): writes only when the line changes. */
  update(w: World, seat: number): void {
    const now = captionNow(w), line = now && (seat < 0 || hears(w, seat, now.key)) ? now : undefined, key = line?.key ?? '';
    if (key === this.shown) return;
    this.shown = key;
    this.root.classList.toggle('on', !!line);
    if (!line) return; // an ending line keeps its words as it fades
    this.who.textContent = line.who; this.words.textContent = line.text;
    this.fit();
  }

  /** Shrinks the box to its words: balanced rows leave it as wide as its limit otherwise. */
  private fit(): void {
    this.root.style.width = '';
    const range = document.createRange();
    range.selectNodeContents(this.words);
    const rows = [...range.getClientRects()];
    range.selectNodeContents(this.who);
    rows.push(...range.getClientRects());
    if (rows.length) this.root.style.width = `${Math.ceil(Math.max(...rows.map((r) => r.width))) + 1}px`;
  }
}
