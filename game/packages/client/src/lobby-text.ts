/** The lobby's prompt (sim lobby.ts): the book's key, what is behind the door you stand at, and who the door waits for. */
import { awaited, byBook, doorOpening, fightBehind, onStep, type World } from '@wizard-sim/sim';
import { howItBegins } from './fight-doors';
import type { YardPrompt } from './yard-text';

const READ: YardPrompt = { head: 'Read the book of fights', keys: [{ key: 'x' }] };

export function lobbyPrompt(w: World, seat: number): YardPrompt | undefined {
  const door = onStep(w, seat);
  if (door < 0) return byBook(w, seat) ? READ : undefined;
  const f = fightBehind(w, door);
  if (!f) return { head: 'This door is shut. The book opens it', keys: [] };
  if (doorOpening(w)) return { head: `${f.name}. ${howItBegins(f)}`, keys: [] };
  const all = awaited(w, door), here = all.filter((s) => onStep(w, s) === door);
  return { head: `${f.name}: ${here.length} of ${all.length} on the step`, keys: [] };
}
