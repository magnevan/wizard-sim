import { it } from 'vitest';
import { PACKS, auto, begin, look, ready, tick } from './front';
it('front page', async () => { await ready; for (const now of [true, false]) for (const k of Object.keys(PACKS)) { const r: string[] = []; for (let s = 1; s < 5; s++) { const p = begin(s, k, now); const m0 = look(p.w).me; if (!m0.sword || !m0.guard) r.push('UNARMED'); while (!p.over && p.tick < 5400) tick(p, auto(p)); const m = look(p.w).me; r.push(`${p.over || 'time'} ${(p.tick / 60).toFixed(0)}s hp${m.hp.toFixed(2)}`); } console.log(now ? 'today' : 'new', k, r.join(' | ')); } }, 100_000);
