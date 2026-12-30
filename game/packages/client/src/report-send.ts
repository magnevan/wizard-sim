/**
 * What a report (report.ts) is made of, and where it goes: a text anyone can read, the match log (match-log.ts) for
 * replaying, and a picture. The text is shown to the player before anything is sent, and it is the whole of what is
 * sent beside the log and the picture: nothing about who they are goes in (no name, room code, address or account).
 *
 * REPORT_URL is public, as everything on a static page is: it can only take a report in, never read one back, and the
 * far side limits size and number. why: code/2026-12-22-reports-inbox
 */
import { BUILD_COMMIT, SIM_BUILD } from './build-id';
import type { FightRating } from './challenge-run';
import type { FightNote } from './fight-log';
import type { LegFile, MatchLogFile, Note } from './match-log';

/** Where reports are posted. With '' the box opens a GitHub issue instead. */
const REPORT_URL: string = 'https://script.google.com/macros/s/AKfycbzQzztT0vnit3DbBY194pXG0c4Qx8RQf6bsc9KS4YEd25wqC0s0fkh3swOsB7M1AUWalA/exec';
/** The address in use; scripts/report-check.mjs sets its own on the window before the page runs (no link can). */
export const reportUrl = (): string => (window as unknown as { __reportUrl?: string }).__reportUrl ?? REPORT_URL;

/** The receiver turns away more than this. */
const MAX_BYTES = 8 << 20;
/** Nobody waits for it (report-outbox.ts), and the inbox has been seen to take 45 s over a small report. */
const SEND_MS = 180_000;

export interface About {
  where: { name: string; id: string };
  checkpoint?: string;
  /** Where the sender stood (sim u): online their own wizard, or else the middle of the party on their machine. */
  at?: [number, number];
  /** The Stats panel's rows. */
  rows: [string, string][];
  /** The machine: browser, graphics, window, a line each. */
  machine: string[];
  /** The last load's timing, as text. */
  load?: string;
}

export interface ReportFile { kind: 'wizard-sim-report'; v: 1; id: string; note: string; made: string; commit: string; sim: string; about: About; log: MatchLogFile | null; /** The answers about one of the fights to rate (challenge-run.ts); tools/challenges/ratings.mjs collects them. */ rated?: FightRating; /** A note on one of those fights, by itself. */ noted?: FightNote }

/** Short enough to say aloud, and its first part sorts by time. */
export const newReportId = (now = Date.now()): string => `R-${Math.floor(now / 1000).toString(36)}-${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`;

export function makeReport(note: string, id: string, about: About, log: MatchLogFile | null): ReportFile {
  return { kind: 'wizard-sim-report', v: 1, id, note, made: new Date().toISOString(), commit: BUILD_COMMIT, sim: SIM_BUILD, about, log };
}

/** A tick as minutes and seconds of play. */
export const clock = (tick: number): string => `${Math.floor(tick / 3600)}:${String(Math.floor((tick % 3600) / 60)).padStart(2, '0')}`;

const seatName = (s: unknown): string => `Player ${Number(s) + 1}`;
function noteText(n: Note): string {
  switch (n.kind) {
    case 'downed': return `${seatName(n.seat)} went down`;
    case 'up': return `${seatName(n.seat)} got up`;
    case 'wiped': return 'Everyone was down';
    case 'wave': return `Wave ${n.wave} began`;
    case 'wave clear': return `Wave ${n.wave} cleared`;
    case 'checkpoint': return `Checkpoint ${n.id}`;
    case 'seat': return `${seatName(n.seat)} is ${n.is === 'here' ? 'back' : n.is}`;
    case 'desync': return `DESYNC with ${seatName(n.seat)} at tick ${n.at} (ours ${Number(n.mine).toString(16)}, theirs ${Number(n.theirs).toString(16)})`;
    case 'lag spike': return `Lag spike of ${n.ms} ms: ${n.why}`;
    case 'long frame': return `One frame took ${n.ms} ms`;
    case 'judged': return `Pack "${n.pack}" looked ${n.looked} of 5, was ${n.was} of 5 (${n.secs} s, ${n.lost} health lost, ${n.falls} ${n.falls === 1 ? 'fall' : 'falls'})`;
    case 'error': return `ERROR${n.times ? ` (${n.times} times)` : ''} ${n.text}`;
    default: return n.kind[0].toUpperCase() + n.kind.slice(1);
  }
}

