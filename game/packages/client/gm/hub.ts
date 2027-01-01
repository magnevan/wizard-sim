/**
 * The game master's place on the dev server (dev only, never in a build): between the game's pages and Claude, who
 * reads and moves through scripts/gm.mjs. Only this machine may do that, and only its own pages are asked and
 * believed; a friend's page over the network shows the panel, and can write and judge. The pages talk over Vite's own WebSocket (src/gm/wire.ts), Claude over HTTP
 * at /__gm/. One page is asked: the lowest seat on a trip or at the fights, the newest of those. Every message, move, its
 * reason and the players' verdict goes in a file a day under game/gm-log/, which git ignores: it holds what players said.
 * why: code/2026-12-25-live-game-master
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import type { Place } from '../src/gm/link';
import { QUESTIONS, type FromPage, type GmBoard, type MoveRow, type Question, type TalkRow, type ToPage } from '../src/gm/wire';

/** A page's way back: Vite's client, or a test's. */
export interface PageLine { send(event: string, data: unknown): void; /** On this machine. */ local: boolean }
interface Page { line: PageLine; at: Place; seat: number; order: number }

const ANSWER_MS = 8000;
/** A page that gets to a move later than this doesn't make it: in a match one can take 3 s to be made (link.ts), and it has to be answered for by ANSWER_MS. */
const MOVE_MS = 4000;
/** Claude is away when nothing has been heard from it for so long. */
const AWAY_MS = 4 * 60e3;
const MAX_TEXT = 600, KEEP = 200, KEEP_ROWS = 60;
/** The most a fight sent to a page may hold, characters (sim made.ts says what it takes of it). */
const MAX_FIGHT = 16000;
const PLACES: Readonly<Record<Place, string>> = { trip: 'the trip', fights: 'the fights', '': 'nowhere' };
const SEATS = 4;
const seatOf = (v: unknown): number => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < SEATS ? (v as number) : SEATS - 1);
const onThisMachine = (address: string | undefined): boolean => address === '::1' || /^(::ffff:)?127\./.test(address ?? '');

export class GmHub {
  private pages = new Map<PageLine, Page>();
  private order = 0;
  private asks = new Map<number, { of: PageLine; done: (a: FromPage['gm:answer']) => void }>();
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
  private get main(): Page | undefined { return [...this.pages.values()].filter((p) => p.at && p.line.local).sort((a, b) => a.seat - b.seat || b.order - a.order)[0]; }

  // ---- the pages' side

  gone(line: PageLine): void {
    const was = this.main;
    this.pages.delete(line);
    if (was?.line !== line) return;
    // (a fight waits in its page alone, and is gone with it: the same one can be sent again)
    const lost = was.at === 'fights' ? this.moves.filter((m) => !m.met) : [];
    this.moves = this.moves.filter((m) => !lost.includes(m));
    if (!this.main || lost.length) this.tell(`The game was closed, or left ${PLACES[was.at]}.${lost.length ? ' Your waiting fight went with it: make it again once they are back.' : ''}`, false);
  }

