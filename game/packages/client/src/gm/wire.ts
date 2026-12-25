/** What the game master's pieces say to each other: the page (link.ts, panel.ts), and the dev server between it and Claude (gm/hub.ts). */
import type { News } from './watch';

/** A move as the log and the panel have it. `met`: the players have come to what it changed, so they may read of it. */
export interface MoveRow { id: string; says: string; why: string; met: boolean; good?: boolean; note?: string }
export interface TalkRow { id: string; who: string; text: string }
/** What every page's panel shows. `gm`: Claude is waiting for news, thinking, or not there. */
export interface GmBoard { gm: 'listening' | 'thinking' | 'away'; moves: MoveRow[]; talk: TalkRow[] }

/** What can be asked for beyond the look: how a fight unfolded, who waits ahead, what each player has. */
export const QUESTIONS = ['fight', 'foes', 'players'] as const;
export type Question = (typeof QUESTIONS)[number];

/** Page to server. */
export interface FromPage {
  'gm:hello': { trip: boolean; seat: number };
  'gm:news': { news: News[] };
  /** Another trip than the one before: what waited on that one never comes. */
  'gm:fresh': Record<string, never>;
  'gm:met': { id: string };
  'gm:message': { seat: number; text: string };
  'gm:verdict': { id: string; good: boolean; note: string };
  'gm:answer': { n: number; ok: boolean; text: string; says?: string };
}
/** Server to page. */
export interface ToPage {
  'gm:board': GmBoard;
  /** `look`: the trip as text. `move`: these words, for this reason. The rest are asked about a stop, or about no one in particular. */
  'gm:ask': { n: number; id: string; what: 'look' | 'move' | Question; words: string[]; why: string };
}