/** How deep the rewinds went and what they took: the usual row, and the longest rewind with the longest frame of its five seconds beside it. */
function rewindText(times: LegFile['times']): string[] {
  const rows = times.filter((r) => r[8]);
  if (!rows.length) return []; // offline, none, or a report that doesn't hold them
  const usual = (k: 7 | 9) => { const v = rows.map((r) => r[k]!).sort((a, b) => a - b); return v[v.length >> 1]; };
  const most = (k: 8 | 10) => Math.max(...rows.map((r) => r[k]!)), [at, , frame] = rows.find((r) => r[10] === most(10))!;
  return [`Rewinds: usually ${usual(7)} ticks in ${usual(9)} ms; the longest took ${most(10)} ms (${clock(at)}, longest frame then ${frame} ms), the deepest went back ${most(8)} ticks`];
}

function legText(l: LegFile): string[] {
  const head = l.match ? `Online match ${l.match}, this page played seat ${l.seat! + 1} of ${l.players}` : 'Offline';
  const t = l.times;
  const mean = (k: 1 | 3) => Math.round(t.reduce((n, r) => n + r[k], 0) / t.length), most = (k: 2 | 3) => Math.max(...t.map((r) => r[k]));
  return [
    `## ${l.room}: ${head}`,
    `Ticks ${l.first} to ${l.first + l.ticks} (${clock(l.first)} to ${clock(l.first + l.ticks)})${l.runes ? ', all runes (?runes=1)' : ''}${l.sword ? ', the Flame sword trial (?sword=1)' : ''}${l.keyframes.some((k) => k.edited) ? ', changed by hand in the Tools panel' : ''}`,
    ...l.tunes.filter((x) => Object.keys(x.map).length).map((x) => `Tuning from tick ${x.at}: ${JSON.stringify(x.map)}`),
    ...(t.length ? [`Frames: ${mean(1)} a second on average, ${Math.min(...t.map((r) => r[1]))} at worst; longest frame ${most(2)} ms`] : []),
    ...(t.length && l.match ? [`Network: round trip ${mean(3)} ms on average, ${most(3)} at worst; ${t.reduce((n, r) => n + r[4], 0)} ticks replayed, ${t.reduce((n, r) => n + r[5], 0)} waited`] : []),
    ...rewindText(t),
    ...l.notes.map((n) => `${clock(n.tick)}  (tick ${n.tick})  ${noteText(n)}`),
  ];
}

/** Where the sender stood, and the address that starts the room there (sim arrive.ts hereCheckpoint); a generated land only while its file is about. */
export function standing(a: About): string | null {
  if (!a.at) return null;
  const [x, y] = a.at.map((v) => Math.round(v * 10) / 10);
  return `${x}, ${y} (to start there: ?at=here:${x},${y}#${a.where.id})`;
}

/** The report in words: what the player is shown, and what a reader opens first. */
export function reportText(r: ReportFile): string {
  const a = r.about;
  return [
    `# Wizard Sim report ${r.id}`, '', r.note || '(no note)', '',
    `Where: ${a.where.name} (#${a.where.id})${a.checkpoint ? `, checkpoint ${a.checkpoint}` : ''}`,
    ...(a.at ? [`Standing at: ${standing(a)}`] : []),
    `Made: ${r.made}`,
    `Build: commit ${r.commit}, sim ${r.sim}`,
    ...a.machine, '',
    ...(r.log ? [`# The match, newest last (now at tick ${r.log.now.tick})`, '', ...r.log.legs.flatMap((l) => [...legText(l), ''])] : ['No match log.', '']),
    '# State', '', ...a.rows.map(([k, v]) => `${k}: ${v}`),
    ...(a.load ? ['', '# Last load', '', a.load] : []),
  ].join('\n');
}

export async function gzip(text: string): Promise<Uint8Array> {
  const s = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

function b64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Posts a report. Rejects with a reason fit to show. `picture`: a JPEG data URL. */
export async function sendReport(r: ReportFile, picture: string | null, url = reportUrl()): Promise<void> {
  const body = JSON.stringify({ v: 1, id: r.id, text: reportText(r), log: b64(await gzip(JSON.stringify(r))), picture: picture?.split(',')[1] ?? '' });
  if (body.length > MAX_BYTES) throw new Error('it is too big');
  let res: Response;
  // text/plain keeps this a "simple" request: the receiver can't answer a browser's preflight
  try { res = await fetch(url, { method: 'POST', headers: { 'content-type': 'text/plain;charset=utf-8' }, body, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(SEND_MS) }); }
  catch (err) {
    throw new Error((err as Error).name === 'TimeoutError' ? 'no answer from the inbox in three minutes, so it may have arrived all the same' : 'no connection, or the inbox is closed');
  }
  const ans = await res.json().catch(() => null) as { ok?: boolean; error?: string } | null;
  if (!ans?.ok) throw new Error(ans?.error ?? `the answer was ${res.status}`);
}