  from<K extends keyof FromPage>(line: PageLine, event: K, data: FromPage[K]): void {
    const on: { [E in keyof FromPage]: (d: FromPage[E]) => void } = {
      'gm:hello': (d) => {
        const from = this.main?.at ?? '';
        this.pages.set(line, { line, at: d.at === 'trip' || d.at === 'fights' ? d.at : '', seat: seatOf(d.seat), order: ++this.order });
        line.send('gm:board', this.board());
        const now = this.main;
        if (now && now.at !== from) { this.log({ kind: now.at }); this.tell(now.at === 'trip' ? 'A trip is on.' : 'Somebody is at the fights to rate.', true); } else if (from && !now) this.tell(`The game left ${PLACES[from]}.`, false);
      },
      'gm:fresh': () => {
        if (this.main?.line !== line) return;
        for (const m of this.moves) if (!m.met) this.log({ kind: 'never met', id: m.id });
        this.moves = this.moves.filter((m) => m.met);
      },
      'gm:news': (d) => { if (this.main?.line === line) for (const n of d.news) { this.log({ kind: 'news', tick: n.tick, text: n.text, players: n.players }); this.tell(n.text, n.wake); } },
      'gm:met': (d) => { const m = this.moves.find((x) => x.id === d.id); if (this.main?.line === line && m && !m.met) { m.met = true; this.log({ kind: 'met', id: m.id }); } },
      'gm:message': (d) => {
        const text = String(d.text).trim().slice(0, MAX_TEXT), who = `Player ${seatOf(d.seat) + 1}`;
        if (!text) return;
        this.talk = [...this.talk, { id: this.id(), who, text }].slice(-KEEP_ROWS);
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
      'gm:answer': (d) => { const a = this.asks.get(d.n); if (a?.of === line) { this.asks.delete(d.n); a.done(d); } },
    };
    if (!data || typeof data !== 'object') return;
    on[event]?.(data);
    this.show();
  }

  private id(): string { return `${this.now().toString(36)}-${++this.asked}`; }
  private ask(what: ToPage['gm:ask']['what'], words: string[] = [], why = '', id = ''): Promise<FromPage['gm:answer']> {
    const n = ++this.asked, to = this.main;
    if (!to) return Promise.resolve({ n, ok: false, text: 'No game is on a trip or at the fights. In the game: Esc, Scenarios, A trip through the wilds or The hall of doors.' });
    return new Promise((done) => {
      const late = setTimeout(() => { this.asks.delete(n); done({ n, ok: false, text: 'The game did not answer: its tab may be hidden, or still loading.' }); }, ANSWER_MS);
      this.asks.set(n, { of: to.line, done: (a) => { clearTimeout(late); done(a); } });
      to.line.send('gm:ask', { n, id, what, words, why, until: this.now() + MOVE_MS } satisfies ToPage['gm:ask']);
    });
  }

  // ---- Claude's side

  /** The news since it was last read, and the trip as it is now. */
  private async read(gone: () => boolean): Promise<string> {
    const now = await this.ask('look');
    if (gone()) return ''; // (nobody reads it: the news stays for the next one)
    const news = this.news.splice(0).map((n) => `- ${n.text}`);
    return `${news.length ? `News:\n${news.join('\n')}\n\n` : ''}${now.text}\n`;
  }
  async look(gone = (): boolean => false): Promise<string> { this.heard = this.now(); this.show(); return this.read(gone); }

  /** One of the QUESTIONS, about a stop, words to look for, or nothing. Logged: what is asked for often belongs in the news. */
  async question(what: Question, about: string): Promise<{ ok: boolean; text: string }> {
    this.heard = this.now();
    this.log({ kind: 'asked', what, about });
    this.show();
    return this.ask(what, about ? [about] : []);
  }

  /** Answers when there is news worth thinking about, or after `ms`. `hangsUp` is told what to call if whoever waits hangs up. */
  async wait(ms: number, hangsUp: (stop: () => void) => void = () => {}): Promise<string> {
    this.waiting?.(); // (one wait at a time: the older one is let go)
    let left = false, stop = (): void => {};
    hangsUp(() => { left = true; stop(); });
    if (!this.news.some((n) => n.wake)) await new Promise<void>((done) => {
      const end = (): void => { clearTimeout(late); if (this.waiting === end) this.waiting = null; done(); };
      const late = setTimeout(end, ms);
      this.waiting = end;
      stop = end;
      this.show();
    });
    this.heard = this.now(); this.show();
    if (left) return '';
    if (!this.news.some((n) => n.wake)) return 'Nothing new. Wait again.\n';
    return this.read(() => left);
  }

  async move(words: string[], why: string): Promise<{ ok: boolean; text: string }> {
    this.heard = this.now();
    if (!why.trim()) return { ok: false, text: 'Say why: --why "...". The players judge the move by it, and later maps learn from it.' };
    const id = this.id(), a = await this.ask('move', words, why, id);
    if (a.ok) this.moves = [...this.moves, { id, says: a.says ?? words.join(' '), why: why.trim(), met: !!a.met }].slice(-KEEP_ROWS);
    if (words.length) this.log({ kind: a.ok ? 'move' : 'refused', id, move: words.join(' '), why, ...(a.ok ? { says: a.says } : { text: a.text }) });
    this.show();
    return { ok: a.ok, text: a.text };
  }

  /** The next fight for whoever is at the fights, as JSON. */
  async make(fight: string, why: string): Promise<{ ok: boolean; text: string }> {
    this.heard = this.now();
    if (!why.trim()) return { ok: false, text: 'Say why: --why "...". The player reads it once they have rated the fight, and later fights learn from it.' };
    const id = this.id(), a = await this.ask('make', [fight], why, id);
    if (a.ok) this.moves = [...this.moves.filter((m) => m.met || m.id !== a.drops), { id, says: a.says ?? 'Made a fight', why: why.trim(), met: false }].slice(-KEEP_ROWS);
    this.log({ kind: a.ok ? 'made' : 'refused', id, why, fight, text: a.text });
    this.show();
    return { ok: a.ok, text: a.text };
  }

  say(text: string): void {
    this.heard = this.now();
    this.talk = [...this.talk, { id: this.id(), who: 'Game master', text: text.trim().slice(0, MAX_TEXT) }].slice(-KEEP_ROWS);
    this.log({ kind: 'said', text });
    this.show();
  }

  async http(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://gm'), end = (code: number, text: string): void => { res.statusCode = code; res.setHeader('content-type', 'text/plain; charset=utf-8'); res.end(text); };
    // (the header is one no other site's page can send without the server's leave)
    if (req.headers['x-gm'] !== '1' || !onThisMachine(req.socket.remoteAddress)) return end(403, 'This is for scripts/gm.mjs.\n');
    if (req.method === 'GET' && url.pathname === '/look') return end(200, await this.look(() => res.destroyed));
    const asks = /^\/(\w+)(?:\/([^/]*))?$/.exec(url.pathname), what = QUESTIONS.find((q) => q === asks?.[1]);
    if (req.method === 'GET' && what) { const a = await this.question(what, decodeURIComponent(asks![2] ?? '')); return end(a.ok ? 200 : 409, `${a.text}\n`); }
    const waits = /^\/wait\/(\d+)$/.exec(url.pathname);
    if (req.method === 'GET' && waits) {
      const s = Number(waits[1]);
      return end(200, await this.wait(1000 * Math.min(3600, Math.max(1, s || 540)), (stop) => res.on('close', stop)));
    }
    if (req.method !== 'POST') return end(404, 'look, wait, fight, foes, players, knobs, ratings, move, make or say.\n');
    let body = '';
    for await (const c of req) { body += c; if (body.length > 2 * MAX_FIGHT) return end(413, 'Too long.\n'); }
    let d: { fight?: unknown; words?: unknown; why?: unknown; text?: unknown };
    try { d = JSON.parse(body); } catch { return end(400, 'Not JSON.\n'); }
    if (url.pathname === '/move') { const a = await this.move(Array.isArray(d.words) ? d.words.map(String) : [], String(d.why ?? '')); return end(a.ok ? 200 : 409, `${a.text}\n`); }
    if (url.pathname === '/make') { const f = String(d.fight ?? ''), a = f.length > MAX_FIGHT ? { ok: false, text: 'That fight is too long.' } : await this.make(f, String(d.why ?? '')); return end(a.ok ? 200 : 409, `${a.text}\n`); }
    if (url.pathname === '/say' && String(d.text ?? '').trim()) { this.say(String(d.text)); return end(200, 'Said.\n'); }
    return end(404, 'look, wait, fight, foes, players, knobs, ratings, move, make or say.\n');
  }
}

const EVENTS = ['gm:hello', 'gm:fresh', 'gm:news', 'gm:met', 'gm:message', 'gm:verdict', 'gm:answer'] as const;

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
      const lines = new WeakMap<object, PageLine>(), local = new WeakSet<object>();
      server.ws.on('connection', (socket, req) => { if (onThisMachine(req.socket.remoteAddress)) local.add(socket); });
      for (const e of EVENTS) server.ws.on(e, (data, client) => {
        let line = lines.get(client.socket);
        if (!line) {
          const made: PageLine = line = { send: (ev, d) => client.send(ev, d), local: local.has(client.socket) };
          lines.set(client.socket, made);
          client.socket.on('close', () => { hub.gone(made); hub.show(); });
        }
        hub.from(line, e, data);
      });
      const tick = setInterval(() => hub.show(), 5000);
      tick.unref();
      server.httpServer?.on('close', () => clearInterval(tick));
      server.middlewares.use('/__gm/', (req, res) => { void hub.http(req, res).catch((e: Error) => { res.statusCode = 500; res.end(`${e.message}\n`); }); });
    },
  };
}
