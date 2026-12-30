/**
 * Ratings on this machine and on their way out. A rating is kept from the moment it is saved: beside the others for the list, and
 * with its report (that fight's recording alone) until the inbox has it, so a page closed too soon sends it on the next visit.
 */
import type { FightRating } from './challenge-run';
import type { FightNote } from './fight-log';
import { fromB64, toB64 } from './net/bus';
import { Outbox } from './report-outbox';
import { gzip, reportUrl, type ReportFile } from './report-send';

const RATED = 'wizard-sim-fights-rated', UNSENT = 'wizard-sim-fights-unsent', NOTED = 'wizard-sim-fights-noted';
/** Kept for later at most: storage is small, and a rating holds a recording. Each has its own room, so notes never push a rating out. */
const KEEP = { rating: 6, note: 20 };

interface Kept { id: string; report: string; picture: string | null; note?: true }

function read<X>(key: string): X[] {
  try { const v: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(v) ? v as X[] : []; } catch { return []; }
}
function write(key: string, v: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { return false; }
}

export const ratings = (): FightRating[] => read<FightRating>(RATED);
/** Adds a rating, or puts it in the place of the one with the same report. */
export function saveRating(r: FightRating): void { write(RATED, [...ratings().filter((x) => x.report !== r.report), r]); }

export const notesHere = (): FightNote[] => read<FightNote>(NOTED);
export const saveNote = (n: FightNote): boolean => write(NOTED, [...notesHere(), n]);

export class FightPost {
  private box: Outbox | null = null;

  /** Keeps a report until it is sent. Without room for its picture it goes without. */
  async keep(r: ReportFile, picture: string | null): Promise<void> {
    const report = toB64(await gzip(JSON.stringify(r)));
    const mine: Kept = { id: r.id, report, picture, ...(r.noted ? { note: true } : {}) }, others = read<Kept>(UNSENT).filter((k) => k.id !== r.id);
    const same = others.filter((k) => !k.note === !mine.note), late = new Set(same.slice(0, Math.max(0, same.length + 1 - (mine.note ? KEEP.note : KEEP.rating))));
    const rest = others.filter((k) => !late.has(k));
    if (!write(UNSENT, [...rest, mine])) write(UNSENT, [...rest, { ...mine, picture: null }]);
  }

  send(r: ReportFile, picture: string | null): void {
    if (!reportUrl()) return;
    void (this.box ??= new Outbox()).send(Promise.resolve(r), picture, r.noted ? 'note' : 'rating', () => { write(UNSENT, read<Kept>(UNSENT).filter((k) => k.id !== r.id)); });
  }

  /** Sends what an earlier visit couldn't. */
  async rest(): Promise<void> {
    for (const k of read<Kept>(UNSENT)) {
      try {
        const text = await new Response(new Blob([fromB64(k.report)] as BlobPart[]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
        this.send(JSON.parse(text) as ReportFile, k.picture);
      } catch { write(UNSENT, read<Kept>(UNSENT).filter((x) => x.id !== k.id)); }
    }
  }
}
