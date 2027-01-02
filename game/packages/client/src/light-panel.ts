/**
 * The buttons of the room to try the light in (sim barrow.ts inLightRoom, #barrow?at=light): which of two ways lights it, lamps to put down beside
 * you and take away again, one that goes round, and the doors. Alone only: what it changes isn't told to friends.
 */
import { doorShut, inLightRoom, shutLightRoom, type World } from '@wizard-sim/sim';
import { MOST_LAMPS, TRIAL, indoorWay, lampSpot } from './view3d/indoor-light';

const CSS = `
.lp { position: fixed; left: 14px; top: 60px; z-index: 19; width: 236px; padding: 12px 14px; border-radius: 10px;
  background: #1a1726e6; border: 1px solid #c98b3c; color: #f3e6cc; font: 14px/1.4 'Palatino Linotype', Palatino, Georgia, serif; }
.lp[hidden] { display: none; }
.lp b { display: block; color: #ffe2a0; margin: 9px 0 4px; } .lp b:first-child { margin-top: 0; }
.lp button { font: inherit; display: block; width: 100%; margin: 4px 0; text-align: left; color: #ffe2a0; background: #351a3a; border: 1px solid #7a5530; border-radius: 7px; cursor: pointer; padding: 5px 9px; }
.lp button:hover { background: #57295e; } .lp button:disabled { opacity: 0.45; cursor: default; }
.lp button.on { border-color: #ffe2a0; background: #6a3a1c; }
.lp .row { display: flex; gap: 6px; } .lp .row button { text-align: center; }
.lp small { display: block; margin-top: 8px; color: #cdb9a0; font-size: 13px; }
`;
const COLOURS = [['Warm', 0xffb070], ['Blue', 0x6f9cff], ['Green', 0x6fe08a]] as const;

export interface LightHost {
  world: World;
  /** Not now: somebody else plays too, or something lies over the game. */
  off(): boolean;
  /** The world was changed by hand: no log of it can be played again. */
  edited(): void;
}

export class LightPanel {
  private readonly el = document.createElement('div');
  private readonly syncs: (() => void)[] = [];

  constructor(private readonly host: LightHost) {
    const css = document.createElement('style'), { el } = this; css.textContent = CSS;
    el.className = 'lp'; el.hidden = true;
    for (const kind of ['pointerdown', 'mousedown', 'contextmenu'] as const) el.addEventListener(kind, (e) => e.stopPropagation());
    const head = (text: string): void => { const b = document.createElement('b'); b.textContent = text; el.append(b); };
    const button = (to: HTMLElement, text: () => string, press: () => void, look?: (b: HTMLButtonElement) => void): void => {
      const b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1;
      b.addEventListener('click', () => { press(); b.blur(); });
      // (written only when it changes: a label laid out again every frame costs)
      this.syncs.push(() => { const t = text(); if (b.textContent !== t) b.textContent = t; look?.(b); });
      to.append(b);
    };
    const w = host.world, here = (): readonly [number, number] => [w.bodies.x[0], w.bodies.y[0]];
    head('How the room is lit');
    for (const [way, name] of [['lamps', '2. Lamps worked out once'], ['cascades', '3. Radiance cascades']] as const) button(el, () => name, () => { TRIAL.way = way; }, (b) => b.classList.toggle('on', indoorWay(w) === way));
    head('Put a lamp beside you');
    const row = document.createElement('div'); row.className = 'row'; el.append(row);
    for (const [name, color] of COLOURS) button(row, () => name, () => { const at = lampSpot(w, ...here()); if (at && TRIAL.lamps.length < MOST_LAMPS) TRIAL.lamps.push({ x: at[0], y: at[1], color }); }, (b) => { b.disabled = TRIAL.lamps.length >= MOST_LAMPS; });
    button(el, () => 'Take the nearest one away', () => {
      const [x, y] = here(), far = TRIAL.lamps.map((l) => Math.hypot(l.x - x, l.y - y)), k = far.indexOf(Math.min(...far));
      if (k >= 0) TRIAL.lamps.splice(k, 1);
    }, (b) => { b.disabled = !TRIAL.lamps.length; });
    head('Things that move');
    button(el, () => (TRIAL.roams ? 'Stop the lamp that goes round' : 'A lamp that goes round the pillars'), () => { TRIAL.roams = !TRIAL.roams; }, (b) => b.classList.toggle('on', TRIAL.roams));
    button(el, () => (doorShut(w, 'south') ? 'Open the doors' : 'Shut the doors'), () => { shutLightRoom(w, !doorShut(w, 'south')); host.edited(); });
    const cost = document.createElement('small'); el.append(cost);
    let said = -1e9;
    this.syncs.push(() => {
      // (twice a second: a number that changes every frame can't be read)
      const now = performance.now(); if (now - said < 500) return; said = now;
      const t = TRIAL.ms === 0 ? 'The lamps that stand still cost nothing. Spells and the moving lamp shine through walls and pillars.' : !TRIAL.tells ? 'Walls and pillars stop all light. This browser doesn\'t say what that costs.' : Number.isNaN(TRIAL.ms) ? 'Walls and pillars stop all light. Measuring what that costs.' : `Walls and pillars stop all light. Working it out takes the graphics card about ${TRIAL.ms.toFixed(1)} ms a frame.`;
      if (cost.textContent !== t) cost.textContent = t;
    });
    document.body.append(css, el);
  }

  /** Every frame. */
  frame(): void {
    const show = inLightRoom(this.host.world) && !this.host.off();
    if (this.el.hidden === show) this.el.hidden = !show;
    if (show) for (const s of this.syncs) s();
  }
}
