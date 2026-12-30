/** What the brass arms of the lake ask of a seat (sim lake.ts, landlord.ts): to stand at one and aim. */
import { ARM, LAKE, LORD, N_ARMS, armNow, landlordNow, squareX, squareY, type World } from '@wizard-sim/sim';
import type { YardPrompt } from './yard-text';

const TILT: YardPrompt = { head: 'Stand at the arm and aim: the water opens where it points', keys: [] }, TURN: YardPrompt = { head: 'The water opens where the arm points', keys: [] };
const HIS: YardPrompt = { head: 'He has lost his arm: stand at it and aim at him', keys: [] }, DONE: YardPrompt = { head: 'The Landlord is beaten', keys: [] };
/** u from an arm that it is spoken of. */
const NEAR = 7;
/** u from the square's middle that the arm he has dropped there is. */
const SQUARE = 40;

export function lakePrompt(w: World, i: number): YardPrompt | undefined {
  if (i < 0 || !w.lake || !w.seats.active[i]) return undefined;
  const now = landlordNow(w), x = w.bodies.x[i], y = w.bodies.y[i];
  if (now?.does === LORD.beaten) return w.trip ? undefined : DONE;
  if (now?.fallen !== undefined && Math.hypot(squareX(w) - x, squareY(w) - y) < SQUARE) return now.held ? undefined : HIS;
  for (let k = 0; k < N_ARMS; k++) {
    const a = armNow(w, k), d = Math.hypot(a.x - x, a.y - y);
    if (!a.there || d > NEAR) continue;
    // (whoever has it sees what it does; the shore's arm swings a road that is there already)
    if (a.held) return a.seat === i && d <= LAKE.at && k === ARM.well ? TURN : undefined;
    return TILT;
  }
  return undefined;
}
