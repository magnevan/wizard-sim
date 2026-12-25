/**
 * The page's end of the live game master (gm/hub.ts on the dev server; dev only, so main3d.ts imports it behind DEV): sends the
 * trip's news, answers what Claude asks, and makes its moves as cheats, so in a match every player's page makes them on the same tick.
 */
import type { World } from '@wizard-sim/sim';
import { beaten, met, readMove, refusal, type GmMove } from './moves';
import { GmPanel } from './panel';
import { PanelButton } from '../panel-bar';
import { TripWatch, type News } from './watch';
import type { FromPage, GmBoard, ToPage } from './wire';

export interface GmHost {
  world: World;
  seat: () => number;
  /** Puts a cheat in the game: in a match through this player's input (lazy-panels.ts ToolsSlot). */
  cheat: (c: GmMove['cheat']) => void;
  /** Into the match log, beside the inputs. */
  note: (kind: string, data: Record<string, string>) => void;
}

/** Ticks between two looks at whether the players have met a move. */
const MET_TICKS = 30;

export class GmLink {
  private watch: TripWatch | null = null;
  private ahead: { id: string; move: GmMove; was: number }[] = [];
  private hello = '';
  private last = -1;
  private readonly button = new PanelButton('right', 'F10', 'Master', 'Write to the game master', 5);
  private readonly panel: GmPanel;

  constructor(private host: GmHost, private send: <K extends keyof FromPage>(event: K, data: FromPage[K]) => void) {
    this.panel = new GmPanel(this.button, {
      message: (text) => send('gm:message', { seat: host.seat(), text }),
      verdict: (id, good, note) => send('gm:verdict', { id, good, note }),
    });
    this.greet();
  }

  /** Says who we are, when that has changed. */
  greet(again = false): void {
    const d = { trip: !!this.host.world.trip, seat: this.host.seat() }, s = JSON.stringify(d);
    if (s === this.hello && !again) return;
    this.hello = s;
    this.button.el.style.display = d.trip ? '' : 'none';
    if (!d.trip && this.panel.isOpen) this.panel.toggle();
    this.send('gm:hello', d);
  }

  /** After every step the player saw. */
  step(): void {
    const w = this.host.world, t = w.clock[0];
    this.greet();
    if (!w.trip) { this.watch = null; this.ahead = []; return; }
    // (another trip: a room switch, a match begun, a rejoin)
    if (!this.watch || t < this.last || t > this.last + 600) { this.watch = new TripWatch(w); this.ahead = []; }
    this.last = t;
    const news: News[] = this.watch.step(w);
    if (news.length) this.send('gm:news', { news });
    if (t % MET_TICKS === 0) this.ahead = this.ahead.filter((a) => { if (!met(w, a.move, a.was)) return true; this.send('gm:met', { id: a.id }); return false; });
  }

  board(b: GmBoard): void { this.panel.show(b); }

  ask(d: ToPage['gm:ask']): void {
    const w = this.host.world, answer = (ok: boolean, text: string, says?: string): void => this.send('gm:answer', { n: d.n, ok, text, says });
    if (d.what === 'look') { answer(true, w.trip ? (this.watch ??= new TripWatch(w)).text(w) : 'The game is not on the trip.'); return; }
    const m = readMove(d.words);
    if (typeof m === 'string') { answer(false, m); return; }
    const no = refusal(w, m);
    if (no) { answer(false, no); return; }
    this.ahead.push({ id: d.id, move: m, was: beaten(w) });
    this.host.cheat(m.cheat);
    this.host.note('game master', { move: d.words.join(' '), why: d.why.slice(0, 300) });
    answer(true, `Done. ${m.says}.`, m.says);
  }
}

/** Starts the link on a dev server's page. */
export function startGm(host: GmHost): GmLink | null {
  const hot = import.meta.hot;
  if (!hot) return null;
  const link = new GmLink(host, (event, data) => hot.send(event as string, data));
  hot.on('gm:board', (b: GmBoard) => link.board(b));
  hot.on('gm:ask', (d: ToPage['gm:ask']) => link.ask(d));
  hot.on('vite:ws:connect', () => link.greet(true));
  return link;
}
