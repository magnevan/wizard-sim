/**
 * Downloads the game while people gather in the lobby, so Start mostly finds it in the browser's cache. The build lists
 * the files each room needs (dist/game-files.json, vite.config.ts gameFiles); they come a few at a time, at low
 * priority, and nothing is read or decoded here. The dev server has no list, and a reader who asked the browser to save
 * data is left alone.
 * why: code/2026-12-23-lobby-downloads-ahead
 */
export interface GameFiles { all: string[]; rooms: Record<string, string[]> }

/** Files at once: enough to fill the line, few enough that the game's own requests aren't stuck behind them. */
const AT_ONCE = 4;
/** How long a pick must stand before its room's files come (ms): a host trying the cards downloads one place, not each. */
const SETTLE = 2500;

const saving = (): boolean => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;
/** One file into the cache: read to its end, or the browser may keep none of it. */
const fetchFile = async (file: string): Promise<void> => { const r = await fetch(import.meta.env.BASE_URL + file, { priority: 'low' }); await r.arrayBuffer(); };
const fetchList = async (): Promise<GameFiles | null> => {
  if (import.meta.env.DEV || saving()) return null;
  const r = await fetch(`${import.meta.env.BASE_URL}game-files.json`);
  return r.ok ? await r.json() as GameFiles : null;
};

export class Ahead {
  private readonly asked = new Set<string>();
  private queue: string[] = [];
  private room = '';
  private list: GameFiles | null = null;
  private busy = 0;
  private off = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly get = fetchFile, private readonly getList = fetchList) {}

  /** The lobby itself is up: the downloads may start. */
  async begin(): Promise<void> {
    this.list = await this.getList().catch(() => null);
    this.plan();
  }

  /** The room the party is going to. */
  want(room: string | undefined): void {
    if (!room || room === this.room) return;
    const first = this.room === '';
    this.room = room;
    clearTimeout(this.timer);
    if (first) this.plan(); else { this.queue = []; this.timer = setTimeout(() => this.plan(), SETTLE); }
  }

  /** The game is starting and asks for its own files now; what is on its way still arrives. */
  stop(): void { this.off = true; clearTimeout(this.timer); this.queue = []; }

  private plan(): void {
    if (this.off || !this.list || !this.room) return;
    this.queue = [...this.list.all, ...this.list.rooms[this.room] ?? []].filter((f) => !this.asked.has(f));
    while (this.busy < AT_ONCE && this.queue.length) void this.next();
  }

  private async next(): Promise<void> {
    const file = this.queue.shift()!;
    this.asked.add(file); this.busy++;
    await this.get(file).catch(() => undefined);   // (the game asks again, and says so if it fails)
    this.busy--;
    if (this.queue.length) void this.next();
  }
}
