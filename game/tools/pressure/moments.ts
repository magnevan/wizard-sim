/**
 * One moment with one thing changed at a time (how many, how far, from where, what you have left): node tools/pressure/run.mjs moments [futures: 64].
 * README.md beside this file.
 */
import { writeFileSync } from 'node:fs';
import { createWorld, loadRoom, snapshotInto, step, NO_INPUT, MAX_SEATS, N_EL, EL, BTN } from '../../packages/sim/src';
import { checkpointOf } from '../../packages/sim/src/made';
import { concMax } from '../../packages/sim/src/world';
import { Ordinary, look } from './ordinary';
const [out, shard, of, N = '64'] = process.argv.slice(2), SH = +shard, OF = +of, n = +N; await loadRoom('challenge');
type Foe = [string, number, number]; const r1 = (v: number) => Math.round(v * 10) / 10;
/** `k` of a kind `d` u off on an arc `wide` of a turn, in rows. */
const arc = (who: string, k: number, d: number, wide = 1 / 6, turn = 0, gap = 1.1): Foe[] => { const o: Foe[] = []; let row = 0; while (o.length < k) { const R = d + row * 1.2, fit = Math.max(1, Math.floor(R * wide * 2 * Math.PI / gap)), m = Math.min(fit, k - o.length); for (let i = 0; i < m; i++) { const a = (turn + (wide >= 1 ? i / m : m === 1 ? 0 : (i / (m - 1) - 0.5) * Math.min(wide, (m - 1) * gap / (R * 2 * Math.PI)))) * 2 * Math.PI; o.push([who, r1(Math.cos(a) * R), r1(Math.sin(a) * R)]); } row++; } return o; };
/** Spread evenly over an arc whatever their number. */
const fan = (who: string, k: number, d: number, wide: number, turn = 0): Foe[] => Array.from({ length: k }, (_, i) => { const a = (turn + (wide >= 1 ? i / k : k === 1 ? 0 : (i / (k - 1) - 0.5) * wide)) * 2 * Math.PI; return [who, r1(Math.cos(a) * d), r1(Math.sin(a) * d)]; });
interface You { hp?: number; conc?: number; runes?: number; /** Seven tenths of a second pass first, with a plain ward cast in them or not. */ ward?: boolean; how?: 'walks' }
const cases: [string, string | number, Foe[], You?, object?][] = [], A: You = {};
for (const k of [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 40]) cases.push(['goblins', k, arc('goblin', k, 5)]);
for (const k of [1, 2, 3, 4, 6, 8, 12, 16]) cases.push(['archers', k, fan('archer', k, 9, 1 / 3)]);
for (const k of [1, 2, 3, 4, 6]) cases.push(['knights', k, fan('dead knight', k, 6, k > 3 ? 0.4 : 0.2)]), cases.push(['brutes', k, fan('brute', k, 5, k > 3 ? 0.4 : 0.2)]);
for (const d of [2, 3, 4, 6, 8, 11, 14, 18]) { cases.push(['goblins at', d, arc('goblin', 10, d, 1 / 4)]); cases.push(['archers at', d, fan('archer', 5, d, 1 / 4)]); cases.push(['brutes at', d, fan('brute', 2, d, 0.15)]); }
for (const [name, w] of [['one side', 1 / 6], ['half round', 1 / 2], ['all round', 1]] as const) { cases.push(['12 goblins', name, fan('goblin', 12, 5, w)]); cases.push(['6 archers', name, fan('archer', 6, 9, w)]); cases.push(['3 brutes', name, fan('brute', 3, 4.5, w)]); }
const wall = (x: number) => ({ rocks: [[x, -5, x, 5]] });
cases.push(['5 archers', 'open', fan('archer', 5, 9, 1 / 8)], ['5 archers', 'behind rock', fan('archer', 5, 9, 1 / 8), A, wall(2.5)], ['8 goblins', 'open', arc('goblin', 8, 5)], ['8 goblins', 'rock at your back', arc('goblin', 8, 5), A, wall(-1.5)], ['8 goblins', 'in a corner', arc('goblin', 8, 5), A, { rocks: [[-1.5, -6, -1.5, 6], [-1.5, 2, 6, 2], [-1.5, -2, 6, -2]] }]);
const mix: Record<string, Foe[]> = { 'goblins': fan('goblin', 8, 5, 1 / 4), 'archers': fan('archer', 4, 9, 1 / 3, 0.5), 'brute': fan('brute', 1, 5, 0, 0.25) };
for (const q of [['goblins'], ['archers'], ['brute'], ['goblins', 'archers'], ['goblins', 'brute'], ['archers', 'brute'], ['goblins', 'archers', 'brute']]) cases.push(['mix', q.join(' + '), q.flatMap((k) => mix[k])]);
const all = Object.values(mix).flat(), goblinsRound = fan('goblin', 12, 4, 1);
for (const v of [0, 1, 2, 3, 5, 7]) cases.push(['runes', v, all, { runes: v }]);
for (const v of [0, 20, 40, 60, 80, 100]) cases.push(['concentration', v, all, { conc: v / 100 }]);
for (const v of [10, 25, 50, 75, 100]) cases.push(['health', v, all, { hp: v / 100 }]);
cases.push(['ward', 'none', all, { ward: false }], ['ward', 'plain ward', all, { ward: true }]);
// what it does with its hands
cases.push(['hands', 'every rune', all], ['hands', 'no runes', all, { runes: 0 }], ['hands', 'no runes, no Concentration', all, { runes: 0, conc: 0 }], ['hands', 'only walks', all, { how: 'walks' }]);
// does one thing matter more when another is there?
for (const conc of [0, 1]) for (const [s, f] of [['one side', fan('goblin', 12, 4, 1 / 6)], ['all round', goblinsRound]] as const) cases.push(['Concentration when surrounded', `${s}, ${conc ? 'full' : 'none'}`, f, { conc }]);
for (const runes of [0, 7]) for (const conc of [0, 1]) cases.push(['runes and Concentration', `${runes} runes, ${conc ? 'full' : 'no'} Concentration`, all, { runes, conc }]);
const rows: unknown[] = []; const T0 = performance.now();
cases.forEach(([of, at, foes, you = {}, extra = {}], k) => {
  if (k % OF !== SH) return;
  const f = { id: `lab-${k}`, name: 'Lab', place: 'crossroads', start: [0, 0], sudden: true, groups: [{ who: foes }], guess: { looks: 1, hard: 1, fun: 1, choice: '.', why: '.' }, ...extra } as never;
  const make = () => createWorld(5, 1, { room: 'challenge', checkpoint: checkpointOf(f) }), w = make(), b = w.bodies, s = w.seats;
  if (you.ward !== undefined) { for (let t = 0; t < 40; t++) { step(w, Array.from({ length: MAX_SEATS }, (_, q) => (q ? NO_INPUT : { ...NO_INPUT, press0: you.ward && t === 2 ? EL.shield : 0, buttons: you.ward && t > 6 && t < 12 ? BTN.self : 0 }))); } }
  if (you.hp !== undefined) b.hp[0] = you.hp * b.maxHp[0]; if (you.conc !== undefined) s.conc[0] = you.conc * concMax(w, 0);
  if (you.runes !== undefined) { const order = [EL.fire, EL.arcane, EL.lightning, EL.cold, EL.earth, EL.water, EL.life]; order.forEach((e, i) => { s.runes[e - 1] = i < you.runes! ? 1 : 0; }); }
  const who = new Ordinary(make(), you.how), snap = snapshotInto(w, null), L = look(w);
  rows[k] = { of, at, n: foes.length, foes: (L.foes as unknown[]).length, ward: L.ward, hp: L.hp, f: Array.from({ length: n }, (_, q) => { const z = who.play(snap, 31 * k + q * 7919, { secs: 6, came: true }); return { hp: z.hp, foe: z.foe, by: z.by, did: z.did }; }) };
});
writeFileSync(out, JSON.stringify(rows.map((r, k) => (r ? { k, ...(r as object) } : null)).filter(Boolean))); if (!SH) console.log(cases.length, 'cases', ((performance.now() - T0) / 1000).toFixed(0), 's');
