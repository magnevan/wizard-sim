/**
 * The game master's place on the dev server (dev only, never in a build): between the game's pages and Claude, who
 * reads and moves through scripts/gm.mjs. The pages talk over Vite's own WebSocket (src/gm/wire.ts), Claude over HTTP
 * at /__gm/. One page is asked and believed: the lowest seat on a trip, the newest of those. Every message, move, its
 * reason and the players' verdict goes in a file a day under game/gm-log/, which git ignores: it holds what players said.
 * why: code/2026-12-25-live-game-master
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import type { FromPage, GmBoard, MoveRow, TalkRow, ToPage } from '../src/gm/wire';

/** A page's way back: Vite's client, or a test's. */
export interface PageLine { send(event: string, data: unknown): void }
interface Page { line: PageLine; trip: boolean; seat: number; order: number }

const ANSWER_MS = 8000;
/** Claude is away when nothing has been heard from it for so long. */
const AWAY_MS = 4 * 60e3;
const MAX_TEXT = 600, KEEP = 200;

export class GmHub {
  private pages = new Map<PageLine, Page>();
  private order = 0;
  private asks = new Map<number, (a: FromPage['gm:answer']) => void>();
  private asked = 0;
  private news: { text: string; wake: boolean }[] = [];
  private waiting: (() => void) | null = null;
  private heard = 0;
  private moves: MoveRow[] = [];
  private talk: TalkRow[] = [];
  private said = '';

  constructor(private log: (row: Record<string, unknown>) => void, private now: () => number = Date.now) {}

  private board(): GmBoard {
    const gm = this.waiting ? 'listening' : this.now() - this.heard < AWAY_MS ? 'thinking' : 'away';
    // (what they haven't met is told without what it is, so a page's console can't spoil it either)
    return { gm, moves: this.moves.map((m) => (m.met ? m : { id: m.id, says: '', why: '', met: false })), talk: this.talk };
  }
  /** Sends the board to every page, if it changed. */
  show(): void {
    const b = this.board(), s = JSON.stringify(b);
    if (s === this.said) return;
    this.said = s;
    for (const p of this.pages.values()) p.line.send('gm:board', b);
  }
  private tell(text: string, wake: boolean): void {
    this.news.push({ text, wake });
    if (this.news.length > KEEP) this.news.shift();
    if (wake) this.waiting?.();
  }
  private get main(): Page | undefined { return [...this.pages.values()].filter((p) => p.trip).sort((a, b) => a.seat - b.seat || b.order - a.order)[0]; }

  // ---- the pages' side

  gone(line: PageLine): void {
    const was = this.main;
    this.pages.delete(line);
    if (was?.line === line && !this.main) this.tell('The game was closed, or left the trip.', false);
  }

  from<K extends keyof FromPage>(line: PageLine, event: K, data: FromPage[K]): void {
    const on: { [E in keyof FromPage]: (d: FromPage[E]) => void } = {
      'gm:hello': (d) => {
        const was = this.main;
        this.pages.set(line, { line, trip: !!d.trip, seat: Number(d.seat) || 0, order: ++this.order });
        line.send('gm:board', this.board());
        if (!was && this.main) { this.log({ kind: 'trip' }); this.tell('A trip is on.', true); } else if (was && !this.main) this.tell('The game left the trip.', false);
      },
      'gm:news': (d) => { if (this.main?.line === line) for (const n of d.news) { this.log({ kind: 'news', tick: n.tick, text: n.text }); this.tell(n.text, n.wake); } },
      'gm:met': (d) => { const m = this.moves.find((x) => x.id === d.id); if (this.main?.line === line && m && !m.met) { m.met = true; this.log({ kind: 'met', id: m.id }); } },
      'gm:message': (d) => {
        const text = String(d.text).trim().slice(0, MAX_TEXT), who = `Player ${(Number(d.seat) || 0) + 1}`;
        if (!text) return;
        this.talk.push({ id: this.id(), who, text });
        this.log({ kind: 'message', who, text });
        this.tell(`${who} writes: ${JSON.stringify(text)}`, true);
      },
      'gm:verdict': (d) => {
        const m = this.moves.find((x) => x.id === d.id);
        if (!m?.met) return;
        m.good = !!d.good; m.note = String(d.note ?? '').trim().slice(0, MAX_TEXT);
        this.log({ kind: 'verdict', id: m.id, good: m.good, note: m.note, says: m.says, why: m.why });
        this.tell(`Verdict on "${m.says}": ${m.good ? 'good' : 'bad'}${m.note ? `, ${JSON.stringify(m.note)}` : ''}`, !m.good);
      },
      'gm:answer': (d) => { this.asks.get(d.n)?.(d); this.asks.delete(d.n); },
    };
    on[event]?.(data);
    this.show();
  }

  private id(): string { return `${this.now().toString(36)}-${++this.asked}`; }
  private ask(what: 'look' | 'move', words: string[] = [], why = '', id = ''): Promise<FromPage['gm:answer']> {
    const n = ++this.asked, to = this.main;
    if (!to) return Promise.resolve({ n, ok: false, text: 'No game is on the trip. In the game: Esc, Scenarios, A trip through the wilds.' });
    return new Promise((done) => {
      const late = setTimeout(() => { this.asks.delete(n); done({ n, ok: false, text: 'The game did not answer: its tab may be hidden, or still loading.' }); }, ANSWER_MS);
      this.asks.set(n, (a) => { clearTimeout(late); done(a); });
      to.line.send('gm:ask', { n, id, what, words, why } satisfies ToPage['gm:ask']);
    });
  }

