/**
 * What the wave director's banner says (wave-panel.ts draws it): the countdown and what is coming, the foes left, the
 * pick between Survive's waves, the run's end. One short line and one under it, or null when no waves run.
 */
import { ARCHETYPES, KIND, MAX_PORTALS, MAX_SEATS, N_ALTARS, PERKS, PHASE_ENC, T, elementName, type World } from '@wizard-sim/sim';
import { perkOf } from './art/perks';

export interface WaveLines { line: string; sub: string; /** the last seconds before a wave */ hot: boolean }

/** u: an altar this near shows its own rule under the pick's line. */
const NEAR_ALTAR = 2.2;
/** s: the countdown's last stretch. */
const HOT = 3;

export function waveLines(w: World, seat: number): WaveLines | null {
  const st = w.enc.state, e = w.enc, r = w.run, secs = Math.ceil(st[2] / 60);
  if (st[0] === PHASE_ENC.off || w.mode.id === 'challenge' || w.landlord) return null; // (the fights to rate have a sign of their own: challenge-panel.ts)
  let line = '', hot = false;
  const sub: string[] = [];
  if (st[0] === PHASE_ENC.lull) {
    line = `Wave ${st[1]} in ${secs} s`; hot = secs <= HOT;
    const mix = new Map<string, number>();
    for (let p = 0; p < MAX_PORTALS; p++) if (e.total[p] && e.arch[p]) { const n = ARCHETYPES[e.arch[p]].name; mix.set(n, (mix.get(n) ?? 0) + e.total[p]); }
    if (mix.size) sub.push([...mix].map(([n, k]) => `${n} ×${k}`).join(', '));
  } else if (st[0] === PHASE_ENC.wave) {
    let left = 0;
    for (let i = 0; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) left++;
    for (let p = 0; p < MAX_PORTALS; p++) left += e.left[p];
    line = `Wave ${st[1]}`; sub.push(`${left} left`);
  } else if (r && r.choose[seat]) {
    // +1 to three: the element keys pick, and the blanks fill in as you tap
    line = `+1 to ${[0, 1, 2].map((k) => (r.chosen[seat * 3 + k] ? elementName(r.chosen[seat * 3 + k]) : '…')).join(', ')}`;
    sub.push('Tap three element keys (not Shield or Sigil)');
  } else if (st[0] === PHASE_ENC.pick && r) {
    const b = w.bodies, waiting: string[] = [];
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && !b.downed[s] && (r.picked[s] < 0 || r.choose[s])) waiting.push(`P${s + 1}`);
    if (r.picked[seat] >= 0) {
      line = `Picked: ${perkOf(r.offer[r.picked[seat]], r.offerEl[r.picked[seat]]).name}`;
      if (waiting.length) sub.push(`Waiting for ${waiting.join(' ')}`);
    } else {
      let near = -1, nd = NEAR_ALTAR;
      for (let a = 0; a < N_ALTARS; a++) { const d = Math.hypot(b.x[seat] - r.ax[a], b.y[seat] - r.ay[a]); if (r.offer[a] && d < nd) { nd = d; near = a; } }
      line = 'Pick a power-up: stand on an altar';
      sub.push(near >= 0 ? perkOf(r.offer[near], r.offerEl[near]).rule : 'No rush: the wave waits for everyone');
    }
  } else if (st[0] === PHASE_ENC.over) return r ? null : { line: 'Run over', sub: `Waves survived: ${st[3]}`, hot };   // (Survive's has a card of its own)
  else { line = `Breather ${secs} s`; sub.push(`${st[3]} cleared`); }
  // a Rally in progress: who is bringing whom back, and how far along
  if (r) for (let d = 0; d < MAX_SEATS; d++) if (r.rallyBy[d] >= 0 && r.rally[d] > 0) sub.push(`P${r.rallyBy[d] + 1} rallying P${d + 1} ${Math.floor((100 * r.rally[d]) / T(PERKS.rallyTime))}%`);
  // Echo is a one-wave power: say so while it lasts
  if (r && r.echoOn[seat] && (st[0] === PHASE_ENC.lull || st[0] === PHASE_ENC.wave)) sub.push('Echo: your spells go off twice');
  return { line, sub: sub.join('  ·  '), hot };
}