  // ---- Claude's side

  /** The news since it was last read, and the trip as it is now. */
  private async read(): Promise<string> {
    const news = this.news.splice(0).map((n) => `- ${n.text}`), now = await this.ask('look');
    return `${news.length ? `News:\n${news.join('\n')}\n\n` : ''}${now.text}\n`;
  }
  async look(): Promise<string> { this.heard = this.now(); this.show(); return this.read(); }

  /** Answers when there is news worth thinking about, or after `ms`. `gone`: whoever waits hung up. */
  async wait(ms: number, gone: (stop: () => void) => void = () => {}): Promise<string> {
    this.waiting?.(); // (one wait at a time: the older one is let go)
    let left = false;
    if (!this.news.some((n) => n.wake)) await new Promise<void>((done) => {
      const end = (): void => { clearTimeout(late); if (this.waiting === end) this.waiting = null; done(); };
      const late = setTimeout(end, ms);
      this.waiting = end;
      gone(() => { left = true; end(); });
      this.show();
    });
    this.heard = this.now(); this.show();
    if (left) return '';
    if (!this.news.some((n) => n.wake)) return 'Nothing new. Wait again.\n';
    return this.read();
  }

  async move(words: string[], why: string): Promise<{ ok: boolean; text: string }> {
    this.heard = this.now();
    if (!why.trim()) return { ok: false, text: 'Say why: --why "...". The players judge the move by it, and later maps learn from it.' };
    const id = this.id(), a = await this.ask('move', words, why, id);
    if (a.ok) this.moves.push({ id, says: a.says ?? words.join(' '), why: why.trim(), met: false });
    if (words.length) this.log({ kind: a.ok ? 'move' : 'refused', id, move: words.join(' '), why, ...(a.ok ? { says: a.says } : { text: a.text }) });
    this.show();
    return { ok: a.ok, text: a.text };
  }

  say(text: string): void {
    this.heard = this.now();
    this.talk.push({ id: this.id(), who: 'Game master', text: text.trim().slice(0, MAX_TEXT) });
    this.log({ kind: 'said', text });
    this.show();
  }

  async http(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://gm'), end = (code: number, text: string): void => { res.statusCode = code; res.setHeader('content-type', 'text/plain; charset=utf-8'); res.end(text); };
    // (a header no other site's page can send without the server's leave, so only something on this machine moves the game)
    if (req.headers['x-gm'] !== '1') return end(403, 'This is for scripts/gm.mjs.\n');
    if (req.method === 'GET' && url.pathname === '/look') return end(200, await this.look());
    const waits = /^\/wait\/(\d+)$/.exec(url.pathname);
    if (req.method === 'GET' && waits) {
      const s = Number(waits[1]);
      return end(200, await this.wait(1000 * Math.min(3600, Math.max(1, s || 540)), (stop) => res.on('close', stop)));
    }
    if (req.method !== 'POST') return end(404, 'look, wait, move or say.\n');
    let body = '';
    for await (const c of req) { body += c; if (body.length > 1e4) return end(413, 'Too long.\n'); }
    let d: { words?: unknown; why?: unknown; text?: unknown };
    try { d = JSON.parse(body); } catch { return end(400, 'Not JSON.\n'); }
    if (url.pathname === '/move') { const a = await this.move(Array.isArray(d.words) ? d.words.map(String) : [], String(d.why ?? '')); return end(a.ok ? 200 : 409, `${a.text}\n`); }
    if (url.pathname === '/say' && String(d.text ?? '').trim()) { this.say(String(d.text)); return end(200, 'Said.\n'); }
    return end(404, 'look, wait, move or say.\n');
  }
}

const EVENTS = ['gm:hello', 'gm:news', 'gm:met', 'gm:message', 'gm:verdict', 'gm:answer'] as const;

export function gameMaster(gameDir: string): Plugin {
  const dir = join(gameDir, 'gm-log');
  return {
    name: 'game-master', apply: 'serve',
    configureServer(server) {
      const hub = new GmHub((row) => {
        const at = new Date().toISOString();
        mkdirSync(dir, { recursive: true });
        appendFileSync(join(dir, `${at.slice(0, 10)}.jsonl`), `${JSON.stringify({ at, ...row })}\n`);
      });
      const known = new WeakSet<object>();
      for (const e of EVENTS) server.ws.on(e, (data, client) => {
        if (!known.has(client.socket)) { known.add(client.socket); lines.set(client.socket, { send: (ev, d) => client.send(ev, d) }); client.socket.on('close', () => { hub.gone(lines.get(client.socket)!); hub.show(); }); }
        hub.from(lines.get(client.socket)!, e, data);
      });
      const lines = new WeakMap<object, PageLine>();
      const tick = setInterval(() => hub.show(), 5000);
      tick.unref();
      server.httpServer?.on('close', () => clearInterval(tick));
      server.middlewares.use('/__gm/', (req, res) => { void hub.http(req, res).catch((e: Error) => { res.statusCode = 500; res.end(`${e.message}\n`); }); });
    },
  };
}
